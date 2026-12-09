import { permanentRedirect } from "next/navigation";
import SongPage from "../_components/song-page";
import { ANTHEMS_PATH, getAnthemPage } from "@/lib/content/music";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 86400;

export async function generateMetadata() {
  const page = await getAnthemPage();
  return pageMetadata({
    title: page?.metaTitle ?? "The Best Running Songs",
    description: page?.metaDescription ?? "The best-known running songs, each with its BPM and the stride it fits.",
    path: ANTHEMS_PATH
  });
}

/** The running songs everyone knows (data/music-anthems.json), on the beat or off it. */
export default async function Page() {
  const page = await getAnthemPage();
  if (!page) permanentRedirect("/music");
  return <SongPage page={page} />;
}
