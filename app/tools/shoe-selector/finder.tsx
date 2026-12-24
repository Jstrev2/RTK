"use client";

import { SUPPORT_LABEL, CUSHION_LABEL, modelName, wideText, type ShoeCard } from "@/lib/shoe-card";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import Link from "next/link";
import ShoeBib from "@/components/shoe-bib";
import { useUrlState } from "@/components/url-state";
import { trackEvent } from "@/lib/analytics";
import { answersFromParams, answersToQuery, EMPTY_ANSWERS, FINDER_BUDGETS, runFinder, type FinderAnswers } from "@/lib/shoe-finder";

const RUNS = [
  { id: "daily_trainer", label: "Everyday miles", hint: "One shoe for most runs" },
  { id: "long_run", label: "Long runs", hint: "Comfy past 10 miles" },
  { id: "speed_work", label: "Fast workouts", hint: "Tempo and intervals" },
  { id: "race_day", label: "Race day", hint: "When the clock matters" },
  { id: "recovery_runs", label: "Easy days", hint: "Slow, soft, recovery" }
];

const FEELS = [
  { id: "soft", label: "Soft", hint: "Max cushion" },
  { id: "balanced", label: "Balanced", hint: "Cushioned, not mushy" },
  { id: "fast", label: "Fast", hint: "Light or built for speed" }
] as const;

const FEET = [
  { id: "none", label: "Nothing special", hint: "Just comfy, please" },
  { id: "support", label: "Support", hint: "Feet roll in, flat feet" },
  { id: "wide", label: "Wide sizes", hint: "Wide feet, 2E or 4E" },
  { id: "toes", label: "Toe room", hint: "Bunions, squeezed toes" }
] as const;

const comparisonRows: [string, (shoe: ShoeCard) => string][] = [
  ["List price", s => s.price ? `$${s.price}` : "Varies"],
  ["Cushion", s => CUSHION_LABEL[s.cushion]],
  ["Support", s => SUPPORT_LABEL[s.support]],
  ["Toe box, our rating", s => s.toeBox === "extra_wide" ? "Extra wide" : s.toeBox.charAt(0).toUpperCase() + s.toeBox.slice(1)],
  ["Wide sizes", s => s.wide ? wideText(s.wide) : s.widthsRead ? "None listed" : "Not checked yet"],
  ["Drop", s => s.drop == null ? "Unknown" : s.drop + " mm"],
  ["Heel stack", s => s.stack ? s.stack + " mm" : "Unknown"],
  ["Men’s weight", s => s.weight ? s.weight + " oz" : "Unknown"]
];

const BUDGETS = [0, ...FINDER_BUDGETS];

// The answers whose results were last on screen. Coming back to them with the
// Back button is not a new result: no event, and the browser keeps the place.
let lastShown = "";

function Tap({ on, label, hint, onClick }: { on: boolean; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" className={`finder-tap${on ? " is-on" : ""}`} aria-pressed={on} onClick={onClick}>
      <strong>{label}</strong>
      {hint ? <span>{hint}</span> : null}
    </button>
  );
}

/** One question. The heading names the group of buttons for screen readers. */
function Step({ id, mark, title, children }: { id: string; mark: string; title: ReactNode; children: ReactNode }) {
  return (
    <div className="finder-step" role="group" aria-labelledby={`finder-${id}`}>
      <h2 id={`finder-${id}`}>
        <span className="clock" aria-hidden="true">
          {mark}
        </span>{" "}
        {title}
      </h2>
      {children}
    </div>
  );
}

export default function Finder({ shoes }: { shoes: ShoeCard[] }) {
  const { value: answers, change, watch } = useUrlState<FinderAnswers>(EMPTY_ANSWERS, answersFromParams, answersToQuery);
  const resultsRef = useRef<HTMLDivElement>(null);
  const ready = Boolean(answers.run && answers.feel && answers.feet);
  const result = useMemo(() => (ready ? runFinder(shoes, answers) : null), [shoes, answers, ready]);
  const lastOutcome = useRef<string | null>(null);
  const outcome = !result ? null : result.picks.length ? "shoe_finder_result" : "shoe_finder_empty";

  useEffect(() => {
    const query = answersToQuery(answers);
    if (outcome && outcome !== lastOutcome.current && query !== lastShown) {
      trackEvent(outcome);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      resultsRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    }
    if (outcome) lastShown = query;
    lastOutcome.current = outcome;
  }, [answers, outcome]);

  const set = (patch: Partial<FinderAnswers>) => change({ ...answers, ...patch });

  // The budget is only ever raised by the runner, with this button.
  const raise = result?.raise ?? null;
  const raiseButton = (className: string) =>
    raise ? (
      <button
        type="button"
        className={className}
        onClick={() => {
          trackEvent("shoe_finder_budget_raise");
          set({ budget: raise.budget });
        }}
      >
        {raise.budget ? `Show $${raise.budget} or less` : "Show any price"}
      </button>
    ) : null;
  const count = result?.picks.length ?? 0;
  const checkedWide = useMemo(() => shoes.filter((shoe) => shoe.wide).length, [shoes]);
  const rows = comparisonRows.filter(([label]) => label !== "Wide sizes" || result?.picks.some(({ shoe }) => shoe.wide));

  return (
    <div className="finder">
      {watch}
      <Step id="run" mark="1" title="What are they for?">
        <div className="finder-taps">
          {RUNS.map((run) => (
            <Tap key={run.id} on={answers.run === run.id} label={run.label} hint={run.hint} onClick={() => set({ run: run.id })} />
          ))}
        </div>
      </Step>

      <Step id="feel" mark="2" title="How should they feel?">
        <div className="finder-taps">
          {FEELS.map((feel) => (
            <Tap key={feel.id} on={answers.feel === feel.id} label={feel.label} hint={feel.hint} onClick={() => set({ feel: feel.id })} />
          ))}
        </div>
      </Step>

      <Step id="feet" mark="3" title="Anything your feet need?">
        <div className="finder-taps">
          {FEET.map((feet) => (
            <Tap key={feet.id} on={answers.feet === feet.id} label={feet.label} hint={feet.hint} onClick={() => set({ feet: feet.id })} />
          ))}
        </div>
      </Step>

      <Step id="budget" mark="$" title={<>Budget <small>optional</small></>}>
        <div className="chips">
          {BUDGETS.map((budget) => (
            <button
              key={budget}
              type="button"
              className={`chip${answers.budget === budget ? " is-on" : ""}`}
              aria-pressed={answers.budget === budget}
              onClick={() => set({ budget })}
            >
              {budget ? `$${budget} or less` : "Any price"}
            </button>
          ))}
        </div>
      </Step>

      <p className="sr-only" role="status">
        {result ? `${count} ${count === 1 ? "match" : "matches"}. ${result.loosened ?? ""}` : ""}
      </p>
      <div ref={resultsRef} className="finder-results url-gated">
        {result && result.picks.length ? (
          <>
            <div className="section-head">
              <div>
                <span className="eyebrow">{count === 1 ? "Your top pick" : `Your top ${count}`}</span>
                <h2>{count === 1 ? "Try this one first." : "Try these first."}</h2>
              </div>
            </div>
            {result.loosened ? (
              <p className="form-message">
                {result.loosened}
                {raise ? (
                  <>
                    {" "}
                    {raise.what} {raise.from ? `start at $${raise.from}` : "cost more"}. {raiseButton("text-button")}
                  </>
                ) : null}
              </p>
            ) : null}
            <div className="bib-grid">
              {result.picks.map((pick, i) => (
                <ShoeBib key={pick.shoe.id} shoe={pick.shoe} number={i + 1} badge={pick.badge} reason={pick.reason} eager />
              ))}
            </div>
            {count > 1 && (
              <details className="finder-compare" onToggle={e => {
                if (e.currentTarget.open) trackEvent("shoe_finder_compare");
              }}>
                <summary>Compare these {count} shoes</summary>
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Shoe comparison">
                  <table className="vs-table">
                    <thead><tr>
                      <th scope="col">Model</th>
                      {result.picks.map(({shoe}) => <th scope="col" key={shoe.id}><Link className="text-link" href={`/shoes/${shoe.id}`}>{shoe.brand} {modelName(shoe)}</Link></th>)}
                    </tr></thead>
                    <tbody>
                      {rows.map(([label, value]) => (
                        <tr key={label}>
                          <th scope="row">{label}</th>
                          {result.picks.map(({shoe}) => <td key={shoe.id}>{value(shoe)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            {answers.feet === "wide" && result.picks.some(({ shoe }) => shoe.wide) ? (
              <p className="brand-sub">
                We&apos;ve found wide sizes for {checkedWide} shoes. Others may come in wide too.{" "}
                <button type="button" className="text-button" onClick={() => set({ feet: "toes" })}>
                  Show roomy toe boxes instead
                </button>
              </p>
            ) : null}
            <p className="brand-sub">US catalog prices. Check your size and width on the model page before buying.</p>
            <div className="finder-more">
              {result.total > count ? (
                <Link className="btn btn-flare" href={result.gridHref} prefetch={false}>
                  See all {result.total} matches
                </Link>
              ) : null}
              <button type="button" className="text-button" onClick={() => change(EMPTY_ANSWERS)}>
                Start over
              </button>
            </div>
          </>
        ) : result && raise ? (
          <div className="empty">
            <p>
              Nothing at ${answers.budget} or less fits those answers.
              {raise.from ? ` ${raise.what} start${raise.what === "The closest" ? "s" : ""} at $${raise.from}.` : ""}
            </p>
            {raiseButton("btn btn-flare")}
          </div>
        ) : result ? (
          <div className="empty">No shoe fits that. Try another answer above.</div>
        ) : (
          <div className="empty">Choose your run, feel and fit to see your matches.</div>
        )}
      </div>
    </div>
  );
}
