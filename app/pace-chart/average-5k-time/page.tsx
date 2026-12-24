import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CHECKED, FIVE_K } from "@/lib/content/finish-times";
import { AgeTable, AverageLinks, PaceTable } from "../finish-table";
import { ChartCrumbs } from "../pace-chart-ui";

const path = "/pace-chart/average-5k-time";
const { recent, all2018 } = FIVE_K;

export const metadata = pageMetadata({
  path,
  title: "Average 5K Time by Age and Sex, with Paces",
  description: `The average U.S. 5K took ${all2018.everyone} in 2018: ${all2018.men} for men and ${all2018.women} for women. See average and median 5K times for your age, and the splits for any finish.`
});

const benchmarks = [["Everyone", all2018.everyone], ["Men", all2018.men], ["Women", all2018.women]];

export default function Average5k() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs crumbs={[
            { name: "Pace charts", path: "/pace-chart" },
            { name: "5K", path: "/pace-chart/5k" },
            { name: "Average times", path }
          ]} />
          <h1>What’s the average 5K time?</h1>
          <p className="page-hero-sub">
            The average was {all2018.everyone} across {all2018.finishers} U.S. 5K runners in 2018. In a newer sample
            from 2024, the median was about 32 minutes for men and 39 for women.
          </p>
          <Link className="btn btn-flare" href="/tools/pace-calculator?race=5k&sec=2342#plan">See the average finish splits</Link>
        </div>
      </section>
      <section className="container">
        <h2>Average 5K time by age</h2>
        <p>U.S. 5K runners in 2018, not counting parkrun. Pick a finish to see its splits.</p>
        <AgeTable race="5k" label="Average 5K time by age and sex, 2018" heads={["Men, average", "Women, average"]} rows={all2018.byAge} />
      </section>
      <section className="section container">
        <h2>Median 5K time by age</h2>
        <p>The median is the middle runner: half the group is faster. These are from {recent.results} U.S. road 5K results
          in 2024.</p>
        <AgeTable race="5k" label="Median 5K time by age and sex, 2024" heads={["Men, median", "Women, median"]} rows={recent.byAge} />
      </section>
      <section className="container">
        <h2>What pace is that?</h2>
        <PaceTable race="5k" rows={benchmarks} label="Average 5K times in 2018 with pace" />
      </section>
      <section className="section container prose-block">
        <h2>What’s a good 5K time?</h2>
        <p>
          Beat the median for your age and you’re ahead of half the group.{" "}
          <Link href="/pace-chart/5k/30-minutes">Thirty minutes</Link> does that for every group in the 2024 table
          except men from 15 to 29. <Link href="/pace-chart/5k/20-minutes">Under 20 minutes</Link> is rare:{" "}
          {recent.under20}% of those results.
        </p>
        <h2>Why the two tables differ</h2>
        <p>
          The first shows averages, so the slowest finishes pull it up. The second shows medians and leaves out times
          over an hour. Compare yourself with one table, not across both.
        </p>
        <p>
          For a target of your own, put a recent race in the <Link href="/tools/pace-calculator">pace calculator</Link> or
          read down the <Link href="/pace-chart/5k">5K pace chart</Link>.
        </p>
        <AverageLinks current="5k" />
        <h2>Where the numbers come from</h2>
        <p>
          The 2018 averages are from <a href={all2018.source}>RunRepeat’s U.S. 5K statistics</a>, made with the IAAF,
          now World Athletics. The 2024 medians are from <a href={recent.source}>Outside Run</a>, updated April 15, 2026,
          for ages 10 to 79 and times from 12 minutes to an hour. Both read {CHECKED}. One runner can appear in several
          races.
        </p>
      </section>
    </>
  );
}
