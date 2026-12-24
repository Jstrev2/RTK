// Drives each tool on production in Chrome with real inputs, the way a runner
// would. Part of npm run check:tools. Read-only: no sign-in, no saves.
//   node scripts/check-tools-ui.mjs [https://runnertoolkit.com]
// Uses the installed Google Chrome (GitHub's Ubuntu runners have it). Sends
// x-rtk-check (RTK_CHECK_KEY) to runnertoolkit.com only, and blocks analytics
// so test visits are never counted.
import "./load-env.mjs";
import { chromium } from "playwright-core";

const origin = process.argv[2] ?? "https://runnertoolkit.com";
const key = process.env.RTK_CHECK_KEY ?? "";
const failures = [];
let passed = 0;
const ok = (line) => { passed++; console.log("  ✓ " + line); };
const fail = (area, message) => failures.push(`${area}: ${message}`);

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US", timezoneId: "America/Chicago" });
await context.route(/google-analytics\.com|googletagmanager\.com|\/_vercel\/insights|\/29c8542b15faf857\//, (route) => route.abort());
if (key) {
  await context.route((url) => url.origin === origin, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-rtk-check": key } }));
}
const pageErrors = [];
const page = await context.newPage();
page.on("pageerror", (error) => pageErrors.push(`${page.url()}: ${error.message}`));
page.setDefaultTimeout(30000);

async function open(path) {
  const res = await page.goto(origin + path, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (res?.status() === 429) throw new Error(`${path}: Vercel Bot Protection challenged the check. Set RTK_CHECK_KEY.`);
  if (res?.status() !== 200) throw new Error(`${path} returned ${res?.status()}`);
  return res;
}

async function run(area, fn) {
  const before = pageErrors.length;
  try {
    await fn();
    if (pageErrors.length > before) fail(area, "script errors: " + pageErrors.slice(before).join(" | "));
  } catch (error) {
    if (/Bot Protection/.test(error.message)) throw error;
    fail(area, error.message.split("\n")[0]);
  }
}

console.log("\nTools in Chrome");

// Shoe Finder: tap through the questions; picks match the answers and open.
const catalog = new Map();
{
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const rows = await (await fetch(`${url}/rest/v1/shoe_models?select=item_key,price,stability,usage_types&is_active=eq.true&limit=5000`, {
    headers: { apikey: anon, authorization: "Bearer " + anon }
  })).json();
  for (const row of rows) catalog.set(row.item_key, row);
}
const FINDER = [
  { run: "Everyday miles", use: "daily_trainer", feel: "Balanced", feet: "Nothing special", budget: "Any price", max: 0 },
  { run: "Long runs", use: "long_run", feel: "Soft", feet: "Support", budget: "$160 or less", max: 160 },
  { run: "Race day", use: "race_day", feel: "Fast", feet: "Nothing special", budget: "Any price", max: 0 },
  { run: "Fast workouts", use: "speed_work", feel: "Fast", feet: "Wide sizes", budget: "$200 or less", max: 200 },
  { run: "Easy days", use: "recovery_runs", feel: "Soft", feet: "Nothing special", budget: "$130 or less", max: 130 }
];
for (const answers of FINDER) {
  const label = `${answers.run} / ${answers.feel} / ${answers.feet} / ${answers.budget}`;
  await run("Shoe Finder", async () => {
    await open("/tools/shoe-selector");
    // Match the button's label exactly: "Soft" is also in the Easy days hint, "Fast" in Fast workouts.
    // A tap that lands before the page hydrates does nothing, so tap until the button reads as pressed.
    for (const text of [answers.run, answers.feel, answers.feet]) {
      const tap = page.locator(".finder-tap", { has: page.locator("strong", { hasText: new RegExp(`^${text}$`) }) }).first();
      for (let i = 0; i < 20 && (await tap.getAttribute("aria-pressed")) !== "true"; i++) {
        await tap.click();
        await page.waitForTimeout(250);
      }
      if ((await tap.getAttribute("aria-pressed")) !== "true") throw new Error(`${label}: "${text}" never took`);
    }
    await page.locator(".chips .chip", { hasText: answers.budget }).first().click();
    const picks = page.locator(".finder-results .bib-grid a[href^='/shoes/']");
    await picks.first().waitFor().catch(() => { throw new Error(`${label}: no picks appeared (${page.url()})`); });
    const ids = [...new Set((await picks.evaluateAll((as) => as.map((a) => a.getAttribute("href")))).map((h) => h.split("/")[2]))];
    if (ids.length < 1 || ids.length > 3) throw new Error(`${label}: ${ids.length} picks`);
    for (const id of ids) {
      const shoe = catalog.get(id);
      if (!shoe) throw new Error(`${label}: pick ${id} is not an active shoe`);
      if (answers.max && !(shoe.price > 0 && shoe.price <= answers.max)) throw new Error(`${label}: ${id} costs $${shoe.price}`);
      if (answers.feet === "Support" && shoe.stability === "neutral" && !(await page.locator(".finder-results .form-message").count()))
        throw new Error(`${label}: ${id} is neutral without saying the answers were loosened`);
    }
    const query = new URL(page.url()).searchParams;
    if (query.get("run") !== answers.use) throw new Error(`${label}: link lost the answers (${page.url()})`);
    // Open the first pick: the shoe page shows its photo.
    await picks.first().click();
    await page.waitForURL(/\/shoes\/[a-z0-9-]+$/);
    const photo = page.locator("img[alt$='running shoe, side view']").first();
    await photo.waitFor().catch(() => { throw new Error(`${label}: no shoe photo on ${page.url()}`); });
    await page.waitForFunction((img) => img.complete && img.naturalWidth > 0, await photo.elementHandle());
    ok(`Shoe Finder ${label} → ${ids.join(", ")}; ${ids[0]} page shows its photo`);
  });
}

// Compare page from a shoe page.
await run("Compare pages", async () => {
  await open("/shoes/brooks-ghost-18");
  const link = page.locator("a[href^='/shoes/compare/']").first();
  const href = await link.getAttribute("href");
  await link.click();
  await page.waitForURL("**" + href);
  const rows = await page.locator(".vs-table tr").count();
  const images = await page.locator("main img").evaluateAll((imgs) => imgs.filter((i) => i.complete && i.naturalWidth > 0).length);
  if (rows < 4) throw new Error(`${href}: comparison table has ${rows} rows`);
  ok(`Compare page ${href}: ${rows}-row table, ${images} photos loaded`);
});

// Music Finder: a stride from a link, then the playlist on the page.
for (const steps of [150, 170, 190]) {
  await run("Music Finder", async () => {
    await context.clearCookies();
    await open(`/tools/music?steps=${steps}&minutes=45`);
    const tracks = page.locator("section[aria-label='Your playlist'] ol > li");
    // The page opens on a default mix; wait for the one this link asks for.
    await page.locator("section[aria-label='Your playlist'] .split b", { hasText: new RegExp(`^${steps}$`) }).first().waitFor({ timeout: 60000 });
    const count = await tracks.count();
    const shown = await page.locator("section[aria-label='Your playlist'] .split b").allInnerTexts();
    if (count < 8) throw new Error(`${steps} steps: ${count} songs`);
    if (!shown.includes(String(steps))) throw new Error(`${steps} steps: playlist targets ${shown.join("/")}`);
    ok(`Music Finder at ${steps} steps a minute, 45 minutes → ${count} songs (phases at ${shown.join(", ")})`);
  });
}

// Fuel planner: marathon at 4:00.
await run("Fuel", async () => {
  await open("/tools/fueling");
  await page.locator("[role='group'][aria-label='Race'] .chip", { hasText: /^Marathon$/ }).click();
  await page.locator("input[type='range'][aria-label='Finish time']").fill("240");
  await page.getByRole("heading", { name: "Your kit" }).waitFor();
  const shown = await page.locator("input[type='range'][aria-label='Finish time']").getAttribute("aria-valuetext");
  const packing = await page.locator("h3:has-text('Packing list') + ul li").count();
  if (!/4:00/.test(shown ?? "")) throw new Error(`finish time reads ${shown}`);
  if (packing < 1) throw new Error("no packing list");
  ok(`Fuel planner, marathon in ${shown} → kit with a ${packing}-line packing list`);
});

// Pace calculator and printable band: half marathon in 2:00:00.
await run("Pace bands", async () => {
  await open("/tools/pace-calculator");
  await page.locator("select#race").selectOption("half-marathon");
  await page.locator("input#time").fill("2:00:00");
  const rows = page.locator(".results-table tbody tr");
  // The default 1:55:00 table is already on the page: wait for the 2:00:00 one.
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll(".results-table tbody tr");
    return rows.length >= 13 && rows[rows.length - 1].querySelectorAll("td")[2]?.innerText.trim() === "2:00:00";
  }, null, { timeout: 15000 }).catch(() => {});
  const last = await rows.last().locator("td").allInnerTexts();
  const count = await rows.count();
  if (!/^Finish/.test(last[0]) || last[2] !== "2:00:00") throw new Error(`last split row reads ${last.join(" | ")}`);
  ok(`Pace calculator, half marathon in 2:00:00 → ${count} splits ending ${last.join(" ")}`);
});

// Clothing: a cold run and a hot run get different outfits.
await run("Clothing", async () => {
  await open("/tools/attire-guide");
  const outfit = async (degrees) => {
    // A change that lands before the page hydrates is lost, so set it again until the page shows it.
    let shown = false;
    for (let i = 0; i < 10 && !shown; i++) {
      await page.locator("input[type='range'][aria-label='Temperature']").fill(String(degrees));
      shown = await page.waitForFunction((d) => document.body.innerText.includes(`${d}°F`), degrees, { timeout: 2000 }).then(() => true, () => false);
    }
    if (!shown) throw new Error(`the page never showed ${degrees}°F`);
    return page.locator("dl dd").allInnerTexts();
  };
  const cold = await outfit(25), hot = await outfit(85);
  if (cold.length < 4 || hot.length < 4) throw new Error(`outfits have ${cold.length} and ${hot.length} items`);
  if (cold.join() === hot.join()) throw new Error("25°F and 85°F give the same outfit");
  ok(`Clothing at 25°F → ${cold.join(", ")}; at 85°F → ${hot.join(", ")}`);
});

await browser.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log("  ✗ " + f);
process.exit(failures.length ? 1 : 0);
