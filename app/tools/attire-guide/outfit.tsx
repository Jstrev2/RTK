"use client";

import { trackEvent } from "@/lib/analytics";
import { useRef, useState } from "react";
import s from "./outfit.module.css";

const weather = ["Dry", "Rain", "Snow"] as const;
const effort = ["Easy", "Steady", "Hard"] as const;
const comfort = ["I run cold", "Typical", "I run hot"] as const;

function Choice<T extends string>({ title, options, value, select }: {
  title: string; options: readonly T[]; value: T; select: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <div className="label">{title}</div>
      <div className="chips">
        {options.map(option => <button type="button" className="chip" key={option}
          aria-pressed={value === option} onClick={() => select(option)}>{option}</button>)}
      </div>
    </div>
  );
}

const icons = [
  "M4 13a8 8 0 0 1 16 0v2H4z M3 15h18v3H3z M12 5V3",
  "M9 3Q12 7 15 3L22 7 19 12 16 10V21H8V10L5 12 2 7Z",
  "M6 3H18L21 20H14L12 10 10 20H3Z M6 6H18",
  // A glove: thumb, four fingers, cuff.
  "M8 18L5 12.6A1.3 1.3 0 0 1 7.3 11.4L8 12.5V6.5A1.25 1.25 0 0 1 10.5 6.5V5A1.25 1.25 0 0 1 13 5V5.5A1.25 1.25 0 0 1 15.5 5.5V7A1.25 1.25 0 0 1 18 7V14L17.5 18Z M10.5 6.5V10 M13 5.5V10 M15.5 7V10 M7.5 18H18V21H7.5Z",
  "M3 9V17Q3 19 6 19H20Q23 19 21 15L13 12 11 7 8 10Z M4 16H21"
];

export default function Outfit() {
  const used = useRef(false);
  const onAdjust = () => {
    if (!used.current) trackEvent("outfit_adjusted");
    used.current = true;
  };
  const [metric, setMetric] = useState(false);
  const [temp, setTemp] = useState(50);
  const [wind, setWind] = useState(6);
  const [sky, setSky] = useState<typeof weather[number]>("Dry");
  const [run, setRun] = useState<typeof effort[number]>("Easy");
  const [feel, setFeel] = useState<typeof comfort[number]>("Typical");
  const [dark, setDark] = useState(false);
  const degrees = metric ? Math.round((temp - 32) / 1.8) : Math.round(temp);
  const speed = metric ? Math.round(wind * 1.609344) : Math.round(wind);

  // A layer preference scale in Fahrenheit, never presented as a weather reading.
  const warmth = temp + (comfort.indexOf(feel) - 1) * 7 + effort.indexOf(run) * 4
    - (wind >= 15 && temp < 60 ? 5 : 0) - (sky !== "Dry" && temp < 60 ? 4 : 0);
  const shirt = warmth < 25 ? "Thermal base and a warm midlayer" : warmth < 40 ? "Thermal long sleeve" :
    warmth < 53 ? "Light long sleeve" : warmth < 68 ? "Short sleeve tee" : "Light singlet";
  const jacket = sky !== "Dry" && temp < 60 ? "Packable rain shell" :
    (wind >= 12 && temp < 58) || warmth < 30 ? "Wind shell" : "";
  const layers = [
    ["Head", warmth < 32 ? "Warm beanie" : warmth < 45 ? "Ear band" : sky === "Rain" ? "Brimmed cap" : "Light cap or visor"],
    ["Top", shirt + (jacket ? " + " + jacket.toLowerCase() : "")],
    ["Legs", warmth < 28 ? "Lined tights" : warmth < 44 ? "Full tights" : warmth < 50 ? "Cropped tights or shorts" : "Running shorts"],
    ["Hands", warmth < 25 ? "Insulated mittens" : warmth < 40 ? "Running gloves" : warmth < 49 ? "Thin liners" : "Skip the gloves"],
    ["Feet", warmth < 35 ? "Warm running socks" : "Light wicking socks"]
  ];

  return (
    <div className={s.grid}>
      <div className={`panel ${s.controls}`} onChangeCapture={onAdjust} onClickCapture={e => { if ((e.target as Element).closest("button")) onAdjust(); }}>
        <div className={s.row}>
          <h2>Conditions</h2>
          <div className="chips" role="group" aria-label="Temperature units">
            {["°F", "°C"].map((label, i) => <button type="button" key={label} className="chip"
              aria-pressed={metric === Boolean(i)} onClick={() => setMetric(Boolean(i))}>{label}</button>)}
          </div>
        </div>
        <label>
          <span className={s.row}>Temperature <b className="clock">{degrees}°{metric ? "C" : "F"}</b></span>
          <input type="range" min={metric ? -30 : -22} max={metric ? 45 : 113} value={degrees} aria-label="Temperature"
            aria-valuetext={`${degrees} degrees ${metric ? "Celsius" : "Fahrenheit"}`}
            onChange={e => setTemp(metric ? Number(e.target.value) * 1.8 + 32 : Number(e.target.value))} />
        </label>
        <label>
          <span className={s.row}>Wind <b className="clock">{speed} {metric ? "km/h" : "mph"}</b></span>
          <input type="range" min="0" max={metric ? 64 : 40} value={speed} aria-label="Wind speed"
            aria-valuetext={`${speed} ${metric ? "km/h" : "mph"}`}
            onChange={e => setWind(Number(e.target.value) / (metric ? 1.609344 : 1))} />
        </label>
        <Choice title="Weather" options={weather} value={sky} select={setSky} />
        <Choice title="Effort" options={effort} value={run} select={setRun} />
        <Choice title="How you feel" options={comfort} value={feel} select={setFeel} />
        <label><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Running in low light</label>
      </div>
      <div className={`panel panel-dark ${s.kit}`} aria-live="polite" aria-atomic="true">
        <span className="eyebrow">{run} run · {sky} · {degrees}°{metric ? "C" : "F"}</span>
        <h2>Your outfit</h2>
        <dl>
          {layers.map(([part, item], i) => (
            <div key={part}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d={icons[i]} /></svg>
              <dt>{part}</dt><dd>{item}</dd>
            </div>
          ))}
        </dl>
        {dark && <p>Add a headlamp and reflective vest.</p>}
        {sky !== "Dry" && <p>Pack a dry pair of socks for the finish.</p>}
        {(temp < 10 || temp >= 90 || wind >= 30) && <p>Check local alerts before heading out. Consider an indoor run in extreme conditions.</p>}
      </div>
    </div>
  );
}
