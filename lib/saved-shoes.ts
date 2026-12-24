"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { dropSaved, listSaved, putSaved } from "@/lib/saved-items";

/*
 * Saved shoes. They need no account: signed out they stay in this browser,
 * signed in they go to the account. Shoes saved in the browser are never sent
 * to an account by themselves, because the computer may be shared. The runner
 * presses a button on the account page for that.
 */

export type SavedShoe = { id: string; name: string };

const KEY = "rtk-saved-shoes-v1";
/** Tells other parts of the same page. Other tabs get the browser's own storage event. */
const CHANGED = "rtk-saved-shoes";
const MOST = 100;

const valid = (shoe: SavedShoe) =>
  typeof shoe?.id === "string" && /^[a-z0-9-]{2,90}$/.test(shoe.id) && typeof shoe.name === "string" && shoe.name.length <= 120;

function readDevice(): SavedShoe[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter(valid).map(({ id, name }) => ({ id, name })) : [];
  } catch {
    return [];
  }
}

function writeDevice(list: SavedShoe[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MOST)));
    window.dispatchEvent(new Event(CHANGED));
    return true;
  } catch {
    return false;
  }
}

const without = (list: SavedShoe[], id: string) => list.filter((shoe) => shoe.id !== id);

export function useSavedShoes() {
  const { user } = useAuth();
  const [device, setDevice] = useState<SavedShoe[]>([]);
  const [account, setAccount] = useState<SavedShoe[]>([]);

  // A layout effect, so a page opened on "your saved shoes" never shows an empty list first.
  useLayoutEffect(() => {
    const load = () => setDevice(readDevice());
    load();
    window.addEventListener(CHANGED, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(CHANGED, load);
      window.removeEventListener("storage", load);
    };
  }, []);

  useEffect(() => {
    setAccount([]);
    if (!user) return;
    let live = true;
    void listSaved(user.id, "shoe").then((rows) => {
      if (live && rows) setAccount(rows.map((row) => ({ id: row.item_id, name: row.label ?? row.item_id })).filter(valid));
    });
    return () => {
      live = false;
    };
  }, [user]);

  const list = useMemo(() => {
    const have = new Set(account.map((shoe) => shoe.id));
    return [...account, ...device.filter((shoe) => !have.has(shoe.id))];
  }, [account, device]);

  /** Saves the shoe. Says where it went, or null when nothing would take it. */
  const save = useCallback(
    async (shoe: SavedShoe): Promise<"account" | "device" | null> => {
      if (user && (await putSaved(user.id, "shoe", shoe.id, shoe.name))) {
        setAccount((now) => [shoe, ...without(now, shoe.id)]);
        return "account";
      }
      return writeDevice([shoe, ...without(readDevice(), shoe.id)]) ? "device" : null;
    },
    [user]
  );

  /** Removes it from this browser and the account. False when the account didn't answer. */
  const remove = useCallback(
    async (id: string) => {
      if (user && account.some((shoe) => shoe.id === id)) {
        if (!(await dropSaved(user.id, "shoe", id))) return false;
        setAccount((now) => without(now, id));
      }
      if (readDevice().some((shoe) => shoe.id === id)) writeDevice(without(readDevice(), id));
      return true;
    },
    [user, account]
  );

  /** Puts this browser's shoes in the account. Only a press of a button does this. */
  const claim = useCallback(async () => {
    if (!user) return false;
    for (const shoe of readDevice()) {
      if (!(await putSaved(user.id, "shoe", shoe.id, shoe.name))) return false;
      setAccount((now) => [shoe, ...without(now, shoe.id)]);
      writeDevice(without(readDevice(), shoe.id));
    }
    return true;
  }, [user]);

  return { list, device, save, remove, claim, signedIn: Boolean(user) };
}
