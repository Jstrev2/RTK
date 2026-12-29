import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { shoes } from "@/lib/data";
import type { Shoe } from "@/lib/data";
import { mapDbShoe, displayName, prettyLabel, wideText, type DbShoe } from "@/lib/shoe-utils";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { shoeSource, wideSizes } from "@/lib/shoe-sources";
import BuyLinks from "@/components/buy-links";
import FinderNudge from "@/components/finder-nudge";
import SourceNote from "@/components/source-note";
import JsonLd from "@/components/json-ld";
import SaveButton from "@/components/save-button";
import BrooksComparisons from "@/components/brooks-comparisons";
import ShoeBib from "@/components/shoe-bib";
import WhatChanged from "@/components/what-changed";
import FullSpecs from "@/components/full-specs";
import ShoeCutaway from "@/components/shoe-cutaway";
import XrayLauncher from "@/components/shoe-xray/open";
import UpcomingShoePage from "@/components/upcoming-shoe";
import { comparisonNotes } from "@/lib/comparison-notes";
import { dueText, upcomingAfter, upcomingShoe } from "@/lib/upcoming-shoes";
import { shoeSpecs, sourceSite, waterproofVersion, womenOnly } from "@/lib/shoe-facts";
import { xrayModel, xrayPage, xrayStanding } from "@/lib/shoe-xray";
import { CUSHION_LABEL, SUPPORT_LABEL, USE_LABEL, shoeToCard } from "@/lib/shoe-catalog";
import "@/components/shoes.css";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { getComparisonsForShoe, getCollectionIndex, loadContentShoes, pairSlug, retiredShoeTarget, similarShoes } from "@/lib/content/shoes";

export const revalidate = 86400;

// Paths render on demand and are then cached for the revalidate window.
export async function generateStaticParams(): Promise<{ id: string }[]> {
  return [];
}

const SUPPORT_METER: Record<string, number> = { neutral: 20, mild: 50, moderate: 75, motion_control: 100 };
const CUSHION_METER: Record<string, number> = { minimal: 30, moderate: 62, maximum: 100 };

/** 6 oz reads as featherlight, 12.5 oz as heavy. */
const weightMeter = (oz: number) => Math.round(Math.min(100, Math.max(8, ((oz - 5.5) / 7) * 100)));


// cache() dedupes the query between generateMetadata and the page render.
const loadShoe = cache(async (id: string): Promise<Shoe | undefined> => {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("shoe_models")
      .select("*")
      .eq("item_key", id)
      .eq("is_active", true)
      .maybeSingle();

    // Throw on infrastructure errors: during ISR revalidation Next keeps
    // serving the last good page, instead of caching a 404 over a live shoe.
    if (error) {
      throw new Error(`Failed to load shoe ${id}: ${error.message}`);
    }
    if (data) {
      return mapDbShoe(data as DbShoe);
    }
    // DB reachable but no active row: a deactivated shoe must 404, not
    // resurrect from the bundled fallback list.
    return undefined;
  }

  return shoes.find((item) => item.id === id);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const shoe = await loadShoe(id);
  if (!shoe) {
    const soon = upcomingShoe(id);
    if (!soon) return { title: "Shoe Not Found" };
    return pageMetadata({
      title: `${soon.name}: Release Date, Price and Changes`,
      description: `The ${soon.name} ${dueText(soon)}. See its weight, drop and what's new since the last version.`,
      path: `/shoes/${id}`
    });
  }
  const name = displayName(shoe);
  const spec = shoeSource(id);
  const title = spec?.title ?? `${name} | Drop, Weight & Fit`;
  const description = spec?.purchase
    ? `Where to buy the ${name} in the US. Check sizes on On’s product page and compare the original laceless shoe with the Strike 2.`
    : `${name} specs include ${shoe.stack ? `${shoe.stack} mm heel stack, ` : ""}${shoe.drop} mm heel-to-toe drop${shoe.weightMens ? ` and ${shoe.weightMens} oz for men` : ""}. Compare fit, cushioning, price and alternatives.`;
  const image = shoe.imageUrl ?? "/og-race-day.jpg";
  return {
    title,
    description,
    alternates: { canonical: `/shoes/${id}` },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/shoes/${id}`,
      siteName: "Runner Toolkit",
      images: [{ url: image, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function ShoeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shoe = await loadShoe(id);
  if (!shoe) {
    const soon = upcomingShoe(id);
    const previous = soon && (await loadShoe(soon.previous));
    if (soon && previous) return <UpcomingShoePage shoe={soon} previousName={displayName(previous)} />;
    // A page we published for a shoe that is not on sale: send the visitor
    // to the current model until this one has a row of its own.
    const current = retiredShoeTarget(id);
    if (current && (await loadShoe(current))) redirect(`/shoes/${current}`);
    notFound();
  }

  const [catalog, comparisons, brandList] = await Promise.all([
    // Like the comparison links, similar shoes are extra: a failed read leaves them out.
    loadContentShoes().catch(() => []),
    // Comparison links are extra: a failed catalog read must not break the page.
    getComparisonsForShoe(shoe.id).catch(() => []),
    getCollectionIndex().then((index) =>
      index.list.find((item) => item.facetIds.length === 1 && item.facetIds[0] === `brand:${shoe.brand}`)
    ).catch(() => undefined)
  ]);
  const alternatives = similarShoes(catalog, shoe);
  // Point out the first one that saves real money at list price.
  const cheaper = alternatives.find((alt) => alt.price > 0 && shoe.price - alt.price >= 20);
  const newer = catalog.find((item) => item.id === shoe.id)?.current;
  const previous = catalog.find((item) => item.nextId === shoe.id);
  const next = upcomingAfter(shoe.id);
  const waterproof = waterproofVersion(shoe.id);
  const monthYearOf = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const wide = wideSizes(shoe.id);
  const widths = shoeSource(shoe.id)?.widths;
  const featured = comparisons.find(({ slug }) => comparisonNotes.has(slug));
  const newerCompare = newer && comparisons.find(({ other }) => other.id === newer.id);
  const title = displayName(shoe);
  const source = shoeSource(id);
  const otherLightSpray = id === "on-cloudboom-strike-lightspray"
    ? { id: "on-cloudboom-strike-2-lightspray", label: "LightSpray Cloudboom Strike 2" }
    : { id: "on-cloudboom-strike-lightspray", label: "original LightSpray Cloudboom Strike" };

  const compareLink = ({ slug, other }: (typeof comparisons)[number]) => (
    <Link key={slug} className="chip" href={`/shoes/compare/${slug}`} prefetch={false}>
      vs {displayName(other)}
    </Link>
  );

  const pageUrl = `${SITE_URL}/shoes/${shoe.id}`;

  // A catalog price or a retailer search is not a seller offer. Use a
  // product snippet only when the linked model page backs this price.
  const direct = source?.purchase && source.source && shoe.price === (id === "on-cloudboom-strike-lightspray" ? 330 : 310);
  const jsonLd =
    direct && shoe.imageUrl
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: title,
          url: pageUrl,
          brand: { "@type": "Brand", name: shoe.brand },
          description: shoe.description || `${title} running shoe`,
          image: shoe.imageUrl,
          offers: {
            "@type": "Offer",
            price: shoe.price,
            priceCurrency: "USD",
            seller: { "@type": "Organization", name: shoe.brand },
            url: source.source
          }
        }
      : {
          "@context": "https://schema.org",
          "@type": "ItemPage",
          name: title,
          url: pageUrl,
          image: shoe.imageUrl,
          description: shoe.description,
          ...(source?.source ? { citation: source.source } : {})
        };

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Shoe Database", item: `${SITE_URL}/shoes` },
      { "@type": "ListItem", position: 3, name: title },
    ],
  };

  const forefoot = shoeSpecs(id)?.forefoot;
  const xray = xrayModel({ ...shoe, name: title });
  const specs: Array<{ label: string; value: string | number | null; unit?: string }> = [
    ...(shoeSpecs(id)?.only === "women" ? [] : [{ label: "Weight (M)", value: shoe.weightMens || null, unit: "oz" }]),
    { label: "Weight (W)", value: shoe.weightWomens || null, unit: "oz" },
    { label: "Drop", value: shoe.drop ?? null, unit: "mm" },
    { label: "Heel stack", value: shoe.stack || null, unit: "mm" },
    ...(forefoot ? [{ label: "Forefoot stack", value: forefoot, unit: "mm" }] : []),
    {
      label: "Released",
      value: shoe.releaseDate
        ? new Date(`${shoe.releaseDate}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
        : shoe.releaseYear ?? null
    }
  ];
  const meters = [
    { label: "Cushion", value: CUSHION_METER[shoe.cushion] ?? 60, text: CUSHION_LABEL[shoe.cushion] ?? prettyLabel(shoe.cushion) },
    { label: "Support", value: SUPPORT_METER[shoe.stability] ?? 20, text: SUPPORT_LABEL[shoe.stability] ?? prettyLabel(shoe.stability) },
    ...(shoe.weightMens
      ? [{ label: "Weight", value: weightMeter(shoe.weightMens), text: shoe.weightMens <= 8 ? "Light" : shoe.weightMens <= 10 ? "Average" : "Heavy" }]
      : [])
  ];

  return (
    <div>
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbs} />

      <section className="container shoe-detail-top">
        <div className="shoe-detail-photo">
          {shoe.imageUrl ? (
            <img src={shoe.imageUrl} alt={`${title} running shoe, side view`} width={900} height={600} fetchPriority="high" />
          ) : (
            <span className="bib-photo-fallback">{shoe.brand}</span>
          )}
          {xray ? <XrayLauncher model={xrayPage(xray)} /> : null}
        </div>
        <div className="shoe-detail-head">
          <nav className="shoe-detail-crumbs" aria-label="Breadcrumb">
            <Link href="/shoes" prefetch={false}>All shoes</Link>
            <Link href={`/shoes?brand=${encodeURIComponent(shoe.brand)}`} prefetch={false}>{shoe.brand}</Link>
          </nav>
          <h1>{title}</h1>
          <div className="shoe-detail-tags">
            {shoeSpecs(id)?.only === "women" ? <span className="tag">Women&rsquo;s sizes only</span> : null}
            {shoe.usageTypes.map((usage) => (
              <span key={usage} className="tag">
                {USE_LABEL[usage] ?? prettyLabel(usage)}
              </span>
            ))}
            <span className="tag">{CUSHION_LABEL[shoe.cushion] ?? prettyLabel(shoe.cushion)}</span>
            <span className="tag">{SUPPORT_LABEL[shoe.stability] ?? prettyLabel(shoe.stability)}</span>
          </div>
          <div className="shoe-detail-price">
            <span className="clock">
              {shoe.price ? `$${shoe.price}` : "Price varies"}
              {shoe.price ? <small>list price</small> : null}
            </span>
            <a className="btn btn-sm btn-primary" href="#shop">See stores</a>
            <SaveButton id={shoe.id} name={title} />
          </div>
          {newer ? (
            <p className="version-note">
              A newer version is out: the{" "}
              <Link className="text-link" href={`/shoes/${newer.id}`}>
                {displayName(newer)}
              </Link>
              {womenOnly(newer.id) && !womenOnly(shoe.id) ? ", in women\u2019s sizes only" : ""}.{" "}
              {newerCompare ? (
                <Link className="text-link" href={`/shoes/compare/${newerCompare.slug}`}>
                  See what changed →
                </Link>
              ) : null}
            </p>
          ) : null}
          {next && !newer ? (
            <p className="version-note">
              The next one, the{" "}
              <Link className="text-link" href={`/shoes/${next.id}`}>
                {next.name}
              </Link>
              , {dueText(next)}.
            </p>
          ) : null}
          {shoe.description ? <p className="shoe-detail-verdict">{shoe.description}</p> : null}
          <div className="spec-strip">
            {specs.map((spec) => (
              <span key={spec.label} className="split">
                <small>{spec.label}</small>
                <span>
                  <b>{spec.value ?? "n/a"}</b>
                  {spec.value !== null && spec.unit ? ` ${spec.unit}` : ""}
                </span>
              </span>
            ))}
          </div>
          {waterproof ? (
            <p className="version-note">
              Also made in a waterproof version: the{" "}
              <a className="text-link" href={waterproof.source} target="_blank" rel="noopener">{waterproof.name}</a>.
            </p>
          ) : null}
        </div>
      </section>

      {xray ? <ShoeCutaway model={xray} standing={xrayStanding(shoe, catalog)} /> : null}

      {previous ? (
        <WhatChanged
          older={previous}
          newer={catalog.find((item) => item.id === shoe.id) ?? previous}
          compare={`/shoes/compare/${pairSlug(previous.id, shoe.id)}`}
        />
      ) : null}

      {source?.purchase && (
        <section className="container shoe-section">
          <h2>How to buy the {title}</h2>
          <p>{source.purchase}</p>
          <Link className="text-link" href={`/shoes/${otherLightSpray.id}`}>See the {otherLightSpray.label} →</Link>
        </section>
      )}
      <section className="container shoe-detail-grid">
        <div className="panel">
          <h2 className="eyebrow">Fit and ratings</h2>
          <div className="meter-list">
            {meters.map((meter) => (
              <div key={meter.label} className="meter">
                <span>{meter.label}</span>
                <span className="meter-track" aria-hidden="true">
                  <span className="meter-fill" style={{ width: `${meter.value}%` }} />
                </span>
                <small>{meter.text}</small>
              </div>
            ))}
          </div>
          <p className="brand-sub">
            Toe box: {prettyLabel(shoe.toeBox).toLowerCase()}. Cushion, support and toe box are{" "}
            <Link className="text-link" href="/methodology#ratings">our own ratings</Link>, not measurements.
          </p>
          {wide && widths ? (
            <p className="fit-widths">
              <strong>Wide sizes</strong> {wideText(wide)}. Seen on{" "}
              <a className="text-link" href={widths.url} target="_blank" rel="noopener">{sourceSite(widths.url)}</a> in {monthYearOf(widths.read)}.
            </p>
          ) : null}
        </div>
        <div className="panel" id="shop">
          <BuyLinks id={shoe.id} name={title} brand={shoe.brand} from="shoe" />
          {newer ? <p className="brand-sub">Stores often charge less than list price for an older version.</p> : null}
        </div>
        {shoe.pros.length ? (
          <div className="panel goodbad good">
            <h2>Good</h2>
            <ul>
              {shoe.pros.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {shoe.cons.length ? (
          <div className="panel goodbad bad">
            <h2>Not so good</h2>
            <ul>
              {shoe.cons.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {(source?.sample || source?.note) && (
        <section className="container shoe-section prose-block">
          <h2>{source.note ? "Fit and specs" : "About the weight"}</h2>
          {source.note && <p>{source.note}</p>}
          {source.sample && <p>{shoe.brand} lists {shoe.weightMens} oz for a {source.sample} shoe. Weight varies by size.</p>}
          {source.reference && <p><a href={source.reference.url}>{source.reference.label}</a></p>}
        </section>
      )}

      <FullSpecs
        id={shoe.id}
        stack={shoe.stack}
        drop={shoe.drop}
        weightMens={shoe.weightMens}
        weightWomens={shoe.weightWomens}
        price={shoe.price}
        released={shoe.releaseDate}
      />

      <section className="container shoe-section" data-block="shoe_compare">
        <h2>Compare it</h2>
        {featured && (
          <p><Link className="text-link" href={`/shoes/compare/${featured.slug}`} prefetch={false}>
            {comparisonNotes.get(featured.slug)?.question} Compare with the {displayName(featured.other)} →
          </Link></p>
        )}
        <div className="compare-links">
          {comparisons.slice(0, 8).map(compareLink)}
          <Link className="chip" href={`/shoes/compare?a=${shoe.id}`} rel="nofollow" prefetch={false}>
            Pick any shoe →
          </Link>
        </div>
        {comparisons.length > 8 && (
          <details className="fineprint">
            <summary>See {comparisons.length - 8} more comparisons</summary>
            <div className="compare-links">{comparisons.slice(8).map(compareLink)}</div>
          </details>
        )}
        {brandList && (
          <p><Link className="text-link" href={`/shoes/best/${brandList.slug}`}>Best {shoe.brand} running shoes →</Link></p>
        )}
      </section>

      {alternatives.length ? (
        <section className="container shoe-section" data-block="shoe_similar">
          <div className="section-head">
            <h2>Similar shoes</h2>
            <Link className="btn btn-sm" href={`/shoes?use=${shoe.usageTypes[0] ?? ""}`} prefetch={false}>
              More like this
            </Link>
          </div>
          <div className="bib-grid">
            {alternatives.map((alt) => (
              <ShoeBib key={alt.id} shoe={shoeToCard(alt)} badge={alt === cheaper ? `$${shoe.price - alt.price} less` : undefined} />
            ))}
          </div>
        </section>
      ) : null}

      {shoe.brand === "Brooks" && <BrooksComparisons />}

      <FinderNudge heading="Not sure this is the one?" run={shoe.usageTypes[0]} />

      {shoe.productUrl ? (
        <section className="container shoe-section">
          <a className="btn btn-ghost" href={shoe.productUrl} target="_blank" rel="noopener noreferrer">
            View on {shoe.brand} website
          </a>
        </section>
      ) : null}
      <section className="container shoe-section">
        <SourceNote about={title} />
      </section>
    </div>
  );
}
