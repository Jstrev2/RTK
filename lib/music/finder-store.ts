import {
  CADENCE_MAX,
  CADENCE_MIN,
  FEELS,
  GENRES,
  RUN_TYPES,
  cadenceForPace,
  clampSteps,
  energyForFeel,
  parsePace,
  type EnergyLevel,
  type Feel,
  type LibSong,
  type PlaylistPhase,
  type RunType,
  type Slot
} from "./shared";

/*
 * What the Music Finder remembers in this browser and reads from links.
 * Everything here may come from an old version of the site, another tab or a
 * hand-typed address, so each value is checked on its own: a bad one falls
 * back to its default and the rest is kept. Pure functions, tested by
 * scripts/check-music.mjs.
 */

export type Inputs = {
  runType: RunType;
  /** steps: the runner's own saved number (best); pace: an estimate with a range; feel: a typical stride for the effort. */
  mode: "steps" | "pace" | "feel";
  pace: string;
  unit: "mi" | "km";
  feel: Feel;
  minutes: number;
  genres: string[];
  nudge: number;
  seed: number;
  /** Mix in popular songs off the beat. */
  offBeat: boolean;
};

export const DEFAULTS: Inputs = { runType: "easy", mode: "feel", pace: "10:00", unit: "mi", feel: "easy", minutes: 30, genres: [], nudge: 0, seed: 1, offBeat: false };
export const MIN_MINUTES = 20;
export const MAX_MINUTES = 120;
const RUN_ENERGY: Record<RunType, EnergyLevel> = { easy: 1, long: 1, tempo: 2, intervals: 3, race: 3 };

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const isRun = (v: unknown): v is RunType => RUN_TYPES.some((r) => r.id === v);
const isFeel = (v: unknown): v is Feel => FEELS.some((f) => f.id === v);
const isGenre = (v: unknown): v is string => GENRES.some((g) => g.slug === v);
const isMinutes = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= MIN_MINUTES && (v as number) <= MAX_MINUTES;
const isSteps = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= CADENCE_MIN && (v as number) <= CADENCE_MAX;

export const parseInputs = (value: unknown): Inputs => {
  const v = record(value);
  return {
    runType: isRun(v.runType) ? v.runType : DEFAULTS.runType,
    mode: v.mode === "steps" || v.mode === "pace" || v.mode === "feel" ? v.mode : DEFAULTS.mode,
    pace: typeof v.pace === "string" && parsePace(v.pace) ? v.pace : DEFAULTS.pace,
    unit: v.unit === "km" ? "km" : "mi",
    feel: isFeel(v.feel) ? v.feel : DEFAULTS.feel,
    minutes: isMinutes(v.minutes) ? v.minutes : DEFAULTS.minutes,
    genres: Array.isArray(v.genres) ? [...new Set(v.genres.filter(isGenre))] : [],
    nudge: Number.isInteger(v.nudge) && Math.abs(v.nudge as number) <= 60 ? (v.nudge as number) : 0,
    seed: Number.isInteger(v.seed) && (v.seed as number) > 0 && (v.seed as number) < 1e9 ? (v.seed as number) : 1,
    offBeat: v.offBeat === true
  };
};

/** The stride and energy the playlist is built around. `own` is the runner's saved steps a minute, if any. */
export const planOf = (inputs: Inputs, own: number | null) => {
  const mode = inputs.mode === "steps" && !own ? "feel" : inputs.mode;
  const paceSeconds = parsePace(inputs.pace) ?? parsePace(DEFAULTS.pace)!;
  const base = mode === "steps" ? own! : mode === "pace" ? cadenceForPace(paceSeconds, inputs.unit) : FEELS.find((f) => f.id === inputs.feel)!.steps;
  const feel = mode === "feel" ? inputs.feel : RUN_TYPES.find((r) => r.id === inputs.runType)!.feel;
  return {
    mode,
    base,
    steps: clampSteps(base + inputs.nudge),
    energy: Math.max(energyForFeel(feel), RUN_ENERGY[inputs.runType]) as EnergyLevel
  };
};

/** Everything that decides which songs come out. A stored mix with another key was built for other settings. */
export const keyOf = (inputs: Inputs, own: number | null, clean: boolean) => {
  const { steps, energy } = planOf(inputs, own);
  return [steps, energy, inputs.minutes, inputs.runType, inputs.seed, inputs.offBeat ? 1 : 0, clean ? 1 : 0, inputs.genres.join("+")].join("|");
};

/** The settings and Clean only as they were when a mix was built, even if the runner's own steps have changed since. */
export const settingsOf = (inputs: Inputs, key: string, own: number | null) => {
  const [was, , , , , , wasClean] = key.split("|");
  const { steps, base } = planOf(inputs, own);
  const then = Number(was);
  return { clean: wasClean === "1", inputs: !isSteps(then) || steps === then ? inputs : { ...inputs, nudge: then - base } };
};

/** The nudge that moves the stride by `by`, never past the ends (so one press back always shows). */
export const nudged = (inputs: Inputs, own: number | null, by: number) => {
  const { steps, base } = planOf(inputs, own);
  return clampSteps(steps + by) - base;
};

/** Settings from a link (/music pages, ChatGPT, bookmarks), or null when it carries none we understand. */
export const fromLink = (inputs: Inputs, params: URLSearchParams): Inputs | null => {
  let next = inputs;
  const run = params.get("run");
  if (isRun(run)) next = { ...next, runType: run, feel: RUN_TYPES.find((r) => r.id === run)!.feel, mode: "feel", nudge: 0 };
  const feel = params.get("feel");
  if (isFeel(feel)) next = { ...next, feel, mode: "feel", nudge: 0 };
  const pace = params.get("pace");
  if (pace && parsePace(pace)) next = { ...next, mode: "pace", pace, unit: params.get("unit") === "km" ? "km" : "mi", nudge: 0 };
  const steps = Number(params.get("steps"));
  if (isSteps(steps)) {
    const near = FEELS.reduce((best, f) => (Math.abs(f.steps - steps) < Math.abs(best.steps - steps) ? f : best));
    next = { ...next, mode: "feel", feel: near.id, nudge: steps - near.steps };
  }
  const genre = params.get("genre");
  if (isGenre(genre)) next = { ...next, genres: [genre] };
  const minutes = Number(params.get("minutes"));
  if (isMinutes(minutes)) next = { ...next, minutes };
  return next === inputs ? null : next;
};

/* ---------- The last playlist ---------- */

type SavedPhase = { id: Slot["phase"]; label: string; note: string; steps: number; tracks: { id: string; slot: Slot; why: string }[] };
export type Stored = { inputs: Inputs; phases: SavedPhase[]; key: string | null; edited: boolean };

export const packStore = (inputs: Inputs, phases: PlaylistPhase[], key: string, edited: boolean) =>
  JSON.stringify({
    inputs,
    key,
    edited,
    phases: phases.map((p) => ({ ...p, tracks: p.tracks.map((t) => ({ id: t.song.id, slot: t.slot, why: t.why })) }))
  });

const PHASES = ["warm", "main", "finish"];
const isStride = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 100 && v <= 260;
const parseSlot = (value: unknown): Slot | null => {
  const v = record(value);
  return PHASES.includes(v.phase as string) && isStride(v.steps) && [0, 1, 2, 3].includes(v.energy as number)
    ? { phase: v.phase as Slot["phase"], steps: v.steps, energy: v.energy as EnergyLevel }
    : null;
};

export const parseStore = (raw: string | null): Stored | null => {
  if (!raw) return null;
  let value: Record<string, unknown>;
  try {
    value = record(JSON.parse(raw));
  } catch {
    return null;
  }
  const phases = (Array.isArray(value.phases) ? value.phases : []).flatMap((item): SavedPhase[] => {
    const p = record(item);
    if (!PHASES.includes(p.id as string) || !isStride(p.steps) || !Array.isArray(p.tracks)) return [];
    const tracks = p.tracks.flatMap((entry) => {
      const t = record(entry);
      const slot = parseSlot(t.slot);
      return typeof t.id === "string" && slot ? [{ id: t.id, slot, why: typeof t.why === "string" ? t.why : "" }] : [];
    });
    return [{ id: p.id as Slot["phase"], label: typeof p.label === "string" ? p.label : "", note: typeof p.note === "string" ? p.note : "", steps: p.steps, tracks }];
  });
  return { inputs: parseInputs(value.inputs), phases, key: typeof value.key === "string" ? value.key : null, edited: value.edited === true };
};

/** Put the songs back in a stored playlist. Empty when none of them are in the library any more. */
export const loadPhases = (saved: Stored["phases"], songs: Map<string, LibSong>): PlaylistPhase[] => {
  const phases = saved.map((p) => ({
    ...p,
    tracks: p.tracks.flatMap((t) => {
      const song = songs.get(t.id);
      return song ? [{ song, slot: t.slot, why: t.why }] : [];
    })
  }));
  return phases.some((p) => p.tracks.length) ? phases : [];
};

/* ---------- Songs added here that the cached library may not have yet ---------- */

export const parseAdded = (raw: string | null): LibSong[] => {
  let list: unknown;
  try {
    list = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const text = (v: unknown) => (typeof v === "string" && v ? v : null);
  return list.slice(0, 50).flatMap((item): LibSong[] => {
    const v = record(item);
    const id = text(v.id);
    const t = text(v.t);
    const a = text(v.a);
    if (!id || !t || !a || typeof v.b !== "number" || !(v.b >= 40 && v.b <= 250)) return [];
    return [
      {
        id,
        t,
        a,
        b: v.b,
        e: ([0, 1, 2, 3].includes(v.e as number) ? v.e : 1) as EnergyLevel,
        g: Array.isArray(v.g) ? v.g.filter((x): x is string => typeof x === "string") : [],
        i: text(v.i),
        s: text(v.s),
        d: typeof v.d === "number" ? v.d : null,
        p: typeof v.p === "number" && Number.isFinite(v.p) ? v.p : 0,
        ...(typeof v.len === "number" && v.len > 0 ? { len: v.len } : {}),
        ...(v.x === 0 || v.x === 1 ? { x: v.x } : {}),
        ...(v.q === 1 ? { q: 1 as const } : {})
      }
    ];
  });
};
