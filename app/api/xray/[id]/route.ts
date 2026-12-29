import { xrayEntry, xrayIds } from "@/lib/shoe-xray";

/*
 * The colors for one shoe's 3D view, fetched with the first tap on "X-ray it".
 * They are the heaviest part of an X-ray, so the page leaves them out. Built
 * once with the site from data/shoe-xray.json: no database, nothing per visit.
 */
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => xrayIds.map((id) => ({ id }));

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const entry = xrayEntry((await params).id);
  return entry ? Response.json(entry.paint) : Response.json({ error: "No X-ray" }, { status: 404 });
}
