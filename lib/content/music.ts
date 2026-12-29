import type { MetadataRoute } from "next";
import { cache } from "react";
import { getLibrary } from "@/lib/music/library";
import { pauseNewPages } from "../publication";
import retainedArtists from "@/data/retained-artists.json";
import { memo } from "@/lib/memo";
import { CADENCE_MAX, CADENCE_MIN, CADENCE_SPREAD, GENRES, byRun, genreName, inSeason, isHoliday, mixArtists, offBeatPick, runnable, stepsFor, type LibSong } from "@/lib/music/shared";
import { SITE_URL } from "@/lib/seo";

/*
 * The /music browse pages, generated from the live song library
 * (lib/music/library.ts: every song with a trusted BPM and a cover).
 * Each page is a cover grid and two sentences; the Music Finder does the rest.
 * A page needs MIN_SONGS songs or it 404s.
 */

export const MIN_SONGS = 8;
/** Songs sent to a page's grid (it shows 24, then "Show all", and filters all of them). */
const GRID = 150;
/** Said on every page: how the songs are ordered, and how many of them the grid shows. */
const orderNote = (count: number) =>
  "Well-known, upbeat songs come first, with one per artist in the first 12. Quieter songs, remixes and live versions drop down the list." +
  (count > GRID ? ` This page shows the first ${GRID}; the Music Finder draws on all ${fmt(count)}.` : "");

export type MusicPageModel = {
  path: string;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  h1: string;
  /** One or two short sentences above the songs: on a phone the songs have to start on the first screen. */
  lead: string;
  /** Everything else worth saying, under the songs. */
  notes: string[];
  songs: LibSong[];
  /** Target step rate for the grid's fit labels and the finder link. */
  steps: number | null;
  toolHref: string;
  toolLabel: string;
  crumbs: { name: string; path: string }[];
  related: { heading: string; links: { href: string; label: string }[] }[];
  /** Show "Your steps a minute" under the songs, prefilled with this pace when given. */
  stride?: { pace?: string; unit?: "mi" | "km" };
  /** The BPM for every mile pace, on the pace pages. */
  paceTable?: { pace: string; bpm: number; low: number; high: number; path: string }[];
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

/** The order every browse page uses: best to run to first (runScore), one song an artist to begin with. */
const inOrder = (songs: LibSong[], target?: number) => mixArtists(byRun(songs, target));

/** Songs you can run to whose stride lands within `window` steps of a target. No ballads. */
const nearStride = (songs: LibSong[], target: number, window: number) =>
  inOrder(songs.filter((song) => runnable(song) && Math.abs(stepsFor(song.b)!.steps - target) <= window), target);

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
  { slug: "warm-up", label: "Warm-up", run: "easy", steps: 156, minEnergy: 0, maxEnergy: 1, line: "Low and medium-energy songs a touch under an easy stride, for the first ten minutes." },
  { slug: "easy-run", label: "Easy run", run: "easy", steps: 162, minEnergy: 1, maxEnergy: 2, line: "Songs for an easy stride, around 162 steps a minute." },
  { slug: "long-run", label: "Long run", run: "long", steps: 165, minEnergy: 1, maxEnergy: 2, line: "Songs for a long-run stride, around 165 steps a minute." },
  { slug: "tempo-run", label: "Tempo run", run: "tempo", steps: 172, minEnergy: 2, maxEnergy: 3, line: "High-energy songs for comfortably hard running, around 172 steps a minute." },
  { slug: "intervals", label: "Intervals", run: "intervals", steps: 178, minEnergy: 2, maxEnergy: 3, line: "High-energy songs for hard reps, around 178 steps a minute." },
  { slug: "finish-kick", label: "Finish kick", run: "race", steps: 182, minEnergy: 3, maxEnergy: 3, line: "Only our highest-energy songs, around 182 steps a minute." }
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
  /** Songs you can run to: on the beat, or half-time and not a ballad. */
  onBeat: number;
  anthems: { count: number; covers: string[] };
  bpms: { bpm: number; count: number }[];
  paces: (PaceInfo & { count: number })[];
  workouts: (WorkoutInfo & { count: number; covers: string[] })[];
  genres: { slug: string; label: string; count: number; covers: string[] }[];
  /** Most songs first. `count` is every song; `genre` the one most of them carry. */
  artists: { slug: string; name: string; count: number; genre: string | null }[];
  popular: LibSong[];
};

/** Songs you can run to at a BPM, or at half of it with two steps a beat. */
const songsForBpm = (songs: LibSong[], target: number) =>
  inOrder(songs.filter((s) => runnable(s) && (s.b === target || Math.abs(s.b * 2 - target) <= 1)));

/** The library for browse pages: Christmas songs only in season (artist pages keep them all year). */
const getBrowsable = cache(memo(async () => (await getLibrary()).filter((song) => inSeason(song))));

/** The running songs everyone knows (lib/music/anthems.ts). */
const getAnthems = cache(memo(async () => inOrder((await getBrowsable()).filter((s) => s.h))));

/** A genre's songs: the ones on a running beat first (no ballads), then the big, lively ones off it. */
const songsForGenre = (songs: LibSong[], genre: string) => {
  const mine = songs.filter((s) => s.g.includes(genre));
  return [...inOrder(mine.filter(runnable)), ...byRun(mine.filter((s) => offBeatPick(s)))];
};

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
const publishedArtists = new Set(retainedArtists);
const getArtistGroups = cache(memo(async () => {
  const groups = artistGroups(await getLibrary());
  // New tracks still reach the finder and existing artist pages.
  if (pauseNewPages) {
    for (const slug of groups.keys()) if (!publishedArtists.has(slug)) groups.delete(slug);
  }
  return groups;
}));

/** The genre most of an artist's songs carry. */
const mainGenre = (songs: LibSong[]) => {
  const counts = new Map<string, number>();
  for (const s of songs) for (const g of s.g) counts.set(g, (counts.get(g) ?? 0) + 1);
  return GENRES.filter((g) => counts.has(g.slug)).sort((a, b) => counts.get(b.slug)! - counts.get(a.slug)!)[0]?.slug ?? null;
};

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
    .map(([slug, g]) => ({ slug, name: g.name, count: g.songs.length, genre: mainGenre(g.songs) }))
    .filter((a) => a.count >= 5)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  // Evergreen: Christmas songs sit out even in December.
  const popular = inOrder(songs.filter((s) => runnable(s) && !isHoliday(s))).slice(0, 24);
  const anthems = await getAnthems();
  return {
    total: songs.length,
    onBeat: songs.filter(runnable).length,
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
  return {
    path: `/music/bpm/${bpm}`,
    metaTitle: `${bpm} BPM Running Songs: ${fmt(songs.length)} Songs for ${bpm} Steps a Minute`,
    metaDescription: `${fmt(songs.length)} songs that land on ${bpm} steps a minute, well-known and upbeat first, with previews. Turn them into a ${bpm} BPM running playlist.`,
    eyebrow: "Songs by BPM",
    h1: `${bpm} BPM running songs`,
    lead: `${fmt(songs.length)} songs that land on ${bpm} steps a minute. Tap a cover to hear one.`,
    notes: [
      ...(half ? [`${fmt(half)} of them are half-time songs near ${Math.round(bpm / 2)} BPM: you take two steps for each beat. Songs at ${bpm} BPM give you one step a beat.`] : []),
      orderNote(songs.length),
      ...(pace ? [`We estimate about ${pace.center} steps a minute at ${pace.label}, but strides differ. Your watch's cadence is a better guide.`] : [])
    ],
    songs: songs.slice(0, GRID),
    steps: bpm,
    stride: {},
    toolHref: finderLink({ steps: bpm }),
    toolLabel: `Make a ${bpm} BPM mix`,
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
  // The way people type it: "what bpm is a 10 minute mile".
  const asked = pace.unit === "km" ? `${minutes}:${secs} per km` : `a ${secs === "00" ? `${minutes} minute` : `${minutes}:${secs}`} mile`.replace(/^a (8|11)/, "an $1");
  const half = Math.round(pace.center / 2);
  return {
    path: `/music/pace/${pace.slug}`,
    metaTitle: `What BPM Is ${asked.replace("minute mile", "Minute Mile").replace(/mile$/, "Mile")}? About ${pace.center} (Songs to Match)`,
    metaDescription: `${asked.replace(/^a/, "A")} is about ${pace.center} BPM, one step on each beat. Anything from ${pace.low} to ${pace.high} is common. ${fmt(songs.length)} songs that fit, with previews.`,
    eyebrow: "Songs by pace",
    h1: `What BPM is ${asked}?`,
    lead: `About ${pace.center} BPM, one step on each beat. Songs near ${half} BPM fit too, with two steps a beat.`,
    notes: [
      `${pace.center} is our estimate of steps a minute at ${pace.label} (${pace.otherLabel}). Strides vary, so these ${fmt(songs.length)} songs run from ${pace.low} to ${pace.high}: taller runners tend to sit lower, shorter runners higher. Set your own number below and every song shows how close it lands to yours.`,
      orderNote(songs.length)
    ],
    paceTable: ALL_PACES.filter((p) => p.unit === "mile").map((p) => ({
      pace: p.label,
      bpm: p.center,
      low: p.low,
      high: p.high,
      path: `/music/pace/${PACES.find((o) => o.center === p.center)!.slug}`
    })),
    songs: songs.slice(0, GRID),
    steps: pace.center,
    toolHref: finderLink({ pace: `${minutes}:${secs}`, unit: pace.unit === "km" ? "km" : "mi" }),
    toolLabel: `Make a mix for ${pace.label}`,
    crumbs: [HUB, { name: pace.label, path: `/music/pace/${pace.slug}` }],
    stride: { pace: `${minutes}:${secs}`, unit: pace.unit === "km" ? "km" : "mi" },
    // The table links every mile pace; the per-km pages are linked from here.
    related: [relatedPaces(index, pace.center, "km"), relatedWorkouts(index)]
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
    lead: workout.line,
    notes: [`${fmt(songs.length)} songs fit, all within 4 steps of ${workout.steps} a minute. The Music Finder builds the whole run, warm-up to finish.`, orderNote(songs.length)],
    songs: songs.slice(0, GRID),
    steps: workout.steps,
    toolHref: finderLink({ run: workout.run, steps: workout.steps }),
    toolLabel: makeMix(workout.label.toLowerCase()),
    crumbs: [HUB, { name: workout.label, path: `/music/workout/${workout.slug}` }],
    related: [relatedWorkouts(index, workout.slug), relatedGenres(index)]
  };
}

/** Genre names that keep their capitals mid-sentence. */
const PROPER = /^(R&B|Latin|Christian)$/;
const makeMix = (name: string) => `Make ${/^([aeiou]|R&B)/i.test(name) ? "an" : "a"} ${name} mix`;

export async function getGenrePage(slug: string): Promise<MusicPageModel | null> {
  if (!GENRES.some((g) => g.slug === slug)) return null;
  const songs = songsForGenre(await getBrowsable(), slug);
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  const label = genreName(slug);
  const steps = songs.flatMap((s) => (stepsFor(s.b) ? [stepsFor(s.b)!.steps] : [])).sort((a, b) => a - b);
  const middle = steps[Math.floor(steps.length / 2)];
  // Only name a typical stride when half the songs sit within 10 steps of it.
  const mid = steps.filter((n) => Math.abs(n - middle) <= 10).length * 2 >= steps.length ? middle : null;
  const offBeat = songs.length - steps.length;
  return {
    path: `/music/genre/${slug}`,
    metaTitle: `${label} Running Songs with BPM: ${fmt(songs.length)} Songs`,
    metaDescription: `${fmt(songs.length)} ${label.toLowerCase()} songs for running, each with its BPM and the stride it fits. Cover art, previews and a playlist builder.`,
    eyebrow: "Songs by genre",
    h1: `${label} running songs`,
    lead: `${fmt(steps.length)} ${PROPER.test(label) ? label : label.toLowerCase()} songs with a beat you can run to${mid ? `, most of them around ${mid} steps a minute` : ""}.`,
    notes: [
      ...(offBeat ? [`After those come ${fmt(offBeat)} well-known songs off the beat. They won't match your steps, but they lift a run.`] : []),
      orderNote(songs.length)
    ],
    songs: songs.slice(0, GRID),
    steps: null,
    toolHref: finderLink({ genre: slug }),
    toolLabel: makeMix(PROPER.test(label) ? label : label.toLowerCase()),
    crumbs: [HUB, { name: label, path: `/music/genre/${slug}` }],
    related: [relatedGenres(index, slug), relatedWorkouts(index)]
  };
}

/**
 * Artists who mostly play the same genre: the next 12 round that genre's own
 * list, so each page is about music like it and still gets links from 12 others
 * (the same top 12 everywhere left most artist pages with no links in). An
 * artist with hardly anyone in their genre gets the whole list's next 12.
 */
const moreArtists = (index: MusicIndex, slug: string) => {
  const me = index.artists.find((a) => a.slug === slug);
  const after = (list: MusicIndex["artists"]) => {
    const at = list.findIndex((a) => a.slug === slug);
    return [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))];
  };
  const same = me?.genre ? after(index.artists.filter((a) => a.genre === me.genre)) : [];
  const links = same.length >= 4 ? same : after(index.artists);
  return {
    heading: links === same ? `More ${genreName(me!.genre!)} artists` : "More artists",
    links: links.slice(0, 12).map((a) => ({ href: `/music/artist/${a.slug}`, label: a.name }))
  };
};

export async function getArtistPage(slug: string): Promise<MusicPageModel | null> {
  const group = (await getArtistGroups()).get(slug);
  if (!group || group.songs.length < 5) return null;
  // The same rule as the BPM pages: a slow ballad near 80 BPM is not a running song. The ones that are come first.
  const fits = byRun(group.songs.filter(runnable));
  const songs = [...fits, ...byRun(group.songs.filter((s) => !runnable(s)))];
  const index = await getMusicIndex();
  // Show what a song's tempo means in steps, using only tracks on this
  // artist's page. A 90 BPM song works at 180 steps with two steps per beat.
  const examples = new Map<number, string>();
  const bpmPages = new Set(index.bpms.map((page) => page.bpm));
  for (const song of fits) {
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
    lead: fits.length
      ? `${fmt(fits.length)} of ${fmt(songs.length)} ${group.name} songs here have a beat you can run to. They come first.`
      : `None of the ${fmt(songs.length)} ${group.name} songs here has a beat that matches running steps.`,
    notes: [
      ...(fits.some((s) => stepsFor(s.b)!.half) ? ["A song at half your step count works too: take two steps for each beat."] : []),
      ...(fits.length < songs.length ? ["Songs marked off the beat or slow won't match your steps. You can still add them to a mix."] : [])
    ],
    songs: songs.slice(0, GRID),
    steps: null,
    toolHref: `/tools/music?q=${encodeURIComponent(group.name)}`,
    toolLabel: "Add these to a mix",
    crumbs: [HUB, { name: "Artists", path: "/music/artists" }, { name: group.name, path: `/music/artist/${slug}` }],
    related: [
      {
        heading: "More songs at these tempos",
        links: [...examples].map(([steps, label]) => ({ href: `/music/bpm/${steps}`, label }))
      },
      moreArtists(index, slug)
    ]
  };
}

export const ANTHEMS_PATH = "/music/best-running-songs";

export async function getAnthemPage(): Promise<MusicPageModel | null> {
  const songs = await getAnthems();
  if (songs.length < MIN_SONGS) return null;
  const index = await getMusicIndex();
  const onBeat = songs.filter(runnable).length;
  return {
    path: ANTHEMS_PATH,
    metaTitle: `The Best Running Songs: ${fmt(songs.length)} Picks with BPM`,
    metaDescription: `${fmt(songs.length)} of the best songs to run to, from Eye of the Tiger to recent chart hits, each with its BPM and the stride it fits. Previews and a playlist builder.`,
    eyebrow: "Running anthems",
    h1: "The best running songs",
    lead: `${fmt(songs.length)} well-known running songs, from the classics to recent hits. ${fmt(onBeat)} land on a running stride.`,
    notes: [
      "The rest are marked off the beat: they won't lock to your steps, but they're still the songs that get you up a hill.",
      "Well-known, upbeat songs come first, with one per artist in the first 12."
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
