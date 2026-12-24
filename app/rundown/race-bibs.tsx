import Link from "next/link";
import { RACE_HUBS } from "@/lib/guide-hubs";

/** Four race bibs, one per distance, each opening that race's page. */
export default function RaceBibs({ current }: { current?: string }) {
  return (
    <div className="rd-bibs">
      {RACE_HUBS.map((race) => (
        <Link key={race.slug} href={`/rundown/race/${race.slug}`} className="rd-bib" aria-current={race.slug === current ? "page" : undefined}>
          <span className="rd-bib-number">{race.bib}</span>
          <span className="rd-bib-name">{race.name}</span>
        </Link>
      ))}
    </div>
  );
}
