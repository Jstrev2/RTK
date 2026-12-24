/*
 * The mixes saved in this browser, and how they meet an account.
 *
 * Every mix says whose it is, so signing in never deletes a mix, and one
 * person's mixes never reach another account on a shared computer:
 *   owner null    saved while signed out. It goes to an account only when the
 *                 runner says so (claimMixes).
 *   owner <user>  saved in that account. Kept here when they sign out, shown
 *                 again when they sign in, never shown or sent to anyone else.
 *   synced        the account has confirmed this mix, under this name.
 * Pure functions on lists, so every order of events can be tested
 * (scripts/check-saved-mixes.mjs).
 */

export type Mix = { name: string; hash: string; count: number; minutes: number };
export type SavedMix = Mix & { owner: string | null; synced: boolean };

export const isMix = (m: unknown): m is Mix => {
  const mix = m as Mix;
  return (
    Boolean(mix) &&
    typeof mix.name === "string" &&
    typeof mix.hash === "string" &&
    /^#mix=[\w-]*\.[\w-]*\.[\w-]*$/.test(mix.hash) &&
    mix.hash.length <= 16000 &&
    Number.isInteger(mix.minutes) &&
    Number.isInteger(mix.count)
  );
};

/**
 * Read the stored list; null when it can't be read at all. Mixes from before
 * owners were kept (December 2026) belong to the account this browser last
 * signed in to, if there was one.
 */
export const parseMixes = (raw: string | null, lastAccount: string | null): SavedMix[] | null => {
  if (!raw) return [];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  return list.filter(isMix).map((m) => {
    const { name, hash, count, minutes, owner, synced } = m as SavedMix;
    const known = owner === null || typeof owner === "string";
    return { name, hash, count, minutes, owner: known ? owner : lastAccount, synced: synced === true };
  });
};

const same = (m: SavedMix, hash: string, owner: string | null) => m.hash === hash && m.owner === owner;

/** What this person sees: their own mixes, then the ones saved here while signed out. */
export const visibleMixes = (list: SavedMix[], user: string | null): SavedMix[] => {
  const mine = user ? list.filter((m) => m.owner === user) : [];
  const have = new Set(mine.map((m) => m.hash));
  return [...mine, ...list.filter((m) => m.owner === null && !have.has(m.hash))];
};

/** Save or rename. Signed in, it waits as unsynced until the account confirms it. */
export const putMix = (list: SavedMix[], mix: Mix, user: string | null): SavedMix[] => [
  { name: mix.name, hash: mix.hash, count: mix.count, minutes: mix.minutes, owner: user, synced: false },
  ...list.filter((m) => !same(m, mix.hash, user))
];

/** Remove the row this person sees. Another account's copy of the same songs stays. */
export const dropMix = (list: SavedMix[], hash: string, user: string | null): SavedMix[] =>
  list.filter((m) => m.hash !== hash || (m.owner !== null && m.owner !== user));

/** The runner says the mixes saved here while signed out are theirs. */
export const claimMixes = (list: SavedMix[], user: string): SavedMix[] => {
  const have = new Set(list.filter((m) => m.owner === user).map((m) => m.hash));
  return list.flatMap((m) => (m.owner !== null ? [m] : have.has(m.hash) ? [] : [{ ...m, owner: user, synced: false }]));
};

/** The account confirmed these mixes. A mix renamed in the meantime still has to be sent. */
export const markSynced = (list: SavedMix[], user: string, sent: Mix[]): SavedMix[] => {
  const names = new Map(sent.map((m) => [m.hash, m.name]));
  return list.map((m) => (m.owner === user && names.get(m.hash) === m.name ? { ...m, synced: true } : m));
};

/**
 * Bring this browser and the account together.
 *   before  the stored list when the account was asked
 *   now     the stored list when it answered (another tab may have changed it)
 *   remote  what the account holds, newest first
 * Returns the new list and the mixes the account still lacks. The only mix
 * that leaves this browser is one the account had confirmed and no longer
 * holds: it was removed on another device.
 */
export const mergeAccount = (before: SavedMix[], now: SavedMix[], remote: Mix[], user: string): { list: SavedMix[]; upload: SavedMix[] } => {
  const account = new Map(remote.map((m) => [m.hash, m]));
  const had = new Map(before.filter((m) => m.owner === user).map((m) => [m.hash, m]));
  const mine = new Map(now.filter((m) => m.owner === user).map((m) => [m.hash, m]));

  const waiting: SavedMix[] = [];
  const held: SavedMix[] = [];
  for (const m of mine.values()) {
    const there = account.get(m.hash);
    if (there && (m.synced || there.name === m.name)) continue; // listed below, from the account
    if (!m.synced) waiting.push(m);
    // Confirmed while we were asking, so the answer is older than the mix.
    else if (!had.get(m.hash)?.synced) held.push(m);
  }
  const skip = new Set(waiting.map((m) => m.hash));
  const fromAccount = [...account.values()]
    // Removed here while we were asking: don't bring it back.
    .filter((m) => !skip.has(m.hash) && (mine.has(m.hash) || !had.has(m.hash)))
    .map(({ name, hash, count, minutes }) => ({ name, hash, count, minutes, owner: user, synced: true }));

  return { list: [...waiting, ...held, ...fromAccount, ...now.filter((m) => m.owner !== user)], upload: waiting };
};
