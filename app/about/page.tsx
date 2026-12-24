import Link from "next/link";
import AccountPitch from "@/components/account-pitch";
import { PHOTOS } from "@/lib/photos";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/seo";
import "./about.css";

export const metadata = pageMetadata({
  title: "About Runner Toolkit",
  description:
    "Runner Toolkit is for runners who spend endless hours analyzing shoes, pace and fuel. Free tools with carefully checked information, tailored to how you run.",
  path: "/about"
});

const TOOLS = [
  {
    href: "/tools/shoe-selector",
    name: "Find your shoes",
    copy: "Answer three quick questions and get up to three pairs, each with the reason it's on your list."
  },
  {
    href: "/tools/music",
    name: "Build a playlist",
    copy: "Pick your run and your music. We'll find songs with a beat that matches your steps."
  },
  {
    href: "/tools/fueling",
    name: "Plan your fuel",
    copy: "Learn how many gels to carry and when to take them, before mile 20 teaches you the hard way."
  },
  {
    href: "/tools/pace-calculator",
    name: "Know your pace",
    copy: "Turn a goal time into splits, then print them as a band for your wrist."
  },
  {
    href: "/tools/attire-guide",
    name: "Get dressed",
    copy: "Check the forecast and find out if it's a shorts day. You were going to wear shorts anyway."
  }
];

export default function AboutPage() {
  const photo = PHOTOS.byKey("race-start-legs");
  return (
    <div>
      <section className="page-hero on-photo">
        <div className="photo-duo">
          <img src={photo.src} alt={photo.alt} fetchPriority="high" />
        </div>
        <div className="container about-hero">
          <h1>You just wanted new running shoes. That was three weeks ago.</h1>
          <p className="page-hero-sub">
            Now you have 40 tabs open, 12 reviews that disagree with each other and a slow-motion video of your own
            ankles. We made Runner Toolkit for you.
          </p>
        </div>
        <span className="photo-credit">
          Photo: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>, {photo.license}
        </span>
      </section>

      <div className="container about-body">
        <section className="prose-block">
          <h2>Runners overthink things. We say that with love.</h2>
          <p>
            Runners will spend endless hours analyzing this stuff. Shoes. Gait. Heel drop. Whether the left foot is
            doing something weird. The answers are out there, but they&apos;re scattered across brand sites, reviews
            and old forum threads. Most of them were written for somebody else&apos;s feet.
          </p>
          <p>
            So we put it all in one place and made it about you. Tell us how you run and you&apos;ll get an answer that
            fits, with the reasons right next to it in case you want to argue.
          </p>
        </section>

        <section className="prose-block">
          <h2>No bad info allowed</h2>
          <p>
            There&apos;s a lot of running advice online that&apos;s out of date, copied from somewhere else or flat out
            made up. We didn&apos;t want to add to the pile. The information here is carefully analyzed and verified
            first. You&apos;re about to spend $150 on shoes. The numbers should be right.
          </p>
          <ul>
            <li>Every shoe has its specs checked against a brand, a store or a published review.</li>
            <li>Gel, chew and drink mix nutrition comes from the brand or a store that sells it.</li>
            <li>If nobody has published a number for a shoe, we leave it blank. We don&apos;t make one up.</li>
          </ul>
          <p>
            What you get is accurate info that&apos;s tailored to you. If we ever get a number wrong, tell us and
            we&apos;ll fix it.
          </p>
        </section>

        <section>
          <h2>What you can do here</h2>
          <ul className="about-tools">
            {TOOLS.map((tool) => (
              <li key={tool.href}>
                <Link href={tool.href}>{tool.name}</Link>
                <p>{tool.copy}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="prose-block">
          <h2>Make an account. It&apos;s for you, not us.</h2>
          <p>
            Every tool is free and works without signing up. But if you&apos;re going to do all that homework, keep it
            somewhere better than your camera roll. A free account holds the shoes you&apos;re deciding between, your
            race plans, your playlists and your notes on which gels your stomach will put up with.
          </p>
          <p>
            It&apos;s your running stuff, organized, on whatever device you have with you. There&apos;s no card to
            enter and we don&apos;t sell your information.
          </p>
        </section>
      </div>

      <AccountPitch />

      <div className="container about-body">
        <section className="prose-block">
          <h2>A few honest answers</h2>
          <p>
            We don&apos;t test shoes ourselves. There are hundreds on the site and nobody&apos;s knees have that kind
            of time. We do the homework instead, line everything up so it&apos;s easy to compare and explain{" "}
            <Link href="/methodology">how our picks work</Link>.
          </p>
          <p>
            We may earn a commission when you buy through a link on the site. It never changes what we recommend and no
            brand can pay to move up a list.
          </p>
          <p>
            If something hurts, see a doctor or a physical therapist. We&apos;re good with spreadsheets.
            We&apos;re no help with tendons.
          </p>
        </section>

        <section className="prose-block">
          <h2>That&apos;s it. Go run.</h2>
          <p>
            Found a wrong number? Missing a shoe you love? Email us at{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We&apos;ll look into it, probably while we should
            be stretching.
          </p>
          <div className="button-row">
            <Link className="btn btn-primary" href="/tools/shoe-selector">Find my shoes</Link>
            <Link className="btn btn-secondary" href="/tools">See all the tools</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
