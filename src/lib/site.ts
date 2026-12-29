/**
 * Central place for branding: SITE_NAME (the pages, the `{siteName}` messages and – through SITE_SLUG – the download names read
 * it) and the accent colours below. A rebrand also touches the theme tokens, the icon and the accent hex written out in class
 * names; README "Rebrand" lists every step and what stays fixed on purpose (storage keys, file formats).
 */
export const SITE_NAME = "JumpingBallsLive";

/** --- review fix (docs-consistency) --- SITE_NAME as a file-name slug ("jumpingballslive"): the stem of every download name. */
export const SITE_SLUG = SITE_NAME.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "export";

/**
 * Sub-folder the site is served from ("" for the domain root, "/Balls" for a GitHub Pages
 * project site). Mirrors `basePath` in next.config.ts. `next/link` and `next/image` add it
 * automatically; plain `<img>`, `fetch()` and `<audio>` URLs must go through assetPath().
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");

/** Absolute public URL of the site, including the base path (no trailing slash). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || `http://localhost:3000${BASE_PATH}`).replace(/\/+$/, "");

/**
 * --- review fix (site-static) --- The address the site is served from, as the legal pages name it: derived from the deploy URL
 * (jumpingballslive.com on the live site; the CUSTOM_DOMAIN variable switches NEXT_PUBLIC_SITE_URL in
 * deploy.yml and so this too), never a hard-coded domain nobody serves. NEXT_PUBLIC_SITE_DOMAIN overrides it.
 */
export const SITE_DOMAIN = (process.env.NEXT_PUBLIC_SITE_DOMAIN || SITE_URL.replace(/^https?:\/\//, "")).replace(/\/+$/, "");

/** Prefixes a `/public` asset path with the base path: assetPath("/notes/x.mid"). */
export function assetPath(path: string): string {
  return `${BASE_PATH}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Absolute URL of a public asset (Open Graph images, icons, JSON-LD). */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Canonical URL of a localised page, with the trailing slash the static export uses:
 * pageUrl("en") → https://example.com/en/, pageUrl("pl", "/about") → https://example.com/pl/about/
 */
export function pageUrl(locale: string, path = ""): string {
  const clean = path.replace(/\/+$/, "");
  return `${SITE_URL}/${locale}${clean}/`;
}

/**
 * --- plate-redesign --- The site's own colours as literals, for what cannot read a CSS token (the Press page's swatches, a
 * script): the paper of the pages, the ink on it and the plate of the studio and of every picture. The tokens of
 * src/app/globals.css are the source; tests/siteRedesign.test.ts holds the copies to them.
 */
export const PAPER = "#f2f2ed";
export const INK = "#121214";
export const PLATE = "#0b0b0d";

/**
 * The lime. No page and no tool of the studio draws with it (globals.css has no accent colour; what the studio lays over the
 * frame is bone, src/lib/clipLook.ts). Two things still do, on purpose: the watermark (src/lib/watermark/paint.ts, a badge
 * every free clip carries unchanged) and the mode renderers in a look a clip has chosen itself, so an old link keeps its picture.
 */
export const ACCENT = "#93d119";
export const ACCENT_LIGHT = "#b0f02a";
