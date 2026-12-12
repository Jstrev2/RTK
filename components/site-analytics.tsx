"use client";

import { Analytics } from "@vercel/analytics/next";

// A URL can contain a search, a plan, a playlist or an OAuth callback.
// Only the path belongs in reporting, for both page views and events.
export default function SiteAnalytics() {
  return <Analytics beforeSend={event => {
    if (navigator.webdriver) return null;
    return { ...event, url: event.url.split(/[?#]/, 1)[0] };
  }} />;
}
