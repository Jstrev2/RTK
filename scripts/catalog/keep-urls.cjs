// Keeps published shoe URLs alive when the catalog changes.
//
// /shoes/compare/<a>-vs-<b> pairs each shoe with its nearest matches, and
// /shoes/best/<list> needs four shoes that fit. So a corrected weight, drop,
// price or support level, or a new shoe, can drop pages that were already
// published and indexed. This script compares the pages the old catalog
// produced with the pages the new one produces and, with --write, adds every
// page that would disappear to data/shoe-compare-retained.json and
// data/shoe-best-retained.json, which lib/content/shoes.ts honours.
//
//   git show origin/main:data/shoe-models-authored.json > /tmp/base.json
//   node scripts/catalog/keep-urls.cjs --base /tmp/base.json            report only
//   node scripts/catalog/keep-urls.cjs --base /tmp/base.json --write    retain what would drop
//
// Needs node_modules (typescript). No database: the catalog files stand in for it.
// Exits 1 when a page would drop and --write was not given.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..", "..");
const arg = (flag) => {
  const at = process.argv.indexOf(flag);
  return at === -1 ? null : process.argv[at + 1];
};
const basePath = arg("--base");
const headPath = arg("--head") ?? path.join(root, "data", "shoe-models-authored.json");
const write = process.argv.includes("--write");
if (!basePath) {
  console.error("usage: keep-urls.cjs --base <old catalog.json> [--head <new catalog.json>] [--write]");
  process.exit(2);
}

// Load lib/content/shoes.ts with the catalog rows in place of the database.
let rows = [];
const table = {
  from() {
    const query = {
      select: () => query, eq: () => query, order: () => query, or: () => query, limit: () => query,
      then: (resolve) =>
        Promise.resolve({
          data: rows.map((row, i) => ({ id: String(i), is_active: true, image_url: null, updated_at: null, retailer_url: null, ...row })),
          error: null
        }).then(resolve)
    };
    return query;
  }
};
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return resolveFilename.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...rest);
};
const loadModule = Module._load;
Module._load = function (request, ...rest) {
  if (request === "react") return { cache: (fn) => fn };
  if (request === "next/cache") return { unstable_cache: (fn) => fn };
  if (request.endsWith("supabase-admin")) return { getSupabaseAdmin: () => table };
  return loadModule.call(this, request, ...rest);
};
require.extensions[".ts"] = (mod, file) => {
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true, resolveJsonModule: true }
  });
  mod._compile(compiled.outputText, file);
};

const pagesFor = async (catalog) => {
  rows = catalog;
  // A fresh copy of the library, so nothing memoised from the other catalog carries over.
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(path.join(root, "lib")) || key.startsWith(path.join(root, "data"))) delete require.cache[key];
  }
  const lib = require(path.join(root, "lib", "content", "shoes.ts"));
  const [pairs, lists] = await Promise.all([lib.getComparisonIndex(), lib.getCollectionIndex()]);
  return {
    shoes: new Set(catalog.map((row) => row.item_key)),
    compare: pairs.pairs.map((pair) => pair.slug),
    best: lists.list.map((list) => list.slug)
  };
};

const save = (file, list) => {
  const crlf = fs.readFileSync(file, "utf8").includes("\r\n");
  const out = JSON.stringify(list, null, 2) + "\n";
  fs.writeFileSync(file, crlf ? out.replace(/\n/g, "\r\n") : out);
};

(async () => {
  const before = await pagesFor(JSON.parse(fs.readFileSync(basePath, "utf8")));
  const after = await pagesFor(JSON.parse(fs.readFileSync(headPath, "utf8")));
  const afterCompare = new Set(after.compare);
  const afterBest = new Set(after.best);
  const lostCompare = before.compare.filter((slug) => !afterCompare.has(slug));
  const lostBest = before.best.filter((slug) => !afterBest.has(slug));
  const lostShoes = [...before.shoes].filter((key) => !after.shoes.has(key));

  // A pair can stay only while both of its shoes are in the catalog.
  const bothLive = (slug) => {
    for (let at = slug.indexOf("-vs-"); at >= 0; at = slug.indexOf("-vs-", at + 1)) {
      if (after.shoes.has(slug.slice(0, at)) && after.shoes.has(slug.slice(at + 4))) return true;
    }
    return false;
  };
  const keepCompare = lostCompare.filter(bothLive);
  const gone = lostCompare.filter((slug) => !bothLive(slug));

  console.log(`shoes ${before.shoes.size} -> ${after.shoes.size}, comparisons ${before.compare.length} -> ${after.compare.length}, lists ${before.best.length} -> ${after.best.length}`);
  if (lostShoes.length) console.log(`shoe pages removed (add them to data/shoe-redirects.json if a current model replaces them):\n  ${lostShoes.join("\n  ")}`);
  if (gone.length) console.log(`comparisons that go with those shoes:\n  ${gone.join("\n  ")}`);
  console.log(`comparisons that would drop: ${keepCompare.length}`);
  console.log(`lists that would drop: ${lostBest.length}${lostBest.length ? "\n  " + lostBest.join("\n  ") : ""}`);

  if (!keepCompare.length && !lostBest.length) return;
  if (!write) {
    console.log("Run again with --write to retain them.");
    process.exit(1);
  }
  const comparePath = path.join(root, "data", "shoe-compare-retained.json");
  const bestPath = path.join(root, "data", "shoe-best-retained.json");
  save(comparePath, [...new Set([...JSON.parse(fs.readFileSync(comparePath, "utf8")), ...keepCompare])].sort());
  save(bestPath, [...new Set([...JSON.parse(fs.readFileSync(bestPath, "utf8")), ...lostBest])].sort());

  // Confirm: a list with fewer than three shoes left cannot be retained.
  const kept = await pagesFor(JSON.parse(fs.readFileSync(headPath, "utf8")));
  const stillLost = [
    ...keepCompare.filter((slug) => !kept.compare.includes(slug)).map((slug) => `/shoes/compare/${slug}`),
    ...lostBest.filter((slug) => !kept.best.includes(slug)).map((slug) => `/shoes/best/${slug}`)
  ];
  console.log(`retained ${keepCompare.length} comparisons and ${lostBest.length} lists`);
  if (stillLost.length) {
    console.log(`still dropped (too few shoes left; redirect these by hand):\n  ${stillLost.join("\n  ")}`);
    process.exit(1);
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
