import { NextResponse } from "next/server";
import { readLibrary } from "@/lib/music/library";
import { packSong } from "@/lib/music/shared";

/**
 * The whole playable library for the Music Finder and the hub search, as
 * rows (lib/music/shared.ts packSong). Rebuilt every six hours, like the
 * library cache it reads, and right away when the music cron adds songs.
 * Each rebuild writes the whole file (3.1 MB, ~380 ISR write units) to the
 * ISR cache, so hourly rebuilds were a real cost. Clients ask for
 * ?v=2, so an edge copy of the old object format is never served to them.
 */
export const revalidate = 21600;

export async function GET() {
  try {
    const songs = await readLibrary();
    return NextResponse.json(
      { rows: songs.map(packSong), updated: new Date().toISOString() },
      { headers: { "Cache-Control": "public, max-age=600, s-maxage=21600, stale-while-revalidate=86400" } }
    );
  } catch (error) {
    return NextResponse.json({ rows: [], error: (error as Error).message }, { status: 500 });
  }
}
