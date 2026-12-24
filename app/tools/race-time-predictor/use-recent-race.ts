"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { clockTime } from "@/lib/pace-band";
import { DEFAULT_WEEKLY_MILES, isStudyRace, PACE_LIMITS, paceIn, predictRace, readRaceTime, studyRace, type RaceId } from "@/lib/race-predict";

const STORE = "rtk-recent-race-v1";

function readMiles(text: string) {
  const miles = Number(text);
  return text.trim() !== "" && miles >= 0 && miles <= 150 ? miles : null;
}

const goodTime = (race: RaceId, seconds: number) => paceIn(race, seconds, PACE_LIMITS.fast, PACE_LIMITS.slow);

/**
 * The race a runner typed, for the race predictor and the zone 2 calculator.
 * A shared link wins, then the race saved on this device, then the default.
 * The address follows every change, so a reload keeps it.
 */
export function useRecentRace(first: { race: RaceId; seconds: number }, event: string, { milesInLink = false } = {}) {
  const [race, setRace] = useState<RaceId>(first.race);
  const [time, setTime] = useState(clockTime(first.seconds));
  const [miles, setMiles] = useState(String(DEFAULT_WEEKLY_MILES));
  // Half-typed times would make the results jump, so the last good race stays up.
  const [shown, setShown] = useState(first);
  const [edits, setEdits] = useState(0);
  const recorded = useRef(false);
  const weekly = readMiles(miles) ?? DEFAULT_WEEKLY_MILES;

  const load = (nextRace: RaceId, nextTime: string) => {
    setRace(nextRace);
    setTime(nextTime);
    const { seconds } = readRaceTime(nextRace, nextTime);
    if (seconds) setShown({ race: nextRace, seconds });
  };
  const edited = () => setEdits((n) => n + 1);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let saved: { race?: string; sec?: number; miles?: number } = {};
    try {
      saved = JSON.parse(window.localStorage.getItem(STORE) ?? "{}") ?? {};
    } catch {
      // No storage, or not ours: keep the default.
    }
    const week = readMiles(params.get("mpw") ?? String(saved.miles ?? ""));
    if (week !== null) setMiles(String(week));
    const savedRace = saved.race ?? null;
    const known = isStudyRace(savedRace) && goodTime(savedRace, Number(saved.sec)) ? { race: savedRace, seconds: Number(saved.sec) } : first;
    const linked = params.get("race");
    const seconds = Number(params.get("sec"));
    if (!isStudyRace(linked)) load(known.race, clockTime(known.seconds));
    else if (goodTime(linked, seconds)) load(linked, clockTime(seconds));
    // A link that names a race without a time we can use still opens that race.
    else load(linked, sameEffort(known, linked, week ?? DEFAULT_WEEKLY_MILES));
  }, []);

  useEffect(() => {
    if (!edits) return;
    try {
      window.localStorage.setItem(STORE, JSON.stringify({ race: shown.race, sec: shown.seconds, miles: weekly }));
    } catch {
      // Private mode or full storage: the page still works.
    }
    const timer = window.setTimeout(() => {
      const link = new URLSearchParams({ race: shown.race, sec: String(shown.seconds) });
      if (milesInLink && shown.race !== "marathon") link.set("mpw", String(weekly));
      window.history.replaceState(window.history.state, "", `${window.location.pathname}?${link}`);
      if (recorded.current) return;
      trackEvent(event);
      recorded.current = true;
    }, 650);
    return () => window.clearTimeout(timer);
  }, [edits, event, shown, weekly, milesInLink]);

  const { name, miles: distance } = studyRace(race);
  const reading = readRaceTime(race, time);
  return {
    race,
    time,
    miles,
    weekly,
    milesMissing: readMiles(miles) === null,
    shown,
    changeRace: (next: RaceId) => {
      edited();
      const { seconds } = readRaceTime(next, time);
      // 2:00:00 is a half marathon, not a marathon. When the time makes no
      // sense at the new distance, start from the predicted one.
      const keep = seconds && paceIn(next, seconds, 280, 900);
      load(next, keep ? time : sameEffort(shown, next, weekly));
    },
    changeTime: (next: string) => {
      edited();
      load(race, next);
    },
    changeMiles: (next: string) => {
      edited();
      setMiles(next);
    },
    /** Times the runner may have meant, when what they typed reads two ways. */
    ask: reading.ask,
    error: reading.seconds || reading.ask.length
      ? null
      : `Check the time. A ${name} needs to be between ${clockTime(distance * PACE_LIMITS.fast)} and ${clockTime(distance * PACE_LIMITS.slow)}.`
  };
}

/** The same runner's time at another distance, to the nearest 10 seconds. */
const sameEffort = (from: { race: RaceId; seconds: number }, to: RaceId, weekly: number) =>
  clockTime(from.race === to ? from.seconds : Math.round(predictRace(from.race, from.seconds, to, weekly).seconds / 10) * 10);

export type RecentRace = ReturnType<typeof useRecentRace>;
