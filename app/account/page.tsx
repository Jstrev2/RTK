"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { SignupCard } from "@/components/account-gate";
import DeviceShoes from "@/components/device-shoes";
import { getSupabaseClient } from "@/lib/supabase-client";

type SavedItem = {
  id: string;
  item_type: string;
  item_id: string;
  label: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type Section = {
  type: string;
  title: string;
  empty: string;
  href: (item: SavedItem) => string | null;
  detail?: (item: SavedItem) => string | null;
  tool: string;
  toolLabel: string;
};

/** Only what the tools can actually save. Keep in step with lib/saved-items.ts. */
const SECTIONS: Section[] = [
  {
    type: "race-plan",
    title: "Race plans",
    empty: "No race plans yet. Set a goal in the pace calculator and save the plan.",
    href: (item) => (item.item_id.startsWith("/tools/pace-calculator?") ? item.item_id : null),
    tool: "/tools/pace-calculator",
    toolLabel: "Open the pace calculator"
  },
  {
    type: "mix",
    title: "Running mixes",
    empty: "No mixes yet. Build a playlist in the Music Finder and press Save mix.",
    href: (item) => {
      const hash = item.metadata?.hash;
      return typeof hash === "string" && hash.startsWith("#mix=") ? `/tools/music${hash}` : null;
    },
    detail: (item) => {
      const { count, minutes } = item.metadata ?? {};
      return typeof count === "number" && typeof minutes === "number" ? `${count} songs · ${minutes} min` : null;
    },
    tool: "/tools/music",
    toolLabel: "Open the Music Finder"
  },
  {
    type: "shoe",
    title: "Saved shoes",
    empty: "No shoes yet. Press Save on any shoe page.",
    href: (item) => `/shoes/${item.item_id}`,
    tool: "/shoes",
    toolLabel: "Browse shoes"
  }
];

export default function AccountPage() {
  const { user, loading, supabaseAvailable } = useAuth();
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [counts, setCounts] = useState<{ logs: number; songs: number } | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [moved, setMoved] = useState(0);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setStatus("loading");
    Promise.all([
      supabase
        .from("saved_items")
        .select("id, item_type, item_id, label, metadata, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("fueling_logs").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      supabase.from("user_songs").select("song_id", { count: "exact", head: true })
    ]).then(([items, logs, songs]) => {
      if (items.error) {
        setStatus("error");
        return;
      }
      setSaved((items.data as SavedItem[]) ?? []);
      setCounts({ logs: logs.count ?? 0, songs: songs.count ?? 0 });
      setStatus("idle");
    });
  }, [user, moved]);

  if (!supabaseAvailable) {
    return (
      <section className="section container">
        <div className="card">Accounts are offline for a moment.</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="section container">
        <div className="card">Loading your account...</div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="section container">
        <DeviceShoes />
        <SignupCard tool="shoes" unlocks="keep your plans, mixes and shoes" />
      </section>
    );
  }

  return (
    <div>
      <section className="tool-hero container">
        <span className="eyebrow">Your account</span>
        <h1>Everything you&apos;ve saved, in one place.</h1>
        <p>
          Signed in as {user.email}. Race plans, running mixes and shoes you
          save in the tools land here, on any device you sign in on.
        </p>
      </section>

      <section className="section container">
        {status === "error" ? <div className="notice">We couldn&apos;t load your saved items right now.</div> : null}
        <DeviceShoes onMoved={() => setMoved((n) => n + 1)} />
        <div className="grid grid-2">
          {SECTIONS.map((section) => {
            const items = saved.filter((item) => item.item_type === section.type);
            return (
              <div className="card card-dashboard" key={section.type}>
                <div className="stack">
                  <strong>{section.title}</strong>
                  {items.length ? (
                    <ul className="list">
                      {items.map((item) => {
                        const href = section.href(item);
                        const label = item.label ?? item.item_id;
                        const detail = section.detail?.(item);
                        return (
                          <li key={item.id} className="card card-outline">
                            {href ? <Link href={href}>{label}</Link> : label}
                            {detail ? <span className="brand-sub"> · {detail}</span> : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="brand-sub">{status === "loading" ? "Loading..." : section.empty}</p>
                  )}
                  <Link className="text-link" href={section.tool}>{section.toolLabel} →</Link>
                </div>
              </div>
            );
          })}
          <div className="card card-dashboard">
            <div className="stack">
              <strong>Fuel practice and your songs</strong>
              <p className="brand-sub">
                {counts
                  ? `${counts.logs} ${counts.logs === 1 ? "run" : "runs"} in your fuel practice log · ${counts.songs} ${counts.songs === 1 ? "song" : "songs"} you added to the Music Finder`
                  : status === "error" ? "Couldn't load this right now." : "Loading..."}
              </p>
              <Link className="text-link" href="/tools/fueling">Open the Fuel Finder →</Link>
              <Link className="text-link" href="/tools/music">Open the Music Finder →</Link>
            </div>
          </div>
        </div>
        <p className="brand-sub" style={{ marginTop: 24 }}>
          Want your account deleted? Write to hello@runnertoolkit.com and it&apos;s gone within a week.
        </p>
      </section>
    </div>
  );
}
