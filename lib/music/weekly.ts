import { buildPlaylist, type LibSong, type PlaylistRequest } from "./shared";

/*
 * "This week's mix": one mix for the runner's own settings that changes every
 * Monday. The luck comes from the week and a number kept in this browser, so
 * two runners get different mixes and a reload doesn't change yours. Songs
 * from the last four weekly mixes are left out while anything else fits.
 * Pure functions, tested by scripts/check-music.mjs.
 */

export const WEEKLY = "rtk-music-weekly";
const WEEKS_KEPT = 5; // this one and the four before

export type Weekly = { me: number; weeks: { week: string; ids: string[] }[] };

/** The Monday a date's week starts on, in the runner's own time: "2026-12-21". */
export const weekOf = (now = new Date()) => {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};

/** "December 21" */
export const weekName = (week: string) => new Date(`${week}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });

export const parseWeekly = (raw: string | null, random = Math.random): Weekly => {
  let value: Partial<Weekly> | null = null;
  try {
    value = JSON.parse(raw ?? "null") as Partial<Weekly> | null;
  } catch {
    /* damaged: start over */
  }
  const me = value && Number.isInteger(value.me) && value.me! > 0 && value.me! < 1e6 ? value.me! : 1 + Math.floor(random() * 999_998);
  const weeks = (Array.isArray(value?.weeks) ? value.weeks : []).filter(
    (w) => w && typeof w.week === "string" && /^\d{4}-\d\d-\d\d$/.test(w.week) && Array.isArray(w.ids) && w.ids.every((id) => typeof id === "string")
  );
  return { me, weeks: weeks.slice(0, WEEKS_KEPT) };
};

export const weeklyMix = (library: LibSong[], request: Omit<PlaylistRequest, "seed" | "recent">, saved: Weekly, week: string) => {
  const before = saved.weeks.filter((w) => w.week !== week).slice(0, WEEKS_KEPT - 1);
  const mix = buildPlaylist(library, { ...request, seed: Number(week.replace(/-/g, "")) + saved.me, recent: new Set(before.flatMap((w) => w.ids)) });
  const ids = mix.flatMap((p) => p.tracks.map((t) => t.song.id));
  return { mix, saved: { me: saved.me, weeks: [{ week, ids }, ...before] } };
};
