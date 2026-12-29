// Screenshots of the X-ray on real shoe pages, for looking at.
//   node scripts/xray/shots.mjs <origin> <out dir> [--sizes phone,small,desktop] [--views section,whole,explode,cut,photo] [--at 4] id ...
// Uses the installed Chrome without a window. Prints page errors, sideways scroll and how long the first 3D frame took.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const take = (name, fallback) => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1]; };
const sizes = take("--sizes", "phone,desktop").split(",");
const views = take("--views", "section,whole,explode,cut").split(",");
const lanes = Number(take("--at", "4"));
const [origin, out, ...ids] = args;
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) throw new Error("This only runs against a local site");
const SIZE = {
  small: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 }
};
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });
const jobs = ids.flatMap((id) => sizes.map((size) => ({ id, size })));
let bad = 0;
await Promise.all(Array.from({ length: lanes }, async () => {
  for (let job; (job = jobs.shift()); ) {
    const { id, size } = job;
    const context = await browser.newContext({ ...SIZE[size], reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && !/favicon|_vercel/.test(message.text() + message.location().url) && errors.push(message.text().slice(0, 200)));
    const shot = (name, target = page) => target.screenshot({ path: path.join(out, `${id}-${size}-${name}.png`) });
    try {
      await page.goto(`${origin}/shoes/${id}`, { waitUntil: "load" });
      // A screenshot before React has the page adds a style of its own and React complains about it.
      await page.locator(".xray-on-photo button").waitFor({ timeout: 8000 }).catch(() => page.waitForTimeout(500));
      if (views.includes("page")) await page.screenshot({ path: path.join(out, `${id}-${size}-page.png`), fullPage: true });
      if (views.includes("photo")) await shot("photo");
      if (views.includes("section")) await shot("section", page.locator("#xray"));
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 0) errors.push(`page scrolls ${wide}px sideways`);
      let ms = 0;
      if (views.some((view) => /whole|explode|cut|side/.test(view))) {
        const from = Date.now();
        await page.locator(".xray-on-photo button").click();
        await page.locator('.xray[data-state="ready"]').waitFor({ timeout: 25000 });
        ms = Date.now() - from;
        for (const [view, label] of [["whole", "Whole"], ["explode", "Explode"], ["cut", "Cut open"]]) {
          if (!views.includes(view)) continue;
          if (view !== "whole") await page.getByRole("button", { name: label, exact: true }).click();
          await page.waitForTimeout(350);
          await shot(view);
        }
      }
      console.log(`${id} ${size}: ${errors.length ? errors.join(" | ") : "ok"}${ms ? ` (open ${ms} ms)` : ""}`);
    } catch (error) {
      errors.push(error.message.split("\n")[0]);
      console.log(`${id} ${size}: ${errors.join(" | ")}`);
    }
    bad += errors.length ? 1 : 0;
    await context.close();
  }
}));
await browser.close();
process.exitCode = bad ? 1 : 0;
