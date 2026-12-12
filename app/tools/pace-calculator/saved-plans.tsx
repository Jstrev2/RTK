import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import styles from "./race-plan.module.css";

type Entry = { href: string; title: string };
const KEY = "rtk-race-plans-v1";

function valid(entry: Entry) {
  return typeof entry?.title === "string" && typeof entry.href === "string" &&
    entry.href.startsWith("/tools/pace-calculator?") && entry.href.endsWith("#plan") && entry.href.length < 400;
}

export default function SavedPlans({ href, title }: Entry) {
  const [plans, setPlans] = useState<Entry[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = () => {
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
        if (Array.isArray(saved)) setPlans(saved.filter(valid));
      } catch {
        setError(true);
      }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);

  function update(next: Entry[]) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setPlans(next);
      setError(false);
      return true;
    } catch {
      setError(true);
      return false;
    }
  }

  const saved = plans.some(p => p.href === href);
  return (
    <div className={styles.saved}>
      <button type="button" className="btn btn-sm btn-ghost" disabled={saved}
        onClick={() => {
          if (update([{ href, title }, ...plans])) trackEvent("race_plan_saved");
        }}>{saved ? "Saved on this device ✓" : "Save on this device"}</button>
      {plans.length > 0 && (
        <details>
          <summary>Saved plans ({plans.length})</summary>
          <ul>
            {plans.map(plan => <li key={plan.href}>
              <a href={plan.href} className="text-link" onClick={() => trackEvent("race_plan_reopened")}>{plan.title}</a>
              <button type="button" aria-label={`Remove ${plan.title}`} onClick={() => update(plans.filter(p => p.href !== plan.href))}>Remove</button>
            </li>)}
          </ul>
        </details>
      )}
      {error && <span role="status">Local storage is unavailable. Copy your plan link to keep it.</span>}
    </div>
  );
}
