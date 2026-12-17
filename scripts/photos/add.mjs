/**
 * Add Wikimedia Commons photos to the guide photo set.
 *
 *   node scripts/photos/add.mjs <picks.json>
 *
 * picks.json is a list of
 *   { "title": "<Commons file name>", "key": "aid-cups-berlin",
 *     "alt": "<what the photo shows>", "topics": ["fueling", "race-day"] }
 *
 * For each pick: reads the license and author from Commons (refusing any
 * license that doesn't allow commercial use), saves a 1920 px WebP to
 * public/photos/<key>.webp and adds the entry to lib/photo-credits.json, which
 * feeds /credits, the photo under every guide and the guide checker's photo
 * pools. Then run scripts/photos/check-photos.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ALLOWED_LICENSE, download, fileInfo } from "./commons.mjs";
import { TOPICS } from "./check-photos.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CREDITS = path.join(ROOT, "lib", "photo-credits.json");
const DIR = path.join(ROOT, "public", "photos");

const [picksFile, ...rest] = process.argv.slice(2);
if (!picksFile) {
  console.error("usage: node scripts/photos/add.mjs <picks.json> [--cache <photo-candidates dir>]");
  process.exit(1);
}
const picks = JSON.parse(fs.readFileSync(picksFile, "utf8"));
// --cache: a folder written by prefetch.mjs (the photo-candidates branch). Its
// candidates already carry the license check and the finished WebP, so picks
// from it need no network.
const cacheDir = rest.includes("--cache") ? rest[rest.indexOf("--cache") + 1] : null;
const cached = new Map(
  cacheDir
    ? JSON.parse(fs.readFileSync(path.join(cacheDir, "candidates.json"), "utf8"))
        .filter((c) => c.cached && c.info)
        .map((c) => [c.title, c])
    : []
);
const credits = JSON.parse(fs.readFileSync(CREDITS, "utf8"));
const today = new Date().toISOString().slice(0, 10);

let added = 0;
for (const pick of picks) {
  const { title, key, alt, topics } = pick;
  if (credits.some((c) => c.file === `/photos/${key}.webp` && c.title === title)) continue; // added on an earlier run
  const problems = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key ?? "")) problems.push("key must be lowercase-hyphenated");
  if (credits.some((c) => c.file === `/photos/${key}.webp`)) problems.push("key already used");
  if (credits.some((c) => c.title === title)) problems.push("photo already in the set");
  if (!alt || alt.length < 15) problems.push("alt text missing or too short");
  if (!Array.isArray(topics) || !topics.length || topics.some((t) => !TOPICS.includes(t))) problems.push(`topics must be from ${TOPICS.join(", ")}`);
  if (problems.length) {
    console.error(`skip ${key}: ${problems.join("; ")}`);
    continue;
  }

  let info;
  let original;
  const hit = cached.get(title);
  if (hit) {
    info = hit.info;
    original = fs.readFileSync(path.join(cacheDir, hit.cached));
  }
  if (!hit) try {
    info = await fileInfo(title, { thumbWidth: 1920 });
  } catch (err) {
    console.error(`skip ${key} for now (${err.message.slice(0, 60)}); run again to retry`);
    continue;
  }
  if (!ALLOWED_LICENSE.test(info.license)) {
    console.error(`skip ${key}: license "${info.license}" does not allow commercial use`);
    continue;
  }
  if (info.width < 1600) {
    console.error(`skip ${key}: only ${info.width} px wide`);
    continue;
  }
  if (!hit) try {
    original = await download(info.thumb);
  } catch (err) {
    console.error(`skip ${key} for now (${err.message.slice(0, 60)}); run again to retry`);
    continue;
  }
  const out = path.join(DIR, `${key}.webp`);
  if (hit) fs.writeFileSync(out, original); // already the finished 1920 px WebP
  else await sharp(original).rotate().resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 76 }).toFile(out);
  const meta = await sharp(out).metadata();

  credits.push({
    file: `/photos/${key}.webp`,
    title: info.title,
    author: info.author,
    license: info.license,
    licenseUrl: info.licenseUrl || (info.license.startsWith("CC0") ? "https://creativecommons.org/publicdomain/zero/1.0/" : ""),
    source: info.source,
    alt,
    topics,
    added: today
  });
  fs.writeFileSync(CREDITS, JSON.stringify(credits, null, 2) + "\n");
  added += 1;
  console.log(`added ${key} (${meta.width}x${meta.height}, ${Math.round(fs.statSync(out).size / 1024)} KB, ${info.license}, ${info.author})`);
  await new Promise((r) => setTimeout(r, 3000));
}
console.log(`${added} of ${picks.length} added.`);
