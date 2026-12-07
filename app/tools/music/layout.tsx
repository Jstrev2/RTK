import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Pick the run and how hard it feels (or your pace). Get a playlist of popular songs whose beat matches your stride, with previews, swaps, any song you add, and a save to Spotify.";

export const metadata = pageMetadata({
  title: "Music Finder: Running Playlists Matched to Your Stride",
  description,
  path: "/tools/music",
});

export default function Layout({ children }: { children: ReactNode }) {
  // No WebApplication JSON-LD: Google treats it as a software app, which
  // needs a user rating or review, and this tool has none to show.
  return <>{children}</>;
}
