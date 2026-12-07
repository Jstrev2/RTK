import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Runner Toolkit",
    short_name: "Runner Toolkit",
    description:
      "Find running shoes that fit how you run, a playlist that matches your pace and a fuel plan for race day.",
    start_url: "/",
    display: "browser",
    background_color: "#f7f5f0",
    theme_color: "#121212",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
  };
}
