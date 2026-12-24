import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CHECKED, MARATHON, MARATHON_US } from "@/lib/content/finish-times";
import { clockTime } from "@/lib/pace-band";
import { AgeTable, AverageLinks, Finish, PaceTable } from "../finish-table";
import { ChartCrumbs } from "../pace-chart-ui";
import s from "../pace-chart.module.css";

const path = "/pace-chart/average-marathon-time";
const [everyone, men, women] = MARATHON_US.rows;

export const metadata = pageMetadata({
  path,
  title: "Average Marathon Time by Age and Sex, with Paces",
  description: `The average U.S. marathon took ${everyone[2]} in 2024: ${men[2]} for men and ${women[2]} for women. Compare average and median times for your age, and open the splits for any finish.`
});

const marks = [{ label: "10K split", km: 10 }, { label: "Halfway", km: 21.0975 }];
const benchmarks = [
  ["2024 average", everyone[2]], ["Men, 2024 average", men[2]], ["Women, 2024 average", women[2]],
  ["Men, median", MARATHON.men.median], ["Women, median", MARATHON.women.median]
];
const percent = (value: number) => `${value.toFixed(1)}%`;
const under4 = MARATHON.under.find(([minutes]) => minutes === 240)!;

export default function AverageMarathon() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs crumbs={[
            { name: "Pace charts", path: "/pace-chart" },
            { name: "Marathon", path: "/pace-chart/marathon" },
            { name: "Average times", path }
          ]} />
          <h1>What’s the average marathon time?</h1>
          <p className="page-hero-sub">
            The average U.S. marathon took {everyone[2]} in 2024, or {men[2]} for men and {women[2]} for women.
            Under four hours puts you ahead of about three runners in four.
          </p>
          <Link className="btn btn-flare" href="/tools/pace-calculator?race=marathon&sec=16440#plan">See the average finish splits</Link>
        </div>
      </section>
      <section className="container">
        <h2>Average or median?</h2>
        <p>The average counts every minute, so long finishes pull it up. The median is the middle runner. The medians
          come from nine big U.S. marathons, 2015 to 2019. Pick a finish to print a pace band.</p>
        <PaceTable race="marathon" rows={benchmarks} marks={marks} label="U.S. marathon finish times and even pace splits" />
      </section>
      <section className="section container">
        <h2>Average marathon time by age</h2>
        <p>Nine big U.S. marathons, 2015 to 2019: {MARATHON.finishes} finishes. From the youngest group to
          40 to 44, the average slows by under ten minutes.</p>
        <AgeTable race="marathon" label="Marathon times by age and sex"
          heads={["Men, average", "Men, median", "Women, average", "Women, median"]} rows={MARATHON.byAge} />
      </section>
      <section className="container prose-block">
        <h2>What’s a good marathon time?</h2>
        <p>
          <Link href="/pace-chart/marathon/4-hours">Four hours</Link> is a popular goal.{" "}
          {percent(under4[3])} of finishers beat it: {percent(under4[1])} of men and {percent(under4[2])} of women. For
          your age, beating the median means you finished ahead of half the group.
        </p>
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">Share of marathon finishers under each time</caption>
            <thead><tr>{["Under", "Men", "Women", "Everyone"].map((head) => <th scope="col" key={head}>{head}</th>)}</tr></thead>
            <tbody>
              {MARATHON.under.map(([minutes, ...shares]) => (
                <tr key={minutes}>
                  <th scope="row"><Finish race="marathon" time={clockTime(minutes * 60)} /></th>
                  {shares.map((share, i) => <td key={i}>{percent(share)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2>Are marathons getting faster?</h2>
        <p>
          Slightly. The U.S. average went from {everyone[1]} in 2019 to {everyone[2]} in 2024, across all marathons.
        </p>
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">Average U.S. marathon time in 2019 and 2024</caption>
            <thead><tr>{["Group", "2019", "2024"].map((head) => <th scope="col" key={head}>{head}</th>)}</tr></thead>
            <tbody>
              {MARATHON_US.rows.map(([group, before, after]) => (
                <tr key={group}>
                  <th scope="row">{group}</th>
                  <td>{before}</td>
                  <td><Finish race="marathon" time={after} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Picking a goal? Put a recent race in the <Link href="/tools/pace-calculator">pace calculator</Link>, then
          check it against the <Link href="/pace-chart/marathon">marathon pace chart</Link>. Aiming for Boston? See
          the <Link href="/pace-chart/boston-qualifying-times">qualifying times by age</Link>.
        </p>
        <AverageLinks current="marathon" />
        <h2>Where the numbers come from</h2>
        <p>
          The 2019 and 2024 averages are from RunRepeat’s{" "}
          <a href={MARATHON_US.source}>State of US Marathons</a>, made with World Athletics and
          covering about 97% of U.S. marathon results.
        </p>
        <p>
          The medians, age table and “under” table are our own count of an open dataset,{" "}
          <a href={MARATHON.data}>Marathon Data 2000-2019</a> by Albrecht, Ring-Jarvi and Hammerling (CC BY 4.0), built
          for <a href={MARATHON.paper}>this study</a>. We used 2015 to 2019 for Chicago, New York, Los Angeles, Twin
          Cities, Houston, Philadelphia, California International, Marine Corps and Grandma’s. We left out Honolulu,
          which has no time limit and where half the field takes over six hours. One runner can appear more than once.
        </p>
        <p>
          As a check, our 2019 averages landed within about a minute of RunRepeat’s for all runners, men and women.
          Sources read {CHECKED}.
        </p>
      </section>
    </>
  );
}
