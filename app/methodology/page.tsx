import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "How Runner Toolkit Recommendations Work",
  description: "How Runner Toolkit makes explainable shoe, music and fuel recommendations, and how its guides and data pages are produced and checked.",
  path: "/methodology",
});

const methods = [
  {
    number: "01",
    title: "Shoes",
    copy: "We match your run, ride, support or toe room and budget to the catalog. You get up to three models. A listed price helps compare shoes, but the store sets the price at checkout. Published weights can use different sample sizes. We include the size where we can verify it. Retailer relationships do not affect the ranking."
  },
  {
    number: "02",
    title: "Music",
    copy: "Songs come from what US and UK listeners actually play (Spotify's charts, Billboard's year-end lists) plus the running classics. A song fits when its beat lands on your steps a minute, best taken from your watch or by tapping along: a pace only gives a starting range, because runners at the same pace can be 15 or more steps apart. Matching your stride is optional, not a rule; popular songs off the beat are marked as such. A song's BPM comes from Deezer or GetSongBPM where they have one, and otherwise from our own reading of its preview, which is usually right but not always."
  },
  {
    number: "03",
    title: "Fuel",
    copy: "We turn your race distance, finish time and how your stomach handles carbs into a carb target per hour, then into a timed schedule with the product you pick. The tool lists every rule it used, so you can practice the plan and adjust it."
  },
  {
    number: "04",
    title: "Guides and data pages",
    copy: "Collections, comparisons, BPM lists and fuel plans are generated from the same database the tools use, and they update when the data does. Written guides are drafted with AI help against a published voice and fact standard: prices, weights and drops come from our database, and an automated check stops any guide that links to a page we don't have or breaks the house style before it goes live."
  }
];

export default function MethodologyPage() {
  return (
    <div className="editorial-page">
      <section className="tool-hero container">
        <span className="eyebrow">Methodology</span>
        <h1>Every pick should make sense when you read it.</h1>
        <p>
          Runner Toolkit narrows decisions using the details you provide. We
          show the reasons, assumptions, and tradeoffs instead of hiding behind
          a score.
        </p>
      </section>

      <section className="section container methodology-grid">
        {methods.map((method) => (
          <article key={method.title} className="method-card">
            <span>{method.number}</span>
            <h2>{method.title}</h2>
            <p>{method.copy}</p>
          </article>
        ))}
      </section>

      <section className="section container prose-block" id="popularity" style={{ scrollMarginTop: 86 }}>
        <span className="eyebrow">Popularity ranking</span>
        <h2 className="section-title">Where the shoe ranking comes from.</h2>
        <p>
          Every shoe in the catalog carries a popularity score from 0 to 100.
          It&apos;s our own estimate, set when the shoe is added: a brand&apos;s
          best-known everyday trainers sit around 80 to 95, niche models around
          45 to 60. It is not sales data, and no brand or retailer can pay to
          move a shoe up. A shoe that has been replaced by a newer version
          drops 15 points, so current models lead. The numbered list on the
          homepage and the default order of the shoe catalog both come from
          this score.
        </p>
      </section>

      <section className="section container prose-block">
        <span className="eyebrow">Commercial independence</span>
        <h2 className="section-title">Recommend first. Monetize second.</h2>
        <p>
          Runner Toolkit may earn a commission when a user buys through a shoe
          or fuel link. Availability and commission never improve a product’s
          recommendation. We show multiple retailers when possible and label
          commercial links clearly.
        </p>
        <span className="eyebrow">Important limits</span>
        <h2 className="section-title">A tool is not a fitting or a prescription.</h2>
        <p>
          Shoe results are a shortlist worth trying. Fuel results are a plan to
          practice and adjust. Seek qualified professional guidance for injuries,
          persistent pain or individual nutrition needs.
        </p>
        <div className="button-row">
          <Link className="btn btn-primary" href="/#tools">Choose a tool</Link>
          <Link className="btn btn-secondary" href="/about">About Runner Toolkit</Link>
        </div>
      </section>
    </div>
  );
}
