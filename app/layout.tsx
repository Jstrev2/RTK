import type { Metadata, Viewport } from "next";
import { Fragment, type ReactNode } from "react";
import SiteAnalytics from "@/components/site-analytics";
import localFont from "next/font/local";
import "./globals.css";
import "./design.css";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import { AuthProvider } from "@/components/auth-provider";
import JsonLd from "@/components/json-ld";
import GoogleAnalytics from "@/components/google-analytics";
import { SITE_URL } from "@/lib/seo";

// Fonts are bundled in app/fonts rather than fetched from Google at build
// time: that fetch failed often enough to break production deploys.
// Archivo is variable in weight and width: headlines run it wide (125%).
const archivo = localFont({
  src: "./fonts/archivo-latin-wdth-normal.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
  // Next's stand-in ignores our wide headlines, so they jumped when the font
  // arrived. app/design.css has one per width instead.
  adjustFontFallback: false,
  declarations: [{ prop: "font-stretch", value: "62% 125%" }]
});

const mono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-mono-face",
  weight: "100 800",
  display: "swap",
  adjustFontFallback: false
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#121212",
};

export const metadata: Metadata = {
  title: {
    default: "Runner Toolkit: Running Shoes, Music and Race Fuel, Sorted",
    template: "%s | Runner Toolkit"
  },
  description:
    "Free running tools and guides: find shoes that fit how you run, songs that match your cadence, and a fuel plan for your race.",
  metadataBase: new URL(SITE_URL),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "Runner Toolkit",
    title: "Runner Toolkit: Running Shoes, Music and Race Fuel, Sorted",
    description:
      "Find shoes that fit how you run, build music for the workout, and plan fuel for the distance.",
    images: [{ url: "/og-race-day.jpg", width: 1200, height: 630, alt: "Runner Toolkit: Shoes. Songs. Gels. Sorted." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Runner Toolkit: Running Shoes, Music and Race Fuel, Sorted",
    description:
      "Find shoes that fit how you run, build music for the workout, and plan fuel for the distance.",
    images: ["/og-race-day.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
  // Bing Webmaster Tools ownership (added 2026-12-09). Bing re-checks it, so keep it.
  verification: {
    other: { "msvalidate.01": "126D731B674DCF4A78AD9E88170DE050" },
  },
};

const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
  : null;

export default function RootLayout({
  children
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable}`}>
      <body>
        {supabaseOrigin ? (
          <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />
        ) : null}
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "@id": `${SITE_URL}/#website`,
                url: SITE_URL,
                name: "Runner Toolkit",
                publisher: { "@id": `${SITE_URL}/#org` }
              },
              {
                "@type": "Organization",
                "@id": `${SITE_URL}/#org`,
                name: "Runner Toolkit",
                url: SITE_URL,
                logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` }
              }
            ]
          }}
        />
        <AuthProvider>
          <a className="skip-to-content" href="#main-content">Skip to content</a>
          <SiteHeader />
          <main id="main-content" tabIndex={-1}>
            {/* The key matters: without this step React sometimes hydrates <main> twice on a big page (error 418)
                when the page's data is still arriving, and redraws the whole page. */}
            <Fragment key="page">{children}</Fragment>
          </main>
          <SiteFooter />
        </AuthProvider>
        <SiteAnalytics />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
