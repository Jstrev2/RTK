import Link from "next/link";
import JsonLd from "@/components/json-ld";
import { CHARTS } from "@/lib/content/pace-chart";
import { SITE_URL } from "@/lib/seo";
import s from "./pace-chart.module.css";

export type Crumb = { name: string; path: string };

export function ChartCrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: crumbs.map((crumb, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: crumb.name,
            item: `${SITE_URL}${crumb.path}`
          }))
        }}
      />
      <nav className={s.crumbs} aria-label="Breadcrumb">
        {crumbs.slice(0, -1).map((crumb) => (
          <Link key={crumb.path} href={crumb.path}>
            {crumb.name}
          </Link>
        ))}
        <span>{crumbs[crumbs.length - 1].name}</span>
      </nav>
    </>
  );
}

/** Links between the charts; the one on screen is marked. */
export function ChartNav({ current }: { current: string | null }) {
  const items = [
    { path: "/pace-chart", label: "Every pace" },
    ...CHARTS.map((chart) => ({ path: `/pace-chart/${chart.race.slug}`, label: chart.name })),
    { path: "/pace-chart/treadmill", label: "Treadmill" }
  ];
  return (
    <nav className={`chips ${s.jump}`} aria-label="Pace charts">
      {items.map((item) => (
        <Link
          key={item.path}
          className="chip"
          href={item.path}
          aria-current={item.path === current ? "page" : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
