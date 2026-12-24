// Finds the exact store page for each catalog shoe, so buy links open the shoe
// and not a search that may miss it. Writes data/store-links.json.
//
//   node scripts/catalog/store-links.mjs --fleetfeet <their product sitemap, saved as xml or a list of slugs> [--zappos <snapshot json>]
//
// Fleet Feet publishes the sitemap for crawlers (robots.txt points at it); the
// Zappos file is the best-seller snapshot popularity.mjs already uses. A match
// needs every word of the name, so "Ghost 18 GTX" never stands in for "Ghost 18".
// Read the printed list before committing: a wrong match sells the wrong shoe.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (flag) => {
  const at = process.argv.indexOf(flag);
  return at < 0 ? null : process.argv[at + 1];
};
const fleetFeet = arg("--fleetfeet");
if (!fleetFeet) {
  console.error("usage: store-links.mjs --fleetfeet <sitemap> [--zappos <snapshot>]");
  process.exit(2);
}
const latest = fs.readdirSync(path.join(root, "data/popularity")).filter((f) => /^zappos-.*\.json$/.test(f)).sort().pop();
const zapposFile = arg("--zappos") ?? path.join(root, "data/popularity", latest);

// Words brands and stores add or drop freely. Everything else must match.
const OPTIONAL = new Set(["fresh", "foam", "x", "fuelcell", "zoom", "air", "zoomx", "running", "shoe", "shoes", "the"]);
const key = (name) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .flatMap((word) => {
      const version = word.match(/^([a-z]+|\d{3,4})?v(\d+)$/); // v15, 1080v15
      if (version) return [version[1], version[2]].filter(Boolean);
      return [word === "supercomp" ? "sc" : word];
    })
    .filter((word) => word && !OPTIONAL.has(word))
    .sort()
    .join(" ");

const catalog = JSON.parse(fs.readFileSync(path.join(root, "data/shoe-models-authored.json"), "utf8")).filter((shoe) => shoe.is_active !== false);
const byKey = new Map();
for (const shoe of catalog) {
  const k = key(shoe.name);
  // Two shoes with one key would share a link: give neither one.
  byKey.set(k, byKey.has(k) ? null : shoe.item_key);
}
const links = {};
const add = (id, store, field, value) => {
  links[id] ??= {};
  links[id][store] ??= {};
  links[id][store][field] ??= value;
};

const slugs = [...fs.readFileSync(fleetFeet, "utf8").matchAll(/(?:fleetfeet\.com\/products\/|^)([a-z0-9-]+)(?=[\s<"]|$)/gm)].map((m) => m[1]);
for (const slug of new Set(slugs)) {
  if (slug.endsWith("-")) continue; // a duplicate page of theirs
  const [, gender, rest] = slug.match(/^(mens|womens|unisex)-(.*)$/) ?? [null, "unisex", slug];
  const id = byKey.get(key(rest));
  if (id) add(id, "fleetFeet", { mens: "men", womens: "women", unisex: "all" }[gender], slug);
}
const zappos = JSON.parse(fs.readFileSync(zapposFile, "utf8"));
for (const gender of ["men", "women"]) {
  for (const item of zappos.lists[gender]?.items ?? []) {
    const id = byKey.get(key(`${item.brand} ${item.name}`));
    if (id) add(id, "zappos", gender, item.productId);
  }
}
for (const stores of Object.values(links)) {
  // One page for both sizes only matters when there is no page per size.
  if (stores.fleetFeet?.all && (stores.fleetFeet.men || stores.fleetFeet.women)) delete stores.fleetFeet.all;
}

const out = {
  about: "Exact store pages by item_key, made by scripts/catalog/store-links.mjs. fleetFeet: slugs under fleetfeet.com/products/. zappos: ids under zappos.com/product/.",
  checked: new Date().toISOString().slice(0, 10),
  links: Object.fromEntries(Object.entries(links).sort(([a], [b]) => (a < b ? -1 : 1)))
};
fs.writeFileSync(path.join(root, "data/store-links.json"), JSON.stringify(out, null, 1) + "\n");
const names = new Map(catalog.map((shoe) => [shoe.item_key, shoe.name]));
if (process.argv.includes("--print")) for (const [id, stores] of Object.entries(out.links)) console.log(`${names.get(id)}\t${JSON.stringify(stores)}`);
const count = (store) => Object.values(links).filter((stores) => stores[store]).length;
const top = [...catalog].sort((a, b) => b.popularity - a.popularity).slice(0, 100);
console.log(`${Object.keys(links).length} of ${catalog.length} shoes: Fleet Feet ${count("fleetFeet")}, Zappos ${count("zappos")}. Top 100 without a link: ${top.filter((shoe) => !links[shoe.item_key]).map((shoe) => shoe.name).join(", ") || "none"}`);
