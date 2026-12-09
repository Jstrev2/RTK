/*
 * How popular a song is with the site's readers (mostly the US and UK),
 * stored in music_songs.popularity on Deezer's rank scale (0..1,000,000) so
 * everything that sorts by it keeps working.
 *
 * Deezer's own rank leans French (its biggest market), so on its own it put
 * French rap at the top of "Popular". The English-market spine fixes that:
 *   - Spotify's US and UK weekly charts (every song that ever charted, with
 *     its total chart streams, from kworb.net),
 *   - Spotify's most-streamed songs of all time (kworb.net),
 *   - Billboard's year-end Hot 100 (Wikipedia, 1970 on),
 *   - data/music-anthems.json, the running songs everyone knows.
 * A song on the spine gets the higher of its Deezer rank and its spine
 * score; a song off it counts for 70% of its Deezer rank, which keeps it
 * under every charted song (score 56 at most, against 58 for the bottom of
 * the UK chart), so the songs our readers actually play come first. Rebuilt by scripts/music/expand.ts.
 */

export type SpineEntry = {
  title: string;
  artist: string;
  /** Spotify US weekly-chart total streams, its rank within that list (0 = top) and the list's length. */
  us?: { streams: number; rank: number; of: number };
  gb?: { streams: number; rank: number; of: number };
  global?: { streams: number; rank: number; of: number };
  /** Best Billboard year-end Hot 100 placing. */
  billboard?: { year: number; rank: number };
  anthem?: boolean;
  spotifyId?: string;
};

/** Score 0..100 on the same curve the pages use (library.ts). */
export const scoreFromRank = (rank: number) => Math.pow(Math.max(0, rank) / 1_000_000, 1.6) * 100;
export const rankFromScore = (score: number) => Math.round(Math.pow(Math.min(100, Math.max(0, score)) / 100, 1 / 1.6) * 1_000_000);

const percentile = (x: { rank: number; of: number }) => 1 - x.rank / Math.max(1, x.of - 1);

/** The spine's own score, 0..100 (0 = not on it). */
export const spineScore = (entry: SpineEntry | undefined) => {
  if (!entry) return 0;
  const parts: number[] = [];
  if (entry.us) parts.push(62 + 36 * percentile(entry.us));
  if (entry.gb) parts.push(58 + 34 * percentile(entry.gb));
  if (entry.global) parts.push(78 + 21 * percentile(entry.global));
  if (entry.billboard) parts.push(90 - (20 * (entry.billboard.rank - 1)) / 99);
  if (entry.anthem) parts.push(93);
  if (!parts.length) return 0;
  // A little extra for a song that shows up on several lists.
  return Math.min(99, Math.max(...parts) + 1.5 * (parts.length - 1));
};

/** Off the spine, a song counts for this share of its Deezer rank. */
export const OFF_SPINE = 0.7;
/** The lowest score a song on the spine can have: at or above it means "on the charts". */
export const CHART_FLOOR = 58;

/** The popularity to store: on Deezer's rank scale, audience-weighted. */
export const audiencePopularity = (deezerRank: number | null | undefined, entry: SpineEntry | undefined) => {
  const rank = deezerRank ?? 0;
  const spine = spineScore(entry);
  if (!spine) return Math.round(rank * OFF_SPINE);
  return Math.max(rank, rankFromScore(spine));
};
