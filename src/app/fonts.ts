import { preload } from "react-dom";

/*
 * --- plate-redesign --- The site's type: one family, Archivo (variable: weight 100 to 900, width 62 to 125), self-hosted
 * from src/fonts (OFL-1.1, the licence texts next to the files), with no request to a font CDN.
 *
 *  - "Archivo"       everything read or pressed, at its normal width; the one title of a page, prices and the time readout
 *                    at its narrow width (font-stretch: 62%, the type-d1 and type-d2 utilities of globals.css)
 *  - "Archivo Clip"  the same files pinned to the narrow width, for a canvas: ctx.font = '600 96px "Archivo Clip"' draws
 *                    the narrow face (checked in Chromium), where a canvas font string cannot ask for a width
 *
 * The faces are the @font-face rules at the top of src/app/globals.css, not next/font/local: a canvas asks for a family by
 * its name and next/font/local gives every family a generated one, and it gives every use of a file an address of its own,
 * so the clip's family would download the page's file a second time. In the stylesheet both families name one file, which
 * the build serves once from /_next/static/media under a hashed name. FONT_FACES is the same list as data, for the
 * tests and for a script that needs the faces; tests/siteRedesign.test.ts holds the two lists together.
 *
 * Three files. The latin file covers English and Spanish and every page preloads it. The latin-ext file (Polish) names only
 * what the latin file lacks, so an English page never asks for it; a Polish page preloads it too, or its narrow headline
 * stood in the fallback's wide "ę" for seconds on a slow line. Archivo's ampersand is an "Et" shape: the
 * third file is the one glyph U+0026 of Hanken Grotesk (OFL-1.1), a face with the very descriptors of the main faces, or
 * font matching would pass it over.
 */

export const FONT_FAMILY = "Archivo";
export const CLIP_FONT_FAMILY = "Archivo Clip";
/** The local face the text shows in until the latin file is in: Arial with Archivo's width and line (globals.css). */
export const FALLBACK_FONT_FAMILY = "Archivo Fallback";

/** What each file covers (its own character map; the latin-ext range leaves out what the latin file has too). */
export const FONT_RANGES = {
  latin: "U+000D,U+0020-0025,U+0027-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02BC,U+02C6,U+02DA,U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+2009,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF",
  latinExt: "U+0100-0130,U+0132-0151,U+0154-017F,U+018F,U+0192,U+019D,U+01A0-01A1,U+01AF-01B0,U+01C4-01DC,U+01E6-01E7,U+01EA-01EB,U+01FA-021B,U+022A-022D,U+0230-0233,U+0237,U+0259,U+0272,U+02B9-02BA,U+02C7,U+02C9,U+02DD,U+1E24-1E25,U+1E62-1E63,U+1E6C-1E6D,U+1E80-1E85,U+1E9E,U+1EF2-1EF9,U+2020,U+20A1,U+20A3-20A4,U+20A6-20A7,U+20A9,U+20AB,U+20AD,U+20B1-20B2,U+20B5,U+20B9-20BA,U+20BC-20BD,U+2113",
  ampersand: "U+0026",
} as const;

export const FONT_FILES = {
  latin: "archivo-latin-wdth-normal.woff2",
  latinExt: "archivo-latin-ext-wdth-normal.woff2",
  ampersand: "ampersand-hanken.woff2",
} as const;

export interface SiteFontFace {
  family: typeof FONT_FAMILY | typeof CLIP_FONT_FAMILY;
  /** The file under src/fonts. */
  file: string;
  /** The font-weight descriptor: the whole axis. */
  weight: "100 900";
  /** The font-stretch descriptor: the whole axis for the page's family, its narrow end alone for the clip's. */
  stretch: "62% 125%" | "62%";
  range: string;
}

const face = (family: SiteFontFace["family"], subset: keyof typeof FONT_FILES): SiteFontFace => ({
  family,
  file: FONT_FILES[subset],
  weight: "100 900",
  stretch: family === FONT_FAMILY ? "62% 125%" : "62%",
  range: FONT_RANGES[subset],
});

/** Every @font-face rule of globals.css, in its order. */
export const FONT_FACES: readonly SiteFontFace[] = [
  face(FONT_FAMILY, "latin"),
  face(FONT_FAMILY, "latinExt"),
  face(FONT_FAMILY, "ampersand"),
  face(CLIP_FONT_FAMILY, "latin"),
  face(CLIP_FONT_FAMILY, "latinExt"),
  face(CLIP_FONT_FAMILY, "ampersand"),
];

/**
 * A font file's address in this build: the bundler gives the file the stylesheet names one hashed address under
 * /_next/static/media, and this is that address (the same module, so the same file). Null where there is no bundler.
 */
function builtHref(file: () => URL): string | null {
  try {
    const { pathname } = file();
    const at = pathname.indexOf("/_next/static/media/");
    return at >= 0 ? pathname.slice(at) : null;
  } catch {
    return null;
  }
}

// (each address is written out: the bundler reads the literal)
export const latinFontHref = (): string | null => builtHref(() => new URL("../fonts/archivo-latin-wdth-normal.woff2", import.meta.url));
export const latinExtFontHref = (): string | null => builtHref(() => new URL("../fonts/archivo-latin-ext-wdth-normal.woff2", import.meta.url));

function preloadFont(href: string | null, basePath: string): void {
  if (href) preload(`${basePath}${href}`, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
}

/**
 * Both root layouts call this while they render: one <link rel="preload"> for the latin file, so the text of an English
 * or a Spanish page is in its own face at the first paint. The ampersand's file is fetched when a page shows one.
 */
export function preloadSiteFont(basePath = ""): void {
  preloadFont(latinFontHref(), basePath);
}

/** The Polish pages' second file: the language's own letters, asked for with the first. */
export function preloadPolishFont(basePath = ""): void {
  preloadFont(latinExtFontHref(), basePath);
}
