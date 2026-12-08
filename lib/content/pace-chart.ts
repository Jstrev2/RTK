import { findRaceDef, planTimesFor, finishSlug, type RaceDef } from "@/lib/fueling";

/*
 * Pace charts (/pace-chart, /pace-chart/<race>): finish time to pace and
 * splits, worked out from the race distance. Pure math, no data to load.
 * Semrush, December 2026: "marathon pace chart" 18,100 US searches a month,
 * "half marathon pace chart" 12,100, "5k pace chart" 8,100, "running pace
 * chart" 2,400.
 */

const KM_PER_MILE = 1.609344;

export type Split = { label: string; miles: number };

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
};

const race = (slug: string) => {
  const def = findRaceDef(slug);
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
      { label: "Halfway", miles: 3.107 / 2 },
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
      { label: "5K", miles: 3.107 },
      { label: "5 miles", miles: 5 }
    ],
    guides: [{ slug: "how-to-pace-a-10k", text: "How to pace a 10K" }]
  },
  {
    race: race("half-marathon"),
    name: "Half marathon",
    from: 70,
    to: 210,
    step: 5,
    goals: [90, 105, 120, 135, 150],
    splits: [
      { label: "5K", miles: 3.107 },
      { label: "10K", miles: 6.214 },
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
      { label: "10K", miles: 6.214 },
      { label: "Halfway", miles: 13.109 },
      { label: "20 miles", miles: 20 }
    ],
    guides: [
      { slug: "marathon-pace-for-a-3-30-finish", text: "Marathon pace for a 3:30 finish" },
      { slug: "how-many-gels-for-a-marathon", text: "How many gels for a marathon" }
    ]
  }
];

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
      splits: chart.splits.map((split) => clockSeconds(secondsPerMile * split.miles)),
      goal: chart.goals.includes(minutes),
      fuelPath:
        chart.race.slug !== "5k" && fuelTimes.has(minutes)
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
      finishes: CHARTS.map((chart) => clockSeconds(seconds * chart.race.miles)),
      goal: seconds % 60 === 0
    });
  }
  return rows;
};
