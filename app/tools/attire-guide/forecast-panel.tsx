"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { degrees, outfitFor, outfitList, type Effort, type Feel } from "@/lib/outfit";
import { ForecastError, findZip, getForecast, nextRuns, roundPlace, type Forecast, type Place, type Run } from "./forecast";
import s from "./outfit.module.css";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 4);
const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
const OUTSIDE = "This forecast covers the US and its territories. Set the temperature yourself below.";
const DOWN = "The forecast isn't answering right now. Set the temperature yourself below.";

type Props = {
  place: Place | null;
  hour: number;
  metric: boolean;
  effort: Effort;
  feel: Feel;
  /** The run the tool is showing, if it came from here. */
  chosen: string | null;
  onPlace: (place: Place | null) => void;
  onHour: (hour: number) => void;
  /** `asked` is false when a forecast loads by itself on a return visit. */
  onRun: (run: Run, asked: boolean) => void;
};

/** "Running tomorrow?" The next five runs at one hour, each with its outfit. */
export default function ForecastPanel({ place, hour, metric, effort, feel, chosen, onPlace, onHour, onRun }: Props) {
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [zip, setZip] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [tries, setTries] = useState(0);
  /** Counts asks for a place, so a late answer from the phone can't replace a ZIP code typed since. */
  const asked = useRef(0);

  // Runs again only when the place changes. The browser keeps the answer for an hour, as the service asks.
  useEffect(() => {
    setForecast(null);
    setBusy(Boolean(place));
    if (!place) return;
    const controller = new AbortController();
    let gone = false;
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    setOpen(true);
    setMessage("");
    getForecast(place, controller.signal)
      .then((next) => !gone && setForecast(next))
      .catch((error) => {
        if (gone) return;
        const outside = error instanceof ForecastError && error.reason === "outside";
        setMessage(outside ? OUTSIDE : DOWN);
        // A place with no forecast isn't worth asking about again tomorrow.
        if (outside) onPlace(null);
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (!gone) setBusy(false);
      });
    return () => {
      gone = true;
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, tries]);

  useEffect(() => {
    const next = forecast ? nextRuns(forecast, hour, Date.now()) : [];
    setRuns(next);
    if (next[0]) onRun(next[0], false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecast, hour]);

  const locate = () => {
    if (!navigator.geolocation) return setMessage("This browser can't share a location. Enter a ZIP code instead.");
    trackEvent("outfit_forecast");
    const ask = ++asked.current;
    // Not busy: the ZIP box still works while the browser waits for an answer to its question.
    setMessage("Waiting for your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (ask === asked.current) onPlace(roundPlace(coords.latitude, coords.longitude));
      },
      () => {
        if (ask === asked.current) setMessage("We couldn't get your location. Enter a ZIP code instead.");
      },
      { maximumAge: 3_600_000, timeout: 10_000 }
    );
  };

  const locateZip = async () => {
    if (!/^\d{5}$/.test(zip)) return setMessage("Enter a five-digit US ZIP code.");
    trackEvent("outfit_forecast");
    asked.current += 1;
    setBusy(true);
    setMessage("");
    try {
      const file = await fetch("/zip-places.txt");
      if (!file.ok) throw new Error();
      const found = findZip(await file.text(), zip);
      if (found) return onPlace(found);
      setMessage("We don't have that ZIP code. Try one nearby.");
    } catch {
      setMessage(DOWN);
    }
    setBusy(false);
  };

  const where = forecast?.place || place?.name || "";

  return (
    <details className={`panel ${s.forecast}`} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span>{runs.length ? `Your next runs${where ? ` near ${where}` : ""}` : "Running tomorrow? Use the forecast"}</span>
      </summary>
      <div className={s.ask}>
        <label>
          <span className="label">Start time</span>
          <select className="select" value={hour} onChange={(event) => onHour(Number(event.target.value))}>
            {HOURS.map((h) => <option key={h} value={h}>{clock(h)}</option>)}
          </select>
        </label>
        {place ? null : (
          <>
            <button type="button" className="btn btn-flare" onClick={locate} disabled={busy}>Use my location</button>
            <form onSubmit={(event) => { event.preventDefault(); void locateZip(); }}>
              <label>
                <span className="label">Or US ZIP code</span>
                <input className="input" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={zip}
                  onChange={(event) => setZip(event.target.value.replace(/\D/g, ""))} />
              </label>
              <button type="submit" className="btn" disabled={busy}>Go</button>
            </form>
          </>
        )}
      </div>
      <p className={s.status} role="status">{busy ? "Getting the forecast…" : message}</p>
      {place && !busy && message ? <button type="button" className="btn btn-sm" onClick={() => setTries((n) => n + 1)}>Try again</button> : null}
      {runs.length ? (
        <ul className={s.runs}>
          {runs.map((run) => {
            const c = run.weather;
            const odds = c.sky === "Dry" && run.rainChance >= 20 ? ` · ${run.rainChance}% chance of rain or snow` : "";
            return (
              <li key={run.id}>
                <button type="button" aria-pressed={chosen === run.id} onClick={() => onRun(run, true)}>
                  <span className={s.when}><b>{run.day}</b> {clock(run.hour)}</span>
                  <b className="clock">{degrees(c.temp, metric)}</b>
                  <span className={s.wear}>{outfitList(outfitFor({ ...c, effort, feel }))}</span>
                  <small>
                    {run.words} · wind {metric ? `${Math.round(c.wind * 1.609344)} km/h` : `${c.wind} mph`}{odds}
                    {run.thunder ? " · if you hear thunder, get indoors and wait 30 minutes" : ""}
                  </small>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {forecast && !runs.length ? <p className={s.status}>No forecast for that hour. Try another start time.</p> : null}
      <p className={s.privacy}>
        {place ? (
          <>
            Forecast: <a href="https://www.weather.gov/" target="_blank" rel="noopener noreferrer">National Weather Service</a>. Your spot is saved on this device only.{" "}
            <button type="button" onClick={() => { onPlace(null); setMessage(""); }}>Forget it</button>
          </>
        ) : (
          "Your browser sends your spot, rounded to about a mile, straight to the National Weather Service (weather.gov). It never reaches us. We save it on this device so the forecast is here tomorrow."
        )}
      </p>
    </details>
  );
}
