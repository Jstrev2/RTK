"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AuthActions from "@/components/auth-actions";
import BrandMark from "@/components/brand-mark";
import SiteSearch, { SearchIcon } from "@/components/site-search";

const NAV = [
  { href: "/shoes", label: "Shoes", match: ["/shoes", "/tools/shoe-selector"] },
  { href: "/tools/music", label: "Music", match: ["/tools/music", "/music"] },
  { href: "/tools/fueling", label: "Fuel", match: ["/tools/fueling", "/fuel"] },
  { href: "/tools/pace-calculator", label: "Pace", match: ["/tools/pace-calculator", "/pace-chart"] },
  { href: "/tools/attire-guide", label: "Clothing", match: ["/tools/attire-guide"] },
  { href: "/rundown", label: "Guides", match: ["/rundown"] }
];

/** Below 1,020 px the menu and the search are panels under the bar, one at a time. */
export default function SiteHeader() {
  const [open, setOpen] = useState<"menu" | "search" | null>(null);
  const pathname = usePathname() ?? "/";
  const search = useRef<HTMLDivElement>(null);
  const buttons = { menu: useRef<HTMLButtonElement>(null), search: useRef<HTMLButtonElement>(null) };
  const close = () => setOpen(null);
  const header = useRef<HTMLElement>(null);

  // Safari doesn't focus a tapped button, so leaving the header can't be seen from focus alone.
  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <header
      ref={header}
      className="rt-header"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        close();
        buttons[open].current?.focus();
      }}
      onBlur={(event) => {
        // Tabbing on into the page closes the panel, so it can't cover what has focus.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div className="container rt-header-inner">
        <Link href="/" className="rt-brand" onClick={close}>
          <BrandMark />
          <span>Runner<br />Toolkit</span>
        </Link>

        <button
          type="button"
          ref={buttons.search}
          className="rt-search-toggle"
          aria-label={open === "search" ? "Close search" : "Search"}
          aria-expanded={open === "search"}
          aria-controls="site-search"
          onClick={() => {
            // Focus has to move inside the tap, or phones don't show the keyboard.
            flushSync(() => setOpen(open === "search" ? null : "search"));
            if (open !== "search") search.current?.querySelector("input")?.focus();
          }}
        >
          <SearchIcon />
        </button>
        <button
          type="button"
          ref={buttons.menu}
          className="rt-burger"
          aria-label={open === "menu" ? "Close menu" : "Open menu"}
          aria-expanded={open === "menu"}
          aria-controls="site-menu"
          onClick={() => setOpen(open === "menu" ? null : "menu")}
        >
          <span />
          <span />
          <span />
        </button>

        <nav id="site-menu" className={`rt-nav${open === "menu" ? " is-open" : ""}`} aria-label="Main">
          {NAV.map((item) => {
            const active = item.match.some((m) => pathname === m || pathname.startsWith(m + "/"));
            return (
              // /shoes is a big page: load it when asked, not on every visit to any page.
              <Link key={item.href} href={item.href} prefetch={item.href === "/shoes" ? false : undefined} className={active ? "is-active" : undefined} onClick={close}>
                {item.label}
              </Link>
            );
          })}
          <div className="rt-nav-auth">
            <AuthActions />
          </div>
        </nav>

        <div id="site-search" ref={search} className={`rt-header-search${open === "search" ? " is-open" : ""}`}>
          <SiteSearch onNavigate={close} />
        </div>
        <div className="rt-header-auth">
          <AuthActions />
        </div>
      </div>
    </header>
  );
}
