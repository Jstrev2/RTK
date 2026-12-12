import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import Outfit from "./outfit";

export const metadata = pageMetadata({
  title: "What to Wear Running by Temperature | Clothing Calculator",
  description: "Choose your temperature, wind, rain and effort for a running outfit from head to toe. Switch between Fahrenheit and Celsius and adjust for how warm you run.",
  path: "/tools/attire-guide"
});

export default function AttirePage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">Running clothing calculator</span>
          <h1>What to wear running</h1>
          <p className="page-hero-sub">Use the forecast for the start of your run. Adjust the layers for wind, rain and how warm you usually feel.</p>
        </div>
      </section>
      <section className="container">
        <Outfit />
      </section>
      <section className="section container prose-block">
        <h2>How to adjust your layers</h2>
        <p>Start with a shirt you like on an easy run. If you usually end up tying it around your waist, choose “I run hot” for a lighter outfit. A harder effort also shifts the suggestions toward lighter layers.</p>
        <p>For a race, separate what you’ll wear in the starting corral from what you’ll run in. Pack an extra layer for the wait and a dry top for the trip home.</p>
        <p>These are comfort suggestions. Check local weather alerts and route conditions before you head out.</p>
        <Link className="btn btn-flare" href="/tools/pace-calculator">Plan your splits and print a pace band →</Link>
      </section>
    </>
  );
}
