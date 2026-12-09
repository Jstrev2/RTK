/*
 * Grows the song library from what our readers (mostly the US and UK)
 * actually play, and re-ranks it. Every stage resumes where it stopped;
 * working files live in .tmp/music/.
 *
 *   node scripts/music/run.mjs expand gather     spine: Spotify US/UK charts + all-time list (kworb), Billboard year-end, anthems
 *   node scripts/music/run.mjs expand match      find spine songs we lack on Deezer
 *   node scripts/music/run.mjs expand add        store them, BPM from the preview or Deezer
 *   node scripts/music/run.mjs expand fix        existing rows: half/double GetSongBPM slips, unreadable rows Deezer has a BPM for
 *   node scripts/music/run.mjs expand getsong    GetSongBPM for songs still without a BPM (slow)
 *   node scripts/music/run.mjs expand unsure     charted songs no source has a tempo for: use the preview reading the analyzer wasn't sure of
 *   node scripts/music/run.mjs expand versions   live/acoustic/unplugged rows when the studio song is there (--go deletes)
 *   node scripts/music/run.mjs expand audience   rows no English-speaking chart knows, by acts none of them know (--go deletes)
 *   node scripts/music/run.mjs expand reach      fresh Deezer rank for every row, weighted by the spine (lib/music/reach.ts)
 *   node scripts/music/run.mjs expand spotify-ids  Spotify ids from the kworb chart rows (no Spotify API calls)
 *   node scripts/music/run.mjs expand report
 *
 * Options: --limit N (any stage), --go (versions, audience).
 */
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { deezerSearchTrack, deezerTrack, getSongBpm, type DeezerTrack } from "../../lib/music/sources";
import { SONG_COLUMNS, analyzePreview, deezerDetails, libraryIndex, loadLibrary, rowFromDeezer, type SongRow } from "../../lib/music/ingest";
import { energyFromIntensity, foldTempo, isJunk, songKey, titleKey, artistKey, workoutTags, type Energy } from "../../lib/music/catalog-rules";
import { audiencePopularity, spineScore, type SpineEntry } from "../../lib/music/reach";

const dir = path.resolve(".tmp", "music");
fs.mkdirSync(dir, { recursive: true });
const file = (name: string) => path.join(dir, name);
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const LIMIT = Number(arg("--limit") ?? Infinity);
const GO = process.argv.includes("--go");
/** Deezer's Kids genre (95). The daily job also skips Classical and Films/Games; charted songs keep those. */
const DEEZER_KIDS = 95;

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

const readJsonl = <T>(name: string): T[] =>
  fs.existsSync(file(name))
    ? fs
        .readFileSync(file(name), "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as T)
    : [];
const appendJsonl = (name: string, value: unknown) => fs.appendFileSync(file(name), JSON.stringify(value) + "\n");

const pool = async <T>(items: T[], workers: number, fn: (item: T) => Promise<void>) => {
  let next = 0;
  let done = 0;
  const started = Date.now();
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < items.length) {
        const item = items[next++];
        try {
          await fn(item);
        } catch (error) {
          console.error("item failed:", (error as Error).message);
        }
        done += 1;
        if (done % 200 === 0) {
          const rate = done / ((Date.now() - started) / 1000);
          console.log(`  ${done}/${items.length} (${rate.toFixed(1)}/s, ~${Math.round((items.length - done) / rate / 60)} min left)`);
        }
      }
    })
  );
};

const fetchText = async (url: string) => {
  // Wikimedia throttles browser-looking agents from scripts; a plain client name is what it asks for.
  const agent = url.includes("wikipedia.org") ? "SongListBuilder/1.0 (research script)" : "Mozilla/5.0 (song library builder)";
  const response = await fetch(url, { headers: { "User-Agent": agent } });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.text();
};

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

/** Lead artist only: "A featuring B", "A with B", "A x B" -> "A". */
const leadArtist = (artist: string) =>
  artist
    .split(/\s+(?:featuring|feat\.?|ft\.?|with|duet with|x)\s+/i)[0]
    .split(/\s*,\s*/)[0]
    .trim();

/** A live, acoustic or demo take: the word sits in brackets or after " - " ("Live Like That" is a song). */
const LIVE = /(?:\(|\[|\s-\s)[^)\]]*\b((?<!to )live|acoustic|unplugged|demo|session)\b/i;

/* ---------- gather ---------- */

type KworbRow = { artist: string; title: string; streams: number; spotifyId?: string };

const parseKworbCountry = (html: string): KworbRow[] => {
  const rows: KworbRow[] = [];
  const re = /<a href="\.\.\/artist\/[^"]+">([^<]+)<\/a> - <a href="\.\.\/track\/([A-Za-z0-9]+)\.html">([^<]+)<\/a><\/div><\/td>([\s\S]*?)<\/tr>/g;
  for (const m of html.matchAll(re)) {
    const cells = [...m[4].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((c) => c[1]);
    const streams = Number((cells[cells.length - 1] ?? "").replace(/,/g, ""));
    rows.push({ artist: decode(m[1]), title: decode(m[3]), streams: streams || 0, spotifyId: m[2] });
  }
  return rows;
};

const parseKworbGlobal = (html: string): KworbRow[] => {
  const rows: KworbRow[] = [];
  for (const m of html.matchAll(/<tr><td class="text"><div>([^<]+)<\/div><\/td><td>([\d,]+)<\/td>/g)) {
    const text = decode(m[1]);
    const at = text.indexOf(" - ");
    if (at < 0) continue;
    rows.push({ artist: text.slice(0, at), title: text.slice(at + 3), streams: Number(m[2].replace(/,/g, "")) });
  }
  return rows;
};

/** Wiki markup to plain text: [[a|b]] -> b, [[a]] -> a, templates and refs gone. */
const unwiki = (s: string) =>
  s
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{sortname\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, "$1 $2")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();

const parseBillboard = (wikitext: string, year: number) => {
  const out: { title: string; artist: string; rank: number; year: number }[] = [];
  const table = wikitext.slice(wikitext.indexOf("{|"));
  const rows = table.split(/\n\|-[^\n]*/);
  for (const row of rows) {
    // Cells: "| 1 || "Title" || Artist", or one per line, or "! scope=row | 1".
    const cells = row
      .split(/\n[|!]|\|\||!!/)
      .map((c) => c.replace(/^[|!]/, "").trim())
      .map((c) => (/^[a-z]+="[^"]*"\s*\|/i.test(c) || /^scope=/.test(c) ? c.slice(c.indexOf("|") + 1).trim() : c))
      .filter(Boolean);
    if (cells.length < 3) continue;
    const rank = Number(unwiki(cells[0]).replace(/[^\d]/g, ""));
    if (!rank || rank > 100) continue;
    const titleCell = cells.find((c) => c.includes('"'));
    if (!titleCell) continue;
    const title = unwiki(titleCell).replace(/^"+|"+$/g, "").split('" / "')[0].replace(/"/g, "").trim();
    const artistCell = cells[cells.indexOf(titleCell) + 1];
    if (!title || !artistCell) continue;
    out.push({ title, artist: leadArtist(unwiki(artistCell)), rank, year });
  }
  return out;
};

async function gather() {
  const spine = new Map<string, SpineEntry>();
  const entry = (rawTitle: string, artist: string) => {
    // "LOVE. FEAT. ZACARI": a credit outside brackets isn't part of the title.
    const title = rawTitle.replace(/\s+(?:feat\.?|featuring|ft\.)\s.*$/i, "").trim();
    const key = songKey(title, leadArtist(artist));
    const existing = spine.get(key);
    if (existing) return existing;
    const created: SpineEntry = { title, artist: leadArtist(artist) };
    spine.set(key, created);
    return created;
  };

  for (const [market, url] of [
    ["us", "https://kworb.net/spotify/country/us_weekly_totals.html"],
    ["gb", "https://kworb.net/spotify/country/gb_weekly_totals.html"]
  ] as const) {
    const rows = parseKworbCountry(await fetchText(url)).sort((a, b) => b.streams - a.streams);
    rows.forEach((row, rank) => {
      const e = entry(row.title, row.artist);
      if (!e[market] || e[market]!.streams < row.streams) e[market] = { streams: row.streams, rank, of: rows.length };
      if (!e.spotifyId && row.spotifyId) e.spotifyId = row.spotifyId;
    });
    console.log(`kworb ${market}: ${rows.length}`);
  }

  const global = parseKworbGlobal(await fetchText("https://kworb.net/spotify/songs.html"));
  global.forEach((row, rank) => {
    const e = entry(row.title, row.artist);
    e.global = { streams: row.streams, rank, of: global.length };
  });
  console.log(`kworb global: ${global.length}`);

  // Every year's page in two requests (the API takes up to 50 titles at once; one page per call gets throttled).
  let billboard = 0;
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1970 }, (_, i) => 1970 + i);
  const pages = new Map<number, string>();
  for (let i = 0; i < years.length; i += 25) {
    const titles = years.slice(i, i + 25).map((y) => `Billboard Year-End Hot 100 singles of ${y}`);
    const url = `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(titles.join("|"))}`;
    const json = JSON.parse(await fetchText(url)) as { query?: { pages?: { title: string; revisions?: { slots?: { main?: { content?: string } } }[] }[] } };
    for (const page of json.query?.pages ?? []) {
      const year = Number(page.title.match(/(\d{4})$/)?.[1]);
      const content = page.revisions?.[0]?.slots?.main?.content;
      if (year && content) pages.set(year, content);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  for (const year of years) {
    const wikitext = pages.get(year);
    if (!wikitext) {
      console.warn(`  ${year}: no page`);
      continue;
    }
    const rows = parseBillboard(wikitext, year);
    if (rows.length < 90) console.warn(`  ${year}: only ${rows.length} rows parsed`);
    for (const row of rows) {
      const e = entry(row.title, row.artist);
      if (!e.billboard || e.billboard.rank > row.rank) e.billboard = { year, rank: row.rank };
    }
    billboard += rows.length;
  }
  console.log(`billboard: ${billboard}`);

  const anthems = JSON.parse(fs.readFileSync(path.resolve("data", "music-anthems.json"), "utf8")) as { songs: { title: string; artist: string }[] };
  for (const s of anthems.songs) entry(s.title, s.artist).anthem = true;
  console.log(`anthems: ${anthems.songs.length}`);

  const all = [...spine.values()];
  fs.writeFileSync(file("spine.json"), JSON.stringify(all));
  console.log(`spine: ${all.length} songs`);
}

const readSpine = () => JSON.parse(fs.readFileSync(file("spine.json"), "utf8")) as SpineEntry[];

/** Spine lookups: exact song key, then title with a looser artist check. */
const spineIndex = (spine: SpineEntry[]) => {
  const byKey = new Map<string, SpineEntry>();
  const byTitle = new Map<string, SpineEntry[]>();
  for (const e of spine) {
    byKey.set(songKey(e.title, e.artist), e);
    const t = titleKey(e.title);
    byTitle.set(t, [...(byTitle.get(t) ?? []), e]);
  }
  const looseArtist = (a: string) => artistKey(a).replace(/^the/, "");
  return (title: string, artist: string) => {
    const exact = byKey.get(songKey(title, artist));
    if (exact) return exact;
    const a = looseArtist(artist);
    return (byTitle.get(titleKey(title)) ?? []).find((e) => {
      const b = looseArtist(e.artist);
      return a.length > 2 && b.length > 2 && (a.includes(b) || b.includes(a));
    });
  };
};

/* ---------- match ---------- */

const VERSION = /\b(live|acoustic|unplugged|karaoke|instrumental|re-?recorded|rerecorded|demo|sped up|slowed|cover|tribute|remix|mix\b|edit\b|version)\b/i;

const pickDeezer = (hits: DeezerTrack[], title: string, artist: string) => {
  const t = titleKey(title);
  const a = artistKey(artist).replace(/^the/, "");
  const good = hits.filter((hit) => {
    if (titleKey(hit.title) !== t) return false;
    const b = artistKey(hit.artist.name).replace(/^the/, "");
    return a.length > 1 && b.length > 1 && (a === b || (a.length > 3 && b.includes(a)) || (b.length > 3 && a.includes(b)));
  });
  if (!good.length) return null;
  // The original release: no live/remix/re-recorded tag in the title or album, most popular first.
  const plain = good.filter((hit) => !VERSION.test(hit.title) && !VERSION.test(hit.album?.title ?? "") && !isJunk(hit.title, hit.artist.name));
  return (plain.length ? plain : []).sort((x, y) => (y.rank ?? 0) - (x.rank ?? 0))[0] ?? null;
};

type MatchLine = { key: string; deezerId: number | null };

async function match() {
  const spine = readSpine();
  const library = await loadLibrary(db, "id,title,artist,isrc,deezer_id");
  const find = spineIndex(spine);
  const have = new Set<SpineEntry>();
  for (const row of library) {
    if (LIVE.test(row.title)) continue;
    const e = find(row.title, row.artist);
    if (e) have.add(e);
  }
  const done = new Set(readJsonl<MatchLine>("spine-match.jsonl").map((l) => l.key));
  const todo = spine
    .filter((e) => !have.has(e) && !done.has(songKey(e.title, e.artist)))
    .sort((a, b) => spineScore(b) - spineScore(a))
    .slice(0, LIMIT);
  console.log(`spine ${spine.length}, in library ${have.size}, to match ${todo.length} (${done.size} done before)`);
  let found = 0;
  await pool(todo, 4, async (e) => {
    const hits = await deezerSearchTrack(e.title, e.artist);
    const hit = pickDeezer(hits, e.title, e.artist);
    if (hit) found += 1;
    appendJsonl("spine-match.jsonl", { key: songKey(e.title, e.artist), deezerId: hit?.id ?? null });
  });
  console.log(`matched ${found} of ${todo.length}`);
}

/* ---------- add ---------- */

type AddLine = { deezerId: number; key: string; added?: string; skipped?: string; bpm?: number | null; bpmSource?: string | null; deezerBpm?: number; analysisBpm?: number | null; trusted?: boolean };

const sourceFor = (e: SpineEntry) => (e.anthem ? "anthem" : e.us ? "chart-us" : e.gb ? "chart-gb" : e.billboard ? "billboard" : "chart-global");

async function add() {
  const spine = readSpine();
  const byKey = new Map(spine.map((e) => [songKey(e.title, e.artist), e]));
  const matches = readJsonl<MatchLine>("spine-match.jsonl").filter((l) => l.deezerId);
  const library = await loadLibrary(db);
  const index = libraryIndex(library);
  // A live take of a song doesn't count as having it.
  const plainKeys = new Set(library.filter((r) => !LIVE.test(r.title)).map((r) => songKey(r.title, r.artist)));
  const done = new Set(readJsonl<AddLine>("spine-add.jsonl").map((l) => l.deezerId));
  const seen = new Set<number>();
  const todo = matches
    .filter((l) => !done.has(l.deezerId!) && !index.byDeezer.has(l.deezerId!) && !seen.has(l.deezerId!) && seen.add(l.deezerId!))
    .map((l) => ({ line: l, entry: byKey.get(l.key)! }))
    .filter((x) => x.entry)
    .sort((a, b) => spineScore(b.entry) - spineScore(a.entry))
    .slice(0, LIMIT);
  console.log(`adding ${todo.length} songs (${done.size} done before)`);
  let added = 0;
  await pool(todo, 4, async ({ line, entry }) => {
    const id = line.deezerId!;
    const got = await deezerDetails(id);
    const skip = (why: string) => appendJsonl("spine-add.jsonl", { deezerId: id, key: line.key, skipped: why });
    if (!got) return skip("no record");
    const track = got.track;
    // A charted song from a soundtrack (KPop Demon Hunters, A Star Is Born) is still a hit: only kids' albums stay out.
    if (got.skip && got.mainGenre === DEEZER_KIDS) return skip("genre");
    if (isJunk(track.title, track.artist.name)) return skip("junk");
    if ((track.duration ?? 0) < 90 || (track.duration ?? 0) > 600) return skip("length");
    const isrc = track.isrc?.toUpperCase();
    if ((isrc && index.byIsrc.has(isrc)) || plainKeys.has(songKey(track.title, track.artist.name))) return skip("have it");

    const analysis = await analyzePreview(track.preview);
    const deezerBpm = Number(track.bpm) || 0;
    let bpm: number | null = null;
    let bpmSource: string | null = null;
    if (analysis?.trusted) {
      bpm = Math.round(foldTempo(analysis.bpm));
      bpmSource = "analysis";
    } else if (deezerBpm >= 50 && deezerBpm <= 220) {
      bpm = Math.round(foldTempo(deezerBpm));
      bpmSource = "deezer";
    }
    const energy: Energy = analysis ? energyFromIntensity(analysis.intensity) : "medium";
    const record: Record<string, unknown> = {
      ...rowFromDeezer(track, got.genres, sourceFor(entry)),
      popularity: audiencePopularity(track.rank, entry),
      bpm,
      bpm_source: bpmSource,
      bpm_checked_at: bpm ? new Date().toISOString() : null,
      energy,
      workout: workoutTags(bpm, energy),
      spotify_id: entry.spotifyId ?? null
    };
    let result = await db.from("music_songs").insert(record).select(SONG_COLUMNS).single();
    if (result.error?.code === "23505" && record.spotify_id) {
      result = await db.from("music_songs").insert({ ...record, spotify_id: null }).select(SONG_COLUMNS).single();
    }
    if (result.error || !result.data) return skip("insert: " + (result.error?.message ?? "no row"));
    const row = result.data as unknown as SongRow;
    if (row.isrc) index.byIsrc.set(row.isrc, row);
    index.byDeezer.set(id, row);
    index.byKey.set(songKey(row.title, row.artist), row);
    plainKeys.add(songKey(row.title, row.artist));
    added += 1;
    appendJsonl("spine-add.jsonl", {
      deezerId: id,
      key: line.key,
      added: row.id,
      bpm,
      bpmSource,
      deezerBpm,
      analysisBpm: analysis ? Math.round(analysis.bpm * 10) / 10 : null,
      trusted: analysis?.trusted ?? false
    });
  });
  console.log(`added ${added}`);
}

/* ---------- fix ---------- */

async function fix() {
  const rows = await loadLibrary(db);
  // GetSongBPM sometimes counts a song at half or double its beat (Bad Romance at 234, Crazy in Love at 51).
  const folds = rows.filter((r) => r.bpm_source === "getsongbpm" && r.bpm && (r.bpm < 62 || r.bpm > 205));
  for (const r of folds.slice(0, LIMIT)) {
    const bpm = r.bpm! < 62 ? r.bpm! * 2 : Math.round(r.bpm! / 2);
    await db.from("music_songs").update({ bpm, workout: workoutTags(bpm, (r.energy as Energy) ?? "medium") }).eq("id", r.id);
  }
  console.log(`folded ${folds.length} GetSongBPM tempos into the usual range`);

  // Songs whose preview gave no clear beat: Deezer often knows the tempo.
  const todo = rows.filter((r) => (r.bpm_source === "unreadable" || !r.bpm) && r.deezer_id).slice(0, LIMIT);
  console.log(`checking ${todo.length} songs without a BPM against Deezer`);
  let found = 0;
  await pool(todo, 4, async (r) => {
    const track = await deezerTrack(Number(r.deezer_id));
    const deezerBpm = Number(track?.bpm) || 0;
    if (deezerBpm < 50 || deezerBpm > 220) return;
    const bpm = Math.round(foldTempo(deezerBpm));
    const energy = (r.energy as Energy) ?? "medium";
    const update: Record<string, unknown> = { bpm, bpm_source: "deezer", bpm_checked_at: new Date().toISOString(), workout: workoutTags(bpm, energy) };
    if (!r.image_url && track?.album) update.image_url = track.album.cover_big ?? track.album.cover_xl ?? null;
    await db.from("music_songs").update(update).eq("id", r.id);
    found += 1;
  });
  console.log(`Deezer had a BPM for ${found}`);
}

/* ---------- getsong ---------- */

async function getsong() {
  const rows = await loadLibrary(db);
  const tried = new Set(readJsonl<{ id: string }>("spine-getsong.jsonl").map((l) => l.id));
  const todo = rows
    .filter((r) => (!r.bpm || r.bpm_source === "analysis-unsure") && !tried.has(r.id))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, LIMIT);
  console.log(`GetSongBPM for ${todo.length} songs without a BPM`);
  let found = 0;
  for (const [i, r] of todo.entries()) {
    const hit = await getSongBpm(r.title, [r.artist], { thorough: true });
    if (hit === undefined) {
      console.log("GetSongBPM unreachable; run again later.");
      return;
    }
    appendJsonl("spine-getsong.jsonl", { id: r.id, bpm: hit?.bpm ?? null });
    if (hit) {
      let bpm = Math.round(hit.bpm);
      if (bpm < 62) bpm *= 2;
      if (bpm > 205) bpm = Math.round(bpm / 2);
      await db
        .from("music_songs")
        .update({ bpm, bpm_source: "getsongbpm", bpm_checked_at: new Date().toISOString(), workout: workoutTags(bpm, (r.energy as Energy) ?? "medium") })
        .eq("id", r.id);
      found += 1;
    }
    if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${todo.length}, ${found} found`);
  }
  console.log(`found ${found} of ${todo.length}`);
}

/* ---------- unsure ---------- */

/*
 * Big hits that neither Deezer nor GetSongBPM has a tempo for (Rich Flex, White Iverson) still have
 * our own reading of the preview; the analyzer just wasn't confident. Those land on the same beat as
 * Deezer 87% of the time (95% for confident ones), so charted songs show with them rather than not at
 * all. bpm_source "analysis-unsure" marks them: getsong retries them, and any better source replaces them.
 */
async function unsure() {
  const lines = readJsonl<AddLine>("spine-add.jsonl").filter((l) => l.added && !l.bpm && l.analysisBpm);
  const reading = new Map(lines.map((l) => [l.added!, l.analysisBpm!]));
  const ids = [...reading.keys()].slice(0, LIMIT);
  let filled = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("music_songs").select("id,bpm,energy").in("id", ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as { id: string; bpm: number | null; energy: string | null }[]) {
      if (r.bpm) continue;
      const bpm = Math.round(foldTempo(reading.get(r.id)!));
      const { error: e } = await db
        .from("music_songs")
        .update({ bpm, bpm_source: "analysis-unsure", bpm_checked_at: new Date().toISOString(), workout: workoutTags(bpm, (r.energy as Energy) ?? "medium") })
        .eq("id", r.id)
        .is("bpm", null);
      if (!e) filled += 1;
    }
  }
  console.log(`filled ${filled} of ${ids.length} charted songs from the unsure preview reading`);
}

/* ---------- versions ---------- */

const saved = async () => {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("user_songs").select("song_id").range(from, from + 999);
    for (const r of (data ?? []) as { song_id: string }[]) ids.add(r.song_id);
    if (!data || data.length < 1000) break;
  }
  return ids;
};

/** Delete rows, keeping a copy of each in data/backups/ first so any can be put back. */
const deleteRows = async (ids: string[], why: string) => {
  if (!ids.length) return;
  const backup = path.resolve("data", "backups", `music-deleted-${new Date().toISOString().slice(0, 10)}.json`);
  const before = fs.existsSync(backup) ? (JSON.parse(fs.readFileSync(backup, "utf8")) as unknown[]) : [];
  const copies: unknown[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("music_songs").select("*").in("id", ids.slice(i, i + 200));
    for (const row of data ?? []) copies.push({ why, ...row });
  }
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.writeFileSync(backup, JSON.stringify([...before, ...copies], null, 1) + "\n");
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await db.from("music_songs").delete().in("id", ids.slice(i, i + 200));
    if (error) console.error(error.message);
  }
};

async function versions() {
  const rows = await loadLibrary(db);
  const keep = await saved();
  const plain = new Set(rows.filter((r) => !LIVE.test(r.title)).map((r) => songKey(r.title, r.artist)));
  const live = rows.filter((r) => LIVE.test(r.title) && !r.added_by && !keep.has(r.id));
  // Rows today's junk rules catch (cover acts, translated versions) that came in before the rules did.
  const junk = rows.filter((r) => isJunk(r.title, r.artist) && !r.added_by && !keep.has(r.id));
  const drop = [...live.filter((r) => plain.has(songKey(r.title, r.artist))), ...junk];
  const lone = live.filter((r) => !plain.has(songKey(r.title, r.artist)));
  console.log(`junk rows ${junk.length}; live/acoustic rows ${live.length}: ${drop.length - junk.length} have the studio song too, ${lone.length} don't`);
  console.log("drop:", drop.map((r) => r.title + " - " + r.artist).join(" | "));
  console.log("no studio version yet (match/add bring it in when the song is on the spine):", lone.map((r) => r.title + " - " + r.artist).join(" | "));
  if (GO) {
    await deleteRows(drop.map((r) => r.id), "version or junk");
    console.log(`deleted ${drop.length}`);
  }
}

/* ---------- audience ---------- */

/**
 * Rows no English-speaking chart has, by acts none of the charts know, with
 * a French, Portuguese, German, Dutch or Italian title: mostly French rap and
 * variété and Brazilian funk that Deezer's French playlists brought in.
 * Spanish stays (Latin music is a big part of the US audience), and so does
 * anything by an act the charts know. The popularity weighting (reach) does
 * the rest without deleting anything.
 */
const FOREIGN_WORDS =
  /(^|[\s(])(je|nous|vous|toi|moi|mon|mes|ton|les|des|une|avec|pour|dans|sur|qui|c'est|j'ai|ça|cœur|coeur|amour|soirée|quand|comme|tout|rien|jamais|encore|não|você|meu|minha|saudade|coração|ich|und|nicht|mein|liebe|dich|mich|het|een|niet|jij|mijn|zonder|perché|sono|amore|della|cuore)(?=$|[\s),!?.])/i;
const FOREIGN_LETTERS = /[àâçèêëîïôûùœæãõäö]/i;

async function audience() {
  const rows = await loadLibrary(db);
  const keep = await saved();
  const spine = readSpine();
  const find = spineIndex(spine);
  // Every act the charts know, whether or not their charting song is in the library.
  const known = new Set<string>(spine.map((e) => artistKey(e.artist)));
  const onSpine = new Set<string>();
  for (const r of rows) {
    if (find(r.title, r.artist)) {
      onSpine.add(r.id);
      known.add(artistKey(r.artist));
    }
  }
  const foreignTitle = (r: SongRow) => FOREIGN_WORDS.test(r.title) || FOREIGN_LETTERS.test(r.title);
  const unknownAct = (r: SongRow) => !known.has(artistKey(r.artist));
  // An act no chart knows with a quarter or more of its titles plainly foreign (Jul: "Ibiza" as well as "Toi et moi").
  const byAct = new Map<string, SongRow[]>();
  for (const r of rows) if (unknownAct(r)) byAct.set(artistKey(r.artist), [...(byAct.get(artistKey(r.artist)) ?? []), r]);
  const foreignAct = new Set([...byAct].filter(([, list]) => list.filter(foreignTitle).length / list.length >= 0.25).map(([key]) => key));
  const foreign = rows.filter((r) => {
    if (onSpine.has(r.id) || r.added_by || keep.has(r.id) || !unknownAct(r) || r.source === "user") return false;
    return foreignTitle(r) || foreignAct.has(artistKey(r.artist));
  });
  console.log(`on the spine: ${onSpine.size} of ${rows.length}; artists the spine knows: ${known.size}`);
  console.log(`out of audience: ${foreign.length}`);
  const byArtist = new Map<string, number>();
  for (const r of foreign) byArtist.set(r.artist, (byArtist.get(r.artist) ?? 0) + 1);
  console.log("top acts:", [...byArtist].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([a, n]) => `${a} ${n}`).join(", "));
  console.log("sample:", foreign.sort(() => Math.random() - 0.5).slice(0, 60).map((r) => `${r.title} - ${r.artist} [${r.isrc?.slice(0, 2)}]`).join(" | "));
  fs.writeFileSync(file("audience-drop.json"), JSON.stringify(foreign.map((r) => ({ id: r.id, title: r.title, artist: r.artist, isrc: r.isrc }))));
  if (GO) {
    await deleteRows(foreign.map((r) => r.id), "out of audience");
    console.log(`deleted ${foreign.length}`);
  }
}

/* ---------- reach ---------- */

async function reach() {
  const rows = await loadLibrary(db);
  const find = spineIndex(readSpine());
  // Fresh Deezer ranks (stored popularity is already weighted, so it can't be re-weighted).
  const cache = new Map(readJsonl<{ id: string; rank: number | null }>("ranks.jsonl").map((l) => [l.id, l.rank]));
  const todo = rows.filter((r) => r.deezer_id && !cache.has(r.id)).slice(0, LIMIT);
  console.log(`Deezer ranks for ${todo.length} songs (${cache.size} cached)`);
  await pool(todo, 4, async (r) => {
    const track = await deezerTrack(Number(r.deezer_id));
    const rank = track?.rank ?? null;
    cache.set(r.id, rank);
    appendJsonl("ranks.jsonl", { id: r.id, rank });
  });
  let changed = 0;
  let spineCount = 0;
  const updates: { id: string; popularity: number }[] = [];
  for (const r of rows) {
    const entry = find(r.title, r.artist);
    if (entry) spineCount += 1;
    const rank = cache.get(r.id) ?? r.popularity ?? 0;
    const popularity = audiencePopularity(rank, entry);
    if (Math.abs(popularity - (r.popularity ?? 0)) > 2000) updates.push({ id: r.id, popularity });
  }
  await pool(updates, 6, async (u) => {
    const { error } = await db.from("music_songs").update({ popularity: u.popularity }).eq("id", u.id);
    if (!error) changed += 1;
  });
  console.log(`${spineCount} of ${rows.length} songs are on the spine; updated ${changed} popularities`);
}

/* ---------- spotify ids ---------- */

/**
 * kworb's chart rows carry each song's Spotify track id: fill in the songs
 * that have none, with no Spotify API calls (the app's quota is tiny). A
 * clash means another row already holds that id; it is left alone.
 */
async function spotifyIds() {
  const rows = await loadLibrary(db);
  const find = spineIndex(readSpine());
  const taken = new Set(rows.map((r) => r.spotify_id).filter(Boolean));
  const todo = rows
    .filter((r) => !r.spotify_id && !LIVE.test(r.title))
    .map((r) => ({ row: r, id: find(r.title, r.artist)?.spotifyId }))
    .filter((x): x is { row: SongRow; id: string } => Boolean(x.id) && !taken.has(x.id!))
    .slice(0, LIMIT);
  console.log(`Spotify ids from the charts for ${todo.length} songs`);
  let saved = 0;
  await pool(todo, 6, async ({ row, id }) => {
    if (taken.has(id)) return;
    taken.add(id);
    const { error } = await db.from("music_songs").update({ spotify_id: id }).eq("id", row.id);
    if (!error) saved += 1;
  });
  console.log(`saved ${saved}`);
}

/* ---------- report ---------- */

async function report() {
  const rows = await loadLibrary(db);
  const visible = rows.filter((r) => r.bpm && r.image_url);
  const tally = (list: SongRow[], f: (r: SongRow) => string) => {
    const m = new Map<string, number>();
    for (const r of list) m.set(f(r), (m.get(f(r)) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  console.log(`rows ${rows.length}, visible ${visible.length}`);
  console.log("bpm source", tally(rows, (r) => r.bpm_source ?? "none"));
  console.log("source", tally(visible, (r) => r.source ?? "none"));
}

const stages: Record<string, () => Promise<void>> = { gather, match, add, fix, getsong, unsure, versions, audience, reach, "spotify-ids": spotifyIds, report };
const stage = process.argv[2];
if (!stages[stage]) {
  console.error("stages:", Object.keys(stages).join(", "));
  process.exit(1);
}
await stages[stage]();
