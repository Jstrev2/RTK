// The product photo, ready to trace: mirrored so the toe points right, measured, and drawn under a grid.
//   node scripts/xray/photo.mjs <photos dir> <out dir> [--flip] [--box x0,x1,ground] id [id ...]
// Writes <id>-grid.png (whole shoe), <id>-sole-heel.png and <id>-sole-toe.png (the two halves of the sole, enlarged), and prints the box and the outline it can see on its own.
// Everything is in percent of the shoe's length: x runs from the heel (0) to the toe (100), y is height above the ground.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const round = (v) => Math.round(v * 10) / 10;

/** Pixels of a photo on white, toe pointing right. */
export async function readPhoto(file, flip = false) {
  let image = sharp(file).flatten({ background: "#fff" });
  if (flip) image = image.flop();
  const { data, info } = await image.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** True where the picture is clearly not background. Soft floor shadows are pale and grey, so they mostly drop out. */
export function isShoe({ data, w }, x, y, limit = 40) {
  const i = (y * w + x) * 3;
  const r = data[i], g = data[i + 1], b = data[i + 2];
  return 255 - Math.min(r, g, b) > limit;
}

/** The shoe's left, right and lowest edge in pixels. A reviewer corrects these where a shadow or pale foam fools them. */
export function findBox(photo) {
  const { w, h } = photo;
  const row = (y) => { let n = 0; for (let x = 0; x < w; x++) n += isShoe(photo, x, y) ? 1 : 0; return n; };
  let ground = h - 1;
  while (ground > 0 && row(ground) <= w * 0.12) ground--;
  // Pale foam counts, but only above the floor shadow.
  const column = (x) => { let n = 0; for (let y = 0; y < ground - w * 0.045; y++) n += isShoe(photo, x, y, 14) ? 1 : 0; return n; };
  let x0 = 0, x1 = w - 1;
  while (x0 < w && column(x0) <= 5) x0++;
  while (x1 > 0 && column(x1) <= 5) x1--;
  return [x0, x1, ground];
}

/** Topmost shoe pixel for each percent of length. */
export function topLine(photo, [x0, x1, ground], step = 1) {
  const L = x1 - x0, out = [];
  for (let t = 0; t <= 100; t += step) {
    const x = Math.min(photo.w - 1, Math.round(x0 + (t / 100) * L));
    let y = 0;
    while (y < ground && !(isShoe(photo, x, y, 24) && isShoe(photo, x, y + 1, 24) && isShoe(photo, x, y + 2, 24))) y++;
    out.push([t, round(((ground - y) / L) * 100)]);
  }
  return out;
}

async function grid(photo, [x0, x1, ground], file, { from, to, width }) {
  const L = x1 - x0, k = width / (L * 1.06), left = Math.max(0, Math.round(x0 - L * 0.03));
  const top = Math.max(0, Math.round(ground - (to / 100) * L)), bottom = Math.min(photo.h, Math.round(ground - (from / 100) * L));
  const w = Math.min(photo.w - left, Math.round(L * 1.06)), h = bottom - top, W = Math.round(w * k), H = Math.round(h * k);
  const X = (t) => (x0 + (t / 100) * L - left) * k, Y = (v) => (ground - (v / 100) * L - top) * k;
  const fine = to - from < 40 ? 1 : 2.5, lines = [];
  for (let t = 0; t <= 100; t += 2.5) lines.push(`<path d="M${X(t)} 0V${H}" stroke="${t % 10 ? "#ff00aa" : "#0050ff"}" stroke-opacity="${t % 10 ? (t % 5 ? 0.16 : 0.3) : 0.6}"/>`);
  for (let t = 0; t <= 100; t += 5) lines.push(`<text x="${X(t) + 2}" y="13" font-size="13" fill="#0050ff" stroke="#fff" stroke-width="3" paint-order="stroke">${t}</text>`);
  for (let v = Math.ceil(from / fine) * fine; v <= to; v += fine) {
    const bold = v % 5 === 0;
    lines.push(`<path d="M0 ${Y(v)}H${W}" stroke="${bold ? "#0050ff" : "#ff00aa"}" stroke-opacity="${bold ? 0.6 : 0.2}"/>`);
    if (bold) for (const x of [2, W / 2, W - 24]) lines.push(`<text x="${x}" y="${Y(v) - 2}" font-size="13" fill="#0050ff" stroke="#fff" stroke-width="3" paint-order="stroke">${v}</text>`);
  }
  await sharp(photo.data, { raw: { width: photo.w, height: photo.h, channels: 3 } })
    .extract({ left, top, width: w, height: h }).resize(W, H, { kernel: "lanczos3" })
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Arial" font-weight="700">${lines.join("")}</svg>`) }])
    .png().toFile(file);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const flip = args.includes("--flip");
  const at = args.indexOf("--box");
  const given = at >= 0 ? args.splice(at, 2)[1].split(",").map(Number) : null;
  const [photos, out, ...ids] = args.filter((a) => a !== "--flip");
  fs.mkdirSync(out, { recursive: true });
  await Promise.all(ids.map(async (id) => {
    const photo = await readPhoto(path.join(photos, `${id}.webp`), flip);
    const box = given ?? findBox(photo);
    await Promise.all([
      grid(photo, box, path.join(out, `${id}-grid.png`), { from: -3, to: 62, width: 1600 }),
      grid(photo, box, path.join(out, `${id}-sole-heel.png`), { from: -2, to: 32, width: 3000 }).then(async () => {
        const file = path.join(out, `${id}-sole-heel.png`), all = await sharp(file).toBuffer({ resolveWithObject: true }), half = Math.round(all.info.width * 0.54);
        await sharp(all.data).extract({ left: 0, top: 0, width: half, height: all.info.height }).toFile(file);
        await sharp(all.data).extract({ left: all.info.width - half, top: 0, width: half, height: all.info.height }).toFile(path.join(out, `${id}-sole-toe.png`));
      })
    ]);
    console.log(`${id} box ${box.join(",")}\n  top ${JSON.stringify(topLine(photo, box, 2))}`);
  }));
}
