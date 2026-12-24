"use client";

import Link from "next/link";

/** Shown inside the normal header and footer when a page fails to load. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="editorial-page">
      <section className="tool-hero container">
        <h1>This page didn&apos;t load.</h1>
        <p>Something went wrong on our side. Try again, and if it still fails, come back in a few minutes.</p>
        <div className="button-row">
          <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
          <Link className="btn btn-secondary" href="/tools">All tools</Link>
          <a className="btn btn-secondary" href="mailto:hello@runnertoolkit.com">Tell us</a>
        </div>
      </section>
    </div>
  );
}
