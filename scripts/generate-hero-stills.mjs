/**
 * --- plate-redesign --- Renders the four still pictures of the home page's hero, public/home/hero-<mode>.webp: the very first
 * frame of the live preview of each mode (src/components/site/livePreviewEngine.ts), whole but for the words over its square. The
 * page sets the words itself, in its own language (src/components/site/LivePreview.tsx), so what a visitor sees before the run
 * plays, on a phone until they scroll or touch the plate, is the clip's own frame and nothing moves when it starts. That goes for
 * the free watermark too: the live canvas's own last pass (`stampLiveFrame()`, src/lib/watermark/live.ts) stamps each still, badge
 * and tiles, with the live site's address as the share cards name it (scripts/lib/og-card.mjs).
 *
 * The preview's own code is bundled with esbuild (a vitest dependency) and drawn in headless Chromium on an empty page: no
 * build and no served site is needed, and the same code gives the same picture. Lossy WebP, HERO_STILL_SIZE wide, under
 * HERO_STILL_MAX_BYTES (src/lib/heroStills.ts): the quality steps down until it fits.
 *
 * With the pictures it writes src/content/heroStills.json, what the page needs to set the words where the clip's head block has
 * them: the count on that frame and, for each of the four hooks in en, pl and es, its size and its line breaks as the block's own
 * fit gives them in the site's own font. Run it again after a change of those hooks (ClipHooks in messages/), of the preview's
 * runs or of the head block; tests/heroStills.test.ts fails on a hook the file does not hold and on a count that moved.
 *
 * Run: node scripts/generate-hero-stills.mjs
 * SWEEP=1:4:0.25 (from:to:step seconds) with MODES=classic writes a picture a second to OUT_DIR instead, to pick a moment.
 */
import { chromium } from "playwright";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp"; // (it comes with Next)
import { CARD_DOMAIN } from "./lib/og-card.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esbuild = await import("esbuild");
const { outputFiles } = await esbuild.build({
  stdin: {
    contents: 'export * from "./src/components/site/livePreviewEngine"; export * from "./src/lib/heroStills"; export { CLIP } from "./src/lib/clipLook"; export { headPlace, headLayout } from "./src/lib/recording/headBlock"; export { FONT_FACES } from "./src/app/fonts"; export { stampLiveFrame } from "./src/lib/watermark/live";',
    resolveDir: ROOT,
    loader: "ts",
  },
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  globalName: "hero",
  target: "es2022",
  alias: { "@": path.join(ROOT, "src") },
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_SITE_DOMAIN": JSON.stringify(CARD_DOMAIN), "process.env": "{}" },
  logLevel: "error",
});

const sweep = process.env.SWEEP ? process.env.SWEEP.split(":").map(Number) : null;
const only = process.env.MODES ? process.env.MODES.split(",") : null;
const outDir = sweep ? path.resolve(process.env.OUT_DIR || path.join(os.tmpdir(), "hero-stills-sweep")) : path.join(ROOT, "public", "home");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.warn(`  page error: ${e.message}`));
  await page.addScriptTag({ content: outputFiles[0].text });
  const { modes, maxBytes } = await page.evaluate(() => ({ modes: window.hero.PREVIEW_MODES, maxBytes: window.hero.HERO_STILL_MAX_BYTES }));
  // (the site's own faces, from src/fonts)
  const fonts = Object.fromEntries(fs.readdirSync(path.join(ROOT, "src", "fonts")).filter((f) => f.endsWith(".woff2")).map((f) => [f, fs.readFileSync(path.join(ROOT, "src", "fonts", f)).toString("base64")]));
  await page.evaluate(async (fonts) => {
    for (const { family, file, weight, stretch, range } of window.hero.FONT_FACES) {
      const face = new FontFace(family, `url(data:font/woff2;base64,${fonts[file]})`, { weight, stretch, unicodeRange: range });
      document.fonts.add(await face.load());
    }
  }, fonts);
  const table = { counts: {}, hooks: {} };
  for (const mode of modes.filter((m) => !only || only.includes(m))) {
    const times = sweep ? Array.from({ length: Math.floor((sweep[1] - sweep[0]) / sweep[2] + 1e-9) + 1 }, (_, i) => sweep[0] + i * sweep[2]) : [undefined];
    for (const at of times) {
      const still = await page.evaluate(
        ({ mode, at }) => {
          const { createPreviewEngine, drawPreview, headPlace, stampLiveFrame, CLIP, HERO_STILL_SIZE: size } = window.hero;
          const { engine, scene } = createPreviewEngine(mode, { hook: "", count: "" }, "en", at);
          const frame = document.createElement("canvas");
          frame.width = size;
          frame.height = Math.round((size * 16) / 9);
          drawPreview(frame.getContext("2d"), engine, frame.width, frame.height, { background: CLIP.ground, wall: CLIP.bone, ball: CLIP.vermilion }, scene);
          const { square } = headPlace(frame.width, frame.height);
          const picture = document.createElement("canvas");
          picture.width = frame.width;
          picture.height = frame.height;
          const ctx = picture.getContext("2d");
          ctx.fillStyle = CLIP.ground;
          ctx.fillRect(0, 0, picture.width, picture.height);
          ctx.drawImage(frame, square.x, square.y, square.side, square.side, square.x, square.y, square.side, square.side);
          stampLiveFrame({ canvas: picture, ctx, nowMs: 0, area: { x: 0, y: 0, width: picture.width, height: picture.height } });
          return { png: picture.toDataURL("image/png"), count: scene.head.counter, sec: engine.getElapsedMs() / 1000 };
        },
        { mode, at },
      );
      const file = path.join(outDir, sweep ? `${mode}-${at.toFixed(2)}.webp` : `hero-${mode}.webp`);
      const png = Buffer.from(still.png.slice(still.png.indexOf(",") + 1), "base64");
      let quality = 92;
      let webp = await sharp(png).webp({ quality, effort: 6 }).toBuffer();
      while (webp.length > maxBytes && quality > 52) webp = await sharp(png).webp({ quality: (quality -= 4), effort: 6 }).toBuffer();
      if (webp.length > maxBytes) throw new Error(`${mode}: ${webp.length} bytes at quality ${quality}, over HERO_STILL_MAX_BYTES`);
      fs.writeFileSync(file, webp);
      if (!sweep) table.counts[mode] = { value: still.count.value, unit: still.count.unit };
      console.log(`${path.relative(ROOT, file)}  ${(webp.length / 1024).toFixed(1)} KB (q ${quality})  at ${still.sec.toFixed(2)} s  ${JSON.stringify(still.count)}`);
    }
  }
  if (!sweep && !only) {
    for (const locale of ["en", "pl", "es"]) {
      const { ClipHooks, Simulator } = JSON.parse(fs.readFileSync(path.join(ROOT, "messages", `${locale}.json`), "utf8"));
      const labels = { classic: "canvasRingsLeft", multiply: "canvasBalls", drop: "canvasHouseDropSettled", grow: "canvasGrowShare" }; // (Hero.tsx)
      for (const mode of modes) {
        const words = { hook: ClipHooks[mode], count: Simulator[labels[mode]] };
        table.hooks[words.hook] = await page.evaluate(
          ({ mode, words, locale }) => {
            const { createPreviewEngine, drawPreview, headLayout, headPlace, CLIP } = window.hero;
            const { engine, scene } = createPreviewEngine(mode, words, locale);
            const canvas = document.createElement("canvas");
            canvas.width = 1080;
            canvas.height = 1920;
            const ctx = canvas.getContext("2d");
            drawPreview(ctx, engine, 1080, 1920, { background: CLIP.ground, wall: CLIP.bone, ball: CLIP.vermilion }, scene);
            const { size, lines } = headLayout(ctx, scene.head, headPlace(1080, 1920).geometry);
            return { size, lines };
          },
          { mode, words, locale },
        );
        console.log(`${locale} ${mode}: ${JSON.stringify(table.hooks[words.hook])}`);
      }
    }
    fs.writeFileSync(path.join(ROOT, "src", "content", "heroStills.json"), `${JSON.stringify(table, null, 2)}\n`);
  }
} finally {
  await browser.close();
}
