// How much each page jumps while it loads: Google's layout shift score, on a
// cold cache and a slow phone connection. Under 0.1 is good.
//   node scripts/dev/layout-shift.mjs [--base http://localhost:3200] /shoes /fuel
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const at = args.indexOf("--base");
const base = at < 0 ? "http://localhost:3200" : args.splice(at, 2)[1];
const paths = args.map((p) => p.replace(/^[A-Z]:\/Program Files\/Git/i, ""));

const browser = await chromium.launch({ channel: "chrome", headless: true });
for (const [name, options] of [
  ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ["desktop", { viewport: { width: 1280, height: 900 } }]
]) {
  for (const p of paths) {
    const context = await browser.newContext(options);
    await context.route(/google-analytics\.com|googletagmanager\.com|\/_vercel\//, (route) => route.abort());
    const page = await context.newPage();
    const client = await context.newCDPSession(page);
    await client.send("Network.enable");
    await client.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
    await page.addInitScript(() => {
      window.__shifts = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.hadRecentInput) continue;
          const node = e.sources[0]?.node;
          const el = node?.nodeType === 1 ? node : node?.parentElement;
          window.__shifts.push([e.value, el ? `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}` : "?"]);
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(base + p, { waitUntil: "load", timeout: 60_000 });
    await page.waitForTimeout(2500);
    const shifts = await page.evaluate(() => window.__shifts);
    const total = shifts.reduce((sum, [value]) => sum + value, 0);
    const worst = shifts.sort((a, b) => b[0] - a[0])[0];
    console.log(`${name.padEnd(8)}${total.toFixed(3)}  ${p}${worst && worst[0] > 0.01 ? `  (${worst[1]} ${worst[0].toFixed(3)})` : ""}`);
    await context.close();
  }
}
await browser.close();
