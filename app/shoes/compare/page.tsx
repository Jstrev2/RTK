import Link from "next/link";
import JsonLd from "@/components/json-ld";
import { compareHub, getComparisonIndex, money, oz, shoeName, stackDiff, type ContentShoe, type Pair } from "@/lib/content/shoes";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import ComparePicker from "./compare-picker";
import { comparisonNotes } from "@/lib/comparison-notes";
import styles from "./compare.module.css";
import "@/components/shoes.css";

export const revalidate = 86400;

export const metadata = pageMetadata({
  title: "Compare Running Shoes: Any Two, Side by Side",
  description:
    "Pick any two running shoes and see price, men's and women's weight, stack, drop, cushion and support side by side. Free, no account needed.",
  path: "/shoes/compare"
});

const FIRST_POPULAR = 18;
const FIRST_VERSIONS = 24;

/** The brand is said once when both shoes share it. */
const versus = (x: ContentShoe, y: ContentShoe) =>
  `${shoeName(x)} vs ${x.brand === y.brand ? shoeName(y).replace(`${y.brand} `, "") : shoeName(y)}`;

function PairLinks({ pairs }: { pairs: Pair[] }) {
  return (
    <div className="compare-links">
      {pairs.map((pair) => (
        <Link key={pair.slug} className="chip" href={`/shoes/compare/${pair.slug}`} prefetch={false}>
          {versus(pair.a, pair.b)}
        </Link>
      ))}
    </div>
  );
}

const signed = (value: number, text: string) => (value === 0 ? "Same" : `${value > 0 ? "+" : "−"}${text}`);

export default async function CompareHubPage() {
  const index = await getComparisonIndex();
  const { popular, versions, brands } = compareHub(index);
  const shoes = [...index.shoesById.values()]
    .map((shoe) => ({ id: shoe.id, name: shoeName(shoe), old: Boolean(shoe.current), rank: shoe.popularity }))
    .sort((x, y) => Number(x.old) - Number(y.old) || y.rank - x.rank || x.name.localeCompare(y.name))
    .map(({ id, name, old }) => ({ id, name, ...(old ? { old } : {}) }));

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            { "@type": "ListItem", position: 2, name: "Shoe Database", item: `${SITE_URL}/shoes` },
            { "@type": "ListItem", position: 3, name: "Compare running shoes", item: `${SITE_URL}/shoes/compare` }
          ]
        }}
      />
      <section className="page-hero collection-hero">
        <div className="container">
          <nav className="shoe-detail-crumbs" aria-label="Breadcrumb">
            <Link href="/shoes" prefetch={false}>All shoes</Link>
          </nav>
          <h1>Compare running shoes</h1>
          <p className="page-hero-sub">
            Pick any two of {shoes.length} road shoes. See price, weight, stack, drop and support side by side.
          </p>
          <ComparePicker shoes={shoes} />
        </div>
      </section>

      <section className="container shoe-section">
        <h2>What makes the difference?</h2>
        <ul className={styles.picks} data-block="comparison_picks">
          {Array.from(comparisonNotes, ([slug, note]) => {
            const pair = index.bySlug.get(slug);
            return pair && (
              <li key={slug}>
                <Link href={`/shoes/compare/${slug}`} prefetch={false}>
                  <strong>{versus(pair.a, pair.b)}</strong>
                  <span>{note.question} →</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="container shoe-section">
        <h2>Matchups runners search for most</h2>
        <PairLinks pairs={popular.slice(0, FIRST_POPULAR)} />
        {popular.length > FIRST_POPULAR ? (
          <details className="fineprint">
            <summary>{popular.length - FIRST_POPULAR} more matchups people search for</summary>
            <PairLinks pairs={popular.slice(FIRST_POPULAR)} />
          </details>
        ) : null}
      </section>

      <section className="container shoe-section">
        <h2>New version or last year&apos;s?</h2>
        <p className={styles.intro}>
          What changed on paper, new against old. Older versions often sell below list price while sizes last.
        </p>
        <div className="table-wrap">
          <table className={`vs-table ${styles.versions}`}>
            <thead>
              <tr>
                <th scope="col">New vs old</th>
                <th scope="col">List price</th>
                <th scope="col">Weight (M)</th>
                <th scope="col">Heel stack</th>
                <th scope="col">Drop</th>
              </tr>
            </thead>
            <tbody>
              {versions.slice(0, FIRST_VERSIONS).map((pair) => {
                const [next, last] = pair.a.releasedAt > pair.b.releasedAt ? [pair.a, pair.b] : [pair.b, pair.a];
                const weight = next.weightMens && last.weightMens ? Math.round((next.weightMens - last.weightMens) * 10) / 10 : null;
                const stack = stackDiff(next, last);
                const drop = Math.round((next.drop - last.drop) * 10) / 10;
                return (
                  <tr key={pair.slug}>
                    <td>
                      <Link className="text-link" href={`/shoes/compare/${pair.slug}`} prefetch={false}>
                        {versus(next, last)}
                      </Link>
                    </td>
                    <td data-label="Price">{next.price && last.price ? signed(next.price - last.price, money(Math.abs(next.price - last.price))) : "n/a"}</td>
                    <td data-label="Weight (M)">{weight === null ? "n/a" : signed(weight, oz(Math.abs(weight)))}</td>
                    <td data-label="Heel stack">{stack === null ? "n/a" : signed(stack, `${Math.abs(stack)} mm`)}</td>
                    <td data-label="Drop">{signed(drop, `${Math.abs(drop)} mm`)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {versions.length > FIRST_VERSIONS ? (
          <details className="fineprint">
            <summary>{versions.length - FIRST_VERSIONS} more new-against-old pairs</summary>
            <PairLinks pairs={versions.slice(FIRST_VERSIONS)} />
          </details>
        ) : null}
      </section>

      <section className="container shoe-section">
        <h2>Two shoes from one brand</h2>
        {brands.map(({ brand, pairs }) => (
          <details key={brand} className="fineprint">
            <summary>
              {brand} ({pairs.length})
            </summary>
            <PairLinks pairs={pairs} />
          </details>
        ))}
        <p className="fineprint-inline">
          Not sure what to compare? The <Link className="text-link" href="/tools/shoe-selector" prefetch={false}>Shoe Finder</Link> suggests up
          to three shoes. Specs come from brands and stores, not from our own testing.{" "}
          <Link className="text-link" href="/methodology">How we collect them</Link>.
        </p>
      </section>
    </div>
  );
}
