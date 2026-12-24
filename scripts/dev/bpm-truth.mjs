/*
 * Is the library's BPM right? Compares it with tempos printed in Wikipedia's
 * song articles (usually from the published sheet music) and, separately, with
 * Deezer's own tempo field.
 *
 *   node scripts/dev/bpm-truth.mjs sample  <songs.json> <sample.json>          pick a seeded, stratified sample
 *   node scripts/dev/bpm-truth.mjs wiki    <sample.json> <wiki.jsonl>          one Wikipedia API read per song, 1.2 s apart
 *   node scripts/dev/bpm-truth.mjs deezer  <sample.json> <deezer.jsonl>        one public Deezer API read per song, 0.6 s apart
 *
 * songs.json comes from scripts/dev/snapshot-table.mjs music_songs. Reads are
 * resumable: songs already in the output file are skipped.
 */
import fs from "node:fs";
import { loadLib } from "./bundle-lib.mjs";

const [stage, input, output] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

if (stage === "sample") {
  const { stepsFor, runnable, isHoliday } = await loadLib("lib/music/shared.ts");
  const { scoreFromRank } = await loadLib("lib/music/reach.ts");
  const E = { low: 0, medium: 1, high: 2, extreme: 3 };
  const songs = read(input).filter((s) => s.bpm).map((s) => ({ id: s.id, t: s.title, a: s.artist, b: s.bpm, e: E[s.energy] ?? 1, src: s.bpm_source, d: s.deezer_id, p: Math.round(scoreFromRank(s.popularity ?? 0)) }));
  songs.sort((x, y) => y.p - x.p || x.t.localeCompare(y.t));
  const picked = new Map();
  const put = (s, stratum) => picked.set(s.id, { ...s, strata: [...(picked.get(s.id)?.strata ?? []), stratum] });
  // 1. What a visitor sees first: the top 12 cards of every BPM page.
  const browse = songs.filter((s) => !isHoliday(s));
  for (let bpm = 140; bpm <= 200; bpm += 1) browse.filter((s) => runnable(s) && (s.b === bpm || Math.abs(s.b * 2 - bpm) <= 1)).slice(0, 12).forEach((s) => put(s, "shown-first"));
  // 2. A random draw of charted songs from each BPM source.
  const random = rng(20261223);
  for (const [src, n] of [["analysis", 420], ["analysis-unsure", 260], ["getsongbpm", 260], ["deezer", 260]]) {
    const pool = browse.filter((s) => s.src === src && s.p >= 58).map((s) => ({ s, r: random() })).sort((x, y) => x.r - y.r);
    pool.slice(0, n).forEach(({ s }) => put(s, "random-" + src));
  }
  const list = [...picked.values()].map((s) => ({ ...s, steps: stepsFor(s.b)?.steps ?? null }));
  fs.writeFileSync(output, JSON.stringify(list));
  const n = {};
  for (const s of list) for (const k of s.strata) n[k] = (n[k] ?? 0) + 1;
  console.log(list.length, n);
} else {
  const done = new Set(fs.existsSync(output) ? fs.readFileSync(output, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).id) : []);
  const todo = read(input).filter((s) => !done.has(s.id));
  const flat = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const bare = (t) => t.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+.*$/, "").trim();
  let failures = 0;
  for (const [i, s] of todo.entries()) {
    const line = { id: s.id, t: s.t, a: s.a, b: s.b, src: s.src, p: s.p, strata: s.strata };
    try {
      if (stage === "deezer") {
        const r = await fetch(`https://api.deezer.com/track/${s.d}`, { headers: { "User-Agent": "tempo-check/1.0" } });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const d = await r.json();
        if (d.error) line.error = d.error.message;
        else Object.assign(line, { deezer: d.bpm, explicit: d.explicit_lyrics, rank: d.rank });
        await wait(600);
      } else {
        const lead = s.a.split(/,|&| feat\.? | x /i)[0].trim();
        const search = `intitle:"${bare(s.t).replace(/"/g, "")}" "${lead.replace(/"/g, "")}" "beats per minute"`;
        const u = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", format: "json", formatversion: "2", generator: "search", gsrsearch: search, gsrlimit: "1", prop: "extracts", explaintext: "1", exlimit: "1", maxlag: "5" });
        const r = await fetch(u, { headers: { "User-Agent": "tempo-check/1.0 (one-off research script)" } });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const page = (await r.json()).query?.pages?.[0];
        if (page) {
          line.page = page.title;
          const text = page.extract ?? "";
          const head = flat(text.slice(0, 900));
          line.titleOk = flat(page.title.replace(/\(.*\)/, "")) === flat(bare(s.t));
          line.artistOk = head.includes(flat(lead).replace(/^the /, ""));
          line.tempos = [...text.matchAll(/(\d{2,3})(?:\.\d+)?(?:\s*(?:–|-|to|and)\s*(\d{2,3}))?\s*(?:beats per minute|bpm)/gi)].slice(0, 6).map((m) => ({ v: Number(m[1]), v2: m[2] ? Number(m[2]) : undefined, ctx: text.slice(Math.max(0, m.index - 130), m.index + 60).replace(/\s+/g, " ") }));
        }
        await wait(1200);
      }
      failures = 0;
    } catch (e) {
      line.error = String(e.message);
      failures += 1;
      // A refusal (403, 429) means stop, not try again.
      if (/HTTP 4/.test(e.message) || failures >= 4) { console.error("stopping:", e.message); process.exit(1); }
      await wait(8000);
      continue;
    }
    fs.appendFileSync(output, JSON.stringify(line) + "\n");
    if (i % 100 === 99) console.log(`${i + 1}/${todo.length}`);
  }
  console.log("done");
}
