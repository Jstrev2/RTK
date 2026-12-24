// Crawls a local build of the site the way a search engine would: every URL in
// the sitemap plus every internal link found, without running JavaScript.
// Writes one row per URL (status, title, description, canonical, robots, H1,
// words, JSON-LD, links in and out, click depth, size, images) to a TSV.
//
//   node scripts/dev/crawl.mjs --out docs/growth/research/data/crawl.tsv [--base http://localhost:3100] [--ua "<user agent>"]
//        [--raw <file.jsonl>] [--concurrency 8] [--no-links] [--limit 200]
//
// --raw also saves each page's text blocks, headings, links and JSON-LD, which
// is what the similarity and link checks read. --no-links fetches the sitemap
// only. Run it against a production build (next build, next start), never
// against runnertoolkit.com: it asks for every page on the site.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const args = process.argv.slice(2);
const take = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const base = take("base", "http://localhost:3100").replace(/\/$/, "");
const out = path.resolve(take("out", "crawl.tsv"));
const raw = take("raw", null);
const concurrency = Number(take("concurrency", "8"));
const limit = Number(take("limit", "0"));
const followLinks = !args.includes("--no-links");
// Pages that render per request put their title and canonical in the body for
// Googlebot but in the head for Bing, so ask for what Google gets.
const UA = take("ua", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)");
const SITE = "https://runnertoolkit.com";
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) {
  console.error("This crawler is for a local build only.");
  process.exit(2);
}

// ---------------------------------------------------------------------------
// HTML: a small tokenizer. React's server output is well formed (every element
// closed, every attribute quoted), so nothing heavier is needed.
// ---------------------------------------------------------------------------

const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const INLINE = new Set("a abbr b bdi bdo cite code data dfn em i kbd label mark q s small span strong sub sup time u var wbr".split(" "));
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#x27": "'", "#39": "'" };
const decode = (text) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
    if (ENTITIES[code] !== undefined) return ENTITIES[code];
    if (/^#x/i.test(code)) return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code[0] === "#") return String.fromCodePoint(Number(code.slice(1)));
    return all;
  });
const attrs = (source) => {
  const found = {};
  for (const m of source.matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    found[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return found;
};
const words = (text) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.$:/-]*/gu) ?? []).length;

const parse = (html) => {
  const page = {
    title: "", titles: 0, metaInHead: true, description: null, canonical: [], robots: [], h: [], blocks: [],
    links: [], images: 0, imagesNoAlt: 0, imagesEmptyAlt: 0, jsonld: [], scriptBytes: 0, detailsWords: 0
  };
  const tag = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  const stack = [];
  const count = {};
  const within = (name) => (count[name] ?? 0) > 0;
  let at = 0;
  let block = "";
  let blockIn = null;
  let anchor = null;
  let heading = null;
  let titleText = null;

  const region = () => (within("main") && !within("nav") ? "main" : within("main") ? "main-nav" : within("header") ? "header" : within("footer") ? "footer" : "other");
  const flush = () => {
    const text = block.replace(/\s+/g, " ").trim();
    if (text && blockIn === "main") {
      page.blocks.push(text);
      if (within("details")) page.detailsWords += words(text);
    }
    block = "";
  };
  const text = (value) => {
    if (!value) return;
    if (titleText !== null) { titleText += value; return; }
    if (within("svg") || within("style") || within("template") || within("noscript") || !within("body")) return;
    const clean = decode(value);
    if (anchor) anchor.text += clean;
    if (heading) heading.text += clean;
    const where = region();
    if (where !== blockIn) { flush(); blockIn = where; }
    block += clean;
  };

  for (let m; (m = tag.exec(html)); ) {
    text(html.slice(at, m.index));
    at = tag.lastIndex;
    if (!m[2]) continue;
    const name = m[2].toLowerCase();
    if (m[1]) {
      if (!INLINE.has(name)) flush();
      if (name === "a" && anchor) { page.links.push(anchor); anchor = null; }
      if (/^h[1-6]$/.test(name) && heading) { page.h.push({ level: Number(name[1]), text: heading.text.replace(/\s+/g, " ").trim(), in: heading.in }); heading = null; }
      if (name === "title" && titleText !== null) {
        if (!within("svg")) { page.titles += 1; page.title ||= decode(titleText); page.titleIn = within("head") ? "head" : "body"; }
        titleText = null;
      }
      const back = stack.lastIndexOf(name);
      if (back >= 0) for (const gone of stack.splice(back)) count[gone] -= 1;
      // Cells and chips sit side by side: keep their words apart.
      if (name === "span" || name === "b" || name === "strong" || name === "a") block += " ";
      continue;
    }
    const a = attrs(m[3]);
    if (!INLINE.has(name)) flush();
    if (name === "script") {
      const end = html.indexOf("</script>", at);
      const body = html.slice(at, end);
      page.scriptBytes += body.length;
      if (a.type === "application/ld+json") page.jsonld.push(body);
      at = tag.lastIndex = end + 9;
      continue;
    }
    if (name === "meta") {
      const place = within("head") ? "head" : "body";
      if (a.name === "description") { page.description ??= a.content; page.descriptionIn = place; }
      if (a.name === "robots" || a.name === "googlebot") page.robots.push(a.content);
    }
    if (name === "link" && a.rel === "canonical") { page.canonical.push(a.href); page.canonicalIn = within("head") ? "head" : "body"; }
    if (name === "img" && !within("noscript")) {
      page.images += 1;
      if (a.alt === undefined) page.imagesNoAlt += 1;
      else if (a.alt.trim() === "") page.imagesEmptyAlt += 1;
      if (anchor && a.alt) anchor.alt = a.alt;
    }
    if (name === "a" && a.href !== undefined) anchor = { href: a.href, rel: a.rel ?? "", in: region(), text: "" };
    if (/^h[1-6]$/.test(name)) heading = { text: "", in: region() };
    if (name === "br") { block += " "; if (heading) heading.text += " "; if (anchor) anchor.text += " "; }
    if (name === "title") titleText = "";
    if (!VOID.has(name) && !m[3].endsWith("/")) { stack.push(name); count[name] = (count[name] ?? 0) + 1; }
  }
  flush();
  for (const link of page.links) link.text = (link.text.replace(/\s+/g, " ").trim() || (link.alt ? `[img] ${link.alt}` : "")).slice(0, 160);
  return page;
};

// ---------------------------------------------------------------------------
// URLs
// ---------------------------------------------------------------------------

const TYPES = [
  [/^\/$/, "home"], [/^\/shoes$/, "shoes index"], [/^\/shoes\/compare\//, "shoe compare"], [/^\/shoes\/best$/, "best hub"], [/^\/shoes\/best\//, "shoe best"], [/^\/shoes\//, "shoe"],
  [/^\/music\/artist\//, "music artist"], [/^\/music\/bpm\//, "music bpm"], [/^\/music\/pace\//, "music pace"], [/^\/music\/genre\//, "music genre"], [/^\/music\/workout\//, "music workout"], [/^\/music/, "music hub"],
  [/^\/fuel\/compare\//, "fuel compare"], [/^\/fuel\/best\//, "fuel best"], [/^\/fuel\/gels\//, "fuel product"], [/^\/fuel\/plan\//, "fuel plan"], [/^\/fuel$/, "fuel hub"],
  [/^\/pace-chart\/[^/]+\/[^/]+/, "pace goal"], [/^\/pace-chart/, "pace chart"], [/^\/rundown\/tag\//, "guide topic"], [/^\/rundown\/./, "guide"], [/^\/rundown$/, "guide index"], [/^\/tools\//, "tool"]
];
const typeOf = (url) => TYPES.find(([re]) => re.test(url.split("?")[0]))?.[1] ?? "other";

/** Site path (with query, without hash) of an internal link, or null. */
const internal = (href, from) => {
  let url;
  try { url = new URL(href, SITE + from); } catch { return null; }
  if (url.origin === base || url.origin === SITE) return ((url.pathname.replace(/\/+$/, "") || "/") + url.search);
  return null;
};
const SKIP = /^\/(api\/|_next\/|v1\/)|\.(png|jpe?g|svg|ico|xml|txt|webp|avif|json|webmanifest)(\?|$)/i;

const sitemapXml = await (await fetch(`${base}/sitemap.xml`)).text();
let sitemap = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => internal(decode(m[1]), "/"));
if (limit) sitemap = sitemap.slice(0, limit);
const inSitemap = new Set(sitemap);

// ---------------------------------------------------------------------------
// Crawl
// ---------------------------------------------------------------------------

const pages = new Map();
const queue = ["/", ...sitemap];
const queued = new Set(queue);
// Sign-in links differ only by where they return to: one of them is enough.
const variant = (url) => (url.startsWith("/login") ? "/login" : url);

const visit = async (url) => {
  const started = performance.now();
  let response;
  for (let attempt = 0; ; attempt++) {
    try {
      response = await fetch(base + url, { redirect: "manual", headers: { "user-agent": UA }, signal: AbortSignal.timeout(60000) });
      break;
    } catch (error) {
      if (attempt === 2) { pages.set(url, { url, status: 0, error: String(error) }); return; }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  const record = { url, type: typeOf(url), status: response.status, robotsHeader: response.headers.get("x-robots-tag") ?? "" };
  const location = response.headers.get("location");
  const body = await response.text();
  record.ms = Math.round(performance.now() - started);
  if (location) {
    record.redirect = internal(location, url) ?? location;
    pages.set(url, record);
    if (followLinks) enqueue(record.redirect);
    return;
  }
  record.bytes = Buffer.byteLength(body);
  record.gzip = zlib.gzipSync(body).length;
  if ((response.headers.get("content-type") ?? "").includes("html")) {
    const parsed = parse(body);
    for (const link of parsed.links) link.to = internal(link.href, url);
    record.page = parsed;
    if (followLinks) for (const link of parsed.links) if (link.to) enqueue(variant(link.to));
  }
  pages.set(url, record);
};
const enqueue = (url) => {
  if (!url?.startsWith("/") || SKIP.test(url) || queued.has(url) || limit) return;
  queued.add(url);
  queue.push(url);
};

let active = 0;
await new Promise((resolve) => {
  const next = () => {
    if (!queue.length && !active) return resolve();
    while (active < concurrency && queue.length) {
      const url = queue.shift();
      active += 1;
      visit(url).finally(() => {
        active -= 1;
        if (pages.size % 500 === 0) console.log(`${pages.size} fetched, ${queue.length} waiting`);
        next();
      });
    }
  };
  next();
});

// ---------------------------------------------------------------------------
// Links in, click depth
// ---------------------------------------------------------------------------

// A link to a URL with a query, or to a redirect, counts for the page a search
// engine would credit: the canonical one.
const credit = (url) => {
  for (let hops = 0; hops < 5; hops++) {
    const page = pages.get(url);
    if (page?.redirect) { url = page.redirect; continue; }
    const canonical = page?.page?.canonical[0];
    const target = canonical ? internal(canonical, url) : url.split("?")[0];
    return target ?? url;
  }
  return url;
};
const linksIn = new Map();
const depth = new Map([["/", 0]]);
for (const { url, page } of pages.values()) {
  if (!page || url.includes("?")) continue;
  const seen = new Map();
  for (const link of page.links) {
    if (!link.to || SKIP.test(link.to)) continue;
    const to = credit(variant(link.to));
    if (to === url) continue;
    seen.set(to, (seen.get(to) ?? false) || link.in === "main");
  }
  page.out = seen.size;
  page.outMain = [...seen.values()].filter(Boolean).length;
  for (const [to, main] of seen) {
    const row = linksIn.get(to) ?? { all: 0, main: 0 };
    row.all += 1;
    if (main) row.main += 1;
    linksIn.set(to, row);
  }
}
for (let edge = ["/"]; edge.length; ) {
  const following = [];
  for (const from of edge) {
    for (const link of pages.get(from)?.page?.links ?? []) {
      if (!link.to || SKIP.test(link.to)) continue;
      for (const to of new Set([variant(link.to), credit(variant(link.to))])) {
        if (depth.has(to)) continue;
        depth.set(to, depth.get(from) + 1);
        following.push(to);
      }
    }
  }
  edge = following;
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

const jsonld = (page) => {
  const types = [];
  let valid = true;
  for (const source of page.jsonld) {
    try {
      const data = JSON.parse(source);
      for (const node of data["@graph"] ?? [data]) types.push(node["@type"]);
      if (!String(data["@context"]).includes("schema.org")) valid = false;
    } catch { valid = false; }
  }
  return { types: types.flat(), valid };
};
const cell = (value) => String(value ?? "").replace(/[\t\r\n]+/g, " ");
const COLUMNS = [
  "url", "type", "status", "redirect", "in_sitemap", "depth", "links_in", "links_in_main", "links_out", "links_out_main",
  "words_main", "words_collapsed", "h1_count", "h1", "h2_count", "title", "title_length", "title_in", "description", "description_length",
  "canonical", "canonical_self", "canonical_in", "robots", "jsonld_types", "jsonld_valid", "images", "images_no_alt", "images_empty_alt",
  "html_bytes", "gzip_bytes", "inline_script_bytes", "ms"
];
const sorted = [...pages.values()].sort((a, b) => a.url.localeCompare(b.url));
const rows = sorted.map((record) => {
  const { url, page } = record;
  const incoming = linksIn.get(url) ?? { all: 0, main: 0 };
  const start = [url, record.type, record.status, record.redirect, inSitemap.has(url) ? 1 : 0, depth.get(url) ?? "", incoming.all, incoming.main];
  if (!page) return [...start, ...Array(COLUMNS.length - start.length - 1).fill(""), record.ms].map(cell).join("\t");
  const h1 = page.h.filter((h) => h.level === 1);
  const data = jsonld(page);
  const canonical = page.canonical[0] ?? "";
  record.words = page.blocks.reduce((sum, block) => sum + words(block), 0);
  return [
    ...start, page.out ?? "", page.outMain ?? "", record.words, page.detailsWords, h1.length, h1.map((h) => h.text).join(" | "), page.h.filter((h) => h.level === 2).length,
    page.title, page.title.length, page.titleIn, page.description ?? "", (page.description ?? "").length,
    canonical, canonical && internal(canonical, url) === url ? 1 : 0, page.canonicalIn ?? "", [...page.robots, record.robotsHeader].filter(Boolean).join(" ; "),
    data.types.join(","), data.valid ? 1 : 0, page.images, page.imagesNoAlt, page.imagesEmptyAlt, record.bytes, record.gzip, page.scriptBytes, record.ms
  ].map(cell).join("\t");
});
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, [COLUMNS.join("\t"), ...rows].join("\n") + "\n");
if (raw) {
  const file = fs.createWriteStream(path.resolve(raw));
  for (const record of sorted) {
    const page = record.page && { ...record.page, links: record.page.links.map(({ to, href, rel, in: where, text }) => ({ to: to ?? href, rel, in: where, text })) };
    file.write(JSON.stringify({ ...record, page, depth: depth.get(record.url), sitemap: inSitemap.has(record.url), linksIn: linksIn.get(record.url) }) + "\n");
  }
  await new Promise((resolve) => file.end(resolve));
}
const statuses = {};
for (const { status } of pages.values()) statuses[status] = (statuses[status] ?? 0) + 1;
console.log(`${pages.size} URLs (${sitemap.length} in the sitemap). Status: ${JSON.stringify(statuses)}. Saved ${out}`);
