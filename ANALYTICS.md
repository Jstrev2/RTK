# Website traffic (GA4)

Configured October 27, 2026 for basic traffic reporting.

- Account: Naper Solutions In-House Accounts (`35494500`).
- Property: Runner Toolkit (`561097293`). Reporting timezone: America/Chicago; currency: USD.
- [Open Analytics](https://analytics.google.com/analytics/web/#/a35494500p561097293/reports/intelligenthome).
- Web stream: Runner Toolkit website (`16216735244`), https://runnertoolkit.com.
- Measurement ID: `G-9JT3GV1LZG` (public identifier, not a secret).
- `components/google-analytics.tsx` is included once in the root layout.
- Tracks initial page views and Next.js route changes. GA4 supplies standard
  visitor/session metrics. No custom goals, conversions or form events.
- Enhanced measurement is **off** in the web stream; `send_page_view: false`
  disables the automatic initial view. Keep both settings to avoid duplicate
  page views alongside the component's explicit route events.
- Only the production domain (and www alias) loads GA4. Local and Vercel
  preview URLs do not send traffic.
- Query strings and URL fragments are omitted; the initial external referrer
  is reduced to its origin. No account IDs or tool inputs are sent. Google
  signals and advertising personalization are disabled in the tag.
- Existing Vercel Analytics is independent and remains available.

## Events (added November 2026)

`lib/analytics.ts` `trackEvent()` sends anonymous events to GA4 and Vercel
Analytics. No tool inputs are ever attached (no injury, symptoms, mileage or
email).

| Event | Fires when |
| ----- | ---------- |
| `rescue_verdict` | someone runs the injury calculator |
| `generate_lead` (`source`: `rescue` or `newsletter`) | an email is captured |
| `share` | the "copy a link to this verdict" button is used |
| `buy_link_click` (`retailer`, `shoe`, `brand`) | a retailer link is clicked |

In GA4, Admin > Events lets you star `generate_lead` and `rescue_verdict` as
key events so they show up as conversions.

## Bots

The first two weeks of data were about 90% automated traffic (one crawler in
Singapore, zero engagement). The tag skips browsers that report
`navigator.webdriver`, but that crawler hid it and kept coming: on December 7,
2026 it was 1,954 of 2,591 GA4 users in 28 days (75%) with one engaged
session. It was a Tencent Cloud Singapore scraper (AS132203, rotating
43.172-43.173.x.x IPs, fake Chrome user agents, one TLS fingerprint
`t13d131100_f57a46bbacb6_f50d94e863eb`), about 4,600 requests a day.

### Vercel Firewall (project `fun-run`, set December 7, 2026)

Bots are stopped at Vercel's edge, before the page or the GA4 tag loads.
Dashboard: Vercel > fun-run > Firewall (Bot Management shows the split).

| Setting | What it does |
| ------- | ------------ |
| Bot Protection: **Challenge** | Non-browser clients and fake browsers get a JavaScript check (curl sees HTTP 429). Verified bots skip it: Googlebot, Bingbot, OAI-SearchBot, PerplexityBot, Applebot, Meta. |
| AI Bots: **Allow** | Kept open on purpose: ChatGPT and Perplexity search send visitors. |
| Rule "Scheduled jobs skip bot checks": **Bypass** | `/api/cron/*` and `/api/guides/sync` (the Vercel scheduler and the build step's curl). Both routes check auth and throttle themselves. Any new server-to-server route goes in this rule, or it gets challenged. |
| Rule "Block Tencent Cloud scraper": **Deny** | AS132203. |

Before the change, Vercel counted 84% of requests as bots: 42% verified
crawlers, 29% unknown scrapers and headless browsers. No Cloudflare in front:
Vercel's Bot Protection does not work behind a reverse proxy. GA4 history
can't be cleaned; for dates before December 7, 2026, exclude Singapore and
China in a comparison.

## Search Console and IndexNow

- Google Search Console: URL-prefix property `https://runnertoolkit.com/`,
  verified by the file `public/google280c128eef2df7c4.html` (keep it).
- IndexNow (Bing and the engines that share its index): key file
  `public/eaaceb07ebc326c7a6d2ae8549fd9d11.txt`. The daily cron submits shoe
  pages that changed; `node scripts/indexnow-submit.mjs` resubmits the whole
  sitemap after a big content change.

Use GA4 Reports > Realtime to check current visits, and the traffic reports
for visitors, sessions and page views over a chosen date range. Collection
starts at installation; earlier traffic cannot be recovered by this tag.
