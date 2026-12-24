import facts from "@/data/shoe-facts.json";

/**
 * Sourced facts the shoe database has no column for. Every line was read on
 * the page it links to. A shoe that is missing here is unchecked, so pages
 * say nothing about it. scripts/catalog/check-facts.mjs guards the file.
 */
type Fact = { source: string; checked: string };
export type ChangePart = "upper" | "midsole" | "outsole" | "support" | "fit" | "geometry";
export type ShoeChange = Fact & { part: ChangePart; text: string };

type ShoeFacts = {
  changes?: { from: string; items: ShoeChange[] };
  waterproof?: Fact & { name: string };
};

const byId = facts as unknown as Record<string, ShoeFacts | undefined>;

/** What a shoe changed from the version right before it. */
export const shoeChanges = (newerId: string, olderId: string): ShoeChange[] => {
  const changes = byId[newerId]?.changes;
  return changes?.from === olderId ? changes.items : [];
};

export const waterproofVersion = (id: string) => byId[id]?.waterproof;

/** "www.nike.com" reads as "nike.com". */
export const sourceSite = (url: string) => new URL(url).hostname.replace(/^www\./, "");
