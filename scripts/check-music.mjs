/*
 * The music logic on a made-up library: song order, seasons, playlist length,
 * New mix, Clean only, small genres, links and damaged saved data.
 *   node scripts/check-music.mjs
 * No network and no database.
 */
import fs from "node:fs";
import { loadLib } from "./dev/bundle-lib.mjs";

const m = await loadLib("lib/music/shared.ts");
const store = await loadLib("lib/music/finder-store.ts");
const share = await loadLib("lib/music/share.ts");
const weekly = await loadLib("lib/music/weekly.ts");
let failed = 0;
const is = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const yes = (name, value, detail = "") => is(name + (value ? "" : ` (${detail})`), Boolean(value), true);

/* A library with a known shape: 3,000 songs, 400 artists, every tempo, a few genres. */
let n = 7;
const rand = () => (n = (n * 48271) % 2147483647) / 2147483647;
const id = (i) => `${i.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
const G = ["pop", "hip-hop", "rock", "electronic"];
const library = Array.from({ length: 3000 }, (_, i) => ({
  id: id(i), t: `Song ${i}`, a: `Artist ${Math.floor(rand() * 400)}`, b: 60 + Math.floor(rand() * 140), e: Math.floor(rand() * 4),
  g: [G[i % 4], ...(i % 600 === 0 ? ["punk"] : [])], i: null, s: null, d: i, p: Math.floor(rand() * 100), len: 130 + Math.floor(rand() * 160),
  ...(i % 10 === 0 ? {} : { x: i % 3 === 0 ? 1 : 0 })
}));
const song = (over) => ({ id: "x", t: "Song", a: "Artist", b: 160, e: 2, g: [], i: null, s: null, d: 1, p: 90, len: 200, ...over });
const request = { steps: 166, energy: 2, minutes: 45, genres: [], runType: "easy", seed: 1 };
const tracks = (mix) => mix.flatMap((p) => p.tracks);
const seconds = (mix) => tracks(mix).reduce((sum, t) => sum + t.song.len, 0);

/* Order */
const score = m.runScore;
yes("a lively hit beats a quiet hit", score(song({})) > score(song({ e: 0 })));
yes("a running song beats a bigger one", score(song({ h: 1, p: 80 })) > score(song({ p: 99 })));
yes("a beat for every step beats two steps a beat", score(song({ b: 160 })) > score(song({ b: 80 })));
yes("a remix sits below the original", score(song({ t: "Song (Club Remix)" })) < score(song({})));
yes("a BPM we aren't sure of drops down", score(song({ q: 1 })) < score(song({})));
yes("a seasonal song sits below the rest", score(song({ t: "Jingle Bells" })) < score(song({})));
is("no artist twice in the first 12", new Set(m.mixArtists(m.byRun(library)).slice(0, 12).map((s) => s.a)).size, 12);
is("nothing is lost by the order", new Set(m.mixArtists(m.byRun(library)).map((s) => s.id)).size, library.length);

/* Slow songs and steps */
is("a ballad at 80 BPM is not a running song", m.runnable(song({ b: 80, e: 0 })), false);
is("a lively one at 80 is", m.runnable(song({ b: 80, e: 2 })), true);
is("120 BPM lands on no stride", m.stepsFor(120), null);

/* Paces */
for (const [text, want] of [["9:30", 570], ["9", 540], ["7:75", null], ["8:5", null], ["", null], ["2:00", null], ["99:99", null], ["<b>", null]]) is(`pace "${text}"`, m.parsePace(text), want);
is("10:00 a mile is still 162 steps", m.cadenceForPace(600, "mi"), 162);

/* Seasons */
const on = (month, day) => new Date(2026, month - 1, day);
const xmas = { t: "Underneath the Tree", a: "Kelly Clarkson" };
is("Christmas songs wait for November 20", [m.inSeason(xmas, on(7, 1)), m.inSeason(xmas, on(11, 19)), m.inSeason(xmas, on(11, 20)), m.inSeason(xmas, on(12, 31)), m.inSeason(xmas, on(1, 1))], [false, false, true, true, false]);
is("Halloween songs get two weeks", [m.inSeason({ t: "Monster Mash" }, on(10, 14)), m.inSeason({ t: "Monster Mash" }, on(10, 31)), m.inSeason({ t: "Monster Mash" }, on(12, 1))], [false, true, false]);
for (const [t, a] of [["Santa Monica", "Everclear"], ["Santa Fe", "Beirut"], ["December, 1963 (Oh, What a Night!)", "Four Seasons"], ["Snow (Hey Oh)", "Red Hot Chili Peppers"], ["I'll Be Home", "Randy Newman"], ["White Winter Hymnal", "Fleet Foxes"]]) is(`"${t}" is not a holiday song`, m.isHoliday({ t, a }), false);
for (const t of ["All I Want for Christmas Is You", "Sleigh Ride", "Feliz Navidad", "Santa Tell Me", "Let It Snow! Let It Snow! Let It Snow!"]) is(`"${t}" is`, m.isHoliday({ t }), true);

/* Playlist length: every run length, stride and run type. */
let worst = 0;
let doubled = 0;
let crowded = 0;
for (const minutes of [20, 30, 45, 60, 90, 120]) for (const steps of [140, 150, 160, 166, 172, 180, 190, 200]) for (const runType of ["easy", "tempo", "race"]) {
  const mix = m.buildPlaylist(library, { ...request, minutes, steps, runType });
  worst = Math.max(worst, Math.abs(seconds(mix) - minutes * 60));
  const all = tracks(mix);
  if (new Set(all.map((t) => t.song.id)).size !== all.length) doubled += 1;
  const by = {};
  for (const t of all) by[t.song.a] = (by[t.song.a] ?? 0) + 1;
  if (Math.max(...Object.values(by)) > 2) crowded += 1;
}
yes(`144 mixes land within a minute of the time asked for (worst ${worst} s)`, worst <= 60, worst);
is("no song twice, no artist three times", [doubled, crowded], [0, 0]);

/* New mix */
const mixes = [];
const recent = [];
for (let seed = 1; seed <= 12; seed += 1) {
  const ids = tracks(m.buildPlaylist(library, { ...request, seed, recent: new Set(recent.slice(-4).flat()) })).map((t) => t.song.id);
  mixes.push(ids);
  recent.push(ids);
}
is("each New mix shares no song with the one before", mixes.slice(1).filter((ids, i) => ids.some((x) => mixes[i].includes(x))).length, 0);
is("the first mix is the same for everyone", tracks(m.buildPlaylist(library, request)).map((t) => t.song.id), mixes[0]);

/* The last song of each part is chosen for its length, but never at any price. */
const poor = Array.from({ length: 400 }, (_, i) => ({ ...library[0], id: id(9000 + i), t: `Filler ${i}`, a: `Nobody ${i}`, b: 156 + (i % 24), e: 0, p: 0, len: 46 + (i % 200), x: 0 }));
const withPoor = [...library, ...poor];
const poorIds = new Set(poor.map((s) => s.id));
let filler = 0;
for (const steps of [150, 156, 160, 166, 172, 178, 186]) for (const minutes of [20, 30, 45, 60]) for (const runType of ["easy", "race"]) filler += tracks(m.buildPlaylist(withPoor, { ...request, steps, minutes, runType })).filter((t) => poorIds.has(t.song.id)).length;
is("a song nobody would pick isn't picked for its length", filler, 0);
const rockBefore = [];
let again = 0;
for (let seed = 1; seed <= 8; seed += 1) {
  const ids = tracks(m.buildPlaylist(library, { ...request, minutes: 30, genres: ["rock"], seed, recent: new Set(rockBefore.flat()) })).map((t) => t.song.id);
  if (rockBefore.length && ids.some((x) => rockBefore.at(-1).includes(x))) again += 1;
  rockBefore.push(ids);
}
is("New mix in one genre doesn't repeat the last one either", again, 0);
yes("a title about sexual violence never comes first", score(song({ t: "Rape Me", p: 99 })) < score(song({ p: 10 })));

/* This week's mix */
is("a week starts on Monday, over a new year too", [new Date(2026, 11, 20, 23, 59), new Date(2026, 11, 21), new Date(2026, 11, 27), new Date(2027, 0, 1), new Date(2027, 0, 4)].map((d) => weekly.weekOf(d)), ["2026-12-14", "2026-12-21", "2026-12-21", "2026-12-28", "2027-01-04"]);
is("its name", weekly.weekName("2026-12-21"), "December 21");
const { seed: _seed, ...run } = request;
let mineWeekly = weekly.parseWeekly(null, () => 0.4);
const weeks = [];
for (let i = 0; i < 12; i += 1) {
  const made = weekly.weeklyMix(library, run, mineWeekly, weekly.weekOf(new Date(2026, 11, 21 + i * 7)));
  mineWeekly = weekly.parseWeekly(JSON.stringify(made.saved));
  weeks.push(tracks(made.mix).map((t) => t.song.id));
}
is("no weekly mix repeats a song from the four before it", weeks.filter((ids, i) => weeks.slice(Math.max(0, i - 4), i).flat().some((x) => ids.includes(x))).length, 0);
is("opening it again the same week gives the same mix", tracks(weekly.weeklyMix(library, run, mineWeekly, mineWeekly.weeks[0].week).mix).map((t) => t.song.id), weeks[11]);
yes("two runners get different mixes", JSON.stringify(tracks(weekly.weeklyMix(library, run, weekly.parseWeekly(null, () => 0.1), "2026-12-21").mix).map((t) => t.song.id)) !== JSON.stringify(weeks[0]));
for (const bad of ["{oops", "7", "[]", '{"me":"x","weeks":7}', '{"me":4,"weeks":[null,{"week":"x"},{"week":"2026-12-21","ids":[4]}]}']) is(`damaged weekly data ${bad}`, weekly.parseWeekly(bad).weeks, []);

/* Clean only, small genres */
const cleanMix = tracks(m.buildPlaylist(library, { ...request, clean: true }));
yes("Clean only holds nothing explicit and nothing unmarked", cleanMix.length > 8 && cleanMix.every((t) => t.song.x === 0));
const punk = tracks(m.buildPlaylist(library, { ...request, genres: ["punk"] }));
yes("a genre that runs out says so on every filler", punk.every((t) => (t.why === m.OTHER_GENRE) === !t.song.g.includes("punk")));
yes("and still fills the run", punk.length > 8);
const rock = tracks(m.buildPlaylist(library, { ...request, genres: ["rock"] }));
yes("a big genre needs no filler", rock.every((t) => t.song.g.includes("rock")));
yes("an off-beat mix keeps to a third or so", (() => { const t = tracks(m.buildPlaylist(library, { ...request, offBeat: true })); const off = t.filter((x) => !m.stepsFor(x.song.b)).length; return off > 0 && off <= t.length / 2; })());

/* Search, typed the way people type */
const shelf = [["Don't Stop Me Now", "Queen"], ["Thunderstruck", "AC/DC"], ["99 Problems", "JAŸ-Z"], ["TiK ToK", "Ke$ha"], ["So What", "P!nk"], ["Halo", "Beyoncé"], ["Sweet Child O' Mine", "Guns N' Roses"], ["High Hopes", "Panic! At The Disco"]].map(([t, a], i) => song({ id: String(i), t, a }));
for (const [typed, want] of [["dont stop", "Don't Stop Me Now"], ["don’t stop me", "Don't Stop Me Now"], ["acdc", "Thunderstruck"], ["ac/dc", "Thunderstruck"], ["jay z", "99 Problems"], ["jay-z", "99 Problems"], ["kesha", "TiK ToK"], ["pink", "So What"], ["p!nk", "So What"], ["beyonce halo", "Halo"], ["sweet child o mine", "Sweet Child O' Mine"], ["panic at the disco", "High Hopes"]]) is(`search "${typed}"`, m.searchSongs(shelf, typed).map((s) => s.t), [want]);
is("an artist's own songs come before a title that matches", m.searchSongs([song({ id: "1", t: "Pink + White", a: "Frank Ocean", p: 99 }), song({ id: "2", t: "So What", a: "P!nk", p: 80 })], "pink", 160).map((s) => s.a)[0], "P!nk");
is("even when their song is off the beat", m.searchSongs([song({ id: "1", t: "Pink + White", a: "Frank Ocean", p: 99 }), song({ id: "2", t: "So What", a: "P!nk", b: 126, p: 80 })], "p!nk", 160).map((s) => s.a)[0], "P!nk");
is("a small act doesn't outrank the hit people mean", m.searchSongs([song({ id: "1", t: "Thunder", a: "Imagine Dragons", b: 168, p: 97 }), song({ id: "2", t: "Backstreet", a: "Thunder", p: 25 })], "thunder", 160).map((s) => s.a)[0], "Imagine Dragons");
is("search for only punctuation finds nothing", m.searchSongs(shelf, " ' / "), []);

/* The packed library the browser downloads. */
is("songs survive packing", m.unpackSong(JSON.parse(JSON.stringify(m.packSong(song({ x: 1, h: 1, q: 1 }))))), song({ x: 1, h: 1, q: 1 }));
is("not marked stays not marked", "x" in m.unpackSong(m.packSong(song({}))), false);

/* Links */
const link = (q) => store.fromLink(store.DEFAULTS, new URLSearchParams(q));
is("steps=170", (({ steps }) => steps)(store.planOf(link("steps=170"), null)), 170);
is("steps=140 and 200 reach the ends", ["140", "200"].map((s) => store.planOf(link("steps=" + s), null).steps), [140, 200]);
is("nonsense changes nothing", link("steps=999&minutes=abc&genre=xx&run=nope&pace=99:99&feel=2"), null);
is("a race plan's link", (({ runType, pace, minutes, mode }) => ({ runType, pace, minutes, mode }))(link("run=race&minutes=110&pace=8:30&unit=mi")), { runType: "race", pace: "8:30", minutes: 110, mode: "pace" });

/* The runner's own steps */
const mine = { ...store.DEFAULTS, mode: "steps" };
is("own steps are used as they are, 140 to 200", [140, 143, 168, 197, 200].map((s) => store.planOf(mine, s).steps), [140, 143, 168, 197, 200]);
is("beyond that, the closest", [130, 210].map((s) => store.planOf(mine, s).steps), [140, 200]);
is("a nudge stops at the end, and one press back shows", (() => { let i = mine; for (let k = 0; k < 9; k += 1) i = { ...i, nudge: store.nudged(i, 190, 3) }; const top = store.planOf(i, 190).steps; return [top, store.planOf({ ...i, nudge: store.nudged(i, 190, -3) }, 190).steps]; })(), [200, 197]);
is("undo keeps the stride a mix was built for", store.planOf(store.settingsOf(mine, store.keyOf(mine, 168, true), 176).inputs, 176).steps, 168);
for (const key of ["", "abc", "999|1", "NaN|x|", "k"]) is(`undo with a damaged key "${key}"`, store.planOf(store.settingsOf(mine, key, 176).inputs, 176).steps, 176);

/* Saved data */
const songs = new Map(library.map((s) => [s.id, s]));
const mix = m.buildPlaylist(library, request);
const raw = store.packStore({ ...store.DEFAULTS, minutes: 45, genres: ["rock"] }, mix, "k", true);
const back = store.parseStore(raw);
is("a stored playlist comes back whole", [store.loadPhases(back.phases, songs), back.inputs.genres, back.key, back.edited], [mix, ["rock"], "k", true]);
const shared = share.decodeMix(share.encodeMix(mix), songs);
is("a mix link comes back in order", tracks(shared.mix).map((t) => t.song.id), tracks(mix).map((t) => t.song.id));

const junk = [null, 0, 1, -1, 1e99, "", "x", "{}", [], {}, [null], { a: 1 }, true, [[]], "steps", NaN];
const any = () => junk[Math.floor(rand() * junk.length)];
let survived = 0;
for (let i = 0; i < 40000; i += 1) {
  const phase = () => (rand() < 0.3 ? any() : { id: rand() < 0.5 ? "main" : any(), label: any(), note: any(), steps: rand() < 0.5 ? 166 : any(), tracks: rand() < 0.3 ? any() : [any(), { id: rand() < 0.6 ? id(5) : any(), why: any(), slot: rand() < 0.3 ? any() : { phase: rand() < 0.6 ? "main" : any(), steps: rand() < 0.6 ? 166 : any(), energy: rand() < 0.6 ? 2 : any() } }] });
  const inputs = rand() < 0.2 ? any() : Object.fromEntries(Object.keys(store.DEFAULTS).map((k) => [k, any()]));
  const text = JSON.stringify(rand() < 0.1 ? any() : { inputs, phases: rand() < 0.2 ? any() : [phase(), phase()], key: any(), edited: any() });
  const parsed = store.parseStore(rand() < 0.05 ? text?.slice(0, 20) : text) ?? { inputs: store.DEFAULTS, phases: [] };
  const plan = store.planOf(parsed.inputs, rand() < 0.5 ? null : 168);
  const list = store.loadPhases(parsed.phases, songs);
  if (!(plan.steps >= 140 && plan.steps <= 200 && [0, 1, 2, 3].includes(plan.energy))) throw new Error("bad plan from " + text);
  // What the page does with each row.
  for (const p of list) for (const t of p.tracks) m.fitOf(t.song, t.slot.steps);
  share.encodeMix(list);
  store.keyOf(parsed.inputs, null, false);
  for (const s of store.parseAdded(JSON.stringify([any(), { id: "a", t: any(), a: "b", b: any(), g: any() }]))) m.searchSongs([s], "a");
  survived += 1;
}
is("40,000 damaged saves read without a crash", survived, 40000);
for (const added of ["{}", "null", "[1]", "{oops", '[{"id":"a","t":"T","a":"A","b":"170"}]']) is(`added songs ${added}`, store.parseAdded(added), []);
is("an added song keeps its unsure BPM", store.parseAdded(JSON.stringify([song({ q: 1 })]))[0]?.q, 1);
is("one damaged setting doesn't cost the others", (({ minutes, genres, runType }) => ({ minutes, genres, runType }))(store.parseInputs({ minutes: 60, genres: null, runType: "tempo", nudge: "x" })), { minutes: 60, genres: [], runType: "tempo" });

/* The reviewed fixes file */
const fixes = JSON.parse(fs.readFileSync(new URL("../data/music-corrections.json", import.meta.url), "utf8"));
const rows = Object.entries(fixes.songs);
yes("every fix names a song, what it replaces and why", rows.every(([key, f]) => /^[0-9a-f-]{36}$/.test(key) && f.title && f.artist && (f.bpm ? f.was && f.why && f.bpm !== f.was : f.wrongSpotify)));
const { isWrongSpotify } = await loadLib("lib/music/corrections.ts");
const [wrongId, wrongFix] = rows.find(([, f]) => f.wrongSpotify);
is("a Spotify id we know is wrong is told apart from the right one", [isWrongSpotify(wrongId, wrongFix.wrongSpotify), isWrongSpotify(wrongId, "another"), isWrongSpotify(wrongId, null), isWrongSpotify("no-fix", null)], [true, false, false, false]);
const marks = Object.values(JSON.parse(fs.readFileSync(new URL("../data/music-deezer.json", import.meta.url), "utf8")).tracks);
yes(`every Deezer mark is 0, 1 or 2 (${marks.length} songs)`, marks.every(([x, rank]) => [0, 1, 2].includes(x) && Number.isInteger(rank)));

console.log(failed ? `\n${failed} failed` : "\nAll music checks passed");
process.exit(failed ? 1 : 0);
