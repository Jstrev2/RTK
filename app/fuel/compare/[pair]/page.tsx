import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { TYPE_LABEL, comparePairs, findProduct, getFuelProducts, pairSlug, pairsFor, parsePairSlug, servingsFor } from "@/lib/content/fuel";
import { clearGaps, compareLead, costPer25 } from "@/lib/content/fuel-compare";
import { CAFFEINE_MAX, isPlannable, unitFor, type FuelProduct } from "@/lib/fueling";
import { Crumbs, FuelJsonLd } from "../../_ui/fuel-ui";
import FuelPhoto from "../../_ui/fuel-photo";
import s from "../../fuel.module.css";

export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams(): Promise<{ pair: string }[]> {
  return [];
}

type Params = { params: Promise<{ pair: string }> };

const load = async (slug: string) => {
  const parsed = parsePairSlug(slug);
  if (!parsed || parsed.a === parsed.b) return { status: "missing" as const };
  const products = await getFuelProducts();
  const a = findProduct(products, parsed.a);
  const b = findProduct(products, parsed.b);
  if (a && b) return { status: "ok" as const, a, b, products, canonical: pairSlug(a.key, b.key) };
  // One side left the catalog: send the page to the one still sold.
  const survivor = a ?? b;
  return survivor ? { status: "moved" as const, to: `/fuel/gels/${survivor.key}` } : { status: "missing" as const };
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { pair } = await params;
  const found = await load(pair);
  if (found.status !== "ok") return { title: "Comparison not found" };
  const { a, b, products, canonical } = found;
  return {
    ...pageMetadata({
      title: `${a.display} vs ${b.display}: Carbs, Caffeine, Sodium`,
      description: `${a.display} (${a.carbs}g carbs, ${a.caffeineMg}mg caffeine, ${a.sodiumMg}mg sodium) against ${b.display} (${b.carbs}g, ${b.caffeineMg}mg, ${b.sodiumMg}mg), with price per 25g of carbs and how many each takes for a marathon.`,
      path: `/fuel/compare/${canonical}`
    }),
    // Any two products work here (the picker makes them), but only the
    // published pairs belong in search.
    ...(comparePairs(products).has(canonical) ? {} : { robots: { index: false, follow: true } })
  };
}

const countText = (item: FuelProduct, n: number | null) => (n == null ? `Over ${CAFFEINE_MAX}mg caffeine` : `${n} ${unitFor(item.type, n)}`);

type Stat = { label: string; get: (p: FuelProduct) => number | undefined; unit: string; gap?: "cheaper" | "bigger"; money?: boolean };

// What decides it comes first.
const STATS: Stat[] = [
  { label: "Cost per 25g carbs", get: costPer25, unit: "", gap: "cheaper", money: true },
  { label: "Carbs", get: (p) => p.carbs, unit: "g", gap: "bigger" },
  { label: "Caffeine", get: (p) => p.caffeineMg, unit: "mg" },
  { label: "Sodium", get: (p) => p.sodiumMg, unit: "mg" },
  { label: "Calories", get: (p) => p.calories, unit: "kcal" },
  { label: "Price each", get: (p) => p.priceUsd, unit: "", money: true }
];

export default async function ComparePage({ params }: Params) {
  const { pair } = await params;
  const found = await load(pair);
  if (found.status === "moved") permanentRedirect(found.to);
  if (found.status !== "ok") notFound();
  const { a, b, products, canonical } = found;
  if (canonical !== pair) permanentRedirect(`/fuel/compare/${canonical}`);

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Race fuel", path: "/fuel" },
    { name: "Compare", path: "/fuel/compare" },
    { name: `${a.display} vs ${b.display}`, path: `/fuel/compare/${canonical}` }
  ];
  const races = [
    { slug: "half-marathon", minutes: 120, label: "Half 2:00" },
    { slug: "marathon", minutes: 240, label: "Marathon 4:00" }
  ];
  const gaps = clearGaps(a, b);
  const overLimit =
    isPlannable(a) && isPlannable(b) && races.some(({ slug, minutes }) => [a, b].some((p) => servingsFor(p, slug, minutes) === null));
  const siblings = [a, b]
    .map((p) => ({ product: p, pairs: pairsFor(p, products).filter(({ slug }) => slug !== canonical) }))
    .filter(({ pairs }) => pairs.length);

  return (
    <>
      <FuelJsonLd crumbs={crumbs} />
      <section className={`page-hero ${s.planHero}`}>
        <div className="container">
          <Crumbs crumbs={crumbs} />
          <h1 className={s.compareTitle}>
            {a.display} <span className={s.vs}>vs</span> {b.display}
          </h1>
          <p className="page-hero-sub">{compareLead(a, b)}</p>
        </div>
      </section>

      <section className={`container ${s.block}`}>
        <div className={s.compare}>
          {[a, b].map((p) => (
            <Link key={p.key} href={`/fuel/gels/${p.key}`} className={s.compareSide}>
              <span className={s.comparePhoto}>
                <FuelPhoto product={p} size="full" eager className={s.fill} />
              </span>
              <span className="bib-meta">
                {p.brand} · {TYPE_LABEL[p.type]}
              </span>
              <b className="bib-title">{p.name}</b>
            </Link>
          ))}
          {STATS.map((stat) => {
            const [va, vb] = [stat.get(a), stat.get(b)];
            if (va == null && vb == null) return null;
            const winner = stat.gap ? gaps[stat.gap] : null;
            const cell = (v: number | undefined, side: "a" | "b") => (
              <span className={`split ${s.compareCell} ${winner === side ? s.win : ""}`}>
                <b>{v == null ? "-" : stat.money ? `$${v.toFixed(2)}` : v}</b>
                {v == null || stat.money ? "" : stat.unit}
              </span>
            );
            return (
              <div key={stat.label} className={s.compareRow}>
                {cell(va, "a")}
                <span className={s.compareLabel}>{stat.label}</span>
                {cell(vb, "b")}
              </div>
            );
          })}
          {isPlannable(a) && isPlannable(b)
            ? races.map((race) => {
                const [na, nb] = [servingsFor(a, race.slug, race.minutes), servingsFor(b, race.slug, race.minutes)];
                const countLink = (item: FuelProduct, n: number | null) => (
                  <Link prefetch={false}
                    className={`split ${s.compareCell}`}
                    href={`/tools/fueling?race=${race.slug}&t=${race.minutes}&p=${item.key}`}
                    aria-label={`${countText(item, n)}: ${item.display}, ${race.label}. Open plan`}>
                    {n == null ? <strong>{countText(item, n)}</strong> : <><b>{n}</b> {unitFor(item.type, n)}</>}
                  </Link>
                );
                return (
                  <div key={race.slug} className={s.compareRow}>
                    {countLink(a, na)}
                    <span className={s.compareLabel}>{race.label}</span>
                    {countLink(b, nb)}
                  </div>
                );
              })
            : null}
        </div>
        <div className="prose-block">
          <h2>Compare equal amounts of carbs</h2>
          <p>
            One serving of {a.display} is {a.servingSize || "one labeled portion"} ({a.carbs}g carbs).
            For {b.display} it’s {b.servingSize || "one labeled portion"} ({b.carbs}g carbs).
            The 25g row divides each price by the carbs per serving and multiplies by 25.
            It’s a price comparison, not a serving suggestion.
          </p>
          {isPlannable(a) && isPlannable(b) && (
            <p>Tap a race count for the full schedule with that product. Packing lists add a spare from three up.</p>
          )}
          {(a.caffeineMg > 0 || b.caffeineMg > 0) && (
            <p>
              Check the caffeine in your specific flavor.
              {overLimit
                ? ` “Over ${CAFFEINE_MAX}mg caffeine” means that using only this product adds up to more than our planning limit, so mix in one without caffeine.`
                : ""}
            </p>
          )}
        </div>
        <details className="fineprint">
          <summary>How this is worked out</summary>
          <p>
            Label numbers per serving from each brand&apos;s page. Counts use the standard Fuel Finder setting and exclude
            spares. A highlight marks a clear gap: at least 20% on cost per 25g, or at least 5g and 15% on carbs a serving.
          </p>
        </details>
        <div className={s.lists}>
          {siblings.map(({ product, pairs }) => (
            <Fragment key={product.key}>
              <span className="eyebrow">{product.display} against</span>
              <div className="chips">
                {pairs.map(({ slug, other }) => (
                  <Link key={slug} className="chip" prefetch={false} href={`/fuel/compare/${slug}`}>
                    {other.display}
                  </Link>
                ))}
              </div>
            </Fragment>
          ))}
          <Link className="text-link" href="/fuel/compare">Compare any two products</Link>
        </div>
      </section>
    </>
  );
}
