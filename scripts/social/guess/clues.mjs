/*
 * Guess the Shoe: builds one video's clue ladder from the live shoe catalog.
 *
 *   node scripts/social/guess/clues.mjs nike-vomero-18      # writes content/social/guess/nike-vomero-18.json
 *   node scripts/social/guess/clues.mjs --suggest            # lists good candidates
 *
 * Each spec clue narrows the catalog, and the video shows how many shoes still
 * fit after each one ("390 -> 41 -> 6 -> 2"). The order is chosen so the count
 * falls steadily and reaches 1 only on the last spec clue, or never: the last
 * clue is a hand-written build hint (hints.json) that breaks any tie.
 * Every number comes from the catalog; nothing here is written by hand except the hint.
 */
import "../../load-env.mjs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..", "..");
const OUT_DIR = path.join(ROOT, "content", "social", "guess");

const USE_LABEL = {
  daily_trainer: "daily miles",
  long_run: "long runs",
  recovery_runs: "easy recovery runs",
  race_day: "race day",
  speed_work: "speed work",
  tempo: "tempo runs",
  trail: "trails",
  walking: "walking"
};
const STABILITY_LABEL = {
  neutral: "Neutral: no support features",
  mild: "A little built-in stability",
  moderate: "Stability shoe",
  motion_control: "Maximum support"
};
const CUSHION_LABEL = { maximum: "Max cushion", moderate: "Medium cushion", minimal: "Minimal cushion" };

/** Each spec clue: what it says on screen and which catalog shoes it leaves in. */
function specClues(shoe) {
  const mainUse = shoe.usage_types[0];
  const clues = [
    {
      id: "use",
      label: "Built for",
      value: shoe.usage_types.slice(0, 2).map((u) => USE_LABEL[u] ?? u.replace(/_/g, " ")).join(" and "),
      keep: (o) => o.usage_types.includes(mainUse)
    },
    { id: "stability", label: "Support", value: STABILITY_LABEL[shoe.stability] ?? shoe.stability, keep: (o) => o.stability === shoe.stability },
    { id: "cushion", label: "Cushion", value: CUSHION_LABEL[shoe.cushion] ?? shoe.cushion, keep: (o) => o.cushion === shoe.cushion },
    { id: "price", label: "Full price", value: `$${shoe.price}`, keep: (o) => Math.abs(o.price - shoe.price) <= 10 },
    { id: "drop", label: "Heel-to-toe drop", value: `${fmt(shoe.drop)} mm`, keep: (o) => Math.abs(o.drop - shoe.drop) <= 0.5 },
    { id: "stack", label: "Heel stack", value: `${fmt(shoe.stack)} mm`, keep: (o) => Math.abs(o.stack - shoe.stack) <= 1 }
  ];
  if (shoe.weight_mens) {
    clues.push({
      id: "weight",
      label: "Weight",
      value: `${fmt(shoe.weight_mens)} oz (men's 10)`,
      keep: (o) => o.weight_mens != null && Math.abs(o.weight_mens - shoe.weight_mens) <= 0.3
    });
  }
  return clues;
}

const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function* permutations(items, size, prefix = []) {
  if (prefix.length === size) {
    yield prefix;
    return;
  }
  for (const item of items) if (!prefix.includes(item)) yield* permutations(items, size, [...prefix, item]);
}

/** Pick 5 spec clues and an order that makes the count fall steadily. */
export function buildLadder(shoe, catalog) {
  const clues = specClues(shoe);
  let best = null;
  for (const order of permutations(clues, 5)) {
    let pool = catalog;
    const counts = [];
    for (const clue of order) {
      pool = pool.filter(clue.keep);
      counts.push(pool.length);
    }
    // Want: every clue cuts the field, nothing solved before the last clue, a small finish,
    // and the first clue leaves a crowd (it's more fun to start wide).
    let score = 0;
    let prev = catalog.length;
    for (let i = 0; i < counts.length; i++) {
      if (counts[i] === prev) score -= 50;
      if (counts[i] === 1 && i < counts.length - 1) score -= 200;
      prev = counts[i];
    }
    const final = counts.at(-1);
    score -= final > 3 ? (final - 3) * 20 : 0;
    score += Math.min(counts[0], 150) / 5;
    const ratios = counts.map((c, i) => Math.log((i ? counts[i - 1] : catalog.length) / Math.max(c, 1)));
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    score -= ratios.reduce((a, r) => a + (r - mean) ** 2, 0) * 10;
    if (!best || score > best.score) best = { score, order, counts };
  }
  return best;
}

export async function loadCatalog() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (.env.local)");
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db
    .from("shoe_models")
    .select("item_key,name,brand,price,stack,drop,weight_mens,cushion,stability,usage_types,toe_box,surfaces,release_date,popularity,description")
    .eq("is_active", true);
  if (error) throw error;
  return data;
}

export function buildGuess(shoe, catalog, hints) {
  const ladder = buildLadder(shoe, catalog);
  const hint = hints[shoe.item_key];
  const final = ladder.counts.at(-1);
  const lookAlikes = catalog
    .filter((o) => o.item_key !== shoe.item_key && ladder.order.every((c) => c.keep(o)))
    .map((o) => o.name);
  return {
    item_key: shoe.item_key,
    answer: { name: shoe.name, brand: shoe.brand },
    catalog_size: catalog.length,
    // The model in the video is drawn from these: it is a generic shape, not the real shoe.
    model: {
      stack: shoe.stack,
      drop: shoe.drop,
      cushion: shoe.cushion,
      stability: shoe.stability,
      toe_box: shoe.toe_box,
      race: shoe.usage_types.includes("race_day")
    },
    clues: ladder.order.map((c, i) => ({ id: c.id, label: c.label, value: c.value, still_possible: ladder.counts[i] })),
    hint: hint ? { label: "One more thing", value: hint.hint, source: hint.source } : null,
    look_alikes_after_specs: lookAlikes,
    solved_by_specs: final === 1,
    caption: [
      `Guess the shoe. ${catalog.length} shoes in our catalog, ${ladder.order.length + (hint ? 1 : 0)} clues.`,
      "Comment your guess and the clue number where you knew.",
      "#runningshoes #runtok #guesstheshoe #running #shoegeek"
    ].join(" "),
    built_at: new Date().toISOString().slice(0, 10)
  };
}

async function main() {
  const args = process.argv.slice(2);
  const hints = JSON.parse(fs.readFileSync(path.join(__dirname, "hints.json"), "utf8"));
  const catalog = await loadCatalog();

  if (args[0] === "--suggest") {
    const rows = catalog
      .filter((s) => s.popularity >= 55)
      .map((s) => ({ s, l: buildLadder(s, catalog) }))
      .sort((a, b) => b.s.popularity - a.s.popularity);
    for (const { s, l } of rows) {
      console.log(`${s.item_key.padEnd(42)} pop ${s.popularity}  ${[catalog.length, ...l.counts].join(" > ")}${hints[s.item_key] ? "  (hint ready)" : ""}`);
    }
    return;
  }

  const key = args[0];
  const shoe = catalog.find((s) => s.item_key === key);
  if (!shoe) throw new Error(`No active shoe with item_key ${key}`);
  const guess = buildGuess(shoe, catalog, hints);
  if (!guess.hint && !guess.solved_by_specs) {
    console.warn(`Warning: ${guess.look_alikes_after_specs.length} look-alikes remain and hints.json has no hint for ${key}.`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, `${key}.json`);
  fs.writeFileSync(out, JSON.stringify(guess, null, 2) + "\n");
  console.log(`${shoe.name}: ${[catalog.length, ...guess.clues.map((c) => c.still_possible)].join(" > ")}`);
  for (const c of guess.clues) console.log(`  ${c.label}: ${c.value}  (${c.still_possible} left)`);
  if (guess.hint) console.log(`  ${guess.hint.label}: ${guess.hint.value}`);
  if (guess.look_alikes_after_specs.length) console.log(`  Still matching the specs: ${guess.look_alikes_after_specs.join(", ")}`);
  console.log(`Wrote ${path.relative(ROOT, out)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
