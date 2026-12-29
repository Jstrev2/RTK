/*
 * The shape of one shoe as plain maths: no three.js, no DOM, no data files.
 * The flat drawing on the shoe page and the 3D viewer are both made from
 * shoeShape(), so they can't disagree.
 *
 * To scale: heel height, forefoot height and drop, on a shoe LENGTH mm long.
 * Traced from the product photo: the outside edge and the line where the foam
 * meets the upper. Illustrative: width, and everything hidden inside.
 *
 * Units are millimetres. x runs from the heel (0) to the toe (LENGTH), y is up
 * from the ground and +z is the outer side. `t` is x as a share of the length.
 * Traces are in percent of the shoe's length, in the order the pencil goes.
 */

export const LENGTH = 305;
/** Where heel and forefoot height are drawn, as shares of the outside length: 12% and 75%, the points World Athletics measures at. */
export const HEEL_AT = 0.12;
export const FOREFOOT_AT = 0.75;
const MEASURED = [HEEL_AT * LENGTH, FOREFOOT_AT * LENGTH];
/** Thickness of the pad under the foot, and half the thickness of a plate, in mm. Illustrative. */
export const INSOLE = 4.6;
export const PLATE = 0.8;

export type Point = [number, number];

export type Trace = {
  /** Outside edge of the upper: from the foam at the heel, up, over the collar, tongue and laces, to the foam at the toe. */
  upper: Point[];
  /** Outside edge of the sole: on from the toe, along the ground and back up to the foam at the heel. */
  sole: Point[];
  /** Where foam meets upper, heel to toe. */
  wall: Point[];
  /** Top edge of the side panel under the tongue and laces, from the collar to the last eyelet. */
  throat: Point[];
};

/** A color area or line read off the photo. Never a logo or a word. */
export type Paint = {
  on: "upper" | "sole";
  c: string;
  p: Point[];
  /** Set for a line: its thickness in percent. Without it the points close into an area. */
  w?: number;
  /** Fades to this color, from the first two numbers of `g` to the last two. */
  c2?: string;
  g?: [number, number, number, number];
  /** Corners stay sharp. */
  hard?: true;
  /** Only for the flat drawing: laces, which the 3D shoe has as real ones. */
  flat?: true;
};

/** From, to and thickness, in percent, and the color when it isn't the main rubber color. */
export type Pad = [number, number, number?, string?];
export type ShoeColors = { upper: string; lining: string; lace: string; foam: string; rubber: string };

/**
 * A separate piece inside the foam: a gel pad, an air unit, a block of another
 * foam, or a frame (firmer rails along both sides joined by a bar, and the cut
 * goes through the bar). From heel to toe in percent, how high in the foam it
 * sits (0 to 1) and how thick it is in mm.
 */
export type Insert = { name: string; kind: "gel" | "air" | "foam" | "frame"; from: number; to: number; at: number; thick: number };
export const INSERT_COLOR: Record<Insert["kind"], string> = { gel: "#5ee0c8", air: "#8fd3ff", foam: "#f2b36b", frame: "#8ea6cc" };

export const INSOLE_COLOR = "#9aa0a8";
/** Not a color any foam here has, nor one that marks a measurement. */
export const PLATE_COLOR = "#b56bff";
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** One color part of the way to another. */
export const blend = (from: string, to: string, t: number) => {
  const end = channels(to);
  return `#${channels(from).map((v, i) => Math.round(mix(v, end[i], t)).toString(16).padStart(2, "0")).join("")}`;
};
/** The color of a cut surface. Black foam and rubber are shown as gray, or nobody could see where they end. */
export function cutColor(hex: string) {
  const [r, g, b] = channels(hex);
  const lift = 1 - smooth(50, 110, (r * 2 + g * 5 + b) / 8);
  return blend(hex, "#646970", lift * 0.85);
}

export type ShapeInput = {
  heel: number;
  forefoot: number;
  trace: Trace;
  /** Stretches of rubber on the ground, heel to toe. */
  pads: Pad[];
  toeBox?: string;
  cushion?: string;
  /** A full-length plate sits between two layers of foam. */
  plate?: boolean;
  inserts?: Insert[];
};

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mm = (percent: number) => (percent / 100) * LENGTH;

/** Monotone cubic through [t, value] points: it never overshoots between two traced points. */
export function curve(points: Point[]): (t: number) => number {
  const n = points.length;
  if (n === 1) return () => points[0][1];
  const x = points.map((p) => p[0]);
  const y = points.map((p) => p[1]);
  const d = Array.from({ length: n - 1 }, (_, i) => (y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  const m = points.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return (t) => {
    if (t <= x[0]) return y[0];
    if (t >= x[n - 1]) return y[n - 1];
    let i = 0;
    while (t > x[i + 1]) i++;
    const h = x[i + 1] - x[i];
    const s = (t - x[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * y[i] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * y[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}

/** Keeps the points whose first number keeps rising, so they can be a curve. */
const rising = (points: Point[]): Point[] => {
  const out: Point[] = [];
  for (const p of points) if (!out.length || p[0] > out[out.length - 1][0] + 1e-6) out.push(p);
  return out;
};
/** Remembers answers: a surface asks for the same angle once per row. */
export const remember = <T>(f: (a: number) => T) => {
  const known = new Map<number, T>();
  return (a: number): T => {
    let value = known.get(a);
    if (value === undefined) known.set(a, (value = f(a)));
    return value;
  };
};
const swap = (points: Point[]): Point[] => points.map(([x, y]) => [y, x]);
const indexOf = (points: Point[], better: (a: Point, b: Point) => boolean) =>
  points.reduce((best, p, i) => (better(p, points[best]) ? i : best), 0);

/**
 * Cuts the two traced outlines into curves: what lies on the ground, what
 * stands up at the heel and the toe, and the upper's top line between them.
 */
function outlines(trace: Trace) {
  const { upper, sole } = trace;
  const tip = indexOf(sole, (a, b) => a[0] > b[0]);
  const back = indexOf(sole, (a, b) => a[0] < b[0]);
  // Along the ground, heel to toe.
  const under = sole.slice(tip, back + 1).reverse();
  const slope = (i: number) => Math.abs((under[i + 1][1] - under[i][1]) / (under[i + 1][0] - under[i][0] || 1e-6));
  // The heel and toe turn up into a wall where the outline gets steeper than 45 degrees.
  let first = 0;
  while (first < under.length - 2 && under[first][0] < 15 && slope(first) > 1) first++;
  let last = under.length - 1;
  while (last > first + 1 && under[last][0] > 85 && slope(last - 1) > 1) last--;
  const ground = rising(under.slice(first, last + 1));
  const heel = rising(swap([...under.slice(0, first + 1).reverse(), ...sole.slice(back + 1)]));
  const toe = rising(swap([...under.slice(last), ...sole.slice(0, tip).reverse()]));

  const peak = indexOf(upper, (a, b) => a[0] < 22 && (b[0] >= 22 || a[1] > b[1]));
  let nose = upper.length - 1;
  const drop = (i: number) => (upper[i - 1][1] - upper[i][1]) / Math.max(1e-6, upper[i][0] - upper[i - 1][0]);
  while (nose > peak + 2 && upper[nose][0] > 85 && (upper[nose][0] <= upper[nose - 1][0] || drop(nose) > 1)) nose--;
  return {
    ground,
    heel,
    toe,
    top: rising(upper.slice(peak, nose + 1)),
    back: rising(swap(upper.slice(0, peak + 1))),
    nose: rising(swap(upper.slice(nose).reverse())),
    peak: upper[peak]
  };
}

const FIT: Record<string, number> = { narrow: 0.95, standard: 1, wide: 1.05, extra_wide: 1.09 };

/** Unscaled profiles have no measured footbed. Tuck the illustrative insole
 * inside the visible sidewall, using just the traced outline for its shape.
 * These dimensions are mesh coordinates only and must never be labeled. */
export function profileHeights(trace: Trace) {
  const wall = curve(rising(trace.wall));
  const floor = curve(rising([...trace.sole].reverse()));
  const depth = (x: number) => Math.round(mm(wall(x) - floor(x)) * 0.8);
  return { heel: depth(100 * HEEL_AT), forefoot: depth(100 * FOREFOOT_AT) };
}

export type ShoeShape = ReturnType<typeof shoeShape>;

/** Everything either drawing needs to know about one shoe. */
export function shoeShape(input: ShapeInput) {
  const { heel, forefoot: fore, trace } = input;
  const cut = outlines(trace);
  const inMm = (points: Point[]): Point[] => points.map(([a, b]) => [a / 100, mm(b)]);
  const ground = curve(inMm(cut.ground));
  const wall = curve(inMm(rising(trace.wall)));
  const top = curve(inMm(cut.top));
  // Heights to distances from the traced ends, both in mm.
  const across = (points: Point[]) => curve(points.map(([y, x]) => [mm(y), mm(x)]));
  const heelEdge = across(cut.heel);
  const toeEdge = across(cut.toe);
  const backEdge = across(cut.back);
  const noseEdge = across(cut.nose);

  const wall0 = trace.wall[0][0] / 100;
  const wall1 = trace.wall[trace.wall.length - 1][0] / 100;

  const heelTop = wall(wall0);
  const toeTop = wall(wall1);

  /** Gaps up to this wide, in percent, are grooves in the rubber. In wider ones the foam reaches the ground. */
  const GROOVE = 3;
  const RAMP = 1.2;
  // A groove right at a measuring point is closed, so heights are always taken from the sole itself.
  const pads = input.pads.reduce<[number, number, number, string?][]>((list, [a, b, thick = 1.1, color]) => {
    const before = list[list.length - 1];
    if (before && a - before[1] <= GROOVE && [HEEL_AT, FOREFOOT_AT].some((t) => t * 100 > before[1] - 0.8 && t * 100 < a + 0.8)) before[1] = b;
    else list.push([a, b, thick, color]);
    return list;
  }, []);
  const padAt = (t: number) => {
    const x = t * 100;
    const next = pads.findIndex((pad) => x <= pad[1]);
    const pad = pads[next];
    if (pad && x >= pad[0]) return mm(pad[2]);
    const before = pads[next < 0 ? pads.length - 1 : next - 1];
    if (pad && before && pad[0] - before[1] <= GROOVE) return mm(Math.min(pad[2], before[2]));
    if (!before && pad && pad[0] <= GROOVE + 1) return mm(pad[2]);
    if (!pad && before && before[1] >= 99 - GROOVE) return mm(before[2]);
    // The foam comes down to the ground beside a pad's end.
    return Math.max(before ? mm(before[2]) * (1 - smooth(0, RAMP, x - before[1])) : 0, pad ? mm(pad[2]) * (1 - smooth(0, RAMP, pad[0] - x)) : 0);
  };
  /** Where the foam's underside bends sharply, and the two measuring points, so both drawings put points there. */
  const corners = [HEEL_AT, FOREFOOT_AT, ...pads.flatMap(([a, b]) => [a - RAMP, a - RAMP / 2, a, b, b + RAMP / 2, b + RAMP].map((x) => x / 100)).filter((t) => t > 0 && t < 1)];
  /** Underside of the foam: on the rubber where there is rubber. */
  const base = (t: number) => ground(t) + padAt(t);

  // Where the foot sits: exactly `heel` above the sole at the heel point and
  // `forefoot` at the forefoot point. In between it follows the sole.
  const foot = curve([
    [0, ground(0) + Math.min(heel + 3, Math.max(heel * 0.75, wall(wall0) - ground(0) - 3))],
    [HEEL_AT, ground(HEEL_AT) + heel],
    [0.32, ground(0.32) + mix(heel, fore, 0.18)],
    [0.52, ground(0.52) + mix(heel, fore, 0.56)],
    [FOREFOOT_AT, ground(FOREFOOT_AT) + fore],
    [0.88, Math.min(ground(0.88) + fore * 0.86, wall(0.88) - 3)],
    [1, Math.min(ground(0.97) + fore * 0.74, wall(0.95) - 3)]
  ]);

  // Illustrative: a plate lies high under the heel and low under the ball of the foot.
  const plate = input.plate
    ? curve(
        ([[0.02, 0.6], [0.14, 0.6], [0.3, 0.52], [0.45, 0.36], [0.6, 0.26], [0.75, 0.27], [0.88, 0.38], [0.94, 0.46], [0.98, 0.55]] as Point[]).map(([t, k]) => {
          const low = base(t) + 3;
          return [t, mix(low, Math.max(low + 2, Math.min(foot(t), wall(t)) - INSOLE - 3), k)];
        })
      )
    : null;

  // Seen from above. Photos are side views, so width comes from the toe-box rating.
  const fit = FIT[input.toeBox ?? "standard"] ?? 1;
  const flare = input.cushion === "maximum" ? 3 : 0;
  const lateral = curve([[0, 40], [0.12, 42], [0.3, 41], [0.42, 43], [0.6, 53], [0.72, 55], [0.84, 50], [0.94, 42], [1, 36]]);
  const medial = curve([[0, 40], [0.12, 41], [0.3, 37], [0.42, 36], [0.55, 43], [0.7, 52], [0.82, 53], [0.92, 47], [1, 40]]);
  const bend = curve([[0, 0], [0.5, 0], [0.8, -1.5], [1, -4]]);
  const blunt = input.toeBox === "narrow" ? 1.95 : fit > 1 ? 2.45 : 2.2;
  const cap = (t: number) =>
    t < 0.16
      ? Math.pow(Math.max(0, 1 - Math.pow((0.16 - t) / 0.16, 2.05)), 1 / 2.05)
      : t > 0.76
        ? Math.pow(Math.max(0, 1 - Math.pow((t - 0.76) / 0.24, blunt)), 1 / blunt)
        : 1;
  const half = (t: number, side: number) => ((side > 0 ? lateral : medial)(t) + flare) * mix(1, fit, smooth(0.45, 0.7, t)) * cap(t);

  // One closed loop round the shoe: a = 0 heel, a = PI toe, back along the inside.
  const at = (a: number) => (1 - Math.cos(a)) / 2;
  const sideOf = (a: number) => (a <= Math.PI ? 1 : -1);
  const flat = remember((a): Point => {
    const t = at(a);
    const s = sideOf(a);
    return [t * LENGTH, bend(t) + s * half(t, s)];
  });
  const TAU = Math.PI * 2;
  const normal = remember((a): Point => {
    const e = 0.012;
    const p = flat((a - e + TAU) % TAU);
    const q = flat((a + e) % TAU);
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const n = Math.hypot(dx, dz) || 1;
    return [-dz / n, dx / n];
  });
  const atHeel = (t: number) => 1 - smooth(0.0, 0.2, t);
  const atToe = (t: number) => smooth(0.82, 1, t);

  /** How far the sole's edge stands in from the outline at height y, as traced at the heel and the toe. */
  const tuck = (t: number, y: number) => atHeel(t) * heelEdge(y) + atToe(t) * (LENGTH - toeEdge(y));
  /** A point on the sole's edge at angle a and height y, pushed out (or in) by `o` mm. */
  const edge = (a: number, y: number, o = 0): [number, number, number] => {
    const p = flat(a);
    const n = normal(a);
    const d = o - tuck(at(a), y);
    return [p[0] + n[0] * d, y, p[1] + n[1] * d];
  };
  /**
   * Where the side of the shoe at angle a meets a surface: at the surface's height right there. The outline above can stand
   * further out at the heel and the toe, where the surface is higher.
   */
  const meet = (a: number, height: (t: number) => number, o: (y: number) => number = () => 0): [number, number, number] => {
    let y = height(at(a));
    for (let i = 0; i < 20; i++) {
      const next = height(clamp(edge(a, y, o(y))[0] / LENGTH));
      if (Math.abs(next - y) < 0.005) break;
      y = mix(y, next, 0.6);
    }
    return edge(a, y, o(y));
  };
  /** The angle at which the side meets a surface t along the shoe. */
  const angleFor = (t: number, height: (t: number) => number, o?: (y: number) => number) => {
    let [low, high] = [0, Math.PI];
    for (let i = 0; i < 26; i++) {
      const middle = (low + high) / 2;
      if (meet(middle, height, o)[0] < t * LENGTH) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };
  // The foam rim the upper stands inside.
  const ledgeHeel = clamp(backEdge(wall(wall0)) - heelEdge(wall(wall0)), 1.5, 26);
  const ledgeToe = clamp(toeEdge(wall(wall1)) - noseEdge(wall(wall1)), 1.5, 16);
  const ledge = (t: number) => mix(mix(4.5, ledgeHeel, atHeel(t)), ledgeToe, atToe(t));

  /** A soft belly on the sidewall, so light rolls over it. */
  const sculpt = (t: number, y: number) => {
    const g = clamp((y - ground(t)) / Math.max(4, wall(t) - ground(t)));
    return -2.4 + 3.4 * Math.pow(Math.sin(Math.PI * clamp(g * 0.9 + 0.05)), 0.7);
  };

  /** Foam top: a rim that cups the upper, then down to the footbed. `b` runs from -1 to 1 across the shoe. */
  const bed = (t: number, b: number) => {
    const d = Math.min((1 - Math.abs(b)) * half(t, b || 1), t * LENGTH, (1 - t) * LENGTH) - ledge(t);
    return mix(wall(t), Math.min(foot(t), wall(t) + 2) - INSOLE, smooth(0, 9, d));
  };

  // Upper: the outside edge, then the side panel's own edge where the tongue and laces stand above it.
  const throat = curve(inMm(rising(trace.throat)));
  const throat0 = trace.throat[0][0] / 100;
  const throat1 = trace.throat[trace.throat.length - 1][0] / 100;
  const peak = cut.peak[0] / 100;
  // It runs up into the top line where the laces end, without a step.
  // Just before the laces the top line may already climb the back of the tongue: the collar stays below that.
  const rimHeight = (x: number) => {
    if (x >= throat1 || x < throat0 - 0.06) return top(x);
    if (x < throat0) return Math.min(top(x), throat(throat0));
    return mix(Math.min(throat(x), top(x)), top(x), smooth(throat1 - 0.05, throat1, x));
  };
  // Highest point of the tongue.
  let crown = throat0;
  for (let x = throat0; x < throat0 + 0.2; x += 0.004) if (top(x) > top(crown) + 0.05) crown = x;

  /** The tongue under the laces: the traced top line without the laces' bumps. */
  const vamp = (x: number) => {
    const under = smooth(crown + 0.01, crown + 0.06, x) * (1 - smooth(throat1 - 0.04, throat1 + 0.02, x));
    if (!under) return top(x);
    let sum = 0;
    for (let i = -4; i <= 4; i++) sum += top(clamp(x + i * 0.011, crown, 1));
    return mix(top(x), sum / 9 - 2.6, under);
  };

  const gap = curve([
    [0, 24],
    [0.1, 29],
    [0.2, 30],
    [Math.max(0.24, throat0 - 0.03), 27],
    [throat0 + 0.06, 18],
    [mix(throat0, throat1, 0.5), 13],
    [mix(throat0, throat1, 0.85), 8],
    [throat1 + 0.012, 0],
    [1.01, 0]
  ]);
  const along = curve([
    [0, peak],
    [0.05, peak + 0.024],
    [0.1, peak + 0.06],
    [0.16, peak + 0.1],
    [0.22, Math.max(0.2, peak + 0.14)],
    [0.36, 0.36],
    [0.7, 0.69],
    [0.86, 0.84],
    [1, cut.top[cut.top.length - 1][0] / 100 - 0.005]
  ]);
  const rimPoint = (a: number): [number, number, number] => {
    const t = at(a);
    const s = sideOf(a);
    const x = along(t);
    return [x * LENGTH, rimHeight(x), bend(x) + s * gap(x) * (t < 0.16 ? cap(t) : 1)];
  };
  /** Height of the foam's rim. */
  const rimY = remember((a) => meet(a, wall)[1]);
  const rawSkin = (a: number, v: number): [number, number, number] => {
    const t = at(a);
    const flatPoint = flat(a);
    const n = normal(a);
    // Far enough inside the rim that its belly doesn't hang over the foam.
    const stand = Math.max(3, ledge(t));
    const belly = Math.min(5, stand - 0.5);
    const inset = stand + tuck(t, rimY(a));
    // At the heel the hem sits inside the rim, further along than the rim's own edge: go below the foam at both.
    const y0 = mix(rimY(a), Math.min(rimY(a), wall(t + inset / LENGTH), wall(t + 0.05)), atHeel(t)) - 5;
    const p = [flatPoint[0] - n[0] * inset, y0, flatPoint[1] - n[1] * inset];
    const q = rimPoint(a);
    const h = q[1] - p[1];
    const open = 1 - smooth(throat0 - 0.06, throat0 + 0.08, t);
    const p1 = [p[0] + n[0] * belly, p[1] + h * 0.5, p[2] + n[1] * belly];
    const r1 = [mix(q[0], p[0], 0.62), q[1] - h * 0.02, mix(q[2], p[2], 0.62)];
    const r2 = [q[0] + n[0] * 3, q[1] - h * 0.36, q[2] + n[1] * 3];
    const u = 1 - v;
    return [0, 1, 2].map((i) => u * u * u * p[i] + 3 * u * u * v * p1[i] + 3 * u * v * v * mix(r1[i], r2[i], open) + v * v * v * q[i]) as [number, number, number];
  };
  /** Outer skin of the upper: v = 0 tucked into the foam, v = 1 at the collar or laces. The ends follow the traced heel and toe. */
  const skin = (a: number, v: number): [number, number, number] => {
    const p = rawSkin(a, v);
    const turn = Math.cos(a);
    const w = turn > 0 ? smooth(0.55, 1, turn) : smooth(0.6, 1, -turn);
    if (w > 0) {
      const end = rawSkin(turn > 0 ? 0 : Math.PI, v);
      // Down inside the foam it stays inside.
      const want =
        turn > 0
          ? Math.max(backEdge(end[1]), heelEdge(Math.min(end[1], heelTop)) + 1.5 - 2 * Math.max(0, end[1] - heelTop))
          : Math.min(Math.max(noseEdge(end[1]), end[0] - 4 * v), toeEdge(Math.min(end[1], toeTop)) - 1.5 + 2 * Math.max(0, end[1] - toeTop));
      p[0] += (want - end[0]) * w;
    }
    return p;
  };
  /** The tongue, from its lip (u = 0) to just past where the sides meet (u = 1), or a sliver of the inside shows there. */
  const tongueEnd = throat1 + 0.022;
  const tongue = (u: number, b: number): [number, number, number] => {
    const start = mix(crown - 0.004, throat0 - 0.012, b * b);
    const x = mix(start, tongueEnd, u);
    const lip = 1 - smooth(0, 0.22, u);
    const w = Math.max(3, gap(x)) + 5;
    // Its far end goes under the upper.
    const middle = vamp(Math.max(x, crown)) - mix(2.4, 0.6, lip) - 1.6 * smooth(0.84, 1, u);
    const edgeY = rimHeight(clamp(x, throat0 - 0.012, throat1)) - 2;
    return [x * LENGTH, mix(middle, Math.min(middle, edgeY), Math.pow(Math.abs(b), 2.2)), bend(x) + b * w * mix(1, 0.92, lip)];
  };

  /** Height of the tongue at a place seen from above. */
  const tongueAt = (x: number, z: number) => {
    const t = x / LENGTH;
    const b = clamp((z - bend(t)) / (Math.max(3, gap(t)) + 5), -1, 1);
    const start = mix(crown - 0.004, throat0 - 0.012, b * b);
    return tongue(clamp((t - start) / (tongueEnd - start)), b)[1];
  };

  // ---------- the cut down the middle: what both drawings show ----------
  const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n));
  const xHeel = heelEdge(heelTop) / LENGTH;
  const xToe = toeEdge(toeTop) / LENGTH;
  const cutBed = (t: number) => {
    const d = Math.min(t * LENGTH - heelEdge(heelTop) - ledgeHeel, toeEdge(toeTop) - ledgeToe - t * LENGTH);
    return mix(wall(clamp(t, wall0, wall1)), foot(t) - INSOLE, smooth(0, 9, d));
  };
  const t0 = heelEdge(ground(0)) / LENGTH;
  const t1 = toeEdge(ground(1)) / LENGTH;
  /** Points down the heel or up the toe between two heights. */
  const standing = (edgeOf: (y: number) => number, from: number, to: number): Point[] => steps(from, to, 14).map((y) => [edgeOf(y), y]);
  // Always with a point right where a height is measured.
  const lineOf = (f: (t: number) => number, from: number, to: number, n = 90): Point[] =>
    [...steps(from, to, n), ...[HEEL_AT, FOREFOOT_AT].filter((t) => t > from && t < to)].sort((p, q) => p - q).map((t) => [t * LENGTH, f(t)]);
  /** The foam between two heights, as one closed outline. */
  const foamBetween = (low: ((t: number) => number) | null, high: ((t: number) => number) | null): Point[] => {
    const l = low ?? base;
    const h = high ?? cutBed;
    const a = high ? Math.max(t0, 0.004) : xHeel;
    const b = high ? Math.min(t1, 0.996) : xToe;
    const la = low ? Math.max(t0, 0.004) : t0;
    const lb = low ? Math.min(t1, 0.996) : t1;
    // The rubber's ends step the foam's underside, so sample either side of each, and right where a height is measured.
    const under = low ? [] : [...corners, HEEL_AT, FOREFOOT_AT].filter((t) => t > la && t < lb);
    const bottom = [...steps(la, lb, 110), ...under].sort((x, y) => y - x).map((t): Point => [t * LENGTH, l(t)]);
    return [...standing(heelEdge, l(la), h(a)), ...lineOf(h, a, b, 150), ...standing(toeEdge, h(b), l(lb)), ...bottom];
  };
  const layered = plate ? { low: (t: number) => plate(t) - PLATE, high: (t: number) => plate(t) + PLATE } : null;
  // The insole ends where the foam has come down to its underside, and inside the sole's edge at that height.
  const insoleEnd = (edgeOf: (y: number) => number, from: number, inward: number) => {
    let x = from;
    for (let i = 0; i < 40; i++, x += inward) {
      const underside = foot(x / LENGTH) - INSOLE;
      // A steep rocker can meet the insole before the vertical toe wall does.
      if ((edgeOf(underside) + inward * 5 - x) * inward <= 0 && underside >= base(x / LENGTH) + 1) break;
    }
    return x / LENGTH;
  };
  const insole0 = insoleEnd(heelEdge, heelEdge(heelTop) + ledgeHeel + 7, 1);
  const insole1 = insoleEnd(toeEdge, toeEdge(toeTop) - ledgeToe - 7, -1);
  const band = (low: (t: number) => number, high: (t: number) => number, from: number, to: number, n = 90): Point[] => [...lineOf(high, from, to, n), ...lineOf(low, from, to, n).reverse()];
  /** A strip of the upper where the cut goes through it, `thick` mm deep on the inside of a line. */
  const strip = (outer: Point[], thick: (i: number) => number): Point[] => {
    const inner = outer.map((p, i): Point => {
      const a = outer[Math.max(0, i - 1)];
      const b = outer[Math.min(outer.length - 1, i + 1)];
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] + ((b[1] - a[1]) / n) * thick(i), p[1] - ((b[0] - a[0]) / n) * thick(i)];
    });
    return [...outer, ...inner.reverse()];
  };
  const collarTop = mm(cut.peak[1]);
  const heelLine = steps(heelTop - 3, collarTop, 26).map((y): Point => [backEdge(y), y]);
  const noseStart = cut.top[cut.top.length - 1];
  const toeLine: Point[] = [
    ...steps(crown, noseStart[0] / 100, 90).map((t): Point => [t * LENGTH, vamp(t)]),
    ...steps(mm(noseStart[1]), toeTop - 3, 20).slice(1).map((y): Point => [noseEdge(y), y])
  ];
  const section = {
    upperHeel: strip(heelLine, (i) => 3 + 3.5 * Math.sin((Math.PI * i) / 26)),
    upperToe: strip(toeLine, (i) => mix(4.5, 3, smooth(40, 75, i))),
    /** All the foam when there is no plate, otherwise the part above it. */
    foam: foamBetween(layered?.high ?? null, null),
    foamLow: layered ? foamBetween(null, layered.low) : null,
    // It stops short of the foam's own edge at both ends.
    plate: plate && layered ? band(layered.low, layered.high, Math.max(0.035, (heelEdge(plate(0.035)) + 4) / LENGTH), Math.min(0.965, (toeEdge(plate(0.965)) - 4) / LENGTH)) : null,
    insole: band((t) => foot(t) - INSOLE, foot, insole0, insole1, 120),
    /** The space above the footbed, up to the foam's rim on the far side. */
    hollow: band(foot, (t) => Math.max(wall(t), foot(t)), insole0, insole1, 80),
    rubber: pads.map(([a, b]) => {
      const [from, to] = [Math.max(a / 100, t0), Math.min(b / 100, t1)];
      const along = [...steps(from, to, Math.max(8, Math.round(b - a))), ...[HEEL_AT, FOREFOOT_AT].filter((t) => t > from && t < to)].sort((p, q) => p - q);
      const line = (f: (t: number) => number): Point[] => along.map((t) => [t * LENGTH, f(t)]);
      return [...line((t) => Math.min(base(clamp(t, a / 100, b / 100)), wall(t))), ...line(ground).reverse()];
    }),
    inserts: (input.inserts ?? []).map((part) => insertBand(part))
  };
  function insertSpan(part: Insert) {
    const from = part.from / 100;
    const to = part.to / 100;
    const middle = (t: number) => mix(base(t) + 3, foot(t) - INSOLE - 2, part.at);
    // Rounded ends, and never through the insole or the rubber.
    const reach = (t: number) => (part.thick / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs((2 * (t - from)) / (to - from) - 1), 6)), 0.5);
    return {
      from,
      to,
      low: (t: number) => Math.max(base(t) + 1.5, middle(t) - reach(t)),
      high: (t: number) => Math.min(foot(t) - INSOLE - 1, middle(t) + reach(t))
    };
  }
  function insertBand(part: Insert) {
    const s = insertSpan(part);
    return band(s.low, s.high, s.from, s.to, 50);
  }

  /** The two measured heights and the drop between them, as lines on the cut. */
  const measure = {
    /** The heel's height carried forward to the forefoot point: from here down to the footbed is the drop. */
    level: ground(FOREFOOT_AT) + heel,
    heel: { x: HEEL_AT * LENGTH, low: ground(HEEL_AT), high: ground(HEEL_AT) + heel },
    forefoot: { x: FOREFOOT_AT * LENGTH, low: ground(FOREFOOT_AT), high: ground(FOREFOOT_AT) + fore }
  };

  return {
    input, heel, fore, pads, corners, ground, wall, top, foot, base, plate, bend, half, at, sideOf, flat, normal, edge, meet, angleFor, tuck, ledge, sculpt, bed, cutBed,
    rimPoint, rimHeight, skin, collarTop, heelTop, toeTop, tongue, tongueAt, gap, along, peak, crown, throat0, throat1, section, measure, insertSpan,
    /** Where the sole's edge is at a height, at the heel and at the toe. */
    insideHeel: heelEdge, insideToe: toeEdge,
    /** Highest point of the shoe, to a tenth: drawings count down from it in tenths, and heights must not shift by the rounding. */
    height: Math.round(Math.max(...trace.upper.map((p) => mm(p[1]))) * 10) / 10
  };
}

/** The same line with the points left out that don't move it by more than `within` mm. Points where a height is measured stay. */
export function thin(points: Point[], within = 0.05): Point[] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = [points[i][0] - a[0], points[i][1] - a[1]];
    const off = long < 1e-6 ? Math.hypot(x, y) : Math.abs(x * dy - y * dx) / long;
    if (off > far) [far, at] = [off, i];
  }
  if (far <= within) at = points.findIndex(([x], i) => i > 0 && i < points.length - 1 && MEASURED.includes(x));
  return at < 1 ? [a, b] : [...thin(points.slice(0, at + 1), within).slice(0, -1), ...thin(points.slice(at), within)];
}

/** Closed outline as SVG path data, y pointing down from `top`. */
export const pathOf = (points: Point[], top: number, close = true) => {
  const p = thin(points).map(([x, y]): Point => [tenth(x), tenth(top - y)]);
  const out = writer(p[0]);
  p.slice(1).forEach((q, i) => out.go("l", p[i], q));
  return out.text() + (close ? "Z" : "");
};

/** Paths are written in tenths of a unit. */
const tenth = (v: number) => Math.round(v * 10);

/**
 * Writes an SVG path as short as SVG allows, to keep pages small: steps counted
 * from the point before, "0.5" as ".5", no space before a minus sign, and a
 * repeated command said once.
 */
function writer(start: Point) {
  let out = "";
  let command = "";
  const go = (letter: string, from: Point, ...to: Point[]) => {
    if (letter !== command) out += command = letter;
    for (const step of to.flatMap(([x, y]) => [x - from[0], y - from[1]])) {
      const text = String(step / 10).replace(/^(-?)0\./, "$1.");
      out += (/\d$/.test(out) && !text.startsWith("-") ? " " : "") + text;
    }
  };
  go("M", [0, 0], start);
  return { go, text: () => out };
}

/**
 * Traced points as a smooth SVG path or canvas path: straight only where
 * `hard`, or where the curve would stay within `near` of the straight line.
 */
export function smoothPath(points: Point[], place: (p: Point) => Point, closed: boolean, hard = false, near = 0) {
  const p = points.map((q) => place(q).map(tenth) as Point);
  const n = p.length;
  const out = writer(p[0]);
  const get = (i: number) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (!long) continue;
    const one: Point = [Math.round(b[0] + (c[0] - a[0]) / 6), Math.round(b[1] + (c[1] - a[1]) / 6)];
    const two: Point = [Math.round(c[0] - (d[0] - b[0]) / 6), Math.round(c[1] - (d[1] - b[1]) / 6)];
    // A curve never strays from its chord by more than three quarters of its farther handle.
    const off = ([x, y]: Point) => Math.abs((x - b[0]) * (c[1] - b[1]) - (y - b[1]) * (c[0] - b[0])) / long;
    if (!hard && n > 2 && Math.max(off(one), off(two)) * 0.75 > near * 10) out.go("c", b, one, two, c);
    else if (!closed || i < n - 1) out.go("l", b, c);
  }
  return out.text() + (closed ? "Z" : "");
}

// ---------------------------------------------------------------------------
// Is a trace usable?
// ---------------------------------------------------------------------------

const crosses = (a: Point, b: Point, c: Point, d: Point) => {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9;
};

/** Everything wrong with a trace, in words. Empty means it can be drawn. */
export function traceProblems(input: ShapeInput): string[] {
  const { trace, pads, heel, forefoot } = input;
  const problems: string[] = [];
  if (!(Number.isFinite(heel) && Number.isFinite(forefoot) && heel > 0 && forefoot > 0)) return ["heel and forefoot height must be positive numbers"];
  const need = { upper: 14, sole: 10, wall: 5, throat: 3 } as const;
  for (const [name, least] of Object.entries(need) as [keyof Trace, number][]) {
    const line = trace?.[name];
    if (!Array.isArray(line) || line.length < least) problems.push(`${name}: needs at least ${least} points`);
    else if (!line.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) problems.push(`${name}: has a point that isn't two numbers`);
    else if (!line.every(([x, y]) => x >= -1 && x <= 101 && y >= -1 && y <= 65)) problems.push(`${name}: has a point off the shoe`);
  }
  if (!Array.isArray(pads) || !pads.length || !pads.every((p) => Array.isArray(p) && p.slice(0, 3).every(Number.isFinite) && p[0] < p[1] && p[0] >= 0 && p[1] <= 100 && (p[2] === undefined || (p[2] > 0 && p[2] <= 4)) && (p[3] === undefined || /^#[0-9a-f]{6}$/i.test(p[3])))) problems.push("pads: need start and end, heel to toe, and a thickness from 0 to 4");
  else if (pads.some((p, i) => i > 0 && p[0] < pads[i - 1][1])) problems.push("pads: overlap or are out of order");
  if (problems.length) return problems;

  for (const name of ["wall", "throat"] as const)
    if (trace[name].some((p, i) => i > 0 && p[0] <= trace[name][i - 1][0])) problems.push(`${name}: points must run from heel to toe`);
  const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const end = (line: Point[]) => line[line.length - 1];
  if (far(trace.upper[0], trace.wall[0]) > 9 || far(end(trace.upper), end(trace.wall)) > 9) problems.push("upper and wall don't meet at the ends");
  if (far(end(trace.sole), trace.wall[0]) > 9 || far(trace.sole[0], end(trace.wall)) > 9) problems.push("sole and wall don't meet at the ends");
  const all = [...trace.upper, ...trace.sole];
  const xs = all.map((p) => p[0]);
  if (Math.min(...xs) > 1 || Math.max(...xs) < 99) problems.push("the outline doesn't reach from 0 to 100");
  const low = Math.min(...trace.sole.map((p) => p[1]));
  if (Math.abs(low) > 0.6) problems.push(`the sole's lowest point is ${low}, not on the ground`);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 2; j < all.length; j++)
      if (!(i === 0 && j === all.length - 1) && crosses(all[i], all[i + 1], all[j], all[(j + 1) % all.length])) {
        problems.push(`the outline crosses itself near ${all[i].join(", ")}`);
        i = all.length;
        break;
      }
  // One mistyped number is a spike through the shoe. These limits stand well clear of every shoe traced so far.
  trace.wall.slice(1, -1).forEach((p, i) => {
    const [a, b] = [trace.wall[i], trace.wall[i + 2]];
    if (Math.abs(a[1] + ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0]) - p[1]) > 2.5) problems.push(`wall: jumps at ${p.join(", ")}`);
  });
  const [laces, eyelet] = [trace.throat[0][0], end(trace.throat)[0]];
  if (laces < 20 || laces > 50 || eyelet < 58 || eyelet > 85) problems.push("throat: must run from the collar to the last eyelet");
  if (problems.length) return problems;

  const s = shoeShape(input);
  // A height is measured from the lowest thing drawn at its point: the rubber, or foam that comes all the way down.
  for (const [name, t] of [["heel", HEEL_AT], ["forefoot", FOREFOOT_AT]] as const)
    if (!s.pads.some(([a, b]) => a <= t * 100 && b >= t * 100) && s.base(t) - s.ground(t) > 0.05) return [`the rubber ends right beside the point where the ${name} is measured`];
  for (let t = 0.05; t < 0.935; t += 0.01) {
    const values = [s.ground(t), s.wall(t), s.foot(t), s.base(t), s.cutBed(t), s.top(t), ...(s.plate ? [s.plate(t)] : [])];
    const where = `at ${Math.round(t * 100)}%`;
    if (!values.every(Number.isFinite)) return [`the shape breaks ${where}`];
    if (t > 0.12 && t < 0.8 && s.ground(t) > 18) return [`the sole is ${Math.round(s.ground(t))} mm off the ground ${where}`];
    if (t > 0.5 && t < 0.9 && s.top(t + 0.02) - s.top(t) > 5) return [`the upper has a spike ${where}`];
    if (s.wall(t) - s.ground(t) < 12) return [`the sole is under 12 mm tall ${where}`];
    if (t > 0.08 && t < 0.9 && s.foot(t) > s.wall(t) + 6) return [`the listed height puts the foot ${Math.round(s.foot(t) - s.wall(t))} mm above the foam edge ${where}`];
    if (t > 0.06 && t < 0.92 && s.foot(t) - INSOLE - s.base(t) < 5) return [`no room for foam ${where}`];
    if (s.top(t) - s.wall(t) < 8) return [`the foam reaches the top of the upper ${where}`];
    if (s.plate && (s.plate(t) < s.base(t) + 1 || s.plate(t) > s.cutBed(t) - 1)) return [`the plate leaves the foam ${where}`];
  }
  for (const part of input.inserts ?? []) {
    const { from, to, low, high } = s.insertSpan(part);
    for (let i = 0; i <= 20; i++) {
      const t = mix(from, to, i / 20);
      const [x, bottom, up] = [t * LENGTH, low(t), high(t)];
      // Its two ends are points. In between it has a body.
      if (up - bottom < (i % 20 ? 0.5 : -0.01) || up > s.cutBed(t) - 0.5 || x < s.insideHeel(up) + 2 || x > s.insideToe(bottom) - 2) return [`${part.name} doesn't fit in the foam at ${Math.round(t * 100)}%`];
      if (s.plate && s.plate(t) + PLATE > bottom && s.plate(t) - PLATE < up) return [`${part.name} runs into the plate at ${Math.round(t * 100)}%`];
    }
  }
  return problems;
}
