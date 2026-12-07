/**
 * Check the guide photo set: every entry in lib/photo-credits.json has its
 * file in public/photos, a commercial-use license with an author and source,
 * alt text and at least one guide topic, and every guide topic has photos.
 *
 *   node scripts/photos/check-photos.mjs
 *
 * Node built-ins only, so the guide routine can run it without npm install.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TOPICS = ["shoes", "gear", "music", "fueling", "training", "race-day", "beginners", "nutrition"];
const MIN_PER_TOPIC = 4;
const LICENSE = /^(CC0|Public domain|PDM|CC BY(-SA)? (1\.0|2\.0|2\.5|3\.0|4\.0))/i;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function checkPhotos() {
  const errors = [];
  const credits = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "photo-credits.json"), "utf8"));
  const files = new Set();
  const titles = new Set();
  for (const c of credits) {
    const name = c.file ?? "(no file)";
    if (!/^\/photos\/[a-z0-9]+(-[a-z0-9]+)*\.webp$/.test(c.file ?? "")) errors.push(`${name}: file must be /photos/<key>.webp`);
    else if (!fs.existsSync(path.join(ROOT, "public", c.file))) errors.push(`${name}: missing from public/photos`);
    if (files.has(c.file)) errors.push(`${name}: listed twice`);
    files.add(c.file);
    if (titles.has(c.title)) errors.push(`${name}: same Commons file as another entry`);
    titles.add(c.title);
    if (!LICENSE.test(c.license ?? "")) errors.push(`${name}: license "${c.license}" does not allow commercial use`);
    if (!c.author) errors.push(`${name}: no author`);
    if (!/^https:\/\//.test(c.source ?? "")) errors.push(`${name}: source must be the https page the photo came from`);
    if (!c.alt || c.alt.length < 15) errors.push(`${name}: alt text missing or too short`);
    if (!Array.isArray(c.topics) || !c.topics.length) errors.push(`${name}: needs at least one topic`);
    for (const t of c.topics ?? []) if (!TOPICS.includes(t)) errors.push(`${name}: topic "${t}" is not one of ${TOPICS.join(", ")}`);
  }
  for (const t of TOPICS) {
    const n = credits.filter((c) => c.topics?.includes(t)).length;
    if (n < MIN_PER_TOPIC) errors.push(`topic ${t} has ${n} photos; needs ${MIN_PER_TOPIC}`);
  }
  return { credits, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { credits, errors } = checkPhotos();
  for (const t of TOPICS) console.log(`${t.padEnd(10)} ${credits.filter((c) => c.topics?.includes(t)).length}`);
  if (errors.length) {
    console.error(`\n${errors.length} problem(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${credits.length} photos.`);
  }
}
