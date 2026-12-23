/*
 * Renders a Guess the Shoe video from content/social/guess/<key>.json.
 *
 *   node scripts/social/guess/render.mjs nike-vomero-18            # MP4 + cover JPG
 *   node scripts/social/guess/render.mjs nike-vomero-18 --stills 1,8,16,22   # PNGs only, for a quick look
 *
 * Serves the repo on a local port, opens render.html in headless Chrome at
 * 1080x1920, screenshots every frame and joins them with ffmpeg (from PATH or
 * the imageio-ffmpeg Python package, the same one build.py uses).
 * Output: content/social/guess/<key>.mp4 and <key>.cover.jpg (gitignored).
 */
import fs from "fs";
import os from "os";
import path from "path";
import http from "http";
import { execFileSync, spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..", "..");
const OUT_DIR = path.join(ROOT, "content", "social", "guess");
const FPS = 30;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" };

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(ROOT, rel);
    // Only the folders the page needs.
    const allowed = ["scripts/social/guess", "content/social/guess", "app/fonts"].some((p) => file.startsWith(path.join(ROOT, p)));
    if (!allowed || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

function ffmpegPath() {
  const onPath = spawnSync(process.platform === "win32" ? "where" : "which", ["ffmpeg"], { encoding: "utf8" });
  if (onPath.status === 0) return onPath.stdout.split(/\r?\n/)[0].trim();
  for (const py of ["python", "python3"]) {
    const r = spawnSync(py, ["-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"], { encoding: "utf8" });
    if (r.status === 0) return r.stdout.trim();
  }
  throw new Error("No ffmpeg: put it on PATH or pip install imageio-ffmpeg");
}

async function main() {
  const [key, flag, list] = process.argv.slice(2);
  if (!key) throw new Error("Usage: render.mjs <item_key> [--stills 1,8,16]");
  const dataFile = path.join(OUT_DIR, `${key}.json`);
  if (!fs.existsSync(dataFile)) throw new Error(`Run clues.mjs ${key} first (${path.relative(ROOT, dataFile)} is missing)`);

  const server = await serve();
  const port = server.address().port;
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--enable-unsafe-swiftshader"]
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    await page.goto(`http://127.0.0.1:${port}/scripts/social/guess/render.html?data=/content/social/guess/${key}.json`);
    await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 }).catch(() => {
      throw new Error(`The render page never got ready: ${errors.join(" | ") || "no error logged"}`);
    });
    const duration = await page.evaluate(() => window.DURATION);
    const coverT = await page.evaluate(() => window.COVER_T);

    if (flag === "--stills") {
      const times = (list ?? "1,8,16,22").split(",").map(Number);
      for (const t of times) {
        await page.evaluate((s) => window.renderAt(s), t);
        const out = path.join(OUT_DIR, `${key}.t${t}.png`);
        await page.screenshot({ path: out });
        console.log(`Wrote ${path.relative(ROOT, out)}`);
      }
      return;
    }

    const frames = fs.mkdtempSync(path.join(os.tmpdir(), `guess-${key}-`));
    const total = Math.ceil(duration * FPS);
    const started = Date.now();
    for (let f = 0; f < total; f++) {
      await page.evaluate((s) => window.renderAt(s), f / FPS);
      await page.screenshot({ path: path.join(frames, `${String(f).padStart(5, "0")}.jpg`), type: "jpeg", quality: 92 });
      if (f % 150 === 0) console.log(`frame ${f}/${total} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
    }
    await page.evaluate((s) => window.renderAt(s), coverT);
    await page.screenshot({ path: path.join(OUT_DIR, `${key}.cover.jpg`), type: "jpeg", quality: 92 });

    const mp4 = path.join(OUT_DIR, `${key}.mp4`);
    execFileSync(ffmpegPath(), [
      "-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(frames, "%05d.jpg"),
      // TikTok wants sound on most posts: a silent track keeps uploads happy; the real sound is picked in the app.
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100", "-shortest",
      // JPEG frames are full range; phones expect TV range, or the video looks washed out.
      "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv",
      "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-c:a", "aac", "-movflags", "+faststart", mp4
    ]);
    fs.rmSync(frames, { recursive: true, force: true });
    if (errors.length) console.warn(`Page errors: ${errors.join(" | ")}`);
    console.log(`Wrote ${path.relative(ROOT, mp4)} (${duration.toFixed(1)}s, ${total} frames, ${((Date.now() - started) / 1000).toFixed(0)}s to render)`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
