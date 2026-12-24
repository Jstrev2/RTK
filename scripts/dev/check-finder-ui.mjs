/*
 * The Music Finder and song pages in real Chrome, pass or fail:
 *   node scripts/dev/check-finder-ui.mjs [http://localhost:3205]
 * First song within a phone screen, edits and Undo, reload, links, damaged
 * saved data, Clean only, the share sheet and the pace box. Nothing leaves
 * this computer: previews, analytics and Supabase are blocked in the browser.
 */
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:3205";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 900 } };
const STORE = "rtk-music-finder-v3";
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail === "" ? "" : `: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
};

async function open(options) {
  const context = await browser.newContext({ ...options, locale: "en-US" });
  await context.route(/google-analytics|googletagmanager|_vercel|supabase\.co/, (r) => r.abort());
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message.slice(0, 200)));
  page.setDefaultTimeout(15000);
  return page;
}
const list = (page) => page.locator("section[aria-label='Your playlist']");
const titles = (page) => list(page).locator("ol > li [class*=trackTitle]").allInnerTexts();
const phases = (page) => list(page).locator("[class*=phaseHead] .split b").allInnerTexts();
const messages = async (page) => (await list(page).locator("[role=status]").allInnerTexts()).join(" / ");
/** The page is ready once New mix can be pressed (or an opened mix is on screen). */
const ready = (page) => page.waitForFunction(() => {
  const s = document.querySelector("section[aria-label='Your playlist']");
  const b = [...(s?.querySelectorAll("button") ?? [])];
  const fresh = b.find((x) => x.textContent === "New mix");
  return s?.querySelector("ol > li") && (fresh ? !fresh.disabled : s.querySelector("h2")?.textContent === "Opened mix");
});
const visit = async (page, path, storage) => {
  await page.goto(base + "/privacy");
  if (storage) await page.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  page.errors.length = 0;
  await page.goto(base + path);
  await ready(page);
  await page.waitForTimeout(250);
};
const press = async (page, name) => { await list(page).getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(250); };
const step = async (name, fn) => { try { await fn(); } catch (e) { check(name, false, e.message.split("\n")[0]); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---- Phone: the first song is on the first screen ---- */
const phone = await open(PHONE);
for (const path of ["/music/bpm/140", "/music/bpm/170", "/music/bpm/200", "/music/pace/10-00-min-mile", "/music/pace/11-30-min-mile", "/music/workout/easy-run", "/music/genre/rock", "/music/best-running-songs", "/tools/music", "/tools/music?steps=170"]) {
  await step(path, async () => {
    await phone.goto(base + path);
    await phone.waitForTimeout(900);
    const at = await phone.locator("section[aria-label='Your playlist'] ol > li, main [class*=grid] > li, [class*=grid] > li").first().evaluate((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.bottom + scrollY)]; });
    const wide = await phone.evaluate(() => document.documentElement.scrollWidth);
    check(`${path} shows a whole song on the first phone screen`, at[1] <= 844 && wide <= 390, `${at[0]} to ${at[1]} px`);
  });
}

/* ---- Edits and Undo ---- */
const page = await open(DESK);
await step("edits", async () => {
  await visit(page, "/tools/music", {});
  const start = await titles(page);
  await page.getByRole("button", { name: `Remove ${start[1]}`, exact: true }).click();
  await list(page).getByRole("button", { name: /^Swap / }).first().click();
  await list(page).getByRole("button", { name: "Use", exact: true }).first().click();
  await page.waitForTimeout(250);
  const mine = await titles(page);
  check("remove and swap change the list", mine.length === start.length - 1 && !same(mine, start));
  await page.reload();
  await ready(page);
  await page.waitForTimeout(250);
  check("a reload keeps the edits", same(await titles(page), mine));
  await page.getByRole("button", { name: "45 min" }).click();
  await page.waitForTimeout(300);
  const longer = await titles(page);
  check("a new length builds a new mix and says so", !same(longer, mine) && /Undo brings back the one you edited/.test(await messages(page)), await messages(page));
  await page.getByRole("button", { name: "30 min" }).click();
  await page.waitForTimeout(300);
  check("going back to 30 minutes brings the edited mix back by itself", same(await titles(page), mine), await messages(page));
  await press(page, "Undo");
  await press(page, "Undo");
  check("so does Undo", same(await titles(page), mine));
  check("and the length it was made for", (await page.getByRole("button", { name: "30 min" }).getAttribute("aria-pressed")) === "true");
  await press(page, "New mix");
  const second = await titles(page);
  check("New mix brings only new songs", !second.some((t) => mine.includes(t)), second.length + " songs");
  await press(page, "New mix");
  await press(page, "Undo");
  await press(page, "Undo");
  check("two New mixes can be undone", same(await titles(page), mine));
  await page.getByRole("button", { name: "My steps" }).click();
  check("choosing My steps without a number keeps the mix", same(await titles(page), mine));
  check("no script errors", page.errors.length === 0, page.errors);
});

/* ---- Links ---- */
await step("links", async () => {
  await visit(page, "/tools/music", {});
  await list(page).getByRole("button", { name: /^Remove / }).first().click();
  const mine = await titles(page);
  await visit(page, "/tools/music?steps=170&minutes=45");
  check("steps=170 builds at 170", (await phases(page)).includes("170"), await phases(page));
  check("the address is clean, so a reload keeps later edits", new URL(page.url()).search === "");
  await press(page, "Undo");
  check("the mix from before the link is an Undo away", same(await titles(page), mine));
  for (const steps of [140, 200]) {
    await visit(page, `/tools/music?steps=${steps}`, {});
    check(`steps=${steps} builds at ${steps}`, (await phases(page)).includes(String(steps)), await phases(page));
  }
  await visit(page, "/tools/music?genre=punk&steps=180&minutes=45", {});
  const text = await list(page).innerText();
  check("a genre that runs out says so", /We ran out of songs tagged Punk/.test(text), (text.match(/We ran out.*/) ?? [""])[0]);
  check("and its chip shows as picked", (await page.locator("aside .chip", { hasText: /^Punk$/ }).getAttribute("aria-pressed")) === "true");
});

/* ---- A shared mix ---- */
await step("shared mix", async () => {
  await visit(page, "/tools/music?steps=175", {});
  const theirs = await titles(page);
  await press(page, "Copy mix link");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  check("the mix link is copied", link.startsWith(base + "/tools/music#mix="));
  await visit(page, "/tools/music", {});
  await list(page).getByRole("button", { name: /^Remove / }).first().click();
  const mine = await titles(page);
  await page.evaluate((hash) => { location.hash = hash; }, new URL(link).hash);
  await page.waitForTimeout(400);
  check("a mix link pasted into an open tab opens it", same(await titles(page), theirs));
  await list(page).getByRole("button", { name: /^Remove / }).first().click();
  await page.waitForTimeout(200);
  await page.reload();
  await ready(page);
  await page.waitForTimeout(300);
  check("edits to an opened mix survive a reload", same(await titles(page), theirs.slice(1)));
  await page.getByRole("button", { name: "Tempo" }).click();
  await page.waitForTimeout(300);
  check("changing the run says a new mix was built", /Undo brings back the one you opened/.test(await messages(page)));
  await press(page, "Undo");
  check("Undo returns to the opened mix", same(await titles(page), theirs.slice(1)));
  await press(page, "Undo");
  check("and once more to the runner's own", same(await titles(page), mine));

  // On a phone: the songs, not the page top.
  await phone.goto(base + "/privacy");
  await phone.goto(link);
  await ready(phone);
  await phone.waitForTimeout(700);
  const top = await list(phone).locator("ol > li").first().evaluate((el) => Math.round(el.getBoundingClientRect().top));
  check("on a phone a shared mix opens on its songs", top > 0 && top < 600, `first song ${top} px from the top of the screen`);
  await phone.evaluate(() => { navigator.share = async (d) => { window.shared = d; }; });
});

/* ---- The phone's share sheet ---- */
await step("share sheet", async () => {
  await phone.context().addInitScript(() => { navigator.share = async (d) => { window.shared = d; }; });
  await visit(phone, "/tools/music", {});
  await press(phone, "Share mix");
  const mix = await phone.evaluate(() => window.shared);
  check("Share mix hands the link to the share sheet", mix?.url?.includes("/tools/music#mix="));
  await press(phone, "Send song list");
  const sent = await phone.evaluate(() => window.shared);
  check("Send song list hands over the whole list", sent?.text?.split("\n").length === (await titles(phone)).length, sent?.text?.split("\n")[0]);
  const status = await list(phone).locator("[role=status]").first().innerText();
  check("one short line announces the result", /^\d+ songs, \d+ minutes$/.test(status), status);
  await phone.getByRole("button", { name: "Change" }).click();
  check("Change opens the settings", await phone.getByText("What run?").isVisible());
});

/* ---- This week's mix ---- */
await step("weekly mix", async () => {
  await visit(page, "/tools/music", {});
  const before = await titles(page);
  await press(page, "This week's mix");
  const week = await titles(page);
  check("this week's mix opens and is named", !same(week, before) && /week of [A-Z][a-z]+ \d+/.test(await messages(page)), await messages(page));
  await page.reload();
  await ready(page);
  await page.waitForTimeout(250);
  check("a reload keeps it", same(await titles(page), week));
  await press(page, "New mix");
  await press(page, "This week's mix");
  check("and it is the same all week", same(await titles(page), week));
  await page.evaluate(() => localStorage.setItem("rtk-music-weekly", JSON.stringify({ me: 5, weeks: [{ week: "2026-01-05", ids: [] }] })));
  await page.reload();
  await ready(page);
  check("a new week is announced on the button", await list(page).getByRole("button", { name: "New: this week's mix" }).isVisible());
});

/* ---- Clean only ---- */
await step("clean only", async () => {
  await visit(page, "/tools/music", {});
  const before = await titles(page);
  await page.locator("aside").getByRole("button", { name: "Clean only" }).click();
  await page.waitForTimeout(300);
  check("Clean only shows no explicit song", (await list(page).locator("ol [title=Explicit]").count()) === 0 && (await titles(page)).length > 5, (await titles(page)).length + " songs");
  await press(page, "Undo");
  check("Undo turns it off again", same(await titles(page), before) && (await page.locator("aside").getByRole("button", { name: "Clean only" }).getAttribute("aria-pressed")) === "false");
  await page.goto(base + "/music/genre/hip-hop");
  await page.getByRole("button", { name: "Clean only" }).click();
  await page.waitForTimeout(300);
  check("and on a song page", (await page.locator("[class*=grid] [title=Explicit]").count()) === 0 && (await page.locator("[class*=grid] > li").count()) > 5, await page.locator("p[role=status]").first().innerText());
  await page.evaluate(() => localStorage.clear());
});

/* ---- The runner's own steps, and the pace box ---- */
await step("own steps", async () => {
  for (const [steps, want] of [[143, "143"], [197, "197"], [135, "140"], [206, "200"]]) {
    await visit(page, "/tools/music", { "rtk-my-stride": JSON.stringify({ steps, source: "watch" }) });
    const says = (await page.locator("aside [class*=strideText]").last().innerText()).replace(/\s+/g, " ");
    check(`own ${steps} builds at ${want}`, (await phases(page)).includes(want) && (String(steps) === want || says.includes(`not your ${steps}`)), says);
  }
  await visit(page, "/tools/music", { "rtk-my-stride": '{"steps":"170","source":"watch"}' });
  check("a damaged stride is ignored", page.errors.length === 0);
});
await step("pace box", async () => {
  await visit(page, "/tools/music", {});
  await page.getByRole("button", { name: "My pace" }).click();
  await page.waitForTimeout(300);
  const before = await titles(page);
  const box = page.getByLabel("Usual pace, minutes:seconds");
  for (const bad of ["7:75", "0:00", "2:00", "9.30", "<b>", ""]) await box.fill(bad);
  await page.waitForTimeout(900);
  check("an unfinished or impossible pace leaves the mix alone", same(await titles(page), before));
  await box.fill("7:00");
  await page.waitForTimeout(1000);
  check("7:00 a mile builds at 172", (await phases(page)).includes("172"), await phases(page));
  for (let i = 0; i < 12; i += 1) { const up = page.getByRole("button", { name: "Faster songs" }); if (await up.isEnabled()) await up.click(); }
  check("Faster stops at 200", (await page.locator("aside [class*=strideNumber]").innerText()) === "200");
  await page.getByRole("button", { name: "Slower songs" }).click();
  check("and one press back shows", (await page.locator("aside [class*=strideNumber]").innerText()) === "197");
});

/* ---- Damaged saved data ---- */
for (const [name, storage] of [
  ["not JSON", { [STORE]: "{oops" }],
  ["wrong types", { [STORE]: JSON.stringify({ inputs: { genres: null, minutes: "x", feel: 3, mode: "?" }, phases: [{}] }) }],
  ["empty rows", { [STORE]: JSON.stringify({ inputs: {}, phases: [{ id: "main", steps: 160, tracks: [null, {}, { id: 4 }] }] }) }],
  ["a list", { [STORE]: "[1,2,3]" }],
  ["added songs that aren't a list", { "rtk-music-added": "{}" }],
  ["added songs with holes", { "rtk-music-added": '[null,{"id":"a"},{"id":"b","t":"T","a":"A","b":"fast"}]' }],
  ["everything at once", { [STORE]: "null", "rtk-music-added": "7", "rtk-my-stride": "[]", "rtk-saved-mixes-v1": "{}", "rtk-music-clean": "maybe" }]
]) {
  await step(`damaged data: ${name}`, async () => {
    await visit(page, "/tools/music", storage);
    check(`damaged data: ${name}`, page.errors.length === 0 && (await titles(page)).length >= 6, page.errors.length ? page.errors : `${(await titles(page)).length} songs`);
  });
}

/* ---- The library won't load ---- */
await step("library down", async () => {
  const down = await open(DESK);
  let fail = true;
  await down.route(/api\/music\/library/, (r) => (fail ? r.fulfill({ status: 500, json: {} }) : r.continue()));
  await down.goto(base + "/tools/music");
  await down.getByRole("button", { name: "Try again" }).waitFor();
  check("a failed library still shows the ready-made mix", (await titles(down)).length >= 6);
  fail = false;
  await down.getByRole("button", { name: "Try again" }).click();
  await ready(down);
  check("Try again loads it", true);
});

/* ---- Keyboard: focus never falls off the page ---- */
await step("keyboard", async () => {
  const keys = await open(DESK);
  await visit(keys, "/tools/music", {});
  const on = () => keys.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim() || document.activeElement?.tagName);
  const enter = async (button) => { await button.focus(); await keys.keyboard.press("Enter"); await keys.waitForTimeout(250); };
  const row = (n) => list(keys).locator("ol > li").nth(n);
  const names = await titles(keys);
  await enter(row(3).getByRole("button", { name: /^Remove / }));
  check("after Remove, on the next song's Remove", same(await on(), `Remove ${names[4]}`), await on());
  await enter(list(keys).getByRole("button", { name: "Undo", exact: true }));
  check("after the last Undo, on the share button", same(await on(), "Copy mix link"), await on());
  check("and the mix is back", same(await titles(keys), names));
  await enter(row(2).getByRole("button", { name: /^Swap / }));
  await keys.keyboard.press("Escape");
  await keys.waitForTimeout(250);
  check("Escape closes the swap list, back on Swap", same(await on(), `Swap ${names[2]}`) && (await list(keys).locator("[class*=swapPanel]").count()) === 0, await on());
  await enter(row(2).getByRole("button", { name: /^Swap / }));
  await enter(list(keys).locator("[class*=swapPanel]").getByRole("button", { name: "Use" }).first());
  check("after a swap, on the new song's Swap", same(await on(), `Swap ${(await titles(keys))[2]}`), await on());
  check("the message box is there before it speaks", (await list(keys).locator("div[role=status]").count()) >= 1);
  check("no errors", !keys.errors.length, keys.errors);
});

/* ---- This week's mix: opening it again is nothing to undo ---- */
await step("weekly again", async () => {
  const desk = await open(DESK);
  await visit(desk, "/tools/music", {});
  const first = await titles(desk);
  for (let i = 0; i < 3; i += 1) await press(desk, "This week's mix");
  const week = await titles(desk);
  await press(desk, "Undo");
  check("one Undo after three presses brings the old mix back", same(await titles(desk), first) && !same(week, first));
  // Storage that refuses every write: the week's mix still stays the same while the page is open.
  const shut = await open(DESK);
  await shut.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; });
  await shut.goto(base + "/tools/music");
  await ready(shut);
  await press(shut, "This week's mix");
  const once = await titles(shut);
  await press(shut, "This week's mix");
  check("with storage blocked it is still one mix", same(await titles(shut), once));
});

/* ---- Phone: the share button is right from the start, so nothing jumps ---- */
await step("share label", async () => {
  const p = await open(PHONE);
  await p.route(/\.js(\?|$)/, (r) => r.abort());
  await p.goto(base + "/tools/music");
  check("before the scripts run, a phone says Share mix", /Share mix/.test(await list(p).innerText()) && !/Copy mix link/.test(await list(p).innerText()));
});

console.log(failed ? `\n${failed} failed` : "\nAll Finder checks passed");
await browser.close();
process.exit(failed ? 1 : 0);
