import Link from "next/link";
import type { GuideRow } from "@/lib/guides";

/** The first sentence of the excerpt: the answer, short enough to scan. */
export const oneLine = (text: string | null) => {
  if (!text) return "";
  const end = text.search(/[.!?](\s|$)/);
  return end > 0 ? text.slice(0, end + 1) : text;
};

/** Guides as titles with their answer underneath. No photos: a list you can scan. */
export default function GuideRows({ guides, topics = false }: { guides: GuideRow[]; topics?: boolean }) {
  return (
    <ul className="rd-rows">
      {guides.map((guide) => (
        <li key={guide.slug}>
          <Link href={`/rundown/${guide.slug}`} className="rd-row">
            {topics ? <span className="rd-row-topic">{guide.topic}</span> : null}
            <strong>{guide.title}</strong>
            <span>{oneLine(guide.excerpt)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
