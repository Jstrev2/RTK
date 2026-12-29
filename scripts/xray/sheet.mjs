// One local page with every traced shoe: photo, outline on the photo, colors, and what the site shows. For a person to look through.
//   node scripts/xray/sheet.mjs <work dir> [--site http://127.0.0.1:3100] [--held <held.json>]
// <work dir> has photos/, overlays/ (from overlay.mjs) and shots/ (from shots.mjs). Writes <work dir>/review/index.html and smaller copies of the pictures.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const args = process.argv.slice(2);
const take = (name) => { const at = args.indexOf(name); return at < 0 ? "" : args.splice(at, 2)[1]; };
const site = take("--site"), heldFile = take("--held");
const [dir] = args;
const out = path.join(dir, "review");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const { shoes } = read("data/shoe-xray.json");
const rows = new Map(read("data/shoe-models-authored.json").map((row) => [row.item_key, row]));
const { shoeSpecs } = await loadLib("lib/shoe-facts.ts");
const held = heldFile ? JSON.parse(fs.readFileSync(heldFile, "utf8")) : [];
const rank = (id) => held.find((row) => row.id === id)?.rank ?? 999;
fs.mkdirSync(path.join(out, "img"), { recursive: true });
const safe = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function picture(from, name, width) {
  if (!fs.existsSync(from)) return "";
  const to = path.join(out, "img", name);
  await sharp(from).resize({ width, withoutEnlargement: true }).flatten({ background: "#fff" }).webp({ quality: 84 }).toFile(to);
  return `img/${name}`;
}
const ids = Object.keys(shoes).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
const thumbs = new Map();
const cards = await Promise.all(ids.map(async (id) => {
  const entry = shoes[id], row = rows.get(id), specs = shoeSpecs(id);
  const shot = (size, view) => picture(path.join(dir, "shots", `${id}-${size}-${view}.png`), `${id}-${size}-${view}.webp`, size === "desktop" || size === "sideways" ? 1100 : 480);
  const [overlay, thumb, paint, section, ...views] = await Promise.all([
    picture(path.join(dir, "overlays", `${id}-overlay.png`), `${id}-overlay.webp`, 1800),
    picture(path.join(dir, "overlays", `${id}-overlay.png`), `${id}-thumb.webp`, 440),
    picture(path.join(dir, "overlays", `${id}-paint.png`), `${id}-paint.webp`, 1800),
    shot("phone", "section"), shot("phone", "whole"), shot("phone", "explode"), shot("phone", "cut"), shot("desktop", "whole"), shot("desktop", "explode"), shot("desktop", "cut"),
    shot("small", "section"), shot("small", "explode"), shot("small", "cut"), shot("sideways", "cut")
  ]);
  const img = (src, what, w, h) => (src ? `<a href="${src}"><img loading="lazy" src="${src}" alt="${safe(`${row.name}: ${what}`)}" width="${w}" height="${h}"></a>` : `<p>No picture: ${what}</p>`);
  const proof = [["Plate", specs.plate, entry.plate], ...(entry.foams ? [["Foams", `${entry.foams.above} over ${entry.foams.below}`, entry.foams]] : []), ...(entry.rails ? [["Rails", entry.rails.name, entry.rails]] : []), ...(entry.inserts ?? []).map((part) => ["Inside", part.name, part])];
  thumbs.set(id, thumb);
  return `<section id="${id}"><h2>${safe(row.name)}</h2>
<p>${rank(id) < 999 ? `Rank ${rank(id)}. ` : ""}${row.stack} mm heel, ${specs.forefoot} mm forefoot, ${row.drop} mm drop. ${safe(specs.midsole)}.${site ? ` <a href="${site}/shoes/${id}">Open the page</a>` : ""}</p>
<ul>${proof.map(([what, value, { source, quote, checked }]) => `<li><b>${what}: ${safe(value)}.</b> “${safe(quote)}” <a href="${safe(source)}">${safe(new URL(source).hostname.replace("www.", ""))}</a>, ${checked}</li>`).join("")}${entry.reviewed.note ? `<li>${safe(entry.reviewed.note)}</li>` : ""}</ul>
<div class="two">${img(overlay, "outline on the photo", 900, 600)}${img(paint, "photo and drawn colors", 1800, 600)}</div>
<div class="shots">${img(section, "drawing on the page", 390, 720)}${["whole", "exploded", "cut open"].map((what, i) => img(views[i], `phone, ${what}`, 390, 844)).join("")}</div>
<div class="shots wide">${["whole", "exploded", "cut open"].map((what, i) => img(views[i + 3], `desktop, ${what}`, 1366, 820)).join("")}</div>
<details><summary>320 pixels wide, and a phone on its side</summary><div class="shots">${img(views[6], "320 wide, drawing", 320, 640)}${img(views[7], "320 wide, exploded", 320, 640)}${img(views[8], "320 wide, cut open", 320, 640)}${img(views[9], "sideways, cut open", 844, 390)}</div></details></section>`;
}));
const skipped = held.filter((row) => row.reason);
fs.writeFileSync(path.join(out, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Shoe X-Ray review</title>
<style>body{margin:0 auto;max-width:1500px;padding:20px;font:16px/1.45 system-ui;background:#f7f5f0;color:#121212}h1{margin:0}h2{margin:0 0 4px}section{margin:28px 0;padding:18px;background:#fff;border-radius:12px}img{display:block;width:100%;height:auto}.two{display:grid;grid-template-columns:1fr 2fr;gap:10px;align-items:center}.shots{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px;align-items:start}.wide{grid-template-columns:repeat(3,1fr)}ul{margin:6px 0 12px;padding-left:20px;font-size:14px}nav{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin:14px 0}nav a{display:block;padding:8px;background:#fff;border-radius:10px;font-size:14px;color:inherit}summary{margin-top:12px;cursor:pointer}td,th{padding:4px 12px 4px 0;text-align:left;vertical-align:top}@media(max-width:800px){.two,.shots,.wide{grid-template-columns:1fr 1fr}}</style>
<h1>Shoe X-Ray review</h1><p>${ids.length} shoes, most popular first. Pink is the line the site draws, on the real photo. Tap a picture for full size.</p>
<nav>${ids.map((id) => `<a href="#${id}">${thumbs.get(id) ? `<img src="${thumbs.get(id)}" alt="">` : ""}${safe(rows.get(id).name)}</a>`).join("")}</nav>
${cards.join("\n")}
${skipped.length ? `<section><h2>More popular, but held back</h2><table><tr><th>Rank</th><th>Shoe</th><th>Why</th></tr>${skipped.map(({ rank: at, id, reason }) => `<tr><td>${at}</td><td>${safe(rows.get(id)?.name ?? id)}</td><td>${safe(reason)}</td></tr>`).join("")}</table></section>` : ""}</html>`);
console.log(`${ids.length} shoes in ${path.join(out, "index.html")}`);
