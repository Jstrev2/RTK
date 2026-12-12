"use client";

import { useMemo, useState } from "react";
import styles from "./directory.module.css";

type Artist = { name: string; slug: string; count: number };
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default function ArtistDirectory({ artists }: { artists: Artist[] }) {
  const [query, setQuery] = useState("");
  const { groups, total } = useMemo(() => {
    const q = fold(query.trim());
    const groups = new Map<string, Artist[]>();
    let total = 0;
    for (const artist of artists) {
      const name = fold(artist.name);
      if (!name.includes(q)) continue;
      const key = /^[a-z]/.test(name) ? name[0].toUpperCase() : "#";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(artist);
      total++;
    }
    return { groups: [...groups].sort(([a], [b]) => a.localeCompare(b, "en")), total };
  }, [artists, query]);

  return (
    <div className={styles.index}>
      <label id="artist-filter">Find an artist
        <input type="search" className="input" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p role="status">{total} {total === 1 ? "artist" : "artists"}{!total && ". Try a shorter name."}</p>
      {total > 0 && (
        <nav aria-label="Jump to initial">
          {groups.map(([letter]) => <a key={letter} href={"#artists-" + (letter === "#" ? "other" : letter)}>{letter}</a>)}
        </nav>
      )}
      {groups.map(([letter, matches]) => (
        <section key={letter} id={"artists-" + (letter === "#" ? "other" : letter)}>
          <header>
            <h2>{letter}</h2>
            <a href="#artist-filter">Back to search ↑</a>
          </header>
          <ul>
            {matches.map((artist) => (
              <li key={artist.slug}>
                <a href={"/music/artist/" + artist.slug}>
                  {artist.name}<span className="split">{artist.count} songs</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
