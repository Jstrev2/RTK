import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Convert min/mile, min/km, mph or km/h to a finish time. Get race splits, print a pace band and plan your fuel for a 5K through a marathon or ultra.";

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
