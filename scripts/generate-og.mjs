/**
 * Renders public/og.png, the 1200×630 social preview image (Open Graph / Twitter card) of the pages without a card of their own
 * (the legal pages, the feedback form, the account page), in every language: the card of scripts/generate-og-cards.mjs with the
 * site's name for its title and no line under it, beside a run of Classic on its way out.
 *
 * --- plate-redesign --- The frame is a visitor's own (scripts/lib/clip-frames.mjs): the free watermark is on it. It needs the
 * exported site served (BASE_URL, default http://localhost:3000 plus NEXT_PUBLIC_BASE_PATH), built with the live address:
 *   NEXT_PUBLIC_SITE_DOMAIN=jumpingballslive.com npm run build && npm start
 * Run: node scripts/generate-og.mjs
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { loadDotEnv } from "./dotenv.mjs";
import { openClipFrames } from "./lib/clip-frames.mjs";
import { CARD_CROP, CARD_HEIGHT, CARD_WIDTH, SITE_NAME, drawCard } from "./lib/og-card.mjs";

loadDotEnv();
const BASE = (process.env.BASE_URL || `http://localhost:3000${process.env.NEXT_PUBLIC_BASE_PATH || ""}`).replace(/\/+$/, "");
const OUT = path.resolve("public/og.png");

const clips = await openClipFrames(BASE);
const frame = await clips.frame({ locale: "en", mode: "classic", seed: 1, at: 7, crop: CARD_CROP }).finally(() => clips.close());
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: CARD_WIDTH, height: CARD_HEIGHT }, deviceScaleFactor: 1 });
  const { picture } = await drawCard(page, { title: SITE_NAME, frame }, "png");
  fs.writeFileSync(OUT, picture);
  console.log(`wrote ${OUT} (${(picture.length / 1024).toFixed(1)} KB)`);
} finally {
  await browser.close();
}
