/*
 * What to wear: one set of rules for the tool, the forecast, the temperature
 * chart and the written sections, so no two of them can disagree.
 *
 * These are comfort rules we wrote, not a study. The safety lines are the
 * National Weather Service's:
 * - wind chill formula and "exposed skin can freeze in 30 minutes" at -19°F:
 *   weather.gov/safety/cold-wind-chill-chart
 * - heat index bands and "up to 15°F" more in full sun: weather.gov/ama/heatindex
 * - heat index equation: Rothfusz, SR 90-23, weather.gov/media/ffc/ta_htindx.PDF
 * - dew point of 65°F and up is "becoming oppressive":
 *   weather.gov/arx/why_dewpoint_vs_humidity
 *
 * Safe to import in the browser.
 */

export const SKIES = ["Dry", "Rain", "Snow"] as const;
export const EFFORTS = ["Easy", "Steady", "Hard"] as const;
export const FEELS = ["I run cold", "Typical", "I run hot"] as const;
export type Sky = (typeof SKIES)[number];
export type Effort = (typeof EFFORTS)[number];
export type Feel = (typeof FEELS)[number];

/** Everything the rules look at. Temperature in °F, wind in mph, humidity in percent. */
export type Conditions = {
  temp: number;
  wind: number;
  sky: Sky;
  effort: Effort;
  feel: Feel;
  dark: boolean;
  humidity: number;
};

export const DEFAULTS: Conditions = { temp: 50, wind: 6, sky: "Dry", effort: "Easy", feel: "Typical", dark: false, humidity: 50 };

export const LIMITS = { temp: [-22, 113], wind: [0, 40], humidity: [20, 100] } as const;
/** Humidity matters, and its slider shows, from here up. */
export const HUMID_FROM = 70;

/* ---------- Units ---------- */

export const toC = (f: number) => Math.round((f - 32) / 1.8);
export const toF = (c: number) => c * 1.8 + 32;
export const KM_PER_MILE = 1.609344;

/** "40°F" or "4°C". Math.round can give -0. */
export const degrees = (f: number, metric = false) => `${(metric ? toC(f) : Math.round(f)) + 0}°${metric ? "C" : "F"}`;

/* ---------- Weather ---------- */

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** It doesn't snow in warm air or rain in deep cold, so the choice follows the temperature. */
export const skyFor = (temp: number, sky: Sky): Sky => (sky === "Snow" && temp > 40 ? "Rain" : sky === "Rain" && temp < 25 ? "Snow" : sky);

/** National Weather Service wind chill. Defined at 50°F and below with wind over 3 mph. */
export const windChill = (temp: number, wind: number) =>
  temp <= 50 && wind > 3 ? 35.74 + 0.6215 * temp - 35.75 * wind ** 0.16 + 0.4275 * temp * wind ** 0.16 : temp;

/** National Weather Service heat index, for shade and a walking pace. Below 80°F it isn't used. */
export const heatIndex = (t: number, r: number) =>
  t < 80
    ? t
    : Math.max(
        t,
        -42.379 + 2.04901523 * t + 10.14333127 * r - 0.22475541 * t * r - 6.83783e-3 * t * t - 5.481717e-2 * r * r +
          1.22874e-3 * t * t * r + 8.5282e-4 * t * r * r - 1.99e-6 * t * t * r * r
      );

/** Dew point from temperature and relative humidity (Magnus formula). */
export const dewPoint = (temp: number, humidity: number) => {
  const c = (temp - 32) / 1.8;
  const g = Math.log(clamp(humidity, 1, 100) / 100) + (17.625 * c) / (243.04 + c);
  return toF((243.04 * g) / (17.625 - g));
};

/* ---------- The rules ---------- */

/** `phrase` goes in a sentence. `plain` items are left out of one: no gloves, a light cap, light socks. */
export type Item = { label: string; phrase: string; plain?: boolean };
export type Part = "Head" | "Neck and face" | "Top" | "Legs" | "Hands" | "Feet";

const item = (label: string, phrase: string, plain = false): Item => ({ label, phrase, ...(plain ? { plain } : {}) });

/*
 * [below this warmth, wear this]. No two parts change at the same warmth, and
 * the lines sit about two points apart, so one degree never swaps the outfit.
 */
const TOPS: [number, Item][] = [
  [25, item("Thermal base and a warm midlayer", "a thermal base layer and a warm midlayer")],
  [40, item("Thermal long sleeve", "a thermal long sleeve")],
  [53, item("Light long sleeve", "a light long sleeve")],
  [68, item("Short sleeve tee", "a short sleeve tee")],
  [Infinity, item("Light singlet", "a light singlet")]
];
const LEGS: [number, Item][] = [
  [28, item("Lined tights", "lined tights")],
  [43, item("Full tights", "full tights")],
  [50, item("Cropped tights or shorts", "cropped tights or shorts")],
  [Infinity, item("Running shorts", "running shorts")]
];
const HANDS: [number, Item][] = [
  [22, item("Insulated mittens", "insulated mittens")],
  [38, item("Running gloves", "running gloves")],
  [48, item("Thin liners", "thin glove liners")],
  [Infinity, item("Skip the gloves", "no gloves", true)]
];
const HEAD: [number, Item][] = [
  [32, item("Warm beanie", "a warm beanie")],
  [45, item("Ear band", "an ear band")],
  [Infinity, item("Light cap or visor", "a light cap or visor", true)]
];
const FEET: [number, Item][] = [
  [35, item("Warm running socks", "warm running socks")],
  [Infinity, item("Light wicking socks", "light wicking socks", true)]
];
const BRIM = item("Brimmed cap", "a brimmed cap");
const GAITER = item("Neck gaiter", "a neck gaiter");
const FACE = item("Balaclava or a gaiter over your nose", "a balaclava or a neck gaiter pulled over your nose");

const pick = (rules: [number, Item][], warmth: number) => rules.find(([below]) => warmth < below)![1];

export type Outfit = {
  /** Temperature adjusted for the runner, the effort, wind and rain. Never shown as a weather reading. */
  warmth: number;
  sky: Sky;
  /** What the air feels like: wind chill in the cold, heat index in the heat. */
  feelsLike: number;
  shell: "" | "packable rain shell" | "wind shell";
  parts: { part: Part; item: Item }[];
};

export function outfitFor(input: Pick<Conditions, "temp" | "wind"> & Partial<Conditions>): Outfit {
  const { temp, wind, effort, feel, humidity, ...rest } = { ...DEFAULTS, ...input };
  const sky = skyFor(temp, rest.sky);
  const wet = sky !== "Dry";
  // Wind and wet chill you less as the air warms: full effect at 55°F and below, none from 70°F.
  const chill = clamp((70 - temp) / 15, 0, 1);
  const warmth =
    temp +
    (FEELS.indexOf(feel) - 1) * 7 +
    EFFORTS.indexOf(effort) * 4 -
    chill * (clamp((wind - 10) / 2, 0, 8) + (wet ? 4 : 0));
  const feelsLike = temp <= 50 ? windChill(temp, wind) : heatIndex(temp, humidity);

  const shell = wet && warmth < 60 ? "packable rain shell" : !wet && (warmth < 30 || (wind >= 12 && warmth < 53)) ? "wind shell" : "";
  const top = pick(TOPS, warmth);
  const head = pick(HEAD, warmth);
  const neck = feelsLike < 0 ? FACE : feelsLike < 20 ? GAITER : null;

  return {
    warmth,
    sky,
    feelsLike,
    shell,
    parts: [
      { part: "Head", item: head.plain && sky === "Rain" ? BRIM : head },
      ...(neck ? [{ part: "Neck and face" as const, item: neck }] : []),
      { part: "Top", item: shell ? item(`${top.label} + ${shell}`, `${top.phrase} under a ${shell}`) : top },
      { part: "Legs", item: pick(LEGS, warmth) },
      { part: "Hands", item: pick(HANDS, warmth) },
      { part: "Feet", item: pick(FEET, warmth) }
    ]
  };
}

/* ---------- Words ---------- */

/** Top and legs first: the order people dress and the order they ask in. */
const SPOKEN: Part[] = ["Top", "Legs", "Hands", "Head", "Neck and face", "Feet"];

const join = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

const phrases = (outfit: Outfit, keep: (part: Part, item: Item) => boolean) =>
  SPOKEN.flatMap((part) => outfit.parts.filter((p) => p.part === part && keep(part, p.item)).map((p) => p.item.phrase));

/** "a light long sleeve, full tights, thin glove liners and an ear band" */
export const outfitWords = (outfit: Outfit) => join(phrases(outfit, (_, i) => !i.plain));

/** "Light long sleeve, full tights, thin liners, ear band": the short form for a small screen. */
export const outfitList = (outfit: Outfit) => {
  const labels = SPOKEN.flatMap((part) => outfit.parts.filter((p) => p.part === part && !p.item.plain).map((p) => p.item.label));
  return labels.map((label, i) => (i ? label.charAt(0).toLowerCase() + label.slice(1) : label)).join(", ");
};

/**
 * What to do differently from another outfit, as an instruction: "add a wind
 * shell and thin glove liners; wear cropped tights or shorts". "" when nothing changes.
 */
export function changeWords(from: Outfit, to: Outfit) {
  const add: string[] = [], wear: string[] = [], skip: string[] = [];
  const had = (part: Part) => from.parts.find((p) => p.part === part)?.item;
  for (const part of SPOKEN) {
    const next = to.parts.find((p) => p.part === part)?.item, old = had(part);
    if (next?.label === old?.label) continue;
    // Only the outer layer changed.
    if (part === "Top" && next!.label.split(" + ")[0] === old!.label.split(" + ")[0]) {
      if (from.shell && to.shell) wear.push(`a ${to.shell} instead of the ${from.shell}`);
      else if (to.shell) add.push(`a ${to.shell}`);
      else skip.push(`the ${from.shell}`);
    } else if (part !== "Feet" && (!next || next.plain)) skip.push(old!.phrase.replace(/^an? /, "the ").replace(/^(?!the )/, "the "));
    else (!old || old.plain ? add : wear).push(next!.phrase);
  }
  return [["add", add], ["wear", wear], ["skip", skip]]
    .filter(([, items]) => items.length)
    .map(([verb, items]) => `${verb} ${join(items as string[])}`)
    .join("; ");
}

export type Note = { tone: "stop" | "care" | "tip"; text: string };

/** Safety first, then comfort. Temperatures inside the text follow the chosen unit. */
export function notesFor(input: Conditions, metric = false): Note[] {
  const { sky, feelsLike } = outfitFor(input);
  const { temp, wind } = input;
  const at = (f: number) => degrees(f, metric);
  const notes: Note[] = [];
  const add = (tone: Note["tone"], text: string) => notes.push({ tone, text });

  if (temp <= 50) {
    // The page of the chart we read gives one time, 30 minutes, at a wind chill of -19°F.
    if (Math.round(feelsLike) <= -19)
      add("stop", `Wind chill ${at(feelsLike)}. Exposed skin can freeze in 30 minutes or less, by the National Weather Service chart. Move this run inside.`);
    else if (feelsLike < 0) add("care", `Feels like ${at(feelsLike)}. Cover your ears, nose and cheeks, and stay close to home.`);
  } else if (temp >= 80) {
    const index = `Heat index ${feelsLike > 125 ? `over ${at(125)}` : at(feelsLike)}`;
    if (feelsLike >= 103)
      add("stop", `${index}, in the National Weather Service danger range: heat exhaustion is likely with exercise. Run inside, or wait for the coolest part of the day.`);
    else if (feelsLike >= 90)
      add("care", `${index}. Heat exhaustion is possible with exercise. Go at the coolest time of day, slow down and carry water. Full sun can add up to ${metric ? "8°C" : "15°F"}.`);
    else add("care", `${index}. Start slower, carry water and pick light colors.`);
  }
  if (temp >= HUMID_FROM && feelsLike < 90 && dewPoint(temp, input.humidity) >= 65)
    add("care", `Muggy air: the dew point is ${at(dewPoint(temp, input.humidity))}, so sweat dries slowly. Start slower than usual.`);
  if (wind >= 30 || temp < 10 || temp >= 100) add("care", "Check local weather alerts before you head out.");

  if (sky === "Snow") add("care", "Snow and ice: wear shoes with grip, shorten your stride, or run inside.");
  else if (sky === "Rain" && temp <= 34) add("care", "Wet roads can turn to ice near freezing: wear shoes with grip, or run inside.");
  if (sky !== "Dry") add("tip", "Pack a dry pair of socks for the finish.");
  if (input.dark) add("tip", "Add a headlamp and a reflective vest.");
  return notes;
}

/* ---------- The address ---------- */

const from = <T extends string>(options: readonly T[], value: string | null) => options.find((o) => o.toLowerCase() === value);
const number = (value: string | null) => (value === null || value.trim() === "" || !Number.isFinite(Number(value)) ? null : Number(value));

/**
 * ?t=40&u=f&wind=6&sky=dry&effort=easy. Numbers are in the unit `u` names, and
 * bad values are ignored. How warm someone runs is personal: it never goes here.
 */
export function readChoices(params: URLSearchParams): Partial<Omit<Conditions, "feel">> & { metric?: boolean } {
  const unit = params.get("u");
  const metric = unit === "c";
  const t = number(params.get("t"));
  const wind = number(params.get("wind"));
  const humidity = number(params.get("humidity"));
  const sky = from(SKIES, params.get("sky"));
  const effort = from(EFFORTS, params.get("effort"));
  return {
    ...(unit === "c" || unit === "f" ? { metric } : {}),
    ...(t !== null ? { temp: clamp(metric ? toF(t) : t, ...LIMITS.temp) } : {}),
    ...(wind !== null ? { wind: clamp(metric ? wind / KM_PER_MILE : wind, ...LIMITS.wind) } : {}),
    ...(humidity !== null ? { humidity: clamp(humidity, ...LIMITS.humidity) } : {}),
    ...(sky ? { sky } : {}),
    ...(effort ? { effort } : {}),
    ...(params.get("dark") === "1" ? { dark: true } : {})
  };
}

/**
 * The shortest address that brings these conditions back. With `weather` off it
 * keeps only the unit and effort, so a forecast is fresh on the next visit.
 */
export function choicesQuery(c: Conditions, metric: boolean, weather = true) {
  const q = new URLSearchParams();
  if (weather) q.set("t", String(metric ? toC(c.temp) + 0 : Math.round(c.temp)));
  if (metric) q.set("u", "c");
  if (weather && Math.round(c.wind) !== DEFAULTS.wind) q.set("wind", String(Math.round(metric ? c.wind * KM_PER_MILE : c.wind)));
  if (weather && c.sky !== DEFAULTS.sky) q.set("sky", c.sky.toLowerCase());
  if (c.effort !== DEFAULTS.effort) q.set("effort", c.effort.toLowerCase());
  if (weather && c.temp >= HUMID_FROM && Math.round(c.humidity) !== DEFAULTS.humidity) q.set("humidity", String(Math.round(c.humidity)));
  if (weather && c.dark) q.set("dark", "1");
  return q.toString();
}
