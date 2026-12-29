import CutawayArt from "@/components/cutaway-art";
import { CUE } from "@/components/shoe-xray/words";
import { xrayCardModel } from "@/lib/shoe-xray";

/**
 * One shoe cut open, for a promo on another page. Server only: it sends the
 * picture and nothing else, no browser code and no 3D. Nothing at all when the
 * shoe's own page has no X-ray right now, so ask hasXray first and with the
 * same `now` if the space around it has to go too.
 */
export default function XrayPicture({ card, now }: { card: Parameters<typeof xrayCardModel>[0]; now?: number }) {
  const model = xrayCardModel(card, now);
  if (!model) return null;
  return (
    <figure className="xray-figure xray-picture">
      <CutawayArt model={model} />
      <figcaption><small className="xray-cue">{model.profile ? "Illustrative 3D profile. Heights aren?t shown to scale." : CUE.join(" ")}</small></figcaption>
    </figure>
  );
}
