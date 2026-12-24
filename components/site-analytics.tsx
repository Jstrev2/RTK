"use client";

import { useEffect } from "react";
import { Analytics } from "@vercel/analytics/next";
import { trackEvent } from "@/lib/analytics";

// A URL can contain a search, a plan, a playlist or an OAuth callback.
// Only the path belongs in reporting, for both page views and events.
export default function SiteAnalytics() {
  // Which block sends people to a second page: mark it with data-block.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href^="/"]') : null;
      const block = link?.closest<HTMLElement>("[data-block]")?.dataset.block;
      if (block) trackEvent("next_step", { block });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return <Analytics beforeSend={event => {
    if (navigator.webdriver) return null;
    return { ...event, url: event.url.split(/[?#]/, 1)[0] };
  }} />;
}
