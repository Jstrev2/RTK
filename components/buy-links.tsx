"use client";

import { trackEvent } from "@/lib/analytics";
import { getRetailerLinks } from "@/lib/affiliate";

type Props = {
  name: string;
  brand: string;
  compact?: boolean;
  brandUrl?: string;
};

export default function BuyLinks({ name, brand, compact, brandUrl }: Props) {
  const links = getRetailerLinks({ name, brand });
  if (brandUrl) {
    links.unshift({ retailer: "brand", label: brand, url: brandUrl, affiliated: false });
  }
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
            rel={link.retailer === "brand" ? "noopener noreferrer" : "sponsored noopener noreferrer"}
            onClick={() => trackClick(link.retailer)}
          >
            {link.label}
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
            rel={link.retailer === "brand" ? "noopener noreferrer" : "sponsored noopener noreferrer"}
            onClick={() => trackClick(link.retailer)}
          >
            {link.retailer === "brand" ? `Check sizes at ${brand}` : `Search ${link.label}`}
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
