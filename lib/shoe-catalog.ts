import { heightBasis, womenOnly } from "./shoe-facts";
import { bothWidthsRead, shoeSource, wideSizes } from "./shoe-sources";
import { versionFamily, type ShoeCard } from "./shoe-card";
import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "./supabase-admin";
import type { Shoe } from "./data";

export * from "./shoe-card";

type Row = {
  item_key: string;
  name: string;
  brand: string;
  price: number | null;
  usage_types: string[] | null;
  cushion: string | null;
  stability: string | null;
  toe_box: string | null;
  drop: number | null;
  stack: number | null;
  weight_mens: number | null;
  popularity: number | null;
  release_date: string | null;
  image_url: string | null;
  image_alt: string | null;
};

const COLUMNS =
  "item_key,name,brand,price,usage_types,cushion,stability,toe_box,drop,stack,weight_mens,popularity,release_date,image_url,image_alt";

export const toShoeCard = (row: Row): ShoeCard => ({
  id: row.item_key,
  name: row.name,
  brand: row.brand,
  price: row.price ?? 0,
  uses: row.usage_types ?? [],
  cushion: row.cushion ?? "moderate",
  support: row.stability ?? "neutral",
  wideOption: shoeSource(row.item_key)?.wideOption,
  wide: wideSizes(row.item_key),
  widthsRead: bothWidthsRead(row.item_key),
  heightBasis: heightBasis(row.item_key),
  womenOnly: womenOnly(row.item_key),
  toeBox: row.toe_box ?? "standard",
  drop: row.drop,
  stack: row.stack,
  weight: row.weight_mens,
  popularity: row.popularity ?? 0,
  released: row.release_date,
  image: row.image_url,
  imageAlt: row.image_alt,
  superseded: false
});

const familyOf = (shoe: { brand: string; name: string }) => `${shoe.brand.toLowerCase()}|${versionFamily(shoe.name)}`;

/** Marks every shoe that has a newer version of the same model in the list. */
export function markSuperseded(cards: ShoeCard[]): ShoeCard[] {
  const newest = new Map<string, string>();
  for (const card of cards) {
    const family = familyOf(card);
    const date = card.released ?? "";
    if (date > (newest.get(family) ?? "")) newest.set(family, date);
  }
  return cards.map((card) => ({ ...card, superseded: (card.released ?? "") < (newest.get(familyOf(card)) ?? "") }));
}

/**
 * Every active, released shoe, most popular first. Cached for 6 hours, which
 * is also how often the static pages built on it (/shoes, the Shoe Finder)
 * are written again; a catalog change clears it at once through its tag.
 */
export const loadShoeCards = unstable_cache(async (): Promise<ShoeCard[]> => {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("shoe_models")
    .select(COLUMNS)
    .eq("is_active", true)
    .or(`release_date.is.null,release_date.lte.${today}`)
    .order("popularity", { ascending: false })
    .order("release_date", { ascending: false })
    .limit(2000);
  if (error) throw new Error(`Failed to load shoes: ${error.message}`);
  return markSuperseded(((data ?? []) as Row[]).map(toShoeCard));
}, ["shoe-cards-v8"], { revalidate: 21600, tags: ["shoes"] });

/** The full Shoe record (detail, collection and comparison pages) as a card. */
export const shoeToCard = (shoe: Shoe & { current?: object | null }): ShoeCard => ({
  id: shoe.id,
  name: shoe.name,
  brand: shoe.brand,
  price: shoe.price,
  uses: shoe.usageTypes,
  cushion: shoe.cushion,
  support: shoe.stability,
  toeBox: shoe.toeBox,
  wideOption: shoeSource(shoe.id)?.wideOption,
  wide: wideSizes(shoe.id),
  widthsRead: bothWidthsRead(shoe.id),
  heightBasis: heightBasis(shoe.id),
  womenOnly: womenOnly(shoe.id),
  drop: shoe.drop ?? null,
  stack: shoe.stack || null,
  weight: shoe.weightMens || null,
  popularity: shoe.popularity,
  released: shoe.releaseDate ?? null,
  image: shoe.imageUrl ?? null,
  imageAlt: null,
  superseded: Boolean(shoe.current)
});

/** Splits copy into paragraphs of at most three sentences. */
export const shortParagraphs = (paragraphs: string[], max = 3): string[] =>
  paragraphs.flatMap((paragraph) => {
    // Split after ., ! or ? followed by a space and a capital ("10.6 oz" stays whole).
    const sentences = paragraph.split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < sentences.length; i += max) out.push(sentences.slice(i, i + max).join(" "));
    return out;
  });
