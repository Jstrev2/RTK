import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { syncGuides } from "@/lib/guide-sync";
import { submitToIndexNow } from "@/lib/indexnow";
import { SITE_URL } from "@/lib/seo";

/** Sync guides from GitHub, refresh their pages and tell search engines. */
export async function runGuideSync(): Promise<[Record<string, unknown>, { status: number }]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [{ ok: false, error: "Supabase not configured" }, { status: 500 }];

  const guides = await syncGuides(supabase);
  let indexNow: Awaited<ReturnType<typeof submitToIndexNow>> | null = null;
  const touched = [...guides.added, ...guides.updated];
  const refreshed = [...touched, ...(guides.rephotographed ?? []), ...guides.retired];
  if (guides.ok && refreshed.length) {
    // On Vercel a bare revalidatePath(p) purges every cached page whose path
    // starts with p: "/" emptied the whole site's cache on each publish
    // (VERCEL_COSTS.md). The "page" form refreshes only that one page.
    for (const slug of refreshed) revalidatePath(`/rundown/${slug}`);
    revalidatePath("/rundown", "page");
    revalidatePath("/rundown/tag/[tag]", "page");
    revalidatePath("/rundown/race/[race]", "page");
    revalidatePath("/", "page");
  }
  if (guides.ok && (touched.length || guides.retired.length)) {
    revalidatePath("/sitemap.xml");
    indexNow = await submitToIndexNow([`${SITE_URL}/rundown`, ...touched.map((slug) => `${SITE_URL}/rundown/${slug}`)]).catch(() => null);
  }
  return [{ ok: guides.ok, guides, indexNow }, { status: guides.ok ? 200 : 500 }];
}
