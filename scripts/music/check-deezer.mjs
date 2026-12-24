/*
 * Fills data/music-deezer.json: for the songs our pages and mixes show first,
 * whether the label marks the recording explicit, and Deezer's play rank
 * (it settles the hundreds of ties at the top of our popularity score).
 *
 *   node scripts/music/check-deezer.mjs            songs not in the file yet
 *   node scripts/music/check-deezer.mjs --list     only count them
 *   node scripts/music/check-deezer.mjs --refresh  look every one up again
 *
 * Deezer's public API, no key: one track at a time, two a second. The limit
 * other developers report is 50 in 5 seconds; this stays near 10. It stops at
 * the first refusal and keeps what it has, so running it again carries on.
 * Each entry is [mark, rank]: 1 explicit, 0 not explicit, 2 the label gives no
 * word either way. Deezer's plain explicit_lyrics field says "false" for that
 * last kind too, so it can't be used on its own. A song marked 2, or not looked
 * up yet, is never called clean.
 */
import "../load-env.mjs";
import fs from "node:fs";
import { loadLib } from "../dev/bundle-lib.mjs";

const FILE = new URL("../../data/music-deezer.json", import.meta.url);
const CARDS = 48;
const list = process.argv.includes("--list");
const refresh = process.argv.includes("--refresh");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const pages = await loadLib("lib/content/music.ts");
const { runnable, offBeatPick, runScore, stepsFor } = await loadLib("lib/music/shared.ts");
const { getLibrary } = await loadLib("lib/music/library.ts");
const songs = await getLibrary();
const index = await pages.getMusicIndex();

const want = new Set();
const add = (some) => some.forEach((s) => s.d && want.add(s.d));
const models = [
  ...index.bpms.map((b) => pages.getBpmPage(String(b.bpm))),
  ...index.paces.map((p) => pages.getPacePage(p.slug)),
  ...index.genres.map((g) => pages.getGenrePage(g.slug)),
  ...pages.WORKOUTS.map((w) => pages.getWorkoutPage(w.slug)),
  pages.getAnthemPage()
];
for (const model of await Promise.all(models)) add(model?.songs.slice(0, CARDS) ?? []);
add(index.popular);
// Artist pages open on their best few.
for (const a of index.artists) add((await pages.getArtistPage(a.slug))?.songs.slice(0, 6) ?? []);
// Mixes: the best songs at every stride, whatever the run, and the big ones off the beat.
const best = [...songs].sort((a, b) => runScore(b) - runScore(a));
for (let steps = 140; steps <= 200; steps += 1) add(best.filter((s) => runnable(s) && Math.abs(stepsFor(s.b).steps - steps) <= 3).slice(0, 120));
add(best.filter((s) => offBeatPick(s)).slice(0, 400));
// Ties at the top of the popularity score.
add(songs.filter((s) => s.p >= 98));

const file = JSON.parse(fs.readFileSync(FILE, "utf8"));
const todo = [...want].filter((id) => refresh || !file.tracks[id]);
console.log(`${songs.length} songs, ${want.size} shown first, ${todo.length} to look up (about ${Math.ceil(todo.length / 120)} minutes)`);
if (list) process.exit(0);

const save = () => {
  file.checked = new Date().toISOString().slice(0, 10);
  file.tracks = Object.fromEntries(Object.entries(file.tracks).sort((a, b) => a[0] - b[0]));
  fs.writeFileSync(FILE, JSON.stringify(file).replace(/\],"/g, '],\n"') + "\n");
};
// explicit_content_lyrics: 0 not explicit, 1 explicit, 3 edited (a clean version); the rest mean unknown or in part.
const markOf = (track) => (track.explicit_lyrics || track.explicit_content_lyrics === 1 ? 1 : [0, 3].includes(track.explicit_content_lyrics) ? 0 : 2);
let done = 0;
let gone = 0;
for (const id of todo) {
  const started = Date.now();
  let body;
  try {
    const res = await fetch(`https://api.deezer.com/track/${id}`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) {
      console.log(`Deezer answered ${res.status}: stopping. Run it again later.`);
      break;
    }
    body = await res.json();
  } catch (error) {
    console.log(`No answer for ${id} (${error.name}): skipped`);
    await wait(5000);
    continue;
  }
  if (body.error?.code === 800) gone += 1; // no such track any more
  else if (body.error) {
    console.log(`Deezer said "${body.error.message}": stopping. Run it again later.`);
    break;
  } else file.tracks[id] = [markOf(body), body.rank ?? 0];
  done += 1;
  if (done % 200 === 0) {
    save();
    console.log(`${done} of ${todo.length}`);
  }
  await wait(Math.max(0, 500 - (Date.now() - started)));
}
save();
const all = Object.values(file.tracks);
console.log(`finished: ${all.length} songs in the file, ${all.filter((t) => t[0] === 1).length} explicit, ${all.filter((t) => t[0] === 2).length} the label doesn't say, ${gone} no longer on Deezer`);
