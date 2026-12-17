import BrooksComparisons, { BrooksChanges, isBrooksUpgrade } from "@/components/brooks-comparisons";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { shoeSource } from "@/lib/shoe-sources";
import BuyLinks from "@/components/buy-links";
import FinderNudge from "@/components/finder-nudge";
import JsonLd from "@/components/json-ld";
import ShoeBib from "@/components/shoe-bib";
import { shoeToCard, shortParagraphs } from "@/lib/shoe-catalog";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import {
  capitalize,
  comparisonLead,
  comparisonVerdicts,
  cushionLabel,
  getCollectionIndex,
  getComparisonIndex,
  joinWords,
  mm,
  money,
  monthYear,
  otherComparisons,
  oz,
  resolvePair,
  sharedCollections,
  shoeName,
  supportLabel,
  toeBoxLabel,
  usageWords,
  whoSuits,
  type ContentShoe
} from "@/lib/content/shoes";
import "@/components/shoes.css";

// A week (December 5, 2026): these were the site's biggest server cost, re-rendered for crawlers
// every day, while a pair only changes when the shoe catalog does (audited weekly).
export const revalidate = 604800;
export const dynamicParams = true;

// Over a thousand pairs: render on first request, then cache for a week.
export async function generateStaticParams(): Promise<{ pair: string }[]> {
  return [];
}

type Props = { params: Promise<{ pair: string }> };

const OTHER_LINKS = 6;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pair: raw } = await params;
  const found = await resolvePair(raw);
  if (found.kind !== "found") return { title: "Comparison not found" };
  const { a, b } = found.pair;
  const lead = comparisonLead(a, b);
  return pageMetadata({
    title: `${shoeName(a)} vs ${shoeName(b)}`,
    description: `${shoeName(a)} vs ${shoeName(b)}, compared on price, weight, stack, drop and support. ${lead}`,
    path: `/shoes/compare/${found.pair.slug}`
  });
}

const specRows: { label: string; value: (shoe: ContentShoe) => string; better?: (shoe: ContentShoe) => number }[] = [
  { label: "Price", value: (s) => (s.price ? money(s.price) : "n/a"), better: (s) => (s.price ? -s.price : -Infinity) },
  { label: "Weight (M)", value: (s) => (s.weightMens ? oz(s.weightMens) : "n/a"), better: (s) => (s.weightMens ? -s.weightMens : -Infinity) },
  { label: "Weight (W)", value: (s) => (s.weightWomens ? oz(s.weightWomens) : "n/a"), better: (s) => (s.weightWomens ? -s.weightWomens : -Infinity) },
  { label: "Heel stack", value: (s) => mm(s.stack) },
  { label: "Drop", value: (s) => mm(s.drop) },
  { label: "Cushion", value: (s) => cushionLabel(s.cushion) },
  { label: "Support", value: (s) => supportLabel(s.stability) },
  { label: "Toe box", value: (s) => toeBoxLabel(s.toeBox) + (shoeSource(s.id)?.wideOption ? " · Wide version available" : "") },
  { label: "Best for", value: (s) => capitalize(joinWords(s.usageTypes.map(usageWords))) },
  { label: "Released", value: (s) => monthYear(s) }
];

function GoodBad({ shoe }: { shoe: ContentShoe }) {
  const source = shoeSource(shoe.id);
  return (
    <div className="panel">
      <h3>
        <Link href={`/shoes/${shoe.id}`}>{shoeName(shoe)}</Link>
      </h3>
      {shoe.pros.length ? (
        <div className="goodbad good">
          <ul>
            {shoe.pros.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {shoe.cons.length ? (
        <div className="goodbad bad" style={{ marginTop: 10 }}>
          <ul>
            {shoe.cons.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div style={{ marginTop: 14 }}>
        <BuyLinks name={shoeName(shoe)} brand={shoe.brand} brandUrl={source?.source} womenUrl={source?.womenUrl} shopLabel={source?.shopLabel} wideOption={source?.wideOption} compact />
      </div>
    </div>
  );
}

export default async function ComparisonPage({ params }: Props) {
  const { pair: raw } = await params;
  const found = await resolvePair(raw);
  if (found.kind === "redirect") permanentRedirect(`/shoes/compare/${found.slug}`);
  if (found.kind === "moved") redirect(found.href);
  if (found.kind !== "found") notFound();

  const { a, b, slug } = found.pair;
  const [comparisons, collections] = await Promise.all([getComparisonIndex(), getCollectionIndex()]);
  const nameA = shoeName(a);
  const nameB = shoeName(b);
  const title = `${nameA} vs ${nameB}`;
  const path = `/shoes/compare/${slug}`;
  const upgrade = isBrooksUpgrade(slug);
  const rows = upgrade ? specRows.filter(row => !["Released", "Price", "Drop", "Weight (M)", "Weight (W)"].includes(row.label)) : specRows;
  const rocketPair = "hoka-rocket-x-3-vs-new-balance-sc-elite-";
  const nextVersion = slug === rocketPair + "v4" ? "v5" : slug === rocketPair + "v5" ? "v4" : null;
  const verdicts = comparisonVerdicts(a, b);
  const shared = sharedCollections(collections, a, b);
  const others = (shoe: ContentShoe) => otherComparisons(comparisons, shoe.id, slug).slice(0, OTHER_LINKS);
  const lead = shortParagraphs([comparisonLead(a, b)], 2)[0];

  // An editorial comparison lists two separate models. Point to their
  // individual pages instead of claiming the comparison sells both shoes.
  const listItem = (shoe: ContentShoe, position: number) => ({
    "@type": "ListItem",
    position,
    name: shoeName(shoe),
    url: `${SITE_URL}/shoes/${shoe.id}`
  });

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
                { "@type": "ListItem", position: 2, name: "Shoe Database", item: `${SITE_URL}/shoes` },
                { "@type": "ListItem", position: 3, name: title, item: `${SITE_URL}${path}` }
              ]
            },
            {
              "@type": "ItemList",
              name: title,
              numberOfItems: 2,
              itemListElement: [a, b].map((shoe, i) => listItem(shoe, i + 1))
            }
          ]
        }}
      />

      <section className="page-hero collection-hero">
        <div className="container">
          <nav className="shoe-detail-crumbs" aria-label="Breadcrumb">
            <Link href="/shoes">All shoes</Link>
            <span>Head to head</span>
          </nav>
          <h1>{title}</h1>
          <p className="page-hero-sub">{lead}</p>
          {nextVersion && comparisons.bySlug.has(rocketPair + nextVersion) && (
            <Link className="text-link" href={`/shoes/compare/${rocketPair}${nextVersion}`}>
              Compare the Rocket X 3 with the SC Elite {nextVersion} →
            </Link>
          )}
        </div>
      </section>

      <section className="container">
        <div className="versus">
          <ShoeBib shoe={shoeToCard(a)} eager />
          <span className="versus-vs" aria-hidden="true">
            VS
          </span>
          <ShoeBib shoe={shoeToCard(b)} eager />
        </div>
      </section>

      <BrooksChanges pair={found.pair} />

      <section className="container shoe-section">
        <h2>{upgrade ? "Fit and ride" : "Side by side"}</h2>
        <p className="brand-sub">Prices are US catalog references. Check the listings below for your size, width and current price.</p>
        {(shoeSource(a.id)?.sample || shoeSource(b.id)?.sample) && (
          <p>Weights vary with sample size. {[a, b].map((shoe) => {
            const sample = shoeSource(shoe.id)?.sample;
            return sample ? <span key={shoe.id}>{shoeName(shoe)} uses {sample}. </span> : null;
          })}</p>
        )}
        <div className="table-wrap">
          <table className="vs-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Spec</span>
                </th>
                <th scope="col">{nameA}</th>
                <th scope="col">{nameB}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const [va, vb] = row.better ? [row.better(a), row.better(b)] : [0, 0];
                return (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td className={row.better && va > vb ? "win" : undefined}>{row.value(a)}</td>
                    <td className={row.better && vb > va ? "win" : undefined}>{row.value(b)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {verdicts.some((v) => v.edge) ? (
        <section className="container shoe-section">
          <h2>Who wins what</h2>
          <div className="table-wrap">
            <table className="vs-table">
              <tbody>
                {verdicts.map((v) => (
                  <tr key={v.dimension}>
                    <th scope="row">{v.dimension}</th>
                    <td className={v.edge ? "win" : undefined}>{v.edge ?? v.even ?? "Tie"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="fineprint">
            <summary>Why</summary>
            {verdicts.map((v) => (
              <p key={v.dimension}>
                <strong>{v.dimension}.</strong> {v.text}
              </p>
            ))}
          </details>
        </section>
      ) : null}

      <section className="container shoe-section">
        <h2>Pick it if...</h2>
        <div className="verdict-pair">
          {[
            [a, b],
            [b, a]
          ].map(([x, y]) => (
            <div key={x.id} className="panel">
              {shortParagraphs([whoSuits(x, y)]).map((paragraph) => (
                <p key={paragraph} style={{ margin: "0 0 8px" }}>
                  {paragraph}
                </p>
              ))}
            </div>
          ))}
        </div>
      </section>

      <FinderNudge heading="Neither one quite right?" run={a.usageTypes.find((use) => b.usageTypes.includes(use)) ?? a.usageTypes[0]} />

      {a.brand === "Brooks" && b.brand === "Brooks" && <BrooksComparisons current={slug} />}

      <section className="container shoe-section">
        <h2>Good and not so good</h2>
        <div className="verdict-pair">
          <GoodBad shoe={a} />
          <GoodBad shoe={b} />
        </div>
      </section>

      <section className="container shoe-section">
        {[a, b].map((shoe) => {
          const list = others(shoe);
          if (!list.length) return null;
          return (
            <div key={shoe.id} style={{ marginBottom: 18 }}>
              <h3>More {shoeName(shoe)} matchups</h3>
              <div className="compare-links">
                {list.map(({ slug: otherSlug, other }) => (
                  <Link key={otherSlug} className="chip" href={`/shoes/compare/${otherSlug}`}>
                    vs {shoeName(other)}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
        {shared.length ? (
          <div>
            <h3>Lists with both</h3>
            <div className="compare-links">
              {shared.map((c) => {
                const rankA = c.ranked.find((r) => r.shoe.id === a.id)?.rank;
                const rankB = c.ranked.find((r) => r.shoe.id === b.id)?.rank;
                return (
                  <Link key={c.slug} className="chip" href={`/shoes/best/${c.slug}`}>
                    Best {c.title} (#{rankA}, #{rankB})
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
        <p className="fineprint-inline">
          Still a tie? The <Link className="text-link" href="/tools/shoe-selector">Shoe Finder</Link> suggests up to three matches. Runner Toolkit may earn a commission from retailer links; that never changes how we compare shoes.
        </p>
      </section>
    </div>
  );
}
