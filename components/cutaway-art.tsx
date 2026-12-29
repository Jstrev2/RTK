import { blend, cutColor, INSERT_COLOR, INSOLE_COLOR, LENGTH, pathOf, PLATE_COLOR, shoeShape, smoothPath, type Paint, type Point } from "@/lib/shoe-shape";
import type { XrayModel } from "@/lib/shoe-xray";
import "@/components/shoe-xray.css";

/** Room round the shoe in the drawing, in mm. */
const SIDE = 7;
const OVER = 6;
const UNDER = 13;
/** A line this close to the curve, in mm, is under half a pixel off at the size it is drawn. */
const NEAR = 0.15;

/** The far wall of the shoe, in shadow. */
export const hollowColor = (lining: string) => blend(lining, "#0b0b0c", 0.7);
export const heightsText = ({ shape, drop, profile }: XrayModel) => profile ? "Illustrative profile without measurements" : `Heel ${shape.heel} mm, forefoot ${shape.forefoot} mm, ${drop} mm drop`;

/** The shoe cut down the middle with its three measurements. The one drawing behind the shoe page and components/xray-picture.tsx. No browser code. */
export default function CutawayArt({ model }: { model: XrayModel }) {
  const s = shoeShape(model.shape);
  const { heel, fore, measure, section } = s;
  const { drop, colors } = model;
  const foam = cutColor(colors.foam);
  const rubber = colors.rubber;
  const hollow = hollowColor(colors.lining);
  const painted = model.paint.filter((area) => area.on === "upper");
  const ink = (area: Paint, i: number) => (area.c2 && area.g ? `url(#${id}-${i})` : area.c);
  // Pull tabs can stand higher than the outline. In tenths, like everything drawn: heights must not shift by the rounding.
  const tabs = model.tabs.flatMap((tab) => tab.p.map(([, y]) => ((y + tab.w / 2) / 100) * LENGTH));
  const top = Math.ceil(Math.max(s.height, ...tabs) * 10) / 10 + OVER;
  const width = LENGTH + SIDE * 2;
  const height = top + UNDER;
  const place = ([x, y]: Point): Point => [(x / 100) * LENGTH, top - (y / 100) * LENGTH];
  const upper = smoothPath(model.shape.trace.upper, place, false, false, NEAR);
  const wall = smoothPath([...model.shape.trace.wall].reverse(), place, false, false, NEAR).replace("M", "L");
  const id = `cut-${model.id}`;
  const at = (x: number) => `${(((x + SIDE) / width) * 100).toFixed(2)}%`;
  const up = (y: number) => `${(((top - y) / height) * 100).toFixed(2)}%`;
  const bar = (x: number, low: number, high: number) => `M${x} ${top - low}V${top - high}M${x - 5} ${top - low}h10M${x - 5} ${top - high}h10`;

  return (
    <>
      <div className="xray-art" data-xray-art="">
        <svg viewBox={`${-SIDE} 0 ${width} ${height.toFixed(1)}`} role="img" aria-label={`${model.name} cut down the middle. ${heightsText(model)}.`}>
          <defs>
            <clipPath id={`${id}-u`}><path d={`${upper}${wall}Z`} /></clipPath>
            {painted.map(({ g, c, c2 }, i) => {
              if (!g || !c2) return null;
              const [[x1, y1], [x2, y2]] = [place([g[0], g[1]]), place([g[2], g[3]])];
              return <linearGradient key={i} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" x1={x1.toFixed(1)} y1={y1.toFixed(1)} x2={x2.toFixed(1)} y2={y2.toFixed(1)}><stop stopColor={c} /><stop offset="1" stopColor={c2} /></linearGradient>;
            })}
          </defs>
          <path className="xray-ground" d={`M${-SIDE} ${top}H${LENGTH + SIDE}`} />
          {!model.profile && <path className="xray-ticks" d={Array.from({ length: 31 }, (_, i) => `M${i * 10} ${top}v${i % 5 ? 2.4 : 4.6}`).join("")} />}
          <g clipPath={`url(#${id}-u)`}>
            <path d={`${upper}${wall}Z`} fill={colors.upper} />
            {painted.map((area, i) =>
              area.w ? (
                <path key={i} d={smoothPath(area.p, place, false, area.hard, NEAR)} fill="none" stroke={ink(area, i)} strokeWidth={((area.w / 100) * LENGTH).toFixed(1)} strokeLinecap="round" />
              ) : (
                <path key={i} d={smoothPath(area.p, place, true, area.hard, NEAR)} fill={ink(area, i)} />
              )
            )}
          </g>
          {model.tabs.map((tab, i) => (
            <path key={i} d={smoothPath(tab.p, place, false, false, NEAR)} fill="none" stroke={tab.c} strokeWidth={((tab.w / 100) * LENGTH).toFixed(1)} strokeLinecap="round" />
          ))}
          <path className="xray-edge" d={upper} />
          <path fill={hollow} d={pathOf(section.hollow, top)} />
          <path d={pathOf(section.foam, top)} fill={foam} />
          {section.foamLow ? <path d={pathOf(section.foamLow, top)} fill={foam} style={{ filter: "brightness(.86)" }} /> : null}
          {section.inserts.map((part, i) => (
            <path key={i} d={pathOf(part, top)} fill={INSERT_COLOR[model.shape.inserts![i].kind]} stroke="#121212" strokeWidth=".7" />
          ))}
          {section.plate ? <path fill={PLATE_COLOR} stroke="#0c0c0d" strokeWidth=".9" data-plate="" d={pathOf(section.plate, top)} /> : null}
          <path d={pathOf(section.insole, top)} fill={INSOLE_COLOR} />
          {section.rubber.map((pad, i) => <path key={i} d={pathOf(pad, top)} fill={s.pads[i][3] ?? rubber} stroke="#f1f1f1" strokeOpacity=".35" strokeWidth=".5" />)}
          <path className="xray-edge" d={pathOf([...section.foam], top)} />
          {!model.profile && <g className="xray-measure">
            {["xray-case", "xray-volt"].map((name) => (
              <path key={name} className={name} d={bar(measure.heel.x, measure.heel.low, measure.heel.high) + bar(measure.forefoot.x, measure.forefoot.low, measure.forefoot.high)} />
            ))}
            {/* What the heel has on top of the forefoot's height. */}
            {drop > 0
              ? ["xray-case", "xray-flare"].map((name) => (
                  <path key={name} className={name} data-drop="" d={`M${measure.forefoot.x} ${top - measure.forefoot.high}V${top - measure.level}M${measure.forefoot.x - 5} ${top - measure.level}h10`} />
                ))
              : null}
          </g>}
        </svg>
        {!model.profile && <span className="xray-pill" style={{ left: at(measure.forefoot.x), top: up(measure.level) }} aria-hidden="true"><b>{drop}</b> mm drop</span>}
      </div>
      {!model.profile && <div className="xray-labels" aria-hidden="true">
        <span><b>{heel}</b> mm heel</span>
        <span><b>{fore}</b> mm forefoot</span>
      </div>}
    </>
  );
}
