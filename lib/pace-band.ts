export const KM_PER_MILE = 1.609344;
export const raceMiles = {
  "5k": 5 / KM_PER_MILE, "10k": 10 / KM_PER_MILE, "15k": 15 / KM_PER_MILE,
  "half-marathon": 21.0975 / KM_PER_MILE, marathon: 42.195 / KM_PER_MILE, "50k": 50 / KM_PER_MILE
};

export const races = [
  { id: "1mi", label: "1 Mile", miles: 1 },
  { id: "5k", label: "5K", miles: raceMiles["5k"] },
  { id: "10k", label: "10K", miles: raceMiles["10k"] },
  { id: "15k", label: "15K", miles: raceMiles["15k"] },
  { id: "10-mile", label: "10 Miles", miles: 10 },
  { id: "half-marathon", label: "Half Marathon", miles: raceMiles["half-marathon"] },
  { id: "marathon", label: "Marathon", miles: raceMiles["marathon"] },
  { id: "50k", label: "50K", miles: raceMiles["50k"] },
  { id: "custom", label: "Custom", miles: 0 }
];

export type SplitUnit = "mi" | "km";
export type PaceInputUnit = "mi" | "km" | "mph" | "kmh";

export type PaceResult = { totalSec: number; pacePerMile: number; pacePerKm: number; mph: number; miles: number };
/** What a typed value means: a result, readings to offer as buttons, or a hint. */
export type PaceReading = { result: PaceResult | null; ask: string[]; hint: string };

const MAX_SECONDS = 72 * 3600;
/** Slower than 1 mph: a typo, not a walk. */
const SLOWEST = 3600;
/** The slowest pace worth guessing at when a value could mean two things. */
const USUAL = 1800;

/** Seconds a mile, set a little faster than the world record for the distance. */
const fastest = (miles: number) => (miles < 1 ? 150 : miles < 3 ? 220 : miles < 13 ? 235 : 255);

/** A time someone could have run or walked over this distance. */
export const possibleTime = (miles: number, seconds: number) =>
  miles >= 0.01 && miles <= 200 && seconds >= 1 && seconds <= MAX_SECONDS &&
  seconds / miles >= fastest(miles) && seconds / miles <= SLOWEST;

/** "3 hrs 59 min", "3h59", "25'30" and "sub 4" down to digits, h, m, s and separators. */
const tidy = (text: string) =>
  text.toLowerCase().trim()
    .replace(/^(sub|under|about)[\s-]*|^[~<]\s*/, "")
    .replace(/[\uff1a;]/g, ":")
    .replace(/\s*(?:hours?|hrs?|h)(?![a-z])\.?\s*/g, "h")
    .replace(/\s*(?:minutes?|mins?|m|['\u2019\u2032])(?![a-z'])\.?\s*/g, "m")
    .replace(/\s*(?:seconds?|secs?|s|["\u201d\u2033]|'')(?![a-z])\.?\s*/g, "s")
    .replace(/^([\d:]*:\d+)[hms]$/, "$1")
    .replace(/[:.,\s-]+$/, "");

type Readings = {
  /** Normal ways to write a time, most likely first. */
  plain: number[];
  /** Guesses to check with the runner before using them. */
  guess: number[];
};

/**
 * Every way to read a typed time, in seconds. `hours` is false for a pace,
 * where the first number can only be minutes.
 */
function readings(text: string, hours: boolean): Readings {
  const value = tidy(text);
  const none = { plain: [], guess: [] };

  const units = /^(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+(?:[.,]\d+)?)m?)?(?:(?<=m)(\d+)s?)?$/.exec(value);
  if (units && /[hm]/.test(value)) {
    const [h, m, s] = units.slice(1).map((part) => Number((part ?? "0").replace(",", ".")));
    if ((units[1] && m > 59) || s > 59 || (h && !hours)) return none;
    return { plain: [Math.round(h * 3600 + m * 60 + s)], guess: [] };
  }

  const digits = /^\d{1,6}$/.test(value) ? value : "";
  if (digits.length > 2) {
    // Typed without the colons. 130 for a half is 1:30 or 130 minutes, so ask.
    const last = Number(digits.slice(-2));
    const front = Number(digits.slice(0, -2));
    const guess: number[] = [];
    if (last < 60) {
      if (digits.length < 5) guess.push(...(hours ? [front * 3600 + last * 60] : []), front * 60 + last);
      else if (hours && front % 100 < 60) guess.push(Math.floor(front / 100) * 3600 + (front % 100) * 60 + last);
    }
    return { plain: [], guess: digits.length < 4 ? [...guess, Number(digits) * 60] : guess };
  }
  if (digits) return { plain: [Number(digits) * 60], guess: hours ? [Number(digits) * 3600, Number(digits)] : [] };

  const parts = value.split(/[:.,\s-]+/);
  if (parts.length < 2 || parts.length > 3 || !parts.every((part, i) => (i ? /^\d{1,2}$/ : /^\d{1,4}$/).test(part))) return none;
  const [a, b, c] = parts.map(Number);
  if (b > 59 || c > 59) return none;
  if (parts.length === 3) return hours ? { plain: [a * 3600 + b * 60 + c], guess: c ? [] : [a * 60 + b] } : c ? none : { plain: [a * 60 + b], guess: [] };
  if (parts[1].length === 1 && !value.includes(":")) {
    // 3.5 is three and a half to some people and 3:50 to others.
    const both = [a * 60 + b * 6, a * 60 + b * 10];
    return { plain: [], guess: hours ? [...both.map((t) => t * 60), ...both] : both };
  }
  return { plain: hours ? [a * 60 + b, a * 3600 + b * 60] : [a * 60 + b], guess: [] };
}

const paceResult = (miles: number, pacePerMile: number): PaceResult => ({
  // Keep fractional seconds through the unit conversion. Rounding a converted
  // pace before multiplying by 26.2 can move a finish by more than ten seconds.
  totalSec: Math.round(pacePerMile * miles), pacePerMile, pacePerKm: pacePerMile / KM_PER_MILE, mph: 3600 / pacePerMile, miles
});

const FORMAT = {
  finish: "Type a time like 3:59:00, 3h59 or 25:30.",
  pace: "Type a pace like 8:45.",
  speed: "Type a speed like 7.5."
};

/** Read a finish time, pace or speed over a distance. Never returns a pace nobody could hold. */
export function readPace(miles: number, text: string, input: "finish" | PaceInputUnit): PaceReading {
  const answer = (pacePerMile: number): PaceReading => ({ result: paceResult(miles, pacePerMile), ask: [], hint: "" });
  const hint = (message: string): PaceReading => ({ result: null, ask: [], hint: message });
  if (!(miles >= 0.01 && miles <= 200)) return hint("");
  const fits = (pace: number, slowest = SLOWEST) => possibleTime(miles, pace * miles) && pace <= slowest;
  const finish = input === "finish";
  const check = finish ? "Check the time." : "Check the number and the unit.";
  const problem = (pace: number) =>
    pace < fastest(miles)
      ? `That’s faster than the world record for this distance. ${check}`
      : `That’s slower than 1 mph, or longer than 72 hours. ${check}`;

  if (input === "mph" || input === "kmh") {
    const value = text.trim().toLowerCase().replace(/\s*(mph|km\/?h|kph)$/, "").replace(",", ".");
    if (!/^\d{1,3}(?:\.\d+)?$|^\.\d+$/.test(value) || !Number(value)) return hint(FORMAT.speed);
    const pace = (3600 * (input === "kmh" ? KM_PER_MILE : 1)) / Number(value);
    return fits(pace) ? answer(pace) : hint(problem(pace));
  }

  // Seconds a mile for one unit of what was typed: a finish time, or a pace.
  const perMile = finish ? 1 / miles : input === "km" ? KM_PER_MILE : 1;
  const { plain, guess } = readings(text, finish);
  // For a half, 2:00 means two hours. For a 400 m lap it means two minutes.
  const sure = plain.find((t) => fits(t * perMile, USUAL)) ?? plain.slice(0, 1).find((t) => fits(t * perMile));
  if (sure) return answer(sure * perMile);
  const ask = [...new Set([...plain.slice(1), ...guess])].filter((t) => fits(t * perMile, USUAL)).slice(0, 2).map((t) => clockTime(t));
  if (ask.length) return { result: null, ask, hint: "" };
  if (plain.some((t) => t > 0)) {
    // 25:00 for a marathon: too fast as minutes, too slow as hours.
    const hoursMissing = finish && miles > 6 && plain[0] < 3600 && !(plain[1] * perMile < fastest(miles));
    return hint(problem(plain[0] * perMile) + (hoursMissing ? " Type the hours too, like 1:55:00." : ""));
  }
  return hint(finish ? FORMAT.finish : FORMAT.pace);
}

export const calculatePace = (miles: number, text: string, input: "finish" | PaceInputUnit) => readPace(miles, text, input).result;

export function raceSplits(miles: number, seconds: number, unit: SplitUnit) {
  if (!(miles > 0 && miles <= 200 && seconds >= 1 && seconds <= 72 * 3600)) return [];
  const distance = Number((miles * (unit === "km" ? KM_PER_MILE : 1)).toFixed(5));
  const total = Math.round(seconds);
  const rows = [];
  let previous = 0;
  // Subtract rounded clock readings so split times sum to the exact finish.
  for (let marker = 1; marker < distance - 1e-8; marker++) {
    const elapsed = Math.round(total * marker / distance);
    rows.push({ marker, elapsed, split: elapsed - previous, finish: false });
    previous = elapsed;
  }
  rows.push({ marker: Number(distance.toFixed(3)), elapsed: total, split: total - previous, finish: true });
  return rows;
}

export type RaceSplit = ReturnType<typeof raceSplits>[number];

/** Limit a wristband to two columns of 25 readings. Keep every row on screen. */
export function bandRows(rows: RaceSplit[]) {
  const step = Math.ceil(rows.length / 50);
  return rows.filter((row, i) => row.finish || (i + 1) % step === 0);
}

export const clockTime = (seconds: number) => {
  const t = Math.round(seconds);
  const h = Math.floor(t / 3600);
  const m = Math.floor(t / 60) % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(t % 60).padStart(2, "0");
};
