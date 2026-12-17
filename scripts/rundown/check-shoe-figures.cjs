// Lists guide sentences whose shoe numbers went stale when the catalog changed.
//
// Guides quote prices, weights, stacks and drops from data/shoe-models-authored.json.
// When the catalog corrects a number, those sentences start contradicting the shoe
// pages they link to. This flags a figure only if it matched the OLD catalog and
// no longer matches the new one, so figures a guide sourced elsewhere (a Nike
// US 10 weight, a sale price) are left alone.
//
//   git show origin/main:data/shoe-models-authored.json > /tmp/base.json
//   node scripts/rundown/check-shoe-figures.cjs /tmp/base.json
//
// Exits 1 when a guide needs updating. Fix the figure and anything computed from it
// ("$15 more", "the lightest of the four"), then run check-guides.mjs --write.
const fs = require("node:fs");
const path = require("node:path");
const root = require("node:path").resolve(__dirname, "..", "..");
const now = new Map(JSON.parse(fs.readFileSync(path.join(root, "data/shoe-models-authored.json"), "utf8")).map((r) => [r.item_key, r]));
const old = new Map(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((r) => [r.item_key, r]));
// Name -> key, for shoes named without a link. Longest names first.
const names = [...now.values()].map((r) => [r.name.toLowerCase(), r.item_key]).sort((a, b) => b[0].length - a[0].length);
const dir = path.join(root, "content/rundown");
const out = [];
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
  const text = fs.readFileSync(path.join(dir, file), "utf8");
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    // Split into clauses at sentence ends and semicolons so numbers attach to the nearest shoe.
    for (const clause of line.split(/(?<=[.;])\s+(?=[A-Z\[])|\s*\|\s*/)) {
      const keys = new Set();
      for (const m of clause.matchAll(/\(\/shoes\/([a-z0-9-]+)\)/g)) if (now.has(m[1]) || old.has(m[1])) keys.add(m[1]);
      if (!keys.size) {
        const low = clause.toLowerCase();
        for (const [name, key] of names) if (low.includes(name)) { keys.add(key); break; }
      }
      if (keys.size !== 1) continue; // ambiguous: two shoes in one clause
      const key = [...keys][0];
      const a = old.get(key), b = now.get(key);
      if (!b) { out.push(`${file}:${i + 1} ${key} REMOVED: ${clause.slice(0, 160)}`); continue; }
      if (!a) continue;
      const checks = [];
      for (const m of clause.matchAll(/\$(\d+)/g)) checks.push(["price", Number(m[1])]);
      for (const m of clause.matchAll(/(\d+(?:\.\d+)?) ?oz/g)) checks.push(["weight", Number(m[1])]);
      for (const m of clause.matchAll(/(\d+(?:\.\d+)?) ?mm (?:drop|offset)|(\d+(?:\.\d+)?) ?mm heel-to-toe/g)) checks.push(["drop", Number(m[1] ?? m[2])]);
      for (const m of clause.matchAll(/(\d+(?:\.\d+)?) ?mm (?:stack|heel)|stack (?:of |is )?(\d+(?:\.\d+)?) ?mm|(\d+(?:\.\d+)?) ?mm(?! drop)(?=[,.]| with| and)/g)) checks.push(["stack", Number(m[1] ?? m[2] ?? m[3])]);
      for (const [field, n] of checks) {
        const was = field === "price" ? [a.price] : field === "weight" ? [a.weight_mens, a.weight_womens] : field === "drop" ? [a.drop] : [a.stack];
        const is = field === "price" ? [b.price] : field === "weight" ? [b.weight_mens, b.weight_womens] : field === "drop" ? [b.drop] : [b.stack];
        if (was.includes(n) && !is.includes(n)) out.push(`${file}:${i + 1} ${key} ${field} ${n} -> ${is.join("/")}: ${clause.slice(0, 170)}`);
      }
    }
  });
}
console.log(out.length + " stale");
if (out.length) {
  console.log(out.join("\n"));
  process.exitCode = 1;
}
