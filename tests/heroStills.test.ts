import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { PREVIEW_FROM_SEC, PREVIEW_MODES, createPreviewEngine, drawPreview } from "@/components/site/livePreviewEngine";
import { HERO_STILL_MAX_BYTES, HERO_STILL_SIZE, heroStillPath, heroStillWords, type HeroMode } from "@/lib/heroStills";
import { CLIP } from "@/lib/clipLook";
import { headPlace } from "@/lib/recording/headBlock";
import { liveBadgeBox, placeLiveBadge } from "@/lib/watermark/liveLayout";
import table from "@/content/heroStills.json";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { fakeCanvas } from "./fakeCanvas";

/*
 * --- plate-redesign --- The hero's still pictures (lib/heroStills.ts, scripts/generate-hero-stills.mjs): each is the first frame
 * of its preview, so a phone that has not asked for the run, and every screen until it plays, shows the clip's own frame with its
 * own words. And the rule that a phone fetches no engine before it is asked for (components/site/LivePreview.tsx).
 */

const ROOT = path.resolve(__dirname, "..");
const modes = PREVIEW_MODES as readonly HeroMode[];
const palette = { background: CLIP.ground, wall: CLIP.bone, ball: CLIP.vermilion };
const firstFrame = (mode: HeroMode) => {
  const { engine, scene } = createPreviewEngine(mode, { hook: "Hook", count: "count" }, "en");
  drawPreview(fakeCanvas(270, 480).getContext("2d") as unknown as CanvasRenderingContext2D, engine, 270, 480, palette, scene);
  return { engine, scene };
};

describe("the hero's stills", () => {
  it("are four 9:16 pictures under their weight, one a mode", async () => {
    for (const mode of modes) {
      const file = path.join(ROOT, "public", heroStillPath(mode));
      expect(fs.statSync(file).size, mode).toBeLessThanOrEqual(HERO_STILL_MAX_BYTES);
      const { width, height, format } = await sharp(file).metadata();
      expect([width, height, format], mode).toEqual([HERO_STILL_SIZE, (HERO_STILL_SIZE * 16) / 9, "webp"]);
    }
  });

  // (the frame of a free visitor is marked, moving or not: the badge stands where the canvas draws it, so it does not come in with it)
  it("carry the free watermark where the live canvas has it, and no words of one language", async () => {
    const width = HERO_STILL_SIZE;
    const height = (width * 16) / 9;
    const box = liveBadgeBox({ area: { x: 0, y: 0, width, height } });
    const square = headPlace(width, height).square;
    for (const mode of modes) {
      const { data, info } = await sharp(path.join(ROOT, "public", heroStillPath(mode))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const ink = { left: Infinity, right: -1, top: Infinity, bottom: -1, lime: 0, over: 0 };
      for (let y = 0; y < height; y++) {
        if (y >= square.y && y < square.y + square.side + 8) continue; // (the run itself)
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * info.channels;
          const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
          if (0.2126 * r + 0.7152 * g + 0.0722 * b < 60) continue;
          if (y < square.y) ink.over++;
          ink.left = Math.min(ink.left, x);
          ink.right = Math.max(ink.right, x);
          ink.top = Math.min(ink.top, y);
          ink.bottom = Math.max(ink.bottom, y);
          if (g > 90 && g - b > 50) ink.lime++;
        }
      }
      expect(ink.over, `${mode}: words over the square`).toBe(0);
      const place = placeLiveBadge(box, ink.right - ink.left + 1, box.height, 0, null, { x: 0, y: 0, width: 0, height: 0, corner: "top-right", free: false });
      expect(place.corner).toBe("bottom-left");
      expect(Math.abs(ink.left - place.x), `${mode}: left`).toBeLessThanOrEqual(2);
      expect(Math.abs(ink.top - place.y), `${mode}: top`).toBeLessThanOrEqual(2);
      expect(Math.abs(ink.bottom + 1 - place.y - place.height), `${mode}: bottom`).toBeLessThanOrEqual(2);
      expect(ink.right - ink.left, `${mode}: width`).toBeGreaterThan(3 * box.height);
      expect(ink.lime, `${mode}: the badge's edge and address`).toBeGreaterThan(100);
    }
    // (the stamp is the canvas's own, not a copy of it)
    const script = fs.readFileSync(path.join(ROOT, "scripts/generate-hero-stills.mjs"), "utf8");
    expect(script).toContain('export { stampLiveFrame } from "./src/lib/watermark/live";');
    expect(script).toMatch(/stampLiveFrame\(\{ canvas: picture, ctx, nowMs: 0, area: \{ x: 0, y: 0, width: picture\.width, height: picture\.height \} \}\);\s*return \{ png: picture\.toDataURL/);
  });

  it("read the count the engine has on the preview's first frame", () => {
    for (const mode of modes) {
      const { scene } = firstFrame(mode);
      expect(table.counts[mode], `${mode}: run node scripts/generate-hero-stills.mjs`).toEqual({ value: scene.head.counter?.value, unit: scene.head.counter?.unit });
    }
  });

  it("hold every hook of the page, whole, at a size of the head block (new words: run node scripts/generate-hero-stills.mjs)", () => {
    for (const [locale, { ClipHooks }] of Object.entries({ en, pl, es })) {
      for (const mode of modes) {
        const hook = ClipHooks[mode];
        expect(Object.keys(table.hooks), `${locale} ${mode}`).toContain(hook);
        const still = heroStillWords(mode, hook);
        expect(still.lines.join(" ").replace(/\u00a0/g, " "), `${locale} ${mode}`).toBe(hook);
        expect(still.lines.length <= 2 && still.size >= 72 && still.size <= 112, `${locale} ${mode}`).toBe(true);
      }
    }
    expect(heroStillWords("classic", "Words the table lacks")).toEqual({ value: "7", unit: "/ 7", size: 96, lines: ["Words the table lacks"] });
  });

  it("open on a frame with something in it: Classic's tail and the hit, before its first ring breaks", () => {
    const { engine, scene } = firstFrame("classic");
    expect(engine.getElapsedMs() / 1000).toBeCloseTo(PREVIEW_FROM_SEC.classic!, 1);
    expect(scene.tail.count).toBeGreaterThan(5);
    expect(engine.getBrokenWalls().size).toBe(0);
    for (let i = 0; i < 90; i++) engine.update(16.666, 0);
    expect(engine.getBrokenWalls().size).toBeGreaterThan(0); // (a second later the page's first event)
  });
});

describe("the hero's plate on a phone", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/components/site/LivePreview.tsx"), "utf8");

  it("gives its place to the canvas at once, on the same frame: no fade with two balls, no words that go out and come back", () => {
    expect(src).toMatch(/<canvas ref=\{canvasRef\} className=\{cx\("absolute inset-0 h-full w-full", drawn \? "opacity-100" : "opacity-0"\)\}/);
    expect(src).toContain("const still = words[picture].still;");
    expect(src).toContain("{words[picture].count}");
    expect(src).not.toMatch(/\{!shown &&/);
  });

  it("rests below 1024 px: only the wait loads the engine, and only a scroll or a press ends the rest", () => {
    expect(src).toContain('const STARTS_ITSELF = "(min-width: 1024px)";');
    expect(src).toContain('modulesRef.current ? "live" : wide.matches || awakeRef.current ? "wait" : "rest"');
    expect(src).toMatch(/if \(view !== "wait"\) return;[\s\S]*?for \(const step of ENGINE_STEPS\)/);
    expect(src.match(/of ENGINE_STEPS\)/g)).toHaveLength(1);
    expect(src).toContain('setView((v) => (v === "rest" ? "wait" : v));');
    // (the watch starts at the first scroll: a phone's first screen already holds half the frame)
    expect(src).toContain('window.addEventListener("scroll", onScroll, { passive: true, once: true });');
    // (and a page that opens scrolled, reloaded or gone back to, has had its first scroll)
    expect(src).toMatch(/if \(window\.scrollY > 0\) onScroll\(\);\s*else window\.addEventListener\("scroll", onScroll/);
    expect(src.match(/\bwake\(\)/g)).toHaveLength(3);
  });
});
