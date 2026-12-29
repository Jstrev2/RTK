import type { Metadata } from "next";
import Link from "next/link";
import AccountPitch from "@/components/account-pitch";
import HomePlanner from "@/components/home-planner";
import { DEFAULT_KEY, findProduct, getFuelProducts, toClient } from "@/lib/content/fuel";
import { GUIDE_HUBS } from "@/lib/guide-hubs";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { PHOTOS } from "@/lib/photos";
import { hasXray } from "@/lib/shoe-xray";
import { loadShoeCards, rankPopularity } from "@/lib/shoe-catalog";
import RaceBibs from "./rundown/race-bibs";
import "./rundown/rundown.css";

export const revalidate = 1800;

export const metadata: Metadata = {
  title: { absolute: "Runner Toolkit: Running Shoes, Playlists, Race Fuel and Pace" },
  description:
    "Find running shoes that fit how you run, a playlist that matches your pace and a fuel plan for race day. Free tools: hundreds of current shoes, thousands of songs and the gels runners use.",
  alternates: { canonical: "/" }
};

type Shoe = { view3d: boolean; item_key: string; name: string; brand: string; price: number | null; image_url: string | null; weight_mens: number | null; drop: number | null };
type Fresh = { label: string; href: string };

/** "Nov" for a YYYY-MM-DD date. Release dates are often only right to the month. */
const releaseMonth = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });

/** How long a shoe counts as new in the ticker. */
const NEW_SHOE_DAYS = 120;

async function getHomeData() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { shoes: [] as Shoe[], fresh: [] as Fresh[], gel: null };

  // Same ranking as /shoes, so the order agrees. Nothing here swallows a
  // failed read: the page is regenerated in the background, and a failure
  // keeps the last good copy. Falling back to empty lists published a
  // homepage with no shoes while the database was unreachable
  // (December 10, 2026).
  const now = Date.now();
  const day = (offset: number) => new Date(now - offset * 86_400_000).toISOString().slice(0, 10);
  const [cards, newest, products] = await Promise.all([
    loadShoeCards(),
    // Only shoes actually out, and only recent ones: "New" must stay true
    // even if the catalog stops growing.
    supabase
      .from("shoe_models")
      .select("item_key,name,release_date")
      .eq("is_active", true)
      .lte("release_date", day(0))
      .gte("release_date", day(NEW_SHOE_DAYS))
      .order("release_date", { ascending: false })
      .limit(10),
    getFuelProducts()
  ]);
  if (newest.error) throw new Error(`homepage: new shoes read failed: ${newest.error.message}`);

  const shoes: Shoe[] = [...cards]
    .sort((a, b) => rankPopularity(b) - rankPopularity(a) || (b.released ?? "").localeCompare(a.released ?? ""))
    .slice(0, 24)
    .sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)))
    .slice(0, 8)
    .map((c) => ({ item_key: c.id, view3d: hasXray(c, now), name: c.name, brand: c.brand, price: c.price, image_url: c.image, weight_mens: c.weight, drop: c.drop }));
  const fresh: Fresh[] = ((newest.data as { item_key: string; name: string; release_date: string }[]) ?? []).map((s) => ({
    label: `New in ${releaseMonth(s.release_date)}: ${s.name}`,
    href: `/shoes/${s.item_key}`
  }));
  const gel = findProduct(products, DEFAULT_KEY);

  return { shoes, fresh, gel: gel ? toClient([gel])[0] : null };
}

const TOOLS = [
  { href: "/tools/shoe-selector", photo: PHOTOS.shoes, kicker: "Shoe Finder", title: "Three taps to your next pair.", cta: "Find my shoes" },
  { href: "/tools/music", photo: PHOTOS.music, kicker: "Music Finder", title: "A playlist that runs your pace.", cta: "Build my playlist" },
  { href: "/tools/fueling", photo: PHOTOS.fuel, kicker: "Fuel Finder", title: "Know when to take the next gel.", cta: "Plan my fuel" }
];

export default async function HomePage() {
  const data = await getHomeData();
  const hero = PHOTOS.home();
  return (
    <div>
      <section className="home-hero2">
        <div className="photo-duo">
          <img src={hero.src} alt={hero.alt} fetchPriority="high" />
        </div>
        <div className="container home-hero2-inner">
          <div>
            <span className="home-hero2-bib">Tools that work as hard as you do.</span>
            <h1>
              Just add <span>miles.</span>
            </h1>
            <p className="page-hero-sub">Your shoes, songs, gels and splits, worked out before you lace up. Free, no account.</p>
            <div className="home-hero2-actions" id="tools">
              {TOOLS.map((tool) => (
                <Link key={tool.href} href={tool.href} prefetch={tool.href === "/tools/shoe-selector" ? false : undefined} className="btn btn-volt">
                  {tool.cta}
                </Link>
              ))}
            </div>
          </div>
          {data.gel ? <HomePlanner gel={data.gel} /> : null}
        </div>
        <span className="photo-credit">
          Photo: <a href={hero.source} target="_blank" rel="noopener noreferrer">{hero.author}</a>, {hero.license}
        </span>
      </section>

      {data.fresh.length ? (
        <div className="ticker" aria-label="New shoes">
          <div className="ticker-track">
            {[...data.fresh, ...data.fresh].map((item, i) => (
              <Link key={i} href={item.href}>
                ● {item.label}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <section className="container home-block">
        <div className="section-head">
          <div>
            <h2>Start with whatever&apos;s bugging you</h2>
          </div>
          <Link className="btn" href="/tools">All running tools →</Link>
        </div>
        <div className="tool-tiles">
          {TOOLS.map((tool) => {
            const photo = tool.photo();
            return (
              <Link key={tool.href} href={tool.href} prefetch={tool.href === "/tools/shoe-selector" ? false : undefined} className="tool-tile">
                <div className="photo-duo">
                  <img src={photo.src} alt={photo.alt} loading="lazy" />
                </div>
                <div className="tool-tile-body">
                  <span className="eyebrow">{tool.kicker}</span>
                  <h3>{tool.title}</h3>
                  <span className="btn btn-volt btn-sm">{tool.cta} →</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="container home-block">
        <div className="section-head">
          <div>
            <h2>Got a race on the calendar?</h2>
            <p className="section-note">Training, pace, fuel and race morning, in the order you need them.</p>
          </div>
          <Link className="btn" href="/rundown">All guides</Link>
        </div>
        <RaceBibs />
        <div className="rd-links">
          {GUIDE_HUBS.map((hub) => (
            <Link key={hub.slug} className="btn btn-sm" href={`/rundown/tag/${hub.slug}`}>{hub.label}</Link>
          ))}
          <Link className="btn btn-sm" href="/tools/attire-guide">What to wear today</Link>
        </div>
      </section>

      <section className="container home-block">
        <div className="section-head">
          <div>
            <h2>The shoes runners buy most</h2>
            <p className="section-note">
              Ranked by where each shoe sits in Zappos&apos; and Running Warehouse&apos;s best-seller rankings, its
              reviews and how often it&apos;s searched for, measured December 2026.{" "}
              <Link href="/methodology#popularity">How we rank</Link>
            </p>
          </div>
          <div className="home-hero2-actions">
            <Link className="btn" href="/shoes/compare" prefetch={false}>Compare two shoes</Link>
            <Link className="btn" href="/shoes" prefetch={false}>See every shoe</Link>
          </div>
        </div>
        <div className="bib-grid">
          {data.shoes.map((shoe, i) => (
            <Link key={shoe.item_key} href={`/shoes/${shoe.item_key}`} className="bib">
              <span className="bib-pins" />
              <span className="bib-number">{String(i + 1).padStart(2, "0")}</span>
              <span className="bib-photo">
                {shoe.view3d ? <span className="bib-3d">3D<span className="sr-only"> view on its page</span></span> : null}
                {shoe.image_url ? (
                  <img src={shoe.image_url} alt={shoe.name} loading="lazy" />
                ) : (
                  <span className="bib-photo-fallback">{shoe.brand}</span>
                )}
              </span>
              <span className="bib-meta">{shoe.brand}</span>
              <span className="bib-title">{shoe.name.replace(new RegExp(`^${shoe.brand}\\s+`, "i"), "")}</span>
              <span className="bib-stats">
                {shoe.weight_mens ? <span className="split"><b>{shoe.weight_mens}</b>oz</span> : null}
                {shoe.drop !== null ? <span className="split"><b>{shoe.drop}</b>mm drop</span> : null}
              </span>
              <span className="bib-tear">
                <span className="bib-price">{shoe.price ? `$${shoe.price}` : "See price"}</span>
                <span className="text-link">Details →</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <AccountPitch />
    </div>
  );
}
