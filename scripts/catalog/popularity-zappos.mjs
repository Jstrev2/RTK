#!/usr/bin/env node
// Saves Zappos' running-shoe best-seller order and review counts, for the
// popularity score (POPULARITY.md).
//
// Reads Zappos' men's and women's running-shoe categories sorted by "Best
// Sellers" (s=recentSalesStyle/desc/), 100 products a page, and keeps only
// facts: position, brand, product name, product id, review count, star rating
// and price. The category pages are open to crawlers in zappos.com/robots.txt
// (only /search?term= is disallowed). Pages are read as JSON data, never run.
//
//   node scripts/catalog/popularity-zappos.mjs [--out data/popularity/zappos-YYYY-MM-DD.json]

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const UA = "Mozilla/5.0 (compatible; RunnerToolkitCatalog/1.0; +https://runnertoolkit.com)";
const today = new Date().toISOString().slice(0, 10);
const args = process.argv.slice(2);
const outArg = args.indexOf("--out") >= 0 ? args[args.indexOf("--out") + 1] : `data/popularity/zappos-${today}.json`;
const OUT = path.resolve(ROOT, outArg);

export const LISTS = {
  men: "https://www.zappos.com/men-running-shoes/CK_XARC81wEY0O4BwAEC4gIEAQIDGA.zso",
  women: "https://www.zappos.com/women-running-shoes/CK_XARC81wEY0O4BwAEB4gIEAQIDGA.zso"
};
const SORT = "s=recentSalesStyle/desc/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const decode = (s) =>
  String(s ?? "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'")
    .replace(/[®™]/g, "").replace(/\s+/g, " ").trim();

/** The page's state object, parsed as JSON only. */
function pageState(html) {
  const at = html.indexOf("window.__INITIAL_STATE__");
  if (at < 0) throw new Error("no state object on the page");
  const start = html.indexOf("{", at);
  const end = html.indexOf("</script>", start);
  return JSON.parse(html.slice(start, end).trim().replace(/;\s*$/, ""));
}

async function fetchPage(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(45000) });
    if (res.ok) return res.text();
    if (attempt < 3 && (res.status === 429 || res.status >= 500)) {
      await sleep(30000);
      continue;
    }
    throw new Error(`${res.status} for ${url}`);
  }
}

async function readList(name, base) {
  const items = [];
  let total = Infinity;
  for (let page = 0; items.length < total && page < 15; page++) {
    const url = `${base}?${SORT}${page ? `&p=${page}` : ""}`;
    const state = pageState(await fetchPage(url));
    const sort = state.filters?.sort ?? {};
    if (sort.recentSalesStyle !== "desc") throw new Error(`${name} page ${page}: Zappos did not apply the best-seller sort`);
    const products = state.products ?? {};
    total = Number(products.totalProductCount ?? 0);
    const list = products.list ?? [];
    if (!list.length) break;
    for (const p of list) {
      items.push({
        rank: items.length + 1,
        brand: decode(p.brandName),
        name: decode(p.productName),
        productId: String(p.productId ?? ""),
        reviews: Number(p.reviewCount ?? 0) || 0,
        rating: Number(p.productRating ?? 0) || null,
        price: decode(p.price)
      });
    }
    console.log(`${name} page ${page}: ${list.length} products (${items.length} of ${total})`);
    await sleep(4000);
  }
  return { url: `${base}?${SORT}`, total, items };
}

const lists = {};
for (const [name, base] of Object.entries(LISTS)) lists[name] = await readList(name, base);

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(
  OUT,
  JSON.stringify({ source: "zappos.com running shoes, sorted by Best Sellers", fetched: today, lists }, null, 1) + "\n"
);
console.log(`wrote ${path.relative(ROOT, OUT)}`);
