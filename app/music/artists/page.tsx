import Link from "next/link";
import { getMusicIndex } from "@/lib/content/music";
import { pageMetadata } from "@/lib/seo";
import ArtistDirectory from "./artist-directory";
import s from "../music.module.css";

export const revalidate = 86400;

export const metadata = pageMetadata({
  title: "Running Songs by Artist | BPM and Song Previews",
  description: "Look up an artist, check song tempos and preview tracks for your next run. Filter the A to Z index by name or browse running music by genre.",
  path: "/music/artists"
});

export default async function ArtistsPage() {
  const { artists, genres } = await getMusicIndex();
  return (
    <div className="container">
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href="/music">Running songs</Link> / <span aria-current="page">Artists</span>
      </nav>
      <header className={s.head}>
        <h1>Running songs by artist</h1>
        <p className="page-hero-sub">
          Pick an artist to see song tempos and hear previews. Each artist here has at least five tracks.
          For a single song, try the <Link className="text-link" href="/music">song search</Link>.
        </p>
      </header>
      <ArtistDirectory artists={[...artists].sort((a, b) => a.name.localeCompare(b.name, "en"))} />
      <section className="section">
        <h2>Browse by genre</h2>
        <div className="chips">
          {genres.map((genre) => (
            <Link key={genre.slug} className="chip" href={`/music/genre/${genre.slug}`}>{genre.label}</Link>
          ))}
        </div>
      </section>
    </div>
  );
}
