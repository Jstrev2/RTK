"use client";

import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import styles from "./finder.module.css";

const STORE = "rtk-saved-mixes-v1";
type Mix = { name: string; hash: string; count: number; minutes: number };

function readMixes(): Mix[] {
  const list: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
  if (!Array.isArray(list)) throw new Error("Could not read saved mixes");
  return list.filter(m => m && typeof m.name === "string" && typeof m.hash === "string" &&
    /^#mix=[\w-]*\.[\w-]*\.[\w-]*$/.test(m.hash) && m.hash.length <= 16000 &&
    Number.isInteger(m.minutes) && Number.isInteger(m.count));
}

type Props = {
  current: Mix;
  open: (mix: Mix) => void;
};

export default function MixLibrary({ current, open }: Props) {
  const [saved, setSaved] = useState<Mix[]>([]);
  const [panel, setPanel] = useState<"save" | "list" | null>(null);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState("");
  const [message, setMessage] = useState("");
  const existing = saved.find(m => m.hash === current.hash);

  useEffect(() => {
    const refresh = () => {
      try { setSaved(readMixes()); }
      catch { setMessage("Saved mixes are unavailable in this browser. Use Copy mix link to keep a copy."); }
    };
    const sync = (e: StorageEvent) => { if (!e.key || e.key === STORE) refresh(); };
    refresh();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    setPanel(p => p === "save" ? null : p);
    setMessage("");
  }, [current.hash]);

  function commit(mix: Mix, remove = false) {
    try {
      const others = readMixes().filter(m => m.hash !== mix.hash);
      const next = remove ? others : [mix, ...others];
      localStorage.setItem(STORE, JSON.stringify(next));
      setSaved(next);
      setRemoving("");
      setPanel(remove && next.length ? "list" : null);
      setMessage(remove ? "Removed from this browser." : "Saved on this browser. Open Saved mixes to bring it back.");
      trackEvent(remove ? "music_mix_removed" : existing ? "music_mix_renamed" : "music_mix_saved");
    } catch {
      setMessage("This browser couldn’t update your saved mixes. Use Copy mix link to keep a copy.");
    }
  }

  return (
    <div className={styles.shelf}>
      <div className={styles.shelfBar}>
        <button type="button" className="btn btn-sm btn-flare" disabled={!current.hash} aria-expanded={panel === "save"}
          onClick={() => {
            setName(existing?.name ?? current.name);
            setPanel(panel === "save" ? null : "save");
            setMessage("");
          }}>{existing ? "Rename saved mix" : "Save mix"}</button>
        <button type="button" className="btn btn-sm btn-ghost" aria-expanded={panel === "list"}
          onClick={() => { setPanel(panel === "list" ? null : "list"); setRemoving(""); setMessage(""); }}>
          Saved mixes ({saved.length})
        </button>
        <span className={styles.hint}>On this browser</span>
      </div>
      {panel === "save" && (
        <form className={styles.shelfBar} onSubmit={e => {
          e.preventDefault();
          if (current.hash && name.trim()) commit({ ...current, name: name.trim() });
        }}>
          <label>Mix name
            <input className="input" value={name} maxLength={60} required onChange={e => setName(e.target.value)} onFocus={e => e.target.select()} />
          </label>
          <button type="submit" className="btn btn-sm" disabled={!name.trim() || !current.hash}>{existing ? "Rename" : "Save"}</button>
          <button type="button" className="text-button" onClick={() => setPanel(null)}>Cancel</button>
        </form>
      )}
      {panel === "list" && (
        <div className={styles.shelfList}>
          <p className={styles.hint}>{saved.length ? "Open a mix to hear it again. Edits leave the saved version intact." : "Save your first mix here. No account needed."} Keep a mix link if you switch devices or clear browser data.</p>
          {saved.map(m => (
            <div className={styles.shelfRow} key={m.hash}>
              <div><strong>{m.name}</strong><span className={styles.hint}>{m.count} {m.count === 1 ? "song" : "songs"} · {m.minutes} min</span></div>
              {removing === m.hash ? (
                <>
                  <button type="button" className="text-button" onClick={() => commit(m, true)}>Confirm removal</button>
                  <button type="button" className="text-button" onClick={() => setRemoving("")}>Cancel</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-sm" aria-label={`Open ${m.name}`} onClick={() => {
                    setPanel(null);
                    setMessage("");
                    open(m);
                  }}>Open</button>
                  <button type="button" className="text-button" aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m.hash)}>Remove</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {message && <p className={styles.hint} role="status">{message}</p>}
    </div>
  );
}
