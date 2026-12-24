"use client";

import { useEffect, useState } from "react";

/*
 * "Clean only", remembered in this browser and shared by the /music pages and
 * the Music Finder. On, it keeps only songs Deezer lists as not explicit
 * (LibSong.x === 0). A song nobody has marked is left out, so the switch
 * never lets through one we simply don't know about.
 */

const KEY = "rtk-music-clean";

const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

const save = (on: boolean) => {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the switch works until the page is left */
  }
  window.dispatchEvent(new CustomEvent(KEY, { detail: on }));
};

/** Off until mounted, then whatever the runner chose last. */
export function useCleanOnly(): [boolean, (on: boolean) => void] {
  const [clean, setClean] = useState(false);
  useEffect(() => {
    const changed = (event: Event) => setClean((event as CustomEvent<boolean>).detail);
    const otherTab = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setClean(read());
    };
    setClean(read());
    window.addEventListener(KEY, changed);
    window.addEventListener("storage", otherTab);
    return () => {
      window.removeEventListener(KEY, changed);
      window.removeEventListener("storage", otherTab);
    };
  }, []);
  return [clean, save];
}
