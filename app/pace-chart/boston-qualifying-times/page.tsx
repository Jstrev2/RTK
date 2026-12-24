import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { cutoffs, standards } from "@/lib/boston";
import { clockTime, raceMiles } from "@/lib/pace-band";
import { ChartCrumbs } from "../pace-chart-ui";
import s from "../pace-chart.module.css";
import Target from "./target";

const path = "/pace-chart/boston-qualifying-times";
const source = "https://www.baa.org/races/boston-marathon/qualify/";

export const metadata = pageMetadata({
  path,
  title: "Boston Marathon Qualifying Times & Pace Calculator (2028)",
  description: "Find your Boston qualifying time by age and division. Check the downhill adjustment, choose a buffer and print mile or km splits for your qualifying race."
});

function time(minutes: number) {
  return <Link className={s.finish} prefetch={false} href={`/tools/pace-calculator?race=marathon&sec=${minutes * 60}#plan`}>{clockTime(minutes * 60)}</Link>;
}

export default function BostonPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs crumbs={[
            { name: "Pace charts", path: "/pace-chart" },
            { name: "Marathon", path: "/pace-chart/marathon" },
            { name: "Boston qualifying times", path }
          ]} />
          <h1>Boston Marathon qualifying times for 2028</h1>
          <p className="page-hero-sub">
            For ages 18–34, the qualifying standard is 2:55:00 for men and 3:25:00 for women and non-binary runners.
            Use your age on April 17, 2028, even if you run your qualifying race a year earlier.
          </p>
        </div>
      </section>
      <Target />
      <section className="container">
        <h2>2027 and 2028 standards by age</h2>
        <p>Pick a time for even splits on a course with no adjustment. Women and non-binary runners have the same times in both editions.</p>
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">Boston marathon qualifying chip times and pace per mile by age group</caption>
            <thead><tr>
              <th scope="col">Age</th><th scope="col">Men</th><th scope="col">Per mile</th>
              <th scope="col">Women &amp; non-binary</th><th scope="col">Per mile</th>
            </tr></thead>
            <tbody>
              {standards.map((row) => (
                <tr key={row.age}>
                  <th scope="row">{row.age}</th>
                  <td>{time(row.men)}</td><td>{clockTime(row.men * 60 / raceMiles.marathon)}</td>
                  <td>{time(row.women)}</td><td>{clockTime(row.women * 60 / raceMiles.marathon)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="section container prose-block">
        <h2>How much faster than the standard?</h2>
        <p>
          Meeting the standard lets you apply. The B.A.A. set the 2027 time cutoff at 5:17 faster than the standard.
          The 2028 cutoff depends on applications. Leave the buffer blank to use the standard alone.
          No buffer guarantees entry.
        </p>
        <h3>Boston cutoff times, 2022 to 2027</h3>
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">Boston Marathon cutoff times and qualifiers not accepted by year</caption>
            <thead><tr>
              <th scope="col">Race</th><th scope="col">Cutoff under the standard</th><th scope="col">Qualifiers turned away</th>
            </tr></thead>
            <tbody>
              {cutoffs.map((row) => (
                <tr key={row.year}>
                  <th scope="row">{row.year}</th>
                  <td>{row.cutoff ? clockTime(row.cutoff) : "None"}</td>
                  <td>{row.missed.toLocaleString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          The standards got five minutes faster for runners under 60 starting with the 2026 race, so the 4:34 and 5:17
          cutoffs come on top of that. The B.A.A. says it will also pick about 1,000 at random from the qualifiers who
          miss the cutoff.
        </p>
        <h2>How a downhill race changes the math</h2>
        <p>
          Use the difference in elevation between start and finish. The B.A.A. adds five minutes for a net drop of
          1,500–2,999 feet and ten minutes for 3,000–5,999 feet. A net drop of 6,000 feet or more rules out the course.
        </p>
        <p>
          For example, a woman who will be 42 on Boston race day has a 3:35:00 standard. On a course that finishes
          1,700 feet below the start, she needs a 3:30:00 chip time. With a two-minute buffer her target becomes{" "}
          <Link href="/tools/pace-calculator?race=marathon&sec=12480#plan">3:28:00</Link>.
        </p>
        <h2>Which races count?</h2>
        <p>
          The 2028 qualifying window opened September 19, 2026. Check that your race is a certified full marathon
          within the window. Indoor and virtual results are ineligible. Use your official net time.
        </p>
        <p>
          Source checked December 23, 2026. Confirm course eligibility, dates and entry rules with the{" "}
          <a href={source}>Boston Athletic Association</a>. Runner Toolkit is independent of the B.A.A.
        </p>
        <p><Link href="/pace-chart/marathon">See the full marathon pace chart</Link></p>
      </section>
    </>
  );
}
