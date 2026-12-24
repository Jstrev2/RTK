// Screenshots of local pages in the installed Chrome, for checking a change by eye.
//   node scripts/dev/shot.mjs --out <dir> [--base http://localhost:3100] [--mobile | --desktop] [--full] [--wait 400] /shoes /tools/music
// Saves <path>-mobile.png (390x844) and <path>-desktop.png (1280x900) and
// prints script errors, failed requests and any sideways scrolling.
import path from "node:path";
import fs from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const take = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return fallback;
  return args.splice(at, 2)[1];
};
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return false;
  args.splice(at, 1);
  return true;
};
const out = path.resolve(take("out", "test-results/shots"));
const base = take("base", "http://localhost:3100");
const wait = Number(take("wait", "400"));
const full = flag("full");
const mobileOnly = flag("mobile");
const desktopOnly = flag("desktop");
// Git Bash rewrites "/shoes" to "C:/Program Files/Git/shoes"; undo that.
const paths = args.map((p) => p.replace(/^[A-Z]:\/Program Files\/Git/i, "")).map((p) => (p.startsWith("/") ? p : `/${p}`));
fs.mkdirSync(out, { recursive: true });

const SIZES = [
  { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }
].filter((size) => (mobileOnly ? size.name === "mobile" : desktopOnly ? size.name === "desktop" : true));

const browser = await chromium.launch({ channel: "chrome", headless: true });
for (const { name, ...options } of SIZES) {
  const context = await browser.newContext({ ...options, locale: "en-US", timezoneId: "America/Chicago", reducedMotion: "reduce" });
  await context.route(/google-analytics\.com|googletagmanager\.com|\/_vercel\//, (route) => route.abort());
  for (const p of paths) {
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (error) => problems.push("script error: " + error.message));
    page.on("response", (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
    const response = await page.goto(base + p, { waitUntil: "load", timeout: 60000 });
    if (full) {
      // Scroll through once so lazy images load.
      await page.evaluate(async () => {
        for (let y = 0; y < Math.min(document.body.scrollHeight, 20000); y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
        window.scrollTo(0, 0);
      });
    }
    await page.waitForTimeout(wait);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) problems.push(`page is ${overflow}px wider than the screen`);
    const file = path.join(out, `${p === "/" ? "home" : p.slice(1).replace(/[^a-z0-9-]+/gi, "_")}-${name}.png`);
    await page.screenshot({ path: file, fullPage: full });
    console.log(`${response?.status()} ${name} ${p} -> ${file}${problems.length ? "\n   " + [...new Set(problems)].join("\n   ") : ""}`);
    await page.close();
  }
  await context.close();
}
await browser.close();
