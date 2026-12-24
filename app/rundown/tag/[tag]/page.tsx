import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { getGuides, toRow } from "@/lib/guides";
import { findHub, GUIDE_HUBS, hubSections } from "@/lib/guide-hubs";
import { photoForGuide } from "@/lib/photos";
import GuideRows from "../../guide-rows";
import RaceBibs from "../../race-bibs";
import RaceReports from "../../race-reports";

export const revalidate = 86400; // the guide sync refreshes it on publish

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }): Promise<Metadata> {
  const hub = findHub((await params).tag);
  if (!hub) return { title: "Not Found" };
  return pageMetadata({
    title: hub.slug === "beginners" ? "Running for Beginners: Where to Start" : `${hub.label} Guides for Runners`,
    description: `${hub.blurb} Short guides sorted into ${hub.sections.length} parts, each opening with the answer.`,
    path: `/rundown/tag/${hub.slug}`
  });
}

/** One topic: its guides in sections, best first, on a page you can scan. */
export default async function GuideHubPage({ params }: { params: Promise<{ tag: string }> }) {
  const hub = findHub((await params).tag);
  if (!hub) notFound();
  const sections = hubSections(hub, await getGuides());
  if (!sections.length) notFound();
  const photo = photoForGuide([hub.slug], hub.slug);

  return (
    <div>
      <section className="page-hero on-photo rd-hero">
        <div className="photo-duo">
          <img src={photo.src} alt={photo.alt} fetchPriority="high" />
        </div>
        <div className="container">
          <Link href="/rundown" className="rd-back">All guides</Link>
          <h1>{hub.heading}</h1>
          <p className="page-hero-sub">{hub.blurb}</p>
          <Link className="btn btn-volt" href={hub.tool.href}>{hub.tool.label}</Link>
        </div>
        <span className="photo-credit">
          Photo: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>, {photo.license}
        </span>
      </section>

      <div className="container rd-index">
        <p className="rd-intro">{hub.intro}</p>
        <nav className="chips rd-jump" aria-label="On this page">
          {sections.map((section) => (
            <a key={section.id} className="chip" href={`#${section.id}`}>{section.title}</a>
          ))}
        </nav>
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="rd-section">
            <h2>{section.title}</h2>
            <GuideRows guides={section.guides.map(toRow)} />
          </section>
        ))}
        <section className="rd-section">
          <h2>Look it up yourself</h2>
          <div className="rd-links">
            {[...hub.data, hub.tool].map((link) => (
              <Link key={link.href} className="btn btn-sm" href={link.href}>{link.label}</Link>
            ))}
          </div>
        </section>
        <section className="rd-section">
          <h2>Other topics</h2>
          <div className="rd-links">
            {GUIDE_HUBS.filter((other) => other.slug !== hub.slug).map((other) => (
              <Link key={other.slug} className="btn btn-sm" href={`/rundown/tag/${other.slug}`}>{other.label}</Link>
            ))}
          </div>
          {hub.slug === "race-day" || hub.slug === "training" ? <RaceBibs /> : null}
        </section>
        {hub.slug === "race-day" ? <RaceReports /> : null}
      </div>
    </div>
  );
}
