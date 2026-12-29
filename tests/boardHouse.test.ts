import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { ColourSortLayer, colourSortHouseColor, colourSortHousePigment } from "@/components/simulator/colourSortRenderer";
import { CONVEYOR_HOUSE_TAILS, ConveyorLayer, DEFAULT_CONVEYOR_LABELS, conveyorHouseCounter } from "@/components/simulator/conveyorRenderer";
import {
  DEFAULT_MULTIPLIER_LABELS,
  HOUSE_HOME_DOT,
  HOUSE_HOME_STEP,
  drawMultiplierHud,
  drawMultipliersBalls,
  drawMultipliersBoard,
  gateHouseParts,
  gateLabel,
  homeDots,
  multipliersHouseResult,
  type MultiplierRenderOptions,
} from "@/components/simulator/multiplierRenderer";
import { DEFAULT_POWER_LAYERS_LABELS, PL_HOUSE_BANDS, PL_HOUSE_CUTS, PL_HOUSE_MARGIN, PL_HOUSE_TICK, PL_HOUSE_ZOOM, PowerHouseCuts, PowerLayersLayer, powerHouseBand, powerHouseColor, powerHouseNext, powerHouseZoom } from "@/components/simulator/powerLayersRenderer";
import { HOUSE_CROWD_TAILS } from "@/components/simulator/houseFeed";
import { beginHead, emptyHead, endHead } from "@/lib/recording/headBlock";
import { HOUSE_SWARM_TAILS, beginHouse, endHouse, houseSwarmTailFrom } from "@/components/simulator/ringHouseRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipLine, clipRamp, clipSetColor, clipWaiting } from "@/lib/clipLook";
import { buildPowerField } from "@/lib/physics/modes/powerLayers";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- Power Layers, Multipliers, Colour Sort and the Conveyor Belt in the house look
 * (powerLayersRenderer.ts, multiplierRenderer.ts, colourSortRenderer.ts, conveyorRenderer.ts; the build's M2): flat
 * shapes of the look's two weights in its own colours, the mode's count in the head block, and nothing that glows, no
 * pill and no emoji. In every other look the renderers draw what they drew, in the shared type and in sentence case.
 * The runs are the engine's own, on the pages' start looks.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const LOCALES = ["en", "pl", "es"] as const;
const messages = Object.fromEntries(LOCALES.map((locale) => [locale, JSON.parse(read(`messages/${locale}.json`)) as Record<string, Record<string, string>>]));
const WORLD = { width: 450, height: 800 } as const;
const START = {
  powerLayers: "mode=powerLayers&pll=400",
  multipliers: "mode=multipliers&mprw=10&mpsb=3",
  colourSort: "mode=colourSort&dur=17&csn=50&csw=55&csv=340&csr=8",
  conveyor: "mode=conveyor&cvi=2",
} as const;
const FILES = ["powerLayersRenderer.ts", "multiplierRenderer.ts", "colourSortRenderer.ts", "conveyorRenderer.ts"] as const;

function engineOf(mode: keyof typeof START, seed = 1) {
  const s = settingsFromSearchParams(new URLSearchParams(START[mode]));
  return createEngineForSettings(physicsConfigOfSettings(s, WORLD as never), mode, modeSettingsOfSettings(s), seed);
}
const step = (e: ReturnType<typeof engineOf>, until: () => boolean, max = 60 * 60) => {
  for (let k = 0; k < max && !until(); k++) e.update(1000 / 60, 0);
  return until();
};

interface Drawn {
  name: string;
  args: unknown[];
  stroke: unknown;
  fill: unknown;
  alpha: number;
  width: number;
  font: string;
  blur: number;
  op: string;
}

/** A fake canvas whose drawing calls remember the state they were made with. */
function recorder(side = 1080): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect", "drawImage"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur, op: ctx.globalCompositeOperation });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}
const called = (ctx: FakeContext, name: RegExp) => ctx.calls.filter((c) => name.test(c.name));
const balanced = (ctx: FakeContext) => called(ctx, /^save$/).length === called(ctx, /^restore$/).length;
/** Nothing in a house frame glows or blends, and no gradient or dash is made. */
const flat = (ctx: FakeContext, drawn: Drawn[]) => drawn.every((d) => d.blur === 0 && d.op === "source-over") && called(ctx, /Gradient|setLineDash/).length === 0;
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke");
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect");
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText");
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const wallColor = () => "#e9e7e0";

afterEach(() => endHouse());

describe("the four modes join the look", () => {
  it("are drawn in the house look, each a file that sets its words in the shared type and makes no glow, no gradient and no clock of its own in its house branch", () => {
    for (const mode of Object.keys(START)) expect(HOUSE_MODES, mode).toContain(mode);
    for (const file of FILES) {
      const source = read(`src/components/simulator/${file}`);
      // every word a renderer draws is in the shared faces, in every look
      expect(source, file).not.toMatch(/px (?:sans-serif|serif|monospace)/);
      expect(source, file).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date/);
      expect(source, file).not.toMatch(/toUpperCase|toLocaleUpperCase/);
      expect(EMOJI.test(source), file).toBe(false);
      // the house blocks: between their markers there is no blur, no gradient, no blending, no dash
      const blocks = source.split("// --- plate-redesign ---\n/*").slice(1).map((part) => part.slice(0, part.indexOf("// --- end plate-redesign ---")));
      expect(blocks.length, file).toBeGreaterThanOrEqual(1);
      for (const block of blocks) {
        expect(block.length, file).toBeGreaterThan(200);
        expect(block, file).not.toMatch(/shadowBlur = [^0]/);
        expect(block, file).not.toMatch(/create(?:Radial|Linear|Conic)Gradient|"lighter"|setLineDash/);
      }
    }
  });

  it("says its canvas words in sentence case with no exclamation mark and no emoji, in en, pl and es (the two the panel and the bot pin apart)", () => {
    // (Simulator.canvasPlFreedom is the bot's payoff, tests/plannerPlainWords.test.ts; Simulator.canvasMpSlowMo is the word the
    // panel's tip quotes, tests/slowMotionPanel.test.ts: both stay, and the canvas sets their case where it draws them)
    const PINNED = new Set(["Simulator.canvasPlFreedom", "Simulator.canvasMpSlowMo"]);
    for (const locale of LOCALES) {
      for (const [space, prefix] of [["Simulator", "canvasPl"], ["Simulator", "canvasMp"], ["Conveyor", "canvas"], ["ColourSort", "canvas"]] as const) {
        for (const [key, value] of Object.entries(messages[locale][space])) {
          if (!key.startsWith(prefix) || typeof value !== "string" || PINNED.has(`${space}.${key}`)) continue;
          const at = `${locale} ${space}.${key}: ${value}`;
          expect(value, at).not.toMatch(/[!¡]/);
          expect(EMOJI.test(value), at).toBe(false);
          const plain = value.replace(/\{[^{}]*\{[^{}]*\}[^{}]*\{[^{}]*\}[^{}]*\}|\{[^{}]*\}|\[[^\]]*\]/g, " ");
          for (const word of plain.split(/\s+/)) expect(word.length > 1 && /^\p{L}+$/u.test(word) && word === word.toLocaleUpperCase(locale), `${at} (${word})`).toBe(false);
        }
      }
      expect(messages[locale].Simulator.canvasPlFreedom).toBe((messages[locale].ViralBot as unknown as { recipes: Record<string, Record<string, string>> }).recipes.powerLayers.payoff);
    }
  });
});

describe("Power Layers in the house look", () => {
  it("colours the stack down the ramp in flat steps, amber at the top to bone at the bottom, and never by a layer's own hue", () => {
    expect(powerHouseBand(0, 400)).toBe(0);
    expect(powerHouseBand(399, 400)).toBe(PL_HOUSE_BANDS - 1);
    expect(powerHouseBand(5, 0)).toBe(0);
    expect(powerHouseColor(0, 400)).toBe(clipRamp(0.5));
    expect(powerHouseColor(399, 400)).toBe(clipRamp(1));
    expect(powerHouseColor(399, 400).toLowerCase()).toBe(CLIP.bone);
    const steps = new Set(Array.from({ length: 400 }, (_, i) => powerHouseColor(i, 400)));
    expect(steps.size).toBe(PL_HOUSE_BANDS);
    for (let i = 1; i < 400; i++) expect(powerHouseBand(i, 400)).toBeGreaterThanOrEqual(powerHouseBand(i - 1, 400));
  });

  it("knows the layers the next hit takes: the power, never more than are left, none once the ball is free", () => {
    expect(powerHouseNext({ gone: 0, power: 1, layers: 400, freed: false })).toBe(1);
    expect(powerHouseNext({ gone: 100, power: 64, layers: 400, freed: false })).toBe(64);
    expect(powerHouseNext({ gone: 390, power: 64, layers: 400, freed: false })).toBe(10);
    expect(powerHouseNext({ gone: 400, power: 64, layers: 400, freed: true })).toBe(0);
  });

  it("draws the stack as flat bars at full strength down the ramp with a hairline of ground between two, on a closed bone frame: no gradient, no glow, no cached picture", () => {
    const e = engineOf("powerLayers");
    step(e, () => e.getPowerLayersView().hits >= 3);
    const view = e.getPowerLayersView();
    expect(view.gone).toBeGreaterThan(0);
    expect(view.gone).toBeLessThan(view.layers);
    const h = beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    const layer = new PowerLayersLayer();
    layer.drawWorld(g, view, e.getBalls(), { wallColor, showWallGlow: true, dpr: 1 });
    expect(drawn.length).toBeGreaterThan(2);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(drawn.some((d) => d.name === "drawImage")).toBe(false);
    // every fill is the frame's colour, the ground or a step of the ramp at full strength: nothing waits, nothing is mixed
    const allowed = new Set<string>([h.color, h.ground, CLIP.ghost]);
    for (let b = 0; b < view.layers; b++) allowed.add(powerHouseColor(b, view.layers));
    for (const d of fills(drawn)) expect(allowed.has(String(d.fill)), `fill ${String(d.fill)}`).toBe(true);
    for (const d of strokes(drawn)) expect(allowed.has(String(d.stroke)), `stroke ${String(d.stroke)}`).toBe(true);
    for (let b = 0; b < view.layers; b++) expect(allowed.has(clipWaiting(powerHouseColor(b, view.layers), h.ground)), `band ${b}`).toBe(false);
    // the bars: the top one from the first layer left, every band of the ramp below it, the last one bone
    expect(fills(drawn).some((d) => d.fill === powerHouseColor(view.gone, view.layers))).toBe(true);
    expect(fills(drawn).some((d) => d.fill === powerHouseColor(view.layers - 1, view.layers))).toBe(true);
    // a hairline of ground under every bar but the last: the rects' heights leave it
    const rects = ctx.calls.filter((c) => c.name === "fillRect").map((c) => c.args as number[]);
    const f = buildPowerField(WORLD.width, WORLD.height);
    const stack = rects.filter((r) => r[0] === f.left && r[2] === f.width && r[3] > 2 * h.hair).sort((a, b2) => a[1] - b2[1]);
    expect(stack.length).toBe(PL_HOUSE_BANDS - powerHouseBand(view.gone, view.layers));
    for (let i = 1; i < stack.length; i++) expect(stack[i][1] - (stack[i - 1][1] + stack[i - 1][3])).toBeCloseTo(h.hair, 6);
    expect(stack[stack.length - 1][1] + stack[stack.length - 1][3]).toBeCloseTo(f.stackBottom, 6);
    // what the next hit takes: a hairline cut of ground into the stack's left edge, at its depth
    const next = view.gone + powerHouseNext(view);
    const cut = rects.find((r) => r[0] === f.left && Math.abs(r[2] - PL_HOUSE_TICK * f.width) < 1e-6 && r[3] === h.hair);
    expect(next < view.layers ? !!cut : !cut).toBe(true);
    if (cut) expect(cut[1] + h.hair / 2).toBeCloseTo(f.stackTop + ((f.stackBottom - f.stackTop) * next) / view.layers, 6);
    // the field: one closed frame in the wall colour at the look's weight, the ceiling bar, the sides and the floor under the stack
    const frame = strokes(drawn).filter((d) => d.stroke === h.color && d.width === h.line);
    expect(frame.length).toBeGreaterThanOrEqual(1);
    expect(called(ctx, /^closePath$/).length).toBeGreaterThanOrEqual(1);
    const corners = ctx.calls.filter((c) => c.name === "moveTo" || c.name === "lineTo").map((c) => c.args as number[]);
    expect(corners).toContainEqual([f.left - h.line / 2, f.stackBottom + h.line / 2]);
    expect(corners).toContainEqual([f.right + h.line / 2, f.stackBottom + h.line / 2]);
    expect(corners).toContainEqual([f.left - h.line / 2, f.ceiling - h.line / 2]);
    for (const c of corners) expect(c[1]).toBeLessThanOrEqual(f.stackBottom + h.line / 2 + 1e-6); // (no wall runs past the floor)
  });

  it("draws the field larger, from its ceiling bar down as tall as the whole field was, never wider than the picture, about its own middle", () => {
    for (const [width, height] of [[1080, 1920], [1080, 1080], [1280, 720], [450, 800]] as const) {
      const f = buildPowerField(width, height);
      const side = Math.min(width, height);
      const z = powerHouseZoom(f, side);
      const at = `${width}x${height}`;
      expect(z.k, at).toBeGreaterThan(1);
      expect(z.k, at).toBeLessThanOrEqual(PL_HOUSE_ZOOM);
      const top = f.ceiling - clipLine(side);
      // what is drawn of the field stays inside the field's own height and the picture's width, with its margin
      const y0 = z.k * top + z.y;
      const y1 = z.k * f.bottom + z.y;
      expect(y0, at).toBeGreaterThanOrEqual(f.top - 1e-6);
      expect(y1, at).toBeLessThanOrEqual(f.bottom + 1e-6);
      expect((y0 + y1) / 2, at).toBeCloseTo((f.top + f.bottom) / 2, 6);
      expect(z.k * f.cx + z.x, at).toBeCloseTo(f.cx, 6);
      expect(z.k * (f.width + 2 * clipLine(side)), at).toBeLessThanOrEqual((1 - 2 * PL_HOUSE_MARGIN) * side + 1e-6);
    }
    // a field that is no field leaves the world as it is
    expect(powerHouseZoom({ ...buildPowerField(1080, 1920), bottom: 0, ceiling: 10 }, 1080)).toEqual({ k: 1, x: 0, y: 0 });
    expect(powerHouseZoom(buildPowerField(1080, 1920), 0)).toEqual({ k: 1, x: 0, y: 0 });
    // the look's weights hold on the larger picture: a line drawn at 8 px / k comes out 8 px
    const e = engineOf("powerLayers");
    const view = e.getPowerLayersView();
    const h = beginHouse(WORLD.width);
    const k = powerHouseZoom(view.field, WORLD.width).k;
    const { g, drawn } = recorder(WORLD.width);
    new PowerLayersLayer().drawWorld(g, view, e.getBalls(), { wallColor, showWallGlow: true, dpr: 1, zoom: k });
    const widths = strokes(drawn).map((d) => d.width);
    expect(widths.some((w) => Math.abs(w * k - h.line) < 1e-6)).toBe(true);
    expect(widths.every((w) => w * k <= h.line * 3)).toBe(true);
    // the canvas: only in the house look, not in the replay, and not while a hand edits something on the picture
    expect(canvasSource).toContain("const plZoom = plView && house && !replay && !obstacleEditingRef.current ? powerHouseZoom(plView.field, Math.min(size.width, size.height)) : null;");
    expect(canvasSource).toMatch(/if \(plZoom && plZoom\.k > 1\) \{\s+ctx\.translate\(plZoom\.x, plZoom\.y\);\s+ctx\.scale\(plZoom\.k, plZoom\.k\);\s+\}/);
    expect(canvasSource).toContain("if (plView) drawHouseLaunch(ctx, launch.x, launch.y, launch.radius, tailMs - launch.atMs, Math.min(HOUSE_LAUNCH.reach * sq, launch.x - plView.field.left, plView.field.right - launch.x, launch.y - plView.field.ceiling), houseLook);");
  });

  it("draws no number, no warning and no specks over the picture: the layers left are the head block's", () => {
    const e = engineOf("powerLayers");
    step(e, () => e.getPowerLayersView().hits >= 2);
    const view = e.getPowerLayersView();
    beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    const layer = new PowerLayersLayer();
    expect(layer.drawOverlay(g, view, DEFAULT_POWER_LAYERS_LABELS)).toBe(0);
    layer.drawParticles(g, view);
    expect(drawn).toEqual([]);
    expect(called(ctx, /^fillText$/)).toEqual([]);
    endHouse();
    // the old look still writes its count, in the shared type
    const old = recorder(WORLD.width);
    new PowerLayersLayer().drawOverlay(old.g, view, DEFAULT_POWER_LAYERS_LABELS);
    expect(texts(old.drawn).length).toBeGreaterThan(0);
    for (const d of texts(old.drawn)) expect(d.font).toContain("Archivo");
    expect(DEFAULT_POWER_LAYERS_LABELS.layersLabel).toBe("layers left");
    for (const locale of LOCALES) expect(messages[locale].Simulator.canvasPlLayersLabel.length).toBeGreaterThan(3);
  });
});

describe("Colour Sort in the house look", () => {
  it("maps the rings and their balls to the ordered set in its order, at draw time: the physics keeps its own palette", () => {
    expect([0, 1, 2, 3].map(colourSortHousePigment)).toEqual([CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian]);
    expect(colourSortHousePigment(8)).toBe(clipSetColor(0));
    const e = engineOf("colourSort");
    const view = e.getColourSortView();
    expect(view.palette.length).toBe(4);
    view.palette.forEach((color, k) => {
      expect(CLIP_SET as readonly string[]).not.toContain(color);
      expect(colourSortHouseColor(view, color)).toBe(clipSetColor(k));
    });
    expect(colourSortHouseColor(view, "#123456")).toBe("#123456");
    expect(colourSortHouseColor(view, "#123456", CLIP.bone)).toBe(CLIP.bone);
    for (const ball of e.getBalls()) expect(CLIP_SET as readonly string[]).toContain(colourSortHouseColor(view, ball.color));
  });

  it("draws four flat rings in the set's colours and nothing else: no tinted bands, no glow, no pins", () => {
    const e = engineOf("colourSort");
    step(e, () => e.getColourSortView().sorted >= 5);
    const view = e.getColourSortView();
    const h = beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    new ColourSortLayer().drawStage(g, view, { showWallGlow: true, nowMs: e.getElapsedMs() });
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(fills(drawn)).toEqual([]);
    expect(texts(drawn)).toEqual([]);
    const seen = new Set(strokes(drawn).map((d) => String(d.stroke)));
    for (let k = 0; k < 4; k++) expect(seen.has(clipSetColor(k)), `ring ${k}`).toBe(true);
    for (const color of seen) expect((CLIP_SET as readonly string[]).includes(color) || color === h.color, color).toBe(true);
    for (const d of strokes(drawn)) expect(d.alpha).toBeGreaterThan(0);
    // a ring is the look's line, never thinner
    for (const d of strokes(drawn).filter((x) => x.alpha === 1)) expect(d.width).toBeGreaterThanOrEqual(Math.min(h.line, 2 * view.ringHalf > h.line ? 2 * view.ringHalf : h.line) - 1e-9);
    endHouse();
    // the old look keeps its tinted bands and its glow
    const old = recorder(WORLD.width);
    new ColourSortLayer().drawStage(old.g, view, { showWallGlow: true, nowMs: e.getElapsedMs() });
    expect(fills(old.drawn).length).toBeGreaterThan(0);
    expect(old.drawn.some((d) => d.blur > 0)).toBe(true);
    for (const d of old.drawn) expect(CLIP_SET as readonly string[]).not.toContain(String(d.stroke));
  });
});

describe("the Conveyor Belt in the house look", () => {
  it("draws the belts as bone lines over hairline guides, and no halo, no stud, no glass and no lime lip", () => {
    const e = engineOf("conveyor");
    step(e, () => e.getConveyorView().released >= 3);
    const view = e.getConveyorView();
    const h = beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    const layer = new ConveyorLayer();
    layer.drawWorld(g, view, { wallAlpha: wallColor, wallThickness: 4, showWallGlow: true, walls: e.getCircularWalls(), rotations: e.getCircularWalls().map(() => 0), ringStyle: wallColor });
    layer.drawEffects(g, view);
    expect(drawn.length).toBeGreaterThan(2);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(fills(drawn)).toEqual([]);
    expect(texts(drawn)).toEqual([]);
    for (const d of strokes(drawn)) expect([h.color, CLIP.ghost]).toContain(d.stroke);
    // the belts' surface: the wall colour at the look's weight; the guides: hairlines
    expect(strokes(drawn).filter((d) => d.stroke === h.color && d.width === h.line).length).toBeGreaterThanOrEqual(1);
    for (const d of strokes(drawn).filter((x) => x.stroke === CLIP.ghost)) expect(d.width).toBe(h.hair);
    endHouse();
    const old = recorder(WORLD.width);
    new ConveyorLayer().drawWorld(old.g, view, { wallAlpha: wallColor, wallThickness: 4, showWallGlow: true, walls: e.getCircularWalls(), rotations: e.getCircularWalls().map(() => 0), ringStyle: wallColor });
    expect(fills(old.drawn).length).toBeGreaterThan(0);
  });

  it("writes no count over the picture: the head block has the number, its total and the arena's word, with what froze or spilled", () => {
    const e = engineOf("conveyor");
    step(e, () => e.getConveyorView().escaped >= 2);
    const view = e.getConveyorView();
    expect(conveyorHouseCounter(view, DEFAULT_CONVEYOR_LABELS)).toEqual({ value: String(view.escaped), unit: `/ ${view.max}`, label: "out" });
    const bowl = { ...view, settings: { ...view.settings, arena: "bowl" as const, freeze: true }, loaded: 5, overflow: 2, frozen: 3 };
    expect(conveyorHouseCounter(bowl, DEFAULT_CONVEYOR_LABELS)).toEqual({ value: "5", unit: `/ ${view.max}`, label: "loaded · 2 spilled · 3 frozen" });
    // under the verdict: "All out." over the balls, not over "out" again; a run out of time and the other arenas keep their word
    expect(conveyorHouseCounter(view, DEFAULT_CONVEYOR_LABELS, "balls").label).toBe(view.settings.arena === "rings" && !view.timedOut ? "balls" : "out");
    const rings = { ...view, settings: { ...view.settings, arena: "rings", freeze: false } } as unknown as typeof view;
    expect(conveyorHouseCounter({ ...rings, timedOut: false }, DEFAULT_CONVEYOR_LABELS, "balls").label).toBe("balls");
    expect(conveyorHouseCounter({ ...rings, timedOut: true }, DEFAULT_CONVEYOR_LABELS, "balls").label).toBe("out");
    expect(conveyorHouseCounter(bowl, DEFAULT_CONVEYOR_LABELS, "balls").label).toBe("loaded · 2 spilled · 3 frozen");
    beginHouse(WORLD.width);
    const { g, drawn } = recorder(WORLD.width);
    new ConveyorLayer().drawOverlay(g, view, DEFAULT_CONVEYOR_LABELS, WORLD.width, WORLD.height);
    expect(drawn).toEqual([]);
    endHouse();
    const old = recorder(WORLD.width);
    new ConveyorLayer().drawOverlay(old.g, view, DEFAULT_CONVEYOR_LABELS, WORLD.width, WORLD.height);
    expect(old.drawn.filter((d) => d.name === "fillText").map((d) => d.args[0])).toEqual([` / ${view.max}`, String(view.escaped), "out"]);
    for (const d of texts(old.drawn)) expect(d.font).toContain("Archivo");
  });
});

describe("Power Layers' last frame in the house look", () => {
  it("notes how deep each hit struck, once a hit, and starts over with the run", () => {
    const cuts = new PowerHouseCuts();
    for (const [hits, flashFrom] of [[0, 0], [1, 0], [1, 0], [2, 1], [3, 3], [3, 3], [4, 7]]) cuts.note({ hits, flashFrom });
    expect(cuts.at).toEqual([0, 1, 3, 7]);
    // (a hit that broke nothing new adds no line)
    cuts.note({ hits: 5, flashFrom: 7 });
    expect(cuts.at).toEqual([0, 1, 3, 7]);
    cuts.note({ hits: 0, flashFrom: 0 });
    expect(cuts.at).toEqual([]);
    for (let i = 1; i <= PL_HOUSE_CUTS + 10; i++) cuts.note({ hits: i, flashFrom: i });
    expect(cuts.at.length).toBe(PL_HOUSE_CUTS);
    expect(cuts.at.at(-1)).toBe(PL_HOUSE_CUTS + 10);
  });

  it("draws a line at the depth of every hit once the ball is out, in its layer's colour, never two that touch", () => {
    const e = engineOf("powerLayers");
    const h = beginHouse(WORLD.width);
    const layer = new PowerLayersLayer();
    const draw = () => {
      const r = recorder(WORLD.width);
      layer.drawWorld(r.g, e.getPowerLayersView(), e.getBalls(), { wallColor, wallThickness: 4, showWallGlow: true, zoom: 1 } as never);
      return r;
    };
    expect(step(e, () => (draw(), e.getPowerLayersView().freed))).toBe(true);
    for (let i = 0; i < 90; i++) e.update(1000 / 60, 0); // (the ghost of the last layers is gone)
    const view = e.getPowerLayersView();
    const { ctx, drawn } = draw();
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    const lines = strokes(drawn).filter((d) => d.width === h.line);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.length).toBeLessThanOrEqual(view.hits);
    const ramp = new Set(Array.from({ length: view.layers }, (_, i) => powerHouseColor(i, view.layers)));
    for (const d of lines) expect(ramp.has(String(d.stroke))).toBe(true);
    const ys = called(ctx, /^moveTo$/).map((c) => c.args as number[]).filter((a) => a[0] === view.field.left).map((a) => a[1]).slice(0, lines.length);
    for (let i = 1; i < ys.length; i++) expect(ys[i - 1] - ys[i]).toBeGreaterThanOrEqual(2 * h.line - 1e-9);
  });
});

describe("Multipliers in the house look", () => {
  const options = (over: Partial<MultiplierRenderOptions> = {}): MultiplierRenderOptions => ({ wallColor, wallThickness: 4, showWallGlow: true, showGlow: true, showTrails: true, rainbowBall: false, time: 0, ballColor: CLIP.vermilion, ...over });

  it("reads a gate as a plain numeral with its stat's word beside it: no caps, no coloured pill", () => {
    const L = DEFAULT_MULTIPLIER_LABELS;
    expect(gateHouseParts("count", 2, L)).toEqual({ numeral: "x2", word: "" });
    expect(gateHouseParts("speed", 1.5, L)).toEqual({ numeral: "x1.5", word: "speed" });
    expect(gateHouseParts("size", 2, L)).toEqual({ numeral: "x2", word: "size" });
    expect(gateHouseParts("damage", 3, L)).toEqual({ numeral: "x3", word: "damage" });
    expect(gateHouseParts("reverse", 2, L)).toEqual({ numeral: "÷2", word: "" });
    expect(gateHouseParts("release", 1, L)).toEqual({ numeral: "", word: "release" });
    // the old look's own labels, in sentence case
    expect(gateLabel("release", 1, L)).toBe("Release");
    for (const word of [L.speed, L.size, L.damage, L.bounce, L.gravity, L.balls, L.release, L.home]) expect(word).toBe(word.toLowerCase());
  });

  it("draws the board in bone lines and plain numerals: no gradient, no dash, no glow, no emoji, and the home line with no number on it", () => {
    const e = engineOf("multipliers");
    step(e, () => e.getMultipliersView().gatePasses >= 6);
    const view = e.getMultipliersView();
    const board = view.board!;
    const h = beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    drawMultipliersBoard(g, view, options(), DEFAULT_MULTIPLIER_LABELS, board.originY - board.side, board.floorY + 10);
    expect(drawn.length).toBeGreaterThan(10);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    for (const d of strokes(drawn)) expect([h.color, CLIP.ghost]).toContain(d.stroke);
    for (const d of fills(drawn)) expect(d.fill).toBe(h.color);
    const words = texts(drawn);
    expect(words.length).toBeGreaterThanOrEqual(board.gates.length);
    for (const d of words) {
      expect(d.font).toContain("Archivo");
      expect([h.color, CLIP.dim]).toContain(d.fill);
      expect(EMOJI.test(String(d.args[0]))).toBe(false);
      expect(String(d.args[0])).not.toMatch(/\p{Lu}{2}/u);
      expect(String(d.args[0])).not.toContain(String(DEFAULT_MULTIPLIER_LABELS.home));
    }
    // every gate is a hairline bar across its slot, with its numeral
    expect(strokes(drawn).filter((d) => d.width === h.hair && d.stroke === h.color).length).toBeGreaterThanOrEqual(board.gates.length);
    expect(words.some((d) => /^[x÷]\d/.test(String(d.args[0])))).toBe(true);
    // a closed release door's timer is written with its unit ("0.7 s"), never a bare decimal
    const doors = board.gates.filter((gate) => gate.kind === "release" && !gate.open).length;
    const timers = words.map((d) => String(d.args[0])).filter((text) => /^\d+\.\d/.test(text));
    for (const text of timers) expect(text).toMatch(/^\d+\.\d s$/);
    if (doors > 0) expect(timers.length).toBeGreaterThan(0);
    const shut = { ...view, board: { ...board, gates: board.gates.map((gate, i) => (i === 0 ? { ...gate, kind: "release", open: false, period: 2, phase: 0 } : gate)) } } as typeof view;
    const door = recorder(WORLD.width);
    drawMultipliersBoard(door.g, shut, options(), DEFAULT_MULTIPLIER_LABELS, board.originY - board.side, board.floorY + 10);
    const wait = 2 - (((view.tick * view.tickMs) / 1000) % 2);
    expect(texts(door.drawn).map((d) => String(d.args[0]))).toContain(`${wait.toFixed(1)} s`);
    // (in Polish and Spanish with the comma the head block writes)
    const polish = recorder(WORLD.width);
    beginHead(emptyHead(), undefined, "pl");
    drawMultipliersBoard(polish.g, shut, options(), DEFAULT_MULTIPLIER_LABELS, board.originY - board.side, board.floorY + 10);
    endHead();
    expect(texts(polish.drawn).map((d) => String(d.args[0]))).toContain(`${wait.toFixed(1).replace(".", ",")} s`);
    endHouse();
    // the old look keeps its board, and names home in words: no emoji in any look
    const old = recorder(WORLD.width);
    drawMultipliersBoard(old.g, view, options(), DEFAULT_MULTIPLIER_LABELS, board.originY - board.side, board.floorY + 10);
    expect(called(old.ctx, /Gradient/).length).toBeGreaterThan(0);
    expect(texts(old.drawn).map((d) => String(d.args[0]))).toContain(`Home ${view.home}`);
    for (const d of texts(old.drawn)) {
      expect(EMOJI.test(String(d.args[0]))).toBe(false);
      expect(d.font).toContain("Archivo");
    }
  });

  it("fills the HOME tray with one dot a ball that made it, row on row from the floor, and never past its line", () => {
    expect(homeDots(400, 90, 450, 0)).toMatchObject({ count: 0 });
    expect(homeDots(0, 90, 450, 5)).toEqual({ perRow: 0, rows: 0, step: 0, count: 0 });
    const tray = homeDots(400, 90, 450, 37);
    expect(tray.count).toBe(37);
    expect(tray.step).toBeGreaterThanOrEqual(HOUSE_HOME_STEP * 450);
    expect(tray.perRow * tray.step).toBeCloseTo(400, 9);
    expect(tray.rows * tray.step).toBeLessThanOrEqual(90);
    expect(homeDots(400, 90, 450, 1e9).count).toBe(tray.perRow * tray.rows);
    expect(HOUSE_HOME_DOT).toBeLessThan(0.5); // (two dots never touch)
    const e = engineOf("multipliers");
    step(e, () => e.getMultipliersView().home >= 12);
    const view = e.getMultipliersView();
    const board = view.board!;
    beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    drawMultipliersBoard(g, view, options(), DEFAULT_MULTIPLIER_LABELS, board.originY - board.side, board.floorY + 10);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(fills(drawn).filter((d) => d.fill === CLIP.vermilion).length).toBe(1);
    const dots = called(ctx, /^arc$/).map((c) => c.args as number[]).filter((a) => a[1] > board.homeY && a[1] < board.floorY && a[0] > board.left && a[0] < board.right);
    expect(dots.length).toBeGreaterThanOrEqual(view.home);
  });

  it("draws every ball of the board as one flat disc in the run's ball colour, with tails only while they are few", () => {
    const e = engineOf("multipliers");
    step(e, () => e.getBalls().length >= 60);
    const balls = e.getBalls();
    beginHouse(WORLD.width);
    const { ctx, g, drawn } = recorder(WORLD.width);
    drawMultipliersBalls(g, balls, options(), -1e9, 1e9);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(drawn.map((d) => [d.name, d.fill])).toEqual([["fill", CLIP.vermilion]]);
    expect(called(ctx, /^arc$/).length).toBe(balls.length);
    const few = recorder(WORLD.width);
    drawMultipliersBalls(few.g, balls.slice(0, 3), options({ ballColor: CLIP.cobalt }), -1e9, 1e9);
    expect(few.drawn.length).toBeGreaterThan(1);
    for (const d of few.drawn) expect([d.fill, d.stroke]).toContain(CLIP.cobalt);
    expect(flat(few.ctx, few.drawn)).toBe(true);
    // a crowd is its discs: from five balls on, one fill and no tail
    const crowd = recorder(WORLD.width);
    drawMultipliersBalls(crowd.g, balls.slice(0, HOUSE_CROWD_TAILS + 1), options(), -1e9, 1e9);
    expect(crowd.drawn.map((d) => d.name)).toEqual(["fill"]);
    const last = recorder(WORLD.width);
    drawMultipliersBalls(last.g, balls.slice(0, HOUSE_CROWD_TAILS), options(), -1e9, 1e9);
    expect(last.drawn.map((d) => d.name)).toEqual(Array.from({ length: HOUSE_CROWD_TAILS + 1 }, () => "fill")); // (a tail each, one flat shape, then the discs in one fill)
  });

  it("shows no badge and no pill over the board: the balls home are the head block's count and the verdict's result, over the clones they came from", () => {
    const e = engineOf("multipliers");
    step(e, () => e.getMultipliersView().home >= 3);
    const board = e.getMultipliersView();
    beginHouse(WORLD.width);
    const { g, drawn } = recorder(WORLD.width);
    expect(drawMultiplierHud(g, e.getMultiplierView(), DEFAULT_MULTIPLIER_LABELS, 0, 0, WORLD.width, e.getElapsedMs(), board)).toBe(-1);
    expect(drawn).toEqual([]);
    endHouse();
    const old = recorder(WORLD.width);
    drawMultiplierHud(old.g, e.getMultiplierView(), DEFAULT_MULTIPLIER_LABELS, 0, 0, WORLD.width, e.getElapsedMs(), board);
    expect(texts(old.drawn).map((d) => String(d.args[0]))).toContain(`Home ${board.home}`);
    for (const d of texts(old.drawn)) expect(EMOJI.test(String(d.args[0]))).toBe(false);
    // the result is the hook's answer: the balls home, over the clones they came from and the lost ones, in the three
    // languages' own messages
    expect(multipliersHouseResult(142, "of 255 clones", "")).toEqual({ value: "142", label: "of 255 clones" });
    expect(multipliersHouseResult(12, "z 15 klonów", "Zgubione: 3")).toEqual({ value: "12", label: "z 15 klonów · zgubione: 3" });
    expect(multipliersHouseResult(1, "de 1 clon", "")).toEqual({ value: "1", label: "de 1 clon" });
    for (const locale of ["en", "pl", "es"]) {
      const m = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", `${locale}.json`), "utf8")).Simulator;
      expect(m.canvasMpHomeVerdict, locale).toMatch(/^\p{Lu}[\p{L} ]{1,10}\.$/u); // (one or two words and a full stop)
      expect(m.canvasMpHomeOfClones, locale).toContain("#");
      expect(m.canvasMpHomeOfClones, locale).not.toMatch(/\p{Lu}/u);
    }
  });
});

describe("the canvas' wiring (Canvas.tsx)", () => {
  it("hands each mode's count to the head block and its ending to the verdict", () => {
    expect(canvasSource).toContain("else if (plView && house && !replay) handCounter({ value: String(Math.max(0, plView.layers - plView.gone)), unit: `/ ${plView.layers}`,");
    expect(canvasSource).toContain('else if (multBoard && house && !replay) handCounter({ value: String(multBoard.home), unit: "", label: multLabels.home }, "0000");');
    expect(canvasSource).toContain("else if (conveyorView && conveyorView.layout && house && !replay) handCounter(conveyorHouseCounter(conveyorView, L.conveyor ?? DEFAULT_CONVEYOR_LABELS));");
    // (a sort that ended with every ball home: the verdict and its whole count through the hold and the remix, so a clip's last frame carries the result)
    expect(canvasSource).toContain('if (csHouse.phase !== "sort" && csHouse.completeOk) handVerdict(L.sortedVerdict ?? DEFAULT_LABELS.sortedVerdict!, { value: String(csHouse.total), unit: `/ ${csHouse.total}`, label: L.ballsLabel });');
    expect(canvasSource).toContain('else if (csHouse.phase !== "remix") handCounter({ value: String(csHouse.sorted), unit: `/ ${csHouse.total}`, label: sortedLabel });');
    expect(canvasSource).toContain("resultInParts(cvEnd.value, cvEnd.label, cvEnd.unit);");
    expect(canvasSource).toContain("resultInParts(mpEnd.value, mpEnd.label);");
    // (Multipliers' ending: one word for the verdict, the balls home its numeral)
    expect(canvasSource).toContain("const mpEnd = multipliersHouseResult(multBoard.home, (L.homeOfClones ?? DEFAULT_LABELS.homeOfClones!)(multBoard.clones), multBoard.lost > 0 ? (L.madeItHomeLost ?? DEFAULT_LABELS.madeItHomeLost!)(multBoard.lost) : \"\");");
    expect(canvasSource).toContain("bigBanner(house ? L.homeVerdict ?? DEFAULT_LABELS.homeVerdict! : (L.madeItHome ?? DEFAULT_LABELS.madeItHome!)(multBoard.home),");
  });

  it("draws Colour Sort's balls in their ring's colour of the set, and the conveyor's and the board's lines all in the wall colour", () => {
    expect(canvasSource.match(/csHouse \? colourSortHouseColor\(csHouse, ball\.color\)/g)!.length).toBe(2);
    expect(canvasSource).toContain("index === houseNext || walls.length <= 1 || engine.isConveyorMode() || engine.isMultipliersMode() ? p.circleColor : houseWaiting;");
    expect(canvasSource).toContain("if (house && conveyorView && houseLook && !replay) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);");
    expect(canvasSource).toContain("multRender.ballColor = engine.config.ballColor || CLIP.vermilion;");
  });

  it("draws the conveyor's balls in the run's one ball colour with short tails while they are few, and no cloud of specks over the board, the belt or the layers", () => {
    expect(canvasSource).toContain("const cvHouseColor = house && conveyorView ? engine.config.ballColor || CLIP.vermilion : null;");
    expect(canvasSource.match(/cvHouseColor \?/g)!.length).toBe(2);
    // (a crowd is its discs: more than HOUSE_CROWD_TAILS balls on the belt and none has a tail)
    expect(canvasSource).toContain("if (balls.length <= HOUSE_CROWD_TAILS) drawHouseTail(ctx, len, at, ball.radius, color, p.trailThickness, Math.max(houseTailFrom(len, ball.radius, houseSide), houseSwarmTailFrom(len, CONVEYOR_HOUSE_TAILS)));");
    expect(HOUSE_CROWD_TAILS).toBeLessThan(HOUSE_SWARM_TAILS);
    expect(CONVEYOR_HOUSE_TAILS).toBeGreaterThan(HOUSE_SWARM_TAILS);
    // (the engine keeps twenty points of a ball's way: more than half of them are drawn, never all)
    expect(houseSwarmTailFrom(20, CONVEYOR_HOUSE_TAILS)).toBeGreaterThan(1);
    expect(houseSwarmTailFrom(20, CONVEYOR_HOUSE_TAILS)).toBeLessThanOrEqual(10);
    expect(canvasSource).toContain("if (house && (multBoard || conveyorView || plView)) break;");
  });
});
