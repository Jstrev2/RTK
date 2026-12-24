// Average and median marathon times by age and sex, for /pace-chart/average-marathon-time.
//   node scripts/marathon-by-age.mjs <all_marathons_final.csv>
// Data: Albrecht, Ring-Jarvi and Hammerling, "Marathon Data 2000-2019", CC BY 4.0,
// https://doi.org/10.5281/zenodo.6959864 (354 MB, md5 fa8b968dd125a5fb298f0a3e434df82f).
// The paper behind it: https://doi.org/10.1371/journal.pone.0283851
//
// Uses 2015 to 2019, drops exact repeats of a row, and leaves out Honolulu: it has
// no time limit and half its finishers take over six hours. Without it the 2019
// averages match RunRepeat's national ones (4:39 all, 4:28 men, 4:54 women)
// within a minute.
// Only totals are printed. Names are read to find repeats and are not kept.
import fs from "node:fs";
import readline from "node:readline";

const file = process.argv[2];
if (!file) throw new Error("Pass the path to all_marathons_final.csv");
const FIRST = 2015;
const GROUPS = ["18-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60-64", "65-69", "70-74", "75+"];
const groupOf = (value) => (value === "75-79" || value === "80+" ? "75+" : value);

// Some place names hold line breaks inside quotes, so a row can span lines.
async function* records(path) {
  let row = "";
  for await (const line of readline.createInterface({ input: fs.createReadStream(path), crlfDelay: Infinity })) {
    row = row ? `${row}\n${line}` : line;
    if ((row.split('"').length - 1) % 2) continue;
    yield row;
    row = "";
  }
}
const cells = (line) => {
  const out = [];
  let cell = "", quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { out.push(cell); cell = ""; }
    else cell += char;
  }
  return [...out, cell];
};
const clock = (minutes) => {
  const t = Math.round(minutes * 60);
  return `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
const at = (sorted, share) => {
  const spot = (sorted.length - 1) * share;
  const low = Math.floor(spot);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (spot - low);
};
const summary = (times) => {
  const sorted = Float64Array.from(times).sort();
  return { finishes: sorted.length, average: clock(sorted.reduce((a, b) => a + b, 0) / sorted.length), median: clock(at(sorted, 0.5)), fastQuarter: clock(at(sorted, 0.25)) };
};

const bySex = { M: [], F: [] };
const byAge = {};
const in2019 = { M: [], F: [] };
const seen = new Set();
let head, repeats = 0;
for await (const record of records(file)) {
  const row = cells(record);
  if (!head) { head = Object.fromEntries(row.map((name, i) => [name, i])); continue; }
  const get = (name) => row[head[name]];
  const year = Number(get("Year"));
  const minutes = Number(get("Time"));
  if (!(year >= FIRST) || get("Marathon") === "Honolulu" || !(minutes > 120)) continue;
  const key = ["Name", "Time", "Year", "Marathon", "Sex", "Age"].map(get).join("|");
  if (seen.has(key)) { repeats++; continue; }
  seen.add(key);
  const sex = get("Sex");
  bySex[sex].push(minutes);
  if (year === 2019) in2019[sex].push(minutes);
  const age = groupOf(get("Agegroup"));
  if (GROUPS.includes(age)) ((byAge[age] ??= { M: [], F: [] })[sex]).push(minutes);
}

const both = (sets) => sets.M.concat(sets.F);
console.log("Repeats dropped:", repeats);
console.log("All:", summary(both(bySex)), "\nMen:", summary(bySex.M), "\nWomen:", summary(bySex.F));
console.log("2019 only:", summary(both(in2019)).average, "men", summary(in2019.M).average, "women", summary(in2019.F).average);
for (const hours of [3, 3.5, 4, 4.5, 5, 6]) {
  const share = (times) => ((100 * times.filter((t) => t < hours * 60).length) / times.length).toFixed(1);
  console.log(`Under ${hours} h: men ${share(bySex.M)}%, women ${share(bySex.F)}%, all ${share(both(bySex))}%`);
}
for (const age of GROUPS) {
  const [men, women] = [summary(byAge[age].M), summary(byAge[age].F)];
  console.log(JSON.stringify([age.replace("-", " to "), men.average, men.median, women.average, women.median]), men.finishes + women.finishes);
}
