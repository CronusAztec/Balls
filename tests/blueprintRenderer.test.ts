import { describe, expect, it, vi } from "vitest";
import { createEngineForSettings, type ModeSettings } from "@/lib/simulation/finder";
import { modeSettingsOfSettings } from "@/lib/bot/finderRequest";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import type { PhysicsConfig } from "@/lib/physics/types";
import { TileField } from "@/lib/physics/tiles";
import { BANNER_POP_SEC, BlueprintDataset, BlueprintLayer, CALM_FLASH_RADIUS, CLOCK_LAST_SEC, CORNER_MIN_SCALE, CROWNED_MAX, CROWNED_RING, DEFAULT_BLUEPRINT_LABELS, LayerCache, RING_BREAK_SEC, RING_SHARDS, bannerPop, crownedBalls, endSub, endTitle, fillResultLine, mixHex, overlayPlacement, recorderSquare } from "@/components/simulator/blueprintRenderer";
import { beginHead, emptyHead, endHead } from "@/lib/recording/headBlock"; // --- plate-redesign ---
import { BLUEPRINT_CATALOG_IDS, catalogBlueprint, encodeBlueprint, sanitizeBlueprint } from "@/lib/blueprint"; // --- blueprint-catalog-m23 --- (catalogBlueprint)
import { WALL_HALF } from "@/lib/blueprint/runtime/world";
import { TilesLayer, crackHash, traceCracks } from "@/components/simulator/tilesRenderer";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- blueprint --- Mode Lab's canvas drawing (components/simulator/blueprintRenderer.ts) without a browser: the still
 * layers come from offscreen bitmaps (built once for a held geometry, rebuilt at once when the tiles change, never on a
 * rotated view), so a frame of a running game sets no blur on the page's canvas; a damaged tile cracks, one crack per shade,
 * the same lines every frame; the end banner pops in on the run's clock and says the catalog game's own line; the canvas'
 * dataset carries the banner and the HUD for the smoke test.
 */

const config: PhysicsConfig = { width: 800, height: 450, gravity: 300, bounce: 1, damping: 0, ballSpeed: 400, rotationSpeed: 1, wallCount: 7, gapSize: 0.4, ballColor: "#ffffff", ballRadius: 8, audioIntensity: 0 };

function engineFor(patch: Partial<SimulatorSettings>, seed = 1) {
  const settings = { ...defaultSettings("blueprint"), ...patch };
  return createEngineForSettings(config, "blueprint", modeSettingsOfSettings(settings) as ModeSettings, seed);
}

interface Recorded {
  calls: { name: string; args: unknown[] }[];
  sets: { prop: string; value: unknown }[];
}

/** A 2D context that records its calls and property writes; `transform` is what getTransform() answers (null: rotated). */
function fakeContext(transform: { a: number; b: number; c: number; d: number; e: number; f: number } | null = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }) {
  const rec: Recorded = { calls: [], sets: [] };
  const state: Record<string, unknown> = { globalAlpha: 1, shadowBlur: 0, fillStyle: "", strokeStyle: "", lineWidth: 1, font: "10px sans-serif" };
  const ctx = new Proxy(state, {
    get: (_t, prop: string) => {
      if (prop in state) return state[prop];
      if (prop === "getTransform") return () => transform ?? { a: 1, b: 0.5, c: -0.5, d: 1, e: 0, f: 0 };
      if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => ({ addColorStop: () => {} });
      if (prop === "measureText") return (text: string) => ({ width: 10 * String(text).length });
      return (...args: unknown[]) => rec.calls.push({ name: prop, args });
    },
    set: (_t, prop: string, value) => {
      state[prop] = value;
      rec.sets.push({ prop, value });
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, rec };
}

/** An offscreen canvas factory of fake canvases (each with its own recording context). */
function fakeCanvases() {
  const made: { canvas: HTMLCanvasElement; rec: Recorded }[] = [];
  const factory = (width: number, height: number) => {
    const { ctx, rec } = fakeContext();
    const canvas = { width, height, getContext: () => ctx } as unknown as HTMLCanvasElement;
    made.push({ canvas, rec });
    return canvas;
  };
  return { factory, made };
}

/** --- review fix (blueprint) --- A 2D context for the overlay's text: measureText at 0.68 em a character (wider than bold capitals), each fillText with its font size and alignment, each fill() with its style. */
function textContext() {
  const state: Record<string, unknown> = { globalAlpha: 1, shadowBlur: 0, fillStyle: "", strokeStyle: "", lineWidth: 1, font: "10px sans-serif", textAlign: "left" };
  const texts: { text: string; x: number; y: number; size: number; align: string; maxWidth: number }[] = [];
  const fills: string[] = [];
  const size = () => Number(/([\d.]+)px/.exec(String(state.font))?.[1] ?? 10);
  const ctx = new Proxy(state, {
    get: (_t, prop: string) => {
      if (prop in state) return state[prop];
      if (prop === "measureText") return (text: string) => ({ width: 0.68 * size() * String(text).length });
      if (prop === "fillText") return (text: string, x: number, y: number, maxWidth = Infinity) => texts.push({ text, x, y, size: size(), align: String(state.textAlign), maxWidth });
      if (prop === "fill") return () => fills.push(String(state.fillStyle));
      if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => ({ addColorStop: () => {} });
      return () => {};
    },
    set: (_t, prop: string, value) => {
      state[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts, fills };
}
/** The dark plate an overlay block goes on when it cannot keep clear of the arena. */
const PLATE = "rgba(6, 8, 16, 0.62)";
const MESSAGES = { en, pl, es };
/** The canvas' labels in a language: the catalog games' names and HUD words, as the page passes them. */
function labelsOf(msgs: typeof en) {
  const games = msgs.Blueprints as unknown as Record<string, Record<string, string>>;
  return {
    ...DEFAULT_BLUEPRINT_LABELS,
    arenaFull: msgs.Blueprint.canvasArenaFull,
    catalog: Object.fromEntries(BLUEPRINT_CATALOG_IDS.map((id) => [id, { name: games[id].name, hud: [0, 1, 2].map((i) => games[id][`hud${i}`]).filter(Boolean) }])),
  };
}

const blurs = (rec: Recorded) => rec.sets.filter((s) => s.prop === "shadowBlur" && Number(s.value) > 0).length;
const count = (rec: Recorded, name: string) => rec.calls.filter((c) => c.name === name).length;
const render = { wallAlpha: () => "#fff", wallThickness: 3, showWallGlow: true };

describe("blueprint renderer: still layers in bitmaps", () => {
  it("builds a layer once its geometry holds, blits it after, rebuilds at once for new content and draws live on a rotated view", () => {
    const { factory } = fakeCanvases();
    const cache = new LayerCache(factory);
    let paints = 0;
    const paint = () => void paints++;
    const live = fakeContext();
    // the first frame of a geometry draws live; the second (held) builds and blits
    expect(cache.draw(live.ctx, 400, 225, 200, "g1", "c1", paint)).toBe(false);
    expect(cache.draw(live.ctx, 400, 225, 200, "g1", "c1", paint)).toBe(true);
    expect(cache.draw(live.ctx, 400, 225, 200, "g1", "c1", paint)).toBe(true);
    expect([cache.builds, cache.blits, paints]).toEqual([1, 2, 1]);
    // new content (a tile hit) with the same geometry: rebuilt at once
    expect(cache.draw(live.ctx, 400, 225, 200, "g1", "c2", paint)).toBe(true);
    expect(cache.builds).toBe(2);
    // a new geometry (a resize in progress) draws live until it holds
    expect(cache.draw(live.ctx, 400, 300, 260, "g2", "c2", paint)).toBe(false);
    expect(cache.draw(live.ctx, 400, 300, 260, "g2", "c2", paint)).toBe(true);
    expect(cache.builds).toBe(3);
    // a rotated or skewed view: the bitmap cannot follow it
    const rotated = fakeContext(null);
    expect(cache.draw(rotated.ctx, 400, 300, 260, "g2", "c2", paint)).toBe(false);
    // no offscreen canvas at all (a test's Node): always live
    const none = new LayerCache(() => null);
    none.draw(live.ctx, 0, 0, 10, "g", "c", paint);
    expect(none.draw(live.ctx, 0, 0, 10, "g", "c", paint)).toBe(false);
  });

  it("sets no blur on the page's canvas in a running game's frames: the glows are in the bitmaps or gradients", () => {
    for (const blp of ["hatchery", "ringBreaker", "growEscape", "plinkoRace", "conquer", "tierClimb", "thinIce", "hotPotato", "lastIn", "sleepers", "barJump"]) {
      const engine = engineFor({ blPreset: blp });
      const view = engine.getBlueprintView();
      const { factory, made } = fakeCanvases();
      const layer = new BlueprintLayer(factory);
      let blurred = 0;
      for (let frame = 0; frame < 40; frame++) {
        engine.update(1000 / 60, 0);
        const { ctx, rec } = fakeContext();
        layer.drawWorld(ctx, view, render);
        layer.drawEffects(ctx, view);
        layer.drawOverlay(ctx, view, DEFAULT_BLUEPRINT_LABELS, 0);
        if (frame >= 1) blurred += blurs(rec);
      }
      expect(blurred, blp).toBe(0);
      // the still layer was built once (its glow blurred there, once), not every frame
      expect(layer.staticLayer.builds, blp).toBe(1);
      expect(layer.staticLayer.blits, blp).toBe(39);
      expect(made.length, blp).toBeGreaterThanOrEqual(1);
    }
  });

  it("redraws the tiles' bitmap only when a tile is hit or breaks", () => {
    const engine = engineFor({ blPreset: "hatchery" });
    const view = engine.getBlueprintView();
    const layer = new BlueprintLayer(fakeCanvases().factory);
    let versions = 0;
    let last = -1;
    for (let frame = 0; frame < 240; frame++) {
      engine.update(1000 / 60, 0);
      if (view.world!.tiles.version !== last) {
        versions++;
        last = view.world!.tiles.version;
      }
      layer.drawWorld(fakeContext().ctx, view, render);
    }
    expect(layer.tileLayer.blits).toBe(239);
    expect(layer.tileLayer.builds).toBeLessThanOrEqual(versions);
    expect(layer.tileLayer.builds).toBeLessThan(120);
  });
});

/** --- review fix (uncap-all) --- A 2D context that records each arc's radius with the line width in effect when it was added. */
function arcContext() {
  const state: Record<string, unknown> = { globalAlpha: 1, shadowBlur: 0, fillStyle: "", strokeStyle: "", lineWidth: 1, font: "10px sans-serif" };
  const arcs: { r: number; lw: number }[] = [];
  const ctx = new Proxy(state, {
    get: (_t, prop: string) => {
      if (prop in state) return state[prop];
      if (prop === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => ({ addColorStop: () => {} });
      if (prop === "measureText") return (text: string) => ({ width: 10 * String(text).length });
      if (prop === "arc") return (_x: number, _y: number, r: number) => void arcs.push({ r, lw: Number(state.lineWidth) });
      return () => {};
    },
    set: (_t, prop: string, value) => {
      state[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, arcs };
}

describe("blueprint renderer: the Wall Thickness", () => {
  it("--- review fix (uncap-all) --- draws the rim and the rings at the Wall Thickness, past the slider's end too: a floor of 2 px, no ceiling", () => {
    // Mode Lab drew every value from 6 up at 6 px: 7–10 on the slider's own track, and anything typed or linked, did nothing
    let rings = 0;
    for (const blp of ["hatchery", "ringBreaker"]) {
      const engine = engineFor({ blPreset: blp });
      for (let i = 0; i < 30; i++) engine.update(1000 / 60, 0);
      const view = engine.getBlueprintView();
      const w = view.world!;
      for (const [thickness, drawn] of [[1, 2], [3, 3], [6, 6], [8, 8], [10, 10], [20, 20], [120, 120]]) {
        const { ctx, arcs } = arcContext();
        new BlueprintLayer(() => null).drawWorld(ctx, view, { ...render, wallThickness: thickness, showWallGlow: false });
        const widths = (r: number) => [...new Set(arcs.filter((a) => Math.abs(a.r - r) < 1e-6).map((a) => a.lw))];
        expect([blp, thickness, widths(w.R + WALL_HALF)]).toEqual([blp, thickness, [drawn]]);
        w.ringR.forEach((r, i) => {
          if (!w.ringAlive[i]) return;
          rings++;
          expect([blp, thickness, r, widths(r)]).toEqual([blp, thickness, r, [drawn]]);
        });
      }
    }
    expect(rings).toBeGreaterThan(0);
  });
});

describe("blueprint renderer: effects on the run's clock", () => {
  it("shatters a broken ring into pieces for RING_BREAK_SEC, and never leaves it frozen on screen after the finish", () => {
    const engine = engineFor({ blPreset: "ringBreaker", blParams: "3" });
    const view = engine.getBlueprintView();
    const layer = new BlueprintLayer(fakeCanvases().factory);
    const shards = () => {
      const { ctx, rec } = fakeContext();
      layer.drawWorld(ctx, view, render);
      return count(rec, "moveTo");
    };
    let seen = 0;
    for (let i = 0; i < 60 * 60 && !view.result.finished; i++) {
      engine.update(1000 / 60, 0);
      seen = Math.max(seen, shards());
    }
    expect(view.result.finished).toBe(true);
    // a ring broke: its pieces were drawn (one move per piece)
    expect(seen).toBeGreaterThanOrEqual(RING_SHARDS);
    // the run's view keeps its clock through the hold: the last ring's pieces fade away, the frozen result time notwithstanding
    for (let i = 0; i < Math.ceil(60 * RING_BREAK_SEC) + 2; i++) engine.update(1000 / 60, 0);
    expect(view.clockSec).toBeGreaterThan(view.timeSec + RING_BREAK_SEC);
    expect(shards()).toBe(0);
  });
});

describe("blueprint renderer: cracks, trails, banner and dataset", () => {
  it("cracks a damaged tile with one crack per shade, the same lines every frame, all of them one stroke", () => {
    const f = new TileField(16);
    f.layoutGrid({ x: 0, y: 0, width: 400, height: 40, rows: 1, cols: 4, gap: 2, hp: 4 });
    f.build();
    const one = fakeContext();
    traceCracks(one.ctx, f, 0, 3);
    expect(count(one.rec, "moveTo")).toBe(3);
    expect(count(one.rec, "lineTo")).toBe(9);
    const again = fakeContext();
    traceCracks(again.ctx, f, 0, 3);
    expect(again.rec.calls).toEqual(one.rec.calls);
    const none = fakeContext();
    traceCracks(none.ctx, f, 0, 0);
    expect(none.rec.calls).toEqual([]);
    expect(crackHash(3, 1, 2)).toBe(crackHash(3, 1, 2));
    expect(crackHash(3, 1, 2)).toBeGreaterThanOrEqual(0);
    expect(crackHash(3, 1, 2)).toBeLessThan(1);
    // standing tiles: cracks only once a tile is damaged, in one more stroke
    const layer = new TilesLayer();
    const whole = fakeContext();
    layer.drawStanding(whole.ctx, f, { style: "glass" });
    f.damage(1, 2);
    const cracked = fakeContext();
    layer.drawStanding(cracked.ctx, f, { style: "glass" });
    expect(count(cracked.rec, "stroke")).toBe(count(whole.rec, "stroke") + 1);
    expect(count(cracked.rec, "moveTo") - count(whole.rec, "moveTo")).toBe(2);
  });

  it("draws a trail as three strokes in the ball's own colour", () => {
    const engine = engineFor({ blPreset: "growEscape" });
    for (let i = 0; i < 30; i++) engine.update(1000 / 60, 0);
    const ball = engine.getBalls()[0];
    const { ctx, rec } = fakeContext();
    new BlueprintLayer(fakeCanvases().factory).drawTrail(ctx, ball, "#ffd43b", 0.8);
    expect(count(rec, "stroke")).toBe(ball.trail.length >= 4 ? 3 : count(rec, "stroke"));
    expect(rec.sets.filter((s) => s.prop === "strokeStyle").every((s) => String(s.value).startsWith("rgba(255, 212, 59,"))).toBe(true);
  });

  it("pops the end banner in on the run's clock: small and faint at the finish, whole after BANNER_POP_SEC", () => {
    expect(bannerPop(-1)).toEqual({ scale: 0.7, alpha: 0 });
    expect(bannerPop(0).scale).toBeCloseTo(0.7, 9);
    expect(bannerPop(BANNER_POP_SEC)).toEqual({ scale: 1, alpha: 1 });
    expect(bannerPop(10)).toEqual({ scale: 1, alpha: 1 });
    const mid = [0.05, 0.1, 0.15, 0.2, 0.25].map((t) => bannerPop(t).scale);
    expect(Math.max(...mid)).toBeGreaterThan(1);
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("says the catalog game's own line on the banner, mirrors it and the HUD into the dataset, and draws the banner opaque", () => {
    const engine = engineFor({ blPreset: "ringBreaker", blParams: "3" });
    const view = engine.getBlueprintView();
    for (let i = 0; i < 60 * 60 && !view.result.finished; i++) engine.update(1000 / 60, 0);
    expect(view.result.finished).toBe(true);
    const labels = { ...DEFAULT_BLUEPRINT_LABELS, catalog: { ringBreaker: { name: "Rozbijacz", hud: ["pierścienie", "kulki"], says: ["WSZYSTKIE PIERŚCIENIE PADŁY"], timeoutSay: "ZOSTAŁO [rings]" } } };
    expect(endTitle(view, labels)).toBe("WSZYSTKIE PIERŚCIENIE PADŁY");
    const data: Record<string, string> = {};
    new BlueprintDataset().write(view, (k, v) => (data[k] = v), labels);
    expect(data.blueprintBanner).toBe("WSZYSTKIE PIERŚCIENIE PADŁY");
    expect(data.blueprintHud).toMatch(/^pierścienie 0\|kulki \d+$/);
    expect(data.blueprintResult).toBe("ALL RINGS DOWN");
    // the banner over a frame left at 0.6 alpha: drawn at the pop's own opacity, with its line
    for (let i = 0; i < 30; i++) engine.update(1000 / 60, 0);
    const { ctx, rec } = fakeContext();
    (ctx as unknown as { globalAlpha: number }).globalAlpha = 0.6;
    new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, view, labels, 0);
    const texts = rec.calls.filter((c) => c.name === "fillText").map((c) => c.args[0]);
    expect(texts).toContain("WSZYSTKIE PIERŚCIENIE PADŁY");
    expect(rec.sets.filter((s) => s.prop === "globalAlpha").map((s) => s.value)).toContain(1);
  });

  // --- review fix (blueprint) --- the HUD keeps clear of the arena, one clock, a HUD frozen at the finish, a link's marker
  it("puts the title block above the square in a portrait frame, and on a plate inside it in a landscape or a square one", () => {
    const blockH = 60;
    const portrait = overlayPlacement(450, 800, recorderSquare(450, 800), blockH, 52);
    expect(portrait.plate).toBe(false);
    expect(portrait.top + blockH).toBeLessThanOrEqual(recorderSquare(450, 800).y0);
    expect(portrait.top).toBeGreaterThanOrEqual(52);
    const landscape = overlayPlacement(800, 450, recorderSquare(800, 450), blockH, 0);
    // (--- plate-redesign --- the stage shows a wide canvas through the clip's own frame: the bands beside the square are cut off)
    const wide = recorderSquare(800, 450);
    expect(landscape.plate).toBe(true);
    expect(landscape.left).toBeGreaterThanOrEqual(wide.x0);
    expect(landscape.right).toBeLessThanOrEqual(wide.x0 + wide.side);
    expect(landscape.left + landscape.maxWidth).toBeLessThanOrEqual(wide.x0 + wide.side);
    expect(landscape.top).toBeGreaterThanOrEqual(wide.y0);
    expect(overlayPlacement(450, 450, recorderSquare(450, 450), blockH, 0).plate).toBe(true);
  });

  // --- review fix (blueprint) --- a clip is the recorder's square alone (Record Video, the fast export, the batch, the bot,
  // the render queue): a recorded frame draws the title, the counters, the clock and ARENA FULL inside it, whatever its shape
  it("keeps the title, the counters, the clock and ARENA FULL inside the recorder's square in a recorded frame, portrait and landscape", () => {
    expect(overlayPlacement(450, 800, recorderSquare(450, 800), 60, 0, true)).toMatchObject({ plate: true, top: recorderSquare(450, 800).y0 + 0.03 * 450 });
    expect(overlayPlacement(800, 450, recorderSquare(800, 450), 60, 0, true)).toMatchObject({ plate: true, left: recorderSquare(800, 450).x0 + 0.04 * 450 });
    const clockSpec = sanitizeBlueprint({ v: 1, meta: { name: "Clock" }, arena: { shape: "circle", size: 0.92 }, bodies: [{ id: "b" }], spawners: [{ body: "b", speed: 200 }], hud: [{ show: "balls", label: "balls" }], finish: { timeoutSec: CLOCK_LAST_SEC + 3 } }).blueprint;
    const full = sanitizeBlueprint({ v: 1, meta: { name: "Full" }, bodies: [{ id: "b", radius: 4 }], spawners: [0, 1].map(() => ({ body: "b", count: 8, everySec: 0.02, maxTotal: 400, speed: 100 })), hud: [{ show: "balls", label: "balls" }], finish: { timeoutSec: 30 } }).blueprint;
    for (const [width, height] of [[800, 450], [450, 800]]) {
      const sq = recorderSquare(width, height);
      const cases: [string, Partial<SimulatorSettings>, number][] = [
        ...BLUEPRINT_CATALOG_IDS.map((id) => [id, { blPreset: id }, 3] as [string, Partial<SimulatorSettings>, number]),
        ["the clock", { blSpec: encodeBlueprint(clockSpec) }, 5.5],
        ["ARENA FULL", { blSpec: encodeBlueprint(full) }, 2],
      ];
      for (const [name, patch, seconds] of cases) {
        const settings = { ...defaultSettings("blueprint"), ...patch };
        const engine = createEngineForSettings({ ...config, width, height }, "blueprint", modeSettingsOfSettings(settings) as ModeSettings, 1);
        for (let i = 0; i < Math.round(seconds * 60); i++) engine.update(1000 / 60, 0);
        const view = engine.getBlueprintView();
        const live = textContext();
        new BlueprintLayer(fakeCanvases().factory).drawOverlay(live.ctx, view, DEFAULT_BLUEPRINT_LABELS, 0);
        const { ctx, texts } = textContext();
        new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, view, DEFAULT_BLUEPRINT_LABELS, 0, true);
        // the same lines as the live view draws in its band – every one of them inside the square
        expect([width, name, texts.map((t) => t.text)]).toEqual([width, name, live.texts.map((t) => t.text)]);
        expect(texts.length, `${width} ${name}`).toBeGreaterThanOrEqual(2);
        for (const t of texts) {
          const w = Math.min(0.68 * t.size * t.text.length, t.maxWidth);
          const [l, r] = t.align === "right" ? [t.x - w, t.x] : [t.x, t.x + w];
          const inside = l >= sq.x0 - 0.5 && r <= sq.x0 + sq.side + 0.5 && t.y - 0.62 * t.size >= sq.y0 - 0.5 && t.y + 0.62 * t.size <= sq.y0 + sq.side + 0.5;
          expect(inside, `${width}×${height} ${name}: "${t.text}" at ${t.x.toFixed(0)},${t.y.toFixed(0)} outside the square ${sq.x0},${sq.y0} ${sq.side}`).toBe(true);
        }
        if (name === "the clock") expect(texts.filter((t) => t.align === "right").map((t) => t.text)).toEqual(["0:08"]);
        if (name === "ARENA FULL") expect(texts.map((t) => t.text)).toContain("Arena full"); // --- plate-redesign --- (sentence case in every look)
      }
    }
  });

  // --- review fix (blueprint) --- a square frame (a phone's stage, a 1:1 clip) has no free band: the HUD hugs the corners a
  // circle leaves free, in every language, instead of a plate over the rim, the outer tiles or the turning exit
  it("keeps every catalog game's title and counters clear of its arena in a square frame, in en, pl and es, and the clock too", () => {
    const square = (patch: Partial<SimulatorSettings>, seconds: number) => {
      const settings = { ...defaultSettings("blueprint"), ...patch };
      const engine = createEngineForSettings({ ...config, width: 450, height: 450 }, "blueprint", modeSettingsOfSettings(settings) as ModeSettings, 1);
      for (let i = 0; i < Math.round(seconds * 60); i++) engine.update(1000 / 60, 0);
      return engine.getBlueprintView();
    };
    // every line drawn: its box (the text's width at about 0.68 em a character – wider than bold capitals are – and its
    // font's height, the outline included) never reaches the rim's line; no plate goes over the arena
    const problems = (view: ReturnType<typeof square>, labels: typeof DEFAULT_BLUEPRINT_LABELS, inset: number) => {
      const { ctx, texts, fills } = textContext();
      new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, view, labels, inset);
      const w = view.world!;
      const out: string[] = [];
      if (fills.includes(PLATE)) out.push("a plate");
      const fs = 0.03 * 450;
      for (const t of texts) {
        const width = Math.min(0.68 * t.size * t.text.length, t.maxWidth);
        const [l, r] = t.align === "right" ? [t.x - width, t.x] : [t.x, t.x + width];
        const nx = Math.max(l, Math.min(w.cx, r));
        const ny = Math.max(t.y - 0.62 * t.size, Math.min(w.cy, t.y + 0.62 * t.size));
        if (Math.hypot(nx - w.cx, ny - w.cy) < w.R + WALL_HALF) out.push(`"${t.text}" over the arena`);
        if (t.size < CORNER_MIN_SCALE * 0.62 * fs - 0.06) out.push(`"${t.text}" at ${t.size.toFixed(1)} px`); // (a font's size is written to 0.1 px)
      }
      return out;
    };
    // --- blueprint-catalog-m23 --- (round four M2.3) a box that fills the square (Wake the Sleepers, Bar Jump) leaves no corner free,
    // so its title block goes on the plate (fitCorner(): by design, at full size) and only there: the plate is its one problem, and
    // the plate and every line on it stay in the square's top-left quarter and, in Bar Jump, above the first row of bricks
    const BOXES = BLUEPRINT_CATALOG_IDS.filter((id) => catalogBlueprint(id).arena.shape === "box");
    expect(BOXES).toEqual(["sleepers", "barJump"]);
    const plateBox = (view: ReturnType<typeof square>, labels: typeof DEFAULT_BLUEPRINT_LABELS, inset: number) => {
      const { ctx, texts } = textContext();
      const points: number[][] = [];
      const plates: { x0: number; y0: number; x1: number; y1: number }[] = [];
      const path = new Proxy(ctx, {
        get: (t, prop: string) => {
          if (prop === "beginPath") return () => (points.length = 0);
          if (prop === "moveTo" || prop === "lineTo") return (x: number, y: number) => points.push([x, y]);
          if (prop === "arcTo") return (x1: number, y1: number, x2: number, y2: number) => points.push([x1, y1], [x2, y2]);
          if (prop === "fill") return () => { if (String(t.fillStyle) === PLATE) plates.push({ x0: Math.min(...points.map((p) => p[0])), y0: Math.min(...points.map((p) => p[1])), x1: Math.max(...points.map((p) => p[0])), y1: Math.max(...points.map((p) => p[1])) }); };
          return (t as unknown as Record<string, unknown>)[prop];
        },
        set: (t, prop: string, value) => { (t as unknown as Record<string, unknown>)[prop] = value; return true; },
      }) as unknown as CanvasRenderingContext2D;
      new BlueprintLayer(fakeCanvases().factory).drawOverlay(path, view, labels, inset);
      const lines = texts.map((t) => { const width = Math.min(0.68 * t.size * t.text.length, t.maxWidth); return { x0: t.x, y0: t.y - 0.62 * t.size, x1: t.x + width, y1: t.y + 0.62 * t.size }; });
      return { plates, lines };
    };
    for (const [locale, msgs] of Object.entries(MESSAGES)) {
      const labels = labelsOf(msgs);
      for (const id of BLUEPRINT_CATALOG_IDS) {
        const view = square({ blPreset: id }, 3);
        if (BOXES.includes(id)) {
          const w = view.world!;
          const tiles = w.tiles;
          let brickTop = Infinity;
          for (let i = 0; i < tiles.count; i++) brickTop = Math.min(brickTop, tiles.y0[i]);
          if (id === "barJump") expect([id, tiles.count, brickTop < w.cy]).toEqual([id, 48, true]);
          for (const inset of [0, 52]) {
            // (every corner line is over a box that fills the square, which is why it is on the plate; none of them set smaller)
            expect([locale, id, inset, problems(view, labels, inset).filter((p) => !p.endsWith(" over the arena"))]).toEqual([locale, id, inset, ["a plate"]]);
            const { plates, lines } = plateBox(view, labels, inset);
            expect([locale, id, inset, plates.length, lines.length >= 3]).toEqual([locale, id, inset, 1, true]);
            for (const r of [...plates, ...lines]) expect([locale, id, inset, r.x0 >= 0, r.x1 <= w.cx, r.y0 >= 0, r.y1 <= Math.min(w.cy, brickTop)]).toEqual([locale, id, inset, true, true, true, true]);
          }
          continue;
        }
        // a 1:1 clip (no inset) and a phone's live stage (the page's 52 px inset: no block keeps clear below it)
        for (const inset of [0, 52]) expect([locale, id, inset, problems(view, labels, inset)]).toEqual([locale, id, inset, []]);
      }
    }
    // the clock of the last seconds, in the other corner
    const spec = sanitizeBlueprint({ v: 1, meta: { name: "Clock" }, arena: { shape: "circle", size: 0.92 }, bodies: [{ id: "b" }], spawners: [{ body: "b", speed: 200 }], finish: { timeoutSec: CLOCK_LAST_SEC + 3 } }).blueprint;
    const clockView = square({ blSpec: encodeBlueprint(spec) }, 5.5);
    const { ctx, texts } = textContext();
    new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, clockView, DEFAULT_BLUEPRINT_LABELS, 52);
    expect(texts.filter((t) => t.align === "right").map((t) => t.text)).toEqual(["0:08"]);
    expect(problems(clockView, DEFAULT_BLUEPRINT_LABELS, 52)).toEqual([]);
    // a smaller arena leaves room under the page's inset: the block stays below it
    const small = sanitizeBlueprint({ ...spec, arena: { shape: "circle", size: 0.6 } }).blueprint;
    const below = textContext();
    new BlueprintLayer(fakeCanvases().factory).drawOverlay(below.ctx, square({ blSpec: encodeBlueprint(small) }, 1), DEFAULT_BLUEPRINT_LABELS, 52);
    expect(Math.min(...below.texts.map((t) => t.y - 0.62 * t.size))).toBeGreaterThanOrEqual(52);
    // an arena that leaves no corner free (a box filling the square): the block on a plate at full size
    const box = sanitizeBlueprint({ ...spec, arena: { shape: "box", size: 0.92 } }).blueprint;
    const plated = textContext();
    new BlueprintLayer(fakeCanvases().factory).drawOverlay(plated.ctx, square({ blSpec: encodeBlueprint(box) }, 1), DEFAULT_BLUEPRINT_LABELS, 0);
    expect(plated.fills).toContain(PLATE);
    expect(plated.texts[0].text).toBe("Clock");
    expect(plated.texts[0].size).toBeCloseTo(0.9 * 0.03 * 450, 0);
  });

  it("draws one clock: none beside a HUD counter of the time, else only in the last seconds before the timeout", () => {
    const texts = (patch: Partial<SimulatorSettings>, seconds: number) => {
      const engine = engineFor(patch);
      for (let i = 0; i < Math.round(seconds * 60); i++) engine.update(1000 / 60, 0);
      const { ctx, rec } = fakeContext();
      new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, engine.getBlueprintView(), DEFAULT_BLUEPRINT_LABELS, 0);
      return rec.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]));
    };
    const clock = /^\d+:\d\d$/;
    // Colour Conquest shows "TIME …" in its HUD: never a second clock
    expect(texts({ blPreset: "conquer" }, 2).filter((t) => clock.test(t))).toEqual([]);
    // Glass Hatchery (60 s): no clock early on, the countdown in its last CLOCK_LAST_SEC
    const spec = sanitizeBlueprint({ v: 1, meta: { name: "Clock" }, bodies: [{ id: "b" }], spawners: [{ body: "b", speed: 200 }], finish: { timeoutSec: CLOCK_LAST_SEC + 3 } }).blueprint;
    expect(texts({ blSpec: encodeBlueprint(spec) }, 1).filter((t) => clock.test(t))).toEqual([]);
    expect(texts({ blSpec: encodeBlueprint(spec) }, 5.5).filter((t) => clock.test(t))).toEqual(["0:08"]);
  });

  it("freezes the HUD and the counts at the finishing step while the world turns on under the banner", () => {
    const engine = engineFor({ blPreset: "ringBreaker", blParams: "3" });
    const view = engine.getBlueprintView();
    for (let i = 0; i < 60 * 60 && !view.result.finished; i++) engine.update(1000 / 60, 0);
    expect(view.result.finished).toBe(true);
    const at = { hud: view.hud.map((h) => h.value), balls: view.balls, time: view.timeSec, clock: view.clockSec };
    for (let i = 0; i < 80; i++) engine.update(1000 / 60, 0);
    expect({ hud: view.hud.map((h) => h.value), balls: view.balls, time: view.timeSec }).toEqual({ hud: at.hud, balls: at.balls, time: at.time });
    expect(view.clockSec).toBeGreaterThan(at.clock + 1);
  });

  // --- review fix (blueprint) --- one end time on the end frame: the frozen HUD clock and the banner round it the same way
  it("shows one end time on the last frame: a finish at 12.98 s reads TIME 13 s over \"13.0 s\", never TIME 12 s", () => {
    const spec = sanitizeBlueprint({ v: 1, meta: { name: "Clock" }, bodies: [{ id: "b" }], spawners: [{ body: "b", speed: 200 }], hud: [{ label: "TIME", show: "time" }], finish: { timeoutSec: 30, any: [{ when: "count", what: "time", atLeast: 12.97 }] } }).blueprint;
    const engine = engineFor({ blSpec: encodeBlueprint(spec) });
    const view = engine.getBlueprintView();
    for (let i = 0; i < 60 * 20 && !view.result.finished; i++) engine.update(1000 / 60, 0);
    expect(view.result.finished).toBe(true);
    // (the run ends on the first step past 12.97 s: x.97 to x.99 s, the banner's tenth rounds up to the next second)
    expect(view.result.timeSec % 1).toBeGreaterThan(0.95);
    const whole = Math.ceil(view.result.timeSec);
    expect(view.hud[0].value).toBe(`${whole} s`);
    expect(endSub(view, DEFAULT_BLUEPRINT_LABELS)).toBe(`${whole}.0 s`);
    expect(fillResultLine("DONE IN {time}", view, DEFAULT_BLUEPRINT_LABELS)).toBe(`DONE IN ${whole}.0 s`);
    beginHead(emptyHead(), undefined, "pl"); // (--- plate-redesign --- the house look: the head block's comma)
    expect(fillResultLine("DONE IN {time}", view, DEFAULT_BLUEPRINT_LABELS)).toBe(`DONE IN ${whole},0 s`);
    endHead();
    // the drawn frame says the same: the HUD's clock and the banner's subline
    for (let i = 0; i < 30; i++) engine.update(1000 / 60, 0);
    const { ctx, rec } = fakeContext();
    new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, view, DEFAULT_BLUEPRINT_LABELS, 0);
    const texts = rec.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]));
    expect(texts.join("\n")).toContain(`${whole} s`);
    expect(texts.join("\n")).not.toContain(`${whole - 1} s`);
    expect(texts).toContain(`${whole}.0 s`);
    // a running clock still counts the whole seconds gone
    const running = engineFor({ blSpec: encodeBlueprint(spec) });
    for (let i = 0; i < Math.round(5.98 * 60); i++) running.update(1000 / 60, 0);
    expect(running.getBlueprintView().hud[0].value).toBe("5 s");
  });

  it("marks a game from a link under its title (its name is its author's), never a catalog game", () => {
    const own = sanitizeBlueprint({ v: 1, meta: { name: "Mine" }, bodies: [{ id: "b" }], spawners: [{ body: "b", speed: 200 }], finish: { timeoutSec: 30 } }).blueprint;
    const drawn = (patch: Partial<SimulatorSettings>) => {
      const engine = engineFor(patch);
      engine.update(1000 / 60, 0);
      const { ctx, rec } = fakeContext();
      new BlueprintLayer(fakeCanvases().factory).drawOverlay(ctx, engine.getBlueprintView(), { ...DEFAULT_BLUEPRINT_LABELS, fromLink: "Z LINKU" }, 0);
      return rec.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]));
    };
    expect(drawn({ blSpec: encodeBlueprint(own) })).toEqual(expect.arrayContaining(["Mine", "Z LINKU"]));
    expect(drawn({ blPreset: "hatchery" })).not.toContain("Z LINKU");
  });
});

// --- lab-crowned --- --- lab-doorways --- --- lab-fit-gauge --- --- lab-calm-flash --- the end of a lab run reads: the
// winner through the end banner, the exits as lit doorways, Grow or Go's ghost of what still fits, a calm flash

/** A 2D context that records every call in order with the stroke and fill state it was made in, and every gradient made. */
function drawContext(transform: { a: number; b: number; c: number; d: number; e: number; f: number } = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }) {
  const state: Record<string, unknown> = { globalAlpha: 1, shadowBlur: 0, fillStyle: "", strokeStyle: "", lineWidth: 1, lineCap: "butt", font: "10px sans-serif", textAlign: "left" };
  const calls: { name: string; args: unknown[]; lineWidth: number; lineCap: string; strokeStyle: string; fillStyle: string }[] = [];
  const gradients: { args: number[]; stops: [number, string][] }[] = [];
  const blurs: number[] = [];
  const ctx = new Proxy(state, {
    get: (_t, prop: string) => {
      if (prop in state) return state[prop];
      if (prop === "getTransform") return () => transform;
      if (prop === "measureText") return (text: string) => ({ width: 10 * String(text).length });
      if (prop === "createRadialGradient" || prop === "createLinearGradient")
        return (...args: number[]) => {
          const g = { args, stops: [] as [number, string][] };
          gradients.push(g);
          return { addColorStop: (at: number, color: string) => g.stops.push([at, color]) };
        };
      return (...args: unknown[]) => calls.push({ name: prop, args, lineWidth: Number(state.lineWidth), lineCap: String(state.lineCap), strokeStyle: String(state.strokeStyle), fillStyle: String(state.fillStyle) });
    },
    set: (_t, prop: string, value) => {
      state[prop] = value;
      if (prop === "shadowBlur" && Number(value) > 0) blurs.push(Number(value));
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, gradients, blurs };
}

/** A catalog game played at 800 × 450 (or `world`) until it is over, then `after` frames of the hold. */
function finishedView(blp: string, seed: number, after = 30, world = { width: 800, height: 450 }) {
  const settings = { ...defaultSettings("blueprint"), blPreset: blp };
  const engine = createEngineForSettings({ ...config, ...world }, "blueprint", modeSettingsOfSettings(settings) as ModeSettings, seed);
  const view = engine.getBlueprintView();
  for (let i = 0; i < 60 * 130 && !view.result.finished; i++) engine.update(1000 / 60, 0);
  for (let i = 0; i < after; i++) engine.update(1000 / 60, 0);
  return { engine, view };
}

/** One frame as the canvas draws it: the world, the effects inside the camera (`world`), the overlay after it (`screen`), then the dataset. */
function frame(layer: BlueprintLayer, view: ReturnType<typeof finishedView>["view"], world = drawContext(), screen = world) {
  layer.drawWorld(world.ctx, view, render);
  layer.drawEffects(world.ctx, view);
  layer.drawOverlay(screen.ctx, view, DEFAULT_BLUEPRINT_LABELS, 0);
  const data: Record<string, string> = {};
  new BlueprintDataset().write(view, (k, v) => (data[k] = v), DEFAULT_BLUEPRINT_LABELS);
  return { world, screen, data };
}

describe("blueprint renderer: the end of a lab run", () => {
  it("--- lab-crowned --- shows the winner through the end banner: clipped to the band, ringed in white, under its hairline and its words", () => {
    // Hot Potato's gallery seed (GREEN SURVIVES, one ball) and Thin Ice seed 14 (GOLD STAYS DRY with two of its balls), each
    // winner under the band (--- lab-crowned --- round four M2 review: Last One In seed 2's two winners end away from it, below)
    for (const [blp, seed, alive] of [["hotPotato", 5, 1], ["thinIce", 14, 2]] as const) {
      const { view } = finishedView(blp, seed);
      expect([blp, view.result.finished, view.result.winner >= 0]).toEqual([blp, true, true]);
      const crowned = crownedBalls(view);
      expect([blp, crowned.length]).toEqual([blp, alive]);
      for (const b of crowned) expect([blp, b.alive, b.team]).toEqual([blp, true, view.result.winner]);
      const { screen, data } = frame(new BlueprintLayer(fakeCanvases().factory), view);
      expect([blp, data.blueprintCrowned]).toEqual([blp, String(alive)]);
      const calls = screen.calls;
      const clip = calls.findIndex((c) => c.name === "clip");
      expect(clip, blp).toBeGreaterThan(0);
      const discs = crowned.map((b) => calls.findIndex((c, i) => i > clip && c.name === "arc" && c.args[0] === b.x && c.args[1] === b.y && c.args[2] === b.r));
      for (const at of discs) expect(at, blp).toBeGreaterThan(clip);
      const last = Math.max(...discs);
      // each disc filled in its own colour and ringed in white at CROWNED_RING px
      for (const [k, b] of crowned.entries()) {
        const fill = calls.findIndex((c, i) => i > discs[k] && c.name === "fill");
        expect([blp, calls[fill].fillStyle]).toEqual([blp, b.ball.color]);
        const ring = calls.findIndex((c, i) => i > discs[k] && c.name === "stroke");
        expect([blp, calls[ring].lineWidth, calls[ring].strokeStyle]).toEqual([blp, CROWNED_RING, "#ffffff"]);
      }
      // then the band's hairline and the words over them: a disc never covers the title
      const title = calls.findIndex((c) => c.name === "fillText" && c.args[0] === data.blueprintBanner);
      expect(title, blp).toBeGreaterThan(last);
      expect(calls.findIndex((c, i) => i > last && c.name === "restore"), blp).toBeLessThan(title);
      expect(calls.some((c, i) => i > last && i < title && c.name === "stroke" && c.strokeStyle !== "#ffffff"), blp).toBe(true);
    }
  });

  // --- lab-crowned --- (round four M2 review) the dataset counted every winner alive, the discs the band showed or not
  it("--- lab-crowned --- draws and counts only the winners the band shows: none for a winner away from it, one of two when one is under it", () => {
    // Last One In seed 2: GREEN STAYS IN with two balls, both away from the band; seed 1: RED STAYS IN with two, one under it
    for (const [seed, alive, shown] of [[2, 2, 0], [1, 2, 1]] as const) {
      const { view } = finishedView("lastIn", seed);
      const crowned = crownedBalls(view);
      expect([seed, crowned.length]).toEqual([seed, alive]);
      const { screen, data } = frame(new BlueprintLayer(fakeCanvases().factory), view);
      expect([seed, data.blueprintCrowned]).toEqual([seed, String(shown)]);
      const calls = screen.calls;
      const clip = calls.findIndex((c) => c.name === "clip");
      expect([seed, clip >= 0]).toEqual([seed, shown > 0]);
      const discs = crowned.filter((b) => calls.some((c, i) => clip >= 0 && i > clip && c.name === "arc" && c.args[0] === b.x && c.args[1] === b.y && c.args[2] === b.r));
      expect([seed, discs.length]).toEqual([seed, shown]);
      // the banner itself is drawn either way
      expect(calls.some((c) => c.name === "fillText" && c.args[0] === data.blueprintBanner), String(seed)).toBe(true);
    }
  });

  it("--- lab-crowned --- crowns 1 to CROWNED_MAX balls of the winner, or a game's one ball left, never a crowd and never before the finish", () => {
    // before the finish: none
    const running = engineFor({ blPreset: "hotPotato" }, 5);
    for (let i = 0; i < 120; i++) running.update(1000 / 60, 0);
    const runningView = running.getBlueprintView();
    expect(crownedBalls(runningView)).toEqual([]);
    expect(frame(new BlueprintLayer(fakeCanvases().factory), runningView).data.blueprintCrowned).toBe("0");
    // a crowd: Colour Conquest's winning colour holds 24 balls, Ring Breaker ends with no winner and a hundred balls
    for (const blp of ["conquer", "ringBreaker"]) {
      const { view } = finishedView(blp, 1);
      expect([blp, view.result.finished, view.world!.aliveCount() > CROWNED_MAX]).toEqual([blp, true, true]);
      const { screen, data } = frame(new BlueprintLayer(fakeCanvases().factory), view);
      expect([blp, crownedBalls(view).length, data.blueprintCrowned, screen.calls.some((c) => c.name === "clip")]).toEqual([blp, 0, "0", false]);
    }
    // Grow or Go has no winner: its ball, too big to escape, is crowned; a ball that escaped is not there to crown
    const tooBig = finishedView("growEscape", 1).view;
    expect([tooBig.result.result, tooBig.result.winner, crownedBalls(tooBig).length]).toEqual(["TOO BIG TO ESCAPE", -1, 1]);
    const escaped = finishedView("growEscape", 3).view;
    expect([escaped.result.result.startsWith("ESCAPED"), crownedBalls(escaped).length]).toEqual([true, 0]);
  });

  it("--- lab-crowned --- never draws the winner through the band while the page's camera moves the view (Camera Zoom, Follow, shake)", () => {
    const { view } = finishedView("hotPotato", 5);
    const layer = new BlueprintLayer(fakeCanvases().factory);
    // the balls drawn zoomed in, the overlay in screen space: a disc there would sit off its ball
    const zoomed = frame(layer, view, drawContext({ a: 2.6, b: 0, c: 0, d: 2.6, e: -310, f: -140 }), drawContext({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }));
    expect(zoomed.screen.calls.some((c) => c.name === "clip")).toBe(false);
    expect(zoomed.data.blueprintCrowned).toBe("0");
    expect(zoomed.screen.calls.some((c) => c.name === "fillText" && c.args[0] === "GREEN SURVIVES")).toBe(true);
    // the camera at rest again: the same space, the winner shows
    const plain = frame(layer, view, drawContext({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }), drawContext({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }));
    expect(plain.screen.calls.some((c) => c.name === "clip")).toBe(true);
    expect(plain.data.blueprintCrowned).toBe("1");
  });

  it("--- lab-calm-flash --- turns the escape flash into a still ring under prefers-reduced-motion: no wash over the arena, and the dataset says so", () => {
    const media = (reduce: boolean) => {
      vi.stubGlobal("window", { matchMedia: (q: string) => ({ matches: reduce && q.includes("reduce"), addEventListener: () => {} }) });
      try {
        return new BlueprintLayer(fakeCanvases().factory);
      } finally {
        vi.unstubAllGlobals();
      }
    };
    const calm = media(true);
    const full = media(false);
    expect([calm.reducedMotion, full.reducedMotion, new BlueprintLayer(fakeCanvases().factory).reducedMotion]).toEqual([true, false, false]);
    // Last One In's first escape flashes; every frame of the flash's 0.3 s drawn by both layers
    const engine = engineFor({ blPreset: "lastIn" }, 1);
    const view = engine.getBlueprintView();
    for (let i = 0; i < 60 * 30 && !(view.flashAtSec > 0); i++) engine.update(1000 / 60, 0);
    expect(view.flashAtSec).toBeGreaterThan(0);
    const R = view.world!.R;
    const rings: { r: number; style: string }[] = [];
    let frames = 0;
    for (; view.clockSec - view.flashAtSec < 0.3; frames++) {
      const c = drawContext();
      calm.drawEffects(c.ctx, view);
      // no gradient, no fill: only the ring, where the flash happened
      expect(c.gradients).toEqual([]);
      expect(c.calls.filter((k) => k.name === "fill")).toEqual([]);
      const ring = c.calls.find((k) => k.name === "arc" && k.args[0] === view.flashX && k.args[1] === view.flashY)!;
      expect(ring).toBeDefined();
      rings.push({ r: Number(ring.args[2]), style: c.calls[c.calls.indexOf(ring) + 1]?.strokeStyle ?? "" });
      const f = drawContext();
      full.drawEffects(f.ctx, view);
      // the full flash: a glow over the whole arena from where it happened
      expect(f.gradients.some((g) => g.args[0] === view.flashX && g.args[1] === view.flashY && Math.abs(g.args[5] - 1.6 * R) < 1e-9)).toBe(true);
      engine.update(1000 / 60, 0);
    }
    expect(frames).toBeGreaterThanOrEqual(15);
    // a still ring: one radius all through, fading
    expect(new Set(rings.map((r) => r.r))).toEqual(new Set([CALM_FLASH_RADIUS * R]));
    const alphas = rings.map((r) => Number(/([\d.]+)\)$/.exec(r.style)?.[1]));
    for (let i = 1; i < alphas.length; i++) expect(alphas[i]).toBeLessThan(alphas[i - 1]);
    // the canvas mirrors the layer's setting (data-blueprint-reduced-motion)
    expect(frame(calm, view).data.blueprintReducedMotion).toBe("1");
    expect(frame(full, view).data.blueprintReducedMotion).toBe("0");
  });

  it("--- lab-doorways --- draws each exit as a lit doorway with no blur, and nothing of it past the margin the corner HUD keeps from the arena", () => {
    const still = sanitizeBlueprint({ v: 1, meta: { name: "Still" }, arena: { shape: "circle", size: 0.92, exits: [{ atDeg: 90, widthDeg: 30 }, { atDeg: 270, widthDeg: 18 }] }, bodies: [{ id: "b" }], spawners: [{ body: "b", speed: 200 }], finish: { timeoutSec: 30 } }).blueprint;
    for (const [name, patch] of [["lastIn", { blPreset: "lastIn" }], ["growEscape", { blPreset: "growEscape" }], ["a still rim", { blSpec: encodeBlueprint(still) }]] as [string, Partial<SimulatorSettings>][]) {
      for (const thickness of [1, 2, 4, 10]) {
        const engine = engineFor(patch);
        const view = engine.getBlueprintView();
        const w = view.world!;
        const lw = Math.max(2, thickness);
        // drawOverlay's margin round the arena (the rim's line, the posts' round ends): the doorway stays inside it
        const limit = w.R + WALL_HALF + lw / 2 + 2.2 * lw + 3;
        const { factory, made } = fakeCanvases();
        const layer = new BlueprintLayer(factory);
        let doorways = 0;
        for (let f = 0; f < 3; f++) {
          engine.update(1000 / 60, 0);
          const c = drawContext();
          layer.drawWorld(c.ctx, view, { ...render, wallThickness: thickness, showWallGlow: false });
          if (f >= 1) expect([name, thickness, c.blurs]).toEqual([name, thickness, []]);
          // the doorways: a gradient about the arena's centre, from inside the arena to the margin (the floor's ends at R)
          const glows = c.gradients.filter((g) => g.args[0] === w.cx && g.args[1] === w.cy && g.args[5] > w.R + WALL_HALF);
          for (const g of glows) expect([name, thickness, g.args[5] <= limit + 1e-9, g.args[2] < w.R]).toEqual([name, thickness, true, true]);
          doorways += glows.length;
          // the posts: thicker round-capped bars, each end (its cap included) inside the margin
          let path: number[][] = [];
          let posts = 0;
          for (const call of c.calls) {
            if (call.name === "beginPath") path = [];
            else if (call.name === "moveTo" || call.name === "lineTo") path.push(call.args as number[]);
            else if (call.name === "stroke" && call.lineCap === "round" && path.length > 0) {
              posts += path.length / 2;
              expect([name, thickness, call.lineWidth]).toEqual([name, thickness, Math.max(3, 1.3 * lw)]);
              for (const [x, y] of path) expect(Math.hypot(x - w.cx, y - w.cy) + call.lineWidth / 2, `${name} ${thickness}`).toBeLessThanOrEqual(limit + 1e-9);
            }
          }
          if (name !== "a still rim") expect([name, thickness, posts]).toEqual([name, thickness, 2 * w.exitAt.length]);
        }
        if (name === "a still rim") {
          // a rim that does not turn: its doorways are in the still bitmap, drawn once
          expect(layer.staticLayer.builds).toBe(1);
          expect(made.length).toBeGreaterThanOrEqual(1);
        } else expect([name, thickness, doorways]).toEqual([name, thickness, 3 * w.exitAt.length]);
      }
    }
  });

  it("--- lab-fit-gauge --- draws a ghost of the largest ball that still fits inside Grow or Go's exit from the first frame, turning with it, and none in a game without a fit finish", () => {
    const ghost = (blp: string, frames: number) => {
      const engine = engineFor({ blPreset: blp });
      for (let i = 0; i < frames; i++) engine.update(1000 / 60, 0);
      const view = engine.getBlueprintView();
      const c = drawContext();
      new BlueprintLayer(fakeCanvases().factory).drawWorld(c.ctx, view, render);
      return { view, c };
    };
    for (const frames of [1, 90]) {
      const { view, c } = ghost("growEscape", frames);
      const w = view.world!;
      const fit = w.exitFitRadius();
      expect(fit).toBeGreaterThan(0);
      const discs = c.calls.filter((k) => k.name === "arc" && Math.abs(Number(k.args[2]) - fit) < 1e-9);
      expect(discs.length).toBe(1);
      // snug inside the exit: its middle, the rim as it has turned, the disc touching the arena's edge from inside
      const [x, y] = discs[0].args as number[];
      const mid = w.exitAt[0] + w.rimAngle;
      expect(x).toBeCloseTo(w.cx + (w.R - fit) * Math.cos(mid), 9);
      expect(y).toBeCloseTo(w.cy + (w.R - fit) * Math.sin(mid), 9);
      expect(Math.hypot(x - w.cx, y - w.cy) + fit).toBeLessThanOrEqual(w.R + 1e-9);
      // dashed, and the dash put back
      const dashes = c.calls.filter((k) => k.name === "setLineDash").map((k) => k.args[0]);
      expect(dashes).toEqual([[5, 4], []]);
    }
    // Last One In ends on colours, not on a fit: no ghost
    const { view, c } = ghost("lastIn", 1);
    expect(c.calls.some((k) => k.name === "setLineDash")).toBe(false);
    expect(c.calls.some((k) => k.name === "arc" && Math.abs(Number(k.args[2]) - view.world!.exitFitRadius()) < 1e-9)).toBe(false);
  });
});
