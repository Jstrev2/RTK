import Link from "next/link";
import { clockTime, raceMiles, raceSplits } from "@/lib/pace-band";

const links = new Map([
  ["songs-for-a-10-minute-mile", ["/tools/music?run=easy&pace=10:00&unit=mi&minutes=30#playlist", "Three miles in 30 minutes", "Open a mix at 162 steps per minute. Use the play buttons to try each beat, then adjust the cadence to match your stride.", "Try the mix"]],
  ["running-shoes-for-rain", ["/tools/attire-guide?t=45&wind=12&sky=rain#outfit", "45°F, rain and a 12 mph wind", "Check your layers for an easy run, then change the wind and rain to match your route.", "See the outfit"]],
  ["winter-running-shoes", ["/tools/attire-guide?t=28&wind=10&sky=snow#outfit", "28°F with snow and a 10 mph wind", "Check what to wear from head to hands, then adjust the temperature for your start time.", "See the outfit"]],
  ["how-to-fuel-a-run-in-hot-weather", ["/tools/attire-guide?t=80&humidity=75#outfit", "80°F with 75% humidity", "Compare your layers for a dry morning and a humid one.", "Check your forecast"]],
  ["should-you-run-the-day-before-a-race", ["/tools/attire-guide", "Lay out your race kit", "Use tomorrow’s forecast at the start line to choose your layers.", "Check the forecast"]],
  ["zone-2-running-how-slow-how-long", ["/tools/zone-2-calculator", "Set an easy pace", "Compare the heart-rate ranges and check your easy pace against a recent race.", "Calculate Zone 2"]],
  ["how-to-pace-a-10k", ["/tools/race-time-predictor", "Set a 10K goal from your last 5K", "Use a recent finish to estimate a time before choosing splits.", "Predict my time"]],
  ["lightweight-trainers-for-faster-days", ["/shoes/adidas-adizero-adios-10", "Waiting for the Adios 10?", "Check the release details and what’s changing from the Adios 9.", "See the Adios 10"]],
  ["zero-drop-running-shoes-transition-plan", ["/shoes/compare/altra-escalante-4-vs-altra-escalante-5", "Same drop, different bend", "See how the foam, rubber and collar changed between the Escalante 4 and 5.", "Compare the Escalantes"]],
  ["stability-shoes-vs-neutral-do-you-need-support", ["/shoes/compare/brooks-ariel-gts-24-vs-brooks-ariel-gts-26", "Ariel GTS 24 or 26?", "See what changed in the upper and when the older pair is the better buy.", "Compare the Ariels"]],
  ["what-is-a-daily-trainer", ["/shoes/compare/mizuno-neo-zen-vs-saucony-endorphin-azura", "Two $150 daily trainers", "Compare the Neo Zen’s knit and soft heel with the Azura’s firmer rocker.", "Compare both shoes"]],
  ["carbon-plate-shoes-for-non-elite-runners", ["/shoes/compare/saucony-endorphin-elite-2-vs-saucony-endorphin-pro-5", "Two carbon racers, $50 apart", "Compare the platform and foam of the Endorphin Pro 5 and Elite 2.", "Compare the racers"]],
  ["longest-run-for-a-half-marathon", ["/shoes/compare/brooks-glycerin-max-3-vs-mizuno-wave-sky-prime", "Choosing a long-run shoe", "Compare the Glycerin Max 3 and Sky Prime before your next long run.", "Compare the trainers"]]
]);

export const exampleSlugs = new Set([...links.keys(), "pace-for-a-2-hour-half-marathon"]);

export default function GuideExample({ slug }: { slug: string }) {
  if (slug === "pace-for-a-2-hour-half-marathon") {
    const splits = raceSplits(raceMiles["half-marathon"], 7200, "mi");
    return (
      <aside className="rd-band" aria-label="Example pace band" data-block="guide_example">
        <span className="eyebrow">Half marathon · 2:00 goal</span>
        <h2>Elapsed time at each mile</h2>
        <dl>
          {splits.map(({ marker, elapsed, finish }) => (
            <div key={marker}>
              <dt>{finish ? "Finish" : `Mile ${marker}`}</dt>
              <dd>{clockTime(elapsed)}</dd>
            </div>
          ))}
        </dl>
        <a className="btn btn-volt" href="/tools/pace-calculator?race=half-marathon&t=120#plan">Edit and print this band →</a>
      </aside>
    );
  }
  const link = links.get(slug);
  if (!link) return null;
  const [href, title, copy, label] = link;
  return (
    <aside className="panel-dark rd-tool" data-block="guide_example">
      <div><h2>{title}</h2><p>{copy}</p></div>
      <Link className="btn btn-volt" href={href} prefetch={false}>{label} →</Link>
    </aside>
  );
}
