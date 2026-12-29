/**
 * The nightly shoe sync (lib/catalog-sync.ts) against a made-up table:
 * it reads past 1,000 rows, writes only what differs, switches listed shoes
 * back on, and refuses a file that would gut or flood the catalog.
 *   node scripts/check-catalog-sync.mjs
 */
import assert from "node:assert/strict";
import { loadLib } from "./dev/bundle-lib.mjs";
const { syncShoeCatalog } = await loadLib("lib/catalog-sync.ts");

const shoe = (n, more = {}) => ({ item_key: `shoe-${String(n).padStart(5, "0")}`, name: `Shoe ${n}`, brand: "Brand", price: 100, popularity: 0, release_date: "2025-01-01", ...more });
const row = (s, active = true) => ({ ...s, is_active: active });

/** Answers the calls the sync makes, at most 1,000 rows at a time like the real one. Can fail from one write on. */
const table = (rows, failAt = Infinity) => {
  const writes = { upserts: [], updates: [], reads: 0, batches: 0 };
  return {
    writes,
    from: () => ({
      select: () => ({ order: () => ({ range: async (from, to) => (writes.reads++, { data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null }) }) }),
      upsert: async (batch) => (++writes.batches >= failAt ? { error: { message: "timeout" } } : (writes.upserts.push(...batch), { error: null })),
      update: (patch) => ({ in: async (_, keys) => (writes.updates.push([patch, keys]), { error: null }) })
    })
  };
};

// 1,050 shoes in the table, one changed, one switched off, one new, one with only a new score.
const file = Array.from({ length: 1050 }, (_, i) => shoe(i));
const rows = file.map((s, i) => row(s, i !== 1040));
file[1045] = { ...file[1045], price: 120 };
file[3] = { ...file[3], popularity: 9 };
file.push(shoe(2000));
let db = table(rows);
let r = await syncShoeCatalog(db, { rows: file });
assert.ok(r.ok, r.error);
assert.equal(db.writes.reads, 2);
assert.deepEqual([r.added, r.updated, r.reactivated, r.reranked, r.deactivated], [["shoe-02000"], ["shoe-01045"], ["shoe-01040"], ["shoe-00003"], []]);
assert.equal(db.writes.upserts.length, 3);
assert.deepEqual([...r.written].sort(), ["shoe-01040", "shoe-01045", "shoe-02000"]);

// A publication hold must still apply corrections and ignore new or withdrawn shoes.
db = table(rows);
r = await syncShoeCatalog(db, { rows: file, updatesOnly: true });
assert.ok(r.ok, r.error);
assert.deepEqual(r.deferred, ["shoe-01040", "shoe-02000"]);
assert.deepEqual(r.written, ["shoe-01045"]);
assert.deepEqual(r.reranked, ["shoe-00003"]);

// The third batch of 100 fails: the 200 rows before it are reported, so their pages still get refreshed.
db = table(rows, 3);
r = await syncShoeCatalog(db, { rows: file.map((s) => ({ ...s, price: 130 })) });
assert.ok(!r.ok && /upsert failed/.test(r.error));
assert.deepEqual(r.written, db.writes.upserts.map((s) => s.item_key));
assert.equal(r.written.length, 200);

// Exactly full pages: one more read, no loop without end.
db = table(rows.slice(0, 1000));
r = await syncShoeCatalog(db, { rows: file.slice(0, 1000).map((s) => ({ ...s, price: 100, popularity: 0 })) });
assert.ok(r.ok && db.writes.reads === 2 && !db.writes.upserts.length);

// A cut-off file, too many removals, a flood of new shoes: nothing is written.
for (const [rowsNow, bad, why] of [
  [rows, file.slice(0, 100), /only 100 rows/],
  [rows, file.slice(0, 1000), /refusing to deactivate/],
  [rows.slice(0, 300), Array.from({ length: 1300 }, (_, i) => shoe(i)), /refusing to add/]
]) {
  db = table(rowsNow);
  r = await syncShoeCatalog(db, { rows: bad });
  assert.ok(!r.ok && why.test(r.error), r.error);
  assert.equal(db.writes.upserts.length + db.writes.updates.length + r.written.length, 0);
}
console.log("Shoe sync: pages, changes and limits all work.");
