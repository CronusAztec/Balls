/**
 * --- seo --- Draws the social cards: public/og/<locale>/<page>.png, 1200x630, the picture a shared link shows (Open Graph and
 * Twitter card) for the nine pages that have a card of their own, in English, Polish and Spanish (27 files). It needs no server:
 * the card is an HTML page drawn with the Chromium that Playwright installs (the same browser the smoke test uses), like
 * scripts/generate-icons.mjs.
 *
 *   npm run og:cards                         all 27, then the mode pages' cards
 *   node scripts/generate-og-cards.mjs --locale pl --page gallery     one card (either flag alone narrows by that)
 *   node scripts/generate-og-cards.mjs --modes          only the mode pages' cards (--mode songRing: one of them)
 *
 *  - The headline and the line under it come from the `Seo.card.<page>` messages of messages/<locale>.json (the copy rules of
 *    docs/COPY-STYLE.md: at most 42 and 80 characters), with {siteName} filled in. No number of modes or version is drawn: a
 *    committed picture would go stale with the next release.
 *  - The brand mark is public/icon.svg; the type is the site's own (src/fonts: Archivo, with the latin-ext
 *    files Polish and Spanish need), embedded in the page because Chromium will not load file:// fonts into a page set from a string.
 *  - The design is flat on purpose (a few solid shapes, one gradient ball): each card stays well under the 150 KB the sharing
 *    sites are happy with. Text stays inside the central 1000x500 pixels that LinkedIn and WhatsApp keep when they crop.
 *  - src/lib/seo.ts (OG_CARD_PAGES) names the same pages; tests/seo.test.ts checks that the lists agree, that every card exists
 *    and is a 1200x630 PNG. public/og.png (scripts/generate-og.mjs, a screenshot of the simulator) stays the default card of the
 *    pages without one.
 * Run it after changing the copy, the icon or the design, and commit the PNGs. CHROME_PATH points at another Chromium.
 * --- mode-pages --- And the card of every mode page, public/og/modes/<slug>.jpg (below): one per picture in public/modes, the
 * same in every language. Run it with --modes after a mode's card picture changes, and commit the JPEGs.
 * (E3 review) A mode whose picture carries words (MODE_CARD_WORDS in src/lib/modePages.ts) has a Polish and a Spanish card too,
 * public/og/modes/<locale>/<slug>.jpg, drawn from its card picture rendered in that language:
 *   CARD_LOCALE=pl OUT_DIR=<dir> MODES=<the list> node scripts/generate-mode-previews.mjs     (against the served export)
 *   node scripts/generate-og-cards.mjs --modes --locale pl --pictures <dir>
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p));

const LOCALES = ["en", "pl", "es"];
/** The pages with a card: OG_CARD_PAGES in src/lib/seo.ts. */
const PAGES = ["home", "simulator", "gallery", "download", "pricing", "about", "tiktok-ball-videos", "changelog", "press"];
const WIDTH = 1200;
const HEIGHT = 630;
const MAX_BYTES = 150 * 1024;

const SITE_NAME = /SITE_NAME = "([^"]+)"/.exec(read("src", "lib", "site.ts").toString("utf8"))?.[1] ?? "JumpingBallsLive";
/** What the card prints under the headline: the live address, without the scheme (OG_DOMAIN overrides it). */
const DOMAIN = (process.env.OG_DOMAIN || process.env.NEXT_PUBLIC_SITE_DOMAIN || "jumpingballslive.com").replace(/^https?:\/\//, "").replace(/\/+$/, "");

// The site's colours (src/app/globals.css): page, text, second text, accent.
const BG = "#0b0b0d";
const INK = "#f2f2ed";
const INK_2 = "#a8a8b0";
const ACCENT = "#b0f02a";

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const onlyLocale = flag("locale");
const onlyPage = flag("page");
const onlyMode = flag("mode"); // --- mode-pages ---
const modesOnly = args.includes("--modes") || !!onlyMode;
const pictures = flag("pictures"); // --- mode-pages --- (E3 review) the folder of one language's card pictures
if (pictures && (!onlyLocale || onlyLocale === "en" || !modesOnly)) {
  console.error("generate-og-cards: --pictures draws the Polish or Spanish mode cards: use it with --modes and --locale pl or es");
  process.exit(1);
}
if ((onlyLocale && !LOCALES.includes(onlyLocale)) || (onlyPage && !PAGES.includes(onlyPage))) {
  console.error(`generate-og-cards: unknown --locale or --page (locales: ${LOCALES.join(", ")}; pages: ${PAGES.join(", ")})`);
  process.exit(1);
}

/**
 * The site's font files as @font-face rules with the unicode-range src/app/fonts.ts gives each (the browser takes the glyph
 * from the right one). --- plate-redesign --- The site has one family now, Archivo, with the ampersand of Hanken Grotesk:
 * both of the card's families are it, so the script still runs; the cards themselves are redrawn with the pictures.
 */
const FONT_FILES = [
  ["archivo-latin-wdth-normal.woff2", "U+000D,U+0020-0025,U+0027-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02BC,U+02C6,U+02DA,U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+2009,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF"],
  ["archivo-latin-ext-wdth-normal.woff2", "U+0100-0130,U+0132-0151,U+0154-017F,U+018F,U+0192,U+019D,U+01A0-01A1,U+01AF-01B0,U+01C4-01DC,U+01E6-01E7,U+01EA-01EB,U+01FA-021B,U+022A-022D,U+0230-0233,U+0237,U+0259,U+0272,U+02B9-02BA,U+02C7,U+02C9,U+02DD,U+1E24-1E25,U+1E62-1E63,U+1E6C-1E6D,U+1E80-1E85,U+1E9E,U+1EF2-1EF9,U+2020,U+20A1,U+20A3-20A4,U+20A6-20A7,U+20A9,U+20AB,U+20AD,U+20B1-20B2,U+20B5,U+20B9-20BA,U+20BC-20BD,U+2113"],
  ["ampersand-hanken.woff2", "U+0026"],
];
function fontFaces(family) {
  return FONT_FILES.map(([file, range]) => `@font-face{font-family:"${family}";font-weight:100 900;font-stretch:62% 125%;font-display:block;src:url(data:font/woff2;base64,${read("src", "fonts", file).toString("base64")}) format("woff2");unicode-range:${range}}`).join("");
}
const FONTS = fontFaces("OG Display") + fontFaces("OG UI");

const iconSvg = read("public", "icon.svg").toString("base64");
const ICON = `data:image/svg+xml;base64,${iconSvg}`;

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fill = (text) => text.replaceAll("{siteName}", SITE_NAME);

// Rings behind the mark: solid flat circles, the faint echo of the ring the ball escapes from.
const ECHOES = [195, 265, 340, 420];
const echoRings = ECHOES.map((r, i) => `<circle cx="930" cy="315" r="${r}" fill="none" stroke="#18181c" stroke-width="${i % 2 ? 2 : 3}"/>`).join("");

function cardHtml({ title, sub }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box}
html,body{margin:0;width:${WIDTH}px;height:${HEIGHT}px;background:${BG};overflow:hidden}
body{position:relative;color:${INK};font-family:"OG UI",sans-serif;-webkit-font-smoothing:antialiased}
svg.echo{position:absolute;inset:0}
.mark{position:absolute;left:690px;top:75px;width:480px;height:480px}
.brand{position:absolute;left:100px;top:72px;display:flex;align-items:center;gap:14px;font:700 28px/1 "OG Display",sans-serif;letter-spacing:-0.02em}
.brand img{width:44px;height:44px;display:block}
.copy{position:absolute;left:100px;top:150px;width:600px}
.bar{width:72px;height:8px;border-radius:4px;background:${ACCENT};margin-bottom:28px}
h1{margin:0;font:700 62px/1.05 "OG Display",sans-serif;letter-spacing:-0.025em;color:${INK}}
p{margin:22px 0 0;font:500 30px/1.32 "OG UI",sans-serif;color:${INK_2}}
.domain{position:absolute;left:100px;bottom:68px;font:600 26px/1 "OG UI",sans-serif;color:${ACCENT};letter-spacing:0.01em}
</style></head><body>
<svg class="echo" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">${echoRings}</svg>
<img class="mark" src="${ICON}" alt="">
<div class="brand"><img src="${ICON}" alt="">${escapeHtml(SITE_NAME)}</div>
<div class="copy"><div class="bar"></div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(sub)}</p></div>
<div class="domain">${escapeHtml(DOMAIN)}</div>
</body></html>`;
}

// --- mode-pages --- (Lane E, E3) The mode pages' cards: public/og/modes/<slug>.jpg, 1200x630, one per mode page and the same in every
// language (no words but the site's own name and address: the page's title says the mode's name in the visitor's language).
// The mode's card picture (public/modes/<mode>.webp, the moment its card shows) large on the right, the brand on the left, the
// faint rings behind. JPEG: the picture is a photograph of a run, which a PNG would carry at three times the bytes.
// `--modes` draws only these, `--mode <id>` one of them; with no flag the page cards above come first, then these.
const MODE_CARD_DIR = path.join(root, "public", "og", "modes");
const MODE_QUALITY = [86, 80, 74, 68];
/** A mode's address word: the id in kebab case (src/lib/modePages.ts modeSlug). */
const modeSlug = (mode) => mode.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** (E3 review) The modes whose card picture carries words: MODE_CARD_WORDS of src/lib/modePages.ts. */
function modesWithWords() {
  const list = /export const MODE_CARD_WORDS[^=]*=\s*\[([^\]]*)\]/.exec(read("src", "lib", "modePages.ts").toString("utf8"))?.[1];
  if (!list) throw new Error("generate-og-cards: no MODE_CARD_WORDS list in src/lib/modePages.ts");
  return [...list.matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
}

function modeCardHtml(picture) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box}
html,body{margin:0;width:${WIDTH}px;height:${HEIGHT}px;background:${BG};overflow:hidden}
body{position:relative;color:${INK};font-family:"OG UI",sans-serif;-webkit-font-smoothing:antialiased}
svg.echo{position:absolute;inset:0}
.shot{position:absolute;left:600px;top:45px;width:540px;height:540px;border-radius:28px;overflow:hidden;border:2px solid #2a2a30;background:#141417}
.shot img{width:100%;height:100%;display:block;object-fit:cover}
.brand{position:absolute;left:100px;top:72px;display:flex;align-items:center;gap:14px;font:700 28px/1 "OG Display",sans-serif;letter-spacing:-0.02em}
.brand img{width:44px;height:44px;display:block}
.bar{position:absolute;left:100px;top:300px;width:72px;height:8px;border-radius:4px;background:${ACCENT}}
.play{position:absolute;left:100px;top:340px;width:112px;height:112px;border-radius:50%;background:${ACCENT};display:flex;align-items:center;justify-content:center}
.play:after{content:"";margin-left:10px;border-style:solid;border-width:26px 0 26px 42px;border-color:transparent transparent transparent ${BG}}
.domain{position:absolute;left:100px;bottom:68px;font:600 26px/1 "OG UI",sans-serif;color:${ACCENT};letter-spacing:0.01em}
</style></head><body>
<svg class="echo" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">${ECHOES.map((r, i) => `<circle cx="870" cy="315" r="${r + 80}" fill="none" stroke="#18181c" stroke-width="${i % 2 ? 2 : 3}"/>`).join("")}</svg>
<div class="shot"><img src="${picture}" alt=""></div>
<div class="brand"><img src="${ICON}" alt="">${escapeHtml(SITE_NAME)}</div>
<div class="bar"></div><div class="play"></div>
<div class="domain">${escapeHtml(DOMAIN)}</div>
</body></html>`;
}

const launchOpts = {};
if (process.env.CHROME_PATH) launchOpts.executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(launchOpts);
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  for (const locale of LOCALES) {
    if (modesOnly || (onlyLocale && locale !== onlyLocale)) continue;
    const messages = JSON.parse(read("messages", `${locale}.json`).toString("utf8"));
    const outDir = path.join(root, "public", "og", locale);
    fs.mkdirSync(outDir, { recursive: true });
    for (const name of PAGES) {
      if (onlyPage && name !== onlyPage) continue;
      const card = messages.Seo?.card?.[name];
      if (!card?.title || !card?.sub) {
        console.error(`generate-og-cards: messages/${locale}.json has no Seo.card.${name}.title and .sub`);
        failed = true;
        continue;
      }
      const title = fill(card.title);
      const sub = fill(card.sub);
      if ([...title].length > 42 || [...sub].length > 80) console.warn(`generate-og-cards: ${locale}/${name} is over the copy budget (headline 42, line 80): ${[...title].length} / ${[...sub].length}`);
      await page.setContent(cardHtml({ title, sub }));
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0));
      // The headline keeps to three lines: a long one in a long language takes a smaller size rather than a fourth line.
      const fit = await page.evaluate(() => {
        const h1 = document.querySelector("h1");
        let size = 62;
        const lines = () => Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight));
        while (lines() > 3 && size > 48) {
          size -= 2;
          h1.style.fontSize = `${size}px`;
        }
        const box = document.querySelector(".copy").getBoundingClientRect();
        return { size, lines: lines(), bottom: box.bottom, right: box.right };
      });
      if (fit.lines > 3 || fit.bottom > 500) {
        console.error(`generate-og-cards: ${locale}/${name} does not fit (${fit.lines} lines, text ends at ${Math.round(fit.bottom)} px)`);
        failed = true;
      }
      const file = path.join(outDir, `${name}.png`);
      const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
      fs.writeFileSync(file, png);
      const kb = (png.length / 1024).toFixed(1);
      console.log(`generate-og-cards: wrote ${path.relative(root, file)} (${kb} KB, headline ${fit.size} px)`);
      if (png.length > MAX_BYTES) {
        console.error(`generate-og-cards: ${path.relative(root, file)} is ${kb} KB, over the ${MAX_BYTES / 1024} KB budget`);
        failed = true;
      }
    }
  }
  // --- mode-pages --- the mode pages' cards, one per mode card picture (the whole set unless a --locale or --page narrows the run)
  // (E3 review: with --pictures, one language's cards of the modes with words, from that folder, into og/modes/<locale>)
  if (modesOnly || (!onlyLocale && !onlyPage)) {
    const pictureDir = pictures ? path.resolve(pictures) : path.join(root, "public", "modes");
    const cardDir = pictures ? path.join(MODE_CARD_DIR, onlyLocale) : MODE_CARD_DIR;
    fs.mkdirSync(cardDir, { recursive: true });
    let modes = fs.readdirSync(pictureDir).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -".webp".length)).sort();
    if (pictures) {
      const worded = modesWithWords();
      const missing = worded.filter((mode) => !modes.includes(mode));
      if (missing.length) {
        console.error(`generate-og-cards: ${pictureDir} has no picture of ${missing.join(", ")}`);
        failed = true;
      }
      modes = worded.filter((mode) => modes.includes(mode)).sort();
    }
    if (onlyMode && !modes.includes(onlyMode)) {
      console.error(`generate-og-cards: no ${path.relative(root, path.join(pictureDir, `${onlyMode}.webp`))}`);
      failed = true;
    }
    for (const mode of modes) {
      if (onlyMode && mode !== onlyMode) continue;
      const picture = `data:image/webp;base64,${fs.readFileSync(path.join(pictureDir, `${mode}.webp`)).toString("base64")}`;
      await page.setContent(modeCardHtml(picture));
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0));
      let jpeg;
      for (const quality of MODE_QUALITY) {
        jpeg = await page.screenshot({ type: "jpeg", quality, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
        if (jpeg.length <= MAX_BYTES) break;
      }
      const file = path.join(cardDir, `${modeSlug(mode)}.jpg`);
      fs.writeFileSync(file, jpeg);
      console.log(`generate-og-cards: wrote ${path.relative(root, file)} (${(jpeg.length / 1024).toFixed(1)} KB)`);
      if (jpeg.length > MAX_BYTES) {
        console.error(`generate-og-cards: ${path.relative(root, file)} is over the ${MAX_BYTES / 1024} KB budget`);
        failed = true;
      }
    }
  }
} finally {
  await browser.close();
}
if (failed) process.exit(1);
