// Node 22.15+ with --experimental-strip-types. No services or writes.
import { registerHooks } from "node:module";
import assert from "node:assert/strict";

// Resolve the app's extensionless local TypeScript import in standalone Node.
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "./pace-band" ? "./pace-band.ts" : specifier, context);
  }
});
const { planFuel, picksFor, exceedsCaffeineLimit, packingCost, CAFFEINE_MAX } = await import("../lib/fueling.ts");
const base = { type: "gel", key: "base", carbs: 25, sodiumMg: 10, caffeineMg: 0, priceUsd: 2 };
const late = { ...base, key: "late", caffeineMg: 100, priceUsd: 3 };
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
    for (const { plan } of picks) {
      assert.equal(plan.product.caffeineMg, 0);
      assert.ok(!exceedsCaffeineLimit(plan));
      assert.equal(plan.servings.length + plan.spare, plan.pack);
      assert.ok(plan.servings.every(({ at }, i, list) => at > 0 && at < minutes && (!i || at > list[i - 1].at)));
    }
  }
}
console.log("Fuel plan limits, manual selections, mixed schedules and packing costs passed.");
