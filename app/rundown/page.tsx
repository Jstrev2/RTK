import Link from "next/link";
import JsonLd from "@/components/json-ld";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { getGuides, toRow } from "@/lib/guides";
import { GUIDE_HUBS, hubSections } from "@/lib/guide-hubs";
import { PHOTOS } from "@/lib/photos";
import GuideRows from "./guide-rows";
import GuideSearch from "./guide-search";
import RaceBibs from "./race-bibs";
import RaceReports from "./race-reports";

export const revalidate = 86400; // the guide sync refreshes it on publish

export const metadata = pageMetadata({
  title: "Runner Guides: Shoes, Fuel, Music and Race Day",
  description:
    "Short guides for runners, sorted by race and by topic. How many gels to take, which shoes to buy, what pace to hold. Each one opens with the answer.",
  path: "/rundown",
});

export default async function RundownPage() {
  const guides = await getGuides();
  const photo = PHOTOS.guides();
  const bySlug = new Map(guides.map((guide) => [guide.slug, guide]));

  return (
    <div>
      {guides.length > 0 ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            itemListElement: guides.slice(0, 100).map((guide, index) => ({
              "@type": "ListItem",
              position: index + 1,
              url: `${SITE_URL}/rundown/${guide.slug}`,
              name: guide.title,
            })),
          }}
        />
      ) : null}

      <section className="page-hero on-photo rd-hero">
        <div className="photo-duo">
          <img src={photo.src} alt={photo.alt} fetchPriority="high" />
        </div>
        <div className="container">
          <h1>Got a running question?</h1>
          <p className="page-hero-sub">Pick your race or your topic. Every guide opens with the answer, so you can stop reading there.</p>
        </div>
        <span className="photo-credit">
          Photo: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>, {photo.license}
        </span>
      </section>

      <div className="container rd-index">
        <GuideSearch guides={guides.map(toRow)}>
          <section aria-labelledby="by-race">
            <h2 id="by-race">Training for one of these?</h2>
            <RaceBibs />
          </section>

          <section aria-labelledby="by-topic">
            <h2 id="by-topic">Or start with a topic</h2>
            <div className="rd-hubs">
              {GUIDE_HUBS.map((hub) => {
                const total = new Set(hubSections(hub, guides).flatMap((section) => section.guides.map((guide) => guide.slug))).size;
                const start = hub.start.map((slug) => bySlug.get(slug)).filter((guide) => guide !== undefined);
                return (
                  <div key={hub.slug} className="panel rd-hub">
                    <h3><Link href={`/rundown/tag/${hub.slug}`}>{hub.label}</Link></h3>
                    <p>{hub.blurb}</p>
                    <ul>
                      {start.map((guide) => (
                        <li key={guide.slug}><Link href={`/rundown/${guide.slug}`}>{guide.title}</Link></li>
                      ))}
                    </ul>
                    <Link className="btn btn-sm" href={`/rundown/tag/${hub.slug}`} aria-label={`All ${total} guides: ${hub.label}`}>See all {total}</Link>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="newest">
            <h2 id="newest">Newest</h2>
            <GuideRows guides={guides.slice(0, 6).map(toRow)} topics />
          </section>
        </GuideSearch>
        <RaceReports />
      </div>
    </div>
  );
}
