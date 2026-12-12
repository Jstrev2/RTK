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
