import data from "@/data/upcoming-shoes.json";

/**
 * Shoes announced but not on sale in the US, for people already searching for
 * them. They are not in the catalog, so no list, comparison or tool picks them.
 * Once the shoe has a catalog row its normal page takes over at the same
 * address: delete the entry here then. Every fact needs a source that was read.
 */
export type UpcomingShoe = {
  name: string;
  brand: string;
  /** Catalog id of the model it replaces. */
  previous: string;
  /** US release month, YYYY-MM. */
  due: string;
  price: number;
  checked: string;
  summary: string;
  specs: { label: string; value: string; unit: string }[];
  specNote: string;
  changes: { part: string; text: string }[];
  sources: { label: string; url: string }[];
};

const upcoming = data as Record<string, UpcomingShoe | undefined>;

export const upcomingShoe = (id: string) => upcoming[id];
export const upcomingIds = Object.keys(data);

/** The announced shoe that will replace this one, with its id. */
export const upcomingAfter = (id: string) => {
  const key = upcomingIds.find((next) => upcoming[next]?.previous === id);
  return key ? { id: key, ...upcoming[key]! } : undefined;
};

const month = (value: string) =>
  new Date(`${value}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** "is due in the US in January 2027 at $140", or that the date has passed without our confirming it. */
export const dueText = (shoe: Pick<UpcomingShoe, "due" | "price">, today = new Date()) =>
  today.toISOString().slice(0, 7) > shoe.due
    ? `was due in ${month(shoe.due)} at $${shoe.price}. We haven't confirmed it's on sale yet`
    : `is due in the US in ${month(shoe.due)} at $${shoe.price}`;

export const checkedText = (shoe: Pick<UpcomingShoe, "checked">) =>
  new Date(`${shoe.checked}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
