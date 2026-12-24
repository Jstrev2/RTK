import { shoeWidths } from "./shoe-facts";

// US model pages checked December 2026. A link is a reference, never a
// guarantee of price or availability. Keep the brand's sample size visible.
type Source = {
  source?: string;
  sample?: string;
  shopLabel?: string;
  womenUrl?: string;
  purchase?: string;
  title?: string;
  note?: string;
  reference?: { url: string; label: string };
};

/**
 * Width sizes a shoe is sold in, copied from a page we read. Sizes are written
 * as that page writes them: letters (men's D is standard, women's B is), or
 * "Wide" where the page gives no letter. A gender we didn't read is left out.
 *
 * They live in data/shoe-facts.json. No entry means we haven't checked. Never
 * show it as "not made in wide".
 */
export type Widths = { men?: string[]; women?: string[]; url: string; womenUrl?: string; read: string };

const WIDE_MEN = ["2E", "4E", "6E", "Wide", "Extra Wide", "Extra wide"];
const WIDE_WOMEN = ["D", ...WIDE_MEN];

const widthsOf = (id: string): Widths | undefined => {
  const read = shoeWidths(id);
  return read ? { men: read.men, women: read.women, url: read.source, womenUrl: read.womenSource, read: read.checked } : undefined;
};

/** Men's and women's widths both read: only then can a page say no wide size is listed. */
export const bothWidthsRead = (id: string) => Boolean(widthsOf(id)?.men?.length && widthsOf(id)?.women?.length);

/** The sizes wider than standard, for men and women. Undefined when we have none on record. */
export function wideSizes(id: string): { men: string[]; women: string[] } | undefined {
  const men = widthsOf(id)?.men?.filter((width) => WIDE_MEN.includes(width)) ?? [];
  const women = widthsOf(id)?.women?.filter((width) => WIDE_WOMEN.includes(width)) ?? [];
  return men.length || women.length ? { men, women } : undefined;
}

const brooksMen = (page: string): Source => ({ source: `https://www.brooksrunning.com/en_us/mens/shoes/road-running-shoes/${page}.html` });

const models: Record<string, Source> = {
  "brooks-ghost-17": brooksMen("ghost-17/110442"),
  "brooks-ghost-18": brooksMen("ghost-18/110493"),
  "brooks-adrenaline-gts-25": brooksMen("adrenaline-gts-25/110454"),
  "brooks-adrenaline-gts-26": brooksMen("adrenaline-gts-26/110509"),
  "brooks-glycerin-22": brooksMen("glycerin-22/110445"),
  "brooks-glycerin-23": brooksMen("glycerin-23/110476"),
  "brooks-glycerin-22-gts": brooksMen("glycerin-gts-22/110446"),
  "brooks-glycerin-23-gts": brooksMen("glycerin-gts-23/110503"),
  "brooks-launch-gts-10": {
    source: "https://www.fleetfeet.com/products/mens-brooks-launch-gts-10",
    womenUrl: "https://www.fleetfeet.com/products/womens-brooks-launch-gts-10",
    shopLabel: "Fleet Feet",
    reference: { url: "https://www.brooksrunning.com/en_us/blog/advice-tips/brooks-launch-vs-launch-gts-comparison.html", label: "Brooks on the two Launch versions" },
    note: "Look for GTS on the box. The regular Launch 10 leaves out the GuideRails. The $110 figure is the original US list price. Remaining sizes vary by store."
  },
  "altra-escalante-4": {
    source: "https://www.altrarunning.com/en-us/products/mens-escalante-4-al0a85ne",
    womenUrl: "https://www.altrarunning.com/en-us/products/womens-escalante-4-al0a85nf",
    note: "The Original FootShape gives your toes space to spread. A broad forefoot and a wide midfoot are different fit needs. Check both before using this zero-drop shoe for a short race.",
    reference: { url: "https://www.rtings.com/running-shoes/reviews/altra/escalante-4", label: "RTINGS short-distance testing" }
  },
  "altra-escalante-5": {
    source: "https://www.altrarunning.com/en-us/products/mens-escalante-5-al0a85t2",
    womenUrl: "https://www.altrarunning.com/en-us/products/womens-escalante-5-al0a85tm"
  },
  "brooks-launch-12": {
    source: "https://www.brooksrunning.com/en_us/mens/shoes/road-running-shoes/launch-12/110481.html",
    womenUrl: "https://www.brooksrunning.com/en_us/womens/shoes/road-running-shoes/launch-12/120471.html",
    note: "The Launch 12 is a neutral shoe. If you want GuideRails, look for the GTS model name when you compare the older Launch versions."
  },
  "asics-gt-1000-15": {
    source: "https://www.asics.com/us/en-us/gt-1000-15/p/ANA_1011C230-001.html",
    womenUrl: "https://www.asics.com/us/en-us/gt-1000-15/p/ANA_1012B994-001.html",
    note: "ASICS sells the GT-1000 15 in several widths. For extra space, choose Wide in the size selector and check the full model name before ordering.",
    reference: { url: "https://www.asics.com/us/en-us/gt-1000-15-wide/p/ANA_1011C232-001.html", label: "ASICS GT-1000 15 Wide" }
  },
  "hoka-rincon-4": {
    note: "Choose the separate Rincon 4 Wide for more room. The men’s Wide style starts with 1155132. This older model suits steady long runs if you already enjoy firm cushioning. Sizes can be hard to find.",
    reference: { url: "https://www.runningshoesguru.com/reviews/road/hoka-rincon-4-review/", label: "Running Shoes Guru ride test" }
  },
  "hoka-rincon-5": {
    shopLabel: "Foot Locker · Wide",
    source: "https://www.footlocker.com/product/~/7512BWHT.html",
    note: "The link opens the men’s Rincon 5 Wide. Check the width on your size before ordering. The standard shoe has a different fit."
  },
  "hoka-clifton-10": {
    source: "https://stores.hoka.com/product/2241802/hoka-mens-clifton-10",
    shopLabel: "Hoka store finder"
  },
  "hoka-bondi-9": {
    source: "https://stores.hoka.com/product/2137133/hoka-mens-bondi-9",
    shopLabel: "Hoka store finder"
  },
  "nike-winflo-12": {
    source: "https://www.nike.com/t/winflo-12-mens-road-running-shoes-GYVSurvY/II7229-002",
    womenUrl: "https://www.nike.com/t/winflo-12-womens-road-running-shoes-OvlEv0az/HV9273-105",
    note: "The men’s link opens the Wide version. Confirm the fit selector after changing colors. Nike lists 9.2 oz for a women’s US 8.",
    reference: { url: "https://runrepeat.com/nike-winflo-12", label: "RunRepeat Winflo 12 measurements" }
  },
  "nike-vomero-18": {
    source: "https://www.nike.com/t/vomero-18-mens-road-running-shoes-RbJFbp/IB4033-102",
    womenUrl: "https://www.nike.com/t/nike-vomero-18-7rbVWb/IO9915-100",
    note: "Nike lists the women’s US 8 at 9.2 oz. The ReactX base gives this model a firmer landing than the full ZoomX midsole in the Plus."
  },
  "nike-vomero-plus": {
    source: "https://www.nike.com/t/vomero-plus-mens-road-running-shoes-5npsVBwT/HV8150-018",
    womenUrl: "https://www.nike.com/t/vomero-plus-womens-road-running-shoes-8AH6updi/IO9916-101",
    note: "Nike lists the women’s US 8 at 8.5 oz. Try a few turns in the Plus to see how the softer base feels under your heel."
  },
  "new-balance-fresh-foam-x-880-v15": {
    source: "https://www.newbalance.com/pd/fresh-foam-x-880v15/M880B15-B-115.html",
    reference: { url: "https://www.newbalance.com/pd/fresh-foam-x-880v15/W880W15-2E-065.html", label: "New Balance women’s specs" },
    title: "New Balance 880v15 | Drop, Weight & Fit",
    note: "New Balance lists a 6 mm drop for the Fresh Foam X 880v15. The men’s model weighs 299 g and the women’s weighs 236 g. Check the width selector as well as the size, since the product link can open on a specific width."
  },
  "nike-pegasus-premium": {
    source: "https://www.nike.com/t/pegasus-premium-mens-road-running-shoes-kWXqW9yR/HQ2592-102",
    title: "Nike Pegasus Premium Sizing, Weight & Drop",
    note: "Runners in RunRepeat’s fit poll leaned slightly small. If you’re between sizes, try your usual running size alongside a half size up. Check toe room and heel hold in both with the socks you run in.",
    reference: { url: "https://runrepeat.com/nike-pegasus-premium", label: "RunRepeat fit survey" }
  },
  "nike-vaporfly-4": {
    source: "https://www.nike.com/t/vaporfly-4-mens-road-racing-shoes-HK05JWOf/II7203-100"
  },
  "nike-alphafly-4": {
    source: "https://www.nike.com/t/alphafly-4-mens-road-racing-shoes-kMpKnW4b/IM5546-800",
    note: "Nike weighs different sizes for each Alphafly: 188 g for this one in a men’s US 8.5, and a US 10 for the 3. We converted both to a US 9 so you can compare them."
  },
  "puma-fast-r-nitro-elite-2": {
    sample: "EU 42",
    source: "https://us.puma.com/us/en/pd/tenis-de-running-hombre-fast-r-nitro-elite-2/310217",
    note: "Puma lists a 40 mm heel and 32 mm forefoot. The split sole leaves the plate exposed between them. Compare both ends of the shoe when moving from a conventional racer."
  },
  "puma-fast-r-nitro-elite-3": {
    sample: "UK 8"
  },
  "on-cloudboom-strike-lightspray": {
    source: "https://www.on.com/en-us/products/cloudboom-strike-ls-u-3ue3001/unisex",
    title: "On LightSpray Cloudboom Strike | Where to Buy & Fit",
    purchase: "Open On’s US page for the original LightSpray Cloudboom Strike and choose a unisex size. Check the women’s and men’s size pair before buying. If your size is unavailable, look for a restock alert or check the Strike 2 separately. The one-piece upper leaves little room to adjust heel hold."
  },
  "on-cloudboom-strike-2-lightspray": {
    source: "https://www.on.com/en-us/products/cloudboom-strike-2-ls-u-3ug3002/unisex",
    title: "On LightSpray Cloudboom Strike 2 | Where to Buy & Fit",
    purchase: "Choose the LightSpray version on On’s US store for the laceless upper. Check the paired men’s and women’s sizes and availability for your color. This generation uses CloudTec Sphere cushioning. The original Strike has its own product page."
  },
  "hoka-mach-6": {
    title: "Hoka Mach 6 Stack Height, Drop & Weight",
    note: "The nominal stack is 37 mm at the heel and 32 mm at the forefoot. RunRepeat measured 36 mm and 26.4 mm in its sample. That explains why the lab’s 9.6 mm drop differs from the 5 mm brand figure in the table.",
    reference: { url: "https://runrepeat.com/hoka-mach-6", label: "RunRepeat lab measurements" }
  },
  "new-balance-fresh-foam-x-more-v5": {
    note: "The More v5 has a listed 43 mm heel. RunRepeat measured 42.1 mm at the heel and 34.3 mm in front. When comparing a shoe’s drop, use both measurements from the same source.",
    reference: { url: "https://runrepeat.com/new-balance-fresh-foam-x-more-v5", label: "RunRepeat lab measurements" }
  }
};

/** What we hold on a shoe. `wideOption` follows from the width sizes above. */
export function shoeSource(id: string): (Source & { wideOption?: boolean; widths?: Widths }) | undefined {
  const source: Source | undefined = models[id];
  const known = widthsOf(id);
  if (!known) return source;
  return { ...source, widths: known, wideOption: Boolean(wideSizes(id)) };
}
