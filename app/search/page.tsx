import type { Metadata } from "next";
import Link from "next/link";
import { searchSite, type SearchHit } from "@/lib/search";
import { cutQuery } from "@/lib/search-match";
import { KIND_LABELS } from "@/lib/search-labels";
import SiteSearch from "@/components/site-search";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true }
};

const MORE: Record<SearchHit["kind"], [href: string, label: string]> = {
  tool: ["/tools", "All tools"],
  shoe: ["/shoes", "Browse every shoe"],
  song: ["/tools/music", "Open the Music Finder"],
  fuel: ["/fuel", "Browse all fuel"],
  guide: ["/rundown", "All guides"]
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q = "" } = await searchParams;
  const query = cutQuery(Array.isArray(q) ? q[0] ?? "" : q);
  const { groups, note } = await searchSite(query, 24);

  return (
    <div className="container" style={{ paddingBottom: 72 }}>
      <section className="page-hero">
        <span className="eyebrow">Search</span>
        <h1>{query ? `“${query}”` : "Find anything"}</h1>
        <div style={{ maxWidth: 640 }}>
          <SiteSearch initial={query} key={query} />
        </div>
        {note ? <p className="page-hero-sub" style={{ marginTop: 16 }}>{note}</p> : null}
      </section>

      {groups.map(({ kind, hits }) => (
        <section key={kind} style={{ marginBottom: 40 }}>
          <div className="section-head">
            <h2>{KIND_LABELS[kind]}</h2>
            <Link className="text-link" href={MORE[kind][0]}>{MORE[kind][1]}</Link>
          </div>
          <div className="bib-grid">
            {hits.map((hit) => (
              <Link key={hit.href + hit.title} className="bib" href={hit.href} prefetch={false}>
                <span className="bib-pins" />
                {hit.image ? (
                  <span className={`bib-photo${kind === "song" ? " cover" : ""}`}>
                    <img src={hit.image} alt="" loading="lazy" />
                  </span>
                ) : null}
                <span className="bib-title" style={hit.image ? undefined : { marginTop: 18 }}>{hit.title}</span>
                <span className="bib-meta" style={{ marginBottom: 14 }}>{hit.sub}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
