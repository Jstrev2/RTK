import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { clockTime, raceMiles } from "@/lib/pace-band";
import { ChartCrumbs } from "../pace-chart-ui";
import s from "../pace-chart.module.css";

const path = "/pace-chart/average-half-marathon-time";
const source = "https://halfruns.com/half-marathon-times";
export const metadata = pageMetadata({
  path,
  title: "Average Half Marathon Time by Age, with Mile & Km Paces",
  description: "Compare average and median U.S. half marathon finish times, see the pace for your age group and open exact splits for the finish you want."
});

// Reported median chip times in the age table from HalfRuns, 1995–2026.
// The year table has a different population. Keep the two samples separate.
const ageMedians = [
  ["Under 20", "2:10:05"], ["20–29", "2:09:35"], ["30–39", "2:10:45"],
  ["40–49", "2:13:25"], ["50–59", "2:19:35"], ["60–69", "2:30:05"], ["70+", "2:49:05"]
];
const benchmarks = [
  ["2025 average", "2:18:48"], ["2025 median", "2:13:25"],
  ["All years, average", "2:18:59"], ["All years, median", "2:12:55"]
];

function PaceTable({ rows, label }: { rows: string[][]; label: string }) {
  return (
    <div className="table-wrap">
      <table className={`results-table ${s.table}`}>
        <caption className="sr-only">{label} and even pace splits</caption>
        <thead><tr>
          {["Group", "Finish", "Per mile", "Per km", "5K split", "10K split"].map((col) => <th scope="col" key={col}>{col}</th>)}
        </tr></thead>
        <tbody>
          {rows.map(([group, finish]) => {
            const [hours, minutes, seconds] = finish.split(":").map(Number);
            const total = hours * 3600 + minutes * 60 + seconds;
            const perKm = total / 21.0975;
            return (
              <tr key={group}>
                <th scope="row">{group}</th>
                <td><Link prefetch={false} href={`/tools/pace-calculator?race=half-marathon&sec=${total}#plan`}>{finish}</Link></td>
                <td>{clockTime(total / raceMiles["half-marathon"])}</td><td>{clockTime(perKm)}</td>
                <td>{clockTime(perKm * 5)}</td><td>{clockTime(perKm * 10)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function AverageHalf() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs crumbs={[
            { name: "Pace charts", path: "/pace-chart" },
            { name: "Half marathon", path: "/pace-chart/half-marathon" },
            { name: "Average times", path }
          ]} />
          <h1>What’s the average half marathon time?</h1>
          <p className="page-hero-sub">
            The average was 2:18:48 across 1,557,751 U.S. finishes in the 2025 HalfRuns sample.
            The middle finisher took 2:13:25, over five minutes faster. That’s {clockTime(8005 / raceMiles["half-marathon"])} per mile.
          </p>
          <Link className="btn btn-flare" href="/tools/pace-calculator?race=half-marathon&sec=8005#plan">See the median finish splits</Link>
        </div>
      </section>
      <section className="container">
        <h2>Average or median?</h2>
        <p>The average counts every second on the clock, so a small group of much longer finishes can pull it up.
          The median splits the field in half. Pick a finish to print a pace band.</p>
        <PaceTable rows={benchmarks} label="U.S. half marathon finish times" />
      </section>
      <section className="section container">
        <h2>Median half marathon times by age</h2>
        <p>These age groups combine results from 1995 through 2026. The 2026 data covers part of the year.</p>
        <PaceTable rows={ageMedians} label="Median U.S. half marathon times by age" />
      </section>
      <section className="container prose-block">
        <h2>What changes if I aim for two hours?</h2>
        <p>
          Going from the 2025 median to <Link href="/pace-chart/half-marathon/2-hours">2:00:00</Link> means
          cutting 13:25, about a minute per mile. At 10K, the two-hour runner passes in {clockTime(72000 / 21.0975)}.
          The median pace gets there in {clockTime(80050 / 21.0975)}. Compare those checkpoints with your last race before choosing a target.
        </p>
        <p>
          For a first half, try a recent race in the <Link href="/tools/pace-calculator">pace calculator</Link> and
          compare the prediction with the <Link href="/pace-chart/half-marathon">half marathon pace chart</Link>.
          A hilly course or a hot day can shift the whole field.
        </p>
        <h2>Where the numbers come from</h2>
        <p>
          <a href={source}>HalfRuns’ U.S. results tables</a>, checked December 11, 2026, reported 28,394,364 finishes
          across all years. One runner can appear in several races. The sample changes as results are added.
          We used 2025 for a complete year and calculated even splits over 21.0975 km from each published chip time,
          rounding only at each marker. These splits describe an even pace, not the runners’ recorded splits.
        </p>
      </section>
    </>
  );
}
