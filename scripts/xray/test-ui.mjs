// The Shoe X-Ray in a real browser, against a local site.
//   node scripts/xray/test-ui.mjs <origin> [--browser chrome|webkit] [--only name,name] [--ids id,id] [--control id,id]
// --control: shoes whose pages must have no X-ray. To test a page whose heights, plate or photo changed after its
// review, run the site on data with that change and name the shoe here, with --only "control page is as it was".
// WEBKIT=<path to Playwright.exe> uses a WebKit other than the one this Playwright expects.
// Every check runs in its own fresh browser profile, a few at a time. Nothing is sent anywhere: analytics is a stub.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium, webkit } from "playwright-core";
import sharp from "sharp";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const args = process.argv.slice(2);
const take = (name, fallback = "") => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1]; };
const kind = take("--browser", "chrome"), only = take("--only").split(",").filter(Boolean), some = take("--ids").split(",").filter(Boolean), controls = take("--control", "brooks-ghost-17").split(",");
const [origin] = args;
if (!origin || !["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) throw new Error("Give the address of a local site. This never runs against the live one.");
const shoes = JSON.parse(fs.readFileSync(path.join(root, "data/shoe-xray.json"), "utf8")).shoes;
const rows = new Map(JSON.parse(fs.readFileSync(path.join(root, "data/shoe-models-authored.json"), "utf8")).map((row) => [row.item_key, row]));
const { shoeSpecs } = await loadLib("lib/shoe-facts.ts");
const CUE = (await loadLib("components/shoe-xray/words.ts")).CUE.join(" ");
const ids = some.length ? some : Object.keys(shoes);
const browser = kind === "webkit" ? await webkit.launch({ executablePath: process.env.WEBKIT || undefined }) : await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--enable-gpu"] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SMALL = { ...PHONE, viewport: { width: 320, height: 640 } };
const DESKTOP = { viewport: { width: 1366, height: 820 } };
const GHOST = "brooks-ghost-18";
/** Six layers, one of them a plate, and half millimeters. */
const plated = "saucony-endorphin-pro-5";
/** The 3D code is the only script that says this. */
const isViewer = (text) => text.includes("WebGLRenderer");

async function open(options, id = GHOST, before) {
  const context = await browser.newContext({ reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && !/_vercel|favicon|ERR_FAILED|Failed to load resource/.test(message.text()) && errors.push(message.text().slice(0, 300)));
  await context.addInitScript(() => {
    window.sent = [];
    window.gtag = (...call) => window.sent.push(call);
    window.frames3d = 0;
  });
  await before?.(page, context);
  const response = await page.goto(`${origin}/shoes/${id}`, { waitUntil: "load" });
  assert.equal(response.status(), 200, `${id} answers`);
  return { context, page, errors };
}
const trigger = (page) => page.locator(".xray-on-photo button");
const ready = (page) => page.locator('.xray[data-state="ready"]').waitFor({ timeout: 20000 });
const start = async (page) => { await trigger(page).click(); await ready(page); };
const mode = (page, name) => page.getByRole("button", { name, exact: true }).click();
const close = (page) => page.getByRole("button", { name: "Close X-ray" }).click();
const gone = (page) => page.locator("dialog.xray").waitFor({ state: "detached", timeout: 5000 });
const events = (page) => page.evaluate(() => window.sent.filter((call) => call[0] === "event" && String(call[1]).startsWith("xray")).map((call) => [call[1], call[2]]));
/** Exactly these events. React sends one just after it changes the screen, so give it a moment. */
async function sent(page, want, what) {
  for (let tries = 0; tries < 20 && (await events(page)).length < want.length; tries++) await page.waitForTimeout(50);
  assert.deepEqual(await events(page), want, what);
}
/** What the 3D canvas shows right now, without the labels over it: those would hide that the canvas is blank. */
const HIDE = ".xray-tags { visibility: hidden !important; } .xray-tags * { visibility: hidden !important; }";
const picture = async (page) => (await page.locator(".xray-stage").screenshot({ style: HIDE })).toString("base64");
/** How many of the picture's pixels are within `near` of a color. */
async function count(shot, [r, g, b], near = 40) {
  const raw = await sharp(Buffer.from(shot, "base64")).removeAlpha().raw().toBuffer();
  let n = 0;
  for (let i = 0; i < raw.length; i += 3) if (Math.abs(raw[i] - r) < near && Math.abs(raw[i + 1] - g) < near && Math.abs(raw[i + 2] - b) < near) n++;
  return n;
}
const VOLT = [212, 255, 42], FLARE = [255, 77, 26], PLATE = [181, 107, 255];
/** The same picture, give or take the last bit of rounding. */
async function alike(a, b, what) {
  const [x, y] = await Promise.all([a, b].map((shot) => sharp(Buffer.from(shot, "base64")).removeAlpha().raw().toBuffer()));
  let off = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 3) off++;
  assert.ok(x.length === y.length && off < 30, `${what}: ${off} values differ`);
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const tests = {
  /** Every shoe, all three modes: the page, the drawing and the viewer say the same thing. */
  ...Object.fromEntries(ids.map((id) => [`shoe:${id}`, async () => {
    const { page, errors, context } = await open(PHONE, id);
    const row = rows.get(id);
    const want = { heel: row.stack, forefoot: shoeSpecs(id).forefoot, drop: row.drop };
    const { profile, plate } = shoes[id];
    assert.equal(await trigger(page).innerText(), "View in 3D");
    assert.equal(await page.locator(".shoe-detail-top + #xray").count(), 1, "the 3D section follows the shoe overview");
    assert.equal(await page.locator("#xray .xray-brand").innerText().then((s) => s.toLowerCase()), "shoe x-ray");
    assert.equal(await page.locator("#shop .fit-widths").count(), 0, "widths belong with fit information");
    if (profile) {
      assert.equal(await page.locator("#xray .xray-measure, #xray .xray-pill, #xray .xray-labels, #xray .xray-ticks").count(), 0);
      assert.ok((await page.locator("#xray figcaption").textContent()).includes(profile));
    } else {
      const said = await page.evaluate(() => {
        const strip = Object.fromEntries([...document.querySelectorAll(".spec-strip .split")].map((cell) => [cell.querySelector("small").textContent, Number(cell.querySelector("b").textContent)]));
        const svg = document.querySelector("#xray .xray-art svg");
        const lines = svg.querySelector(".xray-measure .xray-volt").getAttribute("d").match(/M[\d.]+ ([\d.]+)V([\d.]+)/g).map((part) => { const [, a, b] = part.match(/M[\d.]+ ([\d.]+)V([\d.]+)/); return a - b; });
        const drop = svg.querySelector("[data-drop]")?.getAttribute("d").match(/M[\d.]+ ([\d.]+)V([\d.]+)/);
        return {
          strip, lines, dropLine: drop ? drop[1] - drop[2] : 0, name: svg.getAttribute("aria-label"),
          labels: [...document.querySelectorAll(".xray-labels b, .xray-pill b")].map((b) => Number(b.textContent)),
          text: document.querySelector("#xray figcaption").textContent
        };
      });
      assert.deepEqual([said.strip["Heel stack"], said.strip["Forefoot stack"], said.strip.Drop], [want.heel, want.forefoot, want.drop], "spec strip");
      assert.deepEqual([...said.labels].sort(), [want.drop, want.heel, want.forefoot].sort(), "drawing labels");
      for (const [i, height] of [want.heel, want.forefoot].entries()) assert.ok(Math.abs(said.lines[i] - height) < 0.01, `drawing line ${said.lines[i]} for ${height} mm`);
      assert.ok(Math.abs(said.dropLine - want.drop) < 0.01, "drop line");
      assert.match(said.text, new RegExp(`Heel ${want.heel} mm, forefoot ${want.forefoot} mm, ${want.drop} mm drop`));
      assert.ok(said.name.includes(`${want.heel} mm`));
    }
    assert.equal(await overflow(page), 0, "no sideways scroll");
    await start(page);
    const looks = [await picture(page)];
    await mode(page, "Explode");
    await page.waitForTimeout(150);
    const layers = await page.locator(".xray-tag.is-layer").allTextContents();
    if (plate.kind === "integrated") {
      assert.ok((await page.locator(".xray-line").textContent()).includes(plate.component));
    }
    assert.equal(layers.includes(plate.page), plate.kind === "full", `layers: ${layers}`);
    for (const part of ["Outsole", "Insole", "Upper"]) assert.ok(layers.includes(part), part);
    assert.equal(new Set(layers).size, layers.length, "layer names differ");
    looks.push(await picture(page));
    if (profile) {
      assert.equal(await page.getByRole("button", { name: "Cut open" }).count(), 0);
      assert.match(await page.locator(".xray-truth summary").textContent(), /Unscaled 3D profile/);
      assert.notEqual(looks[0], looks[1]);
    } else {
      await mode(page, "Cut open");
      await page.waitForTimeout(150);
      const tags = await page.locator(".xray-tag b").allTextContents();
      assert.deepEqual(tags.map(Number), [want.heel, want.forefoot, want.drop], "viewer labels");
      for (const tag of await page.locator(".xray-tag").all()) {
        const box = await tag.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= 390, `a label leaves the screen: ${JSON.stringify(box)}`);
      }
      looks.push(await picture(page));
      assert.equal(new Set(looks).size, 3, "each mode shows something else");
      assert.ok((await count(looks[2], VOLT)) > 150, "the heights are marked on the cut");
      if (want.drop > 0) assert.ok((await count(looks[2], FLARE)) > 40, "so is the drop");
      // The cut goes through the plate, so its edge must show, and no other shoe may have one.
      const edge = await count(looks[2], PLATE, 46);
      assert.ok(plate.kind !== "full" ? edge < 40 : edge > 250, `plate ${plate.page}: ${edge} pixels of it in the cut`);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }])),

  async "control page is as it was"() {
    for (const control of controls) {
      const asked = [];
      const { page, errors, context } = await open(PHONE, control, (page) => page.on("request", (request) => asked.push(request.url())));
      await page.waitForTimeout(500);
      assert.equal(await page.locator("#xray, [href='#xray'], .xray-open, dialog").count(), 0, `${control}: no drawing, no button`);
      assert.ok(!(await page.content()).includes(CUE), `${control}: nothing about a drawing`);
      // Still a whole page: the name, the numbers and the shops.
      assert.ok((await page.locator("h1").innerText()).length > 5, `${control}: name`);
      assert.ok((await page.locator(".spec-strip .split").count()) >= 3, `${control}: numbers`);
      assert.ok((await page.locator("a[href*='runningwarehouse'], a[href*='amazon'], a[rel*='sponsored'], a[rel*='nofollow']").count()) > 0, `${control}: shops`);
      assert.equal(await overflow(page), 0, `${control}: no sideways scroll`);
      // The link other pages use must do no harm here.
      await page.evaluate(() => (location.hash = "#xray"));
      await page.waitForTimeout(200);
      assert.deepEqual(asked.filter((url) => url.includes("/api/xray")), [], `${control}: no colors asked for`);
      await sent(page, []);
      assert.deepEqual(errors, [], control);
      await context.close();
    }
  },

  async "nothing 3D loads before the tap"() {
    const scripts = [], colors = [];
    const { page, context } = await open(PHONE, GHOST, (page) => page.on("request", (r) => r.url().includes("/api/xray/") && colors.push(r.url())).on("response", async (r) => /javascript/.test(r.headers()["content-type"] ?? "") && scripts.push({ url: r.url(), text: await r.text().catch(() => "") })));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await trigger(page).hover().catch(() => {});
    await page.waitForTimeout(1200);
    assert.equal(scripts.filter(({ text }) => isViewer(text)).length, 0, "no 3D code yet");
    assert.deepEqual(colors, [], "no colors yet");
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("link[rel=preload],link[rel=prefetch],link[rel=modulepreload]")].filter((link) => /xray|three/.test(link.href)).length), 0);
    const before = scripts.length;
    await start(page);
    await page.waitForTimeout(300);
    assert.ok(scripts.length > before && scripts.some(({ text }) => isViewer(text)), "the tap loads it");
    assert.deepEqual(colors, [`${origin}/api/xray/${GHOST}`], "this shoe's colors, once");
    await context.close();
  },

  async "closing puts you back where you were"() {
    const { page, errors, context } = await open(PHONE);
    // From the second button, halfway down the page.
    const button = page.locator("#xray button.xray-open");
    await button.scrollIntoViewIfNeeded();
    const spot = () => page.evaluate(() => [Math.round(window.scrollY), window.location.href]);
    const before = await spot();
    for (const how of ["button", "Escape", "Back"]) {
      await button.click();
      await ready(page);
      assert.equal(await page.evaluate(() => document.querySelector("dialog.xray").contains(document.activeElement)), true, "focus is in the viewer");
      if (how === "button") await close(page);
      else if (how === "Escape") await page.keyboard.press("Escape");
      else await page.goBack();
      await gone(page);
      // The site's buttons lift a pixel under the pointer. Playwright scrolls the page itself if it clicks before that ends.
      await page.waitForTimeout(600);
      assert.deepEqual(await spot(), before, `${how}: same place, same address`);
      assert.equal(await button.evaluate((node) => node === document.activeElement), true, `${how}: focus is back on the button`);
      assert.equal(await page.evaluate(() => document.documentElement.style.overflow), "", `${how}: the page scrolls again`);
    }
    // The page's own buttons still work, and Back leaves the page in one step.
    await page.locator("a[href='#shop']").first().click();
    assert.match(page.url(), /#shop$/);
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "closing stays put when the address points at a part of the page"() {
    for (const part of ["shop", "xray"]) {
      const { page, context } = await open(PHONE);
      await page.evaluate((part) => (window.location.hash = part), part);
      await page.waitForTimeout(700);
      const button = page.locator("#xray button.xray-open");
      await button.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy({ top: -90, behavior: "instant" }));
      const spot = () => page.evaluate(() => [Math.round(window.scrollY), window.location.hash]);
      for (const how of ["button", "Escape", "Back"]) {
        await page.waitForTimeout(300);
        const before = await spot();
        // Pressed from the keyboard, so that Playwright doesn't scroll the page to the button.
        await button.evaluate((node) => node.focus({ preventScroll: true }));
        await page.keyboard.press("Enter");
        await ready(page);
        if (how === "button") await close(page);
        else if (how === "Escape") await page.keyboard.press("Escape");
        else await page.goBack();
        await gone(page);
        await page.waitForTimeout(600);
        assert.deepEqual(await spot(), before, `#${part}, ${how}: same place`);
        assert.equal(await button.evaluate((node) => node === document.activeElement), true, `#${part}, ${how}: focus is back on the button`);
      }
      await context.close();
    }
  },

  async "a browser without full-screen dialogs"() {
    const { page, errors, context } = await open(PHONE, GHOST, (page, context) => context.addInitScript(() => delete HTMLDialogElement.prototype.showModal));
    await page.waitForTimeout(500);
    assert.equal(await page.locator("button.xray-open").count(), 0, "no button that can't work");
    await page.locator(".xray-on-photo a").click();
    assert.match(page.url(), /#xray$/);
    assert.equal(await page.evaluate(() => document.documentElement.style.overflow), "");
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "Back leaves the shoe page in one step after closing"() {
    const { page, context } = await open(PHONE, GHOST, async (page) => { await page.goto(`${origin}/shoes/${controls[0]}`, { waitUntil: "load" }); });
    await start(page);
    await close(page);
    await gone(page);
    await page.waitForTimeout(200);
    await page.goBack();
    await page.waitForURL(`**/shoes/${controls[0]}`, { timeout: 5000 });
    await page.goForward();
    await page.waitForURL(`**/shoes/${GHOST}`, { timeout: 5000 });
    await page.waitForTimeout(400);
    assert.equal(await page.locator("dialog.xray").count(), 0);
    await start(page);
    await context.close();
  },

  async "opening and closing again and again"() {
    const warnings = [];
    const { page, errors, context } = await open(DESKTOP, GHOST, (page) => page.on("console", (m) => /too many active|context lost/i.test(m.text()) && warnings.push(m.text())));
    for (let i = 0; i < 20; i++) {
      await start(page);
      await page.keyboard.press("Escape");
      await gone(page);
    }
    assert.equal(await page.locator("canvas").count(), 0);
    assert.deepEqual(warnings.filter((text) => /too many/i.test(text)), []);
    assert.deepEqual(errors, []);
    // Closed before it has loaded: nothing turns up later.
    await trigger(page).click();
    await page.keyboard.press("Escape");
    await gone(page);
    await page.waitForTimeout(500);
    assert.equal(await page.locator("canvas, dialog.xray").count(), 0);
    await context.close();
  },

  async "keyboard only"() {
    const { page, errors, context } = await open(DESKTOP);
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    await ready(page);
    const seen = new Set();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      const at = await page.evaluate(() => { const node = document.activeElement; const style = getComputedStyle(node); return { inside: document.querySelector("dialog.xray").contains(node) || node === document.body, name: node.getAttribute("aria-label") ?? node.textContent.trim(), ring: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2, body: node === document.body }; });
      assert.ok(at.inside, `focus left the viewer: ${at.name}`);
      if (!at.body) { assert.ok(at.ring, `no focus ring on ${at.name}`); seen.add(at.name); }
    }
    for (const name of ["Whole", "Explode", "Cut open", "Turn left", "Turn right", "Zoom in", "Zoom out", "Reset", "Close X-ray", CUE]) assert.ok(seen.has(name), `${name} can't be reached: ${[...seen]}`);
    await page.locator(".xray-view").focus();
    const looks = [await picture(page)];
    for (const key of ["ArrowLeft", "ArrowUp", "+", "-", "ArrowRight"]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(120);
      looks.push(await picture(page));
    }
    for (let i = 1; i < looks.length; i++) assert.notEqual(looks[i], looks[i - 1], `key ${i} moved nothing`);
    await page.keyboard.press("0");
    await page.waitForTimeout(150);
    await alike(await picture(page), looks[0], "0 puts the view back");
    await mode(page, "Explode");
    await page.getByRole("button", { name: "Insole" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.getByRole("button", { name: "Insole" }).getAttribute("aria-pressed"), "true");
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "buttons, zoom limits and reset"() {
    const { page, errors, context } = await open(PHONE);
    await start(page);
    const home = await picture(page);
    for (const name of ["Turn left", "Turn right", "Zoom in", "Zoom out"]) {
      const before = await picture(page);
      await page.getByRole("button", { name, exact: true }).click();
      await page.waitForTimeout(100);
      assert.notEqual(await picture(page), before, name);
    }
    for (let i = 0; i < 25; i++) await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    for (let i = 0; i < 40; i++) await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await page.waitForTimeout(150);
    await alike(await picture(page), home, "Reset puts the view back");
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "dragging turns the shoe and nothing else"() {
    const { page, errors, context } = await open({ ...DESKTOP, reducedMotion: "no-preference" });
    await start(page);
    await page.waitForTimeout(1500);
    const before = await picture(page);
    await page.mouse.move(600, 350);
    await page.mouse.down();
    await page.mouse.move(420, 330, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(900);
    const turned = await picture(page);
    assert.notEqual(turned, before);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(900);
    assert.notEqual(await picture(page), turned, "the wheel zooms");
    // Pressing a layer brings it out.
    await mode(page, "Explode");
    await page.waitForTimeout(1200);
    const box = await page.locator(".xray-stage").boundingBox();
    await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.3);
    assert.equal(await page.locator('.xray-tag[aria-pressed="true"]').count(), 1, "a press on a layer picks it");
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "it stops drawing when nothing moves"() {
    const { page, context } = await open({ ...PHONE, reducedMotion: "no-preference" }, GHOST, (page, context) => context.addInitScript(() => {
      const ask = window.requestAnimationFrame.bind(window);
      window.asked = 0;
      window.requestAnimationFrame = (run) => { window.asked++; return ask(run); };
    }));
    await start(page);
    for (const name of ["Whole", "Explode", "Cut open"]) {
      if (name !== "Whole") await mode(page, name);
      await page.waitForTimeout(2500);
      const before = await page.evaluate(() => window.asked);
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(() => window.asked) - before, 0, `${name} keeps drawing`);
    }
    await context.close();
  },

  async "no 3D in this browser"() {
    const { page, errors, context } = await open(PHONE, GHOST, (page, context) => context.addInitScript(() => {
      const make = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : make.call(this, type, ...rest); };
    }));
    await trigger(page).click();
    await page.locator('.xray[data-state="webgl"]').waitFor({ timeout: 15000 });
    await flat(page, false);
    await sent(page, [["xray_shown", {}], ["xray_fallback", { reason: "webgl" }]]);
    await close(page);
    await gone(page);
    assert.deepEqual(errors.filter((text) => !/WebGL/.test(text)), []);
    await context.close();
  },

  async "a shoe that breaks the 3D code"() {
    let broken = true;
    const { page, context } = await open(PHONE);
    // Colors that aren't: the 3D part starts and then fails, which is not the browser's fault.
    await page.route("**/api/xray/**", (route) => (broken ? route.fulfill({ json: [{ on: "upper", c: "#ffffff" }] }) : route.continue()));
    await trigger(page).click();
    await page.locator('.xray[data-state="load"]').waitFor({ timeout: 15000 });
    await flat(page, true);
    assert.equal(await page.locator("canvas").count(), 0, "nothing left behind");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Close X-ray");
    broken = false;
    await page.getByRole("button", { name: "Try 3D again" }).click();
    await ready(page);
    assert.equal(await page.evaluate(() => document.querySelector("dialog.xray").contains(document.activeElement)), true, "focus stays in the viewer");
    await sent(page, [["xray_shown", {}], ["xray_fallback", { reason: "load" }], ["xray_open", {}]]);
    await context.close();
  },

  async "the 3D code fails to load, then works"() {
    let broken = true;
    const { page, context } = await open(PHONE);
    await page.route("**/_next/static/chunks/**", (route) => (broken ? route.abort() : route.continue()));
    await trigger(page).click();
    await page.locator('.xray[data-state="load"]').waitFor({ timeout: 15000 });
    await flat(page, true);
    broken = false;
    await page.getByRole("button", { name: "Try 3D again" }).click();
    await ready(page);
    await sent(page, [["xray_shown", {}], ["xray_fallback", { reason: "load" }], ["xray_open", {}]]);
    await context.close();
  },

  async "the colors fail to load, then work"() {
    let broken = true;
    const { page, context, errors } = await open(PHONE);
    await page.route("**/api/xray/**", (route) => (broken ? route.fulfill({ status: 503, body: "busy" }) : route.continue()));
    await trigger(page).click();
    await page.locator('.xray[data-state="load"]').waitFor({ timeout: 15000 });
    await flat(page, true);
    broken = false;
    await page.getByRole("button", { name: "Try 3D again" }).click();
    await ready(page);
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "the 3D view is lost, then comes back"() {
    const { page, context } = await open(PHONE);
    await start(page);
    await mode(page, "Cut open");
    // With a picture still to be drawn when it goes.
    await page.evaluate(() => {
      document.querySelector('[aria-label="Turn left"]').click();
      document.querySelector(".xray-stage canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
    });
    await page.locator('.xray[data-state="lost"]').waitFor({ timeout: 5000 });
    await flat(page, true);
    await page.getByRole("button", { name: "Try 3D again" }).click();
    await ready(page);
    await sent(page, [["xray_shown", {}], ["xray_open", {}], ["xray_mode", { mode: "cut" }], ["xray_fallback", { reason: "lost" }]]);
    await context.close();
  },

  async "without JavaScript"() {
    const { page, context } = await open({ ...PHONE, javaScriptEnabled: false });
    const link = page.locator(".xray-on-photo a");
    assert.equal(await link.getAttribute("href"), "#xray");
    await link.click();
    assert.match(page.url(), /#xray$/);
    assert.ok(await page.locator("#xray .xray-art svg").isVisible());
    assert.match(await page.locator("#xray").innerText(), /36 mm heel[\s\S]*26 mm forefoot/);
    assert.equal(await page.locator("button.xray-open").count(), 0, "no dead button");
    assert.equal(await page.locator("#xray .xray-open").isVisible(), false, "nor one that leads to where you are");
    await page.locator("#xray summary").click();
    assert.ok(await page.locator("#xray details p").isVisible());
    await context.close();
  },

  async "320 pixels wide"() {
    const { page, errors, context } = await open(SMALL);
    assert.equal(await overflow(page), 0, "page");
    const apart = await page.evaluate(() => {
      const [a, b] = [...document.querySelectorAll(".xray-labels span")].map((node) => node.getBoundingClientRect());
      const card = document.querySelector(".xray-card").getBoundingClientRect();
      const pill = document.querySelector(".xray-pill").getBoundingClientRect();
      return { labels: b.left - a.right, edge: card.right - Math.max(b.right, pill.right) };
    });
    assert.ok(apart.labels > 4 && apart.edge > 0, JSON.stringify(apart));
    await start(page);
    for (const name of ["Whole", "Explode", "Cut open"]) {
      if (name !== "Whole") await mode(page, name);
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => { const box = document.querySelector("dialog.xray"); return box.scrollWidth - box.clientWidth; }), 0, name);
      for (const control of await page.locator(".xray-panel button, .xray-close").all()) {
        const box = await control.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y + box.height <= 640 && box.height >= 44, `${name}: ${await control.textContent()} ${JSON.stringify(box)}`);
      }
      const names = await page.locator(".xray-tag").evaluateAll((all) => all.map((node) => node.getBoundingClientRect()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom })));
      names.forEach((a, i) => names.slice(i + 1).forEach((b) => assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${name}: labels overlap`)));
    }
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "short screens"() {
    for (const [width, height] of [[320, 480], [320, 400], [568, 320], [683, 410]]) {
      const { page, errors, context } = await open({ ...PHONE, viewport: { width, height } });
      await start(page);
      for (const name of ["Whole", "Explode", "Cut open"]) {
        if (name !== "Whole") await mode(page, name);
        await page.waitForTimeout(150);
        const boxes = await page.locator(".xray-panel button").evaluateAll((all) => all.map((node) => node.getBoundingClientRect().toJSON()));
        for (const box of boxes) assert.ok(box.width >= 44 && box.height >= 44 && box.left >= 0 && box.right <= width && box.bottom <= height, `${width}x${height} ${name}: ${JSON.stringify(box)}`);
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${width}x${height}: buttons overlap`)));
      }
      assert.match(await page.locator(".xray-line").innerText(), /36 mm heel, 26 mm forefoot, 10 mm drop/, "the numbers are there for a screen reader");
      assert.ok(await page.locator(".xray-truth summary").isVisible());
      assert.deepEqual(errors, []);
      await context.close();
    }
  },

  async "labels leave with their lines and stay apart"() {
    const { page, context } = await open(SMALL);
    await start(page);
    await mode(page, "Cut open");
    const tags = () => page.locator(".xray-tag").evaluateAll((all) => all.filter((node) => getComputedStyle(node).visibility === "visible").map((node) => ({ name: node.textContent, ...node.getBoundingClientRect().toJSON() })));
    for (let i = 0; i < 12; i++) await page.getByRole("button", { name: "Zoom out", exact: true }).click();
    await page.waitForTimeout(150);
    const far = await tags();
    assert.equal(far.length, 3);
    far.forEach((a, i) => far.slice(i + 1).forEach((b) => assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${a.name} is on ${b.name}`)));
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    for (let i = 0; i < 8; i++) await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    await page.waitForTimeout(150);
    assert.ok((await tags()).length < 3, "a label whose line is off the screen is gone");
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Turn left", exact: true }).click();
    await page.waitForTimeout(150);
    assert.deepEqual(await tags(), [], "nothing is measured on the side that isn't cut");
    await context.close();
  },

  async "large text"() {
    for (const size of ["130%", "200%"]) {
      const { page, context } = await open(SMALL);
      await page.addStyleTag({ content: `html { font-size: ${size} !important; }` });
      await page.waitForTimeout(200);
      const [a, b, card] = await page.evaluate(() => [...document.querySelectorAll(".xray-labels span"), document.querySelector(".xray-card")].map((node) => node.getBoundingClientRect().toJSON()));
      assert.ok((a.right <= b.left || a.bottom <= b.top + 1) && a.right <= card.right && b.right <= card.right, `${size}: ${JSON.stringify([a, b])}`);
      // And in the viewer, on a phone of the usual width.
      await page.setViewportSize(PHONE.viewport);
      await start(page);
      await mode(page, "Cut open");
      await page.waitForTimeout(200);
      const names = await page.evaluate(() => [...document.querySelectorAll(".xray-tag > span, .xray-modes button, .xray-moves button")].map((node) => {
        const text = document.createRange();
        text.selectNodeContents(node);
        const [box, words] = [node.getBoundingClientRect(), text.getBoundingClientRect()];
        return { name: node.textContent, left: Math.min(box.left, words.left), right: Math.max(box.right, words.right), top: box.top, bottom: box.bottom };
      }));
      names.forEach((a, i) => {
        assert.ok(a.left >= 0 && a.right <= 390, `${size}: ${JSON.stringify(a)} leaves the screen`);
        names.slice(i + 1).forEach((b) => assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${size}: ${a.name} is on ${b.name}`));
      });
      await context.close();
    }
  },

  async "turning the phone"() {
    const { page, errors, context } = await open(PHONE);
    await start(page);
    await mode(page, "Cut open");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(400);
    const stage = await page.locator(".xray-stage").boundingBox();
    assert.ok(stage.height > 200, `the shoe keeps ${stage.height} px`);
    assert.ok(await page.getByRole("button", { name: "Explode", exact: true }).isVisible());
    assert.ok(await page.getByRole("button", { name: "Close X-ray" }).isVisible());
    const canvas = await page.locator(".xray-stage canvas").evaluate((node) => node.width / node.height);
    assert.ok(Math.abs(canvas - stage.width / stage.height) < 0.02, "the picture is not stretched");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await close(page);
    await gone(page);
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "turning the phone after touching the shoe"() {
    // The same steps on a phone that was upright all along give the same picture.
    const steps = [["Cut open", ["Turn left"]], ["Explode", ["Zoom in", "Turn right"]], ["Cut open", Array(12).fill("Zoom out")]];
    for (const [name, moves] of steps) {
      const shots = [];
      for (const turned of [false, true]) {
        const { page, errors, context } = await open(PHONE);
        if (turned) await page.setViewportSize({ width: 844, height: 390 });
        await start(page);
        await mode(page, name);
        for (const move of moves) await page.getByRole("button", { name: move, exact: true }).click();
        if (turned) await page.setViewportSize(PHONE.viewport);
        await page.waitForTimeout(400);
        shots.push(await picture(page));
        assert.deepEqual(errors, []);
        await context.close();
      }
      await alike(shots[0], shots[1], `${name}, ${moves[0]}`);
    }
  },

  async "every view says what is drawn and what is to scale"() {
    /** In sight, on the screen, nothing over it, and how many lines it takes. */
    const look = (page, name) => page.locator(name).first().evaluate((node) => {
      const words = document.createRange();
      words.selectNodeContents(node);
      const boxes = [...words.getClientRects()].filter((box) => box.width > 1);
      const box = node.getBoundingClientRect();
      const over = boxes.map((b) => document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)).filter((top) => !node.contains(top) && !top?.contains(node));
      return { text: node.textContent, covered: over.length, inside: boxes.every((b) => b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight), lines: new Set(boxes.map((b) => Math.round(b.top))).size, size: parseFloat(getComputedStyle(node).fontSize), height: box.height };
    });
    for (const [size, options, most] of [["320", SMALL, 2], ["360", { ...PHONE, viewport: { width: 360, height: 740 } }, 2], ["390", PHONE, 1], ["sideways", { ...PHONE, viewport: { width: 844, height: 390 } }, 2], ["low", { ...PHONE, viewport: { width: 568, height: 320 } }, 2], ["desktop", DESKTOP, 1]]) {
      const { page, errors, context } = await open(options, plated);
      const cue = page.locator("#xray .xray-cue");
      await cue.evaluate((node) => node.scrollIntoView({ block: "center" }));
      const flat = await look(page, "#xray .xray-cue");
      assert.deepEqual([flat.text, flat.covered, flat.inside], [CUE, 0, true], `${size}: under the drawing`);
      assert.ok(flat.lines <= most && flat.size >= 12, `${size}: under the drawing, ${JSON.stringify(flat)}`);
      await page.evaluate(() => scrollTo(0, 0));
      await start(page);
      for (const name of ["Whole", "Explode", "Cut open"]) {
        if (name !== "Whole") await mode(page, name);
        await page.waitForTimeout(150);
        const seen = await look(page, ".xray-truth summary");
        assert.deepEqual([seen.text, seen.covered, seen.inside], [CUE, 0, true], `${size} ${name}: ${JSON.stringify(seen)}`);
        assert.ok(seen.lines <= most && seen.size >= 12, `${size} ${name}: ${JSON.stringify(seen)}`);
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    // Without 3D the viewer shows the drawing, and the line comes with it.
    const { page, context } = await open(PHONE, GHOST, (page, context) => context.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }));
    await trigger(page).click();
    await page.locator('.xray[data-state="webgl"]').waitFor({ timeout: 15000 });
    assert.deepEqual([(await look(page, ".xray-flat .xray-cue")).text, (await look(page, ".xray-flat .xray-cue")).covered], [CUE, 0], "without 3D");
    await context.close();
  },

  async "very low screens"() {
    for (const [width, height, scrolls] of [[568, 232, 0], [640, 280, 0], [740, 280, 0], [541, 300, 0], [500, 300, 0], [844, 340, 0], [320, 383, 0], [320, 256, 1], [341, 163, 1]]) {
      const { page, errors, context } = await open({ ...PHONE, viewport: { width, height } }, plated);
      await start(page);
      const at = `${width}x${height}`;
      assert.equal(await page.evaluate(() => { const box = document.querySelector("dialog.xray"); return Number(box.scrollHeight > box.clientHeight + 1); }), scrolls, `${at}: scrolls only when it must`);
      for (const name of ["Explode", "Cut open"]) {
        await mode(page, name);
        await page.waitForTimeout(150);
        const { stage, tags, corner, line } = await page.evaluate(() => {
          const box = (node) => node.getBoundingClientRect().toJSON();
          return { stage: box(document.querySelector(".xray-stage")), corner: box(document.querySelector(".xray-truth summary")), line: box(document.querySelector(".xray-line")), tags: [...document.querySelectorAll(".xray-tag")].filter((node) => getComputedStyle(node).visibility === "visible").map((node) => ({ name: node.textContent, ...box(node.firstElementChild) })) };
        });
        assert.ok(stage.height >= 119, `${at}: the shoe has ${stage.height} px`);
        assert.equal(tags.length, name === "Explode" ? 6 : 3, `${at} ${name}: labels`);
        tags.forEach((a, i) => {
          assert.ok(a.left >= 0 && a.right <= width && a.top >= stage.top - 1 && a.bottom <= stage.bottom + 1, `${at} ${name}: ${a.name} leaves the picture ${JSON.stringify(a)}`);
          for (const b of [...tags.slice(i + 1), { name: CUE, ...corner }]) assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 3 || b.bottom <= a.top + 3, `${at} ${name}: ${a.name} is on ${b.name}`);
        });
        if (name === "Explode") assert.ok(line.top >= 0 && line.bottom <= 60 && line.right <= width - 60, `${at}: the note stands beside Close`);
      }
      await page.locator(".xray-truth summary").click();
      const [text, shut] = await page.evaluate(() => [".xray-truth p", ".xray-close"].map((name) => document.querySelector(name).getBoundingClientRect().toJSON()));
      assert.ok(text.left >= 0 && text.right <= width && text.top >= shut.bottom && (scrolls || text.bottom <= height), `${at}: ${JSON.stringify(text)}`);
      assert.deepEqual(errors, []);
      await context.close();
    }
  },

  async "our own code failing late is not the browser's fault"() {
    for (const [what, broken] of [
      ["while it is being set up", () => { const watch = ResizeObserver.prototype.observe; ResizeObserver.prototype.observe = function (node, ...rest) { if (node.classList?.contains("xray-view")) throw new Error("broken on purpose"); return watch.call(this, node, ...rest); }; }],
      ["in the first picture", () => { const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (name, value) { if (name === "d" && this.closest(".xray-leads")) throw new Error("broken on purpose"); return set.call(this, name, value); }; }]
    ]) {
      const { page, errors, context } = await open(PHONE, GHOST, (page, context) => context.addInitScript(broken));
      await trigger(page).click();
      await page.locator('.xray[data-state="load"]').waitFor({ timeout: 15000 });
      await flat(page, true);
      await page.waitForTimeout(300);
      assert.equal(await page.locator("canvas").count(), 0, `${what}: nothing left behind`);
      await sent(page, [["xray_shown", {}], ["xray_fallback", { reason: "load" }]], what);
      await close(page);
      await gone(page);
      assert.deepEqual(errors, [], what);
      await context.close();
    }
  },

  async "opening again in the moment of closing"() {
    const { page, errors, context } = await open(PHONE, GHOST, async (page) => { await page.goto(`${origin}/shoes/${controls[0]}`, { waitUntil: "load" }); });
    await start(page);
    await page.evaluate(() => document.querySelector("dialog.xray").addEventListener("close", () => document.querySelector(".xray-on-photo button").click()));
    await close(page);
    await page.waitForTimeout(600);
    assert.equal(await page.locator("dialog.xray").count(), 0, "no viewer that shuts itself");
    await start(page);
    await close(page);
    await gone(page);
    await page.waitForTimeout(300);
    await page.goBack();
    await page.waitForURL(`**/shoes/${controls[0]}`, { timeout: 5000 });
    assert.deepEqual(errors, []);
    await context.close();
  },

  async "each thing is counted once"() {
    const { page, context } = await open(PHONE);
    await page.waitForTimeout(300);
    for (let i = 0; i < 2; i++) {
      await start(page);
      for (const name of ["Explode", "Cut open", "Whole", "Explode"]) await mode(page, name);
      await close(page);
      await gone(page);
    }
    const seen = await events(page);
    assert.deepEqual(seen, [["xray_shown", {}], ["xray_open", {}], ["xray_mode", { mode: "explode" }], ["xray_mode", { mode: "cut" }], ["xray_mode", { mode: "whole" }]]);
    await context.close();
  },

  async "the drawing and the viewer pass axe"() {
    const { page, context } = await open(PHONE);
    const axe = fs.readFileSync(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8");
    await page.evaluate(axe);
    const run = (where) => page.evaluate(async (where) => (await window.axe.run(where)).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), where);
    assert.deepEqual(await run("#xray"), []);
    await start(page);
    for (const name of ["Whole", "Explode", "Cut open"]) {
      if (name !== "Whole") await mode(page, name);
      assert.deepEqual(await run("dialog.xray"), [], name);
    }
    await context.close();
  }
};
if (kind === "chrome")
  tests["fingers: turn, pinch, and the page stays put"] = async () => {
    const { page, errors, context } = await open(PHONE);
    await start(page);
    const client = await context.newCDPSession(page);
    const touch = (type, points) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const before = await picture(page);
    await touch("touchStart", [[200, 350]]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [[200 - i * 15, 350 - i * 8]]);
    await touch("touchEnd", []);
    await page.waitForTimeout(150);
    const turned = await picture(page);
    assert.notEqual(turned, before, "one finger turns it");
    await touch("touchStart", [[170, 350], [220, 350]]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [[170 - i * 12, 350], [220 + i * 12, 350]]);
    await touch("touchEnd", []);
    await page.waitForTimeout(150);
    assert.notEqual(await picture(page), turned, "two fingers zoom it");
    assert.deepEqual(await page.evaluate(() => [window.scrollY, window.visualViewport.scale]), [0, 1], "the page didn't move or zoom");
    assert.deepEqual(errors, []);
    await context.close();
  };

/** The way out when there is no 3D: the drawing, its numbers and, if it may help, another try. */
async function flat(page, again) {
  const box = page.locator(".xray-flat");
  assert.ok(await box.locator("svg").first().isVisible(), "the drawing is there");
  assert.match(await box.innerText(), /36 mm heel[\s\S]*26 mm forefoot/);
  assert.equal(await page.getByRole("button", { name: "Try 3D again" }).count(), again ? 1 : 0);
  assert.ok(await page.getByRole("button", { name: "Close X-ray" }).isVisible());
  assert.equal(await page.evaluate(() => { const all = [...document.querySelectorAll("[id]")].map((node) => node.id); return all.length - new Set(all).size; }), 0, "no id is used twice");
}

const queue = Object.entries(tests).filter(([name]) => !only.length || only.some((word) => name.includes(word)));
const total = queue.length;
let failed = 0;
const from = Date.now();
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let next; (next = queue.shift()); ) {
    const [name, run] = next;
    try {
      await run();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAIL ${name}\n     ${String(error.message).split("\n").slice(0, 8).join("\n     ").slice(0, 900)}`);
    }
  }
}));
await browser.close();
console.log(`${kind}: ${total - failed} of ${total} passed in ${Math.round((Date.now() - from) / 1000)} s`);
process.exitCode = failed ? 1 : 0;
