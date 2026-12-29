import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { isAuthorized } from "@/lib/ingest/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { syncShoeCatalog } from "@/lib/catalog-sync";
import { pauseNewPages } from "@/lib/publication";
import { syncFuelCatalog } from "@/lib/fuel-sync";
import { fillFuelImages } from "@/lib/fuel-images";
import { fillMissingShoeImages } from "@/lib/ingest/shoe-images";
import { runGuideSync } from "@/lib/guide-publish";
import { submitToIndexNow } from "@/lib/indexnow";
import { SITE_URL } from "@/lib/seo";
import { runDailyMusicIngest } from "@/lib/music/ingest";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * The one scheduled job (see vercel.json). Each day it:
 *   1. syncs the shoe catalog from GitHub into the database,
 *   2. refreshes the shoe pages that changed and tells search engines,
 *   3. syncs the fuel catalog (data/fuel-catalog.json) and stores official
 *      photos for any fuel product that has none (a few per run),
 *   4. publishes any guides on GitHub that are not live yet,
 *   5. gives a few active shoes without a photo one (lib/ingest/shoe-images),
 *   6. adds new chart and runners' playlist songs to the music library, finds
 *      BPM for songs missing it and maps Spotify ids (lib/music/ingest.ts),
 *   7. as a side effect, touches the database so Supabase's free tier never
 *      pauses the project for inactivity.
 *
 * Auth: when CRON_SECRET is set in Vercel, Vercel's scheduler sends it and
 * nothing else gets in. Until it is set, the scheduler's user agent is
 * accepted instead. That header can be spoofed, which is why the job is safe
 * to run by anyone: it reads one fixed file, only writes differences, and
 * refuses large changes. The throttle keeps a spoofer from running up usage.
 */

let lastUnsecuredRun = 0;
const THROTTLE_MS = 10 * 60 * 1000;

/** Refreshes changed shoes' cached pages now, not when they next expire, and tells search engines. */
async function refreshShoes(keys: string[]) {
  if (!keys.length) return null;
  // One purge of all shoe pages is cheaper than hundreds of single ones.
  if (keys.length > 100) revalidatePath("/shoes/[id]", "page");
  else for (const key of keys) revalidatePath(`/shoes/${key}`);
  revalidateTag("shoes");
  revalidatePath("/shoes", "page"); // not every /shoes/* page: see VERCEL_COSTS.md
  revalidatePath("/tools/shoe-selector", "page");
  revalidatePath("/shoes/compare", "page");
  revalidatePath("/sitemap.xml");
  return submitToIndexNow([`${SITE_URL}/shoes`, ...keys.map((key) => `${SITE_URL}/shoes/${key}`)]).catch((error) => ({
    ok: false,
    error: (error as Error).message
  }));
}

export async function GET(request: Request) {
  const startedAt = Date.now();
  const authorized = isAuthorized(request);
  if (!authorized) {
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
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const dryRun = authorized && new URL(request.url).searchParams.get("dry") === "1";

  try {
    const catalog = await syncShoeCatalog(supabase, { dryRun, updatesOnly: pauseNewPages });

    // Popularity-only changes re-sort the lists but leave each shoe's own page
    // as it was, so refresh the lists without pinging search engines.
    if (!dryRun && catalog.ok && catalog.reranked.length) {
      revalidateTag("shoes");
      revalidatePath("/shoes", "page");
      revalidatePath("/tools/shoe-selector", "page");
      revalidatePath("/shoes/compare", "page");
      revalidatePath("/", "page"); // "page": a bare "/" would purge every page
    }
    // What was written gets refreshed even if a later step of the sync failed:
    // tomorrow's run finds those rows in order and would not mention them.
    const indexNow = dryRun ? null : await refreshShoes(catalog.written);

    // Fuel: catalog first, then photos for anything new. A failure here is
    // reported but does not fail the shoe sync or the guides.
    const fuel = await syncFuelCatalog(supabase, { dryRun, updatesOnly: pauseNewPages }).catch(
      (error) => ({ ok: false, error: (error as Error).message }) as Awaited<ReturnType<typeof syncFuelCatalog>>
    );
    const fuelImages = dryRun
      ? null
      : await fillFuelImages(supabase, { limit: 3 }).catch((error) => ({ ok: false, error: (error as Error).message }));
    const fuelTouched = [
      ...(fuel.added ?? []),
      ...(fuel.updated ?? []),
      ...(fuel.reactivated ?? []),
      ...(fuel.deactivated ?? []),
      ...((fuelImages && "filled" in fuelImages ? fuelImages.filled : []) ?? [])
    ];
    if (!dryRun && fuelTouched.length) {
      for (const key of new Set(fuelTouched)) revalidatePath(`/fuel/gels/${key}`);
      revalidatePath("/fuel", "page");
      revalidatePath("/tools/fueling");
      revalidatePath("/fuel/plan/[race]/[finish]", "page");
      revalidatePath("/fuel/best/[slug]", "page");
      revalidatePath("/fuel/compare/[pair]", "page");
      revalidatePath("/fuel/compare", "page");
      revalidatePath("/sitemap.xml");
    }

    // Guides publish themselves when the writing routine merges; this is the
    // fallback in case its call to /api/guides/sync didn't land.
    const [guides] = dryRun ? [{ skipped: "dry run" }] : await runGuideSync().catch((error) => [{ ok: false, error: (error as Error).message }]);

    // New shoes arrive without a photo; fetch a few each day. Last of the shoe
    // steps and never past 48 s, so a slow store can't cost the refreshes above.
    const photoBudget = Math.min(28_000, 48_000 - (Date.now() - startedAt));
    const images =
      dryRun || photoBudget < 5_000
        ? { skipped: dryRun ? "dry run" : "no time left" }
        : await fillMissingShoeImages(supabase, { limit: 6, budgetMs: photoBudget }).catch((error) => ({
            error: (error as Error).message
          }));
    if ("stored" in images) await refreshShoes(images.stored);

    // Music has its own job (/api/cron/music); here it only uses spare time.
    const musicBudget = Math.min(20_000, 54_000 - (Date.now() - startedAt));
    const music = dryRun || musicBudget < 6_000 ? { skipped: dryRun ? "dry run" : "no time left" } : await runDailyMusicIngest(supabase, musicBudget);
    if ("added" in music && music.added.length) revalidatePath("/api/music/library");

    return NextResponse.json({ ok: catalog.ok, catalog, images, indexNow, fuel, fuelImages, guides, music }, { status: catalog.ok ? 200 : 500 });
  } catch (error) {
    return NextResponse.json({ ok: false, error: (error as Error).message }, { status: 500 });
  }
}
