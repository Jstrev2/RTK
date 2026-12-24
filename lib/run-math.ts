/*
 * Treadmill, incline and energy formulas (/pace-chart/treadmill).
 *
 * The two energy equations are the American College of Sports Medicine's, from
 * its Guidelines for Exercise Testing and Prescription. The book is not free to
 * read, so they were checked on December 23, 2026 against two sources that quote
 * it: the University of New Mexico's table of VO2 equations
 * (unm.edu/~rrobergs) and Table 1 of Jang et al. 2020, doi 10.3390/jcm9061889.
 *
 * How far to trust them, also read that day:
 * - Hall et al. 2004 (24 adults, flat): close to measured for walking and running.
 * - Agiovlasitis et al. 2010, doi 10.2340/16501977-0570: walking formula best
 *   from 1.9 to 3.7 mph, and it reads low as you go faster.
 * - Foreman et al. 2022 (33 runners), doi 10.1123/ijspp.2021-0021: equal-effort
 *   conversions held up to 4% incline; at 6% and up the hill was harder than that.
 */

export const METERS_PER_MIN = 26.8224;
export const KG_PER_LB = 0.45359237;
const KM_PER_MILE = 1.609344;
const FEET_PER_MILE = 5280;

export type Gait = "walk" | "run";

/** Oxygen used, in ml per kg per minute. Incline is a percent, never downhill. */
export const oxygenUse = (mph: number, incline: number, gait: Gait) => {
  const speed = mph * METERS_PER_MIN;
  const grade = Math.max(0, incline) / 100;
  return gait === "run" ? 3.5 + 0.2 * speed + 0.9 * speed * grade : 3.5 + 0.1 * speed + 1.8 * speed * grade;
};

/** The speed on a flat belt that takes the same oxygen as running at this incline. */
export const flatSpeed = (mph: number, incline: number) => mph * (1 + (4.5 * Math.max(0, incline)) / 100);

/** What most people do at a speed: walk up to 4 mph, run above it. */
export const usualGait = (mph: number): Gait => (mph <= 4 ? "walk" : "run");

/** Faster than this nobody walks but race walkers, so a chosen "Walking" lets go when the speed passes it. */
export const WALK_LIMIT = 5;

/** The other unit's number for a weight, kept inside the limits so 60 lb doesn't turn into a refused 27 kg. */
export const otherWeight = (value: number, to: "lb" | "kg") =>
  to === "kg"
    ? Math.min(Math.floor(LIMITS.lb[1] * KG_PER_LB), Math.max(Math.ceil(LIMITS.lb[0] * KG_PER_LB), Math.round(value * KG_PER_LB)))
    : Math.min(LIMITS.lb[1], Math.max(LIMITS.lb[0], Math.round(value / KG_PER_LB)));

/** Above this incline the equal-effort estimate is a floor. */
export const ROUGH_ABOVE = 4;

export const LIMITS = {
  mph: [1, 15],
  incline: [0, 15],
  minutes: [1, 300],
  lb: [60, 450]
} as const;

export const within = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;

/** A typed number, with a comma or point. NaN when it isn't one. */
export const readNumber = (text: string) => (/^\s*\d+(?:[.,]\d*)?\s*$/.test(text) ? Number(text.replace(",", ".")) : NaN);

/** The page opens on 6.0 mph, flat, for 30 minutes at 155 lb. */
export const TREADMILL_START = { mph: 6, incline: 0, minutes: 30, lb: 155 } as const;

/** Choices from a shared link. Anything missing or out of range falls back to the start. Weight is never in it. */
export function readTreadmillLink(query: string) {
  const params = new URLSearchParams(query);
  const pick = (name: string, limits: readonly [number, number], start: number) => {
    const value = readNumber(params.get(name) ?? "");
    return within(value, limits) ? value : start;
  };
  const mph = pick("mph", LIMITS.mph, TREADMILL_START.mph);
  const mode = params.get("mode");
  return {
    mph,
    incline: pick("incline", LIMITS.incline, TREADMILL_START.incline),
    minutes: pick("min", LIMITS.minutes, TREADMILL_START.minutes),
    gait: mode === "walk" || mode === "run" ? mode : usualGait(mph)
  };
}

export const treadmillLink = ({ mph, incline, minutes, gait }: Omit<TreadmillInput, "lb">) =>
  `?mph=${Number(mph.toFixed(4))}&incline=${incline}&min=${minutes}&mode=${gait}`;

export type TreadmillInput = { mph: number; incline: number; minutes: number; lb: number; gait: Gait };

export function treadmill({ mph, incline, minutes, lb, gait }: TreadmillInput) {
  if (!within(mph, LIMITS.mph) || !within(incline, LIMITS.incline) || !within(minutes, LIMITS.minutes) || !within(lb, LIMITS.lb)) return null;
  const miles = (mph * minutes) / 60;
  const grade = incline / 100;
  // 5 calories for each liter of oxygen, the usual rounding.
  const burn = (vo2: number) => (vo2 / 1000) * lb * KG_PER_LB * minutes * 5;
  const vo2 = oxygenUse(mph, incline, gait);
  return {
    pacePerMile: 3600 / mph,
    pacePerKm: 3600 / mph / KM_PER_MILE,
    flatPacePerMile: 3600 / flatSpeed(mph, incline),
    miles,
    km: miles * KM_PER_MILE,
    // The belt is the slope, so the rise is distance times the sine of its angle.
    climbFeet: miles * FEET_PER_MILE * Math.sin(Math.atan(grade)),
    calories: burn(vo2),
    // Without the calories you'd use standing still.
    active: burn(vo2 - 3.5)
  };
}

/**
 * Treadmills move in tenths, so a goal pace usually falls between two settings.
 * `fast` meets the goal; `slow` is the setting just under it, null when the
 * goal lands on a tenth.
 */
export function beltSpeeds(miles: number, goalSeconds: number) {
  const tenths = (miles / goalSeconds) * 36000;
  const at = (setting: number) => ({ mph: (setting / 10).toFixed(1), seconds: Math.round((miles * 36000) / setting) });
  const near = Math.round(tenths);
  if (Math.abs(at(near).seconds - goalSeconds) < 1) return { fast: at(near), slow: null };
  return { fast: at(Math.ceil(tenths)), slow: at(Math.floor(tenths)) };
}

export const INCLINE_COLUMNS = [0, 1, 2, 3, 4, 5, 6, 8, 10];

/** 5.0 to 10.0 mph in half steps: the flat pace, in seconds a mile, that takes the same effort. */
export const inclineRows = () =>
  Array.from({ length: 11 }, (_, i) => 5 + i / 2).map((mph) => ({
    mph: mph.toFixed(1),
    paces: INCLINE_COLUMNS.map((incline) => 3600 / flatSpeed(mph, incline))
  }));

/** 12% incline, 3 mph, 30 minutes, walking. */
export const TWELVE_THREE_THIRTY = { mph: 3, incline: 12, minutes: 30, gait: "walk" } as const;

export const twelveThreeThirtyRows = () =>
  [120, 140, 160, 180, 200, 220, 240, 260].map((lb) => {
    const session = treadmill({ ...TWELVE_THREE_THIRTY, lb })!;
    return { lb, kg: Math.round(lb * KG_PER_LB), calories: Math.round(session.calories), active: Math.round(session.active) };
  });
