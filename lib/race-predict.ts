/*
 * Race time predictions with a range, for /tools/race-time-predictor.
 *
 * The marathon model and the race data come from Vickers and Vertosick, "An
 * empirical study of race times in recreational endurance runners", BMC Sports
 * Science, Medicine and Rehabilitation 2016, 8:26,
 * doi.org/10.1186/s13102-016-0052-y. Article CC BY 4.0 (credit required, shown
 * on the page), data CC0. December 2026: this code gives the authors' own
 * model output for all 310 runners in their file, to the second.
 *
 * Weekly miles count for the marathon only. The authors tested them for that
 * race alone. Their two-race model is left out: on the 493 marathoners with
 * two shorter races, its middle half was 13.8 minutes wide against 14.5.
 */
import { clockTime, raceMiles, readPace } from "./pace-band";

export const STUDY_RACES = [
  { id: "5k", label: "5K", name: "5K", miles: raceMiles["5k"] },
  { id: "10k", label: "10K", name: "10K", miles: raceMiles["10k"] },
  { id: "10-mile", label: "10 miles", name: "10-mile race", miles: 10 },
  { id: "half-marathon", label: "Half marathon", name: "half marathon", miles: raceMiles["half-marathon"] },
  { id: "marathon", label: "Marathon", name: "marathon", miles: raceMiles.marathon }
] as const;

export type RaceId = (typeof STUDY_RACES)[number]["id"];

/** The middle runner in the study trained 30 miles a week. */
export const DEFAULT_WEEKLY_MILES = 30;
/** The paces the study kept, in seconds a mile. */
export const PACE_LIMITS = { fast: 240, slow: 1200 };

/** Riegel's exponent as the study used it. */
const RIEGEL = 1.07;
/** The exponent most online calculators use, for the comparison line. */
const USUAL = 1.06;
const MARATHON_METERS = 42195;
export const studyRace = (id: RaceId) => STUDY_RACES.find((race) => race.id === id)!;
const milesOf = (id: RaceId) => studyRace(id).miles;
export const isStudyRace = (id: string | null): id is RaceId => STUDY_RACES.some((race) => race.id === id);

/** Whether a time over a race is between two paces, in seconds a mile. */
export const paceIn = (race: RaceId, seconds: number, fast: number, slow: number) => {
  const pace = seconds / milesOf(race);
  return pace >= fast && pace <= slow;
};

/** A typed race time in seconds, or the times to ask about: "4.5" is 4:30 to some people and 4:50 to others. */
export function readRaceTime(race: RaceId, text: string): { seconds: number | null; ask: string[] } {
  const { result, ask } = readPace(milesOf(race), text, "finish");
  const good = (seconds: number) => paceIn(race, seconds, PACE_LIMITS.fast, PACE_LIMITS.slow);
  if (result) return { seconds: good(result.totalSec) ? result.totalSec : null, ask: [] };
  return { seconds: null, ask: ask.filter((time) => good(readPace(milesOf(race), time, "finish").result?.totalSec ?? 0)) };
}

/**
 * How far runners landed from the formula: actual time divided by predicted
 * time for the 10th, 25th, 50th, 75th and 90th runner in 100. Slower runners
 * varied more, so each value runs in a straight line from `fast` to `slow`
 * (quantile regression) between the paces, in minutes a mile, that 5% of the
 * runners beat and 5% missed. One range for everyone would be too narrow for
 * slower runners: only 36% of the slowest third fell inside "half of runners"
 * from half to marathon. HELD_OUT has what these lines do. Courses rated very
 * hard or very fast are left out, as in the paper.
 */
type Spread = { n: number; pace: [number, number]; fast: number[]; slow: number[] };
export const SPREAD: Record<string, Spread> = {
  "5k>10k": { n: 453, pace: [5.4, 11.3], fast: [0.985, 0.999, 1.013, 1.045, 1.083], slow: [0.853, 0.923, 0.991, 1.039, 1.109] },
  "5k>10-mile": { n: 127, pace: [5.4, 10.0], fast: [0.967, 0.988, 1.012, 1.061, 1.122], slow: [0.902, 0.952, 0.986, 1.077, 1.138] },
  "5k>half-marathon": { n: 736, pace: [5.5, 10.6], fast: [0.974, 0.993, 1.007, 1.048, 1.085], slow: [0.88, 0.948, 1.017, 1.058, 1.127] },
  "5k>marathon": { n: 381, pace: [5.4, 9.0], fast: [0.934, 0.963, 0.991, 1.023, 1.055], slow: [0.939, 0.979, 1.043, 1.111, 1.222] },
  "10k>5k": { n: 453, pace: [5.7, 11.5], fast: [0.97, 0.988, 1.004, 1.018, 1.036], slow: [0.854, 0.908, 0.974, 1.043, 1.117] },
  "10k>10-mile": { n: 82, pace: [5.8, 11.8], fast: [0.967, 0.983, 1.011, 1.039, 1.048], slow: [0.883, 0.943, 0.962, 0.984, 1.056] },
  "10k>half-marathon": { n: 481, pace: [5.8, 11.1], fast: [0.977, 0.985, 1.008, 1.037, 1.089], slow: [0.898, 0.962, 0.998, 1.041, 1.087] },
  "10k>marathon": { n: 259, pace: [5.5, 9.8], fast: [0.955, 0.971, 0.989, 1.017, 1.051], slow: [0.855, 0.937, 1.014, 1.077, 1.154] },
  "10-mile>5k": { n: 127, pace: [5.9, 11.4], fast: [0.925, 0.987, 1.02, 1.031, 1.079], slow: [0.86, 0.881, 0.93, 1.019, 1.05] },
  "10-mile>10k": { n: 82, pace: [6.1, 11.1], fast: [0.961, 0.981, 1.006, 1.027, 1.071], slow: [0.902, 0.963, 1.016, 1.047, 1.06] },
  "10-mile>half-marathon": { n: 147, pace: [5.9, 11.5], fast: [0.97, 0.99, 1.011, 1.03, 1.055], slow: [0.921, 0.943, 0.984, 1.016, 1.047] },
  "10-mile>marathon": { n: 83, pace: [5.5, 10.4], fast: [0.943, 0.961, 0.985, 1.001, 1.016], slow: [0.932, 0.968, 1.039, 1.086, 1.174] },
  "half-marathon>5k": { n: 736, pace: [6.0, 11.6], fast: [0.966, 0.995, 1.009, 1.029, 1.048], slow: [0.847, 0.89, 0.951, 1.001, 1.084] },
  "half-marathon>10k": { n: 481, pace: [6.1, 11.4], fast: [0.98, 0.993, 1.015, 1.028, 1.055], slow: [0.847, 0.914, 0.969, 1.019, 1.061] },
  "half-marathon>10-mile": { n: 147, pace: [5.9, 11.6], fast: [0.955, 0.989, 0.997, 1.025, 1.042], slow: [0.938, 0.965, 1.001, 1.039, 1.074] },
  "half-marathon>marathon": { n: 633, pace: [5.8, 10.3], fast: [0.955, 0.975, 0.993, 1.015, 1.026], slow: [0.933, 0.962, 1.023, 1.083, 1.158] },
  "marathon>5k": { n: 381, pace: [6.2, 11.7], fast: [0.956, 0.98, 1.0, 1.017, 1.032], slow: [0.736, 0.779, 0.864, 0.918, 0.993] },
  "marathon>10k": { n: 259, pace: [6.3, 11.4], fast: [0.96, 0.975, 0.999, 1.021, 1.048], slow: [0.782, 0.842, 0.889, 0.949, 1.002] },
  "marathon>10-mile": { n: 83, pace: [6.1, 11.4], fast: [0.96, 0.98, 0.992, 1.011, 1.031], slow: [0.819, 0.835, 0.906, 0.946, 1.021] },
  "marathon>half-marathon": { n: 633, pace: [6.3, 11.8], fast: [0.949, 0.964, 0.983, 1.003, 1.018], slow: [0.811, 0.857, 0.906, 0.949, 0.995] }
};

/**
 * The half to marathon range, tested on runners it had not seen: hide a tenth
 * of the 633, work out the lines from the rest, count where the hidden ones
 * landed, repeat (ten rounds). `half` and `most` are the runners inside "half
 * of runners" and "8 in 10" as the page prints them, averaged over the rounds.
 */
export const HELD_OUT = [
  { times: "Under 1:30", runners: 165, half: 93, most: 131 },
  { times: "1:30 to 1:45", runners: 229, half: 123.8, most: 196 },
  { times: "1:45 to 2:00", runners: 152, half: 72.4, most: 119.6 },
  { times: "2:00 to 2:15", runners: 54, half: 32.6, most: 41.6 },
  { times: "2:15 and over", runners: 33, half: 16.6, most: 27.4 }
];

const riegel = (seconds: number, from: number, to: number, k = RIEGEL) => seconds * Math.pow(to / from, k);

/** The paper's one-race marathon model, exactly as published. Seconds in and out. */
export function marathonModel(fromMiles: number, seconds: number, weeklyMiles: number) {
  const base = MARATHON_METERS / riegel(seconds, fromMiles, raceMiles.marathon);
  return MARATHON_METERS / (0.16018617 + 0.83076202 * base + (0.06423826 * weeklyMiles) / 10);
}

const spreadAt = (from: RaceId, to: RaceId, seconds: number) => {
  const { n, pace, fast, slow } = SPREAD[`${from}>${to}`];
  const minutes = seconds / 60 / milesOf(from);
  const share = Math.min(1, Math.max(0, (minutes - pace[0]) / (pace[1] - pace[0])));
  const rare: Prediction["rare"] = minutes > pace[1] ? "slow" : minutes < pace[0] ? "fast" : null;
  return { n, rare, at: fast.map((value, i) => value + (slow[i] - value) * share) };
};

export type Prediction = {
  id: RaceId;
  label: string;
  miles: number;
  /** The middle runner at this pace: half finished sooner, half later. */
  seconds: number;
  /** Half of the runners at this pace finished between these. */
  half: [number, number];
  /** Eight in ten did. */
  most: [number, number];
  /** Runners in the study who had raced both distances. */
  runners: number;
  /** Set when 95% of those runners were quicker, or slower, than this. */
  rare: "slow" | "fast" | null;
  /** What the common 1.06 formula says. */
  usual: number;
};

/** One race to another, both among the five the study covers. */
export function predictRace(from: RaceId, seconds: number, to: RaceId, weeklyMiles = DEFAULT_WEEKLY_MILES): Prediction {
  const { label, miles } = studyRace(to);
  const start = milesOf(from);
  if (from === to) return { id: to, label, miles, seconds, half: [seconds, seconds], most: [seconds, seconds], runners: 0, rare: null, usual: seconds };
  const { n, rare, at } = spreadAt(from, to, seconds);
  let formula = riegel(seconds, start, miles);
  let paceLimit = miles > start ? seconds / start : 0;
  if (to === "marathon") {
    // High mileage at a slow pace is outside the data, and there the model
    // would have you run the marathon faster than the half.
    const half = raceMiles["half-marathon"];
    formula = Math.max(marathonModel(start, seconds, weeklyMiles), (riegel(seconds, start, half) / half) * miles);
    if (from !== "half-marathon") paceLimit = predictRace(from, seconds, "half-marathon").seconds / half;
  }
  // The prediction is the middle runner, not the bare formula: 66 in 100
  // runners with a half near 2:00 finished behind the marathon model, and
  // marathoners ran a half up to 9% quicker than the formula. A longer race is
  // never at a faster pace than a shorter one.
  const predicted = Math.max(formula * at[2], paceLimit * miles);
  const range = (low: number, high: number): [number, number] => [
    Math.min(predicted, formula * at[low]),
    Math.max(predicted, formula * at[high])
  ];
  return { id: to, label, miles, seconds: predicted, half: range(1, 3), most: range(0, 4), runners: n, rare, usual: riegel(seconds, start, miles, USUAL) };
}

/**
 * A time at any distance from a time at any other: one number, no range. It
 * equals the predictor at the five study distances and joins them up between.
 * For the pace calculator and the goal pages, so every page says the same.
 */
export function equivalentTime(fromMiles: number, seconds: number, toMiles: number, weeklyMiles = DEFAULT_WEEKLY_MILES) {
  if (Math.abs(fromMiles - toMiles) < 1e-6) return seconds;
  const gap = (miles: number) => Math.abs(Math.log(miles / fromMiles));
  const anchor = STUDY_RACES.reduce((best, race) => (gap(race.miles) < gap(best.miles) ? race : best));
  const start = riegel(seconds, fromMiles, anchor.miles);
  const curve = STUDY_RACES.map(({ id, miles }) => ({ miles, seconds: predictRace(anchor.id, start, id, weeklyMiles).seconds }));
  const first = curve[0];
  const last = curve[curve.length - 1];
  if (toMiles <= first.miles) return riegel(first.seconds, first.miles, toMiles);
  if (toMiles >= last.miles) return riegel(last.seconds, last.miles, toMiles);
  const i = curve.findIndex((point) => point.miles >= toMiles);
  const [a, b] = [curve[i - 1], curve[i]];
  const share = Math.log(toMiles / a.miles) / Math.log(b.miles / a.miles);
  return a.seconds * Math.pow(b.seconds / a.seconds, share);
}

/** "51:10 to 54:50", or "4:14 to 4:39" from an hour up. Rounds outward. */
export function rangeText([low, high]: [number, number]) {
  const step = high >= 3600 ? 60 : 10;
  const a = Math.floor(low / step) * step;
  const b = Math.ceil(high / step) * step;
  const short = (seconds: number) => clockTime(seconds).replace(/:00$/, "");
  return a >= 3600 ? `${short(a)} to ${short(b)}` : `${clockTime(a)} to ${clockTime(b)}`;
}
