import type { FuelProduct } from "@/lib/fueling";

/** Price of 25g of carbs, the one fair way to compare packets of different sizes. */
export const costPer25 = (p: FuelProduct) =>
  p.priceUsd != null && p.carbs > 0 ? Math.round((p.priceUsd * 2500) / p.carbs) / 100 : undefined;

// Gaps smaller than these don't decide anything for a runner.
const PRICE_RATIO = 1.2;
const CARBS_GAP = 5;
const CARBS_RATIO = 1.15;
const CAFFEINE_GAP = 25;
const SODIUM_GAP = 100;

type Side = "a" | "b";
const lower = (a: number, b: number): Side => (a < b ? "a" : "b");
const higher = (a: number, b: number): Side => (a > b ? "a" : "b");

/** Which side clearly wins on price per 25g, carbs a serving and caffeine; null where the gap is small. */
export const clearGaps = (a: FuelProduct, b: FuelProduct) => {
  const [costA, costB] = [costPer25(a), costPer25(b)];
  const [low, high] = [Math.min(a.carbs, b.carbs), Math.max(a.carbs, b.carbs)];
  const caffeineGap = Math.abs(a.caffeineMg - b.caffeineMg);
  return {
    cheaper: costA && costB && Math.max(costA, costB) / Math.min(costA, costB) >= PRICE_RATIO ? lower(costA, costB) : null,
    bigger: high - low >= CARBS_GAP && high >= low * CARBS_RATIO ? higher(a.carbs, b.carbs) : null,
    caffeine: caffeineGap >= CAFFEINE_GAP || (caffeineGap > 0 && Math.min(a.caffeineMg, b.caffeineMg) === 0) ? higher(a.caffeineMg, b.caffeineMg) : null,
    saltier: Math.abs(a.sodiumMg - b.sodiumMg) >= SODIUM_GAP ? higher(a.sodiumMg, b.sodiumMg) : null
  };
};

/** The top line of a compare page: what decides it, or that nothing does. */
export const compareLead = (a: FuelProduct, b: FuelProduct) => {
  const gaps = clearGaps(a, b);
  const pick = (side: Side) => (side === "a" ? [a, b] : [b, a]);
  const money = (p: FuelProduct) => `$${(costPer25(p) ?? 0).toFixed(2)}`;
  const lines: string[] = [];
  if (gaps.cheaper) {
    const [win, other] = pick(gaps.cheaper);
    lines.push(`Cheaper for the same carbs: ${win.display} (${money(win)} per 25g against ${money(other)}).`);
  }
  if (gaps.bigger) {
    const [win, other] = pick(gaps.bigger);
    lines.push(`More carbs in each serving: ${win.display} (${win.carbs}g against ${other.carbs}g).`);
  }
  if (gaps.caffeine) {
    const [more, less] = pick(gaps.caffeine);
    lines.push(
      less.caffeineMg
        ? `More caffeine: ${more.display} (${more.caffeineMg}mg against ${less.caffeineMg}mg).`
        : `Caffeine: only in ${more.display} (${more.caffeineMg}mg).`
    );
  }
  if (lines.length) return lines.join(" ");
  const close = costPer25(a) && costPer25(b) ? "Carbs, caffeine and price are close" : "Carbs and caffeine are close";
  if (gaps.saltier) {
    const [more, less] = pick(gaps.saltier);
    return `${close}. The gap is sodium: ${more.sodiumMg}mg in ${more.display}, ${less.sodiumMg}mg in ${less.display}.`;
  }
  return `${close}. Go by flavor and what your stomach has handled in training.`;
};
