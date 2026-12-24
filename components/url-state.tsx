"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Settings kept in the address of a static page (/shoes filters, Shoe Finder
 * answers). The page is built once without them, so search engines get the
 * full list and its metadata in the head, and the browser reads the address
 * before its first paint after loading.
 */

const GATE = "url-gate";

/**
 * Goes in the page before the list. When the address holds one of these keys,
 * everything marked `url-gated` stays hidden until the settings are applied,
 * so a filtered link never shows the full list first. If the scripts fail,
 * the list appears by itself after four seconds.
 */
export function UrlGate({ keys }: { keys: string[] }) {
  const css = `.url-gated{visibility:hidden;animation:${GATE} 0s 4s forwards}@keyframes ${GATE}{to{visibility:visible}}`;
  const script = `if(/[?&](${keys.join("|")})=/.test(location.search)){var s=document.createElement("style");s.id="${GATE}";s.textContent=${JSON.stringify(css)};document.head.appendChild(s)}`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

/** Tells the page when a link or the Back button changes the address under it. */
function Watch({ onChange }: { onChange: () => void }) {
  const params = useSearchParams();
  useEffect(onChange, [params, onChange]);
  return null;
}

/**
 * State that lives in the address. `read` and `write` must undo each other
 * and be defined outside the component. Render `watch` anywhere inside it.
 */
export function useUrlState<T>(empty: T, read: (params: Record<string, string>) => T, write: (value: T) => string) {
  const [value, setValue] = useState(empty);

  const load = useCallback(() => {
    const next = read(Object.fromEntries(new URLSearchParams(window.location.search)));
    setValue((current) => (write(current) === write(next) ? current : next));
  }, [read, write]);

  // A layout effect, so the settings are in before the browser paints.
  useLayoutEffect(() => {
    load();
    document.getElementById(GATE)?.remove();
  }, [load]);

  const change = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.history.replaceState(null, "", `${window.location.pathname}${write(next)}`);
      } catch {
        // Safari allows 100 of these in 30 seconds. The page still works.
      }
    },
    [write]
  );

  const watch = (
    <Suspense fallback={null}>
      <Watch onChange={load} />
    </Suspense>
  );
  return { value, change, watch };
}
