/*
 * Zone 2 as a heart rate and a pace, for /tools/zone-2-calculator, under the
 * two definitions runners meet:
 *
 * watch   60 to 70% of max heart rate. Garmin and Polar watches, and the
 *         Cleveland Clinic. Five even steps from 50 to 100%.
 * norway  72 to 82%. The Norwegian Olympic sports centre's scale
 *         (Olympiatoppen, version 2, 2024, olt-skala.nif.no), used in
 *         research. It also gives 55 to 72% of VO2max.
 *
 * Fourteen experts agreed in 2025 that zone 2 sits just below the first
 * breathing or lactate threshold (Sitko, doi 10.1123/ijspp.2024-0303). Fifty
 * cyclists reached that threshold at 81% of max (Meixner 2025, PMC11986187),
 * the top of the second range.
 *
 * Paces come from the running equations of Daniels and Gilbert (Oxygen Power,
 * 1979): what a speed costs, and what share of your best you can hold for a
 * given time.
 */
import { KM_PER_MILE } from "./pace-band";

export type Scale = "watch" | "norway";

export const HEART: Record<Scale, [number, number]> = { watch: [0.6, 0.7], norway: [0.72, 0.82] };

/**
 * Share of VO2max. For the watch range, from 162 adults who used 40% at 63% of
 * max heart rate and 60% at 76% (Swain 1994, PMID 8133731). The same line puts
 * 72 to 82% at 54 to 69%, next to the 55 to 72% Norway publishes.
 */
const shareAtHeart = (heart: number) => 0.4 + ((heart - 0.63) * 0.2) / 0.13;
const EFFORT: Record<Scale, [number, number]> = {
  watch: [shareAtHeart(0.6), shareAtHeart(0.7)],
  norway: [0.55, 0.72]
};

/** The equations are for running, so no pace slower than a 15:00 mile. */
const SLOWEST = 900;
/** From about 13:30 a mile, 4.4 mph, a brisk walk does the job. */
export const BRISK_WALK = 810;

/** Oxygen cost of running at a speed in meters a minute, in ml/kg/min. */
const cost = (speed: number) => -4.6 + 0.182258 * speed + 0.000104 * speed * speed;
const speedFor = (oxygen: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (oxygen + 4.6))) / (2 * 0.000104);
/** Share of VO2max a runner can hold for this many minutes. */
const shareHeld = (minutes: number) =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes);

/** VO2max in ml/kg/min that a race result points to. */
export function raceFitness(miles: number, seconds: number) {
  const minutes = seconds / 60;
  return cost((miles * KM_PER_MILE * 1000) / minutes) / shareHeld(minutes);
}

/** Seconds a mile at a share of VO2max. */
const paceAt = (fitness: number, share: number) => (KM_PER_MILE * 1000 * 60) / speedFor(fitness * share);

/** Seconds a mile: the fast limit, the slow end, and the middle of the effort range to start from. */
export type Zone2Pace = { fast: number; slow: number; start: number };

/** Zone 2 pace from a race. Null when even the fast end is a brisk walk. */
export function zone2Pace(miles: number, seconds: number, scale: Scale): Zone2Pace | null {
  const fitness = raceFitness(miles, seconds);
  const [low, high] = EFFORT[scale];
  const fast = paceAt(fitness, high);
  if (!(fast < BRISK_WALK)) return null;
  const cap = (pace: number) => Math.min(SLOWEST, pace);
  return { fast, slow: cap(paceAt(fitness, low)), start: cap(paceAt(fitness, (low + high) / 2)) };
}

/** Tanaka 2001 (PMID 11153730), from 351 studies. */
export const maxHeartRate = (age: number) => 208 - 0.7 * age;

export const heartRange = (max: number, scale: Scale): [number, number] => [
  Math.round(max * HEART[scale][0]),
  Math.round(max * HEART[scale][1])
];

export const mph = (secondsPerMile: number) => (3600 / secondsPerMile).toFixed(1);
