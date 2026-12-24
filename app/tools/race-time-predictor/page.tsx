import Link from "next/link";
import { ChartCrumbs } from "@/app/pace-chart/pace-chart-ui";
import chart from "@/app/pace-chart/pace-chart.module.css";
import { clockTime } from "@/lib/pace-band";
import { HELD_OUT, predictRace, rangeText, type RaceId } from "@/lib/race-predict";
import { pageMetadata } from "@/lib/seo";
import Predictor from "./predictor";
import s from "./race-tools.module.css";

const PATH = "/tools/race-time-predictor";

export const metadata = pageMetadata({
  title: "Race Time Predictor: 5K, 10K, Half and Marathon",
  description:
    "Enter one race and see your likely 5K, 10K, 10-mile, half and marathon times, each with the range where half of real runners landed. From a study of 2,303.",
  path: PATH
});

const HALVES = [80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135, 140, 150, 160, 170, 180];
const FIVES = [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 32, 35, 40];
const TENS = [40, 45, 50, 55, 60, 65, 70, 80];

const time = (from: RaceId, minutes: number, to: RaceId) => clockTime(predictRace(from, minutes * 60, to).seconds);
/** "4:27", hours and minutes. */
const toMinute = (seconds: number) => clockTime(Math.round(seconds / 60) * 60).slice(0, -3);

const total = (key: "runners" | "half" | "most") => HELD_OUT.reduce((sum, row) => sum + row[key], 0);
const share = (count: number, of: number) => `${Math.round((100 * count) / of)}%`;

export default function RaceTimePredictorPage() {
  const example = predictRace("half-marathon", 7200, "marathon");
  const half5k = predictRace("half-marathon", 7200, "5k");

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs crumbs={[{ name: "Pace charts", path: "/pace-chart" }, { name: "Race time predictor", path: PATH }]} />
          <h1>Race time predictor</h1>
          <p className="page-hero-sub">
            A 2:00 half marathon points to a marathon of about {toMinute(example.seconds)} on 30 miles a
            week. Half of the runners at that pace finished between {rangeText(example.half).replace(" to ", " and ")}.
          </p>
        </div>
      </section>

      <section className="container" aria-label="Race time predictor">
        <Predictor />
      </section>

      <section className="section container">
        <div className={s.tableHead}>
          <h2>Marathon time from a half marathon</h2>
          <p>
            Hours and minutes, by the miles in a typical week of marathon training. The last column is where half of the
            runners at that pace finished, on 30 miles a week.
          </p>
        </div>
        <div className="table-wrap" role="region" aria-label="Marathon times from a half marathon" tabIndex={0}>
          <table className={`results-table ${chart.table}`}>
            <caption className="sr-only">Predicted marathon time by half marathon time and weekly miles</caption>
            <thead>
              <tr>
                <th scope="col">Half</th>
                <th scope="col">20 mi</th>
                <th scope="col">30 mi</th>
                <th scope="col">45 mi</th>
                <th scope="col">Range</th>
              </tr>
            </thead>
            <tbody>
              {HALVES.map((minutes) => (
                <tr key={minutes} className={minutes % 30 === 0 ? chart.goal : undefined}>
                  <th scope="row">{toMinute(minutes * 60)}</th>
                  {[20, 30, 45].map((miles) => (
                    <td key={miles}>{toMinute(predictRace("half-marathon", minutes * 60, "marathon", miles).seconds)}</td>
                  ))}
                  <td>{rangeText(predictRace("half-marathon", minutes * 60, "marathon").half)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="container">
        <div className={s.tableHead}>
          <h2>10K, half and marathon times from a 5K or 10K</h2>
          <p>Marathon times are for 30 miles a week.</p>
        </div>
        <div className={chart.twoTables}>
          <div className="table-wrap" role="region" aria-label="Times from a 5K" tabIndex={0}>
            <table className={`results-table ${chart.table}`}>
              <caption className="sr-only">Predicted 10K, half marathon and marathon time by 5K time</caption>
              <thead>
                <tr>
                  <th scope="col">5K</th>
                  <th scope="col">10K</th>
                  <th scope="col">Half</th>
                  <th scope="col">Marathon</th>
                </tr>
              </thead>
              <tbody>
                {FIVES.map((minutes) => (
                  <tr key={minutes} className={minutes % 5 === 0 ? chart.goal : undefined}>
                    <th scope="row">{clockTime(minutes * 60)}</th>
                    <td>{time("5k", minutes, "10k")}</td>
                    <td>{time("5k", minutes, "half-marathon")}</td>
                    <td>{time("5k", minutes, "marathon")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-wrap" role="region" aria-label="Times from a 10K" tabIndex={0}>
            <table className={`results-table ${chart.table}`}>
              <caption className="sr-only">Predicted 5K, half marathon and marathon time by 10K time</caption>
              <thead>
                <tr>
                  <th scope="col">10K</th>
                  <th scope="col">5K</th>
                  <th scope="col">Half</th>
                  <th scope="col">Marathon</th>
                </tr>
              </thead>
              <tbody>
                {TENS.map((minutes) => (
                  <tr key={minutes} className={minutes % 10 === 0 ? chart.goal : undefined}>
                    <th scope="row">{clockTime(minutes * 60)}</th>
                    <td>{time("10k", minutes, "5k")}</td>
                    <td>{time("10k", minutes, "half-marathon")}</td>
                    <td>{time("10k", minutes, "marathon")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section container prose-block">
        <h2>The marathon is the least certain</h2>
        <p>
          Take that 2:00 half. In the study, 8 in 10 runners at that pace ran a 5K between{" "}
          {rangeText(half5k.most).replace(" to ", " and ")}, and a marathon anywhere between{" "}
          {rangeText(example.most).replace(" to ", " and ")}. The misses lean slow: one in ten finished more than{" "}
          {Math.floor((example.most[1] - example.seconds) / 60)} minutes behind the prediction, and one in ten more than{" "}
          {Math.floor((example.seconds - example.most[0]) / 60)} ahead of it.
        </p>
        <p>
          The usual formula slows your pace about 4% each time the distance doubles. It was too fast for 86% of the 890
          marathoners we could check. From a half, the middle runner finished 11 minutes behind it.
        </p>
        <h2>Pick a goal from the range</h2>
        <ul>
          <li>First marathon, a hilly course or a hot day: plan for the slow end.</li>
          <li>Long runs done and a flat, cool course: the prediction is a fair goal. Half of runners beat it.</li>
          <li>The fast end is a stretch. One runner in four beat it.</li>
        </ul>
        <p>
          Then <Link href="/tools/pace-calculator">print a pace band</Link> for the goal, or look up its splits on the{" "}
          <Link href="/pace-chart/half-marathon">half marathon</Link> and <Link href="/pace-chart/marathon">marathon</Link>{" "}
          pace charts. For the training behind it, see{" "}
          <Link href="/rundown/how-many-miles-a-week-to-train-for-a-marathon">how many miles a week a marathon takes</Link>.
        </p>
        <h2>How often the range was right</h2>
        <p>
          We tested the half to marathon range on runners it hadn&apos;t seen: hide a tenth of them, work out the range
          from the rest, and count where the hidden ones finished. Averaged over ten rounds of all{" "}
          {total("runners")} runners, {share(total("half"), total("runners"))} landed in the narrow range (&quot;half of
          runners&quot;) and {share(total("most"), total("runners"))} in the wide one (&quot;8 in 10&quot;).
        </p>
        <div className="table-wrap" role="region" aria-label="How often the range was right" tabIndex={0}>
          <table className={`results-table ${chart.table}`}>
            <caption className="sr-only">Held-out runners whose marathon landed inside the range, by half marathon time</caption>
            <thead>
              <tr>
                <th scope="col">Half</th>
                <th scope="col">Runners</th>
                <th scope="col">Narrow</th>
                <th scope="col">Wide</th>
              </tr>
            </thead>
            <tbody>
              {HELD_OUT.map((row) => (
                <tr key={row.times}>
                  <th scope="row">{row.times}</th>
                  <td>{row.runners}</td>
                  <td>{share(row.half, row.runners)}</td>
                  <td>{share(row.most, row.runners)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          The last two rows hold few runners, so their shares could easily be 10 points off. The wide range did worst near
          a 2:00 half: it held 75% of the 102 runners between 1:52 and 2:08, not 80%.
        </p>
        <h2>Who the 2,303 runners were</h2>
        <p>
          Slate readers who typed in two or three recent races for a study published in 2016. The middle runner was 35
          and trained 30 miles a week, and 39% were women. Only 64 were 60 or older. Their median marathon was about 40
          minutes quicker than the New York City Marathon&apos;s. If you&apos;re older or slower than most of them, trust
          the range over the single number.
        </p>
        <p>
          The study had no mile, 15K or 50K times, so they aren&apos;t here. The{" "}
          <Link href="/tools/pace-calculator">pace calculator</Link> gives a rougher estimate for those.
        </p>
        <details className="fineprint">
          <summary>How the prediction works</summary>
          <p>
            It starts from two published formulas. Between the 5K and the half, time grows with distance to the power 1.07
            (Riegel). For the marathon, the study&apos;s model adds your weekly miles.
          </p>
          <p>
            Then we move the number to the middle runner at your pace, so half finished sooner and half later. The bare
            formulas miss that. Near a 2:00 half, 66 of every 100 runners finished behind the marathon model, and from a
            4:00 marathon the 1.07 formula puts your half more than 6 minutes too slow. A longer race is never predicted
            at a faster pace than a shorter one.
          </p>
          <p>
            Each range compares the prediction with what runners did, from 82 to 736 runners per pair of races. Ranges
            widen for slower runners because their results varied more. Races rated very hard or very fast are left out.
            If a longer race shows a fast end quicker than the race you typed, those runners had a poor day at the
            shorter one.
          </p>
        </details>
        <p className={s.credit}>
          Marathon model and data: Vickers and Vertosick, 2016,{" "}
          <a href="https://doi.org/10.1186/s13102-016-0052-y">
            An empirical study of race times in recreational endurance runners
          </a>
          , BMC Sports Science, Medicine and Rehabilitation,{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. We changed it: the move to the middle
          runner, the ranges and the predictions for shorter races are Runner Toolkit&apos;s, worked out from the published
          data.
        </p>
      </section>
    </>
  );
}
