import Link from "next/link";
import { brooksSpecs } from "@/lib/brooks-specs";
import { getComparisonIndex, monthYear, money, shoeName, type Pair } from "@/lib/content/shoes";
import "@/components/shoes.css";

const upgrades = [
  ["brooks-ghost-17", "brooks-ghost-18", "Ghost 17 vs 18", "Both keep the same drop. If the 17 fits and you find it on sale, the numbers give you little reason to pay more for the 18."],
  ["brooks-glycerin-22", "brooks-glycerin-23", "Glycerin 22 vs 23", "The 23 brings the heel closer to level with the forefoot. Stick with the 22 for a higher drop and a lighter shoe."],
  ["brooks-glycerin-22-gts", "brooks-glycerin-23-gts", "Glycerin GTS 22 vs 23", "Both have GuideRails support. The 23 GTS changes the heel angle and adds a little weight. Try it on before replacing the 22 GTS."],
  ["brooks-adrenaline-gts-25", "brooks-adrenaline-gts-26", "Adrenaline GTS 25 vs 26", "The drop stays put and the 25 is lighter. If the 25 works for you, check its sale price first."]
];

const links = [
  ...upgrades,
  ["brooks-ghost-18", "brooks-glycerin-23", "Ghost 18 vs Glycerin 23"],
  ["brooks-adrenaline-gts-26", "brooks-ghost-18", "Adrenaline GTS 26 vs Ghost 18"],
  ["brooks-glycerin-23", "brooks-glycerin-23-gts", "Glycerin 23 vs GTS"]
];

export const isBrooksUpgrade = (slug: string) => upgrades.some(([a,b]) => `${a}-vs-${b}` === slug);

export function BrooksChanges({ pair }: { pair: Pair }) {
  const upgrade = upgrades.find(([a, b]) => a === pair.a.id && b === pair.b.id);
  if (!upgrade) return null;
  const { a, b } = pair;
  const saving = b.price - a.price;
  return (
    <section className="container shoe-section">
      <div className="panel">
        <h2>What changed?</h2>
        <p>{upgrade[3]}</p>
        <div className="table-wrap">
          <table className="vs-table" aria-label="Changes from the previous model">
            <thead><tr><th scope="col">Version</th>
              {[a, b].map(shoe => <th key={shoe.id} scope="col"><Link href={`/shoes/${shoe.id}`}>{shoeName(shoe)}</Link></th>)}
            </tr></thead>
            <tbody>
              <tr><th scope="row">Released</th><td>{monthYear(a)}</td><td>{monthYear(b)}</td></tr>
              <tr><th scope="row">List price</th><td>{money(a.price)}</td><td>{money(b.price)}</td></tr>
              <tr><th scope="row">Drop</th><td>{a.drop} mm</td><td>{b.drop} mm</td></tr>
              <tr><th scope="row">Men’s weight</th><td>{a.weightMens.toFixed(1)} oz</td><td>{b.weightMens.toFixed(1)} oz</td></tr>
              <tr><th scope="row">Women’s weight</th><td>{a.weightWomens.toFixed(1)} oz</td><td>{b.weightWomens.toFixed(1)} oz</td></tr>
            </tbody>
          </table>
        </div>
        <p>{saving === 0 ? "Both started at the same list price. Check the older version for a discount in your size."
          : `At list price the ${shoeName(a)} costs ${money(Math.abs(saving))} ${saving > 0 ? "less" : "more"}.`}</p>
        <p className="fineprint-inline">
          See Brooks specs for the <a className="text-link" href={brooksSpecs(a.id)?.source}>{shoeName(a)}</a>
          {" "}and <a className="text-link" href={brooksSpecs(b.id)?.source}>{shoeName(b)}</a>.
        </p>
      </div>
    </section>
  );
}

export default async function BrooksComparisons({ current }: { current?: string }) {
  const index = await getComparisonIndex();
  const available = links.filter(([a, b]) => {
    const slug = `${a}-vs-${b}`;
    return current !== slug && index.bySlug.has(slug);
  });
  if (!available.length) return null;
  return (
    <section className="container shoe-section">
      <h2>Compare Brooks running shoes</h2>
      <div className="compare-links">
        {available.map(([a, b, title]) => (
          <Link className="chip" key={title} href={`/shoes/compare/${a}-vs-${b}`}>{title}</Link>
        ))}
        {current !== "brooks-running-shoes" && <Link className="text-link" href="/shoes/best/brooks-running-shoes">Best Brooks shoes</Link>}
        {current !== "brooks-ghost-alternatives" && <Link className="text-link" href="/rundown/brooks-ghost-alternatives">Ghost alternatives</Link>}
      </div>
    </section>
  );
}
