// Is every shoe finished? The rule for "full details", run on every row.
//   node scripts/catalog/check-complete.mjs [--catalog file] [--facts file] [--only key,key] [--quiet]
// A shoe is finished when it has every number and part below, each with the page it came from,
// or an entry in facts.missing saying where we looked and that nobody publishes it.
// Reads files only, never the web. Exits 1 while any shoe is unfinished.
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const readJson = (file) => JSON.parse(readFileSync(path.resolve(root, file), "utf8"));
const catalog = readJson(arg("--catalog", "data/shoe-models-authored.json"));
const facts = readJson(arg("--facts", "data/shoe-facts.json"));
const only = arg("--only", "")?.split(",").filter(Boolean);
const { versionFamily } = await loadLib("lib/shoe-utils.ts");

export const PLATES = ["None", "Carbon", "Partial carbon", "Nylon", "TPU", "Glass fiber", "Plastic", "Rods", "Other"];
const MEN = ["2A", "B", "D", "2E", "4E", "6E", "Narrow", "Standard", "Wide", "Extra wide"];
const WOMEN = ["4A", "2A", "B", "D", "2E", "4E", "Narrow", "Standard", "Wide", "Extra wide"];

// Words that say how a shoe feels or lasts. We haven't worn these shoes, so a line may only use
// them when it names who said so ("RunRepeat measured", "Running Warehouse calls it firm").
const FEEL = /\b(bouncy|bouncier|plush\w*|responsive|snappy|snappier|lively|livelier|cloud-?like|comfortable|comfy|comfort|smooth\w*|springy|energetic|pillowy|buttery|dreamy|fun|durable|durability|breathable|breathability|reliable|dependable|workhorse|protective|propulsive|poppy|punchy|sluggish|dull|forgiving|cozy|luxurious)\b/i;
const NAMED = /\b(RunRepeat|RTINGS|Running Warehouse|Fleet Feet|Holabird|Road Trail Run|RoadTrailRun|Believe in the Run|Doctors of Running|Running Shoes Guru|Runner's World|iRunFar|Solereview|Outside|Brooks|Nike|ASICS|Hoka|Saucony|Adidas|New Balance|Mizuno|Altra|Puma|Topo|Diadora|Salomon|Reebok|Skechers|Under Armour|Tracksmith|Mount to Coast|Craft|Karhu|Northern Runner|Supwell|Zelpio|Fueled by Lolz|Run Oregon|The Run Testers|Tom's Guide|WearTesters|Canadian Running|reviewers?|testers?|On (?:says|lists|calls|rates))\b/;
const EMPTY = /^(heavy|very heavy|still heavy|expensive|very expensive|pricey|premium price|high price|low price|fair price|good value|excellent value|great value|strong value|versatile|lightweight|light|very light|extremely light|firm|firm ride|soft|stable|narrow fit|snug fit|wide fit|affordable|very affordable|not versatile|basic|popular)$/i;
const HYPE = /\b(game.?changer|best-in-class|must-have|perfect|ultimate|amazing|incredible|unmatched|beast|elevate|seamless|cutting-edge|revolutionary|iconic|legendary)\b/i;

const byKey = new Map(catalog.map((shoe) => [shoe.item_key, shoe]));
const mensWidths = (fact) => Boolean(fact.widths?.men?.length);
const lineOf = (shoe) => `${shoe.brand.toLowerCase()}|${versionFamily(shoe.name)}`;
const previous = (shoe) =>
  catalog
    .filter((other) => lineOf(other) === lineOf(shoe) && other.release_date < shoe.release_date)
    .sort((a, b) => (a.release_date < b.release_date ? 1 : -1))[0];
const today = new Date().toISOString().slice(0, 10);
const isPage = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.pathname !== "/" || u.searchParams.has("p"));
  } catch {
    return false;
  }
};

const unfinished = new Map();
const gaps = {};
const keys = only?.length ? only : [...byKey.keys()];
for (const id of keys) {
  const shoe = byKey.get(id);
  const problems = [];
  const say = (text) => problems.push(text);
  if (!shoe) {
    unfinished.set(id, ["not in the catalog"]);
    continue;
  }
  const fact = facts[id] ?? {};
  const specs = fact.specs ?? {};
  const missing = fact.missing ?? {};
  /** True when the value is there; otherwise it must be explained in facts.missing. */
  const need = (name, ok) => {
    if (ok) {
      if (missing[name]) say(`${name} is filled in and also listed as missing`);
      return true;
    }
    if (typeof missing[name] === "string" && missing[name].length >= 20) gaps[name] = (gaps[name] ?? 0) + 1;
    else say(`no ${name}`);
    return false;
  };

  if (!(shoe.price >= 40)) say("no price");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shoe.release_date ?? "")) say("no release date");
  if (specs.only !== undefined && specs.only !== "women") say(`only: "women" or left out, not "${specs.only}"`);
  if (specs.only === "women") {
    if (shoe.weight_mens || mensWidths(fact)) say("made for women only, yet it has a men's weight or width");
  } else need("weight_mens", shoe.weight_mens >= 3 && shoe.weight_mens <= 18);
  need("weight_womens", shoe.weight_womens >= 3 && shoe.weight_womens <= 16);
  if (shoe.weight_mens && shoe.weight_womens && (shoe.weight_womens > shoe.weight_mens || shoe.weight_womens < shoe.weight_mens * 0.72)) say(`women's ${shoe.weight_womens} oz against men's ${shoe.weight_mens} oz looks wrong`);
  need("stack", shoe.stack >= 5 && shoe.stack <= 70);
  if (typeof shoe.drop !== "number") say("no drop");
  if (need("forefoot", specs.forefoot >= 4 && specs.forefoot <= 60) && shoe.stack && Math.abs(shoe.stack - specs.forefoot - shoe.drop) > 1) say(`heel ${shoe.stack} minus forefoot ${specs.forefoot} is not the ${shoe.drop} mm drop`);
  need("midsole", typeof specs.midsole === "string" && specs.midsole.trim().length >= 3 && specs.midsole.length <= 60);
  if (need("plate", PLATES.includes(specs.plate)) && specs.plate === "Other" && !specs.plateNote) say('plate "Other" needs a plateNote');
  const widths = fact.widths;
  if (need("widths", widths && ((widths.men?.length ?? 0) > 0 || (widths.women?.length ?? 0) > 0))) {
    for (const [list, known] of [[widths.men, MEN], [widths.women, WOMEN]]) for (const w of list ?? []) if (!known.includes(w)) say(`unknown width "${w}"`);
    if (!isPage(widths.source)) say("widths have no source page");
    if (widths.womenSource !== undefined && !isPage(widths.womenSource)) say(`women's widths: not a page address: ${widths.womenSource}`);
  }
  const sources = specs.sources ?? {};
  for (const [part, has] of [["weight", shoe.weight_mens || shoe.weight_womens], ["stack", shoe.stack], ["midsole", specs.midsole], ["price", true], ["release", true]]) if (has && !isPage(sources[part])) say(`no source page for ${part}`);
  if (specs.noInsole !== undefined && specs.noInsole !== true) say("noInsole is true or left out");
  if (specs.measured) {
    const { heel, forefoot, source } = specs.measured;
    if (!isPage(source)) say("measured has no source page");
    if (!(Math.abs(heel - shoe.stack) >= 4 && Math.abs(forefoot - specs.forefoot) >= 4)) say(`measured is for a lab 4 mm or more from the brand at both ends, not ${heel}/${forefoot} against ${shoe.stack}/${specs.forefoot}`);
    if (specs.noInsole) say("measured and noInsole: use one");
  }
  // Our own rating has to agree with the height next to it. Heights without the insole, or far from a lab's, say nothing here.
  if (shoe.stack && !specs.noInsole && !specs.measured) {
    const tall = shoe.usage_types.includes("race_day") ? 39 : 40;
    if (shoe.stack >= tall && shoe.cushion !== "maximum") say(`a ${shoe.stack} mm heel is maximum cushion, not ${shoe.cushion}`);
    if (shoe.stack >= 30 && shoe.cushion === "minimal") say(`a ${shoe.stack} mm heel is not minimal cushion`);
  }
  for (const part of specs.approx ?? []) if (!["stack", "weight", "release"].includes(part)) say(`approx: unknown part "${part}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(specs.checked ?? "") || specs.checked > today) say("no date checked");

  const before = previous(shoe);
  if (before) {
    // With no height published there is nothing to rate anew: a lower rating would only say the height is missing.
    if (!shoe.stack && shoe.cushion !== before.cushion) say(`no height known, so its cushion stays ${before.cushion} like the ${before.name}, not ${shoe.cushion}`);
    if (fact.changes && fact.changes.from !== before.item_key) say(`changes are from ${fact.changes.from}, but the version before is ${before.item_key}`);
    need("changes", (fact.changes?.items?.length ?? 0) >= 1);
  }

  const words = shoe.description?.trim().split(/\s+/).length ?? 0;
  if (words < 20 || words > 75) say(`description is ${words} words (20 to 75)`);
  for (const [where, texts] of [["description", (shoe.description ?? "").split(/(?<=[.])\s+(?=[A-Z])/)], ["pros", shoe.pros ?? []], ["cons", shoe.cons ?? []]]) {
    for (const text of texts) {
      if (/[\u2013\u2014!]/.test(text)) say(`${where}: dash or exclamation mark: ${text}`);
      if (HYPE.test(text)) say(`${where}: hype: ${text}`);
      if (FEEL.test(text) && !NAMED.test(text)) say(`${where}: says how it feels without saying who found that: ${text}`);
    }
  }
  for (const [where, list] of [["pros", shoe.pros], ["cons", shoe.cons]]) {
    if (!(list?.length >= 2 && list.length <= 3)) say(`${where}: needs 2 or 3`);
    for (const text of list ?? []) {
      if (EMPTY.test(text.trim())) say(`${where}: says nothing specific: ${text}`);
      if (text.length > 70) say(`${where}: over 70 characters: ${text}`);
    }
  }
  if (problems.length) unfinished.set(id, problems);
}

if (!args.includes("--quiet")) for (const [id, problems] of unfinished) console.log(`${id}\n  - ${problems.join("\n  - ")}`);
const notPublished = Object.entries(gaps).map(([name, n]) => `${name} ${n}`).join(", ");
console.log(`${keys.length - unfinished.size} of ${keys.length} shoes finished.${notPublished ? ` Looked for and not published: ${notPublished}.` : ""}`);
process.exit(unfinished.size ? 1 : 0);
