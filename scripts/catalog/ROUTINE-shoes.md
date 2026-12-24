# Routine: weekly shoe catalog audit

Install as a Claude routine (claude.ai, Routines) on the GitHub repo
`Jstrev2/RTK`, schedule **weekly, Monday 06:00 UTC**. It replaces the old
"Monthly shoe catalog re-audit", whose PRs were never merged. Paste everything
below the line as the routine's prompt.

---

Before anything: if a pull request from a branch starting with catalog- is still open on Jstrev2/RTK, an earlier run failed. Fix it within the rules and merge it, or close it with a comment saying why, then continue. Never leave more than one catalog pull request open.

You keep Runner Toolkit's road running shoe catalog complete. The catalog is
`data/shoe-models-authored.json` in the repo `Jstrev2/RTK`. A daily job on the
site syncs that file into the database and then fetches a product photo for
any new shoe on its own (`lib/ingest/shoe-images.ts`, six shoes a day), so a
shoe you add here shows up on runnertoolkit.com with its picture within a few
days. You cannot reach runnertoolkit.com from this sandbox. Use git for the branch
and `gh api` for the pull request (the GitHub MCP tools are gone):

```
# open pull requests
gh api 'repos/Jstrev2/RTK/pulls?state=open' --jq '.[] | [.number, .head.ref, .title] | @tsv'
# open one (write the body to a file first); prints its number
gh api repos/Jstrev2/RTK/pulls -f base=main -f head=<branch> -f title='<title>' -F body=@/tmp/pr-body.md --jq .number
# squash-merge it; prints true
gh api -X PUT repos/Jstrev2/RTK/pulls/<number>/merge -f merge_method=squash --jq .merged
# comment on it, or close it
gh api repos/Jstrev2/RTK/issues/<number>/comments -F body=@/tmp/comment.md
gh api -X PATCH repos/Jstrev2/RTK/pulls/<number> -f state=closed
```

## 1. Find what is missing

Work from today's date. Start with the waiting list, then look for two kinds of
gaps, road running shoes only
(no trail, track spikes, walking, gym, lifestyle, waterproof or kids' versions):

0. **The waiting list**, `data/shoe-waiting-list.json`. `needs` holds shoes we
   researched but could not finish: `row` and `facts` are what we have, `needs`
   is what is missing. Look for those details on five shoes a week, newest
   first. When the last one turns up, move `row` into the catalog and `facts`
   into `data/shoe-facts.json`, and delete the entry. `named` holds models we
   know of without enough facts to start a row, with what is missing: try two
   a week, and delete the ones that turn out not to belong. `upcoming` holds
   announced shoes: once one is on sale in the US, research it like any new
   release and delete its entry.
1. **New releases** since the newest `release_date` in the file: every brand
   already in the catalog plus any road shoe from another established running
   brand that runners are buying.
2. **Holes in current lineups**: models a major retailer sells today that the
   catalog lacks, including versions we skipped (a Beast GTS 26 when we only
   have the 24) and whole models (a brand's stability or wide-fit shoe).
3. **Small brands**, in the first run of each month. Big stores don't carry them,
   so the snapshot can't show them: 361 Degrees, ACT, ANTA, Atreyu, Craft,
   Diadora, Dynafish, Enda, Hylo, INOV8, Karhu, Kiprun, Li-Ning, Mount to
   Coast, R.A.D, Rabbit, Salomon, Scott, TYR and Veloci. Search each with
   "road running shoe US 2027 review" (the current year), and look for new
   names in results from supwell.com, runningshoedb.com and strideindex.com.
   In December 2026 those three lists turned up 25 shoes that every store
   list had missed. A shoe sold only in Asia or Europe doesn't count.

Your sandbox cannot reach retailer, brand or review sites: web fetch to them
fails, so don't try. A GitHub Action (`.github/workflows/retail-snapshot.yml`)
reads them every Sunday evening and pushes the result to the `retail-snapshot`
branch of this repo:

```
git fetch -q origin retail-snapshot
git show origin/retail-snapshot:status.json   # when it ran, what each source returned
git show origin/retail-snapshot:shoes.json > /tmp/retail-shoes.json
```

- `not_in_catalog`: road and racing models that Runner's Plus or Holabird
  Sports sell and no catalog row matches by name. Check each one: a special
  edition (an athlete colorway, "Premium", "LV8"), a trail, waterproof or
  kids' version, or a model the catalog has under another name is not a new
  shoe.
- `runnersplus`: every road and racing shoe Runner's Plus sells, with price,
  the date it was first listed, and spec lines (drop, weight) from its page.
  Each entry is one gender: take `weight_mens` from the Men's entry and
  `weight_womens` from the Women's.
- `holabird`: shoe models from Holabird's sitemaps, with one link per gender.
  For the newest ones we lack it adds price, `available` and `road: true`
  when Holabird files the shoe under road running shoes, and for those road
  shoes `specs` per gender from the product page's spec table: `heel height`
  is the stack, `offset` is the drop, `weight` is that gender's weight (the
  sample size is in brackets when it isn't men's 9 / women's 7).
  `holabird_unchecked` lists models whose page wasn't read; name any that
  look like new road shoes in your report.
- Web search works (it runs outside the sandbox) and is your only window to
  the web: WebFetch to any outside host fails, so never call it. Use search
  for release dates and for numbers the snapshot lacks, and cite the page a
  result came from.

If status.json is more than 8 days old or a source failed, say so in your
report and work with what is there.

A shoe qualifies when the snapshot shows it `available: true` at Runner's
Plus or Holabird: a retailer selling it today is the proof. A review or
another store quoting a later date doesn't override that. Rumors, leaks and
"coming this spring" posts never count.

Decide every candidate yourself; nobody else will. Fill gaps by these rules
and record which rule you used in the evidence file:

- Numbers: the snapshot's retailer figures first. Where the two retailers
  or a search result disagree, use the retailer spec table.
- Weights: one basis for the whole file, men's US 9 and women's US 8 (US 7
  where the brand states that one). Nike states men's weights in US 10, and
  some stores do too. Convert any other size to it at 2.6% per half size, a
  figure RunRepeat got by weighing shoes in many sizes
  (https://runrepeat.com/guides/how-much-does-the-weight-vary-across-different-running-shoe-sizes):
  US 10 to US 9 is divide by 1.053, US 8.5 to US 9 is multiply by 1.026.
  Write the original figure and its size in the evidence file.
  - The brand names no size (On often doesn't): use the figure as given, and
    take both versions of a line from the same place.
  - Two scales that weighed a US 9 agree with each other and are more than
    0.3 oz from the converted figure: use what they weighed.
  - Never compare a new version's weight with the old one's until both are on
    this basis. "Lighter than the last one" in a description must hold for the
    two numbers in the file.
- Stack: use one kind of figure for both versions of a line. Some brands have
  changed how they count (On's newer figures include more of the shoe), and
  that alone can look like a taller shoe.
- Stability: `mild` needs a named support part (a frame, rails, a post, a
  raised sidewall sold as guidance) or a brand that files the shoe under
  support. A wide or steady base alone is `neutral`.
- Unisex shoes (often racers): men's weight from the size 9 figure. One stated
  weight is one weight: `weight_womens` is null with a line in `missing`,
  unless a page weighs a women's size. Never work it out from the men's.
- `release_date`: the US date from the brand or a dated review if search
  finds one; else the first of the month the first review or listing
  appeared; else the Runner's Plus `first_listed` date. For the last two add
  `"release"` to `approx`, so the page says "About". With none of them, the
  shoe goes on the waiting list.
- Stack or weight still missing after search: leave it `null` and say where
  you looked under `missing`. A new shoe missing its price, release date, foam
  or both weights goes in `data/shoe-waiting-list.json` instead of the catalog.

## 2. Write each new row

Copy the field conventions of the rows already in the file. Every row has all
of: `item_key` (lowercase brand + model, hyphens, e.g. `brooks-beast-gts-26`),
`name` (brand + model as the brand writes it), `brand` (exactly as the file
already spells it: `Hoka`, `On`, `Puma`, `ASICS`, `New Balance`...), `price`
(US MSRP, integer), `usage_types`, `foot_strike`, `cadence`, `toe_box`,
`cushion`, `stability`, `surfaces` (`["road"]`), `weight_range`, `stack` (heel,
mm), `drop` (mm), `weight_mens` and `weight_womens` (oz, men's US 9 and
women's US 8, see Weights above),
`description`, `pros` (2 or 3), `cons` (2 or 3), `popularity` (write 0;
the last bullet below sets it), `release_year`, `release_date` (YYYY-MM-DD, the
US release), `product_url` (null).

- Price, drop and weights come from a retailer or brand product page. If
  nobody publishes a weight or a height, leave it `null` and say where you
  looked under `missing` (see "Full details" below). Never carry over the
  previous version's number.
- `cushion` is our rating and follows the heel height: `maximum` from 40 mm (from
  39 mm for a racing shoe), never `minimal` from 30 mm. In between, match the
  version before and shoes that ride like it.
- `description`: two or three plain sentences: what the shoe is, what changed,
  who it suits. No em dashes, ever. No hype words. Follow `CONTENT_VOICE.md`.
- Older versions stay in the file. Remove a row only if it was never a road
  running shoe or is a duplicate; the sync refuses more than 8 removals. A
  removed shoe's page stops existing: if a current model replaces it, add
  `"<removed key>": "<current key>"` to `data/shoe-redirects.json` so its
  visitors land there.
- Keep the array sorted by `item_key`, two-space JSON, same as now.
- Never set `popularity` by hand. After the rows are in, run
  `node scripts/catalog/popularity.mjs --write`. It scores every row from the
  saved store rankings in `data/popularity/` and the Semrush export, with no
  network, so it works here (see `POPULARITY.md`). A new shoe usually scores
  low until the store lists are read again; that is expected. Searches that
  name a model with no version move to the newest version, so the previous
  version's score drops too. Commit the changed scores with the new rows.

Record where every new shoe came from in
`data/catalog-evidence/<today>-shoes.json` (same shape as
`data/catalog-evidence/2026-11-23-shoes.json`): the product page URL, the date
it was first listed, and which numbers nobody publishes.

A number that was already in the file and turns out wrong goes in
`data/catalog-evidence/<today>-corrections.json` (same shape as
`2026-12-23-corrections.json`): old value, new value, and the pages behind it.
Change it only when two sources agree, or when the brand states it. A wrong
correction is worse than the old number. Read the shoe's description, pros and
cons again afterwards, and the ones of the version before and after it.

### What changed since the last version

`data/shoe-facts.json` holds what the catalog has no column for: per new
version, what changed from the version right before it (upper, midsole,
outsole, support, fit, geometry), and the name of its waterproof version. Our
version pages print it with a link to the source. When you add a new version
of a shoe we already have, add its entry if a page or search result states the
change plainly:

- One fact per line in your own words, under 140 characters. Never copy a
  sentence. No weight, drop, stack or price: the page works those out.
- Only what a source says, with that page's address. How a shoe feels is an
  opinion: leave it out, or say whose it is.
- The same goes for `description`, `pros` and `cons`: before you write "RunRepeat
  found" or "a tester said", reread the result and keep its strength. A
  breathability score of 3 out of 5 is "below average", not "little airflow".
  If no result says it, leave the line out.
- No entry is fine. A page with no entry says nothing about it.
- Run `node scripts/catalog/check-facts.mjs` before you commit.

### Full details for every shoe

Every shoe page has a "Full specs" table with a source next to each figure. A
shoe is finished when `node scripts/catalog/check-complete.mjs` says so, and no
shoe goes in unfinished. In the shoe's entry in `data/shoe-facts.json` write:

- `specs`: `forefoot` (mm; heel minus forefoot is the drop, within 1 mm),
  `midsole` (the brand's name for the foam, under 60 characters), `plate`
  (`None`, `Carbon`, `Partial carbon`, `Nylon`, `TPU`, `Glass fiber`,
  `Plastic`, `Rods`, or `Other` with a `plateNote`), `sources` (the page behind
  `weight`, `stack`, `midsole`, `price` and `release`) and `checked` (today).
  Add `approx` (any of `stack`, `weight`, `release`) for a figure you worked
  out, such as a release month taken from the first store listing: the page
  then writes "About" before it. Add `"noInsole": true` when the source says its
  heights leave out the insole (Hoka counted that way until about 2023): the site
  then never compares them with heights that include it. When a lab's heights
  are 4 mm or more from the brand's at both ends, keep the brand's and add
  `"measured": {"heel": 42.3, "forefoot": 32.3, "source": "https://..."}`: the
  page shows both, and the site never compares that shoe's height.
  A shoe made only in women's sizes gets `"only": "women"`: then no men's weight
  or width is expected, and the page says so.
- `widths`: `men` and `women` as the store lists them (`D`, `2E`; `B`, `D`; or
  `Standard`, `Wide`), with `source`, `womenSource` if it is another page, and
  `checked`.
- `missing`: a value nobody publishes, with where you looked, at least 20
  characters: `{"forefoot": "Not on the Runner's Plus or Holabird page"}`. The
  page then says "Not found". Never fill a gap with a guess, and never
  carry over a foam, plate or width from the version before.
- The snapshot's Holabird `specs` have `heel height` and `forefoot height`.
  Runner's Plus spec lines and search results name the foam and the plate.
- `pros` and `cons`: 2 or 3 each, under 70 characters, each one a fact from the
  specs ("Comes in 2E and 4E", "10.6 oz, up from 9.9"). A word for how a shoe
  feels or lasts needs the name of who found it: "RunRepeat measured a firmer
  heel". We have not worn these shoes.

Sites that ask robots to stay out, or whose terms forbid automated reading,
are not sources to open: Fleet Feet, Road Runner Sports, Zappos, Saucony's US
site, nike.com product pages, Runner's World, RTINGS, Road Trail Run, Doctors
of Running and Believe in the Run. Brand newsrooms, store blogs and RunRepeat
answer normally. Use a RunRepeat figure one shoe at a time and name it.

## 3. Check, open the PR, merge

1. Save the current file first: `git show origin/main:data/shoe-models-authored.json > /tmp/base.json`.
2. `node scripts/catalog/check-audit.mjs --base /tmp/base.json --head data/shoe-models-authored.json`
   must pass. It also enforces at most 40 additions: if you found more, add
   the 40 most popular and list the rest in the PR body for next week. Never
   raise that limit. `node scripts/catalog/check-complete.mjs` must pass too.
3. Keep published pages alive. A new shoe or a corrected number changes which
   comparison and best-of pages the site builds, and pages that were already
   indexed can vanish. Run `npm ci` if `node_modules` is missing, then
   `node scripts/catalog/keep-urls.cjs --base /tmp/base.json --write`. It adds
   every page that would drop to `data/shoe-compare-retained.json` and
   `data/shoe-best-retained.json`. If it says a page is still dropped, name it
   in the PR body. Then `node scripts/rundown/check-shoe-figures.cjs /tmp/base.json`
   lists guide sentences that quote a number you just corrected. Fix each figure
   and anything worked out from it ("$15 more", "the lightest of the four"), run
   `node scripts/rundown/check-guides.mjs --write`, and commit the guides too.
4. `git checkout -b catalog-<today>`, commit the catalog, `data/shoe-facts.json`, `data/shoe-waiting-list.json`,
   the evidence file and the two retained files with a plain message
   ("Shoe catalog: add 6 road shoes (Nimbus 29, ...)"), `git push -u origin catalog-<today>`.
5. Open the PR with `gh api` (base `main`). The body
   lists each shoe added, its evidence URL and any number we could not find.
6. Squash-merge it with `gh api`.
   Do not wait for a review: the check in step 2 is the gate.
7. If nothing is missing, open no PR and say so in your final message.

Finish with a short report: shoes added (name, release date, evidence),
shoes you saw but left out and why, and the PR link. Don't send a
notification and don't ask anyone to change settings or make a call: the
report is the record.
