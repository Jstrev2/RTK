import { shoeSource } from "./shoe-sources";
import type { Shoe } from "./data";

export { modelFamily, versionFamily, wideText } from "./shoe-card";

/** Row shape returned by Supabase shoe_models table. */
export type DbShoe = {
  id: string;
  item_key: string;
  name: string;
  brand: string;
  price: number | null;
  usage_types: string[];
  foot_strike: string[];
  cadence: string[];
  toe_box: string | null;
  cushion: string | null;
  stability: string | null;
  surfaces: string[];
  weight_range: string | null;
  stack: number | null;
  drop: number | null;
  weight_mens: number | null;
  weight_womens: number | null;
  description: string | null;
  pros: string[];
  cons: string[];
  popularity: number;
  release_date: string | null;
  release_year: number | null;
  product_url: string | null;
  retailer_url: string | null;
  image_url: string | null;
  is_active: boolean;
};

/** Absolute URLs pass through; site-relative and bare paths get the origin. */
const normalizeImageUrl = (value: string): string => {
  if (value.startsWith("http") || value.startsWith("//")) {
    return value;
  }
  return `https://runnertoolkit.com${value.startsWith("/") ? "" : "/"}${value}`;
};

/** Map a Supabase shoe_models row to the Shoe type used by the UI. */
export const mapDbShoe = (row: DbShoe): Shoe => {
  const verified = shoeSource(row.item_key);
  const currentYear = new Date().getFullYear();
  return {
    id: row.item_key,
    name: row.name,
    brand: row.brand,
    price: row.price ?? 0,
    usageTypes: row.usage_types ?? [],
    footStrike: row.foot_strike ?? [],
    cadence: row.cadence ?? [],
    toeBox: (row.toe_box as Shoe["toeBox"]) ?? "standard",
    cushion: (row.cushion as Shoe["cushion"]) ?? "moderate",
    stability: (row.stability as Shoe["stability"]) ?? "neutral",
    surfaces: row.surfaces ?? [],
    weightRange: (row.weight_range as Shoe["weightRange"]) ?? "all",
    stack: verified?.stack ?? row.stack ?? 0,
    drop: verified?.drop ?? row.drop ?? 0,
    weightMens: verified?.men ?? row.weight_mens ?? 0,
    weightWomens: verified?.women ?? row.weight_womens ?? 0,
    description: row.description ?? "",
    pros: row.pros ?? [],
    cons: row.cons ?? [],
    popularity: row.popularity ?? 0,
    isNew: row.release_year != null && row.release_year >= currentYear,
    release: row.release_year?.toString(),
    releaseDate: row.release_date ?? undefined,
    releaseYear: row.release_year ?? undefined,
    productUrl: row.product_url ?? undefined,
    imageUrl: row.image_url ? normalizeImageUrl(row.image_url) : undefined,
  };
};

/** Strip a leading brand from a shoe name so titles never read "Adidas adidas ...". */
export const displayName = (shoe: { name: string; brand: string }) => {
  const name = shoe.name.trim();
  const brand = shoe.brand.trim();
  if (name.toLowerCase().startsWith(brand.toLowerCase())) {
    return name;
  }
  return `${brand} ${name}`;
};

const labelOverrides: Record<string, string> = {
  daily_trainer: "daily training",
  long_run: "long runs",
  speed_work: "speed work",
  race_day: "race day",
  trail_running: "trail running",
  recovery_runs: "recovery runs",
  motion_control: "motion control",
  extra_wide: "extra wide",
  midfoot: "midfoot",
  forefoot: "forefoot",
  heel: "heel"
};

export const prettyLabel = (value: string) => {
  const mapped = labelOverrides[value];
  if (mapped) {
    return mapped.charAt(0).toUpperCase() + mapped.slice(1);
  }
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};
