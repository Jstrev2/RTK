import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Calculate your pace, print a free pace band with mile or kilometer splits, and plan race-day fuel and music for a 5K, 10K, half marathon, marathon or ultra.";

export const metadata = pageMetadata({
  title: "Running Pace Calculator & Printable Pace Bands",
  description,
  path: "/tools/pace-calculator",
});

export default function Layout({ children }: { children: ReactNode }) {
  // No WebApplication JSON-LD: Google treats it as a software app, which
  // needs a user rating or review, and this tool has none to show.
  return <>{children}</>;
}
