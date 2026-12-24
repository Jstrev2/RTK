# Shoe popularity score

Every shoe in `data/shoe-models-authored.json` has a `popularity` score from 0
to 100. Until December 18, 2026 it was an editorial estimate typed in when a
shoe was added. Since then it is measured from four public numbers. It answers
one question: which shoes do runners buy and search for most? It does not say
how good a shoe is or whether it suits anyone.

`scripts/catalog/popularity.mjs` builds the score. Every number behind every
shoe's score is in `data/popularity/shoe-popularity.json`. The site explains
the score at `/methodology#popularity`.

## Sources

| Signal | Weight | Source | File |
|---|---|---|---|
| Zappos best-seller rank | 25% | zappos.com men's and women's running shoe categories, sorted by Best Sellers (`s=recentSalesStyle/desc/`), all pages: 468 men's and 502 women's products | `data/popularity/zappos-2026-12-18.json` |
| Running Warehouse popularity rank | 25% | runningwarehouse.com men's and women's road running pages (`catpage-MBESTUSE.html`, `catpage-WBESTUSE.html`), sorted by Popularity. The page ranks three sections separately: Daily Trainers (119 models), Performance Trainers (42) and Super Shoes (56 men's, 52 women's) | `data/popularity/running-warehouse-2026-12-18.json` |
| US Google searches | 30% | Semrush US monthly search volume, December 2026 export | `data/semrush/keyword-bank.tsv` |
| Zappos reviews | 20% | Customer review count on the Zappos listing, men's plus women's | `data/popularity/zappos-2026-12-18.json` |

All four were read on December 18, 2026. The Semrush numbers were exported
December 15, 2026, and Semrush volumes are 12-month averages.

Zappos is read by `scripts/catalog/popularity-zappos.mjs`. Its robots.txt lets
crawlers read category pages; it disallows only `/search?term=`, which the
script does not use. The script parses the page's state object as JSON and
never runs page code.

Running Warehouse sorts its road running pages in the browser, so its lists
were read in Chrome with the Popularity sort applied. Each section shows one
card per colorway. A model's rank is the position of its first colorway among
the models in its section. To refresh it, open both pages, choose Sort >
Popularity, and record each section in order in the same JSON shape.

Not used, and why:

- Holabird Sports and Runners Plus disallow `sort_by` pages in robots.txt.
- Zappos' search pages (`/men-running-shoes?...` without a category code) are
  disallowed in robots.txt, and they ignore the sort for bots anyway.

## Formula

For each shoe:

1. **Store rank score**, 0 to 100, for each store: the shoe's best rank in
   that store's men's or women's list, on a log curve:

   `score = 100 × (1 − ln((rank + 10) / 11) / ln((list size + 10) / 11))`

   First place scores 100. In Zappos' 468-shoe men's list, #10 scores about
   84, #50 about 55, #100 about 39 and last place 0. For Running Warehouse the
   list size is the size of the shoe's section, so a super shoe is ranked
   against super shoes. A store that doesn't list the shoe gives 0.
2. **Search score**, 0 to 100: `100 × log10(searches / 50) / log10(max / 50)`,
   where `searches` is the shoe's monthly US searches and `max` is the
   highest shoe's total (201,220, Hoka Clifton 10). 50 or fewer searches score 0.
3. **Review score**, 0 to 100: `100 × log10(1 + reviews) / log10(1 + max)`,
   where `max` is the most-reviewed shoe (3,083, Hoka Bondi 9).
4. **Popularity** = 0.25 × Zappos + 0.25 × Running Warehouse + 0.30 × search
   + 0.20 × reviews, rounded. A shoe with none of the signals scores 0 (89 of
   373 shoes on December 18).

The log curves keep one runaway number from deciding everything: the gap
between first and tenth place counts for more than the gap between 300th and
310th.

## Matching names

Store listings, searches and catalog rows are compared as sets of model
words. Brand names and words that name no particular model are removed first:
"Fresh Foam X", "FuelCell", "Gel", "Air Zoom", "Wave", "running shoes", men's
and women's. "SuperComp" reads as "SC", "Next%" is dropped, "LS" reads as
"LightSpray" and a final "v1" is dropped ("Ellipse V1" is our "Ellipse").

- **Store listings** must match a catalog row exactly. GTX, trail,
  slip-resistant, EasyOn and special editions are separate products and do not
  count toward the base shoe.
- **Searches** count toward a shoe when they hold all its model words and
  nothing else except filler such as "review", "womens", "sale", "size" or
  "colors". The most specific match wins, so "ghost max 3" goes to the Ghost
  Max 3, not the Ghost.
- **Searches for a model with no version** ("brooks ghost womens") count
  toward the newest version released by December 15, 2026. Someone searching
  a model line today lands on the current shoe.
- **"A vs B" searches** count fully toward both shoes they name. "clifton 9 vs
  10" borrows the model name for its second half.
- **Searches with no brand** count only if the model has a number or the
  search says "shoes" and the model name is at least 7 letters. That keeps
  out "what is a pacer" and "running guide".

## Where the score is used

- `/shoes` sorts by it by default (`sort=popular`).
- The homepage's numbered shoe list: the 24 most popular, then the first 8
  with a photo.
- The Shoe Finder ranks matches by it, after a few groupings the page states:
  for race day or speed work, shoes made first for that run come first; asked
  for support, true stability shoes first; no support needs, full stability
  shoes last; asked for fast, shoes made for speed work or racing, or 8.5 oz
  and under, first.
- Best-of lists (`/shoes/best/...`) rank by it. Fit points for the list's
  criteria, then the newer release, only break ties.
- In every order (catalog, homepage, Finder and best-of lists), a shoe loses 15
  points when a newer version of the same model is in the catalog
  (`OLDER_VERSION_POINTS` in `lib/shoe-catalog.ts`), so the current model
  usually leads. The stored score is not changed. A best-of list shows only the
  newest version that fits it, labelled when a newer one doesn't fit.
- Compare-page pairing and "similar shoes" use it only as a light tiebreak.

## Known limits

- **Two stores are not the whole market.** Zappos sells to a broad audience,
  walkers included. Running Warehouse sells to runners. Neither stocks every
  shoe: Zappos carries few carbon racers, and On and Nike sell much of their
  range direct.
- **Clearance moves store rankings.** Running Warehouse's top daily trainers
  on December 18 were mostly on clearance (Adrenaline GTS 25 at 29% off, Ride
  19 at 20% off), so older versions rank high while stock lasts.
- **Searches lag.** Semrush volumes are 12-month averages, so a shoe replaced
  this year (Clifton 10, Pegasus 41) still carries a year of searches.
- **Search coverage is uneven.** Most of the Semrush export kept only searches
  with keyword difficulty 29 or under, per seed phrase. Some exact model
  searches with higher difficulty are missing ("nike pegasus 41" itself, for
  example), while "hoka clifton 10" (difficulty 42) is there. Brands with their
  own seeds (Hoka, Brooks, ASICS, Saucony, New Balance, Nike, On, Altra,
  Mizuno, Puma, Adidas) are covered better than the rest.
- **Reviews accumulate.** A shoe on sale for two years has more reviews than
  one out for two months.
- **The catalog can trail the stores.** On December 18 the stores already
  sold the Hoka Bondi 10, ASICS Gel-Cumulus 29, Saucony Ride 20 and On Cloud X
  5, which the catalog doesn't have yet. Until they are added, searches for
  those model lines count toward the older version.

## Refreshing

1. `node scripts/catalog/popularity-zappos.mjs` writes a new
   `data/popularity/zappos-YYYY-MM-DD.json` (11 requests, 4 s apart).
2. Read both Running Warehouse pages as above into
   `data/popularity/running-warehouse-YYYY-MM-DD.json`.
3. `node scripts/catalog/popularity.mjs --write --unmatched` uses the newest
   file of each kind, rewrites every `popularity` and prints the top 25 and
   any top store listings it could not match. Check those for naming misses.
4. Copy the old catalog first, then run
   `node scripts/catalog/keep-urls.cjs --base <old catalog> --write`.
   Popularity breaks ties in compare-page pairing, so it can move URLs.
5. Commit. The daily sync (`/api/cron/daily`) copies the new scores into the
   database.

The weekly shoe routine runs step 3 offline after it adds rows
(`scripts/catalog/ROUTINE-shoes.md`), so new shoes get a measured score from
the saved files instead of a guess.
