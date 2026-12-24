"use client";

import { useEffect, useState } from "react";

/*
 * The runner's own step rate, remembered in this browser. Set it once (from
 * a watch, by tapping along, or from a pace) and every /music page and the
 * Music Finder measure songs against it.
 */

export type StrideSource = "watch" | "tap" | "pace";
export type MyStride = { steps: number; source: StrideSource };

const KEY = "rtk-my-stride";
const EVENT = "rtk-my-stride";

export const readStride = (): MyStride | null => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as MyStride | null;
    return value && Number.isInteger(value.steps) && value.steps >= 130 && value.steps <= 210 && ["watch", "tap", "pace"].includes(value.source) ? value : null;
  } catch {
    return null;
  }
};

export const saveStride = (stride: MyStride | null) => {
  try {
    if (stride) localStorage.setItem(KEY, JSON.stringify(stride));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event(EVENT));
};

/** The saved stride, kept in step across components and tabs. Null until mounted. */
export function useMyStride(): [MyStride | null, (value: MyStride | null) => void] {
  const [stride, setStride] = useState<MyStride | null>(null);
  useEffect(() => {
    const sync = () => setStride(readStride());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [stride, saveStride];
}
