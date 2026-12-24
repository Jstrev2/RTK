/*
 * Real searches through /api/search, in two sets that are scored apart:
 * - audit: 102 from the December 2026 audit (high-volume phrases from
 *   data/semrush/keyword-bank.tsv, misspellings and plain questions).
 * - fresh: 30 written before the search was rebuilt, to show it wasn't tuned to
 *   the first set.
 *   node scripts/dev/check-search.mjs [http://localhost:3100] [out.json]
 * Each line says what a runner should be shown (a pattern on the link). A
 * search passes if any of the hits matches, and is "first" if the first hit
 * on screen does. "offline" as the address asks lib/search.ts straight, with
 * the database named in .env.local and no server.
 */
import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:3100";
const AUDIT = `
keyword|running shoes|/shoes
keyword|best running shoes|/shoes/best
keyword|hoka clifton 10|/shoes/hoka-clifton
keyword|new balance 1080|/shoes/new-balance.*1080
keyword|nike vomero premium|/shoes/nike.*vomero.*premium
keyword|best running shoes for women|/shoes
keyword|brooks ghost 17|/shoes/brooks-ghost-17
keyword|asics novablast|/shoes/asics-novablast
keyword|best shoes for plantar fasciitis|/shoes/best|plantar
keyword|brooks ghost max 3|/shoes/brooks-ghost-max
keyword|nike alphafly 3|/shoes/nike.*alphafly
keyword|how to choose running shoes|/tools/shoe-selector|/rundown
keyword|shoes for flat feet|flat-feet
keyword|wide running shoes|wide
keyword|zero drop running shoes|zero-drop
keyword|trail running shoes|/shoes
keyword|hoka vs brooks|hoka.*brooks|brooks.*hoka
keyword|ghost 18 vs clifton 11|clifton.*ghost|ghost.*clifton
keyword|brooks ghost vs glycerin|ghost.*glycerin
keyword|carbon plated running shoes|carbon|plate
keyword|cheap running shoes|under|/shoes/best
keyword|shoes under 100|under-100|budget
keyword|pace calculator|/tools/pace-calculator
keyword|marathon pace chart|/pace-chart
keyword|how many miles is a 5k|how-many-miles-is-a-5k
keyword|how long is a half marathon|how-long-is-a-half-marathon
keyword|couch to 5k|couch-to-5k
keyword|boston marathon qualifying times|boston-qualifying
keyword|marathon training plan|how-many-miles-a-week|training|/rundown
keyword|average 5k time|/pace-chart/5k|average
keyword|4 hour marathon pace|4-00|4-hour|/pace-chart
keyword|sub 2 hour half marathon|2-hour|2-00|1-59
keyword|treadmill pace chart|/pace-chart/treadmill
keyword|km to miles|/tools/pace-calculator|/pace-chart|how-many
keyword|10k pace|10k
keyword|3:30 marathon|3-30
keyword|race predictor|/tools/race-time-predictor
keyword|shin splints|shin
keyword|what is runners knee|knee
keyword|how to increase running cadence|cadence
keyword|zone 2 running|zone-2
keyword|running form|form|/rundown
keyword|running gels|/fuel
keyword|maurten gel 100|/fuel/gels/maurten
keyword|carb loading|/fuel|marathon|eat-the-night
keyword|what to eat before a run|eat-before
keyword|best energy gels|/fuel
keyword|electrolyte tablets|electrolyte
keyword|gels without caffeine|caffeine-free
keyword|how many gels for a marathon|how-many-gels
keyword|140 bpm songs|/music/bpm/140
keyword|110 bpm|/music
keyword|180 bpm|/music/bpm/180
keyword|100 bpm songs|/music
keyword|running playlist|/tools/music|playlist
keyword|best running songs|/music/best-running-songs|best-running-songs
keyword|running songs|/music
keyword|running music|/tools/music|/music
keyword|songs for a 9 minute mile|9-minute-mile|/music/pace/9
keyword|running cadence|cadence
keyword|what to wear running in 40 degree weather|/tools/attire-guide
keyword|what to wear running|/tools/attire-guide
keyword|running gloves|/tools/attire-guide
keyword|cold weather running gear|/tools/attire-guide|winter
keyword|running in the rain|/tools/attire-guide|rain
keyword|winter running|/tools/attire-guide|winter
misspelled|pegusus 42|pegasus
misspelled|nike pegassus|pegasus
misspelled|adidas adizero evo sl|evo-sl
misspelled|asics gel nimbas|nimbus
misspelled|sauconey ride|saucony-ride
misspelled|hokka bondi|hoka-bondi
misspelled|brooks adrenalin|adrenaline
misspelled|new ballance 880|new-balance.*880
misspelled|glyceryn 22|glycerin
misspelled|plantar fascitis|plantar|/shoes
misspelled|marathan pace|/pace-chart|/tools/pace
misspelled|half marathon trianing|half-marathon
misspelled|mauren gel|maurten
misspelled|metalica|/music|spotify|/tools/music
misspelled|beyonce halo|halo|spotify|/tools/music
misspelled|dont stop me now|spotify|/tools/music|/music
question|what shoes should i buy|/tools/shoe-selector
question|which shoe is best for a beginner|beginners|/tools/shoe-selector
question|what should i wear if its raining|/tools/attire-guide
question|how fast do i need to run for a 4 hour marathon|4-00|4-hour|/pace-chart|/tools/pace
question|how do i stop my toes going numb|/rundown|lac
question|my shoes hurt my feet|/rundown|/tools/shoe-selector
question|how often should i replace my shoes|how-long-do-running-shoes-last
question|when should i take a gel|how-long-before-a-run-to-take-a-gel|gel
question|what bpm should i run to|/tools/music|bpm|cadence
question|songs to run to|/tools/music|/music
question|music for a 10 minute mile|10-minute-mile|/music/pace/10
question|do i need a stability shoe|stability
question|can i run in the snow|winter|/tools/attire-guide
question|taylor swift|/music/artist/taylor-swift|spotify
question|eminem|/music/artist/eminem|spotify
question|my account|/account
question|save my playlist|/tools/music|/account
question|ghost|brooks-ghost
question|size 12 wide mens|wide
question|contact|/about|/contact|hello
`;
const FRESH = `
number|165 bpm|/music/bpm/165
number|8:30 mile|/pace-chart|/music/pace/8-30|/tools/pace-calculator
number|sub 20 5k|/pace-chart/5k/(19|20)
number|45 minute 10k|/pace-chart/10k/45
number|running at 20 degrees|/tools/attire-guide
number|5 celsius what to wear|/tools/attire-guide
number|6 mph treadmill|/pace-chart/treadmill
number|do i need tights at 35 degrees|/tools/attire-guide
shoe|sacony endorphin speed|saucony-endorphin-speed
shoe|novoblast 5|asics-novablast
shoe|on cloudmonster|/shoes/on-cloudmonster
shoe|mach 7 vs mach 6|/compare/.*mach.*mach
shoe|vaporfly vs adios pro|/compare/.*(vaporfly.*adios-pro|adios-pro.*vaporfly)
shoe|addidas boston 13|adidas.*boston
shoe|cheapest carbon plate shoe|carbon-plate|/shoes/best/.*race
shoe|shoes for high arches|high-arches
shoe|trail shoes|trail
fuel|gu gel with caffeine|/fuel/gels/gu|/fuel/best/(gu|caff)|gels-with-the-most-caffeine
fuel|tailwind|tailwind
fuel|maurten vs gu|maurten-vs-gu|/fuel/compare/.*(maurten.*gu-|gu-.*maurten)
fuel|when to eat before a half marathon|race-morning-breakfast|before-a-long-run|night-before
music|kendrik lamar|/music/artist/kendrick-lamar
music|fleetwood mac|/music/artist/fleetwood-mac
music|mr brightside|brightside
music|hip hop running songs|/music/genre/hip-hop
guide|how to wash running shoes|how-to-clean
guide|earbuds while running|headphones|earbuds
guide|bq time 40 year old man|boston-qualifying
other|garmin watch|/tools/|/shoes$
other|privacy policy|/privacy
`;
const parse = (set, text) => text.trim().split("\n").map((l) => { const [kind, q, ...want] = l.split("|"); return { set, kind, q, want: new RegExp(want.join("|"), "i") }; });
const Q = [...parse("audit", AUDIT), ...parse("fresh", FRESH)];
// The search before December 2026 had no "groups": it always showed the kinds in this order.
const ORDER = ["tool", "shoe", "song", "fuel", "guide"];
const { loadLib } = await import("./bundle-lib.mjs");
const search = base === "offline" ? (process.loadEnvFile(".env.local"), (await loadLib("lib/search.ts")).searchSite) : null;
const rows = [];
for (const { set, kind, q, want } of Q) {
  const data = search ? await search(q, 5) : await (await fetch(`${base}/api/search?q=${encodeURIComponent(q)}`)).json();
  const groups = data.groups ?? ORDER.map((kind) => ({ kind, hits: data[kind] ?? [] }));
  const hits = groups.flatMap(({ kind: k, hits: list }) => list.map((h) => ({ k, title: h.title, href: h.href })));
  const text = (h) => h.href + " " + h.title;
  const result = !hits.length ? "nothing" : want.test(text(hits[0])) ? "first" : hits.some((h) => want.test(text(h))) ? "lower down" : "wrong only";
  rows.push({ set, kind, q, result, n: hits.length, off: hits.filter((h) => h.href.startsWith("http")).length, top: hits.slice(0, 3).map((h) => `${h.k}: ${h.title}`).join(" ; ") });
}
const tally = (l) => ["first", "lower down", "wrong only", "nothing"].map((x) => `${x} ${l.filter((r) => r.result === x).length}`).join(", ");
for (const set of ["audit", "fresh"]) {
  const own = rows.filter((r) => r.set === set);
  console.log(set, own.length, "|", tally(own));
  for (const k of new Set(own.map((r) => r.kind))) console.log("  ", k, own.filter((r) => r.kind === k).length, "|", tally(own.filter((r) => r.kind === k)));
}
console.log("song hits that leave the site for Spotify:", rows.reduce((n, r) => n + r.off, 0));
for (const x of ["nothing", "wrong only", "lower down", "first"]) { console.log("\n== " + x); for (const r of rows.filter((y) => y.result === x)) console.log(`  [${r.kind}] ${r.q}${r.top ? "  ->  " + r.top : ""}`); }
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(rows, null, 1));
