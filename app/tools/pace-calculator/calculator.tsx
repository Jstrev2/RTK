"use client";

import { trackEvent } from "@/lib/analytics";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { findRaceDef, planFuel, type FuelProduct } from "@/lib/fueling";
import { races as distances, raceSplits, clockTime as formatTime, KM_PER_MILE, type SplitUnit } from "@/lib/pace-band";
import RacePlan from "./race-plan";
import s from "./race-plan.module.css";

const formatPace = (rawSeconds: number): string => {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return "--";
  const secondsPerMile = Math.round(rawSeconds);
  const m = Math.floor(secondsPerMile / 60);
  const s = secondsPerMile % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
};

const parseTimeInput = (value: string): number => {
  if (!/^\d{1,4}(:[0-5]?\d){0,2}$/.test(value.trim())) return 0;
  const parts = value.split(":").map(Number);
  if (parts.some((p) => Number.isNaN(p))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0] * 60;
  return 0;
};

type Mode = "time_to_pace" | "pace_to_time";

export default function Calculator({ gels }: { gels: FuelProduct[] }) {
  const edited = useRef(false);
  const recorded = useRef(false);
  const [mode, setMode] = useState<Mode>("time_to_pace");
  const [distanceId, setDistanceId] = useState("half-marathon");
  const [customMiles, setCustomMiles] = useState("");
  const [finishTime, setFinishTime] = useState("1:55:00");
  const [paceInput, setPaceInput] = useState("8:45");
  const [unit, setUnit] = useState<SplitUnit>("mi");
  const [gelKey, setGelKey] = useState(gels[0]?.key ?? "");
  const gel = gels.find(p => p.key === gelKey);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const race = distances.find(d => d.id === params.get("race"));
    const custom = Number(params.get("mi"));
    const sec = Number(params.get("sec")) || Number(params.get("t")) * 60;
    if (!race || !(sec >= 1 && sec <= 72 * 3600)) return;
    if (race.id === "custom") {
      if (!(custom >= 0.01 && custom <= 200)) return;
      setCustomMiles(String(custom));
    }
    setDistanceId(race.id);
    setFinishTime(formatTime(sec));
    if (params.get("unit") === "km") setUnit("km");
    const product = gels.find(p => p.key === params.get("p"));
    if (product) setGelKey(product.key);
  }, [gels]);

  const miles = useMemo(() => {
    if (distanceId === "custom") return Number(customMiles) || 0;
    return distances.find((d) => d.id === distanceId)?.miles ?? 0;
  }, [distanceId, customMiles]);

  const result = useMemo(() => {
    if (miles < 0.01 || miles > 200) return null;

    if (mode === "time_to_pace") {
      let totalSec = parseTimeInput(finishTime);
      if (totalSec <= 0 || totalSec > 72 * 3600) return null;
      // "2:00" for a half marathon means two hours, not two minutes (393 mph).
      // A two-part time that needs a pace nobody runs (under 2:30 a mile) is
      // read as hours:minutes when that gives a pace a person could run or walk.
      if (finishTime.split(":").length === 2 && totalSec / miles < 150 && (totalSec * 60) / miles <= 1800) totalSec *= 60;
      if (totalSec > 72 * 3600) return null;
      const pacePerMile = totalSec / miles;
      const pacePerKm = pacePerMile / KM_PER_MILE;
      const mph = 3600 / pacePerMile;
      return { totalSec, pacePerMile, pacePerKm, mph, miles };
    }

    const paceSec = parseTimeInput(paceInput);
    if (paceSec <= 0 || paceInput.split(":").length > 2) return null;
    const totalSec = Math.round(paceSec * miles);
    if (totalSec < 1 || totalSec > 72 * 3600) return null;
    const pacePerMile = paceSec;
    const pacePerKm = pacePerMile / KM_PER_MILE;
    const mph = 3600 / pacePerMile;
    return { totalSec, pacePerMile, pacePerKm, mph, miles };
  }, [mode, miles, finishTime, paceInput]);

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
  const raceName = distanceId === "custom" ? `${miles} mi` : race.label;

  const params = new URLSearchParams({ race: distanceId });
  if (distanceId === "custom") params.set("mi", String(miles));
  if (result) params.set("sec", String(result.totalSec));
  if (gel) params.set("p", gel.key);
  const share = `/tools/pace-calculator?${params}&unit=${unit}#plan`;
  if (!findRaceDef(distanceId)) {
    params.set("race", "custom");
    params.set("mi", String(Number(miles.toFixed(6))));
  }
  if (result) params.set("t", String(Math.round(result.totalSec / 60)));
  const fuelHref = `/tools/fueling?${params}&unit=${unit}`;

  // Riegel's formula: time grows with distance to the power 1.06, so each
  // doubling of distance adds about 4% to the pace.
  const predictions = useMemo(() => {
    if (!result) return [];
    const { totalSec, miles: from } = result;
    return distances
      .filter((d) => d.id !== "custom" && d.miles !== miles)
      .map((d) => ({
        label: d.label,
        time: formatTime(totalSec * Math.pow(d.miles / from, 1.06)),
      }));
  }, [result, miles]);

  return (
    <div className="tool-page tool-page-pace">
      <section className="tool-hero container">
        <span className="eyebrow">Race day</span>
        <h1>Running pace calculator</h1>
        <p>
          Enter a finish time or pace to get your splits, predict race times and print a pace band with your fuel stops.
        </p>
      </section>

      <section className={`container ${s.top}`} id="calculator" onChangeCapture={() => { edited.current = true; }}>
        <div className={s.columns}>
          <div className="card">
            <div className="stack">
              <strong>Calculator</strong>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`btn ${mode === "time_to_pace" ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => setMode("time_to_pace")}
                >
                  Time → Pace
                </button>
                <button
                  type="button"
                  className={`btn ${mode === "pace_to_time" ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => setMode("pace_to_time")}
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
                    onChange={(e) => setDistanceId(e.target.value)}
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
                    <label className="label" htmlFor="miles">Distance (miles)</label>
                    <input
                      className="input"
                      type="number"
                      id="miles" min="0.01" max="200" step="0.01"
                      value={customMiles}
                      onChange={(e) => setCustomMiles(e.target.value)}
                      placeholder="13.1"
                    />
                  </div>
                )}
                {mode === "time_to_pace" ? (
                  <div>
                    <label className="label" htmlFor="time">Finish time (h:mm:ss or mm:ss)</label>
                    <input
                      className="input"
                      id="time" value={finishTime}
                      onChange={(e) => setFinishTime(e.target.value)}
                      placeholder="1:55:00"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="label" htmlFor="pace">Pace per mile (mm:ss)</label>
                    <input
                      className="input"
                      id="pace" value={paceInput}
                      onChange={(e) => setPaceInput(e.target.value)}
                      placeholder="8:45"
                    />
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
                  </div>
                </div>
              </div>
            ) : (
              <div className="card card-outline">
                Enter a distance from 0.01 to 200 miles and a valid time up to 72 hours.
              </div>
            )}

            {result && <a className="btn btn-flare" href="#plan">Pace band &amp; race-day plan ↓</a>}
          </div>
        </div>
      </section>

      {result && (
        <RacePlan {...{ unit, setUnit, gels, gelKey, setGelKey, plan, splits, share, fuelHref, raceName }}
          finish={formatTime(result.totalSec)}
          pace={formatPace(result.pacePerMile)}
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
                At equal effort, expect about 4% slower per mile each time the distance doubles.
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
          <Link href="/pace-chart/treadmill">treadmill pace chart</Link> turns mph into pace.
        </p>
        <h2>Common race pace targets</h2>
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
          The predictions use Peter Riegel&apos;s formula, which adds about 4%
          to your pace each time the distance doubles. It fits best between
          the mile and the half marathon. A marathon prediction from a 5K
          time is a best case: it assumes the long runs and weekly mileage
          are already there. Our <Link href="/rundown">runner guides</Link> cover
          how to close that gap.
        </p>
      </section>
    </div>
  );
}
