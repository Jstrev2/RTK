"use client";

import { useState } from "react";
import Link from "next/link";
import { useSavedShoes } from "@/lib/saved-shoes";

/**
 * Shoes saved in this browser without an account, on the account page.
 * Signed in, one button moves them to the account. Nothing moves by itself.
 */
export default function DeviceShoes({ onMoved }: { onMoved?: () => void }) {
  const { device, claim, remove, signedIn } = useSavedShoes();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  if (!device.length) return null;

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <div className="stack">
        <strong>Shoes saved in this browser</strong>
        <ul className="list">
          {device.map((shoe) => (
            <li key={shoe.id} className="card card-outline">
              <Link href={`/shoes/${shoe.id}`} prefetch={false}>{shoe.name}</Link>{" "}
              <button type="button" className="text-button" aria-label={`Remove ${shoe.name}`} onClick={() => void remove(shoe.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        {signedIn ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={state === "busy"}
            onClick={async () => {
              setState("busy");
              const moved = await claim();
              setState(moved ? "idle" : "failed");
              onMoved?.();
            }}
          >
            Add {device.length === 1 ? "it" : `all ${device.length}`} to my account
          </button>
        ) : (
          <p className="brand-sub">They stay on this device. An account keeps them on every device you sign in on.</p>
        )}
        {state === "failed" ? <p role="status">Your account didn&apos;t answer. The rest are still saved here.</p> : null}
      </div>
    </div>
  );
}
