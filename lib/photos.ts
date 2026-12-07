import credits from "@/lib/photo-credits.json";

/**
 * Running photography in public/photos (Wikimedia Commons, licenses that
 * allow commercial use; credited on /credits). lib/photo-credits.json lists
 * each photo with its alt text and the guide topics it suits; new photos come
 * in through scripts/photos/add.mjs.
 *
 * Each guide keeps the photo it was given: scripts/rundown/check-guides.mjs
 * writes `photo: <key>` into the guide's frontmatter (the topic photo used
 * longest ago, so neighbours on the guide index differ) and the sync stores
 * it in articles.cover_image as /photos/<key>.webp.
 */

export type Photo = { src: string; alt: string; author: string; license: string; source: string; topics: string[] };

type Credit = { file: string; author: string; license: string; source: string; alt: string; topics: string[] };

const ALL: Photo[] = (credits as Credit[]).map((c) => ({
  src: c.file,
  alt: c.alt,
  author: c.author,
  license: c.license,
  source: c.source,
  topics: c.topics
}));

const byKey = (key: string) => ALL.find((p) => p.src === `/photos/${key}.webp`) ?? ALL[0];

export const PHOTOS = {
  home: () => byKey("marathon-overhead"),
  shoes: () => byKey("elite-stride"),
  music: () => byKey("finish-joy"),
  fuel: () => byKey("cup-drink-boston"),
  guides: () => byKey("finish-arch"),
  byKey
};

/** A stable photo for a guide with none stored: from its first tag's photos, varied by slug. */
export function photoForGuide(tags: string[], slug: string): Photo {
  const tag = tags.map((t) => t.toLowerCase()).find((t) => ALL.some((p) => p.topics.includes(t)));
  const pool = tag ? ALL.filter((p) => p.topics.includes(tag)) : ALL;
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/** A guide's own photo (articles.cover_image), or a topic photo if it has none yet. */
export function guidePhoto(guide: { cover_image?: string | null; tags: string[]; slug: string }): Photo {
  const stored = guide.cover_image ? ALL.find((p) => p.src === guide.cover_image) : undefined;
  return stored ?? photoForGuide(guide.tags, guide.slug);
}

export function allPhotos() {
  return ALL;
}
