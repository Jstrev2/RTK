import { cache } from "react";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { memo } from "@/lib/memo";
import { packCover, type EnergyLevel, type LibSong } from "./shared";
import { genreSlug } from "./catalog-rules";
import { scoreFromRank } from "./reach";

/*
 * The playable library: every song with a trusted BPM and a cover. Read once
 * per request on the server (pages) and served compact to the Music Finder
 * through /api/music/library (cached at the edge for an hour).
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

export const toLibSong = (row: Row): LibSong | null => {
  if (!row.bpm || !row.title || !row.artist) return null;
  const genres = [...new Set((row.genre ?? []).map(genreSlug).filter(Boolean))];
  return {
    id: row.id,
    t: row.title,
    a: row.artist,
    b: row.bpm,
    e: ENERGY[row.energy ?? "medium"] ?? 1,
    g: genres,
    i: packCover(row.image_url),
    s: row.spotify_id,
    d: row.deezer_id ? Number(row.deezer_id) : null,
    p: popularityScore(row.popularity, (row.upvotes ?? 0) - (row.downvotes ?? 0)),
    ...(row.duration_ms ? { len: Math.round(row.duration_ms / 1000) } : {})
  };
};

export const LIB_COLUMNS = "id,title,artist,bpm,genre,energy,spotify_id,deezer_id,image_url,popularity,bpm_source,album,duration_ms,upvotes,downvotes,isrc";

export async function readLibrary(): Promise<LibSong[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];
  const rows: Row[] = [];
  // Paged by id (each page starts after the last id), not by offset: Next's
  // data cache can return an hours-old copy of one page beside a fresh copy
  // of the next, and offsets shift whenever songs are added, which repeated
  // some songs and dropped others.
  let after: string | null = null;
  for (let page = 0; page < 100; page += 1) {
    let query = supabase.from("music_songs").select(LIB_COLUMNS).not("bpm", "is", null).not("image_url", "is", null).order("id").limit(1000);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    // A failed read throws so a cached page keeps its last good copy.
    if (error) throw new Error("music_songs read failed: " + error.message);
    if (!data?.length) break;
    const batch = data as unknown as Row[];
    rows.push(...batch);
    if (batch.length < 1000) break;
    after = batch[batch.length - 1].id;
  }
  return rows
    .map(toLibSong)
    .filter((song): song is LibSong => Boolean(song))
    .sort((a, b) => b.p - a.p);
}

/** One read per server instance every few minutes (lib/memo.ts), shared by every page it renders. */
export const getLibrary = cache(memo(readLibrary));
