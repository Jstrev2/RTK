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

function parseTime(value: string) {
  if (!/^\d{1,4}(:[0-5]?\d){0,2}$/.test(value.trim())) return 0;
  const parts = value.split(":").map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return parts[0] * 60 + (parts[1] ?? 0);
}

export function calculatePace(miles: number, text: string, input: "finish" | PaceInputUnit) {
  if (!(miles >= 0.01 && miles <= 200)) return null;
  const value = text.trim();
  let pacePerMile: number;
  if (input === "finish") {
    let seconds = parseTime(value);
    // For a half, 2:00 means two hours. For a 400 m lap it means two minutes.
    // Only reinterpret a two-part time when the resulting pace makes sense.
    if (value.split(":").length === 2 && seconds / miles < 150 && seconds * 60 / miles <= 1800) seconds *= 60;
    pacePerMile = seconds / miles;
  } else if (input === "mph" || input === "kmh") {
    if (!/^\d+(?:[.,]\d+)?$/.test(value)) return null;
    const speed = Number(value.replace(",", "."));
    if (speed <= 0) return null;
    pacePerMile = 3600 * (input === "kmh" ? KM_PER_MILE : 1) / speed;
  } else {
    if (value.split(":").length > 2) return null;
    pacePerMile = parseTime(value) * (input === "km" ? KM_PER_MILE : 1);
  }
  // Keep fractional seconds through the unit conversion. Rounding a converted
  // pace before multiplying by 26.2 can move a finish by more than ten seconds.
  const totalSec = Math.round(pacePerMile * miles);
  if (!Number.isFinite(pacePerMile) || pacePerMile <= 0 || totalSec < 1 || totalSec > 72 * 3600) return null;
  return { totalSec, pacePerMile, pacePerKm: pacePerMile / KM_PER_MILE, mph: 3600 / pacePerMile, miles };
}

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
