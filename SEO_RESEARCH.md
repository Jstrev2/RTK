# Search research, December 2026

From a Semrush trial, December 7-8, 2026 (US database). The raw numbers are in
`data/`:

- `semrush-keywords-2026-12.tsv`: 379 searches with monthly volume and
  keyword difficulty (0 to 100; under 30 is realistic for this site).
- `semrush-rankings-2026-12-07.tsv`: the 152 searches we ranked for on
  December 7, with position and page. The baseline to compare against.
- `semrush-cpc-2026-12.tsv`: what advertisers pay per click on 15 core
  searches.

## Where we stand

| Site | Authority | Searches ranked | Search visits a month | Linking domains |
|---|---:|---:|---:|---:|
| runnertoolkit.com | 7 | 191 | 60 | 1,600 (almost all spam) |
| jog.fm | 32 | 11,700 | 3,400 | 3,700 |
| runhive.com | 33 | 23,100 | 76,000 | 2,900 |
| mcmillanrunning.com | 44 | 32,400 | 118,100 | 5,300 |
| runrepeat.com | 67 | 598,700 | 4.2M | 18,500 |

Semrush's estimates for December 8. None of these sites buys search
ads.

On December 7 nothing ranked in the top 15. The best positions were "best in
running shoes" (#16, /shoes/best), "brooks ariel" and "brooks beast" (#22)
and "alternating shoes" (#24, the shoe rotation guide). About 50 wordings of
"pace calculator" ranked between 41 and 83. Shoe pages rank for spec
questions (weight, stack height, drop, sizing), and the New Balance More v5
ranks #35 for its style code "mmorlj5" (6,600 searches, difficulty 10).

runhive.com is the model for pace pages: about 76,000 search visits a month
from pace charts, a page per goal time, a treadmill converter and a page per
pace. Semrush puts its total at 173,900 visits in November, with 80% of
visitors leaving after one page. Our site is still too small for a traffic
estimate.

Position Tracking (the "runnertoolkit.com" project) follows 123 searches: the
96 from before plus 27 added on December 8 for the new pages (pace charts,
goal paces, treadmill, "50k to miles", "15k to miles", pace calculator,
searched shoe pairs, Boston qualifying times). On December 8, 23 of the 96
were in the top 100 and none in the top 20. Two shoe pages compete with each
other for two searches; nothing else overlaps. The sites Semrush sees
competing for the same searches: calculator.net, runrepeat.com, reddit.com,
youtube.com, fleetfeet.com, active.com, doctorsofrunning.com,
mcmillanrunning.com and believeintherun.com.

Google started a spam update on December 8 (rolling out over about a week)
after a core update on November 10. Rankings that move before about
December 15 may be the update, not anything we changed.

## What people search that we can answer

| Search | A month | Difficulty | What we did |
|---|---:|---:|---|
| marathon pace chart | 18,100 | 27 | `/pace-chart/marathon` |
| half marathon pace chart | 12,100 | 29 | `/pace-chart/half-marathon` |
| 5k pace chart | 8,100 | 17 | `/pace-chart/5k` |
| treadmill pace chart | 8,100 | 17 | `/pace-chart/treadmill` |
| 3 hour marathon pace | 3,600 | 10 | 58 goal pages, e.g. `/pace-chart/marathon/3-hours` |
| 4 hour marathon pace | 3,600 | 14 | `/pace-chart/marathon/4-hours` |
| 2 hour half marathon pace | 2,900 | 9 | `/pace-chart/half-marathon/2-hours` |
| mph to minutes per mile | 2,900 | 11 | treadmill chart |
| running pace chart | 2,400 | 34 | `/pace-chart` |
| 3:30 marathon pace | 1,900 | 15 | `/pace-chart/marathon/3-30` |
| 5 hour marathon pace | 1,600 | 16 | `/pace-chart/marathon/5-hours` |
| 50k to miles | 18,100 | 24 | `/pace-chart/50k` (also 15K and 10-mile charts) |
| how many miles is a 5k | 135,000 | 25 | 5K chart opens with it; guide topic |
| how many miles is a 10k | 40,500 | 21 | 10K chart opens with it; guide topic |
| how to start running | 74,000 | 12 | top guide topic |
| average mile time (all wordings) | 23,700 | 20-31 | guide topic, moved up |
| boston marathon qualifying times | 22,200 | 27 | guide topic; needs the BAA's own table |
| how many laps around a track is a mile | 3,200 | 16-24 | guide topic, added |
| hoka bondi vs clifton (all wordings) | 4,680 | 16 | compare pages |
| nike vomero 18 vs vomero plus (all wordings) | 4,250 | 19 | compare page existed; guide topic |
| brooks ghost vs glycerin | 2,900 | 15 | compare pages |
| brooks adrenaline vs glycerin | 1,600 | 17 | compare pages |

Shoe comparisons: the searched pairs are two lines from one brand (Ghost vs
Glycerin, 880 vs 1080, Clifton vs Arahi) or one line's versions (Ghost 17 vs
18). Pairs across brands get 20 to 170 a month. Spec matching never paired
lines from one brand, so `data/shoe-compare-searches.json` now lists the
searched ones (94 new pages on December 8).

Music searches are small: "running playlist" 1,300, "best bpm for running"
320, most playlist topics under 30. Fuel searches are mostly brand names
("maurten gel" 12,100), which the `/fuel/best/<brand>-gels` pages cover.

Not built yet:

- An age grading calculator: about 1,000 searches a month across wordings
  ("age grading calculator" 480, "age-grading calculator" 210, "age grading
  calculator running" 140), difficulty 16 to 27. It is only worth building
  from the published WMA age factor tables, with the source named on the
  page.
- Shoe model names are where runrepeat's lead is ("hoka clifton 10" 110,000,
  "brooks ghost 17" 40,500 at difficulty 29). Our shoe pages exist; they
  need links from other sites to compete.
- "how far did i run" (60,500) would need a map tool.

The guide backlog (`content/topics.md`) carries each topic's volume and is
sorted by it. Topics that share a search with a goal page ("sub-4 marathon",
"sub-25 5K") say so, so the guide covers training and the chart covers splits.

## What a visit is worth

Advertisers pay little in this niche: $0.56 a click for "best running
shoes", $0.50 for "brooks ghost 17", $0.48 for "best running gels", $1.15 for
"electrolyte tablets", $2.43 for "marathon pace chart" and $0.04 for
"running playlist". Display ads on this traffic would earn very little.
Affiliate links on shoe and fuel pages, and the paid plan, are where money
can come from.

## Links

Our 1,600 linking domains are almost all spam: networks on .shop, .site and
.space, with anchors like "premium backlinks higher rankings". Even the ones
Semrush scores 11 to 20 (screenshots.wiki, best-seo-domains.com,
seo-revealed.club) are link farms. Google ignores links like these, so no
disavow file unless Search Console ever reports a manual action. In practice
the site has no real links yet, which is why the plan targets searches with
difficulty under 20. The Backlink Audit (December 8) agrees: of 1,543
links, 1,512 are toxic, 1,500 sit on mirror pages, 482 domains are new this
month, and every domain scores under 20 for authority. Even the 17 domains
it calls non-toxic are SEO-service pages and stat scrapers. The one real
link is droprunn.ing, a shoe price site, pointing at our Diadora
Frequenza 2 page.

Sites that link to jog.fm, runrepeat.com and marathonhandbook.com but not to
us, leaving out big media: running forums (letsrun.com, sub-3.com,
runnersworld.de, bieganie.pl, runners.nl, runningforum.it, runlovers.it),
directories (webcatalog.io, sitelike.org) and Product Hunt. On Page SEO
Checker adds halfmarathons.net, rundreamachieve.com, runwithcaroline.com and
jilloutside.com. Forum links come from runners sharing a tool that helped
them, so this is a list of places to be useful, not to post links.

## Page checks

On Page SEO Checker compared 24 of our pages with the top 10 results for
their searches (about 100 ideas in all):

- The pace calculator's heading had none of the searched words. It now reads
  "Running pace calculator", says it works as a split calculator, and its
  goal paces link the goal pages. The Shoe Finder's heading ("Three taps.
  3 shoes.") had the same gap and now reads "Running shoe finder" (1,900
  searches a month).
- /shoes/best never said "most comfortable running shoes" (part of 19,700
  searches it ranks for). Its cushion section now points those readers to the
  max cushion lists.
- The 2-hour half, 3:30 marathon and 10K pacing guides target the same
  searches as the new charts. Each now links its chart, and the treadmill
  incline guide links the treadmill chart.
- Shoe pages lose to reviews with long text and video, not on structure:
  they already link the model's next version and similar shoes.
- Skipped: star rating markup (we have no ratings, and Google wants real
  ones), video, and "longer content" on data pages. Most suggested link
  sources are marketplaces (alibaba.com, dhgate.com).

SEO Writing Assistant on /pace-chart/marathon: readable; it wanted "average
pace" (now in "How to use it") and flagged over 14 links (the fuel plan link
in each row, kept on purpose).

Site Audit, AI search: no AI crawler is blocked. 334 pages have only one
link in from the site. 15 /shoes pages are flagged for little semantic HTML;
/shoes sends all 339 shoe links in its HTML, so crawlers reach every shoe,
and the notice is about the grid being boxes rather than a list. Left alone.

AI Visibility scores the site 14 out of 100. ChatGPT mentions it twice and
cites it 32 times (up 220%), mostly for "asics hyperspeed running shoes".

## Site audit (3,918 pages, December 8)

No broken pages. What it flagged and what came of it:

- 26 fuel list pages shared a meta description (brands with the same
  product count). Fixed: each names its list.
- Orphaned pages in the sitemap: the per-km music pace pages had no links
  in, and every artist page linked the same top 12 artists. Fixed: pace pages
  link both units, the music hub lists the per-km pages, and "More artists"
  shows the next 12 down the list, so every artist is linked from 12 others.
  News pieces stay off /rundown on purpose.
- "Broken" external links: Running Warehouse answers crawlers with a 406
  and Spotify returned a 500 for one track page. Both open fine in a
  browser. No change.
- 339 pages "blocked": the `/login?redirect=` links, which robots.txt keeps
  out on purpose. No change.
- Low word count and text-to-HTML ratio on most data pages, and titles over
  70 characters: expected for tables and spec pages. Left alone until Search
  Console shows a page type struggling.

## Semrush tools that need more than the trial

- Semrush One upgrade: Sources Overview (which sites AI answers cite), AI
  Prompt Research, Brand Performance, and the list of our pages ChatGPT cites.
- Traffic & Market Toolkit ($289 a month after its own trial): Market
  Explorer, traffic by channel, audience. The free view only covers big
  sites.
- Content Toolkit ($60 a month after its own trial): article generator and
  briefs. Topic Research now opens Keyword Magic Tool 2.0, which the trial
  includes.
- A Google account connection: Organic Traffic Insights and the "user
  experience" ideas. Not connected.
- Not relevant here: Advertising Research (nobody in this niche runs search
  ads), Local, Social, AI PR. SEOquake is a browser extension.

## Still open

- Pruning or noindexing thin pages: wait for Search Console's indexing
  report, about mid-January 2027.
- Keyword Strategy Builder was still building a plan for the domain when
  this was written (it takes about two hours, and Semrush emails when it is
  ready): Keyword Strategy Builder, list "runnertoolkit.com".
- Compare positions against `data/semrush-rankings-2026-12-07.tsv` after the
  spam update settles.
