/**
 * --- plate-redesign --- Renders the three frames of "How a clip is made" on the home page (src/components/site/HowItWorks.tsx)
 * in en, pl and es, public/home/<locale>/classic-<start|middle|verdict>.webp, 540 × 960 under 40 KB: one run of Classic's start
 * look on seed 1 as its clip shows it, with its question, its counter, its verdict and the free watermark
 * (scripts/lib/clip-frames.mjs, which refuses a frame without the mark). The pricing page shows the middle one too.
 *
 * It needs the exported site served (BASE_URL, default http://localhost:3000 plus NEXT_PUBLIC_BASE_PATH), built for the live
 * address, which the badge prints: NEXT_PUBLIC_SITE_DOMAIN=jumpingballslive.com npm run build && npm start
 * Run: node scripts/generate-home-frames.mjs
 * SWEEP=0:20:1 (from:to:step seconds) writes a picture a second in English to OUT_DIR instead, to pick the moments.
 */
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { openClipFrames } from "./lib/clip-frames.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.env.BASE_URL || `http://localhost:3000${process.env.NEXT_PUBLIC_BASE_PATH || ""}`).replace(/\/+$/, "");
/** The seconds of the three frames: HOW_FRAMES in HowItWorks.tsx prints them (tests/homeFrames.test.ts keeps the two alike). */
const FRAMES = { start: 0, middle: 5, verdict: 14 };
const CROP = { x: 0, y: 0, width: 1080, height: 1920, outWidth: 540, outHeight: 960 };

const clips = await openClipFrames(BASE);
try {
  if (process.env.SWEEP) {
    const [from, to, step] = process.env.SWEEP.split(":").map(Number);
    const out = path.resolve(process.env.OUT_DIR || path.join(os.tmpdir(), "home-frames-sweep"));
    fs.mkdirSync(out, { recursive: true });
    for (let at = from; at <= to + 1e-9; at += step) fs.writeFileSync(path.join(out, `${String(at).padStart(5, "0")}.png`), await clips.frame({ locale: "en", mode: "classic", at, crop: CROP }));
    console.log(`generate-home-frames: wrote ${out}`);
  } else {
    for (const locale of ["en", "pl", "es"]) {
      for (const [name, at] of Object.entries(FRAMES)) {
        const file = `public/home/${locale}/classic-${name}.webp`;
        const made = await clips.encode(await clips.frame({ locale, mode: "classic", at, crop: CROP }), { type: "image/webp", qualities: [0.9, 0.86, 0.82, 0.78, 0.74, 0.7], maxBytes: 40 * 1024 });
        if (!made) throw new Error(`${file}: over 40 KB at every quality`);
        fs.mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
        fs.writeFileSync(path.join(ROOT, file), made.picture);
        console.log(`generate-home-frames: wrote ${file} (${(made.picture.length / 1024).toFixed(1)} KB, q${Math.round(made.quality * 100)}, at ${at} s)`);
      }
    }
  }
} finally {
  await clips.close();
}
