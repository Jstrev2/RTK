/**
 * Pick the guides the daily routine should improve next, and keep the log of
 * what was reviewed when (content/guide-reviews.tsv).
 *
 *   node scripts/rundown/review.mjs                      today's three, with what to check in each
 *   node scripts/rundown/review.mjs --slug <slug>        the same report for one guide
 *   node scripts/rundown/review.mjs --done <slug> "note" log a guide as reviewed today
 *
 * Order: guides that name a shoe replaced since their last review, then guides
 * whose shoe lines disagree with the catalog, then the longest unreviewed.
 * Dated news pieces (tag "news") are left alone.
 * Node built-ins only.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const GUIDE_DIR = path.join(ROOT, "content", "rundown");
const LOG = path.join(ROOT, "content", "guide-reviews.tsv");
const PER_RUN = 3;
const HEADER = "slug\treviewed\tnote";

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const today = new Date().toISOString().slice(0, 10);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const guides = new Map();
for (const name of fs.readdirSync(GUIDE_DIR).filter((f) => f.endsWith(".md")).sort()) {
  const text = fs.readFileSync(path.join(GUIDE_DIR, name), "utf8").replace(/\r\n/g, "\n");
  const field = (key) => text.match(new RegExp(`^${key}: *(.*)$`, "m"))?.[1].trim() ?? "";
  guides.set(name.slice(0, -3), { text, published: field("published_at").slice(0, 10), news: /\bnews\b/.test(field("tags")) });
}

const log = new Map();
if (fs.existsSync(LOG)) {
  for (const line of fs.readFileSync(LOG, "utf8").split(/\r?\n/).slice(1)) {
    const [slug, reviewed, note = ""] = line.split("\t");
    if (slug) log.set(slug, { reviewed, note });
  }
}
const reviewedOn = (slug) => log.get(slug)?.reviewed ?? guides.get(slug).published;

// The catalog, and which shoe replaced which.
const shoes = new Map(JSON.parse(read("data/shoe-models-authored.json")).map((s) => [s.item_key, s]));
const facts = JSON.parse(read("data/shoe-facts.json"));
const newer = new Map();
const replaces = (oldKey, key) => {
  if (!shoes.has(oldKey) || !shoes.has(key) || oldKey === key) return;
  if (!newer.has(oldKey)) newer.set(oldKey, new Set());
  newer.get(oldKey).add(key);
};
for (const [key, fact] of Object.entries(facts)) if (fact?.changes?.from) replaces(fact.changes.from, key);
const numbered = new Map();
const version = (name) => name.match(/^(.*?)( v| )(\d+)$/);
for (const shoe of shoes.values()) {
  const m = version(shoe.name);
  if (m) numbered.set(`${m[1]}|${m[3]}`, shoe.item_key);
}
for (const shoe of shoes.values()) {
  const m = version(shoe.name);
  if (m) replaces(shoe.item_key, numbered.get(`${m[1]}|${Number(m[3]) + 1}`));
}

/** "Brooks Ghost 18" and the "Ghost 18" a guide would write. */
function names(shoe) {
  const short = shoe.name.replace(`${shoe.brand} `, "").replace(/^(Fresh Foam X |Adizero |Gel-)/, "");
  return /\d/.test(short) && short.length > 5 ? [shoe.name, short] : [shoe.name];
}
const mentions = (text, shoe) =>
  text.includes(`/shoes/${shoe.item_key})`) ||
  names(shoe).some((n) => new RegExp(`(^|[^A-Za-z0-9])${escape(n)}(?![A-Za-z0-9]|\\.\\d| v?\\d)`).test(text));

/** Every later version of a shoe, however many steps on. */
function successors(key, seen = new Set()) {
  for (const next of newer.get(key) ?? []) {
    if (seen.has(next)) continue;
    seen.add(next);
    successors(next, seen);
  }
  return seen;
}

/** Shoes the guide names whose newer versions it never mentions, with the newest one. */
function outdated(text) {
  const out = [];
  for (const oldKey of newer.keys()) {
    if (!mentions(text, shoes.get(oldKey))) continue;
    const later = [...successors(oldKey)].map((key) => shoes.get(key)).filter((s) => s.release_date && s.release_date <= today);
    if (!later.length || later.some((s) => mentions(text, s))) continue;
    out.push({ old: shoes.get(oldKey), next: later.sort((a, b) => b.release_date.localeCompare(a.release_date))[0] });
  }
  return out;
}

/** "- [Shoe](/shoes/key): $150, 10.2 oz ..." lines that disagree with the catalog. */
function wrongFigures(text) {
  const out = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^- \[[^\]]+\]\(\/shoes\/([a-z0-9-]+)\):\s*(.*)$/);
    const shoe = m && shoes.get(m[1]);
    if (!shoe) continue;
    const spec = m[2].split(/\.\s/)[0];
    const price = spec.match(/^\$(\d+)/)?.[1];
    if (price && Number(price) !== shoe.price) out.push(`${shoe.name}: guide says $${price}, catalog $${shoe.price}`);
    const weight = spec.match(/^[^;]*?(\d+(?:\.\d+)?) oz/)?.[1];
    if (weight && ![shoe.weight_mens, shoe.weight_womens].includes(Number(weight))) {
      out.push(`${shoe.name}: guide says ${weight} oz, catalog ${shoe.weight_mens} (men's), ${shoe.weight_womens} (women's)`);
    }
    const stack = spec.match(/(\d+(?:\.\d+)?) mm (?:heel )?stack/)?.[1];
    if (stack && shoe.stack != null && Number(stack) !== shoe.stack) out.push(`${shoe.name}: guide says ${stack} mm stack, catalog ${shoe.stack}`);
    const drop = spec.match(/(\d+(?:\.\d+)?) mm drop/)?.[1];
    if (drop && shoe.drop != null && Number(drop) !== shoe.drop) out.push(`${shoe.name}: guide says ${drop} mm drop, catalog ${shoe.drop}`);
  }
  return out;
}

const specs = (s) => `$${s.price}, ${s.weight_mens ?? "?"} oz men's, ${s.weight_womens ?? "?"} oz women's, ${s.stack ?? "?"} mm stack, ${s.drop ?? "?"} mm drop, ${s.release_date}`;

function report(slug) {
  const { text, news } = guides.get(slug);
  const old = news ? [] : outdated(text);
  const wrong = news ? [] : wrongFigures(text);
  console.log(`\ncontent/rundown/${slug}.md  (last reviewed ${reviewedOn(slug)})`);
  for (const line of wrong) console.log(`  FIX    ${line}`);
  for (const { old: o, next } of old) console.log(`  NEWER  ${o.name} has a newer version: ${next.name} (/shoes/${next.item_key}): ${specs(next)}`);
  const linked = [...new Set([...text.matchAll(/\/shoes\/([a-z0-9-]+)\)/g)].map((m) => m[1]))].filter((k) => shoes.has(k));
  for (const key of linked) console.log(`  DATA   ${shoes.get(key).name}: ${specs(shoes.get(key))}`);
  if (!wrong.length && !old.length) console.log("  No stale shoe figures found by this script. Read it against the prompt's list.");
}

const args = process.argv.slice(2);
const needSlug = (slug) => {
  if (guides.has(slug)) return slug;
  console.error(`No guide content/rundown/${slug}.md`);
  process.exit(1);
};

if (args[0] === "--done") {
  const slug = needSlug(args[1]);
  const note = (args[2] ?? "").replace(/\s+/g, " ").trim();
  if (!note) {
    console.error('Say what changed: --done <slug> "note" ("checked, no change" is fine)');
    process.exit(1);
  }
  log.set(slug, { reviewed: today, note });
  const rows = [...guides.keys()].map((s) => `${s}\t${reviewedOn(s)}\t${log.get(s)?.note ?? "written"}`);
  fs.writeFileSync(LOG, [HEADER, ...rows].join("\n") + "\n");
  console.log(`Logged ${slug}: ${note}`);
} else if (args[0] === "--slug") {
  report(needSlug(args[1]));
} else {
  const ranked = [...guides.entries()]
    .filter(([slug, { news }]) => !news && reviewedOn(slug) < today)
    .map(([slug, { text }]) => {
      const replaced = outdated(text).some(({ next }) => next.release_date > reviewedOn(slug));
      return { slug, rank: replaced ? 0 : wrongFigures(text).length ? 1 : 2, since: reviewedOn(slug) };
    })
    .sort((a, b) => a.rank - b.rank || a.since.localeCompare(b.since) || a.slug.localeCompare(b.slug));
  const count = (rank) => ranked.filter((g) => g.rank === rank).length;
  console.log(`${guides.size} guides. ${count(0)} name a shoe replaced since their last review, ${count(1)} have shoe lines that disagree with the catalog.`);
  console.log(`Improve these ${Math.min(PER_RUN, ranked.length)} today:`);
  for (const { slug } of ranked.slice(0, PER_RUN)) report(slug);
}
