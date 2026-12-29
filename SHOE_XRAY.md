# Shoe X-Ray

On some shoe pages a runner can see where the heel, forefoot and drop numbers come from: a drawing of the sole cut open, and a 3D shoe to turn, pull apart and cut. It opens from "View in 3D" on the photo.

## Finding the models

Use [3D only](/shoes?3d=1) with any run type. The filter uses the same eligibility check as the individual shoe page. It combines with the existing sort, search, saved shoes and other filters.

After a popularity refresh, run `node scripts/xray/coverage.mjs`. The pilot covers the first 22 Daily, Speed and Race results and 12 Long Run and Recovery results in both the default grid and the current versions. The check also includes the first 20 and 10 respectively before the older-version adjustment and the top 30 overall by raw popularity. A shoe may appear in multiple categories. Pass `--images <dir>/photos.json` to verify the current photo addresses.

## Views and evidence

- A **measured cutaway** shows Whole, Explode and Cut open. Only the three labeled measurements use the catalog dimensions.
- An **unscaled profile** shows Whole and Explode. The page and fallback explain why measurements are unavailable. The renderer estimates an insole position inside the photo outline only to construct the mesh. It omits measurement bars, labels, height comparisons and Cut open. Only verified unplated shoes without separate inserts or rails can use this option. An explicit `profile` reason is required. Failed measured models never switch modes automatically.
- An **integrated component** is part of the midsole. The label identifies the hardware, including rods, perimeter rims and partial plates. The renderer never inserts a full sheet for those designs. The foam layer explains this in Explode. Surface details such as pod openings and the Alphafly air units are illustrated.

## What is real and what is drawn

| To scale | Traced from the product photo | Our drawing |
| --- | --- | --- |
| Heel height, forefoot height and drop, on a shoe 305 mm long | The outside outline, the line where foam meets upper, colors, rubber along the side | Width, the inside of the shoe, the path of a plate, the size and place of gel, air and firmer foam, the tread, the shape of the tongue and laces, everything on the side the photo doesn't show |

- Numbers always come from the shoe page's own row and `data/shoe-facts.json`. `data/shoe-xray.json` never supplies one.
- The foam's name is the page's own midsole text. A plate is drawn only when the page lists one and a page we opened says so.
- Heel and forefoot are the thickness of the sole, from the bottom of the outsole to where the foot sits. The orange part of the forefoot line is the drop: what the heel has on top. Many soles curve up at one of the two points, so the footbed itself can stand higher or lower off the ground than those numbers. That is why no level line joins them.
- We draw them 12% and 75% along the outside length, the points World Athletics measures at. The published figures don't always say where they were taken.
- Two foams on one shoe are drawn as one piece unless a plate parts them, and the page says so.
- Under a measured drawing and in its 3D view it says "Listed heights to scale. The inside is our drawing." Nothing may suggest a scan.
- Logos are left out. We make no claim about fit, ride, injury or speed.

## Which shoes get one

`xrayHold()` in `lib/shoe-xray.ts` decides when the page is built (pages are kept for a day), and says why in words. A shoe needs:

1. measurements that meet the rules below for the full cutaway, or a reviewed profile with a reason for withholding the measurements.
2. a dated source confirming the plate status for that version. Use `none`, `full` or `integrated`. An integrated component needs an explicit name and matching evidence.
3. every color, painted area and inner part in its entry sound: real names, inside the foam, clear of the plate. Most mistyped numbers in the outline are caught too, but not small ones: only the overlay shows those. The page leaves the X-ray off instead of breaking;
4. a reviewed trace of the photo that is on the page now. A new photo gets a new version in its address, and the X-ray goes away until someone looks again;
5. the page still saying what it said at the review. Each entry keeps the heel, the forefoot and the page's words for the plate from that day. If the page moves to other heights, even ones that add up, or from a nylon plate to a carbon one, the X-ray goes away until someone looks again. Those kept numbers are only compared, never drawn;
6. real dates, none of them in the future (days are counted in UTC), and evidence that says it: a page on the public web, and words that name no plate, a full-length plate of the specified material or the integrated component.

If anything fails, the page looks as it did before: no button, no drawing, no gap. The script, the page and the marks on other pages all ask this one function.

Shoes on hold, with sources and what to fix first: `SHOE_XRAY_REVIEW.md`.

**When pages disagree on the heights.** The code only knows about a lab that is far off. A person settles the rest before a shoe goes in:

- The brand's own page wins. If it says something else than ours, fix our page first.
- Brands often list men and women apart. Our weights are men's, so the heights must be too. In December 2026 this held back the Gel-Kayano 33: our 39/31 is ASICS's figure for women, and men get 40/32.
- If the brand's page can't be read, ours must match the figure most pages quote as the brand's. One store that is a millimeter or two off is normal: Running Warehouse measures its own.

## On other pages

A card or a promo may only point at an X-ray the shoe's page has right now. Ask on the server, with the cards the page already loaded:

```tsx
import { hasXray, xrayCardIds } from "@/lib/shoe-xray";
import XrayPicture from "@/components/xray-picture";

const now = Date.now();
const cards = await loadShoeCards();           // cached as before, no extra request
const withXray = xrayCardIds(cards, now);      // string[], all a grid in the browser needs
const ready = hasXray(ghostCard, now);         // boolean, for one shoe
<XrayPicture card={ghostCard} now={now} />     // the drawing alone, or nothing at all
```

- It reads `id`, `name`, `stack`, `drop`, `toeBox`, `cushion` and `image` of a `ShoeCard`, and turns `image` into the page's `imageUrl` itself. The forefoot height, the plate and any lab's figures aren't on a card. They come from `data/shoe-facts.json`, as on the page.
- No heel height, drop or photo means no. A row without a toe box or cushion reads as standard and moderate, as on the shoe page. Give it whole cards from `loadShoeCards` or `shoeToCard`, not trimmed ones.
- Link to `/shoes/<id>#xray`. That opens the drawing. 3D is one tap further, and no address opens it.
- `lib/shoe-xray.ts` is server only: a browser file that imports it fails the build. Hand the browser ids or booleans, never a model.
- `/shoes` is rebuilt every 6 hours and a shoe page every day. The daily sync refreshes both at once when a shoe changes. In between, a mark can be a few hours out of step. The link then lands at the top of a normal shoe page.
- To see a mark go away in a test: `hasXray({ ...card, stack: 37, drop: 11 })`, `hasXray({ ...card, image: card.image + "0" })`, or a `now` before the review.

## The view

- Whole, Explode, Cut open. Turn, zoom and Reset work by finger, mouse, buttons and keys.
- Picking a layer darkens the others. A tint would not show on a shoe of the same color. A plate is purple because nothing else is: yellow marks a height, orange the drop.
- On a wide, low screen the heights stand beside the shoe instead of over and under it, and layer names use both sides. The controls stay on one line and the notes move up beside Close. Lower than about 230 pixels, or 360 on a narrow screen, the viewer scrolls.
- Turning the phone keeps how far you had turned and zoomed the shoe.
- It draws only while something moves, and closing it gives the phone its memory back.
- Closing puts the page back where it was, with the keyboard on the button that opened it.

## Files

| File | What |
| --- | --- |
| `data/shoe-xray.json` | Traces, colors and evidence, by shoe id |
| `lib/shoe-xray.ts` | The rules, and what the page hands to the drawing |
| `lib/shoe-shape.ts` | The shape as plain maths. The drawing and the 3D shoe both use it |
| `components/shoe-cutaway.tsx` | "Inside the sole" on the shoe page, made on the server. Works without JavaScript |
| `components/cutaway-art.tsx` | The drawing in it |
| `components/xray-picture.tsx` | The drawing alone, for another page |
| `components/shoe-xray/open.tsx` | The buttons, the dialog and the way out when 3D fails. All a page loads up front |
| `components/shoe-xray/stage.tsx`, `scene.ts`, `build.ts` | The 3D view (three.js 0.170). Loaded with the first tap |
| `components/shoe-xray/words.ts` | What is to scale, in the words both views use |
| `app/api/xray/[id]/route.ts` | One shoe's colors for the 3D view, fetched with the first tap. A static file made with the build: no database |
| `scripts/xray/` | Tools and tests. `fixtures.json` holds shoes that are only for the tests, `held/` traces that wait for a catalog fix |

## Check it

```
node scripts/xray/check.mjs          # is every listed shoe fit to show, and is it still the shoe that was traced?
node scripts/xray/test.mjs           # the numbers, measured on the drawing and the 3D meshes, every rule, and cards against pages
node scripts/xray/coverage.mjs       # check coverage after changes to ranks or versions
node scripts/xray/test-ui.mjs http://127.0.0.1:3100                    # a local site, in Chrome
node scripts/xray/test-ui.mjs http://127.0.0.1:3100 --browser webkit   # and in WebKit
node scripts/xray/measure.mjs <before origin> <after origin>           # what it costs a visitor
node scripts/check-3d-marks.mjs http://127.0.0.1:3100                  # every card's 3D mark against its page
```

The first three can run offline. `npm run check:tools` includes the registry and geometry checks.

`test-ui.mjs` and `measure.mjs` need a finished build (`next build`, `next start`), not the dev server.

`check.mjs --images <json> --photos <dir>` also compares photo versions and fingerprints. Run it after shoe specs or photos change. The page does its own check either way.

### On real phones

Not done yet. The browser tests imitate a phone, which is not the same. On an iPhone in Safari and an Android phone in Chrome, on Ghost 18 and Endorphin Speed 5:

1. Tap "View in 3D". The shoe shows within a few seconds, sharp and in the photo's colors.
2. Turn it with one finger, zoom with two. It stays smooth and the page behind doesn't move.
3. Whole, Explode, Cut open. Every label can be read and the numbers match the page.
4. Turn the phone on its side and back in each view. Nothing is cut off, also with the address bar showing.
5. Close with the X, then open and use the phone's own Back. Each time you are back on the shoe page, where you were.
6. Open and close it ten times, switch to another app and return. It still works and the phone doesn't get hot.
7. Low power mode, largest text size, reduced motion, then VoiceOver or TalkBack.
8. Ghost 17 has no button.

Write down phone, system and browser version, and what went wrong.

## Add another shoe

1. **Is it allowed?** Put the id through the list above. Check the plate and heights before choosing a measured cutaway or unscaled profile.
2. **Evidence.** Open a page that says what is in the sole of that exact version. Copy the words, the address and the date. "We found nothing about a plate" is not "None".
3. **Photo.** Save the page's photo as `<dir>/photos/<id>.webp`, and its address in `<dir>/photos.json` as `{ "<id>": { "url": "<image_url>" } }`. For an oblique shot or pair, keep the catalog photo and use a single side view of the exact version for the trace. Record its source and original SHA-256 in `photo.reference`. Use `--references <dir>` for overlays with those originals stored as `<id>.image`. Set `flip` for a toe pointing left.
4. **Grids.** `node scripts/xray/photo.mjs <dir>/photos <dir>/grids <id>` prints the shoe's box and draws a percent grid over it. Add `--flip` when the toe points left. Check that the box touches the shoe, not its shadow; `--box` corrects it.
5. **Trace.** Write `<dir>/traces/<id>.json`. Copy the shape of an entry in `data/shoe-xray.json`; the types in `lib/shoe-shape.ts` explain each part. Never paint a logo. Rubber of two colors: give a pad its own color as a fourth value.
6. **Look.** `node scripts/xray/overlay.mjs <dir>/photos <dir>/overlays --traces <dir>/traces <id>`, then open both pictures at full size. The pink line must sit on the shoe all round and the colors must make it that shoe. Fix and repeat.
7. **Add.** `node scripts/xray/add.mjs <dir>/photos <dir>/traces/<id>.json`, then `check.mjs` and `test.mjs`. This writes down the heights and the plate the page has now as reviewed, so do it only after looking. Use it again, after looking again, when a page changed.
8. **See it on the page.** `node scripts/xray/shots.mjs http://127.0.0.1:3100 <out> --sizes small,phone,desktop <id>` and check all available views. `sheet.mjs` puts every shoe on one page for someone else to look through.

## Is it worth more shoes?

Events and the 30-day questions are in `ANALYTICS.md` under "Shoe X-Ray".
