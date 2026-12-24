import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SongPage from "../../_components/song-page";
import { getArtistPage } from "@/lib/content/music";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 86400;
export const dynamicParams = true;

// Pages render on first request and are then cached for a day.
export async function generateStaticParams(): Promise<{ artist: string }[]> {
  return [];
}

type Props = { params: Promise<{ artist: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getArtistPage((await params).artist);
  if (!page) return { title: "Page Not Found", robots: { index: false, follow: true } };
  return pageMetadata({ title: page.metaTitle, description: page.metaDescription, path: page.path });
}

export default async function Page({ params }: Props) {
  const page = await getArtistPage((await params).artist);
  // An artist we don't have is a 404: sending every made-up name to /music told search engines it had moved there.
  if (!page) notFound();
  return <SongPage page={page} />;
}
