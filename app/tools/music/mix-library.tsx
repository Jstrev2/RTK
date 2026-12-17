"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { dropSaved, linkId, listSaved, putSaved } from "@/lib/saved-items";
import styles from "./finder.module.css";

const STORE = "rtk-saved-mixes-v1";
/** The account this browser's mixes were last merged into. */
const MERGED = "rtk-saved-mixes-account";
type Mix = { name: string; hash: string; count: number; minutes: number };

const isMix = (m: unknown): m is Mix => {
  const mix = m as Mix;
  return Boolean(mix) && typeof mix.name === "string" && typeof mix.hash === "string" &&
    /^#mix=[\w-]*\.[\w-]*\.[\w-]*$/.test(mix.hash) && mix.hash.length <= 16000 &&
    Number.isInteger(mix.minutes) && Number.isInteger(mix.count);
};

function readMixes(): Mix[] {
  const list: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
  if (!Array.isArray(list)) throw new Error("Could not read saved mixes");
  return list.filter(isMix);
}

function writeMixes(list: Mix[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

async function toAccount(userId: string, mix: Mix, remove = false) {
  const id = await linkId(mix.hash);
  const { name, hash, count, minutes } = mix;
  return remove ? dropSaved(userId, "mix", id) : putSaved(userId, "mix", id, name, { name, hash, count, minutes });
}

type Props = {
  current: Mix;
  open: (mix: Mix) => void;
};

export default function MixLibrary({ current, open }: Props) {
  const { user } = useAuth();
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

  /* Signed in: the account holds the mixes. The first time this browser
     signs in to an account, mixes saved here before are added to it; after
     that the account list wins, so a mix removed on one device stays gone. */
  useEffect(() => {
    if (!user) return;
    let live = true;
    (async () => {
      const rows = await listSaved(user.id, "mix");
      if (!live) return;
      if (!rows) {
        setMessage("Couldn’t reach your account just now. Mixes saved on this browser are still here.");
        return;
      }
      const remote = rows.map(r => r.metadata).filter(isMix);
      let local: Mix[] = [];
      let merged = false;
      try {
        local = readMixes();
        merged = localStorage.getItem(MERGED) === user.id;
      } catch { /* browser storage off: the account list is enough */ }
      const known = new Set(remote.map(m => m.hash));
      const upload = merged ? [] : local.filter(m => !known.has(m.hash));
      const sent = await Promise.all(upload.map(m => toAccount(user.id, m)));
      if (!live) return;
      const list = [...upload, ...remote];
      if (writeMixes(list) && sent.every(Boolean)) {
        try { localStorage.setItem(MERGED, user.id); } catch { /* try again next visit */ }
      }
      setSaved(list);
    })();
    return () => { live = false; };
  }, [user]);

  useEffect(() => {
    setPanel(p => p === "save" ? null : p);
    setMessage("");
  }, [current.hash]);

  async function commit(mix: Mix, remove = false) {
    const others = saved.filter(m => m.hash !== mix.hash);
    const next = remove ? others : [mix, ...others];
    const local = writeMixes(next);
    const account = user ? await toAccount(user.id, mix, remove) : null;
    if (!local && !account) {
      setMessage(user
        ? "Your account didn’t update. Try again in a moment, or use Copy mix link to keep a copy."
        : "This browser couldn’t update your saved mixes. Use Copy mix link to keep a copy.");
      return;
    }
    setSaved(next);
    setRemoving("");
    setPanel(remove && next.length ? "list" : null);
    if (account === false) setMessage("Saved on this browser, but your account didn’t update. Try again in a moment.");
    else if (user) setMessage(remove ? "Removed from your account." : "Saved to your account. It’s on every device you sign in on.");
    else setMessage(remove ? "Removed from this browser." : "Saved on this browser. Open Saved mixes to bring it back.");
    trackEvent(remove ? "music_mix_removed" : existing ? "music_mix_renamed" : "music_mix_saved");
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
        <span className={styles.hint}>
          {user ? "Saved to your account" : <>On this browser · <Link href="/login?redirect=/tools/music">Sign in</Link> to keep them on any device</>}
        </span>
      </div>
      {panel === "save" && (
        <form className={styles.shelfBar} onSubmit={e => {
          e.preventDefault();
          if (current.hash && name.trim()) void commit({ ...current, name: name.trim() });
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
          <p className={styles.hint}>
            {saved.length ? "Open a mix to hear it again. Edits leave the saved version intact." : user ? "Save your first mix here." : "Save your first mix here. No account needed."}
            {user ? " Your mixes follow you to any device you sign in on." : " Keep a mix link if you switch devices or clear browser data."}
          </p>
          {saved.map(m => (
            <div className={styles.shelfRow} key={m.hash}>
              <div><strong>{m.name}</strong><span className={styles.hint}>{m.count} {m.count === 1 ? "song" : "songs"} · {m.minutes} min</span></div>
              {removing === m.hash ? (
                <>
                  <button type="button" className="text-button" onClick={() => void commit(m, true)}>Confirm removal</button>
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
