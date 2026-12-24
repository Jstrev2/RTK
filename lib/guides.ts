import { cache } from "react";
import { memo } from "@/lib/memo";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { placeGuide } from "@/lib/guide-hubs";
import merged from "@/lib/guide-redirects.json";

export interface GuideSummary {
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image: string | null;
  author: string;
  tags: string[];
  published_at: string;
}

/** What a guide row or the search box needs: no body. */
export type GuideRow = { slug: string; title: string; excerpt: string | null; topic: string };

const publishedGuides = cache(memo(async (): Promise<GuideSummary[]> => {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];
  const rows: GuideSummary[] = [];
  // Page past PostgREST's 1,000-row cap: the routine adds guides every day.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("articles")
      .select("slug, title, excerpt, cover_image, author, tags, published_at")
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .range(from, from + 999);
    if (error) throw new Error(`Failed to load guides: ${error.message}`);
    rows.push(...((data as GuideSummary[]) ?? []));
    if (!data || data.length < 1000) break;
  }
  // A merged guide redirects to the one that replaced it (next.config.mjs).
  return rows.filter((row) => !(row.slug in merged));
}, 60_000));

const isNews = (guide: GuideSummary) => guide.tags.some((tag) => tag.toLowerCase() === "news");

// News has its own archive, separate from the evergreen guide search.
export const getRaceReports = cache(async () => (await publishedGuides()).filter(isNews));
export const getGuides = cache(async () => (await publishedGuides()).filter((guide) => !isNews(guide)));

export const toRow = (guide: GuideSummary): GuideRow => ({
  slug: guide.slug,
  title: guide.title,
  excerpt: guide.excerpt,
  topic: placeGuide(guide).hub.label
});

/**
 * Every guide opens with a "**Short answer:** ..." paragraph
 * (CONTENT_VOICE.md). The page shows it as a callout above the body.
 */
export function splitShortAnswer(body: string): { shortAnswer: string | null; rest: string } {
  const trimmed = body.replace(/\r\n/g, "\n").trim();
  const match = trimmed.match(/^\*\*Short answer:\*\*\s*([\s\S]+?)(?:\n\s*\n|$)/);
  if (!match) return { shortAnswer: null, rest: trimmed };
  return { shortAnswer: match[1].trim(), rest: trimmed.slice(match[0].length).trim() };
}

export function readingMinutes(body: string) {
  return Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 230));
}
