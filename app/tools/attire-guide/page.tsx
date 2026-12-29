import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { DEFAULTS, changeWords, degrees, outfitFor, outfitWords, type Conditions, type Part } from "@/lib/outfit";
import Outfit from "./outfit";
import s from "./outfit.module.css";

export const metadata = pageMetadata({
  title: "What to Wear Running by Temperature | Clothing Calculator",
  description: "What to wear running at 20, 30, 40, 50 and 60 degrees, with a chart from 0 to 90°F. Set the wind, rain and effort, or use tomorrow's forecast.",
  path: "/tools/attire-guide"
});

/* The hero, the chart and the sections all come from the tool's own rules: an easy, dry run in a light wind. */
const at = (temp: number, change: Partial<Conditions> = {}) => outfitFor({ ...DEFAULTS, temp, ...change });
const words = (temp: number) => outfitWords(at(temp));

const CHART = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
/* The temperatures people search for by name ("what to wear running in 45 degree weather" is one). */
const SECTIONS = [20, 30, 40, 45, 50, 60];

/** A chart cell. "None" where the tool says to go without. */
const cell = (temp: number, ...parts: Part[]) =>
  at(temp).parts
    .filter((p) => parts.includes(p.part))
    .map((p, i) => (p.item.phrase === "no gloves" ? "None" : i ? p.item.phrase.replace(/^an? /, "") : p.item.label))
    .join(", ");

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default function AttirePage() {
  return (
    <>
      <section className={`page-hero ${s.hero}`}>
        <div className="container">
          <span className="eyebrow">Running clothing calculator</span>
          <h1>What to wear running</h1>
          <p className="page-hero-sub">
            At 40 degrees, wear {words(40)}. At 50, {words(50)}. At 60, {words(60)}.
          </p>
        </div>
      </section>
      <section className="container">
        <Outfit />
        <aside className={s.example} aria-label="Example forecast" data-block="forecast_example">
          <div>
            <span className="eyebrow">An easy run in the rain</span>
            <h2>45°F with a 12 mph wind</h2>
            <p>For a dry, calm run at 45°F, start with {outfitWords(at(45, { wind: 0 }))}.</p>
            <p>With rain and wind, wear {outfitWords(at(45, { wind: 12, sky: "Rain" }))}.</p>
          </div>
          <a className="btn btn-volt" href="/tools/attire-guide?t=45&wind=12&sky=rain#tool">Try this forecast →</a>
        </aside>
      </section>

      <section className={`section container ${s.chart}`} id="chart">
        <div className="section-head">
          <h2>What to wear running: temperature chart</h2>
        </div>
        <table className="results-table">
          <thead>
            <tr><th scope="col">Temp</th><th scope="col">Top</th><th scope="col">Legs</th><th scope="col">Hands</th><th scope="col">Head and neck</th></tr>
          </thead>
          <tbody>
            {CHART.map((temp) => (
              <tr key={temp}>
                <th scope="row">
                  {SECTIONS.includes(temp) ? <a className="text-link" href={`#${temp}-degrees`}>{degrees(temp)}</a> : degrees(temp)}
                  <small>{degrees(temp, true)}</small>
                </th>
                <td>{cell(temp, "Top")}</td>
                <td>{cell(temp, "Legs")}</td>
                <td>{cell(temp, "Hands")}</td>
                <td>{cell(temp, "Head", "Neck and face")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="section-note">
          For an easy run in dry weather with a light wind ({DEFAULTS.wind} mph). These are our own comfort rules, not a study: use them as a starting point and adjust to how warm you run.
          From 80°F up, the heat matters more than the clothes. Slow down and carry water.
        </p>

        <div className={s.temps}>
          {SECTIONS.map((temp) => {
            const base = at(temp);
            const cases = [
              ["If it's windy (20 mph)", changeWords(base, at(temp, { wind: 20 }))],
              temp < 35
                ? ["If it's snowing", `${changeWords(base, at(temp, { sky: "Snow" }))}; pick shoes with grip`]
                : ["If it's raining", changeWords(base, at(temp, { sky: "Rain" }))],
              ["If you're running hard", changeWords(base, at(temp, { effort: "Hard" }))]
            ];
            return (
              <section key={temp} id={`${temp}-degrees`} className="panel">
                <h2>What to wear running in {temp} degree weather</h2>
                <p>
                  <strong>At {degrees(temp)} ({degrees(temp, true)}), wear {words(temp)}</strong> for an easy run on a dry day.
                </p>
                <ul>
                  {cases.map(([when, change]) => (
                    <li key={when}><b>{when}:</b> {change || "wear the same outfit"}.</li>
                  ))}
                </ul>
                {/* A plain link: a full load, so the tool reads the new address. */}
                <a className="text-link" href={`/tools/attire-guide?t=${temp}#tool`}>{`Set the tool to ${degrees(temp)}`}</a>
              </section>
            );
          })}
        </div>
      </section>

      <section className="container prose-block">
        <h2>How to adjust your layers</h2>
        <p>Start with a shirt you like on an easy run. If you usually end up tying it around your waist, choose “I run hot” for a lighter outfit. A harder effort also shifts the suggestions toward lighter layers. We remember how warm you run on this device.</p>
        <p>For a race, separate what you’ll wear in the starting corral from what you’ll run in. Pack an extra layer for the wait and a dry top for the trip home.</p>
        <p>On cold or wet roads, shoes matter as much as layers. See <Link href="/rundown/winter-running-shoes">winter running shoes</Link> and <Link href="/rundown/running-shoes-for-rain">running shoes for rain</Link>.</p>
        <Link className="btn btn-flare" href="/tools/pace-calculator">Plan your splits and print a pace band →</Link>
        <details className="fineprint">
          <summary>How this works</summary>
          <p>
            We start from the temperature, add 4 degrees for a steady run or 8 for a hard one, and move it 7 either way if you run hot or cold. Wind over 10 mph and wet weather take some away, less so as it warms from 55 to 70°F. That number picks each layer. We wrote these rules for comfort. No study sets them.
          </p>
          <p>
            Three things come from the National Weather Service: <a href="https://www.weather.gov/safety/cold-wind-chill-chart">wind chill and the frostbite time</a>, the <a href="https://www.weather.gov/ama/heatindex">heat index</a>, and the <a href="https://www.weather.gov/arx/why_dewpoint_vs_humidity">dew point</a> at which air starts to feel oppressive. The heat index assumes a person walking in the shade, so a runner will feel hotter than it says.
          </p>
          <p>
            Forecasts come from its <a href="https://www.weather.gov/documentation/services-web-api">free public service</a>, asked by your own browser. ZIP code locations are from the US Census Bureau.
          </p>
        </details>
      </section>
    </>
  );
}
