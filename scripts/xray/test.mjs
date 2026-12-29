// The numbers and the rules behind the Shoe X-Ray, checked against the real code and catalog files.
//   node scripts/xray/test.mjs
// Measures the drawing and the 3D meshes themselves, not their labels. No browser, no network, no database.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DoubleSide, Raycaster, Vector3 } from "three";
import { loadLib, root } from "../dev/bundle-lib.mjs";

const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const { xray, shapes, viewer, catalogs: { shoeToCard, toShoeCard }, utils: { mapDbShoe, displayName }, facts: { shoeSpecs, plateText }, sources: { shoeSource } } = await loadLib("scripts/xray/lib.ts");
const { hasXray, heightHold, xrayCardIds, xrayEntry, xrayHold, xrayIds, xrayModel, xrayStanding } = xray;
const { FOREFOOT_AT, HEEL_AT, LENGTH, pathOf, shoeShape, smoothPath, traceProblems } = shapes;
const rows = new Map(read("data/shoe-models-authored.json").map((row) => [row.item_key, row]));
const fixtures = read("scripts/xray/fixtures.json").shoes;
const entryOf = (id) => xrayEntry(id) ?? fixtures[id];
const pageShoe = (id, change = {}) => {
  const shoe = mapDbShoe({ ...rows.get(id), id, item_key: id });
  return { ...shoe, name: displayName(shoe), imageUrl: `https://photos.localhost/shoes/${entryOf(id)?.photo.image ?? `${id}.webp?v=1`}`, ...change };
};
let checks = 0;
const near = (got, want, what, within = 0.1) => { checks++; assert.ok(Math.abs(got - want) <= within, `${what}: ${got.toFixed(3)} mm, listed ${want}`); };
const is = (got, want, what) => { checks++; assert.deepEqual(got, want, what); };
const holds = (got, want, what) => { checks++; assert.match(String(got), want, what); };

// ---------- 1. Heights, measured on the shapes ----------
/** Every height at which a closed outline crosses the line x. */
const crossings = (outline, x) => outline.flatMap(([ax, ay], i) => {
  const [bx, by] = outline[(i + 1) % outline.length];
  return ax !== bx && (ax - x) * (bx - x) <= 0 ? [ay + ((by - ay) * (x - ax)) / (bx - ax)] : [];
});
/** The points an SVG path goes through, read back from its text. */
const through = (d) => {
  let at = [0, 0];
  return [...d.matchAll(/([Mlc])([^Mlc]*)/g)].flatMap(([, letter, rest]) => {
    const n = rest.match(/-?(\d+\.?\d*|\.\d+)/g).map(Number), size = letter === "c" ? 6 : 2;
    assert.equal(n.length % size, 0, `path numbers after ${letter}`);
    return Array.from({ length: n.length / size }, (_, i) => (at = [at[0] + n[i * size + size - 2], at[1] + n[i * size + size - 1]]));
  });
};
/** An outline as the page draws it, counted down from its top edge: read back from the path in the SVG. */
const drawn = (outline, top) => through(pathOf(outline, top)).map(([x, y]) => [x, top - y]);
const ray = new Raycaster();
function measure(id, model) {
  const { heel, forefoot } = model.shape;
  const s = shoeShape(model.shape);
  const shoe = viewer.buildShoe(model, { upper: null, sole: null, knit: null, grain: null, weave: null });
  shoe.group.updateMatrixWorld(true);
  shoe.group.traverse((node) => { if (node.material) node.material.side = DoubleSide; });
  const layer = (key) => shoe.layers.find((each) => each.key === key);
  const solid = shoe.layers.filter((each) => /outsole|foam/.test(each.key)).flatMap((each) => each.group.children.filter((child) => child !== each.cut));
  const pad = layer("insole").group.children.filter((child) => child !== layer("insole").cut);
  for (const [name, t, want] of [["heel", HEEL_AT, heel], ["forefoot", FOREFOOT_AT, forefoot]]) {
    const x = t * LENGTH;
    // The flat drawing, and the cut face in 3D, which is made from the same outlines.
    const top = Math.max(...crossings(drawn(s.section.insole, s.height + 6), x));
    const bottom = Math.min(...[...s.section.rubber, s.section.foamLow ?? s.section.foam].flatMap((outline) => crossings(drawn(outline, s.height + 6), x)));
    near(top - bottom, want, `${id} ${name}, drawing`);
    const face = [];
    for (const each of shoe.layers) {
      if (!/outsole|foam|insole/.test(each.key)) continue;
      each.cut.visible = true;
      each.cut.traverse((node) => {
        if (!node.geometry) return;
        const p = node.geometry.getAttribute("position");
        const outline = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i)]);
        face.push(...crossings(outline, x));
      });
    }
    near(Math.max(...crossings(s.section.insole, x)) - Math.min(...face), want, `${id} ${name}, 3D cut face`);
    // The whole 3D shoe: down onto the footbed and up onto the sole, on the center line.
    const at = x - LENGTH / 2;
    ray.set(new Vector3(at, 400, 0), new Vector3(0, -1, 0));
    const footbed = ray.intersectObjects(pad, true)[0]?.point.y;
    ray.set(new Vector3(at, -50, 0), new Vector3(0, 1, 0));
    const sole = ray.intersectObjects(solid, true)[0]?.point.y;
    assert.ok(Number.isFinite(footbed) && Number.isFinite(sole), `${id} ${name}: no surface at the measuring point`);
    near(footbed - sole, want, `${id} ${name}, 3D mesh`);
  }
  const m = s.measure;
  near(m.heel.high - m.heel.low, heel, `${id} heel line`, 1e-9);
  near(m.forefoot.high - m.forefoot.low, forefoot, `${id} forefoot line`, 1e-9);
  if (!model.profile) near(m.level - m.forefoot.high, model.drop, `${id} drop line`, 1e-9);
  // Every mesh is finite, and the plate is there only when the page says so.
  shoe.group.traverse((node) => {
    const p = node.geometry?.getAttribute("position");
    if (p) for (const value of p.array) if (!Number.isFinite(value)) assert.fail(`${id}: a mesh has a point that isn't a number`);
  });
  const plate = plateText(shoeSpecs(id));
  const sheet = entryOf(id).plate.kind === "full";
  is(Boolean(layer("plate")), sheet, `${id}: plate in the 3D shoe`);
  is(Boolean(s.section.plate && s.section.foamLow), sheet, `${id}: plate in the drawing`);
  if (layer("plate")) is(layer("plate").name, plate, `${id}: plate label`);
  // Nothing reaches outside the traced outline, and what is inside the foam stays inside it.
  const [low, high] = [Math.min(...s.section.foam.map((p) => p[0])), Math.max(...s.section.foam.map((p) => p[0]))];
  assert.ok(low > -1 && high < LENGTH + 1, `${id}: foam runs from ${low} to ${high}`);
  const sole = [...model.shape.trace.sole, ...[...model.shape.trace.wall]].map(([x, y]) => [(x / 100) * LENGTH, (y / 100) * LENGTH]);
  for (const [name, part] of [["plate", s.section.plate], ["insole", s.section.insole], ...s.section.inserts.map((part, i) => [model.shape.inserts[i].name, part])]) {
    const stray = (part ?? []).filter(([x, y]) => { const at = crossings(sole, x); return !at.length || y < Math.min(...at) - 0.2; });
    is(stray, [], `${id}: the ${name} pokes out of the sole`);
  }
}

const ids = [...xrayIds, ...Object.keys(fixtures).filter((id) => !xrayEntry(id))];
for (const id of ids) {
  const shoe = pageShoe(id);
  const model = xrayModel(shoe, entryOf(id));
  assert.ok(model, `${id}: ${xrayHold(shoe, entryOf(id))}`);
  // The model says what the page says.
  const specs = shoeSpecs(id);
  if (entryOf(id).profile) {
    is(model.profile, entryOf(id).profile, `${id}: profile reason is visible`);
    is(model.shape.plate, false, `${id}: no sheet in profile`);
  } else is([model.shape.heel, model.shape.forefoot, model.drop], [rows.get(id).stack, specs.forefoot, rows.get(id).drop], `${id}: heights come from the page`);
  is(model.plate, plateText(specs), `${id}: plate comes from the page`);
  if (entryOf(id).plate.kind === "integrated") {
    is(model.component, entryOf(id).plate.component, `${id}: hardware is identified`);
    is(model.shape.plate, false, `${id}: no extra sheet`);
  }
  if (specs.midsole) for (const word of model.foam.replace(/ foam|, top/g, "").split(" ")) assert.ok(specs.midsole.includes(word), `${id}: foam "${model.foam}" is not in "${specs.midsole}"`);
  measure(id, model);
}
is(ids.filter((id) => xrayIds.includes(id) && fixtures[id]), [], "a shoe is on the site or a test shoe, not both");

// Half millimeters and no drop, on a trace that was made for other numbers.
const ghost = xrayModel(pageShoe("brooks-ghost-18"));
for (const [heel, forefoot] of [[38.5, 30.5], [35.5, 27], [28, 28], [24, 24], [40, 40]])
  measure("brooks-ghost-18", { ...ghost, drop: heel - forefoot, shape: { ...ghost.shape, heel, forefoot } });
const zero = xrayModel(pageShoe("altra-escalante-5"), entryOf("altra-escalante-5"));
is([zero.drop, zero.shape.heel === zero.shape.forefoot], [0, true], "Escalante 5 has no drop");

// Painted parts go through every traced point, however short the path is written.
for (const id of xrayIds) {
  const off = entryOf(id).paint.map((area) => {
    const path = through(smoothPath(area.p, (p) => p, !area.w, area.hard, 0.15));
    return Math.max(...area.p.map(([x, y]) => Math.min(...path.map(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y))))));
  });
  near(Math.max(...off), 0, `${id} paint`, 0.051);
}

// ---------- 2. Which shoes are held back ----------
const trace = { ...xrayEntry("brooks-ghost-18") };
/** A traced, reviewed entry for a shoe that must be held for another reason. */
const borrowed = (id, plate = {}) => ({ ...trace, photo: { ...trace.photo, image: `${id}.webp?v=1` }, plate: { ...trace.plate, ...plate }, heights: { heel: rows.get(id).stack, forefoot: shoeSpecs(id)?.forefoot } });
const because = (id, reason, plate) => holds(xrayHold(pageShoe(id), borrowed(id, plate)), reason, id);
because("asics-gel-excite-11", /forefoot height is missing/);
because("nike-run-swift-3", /approximate/);
because("on-cloudrunner-3", /leave out the insole/);
because("new-balance-fresh-foam-arishi-v4", /don't add up/);
because("new-balance-ellipse", /don't add up/);
because("adidas-adizero-boston-13", /can't be drawn yet/, { kind: "full" });
because("adidas-adizero-boston-13", /can't be drawn yet/);
for (const id of rows.keys()) {
  const specs = shoeSpecs(id);
  if (heightHold(pageShoe(id)) || !specs) continue;
  if (specs.plate?.startsWith("Partial")) because(id, /can't be drawn yet/, { kind: "full" });
  if (!specs.plate) because(id, /whether it has a plate/);
}
const disputed = [...rows.keys()].find((id) => /lab disagrees/.test(heightHold(pageShoe(id)) ?? ""));
assert.ok(disputed, "the catalog has a shoe with a disputed height");
because(disputed, /lab disagrees/);

// A profile cannot silently become measured or grow unsupported hardware.
{
  const shoe = pageShoe("asics-gel-excite-11");
  const profile = xrayEntry(shoe.id);
  holds(xrayHold(shoe, { ...profile, profile: undefined }), /forefoot height is missing/);
  holds(xrayHold(shoe, { ...profile, trace: undefined }), /missing profile outline/);
  holds(xrayHold(shoe, { ...profile, heights: { heel: 38, forefoot: 30 } }), /profile specs changed/);
  holds(xrayHold(shoe, { ...profile, plate: { ...profile.plate, kind: "full" } }), /profiles cannot show/);
  holds(xrayHold(shoe, { ...profile, photo: { ...profile.photo, reference: { source: "bad" } } }), /side photo/);
}
{
  const shoe = pageShoe("adidas-adizero-boston-13");
  const rods = xrayEntry(shoe.id);
  const changePlate = (change) => ({ ...rods, plate: { ...rods.plate, ...change } });
  holds(xrayHold(shoe, changePlate({ component: "" })), /component changed/);
  holds(xrayHold(shoe, changePlate({ quote: "A full-length carbon sheet." })), /no evidence/);
  holds(xrayHold(shoe, changePlate({ page: "No plate" })), /component changed/);
  holds(xrayHold(shoe, changePlate({ kind: "full" })), /can't be drawn/);
}
const g = (change = {}) => pageShoe("brooks-ghost-18", change);
is(xrayHold(g()), null, "the Ghost 18 is shown");
holds(xrayHold(g({ imageUrl: undefined })), /no photo/);
holds(xrayHold(g({ imageUrl: "https://photos.localhost/shoes/brooks-ghost-18.webp?v=other" })), /photo changed/);
holds(xrayHold(g({ stack: 0 })), /missing/);
holds(xrayHold(g({ stack: 36.5 })), /don't add up/);
holds(xrayHold(g({ drop: 9.5 })), /don't add up/);
holds(xrayHold(g({ drop: NaN })), /don't add up/);
is(xrayModel(g({ stack: 36.5, drop: 10.5 }), { ...trace, heights: { heel: 36.5, forefoot: 26 } }).shape.heel, 36.5, "a corrected height is drawn once it has been reviewed, and it is the page's");
const e = (change) => ({ ...trace, ...change });
holds(xrayHold(g(), e({ reviewed: undefined })), /not been reviewed/);
holds(xrayHold(g(), e({ plate: { ...trace.plate, quote: "" } })), /no evidence/);
holds(xrayHold(g(), e({ plate: { ...trace.plate, kind: "rods" } })), /no evidence/);
holds(xrayHold(g(), e({ plate: { ...trace.plate, kind: "full" } })), /plate changed/);
holds(xrayHold(g(), e({ inserts: [{ name: "Gel", kind: "gel", from: 5, to: 30, at: 1, thick: 6 }] })), /inner part has no evidence/);
holds(xrayHold(g(), e({ foams: { ...trace.plate, above: "One", below: "Two" } })), /foam names changed/);
const bent = (name, points) => xrayHold(g(), e({ trace: { ...trace.trace, [name]: points } }));
holds(bent("wall", trace.trace.wall.slice().reverse()), /from heel to toe/);
holds(bent("sole", trace.trace.sole.slice(0, 5)), /at least/);
holds(bent("upper", trace.trace.upper.map((p, i) => (i === 8 ? [NaN, 3] : p))), /two numbers/);
holds(bent("upper", trace.trace.upper.map((p, i) => (i === 8 ? [90, 90] : p))), /off the shoe/);
holds(bent("upper", trace.trace.upper.map((p, i, all) => (i === 12 ? all[20] : i === 20 ? all[12] : p))), /crosses itself/);
holds(bent("sole", trace.trace.sole.map(([x, y]) => [x, y + 3])), /not on the ground|crosses/);
holds(xrayHold(g(), e({ pads: [[60, 20]] })), /pads/);
holds(xrayHold(g(), e({ trace: undefined })), /can't be drawn/);
// One bad value anywhere in an entry, and the page goes without an X-ray instead of breaking.
const [area] = trace.paint, gel = { name: "Gel", kind: "gel", from: 5, to: 30, at: 1, thick: 6, source: "https://www.runningwarehouse.com/gel", quote: "a gel pad under the heel", checked: "2026-12-24" };
for (const [what, change, why] of [
  ["no colors", { colors: undefined }, /color upper/],
  ["a missing color", { colors: { ...trace.colors, foam: undefined } }, /color foam/],
  ["a color by name", { colors: { ...trace.colors, rubber: "black" } }, /color rubber is black/],
  ["no paint", { paint: undefined }, /no paint/],
  ["empty paint", { paint: [] }, /no paint/],
  ["paint without points", { paint: [{ ...area, p: undefined }] }, /paint 0/],
  ["paint with a bad point", { paint: [area, { ...area, p: [[1, 2], [3], [4, 5]] }] }, /paint 1/],
  ["paint nowhere", { paint: [{ ...area, on: "sky" }] }, /paint 0/],
  ["a fade to nothing", { paint: [{ ...area, c2: "#ffffff", g: undefined }] }, /paint 0/],
  ["a line as thick as a shoe", { paint: [{ ...area, w: 90 }] }, /paint 0/],
  ["a tab without points", { tabs: [{ c: "#ffffff", w: 1 }] }, /pull tab/],
  ["a part that runs backwards", { inserts: [{ ...gel, from: 40 }] }, /no sound place/],
  ["a part without numbers", { inserts: [{ ...gel, thick: undefined }] }, /no sound place/],
  ["a part of an unknown kind", { inserts: [{ ...gel, kind: "magic" }] }, /no sound place/],
  ["a part that is not a list", { inserts: {} }, /no sound place/],
  ["a part named by an object", { inserts: [{ ...gel, name: { en: "Gel" } }] }, /no sound place/],
  ["a part out through the toe", { inserts: [{ ...gel, from: 85, to: 100, at: 0 }] }, /doesn't fit in the foam/],
  ["a part from end to end", { inserts: [{ ...gel, from: 0, to: 100 }] }, /doesn't fit in the foam/],
  ["rails named by an object", { rails: { name: {}, source: gel.source, quote: "rails", checked: gel.checked } }, /rails have no name/],
  ["foams without names", { foams: { above: "DNA", source: gel.source, quote: "two foams", checked: gel.checked } }, /foams have no names/],
  ["a tab up in the sky", { tabs: [{ c: "#ffffff", w: 1, p: [[5, 5], [5, 500]] }] }, /pull tab/],
  ["paint far from the shoe", { paint: [{ ...area, p: [[1, 2], [3, 900], [4, 5]] }] }, /paint 0/],
  ["a pad thinner than nothing", { pads: [[2, 98, -1.1]] }, /pads/],
  ["a pad as thick as the sole", { pads: [[2, 98, 11]] }, /pads/],
  ["a pad that is no pair", { pads: [null] }, /pads/],
  ["rubber that ends right beside the heel point", { pads: [[1.8, 11.6, 1.7], [16, 99.5, 1.7]] }, /where the heel is measured/],
  ["rubber that starts right beside the forefoot point", { pads: [[1.8, 60, 1.7], [75.5, 99.5, 1.7]] }, /where the forefoot is measured/],
  ["laces on the toe", { trace: { ...trace.trace, throat: [[80, 20], [90, 22], [97, 20]] } }, /throat/],
  ["no photo", { photo: undefined }, /which photo/],
  ["no plate", { plate: undefined }, /no evidence/]
]) {
  holds(xrayHold(g(), e(change)), why, what);
  is(xrayModel(g(), e(change)), null, `${what}: no X-ray`);
}
// One number typed wrong anywhere along the foam line, high or low.
for (const by of [6, 10, 40, -6, -10])
  trace.trace.wall.forEach((_, at) => holds(bent("wall", trace.trace.wall.map(([x, y], i) => (i === at ? [x, y + by] : [x, y]))), /wall|off the shoe|foam|sole|foot|cross/, `wall point ${at} off by ${by}`));
for (const [x, y] of trace.trace.sole.filter(([x]) => x > 14 && x < 78))
  holds(bent("sole", trace.trace.sole.map((p) => (p[0] === x && p[1] === y ? [x, y + 9] : p))), /can't be drawn/, `sole at ${x} up by 9`);
const plated = xrayEntry("saucony-endorphin-pro-5");
holds(xrayHold(pageShoe("saucony-endorphin-pro-5"), { ...plated, inserts: [{ ...gel, from: 30, to: 60, at: 0.4 }] }), /runs into the plate/);
assert.equal(xrayHold(g(), e({ inserts: [gel], tabs: [{ c: "#ffffff", w: 1, p: [[1, 2], [3, 4]] }] })), null, "a good gel pad and tab pass");
const quiet = console.error;
console.error = () => {};
is(xrayModel(g(), e({ trace: { get upper() { throw new Error("broken"); } } })), null, "whatever breaks, the page is left alone");
console.error = quiet;
holds(traceProblems({ ...ghost.shape, heel: 70, forefoot: 60 }).join(), /above the foam edge/);

// ---------- 3. What was reviewed is what the page shows ----------
// Each case is a page or an entry that adds up by itself. Only the review can tell it is not the shoe that was looked at.
const NOON = Date.parse("2026-12-24T12:00:00Z");
/** Held for this reason, and nothing to draw. */
const stops = (what, shoe, entry, why, now = NOON) => {
  holds(xrayHold(shoe, entry, now), why, what);
  is(xrayModel(shoe, entry, now), null, `${what}: no X-ray`);
};
const shows = (what, shoe, entry, now = NOON) => {
  is(xrayHold(shoe, entry, now), null, what);
  assert.ok(xrayModel(shoe, entry, now), `${what}: has an X-ray`);
};
stops("the page moved to 37/26/11", g({ stack: 37, drop: 11 }), trace, /heights changed since the trace was reviewed: 37\/26 now, 36\/26 then/);
stops("the page moved by a tenth", g({ stack: 36.1, drop: 10.1 }), trace, /heights changed/);
stops("a drop of its own", g({ drop: 10.1 }), trace, /don't add up/);
stops("a drop a hair off", g({ drop: 10.04 }), trace, /don't add up/);
stops("a height as text", g({ stack: "36" }), trace, /missing/);
stops("a drop as text", g({ drop: "10" }), trace, /don't add up/);
for (const [what, heights, why] of [
  ["reviewed at 34/24", { heel: 34, forefoot: 24 }, /heights changed since the trace was reviewed: 36\/26 now, 34\/24 then/],
  ["reviewed at another heel", { heel: 36.1, forefoot: 26 }, /heights changed/],
  ["reviewed at another forefoot", { heel: 36, forefoot: 25.9 }, /heights changed/],
  ["reviewed at no heights", undefined, /doesn't say which heights/],
  ["reviewed at half the heights", { heel: 36 }, /doesn't say which heights/],
  ["reviewed at heights in words", { heel: "36", forefoot: "26" }, /doesn't say which heights/],
  ["reviewed at nothing", { heel: 0, forefoot: 0 }, /doesn't say which heights/],
  ["reviewed at no number", { heel: NaN, forefoot: NaN }, /doesn't say which heights/]
]) stops(what, g(), e({ heights }), why);
for (const [day, why] of [
  ["2033-12-70", /2033-12-70 is not a day/],
  ["2026-02-29", /not a day/],
  ["2026-02-30", /not a day/],
  ["2026-04-31", /not a day/],
  ["2026-13-01", /not a day/],
  ["2026-00-10", /not a day/],
  ["2026-12-00", /not a day/],
  ["2100-02-29", /not a day/],
  ["12/24/2026", /not a day/],
  ["2026-12-24T09:00:00Z", /not a day/],
  ["", /not a day/],
  [undefined, /no date/],
  ["2026-12-25", /2026-12-25 is still to come/],
  ["2033-12-07", /still to come/]
]) {
  stops(`reviewed on ${day}`, g(), e({ reviewed: { on: day } }), why);
  stops(`plate looked up on ${day}`, g(), e({ plate: { ...trace.plate, checked: day } }), why);
  stops(`gel looked up on ${day}`, g(), e({ inserts: [{ ...gel, checked: day }] }), why);
}
shows("reviewed today", g(), e({ reviewed: { on: "2026-12-24" } }));
shows("reviewed on a leap day", g(), e({ reviewed: { on: "2024-02-29" }, plate: { ...trace.plate, checked: "2024-02-29" } }));
shows("reviewed on the leap day of 2028, once it has come", g(), e({ reviewed: { on: "2028-02-29" } }), Date.parse("2028-02-29T00:00:00Z"));
stops("reviewed on the leap day of 2028, a second before", g(), e({ reviewed: { on: "2028-02-29" } }), /still to come/, Date.parse("2028-02-28T23:59:59Z"));
stops("a broken clock", g(), trace, /still to come/, NaN);
for (const [what, change] of [
  ["no page", { source: undefined }],
  ["a page in words", { source: "RTINGS" }],
  ["a file", { source: "file:///C:/notes.txt" }],
  ["a script", { source: "javascript:alert(1)" }],
  ["a page on this computer", { source: "http://127.0.0.1:3000/ghost" }],
  ["a made-up site", { source: "https://www.example.com/ghost-18" }],
  ["only a home page", { source: "https://www.rtings.com/" }],
  ["no words", { quote: undefined }],
  ["blank words", { quote: " \n\t " }],
  ["words that aren't text", { quote: ["no plate"] }],
  ["a placeholder", { quote: "TODO" }],
  ["dots", { quote: "... ..." }]
]) {
  stops(`plate: ${what}`, g(), e({ plate: { ...trace.plate, ...change } }), /no evidence for the plate/);
  stops(`gel: ${what}`, g(), e({ inserts: [{ ...gel, ...change }] }), /inner part has no evidence/);
}
stops("words about something else", g(), e({ plate: { ...trace.plate, quote: "The Ghost 18 comes in twelve colors." } }), /don't say it has no plate/);
stops("words about what kind of plate it isn't", g(), e({ plate: { ...trace.plate, quote: "A full-length carbon plate, not nylon." } }), /don't say it has no plate/);
stops("words that say the opposite", g(), e({ plate: { ...trace.plate, quote: "A full-length carbon plate gives it snap." } }), /don't say it has no plate/);
// The page changes the plate and everything else still fits.
const speed = xrayEntry("saucony-endorphin-speed-5"), sp = pageShoe("saucony-endorphin-speed-5");
shows("a nylon plate", sp, speed);
stops("nylon was reviewed as carbon", sp, { ...speed, plate: { ...speed.plate, page: "Carbon plate" } }, /plate changed since the trace was reviewed: Nylon plate now, Carbon plate then/);
stops("nobody wrote down which plate was reviewed", sp, { ...speed, plate: { ...speed.plate, page: undefined } }, /plate changed/);
stops("the words are about another plate", sp, { ...speed, plate: { ...speed.plate, quote: "A full-length carbon plate runs from heel to toe." } }, /don't name a full-length nylon plate/);
stops("a plate that is not said to be full length", sp, { ...speed, plate: { ...speed.plate, quote: "There is a nylon plate in the forefoot." } }, /don't name a full-length nylon plate/);
stops("a plate where the page says none", g(), e({ plate: { ...speed.plate } }), /plate changed/);
{
  // The same change made on the page's side, in the facts file itself.
  const facts = shoeSpecs("saucony-endorphin-speed-5"), was = facts.plate;
  try {
    for (const [plate, why] of [["Carbon", /plate changed.*Carbon plate now, Nylon plate then/], ["None", /plate changed/], ["Rods", /can't be drawn yet/], ["Partial carbon", /can't be drawn yet/], ["Other", /can't be drawn yet/], ["Bamboo", /can't be drawn yet/], [undefined, /whether it has a plate/]]) {
      facts.plate = plate;
      stops(`the page now says ${plate}`, sp, speed, why);
    }
    facts.plate = was;
    facts.plateNote = "H-shaped, in the forefoot only";
    stops("the page now has a note on the plate", sp, speed, /plate changed/);
    delete facts.plateNote;
    const forefoot = facts.forefoot;
    facts.forefoot = forefoot + 1;
    stops("forefoot and drop both moved", { ...sp, drop: sp.drop - 1 }, speed, /heights changed/);
    facts.forefoot = undefined;
    stops("the forefoot is gone from the page", sp, speed, /missing/);
    facts.forefoot = forefoot;
    facts.measured = { drop: 12.2 };
    stops("a lab now disagrees", sp, speed, /lab disagrees/);
    delete facts.measured;
    shows("all as it was", sp, speed);
    // Tenths are how fine the catalog goes. Binary rounding of them is no change.
    Object.assign(facts, { forefoot: 27.9 });
    const tenths = { ...speed, heights: { heel: 36.1, forefoot: 27.9 } };
    shows("tenths", { ...sp, stack: 36.1, drop: 8.2 }, tenths);
    shows("tenths with their rounding", { ...sp, stack: 28.1 + 8, drop: 36.1 - 27.9 }, tenths);
    stops("tenths, one off", { ...sp, stack: 36.2, drop: 8.3 }, tenths, /heights changed/);
    facts.forefoot = forefoot;
  } finally {
    facts.plate = was;
  }
}
const flat = pageShoe("altra-escalante-5");
shows("no drop", flat, fixtures["altra-escalante-5"]);
stops("no drop, and both heights moved together", { ...flat, stack: 25 }, { ...fixtures["altra-escalante-5"] }, /don't add up/);
stops("no drop, reviewed with one", flat, { ...fixtures["altra-escalante-5"], heights: { heel: 28, forefoot: 24 } }, /heights changed/);
// Whatever photo is there, it has to be the one that was traced.
for (const imageUrl of [undefined, "", "https://photos.localhost/shoes/", `https://photos.localhost/shoes/other-${trace.photo.image}`, `https://photos.localhost/shoes/${trace.photo.image}0`, `https://photos.localhost/shoes/${trace.photo.image.split("?")[0]}`])
  stops(`photo ${imageUrl}`, g({ imageUrl }), trace, /no photo|photo changed/);
for (const [what, photo, why] of [
  ["another shoe's photo", { image: "brooks-ghost-17.webp?v=abc" }, /photo/],
  ["a photo without a version", { image: "brooks-ghost-18.webp" }, /photo/],
  ["no fingerprint", { sha256: undefined }, /fingerprint/],
  ["half a fingerprint", { sha256: trace.photo.sha256.slice(1) }, /fingerprint/],
  ["no box", { box: undefined }, /box/],
  ["a box with a hole in it", { box: [null, 850, 490] }, /box/],
  ["a box that is no shoe", { box: [0, 100, 300] }, /box/]
]) stops(`traced: ${what}`, g(photo.image ? { imageUrl: `https://photos.localhost/shoes/${photo.image}` } : {}), e({ photo: { ...trace.photo, ...photo } }), why);
stops("a painted logo", g(), e({ paint: [{ ...area, name: "swoosh" }] }), /logo/);

// ---------- 4. Shoes outside the pilot ----------
is([...rows.keys()].filter((id) => !xrayIds.includes(id) && xrayModel(pageShoe(id))), [], "no other shoe gets an X-ray");
is(xrayEntry("constructor"), undefined, "an id is only looked up among the shoes");

// ---------- 5. A card says yes when, and only when, the page has an X-ray ----------
/** The catalog as the database holds it, with the traced photo where there is one. */
const dbRow = (id, change = {}) => ({ ...rows.get(id), id, item_key: id, image_url: `https://photos.localhost/shoes/${xrayEntry(id)?.photo.image ?? `${id}.webp?v=1`}`, ...change });
/** The page's answer, a grid card's (lib/shoe-catalog.ts, loadShoeCards) and that of a card made from a full shoe. */
const answers = (row) => {
  const shoe = mapDbShoe(row);
  return [xrayModel({ ...shoe, name: displayName(shoe) }) !== null, hasXray(toShoeCard(row)), hasXray(shoeToCard(shoe))];
};
const everyRow = [...rows.keys()].map((id) => dbRow(id));
is(everyRow.filter((row) => new Set(answers(row)).size > 1).map((row) => row.item_key), [], "cards and pages agree on every shoe in the catalog");
is(xrayCardIds(everyRow.map(toShoeCard)).sort(), [...xrayIds].sort(), "the grid's list is the pilot");
is(xrayCardIds([]), [], "no cards, no list");
const ghostRow = (change) => dbRow("brooks-ghost-18", change);
for (const [what, change] of [
  ["no photo", { image_url: null }],
  ["an empty photo", { image_url: "" }],
  ["a new photo", { image_url: "https://photos.localhost/shoes/brooks-ghost-18.webp?v=new" }],
  ["no heel height", { stack: null }],
  ["no drop", { drop: null }],
  ["nothing at all", { stack: null, drop: null, image_url: null, toe_box: null, cushion: null }],
  ["new heights that add up", { stack: 37, drop: 11 }],
  ["heights that don't", { stack: 37 }]
]) is(answers(ghostRow(change)), [false, false, false], `a card and its page with ${what}`);
is(answers(ghostRow({ toe_box: null, cushion: null })), [true, true, true], "a missing toe box or cushion reads as standard on both");
{
  // Photo addresses come whole, from the site's root or bare. The page and the card read them the same way.
  const { image } = xrayEntry("brooks-ghost-18").photo;
  for (const image_url of [`/shoes/${image}`, `shoes/${image}`, image]) is(answers(ghostRow({ image_url })), [true, true, true], `photo at ${image_url}`);
  const facts = shoeSpecs("brooks-ghost-18");
  facts.measured = { drop: 12.2 };
  is(answers(ghostRow()), [false, false, false], "a lab that disagrees stops the card with the page");
  delete facts.measured;
  is(answers(ghostRow()), [true, true, true], "and only then");
}
is(hasXray(toShoeCard(ghostRow()), Date.parse("2026-12-23T23:59:59Z")), false, "the card uses the same clock");
is(xrayCardIds([toShoeCard(ghostRow())], Date.parse("2026-12-23T23:59:59Z")), [], "and so does the list");
is(hasXray(toShoeCard(dbRow("brooks-ghost-17"))), false, "the Ghost 17 has none");
// Blank drop on a shoe with none: its page reads that as 0 mm, a card can't tell and stays quiet. No shoe is like this.
is([...rows.values()].filter((row) => row.drop === null || row.drop === undefined).map((row) => row.item_key), [], "every shoe has a drop");

// ---------- 6. Weights and standings follow the current page ----------
const catalog = [...rows.keys()].map((id) => pageShoe(id));
for (const [id, weight] of [["saucony-endorphin-speed-5", 8.4], ["nike-vaporfly-4", 5.9], ["altra-escalante-5", 9.3]]) {
  is(rows.get(id).weight_mens, weight, `${id}: men's weight`);
  const standing = xrayStanding(pageShoe(id), catalog).weight;
  if (standing) is(standing.value, weight, `${id}: the X-ray uses the page's weight`);
}
for (const id of ids) {
  const shoe = pageShoe(id);
  const standing = xrayStanding(shoe, catalog);
  // Counted again the long way round.
  const measured = [...rows.values()].filter((row) => {
    const specs = shoeSpecs(row.item_key);
    return row.stack && specs?.forefoot && !specs.noInsole && !specs.approx?.includes("stack") && !heightHold(pageShoe(row.item_key));
  });
  is([standing.heel.value, standing.heel.count, standing.heel.below], [shoe.stack, measured.length, measured.filter((row) => row.stack < shoe.stack).length], `${id}: heel standing`);
  is([standing.drop.value, standing.drop.count, standing.drop.below], [shoe.drop, measured.length, measured.filter((row) => row.drop < shoe.drop).length], `${id}: drop standing`);
  const weighed = [...rows.values()].filter((row) => row.weight_mens && shoeSpecs(row.item_key)?.sources.weight && !shoeSpecs(row.item_key).approx?.includes("weight") && !shoeSource(row.item_key)?.sample);
  if (standing.weight) is([standing.weight.value, standing.weight.count, standing.weight.below], [shoe.weightMens, weighed.length, weighed.filter((row) => row.weight_mens < shoe.weightMens).length], `${id}: weight standing`);
}
is(xrayStanding(pageShoe("brooks-ghost-18"), []).heel, null, "no catalog, no standing");

console.log(`Shoe X-Ray: ${checks} checks passed on ${xrayIds.length} shoes and ${Object.keys(fixtures).length} test shoes`);
