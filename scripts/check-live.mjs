// Production catalog and page checks for npm run check:tools. Read-only:
// public page loads plus the public (anon) catalog read the site itself uses.
//   node scripts/check-live.mjs [https://runnertoolkit.com]
// Production sits behind Vercel Bot Protection: set RTK_CHECK_KEY (the
// firewall rule "Tool check skips bot checks" lets requests carrying it in
// x-rtk-check through). It is sent to runnertoolkit.com only.
import "./load-env.mjs";
import { registerHooks, createRequire } from "node:module";
import { readFileSync } from "node:fs";

registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "./reach" ? "./reach.ts" : specifier, context);
  }
});
const { buildPlaylist, CADENCE_MIN, CADENCE_MAX, unpackSong } = await import("../lib/music/shared.ts");
const { parse } = createRequire(import.meta.url)("next/dist/compiled/node-html-parser");

const origin = process.argv[2] ?? "https://runnertoolkit.com";
const key = process.env.RTK_CHECK_KEY ?? "";
const failures = [];
const passed = [];
const fail = (area, message) => failures.push(`${area}: ${message}`);
const ok = (line) => { passed.push(line); console.log("  ✓ " + line); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, { attempt = 0, accept = "text/html" } = {}) {
  const url = new URL(path, origin);
  const headers = { accept, "user-agent": "RunnerToolkitCheck/1.0 (+https://runnertoolkit.com)" };
  if (key && url.origin === origin) headers["x-rtk-check"] = key;
  const res = await fetch(url, { redirect: "manual", headers, signal: AbortSignal.timeout(60000) })
    .catch((error) => ({ status: 0, error, text: async () => "", headers: new Headers() }));
  if (res.status === 429 && res.headers.get("x-vercel-mitigated")) {
    throw new Error(`${path}: Vercel Bot Protection challenged the check. Set RTK_CHECK_KEY to the key in the "Tool check skips bot checks" firewall rule.`);
  }
  if ((res.status === 0 || res.status >= 500) && attempt < 2) {
    await sleep(3000);
    return get(path, { attempt: attempt + 1, accept });
  }
  return { status: res.status, location: res.headers.get("location"), text: res.status === 200 ? await res.text() : "" };
}

async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

// ---------- The live catalog (the same public read the site makes) ----------
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !anon) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (public values).");
  process.exit(2);
}
const rest = await fetch(`${supabaseUrl}/rest/v1/shoe_models?select=item_key,name,brand,price,image_url,release_date&is_active=eq.true&order=item_key&limit=5000`, {
  headers: { apikey: anon, authorization: "Bearer " + anon }
});
const shoes = rest.ok ? await rest.json() : [];
if (!rest.ok || shoes.length < 100) {
  console.error(`Catalog read failed: ${rest.status} (${shoes.length} rows)`);
  process.exit(2);
}
const active = new Map(shoes.map((s) => [s.item_key, s]));

console.log(`\nCatalog: ${shoes.length} active shoes`);

// Lineups: every model in data/brand-lineups-2026.json is an active shoe.
const lineups = JSON.parse(readFileSync(new URL("../data/brand-lineups-2026.json", import.meta.url), "utf8"));
const REQUIRED = ["Nike", "Brooks", "Hoka", "ASICS", "Saucony", "New Balance", "Adidas", "On", "Puma", "Altra", "Mizuno"];
let lineupCount = 0;
for (const brand of REQUIRED) {
  const models = lineups.brands[brand];
  if (!models?.length) { fail("Lineups", `${brand} has no lineup in data/brand-lineups-2026.json`); continue; }
  const missing = models.filter((m) => !active.has(m.item_key)).map((m) => m.item_key);
  lineupCount += models.length;
  if (missing.length) fail("Lineups", `${brand} current models missing from the live catalog: ${missing.join(", ")}`);
}
if (!failures.some((f) => f.startsWith("Lineups"))) ok(`2026 road lineups: all ${lineupCount} current models from ${REQUIRED.length} brands are live`);

// Every active shoe: price, photo, page, retailer link.
const RETAILERS = /(^|\.)(runningwarehouse|fleetfeet|amazon|dickssportinggoods|holabirdsports|runnersplus|zappos|roadrunnersports)\.com$/;
const today = new Date().toISOString().slice(0, 10);
const noPrice = [], noPhoto = [], badPhoto = [], badPage = [], noRetailer = [];
await pool(shoes, 6, async (shoe) => {
  if (!(shoe.price > 0)) noPrice.push(shoe.item_key);
  if (!shoe.image_url) noPhoto.push(shoe.item_key);
  else {
    const img = await fetch(shoe.image_url, { method: "HEAD", signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!img?.ok || !/^image\//.test(img.headers.get("content-type") ?? "")) badPhoto.push(`${shoe.item_key} (${img?.status ?? "network"})`);
  }
  const page = await get(`/shoes/${shoe.item_key}`);
  if (page.status !== 200) { badPage.push(`${shoe.item_key} (${page.status}${page.location ? " → " + page.location : ""})`); return; }
  const doc = parse(page.text);
  const problems = [];
  if (!doc.querySelector("h1")?.text.trim()) problems.push("no heading");
  const photo = doc.querySelector('img[alt$="running shoe, side view"]')?.getAttribute("src");
  if (shoe.image_url && !photo) problems.push("photo not on page");
  // The label "list price" sits inside the same element.
  const price = doc.querySelector(".shoe-detail-price .clock")?.text.replace("list price", "").trim();
  if (shoe.price > 0 && price !== `$${shoe.price}`) problems.push(`price shows ${price ?? "nothing"}, catalog $${shoe.price}`);
  if (problems.length) badPage.push(`${shoe.item_key} (${problems.join("; ")})`);
  const links = doc.querySelectorAll(".tag-grid a[href]").map((a) => {
    try { return new URL(a.getAttribute("href")); } catch { return null; }
  }).filter((u) => u && u.protocol === "https:");
  if (!links.some((u) => RETAILERS.test(u.hostname))) noRetailer.push(shoe.item_key);
});
const report = (list, area, what, good) => (list.length ? fail(area, `${list.length} ${what}: ${list.sort().join(", ")}`) : ok(good));
report(noPrice, "Catalog", "active shoes with no price", `every active shoe has a price`);
report(noPhoto, "Catalog", "active shoes with no photo", `every active shoe has a photo`);
report(badPhoto, "Catalog", "photos that don't load", `all ${shoes.length - noPhoto.length} photos load`);
report(badPage, "Shoe pages", "shoe pages with problems", `all ${shoes.length} shoe pages load with name, photo and price`);
report(noRetailer, "Shoe pages", "shoe pages without a retailer link", `every shoe page links to a retailer`);
const future = shoes.filter((s) => s.release_date && s.release_date > today).length;
if (future) console.log(`  · ${future} active shoes are pre-release (release date after ${today})`);

// ---------- Sitemap sample for compare pages ----------
const sitemap = await get("/sitemap.xml", { accept: "application/xml" });
const paths = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, v]) => new URL(v).pathname);
if (sitemap.status !== 200 || paths.length < 1000) fail("Sitemap", `sitemap.xml returned ${sitemap.status} with ${paths.length} URLs`);
const compares = paths.filter((p) => p.startsWith("/shoes/compare/"));
// A different slice of compare pages each day; the sitemap crawl loads all of them.
const day = Math.floor(Date.now() / 86400000);
const sample = Array.from({ length: Math.min(20, compares.length) }, (_, i) => compares[(day * 20 + i * 97) % compares.length]);
const badCompare = [];
await pool(sample, 4, async (path) => {
  const [a, b] = path.slice("/shoes/compare/".length).split("-vs-");
  const page = await get(path);
  if (page.status !== 200) return badCompare.push(`${path} (${page.status})`);
  const doc = parse(page.text);
  const hrefs = new Set(doc.querySelectorAll("a[href]").map((x) => x.getAttribute("href")));
  const problems = [];
  for (const id of [a, b]) {
    if (!active.has(id)) problems.push(`${id} is not an active shoe`);
    if (!hrefs.has(`/shoes/${id}`)) problems.push(`no link to /shoes/${id}`);
  }
  if (!doc.querySelector(".vs-table")) problems.push("no comparison table");
  if (problems.length) badCompare.push(`${path} (${problems.join("; ")})`);
});
report(badCompare, "Compare pages", "compare pages with problems", `${sample.length} of ${compares.length} compare pages: both shoes linked, table present`);

// ---------- Music: every BPM from 140 to 200 ----------
const lib = await get("/api/music/library?v=2", { accept: "application/json" });
let library = [];
try { library = JSON.parse(lib.text).rows.map(unpackSong); } catch {}
if (lib.status !== 200 || library.length < 1000) fail("Music", `library API returned ${lib.status} with ${library.length} songs`);
const thinBpm = [], badBpmPage = [], thinPlaylist = [];
const bpms = Array.from({ length: CADENCE_MAX - CADENCE_MIN + 1 }, (_, i) => CADENCE_MIN + i);
for (const bpm of bpms) {
  // The /music/bpm pages' rule (lib/content/music.ts songsForBpm): the beat, or a half-time beat within a step.
  const onBeat = library.filter((s) => s.b === bpm || Math.abs(s.b * 2 - bpm) <= 1).length;
  if (library.length && onBeat < 10) thinBpm.push(`${bpm} (${onBeat})`);
  if (library.length) {
    const phases = buildPlaylist(library, { steps: bpm, energy: 2, minutes: 45, genres: [], runType: "easy", seed: 1 });
    const tracks = phases.flatMap((p) => p.tracks);
    if (tracks.length < 8) thinPlaylist.push(`${bpm} (${tracks.length} songs)`);
  }
}
await pool(bpms, 4, async (bpm) => {
  const page = await get(`/music/bpm/${bpm}`);
  const songs = (page.text.match(/aria-label="Play a preview of /g) ?? []).length;
  if (page.status !== 200 || songs < 10) badBpmPage.push(`/music/bpm/${bpm} (${page.status}, ${songs} songs)`);
});
report(thinBpm, "Music", "BPMs with fewer than 10 songs in the library", `library: ${library.length} songs, at least 10 on the beat at every BPM from ${CADENCE_MIN} to ${CADENCE_MAX}`);
report(thinPlaylist, "Music", "cadences where the Music Finder builds a short playlist", `Music Finder builds a 45-minute playlist at every cadence from ${CADENCE_MIN} to ${CADENCE_MAX}`);
report(badBpmPage, "Music", "BPM pages with problems", `/music/bpm/${CADENCE_MIN} to /music/bpm/${CADENCE_MAX} all list songs`);

// ---------- Fuel plans and pace charts render server-side ----------
const sampled = (prefix, n) => paths.filter((p) => p.startsWith(prefix)).filter((_, i, all) => i % Math.max(1, Math.floor(all.length / n)) === 0).slice(0, n);
const badPlan = [];
await pool([...sampled("/fuel/plan/", 6), ...sampled("/pace-chart/", 6)], 4, async (path) => {
  const page = await get(path);
  const doc = page.status === 200 ? parse(page.text) : null;
  if (!doc || !doc.querySelector("h1") || !doc.querySelector("table, ol, ul")) badPlan.push(`${path} (${page.status})`);
});
report(badPlan, "Fuel and pace pages", "pages with problems", `fuel plan and pace chart pages render (12 sampled)`);

console.log(`\n${passed.length} passed, ${failures.length} failed`);
for (const f of failures) console.log("  ✗ " + f);
process.exit(failures.length ? 1 : 0);
