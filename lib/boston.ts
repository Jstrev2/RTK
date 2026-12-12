// B.A.A. qualifying standards for 2027 and 2028, checked 2026-12-11.
// https://www.baa.org/races/boston-marathon/qualify/
// Index by age on Boston race day. Times are in minutes.
export const standards = [
  { age: "18–34", men: 175, women: 205, nonbinary: 205 },
  { age: "35–39", men: 180, women: 210, nonbinary: 210 },
  { age: "40–44", men: 185, women: 215, nonbinary: 215 },
  { age: "45–49", men: 195, women: 225, nonbinary: 225 },
  { age: "50–54", men: 200, women: 230, nonbinary: 230 },
  { age: "55–59", men: 210, women: 240, nonbinary: 240 },
  { age: "60–64", men: 230, women: 260, nonbinary: 260 },
  { age: "65–69", men: 245, women: 275, nonbinary: 275 },
  { age: "70–74", men: 260, women: 290, nonbinary: 290 },
  { age: "75–79", men: 275, women: 305, nonbinary: 305 },
  { age: "80+", men: 290, women: 320, nonbinary: 320 }
] as const;

export type Division = "men" | "women" | "nonbinary";

export const downhill = [
  { label: "Under 1,500 ft or net uphill", seconds: 0 },
  { label: "1,500–2,999 ft (+5 min)", seconds: 300 },
  { label: "3,000–5,999 ft (+10 min)", seconds: 600 },
  { label: "6,000 ft or more", seconds: null }
] as const;

// A blank buffer means the standard itself. A value like 5:17 is minutes:seconds.
export function bostonTarget(ageIndex: number, division: Division, courseIndex: number, buffer: string) {
  const row = standards[ageIndex];
  const adjustment = downhill[courseIndex]?.seconds;
  if (!row || adjustment == null || !Number.isFinite(row[division])) return null;
  const match = /^(\d{1,2})(?::([0-5]\d))?$/.exec(buffer.trim() || "0");
  if (!match) return null;
  const margin = Number(match[1]) * 60 + Number(match[2] ?? 0);
  if (margin > 30 * 60) return null;
  const standard = row[division] * 60;
  return { standard, adjustment, margin, target: standard - adjustment - margin };
}
