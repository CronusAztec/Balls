// Round three (M2.3): Bouncing Orbs counts down to its first IN PHASE. A rhythm field with the polyrhythm on lands every orb
// together at the end of its cycle (26 s on the page's start look), and for those 26 s the canvas said nothing but "1089
// bouncing orbs". Under that line now: a bar filling towards the moment and the whole seconds left, lime over the last 3 s;
// only with the HUD on, only for a planned moment, gone from the first IN PHASE on, and inside what drawOverlay() returns
// (where the top captions start). Draw-only: the run is the engine's (the fingerprints are tests/extras.test.ts's).
import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_BAR_HEIGHT,
  COUNTDOWN_BAR_MIN_PX,
  COUNTDOWN_BAR_WIDTH,
  COUNTDOWN_LIME_MS,
  DEFAULT_ORB_GRID_LABELS,
  ORB_BANNER_TITLE,
  OrbGridLayer,
  orbCountdownMs,
  orbCountdownText,
} from "@/components/simulator/orbGridRenderer";
import { DEFAULT_ORB_GRID_SETTINGS, type OrbGridSettings, type OrbGridView } from "@/lib/physics/modes/orbGrid";
import { createEngineForSettings, type ModeSettings } from "@/lib/simulation/finder";
import type { PhysicsConfig } from "@/lib/physics/types";

const config: PhysicsConfig = { width: 800, height: 450, gravity: 300, bounce: 1, damping: 0, ballSpeed: 400, rotationSpeed: 1, wallCount: 7, gapSize: 0.4, ballColor: "#ffffff", ballRadius: 8, audioIntensity: 0 };
const step = 1000 / 60;

/** A 12 × 12 field of these settings (the rhythm model, the default) run to `seconds`. */
function viewAt(patch: Partial<OrbGridSettings>, seconds: number): OrbGridView {
  const engine = createEngineForSettings(config, "orbGrid", { orbGrid: { ...DEFAULT_ORB_GRID_SETTINGS, columns: 12, rows: 12, ...patch } } as unknown as ModeSettings, 1);
  while (engine.getOrbGridView().timeMs < seconds * 1000 - 1e-6 && !engine.isSimulationFinished()) {
    engine.update(step, 0);
    engine.consumeSoundEvents();
  }
  return engine.getOrbGridView();
}

interface Call {
  op: string;
  args: number[];
  text?: string;
  fillStyle: string;
  textAlign: string;
  font: string;
}

/** A 2D context that records the fills and texts drawn (with the style they were drawn in); every other call is a no-op. */
function recorder() {
  const calls: Call[] = [];
  const keys = ["fillStyle", "strokeStyle", "globalAlpha", "font", "shadowBlur", "shadowColor", "textAlign", "textBaseline", "lineWidth", "lineCap"];
  const stack: Record<string, unknown>[] = [];
  const ctx: Record<string, unknown> = { fillStyle: "#000000", strokeStyle: "#000000", globalAlpha: 0.6, font: "10px sans-serif", shadowBlur: 0, shadowColor: "", textAlign: "start", textBaseline: "alphabetic", lineWidth: 1, lineCap: "butt" };
  const px = () => Number(/([\d.]+)px/.exec(String(ctx.font))?.[1]);
  const style = () => ({ fillStyle: String(ctx.fillStyle), textAlign: String(ctx.textAlign), font: String(ctx.font) });
  const noop = () => {};
  Object.assign(ctx, {
    save: () => void stack.push(Object.fromEntries(keys.map((k) => [k, ctx[k]]))),
    restore: () => void Object.assign(ctx, stack.pop()),
    measureText: (text: string) => ({ width: 0.55 * px() * text.length }),
    fillRect: (...args: number[]) => void calls.push({ op: "fillRect", args, ...style() }),
    fillText: (text: string, ...args: number[]) => void calls.push({ op: "fillText", args, text, ...style() }),
    fill: () => void calls.push({ op: "fill", args: [], ...style() }),
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    arcTo: noop,
    stroke: noop,
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

/** drawOverlay() on the 800 × 450 world (the square: 450 px from x 175), with what it drew and returned. */
function overlay(view: OrbGridView, timeMs: number, right = false) {
  const { ctx, calls } = recorder();
  const layer = new OrbGridLayer();
  const bottom = layer.drawOverlay(ctx, view, DEFAULT_ORB_GRID_LABELS, 800, 450, 0, right, timeMs);
  return { bottom, calls, layer };
}

// The count line's geometry (drawOverlay's own): its font size, baseline and bottom in the 450 px square.
const side = 450;
const left = 175;
const fs = Math.max(11, 0.034 * side);
const countBaseline = 0.03 * side + fs;
const countBottom = countBaseline + 0.35 * fs;

describe("Bouncing Orbs: the countdown to the first IN PHASE (round three)", () => {
  it("draws a bar 0.3 of the square wide under the count line, filled by the share of the cycle gone, and the seconds left beside it", () => {
    const view = viewAt({ cycle: 26 }, 3);
    expect([view.model, view.cycleMs, view.resolvePlanMs, view.resolveAtMs]).toEqual(["rhythm", 26000, 26000, -1]);
    const { bottom, calls } = overlay(view, 3000);
    const count = calls.find((c) => c.op === "fillText" && c.text === "144 bouncing orbs");
    expect(count).toBeDefined();
    const rects = calls.filter((c) => c.op === "fillRect");
    expect(rects.length).toBe(2);
    const [track, done] = rects;
    const h = Math.max(COUNTDOWN_BAR_MIN_PX, COUNTDOWN_BAR_HEIGHT * side);
    expect(track.args[0]).toBeCloseTo(left + 0.045 * side, 6); // (under the count line's first letter)
    expect(track.args[2]).toBeCloseTo(COUNTDOWN_BAR_WIDTH * side, 6);
    expect(track.args[3]).toBeCloseTo(h, 6);
    expect(h).toBeGreaterThanOrEqual(3);
    expect(h).toBeLessThanOrEqual(4); // (about 3 px: the phone's world is 450 px too)
    expect(done.args[0]).toBeCloseTo(track.args[0], 6);
    expect(done.args[2]).toBeCloseTo((COUNTDOWN_BAR_WIDTH * side * 3) / 26, 6);
    expect(done.fillStyle).toBe("rgba(255, 255, 255, 0.92)");
    // the bar sits under the count line, and the seconds after the bar
    expect(track.args[1]).toBeGreaterThan(countBottom);
    const digits = calls.find((c) => c.op === "fillText" && c.text === "23s");
    expect(digits).toBeDefined();
    expect(digits!.textAlign).toBe("left");
    expect(digits!.args[0]).toBeGreaterThan(track.args[0] + track.args[2]);
    const dfs = Number(/([\d.]+)px/.exec(digits!.font)?.[1]);
    expect(digits!.args[1] - dfs / 2).toBeGreaterThan(countBottom - 1e-9); // (its top under the count line's bottom)
    // the returned bottom – where the top captions start – takes in the bar and the digits
    expect(bottom).toBeGreaterThan(countBottom);
    expect(bottom).toBeGreaterThanOrEqual(track.args[1] + track.args[3]);
    expect(bottom).toBeGreaterThanOrEqual(digits!.args[1] + dfs / 2);
    // and stays above the IN PHASE banner's top (top + 0.12 of the square), the next thing down there
    expect(bottom).toBeLessThan(0.12 * side);
  });

  it("counts whole seconds down, rounded up, and turns lime for the last 3 s", () => {
    expect([orbCountdownText(26000), orbCountdownText(25000.5), orbCountdownText(25000), orbCountdownText(1000), orbCountdownText(1)]).toEqual(["26s", "26s", "25s", "1s", "1s"]);
    const view = viewAt({ cycle: 26 }, 22.5);
    const white = overlay(view, 22500).calls;
    expect(white.find((c) => c.op === "fillText" && c.text === "4s")?.fillStyle).toBe("rgba(255, 255, 255, 0.92)");
    const late = overlay(view, 26000 - COUNTDOWN_LIME_MS + 1).calls;
    const digits = late.find((c) => c.op === "fillText" && c.text === "3s");
    expect(digits?.fillStyle).toBe(ORB_BANNER_TITLE);
    expect(late.filter((c) => c.op === "fillRect")[1].fillStyle).toBe(ORB_BANNER_TITLE);
  });

  it("follows the count line to the right corner when the teams scoreboard holds the left one", () => {
    const view = viewAt({ cycle: 26 }, 3);
    const { bottom, calls } = overlay(view, 3000, true);
    const [track] = calls.filter((c) => c.op === "fillRect");
    expect(track.args[0] + track.args[2]).toBeCloseTo(left + side - 0.045 * side, 6);
    const digits = calls.find((c) => c.op === "fillText" && c.text === "23s");
    expect(digits!.textAlign).toBe("right");
    expect(digits!.args[0]).toBeLessThan(track.args[0]);
    expect(bottom).toBeGreaterThan(countBottom);
  });

  it("keeps clear of the metronome bar in the middle of the square", () => {
    const view = viewAt({ metro: "bar" }, 3);
    expect(view.metroOn).toBe(true);
    const { calls, layer } = overlay(view, 3000);
    const digits = calls.find((c) => c.op === "fillText" && /^\d+s$/.test(c.text ?? ""));
    expect(digits).toBeDefined();
    const dfs = Number(/([\d.]+)px/.exec(digits!.font)?.[1]);
    expect(layer.metroBox.w).toBeGreaterThan(0);
    expect(digits!.args[0] + 0.55 * dfs * digits!.text!.length).toBeLessThan(layer.metroBox.x);
  });

  it("draws nothing with the HUD off", () => {
    const view = viewAt({ cycle: 26, hud: false }, 3);
    expect(orbCountdownMs(view, 3000)).toBe(23000); // (a planned moment: the HUD alone hides it)
    const { bottom, calls } = overlay(view, 3000);
    expect(calls.filter((c) => c.op === "fillRect" || c.op === "fillText")).toEqual([]);
    expect(bottom).toBe(0);
  });

  it("draws no bar without a planned IN PHASE: the polyrhythm off, or the decay model", () => {
    for (const patch of [{ poly: false }, { model: "decay" as const }]) {
      const view = viewAt(patch, 3);
      expect(orbCountdownMs(view, 3000)).toBe(-1);
      const { bottom, calls } = overlay(view, 3000);
      expect(calls.filter((c) => c.op === "fillRect")).toEqual([]);
      expect(calls.filter((c) => c.op === "fillText").map((c) => c.text)).toEqual(["144 bouncing orbs"]);
      expect(bottom).toBeCloseTo(countBottom, 9);
    }
  });

  it("is gone from the first IN PHASE on – the frame's own time there before the engine's step, then the counted moment – and at the end", () => {
    const before = viewAt({ cycle: 26 }, 25.9);
    expect(orbCountdownMs(before, 25900)).toBeCloseTo(100, 6);
    expect(orbCountdownMs(before, 26000)).toBe(-1);
    const after = viewAt({ cycle: 26 }, 27);
    expect([after.resolves, after.resolveAtMs]).toEqual([1, 26000]);
    for (const t of [27000, 40000, 51999]) {
      expect(orbCountdownMs(after, t)).toBe(-1);
      const { bottom, calls } = overlay(after, t);
      expect(calls.filter((c) => c.op === "fillRect")).toEqual([]);
      expect(calls.some((c) => c.op === "fillText" && /^\d+s$/.test(c.text ?? ""))).toBe(false);
      expect(bottom).toBeCloseTo(countBottom, 9);
    }
    // a clip shorter than the cycle: TIME! in the middle, no countdown under the count
    const ended = viewAt({ cycle: 26, maxSec: 10 }, 12);
    expect(ended.finished).toBe(true);
    expect(orbCountdownMs(ended, ended.timeMs)).toBe(-1);
    expect(overlay(ended, ended.timeMs).calls.filter((c) => c.op === "fillRect")).toEqual([]);
  });
});
