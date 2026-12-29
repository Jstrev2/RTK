// Puts traced shoes into data/shoe-xray.json, with the photo's version and fingerprint, and the heights and plate the page has now.
//   node scripts/xray/add.mjs <photos dir> <draft.json> [...]
// --to scripts/xray/fixtures.json adds a shoe that is only for the tests.
// The draft is <shoe id>.json: box, flip, trace, pads, colors, paint, plate and the rest of XrayEntry (lib/shoe-xray.ts).
// photos dir holds <shoe id>.webp. photos.json lies next to that folder: { "<shoe id>": { "url": "the shoe's image_url" } }.
// Then run scripts/xray/check.mjs, which decides whether the shoe gets an X-ray.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const args = process.argv.slice(2);
const to = args.indexOf("--to");
const file = path.resolve(root, to < 0 ? "data/shoe-xray.json" : args.splice(to, 2)[1]);
const [photos, ...drafts] = args;
const read = (name) => JSON.parse(fs.readFileSync(name, "utf8"));
const registry = fs.existsSync(file) ? read(file) : { shoes: {} };
const rows = new Map(read(path.join(root, "data/shoe-models-authored.json")).map((row) => [row.item_key, row]));
const facts = read(path.join(root, "data/shoe-facts.json"));
const urls = read(path.join(photos, "..", "photos.json"));
const { plateText } = await loadLib("lib/shoe-facts.ts");
const today = new Date().toISOString().slice(0, 10);

for (const draft of drafts) {
  const id = path.basename(draft, ".json");
  const { photo, profile, trace, pads, colors, paint = [], tabs, plate: { kind, page: _then, ...evidence } = {}, foams, inserts, rails, reviewed } = read(draft);
  const row = rows.get(id);
  if (!row || !facts[id]) throw new Error(`${id} is not in the catalog`);
  if (!evidence.quote || !evidence.source) throw new Error(`${id}: the draft has no evidence for its plate`);
  registry.shoes[id] = {
    photo: { image: urls[id].url.split("/").at(-1), sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(photos, `${id}.webp`))).digest("hex"), flip: Boolean(photo.flip), box: photo.box, reference: photo.reference },
    profile,
    trace, pads, colors, paint, tabs, plate: { kind, page: plateText(facts[id].specs), ...evidence }, foams, inserts, rails,
    heights: { heel: row.stack, forefoot: facts[id].specs.forefoot ?? null },
    reviewed: reviewed ?? { on: today }
  };
  const { heights, plate } = registry.shoes[id];
  console.log(`${id}: added as ${heights.heel}/${heights.forefoot}, "${plate.page}". By adding it you say you looked at the overlay, the heights and the plate as the page has them now.`);
}
// One line per part, so a change to a trace is easy to see in a diff.
const line = (value) => JSON.stringify(value).replaceAll("],[", "], [");
const part = ([key, value]) =>
  key === "trace"
    ? `      "trace": {\n${Object.entries(value).map(([name, points]) => `        "${name}": ${line(points)}`).join(",\n")}\n      }`
    : key === "paint" && value.length
      ? `      "paint": [\n${value.map((area) => `        ${line(area)}`).join(",\n")}\n      ]`
      : `      "${key}": ${line(value)}`;
const shoes = Object.keys(registry.shoes).sort().map((id) => `    "${id}": {\n${Object.entries(registry.shoes[id]).filter(([, value]) => value !== undefined).map(part).join(",\n")}\n    }`);
fs.writeFileSync(file, `{\n  "shoes": {\n${shoes.join(",\n")}\n  }\n}\n`);
