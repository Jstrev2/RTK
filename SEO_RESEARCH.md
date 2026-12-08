# Search research, December 2026

From a Semrush trial, December 7-8, 2026 (US database). The raw numbers are in
`data/semrush-keywords-2026-12.tsv`: 379 searches with monthly volume and
keyword difficulty (0 to 100; under 30 is realistic for this site).

## What people search that we can answer

| Search | A month | Difficulty | What we did |
|---|---:|---:|---|
| marathon pace chart | 18,100 | 27 | `/pace-chart/marathon` |
| half marathon pace chart | 12,100 | 29 | `/pace-chart/half-marathon` |
| 5k pace chart | 8,100 | 17 | `/pace-chart/5k` |
| running pace chart | 2,400 | 34 | `/pace-chart` |
| how many miles is a 5k | 135,000 | 25 | 5K chart opens with it; guide topic |
| how many miles is a 10k | 40,500 | 21 | 10K chart opens with it; guide topic |
| how to start running | 74,000 | 12 | top guide topic |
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

The guide backlog (`content/topics.md`) carries each topic's volume and is
sorted by it.

## Links

Sites that link to jog.fm, runrepeat.com and marathonhandbook.com but not to
us, leaving out big media: running forums (letsrun.com, sub-3.com,
runnersworld.de, bieganie.pl, runners.nl, runningforum.it, runlovers.it),
directories (webcatalog.io, sitelike.org) and Product Hunt. Forum links come
from runners sharing a tool that helped them, so this is a list of places to
be useful, not to post links.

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

## Still open

- Pruning or noindexing thin pages: wait for Search Console's indexing
  report, about mid-January 2027.
