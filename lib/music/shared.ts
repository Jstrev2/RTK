/*
 * Song library shapes and math shared by the Music Finder, the /music browse
 * pages and the API routes. Safe to import in the browser.
 */

import { CHART_FLOOR } from "./reach";

export type EnergyLevel = 0 | 1 | 2 | 3;

/** One song, in the compact form the browser receives. */
export type LibSong = {
  id: string;
  /** title */
  t: string;
  /** artist */
  a: string;
  /** tempo (beats a minute) */
  b: number;
  /** energy 0 low .. 3 extreme */
  e: EnergyLevel;
  /** genre slugs */
  g: string[];
  /** cover: "d:<md5>" (Deezer), "s:<id>" (Spotify) or a full URL */
  i: string | null;
  /** Spotify track id */
  s: string | null;
  /** Deezer track id (for the 30-second preview) */
  d: number | null;
  /** popularity 0..100 */
  p: number;
  /** length in seconds */
  len?: number;
  /** Deezer's explicit mark: 1 marked, 0 checked and not marked, missing = not checked (data/music-deezer.json) */
  x?: 0 | 1;
  /** On our list of running songs (data/music-anthems.json) */
  h?: 1;
  /** Our beat reader wasn't sure of this BPM: shown as "About", and kept down the lists */
  q?: 1;
};

export const ENERGY_WORDS = ["Low", "Medium", "High", "Extreme"] as const;

/*
 * The library goes to the browser as rows, not objects: at 20,000 songs the
 * key names alone were a quarter of the download. Genres travel as indexes
 * into GENRE_CODES.
 */
const GENRE_CODES = ["pop", "hip-hop", "rock", "electronic", "r-and-b", "latin", "country", "metal", "punk", "soul", "folk", "reggae", "christian", "jazz", "blues", "world", "funk", "classical", "new-age"];

export type PackedSong = [string, string, string, number, number, number[], string | null, string | null, number | null, number, number, number?];
const EXPLICIT = 1;
const CLEAN = 2;
const RUNNING = 4;
const UNSURE = 8;

export const packSong = (s: LibSong): PackedSong => [
  s.id,
  s.t,
  s.a,
  s.b,
  s.e,
  s.g.map((g) => GENRE_CODES.indexOf(g)).filter((i) => i >= 0),
  s.i,
  s.s,
  s.d,
  s.p,
  s.len ?? 0,
  (s.x === 1 ? EXPLICIT : s.x === 0 ? CLEAN : 0) | (s.h ? RUNNING : 0) | (s.q ? UNSURE : 0)
];

export const unpackSong = (r: PackedSong): LibSong => ({
  id: r[0],
  t: r[1],
  a: r[2],
  b: r[3],
  e: r[4] as EnergyLevel,
  g: r[5].map((i) => GENRE_CODES[i]).filter(Boolean),
  i: r[6],
  s: r[7],
  d: r[8],
  p: r[9],
  ...(r[10] ? { len: r[10] } : {}),
  ...((r[11] ?? 0) & EXPLICIT ? { x: 1 as const } : (r[11] ?? 0) & CLEAN ? { x: 0 as const } : {}),
  ...((r[11] ?? 0) & RUNNING ? { h: 1 as const } : {}),
  ...((r[11] ?? 0) & UNSURE ? { q: 1 as const } : {})
});

/** The finder and the hub search both load the library from here. */
export const LIBRARY_URL = "/api/music/library?v=3";

export const fetchLibrary = async (): Promise<LibSong[]> => {
  const response = await fetch(LIBRARY_URL);
  const rows = response.ok ? ((await response.json()) as { rows?: PackedSong[] }).rows : undefined;
  // An empty library is a failed read, not a site without songs.
  if (!rows?.length) throw new Error("The song library didn't load");
  return rows.map(unpackSong);
};

export const GENRES: { slug: string; label: string }[] = [
  { slug: "pop", label: "Pop" },
  { slug: "hip-hop", label: "Hip-hop" },
  { slug: "rock", label: "Rock" },
  { slug: "electronic", label: "Electronic" },
  { slug: "r-and-b", label: "R&B" },
  { slug: "latin", label: "Latin" },
  { slug: "country", label: "Country" },
  { slug: "metal", label: "Metal" },
  { slug: "punk", label: "Punk" },
  { slug: "soul", label: "Soul & funk" },
  { slug: "folk", label: "Folk" },
  { slug: "reggae", label: "Reggae" },
  { slug: "christian", label: "Christian" },
  { slug: "jazz", label: "Jazz" },
  { slug: "blues", label: "Blues" },
  { slug: "world", label: "World" }
];

export const genreName = (slug: string) =>
  GENRES.find((g) => g.slug === slug)?.label ?? slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

/* ---------- Covers ---------- */

export const packCover = (url: string | null) => {
  if (!url) return null;
  const deezer = url.match(/^https:\/\/cdn-images\.dzcdn\.net\/images\/cover\/([0-9a-f]{32})\//);
  if (deezer) return "d:" + deezer[1];
  const spotify = url.match(/^https:\/\/i\.scdn\.co\/image\/([0-9a-z]+)$/i);
  if (spotify) return "s:" + spotify[1];
  return url;
};

export const coverUrl = (code: string | null, size: 120 | 250 | 500 = 250) => {
  if (!code) return null;
  if (code.startsWith("d:")) return `https://cdn-images.dzcdn.net/images/cover/${code.slice(2)}/${size}x${size}-000000-80-0-0.jpg`;
  if (code.startsWith("s:")) return `https://i.scdn.co/image/${code.slice(2)}`;
  return code;
};

export const spotifyLink = (song: Pick<LibSong, "s" | "t" | "a">) =>
  song.s
    ? `https://open.spotify.com/track/${song.s}`
    : `https://open.spotify.com/search/${encodeURIComponent(`${song.t} ${song.a}`)}`;

/* ---------- Stride ---------- */

export const CADENCE_MIN = 140;
export const CADENCE_MAX = 200;

export const clampSteps = (steps: number) => Math.max(CADENCE_MIN, Math.min(CADENCE_MAX, steps));

/** The step rate a song lines up with: on the beat, or two steps a beat. */
export const stepsFor = (bpm: number): { steps: number; half: boolean } | null => {
  if (bpm >= CADENCE_MIN && bpm <= CADENCE_MAX) return { steps: bpm, half: false };
  if (bpm * 2 >= CADENCE_MIN && bpm * 2 <= CADENCE_MAX) return { steps: bpm * 2, half: true };
  return null;
};

/*
 * Pace to cadence: about 162 steps a minute at 10:00 a mile, rising about 2.3
 * steps a minute for every 1 km/h faster (a fit to published cadence studies
 * of recreational runners). That is the middle of the pack, not a rule:
 * runners at the same pace can sit 15 or more steps apart (leg length, body
 * mass, age and habit all move it), so a pace only gives a starting range.
 * A runner's own number, from a watch or by tapping along, beats any estimate.
 */
const KM_PER_MILE = 1.609344;
export const cadenceForPace = (secondsPerUnit: number, unit: "mi" | "km") => {
  const km = unit === "mi" ? KM_PER_MILE : 1;
  const kmh = (3600 * km) / secondsPerUnit;
  return Math.round(Math.min(192, Math.max(148, 140 + 2.3 * kmh)));
};

/** Steps either side of the estimate that a pace page and the finder treat as the typical range. */
export const CADENCE_SPREAD = 8;

export const cadenceRange = (typical: number) => ({
  typical,
  low: Math.max(CADENCE_MIN, typical - CADENCE_SPREAD),
  high: Math.min(CADENCE_MAX, typical + CADENCE_SPREAD)
});

/**
 * Step rate from tap times (milliseconds): the mean gap, leaving out gaps far
 * from the median (a missed or doubled tap) so one slip doesn't count.
 */
export const stepsFromTaps = (times: number[]) => {
  if (times.length < 5) return null;
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((g) => g > 200 && g < 800)
    .sort((a, b) => a - b);
  if (gaps.length < 4) return null;
  const median = gaps[Math.floor(gaps.length / 2)];
  const kept = gaps.filter((g) => g > median * 0.65 && g < median * 1.35);
  const mean = kept.reduce((sum, g) => sum + g, 0) / kept.length;
  const steps = Math.round(60000 / mean);
  return steps >= 120 && steps <= 220 ? steps : null;
};

export const clock = (seconds: number) => {
  const rounded = Math.round(seconds / 5) * 5;
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
};

export const parsePace = (value: string) => {
  const match = value.trim().match(/^(\d{1,2})(?::([0-5]\d))?$/);
  if (!match) return null;
  const seconds = Number(match[1]) * 60 + Number(match[2] ?? 0);
  return seconds >= 150 && seconds <= 1200 ? seconds : null;
};

/* ---------- Run types and effort ---------- */

export type RunType = "easy" | "long" | "tempo" | "intervals" | "race";
export type Feel = "easy" | "steady" | "hard" | "race";

export const RUN_TYPES: { id: RunType; label: string; feel: Feel; note: string }[] = [
  { id: "easy", label: "Easy run", feel: "easy", note: "Relaxed, chatty" },
  { id: "long", label: "Long run", feel: "steady", note: "Steady, builds late" },
  { id: "tempo", label: "Tempo", feel: "hard", note: "Comfortably hard" },
  { id: "intervals", label: "Intervals", feel: "hard", note: "Hard reps" },
  { id: "race", label: "Race", feel: "race", note: "All in" }
];

export const FEELS: { id: Feel; label: string; steps: number; energy: EnergyLevel; note: string }[] = [
  { id: "easy", label: "Easy", steps: 160, energy: 1, note: "Could chat the whole way" },
  { id: "steady", label: "Steady", steps: 166, energy: 2, note: "A few words at a time" },
  { id: "hard", label: "Hard", steps: 172, energy: 2, note: "Short phrases only" },
  { id: "race", label: "Race", steps: 178, energy: 3, note: "No talking" }
];

/** Energy the run wants, given how hard it feels. */
export const energyForFeel = (feel: Feel): EnergyLevel => FEELS.find((f) => f.id === feel)?.energy ?? 2;

/** Rough feel from a step rate, for runners who gave a pace. */
export const feelForSteps = (steps: number): Feel => (steps < 163 ? "easy" : steps < 169 ? "steady" : steps < 175 ? "hard" : "race");

/* ---------- Fit and playlist ---------- */

export type Slot = { steps: number; energy: EnergyLevel; phase: "warm" | "main" | "finish" };

export const fitOf = (song: LibSong, target: number) => {
  const match = stepsFor(song.b);
  if (!match) return null;
  return { ...match, off: Math.abs(match.steps - target) };
};

/**
 * Whether a song belongs on a running page at its step rate. A slow, quiet
 * song at 75 BPM counts two steps a beat at 150, but nobody runs to a
 * ballad: half-time songs need at least medium energy.
 */
export const runnable = (song: LibSong) => {
  const match = stepsFor(song.b);
  return Boolean(match && (!match.half || song.e >= 1));
};

/*
 * Christmas songs chart every December, so the charts count them among the
 * most played songs of all. They stay searchable and on their artists' pages
 * all year, and join the browse pages and playlists from November 20 to the
 * end of December. Halloween songs do the same in the second half of October.
 * Titles that don't name the season are listed whole.
 */
const CHRISTMAS =
  /\b(christmas(time)?|xmas|santa (claus|baby|tell me)|santa'?s coming|santa, can|(oh|hey|skinny) santa|kissing santa|jingle|sleigh|mistletoe|reindeer|rudolph|navidad|holly jolly|let it snow|winter wonderland|silent night|deck the halls?|o holy night|happy holidays|holiday season|for the holidays|snowman|little drummer boy|silver bells|ring out the bells|bach's bells|yule(tide)?|grinch|carol(l)?ing|god rest ye|first no[eë]l|a winter's tale|cold december night|snow in california|most wonderful time of the year|baby,? it'?s cold outside|fairytale of new york|saint nick|come all ye faithful|candy cane|wenceslas|mary's boy child|tannenbaum|marshmallow world|man with the bag|angels we have heard|child is born|do you hear what i hear|the manger)\b/i;
const CHRISTMAS_TITLES = new Set([
  "underneath the tree|kelly clarkson",
  "one more sleep|leona lewis",
  "stay another day|east 17",
  "2000 miles|pretenders",
  "walking in the air|aled jones",
  "linus and lucy|vince guaraldi trio",
  "i'll be home|meghan trainor",
  "my kind of present|meghan trainor",
  "december|ariana grande",
  "true love|ariana grande",
  "winter things|ariana grande",
  "warm in december|samara joy",
  "wintering|the 1975",
  "old toy trains|susan aglukark",
  "this one's for the children|new kids on the block"
]);
const HALLOWEEN = /\b(this is halloween|monster mash)\b/i;

type Titled = { t: string; a?: string };
const bareTitle = (song: Titled) => `${song.t.replace(/\s*[([].*$/, "")}|${song.a ?? ""}`.toLowerCase();
const isChristmas = (song: Titled) => CHRISTMAS.test(song.t) || CHRISTMAS_TITLES.has(bareTitle(song));
export const isHoliday = (song: Titled) => isChristmas(song) || HALLOWEEN.test(song.t);
export const inSeason = (song: Titled, now = new Date()) => {
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  if (HALLOWEEN.test(song.t)) return day >= 1015 && day <= 1031;
  return day >= 1120 || !isChristmas(song);
};

/**
 * Off the beat but worth a place: popular, lively songs whose tempo lands on
 * no running stride (most pop sits at 115-135 BPM). Exercise studies find
 * people pick music around 120-140 BPM to work out to when they aren't
 * matching steps to it, and it still lifts the effort.
 * "Big" means on the US or UK charts (reach.ts keeps every other song below CHART_FLOOR).
 */
export const offBeatPick = (song: LibSong) => !stepsFor(song.b) && song.e >= 2 && song.p >= CHART_FLOOR;

/* ---------- How well a song runs ---------- */

/** Live, stripped-down and remixed recordings: fine songs, rarely the one people mean. */
const ALTERNATE = /[([-].*\b(live|unplugged|acoustic|stripped|remix|mix|sessions?|demo|intro|interlude|skit|outro)\b/i;
const UNSUITABLE = /\b(white noise|baby sleep|lullaby|skit|rape)\b/i;

/**
 * One number for "would a runner be glad of this song", used in place of raw
 * popularity on every music page and in the Music Finder. Popularity alone
 * can't order the top: hundreds of songs share the highest score, so lists ran
 * A to Z and opened with ballads. Lively songs, songs people already run to
 * and songs with a beat for every step go up; quiet ones, alternate versions,
 * very short or long tracks, seasonal songs and BPMs we aren't sure of go
 * down (checked against Spotify, an unsure BPM is wrong about one time in
 * five; the rest, one in thirteen).
 * `wanted` is the energy one spot in a mix asks for; without it, more is better.
 */
export const runScore = (song: LibSong, wanted?: EnergyLevel) => {
  let score = (song.p / 100) * 4;
  score += wanted === undefined ? [-4, 0, 2, 2][song.e] : -Math.abs(song.e - wanted) * 2.2;
  if (stepsFor(song.b)?.half === false) score += 1;
  if (song.h) score += 3;
  if (ALTERNATE.test(song.t)) score -= 2;
  if (song.len && (song.len < 105 || song.len > 480)) score -= 3;
  if (isHoliday(song)) score -= 3;
  if (song.q) score -= 4;
  if (UNSUITABLE.test(song.t)) score -= 8;
  return score;
};

/**
 * Best to run to first. Ties keep the library's own order (popularity, then plays: library.ts).
 * With a target stride, songs more than two steps off it lose a little for every step.
 */
export const byRun = (songs: LibSong[], target?: number) =>
  songs
    .map((song) => ({ song, score: runScore(song) - (target ? Math.max(0, (fitOf(song, target)?.off ?? 20) - 2) * 0.6 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.song);

/** One song an artist, and no song twice, in the first `lead` places. Everything else keeps its order. */
export const mixArtists = (songs: LibSong[], lead = 12) => {
  const seen = new Set<string>();
  const first: LibSong[] = [];
  const rest: LibSong[] = [];
  for (const song of songs) {
    const artist = leadArtist(song);
    if (first.length < lead && !seen.has(artist)) {
      seen.add(artist);
      first.push(song);
    } else rest.push(song);
  }
  return [...first, ...rest];
};
/** "Calvin Harris & Dua Lipa" and "Calvin Harris" are one artist here. */
const leadArtist = (song: LibSong) => song.a.toLowerCase().split(/,| & | feat\.? | x /)[0].trim();

/** Two or three words on why a song suits its spot. */
export const whyItFits = (song: LibSong, slot: Slot) => {
  const fit = fitOf(song, slot.steps);
  if (!fit) return "Off-beat lift";
  if (slot.phase === "finish" && song.e >= 2) return "Big finish";
  if (slot.phase === "warm" && song.e <= 1) return "Easy start";
  if (song.e === 3 && fit.off <= 2) return "Full send";
  if (fit.half) return fit.off <= 1 ? "Half-time lock" : "Half-time groove";
  if (fit.off <= 1) return "Right on stride";
  return "Near your stride";
};

const hash = (text: string, seed: number) => {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
};

/** How far seeded luck can move a song. Mix 1 has none: everyone's first mix is the best one we can build. */
const LUCK = 6.5;
const luck = (song: LibSong, seed: number) => (seed > 1 ? hash(song.id, seed) * LUCK : 0);

type ScoreOptions = { window: number; seed: number; genres: string[]; offBeat?: boolean; clean?: boolean };

/** How well a song suits one spot, or null when it can't go there. */
export const scoreSong = (song: LibSong, slot: Slot, options: ScoreOptions) => {
  const fit = fitOf(song, slot.steps);
  if (fit ? fit.off > options.window || (fit.half && song.e === 0) : !options.offBeat || !offBeatPick(song)) return null;
  if ((options.clean && song.x !== 0) || !inSeason(song)) return null;
  const genre = options.genres.length && song.g.some((g) => options.genres.includes(g)) ? 3 : 0;
  // Off the beat (when asked for) counts like a song five steps off: never ahead of a close fit.
  return 10 - (fit ? fit.off : 5) * 1.2 + runScore(song, slot.energy) + genre + luck(song, options.seed);
};

export type PlaylistRequest = {
  steps: number;
  energy: EnergyLevel;
  minutes: number;
  genres: string[];
  runType: RunType;
  seed: number;
  /** Songs from the last few mixes, left out while anything else fits. */
  recent?: Set<string>;
  /** Mix in popular songs off the beat (at most a third of the main set and finish). */
  offBeat?: boolean;
  /** Only songs Deezer has checked and doesn't mark explicit. */
  clean?: boolean;
};

export type PlaylistTrack = { song: LibSong; slot: Slot; why: string };
export type PlaylistPhase = { id: Slot["phase"]; label: string; note: string; steps: number; tracks: PlaylistTrack[] };

const PHASE_NAMES: Record<Slot["phase"], { label: string; note: string }> = {
  warm: { label: "Warm up", note: "A touch slower and calmer while you settle in." },
  main: { label: "Main set", note: "Locked to your stride." },
  finish: { label: "Finish", note: "Same stride, the loudest songs saved for last." }
};

/** Said on a song without the genre tag asked for, once those run out. Our tags miss some, so it never says "not punk". */
export const OTHER_GENRE = "Fills the run";
/** What to reach for first when a small genre runs out. */
const NEXT_GENRE: Record<string, string[]> = {
  punk: ["rock"],
  metal: ["rock"],
  blues: ["rock", "soul"],
  jazz: ["soul"],
  soul: ["r-and-b"],
  folk: ["country"],
  world: ["latin"]
};

export const lengthOf = (song: LibSong) => song.len ?? 215;

/**
 * Build the playlist: warm-up (about a fifth of the time), main set, finish
 * (about a sixth), filled to the minutes asked for with real song lengths.
 * Songs must line up with the slot's step rate (on the beat or half-time); the
 * window widens only if the library runs short. A picked genre goes first and
 * other songs only fill what it can't. At most two songs per artist.
 */
export const buildPlaylist = (library: LibSong[], request: PlaylistRequest): PlaylistPhase[] => {
  const total = request.minutes * 60;
  const finishTime = total / 6;
  const warmTime = request.minutes >= 20 ? total / 5 : 0;
  const up = (e: number) => Math.min(3, e + 1) as EnergyLevel;
  const down = (e: number) => Math.max(0, e - 1) as EnergyLevel;
  const { energy, genres, seed, recent, clean } = request;
  const slots: Record<Slot["phase"], Slot> = {
    warm: { phase: "warm", steps: clampSteps(request.steps - 4), energy: down(energy) },
    main: { phase: "main", steps: clampSteps(request.steps), energy },
    finish: { phase: "finish", steps: clampSteps(request.steps + (request.runType === "easy" ? 0 : 2)), energy: up(energy) }
  };

  const nearby = genres.flatMap((g) => NEXT_GENRE[g] ?? []);
  const inGenre = (song: LibSong) => !genres.length || song.g.some((g) => genres.includes(g));
  const used = new Set<string>();
  const perArtist = new Map<string, number>();
  // One release of a song is enough: "Titanium" and "Titanium (Remix)" are the same pick.
  const pick = (song: LibSong) => `${leadArtist(song)}|${song.t.replace(/\s*([([]| - ).*$/, "").toLowerCase()}`;
  const free = (song: LibSong) => !used.has(song.id) && !used.has(pick(song)) && (perArtist.get(leadArtist(song)) ?? 0) < 2;

  /** Good enough to be chosen for its length: a song we'd pick anyway, and not one from the last few mixes. */
  const fine = (song: LibSong, slot: Slot) => !recent?.has(song.id) && runScore(song, slot.energy) >= 0;

  /** Songs for one spot, best first. */
  const ranked = (slot: Slot, only: (song: LibSong) => boolean, window: number, offBeat = false) =>
    library
      .flatMap((song) => {
        if (used.has(song.id) || !only(song) || (offBeat && fitOf(song, slot.steps))) return [];
        const score = scoreSong(song, slot, { window, seed, genres: nearby, offBeat, clean });
        return score === null ? [] : [{ song, score: score - (recent?.has(song.id) ? 12 : 0) }];
      })
      .sort((a, b) => b.score - a.score)
      .map((x) => x.song);

  /** Take songs until `seconds` are filled, choosing the last one for its length. Returns the seconds still open. */
  const fill = (tracks: PlaylistTrack[], songs: LibSong[], slot: Slot, seconds: number) => {
    let left = seconds;
    const take = (song: LibSong) => {
      const artist = leadArtist(song);
      used.add(song.id).add(pick(song));
      perArtist.set(artist, (perArtist.get(artist) ?? 0) + 1);
      tracks.push({ song, slot, why: inGenre(song) ? whyItFits(song, slot) : OTHER_GENRE });
      left -= lengthOf(song);
    };
    for (let i = 0; i < songs.length && left > 45; i += 1) {
      const song = songs[i];
      if (!free(song)) continue;
      if (left > 340) {
        take(song);
        continue;
      }
      const miss = (s: LibSong) => Math.abs(lengthOf(s) - left);
      const last = songs.slice(i, i + 60).filter((s) => free(s) && fine(s, slot)).sort((a, b) => miss(a) - miss(b))[0];
      if (last && miss(last) <= 25) take(last);
      else if (lengthOf(song) <= left && fine(song, slot)) take(song);
    }
    return left;
  };

  const build = (phase: Slot["phase"], seconds: number) => {
    const slot = slots[phase];
    const tracks: PlaylistTrack[] = [];
    if (seconds <= 0) return tracks;
    // Off-beat picks (when asked for) get a third of the main set and finish, never the warm-up:
    // they score below any close fit, so they have to be given their places.
    const lifts: PlaylistTrack[] = [];
    if (request.offBeat && phase !== "warm") fill(lifts, ranked(slot, inGenre, 0, true), slot, Math.max(seconds / 3, 200));
    let left = seconds - lifts.reduce((sum, t) => sum + lengthOf(t.song), 0);
    for (const [only, window] of [
      [inGenre, genres.length ? 4 : 3],
      [() => true, 3],
      [() => true, 5],
      [() => true, 8]
    ] as [(song: LibSong) => boolean, number][]) {
      if (left <= 45) break;
      left = fill(tracks, ranked(slot, only, window), slot, left);
    }
    // A minute or so left and no song that short: one that runs a little over beats stopping early.
    if (phase === "main" && left > 45) {
      const miss = (song: LibSong) => Math.abs(lengthOf(song) - left);
      const near = ranked(slot, inGenre, 5).concat(ranked(slot, () => true, 5)).filter((s) => free(s) && fine(s, slot)).sort((a, b) => miss(a) - miss(b))[0];
      if (near && miss(near) < left) fill(tracks, [near], slot, lengthOf(near));
    }
    // Spread the off-beat ones out: every third song.
    for (let i = 2; lifts.length; i += 3) tracks.splice(Math.min(i, tracks.length), 0, lifts.shift()!);
    if (phase === "finish") tracks.sort((a, b) => a.song.e - b.song.e);
    return tracks;
  };

  // The main set is built last, so it can make the whole mix come out at the time asked for.
  const seconds = (tracks: PlaylistTrack[]) => tracks.reduce((sum, t) => sum + lengthOf(t.song), 0);
  const finish = build("finish", finishTime);
  const warm = build("warm", warmTime);
  const main = build("main", total - seconds(finish) - seconds(warm));
  return ([["warm", warm], ["main", main], ["finish", finish]] as const)
    .filter(([, tracks]) => tracks.length)
    .map(([id, tracks]) => ({ id, ...PHASE_NAMES[id], steps: slots[id].steps, tracks }));
};

/** How people type it: "dont stop", "acdc", "jay z" and "kesha" find Don't Stop, AC/DC, JAY-Z and Ke$ha. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’‘./]/g, "")
    .replace(/\$/g, "s")
    .replace(/(?<=\p{L})!(?=\p{L})/gu, "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Search the library by title or artist; best fit to the target first when one is given. */
export const searchSongs = (library: LibSong[], query: string, target?: number, limit = 30) => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const whole = words.join(" ");
  const hay = (s: LibSong) => plain(`${s.t} ${s.a}`);
  return library
    .filter((song) => {
      const text = hay(song);
      return words.every((w) => text.includes(w));
    })
    .map((song) => {
      const fit = target ? fitOf(song, target) : null;
      const starts = hay(song).startsWith(words[0]) ? 1 : 0;
      // Typed in full: an artist brings their own songs, a title brings that song.
      const theirs = plain(song.a) === whole ? 8 + song.p / 10 : plain(song.t) === whole ? 3 : 0;
      // The song people mean comes first (popularity), then how well it fits the stride.
      const fitScore = target ? (fit && fit.off <= 3 ? 4 : 0) - (fit ? Math.min(fit.off, 20) : 24) / 4 : 0;
      return { song, rank: song.p / 5 + starts * 2 + theirs + fitScore };
    })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map((x) => x.song);
};
