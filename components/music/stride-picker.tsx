"use client";

import { useState } from "react";
import { CADENCE_MAX, CADENCE_MIN, cadenceForPace, cadenceRange, parsePace, stepsFromTaps } from "@/lib/music/shared";
import { useMyStride, type MyStride, type StrideSource } from "@/lib/music/my-stride";
import { trackEvent } from "@/lib/analytics";
import styles from "./stride-picker.module.css";

const SOURCE_WORDS: Record<StrideSource, string> = {
  watch: "from your watch",
  tap: "from tapping along",
  pace: "estimated from your pace"
};

type Way = "watch" | "tap" | "pace";

/**
 * "Your steps a minute": the one number that decides which songs land on
 * your stride. Three ways to get it, best first: your watch, tapping along
 * to your feet, or a starting estimate from your pace (with its range,
 * because runners at one pace differ by 15 steps or more).
 */
export default function StridePicker({ pace, unit = "mi", heading = "Your steps a minute" }: { pace?: string; unit?: "mi" | "km"; heading?: string }) {
  const [stride, setStride] = useMyStride();
  const [editing, setEditing] = useState(false);
  const [way, setWay] = useState<Way>("watch");
  const [typed, setTyped] = useState("");
  const [paceText, setPaceText] = useState(pace ?? "");
  const [paceUnit, setPaceUnit] = useState<"mi" | "km">(unit);
  const [taps, setTaps] = useState<number[]>([]);

  const save = (value: MyStride) => {
    setStride(value);
    setEditing(false);
    setTaps([]);
    trackEvent("music_stride_set", { source: value.source, steps: value.steps });
  };

  const typedNumber = Number(typed);
  // Some apps count one foot (80-100 "strides" a minute): that's half the steps.
  const oneFoot = typedNumber >= 65 && typedNumber <= 105;
  const typedSteps = oneFoot ? typedNumber * 2 : typedNumber;
  const typedOk = typedSteps >= CADENCE_MIN - 10 && typedSteps <= CADENCE_MAX + 10;

  const tapSteps = stepsFromTaps(taps);
  const tap = () => {
    const now = performance.now();
    // A pause of three seconds starts a fresh count.
    setTaps((prev) => (prev.length && now - prev[prev.length - 1] > 3000 ? [now] : [...prev, now].slice(-24)));
  };

  const paceSeconds = parsePace(paceText);
  const range = paceSeconds ? cadenceRange(cadenceForPace(paceSeconds, paceUnit)) : null;

  if (stride && !editing) {
    return (
      <div className={styles.card} aria-live="polite">
        <span className={styles.number}>{stride.steps}</span>
        <span className={styles.text}>
          <b>{heading}</b>, {SOURCE_WORDS[stride.source]}. Songs at <b>{stride.steps}</b> or <b>{Math.round(stride.steps / 2)}</b> BPM land on it.
        </span>
        <span className={styles.actions}>
          <button type="button" className="text-button" onClick={() => setEditing(true)}>
            Change
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className={styles.picker}>
      <div className={styles.head}>
        <b>{heading}</b>
        <span>Everyone&apos;s stride is different, so songs are matched to yours.</span>
      </div>
      <div className={styles.ways} role="tablist" aria-label="How to find your steps a minute">
        {(
          [
            ["watch", "From my watch"],
            ["tap", "Tap it out"],
            ["pace", "From my pace"]
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={way === id} className="chip" aria-pressed={way === id} onClick={() => setWay(id)}>
            {label}
          </button>
        ))}
      </div>

      {way === "watch" ? (
        <div className={styles.body}>
          <div className={styles.row}>
            <input
              className="input"
              inputMode="numeric"
              value={typed}
              onChange={(e) => setTyped(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              placeholder="e.g. 168"
              aria-label="Your average cadence, steps a minute"
            />
            <button type="button" className="btn btn-sm btn-flare" disabled={!typedOk} onClick={() => save({ steps: typedSteps, source: "watch" })}>
              Use {typedOk ? typedSteps : ""}
            </button>
          </div>
          <p className={styles.hint}>
            {oneFoot
              ? `${typedNumber} looks like one foot's count, so that's ${typedSteps} steps a minute.`
              : "Garmin, Apple Watch, Coros, Polar and Strava all show it as cadence. Use the average from a normal easy run."}
          </p>
        </div>
      ) : null}

      {way === "tap" ? (
        <div className={styles.body}>
          <button
            type="button"
            className={styles.tapper}
            // Count the moment a finger lands (a click fires on release, later and less evenly); keyboard taps come as clicks.
            onPointerDown={(e) => {
              e.preventDefault();
              tap();
            }}
            onClick={(e) => {
              if (e.detail === 0) tap();
            }}
          >
            {taps.length ? (tapSteps ? <><b>{tapSteps}</b> steps a minute</> : `${taps.length} taps...`) : "Tap here each time a foot lands"}
          </button>
          <div className={styles.row}>
            <button type="button" className="btn btn-sm btn-flare" disabled={!tapSteps} onClick={() => tapSteps && save({ steps: tapSteps, source: "tap" })}>
              Use {tapSteps ?? ""}
            </button>
            {taps.length ? (
              <button type="button" className="text-button" onClick={() => setTaps([])}>
                Start over
              </button>
            ) : null}
          </div>
          <p className={styles.hint}>On a treadmill, or jogging on the spot at your easy effort: tap for about ten seconds. Or count one foot for 30 seconds and multiply by four.</p>
        </div>
      ) : null}

      {way === "pace" ? (
        <div className={styles.body}>
          <div className={styles.row}>
            <input
              className="input"
              inputMode="numeric"
              value={paceText}
              onChange={(e) => setPaceText(e.target.value)}
              placeholder="10:00"
              aria-label="Your usual pace, minutes:seconds"
            />
            <div className={styles.segment} role="group" aria-label="Unit">
              <button type="button" aria-pressed={paceUnit === "mi"} onClick={() => setPaceUnit("mi")}>
                a mile
              </button>
              <button type="button" aria-pressed={paceUnit === "km"} onClick={() => setPaceUnit("km")}>
                per km
              </button>
            </div>
            <button type="button" className="btn btn-sm btn-flare" disabled={!range} onClick={() => range && save({ steps: range.typical, source: "pace" })}>
              Use {range?.typical ?? ""}
            </button>
          </div>
          <p className={styles.hint}>
            {range
              ? `At that pace most runners take somewhere between ${range.low} and ${range.high} steps a minute; ${range.typical} is the middle. Taller runners tend to sit lower, shorter runners higher. Your watch or a tap count will be closer.`
              : "Type it like 9:30. A pace gives a starting point, not your number: runners at the same pace can be 15 steps apart."}
          </p>
        </div>
      ) : null}

      {stride ? (
        <p className={styles.hint}>
          <button type="button" className="text-button" onClick={() => setEditing(false)}>
            Keep {stride.steps}
          </button>
          {" · "}
          <button type="button" className="text-button" onClick={() => { setStride(null); setEditing(false); }}>
            Forget it
          </button>
        </p>
      ) : null}
    </div>
  );
}
