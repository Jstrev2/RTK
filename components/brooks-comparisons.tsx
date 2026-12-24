import Link from "next/link";
import { getComparisonIndex } from "@/lib/content/shoes";
import "@/components/shoes.css";

const links = [
  ["brooks-ghost-17", "brooks-ghost-18", "Ghost 17 vs 18"],
  ["brooks-glycerin-22", "brooks-glycerin-23", "Glycerin 22 vs 23"],
  ["brooks-glycerin-22-gts", "brooks-glycerin-23-gts", "Glycerin GTS 22 vs 23"],
  ["brooks-adrenaline-gts-25", "brooks-adrenaline-gts-26", "Adrenaline GTS 25 vs 26"],
  ["brooks-ghost-18", "brooks-glycerin-23", "Ghost 18 vs Glycerin 23"],
  ["brooks-adrenaline-gts-26", "brooks-ghost-18", "Adrenaline GTS 26 vs Ghost 18"],
  ["brooks-glycerin-23", "brooks-glycerin-23-gts", "Glycerin 23 vs GTS"]
];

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
