export type RetailerLink = {
  retailer: string;
  label: string;
  url: string;
  affiliated: boolean;
};

const AMAZON_TAG = process.env.NEXT_PUBLIC_AMAZON_TAG ?? "";
// Optional deep-link wrappers (e.g. AvantLink/Impact click URLs that take an
// encoded destination). When unset, links go direct so the UX works before
// affiliate accounts are approved.
const RW_WRAP = process.env.NEXT_PUBLIC_RUNNING_WAREHOUSE_LINK_PREFIX ?? "";
const FLEET_FEET_WRAP = process.env.NEXT_PUBLIC_FLEET_FEET_LINK_PREFIX ?? "";
const DICKS_WRAP = process.env.NEXT_PUBLIC_DICKS_LINK_PREFIX ?? "";
const ZAPPOS_WRAP = process.env.NEXT_PUBLIC_ZAPPOS_LINK_PREFIX ?? "";

const wrap = (prefix: string, url: string) =>
  prefix ? `${prefix}${encodeURIComponent(url)}` : url;

/** For links to one product page: the address to use, and whether it can earn. */
export const wrapFleetFeet = (url: string): [string, boolean] => [wrap(FLEET_FEET_WRAP, url), Boolean(FLEET_FEET_WRAP)];
export const wrapZappos = (url: string): [string, boolean] => [wrap(ZAPPOS_WRAP, url), Boolean(ZAPPOS_WRAP)];

// Running Warehouse retired /searchresults.html (it 404s, checked December
// 7, 2026). search-mens.html is their live search; despite the name it
// returns women's models too.
const runningWarehouseSearch = (query: string) =>
  `https://www.runningwarehouse.com/search-mens.html?searchtext=${query}`;

/**
 * Store searches for a shoe: the fallback when lib/store-links.ts has no exact
 * page. They never 404, but on a 2024 model they often show another shoe.
 */
export const getRetailerLinks = (shoe: {
  name: string;
  brand: string;
}): RetailerLink[] => {
  const query = encodeURIComponent(shoe.name);

  const amazon = `https://www.amazon.com/s?k=${query}+running+shoes${
    AMAZON_TAG ? `&tag=${AMAZON_TAG}` : ""
  }`;
  const runningWarehouse = runningWarehouseSearch(query);
  const fleetFeet = `https://www.fleetfeet.com/search?q=${query}`;
  const dicks = `https://www.dickssportinggoods.com/search/SearchDisplay?searchTerm=${query}`;

  return [
    {
      retailer: "amazon",
      label: "Amazon",
      url: amazon,
      affiliated: Boolean(AMAZON_TAG)
    },
    {
      retailer: "running_warehouse",
      label: "Running Warehouse",
      url: wrap(RW_WRAP, runningWarehouse),
      affiliated: Boolean(RW_WRAP)
    },
    {
      retailer: "fleet_feet",
      label: "Fleet Feet",
      url: wrap(FLEET_FEET_WRAP, fleetFeet),
      affiliated: Boolean(FLEET_FEET_WRAP)
    },
    {
      retailer: "dicks",
      label: "Dick's",
      url: wrap(DICKS_WRAP, dicks),
      affiliated: Boolean(DICKS_WRAP)
    }
  ];
};

/**
 * Retailer search links for run fuel. Search pages are more durable than
 * product-detail URLs and can use the same affiliate wrappers as shoes.
 */
export const getFuelRetailerLinks = (product: {
  name: string;
  brand: string;
}): RetailerLink[] => {
  const query = encodeURIComponent(`${product.brand} ${product.name}`);
  const amazon = `https://www.amazon.com/s?k=${query}${
    AMAZON_TAG ? `&tag=${AMAZON_TAG}` : ""
  }`;
  // Running Warehouse search matches whole product names, and our variant
  // suffixes ("Energy Gel (Caffeinated)") are flavors on their side, so the
  // suffix turns a hit into "no matches".
  const baseName = product.name.replace(/\s*\([^)]*\)/g, "").trim();
  const runningWarehouse = runningWarehouseSearch(encodeURIComponent(`${product.brand} ${baseName}`));
  const fleetFeet = `https://www.fleetfeet.com/search?q=${query}`;

  return [
    {
      retailer: "amazon",
      label: "Amazon",
      url: amazon,
      affiliated: Boolean(AMAZON_TAG)
    },
    {
      retailer: "running_warehouse",
      label: "Running Warehouse",
      url: wrap(RW_WRAP, runningWarehouse),
      affiliated: Boolean(RW_WRAP)
    },
    {
      retailer: "fleet_feet",
      label: "Fleet Feet",
      url: wrap(FLEET_FEET_WRAP, fleetFeet),
      affiliated: Boolean(FLEET_FEET_WRAP)
    }
  ];
};

export const hasAnyAffiliateProgram = () =>
  Boolean(AMAZON_TAG || RW_WRAP || FLEET_FEET_WRAP || DICKS_WRAP || ZAPPOS_WRAP);
