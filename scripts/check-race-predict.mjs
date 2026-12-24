// Race predictor and zone 2 math. No services or writes.
// Run with node --experimental-strip-types scripts/check-race-predict.mjs
import { registerHooks } from "node:module";
import assert from "node:assert/strict";

// Resolve the app's extensionless local TypeScript import in standalone Node.
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "./pace-band" ? "./pace-band.ts" : specifier, context);
  }
});
const { clockTime, raceMiles } = await import("../lib/pace-band.ts");
const { equivalentTime, HELD_OUT, marathonModel, PACE_LIMITS, predictRace, rangeText, readRaceTime, SPREAD, STUDY_RACES } = await import("../lib/race-predict.ts");
const { heartRange, maxHeartRate, raceFitness, zone2Pace } = await import("../lib/zone2.ts");

const secs = (clock) => clock.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
const near = (actual, clock, label, slack = 1) =>
  assert.ok(Math.abs(actual - secs(clock)) <= slack, `${label}: got ${clockTime(actual)}, expected ${clock}`);
const ids = STUDY_RACES.map((race) => race.id);
const milesOf = (id) => STUDY_RACES.find((race) => race.id === id).miles;

// The marathon model gives the authors' own output, from their published data
// file (CC0). The page then moves it to the middle runner at that pace.
for (const [from, time, week, expected] of [
  ["half-marathon", "1:18:26", 65, "2:50:27"],
  ["half-marathon", "1:59:13", 50, "4:09:46"],
  ["half-marathon", "1:34:47", 45, "3:27:44"],
  ["half-marathon", "1:44:29", 45, "3:45:56"],
  ["half-marathon", "1:47:00", 30, "3:58:06"],
  ["10k", "39:35", 40, "3:16:27"],
  ["5k", "16:40", 100, "2:40:33"]
]) near(marathonModel(milesOf(from), secs(time), week), expected, `model, ${from} ${time}`);
near(marathonModel(milesOf("half-marathon"), 7200, 25), "4:26:24", "spec 3, test 8");
near(marathonModel(milesOf("10k"), 3000, 30), "4:06:11", "spec 3, test 11");

// Spec 3's worked examples (docs/growth/research/10-new-tools.md, tests 8 to
// 12) as the page answers them. They differ on purpose. The spec printed the
// bare formula (4:26:24, 52:29, 1:56:40, 4:06:11, 1:49:03) and two in three
// runners near a 2:00 half finished behind it. The page prints the middle one.
for (const [from, time, to, week, expected] of [
  ["half-marathon", "2:00:00", "marathon", 25, "4:30:30"],
  ["5k", "25:00", "10k", 25, "52:39"],
  ["5k", "25:00", "half-marathon", 25, "1:58:04"],
  ["10k", "50:00", "marathon", 30, "4:07:07"],
  ["marathon", "4:00:00", "half-marathon", 30, "1:47:48"]
]) near(predictRace(from, secs(time), to, week).seconds, expected, `${from} ${time} to ${to}`);

// Typed times: read, asked about, or refused.
for (const [race, text, want] of [
  ["marathon", "4:30", 16200], ["marathon", "4h30", 16200], ["half-marathon", "1.45.30", 6330], ["5k", "25", 1500], ["5k", "25:00", 1500], ["5k", "1:01", 3660],
  ["marathon", "4.5", ["4:30:00", "4:50:00"]], ["marathon", "3.5", ["3:30:00", "3:50:00"]], ["half-marathon", "1.5", ["1:30:00", "1:50:00"]],
  ["marathon", "0:30", null], ["5k", "hello", null], ["5k", "", null]
]) {
  const { seconds, ask } = readRaceTime(race, text);
  assert.deepEqual(ask.length ? ask : seconds, want, `${race} ${text}`);
}

// Every pair has a sane, ordered spread.
for (const from of ids) for (const to of ids) {
  if (from === to) continue;
  const { n, pace, fast, slow } = SPREAD[`${from}>${to}`];
  assert.ok(n >= 80 && pace[0] < pace[1]);
  for (const row of [fast, slow]) for (let i = 1; i < 5; i++) assert.ok(row[i] > row[i - 1], `${from}>${to} order`);
}

// The held-out table on the page covers every half-to-marathon runner, and
// "half of runners" and "8 in 10" hold up.
const total = (key) => HELD_OUT.reduce((sum, row) => sum + row[key], 0);
assert.equal(total("runners"), SPREAD["half-marathon>marathon"].n);
assert.ok(total("half") / total("runners") >= 0.5 && total("most") / total("runners") >= 0.8);

// The whole input range. A faster race never predicts a slower one, a longer
// race is never at a faster pace, more miles never slow the marathon, and
// every range holds its prediction.
let checked = 0;
for (const from of ids) {
  const first = Math.ceil(milesOf(from) * PACE_LIMITS.fast);
  const last = Math.floor(milesOf(from) * PACE_LIMITS.slow);
  const step = Math.max(1, Math.round((last - first) / 1500));
  for (const week of [0, 10, 20, 30, 45, 70, 100, 150]) {
    let before = null;
    for (let time = first; time <= last; time += step) {
      const all = ids.map((to) => predictRace(from, time, to, week));
      for (const [i, row] of all.entries()) {
        const label = `${from} ${clockTime(time)}, ${week} miles, to ${row.id}`;
        assert.ok(Number.isFinite(row.seconds) && row.seconds > 0, label);
        assert.ok(row.most[0] <= row.half[0] && row.half[0] <= row.seconds, `${label}: low ends`);
        assert.ok(row.seconds <= row.half[1] && row.half[1] <= row.most[1], `${label}: high ends`);
        if (i) {
          assert.ok(row.seconds > all[i - 1].seconds, `${label}: longer but quicker`);
          assert.ok(row.seconds / row.miles >= all[i - 1].seconds / all[i - 1].miles - 1e-9, `${label}: longer at a faster pace`);
        }
        if (before) {
          assert.ok(row.seconds > before[i].seconds, `${label}: slower race, faster prediction`);
          for (const [now, then] of [[row.half, before[i].half], [row.most, before[i].most]]) {
            assert.ok(now[0] > then[0] && now[1] > then[1], `${label}: slower race, faster range`);
          }
        }
        checked++;
      }
      before = all;
    }
  }
  for (let time = first; time <= last; time += step * 20) {
    let slower = Infinity;
    for (let week = 0; week <= 150; week += 5) {
      const { seconds } = predictRace(from, time, "marathon", week);
      assert.ok(seconds <= slower, `${from} ${clockTime(time)}: ${week} miles a week is slower than fewer`);
      slower = seconds;
    }
  }
}

// One number for any distance: the same as the predictor where they overlap,
// and in order everywhere else, custom distances included.
const targets = [0.25, 1, ...ids.map(milesOf), raceMiles["15k"], 20, raceMiles["50k"], 50].sort((a, b) => a - b);
for (const from of ids) for (const pace of [270, 400, 550, 750, 1100]) {
  const time = milesOf(from) * pace;
  for (const to of ids) {
    assert.ok(Math.abs(equivalentTime(milesOf(from), time, milesOf(to)) - predictRace(from, time, to).seconds) < 0.01, `${from} to ${to}`);
  }
}
for (const from of [0.25, 1, 4, 8, 13.1, 20, 26.2, 31, 100]) for (const pace of [300, 550, 900]) {
  const row = targets.filter((miles) => Math.abs(miles - from) > 0.05).map((miles) => ({ miles, time: equivalentTime(from, from * pace, miles) }));
  for (let i = 1; i < row.length; i++) {
    assert.ok(row[i].time > row[i - 1].time, `${from} miles to ${row[i].miles}: longer but quicker`);
    assert.ok(row[i].time / row[i].miles >= row[i - 1].time / row[i - 1].miles - 1e-9, `${from} miles to ${row[i].miles}: longer at a faster pace`);
  }
}

assert.equal(rangeText([3077, 3284]), "51:10 to 54:50");
assert.equal(rangeText([15505, 16672]), "4:18 to 4:38");
assert.equal(rangeText([3480, 3700]), "58:00 to 1:02:00");
assert.equal(rangeText([10800, 12000]), "3:00 to 3:20");

// Zone 2. The first six are published marathon times for a VO2max (rundida.com).
for (const [fitness, time] of [[35, "4:16:06"], [40, "3:49:37"], [45, "3:28:16"], [50, "3:10:40"], [55, "2:55:55"], [60, "2:43:22"]]) {
  assert.ok(Math.abs(raceFitness(raceMiles.marathon, secs(time)) - fitness) < 0.01, `fitness ${fitness}`);
}
const five = raceMiles["5k"];
const easy = zone2Pace(five, 1500, "norway");
near(easy.fast, "9:57", "zone 2 fast end, Norwegian scale");
near(easy.start, "10:59", "zone 2 start, Norwegian scale");
near(easy.slow, "12:17", "zone 2 slow end, Norwegian scale");
near(zone2Pace(five, 1500, "watch").fast, "13:03", "zone 2 fast end, watch scale");
assert.equal(zone2Pace(five, 1800, "watch"), null);
assert.equal(zone2Pace(five, 2400, "norway"), null);
assert.deepEqual(heartRange(maxHeartRate(40), "watch"), [108, 126]);
assert.deepEqual(heartRange(maxHeartRate(40), "norway"), [130, 148]);
for (const id of ids) for (const scale of ["watch", "norway"]) {
  let before = null;
  for (let pace = PACE_LIMITS.fast; pace <= PACE_LIMITS.slow; pace += 1) {
    const zone = zone2Pace(milesOf(id), milesOf(id) * pace, scale);
    if (!zone) { before = "walk"; continue; }
    assert.notEqual(before, "walk", `${scale}, ${id} at ${pace}: running again after a walk`);
    assert.ok(zone.fast < zone.start && zone.start <= zone.slow && zone.slow <= 900, `${scale}, ${id} at ${pace}: order`);
    assert.ok(zone.fast > pace, `${scale}, ${id} at ${pace}: zone 2 faster than the race`);
    if (scale === "norway") {
      const watch = zone2Pace(milesOf(id), milesOf(id) * pace, "watch");
      assert.ok(!watch || watch.fast > zone.fast, `${id} at ${pace}: the watch range should be the slower one`);
    }
    if (before) assert.ok(zone.fast > before.fast && zone.start >= before.start && zone.slow >= before.slow, `${scale}, ${id} at ${pace}: slower race, faster zone 2`);
    before = zone;
  }
}
console.log(`Race predictor and zone 2: all checks passed (${checked.toLocaleString("en-US")} predictions).`);
