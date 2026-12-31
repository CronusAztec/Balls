/**
 * --- seo --- Draws the social cards, the picture a shared link shows (Open Graph and Twitter card), 1200x630, in English, Polish
 * and Spanish: public/og/<locale>/<page>.png for the nine pages that have a card of their own (27 files), and
 * public/og/modes/<slug>.jpg with public/og/modes/<pl|es>/<slug>.jpg for every mode page.
 *
 *   npm run og:cards                         all of them
 *   node scripts/generate-og-cards.mjs --locale pl --page gallery     one page's card (either flag alone narrows by that)
 *   node scripts/generate-og-cards.mjs --modes          only the mode pages' cards (--mode songRing,drop: those modes'; --locale narrows)
 *   … --keep-frames                          draws with the frames of an earlier run (.agent-out/og-frames), after a change of the
 *                                            words or of the drawing; a frame that is not there is rendered
 *
 * --- plate-redesign --- A card is paper with its title in the narrow width and one dark plate at the right, a frame of a run in
 * the house look (scripts/lib/og-card.mjs draws it, scripts/lib/clip-frames.mjs renders the frame). The frames come from the
 * page itself, so the script needs an export served (BASE_URL, default http://localhost:3000 plus NEXT_PUBLIC_BASE_PATH), built
 * with the live address, which the frames' watermark prints:
 *   NEXT_PUBLIC_SITE_DOMAIN=jumpingballslive.com npm run build && npm start
 *
 *  - A page's title and line are the `Seo.card.<page>` messages of messages/<locale>.json (the copy rules of docs/COPY-STYLE.md: at
 *    most 42 and 80 characters), with {siteName} filled in. No number of modes or version is drawn: a committed picture would go
 *    stale with the next release. A mode's are its name and its one-line description, `Modes.<mode>`.
 *  - src/lib/seo.ts (OG_CARD_PAGES) names the same pages; tests/seo.test.ts checks that the lists agree, that every card exists
 *    and is a 1200x630 PNG. public/og.png (scripts/generate-og.mjs) is the card of the pages without one.
 *  - A mode's card is a JPEG and the same moment in every language (MODE_FRAMES; a mode without a row shows its run at 40 %).
 * Run it after changing the copy, the icon, the clip's look or the design, and commit the pictures. CHROME_PATH points at another
 * Chromium.
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { loadDotEnv } from "./dotenv.mjs";
import { loadStartLooks, openClipFrames } from "./lib/clip-frames.mjs";
import { CARD_CROP, CARD_HEIGHT, CARD_WIDTH, SITE_NAME, drawCard } from "./lib/og-card.mjs";

loadDotEnv();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.env.BASE_URL || `http://localhost:3000${process.env.NEXT_PUBLIC_BASE_PATH || ""}`).replace(/\/+$/, "");
const FRAMES = path.join(root, ".agent-out", "og-frames");

const LOCALES = ["en", "pl", "es"];
/** The pages with a card: OG_CARD_PAGES in src/lib/seo.ts. */
const PAGES = ["home", "simulator", "gallery", "download", "pricing", "about", "tiktok-ball-videos", "changelog", "press"];
/** The run on each page's plate: the mode, and the second of its start look ("end": its last frame, the verdict). */
const PAGE_FRAMES = {
  home: { mode: "classic", at: 3 },
  simulator: { mode: "portal", at: 3 },
  gallery: { mode: "pendulum", at: "end" },
  download: { mode: "multiply", at: 12 },
  pricing: { mode: "shatter", at: 3 },
  about: { mode: "paint", at: 3 },
  "tiktok-ball-videos": { mode: "collide", at: 3 },
  changelog: { mode: "polyrhythm", at: 3 },
  press: { mode: "drop", at: 3 },
};
/**
 * The second of each mode's run its own card shows, where 40 % of it is not the best moment; `up`: the crop starts that much
 * higher. Take a moment a quarter of a second or more after the count changed: a count just struck is larger and touches its label.
 */
const MODE_FRAMES = {
  accumulation: { at: 24, seed: 15 }, // (seven balls frozen and one on the way: seed 1 is out at once)
  battle: { at: 3 },
  beatDrop: { at: 12.25 },
  beatMachine: { at: 12.3 },
  brickRebuild: { at: 3 },
  classic: { at: 3 },
  collide: { at: 3 },
  colorMatch: { at: 3 },
  colourSort: { at: 3 },
  drop: { at: 3 },
  fightLeague: { at: 12.3, seed: 18 }, // --- heavy-rules --- (the mode card's moment: the big hammer lands, 24 against 24)
  glass: { at: 3 },
  hoops: { up: 36 }, // (a line over a headline that takes two lines in Polish and Spanish)
  illusion: { at: 3 },
  journey: { at: 3 },
  landClaim: { at: 3.3 },
  maze: { at: 6 },
  multipliers: { at: 2 },
  polyrhythm: { at: 3 },
  powerLayers: { at: 5 },
  race: { at: 5 },
  runner: { at: 12.7 },
  sandPlate: { at: 3 },
  shatter: { at: 5.25 },
  starChords: { at: 11.3 },
  target: { at: 3 },
  territory: { at: 3 },
};

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const onlyLocale = flag("locale");
const onlyPage = flag("page");
const onlyModes = flag("mode")?.split(",").filter(Boolean); // --- mode-pages ---
const modesOnly = args.includes("--modes") || !!onlyModes;
const keepFrames = args.includes("--keep-frames");
const looks = await loadStartLooks();
if ((onlyLocale && !LOCALES.includes(onlyLocale)) || (onlyPage && !PAGES.includes(onlyPage)) || onlyModes?.some((mode) => !looks.MODE_IDS.includes(mode))) {
  console.error(`generate-og-cards: unknown --locale, --page or --mode (locales: ${LOCALES.join(", ")}; pages: ${PAGES.join(", ")}; modes: ${looks.MODE_IDS.join(", ")})`);
  process.exit(1);
}

const fill = (text) => text.replaceAll("{siteName}", SITE_NAME);
/** A mode's address word: the id in kebab case (src/lib/modePages.ts modeSlug). */
const modeSlug = (mode) => mode.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Every card of this run: its file, its words, its frame. */
const cards = [];
for (const locale of LOCALES) {
  if (onlyLocale && locale !== onlyLocale) continue;
  const messages = JSON.parse(fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"));
  const words = (at, title, sub) => {
    if (title && sub) return { title: fill(title), sub: fill(sub) };
    console.error(`generate-og-cards: messages/${locale}.json has no words for ${at}`);
    process.exit(1);
  };
  for (const name of modesOnly ? [] : PAGES) {
    if (onlyPage && name !== onlyPage) continue;
    const card = messages.Seo?.card?.[name];
    const text = words(`Seo.card.${name}`, card?.title, card?.sub);
    if ([...text.title].length > 42 || [...text.sub].length > 80) console.warn(`generate-og-cards: ${locale}/${name} is over the copy budget (title 42, line 80): ${[...text.title].length} / ${[...text.sub].length}`);
    cards.push({ file: `public/og/${locale}/${name}.png`, ...text, frame: { locale, seed: 1, ...PAGE_FRAMES[name] } });
  }
  // --- mode-pages --- the mode pages' cards (the whole set, unless --page narrows the run to a page's)
  for (const mode of onlyPage && !modesOnly ? [] : looks.MODE_IDS) {
    if (onlyModes && !onlyModes.includes(mode)) continue;
    const m = messages.Modes?.[mode];
    const at = Math.round(0.4 * looks.startSettings(mode).recordingDuration * 10) / 10;
    cards.push({ file: `public/og/modes/${locale === "en" ? "" : `${locale}/`}${modeSlug(mode)}.jpg`, ...words(`Modes.${mode}`, m?.name, m?.description), frame: { locale, mode, seed: 1, at, ...MODE_FRAMES[mode] } });
  }
}

/** The frame of a card, from .agent-out/og-frames with --keep-frames, else rendered (once a run: two cards may share one). */
const rendered = new Set();
let clips = null;
async function frameOf(frame) {
  const file = path.join(FRAMES, `${frame.locale}-${frame.mode}-${frame.seed}-${frame.at}${frame.up ? `-up${frame.up}` : ""}.png`);
  if (!rendered.has(file) && !(keepFrames && fs.existsSync(file))) {
    clips ??= await openClipFrames(BASE);
    const png = await clips.frame({ ...frame, crop: { ...CARD_CROP, y: CARD_CROP.y - (frame.up ?? 0) } });
    fs.mkdirSync(FRAMES, { recursive: true });
    fs.writeFileSync(file, png);
    rendered.add(file);
  }
  return fs.readFileSync(file);
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: CARD_WIDTH, height: CARD_HEIGHT }, deviceScaleFactor: 1 });
  for (const card of cards) {
    try {
      const { picture, size } = await drawCard(page, { ...card, frame: await frameOf(card.frame) }, card.file.endsWith(".png") ? "png" : "jpeg");
      const file = path.join(root, card.file);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, picture);
      console.log(`generate-og-cards: wrote ${card.file} (${(picture.length / 1024).toFixed(1)} KB, title ${size} px, ${card.frame.mode} at ${card.frame.at})`);
    } catch (err) {
      failed++;
      console.error(`generate-og-cards: ${card.file}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
} finally {
  await browser.close();
  await clips?.close();
}
if (failed) process.exit(1);
