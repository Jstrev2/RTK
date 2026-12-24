/*
 * Word matching for site search. Pure: no database, no site data.
 *
 * An index is built once from every page and song (lib/search.ts) and kept.
 * A search looks its words up in it: whole words and word starts, and only when
 * a word is unknown, one or two wrong letters. Every hit gets a score from how
 * much of the search it covers and how much of its own title that is.
 */

export type Kind = "tool" | "shoe" | "song" | "fuel" | "guide";
export type SearchHit = { kind: Kind; title: string; sub: string; href: string; image: string | null };

export type Entry = SearchHit & {
  /** What it is called, when that isn't the title. Any one of these is a perfect match: ["Ghost 18", "Ghost"]. */
  names?: string[];
  /** Other words people use for it: brand, artist, topic. */
  also?: string;
  /** Words from the text of the page. They help, but never carry a hit alone. */
  text?: string;
  /** 0 to 1: how popular it is, to order equal matches. */
  weight?: number;
  /** One of the 20,000 songs, not a page: every word has to match, and its title is no guide to spelling. */
  track?: boolean;
};

/* ---------- Words ---------- */

/** Lower case, no accents, no apostrophes, "&" as "and", letters and numbers apart ("alphafly4", "880v15"). */
export const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`]/g, "")
    .replace(/ø/g, "o")
    .replace(/&/g, " and ")
    // "3:30" stays one word; "gt-2000" becomes two.
    .replace(/(?:[^a-z0-9:]|(?<!\d):|:(?!\d))+/g, " ")
    .replace(/([a-z]{2,})(?=\d)/g, "$1 ")
    .replace(/(\d)(?=v\d)/g, "$1 ")
    .replace(/\bv(\d+)\b/g, "$1")
    .trim();

/** "shoes" and "shoe" are one word. Applied to both sides, so it only has to be consistent. */
const stem = (word: string) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);
const wordsOf = (text: string) => fold(text).split(" ").filter(Boolean).map(stem);

/** Words that say little on their own. They break ties and are otherwise ignored. */
const FILLER = new Set(
  ("a an the for to of in on at by and or be is are am was do does did can could should would will i im my me we you your it its if as " +
    "with from that this these there what whats which who how when where why need want get some any so just really good best top right much many " +
    "long often fast use using men man mens women woman womens ladies size around about during while help please find show new into than then year old").split(" ").map(stem)
);
export const isFiller = (word: string) => FILLER.has(word);

/** Other names for the same thing, checked before spelling. */
const SAME = new Map<string, string[]>(
  Object.entries({
    nb: "new balance", ua: "under armour", bq: "boston qualifying", hm: "half marathon", peg: "pegasus", sneakers: "shoes", trainers: "shoes",
    footwear: "shoes", wash: "clean", washing: "clean", earbuds: "headphones", airpods: "headphones", earphones: "headphones",
    plated: "plate", newbie: "beginners", starting: "start", replace: "last", replacing: "last", numb: "lace", numbness: "lace",
    heavy: "heavier", overweight: "heavier", spm: "cadence", electrolites: "electrolytes", carbo: "carbs", tunes: "songs", track: "songs", loading: "night before"
  }).map(([from, to]): [string, string[]] => [stem(from), to.split(" ").map(stem)])
);

/** The first 80 characters. By whole characters, because half an emoji can't go in a link. */
export const cutQuery = (text: string) => Array.from(text).slice(0, 80).join("").trim();

/** Wrong letters between two words, counting a swap of neighbours as one. Stops counting past `max`. */
export function typos(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j += 1) {
      let cost = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, before[j - 2] + 1);
      row.push(cost);
      least = Math.min(least, cost);
    }
    if (least > max) return max + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

/* ---------- The index ---------- */

type Field = 0 | 1 | 2;
/** How much a match counts in the title, in its other names, and in its text. */
const FIELD = [1, 0.8, 0.35];

type Kept = { entry: Entry; names: string[][] };

export type Index = {
  kept: Kept[];
  /** word -> where it is, as entry number * 3 + field */
  places: Map<string, number[]>;
  /** Every word, sorted, to find the ones that start with what was typed. */
  words: string[];
  /** Words worth fixing a spelling to: everything but song titles. */
  spell: string[];
  known: Set<string>;
};

/** The part of a title that names the thing: before a colon, comma or question mark, without "(2004 Remaster)" or "- Live". */
const namesOf = (entry: Entry) =>
  entry.names ?? [entry.track ? entry.title.replace(/\s*[([].*$/, "").replace(/\s+-\s.*$/, "") || entry.title : entry.title.split(/: |\? |, /)[0]];

export function makeIndex(entries: Entry[]): Index {
  const places = new Map<string, number[]>();
  const known = new Set<string>();
  const kept = entries.map((entry, n) => {
    [[entry.title, ...(entry.names ?? [])].join(" "), entry.also, entry.text].forEach((text, field) => {
      if (!text) return;
      for (const word of new Set(wordsOf(text))) {
        if (!entry.track && field < 2) known.add(word);
        const list = places.get(word);
        if (list) list.push(n * 3 + field);
        else places.set(word, [n * 3 + field]);
      }
    });
    const names = namesOf(entry).map((name) => {
      const own = [...new Set(wordsOf(name))], main = own.filter((w) => !isFiller(w));
      // "Headphones On" is not a song called "Headphones".
      return main.length && !entry.track ? main : own;
    });
    return { entry, names };
  });
  const spell = [...known].filter((word) => word.length > 3 && !/\d/.test(word));
  return { kept, places, words: [...places.keys()].sort(), spell, known };
}

/** Index words that start with this, shortest first. */
function starting(words: string[], start: string, limit = 60) {
  let low = 0, high = words.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (words[mid] < start) low = mid + 1;
    else high = mid;
  }
  const out: string[] = [];
  for (let i = low; i < words.length && words[i].startsWith(start) && out.length < 400; i += 1) if (words[i] !== start) out.push(words[i]);
  return out.sort((a, b) => a.length - b.length).slice(0, limit);
}

/** The index words one typed word stands for, each with how sure we are (0 to 1). */
export function readings(index: Index, word: string): Map<string, number> {
  const out = new Map<string, number>();
  const add = (w: string, sure: number) => index.places.has(w) && sure > (out.get(w) ?? 0) && out.set(w, sure);
  add(word, 1);
  if (/^\d/.test(word)) return out;
  if (word.length > 1) for (const w of starting(index.words, word)) add(w, 0.6 + 0.35 * (word.length / w.length));
  if (index.known.has(word) || [...out.keys()].some((w) => index.known.has(w)) || word.length < 4) return out;
  const allowed = word.length > 7 ? 2 : 1;
  let best = allowed + 1;
  const near: [string, number][] = [];
  for (const w of index.spell) {
    const wrong = typos(word, w, allowed);
    if (wrong > allowed) continue;
    near.push([w, wrong]);
    best = Math.min(best, wrong);
  }
  for (const [w, wrong] of near) if (wrong === best) add(w, (wrong === 1 ? 0.72 : 0.55) + (w[0] === word[0] ? 0.05 : 0));
  return out;
}

/** A word of the search is in nothing we have, whole or as a start, so any hit for it is a guess at the spelling. */
export const isGuess = (index: Index, query: string) =>
  searchWords(index, query).some(([word]) => word.length > 3 && !/^\d/.test(word) && !isFiller(word) && !SAME.has(word) && !index.places.has(word) && !starting(index.words, word, 1).length);

/** Search words ready to look up: folded, other names added, "alpha fly" joined and "freshfoam" split when that makes a known word. */
export function searchWords(index: Index, query: string): string[][] {
  const raw = wordsOf(query).slice(0, 16);
  const out: string[][] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const word = raw[i], joined = i + 1 < raw.length && !/\d/.test(word + raw[i + 1]) ? stem(word + raw[i + 1]) : "";
    if (joined.length > 5 && !isFiller(word) && index.known.has(joined)) {
      out.push([joined]);
      i += 1;
      continue;
    }
    const same = SAME.get(word);
    if (same) {
      out.push([word, ...same]);
      continue;
    }
    if (word.length > 6 && !index.places.has(word) && !starting(index.words, word, 1).length) {
      const at = Array.from({ length: word.length - 5 }, (_, k) => k + 3).find((k) => index.known.has(word.slice(0, k)) && index.known.has(stem(word.slice(k))));
      if (at) {
        out.push([word.slice(0, at)], [stem(word.slice(at))]);
        continue;
      }
    }
    out.push([word]);
  }
  return out;
}

/** `cover`: how much of the search it matches. `fit`: how much of its own name was asked for. */
export type Scored = { hit: SearchHit; score: number; cover: number; fit: number };

export type Lean = Partial<Record<Kind, number>>;

/**
 * Hits for a search, best first. A score of 1 is a perfect match. `lean` nudges
 * a kind up when the search names it ("songs", "gels"). A song title comes
 * second to a page with the same name unless the search is about music. `loose`
 * takes pages that match only part of the search, for when nothing matches it all.
 * `songs: false` leaves single songs out.
 */
export function rank(index: Index, query: string, lean: Lean = {}, { skipFiller = false, loose = false, songs = true } = {}): Scored[] {
  const words = searchWords(index, query);
  if (!words.length || (skipFiller && words.every((options) => isFiller(options[0])))) return [];
  const total = index.kept.length;
  const meaning = words.map((options) => !isFiller(options[0]));
  const only = !meaning.some(Boolean);

  const sums = new Map<number, { got: number; all: number; hits: Set<string>; song: number }>();
  let possible = 0, needed = 0;
  words.forEach((options, i) => {
    const read = new Map<string, number>();
    // Every word of another name has to be there ("nb" is "new" and "balance"), so each counts for its share.
    const share = options.length > 1 ? options.slice(1) : options;
    for (const option of options) {
      const own = option === options[0] ? 1 : 0.9 / share.length;
      for (const [w, sure] of readings(index, option)) if (option === options[0] || sure === 1) read.set(w, Math.max(read.get(w) ?? 0, sure * own));
    }
    const best = new Map<number, { q: number; w: string[] }>();
    for (const [w, sure] of read)
      for (const place of index.places.get(w)!) {
        const n = Math.floor(place / 3), q = sure * FIELD[(place % 3) as Field];
        const have = best.get(n);
        if (!have) best.set(n, { q, w: [w] });
        else {
          // The words of another name add up; readings of one word don't.
          have.q = options.length > 1 && !have.w.includes(w) ? Math.min(1, have.q + q) : Math.max(have.q, q);
          have.w.push(w);
        }
      }
    // Rare words say more. Filler says almost nothing.
    const rare = Math.log(1 + total / (1 + best.size));
    const weigh = meaning[i] || only ? Math.max(1, rare) : 0.25;
    possible += weigh;
    if (meaning[i] || only) needed += 1;
    for (const [n, { q, w }] of best) {
      const sum = sums.get(n) ?? { got: 0, all: 0, hits: new Set<string>(), song: 0 };
      sum.got += weigh * q;
      sum.song += 1;
      if (meaning[i] || only) sum.all += 1;
      for (const x of w) sum.hits.add(x);
      sums.set(n, sum);
    }
  });

  const out: Scored[] = [];
  for (const [n, sum] of sums) {
    const { entry, names } = index.kept[n];
    const cover = sum.got / possible;
    const fit = Math.max(...names.map((name) => name.filter((w) => sum.hits.has(w)).length / name.length));
    if (entry.track && (sum.all < needed || sum.song < words.length * 0.75)) continue;
    if (sum.all < needed && cover < (loose ? 0.2 : 0.5)) continue;
    if (entry.track && (loose || !songs)) continue;
    // "kids shoes" is not Kid Cudi.
    if (entry.kind === "song" && sum.all < needed && (!loose || (lean.song ?? 1) < 1)) continue;
    const score = cover * (0.62 + 0.26 * fit + 0.12 * (entry.weight ?? 0.5)) * (lean[entry.kind] ?? 1) * (entry.track && !lean.song ? 0.9 : 1);
    out.push({ hit: { kind: entry.kind, title: entry.title, sub: entry.sub, href: entry.href, image: entry.image }, score, cover, fit });
  }
  return out.sort((a, b) => b.score - a.score || a.hit.title.localeCompare(b.hit.title));
}
