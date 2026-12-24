import Link from "next/link";
import BrooksComparisons from "@/components/brooks-comparisons";
import ShoeBib from "@/components/shoe-bib";
import { shoeToCard } from "@/lib/shoe-catalog";
import styles from "./best.module.css";
import JsonLd from "@/components/json-ld";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { getCollectionIndex, getComparisonIndex, otherComparisons, shoeName, loadContentShoes, type Collection } from "@/lib/content/shoes";
import ListSearch, { type ListHub } from "./list-search";
import "@/components/shoes.css";

export const revalidate = 86400;

export const metadata = pageMetadata({
  title: "Best Running Shoes for Daily Miles, Cushion & Value",
  description:
    "Ranked lists of the best running shoes for every kind of run, foot and budget, built from the specs of every current road shoe we track. Each list says how it ranks.",
  path: "/shoes/best"
});

const SECTION_ORDER = [
  "Daily Trainers",
  "Long Run Shoes",
  "Recovery Shoes",
  "Speed Work Shoes",
  "Race Day Shoes",
  "By support",
  "By cushion and drop",
  "By fit",
  "By budget",
  "New releases",
  "By brand"
];

const SECTION_NOTES: Record<string, string> = {
  "Daily Trainers": "The shoe that does most of your miles. Start here if you only buy one pair.",
  "Long Run Shoes": "More foam and a steadier ride for the runs where your form starts to fade.",
  "Recovery Shoes": "Soft, forgiving shoes for the easy day after a hard one.",
  "Speed Work Shoes": "Lighter and snappier for tempo runs and intervals.",
  "Race Day Shoes": "Built to go fast once. Expect less durability for the money.",
  "By support": "Neutral if your arch holds its own, stability if it collapses inward.",
  "By cushion and drop": "How much foam sits under you, and how far your heel sits above your toes. Looking for the most comfortable running shoes? Start with the max cushion lists.",
  "By fit": "Foot shape, body weight and how you land.",
  "By budget": "List prices, so a sale only makes these better.",
  "New releases": "Shoes that came out in the last 12 months.",
  "By brand": "Every brand's lineup, ranked the same way."
};

export default async function BestShoesHub() {
  const [index, shoes, pairs] = await Promise.all([getCollectionIndex(), loadContentShoes(), getComparisonIndex()]);
  const featured = new Set<string>();
  const picks = [
    ["daily-trainers", "Daily miles"],
    ["max-cushion-running-shoes", "Max cushion"],
    ["running-shoes-under-120", "Under $120"]
  ].flatMap(([slug, label]) => {
    const pick = index.bySlug.get(slug)?.ranked.find(row => !featured.has(row.shoe.id));
    if (!pick) return [];
    const { shoe, rank } = pick;
    featured.add(shoe.id);
    const alternative = otherComparisons(pairs, shoe.id).find(({ other }) => shoe.family !== other.family);
    return [{ label, slug, shoe, rank, alternative }];
  });

  const sections = new Map<string, Collection[]>();
  for (const collection of index.list) {
    const list = sections.get(collection.hub) ?? [];
    list.push(collection);
    sections.set(collection.hub, list);
  }
  const ordered = [...sections.entries()].sort(
    ([a], [b]) => SECTION_ORDER.indexOf(a) - SECTION_ORDER.indexOf(b)
  );
  for (const [, list] of ordered) {
    list.sort((a, b) => a.facetIds.length - b.facetIds.length || b.ranked.length - a.ranked.length);
  }

  const hubs: ListHub[] = ordered.map(([hub, list]) => ({
    hub,
    note: SECTION_NOTES[hub],
    lists: list.map((collection) => ({ slug: collection.slug, title: collection.title, count: collection.ranked.length }))
  }));

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            { "@type": "ListItem", position: 2, name: "Shoe Database", item: `${SITE_URL}/shoes` },
            { "@type": "ListItem", position: 3, name: "Best running shoes", item: `${SITE_URL}/shoes/best` }
          ]
        }}
      />

      <section className="page-hero collection-hero">
        <div className="container">
          <nav className="shoe-detail-crumbs" aria-label="Breadcrumb">
            <Link href="/shoes" prefetch={false}>All shoes</Link>
          </nav>
          <h1>Best running shoes</h1>
          <p className="page-hero-sub">
            Start with a pick for your run or budget. For a shortlist based on your fit and preferences, try the{" "}
            <Link className="text-link" href="/tools/shoe-selector" prefetch={false}>Shoe Finder</Link>.
          </p>
          <div className="compare-links">
            <a className="chip" href="#lists">All {index.list.length} lists ↓</a>
            <Link className="chip" href="/shoes/best/wide-toe-box-running-shoes">Wide toe box</Link>
            <Link className="chip" href="/shoes/best/stability-running-shoes">Stability</Link>
            <Link className="chip" href="/shoes/best/long-run-shoes">Long runs</Link>
            <Link className="chip" href="/shoes/best/race-day-shoes">Race day</Link>
          </div>
        </div>
      </section>

      {picks.length > 0 && (
        <section className="container" aria-label="Top running shoes by category">
          <div className={styles.picks}>
            {picks.map(({ label, slug, shoe, rank, alternative }) => (
              <article key={slug} className={styles.pick}>
                <h2><Link href={`/shoes/best/${slug}`}>{label} ↗</Link></h2>
                <ShoeBib shoe={shoeToCard(shoe)} badge={`Rank #${rank}`} eager reason={shoe.pros[0]} />
                {shoe.cons[0] && <p><strong>Tradeoff</strong> {shoe.cons[0]}</p>}
                <div>
                  {alternative && <Link className="text-link" href={`/shoes/compare/${alternative.slug}`}>Compare with {shoeName(alternative.other)}</Link>}
                  <Link className="text-link" href={`/shoes/best/${slug}`}>See the full ranking →</Link>
                </div>
              </article>
            ))}
          </div>
          <details className={styles.method}>
            <summary>How we rank {shoes.length} road shoes</summary>
            <p>We show the highest-ranked shoe in each category that hasn’t already appeared above. Each list filters by its criteria and keeps the newest version of each model. Within a list, shoes are ranked by popularity score out of 100: where each sits in Zappos’ and Running Warehouse’s best-seller rankings, its Zappos reviews and how often it is searched for. Points for matching the category only break ties. <Link className="text-link" href="/methodology#popularity">How we measure it</Link>. Each ranking explains its criteria. Retailers can’t buy placement.</p>
          </details>
        </section>
      )}

      <BrooksComparisons />
      <section id="lists" className="container shoe-index-body">
        <h2>Find a ranked list</h2>
        <ListSearch hubs={hubs} />
      </section>
    </div>
  );
}
