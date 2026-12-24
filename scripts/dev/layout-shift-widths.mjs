// Layout shift at the common phone widths, because a line that just fits on one
// phone wraps on the next. Prints only what scores 0.05 or more, with what moved.
//   node scripts/dev/layout-shift-widths.mjs [--base http://localhost:3210] [/shoes /fuel ...]
// Loads each page on an empty cache with a slow connection. Exits 1 when a page
// is over 0.1, Google's limit.
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const at = args.indexOf("--base");
const base = at < 0 ? "http://localhost:3210" : args.splice(at, 2)[1];
const given = args.map((p) => p.replace(/^[A-Z]:\/Program Files\/Git/i, ""));
const paths = given.length ? given : [
  "/", "/tools", "/tools/music", "/tools/fueling", "/tools/shoe-selector", "/tools/pace-calculator", "/tools/race-time-predictor",
  "/tools/zone-2-calculator", "/tools/attire-guide", "/shoes", "/shoes/compare", "/shoes/brooks-ghost-18",
  "/shoes/compare/brooks-ghost-18-vs-hoka-clifton-11", "/shoes/best", "/music", "/music/bpm/170", "/fuel", "/fuel/compare",
  "/pace-chart", "/pace-chart/treadmill", "/pace-chart/average-marathon-time", "/pace-chart/boston-qualifying-times", "/methodology", "/rundown"
];
const jobs = [360, 390, 412, 430].flatMap((width) => paths.map((path) => ({ width, path })));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const found = [];
let failed = 0;

async function measure({ width, path }) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  try {
    await context.route(/google-analytics\.com|googletagmanager\.com|\/_vercel\//, (route) => route.abort());
    const page = await context.newPage();
    const client = await context.newCDPSession(page);
    await client.send("Network.enable");
    await client.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: 90000 });
    await page.addInitScript(() => {
      window.__shifts = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__shifts.push({ value: e.value, what: e.sources.slice(0, 2).map((s) => `${s.node?.nodeName ?? "?"} "${(s.node?.textContent ?? "").replace(/\s+/g, " ").slice(0, 40)}" ${Math.round(s.previousRect.y)} to ${Math.round(s.currentRect.y)}`).join("; ") });
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(base + path, { waitUntil: "load", timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    const shifts = await page.evaluate(() => window.__shifts);
    const total = shifts.reduce((sum, s) => sum + s.value, 0);
    if (total >= 0.05) found.push({ width, path, total, what: shifts.sort((a, b) => b.value - a.value)[0].what });
  } catch (error) {
    failed += 1;
    console.log(`could not measure ${width} ${path}: ${error.message.split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

await Promise.all(Array.from({ length: 8 }, async () => { for (let job; (job = jobs.shift()); ) await measure(job); }));
await browser.close();
for (const f of found.sort((a, b) => b.total - a.total)) console.log(`${f.total.toFixed(3)}  ${f.width}px  ${f.path}  ${f.what}`);
const over = found.filter((f) => f.total > 0.1).length;
console.log(`${paths.length} pages at 4 widths: ${over} over 0.1, ${found.length - over} between 0.05 and 0.1, ${failed} not measured.`);
process.exitCode = over || failed ? 1 : 0;
