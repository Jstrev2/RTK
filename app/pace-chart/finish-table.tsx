import Link from "next/link";
import { toSeconds } from "@/lib/content/finish-times";
import { clockTime, raceMiles } from "@/lib/pace-band";
import s from "./pace-chart.module.css";

type Race = "5k" | "half-marathon" | "marathon";

/** A finish time that opens its splits in the pace calculator. "4:34" on the marathon means hours. */
export function Finish({ race, time }: { race: Race; time: string }) {
  const seconds = finishSeconds(race, time);
  return <Link className={s.finish} prefetch={false} href={`/tools/pace-calculator?race=${race}&sec=${seconds}#plan`}>{time}</Link>;
}

const finishSeconds = (race: Race, time: string) =>
  toSeconds(time) * (race !== "5k" && time.split(":").length === 2 ? 60 : 1);

/** Finish times with the pace behind them and what the clock says at a few marks. */
export function PaceTable({ race, label, rows, marks = [] }: {
  race: Race;
  label: string;
  rows: string[][];
  marks?: { label: string; km: number }[];
}) {
  const km = race === "5k" ? 5 : race === "marathon" ? 42.195 : 21.0975;
  return (
    <div className={`table-wrap ${s.wrap}`}>
      <table className={`results-table ${s.table} ${s.fit} ${s.wrapHead}`}>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {["Group", "Finish", "Per mile", "Per km", ...marks.map((mark) => mark.label)].map((head) => <th scope="col" key={head}>{head}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([group, time]) => {
            const total = finishSeconds(race, time);
            return (
              <tr key={group}>
                <th scope="row">{group}</th>
                <td><Finish race={race} time={time} /></td>
                <td>{clockTime(total / raceMiles[race])}</td>
                <td>{clockTime(total / km)}</td>
                {marks.map((mark) => <td key={mark.label}>{clockTime((total / km) * mark.km)}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** One row per age group, one finish time per column. */
export function AgeTable({ race, label, heads, rows }: { race: Race; label: string; heads: string[]; rows: string[][] }) {
  return (
    <div className={`table-wrap ${s.wrap}`}>
      <table className={`results-table ${s.table} ${s.fit} ${s.tight}`}>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>{["Age", ...heads].map((head) => <th scope="col" key={head}>{head}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([age, ...times]) => (
            <tr key={age}>
              <th scope="row">{age}</th>
              {times.map((time, i) => <td key={heads[i]}><Finish race={race} time={time} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Links between the "average time" pages. */
export function AverageLinks({ current }: { current: Race }) {
  const pages: { race: Race; path: string; text: string }[] = [
    { race: "5k", path: "/pace-chart/average-5k-time", text: "5K" },
    { race: "half-marathon", path: "/pace-chart/average-half-marathon-time", text: "half marathon" },
    { race: "marathon", path: "/pace-chart/average-marathon-time", text: "marathon" }
  ];
  const [first, second] = pages.filter((page) => page.race !== current);
  return (
    <p>
      The same numbers for the <Link href={first.path}>average {first.text} time</Link> and
      the <Link href={second.path}>average {second.text} time</Link>.
    </p>
  );
}
