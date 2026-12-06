/*
 * Keep a loaded value in this server instance for a while.
 *
 * December 5, 2026: Vercel paused every site on the account for server CPU.
 * Runner Toolkit used 89% of it: each page render re-read the whole shoe
 * catalog or song library from Supabase and rebuilt its indexes (every shoe
 * measured against every other one for the comparison pages), and crawlers
 * render thousands of these pages a day. React's cache() only shares a value
 * inside one request. Vercel's Fluid instances serve many requests in a row,
 * so these loads now run about once per instance per window instead of once
 * per page. A failed load is dropped so the next request tries again.
 *
 * Callers must treat the value as read-only: it is shared between requests.
 */
export const MEMO_MINUTES = 10;

export function memo<T>(load: () => Promise<T>, ttlMs = MEMO_MINUTES * 60_000): () => Promise<T> {
  let entry: { at: number; value: Promise<T> } | null = null;
  return () => {
    const now = Date.now();
    if (!entry || now - entry.at > ttlMs) {
      const value = load();
      entry = { at: now, value };
      value.catch(() => {
        if (entry?.value === value) entry = null;
      });
    }
    return entry.value;
  };
}
