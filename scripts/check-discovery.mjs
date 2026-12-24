// Usage: node scripts/check-discovery.mjs http://127.0.0.1:PORT
//    or: node scripts/check-discovery.mjs https://runnertoolkit.com (read-only; npm run check:tools -- --with=sitemap. By hand only: it requests every URL)
// Locally, run against an isolated production build with a local catalog
// snapshot: never point a local server at the production DB.
// Renders every sitemap URL.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import "./load-env.mjs";
import { createRequire } from "node:module";

const { parse } = createRequire(import.meta.url)("next/dist/compiled/node-html-parser");
const origin = process.argv[2] ?? "";
const domain = "https://runnertoolkit.com";
const live = origin === domain;
// Production: x-rtk-check lets the check past Vercel Bot Protection (see scripts/check-live.mjs).
const checkHeaders = { "user-agent": "RunnerToolkitCheck/1.0 (+https://runnertoolkit.com)", ...(live && process.env.RTK_CHECK_KEY ? { "x-rtk-check": process.env.RTK_CHECK_KEY } : {}) };
assert.ok(live || /^http:\/\/127\.0\.0\.1:\d+$/.test(origin), "Pass an isolated loopback preview or " + domain);

async function get(path, attempt = 0) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60000), headers: checkHeaders })
    .catch(error => ({ status: error.name, text: async () => "" }));
  // Production: one retry for a network blip or a 5xx while a page regenerates.
  if (live && attempt < 2 && (typeof res.status !== "number" || res.status >= 500)) {
    await new Promise(r => setTimeout(r, 3000));
    return get(path, attempt + 1);
  }
  assert.equal(res.status, 200, path + " returned " + res.status);
  return res.text();
}

const xml = await get("/sitemap.xml");
const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, value]) => {
  const url = new URL(value);
  assert.equal(url.origin, domain);
  return url.pathname;
});
const known = new Set(paths);
assert.equal(known.size, paths.length, "Duplicate sitemap URL");
const previous = (await readFile(new URL("../content/site-paths.txt", import.meta.url), "utf8")).trim().split(/\r?\n/);
// A URL that leaves the sitemap must still land somewhere: a redirect to a live page, never an error.
const dropped = previous.filter((p) => !known.has(p));
const deadDrops = [];
for (const path of dropped) {
  const res = await fetch(new URL(path, origin), { redirect: "manual", headers: checkHeaders, signal: AbortSignal.timeout(60000) });
  // next start sends the same Location twice the first time it renders a redirect, and fetch joins the two with a comma.
  const [location, ...copies] = (res.headers.get("location") ?? "").split(", ");
  const target = location && copies.every((copy) => copy === location) ? new URL(location, origin) : null;
  const landed = target && (known.has(target.pathname) || (await fetch(target, { headers: checkHeaders, signal: AbortSignal.timeout(60000) })).status === 200);
  if (res.status !== 200 && !(res.status >= 300 && res.status < 400 && landed)) deadDrops.push(path + " returned " + res.status);
}
if (dropped.length) console.log("  · " + dropped.length + " URLs left the sitemap since content/site-paths.txt; " + (dropped.length - deadDrops.length) + " redirect to live pages");
assert.deepEqual(deadDrops, [], "URLs that left the sitemap now return errors");
const links = new Map();
const inbound = new Map(paths.map((p) => [p, 0]));
const unlisted = new Set();
const seen = new Map();
const errors = [];
const todo = [...paths];
async function worker() {
  while (todo.length) {
    const path = todo.pop();
    let doc;
    try {
      doc = parse(await get(path));
    } catch (error) {
      if (/ 429$/.test(error.message)) throw error;
      errors.push("HTTP " + error.message);
      links.set(path, new Set());
      continue;
    }
    const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute("href");
    if (canonical !== domain + path && !(path === "/" && canonical === domain)) errors.push("Canonical " + path);
    if (doc.querySelectorAll("h1").length !== 1) errors.push("Heading " + path);
    if (doc.querySelectorAll("main").length !== 1) errors.push("Main landmark " + path);
    if (doc.querySelectorAll('meta[name="robots"]').some(m => /noindex/i.test(m.getAttribute("content")))) errors.push("Noindex " + path);
    for (const tag of doc.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(tag.innerHTML);
    for (const [key, val] of [
      ["title", doc.querySelector("title")?.text],
      ["description", doc.querySelector('meta[name="description"]')?.getAttribute("content")],
      ["heading", doc.querySelector("h1")?.text]
    ]) {
      const id = key + "|" + val?.trim();
      if (!val?.trim() || seen.has(id)) errors.push(key + " missing or duplicated " + path + " " + (seen.get(id) ?? ""));
      seen.set(id, path);
    }
    const destinations = new Set();
    for (const anchor of doc.querySelectorAll("a[href]")) {
      const url = new URL(anchor.getAttribute("href"), domain + path);
      if (url.origin !== domain || url.pathname === path) continue;
      if (!known.has(url.pathname)) unlisted.add(url.pathname);
      else if (!url.search) destinations.add(url.pathname);
    }
    for (const dest of destinations) inbound.set(dest, inbound.get(dest) + 1);
    links.set(path, destinations);
  }
}

await Promise.all(Array.from({ length: live ? 6 : 2 }, worker));
for (const path of unlisted) await get(path).catch(error => errors.push("Linked page HTTP " + error.message));
const depth = new Map([["/", 0]]);
for (const [path, level] of depth) {
  for (const dest of links.get(path)) if (!depth.has(dest)) depth.set(dest, level + 1);
}
for (const path of paths) {
  if (!depth.has(path) || depth.get(path) > 3) errors.push("Beyond three clicks " + path);
  if (inbound.get(path) < 2) errors.push("Fewer than two links " + path);
}
const http = errors.filter(e => e.includes("HTTP "));
console.log({ pages: paths.length, linkedOutsideSitemap: unlisted.size, httpErrors: http.length, links: [...inbound.values()].reduce((s, n) => s + n, 0), issues: errors.length });
if (!http.length) console.log("  ✓ all " + paths.length + " sitemap URLs and " + unlisted.size + " linked pages returned 200");
for (const e of errors.slice(0, 60)) console.log("  ✗ " + e);
assert.deepEqual(errors.slice(0, 15), [], "Review discovery regressions");
