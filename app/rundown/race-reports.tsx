import Link from "next/link";
import { getRaceReports } from "@/lib/guides";

export default async function RaceReports() {
  const reports = await getRaceReports();
  if (!reports.length) return null;
  return (
    <section className="section prose-block">
      <h2>From the finish line</h2>
      {reports.map((report) => (
        <p key={report.slug}>
          <Link href={`/rundown/${report.slug}`}>{report.title}</Link>
        </p>
      ))}
    </section>
  );
}
