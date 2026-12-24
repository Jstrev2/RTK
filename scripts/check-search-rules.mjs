/*
 * Site search without a database or a server: how words match, and what the
 * numbers in a search mean. Uses the site's own code on a small made-up shelf.
 *   node scripts/check-search-rules.mjs
 * scripts/dev/check-search.mjs scores real searches against the whole site.
 */
import assert from "node:assert/strict";
import { loadLib } from "./dev/bundle-lib.mjs";

const { cutQuery, fold, isGuess, makeIndex, rank, typos } = await loadLib("lib/search-match.ts");
const { PAGE_ENTRIES, START_HERE, gapFor, priceLimit, readNumbers } = await loadLib("lib/tool-search.ts");

/* ---------- Words ---------- */

for (const [from, to] of [
  ["Don't Stop", "dont stop"], ["Beyoncé", "beyonce"], ["BØRNS", "borns"], ["alphafly4", "alphafly 4"], ["1080v15", "1080 15"], ["1080 v15", "1080 15"],
  ["GT-2000", "gt 2000"], ["AC/DC", "ac dc"], ["3:30 marathon", "3:30 marathon"], ["Ghost: fast", "ghost fast"], ["Salt & Vinegar", "salt and vinegar"]
]) assert.equal(fold(from), to, from);

for (const [a, b, wrong] of [["pegasus", "pegasis", 1], ["glycerin", "glycerine", 1], ["hoka", "hoak", 1], ["maurten", "mortan", 3], ["ghost", "ghost", 0]])
  assert.equal(typos(a, b, 3), wrong, `${a} / ${b}`);

const shoe = (title, names, weight = 0.5) => ({ kind: "shoe", title, names, also: "running shoe", sub: "", href: "/" + title, image: null, weight });
const song = (title, artist, weight = 0.5) => ({ kind: "song", track: true, title, also: artist, sub: artist, href: "/" + title, image: null, weight });
const shelf = makeIndex([
  shoe("Brooks Ghost 17", ["Ghost 17", "Ghost"], 0.8), shoe("Brooks Ghost 18", ["Ghost 18", "Ghost"], 0.9), shoe("Brooks Ghost Max 3", ["Ghost Max 3", "Ghost Max"], 0.7),
  shoe("Nike Pegasus 42", ["Pegasus 42", "Pegasus"], 0.9), shoe("New Balance Fresh Foam X 1080 v15", ["1080 v15", "1080"], 0.8), shoe("Best Nike Running Shoes", ["Nike"], 0.8),
  song("Ghost", "Justin Bieber", 0.9), song("Nikes", "Frank Ocean"), song("Don't Stop Me Now", "Queen", 0.9), song("Headphones On", "Addison Rae"),
  { kind: "song", title: "Kid Cudi", also: "song music artist", sub: "", href: "/kid", image: null },
  { kind: "guide", title: "Running With Headphones Safely: Volume and Traffic", sub: "", href: "/headphones", image: null }
]);
const first = (q, lean, how) => rank(shelf, q, lean, how)[0]?.hit.title;
for (const [q, want] of [
  ["ghost 17", "Brooks Ghost 17"], ["ghost18", "Brooks Ghost 18"], ["ghost", "Brooks Ghost 18"], ["ghost max", "Brooks Ghost Max 3"], ["pegasis", "Nike Pegasus 42"], ["the pegasus", "Nike Pegasus 42"],
  ["nb 1080", "New Balance Fresh Foam X 1080 v15"], ["nike", "Best Nike Running Shoes"], ["dont stop me now", "Don't Stop Me Now"], ["headphones", "Running With Headphones Safely: Volume and Traffic"],
  ["peg", "Nike Pegasus 42"]
]) assert.equal(first(q), want, q);
assert.equal(first("ghost", { song: 1.1, shoe: 0.8 }), "Ghost", "a search about music gets the song");
assert.notEqual(first("kids shoes"), "Kid Cudi", "half a match is not an artist");
assert.equal(first("zzzz"), undefined);
assert.equal(first("best shoe for the"), first("shoe"), "filler changes nothing");

// Words every JavaScript object already has, and characters longer than one.
for (const q of ["constructor", "best constructor", "toString", "__proto__", "hasOwnProperty shoes"]) assert.doesNotThrow(() => rank(shelf, q), q);
for (const q of ["a".repeat(79) + "🏃", "🏃".repeat(100)]) assert.doesNotThrow(() => encodeURIComponent(cutQuery(q)));
assert.equal(cutQuery("  ghost 18 "), "ghost 18");
for (const [q, guess] of [["pegasis", true], ["ghost", false], ["peg", false], ["nb 1080", false], ["gho", false], ["ghost 99", false]]) assert.equal(isGuess(shelf, q), guess, q);

/* ---------- Numbers ---------- */

const music = { bpms: Array.from({ length: 61 }, (_, i) => 140 + i), paces: [{ slug: "9-00-min-mile", seconds: 540, unit: "mile", label: "9:00 a mile" }, { slug: "5-30-min-km", seconds: 330, unit: "km", label: "5:30 per km" }] };
const at = (q) => readNumbers(q, music).hits[0]?.href;
for (const [q, want] of [
  ["170 bpm", "/music/bpm/170"], ["cadence 180", "/music/bpm/180"], ["85 bpm", "/music/bpm/170"], ["120 bpm", "/music"],
  ["40 degrees", "/tools/attire-guide?t=40#tool"], ["what to wear 40f", "/tools/attire-guide?t=40#tool"], ["5c", "/tools/attire-guide?t=5&u=c#tool"], ["minus 10 celsius", "/tools/attire-guide?t=-10&u=c#tool"],
  ["sub 4 marathon", "/pace-chart/marathon/4-hours"], ["3:30 marathon", "/pace-chart/marathon/3-30"], ["45 minute 10k", "/pace-chart/10k/45-minutes"], ["sub 2 half", "/pace-chart/half-marathon/2-hours"], ["25:00 5k", "/pace-chart/5k/25-minutes"],
  ["sub 20 5k", "/pace-chart/5k/20-minutes"], ["gels for 4 hour marathon", "/fuel/plan/marathon/4-00"], ["3:33 marathon", "/tools/pace-calculator?race=marathon&sec=12780"],
  ["10 minute mile", "/pace-chart"], ["songs for a 9 minute mile", "/music/pace/9-00-min-mile"], ["5:30 per km", "/pace-chart"], ["7.5 mph", "/pace-chart/treadmill"],
  ["sub 4", "/pace-chart/marathon/4-hours"], ["marathon under 4", "/pace-chart/marathon/4-hours"],
  ["40-50 degrees", "/tools/attire-guide?t=40#tool"], ["120 degrees", "/tools/attire-guide"], ["-40 degrees", "/tools/attire-guide"],
  // Not numbers we should read anything into.
  ["songs under 3 minutes", undefined], ["shoes under 6 ounces", undefined], ["drop under 6 mm", undefined], ["shoes under 8 oz", undefined], ["under 4", undefined],
  ["pegasus 42", undefined], ["ghost 18", undefined], ["5k", undefined], ["1080 v15", undefined], ["200 degrees", undefined], ["99 problems", undefined], ["1 minute marathon", undefined], ["gt 2000 14", undefined], ["shoes under 100", undefined]
]) assert.equal(at(q), want, q);
assert.match(readNumbers("7.5 mph", music).hits[0].title, /8:00 a mile/);

assert.equal(priceLimit("shoes under $100"), 100);
assert.equal(priceLimit("running shoes under 130"), 130);
assert.equal(priceLimit("running shoes $150 to $200"), 200);
assert.equal(priceLimit("$150 shoes"), 150);
for (const q of ["shoes over $200", "shoes more than $150", "running shoes above $180"]) assert.equal(priceLimit(q), null, q);
for (const q of ["gels under 100 calories", "ghost 18", "under pressure", "shoes under 9 oz"]) assert.equal(priceLimit(q), null, q);

/* ---------- What we don't have ---------- */

assert.match(gapFor("trail shoes").note, /trail/);
assert.match(gapFor("track spikes").note, /spikes/);
for (const q of ["shin splints", "runner's knee", "runners knee", "my knee hurts", "knee pain when running", "plantar fasciitis", "my toes go numb"]) assert.match(gapFor(q)?.note ?? "", /see a doctor or physical therapist/, q);
for (const q of ["hurt johnny cash", "everybody hurts", "watch me whip", "ghost 18", "apple of my eye", "back in black", "running gels"]) assert.equal(gapFor(q), null, q);

/* ---------- Pages ---------- */

assert.ok(START_HERE.length >= 4);
const pages = makeIndex(PAGE_ENTRIES);
for (const [q, want] of [["contact", "/about"], ["pace band", "/tools/pace-calculator"], ["what to wear", "/tools/attire-guide"], ["fuel calculator", "/tools/fueling"], ["playlist", "/tools/music"], ["compare shoes", "/shoes/compare"], ["bq", "/pace-chart/boston-qualifying-times"], ["marathon", "/pace-chart/marathon"], ["login", "/account"], ["privacy", "/privacy"], ["freezing", "/tools/attire-guide"], ["below freezing", "/tools/attire-guide"], ["leggings", "/tools/attire-guide"], ["race predictor", "/tools/race-time-predictor"], ["zone 2", "/tools/zone-2-calculator"], ["treadmill", "/pace-chart/treadmill"], ["tools", "/tools"]])
  assert.equal(rank(pages, q)[0]?.hit.href, want, q);

console.log("Search rules: words, numbers, gaps and pages all read as they should.");
