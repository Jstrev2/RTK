import Link from "next/link";
import Finder from "./finder";
import { loadShoeCards } from "@/lib/shoe-catalog";
import { FINDER_BUDGETS, type FinderAnswers } from "@/lib/shoe-finder";
import "@/components/shoes.css";

const RUNS = ["daily_trainer", "long_run", "speed_work", "race_day", "recovery_runs"];

export default async function ShoeFinderPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [shoes, params] = await Promise.all([loadShoeCards(), searchParams]);
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const feel = one("feel");
  const feet = one("feet");
  const budget = Number(one("budget"));
  const initial: FinderAnswers = {
    run: RUNS.includes(one("run")) ? one("run") : "",
    feel: feel === "soft" || feel === "balanced" || feel === "fast" ? feel : "",
    feet: feet === "none" || feet === "support" || feet === "wide" ? feet : "",
    budget: FINDER_BUDGETS.includes(budget) ? budget : 0
  };

  return (
    <div className="shoe-finder">
      <section className="page-hero shoe-finder-hero">
        <div className="container">
          <span className="eyebrow">Shoe Finder</span>
          <h1>Running shoe finder</h1>
          <p className="page-hero-sub">
            Choose your run, feel and fit. Get up to three matches from {shoes.length} road shoes, within the budget you set.{" "}
            <Link className="text-link" href="/shoes">
              See every shoe
            </Link>
            .
          </p>
        </div>
      </section>
      <section className="container shoe-index-body">
        <Finder shoes={shoes} initial={initial} />
        <details className="fineprint">
          <summary>How this works</summary>
          <p>
            Your answers filter the shoe database by run type, cushion, support, toe box and price. The rest are ranked by{" "}
            <Link className="text-link" href="/methodology#popularity">our popularity score</Link>, an estimate and not sales
            data, with newer versions first. We show one version per model. If you ask for support, true stability shoes
            come before neutral shoes that are only steadier than most.
          </p>
          <p>
            More room includes roomy toe boxes and models with a separate Wide version. When the result says Wide,
            select that width at checkout. Older models may be hard to find in your size.
          </p>
          <p>
            Each pick stays within your budget at its US list price. If a different feel opens up a match, we say so.
            Only you can raise the budget.
          </p>
        </details>
      </section>
    </div>
  );
}
