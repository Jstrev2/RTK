"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Tells screen readers a tool's new answer once typing or dragging stops.
 * Silent until the visitor changes something, so opening a page says nothing.
 */
export default function Announce({ text }: { text: string }) {
  const [said, setSaid] = useState("");
  const touched = useRef(false);

  useEffect(() => {
    const touch = () => { touched.current = true; };
    const events = ["input", "change", "click"] as const;
    for (const event of events) document.addEventListener(event, touch, true);
    return () => events.forEach((event) => document.removeEventListener(event, touch, true));
  }, []);

  useEffect(() => {
    if (!touched.current) return;
    const timer = window.setTimeout(() => setSaid(text), 700);
    return () => window.clearTimeout(timer);
  }, [text]);

  return <p className="sr-only" role="status">{said}</p>;
}
