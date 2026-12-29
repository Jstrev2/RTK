# Shoe X-Ray: shoes on hold and catalog fixes

## December 29, 2026 update

The pilot now includes 80 shoes. The original notes below describe which measurements and internal parts still need research. They reflect the December 24 review.

- Seven shoes have an unscaled 3D profile. The Kayano 33 and Guide 19 have conflicting figures, the GEL-Excite 11 lacks a forefoot figure, the Cloudrunner 3 and Cloudsurfer 2 exclude the insole, and the Evo SL Woven and Exo use approximate figures.
- Eight show a labeled midsole assembly. They are the 860 v15, Cloudswift 4, Boston 13, Aero Spark, Adios Pro 4 and 5, Metaspeed Ray and Adios Pro Evo 3.
- A later review can promote a profile to a measured cutaway once its measurements are confirmed. The original Kayano draft retains the separate PureGEL reference for that review.

## Original review

What the pilot's review found on December 24, 2026. Nothing here was changed in the catalog. Each fix needs its own source check, in its own change.

The first pilot covered the 30 most popular shoes that passed the original rules. These 16 rank among them and don't pass. "Ours" is heel/forefoot/drop in mm.

## Fix the page, then it can go in

| Shoe | What is wrong | Sources | Next |
| --- | --- | --- | --- |
| `asics-gel-kayano-33` | Ours is 39/31/8 beside a men's weight. ASICS gives men 40/32 and women 39/31. RunRepeat's 39/31 doesn't say whose it is. | [ASICS, men's page](https://www.asics.com/nz/en-nz/gel-kayano-33-mens-1011c167-001): "40-32mm". [ASICS review](https://www.asics.com/nz/en-nz/medical/review/gel-kayano-33-review): "40/32 mm (Men's) and 39/31 mm(Women's)". [Ours](https://runrepeat.com/asics-gel-kayano-33) | Change stack to 40 and forefoot to 32, with ASICS as the source. The trace is done: look at `scripts/xray/held/asics-gel-kayano-33.json` against the page's photo, then add it (SHOE_XRAY.md, step 6) |
| `saucony-guide-19` | Ours is 39/33/6 from one store. Three pages say 35/29. RunRepeat's lab measured 37.4/31.4. | [Ours](https://www.holabirdsports.com/products/saucony-guide-19-mens-fossil-navy). [RunRepeat](https://runrepeat.com/saucony-guide-19), [Doctors of Running](https://www.doctorsofrunning.com/saucony-guide-19-review-2026/) and Road Trail Run | Find Saucony's own figure. If it is 35/29, change ours, then trace |
| `mizuno-wave-rider-30` | The plate sits between two foams and our page names only the top one. The part under the plate would get the wrong name. | [Believe in the Run](https://believeintherun.com/shoe-reviews/mizuno-wave-rider-30-review/): "Enerzy NXT nitrogen-infused foam at the top and EVA at the bottom" | Add the EVA to our midsole text. The wave-shaped plate also needs its own drawing |
| `hoka-solimar-2` | No page we opened says it has no plate, and our catalog copy had no photo address. Ours is 29/25/4; one store says 31/27. | [Ours](https://runrepeat.com/hoka-solimar-2). [Triathlete Sports](https://www.triathletesports.com/hoka-men-s-solimar-2-shoe-2027/) | Get HOKA's own heights and words on the plate |
| `asics-gel-excite-11` | No forefoot height (heel 38, drop 8). The photo shows a pair. | [Ours](https://runrepeat.com/asics-gel-excite-11) | Find a listed forefoot. Don't work it out from the drop |
| `new-balance-fresh-foam-arishi-v4` | 28.1/20.4/8 doesn't add up. | [Ours](https://runrepeat.com/new-balance-fresh-foam-arishi-v4) | Take all three numbers from one listing |
| `new-balance-ellipse` | 37.8/29.9/8 doesn't add up. | [Ours](https://www.t3.com/active/running/new-balance-ellipse-launch-0226) | The same |
| `nike-run-swift-3` | Our heights are marked approximate. | [Ours](https://www.rtings.com/running-shoes/reviews/nike/run-swift-3) | Find Nike's own figure |
| `brooks-addiction-gts-15` | Pages disagree on what the GuideRails are. | [RunRepeat](https://runrepeat.com/brooks-addiction-gts-15): "two hard plastic pieces". [Find My Footwear](https://findmyfootwear.com/brooks-addiction-gts-15-review-max-control/): "an extension of the shoe's cushioning material" | Ask Brooks, or find a cut-open photo |

## Nothing wrong with the page: we can't compare or draw them yet

| Shoe | Why |
| --- | --- |
| `on-cloudrunner-3`, `on-cloudsurfer-2`, `on-cloudmonster-3` | On's heights leave out the insole |
| `on-cloudsurfer-next` | Holes run through the sole. On's [launch sheet](https://press.on-running.com/cloudsurfer-next) also says 30/24 where ours is 37/31, so check whether one leaves out the insole |
| `on-cloudswift-4` | [Three-quarter plate](https://runrepeat.com/on-cloudswift-4) and hollow pods |
| `adidas-adizero-boston-13` | [Rods, not a plate](https://www.fleetfeet.com/products/mens-adidas-adizero-boston-13) |
| `new-balance-fresh-foam-x-860-v15` | Its [thin plastic sheet](https://runrepeat.com/new-balance-fresh-foam-x-860-v-15) is called full length, but a photo of the cut shoe shows it ending before the toe |

## In the pilot, worth a look at the next catalog check

None of these stops an X-ray today. A change to any of them does, until someone reviews the shoe again.

| Shoe | Note |
| --- | --- |
| `nike-vomero-18` | Ours 46/36/10 is [Nike's](https://www.nike.com/a/nike-vomero-18-release). RunRepeat's [lab](https://runrepeat.com/nike-vomero-18) measured 42.5/28.6 |
| `hoka-gaviota-6` | Our midsole text says only CMEVA. The [H-Frame](https://www.marathonsports.com/blog/hoka-gaviota-6-review-max-cushion-meets-max-support) is a second, firmer foam |
| `brooks-adrenaline-gts-26`, `brooks-glycerin-23-gts` | StrideIndex lists 39/29 and [39/31](https://strideindex.com/shoes/brooks-glycerin-gts-23/). Ours, 36/26 and 38/30, are what stores quote |
| `brooks-ghost-18` | RunRepeat's lab measured a 12.2 mm drop, ours is Brooks's 10. If anyone records that lab result as `measured`, the page calls the heights disputed and the X-ray goes away, as it should |
| `saucony-endorphin-speed-5` | The [store page](https://www.holabirdsports.com/products/saucony-endorphin-speed-5-mens-black-vo2) behind its plate quote didn't open on a second visit. Road Trail Run also calls the nylon plate full length |
