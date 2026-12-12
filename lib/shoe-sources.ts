import { brooksSpecs } from "./brooks-specs";

// US model pages checked December 2026. A link is a reference, never a
// guarantee of price or availability. Keep the brand's sample size visible.
type Source = {
  men?: number;
  women?: number;
  drop?: number;
  stack?: number;
  source?: string;
  sample?: string;
  purchase?: string;
  title?: string;
  note?: string;
  reference?: { url: string; label: string };
};

const models: Record<string, Source> = {
  "new-balance-fresh-foam-x-880-v15": {
    men: 10.5, women: 8.3, drop: 6,
    source: "https://www.newbalance.com/pd/fresh-foam-x-880v15/M880B15-B-115.html",
    reference: { url: "https://www.newbalance.com/pd/fresh-foam-x-880v15/W880W15-2E-065.html", label: "New Balance women’s specs" },
    title: "New Balance 880v15 | Drop, Weight & Fit",
    note: "New Balance lists a 6 mm drop for the Fresh Foam X 880v15. The men’s model weighs 299 g and the women’s weighs 236 g. Check the width selector as well as the size, since the product link can open on a specific width."
  },
  "nike-pegasus-premium": {
    men: 11.5, drop: 10, sample: "men’s US 10",
    source: "https://www.nike.com/t/pegasus-premium-mens-road-running-shoes-kWXqW9yR/HQ2592-102",
    title: "Nike Pegasus Premium Sizing, Weight & Drop",
    note: "Runners in RunRepeat’s fit poll leaned slightly small. If you’re between sizes, try your usual running size alongside a half size up. Check toe room and heel hold in both with the socks you run in.",
    reference: { url: "https://runrepeat.com/nike-pegasus-premium", label: "RunRepeat fit survey" }
  },
  "nike-vaporfly-4": {
    men: 6.7, drop: 6, sample: "men’s US 10", source: "https://www.nike.com/t/vaporfly-4-mens-road-racing-shoes-HK05JWOf/II7203-100"
  },
  "nike-alphafly-3": {
    men: 7.7, drop: 8, sample: "men’s US 10"
  },
  "nike-alphafly-4": {
    men: 6.6, women: 6.6, drop: 8, sample: "men’s US 8.5 / women’s US 10",
    source: "https://www.nike.com/t/alphafly-4-mens-road-racing-shoes-lw5UiD4C/IU4686-002",
    note: "Nike reports 188 g for a smaller sample than its men’s US 10 Alphafly 3. The two published weights alone can’t tell you how much lighter the 4 is in your size."
  },
  "puma-fast-r-nitro-elite-2": {
    men: 9.3, drop: 8, stack: 40, sample: "EU 42",
    source: "https://us.puma.com/us/en/pd/tenis-de-running-hombre-fast-r-nitro-elite-2/310217",
    note: "Puma lists a 40 mm heel and 32 mm forefoot. The split sole leaves the plate exposed between them. Compare both ends of the shoe when moving from a conventional racer."
  },
  "puma-fast-r-nitro-elite-3": {
    men: 6, drop: 8, stack: 40, sample: "UK 8"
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

export function shoeSource(id: string): Source | undefined {
  return brooksSpecs(id) ?? models[id];
}
