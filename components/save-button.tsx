"use client";

import { useState } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { useSavedShoes, type SavedShoe } from "@/lib/saved-shoes";

/** Save on a shoe page. Works without an account (lib/saved-shoes.ts). */
export default function SaveButton({ id, name }: SavedShoe) {
  const { list, save, remove, signedIn } = useSavedShoes();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const saved = list.some((shoe) => shoe.id === id);

  const toggle = async () => {
    setBusy(true);
    if (saved) {
      setMessage((await remove(id)) ? "" : "Your account didn’t answer. Try again in a moment.");
    } else {
      const where = await save({ id, name });
      if (where) trackEvent("shoe_saved");
      setMessage(
        where === null
          ? "This browser can’t keep shoes. Sign in to save them."
          : where === "device" && signedIn
            ? "Your account didn’t answer, so it’s saved in this browser."
            : ""
      );
    }
    setBusy(false);
  };

  return (
    <>
      <button type="button" className={`btn btn-sm ${saved ? "" : "btn-ghost"}`} aria-pressed={saved} disabled={busy} onClick={toggle}>
        {saved ? "Saved ✓" : "Save"}
      </button>
      {saved ? (
        <Link className="text-link" href="/shoes?saved=1" prefetch={false}>
          Your saved shoes ({list.length})
        </Link>
      ) : null}
      <span className="save-note" role="status">{message}</span>
    </>
  );
}
