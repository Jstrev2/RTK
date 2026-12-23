/*
 * Checks every Guess the Shoe video in content/social/guess/ before it is posted:
 *   - the clues still match the live catalog (a spec fix since the render means a re-render),
 *   - the hint and caption don't give the answer away,
 *   - a tie after the spec clues has a hint to break it,
 *   - the MP4, if rendered, is 1080x1920 and under 60 seconds.
 *
 *   node scripts/social/guess/check-guess.mjs
 */
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { loadCatalog, buildGuess } from "./clues.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..", "..");
const DIR = path.join(ROOT, "content", "social", "guess");

const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith(".json")) : [];
if (!files.length) {
  console.log("No Guess the Shoe posts yet.");
  process.exit(0);
}
const catalog = await loadCatalog();
const hints = JSON.parse(fs.readFileSync(path.join(__dirname, "hints.json"), "utf8"));

function ffmpeg() {
  for (const py of ["python", "python3"]) {
    const r = spawnSync(py, ["-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"], { encoding: "utf8" });
    if (r.status === 0) return r.stdout.trim();
  }
  return "ffmpeg";
}

let failures = 0;
for (const file of files) {
  const post = JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));
  const problems = [];
  const shoe = catalog.find((s) => s.item_key === post.item_key);
  if (!shoe) {
    problems.push("the shoe is no longer active in the catalog");
  } else {
    const fresh = buildGuess(shoe, catalog, hints);
    const was = post.clues.map((c) => `${c.label}: ${c.value} (${c.still_possible})`).join("; ");
    const now = fresh.clues.map((c) => `${c.label}: ${c.value} (${c.still_possible})`).join("; ");
    if (was !== now || post.catalog_size !== fresh.catalog_size) problems.push(`the catalog changed since the render; rebuild it.\n      was: ${was}\n      now: ${now}`);
  }
  // Words that name the answer: the brand and each word of the model name ("Vomero", "18" is fine alone).
  const brand = post.answer.brand.toLowerCase();
  const modelWords = post.answer.name.toLowerCase().replace(brand, "").split(/\s+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !["gel", "fresh", "foam"].includes(w));
  const giveaway = (text) => [brand, ...modelWords].filter((w) => new RegExp(`\\b${w.replace(/[^a-z0-9]/g, ".")}\\b`, "i").test(text));
  for (const [where, text] of [["hint", post.hint?.value ?? ""], ["caption", post.caption]]) {
    const hit = giveaway(text);
    if (hit.length) problems.push(`the ${where} names the answer (${hit.join(", ")})`);
  }
  if (!post.solved_by_specs && !post.hint) problems.push(`${post.look_alikes_after_specs.length} shoes still match the specs and there is no hint to break the tie`);

  const mp4 = path.join(DIR, file.replace(/\.json$/, ".mp4"));
  if (fs.existsSync(mp4)) {
    const info = spawnSync(ffmpeg(), ["-hide_banner", "-i", mp4], { encoding: "utf8" }).stderr;
    const size = info.match(/, (\d{3,4})x(\d{3,4})[ ,]/);
    const dur = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
    const seconds = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : NaN;
    if (!size || size[1] !== "1080" || size[2] !== "1920") problems.push(`the video isn't 1080x1920 (${size?.slice(1).join("x") ?? "unknown"})`);
    if (!(seconds > 0 && seconds <= 60)) problems.push(`the video runs ${seconds}s; keep it under 60`);
  }

  if (problems.length) {
    failures++;
    console.log(`FAIL ${file}`);
    for (const p of problems) console.log(`  - ${p}`);
  } else {
    console.log(`ok   ${file}${fs.existsSync(mp4) ? "" : " (not rendered yet)"}`);
  }
}
process.exit(failures ? 1 : 0);
