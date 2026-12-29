"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import ShoeBib from "@/components/shoe-bib";
import { useUrlState } from "@/components/url-state";
import { useSavedShoes } from "@/lib/saved-shoes";
import type { ShoeCard } from "@/lib/shoe-card";
import { CUSHIONS, EMPTY_FILTERS, filterShoes, filtersFromParams, PRICES, SORTS, SUPPORTS, toQuery, USES, type GridFilters, type Room } from "@/lib/shoe-filters";

const PAGE = 48;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`chip${on ? " is-on" : ""}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

const ROOMS: { id: Room; label: string }[] = [
  { id: "sizes", label: "Wide sizes" },
  { id: "toes", label: "Roomy toe box" }
];
/** The two kinds of room can both be on: a shoe then needs either one. */
const toggleRoom = (current: Room, id: Room): Room => {
  const other: Room = id === "sizes" ? "toes" : "sizes";
  if (current === id) return "";
  if (current === "either") return other;
  return current === other ? "either" : id;
};

export default function ShoeGrid({ shoes, view3d }: {
  shoes: ShoeCard[];
  /** The ids of the shoes whose page has a 3D view right now. */
  view3d: string[];
}) {
  const { value: filters, change, watch } = useUrlState<GridFilters>(EMPTY_FILTERS, filtersFromParams, toQuery);
  const [shown, setShown] = useState(PAGE);
  // Show the actual budget handed over by the finder, including a $130 cap.
  const prices = filters.max && !PRICES.includes(filters.max)
    ? [...PRICES, filters.max].sort((a, b) => a - b)
    : PRICES;
  const brands = useMemo(() => [...new Set(shoes.map((shoe) => shoe.brand))].sort((a, b) => a.localeCompare(b)), [shoes]);
  const { list: savedList } = useSavedShoes();
  // A saved shoe can leave the catalog, so count the ones that are here.
  const saved = useMemo(() => {
    const ids = new Set(savedList.map((shoe) => shoe.id));
    return shoes.filter((shoe) => ids.has(shoe.id));
  }, [shoes, savedList]);
  const available = useMemo(() => new Set(view3d), [view3d]);
  const pool = useMemo(() => {
    const list = filters.saved ? saved : shoes;
    return filters.view3d ? list.filter((shoe) => available.has(shoe.id)) : list;
  }, [filters.saved, filters.view3d, shoes, saved, available]);
  const { shoes: results, notes } = useMemo(() => filterShoes(pool, filters), [pool, filters]);
  const pair = filters.saved && results.length > 1 ? [results[0], results[1]].sort((a, b) => (a.id < b.id ? -1 : 1)) : null;

  // How far the list was opened is kept with the history entry, so Back
  // returns to the same place. A changed filter starts again at the top 48.
  useLayoutEffect(() => {
    const kept = Number(window.history.state?.shoesShown);
    if (kept > PAGE) setShown(kept);
  }, []);
  const showMore = () => {
    setShown(shown + PAGE);
    window.history.replaceState({ shoesShown: shown + PAGE }, "", window.location.href);
  };

  const apply = (next: GridFilters) => {
    setShown(PAGE);
    change(next);
  };
  const set = (patch: Partial<GridFilters>) => apply({ ...filters, ...patch });
  const toggle = (key: "use" | "cushion" | "support", value: string) => set({ [key]: filters[key] === value ? "" : value });
  const narrowed = Boolean(
    filters.use || filters.cushion || filters.support || filters.fast || filters.wide || filters.max || filters.brand || filters.saved || filters.view3d
  );
  const active = Boolean(filters.q || narrowed);
  const searchOnly: GridFilters = { ...EMPTY_FILTERS, q: filters.q, sort: filters.sort };
  const searchFinds = !pool.length ? 0 : !results.length && narrowed && filters.q ? filterShoes(shoes, searchOnly).shoes.length : 0;

  return (
    <div className="shoe-grid">
      {watch}
      <div className="toolbar">
        <label className="search-bar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Search shoes</span>
          <input
            type="search"
            placeholder="Search shoes or brands"
            maxLength={60}
            value={filters.q}
            onChange={(event) => set({ q: event.target.value })}
          />
        </label>
        <div className="shoe-grid-selects">
          <label>
            <span className="sr-only">Brand</span>
            <select className="select" value={brands.find((brand) => brand.toLowerCase() === filters.brand.toLowerCase()) ?? ""} onChange={(event) => set({ brand: event.target.value })}>
              <option value="">All brands</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Sort</span>
            <select className="select" value={filters.sort} onChange={(event) => set({ sort: event.target.value })}>
              {SORTS.map((sort) => (
                <option key={sort.id} value={sort.id}>
                  {sort.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="shoe-filters url-gated">
        <div className="chips" role="group" aria-label="Run type and 3D availability">
          {USES.map((use) => (
            <Chip key={use.id} on={filters.use === use.id} onClick={() => toggle("use", use.id)}>
              {use.label}
            </Chip>
          ))}
          {view3d.length ? (
            <Chip on={Boolean(filters.view3d)} onClick={() => set({ view3d: !filters.view3d })}>
              3D only
            </Chip>
          ) : null}
        </div>
        <div className="chips" role="group" aria-label="Feel, support, room and price">
          {CUSHIONS.map((cushion) => (
            <Chip key={cushion.id} on={filters.cushion === cushion.id} onClick={() => toggle("cushion", cushion.id)}>
              {cushion.label}
            </Chip>
          ))}
          <Chip on={filters.fast} onClick={() => set({ fast: !filters.fast })}>
            Fast
          </Chip>
          <span className="chip-gap" aria-hidden="true" />
          {SUPPORTS.map((support) => (
            <Chip key={support.id} on={filters.support === support.id} onClick={() => toggle("support", support.id)}>
              {support.label}
            </Chip>
          ))}
          <span className="chip-gap" aria-hidden="true" />
          {ROOMS.map((room) => (
            <Chip
              key={room.id}
              on={filters.wide === room.id || filters.wide === "either"}
              onClick={() => set({ wide: toggleRoom(filters.wide, room.id) })}
            >
              {room.label}
            </Chip>
          ))}
          <span className="chip-gap" aria-hidden="true" />
          {prices.map((price) => (
            <Chip key={price} on={filters.max === price} onClick={() => set({ max: filters.max === price ? 0 : price })}>
              ${price} or less
            </Chip>
          ))}
        </div>
      </div>

      <div className="shoe-grid-count url-gated">
        <span role="status">
          <b className="clock">{results.length}</b> {results.length === 1 ? "shoe" : "shoes"}
          {active ? (results.length === 1 ? " matches" : " match") : ""}
        </span>
        {active ? (
          <button type="button" className="text-button" onClick={() => apply({ ...EMPTY_FILTERS, sort: filters.sort })}>
            Clear filters
          </button>
        ) : null}
        {saved.length && !filters.saved ? (
          <button type="button" className="text-button" onClick={() => apply({ ...EMPTY_FILTERS, saved: true })}>
            Your saved shoes ({saved.length})
          </button>
        ) : null}
        {pair ? (
          <Link className="text-link" href={`/shoes/compare/${pair[0].id}-vs-${pair[1].id}`} prefetch={false}>
            Compare {results.length > 2 ? "the first two" : "them"}
          </Link>
        ) : null}
      </div>
      {results.length && notes.length ? <p className="form-message shoe-grid-note url-gated">{notes.join(" ")}</p> : null}
      {filters.wide === "sizes" || filters.wide === "either" ? (
        <p className="form-message shoe-grid-note url-gated">
          These are the wide sizes we have found on store and brand pages. Other shoes may come in wide too.
        </p>
      ) : null}

      {results.length ? (
        <>
          <div className="bib-grid url-gated">
            {results.slice(0, shown).map((shoe, i) => (
              <ShoeBib key={shoe.id} shoe={shoe} number={i + 1} eager={i < 4} view3d={available.has(shoe.id)} />
            ))}
          </div>
          {results.length > shown ? (
            <div className="shoe-grid-more url-gated">
              <button type="button" className="btn" onClick={showMore}>
                Show {Math.min(PAGE, results.length - shown)} more
              </button>
              <span className="brand-sub">
                {shown} of {results.length} shown
              </span>
            </div>
          ) : null}
        </>
      ) : (
        <div className="empty url-gated">
          <p>
            {filters.saved && !saved.length
              ? "No saved shoes yet. Open a shoe you like and tap Save."
              : notes.length
                ? notes.join(" ")
                : "No shoe matches all of that."}
          </p>
          {searchFinds ? (
            <button type="button" className="btn" onClick={() => apply(searchOnly)}>
              Keep the search, drop the filters
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => apply({ ...EMPTY_FILTERS, sort: filters.sort })}>
              Show all {shoes.length} road shoes
            </button>
          )}
          <p>
            <Link className="text-link" href="/tools/shoe-selector" prefetch={false}>
              Or answer three questions in the Shoe Finder
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
