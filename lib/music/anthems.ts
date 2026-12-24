import { artistKey, titleKey } from "./catalog-rules";
import type { LibSong } from "./shared";
import anthemList from "@/data/music-anthems.json";

/**
 * data/music-anthems.json, the running songs everyone knows, found in the
 * library: same title and the same lead artist (or one name inside the other,
 * "Macklemore" in "Macklemore & Ryan Lewis"). One release per song: the most
 * popular.
 */
export const anthemIds = (songs: LibSong[]) => {
  const wanted = new Map<string, string[]>();
  for (const s of (anthemList as { songs: { title: string; artist: string }[] }).songs) {
    const t = titleKey(s.title);
    wanted.set(t, [...(wanted.get(t) ?? []), artistKey(s.artist).replace(/^the/, "")]);
  }
  const best = new Map<string, LibSong>();
  for (const song of songs) {
    const artists = wanted.get(titleKey(song.t));
    if (!artists) continue;
    const a = artistKey(song.a).replace(/^the/, "");
    if (!artists.some((b) => a === b || (b.length > 3 && a.includes(b)) || (a.length > 3 && b.includes(a)))) continue;
    const key = titleKey(song.t) + "|" + a;
    const have = best.get(key);
    if (!have || song.p > have.p) best.set(key, song);
  }
  return new Set([...best.values()].map((s) => s.id));
};
