// Saved mixes: no order of events may delete one, or send one person's mix to
// another account. No browser, no network, no account writes.
//   node scripts/check-saved-mixes.mjs
import assert from "node:assert/strict";
import { claimMixes, dropMix, isMix, markSynced, mergeAccount, parseMixes, putMix, visibleMixes } from "../lib/music/saved-mixes.ts";

const mix = (n, name = `Mix ${n}`) => ({ name, hash: `#mix=${n}..`, count: 8, minutes: 30 });
const names = (list) => list.map((m) => m.name);
const A = "user-a";
const B = "user-b";
const sync = (list, remote, user, before = list) => mergeAccount(before, list, remote, user);

/* ---- The two reported bugs (B17, B18) ---- */
{
  // Saved signed in, saved while the account was down, saved signed out, then sign in.
  let list = markSynced(putMix([], mix("a"), A), A, [mix("a")]);
  list = putMix(list, mix("b"), A);
  list = putMix(list, mix("c"), null);
  const { list: after, upload } = sync(list, [mix("a")], A);
  assert.deepEqual(names(visibleMixes(after, A)).sort(), ["Mix a", "Mix b", "Mix c"]);
  assert.deepEqual(names(upload), ["Mix b"], "only the mix this account is missing is sent");
  // A second person signs in on the same browser.
  const second = sync(after, [], B);
  assert.deepEqual(second.upload, [], "nothing of the first person's is sent");
  assert.deepEqual(names(visibleMixes(second.list, B)), ["Mix c"], "they see only what was saved signed out");
  assert.deepEqual(names(visibleMixes(second.list, A)).sort(), ["Mix a", "Mix b", "Mix c"], "the first person's mixes are still here");
}

/* ---- One rule at a time ---- */
{
  // Signed-out mixes reach an account only when claimed, and then once.
  const loose = putMix(putMix([], mix("x"), null), mix("y"), null);
  assert.deepEqual(sync(loose, [], A).upload, []);
  const claimed = claimMixes(loose, A);
  assert.equal(claimed.length, 2);
  assert.equal(sync(claimed, [], A).upload.length, 2);
  assert.deepEqual(visibleMixes(claimed, null), []);
  // A twin already in the account is not listed twice.
  assert.equal(visibleMixes(putMix(loose, mix("x"), A), A).length, 2);
  assert.equal(claimMixes(putMix(loose, mix("x"), A), A).length, 2);
}
{
  // Removed on another device: gone here too, but only because the account had it.
  const held = markSynced(putMix([], mix("a"), A), A, [mix("a")]);
  assert.deepEqual(sync(held, [], A).list, []);
  assert.equal(sync(putMix([], mix("a"), A), [], A).list.length, 1);
  // Renamed on another device: the account's name. Renamed here while it was down: ours, and it is sent.
  assert.deepEqual(names(sync(held, [mix("a", "New name")], A).list), ["New name"]);
  const renamed = sync(putMix(held, mix("a", "Mine"), A), [mix("a")], A);
  assert.deepEqual([names(renamed.list), names(renamed.upload)], [["Mine"], ["Mine"]]);
  // Renamed again while the first name was on its way: still to be sent.
  assert.equal(markSynced(putMix([], mix("a", "Two"), A), A, [mix("a", "One")])[0].synced, false);
}
{
  // Another tab saves or removes while the account is being asked.
  const before = markSynced(putMix([], mix("a"), A), A, [mix("a")]);
  const savedMeanwhile = markSynced(putMix(before, mix("d"), A), A, [mix("d")]);
  assert.deepEqual(names(sync(savedMeanwhile, [mix("a")], A, before).list).sort(), ["Mix a", "Mix d"]);
  assert.deepEqual(sync(dropMix(before, mix("a").hash, A), [mix("a")], A, before).list, [], "a removal is not undone");
}
{
  // Removing leaves another account's copy of the same songs alone.
  const both = putMix(putMix([], mix("a"), A), mix("a"), B);
  assert.deepEqual(dropMix(both, mix("a").hash, B).map((m) => m.owner), [A]);
  assert.deepEqual(dropMix(both, mix("a").hash, null).length, 2);
}

/* ---- Stored data, old and damaged ---- */
{
  const old = JSON.stringify([mix("a"), mix("b")]);
  assert.deepEqual(parseMixes(old, A).map((m) => [m.owner, m.synced]), [[A, false], [A, false]], "the old list belongs to the last account");
  assert.deepEqual(parseMixes(old, null).map((m) => m.owner), [null, null]);
  assert.equal(sync(parseMixes(old, A), [], B).upload.length, 0);
  for (const raw of ["{oops", "{}", "null", "3", '"x"']) assert.equal(parseMixes(raw, null), null, raw);
  for (const raw of [null, "", "[]"]) assert.deepEqual(parseMixes(raw, null), []);
  assert.deepEqual(names(parseMixes(JSON.stringify([null, 4, {}, { ...mix("a"), hash: "x" }, { ...mix("b"), owner: 7 }, mix("c")]), null)), ["Mix b", "Mix c"]);
  assert.ok(!isMix({ ...mix("a"), hash: "#mix=" + "a".repeat(16000) + ".." }));
  const list = putMix(putMix([], mix("a"), A), mix("b"), null);
  assert.deepEqual(parseMixes(JSON.stringify(list), B), list, "a stored list reads back as it was");
}

/* ---- 4,000 random stories: two people, two tabs, an account that comes and goes ---- */
let seed = 20261223;
const random = (n) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
let steps = 0;
for (let story = 0; story < 4000; story += 1) {
  let stored = [];
  const accounts = { [A]: new Map(), [B]: new Map() };
  let user = null;
  let down = false;
  let asking = null; // a sync another tab started, not finished yet
  let n = 0;
  const alive = new Map(); // hash -> who may hold it (null = saved signed out)
  const finish = () => {
    const { before, remote, who } = asking;
    asking = null;
    const { list, upload } = mergeAccount(before, stored, remote, who);
    stored = list;
    if (down || user !== who) return; // the database refuses rows for anyone but the signed-in person
    for (const m of upload) accounts[who].set(m.hash, m);
    stored = markSynced(stored, who, upload);
  };
  const events = {
    save() {
      const m = mix(++n);
      stored = putMix(stored, m, user);
      alive.set(m.hash, user);
      if (user && !down) {
        accounts[user].set(m.hash, m);
        stored = markSynced(stored, user, [m]);
      }
    },
    signIn() {
      user = random(2) ? A : B;
      events.ask();
    },
    signOut() { user = null; },
    ask() { if (user && !down) asking = { before: stored, remote: [...accounts[user].values()].reverse(), who: user }; },
    answer() { if (asking) finish(); },
    toggle() { down = !down; },
    remove() {
      const list = visibleMixes(stored, user);
      const m = list[random(list.length || 1)];
      if (!m || (m.owner && down)) return;
      if (m.owner) accounts[user].delete(m.hash);
      stored = dropMix(stored, m.hash, user);
      alive.delete(m.hash);
    },
    otherDevice() {
      const who = random(2) ? A : B;
      const [hash] = accounts[who].keys();
      if (hash) { accounts[who].delete(hash); alive.delete(hash); }
    },
    claim() {
      if (!user) return;
      const loose = visibleMixes(stored, user).filter((m) => m.owner === null);
      stored = claimMixes(stored, user);
      for (const m of loose) alive.set(m.hash, user);
      if (!down) {
        for (const m of loose) accounts[user].set(m.hash, m);
        stored = markSynced(stored, user, loose);
      }
    },
    reload() { stored = parseMixes(JSON.stringify(stored), user); }
  };
  const all = Object.keys(events);
  for (let i = 0; i < 25; i += 1) {
    events[all[random(all.length)]]();
    steps += 1;
    for (const [hash, owner] of alive) {
      const here = stored.some((m) => m.hash === hash && m.owner === owner);
      assert.ok(here || (owner && accounts[owner].has(hash)), `story ${story}: a mix was lost`);
    }
    for (const who of [A, B]) for (const hash of accounts[who].keys()) {
      if (alive.has(hash)) assert.equal(alive.get(hash), who, `story ${story}: a mix reached another account`);
    }
  }
  // Everyone signs in once more with the account up: each person has every mix of theirs, there and here.
  down = false;
  asking = null;
  for (const who of [A, B]) {
    user = who;
    events.ask();
    finish();
    for (const [hash, owner] of alive) if (owner === who) {
      assert.ok(accounts[who].has(hash) && visibleMixes(stored, who).some((m) => m.hash === hash), `story ${story}: not in both places`);
    }
  }
}
console.log(`Saved mixes OK: named cases and ${steps.toLocaleString("en-US")} random steps, no mix lost, none in the wrong account.`);
