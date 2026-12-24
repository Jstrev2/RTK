// Run with node scripts/check-race-calendar.mjs
import assert from "node:assert/strict";
import { daysText, daysToRace, raceCalendar } from "../lib/race-calendar.ts";

const now = new Date(2026, 11, 23, 22, 30);
for (const [date, days] of [
  ["2026-12-23", 0], ["2026-12-24", 1], ["2027-04-19", 117], ["2028-02-29", 433],
  ["2026-12-22", null], ["2027-02-29", null], ["2027-02-30", null], ["2027-13-01", null],
  ["2040-01-01", null], ["", null], [null, null], ["tomorrow", null], ["2027-4-19", null], ["2027-04-19T00:00", null]
]) assert.equal(daysToRace(date, now), days, `days to ${date}`);
assert.equal(daysText(0), "Race day is today");
assert.equal(daysText(1), "1 day to go");
assert.equal(daysText(117), "117 days to go");
// Clocks change on March 14, 2027 in the US: still whole days, morning or night.
for (const hour of [0, 1, 12, 23]) assert.equal(daysToRace("2027-03-15", new Date(2027, 2, 13, hour, 59)), 2);

const plan = {
  name: "Half marathon", finish: "1:55:00", pace: "8:47",
  packing: "Pack 5 × Näak Ultra Energy™ Gel, salted; with a spare.",
  url: "https://runnertoolkit.com/tools/pace-calculator?race=half-marathon&sec=6900&p=maurten-gel-100&date=2027-04-19&unit=mi#plan"
};
const read = (file) => {
  assert.ok(file.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(file), "every line ends in CRLF");
  for (const line of file.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, `line too long: ${line}`);
  const lines = file.replaceAll("\r\n ", "").split("\r\n");
  const all = (name) => lines.filter((l) => l.startsWith(name)).map((l) => l.slice(l.indexOf(":") + 1));
  assert.equal(all("BEGIN:VEVENT").length, all("END:VEVENT").length);
  assert.equal(new Set(all("UID")).size, all("UID").length, "every event has its own id");
  return { start: all("DTSTART"), end: all("DTEND"), title: all("SUMMARY"), notes: all("DESCRIPTION"), url: all("URL"), uid: all("UID") };
};

const far = read(raceCalendar({ ...plan, date: "2027-04-19" }, now));
assert.deepEqual(far.start, ["20270419", "20270412"]);
assert.deepEqual(far.end, ["20270420", "20270413"]);
assert.deepEqual(far.title, ["Half marathon: goal 1:55:00", "Half marathon in one week"]);
assert.ok(far.notes[0].includes("Näak Ultra Energy™ Gel\\, salted\\; with a spare.\\nYour plan: https://"));
assert.equal(far.url[0], plan.url);
assert.deepEqual(read(raceCalendar({ ...plan, finish: "2:00:00", date: "2027-04-19" }, now)).uid, far.uid, "a new goal updates the same event");
// Across a new year, and once the reminder's day has passed.
assert.deepEqual(read(raceCalendar({ ...plan, date: "2027-01-03" }, now)).start, ["20270103", "20261227"]);
assert.deepEqual(read(raceCalendar({ ...plan, date: "2026-12-30" }, now)).start, ["20261230"]);
assert.equal(raceCalendar({ ...plan, date: "2026-12-01" }, now), null);
// A distance typed with odd characters can't add its own lines.
assert.equal(read(raceCalendar({ ...plan, name: "5 mi\r\nATTENDEE:x", date: "2026-12-25" }, now)).title.length, 1);
console.log("Race calendar: dates, clock changes, line lengths and odd names all read as they should.");
