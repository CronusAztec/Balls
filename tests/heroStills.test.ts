import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { PREVIEW_FROM_SEC, PREVIEW_MODES, createPreviewEngine, drawPreview } from "@/components/site/livePreviewEngine";
import { HERO_STILL_MAX_BYTES, HERO_STILL_SIZE, heroStillPath, heroStillWords, type HeroMode } from "@/lib/heroStills";
import { CLIP } from "@/lib/clipLook";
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
  it("are four square pictures under their weight, one a mode", async () => {
    for (const mode of modes) {
      const file = path.join(ROOT, "public", heroStillPath(mode));
      expect(fs.statSync(file).size, mode).toBeLessThanOrEqual(HERO_STILL_MAX_BYTES);
      const { width, height, format } = await sharp(file).metadata();
      expect([width, height, format], mode).toEqual([HERO_STILL_SIZE, HERO_STILL_SIZE, "webp"]);
    }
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

  it("rests below 1024 px: only the wait loads the engine, and only a scroll or a press ends the rest", () => {
    expect(src).toContain('const STARTS_ITSELF = "(min-width: 1024px)";');
    expect(src).toContain('modulesRef.current ? "live" : wide.matches || awakeRef.current ? "wait" : "rest"');
    expect(src).toMatch(/if \(view !== "wait"\) return;[\s\S]*?for \(const step of ENGINE_STEPS\)/);
    expect(src.match(/of ENGINE_STEPS\)/g)).toHaveLength(1);
    expect(src).toContain('setView((v) => (v === "rest" ? "wait" : v));');
    // (the watch starts at the first scroll: a phone's first screen already holds half the frame)
    expect(src).toContain('window.addEventListener("scroll", onScroll, { passive: true, once: true });');
    expect(src.match(/\bwake\(\)/g)).toHaveLength(3);
  });
});
