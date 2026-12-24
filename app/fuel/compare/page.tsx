import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { TYPE_PLURAL, comparePairs, getFuelProducts } from "@/lib/content/fuel";
import { isPlannable, type FuelType } from "@/lib/fueling";
import { Crumbs, FuelJsonLd } from "../_ui/fuel-ui";
import ComparePicker from "../_ui/compare-picker";
import s from "../fuel.module.css";

export const revalidate = 86400;

export const metadata: Metadata = pageMetadata({
  title: "Compare Energy Gels, Chews and Drink Mixes Side by Side",
  description:
    "Pick any two running fuels and see price per 25g of carbs, carbs, caffeine, sodium and how many each takes for a half or a marathon.",
  path: "/fuel/compare"
});

const crumbs = [
  { name: "Home", path: "/" },
  { name: "Race fuel", path: "/fuel" },
  { name: "Compare", path: "/fuel/compare" }
];

const KINDS: FuelType[] = ["gel", "chew", "drink", "bar"];
const heading = (type: FuelType) => TYPE_PLURAL[type].charAt(0).toUpperCase() + TYPE_PLURAL[type].slice(1);

export default async function CompareHubPage() {
  const products = await getFuelProducts();
  const fuel = products.filter(isPlannable);
  const pairs = Array.from(comparePairs(products), ([slug, [a, b]]) => ({ slug, a, b }));

  return (
    <>
      <FuelJsonLd crumbs={crumbs} />
      <section className={`page-hero ${s.planHero}`}>
        <div className="container">
          <Crumbs crumbs={crumbs} />
          <h1>Compare race fuel</h1>
          <p className="page-hero-sub">Price per 25g of carbs, carbs, caffeine and how many your race takes, side by side.</p>
          <ComparePicker
            groups={KINDS.map((type) => ({
              label: heading(type),
              options: fuel.filter((p) => p.type === type).map(({ key, display }) => ({ key, display }))
            })).filter(({ options }) => options.length)}
          />
        </div>
      </section>

      {KINDS.map((type) => {
        // Both products in a pair are the same kind, and each pair is listed once.
        const brands = new Map<string, typeof pairs>();
        for (const pair of pairs) {
          if (pair.a.type === type) brands.set(pair.a.brand, [...(brands.get(pair.a.brand) ?? []), pair]);
        }
        if (!brands.size) return null;
        return (
          <section key={type} className={`container ${s.block}`}>
            <div className="section-head">
              <h2>{heading(type)}</h2>
            </div>
            {type === "gel" ? <p className={s.muted}>Each pair is listed under one of its two brands. To go straight to a pair, pick both above.</p> : null}
            <div className={s.pairBrands}>
              {Array.from(brands)
                .sort(([x], [y]) => x.localeCompare(y))
                .map(([brand, list]) => (
                  <details key={brand} className="fineprint">
                    <summary>
                      {brand} ({list.length})
                    </summary>
                    <ul className={s.directory}>
                      {list
                        .sort((x, y) => x.a.display.localeCompare(y.a.display) || x.b.display.localeCompare(y.b.display))
                        .map(({ slug, a, b }) => (
                          <li key={slug}>
                            <Link prefetch={false} href={`/fuel/compare/${slug}`}>
                              {a.display} vs {b.display}
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </details>
                ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
