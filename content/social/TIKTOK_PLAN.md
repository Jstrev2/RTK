# TikTok plan: Guess the Shoe

Written Dec 23, 2026. Status: format built, two sample videos rendered, nothing posted.
The TikTok account doesn't exist yet: @runnertoolkit was still free on Dec 21.

## Verdict

Jon's idea is good, and it's buildable today. We have no shoes to test, so the
content can't be reviews. A guessing game doesn't need them: viewers bring the
expertise, and the comments fill up with guesses, which is the engagement TikTok rewards.

Three changes make it work:

1. **Count the field down.** Specs alone often can't single out a shoe. In our
   catalog the Brooks Ghost 18 has 8 shoes within 1 mm of stack, 0.5 mm of drop,
   0.4 oz and $10 of it, the Nike Pegasus 42 among them. So every clue shows how
   many of our 390 shoes still fit: 390, 289, 59, 21, 4, 1 for the Vomero 18.
   Only we can make that, because it comes from our catalog, and it turns
   "comment the clue where you knew" into a natural question.
2. **End on a hint.** The last clue is one plain line about how the shoe is
   built, with no brand or foam names. It breaks any tie the specs leave.
   For the Adrenaline GTS 25, the Mizuno Wave Inspire 22 still matches after five
   spec clues, and "support comes from rails along both sides of the heel" settles it.
3. **Automate the making, not the posting.** TikTok's rules treat automated,
   repetitive posting as spam (below). Claude builds the videos; Jon posts them.

## What TikTok's rules mean for this

TikTok's Community Guidelines, effective September 24, 2026, from TikTok's own pages:

- **For You feed:** "Reused or unoriginal content posted without creative edits"
  and "Low-quality or minimally edited content" don't get recommended. Each
  render is original and different per shoe. The risk is sameness, so the plan
  mixes series and varies the clues.
- **Spam:** "Using automation to run many accounts or send repetitive content"
  isn't allowed, and TikTok "strictly prohibit[s] automation tools, scripts, or
  other tricks designed to bypass our systems". One account, posted by a
  person in TikTok Studio, or through Buffer, an approved TikTok partner.
  No posting scripts.
- **AI labels:** required for "AI-generated or significantly edited content that
  shows realistic-looking scenes or people." Our shoe is a stylized render, not
  realistic, so no label. If we add an AI voice later, turn the label on anyway.
- **Misleading claims** "meant to boost views" are kept off the For You feed. So
  no "99% of runners can't guess this".

## Why not AI video of the shoes

- Video generators can't hold a real shoe's details steady. They invent logos
  and shapes, shoe fans notice, and a fake logo is a trademark problem.
- Realistic AI video needs the AI label, and an AI host "reviewing" a shoe nobody
  ran in is the trust problem Jon raised.
- Our render gets right what the game is about (stack, drop, support), looks
  like nothing else in running TikTok, and costs nothing per video.

AI still does the work behind the scenes: picking shoes, ordering clues, drafting
hints and captions, and checking them against the catalog.

## The format

Samples: `content/social/guess/nike-vomero-18.mp4` and
`brooks-adrenaline-gts-25.mp4`, 24.6 seconds, 1080x1920, about 50 seconds to render each.

| Time | On screen |
|---|---|
| 0 to 1.8 s | "Guess the shoe. 390 shoes. 6 clues. When do you know?" The generic shoe builds up on a grid. |
| Every 2.7 s | A clue fills the next row of the spec sheet and the "shoes that fit" count rolls down. A stack or drop clue reshapes the shoe and adds a dimension callout. |
| Last clue | The hint. |
| 2.4 s | "Lock in your guess" with a 3, 2, 1 countdown. |
| 4.2 s | The answer replaces the count. "Specs and compares: runnertoolkit.com". |

The shoe has no brand features. Its midsole height and slope follow the
catalog, a stability shoe gets a shaded support zone, and every frame says
"Illustrative · not to scale". The cover image is a mid-game frame, so it never
shows the answer. Everything sits above the bottom 370 px, where TikTok puts
the caption and buttons.

## The mix for the first four weeks

| Series | Per week | Status |
|---|---|---|
| **Guess the Shoe** | 3 | Built |
| **What changed:** a new version against the old one, with the model morphing from the old specs to the new (Pegasus 41 to 42, Clifton 10 to 11) | 1 | Next to build, on the same engine |
| **Comment replies:** "You said Pegasus. Here's how close it was," using the shoes that still matched | 1 | Made when the comments come in |

After that, **Trending this week**: once the buzz signal exists (TikTok Creative
Center plus Reddit Pro), a weekly chart of the shoes runners are talking about.
It is the same list that will drive the rankings on the site.

The six slideshows already in `content/social/tiktok/` still work as fillers.
Their dates need moving.

## Weekly routine

1. **Claude, Monday:** pick three shoes (popular, three different brands, not
   used before), write and check each hint, then build, render and check them:
   ```
   node scripts/social/guess/clues.mjs --suggest      # candidates and their countdowns
   node scripts/social/guess/clues.mjs <item_key>
   node scripts/social/guess/render.mjs <item_key>
   node scripts/social/guess/check-guess.mjs
   ```
2. **Jon, about 15 minutes:** watch the three videos, upload them in TikTok
   Studio with the caption from the `.json`, pick a sound from the Commercial
   Music Library (the file has a silent track), and schedule them for
   weekday evenings. Pin a comment: "Full specs and side-by-side compares: link in bio."
3. **Both:** reply to comments in the first hour. The best ones become reply videos.

## Captions and search

TikTok search reads captions and on-screen text. Use category words, never the
answer: "max cushion running shoes", "stability running shoes", plus
#runningshoes #runtok #guesstheshoe. `check-guess.mjs` fails a caption or hint
that names the brand or the model.

## How we'll know it's working

After 12 Guess videos (about four weeks), check TikTok analytics. These are
starting targets, not industry benchmarks; reset them after the first month.

- **Watched to the end:** at least 60% average watch time, since the payoff is the reveal.
- **Guesses:** at least 1 comment per 100 views.
- **Reach:** median views rising week over week.

If watch time is low, cut to four clues (about 18 seconds). If comments are low,
ask a sharper question ("Which clue gave it away?"). If one series does twice as
well as the others, give it more slots.

## Shoe X-Ray: one 3D shoe for the site and TikTok

Another session's plan, `SHOE_XRAY_PLAN.md` (Dec 23, not committed yet), builds a
3D model for every shoe page by tracing the real outline from our product photos.
The two plans should use one shape engine, not two:

- **The game keeps the generic shoe** for the early clues, as Jon asked: no
  branding, nothing that gives it away.
- **The traced outline becomes the final clue.** "Clue 6: the silhouette." The
  generic shoe morphs into the real shape, which is the most satisfying moment
  the format could have. It replaces the hand-written hint once the outline exists.
- **The reveal points to the X-Ray:** "Turn it around and cut it open at
  runnertoolkit.com". The video and the site then look like the same product.

Until the outlines exist, the hint carries the last clue.

## Phase 2: the daily game on the site

The same clue engine can run a daily puzzle on runnertoolkit.com, one shoe a
day. That gives TikTok viewers a reason to tap the bio link, and gives free
accounts a reason to exist: keeping a streak. Build it once the videos show
people like the game.

## What it needs from Jon

1. The TikTok account (steps from Dec 21: hello@runnertoolkit.com, @runnertoolkit, Business account).
2. Watch the two samples and say go, or what to change.
3. Optional: a 2-second "Guess the shoe" in your own voice to open every video.
   A real voice makes a faceless channel feel like a person runs it.

## Files

- `scripts/social/guess/clues.mjs`: builds the clue ladder from the live catalog.
- `scripts/social/guess/hints.json`: the final hints, each with the catalog text that backs it.
- `scripts/social/guess/render.html` and `render.mjs`: the 3D video (three.js r171, vendored, MIT).
- `scripts/social/guess/check-guess.mjs`: fails a post whose clues no longer match the catalog, or that gives the answer away.
- `content/social/guess/<item_key>.json` is committed; the `.mp4` and `.cover.jpg` are rebuilt, not kept in git.

## Sources

- [TikTok Community Guidelines: Integrity and Authenticity](https://www.tiktok.com/community-guidelines/en/integrity-authenticity) (unoriginal content, AI labels, spam, automation)
- [TikTok For You feed eligibility standards](https://www.tiktok.com/community-guidelines/en/fyf-standards) (released Aug 25, effective Sep 24, 2026)
- [TikTok: labeling AI-generated content](https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content)
- [Buffer: using TikTok with Buffer](https://support.buffer.com/articles/using-tiktok-with-buffer-oGEroY9Of2) (direct publishing on the free plan)
- [Hootsuite: how the TikTok algorithm works in 2026](https://blog.hootsuite.com/tiktok-algorithm/) (watch time, rewatches, comments; third-party)
