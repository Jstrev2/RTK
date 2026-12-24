/** Finding a shoe by its name, for the two boxes on /shoes/compare. */

export type NamedShoe = { id: string; name: string };

const SHOWN = 8;

/** Letters and numbers apart, in names and in what's typed: "880v15", "880 v15" and "880 V 15" are the same. */
export const plainName = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9. ]+/g, " ")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

/** The first eight shoes where every word typed starts a word of the name. A name typed in full comes first. */
export const findByName = <T extends NamedShoe>(shoes: T[], text: string, skip?: string): T[] => {
  const typed = plainName(text);
  const words = typed.split(" ").filter(Boolean);
  const hits = shoes.filter((shoe) => {
    if (shoe.id === skip) return false;
    const name = plainName(shoe.name).split(" ");
    return words.every((word) => name.some((part) => part.startsWith(word)));
  });
  const exact = hits.filter((shoe) => plainName(shoe.name) === typed);
  return [...exact, ...hits.filter((shoe) => !exact.includes(shoe))].slice(0, SHOWN);
};
