"use client";

import { useEffect, useRef } from "react";
import { trackEvent } from "./analytics";

// A prefilled result on arrival isn't a completion. Count the first changed
// result that settles, without ever sending the settings to analytics.
export function useToolResult(event: "fuel_plan_built" | "music_mix_built", ready: boolean, valid: boolean, key: string) {
  const initial = useRef<string | null>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (!ready || sent.current) return;
    initial.current ??= key;
    if (!valid || initial.current === key) return;
    const timer = window.setTimeout(() => {
      trackEvent(event);
      sent.current = true;
    }, 650);
    return () => window.clearTimeout(timer);
  }, [event, ready, valid, key]);
}
