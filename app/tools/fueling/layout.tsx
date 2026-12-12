import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Pick your race and finish time, from elite to walking pace. See when to take each gel, how many carbs an hour and how many to pack, with real products from every major brand.";

export const metadata = pageMetadata({
  title: "Marathon Fuel Calculator | Gel Timing & Packing List",
  description,
  path: "/tools/fueling"
});

export default function Layout({ children }: { children: ReactNode }) {
  // No WebApplication JSON-LD: Google treats it as a software app, which
  // needs a user rating or review, and this tool has none to show.
  return <>{children}</>;
}
