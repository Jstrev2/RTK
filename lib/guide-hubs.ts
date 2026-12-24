/*
 * How the guides are arranged.
 *
 * December 2026: /rundown was one wall of 156 photo cards, newest first, with
 * eight overlapping topic chips. Nobody could find anything in it. Now every
 * guide has a home: six topics, each split into a few plain-language
 * sections, plus four race pages that put the guides, charts and tools for
 * one distance in the order a runner needs them.
 *
 * Sections list slugs by hand, best first. A guide the daily routine adds
 * later isn't listed yet, so placeGuide() puts it in the closest section by
 * its slug and first tag, at the end. Nothing breaks if it is never listed.
 */

export type HubSection = { id: string; title: string; slugs: string[]; match?: RegExp };
export type GuideHub = {
  /** Address: /rundown/tag/<slug>. Kept from the old topic pages. */
  slug: string;
  label: string;
  heading: string;
  blurb: string;
  /** What to read in what order, said the way you'd tell a friend. */
  intro: string;
  /** Frontmatter tags whose unlisted guides land here. */
  tags: string[];
  /** Read these first; shown on /rundown. */
  start: string[];
  tool: { href: string; label: string };
  data: { href: string; label: string }[];
  sections: HubSection[];
  /** Section for a new guide that no section's pattern matches. */
  fallback: string;
};

export const GUIDE_HUBS: GuideHub[] = [
  {
    slug: "beginners",
    fallback: "first-weeks",
    label: "New to running",
    heading: "New to running",
    blurb: "Your first weeks, your first shoes and what the distances mean.",
    intro: "Start with the two-week plan, then Couch to 5K. Go slower than feels right: if you can't talk, ease off or walk. You need one decent pair of shoes and nothing else, so leave the rest of the shopping until you know you like this.",
    tags: ["beginners"],
    start: ["how-to-start-running", "couch-to-5k-the-first-eight-weeks", "best-running-shoes-for-beginners"],
    tool: { href: "/tools/shoe-selector", label: "Find my first shoes" },
    data: [
      { href: "/pace-chart/5k", label: "5K pace chart" },
      { href: "/shoes/best/running-shoes-under-100", label: "Running shoes under $100" }
    ],
    sections: [
      { id: "first-weeks", title: "Your first weeks", slugs: ["how-to-start-running", "couch-to-5k-the-first-eight-weeks", "how-many-rest-days-a-week-for-runners", "zone-2-running-how-slow-how-long", "run-walk-playlist-for-beginners"], match: /start-running|couch|first-(run|week)|walk/ },
      { id: "distances", title: "How far is that?", slugs: ["how-many-miles-is-a-5k", "how-many-miles-is-a-10k", "how-long-is-a-half-marathon", "how-many-laps-is-a-mile-on-a-track"], match: /how-(many-miles-is|long-is|many-laps)|miles-is|average/ },
      { id: "first-kit", title: "Your first kit", slugs: ["best-running-shoes-for-beginners", "what-is-a-daily-trainer", "running-shoe-sizing-half-size-up", "good-running-shoes-under-120", "running-shoes-under-100-that-hold-up", "running-with-headphones-safely"] }
    ]
  },
  {
    slug: "shoes",
    fallback: "buying",
    label: "Shoes",
    heading: "Shoes",
    blurb: "Fit first, then the job the shoe has to do, then the price.",
    intro: "Fit comes first, because no foam makes up for a shoe that's half a size short. Then buy one daily trainer and run in it until it's done. A second pair is nice. Race shoes can wait until there's a race. If you're stuck between two shoes, go to This shoe or that one.",
    tags: ["shoes", "gear"],
    start: ["what-is-a-daily-trainer", "running-shoe-sizing-half-size-up", "how-long-do-running-shoes-last"],
    tool: { href: "/tools/shoe-selector", label: "Find my shoes" },
    data: [
      { href: "/shoes", label: "Every running shoe" },
      { href: "/shoes/best", label: "Best shoes by need" }
    ],
    sections: [
      { id: "fit", title: "Fit your foot", slugs: ["running-shoe-sizing-half-size-up", "wide-feet-running-shoes", "running-shoes-for-flat-feet", "running-shoes-for-high-arches", "stability-shoes-vs-neutral-do-you-need-support", "running-shoes-for-heavier-runners", "how-to-lace-running-shoes-for-heel-slip-and-pressure"], match: /feet|foot|arch|siz|lace|fit|stability/ },
      { id: "job", title: "Match the run", slugs: ["what-is-a-daily-trainer", "shoe-rotation-two-pairs", "recovery-run-shoes", "lightweight-trainers-for-faster-days", "max-cushion-running-shoes-who-they-help", "super-trainers-explained", "treadmill-running-shoes", "running-shoes-for-rain", "winter-running-shoes", "running-shoes-for-walking-all-day"], match: /trainer|rain|winter|treadmill|recovery|trail|walking/ },
      { id: "versus", title: "This shoe or that one", slugs: [], match: /-vs-|alternatives/ },
      { id: "race-shoes", title: "Race shoes", slugs: ["how-to-choose-your-first-racing-shoe", "marathon-race-shoe-plated-unplated-or-trainer", "half-marathon-shoes-what-to-wear-on-race-day", "5k-and-10k-race-shoes", "carbon-plate-shoes-for-non-elite-runners", "should-you-run-in-your-race-shoes-before-race-day"], match: /race-shoe|racing|carbon/ },
      { id: "specs", title: "What the specs mean", slugs: ["heel-drop-explained-4mm-vs-10mm", "what-stack-height-means-and-the-40mm-rule", "rocker-running-shoes-explained", "running-shoe-weight-how-much-does-an-ounce-cost-you", "zero-drop-running-shoes-transition-plan"], match: /drop|stack|rocker|weight|foam/ },
      { id: "buying", title: "Buying and care", slugs: ["last-years-running-shoe-model-what-changes", "good-running-shoes-under-120", "running-shoes-under-100-that-hold-up", "buy-running-shoes-online-without-a-fitting", "how-long-do-running-shoes-last", "how-to-clean-running-shoes", "spring-2026-shoe-releases"] }
    ]
  },
  {
    slug: "fueling",
    fallback: "products",
    label: "Fuel",
    heading: "Fuel",
    blurb: "How much, when, and which packet.",
    intro: "Under an hour, water is plenty. Past that, the one number that matters is carbs per hour, so read that guide first and the rest will make sense. Then pick something your stomach likes and practice with it on long runs. Which brand comes last.",
    tags: ["fueling", "nutrition"],
    start: ["carbs-per-hour-for-runners-30-60-90-grams", "how-many-gels-for-a-marathon", "gels-vs-chews-vs-drink-mix-for-running"],
    tool: { href: "/tools/fueling", label: "Plan my fuel" },
    data: [
      { href: "/fuel", label: "Every gel, chew and drink mix" },
      { href: "/fuel/best/cheapest-gels", label: "Cheapest gels" }
    ],
    sections: [
      { id: "how-much", title: "How much and when", slugs: ["carbs-per-hour-for-runners-30-60-90-grams", "how-many-gels-for-a-marathon", "how-many-gels-for-a-half-marathon", "do-you-need-gels-for-a-10k", "how-long-before-a-run-to-take-a-gel", "caffeine-before-a-race-how-much-and-when", "ultramarathon-fueling-basics"], match: /how-many-gels|carbs-per|how-long-before|caffeine-before/ },
      { id: "drink", title: "Water, salt and heat", slugs: ["how-much-water-per-hour-on-long-runs", "how-to-calculate-your-sweat-rate", "do-you-need-electrolytes-on-a-one-hour-run", "how-to-fuel-a-run-in-hot-weather", "what-to-drink-during-a-half-marathon"], match: /water|sweat|electrolyte|hot|heat|hydrat|drink-during/ },
      { id: "meals", title: "Before and after", slugs: ["what-to-eat-before-a-long-run", "what-to-eat-the-night-before-a-marathon", "race-morning-breakfast", "running-on-an-empty-stomach", "coffee-before-running", "post-run-recovery-food"], match: /eat|breakfast|food|coffee|stomach-when|empty/ },
      { id: "stomach", title: "Getting it down", slugs: ["why-gels-upset-your-stomach-and-what-to-change", "train-your-gut-race-fueling", "how-to-take-a-gel-while-running", "how-to-carry-gels-while-running", "gel-flavors-how-to-pick-one-for-race-day", "real-food-vs-gels-on-long-runs", "race-day-fueling-mistakes", "do-energy-gels-expire"], match: /stomach|gut|carry|take-a-gel|flavor|mistake/ },
      { id: "products", title: "Which product", slugs: ["gels-vs-chews-vs-drink-mix-for-running", "best-drink-mixes-by-carbs-per-serving", "best-chews-for-running", "best-energy-bars-for-long-runs", "energy-waffles-vs-gels", "cheapest-gels-per-25-grams-of-carbs", "gels-with-40-grams-of-carbs-or-more", "gels-with-the-most-caffeine", "gels-with-the-most-sodium", "electrolyte-tablets-and-capsules-with-the-most-sodium", "glucose-fructose-gels-and-the-2-1-ratio"] },
      { id: "brands", title: "Brand against brand", slugs: [], match: /-vs-/ }
    ]
  },
  {
    slug: "training",
    fallback: "week",
    label: "Training and pace",
    heading: "Training and pace",
    blurb: "How far, how often and how fast.",
    intro: "Most of your miles should be easy, and most people run them too fast. Read the zone 2 guide first, then work out how many days and miles suit you. Pace charts and cadence are for when you have a time in mind.",
    tags: ["training"],
    start: ["zone-2-running-how-slow-how-long", "how-many-miles-a-week-to-train-for-a-marathon", "how-many-rest-days-a-week-for-runners"],
    tool: { href: "/tools/pace-calculator", label: "Work out my paces" },
    data: [
      { href: "/pace-chart", label: "Pace charts by race" },
      { href: "/pace-chart/treadmill", label: "Treadmill pace chart" }
    ],
    sections: [
      { id: "week", title: "Build the week", slugs: ["how-many-rest-days-a-week-for-runners", "how-many-miles-a-week-to-train-for-a-marathon", "longest-run-for-a-half-marathon", "zone-2-running-how-slow-how-long", "shoe-rotation-two-pairs"] },
      { id: "pace", title: "Find your pace", slugs: ["pace-for-a-2-hour-half-marathon", "marathon-pace-for-a-3-30-finish", "how-to-pace-a-10k", "boston-qualifying-times-and-the-pace-each-one-takes", "treadmill-pace-vs-outdoor-pace-1-percent-incline"], match: /pace|time|split|faster|treadmill/ },
      { id: "cadence", title: "Stride and cadence", slugs: ["how-to-find-your-running-cadence", "running-cadence-by-pace-chart", "180-steps-per-minute-running-cadence", "running-with-a-metronome-for-cadence"], match: /cadence|metronome|stride|form/ }
    ]
  },
  {
    slug: "race-day",
    fallback: "miles",
    label: "Race day",
    heading: "Race day",
    blurb: "The last week, the morning and the miles.",
    intro: "Nothing new on race day. That covers shoes, breakfast and gels. Sort the day before, eat what you always eat, and start slower than you want to. If you've picked a distance, its race page has all of this in order.",
    tags: ["race-day"],
    start: ["race-morning-breakfast", "race-day-fueling-mistakes", "should-you-run-the-day-before-a-race"],
    tool: { href: "/tools/pace-calculator", label: "Print a pace band" },
    data: [
      { href: "/pace-chart", label: "Pace charts by race" },
      { href: "/tools/attire-guide", label: "What to wear for the weather" }
    ],
    sections: [
      { id: "day-before", title: "The day before", slugs: ["should-you-run-the-day-before-a-race", "what-to-eat-the-night-before-a-marathon", "how-to-carry-gels-while-running", "should-you-run-in-your-race-shoes-before-race-day"], match: /before/ },
      { id: "morning", title: "Race morning", slugs: ["race-morning-breakfast", "coffee-before-running", "caffeine-before-a-race-how-much-and-when", "warm-up-playlist-how-long-and-how-slow"], match: /morning|warm/ },
      { id: "miles", title: "During the race", slugs: ["how-to-pace-a-10k", "pace-for-a-2-hour-half-marathon", "marathon-pace-for-a-3-30-finish", "race-day-fueling-mistakes", "how-to-take-a-gel-while-running", "what-to-drink-during-a-half-marathon", "race-day-music-rules-earbuds-and-when-to-go-without", "finish-kick-songs-last-mile"] }
    ]
  },
  {
    slug: "music",
    fallback: "build",
    label: "Music",
    heading: "Music",
    blurb: "Find your beat, then build the list.",
    intro: "Find your cadence first: count your steps for a minute, or let a pace guide estimate it. Then pick songs at that beat, or half of it. After that it's a question of which run you're doing, because an easy run and an interval session want very different playlists.",
    tags: ["music"],
    start: ["how-to-find-your-running-cadence", "how-to-build-a-running-playlist-with-the-music-finder", "songs-for-a-10-minute-mile"],
    tool: { href: "/tools/music", label: "Build my playlist" },
    data: [
      { href: "/music", label: "Running songs by pace and BPM" },
      { href: "/music/best-running-songs", label: "Best running songs" }
    ],
    sections: [
      { id: "beat", title: "Find your beat", slugs: ["how-to-find-your-running-cadence", "running-cadence-by-pace-chart", "140-bpm-songs-for-running-what-pace-they-suit", "170-bpm-running-songs", "180-steps-per-minute-running-cadence", "half-time-running-songs-85-bpm-for-170-steps", "running-with-a-metronome-for-cadence"], match: /bpm|cadence|metronome|steps/ },
      { id: "by-pace", title: "Songs for your pace", slugs: ["songs-for-an-8-minute-mile", "songs-for-a-9-minute-mile", "songs-for-a-10-minute-mile", "songs-for-a-12-minute-mile"], match: /minute-mile/ },
      { id: "by-run", title: "A playlist for each run", slugs: ["warm-up-playlist-how-long-and-how-slow", "easy-run-music-slower-songs-keep-easy-runs-easy", "long-run-playlist-pacing-music-across-two-hours", "tempo-run-playlist-steady-bpm-rising-energy", "interval-playlists-matching-songs-to-reps", "treadmill-running-playlist", "hill-running-music-when-to-ignore-the-beat", "run-walk-playlist-for-beginners", "finish-kick-songs-last-mile"], match: /run|treadmill|interval|tempo|kick|warm/ },
      { id: "build", title: "Build it and use it", slugs: ["how-to-build-a-running-playlist-with-the-music-finder", "running-playlist-length-5k-10k-half-marathon", "running-playlist-names-that-help-you-find-the-right-one", "best-running-songs-by-genre", "running-with-music-vs-without-what-studies-found", "podcasts-vs-music-for-running", "running-with-headphones-safely", "race-day-music-rules-earbuds-and-when-to-go-without"] }
    ]
  }
];

export type RaceStep = { title: string; slugs: string[]; links: { href: string; label: string }[] };
export type RaceHub = { slug: string; bib: string; name: string; title: string; blurb: string; steps: RaceStep[] };

/** One page per distance: the guides, charts and tools in the order they're needed. */
export const RACE_HUBS: RaceHub[] = [
  {
    slug: "5k",
    bib: "3.1",
    name: "5K",
    title: "Running a 5K",
    blurb: "3.1 miles. No gels, one good pair of shoes and eight weeks if you're starting from zero.",
    steps: [
      { title: "Get to the start line", slugs: ["how-many-miles-is-a-5k", "couch-to-5k-the-first-eight-weeks", "how-to-start-running", "how-many-rest-days-a-week-for-runners"], links: [] },
      { title: "Pick your pace", slugs: ["zone-2-running-how-slow-how-long"], links: [{ href: "/pace-chart/5k", label: "5K pace chart" }, { href: "/pace-chart/5k/30-minutes", label: "Splits for a 30-minute 5K" }, { href: "/pace-chart/5k/25-minutes", label: "Splits for a 25-minute 5K" }] },
      { title: "Shoes and songs", slugs: ["best-running-shoes-for-beginners", "5k-and-10k-race-shoes", "run-walk-playlist-for-beginners", "running-playlist-length-5k-10k-half-marathon"], links: [{ href: "/tools/shoe-selector", label: "Shoe Finder" }] },
      { title: "Race morning", slugs: ["warm-up-playlist-how-long-and-how-slow", "coffee-before-running", "running-on-an-empty-stomach", "finish-kick-songs-last-mile"], links: [{ href: "/tools/attire-guide", label: "What to wear for the weather" }] }
    ]
  },
  {
    slug: "10k",
    bib: "6.2",
    name: "10K",
    title: "Running a 10K",
    blurb: "6.2 miles. The race where going out too fast costs the most, and you still don't need a gel.",
    steps: [
      { title: "Know the distance", slugs: ["how-many-miles-is-a-10k", "zone-2-running-how-slow-how-long", "how-many-rest-days-a-week-for-runners"], links: [] },
      { title: "Pick your pace", slugs: ["how-to-pace-a-10k", "treadmill-pace-vs-outdoor-pace-1-percent-incline"], links: [{ href: "/pace-chart/10k", label: "10K pace chart" }, { href: "/pace-chart/10k/1-hour", label: "Splits for a 1-hour 10K" }, { href: "/pace-chart/10k/50-minutes", label: "Splits for a 50-minute 10K" }] },
      { title: "Fuel, shoes and songs", slugs: ["do-you-need-gels-for-a-10k", "do-you-need-electrolytes-on-a-one-hour-run", "5k-and-10k-race-shoes", "running-playlist-length-5k-10k-half-marathon"], links: [{ href: "/tools/shoe-selector", label: "Shoe Finder" }] },
      { title: "Race week", slugs: ["should-you-run-the-day-before-a-race", "race-morning-breakfast", "warm-up-playlist-how-long-and-how-slow"], links: [{ href: "/tools/attire-guide", label: "What to wear for the weather" }] }
    ]
  },
  {
    slug: "half-marathon",
    bib: "13.1",
    name: "Half",
    title: "Running a half marathon",
    blurb: "13.1 miles. Long enough to need a fuel plan, short enough to keep it simple.",
    steps: [
      { title: "Train for it", slugs: ["how-long-is-a-half-marathon", "longest-run-for-a-half-marathon", "zone-2-running-how-slow-how-long", "how-much-water-per-hour-on-long-runs"], links: [{ href: "/pace-chart/average-half-marathon-time", label: "Average half marathon times" }] },
      { title: "Pick your pace", slugs: ["pace-for-a-2-hour-half-marathon"], links: [{ href: "/pace-chart/half-marathon", label: "Half marathon pace chart" }, { href: "/pace-chart/half-marathon/2-hours", label: "Splits for a 2-hour half" }, { href: "/pace-chart/half-marathon/1-45", label: "Splits for 1:45" }] },
      { title: "Plan your fuel", slugs: ["how-many-gels-for-a-half-marathon", "what-to-drink-during-a-half-marathon", "how-long-before-a-run-to-take-a-gel", "train-your-gut-race-fueling"], links: [{ href: "/fuel/plan/half-marathon/2-00", label: "Fuel plan for a 2-hour half" }] },
      { title: "Shoes and songs", slugs: ["half-marathon-shoes-what-to-wear-on-race-day", "how-to-choose-your-first-racing-shoe", "long-run-playlist-pacing-music-across-two-hours"], links: [{ href: "/tools/shoe-selector", label: "Shoe Finder" }] },
      { title: "Race week", slugs: ["should-you-run-the-day-before-a-race", "race-morning-breakfast", "how-to-carry-gels-while-running", "race-day-music-rules-earbuds-and-when-to-go-without"], links: [{ href: "/tools/attire-guide", label: "What to wear for the weather" }] }
    ]
  },
  {
    slug: "marathon",
    bib: "26.2",
    name: "Marathon",
    title: "Running a marathon",
    blurb: "26.2 miles. The training gets you to 20. The fuel and the pacing get you home.",
    steps: [
      { title: "Train for it", slugs: ["how-many-miles-a-week-to-train-for-a-marathon", "zone-2-running-how-slow-how-long", "shoe-rotation-two-pairs", "what-to-eat-before-a-long-run", "how-to-calculate-your-sweat-rate"], links: [] },
      { title: "Pick your pace", slugs: ["marathon-pace-for-a-3-30-finish", "boston-qualifying-times-and-the-pace-each-one-takes"], links: [{ href: "/pace-chart/marathon", label: "Marathon pace chart" }, { href: "/pace-chart/marathon/4-hours", label: "Splits for a 4-hour marathon" }, { href: "/pace-chart/marathon/5-hours", label: "Splits for a 5-hour marathon" }] },
      { title: "Plan your fuel", slugs: ["how-many-gels-for-a-marathon", "carbs-per-hour-for-runners-30-60-90-grams", "train-your-gut-race-fueling", "race-day-fueling-mistakes"], links: [{ href: "/fuel/plan/marathon/4-00", label: "Fuel plan for a 4-hour marathon" }] },
      { title: "Choose the shoes", slugs: ["marathon-race-shoe-plated-unplated-or-trainer", "carbon-plate-shoes-for-non-elite-runners", "nike-vaporfly-4-vs-alphafly-4"], links: [{ href: "/tools/shoe-selector", label: "Shoe Finder" }] },
      { title: "Race week", slugs: ["what-to-eat-the-night-before-a-marathon", "should-you-run-the-day-before-a-race", "race-morning-breakfast", "how-to-carry-gels-while-running", "caffeine-before-a-race-how-much-and-when"], links: [{ href: "/tools/pace-calculator", label: "Print a pace band" }, { href: "/tools/attire-guide", label: "What to wear for the weather" }] }
    ]
  }
];

export const findHub = (slug: string) => GUIDE_HUBS.find((hub) => hub.slug === slug);
export const findRaceHub = (slug: string) => RACE_HUBS.find((race) => race.slug === slug);

type Placed = { hub: GuideHub; section: HubSection };

const LISTED = new Map<string, Placed>();
for (const hub of GUIDE_HUBS)
  for (const section of hub.sections)
    for (const slug of section.slugs) if (!LISTED.has(slug)) LISTED.set(slug, { hub, section });

/** The one section a guide belongs to (its breadcrumb and "more like this"). */
export function placeGuide(guide: { slug: string; tags: string[] }): Placed {
  const listed = LISTED.get(guide.slug);
  if (listed) return listed;
  const tags = guide.tags.map((tag) => tag.toLowerCase());
  const hub = tags.map((tag) => GUIDE_HUBS.find((h) => h.tags.includes(tag))).find(Boolean) ?? GUIDE_HUBS[0];
  return { hub, section: hub.sections.find((section) => section.match?.test(guide.slug)) ?? hub.sections.find((section) => section.id === hub.fallback)! };
}

/** A hub's sections with their guides: listed ones in order, then any placed there by rule, newest first. */
export function hubSections<T extends { slug: string; tags: string[]; published_at: string }>(hub: GuideHub, guides: T[]) {
  const bySlug = new Map(guides.map((guide) => [guide.slug, guide]));
  return hub.sections
    .map((section) => {
      const listed = section.slugs.map((slug) => bySlug.get(slug)).filter((guide): guide is T => Boolean(guide));
      const placed = guides
        .filter((guide) => !LISTED.has(guide.slug))
        .filter((guide) => {
          const place = placeGuide(guide);
          return place.hub.slug === hub.slug && place.section.id === section.id;
        })
        .sort((a, b) => b.published_at.localeCompare(a.published_at));
      return { id: section.id, title: section.title, guides: [...listed, ...placed] };
    })
    .filter((section) => section.guides.length > 0);
}
