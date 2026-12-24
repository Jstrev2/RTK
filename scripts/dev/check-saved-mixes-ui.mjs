/*
 * Saved mixes in real Chrome: two people, one browser, two tabs, and an account
 * that goes down. Exits 1 if a mix is lost or reaches the wrong account.
 *   node scripts/dev/check-saved-mixes-ui.mjs [http://localhost:3205]
 * The accounts are faked inside the browser (made-up sessions and an in-memory
 * saved_items table), so nothing leaves this computer.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3205";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.route(/google-analytics|googletagmanager|_vercel|dzcdn|scdn/, (r) => r.abort());

const person = (n) => ({
  access_token: `token-${n}.y.z`, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 360000,
  user: { id: `${String(n).repeat(8)}-1111-4111-8111-111111111111`, email: `runner${n}@example.com`, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" }
});
const A = person(1);
const B = person(2);
let rows = [];
let down = false;
let full = false; // reads work, writes fail
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
await context.route(/\/auth\/v1\//, (r) => r.fulfill({ json: {}, headers: cors }));
await context.route(/\/rest\/v1\//, (r) => {
  const request = r.request();
  if (request.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
  if (!/saved_items/.test(request.url())) return r.fulfill({ json: [], headers: cors });
  if (down || (full && request.method() !== "GET")) return r.fulfill({ status: 500, json: { message: "down" }, headers: cors });
  // Row-level security: the signed-in person's own rows, whatever the query asks for.
  const token = request.headers().authorization ?? "";
  const me = [A, B].find((p) => token.includes(p.access_token))?.user.id;
  const params = new URL(request.url()).searchParams;
  if (request.method() === "GET") return r.fulfill({ json: rows.filter((x) => x.user_id === me && `eq.${x.user_id}` === params.get("user_id")), headers: cors });
  if (request.method() === "DELETE") {
    rows = rows.filter((x) => !(x.user_id === me && `eq.${x.item_id}` === params.get("item_id")));
    return r.fulfill({ status: 204, body: "", headers: cors });
  }
  const row = request.postDataJSON();
  if (row.user_id !== me) return r.fulfill({ status: 403, json: { message: "row-level security" }, headers: cors });
  rows = [{ ...row, created_at: new Date().toISOString() }, ...rows.filter((x) => x.user_id !== me || x.item_id !== row.item_id)];
  return r.fulfill({ status: 201, body: "", headers: cors });
});

const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(20000);
const KEY = "sb-localhost-auth-token";
const visit = async (tab = page) => {
  await tab.goto(base + "/tools/music");
  await tab.getByRole("button", { name: /^Play a preview/ }).first().waitFor();
  await tab.waitForTimeout(900);
};
const signIn = async (who) => { await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [KEY, who]); await visit(); };
const signOut = async () => { await page.evaluate((k) => localStorage.removeItem(k), KEY); await visit(); };
const shelf = (tab = page) => tab.locator("[class*=shelf]").first();
const listed = async (tab = page) => {
  const button = tab.getByRole("button", { name: /^Saved mixes/ });
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  return (await tab.locator("[class*=shelfRow] strong").allInnerTexts()).sort();
};
const account = (who) => rows.filter((r) => r.user_id === who.user.id).map((r) => r.label).sort();
const status = async () => (await shelf().getByRole("status").allInnerTexts()).join(" ");
const save = async (name, tab = page) => {
  await tab.getByRole("button", { name: "New mix" }).click();
  await tab.getByRole("button", { name: "Save mix" }).click();
  await tab.getByLabel("Mix name").fill(name);
  await tab.getByRole("button", { name: "Save", exact: true }).click();
  await tab.waitForTimeout(500);
};
const check = (what, got, want) => { assert.deepEqual(got, want, what); console.log(`ok  ${what}`); };

await visit();
await signIn(A);
await save("Mix A");
check("saved signed in", [await listed(), account(A)], [["Mix A"], ["Mix A"]]);
down = true;
await save("Mix B");
assert.match(await status(), /Saved on this browser\. We couldn’t reach your account/);
check("saved while the account is down", [await listed(), account(A)], [["Mix A", "Mix B"], ["Mix A"]]);
await visit();
check("account still down on the next visit", await listed(), ["Mix A", "Mix B"]);
await signOut();
check("signed out: the account's mixes are not on show", await listed(), []);
assert.match(await shelf().innerText(), /2 more mixes here belong to an account/);
await save("Mix C");
check("saved signed out", await listed(), ["Mix C"]);
down = false;
await signIn(A);
check("signed in again: nothing lost, the waiting mix is sent", [await listed(), account(A)], [["Mix A", "Mix B", "Mix C"], ["Mix A", "Mix B"]]);
await signOut();
await signIn(B);
check("a second person sees only what was saved signed out", [await listed(), account(B)], [["Mix C"], []]);
await save("Mix D");
check("and saves to their own account", [account(A), account(B)], [["Mix A", "Mix B"], ["Mix D"]]);
await signOut();
await signIn(A);
check("the first person comes back to all of theirs", await listed(), ["Mix A", "Mix B", "Mix C"]);
await page.getByRole("button", { name: /to my account$/ }).click();
await page.waitForTimeout(500);
check("signed-out mixes go in when they say so", account(A), ["Mix A", "Mix B", "Mix C"]);

const tab = await context.newPage();
await visit(tab);
await save("Mix E", tab);
await page.waitForTimeout(300);
check("a mix saved in another tab shows here", await listed(), ["Mix A", "Mix B", "Mix C", "Mix E"]);
await page.getByRole("button", { name: "New mix" }).click(); // past the mix the other tab just saved
await save("Mix F");
check("saving here keeps it", [await listed(tab), account(A)], [["Mix A", "Mix B", "Mix C", "Mix E", "Mix F"], ["Mix A", "Mix B", "Mix C", "Mix E", "Mix F"]]);
await tab.close();

down = true;
await listed();
await page.getByRole("button", { name: "Remove Mix E" }).click();
await page.getByRole("button", { name: "Confirm removal" }).click();
await page.waitForTimeout(400);
assert.match(await status(), /nothing was removed/);
down = false;
await page.getByRole("button", { name: "Remove Mix E" }).click();
await page.getByRole("button", { name: "Confirm removal" }).click();
await page.waitForTimeout(400);
await visit();
check("a removed mix stays gone", [await listed(), account(A)], [["Mix A", "Mix B", "Mix C", "Mix F"], ["Mix A", "Mix B", "Mix C", "Mix F"]]);
rows = rows.filter((r) => r.label !== "Mix F");
await visit();
check("removed on another device: gone here too", await listed(), ["Mix A", "Mix B", "Mix C"]);

// The account answers but won't take writes: the page has to say so, now and after a reload.
full = true;
await save("Mix H");
await visit();
assert.match(await shelf().innerText(), /1 mix isn’t in your account yet/);
await listed();
assert.match(await page.locator("[class*=shelfRow]", { hasText: "Mix H" }).innerText(), /only on this browser/);
assert.doesNotMatch(await page.locator("[class*=shelfRow]", { hasText: "Mix A" }).innerText(), /only on this browser/);
full = false;
await visit();
assert.match(await shelf().innerText(), /Saved to your account/);
check("a mix the account wouldn't take is marked, then sent", account(A), ["Mix A", "Mix B", "Mix C", "Mix H"]);

// The keyboard keeps its place.
const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim() || document.activeElement?.tagName);
await listed();
await page.getByRole("button", { name: "Remove Mix H" }).focus();
await page.keyboard.press("Enter");
await page.getByRole("button", { name: "Confirm removal" }).focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
check("after a removal the keyboard is on Saved mixes", await focused(), "Saved mixes (3)");
await page.getByRole("button", { name: "New mix" }).click();
await page.getByRole("button", { name: "Save mix" }).focus();
await page.keyboard.press("Enter");
await page.getByLabel("Mix name").fill("Mix K");
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
check("and after saving", await focused(), "Saved mixes (4)");

// The sign-in runs out while the page is open: the account ignores the removal without an error.
await listed();
await page.evaluate((k) => localStorage.removeItem(k), KEY);
await page.getByRole("button", { name: "Remove Mix K" }).click();
await page.getByRole("button", { name: "Confirm removal" }).click();
await page.waitForTimeout(500);
assert.match(await status(), /nothing was removed/);
await signIn(A);
check("a removal without a valid sign-in is never called done", [await listed(), account(A)], [["Mix A", "Mix B", "Mix C", "Mix K"], ["Mix A", "Mix B", "Mix C", "Mix K"]]);
await page.getByRole("button", { name: "Remove Mix K" }).click();
await page.getByRole("button", { name: "Confirm removal" }).click();
await page.waitForTimeout(500);

// Signing in from an opened mix comes back to that mix.
await signOut();
await save("Mix J");
await listed();
await page.getByRole("button", { name: "Open Mix J" }).click();
const inMix = async () => (await page.getByRole("button", { name: /^Play a preview/ }).evaluateAll((b) => b.map((x) => x.getAttribute("aria-label")))).join();
const openedSongs = await inMix();
const link = await shelf().getByRole("link", { name: "Sign in" }).getAttribute("href");
assert.match(decodeURIComponent(link), /^\/login\?redirect=\/tools\/music#mix=/);
await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [KEY, A]);
await page.goto(base + link);
await page.waitForURL(/\/tools\/music/);
await page.getByRole("button", { name: /^Play a preview/ }).first().waitFor();
await page.waitForTimeout(900);
check("signing in comes back to the opened mix", await inMix(), openedSongs);
await page.getByRole("button", { name: /^Saved mixes/ }).click();
await page.getByRole("button", { name: "Remove Mix J" }).click();
await page.getByRole("button", { name: "Confirm removal" }).click();
await page.waitForTimeout(400);

// Lists from before mixes had owners, and damaged ones.
await page.evaluate(([mine]) => {
  const old = JSON.parse(localStorage.getItem("rtk-saved-mixes-v1")).filter((m) => m.owner === mine).map(({ name, hash, count, minutes }) => ({ name: name + " (old)", hash: hash.replace("=", "=AAAA"), count, minutes }));
  localStorage.setItem("rtk-saved-mixes-v1", JSON.stringify(old));
  localStorage.setItem("rtk-saved-mixes-account", mine);
}, [A.user.id]);
await signIn(B);
check("an old list from another account stays out of this one", [await listed(), account(B)], [["Mix D"], ["Mix D"]]);
await signIn(A);
check("and is all there for its owner", (await listed()).filter((n) => n.includes("(old)")).length, 3);
await signOut();
await page.evaluate(() => localStorage.setItem("rtk-saved-mixes-v1", "{oops"));
await visit();
await save("Mix G");
check("a damaged list is set aside, and saving works", [await listed(), await page.evaluate(() => localStorage.getItem("rtk-saved-mixes-v1-unreadable"))], [["Mix G"], "{oops"]);
check("page errors", errors, []);
await browser.close();
console.log("Saved mixes in Chrome OK.");
