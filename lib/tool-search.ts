import { CHARTS, GOALS, goalPath, goalTitle } from "@/lib/content/pace-chart";
import type { SearchHit } from "./search";

type Entry = [string, string, string, string];
const tools: Entry[] = [
  ["/tools/pace-calculator", "Running pace calculator", "Finish time, mile and km splits, printable bands", "pace per mile speed mph kmh kph min km run conversion converter race predictor wristband"],
  ["/tools/shoe-selector", "Running shoe finder", "Match shoes to your run, fit and budget", "find my running shoes quiz chooser selector"],
  ["/tools/fueling", "Fuel Finder", "Race fuel calculator and packing list", "fueling fuelling plan marathon half nutrition carbs how many energy gels per hour"],
  ["/tools/music", "Music Finder", "Build a running playlist", "songs cadence bpm spotify music generator"],
  ["/tools/attire-guide", "What to wear running", "Clothing by temperature, wind and rain", "weather outfit clothes attire guide"],
  ["/pace-chart/boston-qualifying-times", "Boston Marathon qualifying times", "2028 standards and pace calculator", "bq qualify qualifier buffer cutoff age"],
  ["/pace-chart/average-half-marathon-time", "Average half marathon time", "Median finish times and splits by age", "typical average half-marathon pace"],
  ["/pace-chart", "Running pace charts", "Compare finish times across distances", "running splits pace chart"],
  ["/pace-chart/treadmill", "Treadmill pace chart", "Speed to minutes per mile or km", "mph kmh kph converter treadmill pace"],
  ["/music/artists", "Running songs by artist", "Find an artist and preview songs by BPM", "music artists"],
  ["/shoes/best", "Best running shoes", "Ranked by use, fit and price", "compare running shoes rankings"],
  ["/fuel", "Race fuel catalog", "Compare gels, chews and drink mixes", "caffeine sodium energy gels"]
];
for (const chart of CHARTS) {
  tools.push(["/pace-chart/" + chart.race.slug, chart.name + " pace chart", "Pace and splits by finish time", "running"]);
}

const goals: Entry[] = GOALS.map((goal) => {
  const hours = Math.floor(goal.minutes / 60);
  const minutes = String(goal.minutes % 60).padStart(2, "0");
  return [goalPath(goal), goalTitle(goal) + " Pace", "Splits and a printable pace band",
    (hours ? hours + ":" + minutes : goal.minutes + ":00") + " goal"];
});

const normalize = (s: string) => s.toLowerCase().replace(/-/g, " ").replace(/\bhours?\b/g, "hour")
  .replace(/\bmins?\b|\bminutes?\b/g, "minute").trim();

export function searchTools(query: string, limit = 5): SearchHit[] {
  const q = normalize(query);
  const words = q.split(/\s+/).filter((w) => w && !["for", "a", "the", "to"].includes(w));
  if (!words.length) return [];
  const matches = ([, title, sub, keywords]: Entry) => {
    const text = normalize([title, sub, keywords].join(" "));
    return words.every((w) => /^\d/.test(w) ? text.split(/\s+/).includes(w) : text.includes(w));
  };
  const targets = /\d/.test(q) ? goals.filter(matches) : [];
  return [...targets, ...tools.filter(matches)]
    .sort((a, b) => Number(normalize(b[1]).includes(q)) - Number(normalize(a[1]).includes(q)))
    .slice(0, limit)
    .map(([href, title, sub]) => ({ kind: "tool", href, title, sub, image: null }));
}
