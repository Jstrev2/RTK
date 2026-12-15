"use client";

import { SUPPORT_LABEL, CUSHION_LABEL, modelName, type ShoeCard } from "@/lib/shoe-catalog";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ShoeBib from "@/components/shoe-bib";
import { trackEvent } from "@/lib/analytics";
import { FINDER_BUDGETS, runFinder, type FinderAnswers } from "@/lib/shoe-finder";

const RUNS = [
  { id: "daily_trainer", label: "Everyday miles", hint: "One shoe for most runs" },
  { id: "long_run", label: "Long runs", hint: "Comfy past 10 miles" },
  { id: "speed_work", label: "Fast workouts", hint: "Tempo and intervals" },
  { id: "race_day", label: "Race day", hint: "When the clock matters" },
  { id: "recovery_runs", label: "Easy days", hint: "Slow, soft, recovery" }
];

const FEELS = [
  { id: "soft", label: "Soft", hint: "Big cushion, sink in" },
  { id: "balanced", label: "Balanced", hint: "Cushioned, not mushy" },
  { id: "fast", label: "Fast", hint: "Light and snappy" }
] as const;

const FEET = [
  { id: "none", label: "Nothing special", hint: "Just comfy, please" },
  { id: "support", label: "Support", hint: "Feet roll in, flat feet" },
  { id: "wide", label: "More room", hint: "Wide feet, bunions" }
] as const;

const comparisonRows: [string, (shoe: ShoeCard) => string][] = [
  ["List price", s => s.price ? `$${s.price}` : "Varies"],
  ["Cushion", s => CUSHION_LABEL[s.cushion]],
  ["Support", s => SUPPORT_LABEL[s.support]],
  ["Toe box", s => s.wideOption ? "Select Wide for more room" : s.toeBox === "extra_wide" ? "Extra wide" : s.toeBox.charAt(0).toUpperCase() + s.toeBox.slice(1)],
  ["Drop", s => s.drop == null ? "Unknown" : s.drop + " mm"],
  ["Heel stack", s => s.stack ? s.stack + " mm" : "Unknown"],
  ["Men’s weight", s => s.weight ? s.weight + " oz" : "Unknown"]
];

const BUDGETS = [0, ...FINDER_BUDGETS];

function Tap({ on, label, hint, onClick }: { on: boolean; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" className={`finder-tap${on ? " is-on" : ""}`} aria-pressed={on} onClick={onClick}>
      <strong>{label}</strong>
      {hint ? <span>{hint}</span> : null}
    </button>
  );
}

export default function Finder({ shoes, initial }: { shoes: ShoeCard[]; initial: FinderAnswers }) {
  const [answers, setAnswers] = useState<FinderAnswers>(initial);
  const resultsRef = useRef<HTMLDivElement>(null);
  const ready = Boolean(answers.run && answers.feel && answers.feet);
  const result = useMemo(() => (ready ? runFinder(shoes, answers) : null), [shoes, answers, ready]);
  const lastOutcome = useRef<string | null>(null);
  const outcome = !result ? null : result.picks.length ? "shoe_finder_result" : "shoe_finder_empty";

  useEffect(() => {
    const params = new URLSearchParams();
    if (answers.run) params.set("run", answers.run);
    if (answers.feel) params.set("feel", answers.feel);
    if (answers.feet) params.set("feet", answers.feet);
    if (answers.budget) params.set("budget", String(answers.budget));
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    if (outcome && outcome !== lastOutcome.current) {
      trackEvent(outcome);
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    lastOutcome.current = outcome;
  }, [answers, outcome]);

  const set = (patch: Partial<FinderAnswers>) => setAnswers((current) => ({ ...current, ...patch }));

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

  return (
    <div className="finder">
      <div className="finder-step">
        <h2>
          <span className="clock">1</span> What are they for?
        </h2>
        <div className="finder-taps">
          {RUNS.map((run) => (
            <Tap key={run.id} on={answers.run === run.id} label={run.label} hint={run.hint} onClick={() => set({ run: run.id })} />
          ))}
        </div>
      </div>

      <div className="finder-step">
        <h2>
          <span className="clock">2</span> How should they feel?
        </h2>
        <div className="finder-taps">
          {FEELS.map((feel) => (
            <Tap key={feel.id} on={answers.feel === feel.id} label={feel.label} hint={feel.hint} onClick={() => set({ feel: feel.id })} />
          ))}
        </div>
      </div>

      <div className="finder-step">
        <h2>
          <span className="clock">3</span> Anything your feet need?
        </h2>
        <div className="finder-taps">
          {FEET.map((feet) => (
            <Tap key={feet.id} on={answers.feet === feet.id} label={feet.label} hint={feet.hint} onClick={() => set({ feet: feet.id })} />
          ))}
        </div>
      </div>

      <div className="finder-step">
        <h2>
          <span className="clock">$</span> Budget <small>optional</small>
        </h2>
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
      </div>

      <div ref={resultsRef} className="finder-results" aria-live="polite">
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
                    {raise.from ? `Shoes that fit every answer start at $${raise.from}.` : "Shoes that fit every answer cost more."}{" "}
                    {raiseButton("text-button")}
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
                      {comparisonRows.map(([label, value]) => (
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
            <p className="brand-sub">US catalog prices. Check your size and width on the model page before buying.</p>
            <div className="finder-more">
              {result.total > 3 ? (
                <Link className="btn btn-flare" href={result.gridHref}>
                  See all {result.total} matches
                </Link>
              ) : null}
              <button type="button" className="text-button" onClick={() => setAnswers({ run: "", feel: "", feet: "", budget: 0 })}>
                Start over
              </button>
            </div>
          </>
        ) : result && raise ? (
          <div className="empty">
            <p>
              Nothing at ${answers.budget} or less fits those answers.
              {raise.from ? ` The closest starts at $${raise.from}.` : ""}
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
