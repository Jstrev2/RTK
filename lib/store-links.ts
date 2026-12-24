import data from "@/data/store-links.json";
import { getRetailerLinks, wrapFleetFeet, wrapZappos, type RetailerLink } from "./affiliate";
import { shoeSpecs, shoeWidths, womenOnly } from "./shoe-facts";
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

/**
 * Whose sizes a page in a brand's shop has, read from its address. Most say so
 * in words (Puma also in Spanish). The rest use style codes: ASICS 1011 is men's
 * and 1012 women's, Saucony and New Balance use an M or a W, and Skechers starts
 * women's with a 1 and men's with a 2.
 */
const WOMENS_PAGE = /(?<![a-z])womens?(?![a-z])|ANA_1012|\/\d+W\.html|newbalance\.com\/pd\/[^/]+\/W|skechers\.com\/[^/]+\/1\d{5}\.|on\.com\/.*-w-/;
const MENS_PAGE = /(?<![a-z])mens?(?![a-z])|hombre|ANA_1011|\/\d+M\.html|newbalance\.com\/pd\/[^/]+\/M|skechers\.com\/[^/]+\/2\d{5}\./;
const pageSize = (url: string): Size => (WOMENS_PAGE.test(url) ? "women" : MENS_PAGE.test(url) ? "men" : "all");

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
/** A product page in a brand's shop: not its press room or blog, a list of shoes, or one width only. */
const SHOP_PAGE =
  /^https:\/\/(?:www\.|usa?\.)?([a-z0-9-]+)\.(?:com|us|co)\/(?!.*(?:\/(?:blog|pages|press|stories|c)\/|press-release|newsroom|wide|narrow))(?:.*\/)?(?:products?\/|pd?\/|t\/|.*\.html$|(?:wo)?mens-|us\/[a-z0-9-]+-(?:wo)?mens$)/;
/** Another country's shop: /CA/en_CA/, /au/en-au/, /en_gb/. */
const ABROAD = /\/(?!en[-_]us\/)[a-z]{2}[-_][a-z]{2}\//i;

/** The address names this shoe: its version number and a word of its name. */
const namesShoe = (url: string, shoe: { name: string; brand: string }) => {
  const words = shoe.name.slice(shoe.brand.length).toLowerCase().match(/[a-z]{3,}|\d+/g) ?? [];
  const version = words.filter((word) => /\d/.test(word)).pop();
  const address = url.toLowerCase().replace(/^https:\/\/[^/]+/, "");
  const text = words.filter((word) => !/\d/.test(word));
  return (!version || new RegExp(`(^|\\D)${version}(\\D|$)`).test(address)) && (!text.length || text.some((word) => address.includes(word)));
};

/**
 * The shoe's page in its brand's own US shop, when we read the price there. Next
 * best is the page we read the widths on, if its address names the shoe.
 */
const ownStorePage = (shoe: { id: string; name: string; brand: string }) => {
  const inShop = (page?: string) => {
    const shop = page?.match(SHOP_PAGE)?.[1];
    return shop && !ABROAD.test(page!) && letters(shop).startsWith(letters(shoe.brand).slice(0, 3)) ? page : undefined;
  };
  const widthsPage = inShop(shoeWidths(shoe.id)?.source);
  const url = inShop(shoeSpecs(shoe.id)?.sources.price) ?? (widthsPage && namesShoe(widthsPage, shoe) ? widthsPage : undefined);
  return url ? { url, size: womenOnly(shoe.id) ? ("women" as const) : pageSize(url) } : null;
};

/** Brands Fleet Feet and Zappos sell, told from the pages we know there. For the rest a store search comes up empty. */
const carriedBrands = new Map<string, boolean>();
const inStores = (brand: string) => {
  const start = `${brand.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-`;
  if (!carriedBrands.has(start)) carriedBrands.set(start, Object.keys(pages).some((id) => id.startsWith(start)));
  return carriedBrands.get(start)!;
};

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
  const own = source?.source ? null : ownStorePage(shoe);
  if (own) add("brand", own.size, brand, own.url);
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
    .filter((link) => !exact.some((page) => page.retailer === link.retailer) && (link.retailer === "amazon" || inStores(shoe.brand) || (link.retailer === "dicks" && shoe.brand === "Under Armour")))
    .map((link) => ({ ...link, store: link.label, size: "all", exact: false }));
  // With a real page to open, the store's own size list shows the widths.
  if (source?.wideOption && !source.shopLabel && !exact.length && inStores(shoe.brand)) {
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
