import { rankPopularity, type ShoeCard } from "./shoe-card";
import { hasRoomyToes, isFast, searchShoes } from "./shoe-search";

export { matchesShoe, shoeWords } from "./shoe-search";

/**
 * Filters shared by the shoe grid (/shoes) and the Shoe Finder's "see all
 * matches" link, and how both read and write them in the address.
 */

/** Wide sizes we have checked, a toe box we rate wide, or either one. */
export type Room = "" | "sizes" | "toes" | "either";

export type GridFilters = {
  q: string;
  use: string;
  cushion: string;
  support: string;
  /** Made for speed work or racing, or light. */
  fast: boolean;
  wide: Room;
  max: number;
  brand: string;
  /** Only the shoes this runner saved (lib/saved-shoes.ts). The grid applies it, because only the browser knows them. */
  saved: boolean;
  /** The grid knows which pages have a working 3D view. */
  view3d?: boolean;
  sort: string;
};

export const EMPTY_FILTERS: GridFilters = { q: "", use: "", cushion: "", support: "", fast: false, wide: "", max: 0, brand: "", saved: false, view3d: false, sort: "popular" };

export const USES = [
  { id: "daily_trainer", label: "Daily miles" },
  { id: "long_run", label: "Long runs" },
  { id: "speed_work", label: "Speed work" },
  { id: "race_day", label: "Race day" },
  { id: "recovery_runs", label: "Easy days" }
];

export const CUSHIONS = [
  { id: "maximum", label: "Soft" },
  { id: "moderate", label: "Balanced" },
  { id: "minimal", label: "Firm" }
];

export const SUPPORTS = [
  { id: "neutral", label: "Neutral" },
  { id: "support", label: "Support" }
];

export const PRICES = [120, 160, 200];

export const SORTS = [
  { id: "popular", label: "Most popular" },
  { id: "newest", label: "Newest" },
  { id: "price", label: "Price: low to high" },
  { id: "weight", label: "Lightest" }
];

// wide=1 is the older, still linked form: either kind of room.
const ROOM: Record<string, Room> = { "1": "either", sizes: "sizes", toes: "toes" };

/** Reads filters from a query string. */
export function filtersFromParams(params: Record<string, string | string[] | undefined>): GridFilters {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const max = Number(one("max"));
  return {
    q: one("q").slice(0, 60),
    use: USES.some((u) => u.id === one("use")) ? one("use") : "",
    cushion: CUSHIONS.some((c) => c.id === one("cushion")) ? one("cushion") : "",
    support: SUPPORTS.some((s) => s.id === one("support")) ? one("support") : "",
    fast: one("fast") === "1",
    wide: Object.hasOwn(ROOM, one("wide")) ? ROOM[one("wide")] : "",
    max: Number.isFinite(max) && max > 0 ? max : 0,
    brand: one("brand").slice(0, 40),
    saved: one("saved") === "1",
    view3d: one("3d") === "1",
    sort: SORTS.some((s) => s.id === one("sort")) ? one("sort") : "popular"
  };
}

export function toQuery(filters: GridFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.use) params.set("use", filters.use);
  if (filters.cushion) params.set("cushion", filters.cushion);
  if (filters.support) params.set("support", filters.support);
  if (filters.fast) params.set("fast", "1");
  if (filters.wide) params.set("wide", filters.wide === "either" ? "1" : filters.wide);
  if (filters.max) params.set("max", String(filters.max));
  if (filters.brand) params.set("brand", filters.brand);
  if (filters.view3d) params.set("3d", "1");
  if (filters.saved) params.set("saved", "1");
  if (filters.sort !== "popular") params.set("sort", filters.sort);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** The shoes that pass, in order, and what the search box made of the words. */
export function filterShoes(shoes: ShoeCard[], filters: GridFilters): { shoes: ShoeCard[]; notes: string[] } {
  const search = searchShoes(shoes, filters.q);
  const list = search.shoes.filter((shoe) => {
    if (filters.use && !shoe.uses.includes(filters.use)) return false;
    if (filters.cushion && shoe.cushion !== filters.cushion) return false;
    if (filters.support === "neutral" && shoe.support !== "neutral") return false;
    if (filters.support === "support" && shoe.support === "neutral") return false;
    if (filters.fast && !isFast(shoe)) return false;
    if (filters.wide === "sizes" && !shoe.wideOption) return false;
    if (filters.wide === "toes" && !hasRoomyToes(shoe)) return false;
    if (filters.wide === "either" && !shoe.wideOption && !hasRoomyToes(shoe)) return false;
    if (filters.max && (!shoe.price || shoe.price > filters.max)) return false;
    if (filters.brand && shoe.brand.toLowerCase() !== filters.brand.toLowerCase()) return false;
    return true;
  });
  const by = {
    popular: (a: ShoeCard, b: ShoeCard) => rankPopularity(b) - rankPopularity(a) || (b.released ?? "").localeCompare(a.released ?? ""),
    newest: (a: ShoeCard, b: ShoeCard) => (b.released ?? "").localeCompare(a.released ?? "") || b.popularity - a.popularity,
    price: (a: ShoeCard, b: ShoeCard) => (a.price || 9999) - (b.price || 9999) || b.popularity - a.popularity,
    weight: (a: ShoeCard, b: ShoeCard) => (a.weight || 99) - (b.weight || 99) || b.popularity - a.popularity
  }[filters.sort] ?? (() => 0);
  const first = (shoe: ShoeCard) => Number(filters.sort === "popular" && shoe.id === search.lead);
  return { shoes: list.sort((a, b) => first(b) - first(a) || by(a, b)), notes: search.notes };
}

export const applyFilters = (shoes: ShoeCard[], filters: GridFilters): ShoeCard[] => filterShoes(shoes, filters).shoes;
