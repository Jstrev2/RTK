// What the Shoe X-Ray costs a visitor: the same pages from two local production builds, cold, one after the other.
//   node scripts/xray/measure.mjs <before origin> <after origin> [--runs 3] [--photos <dir>] [--out file.json]
// A mid-range phone is emulated (4 times slower processor, 1.6 Mbit/s, 150 ms), not a real one. Medians are printed.
// --photos serves <shoe id>.webp from disk instead of the photo store, the same for both builds.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const take = (name, fallback = "") => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1]; };
const runs = Number(take("--runs", "3")), photos = take("--photos"), out = take("--out");
const [before, after] = args;
for (const origin of [before, after]) if (!origin || !["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) throw new Error("Give two local addresses");
/** A plain X-ray page, the one with the busiest drawing, and one without an X-ray. */
const PAGES = ["brooks-ghost-18", "nike-vomero-18", "brooks-ghost-17"];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });

async function visit(origin, id, { slow = true, tap = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await context.route(/google-analytics|googletagmanager|_vercel/, (route) => route.abort());
  if (photos) await context.route(/supabase\.co\/storage/, (route) => {
    const file = path.join(photos, path.basename(new URL(route.request().url()).pathname));
    return fs.existsSync(file) ? route.fulfill({ path: file, contentType: "image/webp" }) : route.abort();
  });
  const client = await context.newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (slow) {
    await client.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  const sizes = { js: 0, css: 0, html: 0 };
  const type = new Map();
  let late = false;
  const added = { js: 0, css: 0, colors: 0, files: 0 };
  const colors = new Set();
  client.on("Network.responseReceived", ({ requestId, type: kind, response }) => {
    type.set(requestId, kind);
    if (response.url.includes("/api/xray/")) colors.add(requestId);
  });
  client.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    const kind = colors.has(requestId) ? "colors" : { Script: "js", Stylesheet: "css", Document: "html" }[type.get(requestId)];
    if (!kind) return;
    if (late) { added[kind] += encodedDataLength; added.files++; } else sizes[kind] = (sizes[kind] ?? 0) + encodedDataLength;
  });
  await page.addInitScript(() => {
    window.vitals = { lcp: 0, cls: 0 };
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) { window.vitals.lcp = entry.startTime; window.vitals.what = entry.element?.tagName; } }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.vitals.cls += entry.value; }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(`${origin}/shoes/${id}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const result = { ...(await page.evaluate(() => window.vitals)), ...sizes };
  if (tap) {
    late = true;
    await page.evaluate(() => {
      const button = document.querySelector(".xray-on-photo button");
      button.addEventListener("click", () => {
        const from = performance.now();
        const look = () => {
          const box = document.querySelector("dialog.xray");
          if (box && !window.tapped) window.tapped = { dialog: performance.now() - from };
          if (box?.dataset.state === "ready") window.tapped.frame = performance.now() - from;
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }, { capture: true });
    });
    await page.locator(".xray-on-photo button").tap();
    await page.waitForFunction(() => window.tapped?.frame, undefined, { timeout: 40000 });
    Object.assign(result, await page.evaluate(() => window.tapped), { addedJs: added.js, addedCss: added.css, addedColors: added.colors, addedFiles: added.files });
  }
  await context.close();
  return result;
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const table = {};
const keep = (name, result) => { for (const [key, value] of Object.entries(result)) if (typeof value === "number") ((table[name] ??= {})[key] ??= []).push(value); };
await visit(before, PAGES[0]); // warm the servers and the browser
await visit(after, PAGES[0]);
for (let run = 0; run < runs; run++) {
  for (const id of PAGES) for (const [name, origin] of run % 2 ? [["after", after], ["before", before]] : [["before", before], ["after", after]]) keep(`${id} ${name}`, await visit(origin, id));
  keep("tap, slow phone", await visit(after, PAGES[0], { tap: true }));
  keep("tap, this computer", await visit(after, PAGES[0], { tap: true, slow: false }));
}
await browser.close();
const say = { js: "JavaScript", css: "CSS", html: "HTML", lcp: "LCP ms", cls: "CLS", dialog: "tap to dialog ms", frame: "tap to first 3D frame ms", addedJs: "JavaScript after the tap", addedCss: "CSS after the tap", addedColors: "colors after the tap", addedFiles: "files after the tap" };
for (const [name, values] of Object.entries(table)) {
  console.log(`\n${name} (median of ${runs}, lowest to highest)`);
  for (const [key, list] of Object.entries(values)) {
    if (name.startsWith("tap") && !/dialog|frame|added/.test(key)) continue;
    const f = (v) => (/js|css|html|colors/i.test(key) ? `${(v / 1024).toFixed(1)} KB` : key === "cls" ? v.toFixed(4) : key === "addedFiles" ? v : Math.round(v));
    console.log(`  ${(say[key] ?? key).padEnd(26)} ${f(median(list))}   (${f(Math.min(...list))} to ${f(Math.max(...list))})`);
  }
}
if (out) fs.writeFileSync(out, JSON.stringify(table, null, 1));
