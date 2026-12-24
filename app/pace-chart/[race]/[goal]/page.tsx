import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import {
  GOALS,
  clockSeconds,
  equivalents,
  findGoal,
  goalCheckpoints,
  goalFuelPath,
  goalFuelText,
  goalGuides,
  goalName,
  goalPath,
  goalTitle,
  goalsFor,
  kmSplits,
  mileSplits,
  perKm,
  secondsPerMile,
  treadmillFor,
  type Goal
} from "@/lib/content/pace-chart";
import { PACES } from "@/lib/content/music";
import { ChartCrumbs, ChartNav } from "../../pace-chart-ui";
import s from "../../pace-chart.module.css";

export const dynamicParams = false;

export function generateStaticParams(): { race: string; goal: string }[] {
  return GOALS.map((goal) => ({ race: goal.chart.race.slug, goal: goal.slug }));
}

type Props = { params: Promise<{ race: string; goal: string }> };

const perMile = (goal: Goal) => clockSeconds(secondsPerMile(goal));

/** "10K in 56:53, halfway in 2:00:00 and 20 miles in 3:03:04" */
const checkpointText = (goal: Goal) => {
  const parts = goalCheckpoints(goal).map((c) => `${c.label === "Halfway" ? "halfway" : c.label} in ${c.time}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
};

/** The music pace page closest to this pace, if one is within 20 seconds a mile. */
const songsFor = (goal: Goal) => {
  const pace = secondsPerMile(goal);
  const best = PACES.filter((p) => p.unit === "mile").sort(
    (a, b) => Math.abs(a.seconds - pace) - Math.abs(b.seconds - pace)
  )[0];
  return best && Math.abs(best.seconds - pace) <= 20 ? best : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { race, goal: slug } = await params;
  const goal = findGoal(race, slug);
  if (!goal) return { title: "Page Not Found", robots: { index: false, follow: true } };
  const miles = goal.chart.race.miles.toFixed(1);
  return pageMetadata({
    title: `${goalTitle(goal)} Pace: ${perMile(goal)} a Mile, With Every Split`,
    description: `A ${goalName(goal)} is ${perMile(goal)} a mile (${perKm(goal)} per km) for all ${miles} miles. Every mile and km split, the treadmill speed, and what the same effort runs at other distances.`,
    path: goalPath(goal)
  });
}

export default async function GoalPacePage({ params }: Props) {
  const { race, goal: slug } = await params;
  const goal = findGoal(race, slug);
  if (!goal) notFound();
  const { chart } = goal;
  const name = goalName(goal);
  const chartPath = `/pace-chart/${chart.race.slug}`;
  const miles = mileSplits(goal);
  const kms = kmSplits(goal);
  const fuelPath = goalFuelPath(goal);
  const songs = songsFor(goal);
  const belt = treadmillFor(goal);
  const others = goalsFor(chart).filter((g) => g !== goal);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs
            crumbs={[
              { name: "Pace charts", path: "/pace-chart" },
              { name: `${chart.name} pace chart`, path: chartPath },
              { name, path: goalPath(goal) }
            ]}
          />
          <h1>{name.charAt(0).toUpperCase() + name.slice(1)} pace</h1>
          <p className="page-hero-sub">
            Run {perMile(goal)} a mile, or {perKm(goal)} per km, for all {chart.race.miles.toFixed(1)} miles. That
            puts you through {checkpointText(goal)}.
          </p>
          <ChartNav current={null} />
        </div>
      </section>

      <section className="container">
        <dl className={s.facts}>
          <div>
            <dt>Per mile</dt>
            <dd>{perMile(goal)}</dd>
          </div>
          <div>
            <dt>Per km</dt>
            <dd>{perKm(goal)}</dd>
          </div>
          <div>
            <dt>Treadmill</dt>
            <dd>{belt.fast.mph} mph</dd>
          </div>
          <div>
            <dt>Finish</dt>
            <dd>{clockSeconds(goal.minutes * 60)}</dd>
          </div>
        </dl>
        {belt.slow ? (
          <p>
            Treadmills move in tenths. {belt.fast.mph} mph finishes in {belt.fast.finish}, and {belt.slow.mph} mph
            takes {belt.slow.finish}.
          </p>
        ) : null}

        <Link className="btn btn-flare" href={`/tools/pace-calculator?race=${chart.race.slug}&t=${goal.minutes}#plan`}>
          Print a pace band &amp; plan this race →
        </Link>

        <div className={s.twoTables}>
          <div className="table-wrap">
            <table className={`results-table ${s.table}`}>
              <caption className="sr-only">{name} time at every mile</caption>
              <thead>
                <tr>
                  <th scope="col">Mile</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {miles.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label.replace("Mile ", "")}</th>
                    <td>{row.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-wrap">
            <table className={`results-table ${s.table}`}>
              <caption className="sr-only">{name} time at every kilometer marker</caption>
              <thead>
                <tr>
                  <th scope="col">Km</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {kms.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label.replace(" km", "")}</th>
                    <td>{row.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section container prose-block">
        <h2>The same effort at other distances</h2>
        <div className="table-wrap">
          <table className={`results-table ${s.table}`}>
            <thead>
              <tr>
                <th scope="col">Race</th>
                <th scope="col">About</th>
              </tr>
            </thead>
            <tbody>
              {equivalents(goal).map((row) => (
                <tr key={row.chart.race.slug}>
                  <th scope="row">
                    <Link href={`/pace-chart/${row.chart.race.slug}`}>{row.chart.name}</Link>
                  </th>
                  <td>{row.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          These are what the middle runner ran in a study of 2,303 runners. A marathon time assumes about 30 miles a
          week of training. See your likely range in the{" "}
          <Link href="/tools/race-time-predictor">race time predictor</Link>.
        </p>

        <h2>Plan the rest of the race</h2>
        <ul>
          {fuelPath ? (
            <li>
              <Link href={fuelPath}>{goalFuelText(goal)}</Link>
            </li>
          ) : null}
          {songs ? (
            <li>
              <Link href={`/music/pace/${songs.slug}`}>Songs for {songs.label}</Link>, about {songs.center} steps a
              minute
            </li>
          ) : null}
          <li>
            <Link href={`/pace-chart/treadmill?mph=${belt.fast.mph}`}>{belt.fast.mph} mph on the treadmill calculator</Link>,
            with incline and calories
          </li>
          {goalGuides(goal).map((g) => (
            <li key={g.slug}>
              <Link href={`/rundown/${g.slug}`}>{g.text}</Link>
            </li>
          ))}
        </ul>
        <p>
          The splits assume the same pace all the way. For a different finish time, see the{" "}
          <Link href={chartPath}>{chart.name.toLowerCase()} pace chart</Link> or the{" "}
          <Link href="/tools/pace-calculator">pace calculator</Link>.
        </p>

        <h2>Other {chart.name === "Half marathon" ? "half marathon" : chart.name} goals</h2>
        <div className={`chips ${s.jump}`}>
          {others.map((g) => (
            <Link key={g.slug} className="chip" href={goalPath(g)}>
              {goalName(g).replace(/ (5K|10K|half marathon|marathon)$/, "")}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
