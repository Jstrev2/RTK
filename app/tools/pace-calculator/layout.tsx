import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Calculate running pace, predict finish times, and get mile-by-mile splits for 5K, 10K, half marathon, marathon, and ultras. Free, no account needed.";

export const metadata = pageMetadata({
  title: "Running Pace Calculator: Race Times & Mile Splits",
  description,
  path: "/tools/pace-calculator",
});

export default function Layout({ children }: { children: ReactNode }) {
  // No WebApplication JSON-LD: Google treats it as a software app, which
  // needs a user rating or review, and this tool has none to show.
  return <>{children}</>;
}
