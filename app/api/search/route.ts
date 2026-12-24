import { NextResponse } from "next/server";
import { searchSite, type SearchResults } from "@/lib/search";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  try {
    const results = await searchSite(q, 5);
    return NextResponse.json(results, { headers: { "Cache-Control": results.partial ? "no-store" : "public, s-maxage=300, stale-while-revalidate=3600" } });
  } catch {
    return NextResponse.json({ groups: [], note: null } satisfies SearchResults, { status: 503 });
  }
}
