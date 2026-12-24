/*
 * The clothing tool, the site search box and the header menu in the installed
 * Chrome, at 390 and 1280 px. The weather service is always a stand-in: no
 * request leaves this computer.
 *   node scripts/check-wear-search-ui.mjs [http://localhost:3206]
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3206";
const sample = JSON.parse(fs.readFileSync(new URL("./clothing/forecast-sample.json", import.meta.url), "utf8"));
const periods = sample.hourly.properties.periods;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [], outside = [];
let weather = "ok", asked = [];

async function open(viewport, more = {}) {
  const context = await browser.newContext({ viewport, locale: "en-US", timezoneId: "America/New_York", reducedMotion: "reduce", ...more });
  await context.route((url) => url.origin !== new URL(base).origin, (route) => {
    const url = route.request().url();
    if (!url.startsWith("https://api.weather.gov/")) { if (!/google|vercel|mzstatic|dzcdn|spotify|scdn|supabase|localhost:54400/.test(url)) outside.push(url); return route.abort(); }
    asked.push(url);
    const headers = { "access-control-allow-origin": "*", "content-type": "application/geo+json" };
    if (weather === "down") return route.fulfill({ status: 503, headers, body: "{}" });
    if (weather === "outside") return route.fulfill({ status: 404, headers, body: "{}" });
    if (url.includes("/points/")) return route.fulfill({ headers, body: JSON.stringify(sample.points) });
    return route.fulfill({ headers, body: JSON.stringify(sample.hourly) });
  });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  // The saved forecast is from one evening; the page has to think it is that evening.
  await page.clock.setFixedTime(new Date(Date.parse(periods[0].startTime) + 60_000));
  page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text()) && errors.push(`${page.url()} ${m.text()}`));
  return { context, page };
}
const step = async (name, run) => {
  try { await run(); console.log("ok  ", name); } catch (error) { process.exitCode = 1; console.log("FAIL", name, "\n     ", String(error.message).split("\n").slice(0, 6).join("\n      ")); }
};
const focused = (page) => page.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim() || document.activeElement?.tagName);

for (const [size, viewport, more] of [["phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true }], ["desktop", { width: 1280, height: 900 }, {}]]) {
  const phone = size === "phone";
  /* ---------- Clothing ---------- */
  {
    const { context, page } = await open(viewport, { ...more, geolocation: { latitude: 40.78123, longitude: -73.96543 }, permissions: ["geolocation"] });
    const temp = page.locator("input[type=range][aria-label=Temperature]");
    const outfit = page.locator("#outfit");
    await step(`${size}: the outfit stays in view while the temperature moves`, async () => {
      await page.goto(base + "/tools/attire-guide");
      await temp.scrollIntoViewIfNeeded();
      const before = await outfit.innerText();
      await temp.focus();
      for (let i = 0; i < 30; i += 1) await page.keyboard.press("ArrowLeft");
      assert.notEqual(await outfit.innerText(), before);
      const seen = await page.evaluate(() => [...document.querySelectorAll("#outfit, a[href='#outfit']")].some((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight - 20 && r.bottom > 80; }));
      assert.ok(seen, "neither the outfit nor its strip is on screen");
    });
    await step(`${size}: choices survive a reload and Back`, async () => {
      await page.waitForURL(/[?&]t=20/);
      const text = await outfit.innerText();
      await page.reload();
      await page.waitForFunction((t) => document.querySelector("#outfit").innerText === t, text);
      await page.goto(base + "/shoes");
      await page.goBack();
      await page.waitForFunction((t) => document.querySelector("#outfit")?.innerText === t, text);
    });
    await step(`${size}: how warm you run stays on the device, out of the address`, async () => {
      await page.getByText("I run cold", { exact: false }).first().click();
      await page.waitForTimeout(400);
      assert.doesNotMatch(page.url(), /feel|cold/i);
      assert.match(await page.evaluate(() => localStorage.getItem("rtk-wear") ?? ""), /cold/i);
      await page.reload();
      await page.waitForTimeout(300);
      assert.match(await page.evaluate(() => localStorage.getItem("rtk-wear") ?? ""), /cold/i);
    });
    await step(`${size}: nothing with keyboard focus is hidden under the strip`, async () => {
      await page.goto(base + "/tools/attire-guide?t=12");
      const hidden = [];
      for (let i = 0; i < 40; i += 1) {
        await page.keyboard.press("Tab");
        const at = await page.evaluate(() => {
          const el = document.activeElement, r = el.getBoundingClientRect();
          const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { name: (el.getAttribute("aria-label") || el.textContent || el.id || el.tagName).trim().slice(0, 40), seen: Boolean(over && (el.contains(over) || over.contains(el))) };
        });
        if (!at.seen) hidden.push(at.name);
      }
      assert.deepEqual(hidden, []);
    });
    const panel = page.locator("details", { hasText: "Start time" });
    await step(`${size}: nothing is sent before a tap, then only a rounded spot`, async () => {
      assert.equal(asked.length, 0);
      await panel.locator("summary").click();
      assert.equal(asked.length, 0);
      await page.getByRole("button", { name: "Use my location" }).click();
      await panel.getByRole("button", { name: /°F/ }).first().waitFor();
      assert.match(asked[0], /\/points\/40\.78,-73\.97$/);
    });
    await step(`${size}: a run from the forecast sets the outfit and stays out of the address`, async () => {
      await panel.getByRole("button", { name: /°F/ }).nth(1).click();
      await page.waitForTimeout(400);
      assert.doesNotMatch(page.url(), /40\.|73\.|zip|[?&]t=/);
    });
    await step(`${size}: a ZIP works, and a wrong one says so`, async () => {
      await panel.getByRole("button", { name: "Forget it" }).click();
      assert.doesNotMatch(await page.evaluate(() => localStorage.getItem("rtk-wear") ?? ""), /40\.78/);
      const zip = panel.getByLabel(/ZIP/);
      await zip.fill("00000");
      await zip.press("Enter");
      await panel.getByText("We don't have that ZIP code").waitFor();
      asked = [];
      await zip.fill("60601");
      await zip.press("Enter");
      await panel.getByRole("button", { name: /°F/ }).first().waitFor();
      assert.match(asked[0], /\/points\/41\.\d{1,2},-87\.\d{1,2}$/);
    });
    for (const [state, words] of [["down", "isn't answering right now"], ["outside", "covers the US and its territories"], ["denied", "couldn't get your location"]])
      await step(`${size}: weather service ${state}: the tool still works`, async () => {
        weather = state;
        if (state === "denied") await context.clearPermissions();
        await page.evaluate(() => localStorage.clear());
        await page.goto(base + "/tools/attire-guide?t=33");
        if (!(await panel.getAttribute("open").catch(() => null) === "")) await panel.locator("summary").click();
        await page.getByRole("button", { name: "Use my location" }).click();
        await panel.getByText(words).first().waitFor({ timeout: 5000 });
        assert.match(await temp.inputValue(), /33/);
        weather = "ok";
      });
    await step(`${size}: no sideways scroll on the clothing page`, async () => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    });
    await context.close();
    asked = [];
  }

  /* ---------- Header and search ---------- */
  {
    const { context, page } = await open(viewport, more);
    await page.goto(base + "/shoes");
    if (phone) {
      const menu = page.getByRole("button", { name: /^(Open|Close) menu$/ });
      await step("phone: Escape closes the menu and gives focus back", async () => {
        await menu.click();
        assert.equal(await menu.getAttribute("aria-expanded"), "true");
        assert.ok(await page.locator("#" + await menu.getAttribute("aria-controls")).isVisible());
        await page.keyboard.press("Tab");
        assert.equal(await focused(page), "Shoes", "Tab goes from the button into the menu");
        await page.keyboard.press("Escape");
        assert.equal(await menu.getAttribute("aria-expanded"), "false");
        assert.equal(await focused(page), "Open menu");
      });
      await step("phone: the search button opens the box with the cursor in it", async () => {
        await page.getByRole("button", { name: "Search", exact: true }).click();
        assert.equal(await focused(page), "Search Runner Toolkit");
      });
    }
    const box = page.getByRole("combobox", { name: "Search Runner Toolkit" });
    const list = page.getByRole("listbox", { name: "Suggestions" });
    const marked = () => box.getAttribute("aria-activedescendant").then((id) => id && page.evaluate((x) => document.getElementById(x)?.textContent, id));
    await step(`${size}: arrow keys mark a result, Escape closes, Enter opens it`, async () => {
      await box.click();
      await box.pressSequentially("ghost 17 vs 18");
      await list.waitFor();
      assert.equal(await box.getAttribute("aria-expanded"), "true");
      assert.match(await page.getByRole("status").filter({ hasText: "suggestion" }).first().textContent(), /\d+ suggestions/);
      await box.press("ArrowDown");
      assert.match(await marked(), /Ghost 17 vs Brooks Ghost 18/);
      assert.equal(await list.locator("[aria-selected=true]").count(), 1);
      await box.press("ArrowUp");
      assert.equal(await box.getAttribute("aria-activedescendant"), null);
      await box.press("ArrowUp");
      assert.match(await marked(), /See all results/);
      await box.press("Escape");
      assert.equal(await list.isVisible(), false);
      assert.equal(await box.inputValue(), "ghost 17 vs 18");
      await box.press("ArrowDown");
      await box.press("ArrowDown");
      await box.press("Enter");
      await page.waitForURL(/\/shoes\/compare\/brooks-ghost-17-vs-brooks-ghost-18$/);
      assert.equal(await list.isVisible(), false);
    });
    const show = async () => { if (phone && !(await box.isVisible())) await page.getByRole("button", { name: "Search", exact: true }).click(); };
    await step(`${size}: tabbing away closes the list`, async () => {
      await show();
      await box.fill("clifton");
      await list.waitFor();
      await page.keyboard.press("Tab");
      await page.waitForTimeout(150);
      assert.equal(await list.isVisible(), false);
    });
    await step(`${size}: a click opens a result, a song stays on our site`, async () => {
      await show();
      await box.fill("mr brightside");
      await list.getByRole("option", { name: /Brightside/ }).first().click();
      await page.waitForURL(/\/music\/artist\/the-killers|\/tools\/music\?q=/);
    });
    await step(`${size}: "40 degrees" sets the clothing tool, also from its own page`, async () => {
      await page.goto(base + "/tools/attire-guide?t=70");
      await show();
      await box.fill("40 degrees");
      await list.getByRole("option", { name: /40°F/ }).first().click();
      await page.waitForFunction(() => document.querySelector("input[type=range][aria-label=Temperature]")?.value === "40");
    });
    await step(`${size}: Enter opens the results page, which is never empty`, async () => {
      await show();
      await box.fill("xyzzy");
      await list.waitFor();
      await box.press("Enter");
      await page.waitForURL(/\/search\?q=xyzzy/);
      await page.getByRole("heading", { level: 1, name: /xyzzy/ }).waitFor();
      assert.ok(await page.locator("a.bib").count() >= 4);
      await page.getByText("Nothing matches").first().waitFor();
    });
    for (const q of ["trail shoes", "taylor swift", "a", ""])
      await step(`${size}: /search?q=${q}`, async () => {
        const response = await page.goto(`${base}/search?q=${encodeURIComponent(q)}`);
        assert.equal(response.status(), 200);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      });
    await context.close();
  }
}
await browser.close();
await step("no errors in the console", async () => assert.deepEqual(errors, []));
await step("no request to anywhere unexpected", async () => assert.deepEqual([...new Set(outside)], []));
