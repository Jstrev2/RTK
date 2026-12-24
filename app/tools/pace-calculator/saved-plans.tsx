import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { dropSaved, listSaved, putSaved } from "@/lib/saved-items";
import styles from "./race-plan.module.css";

type Entry = { href: string; title: string };
const KEY = "rtk-race-plans-v1";
/** The account this browser's plans were last merged into. */
const MERGED = "rtk-race-plans-account";

function valid(entry: Entry) {
  return typeof entry?.title === "string" && typeof entry.href === "string" &&
    entry.href.startsWith("/tools/pace-calculator?") && entry.href.endsWith("#plan") && entry.href.length < 400;
}

function readLocal(): Entry[] {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  return Array.isArray(saved) ? saved.filter(valid) : [];
}

function writeLocal(list: Entry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export default function SavedPlans({ href, title }: Entry) {
  const { user } = useAuth();
  const [plans, setPlans] = useState<Entry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () => {
      try {
        setPlans(readLocal());
      } catch {
        setError("This browser can’t keep plans. Copy your plan link to keep it.");
      }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);

  /* Signed in: the account holds the plans. The first time this browser
     signs in to an account, plans saved here before are added to it; after
     that the account list wins, so a plan removed elsewhere stays gone. */
  useEffect(() => {
    if (!user) return;
    let live = true;
    (async () => {
      const rows = await listSaved(user.id, "race-plan");
      if (!live) return;
      if (!rows) {
        setError("Couldn’t reach your account just now. Plans saved on this browser are still here.");
        return;
      }
      const remote = rows.map(r => ({ href: r.item_id, title: r.label ?? "Race plan" })).filter(valid);
      let local: Entry[] = [];
      let merged = false;
      try {
        local = readLocal();
        merged = localStorage.getItem(MERGED) === user.id;
      } catch { /* browser storage off: the account list is enough */ }
      const known = new Set(remote.map(p => p.href));
      const upload = merged ? [] : local.filter(p => !known.has(p.href));
      const sent = await Promise.all(upload.map(p => putSaved(user.id, "race-plan", p.href, p.title)));
      if (!live) return;
      const list = [...upload, ...remote];
      if (writeLocal(list) && sent.every(Boolean)) {
        try { localStorage.setItem(MERGED, user.id); } catch { /* try again next visit */ }
      }
      setPlans(list);
    })();
    return () => { live = false; };
  }, [user]);

  async function update(next: Entry[], changed: Entry, remove: boolean) {
    // Gone from the account first: a removal it never heard about would undo itself.
    if (user && remove && !(await dropSaved(user.id, "race-plan", changed.href).catch(() => false))) {
      setError("We couldn’t reach your account, so nothing was removed. Try again in a moment.");
      return false;
    }
    const local = writeLocal(next);
    const account = user ? remove || (await putSaved(user.id, "race-plan", changed.href, changed.title)) : null;
    if (!local && !account) {
      setError(user ? "Your account didn’t update. Try again in a moment." : "This browser can’t keep plans. Copy your plan link to keep it.");
      return false;
    }
    setPlans(next);
    setError(account === false ? "Saved on this browser, but your account didn’t update. Try again in a moment." : "");
    return true;
  }

  const saved = plans.some(p => p.href === href);
  const where = user ? "to your account" : "on this device";
  return (
    <div className={styles.saved}>
      <button type="button" className="btn btn-sm btn-ghost" disabled={saved}
        onClick={async () => {
          // Adding a date to a saved plan replaces the copy without one. Two dated races can share a goal.
          const undated = plans.find(p => p.href !== href && p.href === href.replace(/&date=[\d-]+/, ""));
          if (!(await update([{ href, title }, ...plans.filter(p => p !== undated)], { href, title }, false))) return;
          trackEvent("race_plan_saved");
          if (user && undated) void dropSaved(user.id, "race-plan", undated.href);
        }}>{saved ? `Saved ${where} ✓` : `Save ${where}`}</button>
      {!user && <Link href={`/login?redirect=${encodeURIComponent(href)}`} className="text-link">Sign in to keep plans on any device</Link>}
      {plans.length > 0 && (
        <details>
          <summary>Saved plans ({plans.length})</summary>
          <ul>
            {plans.map(plan => <li key={plan.href}>
              <a href={plan.href} className="text-link" onClick={() => trackEvent("race_plan_reopened")}>{plan.title}</a>
              <button type="button" aria-label={`Remove ${plan.title}`} onClick={() => void update(plans.filter(p => p.href !== plan.href), plan, true)}>Remove</button>
            </li>)}
          </ul>
        </details>
      )}
      {error && <span role="status">{error}</span>}
    </div>
  );
}
