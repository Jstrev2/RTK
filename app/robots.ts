import type { MetadataRoute } from "next";

/**
 * Crawlers that send no readers: AI training crawlers and SEO-tool bots.
 * They re-render cached pages for nothing (VERCEL_COSTS.md), so they are
 * turned away here and, for those that ignore robots.txt, by the Vercel
 * Firewall rule "Block crawlers that send no visitors".
 *
 * Never list search engines or the AI search and user agents that send
 * visitors: Googlebot, Bingbot, DuckDuckBot, YandexBot, Applebot,
 * OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot,
 * Claude-User, Meta-WebIndexer. Semrush's SiteAuditBot stays allowed:
 * it crawls only when someone runs an audit of this site.
 */
export const NO_VISITOR_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "meta-externalagent",
  "Amazonbot",
  "Bytespider",
  "CCBot",
  "ShapBot",
  "Diffbot",
  "ImagesiftBot",
  "Timpibot",
  "AhrefsBot",
  "SemrushBot",
  "MJ12bot",
  "DotBot",
  "DataForSeoBot",
  "BLEXBot",
  "barkrowler",
  "SERankingBacklinksBot"
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /account and /login are excluded via noindex meta in their layouts;
        // they must stay crawlable so robots can actually see that directive.
        disallow: ["/api/"]
      },
      { userAgent: NO_VISITOR_BOTS, disallow: "/" }
    ],
    sitemap: "https://runnertoolkit.com/sitemap.xml"
  };
}
