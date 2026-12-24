// Gate for data/shoe-facts.json, the sourced "what changed" lines on the shoe pages.
// Run with node scripts/catalog/check-facts.mjs. Reads files only, never the web.
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const PARTS = ["upper", "midsole", "outsole", "support", "fit", "geometry"];
const MAX_TEXT = 140;
// The page works these out from the catalog, so a second copy here would go stale.
const NUMBERS = /\b(oz|ounces?|grams?|drop|stack|price|costs?)\b|\$|\d\s?g\b/i;
// How a shoe feels is somebody's opinion, not a change to the shoe.
const FEEL = /\b(bouncy|bouncier|plush\w*|responsive|cushier|livelier|comfier|snappy|snappier|cloud-like|better|best|improved)\b/i;

const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), "utf8"));
const facts = readJson("data/shoe-facts.json");
const shoes = readJson("data/shoe-models-authored.json").filter((shoe) => shoe.is_active !== false);
const { versionFamily } = await loadLib("lib/shoe-utils.ts");

const byKey = new Map(shoes.map((shoe) => [shoe.item_key, shoe]));
const lineOf = (shoe) => `${shoe.brand.toLowerCase()}|${versionFamily(shoe.name)}`;
/** The version right before this one: the latest earlier release in its line. */
const previous = (shoe) =>
  shoes
    .filter((other) => lineOf(other) === lineOf(shoe) && other.release_date < shoe.release_date)
    .sort((a, b) => (a.release_date < b.release_date ? 1 : -1))[0];

const problems = [];
const today = new Date().toISOString().slice(0, 10);
const checkSource = (id, { source, checked }) => {
  let url;
  try {
    url = new URL(source);
  } catch {
    problems.push(`${id}: not a web address: ${source}`);
    return;
  }
  if (url.protocol !== "https:") problems.push(`${id}: source is not https: ${source}`);
  if (url.pathname === "/" && !url.searchParams.has("p")) problems.push(`${id}: source is a home page, not the page the fact is on: ${source}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checked ?? "") || checked > today) problems.push(`${id}: bad checked date: ${checked}`);
};

let pairs = 0;
let lines = 0;
let waterproof = 0;
for (const [id, entry] of Object.entries(facts)) {
  const shoe = byKey.get(id);
  if (!shoe) {
    problems.push(`${id}: not in the catalog`);
    continue;
  }
  const extra = Object.keys(entry).filter((key) => !["changes", "waterproof", "specs", "widths", "missing"].includes(key));
  if (extra.length) problems.push(`${id}: unknown field ${extra.join(", ")}`);
  if (!entry.changes && !entry.waterproof && !entry.specs) problems.push(`${id}: empty entry`);

  if (entry.waterproof) {
    waterproof++;
    if (!entry.waterproof.name?.trim()) problems.push(`${id}: waterproof version has no name`);
    checkSource(id, entry.waterproof);
  }
  if (!entry.changes) continue;

  pairs++;
  const { from, items } = entry.changes;
  const before = previous(shoe);
  if (!byKey.has(from)) problems.push(`${id}: "from" is not in the catalog: ${from}`);
  else if (before?.item_key !== from) problems.push(`${id}: "from" is ${from}, but the version right before it is ${before?.item_key ?? "none"}`);
  if (!items?.length) problems.push(`${id}: no changes listed`);
  const seen = new Set();
  for (const item of items ?? []) {
    lines++;
    const { part, text } = item;
    if (!PARTS.includes(part)) problems.push(`${id}: unknown part "${part}"`);
    if (!text?.trim()) {
      problems.push(`${id}: a line with no text`);
      continue;
    }
    if (text.length >= MAX_TEXT) problems.push(`${id}: ${text.length} characters, keep it under ${MAX_TEXT}: ${text}`);
    if (/[\u2013\u2014!]/.test(text)) problems.push(`${id}: dash or exclamation mark: ${text}`);
    if (!text.endsWith(".")) problems.push(`${id}: no full stop: ${text}`);
    if (NUMBERS.test(text)) problems.push(`${id}: weight, drop, stack or price belongs in the catalog: ${text}`);
    // A lab that measured it may be quoted: "RunRepeat measured better wet grip."
    if (FEEL.test(text) && !/RunRepeat/.test(text)) problems.push(`${id}: says how it feels, not what changed: ${text}`);
    if (seen.has(text)) problems.push(`${id}: listed twice: ${text}`);
    seen.add(text);
    checkSource(id, item);
  }
}

if (problems.length) {
  console.error(`${problems.length} problem(s) in data/shoe-facts.json:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`shoe facts ok: ${pairs} version pairs, ${lines} changes, ${waterproof} waterproof versions`);
