// Accessibility check of local pages with axe-core, in the installed Chrome.
//   node scripts/dev/axe.mjs [--axe <axe.min.js>] [--base http://localhost:3100] [--mobile | --desktop]
//                            [--json <file>] [--best-practice] [--max 5] /shoes /tools/music
// Checks each page at 390x844 and 1280x900 and prints every WCAG 2.2 A/AA
// failure with its selectors, plus what axe could not decide ("review"). Exits 1
// when a page has a failure or cannot be checked.
//
// --axe takes the path to any axe-core build. Without it, the copy that comes
// with eslint-config-next in node_modules is used.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const take = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  if (value === undefined) throw new Error(`--${name} needs a value`);
  return value;
};
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return false;
  args.splice(at, 1);
  return true;
};

const axePath = path.resolve(take("axe", "") || createRequire(import.meta.url).resolve("axe-core/axe.min.js"));
const base = take("base", "http://localhost:3100").replace(/\/$/, "");
const jsonFile = take("json", "");
const max = Number(take("max", "5"));
const mobileOnly = flag("mobile");
const desktopOnly = flag("desktop");
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", ...(flag("best-practice") ? ["best-practice"] : [])];
// Git Bash rewrites "/shoes" to "C:/Program Files/Git/shoes"; undo that.
const paths = args.map((p) => p.replace(/^[A-Z]:\/Program Files\/Git/i, "")).map((p) => (p.startsWith("/") ? p : `/${p}`));
if (!paths.length) {
  console.error("Give at least one page path, for example /shoes");
  process.exit(2);
}

const axe = fs.readFileSync(axePath, "utf8");
const SIZES = [
  { name: "mobile", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1280, height: 900 } }
].filter((size) => (mobileOnly ? size.name === "mobile" : desktopOnly ? size.name === "desktop" : true));

const report = [];
const totals = new Map();
let broken = 0;

const browser = await chromium.launch({ channel: "chrome", headless: true });
for (const { name, ...options } of SIZES) {
  const context = await browser.newContext({ ...options, locale: "en-US", timezoneId: "America/Chicago", reducedMotion: "reduce", bypassCSP: true });
  await context.route(/google-analytics\.com|googletagmanager\.com|\/_vercel\//, (route) => route.abort());
  for (const p of paths) {
    const page = await context.newPage();
    try {
      const response = await page.goto(base + p, { waitUntil: "load", timeout: 60000 });
      // Client-side parts (playlist, account state) need a moment after load.
      await page.waitForTimeout(1500);
      await page.addScriptTag({ content: axe });
      const result = await page.evaluate(
        (values) => window.axe.run(document, { runOnly: { type: "tag", values }, resultTypes: ["violations", "incomplete"] }),
        tags
      );
      const slim = (rules) =>
        rules.map((rule) => ({
          id: rule.id,
          impact: rule.impact,
          help: rule.help,
          nodes: rule.nodes.map((node) => ({
            target: node.target.flat().join(" >>> "),
            html: node.html.slice(0, 200),
            why: [...node.any, ...node.all, ...node.none].map((check) => check.message).join("; ")
          }))
        }));
      const entry = { path: p, size: name, status: response?.status(), violations: slim(result.violations), review: slim(result.incomplete) };
      report.push(entry);
      const count = entry.violations.reduce((n, rule) => n + rule.nodes.length, 0);
      console.log(`\n${entry.status} ${name} ${p}: ${entry.violations.length} rules failed, ${count} elements`);
      for (const rule of entry.violations) {
        const total = totals.get(rule.id) ?? { impact: rule.impact, help: rule.help, elements: 0, pages: 0 };
        total.elements += rule.nodes.length;
        total.pages += 1;
        totals.set(rule.id, total);
        console.log(`  ${rule.impact} ${rule.id} (${rule.nodes.length}): ${rule.help}`);
        for (const node of rule.nodes.slice(0, max)) console.log(`    ${node.target}\n      ${node.why}`);
        if (rule.nodes.length > max) console.log(`    and ${rule.nodes.length - max} more`);
      }
      const unsure = entry.review.map((rule) => `${rule.id} (${rule.nodes.length})`).join(", ");
      if (unsure) console.log(`  review by hand: ${unsure}`);
    } catch (error) {
      broken++;
      console.log(`\n${name} ${p}: could not be checked: ${error.message.split("\n")[0]}`);
    }
    await page.close();
  }
  await context.close();
}
await browser.close();

console.log(`\n${report.length} page views checked with ${path.basename(axePath)}`);
for (const [id, total] of [...totals].sort((a, b) => b[1].elements - a[1].elements)) {
  console.log(`  ${id}: ${total.elements} elements on ${total.pages} page views (${total.impact}). ${total.help}`);
}
if (jsonFile) fs.writeFileSync(path.resolve(jsonFile), JSON.stringify(report, null, 2));
process.exit(totals.size || broken ? 1 : 0);
