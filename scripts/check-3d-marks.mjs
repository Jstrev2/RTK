/*
 * The "3D" mark on shoe cards, against the pages it promises.
 *   node scripts/check-3d-marks.mjs http://127.0.0.1:3000 [--hold=id,id]
 * Reads every card on the homepage and the whole /shoes grid in Chrome, then
 * opens each shoe that has an X-ray on file, and some that don't. A mark
 * without a drawing, or a drawing without a mark, fails. --hold names shoes
 * that must have neither, for a run on changed data. Local sites only.
 */
import fs from "node:fs";
import { chromium } from "playwright-core";

const origin = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:3000";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) throw new Error("This opens hundreds of cards. Give it a local site.");
const hold = (process.argv.find((a) => a.startsWith("--hold=")) ?? "").slice(7).split(",").filter(Boolean);
const file = JSON.parse(fs.readFileSync(new URL("../data/shoe-xray.json", import.meta.url), "utf8")).shoes;
const problems = [];
const check = (ok, what) => { console.log(`${ok ? "pass" : "FAIL"}  ${what}`); if (!ok) problems.push(what); };

const browser = await chromium.launch({ channel: "chrome", headless: true });
async function open(path, width = 1280) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" })).newPage();
  page.scripts = [];
  await page.route((url) => url.origin !== new URL(origin).origin, (route) => route.abort());
  page.on("response", async (response) => { if (/\.js(\?|$)/.test(response.url())) page.scripts.push(response.text().catch(() => "")); });
  await page.goto(origin + path, { waitUntil: "load" });
  return page;
}
/** Every card on the page: its shoe, its mark, what the mark says and whether it covers anything or can be missed. */
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('a.shoe-bib, a.bib[href^="/shoes/"]')].map((card) => {
  const mark = card.querySelector(".bib-3d"), photo = card.querySelector(".bib-photo").getBoundingClientRect(), box = mark?.getBoundingClientRect();
  return {
    id: card.getAttribute("href").replace("/shoes/", ""), mark: Boolean(mark), says: mark?.textContent ?? "",
    fits: !box || (box.left >= photo.left && box.right <= photo.right && box.top >= photo.top && box.bottom <= photo.bottom && box.width < photo.width / 3 && box.bottom < photo.top + photo.height / 3),
    size: mark ? parseFloat(getComputedStyle(mark).fontSize) : 0
  };
}));

const [home, shoes, phone] = await Promise.all([open("/"), open("/shoes"), open("/shoes", 320)]);
const homeCards = await cards(home);
async function showAll(page) {
  const more = page.getByRole("button", { name: /^Show/ });
  while (await more.count()) await more.first().click();
}
for (const page of [shoes, phone]) await showAll(page);
const [grid, small] = await Promise.all([cards(shoes), cards(phone)]);
const marked = (list) => list.filter((card) => card.mark).map((card) => card.id).sort();
const unique = new Set(grid.map((card) => card.id));

const plain = grid.filter((card) => !file[card.id]).slice(0, 20).map((card) => card.id);
const pages = new Map(await Promise.all([...new Set([...Object.keys(file), ...plain, ...hold])].map(async (id) => {
  const answer = await fetch(`${origin}/shoes/${id}`), html = await answer.text();
  const paint = await fetch(`${origin}/api/xray/${id}`);
  return [id, { status: answer.status, drawing: /<section[^>]*id="xray"/.test(html), button: /href="#xray"/.test(html), paint: paint.status, colors: paint.ok ? (await paint.json()).length : 0 }];
})));
const drawn = [...pages].filter(([, page]) => page.drawing).map(([id]) => id).sort();

check([...pages.values()].every((page) => page.status === 200), `${pages.size} shoe pages open`);
check(JSON.stringify(marked(grid)) === JSON.stringify(drawn), `/shoes: ${grid.length} cards, ${marked(grid).length} marks, the same shoes as the ${drawn.length} pages with a drawing`);
check(unique.size === grid.length && marked(small).join() === marked(grid).join(), "the 320 px grid marks the same shoes, each shoe once");
check(marked(homeCards).join() === homeCards.map((card) => card.id).filter((id) => drawn.includes(id)).sort().join(), `homepage: ${homeCards.length} cards, ${marked(homeCards).length} marks (${marked(homeCards).join(", ") || "none"})`);
check([...pages.values()].every((page) => page.drawing === page.button), "a page has the button and the drawing, or neither");
check(Object.keys(file).every((id) => pages.get(id).paint === 200 && pages.get(id).colors > 0) && plain.every((id) => pages.get(id).paint === 404), "every X-ray on file has its colors for 3D, and no other shoe does");
check([...homeCards, ...grid, ...small].filter((card) => card.mark).every((card) => card.fits && card.size >= 12 && card.says === "3D view on its page"), "marks stay in the photo's top corner, off the shoe, 12 px or more, and say what they mean");
for (const id of hold) check(pages.get(id) ? !pages.get(id).drawing && !marked(grid).includes(id) && !marked(homeCards).includes(id) : false, `${id} is on hold: no drawing, no mark`);

if (drawn.length) {
  const only = await open("/shoes?3d=1", 390);
  await only.locator(".shoe-filters .chip[aria-pressed=true]").waitFor();
  await showAll(only);
  const result = await cards(only);
  check(result.every((card) => card.mark) && marked(result).join() === drawn.join(), "3D only includes exactly the eligible shoe pages");
  const runType = only.getByRole("button", { name: "Speed work", exact: true });
  await runType.click();
  const url = new URL(only.url());
  check(url.searchParams.get("use") === "speed_work" && url.searchParams.get("3d") === "1", "3D and run type can be combined in a link");
  const speed = await cards(only);
  check(speed.every((card) => card.mark) && speed.length < result.length, "a run type narrows the 3D list");
  await only.getByRole("button", { name: "Clear filters" }).click();
  check((await cards(only)).some((card) => !card.mark) && !new URL(only.url()).searchParams.has("3d"), "clearing 3D restores regular cards");
}

/* None of the X-ray itself reaches a page that only lists shoes. */
const evidence = Object.values(file).map((entry) => entry.plate.quote.slice(0, 40)), hash = Object.values(file).map((entry) => entry.photo.sha256);
for (const [name, page, path] of [["homepage", home, "/"], ["/shoes", shoes, "/shoes"]]) {
  const sent = (await Promise.all(page.scripts)).join("\n") + (await (await fetch(origin + path)).text());
  check(!/WebGLRenderer|BufferGeometry/.test(sent) && !evidence.some((quote) => sent.includes(quote)) && !hash.some((h) => sent.includes(h)), `${name}: no 3D code, evidence or photo record in ${page.scripts.length} scripts and the page`);
}
await browser.close();
console.log(problems.length ? `${problems.length} failed` : "All passed");
process.exit(problems.length ? 1 : 0);
