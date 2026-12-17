import type { MetadataRoute } from "next";
import { cache } from "react";
import { getLibrary } from "@/lib/music/library";
import { memo } from "@/lib/memo";
import { CADENCE_MAX, CADENCE_MIN, CADENCE_SPREAD, GENRES, clock, genreName, inSeason, isHoliday, offBeatPick, runnable, stepsFor, type LibSong } from "@/lib/music/shared";
import { artistKey, titleKey } from "@/lib/music/catalog-rules";
import { SITE_URL } from "@/lib/seo";
import anthemList from "@/data/music-anthems.json";

/*
 * The /music browse pages, generated from the live song library
 * (lib/music/library.ts: every song with a trusted BPM and a cover).
 * Each page is a cover grid and two sentences; the Music Finder does the rest.
 * A page needs MIN_SONGS songs or it 404s.
 */

export const MIN_SONGS = 8;
/** Songs sent to a page's grid (it shows 24, then "Show all", and filters all of them). */
const GRID = 150;
/** Said under the intro when a page has more songs than its grid shows. */
const gridNote = (count: number) =>
  count > GRID ? ` The ${GRID} most popular are below; the Music Finder draws on all ${fmt(count)}.` : "";

export type MusicPageModel = {
  path: string;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  h1: string;
  lines: [string, string];
  songs: LibSong[];
  /** Target step rate for the grid's fit labels and the finder link. */
  steps: number | null;
  toolHref: string;
  toolLabel: string;
  crumbs: { name: string; path: string }[];
  related: { heading: string; links: { href: string; label: string }[] }[];
  /** Show "Your steps a minute" above the grid, prefilled with this pace when given. */
  stride?: { pace?: string; unit?: "mi" | "km" };
};

export const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const fmt = (value: number) => value.toLocaleString("en-US");

const byPopularity = (a: LibSong, b: LibSong) => b.p - a.p || a.t.localeCompare(b.t);

/** Songs whose stride lands within `window` steps of a target, most popular first. No ballads. */
const nearStride = (songs: LibSong[], target: number, window: number) =>
  songs
    .filter((song) => {
      const fit = stepsFor(song.b);
      return fit && runnable(song) && Math.abs(fit.steps - target) <= window;
    })
    .sort(byPopularity);

/* ---------- Paces ---------- */

const KM_PER_MILE = 1.609344;

const exactClock = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
/**
 * A pace page covers the typical range at that pace, not one number:
 * runners at the same pace can be 15 or more steps apart.
 */
export const PACE_WINDOW = CADENCE_SPREAD;

export type PaceInfo = { slug: string; unit: "mile" | "km"; seconds: number; label: string; otherLabel: string; center: number; low: number; high: number };

const makePace = (unit: "mile" | "km", seconds: number): PaceInfo => {
  const kmh = (3600 * (unit === "mile" ? KM_PER_MILE : 1)) / seconds;
  const center = Math.round(140 + 2.3 * kmh);
  const minutes = Math.floor(seconds / 60);
  const secs = String(seconds % 60).padStart(2, "0");
  const other = unit === "mile" ? seconds / KM_PER_MILE : seconds * KM_PER_MILE;
  return {
    slug: `${minutes}-${secs}-min-${unit}`,
    unit,
    seconds,
    label: unit === "mile" ? `${minutes}:${secs} a mile` : `${minutes}:${secs} per km`,
    // To the second: clock() rounds to five, which turned 6:13 per km into 6:15.
    otherLabel: unit === "mile" ? `${exactClock(other)} per km` : `${exactClock(other)} a mile`,
    center,
    low: center - PACE_WINDOW,
    high: center + PACE_WINDOW
  };
};

const ALL_PACES: PaceInfo[] = [
  ...Array.from({ length: 15 }, (_, i) => makePace("mile", 360 + i * 30)),
  ...Array.from({ length: 9 }, (_, i) => makePace("km", 240 + i * 30))
];

/** One page per distinct step rate (miles first); the others redirect to it. */
export const PACES: PaceInfo[] = ALL_PACES.filter((pace, i) => ALL_PACES.findIndex((o) => o.center === pace.center) === i);

export const paceAlias = (slug: string) => {
  const pace = ALL_PACES.find((p) => p.slug === slug);
  if (!pace || PACES.includes(pace)) return null;
  return PACES.find((o) => o.center === pace.center)?.slug ?? null;
};

/* ---------- Run types ---------- */

export type WorkoutInfo = { slug: string; label: string; run: string; steps: number; minEnergy: number; maxEnergy: number; line: string };

export const WORKOUTS: WorkoutInfo[] = [
  { slug: "warm-up", label: "Warm-up", run: "easy", steps: 156, minEnergy: 0, maxEnergy: 1, line: "Calm songs a touch under an easy stride, for the first ten minutes." },
  { slug: "easy-run", label: "Easy run", run: "easy", steps: 162, minEnergy: 1, maxEnergy: 2, line: "Relaxed songs on an easy stride, around 160 steps a minute." },
  { slug: "long-run", label: "Long run", run: "long", steps: 165, minEnergy: 1, maxEnergy: 2, line: "Steady songs that hold a long-run stride without wearing you out." },
  { slug: "tempo-run", label: "Tempo run", run: "tempo", steps: 172, minEnergy: 2, maxEnergy: 3, line: "Driving songs for comfortably hard running, around 172 steps a minute." },
  { slug: "intervals", label: "Intervals", run: "intervals", steps: 178, minEnergy: 2, maxEnergy: 3, line: "Loud, fast songs for hard reps at 175 steps a minute and up." },
  { slug: "finish-kick", label: "Finish kick", run: "race", steps: 182, minEnergy: 3, maxEnergy: 3, line: "The loudest songs in the library on a sprinting stride." }
];

export const workoutBySlug = (slug: string) => WORKOUTS.find((w) => w.slug === slug);

const workoutSongs = (songs: LibSong[], w: WorkoutInfo) =>
  nearStride(
    songs.filter((s) => s.e >= w.minEnergy && s.e <= w.maxEnergy),
    w.steps,
    4
  );

/* ---------- Index ---------- */

export type MusicIndex = {
  total: number;
  /** Songs whose beat lands on a running stride (on the beat or half-time). */
  onBeat: number;
  anthems: { count: number; covers: string[] };
  bpms: { bpm: number; count: number }[];
  paces: (PaceInfo & { count: number })[];
  workouts: (WorkoutInfo & { count: number; covers: string[] })[];
  genres: { slug: string; label: string; count: number; covers: string[] }[];
  artists: { slug: string; name: string; count: number }[];
  popular: LibSong[];
};

/** Songs at a BPM (or half of it), the ones you can run to first: a slow ballad at 90 goes last on the 180 page. */
const songsForBpm = (songs: LibSong[], target: number) =>
  songs
    .filter((s) => s.b === target || Math.abs(s.b * 2 - target) <= 1)
    .sort((a, b) => Number(runnable(b)) - Number(runnable(a)) || byPopularity(a, b));

/* ---------- Anthems ---------- */

/**
 * data/music-anthems.json, the running songs everyone knows, found in the
 * library: same title and the same lead artist (or one name inside the other,
 * "Macklemore" in "Macklemore & Ryan Lewis").
 */
const anthemSongs = (songs: LibSong[]) => {
  const wanted = new Map<string, string[]>();
  for (const s of (anthemList as { songs: { title: string; artist: string }[] }).songs) {
    const t = titleKey(s.title);
    wanted.set(t, [...(wanted.get(t) ?? []), artistKey(s.artist).replace(/^the/, "")]);
  }
  const best = new Map<string, LibSong>();
  for (const song of songs) {
    const artists = wanted.get(titleKey(song.t));
    if (!artists) continue;
    const a = artistKey(song.a).replace(/^the/, "");
    if (!artists.some((b) => a === b || (b.length > 3 && a.includes(b)) || (a.length > 3 && b.includes(a)))) continue;
    // One release per song: the most popular.
    const key = titleKey(song.t) + "|" + a;
    const have = best.get(key);
    if (!have || song.p > have.p) best.set(key, song);
  }
  return [...best.values()].sort(byPopularity);
};

/** The library for browse pages: Christmas songs only in season (artist pages keep them all year). */
const getBrowsable = cache(memo(async () => (await getLibrary()).filter(inSeason)));

const getAnthems = cache(memo(async () => anthemSongs(await getBrowsable())));

/** A genre's songs you can run to: on a running beat (no ballads), or popular and lively off it. */
const songsForGenre = (songs: LibSong[], genre: string) =>
  songs.filter((s) => s.g.includes(genre) && (runnable(s) || offBeatPick(s))).sort(byPopularity);

const artistGroups = (songs: LibSong[]) => {
  const groups = new Map<string, { name: string; songs: LibSong[] }>();
  for (const song of songs) {
    const slug = slugify(song.a);
    if (!slug) continue;
    const group = groups.get(slug) ?? { name: song.a, songs: [] };
    group.songs.push(song);
    groups.set(slug, group);
  }
  return groups;
};

const coversOf = (songs: LibSong[], n = 4) => [...new Set(songs.map((s) => s.i).filter((c): c is string => Boolean(c)))].slice(0, n);

// Every artist's songs, grouped once per library load instead of on every artist page.
const getArtistGroups = cache(memo(async () => artistGroups(await getLibrary())));

export const getMusicIndex = cache(memo(async (): Promise<MusicIndex> => {
  const songs = await getBrowsable();
  const bpms: MusicIndex["bpms"] = [];
  for (let bpm = CADENCE_MIN; bpm <= CADENCE_MAX; bpm += 1) {
    const count = songsForBpm(songs, bpm).length;
    if (count >= MIN_SONGS) bpms.push({ bpm, count });
  }
  const paces = PACES.map((p) => ({ ...p, count: nearStride(songs, p.center, PACE_WINDOW).length })).filter((p) => p.count >= MIN_SONGS);
  const workouts = WORKOUTS.map((w) => {
    const list = workoutSongs(songs, w);
    return { ...w, count: list.length, covers: coversOf(list) };
  }).filter((w) => w.count >= MIN_SONGS);
  const genres = GENRES.map((g) => {
    const list = songsForGenre(songs, g.slug);
    return { ...g, count: list.length, covers: coversOf(list) };
  })
    .filter((g) => g.count >= MIN_SONGS)
    .sort((a, b) => b.count - a.count);
  // Artist pages include the full discography all year. Use the same source
  // for the directory and sitemap so a seasonal filter cannot drop a URL.
  const artists = [...(await getArtistGroups()).entries()]
    .map(([slug, g]) => ({ slug, name: g.name, count: g.songs.length }))
    .filter((a) => a.count >= 5)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  // Evergreen: Christmas songs sit out even in December.
  const popular = songs.filter((s) => runnable(s) && !isHoliday(s)).slice(0, 24);
  const anthems = await getAnthems();
  return {
    total: songs.length,
    onBeat: songs.filter((s) => stepsFor(s.b)).length,
    anthems: { count: anthems.length, covers: coversOf(anthems) },
    bpms,
    paces,
    workouts,
    genres,
    artists,
    popular
  };
}));

/* ---------- Pages ---------- */

const HUB = { name: "Running songs", path: "/music" };

const finderLink = (params: Record<string, string | number>) =>
  "/tools/music?" + new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();

const relatedPaces = (index: MusicIndex, near: number, unit: "mile" | "km" = "mile") => ({
  heading: unit === "mile" ? "By pace" : "By pace per km",
  links: index.paces
    .filter((p) => p.unit === unit)
    .sort((a, b) => Math.abs(a.center - near) - Math.abs(b.center - near))
    .slice(0, 6)
    .sort((a, b) => a.seconds - b.seconds)
    .map((p) => ({ href: `/music/pace/${p.slug}`, label: p.label }))
});

const relatedWorkouts = (index: MusicIndex, except?: string) => ({
  heading: "By run",
  links: index.workouts.filter((w) => w.slug !== except).map((w) => ({ href: `/music/workout/${w.slug}`, label: w.label }))
});

const relatedGenres = (index: MusicIndex, except?: string) => ({
  heading: "By genre",
  links: index.genres
    .filter((g) => g.slug !== except)
    .slice(0, 10)
    .map((g) => ({ href: `/music/genre/${g.slug}`, label: g.label }))
});

export async function getBpmPage(raw: string): Promise<MusicPageModel | null> {
  const bpm = Number(raw);
  if (!Number.isInteger(bpm) || bpm < CADENCE_MIN || bpm > CADENCE_MAX) return null;
  const songs = songsForBpm(await getBrowsable(), bpm);
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  const half = songs.filter((s) => s.b !== bpm).length;
  const pace = index.paces.find((p) => p.unit === "mile" && Math.abs(p.center - bpm) <= 1);
  const finderSteps = Math.max(145, Math.min(195, bpm));
  return {
    path: `/music/bpm/${bpm}`,
    metaTitle: `${bpm} BPM Running Songs: ${fmt(songs.length)} Songs for ${bpm} Steps a Minute`,
    metaDescription: `${fmt(songs.length)} popular songs that land on ${bpm} steps a minute, with cover art and previews. Build a ${bpm} BPM running playlist in one tap.`,
    eyebrow: "Songs by BPM",
    h1: `${bpm} BPM running songs`,
    lines: [
      `${fmt(songs.length)} songs whose beat lands on ${bpm} steps a minute${half ? `, ${fmt(half)} of them half-time songs near ${Math.round(bpm / 2)} BPM (a beat every two steps)` : ""}.`,
      pace
        ? `Plenty of ${pace.label} runners land near ${bpm}, but strides differ: check your own steps a minute below.${gridNote(songs.length)}`
        : `Not sure of your stride? Check your watch's cadence or tap it out below.${gridNote(songs.length)}`
    ],
    songs: songs.slice(0, GRID),
    steps: bpm,
    stride: {},
    // The Music Finder builds from 145 to 195 steps a minute; the BPM pages run
    // wider, so the ones outside it link to the nearest stride and say so.
    toolHref: finderLink({ steps: finderSteps }),
    toolLabel: finderSteps === bpm ? `Build a ${bpm} BPM playlist` : `Build a ${finderSteps} BPM playlist, the nearest the Music Finder makes`,
    crumbs: [HUB, { name: `${bpm} BPM`, path: `/music/bpm/${bpm}` }],
    related: [
      {
        heading: "Nearby BPM",
        links: index.bpms.filter((b) => b.bpm !== bpm && Math.abs(b.bpm - bpm) <= 5).map((b) => ({ href: `/music/bpm/${b.bpm}`, label: `${b.bpm} BPM` }))
      },
      relatedPaces(index, bpm)
    ]
  };
}

export async function getPacePage(slug: string): Promise<MusicPageModel | null> {
  const pace = PACES.find((p) => p.slug === slug);
  if (!pace) return null;
  const songs = nearStride(await getBrowsable(), pace.center, PACE_WINDOW);
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  const minutes = Math.floor(pace.seconds / 60);
  const secs = String(pace.seconds % 60).padStart(2, "0");
  const title = pace.unit === "mile" ? `${minutes}:${secs} Mile` : `${minutes}:${secs}/km`;
  // "an 8:00", "an 11:30".
  const article = minutes === 8 || minutes === 11 ? "an" : "a";
  return {
    path: `/music/pace/${pace.slug}`,
    metaTitle: `Running Songs for ${article} ${title} Pace (${pace.low}-${pace.high} Steps a Minute)`,
    metaDescription: `${fmt(songs.length)} songs for ${article} ${pace.label} pace (${pace.otherLabel}), covering the ${pace.low} to ${pace.high} steps a minute runners typically take. Match them to your own stride.`,
    eyebrow: "Songs by pace",
    h1: `Songs for ${article} ${pace.label} pace`,
    lines: [
      `At ${pace.label} (${pace.otherLabel}) we estimate about ${pace.center} steps a minute. Strides vary, so these ${fmt(songs.length)} songs run from ${pace.low} to ${pace.high}: taller runners tend to sit lower, shorter runners higher.`,
      `Set your own steps a minute below and every song shows how close it lands to yours.${gridNote(songs.length)}`
    ],
    songs: songs.slice(0, GRID),
    steps: pace.center,
    toolHref: finderLink({ pace: `${minutes}:${secs}`, unit: pace.unit === "km" ? "km" : "mi" }),
    toolLabel: "Build this playlist",
    crumbs: [HUB, { name: pace.label, path: `/music/pace/${pace.slug}` }],
    stride: { pace: `${minutes}:${secs}`, unit: pace.unit === "km" ? "km" : "mi" },
    // Both units, so the per-km pages are linked from somewhere.
    related: [relatedPaces(index, pace.center), relatedPaces(index, pace.center, "km"), relatedWorkouts(index)]
  };
}

export async function getWorkoutPage(slug: string): Promise<MusicPageModel | null> {
  const workout = workoutBySlug(slug);
  if (!workout) return null;
  const songs = workoutSongs(await getBrowsable(), workout);
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  return {
    path: `/music/workout/${workout.slug}`,
    metaTitle: `${workout.label} Songs: ${fmt(songs.length)} Running Songs Matched to the Run`,
    metaDescription: `${workout.line} ${fmt(songs.length)} songs with cover art and previews, ready to build into a playlist.`,
    eyebrow: "Songs by run",
    h1: `${workout.label} songs`,
    lines: [workout.line, `${fmt(songs.length)} songs fit; here are the most popular. The Music Finder builds the whole run, warm-up to finish.`],
    songs: songs.slice(0, GRID),
    steps: workout.steps,
    toolHref: finderLink({ run: workout.run, steps: workout.steps }),
    toolLabel: `Build a ${workout.label.toLowerCase()} playlist`,
    crumbs: [HUB, { name: workout.label, path: `/music/workout/${workout.slug}` }],
    related: [relatedWorkouts(index, workout.slug), relatedGenres(index)]
  };
}

export async function getGenrePage(slug: string): Promise<MusicPageModel | null> {
  if (!GENRES.some((g) => g.slug === slug)) return null;
  const songs = songsForGenre(await getBrowsable(), slug);
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  const label = genreName(slug);
  const steps = songs.flatMap((s) => (stepsFor(s.b) ? [stepsFor(s.b)!.steps] : [])).sort((a, b) => a - b);
  const mid = steps[Math.floor(steps.length / 2)];
  const offBeat = songs.length - steps.length;
  return {
    path: `/music/genre/${slug}`,
    metaTitle: `${label} Running Songs with BPM: ${fmt(songs.length)} Songs`,
    metaDescription: `${fmt(songs.length)} ${label.toLowerCase()} songs for running, each with its BPM and the stride it fits. Cover art, previews and a playlist builder.`,
    eyebrow: "Songs by genre",
    h1: `${label} running songs`,
    lines: [
      `${fmt(songs.length)} ${label.toLowerCase()} songs for running. ${steps.length * 2 > songs.length ? "Most" : fmt(steps.length)} land on a running stride${mid ? `, typically around ${mid} steps a minute` : ""}${offBeat ? `. The other ${fmt(offBeat)} are popular songs off the beat, there for the lift` : ""}.`,
      `Filter by stride below, or let the Music Finder pick the ones that fit your run.${gridNote(songs.length)}`
    ],
    songs: songs.slice(0, GRID),
    steps: null,
    toolHref: finderLink({ genre: slug }),
    toolLabel: `Build a ${label.toLowerCase()} playlist`,
    crumbs: [HUB, { name: label, path: `/music/genre/${slug}` }],
    related: [relatedGenres(index, slug), relatedWorkouts(index)]
  };
}

export async function getArtistPage(slug: string): Promise<MusicPageModel | null> {
  const group = (await getArtistGroups()).get(slug);
  if (!group || group.songs.length < 5) return null;
  const songs = [...group.songs].sort(byPopularity);
  const fits = songs.filter((s) => stepsFor(s.b));
  const index = await getMusicIndex();
  // Show what a song's tempo means in steps, using only tracks on this
  // artist's page. A 90 BPM song works at 180 steps with two steps per beat.
  const examples = new Map<number, string>();
  const bpmPages = new Set(index.bpms.map((page) => page.bpm));
  for (const song of songs.slice(0, GRID)) {
    const fit = stepsFor(song.b);
    if (!fit || examples.has(fit.steps) || !bpmPages.has(fit.steps)) continue;
    examples.set(fit.steps, `${fit.steps} steps a minute (like ${song.t})`);
    if (examples.size === 3) break;
  }
  return {
    path: `/music/artist/${slug}`,
    metaTitle: `${group.name} Songs for Running, with BPM`,
    metaDescription: `${fmt(songs.length)} ${group.name} songs with their BPM and the running stride each one fits. Cover art, previews and a playlist builder.`,
    eyebrow: "Songs by artist",
    h1: `${group.name} for running`,
    lines: [
      `${fmt(songs.length)} ${group.name} songs in our library, ${fmt(fits.length)} of them on a running stride.`,
      (examples.size
        ? "Play a preview to try the beat. If a track has half your cadence, take two steps per beat. Use the tempo links below the songs to find other artists at the same stride."
        : "Play a preview to hear the tempo. You can add any of these songs to a playlist even if the beat falls outside your usual cadence.") + gridNote(songs.length)
    ],
    songs: songs.slice(0, GRID),
    steps: null,
    toolHref: `/tools/music?q=${encodeURIComponent(group.name)}`,
    toolLabel: "Find these tracks for my playlist",
    crumbs: [HUB, { name: "Artists", path: "/music/artists" }, { name: group.name, path: `/music/artist/${slug}` }],
    related: [
      {
        heading: "More songs at these tempos",
        links: [...examples].map(([steps, label]) => ({ href: `/music/bpm/${steps}`, label }))
      },
      {
        heading: "More artists",
        // The next 12 down the list, wrapping round, so every artist page is linked from 12 others
        // (the same top 12 everywhere left most artist pages with no links in).
        links: [...index.artists.slice(index.artists.findIndex((a) => a.slug === slug) + 1), ...index.artists]
          .filter((a) => a.slug !== slug)
          .slice(0, 12)
          .map((a) => ({ href: `/music/artist/${a.slug}`, label: a.name }))
      }
    ]
  };
}

export const ANTHEMS_PATH = "/music/best-running-songs";

export async function getAnthemPage(): Promise<MusicPageModel | null> {
  const songs = await getAnthems();
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  const onBeat = songs.filter((s) => stepsFor(s.b)).length;
  return {
    path: ANTHEMS_PATH,
    metaTitle: `The Best Running Songs: ${fmt(songs.length)} Songs Runners Love, with BPM`,
    metaDescription: `${fmt(songs.length)} of the best songs to run to, from Eye of the Tiger to recent chart hits, each with its BPM and the stride it fits. Previews and a playlist builder.`,
    eyebrow: "Running anthems",
    h1: "The best running songs",
    lines: [
      `Our list of ${fmt(songs.length)} well-known running songs, from the classics to recent chart hits, most popular first. ${fmt(onBeat)} land on a running stride.`,
      "The rest are marked off the beat: they won't lock to your steps, but they're still the songs that get you up a hill."
    ],
    songs: songs.slice(0, 400),
    steps: null,
    toolHref: "/tools/music",
    toolLabel: "Build a playlist around them",
    crumbs: [HUB, { name: "Best running songs", path: ANTHEMS_PATH }],
    related: [relatedWorkouts(index), relatedGenres(index)],
    stride: {}
  };
}

/* ---------- Sitemap ---------- */

export const musicPaths = (index: MusicIndex) => [
  "/music",
  ...(index.artists.length ? ["/music/artists"] : []),
  ...(index.anthems.count >= MIN_SONGS ? [ANTHEMS_PATH] : []),
  ...index.paces.map((p) => `/music/pace/${p.slug}`),
  ...index.workouts.map((w) => `/music/workout/${w.slug}`),
  ...index.genres.map((g) => `/music/genre/${g.slug}`),
  ...index.bpms.map((b) => `/music/bpm/${b.bpm}`),
  ...index.artists.map((a) => `/music/artist/${a.slug}`)
];

export async function getMusicContentSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  // A failed library read throws: the sitemap keeps its last good copy (app/sitemap.ts).
  const index = await getMusicIndex();
  if (!index.total) return [];
  return musicPaths(index).map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "weekly",
    priority: path === "/music" ? 0.7 : 0.5
  }));
}
