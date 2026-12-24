"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { clock, planFuel, RACE_DEFS, type FuelProduct } from "@/lib/fueling";
import { cadenceForPace } from "@/lib/music/shared";

const RACES = RACE_DEFS.filter((race) => race.slug !== "50k");
const STEP: Record<string, number> = { "5k": 1, "10k": 1 };

/** Race and goal time in, the day's numbers out. The full plan opens with the same numbers. */
export default function HomePlanner({ gel }: { gel: FuelProduct }) {
  const [slug, setSlug] = useState("half-marathon");
  const [goals, setGoals] = useState<Record<string, number>>({});
  const used = useRef(false);
  const race = RACES.find((r) => r.slug === slug)!;
  const minutes = goals[slug] ?? race.start;
  const step = STEP[slug] ?? 5;

  const touch = () => {
    if (used.current) return;
    used.current = true;
    trackEvent("home_plan_used");
  };

  const secondsPerMile = Math.round((minutes * 60) / race.miles);
  const pace = `${Math.floor(secondsPerMile / 60)}:${String(secondsPerMile % 60).padStart(2, "0")}`;
  const fuel = planFuel({ minutes, miles: race.miles, product: gel });
  const beat = cadenceForPace(secondsPerMile, "mi");
  const goal = minutes < 60 ? `${minutes}:00` : clock(minutes);
  const plan = `/tools/pace-calculator?${new URLSearchParams({ race: slug, sec: String(minutes * 60), p: gel.key })}#plan`;
  const music = `/tools/music?${new URLSearchParams({ run: "race", minutes: String(Math.max(20, Math.min(120, minutes))), pace, unit: "mi" })}`;

  return (
    <div className="planner">
      <fieldset className="planner-races">
        <legend>What are you running?</legend>
        {RACES.map((r) => (
          <label key={r.slug}>
            <input type="radio" name="planner-race" value={r.slug} checked={r.slug === slug} onChange={() => { setSlug(r.slug); touch(); }} />
            <span>{r.short}</span>
          </label>
        ))}
      </fieldset>

      <label className="planner-goal">
        <span>Goal time</span>
        <output>{goal}</output>
        <input
          type="range"
          min={Math.ceil(race.min / step) * step}
          max={race.max}
          step={step}
          value={minutes}
          aria-valuetext={goal}
          onChange={(event) => { setGoals({ ...goals, [slug]: Number(event.target.value) }); touch(); }}
        />
      </label>

      <dl className="planner-answers" aria-live="polite">
        <div>
          <dt>Hold</dt>
          <dd>{pace}<small> /mi</small></dd>
        </div>
        <div>
          <dt>{fuel.need === "optional" ? "Take, if you like" : "Take"}</dt>
          <dd>{fuel.servings.length || "No"}<small> {fuel.servings.length === 1 ? "gel" : "gels"}</small></dd>
        </div>
        <div>
          <dt>Run to about</dt>
          <dd>{beat}<small> BPM</small></dd>
        </div>
      </dl>

      <div className="planner-go">
        <Link className="btn btn-flare" href={plan}>Get my full race plan</Link>
        <Link className="text-link" href={music}>Build the playlist</Link>
      </div>
    </div>
  );
}
