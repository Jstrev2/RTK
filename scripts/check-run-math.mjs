// Run with node --experimental-strip-types scripts/check-run-math.mjs
import assert from "node:assert/strict";
import { clockTime } from "../lib/pace-band.ts";
import {
  beltSpeeds, flatSpeed, inclineRows, INCLINE_COLUMNS, KG_PER_LB, LIMITS, oxygenUse, readNumber,
  otherWeight, readTreadmillLink, treadmill, TREADMILL_START, treadmillLink, twelveThreeThirtyRows, usualGait, within
} from "../lib/run-math.ts";

const near = (value, expected, room, label) => assert.ok(Math.abs(value - expected) <= room, `${label}: ${value}, expected ${expected}`);
const seconds = (text) => text.split(":").reduce((total, part) => total * 60 + Number(part), 0);

// The equations as the University of New Mexico handout prints them, in mph.
// It rounds a mile an hour to 26.834 m/min, so allow 0.1%.
for (const mph of [2, 3, 3.7, 5, 7.5, 12]) {
  for (const incline of [0, 1, 6, 12]) {
    near(oxygenUse(mph, incline, "walk"), mph * 2.6834 + (incline / 100) * mph * 48.3 + 3.5, oxygenUse(mph, incline, "walk") / 1000, "walk");
    near(oxygenUse(mph, incline, "run"), mph * 5.3668 + (incline / 100) * mph * 24.15 + 3.5, oxygenUse(mph, incline, "run") / 1000, "run");
    // The flat speed we show takes the same oxygen as the hill.
    near(oxygenUse(flatSpeed(mph, incline), 0, "run"), oxygenUse(mph, incline, "run"), 1e-9, "flat effort");
  }
}

// mph, incline, minutes, lb, gait, then calories and what else is known.
// The first seven are rundida.com's published figures, from docs/growth/research/10-new-tools.md.
for (const [mph, incline, minutes, lb, gait, calories, more = {}] of [
  [3, 12, 30, 160, "walk", 315],
  [3, 0, 30, 160, "walk", 126],
  [3.5, 10, 30, 160, "walk", 324],
  [6, 0, 30, 160, "run", 388.5],
  [5, 0, 30, 160, "run", 330],
  [3, 12, 30, 120, "walk", 236],
  [3, 12, 30, 220, "walk", 433],
  [6, 4, 30, 155, "run", 437.5, { pace: "10:00", flat: "8:28", miles: 3, climb: 633, active: 400.5 }],
  [7.5, 2, 40, 140, "run", 601, { pace: "8:00", flat: "7:20", miles: 5, climb: 528 }],
  [8, 5, 20, 180, "run", 458, { pace: "7:30", flat: "6:07", miles: 2.67, climb: 703 }],
  [10, 8, 10, 155, "run", 269, { pace: "6:00", flat: "4:25", climb: 702 }],
  [3, 12, 30, 155, "walk", 305, { pace: "20:00", miles: 1.5, climb: 944, active: 268 }]
]) {
  const label = `${mph} mph ${incline}% ${minutes} min ${lb} lb ${gait}`;
  const result = treadmill({ mph, incline, minutes, lb, gait });
  near(result.calories, calories, 1, label);
  if (more.active) near(result.active, more.active, 1, label);
  if (more.pace) near(result.pacePerMile, seconds(more.pace), 1, label);
  if (more.flat) near(result.flatPacePerMile, seconds(more.flat), 1, label);
  if (more.miles) near(result.miles, more.miles, 0.01, label);
  if (more.climb) near(result.climbFeet, more.climb, more.climb * 0.01, label);
}

// Limits hold, and nothing in range gives a silly number.
const base = { mph: 6, incline: 0, minutes: 30, lb: 155, gait: "run" };
for (const bad of [{ mph: 0.9 }, { mph: 15.1 }, { mph: NaN }, { incline: -1 }, { incline: 16 }, { minutes: 0 }, { minutes: 301 }, { lb: 59 }, { lb: 451 }, { lb: NaN }]) {
  assert.equal(treadmill({ ...base, ...bad }), null);
}
for (const mph of LIMITS.mph) for (const incline of LIMITS.incline) for (const minutes of LIMITS.minutes) for (const lb of LIMITS.lb) for (const gait of ["walk", "run"]) {
  const result = treadmill({ mph, incline, minutes, lb, gait });
  assert.ok(Object.values(result).every((value) => Number.isFinite(value) && value >= 0));
  assert.ok(result.active < result.calories && result.climbFeet <= result.miles * 5280 * incline / 100);
}
assert.equal(usualGait(4), "walk");
assert.equal(usualGait(4.1), "run");
assert.equal(readNumber("7,5"), 7.5);
for (const text of ["", "-5", "a", "1e3", "5:30", "Infinity"]) assert.ok(Number.isNaN(readNumber(text)), text);

// Links: every choice survives, junk falls back, and weight is never in one.
for (const choice of [{ mph: 6, incline: 4, minutes: 30, gait: "run" }, { mph: 3, incline: 12, minutes: 30, gait: "walk" }, { mph: 4.5, incline: 0.5, minutes: 45, gait: "walk" }]) {
  assert.deepEqual(readTreadmillLink(treadmillLink(choice)), choice);
}
assert.ok(!/lb|kg|weight/.test(treadmillLink({ ...base, lb: 211 })) && !treadmillLink({ ...base, lb: 211 }).includes("211"));
// Every pace from 4:00 to 25:00 a mile comes back from its link to the second.
for (let pace = 240; pace <= 1500; pace++) {
  assert.equal(Math.round(3600 / readTreadmillLink(treadmillLink({ mph: 3600 / pace, incline: 0, minutes: 30, gait: "run" })).mph), pace);
}
// Changing the weight unit never turns a weight we take into one we refuse.
for (let lb = LIMITS.lb[0]; lb <= LIMITS.lb[1]; lb++) {
  const kg = otherWeight(lb, "kg");
  assert.ok(within(kg / KG_PER_LB, LIMITS.lb) && Math.abs(kg - lb * KG_PER_LB) < 1 && within(otherWeight(kg, "lb"), LIMITS.lb), `${lb} lb`);
}
const { lb, ...start } = TREADMILL_START;
for (const query of ["", "?mph=99&incline=-3&min=abc&mode=fly", "?mph=&min=1e9", "?utm_source=x"]) {
  assert.deepEqual(readTreadmillLink(query), { ...start, gait: "run" }, query);
}
assert.deepEqual(readTreadmillLink("?mph=3.2"), { ...start, mph: 3.2, gait: "walk" });

// Goal speeds: the higher setting meets the goal and the lower one misses it.
for (const miles of [3.10686, 6.21371, 13.1094, 26.2188]) {
  for (let pace = 240; pace <= 1200; pace += 7) {
    const goal = Math.round(miles * pace);
    const { fast, slow } = beltSpeeds(miles, goal);
    assert.ok(fast.seconds <= goal, `${miles} ${goal}`);
    if (slow) assert.ok(slow.seconds > goal && Math.abs(Number(fast.mph) - Number(slow.mph) - 0.1) < 1e-9);
  }
}
assert.deepEqual(beltSpeeds(10, 6000), { fast: { mph: "6.0", seconds: 6000 }, slow: null });

const rows = inclineRows();
assert.equal(rows.length, 11);
for (const row of rows) {
  assert.equal(row.paces.length, INCLINE_COLUMNS.length);
  assert.ok(row.paces.every((pace, i) => !i || pace < row.paces[i - 1]));
}
assert.equal(clockTime(rows.find((row) => row.mph === "6.0").paces[INCLINE_COLUMNS.indexOf(4)]), "8:28");
assert.deepEqual(twelveThreeThirtyRows().map((row) => row.calories), [236, 276, 315, 354, 394, 433, 472, 512]);
near(120 * KG_PER_LB, 54.43, 0.01, "kg");
console.log("Treadmill pace, incline, climb, calories, limits, links and goal speeds passed.");
