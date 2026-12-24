/*
 * The clothing rules (lib/outfit.ts), every setup the tool allows.
 *   node scripts/check-outfit.mjs
 * No database and no network.
 */
import assert from "node:assert/strict";
import { DEFAULTS, EFFORTS, FEELS, SKIES, changeWords, choicesQuery, degrees, dewPoint, heatIndex, notesFor, outfitFor, outfitWords, readChoices, windChill } from "../lib/outfit.ts";

const wear = (input) => {
  const o = outfitFor(input);
  return Object.fromEntries(o.parts.map((p) => [p.part, p.item.label]));
};

// The examples the rules were agreed on: dry, 6 mph, easy and typical unless it says otherwise.
const cold = { Legs: "Lined tights", Hands: "Insulated mittens", Head: "Warm beanie", Top: "Thermal base and a warm midlayer + wind shell" };
const EXAMPLES = [
  [{ temp: 10 }, cold],
  [{ temp: 20 }, cold],
  [{ temp: 25 }, { Top: "Thermal long sleeve + wind shell", Legs: "Lined tights", Hands: "Running gloves", Head: "Warm beanie" }],
  [{ temp: 30 }, { Top: "Thermal long sleeve", Legs: "Full tights", Hands: "Running gloves", Head: "Warm beanie" }],
  [{ temp: 40 }, { Top: "Light long sleeve", Legs: "Full tights", Hands: "Thin liners", Head: "Ear band" }],
  [{ temp: 45 }, { Top: "Light long sleeve", Legs: "Cropped tights or shorts", Hands: "Thin liners", Head: "Light cap or visor" }],
  [{ temp: 50 }, { Top: "Light long sleeve", Legs: "Running shorts", Hands: "Skip the gloves", Head: "Light cap or visor" }],
  [{ temp: 60 }, { Top: "Short sleeve tee", Legs: "Running shorts", Hands: "Skip the gloves" }],
  [{ temp: 70 }, { Top: "Light singlet", Legs: "Running shorts" }],
  [{ temp: 40, wind: 20 }, { Top: "Thermal long sleeve + wind shell", Legs: "Full tights", Hands: "Running gloves", Head: "Ear band" }],
  [{ temp: 50, sky: "Rain" }, { Top: "Light long sleeve + packable rain shell", Legs: "Cropped tights or shorts", Hands: "Thin liners", Head: "Brimmed cap" }],
  [{ temp: 30, sky: "Snow", feel: "I run cold" }, { ...cold, Top: "Thermal base and a warm midlayer + packable rain shell" }],
  [{ temp: 55, wind: 14, effort: "Hard", feel: "I run hot" }, { Top: "Light singlet", Legs: "Running shorts", Hands: "Skip the gloves" }]
];
for (const [input, want] of EXAMPLES) {
  const got = wear({ wind: 6, ...input });
  for (const [part, label] of Object.entries(want)) assert.equal(got[part], label, `${JSON.stringify(input)} ${part}`);
}

// Warmer clothes come first in each list, so an index that rises means lighter.
const ORDER = {
  Top: ["Thermal base and a warm midlayer", "Thermal long sleeve", "Light long sleeve", "Short sleeve tee", "Light singlet"],
  Legs: ["Lined tights", "Full tights", "Cropped tights or shorts", "Running shorts"],
  Hands: ["Insulated mittens", "Running gloves", "Thin liners", "Skip the gloves"],
  Head: ["Warm beanie", "Ear band", "Light cap or visor", "Brimmed cap"]
};
const rank = (o, part) => ORDER[part].indexOf((o[part] ?? "").split(" + ")[0]);
const PARTS = ["Head", "Neck and face", "Top", "Legs", "Hands", "Feet"];
const changed = (a, b) => PARTS.filter((p) => a[p] !== b[p]).length;

let setups = 0, worstTemp = 0, worstWind = 0;
for (const sky of SKIES) for (const effort of EFFORTS) for (const feel of FEELS) {
  let below = [];
  for (let temp = -22; temp <= 113; temp += 1) {
    const row = [];
    for (let wind = 0; wind <= 40; wind += 1) {
      const c = { ...DEFAULTS, temp, wind, sky, effort, feel };
      const o = outfitFor(c), w = wear(c), notes = notesFor(c).map((n) => n.text).join(" "), tones = notesFor(c).map((n) => n.tone);
      const where = `${temp}F ${wind}mph ${sky} ${effort} ${feel}`;
      setups += 1;
      row.push(w);
      assert.ok(!/tee|singlet/i.test(w.Top) || !/wind shell/.test(w.Top), `${where}: a wind shell over ${w.Top}`);
      assert.ok(!/singlet/i.test(w.Top) || !o.shell, `${where}: a shell over a singlet`);
      assert.ok(!(o.sky === "Snow" && temp > 40) && !(o.sky === "Rain" && temp < 25), `${where}: weather that can't happen`);
      if (windChill(temp, wind) < 20) assert.ok(w["Neck and face"], `${where}: nothing for the neck`);
      if (windChill(temp, wind) < 0) { assert.match(w["Neck and face"], /nose/, `${where}: nothing for the face`); assert.ok(notes.length, `${where}: no warning`); }
      if (windChill(temp, wind) <= -19) { assert.equal(tones[0], "stop", where); assert.match(notes, /freeze in 30 minutes/, where); }
      if (o.sky === "Snow") assert.match(notes, /shoes with grip/, where);
      if (o.sky === "Rain" && temp <= 34) assert.match(notes, /ice/, where);
      if (temp >= 90) assert.match(notes, /Heat index/, where);
      if (wind > 0) worstWind = Math.max(worstWind, changed(row[wind - 1], w));
      if (below[wind]) {
        const n = changed(below[wind], w);
        worstTemp = Math.max(worstTemp, n);
        assert.ok(n <= 2, `${where}: one degree changes ${n} parts`);
        for (const part of Object.keys(ORDER)) if (w[part] !== "Brimmed cap") assert.ok(rank(w, part) >= rank(below[wind], part), `${where}: warmer ${part} in warmer weather`);
      }
    }
    below = row;
  }
}
assert.ok(worstWind <= 2, `one mph changes ${worstWind} parts`);

// weather.gov/safety/cold-wind-chill-chart works this example: 0°F with a 15 mph wind is -19°F.
assert.equal(Math.round(windChill(0, 15)), -19);
assert.equal(Math.round(windChill(55, 20)), 55);
assert.ok(Math.abs(heatIndex(86, 70) - 95) <= 1.3);
assert.equal(heatIndex(79, 90), 79);
assert.equal(Math.round(dewPoint(80, 100)), 80);
assert.ok(notesFor({ ...DEFAULTS, temp: 75, humidity: 85 }).some((n) => /Muggy/.test(n.text)));
assert.ok(!notesFor({ ...DEFAULTS, temp: 75, humidity: 40 }).length);

// Words for the hero and the sections.
assert.equal(outfitWords(outfitFor({ temp: 40, wind: 6 })), "a light long sleeve, full tights, thin glove liners and an ear band");
assert.equal(outfitWords(outfitFor({ temp: 60, wind: 6 })), "a short sleeve tee and running shorts");
assert.equal(changeWords(outfitFor({ temp: 60, wind: 6 }), outfitFor({ temp: 60, wind: 6 })), "");
assert.equal(degrees(32, true), "0°C");
assert.equal(degrees(31.6, true), "0°C");

// The address brings the same outfit back, in both units.
for (const metric of [false, true]) for (const temp of [-22, 14, 40, 59, 85]) for (const wind of [0, 6, 23]) for (const sky of SKIES) {
  const c = { temp, wind, sky, effort: "Hard", feel: "I run cold", dark: true, humidity: 80 };
  const back = { ...DEFAULTS, ...readChoices(new URLSearchParams(choicesQuery(c, metric))) };
  assert.equal(back.metric ?? false, metric);
  assert.equal(degrees(back.temp, metric), degrees(temp, metric));
  assert.deepEqual([back.sky, back.effort, back.dark], [sky, "Hard", true]);
  assert.ok(!/feel|cold/.test(choicesQuery(c, metric)), "how warm someone runs must stay out of the address");
  assert.ok(Math.abs(back.wind - wind) < 0.5);
}
assert.equal(choicesQuery(DEFAULTS, false), "t=50");
assert.equal(choicesQuery({ ...DEFAULTS, temp: 31, sky: "Snow", effort: "Hard" }, true, false), "u=c&effort=hard");
assert.deepEqual(readChoices(new URLSearchParams("t=999&wind=-4&sky=hail&effort=&feel=cold&u=k&humidity=")), { temp: 113, wind: 0 });
assert.deepEqual(readChoices(new URLSearchParams("t=&wind=abc")), {});

console.log(`Clothing rules: ${setups} setups checked. The most that changes in one degree is ${worstTemp} parts, in one mph ${worstWind}.`);
