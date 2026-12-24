"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";
import type { GuideRow } from "@/lib/guides";
import GuideRows from "./guide-rows";

/** Every word has to match; a word in the title counts for more than one in the answer. */
function find(guides: GuideRow[], query: string) {
  const words = query.toLowerCase().split(/[^a-z0-9.:]+/).filter(Boolean);
  if (!words.length) return [];
  return guides
    .map((guide) => {
      const title = guide.title.toLowerCase();
      const rest = `${guide.excerpt ?? ""} ${guide.topic}`.toLowerCase();
      let score = 0;
      for (const word of words) {
        const stem = word.length > 4 ? word.replace(/(ing|es|s)$/, "") : word;
        if (title.includes(stem)) score += 3;
        else if (rest.includes(stem)) score += 1;
        else return { guide, score: 0 };
      }
      return { guide, score };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((hit) => hit.guide);
}

const TRY = ["how many gels", "wide feet", "zone 2", "clifton vs ghost", "180 bpm"];

/** Search over every guide. Results replace the page below until the box is cleared. */
export default function GuideSearch({ guides, children }: { guides: GuideRow[]; children: ReactNode }) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => find(guides, query), [guides, query]);
  const active = query.trim().length > 1;

  // One event per search, once typing stops. The words themselves aren't sent.
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => trackEvent("guide_search", { results: hits.length }), 1200);
    return () => window.clearTimeout(timer);
  }, [active, hits.length]);

  return (
    <>
      <div className="rd-search">
        <label className="search-bar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input ref={input} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask it the way you'd say it" aria-label="Search the guides" />
        </label>
        <div className="chips" role="group" aria-label="Example searches">
          {TRY.map((example) => (
            <button key={example} type="button" className="chip" onClick={() => { setQuery(example); input.current?.focus(); }}>
              {example}
            </button>
          ))}
        </div>
      </div>
      {active ? (
        <section className="rd-results" aria-live="polite">
          <p className="rd-count">{hits.length ? `${hits.length} ${hits.length === 1 ? "guide" : "guides"}` : "Nothing yet"}</p>
          {hits.length ? (
            <GuideRows guides={hits.slice(0, 30)} topics />
          ) : (
            <p>
              No guide covers that. Try one word, or <button type="button" className="text-button" onClick={() => setQuery("")}>go back to the topics</button>.
            </p>
          )}
        </section>
      ) : (
        children
      )}
    </>
  );
}
