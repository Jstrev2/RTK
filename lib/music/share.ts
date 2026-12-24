import { clampSteps, type LibSong, type PlaylistPhase, type Slot } from "./shared";

const phases = [
  ["warm", "Warm up"],
  ["main", "Main set"],
  ["finish", "Finish"]
] as const;

// Encode only catalog UUIDs, grouped in play order. The URL fragment keeps
// the track list out of server requests. No account or stride data travels.
export function encodeMix(mix: PlaylistPhase[]) {
  const groups = phases.map(([key]) => {
    const tracks = mix.find(p => p.id === key)?.tracks ?? [];
    const bytes = tracks.map(({ song }) => {
      const hex = song.id.replaceAll("-", "");
      if (!/^[a-f0-9]{32}$/i.test(hex)) throw new Error("Unknown song ID");
      return hex.match(/../g)!.map(b => String.fromCharCode(parseInt(b, 16))).join("");
    }).join("");
    return btoa(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  });
  return "#mix=" + groups.join(".");
}

export function decodeMix(hash: string, catalog: Map<string, LibSong>) {
  if (!/^#mix=[\w-]*\.[\w-]*\.[\w-]*$/.test(hash) || hash.length > 16000) return null;
  const groups = hash.slice(5).split(".");
  let missing = 0;
  const mix: PlaylistPhase[] = [];
  for (const [index, [id, label]] of phases.entries()) {
    const raw = groups[index].replaceAll("-", "+").replaceAll("_", "/");
    if (!raw) continue;
    let bytes: string;
    try { bytes = atob(raw); } catch { return null; }
    if (bytes.length % 16 !== 0) return null;
    const songs: LibSong[] = [];
    for (let i = 0; i < bytes.length; i += 16) {
      const hex = Array.from(bytes.slice(i, i + 16), b => b.charCodeAt(0).toString(16).padStart(2, "0")).join("");
      const key = hex.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
      const song = catalog.get(key);
      if (song) songs.push(song);
      else missing++;
    }
    if (!songs.length) continue;
    // Estimate a swap target from this mix's tracks, independent of the sender.
    const tempos = songs.map(song => song.b < 105 ? song.b * 2 : song.b).sort((a, b) => a - b);
    const steps = clampSteps(Math.round(tempos[Math.floor(tempos.length / 2)]));
    const tracks = songs.map(song => {
      const slot: Slot = { phase: id, steps, energy: song.e };
      return { song, slot, why: "From the shared mix" };
    });
    mix.push({ id, label, steps, tracks, note: "Estimated stride from the shared tracks." });
  }
  return mix.length ? { mix, missing } : null;
}
