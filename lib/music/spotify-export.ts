// Spotify Authorization Code with PKCE. Only the in-flight mix and verifier
// survive the redirect. Never persist tokens or ask to edit public playlists.
export type PendingPlaylist = {
  name: string;
  description: string;
  tracks: { id: string | null; title: string; artist: string }[];
  mix: string;
};

type Pending = {
  verifier: string;
  state: string;
  clientId: string;
  redirectUri: string;
  created: number;
  playlist: PendingPlaylist;
};

const KEY = "rtk-spotify-save";
const TTL = 15 * 60 * 1000;
const validId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9]{22}$/.test(id);

export function spotifyRedirectUri() {
  const origin = window.location.origin;
  if (origin !== "http://127.0.0.1:3202" && origin !== "https://runnertoolkit.com") return null;
  return origin + "/tools/music/spotify";
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const random = (size: number) => base64url(crypto.getRandomValues(new Uint8Array(size)));

export async function startSpotifySave(clientId: string, playlist: PendingPlaylist) {
  const redirectUri = spotifyRedirectUri();
  if (!redirectUri || !clientId || !playlist.tracks.length) throw new Error("Spotify export unavailable here.");
  const verifier = random(48);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const state = random(24);
  const pending: Pending = { verifier, state, clientId, redirectUri, playlist, created: Date.now() };
  sessionStorage.setItem(KEY, JSON.stringify(pending));
  try {
    // Some mobile browsers return to a different tab.
    localStorage.setItem(KEY, JSON.stringify(pending));
  } catch { /* The same tab can still finish. */ }
  const params = new URLSearchParams({
    client_id: clientId, response_type: "code", redirect_uri: redirectUri,
    scope: "playlist-modify-private", code_challenge_method: "S256",
    code_challenge: base64url(new Uint8Array(digest)), state
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`);
}

function takePending(state: string | null) {
  if (!state) return;
  let found: Pending | undefined;
  for (const store of ["sessionStorage", "localStorage"] as const) {
    try {
      const pending = JSON.parse(window[store].getItem(KEY) || "null") as Pending | null;
      if (!pending) continue;
      if (!pending.created || Date.now() - pending.created > TTL) {
        window[store].removeItem(KEY);
        continue;
      }
      if (pending.state !== state || pending.redirectUri !== spotifyRedirectUri()) continue;
      window[store].removeItem(KEY);
      found ??= pending;
    } catch { /* Storage may be unavailable in private browsing. */ }
  }
  return found;
}

type Failure = "expired" | "cancelled" | "refused" | "busy" | "signin" | "unmatched" | "create" | "items" | "network";
const messages: Record<Failure, string> = {
  expired: "This sign-in has expired or belongs to another tab. Start again from your playlist.",
  cancelled: "Spotify sign-in was cancelled. Your mix is still available here.",
  refused: "Saving straight to Spotify is still in testing, and Spotify only lets a few accounts use it so far, so this one didn’t go through. Your mix is safe. Go back to it and copy the Spotify links or the song list.",
  busy: "Spotify is handling too many requests. Try again later or copy the song list.",
  signin: "Spotify couldn’t complete sign-in. Start again from your playlist.",
  unmatched: "We couldn’t match these songs on Spotify. No playlist was created.",
  create: "Spotify couldn’t confirm playlist creation. Check your library before trying again.",
  items: "Spotify created the playlist but couldn’t confirm all the songs. Check it before trying again.",
  network: "The Spotify connection was interrupted. Check your library before trying again."
};

export class SpotifySaveError extends Error {
  reason: Failure;
  mix: string;
  url: string;
  added: number;
  constructor(reason: Failure, mix = "", url = "", added = 0) {
    super(messages[reason]);
    this.reason = reason;
    this.mix = mix;
    this.url = url;
    this.added = added;
  }
}

export type SaveResult = { url: string; name: string; added: number; missing: string[]; mix: string };

type Match = { id?: string; name?: string; artists?: { name: string }[]; is_playable?: boolean };
const normalized = (s: string) => s.normalize("NFKD").toLowerCase().replace(/\p{M}|[^\p{L}\p{N}]/gu, "");
const titleKey = (s: string) => normalized(s.replace(/\s*[([]feat\.?\s+.*?[)\]]/gi, ""));
const clean = (s: string) => s.replace(/["\r\n]/g, " ").trim().slice(0, 120);

// Reject covers, karaoke versions and alternate mixes instead of trusting
// the first search result. Uncertain matches stay in the copyable list.
function matchTrack(items: Match[], track: PendingPlaylist["tracks"][number]) {
  const title = titleKey(track.title);
  const artist = normalized(track.artist);
  if (!title || !artist) return;
  return items.find(item =>
    validId(item?.id) && item.is_playable !== false &&
    titleKey(item.name ?? "") === title &&
    (item.artists?.some(a => normalized(a.name) === artist) ||
      normalized(item.artists?.map(a => a.name).join(" ") ?? "") === artist)
  )?.id;
}

export async function finishSpotifySave(search: URLSearchParams): Promise<SaveResult> {
  const pending = takePending(search.get("state"));
  if (!pending) throw new SpotifySaveError("expired");
  const { playlist, clientId, redirectUri, verifier } = pending;
  let url = "";
  let added = 0;
  const failure = (reason: Failure) => new SpotifySaveError(reason, playlist.mix, url, added);
  const code = search.get("code");
  if (search.get("error") === "access_denied") throw failure("cancelled");
  if (!code || search.has("error")) throw failure("signin");
  try {
    const auth = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST", signal: AbortSignal.timeout(20000),
      body: new URLSearchParams({
        grant_type: "authorization_code", code, redirect_uri: redirectUri,
        client_id: clientId, code_verifier: verifier
      })
    });
    if (auth.status === 429) throw failure("busy");
    if (!auth.ok) throw failure(auth.status === 403 ? "refused" : "signin");
    const { access_token: token } = await auth.json();
    if (!token) throw failure("signin");
    const api = async (path: string, body?: object) => {
      const response = await fetch("https://api.spotify.com/v1" + path, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000)
      });
      if (response.status === 429) throw failure("busy");
      if (response.status === 403) throw failure("refused");
      if (response.status === 401) throw failure("signin");
      return response;
    };

    const uris: string[] = [];
    const missing: string[] = [];
    for (const track of playlist.tracks) {
      let id = track.id;
      if (!validId(id)) {
        const q = new URLSearchParams({ type: "track", limit: "5", q: `track:"${clean(track.title)}" artist:"${clean(track.artist)}"` });
        const found = await api("/search?" + q);
        if (!found.ok) throw failure("network");
        const data = await found.json();
        id = matchTrack(data.tracks?.items ?? [], track) ?? null;
      }
      if (id) uris.push("spotify:track:" + id);
      else missing.push(track.title + " · " + track.artist);
    }
    if (!uris.length) throw failure("unmatched");

    const created = await api("/me/playlists", { name: playlist.name, description: playlist.description, public: false });
    if (!created.ok) throw failure("create");
    const { id } = await created.json();
    if (!validId(id)) throw failure("create");
    url = "https://open.spotify.com/playlist/" + id;
    for (let i = 0; i < uris.length; i += 100) {
      const batch = uris.slice(i, i + 100);
      const result = await api(`/playlists/${id}/items`, { uris: batch });
      if (!result.ok) throw failure("items");
      added += batch.length;
    }
    return { url, name: playlist.name, added, missing, mix: playlist.mix };
  } catch (error) {
    if (url) throw failure("items");
    if (error instanceof SpotifySaveError) throw error;
    throw failure("network");
  }
}
