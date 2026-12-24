#!/usr/bin/env node
// Builds every shoe's popularity score from measured signals (POPULARITY.md).
//
//   1. Retailer rank, the average of two stores:
//      a. Zappos best-seller rank: the shoe's best position in Zappos' men's or
//         women's running-shoe category, sorted by Best Sellers
//         (data/popularity/zappos-*.json, from popularity-zappos.mjs).
//      b. Running Warehouse popularity rank: the shoe's best position within its
//         section (daily, performance, super) of RW's men's or women's road
//         running page, sorted by Popularity (data/popularity/running-warehouse-*.json).
//   2. US monthly Google searches for the shoe (Semrush, December 2026,
//      data/semrush/keyword-bank.tsv).
//   3. Zappos customer review count (men's + women's listing).
//
// Writes data/popularity/shoe-popularity.json (every number behind every
// score) and, with --write, the `popularity` field of
// data/shoe-models-authored.json.
//
//   node scripts/catalog/popularity.mjs [--write] [--top 25] [--unmatched]

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.indexOf(name) >= 0 ? args[args.indexOf(name) + 1] : fallback);
const WRITE = args.includes("--write");
const TOP = Number(arg("--top", "25"));

export const WEIGHTS = { zappos: 0.25, runningWarehouse: 0.25, search: 0.3, reviews: 0.2 };
// Searches at or under this many a month score 0 (Semrush's smallest buckets are noise).
const SEARCH_FLOOR = 50;
// Rank curve offset: #1 scores 100, #10 about 84, #50 about 55, #100 about 39, last place 0.
const RANK_OFFSET = 10;

const CATALOG = path.join(ROOT, "data/shoe-models-authored.json");
const BANK = path.join(ROOT, "data/semrush/keyword-bank.tsv");
const OUT = path.join(ROOT, "data/popularity/shoe-popularity.json");
const latest = (prefix) => {
  const dir = path.join(ROOT, "data/popularity");
  const files = readdirSync(dir).filter((f) => new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}\\.json$`).test(f)).sort();
  if (!files.length) throw new Error(`no data/popularity/${prefix}-*.json (see POPULARITY.md)`);
  return path.join(dir, files.at(-1));
};
const ZAPPOS = path.resolve(ROOT, arg("--zappos", "") || latest("zappos"));
const RW = path.resolve(ROOT, arg("--rw", "") || latest("running-warehouse"));

// ---------- names to comparable tokens ----------

const BRANDS = {
  degrees: ["361 degrees", "361"],
  adidas: ["adidas"],
  altra: ["altra"],
  asics: ["asics"],
  brooks: ["brooks"],
  craft: ["craft"],
  diadora: ["diadora"],
  hoka: ["hoka one one", "hoka"],
  inov: ["inov8", "inov 8"],
  karhu: ["karhu"],
  kiprun: ["kiprun"],
  lululemon: ["lululemon"],
  mizuno: ["mizuno"],
  "mount to coast": ["mount to coast"],
  "new balance": ["new balance", "nb"],
  nike: ["nike"],
  nobull: ["nobull"],
  on: ["on running", "on cloud", "on"],
  puma: ["puma"],
  rabbit: ["rabbit"],
  reebok: ["reebok"],
  salomon: ["salomon"],
  saucony: ["saucony"],
  skechers: ["skechers"],
  speedland: ["speedland"],
  "topo athletic": ["topo athletic", "topo"],
  tracksmith: ["tracksmith"],
  tyr: ["tyr"],
  "under armour": ["under armour", "ua"],
  veja: ["veja"],
  "vibram fivefingers": ["vibram fivefingers", "vibram"],
  "xero shoes": ["xero shoes", "xero"]
};
const brandKey = (brand) => brand.toLowerCase().replace(/[^a-z ]/g, "").trim();

// Words that name no particular model. Removed from catalog names, store
// listings and searches alike, so the three compare like for like.
const FILLER_PHRASES = [
  "fresh foam x", "fresh foam", "fuelcell", "air zoom", "running shoes", "running shoe", "trail running shoes",
  "road running", "running sneakers", "athletic shoes", "walking shoes"
];
const FILLER_WORDS = new Set([
  "gel", "air", "zoom", "wave", "running", "shoes", "shoe", "sneaker", "sneakers", "the", "for", "a", "v", "s",
  "men", "mens", "man", "women", "womens", "woman", "womans", "ladies", "unisex"
]);
// Extra words a search may carry and still mean the same shoe.
const SEARCH_EXTRAS = new Set([
  "review", "reviews", "sale", "deals", "deal", "price", "cheap", "clearance", "discount", "near", "me", "buy",
  "size", "sizing", "fit", "chart", "wide", "width", "colors", "colorways", "colorway", "color", "black", "white",
  "grey", "gray", "blue", "pink", "red", "navy", "triple", "release", "date", "new", "best", "vs", "weight", "drop",
  "stack", "height", "amazon", "zappos", "dicks", "outlet", "release", "launch", "2024", "2025", "2026", "on",
  "rei", "fleet", "feet", "kids", "boys", "girls", "youth", "walking", "comparison", "compare", "sneaker",
  "insoles", "insole", "laces", "lacing", "nurses", "nurse", "plantar", "fasciitis", "flat", "feet", "true",
  "to", "it", "is", "are", "do", "does", "small", "big", "large", "how", "worth", "good", "should", "i",
  "what", "which", "with", "and", "in", "of"
]);

const norm = (text) =>
  String(text ?? "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[®™]/g, "")
    .replace(/gore[\s-]?tex/g, "gtx")
    .replace(/next\s*%/g, "")
    .replace(/\bls\b/g, "lightspray")
    .replace(/\bsupercomp\b/g, "sc")
    .replace(/(\d)\.0\b/g, "$1")
    .replace(/'s\b/g, "s")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    // A first version often carries no number at all ("Ellipse V1" is our "Ellipse").
    .replace(/ v 1$/, "");

function stripBrand(text, brand) {
  let t = ` ${text} `;
  for (const alias of BRANDS[brandKey(brand)] ?? [brandKey(brand)]) t = t.replace(` ${alias} `, " ");
  return t.trim();
}

function coreTokens(text, brand) {
  let t = ` ${norm(text)} `;
  if (brand) t = ` ${stripBrand(t.trim(), brand)} `;
  for (const phrase of FILLER_PHRASES) t = t.split(` ${phrase} `).join(" ");
  return t.trim().split(" ").filter((w) => w && !FILLER_WORDS.has(w));
}

const isNum = (w) => /^\d+$/.test(w);
const key = (tokens) => [...tokens].sort().join(" ");

// ---------- catalog ----------

const catalog = JSON.parse(readFileSync(CATALOG, "utf8"));
// A brand with no line above is known by its own name.
for (const s of catalog) BRANDS[brandKey(s.brand)] ??= [norm(s.brand)];
const shoes = catalog.map((s) => {
  const tokens = coreTokens(s.name, s.brand);
  // A model line: the name without its version number ("ghost" for Ghost 18,
  // "ghost max" for Ghost Max 4). Unnumbered shoes are their own line.
  const last = tokens.map(isNum).lastIndexOf(true);
  const family = last >= 0 ? tokens.filter((_, i) => i !== last) : null;
  return { key: s.item_key, name: s.name, brand: brandKey(s.brand), released: s.release_date ?? "", tokens, family };
});
const byExact = new Map();
for (const s of shoes) {
  const k = `${s.brand}|${key(s.tokens)}`;
  if (byExact.has(k)) console.warn(`two catalog rows read the same: ${byExact.get(k).name} / ${s.name}`);
  byExact.set(k, s);
}
// Newest version of each line, for searches that name the line but no version.
const newestOfLine = new Map();
const SEARCH_EXPORT = "2026-12-15";
for (const s of shoes) {
  if (!s.family || s.released > SEARCH_EXPORT) continue;
  const k = `${s.brand}|${key(s.family)}`;
  const cur = newestOfLine.get(k);
  if (!cur || s.released > cur.released) newestOfLine.set(k, s);
}

// ---------- signal 1 and 3: Zappos ----------

const zappos = JSON.parse(readFileSync(ZAPPOS, "utf8"));
const listSize = {};
const zap = new Map(); // item_key -> { men, women, reviews, listings }
const unmatchedZappos = [];
const unmatchedRw = [];
// #1 scores 100, #10 about 84, #50 about 55, #100 about 39, last place 0 (for a list of 468).
const rankScore = (rank, size) =>
  rank == null ? 0 : 100 * (1 - Math.log((rank + RANK_OFFSET) / (1 + RANK_OFFSET)) / Math.log((size + RANK_OFFSET) / (1 + RANK_OFFSET)));
for (const [list, { items }] of Object.entries(zappos.lists)) {
  listSize[list] = items.length;
  for (const item of items) {
    const brand = brandKey(item.brand);
    const tokens = coreTokens(item.name, item.brand);
    const shoe = byExact.get(`${brand}|${key(tokens)}`);
    if (!shoe) {
      if (item.rank <= 60) unmatchedZappos.push(`${list} #${item.rank} ${item.brand} ${item.name}`);
      continue;
    }
    const z = zap.get(shoe.key) ?? { men: null, women: null, reviews: 0, listings: [] };
    if (z[list] == null || item.rank < z[list]) z[list] = item.rank;
    z.reviews += item.reviews;
    z.listings.push(`${list} #${item.rank} "${item.brand} ${item.name}" (${item.reviews} reviews, id ${item.productId})`);
    zap.set(shoe.key, z);
  }
}

// Running Warehouse names carry the brand in front ("HOKA Clifton 11").
const brandOfName = (name) => {
  const t = norm(name);
  for (const [b, aliases] of Object.entries(BRANDS)) for (const a of aliases) if (t === a || t.startsWith(`${a} `)) return b;
  return null;
};
const rw = JSON.parse(readFileSync(RW, "utf8"));
const rwMap = new Map(); // item_key -> { men, women, menOf, womenOf, sections }
for (const [list, { items, sections }] of Object.entries(rw.lists)) {
  for (const item of items) {
    const brand = brandOfName(item.name);
    if (!brand) continue;
    const shoe = byExact.get(`${brand}|${key(coreTokens(item.name, brand))}`);
    if (!shoe) {
      if (item.sectionRank <= 30) unmatchedRw.push(`${list} ${item.section} #${item.sectionRank} ${item.name}`);
      continue;
    }
    const r = rwMap.get(shoe.key) ?? { listings: [] };
    const size = sections[item.section];
    const score = rankScore(item.sectionRank, size);
    if (r.score == null || score > r.score) Object.assign(r, { score, best: `${list} ${item.section} #${item.sectionRank} of ${size}` });
    r[list] = `${item.section} #${item.sectionRank} of ${size}`;
    rwMap.set(shoe.key, r);
  }
}

// ---------- signal 2: searches ----------

const bank = readFileSync(BANK, "utf8").trim().split("\n");
const head = bank[0].split("\t");
const KW = head.indexOf("keyword");
const VOL = head.indexOf("volume");
const searches = new Map(); // item_key -> { volume, keywords: [[kw, vol, how]] }
const brandAliases = Object.entries(BRANDS).flatMap(([b, aliases]) => aliases.map((a) => [b, a]));

function brandIn(text) {
  const t = ` ${text} `;
  for (const [b, alias] of brandAliases) if (alias !== "on" && alias !== "ua" && alias !== "nb" && t.includes(` ${alias} `)) return b;
  if (/^(on|nb|ua) /.test(text)) return { on: "on", nb: "new balance", ua: "under armour" }[text.split(" ")[0]];
  return null;
}

// A search with no brand in it counts only if it plainly means a shoe: the
// model has a number ("bondi 9"), or the search says shoe and the model name
// is long enough not to be a plain word ("cloudrunner shoes", not "running guide").
const plainlyAShoe = (tokens, shoeWords) =>
  tokens.some(isNum) || (shoeWords && tokens.join("").length >= 7);

/** The catalog shoe one search (or one side of an "a vs b" search) names, if any. */
function matchSearch(tokensIn, brand, shoeWords) {
  const words = tokensIn.filter((w) => !SEARCH_EXTRAS.has(w) || isNum(w));
  if (!words.length) return null;
  const pool = brand ? shoes.filter((s) => s.brand === brand) : shoes;
  // Exact model: every word of the model is there, and nothing else but extras.
  let best = null;
  for (const s of pool) {
    if (!s.tokens.every((w) => words.includes(w))) continue;
    const rest = words.filter((w) => !s.tokens.includes(w));
    if (rest.length) continue;
    if (!best || s.tokens.length > best.tokens.length) best = s;
  }
  if (best && (brand || plainlyAShoe(best.tokens, shoeWords))) return { shoe: best, how: "model" };
  if (best) return null;
  // Model line with no version ("brooks ghost womens"): goes to the newest version.
  if (words.some(isNum)) return null;
  const line = newestOfLine.get(`${brand ?? ""}|${key(words)}`);
  if (line) return { shoe: line, how: "line" };
  if (!brand) {
    const hits = [...newestOfLine.entries()].filter(([k]) => k.endsWith(`|${key(words)}`));
    if (hits.length === 1 && plainlyAShoe(words, shoeWords)) return { shoe: hits[0][1], how: "line" };
  }
  return null;
}

for (const line of bank.slice(1)) {
  const cols = line.split("\t");
  const keyword = cols[KW];
  const volume = Number(cols[VOL]) || 0;
  if (!keyword || !volume) continue;
  const text = norm(keyword);
  const brand = brandIn(text);
  const shoeWords = /\b(shoe|shoes|sneaker|sneakers|trainers?)\b/.test(text);
  const sides = text.split(/ (?:vs|versus|or) /);
  const named = new Set();
  let firstWords = null;
  for (const side of sides) {
    const sideBrand = brandIn(side) ?? brand;
    let words = coreTokens(side, sideBrand ?? "");
    if (sideBrand) words = words.filter((w) => !(BRANDS[sideBrand] ?? []).includes(w));
    // "clifton 9 vs 10": the second side borrows the first side's model words.
    if (firstWords && words.length && words.every(isNum)) words = [...firstWords.filter((w) => !isNum(w)), ...words];
    if (!firstWords) firstWords = words;
    const hit = matchSearch(words, sideBrand, shoeWords);
    if (!hit || named.has(hit.shoe.key)) continue;
    named.add(hit.shoe.key);
    const entry = searches.get(hit.shoe.key) ?? { volume: 0, keywords: [] };
    entry.volume += volume;
    entry.keywords.push([keyword, volume, hit.how]);
    searches.set(hit.shoe.key, entry);
  }
}

// ---------- scores ----------

const maxSearch = Math.max(...[...searches.values()].map((s) => s.volume));
const searchScore = (v) => (v > SEARCH_FLOOR ? (100 * Math.log10(v / SEARCH_FLOOR)) / Math.log10(maxSearch / SEARCH_FLOOR) : 0);
const maxReviews = Math.max(...[...zap.values()].map((z) => z.reviews));
const reviewScore = (n) => (n > 0 ? (100 * Math.log10(1 + n)) / Math.log10(1 + maxReviews) : 0);
const round1 = (n) => Math.round(n * 10) / 10;

const rows = catalog.map((s) => {
  const z = zap.get(s.item_key);
  const q = searches.get(s.item_key);
  const r = rwMap.get(s.item_key);
  const zapposScore = Math.max(rankScore(z?.men ?? null, listSize.men), rankScore(z?.women ?? null, listSize.women));
  const rwScore = r?.score ?? 0;
  const search = searchScore(q?.volume ?? 0);
  const reviews = reviewScore(z?.reviews ?? 0);
  const popularity = Math.round(
    WEIGHTS.zappos * zapposScore + WEIGHTS.runningWarehouse * rwScore + WEIGHTS.search * search + WEIGHTS.reviews * reviews
  );
  return {
    item_key: s.item_key,
    name: s.name,
    popularity,
    previous: s.popularity,
    zappos: z ? { menRank: z.men, womenRank: z.women, reviews: z.reviews, listings: z.listings } : null,
    runningWarehouse: r ? { men: r.men ?? null, women: r.women ?? null } : null,
    searches: q
      ? { monthly: q.volume, keywords: q.keywords.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v, how]) => `${k} (${v}${how === "line" ? ", line" : ""})`), keywordCount: q.keywords.length }
      : null,
    scores: { zappos: round1(zapposScore), runningWarehouse: round1(rwScore), search: round1(search), reviews: round1(reviews) }
  };
});
rows.sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name));

writeFileSync(
  OUT,
  JSON.stringify(
    {
      built: new Date().toISOString().slice(0, 10),
      method: "POPULARITY.md",
      weights: WEIGHTS,
      sources: {
        zappos: { file: path.relative(ROOT, ZAPPOS).replaceAll("\\", "/"), fetched: zappos.fetched, listSize },
        runningWarehouse: { file: path.relative(ROOT, RW).replaceAll("\\", "/"), fetched: rw.fetched },
        searches: { file: "data/semrush/keyword-bank.tsv", note: "Semrush US monthly searches, exported 2026-12-15" }
      },
      maxima: { searches: maxSearch, reviews: maxReviews },
      shoes: rows
    },
    null,
    1
  ) + "\n"
);

if (WRITE) {
  const score = new Map(rows.map((r) => [r.item_key, r.popularity]));
  for (const s of catalog) s.popularity = score.get(s.item_key);
  writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + "\n");
}

const pad = (v, n) => String(v ?? "-").padStart(n);
console.log(`Zappos matched ${zap.size} shoes, Running Warehouse ${rwMap.size}, searches ${searches.size} (top ${maxSearch}/mo). Max reviews ${maxReviews}.`);
const rwShort = (v) => (v ? v.replace(/^(\w)\w* \w+ #(\d+) of (\d+)$/, "$1 #$2/$3") : "-");
console.log(`\n #  score (was)  Zap M  Zap W  RW men        RW women      reviews  searches/mo  shoe`);
rows.slice(0, TOP).forEach((r, i) =>
  console.log(`${pad(i + 1, 2)}  ${pad(r.popularity, 4)} (${pad(r.previous, 2)})  ${pad(r.zappos?.menRank, 5)}  ${pad(r.zappos?.womenRank, 5)}  ${rwShort(r.runningWarehouse?.men).padEnd(12)}  ${rwShort(r.runningWarehouse?.women).padEnd(12)}  ${pad(r.zappos?.reviews, 7)}  ${pad(r.searches?.monthly, 11)}  ${r.name}`)
);
const none = rows.filter((r) => !r.zappos && !r.searches).length;
console.log(`\n${none} of ${rows.length} shoes have no signal (score 0).`);
if (args.includes("--unmatched")) {
  console.log("\nZappos top-60 listings with no catalog row:\n" + unmatchedZappos.join("\n"));
  console.log("\nRunning Warehouse top-30 (per section) with no catalog row:\n" + unmatchedRw.join("\n"));
}
