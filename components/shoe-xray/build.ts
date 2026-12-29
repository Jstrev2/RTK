import {
  BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  Plane, Shape, ShapeGeometry, SphereGeometry, TubeGeometry, Vector3, type Material, type Texture
} from "three";
import { clamp, cutColor, INSERT_COLOR, INSOLE, INSOLE_COLOR, LENGTH, mix, PLATE, PLATE_COLOR, remember, shoeShape, smooth, type Point, type ShoeShape } from "@/lib/shoe-shape";
import type { XrayPage } from "@/lib/shoe-xray";

/*
 * One shoe as separate layers of three.js meshes. No page, canvas or camera in
 * here, so scripts/xray/test.mjs can measure the real meshes in Node.
 * Every shape comes from shoeShape(), the same one the flat drawing uses.
 */

type Vec = [number, number, number];
/** Colors and surface detail. The side view of the shoe is painted on two textures and laid over it from the side. */
export type Skins = { upper: Texture | null; sole: Texture | null; knit: Texture | null; grain: Texture | null; weave: Texture | null };
export type Layer = { key: string; name: string; note: string; gap: number; anchor: Vector3; group: Group; cut: Group };
export type Shoe = { shape: ShoeShape; group: Group; layers: Layer[]; plane: Plane };

const TAU = Math.PI * 2;
export const VOLT = 0xd4ff2a;
/** The part of the side view the two color textures cover, in mm: x from, y from, width, height. */
export const SIDE_VIEW = [-10, -6, LENGTH + 20, 206] as const;
const fromSide = ([x, y]: Vec): Point => [(x - SIDE_VIEW[0]) / SIDE_VIEW[2], (y - SIDE_VIEW[1]) / SIDE_VIEW[3]];
const vec = (p: Vec) => new Vector3(p[0], p[1], p[2]);
const angle = (t: number) => Math.acos(1 - 2 * clamp(t));

type PatchOptions = { flip?: boolean; loop?: boolean; detail?: [number, number]; fix?: (normal: Float32BufferAttribute, row: number) => void };

/** Even steps from `from` to `to`, with extra ones where the shape bends sharply. */
const turns = (from: number, to: number, count: number, extra: number[]) =>
  [...Array.from({ length: count + 1 }, (_, i) => mix(from, to, i / count)), ...extra.filter((a) => a > from + 1e-4 && a < to - 1e-4)].sort((a, b) => a - b);

/** A grid of points as a surface. */
function patch(nu: number, nv: number, at: (u: number, v: number) => Vec, { flip, loop, detail = [1, 1], fix }: PatchOptions = {}) {
  const position: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const index: number[] = [];
  const row = nv + 1;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const p = at(i / nu, j / nv);
      position.push(...p);
      uv.push(...fromSide(p));
      uv1.push((i / nu) * detail[0], (j / nv) * detail[1]);
      if (i === nu || j === nv) continue;
      const a = i * row + j;
      const b = a + row;
      if (flip) index.push(a, a + 1, b, b, a + 1, b + 1);
      else index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setAttribute("uv1", new Float32BufferAttribute(uv1, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal") as Float32BufferAttribute;
  // Both ends of a loop are the same line on the shoe: give them the same light.
  if (loop)
    for (let j = 0; j <= nv; j++) {
      const b = nu * row + j;
      const n = new Vector3(normal.getX(j) + normal.getX(b), normal.getY(j) + normal.getY(b), normal.getZ(j) + normal.getZ(b)).normalize();
      normal.setXYZ(j, n.x, n.y, n.z);
      normal.setXYZ(b, n.x, n.y, n.z);
    }
  fix?.(normal, row);
  return geometry;
}

const tube = (points: Vec[], radius: number, segments = 40, sides = 8) =>
  new TubeGeometry(new CatmullRomCurve3(points.map(vec), false, "centripetal"), segments, radius, sides, false);

export function buildShoe(model: XrayPage, skins: Skins): Shoe {
  const S = shoeShape(model.shape);
  const c = model.colors;
  const plane = new Plane(new Vector3(0, 0, -1), 1e4);
  const layers: Layer[] = [];

  const material = (color: Color | string, extra: Partial<MeshStandardMaterial> = {}) => {
    const made = new MeshStandardMaterial({ color, roughness: 0.75, side: DoubleSide, clippingPlanes: [plane] });
    return Object.assign(made, extra);
  };
  const layer = (key: string, name: string, note: string, gap: number, anchor: Vec): Layer => {
    const made = { key, name, note, gap, anchor: vec(anchor), group: new Group(), cut: new Group() };
    made.cut.visible = false;
    made.group.add(made.cut);
    layers.push(made);
    return made;
  };
  const add = (to: Layer, geometry: BufferGeometry, look: Material) => {
    const mesh = new Mesh(geometry, look);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.layer = to.key;
    to.group.add(mesh);
    return mesh;
  };
  /** The flat face seen when a layer is cut down the middle: the same outline the page's drawing uses. */
  const face = (to: Layer, outline: Point[], color: Color | string, front = 0, glow = 0.14) => {
    const shape = new Shape();
    outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    const mesh = new Mesh(new ShapeGeometry(shape), new MeshStandardMaterial({ color, roughness: 0.92, side: DoubleSide, emissive: color, emissiveIntensity: glow }));
    // Just in front of the cut itself, or the two flicker through each other.
    mesh.position.z = 0.25 + front;
    mesh.userData.layer = to.key;
    to.cut.add(mesh);
    return mesh;
  };

  type Slab = { inset?: number; soft?: boolean; side: Material; flat: Material; top?: (t: number, b: number) => number; rows?: number; around?: number; lip?: number };
  /** A solid piece between two heights that follows the shoe's outline. */
  const slab = (to: Layer, low: (t: number) => number, high: (t: number) => number, { inset = 0, soft = true, side, flat, top, rows = 18, around = 220, lip = 0 }: Slab) => {
    const out = (t: number, y: number) => inset + (soft ? S.sculpt(t, y) : 0);
    const rim = (height: (t: number) => number) => remember((a) => S.meet(a, height, (y) => out(S.at(a), y))[1]);
    const lowRim = rim(low);
    const highRim = rim(high);
    // Points right where the rubber starts and stops, and at the two places heights are measured.
    const bends = [low, high].flatMap((height) => S.corners.map((t) => S.angleFor(t, height, (y) => out(t, y))));
    const loop = turns(0, TAU, around, [...bends, ...bends.map((a) => TAU - a)]);
    const across = turns(0, Math.PI, 150, bends);
    add(to, patch(loop.length - 1, rows, (u, v) => {
      const a = loop[Math.round(u * (loop.length - 1))] % TAU;
      const t = S.at(a);
      const y = mix(lowRim(a), highRim(a) + lip, v);
      return S.edge(a, y, out(t, y));
    }, { loop: true, detail: [34, 2.4] }), side);
    const lid = (rimAt: (a: number) => number, height: (t: number, b: number) => number, flip: boolean, columns: number) =>
      patch(across.length - 1, columns, (u, v) => {
        const a = across[Math.round(u * (across.length - 1))];
        const t = S.at(a);
        const b = (TAU - a) % TAU;
        const p = S.edge(b, rimAt(b), out(t, rimAt(b)));
        const q = S.edge(a, rimAt(a), out(t, rimAt(a)));
        const x = mix(p[0], q[0], v);
        // Heights belong to where the point really is.
        return [x, height(clamp(x / LENGTH), v * 2 - 1), mix(p[2], q[2], v)];
      }, { flip, detail: [14, 5] });
    add(to, lid(highRim, top ?? high, false, top ? 40 : 12), flat);
    add(to, lid(lowRim, low, true, 12), flat);
  };

  // ---------- rubber ----------
  const longest = S.pads.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  const under = (longest[0] + longest[1]) / 200;
  const outsole = layer("outsole", "Outsole", "The part that touches the road.", 0, S.edge(angle(under), S.ground(under) + 1.5, 0));
  const rubbers = new Map<string, Material>();
  for (const [from, to, , color = c.rubber] of S.pads) {
    if (!rubbers.has(color)) rubbers.set(color, material(color, { roughness: 0.86 }));
    const rubber = rubbers.get(color)!;
    const inside = clamp((from + to) / 200, from / 100 + 1e-4, to / 100 - 1e-4);
    const thick = S.base(inside) - S.ground(inside);
    // Flush with the foam above it, and a hair wider.
    const [a0, a1] = [from, to].map((x) => S.angleFor(x / 100, S.base, (y) => S.sculpt(x / 100, y)));
    const rim = remember((a) => S.meet(a, S.base, (y) => S.sculpt(S.at(a), y) + 0.25));
    const point = (a: number, across: number, up: number): Vec => {
      const p = rim((TAU - a) % TAU);
      const q = rim(a);
      const x = mix(p[0], q[0], across);
      return [x, S.ground(clamp(x / LENGTH)) + up, mix(p[2], q[2], across)];
    };
    const along = turns(a0, a1, Math.max(8, Math.round((to - from) * 1.2)), S.corners.map((t) => S.angleFor(t, S.base, (y) => S.sculpt(t, y))));
    const run = along.length - 1;
    const turn = (u: number) => along[Math.round(u * run)];
    // Two long grooves underneath. Nobody can see the real tread in a side photo.
    const strips = to - from > 8 && from < 88 ? [[0, 0.3], [0.335, 0.665], [0.7, 1]] : [[0, 1]];
    for (const [s0, s1] of strips) {
      add(outsole, patch(run, 8, (u, v) => point(turn(u), mix(s0, s1, v), 0), { flip: true }), rubber);
      add(outsole, patch(run, 8, (u, v) => point(turn(u), mix(s0, s1, v), thick)), rubber);
      add(outsole, patch(run, 1, (u, v) => point(turn(u), s1, v * thick)), rubber);
      add(outsole, patch(run, 1, (u, v) => point(turn(u), s0, v * thick), { flip: true }), rubber);
      add(outsole, patch(8, 1, (u, v) => point(a0, mix(s0, s1, u), v * thick)), rubber);
      add(outsole, patch(8, 1, (u, v) => point(a1, mix(s0, s1, u), v * thick), { flip: true }), rubber);
    }
  }
  S.section.rubber.forEach((outline, i) => face(outsole, outline, new Color(S.pads[i][3] ?? c.rubber).lerp(new Color("#8a8f96"), 0.12)));

  // ---------- foam, and what sits in it ----------
  const foamColor = new Color(c.foam);
  const foamFace = new Color(cutColor(c.foam));
  const wallLook = material(skins.sole ? "#ffffff" : c.foam, { roughness: 0.64, map: skins.sole, bumpMap: skins.grain, bumpScale: 0.4 });
  const foamLook = material(c.foam, { roughness: 0.7, bumpMap: skins.grain, bumpScale: 0.4 });
  let gap = 46;
  if (S.plate) {
    const plate = S.plate;
    const low = layer("foamLow", model.foamBelow, "The foam under the plate.", gap, S.edge(angle(0.5), S.ground(0.5) + 8, 1));
    // Its rim closes the plate's slot, which can't be seen on the real shoe.
    slab(low, S.base, (t) => plate(t) - PLATE, { side: wallLook, flat: foamLook, rows: 12, lip: PLATE * 2 });
    face(low, S.section.foamLow!, foamFace.clone().multiplyScalar(0.86));
    const hard = layer("plate", model.plate, "A stiff sheet through the foam.", (gap += 34), S.edge(angle(0.5), plate(0.5), -6));
    const carbon = /carbon/i.test(model.plate);
    const sheet = material(carbon ? "#ffffff" : "#e6d3ff", { roughness: 0.34, metalness: carbon ? 0.35 : 0, map: null });
    if (carbon && skins.weave) sheet.map = skins.weave;
    slab(hard, (t) => plate(t) - PLATE, (t) => plate(t) + PLATE, { inset: -6, soft: false, side: material(PLATE_COLOR, { roughness: 0.4 }), flat: sheet, rows: 1 });
    // A dark edge, or it disappears in foam of the same color.
    const line = S.section.plate!;
    face(hard, line.map(([x, y], i): Point => [x, y + (i < line.length / 2 ? 0.8 : -0.8)]), "#121212", 0.12, 0);
    face(hard, line, PLATE_COLOR, 0.24, 0.7);
    const top = layer("foam", model.foam, "The foam above the plate.", (gap += 36), S.edge(angle(0.5), S.wall(0.5) - 5, 1));
    slab(top, (t) => plate(t) + PLATE, S.wall, { side: wallLook, flat: foamLook, top: S.bed, rows: 12 });
    face(top, S.section.foam, foamFace);
  } else {
    const foam = layer("foam", model.foam, model.component ? `${model.component} is included in this midsole. Its shape is not shown separately.` : `The foam between your foot and the road.${model.twoFoams ? " Two kinds, drawn as one piece." : ""}`, gap, S.edge(angle(0.5), mix(S.ground(0.5), S.wall(0.5), 0.5), 1));
    slab(foam, S.base, S.wall, { side: wallLook, flat: foamLook, top: S.bed, rows: 26 });
    face(foam, S.section.foam, foamFace);
  }
  if (model.rails) {
    // Molded with the foam, so they move with it and only light up.
    const rails = layer("rails", model.rails, "Raised foam either side of the heel.", gap, S.edge(angle(0.16), S.wall(0.16) - 5, 2));
    const look = material(skins.sole ? "#ffffff" : foamColor.clone().lerp(new Color("#ffffff"), 0.12), { roughness: 0.5, map: skins.sole });
    for (const side of [1, -1])
      add(rails, patch(60, 14, (u, v) => {
        const q = angle(mix(0.04, 0.4, u));
        const a = side > 0 ? q : TAU - q;
        const t = S.at(a);
        const taper = Math.pow(Math.sin(Math.PI * clamp(u * 0.96 + 0.02)), 0.4);
        const y = mix(S.ground(t), S.wall(t), mix(0.72, 0.93, 0.5 + 0.5 * Math.sin(v * TAU) * taper));
        return S.edge(a, y, S.sculpt(t, y) - 0.9 + 1.7 * Math.cos(v * TAU) * taper);
      }, { flip: side < 0 }), look);
  }
  model.shape.inserts?.forEach((part, i) => {
    const color = INSERT_COLOR[part.kind];
    const note = { air: "A sealed air unit inside the foam.", gel: "A gel pad inside the foam.", foam: "A block of a second foam inside the main one.", frame: "Firmer foam set into the softer foam." }[part.kind];
    const span = S.insertSpan(part);
    const made = layer(`insert${i}`, part.name, note, (gap += 30), [LENGTH * mix(span.from, span.to, 0.3), span.high(mix(span.from, span.to, 0.5)), 24]);
    const wide = (t: number) => Math.min(S.half(t, 1), S.half(t, -1)) * (part.kind === "frame" ? 0.88 : 0.74) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs((2 * (t - span.from)) / (span.to - span.from) - 1), 5)), 0.5);
    const look = material(color, { roughness: 0.25 });
    for (const top of [true, false])
      add(made, patch(60, 20, (u, v) => {
        const t = mix(span.from, span.to, u);
        const b = v * 2 - 1;
        const middle = (span.low(t) + span.high(t)) / 2;
        const reach = ((span.high(t) - span.low(t)) / 2) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(b), 6)));
        return [t * LENGTH, middle + (top ? reach : -reach), S.bend(t) + b * wide(t)];
      }, { flip: !top }), look);
    if (part.kind === "frame")
      for (const side of [1, -1])
        add(made, patch(70, 14, (u, v) => {
          const q = angle(mix(0.05, 0.9, u));
          const a = side > 0 ? q : TAU - q;
          const t = S.at(a);
          const taper = Math.pow(Math.sin(Math.PI * clamp(u * 0.98 + 0.01)), 0.3);
          const y = mix(S.base(t), S.wall(t), mix(0.5, 0.9, 0.5 + 0.5 * Math.sin(v * TAU) * taper));
          return S.edge(a, y, -5 + 2.5 * Math.cos(v * TAU) * taper);
        }, { flip: side < 0 }), look);
    face(made, S.section.inserts[i], new Color(color), 0.2, 0.3);
  });

  // ---------- the pad under the foot ----------
  const insole = layer("insole", "Insole", "The thin pad you can pull out.", (gap += 40), S.edge(angle(0.5), S.foot(0.5), -8));
  const padLook = material(INSOLE_COLOR, { bumpMap: skins.knit, bumpScale: 0.3, roughness: 0.9 });
  slab(insole, (t) => S.foot(t) - INSOLE, S.foot, {
    inset: -10, soft: false, rows: 2, side: padLook, flat: padLook,
    top: (t, b) => S.foot(t) + (b < 0 ? 5 * b * b * smooth(0.12, 0.3, t) * (1 - smooth(0.45, 0.62, t)) : 0)
  });
  face(insole, S.section.insole, INSOLE_COLOR, 0.08);

  // ---------- upper ----------
  const upper = layer("upper", "Upper", "What holds your foot. Its shape is traced from the photo.", (gap += 52), S.skin(angle(0.5), 0.45));
  const dark = new Color(c.lining);
  const tone = dark.getHSL({ h: 0, s: 0, l: 0 });
  // Near black, the inside of the cut shoe would be a hole: lift it, in its own color.
  if (tone.l < 0.16) dark.setHSL(tone.h, Math.min(0.35, tone.s) * smooth(0.005, 0.05, tone.l), 0.075);
  const lining = material(dark, { roughness: 0.95 });
  const outer = patch(260, 36, (u, v) => S.skin(u * TAU, v), {
    loop: true, detail: [190, 33],
    // The two sides meet along the top of the toe: one shared upward normal there hides the seam.
    fix: (normal, row) => {
      for (let i = 0; i <= 260; i++) {
        if (S.at((i / 260) * TAU) <= S.throat1 + 0.02) continue;
        const k = i * row + 36;
        const h = Math.hypot(normal.getX(k), normal.getY(k)) || 1;
        normal.setXYZ(k, normal.getX(k) / h, Math.abs(normal.getY(k)) / h, 0);
      }
    }
  });
  // On top of the toe everything runs into one point. Smooth cloth and even light there, or it looks like a pinhole.
  const [knit, spots, light] = [outer.getAttribute("uv1"), outer.getAttribute("position"), outer.getAttribute("normal")];
  const end = vec(S.skin(Math.PI, 1));
  const [spot, one, all] = [new Vector3(), new Vector3(), new Vector3()];
  const near: [number, number][] = [];
  for (let i = 0; i < spots.count; i++) {
    const away = spot.fromBufferAttribute(spots, i).distanceTo(end);
    if (away >= 9) continue;
    near.push([i, away]);
    knit.setXY(i, 0, 0);
    if (away > 4) all.add(one.fromBufferAttribute(light, i));
  }
  all.normalize();
  for (const [i, away] of near) {
    one.copy(all).lerp(spot.fromBufferAttribute(light, i), smooth(1, 9, away)).normalize();
    light.setXYZ(i, one.x, one.y, one.z);
  }
  add(upper, outer, material(skins.upper ? "#ffffff" : c.upper, { map: skins.upper, bumpMap: skins.knit, bumpScale: 1, roughness: 0.82 }));
  const inner = (a: number, v: number): Vec => {
    const p = S.skin(a, v);
    const n = S.normal(a);
    const d = mix(6.5, 2, smooth(0, 0.8, v));
    return [p[0] - n[0] * d, Math.max(p[1] - 0.6, S.foot(S.at(a)) - 3 + v), p[2] - n[1] * d];
  };
  add(upper, patch(180, 18, (u, v) => inner(u * TAU, v * 0.985), { loop: true }), lining);

  // Padded collar, from one side of the laces round the heel to the other.
  const paramAt = (x: number) => {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (S.along(middle) < x) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };
  const collarEnd = angle(paramAt(S.throat0 + 0.015));
  const pad = 3.6;
  add(upper, tube(Array.from({ length: 61 }, (_, i): Vec => {
    const a = (mix(-collarEnd, collarEnd, i / 60) + TAU) % TAU;
    const p = S.skin(a, 1);
    const n = S.normal(a);
    return [p[0] - n[0] * pad * 0.55, p[1] - pad * 0.55, p[2] - n[1] * pad * 0.55];
  }), pad, 150, 12), lining);

  const lace = material(c.lace, { roughness: 0.75 });
  const trim = material(new Color(c.upper).lerp(new Color(c.lace), 0.25), { roughness: 0.7 });
  for (const side of [1, -1])
    add(upper, tube(Array.from({ length: 25 }, (_, i): Vec => {
      const a = angle(paramAt(mix(S.throat0 + 0.01, S.throat1, i / 24)));
      const p = S.skin(side > 0 ? a : TAU - a, 1);
      return [p[0], p[1] - 0.5 - 3 * smooth(20, 24, i), p[2]];
    }), 1.4, 70), trim);
  const tongueLook = material(skins.upper ? "#ffffff" : new Color(c.upper).lerp(new Color(c.lining), 0.35), { map: skins.upper, bumpMap: skins.knit, bumpScale: 0.5, roughness: 0.9 });
  /** Colors the tongue from the strip of it that shows above the side panel in the photo. */
  const fromStrip = (geometry: BufferGeometry) => {
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < position.count; i++) {
      const x = clamp(position.getX(i) / LENGTH, S.crown + 0.006, S.throat1);
      const [low, high] = [S.rimHeight(x) + 1.5, S.top(x) - 1.5];
      uv.setXY(i, ...fromSide([x * LENGTH, high > low ? clamp(position.getY(i), low, high) : (low + high) / 2, 0]));
    }
    return geometry;
  };
  add(upper, fromStrip(patch(60, 18, (u, v) => S.tongue(u, v * 2 - 1), { detail: [24, 14] })), tongueLook);
  add(upper, fromStrip(tube(Array.from({ length: 17 }, (_, i) => S.tongue(0, (i / 8 - 1) * 0.94)), 2.1, 40, 10)), tongueLook);

  const eye = (x: number, side: number): Vec => {
    const a = angle(paramAt(x));
    const p = S.skin(side > 0 ? a : TAU - a, 0.93);
    return [p[0], p[1] + 1, p[2] + side * 0.8];
  };
  const strap = (p: Vec, q: Vec, lift: number) => {
    // Both ends go down through the eyelets, out of sight.
    const under = (end: Vec): Vec => [end[0], end[1] - 1.8, end[2] - Math.sign(end[2]) * 1.4];
    const points: Vec[] = [under(p), p];
    // Over the tongue, however high it stands.
    for (const w of [0.12, 0.3, 0.5, 0.7, 0.88]) {
      const [x, y, z] = [0, 1, 2].map((i) => mix(p[i], q[i], w));
      points.push([x, Math.max(y + 1, S.tongueAt(x, z) + lift), z]);
    }
    points.push(q, under(q));
    add(upper, tube(points, 1.5, 36), lace);
  };
  const first = Math.max(S.crown, S.throat0) + 0.035;
  const rows = Array.from({ length: 6 }, (_, i) => mix(first, S.throat1 - 0.025, i / 5));
  rows.forEach((x, i) => {
    strap(eye(x, 1), eye(x, -1), 1.7);
    if (i === rows.length - 1) return;
    strap(eye(x, 1), eye(rows[i + 1], -1), 2.9);
    strap(eye(x, -1), eye(rows[i + 1], 1), 3.6);
  });
  const knot = [first * LENGTH, S.tongueAt(first * LENGTH, 0)];
  const ky = knot[1] + 3.4;
  for (const side of [1, -1]) {
    add(upper, tube([[knot[0], ky, 0], [knot[0] + 9, ky + 2, side * 14], [knot[0] + 23, ky - 6, side * 29], [knot[0] + 24, ky - 11, side * 27], [knot[0] + 10, ky - 3, side * 12], [knot[0] + 1, ky - 0.5, 0]], 1.4, 50), lace);
    add(upper, tube([[knot[0], ky, 0], [knot[0] + 13, ky - 2, side * 9], [knot[0] + 33, ky - 15, side * 22], [knot[0] + 41, ky - 25, side * 30]], 1.3, 34), lace);
    const tip = new SphereGeometry(1.5, 10, 8);
    tip.translate(knot[0] + 41, ky - 25, side * 30);
    add(upper, tip, lace);
  }
  const bow = new SphereGeometry(3.4, 14, 10);
  bow.scale(1.2, 0.8, 1.1);
  bow.translate(knot[0] + 1, ky - 0.5, 0);
  add(upper, bow, lace);
  for (const tab of model.tabs)
    add(upper, tube(tab.p.map(([x, y]): Vec => [(x / 100) * LENGTH, (y / 100) * LENGTH, 0]), Math.min(2.4, (tab.w / 200) * LENGTH), 40), material(tab.c));

  const cutUpper = new Color(c.upper).lerp(new Color("#b9bec6"), 0.45);
  face(upper, S.section.upperHeel, cutUpper);
  face(upper, S.section.upperToe, cutUpper);

  const group = new Group();
  for (const each of layers) group.add(each.group);
  group.position.x = -LENGTH / 2;
  return { shape: S, group, layers, plane };
}
