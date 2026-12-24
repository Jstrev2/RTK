// Saved shoes and the race date in Chrome, without an account.
//   node scripts/dev/check-saved-shoes-ui.mjs http://localhost:3200
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3200";
if (!/^http:\/\/localhost:/.test(base)) throw new Error("Local builds only.");
const browser = await chromium.launch({ channel: "chrome" });
const ok = (text) => console.log(`ok   ${text}`);

for (const [name, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 900 }]]) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, timezoneId: "America/Los_Angeles" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const open = (path) => page.goto(base + path, { waitUntil: "load" });

  await open("/shoes?saved=1");
  await page.getByText("No saved shoes yet.").waitFor();
  assert.ok(await page.getByRole("button", { name: "Show all" }).isVisible());
  for (const id of ["brooks-ghost-18", "nike-pegasus-42", "hoka-clifton-11"]) {
    await open(`/shoes/${id}`);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Saved ✓" }).waitFor();
  }
  await page.getByRole("link", { name: "Your saved shoes (3)" }).click();
  await page.waitForURL("**/shoes?saved=1");
  await page.getByText("3 shoes match").waitFor();
  assert.equal(await page.locator(".shoe-grid .bib").count(), 3);
  ok(`${name}: three shoes saved and listed`);

  await page.getByRole("link", { name: "Compare the first two" }).click();
  await page.waitForURL("**/shoes/compare/*-vs-*");
  assert.equal((await page.request.get(page.url())).status(), 200);
  await page.goBack({ waitUntil: "load" });
  await page.getByText("3 shoes match").waitFor();
  await page.reload({ waitUntil: "load" });
  await page.getByText("3 shoes match").waitFor();
  ok(`${name}: compare, Back and reload keep the list`);

  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Your saved shoes (3)" }).waitFor();
  await open("/shoes/brooks-ghost-18");
  await page.getByRole("button", { name: "Saved ✓" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).waitFor();
  await open("/account");
  await page.getByText("Shoes saved in this browser").waitFor();
  assert.equal(await page.getByRole("button", { name: /^Remove / }).count(), 2);
  ok(`${name}: removing works, and the account page lists the rest`);

  // Bad saved data never breaks a page.
  for (const bad of ["{", "null", "[1,null,{}]", '[{"id":"../x","name":"x"}]', '"text"']) {
    await page.evaluate((value) => localStorage.setItem("rtk-saved-shoes-v1", value), bad);
    await open("/shoes?saved=1");
    await page.getByText("No saved shoes yet.").waitFor();
  }
  ok(`${name}: broken saved data reads as none`);

  await open("/tools/pace-calculator?race=marathon&sec=14400&unit=mi#plan");
  const day = new Date(Date.now() + 60 * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  await page.getByLabel("Race date").fill(day);
  await page.getByText("60 days to go").waitFor();
  await page.waitForURL(`**date=${day}**`);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Add race day and a reminder" }).click()]);
  assert.equal(file.suggestedFilename(), "race-day.ics");
  const text = fs.readFileSync(await file.path(), "utf8");
  assert.ok(text.includes(`DTSTART;VALUE=DATE:${day.replaceAll("-", "")}`) && text.includes("SUMMARY:Marathon: goal 4:00:00"));
  await page.getByRole("button", { name: "Save on this device" }).click();
  await page.getByText("Saved plans (1)").waitFor();
  await page.reload({ waitUntil: "load" });
  await page.getByText("60 days to go").waitFor();
  assert.equal(await page.getByLabel("Race date").inputValue(), day);
  // A date added to a saved plan replaces the copy without one.
  await page.getByLabel("Race date").fill("");
  await page.getByRole("button", { name: "Save on this device" }).click();
  await page.getByText("Saved plans (2)").waitFor();
  await page.getByLabel("Race date").fill("2020-01-01");
  await page.getByText("Pick a date in the next three years.").waitFor();
  assert.equal(await page.getByRole("button", { name: /to your calendar/ }).count(), 0);
  ok(`${name}: race date, calendar file and saved plan`);

  assert.deepEqual(errors, []);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 0, `page scrolls sideways by ${wide}px`);
  await context.close();
}
await browser.close();
console.log("Saved shoes and race dates work without an account.");
