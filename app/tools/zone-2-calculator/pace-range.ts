import { clockTime } from "@/lib/pace-band";
import type { Zone2Pace } from "@/lib/zone2";

/** "9:57 to 12:17", "13:03 or slower" once the slow end is a walk, or a walk outright. */
export function paceRange(pace: Zone2Pace | null, unit = 1) {
  if (!pace) return "A brisk walk";
  const fast = clockTime(pace.fast / unit);
  return pace.slow >= 900 ? `${fast} or slower` : `${fast} to ${clockTime(pace.slow / unit)}`;
}
