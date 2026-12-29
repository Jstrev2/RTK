import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import s from "./tools.module.css";

export const metadata = pageMetadata({
  title: "Free Running Tools and Calculators",
  description:
    "Every free Runner Toolkit tool: shoe finder, shoe comparison, playlist builder, fuel plan, pace calculator, race time predictor, zone 2, treadmill and more.",
  path: "/tools"
});

type Tool = { href: string; name: string; does: string };

const GROUPS: { title: string; tools: Tool[] }[] = [
  {
    title: "Before you buy",
    tools: [
      { href: "/tools/shoe-selector", name: "Shoe Finder", does: "Three questions, up to three shoes, with the reason for each." },
      { href: "/shoes/compare", name: "Compare two shoes", does: "Price, weight, stack, drop and support, side by side." },
      { href: "/fuel/compare", name: "Compare race fuel", does: "Price per 25g of carbs, caffeine and how many your race takes." }
    ]
  },
  {
    title: "For race day",
    tools: [
      { href: "/tools/pace-calculator", name: "Pace Calculator", does: "Your pace, every split and a band to print." },
      { href: "/tools/race-time-predictor", name: "Race Time Predictor", does: "Your likely time at the next distance, and the range runners like you landed in." },
      { href: "/tools/fueling", name: "Fuel Finder", does: "How many gels, when to take each one and what to pack." },
      { href: "/pace-chart/boston-qualifying-times", name: "Boston qualifying times", does: "Your standard, the recent cutoffs and the pace you need." }
    ]
  },
  {
    title: "For today's run",
    tools: [
      { href: "/tools/music", name: "Music Finder", does: "A playlist that matches your steps, as long as your run." },
      { href: "/tools/attire-guide", name: "What to wear", does: "An outfit for the temperature, wind and rain, or for tomorrow's forecast." },
      { href: "/tools/zone-2-calculator", name: "Zone 2 Calculator", does: "Your easy pace and heart rate, on both scales runners use." },
      { href: "/pace-chart/treadmill", name: "Treadmill Calculator", does: "Speed and incline turned into pace, effort and calories." }
    ]
  }
];

export default function ToolsPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <h1>Running tools</h1>
          <p className="page-hero-sub">Choose your shoes, dress for the weather or plan a race. All free, with no account needed.</p>
        </div>
      </section>
      {GROUPS.map((group) => (
        <section key={group.title} className={`container ${s.group}`}>
          <h2>{group.title}</h2>
          <ul className={s.list}>
            {group.tools.map((tool) => (
              <li key={tool.href}>
                <Link className={s.tool} href={tool.href} prefetch={false}>
                  <strong>{tool.name}</strong>
                  <span>{tool.does}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="container section">
        <h2>Try a three-mile run</h2>
        <p>
          Heading out for 30 minutes at a 10-minute mile?{" "}
          <a className="text-link" href="/tools/attire-guide?t=45&wind=12&sky=rain#outfit">Dress for 45°F and rain</a>{" "}
          and <a className="text-link" href="/tools/music?run=easy&pace=10:00&unit=mi&minutes=30#playlist">open the matching mix</a>.
        </p>
        <p>
          Looking for a finish time? Every one is on the <Link className="text-link" href="/pace-chart">pace charts</Link>. For
          songs by speed, see <Link className="text-link" href="/music">songs by BPM</Link>.
        </p>
      </section>
    </>
  );
}
