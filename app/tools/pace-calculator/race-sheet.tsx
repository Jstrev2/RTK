import { exceedsCaffeineLimit, packingCost, type FuelPlan } from "@/lib/fueling";
import { bandRows, clockTime, type RaceSplit, type SplitUnit } from "@/lib/pace-band";
import s from "./race-plan.module.css";

type Props = {
  unit: SplitUnit;
  splits: RaceSplit[];
  plan: FuelPlan | null;
  raceName: string;
  finish: string;
  pace: string;
};

export default function RaceSheet({ unit, splits, plan, raceName, finish, pace }: Props) {
  if (plan && exceedsCaffeineLimit(plan)) return null;
  const rows = bandRows(splits);
  const columns = rows.length > 25 ? 2 : 1;
  const perColumn = Math.ceil(rows.length / columns);
  const paceSeconds = Math.round((splits.at(-1)?.elapsed ?? 0) / (splits.at(-1)?.marker || 1));
  const cues = plan?.servings ?? [];
  const cost = plan && packingCost(plan);
  const byProduct = new Map<string, string[]>();
  for (const { product, at } of cues) {
    const times = byProduct.get(product.display) ?? [];
    times.push(clockTime(at * 60));
    byProduct.set(product.display, times);
  }

  return (
    <div className={s.sheet}>
      <div className={s.strip}>
        <strong>{raceName} · {finish}</strong>
        <small>Elapsed time by {unit === "mi" ? "mile" : "km"}</small>
        <div className={s.ticks}>
          {Array.from({ length: columns }, (_, col) => (
            <div key={col}>
              {rows.slice(col * perColumn, (col + 1) * perColumn).map((row, i) => {
                const before = rows[col * perColumn + i - 1]?.elapsed ?? 0;
                const hasGel = plan?.servings.some(sv => sv.at * 60 > before && sv.at * 60 <= row.elapsed);
                return <div key={row.marker}><b>{row.finish ? "End" : row.marker}{hasGel ? "*" : ""}</b> {clockTime(row.elapsed)}</div>;
              })}
            </div>
          ))}
        </div>
        {cues.length > 0 && <small>* Fuel during this split</small>}
        <small className={s.tab}>Tape here</small>
      </div>
      <div className={s.notes}>
        <strong>RUNNER TOOLKIT</strong>
        <h2>{raceName}</h2>
        <p>Finish {finish} · {unit === "mi" ? pace : clockTime(paceSeconds)}/{unit}</p>
        <p>Cut out the band along the dashed line. Read down each column, starting on the left. Match the elapsed time on your watch at each marker.</p>
        <h3>Fuel</h3>
        {!plan && <p>Open Fuel Finder to choose a plan.</p>}
        {plan && !plan.pack && <p>No mid-run fuel scheduled.</p>}
        {plan && plan.pack > 0 && (
          <>
            <p>{plan.need === "optional" && "Optional. "}Pack {plan.pack} servings{plan.spare ? " including one spare" : ""}.
              {cost != null ? ` Estimated cost $${cost.toFixed(2)}.` : " Price unavailable."}</p>
            {plan.totalCaffeine > 0 && <p>Scheduled caffeine {plan.totalCaffeine} mg. Check labels and other sources.</p>}
            <p>Elapsed time from the start (h:mm:ss or mm:ss)</p>
            {Array.from(byProduct, ([name, times]) => (
              <p key={name}><strong>{times.length + (plan.product.display === name ? plan.spare : 0)} × {name}</strong>
                <br />{times.join(" · ")}</p>
            ))}
          </>
        )}
        <h3>Before the start</h3>
        <p>□ Bib and pins &nbsp; □ Watch charged<br />□ Shoes and socks &nbsp; □ Layers<br />□ Fuel packed &nbsp; □ Playlist saved</p>
        <small>runnertoolkit.com/tools/pace-calculator</small>
      </div>
    </div>
  );
}
