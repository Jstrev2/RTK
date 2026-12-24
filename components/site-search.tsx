"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { useRouter } from "next/navigation";
import type { SearchResults } from "@/lib/search";
import { KIND_LABELS } from "@/lib/search-labels";

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/**
 * Header search: a text box with a list of suggestions. Arrow keys move through
 * the list while the cursor stays in the box, Enter opens the marked one, and
 * Enter with nothing marked opens /search.
 */
export default function SiteSearch({ onNavigate, initial = "" }: { onNavigate?: () => void; initial?: string }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(initial);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const query = q.trim();

  useEffect(() => {
    // On /search the page already lists results for the starting query: open the
    // list only once the visitor types something new.
    if (query.length < 2 || query === initial.trim()) {
      setResults(null);
      setOpen(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const next: SearchResults | null = res.ok ? await res.json() : null;
        if (controller.signal.aborted) return;
        setResults(next?.groups.length ? next : null);
        // An answer that arrives after the visitor moved on stays closed.
        setOpen(Boolean(next?.groups.length) && Boolean(box.current?.contains(document.activeElement)));
      } catch {
        // Typing again cancels the last request. Offline, Enter still opens /search.
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, initial]);

  const groups = open && results ? results.groups : [];
  const hits = groups.flatMap((group) => group.hits);
  // The last line, "See all results", is one more thing to pick.
  const count = hits.length ? hits.length + 1 : 0;
  const optionId = (n: number) => `${id}-${n}`;
  const all = `/search?q=${encodeURIComponent(query)}`;

  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  const done = () => {
    trackEvent("site_search_complete");
    setOpen(false);
    setActive(-1);
    if (!initial) setQ("");
    onNavigate?.();
  };
  const go = (href: string) => {
    done();
    // Tools read their address when they load, so a link to the tool you are on has to load it again.
    if (new URL(href, window.location.href).pathname === window.location.pathname && href !== all) window.location.assign(href);
    else router.push(href);
  };

  const option = (n: number, href: string, className: string, children: React.ReactNode) => (
    <Link
      key={n}
      id={optionId(n)}
      role="option"
      aria-selected={n === active}
      tabIndex={-1}
      prefetch={false}
      href={href}
      className={className + (n === active ? " is-active" : "")}
      // Keeps the cursor in the box, so the list doesn't close before the click lands.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        go(href);
      }}
    >
      {children}
    </Link>
  );

  let n = -1;
  return (
    <div
      className="site-search"
      ref={box}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <form
        className="search-bar"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (open && active >= 0 && active < count) go(hits[active]?.href ?? all);
          else if (query.length >= 2) go(all);
        }}
      >
        <SearchIcon />
        <input
          type="search"
          role="combobox"
          placeholder="Search tools, shoes, songs, fuel"
          aria-label="Search Runner Toolkit"
          aria-expanded={count > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && active < count ? optionId(active) : undefined}
          autoComplete="off"
          enterKeyHint="search"
          value={q}
          maxLength={80}
          onChange={(event) => { setQ(event.target.value); setActive(-1); }}
          onFocus={() => results && setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              if (!results) return;
              event.preventDefault();
              if (!open) return setOpen(true);
              // -1 is the text box itself, between the last line and the first.
              setActive(event.key === "ArrowDown" ? (active + 1 < count ? active + 1 : -1) : active >= 0 ? active - 1 : count - 1);
            } else if (event.key === "Escape" && open) {
              // The first Escape closes the list and keeps the words.
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              setActive(-1);
            }
          }}
        />
      </form>
      <p className="sr-only" role="status">
        {count ? `${results?.note ? results.note + " " : ""}${hits.length} ${hits.length === 1 ? "suggestion" : "suggestions"}. Use the arrow keys.` : ""}
      </p>
      {/* Not a Tab stop: the arrow keys scroll it. */}
      <div className="site-search-results" hidden={!count} tabIndex={-1}>
        {results?.note ? <p className="site-search-note">{results.note}</p> : null}
        <div id={`${id}-list`} role="listbox" aria-label="Suggestions">
          {groups.map((group) => (
            <div key={group.kind} className="site-search-group" role="group" aria-label={KIND_LABELS[group.kind]}>
              <span className="eyebrow" aria-hidden="true">{KIND_LABELS[group.kind]}</span>
              {group.hits.map((hit) => {
                n += 1;
                return option(n, hit.href, "site-search-hit", (
                  <>
                    <span className="site-search-thumb" aria-hidden="true">
                      {hit.image ? <img src={hit.image} alt="" loading="lazy" /> : <span>{hit.title.slice(0, 1)}</span>}
                    </span>
                    <span className="site-search-text">
                      <strong>{hit.title}</strong>
                      <small>{hit.sub}</small>
                    </span>
                  </>
                ));
              })}
            </div>
          ))}
          {count ? option(hits.length, all, "site-search-all", <>See all results for “{query}” →</>) : null}
        </div>
      </div>
    </div>
  );
}
