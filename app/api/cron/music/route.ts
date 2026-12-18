import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { LIBRARY_TAG } from "@/lib/music/library";
import { isAuthorized } from "@/lib/ingest/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { runDailyMusicIngest } from "@/lib/music/ingest";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * The song library's own daily job (see vercel.json), so it gets a full
 * minute instead of whatever the shoe and fuel work leave in /api/cron/daily:
 * new chart and running-playlist songs with their BPM, BPM retries, and
 * Spotify ids for songs that don't have one yet.
 *
 * Same auth as the daily job: Vercel's scheduler (CRON_SECRET when set,
 * otherwise its user agent, throttled), or the ingest secret.
 */

let lastUnsecuredRun = 0;
const THROTTLE_MS = 10 * 60 * 1000;

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    const fromScheduler = (request.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
    if (process.env.CRON_SECRET || !fromScheduler) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (Date.now() - lastUnsecuredRun < THROTTLE_MS) {
      return NextResponse.json({ ok: true, skipped: "ran recently" });
    }
    lastUnsecuredRun = Date.now();
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });

  const music = await runDailyMusicIngest(supabase, 50_000).catch((error) => ({ ok: false, error: (error as Error).message }));
  if ("added" in music && music.added.length) {
    // New songs show today rather than when the cached library next expires (lib/music/library.ts).
    revalidateTag(LIBRARY_TAG);
    revalidatePath("/api/music/library");
    // "page" = the hub only. A bare "/music" purged all ~900 artist, BPM and
    // pace pages every day (VERCEL_COSTS.md); they refresh on their daily window.
    revalidatePath("/music", "page");
  }
  return NextResponse.json({ ok: true, music });
}
