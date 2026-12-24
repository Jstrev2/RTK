/*
 * The race predictor, zone 2, treadmill, pace and fuel calculators in Chrome:
 * times that read two ways, links without a time, reloads, and what a screen
 * reader is told. Phone and desktop.
 *   node scripts/dev/check-calculators-ui.mjs [http://localhost:3100]
 * Makes no request outside the site.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3100";
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];

for (const [device, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 900 }]]) {
  const context = await browser.newContext({ viewport, serviceWorkers: "block" });
  await context.route((url) => !url.href.startsWith(base), (route) => route.abort());
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${page.url()} ${error.message}`));
  const open = async (path) => {
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(400);
  };
  const text = (selector = "main") => page.locator(selector).first().innerText();
  const params = () => Object.fromEntries(new URL(page.url()).searchParams);
  const step = async (name, run) => {
    try {
      await run();
      console.log("ok  ", `${device}: ${name}`);
    } catch (error) {
      process.exitCode = 1;
      console.log("FAIL", `${device}: ${name}\n     `, String(error.message).split("\n").slice(0, 6).join("\n      "));
    }
  };
  const fresh = async () => {
    await open("/privacy");
    await page.evaluate(() => localStorage.clear());
  };

  await step("a time that reads two ways is asked about", async () => {
    for (const path of ["/tools/race-time-predictor", "/tools/zone-2-calculator"]) {
      await fresh();
      await open(path);
      await page.selectOption("#race", "marathon");
      await page.fill("#time", "4.5");
      assert.match(await text("#time-help"), /Did you mean 4:30:00 or 4:50:00\?/);
      await page.getByRole("button", { name: "4:30:00", exact: true }).click();
      assert.equal(await page.inputValue("#time"), "4:30:00");
      assert.match(await text(), /From an? 4:30:00 marathon/i);
      for (const [typed, want] of [["1.45.30", "1:45:30"], ["1h45", "1:45:00"]]) {
        await page.selectOption("#race", "half-marathon");
        await page.fill("#time", typed);
        assert.match(await text(), new RegExp(`From an? ${want}`, "i"), typed);
      }
    }
  });

  await step("a reload keeps the race, also when it came from a link", async () => {
    for (const path of ["/tools/race-time-predictor", "/tools/zone-2-calculator"]) {
      await fresh();
      await open(`${path}?race=5k&sec=1500`);
      await page.selectOption("#race", "10k");
      await page.fill("#time", "48:00");
      await page.waitForTimeout(900);
      assert.equal(params().race, "10k");
      assert.equal(params().sec, "2880");
      await page.reload({ waitUntil: "load" });
      await page.waitForTimeout(400);
      assert.equal(await page.inputValue("#race"), "10k");
      assert.equal(await page.inputValue("#time"), "48:00");
    }
  });

  await step("a link that names a race without a good time still opens it", async () => {
    await fresh();
    await open("/tools/race-time-predictor?race=marathon");
    assert.equal(await page.inputValue("#race"), "marathon");
    assert.match(await page.inputValue("#time"), /^4:\d\d:\d\d$/);
    for (const query of ["race=marathon", "race=marathon&sec=0", "race=marathon&sec=300", "race=marathon&t=3:30"]) {
      await open(`/tools/pace-calculator?${query}`);
      assert.equal(await page.inputValue("#race"), "marathon", query);
      assert.match(await page.inputValue("#time"), /^[34]:\d\d:\d\d$/, query);
    }
    await open("/tools/pace-calculator?race=marathon&sec=12600");
    assert.equal(await page.inputValue("#time"), "3:30:00");
    await open("/tools/pace-calculator");
    assert.equal(await page.inputValue("#time"), "1:55:00");
    await open("/tools/fueling?race=15k&t=75");
    assert.match(await text(), /1:15/);
    assert.equal(await page.getByLabel("Distance", { exact: true }).inputValue(), "15");
    await open("/tools/fueling?race=10-mile&t=90");
    assert.match(await text(), /1:30/);
    assert.equal(await page.getByLabel("Distance", { exact: true }).inputValue(), "10");
  });

  await step("a custom fuel distance keeps the runner's pace", async () => {
    await open("/tools/fueling");
    await page.getByRole("button", { name: "Custom", exact: true }).click();
    const finish = () => page.getByLabel("Finish time").getAttribute("aria-valuetext");
    assert.equal(await finish(), "3:20");
    const distance = page.getByLabel("Distance", { exact: true });
    for (const [miles, want] of [["50", "8:20"], ["", "8:20"], ["100", "16:40"], ["10", "1:40"], ["20", "3:20"]]) {
      await distance.fill(miles);
      if (miles) assert.equal(await finish(), want, `${miles} miles`);
    }
    assert.equal(await page.getByRole("button", { name: "Custom", exact: true }).getAttribute("aria-pressed"), "true");
  });

  await step("screen readers hear new answers, and nothing on opening", async () => {
    const heard = async () => (await page.locator("main [role=status]").allInnerTexts()).join(" ").trim();
    await open("/tools/race-time-predictor");
    await page.waitForTimeout(900);
    assert.equal(await heard(), "");
    await page.fill("#time", "1:50:00");
    await page.waitForTimeout(900);
    assert.match(await heard(), /Marathon \d:\d\d:\d\d/);
    await open("/pace-chart/treadmill");
    await page.getByLabel("Incline (%)").fill("20");
    await page.waitForTimeout(900);
    assert.match(await heard(), /Enter an incline from 0 to 15%/);
    await open("/tools/fueling");
    await page.getByRole("button", { name: "Trained", exact: true }).click();
    await page.waitForTimeout(900);
    assert.match(await heard(), /^4:00: pack \d+ .+ first at 0:\d\d/);
  });

  await step("treadmill: units, weight and gait hold", async () => {
    await fresh();
    await open("/pace-chart/treadmill");
    const unit = page.getByLabel("Weight unit"), weight = page.locator("#treadmill-weight");
    await unit.selectOption("kg");
    assert.equal(await weight.inputValue(), "70");
    await unit.selectOption("lb");
    assert.equal(await weight.inputValue(), "155");
    await weight.fill("60");
    await unit.selectOption("kg");
    assert.equal(await weight.inputValue(), "28");
    assert.doesNotMatch(await text(), /Enter a weight/);
    const speed = page.getByLabel(/^Speed/), pace = page.getByLabel(/^Pace per/), gait = page.getByLabel("You are");
    await speed.fill("4.5");
    await gait.selectOption("walk");
    await speed.fill("9");
    assert.equal(await gait.inputValue(), "run");
    for (const typed of ["13:37", "17:43", "8:45"]) {
      await pace.fill(typed);
      await page.waitForTimeout(800);
      await page.reload({ waitUntil: "load" });
      await page.waitForTimeout(400);
      assert.equal(await pace.inputValue(), typed);
    }
    assert.ok(!/lb|kg|weight/.test(page.url()), "weight stays out of the address");
  });

  await step("zone 2 says which number to fix", async () => {
    await fresh();
    await open("/tools/zone-2-calculator");
    await page.fill("#max", "300");
    assert.match(await text(), /Check your max/);
    await page.fill("#max", "");
    await page.fill("#age", "96");
    assert.match(await text("#age-help"), /Enter an age from 13 to 95/);
    assert.equal(await page.getAttribute("#age", "aria-invalid"), "true");
    await page.fill("#max", "180");
    assert.equal(await page.getAttribute("#age", "aria-invalid"), null);
    assert.ok(!/age|max|96|180/.test(new URL(page.url()).search), "heart rate and age stay out of the address");
  });
  await context.close();
}
await browser.close();
assert.deepEqual(errors, []);
console.log(process.exitCode ? "Some calculator checks failed." : "Calculators hold up on phone and desktop.");
