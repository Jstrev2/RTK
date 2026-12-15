"use client";

import { trackEvent } from "@/lib/analytics";
import { getRetailerLinks } from "@/lib/affiliate";

type Props = {
  name: string;
  brand: string;
  compact?: boolean;
  brandUrl?: string;
  womenUrl?: string;
  shopLabel?: string;
  wideOption?: boolean;
};

export default function BuyLinks({ name, brand, compact, brandUrl, womenUrl, shopLabel, wideOption }: Props) {
  const links = getRetailerLinks({ name, brand });
  if (wideOption && !shopLabel) {
    const wide = getRetailerLinks({ name: name + " Wide", brand }).find(link => link.retailer === "running_warehouse");
    if (wide) links.unshift({ ...wide, retailer: "running_warehouse_wide", label: "Wide at Running Warehouse" });
  }
  const direct = [
    ...(brandUrl ? [{ retailer: "brand", label: (shopLabel || brand) + (womenUrl ? " · Men" : ""), url: brandUrl, affiliated: false }] : []),
    ...(womenUrl ? [{ retailer: "brand_women", label: (shopLabel || brand) + " · Women", url: womenUrl, affiliated: false }] : [])
  ];
  links.unshift(...direct);
  const trackClick = (retailer: string) => {
    trackEvent("buy_link_click", { retailer, shoe: name, brand });
  };

  if (compact) {
    return (
      <div className="buy-links-compact">
        {links.slice(0, 2).map((link) => (
          <a
            key={link.retailer}
            className="btn btn-xs btn-secondary"
            href={link.url}
            target="_blank"
            rel={direct.includes(link) ? "noopener noreferrer" : "sponsored noopener noreferrer"}
            onClick={() => trackClick(link.retailer)}
          >
            {direct.includes(link) ? link.label : `Search ${link.label}`}
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="stack">
      <strong>Shop this shoe</strong>
      <div className="tag-grid">
        {links.map((link) => (
          <a
            key={link.retailer}
            className="btn btn-secondary"
            href={link.url}
            target="_blank"
            rel={direct.includes(link) ? "noopener noreferrer" : "sponsored noopener noreferrer"}
            onClick={() => trackClick(link.retailer)}
          >
            {direct.includes(link) ? `Check sizes at ${link.label}` : `Search ${link.label}`}
          </a>
        ))}
      </div>
      <p className="brand-sub">
        Runner Toolkit may earn a commission when you buy through these links.
        It never affects the price you pay or which shoes we recommend.
      </p>
    </div>
  );
}
