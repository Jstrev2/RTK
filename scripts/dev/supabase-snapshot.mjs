/*
 * A read-only, cached stand-in for Supabase on localhost, for building and
 * testing without touching production more than once per query.
 *
 *   node scripts/dev/supabase-snapshot.mjs [--port 54400] [--dir .tmp/supabase-snapshot] [--env ../../../.env.local] [--host 127.0.0.1] [--offline]
 *
 * Run it, then build or start the site with
 *   NEXT_PUBLIC_SUPABASE_URL=http://localhost:54400
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=local   SUPABASE_SERVICE_ROLE_KEY=local
 *
 * - GET/HEAD /rest/v1/* is answered from disk. A query it has not seen is read
 *   once from production (the real keys stay in this process, read from --env)
 *   and saved. With --offline an unseen query fails instead.
 * - Anything that could write (POST, PATCH, PUT, DELETE, rpc) or sign someone
 *   in is refused with a 403, so a local test can never change production.
 * - With --shoes data/shoe-models-authored.json, values from that file replace
 *   the snapshot's in every shoe row, the way the daily sync will after a
 *   deploy, and the file's new shoes are there too (without a photo, as on day
 *   one). The saved snapshot itself stays as read.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const port = Number(arg("port", "54400"));
const dir = path.resolve(arg("dir", ".tmp/supabase-snapshot"));
const envFile = path.resolve(arg("env", ".env.local"));
const host = arg("host", "");
const offline = process.argv.includes("--offline");
fs.mkdirSync(dir, { recursive: true });

const env = Object.fromEntries(
  fs
    .readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, "")])
);
const upstream = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!upstream || !key || upstream.includes("localhost")) {
  console.error(`No production Supabase URL and key in ${envFile}`);
  process.exit(1);
}

const shoesFile = arg("shoes", "");
const authored = shoesFile ? new Map(JSON.parse(fs.readFileSync(path.resolve(shoesFile), "utf8")).map((row) => [row.item_key, row])) : null;
/**
 * The shoe table as it will be once the daily sync has run: the saved rows, the
 * file's values on top, and the file's new shoes. Answers the few kinds of query
 * the site makes; anything else gets the saved answer with the file's values in it.
 */
let table = null;
const shoeTable = async () => {
  if (table) return table;
  const saved = await read("GET", "/rest/v1/shoe_models?select=*&limit=1000", {});
  const rows = JSON.parse(saved.body);
  const blank = Object.fromEntries(Object.keys(rows[0]).map((name) => [name, null]));
  const known = new Set(rows.map((row) => row.item_key));
  const patch = (row, file) => Object.fromEntries(Object.entries(row).map(([name, value]) => [name, file[name] !== undefined && name in file ? file[name] : value]));
  const old = rows.map((row) => (authored.has(row.item_key) ? { ...patch(row, authored.get(row.item_key)), is_active: true } : { ...row, is_active: false }));
  const added = [...authored.values()].filter((file) => !known.has(file.item_key)).map((file) => ({ ...patch(blank, file), id: `new-${file.item_key}`, is_active: true, updated_at: new Date().toISOString() }));
  console.log(`shoe table: ${old.length} saved, ${added.length} new`);
  return (table = [...old, ...added]);
};
const answerShoes = async (url, accept = "") => {
  const query = new URL(url, "http://x").searchParams;
  let rows = await shoeTable();
  const text = (value) => (value === null || value === undefined ? null : String(value));
  for (const [name, value] of query) {
    if (["select", "order", "limit", "offset"].includes(name)) continue;
    const eq = value.match(/^eq\.(.*)$/s);
    const list = value.match(/^in\.\((.*)\)$/s);
    const dated = name === "or" && value.match(/^\(release_date\.is\.null,release_date\.lte\.([\d-]+)\)$/);
    if (eq) rows = rows.filter((row) => text(row[name]) === eq[1]);
    else if (list) {
      const wanted = new Set(list[1].split(",").map((part) => part.replace(/^"|"$/g, "")));
      rows = rows.filter((row) => wanted.has(text(row[name])));
    } else if (/^(gte|lte|gt|lt|neq)\./.test(value)) {
      const [, how, bound] = value.match(/^(\w+)\.(.*)$/s);
      const holds = { gte: (x) => x >= bound, lte: (x) => x <= bound, gt: (x) => x > bound, lt: (x) => x < bound, neq: (x) => x !== bound }[how];
      rows = rows.filter((row) => row[name] !== null && row[name] !== undefined && holds(typeof row[name] === "number" ? String(row[name]).padStart(bound.length, "0") : String(row[name])));
    } else if (dated) rows = rows.filter((row) => !row.release_date || row.release_date <= dated[1]);
    else return null;
  }
  const order = (query.get("order") ?? "").split(",").filter(Boolean).map((part) => part.split("."));
  rows = [...rows].sort((x, y) => {
    for (const [name, way] of order) {
      if (x[name] === y[name]) continue;
      const up = x[name] === null ? 1 : y[name] === null ? -1 : x[name] < y[name] ? -1 : 1;
      return way === "desc" ? -up : up;
    }
    return 0;
  });
  const from = Number(query.get("offset") ?? 0);
  rows = rows.slice(from, from + Number(query.get("limit") ?? 1000));
  const columns = query.get("select");
  if (columns && columns !== "*") {
    const names = columns.split(",").map((name) => name.trim());
    if (rows[0] && names.some((name) => !(name in rows[0]))) return null;
    rows = rows.map((row) => Object.fromEntries(names.map((name) => [name, row[name]])));
  }
  if (/pgrst\.object/.test(accept)) {
    return rows.length === 1
      ? { status: 200, body: JSON.stringify(rows[0]) }
      : { status: 406, body: JSON.stringify({ code: "PGRST116", details: `The result contains ${rows.length} rows`, message: "JSON object requested, multiple (or no) rows returned" }) };
  }
  return { status: 200, body: JSON.stringify(rows) };
};
const withAuthored = (url, saved) => {
  if (!authored || !url.startsWith("/rest/v1/shoe_models") || !saved.body) return saved.body;
  const body = JSON.parse(saved.body);
  const patch = (row) => {
    const file = row && authored.get(row.item_key);
    if (!file) return row;
    return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, key in file && file[key] !== undefined ? file[key] : value]));
  };
  return JSON.stringify(Array.isArray(body) ? body.map(patch) : patch(body));
};

let hits = 0;
let misses = 0;
let refused = 0;
const pending = new Map();

async function read(method, url, headers) {
  // "today" filters change every day; the snapshot is one moment, so the date is not part of the key.
  const keyed = url.replace(/(release_date\.lte\.)\d{4}-\d{2}-\d{2}/g, "$1TODAY");
  const id = crypto.createHash("sha1").update([method, keyed, headers.range ?? "", headers.prefer ?? "", headers.accept ?? ""].join("\n")).digest("hex");
  const file = path.join(dir, id + ".json");
  if (fs.existsSync(file)) {
    hits += 1;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  }
  if (offline) return { status: 503, headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "not in the snapshot (offline): " + url }) };
  if (!pending.has(id)) {
    pending.set(
      id,
      (async () => {
        misses += 1;
        const response = await fetch(upstream + url, { method, headers: { ...headers, apikey: key, authorization: `Bearer ${key}` } });
        const saved = {
          url,
          status: response.status,
          headers: Object.fromEntries(["content-type", "content-range", "preference-applied"].flatMap((name) => (response.headers.get(name) ? [[name, response.headers.get(name)]] : []))),
          body: await response.text()
        };
        if (response.ok) fs.writeFileSync(file, JSON.stringify(saved));
        return saved;
      })().finally(() => pending.delete(id))
    );
  }
  return pending.get(id);
}

http
  .createServer(async (req, res) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
    if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
    if (req.url === "/_stats") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ hits, misses, refused, dir }));
    const readable = (req.method === "GET" || req.method === "HEAD") && req.url.startsWith("/rest/v1/") && !req.url.startsWith("/rest/v1/rpc/");
    if (!readable) {
      refused += 1;
      console.log("refused", req.method, req.url.split("?")[0]);
      return res.writeHead(403, { ...cors, "content-type": "application/json" }).end(JSON.stringify({ message: "read-only local snapshot" }));
    }
    const pass = {};
    for (const name of ["range", "range-unit", "prefer", "accept", "accept-profile"]) if (req.headers[name]) pass[name] = req.headers[name];
    try {
      if (authored && req.method === "GET" && req.url.startsWith("/rest/v1/shoe_models?")) {
        const answer = await answerShoes(req.url, req.headers.accept);
        if (answer) return res.writeHead(answer.status, { ...cors, "content-type": "application/json" }).end(answer.body);
        console.log("answered from the saved rows:", req.url.slice(0, 200));
      }
      const saved = await read(req.method, req.url, pass);
      res.writeHead(saved.status, { ...cors, ...saved.headers }).end(req.method === "HEAD" ? undefined : withAuthored(req.url, saved));
    } catch (error) {
      res.writeHead(502, { ...cors, "content-type": "application/json" }).end(JSON.stringify({ message: String(error) }));
    }
  })
  .listen(port, host || undefined, () => console.log(`Supabase snapshot on http://${host || "localhost"}:${port} (${offline ? "offline" : "reads production once per new query"}), saved in ${dir}`));
