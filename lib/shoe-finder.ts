import { rankPopularity, versionFamily, type ShoeCard } from "./shoe-card";
import { applyFilters, EMPTY_FILTERS, toQuery, type GridFilters, type Room } from "./shoe-filters";
import { hasRoomyToes, isFast, isLight, isStability } from "./shoe-search";

/**
 * The Shoe Finder's three taps (and an optional budget) turned into a pool of
 * shoes, the same pool the grid shows for "see all matches", and up to three
 * picks from it with a reason each. Every reason is worked out from the
 * numbers on the cards, so none can say more than the data does.
 * scripts/check-shoe-finder.cjs checks the rules over all 240 answer sets.
 */

export type FinderAnswers = {
  run: string; // a usage id, e.g. "long_run"
  feel: "" | "soft" | "balanced" | "fast";
  /** wide: sold in wide sizes. toes: a roomy toe box. */
  feet: "" | "none" | "support" | "wide" | "toes";
  budget: number; // 0 = any
};

export type FinderPick = { shoe: ShoeCard; reason: string; badge: string };

/** The Finder's budget choices, low to high. "Any price" is 0. */
export const FINDER_BUDGETS = [130, 160, 200];

export type FinderResult = {
  picks: FinderPick[];
  total: number;
  /** What gave way to find these, or why the choice is thin, in plain words. */
  loosened: string | null;
  /** /shoes link with the same filters applied. */
  gridHref: string;
  /**
   * Set when a bigger budget would do better than this result: the next
   * budget choice that does (0 = any price), the cheapest shoe it brings in
   * (0 = price unknown) and what those shoes are. The Finder offers it as a
   * button; it never goes over budget itself.
   */
  raise: { budget: number; from: number; what: string } | null;
};

const FEEL_CUSHION: Record<string, string> = { soft: "maximum", balanced: "moderate" };

const RUN_PHRASE: Record<string, string> = {
  daily_trainer: "everyday miles",
  long_run: "long runs",
  speed_work: "fast workouts",
  race_day: "race day",
  recovery_runs: "easy days"
};

export const EMPTY_ANSWERS: FinderAnswers = { run: "", feel: "", feet: "", budget: 0 };

/** Reads answers from an address. Anything we don't know is left unanswered. */
export function answersFromParams(params: Record<string, string | undefined>): FinderAnswers {
  const known = <T extends string>(value: string | undefined, options: readonly T[]) => options.find((option) => option === value) ?? "";
  const budget = Number(params.budget);
  return {
    run: known(params.run, Object.keys(RUN_PHRASE)),
    feel: known(params.feel, ["soft", "balanced", "fast"] as const),
    feet: known(params.feet, ["none", "support", "wide", "toes"] as const),
    budget: FINDER_BUDGETS.includes(budget) ? budget : 0
  };
}

export function answersToQuery(answers: FinderAnswers) {
  const params = new URLSearchParams();
  if (answers.run) params.set("run", answers.run);
  if (answers.feel) params.set("feel", answers.feel);
  if (answers.feet) params.set("feet", answers.feet);
  if (answers.budget) params.set("budget", String(answers.budget));
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function finderFilters(answers: FinderAnswers): GridFilters {
  return {
    ...EMPTY_FILTERS,
    use: answers.run,
    cushion: FEEL_CUSHION[answers.feel] ?? "",
    fast: answers.feel === "fast",
    support: answers.feet === "support" ? "support" : "",
    wide: answers.feet === "wide" ? "sizes" : answers.feet === "toes" ? "toes" : "",
    max: answers.budget
  };
}

/** "Ghost 18" and "Ghost 17" are one family; only one of them is picked. */
const family = (shoe: ShoeCard) => `${shoe.brand}|${versionFamily(shoe.name)}`;

// Runs where a shoe made for something else is a stand-in at best.
const SPECIALIST_RUNS = new Set(["race_day", "speed_work"]);

const OLD_AFTER_YEARS = 2;
/** Out for two years, and in none of the sales rankings or searches we measure. */
const isFading = (shoe: ShoeCard) =>
  !shoe.popularity && Boolean(shoe.released) && new Date(shoe.released!).getFullYear() + OLD_AFTER_YEARS <= new Date().getFullYear();

/** A newer version is out, or it is an old shoe hardly anybody buys now. */
export const isOldPick = (shoe: ShoeCard) => shoe.superseded || isFading(shoe);

/**
 * Which group a shoe falls in for these answers; lower goes first. Inside a
 * group the order is popularity (POPULARITY.md). Each step is one the page
 * states: for race day or speed work, shoes made first for that run; asked
 * for support, true stability shoes before ones only steadier than most;
 * otherwise stability shoes last; old shoes hardly anybody buys, last of all.
 */
function answerTier(shoe: ShoeCard, answers: FinderAnswers) {
  let tier = 0;
  if (isFading(shoe)) tier += 8;
  if (SPECIALIST_RUNS.has(answers.run) && shoe.uses[0] !== answers.run) tier += 4;
  if ((answers.feet === "support") !== isStability(shoe)) tier += 2;
  return tier;
}

const byPopularity = (a: ShoeCard, b: ShoeCard) =>
  rankPopularity(b) - rankPopularity(a) || (b.released ?? "").localeCompare(a.released ?? "") || a.id.localeCompare(b.id);

const FEEL_ORDER = ["minimal", "moderate", "maximum"];
/** Cushion steps between a shoe and the feel asked for, when the feel gave way. */
const feelGap = (shoe: ShoeCard, answers: FinderAnswers) => {
  const want = FEEL_CUSHION[answers.feel];
  return want ? Math.abs(FEEL_ORDER.indexOf(want) - FEEL_ORDER.indexOf(shoe.cushion)) : 0;
};

/** The top three of a pool, best first, one per model line. */
function choose(pool: ShoeCard[], answers: FinderAnswers): ShoeCard[] {
  const order = (a: ShoeCard, b: ShoeCard) =>
    feelGap(a, answers) - feelGap(b, answers) || answerTier(a, answers) - answerTier(b, answers) || byPopularity(a, b);

  // One version per line: the current one when it fits, or the best older one.
  const lines = new Map<string, ShoeCard>();
  for (const shoe of [...pool].sort(order)) {
    const held = lines.get(family(shoe));
    if (!held || (held.superseded && !shoe.superseded && feelGap(shoe, answers) <= feelGap(held, answers))) lines.set(family(shoe), shoe);
  }
  const ranked = [...lines.values()].sort(order);
  if (!ranked.length) return [];

  // An old shoe doesn't lead while a current one fits just as many answers.
  const nearest = feelGap(ranked[0], answers);
  const top = ranked.find((shoe) => !isOldPick(shoe) && feelGap(shoe, answers) === nearest) ?? ranked[0];
  const picks = [top];
  while (picks.length < 3) {
    // Two shoes you can buy beat three with one you probably can't.
    const rest = ranked.filter((shoe) => !picks.includes(shoe) && (isFading(top) || !isFading(shoe)));
    if (!rest.length) break;
    // Another brand's shoe takes the place when it fits as well, isn't the
    // older one and is at least half as popular: three brands are three
    // different fits to try.
    const next = rest[0];
    const asGood = (shoe: ShoeCard) =>
      feelGap(shoe, answers) === feelGap(next, answers) &&
      answerTier(shoe, answers) === answerTier(next, answers) &&
      (!shoe.superseded || next.superseded) &&
      rankPopularity(shoe) * 2 >= rankPopularity(next);
    picks.push(rest.find((shoe) => asGood(shoe) && !picks.some((pick) => pick.brand === shoe.brand)) ?? next);
  }
  return picks;
}

/** Both heights counted the same way, and neither far from a lab's figure. */
const sameHeightBasis = (a: ShoeCard, b: ShoeCard) => a.heightBasis === b.heightBasis && a.heightBasis !== "disputed";

/** Same cushion class and support, heels within 4 mm of each other and drops within 2 mm. */
export const sameRide = (a: ShoeCard, b: ShoeCard) =>
  a.cushion === b.cushion && a.support === b.support &&
  a.stack !== null && b.stack !== null && sameHeightBasis(a, b) && Math.abs(a.stack - b.stack) <= 4 &&
  a.drop !== null && b.drop !== null && Math.abs(a.drop - b.drop) <= 2;

const CUSHION_PHRASE: Record<string, string> = { maximum: "Max cushion", moderate: "Balanced cushion", minimal: "Firm, low cushion" };
const SUPPORT_PHRASE: Record<string, string> = {
  mild: "Light support.",
  moderate: "A stability shoe.",
  motion_control: "A stability shoe with the most support."
};

const and = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0]);

/** "Comes in wide: men’s 2E and 4E, women’s D and 2E." Says nothing when we haven't checked. */
export function wideLine(shoe: ShoeCard): string | null {
  if (!shoe.wide) return null;
  const { men, women } = shoe.wide;
  const named = (sizes: string[]) => and(sizes.map((size) => (/^\d?[A-Z]$/.test(size) ? size : size.toLowerCase())));
  if (men.length && women.length) return `Comes in wide: men\u2019s ${named(men)}, women\u2019s ${named(women)}.`;
  return men.length ? `Men\u2019s sizes come in ${named(men)}.` : `Women\u2019s sizes come in ${named(women)}.`;
}

const oz = (value: number) => Math.round(value * 10) / 10;

/** What the runner asked for, and how this shoe has it. Goes first in every reason. */
function fitLine(shoe: ShoeCard, answers: FinderAnswers): string | null {
  const toes = hasRoomyToes(shoe) ? `We rate its toe box ${shoe.toeBox === "extra_wide" ? "extra wide" : "wide"}.` : null;
  // Support is named whenever it was asked for, and stability always is.
  const support = answers.feet === "support" || isStability(shoe) ? SUPPORT_PHRASE[shoe.support] ?? null : null;
  const room = answers.feet === "wide" ? wideLine(shoe) ?? toes : answers.feet === "toes" ? toes ?? wideLine(shoe) : null;
  return [room, support].filter(Boolean).join(" ") || null;
}

/** Asked for fast: what makes this one fast. */
function fastLine(shoe: ShoeCard, answers: FinderAnswers): string | null {
  if (answers.feel !== "fast" || !isFast(shoe)) return null;
  if (isLight(shoe)) return `Light at ${shoe.weight} oz in men\u2019s.`;
  // A workout or race shoe already says so in the line before.
  if (SPECIALIST_RUNS.has(answers.run) || SPECIALIST_RUNS.has(shoe.uses[0])) return null;
  return `Covers ${RUN_PHRASE[shoe.uses.find((use) => SPECIALIST_RUNS.has(use))!]} too.`;
}

function reasons(top: ShoeCard[], answers: FinderAnswers): FinderPick[] {
  const [first] = top;
  // The one shoe that beats every other pick; a tie has no winner.
  const only = (beats: (a: ShoeCard, b: ShoeCard) => boolean) => top.find((shoe) => top.every((other) => other === shoe || beats(shoe, other)));
  const cheapest = only((a, b) => Boolean(a.price && b.price && a.price < b.price));
  const lightest = only((a, b) => Boolean(a.weight && b.weight && a.weight < b.weight));
  const tallest = only((a, b) => Boolean(a.stack && b.stack && sameHeightBasis(a, b) && a.stack > b.stack));
  const run = RUN_PHRASE[answers.run] ?? "running";
  const group = top.length === 3 ? "three" : "two";

  return top.map((shoe) => {
    const lighter = shoe === lightest && oz(first.weight! - shoe.weight!) >= 0.3;
    const badge = shoe === first ? "Top pick" : shoe === cheapest ? "Lowest price" : lighter ? "Lightest" : "Also fits";
    const said: string[] = [];
    const fit = fitLine(shoe, answers);
    if (fit) said.push(fit);
    if (shoe.womenOnly) said.push("Made in women\u2019s sizes only.");

    const main = RUN_PHRASE[shoe.uses[0]];
    const madeFor = shoe.uses[0] === answers.run ? `made for ${run}` : `mainly for ${main}, and it covers ${run} too`;
    const quick = badge === "Lightest" ? null : fastLine(shoe, answers);
    if (shoe === first) {
      said.push(`${CUSHION_PHRASE[shoe.cushion]}, ${madeFor}.`);
      if (quick) said.push(quick);
    } else {
      const dropGap = shoe.drop !== null && first.drop !== null ? shoe.drop - first.drop : 0;
      if (badge === "Lowest price") {
        said.push(`$${first.price - shoe.price} less than the top pick${sameRide(shoe, first) ? ", same kind of ride" : ""}.`);
      } else if (badge === "Lightest") {
        said.push(`The lightest of these ${group}: ${shoe.weight} oz in men\u2019s.`);
      } else if (shoe === tallest && shoe.stack! >= 30 && shoe.stack! - first.stack! >= 3) {
        said.push(`The tallest heel of these ${group}: ${shoe.stack} mm.`);
      } else if (dropGap && shoe.drop) {
        said.push(`${shoe.drop} mm drop, ${oz(Math.abs(dropGap))} mm ${dropGap > 0 ? "more" : "less"} than the top pick.`);
      } else if (shoe.drop) {
        said.push(`Same drop as the top pick, ${shoe.drop} mm${shoe.stack ? `, on a ${shoe.stack} mm heel` : ""}.`);
      }
      if (quick) said.push(quick);
      // A stand-in for a race or a workout says so.
      if (SPECIALIST_RUNS.has(answers.run) && shoe.uses[0] !== answers.run) said.push(`Mainly for ${main}.`);
      if (Math.abs(dropGap) >= 4 && shoe.drop)
        said.push(`${/drop/.test(said.join(" ")) ? "If" : `${shoe.drop} mm drop: if`} that\u2019s a change for you, switch gradually.`);
    }
    if (shoe.drop === 0) said.push("Zero drop: if that\u2019s a change for you, switch gradually.");
    // An older shoe can still be the right one, but stock runs down.
    if (shoe.superseded) said.push("A newer version is out, so sizes may be limited.");
    else if (isFading(shoe)) said.push(`Out since ${shoe.released!.slice(0, 4)}, so sizes may be limited.`);
    return { shoe, reason: said.join(" "), badge };
  });
}

const ROOM_NAME: Record<string, string> = { sizes: "Ones we\u2019ve checked in wide sizes", toes: "Ones with a toe box we rate wide" };
const FEEL_NAME: Record<string, string> = { soft: "with max cushion", balanced: "with balanced cushion", fast: "light or built for speed" };

/** Runs that may have no support shoe: what to look at instead. */
const SUPPORT_STAND_IN: Record<string, { use: string; none: string; instead: string } | undefined> = {
  race_day: { use: "speed_work", none: "No racing shoe we list has support", instead: "support shoes that also suit faster runs" },
  long_run: { use: "daily_trainer", none: "No support shoe we list for long runs fits those answers", instead: "everyday support shoes" }
};

/*
 * A budget is a limit, not a preference: no step below drops it. The feel
 * gives way first, because a shoe that fits the run, the feet and the price
 * is worth seeing. Wide sizes and a wide toe box stand in for each other
 * last. Each step says what gave way, and when the budget is what stands in
 * the way, the result names the next one that works and the runner decides.
 */
export function runFinder(shoes: ShoeCard[], answers: FinderAnswers): FinderResult {
  const full = finderFilters(answers);
  const budget = full.max;
  const anyFeel: GridFilters = { ...full, cushion: "", fast: false };
  const feelAsked = Boolean(full.cushion || full.fast);
  const cap = budget ? ` at $${budget} or less` : "";

  const steps: [GridFilters, string | null][] = [[full, null]];
  if (feelAsked) steps.push([anyFeel, `Nothing ${FEEL_NAME[answers.feel]} fits your other answers${cap}, so the feel varies here.`]);
  if (full.wide) {
    const other: Room = full.wide === "sizes" ? "toes" : "sizes";
    const swap =
      other === "toes"
        ? `None of the shoes we\u2019ve checked for wide sizes fits those answers${cap}, so these have a toe box we rate wide.`
        : `Nothing with a toe box we rate wide fits those answers${cap}, so these come in wide sizes instead.`;
    steps.push([{ ...full, wide: other }, swap]);
    if (feelAsked) steps.push([{ ...anyFeel, wide: other }, `${swap} The feel varies too.`]);
  }

  // Support is rare in racing shoes and in cheap long-run shoes. Say so, and show the nearest kind of support shoe.
  const nearest = full.support ? SUPPORT_STAND_IN[full.use] : undefined;
  if (nearest) {
    const instead = `${nearest.none}${cap}, so we looked for ${nearest.instead}.`;
    steps.push([{ ...full, use: nearest.use }, instead]);
    if (feelAsked) steps.push([{ ...anyFeel, use: nearest.use }, `${instead} The feel varies too.`]);
  }

  // The next budget choice at which this filter set finds a shoe.
  const nextBudget = (set: GridFilters, what: string, wanted: (shoe: ShoeCard) => boolean = () => true): FinderResult["raise"] => {
    if (!budget) return null;
    for (const max of [...FINDER_BUDGETS.filter((choice) => choice > budget), 0]) {
      const found = applyFilters(shoes, { ...set, max }).filter(wanted);
      if (!found.length) continue;
      const prices = found.map((shoe) => shoe.price).filter((price) => price > 0);
      return { budget: max, from: prices.length ? Math.min(...prices) : 0, what };
    }
    return null;
  };
  const everyAnswer = () => nextBudget(full, "Shoes that fit every answer");

  for (const [filters, loosened] of steps) {
    const pool = applyFilters(shoes, filters);
    if (!pool.length) continue;
    const asked = { ...answers, run: filters.use };
    const top = choose(pool, asked);
    const result = { picks: reasons(top, asked), total: pool.length, loosened, gridHref: `/shoes${toQuery(filters)}`, raise: null };
    if (loosened) return { ...result, raise: everyAnswer() ?? (filters.wide !== full.wide ? nextBudget(anyFeel, ROOM_NAME[full.wide]) : null) };
    // Only old shoes at this price: say so, and offer the budget that opens up a current one.
    const raise = top.every(isOldPick) ? nextBudget(full, "Current ones", (shoe) => !isOldPick(shoe)) : null;
    return raise ? { ...result, loosened: `Only older shoes fit those answers${cap}.`, raise } : result;
  }
  // The fit asked for is kept even if the catalog changes and no shoe qualifies.
  return { picks: [], total: 0, loosened: null, gridHref: "/shoes", raise: everyAnswer() ?? nextBudget(anyFeel, "The closest") };
}
