// Round four (M1.2, D12): Maze Escape's start look – own-colour trails a shade darker than their racers, the banner's caption left to
// the red trail, and a scoreboard that reads (mazeRenderer.ts). Draw-only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { sentenceCase } from "@/components/simulator/clipType";
import { DEFAULT_MAZE_LABELS, MAZE_OWN_TRAIL_CONTRAST, MAZE_OWN_TRAIL_MIX, MAZE_OWN_TRAIL_MIX_MAX, MazeLayer, mazeHudFont, mazeOwnTrailColor, type MazeRenderOptions } from "@/components/simulator/mazeRenderer";
import { contrast, luminance } from "@/components/simulator/endBanner";
import { MZ_PALETTE, DEFAULT_MAZE_SETTINGS } from "@/lib/physics/modes/maze";
import { clipStartSettings, isLookOnlyField } from "@/lib/clipPacing";
import { startSettings } from "@/lib/studioLooks";
import { defaultSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { createEngineForSettings } from "@/lib/simulation/finder";

/**
 * --- maze-own-trails --- (round four M1.2, D12) Maze Escape's start look paints each racer's corridors in a darker shade of its own
 * colour – a map of who went where – where the racer used to vanish on its own colour; the "blood" caption stays with the red
 * trail; and (--- maze-scoreboard ---) the HUD's type starts at max(9, 2.4 % of the square) and takes two lines a racer where that
 * reads larger in the band beside the maze. Draw-only: the races and their fingerprints are tests/maze.test.ts's and extras'.
 */

const PHONE = { width: 450, height: 450 };
const FIELD = "#050807";

afterEach(() => {
  vi.unstubAllGlobals();
});

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const lum = (hex: string) => luminance(...rgb(hex));
/** `color` mixed `k` of the way toward the field's near-black, as the renderer mixes it. */
const mixed = (color: string, k: number) => {
  const c = rgb(color);
  const f = rgb(FIELD);
  return `#${c.map((v, i) => Math.round(v + (f[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
};

describe("--- maze-own-trails --- the own-colour trail", () => {
  it("is each palette racer's colour darkened just enough to stand 3:1 against it (45 % toward the field at least)", () => {
    expect([MAZE_OWN_TRAIL_MIX, MAZE_OWN_TRAIL_MIX_MAX, MAZE_OWN_TRAIL_CONTRAST]).toEqual([0.45, 0.85, 3]);
    for (const { name, color } of MZ_PALETTE) {
      const trail = mazeOwnTrailColor(color);
      expect(contrast(lum(color), lum(trail)), name).toBeGreaterThanOrEqual(3);
      expect(lum(trail), name).toBeLessThan(lum(color));
      // the least mix of the 5 % steps from 45 % that reaches 3:1: the trail keeps as much of the racer's colour as it can
      const steps = Array.from({ length: 9 }, (_, i) => Math.round((0.45 + 0.05 * i) * 100) / 100);
      const k = steps.find((s) => mixed(color, s) === trail);
      expect(k, name).toBeDefined();
      if (k! > 0.45) expect(contrast(lum(color), lum(mixed(color, k! - 0.05))), name).toBeLessThan(3);
    }
  });

  it("stops at 85 % toward the field for a roster colour too dark to reach 3:1, and is the same for the same colour", () => {
    expect(mazeOwnTrailColor("#1d4ed8")).toBe(mixed("#1d4ed8", 0.85));
    expect(mazeOwnTrailColor("#000000")).toBe(mixed("#000000", 0.85));
    expect(mazeOwnTrailColor("#ff2d95")).toBe(mazeOwnTrailColor("#ff2d95"));
  });

  it("is the start look's (a look-only field), while the link base keeps the red trail", () => {
    expect(startSettings("maze").mzTrailOwn).toBe(true);
    expect(clipStartSettings("maze")).toMatchObject({ mzFirstOut: true, mzDuration: 25, mzCols: 14, mzTrailOwn: true });
    expect(isLookOnlyField("mzTrailOwn")).toBe(true);
    expect([defaultSettings("maze").mzTrailOwn, defaultSettings("maze").mzTrailColor, DEFAULT_MAZE_SETTINGS.trailOwn]).toEqual([false, "#e0202e", false]);
    expect(settingsToSearchParams(startSettings("maze")).get("mzto")).toBe("1");
  });
});

/** A 2D context that records the texts drawn (with their font) and every fill and stroke colour set; everything else is a no-op. */
function recordingCtx() {
  const texts: { text: string; x: number; y: number; font: string }[] = [];
  const colors = new Set<string>();
  const target: Record<string, unknown> = {
    font: "",
    fillText: (text: string, x: number, y: number) => texts.push({ text: String(text), x, y, font: String(target.font) }),
    measureText: (text: string) => ({ width: 0.6 * (Number(/(\d+)px/.exec(String(target.font))?.[1]) || 10) * String(text).length }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const ctx = new Proxy(target, {
    get: (t, key) => (typeof key === "string" && !(key in t) ? (t[key] = () => {}) : t[key as string]),
    set: (t, key, value) => {
      if ((key === "fillStyle" || key === "strokeStyle") && typeof value === "string") colors.add(value);
      t[key as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  return { ctx, texts, colors };
}

/** A run of `settings` in a world, played to its end (or `untilMs`): the engine and the maze's view. */
function played(settings: SimulatorSettings, seed: number, world = PHONE, untilMs = Infinity) {
  const request = finderRequestOfSettings(settings, world, 70);
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  const view = engine.getMazeView();
  while (!engine.isSimulationFinished() && engine.getElapsedMs() < untilMs) {
    engine.update(1000 / 60, 0);
    engine.consumeSoundEvents();
  }
  return { engine, view };
}

/** What the stage and the overlay draw of a run at `nowMs` (the run's end by default). */
function drawn(settings: SimulatorSettings, seed: number, world = PHONE, untilMs = Infinity) {
  const { engine, view } = played(settings, seed, world, untilMs);
  const layer = new MazeLayer();
  const rec = recordingCtx();
  const o: MazeRenderOptions = { dpr: 1, roster: [], showNames: false, showWallGlow: true, labels: DEFAULT_MAZE_LABELS, nowMs: engine.getElapsedMs(), ...world };
  layer.drawStage(rec.ctx, view, engine.getBalls(), o);
  const stageColors = new Set(rec.colors);
  rec.texts.length = 0;
  layer.drawOverlay(rec.ctx, view, o, { inset: 0, teamBanner: false });
  return { view, layer, stageColors, texts: rec.texts, drawn: rec.texts.map((t) => t.text) };
}

const startLook = () => settingsFromSearchParams(new URLSearchParams(`mode=maze&${settingsToSearchParams(startSettings("maze")).toString()}`));
const redLook = (): SimulatorSettings => ({ ...startLook(), mzTrailOwn: false }); // (the start look's run with the link base's red trail)
const px = (font: string) => Number(/(\d+)px/.exec(font)?.[1]);

describe("--- maze-own-trails --- the start look on the canvas", () => {
  it("paints each racer's trail in its own darker shade, and the red link base in red", () => {
    const own = drawn(startLook(), 1);
    expect(own.view.settings.trailOwn).toBe(true);
    for (let i = 0; i < own.view.count; i++) expect(own.stageColors.has(mazeOwnTrailColor(MZ_PALETTE[i].color)), MZ_PALETTE[i].name).toBe(true);
    expect(own.stageColors.has(DEFAULT_MAZE_SETTINGS.trailColor)).toBe(false);
    const red = drawn(redLook(), 1);
    expect(red.stageColors.has(DEFAULT_MAZE_SETTINGS.trailColor)).toBe(true);
    for (let i = 0; i < red.view.count; i++) expect(red.stageColors.has(mazeOwnTrailColor(MZ_PALETTE[i].color))).toBe(false);
  });

  it("leaves the 'blood' caption to the red trail: the banner over own trails says who escaped and when", () => {
    const own = drawn(startLook(), 1);
    expect(own.view.verdict).toBe("exit");
    expect(own.layer.bannerDrawn).toBe(true);
    expect(own.drawn.some((t) => t.endsWith("escaped"))).toBe(true);
    expect(own.drawn).not.toContain(DEFAULT_MAZE_LABELS.caption);
    const red = drawn(redLook(), 1);
    expect(red.drawn).toContain(DEFAULT_MAZE_LABELS.caption);
  });

  // --- tone-sweep --- (round five, M1 review) The caption is the maze's rule now, "first ball out wins": under a TIME'S UP,
  // where no ball got out, it would contradict the verdict. It stands under an escape only, on the red trail too.
  it("draws the maze's rule under an escape only: a TIME'S UP banner says who got closest and no rule", () => {
    const timeUp = drawn({ ...redLook(), mzCols: 40, mzBalls: 3, mzDuration: 10 }, 4);
    expect(timeUp.view.verdict).toBe("time");
    expect(timeUp.layer.bannerDrawn).toBe(true);
    expect(timeUp.drawn).toContain(DEFAULT_MAZE_LABELS.timeUp);
    expect(timeUp.drawn.join(" ")).toMatch(/ got closest$/); // (the line wraps in the phone's square: "SNOW got", "closest")
    expect(timeUp.drawn).not.toContain(DEFAULT_MAZE_LABELS.caption);
  });
});

describe("--- maze-scoreboard --- the HUD reads", () => {
  it("starts at max(9, 2.4 % of the square): 10.8 px at the phone's 450 square, 25.9 at 1080 (it was 7 and 15.7)", () => {
    expect(mazeHudFont(450)).toBeCloseTo(10.8, 9);
    expect(mazeHudFont(1080)).toBeCloseTo(25.92, 9);
    expect(mazeHudFont(300)).toBe(9);
  });

  it("takes two lines a racer in the phone's band, its type at least 10 px, beside the maze and clear of it", () => {
    for (const world of [PHONE, { width: 800, height: 450 }, { width: 1080, height: 1080 }]) {
      const where = `${world.width}×${world.height}`;
      const run = drawn(startLook(), 1, world, 3000);
      const side = Math.min(world.width, world.height);
      expect(run.layer.hudDrawn, where).toBe(true);
      expect(run.layer.hudStacked, where).toBe(true);
      expect(run.layer.hudFont, where).toBeGreaterThanOrEqual(0.95 * mazeHudFont(side));
      expect(run.layer.clear, where).toBe(true);
      // the racers' names drawn at the HUD's font, right of the maze (and its glow)
      const f = run.view.field;
      for (let i = 0; i < run.view.count; i++) {
        const name = run.texts.find((t) => t.text === sentenceCase(MZ_PALETTE[i].name)); // --- plate-redesign --- (the canvas writes a palette name in sentence case: "Snow")
        expect(name, `${where} ${MZ_PALETTE[i].name}`).toBeDefined();
        expect(px(name!.font), where).toBeGreaterThanOrEqual(side === 450 ? 10 : 0.95 * mazeHudFont(side));
        expect(name!.x, where).toBeGreaterThan(f.left + f.width);
      }
    }
  });

  it("two lines a racer up to the height they may take (eight racers too); one line again where two would read smaller", () => {
    const race = (n: number) => drawn({ ...startLook(), mzBalls: n }, 1, PHONE, 3000);
    const eight = race(8);
    expect([eight.view.count, eight.layer.hudStacked, eight.layer.clear]).toEqual([8, true, true]);
    expect(eight.layer.hudFont).toBeGreaterThanOrEqual(10);
    // twenty racers: two lines each would not fit above three quarters of the square at a font as big as one line's
    const twenty = race(20);
    expect([twenty.view.count, twenty.layer.hudStacked, twenty.layer.clear]).toEqual([20, false, true]);
    expect(twenty.layer.hudFont).toBeGreaterThanOrEqual(7); // (the one-line rows' font of before, at least)
  });
});
