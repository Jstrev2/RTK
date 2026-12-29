import BrooksComparisons from "@/components/brooks-comparisons";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Fragment } from "react";
import { plateText, shoeSpecs } from "@/lib/shoe-facts";
import { comparisonNotes } from "@/lib/comparison-notes";
import { shoeSource } from "@/lib/shoe-sources";
import BuyLinks, { COMMISSION_NOTE } from "@/components/buy-links";
import FinderNudge from "@/components/finder-nudge";
import SourceNote from "@/components/source-note";
import JsonLd from "@/components/json-ld";
import ShoeBib from "@/components/shoe-bib";
import WhatChanged from "@/components/what-changed";
import { modelName, shoeToCard, shortParagraphs } from "@/lib/shoe-catalog";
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
  newerVersions,
  otherComparisons,
  oz,
  resolvePair,
  sharedCollections,
  shortAnswer,
  shoeName,
  supportLabel,
  toeBoxLabel,
  usageWords,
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
  const metadata = pageMetadata({
    title: `${shoeName(a)} vs ${shoeName(b)}`,
    description: comparisonNotes.get(found.pair.slug)?.lead ?? `${shoeName(a)} vs ${shoeName(b)}, compared on price, weight, stack, drop and support. ${lead}`,
    path: `/shoes/compare/${found.pair.slug}`
  });
  // Any two shoes can be compared, about 76,000 pairs. Search engines get the ones we list.
  return found.published ? metadata : { ...metadata, robots: { index: false, follow: true } };
}

const heightNote = (id: string) => {
  const specs = shoeSpecs(id);
  return specs?.measured ? ` (a lab measured ${mm(specs.measured.heel)})` : specs?.noInsole ? " without the insole" : "";
};
const forefootText = (id: string) => {
  const height = shoeSpecs(id)?.forefoot;
  return height ? mm(height) : "n/a";
};

const specRows: { label: string; value: (shoe: ContentShoe) => string; better?: (shoe: ContentShoe) => number; /** Smaller gaps are not marked. */ least?: number }[] = [
  { label: "List price", value: (s) => (s.price ? money(s.price) : "n/a"), better: (s) => (s.price ? -s.price : -Infinity) },
  { label: "Weight (M)", value: (s) => (s.weightMens ? oz(s.weightMens) : "n/a"), better: (s) => (s.weightMens ? -s.weightMens : -Infinity), least: 0.2 },
  { label: "Weight (W)", value: (s) => (s.weightWomens ? oz(s.weightWomens) : "n/a"), better: (s) => (s.weightWomens ? -s.weightWomens : -Infinity), least: 0.2 },
  { label: "Heel stack", value: (s) => (s.stack ? mm(s.stack) + heightNote(s.id) : "n/a") },
  { label: "Forefoot stack", value: (s) => forefootText(s.id) },
  { label: "Drop", value: (s) => mm(s.drop) },
  { label: "Foam", value: (s) => shoeSpecs(s.id)?.midsole ?? "n/a" },
  { label: "Plate", value: (s) => plateText(shoeSpecs(s.id)) ?? "n/a" },
  { label: "Cushion", value: (s) => cushionLabel(s.cushion) },
  { label: "Support", value: (s) => supportLabel(s.stability) },
  { label: "Toe box, our rating", value: (s) => toeBoxLabel(s.toeBox) + (shoeSource(s.id)?.wideOption ? " · Wide version available" : "") },
  { label: "Best for", value: (s) => capitalize(joinWords(s.usageTypes.map(usageWords))) },
  { label: "Released", value: (s) => monthYear(s) }
];

function GoodBad({ shoe }: { shoe: ContentShoe }) {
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
  // One shoe replaced the other.
  const [older, next] = a.nextId === b.id ? [a, b] : b.nextId === a.id ? [b, a] : [];
  const specPages = [a, b].flatMap((shoe) => {
    const url = shoeSource(shoe.id)?.source;
    return url ? [{ shoe, url }] : [];
  });
  const rocketPair = "hoka-rocket-x-3-vs-new-balance-sc-elite-";
  const nextVersion = slug === rocketPair + "v4" ? "v5" : slug === rocketPair + "v5" ? "v4" : null;
  const verdicts = comparisonVerdicts(a, b);
  const newer = newerVersions(comparisons, a, b);
  const shared = sharedCollections(collections, a, b);
  const others = (shoe: ContentShoe) => otherComparisons(comparisons, shoe.id, slug).slice(0, OTHER_LINKS);
  const note = comparisonNotes.get(slug);
  const lead = note?.lead ?? shortParagraphs([comparisonLead(a, b)], 2)[0];
  const ariel = note && a.id === "brooks-ariel-gts-24";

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
                { "@type": "ListItem", position: 3, name: "Compare running shoes", item: `${SITE_URL}/shoes/compare` },
                { "@type": "ListItem", position: 4, name: title, item: `${SITE_URL}${path}` }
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
            <Link href="/shoes" prefetch={false}>All shoes</Link>
            <Link href="/shoes/compare">Compare</Link>
          </nav>
          <h1>{title}</h1>
          <p className="page-hero-sub">{lead}</p>
          {newer.notes.length ? (
            <p className="version-note">
              {a.line === b.line
                ? "There is a newer one still: the "
                : newer.notes.length === 1
                  ? `A newer version of the ${shoeName(newer.notes[0].shoe)} is out: the `
                  : "Newer versions of both are out: the "}
              {newer.notes.map(({ current }, i) => (
                <Fragment key={current.id}>
                  {i ? " and the " : ""}
                  <Link className="text-link" href={`/shoes/${current.id}`}>{shoeName(current)}</Link>
                </Fragment>
              ))}
              .{" "}
              {newer.slug ? (
                <Link className="text-link" href={`/shoes/compare/${newer.slug}`} rel={newer.published ? undefined : "nofollow"} prefetch={false}>
                  {a.line === b.line ? `Compare it with the ${modelName(a.releasedAt > b.releasedAt ? a : b)}` : newer.notes.length === 2 ? "Compare those two" : "Compare it instead"} →
                </Link>
              ) : null}
            </p>
          ) : null}
          {nextVersion && comparisons.bySlug.has(rocketPair + nextVersion) && (
            <Link className="text-link" href={`/shoes/compare/${rocketPair}${nextVersion}`}>
              Compare the Rocket X 3 with the SC Elite {nextVersion} →
            </Link>
          )}
        </div>
      </section>

      <section className="container">
        <div className="short-answer">
          <h2 className="eyebrow">{note?.question ?? "Short answer"}</h2>
          {note ? (
            <div className="pair-evidence" data-block="comparison_evidence">
              <div className="verdict-pair">
                {note.choices.map(([heading, reason]) => (
                  <div key={heading}><h3>{heading}</h3><p>{reason}</p></div>
                ))}
              </div>
              <p>{note.limit}</p>
              <small>
                Runner Toolkit · AI-assisted source check on <time dateTime={note.checked}>{new Date(note.checked).toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "long" })}</time>.
                {" "}We haven’t run in these shoes. Prices are US list prices.
                {note.lab && <> RunRepeat tests a <a href="https://runrepeat.com/testing-methodology">men’s US 9</a>.</>}
              </small>
              <div className="pair-sources">
                {note.sources.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
              </div>
            </div>
          ) : shortAnswer(a, b).map((line) => (
            <p key={line}>
              {/* "Pick the Brooks Ghost 18 if ...": the name in bold. */}
              {line.split(/(?<=Pick the )(.+?)(?= if )/).map((part, i) => (i === 1 ? <strong key={part}>{part}</strong> : part))}
            </p>
          ))}
          <div className="short-answer-shop">
            {[a, b].map((shoe) => (
              <div key={shoe.id}>
                <strong>Shop the {modelName(shoe)}</strong>
                <BuyLinks id={shoe.id} name={shoeName(shoe)} brand={shoe.brand} from="compare" compact={3} />
              </div>
            ))}
          </div>
          <small>{COMMISSION_NOTE}</small>
        </div>
        <div className="versus" data-block="compare_cards">
          <ShoeBib shoe={shoeToCard(a)} eager />
          <span className="versus-vs" aria-hidden="true">
            VS
          </span>
          <ShoeBib shoe={shoeToCard(b)} eager />
        </div>
      </section>

      {!note && older && next ? <WhatChanged older={older} newer={next} /> : null}

      <section className="container shoe-section">
        <h2>Side by side</h2>
        <p className="brand-sub">US list prices. Stores often charge less, most of all for older versions.</p>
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
              {specRows.filter((row) => !(ariel && row.label === "Weight (M)") && (row.value(a) !== "n/a" || row.value(b) !== "n/a")).map((row) => {
                const [va, vb] = row.better ? [row.better(a), row.better(b)] : [0, 0];
                // A number never beats a missing one.
                const counts = Number.isFinite(va) && Number.isFinite(vb) && Math.abs(va - vb) > (row.least ?? 0) - 0.01;
                return (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td className={row.better && counts && va > vb ? "win" : undefined}>{row.value(a)}</td>
                    <td className={row.better && counts && vb > va ? "win" : undefined}>{row.value(b)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!note && <details className="fineprint">
          <summary>The same differences in words</summary>
          {verdicts.map((v) => (
            <p key={v.dimension}>
              <strong>{v.dimension}.</strong> {v.text}
            </p>
          ))}
        </details>}
        {specPages.length ? (
          <p className="brand-sub">
            Product pages:{" "}
            {specPages.map(({ shoe, url }, i) => (
              <Fragment key={shoe.id}>
                {i ? ", " : ""}
                <a className="text-link" href={url}>{shoeName(shoe)}</a>
              </Fragment>
            ))}
            .
          </p>
        ) : null}
      </section>

      <section className="container shoe-section">
        <h2>Good and not so good</h2>
        <div className="verdict-pair">
          <GoodBad shoe={a} />
          <GoodBad shoe={b} />
        </div>
      </section>

      <FinderNudge heading="Neither one quite right?" run={a.usageTypes.find((use) => b.usageTypes.includes(use)) ?? a.usageTypes[0]} />

      {a.brand === "Brooks" && b.brand === "Brooks" && <BrooksComparisons current={slug} />}

      <section className="container shoe-section" data-block="compare_more">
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
                <Link className="chip" href={`/shoes/compare?a=${shoe.id}`} rel="nofollow" prefetch={false}>
                  Pick any shoe →
                </Link>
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
        <SourceNote about={`${shoeName(a)} vs ${shoeName(b)}`} />
      </section>
    </div>
  );
}
