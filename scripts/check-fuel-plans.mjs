// Node 22.15+ with --experimental-strip-types. No services or writes.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Resolve the app's extensionless local TypeScript import in standalone Node.
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "./pace-band" ? "./pace-band.ts" : specifier, context);
  }
});
const {
  planFuel, picksFor, exceedsCaffeineLimit, packingCost, CAFFEINE_MAX, MAX_DOSE, MAX_LITRES_PER_HOUR, BOTTLE_ML, NO_FUEL_UNDER,
  RACE_DEFS, caffeinatedPartner, findRaceDef, isPlannable, partsFor, partsText, pickCount, plausibleFinish, rateText, scheduleText
} = await import("../lib/fueling.ts");
const { waterMlFor } = await import("../lib/content/fuel-water.ts");
const { clearGaps, compareLead, costPer25 } = await import("../lib/content/fuel-compare.ts");
const base = { type: "gel", key: "base", display: "Base", carbs: 25, sodiumMg: 10, caffeineMg: 0, calories: 100, priceUsd: 2 };
const late = { ...base, key: "late", display: "Late", caffeineMg: 100, priceUsd: 3 };
const race = { minutes: 240, miles: 26.219 };

assert.equal(exceedsCaffeineLimit({ totalCaffeine: CAFFEINE_MAX }), false);
assert.equal(exceedsCaffeineLimit({ totalCaffeine: CAFFEINE_MAX + 1 }), true);
const direct = planFuel({ ...race, product: late });
assert.ok(exceedsCaffeineLimit(direct));
const mixed = planFuel({ ...race, product: base, late });
assert.ok(!exceedsCaffeineLimit(mixed));
assert.equal(mixed.totalCaffeine, 200);
assert.equal(mixed.servings.at(-1).product, late);
assert.equal(mixed.spare, 1);
assert.equal(packingCost(mixed), mixed.pack * 2 + 2);
assert.equal(planFuel({ ...race, product: base, late: { ...late, caffeineMg: 350 } }).totalCaffeine, 0);
assert.equal(picksFor({ ...race, products: [late], defaultKey: late.key }).length, 0);

for (const minutes of [30, 59, 60, 74, 75, 120, 150, 240, 480, 660]) {
  for (const gut of ["light", "standard", "trained"]) {
    const picks = picksFor({ ...race, minutes, gut, products: [late, base], defaultKey: late.key });
    for (const pick of picks) {
      const { plan } = pick;
      assert.equal(plan.product.caffeineMg, 0);
      assert.ok(!exceedsCaffeineLimit(plan));
      assert.equal(plan.used + plan.spare, plan.pack);
      // The card for the caffeine pick states the amount.
      if (pick.id === "caffeine") assert.ok(pickCount(pick).includes(`${plan.totalCaffeine}mg`));
    }
  }
}

/* ---- Every product in the catalog, every race, stomach and minute ---- */
const products = JSON.parse(readFileSync(new URL("../data/fuel-catalog.json", import.meta.url), "utf8"))
  .map((row) => ({
    key: row.item_key, brand: row.brand, name: row.name, display: `${row.brand} ${row.name}`, type: row.product_type,
    carbs: Number(row.carbs_g) || 0, caffeineMg: Number(row.caffeine_mg) || 0, sodiumMg: Number(row.sodium_mg) || 0,
    calories: Number(row.calories) || 0, flavors: [], priceUsd: row.price_usd ?? undefined,
    waterMl: row.product_type === "drink" ? waterMlFor(row.item_key, row.serving_size, row.notes) : undefined
  }))
  .filter(isPlannable);
assert.ok(products.length > 100, "the fuel catalog should load");
const volume = (key) => products.find((p) => p.key === key)?.waterMl;
assert.equal(volume("maurten-drink-mix-320"), 500);
assert.equal(volume("gatorade-endurance-formula"), 355);
assert.equal(volume("infinit-hydrate"), 473);

const badText = /\b0 minutes|every 0|undefined|NaN|\b1 (gels|bottles|bars|servings)\b/;
let plans = 0;
for (const def of RACE_DEFS) {
  for (const gut of ["light", "standard", "trained"]) {
    for (const product of products) {
      const partner = product.caffeineMg ? undefined : caffeinatedPartner(product, products);
      let last;
      for (let minutes = def.min; minutes <= def.max; minutes++) {
        const plan = planFuel({ minutes, miles: def.miles, product, gut });
        const at = `${def.slug} ${minutes} min, ${gut}, ${product.key}`;
        plans++;
        const times = plan.servings.map((s) => s.at);

        // One minute never moves the count by two, in packets or in goes.
        // (A bottle taken in two halves starts as two goes at 60 minutes.)
        if (last) {
          assert.ok(Math.abs(plan.used - last.used) < 2, `${at}: ${last.used} to ${plan.used} packets`);
          if (minutes > NO_FUEL_UNDER) assert.ok(Math.abs(times.length - last.servings.length) < 2, `${at}: ${last.servings.length} to ${times.length} goes`);
        }
        last = plan;

        // No fuel under an hour, and the text says so.
        assert.equal(times.length === 0, minutes < NO_FUEL_UNDER, at);
        const text = [scheduleText(plan), rateText(plan), partsText(plan)].join(" ");
        assert.ok(!badText.test(text), `${at}: ${text}`);
        if (!times.length) {
          assert.equal(rateText(plan), "", at);
          continue;
        }

        // Timing: first at 20 to 30 minutes, in order, at least 12 apart, none in the last 15.
        assert.ok(times[0] >= 20 && times[0] <= 30, `${at}: first at ${times[0]}`);
        assert.ok(times.at(-1) <= minutes - 15, `${at}: last at ${times.at(-1)}`);
        assert.ok(times.every((t, i) => !i || t - times[i - 1] >= 12), at);

        // Doses, and packets that add up to them.
        assert.ok(plan.servings.every((s) => s.product.carbs <= MAX_DOSE + 1e-9), `${at}: dose over ${MAX_DOSE}g`);
        assert.equal(plan.used, Math.ceil(times.length / plan.parts), at);
        assert.equal(plan.packs.reduce((n, { count }) => n + count, 0), plan.pack, at);

        // The stated rate is what the timeline gives.
        const carbs = (times.length * product.carbs) / plan.parts;
        assert.ok(Math.abs(plan.carbsPerHour - carbs / (minutes / 60)) <= 0.5 + 1e-6, at);
        assert.ok(Math.abs(plan.totalCarbs - carbs) <= 0.5 + 1e-6, at);
        assert.ok(rateText(plan).includes(`about ${plan.carbsPerHour}g`), at);
        assert.ok(plan.carbsPerHour <= Math.min(90, plan.target + 5) || plan.need === "optional", `${at}: ${plan.carbsPerHour}g against an aim of ${plan.target}g`);

        // Drinks stay inside the usual range.
        const litres = product.type === "drink" ? (times.length * (product.waterMl ?? BOTTLE_ML)) / plan.parts / 1000 / (minutes / 60) : 0;
        assert.ok(litres <= MAX_LITRES_PER_HOUR + 1e-9, `${at}: ${litres.toFixed(2)} L an hour`);
        assert.ok(Math.abs(plan.litresPerHour - litres) < 1e-9, at);

        if (partner && minutes % 15 === 0) {
          const swapped = planFuel({ minutes, miles: def.miles, product, gut, late: partner });
          assert.deepEqual(swapped.servings.map((s) => s.at), times, at);
          assert.ok(swapped.servings.every((s) => s.product.carbs <= MAX_DOSE + 1e-9), at);
          assert.ok(swapped.totalCaffeine > 0 && !exceedsCaffeineLimit(swapped), at);
          assert.equal(swapped.packs.reduce((n, { count }) => n + count, 0), swapped.pack, at);
        }
      }
    }
  }
}

/* ---- Counts the guides quote: change these only together with the guide ---- */
const gu = products.find((p) => p.key === "gu-original-energy-gel");
const count = (slug, minutes) => planFuel({ minutes, miles: findRaceDef(slug).miles, product: gu }).used;
for (const [minutes, gels] of [[75, 1], [76, 2], [90, 2], [105, 2], [110, 3], [115, 3], [120, 4], [135, 4], [150, 6]]) {
  assert.equal(count("half-marathon", minutes), gels, `half in ${minutes} min`);
}
for (const [minutes, gels] of [[180, 7], [210, 9], [240, 10], [270, 12], [300, 13], [360, 13]]) {
  assert.equal(count("marathon", minutes), gels, `marathon in ${minutes} min`);
}

/* ---- Big packets ---- */
const pouch = planFuel({ ...race, product: { ...base, carbs: 90 } });
assert.equal(partsFor({ ...base, carbs: 30 }), 1);
assert.equal(pouch.parts, 3);
assert.ok(pouch.servings[0].at <= 30);
assert.equal(pouch.servings[0].product.display, "1/3 Base");
assert.match(scheduleText(pouch), /a third of a gel every \d+ minutes/);

/* ---- Finish times from a link ---- */
const marathon = findRaceDef("marathon").miles;
assert.equal(plausibleFinish(5, marathon), false);
assert.equal(plausibleFinish(120, marathon), true);
assert.equal(plausibleFinish(600, marathon), true);
assert.equal(plausibleFinish(72 * 60, 3.1), false);

/* ---- Compare pages: lead with a real gap or none ---- */
for (const [i, a] of products.entries()) {
  for (const b of products.slice(i + 1)) {
    const lead = compareLead(a, b);
    const gaps = clearGaps(a, b);
    const pair = `${a.key} vs ${b.key}: ${lead}`;
    assert.ok(!/undefined|NaN|\$0\.00/.test(lead), pair);
    assert.equal(/ close[.]/.test(lead), !gaps.cheaper && !gaps.bigger && !gaps.caffeine, pair);
    if (/sodium/.test(lead)) assert.ok(Math.abs(a.sodiumMg - b.sodiumMg) >= 100, pair);
    if (gaps.cheaper) assert.ok(lead.startsWith("Cheaper for the same carbs"), pair);
    assert.ok(!gaps.cheaper || Math.max(costPer25(a), costPer25(b)) / Math.min(costPer25(a), costPer25(b)) >= 1.2, pair);
  }
}
console.log(`Fuel plans passed: ${plans} plans over ${products.length} products (jumps, doses, drink limit, stated rate, text), caffeine limits, packing costs, linked times and compare leads.`);
