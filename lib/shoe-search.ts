import { modelName, rankPopularity, versionFamily, type ShoeCard } from "./shoe-card";

/**
 * Reads what a runner types in the /shoes search box: "hoka running shoes",
 * "women's ghost 18", "new balance 1080 wide", "gost 18", "clifton 9".
 * Brand and model words match names, trait words ("stability", "zero drop")
 * work as filters, and `notes` says in plain words what was read or left out.
 * scripts/check-shoe-finder.cjs holds a table of phrases and their answers.
 */

/** Light enough to count as fast whatever the shoe is made for. */
export const FAST_OZ = 8.5;

export const isLight = (shoe: ShoeCard) => shoe.weight !== null && shoe.weight > 0 && shoe.weight <= FAST_OZ;
export const isFast = (shoe: ShoeCard) => shoe.uses.includes("speed_work") || shoe.uses.includes("race_day") || isLight(shoe);
export const hasRoomyToes = (shoe: ShoeCard) => shoe.toeBox === "wide" || shoe.toeBox === "extra_wide";
export const isStability = (shoe: ShoeCard) => shoe.support === "moderate" || shoe.support === "motion_control";

/** Plain words, numbers apart from letters: "880v15" is 880 15, "women's" is women. */
export const shoeWords = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2019](s\b)?/g, "")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bv (?=\d)/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

type Name = { words: string[]; joined: string };
const names = new WeakMap<ShoeCard, Name>();
const nameOf = (shoe: ShoeCard): Name => {
  let name = names.get(shoe);
  if (!name) {
    const words = shoeWords(`${shoe.brand} ${modelName(shoe)}`);
    name = { words, joined: words.join("") };
    names.set(shoe, name);
  }
  return name;
};

const isNumber = (word: string) => /^\d+$/.test(word);

/** Numbers match whole, short words only the start of a word, and "on" only the brand. */
const matchesWord = (shoe: ShoeCard, word: string) => {
  const { words, joined } = nameOf(shoe);
  if (isNumber(word) || word === "on") return words.includes(word);
  if (word.length <= 3) return words.some((part) => part.startsWith(word));
  return joined.includes(word);
};

export const matchesShoe = (shoe: ShoeCard, words: string[]) => words.every((word) => matchesWord(shoe, word));

const words = (text: string) => new Set(text.split(" "));

const FILLER = words(
  "a an and any are best buy by for foot feet from good great i in is me model models my new newest of on or pair " +
    "pavement road roads run runner runners running runs shoe shoes size sizes sneaker sneakers the to top trainer trainers " +
    "version versions what which with men man mens women woman womens ladies unisex"
);
const SHOES = words("shoe shoes sneaker sneakers");
const TRAIL = words("trail trails hiking speedgoat peregrine cascadia speedcross caldera trabuco hierro");
const WATERPROOF = words("gtx gore tex goretex waterproof");

/** Other ways runners write a brand. The names themselves come from the catalog. */
const BRAND_ALIASES: [string, string][] = [
  ["nb", "New Balance"],
  ["newbalance", "New Balance"],
  ["hoka one one", "Hoka"],
  ["topo", "Topo Athletic"],
  ["ua", "Under Armour"]
];

/** `width`: about wide sizes, which we have only checked for some shoes. */
type Trait = { says: string; test: (shoe: ShoeCard) => boolean; width?: boolean };

const usedFor = (id: string, says: string): Trait => ({ says, test: (shoe) => shoe.uses.includes(id) });

// Longest phrase first where one starts another: "wide toe box" before "wide".
const TRAITS: { phrases: string; trait: Trait }[] = [
  { phrases: "wide toe box|wide toebox|roomy toe box|toe box|toebox|toe room|roomy", trait: { says: "a toe box we rate wide", test: hasRoomyToes } },
  { phrases: "wide width|wide widths|wide sizes|2 e|4 e", trait: { says: "wide sizes we have found", test: (shoe) => Boolean(shoe.wideOption), width: true } },
  {
    phrases: "extra wide|wide",
    trait: { says: "wide sizes we have found or a toe box we rate wide", test: (shoe) => Boolean(shoe.wideOption) || hasRoomyToes(shoe), width: true }
  },
  { phrases: "motion control|stability|stable", trait: { says: "stability", test: isStability } },
  {
    phrases: "support|supportive|overpronation|overpronator|overpronators|pronation|flat feet",
    trait: { says: "light support or more", test: (shoe) => shoe.support !== "neutral" }
  },
  { phrases: "neutral", trait: { says: "neutral", test: (shoe) => shoe.support === "neutral" } },
  {
    phrases:
      "max cushion|max cushioned|max cushioning|maximum cushion|high cushion|most cushioned|maximalist|cushioned|cushioning|cushion|softest|soft|plush",
    trait: { says: "max cushion", test: (shoe) => shoe.cushion === "maximum" }
  },
  { phrases: "zero drop|0 mm drop|0 drop|zero", trait: { says: "zero drop", test: (shoe) => shoe.drop === 0 } },
  { phrases: "cheap|cheapest|budget|affordable", trait: { says: "$100 or less", test: (shoe) => shoe.price > 0 && shoe.price <= 100 } },
  { phrases: "low drop", trait: { says: "a drop of 4 mm or less", test: (shoe) => shoe.drop !== null && shoe.drop <= 4 } },
  { phrases: "race day|racing|race|half marathon|marathon|5 k|10 k", trait: usedFor("race_day", "race day") },
  { phrases: "daily trainer|daily trainers|daily|everyday", trait: usedFor("daily_trainer", "daily miles") },
  { phrases: "long run|long runs|long distance", trait: usedFor("long_run", "long runs") },
  { phrases: "speed work|speedwork|speed|tempo|intervals", trait: usedFor("speed_work", "speed work") },
  { phrases: "recovery|easy", trait: usedFor("recovery_runs", "easy days") },
  { phrases: "lightweight|lightest|light", trait: { says: `${FAST_OZ} oz or less`, test: isLight } },
  { phrases: "fastest|fast", trait: { says: `made for speed or racing, or ${FAST_OZ} oz or less`, test: isFast } }
];
const PHRASES = TRAITS.flatMap(({ phrases, trait }) => phrases.split("|").map((phrase) => ({ words: phrase.split(" "), trait }))).sort(
  (a, b) => b.words.length - a.words.length
);
const TRAIT_WORDS = new Set(PHRASES.flatMap((phrase) => phrase.words));

/** One letter added, missing, changed or swapped with its neighbor. */
const oneSlip = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i);
  const y = b.slice(i);
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
};

const list = (items: string[]) => [...new Set(items)].join(", ");

export type ShoeSearch = {
  shoes: ShoeCard[];
  /** What the search read, changed or left out. Empty for a plain name search. */
  notes: string[];
  /** The shoe to put first: the current version of one we don't carry. */
  lead?: string;
};

function readOne(shoes: ShoeCard[], text: string): ShoeSearch {
  const notes: string[] = [];
  const tests: Trait[] = [];
  // Numbers with a unit come out first: "under 8 oz" is not a price and "10 mm drop" is not a Clifton 10.
  const read = (pattern: RegExp, trait: (n: number, unit: string) => Trait) => {
    text = text.replace(pattern, (_, n: string, unit: unknown) => {
      // Without a unit group in the pattern, this is the match's position.
      tests.push(trait(Number(n), typeof unit === "string" ? unit.toLowerCase() : ""));
      return " ";
    });
  };
  read(/\b(?:under|below|less than)\s+(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/gi, (n) => ({
    says: `under ${n} oz in men\u2019s`,
    test: (shoe) => shoe.weight !== null && shoe.weight > 0 && shoe.weight < n
  }));
  read(/\b([1-9]\d?)\s*-?\s*mm(?:\s+(?:heel\s+)?(drop|stack))?\b/gi, (n, unit) =>
    unit === "stack" || (!unit && n > 14)
      ? { says: `a ${n} mm heel stack`, test: (shoe) => shoe.stack !== null && Math.abs(shoe.stack - n) <= 0.5 }
      : { says: `a ${n} mm drop`, test: (shoe) => shoe.drop !== null && Math.abs(shoe.drop - n) <= 0.5 }
  );
  let left = shoeWords(text.replace(/\bsizes?\s+\d+(\.5)?\b/gi, " "));
  if (!left.length && !tests.length) return { shoes, notes };

  const inCatalog = (word: string) => shoes.some((shoe) => matchesWord(shoe, word));
  const understood = (word: string) =>
    word.length < 4 || isNumber(word) || FILLER.has(word) || TRAIL.has(word) || WATERPROOF.has(word) || TRAIT_WORDS.has(word) ||
    BRAND_ALIASES.some(([alias]) => alias.split(" ").includes(word)) || inCatalog(word);

  // Half-typed trait words, plurals, then one-letter slips. The best-known shoe wins a tie.
  let slipped = false;
  left = left.map((word, i) => {
    if (understood(word)) return word;
    const begun = i === left.length - 1 ? [...TRAIT_WORDS].find((trait) => trait.startsWith(word)) : undefined;
    if (begun) return begun;
    const single = word.slice(0, -1);
    if (word.endsWith("s") && (TRAIT_WORDS.has(single) || inCatalog(single))) return single;
    const near =
      [...shoes]
        .sort((a, b) => rankPopularity(b) - rankPopularity(a))
        .flatMap((shoe) => nameOf(shoe).words)
        .find((part) => part.length > 3 && oneSlip(word, part)) ??
      [...TRAIT_WORDS, ...TRAIL].find((part) => part.length > 4 && oneSlip(word, part));
    if (near) slipped = true;
    return near ?? word;
  });
  if (slipped) notes.push(`Showing results for \u201c${left.join(" ")}\u201d.`);

  const without = (set: Set<string>) => left.filter((word) => !set.has(word));
  const take = (phrase: string[]) => {
    const at = left.findIndex((_, i) => phrase.every((word, k) => left[i + k] === word));
    if (at >= 0) left = [...left.slice(0, at), ...left.slice(at + phrase.length)];
    return at >= 0;
  };

  // A width, a price limit and a year are never part of a shoe's name.
  for (const width of [["2", "e"], ["4", "e"]]) if (take(width)) tests.push(PHRASES.find(({ words }) => words.join() === width.join())!.trait);
  const cap = left.findIndex((word, i) => (word === "under" || word === "below") && isNumber(left[i + 1] ?? ""));
  if (cap >= 0) {
    const max = Number(left[cap + 1]);
    tests.push({ says: `$${max} or less`, test: (shoe) => shoe.price > 0 && shoe.price <= max });
    left.splice(cap, 2);
  }
  left = left.filter((word) => !/^20[23]\d$/.test(word));

  const trail = left.some((word) => TRAIL.has(word));
  if (trail) {
    left = without(TRAIL).filter((word) => !isNumber(word));
    notes.push("We only list road running shoes, so there are no trail shoes here.");
  }
  if (left.some((word) => WATERPROOF.has(word))) {
    left = without(WATERPROOF);
    notes.push("We list the standard version of each shoe, not the waterproof (GTX) one.");
  }

  // "On" is a brand, unless another one is named or it reads as a plain word.
  const plainOn = /\bon (a|the|sale|roads?|pavement|treadmill)\b/.test(left.join(" "));
  const brands: string[] = [];
  const spelled: [string, string][] = [...new Set(shoes.map((shoe) => shoe.brand))].map((brand) => [shoeWords(brand).join(" "), brand]);
  for (const [spelling, brand] of [...spelled, ...BRAND_ALIASES].sort((a, b) => b[0].length - a[0].length)) {
    if (brand === "On" && (plainOn || brands.length)) continue;
    if (take(spelling.split(" "))) brands.push(brand);
  }
  // "Shoes" is what everyone is looking for, not Xero Shoes, and "new shoes" isn't New Balance.
  if (without(SHOES).length < left.length) {
    left = without(SHOES);
    if (left.every((word) => FILLER.has(word))) left = [];
  }
  const inBrand = brands.length ? shoes.filter((shoe) => brands.includes(shoe.brand)) : shoes;
  const named = (list: string[]) => inBrand.filter((shoe) => matchesShoe(shoe, list));
  const isNameWord = (word: string) => inBrand.some((shoe) => nameOf(shoe).words.includes(word));
  const pull = (every: boolean) => {
    for (const phrase of PHRASES)
      if ((every || phrase.words.some((word) => !isNameWord(word))) && take(phrase.words)) tests.push(phrase.trait);
  };

  // "max cushion" and "daily trainer" with no brand mean the kind of shoe, even
  // though Skechers sells a Max Cushioning and Atreyu a Daily Trainer.
  const kindOnly = () => {
    const [words, count] = [left, tests.length];
    if (!brands.length) pull(true);
    if (tests.length > count && left.every((word) => FILLER.has(word))) return true;
    left = words;
    tests.length = count;
    return false;
  };

  // Otherwise the words as a name first ("Run Swift", "Endorphin Speed"). Then read
  // filters out of them and drop filler, starting with words in no shoe's name.
  let lead: string | undefined;
  let hits: ShoeCard[];
  if (kindOnly()) {
    left = [];
    hits = shoes;
  } else hits = named(left);
  if (!hits.length) {
    pull(false);
    left = left.filter((word) => !FILLER.has(word) || isNameWord(word));
    if (left.every((word) => FILLER.has(word))) left = [];
    hits = named(left);
  }

  // A version we don't carry: show the line it belongs to and name the newest.
  const at = left.map(isNumber).lastIndexOf(true);
  if (!hits.length && at > 0) {
    const asked = left[at];
    const line = left.filter((_, i) => i !== at);
    const found = named(line);
    const typing = at === left.length - 1 ? found.filter((shoe) => nameOf(shoe).words.some((word) => isNumber(word) && word.startsWith(asked))) : [];
    const families = new Map<string, ShoeCard[]>();
    for (const shoe of found) {
      const key = `${shoe.brand} ${versionFamily(shoe.name)}`;
      families.set(key, [...(families.get(key) ?? []), shoe]);
    }
    const family = families.size === 1 ? found : [...families].find(([key]) => shoeWords(key).pop() === line[line.length - 1])?.[1];
    if (typing.length) hits = typing;
    else if (family) {
      const newest = [...family].sort((a, b) => Number(a.superseded) - Number(b.superseded) || (b.released ?? "").localeCompare(a.released ?? ""))[0];
      const name = modelName(newest);
      notes.push(`We don\u2019t have the ${name.replace(/\d+(?!.*\d)/, asked)}. The newest one here is the ${name}.`);
      lead = newest.id;
      hits = family;
    } else if (found.length) {
      notes.push(`We don\u2019t have a version ${asked} of that. These are the ones we list.`);
      hits = found;
    }
  }
  if (!hits.length) {
    pull(true);
    left = without(FILLER);
    hits = named(left);
  }
  if (!hits.length) {
    // Part of it was understood: say which part wasn't, and show the rest.
    const unknown = left.filter((word) => !inBrand.some((shoe) => matchesWord(shoe, word)));
    const rest = left.filter((word) => !unknown.includes(word));
    if (unknown.length && (rest.length || brands.length || tests.length)) {
      hits = named(rest);
      if (hits.length) notes.push(`Nothing here matches \u201c${unknown.join(" ")}\u201d, so these match the rest of your search.`);
      left = rest;
    }
  }
  // Only "trail", or a trail shoe by name: the note is the answer.
  if (trail && !left.length && !brands.length && !tests.length) return { shoes: [], notes };

  if (tests.length && hits.length) {
    const passing = hits.filter((shoe) => tests.every(({ test }) => test(shoe)));
    const width = tests.some((trait) => trait.width);
    if (passing.length) {
      notes.push(`Showing: ${list([...brands, ...tests.map(({ says }) => says)])}.${width ? " Other shoes may come in wide too." : ""}`);
    } else if (left.length) {
      // The runner named a shoe: show it, and be clear about the rest.
      notes.push(
        width && tests.length === 1
          ? "We haven\u2019t found wide sizes for these. The store\u2019s size list will show what it has."
          : `None of these is listed as ${list(tests.map(({ says }) => says))}, so they match the name only.`
      );
      return { shoes: hits, notes, lead };
    }
    hits = passing;
  }
  return { shoes: hits, notes, lead };
}

/** Reads a search. "ghost 18 vs clifton 11" is two searches shown together. */
export function searchShoes(shoes: ShoeCard[], text: string): ShoeSearch {
  const sides = text.split(/\s+(?:vs\.?|versus|or)\s+/i).filter((side) => side.trim());
  if (sides.length < 2) return readOne(shoes, text);
  const read = sides.map((side) => readOne(shoes, side));
  const found = new Set(read.flatMap((side) => side.shoes));
  // "nike or hoka stability": the note belongs to one side, so it says which.
  const notes = read.flatMap((side, i) => side.notes.map((note) => note.replace(/^Showing: /, `For \u201c${sides[i].trim()}\u201d: `)));
  return { shoes: shoes.filter((shoe) => found.has(shoe)), notes: [...new Set(notes)] };
}
