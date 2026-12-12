// Usage: node scripts/check-discovery.mjs http://127.0.0.1:PORT
// Run against an isolated production build with a local catalog snapshot.
// Renders every sitemap URL. Never point the server at the production DB.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const { parse } = createRequire(import.meta.url)("next/dist/compiled/node-html-parser");
const origin = process.argv[2] ?? "";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/, "Pass an isolated loopback preview");
const domain = "https://runnertoolkit.com";

async function get(path) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60000) });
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
assert.deepEqual(previous.filter((p) => !known.has(p)), [], "Review any dropped URLs");
const links = new Map();
const inbound = new Map(paths.map((p) => [p, 0]));
const unlisted = new Set();
const seen = new Map();
const errors = [];
const todo = [...paths];
async function worker() {
  while (todo.length) {
    const path = todo.pop();
    const doc = parse(await get(path));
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

await Promise.all([worker(), worker()]);
for (const path of unlisted) await get(path);
const depth = new Map([["/", 0]]);
for (const [path, level] of depth) {
  for (const dest of links.get(path)) if (!depth.has(dest)) depth.set(dest, level + 1);
}
for (const path of paths) {
  if (!depth.has(path) || depth.get(path) > 3) errors.push("Beyond three clicks " + path);
  if (inbound.get(path) < 2) errors.push("Fewer than two links " + path);
}
console.log({ pages: paths.length, links: [...inbound.values()].reduce((s, n) => s + n, 0), issues: errors.length });
assert.deepEqual(errors.slice(0, 15), [], "Review discovery regressions");
