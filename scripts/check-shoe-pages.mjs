// What the compare pages and best-of lists promise, checked against the real code and catalog.
// Run with node scripts/check-shoe-pages.mjs. Reads the catalog file, never the database.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadLib, root } from "./dev/bundle-lib.mjs";

// The page code asks Supabase for rows; hand it the catalog file instead.
const rows = JSON.parse(fs.readFileSync(path.join(root, "data/shoe-models-authored.json"), "utf8"));
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://catalog.localhost";
process.env.SUPABASE_SERVICE_ROLE_KEY = "local";
globalThis.fetch = async () =>
  new Response(JSON.stringify(rows.filter((r) => r.is_active !== false).sort((a, b) => (a.item_key < b.item_key ? -1 : 1))), {
    status: 200,
    headers: { "content-type": "application/json" }
  });

const s = await loadLib("lib/content/shoes.ts");
const index = await s.getComparisonIndex();
const { list } = await s.getCollectionIndex();
assert.ok(index.pairs.length > 2000 && list.length > 300, `${index.pairs.length} pairs, ${list.length} lists`);

let split = 0;
for (const { a, b, slug } of index.pairs) {
  const verdicts = s.comparisonVerdicts(a, b);
  const text = [s.comparisonLead(a, b), ...verdicts.map((v) => v.text), s.whoSuits(a, b), s.whoSuits(b, a)].join(" ");
  // Only price and weight can be won. The rest suits some runners and not others.
  for (const v of verdicts) assert.ok(!v.edge || ["Price", "Weight"].includes(v.dimension), `${slug}: ${v.dimension} scored as a win`);
  for (const [, x, y] of text.matchAll(/\((\d+(?:\.\d+)?) (?:mm|oz) against (\d+(?:\.\d+)?) /g)) assert.notEqual(x, y, `${slug}: ${x} against ${y}`);
  assert.doesNotMatch(text, /undefined|NaN|null|Infinity(?!RN)|—/, slug);
  // Describe the shoe. We can't know how the reader's foot moves.
  assert.doesNotMatch([...s.shortAnswer(a, b), text].join(" "), /overpronat|heel strike|you land/, slug);
  // A shoe can be lighter for men and heavier for women. Then every "lighter" says whose size it means.
  if (a.weightMens && b.weightMens && a.weightWomens && b.weightWomens && Math.sign(a.weightMens - b.weightMens) * Math.sign(a.weightWomens - b.weightWomens) < 0) {
    split += 1;
    assert.doesNotMatch([...s.shortAnswer(a, b), s.comparisonLead(a, b), s.whoSuits(a, b), s.whoSuits(b, a)].join(" "), /lighter shoe \(|oz lighter[,.]|edge on [^.]*weight\./, slug);
  }
  // "if you want A, B or C": the "or" sits between the reasons, not inside one.
  for (const line of [s.whoSuits(a, b), s.whoSuits(b, a)])
    if (/if you want/.test(line)) assert.doesNotMatch(line, / and (?:the|a|more|less) [^,]*\.$/, `${slug}: ${line}`);
  const [first, second] = s.shortAnswer(a, b);
  assert.ok(second ? first !== second : /close on paper/.test(first), slug);
  // Each shoe is named once after the version sentence.
  const lead = s.comparisonLead(a, b).replace(/^The .+? (?:replaced|is a newer version of) .+?\. /, "");
  for (const x of [a, b]) assert.ok(lead.split(new RegExp(`the ${s.shoeName(x).replace(/[/.]/g, "\\$&")}(?= (?:costs|is|has))`, "i")).length <= 2, `${slug}: ${lead}`);
  // An older shoe is named as one: in the lead for two versions, else in the note.
  const { notes, slug: today, published } = s.newerVersions(index, a, b);
  if (a.line === b.line) assert.match(s.comparisonLead(a, b), /replaced|newer version/, slug);
  else assert.equal(notes.length, [a, b].filter((x) => x.current).length, slug);
  if (today) {
    const found = await s.resolvePair(today);
    assert.ok(today !== slug && found.kind === "found" && found.published === published, slug);
  }
}

// Any two shoes can be compared; only the listed pairs are offered to search engines.
const shoes = [...index.shoesById.values()];
for (const older of shoes) {
  const newer = older.nextId && index.shoesById.get(older.nextId);
  if (newer) for (const rebuilt of [true, false]) assert.match(s.worthSwitching(older, newer, rebuilt), /^[A-Z][^{}]+\.$/, older.id);
}
for (let i = 0; i < 3000; i++) {
  const [x, y] = [shoes[(i * 7919) % shoes.length], shoes[(i * 104729 + 13) % shoes.length]];
  if (x === y) continue;
  const slug = s.pairSlug(x.id, y.id);
  const found = await s.resolvePair(slug);
  assert.ok(found.kind === "found" && found.pair.slug === slug, slug);
  assert.equal(found.published, index.bySlug.has(slug), slug);
  assert.deepEqual(new Set([found.pair.a, found.pair.b]), new Set([x, y]), slug);
  const reversed = slug === `${x.id}-vs-${y.id}` ? `${y.id}-vs-${x.id}` : `${x.id}-vs-${y.id}`;
  assert.deepEqual(await s.resolvePair(reversed), { kind: "redirect", slug }, reversed);
  assert.doesNotMatch([s.comparisonLead(found.pair.a, found.pair.b), s.whoSuits(x, y)].join(" "), /undefined|NaN|null|Infinity(?!RN)|—/, slug);
}
// A height nobody publishes is stored as 0. It must never be compared as if it were one.
for (let i = 0; i < 400; i++) {
  const [x, y] = [shoes[(i * 7919) % shoes.length], shoes[(i * 104729 + 13) % shoes.length]];
  if (x === y) continue;
  const flat = { ...x, stack: 0 };
  for (const [a, b] of [[flat, y], [y, flat], [flat, { ...y, stack: 0 }]]) {
    const text = [s.comparisonLead(a, b), ...s.comparisonVerdicts(a, b).map((v) => v.text), ...s.shortAnswer(a, b), s.whoSuits(a, b), s.whoSuits(b, a), s.worthSwitching(a, b)].join(" ");
    assert.doesNotMatch(text, /more stack|taller at the heel|height under your heel|heel stack|Height, drop|undefined|NaN|null/, text);
    assert.match(text, /We found no published heel height/, text);
  }
}
// Heights counted with and without the insole are never subtracted.
const facts = JSON.parse(fs.readFileSync(path.join(root, "data/shoe-facts.json"), "utf8"));
const odd = (x) => Boolean(facts[x.id]?.specs?.noInsole || facts[x.id]?.specs?.measured);
const bare = shoes.filter((x) => x.stack && odd(x));
for (const x of bare) for (const y of shoes.filter((o) => o.stack && !odd(o)).slice(0, 60)) {
  assert.equal(s.stackDiff(x, y), null, `${x.id} ${y.id}`);
  const text = [s.comparisonLead(x, y), ...s.comparisonVerdicts(x, y).map((v) => v.text), s.whoSuits(x, y), s.whoSuits(y, x), s.worthSwitching(x, y)].join(" ");
  assert.match(text, facts[x.id].specs.measured ? /a lab measured the/ : /one leaves out the insole/, `${x.id} ${y.id}`);
  assert.doesNotMatch(text, /more stack|taller at the heel|height under your heel|Same [\d.]+ mm heel/, text);
}
for (const [text, want] of [
  ["Comes in 2E for men", "comes in 2E for men"],
  ["RunRepeat measured more grip.", "RunRepeat measured more grip"],
  ["Running Warehouse calls it firm", "Running Warehouse calls it firm"],
  ["Brooks says it lasts longer", "Brooks says it lasts longer"],
  ["PWRRUN PB foam", "PWRRUN PB foam"],
  ["On sale since May", "on sale since May"],
  ["On lists no width", "On lists no width"],
  ["41.5 mm heel", "41.5 mm heel"],
  // A capital later in the line doesn't make the first word a name.
  ["Bouncy ZoomX midsole", "bouncy ZoomX midsole"],
  ["Premium Italian leather", "premium Italian leather"],
  ["More Lightstrike Pro foam than the Boston 12", "more Lightstrike Pro foam than the Boston 12"],
  ["Lightstrike Pro foam under the forefoot", "Lightstrike Pro foam under the forefoot"],
  ["Reactive foam", "reactive foam"]
]) assert.equal(s.lowerFirst(text), want);
for (const bad of ["brooks-ghost-18", "brooks-ghost-18-vs-brooks-ghost-18", "a-vs-b", "-vs-", "brooks-ghost-18-vs-nothing"])
  assert.equal((await s.resolvePair(bad)).kind, "missing", bad);

const hub = s.compareHub(index);
for (const pair of [...hub.popular, ...hub.versions, ...hub.brands.flatMap((b) => b.pairs)]) assert.ok(index.bySlug.has(pair.slug), pair.slug);
for (const { a, b } of [...hub.popular, ...hub.brands.flatMap((x) => x.pairs)]) assert.ok(!a.current && !b.current, `${a.id} ${b.id}: older version on the hub`);
assert.equal(new Set(hub.versions.map((p) => p.slug)).size, hub.versions.length);
console.log({ popular: hub.popular.length, versions: hub.versions.length, brands: hub.brands.map((b) => `${b.brand} ${b.pairs.length}`).join(", ") });

for (const c of list) {
  assert.equal(new Set(c.ranked.map((r) => r.shoe.line)).size, c.ranked.length, `${c.slug}: two versions of one shoe`);
  for (let i = 1; i < c.ranked.length; i++) assert.ok(c.ranked[i - 1].score >= c.ranked[i].score, `${c.slug}: order`);
  // A record two shoes share is never given to one of them.
  const answers = s.collectionFaq(c).map((item) => item.a).join(" ");
  // A list never sets a height without the insole against the others.
  const full = c.ranked.filter((r) => r.shoe.stack && !odd(r.shoe)).map((r) => r.shoe.stack);
  const range = answers.match(/stacks run ([\d.]+) mm to ([\d.]+) mm/);
  if (range) assert.deepEqual([Number(range[1]), Number(range[2])], [Math.min(...full), Math.max(...full)], c.slug);
  assert.doesNotMatch(answers, /undefined|NaN|null|—/, c.slug);
  const shared = (of, value) => c.ranked.filter((r) => of(r.shoe) === value).length > 1;
  const prices = c.ranked.map((r) => r.shoe.price).filter(Boolean);
  for (const [says, of, value] of [
    [/The cheapest is/, (x) => x.price, Math.min(...prices)],
    [/The most expensive is/, (x) => x.price, Math.max(...prices)],
    [/The heaviest is/, (x) => x.weightMens, Math.max(...c.ranked.map((r) => r.shoe.weightMens))],
    [/stands tallest/, (x) => (odd(x) ? 0 : x.stack), Math.max(...full)],
    [/ is flattest/, (x) => x.drop, Math.min(...c.ranked.map((r) => r.shoe.drop))]
  ]) assert.ok(!says.test(answers) || !shared(of, value), `${c.slug}: ${says} but it's a tie`);
  assert.doesNotMatch([...s.collectionIntro(c), s.rankingRule(c), s.listHeading(c)].join(" "), /undefined|NaN|null|—/, c.slug);
}

// The boxes on /shoes/compare find every shoe by its own name, spaced or not.
const { findByName } = await loadLib("lib/shoe-names.ts");
const named = shoes.map((x) => ({ id: x.id, name: s.shoeName(x) }));
for (const shoe of named) {
  assert.equal(findByName(named, shoe.name)[0]?.id, shoe.id, shoe.name);
  assert.ok(findByName(named, shoe.name.toLowerCase().replace(/ v(\d)/, " $1")).some((hit) => hit.id === shoe.id), shoe.name);
}
for (const [typed, id] of [["1080 v15", "new-balance-fresh-foam-x-1080-v15"], ["ghost18", "brooks-ghost-18"], ["880v15", "new-balance-fresh-foam-x-880-v15"]])
  assert.ok(findByName(named, typed).some((shoe) => shoe.id === id), typed);

console.log({ splitByFoot: split, pairs: index.pairs.length, lists: list.length, olderShoes: [...index.shoesById.values()].filter((x) => x.current).length });
