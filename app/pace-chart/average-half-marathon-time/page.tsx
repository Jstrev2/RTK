import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CHECKED, HALF, toSeconds } from "@/lib/content/finish-times";
import { clockTime, raceMiles } from "@/lib/pace-band";
import { AgeTable, AverageLinks, PaceTable } from "../finish-table";
import { ChartCrumbs } from "../pace-chart-ui";
import s from "../pace-chart.module.css";

const path = "/pace-chart/average-half-marathon-time";
export const metadata = pageMetadata({
  path,
  title: "Average Half Marathon Time by Age and Sex, with Paces",
  description: `The average U.S. half marathon took ${HALF.year.average} in ${HALF.year.year}, and the middle runner ${HALF.year.median}. Compare times for men and women by age, and open the splits for any finish.`
});

const marks = [{ label: "5K split", km: 5 }, { label: "10K split", km: 10 }];
const median = toSeconds(HALF.year.median);
const TWO_HOURS = 7200;

const benchmarks = [
  [`${HALF.year.year} average`, HALF.year.average], [`${HALF.year.year} median`, HALF.year.median],
  ["Men, median", HALF.men.median], ["Women, median", HALF.women.median]
];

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
            The average was {HALF.year.average} across {HALF.year.finishes} U.S. finishes in {HALF.year.year}. The middle
            finisher took {HALF.year.median}, or {clockTime(median / raceMiles["half-marathon"])} a mile.
          </p>
          <Link className="btn btn-flare" href={`/tools/pace-calculator?race=half-marathon&sec=${median}#plan`}>See the median finish splits</Link>
        </div>
      </section>
      <section className="container">
        <h2>Average or median?</h2>
        <p>The average counts every second on the clock, so a small group of much longer finishes can pull it up.
          The median splits the field in half. Pick a finish to print a pace band. The men’s and women’s rows cover{" "}
          {HALF.all.years}.</p>
        <PaceTable race="half-marathon" rows={benchmarks} marks={marks} label="U.S. half marathon finish times and even pace splits" />
      </section>
      <section className="section container">
        <h2>Average half marathon time by age</h2>
        <p>These age groups combine results from {HALF.all.years}. The 2026 data covers part of the year.</p>
        <AgeTable race="half-marathon" label="U.S. half marathon times by age and sex"
          heads={["Everyone, median", "Men, average", "Men, median", "Women, average", "Women, median"]} rows={HALF.byAge} />
      </section>
      <section className="container prose-block">
        <h2>What’s a good half marathon time?</h2>
        <p>
          Under two hours beats most of the field: {HALF.all.under2}% of finishers do it, {HALF.all.menUnder2}% of men
          and {HALF.all.womenUnder2}% of women. The middle half of everyone finishes between {HALF.all.fastQuarter} and{" "}
          {HALF.all.slowQuarter}.
        </p>
        <h2>What changes if I aim for two hours?</h2>
        <p>
          Going from the {HALF.year.year} median to <Link href="/pace-chart/half-marathon/2-hours">2:00:00</Link> means
          cutting {clockTime(median - TWO_HOURS)}, about a minute per mile. At 10K, the two-hour runner passes
          in {clockTime((TWO_HOURS * 10) / 21.0975)}. The median pace gets there in {clockTime((median * 10) / 21.0975)}.
          Compare those checkpoints with your last race before choosing a target.
        </p>
        <p>
          For a first half, try a recent race in the <Link href="/tools/pace-calculator">pace calculator</Link> and
          compare the prediction with the <Link href="/pace-chart/half-marathon">half marathon pace chart</Link>.
          A hilly course or a hot day can shift the whole field.
        </p>
        <AverageLinks current="half-marathon" />
        <h2>Where the numbers come from</h2>
        <p>
          <a href={HALF.source}>HalfRuns’ U.S. results tables</a>, read {CHECKED}, covered {HALF.all.finishes} chip
          times from {HALF.all.years}. It leaves out times under 58:20 and over five hours. One runner can appear in
          several races, and the site adds results every week, so its numbers move a little. We used {HALF.year.year} for
          a complete year and worked out even splits from each time. They describe an even pace, not
          the runners’ recorded splits.
        </p>
      </section>
    </>
  );
}
