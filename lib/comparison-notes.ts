// A buying decision for one exact pair. Keep the sources beside the claims
// and update the date only after checking the comparison again.
type Note = {
  checked: string;
  question: string;
  lead: string;
  choices: [string, string][];
  limit: string;
  sources: [string, string][];
  lab?: boolean;
};

const notes: Record<string, Note> = {
  "altra-escalante-4-vs-altra-escalante-5": {
    checked: "2026-12-29",
    question: "Is the 5 still as flexible?",
    lead: "Keep the Escalante 4 for its easy bend. The 5 costs $10 more and trades some flexibility for thicker rubber and a livelier EGO foam.",
    choices: [
      ["Stick with the 4", "If you like how the sole folds under your toes, the 4 took 8.2 N of force to bend 30° in RunRepeat’s lab. The 5 took 10.1 N, about 23% more."],
      ["Try the 5", "RunRepeat measured higher energy return in the updated foam. The redesigned collar and brushed tongue are worth trying if the 4 rubbed at your ankle or laces."]
    ],
    limit: "Both list 24 mm under the heel and forefoot. Neither gives you a raised heel. The bend test measures stiffness, and the extra rubber alone can’t tell you how many miles you’ll get.",
    lab: true,
    sources: [
      ["RunRepeat · bend and foam tests", "https://runrepeat.com/altra-escalante-5"],
      ["Running Warehouse · collar and tongue", "https://www.runningwarehouse.com/Altra_Escalante_5/descpage-AESC5M5.html"],
      ["RunRepeat · Escalante 4", "https://runrepeat.com/altra-escalante-4"]
    ]
  },
  "brooks-ariel-gts-24-vs-brooks-ariel-gts-26": {
    checked: "2026-12-29",
    question: "What does the extra $10 buy?",
    lead: "If the Ariel GTS 24 fits, keep it. The $170 Ariel 26 has a revised upper and a heel pull tab. The $160 Ariel 24 already has GuideRails and the same 12 mm drop.",
    choices: [
      ["Stay with the 24", "Both use DNA LOFT v3 on a broad base. If you want more support underfoot, the shared design gives little reason to pay extra."],
      ["Try the 26", "Brooks describes a roomy upper that can accommodate orthotics. Bring your insert and check whether your heel lifts when you walk uphill. Pay the difference if the heel stays put without tightening the laces over your instep."]
    ],
    limit: "The extra mesh padding reported by Find My Footwear was on the men’s Beast 26. We couldn’t verify the same change on the women’s Ariel. Brooks doesn’t specify a sample size on the Ariel pages.",
    sources: [
      ["Brooks · Ariel 24", "https://www.brooksrunning.com/en_us/womens/shoes/road-running-shoes/ariel-gts-24/120414.html"],
      ["Brooks · Ariel 26", "https://www.brooksrunning.com/en_us/womens/shoes/road-running-shoes/ariel-gts-26/120444.html"],
      ["Brooks · 2026 footwear guide", "https://catalogs.asbsports.com/vendors/pdfs/Brooks-Footwear-Spring_26.pdf#page=66"],
      ["Find My Footwear · Beast 26", "https://findmyfootwear.com/brooks-beast-gts-26-review-built-for-max-stability/"]
    ]
  },
  "mizuno-neo-zen-vs-saucony-endorphin-azura": {
    checked: "2026-12-29",
    question: "A soft landing or a quicker roll?",
    lead: "Both list at $150 and 8.5 oz for men. Try the original Neo Zen for easy miles in a stretchy knit, or the Azura for faster runs if you like a pronounced forward roll.",
    choices: [
      ["Neo Zen", "A 6 mm drop leaves 34 mm under the forefoot. RunRepeat found the ENERZY NXT heel very soft and the knit forgiving. Try a turn at an easy jog to see if your heel sinks more than you like."],
      ["Endorphin Azura", "The same 40 mm heel sits over a 32 mm forefoot. The 8 mm drop and curved SPEEDROLL sole give you a firmer roll through toe-off on PWRRUN PB foam. Neither shoe has a plate."]
    ],
    limit: "RunRepeat measured just 0.3 mm between them at the widest point inside the shoes (93.7 vs 94.0 mm). The knit can stretch. If you need a wide size, try a different model before sizing up for width.",
    lab: true,
    sources: [
      ["Mizuno · Neo Zen", "https://usa.mizuno.com/running-mens-mizuno-neo-zen-running-shoe"],
      ["Saucony · Azura", "https://www.saucony.com/en/endorphin-azura/60807M.html"],
      ["RunRepeat · Neo Zen fit", "https://runrepeat.com/mizuno-neo-zen"],
      ["RunRepeat · Azura fit and rocker", "https://runrepeat.com/saucony-endorphin-azura"]
    ]
  },
  "saucony-endorphin-elite-2-vs-saucony-endorphin-pro-5": {
    checked: "2026-12-29",
    question: "Is the Elite worth another $50?",
    lead: "Start with the $240 Endorphin Pro 5 for a first carbon racer. Spend $290 on the Elite 2 only if you already run well on very soft foam.",
    choices: [
      ["Pro 5 for a broader landing", "RunRepeat measured 120.1 mm across the forefoot platform, 3.9 mm wider than the Elite 2. A firmer PWRRUN PB base sits beneath PWRRUN HG. Try this one first if your feet wander on tired legs."],
      ["Elite 2 for a softer ride", "The Elite 2 uses incrediRUN foam and weighs 0.3 oz less per shoe by the listed men’s weights. RunRepeat found the heel could feel wobbly. Test a corner at race pace before committing to it for a marathon."]
    ],
    limit: "Both have carbon plates and an 8 mm listed drop. Platform width tells you how much sole meets the road, not how much room your toes get. Neither weight nor foam tells you which will give you a faster finish.",
    lab: true,
    sources: [
      ["RunRepeat · Elite 2 platform", "https://runrepeat.com/saucony-endorphin-elite-2"],
      ["RunRepeat · Pro 5 platform", "https://runrepeat.com/saucony-endorphin-pro-5"],
      ["Saucony · race shoes", "https://www.saucony.com/en/endorphin-collection/"],
      ["Wildfire Sports · Pro 5 foam", "https://www.wildfiresports.com.au/blog/our-blog/saucony-endorphin-pro-5-review"]
    ]
  },
  "brooks-glycerin-max-3-vs-mizuno-wave-sky-prime": {
    checked: "2026-12-29",
    question: "Which one for a long, easy run?",
    lead: "At $200 each, try the Glycerin Max 3 first for its rolling toe-off. Pick the Sky Prime if you want more foam under the forefoot at the same listed 6 mm drop.",
    choices: [
      ["Glycerin Max 3", "Brooks pairs a curved sole with DNA Rise Tuned foam. Walk, then jog at the slowest pace of your long run. If the rocker carries you forward comfortably even there, you have a reason to choose it."],
      ["Sky Prime", "Mizuno lists 47 mm at the heel and 41 mm in front. That’s 2 mm more at both ends than the Brooks specs. An ENERZY NXT+ top layer sits over an ENERZY NXT base. Check how steady that extra height feels around a bend."]
    ],
    limit: "RunRepeat measured 36.2 mm under the Brooks forefoot, below the listed 39 mm. We don’t have a matching lab measurement for Mizuno. The 2 mm difference on paper can’t predict comfort at mile 15.",
    lab: true,
    sources: [
      ["Brooks · rocker", "https://www.brooksrunning.com/en_us/womens/shoes/road-running-shoes/glycerin-max-3/120505.html"],
      ["RunRepeat · Brooks stack", "https://runrepeat.com/brooks-glycerin-max-3"],
      ["Mizuno · Sky Prime specs", "https://usa.mizuno.com/running-mizuno-sky-prime-mens"],
      ["Mizuno · foam layers", "https://usa.mizuno.com/blog/theinsider/2026/09/09/wave-sky-9-vs-sky-prime-cushioned-running-shoe-right/"]
    ]
  }
};

export const comparisonNotes = new Map(Object.entries(notes));
