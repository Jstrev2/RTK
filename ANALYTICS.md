# Website traffic (GA4)

Configured October 27, 2026 for basic traffic reporting.

- Account: Naper Solutions In-House Accounts (`35494500`).
- Property: Runner Toolkit (`561097293`). Reporting timezone: America/Chicago; currency: USD.
- [Open Analytics](https://analytics.google.com/analytics/web/#/a35494500p561097293/reports/intelligenthome).
- Web stream: Runner Toolkit website (`16216735244`), https://runnertoolkit.com.
- Measurement ID: `G-9JT3GV1LZG` (public identifier, not a secret).
- `components/google-analytics.tsx` is included once in the root layout.
- Tracks initial page views and Next.js route changes. GA4 supplies standard
  visitor/session metrics. Sign-ups and retailer clicks are marked as key events.
- Enhanced measurement is **off** in the web stream; `send_page_view: false`
  disables the automatic initial view. Keep both settings to avoid duplicate
  page views alongside the component's explicit route events.
- Only the production domain (and www alias) loads GA4. Local and Vercel
  preview URLs do not send traffic.
- Query strings and URL fragments are omitted; the initial external referrer
  is reduced to its origin. No account IDs or tool inputs are sent. Google
  signals and advertising personalization are disabled in the tag.
- Existing Vercel Analytics is independent and remains available.

## Outcomes tracked from the December release

Report the number of users as well as event counts. A runner can copy a link several times. The runner’s selections, query, time, distance, stride, playlist, URL parameters and fragments are excluded from event payloads. The Vercel client strips the query and fragment before sending events.

| Event | Meaning |
| --- | --- |
| `site_search_complete` | A submitted search or a selected autocomplete result. No keystrokes or search text. |
| `shoe_finder_result`, `shoe_finder_empty` | First completed choice set and each transition between matches and no matches. |
| `shoe_finder_budget_raise` | The runner chose a higher cap. The amount stays private. |
| `boston_plan_open` | A click from the Boston calculator to a pace band. No age, division, course, buffer or target is sent. |
| `pace_calculated` | First valid edited result after 650 ms without another change. |
| `race_plan_saved`, `race_plan_reopened` | A successful local save or a click on a saved plan. |
| `race_plan_share` | The plan link was successfully copied. |
| `pace_band_print` | A request to open the print dialog from pace or fuel. A printout cannot be confirmed. |
| `race_plan_fuel`, `race_plan_music` | A click to open the prefilled tool. |
| `fuel_product_select`, `fuel_list_copy` | Product selection or successful copy of a packing list. |
| `fuel_plan_built`, `music_mix_built` | First changed, valid result after 650 ms on the tool. Initial loads and prefilled results are excluded. No inputs are sent. |
| `outfit_adjusted` | First adjustment on a clothing calculator visit. |
| `music_mix_share`, `music_mix_open` | Successful copy of a playlist link or loading a shared mix with at least one available track. |
| `music_spotify_start`, `music_spotify_saved`, `music_spotify_failed` | Export started, tracks actually added or a failed callback. An empty playlist counts as failed. |
| `music_weekly_mix` | "This week's mix" opened. |
| `music_copy`, `music_preview`, `music_swap`, `music_stride_set`, `music_add_song` | Related interactions, separate from confirmed Spotify saves. |
| `sign_up`, `generate_lead` | A sign-up or a newsletter submission. |
| `buy_link_click` | Retailer click. No purchase is inferred. `link` says whether it opened the shoe's own page (`exact`) or a store search (`search`); `from` is the page type. |
| `next_step` | A click on a link inside a marked block (`data-block`), for example `compare_more`, `shoe_similar` or `finder_nudge`. Shows whether a visitor goes on to a second page. |
| `shoe_compare_pick` | Two shoes picked on `/shoes/compare`. |
| `xray_shown` | The "View in 3D" button came on screen on a shoe page that has one. |
| `xray_open` | The 3D view drew its first picture. `xray_shown` without it is someone who didn't tap, or whose 3D never came. |
| `xray_mode` | First use of a view: `mode` is `whole`, `explode` or `cut`. The view it opens in isn't counted until someone picks it. |
| `xray_fallback` | The flat drawing was shown instead: `reason` is `webgl` (this browser gives us no 3D), `load` (the code or the colors didn't arrive, or our own code failed) or `lost` (it stopped halfway). |

## Shoe X-Ray: what to look at after 30 days

Each `xray_` event is sent once per shoe until the site is loaded afresh, however often it is opened. A reload can send it again, so always count users, never events. No shoe name, address or personal detail is added. In GA4, mark `mode` and `reason` as event-scoped custom dimensions first; they only fill from that day on.

1. **Do people open it?** Explore, free form, last 30 full days, users by event name: users with `xray_open` divided by users with `xray_shown`. Both are people, not taps. `xray_shown` is the only fair bottom number: all shoe page visitors would include pages without a button.
2. **What do they use?** Users with `xray_mode` by `mode`, as a share of `xray_open` users.
3. **Does it work?** Users with `xray_fallback` by `reason`, as a share of `xray_shown`. Above 3%, fix that first.
4. **Does it help?** Compare people with `xray_open` and people with `xray_shown` but no open: `buy_link_click` and `next_step` users. People who tap things tap more things, so this can't prove a cause.

Compare pages are worth building when at least 200 people saw the button, at least 8% of them opened it, and at least a third of openers used "Cut open", the view a comparison would be about. With fewer than 200, wait another 30 days. Under 3%, move or reword the button before adding shoes. These lines were picked before any result, and no result exists yet.

## Release checks

1. Open a plan without editing it and verify the default result does not fire a calculation event.
2. Verify saves and clipboard events only after the corresponding browser action succeeds.
3. Compare Google Search Console clicks, impressions and CTR by device over complete 30-day windows. Use the Pages report for landing pages and the site total for overall clicks.
4. Compare GA4 event users from the first full day of deployment. A missing pre-launch event is unmeasured. GA4 key events are prospective. The older Shoe Finder event also included empty results.

## December 29 comparison review

The five entries in `lib/comparison-notes.ts` are the first group. Keep the five reference pages unchanged. Record each page's last Google crawl, index verdict and trailing seven days of impressions and clicks. Compare groups against their own pre-drop totals. Count organic visitors who used a retailer link, saved a plan or completed a tool separately. A successful live test alone does not show that Google has revisited a page.

Review ten more comparisons only after at least three edited pages return to the index, gain impressions for two full weeks and outperform the reference group relative to baseline. Check discovery first for pages without a fresh crawl. Check again at 30 and 60 days if the evidence is sparse.

`pauseNewPages` in `lib/publication.ts` holds automated additions while allowing corrections. Check deferred sync records and compare the proposed sitemap with the live URL list before lifting it. Keep existing URLs with demonstrated use. Expanding the editorial review does not require resuming automated additions.

Run `node scripts/check-search-recovery.mjs` and `node scripts/check-catalog-sync.mjs` after editing catalog snapshots or publication rules. If a build reports too few retained comparisons, check the source rows and stale fetch cache before publishing.
