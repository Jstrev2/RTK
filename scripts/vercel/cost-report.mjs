#!/usr/bin/env node
// Daily Vercel usage cost for one project, by line item, from the billing API
// (the numbers behind the dashboard's Usage page). Days are Pacific days, as
// Vercel bills them. See VERCEL_COSTS.md.
//
//   node scripts/vercel/cost-report.mjs [since=2026-12-05] [until=today] [project=fun-run]
//
// Needs the Vercel CLI logged in to the team (npx vercel whoami).
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const today = new Date().toISOString().slice(0, 10);
const [since = "2026-12-05", until = today, project = "fun-run"] = process.argv.slice(2);

const SHORT = {
  buildCpuMinutes: "build",
  dataCacheWrite: "isrWrite",
  dataCacheRead: "isrRead",
  fluidCpuDuration: "fnCPU",
  fluidDuration: "fnMem",
  functionInvocation: "fnCalls",
  fastOriginTransfer: "origin",
  observabilityEvent: "obsEvents"
};
const COLS = Object.values(SHORT);

const days = [];
for (let d = new Date(`${since}T12:00:00Z`); d <= new Date(`${until}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
  days.push(d.toISOString().slice(0, 10));
}

async function day(date) {
  const win = process.platform === "win32";
  const { stdout } = await run(
    win ? "npx.cmd" : "npx",
    ["vercel", "billing", "usage", "--since", date, "--until", date, "--group-by", "project", "--json"],
    { maxBuffer: 64 * 1024 * 1024, shell: win }
  );
  const groups = JSON.parse(stdout).groupBy?.data ?? [];
  const mine = groups.find((g) => g.name === project);
  const services = (mine?.services ?? []).filter((s) => s.category === "usage" && s.cost > 0 && !s.included);
  const cost = {};
  const qty = {};
  for (const s of services) {
    const key = SHORT[s.product] ?? "other";
    cost[key] = (cost[key] ?? 0) + s.cost;
    qty[key] = (qty[key] ?? 0) + s.quantity;
  }
  return { date, total: services.reduce((sum, s) => sum + s.cost, 0), cost, qty };
}

const rows = [];
for (let i = 0; i < days.length; i += 5) rows.push(...(await Promise.all(days.slice(i, i + 5).map(day))));

console.log(`| Day (Pacific) | Total | ISR writes | Build min | ${COLS.join(" | ")} | other |`);
console.log(`|---|---:|---:|---:|${COLS.map(() => "---:").join("|")}|---:|`);
for (const r of rows) {
  const c = (k) => `$${(r.cost[k] ?? 0).toFixed(3)}`;
  console.log(
    `| ${r.date} | $${r.total.toFixed(2)} | ${Math.round(r.qty.isrWrite ?? 0).toLocaleString("en-US")} | ${Math.round(r.qty.build ?? 0)} | ${COLS.map(c).join(" | ")} | ${c("other")} |`
  );
}
