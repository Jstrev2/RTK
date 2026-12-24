"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { dropSaved, linkId, listSaved, putSaved } from "@/lib/saved-items";
import { claimMixes, dropMix, isMix, markSynced, mergeAccount, parseMixes, putMix, visibleMixes, type Mix, type SavedMix } from "@/lib/music/saved-mixes";
import styles from "./finder.module.css";

const STORE = "rtk-saved-mixes-v1";
/** The account this browser last signed in to, before mixes carried their owner. */
const LAST_ACCOUNT = "rtk-saved-mixes-account";
const COPY_HINT = "Copy or share the mix link to keep it.";

async function toAccount(userId: string, { name, hash, count, minutes }: Mix) {
  return putSaved(userId, "mix", await linkId(hash), name, { name, hash, count, minutes });
}

/** The account's mixes, or null when it can't be reached. */
async function fromAccount(userId: string): Promise<Mix[] | null> {
  const rows = await listSaved(userId, "mix");
  return rows && rows.map((r) => r.metadata).filter(isMix);
}

type Props = {
  current: Mix;
  /** The mix on screen came from a link or this list, so only its link brings it back. */
  opened: boolean;
  open: (mix: Mix) => void;
};

export default function MixLibrary({ current, opened, open }: Props) {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [all, setAll] = useState<SavedMix[]>([]);
  const [panel, setPanel] = useState<"save" | "list" | null>(null);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(0);
  const shelf = useRef<HTMLDivElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const listButton = useRef<HTMLButtonElement>(null);
  // The list when browser storage is off or refuses a write.
  const memory = useRef<SavedMix[] | null>(null);

  const saved = visibleMixes(all, userId);
  const existing = saved.find((m) => m.hash === current.hash && m.owner === userId);
  // Saved here while signed out, and not in this account.
  const loose = userId ? saved.filter((m) => m.owner === null) : [];
  const hidden = userId || loading ? 0 : all.length - saved.length;
  /** Theirs, but the account hasn't confirmed them. */
  const waiting = userId ? saved.filter((m) => m.owner === userId && !m.synced).length : 0;
  const back = "/tools/music" + (opened && current.hash.length < 2000 ? current.hash : "");
  /** The control they used is about to go: leave the keyboard on one that stays. */
  const keepFocus = (on: typeof listButton) => {
    if (shelf.current?.contains(document.activeElement)) on.current?.focus();
  };

  /** Always the stored list, never a copy from before a wait: another tab may have changed it. */
  const read = useCallback((): SavedMix[] => {
    if (memory.current) return memory.current;
    try {
      const raw = localStorage.getItem(STORE);
      const list = parseMixes(raw, localStorage.getItem(LAST_ACCOUNT));
      if (list) return list;
      // Unreadable: set it aside instead of writing over it.
      localStorage.setItem(STORE + "-unreadable", raw ?? "");
      localStorage.removeItem(STORE);
    } catch {
      /* storage blocked */
    }
    return [];
  }, []);

  /** Change the stored list in one step. False when this browser couldn't keep it. */
  const update = useCallback((change: (list: SavedMix[]) => SavedMix[]) => {
    const next = change(read());
    setAll(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
      memory.current = null;
      return true;
    } catch {
      memory.current = next;
      return false;
    }
  }, [read]);

  useEffect(() => {
    const refresh = (e?: StorageEvent) => {
      if (e && e.key && e.key !== STORE) return;
      if (e) memory.current = null; // another tab could write, so storage works
      setAll(read());
    };
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [read]);

  /* Signed in: bring this browser and the account together (lib/music/saved-mixes.ts). */
  useEffect(() => {
    if (!userId) return;
    let live = true;
    (async () => {
      const before = read();
      const remote = await fromAccount(userId).catch(() => null);
      if (!live) return;
      if (!remote) {
        setMessage("Couldn’t reach your account just now. Mixes saved on this browser are still here.");
        return;
      }
      let upload: Mix[] = [];
      update((now) => {
        const merged = mergeAccount(before, now, remote, userId);
        upload = merged.upload;
        return merged.list;
      });
      if (!(await send(userId, upload)) && live) setMessage("We couldn’t add every mix to your account. We’ll try again the next time you open this page.");
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  /** Send mixes to the account and mark the ones it confirms. */
  async function send(owner: string, mixes: Mix[]) {
    setSending((n) => n + 1);
    const ok = await Promise.all(mixes.map((m) => toAccount(owner, m).catch(() => false)));
    setSending((n) => n - 1);
    const sent = mixes.filter((_, i) => ok[i]);
    if (sent.length) update((list) => markSynced(list, owner, sent));
    return sent.length === mixes.length;
  }

  useEffect(() => {
    setPanel(p => p === "save" ? null : p);
    setMessage("");
  }, [current.hash]);

  async function save(mix: Mix) {
    const kept = update((list) => putMix(list, mix, userId));
    keepFocus(listButton);
    setPanel(null);
    trackEvent(existing ? "music_mix_renamed" : "music_mix_saved");
    if (!userId) {
      setMessage(kept ? "Saved on this browser. Open Saved mixes to bring it back." : `This browser couldn’t save the mix. ${COPY_HINT}`);
      return;
    }
    if (await send(userId, [mix])) setMessage("Saved to your account. It’s on every device you sign in on.");
    else setMessage(kept
      ? "Saved on this browser. We couldn’t reach your account, so we’ll add it there the next time you open this page."
      : `Nothing was saved: we couldn’t reach your account, and this browser is out of space. ${COPY_HINT}`);
  }

  async function remove(mix: SavedMix) {
    setRemoving("");
    // Gone from the account first: a removal it never heard about would undo itself.
    if (userId && mix.owner === userId && !(await dropSaved(userId, "mix", await linkId(mix.hash)).catch(() => false))) {
      setMessage("We couldn’t reach your account, so nothing was removed. Try again in a moment.");
      return;
    }
    keepFocus(listButton);
    const left = visibleMixes(dropMix(read(), mix.hash, userId), userId).length;
    update((list) => dropMix(list, mix.hash, userId));
    setPanel(left ? "list" : null);
    setMessage(mix.owner ? "Removed from your account." : "Removed from this browser.");
    trackEvent("music_mix_removed");
  }

  async function claim() {
    if (!userId) return;
    const mixes = loose.map((m) => ({ ...m }));
    keepFocus(listButton);
    update((list) => claimMixes(list, userId));
    setMessage(await send(userId, mixes)
      ? `Added ${mixes.length === 1 ? "it" : "them"} to your account.`
      : "We couldn’t reach your account. We’ll add them the next time you open this page.");
  }

  return (
    <div className={styles.shelf} ref={shelf}>
      <div className={styles.shelfBar}>
        <button type="button" ref={saveButton} className="btn btn-sm" disabled={!current.hash} aria-expanded={panel === "save"}
          onClick={() => {
            setName(existing?.name ?? current.name);
            setPanel(panel === "save" ? null : "save");
            setMessage("");
          }}>{existing ? "Rename saved mix" : "Save mix"}</button>
        <button type="button" ref={listButton} className="btn btn-sm btn-ghost" aria-expanded={panel === "list"}
          onClick={() => { setPanel(panel === "list" ? null : "list"); setRemoving(""); setMessage(""); }}>
          Saved mixes ({saved.length})
        </button>
        <span className={styles.hint}>
          {!user
            ? <>On this browser · <Link href={`/login?redirect=${encodeURIComponent(back)}`}>Sign in</Link> to keep them on any device</>
            : sending ? "Saving to your account…"
            : waiting ? `${waiting === 1 ? "1 mix isn’t" : `${waiting} mixes aren’t`} in your account yet`
            : "Saved to your account"}
        </span>
      </div>
      {loose.length ? (
        <p className={styles.hint}>
          {loose.length === 1 ? "1 mix was" : `${loose.length} mixes were`} saved here while signed out.{" "}
          <button type="button" className="text-button" onClick={() => void claim()}>
            Add {loose.length === 1 ? "it" : "them"} to my account
          </button>
        </p>
      ) : null}
      {hidden ? (
        <p className={styles.hint}>
          {hidden === 1 ? "1 more mix here belongs" : `${hidden} more mixes here belong`} to an account. Sign in to see {hidden === 1 ? "it" : "them"}.
        </p>
      ) : null}
      {panel === "save" && (
        <form className={styles.shelfBar} onSubmit={e => {
          e.preventDefault();
          if (current.hash && name.trim()) void save({ ...current, name: name.trim() });
        }}>
          <label>Mix name
            <input className="input" value={name} maxLength={60} required onChange={e => setName(e.target.value)} onFocus={e => e.target.select()} />
          </label>
          <button type="submit" className="btn btn-sm" disabled={!name.trim() || !current.hash}>{existing ? "Rename" : "Save"}</button>
          <button type="button" className="text-button" onClick={() => { keepFocus(saveButton); setPanel(null); }}>Cancel</button>
        </form>
      )}
      {panel === "list" && (
        <div className={styles.shelfList}>
          <p className={styles.hint}>
            {saved.length ? "Open a mix to hear it again. Edits leave the saved version intact." : user ? "Save your first mix here." : "Save your first mix here. No account needed."}
            {user ? " Mixes in your account follow you to any device you sign in on." : " Keep a mix link if you switch devices or clear browser data."}
          </p>
          {saved.map(m => (
            <div className={styles.shelfRow} key={m.hash}>
              <div><strong>{m.name}</strong><span className={styles.hint}>{m.count} {m.count === 1 ? "song" : "songs"} · {m.minutes} min{user && !(m.owner && m.synced) ? " · only on this browser" : ""}</span></div>
              {removing === m.hash ? (
                <>
                  <button type="button" className="text-button" onClick={() => void remove(m)}>Confirm removal</button>
                  <button type="button" className="text-button" onClick={() => setRemoving("")}>Cancel</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-sm" aria-label={`Open ${m.name}`} onClick={() => {
                    keepFocus(listButton);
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
      <p className={`${styles.hint} ${styles.said}`} role="status">{message}</p>
    </div>
  );
}
