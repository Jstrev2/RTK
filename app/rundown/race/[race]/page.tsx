import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/json-ld";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { getGuides, toRow } from "@/lib/guides";
import { findRaceHub, RACE_HUBS } from "@/lib/guide-hubs";
import { PHOTOS } from "@/lib/photos";
import GuideRows from "../../guide-rows";
import RaceBibs from "../../race-bibs";

export const revalidate = 86400; // the guide sync refreshes it on publish

export function generateStaticParams() {
  return RACE_HUBS.map((race) => ({ race: race.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ race: string }> }): Promise<Metadata> {
  const race = findRaceHub((await params).race);
  if (!race) return { title: "Not Found" };
  return pageMetadata({
    title: `${race.title}: Training, Pace, Fuel and Race Day`,
    description: `${race.blurb} The guides, pace charts and tools for this distance, in the order you need them.`,
    path: `/rundown/race/${race.slug}`
  });
}

/** One distance from first run to finish line. */
export default async function RaceHubPage({ params }: { params: Promise<{ race: string }> }) {
  const race = findRaceHub((await params).race);
  if (!race) notFound();
  const bySlug = new Map((await getGuides()).map((guide) => [guide.slug, guide]));
  const photo = PHOTOS.home();

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            { "@type": "ListItem", position: 2, name: "Runner Guides", item: `${SITE_URL}/rundown` },
            { "@type": "ListItem", position: 3, name: race.title }
          ]
        }}
      />
      <section className="page-hero on-photo rd-hero">
        <div className="photo-duo">
          <img src={photo.src} alt={photo.alt} fetchPriority="high" />
        </div>
        <div className="container">
          <Link href="/rundown" className="rd-back">All guides</Link>
          <h1>{race.title}</h1>
          <p className="page-hero-sub">{race.blurb}</p>
          <Link className="btn btn-volt" href={`/tools/pace-calculator`}>Build my race plan</Link>
        </div>
        <span className="photo-credit">
          Photo: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>, {photo.license}
        </span>
      </section>

      <div className="container rd-index">
        <ol className="rd-steps">
          {race.steps.map((step) => {
            const guides = step.slugs.map((slug) => bySlug.get(slug)).filter((guide) => guide !== undefined);
            return (
              <li key={step.title}>
                <h2>{step.title}</h2>
                <GuideRows guides={guides.map(toRow)} />
                {step.links.length ? (
                  <div className="rd-links">
                    {step.links.map((link) => (
                      <Link key={link.href} className="btn btn-sm" href={link.href}>{link.label}</Link>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
        <section className="rd-section">
          <h2>Another distance</h2>
          <RaceBibs current={race.slug} />
        </section>
      </div>
    </div>
  );
}
