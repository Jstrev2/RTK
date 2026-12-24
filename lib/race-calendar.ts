/*
 * The race date in a race plan: days to go, and a calendar file with race day
 * and a reminder a week before. Pure, and no server or email is involved.
 */

const DAY = 86_400_000;

/** "2027-04-19" as a day number, or null for anything that isn't a real date. */
function dayNumber(date: string | null | undefined) {
  if (!date || !/^\d{4}-\d\d-\d\d$/.test(date)) return null;
  const at = Date.parse(`${date}T00:00:00Z`);
  // "2027-02-30" rolls over to March in some browsers.
  return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== date ? null : at / DAY;
}

/** Today on the runner's own calendar. */
export const localDate = (now: Date) =>
  [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");

/** Whole days from today to the race, or null for a date that's past, broken or over three years out. */
export function daysToRace(date: string | null | undefined, now: Date) {
  const race = dayNumber(date);
  const today = dayNumber(localDate(now));
  if (race === null || today === null) return null;
  const days = race - today;
  return days >= 0 && days <= 1100 ? days : null;
}

export const daysText = (days: number) => (days === 0 ? "Race day is today" : days === 1 ? "1 day to go" : `${days} days to go`);

const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Calendar files wrap at 75 bytes. Characters are kept whole. */
function fold(line: string) {
  const bytes = new TextEncoder();
  const out: string[] = [];
  let part = "";
  for (const char of line) {
    if (bytes.encode(part + char).length > 74) {
      out.push(part);
      part = "";
    }
    part += char;
  }
  return [...out, part].join("\r\n ");
}

type Race = {
  date: string;
  name: string;
  finish: string;
  pace: string;
  /** "Pack 8 × Maurten Gel 100." */
  packing: string;
  /** The full address of the plan. */
  url: string;
};

/** An .ics file, or null when the date is no good. The week-before reminder is left out once it's past. */
export function raceCalendar({ date, name, finish, pace, packing, url }: Race, now: Date) {
  const days = daysToRace(date, now);
  const race = dayNumber(date);
  if (days === null || race === null) return null;
  const on = (day: number) => new Date(day * DAY).toISOString().slice(0, 10).replaceAll("-", "");
  const event = (id: string, day: number, title: string, notes: string) => [
    "BEGIN:VEVENT",
    // The same race on the same day keeps its id, so adding it twice updates it.
    `UID:${id}-${date}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@runnertoolkit.com`,
    `DTSTAMP:${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`,
    `DTSTART;VALUE=DATE:${on(day)}`,
    `DTEND;VALUE=DATE:${on(day + 1)}`,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(notes)}`,
    `URL:${url}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT"
  ];
  const plan = `Your plan: ${url}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Runner Toolkit//Race plan//EN",
    "CALSCALE:GREGORIAN",
    ...event("race", race, `${name}: goal ${finish}`, `Pace: ${pace} a mile.\n${packing}\n${plan}`),
    ...(days > 7 ? event("week", race - 7, `${name} in one week`, `${packing}\nPrint your pace band and check the forecast.\n${plan}`) : []),
    "END:VCALENDAR",
    ""
  ].map(fold).join("\r\n");
}
