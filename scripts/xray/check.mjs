// Is every shoe in data/shoe-xray.json fit to show, and is it still the shoe that was traced?
//   node scripts/xray/check.mjs [--images <json>] [--photos <dir>] [id ...]
// Asks xrayHold (lib/shoe-xray.ts), the same judge the shoe pages ask, and adds no rules of its own.
// Reads the catalog files, never the database. Exits 1 when a listed shoe would lose its X-ray.
// --images: { "<shoe id>": { "url": "the live image_url" } }. Without it the photo's version isn't compared (the page itself always compares it).
// --photos: a folder of <shoe id>.webp to compare with the fingerprint of the traced photo. Only this script can: the page never opens the file.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const args = process.argv.slice(2);
const take = (name) => { const at = args.indexOf(name); return at < 0 ? "" : args.splice(at, 2)[1]; };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const imageFile = take("--images"), photos = take("--photos");
const images = imageFile ? read(imageFile) : null;
const { xrayEntry, xrayHold, xrayIds, xrayModel } = await loadLib("lib/shoe-xray.ts");
const { mapDbShoe } = await loadLib("lib/shoe-utils.ts");
const rows = new Map(read(path.join(root, "data/shoe-models-authored.json")).map((row) => [row.item_key, row]));

let bad = 0;
for (const id of args.length ? args : xrayIds) {
  const entry = xrayEntry(id);
  const row = rows.get(id);
  const wrong = [];
  if (!entry || !row) wrong.push(entry ? "not in the catalog" : "not in data/shoe-xray.json");
  else {
    const traced = `https://photos.localhost/shoes/${entry.photo?.image}`;
    const shoe = { ...mapDbShoe({ ...row, id, item_key: id }), id, name: row.name, imageUrl: images ? images[id]?.url : traced };
    const hold = xrayHold(shoe);
    if (hold) wrong.push(hold);
    else if (!xrayModel(shoe)) wrong.push("the page would leave it out");
    if (photos) {
      const file = path.join(photos, `${id}.webp`);
      if (!fs.existsSync(file)) wrong.push("its photo is not in the folder");
      else if (crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex") !== entry.photo?.sha256) wrong.push("the photo is not the one that was traced");
    }
  }
  if (wrong.length) bad++;
  console.log(`${wrong.length ? "HELD" : "ok  "} ${id}${wrong.length ? `: ${wrong.join("; ")}` : ""}`);
}
console.log(`${(args.length || xrayIds.length) - bad} fit to show, ${bad} held${images ? "" : " (photo versions not compared: pass --images)"}`);
process.exitCode = bad ? 1 : 0;
