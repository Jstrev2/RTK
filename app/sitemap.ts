import type { MetadataRoute } from "next";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { GUIDE_HUBS, RACE_HUBS } from "@/lib/guide-hubs";
import mergedGuides from "@/lib/guide-redirects.json";
import { getShoeContentSitemapEntries } from "@/lib/content/shoes";
import { getMusicContentSitemapEntries } from "@/lib/content/music";
import { getFuelContentSitemapEntries } from "@/lib/content/fuel";
import { CHARTS, GOALS, goalPath } from "@/lib/content/pace-chart";
import { pauseNewPages } from "@/lib/publication";
import retainedComparisons from "@/data/shoe-compare-retained.json";

export const revalidate = 21600;

type Entries = MetadataRoute.Sitemap;

// A database read that fails throws, on purpose. This file is regenerated in
// the background, and a failed regeneration leaves the last good sitemap in
// place. Dropping the failed section instead published a sitemap holding only
// the static pages for as long as the database was unreachable (December 10,
// 2026: 78 URLs, every shoe, guide, song and fuel page gone).
const failed = (what: string, error: { message: string }) => new Error(`sitemap: ${what} read failed: ${error.message}`);

export default async function sitemap(): Promise<Entries> {
  const baseUrl = "https://runnertoolkit.com";

  // Date substantive edits only. Rebuilding alone does not change a page.
  const staticPages: Entries = [
    { url: baseUrl, lastModified: "2026-12-29", changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/tools`, lastModified: "2026-12-29", changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/tools/shoe-selector`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/tools/music`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/tools/fueling`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/rundown`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/shoes`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/tools/attire-guide`, lastModified: "2026-12-29", changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/tools/pace-calculator`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/tools/race-time-predictor`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/tools/zone-2-calculator`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/pace-chart`, changeFrequency: "yearly", priority: 0.6 },
    ...CHARTS.map((chart) => ({
      url: `${baseUrl}/pace-chart/${chart.race.slug}`,
      changeFrequency: "yearly" as const,
      priority: 0.6,
    })),
    { url: `${baseUrl}/pace-chart/boston-qualifying-times`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/pace-chart/average-half-marathon-time`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/pace-chart/average-marathon-time`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/pace-chart/average-5k-time`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/pace-chart/treadmill`, changeFrequency: "yearly", priority: 0.6 },
    ...GOALS.map((goal) => ({
      url: `${baseUrl}${goalPath(goal)}`,
      changeFrequency: "yearly" as const,
      priority: 0.5,
    })),
    { url: `${baseUrl}/methodology`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${baseUrl}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];

  const supabase = getSupabaseAdmin();

  // Only active shoes: the detail route 404s inactive item_keys, and a sitemap
  // full of 404s burns crawl trust.
  const loadShoePages = async (): Promise<Entries> => {
    if (!supabase) return [];
    const { data, error } = (await supabase
      .from("shoe_models")
      .select("item_key, updated_at")
      .eq("is_active", true)
      .order("item_key")) as { data: { item_key: string; updated_at: string | null }[] | null; error: { message: string } | null };
    if (error) throw failed("shoe_models", error);
    return (data ?? []).map((shoe) => ({
      url: `${baseUrl}/shoes/${shoe.item_key}`,
      ...(shoe.updated_at ? { lastModified: new Date(shoe.updated_at) } : {}),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }));
  };

  const loadGuidePages = async (): Promise<Entries> => {
    if (!supabase) return [];
    const rows: { slug: string; published_at: string; updated_at: string | null }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = (await supabase
        .from("articles")
        .select("slug, published_at, updated_at")
        .eq("is_published", true)
        .order("published_at", { ascending: false })
        .range(from, from + 999)) as { data: typeof rows | null; error: { message: string } | null };
      if (error) throw failed("articles", error);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return [
      ...rows.filter((row) => !(row.slug in mergedGuides)).map((article) => ({
        url: `${baseUrl}/rundown/${article.slug}`,
        lastModified: new Date(article.updated_at ?? article.published_at),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
      ...[...GUIDE_HUBS.map((hub) => `/rundown/tag/${hub.slug}`), ...RACE_HUBS.map((race) => `/rundown/race/${race.slug}`)].map((path) => ({
        url: `${baseUrl}${path}`,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ];
  };

  // The last three are data pages generated from the database. Each generator includes its hub.
  const [shoePages, guidePages, shoeContent, musicContent, fuelContent] = await Promise.all([
    loadShoePages(),
    loadGuidePages(),
    getShoeContentSitemapEntries(),
    getMusicContentSitemapEntries(),
    getFuelContentSitemapEntries(),
  ]);

  // A cached, successful query can still return the pre-expansion catalog.
  // Allow individual retirements, but fail a build or keep the last good ISR
  // response if a whole section disappears during the publishing hold.
  if (supabase && pauseNewPages) {
    const pairs = shoeContent.filter(entry => entry.url.startsWith(`${baseUrl}/shoes/compare/`)).length;
    if (pairs < retainedComparisons.length * 0.9) {
      throw new Error(`sitemap: only ${pairs} of ${retainedComparisons.length} retained comparisons. Check the shoe query and build fetch cache.`);
    }
  }
  return [...staticPages, ...shoePages, ...guidePages, ...shoeContent, ...musicContent, ...fuelContent];
}
