/**
 * Stores a shoe's photo from a product page found by hand, for shoes the
 * automatic finders (backfill-shoe-images.mjs) can't match.
 *
 *   node scripts/catalog/shoe-image-from-page.mjs picks.json [--dry | --list]
 *
 * picks.json: { "<item_key>": "<product page url>" or [candidate urls], ... }
 * --list prints each page's photos; "<url>#photo=N" then stores photo N.
 * Look at what got stored: the side-view check passes some sole shots.
 *
 * The same rules as the finders: the page must answer a plain, identified
 * request (a site that refuses is skipped, never worked around), the page's
 * own product name must equal ours (sameModel, so a "Ghost 17" is never
 * filed as a "Ghost 16"), and pickPhoto prefers a clean side view among the
 * page's product photos. Results go into data/shoe-image-report.json.
 */
import "../load-env.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import {
  decodeEntities,
  ensureImageBucket,
  pickPhoto,
  sameModel,
  shopifyModelName,
  storeShoeImage,
  USER_AGENT
} from "../../lib/ingest/shoe-images.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const [picksPath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dry = process.argv.includes("--dry");
if (!picksPath) {
  console.error("usage: node scripts/catalog/shoe-image-from-page.mjs picks.json [--dry]");
  process.exit(1);
}
const picks = JSON.parse(fs.readFileSync(picksPath, "utf8"));

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const { data: shoes, error } = await supabase
  .from("shoe_models")
  .select("item_key,name,brand,image_url")
  .in("item_key", Object.keys(picks));
if (error) throw new Error(error.message);
const byKey = new Map(shoes.map((s) => [s.item_key, s]));

const meta = (html, property) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, "i"))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, "i"))?.[1] ??
  null;

/** Product names and photos from the page's JSON-LD, og: tags and title. */
function readPage(html, url) {
  const names = [];
  const images = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const nodes = [data].flat().flatMap((d) => [d, ...(d?.["@graph"] ?? []), ...(d?.hasVariant ?? [])]);
    for (const node of nodes) {
      if (!/Product/.test(String(node?.["@type"] ?? ""))) continue;
      if (node.name) names.push(String(node.name));
      for (const img of [node.image].flat()) {
        const src = typeof img === "string" ? img : img?.url;
        if (src) images.push(src);
      }
    }
  }
  const og = meta(html, "og:title");
  if (og) names.push(og);
  const title = html.match(/<title[^>]*>([^<]+)/i)?.[1];
  if (title) names.push(title);
  const ogImage = meta(html, "og:image");
  if (ogImage) images.unshift(ogImage);
  const abs = (src) => new URL(decodeEntities(src).replace(/^\/\//, "https://"), url).toString();
  return {
    names: [...new Set(names.map((n) => decodeEntities(n).replace(/\s+/g, " ").trim()))],
    images: [...new Set(images.map(abs))]
  };
}

const reportPath = path.join(root, "data", "shoe-image-report.json");
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
if (!dry) await ensureImageBucket(supabase);

let stored = 0;
for (const [key, urls] of Object.entries(picks)) {
  const shoe = byKey.get(key);
  if (!shoe) {
    console.log(`${key}: not in shoe_models`);
    continue;
  }
  // One page or several candidates: the first that passes is used.
  for (const url of [urls].flat()) {
    if (await tryPage(shoe, key, url)) break;
    await new Promise((r) => setTimeout(r, 1100));
  }
}
if (!dry) fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
console.log(`\n${dry ? "Dry run" : `Stored ${stored}`} of ${Object.keys(picks).length}.`);

async function tryPage(shoe, key, url) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, redirect: "follow" }).catch(() => null);
  if (!response?.ok) {
    console.log(`${key}: ${new URL(url).hostname} answered ${response?.status ?? "nothing"}, skipped`);
    return false;
  }
  const { names, images } = readPage(await response.text(), response.url);
  // Retailer titles carry extras ("Men's", "| Store name"); test each piece.
  const match = names
    .flatMap((n) => [n, ...n.split(/\s[|\-:]\s/)])
    .find((n) => sameModel(shoe, shopifyModelName(n)) || sameModel(shoe, `${shoe.brand} ${shopifyModelName(n)}`));
  const host = new URL(response.url).hostname;
  if (!match) {
    console.log(`${key}: ${host} names "${names.slice(0, 2).join('" / "')}", not ${shoe.name}, skipped`);
    return false;
  }
  if (!images.length) {
    console.log(`${key}: ${host} has no product photo`);
    return false;
  }
  if (process.argv.includes("--list")) {
    images.forEach((src, i) => console.log(`  ${key} #photo=${i}: ${src}`));
    return true;
  }
  // "<page>#photo=3" takes that one photo from the page (after looking at
  // them with --list), for pages whose first photo is a sole or a heel.
  const only = Number(new URL(url).hash.match(/photo=(\d+)/)?.[1] ?? NaN);
  const chosen = Number.isInteger(only) ? [images[only]].filter(Boolean) : images;
  if (!chosen.length) {
    console.log(`${key}: ${host} has no photo #${only}`);
    return false;
  }
  const hit = { imageUrl: chosen[0], alternates: chosen.slice(1), sourceUrl: response.url, source: "brand", sourceTitle: match };
  // A photo that isn't a clean side view (a sole, a heel, a lifestyle shot)
  // is passed over for the next candidate page.
  const photo = await pickPhoto(hit);
  // A photo chosen by hand (#photo=N) was looked at; trust it.
  if (!photo || (!photo.check.sideView && !Number.isInteger(only))) {
    console.log(`${key}: ${host} "${match}" has no clean side view (${images.length} photos), skipped`);
    return false;
  }
  if (dry) {
    console.log(`${key}: ${host} "${match}" side view ok`);
    return true;
  }
  try {
    const saved = await storeShoeImage(supabase, shoe, { ...hit, imageUrl: photo.url, alternates: [] });
    stored++;
    delete report.missing[key];
    report.found[key] = { name: shoe.name, source: "page", title: match, page: response.url, bytes: saved.bytes };
    console.log(`${key}: stored from ${host} "${match}"`);
    return true;
  } catch (err) {
    console.log(`${key}: ${host} ${err.message}`);
    return false;
  }
}
