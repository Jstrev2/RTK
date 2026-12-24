"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { clockTime, KM_PER_MILE, readPace } from "@/lib/pace-band";
import {
  KG_PER_LB, LIMITS, ROUGH_ABOVE, TREADMILL_START, TWELVE_THREE_THIRTY, WALK_LIMIT,
  otherWeight, readNumber, readTreadmillLink, treadmill, treadmillLink, usualGait, within, type Gait
} from "@/lib/run-math";
import s from "./treadmill.module.css";

/** Weight stays in this browser. It never goes in the address or an event. */
const WEIGHT_KEY = "rtk-weight-v1";
const START = TREADMILL_START;

type WeightUnit = "lb" | "kg";
export type SongPace = { seconds: number; slug: string; label: string };

const speedText = (mph: number, metric: boolean) => {
  const value = metric ? mph * KM_PER_MILE : mph;
  // Keep a second decimal only when a typed pace needs it: 8:45 is 6.86 mph.
  return Math.abs(value * 10 - Math.round(value * 10)) < 0.02 ? value.toFixed(1) : value.toFixed(2);
};
const paceText = (mph: number, metric: boolean) => clockTime(3600 / mph / (metric ? KM_PER_MILE : 1));

export default function TreadmillCalculator({ songs }: { songs: SongPace[] }) {
  const [metric, setMetric] = useState(false);
  const [mph, setMph] = useState<number>(START.mph);
  const [speed, setSpeed] = useState(speedText(START.mph, false));
  const [pace, setPace] = useState(paceText(START.mph, false));
  const [incline, setIncline] = useState(String(START.incline));
  const [minutes, setMinutes] = useState(String(START.minutes));
  const [weight, setWeight] = useState(String(START.lb));
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("lb");
  const [ownWeight, setOwnWeight] = useState(false);
  /** Null follows the speed: walking up to 4 mph, running above. */
  const [picked, setPicked] = useState<Gait | null>(null);
  const [announced, setAnnounced] = useState("");
  /** The weight as last typed, so switching units and back gives the same number. */
  const typedWeight = useRef<{ value: string; unit: WeightUnit } | null>(null);
  const edited = useRef(false);
  const counted = useRef(false);

  const showSpeed = (next: number, inKm = metric) => {
    setMph(next);
    setSpeed(speedText(next, inKm));
    setPace(paceText(next, inKm));
  };

  useEffect(() => {
    if (window.location.search) {
      const link = readTreadmillLink(window.location.search);
      setMph(link.mph);
      setSpeed(speedText(link.mph, false));
      setPace(paceText(link.mph, false));
      setIncline(String(link.incline));
      setMinutes(String(link.minutes));
      setPicked(link.gait === usualGait(link.mph) ? null : link.gait);
    }
    try {
      const saved = JSON.parse(localStorage.getItem(WEIGHT_KEY) ?? "null");
      const unit: WeightUnit = saved?.unit === "kg" ? "kg" : "lb";
      if (within(Number(saved?.value) / (unit === "kg" ? KG_PER_LB : 1), LIMITS.lb)) {
        setWeight(String(saved.value));
        setWeightUnit(unit);
        setOwnWeight(true);
      }
    } catch { /* No storage: the weight starts at 155 lb. */ }
  }, []);

  const gait = picked ?? usualGait(mph || START.mph);
  const input = {
    mph,
    incline: readNumber(incline || "0"),
    minutes: readNumber(minutes),
    lb: readNumber(weight) / (weightUnit === "kg" ? KG_PER_LB : 1),
    gait
  };
  const result = treadmill(input);
  const wrong = {
    speed: !within(input.mph, LIMITS.mph),
    incline: !within(input.incline, LIMITS.incline),
    minutes: !within(input.minutes, LIMITS.minutes),
    weight: !within(input.lb, LIMITS.lb)
  };
  const link = result ? treadmillLink(input) : "";
  const problem = wrong.speed
    ? metric ? "Enter a speed from 1.6 to 24.1 km/h, or a pace like 5:30." : "Enter a speed from 1 to 15 mph, or a pace like 8:45."
    : wrong.incline ? "Enter an incline from 0 to 15%."
    : wrong.minutes ? "Enter a time from 1 to 300 minutes."
    : `Enter a weight from ${weightUnit === "kg" ? "28 to 204 kg" : "60 to 450 lb"}.`;
  const summary = result
    ? `${speedText(mph, metric)} ${metric ? "km/h" : "mph"}${input.incline ? ` at ${input.incline}%` : ""} for ${input.minutes} minutes: ${paceText(mph, metric)} ${metric ? "per km" : "a mile"}, about ${Math.round(result.calories)} calories`
    : problem;

  // Wait for a pause in typing, so the address and screen readers get one finished answer.
  useEffect(() => {
    if (!edited.current) return;
    const timer = window.setTimeout(() => {
      setAnnounced(summary);
      if (!link) return;
      window.history.replaceState(window.history.state, "", window.location.pathname + link);
      if (counted.current) return;
      counted.current = true;
      trackEvent("treadmill_calculated");
    }, 600);
    return () => window.clearTimeout(timer);
  }, [link, summary]);

  const changeSpeed = (next: number) => {
    setMph(next);
    if (picked === "walk" && next > WALK_LIMIT) setPicked(null);
  };

  const switchWeight = (unit: WeightUnit) => {
    const value = readNumber(weight);
    const back = typedWeight.current;
    typedWeight.current = { value: weight, unit: weightUnit };
    if (back?.unit === unit) saveWeight(back.value, unit);
    else saveWeight(wrong.weight ? weight : String(otherWeight(value, unit)), unit);
  };

  const saveWeight = (value: string, unit: WeightUnit) => {
    setWeight(value);
    setWeightUnit(unit);
    setOwnWeight(true);
    try {
      if (within(readNumber(value) / (unit === "kg" ? KG_PER_LB : 1), LIMITS.lb)) {
        localStorage.setItem(WEIGHT_KEY, JSON.stringify({ value: readNumber(value), unit }));
      }
    } catch { /* No storage: it lasts until the page closes. */ }
  };

  const changeUnits = (inKm: boolean) => {
    setMetric(inKm);
    if (mph) showSpeed(mph, inKm);
  };

  const preset = () => {
    edited.current = true;
    showSpeed(TWELVE_THREE_THIRTY.mph);
    setIncline(String(TWELVE_THREE_THIRTY.incline));
    setMinutes(String(TWELVE_THREE_THIRTY.minutes));
    setPicked(null);
  };
  const isPreset = mph === TWELVE_THREE_THIRTY.mph && input.incline === TWELVE_THREE_THIRTY.incline &&
    input.minutes === TWELVE_THREE_THIRTY.minutes && gait === TWELVE_THREE_THIRTY.gait;

  const song = result && gait === "run"
    ? songs.reduce<SongPace | null>((best, p) => {
        const gap = Math.abs(p.seconds - result.pacePerMile);
        return gap <= 20 && (!best || gap < Math.abs(best.seconds - result.pacePerMile)) ? p : best;
      }, null)
    : null;
  const flat = result && gait === "run" && input.incline > 0
    ? clockTime(result.flatPacePerMile / (metric ? KM_PER_MILE : 1))
    : "";
  const distance = result ? (metric ? result.km : result.miles) : 0;

  return (
    <section className={`container ${s.tool}`} aria-label="Treadmill calculator" onChangeCapture={() => { edited.current = true; }}>
      <div className={s.form}>
        <div className={`chips ${s.top}`}>
          <span role="group" aria-label="Units" className={s.units}>
            <button type="button" className="chip" aria-pressed={!metric} onClick={() => changeUnits(false)}>mph</button>
            <button type="button" className="chip" aria-pressed={metric} onClick={() => changeUnits(true)}>km/h</button>
          </span>
          <button type="button" className="chip" aria-pressed={isPreset} onClick={preset}>12-3-30</button>
        </div>
        <div className={s.inputs}>
          <label>Speed ({metric ? "km/h" : "mph"})
            <input className="input" inputMode="decimal" value={speed} aria-invalid={wrong.speed}
              onChange={(e) => {
                const next = readNumber(e.target.value) / (metric ? KM_PER_MILE : 1);
                setSpeed(e.target.value);
                changeSpeed(next);
                if (within(next, LIMITS.mph)) setPace(paceText(next, metric));
              }} />
          </label>
          <label>Pace {metric ? "per km" : "per mile"}
            <input className="input" value={pace} aria-invalid={wrong.speed}
              onChange={(e) => {
                const next = readPace(1, e.target.value, metric ? "km" : "mi").result?.mph ?? NaN;
                setPace(e.target.value);
                changeSpeed(next);
                if (within(next, LIMITS.mph)) setSpeed(speedText(next, metric));
              }} />
          </label>
          <label>Incline (%)
            <input className="input" type="number" inputMode="decimal" min={0} max={15} step={0.5} value={incline} aria-invalid={wrong.incline}
              onChange={(e) => setIncline(e.target.value)} />
          </label>
          <label>Minutes
            <input className="input" type="number" inputMode="decimal" min={1} max={300} step={1} value={minutes} aria-invalid={wrong.minutes}
              onChange={(e) => setMinutes(e.target.value)} />
          </label>
          <div>
            <label htmlFor="treadmill-weight">Weight</label>
            <span className={s.pair}>
              <input className="input" id="treadmill-weight" inputMode="decimal" value={weight} aria-invalid={wrong.weight}
                onChange={(e) => { typedWeight.current = null; saveWeight(e.target.value, weightUnit); }} />
              <select className="select" aria-label="Weight unit" value={weightUnit}
                onChange={(e) => switchWeight(e.target.value as WeightUnit)}>
                <option value="lb">lb</option>
                <option value="kg">kg</option>
              </select>
            </span>
          </div>
          <label>You are
            <select className="select" value={gait}
              onChange={(e) => setPicked(e.target.value === usualGait(mph || START.mph) ? null : (e.target.value as Gait))}>
              <option value="walk">Walking</option>
              <option value="run">Running</option>
            </select>
          </label>
        </div>
        <p className={s.private}>Your weight stays on this device. It isn’t in the link.</p>
      </div>

      <div className={`panel panel-dark ${s.answer}`}>
        {result ? (
          <>
            <p className={s.pace}>
              <b className="clock">{paceText(mph, metric)}</b> {metric ? "per km" : "a mile"}
              <span>{paceText(mph, !metric)} {metric ? "a mile" : "per km"} · {(metric ? mph : mph * KM_PER_MILE).toFixed(1)} {metric ? "mph" : "km/h"}</span>
            </p>
            {flat && (
              <p>
                {input.incline > ROUGH_ABOVE ? <strong>At least</strong> : "About"} the effort of{" "}
                <strong>{flat} {metric ? "per km" : "a mile"}</strong> on the flat.
                {input.incline > ROUGH_ABOVE && ` Estimates get rough above ${ROUGH_ABOVE}%.`}
              </p>
            )}
            <dl className={s.stats}>
              <div><dt>Distance</dt><dd>{distance.toFixed(2)} {metric ? "km" : "mi"}</dd></div>
              {input.incline > 0 && (
                <div><dt>Climb</dt><dd>{metric
                  ? `${Math.round(result.climbFeet * 0.3048).toLocaleString("en-US")} m`
                  : `${Math.round(result.climbFeet).toLocaleString("en-US")} ft`}</dd></div>
              )}
              <div><dt>Calories</dt><dd>{Math.round(result.calories).toLocaleString("en-US")}</dd></div>
              <div><dt>Active calories</dt><dd>{Math.round(result.active).toLocaleString("en-US")}</dd></div>
            </dl>
            <p className={s.note}>
              {!ownWeight && <>Using {START.lb} lb. <a href="#treadmill-weight">Change it</a>. </>}
              Active leaves out what you’d burn standing still.
              {gait === "run" && mph < 5 && " Running below 5 mph means jogging, not walking."}
              {gait === "walk" && mph > 3.7 && " The walking formula was made for slower speeds, so it can read low here."}
              {gait === "walk" && input.incline > 0 && " Holding the rails lowers the work, so the real number is lower."}
            </p>
            <div className={s.links}>
              <Link prefetch={false} href={`/tools/pace-calculator?race=5k&by=${metric ? "kmh" : "mph"}&v=${speedText(mph, metric)}`}>Race times at this speed →</Link>
              {song && <Link prefetch={false} href={`/music/pace/${song.slug}`}>Songs for {song.label} →</Link>}
            </div>
          </>
        ) : (
          <p>{problem}</p>
        )}
      </div>
      <p className="sr-only" role="status">{announced}</p>
    </section>
  );
}
