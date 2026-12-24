import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CORE_CHARTS as CHARTS, paceRows } from "@/lib/content/pace-chart";
import { ChartCrumbs, ChartNav } from "./pace-chart-ui";
import s from "./pace-chart.module.css";

export const metadata = pageMetadata({
  title: "Running Pace Chart: 5K, 10K, Half and Marathon Times by Pace",
  description:
    "Finish times for the 5K, 10K, half marathon and marathon at every pace from 5:00 to 15:00 a mile, with the pace per km and treadmill speed in mph.",
  path: "/pace-chart"
});

export default function PaceChartPage() {
  const rows = paceRows();

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs
            crumbs={[
              { name: "Pace calculator", path: "/tools/pace-calculator" },
              { name: "Pace charts", path: "/pace-chart" }
            ]}
          />
          <h1>Running pace chart</h1>
          <p className="page-hero-sub">
            What every pace from 5:00 to 15:00 a mile gets you at the 5K, 10K, half marathon and marathon, with the
            pace per kilometer and the treadmill speed.
          </p>
          <ChartNav current="/pace-chart" />
        </div>
      </section>

      <section className="container">
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">Race finish times by pace per mile</caption>
            <thead>
              <tr>
                <th scope="col">Per mile</th>
                <th scope="col">Per km</th>
                <th scope="col">mph</th>
                {CHARTS.map((chart) => (
                  <th key={chart.race.slug} scope="col">
                    <Link href={`/pace-chart/${chart.race.slug}`}>{chart.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.perMile} className={row.goal ? s.goal : undefined}>
                  <th scope="row">{row.perMile}</th>
                  <td>{row.perKm}</td>
                  <td>{row.mph}</td>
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
        <h2>Choose a target</h2>
        <p>See average times by age for the <Link href="/pace-chart/average-5k-time">5K</Link>,{" "}
          <Link href="/pace-chart/average-half-marathon-time">half marathon</Link> and{" "}
          <Link href="/pace-chart/average-marathon-time">marathon</Link>, or use the <Link href="/pace-chart/boston-qualifying-times">Boston Marathon qualifying calculator</Link> to
          turn a standard into an exact pace band.</p>
        <h2>How to use it</h2>
        <p>
          Find your pace in the first column and read across for the finish time at each distance. Each finish
          assumes you hold that pace the whole way, which few runners manage for a marathon on their first try. To
          guess a marathon from a shorter race, use the{" "}
          <Link href="/tools/race-time-predictor">race time predictor</Link>. For easy days, the{" "}
          <Link href="/tools/zone-2-calculator">zone 2 calculator</Link> gives a pace and a heart rate.
        </p>
        <p>
          Each race has its own chart with every finish time and the splits to check on the way:{" "}
          {CHARTS.map((chart, i) => (
            <span key={chart.race.slug}>
              {i ? (i === CHARTS.length - 1 ? " and " : ", ") : ""}
              <Link href={`/pace-chart/${chart.race.slug}`}>{chart.race.label}</Link>
            </span>
          ))}
          .
        </p>
      </section>
    </>
  );
}
