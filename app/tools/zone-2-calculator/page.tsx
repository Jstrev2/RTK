import Link from "next/link";
import { ChartCrumbs } from "@/app/pace-chart/pace-chart-ui";
import chart from "@/app/pace-chart/pace-chart.module.css";
import s from "@/app/tools/race-time-predictor/race-tools.module.css";
import { paceAlias, PACES } from "@/lib/content/music";
import { clockTime, KM_PER_MILE, raceMiles } from "@/lib/pace-band";
import { pageMetadata } from "@/lib/seo";
import { heartRange, maxHeartRate, mph, zone2Pace } from "@/lib/zone2";
import { paceRange } from "./pace-range";
import ZoneCalculator, { type PaceSongs } from "./zone-calculator";

const PATH = "/tools/zone-2-calculator";

export const metadata = pageMetadata({
  title: "Zone 2 Running Pace and Heart Rate Calculator",
  description:
    "Your zone 2 heart rate and running pace, on your watch's scale and on the one used in research. With tables by age and by 5K time.",
  path: PATH
});

const FIVES = [18, 20, 22, 24, 25, 26, 28, 30, 32, 35];
const AGES = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];

/** Every half-minute pace from 6:00 to 13:00 a mile has songs; a few share a page. */
const songs: PaceSongs[] = Array.from({ length: 15 }, (_, i) => {
  const seconds = 360 + i * 30;
  const slug = `${Math.floor(seconds / 60)}-${String(seconds % 60).padStart(2, "0")}-min-mile`;
  const page = PACES.some((pace) => pace.slug === slug) ? slug : paceAlias(slug);
  return { seconds, label: `${clockTime(seconds)} a mile`, href: page ? `/music/pace/${page}` : "/music/workout/easy-run" };
});

export default function Zone2Page() {
  const watch = zone2Pace(raceMiles["5k"], 1500, "watch");
  const norway = zone2Pace(raceMiles["5k"], 1500, "norway");
  const forty = maxHeartRate(40);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ChartCrumbs crumbs={[{ name: "Pace charts", path: "/pace-chart" }, { name: "Zone 2 pace", path: PATH }]} />
          <h1>Zone 2 pace calculator</h1>
          <p className="page-hero-sub">
            At 40, zone 2 is {heartRange(forty, "watch").join(" to ")} beats a minute on a Garmin or Polar watch, and{" "}
            {heartRange(forty, "norway").join(" to ")} on the Norwegian scale used in research. After a 25:00 5K, the pace
            is {paceRange(watch)} on the first and {paceRange(norway)} a mile on the second.
          </p>
        </div>
      </section>

      <section className="container" aria-label="Zone 2 calculator">
        <ZoneCalculator songs={songs} />
      </section>

      <section className="section container">
        <div className={s.tableHead}>
          <h2>Zone 2 heart rate by age</h2>
          <p>Beats a minute, from an estimated max of 208 minus 0.7 times your age.</p>
        </div>
        <div className="table-wrap" role="region" aria-label="Zone 2 heart rate by age" tabIndex={0}>
          <table className={`results-table ${chart.table}`}>
            <caption className="sr-only">Estimated max heart rate and zone 2 heart rate by age, on two scales</caption>
            <thead>
              <tr>
                <th scope="col">Age</th>
                <th scope="col">Max</th>
                <th scope="col">Garmin, Polar<br />60 to 70%</th>
                <th scope="col">Norwegian<br />72 to 82%</th>
              </tr>
            </thead>
            <tbody>
              {AGES.map((age) => {
                const max = maxHeartRate(age);
                return (
                  <tr key={age} className={age % 10 === 0 ? chart.goal : undefined}>
                    <th scope="row">{age}</th>
                    <td>{Math.round(max)}</td>
                    <td>{heartRange(max, "watch").join(" to ")}</td>
                    <td>{heartRange(max, "norway").join(" to ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="container">
        <div className={s.tableHead}>
          <h2>Zone 2 pace by 5K time</h2>
          <p>Minutes a mile. Treat the fast end as a limit.</p>
        </div>
        <div className="table-wrap" role="region" aria-label="Zone 2 pace by 5K time" tabIndex={0}>
          <table className={`results-table ${chart.table}`}>
            <caption className="sr-only">Zone 2 pace per mile by 5K time, on two scales, with treadmill speed</caption>
            <thead>
              <tr>
                <th scope="col">5K</th>
                <th scope="col">Garmin, Polar<br />60 to 70%</th>
                <th scope="col">Norwegian<br />72 to 82%</th>
                <th scope="col">Norwegian<br />treadmill mph</th>
              </tr>
            </thead>
            <tbody>
              {FIVES.map((minutes) => {
                const zone = zone2Pace(raceMiles["5k"], minutes * 60, "norway");
                return (
                  <tr key={minutes} className={minutes % 5 === 0 ? chart.goal : undefined}>
                    <th scope="row">{clockTime(minutes * 60)}</th>
                    <td>{paceRange(zone2Pace(raceMiles["5k"], minutes * 60, "watch"))}</td>
                    <td>{paceRange(zone)}</td>
                    <td>{zone ? `${mph(zone.slow)} to ${mph(zone.fast)}` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section container prose-block">
        <h2>Why the two disagree</h2>
        <p>
          <a href="https://www8.garmin.com/manuals/webhelp/forerunner245/EN-US/GUID-A8716C0B-B267-4C42-B45F-B9C7928BCA19.html">Garmin</a>{" "}
          cuts heart rate into five even steps from 50 to 100% of max, and the second step is 60 to 70%.{" "}
          <a href="https://www.polar.com/en/journal/zone-2-training-everything-about-the-blue-zone">Polar</a> and the{" "}
          <a href="https://health.clevelandclinic.org/exercise-heart-rate-zones-explained">Cleveland Clinic</a> use the
          same numbers.
        </p>
        <p>
          The <a href="https://olt-skala.nif.no/olt_2024_en.pdf">Norwegian Olympic sports center</a> ties each zone to
          breathing and blood lactate instead. Its zone 1 runs from 55 to 72%, so a watch&apos;s zone 2 sits inside it. Its
          zone 2 is 72 to 82%, where you can speak in longer sentences.
        </p>
        <p>
          In 2025, <a href="https://doi.org/10.1123/ijspp.2024-0303">14 coaches and scientists</a> agreed zone 2 sits just
          below the point where breathing first gets harder. Among{" "}
          <a href="https://doi.org/10.1155/tsm2/2008291">50 cyclists in a lab</a>, that point came at 81% of max on
          average. That&apos;s why zone 2 on a watch can feel like a walk.
        </p>
        <h2>Both miss for many people</h2>
        <ul>
          <li>
            Age gives a rough max. In <a href="https://doi.org/10.1111/j.1600-0838.2012.01445.x">3,320 healthy adults</a>,
            the typical error of an age formula was 11 beats either way.
          </li>
          <li>
            The same percentage is a different effort for different people. In that cyclist study, breathing got harder
            between 78 and 85% of max for about two in three riders, and outside it for the rest.
          </li>
          <li>Heat, poor sleep and dehydration raise your heart rate at the same pace.</li>
        </ul>
        <p>
          The talk test needs no numbers. In a <a href="https://pubmed.ncbi.nlm.nih.gov/15354048/">2004 lab study</a> of
          16 adults, talking first got hard almost exactly where breathing did. Say a few sentences in a row. If you run
          out of air, slow down.
        </p>
        <p>
          Some medicines, such as beta blockers, lower your heart rate, so these numbers won&apos;t fit. Ask your doctor
          what&apos;s right for you.
        </p>
        <h2>Use it on your next easy run</h2>
        <ul>
          <li>
            <Link href="/rundown/zone-2-running-how-slow-how-long">How much zone 2 to run in a week</Link>
          </li>
          <li>
            <Link href="/rundown/easy-run-music-slower-songs-keep-easy-runs-easy">Slower songs that keep easy runs easy</Link>
          </li>
          <li>
            <Link href="/pace-chart/treadmill">Every treadmill speed as a pace</Link>
          </li>
          <li>
            <Link href="/shoes/best/daily-trainers">Daily trainers for easy miles</Link>
          </li>
        </ul>
        <details className="fineprint">
          <summary>How the pace is worked out</summary>
          <p>
            Two running equations by Jack Daniels and Jimmy Gilbert (Oxygen Power, 1979) turn your race into an estimate
            of VO2max. The Norwegian pace is the speed that uses 55 to 72% of it, the share their scale gives for zone 2.
            The watch pace uses 35 to 51%, worked out from{" "}
            <a href="https://pubmed.ncbi.nlm.nih.gov/8133731/">162 adults tested in 1994</a>. Anything slower than 13:30 a
            mile shows as a brisk walk.
          </p>
          <p>
            Max heart rate is 208 minus 0.7 times age (<a href="https://pubmed.ncbi.nlm.nih.gov/11153730/">Tanaka and
            colleagues, 2001</a>, from 351 studies).
          </p>
        </details>
      </section>
    </>
  );
}
