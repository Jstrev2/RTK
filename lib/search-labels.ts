import type { Kind } from "./search-match";

/** Kept apart from the matching code, so the header doesn't ship it to the browser. */
export const KIND_LABELS: Record<Kind, string> = { tool: "Tools and charts", shoe: "Shoes", song: "Songs", fuel: "Fuel", guide: "Guides" };
