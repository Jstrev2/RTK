import { searchTools } from "@/lib/tool-search";
import { loadShoeCards } from "@/lib/shoe-catalog";
import { matchesShoe, shoeWords } from "@/lib/shoe-filters";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export type SearchHit = {
  kind: "tool" | "shoe" | "song" | "fuel" | "guide";
  title: string;
  sub: string;
  href: string;
  image: string | null;
};

export type SearchResults = Record<SearchHit["kind"], SearchHit[]>;

export const emptySearch = (q: string): SearchResults => ({ tool: searchTools(q), shoe: [], song: [], fuel: [], guide: [] });

/** Turns "nike  peg 41" into an ilike pattern per word, so word order doesn't matter. */
function terms(q: string) {
  return q
    .toLowerCase()
    .replace(/[^\p{L}\p{N} '-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .slice(0, 5);
}

export async function searchSite(q: string, limit = 6): Promise<SearchResults> {
  const words = terms(q);
  const supabase = getSupabaseAdmin();
  if (!words.length || !supabase) return emptySearch(q);

  // Every word must appear in the name, the brand or the artist.
  const shoeTerms = shoeWords(q);
  const songQ = supabase.from("music_songs").select("id,title,artist,bpm,image_url,spotify_id,popularity").not("bpm", "is", null);
  const fuelQ = supabase.from("fuel_gels").select("item_key,name,brand,carbs_g,image_url").eq("is_active", true);
  const guideQ = supabase.from("articles").select("slug,title,excerpt,tags").eq("is_published", true);

  let m = songQ, f = fuelQ, g = guideQ;
  for (const w of words) {
    m = m.or(`title.ilike.%${w}%,artist.ilike.%${w}%`);
    f = f.or(`name.ilike.%${w}%,brand.ilike.%${w}%`);
    g = g.or(`title.ilike.%${w}%,excerpt.ilike.%${w}%`);
  }

  const [shoes, songs, fuel, guides] = await Promise.all([
    loadShoeCards().catch(() => []),
    m.order("popularity", { ascending: false, nullsFirst: false }).limit(limit),
    f.order("brand").limit(limit),
    g.order("published_at", { ascending: false }).limit(limit)
  ]);

  type Row = Record<string, unknown>;
  const rows = (r: { data: unknown }) => ((r.data as Row[] | null) ?? []);

  return {
    tool: searchTools(q, limit),
    shoe: (shoeTerms.length ? shoes.filter((shoe) => matchesShoe(shoe, shoeTerms)).slice(0, limit) : []).map((r) => ({
      kind: "shoe",
      title: r.name,
      sub: r.price ? `$${r.price}` : r.brand,
      href: `/shoes/${r.id}`,
      image: r.image
    })),
    song: rows(songs).map((r) => ({
      kind: "song",
      title: String(r.title),
      sub: `${r.artist} · ${r.bpm} BPM`,
      href: r.spotify_id ? `https://open.spotify.com/track/${r.spotify_id}` : `/tools/music?q=${encodeURIComponent(String(r.title))}`,
      image: (r.image_url as string) ?? null
    })),
    fuel: rows(fuel).map((r) => ({
      kind: "fuel",
      title: String(r.name),
      sub: r.carbs_g ? `${r.brand} · ${r.carbs_g}g carbs` : String(r.brand),
      href: `/fuel/gels/${r.item_key}`,
      image: (r.image_url as string) ?? null
    })),
    guide: rows(guides).map((r) => ({
      kind: "guide",
      title: String(r.title),
      sub: (r.tags as string[] | null)?.slice(0, 2).join(" · ") ?? "Guide",
      href: `/rundown/${r.slug}`,
      image: null
    }))
  };
}
