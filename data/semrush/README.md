# Semrush exports

Everything kept from the Semrush trial (December 7-15, 2026) before it was
cancelled. All numbers are for the US Google database. Monthly searches
("volume") are Semrush estimates. Keyword difficulty (KD, 0-100) is Semrush's
score; under 30 is realistic for this site.

Most of this was read off the Semrush pages, because the trial blocks the
export buttons in most tools. Site Audit was the only tool that exported
directly. Number formats were cleaned up: "27.1K" became 27100, and our own
URLs are shown as paths.

Start with `keyword-bank.tsv`. It merges every file below into one row per
search.

## keyword-bank.tsv (45,521 searches)

One row per running-related search, sorted by volume. Columns:

| column | meaning |
|---|---|
| keyword, volume, kd, intent | from Semrush. Intent: I informational, C commercial, T transactional, N navigational |
| topic | rough group: shoes, pace & race, fuel, music, injury, training, treadmill, gear & weather, other |
| cpc_usd | what advertisers pay per click, where known |
| our_position, our_url | where we ranked on December 15 (blank = not in the top 100) |
| competitors_top20 | which of the eight tracked rivals rank in the top 20, and where |
| best_competitor_url | the best-ranked rival page, the one to beat |
| semrush_strategy | the Keyword Strategy Builder page or topic it was assigned to |
| seeds | which Keyword Magic seeds returned it |

Searches that came back on a seed but are not about running (One Piece "one
pace", 10k gold, "can I run it") are filtered out. The rules are in
`build-keyword-bank.py`. To rebuild after editing that file, run
`python data/semrush/build-keyword-bank.py data/semrush`.

Useful cuts:

- Content ideas: `kd` 29 or less, `our_position` blank, `competitors_top20`
  set. A rival already ranks with a page we could beat (3,536 rows).
- Easy wins: `our_position` from 11 to 30 (17 rows; pages one push from page one).
- The guide backlog (`content/topics.md`) skips injury and pain-treatment
  topics, so use the `injury` rows for reference only.

## kmt/ (123 files): Keyword Magic Tool, KD 0-29

Every search Semrush returned for one seed phrase, filtered to KD 0-29.
`<seed>.tsv` is the "All" view and `<seed>-questions.tsv` the "Questions" view.
At most 500-1,000 rows per seed, the highest-volume first (Semrush's sort).
Columns: Keyword, Intent, Volume, KD %, CPC (USD), Com. (paid competition),
SERP Features. These are raw, so off-topic searches are still in them.

Seeds covered:

- Pace and race: marathon, half marathon, 5k, 10k, 50k, ultramarathon, mile
  time, running pace, pace calculator, marathon time, race time predictor,
  running calculator, how many miles, laps around track, age grade, boston
  qualifying, race day, first marathon, marathon taper.
- Training: training plans, long run, tempo, intervals, fartlek, easy run,
  cadence, form, heart rate zones, zone 2, VO2 max, warm-up, stretching,
  strength and cross-training for runners, couch to 5k, beginners, tips,
  running every day, running vs walking, calories burned, runner's high.
- Shoes: running shoes, trail running shoes, stability, carbon plate, racing
  shoes, "shoes vs", Hoka (Clifton, Bondi), Brooks (Ghost, Glycerin,
  Adrenaline), Saucony, ASICS (Gel, Novablast), On Cloud, Nike (Pegasus,
  Vomero), New Balance (1080, 880), Altra, Mizuno, Puma, Adidas.
- Fuel: energy gel(s), running gels, electrolytes, carb loading, running fuel,
  eating before running, caffeine, nutrition, hydration.
- Music: running playlist, music, songs, bpm.
- Gear and weather: running clothes, what to wear, cold and heat, socks, belt,
  vest.
- Injury: shin splints, runner's knee, IT band, plantar fasciitis, Achilles,
  stress fracture, calf strain, side stitch, piriformis, hamstring, and knee,
  hip, ankle, foot and back pain.
- Treadmill and trail running.
- Questions views: running, runners, jogging, marathon, marathon training,
  half marathon, 5k, 10k, mile, pace, race, running shoes, treadmill, energy
  gels.

## competitors/

- `<domain>.tsv`: the searches each rival ranks for in the top 20 with KD
  0-29, highest volume first, December 15. Sites: runhive.com (1,000 rows),
  marathonhandbook.com (2,000), runrepeat.com (1,000), runnersworld.com
  (1,000), mcmillanrunning.com (600), jog.fm (600), runnersconnect.net (600),
  believeintherun.com (500). mcmillanrunning.com has a hacked `web2.`
  subdomain serving spam PDFs. Those rows are in the file, but the bank
  ignores them.
- `backlink-gap-prospects.tsv`: Backlink Gap. These are 1,000 of the 20,076
  domains that link to runhive.com, jog.fm or marathonhandbook.com. The
  per-site columns count links, and 0 under runnertoolkit.com marks a
  prospect. Most rows are spam directories. The running sites are the useful
  part, for example letsrun.com, the5krunner.com, halfmarathons.net,
  runnersworld.de and runlovers.it.

## rtk/ (our own site)

| file | what |
|---|---|
| `rankings-2026-12-07.tsv` | baseline: the 152 searches we ranked for on December 7 |
| `rankings-2026-12-15.tsv` | the same report on December 15: 218 rankings, 203 searches |
| `top-pages-2026-12-15.tsv` | our pages by estimated search traffic |
| `organic-competitors-2026-12-15.tsv` | sites Semrush counts as our competitors, by keyword overlap |
| `position-tracking-1-dec07-vs-dec15.tsv` | 155 tracked searches (desktop), with our tag for each |
| `position-tracking-2-dec12-vs-dec15.tsv` | the same searches in the second campaign, December 12 vs 15 |
| `position-tracking-competitors-2026-12-15.tsv` | who wins those 155 searches (YouTube, Reddit and RunRepeat lead; we are #124) |
| `keyword-strategy-builder.tsv` | Semrush's plan: 479 pages and topics with 4,914 searches. `improve` = an existing page to work these searches into, `create` = a page to add |
| `keyword-strategy-builder-items.tsv` | one row per page or topic in that plan, with its total volume |
| `on-page-seo-checker-pages.tsv` | the 24 pages the On Page SEO Checker graded |
| `on-page-seo-ideas.md` | its suggestions per page: missing related words, keywords to add, backlink domains, markup |

## site-audit/

Site Audit exports, as Semrush produced them (CSV):

- `2026-12-08-issues.csv` and `2026-12-15-issues.csv`: issue counts per crawl.
- `2026-12-08-pages-with-issues.csv` (3,918 pages) and
  `2026-12-15-pages-with-issues.csv` (5,000 pages, which is the crawl limit).
  These have one row per page and one column per issue.

From December 8 to December 15, errors went from 26 to 0, because the
duplicate meta descriptions were fixed. Orphaned sitemap pages went from 269
to 0, and crawl-depth issues from 104 to 0. Low word count went from 1,063 to
777 pages, although the crawl was larger.

"Broken external links" jumped from 295 to 3,876. Almost all of them are
Running Warehouse search links on fuel and shoe pages. Running Warehouse
answers Semrush's bot with 404 or 403, but serves the same URLs to a normal
browser with 200 (checked December 15), so those are false alarms.

## Other files

- `keywords-2026-12-08.tsv`: the first 379 searches pulled on December 7-8.
- `cpc-2026-12-08.tsv`: cost per click for 15 core searches.

## Not captured, and why

- Semrush One AI visibility details (topics, prompts, cited pages): gated. The
  summary on December 15 was an AI Visibility score of 14 out of 100, 2
  mentions, and 61 citations across 72 cited pages, all in ChatGPT.
- Traffic & Market, Organic Traffic Insights and the Content Toolkit: these
  need separate subscriptions or a Google connection.
- Full Keyword Magic results past the first 500-1,000 rows per seed, and
  searches with KD above 29.
