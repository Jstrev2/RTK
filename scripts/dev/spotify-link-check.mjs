/*
 * Does the Spotify button open the recording we show? Reads the public title
 * of each linked track (open.spotify.com/oembed), one every 1.5 s, stopping
 * at the first refusal.
 *   node scripts/dev/spotify-link-check.mjs <songs.json> <out.json> [count]
 */
import fs from "node:fs";
const [input, output, n = "40"] = process.argv.slice(2);
const ALT = /\b(remix|live|acoustic|unplugged|revisited|stripped|mix|instrumental|sessions?)\b/i;
const tail = (t) => t.match(/(?:\(|\[| - )(.*)$/)?.[1] ?? "";
const songs = JSON.parse(fs.readFileSync(input, "utf8")).filter((s) => s.spotify_id && s.bpm).sort((a, b) => b.popularity - a.popularity);
const alt = songs.filter((s) => ALT.test(tail(s.title))).slice(0, Number(n));
const plain = songs.filter((s) => !ALT.test(tail(s.title))).filter((_, i) => i % 97 === 0).slice(0, Math.round(Number(n) / 2));
const rows = [];
for (const s of [...alt, ...plain]) {
  const r = await fetch(`https://open.spotify.com/oembed?url=https://open.spotify.com/track/${s.spotify_id}`);
  if (r.status === 403 || r.status === 429) { console.log("stopping:", r.status); break; }
  const title = r.ok ? (await r.json()).title : `HTTP ${r.status}`;
  rows.push({ ours: s.title, artist: s.artist, spotify: title, bpm: s.bpm, src: s.bpm_source, alt: alt.includes(s), same: ALT.test(tail(s.title)) === ALT.test(tail(title)) });
  await new Promise((d) => setTimeout(d, 1500));
}
fs.writeFileSync(output, JSON.stringify(rows, null, 1));
for (const g of [true, false]) { const l = rows.filter((r) => r.alt === g); console.log(g ? "remix/live/acoustic titles" : "plain titles", l.length, "link opens a different recording:", l.filter((r) => !r.same).length); }
for (const r of rows) if (!r.same || r.spotify.startsWith("HTTP")) console.log(`  shown "${r.ours}" (${r.artist}, ${r.bpm} BPM, ${r.src}) -> Spotify opens "${r.spotify}"`);
