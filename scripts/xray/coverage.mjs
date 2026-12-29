// Run after a popularity refresh. Use --images photos.json to check actual
// image versions too. The default checks the catalog against the reviewed images.
import fs from "node:fs";
import path from "node:path";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const { catalogs: { toShoeCard, markSuperseded }, xray: { xrayEntry, xrayCardIds } } = await loadLib("scripts/xray/lib.ts");
const { EMPTY_FILTERS, USES, applyFilters } = await loadLib("lib/shoe-filters.ts");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const args = process.argv.slice(2);
const images = args.includes("--images") ? read(args[args.indexOf("--images") + 1]) : null;
const today = new Date().toISOString().slice(0, 10);
const rows = read(path.join(root, "data/shoe-models-authored.json"));
const cards = markSuperseded(rows.filter((row) => row.is_active !== false && (!row.release_date || row.release_date <= today)).map((row) => {
  const photo = xrayEntry(row.item_key)?.photo.image;
  return toShoeCard({ ...row, image_url: images ? images[row.item_key]?.url : photo ? `/shoes/${photo}` : null });
}));
const available = new Set(xrayCardIds(cards));
console.log(`${available.size} distinct shoes in 3D. ${[...available].filter((id) => xrayEntry(id).profile).length} unscaled profiles.`);
// Also count high-demand older models before the grid's version adjustment.
const raw = [...cards].sort((a, b) => b.popularity - a.popularity || (b.released ?? "").localeCompare(a.released ?? "") || a.id.localeCompare(b.id));
const gaps = raw.slice(0, 30).filter((shoe) => !available.has(shoe.id));
if (gaps.length) {
  console.error("Missing from top 30 by raw popularity", gaps.map((shoe) => shoe.id));
  process.exitCode = 1;
}
for (const { id, label } of USES) {
  const target = ["daily_trainer", "race_day", "speed_work"].includes(id) ? 22 : 12;
  const ranked = applyFilters(cards, { ...EMPTY_FILTERS, use: id });
  const current = ranked.filter((s) => !s.superseded);
  const byScore = raw.filter((s) => s.uses.includes(id));
  const leading = (list) => {
    const at = list.findIndex((s) => !available.has(s.id));
    return at < 0 ? list.length : at;
  };
  const tracked = [...ranked.slice(0, target), ...current.slice(0, target), ...byScore.slice(0, target - 2)];
  const missing = new Set(tracked.filter((s) => !available.has(s.id)));
  console.log(`${label} | target ${target} | top ${leading(ranked)} in grid | top ${leading(current)} current | top ${leading(byScore)} raw | ${ranked.filter((s) => available.has(s.id)).length} total`);
  if (missing.size || current.length < target) {
    console.error(label, "missing coverage", [...missing].map((s) => s.id));
    process.exitCode = 1;
  }
}
