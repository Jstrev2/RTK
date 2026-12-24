/*
 * Would a runner be glad of the first 12 songs? Prints them for any music page,
 * straight from the site's own code (lib/content/music.ts), then the make-up of
 * the first 12 over all BPM pages.
 *   node scripts/dev/music-order.mjs [/music/bpm/170 /music/genre/rock ...] [--pairs pairs.json]
 * Reads the library through NEXT_PUBLIC_SUPABASE_URL (the local snapshot).
 * pairs.json is the output of bpm-vs-spotify.mjs; it adds Spotify's own energy
 * number as an outside check on the order.
 */
import "../load-env.mjs";
import fs from "node:fs";
import { loadLib } from "./bundle-lib.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--pairs");
const pairs = new Map(at >= 0 ? JSON.parse(fs.readFileSync(args.splice(at, 2)[1], "utf8")).map((x) => [x.id, x]) : []);
const pages = await loadLib("lib/content/music.ts");
const { stepsFor } = await loadLib("lib/music/shared.ts");
const model = (path) => {
  const [, , type, slug] = path.split("/");
  if (type === "best-running-songs") return pages.getAnthemPage();
  return { bpm: pages.getBpmPage, pace: pages.getPacePage, genre: pages.getGenrePage, workout: pages.getWorkoutPage, artist: pages.getArtistPage }[type](slug);
};
const ENERGY = ["low", "med", "high", "max"];

for (const path of args.filter((a) => a.startsWith("/"))) {
  const page = await model(path);
  console.log(`\n${path}  ${page?.metaTitle ?? "NOT FOUND"}\n  ${page?.h1}\n  ${page?.lead}\n${page?.notes.map((n) => "  - " + n).join("\n")}`);
  for (const [i, s] of (page?.songs ?? []).slice(0, 12).entries()) {
    console.log(`  ${String(i + 1).padStart(2)}. ${s.t} | ${s.a} | ${s.b} BPM, ${stepsFor(s.b)?.steps ?? "-"} steps | ${ENERGY[s.e]}, pop ${s.p}${s.h ? ", on our list" : ""}${s.x === 1 ? ", E" : s.x === 0 ? "" : ", no mark"}`);
  }
}

const n = { cards: 0, low: 0, quiet: 0, half: 0, list: 0, explicit: 0, unknown: 0 };
const energy = [];
for (let bpm = 140; bpm <= 200; bpm += 1) {
  for (const s of (await pages.getBpmPage(String(bpm)))?.songs.slice(0, 12) ?? []) {
    n.cards += 1;
    if (s.e === 0) n.low += 1;
    if (s.e <= 1) n.quiet += 1;
    if (stepsFor(s.b).half) n.half += 1;
    if (s.h) n.list += 1;
    if (s.x === 1) n.explicit += 1;
    if (s.x === undefined) n.unknown += 1;
    if (pairs.has(s.id)) energy.push(pairs.get(s.id).refEnergy);
  }
}
const share = (x) => `${Math.round((100 * x) / n.cards)}%`;
console.log(`\nFirst 12 on all BPM pages (${n.cards} cards): low energy ${n.low}, low or medium ${share(n.quiet)}, two steps a beat ${share(n.half)}, on our running list ${share(n.list)}, explicit ${share(n.explicit)}, no explicit mark either way ${n.unknown}`);
if (energy.length) {
  energy.sort((a, b) => a - b);
  console.log(`Spotify's own energy for ${energy.length} of them: middle ${energy[energy.length >> 1]}, under 0.5 ${Math.round((100 * energy.filter((x) => x < 0.5).length) / energy.length)}%`);
}
