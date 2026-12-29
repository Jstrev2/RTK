"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SignupCard } from "@/components/account-gate";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { useToolResult } from "@/lib/use-tool-result";
import { lazySupabase } from "@/lib/lazy-supabase";
import {
  CADENCE_MAX,
  CADENCE_MIN,
  FEELS,
  GENRES,
  OTHER_GENRE,
  RUN_TYPES,
  buildPlaylist,
  cadenceForPace,
  cadenceRange,
  coverUrl,
  fetchLibrary,
  fitOf,
  genreName,
  lengthOf,
  parsePace,
  scoreSong,
  searchSongs,
  spotifyLink,
  whyItFits,
  type LibSong,
  type PlaylistPhase,
  type RunType,
  type Slot
} from "@/lib/music/shared";
import { DEFAULTS, MAX_MINUTES, MIN_MINUTES, fromLink, keyOf, loadPhases, nudged, packStore, parseAdded, parseStore, planOf, settingsOf, type Inputs } from "@/lib/music/finder-store";
import { useCleanOnly } from "@/lib/music/clean-only";
import { WEEKLY, parseWeekly, weekName, weekOf, weeklyMix } from "@/lib/music/weekly";
import { decodeMix, encodeMix } from "@/lib/music/share";
import MixLibrary from "./mix-library";
import { startSpotifySave, spotifyRedirectUri } from "@/lib/music/spotify-export";
import { readStride, useMyStride } from "@/lib/music/my-stride";
import StridePicker from "@/components/music/stride-picker";
import styles from "./finder.module.css";

/* ---------- Icons ---------- */

const Svg = ({ d, fill = false }: { d: string; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const PlayIcon = () => <Svg fill d="M8 5.5v13l11-6.5z" />;
const PauseIcon = () => <Svg fill d="M7 5h4v14H7zM13 5h4v14h-4z" />;
const SwapIcon = () => <Svg d="M7 7h11l-3-3M17 17H6l3 3" />;
const CloseIcon = () => <Svg d="M6 6l12 12M18 6L6 18" />;
const SearchIcon = () => <Svg d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />;

/* ---------- State ---------- */

const STORE = "rtk-music-finder-v3";
const ADDED = "rtk-music-added";
const LENGTHS = [20, 30, 45, 60, 90, 120];
/** How many earlier mixes Undo can bring back. */
const UNDO_STEPS = 20;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked
  }
};
const rememberAdded = (song: LibSong) => {
  try {
    localStorage.setItem(ADDED, JSON.stringify([song, ...parseAdded(read(ADDED)).filter((s) => s.id !== song.id)].slice(0, 50)));
  } catch {
    /* storage blocked */
  }
};

const minutesOf = (phases: PlaylistPhase[]) => Math.round(phases.flatMap((p) => p.tracks).reduce((sum, t) => sum + lengthOf(t.song), 0) / 60);
const songsIn = (phases: PlaylistPhase[]) => phases.reduce((n, p) => n + p.tracks.length, 0);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/*
 * The page arrives with the default mix in it. Someone with a mix of their own,
 * or a link to another, shouldn't see that one first: this runs before the page
 * paints and hides it (finder.module.css) until theirs is in place.
 */
const HOLD = "data-own-mix";
const holdDefault = `try{if(localStorage.getItem("${STORE}")||localStorage.getItem("rtk-my-stride")||location.search||location.hash)document.documentElement.setAttribute("${HOLD}","")}catch(e){}`;

/** The list as it stood before a change, for Undo. */
type Snapshot = { inputs: Inputs; phases: PlaylistPhase[]; shared: boolean; key: string; edited: boolean };

type FoundTrack = { source: "spotify" | "deezer"; id: string; title: string; artist: string; album: string; image: string | null; seconds: number; songId: string | null };

/* ---------- Component ---------- */

/** `first` is the default mix, built on the server so the page opens on songs instead of a loading box. */
export default function MusicFinder({ spotifyClientId, first }: { spotifyClientId: string; first: PlaylistPhase[] }) {
  const { user, supabaseAvailable } = useAuth();

  const [library, setLibrary] = useState<LibSong[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [inputs, setInputs] = useState<Inputs>(DEFAULTS);
  const [phases, setPhases] = useState<PlaylistPhase[]>(first);
  const [ready, setReady] = useState(false);
  const [edited, setEdited] = useState(false);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [paceText, setPaceText] = useState(DEFAULTS.pace);
  const [swap, setSwap] = useState<{ phase: number; index: number } | null>(null);
  const [swapQuery, setSwapQuery] = useState("");
  const [panel, setPanel] = useState<"library" | "spotify" | null>(null);
  const [panelFirst, setPanelFirst] = useState(false);
  const [query, setQuery] = useState("");
  const [spotifyResults, setFoundTracks] = useState<FoundTrack[]>([]);
  const [spotifyBusy, setSpotifyBusy] = useState("");
  const [shared, setShared] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportText, setExportText] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const playlistRef = useRef<HTMLElement>(null);
  const [mixUrl, setMixUrl] = useState("");
  const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [mySongs, setMySongs] = useState<string[]>([]);
  const [allGenres, setAllGenres] = useState(false);
  // The phone's own share sheet, where the browser has one.
  const [canSend, setCanSend] = useState<boolean | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  /** The settings the list on screen was built for (keyOf). */
  const builtFor = useRef("");
  /** Songs from the last few mixes, so New mix brings new ones. */
  const recent = useRef<string[][]>([]);
  const scrollToList = useRef(false);
  /** The weekly mixes so far, when the browser won't store them. */
  const weeklyHere = useRef<string | null>(null);
  /** Where the keyboard goes once the control just used is gone. */
  const focusNext = useRef<(() => HTMLElement | null | undefined) | null>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  /** They've used the weekly mix before and haven't opened this week's yet. */
  const [weekIsNew, setWeekIsNew] = useState(false);

  const libraryLoaded = library !== null;
  const byId = useMemo(() => new Map((library ?? []).map((s) => [s.id, s])), [library]);

  // Target stride from what the runner told us: their own number first.
  const [myStride] = useMyStride();
  const [clean, setClean] = useCleanOnly();
  const own = myStride?.steps ?? null;
  const { mode, base, steps, energy } = planOf(inputs, own);
  const typedPace = parsePace(paceText);
  const paceRange = typedPace ? cadenceRange(cadenceForPace(typedPace, inputs.unit)) : null;
  const key = keyOf(inputs, own, clean);
  useToolResult("music_mix_built", ready && libraryLoaded, !shared && songsIn(phases) > 0, key);

  /* The server's mix is the default one: anyone who left another, or came by a link, waits for theirs instead. */
  useEffect(() => {
    // On a computer, copying is quicker than the system's share window.
    setCanSend(typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches);
    if (read(STORE) || readStride() || window.location.search || window.location.hash.startsWith("#mix=")) setPhases([]);
    document.documentElement.removeAttribute(HOLD);
    const { weeks } = parseWeekly(read(WEEKLY));
    setWeekIsNew(weeks.length > 0 && weeks[0].week !== weekOf());
  }, []);

  /* Load the library and whatever the runner had before. */
  const loadLibrary = useCallback(() => {
    setLoadError(false);
    fetchLibrary()
      .then((songs) => {
        // Songs added here in the last while may not be in the cached library yet.
        const have = new Set(songs.map((s) => s.id));
        setLibrary([...parseAdded(read(ADDED)).filter((s) => !have.has(s.id)), ...songs]);
      })
      .catch(() => setLoadError(true));
  }, []);
  useEffect(loadLibrary, [loadLibrary]);

  /** Show the mix a link carries. */
  const openHash = useCallback(
    (hash: string) => {
      const incoming = decodeMix(hash, byId);
      if (!incoming) return false;
      setPhases(incoming.mix);
      setShared(true);
      setEdited(false);
      setSwap(null);
      setPast([]);
      scrollToList.current = true;
      const gone = incoming.missing;
      setMessage(gone ? `${plural(gone, "song")} in this mix ${gone === 1 ? "is" : "are"} no longer in the library.` : "");
      return incoming.mix;
    },
    [byId]
  );

  useEffect(() => {
    if (!library || ready) return;
    const params = new URLSearchParams(window.location.search);
    const stored = parseStore(read(STORE));
    const wasClean = read("rtk-music-clean") === "1";
    const stride = readStride()?.steps ?? null;
    let next = stored?.inputs ?? DEFAULTS;
    // A runner who has saved their own steps a minute starts from it.
    if (stride && (!stored || next.mode === "feel")) next = { ...next, mode: "steps", nudge: 0 };
    const mine = stored ? loadPhases(stored.phases, byId) : [];
    const mineKey = stored?.key ?? keyOf(next, stride, wasClean);
    const linked = fromLink(next, params);
    // Site search and artist pages send songs here as ?q=title: open the library search on it.
    const q = params.get("q");
    if (q) {
      setPanel("library");
      setPanelFirst(true);
      setQuery(q.slice(0, 120));
    }
    const returning = params.get("export") === "copy";
    const hash = window.location.hash.startsWith("#mix=") ? window.location.hash : "";
    const incoming = hash ? openHash(hash) : false;
    if (incoming) {
      next = { ...DEFAULTS, minutes: Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, minutesOf(incoming))) };
      builtFor.current = keyOf(next, stride, wasClean);
      if (!returning) trackEvent("music_mix_open");
    } else if (linked) {
      // The link's settings build a new mix; the last one is an Undo away.
      if (mine.length) setPast([{ inputs: next, phases: mine, shared: false, key: mineKey, edited: stored!.edited }]);
      next = linked;
    } else if (mine.length) {
      // Built for other settings only when the runner changed their steps or Clean only on another page.
      builtFor.current = mineKey;
      setPhases(mine);
      setEdited(stored!.edited);
    }
    if (hash && !incoming) setMessage("This mix link is incomplete, or its songs are no longer available. Here is your usual playlist.");
    if (returning) setMessage("Your mix is here. Copy the list or keep it in Saved mixes.");
    if (returning || (linked && window.location.hash === "#playlist")) scrollToList.current = true;
    // The link has done its job: reloading must not undo the changes made since.
    if (window.location.search || (hash && !incoming)) window.history.replaceState(window.history.state, "", window.location.pathname + (incoming ? hash : ""));
    builtInputs.current = next;
    setPaceText(next.pace);
    setInputs(next);
    setReady(true);
  }, [library, ready, byId, openHash]);

  /* A mix link pasted into this tab. */
  useEffect(() => {
    if (!ready) return;
    const pasted = () => {
      if (window.location.hash.startsWith("#mix=") && !openHash(window.location.hash)) setMessage("This mix link is incomplete, or its songs are no longer available.");
    };
    window.addEventListener("hashchange", pasted);
    return () => window.removeEventListener("hashchange", pasted);
  }, [ready, openHash]);

  const builtInputs = useRef<Inputs>(DEFAULTS);
  const snapshot = (): Snapshot => ({ inputs: builtInputs.current, phases, shared, key: builtFor.current, edited });
  const remember = (...before: Snapshot[]) => setPast((prev) => [...prev, ...before.filter((b) => songsIn(b.phases))].slice(-UNDO_STEPS));

  /* Build a new mix when the run changes. A song added to the library must not reshuffle the list. */
  useEffect(() => {
    if (!library || !ready) return;
    if (key === builtFor.current) {
      builtInputs.current = inputs;
      return;
    }
    if (builtFor.current) {
      const before = [snapshot()];
      // A mix opened from a link is about to give way to the runner's own list, so keep both.
      if (shared) {
        const stored = parseStore(read(STORE));
        const mine = stored ? loadPhases(stored.phases, byId) : [];
        if (mine.length) before.unshift({ inputs: stored!.inputs, phases: mine, shared: false, key: stored!.key ?? keyOf(stored!.inputs, own, clean), edited: stored!.edited });
      }
      remember(...before);
      if (edited || shared) setMessage(`This is a new mix. Undo brings back ${shared ? "the one you opened" : "the one you edited"}.`);
      else setMessage("");
    }
    if (shared) {
      setShared(false);
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    builtFor.current = key;
    builtInputs.current = inputs;
    setSwap(null);
    // Back to settings they'd already edited a mix for: that mix, not a fresh one.
    const theirs = [...past].reverse().find((p) => p.edited && !p.shared && p.key === key);
    if (theirs) {
      setPhases(theirs.phases);
      setEdited(true);
      setMessage("Back to the mix you edited.");
      return;
    }
    setPhases(
      buildPlaylist(library, {
        steps,
        energy,
        minutes: inputs.minutes,
        genres: inputs.genres,
        runType: inputs.runType,
        seed: inputs.seed,
        offBeat: inputs.offBeat,
        clean,
        recent: new Set(recent.current.flat())
      })
    );
    setEdited(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryLoaded, ready, key]);

  const undo = () => {
    const last = past[past.length - 1];
    if (!last) return;
    if (past.length === 1) focusNext.current = () => shareButton.current;
    setPast(past.slice(0, -1));
    const then = settingsOf(last.inputs, last.key, own);
    // Changing the settings back must not build again: the list for them is right here.
    builtFor.current = keyOf(then.inputs, own, then.clean);
    builtInputs.current = then.inputs;
    if (then.clean !== clean) setClean(then.clean);
    setInputs(then.inputs);
    setPaceText(last.inputs.pace);
    setPhases(last.phases);
    setEdited(last.edited);
    setShared(last.shared);
    if (!last.shared) window.history.replaceState(window.history.state, "", window.location.pathname);
    setSwap(null);
    setMessage("Undone.");
  };

  /* Remember the run and the playlist (it has to survive a reload and the trip to Spotify). */
  useEffect(() => {
    if (!ready || shared || !builtFor.current) return;
    try {
      localStorage.setItem(STORE, packStore(inputs, phases, builtFor.current, edited));
    } catch {
      /* storage blocked */
    }
  }, [inputs, phases, ready, shared, edited]);

  useEffect(() => {
    setMixUrl("");
    setExportText("");
    setExportMessage("");
    if (ready && scrollToList.current && songsIn(phases)) {
      scrollToList.current = false;
      playlistRef.current?.scrollIntoView({ block: "start" });
    }
  }, [phases, ready]);

  /* A pace counts once it's typed in full: half of "9:30" is a different pace. */
  useEffect(() => {
    if (!ready || inputs.mode !== "pace" || !typedPace || paceText === inputs.pace) return;
    const timer = setTimeout(() => setInputs((p) => ({ ...p, pace: paceText, nudge: 0 })), 600);
    return () => clearTimeout(timer);
  }, [paceText, typedPace, inputs.mode, inputs.pace, ready]);

  /* Songs this runner added. Someone else signing in, or nobody, starts from none. */
  const userId = user?.id;
  useEffect(() => {
    setMySongs([]);
    if (!userId) return;
    let live = true;
    (async () => {
      const supabase = await lazySupabase();
      if (!supabase) return;
      const { data } = await supabase.from("user_songs").select("song_id").order("created_at", { ascending: false });
      if (live) setMySongs(((data ?? []) as { song_id: string }[]).map((r) => r.song_id));
    })().catch(() => { /* Offline: their songs come back on the next visit. */ });
    return () => { live = false; };
  }, [userId]);

  const set = <K extends keyof Inputs>(key: K, value: Inputs[K]) => setInputs((prev) => ({ ...prev, [key]: value }));

  /* ---------- Preview audio ---------- */

  const togglePlay = useCallback(
    (song: LibSong) => {
      if (!song.d) {
        window.open(spotifyLink(song), "_blank", "noopener");
        return;
      }
      if (!audio.current) audio.current = new Audio();
      const player = audio.current;
      if (playing === song.id) {
        player.pause();
        setPlaying(null);
        return;
      }
      player.src = `/api/music/preview/${song.d}`;
      player.onended = () => setPlaying(null);
      player.play().then(
        () => setPlaying(song.id),
        (error: Error) => {
          setPlaying(null);
          // AbortError only means another song was tapped first.
          if (error.name !== "AbortError") setMessage(`The preview of "${song.t}" didn't play. You can still open it in Spotify.`);
        }
      );
      trackEvent("music_preview");
    },
    [playing]
  );

  useEffect(() => () => audio.current?.pause(), []);

  /* ---------- Edits ---------- */

  useEffect(() => {
    const find = focusNext.current;
    focusNext.current = null;
    find?.()?.focus();
  });
  const rowButton = (phaseIndex: number, index: number, does: "swap" | "remove") =>
    playlistRef.current?.querySelector<HTMLElement>(`[data-row="${phaseIndex}-${index}"] [data-does="${does}"]`);

  const inPlaylist = useMemo(() => new Set(phases.flatMap((p) => p.tracks.map((t) => t.song.id))), [phases]);

  const edit = (change: (list: PlaylistPhase[]) => PlaylistPhase[], says: string) => {
    remember(snapshot());
    setPhases(change);
    setEdited(true);
    setMessage(says);
  };

  const replaceTrack = (phaseIndex: number, index: number, song: LibSong) => {
    edit(
      (list) => list.map((p, pi) => (pi !== phaseIndex ? p : { ...p, tracks: p.tracks.map((t, ti) => (ti === index ? { song, slot: t.slot, why: whyItFits(song, t.slot) } : t)) })),
      `Swapped in "${song.t}".`
    );
    closeSwap(phaseIndex, index);
    trackEvent("music_swap");
  };

  const closeSwap = (phaseIndex: number, index: number) => {
    focusNext.current = () => rowButton(phaseIndex, index, "swap");
    setSwap(null);
    setSwapQuery("");
  };

  const removeTrack = (phaseIndex: number, index: number) => {
    const left = phases[phaseIndex].tracks.length - 1;
    focusNext.current = () =>
      (left ? rowButton(phaseIndex, Math.min(index, left - 1), "remove") : playlistRef.current?.querySelector<HTMLElement>('[data-does="remove"]')) ?? shareButton.current;
    setSwap(null);
    edit(
      (list) => list.map((p, pi) => (pi !== phaseIndex ? p : { ...p, tracks: p.tracks.filter((_, ti) => ti !== index) })),
      `Removed "${phases[phaseIndex].tracks[index].song.t}".`
    );
  };

  const addToMain = (song: LibSong) =>
    edit((list) => {
      const main = Math.max(0, list.findIndex((p) => p.id === "main"));
      const slot: Slot = list[main]?.tracks[0]?.slot ?? { phase: "main", steps, energy };
      const track = { song, slot, why: whyItFits(song, slot) };
      if (!list.length) return [{ id: "main", label: "Main set", note: "", steps, tracks: [track] }];
      return list.map((p, pi) => (pi === main ? { ...p, tracks: [...p.tracks, track] } : p));
    }, `Added "${song.t}" to your mix.`);

  const openWeekly = () => {
    if (!library) return;
    const week = weekOf();
    const { mix, saved } = weeklyMix(
      library,
      { steps, energy, minutes: inputs.minutes, genres: inputs.genres, runType: inputs.runType, offBeat: inputs.offBeat, clean },
      parseWeekly(read(WEEKLY) ?? weeklyHere.current),
      week
    );
    weeklyHere.current = JSON.stringify(saved);
    try {
      localStorage.setItem(WEEKLY, weeklyHere.current);
    } catch {
      /* storage blocked: the mix lasts until this page is closed */
    }
    // Opening the mix that's already here is nothing to undo.
    const songs = (list: PlaylistPhase[]) => list.flatMap((p) => p.tracks.map((t) => t.song.id)).join();
    if (songs(mix) !== songs(phases)) remember(snapshot());
    setPhases(mix);
    setEdited(false);
    setSwap(null);
    setWeekIsNew(false);
    setMessage(`Your mix for the week of ${weekName(week)}, made for the run you've set. It changes on Monday.`);
    trackEvent("music_weekly_mix");
  };

  /* Best swaps for one spot: songs on that stride, not already in the list. */
  const swapChoices = (slot: Slot, text: string) => {
    if (!library) return [];
    if (text.trim()) return searchSongs(library, text, slot.steps, 25).filter((s) => !inPlaylist.has(s.id));
    return library
      .map((song) => ({ song, score: inPlaylist.has(song.id) ? null : scoreSong(song, slot, { window: 3, seed: inputs.seed, genres: inputs.genres, offBeat: inputs.offBeat && slot.phase !== "warm", clean }) }))
      .filter((x): x is { song: LibSong; score: number } => x.score !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.song);
  };

  /* ---------- Add from Spotify ---------- */

  useEffect(() => {
    if (panel !== "spotify" || query.trim().length < 2) {
      setFoundTracks([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/music/find?q=${encodeURIComponent(query.trim())}`)
        .then((r) => r.json())
        .then((data: { results?: FoundTrack[] }) => setFoundTracks(data.results ?? []))
        .catch(() => setFoundTracks([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [panel, query]);

  const addFromSpotify = async (result: FoundTrack) => {
    const supabase = await lazySupabase().catch(() => null);
    const session = supabase ? (await supabase.auth.getSession()).data.session : null;
    // Already in the library: drop it in now, and still record it as theirs.
    if (result.songId && byId.has(result.songId)) {
      addToMain(byId.get(result.songId)!);
      if (session) {
        fetch("/api/music/add", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify(result.source === "spotify" ? { spotifyId: result.id } : { deezerId: result.id })
        })
          .then(() => setMySongs((prev) => [result.songId!, ...prev.filter((id) => id !== result.songId)]))
          .catch(() => undefined);
      }
      return;
    }
    if (!session) {
      setMessage("Sign in to add songs.");
      return;
    }
    setSpotifyBusy(result.id);
    setMessage(`Finding the BPM of "${result.title}"...`);
    try {
      const response = await fetch("/api/music/add", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(result.source === "spotify" ? { spotifyId: result.id } : { deezerId: result.id })
      });
      const data = (await response.json()) as { song?: LibSong; error?: string; source?: string };
      if (!response.ok || !data.song) {
        setMessage(data.error ?? "That song couldn't be added.");
        return;
      }
      const song = data.song;
      setLibrary((prev) => (prev && !prev.some((s) => s.id === song.id) ? [song, ...prev] : prev));
      rememberAdded(song);
      setMySongs((prev) => [song.id, ...prev.filter((id) => id !== song.id)]);
      addToMain(song);
      const fit = fitOf(song, steps);
      setMessage(
        `Added "${song.t}" at ${song.q ? "about " : ""}${song.b} BPM${fit ? (fit.off <= 3 ? ", right on your stride." : `, ${fit.off} steps off your stride.`) : ", which doesn't line up with a running stride, but it's yours."}`
      );
      trackEvent("music_add_song", { source: data.source ?? "" });
    } catch {
      setMessage("That song couldn't be added. Try again.");
    } finally {
      setSpotifyBusy("");
    }
  };

  /* ---------- Export ---------- */

  const allTracks = phases.flatMap((p) => p.tracks);
  /** Hand something to the phone's share sheet. False when it can't, so the caller copies instead. */
  const send = async (data: ShareData) => {
    if (!canSend) return false;
    try {
      await navigator.share(data);
      return true;
    } catch (error) {
      return (error as Error).name === "AbortError"; // they closed the sheet
    }
  };
  const shareMix = async () => {
    let link: string;
    try {
      link = window.location.origin + "/tools/music" + encodeMix(phases);
    } catch {
      setMessage("One of the songs is still being added to the catalog. Copy the song list below.");
      return;
    }
    if (link.length > 16000) {
      setMessage("This mix is too long for a link. Copy the song list below.");
      return;
    }
    trackEvent("music_mix_share");
    if (await send({ title: "Running mix", url: link })) return;
    try {
      await navigator.clipboard.writeText(link);
      setMixUrl("");
      setMessage("Mix link copied. Anyone with the link can see the songs in order.");
    } catch {
      setMixUrl(link);
    }
  };
  const currentHash = useMemo(() => {
    try {
      const hash = encodeMix(phases);
      return hash.length <= 16000 && hash !== "#mix=.." ? hash : "";
    } catch { return ""; }
  }, [phases]);
  /* An opened mix lives in its link, edits included, so a reload keeps them. */
  useEffect(() => {
    if (ready && shared && currentHash) window.history.replaceState(window.history.state, "", window.location.pathname + currentHash);
  }, [ready, shared, currentHash]);

  const directTracks = allTracks.filter(t => t.song.s);
  const runName = RUN_TYPES.find((r) => r.id === inputs.runType)!.label;
  const playlistName = shared ? "Running mix · Runner Toolkit" : `${runName} · ${steps} steps · Runner Toolkit`;

  const saveToSpotify = async () => {
    if (exporting) return;
    const tracks = allTracks.map(({ song }) => ({ id: song.s, title: song.t, artist: song.a }));
    if (!spotifyClientId || !spotifyRedirectUri() || !tracks.length) {
      setExportMessage("Spotify saving isn’t available here. Copy the list or save this mix in your browser.");
      return;
    }
    setExporting(true);
    setExportMessage("");
    trackEvent("music_spotify_start", { tracks: tracks.length });
    try {
      await startSpotifySave(spotifyClientId, {
        name: playlistName,
        description: "Built at runnertoolkit.com/tools/music",
        mix: currentHash,
        tracks
      });
    } catch {
      setExporting(false);
      setExportMessage("Couldn’t start Spotify sign-in. Allow browser storage or copy the song list.");
    }
  };

  useEffect(() => {
    const reset = () => setExporting(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const songList = () => allTracks.map((t, i) => `${i + 1}. ${t.song.t} - ${t.song.a} (${t.song.q ? "about " : ""}${t.song.b} BPM)`).join("\n");
  const sendList = async () => {
    trackEvent("music_copy", { kind: "send" });
    if (!(await send({ title: playlistName, text: songList() }))) await copy("list");
  };
  const copy = async (kind: "list" | "links") => {
    const text = kind === "links" ? directTracks.map(t => spotifyLink(t.song)).join("\n") : songList();
    try {
      await navigator.clipboard.writeText(text);
      setExportText("");
      setExportMessage(kind === "links"
        ? `Copied ${directTracks.length} of ${allTracks.length} Spotify links. Paste into a playlist in the Spotify desktop app.`
        : "Copied the full song list.");
      trackEvent("music_copy", { kind });
    } catch {
      setExportText(text);
      setExportMessage("Select the text below to copy it manually.");
    }
  };

  /* ---------- Render ---------- */

  const genreCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of library ?? []) for (const g of s.g) counts.set(g, (counts.get(g) ?? 0) + 1);
    return counts;
  }, [library]);

  // Genres with enough songs to fill a playlist, biggest first.
  const genreChoices = GENRES.filter((g) => (genreCounts.get(g.slug) ?? 0) >= 25 || inputs.genres.includes(g.slug)).sort((a, b) => (genreCounts.get(b.slug) ?? 0) - (genreCounts.get(a.slug) ?? 0));

  const libraryResults = panel === "library" && library ? searchSongs(library, query, steps, 20) : [];
  const mySongList = mySongs.map((id) => byId.get(id)).filter((s): s is LibSong => Boolean(s));

  /* What the mix couldn't do, said plainly. */
  const genreWords = inputs.genres.map((g) => genreName(g)).join(" or ");
  const others = shared ? 0 : allTracks.filter((t) => t.why === OTHER_GENRE).length;
  const shortBy = shared || edited || !ready ? 0 : inputs.minutes - minutesOf(phases);
  const notes = [
    others && inputs.genres.length
      ? others === allTracks.length
        ? `We have no songs tagged ${genreWords}${clean ? " and marked clean" : ""} near ${steps} steps a minute, so these are others that fit.`
        : `We ran out of songs tagged ${genreWords}${clean ? " and marked clean" : ""} near ${steps} steps a minute, so ${plural(others, "other")} ${others === 1 ? "fills" : "fill"} the run.`
      : "",
    shortBy > 3 ? `That's ${shortBy} minutes short: these settings leave too few songs.` : ""
  ].filter(Boolean);

  const trackRow = (phaseIndex: number, index: number, t: PlaylistPhase["tracks"][number]) => {
    const song = t.song;
    const cover = coverUrl(song.i, 120);
    const isSwap = swap?.phase === phaseIndex && swap.index === index;
    const fit = fitOf(song, t.slot.steps);
    return (
      <li key={song.id + index} data-row={`${phaseIndex}-${index}`} className={styles.track}>
        <button
          type="button"
          className={styles.cover}
          onClick={() => togglePlay(song)}
          data-playing={playing === song.id}
          aria-label={playing === song.id ? `Pause ${song.t}` : `Play a preview of ${song.t}`}
        >
          {cover ? <img src={cover} alt="" loading="lazy" width={56} height={56} /> : null}
          <span className={styles.coverPlay}>{playing === song.id ? <PauseIcon /> : <PlayIcon />}</span>
        </button>
        <div className={styles.trackText}>
          <span className={styles.trackTitle}>{song.t}</span>
          <span className={styles.trackArtist}>
            {song.x === 1 ? <ExplicitMark /> : null}
            {song.a}
          </span>
          <div className={styles.trackMeta}>
            <span className={styles.why}>{t.why}</span>
            <span className="split">
              {song.q ? "About " : null}<b>{song.b}</b> BPM
            </span>
            {fit?.half ? (
              <span className="split">
                <b>{fit.steps}</b> steps
              </span>
            ) : null}
          </div>
        </div>
        <div className={styles.trackActions}>
          <button type="button" data-does="swap" className={styles.icon} disabled={!ready} aria-expanded={isSwap} onClick={() => { setSwap(isSwap ? null : { phase: phaseIndex, index }); setSwapQuery(""); }} aria-label={`Swap ${song.t}`} title="Swap">
            <SwapIcon />
          </button>
          <a className={`${styles.icon} ${styles.iconText}`} href={spotifyLink(song)} target="_blank" rel="noreferrer" aria-label={`Open ${song.t} in Spotify`} title="Open in Spotify">
            Spotify
          </a>
          <button type="button" data-does="remove" className={styles.icon} disabled={!ready} onClick={() => removeTrack(phaseIndex, index)} aria-label={`Remove ${song.t}`} title="Remove">
            <CloseIcon />
          </button>
        </div>
        {isSwap ? (
          <div className={styles.swapPanel} onKeyDown={(e) => { if (e.key === "Escape") closeSwap(phaseIndex, index); }}>
            <label className="search-bar">
              <SearchIcon />
              <input
                autoFocus
                value={swapQuery}
                onChange={(e) => setSwapQuery(e.target.value)}
                placeholder="Search our library by song or artist"
                aria-label="Search for a song to swap in"
              />
            </label>
            <p className={styles.hint}>{swapQuery ? "Closest to your stride first." : `Best fits at ${t.slot.steps} steps a minute:`}</p>
            <ul className={styles.picks}>
              {swapChoices(t.slot, swapQuery).map((choice) => (
                <PickRow key={choice.id} song={choice} target={t.slot.steps} onPick={() => replaceTrack(phaseIndex, index, choice)} action="Use" />
              ))}
            </ul>
          </div>
        ) : null}
      </li>
    );
  };

  const phaseBlock = (phase: PlaylistPhase, phaseIndex: number, rows?: number) => (
    <section key={phase.id} className={styles.phase} aria-label={phase.label}>
      <div className={styles.phaseHead}>
        <h3>{phase.label}</h3>
        <span className="split">
          <b>{phase.steps}</b> steps/min
        </span>
        <p>{phase.note}</p>
      </div>
      <ol className={styles.tracks}>{phase.tracks.slice(0, rows ?? phase.tracks.length).map((t, i) => trackRow(phaseIndex, i, t))}</ol>
    </section>
  );

  const adder = (
    <div className={styles.adder}>
      <div className={styles.actions}>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setPanel(panel === "library" ? null : "library"); setQuery(""); }} aria-expanded={panel === "library"}>
          Find a song
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setPanel(panel === "spotify" ? null : "spotify"); setQuery(""); }} aria-expanded={panel === "spotify"}>
          Add any song
        </button>
      </div>
      {panel ? (
            <div className={styles.addPanel}>
              <h3>{panel === "library" ? "Search our library" : "Add any song"}</h3>
              {panel === "spotify" && !user && supabaseAvailable ? (
                <SignupCard unlocks="add your own songs" tool="music" />
              ) : (
                <>
                  <label className="search-bar">
                    <SearchIcon />
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={panel === "library" ? `Search ${library ? library.length.toLocaleString() : ""} songs by title or artist` : "Search any song, artist or album"}
                      aria-label={panel === "library" ? "Search our song library" : "Search any song"}
                    />
                  </label>
                  {panel === "spotify" ? (
                    <p className={styles.hint}>We read its BPM (GetSongBPM, or the beat of its preview), add it to the library and drop it in your playlist.</p>
                  ) : null}
                  {panel === "library" && !query && mySongList.length ? (
                    <>
                      <p className={styles.hint}>Songs you added:</p>
                      <ul className={styles.picks}>
                        {mySongList.slice(0, 8).map((s) => (
                          <PickRow key={s.id} song={s} target={steps} onPick={() => addToMain(s)} action="Add" disabled={inPlaylist.has(s.id)} />
                        ))}
                      </ul>
                    </>
                  ) : null}
                  <ul className={styles.picks}>
                    {panel === "library"
                      ? libraryResults.map((s) => <PickRow key={s.id} song={s} target={steps} onPick={() => addToMain(s)} action="Add" disabled={inPlaylist.has(s.id)} />)
                      : spotifyResults.map((r) => (
                          <li key={r.source + r.id} className={styles.pick}>
                            {r.image ? <img src={r.image} alt="" loading="lazy" /> : <span className={styles.noCover} />}
                            <span className={styles.pickText}>
                              <b>{r.title}</b>
                              <span>{r.artist}</span>
                            </span>
                            <button type="button" className="btn btn-sm btn-flare" disabled={Boolean(spotifyBusy)} onClick={() => addFromSpotify(r)}>
                              {spotifyBusy === r.id ? "Reading..." : "Add"}
                            </button>
                          </li>
                        ))}
                  </ul>
                  {panel === "library" && query && !libraryResults.length ? (
                    <p className={styles.hint}>
                      Not in our library yet.{" "}
                      <button type="button" className="text-button" onClick={() => setPanel("spotify")}>
                        Add it from the full catalog
                      </button>
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
    </div>
  );

  return (
    <div className="container">
      <header className={styles.hero}>
        <h1>Music Finder</h1>
        <p className="page-hero-sub">Songs with a beat that matches your steps. Tap a cover to hear one.</p>
      </header>

      <div className={styles.layout}>
        <div className={styles.runBar}>
          <span>
            <b>{shared ? "Opened mix" : runName}</b>
            {shared ? "" : ` · ${steps} steps · ${inputs.minutes} min${genreWords ? ` · ${genreWords}` : ""}${clean ? " · clean" : ""}`}
          </span>
          <button type="button" className="btn btn-sm" aria-expanded={controlsOpen} aria-controls="your-run" onClick={() => setControlsOpen(!controlsOpen)}>
            {controlsOpen ? "Done" : "Change"}
          </button>
        </div>
        <aside id="your-run" className={`panel ${styles.controls} ${controlsOpen ? styles.controlsOpen : ""}`} aria-label="Your run">
          <div className={styles.group}>
            <span className="label">What run?</span>
            <div className="chips">
              {RUN_TYPES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="chip"
                  aria-pressed={inputs.runType === r.id}
                  onClick={() => setInputs((prev) => ({ ...prev, runType: r.id, feel: prev.mode === "feel" ? r.feel : prev.feel, nudge: 0 }))}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.group}>
            <div className={styles.groupHead}>
              <span className="label">Your stride</span>
              <div className={styles.segment} role="group" aria-label="Steps, pace or feel">
                <button type="button" aria-pressed={mode === "steps"} onClick={() => setInputs((p) => ({ ...p, mode: "steps", nudge: 0 }))}>
                  My steps
                </button>
                <button type="button" aria-pressed={mode === "pace"} onClick={() => { setPaceText(inputs.pace); setInputs((p) => ({ ...p, mode: "pace", nudge: 0 })); }}>
                  My pace
                </button>
                <button type="button" aria-pressed={mode === "feel"} onClick={() => setInputs((p) => ({ ...p, mode: "feel", nudge: 0 }))}>
                  By feel
                </button>
              </div>
            </div>
            {inputs.mode === "steps" ? (
              <StridePicker heading="Your steps a minute" />
            ) : mode === "feel" ? (
              <div className={styles.feels}>
                {FEELS.map((f) => (
                  <button key={f.id} type="button" className={styles.feel} aria-pressed={inputs.feel === f.id} onClick={() => setInputs((p) => ({ ...p, feel: f.id, nudge: 0 }))}>
                    <strong>{f.label}</strong>
                    <span>{f.note}</span>
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className={styles.paceRow}>
                  <input
                    className="input"
                    inputMode="numeric"
                    value={paceText}
                    onChange={(e) => setPaceText(e.target.value)}
                    aria-label="Usual pace, minutes:seconds"
                    placeholder="10:00"
                  />
                  <div className={styles.segment} role="group" aria-label="Unit">
                    <button type="button" aria-pressed={inputs.unit === "mi"} onClick={() => set("unit", "mi")}>
                      per mile
                    </button>
                    <button type="button" aria-pressed={inputs.unit === "km"} onClick={() => set("unit", "km")}>
                      per km
                    </button>
                  </div>
                </div>
                <p className={styles.hint}>
                  {paceRange
                    ? `We estimate ${paceRange.low} to ${paceRange.high} steps a minute at this pace, and start in the middle. My steps is better if you know your own number.`
                    : "Type it like 9:30. The mix stays as it is until then."}
                </p>
              </>
            )}
          </div>

          {/* With their own number saved, the card above already says it: this box only nudges. */}
          <div className={`${styles.stride} ${mode === "steps" && !inputs.nudge && steps === base ? styles.strideQuiet : ""}`} aria-live="polite">
            {mode === "steps" && !inputs.nudge && steps === base ? (
              <span className={styles.strideText}>
                <b>Quicker or slower songs today?</b> Nudge them with + and −.
              </span>
            ) : (
              <>
                <span className={styles.strideNumber}>{steps}</span>
                <span className={styles.strideText}>
                  <b>steps a minute</b>
                  {mode === "steps"
                    ? inputs.nudge
                      ? `, your ${own} nudged ${inputs.nudge > 0 ? "up" : "down"}`
                      : `, not your ${own}: we match songs from ${CADENCE_MIN} to ${CADENCE_MAX}, so this is the closest`
                    : inputs.nudge
                      ? ""
                      : mode === "pace"
                        ? ", our estimate for that pace"
                        : `, our starting point for ${{ easy: "an easy", steady: "a steady", hard: "a hard", race: "a race" }[inputs.feel]} effort`}
                  . Songs at <b>{steps}</b> or <b>{Math.round(steps / 2)}</b> BPM fit.
                </span>
              </>
            )}
            <span className={styles.nudge}>
              <button type="button" disabled={steps >= CADENCE_MAX} onClick={() => set("nudge", nudged(inputs, own, 3))} aria-label="Faster songs" title="Faster songs">
                +
              </button>
              <button type="button" disabled={steps <= CADENCE_MIN} onClick={() => set("nudge", nudged(inputs, own, -3))} aria-label="Slower songs" title="Slower songs">
                −
              </button>
            </span>
          </div>

          <div className={styles.group}>
            <span className="label">How long?</span>
            <div className="chips">
              {(LENGTHS.includes(inputs.minutes) ? LENGTHS : [...LENGTHS, inputs.minutes].sort((a, b) => a - b)).map((m) => (
                <button key={m} type="button" className="chip" aria-pressed={inputs.minutes === m} onClick={() => set("minutes", m)}>
                  {m % 30 || m < 60 ? `${m} min` : `${m / 60} hr`}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.group}>
            <div className={styles.groupHead}>
              <span className="label">Genres</span>
              <span className={styles.hint}>{inputs.genres.length ? <button type="button" className="text-button" onClick={() => set("genres", [])}>Any genre</button> : "Optional"}</span>
            </div>
            <div className="chips">
              {genreChoices.filter((g, i) => allGenres || i < 6 || inputs.genres.includes(g.slug)).map((g) => (
                <button
                  key={g.slug}
                  type="button"
                  className="chip"
                  aria-pressed={inputs.genres.includes(g.slug)}
                  onClick={() => set("genres", inputs.genres.includes(g.slug) ? inputs.genres.filter((x) => x !== g.slug) : [...inputs.genres, g.slug])}
                >
                  {g.label}
                </button>
              ))}
              {!allGenres && genreChoices.length > 6 ? (
                <button type="button" className="chip" onClick={() => setAllGenres(true)}>
                  +{genreChoices.length - 6} more
                </button>
              ) : null}
            </div>
          </div>

          <div className={styles.group}>
            <span className="label">Songs</span>
            <div className="chips">
              <button type="button" className="chip" aria-pressed={clean} onClick={() => setClean(!clean)}>
                Clean only
              </button>
              <button type="button" className="chip" aria-pressed={inputs.offBeat} onClick={() => set("offBeat", !inputs.offBeat)}>
                Add big songs off the beat
              </button>
            </div>
            {clean ? <p className={styles.hint}>Only songs Deezer lists as not explicit. Songs with no mark either way are left out.</p> : null}
            {inputs.offBeat ? <p className={styles.hint}>About a third of the main set can be chart songs that don&apos;t match your steps. They&apos;re marked Off-beat lift.</p> : null}
          </div>
        </aside>

        <section id="playlist" aria-label="Your playlist" ref={playlistRef} className={styles.list}>
          <script dangerouslySetInnerHTML={{ __html: holdDefault }} />
          <div className={styles.listHead}>
            <h2>{shared ? "Opened mix" : "Your playlist"}</h2>
            <p role="status">{allTracks.length ? `${plural(allTracks.length, "song")}, ${plural(minutesOf(phases), "minute")}` : library ? "No songs" : "Loading songs..."}</p>
          </div>
          <div className={styles.actions}>
            {shared ? null : (
              <button type="button" className="btn btn-sm btn-flare" onClick={() => { recent.current = [...recent.current, allTracks.map((t) => t.song.id)].slice(-8); set("seed", inputs.seed + 1); }} disabled={!ready}>
                New mix
              </button>
            )}
            <button type="button" ref={shareButton} className={`btn btn-sm ${shared ? "btn-flare" : ""}`} onClick={shareMix} disabled={!allTracks.length}>
              {/* Until we know, the style sheet shows the label this kind of device gets, so the row never reflows. */}
              {canSend === null ? <><span className={styles.onTouch}>Share mix</span><span className={styles.onMouse}>Copy mix link</span></> : canSend ? "Share mix" : "Copy mix link"}
            </button>
            {shared ? null : (
              <button type="button" className="btn btn-sm btn-ghost" onClick={openWeekly} disabled={!ready}>
                {weekIsNew ? "New: this week's mix" : "This week's mix"}
              </button>
            )}
            {past.length ? <button type="button" className="btn btn-sm btn-ghost" onClick={undo}>Undo</button> : null}
          </div>
          {mixUrl && <input className="input" aria-label="Mix link" readOnly onFocus={e => e.target.select()} value={mixUrl} />}
          <MixLibrary current={{
            name: `${shared ? "My mix" : runName} · ${minutesOf(phases)} min`,
            hash: currentHash,
            count: allTracks.length,
            minutes: minutesOf(phases)
          }} opened={shared} open={({ hash, name }) => {
            const decoded = decodeMix(hash, byId);
            if (!decoded) {
              setMessage(library ? "This saved mix is unavailable. It’s still saved in this browser." : "The library is loading. Open this mix again in a moment.");
              return;
            }
            audio.current?.pause();
            setPlaying(null);
            setSwap(null);
            setPanel(null);
            remember(snapshot());
            setShared(true);
            setEdited(false);
            setPhases(decoded.mix);
            setMessage(`Opened “${name}”.` + (decoded.missing ? ` ${plural(decoded.missing, "song")} ${decoded.missing === 1 ? "is" : "are"} no longer in the library.` : ""));
            trackEvent("music_mix_reopened");
          }} />
          {shared && (
            <p className={styles.hint}>
              Changing the run builds a new mix.{" "}
              <a className="text-link" href="/tools/music">Return to my playlist</a>
            </p>
          )}
          <div role="status">{message ? <p className={`form-message ${styles.message} ${styles.mixName}`}>{message}</p> : null}</div>
          {notes.map((note) => <p key={note} className={styles.note}>{note}</p>)}
          {panelFirst ? adder : null}
          {loadError ? (
            <p className="empty">
              The song library didn&apos;t load. <button type="button" className="text-button" onClick={loadLibrary}>Try again</button>
            </p>
          ) : null}

          {!allTracks.length && !library && !loadError ? (
            <div className={styles.tracks} aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className={styles.skeleton} />
              ))}
            </div>
          ) : null}

          {allTracks.length ? (
            <>
              {phases.map((phase, i) => (phase.tracks.length ? phaseBlock(phase, i) : null))}
              {panelFirst ? null : adder}
                <div className={`panel-dark ${styles.takeaway}`}>
                  <h3>Take it with you</h3>
                  <p className={styles.exportHint}>
                    On a phone, tap Spotify beside a song to open it there{canSend ? ", or send yourself the list" : ""}. For a whole playlist, copy the links and paste them
                    into a new playlist in the Spotify app on a computer. {directTracks.length} of {allTracks.length} {allTracks.length === 1 ? "song has" : "songs have"} a direct link.
                  </p>
                  <div className={styles.actions} style={{ marginBottom: 0 }}>
                    {canSend ? (
                      <button type="button" className="btn btn-volt" onClick={sendList}>
                        Send song list
                      </button>
                    ) : null}
                    <button type="button" className={canSend ? "btn btn-ghost" : "btn btn-volt"} onClick={() => copy("links")} disabled={!directTracks.length}>
                      Copy Spotify links
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => copy("list")}>
                      Copy song list
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={saveToSpotify} disabled={exporting || !spotifyClientId}>
                      {exporting ? "Opening Spotify…" : "Save to Spotify (in testing)"}
                    </button>
                  </div>
                  <p className={styles.exportHint} style={{ margin: "12px 0 0" }}>Saving straight to Spotify only works for a few test accounts so far.</p>
                  <div role="status">{exportMessage ? <p className={styles.exportHint} style={{ marginTop: 12 }}>{exportMessage}</p> : null}</div>
                  {exportText && <textarea aria-label="Copy manually" className={styles.exportList} readOnly value={exportText} onFocus={e => e.target.select()} />}
                </div>
            </>
          ) : null}

          <p className={styles.credit}>
            Most BPMs are read from the beat of the song&apos;s preview. The rest come from <a href="https://getsongbpm.com" target="_blank" rel="noreferrer">GetSongBPM</a> and Deezer. We aren&apos;t sure of the ones marked &quot;About&quot;. Covers, previews and explicit marks are Deezer&apos;s.{" "}
            <Link href="/music">Browse every song by pace, run and genre</Link>.
          </p>
          <details className="fineprint">
            <summary>How this works</summary>
            <p>
              Songs fit when their beat lands on your steps a minute, or on every other step for half-time songs. Your own number (your
              watch&apos;s cadence, or tap it out) works best. A pace only gives a starting point: runners at the same pace can be 15 or more
              steps apart, with taller runners usually lower. Use + and − if the songs feel rushed or sluggish.
            </p>
            <p>
              Well-known, upbeat songs come first, and the list is cut to the length of your run. The warm-up is a touch slower and calmer, the
              finish saves the loudest songs. No more than two songs by one artist. Slow ballads never count as half-time running songs, and
              off-beat songs only come in if you ask for them.
            </p>
          </details>
        </section>
      </div>
    </div>
  );
}

function PickRow({ song, target, onPick, action, disabled }: { song: LibSong; target: number; onPick: () => void; action: string; disabled?: boolean }) {
  const fit = fitOf(song, target);
  const cover = coverUrl(song.i, 120);
  return (
    <li className={styles.pick}>
      {cover ? <img src={cover} alt="" loading="lazy" width={40} height={40} /> : <span className={styles.noCover} />}
      <span className={styles.pickText}>
        <b>{song.t}</b>
        <span>
          {song.x === 1 ? <ExplicitMark /> : null}
          {song.a} · {song.q ? "about " : ""}{song.b} BPM · {fit ? (fit.off <= 3 ? "fits" : `${fit.off} steps off`) : "off the beat"}
        </span>
      </span>
      <button type="button" className="btn btn-sm" onClick={onPick} disabled={disabled}>
        {disabled ? "In list" : action}
      </button>
    </li>
  );
}

const ExplicitMark = () => (
  <span className={styles.explicit} title="Explicit">
    <span aria-hidden="true">E</span>
    <span className="sr-only">Explicit. </span>
  </span>
);
