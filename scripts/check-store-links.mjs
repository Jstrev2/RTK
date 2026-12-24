// Buy links open the right shoe: checks data/store-links.json and lib/store-links.ts
// against the catalog file. No network. Run with node scripts/check-store-links.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadLib, root } from "./dev/bundle-lib.mjs";

const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const shoes = read("data/shoe-models-authored.json").filter((shoe) => shoe.is_active !== false);
const { links } = read("data/store-links.json");
const ids = new Set(shoes.map((shoe) => shoe.item_key));
const s = await loadLib("lib/store-links.ts");

for (const id of Object.keys(links)) assert.ok(ids.has(id), `${id} is not in the catalog`);
const seen = new Map();
let exactCount = 0;
for (const shoe of shoes) {
  const entry = { id: shoe.item_key, name: shoe.name, brand: shoe.brand };
  const { exact, search } = s.shopLinks(entry);
  if (exact.length) exactCount++;
  // A brand our stores don't sell gets its own shop and Amazon, not searches that come up empty.
  const carried = Object.keys(links).some((id) => id.startsWith(`${shoe.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-`));
  if (carried) assert.ok(exact.length + search.length >= 3, shoe.name);
  else assert.ok(search.length >= 1 && search.every((link) => ["amazon", "dicks"].includes(link.retailer)), shoe.name);
  const urls = [...exact, ...search].map((link) => link.url);
  assert.equal(new Set(urls).size, urls.length, `${shoe.name}: the same link twice`);
  for (const link of exact) {
    assert.match(link.url, /^https:\/\//, shoe.name);
    assert.doesNotMatch(link.url, /[?&](q|k|searchtext|searchTerm)=/, `${shoe.name}: a search passed off as the shoe's page`);
    if (link.retailer === "brand") {
      assert.doesNotMatch(link.url, /\/\/(corp|press|news|about|in|uk)\.|\.co\.uk|\/(blog|press|stories)\/|press-release|newsroom|\/(?!en[-_]us\/)[a-z]{2}[-_][a-z]{2}\//i, `${shoe.name}: not a US shop page`);
      assert.doesNotMatch(link.url, /\/c\/|\/men-|regular_fit|saucony\.com\/en\/[^/]+\/$/, `${shoe.name}: a list of shoes, not the shoe`);
      if (!/wide/i.test(link.label)) assert.doesNotMatch(link.url, /wide|narrow/, `${shoe.name}: opens one width only and doesn't say so`);
      // Whose sizes it opens, when the address says.
      const word = link.url.match(/(?<![a-z])(wo)?mens?(?![a-z])/);
      if (word) assert.equal(link.size, word[1] ? "women" : "men", `${shoe.name}: ${link.url} is not labelled ${word[0]}`);
      if (/ANA_101[12]/.test(link.url)) assert.equal(link.size, link.url.includes("ANA_1012") ? "women" : "men", `${shoe.name}: ${link.url}`);
    }
    if (/fleetfeet|zappos/.test(link.url)) {
      assert.ok(!seen.has(link.url) || seen.get(link.url) === shoe.item_key, `${link.url} is on ${shoe.name} and ${seen.get(link.url)}`);
      seen.set(link.url, shoe.item_key);
    }
    // The version number in the address is the shoe's own.
    const slug = link.url.match(/fleetfeet\.com\/products\/(.+)$/)?.[1];
    const version = shoe.name.match(/(\d+)(?!.*\d)/)?.[1];
    if (slug && version) assert.match(slug, new RegExp(`(^|\\D)${version}(\\D|$)`), `${shoe.name} -> ${slug}`);
  }
  // A store we link exactly is not offered as a search too.
  if (exact.some((link) => link.retailer === "fleet_feet")) assert.ok(!search.some((link) => link.retailer === "fleet_feet"), shoe.name);
  for (const count of [2, 3]) {
    const top = s.topShopLinks(entry, count);
    assert.equal(top.length, Math.min(count, exact.length + search.length), shoe.name);
    if (exact.length) assert.ok(top[0].exact, shoe.name);
  }
}
assert.ok(exactCount > 300, `${exactCount} shoes with an exact link`);
console.log(`Store links: ${exactCount} of ${shoes.length} shoes open at their own page, no address used for two shoes.`);
