import Link from "next/link";
import SourceNote from "@/components/source-note";
import { checkedText, dueText, type UpcomingShoe } from "@/lib/upcoming-shoes";
import "@/components/shoes.css";

/** The page for a shoe that is announced but not on sale in the US yet. */
export default function UpcomingShoePage({ shoe, previousName }: { shoe: UpcomingShoe; previousName: string }) {
  return (
    <div className="shoe-detail">
      <section className="container shoe-section">
        <nav className="shoe-detail-crumbs" aria-label="Breadcrumb">
          <Link href="/shoes" prefetch={false}>All shoes</Link>
          <Link href={`/shoes?brand=${encodeURIComponent(shoe.brand)}`} prefetch={false}>{shoe.brand}</Link>
        </nav>
        <h1>{shoe.name}</h1>
        <div className="short-answer">
          <h2 className="eyebrow">Not on sale yet</h2>
          <p>
            The {shoe.name} {dueText(shoe)}.
          </p>
          <p>{shoe.summary}</p>
          <p>
            <Link className="btn btn-primary" href={`/shoes/${shoe.previous}`}>
              See the {previousName}
            </Link>
          </p>
          <small>Last checked {checkedText(shoe)}.</small>
        </div>
      </section>

      <section className="container shoe-section">
        <h2>What we know so far</h2>
        <div className="spec-strip">
          {shoe.specs.map((spec) => (
            <span key={spec.label} className="split">
              <small>{spec.label}</small>
              <span>
                <b>{spec.value}</b> {spec.unit}
              </span>
            </span>
          ))}
        </div>
        <p className="brand-sub">{shoe.specNote}</p>
      </section>

      <section className="container shoe-section">
        <div className="panel">
          <h2>What&apos;s new since the last one</h2>
          <ul className="change-list">
            {shoe.changes.map((change) => (
              <li key={change.part}>
                <strong>{change.part}</strong>
                <span>{change.text}</span>
              </li>
            ))}
          </ul>
          <p className="brand-sub">
            Sources:{" "}
            {shoe.sources.map((source, i) => (
              <span key={source.url}>
                {i ? ", " : ""}
                <a className="text-link" href={source.url} target="_blank" rel="noopener">{source.label}</a>
              </span>
            ))}
            .
          </p>
        </div>
        <SourceNote about={shoe.name} />
      </section>
    </div>
  );
}
