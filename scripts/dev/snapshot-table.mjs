/*
 * Join every cached Supabase page of one table into a single JSON array,
 * straight from the snapshot folder (no network at all).
 *
 *   node scripts/dev/snapshot-table.mjs music_songs out.json [--dir .tmp/supabase-snapshot]
 */
import fs from "node:fs";
import path from "node:path";
const [table, out] = process.argv.slice(2);
const at = process.argv.indexOf("--dir");
const dir = path.resolve(at > 0 ? process.argv[at + 1] : ".tmp/supabase-snapshot");
const rows = new Map();
for (const file of fs.readdirSync(dir)) {
  const saved = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  if (!saved.url?.startsWith(`/rest/v1/${table}?`) || saved.status >= 300) continue;
  let body;
  try { body = JSON.parse(saved.body); } catch { continue; }
  if (!Array.isArray(body)) continue;
  for (const row of body) {
    const id = row.id ?? row.item_key ?? JSON.stringify(row);
    rows.set(id, { ...rows.get(id), ...row });
  }
}
fs.writeFileSync(out, JSON.stringify([...rows.values()]));
console.log(`${rows.size} ${table} rows -> ${out}`);
