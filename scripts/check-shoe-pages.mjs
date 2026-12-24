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
  assert.doesNotMatch(text, /undefined|NaN|null|Infinity|—/, slug);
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
  assert.doesNotMatch([s.comparisonLead(found.pair.a, found.pair.b), s.whoSuits(x, y)].join(" "), /undefined|NaN|null|Infinity|—/, slug);
}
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
  assert.doesNotMatch(answers, /undefined|NaN|null|—/, c.slug);
  const shared = (of, value) => c.ranked.filter((r) => of(r.shoe) === value).length > 1;
  const prices = c.ranked.map((r) => r.shoe.price).filter(Boolean);
  for (const [says, of, value] of [
    [/The cheapest is/, (x) => x.price, Math.min(...prices)],
    [/The most expensive is/, (x) => x.price, Math.max(...prices)],
    [/The heaviest is/, (x) => x.weightMens, Math.max(...c.ranked.map((r) => r.shoe.weightMens))],
    [/stands tallest/, (x) => x.stack, Math.max(...c.ranked.map((r) => r.shoe.stack))],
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
