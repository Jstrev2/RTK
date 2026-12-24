import corrections from "../../data/music-corrections.json";

/**
 * Reviewed fixes to single songs, applied as the library loads. Each one names
 * the value it replaces (`was`, `wrongSpotify`): once the database has another,
 * the fix stops applying. Reasons and sources are in the file.
 */
export type Correction = { was?: number; bpm?: number; wrongSpotify?: string };

export const CORRECTIONS = new Map(Object.entries(corrections.songs as Record<string, Correction>));

/** True when the Spotify id stored for this song is known to be another recording. */
export const isWrongSpotify = (songId: string, spotifyId: string | null) => spotifyId !== null && CORRECTIONS.get(songId)?.wrongSpotify === spotifyId;
