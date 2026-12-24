// Run with node scripts/check-shoe-finder.cjs. No Supabase credentials needed.
// Runs the Shoe Finder over every answer set and checks each rule its page
// states, then a table of /shoes searches with what each should bring up.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (mod, file) => {
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  });
  mod._compile(compiled.outputText, file);
};
const { runFinder, FINDER_BUDGETS, answersFromParams, answersToQuery, isOldPick, sameRide } = require("../lib/shoe-finder");
const { applyFilters, EMPTY_FILTERS, filterShoes, filtersFromParams, toQuery } = require("../lib/shoe-filters");
const { hasRoomyToes, isFast, isStability } = require("../lib/shoe-search");
const { markSuperseded, toShoeCard } = require("../lib/shoe-catalog");
const { shoeSource, wideSizes } = require("../lib/shoe-sources");
const { versionFamily } = require("../lib/shoe-utils");
const catalog = require("../data/shoe-models-authored.json");
const today = new Date().toISOString().slice(0, 10);
const shoes = markSuperseded(catalog.filter(row => !row.release_date || row.release_date <= today).map(toShoeCard));

/* ---- the Finder, every answer set ---- */
const RUNS = ["daily_trainer", "long_run", "race_day", "speed_work", "recovery_runs"];
const FEELS = ["soft", "balanced", "fast"];
const FEET = ["none", "support", "wide", "toes"];
const CUSHION = { soft: "maximum", balanced: "moderate" };
const number = (text, pattern) => Number(text.match(pattern)?.[1]);
let tested = 0, varied = 0, short = 0;
const brands = {};
for (const feet of FEET)
  for (const run of RUNS)
    for (const feel of FEELS)
      for (const budget of [0, ...FINDER_BUDGETS]) {
        const answers = { run, feel, feet, budget };
        const say = JSON.stringify(answers);
        const result = runFinder(shoes, answers);
        const picks = result.picks.map(pick => pick.shoe);
        const [top] = picks;
        tested++;
        if (result.loosened) varied++;
        if (picks.length < 3) short++;
        assert.ok(picks.length > 0 && picks.length <= 3, say);
        assert.deepEqual(answersFromParams(Object.fromEntries(new URLSearchParams(answersToQuery(answers)))), answers);

        // "See all matches" opens the pool the picks came from.
        const query = new URL(result.gridHref, "https://example.org").searchParams;
        const grid = applyFilters(shoes, filtersFromParams(Object.fromEntries(query)));
        assert.equal(grid.length, result.total, say);

        // One version per model, and the current one when it is in the pool.
        assert.equal(new Set(picks.map(shoe => `${shoe.brand}|${versionFamily(shoe.name)}`)).size, picks.length, say);
        // An old shoe leads only when no current one fits as well.
        const near = shoe => !CUSHION[feel] || !result.loosened ? 0 : Math.abs(
          ["minimal", "moderate", "maximum"].indexOf(shoe.cushion) - ["minimal", "moderate", "maximum"].indexOf(CUSHION[feel]));
        if (isOldPick(top)) assert.ok(!grid.some(shoe => !isOldPick(shoe) && near(shoe) <= near(top)), `${say}: ${top.name} leads over a current shoe`);
        // A shoe hardly anybody buys now is never a filler pick.
        const faded = shoe => !shoe.popularity && !shoe.superseded && isOldPick(shoe);
        if (!faded(top)) assert.ok(!picks.some(faded), `${say}: ${picks.map(shoe => shoe.name).join(", ")}`);
        // The next budget is offered only when it brings something in.
        if (result.raise) {
          assert.ok(!result.raise.budget || result.raise.budget > budget, say);
          assert.ok(result.raise.from === 0 || result.raise.from > budget || result.loosened, say);
        }

        const reasons = new Set();
        result.picks.forEach(({ shoe, reason, badge }, i) => {
          const at = `${say} #${i + 1} ${shoe.name}: ${reason}`;
          (brands[feet] ??= {})[shoe.brand] = (brands[feet][shoe.brand] ?? 0) + 1;
          assert.ok(!reasons.has(reason), `said twice: ${at}`);
          reasons.add(reason);
          assert.ok(reason.length <= 240, `too long: ${at}`);
          assert.ok(!/[\u2013\u2014!]|undefined|null|NaN/.test(reason), at);
          assert.ok(!/calves|calf|injur|pain/i.test(reason), at);

          // The shoe fits the answers, or the page says what gave way.
          assert.ok(grid.includes(shoe), at);
          // Support for race day, or a cheap one for long runs, may not exist: then the page says so and shows the nearest kind.
          const stoodIn = /^No (racing|support) shoe we list/.test(result.loosened ?? "") && { race_day: "speed_work", long_run: "daily_trainer" }[run];
          assert.ok(shoe.uses.includes(stoodIn || run), at);
          if (stoodIn) assert.ok(feet === "support" && !shoes.some(s => s.uses.includes(run) && s.support !== "neutral" && (!budget || (s.price > 0 && s.price <= budget))), at);
          if (budget) assert.ok(shoe.price > 0 && shoe.price <= budget, at);
          if (feet === "support") {
            assert.notEqual(shoe.support, "neutral", at);
            assert.match(reason, /support|stability/i, at);
          }
          if (CUSHION[feel] && shoe.cushion !== CUSHION[feel]) assert.match(result.loosened ?? "", /the feel varies/i, at);
          if (feel === "fast" && !isFast(shoe)) assert.match(result.loosened ?? "", /the feel varies/i, at);

          // Room: which kind it is, from what we hold.
          if (feet === "wide" && !shoe.wideOption) assert.match(result.loosened ?? "", /toe box we rate wide/, at);
          if (feet === "toes" && !hasRoomyToes(shoe)) assert.match(result.loosened ?? "", /come in wide sizes/, at);
          if (feet === "wide" || feet === "toes") assert.match(reason, /in wide|we rate its toe box|come in (2E|4E|D|wide|extra wide)\b/i, at);
          if (/we rate its toe box/i.test(reason)) assert.ok(hasRoomyToes(shoe), at);
          if (/in wide|come in (2E|4E|D|wide|extra wide)\b/i.test(reason)) assert.ok(wideSizes(shoe.id), at);
          assert.ok(!/one width|standard width|not made|only comes/i.test(reason + (result.loosened ?? "")), at);

          // A stability shoe is never slipped in without its name.
          if (feet !== "support" && isStability(shoe)) assert.match(reason, /stability shoe/, at);

          // Every number and comparison is the one in the data.
          if (/same kind of ride/.test(reason)) assert.ok(sameRide(shoe, top), at);
          if (/less than the top pick[.,]/.test(reason) && /^\$|\. \$/.test(reason)) assert.equal(number(reason, /\$(\d+) less/), top.price - shoe.price, at);
          if (/mm drop, /.test(reason)) {
            const gap = Math.round((shoe.drop - top.drop) * 10) / 10;
            assert.equal(number(reason, /([\d.]+) mm drop, /), shoe.drop, at);
            assert.equal(number(reason, /drop, ([\d.]+) mm/), Math.abs(gap), at);
            assert.match(reason, gap > 0 ? /mm more than the top pick/ : /mm less than the top pick/, at);
          }
          if (i && Math.abs(shoe.drop - top.drop) >= 4) assert.match(reason, /switch gradually/, at);
          if (shoe.drop === 0) assert.match(reason, /Zero drop/, at);
          if (/lightest of these/.test(reason)) assert.ok(picks.every(other => other === shoe || other.weight > shoe.weight), at);
          if (/tallest heel of these/.test(reason)) assert.ok(picks.every(other => other === shoe || other.stack < shoe.stack), at);
          if (/Light at/.test(reason)) assert.ok(shoe.weight <= 8.5, at);
          if (/made for/.test(reason)) assert.equal(shoe.uses[0], stoodIn || run, at);
          if (badge === "Lowest price") assert.ok(picks.every(other => other === shoe || other.price > shoe.price), at);
          if (isOldPick(shoe)) assert.match(reason, /sizes may be limited/, at);
        });

        // Two of a brand only when no other brand's shoe is as good a fit and
        // at least half as popular (checked here without the ranking's help).
        if (new Set(picks.map(shoe => shoe.brand)).size === 1 && picks.length === 3)
          assert.ok(!grid.some(shoe => shoe.brand !== top.brand && !isOldPick(shoe) && isStability(shoe) === isStability(top) &&
            shoe.uses[0] === top.uses[0] && near(shoe) === near(top) && shoe.popularity >= top.popularity), `${say}: three of ${top.brand}`);
      }
assert.equal(tested, 240);

// The old "More room" link still opens, on wide sizes. Junk is ignored.
assert.equal(answersFromParams({ feet: "wide" }).feet, "wide");
assert.deepEqual(answersFromParams({ run: "x", feel: "1", feet: "constructor", budget: "7" }), { run: "", feel: "", feet: "", budget: 0 });

const one = shoes.find(s => s.id === "brooks-launch-12");
const scenario = { run: "speed_work", feel: "fast", feet: "support", budget: 130 };
assert.equal(runFinder([one], scenario).total, 0);
assert.equal(runFinder([{ ...one, support: "mild", price: 131 }], scenario).raise.budget, 160);
assert.equal(runFinder([{ ...one, support: "mild", price: 0 }], scenario).total, 0);

/* ---- width sizes: every row has a page and a date, and names a real shoe ---- */
const checked = shoes.filter(shoe => shoe.wide);
for (const row of catalog) {
  const widths = shoeSource(row.item_key)?.widths;
  assert.equal(Boolean(shoeSource(row.item_key)?.wideOption), Boolean(wideSizes(row.item_key)), row.item_key);
  if (!widths) continue;
  assert.match(widths.url, /^https:\/\//, row.item_key);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(widths.read) && widths.read <= today, row.item_key);
  assert.ok(widths.men?.length || widths.women?.length, row.item_key);
}

/* ---- filters in the address ---- */
assert.equal(filtersFromParams({ wide: "1" }).wide, "either");
assert.equal(filtersFromParams({ wide: "constructor" }).wide, "");
assert.ok(applyFilters(shoes, filtersFromParams({ brand: "hoka" })).length > 5);
for (const wide of ["", "sizes", "toes", "either"]) {
  const filters = { ...EMPTY_FILTERS, q: "ghost 18 ", use: "long_run", fast: true, wide, max: 130, brand: "New Balance", sort: "newest" };
  assert.deepEqual(filtersFromParams(Object.fromEntries(new URLSearchParams(toQuery(filters)))), filters);
}
const either = applyFilters(shoes, filtersFromParams({ wide: "1" }));
assert.ok(either.every(shoe => shoe.wideOption || hasRoomyToes(shoe)) && either.some(shoe => !shoe.wideOption) && either.some(shoe => !hasRoomyToes(shoe)));

/* ---- searches: [what is typed, what comes up, what the page says about it] ---- */
const brand = name => list => list.length > 5 && list.every(shoe => shoe.brand === name);
const first = (...ids) => list => ids.every((id, i) => list[i]?.id === id);
const only = (...ids) => list => list.length === ids.length && ids.every(id => list.some(shoe => shoe.id === id));
const none = list => !list.length;
const all = test => list => list.length > 5 && list.every(test);
const SEARCHES = [
  // Names, as before.
  ["ghost18", only("brooks-ghost-18")],
  ["880v15", only("new-balance-fresh-foam-x-880-v15")],
  ["alphafly4", only("nike-alphafly-4")],
  ["gt-1000 15", only("asics-gt-1000-15")],
  ["kayano 33", only("asics-gel-kayano-33")],
  ["run swift", only("nike-run-swift-3")],
  ["Fast R", list => list.length > 1 && list.every(shoe => /Fast-R/.test(shoe.name))],
  ["cloud monster", list => list.length > 2 && list.every(shoe => /Cloudmonster/.test(shoe.name))],
  // Filler words, men's and women's, brands.
  ["hoka running shoes", brand("Hoka")],
  ["brooks shoes", brand("Brooks")],
  ["women's ghost 18", only("brooks-ghost-18")],
  ["women\u2019s ghost 18", only("brooks-ghost-18")],
  ["ghost 18 mens size 10", only("brooks-ghost-18")],
  ["on", brand("On")],
  ["on running", brand("On")],
  ["on running shoes women", brand("On")],
  ["new balance", brand("New Balance")],
  ["nb 1080", first("new-balance-fresh-foam-x-1080-v15")],
  ["mens", list => list.length === shoes.length],
  // "Shoes" alone is everything, not Xero Shoes.
  ["shoes", list => list.length === shoes.length],
  ["xero shoes", list => list.length === 3 && list.every(shoe => shoe.brand === "Xero Shoes")],
  ["new shoes", list => list.length === shoes.length],
  ["cheap running shoes", all(shoe => shoe.price > 0 && shoe.price <= 100), /\$100 or less/],
  ["shoes under 100", list => list.length > 100 && list.every(shoe => shoe.price <= 100), /\$100 or less/],
  ["size 10 shoes", list => list.length === shoes.length],
  ["2026 shoes", list => list.length > 100],
  ["under 8 oz shoes", list => list.length > 100 && list.every(shoe => shoe.weight < 8), /under 8 oz/],
  // Half-typed words keep finding shoes.
  ["new bal", brand("New Balance")],
  ["hoka c", list => list.length > 1 && list.every(shoe => /^Hoka C/.test(shoe.name))],
  ["ghost 1", list => list[0].id === "brooks-ghost-18", null],
  // Filters in words.
  ["stability", all(isStability), /stability/],
  ["brooks stability", list => list.length > 1 && list.every(shoe => shoe.brand === "Brooks" && isStability(shoe)), /Brooks, stability/],
  // A kind of shoe, even though some shoes have it in their name.
  ["max cushion", list => new Set(list.map(shoe => shoe.brand)).size > 10 && list.every(shoe => shoe.cushion === "maximum"), /max cushion/],
  ["daily trainer", list => new Set(list.map(shoe => shoe.brand)).size > 10 && list.every(shoe => shoe.uses.includes("daily_trainer")), /daily miles/],
  ["zero drop", all(shoe => shoe.drop === 0), /zero drop/],
  ["altra zero drop", all(shoe => shoe.brand === "Altra" && shoe.drop === 0), /Altra, zero drop/],
  ["race day shoes", all(shoe => shoe.uses.includes("race_day")), /race day/],
  ["speed shoes", all(shoe => shoe.uses.includes("speed_work")), /speed work/],
  ["running shoes under $100", all(shoe => shoe.price > 0 && shoe.price <= 100), /\$100 or less/],
  ["wide toe box running shoes", all(hasRoomyToes), /toe box we rate wide/],
  // Wide: what we have checked, and never that a shoe isn't made in wide.
  ["hoka wide", list => list[0].id === "hoka-clifton-11" && list.every(shoe => shoe.brand === "Hoka" && (shoe.wideOption || hasRoomyToes(shoe))), /may come in wide too/],
  ["ghost 18 2e", only("brooks-ghost-18"), /wide sizes we have found/],
  ["new balance 1080 wide", list => list.length > 0 && list.every(shoe => /1080/.test(shoe.name)), /wide sizes we have found/],
  // A shoe with no wide size on record: the shoe still shows, and nothing says it isn't made in wide.
  ["alphafly 4 wide", only("nike-alphafly-4"), /haven\u2019t found wide sizes for these/],
  // One slip of the finger.
  ["gost 18", only("brooks-ghost-18"), /ghost 18/],
  ["addidas adizero", brand("Adidas"), /adidas adizero/],
  ["cilfton 11", only("hoka-clifton-11"), /clifton 11/],
  // A version or a kind we don't carry.
  ["clifton 5", first("hoka-clifton-11"), /We don\u2019t have the Clifton 5\. The newest one here is the Clifton 11\./],
  ["adrenaline 16", first("brooks-adrenaline-gts-26"), /We don\u2019t have the Adrenaline GTS 16\. The newest one here is the Adrenaline GTS 26\./],
  ["1080 v9", first("new-balance-fresh-foam-x-1080-v15"), /The newest one here is the Fresh Foam X 1080 v15\./],
  ["ghost 18 gtx", only("brooks-ghost-18"), /not the waterproof/],
  ["black hoka", brand("Hoka"), /Nothing here matches \u201cblack\u201d/],
  ["trail", none, /only list road/],
  ["trail running shoes", none, /only list road/],
  ["speedgoat 6", none, /only list road/],
  ["hoka trail shoes", brand("Hoka"), /only list road/],
  ["ghost 18 vs clifton 11", only("brooks-ghost-18", "hoka-clifton-11")],
  // Numbers that carry a unit, and widths before version numbers.
  ["4e", all(shoe => shoe.wideOption), /wide sizes we have found/],
  ["2e running shoes", all(shoe => shoe.wideOption), /wide sizes we have found/],
  ["brooks 2e", list => list.length > 0 && list.every(shoe => shoe.brand === "Brooks" && shoe.wideOption), /wide sizes/],
  ["under 8 oz", all(shoe => shoe.weight && shoe.weight < 8), /under 8 oz/],
  ["hoka under 9.5oz", list => list.length > 2 && list.every(shoe => shoe.brand === "Hoka" && shoe.weight < 9.5), /under 9\.5 oz/],
  ["10 mm drop", all(shoe => Math.abs(shoe.drop - 10) <= 0.5), /10 mm drop/],
  ["40mm stack", all(shoe => Math.abs(shoe.stack - 40) <= 0.5), /40 mm heel stack/],
  ["0 mm drop", all(shoe => shoe.drop === 0), /zero drop/],
  ["nike or hoka stability", list => list.some(shoe => shoe.brand === "Nike") && list.some(shoe => shoe.brand === "Hoka"), /For \u201choka stability\u201d: Hoka, stability/],
  ["zzzz", none]
];
for (const [q, expected, note] of SEARCHES) {
  const found = filterShoes(shoes, { ...EMPTY_FILTERS, q });
  const got = `"${q}" gave ${found.shoes.length}: ${found.shoes.slice(0, 4).map(shoe => shoe.name).join(", ")} | ${found.notes.join(" ")}`;
  assert.ok(expected(found.shoes), got);
  if (note) assert.match(found.notes.join(" "), note, got);
  else assert.equal(found.notes.length, 0, got);
}
// Every shoe is found by its own name, as the only or an exact match.
for (const shoe of shoes) assert.ok(filterShoes(shoes, { ...EMPTY_FILTERS, q: shoe.name }).shoes.some(found => found.id === shoe.id), shoe.name);

const share = Object.fromEntries(Object.entries(brands).map(([feet, count]) => {
  const total = Object.values(count).reduce((a, b) => a + b, 0);
  const two = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 2);
  return [feet, `${two.map(([name]) => name).join(" + ")} ${Math.round((two[0][1] + two[1][1]) / total * 100)}% of ${total}`];
}));
console.log({ tested, varied, short, searches: SEARCHES.length, models: shoes.length, wideChecked: checked.length, twoBiggestBrands: share, direct: shoes.filter(s => shoeSource(s.id)?.source).length });
