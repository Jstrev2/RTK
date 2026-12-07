import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Three taps: what you run, how it should feel and what your feet need. Get your top 3 road running shoes, with photos and one plain reason each.";

export const metadata = pageMetadata({
  title: "Running Shoe Finder: Your Top 3 Shoes in Three Taps",
  description,
  path: "/tools/shoe-selector",
});

export default function Layout({ children }: { children: ReactNode }) {
  // No WebApplication JSON-LD: Google treats it as a software app, which
  // needs a user rating or review, and this tool has none to show.
  return <>{children}</>;
}
