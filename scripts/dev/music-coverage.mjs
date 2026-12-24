/*
 * What the Music Finder and the /music pages give back, over their whole
 * input space, using the site's own code.
 *   node scripts/dev/music-coverage.mjs <library.json from /api/music/library?v=3>
 */
import fs from "node:fs";
import { loadLib } from "./bundle-lib.mjs";
const m = await loadLib("lib/music/shared.ts");
const rules = await loadLib("lib/music/catalog-rules.ts");
const lib = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).rows.map(m.unpackSong);
const evergreen = lib.filter((s) => !m.isHoliday(s));
const { stepsFor, runnable, buildPlaylist } = m;
const pct = (a, b) => ((100 * a) / b).toFixed(1) + "%";
const q = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];

console.log("== library", lib.length, "holiday", lib.length - evergreen.length);
const fit = evergreen.map((s) => stepsFor(s.b));
console.log("on the beat 140-200:", fit.filter((f) => f && !f.half).length, "| half-time 70-100:", fit.filter((f) => f?.half).length, "| fits no stride (101-139, <70):", fit.filter((f) => !f).length);
console.log("energy 0..3:", [0, 1, 2, 3].map((e) => evergreen.filter((s) => s.e === e).length).join(" "));

console.log("\n== songs within 3 steps of a stride, by energy (0/1/2/3), charted (p>=58) in brackets");
for (let t = 145; t <= 195; t += 5) {
  const near = evergreen.filter((s) => runnable(s) && Math.abs(stepsFor(s.b).steps - t) <= 3);
  console.log(t, near.length, "|", [0, 1, 2, 3].map((e) => `${near.filter((s) => s.e === e).length} (${near.filter((s) => s.e === e && s.p >= 58).length})`).join("  "), "| true-tempo", near.filter((s) => s.b >= 140).length);
}
console.log("\n== thinnest genre x stride (within 3) x energy cells");
const cells = [];
for (const g of m.GENRES) for (let t = 145; t <= 195; t += 5) for (const e of [1, 2, 3]) cells.push({ g: g.slug, t, e, n: evergreen.filter((s) => s.g.includes(g.slug) && s.e === e && runnable(s) && Math.abs(stepsFor(s.b).steps - t) <= 3).length });
for (const g of m.GENRES) { const c = cells.filter((x) => x.g === g.slug); console.log(g.slug.padEnd(11), "total", String(evergreen.filter((s) => s.g.includes(g.slug)).length).padStart(5), "cells <10:", c.filter((x) => x.n < 10).length, "/", c.length, "min", Math.min(...c.map((x) => x.n))); }
console.log("no genre at all:", evergreen.filter((s) => !s.g.length).length);

console.log("\n== every playlist the finder can build");
const RUN_ENERGY = { easy: 1, long: 1, tempo: 2, intervals: 3, race: 3 };
const rows = [];
const key = (s) => rules.songKey(s.t, s.a);
for (const steps of [145, 150, 155, 160, 166, 172, 178, 185, 190, 195])
  for (const run of Object.keys(RUN_ENERGY))
    for (const minutes of [20, 30, 45, 60, 90, 120])
      for (const genres of [[], ...m.GENRES.map((g) => [g.slug])]) {
        const r = m.RUN_TYPES.find((x) => x.id === run);
        const energy = Math.max(m.energyForFeel(r.feel), RUN_ENERGY[run]);
        const phases = buildPlaylist(lib, { steps, energy, minutes, genres, runType: run, seed: 1, offBeat: false });
        const tracks = phases.flatMap((p) => p.tracks);
        const secs = tracks.reduce((n, t) => n + (t.song.len ?? 215), 0) / 60;
        rows.push({ steps, run, minutes, genre: genres[0] ?? "any", n: tracks.length, secs, ratio: secs / minutes, half: tracks.filter((t) => t.song.b < 105).length, off: tracks.map((t) => m.fitOf(t.song, t.slot.steps)?.off ?? 99), inGenre: genres.length ? tracks.filter((t) => t.song.g.includes(genres[0])).length / tracks.length : 1, holiday: tracks.filter((t) => m.isHoliday(t.song)).length, dupes: tracks.length - new Set(tracks.map((t) => key(t.song))).size, leadMax: Math.max(...Object.values(tracks.reduce((o, t) => ((o[rules.artistKey(t.song.a)] = (o[rules.artistKey(t.song.a)] ?? 0) + 1), o), {}))), energyMiss: tracks.filter((t) => Math.abs(t.song.e - t.slot.energy) >= 2).length, pops: tracks.map((t) => t.song.p) });
      }
console.log("combinations", rows.length);
const any = rows.filter((r) => r.genre === "any");
console.log("length vs asked (any genre): median ratio", q(any.map((r) => r.ratio), 0.5).toFixed(2), "min", q(any.map((r) => r.ratio), 0).toFixed(2), "max", q(any.map((r) => r.ratio), 0.999).toFixed(2), "| shorter than the run:", pct(any.filter((r) => r.ratio < 0.97).length, any.length));
console.log("all combos shorter than run by >5%:", pct(rows.filter((r) => r.ratio < 0.95).length, rows.length), "by >10%:", pct(rows.filter((r) => r.ratio < 0.9).length, rows.length));
console.log("half-time share of tracks (any genre) by steps:", [145, 150, 155, 160, 166, 172, 178, 185, 190, 195].map((s) => { const x = any.filter((r) => r.steps === s); return s + ":" + pct(x.reduce((n, r) => n + r.half, 0), x.reduce((n, r) => n + r.n, 0)); }).join(" "));
console.log("songs over 3 steps off (any):", pct(any.flatMap((r) => r.off).filter((o) => o > 3).length, any.flatMap((r) => r.off).length), " (genre picked):", pct(rows.flatMap((r) => r.off).filter((o) => o > 3).length, rows.flatMap((r) => r.off).length));
console.log("genre purity: combos under 100% in genre", rows.filter((r) => r.inGenre < 1).length, "| worst:", rows.filter((r) => r.inGenre < 1).sort((a, b) => a.inGenre - b.inGenre).slice(0, 8).map((r) => `${r.genre} ${r.steps} ${r.run} ${r.minutes}m ${pct(r.inGenre, 1)}`).join("; "));
console.log("combos with holiday songs today:", pct(rows.filter((r) => r.holiday).length, rows.length), "| any-genre:", pct(any.filter((r) => r.holiday).length, any.length), "| share of tracks", pct(any.reduce((n, r) => n + r.holiday, 0), any.reduce((n, r) => n + r.n, 0)));
console.log("combos with the same song twice:", rows.filter((r) => r.dupes).length, "| lead artist 3+ times:", pct(rows.filter((r) => r.leadMax > 2).length, rows.length), "max", Math.max(...rows.map((r) => r.leadMax)));
console.log("energy 2+ levels off the slot, share of tracks:", pct(rows.reduce((n, r) => n + r.energyMiss, 0), rows.reduce((n, r) => n + r.n, 0)));

console.log("\n== New mix: how much changes, 30 min, any genre");
for (const [run, steps] of [["easy", 160], ["long", 166], ["tempo", 172], ["race", 178]]) {
  const energy = Math.max(m.energyForFeel(m.RUN_TYPES.find((x) => x.id === run).feel), RUN_ENERGY[run]);
  // Like the New mix button: songs from the last eight mixes wait their turn.
  const lists = [];
  for (let i = 0; i < 30; i += 1) lists.push(buildPlaylist(evergreen, { steps, energy, minutes: 30, genres: [], runType: run, seed: i + 1, recent: new Set(lists.slice(-8).flat().map((x) => x.id)) }).flatMap((p) => p.tracks.map((t) => t.song)));
  const freq = new Map();
  for (const l of lists) for (const s of l) freq.set(s.t + " - " + s.a, (freq.get(s.t + " - " + s.a) ?? 0) + 1);
  const overlap = lists.slice(1).map((l, i) => l.filter((s) => lists[i].some((x) => x.id === s.id)).length / l.length);
  const pool = evergreen.filter((s) => runnable(s) && Math.abs(stepsFor(s.b).steps - steps) <= 3).length;
  console.log(run, steps, "songs per mix", lists[0].length, "| distinct songs over 30 mixes", freq.size, "of", pool, "that fit | overlap with the mix before", pct(q(overlap, 0.5), 1), "| in the most mixes:", [...freq].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} (${n}/30)`).join("; "));
}
