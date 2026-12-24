import Link from "next/link";

const RUNS = ["daily_trainer", "long_run", "speed_work", "race_day", "recovery_runs"];

type Props = {
  heading: string;
  /** A usage id to start the Finder on, so the first question is already answered. */
  run?: string;
};

/**
 * A way into the Shoe Finder from a page about one shoe or two. Most readers
 * land on those pages from a search and never see the Finder otherwise.
 */
export default function FinderNudge({ heading, run }: Props) {
  const href = run && RUNS.includes(run) ? `/tools/shoe-selector?run=${run}` : "/tools/shoe-selector";
  return (
    <section className="container shoe-section" data-block="finder_nudge">
      <div className="panel finder-nudge">
        <div>
          <h2>{heading}</h2>
          <p>Answer three quick questions. The Shoe Finder picks up to three shoes for how you run, within your budget.</p>
        </div>
        <Link className="btn btn-primary" href={href} prefetch={false}>
          Find my shoe
        </Link>
      </div>
    </section>
  );
}
