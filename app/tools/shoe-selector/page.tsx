import Link from "next/link";
import Finder from "./finder";
import { UrlGate } from "@/components/url-state";
import { loadShoeCards } from "@/lib/shoe-catalog";
import "@/components/shoes.css";

// Static on purpose: the answers are read in the browser (components/url-state.tsx).
// Reading searchParams here would put the canonical in the body for Googlebot.
export const revalidate = 21600;

export default async function ShoeFinderPage() {
  const shoes = await loadShoeCards();
  const checkedWide = shoes.filter((shoe) => shoe.wide).length;

  return (
    <div className="shoe-finder">
      <section className="page-hero shoe-finder-hero">
        <div className="container">
          <span className="eyebrow">Shoe Finder</span>
          <h1>Running shoe finder</h1>
          <p className="page-hero-sub">
            Choose your run, feel and fit. Get up to three matches from {shoes.length} road shoes, with the reason for each,
            within the budget you set.{" "}
            <Link className="text-link" href="/shoes" prefetch={false}>
              See every shoe
            </Link>
            .
          </p>
        </div>
      </section>
      <section className="container shoe-index-body">
        <UrlGate keys={["run", "feel", "feet", "budget"]} />
        <Finder shoes={shoes} />
        <details className="fineprint url-gated">
          <summary>How this works</summary>
          <p>
            Your answers filter the shoe database by run type, cushion, support, room and list price. The rest are ranked by{" "}
            <Link className="text-link" href="/methodology#popularity">popularity</Link>: where each shoe sits in Zappos&apos;
            and Running Warehouse&apos;s best-seller rankings, its Zappos reviews and how often it is searched for. We show
            one version per model, the current one when it fits.
          </p>
          <p>
            A few answers come before popularity. For race day or speed work, shoes made first for that run come first. If
            you ask for support, stability shoes come before ones with light support. If you don&apos;t, stability shoes come
            last. A replaced version doesn&apos;t lead while a current shoe fits, and neither does a shoe from two or more
            years ago that is missing from those rankings and searches. The second and third picks come from other brands
            when their shoes fit as well and are at least half as popular.
          </p>
          <p>
            Soft means our max cushion group. There is no shared scale for how soft a foam feels. Fast means made for speed
            work or racing, or 8.5 oz and under in men&apos;s.
          </p>
          <p>
            Wide sizes shows shoes we have found in a wide size on a store or brand page, {checkedWide} so far. A shoe that
            isn&apos;t there may still come in wide. Toe room uses our own rating of the toe box, which is a judgment and not
            a measurement.
          </p>
          <p>
            Each pick stays within your budget at its US list price. If something has to give to find a match, we say what.
            Only you can raise the budget.
          </p>
        </details>
      </section>
    </div>
  );
}
