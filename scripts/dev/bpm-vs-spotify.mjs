/*
 * Compare the library's BPM with Spotify's own audio-feature tempo, from the
 * public dataset huggingface.co/datasets/maharshipandya/spotify-tracks-dataset
 * (114,000 tracks with tempo, energy and an explicit flag).
 *   node scripts/dev/bpm-vs-spotify.mjs <songs.json> <dataset.csv> [matches.json]
 */
import fs from "node:fs";
import { loadLib } from "./bundle-lib.mjs";
const [songsFile, csvFile, out] = process.argv.slice(2);
const { stepsFor, isHoliday } = await loadLib("lib/music/shared.ts");
const { songKey } = await loadLib("lib/music/catalog-rules.ts");
const { scoreFromRank } = await loadLib("lib/music/reach.ts");

const parse = (text) => {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  return rows;
};
const [head, ...data] = parse(fs.readFileSync(csvFile, "utf8"));
const col = Object.fromEntries(head.map((h, i) => [h, i]));
const byId = new Map(), byKey = new Map();
for (const r of data) {
  if (r.length < head.length) continue;
  const t = { id: r[col.track_id], name: r[col.track_name], artist: r[col.artists].split(";")[0], tempo: Number(r[col.tempo]), explicit: r[col.explicit] === "True", energy: Number(r[col.energy]), pop: Number(r[col.popularity]) };
  if (!t.tempo) continue;
  byId.set(t.id, t);
  const k = songKey(t.name, t.artist);
  if (!byKey.has(k) || byKey.get(k).pop < t.pop) byKey.set(k, t);
}
const E = { low: 0, medium: 1, high: 2, extreme: 3 };
/** same: within 3%; octave: half or double; other: a different beat. */
export const compare = (b, t) => {
  const near = (x, y) => Math.abs(x - y) <= Math.max(2, 0.03 * y);
  if (near(b, t)) return "same";
  if (near(b * 2, t) || near(b, t * 2) || near(b * 4, t) || near(b, t * 4)) return "octave";
  return "other";
};
const songs = JSON.parse(fs.readFileSync(songsFile, "utf8")).filter((s) => s.bpm && !isHoliday({ t: s.title }));
const pairs = [];
for (const s of songs) {
  const hit = byId.get(s.spotify_id) ?? byKey.get(songKey(s.title, s.artist));
  if (!hit) continue;
  pairs.push({ id: s.id, t: s.title, a: s.artist, b: s.bpm, src: s.bpm_source, e: E[s.energy] ?? 1, p: Math.round(scoreFromRank(s.popularity ?? 0)), ref: Math.round(hit.tempo * 10) / 10, refName: hit.name, refEnergy: hit.energy, explicit: hit.explicit, d: s.deezer_id, verdict: compare(s.bpm, hit.tempo) });
}
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n)); return `${((100 * k) / n).toFixed(1)}% (${((100 * (c - h)) / d).toFixed(1)}-${((100 * (c + h)) / d).toFixed(1)}%, ${k}/${n})`; };
const count = (l, v) => l.filter((x) => x.verdict === v).length;
const line = (name, l) => l.length && console.log(name.padEnd(34), "same", wilson(count(l, "same"), l.length), "| half/double", wilson(count(l, "octave"), l.length), "| other beat", wilson(count(l, "other"), l.length));
console.log("matched", pairs.length, "of", songs.length);
line("all", pairs);
for (const src of ["analysis", "analysis-unsure", "deezer", "getsongbpm", "catalog"]) line("  " + src, pairs.filter((x) => x.src === src));
line("charted (p>=58)", pairs.filter((x) => x.p >= 58));
line("top (p>=90)", pairs.filter((x) => x.p >= 90));
const onPage = pairs.filter((x) => stepsFor(x.b));
line("shown on a stride (70-100, 140-200)", onPage);
line("  stored at 70-100", onPage.filter((x) => x.b <= 100));
line("  stored at 140-200", onPage.filter((x) => x.b >= 140));
line("stored off the beat (101-139)", pairs.filter((x) => !stepsFor(x.b)));
// What a runner feels: does the stride we print match the reference stride (within 5 steps)?
const falseFit = onPage.filter((x) => { const s = stepsFor(x.ref); return !s || Math.abs(s.steps - stepsFor(x.b).steps) > 5; });
const missed = pairs.filter((x) => !stepsFor(x.b) && stepsFor(x.ref));
console.log("shown on a stride the reference does not support:", wilson(falseFit.length, onPage.length));
console.log("hidden as off the beat though the reference fits a stride:", wilson(missed.length, pairs.filter((x) => !stepsFor(x.b)).length));
const small = pairs.filter((x) => x.verdict !== "other" && stepsFor(x.b) && stepsFor(x.ref));
const drift = small.map((x) => Math.abs(stepsFor(x.b).steps - stepsFor(x.ref).steps));
console.log("steps error when the beat is right: 0-1", ((100 * drift.filter((d) => d <= 1.05).length) / drift.length).toFixed(0) + "%, over 2:", ((100 * drift.filter((d) => d > 2.05).length) / drift.length).toFixed(0) + "%");
const ratios = {};
for (const x of pairs.filter((y) => y.verdict === "other")) { const r = x.b / x.ref; const names = { "2:3": 2 / 3, "3:4": 3 / 4, "4:3": 4 / 3, "3:2": 3 / 2, "4:5": 0.8, "5:4": 1.25 }; const hit = Object.entries(names).find(([, v]) => Math.abs(r / v - 1) < 0.03)?.[0] ?? "unrelated"; ratios[hit] = (ratios[hit] ?? 0) + 1; }
console.log("shape of the other-beat errors (ours : reference):", ratios);
console.log("explicit:", wilson(pairs.filter((x) => x.explicit).length, pairs.length), "charted", wilson(pairs.filter((x) => x.explicit && x.p >= 58).length, pairs.filter((x) => x.p >= 58).length));
console.log("Spotify energy by our level:", [0, 1, 2, 3].map((e) => { const l = pairs.filter((x) => x.e === e).map((x) => x.refEnergy).sort((a, b) => a - b); return `${e}: median ${l[Math.floor(l.length / 2)]?.toFixed(2)} (10-90%: ${l[Math.floor(l.length * 0.1)]?.toFixed(2)}-${l[Math.floor(l.length * 0.9)]?.toFixed(2)})`; }).join(" | "));
if (out) fs.writeFileSync(out, JSON.stringify(pairs));
