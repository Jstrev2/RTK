# Content engine

Runner Toolkit publishes on its own. Nobody imports, merges or deploys by hand.

## What gets published

1. **Data pages** (generated from Supabase, rendered on demand, cached a day):
   - Shoes: `/shoes/best/*` collections and `/shoes/compare/a-vs-b` comparisons (`lib/content/shoes.ts`).
     A shoe is compared with its six closest matches on spec, its previous
     version, and the lines in `data/shoe-compare-searches.json`: pairs
     runners search for (Ghost vs Glycerin, Bondi vs Clifton) that spec
     matching missed, taken from Semrush in December 2026. Those come first in
     a shoe's comparison links.
   - Music: `/music/pace/*`, `/music/workout/*`, `/music/genre/*`, `/music/bpm/*`, `/music/artist/*` (`lib/content/music.ts`, fed by the song library below).
   - Fuel: `/fuel/gels/*`, `/fuel/compare/*`, `/fuel/plan/<race>/<finish>`, `/fuel/best/*` (`lib/content/fuel.ts`).
   Every page has a minimum-data rule and 404s below it. When the catalog grows,
   new pages appear by themselves and enter the sitemap.
2. **Guides** (`content/rundown/*.md`): improved once a day (11:00 UTC) by the
   scheduled Claude routine **"Runner Toolkit guide writer"** (claude.ai,
   routines; prompt in `scripts/rundown/ROUTINE-guides.md`), three existing
   guides per run. It writes no new ones: Jon stopped that on December 24,
   2026, after a catalog recheck found 44 guides quoting old shoe specs.
   `scripts/rundown/review.mjs` picks the three: first guides naming a shoe
   that has been replaced since their last review, then guides whose shoe
   lines disagree with the catalog, then the longest unreviewed.
   `content/guide-reviews.tsv` is the log. At three a day every guide gets
   read about every seven weeks. `content/topics.md` keeps the unused ideas
   for new guides.

## How a guide goes live

1. The routine edits its guides, logs each one with `review.mjs --done`, runs
   `node scripts/rundown/check-guides.mjs --write` (voice rules, links, format)
   and opens a PR from a `guides-*` branch.
2. It runs `node scripts/rundown/check-guides.mjs --pr` (only guides, bundle
   and log; at most 3 guides, none added or deleted, each one logged, address,
   date and photo unchanged) and squash-merges. That gate is only for the
   routine; a new guide written by hand goes in with a normal push.
3. Every push to main makes Vercel run `scripts/vercel-ignore.sh` (the
   project's `ignoreCommand`). It opens `https://runnertoolkit.com/api/guides/sync`,
   which reads `content/guides.json` at main's current commit into the
   `articles` table, refreshes the pages and pings IndexNow. Then, if the push
   changed only `content/`, it tells Vercel to skip the build (guides don't
   need a deploy). The daily cron (`/api/cron/daily`, 09:00 UTC) runs the same
   sync as a fallback. The routine's sandbox cannot reach runnertoolkit.com,
   which is why the publish hangs off Vercel instead.

The routine can't see the live site, so it works from snapshots in the repo:
`content/site-paths.txt` (every page in the sitemap; refresh it with
`curl -s https://runnertoolkit.com/sitemap.xml` when page types change, and
the check also accepts the generated page shapes) and `data/fuel-gels-live.json` (the live gel table,
exported November 23, 2026).

The sync never unpublishes a guide for being missing from the bundle. To merge
one guide into another: delete its file, add `"old-slug": "surviving-slug"` to
`lib/guide-redirects.json`, fix links to it, and push. The site redirects the
old address and the next sync unpublishes the old row. (19 fuel lists were
folded into 8 this way in December 2026.)

## How the guides are arranged

`lib/guide-hubs.ts` is the map: six topics split into sections, and four race
pages (`/rundown/race/<5k|10k|half-marathon|marathon>`) that put guides, pace
charts and tools in the order a runner needs them. Slugs are listed by hand,
best first. A new guide isn't listed, so `placeGuide()` files
it in the closest section by slug and first tag. When a guide earns a better
spot, move it there by hand. The old `gear` and `nutrition` topic pages
redirect to Shoes and Fuel; both still work as tags.

## Guide photos

Every guide shows one photo from `public/photos` (Wikimedia Commons, licenses
that allow commercial use; each is credited under the photo and on /credits).
`lib/photo-credits.json` lists them with alt text and the guide topics each
suits (63 on December 7, 2026). `check-guides.mjs --write` gives each guide
without one the photo of its first tag that was used longest ago and writes
`photo: <key>` into its frontmatter, so neighbours on the guide index differ
and a guide keeps its photo. The sync stores it in `articles.cover_image` as
`/photos/<key>.webp` (a photo-only change refreshes the page without
touching `updated_at`).

New photos: the monthly routine **"Monthly guide photos"** (prompt in
`scripts/photos/ROUTINE-photos.md`) adds four to six. By hand:
`node scripts/photos/find.mjs <dir> "<search>"` (contact sheets of candidates),
`node scripts/photos/add.mjs <picks.json>` (download, license check, WebP,
credits entry), `node scripts/photos/check-photos.mjs`. Never remove or rename
a photo: guides point at it by key.

## Accounts

Every tool is free and open to everyone, with no wall (Jon, Nov 23 2026:
start with no emails and see how much traffic comes). A free account
(`components/account-gate.tsx`) is only for keeping things: saved shoes,
songs and fuel plans, the fuel practice log, and adding a song to the music
library (a write to shared data, so it stays behind sign-in).

## Shoe catalog

The weekly routine "Weekly shoe catalog audit" (prompt in
`scripts/catalog/ROUTINE-shoes.md`) adds new releases and lineup gaps to
`data/shoe-models-authored.json`, checks its PR with
`scripts/catalog/check-audit.mjs` and squash-merges it. The daily cron syncs
the file into `shoe_models` and fetches photos for up to three shoes a day that
have none (`lib/ingest/shoe-images.ts`). The one-time backfill and any re-run is
`node scripts/catalog/backfill-shoe-images.mjs`; `node scripts/catalog/sync-local.mjs`
applies a local copy of the catalog file with the same limits. For a shoe
the finders can't match (older models the shops have dropped), find its
product page by hand and run `node scripts/catalog/shoe-image-from-page.mjs
picks.json` (same name check; `--list` and `#photo=N` pick one photo). Look
at what it stored: the side-view check lets some sole shots through. On
December 7, 2026 this filled 48 of the 53 shoes left without a photo, and
two shops added to the finder that day found 3 more.

## Fuel catalog

`data/fuel-catalog.json` is the source of truth for every gel, chew, drink mix,
bar and electrolyte product (nutrition, flavors, price, brand page, official
photo). The monthly routine in `scripts/catalog/ROUTINE-fuel.md` audits brand
pages, edits the file, passes `node scripts/catalog/check-fuel.mjs` and merges
its PR. The daily cron syncs it (`lib/fuel-sync.ts`) and stores the official
photo of anything new in Supabase Storage (`lib/fuel-images.ts`, bucket
`site-images`, `fuel/<item_key>.webp` plus a 360px `fuel/thumb/` copy). From
this computer: `node scripts/fuel-catalog.mjs sync` and
`node scripts/fuel-catalog.mjs images`. A product removed from the file is
deactivated and its page redirects to its brand in the `/fuel` grid.
`data/fuel-gels-live.json` (the guide writer's snapshot) was regenerated from
the catalog on November 23, 2026.

## Song library

`music_songs` holds the songs the Music Finder and the /music pages use. Only
songs with a BPM and a cover show anywhere (`lib/music/library.ts`).

- **The English-market spine (December 2026):** most of the library comes
  from what our readers actually play: every song on Spotify's US and UK
  weekly charts since 2017 and Spotify's all-time most-streamed list (both
  from kworb.net), Billboard's year-end Hot 100 from 1970 on (Wikipedia), and
  `data/music-anthems.json`, the running songs everyone knows (edit it by
  hand; it also makes `/music/best-running-songs`). `scripts/music/expand.ts`
  builds the spine, finds each song on Deezer and stores it:
  `node scripts/music/run.mjs expand <stage>` with `gather`, `match`, `add`,
  `fix`, `getsong`, `unsure`, `versions [--go]`, `audience [--go]`, `reach`,
  `spotify-ids`, `report`.
  Re-run `gather`, `match`, `add` and `reach` every few months to pick up new
  hits. Wikipedia throttles browser-looking agents, so the script fetches it
  under a plain client name, 25 years a request.
- **Popularity** (`popularity`, on Deezer's 0..1,000,000 rank scale) means
  popularity with our readers, not Deezer's: `lib/music/reach.ts` gives a
  song on the spine the higher of its Deezer rank and its spine score, and a
  song off it 70% of its Deezer rank, which keeps every uncharted song
  below every charted one (`CHART_FLOOR`). The `reach` stage re-reads every song's
  Deezer rank first, so it can be re-run safely; don't copy raw Deezer ranks
  into the column by hand. The daily job stores a chart song's rank as is
  and a playlist find at 70%.
- **Stride:** a song fits when its BPM, or twice it, lands on the runner's
  steps a minute. The runner's own number (watch cadence, or tapping along
  in `components/music/stride-picker.tsx`) is saved in the browser
  (`lib/music/my-stride.ts`) and every grid measures against it. A pace only
  gives a starting range (`cadenceRange`, ±8 steps): runners at one pace can
  be 15 or more steps apart, so the pace pages cover the whole range. Slow,
  quiet half-time songs (a ballad at 75 BPM "fits" 150) are kept off running
  pages and playlists (`runnable`). Popular, lively songs that fit no stride
  (most pop sits at 115-135 BPM) are "off the beat": they show on genre,
  artist and anthem pages, and the finder mixes a third of them in when asked
  (only charted songs count as "big": `offBeatPick` needs `CHART_FLOOR`).
- **Christmas songs** chart every December, so the spine brings in about 250
  of them with huge stream counts. `isHoliday` in `lib/music/shared.ts` keeps
  them searchable and on artist pages all year, on the browse pages and in
  playlists from November 20 to December 31, and never in "Most played".
- **Deezer playlists and charts (the daily job):** Deezer's public API (no key): the global chart
  and 15 genre charts, plus the tracks in runners' public playlists (searches
  for running, run, workout, cardio, marathon, tempo run and more). A playlist
  track gets in when two playlists carry it or Deezer ranks it as popular.
  Kids' and lullaby acts, karaoke, "workout remix" factories, sped-up and
  slowed versions, and cheap covers of a popular original are kept out
  (`lib/music/catalog-rules.ts`). Deezer's playlists lean French, so a
  playlist-only track must be registered in an English-speaking market (its
  ISRC) or be by an artist on the US charts; chart songs always get in.
  Runners add any song in the finder: `/api/music/find` searches Spotify (or
  Deezer while Spotify is rate limiting us) and `/api/music/add` stores it
  (`added_by`, and `user_songs` remembers it as theirs).
- **BPM:** GetSongBPM when it knows the song by that artist
  (`bpm_source = 'getsongbpm'`); otherwise the tempo is read from Deezer's
  30-second preview (`lib/music/tempo.ts`, `'analysis'`), then Deezer's own
  tempo for the track (`'deezer'`; it agreed with a trusted preview reading
  37 times in 38 on a December 2026 check). GetSongBPM readings under 62 or
  over 205 are doubled or halved (it counted Bad Romance at 234). A preview without a
  clear beat gets no BPM (`'unreadable'`) and stays hidden, except on charted
  songs: when neither Deezer nor GetSongBPM has a tempo (about 15% of chart
  hits, e.g. Rich Flex, White Iverson), `expand unsure` uses the preview reading
  the analyzer wasn't sure of (`'analysis-unsure'`; same beat as Deezer 87% of
  the time, against 95% for sure readings). `expand getsong` retries those, so
  a better source replaces them. `'catalog'` marks
  older rows whose tempo came with the original import. GetSongBPM's terms
  require the visible getsongbpm.com link under every song list. Energy (low
  to extreme) comes from the preview's loudness, attack and brightness.
- **Spotify:** each song's Spotify id is found by ISRC (client credentials);
  Spotify's cover fills in when Deezer has none. Spotify keeps development-mode
  apps on a small quota: on November 23, 2026 about 700 searches at 10 a
  second locked the app out for 23 hours. Calls are now paced at one per 0.7
  seconds, and a long 429 stops every Spotify step until the lockout ends
  (`SpotifyUnavailable` in `lib/music/sources.ts`). Save to Spotify looks up
  any song still missing an id with the runner's own sign-in.
- **Every day** (`runDailyMusicIngest` in `lib/music/ingest.ts`, called by
  `/api/cron/daily` with whatever is left of its 60 seconds, up to 20): reads the global chart,
  two genre charts and three runners' playlists (rotating by day), adds the
  popular songs we lack with a BPM from their preview, retries BPM for songs
  that have none (GetSongBPM first), and maps Spotify ids for songs missing
  one. Each step stops when the time runs out; the next day carries on.
- **Backfill** (local, resumable, working files in `.tmp/music/`):
  `npm run music:backfill -- <stage>` with the stages `discover`, `details`,
  `existing`, `apply`, `getsong` (about one song a second), `spotify` and
  `report`. `npm run music:validate-tempo` checks the preview reader against
  GetSongBPM.
- Previews play through `/api/music/preview/<deezer id>`: Deezer's preview
  links expire after about fifteen minutes, so the stored `preview_url` is
  only a hint.
- **Save to Spotify** uses Spotify's PKCE sign-in in the browser
  (`lib/music/spotify-export.ts`). Redirect URIs registered on the Spotify app:
  `https://runnertoolkit.com/tools/music/spotify` and
  `http://127.0.0.1:3202/tools/music/spotify`. While the app is in Spotify's
  development mode only allow-listed accounts can save; everyone else gets the
  copy-the-links fallback.

## Deploys

The Vercel project `fun-run` is connected to GitHub: a push to `main` deploys.
Guides do not need a deploy (they come through the sync).

## If something stops

- No guide edits for a few days (see `content/guide-reviews.tsv`): check the routine's runs at claude.ai (Routines) and any open
  `guides-*` PR on GitHub; the PR comment says what failed.
- Guides merged but not live: open `/api/guides/sync` in a browser; the JSON
  says what it added or why it failed.
