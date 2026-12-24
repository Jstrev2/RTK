/*
 * Shoe names, labels and ranking that both the server and the browser use.
 * Nothing here may import the database client or the shoe source notes: the
 * grid and the Shoe Finder would then send them to every visitor (84 KB).
 */

/**
 * The compact shoe record every shoe list uses (grid, finder, collections,
 * comparisons). Small enough to send all of them to the browser.
 */
export type ShoeCard = {
  id: string;
  name: string;
  brand: string;
  price: number;
  uses: string[];
  cushion: string;
  support: string;
  toeBox: string;
  wideOption?: boolean;
  /** The sizes wider than standard we have read on a store page. Missing means none read; `widthsRead` says whether we looked. */
  wide?: { men: string[]; women: string[] };
  /** We have read which widths it comes in, wide or not, for men and for women. */
  widthsRead?: boolean;
  /** Made in women's sizes only. */
  womenOnly?: boolean;
  /** Set when `stack` can't be set against a normal height: "bare" leaves out the insole, "disputed" is far from a lab's figure. */
  heightBasis?: "bare" | "disputed";
  drop: number | null;
  stack: number | null;
  weight: number | null;
  popularity: number;
  released: string | null;
  image: string | null;
  imageAlt: string | null;
  /** A newer version of the same model is in the catalog (Ghost 17 once Ghost 18 is out). */
  superseded: boolean;
};

/** What a shoe loses in every ranking once a newer version of it is out (POPULARITY.md). */
export const OLDER_VERSION_POINTS = 15;

/** Popularity for ranking: older versions sit below the current one. */
export const rankPopularity = (card: ShoeCard) => card.popularity - (card.superseded ? OLDER_VERSION_POINTS : 0);

/** Model name without the brand in front ("Ghost 18" for "Brooks Ghost 18"). */
export const modelName = (shoe: { name: string; brand: string }) =>
  shoe.name.toLowerCase().startsWith(shoe.brand.toLowerCase() + " ") ? shoe.name.slice(shoe.brand.length + 1) : shoe.name;

export const USE_LABEL: Record<string, string> = {
  daily_trainer: "Daily",
  long_run: "Long run",
  speed_work: "Speed",
  race_day: "Race",
  recovery_runs: "Recovery"
};

export const CUSHION_LABEL: Record<string, string> = {
  minimal: "Firm",
  moderate: "Balanced",
  maximum: "Max cushion"
};

export const SUPPORT_LABEL: Record<string, string> = {
  neutral: "Neutral",
  mild: "Light support",
  moderate: "Stability",
  motion_control: "Max support"
};

/** "Daily · Max cushion · Neutral": the one-line description under a card title. */
export const cardLine = (shoe: ShoeCard) =>
  [shoe.womenOnly ? "Women\u2019s only" : null, USE_LABEL[shoe.uses[0]] ?? null, CUSHION_LABEL[shoe.cushion], SUPPORT_LABEL[shoe.support], shoe.wideOption ? "Wide option" : null].filter(Boolean).join(" · ");

/**
 * Family key for grouping shoe versions: "Hoka Bondi 9" and "Hoka Bondi 10" share one.
 * The best-of lists and comparison pages are built on this key, so changing
 * what it groups adds and removes their URLs. Use versionFamily for anything else.
 */
export const modelFamily = (name: string) =>
  name
    .toLowerCase()
    .replace(/\s+(v?\d+(\.\d+)?)$/i, "")
    .trim();

// Generations whose names don't follow "Model N": the line each belongs to.
const LINE_ALIASES: Record<string, string> = {
  "asics metaspeed sky paris": "asics metaspeed sky",
  "asics metaspeed sky tokyo": "asics metaspeed sky",
  "asics metaspeed edge paris": "asics metaspeed edge",
  "asics metaspeed edge tokyo": "asics metaspeed edge",
  "brooks hyperion elite pb": "brooks hyperion elite",
  "diadora vigore v": "diadora vigore",
  "salomon index.02": "salomon index",
  "salomon index.03": "salomon index",
  "saucony omni st": "saucony omni",
  "under armour velociti spd": "under armour velociti",
  "veloci ascent ii": "veloci ascent"
};

/**
 * A shoe's model line for telling an older version from its replacement, in
 * the Shoe Finder and the catalog order. Like modelFamily, and it also sees
 * through a suffix after the version ("Glycerin 22 GTS" and "Glycerin 23 GTS",
 * "Cloudmonster Hyper" and "Cloudmonster 3 Hyper") and the lines that are
 * named, not numbered. Only the last number goes: "Fresh Foam X 860 v15"
 * keeps its 860.
 */
export const versionFamily = (name: string) => {
  const line = name
    .toLowerCase()
    .replace(/\s+(v?\d+(\.\d+)?)((\s+[a-z]+){0,2})$/i, "$3")
    .trim();
  return LINE_ALIASES[line] ?? line;
};

/** "Men’s 2E, 4E; women’s D, 2E": the wide sizes a shoe is sold in. */
export const wideText = ({ men, women }: { men: string[]; women: string[] }) =>
  [men.length ? `Men’s ${men.join(", ")}` : "", women.length ? `women’s ${women.join(", ")}` : ""].filter(Boolean).join("; ");
