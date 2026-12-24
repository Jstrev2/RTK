"use client";

import Link from "next/link";
import { useState } from "react";
import Announce from "@/components/announce";
import { trackEvent } from "@/lib/analytics";
import { findRaceDef, finishSlug, planTimesFor } from "@/lib/fueling";
import { clockTime, KM_PER_MILE } from "@/lib/pace-band";
import { predictRace, rangeText, STUDY_RACES, studyRace, type Prediction } from "@/lib/race-predict";
import RaceInputs from "./race-inputs";
import s from "./race-tools.module.css";
import { useRecentRace } from "./use-recent-race";

/** The /fuel/plan page nearest a finish time. Half and marathon only. */
function fuelPlan({ id, seconds }: Prediction) {
  const race = id === "half-marathon" || id === "marathon" ? findRaceDef(id) : null;
  if (!race) return null;
  const minutes = planTimesFor(race).reduce((best, t) => (Math.abs(t - seconds / 60) < Math.abs(best - seconds / 60) ? t : best));
  return `/fuel/plan/${id}/${finishSlug(minutes)}`;
}

/** Where a time sits on a bar that runs from 20% faster to 25% slower than the prediction. */
const spot = (time: number, predicted: number) => `${Math.min(100, Math.max(0, ((time / predicted - 0.8) / 0.45) * 100))}%`;

export default function Predictor() {
  const recent = useRecentRace({ race: "half-marathon", seconds: 7200 }, "race_predicted", { milesInLink: true });
  const [copied, setCopied] = useState<{ link: string; ok: boolean }>();
  const { shown, weekly } = recent;
  const from = studyRace(shown.race);
  const toMarathon = shown.race !== "marathon";
  // Longest first: the marathon is what most people come to ask about.
  const rows = STUDY_RACES.filter((race) => race.id !== shown.race)
    .map((race) => predictRace(shown.race, shown.seconds, race.id, weekly))
    // Whole seconds, so the pace here is the one on the pace band it links to.
    .map((row) => ({ ...row, seconds: Math.round(row.seconds) }))
    .reverse();
  const link = `/tools/race-time-predictor?race=${shown.race}&sec=${shown.seconds}${toMarathon ? `&mpw=${weekly}` : ""}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(link, window.location.origin).href);
      trackEvent("race_prediction_share");
      setCopied({ link, ok: true });
    } catch {
      setCopied({ link, ok: false });
    }
  };

  return (
    <div className={s.tool}>
      <div className={`panel ${s.inputs}`}>
        <RaceInputs recent={recent} />
        {recent.race !== "marathon" && (
          <div>
            <label className="label" htmlFor="miles">Miles a week</label>
            <input id="miles" className="input" type="number" inputMode="numeric" min={0} max={150} value={recent.miles}
              aria-describedby="miles-help" onChange={(e) => recent.changeMiles(e.target.value)} />
            <p id="miles-help" className={s.help}>
              {recent.milesMissing ? "Using 30, the middle of the study. " : ""}A typical week of marathon training. It only
              changes the marathon.
            </p>
          </div>
        )}
        <button type="button" className="btn btn-ghost" onClick={copy}>
          {copied?.link !== link ? "Copy a link to this" : copied.ok ? "Link copied" : "Copy failed"}
        </button>
      </div>

      <div className={`panel-dark ${s.results}`} data-stale={recent.error || recent.ask.length ? "" : undefined}>
        <h2>From a <span className="clock">{clockTime(shown.seconds)}</span> {from.name}</h2>
        <ul className={s.rows}>
          {rows.map((row) => {
            const fuel = fuelPlan(row);
            return (
              <li key={row.id}>
                <div className={s.rowHead}>
                  <h3>{row.label}</h3>
                  <b className="clock">{clockTime(row.seconds)}</b>
                  <span>
                    {clockTime(row.seconds / row.miles)} a mile, {clockTime(row.seconds / row.miles / KM_PER_MILE)} per km
                  </span>
                </div>
                <div className={s.bar} aria-hidden="true">
                  <i style={{ left: spot(row.most[0], row.seconds), right: `calc(100% - ${spot(row.most[1], row.seconds)})` }} />
                  <b style={{ left: spot(row.half[0], row.seconds), right: `calc(100% - ${spot(row.half[1], row.seconds)})` }} />
                  <em style={{ left: spot(row.seconds, row.seconds) }} />
                </div>
                <p>
                  Half of runners: <strong className="clock">{rangeText(row.half)}</strong>
                  <br />8 in 10: <span className="clock">{rangeText(row.most)}</span>
                </p>
                {row.id === "marathon" && (
                  <p className={s.note}>
                    The usual formula says {clockTime(row.usual)}. That was too fast for 86% of the marathoners in the study.
                    {(weekly < 20 || weekly > 70) && ` Few of them trained ${weekly < 20 ? "under 20" : "over 70"} miles a week, so this one is rough.`}
                  </p>
                )}
                {row.rare && (
                  <p className={s.note}>
                    Few of the {row.runners} runners behind this range were as {row.rare} as you, so treat it as rough.
                  </p>
                )}
                <p className={s.links}>
                  <Link href={`/tools/pace-calculator?race=${row.id}&sec=${row.seconds}#plan`}>
                    Pace band<span className="sr-only"> for this {studyRace(row.id).name}</span>
                  </Link>
                  {fuel && (
                    <Link href={fuel}>Fuel plan<span className="sr-only"> for this {studyRace(row.id).name}</span></Link>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
        <Announce text={`From a ${clockTime(shown.seconds)} ${from.name}: ${rows.map((row) => `${row.label} ${clockTime(row.seconds)}`).join(", ")}`} />
        <p className={s.key}>
          <span><i /> 8 in 10 runners</span>
          <span><b /> Half of runners</span>
          <span><em /> Prediction</span>
        </p>
        <Link className="btn btn-volt" href={`/tools/zone-2-calculator?race=${shown.race}&sec=${shown.seconds}`}>
          Your zone 2 pace from this race
        </Link>
      </div>
    </div>
  );
}
