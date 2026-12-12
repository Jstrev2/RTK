// Run with node --experimental-strip-types scripts/check-pace-bands.mjs
import assert from "node:assert/strict";
import { bostonTarget, standards } from "../lib/boston.ts";
import { bandRows, calculatePace, clockTime, races, raceMiles, raceSplits } from "../lib/pace-band.ts";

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
console.log("Pace bands, conversions, Boston targets and split totals passed.");
