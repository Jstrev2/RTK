// Water a scoop, where the catalog doesn't hold it. Tailwind: 2 scoops in 24 oz
// (tailwindnutrition.com/blogs/tw/how-to-mix). UCAN: 8 to 12 oz a scoop (ucan.co).
const WATER_ML: Record<string, number> = {
  "tailwind-endurance-fuel": 355,
  "tailwind-endurance-fuel-caffeinated": 355,
  "ucan-energy-drink-mix": 355
};

const OZ_ML = 29.57;

/** Water one serving of a drink mix goes in, read from "12 fl oz", "500 ml water" or "12 to 16 oz water" (the larger). */
export const waterMlFor = (key: string, servingSize?: string | null, notes?: string | null) => {
  const text = `${servingSize ?? ""} ${notes ?? ""}`;
  const match =
    /mixed in (?:\d+ to )?(\d+)\s*(ml|fl oz|oz)/i.exec(text) ??
    /(?:\d+ to )?(\d+)\s*(ml|fl oz|oz)(?: or more)?(?: of)? water/i.exec(text);
  if (!match) return WATER_ML[key];
  return Math.round(Number(match[1]) * (match[2].toLowerCase() === "ml" ? 1 : OZ_ML));
};
