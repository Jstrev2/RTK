// The drawn outline on top of the real photo, at full size, to check a trace by eye.
//   node scripts/xray/overlay.mjs <photos dir> <out dir> [--references <dir>] [--traces <dir>] [--sheet <file>] [id ...]
// Reads data/shoe-xray.json, or one <id>.json per shoe from --traces while a trace is being made.
// Pink: the outline the site draws (after it has been turned into curves). Blue: foam line. Yellow: side panel edge. Green: rubber.
// Also saves <id>-paint.png: the photo beside the outline filled with the colors in the trace.
// Prints how much of the photo's shoe and the drawn shape overlap. A good trace is 0.97 or more.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { loadLib, root } from "../dev/bundle-lib.mjs";
import { isShoe, readPhoto } from "./photo.mjs";

const args = process.argv.slice(2);
const take = (name) => { const at = args.indexOf(name); return at < 0 ? "" : args.splice(at, 2)[1]; };
const references = take("--references"), traces = take("--traces"), sheet = take("--sheet");
const [photos, out, ...asked] = args;
const { shoeShape, profileHeights, smoothPath, traceProblems, LENGTH } = await loadLib("lib/shoe-shape.ts");
const registry = traces ? null : JSON.parse(fs.readFileSync(path.join(root, "data/shoe-xray.json"), "utf8")).shoes;
const catalog = new Map(JSON.parse(fs.readFileSync(path.join(root, "data/shoe-models-authored.json"), "utf8")).map((row) => [row.item_key, row]));
const facts = JSON.parse(fs.readFileSync(path.join(root, "data/shoe-facts.json"), "utf8"));
const ids = asked.length ? asked : Object.keys(registry);
fs.mkdirSync(out, { recursive: true });

const results = await Promise.all(ids.map(async (id) => {
  const entry = registry ? registry[id] : JSON.parse(fs.readFileSync(path.join(traces, `${id}.json`), "utf8"));
  const row = catalog.get(id);
  const input = { ...(entry.profile ? profileHeights(entry.trace) : { heel: row.stack, forefoot: facts[id].specs.forefoot }), trace: entry.trace, pads: entry.pads, toeBox: row.toe_box, cushion: row.cushion, plate: Boolean(entry.plate?.kind === "full"), inserts: entry.inserts };
  const problems = traceProblems(input);
  if (problems.some((p) => /needs|isn't two|off the shoe/.test(p))) { console.log(`${id}: ${problems.join("; ")}`); return null; }
  const s = shoeShape(input);
  let fileOrBuffer = path.join(photos, `${id}.webp`);
  if (entry.photo.reference) {
    if (!references) throw new Error(`${id}: supply --references with the original side view from ${entry.photo.reference.source}`);
    const original = fs.readFileSync(path.join(references, `${id}.image`));
    if (crypto.createHash("sha256").update(original).digest("hex") !== entry.photo.reference.sha256) throw new Error(`${id}: side view changed`);
    // Same 900 by 600 registration as the reviewed box. Keep the catalog image unchanged.
    const side = await sharp(original).flatten({ background: "#fff" }).trim({ threshold: 21 }).png().toBuffer();
    fileOrBuffer = await sharp(side).resize(800, 510, { fit: "contain", background: "#fff" })
      .extend({ left: 50, right: 50, top: 45, bottom: 45, background: "#fff" }).png().toBuffer();
  }
  const photo = await readPhoto(fileOrBuffer, entry.photo.flip);
  const [x0, x1, ground] = entry.photo.box, k = 2, L = x1 - x0;
  const place = ([x, y]) => [(x0 + (x / 100) * L) * k, (ground - (y / 100) * L) * k];
  const mm = ([x, y]) => place([(x / LENGTH) * 100, (y / LENGTH) * 100]);
  // The outline as the drawings rebuild it: the sole's cut edge below, the upper's own curves above.
  const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
  const sole = [...steps(160).map((t) => [t * LENGTH, s.ground(t)])];
  const upper = [...steps(40).map((v) => s.skin(0, v)), ...steps(200).filter((t) => t > s.peak && t < s.along(1)).map((t) => [t * LENGTH, s.top(t)]), ...steps(40).reverse().map((v) => s.skin(Math.PI, v))].map(([x, y]) => [x, y]);
  const upperEnd = upper.at(-1)[0], upperStart = upper[0][0];
  upper.push(...steps(80).reverse().map((t) => [t * LENGTH, s.wall(t) - 1]).filter(([x]) => x < upperEnd && x > upperStart));
  const edge = [...steps(40).map((u) => s.edge(0, s.ground(0) + (s.wall(0) - s.ground(0)) * u)), ...steps(40).map((u) => s.edge(Math.PI, s.wall(1) + (s.ground(1) - s.wall(1)) * u))].map(([x, y]) => [x, y]);
  const heel = edge.slice(0, 41), toe = edge.slice(41);
  const soleShape = [...heel, ...steps(160).map((t) => [t * LENGTH, s.wall(t)]).filter(([x]) => x > heel.at(-1)[0] && x < toe[0][0]), ...toe, ...sole.filter(([x]) => x > heel[0][0] && x < toe.at(-1)[0]).reverse()];
  const d = (pts, close) => pts.map((p, i) => (i ? "L" : "M") + mm(p).map((v) => v.toFixed(1)).join(" ")).join("") + (close ? "Z" : "");
  const W = photo.w * k, H = photo.h * k;
  const svg = (inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" fill="none">${inner}</svg>`);
  const line = (pts, c) => `<path d="${smoothPath(pts, place, false)}" stroke="${c}" stroke-width="2.4"/>`;
  const pad = entry.pads.map(([a, b]) => { const p = place([a, -0.9]), q = place([b, -0.9]); return `<path d="M${p.join(" ")}L${q.join(" ")}" stroke="#00a03c" stroke-width="5"/>`; }).join("");
  const file = path.join(out, `${id}-overlay.png`);
  const raw = { raw: { width: photo.w, height: photo.h, channels: 3 } };
  await sharp(photo.data, raw).resize(W, H, { kernel: "lanczos3" }).composite([{ input: svg(
    `<path d="${d(upper, true)}" fill="#ff00aa" fill-opacity=".13" stroke="#ff00aa" stroke-width="2.4"/><path d="${d(soleShape, true)}" fill="#ff00aa" fill-opacity=".2" stroke="#ff00aa" stroke-width="2.4"/>` +
    line(entry.trace.wall, "#0077ff") + line(entry.trace.throat, "#e0a800") + pad +
    (entry.tabs ?? []).map((tab) => line(tab.p, "#ff00aa")).join("")) }]).png().toFile(file);
  // The colors on their own, beside the photo.
  const areas = (on) => (entry.paint ?? []).filter((area) => area.on === on).map((area, i) => {
    const key = `${on}${i}`;
    const [a, b] = area.g ? [place([area.g[0], area.g[1]]), place([area.g[2], area.g[3]])] : [];
    const fade = area.c2 && area.g ? `<linearGradient id="${key}" gradientUnits="userSpaceOnUse" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"><stop stop-color="${area.c}"/><stop offset="1" stop-color="${area.c2}"/></linearGradient>` : "";
    const c = fade ? `url(#${key})` : area.c;
    const shape = smoothPath(area.p, place, !area.w, area.hard);
    return fade + (area.w ? `<path d="${shape}" stroke="${c}" stroke-width="${(area.w / 100) * L * k}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${shape}" fill="${c}"/>`);
  }).join("");
  const c = entry.colors;
  const strip = entry.pads.map(([a, b, , color]) => `<path d="${d(steps(30).map((v) => a / 100 + ((b - a) / 100) * v).flatMap((t) => [[t * LENGTH, s.ground(t)]]).concat(steps(30).reverse().map((v) => a / 100 + ((b - a) / 100) * v).map((t) => [t * LENGTH, s.base(Math.min(b / 100 - 1e-3, Math.max(a / 100 + 1e-3, t)))])), true)}" fill="${color ?? c.rubber}"/>`).join("");
  const outline = `${smoothPath(entry.trace.upper, place, false)}${smoothPath([...entry.trace.wall].reverse(), place, false).replace("M", "L")}Z`;
  const painted = svg(`<rect width="${W}" height="${H}" fill="#fff"/><clipPath id="u"><path d="${outline}"/></clipPath><clipPath id="s"><path d="${d(soleShape, true)}"/></clipPath>
    <g clip-path="url(#u)"><path d="${outline}" fill="${c.upper}"/>${areas("upper")}</g>${(entry.tabs ?? []).map((tab) => `<path d="${smoothPath(tab.p, place, false)}" stroke="${tab.c}" stroke-width="${(tab.w / 100) * L * k}" stroke-linecap="round"/>`).join("")}
    <g clip-path="url(#s)"><path d="${d(soleShape, true)}" fill="${c.foam}"/>${areas("sole")}${strip}</g>`);
  await sharp({ create: { width: photo.w * 2, height: photo.h, channels: 3, background: "#fff" } }).composite([{ input: await sharp(photo.data, raw).png().toBuffer(), left: 0, top: 0 }, { input: await sharp(painted).resize(photo.w, photo.h).png().toBuffer(), left: photo.w, top: 0 }]).png().toFile(path.join(out, `${id}-paint.png`));
  // Overlap with the photo's own shoe, leaving out pull tabs and the floor shadow.
  const mask = await sharp(svg(`<path d="${d(upper, true)}" fill="#fff"/><path d="${d(soleShape, true)}" fill="#fff"/>`)).resize(photo.w, photo.h).flatten({ background: "#000" }).extractChannel(0).raw().toBuffer();
  let both = 0, either = 0;
  const tabs = (entry.tabs ?? []).flatMap((tab) => tab.p).map(([x, y]) => [x0 + (x / 100) * L, ground - (y / 100) * L]);
  for (let y = 0; y < photo.h; y++) for (let x = 0; x < photo.w; x++) {
    const drawn = mask[y * photo.w + x] > 127;
    const low = (ground - y) / L * 100 < 7;
    let seen = isShoe(photo, x, y, 14);
    if (low && !drawn) seen = false; // floor shadow: only the eye can judge the underside
    if (seen && !drawn && tabs.some(([a, b]) => Math.hypot(a - x, b - y) < L * 0.05)) seen = false;
    both += drawn && seen ? 1 : 0; either += drawn || seen ? 1 : 0;
  }
  const overlap = both / either;
  console.log(`${id}: overlap ${overlap.toFixed(3)}${problems.length ? `  PROBLEMS: ${problems.join("; ")}` : ""}`);
  return { id, file, overlap };
}));

if (sheet) {
  const cells = results.filter(Boolean), w = 600, h = 420, cols = 4;
  const layers = await Promise.all(cells.map(async ({ file, id, overlap }, i) => [
    { input: await sharp(file).resize(w, h - 24, { fit: "inside" }).toBuffer(), left: (i % cols) * w, top: Math.floor(i / cols) * h },
    { input: Buffer.from(`<svg width="${w}" height="24"><rect width="${w}" height="24" fill="#121212"/><text x="8" y="17" font-family="Arial" font-size="15" fill="#d4ff2a">${id} ${overlap.toFixed(3)}</text></svg>`), left: (i % cols) * w, top: Math.floor(i / cols) * h + h - 24 }
  ]));
  await sharp({ create: { width: cols * w, height: Math.ceil(cells.length / cols) * h, channels: 3, background: "#fff" } }).composite(layers.flat()).jpeg({ quality: 86 }).toFile(sheet);
}
