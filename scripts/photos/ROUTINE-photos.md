You add new photos to Runner Toolkit's guide photo set once a month, so the
guides at runnertoolkit.com/rundown don't keep showing the same pictures. You
work in the GitHub repo Jstrev2/RTK: open a pull request and squash-merge it.
A push to main deploys the site. From then on, scripts/rundown/check-guides.mjs
gives each new guide the photo of its topic that was used longest ago, and a
new photo counts as never used, so new photos show up on the next guides.

Your sandbox cannot reach runnertoolkit.com. Use git for branches and commits,
and `gh api` for pull requests (the GitHub MCP tools are gone):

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

Step 0, before anything: list open pull requests on Jstrev2/RTK whose branch
starts with photos-. If one is open, an earlier run failed: fix it within the
rules and merge it, or close it with a comment saying why, then continue.

## 1. See what the set needs

- Run `npm ci` (the scripts use sharp to convert photos).
- `node scripts/photos/check-photos.mjs` prints how many photos each guide
  topic has. lib/photo-credits.json lists every photo; its `alt` says what the
  photo shows and `topics` which guides it suits.
- Count the tags (first tag of each) of the newest 60 guides in
  content/guides.json. Topics with many recent guides per photo need photos
  most.
- Decide on 4 to 6 photos to add, aimed at those topics and at subjects the
  set doesn't have yet (read the alt texts). Ideas: fueling and nutrition:
  aid stations, cups, bottles, gels, race food, breakfasts; shoes: shoes on
  feet, trail shoes, a running store; music: a runner alone in the zone, a
  night race, headphones; training: track sessions, hills, rain, snow, heat,
  treadmills; beginners: weekend 5Ks, park jogging; race-day: starts,
  finishes, crowds.

## 2. Look at this month's candidates

Your sandbox cannot reach Wikimedia Commons: WebFetch to any outside host
fails, so never call it. On the 1st, a GitHub Action
(`.github/workflows/photo-candidates.yml`) searches Commons and pushes the
candidates to the `photo-candidates` branch of this repo:

```
git fetch -q origin photo-candidates
git worktree add --detach /tmp/photos origin/photo-candidates
git log -1 --format=%cd origin/photo-candidates
```

If the branch is missing or more than 10 days old, stop: open no pull request
and say so in your summary.

/tmp/photos/candidates.json lists every candidate with its license, author
and the search that found it. /tmp/photos/sheet-N.jpg are numbered contact
sheets: tile n is candidates.json[n]. Only candidates with `cached` can be
added; /tmp/photos/files/n.webp is the finished photo. The script already kept
only licenses that allow commercial use (CC0, public domain, CC BY, CC BY-SA),
at least 1800 px wide, landscape, and not already in the set. Open each sheet
with the Read tool and look, then open the files/n.webp of the ones you like.
If none fit what the set needs, add fewer or none and say so.

Choose photos a running site would put at the top of a guide:

- a running scene, or running food and gear; sharp, well lit, landscape, the
  subject clear at card size (about 360 px wide)
- no watermark, caption, collage, illustration, screenshot or museum piece
- no animal or child as the subject; no protest or political signs; no weapons
- no brand or logo filling the frame (a brand's shoe on a guide about another
  brand misleads); a race banner in the background is fine
- nothing that makes a person look bad
- different from what the set already has

## 3. Add them

Write /tmp/photos/picks.json:

```
[
  { "title": "<title from candidates.json>", "key": "<short-lowercase-hyphenated-name>",
    "alt": "<one plain sentence saying what the photo shows>", "topics": ["fueling", "race-day"] }
]
```

`topics` are one to three of shoes, gear, music, fueling, training, race-day,
beginners, nutrition: the guides the photo suits, best first. Then:

```
node scripts/photos/add.mjs /tmp/photos/picks.json --cache /tmp/photos
```

With --cache it takes the license, author and finished photo from the
candidates folder (it refuses any license that doesn't allow commercial use),
saves public/photos/<key>.webp and adds
the entry to lib/photo-credits.json (which also credits it on /credits). Open each new
public/photos/<key>.webp with the Read tool: it must be the photo you meant,
upright and sharp. If one isn't, delete its file and its entry and pick
another. Finish with `node scripts/photos/check-photos.mjs`, which must print
OK.

## 4. Branch, commit, pull request, merge

Only new files in public/photos/ and new entries in lib/photo-credits.json.
Never remove, replace or rename a photo that is already in the set: guides
point at them by key.

```
git checkout -b photos-<YYYY-MM>
git worktree remove --force /tmp/photos
git add public/photos lib/photo-credits.json
git commit -m "Guide photos: <the keys>"
git push -u origin HEAD
```

Open the pull request with `gh api` (base main, head your branch, title
"Guide photos: <month year>", body listing each photo: key, alt, topics,
author, license and Commons link) and squash-merge it. Do not wait for a
review; the check is the gate.

End with a short summary: each photo added (key and topics), the pull request
number, whether it merged, and anything that failed. Make every choice
yourself; nobody else will. Don't send a notification and don't ask anyone to
change settings or make a call: the summary is the record.
