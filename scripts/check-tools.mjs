// npm run check:tools: every tool and the catalog, tested against the live
// site. Runs the offline logic checks, then production checks. Exit 1 on any
// failure. The daily GitHub Action (.github/workflows/check-tools.yml) opens
// an issue with the report when this fails.
//   npm run check:tools                   logic, catalog and tool checks against https://runnertoolkit.com
//   npm run check:tools -- --skip=ui      leave out a step (logic, catalog, ui)
//   npm run check:tools -- --with=sitemap also load every sitemap URL. Thousands of requests: run it
//                                         by hand, never on a schedule. It renders every uncached page
//                                         (ISR writes, function CPU) and set off Vercel's "CDN Requests
//                                         increased" alert on Dec 18 2026.
// Production needs RTK_CHECK_KEY (see scripts/check-live.mjs).
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const origin = "https://runnertoolkit.com";
const skip = new Set((process.argv.find((a) => a.startsWith("--skip=")) ?? "").slice(7).split(",").filter(Boolean));
const extra = new Set((process.argv.find((a) => a.startsWith("--with=")) ?? "").slice(7).split(",").filter(Boolean));
const steps = [
  { id: "logic", name: "Shoe Finder logic (every answer combination)", args: ["scripts/check-shoe-finder.cjs"] },
  { id: "logic", name: "Fuel plan logic", args: ["scripts/check-fuel-plans.mjs"] },
  { id: "logic", name: "Pace band and Boston logic", args: ["scripts/check-pace-bands.mjs"] },
  { id: "logic", name: "Treadmill, incline and calorie logic", args: ["scripts/check-run-math.mjs"] },
  { id: "logic", name: "Race predictor and zone 2 logic", args: ["scripts/check-race-predict.mjs"] },
  { id: "logic", name: "Race date and calendar file", args: ["scripts/check-race-calendar.mjs"] },
  { id: "logic", name: "Clothing rules", args: ["scripts/check-outfit.mjs"] },
  { id: "logic", name: "Forecast reading", args: ["scripts/check-forecast.mjs"] },
  { id: "logic", name: "Site search rules", args: ["scripts/check-search-rules.mjs"] },
  { id: "logic", name: "Music mixes and order", args: ["scripts/check-music.mjs"] },
  { id: "logic", name: "Saved mixes and accounts", args: ["scripts/check-saved-mixes.mjs"] },
  { id: "logic", name: "Comparisons, lists and shoe names", args: ["scripts/check-shoe-pages.mjs"] },
  { id: "logic", name: "Store links", args: ["scripts/check-store-links.mjs"] },
  { id: "logic", name: "Version change facts", args: ["scripts/catalog/check-facts.mjs"] },
  { id: "logic", name: "Every shoe finished", args: ["scripts/catalog/check-complete.mjs"] },
  { id: "logic", name: "Shoe X-Ray: listed shoes still match their pages", args: ["scripts/xray/check.mjs"] },
  { id: "logic", name: "Shoe X-Ray: heights, rules and cards", args: ["scripts/xray/test.mjs"] },
  { id: "logic", name: "Spotify export logic", args: ["scripts/check-spotify-export.mjs"] },
  { id: "catalog", name: "Catalog, shoe, compare, music, fuel and pace pages on production", args: ["scripts/check-live.mjs", origin] },
  { id: "ui", name: "Tools in Chrome on production", args: ["scripts/check-tools-ui.mjs", origin] },
  { id: "sitemap", optIn: true, name: "Every sitemap URL on production", args: ["scripts/check-discovery.mjs", origin] }
];

const results = [];
const started = Date.now();
for (const step of steps) {
  if (skip.has(step.id) || (step.optIn && !extra.has(step.id))) continue;
  console.log(`\n━━ ${step.name}`);
  const t = Date.now();
  let output = "";
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", ...step.args], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (chunk) => { output += chunk; process.stdout.write(chunk); });
    }
    child.on("close", resolve);
  });
  results.push({ ...step, ok: code === 0, seconds: Math.round((Date.now() - t) / 1000), output });
}

const failed = results.filter((r) => !r.ok);
console.log(`\n━━ Summary (${Math.round((Date.now() - started) / 1000)} s)`);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name} (${r.seconds} s)`);
console.log(failed.length ? `\n${failed.length} of ${results.length} checks failed.` : `\nAll ${results.length} checks passed, 0 failures.`);

if (process.env.CHECK_REPORT) {
  const tail = (text) => text.trim().split("\n").slice(-40).join("\n");
  writeFileSync(process.env.CHECK_REPORT, [
    `npm run check:tools found ${failed.length} failing check${failed.length === 1 ? "" : "s"} against ${origin}.`,
    "",
    ...results.map((r) => `- ${r.ok ? "✅" : "❌"} ${r.name}`),
    "",
    ...failed.flatMap((r) => [`### ${r.name}`, "", "```", tail(r.output), "```", ""])
  ].join("\n"));
}
process.exit(failed.length ? 1 : 0);
