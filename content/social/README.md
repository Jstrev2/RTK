# Social queue: two weeks of X and TikTok

**Status: waiting for Jon's approval. Nothing has been posted or scheduled.**

Two weeks, December 21, 2026 to January 3, 2027: 10 X posts and 6 TikTok
videos that ask runners about their favorite shoes and running music. Four of
the X posts are polls. Three of the 16 posts mention Runner Toolkit (x07, x09,
tt06); the limit is 1 in 4.

**New, Dec 23: Guess the Shoe.** `TIKTOK_PLAN.md` is the TikTok plan: a 3D
guessing game built from the catalog, three a week. Two sample videos are in
`guess/` (rebuild them with `node scripts/social/guess/render.mjs <item_key>`).
The six slideshows below become fillers, and their dates need moving.

## What to look at

- `schedule.md`: every post in posting order, with its date, time and full caption.
- `tiktok/`: the six videos (`.mp4`, 1080x1920, 12 to 24 seconds), a cover
  frame for each (`.cover.jpg`), and a `.md` with the caption, slide text and
  photo credits.
- `x/`: one `.md` per post with the text, poll options or image, alt text and
  credit; four posts have a `.jpg` (1600x900).
- `credits.md`: every photo, its license, its Commons page and what was changed.

To approve, reply with "approved" or with changes by post id ("tt02: drop the
Mariah line").

## After approval

- **X:** schedule each post from the composer (the calendar icon). Polls
  schedule the same way. Paste the alt text from the post's `.md` with the image.
- **TikTok:** upload each `.mp4` in TikTok Studio and use Schedule. The videos
  are silent: add a sound in TikTok's editor, or post them as they are. On a
  business account TikTok only offers its Commercial Music Library. tt02 and
  tt04 list an optional poll sticker; stickers are added in the app's editor.
- Times are Central and are suggestions. X posts go out in the morning,
  videos in the evening, except Christmas Eve and New Year's Day at 11:00 AM.

## Rules the copy follows

- `CONTENT_VOICE.md`: plain and specific, no em or en dashes, no exclamation
  marks, no "I" or "my", none of the banned phrases. One rule doesn't carry
  over: guides never ask questions in the body, and these posts exist to ask them.
- Numbers come from the site's data or code, noted under "Where the facts come
  from" in the post's `.md` (x01 prices and weights, x07 and tt06 step math).
- Only the three posts marked "mentions site" name Runner Toolkit or say
  "we/our". The rest stand on their own.
- Every photo comes from the site's Wikimedia Commons set and is public domain,
  CC0 or CC BY (no share-alike), credited on screen and in `credits.md`. Number
  and bib cards were made for these videos and use no outside images.

## Changing something

Edit the copy in `queue.json`, then:

```
python scripts/social/build.py            # renders the media, rewrites every .md here
python scripts/social/build.py tt02       # re-render one post
node scripts/social/check-social.mjs      # voice, limits, mentions, video specs, credits
```

`build.py` needs Pillow, fontTools with brotli, and ffmpeg (on PATH or
`pip install imageio-ffmpeg`). The `.mp4` and `.jpg` files aren't kept in git
because the script rebuilds them from the repo's photos and fonts.
