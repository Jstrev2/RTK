import type { ReactNode } from "react";
import { notPublished, plateText, shoeSpecs, shoeWidths, sourceSite } from "@/lib/shoe-facts";
import "@/components/shoes.css";

const monthYear = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

type Props = { id: string; stack: number; drop: number; weightMens?: number; weightWomens?: number; price: number; released?: string | null };

/** Foam, plate, heights and widths of one shoe, each with the page it came from. */
export default function FullSpecs({ id, stack, drop, weightMens, weightWomens, price, released }: Props) {
  const specs = shoeSpecs(id);
  if (!specs) return null;
  const widths = shoeWidths(id);
  const { sources } = specs;
  const rows: { label: string; value: ReactNode; url?: string }[] = [];
  const add = (label: string, value: ReactNode, missing: string, url?: string) => {
    if (value) rows.push({ label, value, url });
    else if (notPublished(id, missing)) rows.push({ label, value: "Not found" });
  };
  const text = (parts: (string | false | undefined)[]) => parts.filter(Boolean).join(", ");
  // Half a figure says which half nobody publishes.
  const height = text([stack ? `${stack} mm heel` : "", specs.forefoot ? `${specs.forefoot} mm forefoot` : stack && notPublished(id, "forefoot") ? "forefoot not found" : ""]);
  const weight = text([
    weightMens ? `${weightMens} oz men’s` : weightWomens && specs.only !== "women" && notPublished(id, "weight_mens") ? "men’s not found" : "",
    weightWomens ? `${weightWomens} oz women’s` : weightMens && notPublished(id, "weight_womens") ? "women’s not found" : ""
  ]);
  add("Foam", specs.midsole, "midsole", sources.midsole);
  add("Plate", plateText(specs), "plate");
  // A figure worked out from other pages, or the month a shoe was first seen on sale, says so.
  const about = (part: "stack" | "weight" | "release", value: string) => (value && specs.approx?.includes(part) ? `About ${value}` : value);
  const measured = specs.measured ? `. ${sourceSite(specs.measured.source)} measured ${specs.measured.heel} and ${specs.measured.forefoot} mm` : "";
  add("Height", height && about("stack", `${height}, ${drop} mm drop${specs.noInsole ? " (without the insole)" : ""}${measured}`), "stack", sources.stack);
  if (!height) rows.push({ label: "Drop", value: `${drop} mm`, url: sources.stack });
  add("Weight", about("weight", weight), "weight_mens", sources.weight);
  if (specs.only === "women") rows.push({ label: "Sizes", value: "Women\u2019s only" });
  if (widths?.men?.length) rows.push({ label: "Men’s widths", value: widths.men.join(", "), url: widths.source });
  if (widths?.women?.length) {
    rows.push({ label: "Women’s widths", value: widths.women.join(", "), url: widths.womenSource ?? (widths.men?.length ? undefined : widths.source) });
  }
  if (!widths) add("Widths", null, "widths");
  else if (!widths.women?.length || (!widths.men?.length && specs.only !== "women")) rows.push({ label: widths.men?.length ? "Women’s widths" : "Men’s widths", value: "Not found" });
  rows.push({ label: "List price", value: `$${price}`, url: sources.price });
  if (released) rows.push({ label: "Released", value: about("release", monthYear(released)), url: sources.release });
  return (
    <section className="container shoe-section" data-block="full_specs">
      <h2>Full specs</h2>
      <div className="table-wrap">
        <table className="vs-table spec-list">
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td>
                  {row.value}{" "}
                  {row.url ? (
                    <a href={row.url} target="_blank" rel="noopener">
                      {sourceSite(row.url)}
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="brand-sub">
        Weights are for a men’s US 9 and a women’s US 8 where the brand names a size. Checked {monthYear(specs.checked)}.
      </p>
    </section>
  );
}
