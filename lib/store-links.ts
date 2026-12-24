import data from "@/data/store-links.json";
import { getRetailerLinks, wrapFleetFeet, wrapZappos, type RetailerLink } from "./affiliate";
import { shoeSource } from "./shoe-sources";

/**
 * Where to buy a shoe: its own page at a brand or store when we know it, store
 * searches after that. Server only: the link file is too big to send to a browser.
 */
type Size = "men" | "women" | "all";
/** `label` reads on its own ("Men's at Zappos"); `store` is for a row already headed Men's. */
export type ShopLinkData = RetailerLink & { exact: boolean; store: string; size: Size };

type Pages = { fleetFeet?: { men?: string; women?: string; all?: string }; zappos?: { men?: string; women?: string } };
const pages = data.links as Record<string, Pages | undefined>;

/** A brand's men's page by its address: /mens/, -mens-, Puma's Spanish "hombre", New Balance style codes that start with M. */
const MENS_PAGE = /\bmens\b|\bhombre\b|\/M\d{3}/;
const SIZES: Record<Size, string> = { men: "Men's at ", women: "Women's at ", all: "" };

export const shopLinks = (shoe: { id: string; name: string; brand: string }) => {
  const source = shoeSource(shoe.id);
  const stored = pages[shoe.id];
  const exact: ShopLinkData[] = [];
  const add = (retailer: string, size: Size, store: string, url: string, affiliated = false) => {
    if (!exact.some((link) => link.url === url)) exact.push({ retailer, size, store, label: SIZES[size] + store, url, affiliated, exact: true });
  };
  const brand = source?.shopLabel || shoe.brand;
  // A few checked links point at a store because the brand no longer sells the shoe.
  const seller = (url: string, own: string) => (url.includes("fleetfeet.com") ? "fleet_feet" : own);
  if (source?.source) add(seller(source.source, "brand"), source.womenUrl || MENS_PAGE.test(source.source) ? "men" : "all", brand, source.source);
  if (source?.womenUrl) add(seller(source.womenUrl, "brand_women"), "women", brand, source.womenUrl);
  for (const size of ["men", "women", "all"] as const) {
    const slug = stored?.fleetFeet?.[size];
    if (slug) add("fleet_feet", size, "Fleet Feet", ...wrapFleetFeet(`https://www.fleetfeet.com/products/${slug}`));
  }
  for (const size of ["men", "women"] as const) {
    const id = stored?.zappos?.[size];
    if (id) add("zappos", size, "Zappos", ...wrapZappos(`https://www.zappos.com/product/${id}`));
  }

  const search: ShopLinkData[] = getRetailerLinks(shoe)
    .filter((link) => !exact.some((page) => page.retailer === link.retailer))
    .map((link) => ({ ...link, store: link.label, size: "all", exact: false }));
  // With a real page to open, the store's own size list shows the widths.
  if (source?.wideOption && !source.shopLabel && !exact.length) {
    const wide = getRetailerLinks({ name: `${shoe.name} Wide`, brand: shoe.brand }).find((link) => link.retailer === "running_warehouse");
    if (wide) search.unshift({ ...wide, retailer: "running_warehouse_wide", label: "Wide at Running Warehouse", store: "Running Warehouse, wide", size: "all", exact: false });
  }
  return { exact, search };
};

/** The few links a comparison or a list has room for: real pages first, one search if there is space. */
export const topShopLinks = (shoe: { id: string; name: string; brand: string }, count: number) => {
  const { exact, search } = shopLinks(shoe);
  // One store in both sizes beats two stores in one size.
  const store = exact.filter((link) => link.retailer === "fleet_feet").length ? "fleet_feet" : "zappos";
  const best = [...exact.filter((link) => link.retailer === store), ...exact.filter((link) => link.retailer !== store)];
  return [...best.slice(0, Math.max(2, count - 1)), ...search].slice(0, count);
};
