/**
 * Check the social queue (content/social/queue.json and what build.py made from it).
 *
 *   node scripts/social/check-social.mjs
 *
 * Holds every post to CONTENT_VOICE.md (the same banned phrases, stems, framings,
 * dashes, exclamation marks and first person as the guide check, from
 * scripts/rundown/voice-rules.mjs), plus the batch rules: 10 X posts and 6
 * TikTok videos about shoes or running music, each asking runners something,
 * a few polls, at most 1 in 4 posts mentioning the site, X length and poll
 * limits, 9:16 videos under 30 seconds, and a credit for every photo.
 *
 * One rule from CONTENT_VOICE.md does not carry over: "no questions in the
 * body". Guides answer questions; these posts exist to ask them.
 *
 * Exit code 1 on any failure.
 */

import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { BANNED, BANNED_STEMS, PATTERNS, STACK_ADJECTIVES, FIRST_PERSON } from "../rundown/voice-rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOCIAL = path.join(ROOT, "content", "social");
const queue = JSON.parse(fs.readFileSync(path.join(SOCIAL, "queue.json"), "utf8"));
const credits = new Map(
  JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "photo-credits.json"), "utf8")).map((c) => [
    c.file.replace(/^\/photos\//, "").replace(/\.webp$/, ""),
    c
  ])
);

const WANT = { x: 10, tiktok: 6 };
const MIN_POLLS = 3;
const X_LIMIT = 280;
const X_URL_WEIGHT = 23;
const POLL_OPTION_MAX = 25;
const TIKTOK_CAPTION_MAX = 2200;
const VIDEO = { width: 1080, height: 1920, maxSeconds: 30 };
const X_IMAGE = { width: 1600, height: 900 };
// No share-alike: a BY-SA photo would make each video a BY-SA work too.
const FREE_LICENSE = /^(public domain|cc0|cc by( \d\.\d)?)$/i;
// The shared rule only catches a lowercase "my"; posts often open a sentence with it.
const FIRST_PERSON_ANY = /(^|[^\w'])(my|me|mine|myself)(?=[^\w']|$)/i;
const SITE = /runner\s*toolkit|runnertoolkit/i;
const WE = /(^|[^\w'])(we|we're|we've|our|ours|us)(?=[^\w']|$)/i;
const URL = /\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|org|net|io|co)(\/[^\s]*)?/gi;

const errors = [];
const fail = (id, message) => errors.push(`${id}: ${message}`);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const plain = (t) => t.replace(/\*/g, "");

/** Every piece of text a viewer sees, in one string per post. */
function publicText(post, platform) {
  if (platform === "x") {
    return [post.text, ...(post.poll?.options ?? []), post.image?.kicker, post.image?.headline].filter(Boolean).map(plain).join("\n");
  }
  const slides = post.slides.flatMap((s) => [s.kicker, s.num, s.text, s.tear]);
  const sticker = post.poll_sticker ? [post.poll_sticker.question, ...post.poll_sticker.options] : [];
  return [post.caption, ...slides, ...sticker].filter(Boolean).map(plain).join("\n");
}

function checkVoice(id, all) {
  if (all.includes("\u2014")) fail(id, "em dash found; the site uses none");
  if (all.includes("\u2013")) fail(id, "en dash found");
  if (/\s-\s|--/.test(all)) fail(id, "hyphen used as a dash; rewrite the sentence");
  if (all.includes("!")) fail(id, "exclamation mark found");
  const lower = all.toLowerCase().replace(/[\u2019\u2018]/g, "'");
  for (const phrase of BANNED) {
    const re = new RegExp(`(^|[^a-z'-])${escapeRe(phrase)}(?=$|[^a-z'-])`, "i");
    if (re.test(lower)) fail(id, `banned phrase "${phrase}" (CONTENT_VOICE.md)`);
  }
  for (const stem of BANNED_STEMS) {
    const m = lower.match(new RegExp(`(?:^|[^a-z'-])(${escapeRe(stem)}[a-z]*)`));
    if (m && !BANNED.includes(m[1])) fail(id, `banned word "${m[1]}" (CONTENT_VOICE.md)`);
  }
  const straight = all.replace(/[\u2019\u2018]/g, "'");
  for (const { re, why } of PATTERNS) {
    const hit = straight.match(re);
    if (hit) fail(id, `${why}: "${hit[0].trim().slice(0, 80)}"`);
  }
  for (const m of straight.matchAll(/\b([a-z-]+), ([a-z-]+),? (?:and|or) ([a-z-]+)\b/gi)) {
    if ([m[1], m[2], m[3]].every((w) => STACK_ADJECTIVES.has(w.toLowerCase()))) fail(id, `triplet adjective stack "${m[0]}"`);
  }
  const fp = straight.match(FIRST_PERSON) ?? straight.match(FIRST_PERSON_ANY);
  if (fp) fail(id, `first person singular "${fp[2]}": no narrator`);
}

function xLength(text) {
  const urls = text.match(URL) ?? [];
  let rest = text;
  for (const u of urls) rest = rest.replace(u, "");
  return [...rest].length + urls.length * X_URL_WEIGHT;
}

let ffmpeg = null;
function findFfmpeg() {
  if (ffmpeg) return ffmpeg;
  const which = spawnSync(process.platform === "win32" ? "where" : "which", ["ffmpeg"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) return (ffmpeg = which.stdout.trim().split(/\r?\n/)[0]);
  for (const py of ["python", "python3", "py"]) {
    const r = spawnSync(py, ["-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim()) return (ffmpeg = r.stdout.trim());
  }
  return null;
}

function probe(file) {
  const exe = findFfmpeg();
  if (!exe) return null;
  const r = spawnSync(exe, ["-hide_banner", "-i", file], { encoding: "utf8" });
  const err = r.stderr ?? "";
  const d = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = err.match(/Stream #\S+.*?Video: (\w+).*?, (\d{2,5})x(\d{2,5})/);
  return {
    seconds: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null,
    codec: v?.[1],
    width: v ? Number(v[2]) : null,
    height: v ? Number(v[3]) : null
  };
}

const read = (rel) => {
  const file = path.join(SOCIAL, rel);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null;
};

const schedule = read("schedule.md");
const creditsMd = read("credits.md");
if (!schedule) fail("schedule.md", "missing; run python scripts/social/build.py");
if (!creditsMd) fail("credits.md", "missing; run python scripts/social/build.py");

const start = new Date(`${queue.window.start}T00:00:00Z`);
const end = new Date(`${queue.window.end}T00:00:00Z`);
const days = (end - start) / 86400000 + 1;
if (days !== 14) fail("window", `${queue.window.start} to ${queue.window.end} is ${days} days, not two weeks`);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ids = new Set();
let mentionCount = 0;
const photosUsed = new Map();

for (const platform of ["x", "tiktok"]) {
  const posts = queue[platform];
  if (posts.length !== WANT[platform]) fail(platform, `${posts.length} posts; the batch is ${WANT[platform]}`);
  let platformMentions = 0;

  for (const post of posts) {
    const id = post.id;
    if (ids.has(id)) fail(id, "duplicate id");
    ids.add(id);
    const base = `${id}-${post.slug}`;

    // date inside the two weeks
    const day = new Date(`${post.date}T00:00:00Z`);
    if (Number.isNaN(day.getTime()) || day < start || day > end) fail(id, `date ${post.date} is outside ${queue.window.start} to ${queue.window.end}`);
    if (!/^\d{2}:\d{2}$/.test(post.time ?? "")) fail(id, "needs a time (HH:MM)");

    // about shoes or running music, and asks runners something
    if (!/shoes|music/.test(post.topic ?? "")) fail(id, `topic "${post.topic}" is not shoes or music`);
    const text = publicText(post, platform);
    const ask = platform === "x" ? post.text : post.caption;
    if (!/\?/.test(ask) && !/\b(reply|comment)\b/i.test(ask)) fail(id, "doesn't ask runners anything");

    checkVoice(id, text);

    // site mentions: declared and detected must agree
    const mentions = SITE.test(text) || WE.test(text);
    if (mentions !== Boolean(post.mentions_site)) {
      fail(id, mentions ? "mentions the site (or says we/our/us) but isn't marked mentions_site" : "marked mentions_site but never names the site");
    }
    if (mentions) platformMentions++;

    if (platform === "x") {
      const len = xLength(post.text);
      if (len > X_LIMIT) fail(id, `${len} characters; X allows ${X_LIMIT}`);
      if (post.poll) {
        const opts = post.poll.options ?? [];
        if (opts.length < 2 || opts.length > 4) fail(id, `poll has ${opts.length} options; X takes 2 to 4`);
        for (const o of opts) if ([...o].length > POLL_OPTION_MAX) fail(id, `poll option "${o}" is over ${POLL_OPTION_MAX} characters`);
        if (post.image) fail(id, "X polls can't carry an image");
      }
      if (post.image) {
        photosUsed.set(post.image.photo, [...(photosUsed.get(post.image.photo) ?? []), id]);
        const file = path.join(SOCIAL, "x", `${base}.jpg`);
        if (!fs.existsSync(file)) fail(id, `missing x/${base}.jpg`);
        else {
          const p = probe(file);
          if (p && (p.width !== X_IMAGE.width || p.height !== X_IMAGE.height)) fail(id, `image is ${p.width}x${p.height}, not ${X_IMAGE.width}x${X_IMAGE.height}`);
        }
      }
      const md = read(`x/${base}.md`);
      if (!md) fail(id, `missing x/${base}.md`);
      else if (!md.includes(post.text)) fail(id, `x/${base}.md doesn't hold the current post text; rebuild`);
    } else {
      const caption = `${post.caption}\n\n${post.hashtags.map((t) => `#${t}`).join(" ")}`;
      if ([...caption].length > TIKTOK_CAPTION_MAX) fail(id, `caption is over ${TIKTOK_CAPTION_MAX} characters`);
      for (const s of post.slides) {
        if (s.type === "photo") photosUsed.set(s.photo, [...(photosUsed.get(s.photo) ?? []), id]);
      }
      if (!post.slides.some((s) => s.type === "photo")) fail(id, "no photo slides; these are photo/text slideshows");
      const file = path.join(SOCIAL, "tiktok", `${base}.mp4`);
      if (!fs.existsSync(file)) fail(id, `missing tiktok/${base}.mp4`);
      else {
        const p = probe(file);
        if (!p) fail(id, "no ffmpeg to measure the video (PATH or pip install imageio-ffmpeg)");
        else {
          if (p.width !== VIDEO.width || p.height !== VIDEO.height) fail(id, `video is ${p.width}x${p.height}, not ${VIDEO.width}x${VIDEO.height} (9:16)`);
          if (!(p.seconds > 0 && p.seconds < VIDEO.maxSeconds)) fail(id, `video runs ${p.seconds}s; must be under ${VIDEO.maxSeconds}`);
          if (p.codec !== "h264") fail(id, `video codec ${p.codec}, not h264`);
          post._seconds = p.seconds;
        }
      }
      const md = read(`tiktok/${base}.md`);
      if (!md) fail(id, `missing tiktok/${base}.md`);
      else if (!md.includes(caption)) fail(id, `tiktok/${base}.md doesn't hold the current caption; rebuild`);
    }

    // schedule.md lists the date and the caption
    if (schedule) {
      const label = `${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}`;
      const heading = new RegExp(`^### \\w{3} ${escapeRe(label)}, .*\\b${escapeRe(id)}\\b`, "m");
      if (!heading.test(schedule)) fail(id, `schedule.md has no entry dated ${label}`);
      const caption = platform === "x" ? post.text : post.caption;
      if (!schedule.includes(caption)) fail(id, "schedule.md doesn't hold the current caption; rebuild");
    }
  }

  const cap = Math.floor(posts.length / 4);
  if (platformMentions > cap) fail(platform, `${platformMentions} of ${posts.length} posts mention the site; at most 1 in 4 (${cap})`);
  mentionCount += platformMentions;
  console.log(`${platform}: ${posts.length} posts, ${platformMentions} mention the site`);
}

const total = queue.x.length + queue.tiktok.length;
if (mentionCount > Math.floor(total / 4)) fail("batch", `${mentionCount} of ${total} posts mention the site; at most 1 in 4`);
const polls = queue.x.filter((p) => p.poll).length;
if (polls < MIN_POLLS) fail("batch", `${polls} polls; the batch wants a few (at least ${MIN_POLLS})`);

for (const [key, used] of photosUsed) {
  const c = credits.get(key);
  if (!c) {
    fail(key, "photo isn't in lib/photo-credits.json, so its license is unknown");
    continue;
  }
  if (!FREE_LICENSE.test(c.license)) fail(key, `license "${c.license}" isn't public domain, CC0 or CC BY`);
  if (!c.author || !c.source) fail(key, "credit needs an author and a source link");
  if (!fs.existsSync(path.join(ROOT, "public", "photos", `${key}.webp`))) fail(key, "file missing from public/photos");
  if (creditsMd && !creditsMd.includes(`public/photos/${key}.webp`)) fail(key, `credits.md doesn't credit it (used in ${used.join(", ")})`);
}

const videoSeconds = queue.tiktok.map((p) => p._seconds).filter(Boolean);
console.log(`polls: ${polls}; site mentions: ${mentionCount} of ${total}; photos: ${photosUsed.size}`);
if (videoSeconds.length) console.log(`videos: ${videoSeconds.map((s) => s.toFixed(1) + "s").join(", ")}`);

if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n` + errors.map((e) => `  ${e}`).join("\n"));
  process.exit(1);
}
console.log("OK: the social queue passes.");
