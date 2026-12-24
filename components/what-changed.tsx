import Link from "next/link";
import { shoeName, worthSwitching, type ContentShoe } from "@/lib/content/shoes";
import { shoeChanges, sourceSite } from "@/lib/shoe-facts";
import "@/components/shoes.css";

const PART = { upper: "Upper", midsole: "Midsole", outsole: "Outsole", support: "Support", fit: "Fit", geometry: "Shape" };

/**
 * A shoe against the version it replaced: sourced changes, then what the specs
 * say about switching. `compare` links to the full comparison from a shoe page.
 */
export default function WhatChanged({ older, newer, compare }: { older: ContentShoe; newer: ContentShoe; compare?: string }) {
  const items = shoeChanges(newer.id, older.id);
  // The shoe page only gets this block when there is something to add.
  if (compare && !items.length) return null;
  return (
    <section className="container shoe-section" data-block="what_changed">
      <div className="panel">
        <h2>{compare ? `New since the ${shoeName(older)}` : items.length ? "What changed?" : "Worth switching?"}</h2>
        {items.length ? (
          <ul className="change-list">
            {items.map((item) => (
              <li key={item.text}>
                <strong>{PART[item.part]}</strong>
                <span>
                  {item.text}{" "}
                  <a href={item.source} target="_blank" rel="noopener">
                    {sourceSite(item.source)}
                  </a>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <p>{worthSwitching(older, newer, items.some((item) => item.part === "midsole" || item.part === "support"))}</p>
        {compare ? (
          <p>
            <Link className="text-link" href={compare}>
              Compare the two side by side →
            </Link>{" "}
            <Link className="text-link" href={`/shoes/${older.id}`} style={{ marginLeft: 12 }}>
              See the {shoeName(older)} →
            </Link>
          </p>
        ) : null}
      </div>
    </section>
  );
}
