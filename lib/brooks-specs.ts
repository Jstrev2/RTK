// Drop (mm) and weights (oz) from the US men's and women's product pages.
// Keep the two catalog readers in sync while imported rows still carry older specs.
const specs: Record<string, [number, number, number, string, string]> = {
  "brooks-ghost-17": [10, 10.1, 9, "ghost-17", "110442"],
  "brooks-ghost-18": [10, 10.2, 9.2, "ghost-18", "110493"],
  "brooks-adrenaline-gts-25": [10, 10.6, 9.5, "adrenaline-gts-25", "110454"],
  "brooks-adrenaline-gts-26": [10, 10.8, 9.6, "adrenaline-gts-26", "110509"],
  "brooks-glycerin-22": [10, 10.2, 9.1, "glycerin-22", "110445"],
  "brooks-glycerin-23": [8, 10.6, 9.5, "glycerin-23", "110476"],
  "brooks-glycerin-22-gts": [10, 10.7, 9.5, "glycerin-gts-22", "110446"],
  "brooks-glycerin-23-gts": [8, 11, 9.8, "glycerin-gts-23", "110503"]
};

export function brooksSpecs(id: string) {
  const entry = specs[id];
  if (!entry) return;
  const [drop, men, women, model, style] = entry;
  return { drop, men, women, source: `https://www.brooksrunning.com/en_us/mens/shoes/road-running-shoes/${model}/${style}.html` };
}
