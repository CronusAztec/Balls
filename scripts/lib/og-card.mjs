/**
 * --- plate-redesign --- The drawing every social card shares (Open Graph and Twitter, 1200 × 630), for scripts/generate-og-cards.mjs
 * (the pages' and the modes' cards) and scripts/generate-og.mjs (public/og.png, the default one): paper, the mark and the name,
 * a title in the narrow width, one line under it, the address, and to the right edge one dark plate with a frame of a run
 * (scripts/lib/clip-frames.mjs). The colours are the site's and the clip's own, copied from src/lib/site.ts and
 * src/app/globals.css, as a page set from a string has no stylesheet to read.
 *
 * The words stay inside the central 1000 × 500 px that some sites keep when they crop a card.
 */
import fs from "fs";
import path from "path";
import sharp from "sharp"; // (it comes with Next)
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p));

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** What the sharing sites are happy with. */
export const CARD_MAX_BYTES = 150 * 1024;

export const SITE_NAME = /SITE_NAME = "([^"]+)"/.exec(read("src", "lib", "site.ts").toString("utf8"))?.[1] ?? "JumpingBallsLive";
/** The address a card prints: the live one, without the scheme (OG_DOMAIN overrides it). */
export const CARD_DOMAIN = (process.env.OG_DOMAIN || process.env.NEXT_PUBLIC_SITE_DOMAIN || "jumpingballslive.com").replace(/^https?:\/\//, "").replace(/\/+$/, "");

/** The plate: 4 : 5, the full height of the card. */
const PLATE_WIDTH = 504;
/**
 * The part of a 1080 × 1920 frame it shows: the words above the picture, the world and the badge under it. The clip leaves the
 * bands over and under them empty.
 */
export const CARD_CROP = { x: 0, y: 178, width: 1080, height: 1350, outWidth: PLATE_WIDTH, outHeight: CARD_HEIGHT };

const PAPER = "#f2f2ed";
const INK = "#121214";
const INK_2 = "#45454b";
const PLATE = "#0b0b0d";
/** The title's sizes, largest first: above 104 for one that is a single line there, and a long one steps down before it takes a fifth line. */
const TITLE_SIZES = [136, 120, 104, 98, 92, 86, 80, 74, 68, 62, 56];

/** The site's fonts as @font-face rules (Chromium loads no file:// font into a page set from a string), with the ranges of src/app/globals.css. */
const FONTS = [
  ["archivo-latin-wdth-normal.woff2", "U+000D,U+0020-0025,U+0027-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02BC,U+02C6,U+02DA,U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+2009,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF"],
  ["archivo-latin-ext-wdth-normal.woff2", "U+0100-0130,U+0132-0151,U+0154-017F,U+018F,U+0192,U+019D,U+01A0-01A1,U+01AF-01B0,U+01C4-01DC,U+01E6-01E7,U+01EA-01EB,U+01FA-021B,U+022A-022D,U+0230-0233,U+0237,U+0259,U+0272,U+02B9-02BA,U+02C7,U+02C9,U+02DD,U+1E24-1E25,U+1E62-1E63,U+1E6C-1E6D,U+1E80-1E85,U+1E9E,U+1EF2-1EF9,U+2020,U+20A1,U+20A3-20A4,U+20A6-20A7,U+20A9,U+20AB,U+20AD,U+20B1-20B2,U+20B5,U+20B9-20BA,U+20BC-20BD,U+2113"],
  ["ampersand-hanken.woff2", "U+0026"],
]
  .map(([file, range]) => `@font-face{font-family:"Archivo";font-weight:100 900;font-stretch:62% 125%;font-display:block;src:url(data:font/woff2;base64,${read("src", "fonts", file).toString("base64")}) format("woff2");unicode-range:${range}}`)
  .join("");
const MARK = `data:image/svg+xml;base64,${read("public", "icon.svg").toString("base64")}`;

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/**
 * A one-letter word ("a", "w", "z", "y") stays with the word after it, never alone at the end of a line, and a sentence's short
 * last word ("it.") with the one before it.
 */
const bound = (s) => s.replace(/(^|[\s\u00a0])(\p{L}) (?=\S)/gu, "$1$2\u00a0").replace(/ (?=\p{L}{1,2}[.,?])/gu, "\u00a0");
/** A word with a hyphen ("one-way") stays on one line. */
const whole = (html) => html.replace(/\p{L}+(?:-\p{L}+)+/gu, '<span class="whole">$&</span>');
/** The title, each of its sentences on a line of its own. */
const titleHtml = (title) => bound(title).split(/(?<=[.?]) /).map((sentence) => `<span>${escapeHtml(sentence)}</span>`).join(" ");

function cardHtml({ title, sub, frame }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box}
html,body{margin:0;width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;background:${PAPER};overflow:hidden}
body{position:relative;color:${INK};font-family:"Archivo",sans-serif;-webkit-font-smoothing:antialiased}
.plate{position:absolute;right:0;top:0;width:${PLATE_WIDTH}px;height:${CARD_HEIGHT}px;background:${PLATE}}
.brand{position:absolute;left:100px;top:66px;display:flex;align-items:center;gap:14px;font:600 28px/1 "Archivo",sans-serif;letter-spacing:-0.015em}
.brand img{width:38px;height:38px;display:block}
.copy{position:absolute;left:100px;bottom:126px;width:548px}
h1{margin:0;font-weight:600;font-stretch:62%;line-height:0.95}
h1 span{display:block;text-wrap:balance}
p{margin:22px 0 0;font:400 27px/1.35 "Archivo",sans-serif;color:${INK_2};text-wrap:balance}
.whole{white-space:nowrap}
.domain{position:absolute;left:100px;bottom:68px;font:600 24px/1 "Archivo",sans-serif}
</style></head><body>
<img class="plate" src="data:image/png;base64,${frame.toString("base64")}" alt="">
<div class="brand"><img src="${MARK}" alt="">${title === SITE_NAME ? "" : escapeHtml(SITE_NAME)}</div>
<div class="copy"><h1>${titleHtml(title)}</h1>${sub ? `<p>${whole(escapeHtml(bound(sub)))}</p>` : ""}</div>
<div class="domain">${escapeHtml(CARD_DOMAIN)}</div>
</body></html>`;
}

/**
 * Draws one card in `page` (a Playwright page of 1200 × 630) and resolves with its picture, encoded as `type` under
 * CARD_MAX_BYTES, and the title's size. The title keeps to four lines and to its column, and never comes near the name above
 * it: it steps down TITLE_SIZES until it does, and the card is refused when it cannot.
 */
export async function drawCard(page, card, type) {
  await page.setContent(cardHtml(card));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0));
  const size = await page.evaluate((sizes) => {
    const h1 = document.querySelector("h1");
    const copy = document.querySelector(".copy");
    for (const px of sizes) {
      h1.style.fontSize = `${px}px`;
      const lines = Math.round(h1.getBoundingClientRect().height / (px * 0.95));
      if (lines <= (px > 104 ? 1 : 4) && h1.scrollWidth <= copy.clientWidth && copy.getBoundingClientRect().top >= 140) return px;
    }
    return 0;
  }, TITLE_SIZES);
  if (!size) throw new Error(`the title "${card.title}" does not fit the card`);
  const drawn = sharp(await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: CARD_WIDTH, height: CARD_HEIGHT } }));
  // PNG: a palette of 256, plenty for a flat card. JPEG: full colour resolution, so the words and the thin lines stay clean.
  const tries = type === "png" ? [() => drawn.png({ palette: true, colours: 256, dither: 0, effort: 10, compressionLevel: 9 })] : [82, 76, 70].map((quality) => () => drawn.jpeg({ quality, chromaSubsampling: "4:4:4", mozjpeg: true }));
  let picture;
  for (const encode of tries) {
    picture = await encode().toBuffer();
    if (picture.length <= CARD_MAX_BYTES) return { picture, size };
  }
  throw new Error(`${(picture.length / 1024).toFixed(1)} KB, over the ${CARD_MAX_BYTES / 1024} KB budget`);
}
