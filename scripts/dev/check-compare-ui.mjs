// Drives the shoe comparison picker with mouse, touch and keyboard on a local build.
//   node scripts/dev/check-compare-ui.mjs [http://localhost:3200] [folder for screenshots]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3200";
const shots = process.argv[3];
assert.match(base, /^http:\/\/localhost:/, "local builds only");
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
for (const [name, options] of Object.entries({
  desktop: { viewport: { width: 1280, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
})) {
  const context = await browser.newContext(options);
  // Nothing leaves the machine, analytics included.
  await context.route((url) => url.hostname !== "localhost" && !url.pathname.includes("/site-images/"), (route) => route.abort());
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  const shot = (step) => shots && page.screenshot({ path: `${shots}/compare-${name}-${step}.png` });
  await page.goto(`${base}/shoes/compare`, { waitUntil: "load" });
  const [first, second] = [page.getByRole("combobox", { name: "First shoe" }), page.getByRole("combobox", { name: "Second shoe" })];
  await first.waitFor();
  await shot("1-start");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: page scrolls sideways`);

  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByText("Pick a shoe from each list first.").waitFor();

  await first.fill("ghost18");
  await shot("2-list");
  const options1 = page.getByRole("option");
  assert.equal((await options1.first().innerText()).trim(), "Brooks Ghost 18");
  if (name === "mobile") await options1.first().tap();
  else await options1.first().click();
  assert.equal(await first.inputValue(), "Brooks Ghost 18");

  // The shoe already picked is not offered again.
  await second.fill("ghost 18");
  assert.ok(!(await page.getByRole("option").allInnerTexts()).some((text) => text.trim() === "Brooks Ghost 18"));
  await second.fill("zzz");
  await page.getByText("No road shoe by that name in our list.").waitFor();
  await second.press("Enter");
  assert.ok(page.url().endsWith("/shoes/compare"), "Enter on no match must not leave the page");
  await second.fill("altra torin");
  const names = await page.getByRole("option").allInnerTexts();
  await second.press("ArrowDown");
  await second.press("ArrowUp");
  await second.press("Enter");
  assert.equal(await second.inputValue(), names[0].split("\n")[0].trim());
  await shot("3-picked");
  await second.press("Enter");
  await page.waitForURL(/\/shoes\/compare\/altra-torin-\d+-vs-brooks-ghost-18$/);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await shot("4-result");

  await page.getByRole("link", { name: "Pick any shoe →" }).first().click();
  await page.waitForURL(/\/shoes\/compare\?a=/);
  await page.waitForFunction(() => document.activeElement?.matches("input[role=combobox]"));
  assert.ok((await page.getByRole("combobox", { name: "First shoe" }).inputValue()).length > 3, "the shoe you came from is filled in");
  await shot("5-return");
  await context.close();
}
await browser.close();
assert.deepEqual(errors, []);
console.log("Comparison picker: mouse, touch and keyboard all work.");
