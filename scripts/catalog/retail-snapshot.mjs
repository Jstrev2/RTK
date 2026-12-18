#!/usr/bin/env node
// Saves what retailers and fuel brands sell today, for the cloud routines.
//
// The weekly shoe audit and the monthly fuel audit run in a cloud sandbox whose
// network reaches GitHub and package registries but not retailer or brand
// sites. A GitHub Action (.github/workflows/retail-snapshot.yml) runs this
// script with open network access and force-pushes the result to the
// `retail-snapshot` branch, which the routines read with git.
//
// Only facts are kept: product names, links, prices, first-listed dates and
// spec lines (weight, drop, stack; carbs, sodium, caffeine). No marketing text.
//
//   node scripts/catalog/retail-snapshot.mjs --out <dir> [--only shoes|fuel]

import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const OUT = arg("--out", "retail-snapshot");
const ONLY = arg("--only", "");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const UA = "Mozilla/5.0 (compatible; RunnerToolkitCatalog/1.0; +https://runnertoolkit.com)";

const status = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { json = false, tries = 2, wait = 30000 } = {}) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: json ? "application/json" : "*/*" }, redirect: "follow", signal: AbortSignal.timeout(30000) });
      if (res.status === 429 && attempt < tries) {
        await sleep(wait);
        continue;
      }
      const body = await res.text();
      if (!res.ok) return { ok: false, status: res.status, url: res.url, body: "" };
      if (json) {
        try {
          return { ok: true, status: res.status, url: res.url, data: JSON.parse(body) };
        } catch {
          return { ok: false, status: res.status, url: res.url, body: "", error: "not JSON" };
        }
      }
      return { ok: true, status: res.status, url: res.url, body };
    } catch (error) {
      if (attempt === tries) return { ok: false, status: 0, url, body: "", error: String(error?.message ?? error) };
      await sleep(5000);
    }
  }
  return { ok: false, status: 0, url, body: "" };
}

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&apos;|&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&reg;|&trade;|™|®/g, "");

function textLines(html) {
  return decode(
    String(html ?? "")
      .replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr|\/td|\/th|\/dt|\/dd)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .split("\n")
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// Short spec lines only, joined with the value line that follows a bare label
// ("Weight" / "10.7oz / 303.3g").
function specLines(html, pattern) {
  const lines = textLines(html);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!pattern.test(line)) continue;
    if (line.length <= 24 && lines[i + 1] && lines[i + 1].length <= 60) out.push(`${line}: ${lines[i + 1]}`);
    else if (line.length <= 140) out.push(line);
  }
  return [...new Set(out)].slice(0, 8);
}

const priceRange = (variants = []) => {
  const prices = variants.map((v) => Number(v.price)).filter((n) => n > 0);
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? min : [min, max];
};

// ---------------------------------------------------------------- shoes

const SHOE_SPEC = /\b(weight|drop|offset|stack|heel[- ]to[- ]toe|heel height|forefoot height|midsole height)\b/i;
const NOT_ROAD = /\b(trail|spike|spikes|xc|cross country|tennis|pickleball|padel|court|clay|golf|walking|walker|sandal|slide|boot|gtx|gore-tex|waterproof|kids?|youth|junior|grade school|toddler|little kid|big kid|lifestyle|hiking|hike|recovery|clog|mule|moc|slip resistant|leather)\b/i;
const APPAREL = /\b(shorts?|tee|t-shirt|tank|jacket|pants?|tights?|bra|hoodie|polo|skirt|dress|socks?|hat|cap|visor|vest|jogger|crew|top|singlet|sleeve|gloves?|beanie|onesie|sweatshirt|capri|brief|headband|zip|layer|mock|leggings|bag|bottle|belt|insoles?|laces|crop|pullover|quarter|half|split|thermal|fleece)\b/i;
const GENDER = /\b(men'?s|women'?s|unisex|mens|womens)\b/i;

// Two names match when they have the same words, ignoring brand spellings,
// gender, width, word order and the foam names brands add or drop
// ("GEL-Cumulus 28" = "Cumulus 28", "Fresh Foam X 1080 v15" = "1080v15",
// "FuelCell SuperComp Elite v6" = "SC Elite 6", "Sky Prime" = "Wave Sky Prime",
// "EVO SL Exo" = "Adizero Evo SL Exo").
const normalize = (s) =>
  decode(String(s))
    .toLowerCase()
    .replace(/\bhoka one one\b/g, "hoka")
    .replace(/\bon running\b/g, "on")
    .replace(/\btopo athletic\b/g, "topo")
    .replace(/\b(men'?s|women'?s|unisex|mens|womens)\b/g, " ")
    .replace(/\b(wide|extra wide|x-wide|narrow|2e|4e|d width|b width)\b|\((d|2e|4e|b|ee|eeee)\)/g, " ")
    .replace(/\bfresh foam x\b|\bfresh foam\b|\bfuelcell\b|\bgel-|\bgel\b|\badizero\b/g, " ")
    .replace(/\bsupercomp\b/g, "sc")
    .replace(/\bwave\b/g, " ")
    .replace(/(\d)(v\d+)\b/g, "$1 $2")
    .replace(/\bv(\d+)\b/g, "$1")
    .split(/[^a-z0-9.+]+/)
    .filter(Boolean)
    .sort()
    .join(" ");

async function loadCatalog() {
  const rows = JSON.parse(await readFile(path.join(ROOT, "data/shoe-models-authored.json"), "utf8"));
  const byNorm = new Map();
  for (const r of rows) {
    byNorm.set(normalize(r.name), r.item_key);
    byNorm.set(normalize(r.name.replace(/^\S+\s/, "")), r.item_key); // without the brand word
  }
  // Stores sell a first version without its number ("SC Rebel" is our "SC Rebel v1").
  for (const r of rows.filter((row) => /\sv1$/i.test(row.name))) {
    const name = r.name.replace(/\s+v1$/i, "");
    for (const key of [normalize(name), normalize(name.replace(/^\S+\s/, ""))]) {
      if (!byNorm.has(key)) byNorm.set(key, r.item_key);
    }
  }
  const brands = [...new Set(rows.map((r) => r.brand))];
  return { rows, byNorm, brands };
}

function matchCatalog(catalog, brand, model) {
  const full = normalize(`${brand} ${model}`);
  const bare = normalize(model);
  return catalog.byNorm.get(full) ?? catalog.byNorm.get(bare) ?? null;
}

// Runner's Plus is a Shopify store whose products.json is open: every product
// with its type ("Men > Shoes > Running"), price, first-published date and the
// spec table (drop, weight).
async function runnersPlus(catalog) {
  const products = [];
  for (let page = 1; page <= 40; page++) {
    const res = await get(`https://www.runnersplus.com/products.json?limit=250&page=${page}`, { json: true });
    if (!res.ok) {
      status.push({ source: "runnersplus.com products.json", page, ok: false, status: res.status, error: res.error });
      break;
    }
    const batch = res.data.products ?? [];
    products.push(...batch);
    if (batch.length < 250) break;
    await sleep(1500);
  }
  const shoes = products.filter((p) => /Shoes > (Running|Racing)\b/.test(p.product_type ?? ""));
  status.push({ source: "runnersplus.com products.json", ok: products.length > 0, products: products.length, road_and_racing_shoes: shoes.length });
  return shoes.map((p) => {
    const gender = /^(Men|Women|Unisex)/.exec(p.product_type)?.[1] ?? null;
    const model = decode(p.title).replace(/^(Men'?s|Women'?s|Unisex)\s+/i, "").replace(new RegExp(`^${p.vendor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i"), "").trim();
    return {
      site: "runnersplus.com",
      brand: p.vendor,
      model,
      gender,
      type: p.product_type,
      url: `https://www.runnersplus.com/products/${p.handle}`,
      price: priceRange(p.variants),
      first_listed: (p.published_at || p.created_at || "").slice(0, 10) || null,
      available: p.variants.some((v) => v.available === true),
      specs: specLines(p.body_html, SHOE_SPEC),
      catalog_key: matchCatalog(catalog, p.vendor, model)
    };
  }).filter((s) => !NOT_ROAD.test(s.model));
}

// Holabird's products.json is closed, but its sitemaps list every product
// (one URL per colorway) in the order Shopify created them, so position is a
// rough age. Product pages (/products/<handle>.js) are fetched only for the
// newest models the catalog lacks, slowly.
async function holabird(catalog) {
  const index = await get("https://www.holabirdsports.com/sitemap.xml");
  if (!index.ok) {
    status.push({ source: "holabirdsports.com sitemap", ok: false, status: index.status, error: index.error });
    return [];
  }
  const maps = [...index.body.matchAll(/<loc>([^<]*sitemap_products_[^<]*)<\/loc>/g)].map((m) => decode(m[1]));
  const entries = [];
  for (const map of maps) {
    await sleep(2000);
    const res = await get(map);
    if (!res.ok) {
      status.push({ source: "holabirdsports.com sitemap", map, ok: false, status: res.status });
      continue;
    }
    for (const m of res.body.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = /<loc>([^<]+)<\/loc>/.exec(m[1])?.[1];
      const title = decode(/<image:title>([^<]*)<\/image:title>/.exec(m[1])?.[1] ?? "");
      if (loc && title) entries.push({ url: decode(loc), title });
    }
  }
  const brandWords = [...catalog.brands, "HOKA", "On Running", "Karhu", "361", "Newton", "Merrell", "Inov-8", "Veja", "Norda", "Kiprun", "Li-Ning", "Anta", "Xtep"];
  const brandOf = (title) => brandWords.find((b) => title.toLowerCase().startsWith(`${b.toLowerCase()} `));
  const groups = new Map();
  entries.forEach((e, i) => {
    const brand = brandOf(e.title);
    if (!brand) return;
    const g = GENDER.exec(e.title);
    if (!g) return; // shoes carry Men's / Women's / Unisex; most gear doesn't
    const model = e.title.slice(brand.length, g.index).trim();
    if (!model || NOT_ROAD.test(model) || APPAREL.test(model)) return;
    const key = normalize(`${brand} ${model}`);
    const group = groups.get(key) ?? { site: "holabirdsports.com", brand, model, byGender: {}, newest_position: 0 };
    const gender = /^w/i.test(g[1]) ? "Women" : /^u/i.test(g[1]) ? "Unisex" : "Men";
    group.byGender[gender] ??= e.url; // one colorway per gender is enough
    group.newest_position = Math.max(group.newest_position, i / Math.max(1, entries.length - 1));
    groups.set(key, group);
  });
  status.push({ source: "holabirdsports.com sitemap", ok: entries.length > 0, sitemaps: maps.length, products: entries.length, shoe_models: groups.size });

  const models = [...groups.values()].map((g) => ({
    site: g.site,
    brand: g.brand,
    model: g.model,
    urls: g.byGender,
    newest_position: Number(g.newest_position.toFixed(3)),
    catalog_key: matchCatalog(catalog, g.brand, g.model)
  }));

  // Details for the newest models we lack: the product feed says whether
  // Holabird files it under road running shoes; the page itself carries the
  // spec table (heel and forefoot height, offset, weight), read per gender.
  const wanted = models
    .filter((m) => !m.catalog_key)
    .sort((a, b) => b.newest_position - a.newest_position)
    .slice(0, 90);
  let fetched = 0;
  let pages = 0;
  let limited = false;
  for (const m of wanted) {
    if (limited) break;
    const first = Object.values(m.urls)[0];
    await sleep(3000);
    const res = await get(`${first}.js`, { json: true, tries: 2, wait: 45000 });
    if (!res.ok) {
      status.push({ source: "holabirdsports.com product", url: first, ok: false, status: res.status });
      if (res.status === 429) break; // still limited after a pause: stop asking
      continue;
    }
    const p = res.data;
    m.type = p.type ?? null;
    m.tags = (p.tags ?? []).filter((t) => /^(COLLECTION-Type|Shoe Type)/i.test(t));
    m.road = m.tags.some((t) => /COLLECTION-Type-Road Running Shoes/i.test(t));
    m.price = typeof p.price === "number" ? p.price / 100 : null;
    m.available = p.available === true; // some size can be ordered now
    // No first-listed date: Holabird republishes products daily, so theirs is always today.
    fetched++;
    if (!m.road) continue;
    m.specs = {};
    for (const [gender, url] of Object.entries(m.urls)) {
      await sleep(3000);
      const page = await get(url, { tries: 2, wait: 45000 });
      if (!page.ok) {
        status.push({ source: "holabirdsports.com page", url, ok: false, status: page.status });
        if (page.status === 429) limited = true;
        break;
      }
      m.specs[gender] = holabirdSpecs(page.body);
      pages++;
    }
  }
  status.push({ source: "holabirdsports.com product details", ok: true, requested: wanted.length, fetched, spec_pages: pages });
  return models;
}

// Holabird's spec table: a label line, then its value ("Offset" / "5mm").
function holabirdSpecs(html) {
  const lines = textLines(html);
  const out = {};
  for (let i = 0; i < lines.length - 1; i++) {
    const label = lines[i];
    const value = lines[i + 1];
    if (/^(forefoot height|heel height|offset|drop|weight|stack height)$/i.test(label) && value.length <= 30 && /\d/.test(value)) {
      out[label.toLowerCase()] ??= value;
    }
  }
  return out;
}

async function shoes() {
  const catalog = await loadCatalog();
  const rp = await runnersPlus(catalog);
  const hb = await holabird(catalog);
  const notInCatalog = [
    ...new Map(
      [...rp, ...hb.filter((m) => m.road)]
        .filter((s) => !s.catalog_key)
        .map((s) => [normalize(`${s.brand} ${s.model}`), `${s.brand} ${s.model}`])
    ).values()
  ].sort();
  return {
    note:
      "Road and racing shoes sold today by Runner's Plus (full product data) and Holabird Sports (sitemap titles; details for the newest models we lack; road: true when Holabird files it under road running shoes, and then specs per gender from the product page's spec table: heel height and forefoot height are the stack in mm, offset is the drop, weight is for that gender's sample size). not_in_catalog holds Runner's Plus road and racing shoes and Holabird road shoes that no catalog row matches. catalog_key is a name match against data/shoe-models-authored.json and can miss renamed models; check by hand before adding. specs are lines copied from the retailer page; weights there are usually men's US 9 / women's US 7 unless the line says otherwise. first_listed is the date the retailer published the product; available: true means some size can be ordered now.",
    not_in_catalog: notInCatalog,
    // Holabird models we lack whose page wasn't read this week, newest first: titles only.
    holabird_unchecked: hb.filter((m) => !m.catalog_key && m.road === undefined).sort((a, b) => b.newest_position - a.newest_position).map((m) => `${m.brand} ${m.model}`),
    runnersplus: rp,
    holabird: hb
  };
}

// ---------------------------------------------------------------- fuel

const FUEL_SPEC = /\b(carb|carbohydrate|sodium|caffeine|calorie|kcal|serving|sugar|potassium|electrolyte|mg|grams?)\b/i;

async function fuel() {
  const rows = JSON.parse(await readFile(path.join(ROOT, "data/fuel-catalog.json"), "utf8"));
  const hosts = [...new Set(rows.map((r) => { try { return new URL(r.product_url).host; } catch { return null; } }).filter(Boolean))].sort();
  const stores = {};
  for (const host of hosts) {
    await sleep(1500);
    const res = await get(`https://${host}/products.json?limit=250`, { json: true });
    if (!res.ok || !Array.isArray(res.data?.products)) {
      stores[host] = { shopify: false, status: res.status };
      continue;
    }
    stores[host] = {
      shopify: true,
      products: res.data.products.map((p) => ({
        title: decode(p.title),
        url: `https://${host}/products/${p.handle}`,
        type: p.product_type || null,
        price: priceRange(p.variants),
        variants: p.variants.length,
        first_listed: (p.published_at || p.created_at || "").slice(0, 10) || null,
        available: p.variants.some((v) => v.available !== false),
        facts: specLines(p.body_html, FUEL_SPEC)
      }))
    };
  }
  // Does every product page we link to still exist?
  const pages = [];
  for (const r of rows) {
    if (!r.product_url) continue;
    await sleep(700);
    const res = await get(r.product_url, { tries: 1 });
    pages.push({
      item_key: r.item_key,
      url: r.product_url,
      status: res.status,
      final_url: res.url !== r.product_url ? res.url : undefined,
      // Nutrition lines from the page itself, for brands whose store isn't Shopify.
      facts: res.ok && !stores[new URL(r.product_url).host]?.shopify ? specLines(res.body, FUEL_SPEC) : undefined
    });
  }
  status.push({ source: "fuel brand stores", ok: true, hosts: hosts.length, shopify: Object.values(stores).filter((s) => s.shopify).length });
  status.push({ source: "fuel product pages", ok: true, checked: pages.length, not_ok: pages.filter((p) => p.status !== 200).length });
  return {
    note:
      "Every product in each fuel brand's own US store (Shopify stores only; the others show shopify: false and need the brand page), plus the HTTP status of every product_url in data/fuel-catalog.json. facts are short lines from the product page that mention carbs, sodium, caffeine, calories or serving size; the label photo is the final word.",
    stores,
    product_pages: pages
  };
}

// ---------------------------------------------------------------- main

await mkdir(OUT, { recursive: true });
const started = new Date().toISOString();
if (ONLY !== "fuel") await writeFile(path.join(OUT, "shoes.json"), JSON.stringify(await shoes(), null, 1));
if (ONLY !== "shoes") await writeFile(path.join(OUT, "fuel.json"), JSON.stringify(await fuel(), null, 1));
await writeFile(path.join(OUT, "status.json"), JSON.stringify({ started, finished: new Date().toISOString(), sources: status }, null, 1));
// This branch holds data, not the site: tell Vercel not to deploy it.
await writeFile(path.join(OUT, "vercel.json"), JSON.stringify({ git: { deploymentEnabled: false } }, null, 2) + "\n");
await writeFile(
  path.join(OUT, "README.md"),
  `# Retail snapshot\n\nWritten by .github/workflows/retail-snapshot.yml on main (scripts/catalog/retail-snapshot.mjs).\nThe weekly shoe audit and monthly fuel audit routines read it because their sandbox cannot reach retailer sites.\n\n- shoes.json: road and racing shoes on sale now, and which ones the catalog lacks\n- fuel.json: fuel brand store listings and whether each linked product page still loads\n- status.json: what each source returned on ${started.slice(0, 10)}\n`
);
const failed = status.filter((s) => s.ok === false);
console.log(JSON.stringify(status, null, 1));
console.log(`${failed.length} failed requests; written to ${OUT}`);
