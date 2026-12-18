import { rankPopularity, type ShoeCard } from "./shoe-catalog";
import { applyFilters, EMPTY_FILTERS, toQuery, type GridFilters } from "./shoe-filters";
import { versionFamily } from "./shoe-utils";

/**
 * The Shoe Finder's three taps (and an optional budget) turned into a pool of
 * shoes, the same pool the grid shows for "see all matches", ranked by
 * popularity so the top three are the most bought and searched shoes that fit
 * the answers, and are different models.
 */

export type FinderAnswers = {
  run: string; // a usage id, e.g. "long_run"
  feel: "" | "soft" | "balanced" | "fast";
  feet: "" | "none" | "support" | "wide";
  budget: number; // 0 = any
};

export type FinderPick = { shoe: ShoeCard; reason: string; badge: string };

/** The Finder's budget choices, low to high. "Any price" is 0. */
export const FINDER_BUDGETS = [130, 160, 200];

export type FinderResult = {
  picks: FinderPick[];
  total: number;
  /** What had to be dropped to find anything, in plain words. */
  loosened: string | null;
  /** /shoes link with the same filters applied. */
  gridHref: string;
  /**
   * Set when a bigger budget would do better than this result: the next
   * budget choice that does (0 = any price) and the cheapest shoe it brings
   * in (0 = price unknown). The Finder offers it as a button; it never goes
   * over budget itself.
   */
  raise: { budget: number; from: number } | null;
};

const FEEL_CUSHION: Record<string, string> = { soft: "maximum", balanced: "moderate" };

const RUN_PHRASE: Record<string, string> = {
  daily_trainer: "everyday miles",
  long_run: "long runs",
  speed_work: "fast workouts",
  race_day: "race day",
  recovery_runs: "easy days"
};

export function finderFilters(answers: FinderAnswers): GridFilters {
  return {
    ...EMPTY_FILTERS,
    use: answers.run,
    cushion: FEEL_CUSHION[answers.feel] ?? "",
    support: answers.feet === "support" ? "support" : "",
    wide: answers.feet === "wide",
    max: answers.budget,
    sort: answers.feel === "fast" ? "weight" : "popular"
  };
}

/** "Ghost 18" and "Ghost 17" are one family; only the best of them is picked. */
const family = versionFamily;

/**
 * Which group a shoe falls in for these answers; lower goes first. Inside a
 * group the order is popularity (POPULARITY.md). Each step is one the page
 * states: for race day or speed work, shoes made first for that run; asked
 * for support, true stability shoes before ones only steadier than most; no
 * support needs, full stability shoes last; asked for fast, shoes made for
 * speed work or racing, or 8.5 oz and under, first.
 */
export const FAST_OZ = 8.5;
// Runs where a shoe made for something else is a stand-in at best.
const SPECIALIST_RUNS = new Set(["race_day", "speed_work"]);
const builtForSpeed = (shoe: ShoeCard) =>
  shoe.uses.includes("speed_work") || shoe.uses.includes("race_day") || (shoe.weight !== null && shoe.weight > 0 && shoe.weight <= FAST_OZ);

function answerTier(shoe: ShoeCard, answers: FinderAnswers) {
  const trueStability = shoe.support === "moderate" || shoe.support === "motion_control";
  let tier = 0;
  if (SPECIALIST_RUNS.has(answers.run) && shoe.uses[0] !== answers.run) tier += 4;
  if (answers.feet === "support" && !trueStability) tier += 2;
  if ((answers.feet === "none" || !answers.feet) && trueStability) tier += 2;
  if (answers.feel === "fast" && !builtForSpeed(shoe)) tier += 1;
  return tier;
}

const byPopularity = (a: ShoeCard, b: ShoeCard) =>
  rankPopularity(b) - rankPopularity(a) || (b.released ?? "").localeCompare(a.released ?? "") || a.id.localeCompare(b.id);

function reasonFor(shoe: ShoeCard, answers: FinderAnswers): string {
  const ride =
    shoe.cushion === "maximum" ? "Soft, max-cushion ride" : shoe.cushion === "minimal" ? "Firm, fast ride" : "Balanced ride";
  const extras: string[] = [];
  if (shoe.support !== "neutral") extras.push(shoe.support === "mild" ? "light support" : "real support");
  if (shoe.toeBox === "wide" || shoe.toeBox === "extra_wide") extras.push("a roomy toe box");
  const use = RUN_PHRASE[answers.run] ?? RUN_PHRASE[shoe.uses[0]] ?? "running";
  const weight = answers.feel === "fast" && shoe.weight ? `, ${shoe.weight} oz` : "";
  return `${ride}${extras.length ? ` with ${extras.join(" and ")}` : ""}, made for ${use}${weight}.`;
}

/** The top three of a pool: popular, right for the answers, one per model family. */
function topPicks(pool: ShoeCard[], answers: FinderAnswers): FinderPick[] {
  // When the feel had to give way, the nearest feel still comes first: asked
  // for soft, a balanced shoe goes ahead of a firm one however popular.
  const want = FEEL_CUSHION[answers.feel];
  const feelGap = (shoe: ShoeCard) => (!want || shoe.cushion === want ? 0 : want === "moderate" || shoe.cushion === "moderate" ? 1 : 2);
  const ranked = [...pool].sort((a, b) => feelGap(a) - feelGap(b) || answerTier(a, answers) - answerTier(b, answers) || byPopularity(a, b));
  const seen = new Set<string>();
  const top: ShoeCard[] = [];
  for (const shoe of ranked) {
    const key = family(shoe.name);
    if (seen.has(key)) continue;
    seen.add(key);
    top.push(shoe);
    if (top.length === 3) break;
  }
  const cheapest = top.length > 1 ? top.reduce((a, b) => (b.price && b.price < a.price ? b : a)) : null;
  const lightest = top.length > 1 ? top.reduce((a, b) => (b.weight && a.weight && b.weight < a.weight ? b : a)) : null;
  const tallest = top.length > 1 ? top.reduce((a, b) => ((b.stack ?? 0) > (a.stack ?? 0) ? b : a)) : null;
  // One plain reason each, and never the same sentence twice.
  return top.map((shoe, i) => {
    const badge = i === 0 ? "Top pick" : shoe === cheapest ? "Best value" : shoe === lightest ? "Lightest" : "Also great";
    let reason = reasonFor(shoe, answers);
    if (badge === "Best value" && cheapest && top[0].price > shoe.price) {
      reason = `$${top[0].price - shoe.price} less than the top pick, same kind of ride.`;
    } else if (badge === "Lightest" && shoe.weight) {
      reason = `The lightest of your ${top.length === 3 ? "three" : "two"} at ${shoe.weight} oz.`;
    } else if (i > 0 && shoe === tallest && shoe.stack) {
      reason = `The most cushion here, a ${shoe.stack} mm heel stack.`;
    } else if (i > 0 && shoe.drop !== null && top[0].drop !== null && shoe.drop !== top[0].drop) {
      reason = `${[8, 11, 18].includes(shoe.drop) ? "An" : "A"} ${shoe.drop} mm drop, ${shoe.drop < top[0].drop ? "lower" : "higher"} than the top pick if your calves prefer it.`;
    }
    if (shoe.id === "brooks-launch-gts-10") {
      const use = answers.run === "long_run" ? "long runs if you like a firm ride" : answers.run === "race_day" ? "short road races" : RUN_PHRASE[answers.run];
      reason = `Light GuideRails support for ${use}. Look for GTS. Older model with limited sizes.`;
    }
    if (shoe.id === "altra-escalante-4" && ["race_day", "speed_work"].includes(answers.run)) {
      reason = "Roomy toes for strides or a 5K to 10K if you’re used to zero drop.";
    }
    if (answers.feet === "wide" && shoe.wideOption) {
      reason = shoe.id === "nike-winflo-12" && answers.run === "long_run"
        ? "Choose the Wide version. Cushioned for steady long runs, with more weight than a speed shoe."
        : shoe.id === "hoka-rincon-4" && answers.run === "long_run"
        ? "Choose Wide for extra room. Best for steady miles if you like a firmer ride. Older model with limited sizes."
        : `Choose the Wide version for extra room. ${reason}`;
    }
    // Asked for support, every pick says how much it has, not only the first.
    if (answers.feet === "support" && !/support/i.test(reason)) {
      reason = `${shoe.support === "mild" ? "Light support" : "Real support"}. ${reason}`;
    }
    // A replaced version can still be the right shoe, but stock runs down.
    if (shoe.superseded && !/older model/i.test(reason)) reason = `${reason} A newer version is out, so sizes may be limited.`;
    return { shoe, reason, badge };
  });
}

/*
 * A budget is a limit, not a preference: no step below drops it. The feel
 * gives way first, because a shoe that fits the run, the feet and the price
 * is worth seeing. When the budget itself is in the way, the result names the
 * next budget choice that works and the runner decides. (Until December 2026
 * the budget was the first thing dropped: 32 of the 135 answer sets with a
 * budget came back with shoes over it, 22 of them at $130.)
 */
export function runFinder(shoes: ShoeCard[], answers: FinderAnswers): FinderResult {
  const full = finderFilters(answers);
  const budget = full.max;
  const exact = (max: number): GridFilters => ({ ...full, max });
  const anyFeel = (max: number): GridFilters => ({ ...full, cushion: "", max });

  // The next budget choice at which one of these filter sets finds a shoe.
  const nextBudget = (...sets: Array<(max: number) => GridFilters>): FinderResult["raise"] => {
    if (!budget) return null;
    for (const next of [...FINDER_BUDGETS.filter((choice) => choice > budget), 0]) {
      for (const set of sets) {
        const found = applyFilters(shoes, set(next));
        if (!found.length) continue;
        const priced = found.map((shoe) => shoe.price).filter((price) => price > 0);
        return { budget: next, from: priced.length ? Math.min(...priced) : 0 };
      }
    }
    return null;
  };
  const result = (filters: GridFilters, loosened: string | null, raise: FinderResult["raise"]): FinderResult | null => {
    const pool = applyFilters(shoes, filters);
    if (!pool.length) return null;
    return { picks: topPicks(pool, answers), total: pool.length, loosened, gridHref: `/shoes${toQuery(filters)}`, raise };
  };
  const none = (raise: FinderResult["raise"]): FinderResult => ({ picks: [], total: 0, loosened: null, gridHref: "/shoes", raise });

  // 1. Every answer, in budget.
  const all = result(exact(budget), null, null);
  if (all) return all;

  // 2. The feel gives way; the budget does not.
  if (full.cushion) {
    const everyAnswer = nextBudget(exact);
    const feelVaries = result(
      anyFeel(budget),
      everyAnswer ? `Nothing with that feel fits at $${budget} or less, so the feel varies here.` : "Nothing fit every answer, so we let the feel vary.",
      everyAnswer
    );
    if (feelVaries) return feelVaries;
  }

  // Keep the requested fit even if the catalog changes and no shoe qualifies.
  return none(nextBudget(exact, anyFeel));
}
