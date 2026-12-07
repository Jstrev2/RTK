import Link from "next/link";
import JsonLd from "@/components/json-ld";
import { SITE_URL } from "@/lib/seo";
import type { FuelProduct } from "@/lib/fueling";
import s from "../fuel.module.css";

export type Crumb = { name: string; path?: string };

/** Breadcrumb JSON-LD (and Product JSON-LD when given). */
export function FuelJsonLd({ crumbs, product }: { crumbs: Crumb[]; product?: FuelProduct }) {
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        ...(crumb.path ? { item: `${SITE_URL}${crumb.path}` } : {})
      }))
    }
  ];
  // Google accepts a Product only with an offer, review or rating, and an
  // offer needs an image. The offer is the per-serving price shown on the page
  // ("$2.00 each"); a product without a price or photo gets breadcrumbs only.
  // Schema.org has no nutrition property on Product, so the numbers stay in
  // the page text.
  if (product && product.priceUsd != null && product.imageUrl) {
    graph.push({
      "@type": "Product",
      name: product.display,
      brand: { "@type": "Brand", name: product.brand },
      image: product.imageUrl,
      offers: {
        "@type": "Offer",
        price: product.priceUsd.toFixed(2),
        priceCurrency: "USD",
        ...(product.productUrl ? { url: product.productUrl } : {})
      }
    });
  }
  return <JsonLd data={{ "@context": "https://schema.org", "@graph": graph }} />;
}

export function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav className={s.crumbs} aria-label="Breadcrumb">
      {crumbs.map((crumb, index) => (
        <span key={crumb.name}>
          {crumb.path && index < crumbs.length - 1 ? <Link href={crumb.path}>{crumb.name}</Link> : crumb.name}
          {index < crumbs.length - 1 ? " / " : ""}
        </span>
      ))}
    </nav>
  );
}
