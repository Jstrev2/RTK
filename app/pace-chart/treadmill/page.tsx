import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CORE_CHARTS as CHARTS, treadmillRows } from "@/lib/content/pace-chart";
import { ChartCrumbs, ChartNav } from "../pace-chart-ui";
import s from "../pace-chart.module.css";

const PATH = "/pace-chart/treadmill";

export const metadata = pageMetadata({
  title: "Treadmill Pace Chart: MPH to Minutes per Mile and per Km",
  description:
    "Every treadmill speed from 3.0 to 12.0 mph with the pace per mile and per km, km/h, and your finish time for a 5K, 10K, half marathon and marathon.",
  path: PATH
});

export default function TreadmillPaceChartPage() {
  const rows = treadmillRows();

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs
            crumbs={[
              { name: "Pace charts", path: "/pace-chart" },
              { name: "Treadmill", path: PATH }
            ]}
          />
          <h1>Treadmill pace chart</h1>
          <p className="page-hero-sub">
            Find the speed on the belt, read across for the pace. 6.0 mph is a 10:00 mile, 7.5 mph is 8:00 and 10.0
            mph is 6:00. Every speed from 3.0 to 12.0 mph, with what it adds up to over a race.
          </p>
          <ChartNav current={PATH} />
        </div>
      </section>

      <section className="container">
        <div className="table-wrap">
          <table className={`results-table ${s.table}`}>
            <caption className="sr-only">Treadmill speed in mph with pace per mile, pace per km and race times</caption>
            <thead>
              <tr>
                <th scope="col">mph</th>
                <th scope="col">km/h</th>
                <th scope="col">Per mile</th>
                <th scope="col">Per km</th>
                {CHARTS.map((chart) => (
                  <th key={chart.race.slug} scope="col">
                    <Link href={`/pace-chart/${chart.race.slug}`}>{chart.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.mph} className={row.whole ? s.goal : undefined}>
                  <th scope="row">{row.mph}</th>
                  <td>{row.kmh}</td>
                  <td>{row.perMile}</td>
                  <td>{row.perKm}</td>
                  {row.finishes.map((finish, i) => (
                    <td key={CHARTS[i].race.slug}>{finish}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section container prose-block">
        <h2>Treadmill pace vs outdoor pace</h2>
        <p>
          The belt does some of the work and there&apos;s no wind, so the same speed feels a little easier indoors
          for some runners and harder for others. The common fix is a 1% incline. The research behind it is thin,
          so run by effort and treat the chart as the belt&apos;s number, not a race prediction.{" "}
          <Link href="/rundown/treadmill-pace-vs-outdoor-pace-1-percent-incline">What the studies found</Link>.
        </p>
        <h2>From pace to speed</h2>
        <p>
          Divide 60 by your minutes per mile: a 9:00 mile is 60 / 9 = 6.7 mph. For a pace between the rows, or a
          race time instead, use the <Link href="/tools/pace-calculator">pace calculator</Link>.
        </p>
        <h2>Read next</h2>
        <ul>
          <li>
            <Link href="/rundown/treadmill-running-shoes">Treadmill running shoes</Link>
          </li>
          <li>
            <Link href="/rundown/treadmill-running-playlist">A treadmill running playlist</Link>
          </li>
        </ul>
      </section>
    </>
  );
}
