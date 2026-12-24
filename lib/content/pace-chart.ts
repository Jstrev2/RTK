import { KM_PER_MILE, raceMiles } from "@/lib/pace-band";
import { findRaceDef, planTimesFor, finishSlug, NO_FUEL_UNDER, type RaceDef } from "@/lib/fueling";
import { beltSpeeds } from "@/lib/run-math";
import { equivalentTime } from "@/lib/race-predict";

/*
 * Pace charts (/pace-chart, /pace-chart/<race>): finish time to pace and
 * splits, worked out from the race distance. Pure math, no data to load.
 * Semrush, December 2026: "marathon pace chart" 18,100 US searches a month,
 * "half marathon pace chart" 12,100, "5k pace chart" 8,100, "running pace
 * chart" 2,400.
 */

/** `miles` left out means halfway. Use raceMiles: 3.107 for a 5K moves some splits by a second. */
export type Split = { label: string; miles?: number };

export type ChartDef = {
  race: RaceDef;
  /** Title case for headings: "Half marathon". */
  name: string;
  /** Rows: first and last finish time and the step, in minutes. */
  from: number;
  to: number;
  step: number;
  /** Finish times to set in bold: the round goals people aim for. */
  goals: number[];
  splits: Split[];
  /** Guides worth reading next, by slug and link text. */
  guides: { slug: string; text: string }[];
  /** The opening line about the distance, when "A <race> is <n> miles." reads wrong. */
  distance?: string;
};

/* Distances with a chart but no fuel planner. */
const CHART_ONLY_RACES: RaceDef[] = [
  { slug: "15k", label: "15K", short: "15K", miles: raceMiles["15k"], min: 40, max: 120, start: 80 },
  { slug: "10-mile", label: "10-mile race", short: "10 mi", miles: 10, min: 45, max: 160, start: 90 }
];

const race = (slug: string) => {
  const def = findRaceDef(slug) ?? CHART_ONLY_RACES.find((r) => r.slug === slug);
  if (!def) throw new Error(`No race ${slug}`);
  return def;
};

export const CHARTS: ChartDef[] = [
  {
    race: race("5k"),
    name: "5K",
    from: 15,
    to: 50,
    step: 1,
    goals: [20, 25, 30, 35, 40],
    // A 1-mile split would repeat the per-mile column.
    splits: [
      { label: "Halfway" },
      { label: "2 miles", miles: 2 }
    ],
    guides: []
  },
  {
    race: race("10k"),
    name: "10K",
    from: 32,
    to: 90,
    step: 1,
    goals: [40, 45, 50, 55, 60, 70],
    splits: [
      { label: "5K", miles: raceMiles["5k"] },
      { label: "5 miles", miles: 5 }
    ],
    guides: [{ slug: "how-to-pace-a-10k", text: "How to pace a 10K" }]
  },
  {
    // "15k to miles" is most of what this page answers (runhive.com's 15K chart).
    race: race("15k"),
    name: "15K",
    from: 45,
    to: 105,
    step: 1,
    goals: [60, 75, 90],
    splits: [
      { label: "5K", miles: raceMiles["5k"] },
      { label: "5 miles", miles: 5 },
      { label: "10K", miles: raceMiles["10k"] }
    ],
    guides: []
  },
  {
    race: race("10-mile"),
    name: "10-mile",
    from: 55,
    to: 150,
    step: 5,
    goals: [70, 80, 90, 100, 120],
    splits: [
      { label: "5K", miles: raceMiles["5k"] },
      { label: "5 miles", miles: 5 },
      { label: "10K", miles: raceMiles["10k"] }
    ],
    guides: [],
    distance: "Ten miles is 16.1 km."
  },
  {
    race: race("half-marathon"),
    name: "Half marathon",
    from: 70,
    to: 210,
    step: 5,
    goals: [90, 105, 120, 135, 150],
    splits: [
      { label: "5K", miles: raceMiles["5k"] },
      { label: "10K", miles: raceMiles["10k"] },
      { label: "10 miles", miles: 10 }
    ],
    guides: [
      { slug: "pace-for-a-2-hour-half-marathon", text: "What a 2-hour half marathon takes" },
      { slug: "how-many-gels-for-a-half-marathon", text: "How many gels for a half marathon" }
    ]
  },
  {
    race: race("marathon"),
    name: "Marathon",
    from: 150,
    to: 390,
    step: 5,
    goals: [180, 210, 240, 270, 300],
    splits: [
      { label: "10K", miles: raceMiles["10k"] },
      { label: "Halfway" },
      { label: "20 miles", miles: 20 }
    ],
    guides: [
      { slug: "marathon-pace-for-a-3-30-finish", text: "Marathon pace for a 3:30 finish" },
      { slug: "how-many-gels-for-a-marathon", text: "How many gels for a marathon" }
    ]
  },
  {
    // "50k to miles": 18,100 US searches a month, keyword difficulty 24.
    race: race("50k"),
    name: "50K",
    from: 180,
    to: 540,
    step: 10,
    goals: [240, 300, 360, 420, 480],
    splits: [
      { label: "10 miles", miles: 10 },
      { label: "Halfway" },
      { label: "Marathon", miles: raceMiles.marathon }
    ],
    guides: [{ slug: "how-many-gels-for-a-marathon", text: "How many gels for a marathon" }]
  }
];

/** Seconds into the race at a checkpoint, on even pace. */
const splitSeconds = (chart: ChartDef, split: Split, finish: number) =>
  split.miles ? (finish * split.miles) / chart.race.miles : finish / 2;

/** The four races the all-paces, treadmill and same-effort tables show. */
export const CORE_CHARTS = CHARTS.filter((chart) => ["5k", "10k", "half-marathon", "marathon"].includes(chart.race.slug));

/** Races with a /fuel/plan page for each finish time. */
const hasFuelPlans = (chart: ChartDef) => chart.race.slug !== "5k" && Boolean(findRaceDef(chart.race.slug));

export const findChart = (slug: string) => CHARTS.find((chart) => chart.race.slug === slug);

/** Whole seconds as m:ss, or h:mm:ss from an hour up. */
export const clockSeconds = (raw: number) => {
  const total = Math.round(raw);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s.toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/** A finish time in whole minutes: "25:00", "1:05:00". */
export const finishClock = (minutes: number) => clockSeconds(minutes * 60);

/**
 * A finish time as the chart shows it: "2:30" on the charts in five-minute
 * steps, where nobody needs the seconds; "25:00" or "1:05:00" on the others.
 */
export const finishText = (chart: ChartDef, minutes: number) =>
  chart.step >= 5 && minutes >= 60
    ? `${Math.floor(minutes / 60)}:${(minutes % 60).toString().padStart(2, "0")}`
    : finishClock(minutes);

export type ChartRow = {
  minutes: number;
  finish: string;
  perMile: string;
  perKm: string;
  splits: string[];
  goal: boolean;
  /** /fuel/plan page for this time, when there is one. */
  fuelPath: string | null;
};

export const chartRows = (chart: ChartDef): ChartRow[] => {
  const fuelTimes = new Set(planTimesFor(chart.race));
  const rows: ChartRow[] = [];
  for (let minutes = chart.from; minutes <= chart.to; minutes += chart.step) {
    const secondsPerMile = (minutes * 60) / chart.race.miles;
    rows.push({
      minutes,
      finish: finishText(chart, minutes),
      perMile: clockSeconds(secondsPerMile),
      perKm: clockSeconds(secondsPerMile / KM_PER_MILE),
      splits: chart.splits.map((split) => clockSeconds(splitSeconds(chart, split, minutes * 60))),
      goal: chart.goals.includes(minutes),
      fuelPath:
        hasFuelPlans(chart) && fuelTimes.has(minutes)
          ? `/fuel/plan/${chart.race.slug}/${finishSlug(minutes)}`
          : null
    });
  }
  return rows;
};

/** Pace for a finish time, "8:00 a mile", for the page text. */
export const paceFor = (chart: ChartDef, minutes: number) =>
  `${clockSeconds((minutes * 60) / chart.race.miles)} a mile`;

// ---------------------------------------------------------------------------
// The all-distances chart on /pace-chart: one row per pace.
// ---------------------------------------------------------------------------

export type PaceRow = {
  perMile: string;
  perKm: string;
  mph: string;
  finishes: string[];
  goal: boolean;
};

/** 5:00 to 15:00 a mile in 15-second steps. */
export const paceRows = (): PaceRow[] => {
  const rows: PaceRow[] = [];
  for (let seconds = 300; seconds <= 900; seconds += 15) {
    rows.push({
      perMile: clockSeconds(seconds),
      perKm: clockSeconds(seconds / KM_PER_MILE),
      mph: (3600 / seconds).toFixed(1),
      finishes: CORE_CHARTS.map((chart) => clockSeconds(seconds * chart.race.miles)),
      goal: seconds % 60 === 0
    });
  }
  return rows;
};

// ---------------------------------------------------------------------------
// Goal pages: /pace-chart/<race>/<goal>, one finish time with every split.
// Semrush, December 2026: "3 hour marathon pace" and "4 hour marathon pace"
// 3,600 US searches a month each, "2 hour half marathon pace" 2,900, "3:30
// marathon pace" 1,900, "5 hour marathon pace" 1,600, "20 minute 5k pace"
// 880, and most goals below between 100 and 700, nearly all at keyword
// difficulty under 20. The list follows those searches.
// ---------------------------------------------------------------------------

const GOAL_MINUTES: Record<string, number[]> = {
  "5k": [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30, 35, 40],
  "10k": [35, 40, 45, 50, 55, 60],
  "half-marathon": [80, 85, 90, 95, 100, 105, 110, 115, 120, 130, 135, 140, 150, 180],
  marathon: [150, 165, 170, 175, 180, 185, 190, 195, 200, 205, 210, 215, 220, 225, 230, 240, 255, 270, 285, 300, 330, 360]
};

export type Goal = { chart: ChartDef; minutes: number; slug: string };

/** 25 -> "25-minutes", 60 -> "1-hour", 240 -> "4-hours", 210 -> "3-30". */
export const goalSlug = (minutes: number) => {
  if (minutes < 60) return `${minutes}-minutes`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m) return `${h}-${m.toString().padStart(2, "0")}`;
  return h === 1 ? "1-hour" : `${h}-hours`;
};

export const GOALS: Goal[] = CHARTS.flatMap((chart) =>
  (GOAL_MINUTES[chart.race.slug] ?? []).map((minutes) => ({ chart, minutes, slug: goalSlug(minutes) }))
);

export const findGoal = (race: string, slug: string) =>
  GOALS.find((goal) => goal.chart.race.slug === race && goal.slug === slug);

export const goalsFor = (chart: ChartDef) => GOALS.filter((goal) => goal.chart === chart);

export const goalPath = (goal: Goal) => `/pace-chart/${goal.chart.race.slug}/${goal.slug}`;

/** The goal page for a race and finish time, if there is one. */
export const goalPathFor = (chart: ChartDef, minutes: number) => {
  const goal = GOALS.find((g) => g.chart === chart && g.minutes === minutes);
  return goal ? goalPath(goal) : null;
};

const raceWords = (chart: ChartDef) => (chart.race.slug === "half-marathon" ? "half marathon" : chart.race.label);

/** "25-minute 5K", "1-hour 10K", "3:30 marathon", "2-hour half marathon". */
export const goalName = (goal: Goal) => {
  const { minutes } = goal;
  const time =
    minutes < 60 ? `${minutes}-minute` : minutes % 60 ? finishText(goal.chart, minutes) : `${minutes / 60}-hour`;
  return `${time} ${raceWords(goal.chart)}`;
};

/** For titles: "25 Minute 5K", "3:30 Marathon", "2 Hour Half Marathon". */
export const goalTitle = (goal: Goal) =>
  goalName(goal)
    .replace("-", " ")
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());

export const secondsPerMile = (goal: Goal) => (goal.minutes * 60) / goal.chart.race.miles;

export const perKm = (goal: Goal) => clockSeconds(secondsPerMile(goal) / KM_PER_MILE);

/**
 * The treadmill setting that meets the goal, and the one just under it with
 * what it costs. Rounding to the nearest tenth used to give a 5-hour marathon
 * 5.2 mph, which finishes in 5:02:31.
 */
export const treadmillFor = (goal: Goal) => {
  const { fast, slow } = beltSpeeds(goal.chart.race.miles, goal.minutes * 60);
  const text = ({ mph, seconds }: { mph: string; seconds: number }) => ({ mph, finish: clockSeconds(seconds) });
  return { fast: text(fast), slow: slow && text(slow) };
};

export type GoalSplit = { label: string; time: string };

/** Elapsed time at every mile, then the finish. */
export const mileSplits = (goal: Goal): GoalSplit[] => {
  const pace = secondsPerMile(goal);
  const whole = Math.floor(goal.chart.race.miles);
  const rows = Array.from({ length: whole }, (_, i) => ({ label: `Mile ${i + 1}`, time: clockSeconds(pace * (i + 1)) }));
  rows.push({ label: `Finish (${goal.chart.race.miles.toFixed(1)})`, time: clockSeconds(goal.minutes * 60) });
  return rows;
};

/** Elapsed time every kilometer on the 5K and 10K, every 5 km on the longer races. */
export const kmSplits = (goal: Goal): GoalSplit[] => {
  const km = goal.chart.race.miles * KM_PER_MILE;
  const step = km < 11 ? 1 : 5;
  const perKmSeconds = (goal.minutes * 60) / km;
  const rows: GoalSplit[] = [];
  for (let at = step; at < km - 0.05; at += step) rows.push({ label: `${at} km`, time: clockSeconds(perKmSeconds * at) });
  rows.push({ label: `Finish (${km.toFixed(1)} km)`, time: clockSeconds(goal.minutes * 60) });
  return rows;
};

/** The chart's own splits for this goal: "10K in 56:53". */
export const goalCheckpoints = (goal: Goal) =>
  goal.chart.splits.map((split) => ({ label: split.label, time: clockSeconds(splitSeconds(goal.chart, split, goal.minutes * 60)) }));

/**
 * The same effort at the other distances, by the race time predictor's maths:
 * the middle runner of its study, on 30 miles a week for the marathon.
 */
export const equivalents = (goal: Goal) =>
  CORE_CHARTS.filter((chart) => chart !== goal.chart).map((chart) => ({
    chart,
    time: clockSeconds(equivalentTime(goal.chart.race.miles, goal.minutes * 60, chart.race.miles))
  }));

/** /fuel/plan page for the goal, when there is one (not for the 5K). */
export const goalFuelPath = (goal: Goal) =>
  hasFuelPlans(goal.chart) && planTimesFor(goal.chart.race).includes(goal.minutes)
    ? `/fuel/plan/${goal.chart.race.slug}/${finishSlug(goal.minutes)}`
    : null;

/** Fuel page link text, matching what that page says. A plan under an hour has no gels in it. */
export const goalFuelText = (goal: Goal) =>
  goal.minutes < NO_FUEL_UNDER ? `Why a ${goalName(goal)} needs no gels` : `Gels for a ${goalName(goal)}: how many, and when`;

/** Guides written about one goal, by race and finish time. */
export const GOAL_GUIDES: Record<string, { slug: string; text: string }> = {
  "marathon/210": { slug: "marathon-pace-for-a-3-30-finish", text: "Marathon pace for a 3:30 finish: the plan" },
  "half-marathon/120": { slug: "pace-for-a-2-hour-half-marathon", text: "What a 2-hour half marathon takes" }
};

/** Guides for a goal page: its own first, then the general ones. Never one written for another goal. */
export const goalGuides = (goal: Goal) => {
  const own = GOAL_GUIDES[`${goal.chart.race.slug}/${goal.minutes}`];
  const forOneGoal = new Set(Object.values(GOAL_GUIDES).map((guide) => guide.slug));
  return [...(own ? [own] : []), ...goal.chart.guides.filter((guide) => !forOneGoal.has(guide.slug))];
};

// ---------------------------------------------------------------------------
// Treadmill chart: /pace-chart/treadmill. "treadmill pace chart" 8,100 US
// searches a month (difficulty 17), "mph to minutes per mile" 2,900,
// "treadmill pace conversion" 1,900, "minutes per mile to mph" 1,300.
// ---------------------------------------------------------------------------

export type TreadmillRow = { mph: string; kmh: string; perMile: string; perKm: string; finishes: string[]; whole: boolean };

/** 3.0 to 12.0 mph in tenths: a brisk walk to a 5:00 mile. */
export const treadmillRows = (): TreadmillRow[] => {
  const rows: TreadmillRow[] = [];
  for (let tenths = 30; tenths <= 120; tenths += 1) {
    const mph = tenths / 10;
    const seconds = 3600 / mph;
    rows.push({
      mph: mph.toFixed(1),
      kmh: (mph * KM_PER_MILE).toFixed(1),
      perMile: clockSeconds(seconds),
      perKm: clockSeconds(seconds / KM_PER_MILE),
      finishes: CORE_CHARTS.map((chart) => clockSeconds(seconds * chart.race.miles)),
      whole: tenths % 10 === 0
    });
  }
  return rows;
};
