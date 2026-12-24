import facts from "../data/shoe-facts.json";

/**
 * Sourced facts the shoe database has no column for. Every line was read on
 * the page it links to. A shoe that is missing here is unchecked, so pages
 * say nothing about it. scripts/catalog/check-facts.mjs guards the file and
 * scripts/catalog/check-complete.mjs says which shoes still lack something.
 */
type Fact = { source: string; checked: string };
export type ChangePart = "upper" | "midsole" | "outsole" | "support" | "fit" | "geometry";
export type ShoeChange = Fact & { part: ChangePart; text: string };

export type ShoeSpecs = {
  /** Forefoot height in mm, measured the way the catalog's heel height is. */
  forefoot?: number;
  /** Made in women's sizes only, so there is no men's weight or width to look for. */
  only?: "women";
  /** Foam, as the brand writes it. */
  midsole?: string;
  plate?: string;
  plateNote?: string;
  /** The page behind each number, catalog columns included. */
  sources: Partial<Record<"weight" | "stack" | "midsole" | "price" | "release", string>>;
  /** Parts we worked out (a release month from the first store listing, say). The page writes "About" before them. */
  approx?: ("stack" | "weight" | "release")[];
  /** The heights leave out the insole. Some brands used to count that way, so they can't be set against newer figures. */
  noInsole?: true;
  /**
   * A lab's heights in mm, kept only when they are 4 mm or more from the brand's
   * at the heel and the forefoot. The page shows both, and the site never sets
   * this shoe's height against another's.
   */
  measured?: { heel: number; forefoot: number; source: string };
  checked: string;
};

/**
 * Every width a shoe is sold in, written the way its page writes them: letters
 * (men's D is standard, women's B is), or "Wide" where the page gives none.
 */
export type ShoeWidths = Fact & { men?: string[]; women?: string[]; womenSource?: string };

type ShoeFacts = {
  changes?: { from: string; items: ShoeChange[] };
  waterproof?: Fact & { name: string };
  specs?: ShoeSpecs;
  widths?: ShoeWidths;
  /** Values we looked for and nobody publishes, with where we looked. */
  missing?: Record<string, string>;
};

const byId = facts as unknown as Record<string, ShoeFacts | undefined>;

/** What a shoe changed from the version right before it. */
export const shoeChanges = (newerId: string, olderId: string): ShoeChange[] => {
  const changes = byId[newerId]?.changes;
  return changes?.from === olderId ? changes.items : [];
};

export const waterproofVersion = (id: string) => byId[id]?.waterproof;
export const shoeSpecs = (id: string) => byId[id]?.specs;
export const shoeWidths = (id: string) => byId[id]?.widths;
export const womenOnly = (id: string) => byId[id]?.specs?.only === "women";
/** How a shoe's height was counted: "bare" without the insole, "disputed" when a lab disagrees with the brand, undefined when all is normal. */
export const heightBasis = (id: string): "bare" | "disputed" | undefined => {
  const specs = byId[id]?.specs;
  return specs?.measured ? "disputed" : specs?.noInsole ? "bare" : undefined;
};
/** Two heights may be set against each other only when both were counted the same way. */
export const sameBasis = (a?: "bare" | "disputed", b?: "bare" | "disputed") => a === b && a !== "disputed";
/** True when we looked for a value and nobody publishes it. */
export const notPublished = (id: string, value: string) => Boolean(byId[id]?.missing?.[value]);

/** "Carbon plate", "No plate": the plate in words. */
export const plateText = (specs?: ShoeSpecs) => {
  if (!specs?.plate) return undefined;
  if (specs.plateNote) return specs.plateNote;
  return specs.plate === "None" ? "No plate" : specs.plate === "Rods" ? "Rods, no plate" : `${specs.plate} plate`;
};

/** "www.nike.com" reads as "nike.com". */
export const sourceSite = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "source");
