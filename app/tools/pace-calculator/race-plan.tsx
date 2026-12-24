import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import Link from "next/link";
import SavedPlans from "./saved-plans";
import RaceDate from "./race-date";
import RaceSheet from "./race-sheet";
import { packingCost, partsText, type FuelPlan, type FuelProduct } from "@/lib/fueling";
import { bandRows, clockTime, type RaceSplit, type SplitUnit } from "@/lib/pace-band";
import s from "./race-plan.module.css";

type Props = {
  unit: SplitUnit;
  setUnit: (unit: SplitUnit) => void;
  gels: FuelProduct[];
  gelKey: string;
  setGelKey: (key: string) => void;
  plan: FuelPlan | null;
  splits: RaceSplit[];
  share: string;
  fuelHref: string;
  raceName: string;
  finish: string;
  /** Per mile. */
  pace: string;
  pacePerKm: string;
  seconds: number;
  /** What's in the date box, and the same once it's a day we can count to. */
  date: string;
  raceDay: string;
  setDate: (date: string) => void;
};

const shortDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default function RacePlan({ unit, setUnit, gels, gelKey, setGelKey, plan, splits, share, fuelHref, raceName, finish, pace, pacePerKm, seconds, date, raceDay, setDate }: Props) {
  const [copy, setCopy] = useState<{ url: string; ok: boolean }>();
  const rows = bandRows(splits);
  const minutes = Math.max(20, Math.min(120, Math.ceil(seconds / 60)));
  const music = new URLSearchParams({ run: "race", minutes: String(minutes) });
  const [m, sec] = pace.split(":").map(Number);
  if (m * 60 + sec >= 150 && m * 60 + sec <= 1200) {
    music.set("pace", pace);
    music.set("unit", "mi");
  }
  const cues = plan?.servings.map(sv => clockTime(sv.at * 60)) ?? [];
  const cost = plan && packingCost(plan);
  const packing = plan && plan.pack
    ? `${plan.need === "optional" ? "Optional · " : ""}Pack ${plan.pack} × ${plan.product.display}${plan.spare ? " including one spare" : ""}.`
    : plan ? "No mid-run gels on this plan." : "Choose a fuel plan in the Fuel Finder.";
  const copyPlan = async () => {
    try {
      await navigator.clipboard.writeText(new URL(share, window.location.origin).href);
      trackEvent("race_plan_share");
      setCopy({ url: share, ok: true });
    } catch {
      setCopy({ url: share, ok: false });
    }
  };

  return (
    <section className={`container ${s.plan}`} id="plan" aria-label="Race-day plan">
      <div className={s.screen}>
        <div className={s.heading}>
          <div>
            <span className="eyebrow">Your race-day plan</span>
            <h2>{raceName} <span className="clock">{finish}</span></h2>
          </div>
          <a href="#calculator" className="text-link">Edit goal ↑</a>
        </div>

        <SavedPlans href={share} title={`${raceName} · ${finish} · ${unit}${plan?.pack ? " · " + plan.product.display : ""}${raceDay ? ` · ${shortDate(raceDay)}` : ""}`} />
        <RaceDate {...{ date, setDate, raceName, finish, pace, packing, share }} />
        <div className={s.columns}>
          <div className={`panel panel-dark ${s.bandPanel}`}>
            <h3>Printable pace band</h3>
            <div className="chips" role="group" aria-label="Split units">
              {(["mi", "km"] as const).map(u => (
                <button key={u} type="button" className="chip" aria-pressed={unit === u} onClick={() => setUnit(u)}>
                  {u === "mi" ? "Miles" : "Kilometers"}
                </button>
              ))}
            </div>
            <div className={s.preview}>
              {[...rows.slice(0, -1).slice(0, 3), rows[rows.length - 1]].map(row => (
                <div key={row.marker}>
                  <span>{row.finish ? "Finish" : `${row.marker} ${unit}`}</span>
                  <b className="clock">{clockTime(row.elapsed)}</b>
                </div>
              ))}
            </div>
            <p>{rows.length} checkpoints on the band. {rows.length < splits.length && "Long race? The band shows selected markers. "}Print at 100%, cut around the dashed line and tape the ends together.</p>
            <div className={s.buttons}>
              <button className="btn btn-volt" onClick={() => { trackEvent("pace_band_print", { source: "pace" }); window.print(); }}>Print band &amp; plan</button>
              <button className="btn" onClick={copyPlan}>{copy?.url === share && copy.ok ? "Link copied" : "Copy plan link"}</button>
            </div>
            {copy?.url === share && !copy.ok && <input className="input" aria-label="Plan link" readOnly onFocus={e => e.target.select()} value={new URL(share, window.location.origin).href} />}
          </div>

          <div className={`panel ${s.fuel}`}>
            <h3>Fuel on the course</h3>
            {plan && plan.need !== "none" && (
              <label>Choose a gel
                <select className="select" value={gelKey} onChange={e => setGelKey(e.target.value)}>
                  {gels.map(g => <option value={g.key} key={g.key}>{g.display} ({g.carbs} g)</option>)}
                </select>
              </label>
            )}
            <p><strong>{packing}</strong>{plan?.pack && cost != null ? ` Estimated cost $${cost.toFixed(2)}.` : ""}{plan && plan.parts > 1 ? ` ${partsText(plan)}` : ""}</p>
            {cues.length > 0 && <>
              <span>Gel times after the start (h:mm:ss or mm:ss)</span>
              <div className={s.cues}>{cues.map(t => <span key={t} className="clock">{t}</span>)}</div>
              <p>Based on the Fuel Finder’s standard setting. Test your plan in training and check the flavor label for caffeine.</p>
            </>}
            <Link className="text-link" href={fuelHref} onClick={() => trackEvent("race_plan_fuel")}>Use this pace in the Fuel Finder →</Link>
          </div>
        </div>
        <div className={s.extras}>
          <Link href="/tools/attire-guide">Choose layers for the forecast →</Link>
          <Link href={`/tools/music?${music}`} onClick={() => trackEvent("race_plan_music")}>Build a {minutes}-minute race playlist →</Link>
          <Link href="/shoes/best/race-day-shoes">Compare race-day shoes →</Link>
        </div>
      </div>

      <RaceSheet {...{ unit, splits, plan, raceName, finish }} pace={unit === "mi" ? pace : pacePerKm} />
    </section>
  );
}
