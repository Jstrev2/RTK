import Link from "next/link";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "How Runner Toolkit Recommendations Work",
  description: "How Runner Toolkit makes explainable shoe, music and fuel recommendations, and how its guides and data pages are produced and checked.",
  path: "/methodology",
});

const methods = [
  {
    number: "01",
    title: "Shoes",
    copy: "We match your run, ride, support, width or toe room, and budget to the catalog. You get up to three models. A listed price helps compare shoes, but the store sets the price at checkout. Published weights can use different sample sizes. We include the size where we can verify it. Retailer relationships do not affect the ranking."
  },
  {
    number: "02",
    title: "Music",
    copy: "Songs come from what US and UK listeners actually play (Spotify's charts, Billboard's year-end lists) plus the running classics. A song fits when its beat lands on your steps a minute, best taken from your watch or by tapping along: a pace only gives a starting range, because runners at the same pace can be 15 or more steps apart. Matching your stride is optional, not a rule; popular songs off the beat are marked as such. Most BPMs are our own reading of the song's preview, and the rest come from Deezer or GetSongBPM. A reading we're less sure of says About."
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
          Every shoe in the catalog carries a popularity score from 0 to 100,
          measured from four public numbers. We read them in December 2026:
        </p>
        <ul>
          <li>
            <strong>Zappos best-seller rank (25%).</strong> Where the shoe sits in
            Zappos&apos; men&apos;s or women&apos;s running shoes, sorted by Best
            Sellers.
          </li>
          <li>
            <strong>Running Warehouse popularity rank (25%).</strong> Where the shoe
            sits on Running Warehouse&apos;s men&apos;s or women&apos;s road shoe
            page, sorted by Popularity, among daily trainers, performance trainers
            or super shoes.
          </li>
          <li>
            <strong>US Google searches (30%).</strong> Monthly searches naming the
            shoe, from a Semrush keyword export. Searches for a model with no
            version number count toward its newest version.
          </li>
          <li>
            <strong>Zappos reviews (20%).</strong> How many customer reviews the
            shoe has at Zappos.
          </li>
        </ul>
        <p>
          Ranks and counts are put on a log scale, so first place counts for more
          than the gap between 300th and 310th. A shoe a store doesn&apos;t sell
          gets no points from that store, and a shoe with none of the four signals
          scores 0. It measures what runners buy and search for, not how good a
          shoe is or whether it suits you. Two stores are not the whole market, and
          a store&apos;s best-seller order moves with its sales and clearance.
        </p>
        <p>
          The default order of the shoe catalog, the numbered list on the
          homepage, the Shoe Finder&apos;s picks and every best-of list come from
          this score. When a newer version of a shoe is in the catalog, the older
          one drops 15 points in every order, so current models usually lead. A
          best-of list shows only the newest version that fits it, and says so
          when a newer one is out. No brand or retailer can pay to move a shoe up.
        </p>
      </section>

      <section className="section container prose-block" id="ratings" style={{ scrollMarginTop: 86 }}>
        <span className="eyebrow">Shoe specs and ratings</span>
        <h2 className="section-title">What we look up, and what we judge.</h2>
        <p>
          We don&apos;t test shoes. Price, weight, heel stack and drop come from
          brands, stores and published reviews. They can differ by a few tenths
          of an ounce or a millimeter. Weights are for a men&apos;s US 9 and a
          women&apos;s US 8. When a brand only weighs another size, we convert it.
        </p>
        <p>
          Cushion, support, toe box, how a shoe suits your foot strike and
          whether it suits heavier runners are our own ratings. We set them from
          each shoe&apos;s specs and published descriptions. They help you make a
          shortlist. They are not lab results, and a shoe we call standard can
          still feel narrow on your foot.
        </p>
        <p>
          See a number that looks wrong?{" "}
          <a className="text-link" href={`mailto:${CONTACT_EMAIL}`}>Tell us</a> and we&apos;ll
          check it.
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
          <Link className="btn btn-primary" href="/tools">Choose a tool</Link>
          <Link className="btn btn-secondary" href="/about">About Runner Toolkit</Link>
        </div>
      </section>
    </div>
  );
}
