import CutawayArt, { heightsText, hollowColor } from "@/components/cutaway-art";
import { cutColor, INSERT_COLOR, INSOLE_COLOR, LENGTH, PLATE_COLOR } from "@/lib/shoe-shape";
import { xrayStanding, type Standing, type XrayModel } from "@/lib/shoe-xray";
import { CUE, drawnAs, TO_SCALE } from "@/components/shoe-xray/words";
import { XrayButton } from "@/components/shoe-xray/open";
import "@/components/shoe-xray.css";

const oneOf = ({ below, same, count }: Standing, less: string, more: string) => {
  if (below === 0) return `Nothing ${less} among ${count} shoes${same > 1 ? `, ${same - 1} the same` : ""}`;
  if (below + same === count) return `Nothing ${more} among ${count} shoes${same > 1 ? `, ${same - 1} the same` : ""}`;
  return `${more[0].toUpperCase()}${more.slice(1)} than ${below} of ${count} shoes`;
};

/**
 * The shoe cut down the middle, drawn on the server: heel, forefoot and drop
 * to scale, and what the sole is made of. It works without JavaScript, and the
 * 3D viewer shows it when 3D can't run.
 */
export default function ShoeCutaway({ model, standing }: { model: XrayModel; standing: ReturnType<typeof xrayStanding> }) {
  const { drop, colors, shape, profile, component } = model;
  const foam = cutColor(colors.foam);
  const id = `cut-${model.id}`;
  const layers = [
    { name: "Upper", color: colors.upper },
    { name: "Room for your foot", color: hollowColor(colors.lining) },
    { name: "Insole", color: INSOLE_COLOR },
    ...(shape.inserts ?? []).map((part) => ({ name: part.name, color: INSERT_COLOR[part.kind] })),
    { name: `${model.foam}${model.twoFoams ? ", drawn as one piece" : ""}`, color: foam },
    ...(component ? [{ name: `${component}, included in the midsole`, color: foam }] : []),
    ...(model.rails ? [{ name: `${model.rails}, along the sides and not in this cut`, color: foam }] : []),
    ...(shape.plate ? [{ name: model.plate, color: PLATE_COLOR }, { name: model.foamBelow, color: foam }] : []),
    { name: "Outsole", color: colors.rubber }
  ];
  const rows = [
    { label: "Heel", unit: "mm", standing: standing.heel, say: (at: Standing) => oneOf(at, "lower", "taller") },
    { label: "Drop", unit: "mm", standing: standing.drop, say: (at: Standing) => oneOf(at, "flatter", "steeper") },
    { label: "Weight (M)", unit: "oz", standing: standing.weight, say: (at: Standing) => oneOf(at, "lighter", "heavier") }
  ].flatMap((row) => (!profile && row.standing ? [{ ...row, standing: row.standing }] : []));

  return (
    <section className="container shoe-section xray-section" id="xray" tabIndex={-1} aria-labelledby={`${id}-h`}>
      <div className="xray-card">
        <div className="xray-head">
          <div>
            <span className="xray-brand">Shoe X-Ray</span>
            <h2 id={`${id}-h`}>{profile ? "3D shoe profile" : "Inside the sole"}</h2>
            <p className="xray-demo">{profile ? "Rotate the shoe and separate its layers." : "Rotate the shoe, pull the layers apart and see the heel-to-toe drop."}</p>
          </div>
          <XrayButton where="section" />
        </div>
        <figure className="xray-figure">
          <CutawayArt model={model} />
          <figcaption>
            <span className="sr-only">{heightsText(model)}. </span>
            {profile ? profile : drop > 0 ? `The orange part is the drop: the sole is ${drop} mm thicker under your heel than under the ball of your foot.` : "Zero drop: the sole is as thick under your heel as under the ball of your foot."}
            {/* In the figure, so the copy the viewer shows without 3D has it too. */}
            <small className="xray-cue">{profile ? "The layers are illustrative. Heights are not to scale." : CUE.join(" ")}</small>
          </figcaption>
        </figure>
        <div className="xray-side">
          <ul className="xray-key" aria-label="Layers, top to bottom">
            {layers.map((layer) => (
              <li key={layer.name}><i style={{ background: layer.color }} aria-hidden="true" />{layer.name}</li>
            ))}
          </ul>
          {rows.length ? (
            <dl className="xray-among">
              {rows.map(({ label, unit, standing: at, say }) => (
                <div key={label}>
                  <dt><span>{label}</span> <b>{at.value}</b> {unit}</dt>
                  <dd>
                    <span className="xray-track" aria-hidden="true"><i style={{ left: `${(((at.value - at.low) / (at.high - at.low)) * 100).toFixed(1)}%` }} /></span>
                    <small>{say(at)}</small>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
        {!profile && <details className="xray-scale">
          <summary>What is to scale</summary>
          <p>
            {TO_SCALE} The shoe is drawn {LENGTH} mm long, and ground marks are 1 cm apart.
            {" "}The outline is traced from the product photo. {drawnAs(model)}
            {rows.length ? " Rankings leave out shoes we know were measured another way." : ""}
          </p>
        </details>}
      </div>
    </section>
  );
}
