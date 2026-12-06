import { legacySectionRedirects } from "../data/legacySectionRedirects.js";

function decodeHash(hash) {
  if (!hash) return "";
  try {
    return decodeURIComponent(hash.replace(/^#/, ""));
  } catch {
    return hash.replace(/^#/, "");
  }
}

export function getLegacySectionRedirect(pathname, hash) {
  const headingId = decodeHash(hash);
  if (!headingId) return null;
  const normalizedPath = pathname.replace(/\/$/, "") || "/";
  return legacySectionRedirects[`${normalizedPath}#${headingId}`] ?? null;
}

export function resolveLegacyDocumentationHref(href) {
  if (typeof href !== "string") return href;
  const hashIndex = href.indexOf("#");
  if (hashIndex < 0) return href;

  const pathname = href.slice(0, hashIndex) || "/";
  return getLegacySectionRedirect(pathname, href.slice(hashIndex)) ?? href;
}
