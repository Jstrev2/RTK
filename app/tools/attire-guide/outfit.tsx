"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  DEFAULTS, EFFORTS, FEELS, HUMID_FROM, KM_PER_MILE, LIMITS, SKIES,
  choicesQuery, degrees, notesFor, outfitFor, outfitList, readChoices, skyFor, toC, toF,
  type Conditions, type Feel, type Part
} from "@/lib/outfit";
import type { Place, Run } from "./forecast";
import ForecastPanel from "./forecast-panel";
import s from "./outfit.module.css";

function Choice<T extends string>({ title, options, value, select, off }: {
  title: string; options: readonly T[]; value: T; select: (v: T) => void; off?: (v: T) => boolean;
}) {
  return (
    <div role="group" aria-label={title}>
      <div className="label">{title}</div>
      <div className="chips">
        {options.map(option => <button type="button" className="chip" key={option} disabled={off?.(option)}
          aria-pressed={value === option} onClick={() => select(option)}>{option}</button>)}
      </div>
    </div>
  );
}

const icons: Record<Part, string> = {
  Head: "M4 13a8 8 0 0 1 16 0v2H4z M3 15h18v3H3z M12 5V3",
  "Neck and face": "M7 3H17V9L20 20Q12 23 4 20L7 9Z M7 9Q12 12 17 9 M6 14Q12 17 18 14",
  Top: "M9 3Q12 7 15 3L22 7 19 12 16 10V21H8V10L5 12 2 7Z",
  Legs: "M6 3H18L21 20H14L12 10 10 20H3Z M6 6H18",
  // A glove: thumb, four fingers, cuff.
  Hands: "M8 18L5 12.6A1.3 1.3 0 0 1 7.3 11.4L8 12.5V6.5A1.25 1.25 0 0 1 10.5 6.5V5A1.25 1.25 0 0 1 13 5V5.5A1.25 1.25 0 0 1 15.5 5.5V7A1.25 1.25 0 0 1 18 7V14L17.5 18Z M10.5 6.5V10 M13 5.5V10 M15.5 7V10 M7.5 18H18V21H7.5Z",
  Feet: "M3 9V17Q3 19 6 19H20Q23 19 21 15L13 12 11 7 8 10Z M4 16H21"
};

/* What stays on this device: how warm you run, your unit, your start time and a rounded spot for the forecast. */
const KEY = "rtk-wear";
type Saved = { feel?: Feel; metric?: boolean; hour?: number; place?: Place | null };

function readSaved(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved;
    const { lat, lon, name } = raw.place ?? {};
    return {
      ...(FEELS.includes(raw.feel as Feel) ? { feel: raw.feel } : {}),
      ...(typeof raw.metric === "boolean" ? { metric: raw.metric } : {}),
      ...(Number.isInteger(raw.hour) && raw.hour! >= 4 && raw.hour! <= 21 ? { hour: raw.hour } : {}),
      ...(Number.isFinite(lat) && Number.isFinite(lon) ? { place: { lat: lat!, lon: lon!, ...(typeof name === "string" ? { name } : {}) } } : {})
    };
  } catch {
    return {};
  }
}

const save = (patch: Saved) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSaved(), ...patch }));
  } catch {
    // Private browsing: the tool works, it just starts fresh next time.
  }
};

export default function Outfit() {
  const [c, setC] = useState<Conditions>(DEFAULTS);
  const [metric, setMetric] = useState(false);
  const [hour, setHour] = useState(6);
  const [place, setPlace] = useState<Place | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const touched = useRef(false);
  // Weather from a link or a slider beats a forecast that loads by itself.
  const ownWeather = useRef(false);

  // After mount, so the page the server sent and the first render match.
  useEffect(() => {
    const saved = readSaved();
    const { metric: unit, ...linked } = readChoices(new URLSearchParams(window.location.search));
    ownWeather.current = linked.temp !== undefined;
    setMetric(unit ?? saved.metric ?? false);
    setC({ ...DEFAULTS, ...(saved.feel ? { feel: saved.feel } : {}), ...linked });
    if (saved.hour) setHour(saved.hour);
    if (saved.place) setPlace(saved.place);
  }, []);

  // Dragging a slider changes the address once it settles: browsers limit how often it may change.
  useEffect(() => {
    if (!touched.current) return;
    const timer = window.setTimeout(() => {
      const query = choicesQuery(c, metric, !run);
      window.history.replaceState(window.history.state, "", window.location.pathname + (query ? "?" + query : ""));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [c, metric, run]);

  const used = () => {
    if (!touched.current) trackEvent("outfit_adjusted");
    touched.current = true;
  };
  const weather = (patch: Partial<Conditions>) => {
    used();
    ownWeather.current = true;
    setRun(null);
    setC(old => ({ ...old, ...patch }));
  };
  const runner = (patch: Partial<Conditions>) => {
    used();
    if (patch.feel) save({ feel: patch.feel });
    setC(old => ({ ...old, ...patch }));
  };
  const showRun = (next: Run, asked: boolean) => {
    if (ownWeather.current && !asked) return;
    if (asked) used();
    ownWeather.current = false;
    setRun(next);
    setC(old => ({ ...old, ...next.weather }));
  };

  const outfit = outfitFor(c);
  const notes = notesFor(c, metric);
  const at = degrees(c.temp, metric);
  const speed = metric ? Math.round(c.wind * KM_PER_MILE) : Math.round(c.wind);
  const unit = metric ? "km/h" : "mph";
  // The heat index chart ends at 125°F, as in the note below it.
  const feels = outfit.feelsLike > 125 ? `over ${degrees(125, metric)}` : degrees(outfit.feelsLike, metric);
  const stop = notes.find(note => note.tone === "stop");

  return (
    <>
      <ForecastPanel place={place} hour={hour} metric={metric} effort={c.effort} feel={c.feel} chosen={run?.id ?? null} onRun={showRun}
        onPlace={next => { ownWeather.current = false; setPlace(next); if (!next) setRun(null); save({ place: next }); }}
        onHour={next => { if (place) ownWeather.current = false; setHour(next); save({ hour: next }); }} />
      <div className={s.grid} id="tool">
        <div className={`panel ${s.controls}`}>
          <div className={s.row}>
            <h2>Conditions</h2>
            <div className="chips" role="group" aria-label="Temperature units">
              {["°F", "°C"].map((label, i) => <button type="button" key={label} className="chip"
                aria-pressed={metric === Boolean(i)} onClick={() => { used(); save({ metric: Boolean(i) }); setMetric(Boolean(i)); }}>{label}</button>)}
            </div>
          </div>
          <label>
            <span className={s.row}>Temperature <b className="clock">{at}</b></span>
            <input type="range" min={metric ? toC(LIMITS.temp[0]) : LIMITS.temp[0]} max={metric ? toC(LIMITS.temp[1]) : LIMITS.temp[1]}
              value={metric ? toC(c.temp) : Math.round(c.temp)} aria-label="Temperature"
              aria-valuetext={`${parseInt(at)} degrees ${metric ? "Celsius" : "Fahrenheit"}`}
              onChange={e => weather({ temp: metric ? toF(Number(e.target.value)) : Number(e.target.value) })} />
          </label>
          <label>
            <span className={s.row}>Wind <b className="clock">{speed} {unit}</b></span>
            <input type="range" min="0" max={metric ? 64 : 40} value={speed} aria-label="Wind speed" aria-valuetext={`${speed} ${unit}`}
              onChange={e => weather({ wind: Number(e.target.value) / (metric ? KM_PER_MILE : 1) })} />
          </label>
          {c.temp >= HUMID_FROM && <label>
            <span className={s.row}>Humidity <b className="clock">{Math.round(c.humidity)}%</b></span>
            <input type="range" min={LIMITS.humidity[0]} max={LIMITS.humidity[1]} value={Math.round(c.humidity)} aria-label="Humidity"
              aria-valuetext={`${Math.round(c.humidity)} percent`} onChange={e => weather({ humidity: Number(e.target.value) })} />
          </label>}
          <Choice title="Weather" options={SKIES} value={outfit.sky} select={sky => weather({ sky })} off={sky => skyFor(c.temp, sky) !== sky} />
          <Choice title="Effort" options={EFFORTS} value={c.effort} select={effort => runner({ effort })} />
          <Choice title="How you usually feel" options={FEELS} value={c.feel} select={feel => runner({ feel })} />
          <label><input type="checkbox" checked={c.dark} onChange={e => weather({ dark: e.target.checked })} /> Running in low light</label>
        </div>
        {/* Phones only: rides the bottom of the screen until the full outfit scrolls in. */}
        <a className={s.strip} href="#outfit" aria-hidden="true" tabIndex={-1}>
          <b className="clock">{at}</b>
          <span>{stop ? stop.text.split(". ")[0] + ". Run inside." : outfitList(outfit)}</span>
        </a>
        <div className={`panel panel-dark ${s.kit}`} id="outfit" aria-live="polite" aria-atomic="true">
          <span className="eyebrow">{run ? `${run.day} · ` : ""}{c.effort} run · {outfit.sky} · {at}{feels !== at ? ` · feels like ${feels}` : ""}</span>
          <h2>Your outfit</h2>
          {stop && <p className={s.stop}>{stop.text}</p>}
          <dl>
            {outfit.parts.map(({ part, item }) => (
              <div key={part}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d={icons[part]} /></svg>
                <dt>{part}</dt><dd>{item.label}</dd>
              </div>
            ))}
          </dl>
          {notes.filter(note => note !== stop).map(note => <p key={note.text}>{note.text}</p>)}
        </div>
      </div>
    </>
  );
}
