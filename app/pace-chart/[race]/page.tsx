import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { CHARTS, chartRows, findChart, finishText, goalName as fullGoalName, goalPath, goalsFor, paceFor, type ChartDef } from "@/lib/content/pace-chart";
import { ChartCrumbs, ChartNav } from "../pace-chart-ui";
import s from "../pace-chart.module.css";

export const dynamicParams = false;

export function generateStaticParams(): { race: string }[] {
  return CHARTS.map((chart) => ({ race: chart.race.slug }));
}

type Props = { params: Promise<{ race: string }> };

const lower = (chart: ChartDef) => (chart.race.slug === "half-marathon" ? "half marathon" : chart.race.label);

/** "10K, halfway and 20 miles" */
const splitList = (chart: ChartDef) => {
  const labels = chart.splits.map((split) =>
    split.label === "Halfway" ? "halfway" : split.label === "Marathon" ? "the marathon mark" : split.label
  );
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : labels[0];
};

const stepWords = (step: number) => (step === 1 ? "one-minute" : step === 5 ? "five-minute" : `${step}-minute`);

/** "4-hour", "2-hour", "30-minute": how runners name a round goal. */
const goalName = (chart: ChartDef, minutes: number) =>
  minutes % 60 === 0 ? `${minutes / 60}-hour` : minutes < 60 ? `${minutes}-minute` : finishText(chart, minutes);

/** The goal most people search for: the 2-hour half, the 4-hour marathon. */
const headlineGoal = (chart: ChartDef) =>
  ({ "5k": 30, "10k": 60, "15k": 90, "10-mile": 90, "half-marathon": 120, marathon: 240, "50k": 360 })[chart.race.slug] ?? chart.goals[0];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const chart = findChart((await params).race);
  if (!chart) return { title: "Page Not Found", robots: { index: false, follow: true } };
  const goal = headlineGoal(chart);
  return pageMetadata({
    title: `${chart.name.replace(/\b[a-z]/g, (c) => c.toUpperCase())} Pace Chart: Pace and Splits for Every Finish Time`,
    description: `Pace per mile and per km for every ${lower(chart)} finish from ${finishText(chart, chart.from)} to ${finishText(chart, chart.to)}, with ${splitList(chart)} splits. A ${goalName(chart, goal)} ${lower(chart)} is ${paceFor(chart, goal)}.`,
    path: `/pace-chart/${chart.race.slug}`
  });
}

export default async function RacePaceChartPage({ params }: Props) {
  const chart = findChart((await params).race);
  if (!chart) notFound();
  const rows = chartRows(chart);
  const hasFuel = rows.some((row) => row.fuelPath);
  const path = `/pace-chart/${chart.race.slug}`;
  const goal = headlineGoal(chart);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs
            crumbs={[
              { name: "Pace calculator", path: "/tools/pace-calculator" },
              { name: "Pace charts", path: "/pace-chart" },
              { name: chart.name, path }
            ]}
          />
          <h1>{chart.name} pace chart</h1>
          <p className="page-hero-sub">
            {chart.distance ?? `A ${lower(chart)} is ${chart.race.miles.toFixed(1)} miles.`} Every finish from {finishText(chart, chart.from)} to{" "}
            {finishText(chart, chart.to)} in{" "}
            {stepWords(chart.step)} steps, with the pace per mile and per kilometer and your time at{" "}
            {splitList(chart)}. A {goalName(chart, goal)}{" "}
            {lower(chart)} is {paceFor(chart, goal)}.
          </p>
          {chart.race.slug === "5k" && (
            <p><Link className="text-link" href="/pace-chart/average-5k-time">Average 5K times by age →</Link></p>
          )}
          {chart.race.slug === "marathon" && (
            <>
              <p><Link className="text-link" href="/pace-chart/average-marathon-time">Average marathon times by age →</Link></p>
              <p><Link className="text-link" href="/pace-chart/boston-qualifying-times">Boston qualifying times and pace calculator →</Link></p>
            </>
          )}
          {chart.race.slug === "half-marathon" && (
            <p><Link className="text-link" href="/pace-chart/average-half-marathon-time">Average half marathon finish times by age →</Link></p>
          )}
          <ChartNav current={path} />
        </div>
      </section>

      <section className="container">
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">
              {chart.name} finish times with pace per mile, pace per kilometer and splits
            </caption>
            <thead>
              <tr>
                <th scope="col">Finish</th>
                <th scope="col">Per mile</th>
                <th scope="col">Per km</th>
                {chart.splits.map((split) => (
                  <th key={split.label} scope="col">
                    {split.label}
                  </th>
                ))}
                {hasFuel ? <th scope="col">Fuel</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.minutes} className={row.goal ? s.goal : undefined}>
                  <th scope="row">{row.finish}</th>
                  <td>{row.perMile}</td>
                  <td>{row.perKm}</td>
                  {row.splits.map((split, i) => (
                    <td key={chart.splits[i].label}>{split}</td>
                  ))}
                  {hasFuel ? (
                    <td>
                      {row.fuelPath ? (
                        <Link className={s.fuel} href={row.fuelPath}>
                          Plan
                        </Link>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section container prose-block">
        {goalsFor(chart).length ? (
          <>
            <h2>Every split for one goal</h2>
            <div className={`chips ${s.jump}`}>
              {goalsFor(chart).map((g) => (
                <Link key={g.slug} className="chip" href={goalPath(g)}>
                  {fullGoalName(g)}
                </Link>
              ))}
            </div>
          </>
        ) : null}
        <h2>How to use it</h2>
        <p>
          The pace in each row is the average pace for the whole race, and the splits assume you hold it from start
          to finish. Write the ones for your goal on your hand or set
          them as laps on your watch, and you&apos;ll know at each checkpoint whether you&apos;re ahead or behind.
          {hasFuel ? " The Plan links show how many gels that finish time takes and when to take them." : ""}
        </p>
        <p>
          For a time between the rows, or any other distance, use the{" "}
          <Link href="/tools/pace-calculator">pace calculator</Link>. To find songs that match your pace, try the{" "}
          <Link href="/tools/music">Music Finder</Link>.
        </p>
        {chart.guides.length ? (
          <>
            <h2>Read next</h2>
            <ul>
              {chart.guides.map((guide) => (
                <li key={guide.slug}>
                  <Link href={`/rundown/${guide.slug}`}>{guide.text}</Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </>
  );
}
