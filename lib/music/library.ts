import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { memo } from "@/lib/memo";
import { packCover, type EnergyLevel, type LibSong } from "./shared";
import { genreSlug } from "./catalog-rules";
import { scoreFromRank } from "./reach";
import { anthemIds } from "./anthems";
import { CORRECTIONS, isWrongSpotify } from "./corrections";
import deezer from "@/data/music-deezer.json";

/*
 * The playable library: every song with a trusted BPM and a cover. Read once
 * per request on the server (pages) and served compact to the Music Finder
 * through /api/music/library (cached at the edge for six hours).
 */

type Row = {
  id: string;
  title: string;
  artist: string;
  bpm: number | null;
  genre: string[] | null;
  energy: string | null;
  spotify_id: string | null;
  deezer_id: number | null;
  image_url: string | null;
  popularity: number | null;
  bpm_source: string | null;
  album: string | null;
  duration_ms: number | null;
  upvotes: number | null;
  downvotes: number | null;
  isrc: string | null;
};

const ENERGY: Record<string, EnergyLevel> = { low: 0, medium: 1, high: 2, extreme: 3 };

/**
 * Stored popularity (Deezer's 0..1,000,000 rank scale, already weighted
 * toward our US and UK readers by lib/music/reach.ts) to 0..100, spread so
 * chart songs land in the 70s to 90s.
 */
const popularityScore = (rank: number | null, votes: number) => {
  if (!rank) return Math.max(0, Math.min(100, 30 + votes * 5));
  return Math.max(0, Math.min(100, Math.round(scoreFromRank(rank)) + votes * 5));
};

/**
 * Deezer track id to [mark, plays rank], for the songs the pages and mixes show
 * first (scripts/music/check-deezer.mjs). 1 is explicit, 0 is not, 2 means the
 * label doesn't say: that and a song not looked up yet are both left unmarked.
 */
const DEEZER = deezer.tracks as unknown as Record<string, [0 | 1 | 2, number]>;

export const toLibSong = (row: Row): LibSong | null => {
  if (!row.bpm || !row.title || !row.artist) return null;
  const fix = CORRECTIONS.get(row.id);
  const mark = row.deezer_id ? DEEZER[String(row.deezer_id)]?.[0] : undefined;
  const fixed = fix?.bpm && fix.was === row.bpm ? fix.bpm : null;
  const genres = [...new Set((row.genre ?? []).map(genreSlug).filter(Boolean))];
  return {
    id: row.id,
    t: row.title,
    a: row.artist,
    b: fixed ?? row.bpm,
    e: ENERGY[row.energy ?? "medium"] ?? 1,
    g: genres,
    i: packCover(row.image_url),
    // Without an id the Spotify button searches for the title we show, which finds the right recording.
    s: isWrongSpotify(row.id, row.spotify_id) ? null : row.spotify_id,
    d: row.deezer_id ? Number(row.deezer_id) : null,
    p: popularityScore(row.popularity, (row.upvotes ?? 0) - (row.downvotes ?? 0)),
    // 30 seconds is the length of a preview, not of a song.
    ...(row.duration_ms && row.duration_ms > 30_000 ? { len: Math.round(row.duration_ms / 1000) } : {}),
    ...(mark === 0 || mark === 1 ? { x: mark } : {}),
    ...(row.bpm_source === "analysis-unsure" && !fixed ? { q: 1 as const } : {})
  };
};

export const LIB_COLUMNS = "id,title,artist,bpm,genre,energy,spotify_id,deezer_id,image_url,popularity,bpm_source,album,duration_ms,upvotes,downvotes,isrc";

/*
 * December 10, 2026: Supabase cut the project off for bandwidth (12.8 GB of
 * the free plan's 5 GB). 97% of it was this read: every new server instance
 * downloaded the whole library, about 96 times a day once it reached 20,000
 * songs. The library is now kept in Vercel's shared data cache in 32 slices
 * by id (one entry must stay under 2 MB), each re-read from Supabase at most
 * every six hours, so instances share one copy instead of fetching their own.
 * Slices are disjoint id ranges, so a fresh slice beside a stale one can't
 * repeat or drop a song.
 */
const SLICES = 32;
const LIBRARY_HOURS = 6;
export const LIBRARY_TAG = "music-library";

const sliceBound = (i: number) => (i * (256 / SLICES)).toString(16).padStart(2, "0") + "000000-0000-0000-0000-000000000000";

const readSlice = unstable_cache(
  async (slice: number): Promise<Row[]> => {
    const supabase = getSupabaseAdmin();
    if (!supabase) return [];
    const rows: Row[] = [];
    let after: string | null = null;
    for (let page = 0; page < 20; page += 1) {
      let query = supabase.from("music_songs").select(LIB_COLUMNS).not("bpm", "is", null).not("image_url", "is", null).gte("id", sliceBound(slice));
      if (slice + 1 < SLICES) query = query.lt("id", sliceBound(slice + 1));
      if (after) query = query.gt("id", after);
      const { data, error } = await query.order("id").limit(1000);
      // A failed read throws so the cache and cached pages keep their last good copy.
      if (error) throw new Error("music_songs read failed: " + error.message);
      const batch = (data ?? []) as unknown as Row[];
      rows.push(...batch);
      if (batch.length < 1000) break;
      after = batch[batch.length - 1].id;
    }
    return rows;
  },
  ["music-library-slice-v1"],
  { revalidate: LIBRARY_HOURS * 3600, tags: [LIBRARY_TAG] }
);

export async function readLibrary(): Promise<LibSong[]> {
  const slices = await Promise.all(Array.from({ length: SLICES }, (_, i) => readSlice(i)));
  const songs = slices
    .flat()
    .map(toLibSong)
    .filter((song): song is LibSong => Boolean(song));
  const anthems = anthemIds(songs);
  // Popularity first. Hundreds share the top score, so Deezer's own play rank settles those ties, not the alphabet.
  const plays = (song: LibSong) => (song.d ? DEEZER[String(song.d)]?.[1] ?? 0 : 0);
  return songs
    .map((song) => (anthems.has(song.id) ? { ...song, h: 1 as const } : song))
    .sort((a, b) => b.p - a.p || plays(b) - plays(a) || a.t.localeCompare(b.t));
}

/** One read per server instance every few minutes (lib/memo.ts), shared by every page it renders. */
export const getLibrary = cache(memo(readLibrary));
