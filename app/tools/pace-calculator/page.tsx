"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const distances = [
  { id: "1mi", label: "1 Mile", miles: 1 },
  { id: "5k", label: "5K", miles: 3.10686 },
  { id: "10k", label: "10K", miles: 6.21371 },
  { id: "half", label: "Half Marathon", miles: 13.1094 },
  { id: "marathon", label: "Marathon", miles: 26.2188 },
  { id: "50k", label: "50K", miles: 31.0686 },
  { id: "custom", label: "Custom", miles: 0 },
];

// Round to whole seconds first so a time never reads "24:60".
const formatTime = (rawSeconds: number): string => {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return "--";
  const totalSeconds = Math.round(rawSeconds);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
};

const formatPace = (rawSeconds: number): string => {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return "--";
  const secondsPerMile = Math.round(rawSeconds);
  const m = Math.floor(secondsPerMile / 60);
  const s = secondsPerMile % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
};

const parseTimeInput = (value: string): number => {
  const parts = value.split(":").map(Number);
  if (parts.some((p) => Number.isNaN(p))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0] * 60;
  return 0;
};

type Mode = "time_to_pace" | "pace_to_time";

// The Fuel Finder's names for the same races (lib/fueling RACE_DEFS). Any
// other distance goes over as a custom one.
const FUEL_RACE: Record<string, string> = { "5k": "5k", "10k": "10k", half: "half-marathon", marathon: "marathon", "50k": "50k" };

export default function PaceCalculatorPage() {
  const [mode, setMode] = useState<Mode>("time_to_pace");
  const [distanceId, setDistanceId] = useState("half");
  const [customMiles, setCustomMiles] = useState("");
  const [finishTime, setFinishTime] = useState("1:55:00");
  const [paceInput, setPaceInput] = useState("8:45");

  const miles = useMemo(() => {
    if (distanceId === "custom") return Number(customMiles) || 0;
    return distances.find((d) => d.id === distanceId)?.miles ?? 0;
  }, [distanceId, customMiles]);

  const result = useMemo(() => {
    if (miles <= 0) return null;

    if (mode === "time_to_pace") {
      let totalSec = parseTimeInput(finishTime);
      if (totalSec <= 0) return null;
      // "2:00" for a half marathon means two hours, not two minutes (393 mph).
      // A two-part time that needs a pace nobody runs (under 2:30 a mile) is
      // read as hours:minutes when that gives a pace a person could run or walk.
      if (finishTime.split(":").length === 2 && totalSec / miles < 150 && (totalSec * 60) / miles <= 1800) totalSec *= 60;
      const pacePerMile = totalSec / miles;
      const pacePerKm = pacePerMile / 1.60934;
      const mph = 3600 / pacePerMile;
      return { totalSec, pacePerMile, pacePerKm, mph, miles };
    }

    const paceSec = parseTimeInput(paceInput);
    if (paceSec <= 0) return null;
    const totalSec = paceSec * miles;
    const pacePerMile = paceSec;
    const pacePerKm = pacePerMile / 1.60934;
    const mph = 3600 / pacePerMile;
    return { totalSec, pacePerMile, pacePerKm, mph, miles };
  }, [mode, miles, finishTime, paceInput]);

  const splits = useMemo(() => {
    if (!result) return [];
    const { pacePerMile, miles: dist } = result;
    const list: { mile: number; split: string; elapsed: string }[] = [];
    const fullMiles = Math.floor(dist);
    for (let i = 1; i <= fullMiles; i++) {
      list.push({ mile: i, split: formatPace(pacePerMile), elapsed: formatTime(pacePerMile * i) });
    }
    if (dist > fullMiles) {
      // The last row is a part mile: its split is the time for that part, not a full mile's pace.
      list.push({
        mile: Math.round(dist * 100) / 100,
        split: formatPace(pacePerMile * (dist - fullMiles)),
        elapsed: formatTime(pacePerMile * dist),
      });
    }
    return list;
  }, [result]);

  // The Fuel Finder opens on the race and finish time worked out here, not on
  // its own default (a four-hour marathon).
  const fuelHref = useMemo(() => {
    if (!result) return "/tools/fueling";
    const params = new URLSearchParams();
    const race = FUEL_RACE[distanceId];
    if (race) params.set("race", race);
    else {
      params.set("race", "custom");
      params.set("mi", String(Math.round(result.miles * 10) / 10));
    }
    params.set("t", String(Math.round(result.totalSec / 60)));
    return `/tools/fueling?${params.toString()}`;
  }, [result, distanceId]);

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
        <span className="eyebrow">Quick utility</span>
        <h1>Running pace calculator</h1>
        <p>
          Turn pace into time, and time into a plan. Enter a finish time or a
          pace to get your splits, predict race times and convert between units.
        </p>
      </section>

      <section className="section container">
        <div className="grid grid-2">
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
                  <span className="label">Distance</span>
                  <select
                    className="select"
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
                    <span className="label">Distance (miles)</span>
                    <input
                      className="input"
                      type="number"
                      step="0.01"
                      value={customMiles}
                      onChange={(e) => setCustomMiles(e.target.value)}
                      placeholder="13.1"
                    />
                  </div>
                )}
                {mode === "time_to_pace" ? (
                  <div>
                    <span className="label">Finish time (h:mm:ss or mm:ss)</span>
                    <input
                      className="input"
                      value={finishTime}
                      onChange={(e) => setFinishTime(e.target.value)}
                      placeholder="1:55:00"
                    />
                  </div>
                ) : (
                  <div>
                    <span className="label">Pace per mile (mm:ss)</span>
                    <input
                      className="input"
                      value={paceInput}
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
                Enter a distance and time to see your pace.
              </div>
            )}

            {predictions.length > 0 && (
              <div className="card">
                <div className="stack">
                  <strong>Race predictions</strong>
                  <p className="brand-sub">
                    Equal efforts at other distances: about 4% slower per mile each time the distance doubles.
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

            {splits.length > 0 && splits.length <= 50 && (
              <div className="card">
                <div className="stack">
                  <strong>Mile splits</strong>
                  <div style={{ maxHeight: "400px", overflowY: "auto" }}>
                    <table className="results-table">
                      <thead>
                        <tr>
                          <th>Mile</th>
                          <th>Split</th>
                          <th>Elapsed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {splits.map((s, i) => (
                          <tr key={s.mile}>
                            <td>{s.mile}</td>
                            <td>{s.split}</td>
                            <td>{s.elapsed}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            <Link className="btn btn-ghost" href={fuelHref}>
              Use this pace in the Fuel Planner
            </Link>
          </div>
        </div>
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
