import Link from "next/link";
import JsonLd from "@/components/json-ld";
import SongGrid from "@/components/music/song-grid";
import StridePicker from "@/components/music/stride-picker";
import { getMusicIndex, slugify, type MusicPageModel } from "@/lib/content/music";
import { SITE_URL } from "@/lib/seo";
import styles from "../music.module.css";

/** Every /music data page: a line or two, a button into the finder, the songs, then everything else. */
export default async function SongPage({ page }: { page: MusicPageModel }) {
  const index = await getMusicIndex();
  const pages = new Set(index.artists.map((a) => a.slug));
  const artistPages = [...new Set(page.songs.map((s) => slugify(s.a)))].filter((s) => pages.has(s));
  return (
    <div className="container">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            ...page.crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 2, name: c.name, item: `${SITE_URL}${c.path}` }))
          ]
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: page.h1,
          numberOfItems: page.songs.length,
          itemListElement: page.songs.slice(0, 20).map((s, i) => ({
            "@type": "ListItem",
            position: i + 1,
            item: { "@type": "MusicRecording", name: s.t, byArtist: { "@type": "MusicGroup", name: s.a } }
          }))
        }}
      />
      <nav aria-label="Breadcrumb" className={styles.crumbs}>
        {page.crumbs.slice(0, -1).map((crumb) => (
          <span key={crumb.path}><Link href={crumb.path}>{crumb.name}</Link> /</span>
        ))}
        <span aria-current="page">{page.crumbs[page.crumbs.length - 1].name}</span>
      </nav>
      <header className={styles.head}>
        <h1>{page.h1}</h1>
        <p className="page-hero-sub">{page.lead}</p>
        <Link className="btn btn-flare" href={page.toolHref}>
          {page.toolLabel}
        </Link>
      </header>
      <SongGrid songs={page.songs} steps={page.steps} artistPages={artistPages} strideId={page.stride ? "my-steps" : undefined} />
      {page.notes.length ? (
        <section className={styles.notes} aria-label="About these songs">
          {page.notes.map((note) => <p key={note}>{note}</p>)}
        </section>
      ) : null}
      {page.stride ? (
        <div className={styles.stride} id="my-steps">
          <StridePicker pace={page.stride.pace} unit={page.stride.unit} />
        </div>
      ) : null}
      {page.paceTable ? (
        <section className={styles.paceTable} aria-labelledby="every-pace">
          <h2 id="every-pace">BPM for every mile pace</h2>
          <table>
            <thead>
              <tr><th scope="col">Pace</th><th scope="col">BPM</th><th scope="col">Typical range</th></tr>
            </thead>
            <tbody>
              {page.paceTable.map((row) => (
                <tr key={row.pace}>
                  <th scope="row">{row.path === page.path ? row.pace : <Link href={row.path}>{row.pace}</Link>}</th>
                  <td><b>{row.bpm}</b></td>
                  <td>{row.low} to {row.high}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      <div className={styles.related}>
        {page.related
          .filter((group) => group.links.length)
          .map((group) => (
            <section key={group.heading}>
              <h2 className={styles.relatedHead}>{group.heading}</h2>
              <div className="chips">
                {group.links.map((link) => (
                  <Link key={link.href} className="chip" href={link.href}>
                    {link.label}
                  </Link>
                ))}
              </div>
            </section>
          ))}
      </div>
      <p className={styles.credit}>
        Most BPMs are read from the beat of the song&apos;s preview. The rest come from <a href="https://getsongbpm.com" target="_blank" rel="noreferrer">GetSongBPM</a> and
        Deezer. We aren&apos;t sure of the ones marked &quot;About&quot;. Covers, previews and explicit marks are Deezer&apos;s.
      </p>
    </div>
  );
}
