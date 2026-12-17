/**
 * Download candidate guide photos ahead of time, for the monthly photo routine.
 *
 *   node scripts/photos/prefetch.mjs <out-dir> [--per-query 5]
 *
 * The routine runs in a cloud sandbox that cannot reach Wikimedia Commons, so
 * a GitHub Action (.github/workflows/photo-candidates.yml) runs find.mjs and
 * then this script with open network access, and pushes <out-dir> to the
 * photo-candidates branch. For up to --per-query candidates of each search it
 * reads the license and author again, saves the 1920 px WebP that add.mjs
 * would make to <out-dir>/files/<n>.webp, and records both in
 * candidates.json. `add.mjs <picks.json> --cache <out-dir>` then adds picks
 * from these files without going online.
 *
 * The searches rotate by month: QUERIES is read in groups of 12.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ALLOWED_LICENSE, download, fileInfo } from "./commons.mjs";

export const QUERIES = [
  "marathon water station", "energy gel runner", "runner drinking water bottle", "race aid station cups",
  "running shoes on feet", "running store shoes", "track running interval", "hill running training",
  "runner in rain", "winter running snow", "treadmill running gym", "parkrun",
  "marathon start line", "marathon finish line", "half marathon crowd", "runner with headphones",
  "night race runners", "trail running shoes", "breakfast oatmeal banana", "pasta dinner",
  "runners city street race", "5K fun run", "runner stretching", "running club group",
  "marathon spectators cheering", "runner sunrise", "athletics track race", "running in park",
  "sports drink", "marathon volunteers", "cross country running race", "runner hot weather",
  "road race finish medal", "jogging path", "marathon runners bridge", "relay race"
];

const args = process.argv.slice(2);
const outDir = args[0];
const perQuery = Number(args[args.indexOf("--per-query") + 1]) || 5;
if (outDir === "--print-queries") {
  // This month's 12 searches, one a line, for find.mjs.
  const group = new Date().getUTCMonth() % Math.ceil(QUERIES.length / 12);
  console.log(QUERIES.slice(group * 12, group * 12 + 12).join("\n"));
} else {
  if (!outDir) {
    console.error("usage: node scripts/photos/prefetch.mjs <out-dir> [--per-query 5]");
    process.exit(1);
  }
  const file = path.join(outDir, "candidates.json");
  const candidates = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.mkdirSync(path.join(outDir, "files"), { recursive: true });
  const perQueryCount = new Map();
  let saved = 0;
  for (const [n, c] of candidates.entries()) {
    const used = perQueryCount.get(c.query) ?? 0;
    if (used >= perQuery) continue;
    try {
      const info = await fileInfo(c.title, { thumbWidth: 1920 });
      if (!ALLOWED_LICENSE.test(info.license) || info.width < 1600) continue;
      const original = await download(info.thumb);
      const rel = `files/${n}.webp`;
      await sharp(original).rotate().resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 76 }).toFile(path.join(outDir, rel));
      Object.assign(c, { cached: rel, info });
      perQueryCount.set(c.query, used + 1);
      saved += 1;
    } catch (err) {
      console.warn(`${n} ${c.title}: ${err.message.slice(0, 80)}`);
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  fs.writeFileSync(file, JSON.stringify(candidates, null, 2));
  console.log(`${saved} candidates saved to ${outDir}/files (tile numbers on the sheets match <n>.webp)`);
}
