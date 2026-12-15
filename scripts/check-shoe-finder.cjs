// Run with node scripts/check-shoe-finder.cjs. No Supabase credentials needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (mod, file) => {
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  mod._compile(compiled.outputText, file);
};
const { runFinder, FINDER_BUDGETS } = require("../lib/shoe-finder");
const { applyFilters, filtersFromParams } = require("../lib/shoe-filters");
const { markSuperseded, toShoeCard } = require("../lib/shoe-catalog");
const { shoeSource } = require("../lib/shoe-sources");
const catalog = require("../data/shoe-models-authored.json");
const today = new Date().toISOString().slice(0, 10);
const shoes = markSuperseded(catalog.filter(row => !row.release_date || row.release_date <= today).map(toShoeCard));
let tested = 0, varied = 0, short = 0;
for (const run of ["daily_trainer", "long_run", "race_day", "speed_work", "recovery_runs"])
  for (const feel of ["soft", "balanced", "fast"])
    for (const feet of ["wide", "none", "support"])
      for (const budget of [0, ...FINDER_BUDGETS]) {
        const answers = { run, feel, feet, budget };
        const result = runFinder(shoes, answers);
        tested++;
        if (result.loosened) varied++;
        if (result.picks.length < 3) short++;
        assert.ok(result.picks.length > 0 && result.picks.length <= 3, JSON.stringify(answers));
        const query = new URL(result.gridHref, "https://example.org").searchParams;
        const grid = applyFilters(shoes, filtersFromParams(Object.fromEntries(query)));
        assert.equal(grid.length, result.total);
        for (const { shoe, reason } of result.picks) {
          assert.ok(grid.includes(shoe));
          assert.ok(shoe.uses.includes(run));
          if (budget) assert.ok(shoe.price > 0 && shoe.price <= budget);
          if (feet === "support") assert.notEqual(shoe.support, "neutral");
          if (feet === "wide") {
            assert.ok(["wide", "extra_wide"].includes(shoe.toeBox) || shoeSource(shoe.id)?.wideOption);
            if (shoe.wideOption) assert.match(reason, /Wide/);
          }
          if (!result.loosened && feel !== "fast") assert.equal(shoe.cushion, feel === "soft" ? "maximum" : "moderate");
        }
      }
assert.equal(tested, 180);
const one = shoes.find(s => s.id === "brooks-launch-12");
const scenario = { run: "speed_work", feel: "fast", feet: "support", budget: 130 };
assert.equal(runFinder([one], scenario).total, 0);
assert.equal(runFinder([{ ...one, support: "mild", price: 131 }], scenario).raise.budget, 160);
assert.equal(runFinder([{ ...one, support: "mild", price: 0 }], scenario).total, 0);
console.log({ tested, varied, short, models: shoes.length, direct: shoes.filter(s => shoeSource(s.id)?.source).length });
