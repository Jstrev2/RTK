import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { daysText, daysToRace, localDate, raceCalendar } from "@/lib/race-calendar";
import s from "./race-plan.module.css";

type Props = {
  date: string;
  setDate: (date: string) => void;
  raceName: string;
  finish: string;
  pace: string;
  packing: string;
  share: string;
};

/** Race date, days to go and a calendar file. The date travels in the plan's link. */
export default function RaceDate({ date, setDate, raceName, finish, pace, packing, share }: Props) {
  // The page is built ahead of time, so today is only known in the browser.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), [date]);
  const days = now && daysToRace(date, now);

  const download = () => {
    const file = raceCalendar({ date, name: raceName, finish, pace, packing, url: new URL(share, window.location.origin).href }, new Date());
    if (!file) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
    link.download = "race-day.ics";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    trackEvent("race_plan_calendar");
  };

  return (
    <div className={s.date}>
      <label>
        <span className="label">Race date</span>
        <input className="input" type="date" value={date} min={now ? localDate(now) : undefined} onChange={(event) => setDate(event.target.value)} />
      </label>
      <p role="status">{!date || !now ? "" : days === null ? "Pick a date in the next three years." : <strong>{daysText(days)}</strong>}</p>
      {typeof days === "number" && (
        <button type="button" className="btn btn-sm btn-ghost" onClick={download}>
          {days > 7 ? "Add race day and a reminder to your calendar" : "Add race day to your calendar"}
        </button>
      )}
    </div>
  );
}
