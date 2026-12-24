"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Announce from "@/components/announce";
import RaceInputs from "@/app/tools/race-time-predictor/race-inputs";
import s from "@/app/tools/race-time-predictor/race-tools.module.css";
import { useRecentRace } from "@/app/tools/race-time-predictor/use-recent-race";
import { clockTime, KM_PER_MILE } from "@/lib/pace-band";
import { studyRace } from "@/lib/race-predict";
import { heartRange, maxHeartRate, mph, zone2Pace, type Scale, type Zone2Pace } from "@/lib/zone2";
import { paceRange } from "./pace-range";

/** Age and max heart rate. This device only: never in a link, an event or a log. */
const STORE = "rtk-heart-v1";

export type PaceSongs = { seconds: number; label: string; href: string };

const AGES = [13, 95] as const;
const MAXES = [120, 220] as const;

const inRange = (text: string, low: number, high: number) => {
  const value = Number(text);
  return text.trim() !== "" && value >= low && value <= high ? value : null;
};

/** Heart rate and pace for one definition of zone 2. */
function Zone({ scale, top, missing, pace }: { scale: Scale; top: number | null; missing: string; pace: Zone2Pace | null }) {
  return (
    <dl className={s.pair}>
      <div>
        <dt>Heart rate</dt>
        <dd className={top ? "clock" : undefined}>{top ? heartRange(top, scale).join(" to ") : missing}</dd>
        {top && <dd>beats a minute</dd>}
      </div>
      <div>
        <dt>Pace</dt>
        <dd className={pace ? "clock" : undefined}>{paceRange(pace)}</dd>
        {pace && <dd>a mile, or {paceRange(pace, KM_PER_MILE)} per km</dd>}
      </div>
    </dl>
  );
}

export default function ZoneCalculator({ songs }: { songs: PaceSongs[] }) {
  const recent = useRecentRace({ race: "5k", seconds: 1500 }, "zone2_calculated");
  const [age, setAge] = useState("40");
  const [max, setMax] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORE) ?? "{}") ?? {};
      if (inRange(String(saved.age ?? ""), ...AGES)) setAge(String(saved.age));
      if (inRange(String(saved.max ?? ""), ...MAXES)) setMax(String(saved.max));
    } catch {
      // No storage, or not ours: keep the default.
    }
  }, []);

  const keep = (next: { age: string; max: string }) => {
    setAge(next.age);
    setMax(next.max);
    try {
      window.localStorage.setItem(STORE, JSON.stringify(next));
    } catch {
      // Private mode or full storage: the page still works.
    }
  };

  const years = inRange(age, ...AGES);
  const known = inRange(max, ...MAXES);
  const maxWrong = max.trim() !== "" && !known;
  // A max you know makes the age optional.
  const ageWrong = !years && !known && !maxWrong;
  const top = known ?? (years && !maxWrong ? maxHeartRate(years) : null);
  const missing = maxWrong ? "Check your max" : "Needs your age";
  const { shown } = recent;
  const race = studyRace(shown.race);
  const watch = zone2Pace(race.miles, shown.seconds, "watch");
  const norway = zone2Pace(race.miles, shown.seconds, "norway");
  const start = norway?.start ?? 900;
  const song = songs.reduce((best, item) => (Math.abs(item.seconds - start) < Math.abs(best.seconds - start) ? item : best));

  return (
    <div className={s.tool}>
      <div className={`panel ${s.inputs}`}>
        <RaceInputs recent={recent} />
        <div>
          <label className="label" htmlFor="age">Age</label>
          <input id="age" className="input" type="number" inputMode="numeric" min={AGES[0]} max={AGES[1]} value={age}
            aria-invalid={ageWrong || undefined} aria-describedby="age-help"
            onChange={(e) => keep({ age: e.target.value, max })} />
          <p id="age-help" className={s.error} aria-live="polite">
            {ageWrong && `Enter an age from ${AGES[0]} to ${AGES[1]}, or your max heart rate below.`}
          </p>
        </div>
        <div>
          <label className="label" htmlFor="max">Max heart rate, if you know it</label>
          <input id="max" className="input" type="number" inputMode="numeric" min={MAXES[0]} max={MAXES[1]} value={max}
            aria-invalid={maxWrong || undefined} aria-describedby="max-help"
            onChange={(e) => keep({ age, max: e.target.value })} />
          <p id="max-help" className={maxWrong ? s.error : s.help} aria-live="polite">
            {maxWrong
              ? `Enter a max between ${MAXES[0]} and ${MAXES[1]}, or leave it empty.`
              : "The highest you've seen at the end of a hard race. Age and heart rate stay on this device."}
          </p>
        </div>
      </div>

      <div className={`panel-dark ${s.results}`} data-stale={recent.error || recent.ask.length ? "" : undefined}>
        <h2>Your zone 2</h2>
        <p>
          From a <strong className="clock">{clockTime(shown.seconds)}</strong> {race.name}
          {top && (
            <>
              {" "}and a max heart rate of <strong className="clock">{Math.round(top)}</strong>
              {known ? "" : `, estimated from age ${years} and often off by 10 beats or more`}
            </>
          )}
          .{shown.race === "marathon" && " A 5K, 10K or half works better here: marathon times tend to undersell a runner."}
        </p>
        <div className={s.answer}>
          <h3>On a Garmin or Polar watch</h3>
          <p>60 to 70% of max heart rate.</p>
          <Zone scale="watch" {...{ top, missing }} pace={watch} />
        </div>
        <div className={s.answer}>
          <h3>On the Norwegian scale used in research</h3>
          <p>72 to 82% of max heart rate.</p>
          <Zone scale="norway" {...{ top, missing }} pace={norway} />
          {norway && (
            <p>
              Start near <strong className="clock">{clockTime(norway.start)}</strong> a mile. On a treadmill,{" "}
              {mph(norway.slow)} to {mph(norway.fast)} mph.
            </p>
          )}
        </div>
        <div className={s.answer}>
          <h3>Which one to use</h3>
          <p>
            If a watch or a plan set your zone, use its numbers. If nothing did, run where you can talk in full sentences
            {norway ? <> and stay slower than <strong className="clock">{clockTime(norway.fast)}</strong> a mile.</> : ", and walk when you can't."}{" "}
            Both ranges are easy running.
          </p>
        </div>
        <Announce text={[
          `Watch zone 2: ${top ? `${heartRange(top, "watch").join(" to ")} beats a minute, ` : ""}${paceRange(watch)} a mile`,
          `Norwegian scale: ${top ? `${heartRange(top, "norway").join(" to ")} beats a minute, ` : ""}${paceRange(norway)} a mile`
        ].join(". ")} />
        <div className={s.buttons}>
          <Link className="btn btn-volt" href={song.href}>Songs for {song.label}</Link>
          <Link className="btn" href={`/tools/race-time-predictor?race=${shown.race}&sec=${shown.seconds}`}>Predict my next race</Link>
        </div>
      </div>
    </div>
  );
}
