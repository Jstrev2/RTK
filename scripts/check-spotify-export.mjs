// Node 24. No Spotify credentials, network requests or account writes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { finishSpotifySave, startSpotifySave } from "../lib/music/spotify-export.ts";

const storage = () => {
  const map = new Map();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k)
  };
};
let redirect;
const origin = "https://runnertoolkit.com";
globalThis.window = { location: { origin, assign: url => { redirect = new URL(url); } } };
globalThis.sessionStorage = window.sessionStorage = storage();
globalThis.localStorage = window.localStorage = storage();
const first = "A".repeat(22), second = "B".repeat(22), playlist = "P".repeat(22);
const known = { id: first, title: "Known", artist: "Test" };
const unknown = { id: null, title: "One more", artist: "Artist" };
const mix = "#mix=.test.";
const start = async (tracks = [known]) => {
  await startSpotifySave("test", { name: "Test", description: "Test", tracks, mix });
  assert.equal(redirect.origin, "https://accounts.spotify.com");
  const q = redirect.searchParams;
  assert.equal(q.get("scope"), "playlist-modify-private");
  assert.equal(q.get("redirect_uri"), origin + "/tools/music/spotify");
  return new URLSearchParams({ state: q.get("state"), code: "test" });
};

let posts = [], mode = "", calls = 0;
const reply = (data, status = 200) => Response.json(data, { status });
globalThis.fetch = async (path, options) => {
  calls++;
  const url = new URL(path);
  if (url.hostname === "accounts.spotify.com") {
    const verifier = options.body.get("code_verifier");
    const hash = createHash("sha256").update(verifier).digest("base64url");
    assert.equal(hash, redirect.searchParams.get("code_challenge"));
    return mode === "expired" ? reply({}, 400) : reply({ access_token: "test" });
  }
  assert.equal(url.hostname, "api.spotify.com");
  assert.equal(options.headers.Authorization, "Bearer test");
  if (url.pathname === "/v1/search") {
    if (mode === "busy") return reply({}, 429);
    const track = { name: "One more", artists: [{ name: "Artist" }], id: second };
    const items = [{ ...track, name: "One more - Live" }, { ...track, artists: [{ name: "Cover" }] }];
    if (mode !== "missing") items.push(track);
    return reply({ tracks: { items } });
  }
  const data = JSON.parse(options.body);
  if (url.pathname === "/v1/me/playlists") {
    assert.equal(data.public, false);
    if (mode === "refused") return reply({}, 403);
    posts.push("create");
    return reply({ id: playlist }, 201);
  }
  assert.equal(url.pathname, "/v1/playlists/" + playlist + "/items");
  if (mode === "partial" && posts.length === 2) return reply({}, 503);
  posts.push(data.uris);
  return reply({ snapshot_id: "ok" }, 201);
};

const reject = async (params, reason) => {
  await assert.rejects(finishSpotifySave(params), error => error.reason === reason &&
    (reason === "expired" || error.mix === mix) && (reason !== "items" || (error.url.endsWith(playlist) && error.added === 100)));
};
let params = await start();
await reject(new URLSearchParams({ state: "other", error: "access_denied" }), "expired");
params.set("error", "access_denied");
await reject(params, "cancelled");
assert.equal(calls, 0);

for (const [which, expected] of [["expired","signin"], ["refused","refused"], ["busy","busy"], ["missing","unmatched"]]) {
  mode = which;
  await reject(await start([unknown]), expected);
  assert.deepEqual(posts, []);
}
const skipped = await finishSpotifySave(await start([known, unknown]));
assert.deepEqual(skipped.missing, ["One more · Artist"]);
assert.equal(skipped.added, 1);
posts = [];
mode = "partial";
await reject(await start(Array(101).fill(known)), "items");
posts = [];
mode = "ok";
params = await start([known, unknown, ...Array(101).fill(known)]);
window.sessionStorage = storage(); // Simulate mobile OAuth returning to a new tab.
const saved = await finishSpotifySave(params);
assert.equal(saved.added, 103);
assert.deepEqual(posts.map(a => Array.isArray(a) ? a.length : a), ["create", 100, 3]);
assert.deepEqual(posts[1].slice(0, 2), [first, second].map(id => "spotify:track:" + id));
assert.equal(saved.mix, mix);
assert.equal(localStorage.getItem("rtk-spotify-save"), null);
await reject(params, "expired");
console.log("Spotify export passed: private PKCE, cancellation, mismatched state, refusal, rate limit, unmatched, order, batches, partial save, cross-tab return and replay.");
