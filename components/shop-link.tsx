"use client";

import type { ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";
import type { ShopLinkData } from "@/lib/store-links";

/** One store button. Reports the store, the shoe and whether it opens the shoe or a search. */
export default function ShopLink({ link, shoe, brand, from, className, children }: { link: ShopLinkData; shoe: string; brand: string; from: string; className: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={link.url}
      target="_blank"
      rel={link.affiliated || !link.exact ? "sponsored noopener noreferrer" : "noopener noreferrer"}
      onClick={() => trackEvent("buy_link_click", { retailer: link.retailer, shoe, brand, link: link.exact ? "exact" : "search", from })}
    >
      {children}
    </a>
  );
}
