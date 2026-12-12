import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/seo";

const description =
  "Choose your run, preferred feel, foot support and price limit. Get up to three road running shoes with a photo and a reason for each pick.";

export const metadata = pageMetadata({
  title: "Running Shoe Finder by Fit, Cushioning & Budget",
  description,
  path: "/tools/shoe-selector",
});

export default function Layout({ children }: { children: ReactNode }) {
  // No WebApplication JSON-LD: Google treats it as a software app, which
  // needs a user rating or review, and this tool has none to show.
  return <>{children}</>;
}
