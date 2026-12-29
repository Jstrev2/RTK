/** Always in sight on the drawing and in the 3D view, so nobody takes either for a scan. The rest is under "What is to scale". */
export const CUE = ["Listed heights to scale.", "The inside is our drawing."];
/** What the drawing and the 3D view both say about what can be measured on them. */
export const TO_SCALE = "Heel and forefoot are how thick the sole is, from the bottom of the outsole to where your foot sits. Drop is the difference. All three are to scale.";
const OUR_DRAWING = {
  plate: "The width and everything inside, including the path of the plate, are our drawing, not a measurement.",
  block: "The width and everything inside are our drawing, not a measurement.",
  two: "The width and everything inside are our drawing, not a measurement. The two foams are drawn as one piece."
};
export function drawnAs({ id, shape, twoFoams, component }: { id: string; shape: { plate?: boolean }; twoFoams: boolean; component?: string }) {
  const detail = component ? ` The midsole includes ${component}. Its shape is simplified.` : "";
  const surface = id.startsWith("nike-alphafly-") ? " The forefoot air units are shown on the surface only."
    : id.startsWith("on-cloud") || id === "puma-fast-r-nitro-elite-3" ? " The recesses in the sole are illustrated on the surface." : "";
  return OUR_DRAWING[shape.plate ? "plate" : twoFoams ? "two" : "block"] + detail + surface;
}
