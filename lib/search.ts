import { unstable_cache } from "next/cache";
import { getCollectionIndex, pairSlug } from "@/lib/content/shoes";
import { brandShort, collectionsFor, comparePairs, getFuelProducts, TYPE_LABEL } from "@/lib/content/fuel";
import { getMusicIndex, slugify } from "@/lib/content/music";
import { getGuides, getRaceReports } from "@/lib/guides";
import { getLibrary, LIBRARY_TAG } from "@/lib/music/library";
import { coverUrl, stepsFor, type LibSong } from "@/lib/music/shared";
import { USE_LABEL, loadShoeCards, modelName, rankPopularity, type ShoeCard } from "@/lib/shoe-catalog";
import { cutQuery, fold, isFiller, isGuess, makeIndex, rank, type Entry, type Index, type Kind, type Lean, type SearchHit } from "@/lib/search-match";
import { PAGE_ENTRIES, START_HERE, gapFor, priceLimit, readNumbers, type MusicPages } from "@/lib/tool-search";

/*
 * Site search. Everything a search can find is read once, turned into an index
 * and kept by the server, so typing never touches the database:
 * - pages, lists, artists, fuel and guides: Vercel's shared cache, every six hours
 * - shoes: the catalog's own 30-minute cache
 * - songs: the music library's own six-hour cache
 */

export type { SearchHit } from "@/lib/search-match";
export type SearchGroup = { kind: Kind; hits: SearchHit[] };
export type SearchResults = {
  /** Best group first. Never empty for a real search. */
  groups: SearchGroup[];
  /** Said above the results: a thing we don't cover, or that nothing matched. */
  note: string | null;
  /** Part of the site couldn't be read, so this answer shouldn't be kept. */
  partial?: boolean;
};

const HOURS = 3600;
const KEEP_MINUTES = 30;

/* ---------- What there is to find ---------- */

type Pages = { entries: Entry[]; music: MusicPages; artists: string[]; fuelPairs: { href: string; a: string; b: string }[]; priceLists: number[] };

/** Words people use for a list that its title doesn't. */
const LIST_WORDS: [RegExp, string][] = [
  [/overpronation|stability/, "flat feet pronation support arch"],
  [/wide-toe-box/, "wide feet width extra"],
  [/heavy-runners/, "heavier big"],
  [/race-day/, "racing race marathon carbon plate super fast"],
  [/speed-work/, "tempo interval fast"],
  [/daily-trainers/, "everyday training trainer"],
  [/max-cushion/, "cushioned soft plush cushion"],
  [/minimal-cushion/, "firm minimalist barefoot"],
  [/recovery/, "easy run"],
  [/^running-shoes-under-100$/, "cheap cheapest budget affordable inexpensive"],
  [/zero-drop|low-drop/, "barefoot minimalist"],
  [/^new-(?!balance)/, "newest latest release releases"]
];

const loadPages = unstable_cache(
  async (): Promise<Pages> => {
    const [lists, music, fuel, guides, reports] = await Promise.all([getCollectionIndex(), getMusicIndex(), getFuelProducts(), getGuides(), getRaceReports()]);
    const entries: Entry[] = [];

    for (const list of lists.list) {
      entries.push({
        kind: "shoe",
        href: `/shoes/best/${list.slug}`,
        title: /^New (?!Balance)/.test(list.title) ? list.title : `Best ${list.title}`,
        names: list.groups.length === 1 && list.groups[0] === "brand" ? [list.title, list.title.replace(/ Running Shoes$/, "")] : [list.title],
        sub: `${list.ranked.length} shoes, most popular first`,
        also: LIST_WORDS.filter(([pattern]) => pattern.test(list.slug)).map(([, words]) => words).join(" "),
        // Broad lists before narrow ones.
        weight: [0.8, 0.45, 0.25][list.facetIds.length - 1] ?? 0.2,
        image: null
      });
    }

    const most = Math.max(1, ...music.artists.map((a) => a.count));
    for (const a of music.artists)
      entries.push({ kind: "song", href: `/music/artist/${a.slug}`, title: a.name, sub: `Artist · ${a.count} songs with their BPM`, also: "song music artist band running run workout playlist best", weight: 0.6 + 0.4 * (a.count / most), image: null });
    const mostInGenre = Math.max(1, ...music.genres.map((g) => g.count));
    for (const g of music.genres)
      entries.push({ kind: "song", href: `/music/genre/${g.slug}`, title: `${g.label} running songs`, names: [`${g.label} running songs`, g.label], sub: `${g.count.toLocaleString("en-US")} songs with their BPM`, also: `music playlist genre ${g.slug === "electronic" ? "edm dance techno house" : g.slug === "hip-hop" ? "rap hiphop" : g.slug === "r-and-b" ? "rnb" : g.slug === "soul" ? "funk" : ""}`, weight: 0.6 + 0.3 * (g.count / mostInGenre), image: null });
    for (const w of music.workouts)
      entries.push({ kind: "song", href: `/music/workout/${w.slug}`, title: `${w.label} songs`, sub: `Around ${w.steps} steps a minute`, also: "music playlist running", weight: 0.6, image: null });

    for (const p of fuel)
      entries.push({
        kind: "fuel",
        href: `/fuel/gels/${p.key}`,
        title: p.display,
        names: [p.name, p.display, `${brandShort(p.brand)} ${p.type}`],
        sub: [TYPE_LABEL[p.type], p.carbs ? `${p.carbs}g carbs` : `${p.sodiumMg}mg sodium`, p.caffeineMg ? `${p.caffeineMg}mg caffeine` : null].filter(Boolean).join(" · "),
        also: `${p.brand} ${brandShort(p.brand)} energy fuel ${p.type} ${p.caffeineMg ? "caffeine caffeinated" : ""}`,
        text: (p.flavors ?? []).join(" "),
        weight: 0.5,
        image: p.imageUrl ?? null
      });
    for (const c of collectionsFor(fuel))
      entries.push({
        kind: "fuel",
        href: `/fuel/best/${c.slug}`,
        title: c.title,
        names: [c.h1],
        sub: `${fuel.filter(c.filter).length} products, ${c.order}`,
        also: `best running fuel ${/free/.test(c.slug) ? "without no decaf" : ""} ${/cheap/.test(c.slug) ? "cheap budget price cost" : ""} ${/electrolyte/.test(c.slug) ? "salt tablet pill capsule" : ""}`,
        weight: 0.75,
        image: null
      });

    for (const [list, weight] of [[guides, 0.5], [reports, 0.2]] as const)
      for (const g of list)
        entries.push({ kind: "guide", href: `/rundown/${g.slug}`, title: g.title, sub: g.excerpt ?? "Guide", also: g.tags.join(" ").replace(/-/g, " "), text: `${g.excerpt ?? ""} ${g.slug.replace(/-/g, " ")}`, weight, image: null });

    return {
      entries,
      music: { bpms: music.bpms.map((b) => b.bpm), paces: music.paces.map(({ slug, seconds, unit, label }) => ({ slug, seconds, unit, label })) },
      artists: music.artists.map((a) => a.slug),
      fuelPairs: [...comparePairs(fuel)].map(([slug, [a, b]]) => ({ href: `/fuel/compare/${slug}`, a: a.display, b: b.display })),
      priceLists: lists.list.flatMap((l) => l.slug.match(/^running-shoes-under-(\d+)$/)?.[1] ?? []).map(Number)
    };
  },
  // The deploy is part of the key, so a new guide or gel can be found as soon as it's live.
  ["search-pages-v2", process.env.VERCEL_GIT_COMMIT_SHA ?? "local"],
  { revalidate: 6 * HOURS, tags: ["shoes", LIBRARY_TAG] }
);

/** "Fresh Foam X 1080 v15" is also the "Fresh Foam X 1080", the "1080 v15" and the "1080". */
const shoeNames = (model: string) => {
  const short = model.replace(/^(fresh foam( x)?|fuelcell|adizero|gel|wave|gorun)[ -]/i, "");
  return [...new Set([model, short].flatMap((name) => [name, name.replace(/ v?\d+(\.\d+)?$/i, "")]))];
};

const shoeEntry = (shoe: ShoeCard): Entry => ({
  kind: "shoe",
  href: `/shoes/${shoe.id}`,
  title: shoe.name.toLowerCase().startsWith(shoe.brand.toLowerCase()) ? shoe.name : `${shoe.brand} ${shoe.name}`,
  names: shoeNames(modelName(shoe)),
  sub: [shoe.price ? `$${shoe.price}` : null, USE_LABEL[shoe.uses[0]]].filter(Boolean).join(" · ") || shoe.brand,
  also: `${shoe.brand} running shoe${shoe.wideOption || ["wide", "extra_wide"].includes(shoe.toeBox) ? " wide" : ""}`,
  weight: Math.max(0, Math.min(1, rankPopularity(shoe) / 100)),
  image: shoe.image
});

/** A song opens our own page: its artist's if there is one, or the Music Finder with the song looked up. */
const songEntry = (song: LibSong, artists: Set<string>): Entry => {
  const artist = slugify(song.a);
  return {
    kind: "song",
    track: true,
    href: artists.has(artist) ? `/music/artist/${artist}` : `/tools/music?q=${encodeURIComponent(`${song.t} ${song.a}`)}`,
    title: song.t,
    sub: `${song.a} · ${song.q ? "about " : ""}${song.b} BPM`,
    also: song.a,
    weight: song.p / 100,
    image: coverUrl(song.i, 120)
  };
};

type Site = {
  index: Index;
  shoes: Index;
  pages: Pages;
  songs: LibSong[];
  artists: Set<string>;
  /** The songs of each artist with a page, most popular first. */
  byArtist: Map<string, LibSong[]>;
  whole: boolean;
};

const NO_PAGES: Pages = { entries: [], music: { bpms: [], paces: [] }, artists: [], fuelPairs: [], priceLists: [] };

async function build(): Promise<{ site: Site; whole: boolean }> {
  let whole = true;
  const or = <T,>(value: Promise<T>, fallback: T) => value.catch((error) => {
    console.error("Search: part of the site couldn't be read", error instanceof Error ? error.message : error);
    whole = false;
    return fallback;
  });
  const [pages, cards, songs] = await Promise.all([or(loadPages(), NO_PAGES), or(loadShoeCards(), []), or(getLibrary(), [])]);
  const artists = new Set(pages.artists);
  const shoes = cards.map(shoeEntry);
  const byArtist = new Map<string, LibSong[]>();
  for (const song of [...songs].sort((a, b) => b.p - a.p)) {
    const artist = slugify(song.a);
    if (!artists.has(artist)) continue;
    const list = byArtist.get(artist);
    if (list) list.push(song);
    else byArtist.set(artist, [song]);
  }
  return {
    whole,
    site: { whole, byArtist, index: makeIndex([...PAGE_ENTRIES, ...pages.entries, ...shoes, ...songs.map((s) => songEntry(s, artists))]), shoes: makeIndex(shoes), pages, songs, artists }
  };
}

/** One index per server instance. One with a part missing is tried again after a minute. */
let kept: { until: number; site: Promise<Site> } | null = null;
function getSite(): Promise<Site> {
  if (kept && kept.until > Date.now()) return kept.site;
  const next: { until: number; site: Promise<Site> } = { until: Date.now() + KEEP_MINUTES * 60_000, site: Promise.resolve(null as never) };
  next.site = build().then(({ site, whole }) => {
    if (!whole) next.until = Date.now() + 60_000;
    return site;
  });
  next.site.catch(() => kept === next && (kept = null));
  kept = next;
  return next.site;
}

/* ---------- One thing against another ---------- */

const only = (text: string) => fold(text).split(" ").filter((w) => w && !isFiller(w) && !/^(running|run|shoes?|compare)$/.test(w));

function sidesOf(query: string): [string, string, boolean] | null {
  const text = query.toLowerCase();
  const plain = text.match(/^(.+?)\s+(vs?\.?|versus|against|or|compared (?:to|with))\s+(.+)$/) ?? text.match(/(?:between|compare)\s+(.+?)\s+(and|with|to)\s+(.+)$/);
  if (!plain) return null;
  let left = only(plain[1]), right = only(plain[3].split(/\s+(?:vs?\.?|versus)\s+/)[0]);
  // "ghost 17 vs 18": the second number is another version of the first shoe.
  if (right.length && right.every((w) => /^\d+$/.test(w)) && left.some((w) => /^\d+$/.test(w))) right = left.map((w) => (/^\d+$/.test(w) ? right[0] : w));
  // "ghost vs ghost max", "17 vs 18 ghost"
  if (left.length && left.every((w) => /^\d+$/.test(w))) left = right.map((w) => (/^\d+$/.test(w) ? left[0] : w));
  return left.length && right.length ? [left.join(" "), right.join(" "), plain[2] === "or"] : null;
}

function versus(site: Site, query: string): SearchHit[] {
  const sides = sidesOf(query);
  if (!sides) return [];
  const [left, right, unsure] = sides;
  const pick = (side: string) => rank(site.shoes, side).find((s) => s.fit > 0 && s.cover > (unsure ? 0.65 : 0.5));
  const a = pick(left), b = pick(right);
  const id = (hit: SearchHit) => hit.href.slice("/shoes/".length);
  if (a && b && a.hit.href !== b.hit.href)
    return [{ kind: "shoe", href: `/shoes/compare/${pairSlug(id(a.hit), id(b.hit))}`, title: `${a.hit.title} vs ${b.hit.title}`, sub: "Side by side: price, weight, stack and drop", image: null }];
  const has = (name: string, side: string) => {
    const words = fold(name).split(" ");
    return side.split(" ").every((w) => words.some((x) => x.startsWith(w)));
  };
  const pair = site.pages.fuelPairs.find((p) => (has(p.a, left) && has(p.b, right)) || (has(p.a, right) && has(p.b, left)));
  return pair ? [{ kind: "fuel", href: pair.href, title: `${pair.a} vs ${pair.b}`, sub: "Carbs, sodium, caffeine and price", image: null }] : [];
}

/* ---------- Search ---------- */

const leanOf = (query: string): Lean => {
  const text = fold(query);
  return {
    ...(/\b(songs?|music|playlists?|bpm|artists?|bands?)\b/.test(text) ? { song: 1.1, shoe: 0.8, fuel: 0.8 } : {}),
    // "On" is also a filler word, so On Cloud needs the hint.
    ...(/\b(shoes?|trainers?|sneakers?|footwear|on clouds?)\b/.test(text) ? { shoe: 1.1, song: 0.7, fuel: 0.7 } : {}),
    ...(/\b(gels?|chews?|fuel|drink mix|electrolytes?|caffeine)\b/.test(text) ? { fuel: 1.1, song: 0.7 } : {})
  };
};

/** Hits under this are more likely noise than help. */
const FLOOR = 0.3;

export async function searchSite(q: string, limit = 6): Promise<SearchResults> {
  const query = cutQuery(q);
  if (query.length < 2) return { groups: [], note: null };
  const site = await getSite();
  const { hits: numbers, bpm } = readNumbers(query, site.pages.music);
  const gap = gapFor(query);
  const price = priceLimit(query);

  const sure: SearchHit[] = [...versus(site, query), ...numbers];
  if (price) {
    if (site.pages.priceLists.includes(price)) sure.push({ kind: "shoe", href: `/shoes/best/running-shoes-under-${price}`, title: `Best running shoes under $${price}`, sub: "Most popular first", image: null });
    sure.push({ kind: "shoe", href: `/shoes?max=${price}`, title: `Every shoe at $${price} or less`, sub: "Filter by use, cushion and brand", image: null });
  }
  if (gap) sure.push(...gap.hits);

  const found = new Map<Kind, { score: number; hits: SearchHit[]; seen: Set<string> }>();
  const add = (hit: SearchHit, score: number) => {
    const group = found.get(hit.kind) ?? { score, hits: [], seen: new Set<string>() };
    // The same song on two albums, or a page we already put first.
    const key = hit.kind === "song" && hit.sub.includes(" · ") ? fold(hit.title.replace(/\s*[([].*$/, "")) + "|" + fold(hit.sub.split(" · ")[0]) : hit.href;
    if (group.seen.has(key) || group.hits.length >= limit) return;
    group.seen.add(key);
    group.hits.push(hit);
    found.set(hit.kind, group);
  };
  sure.forEach((hit, i) => add(hit, 3 - i / 10));

  // "size 12 wide" is a foot, not the Winflo 12.
  let rest = query.toLowerCase().replace(/’/g, "'").replace(/\bsize \d+(\.\d)?\b|\b\d+(\.\d)? (?=(extra )?wide\b)/g, " ");
  if (gap) rest = rest.replace(gap.pattern, " ").replace(/\b(shoes?|running|run|best)\b/g, " ");
  const only = { skipFiller: Boolean(sure.length || gap), songs: !gap || (leanOf(query).song ?? 1) > 1 };
  let ranked = rank(site.index, rest, leanOf(query), only).filter((s) => s.score >= FLOOR);
  const partly = !ranked.length && !sure.length && !gap;
  if (partly) ranked = rank(site.index, rest, leanOf(query), { skipFiller: true, loose: true }).slice(0, limit);
  const best = ranked[0]?.score ?? 0;
  for (const { hit, score, fit } of ranked) {
    if (score < best * 0.55) continue;
    add(hit, score);
    // An artist by name: their own songs come next, before other people's.
    if (fit === 1 && hit.href === `/music/artist/${slugify(hit.title)}`)
      for (const song of site.byArtist.get(hit.href.slice("/music/artist/".length))?.slice(0, limit) ?? []) add(songHit(song, site), score);
  }

  // "110 bpm": the songs themselves, whatever page they are on.
  if (bpm) for (const song of site.songs.filter((s) => s.b === bpm || stepsFor(s.b)?.steps === bpm).slice(0, limit)) add(songHit(song, site), 2);

  const groups = [...found].sort((a, b) => b[1].score - a[1].score).map(([kind, { hits }]) => ({ kind, hits }));
  const partial = site.whole ? undefined : true;
  const guess = partly || (!sure.length && isGuess(site.index, rest));
  if (groups.length) return { groups, partial, note: gap?.note ?? (guess ? `No exact match for “${query}”. These are the closest.` : null) };
  return { groups: [{ kind: "tool", hits: START_HERE.slice(0, Math.max(4, limit)) }], partial, note: gap?.note ?? `Nothing matches “${query}”. One of these might help.` };
}

const songHit = (song: LibSong, site: Site): SearchHit => {
  const { kind, title, sub, href, image } = songEntry(song, site.artists);
  return { kind, title, sub, href, image };
};
