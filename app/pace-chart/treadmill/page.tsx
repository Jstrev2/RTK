import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CORE_CHARTS as CHARTS, treadmillRows } from "@/lib/content/pace-chart";
import { PACES } from "@/lib/content/music";
import { clockTime } from "@/lib/pace-band";
import { INCLINE_COLUMNS, inclineRows, KG_PER_LB, treadmill, TWELVE_THREE_THIRTY, twelveThreeThirtyRows } from "@/lib/run-math";
import { ChartCrumbs, ChartNav } from "../pace-chart-ui";
import TreadmillCalculator from "./calculator";
import s from "../pace-chart.module.css";

const PATH = "/pace-chart/treadmill";

export const metadata = pageMetadata({
  title: "Treadmill Pace Calculator and Chart: MPH, Incline, Calories",
  description:
    "Turn treadmill mph into pace, and see what an incline does to effort, climb and calories. With a speed chart from 3.0 to 12.0 mph and a 12-3-30 calorie table.",
  path: PATH
});

const songs = PACES.filter((pace) => pace.unit === "mile").map(({ seconds, slug, label }) => ({ seconds, slug, label }));

/** Mean weight of the 16 people enrolled in Wong et al. 2025. It analyzed 14. */
const STUDY_KG = 75.42;

export default function TreadmillPaceChartPage() {
  const rows = treadmillRows();
  const session = treadmill({ ...TWELVE_THREE_THIRTY, lb: 155 })!;
  const atStudyWeight = treadmill({ ...TWELVE_THREE_THIRTY, lb: STUDY_KG / KG_PER_LB })!;
  const example = treadmill({ mph: 6, incline: 4, minutes: 30, lb: 155, gait: "run" })!;

  return (
    <>
      <section className={`page-hero ${s.shortHero}`}>
        <div className="container">
          <ChartCrumbs
            crumbs={[
              { name: "Pace charts", path: "/pace-chart" },
              { name: "Treadmill", path: PATH }
            ]}
          />
          <h1>Treadmill pace calculator and chart</h1>
          <p className="page-hero-sub">
            6.0 mph is a 10:00 mile. At a 4% incline it takes about the effort of
            an {clockTime(example.flatPacePerMile)} mile on the flat.
          </p>
        </div>
      </section>

      <TreadmillCalculator songs={songs} />

      <section className="section container">
        <h2>Treadmill incline to flat pace</h2>
        <p>
          Find your speed, then read across to the incline. The pace you land on is what the same effort would run on
          a flat belt. Past 4% the real effort is probably higher than the table says.
        </p>
        <p className={s.swipe}>Swipe the table for steeper inclines →</p>
        <div className={`table-wrap ${s.wrap}`} tabIndex={0} role="region" aria-label="Flat pace by speed and incline">
          <table className={`results-table ${s.table} ${s.stickyFirst}`}>
            <caption className="sr-only">Flat pace per mile that takes the same effort, by treadmill speed and incline</caption>
            <thead>
              <tr>
                <th scope="col">mph</th>
                {INCLINE_COLUMNS.map((incline) => <th scope="col" key={incline}>{incline}%</th>)}
              </tr>
            </thead>
            <tbody>
              {inclineRows().map((row) => (
                <tr key={row.mph} className={row.mph.endsWith(".0") ? s.goal : undefined}>
                  <th scope="row">{row.mph}</th>
                  {row.paces.map((pace, i) => <td key={INCLINE_COLUMNS[i]}>{clockTime(pace)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="container prose-block" id="12-3-30">
        <h2>How many calories does 12-3-30 burn?</h2>
        <p>
          About {Math.round(session.calories)} at 155 lb. 12-3-30 is a 12% incline at 3.0 mph for 30 minutes:{" "}
          {session.miles.toFixed(1)} miles, with about {Math.round(session.climbFeet)} feet of climbing.
        </p>
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit}`}>
            <caption className="sr-only">12-3-30 calories by body weight</caption>
            <thead>
              <tr>
                <th scope="col">Weight</th>
                <th scope="col">Kilograms</th>
                <th scope="col">Calories</th>
                <th scope="col">Active calories</th>
              </tr>
            </thead>
            <tbody>
              {twelveThreeThirtyRows().map((row) => (
                <tr key={row.lb}>
                  <th scope="row">{row.lb} lb</th>
                  <td>{row.kg}</td>
                  <td>{row.calories}</td>
                  <td>{row.active}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          A <a href="https://doi.org/10.70252/ubix5911">2025 lab study</a> measured 14 adults doing it with their hands
          off the rails: 308 calories on average. The formula gives {Math.round(atStudyWeight.calories)} at{" "}
          {Math.round(STUDY_KG / KG_PER_LB)} lb, the average weight of the 16 who signed up. Holding the rails lowers the work, so your
          number drops too.
        </p>
      </section>

      <section className="section container">
        <h2>MPH to pace: every speed from 3.0 to 12.0</h2>
        <p>Find the speed on the belt and read across for the pace and what it adds up to over a race.</p>
        <div className={`table-wrap ${s.wrap}`}>
          <table className={`results-table ${s.table} ${s.fit} ${s.tight}`}>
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
        <h2>From pace to speed</h2>
        <p>
          Divide 60 by your minutes per mile: a 9:00 mile is 60 / 9 = 6.7 mph. For a race time instead, use
          the <Link href="/tools/pace-calculator">pace calculator</Link>.
        </p>
        <h2>Treadmill pace vs outdoor pace</h2>
        <p>
          There’s no wind on a treadmill, so the same speed feels a little easier indoors for some runners and harder
          for others. The common fix is a 1% incline. The research behind it is thin, so run by effort and treat the
          chart as the belt’s number, not a race prediction.{" "}
          <Link href="/rundown/treadmill-pace-vs-outdoor-pace-1-percent-incline">What the studies found</Link>.
        </p>
        <h2>How far to trust the numbers</h2>
        <p>
          Pace, distance and climb are arithmetic, so they’re as good as the treadmill’s own speed and incline.
          Effort and calories are estimates from the American College of Sports Medicine’s walking and running
          equations. A treadmill’s display can show something different.
        </p>
        <ul>
          <li>
            On a flat belt, the equations came within about 4% of{" "}
            <a href="https://doi.org/10.1249/01.MSS.0000147584.87788.0E">measured energy use</a> on average, for 24
            adults covering about a mile.
          </li>
          <li>
            In <a href="https://doi.org/10.1123/ijspp.2021-0021">33 experienced runners</a>, equal-effort paces from
            another chart held up to a 4% incline. Steeper than that, the hill was harder than the chart said. The
            running equation read low for those runners too.
          </li>
          <li>
            The walking equation is meant for about 1.9 to 3.7 mph. It read low in{" "}
            <a href="https://doi.org/10.2340/16501977-0570">a study of 36 adults</a>, half of them with multiple
            sclerosis, and lower still the faster they walked.
          </li>
        </ul>
        <details className="fineprint">
          <summary>The formulas</summary>
          <p>
            Oxygen use in ml per kg per minute is 3.5 + 0.1 × speed + 1.8 × speed × grade for walking, and
            3.5 + 0.2 × speed + 0.9 × speed × grade for running. Speed is in meters per minute and grade is the
            incline as a fraction. Calories count 5 for each liter of oxygen. Active calories leave out the first 3.5,
            which is what you’d use standing still.
          </p>
          <p>
            ACSM’s own book isn’t free to read, so we checked the equations on December 23, 2026 against
            two sources that reprint them:{" "}
            <a href="https://doi.org/10.3390/jcm9061889">Jang and colleagues, 2020</a>, and a University of New Mexico
            exercise physiology handout.
          </p>
        </details>
        <h2>Read next</h2>
        <ul>
          <li>
            <Link href="/rundown/treadmill-running-shoes">Treadmill running shoes</Link>
          </li>
          <li>
            <Link href="/rundown/treadmill-running-playlist">A treadmill running playlist</Link>
          </li>
        </ul>
        <h2>Pace charts by race</h2>
        <ChartNav current={PATH} />
      </section>
    </>
  );
}
