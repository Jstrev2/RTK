/*
 * public/zip-places.txt: the middle of every US ZIP code area, so the clothing
 * page can turn a ZIP into a rough spot without asking anyone.
 *
 *   node scripts/clothing/build-zips.mjs <2026_Gaz_zcta_national.txt>
 *
 * Source: US Census Bureau 2026 Gazetteer, ZIP Code Tabulation Areas (US
 * government work), census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html
 * Each line is the step from the line above: ZIP, latitude and longitude, the
 * last two in hundredths of a degree (under a mile). Steps are short numbers,
 * which keeps the file near 100 KB compressed. PO-box-only ZIPs have no area and aren't in it.
 */
import fs from "node:fs";
import zlib from "node:zlib";
const [head, ...lines] = fs.readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/);
const at = Object.fromEntries(head.split("|").map((name, i) => [name.trim(), i]));
const rows = lines
  .map((line) => line.split("|"))
  .map((c) => [Number(c[at.GEOID]), Math.round(Number(c[at.INTPTLAT]) * 100), Math.round(Number(c[at.INTPTLONG]) * 100)])
  .sort((a, b) => a[0] - b[0]);
if (rows.length < 30000 || rows.some((row) => row.some((n) => !Number.isFinite(n)))) throw new Error("unexpected file");
let last = [0, 0, 0];
const out = rows.map((row) => {
  const step = row.map((n, i) => n - last[i]);
  last = row;
  return step.join(",");
}).join("\n");
fs.writeFileSync(new URL("../../public/zip-places.txt", import.meta.url), out);
console.log(`${rows.length} ZIP codes, ${Math.round(out.length / 1024)} KB, ${Math.round(zlib.gzipSync(out).length / 1024)} KB gzipped, ${Math.round(zlib.brotliCompressSync(out).length / 1024)} KB brotli`);
