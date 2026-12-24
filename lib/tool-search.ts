import { CHARTS, GOALS, goalPath, goalTitle } from "@/lib/content/pace-chart";
import { finishSlug, planTimesFor, RACE_DEFS } from "@/lib/fueling";
import { outfitFor, outfitList, toF } from "@/lib/outfit";
import type { Entry, Kind, SearchHit } from "./search-match";

/*
 * The site's own pages, and the searches that are mostly a number: "170 bpm",
 * "10 minute mile", "40 degrees", "sub 4 marathon". Pure, no database.
 */

/** `known`: what people call it, besides its title. */
type Page = [href: string, title: string, sub: string, also: string, weight: number, known?: string[], kind?: Kind];

const PAGES: Page[] = [
  ["/tools/shoe-selector", "Running shoe finder", "Match shoes to your run, fit and budget", "find choose chooser pick quiz selector buy shoes should beginner first pair", 0.8, ["shoe finder", "shoes buy", "choose shoes"], "shoe"],
  ["/shoes", "All running shoes", "Search and filter every shoe we list", "catalog list browse sneakers price prices cost", 0.7, ["shoes", "running shoes"], "shoe"],
  ["/shoes/best", "Best running shoes", "Lists by use, fit, brand and price", "best top rated ranked rankings recommended women men", 0.95, ["running shoes", "shoes"], "shoe"],
  ["/shoes/compare", "Compare two running shoes", "Price, weight, stack and drop side by side", "comparison versus vs difference", 0.7, ["compare shoes"], "shoe"],
  ["/tools/pace-calculator", "Running pace calculator", "Finish time, mile and km splits, printable bands", "pace per mile speed mph kmh kph min km miles kilometers convert conversion converter finish time splits wristband band", 0.95, ["pace calculator", "pace", "pace band", "splits"]],
  ["/tools/race-time-predictor", "Race time predictor", "Your likely 5K, 10K, half and marathon times", "race prediction predict estimate equivalent calculator riegel marathon half 5k 10k finish", 0.85, ["race predictor", "race time predictor", "marathon predictor", "marathon time predictor"]],
  ["/tools/zone-2-calculator", "Zone 2 calculator", "Zone 2 heart rate and running pace", "heart rate zone zones 2 easy pace max hr bpm aerobic base training", 0.8, ["zone 2", "zone 2 pace", "zone 2 heart rate", "heart rate zones"]],
  ["/pace-chart", "Running pace charts", "Finish times at every pace, 5:00 to 15:00 a mile", "splits table marathon half 5k 10k km miles", 0.6, ["pace chart"]],
  ["/pace-chart/treadmill", "Treadmill pace calculator", "Speed and incline to pace, effort and calories", "mph kmh kph converter speed incline chart 12-3-30 calories climb", 0.8, ["treadmill pace", "treadmill", "treadmill pace chart", "treadmill incline", "12-3-30"]],
  ["/pace-chart/boston-qualifying-times", "Boston Marathon qualifying times", "2028 standards and pace calculator", "bq qualify qualifier standards buffer cutoff age", 0.8, ["boston qualifying time", "boston"]],
  ["/pace-chart/average-half-marathon-time", "Average half marathon time", "Median finish times and splits by age", "typical good average", 0.6],
  ["/pace-chart/average-marathon-time", "Average marathon time", "Average and median times by age and sex", "typical good average", 0.6],
  ["/pace-chart/average-5k-time", "Average 5K time", "Average and median times by age and sex", "typical good average", 0.6],
  ["/tools/fueling", "Fuel Finder", "Race fuel calculator and packing list", "fueling fuelling plan nutrition carbs calories how many energy gels per hour marathon half", 0.9, ["fuel plan", "fuel calculator", "fueling"], "fuel"],
  ["/fuel", "Race fuel catalog", "Compare gels, chews and drink mixes", "running energy gels chews drink mix bars caffeine sodium electrolytes nutrition food price prices cost", 0.9, ["running gels", "energy gels", "gels", "race fuel", "fuel"], "fuel"],
  ["/tools/music", "Music Finder", "Build a running playlist that matches your steps", "music songs song playlist playlists mix cadence bpm spotify generator save", 0.95, ["music", "running music", "running playlist", "playlist"], "song"],
  ["/music", "Running songs by BPM", "Songs by BPM, pace, run and genre", "music song tempo beat list", 0.85, ["running songs", "songs", "songs by bpm"], "song"],
  ["/music/best-running-songs", "The best running songs", "Songs runners know, with their BPM", "best top popular anthems hype motivation pump up", 0.8, undefined, "song"],
  ["/music/artists", "Running songs by artist", "Find an artist and preview songs by BPM", "singer band bands artists", 0.5, ["artists"], "song"],
  ["/tools/attire-guide", "What to wear running", "Clothing by temperature, wind and rain", "weather outfit clothes clothing attire gear guide layers dress jacket shirt shorts tights gloves mittens hat beanie headband socks vest cold winter snow snowing ice rain raining rainy wind windy hot heat summer humid temperature degree degrees freezing below zero leggings headlamp reflective", 0.95, ["what to wear", "clothing", "running clothes", "outfit", "weather", "rain", "snow", "wind", "cold", "heat", "winter", "summer", "gloves", "hat", "jacket", "tights", "shorts", "freezing", "leggings", "headlamp"]],
  ["/rundown", "Runner guides", "Short answers on shoes, fuel, music and training", "articles blog advice tips training", 0.6, ["guides", "articles"], "guide"],
  ["/account", "Your account", "Saved mixes, shoes and race plans", "my profile saved save sign in login log password", 0.7, ["account", "sign in", "log in", "saved"]],
  ["/tools", "All running tools", "Every free tool and calculator", "calculators calculator apps list", 0.6, ["tools", "running tools", "calculators", "calculator"]],
  ["/about", "Contact Runner Toolkit", "What we do, and how to email us", "about us email contact support feedback help team who", 0.7, ["contact", "about", "email", "about us"]],
  ["/methodology", "How it works", "Where our numbers come from", "method methodology sources data ranking", 0.4],
  ["/privacy", "Privacy", "What we collect and what we don't", "policy cookies data delete", 0.4],
  ["/terms", "Terms", "The rules for using the site", "conditions legal service", 0.3],
  ["/credits", "Photo credits", "Who took the photos", "images photographer license", 0.3]
];

export const PAGE_ENTRIES: Entry[] = [
  ...PAGES.map(([href, title, sub, also, weight, known = [], kind = "tool"]) => ({ kind, href, title, sub, also, weight, names: [title, ...known], image: null })),
  ...CHARTS.map((chart) => ({
    kind: "tool" as const,
    href: "/pace-chart/" + chart.race.slug,
    title: `${chart.name} pace chart`,
    sub: "Pace and splits by finish time",
    also: "running average time times finish good splits",
    names: [`${chart.name} pace chart`, `${chart.name} pace`, chart.name],
    weight: ["marathon", "half-marathon", "5k", "10k"].includes(chart.race.slug) ? 0.7 : 0.4,
    image: null
  }))
];

/** Shown when nothing matches, so a search never ends on a blank page. */
export const START_HERE: SearchHit[] = ["/tools/shoe-selector", "/tools/music", "/tools/pace-calculator", "/tools/fueling", "/tools/attire-guide"].map((href) => {
  const page = PAGES.find((p) => p[0] === href)!;
  return { kind: page[6] ?? "tool", href, title: page[1], sub: page[2], image: null };
});

/* ---------- Things we don't have ---------- */

const SHOE_PAGES: SearchHit[] = [
  { kind: "shoe", href: "/tools/shoe-selector", title: "Running shoe finder", sub: "Pick by toe box, cushion and use", image: null },
  { kind: "shoe", href: "/shoes/best", title: "Best running shoes", sub: "Lists by use, fit, brand and price", image: null }
];

const GAPS: [RegExp, (match: string) => string, SearchHit[]][] = [
  [
    /\b(trail|trails|hiking|fell running)\b/,
    () => "We don't list trail shoes yet. Every shoe here is a road shoe.",
    [
      { kind: "shoe", href: "/shoes", title: "All road running shoes", sub: "No trail shoes yet", image: null },
      { kind: "shoe", href: "/shoes/best", title: "Best running shoes", sub: "For the road, by use, fit and price", image: null }
    ]
  ],
  [/\b(kids?|child(ren)?s?|toddlers?|youth|boys|girls)\b(?=.*\bshoes?\b)/, () => "We only list adult shoes.", SHOE_PAGES],
  [
    /\b(shin splints?|runner'?s knee|plantar \w+|fasciitis|achilles\w*( tendon\w*)?|tendon[io]tis|it band( syndrome)?|stress fractures?|bunions?|sciatica|injur\w+|(knee|foot|heel|hip|back|ankle|shin|calf) pain|sprain\w*)\b/,
    (match) => `We don't cover ${match}. For pain or an injury, see a doctor or physical therapist.`,
    []
  ],
  [
    /\b(hurts?|hurting|pain|painful|sore|aching|aches|numb|numbness|blisters?)\b(?=.*\b(shoes?|foot|feet|toes?|knees?|heels?|shins?|hips?|back|ankles?|cal(f|ves)|legs?)\b)|(?<=\b(shoes?|foot|feet|toes?|knees?|heels?|shins?|hips?|back|ankles?|cal(f|ves)|legs?)\b.*)\b(hurts?|hurting|pain|painful|sore|aching|aches|numb|numbness|blisters?)\b/,
    () => "These can help with how a shoe fits. If it doesn't go away, see a doctor or physical therapist.",
    [
      { kind: "guide", href: "/rundown/how-to-lace-running-shoes-for-heel-slip-and-pressure", title: "How to Lace Running Shoes", sub: "Heel slip, a wide forefoot and pressure on top of the foot", image: null },
      SHOE_PAGES[0]
    ]
  ],
  [/^watch(es)?$|\b(garmin|coros|fitbit|suunto|strava|apple|gps|running|smart|heart rate) ?(watch(es)?|monitors?)\b|\b(garmin|coros|fitbit|suunto|strava)\b/, () => "We don't cover watches or running apps yet. These are the tools we have.", []],
  [/\b(track|cross country|xc|running) (spikes?|flats?)\b|^spikes?$/, () => "We don't list spikes. Every shoe here is a road shoe.", [
    { kind: "shoe", href: "/shoes/best/race-day-shoes", title: "Best race day shoes", sub: "Road racers, most popular first", image: null }
  ]],
  [/\btraining plans?\b/, () => "We don't have training plans. These guides and charts cover weekly miles, long runs and pacing.", []]
];

/** An honest line for a search we can't answer, with the nearest pages we do have. */
export function gapFor(query: string) {
  const text = query.toLowerCase().replace(/’/g, "'");
  for (const [pattern, line, hits] of GAPS) {
    const match = text.match(pattern);
    // An injury with the word "shoes" still gets the shoe pages.
    if (match) return { note: line(match[0]), hits: hits.length || !/\bshoes?\b/.test(text) ? hits : SHOE_PAGES, pattern: new RegExp(pattern, "g") };
  }
  return null;
}

/* ---------- Numbers ---------- */

const RACES: [string, RegExp][] = [
  ["half-marathon", /\bhalf[ -]marathons?\b|\bhalf\b|\bhm\b|\b13\.1\b/],
  ["marathon", /\bmarathons?\b|\b26\.2\b/],
  ["15k", /\b15 ?k\b/],
  ["10k", /\b10 ?k\b/],
  ["50k", /\b50 ?k\b/],
  ["5k", /\b5 ?k\b/],
  ["10-mile", /\b10[ -]?mile(r|s)?\b(?! pace)/]
];
const raceName = (slug: string) => CHARTS.find((c) => c.race.slug === slug)?.name ?? slug;

const MUSIC = /\b(songs?|music|playlists?|tracks?|tunes?|bpm|beats?|tempo|listen|cadence)\b/;
const FOOD = /\b(gels?|fuel\w*|carbs?|eat|nutrition|food|drink|chews?)\b/;

const pad = (n: number) => String(n).padStart(2, "0");
const hit = (kind: SearchHit["kind"], href: string, title: string, sub: string): SearchHit => ({ kind, href, title, sub, image: null });
const paceClock = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${pad(Math.round(seconds) % 60)}`;

/** "3:30", "4 hour", "sub 20", "3h30", "45 minutes" as minutes, for the race it goes with. Null when it isn't a finish time. */
function finishTime(text: string, race: string | null): { minutes: number; race: string } | null {
  const short = race === "5k" || race === "10k" || race === "15k";
  let minutes: number | null = null;
  const clock = text.match(/\b(\d{1,3}):(\d{2})(?::(\d{2}))?\b/);
  const hours = text.match(/\b(\d{1,2})(?:\.(5))? ?-?(?:hours?|hrs?|h)\b(?: ?(?:and )?(\d{1,2}) ?(?:minutes?|mins?|m)?\b)?/);
  const mins = text.match(/\b(\d{2,3}) ?-?(?:minutes?|mins?)\b/);
  // "under 3" is a time only next to a race: it can also be minutes of a song, ounces or a price.
  const sub = text.match(
    race
      ? /\b(?:sub|under|break|breaking|below)[ -]?(\d{1,2})\b(?! ?(?:k|miles?|mi|oz|ounces?|mm|g|grams?|minutes?|mins?|bucks|dollars)\b)/
      : /\b(?:sub|break|breaking)[ -]?(\d{1,2})\b(?! ?(?:k|miles?|mi|oz|ounces?|mm|g|grams?|minutes?|mins?|bucks|dollars)\b)/
  );
  if (clock) {
    const a = Number(clock[1]), b = Number(clock[2]);
    // "25:00" is minutes for a 5K; "3:30" is hours for a marathon.
    minutes = clock[3] || !(short && a >= 12) ? a * 60 + b + (clock[3] ? Number(clock[3]) / 60 : 0) : a + b / 60;
  } else if (hours) minutes = Number(hours[1]) * 60 + (hours[2] ? 30 : 0) + Number(hours[3] ?? 0);
  else if (mins) minutes = Number(mins[1]);
  else if (sub) {
    const n = Number(sub[1]);
    minutes = n <= 6 ? n * 60 : n;
    race ??= n <= 1 ? "10k" : n === 2 ? "half-marathon" : n <= 6 ? "marathon" : n < 36 ? "5k" : "10k";
  }
  if (minutes === null || !race) return null;
  const miles = CHARTS.find((c) => c.race.slug === race)?.race.miles;
  // Nobody runs faster than 3:30 a mile, and slower than 25:00 isn't a race time.
  if (!miles || minutes / miles < 3.5 || minutes / miles > 25) return null;
  return { minutes, race };
}

export type MusicPages = { bpms: number[]; paces: { slug: string; seconds: number; unit: "mile" | "km"; label: string }[] };

/** What the numbers in a search ask for, surest first. */
export function readNumbers(query: string, music: MusicPages): { hits: SearchHit[]; bpm: number | null } {
  const text = ` ${query.toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ").trim()} `;
  const hits: SearchHit[] = [];
  const race = RACES.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
  const aboutMusic = MUSIC.test(text);

  // Beats and steps a minute.
  const beats = text.match(/\b(\d{2,3}) ?-?(?:bpm|beats|spm|steps)\b/) ?? text.match(/\b(?:bpm|cadence|tempo|spm)(?: of| at)? (\d{2,3})\b/);
  const bpm = beats && Number(beats[1]) >= 50 && Number(beats[1]) <= 220 ? Number(beats[1]) : null;
  if (bpm) {
    if (music.bpms.includes(bpm)) hits.push(hit("song", `/music/bpm/${bpm}`, `${bpm} BPM running songs`, `Songs for ${bpm} steps a minute`));
    else if (music.bpms.includes(bpm * 2)) hits.push(hit("song", `/music/bpm/${bpm * 2}`, `${bpm} BPM songs for ${bpm * 2} steps a minute`, "Two steps to every beat"));
    else hits.push(hit("song", "/music", `${bpm} BPM doesn't match a running stride`, "Running steps land on 140 to 200 BPM, or half that"));
    return { hits, bpm };
  }

  // Temperature. A bare "40f" counts; "5c" does too. "40-50 degrees" dresses for the 40.
  const degreesText = text.replace(/(\d{1,3}) ?(?:-|–|to) ?\d{1,3}(?= ?(?:°|º|degrees?\b|deg\b))/, "$1");
  const heat = degreesText.match(/(?:^|\s)(-|minus |negative )?(\d{1,3}) ?(?:°|º|degrees?\b|deg\b) ?(f\b|c\b|fahrenheit|celsius|centigrade)?/) ?? degreesText.match(/(?:^|\s)(-|minus |negative )?(\d{1,3}) ?(f|c|fahrenheit|celsius)\b/);
  if (heat) {
    const value = Number(heat[2]) * (heat[1] ? -1 : 1), celsius = heat[3]?.startsWith("c") ?? false;
    const temp = celsius ? toF(value) : value;
    if (temp >= -22 && temp <= 113) {
      hits.push(hit("tool", `/tools/attire-guide?t=${value}${celsius ? "&u=c" : ""}#tool`, `What to wear running at ${value}°${celsius ? "C" : "F"}`, outfitList(outfitFor({ temp, wind: 6 }))));
      return { hits, bpm };
    }
    // Colder or hotter than the tool goes, and still about the weather.
    if (temp >= -80 && temp <= 135) {
      hits.push(hit("tool", "/tools/attire-guide", "What to wear running", "From -22°F to 113°F, with wind and rain"));
      return { hits, bpm };
    }
  }

  // Treadmill speed.
  const speed = text.match(/\b(\d{1,2}(?:\.\d{1,2})?) ?(mph|kph|kmh|km\/h)\b/);
  if (speed && Number(speed[1]) >= 2) {
    const mile = speed[2] === "mph" ? 3600 / Number(speed[1]) : 3600 / (Number(speed[1]) / 1.609344);
    hits.push(hit("tool", "/pace-chart/treadmill", `${speed[1]} ${speed[2] === "mph" ? "mph" : "km/h"} is ${paceClock(mile)} a mile`, "Treadmill pace chart"));
    return { hits, bpm };
  }

  // A pace: "8:30 mile", "10 minute mile", "5:30/km". "4 hour marathon pace" isn't one.
  const pace =
    text.match(/\b(\d{1,2}):(\d{2}) ?-?(?:min(?:ute)?s? ?)?(?:\/|per |a |an )? ?(miles?|mi|km|kilometers?)\b/) ??
    text.match(/\b(\d{1,2})() ?-?min(?:ute)?s? ?-?(?:\/|per |a |an )? ?(miles?|mi|km|kilometers?)\b/) ??
    (race ? null : text.match(/\b(\d{1,2}):(\d{2})() pace\b/));
  if (pace) {
    const seconds = Number(pace[1]) * 60 + Number(pace[2] || 0);
    const unit = pace[3].startsWith("k") ? "km" : "mile";
    if (seconds >= 180 && seconds <= 1500) {
      const label = `${paceClock(seconds)} ${unit === "km" ? "per km" : "a mile"}`;
      const near = music.paces.filter((p) => p.unit === unit).sort((a, b) => Math.abs(a.seconds - seconds) - Math.abs(b.seconds - seconds))[0];
      const songs = near && Math.abs(near.seconds - seconds) <= 30 ? [hit("song", `/music/pace/${near.slug}`, `Songs for ${label}`, near.seconds === seconds ? "Matched to a typical stride at that pace" : `The nearest list is ${near.label}`)] : [];
      const chart = [hit("tool", "/pace-chart", `${label}: finish times`, "5K, 10K, half and marathon at every pace")];
      hits.push(...(aboutMusic ? [...songs, ...chart] : [...chart, ...songs]));
      return { hits, bpm };
    }
  }

  // A finish time.
  const goal = finishTime(text, race);
  if (goal) {
    const whole = Math.round(goal.minutes);
    const time = whole < 60 ? `${whole}-minute` : whole % 60 ? `${Math.floor(whole / 60)}:${pad(whole % 60)}` : `${whole / 60}-hour`;
    const page = GOALS.find((g) => g.chart.race.slug === goal.race && Math.abs(g.minutes - goal.minutes) < 0.5);
    const pacing = page
      ? hit("tool", goalPath(page), `${goalTitle(page)} Pace`, "Splits and a printable pace band")
      : hit("tool", `/tools/pace-calculator?race=${goal.race}&sec=${Math.round(goal.minutes * 60)}`, `${time} ${raceName(goal.race)}: pace and splits`, "Set in the pace calculator");
    const plan = RACE_DEFS.find((r) => r.slug === goal.race);
    // Fuel plans come in 15-minute steps.
    const slot = plan ? planTimesFor(plan).find((t) => Math.abs(t - goal.minutes) <= 7.5) : undefined;
    const fuel = plan && slot ? [hit("fuel", `/fuel/plan/${plan.slug}/${finishSlug(slot)}`, `Fuel plan for a ${finishSlug(slot).replace("-", ":")} ${raceName(goal.race).toLowerCase().replace(/(\d+)k/, "$1K")}`, "What to take, and when")] : [];
    hits.push(...(FOOD.test(text) ? [...fuel, pacing] : [pacing]));
  }
  return { hits, bpm };
}

/** "shoes under $100", "running shoes under 130". */
export function priceLimit(query: string) {
  const text = query.toLowerCase();
  const under = text.match(/\b(?:under|below|less than|up to|max|cheaper than) ?\$? ?(\d{2,3})\b(?! ?(?:g|grams?|calories|kcal|oz|mg|bpm|minutes?|hours?))/) ??
    // "$150 to $200" asks for up to 200. "over $200" asks for the opposite.
    text.match(/\$ ?\d{2,3} ?(?:-|–|to|and) ?\$? ?(\d{2,3})\b/) ??
    (/\b(?:over|above|more than|at least|from|minimum|min)\b/.test(text) ? null : text.match(/\$ ?(\d{2,3})\b/));
  const limit = under ? Number(under[1]) : null;
  return limit && limit >= 40 && limit <= 400 && /\b(shoes?|trainers?|sneakers?)\b/.test(text) ? limit : null;
}
