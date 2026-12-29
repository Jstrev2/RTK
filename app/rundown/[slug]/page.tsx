import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import BrooksComparisons from "@/components/brooks-comparisons";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import JsonLd from "@/components/json-ld";
import { SITE_URL } from "@/lib/seo";
import { getGuides, readingMinutes, splitShortAnswer, toRow } from "@/lib/guides";
import { hubSections, placeGuide, RACE_HUBS } from "@/lib/guide-hubs";
import { guidePhoto } from "@/lib/photos";
import GuideRows from "../guide-rows";
import GuideExample, { exampleSlugs } from "../guide-example";

// A day: the guide sync refreshes a guide the moment it changes
// (lib/guide-publish.ts), so a short window only re-rendered unchanged pages.
export const revalidate = 86400;

// Paths render on demand and are then cached for the revalidate window.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

interface Article {
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  cover_image: string | null;
  author: string;
  tags: string[];
  published_at: string;
  updated_at: string | null;
}

// cache() dedupes the query between generateMetadata and the page render.
const getArticle = cache(async (slug: string): Promise<Article | null> => {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("articles")
    .select("slug, title, excerpt, body, cover_image, author, tags, published_at, updated_at")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  // Throw on infrastructure errors so ISR keeps the last good page instead
  // of caching a 404 over a live article.
  if (error) {
    throw new Error(`Failed to load article ${slug}: ${error.message}`);
  }
  return (data as Article | null) ?? null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: "Not Found" };

  const description = article.excerpt ?? `${article.title}, from Runner Guides by Runner Toolkit`;
  const image = guidePhoto(article).src;

  return {
    title: article.title,
    description,
    alternates: { canonical: `/rundown/${slug}` },
    openGraph: {
      title: article.title,
      description,
      type: "article",
      url: `/rundown/${slug}`,
      siteName: "Runner Toolkit",
      publishedTime: article.published_at,
      ...(article.updated_at ? { modifiedTime: article.updated_at } : {}),
      authors: [article.author],
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      images: [image],
    },
  };
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

// Renders [label](href) links and **bold** inside a text block.
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text))) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    if (match[1] && match[2]) {
      const href = match[2];
      // "//host/..." is protocol-relative (external), not an internal path.
      parts.push(
        href.startsWith("/") && !href.startsWith("//") ? (
          <Link key={`${keyPrefix}-${index}`} href={href}>
            {match[1]}
          </Link>
        ) : (
          <a key={`${keyPrefix}-${index}`} href={href} target="_blank" rel="noopener noreferrer">
            {match[1]}
          </a>
        )
      );
    } else if (match[3]) {
      parts.push(<strong key={`${keyPrefix}-${index}`}>{match[3]}</strong>);
    }
    last = match.index + match[0].length;
    index += 1;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return parts;
}

// The guide format (CONTENT_VOICE.md): paragraphs, ## and ### headings,
// "- " lists, links and bold.
function renderBody(body: string) {
  return body.split(/\n\s*\n/).map((block, i) => {
    const trimmed = block.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("### ")) return <h3 key={i}>{renderInline(trimmed.slice(4), `h3-${i}`)}</h3>;
    if (trimmed.startsWith("## ")) return <h2 key={i}>{renderInline(trimmed.slice(3), `h2-${i}`)}</h2>;
    const lines = trimmed.split("\n");
    if (lines.every((line) => line.trim().startsWith("- "))) {
      return (
        <ul key={i}>
          {lines.map((line, j) => (
            <li key={j}>{renderInline(line.trim().slice(2), `li-${i}-${j}`)}</li>
          ))}
        </ul>
      );
    }
    return <p key={i}>{renderInline(trimmed, `p-${i}`)}</p>;
  });
}

const TOOL_CTA = [
  { tags: ["music"], href: "/tools/music", label: "Build my playlist", kicker: "Music Finder", title: "Get a playlist at your cadence", copy: "Songs at your BPM for the run and length you pick, each a tap from Spotify." },
  { tags: ["fueling", "nutrition"], href: "/tools/fueling", label: "Plan my fuel", kicker: "Fuel Finder", title: "Turn this into your fuel plan", copy: "How much to take and when, for your distance and finish time, with a packing list." },
  { tags: ["shoes", "gear", "beginners"], href: "/tools/shoe-selector", label: "Find my shoes", kicker: "Shoe Finder", title: "Find the shoes that fit your running", copy: "Three questions and an optional budget narrow hundreds of current road shoes to up to three, each with a reason." },
  { tags: ["race-day", "training"], href: "/tools/fueling", label: "Plan my race fuel", kicker: "Fuel Finder", title: "Plan race day", copy: "Work out your race fuel before the start line, then rehearse it on your long runs." }
];

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  const pageUrl = `${SITE_URL}/rundown/${article.slug}`;
  const tags = article.tags.map((tag) => tag.toLowerCase());
  const { shortAnswer, rest } = splitShortAnswer(article.body);
  const { hub, section } = placeGuide(article);

  const allGuides = await getGuides().catch(() => []);
  const photo = guidePhoto(article);
  // The guides after this one in its section, then from the top: a reader who
  // keeps going works through the section instead of getting the same three.
  const siblings = hubSections(hub, allGuides).find((part) => part.id === section.id)?.guides ?? [];
  const at = siblings.findIndex((guide) => guide.slug === article.slug);
  const next = [...siblings.slice(at + 1), ...siblings.slice(0, Math.max(at, 0))].slice(0, 4);
  const races = RACE_HUBS.filter((race) => race.steps.some((step) => step.slugs.includes(article.slug)));
  const tool = TOOL_CTA.find((cta) => cta.tags.some((tag) => tags.includes(tag)));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    ...(article.excerpt ? { description: article.excerpt } : {}),
    datePublished: article.published_at,
    dateModified: article.updated_at ?? article.published_at,
    mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
    author: { "@type": "Organization", name: article.author },
    publisher: {
      "@type": "Organization",
      name: "Runner Toolkit",
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.svg` },
    },
    image: `${SITE_URL}${photo.src}`,
  };

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Runner Guides", item: `${SITE_URL}/rundown` },
      { "@type": "ListItem", position: 3, name: hub.label, item: `${SITE_URL}/rundown/tag/${hub.slug}` },
      { "@type": "ListItem", position: 4, name: article.title },
    ],
  };

  return (
    <div>
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbs} />

      <header className="page-hero on-photo rd-article-hero">
        <div className="photo-duo">
          <img src={photo.src} alt={photo.alt} fetchPriority="high" />
        </div>
        <div className="container" style={{ paddingBottom: shortAnswer ? 56 : 0 }}>
          <nav className="rd-crumbs" aria-label="Breadcrumb">
            <Link href="/rundown">Guides</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/rundown/tag/${hub.slug}`}>{hub.label}</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/rundown/tag/${hub.slug}#${section.id}`}>{section.title}</Link>
          </nav>
          <h1>{article.title}</h1>
          <div className="rd-meta">
            <span>{formatDate(article.published_at)}</span>
            {article.updated_at && formatDate(article.updated_at) !== formatDate(article.published_at) ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Updated {formatDate(article.updated_at)}</span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span>{readingMinutes(article.body)} min read</span>
          </div>
        </div>
        <span className="photo-credit">
          Photo: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>, {photo.license}
        </span>
      </header>

      <article className="rd-article">
        {shortAnswer ? (
          <aside className="rd-answer" aria-label="Short answer">
            <span className="eyebrow">Short answer</span>
            <p>{renderInline(shortAnswer, "answer")}</p>
          </aside>
        ) : null}

        <GuideExample slug={slug} />
        <div className="rd-body">{renderBody(rest)}</div>

        {tool && !exampleSlugs.has(slug) ? (
          <div className="panel-dark rd-tool">
            <div>
              <span className="eyebrow">{tool.kicker}</span>
              <h2>{tool.title}</h2>
              <p>{tool.copy}</p>
            </div>
            <Link className="btn btn-volt" href={tool.href}>{tool.label} &rarr;</Link>
          </div>
        ) : null}
      </article>

      {["brooks-ghost-alternatives", "brooks-vs-hoka-vs-asics-running-shoes", "hoka-clifton-11-vs-brooks-ghost-18"].includes(article.slug) && (
        <BrooksComparisons current={article.slug} />
      )}

      {next.length || races.length ? (
        <section className="rd-article rd-next" aria-labelledby="next-guides">
          {next.length ? (
            <>
              <h2 id="next-guides">More on {section.title.charAt(0).toLowerCase() + section.title.slice(1)}</h2>
              <GuideRows guides={next.map(toRow)} />
            </>
          ) : null}
          <div className="rd-links">
            <Link className="btn btn-sm" href={`/rundown/tag/${hub.slug}`}>All guides: {hub.label}</Link>
            {races.map((race) => (
              <Link key={race.slug} className="btn btn-sm" href={`/rundown/race/${race.slug}`}>{race.title}</Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
