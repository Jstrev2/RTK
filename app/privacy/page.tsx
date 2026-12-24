import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Privacy",
  description:
    "How Runner Toolkit collects, uses, and protects the information you enter: accounts, saved items, and website traffic.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <div className="editorial-page">
      <section className="tool-hero container">
        <span className="eyebrow">Privacy</span>
        <h1>Your running information deserves restraint.</h1>
        <p>Last updated December 23, 2026.</p>
      </section>
      <section className="section container prose-block legal-copy">
        <h2>What we collect</h2>
        <p>Runner Toolkit uses what you enter in a tool to work out your result. Every tool works without an account. Without one, shoes, race plans and mixes you save stay in your browser. If you create a free account, the things you choose to save are stored with it. Runner Toolkit is free and takes no payments, so we hold no payment details.</p>
        <h2>How we use it</h2>
        <p>We use information to provide and improve the tools, save what you ask us to save, prevent abuse, and answer your messages. We do not sell personal information.</p>
        <h2>What an account stores</h2>
        <p>A free account stores your email address, a password managed by our authentication provider (Supabase), and what you choose to save: shoes, race plans, running mixes, your fuel practice log and songs you add to the music library. We do not sell this information. Write to hello@runnertoolkit.com to delete your account.</p>
        <h2>Third parties</h2>
        <p>Service providers support sign-in, data hosting and account emails. If you choose to save a playlist to Spotify, you sign in on Spotify and it receives the playlist. If you ask for a forecast on the What to wear page, your browser sends a rough location (about a mile) straight to the US National Weather Service, and again each time you open that page. We never receive it. It stays saved on your device until you tap Forget it. Retailer links open the retailer&apos;s own site. Their own policies govern information they receive. Commercial links are labeled.</p>
        <h2>Website traffic</h2>
        <p>We use Google Analytics 4 to understand how many people visit Runner Toolkit and which pages they view. Google Analytics uses cookies to distinguish visitors and sessions and receives basic browser, device, and page information. We also use Vercel Analytics, which counts page views and the same anonymous actions without cookies. We also count a few anonymous actions, such as a calculator being completed, an account being created, or a click on a retailer link. Our tracking does not send account identifiers, form contents or URL query strings. Advertising personalization and Google signals are disabled. You can block analytics through your browser settings or an analytics-blocking extension. See <a href="https://policies.google.com/privacy">Google's privacy policy</a> for how Google handles this information.</p>
        <h2>Your choices</h2>
        <p>You may request access, correction, or deletion by emailing hello@runnertoolkit.com. Legal rights vary by location.</p>
      </section>
    </div>
  );
}
