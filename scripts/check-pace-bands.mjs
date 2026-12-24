// Run with node --experimental-strip-types scripts/check-pace-bands.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { bostonTarget, cutoffs, standards } from "../lib/boston.ts";
import { bandRows, calculatePace, clockTime, possibleTime, readPace, races, raceMiles, raceSplits } from "../lib/pace-band.ts";

// Resolve the app's extensionless and "@/" TypeScript imports in standalone Node.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/lib/")) return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return next(specifier === "./pace-band" ? "./pace-band.ts" : specifier, context);
  }
});
const charts = await import("../lib/content/pace-chart.ts");

for (const { miles } of [...races.filter(r => r.miles), { miles: 1.25 }, { miles: 200 }]) {
  for (const unit of ["mi", "km"]) {
    const goal = Math.round(miles * 517);
    const splits = raceSplits(miles, goal, unit);
    const printed = bandRows(splits);
    assert.equal(splits.reduce((sum, row) => sum + row.split, 0), goal);
    assert.ok(splits.every(row => row.split > 0));
    assert.ok(printed.length <= 50);
    assert.equal(printed.at(-1).elapsed, goal);
    assert.equal(printed.at(-1).finish, true);
  }
}

assert.equal(raceSplits(raceMiles["5k"], 1500, "km").length, 5);
assert.equal(raceSplits(raceMiles["50k"], 39600, "km").length, 50);
const half = raceSplits(raceMiles["half-marathon"], 7200, "mi");
assert.equal(half.length, 14);
assert.equal(clockTime(half[0].elapsed), "9:09");
assert.equal(clockTime(half.at(-1).split), "1:00");
assert.equal(clockTime(half.at(-1).elapsed), "2:00:00");
assert.equal(clockTime(1499.8), "25:00");
assert.equal(raceSplits(1.25, 600, "mi").at(-1).split, 120);
for (const invalid of [NaN, 0, -1, Infinity, 1e20]) {
  assert.deepEqual(raceSplits(invalid, 3600, "mi"), []);
  assert.deepEqual(raceSplits(10, invalid, "km"), []);
}
assert.equal(calculatePace(raceMiles["half-marathon"], "2:00", "finish").totalSec, 7200);
assert.equal(calculatePace(0.25, "2:00", "finish").totalSec, 120);
assert.equal(calculatePace(raceMiles["5k"], "5:00", "km").totalSec, 1500);
assert.equal(calculatePace(raceMiles.marathon, "12", "kmh").totalSec, 12659);
assert.equal(calculatePace(10, "7,5", "mph").totalSec, 4800);
assert.equal(calculatePace(10, "8:00", "mi").totalSec, 4800);
for (const speed of ["", "0", "-6", "a", "1e100", "1:20", "Infinity"]) {
  assert.equal(calculatePace(1, speed, "mph"), null);
}
for (const text of ["", "0", "1:60", "1:59:60", "72:00:01"]) {
  assert.equal(calculatePace(10, text, "finish"), null);
}

// What people type. A clear value gives a result, an unclear one asks.
const read = (race, text, input = "finish") => readPace(typeof race === "number" ? race : raceMiles[race], text, input);
const finish = (...args) => { const { result } = read(...args); return result && clockTime(result.totalSec); };
for (const [text, time] of [
  ["4:00", "4:00:00"], ["4:00:00", "4:00:00"], ["3h59", "3:59:00"], ["3 h 59 min", "3:59:00"], ["3 hours 59 minutes 30 seconds", "3:59:30"],
  ["3.59", "3:59:00"], ["3,59", "3:59:00"], ["3:45", "3:45:00"], ["240 min", "4:00:00"], ["3.5h", "3:30:00"], ["sub-3:30", "3:30:00"]
]) assert.equal(finish("marathon", text), time, `marathon "${text}"`);
for (const [race, text, time] of [
  ["5k", "25", "25:00"], ["5k", "25:30", "25:30"], ["5k", "25m30", "25:30"], ["5k", "25'30\"", "25:30"], ["10k", "65", "1:05:00"],
  ["10k", "1:05", "1:05:00"], ["half-marathon", "1:55", "1:55:00"], ["half-marathon", "90", "1:30:00"], [1, "4", "4:00"]
]) assert.equal(finish(race, text), time, `${race} "${text}"`);
for (const [race, text, ask] of [
  ["marathon", "4", ["4:00:00"]], ["marathon", "345", ["3:45:00", "5:45:00"]], ["marathon", "3.5", ["3:30:00", "3:50:00"]],
  ["marathon", "35900", ["3:59:00"]], ["half-marathon", "2", ["2:00:00"]], ["5k", "2530", ["25:30"]], ["5k", "25:00:00", ["25:00"]]
]) {
  assert.deepEqual(read(race, text).ask, ask, `${race} "${text}"`);
  assert.equal(read(race, text).result, null);
  // Each suggestion has to work when it's picked.
  for (const text of ask) assert.equal(finish(race, text), text);
}
assert.deepEqual(read("marathon", "845", "mi").ask, ["8:45"]);
for (const [race, text, input] of [
  ["marathon", "25:00"], ["marathon", "1:40"], ["marathon", "4:00", "mi"], ["marathon", "393", "mph"], ["5k", "4"], ["marathon", "abc"], ["marathon", ""]
]) {
  const { result, ask, hint } = read(race, text, input);
  assert.ok(!result && !ask.length && hint, `${race} "${text}" needs a hint`);
}
// No answer is ever faster than a world record or slower than 1 mph.
for (const { miles } of races.filter((r) => r.miles)) {
  for (const input of ["finish", "mi", "km", "mph", "kmh"]) {
    for (let n = 0; n <= 999; n++) {
      for (const text of [`${n}`, `${n}:30`, `${n / 10}`, `${n % 10}:${String(n % 60).padStart(2, "0")}:00`]) {
        const { result, ask } = readPace(miles, text, input);
        if (result) assert.ok(possibleTime(miles, result.pacePerMile * miles), `${miles} "${text}" ${input}`);
        assert.ok(!result || !ask.length);
      }
    }
  }
}

// A chart, its goal pages and the pace band never show one split two ways.
const seconds = (text) => text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
for (const goal of charts.GOALS) {
  const finish = goal.minutes * 60;
  const name = charts.goalPath(goal);
  const kms = new Map(charts.kmSplits(goal).map((row) => [row.label, row.time]));
  const miles = new Map(charts.mileSplits(goal).map((row) => [row.label, row.time]));
  const points = charts.goalCheckpoints(goal);
  for (const { label, time } of points) {
    const twin = kms.get(label.replace(/K$/, " km")) ?? miles.get(label.replace(/^(\d+) miles?$/, "Mile $1"));
    if (twin) assert.equal(time, twin, `${name} ${label}`);
    if (label === "Halfway") assert.equal(seconds(time), Math.round(finish / 2), name);
  }
  const row = charts.chartRows(goal.chart).find((row) => row.minutes === goal.minutes);
  if (row) assert.deepEqual(row.splits, points.map((point) => point.time), name);
  for (const [unit, map, tag] of [["mi", miles, (m) => `Mile ${m}`], ["km", kms, (m) => `${m} km`]]) {
    for (const split of raceSplits(goal.chart.race.miles, finish, unit)) {
      const shown = map.get(tag(split.marker));
      if (shown && !split.finish) assert.equal(shown, clockTime(split.elapsed), `${name} ${tag(split.marker)}`);
    }
  }
  // The treadmill speed meets the goal, and the one under it doesn't.
  const { fast, slow } = charts.treadmillFor(goal);
  assert.ok(seconds(fast.finish) <= finish, `${name} ${fast.mph}`);
  if (slow) assert.ok(seconds(slow.finish) > finish, `${name} ${slow.mph}`);
  // No guide written for a different goal.
  const own = charts.GOAL_GUIDES[`${goal.chart.race.slug}/${goal.minutes}`]?.slug;
  for (const guide of charts.goalGuides(goal)) {
    assert.ok(guide.slug === own || !Object.values(charts.GOAL_GUIDES).some((g) => g.slug === guide.slug), name);
  }
}
const five = charts.treadmillFor(charts.findGoal("marathon", "5-hours"));
assert.deepEqual([five.fast.mph, five.slow.mph, five.slow.finish], ["5.3", "5.2", "5:02:31"]);

assert.deepEqual(cutoffs.map(({ cutoff }) => clockTime(cutoff)), ["0:00", "0:00", "5:29", "6:51", "4:34", "5:17"]);
assert.equal(standards.length, 11);
for (const [i, row] of standards.entries()) {
  for (const division of ["men", "women", "nonbinary"]) {
    for (const course of [0, 1, 2]) {
      const result = bostonTarget(i, division, course, "5:17");
      assert.equal(result.target, row[division] * 60 - course * 300 - 317);
      assert.equal(result.target + result.margin + result.adjustment, result.standard);
    }
    assert.equal(bostonTarget(i, division, 3, ""), null);
  }
}
assert.equal(bostonTarget(2, "women", 1, "2").target, 12480);
assert.equal(bostonTarget(0, "men", 0, "").target, 10500);
assert.equal(bostonTarget(10, "nonbinary", 2, "0:00").target, 18600);
for (const value of ["0:60", "5:3", "30:01", "31", "a", "-5"]) {
  assert.equal(bostonTarget(1, "women", 0, value), null);
}
console.log("Pace bands, typed times, chart and goal splits, treadmill goals, Boston targets and split totals passed.");
