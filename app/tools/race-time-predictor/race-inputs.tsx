import { STUDY_RACES, type RaceId } from "@/lib/race-predict";
import s from "./race-tools.module.css";
import type { RecentRace } from "./use-recent-race";

/** "Race you ran" and "Your time", shared by the race predictor and the zone 2 calculator. */
export default function RaceInputs({ recent }: { recent: RecentRace }) {
  return (
    <>
      <div>
        <label className="label" htmlFor="race">Race you ran</label>
        <select id="race" className="select" value={recent.race} onChange={(e) => recent.changeRace(e.target.value as RaceId)}>
          {STUDY_RACES.map((race) => (
            <option key={race.id} value={race.id}>{race.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="time">Your time</label>
        <input id="time" className="input" autoComplete="off" value={recent.time}
          aria-invalid={recent.error || recent.ask.length ? true : undefined} aria-describedby="time-help"
          onChange={(e) => recent.changeTime(e.target.value)} />
        <p id="time-help" className={recent.error ? s.error : s.help} aria-live="polite">
          {recent.ask.length
            ? `Did you mean ${recent.ask.join(" or ")}?`
            : recent.error ?? "Hours, minutes, seconds. A recent race you ran hard."}
        </p>
        {recent.ask.length > 0 && (
          <div className={`chips ${s.asks}`}>
            {recent.ask.map((time) => (
              <button key={time} type="button" className="chip" onClick={() => recent.changeTime(time)}>{time}</button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
