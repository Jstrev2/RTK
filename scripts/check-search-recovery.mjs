// Offline regression checks. No database writes, requests or analytics.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadLib, root } from "./dev/bundle-lib.mjs";

const read = file => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const { pauseNewPages } = await loadLib("lib/publication.ts");
const { comparisonNotes } = await loadLib("lib/comparison-notes.ts");
const pairs = new Set(read("data/shoe-compare-retained.json"));
const shoes = new Map(read("data/shoe-models-authored.json").map(shoe => [shoe.item_key, shoe]));
for (const [slug, note] of comparisonNotes) {
  assert.ok(pairs.has(slug), slug);
  assert.equal(note.choices.length, 2);
  assert.ok(note.sources.length >= 2 && note.sources.every(([, url]) => new URL(url).protocol === "https:"));
  for (const key of slug.split("-vs-")) assert.ok(shoes.has(key), key);
}

if (pauseNewPages) {
  assert.equal(pairs.size, 2898);
  assert.equal(new Set(read("data/retained-artists.json")).size, 833);
  assert.equal(new Set(read("data/retained-fuel-pairs.json")).size, 397);
  assert.equal(comparisonNotes.size, 5);
  const prices = {
    "altra-escalante-4-vs-altra-escalante-5": [130, 140],
    "brooks-ariel-gts-24-vs-brooks-ariel-gts-26": [160, 170],
    "mizuno-neo-zen-vs-saucony-endorphin-azura": [150, 150],
    "saucony-endorphin-elite-2-vs-saucony-endorphin-pro-5": [290, 240],
    "brooks-glycerin-max-3-vs-mizuno-wave-sky-prime": [200, 200]
  };
  // A price change needs an editorial check before reusing a fixed dollar comparison.
  for (const slug of comparisonNotes.keys()) {
    assert.deepEqual(slug.split("-vs-").map(key => shoes.get(key).price), prices[slug], slug);
  }
}

const { syncFuelCatalog } = await loadLib("lib/fuel-sync.ts");
const file = read("data/fuel-catalog.json");
const saved = file.slice(1).map((row, i) => ({ ...row, is_active: i > 0 }));
saved[1].name += " (old)";
const fuelDb = { from: () => ({ select: () => ({ limit: async () => ({ data: saved }) }) }) };
const fuel = await syncFuelCatalog(fuelDb, { updatesOnly: true, dryRun: true, file });
assert.ok(fuel.ok, fuel.error);
assert.deepEqual(fuel.deferred, [file[0].item_key, file[1].item_key]);
assert.ok(fuel.updated.includes(file[2].item_key));
assert.equal(fuel.added.length + fuel.reactivated.length, 0);

const { syncGuides } = await loadLib("lib/guide-sync.ts");
const guides = read("content/guides.json").guides.slice(0, 3);
const existing = guides.slice(1).map((g, i) => ({ ...g, id: i, body: "Earlier copy", is_published: i === 1 }));
const guideDb = { from: () => ({ select: async () => ({ data: existing }) }) };
const original = globalThis.fetch;
try {
  globalThis.fetch = async () => Response.json({ guides });
  const sync = await syncGuides(guideDb, { dryRun: true });
  assert.ok(sync.ok, sync.error);
  if (pauseNewPages) {
    assert.deepEqual(sync.deferred, [guides[0].slug, guides[1].slug]);
    assert.deepEqual(sync.updated, [guides[2].slug]);
    assert.deepEqual(sync.added, []);
  }
} finally {
  globalThis.fetch = original;
}
console.log("Comparison notes, retained URLs, fuel and guide corrections passed.");
