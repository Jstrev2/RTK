import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/seo";

/** The last line on a data page: where the numbers come from and how to tell us one is wrong. */
export default function SourceNote({ about, kind = "shoe" }: { about: string; kind?: "shoe" | "fuel" }) {
  return (
    <p className="fineprint-inline">
        {kind === "shoe" ? (
          <>
            We don&apos;t test shoes. Specs come from brands, stores and published reviews, and{" "}
            <Link className="text-link" href="/methodology#ratings">some ratings are our own</Link>.
          </>
        ) : (
          <>Nutrition facts and prices come from brands and stores. Recipes change, so check the packet.</>
        )}{" "}
        See a mistake?{" "}
        <a className="text-link" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Mistake: ${about}`)}`}>
          Tell us
        </a>
        .
    </p>
  );
}
