"use client";

import { trackEvent } from "@/lib/analytics";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { findRaceDef, planFuel, type FuelProduct } from "@/lib/fueling";
import { daysToRace } from "@/lib/race-calendar";
import { equivalentTime } from "@/lib/race-predict";
import { possibleTime, races as distances, raceSplits, clockTime as formatTime, KM_PER_MILE, readPace, type PaceInputUnit, type SplitUnit } from "@/lib/pace-band";
import RacePlan from "./race-plan";
import s from "./race-plan.module.css";

const formatPace = (rawSeconds: number): string => {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return "--";
  const secondsPerMile = Math.round(rawSeconds);
  const m = Math.floor(secondsPerMile / 60);
  const s = secondsPerMile % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
};

type Mode = "time_to_pace" | "pace_to_time";

const INPUT_UNITS: PaceInputUnit[] = ["mi", "km", "mph", "kmh"];
const isSpeed = (unit: PaceInputUnit) => unit === "mph" || unit === "kmh";

export default function Calculator({ gels }: { gels: FuelProduct[] }) {
  const edited = useRef(false);
  const recorded = useRef(false);
  /** Set by any choice on the page, so the address follows it. */
  const changed = useRef(false);
  /** The race our own finish time was worked out from. Null once the runner types one. */
  const anchor = useRef<{ miles: number; sec: number } | null>(null);
  const [announced, setAnnounced] = useState("");
  const [mode, setMode] = useState<Mode>("time_to_pace");
  const [distanceId, setDistanceId] = useState("half-marathon");
  const [customDistance, setCustomDistance] = useState("");
  const [distanceUnit, setDistanceUnit] = useState<SplitUnit>("mi");
  const [inputUnit, setInputUnit] = useState<PaceInputUnit>("mi");
  const [speed, setSpeed] = useState("8");
  const bySpeed = isSpeed(inputUnit);
  const [finishTime, setFinishTime] = useState("1:55:00");
  const [paceInput, setPaceInput] = useState("8:45");
  const [unit, setUnit] = useState<SplitUnit>("mi");
  const [gelKey, setGelKey] = useState(gels[0]?.key ?? "");
  const [date, setDate] = useState("");
  const gel = gels.find(p => p.key === gelKey);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const race = distances.find(d => d.id === params.get("race"));
    const custom = Number(params.get("mi"));
    const sec = Number(params.get("sec")) || Number(params.get("t")) * 60;
    // What was typed, right or wrong. Plan links carry seconds instead.
    const typed = params.get("v")?.slice(0, 24);
    const by = INPUT_UNITS.find(u => u === params.get("by"));
    const start = { miles: distances.find(d => d.id === "half-marathon")!.miles, sec: 6900 };
    if (!race) {
      anchor.current = start;
      return;
    }
    const length = race.miles || (custom >= 0.01 && custom <= 200 ? custom : 0);
    if (race.id === "custom") {
      const metric = params.get("distanceUnit") === "km";
      setDistanceUnit(metric ? "km" : "mi");
      if (custom >= 0.01 && custom <= 200) setCustomDistance(String(metric ? Number((custom * KM_PER_MILE).toFixed(6)) : custom));
    }
    setDistanceId(race.id);
    if (typed === undefined) {
      if (possibleTime(length, sec)) setFinishTime(formatTime(sec));
      else {
        // No time, or one nobody could run: the same effort as the half we open on.
        anchor.current = start;
        if (length) setFinishTime(formatTime(equivalentTime(start.miles, start.sec, length)));
      }
    } else if (!by) setFinishTime(typed);
    else {
      setMode("pace_to_time");
      setInputUnit(by);
      if (isSpeed(by)) setSpeed(typed);
      else setPaceInput(typed);
      if (by === "km" || by === "kmh") setUnit("km");
    }
    if (params.get("unit")) setUnit(params.get("unit") === "km" ? "km" : "mi");
    const product = gels.find(p => p.key === params.get("p"));
    if (product) setGelKey(product.key);
    const day = params.get("date");
    if (day && daysToRace(day, new Date()) !== null) setDate(day);
  }, [gels]);

  const miles = useMemo(() => {
    if (distanceId === "custom") return Number(customDistance) / (distanceUnit === "km" ? KM_PER_MILE : 1);
    return distances.find((d) => d.id === distanceId)?.miles ?? 0;
  }, [distanceId, customDistance, distanceUnit]);

  const byTime = mode === "time_to_pace";
  const typed = byTime ? finishTime : bySpeed ? speed : paceInput;
  const { result, ask, hint } = useMemo(
    () => readPace(miles, typed, byTime ? "finish" : inputUnit),
    [miles, typed, byTime, inputUnit]
  );

  const typeTime = (text: string) => {
    anchor.current = null;
    setFinishTime(text);
  };

  /* A half marathon time makes no sense for a 5K. Keep a typed time when it
     suits the new distance; otherwise show the same effort. */
  const fitTime = (next: number) => {
    if (!byTime || !(next >= 0.01 && next <= 200)) return;
    if (!anchor.current) {
      const kept = readPace(next, finishTime, "finish").result;
      const suits = kept && kept.pacePerMile >= 300 && kept.pacePerMile <= 900;
      if (!result || (suits && kept.totalSec === result.totalSec)) return;
      anchor.current = { miles, sec: result.totalSec };
    }
    setFinishTime(formatTime(equivalentTime(anchor.current.miles, anchor.current.sec, next)));
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    edited.current = changed.current = true;
    setMode(next);
    if (!result) return;
    // Carry the answer across, unless what's already in the box says the same.
    const pace = formatPace(result.pacePerMile);
    const same = (text: string, unit: "finish" | PaceInputUnit) => {
      const other = readPace(miles, text, unit).result;
      return other && formatPace(other.pacePerMile) === pace;
    };
    if (next === "time_to_pace") {
      if (!same(finishTime, "finish")) typeTime(formatTime(result.totalSec));
    } else if (!same(bySpeed ? speed : paceInput, inputUnit)) {
      setInputUnit(unit);
      setPaceInput(formatPace(unit === "km" ? result.pacePerKm : result.pacePerMile));
    }
  };

  useEffect(() => {
    if (!result || !edited.current || recorded.current) return;
    const timer = window.setTimeout(() => {
      trackEvent("pace_calculated");
      recorded.current = true;
    }, 650);
    return () => window.clearTimeout(timer);
  }, [result]);

  const splits = useMemo(() => result ? raceSplits(result.miles, result.totalSec, unit) : [], [result, unit]);
  const plan = result && gel ? planFuel({ minutes: result.totalSec / 60, miles, product: gel }) : null;
  const race = distances.find(d => d.id === distanceId)!;
  const raceName = distanceId === "custom" ? `${Number(customDistance)} ${distanceUnit}` : race.label;
  const goodDistance = miles >= 0.01 && miles <= 200;
  const problem = goodDistance ? hint : "Enter a distance from 0.01 to 200 miles (about 0.017 to 321.86 km).";
  const news = result
    ? `${raceName} ${formatTime(result.totalSec)}, ${unit === "km" ? `${formatPace(result.pacePerKm)} per km` : `${formatPace(result.pacePerMile)} a mile`}`
    : ask.length ? `Did you mean ${ask.join(" or ")}?` : problem;

  const params = new URLSearchParams({ race: distanceId });
  if (distanceId === "custom") {
    params.set("mi", String(miles));
    if (distanceUnit === "km") params.set("distanceUnit", "km");
  }
  if (result) params.set("sec", String(result.totalSec));
  if (gel) params.set("p", gel.key);
  // A half-typed year is a real date too, so only a day we can count to goes in the link.
  const raceDay = date && daysToRace(date, new Date()) !== null ? date : "";
  if (raceDay) params.set("date", raceDay);
  const share = `/tools/pace-calculator?${params}&unit=${unit}#plan`;
  // The address holds what was typed, so Back and reload bring it back.
  const typedParams = new URLSearchParams(params);
  typedParams.delete("sec");
  if (!goodDistance) typedParams.delete("mi");
  if (!byTime) typedParams.set("by", inputUnit);
  typedParams.set("v", typed.slice(0, 24));
  typedParams.set("unit", unit);
  const address = typedParams.toString();
  useEffect(() => {
    if (!changed.current) return;
    const timer = window.setTimeout(() => {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}?${address}`);
      setAnnounced(news);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [address, news]);
  if (!findRaceDef(distanceId)) {
    params.set("race", "custom");
    params.set("mi", String(miles));
  }
  params.delete("date");
  if (result) params.set("t", String(Math.round(result.totalSec / 60)));
  const fuelHref = `/tools/fueling?${params}&unit=${unit}`;

  const predictions = useMemo(() => {
    if (!result) return [];
    const { totalSec, miles: from } = result;
    return distances
      .filter((d) => d.id !== "custom" && d.miles !== miles)
      .map((d) => ({
        label: d.label,
        time: formatTime(equivalentTime(from, totalSec, d.miles)),
      }));
  }, [result, miles]);

  return (
    <div className="tool-page tool-page-pace">
      <section className="tool-hero container">
        <span className="eyebrow">Race day</span>
        <h1>Running pace calculator</h1>
        <p>
          Enter a finish time, pace per mile or km, or treadmill speed. Get splits, predict race times and print a pace band with fuel stops.
        </p>
      </section>

      <section className={`container ${s.top}`} id="calculator" onChangeCapture={() => { edited.current = changed.current = true; }}>
        <div className={s.columns}>
          <div className="card">
            <div className="stack">
              <strong>Calculator</strong>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`btn ${mode === "time_to_pace" ? "btn-primary" : "btn-secondary"}`}
                  aria-pressed={mode === "time_to_pace"}
                  onClick={() => switchMode("time_to_pace")}
                >
                  Time → Pace
                </button>
                <button
                  type="button"
                  className={`btn ${mode === "pace_to_time" ? "btn-primary" : "btn-secondary"}`}
                  aria-pressed={mode === "pace_to_time"}
                  onClick={() => switchMode("pace_to_time")}
                >
                  Pace → Time
                </button>
              </div>
              <div className="form-grid">
                <div>
                  <label className="label" htmlFor="race">Distance</label>
                  <select
                    id="race" className="select"
                    value={distanceId}
                    onChange={(e) => {
                      setDistanceId(e.target.value);
                      fitTime(distances.find((d) => d.id === e.target.value)?.miles ?? 0);
                    }}
                  >
                    {distances.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                {distanceId === "custom" && (
                  <div>
                    <label className="label" htmlFor="miles">Custom distance</label>
                    <div className={s.pairedInputs}>
                      <input className="input" type="number" id="miles" step="any"
                        min={distanceUnit === "km" ? 0.01609344 : 0.01}
                        max={distanceUnit === "km" ? 321.8688 : 200}
                        value={customDistance}
                        onChange={(e) => {
                          setCustomDistance(e.target.value);
                          if (anchor.current) fitTime(Number(e.target.value) / (distanceUnit === "km" ? KM_PER_MILE : 1));
                        }}
                        placeholder={distanceUnit === "km" ? "21.1" : "13.1"} />
                      <select className="select" aria-label="Distance unit" value={distanceUnit}
                        onChange={(e) => {
                          const next = e.target.value as SplitUnit;
                          setDistanceUnit(next);
                          setUnit(next);
                          if (anchor.current) fitTime(Number(customDistance) / (next === "km" ? KM_PER_MILE : 1));
                        }}>
                        <option value="mi">mi</option>
                        <option value="km">km</option>
                      </select>
                    </div>
                  </div>
                )}
                {mode === "time_to_pace" ? (
                  <div>
                    <label className="label" htmlFor="time">Finish time (h:mm:ss or mm:ss)</label>
                    <input
                      className="input"
                      id="time" value={finishTime} aria-invalid={!result}
                      onChange={(e) => typeTime(e.target.value)}
                      placeholder="1:55:00"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="label" htmlFor="pace">{bySpeed ? "Treadmill speed" : "Pace (mm:ss)"}</label>
                    <div className={s.pairedInputs}>
                      <input className="input" id="pace" value={typed} aria-invalid={!result}
                        inputMode={bySpeed ? "decimal" : "text"}
                        onChange={(e) => bySpeed ? setSpeed(e.target.value) : setPaceInput(e.target.value)}
                        placeholder={bySpeed ? "8" : "8:45"} />
                      <select className="select" aria-label="Pace or speed unit" value={inputUnit}
                        onChange={(e) => {
                          const next = e.target.value as PaceInputUnit;
                          setInputUnit(next);
                          setUnit(next === "km" || next === "kmh" ? "km" : "mi");
                        }}>
                        <option value="mi">min/mi</option>
                        <option value="km">min/km</option>
                        <option value="mph">mph</option>
                        <option value="kmh">km/h</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="stack">
            {result ? (
              <div className="card card-accent">
                <div className="stack">
                  <strong>Results</strong>
                  <div className="stat-grid">
                    <div className="stat">
                      <strong>{formatTime(result.totalSec)}</strong>
                      <span>Finish time</span>
                    </div>
                    <div className="stat">
                      <strong>{formatPace(result.pacePerMile)}</strong>
                      <span>Per mile</span>
                    </div>
                    <div className="stat">
                      <strong>{formatPace(result.pacePerKm)}</strong>
                      <span>Per km</span>
                    </div>
                    <div className="stat">
                      <strong>{result.mph.toFixed(1)}</strong>
                      <span>MPH</span>
                    </div>
                    <div className="stat">
                      <strong>{(result.mph * KM_PER_MILE).toFixed(1)}</strong>
                      <span>km/h</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="card card-outline">
                {ask.length ? (
                  <div className="chips">
                    <strong className={s.ask}>Did you mean</strong>
                    {ask.map((text) => (
                      <button key={text} type="button" className="chip"
                        onClick={() => {
                          edited.current = changed.current = true;
                          if (byTime) typeTime(text);
                          else setPaceInput(text);
                        }}>
                        {text}{byTime ? "" : inputUnit === "km" ? " per km" : " a mile"}?
                      </button>
                    ))}
                  </div>
                ) : problem}
              </div>
            )}

            {result && <a className="btn btn-flare" href="#plan">Pace band &amp; race-day plan ↓</a>}
            <p className="sr-only" role="status">{announced}</p>
          </div>
        </div>
      </section>

      {result && (
        <RacePlan {...{ unit, gels, gelKey, plan, splits, share, fuelHref, raceName }}
          setUnit={(next) => { changed.current = true; setUnit(next); }}
          setGelKey={(next) => { changed.current = true; setGelKey(next); }}
          date={date}
          raceDay={raceDay}
          setDate={(next) => { changed.current = true; setDate(next); }}
          finish={formatTime(result.totalSec)}
          pace={formatPace(result.pacePerMile)}
          pacePerKm={formatPace(result.pacePerKm)}
          seconds={result.totalSec}
        />
      )}
      <section className={`container ${s.columns}`}>
        {splits.length > 0 && (
          <div className="card">
            <h2>Every split</h2>
            <div className={s.scroller} tabIndex={0}>
              <table className="results-table">
                <thead><tr><th>{unit === "mi" ? "Mile" : "Km"}</th><th>Split</th><th>Elapsed</th></tr></thead>
                <tbody>
                  {splits.map((row, i) => (
                    <tr key={i}>
                      <td>{row.finish ? `Finish (${row.marker})` : row.marker}</td>
                      <td>{formatTime(row.split)}</td>
                      <td>{formatTime(row.elapsed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {predictions.length > 0 && (
          <div className="card">
            <div className="stack">
              <strong>Race predictions</strong>
              <p className="brand-sub">
                What the middle runner ran next, in a study of 2,303.{" "}
                <Link className="text-link" href="/tools/race-time-predictor">See your likely range</Link>.
              </p>
              <div className="stat-grid">
                {predictions.map((p) => (
                  <div key={p.label} className="stat">
                    <strong>{p.time}</strong>
                    <span>{p.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="section container prose-block">
        <h2>Pace charts</h2>
        <p>
          Every finish time with its pace and splits:{" "}
          <Link href="/pace-chart/5k">5K</Link>, <Link href="/pace-chart/10k">10K</Link>,{" "}
          <Link href="/pace-chart/half-marathon">half marathon</Link> and{" "}
          <Link href="/pace-chart/marathon">marathon</Link>. Or{" "}
          <Link href="/pace-chart">every pace from 5:00 to 15:00 a mile</Link> at all four. On a treadmill, the{" "}
          <Link href="/pace-chart/treadmill">treadmill pace calculator</Link> turns mph and incline into pace and effort.
        </p>
        <h2>Common race pace targets</h2>
        <p>
          Compare average times by age for the <Link href="/pace-chart/average-5k-time">5K</Link>,{" "}
          <Link href="/pace-chart/average-half-marathon-time">half marathon</Link> and{" "}
          <Link href="/pace-chart/average-marathon-time">marathon</Link>, or calculate your <Link href="/pace-chart/boston-qualifying-times">Boston qualifying pace</Link>.
        </p>
        <ul>
          <li><Link href="/pace-chart/5k/25-minutes">Sub-25 5K</Link>: 8:03 per mile</li>
          <li><Link href="/pace-chart/10k/1-hour">Sub-60 10K</Link>: 9:39 per mile</li>
          <li><Link href="/pace-chart/half-marathon/2-hours">Sub-2:00 half marathon</Link>: 9:09 per mile</li>
          <li><Link href="/pace-chart/marathon/4-hours">Sub-4:00 marathon</Link>: 9:09 per mile</li>
          <li><Link href="/pace-chart/marathon/3-hours">3:00 marathon</Link>: 6:52 per mile</li>
        </ul>
        <p>Each one opens a page with every mile and kilometer split for that goal.</p>
        <h2>How the calculator works</h2>
        <p>
          Pick a distance and enter either a finish time or a pace. You get
          pace per mile and per kilometer, speed in mph, mile-by-mile splits,
          and predicted finish times for other distances at the same effort.
          To use it as a split calculator, enter your goal time and read the
          time you should see at each mile marker.
        </p>
        <h2>Why race predictions are estimates</h2>
        <p>
          The predictions show where the middle runner landed in a study of
          2,303 runners who had raced more than one distance. Half of them
          were slower. The marathon number assumes about 30 miles a week of
          training. The{" "}
          <Link href="/tools/race-time-predictor">race time predictor</Link> takes
          your own weekly miles and shows the likely range.
        </p>
      </section>
    </div>
  );
}
