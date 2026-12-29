/**
 * --- plate-redesign --- Frames of a run as its clip shows them, for the picture scripts (scripts/generate-og-cards.mjs,
 * scripts/generate-og.mjs and the mode pages' tall pictures of scripts/generate-mode-previews.mjs): a mode's start look, or the link given, which is the house look, rendered by the page's own fast export in headless
 * Chromium (window.__jumpingBallsBot.renderLink), so a frame is a frame of the 9:16 clip a visitor would get, the words above
 * the picture included, and the same on every machine.
 *
 * It renders as a visitor without Pro: every frame carries the free watermark, and one that does not is refused. The badge
 * prints the address of the served build, so build that export for the live address:
 *   NEXT_PUBLIC_SITE_DOMAIN=jumpingballslive.com npm run build
 * No clip is kept: the frame wanted is read on its way into the encoder, and the encoder is given one frame in thirty.
 */
import { chromium } from "playwright";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Runs in the page before its scripts: `window.__clipFrame` says what to keep, the encoder's input is where it is taken. */
function watchEncoder() {
  const watch = (window.__clipFrame = { at: 0, crop: null, picture: null, last: null, seen: 0 });
  const encode = window.VideoEncoder.prototype.encode;
  const picture = (frame) => {
    const { crop } = watch;
    const k = frame.displayWidth / 1080;
    const canvas = document.createElement("canvas");
    canvas.width = crop.outWidth;
    canvas.height = crop.outHeight;
    const g = canvas.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(frame, crop.x * k, crop.y * k, crop.width * k, crop.height * k, 0, 0, crop.outWidth, crop.outHeight);
    return canvas.toDataURL("image/png");
  };
  window.VideoEncoder.prototype.encode = function (frame) {
    if (watch.at === "end") {
      watch.last?.close();
      watch.last = frame.clone();
    } else if (!watch.picture && frame.timestamp / 1e6 >= watch.at - 1e-6) watch.picture = picture(frame);
    if (watch.seen++ % 30 === 0) encode.call(this, frame, { keyFrame: true });
  };
  window.__clipFrameTake = () => {
    if (watch.last) {
      watch.picture = picture(watch.last);
      watch.last.close();
      watch.last = null;
    }
    return watch.picture;
  };
}

/** The start looks (src/lib/studioLooks.ts), bundled for Node with esbuild (a vitest dependency), as generate-mode-previews.mjs does. */
export async function loadStartLooks() {
  const esbuild = await import("esbuild");
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "start-looks-"));
  const outfile = path.join(folder, "looks.mjs");
  try {
    await esbuild.build({
      stdin: { contents: 'export { startQuery, startSettings } from "./src/lib/studioLooks"; export { MODE_IDS } from "./src/lib/physics/types";', resolveDir: ROOT, loader: "ts" },
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node20",
      outfile,
      alias: { "@": path.join(ROOT, "src") },
      logLevel: "error",
    });
    return await import(pathToFileURL(outfile).href);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * Opens a browser on the export served at `base`. `frame({ locale, mode, seed, at, crop })` resolves with a PNG (Buffer):
 * second `at` of the mode's start look on `seed`, or its last frame ("end"), cut to `crop`: { x, y, width, height } in the px of
 * a 1080 × 1920 frame, { outWidth, outHeight } the picture's size. With `query` (a studio link's, without "?") the frame is that
 * link's clip, at the link's own length. `encode(png, { type, qualities, maxBytes, size })` writes a frame as `type` at the first of the
 * qualities that keeps it under `maxBytes` ({ picture, quality }), or null where none does; `size` ({ width, height }) scales it first.
 */
export async function openClipFrames(base) {
  const looks = await loadStartLooks();
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block" });
  await context.addInitScript(watchEncoder);
  async function frame({ locale, mode, seed = 1, at, crop, query: link }) {
    if (!looks.MODE_IDS.includes(mode)) throw new Error(`no mode ${mode}`);
    const page = await context.newPage();
    try {
      const query = link ?? looks.startQuery(mode);
      await page.goto(`${base}/${locale}/simulator/?${query}`, { waitUntil: "load", timeout: 60000 }).catch(() => {
        throw new Error(`nothing is served at ${base}: build the site and serve it first (npm run build, npm start)`);
      });
      await page.waitForFunction(() => !!window.__jumpingBallsStill?.ready() && !!window.__jumpingBallsBot?.renderLink, null, { timeout: 60000 });
      // a visitor's page: the export seals what it renders with the watermark unless a licence is stored, and none is in this browser
      await page.waitForFunction(() => ["free", "pro"].includes(window.__jumpingBallsBot.licence().status), null, { timeout: 30000 });
      const taken = await page.evaluate(
        async ({ link, seconds, seed, at, crop }) => {
          Object.assign(window.__clipFrame, { at, crop });
          const free = window.__jumpingBallsBot.licence().status === "free";
          let done = null;
          const clip = window.__jumpingBallsBot.renderLink(link, { seconds, seed }).then((r) => (done = r));
          // a frame inside the run ends the wait: the page is closed on the rest of the clip
          while (!done && !window.__clipFrame.picture) await Promise.race([clip, new Promise((r) => setTimeout(r, 100))]);
          const picture = window.__clipFrameTake();
          return { picture, marked: done ? done.result?.watermarked === true : free, error: done && done.status !== "done" ? done.error : null };
        },
        { link: `?${query}`, seconds: link ? undefined : looks.startSettings(mode).recordingDuration, seed, at, crop },
      );
      if (taken.error) throw new Error(`${mode}: the clip was not rendered (${taken.error})`);
      if (!taken.marked) throw new Error(`${mode}: the frame carries no watermark, so it is not used`);
      if (!taken.picture) throw new Error(`${mode}: the clip ends before ${at} s`);
      return Buffer.from(taken.picture.slice(taken.picture.indexOf(",") + 1), "base64");
    } finally {
      await page.close();
    }
  }
  async function encode(png, { type, qualities, maxBytes, size = null }) {
    const page = await context.newPage();
    try {
      const written = await page.evaluate(
        async ({ source, type, qualities, maxBytes, size }) => {
          const img = new Image();
          img.src = source;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = size?.width ?? img.naturalWidth;
          canvas.height = size?.height ?? img.naturalHeight;
          const g = canvas.getContext("2d");
          g.imageSmoothingQuality = "high";
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          for (const quality of qualities) {
            const data = canvas.toDataURL(type, quality);
            if (!data.startsWith(`data:${type}`)) return null;
            if (atob(data.slice(data.indexOf(",") + 1)).length < maxBytes) return { data, quality };
          }
          return null;
        },
        { source: `data:image/png;base64,${png.toString("base64")}`, type, qualities, maxBytes, size },
      );
      return written && { picture: Buffer.from(written.data.slice(written.data.indexOf(",") + 1), "base64"), quality: written.quality };
    } finally {
      await page.close();
    }
  }
  return { frame, encode, close: () => browser.close() };
}
