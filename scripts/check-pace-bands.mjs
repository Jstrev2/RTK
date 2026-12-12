// Run with node --experimental-strip-types scripts/check-pace-bands.mjs
import assert from "node:assert/strict";
import { bandRows, clockTime, races, raceMiles, raceSplits } from "../lib/pace-band.ts";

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
console.log("Pace bands, split totals and finish times passed.");
