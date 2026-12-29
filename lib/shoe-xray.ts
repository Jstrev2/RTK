// Traces and evidence stay on the server. A browser file that imports this fails the build.
import "server-only";
// Written with "@/": scripts/vercel-ignore.sh looks for that to know a change to the file needs a build.
import registry from "@/data/shoe-xray.json";
import { heightBasis, plateText, shoeSpecs } from "./shoe-facts";
import { shoeSource } from "./shoe-sources";
import type { ShoeCard } from "./shoe-card";
import { normalizeImageUrl } from "./shoe-utils";
import { INSERT_COLOR, profileHeights, traceProblems, type Insert, type Pad, type Paint, type Point, type ShapeInput, type ShoeColors, type Trace } from "./shoe-shape";

/**
 * Which shoes get an X-ray, and what the drawings are given. Numbers always
 * come from the shoe page's own row and facts; data/shoe-xray.json holds only
 * the outline read off the photo and the evidence for what is inside.
 * A shoe that fails any rule simply has no X-ray. SHOE_XRAY.md explains how
 * to add one, and scripts/xray/check.mjs says why a shoe is held back.
 */

export type PlateKind = "none" | "full" | "integrated";
type Evidence = { source: string; quote: string; checked: string };

export type XrayEntry = {
  photo: {
    /** File name and version of the traced photo, the end of image_url. Another version needs another look. */
    image: string;
    sha256: string;
    /** Toe pointed left, so the trace is of the mirrored photo. */
    flip: boolean;
    /** Optional side reference when the catalog image is a pair or an oblique view. */
    reference?: { source: string; sha256: string };
    /** Left, right and ground line of the shoe in the photo, in pixels. */
    box: [number, number, number];
  };
  trace: Trace;
  pads: Pad[];
  colors: ShoeColors;
  paint: Paint[];
  /** Pull tabs and loops that stand out of the outline. */
  tabs?: { c: string; w: number; p: Point[] }[];
  /** `page` is what the shoe page said about the plate at the review: "No plate", "Nylon plate". */
  plate: Evidence & { kind: PlateKind; page: string; component?: string; note?: string };
  /** Two different foams with the plate between them. Both names are part of the page's own midsole text. */
  foams?: Evidence & { above: string; below: string };
  /** Where a part sits is read off a photo of the shoe cut in half: close, not measured. */
  inserts?: (Insert & Evidence & { note?: string })[];
  /** Raised foam rails either side of the heel. */
  rails?: Evidence & { name: string };
  /** The heights the trace was checked with. Only ever compared with the page's own, never drawn. */
  heights: { heel: number; forefoot: number | null };
  /** Reason for drawing a photo profile with no measurement overlay. */
  profile?: string;
  reviewed: { on: string; note?: string };
};

const entries = (registry as unknown as { shoes: Record<string, XrayEntry | undefined> }).shoes;
export const xrayIds = Object.keys(entries);
export const xrayEntry = (id: string) => (Object.hasOwn(entries, id) ? entries[id] : undefined);

type PageShoe = { id: string; stack: number; drop: number; toeBox: string; cushion: string; imageUrl?: string };

/** Everything the browser needs to draw one shoe. */
export type XrayModel = {
  id: string;
  name: string;
  shape: ShapeInput;
  profile?: string;
  /** Reinforcement included in the foam layer, without a separate mesh. */
  component?: string;
  drop: number;
  colors: ShoeColors;
  paint: Paint[];
  tabs: { c: string; w: number; p: Point[] }[];
  /** The foam's name, and the one under the plate where there is a plate. */
  foam: string;
  foamBelow: string;
  /** As in Full Specs: "Carbon plate", "No plate". */
  plate: string;
  rails: string;
  /** The page names two foams, one over the other, and nobody has traced where they meet. */
  twoFoams: boolean;
};

/** What the page hands the browser. The paint is fetched with the first tap: app/api/xray/[id]. */
export type XrayPage = Omit<XrayModel, "paint">;
export const xrayPage = ({ paint: _later, ...rest }: XrayModel): XrayPage => rest;

/** The catalog keeps tenths. Anything closer than this is only how a computer rounds them. */
const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const isHeight = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** What is wrong with a date in an entry. Days are counted in UTC, like add.mjs writes them. */
function dayProblem(day: unknown, now: number): string | null {
  if (day === undefined || day === null) return "no date";
  const at = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  // February 30 reads as March 2, so the day has to come back the same.
  if (Number.isNaN(at) || !new Date(at).toISOString().startsWith(String(day))) return `${day} is not a day`;
  return at <= now ? null : `${day} is still to come`;
}

/** A page on the public web that says something about one shoe: not a home page, a file or a made-up address. */
function isPage(source: unknown) {
  if (typeof source !== "string" || !URL.canParse(source)) return false;
  const { protocol, hostname, pathname, search } = new URL(source);
  return /^https?:$/.test(protocol) && /\.[a-z][a-z0-9-]+$/.test(hostname) && !/(^|\.)(example(\.(com|net|org))?|test|invalid|localhost|local)$/.test(hostname) && pathname + search !== "/";
}

/** Why a part's evidence doesn't count. Two words is the least that can say anything: "Plate None". */
function evidenceProblem(part: Evidence | undefined, now: number): string | null {
  if (!part) return "none given";
  if (!isPage(part.source)) return "no page to open";
  if (typeof part.quote !== "string" || !/\p{L}{2,}\P{L}+\p{L}{2,}/u.test(part.quote)) return "no words from the page";
  return dayProblem(part.checked, now);
}

/** The full-length plates we can draw, by the page's name for them, and how other pages write it. */
const DRAWABLE: Record<string, RegExp> = { Carbon: /carbon/i, Nylon: /nylon/i, TPU: /\bTPU\b/, Plastic: /plastic|pebax/i, "Glass fiber": /glass/i };

/** "no plate", "lacks an internal plate", "doesn't use a plate", "Plate Type None", "plateless". */
const NO_PLATE = /\b(no|without|does not|lack(s|ing)?|doesn[’']t)\b[^.;]{0,30}\bplate\b|\bplate( type)?:? none\b|\bplateless\b|\bplate-free\b/i;

/** Is what the page says about the plate still what was looked up, and do the words we found say it? */
function plateProblem(specs: NonNullable<ReturnType<typeof shoeSpecs>>, plate: XrayEntry["plate"] | undefined, now: number): string | null {
  if (!specs.plate) return "nobody has said whether it has a plate";
  // A rod, frame or partial plate is never rendered as a full sheet.
  if (plate?.kind === "integrated") {
    const patterns: Record<string, RegExp> = {
      Rods: /ENERGYRODS/i, Other: /ENERGYRIM/i, "Partial carbon": /carbon.*plate/i,
      Nylon: /nylon.*Speedboard/i, Plastic: /plastic.*Stability Plane/i
    };
    if (plate.page !== plateText(specs) || !isName(plate.component)) return "the midsole component changed";
    if (evidenceProblem(plate, now) || !Object.hasOwn(patterns, specs.plate) || !patterns[specs.plate].test(plate.quote)) return "no evidence for the integrated component";
    return null;
  }
  const none = specs.plate === "None";
  if (!none && !Object.hasOwn(DRAWABLE, specs.plate)) return "this kind of plate can't be drawn yet";
  if (!plate || !["none", "full"].includes(plate.kind)) return "no evidence for the plate";
  const page = plateText(specs);
  if (plate.page !== page || none !== (plate.kind === "none")) return `the plate changed since the trace was reviewed: ${page} now, ${plate.page ?? "not written down"} then`;
  const why = evidenceProblem(plate, now);
  if (why) return `no evidence for the plate: ${why}`;
  const { quote } = plate;
  if (none) return NO_PLATE.test(quote) ? null : "the words we found don't say it has no plate";
  return /plate/i.test(quote) && /full[- ]length|heel[- ]to[- ]toe/i.test(quote) && DRAWABLE[specs.plate].test(quote) ? null : `the words we found don't name a full-length ${specs.plate === "TPU" ? "TPU" : specs.plate.toLowerCase()} plate`;
}

/** Why this shoe's heights can't be drawn or set against others. Null when they can. */
export function heightHold(shoe: { id: string; stack: number; drop: number }): string | null {
  const specs = shoeSpecs(shoe.id);
  if (!specs) return "no sourced specs";
  if (!isHeight(shoe.stack) || !isHeight(specs.forefoot)) return "heel or forefoot height is missing";
  if (heightBasis(shoe.id) === "bare") return "heights leave out the insole";
  if (heightBasis(shoe.id) === "disputed") return "a lab disagrees with the heights";
  if (specs.approx?.includes("stack")) return "heights are approximate";
  if (!specs.sources.stack) return "heights have no source";
  if (!Number.isFinite(shoe.drop) || shoe.drop < 0 || !same(shoe.stack - specs.forefoot, shoe.drop)) return "heel, forefoot and drop don't add up";
  return null;
}

const shapeInput = (shoe: PageShoe, entry: XrayEntry): ShapeInput => ({
  ...(entry.profile ? profileHeights(entry.trace) : { heel: shoe.stack, forefoot: shoeSpecs(shoe.id)!.forefoot! }),
  trace: entry.trace,
  pads: entry.pads,
  toeBox: shoe.toeBox,
  cushion: shoe.cushion,
  plate: entry.plate.kind === "full",
  inserts: entry.inserts?.map(({ name, kind, from, to, at, thick }) => ({ name, kind, from, to, at, thick }))
});

const isHex = (color: unknown) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
const isPoint = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isLine = (points: unknown, least: number) => Array.isArray(points) && points.length >= least && points.every(isPoint);
/** In percent of the shoe's length. Colors may run a little over the edge: the drawing cuts them off there. */
const isNear = (points: Point[]) => points.every(([x, y]) => x >= -10 && x <= 110 && y >= -10 && y <= 70);
const isName = (name: unknown) => typeof name === "string" && name.trim() !== "" && name.length <= 60;

/** What is wrong with the photo, the colors and the smaller parts of an entry. Bad ones would crash the page's drawing or the 3D. */
function lookProblem(id: string, { colors, paint, tabs, inserts, photo, rails, foams }: XrayEntry): string | null {
  if (!photo?.image || typeof photo.image !== "string") return "it doesn't say which photo was traced";
  if (!photo.image.startsWith(`${id}.webp?v=`) || !/^[a-z0-9]+$/.test(photo.image.split("?v=")[1])) return `the traced photo is ${photo.image}`;
  if (!/^[0-9a-f]{64}$/.test(photo.sha256)) return "the traced photo has no fingerprint";
  if (photo.reference && (!isPage(photo.reference.source) || !/^[0-9a-f]{64}$/.test(photo.reference.sha256))) return "invalid side photo reference";
  const [left, right, ground] = Array.isArray(photo.box) && photo.box.every(Number.isFinite) ? photo.box : [NaN, NaN, NaN];
  if (!(left >= 0 && right - left > 500 && right <= 900 && ground > 200 && ground <= 600)) return `photo.box ${photo.box} is not a shoe`;
  const missing = (["upper", "lining", "lace", "foam", "rubber"] as const).find((name) => !isHex(colors?.[name]));
  if (missing) return `color ${missing} is ${colors?.[missing]}`;
  if (!Array.isArray(paint) || !paint.length) return "no paint: a plain outline is not that shoe";
  const thick = (w: unknown) => typeof w === "number" && w > 0 && w < 20;
  const spoiled = paint.findIndex(
    (area) => !area || !["upper", "sole"].includes(area.on) || !isHex(area.c) || !isLine(area.p, area.w === undefined ? 3 : 2) || !isNear(area.p) || !(area.w === undefined || thick(area.w)) || (area.c2 !== undefined && !(isHex(area.c2) && Array.isArray(area.g) && area.g.length === 4 && area.g.every(Number.isFinite)))
  );
  if (spoiled >= 0) return `paint ${spoiled} can't be drawn`;
  const logo = paint.findIndex((area) => /logo|swoosh|wordmark|chevron|brand/i.test(JSON.stringify(area)));
  if (logo >= 0) return `paint ${logo} looks like a logo`;
  if (tabs !== undefined && !(Array.isArray(tabs) && tabs.every((tab) => tab && isHex(tab.c) && thick(tab.w) && isLine(tab.p, 2) && isNear(tab.p)))) return "a pull tab can't be drawn";
  const inside = (v: unknown, low: number, high: number) => typeof v === "number" && v >= low && v <= high;
  if (inserts !== undefined && !(Array.isArray(inserts) && inserts.every((part) => part && isName(part.name) && Object.hasOwn(INSERT_COLOR, part.kind) && inside(part.from, 0, 100) && inside(part.to, 0, 100) && part.from < part.to && inside(part.at, 0, 1) && inside(part.thick, 0.5, 30)))) return "an inner part has no sound place";
  if (rails && !isName(rails.name)) return "the rails have no name";
  if (foams && !(isName(foams.above) && isName(foams.below))) return "the foams have no names";
  return null;
}

/** Is the shoe on the page the one somebody looked at? Heights that add up by themselves can still be new ones. */
function reviewProblem(shoe: PageShoe, { heights, reviewed, profile }: XrayEntry, now: number): string | null {
  const day = dayProblem(reviewed?.on, now);
  if (day) return `the trace has not been reviewed: ${day}`;
  if (profile) {
    if (typeof profile !== "string" || !profile.trim()) return "missing profile reason";
    if (heights?.heel !== shoe.stack || heights.forefoot !== (shoeSpecs(shoe.id)?.forefoot ?? null)) return "profile specs changed";
    return null;
  }
  if (!isHeight(heights?.heel) || !isHeight(heights?.forefoot)) return "the review doesn't say which heights it was for";
  const forefoot = shoeSpecs(shoe.id)!.forefoot!;
  return same(shoe.stack, heights.heel) && same(forefoot, heights.forefoot) ? null : `the heights changed since the trace was reviewed: ${shoe.stack}/${forefoot} now, ${heights.heel}/${heights.forefoot} then`;
}

/**
 * Why a shoe has no X-ray right now, in words. Null when it has one. This is
 * the only judge: the page, the drawing, the 3D view, xrayCardIds and
 * scripts/xray/check.mjs all go by it. `now` is for tests.
 */
export function xrayHold(shoe: PageShoe, entry = xrayEntry(shoe.id), now = Date.now()): string | null {
  if (!entry) return "not traced";
  if (entry.profile && (entry.plate?.kind !== "none" || entry.inserts || entry.rails || entry.foams)) return "profiles cannot show internal components";
  const specs = shoeSpecs(shoe.id);
  if (!specs) return "no sourced specs";
  const problem = (entry.profile ? null : heightHold(shoe)) ?? lookProblem(shoe.id, entry) ?? reviewProblem(shoe, entry, now) ?? plateProblem(specs, entry.plate, now);
  if (problem) return problem;
  for (const part of [entry.foams, entry.rails, ...(entry.inserts ?? [])]) {
    const why = part && evidenceProblem(part, now);
    if (why) return `an inner part has no evidence: ${why}`;
  }
  const midsole = specs.midsole ?? "";
  if (entry.foams && !(midsole.includes(entry.foams.above) && midsole.includes(entry.foams.below))) return "the foam names changed since the trace was reviewed";
  if (!shoe.imageUrl) return "the shoe has no photo";
  if (!shoe.imageUrl.endsWith(`/${entry.photo.image}`)) return "the photo changed since it was traced";
  if (entry.profile && (!isLine(entry.trace?.wall, 5) || !isLine(entry.trace?.sole, 10))) return "missing profile outline";
  const problems = traceProblems(shapeInput(shoe, entry));
  return problems.length ? `the trace can't be drawn: ${problems.join("; ")}` : null;
}

/** The page's midsole text as labels: "FF Blast Max with PureGEL" is "FF Blast Max foam" beside a part of its own called PureGEL. */
function foamNames(midsole: string | undefined, { plate, foams, inserts }: XrayEntry) {
  // "FuelCell (20% PEBA, 80% EVA)" is too long for a label. Full Specs has the recipe.
  const named = (text: string) => {
    const name = text.replace(/\s*\([^)]*\)/g, "").trim();
    return /\bfoam\b/i.test(name) ? name : `${name} foam`;
  };
  const all = named((inserts?.length ? midsole?.split(/,? with /)[0] : midsole) ?? "Foam");
  if (plate.kind !== "full") return { foam: all, foamBelow: "" };
  return foams ? { foam: named(foams.above), foamBelow: named(foams.below) } : { foam: `${all}, top`, foamBelow: `${all}, bottom` };
}

/** What to draw for this shoe page, or null. Never throws: a page without an X-ray is still a page. */
export function xrayModel(shoe: PageShoe & { name: string }, entry = xrayEntry(shoe.id), now = Date.now()): XrayModel | null {
  try {
    if (!entry || xrayHold(shoe, entry, now)) return null;
    const specs = shoeSpecs(shoe.id)!;
    return {
      id: shoe.id,
      name: shoe.name,
      shape: shapeInput(shoe, entry),
      drop: shoe.drop,
      profile: entry.profile,
      component: entry.plate.kind === "integrated" ? entry.plate.component : undefined,
      colors: entry.colors,
      paint: entry.paint,
      tabs: entry.tabs ?? [],
      ...foamNames(specs.midsole, entry),
      plate: plateText(specs) ?? "",
      rails: entry.rails?.name ?? "",
      twoFoams: entry.plate.kind === "none" && !entry.inserts?.length && / over /.test(specs.midsole ?? "")
    };
  } catch (error) {
    console.error(`X-ray left off ${shoe.id}:`, error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// For pages that only list shoes
// ---------------------------------------------------------------------------

type CardShoe = Pick<ShoeCard, "id" | "name" | "stack" | "drop" | "toeBox" | "cushion" | "image">;

/**
 * A card's fields under the names the page uses, put to the page's own judge.
 * A height or drop the card doesn't have is a no. The forefoot height, the
 * plate and any lab's figures come from the facts file, as on the page.
 * Stays on the server: pages take hasXray, xrayCardIds or components/xray-picture.tsx.
 */
export const xrayCardModel = ({ id, name, toeBox, cushion, image, stack, drop }: CardShoe, now = Date.now()): XrayModel | null =>
  xrayModel({ id, name, toeBox, cushion, stack: stack ?? NaN, drop: drop ?? NaN, imageUrl: image ? normalizeImageUrl(image) : undefined }, undefined, now);

/** Does this shoe's page have an X-ray right now? A card can't promise what the page won't show. */
export const hasXray = (card: CardShoe, now = Date.now()): boolean => xrayCardModel(card, now) !== null;

/** The ids of the shoes in this list with an X-ray right now. This is all a page needs to hand its grid. No database, no request. */
export const xrayCardIds = (cards: CardShoe[], now = Date.now()): string[] => cards.filter((card) => hasXray(card, now)).map((card) => card.id);

// ---------------------------------------------------------------------------
// Where the shoe falls among the others
// ---------------------------------------------------------------------------

export type Standing = { value: number; count: number; below: number; same: number; low: number; high: number };

/**
 * One figure against every shoe measured the same way. Shoes without the
 * figure, or with one counted differently, are not in the count.
 */
function standing(value: number, all: number[]): Standing | null {
  const list = all.filter((v) => Number.isFinite(v));
  if (list.length < 50 || !list.includes(value)) return null;
  return { value, count: list.length, below: list.filter((v) => v < value).length, same: list.filter((v) => v === value).length, low: Math.min(...list), high: Math.max(...list) };
}

type ListShoe = { id: string; stack: number; drop: number; weightMens?: number };
/** Men's US 9 weights as the brand or a store lists them: no other sample size, nothing worked out. */
const plainWeight = (shoe: ListShoe) => {
  const specs = shoeSpecs(shoe.id);
  return shoe.weightMens && specs?.sources.weight && !specs.approx?.includes("weight") && !shoeSource(shoe.id)?.sample ? shoe.weightMens : NaN;
};

export function xrayStanding(shoe: ListShoe, catalog: ListShoe[]) {
  const measured = catalog.filter((other) => !heightHold(other));
  return {
    heel: standing(shoe.stack, measured.map((other) => other.stack)),
    drop: standing(shoe.drop, measured.map((other) => other.drop)),
    weight: standing(plainWeight(shoe), catalog.map(plainWeight))
  };
}
