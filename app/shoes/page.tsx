import Link from "next/link";
import ShoeGrid from "./shoe-grid";
import { xrayCardIds } from "@/lib/shoe-xray";
import { UrlGate } from "@/components/url-state";
import { loadShoeCards, modelName } from "@/lib/shoe-catalog";
import { pageMetadata } from "@/lib/seo";
import "@/components/shoes.css";

export const metadata = pageMetadata({
  title: "Running Shoes: Every Current Road Shoe, With Photos",
  description:
    "Every current road running shoe in one grid, most popular first. Search by name, filter by run type, cushion, support, toe box, price and brand.",
  path: "/shoes",
});

// Static on purpose: the filters are read in the browser (components/url-state.tsx).
// Reading searchParams here would put the canonical in the body for Googlebot.
export const revalidate = 21600;

export default async function ShoeIndexPage() {
  const shoes = await loadShoeCards();
  const byName = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });
  const brands = [...new Set(shoes.map((shoe) => shoe.brand))].sort(byName);

  return (
    <div className="shoe-index">
      <section className="page-hero shoe-index-hero">
        <div className="container">
          <span className="eyebrow">Shoe database</span>
          <h1>
            Every road shoe. <span className="hi">{shoes.length}</span> of them.
          </h1>
          <p className="page-hero-sub">
            Most popular first, measured by{" "}
            <Link className="text-link" href="/methodology#popularity">
              what runners buy and search for
            </Link>
            . Search, tap a filter, or let the{" "}
            <Link className="text-link" href="/tools/shoe-selector" prefetch={false}>
              Shoe Finder
            </Link>{" "}
            narrow it down to three or fewer.
          </p>
        </div>
      </section>
      <section className="container shoe-index-body">
        <UrlGate keys={["q", "use", "cushion", "support", "fast", "wide", "max", "brand", "saved", "sort"]} />
        <ShoeGrid shoes={shoes} view3d={xrayCardIds(shoes)} />
        {/* The grid shows 48 at a time. This keeps a link to every shoe in the page. */}
        <details className="fineprint shoe-names url-gated">
          <summary>All {shoes.length} shoes by name</summary>
          {brands.map((brand) => (
            <div key={brand}>
              <h2>{brand}</h2>
              <ul>
                {shoes
                  .filter((shoe) => shoe.brand === brand)
                  .sort((a, b) => byName(a.name, b.name))
                  .map((shoe) => (
                    <li key={shoe.id}>
                      <Link href={`/shoes/${shoe.id}`} prefetch={false}>
                        {modelName(shoe)}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </details>
      </section>
    </div>
  );
}
