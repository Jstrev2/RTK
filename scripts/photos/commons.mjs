/**
 * Wikimedia Commons helpers for the guide photo set (lib/photo-credits.json).
 * Only licenses that allow commercial use with credit are accepted.
 */

const API = "https://commons.wikimedia.org/w/api.php";
// Wikimedia asks automated clients for a descriptive User-Agent.
const UA = "photo-picker/1.0 (guide photo tool; contact via commons user page)";

export const ALLOWED_LICENSE = /^(CC0|Public domain|PDM|CC BY(-SA)? (1\.0|2\.0|2\.5|3\.0|4\.0))/i;

export async function commonsGet(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) {
      const data = await res.json();
      // A throttled request can come back 200 with an error body and no results.
      if (!data.error) return data;
      if (attempt === 3) throw new Error(`Commons API ${data.error.code ?? "error"} for ${url}`);
    } else if (!(res.status === 429 || res.status >= 500)) {
      throw new Error(`Commons API ${res.status} for ${url}`);
    }
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  throw new Error(`Commons API kept failing for ${url}`);
}

export async function download(url) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
      continue;
    }
    throw new Error(`download ${res.status} for ${url}`);
  }
  throw new Error(`download kept failing for ${url}`);
}

const stripHtml = (html = "") =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** One file's size, license and author, with a thumbnail of the given width. */
export function describe(page) {
  const info = page.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  const license = stripHtml(meta.LicenseShortName?.value);
  return {
    title: page.title.replace(/^File:/, ""),
    width: info.width,
    height: info.height,
    mime: info.mime,
    license,
    licenseUrl: meta.LicenseUrl?.value ?? "",
    author: stripHtml(meta.Artist?.value).slice(0, 120) || "Unknown",
    restrictions: stripHtml(meta.Restrictions?.value),
    thumb: info.thumburl,
    source: info.descriptionurl
  };
}

export function usable(file, { minWidth = 1800 } = {}) {
  if (!file) return false;
  if (!/jpeg|png|webp/.test(file.mime)) return false;
  if (!ALLOWED_LICENSE.test(file.license)) return false;
  if (file.width < minWidth) return false;
  const ratio = file.width / file.height;
  return ratio >= 1.3 && ratio <= 1.9;
}

export async function search(query, { limit = 40, thumbWidth = 480 } = {}) {
  const data = await commonsGet({
    action: "query",
    generator: "search",
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: String(limit),
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: String(thumbWidth)
  });
  return (data.query?.pages ?? []).map((page) => describe(page)).filter(Boolean);
}

export async function fileInfo(title, { thumbWidth = 2000 } = {}) {
  const data = await commonsGet({
    action: "query",
    titles: `File:${title.replace(/^File:/, "")}`,
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: String(thumbWidth)
  });
  const page = data.query?.pages?.[0];
  if (!page || page.missing) throw new Error(`No such file on Commons: ${title}`);
  return describe(page);
}
