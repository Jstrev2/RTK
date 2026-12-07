/**
 * Find candidate guide photos on Wikimedia Commons and lay them out on contact
 * sheets to look at before choosing.
 *
 *   node scripts/photos/find.mjs <out-dir> "<search>" ["<search>" ...]
 *
 * Keeps only files with a commercial-use license (CC0, public domain, CC BY,
 * CC BY-SA), at least 1800 px wide, landscape, and not already in the set.
 * Writes <out-dir>/candidates.json and <out-dir>/sheet-N.jpg (numbered tiles,
 * 24 a sheet). Then add the ones worth keeping with scripts/photos/add.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { download, search, usable } from "./commons.mjs";

const [outDir, ...queries] = process.argv.slice(2);
if (!outDir || !queries.length) {
  console.error('usage: node scripts/photos/find.mjs <out-dir> "<search>" ["<search>" ...]');
  process.exit(1);
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..");
const credits = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "photo-credits.json"), "utf8"));
const have = new Set(credits.map((c) => c.title));

fs.mkdirSync(outDir, { recursive: true });
const seen = new Set();
const found = [];
for (const query of queries) {
  let results = [];
  try {
    results = await search(query, { limit: 50 });
  } catch (err) {
    console.warn(`${query}: skipped (${err.message.slice(0, 80)})`);
    continue;
  }
  let kept = 0;
  for (const file of results) {
    if (seen.has(file.title) || have.has(file.title) || !usable(file)) continue;
    seen.add(file.title);
    found.push({ ...file, query });
    kept += 1;
  }
  console.log(`${query}: ${results.length} results, ${kept} usable`);
}

const TILE_W = 360;
const TILE_H = 240;
const COLS = 4;
const PER_SHEET = 24;
const tiles = [];
for (const [i, file] of found.entries()) {
  try {
    const buf = await download(file.thumb);
    const label = Buffer.from(
      `<svg width="${TILE_W}" height="${TILE_H}"><rect x="0" y="0" width="54" height="30" fill="black" opacity="0.75"/><text x="8" y="22" font-family="Arial" font-size="20" font-weight="bold" fill="#ffeb3b">${i}</text></svg>`
    );
    const tile = await sharp(buf).resize(TILE_W, TILE_H, { fit: "cover" }).composite([{ input: label }]).jpeg({ quality: 80 }).toBuffer();
    tiles.push({ i, tile });
  } catch (err) {
    console.warn(`thumb ${i} failed: ${err.message}`);
  }
}

for (let s = 0; s * PER_SHEET < tiles.length; s += 1) {
  const chunk = tiles.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
  const rows = Math.ceil(chunk.length / COLS);
  await sharp({ create: { width: COLS * TILE_W, height: rows * TILE_H, channels: 3, background: "#222" } })
    .composite(chunk.map((t, k) => ({ input: t.tile, left: (k % COLS) * TILE_W, top: Math.floor(k / COLS) * TILE_H })))
    .jpeg({ quality: 82 })
    .toFile(path.join(outDir, `sheet-${s}.jpg`));
}

fs.writeFileSync(path.join(outDir, "candidates.json"), JSON.stringify(found, null, 2));
console.log(`${found.length} candidates, ${Math.ceil(tiles.length / PER_SHEET)} sheets in ${outDir}`);
