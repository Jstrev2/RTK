/*
 * The Music Finder, /music pages, clothing tool and site search in real
 * Chrome, with normal and hostile input. Prints what happened; it does not
 * judge pass or fail, so read the lines.
 *   node scripts/dev/check-music-ui.mjs [http://localhost:3100] [--out dir]
 * Accounts are faked inside the browser (a made-up session and an in-memory
 * saved_items table), so nothing leaves this computer.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
const base = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://localhost:3100";
const outAt = process.argv.indexOf("--out");
const out = outAt > 0 ? path.resolve(process.argv[outAt + 1]) : null;
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 900 } };
const say = (name, value) => console.log(`${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`);

async function open(options, setup) {
  const context = await browser.newContext({ ...options, locale: "en-US", timezoneId: "America/Chicago" });
  await context.route(/google-analytics|googletagmanager|_vercel|api\.deezer|dzcdn/, (r) => r.abort());
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  if (setup) await setup(context);
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message.slice(0, 160)));
  page.setDefaultTimeout(20000);
  return page;
}
const playlist = (page) => page.locator("section[aria-label='Your playlist'] ol > li");
const titles = async (page) => (await playlist(page).locator("[class*=trackTitle]").allInnerTexts()).join(" | ");
const loaded = (page) => playlist(page).first().waitFor();
const step = async (name, fn) => { try { await fn(); } catch (e) { say(name + " FAILED", e.message.split("\n")[0]); } };

/* ---- 1. What a ChatGPT visitor sees first ---- */
for (const [label, options] of [["phone", PHONE], ["desktop", DESK]]) {
  const page = await open(options);
  for (const p of ["/music/bpm/170", "/music/bpm/180", "/music/pace/9-00-min-mile", "/music/best-running-songs", "/music"]) {
    await step(p, async () => {
      await page.goto(base + p);
      const y = await page.locator("main [class*=grid] li, [class*=grid] li").first().evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
      say(`${label} ${p} first song starts at`, `${y}px, ${(y / options.viewport.height).toFixed(1)} screens down`);
    });
  }
  await step("finder", async () => {
    const t = Date.now();
    await page.goto(base + "/tools/music");
    await loaded(page);
    const y = await playlist(page).first().evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
    say(`${label} /tools/music first song`, `${y}px, ${(y / options.viewport.height).toFixed(1)} screens down, ready in ${Date.now() - t} ms (local network)`);
  });
  await step("clothing", async () => {
    await page.goto(base + "/tools/attire-guide");
    const y = await page.getByRole("heading", { name: "Your outfit" }).evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
    const slider = await page.getByLabel("Temperature", { exact: true }).evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
    say(`${label} clothing answer`, `${y}px, slider at ${slider}px, screen ${options.viewport.height}px`);
  });
  await page.context().close();
}

/* ---- 2. Slow phone: how long the library takes ---- */
await step("slow phone", async () => {
  const page = await open(PHONE);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8 * 3, uploadThroughput: 90000 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const t = Date.now();
  await page.goto(base + "/tools/music");
  await playlist(page).first().waitFor({ timeout: 90000 });
  say("phone, 4.8 Mbps, 4x slower CPU: first song after", `${Date.now() - t} ms (library sent uncompressed locally; Vercel compresses it)`);
  await page.context().close();
});

/* ---- 3. Links and hostile input ---- */
const page = await open(DESK);
const fresh = async (p, store) => {
  await page.goto(base + "/privacy").catch(() => {});
  await page.evaluate((s) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(s ?? {})) localStorage.setItem(k, v); }, store ?? {});
  page.errors.length = 0;
  await page.goto(base + p);
};
const state = async () => ({
  target: await page.locator("section[aria-label='Your playlist'] [class*=phaseHead] .split b").allInnerTexts(),
  songs: await playlist(page).count(),
  minutes: (await page.locator("[class*=listHead] [role=status]").innerText()).match(/(\d+) minute/)?.[1],
  message: (await page.locator("[role=status]").allInnerTexts()).join(" / ")
});
for (const [name, p, store] of [
  ["steps=170", "/tools/music?steps=170"],
  ["steps=0 / 999 / abc", "/tools/music?steps=999&minutes=abc&genre=xx&run=nope&pace=99:99"],
  ["genre=punk (a real /music link?)", "/tools/music?genre=punk"],
  ["genre=jazz 90 min", "/tools/music?genre=jazz&minutes=90"],
  ["genre=folk steps=185 90 min", "/tools/music?genre=folk&steps=185&minutes=90"],
  ["saved stride 200", "/tools/music", { "rtk-my-stride": JSON.stringify({ steps: 200, source: "watch" }) }],
  ["saved stride 135", "/tools/music", { "rtk-my-stride": JSON.stringify({ steps: 135, source: "watch" }) }],
  ["saved stride 172, link steps=150", "/tools/music?steps=150", { "rtk-my-stride": JSON.stringify({ steps: 172, source: "watch" }) }],
  ["broken mix link", "/tools/music#mix=AAAA.BBBB.CCCC"],
  ["junk hash", "/tools/music#mix=%3Cscript%3E"],
  ["corrupt finder storage", "/tools/music", { "rtk-music-finder-v3": "{oops" }],
  ["odd finder storage", "/tools/music", { "rtk-music-finder-v3": JSON.stringify({ inputs: { genres: null, minutes: "x" }, phases: [{}] }) }],
  ["odd added-songs storage", "/tools/music", { "rtk-music-added": "{}" }],
  ["q link", "/tools/music?q=eye%20of%20the%20tiger"]
]) {
  await step(name, async () => {
    await fresh(p, store);
    await loaded(page).catch(() => {});
    await page.waitForTimeout(300);
    const s = (await playlist(page).count()) ? await state() : { songs: 0, body: (await page.locator("body").innerText()).slice(0, 160).replace(/\s+/g, " ") };
    const stride = await page.locator("aside [class*=stride]").allInnerTexts();
    say(name, { ...s, stride: stride.join(" ~ ").replace(/\s+/g, " ").slice(0, 190), errors: page.errors });
  });
}

/* ---- 4. Pace box, nudge, feel text ---- */
await step("pace box", async () => {
  await fresh("/tools/music");
  await loaded(page);
  await page.getByRole("button", { name: "My pace" }).click();
  for (const v of ["7:75", "0:00", "2:00", "25:00", "9.30", "9", "930", "-5", "<b>", "8:5", ""]) {
    await page.getByLabel("Usual pace, minutes:seconds").fill(v);
    say(`pace "${v}"`, (await page.locator("aside [class*=strideNumber]").innerText()) + " | " + (await page.locator("aside [class*=hint]").first().innerText()).slice(0, 80));
  }
  await page.getByRole("button", { name: "By feel" }).click();
  for (const f of ["Easy", "Steady", "Hard", "Race"]) {
    await page.locator("[class*=feels] button", { hasText: f }).first().click();
    say(`feel ${f}`, (await page.locator("aside [class*=stride]").last().innerText()).replace(/\s+/g, " "));
  }
  for (let i = 0; i < 8; i += 1) await page.getByRole("button", { name: "Faster songs" }).click();
  const at = (await page.locator("aside [class*=strideNumber]").innerText());
  await page.getByRole("button", { name: "Slower songs" }).click();
  say("nudge past the top then one down", `${at} -> ${await page.locator("aside [class*=strideNumber]").innerText()} (hidden overshoot if unchanged)`);
});

await step("steps box", async () => {
  await fresh("/tools/music");
  await loaded(page);
  await page.getByRole("button", { name: "My steps" }).click();
  for (const v of ["168", "84", "100", "115", "125", "209", "240"]) {
    await page.getByLabel("Your average cadence, steps a minute").fill(v);
    const use = page.getByRole("button", { name: /^Use/ }).first();
    say(`my steps "${v}"`, `button "${await use.innerText()}" ${(await use.isDisabled()) ? "disabled" : "ready"} | ${(await page.locator("aside [class*=picker] [class*=hint]").first().innerText()).slice(0, 90)}`);
  }
});

/* ---- 5. Edits, then a setting change; back; reload; share ---- */
await step("edits", async () => {
  await fresh("/tools/music");
  await loaded(page);
  await page.getByRole("button", { name: /^Remove / }).first().click();
  await page.getByRole("button", { name: /^Swap / }).first().click();
  await page.locator("[class*=swapPanel] button", { hasText: "Use" }).first().click();
  const edited = await titles(page);
  await page.reload();
  await loaded(page);
  say("edits kept after reload", (await titles(page)) === edited);
  await page.getByRole("button", { name: "45 min" }).click();
  await page.getByRole("button", { name: "30 min" }).click();
  say("edits kept after trying 45 min and going back", (await titles(page)) === edited);
  await page.getByRole("button", { name: "New mix" }).click();
  await page.waitForTimeout(500);
  const second = await titles(page);
  say("New mix has an undo", await page.getByRole("button", { name: /undo|previous mix/i }).count());
  await page.getByRole("button", { name: "Copy mix link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  say("mix link length", link.length);
  const other = await open(PHONE);
  await other.goto(link);
  await loaded(other);
  await other.waitForTimeout(500);
  say("shared link opens the same songs", (await titles(other)) === second);
  await other.reload(); await loaded(other); await other.waitForTimeout(500);
  say("...and after a reload", (await titles(other)) === second);
  await other.getByRole("button", { name: "Change", exact: true }).click();
  await other.getByRole("button", { name: "45 min" }).click();
  await other.waitForTimeout(300);
  say("friend taps 45 min", { heading: await other.locator("[class*=listHead] h2").innerText(), url: other.url().slice(0, 60) });
  await other.goBack().catch(() => {});
  say("friend presses back", other.url().slice(0, 60));
  await other.context().close();
  await page.getByRole("link", { name: "browse every song by pace, run and genre" }).click();
  await page.waitForURL(/\/music$/);
  await page.waitForTimeout(800);
  await page.goBack();
  await loaded(page);
  await page.waitForTimeout(500);
  say("back from /music keeps the mix", (await titles(page)) === second);
});

/* ---- 6. Search inside the finder ---- */
await step("library search", async () => {
  await fresh("/tools/music");
  await loaded(page);
  await page.getByRole("button", { name: "Find a song" }).click();
  for (const v of ["eye of the tiger", "beyonce halo", "beyoncé", "dont stop me now", "don't stop me now", "guns n roses", "acdc", "ac/dc", "p!nk", "jay z", "kesha", "eminem lose yourself", "lose yourself eminem", "loose yourself", "metalica", "ke$ha", "mr brightside", "born to run", "🏃", "(((", "a", "%"]) {
    await page.getByLabel("Search our song library").fill(v);
    await page.waitForTimeout(120);
    const rows = await page.locator("[class*=addPanel] [class*=pickText]").allInnerTexts();
    say(`find "${v}"`, `${rows.length} | ${rows.slice(0, 3).join(" ; ").replace(/\s+/g, " ")}`);
  }
});

/* ---- 7. Keyboard only ---- */
await step("keyboard", async () => {
  await fresh("/tools/music");
  await loaded(page);
  let tabs = 0;
  for (; tabs < 80; tabs += 1) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => /Play a preview/.test(document.activeElement?.getAttribute("aria-label") ?? ""))) break;
  }
  say("Tab presses to reach the first song", tabs + 1);
  const outline = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return `${s.outlineStyle} ${s.outlineWidth}`; });
  say("focus ring on a cover", outline);
  await fresh("/");
  const box = page.getByRole("combobox", { name: "Search Runner Toolkit" }).first();
  await box.fill("ghost 18");
  await page.locator(".site-search-results").first().waitFor();
  await page.keyboard.press("ArrowDown");
  say("site search, arrow down marks", await box.evaluate((el) => document.getElementById(el.getAttribute("aria-activedescendant") ?? "")?.textContent));
  say("search suggestions", await page.locator(".site-search-results [role=listbox] [role=option]").count());
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/search\?q=/);
  say("Enter goes to", page.url());
});

/* ---- 8. Saved mixes and accounts: scripts/dev/check-saved-mixes-ui.mjs ---- */

/* ---- 9. Clothing tool state: scripts/check-wear-search-ui.mjs ---- */

if (out) await page.screenshot({ path: path.join(out, "last.png") });
await browser.close();
