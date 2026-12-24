/*
 * Audit the Shoe Finder, shoe lists and compare pages, Fuel Finder and pace
 * tools by running the site's own code over every input it accepts.
 *
 *   node scripts/dev/audit-tools.mjs                 all sections
 *   node scripts/dev/audit-tools.mjs finder pace     only these
 *   node scripts/dev/audit-tools.mjs shoes --all     every example, not the first five
 *
 * Sections: data, finder, search, shoes, prices, traffic, fuel, pace.
 *
 * It reads the catalog through the local read-only snapshot
 * (scripts/dev/supabase-snapshot.mjs, http://localhost:54400) and calls no
 * page and no API. It changes nothing. It always exits 0 when it runs to the
 * end: this is a report to read before and after a change, not a CI gate. The
 * gates are scripts/check-shoe-finder.cjs, check-fuel-plans.mjs and
 * check-pace-bands.mjs.
 *
 * Findings from the first run: docs/growth/research/04-tools-shoes-fuel-pace.md
 */
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SECTIONS = ["data", "finder", "search", "shoes", "prices", "traffic", "fuel", "pace"];
const args = process.argv.slice(2);
const showAll = args.includes("--all");
const asked = args.filter((a) => !a.startsWith("--"));
const unknown = asked.filter((a) => !SECTIONS.includes(a));
if (unknown.length) {
  console.error(`Unknown section: ${unknown.join(", ")}. Use ${SECTIONS.join(", ")}.`);
  process.exit(2);
}
const wants = (name) => !asked.length || asked.includes(name);

process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.AUDIT_DB ?? "http://localhost:54400";
process.env.SUPABASE_SERVICE_ROLE_KEY = "local";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local";

/* ---- load the real modules ---- */
const LIBS = {
  finder: "shoe-finder", filters: "shoe-filters", catalog: "shoe-catalog", utils: "shoe-utils", sources: "shoe-sources",
  shoes: "content/shoes", fueling: "fueling", fuel: "content/fuel", band: "pace-band", boston: "boston", chart: "content/pace-chart"
};
async function loadSite() {
  const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "audit-tools-")), "site.mjs");
  await build({
    stdin: { contents: Object.entries(LIBS).map(([name, file]) => `export * as ${name} from "@/lib/${file}";`).join("\n"), resolveDir: root, loader: "ts" },
    bundle: true, platform: "node", format: "esm", outfile, logLevel: "error", tsconfig: path.join(root, "tsconfig.json"),
    banner: { js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);' },
    plugins: [{
      name: "next-stubs",
      setup(b) {
        b.onResolve({ filter: /^(next\/cache|react)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const unstable_cache = (f) => f; export const cache = (f) => f; export default {};" }));
      }
    }]
  });
  try {
    return await import(pathToFileURL(outfile).href);
  } finally {
    fs.rmSync(path.dirname(outfile), { recursive: true, force: true });
  }
}
const m = await loadSite();

/* ---- output ---- */
const head = (title) => console.log(`\n=== ${title}`);
const line = (label, value, examples = []) => {
  console.log(`${String(value).padStart(16)}  ${label}`);
  const list = showAll ? examples : examples.slice(0, 5);
  for (const e of list) console.log(`${" ".repeat(20)}${e}`);
  if (list.length < examples.length) console.log(`${" ".repeat(20)}(+${examples.length - list.length} more, use --all)`);
};
const count = (list) => {
  const map = new Map();
  for (const x of list) map.set(x, (map.get(x) ?? 0) + 1);
  return [...map].sort((a, b) => b[1] - a[1]);
};
const tops = (list, n = 12) => count(list).slice(0, n).map(([k, v]) => `${k} ${v}`).join(", ");
const secondsOf = (clock) => clock.split(":").map(Number).reduce((a, b) => a * 60 + b, 0);

/* ---- shared shoe data ---- */
const needsShoes = ["data", "finder", "search", "shoes", "prices", "traffic"].some(wants);
const cards = needsShoes ? await m.catalog.loadShoeCards() : [];
const content = needsShoes ? await m.shoes.loadContentShoes() : [];
const cardById = new Map(cards.map((c) => [c.id, c]));
const isOld = (id) => Boolean(cardById.get(id)?.superseded);
const versionKey = (s) => `${s.brand}|${m.utils.versionFamily(s.name)}`;

if (wants("data")) {
  head(`Catalog: ${cards.length} shoes`);
  for (const key of ["toeBox", "cushion", "support"]) line(key, "", [tops(cards.map((s) => s[key]))]);
  line("replaced by a newer version", cards.filter((s) => s.superseded).length);
  line("flagged as sold in Wide", cards.filter((s) => s.wideOption).length, cards.filter((s) => s.wideOption).map((s) => s.name));
  line("no men's weight", content.filter((s) => !s.weightMens).length, content.filter((s) => !s.weightMens).map((s) => s.name));
  line("no women's weight", content.filter((s) => !s.weightWomens).length, content.filter((s) => !s.weightWomens).map((s) => s.name));
  line("no price", cards.filter((s) => !s.price).length);
  line("popularity score of 0", cards.filter((s) => !s.popularity).length);
  for (const c of ["minimal", "moderate", "maximum"]) {
    const v = content.filter((s) => s.cushion === c).map((s) => s.stack).sort((a, b) => a - b);
    line(`${c}: heel stack from / median / to`, `${v[0]}/${v[v.length >> 1]}/${v.at(-1)}`);
  }
}

if (wants("finder")) {
  const { runFinder, FINDER_BUDGETS, FAST_OZ } = m.finder;
  const slots = [], sets = [];
  for (const run of ["daily_trainer", "long_run", "speed_work", "race_day", "recovery_runs"])
    for (const feel of ["soft", "balanced", "fast"])
      for (const feet of ["none", "support", "wide"])
        for (const budget of [0, ...FINDER_BUDGETS]) {
          const a = { run, feel, feet, budget };
          const r = runFinder(cards, a);
          const label = `${run}/${feel}/${feet}/${budget ? `$${budget}` : "any"}`;
          sets.push({ a, r, label, top: r.picks[0]?.shoe });
          r.picks.forEach((p, i) => slots.push({ a, label, i, s: p.shoe, reason: p.reason, top: r.picks[0].shoe }));
        }
  const quick = (s) => s.uses.includes("speed_work") || s.uses.includes("race_day") || (s.weight && s.weight <= FAST_OZ);
  const show = (x) => `${x.label}: #${x.i + 1} ${x.s.name}`;
  head(`Shoe Finder: ${sets.length} answer sets, ${slots.length} picks`);
  line("answer sets with no shoe", sets.filter((x) => !x.r.picks.length).length);
  line("answer sets with fewer than three", sets.filter((x) => x.r.picks.length < 3).length);
  line("answer sets where the feel gave way", sets.filter((x) => x.r.loosened).length);
  const over = slots.filter((x) => x.a.budget && x.s.price > x.a.budget);
  line("picks over the budget", over.length, over.map(show));
  line("different shoes ever recommended", `${new Set(slots.map((x) => x.s.id)).size} of ${cards.length}`);
  line("most recommended", "", [tops(slots.map((x) => x.s.name))]);
  line("most often the top pick", "", [tops(sets.filter((x) => x.top).map((x) => x.top.name))]);
  line("brands", "", [tops(slots.map((x) => x.s.brand), 20)]);
  const never = cards.slice(0, 40).filter((s) => !slots.some((x) => x.s.id === s.id));
  line("of the 40 most popular, never recommended", never.length, [never.map((s) => s.name + (s.superseded ? " (older)" : "")).join(", ")]);
  const zero = slots.filter((x) => !x.s.popularity);
  line("picks with a popularity score of 0", zero.length, [tops(zero.map((x) => x.s.name))]);
  const oldTop = sets.filter((x) => x.top?.superseded);
  line("picks already replaced by a newer version", slots.filter((x) => x.s.superseded).length);
  line("  of which the top pick", oldTop.length, oldTop.map((x) => `${x.label}: ${x.top.name}`));
  const same = slots.filter((x) => /same kind of ride/.test(x.reason));
  const wrongSame = same.filter((x) => x.s.cushion !== x.top.cushion || Math.abs(x.s.stack - x.top.stack) >= 5 || (x.s.support === "neutral") !== (x.top.support === "neutral"));
  line('"same kind of ride" where cushion class, support or 5 mm of stack differs', `${wrongSame.length} of ${same.length}`,
    wrongSame.map((x) => `${show(x)} (${x.s.stack} mm ${x.s.cushion} ${x.s.support}) vs ${x.top.name} (${x.top.stack} mm ${x.top.cushion} ${x.top.support})`));
  const calves = slots.filter((x) => /if your calves prefer/.test(x.reason));
  line('"if your calves prefer it" for a lower drop / a higher drop', `${calves.filter((x) => x.s.drop < x.top.drop).length} / ${calves.filter((x) => x.s.drop > x.top.drop).length}`);
  const slow = slots.filter((x) => x.a.feel === "fast" && !quick(x.s));
  line('"Fast" answers given a shoe not built for speed', slow.length, slow.map((x) => `${show(x)} ${x.s.weight} oz`));
  const wide = slots.filter((x) => x.a.feet === "wide");
  const heavySupport = wide.filter((x) => ["moderate", "motion_control"].includes(x.s.support));
  line('"More room" answers given a stability shoe', heavySupport.length, heavySupport.map((x) => `${show(x)} (${x.s.support}) | ${x.reason}`));
  line('"More room" picks by brand', wide.length, [tops(wide.map((x) => x.s.brand), 20)]);
  const wideSets = sets.filter((x) => x.a.feet === "wide" && x.top);
  line('"More room" top picks with a drop of 5 mm or less', `${wideSets.filter((x) => x.top.drop <= 5).length} of ${wideSets.length}`);
}

if (wants("search")) {
  const find = (q) => m.filters.applyFilters(cards, { ...m.filters.EMPTY_FILTERS, q });
  const terms = ["ghost18", "880v15", "alphafly4", "pegasus", "1080", "kayano 33", "saucony guide", "on", "on running", "hoka running shoes", "brooks shoes", "women's ghost 18", "ghost 18 gtx", "hoka wide", "clifton wide", "new balance 1080 wide", "nb 1080", "gost 18", "clifton 9", "stability", "max cushion", "zero drop", "trail"];
  head("Search box on /shoes");
  for (const q of terms) {
    const r = find(q);
    line(q, r.length, r.length ? [r.slice(0, 3).map((s) => s.name).join(", ")] : []);
  }
}

/** What is wrong on one compare page, by the page's own words and data. */
function compareFaults(a, b) {
  const faults = [];
  const verdicts = m.shoes.comparisonVerdicts(a, b);
  const lead = m.shoes.comparisonLead(a, b);
  const suits = [m.shoes.whoSuits(a, b), m.shoes.whoSuits(b, a)];
  const text = [lead, ...verdicts.map((v) => v.text), ...suits].join(" ");
  const of = (d) => verdicts.find((v) => v.dimension === d);
  if (of("Drop")?.edge && Math.abs(a.drop - b.drop) < 4) faults.push("drop win nobody feels");
  if (of("Drop")?.edge) faults.push("drop scored as a win");
  if ([...text.matchAll(/\((\d+(?:\.\d+)?) (mm|oz) against (\d+(?:\.\d+)?) \2\)/g)].some((x) => x[1] === x[3])) faults.push("same number twice");
  if (suits.some((x) => /doesn't win on any spec/.test(x))) faults.push("doesn't win on any spec");
  const level = { minimal: 0, moderate: 1, maximum: 2 };
  const tall = a.stack >= b.stack ? a : b, short = tall === a ? b : a;
  if (of("Cushion")?.edge && level[tall.cushion] < level[short.cushion]) faults.push("cushion win for the lower-rated shoe");
  const sameLine = versionKey(a) === versionKey(b);
  if (sameLine && !/replaced|newer version/.test(lead)) faults.push("new version not recognised");
  const named = m.shoes.newerVersions?.(index, a, b).notes.length ?? 0;
  if (!sameLine && named < Number(isOld(a.id)) + Number(isOld(b.id)) && !(a.current?.id === b.id || b.current?.id === a.id)) faults.push("older version not labelled");
  return faults;
}
const index = wants("shoes") || wants("traffic") ? await m.shoes.getComparisonIndex() : null;
const pairs = index?.pairs ?? [];
const collections = wants("shoes") || wants("traffic") ? (await m.shoes.getCollectionIndex()).list : [];

if (wants("shoes")) {
  head(`Compare pages: ${pairs.length}`);
  const faults = pairs.flatMap((p) => compareFaults(p.a, p.b).map((f) => [f, p.slug]));
  for (const [f, n] of count(faults.map((x) => x[0]))) line(f, n, faults.filter((x) => x[0] === f).map((x) => x[1]).slice(0, showAll ? undefined : 3));

  head(`Best-of lists: ${collections.length}`);
  const topOld = collections.filter((c) => isOld(c.ranked[0].shoe.id));
  line("lists with an older version in first place", topOld.length, topOld.map((c) => `${c.slug}: ${c.ranked[0].shoe.name}`));
  const rows = collections.flatMap((c) => c.ranked);
  line("listed rows that are an older version, with no label", `${rows.filter((r) => isOld(r.shoe.id) && !r.shoe.current).length} of ${rows.length}`);
  const twice = [];
  for (const c of collections) {
    const seen = new Map();
    for (const r of c.ranked) {
      const k = versionKey(r.shoe);
      if (seen.has(k)) twice.push(`${c.slug}: #${seen.get(k).rank} ${seen.get(k).shoe.name} and #${r.rank} ${r.shoe.name}`);
      else seen.set(k, r);
    }
  }
  line('two versions of one shoe, though the page says "only the newest"', `${new Set(twice.map((x) => x.split(":")[0])).size} lists`, twice);
  line("most often first", `${new Set(collections.map((c) => c.ranked[0].shoe.id)).size} shoes`, [tops(collections.map((c) => c.ranked[0].shoe.name))]);
}

if (wants("prices")) {
  const dir = path.join(root, "data", "popularity");
  const file = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^zappos-.*\.json$/.test(f)).sort().at(-1) : null;
  head(file ? `List price against ${file}` : "No Zappos file in data/popularity");
  if (file) {
    const norm = (s) => s.toLowerCase().replace(/fresh foam x|fuelcell|gel-|gel |hoka|brooks|asics|nike|adidas|saucony|on |new balance|[^a-z0-9]/g, "");
    const seen = new Map();
    for (const list of Object.values(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).lists)) for (const item of list.items) {
      const key = `${item.brand.toLowerCase().replace(/ running| athletic/, "")}|${norm(item.name)}`;
      const price = Number(item.price.replace(/[^\d.]/g, ""));
      if (price && !(seen.get(key) <= price)) seen.set(key, price);
    }
    const hits = cards.flatMap((c) => {
      const price = seen.get(`${c.brand.toLowerCase()}|${norm(c.name)}`);
      return price && c.price ? [{ c, price, off: 1 - price / c.price }] : [];
    }).sort((a, b) => b.off - a.off);
    const mean = (list) => (list.length ? `${Math.round((list.reduce((t, x) => t + x.off, 0) / list.length) * 100)}%` : "-");
    line("catalog shoes matched by name (loose match, check before use)", hits.length);
    line("at least 10% under list", hits.filter((x) => x.off >= 0.1).length, hits.map((x) => `${x.c.name}: list $${x.c.price}, sold at $${x.price}`));
    line("average below list: older versions / current ones", `${mean(hits.filter((x) => x.c.superseded))} / ${mean(hits.filter((x) => !x.c.superseded))}`);
    for (const b of m.finder.FINDER_BUDGETS) line(`$${b}: shoes within it by list price, and extra ones within it by selling price`, `${cards.filter((c) => c.price && c.price <= b).length} + ${hits.filter((x) => x.c.price > b && x.price <= b).length}`);
  }
}

if (wants("traffic")) {
  const dir = path.join(root, "docs", "growth", "research", "data");
  const read = (test, column) => {
    const file = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => test.test(f)).sort().at(-1) : null;
    if (!file) return null;
    const [header, ...rows] = fs.readFileSync(path.join(dir, file), "utf8").trim().split(/\r?\n/).map((r) => r.split("\t"));
    const at = header.indexOf(column);
    return { file, rows: rows.map((r) => [r[0].split("?")[0], Number(r[at]) || 0]) };
  };
  const bySlug = new Map(pairs.map((p) => [`/shoes/compare/${p.slug}`, p]));
  const listBySlug = new Map(collections.map((c) => [`/shoes/best/${c.slug}`, c]));
  for (const [label, data] of [["engaged sessions", read(/^ga4-landing/, "engaged_sessions")], ["Google impressions", read(/^gsc-pages-3mo/, "impressions")]]) {
    if (!data) continue;
    head(`Who sees the faults: ${label} in ${data.file}`);
    const totals = new Map(); let compare = 0, best = 0, bestOld = 0;
    for (const [url, n] of data.rows) {
      const p = bySlug.get(url), c = listBySlug.get(url);
      if (p) { compare += n; for (const f of compareFaults(p.a, p.b)) totals.set(f, (totals.get(f) ?? 0) + n); }
      if (c) { best += n; if (c.ranked.slice(0, 10).some((r) => isOld(r.shoe.id))) bestOld += n; }
    }
    line("on compare pages that still exist", compare);
    for (const [f, n] of [...totals].sort((a, b) => b[1] - a[1])) line(`  ${f}`, `${n} (${Math.round((n / compare) * 100)}%)`);
    line("on best-of lists", best);
    line("  with an older version, unlabelled, in the top ten", bestOld);
  }
}

if (wants("fuel")) {
  const F = m.fueling;
  const products = await m.fuel.getFuelProducts();
  const fuel = products.filter(F.isPlannable);
  const classic = fuel.find((p) => p.key === "gu-original-energy-gel") ?? fuel[0];
  const race = (slug) => F.findRaceDef(slug);
  let plans = 0, blocked = 0, over90 = 0, gap = Infinity; const thin = [];
  for (const r of F.RACE_DEFS) for (let minutes = r.min; minutes <= r.max; minutes++) for (const gut of ["light", "standard", "trained"]) for (const product of fuel) {
    const p = F.planFuel({ minutes, miles: r.miles, product, gut });
    if (p.need !== "yes") continue;
    plans++;
    if (F.exceedsCaffeineLimit(p)) { blocked++; continue; }
    if (p.carbsPerHour > 90) over90++;
    if (p.carbsPerHour / p.target < 0.75) thin.push([p.carbsPerHour / p.target, `${r.slug} ${F.finishLabel(minutes)} ${gut} ${product.display}: aims ${p.target}, gives ${p.carbsPerHour} g/h`]);
    p.servings.slice(1).forEach((s, i) => { gap = Math.min(gap, s.at - p.servings[i].at); });
  }
  thin.sort((a, b) => a[0] - b[0]);
  head(`Fuel Finder: ${fuel.length} products, ${plans} plans that need fuel`);
  line("stopped by the caffeine limit", blocked);
  line("over 90 g an hour", over90);
  line("shortest gap between servings, minutes", gap);
  line("give under 75% of the target they show", thin.length, thin.map((x) => x[1]));
  for (const [slug, minutes] of [["half-marathon", 90], ["half-marathon", 120], ["marathon", 210], ["marathon", 240], ["marathon", 300]]) {
    const p = F.planFuel({ minutes, miles: race(slug).miles, product: classic });
    line(`${slug} ${F.finishLabel(minutes)}, ${classic.display}: target / delivered g/h`, `${p.target} / ${p.carbsPerHour}`);
  }
  const jumps = [];
  for (const slug of ["half-marathon", "marathon", "50k"]) {
    let last = null; const r = race(slug);
    for (let minutes = Math.max(r.min, 90); minutes <= r.max; minutes++) {
      const p = F.planFuel({ minutes, miles: r.miles, product: classic });
      if (last && Math.abs(p.servings.length - last.servings.length) > 1) jumps.push(`${slug} ${F.finishLabel(minutes - 1)} to ${F.finishLabel(minutes)}: ${last.servings.length} servings to ${p.servings.length} (target ${last.target} to ${p.target})`);
      last = p;
    }
  }
  line("one minute slower changes the plan by two servings or more", jumps.length, jumps);
  const four = (product, gut = "standard") => F.planFuel({ minutes: 240, miles: race("marathon").miles, product, gut });
  for (const gut of ["light", "standard", "trained"]) {
    const late = fuel.map((p) => [four(p, gut).servings[0]?.at ?? 0, p]).filter((x) => x[0] > 45).sort((a, b) => b[0] - a[0]);
    line(`4:00 marathon, ${gut}: first serving later than 45 minutes`, late.length, late.map(([at, p]) => `${p.display} (${p.carbs} g ${p.type}) first at ${at} min`));
  }
  const litres = fuel.filter((p) => p.type === "drink")
    .map((p) => [four(p).litresPerHour, four(p, "trained").litresPerHour, p.display])
    .sort((a, b) => b[1] - a[1]);
  line("drinks whose plan passes 0.8 L an hour (usual range 0.4 to 0.8)", litres.filter((x) => x[1] > 0.8).length, litres.filter((x) => x[1] > 0.8).map((x) => `${x[2]}: ${x[0].toFixed(2)} L/h, trained ${x[1].toFixed(2)}`));
  const salt = fuel.map((p) => [four(p).sodiumPerHour, p.display]).sort((a, b) => b[0] - a[0]);
  line("sodium an hour across products, low to high", `${salt.at(-1)[0]} to ${salt[0][0]} mg`, salt.slice(0, 4).map((x) => `${x[1]}: ${x[0]} mg/h`));
  const picks = [];
  for (const r of F.RACE_DEFS) for (const minutes of F.planTimesFor(r)) for (const p of F.picksFor({ minutes, miles: r.miles, products: fuel, defaultKey: classic.key })) picks.push(`${p.id}: ${p.plan.late?.display ?? p.plan.product.display}`);
  line("products the plan pages suggest", "", [tops(picks)]);
  for (const [slug, minutes] of [["half-marathon", 90], ["half-marathon", 120], ["marathon", 240], ["marathon", 300]]) {
    const p = F.picksFor({ minutes, miles: race(slug).miles, products: fuel, defaultKey: classic.key }).find((x) => x.id === "caffeine");
    if (p) line(`"Caffeine late" total, ${slug} ${F.finishLabel(minutes)}`, `${p.plan.totalCaffeine} mg`);
  }
}

if (wants("pace")) {
  const { band: P, chart: C, boston: B } = m;
  const KM = 1.609344;
  const raceKm = { "5k": 5, "10k": 10, "15k": 15, "10-mile": 10 * KM, "half-marathon": 21.0975, marathon: 42.195, "50k": 50 };
  const splitKm = { "5K": 5, "10K": 10, "2 miles": 2 * KM, "5 miles": 5 * KM, "10 miles": 10 * KM, "20 miles": 20 * KM, Marathon: 42.195 };
  head("Pace charts and calculator");
  let cells = 0; const off = [];
  for (const chart of C.CHARTS) {
    const km = raceKm[chart.race.slug];
    for (const row of C.chartRows(chart)) {
      const s = row.minutes * 60;
      const checks = [["mile", row.perMile, (s / km) * KM], ["km", row.perKm, s / km], ...chart.splits.map((sp, i) => [sp.label, row.splits[i], sp.label === "Halfway" ? s / 2 : (s * splitKm[sp.label]) / km])];
      for (const [name, shown, exact] of checks) {
        cells++;
        if (secondsOf(shown) !== Math.round(exact)) off.push(`${chart.race.slug} ${row.finish} ${name}: shows ${shown}, exact ${exact.toFixed(2)} s`);
      }
    }
  }
  line("chart cells a second off", `${off.length} of ${cells}`, off);
  const short = C.GOALS.flatMap((g) => {
    const finish = ((raceKm[g.chart.race.slug] / KM) / Number(C.mphFor(g))) * 3600;
    const late = Math.round(finish - g.minutes * 60);
    return late > 0 ? [[late, `${C.goalPath(g)}: ${C.mphFor(g)} mph finishes ${late} s late`]] : [];
  }).sort((a, b) => b[0] - a[0]);
  line("goal pages whose treadmill speed misses the goal", `${short.length} of ${C.GOALS.length}`, short.map((x) => x[1]));
  const clash = C.GOALS.flatMap((g) => {
    const table = Object.fromEntries(C.kmSplits(g).map((x) => [x.label.replace(" km", "K"), x.time]));
    return C.goalCheckpoints(g).filter((c) => table[c.label] && table[c.label] !== c.time).map((c) => `${C.goalPath(g)} ${c.label}: ${c.time} above, ${table[c.label]} in the table`);
  });
  line("goal pages that show one split two ways", clash.length, clash);
  const badSpeed = C.treadmillRows().filter((r) => secondsOf(r.perMile) !== Math.round(3600 / Number(r.mph)) || r.kmh !== (Number(r.mph) * KM).toFixed(1));
  line("treadmill rows wrong", `${badSpeed.length} of ${C.treadmillRows().length}`);
  let combos = 0, bad = 0;
  for (const r of P.races.filter((x) => x.miles)) for (let s = 240; s < 36000; s += 37) for (const unit of ["mi", "km"]) {
    const rows = P.raceSplits(r.miles, s, unit); combos++;
    if (rows.reduce((t, x) => t + x.split, 0) !== s || rows.at(-1).elapsed !== s) bad++;
  }
  line("race plans whose splits don't add up", `${bad} of ${combos}`);
  const miles = Object.fromEntries(P.races.map((r) => [r.id, r.miles]));
  line("what the calculator makes of loose input", "", [["marathon", "4"], ["marathon", "3:59"], ["marathon", "25:00"], ["marathon", "3h59"], ["marathon", "3.5"], ["marathon", "330"], ["half-marathon", "2"], ["5k", "25"]].map(([id, text]) => {
    const r = P.calculatePace(miles[id], text, "finish");
    return `${id} "${text}": ${r ? `${P.clockTime(r.totalSec)}, ${P.clockTime(r.pacePerMile)} a mile, ${r.mph.toFixed(1)} mph` : "error message"}`;
  }));
  line("Boston standards, men / women (check against baa.org)", "", [B.standards.map((r) => `${r.age} ${P.clockTime(r.men * 60)} / ${P.clockTime(r.women * 60)}`).join("; ")]);
}
