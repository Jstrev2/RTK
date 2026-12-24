/*
 * Race fueling math. One function, planFuel(), turns a race, a finish time
 * and a product into a timeline of servings. The Fuel Finder, every
 * /fuel/plan page and every product page run it, so they always agree.
 *
 * The rules, in plain terms (sources: ACSM/IOC consensus on carbohydrate
 * during exercise; Jeukendrup 2014; Burke et al. 2011; the 2016 joint position
 * paper "Nutrition and Athletic Performance"):
 *   - Under an hour, stored glycogen covers it. No fuel.
 *   - 60 to 75 minutes: up to 30g helps some runners; it's optional.
 *   - Longer: carbs at a steady rhythm, aiming for an hourly amount that grows
 *     with time on your feet (45 to 65g standard), higher for a trained gut.
 *   - Slower than 12:00 a mile the aim eases down to 45g at 15:00, because
 *     easier running burns less carbohydrate (Jeukendrup 2014). No cliff.
 *   - The first serving comes at 20 to 30 minutes, and nothing in the last 15:
 *     it won't reach your legs before the line. So a plan usually gives a bit
 *     less than its aim. Pages state what the plan gives, never the aim alone.
 *   - No dose over 30g. Bigger packets are squeezed or sipped in parts.
 *   - A drink mix never means more than 0.8 L an hour (the 2016 paper: 0.4 to
 *     0.8 L suits most athletes).
 *   - Caffeine is optional. Suppress schedules above the planning limit, including manual picks.
 */

import { raceMiles } from "./pace-band";

export const FUEL_TYPES = ["gel", "chew", "drink", "bar", "electrolyte"] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export type FuelProduct = {
  key: string;
  brand: string;
  name: string;
  /** "GU Energy Gel": brand + name, for cards and timelines. */
  display: string;
  type: FuelType;
  carbs: number;
  caffeineMg: number;
  sodiumMg: number;
  calories: number;
  servingSize?: string;
  /** Drink mixes: the water one serving is mixed with, where the brand says. */
  waterMl?: number;
  flavors: string[];
  priceUsd?: number;
  imageUrl?: string;
  productUrl?: string;
  notes?: string;
  releaseNote?: string;
};

export type Gut = "light" | "standard" | "trained";

export type RaceDef = {
  slug: string;
  label: string;
  short: string;
  miles: number;
  /** Slider range in minutes: roughly the world's best to a steady walk. */
  min: number;
  max: number;
  /** Where the slider starts. */
  start: number;
};

export const RACE_DEFS: RaceDef[] = [
  { slug: "5k", label: "5K", short: "5K", miles: raceMiles["5k"], min: 13, max: 75, start: 28 },
  { slug: "10k", label: "10K", short: "10K", miles: raceMiles["10k"], min: 27, max: 150, start: 55 },
  { slug: "half-marathon", label: "half marathon", short: "Half", miles: raceMiles["half-marathon"], min: 58, max: 240, start: 120 },
  { slug: "marathon", label: "marathon", short: "Marathon", miles: raceMiles["marathon"], min: 122, max: 480, start: 240 },
  { slug: "50k", label: "50K", short: "50K", miles: raceMiles["50k"], min: 160, max: 600, start: 330 }
];

export const findRaceDef = (slug: string) => RACE_DEFS.find((race) => race.slug === slug);

/** Slider range for any distance: 4:30 a mile (elite) to 20:00 a mile (walking). */
export const rangeForMiles = (miles: number) => ({
  min: Math.max(10, Math.round(miles * 4.5)),
  max: Math.max(30, Math.round(miles * 20)),
  start: Math.round(miles * 10)
});

/** Only products with carbs can be scheduled; electrolyte tabs and caps can't fuel a race. */
export const isPlannable = (product: Pick<FuelProduct, "type" | "carbs">) =>
  product.type !== "electrolyte" && product.carbs >= 10;

export const NO_FUEL_UNDER = 60;
const OPTIONAL_UNDER = 75;
const LAST_WINDOW = 15;
const FIRST_NOT_BEFORE = 20;
const FIRST_BY = 30;
const SHORTEST_GAP = 12;
/** Most carbs to take at once, in grams. */
export const MAX_DOSE = 30;
export const MAX_LITRES_PER_HOUR = 0.8;
/** A bottle when the brand doesn't say how much water. */
export const BOTTLE_ML = 500;
const MAX_SIP_ML = 300;
const CAFFEINE_AIM = 200;
// Minutes a mile between which the aim eases down to 45g.
const EASE_FROM = 12;
const EASE_TO = 15;
const EASY_AIM = 45;
// Tool policy, not an individual intake recommendation. Apply this to a
// manually selected caffeinated base as well as to the optional late swap.
export const CAFFEINE_MAX = 300;
export const exceedsCaffeineLimit = (plan: Pick<FuelPlan, "totalCaffeine">) =>
  plan.totalCaffeine > CAFFEINE_MAX;

// Finish time against carbs an hour. The steps slope over a few minutes, so
// one minute never adds two gels.
const AIMS = [[60, 30], [75, 45], [110, 45], [120, 55], [140, 55], [150, 65]] as const;

const baseAim = (minutes: number) => {
  const next = AIMS.findIndex(([at]) => at >= minutes);
  if (next === -1) return AIMS[AIMS.length - 1][1];
  if (next === 0) return AIMS[0][1];
  const [[fromAt, from], [toAt, to]] = [AIMS[next - 1], AIMS[next]];
  return from + ((to - from) * (minutes - fromAt)) / (toAt - fromAt);
};

const share = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Grams of carbs an hour to aim for. `pace` is minutes a mile. */
export const carbTargetFor = (minutes: number, gut: Gut = "standard", pace = 0) => {
  const base = baseAim(minutes);
  // A trained gut takes 25g more, from a race of 1:30 up.
  const aim = gut === "light" ? Math.max(30, base - 20) : gut === "trained" ? base + 25 * share(minutes, OPTIONAL_UNDER, 90) : base;
  return Math.round(aim - Math.max(0, aim - EASY_AIM) * share(pace, EASE_FROM, EASE_TO));
};

const waterMlOf = (product: FuelProduct) => (product.type === "drink" ? product.waterMl ?? BOTTLE_ML : 0);

/** How many goes one packet or bottle is taken in: 1 for a normal gel, 3 for a 90g pouch. */
export const partsFor = (product: FuelProduct) =>
  Math.max(1, Math.ceil(product.carbs / MAX_DOSE), Math.ceil(waterMlOf(product) / MAX_SIP_ML));

/** A third of a pouch as a product of its own, so sums, labels and the printout need no special case. */
const partOf = (product: FuelProduct, parts: number): FuelProduct =>
  parts === 1
    ? product
    : {
        ...product,
        display: `1/${parts} ${product.display}`,
        carbs: product.carbs / parts,
        caffeineMg: product.caffeineMg / parts,
        sodiumMg: product.sodiumMg / parts,
        calories: product.calories / parts,
        waterMl: waterMlOf(product) / parts || undefined,
        priceUsd: product.priceUsd == null ? undefined : product.priceUsd / parts
      };

/** One thing to take at one moment: a whole gel, or part of a big one. */
export type Serving = {
  /** Minutes after the start. */
  at: number;
  mile: number;
  product: FuelProduct;
};

export type FuelPlan = {
  minutes: number;
  miles: number;
  product: FuelProduct;
  /** Caffeinated product swapped in for the last servings, if any. */
  late?: FuelProduct;
  need: "none" | "optional" | "yes";
  /** Carbs an hour the math aims for. What the plan gives is carbsPerHour. */
  target: number;
  /** Everything to take, in order. */
  servings: Serving[];
  /** Goes per packet: 1, or more when one packet is too much at once. */
  parts: number;
  /** Packets opened on the course. The last one may not be finished. */
  used: number;
  /** Minutes between servings (0 when there is one or none). */
  every: number;
  /** Carbs an hour the timeline actually delivers. */
  carbsPerHour: number;
  /** Packets to carry: those used, plus one spare from three up unless the last one leaves some over. */
  pack: number;
  spare: number;
  /** What to pack, by product, spare included. */
  packs: { product: FuelProduct; count: number }[];
  totalCarbs: number;
  totalCaffeine: number;
  sodiumPerHour: number;
  /** Drink mixes only: litres an hour the plan has you drink. */
  litresPerHour: number;
  /** The drink limit, not the carb aim, set the rhythm. */
  drinkCapped: boolean;
};

export function planFuel({
  minutes,
  miles,
  product,
  gut = "standard",
  late: wantedLate
}: {
  minutes: number;
  miles: number;
  product: FuelProduct;
  gut?: Gut;
  /** Swap the last servings for this caffeinated product (count chosen for about 200mg). */
  late?: FuelProduct;
}): FuelPlan {
  const pace = minutes / miles;
  const target = carbTargetFor(minutes, gut, pace);
  const need: FuelPlan["need"] = minutes < NO_FUEL_UNDER ? "none" : minutes < OPTIONAL_UNDER ? "optional" : "yes";
  const parts = partsFor(product);
  const dose = product.carbs / parts;
  const times: number[] = [];
  let drinkCapped = false;

  if (need !== "none" && isPlannable(product)) {
    const cutoff = minutes - LAST_WINDOW;
    const forCarbs = Math.max(SHORTEST_GAP, (dose / target) * 60);
    const forDrink = (waterMlOf(product) / parts / 1000 / MAX_LITRES_PER_HOUR) * 60;
    drinkCapped = forDrink > forCarbs;
    const interval = Math.max(forCarbs, forDrink);
    // Optional means a small amount: one normal gel, never more than one full dose of carbs.
    const most = need === "optional" ? Math.floor(MAX_DOSE / dose) : Infinity;
    const first = Math.min(FIRST_BY, Math.max(FIRST_NOT_BEFORE, interval));
    for (let t = first; Math.round(t) <= cutoff && times.length < most; t += interval) times.push(Math.round(t));
  }

  const n = times.length;
  const used = Math.ceil(n / parts);
  const late =
    wantedLate && n && product.caffeineMg === 0 && wantedLate.caffeineMg > 0 && wantedLate.caffeineMg <= CAFFEINE_MAX && partsFor(wantedLate) === parts
      ? wantedLate
      : undefined;
  const lateCount = late
    ? Math.max(1, Math.min(Math.ceil(used / 2), Math.floor(CAFFEINE_MAX / late.caffeineMg), Math.round(CAFFEINE_AIM / late.caffeineMg)))
    : 0;
  const [part, latePart] = [partOf(product, parts), late && partOf(late, parts)];
  const servings: Serving[] = times.map((at, i) => ({
    at,
    mile: Math.round((at / pace) * 10) / 10,
    product: latePart && Math.floor(i / parts) >= used - lateCount ? latePart : part
  }));
  const spare = used >= 3 && n % parts === 0 ? 1 : 0;
  const hours = minutes / 60;
  const sum = (pick: (p: FuelProduct) => number) => servings.reduce((total, s) => total + pick(s.product), 0);
  return {
    minutes,
    miles,
    product,
    late,
    need,
    target,
    servings,
    parts,
    used,
    every: n > 1 ? Math.round((times[n - 1] - times[0]) / (n - 1)) : 0,
    carbsPerHour: Math.round(sum((p) => p.carbs) / hours),
    pack: used + spare,
    spare,
    packs: [
      { product, count: used - lateCount + spare },
      ...(late ? [{ product: late, count: lateCount }] : [])
    ].filter(({ count }) => count > 0),
    totalCarbs: Math.round(sum((p) => p.carbs)),
    totalCaffeine: Math.round(sum((p) => p.caffeineMg)),
    sodiumPerHour: Math.round(sum((p) => p.sodiumMg) / hours),
    litresPerHour: sum(waterMlOf) / 1000 / hours,
    drinkCapped: drinkCapped && n > 1
  };
}

/** What the packing list costs, whole packets and the spare included. */
export function packingCost(plan: FuelPlan): number | null {
  let total = 0;
  for (const { product, count } of plan.packs) {
    if (product.priceUsd == null) return null;
    total += product.priceUsd * count;
  }
  return total;
}

/** The fastest anyone races is about 3:40 a mile; slower than 60:00 isn't a race. */
export const plausibleFinish = (minutes: number, miles: number) => {
  const pace = minutes / miles;
  return pace >= 3.66 && pace <= 60;
};

/** What a runner calls one serving of this kind of product. */
export const unitFor = (type: FuelType, count = 1) => {
  const one = type === "drink" ? "bottle" : type === "bar" ? "bar" : type === "chew" ? "serving" : type === "electrolyte" ? "dose" : "gel";
  return count === 1 ? one : `${one}s`;
};

/** "0:45", "3:05" clock for minutes after the start. */
export const clock = (minutes: number) => {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
};

/** Finish time label: "45 min" under an hour, "3:30" from there. */
export const finishLabel = (minutes: number) => {
  if (Number.isInteger(minutes)) return minutes < 60 ? `${minutes} min` : clock(minutes);
  const seconds = Math.round(minutes * 60);
  return `${clock(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
};

export const paceLabel = (minutes: number, miles: number) => {
  const seconds = Math.round((minutes / miles) * 60);
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}/mi`;
};

const PART_WORD: Record<number, string> = { 2: "half", 3: "a third", 4: "a quarter" };

/** What to take at each time: "one gel", "half a bottle", "a third of a gel". */
export const doseText = (plan: Pick<FuelPlan, "parts" | "product">) => {
  const unit = unitFor(plan.product.type);
  if (plan.parts === 1) return `one ${unit}`;
  return plan.parts === 2 ? `half a ${unit}` : `${PART_WORD[plan.parts] ?? `1/${plan.parts}`} of a ${unit}`;
};

/** Why a big packet or a bottle isn't one dose; empty for a normal gel. */
export const partsText = (plan: Pick<FuelPlan, "parts" | "product">) => {
  if (plan.parts === 1) return "";
  if (plan.product.type === "drink") return `Sip ${doseText(plan)} at a time, not the whole thing at once.`;
  return `One ${unitFor(plan.product.type)} is ${Math.round(plan.product.carbs)}g of carbs, so take ${doseText(plan)} at a time, not all at once.`;
};

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The plan in one line, for headlines and descriptions. */
export const scheduleText = (plan: FuelPlan) => {
  const times = plan.servings.map(({ at }) => clock(at));
  if (!times.length) return "No fuel needed: you're done before you'd use it.";
  const dose = doseText(plan);
  const when = times.length === 1 ? `${dose} at ${times[0]}` : times.length === 2 ? `${dose} at ${times[0]} and ${times[1]}` : "";
  if (plan.need === "optional") return `${sentence(when || `${dose} every ${plan.every} minutes from ${times[0]}`)} if you want it. It's optional.`;
  if (times.length === 1) return `${sentence(when)}.`;
  const count = `${plan.used} ${unitFor(plan.product.type, plan.used)}`;
  if (times.length === 2 && plan.parts === 1) return `${count}, at ${times[0]} and ${times[1]}.`;
  return `${count}, ${when || `${plan.parts === 1 ? "one" : dose} every ${plan.every} minutes from ${times[0]}`}.`;
};

/** What the plan gives an hour beside what it aims for, and why they differ. */
export const rateText = (plan: FuelPlan) => {
  if (!plan.servings.length) return "";
  const gives = `This plan gives about ${plan.carbsPerHour}g of carbs an hour.`;
  if (plan.need === "optional") return gives;
  const gap = plan.target - plan.carbsPerHour;
  if (gap >= -2 && gap <= 2) return `${gives} That's what we aim for at this time and pace.`;
  if (gap < 0) return `${gives} We aim for ${plan.target}g, and the servings land a little over it.`;
  return plan.drinkCapped
    ? `${gives} We aim for ${plan.target}g, but this drink alone would take more than ${MAX_LITRES_PER_HOUR} L an hour to get there.`
    : `${gives} We aim for ${plan.target}g and land lower, because the first serving waits 20 to 30 minutes, nothing falls in the last 15 and servings stay at least ${SHORTEST_GAP} minutes apart.`;
};

export type FuelPick = { id: "classic" | "fewest" | "caffeine"; label: string; plan: FuelPlan };

/** A pick's card line: "10 gels", or how many are caffeinated and what that adds up to. */
export const pickCount = ({ id, plan }: FuelPick) => {
  if (id !== "caffeine") return `${plan.used} ${unitFor(plan.product.type, plan.used)}`;
  const last = plan.packs.find(({ product }) => product === plan.late)?.count ?? 0;
  return `Last ${last} of ${plan.used}: ${plan.totalCaffeine}mg`;
};

const byKey = (a: FuelProduct, b: FuelProduct) => a.key.localeCompare(b.key);

/** The caffeinated gel closest in size to a base gel, same brand first. */
export const caffeinatedPartner = (base: FuelProduct, products: FuelProduct[]) =>
  products
    .filter((p) => p.caffeineMg > 0 && p.caffeineMg <= CAFFEINE_MAX && p.type === base.type && isPlannable(p) && partsFor(p) === partsFor(base) && Math.abs(p.carbs - base.carbs) <= 8)
    .sort(
      (a, b) =>
        Number(b.brand === base.brand) - Number(a.brand === base.brand) ||
        Math.abs(a.carbs - base.carbs) - Math.abs(b.carbs - base.carbs) ||
        Math.abs(a.caffeineMg - 75) - Math.abs(b.caffeineMg - 75) ||
        byKey(a, b)
    )[0];

/**
 * Three ways to fuel a race from the real catalog: the classic default, the
 * gel that needs the fewest packets, and the classic with caffeine in the
 * last servings. Pocket fuel only (gels and chews).
 */
export function picksFor({
  minutes,
  miles,
  products,
  defaultKey,
  gut = "standard"
}: {
  minutes: number;
  miles: number;
  products: FuelProduct[];
  defaultKey?: string;
  gut?: Gut;
}): FuelPick[] {
  const pocket = products.filter((p) => (p.type === "gel" || p.type === "chew") && isPlannable(p));
  if (!pocket.length || minutes < NO_FUEL_UNDER) return [];
  const plan = (product: FuelProduct, late?: FuelProduct) => planFuel({ minutes, miles, product, gut, late });

  const classic =
    pocket.find((p) => p.key === defaultKey && p.caffeineMg === 0) ??
    [...pocket]
      .filter((p) => p.caffeineMg === 0 && p.type === "gel")
      .sort((a, b) => Math.abs(a.carbs - 25) - Math.abs(b.carbs - 25) || byKey(a, b))[0] ??
    pocket.find((p) => p.caffeineMg === 0);
  if (!classic) return [];
  const base = plan(classic);
  const picks: FuelPick[] = [{ id: "classic", label: "The classic", plan: base }];

  const fewest = pocket
    .filter((p) => p.caffeineMg === 0 && p.type === "gel" && p.key !== classic.key && p.carbs <= 60)
    .sort((a, b) => b.carbs - a.carbs || a.sodiumMg - b.sodiumMg || byKey(a, b))[0];
  if (fewest) {
    const fewer = plan(fewest);
    if (fewer.used < base.used) picks.push({ id: "fewest", label: "Fewest to carry", plan: fewer });
  }

  const partner = caffeinatedPartner(classic, pocket);
  if (partner && base.servings.length) picks.push({ id: "caffeine", label: "Caffeine late", plan: plan(classic, partner) });
  return picks;
}

/** Plan page address part for a finish time: 225 -> "3-45". */
export const finishSlug = (minutes: number) =>
  `${Math.floor(minutes / 60)}-${(minutes % 60).toString().padStart(2, "0")}`;

/** Finish times with a /fuel/plan page: 15-minute steps across each race's slider range. */
export const planTimesFor = (race: RaceDef) => {
  const times: number[] = [];
  for (let t = Math.ceil(race.min / 15) * 15; t <= race.max; t += 15) {
    // The 5K only gets pages where the math gives a serving (walkers).
    if (race.slug === "5k" && t < NO_FUEL_UNDER) continue;
    times.push(t);
  }
  return times;
};
