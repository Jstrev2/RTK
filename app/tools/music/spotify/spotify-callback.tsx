"use client";

import { useEffect, useRef, useState } from "react";
import { finishSpotifySave, SpotifySaveError, type SaveResult } from "@/lib/music/spotify-export";
import { trackEvent } from "@/lib/analytics";

export default function SpotifyCallback() {
  const [result, setResult] = useState<SaveResult | SpotifySaveError | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const search = new URLSearchParams(window.location.search);
    window.history.replaceState(window.history.state, "", window.location.pathname);
    finishSpotifySave(search).then(saved => {
      trackEvent("music_spotify_saved", { tracks: saved.added, skipped: saved.missing.length });
      setResult(saved);
    }).catch(error => {
      const failed = error instanceof SpotifySaveError ? error : new SpotifySaveError("network");
      trackEvent("music_spotify_failed", { reason: failed.reason });
      setResult(failed);
    });
  }, []);

  const error = result instanceof SpotifySaveError;
  return (
    <div className="container" style={{ paddingBlock: "64px 96px", maxWidth: 720 }} aria-live="polite">
      <span className="eyebrow">Music Finder</span>
      {!result ? (
        <>
          <h1>Saving to Spotify…</h1>
          <p className="page-hero-sub">Matching songs, then adding them to a private playlist in order.</p>
        </>
      ) : (
        <>
          {error ? (
            <>
              <h1>{result.reason === "cancelled" ? "Save cancelled" : result.url ? "Check your playlist" : "Spotify save paused"}</h1>
              <p className="page-hero-sub">{result.message}</p>
              {result.url && <p>Spotify confirmed {result.added} tracks.</p>}
            </>
          ) : (
            <>
              <h1>Saved to Spotify</h1>
              <p className="page-hero-sub">“{result.name}” is a private playlist with {result.added} {result.added === 1 ? "song" : "songs"}.</p>
              {!!result.missing.length && (
                <details open>
                  <summary>{result.missing.length} unmatched {result.missing.length === 1 ? "song" : "songs"} stayed in the original mix</summary>
                  <ul>{result.missing.map((song, i) => <li key={i}>{song}</li>)}</ul>
                </details>
              )}
            </>
          )}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
            {result.url && <a className="btn btn-flare" href={result.url} target="_blank" rel="noreferrer">Open in Spotify</a>}
            <a className={result.url ? "btn btn-ghost" : "btn btn-flare"}
              href={"/tools/music" + (error && result.mix ? "?export=copy" : "") + result.mix}>
              {result.mix ? "Back to this mix" : "Back to Music Finder"}
            </a>
          </div>
        </>
      )}
    </div>
  );
}
