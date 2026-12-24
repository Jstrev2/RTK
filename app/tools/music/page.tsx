import { getLibrary } from "@/lib/music/library";
import { DEFAULTS, planOf } from "@/lib/music/finder-store";
import { buildPlaylist } from "@/lib/music/shared";
import MusicFinder from "./music-finder";

export const revalidate = 86400;

/** The mix a first-time visitor gets, ready in the page. If the library can't be read, the browser builds it as before. */
async function defaultMix() {
  try {
    const { steps, energy } = planOf(DEFAULTS, null);
    return buildPlaylist(await getLibrary(), { ...DEFAULTS, steps, energy });
  } catch {
    return [];
  }
}

/* The Music Finder. The Spotify client id is public (it appears in Spotify's own sign-in link). */
export default async function Page() {
  return <MusicFinder spotifyClientId={process.env.SPOTIFY_CLIENT_ID ?? ""} first={await defaultMix()} />;
}
