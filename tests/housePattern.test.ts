import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DM_HOUSE_CHORD_ALPHA, DM_HARMONOGRAPH_LOOK, DM_ORBITS_LOOK, DM_STAR_COUNT, DrawingMachineLayer, dmChordInk, rampPalette } from "@/components/simulator/drawingMachineRenderer";
import { houseNoteColor } from "@/components/simulator/houseEvents";
import { HOUSE_MARGIN, houseFieldView } from "@/components/simulator/houseView";
import { IllusionLayer, illusionHouseHook, illusionHouseSecondsToLine, stageReveal, type IllusionRenderOptions } from "@/components/simulator/illusionRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { DEFAULT_SAND_PLATE_LABELS, SAND_HOUSE_BANDS, SAND_HOUSE_STRUCK, SAND_HOUSE_TINT, SandPlateLayer, sandHouseBand, sandHouseGrains, sandHouseNote } from "@/components/simulator/sandPlateRenderer";
import { WT_HOUSE_BELL_LIT, WT_HOUSE_SOURCE_RADIUS, WT_WATER, WaveTankLayer, waveTankHouseColors } from "@/components/simulator/waveTankRenderer";
import type { WobbleLayer } from "@/components/simulator/wobbleRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, HOUSE_MODES, clipHair, clipLine, clipMix, houseLookDraws } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { counterOfText } from "@/lib/recording/headBlock";
import { verdictWords } from "@/lib/recording/clipText";
import { settingsFromSearchParams, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";
import { HOOK_LINE_MAX, HOOK_SIZE_MIN, hookFit } from "./houseHookFit";

/*
 * --- plate-redesign --- The four pattern modes in the house look: Circle Illusion, Wave Tank, Sand Plate and Drawing
 * Machines. A calm picture holds without light: flat lines and discs on one ground, a colour that says what a thing is and
 * never changes on a hit, and each event (a touch, a join, a reveal, a note, a section change, the chord) shown as weight,
 * size or one ring. The count and the ending are the head block's. Drawing Machines keeps its paper, brass and ink. In every
 * other look each renderer draws what it drew.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const PATTERN_MODES = ["illusion", "waveTank", "sandPlate", "drawingMachine"] as const;
/** The start looks of the four modes (the modes tool's start settings). */
const START: Record<(typeof PATTERN_MODES)[number], string> = {
  illusion: "mode=illusion&ilc=4&ilsg=1",
  waveTank: "mode=waveTank&wtG=2%4013%2C+1%408%2C+7%409&wtD=2.5",
  sandPlate: "mode=sandPlate",
  drawingMachine: "mode=drawingMachine&bg1=%2305060c&bg2=%2305060c&dmm=orbits",
};
const HEX = /^#[0-9a-f]{6}$/;
const SIDE = 1080;
const STEP = 1000 / 60;
const RAMP = new Set(Array.from({ length: 25 }, (_, i) => houseNoteColor(i / 24)));

interface Drawn {
  name: string;
  args: unknown[];
  stroke: unknown;
  fill: unknown;
  alpha: number;
  width: number;
  blur: number;
}

/** A fake canvas whose drawing calls remember the state they were made with. */
function recorder(side = SIDE): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect", "drawImage"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, blur: ctx.shadowBlur });
      return logged(...args);
    };
  }
  // (save and restore keep the alpha, as a canvas does: a helper that fades inside its own save leaves none behind)
  const kept: number[] = [];
  const save = ctx.save as () => void;
  const restore = ctx.restore as () => void;
  ctx.save = () => {
    kept.push(ctx.globalAlpha);
    save();
  };
  ctx.restore = () => {
    if (kept.length) ctx.globalAlpha = kept.pop()!;
    restore();
  };
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}

const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
const gradients = (ctx: FakeContext) => ctx.calls.filter((c) => /Gradient/.test(c.name)).length;
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => String(d.fill));
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke" || d.name === "strokeRect").map((d) => String(d.stroke));

/** A house frame is flat: nothing glows, no gradient is made, every colour is one flat #rrggbb, and the context is left as it was found. */
function expectFlat(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  expect(drawn.filter((d) => d.blur !== 0), label).toEqual([]);
  expect(gradients(ctx), label).toBe(0);
  for (const color of [...fills(drawn), ...strokes(drawn)]) expect(color, label).toMatch(HEX);
  expect(ctx.globalCompositeOperation, label).toBe("source-over");
  expect(ctx.shadowBlur, label).toBe(0);
  expect(balanced(ctx), label).toBe(true);
}

function settingsOf(query: string, change?: (s: SimulatorSettings) => void): SimulatorSettings {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  change?.(s);
  return s;
}

/** The engine of a link at its start settings (or of those settings changed), on a square page. */
function engineOf(query: string, change?: (s: SimulatorSettings) => void, seed = 1): PhysicsEngine {
  const s = settingsOf(query, change);
  return createEngineForSettings(physicsConfigOfSettings(s, { width: SIDE, height: SIDE }), s.mode, modeSettingsOfSettings(s), seed);
}

function run(engine: PhysicsEngine, seconds: number, until?: () => boolean) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
    if (until?.()) return;
  }
}

/** Walls that do not wobble: a circle is a circle. */
const still = { traceCircle: (ctx: CanvasRenderingContext2D, _index: number, x: number, y: number, r: number) => ctx.arc(x, y, r, 0, 2 * Math.PI) } as unknown as WobbleLayer;

afterEach(() => {
  endHouse();
  vi.unstubAllGlobals();
});

describe("the house look's list", () => {
  it("holds the four pattern modes, drawn in the look when the theme asks for it", () => {
    for (const mode of PATTERN_MODES) {
      expect(HOUSE_MODES, mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
      expect(settingsOf(START[mode]).mode, mode).toBe(mode);
    }
  });
});

describe("Circle Illusion in the house look", () => {
  const options = (engine: PhysicsEngine): IllusionRenderOptions => ({ wallColor: () => CLIP.bone, rainbow: false, wallThickness: clipLine(SIDE), showGlow: false, showTrails: true, trailThickness: 0.8, dpr: 1, nowMs: engine.getElapsedMs() });
  const frame = (engine: PhysicsEngine, house: boolean) => {
    const { ctx, g, drawn } = recorder();
    if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
    const layer = new IllusionLayer();
    const view = engine.getIllusionView();
    layer.drawStage(g, view, options(engine), still);
    const stage = drawn.length;
    layer.drawBodies(g, engine.getBalls(), view, options(engine), still);
    const bodies = drawn.slice(stage);
    const before = drawn.length;
    layer.drawOverlay(g, SIDE, SIDE, view, engine.getElapsedMs(), { revealed: "Revealed.", painted: (pct) => `${pct}% painted` });
    endHouse();
    return { ctx, drawn, stage: drawn.slice(0, stage), bodies, overlay: drawn.slice(before), view };
  };
  const types = ["lines", "rings", "nested", "whitespace"] as const;
  const typed = (type: (typeof types)[number]) => engineOf("mode=illusion", (s) => { s.ilType = type; });

  it("draws every type flat, in colours of the look, with no light over the frame", () => {
    for (const type of types) {
      const engine = typed(type);
      run(engine, 3);
      const f = frame(engine, true);
      expect(f.view.type, type).toBe(type);
      expectFlat(f.ctx, f.drawn, type);
      expect(f.overlay, `${type}: the overlay draws nothing: the count and the reveal are the head block's`).toEqual([]);
      for (const color of f.view.colors) {
        expect(fills(f.drawn), `${type}: none of the mode's own hues`).not.toContain(color);
        expect(strokes(f.drawn), `${type}: none of the mode's own hues`).not.toContain(color);
      }
      // (today's look glows, shades or draws in the mode's hues)
      const own = frame(engine, false);
      expect(gradients(own.ctx) > 0 || [...fills(own.drawn), ...strokes(own.drawn)].some((c) => !HEX.test(c)), type).toBe(true);
    }
  });

  it("keeps the lines' balls the wall colour on ghost spokes: a touch makes its spoke heavier and the ball larger, and changes no hue", () => {
    const engine = engineOf("mode=illusion");
    run(engine, 3);
    const f = frame(engine, true);
    const n = f.view.count;
    // the balls: one flat disc each, in the wall colour, struck or not
    expect(f.bodies.length).toBe(n);
    expect(new Set(fills(f.bodies))).toEqual(new Set([CLIP.bone]));
    // the spokes come first: hairs, ghost grey at rest; a struck one nearer the wall colour and heavier
    const spokes = f.stage.slice(0, n);
    for (const spoke of spokes) {
      expect(spoke.name).toBe("stroke");
      expect(spoke.width).toBeGreaterThanOrEqual(clipHair(SIDE));
      expect(spoke.width).toBeLessThan(clipLine(SIDE));
      expect(spoke.width > clipHair(SIDE) + 1e-9).toBe(spoke.stroke !== CLIP.ghost);
    }
    expect(spokes.some((d) => d.stroke === CLIP.ghost)).toBe(true);
    expect(spokes.some((d) => d.stroke !== CLIP.ghost)).toBe(true);
    // then the big circle, in the wall colour at the look's line
    expect(f.stage[n].stroke).toBe(CLIP.bone);
    expect(f.stage[n].width).toBeCloseTo(clipLine(SIDE), 6);
    // a ball swells while its note sounds: the largest disc is larger than a ball at rest
    const discs = f.ctx.calls.filter((c) => c.name === "arc").slice(-n).map((c) => Number(c.args[2]));
    expect(Math.max(...discs)).toBeGreaterThan(Math.max(...Array.from(f.view.r)) + 0.5);
    expect(Math.min(...discs)).toBeCloseTo(Math.min(...Array.from(f.view.r)), 6);
  });

  it("lands the staged build's reveal: the tracks go, the rolling circle comes in vermilion, the big circle throws its ring", () => {
    const engine = engineOf(START.illusion);
    const view = engine.getIllusionView();
    expect(view.staged).toBe(true);
    run(engine, 0.5);
    const early = frame(engine, true);
    const joined = Array.from(view.joinSec).filter((sec) => sec <= engine.getElapsedMs() / 1000).length;
    expect(early.bodies.filter((d) => d.name === "fill").length).toBe(joined);
    expect(joined).toBeGreaterThan(0);
    expect(joined).toBeLessThan(view.count);
    // (a spoke whose ball is still to come waits fainter than a joined one)
    expect(strokes(early.stage)).toContain(CLIP.hatch);
    expect([...fills(early.drawn), ...strokes(early.drawn)]).not.toContain(CLIP.vermilion);
    run(engine, 30, () => view.revealed && stageReveal(view, engine.getElapsedMs()) > 0.2 && stageReveal(view, engine.getElapsedMs()) < 1);
    expect(view.revealed).toBe(true);
    expect(view.finished).toBe(false);
    const coming = frame(engine, true);
    expectFlat(coming.ctx, coming.drawn, "the reveal");
    expect(strokes(coming.stage)).not.toContain(CLIP.ghost);
    run(engine, 30, () => stageReveal(view, engine.getElapsedMs()) >= 1);
    const landed = frame(engine, true);
    const circle = landed.stage.filter((d) => d.name === "stroke" && d.stroke === CLIP.vermilion);
    expect(circle.length).toBeGreaterThan(0);
    expect(Math.max(...circle.map((d) => d.width))).toBeGreaterThanOrEqual(clipLine(SIDE));
    expect(new Set(fills(landed.bodies))).toEqual(new Set([CLIP.bone]));
  });

  it("paints the hidden picture's arena in the wall colour and the painters vermilion", () => {
    const made: FakeContext[] = [];
    vi.stubGlobal("document", { createElement: () => { const c = fakeCanvas(8, 8); made.push(c.ctx); return c; } });
    const engine = typed("whitespace");
    run(engine, 2);
    const f = frame(engine, true);
    expect(made.length).toBe(1);
    const discs = made[0].calls.filter((c) => c.name === "fill");
    expect(discs.length).toBeGreaterThan(0);
    expect(new Set(fills(f.bodies))).toEqual(new Set([CLIP.vermilion]));
    expect(f.stage.some((d) => d.name === "drawImage")).toBe(true);
    // the same layer in today's look is repainted white: the paper's colour is part of what the layer holds
    const before = made[0].calls.filter((c) => c.name === "clearRect").length;
    const layer = new IllusionLayer();
    const { g } = recorder();
    const o = options(engine);
    beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
    layer.drawStage(g, f.view, o, still);
    endHouse();
    layer.drawStage(g, f.view, o, still);
    expect(made.length).toBe(2);
    expect(made[1].calls.filter((c) => c.name === "clearRect").length).toBe(2);
    expect(before).toBe(1);
  });
});

describe("Wave Tank in the house look", () => {
  const frame = (engine: PhysicsEngine, house: boolean) => {
    const { ctx, g, drawn } = recorder();
    if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
    const layer = new WaveTankLayer();
    layer.drawStage(g, engine.getWaveTankView(), engine.getElapsedMs() / 1000, { dpr: 1, showGlow: false, background: CLIP.ground });
    endHouse();
    return { ctx, drawn, layer };
  };

  it("draws the water in flat steps of grey, the bar in the wall colour and the bells as vermilion dots, with nothing see-through", () => {
    const engine = engineOf(START.waveTank);
    run(engine, 4);
    const f = frame(engine, true);
    expectFlat(f.ctx, f.drawn, "wave tank");
    const colors = waveTankHouseColors();
    expect(colors.water.length).toBe(WT_WATER.length);
    expect(colors.water[0]).toBe(CLIP.ground);
    for (let k = 1; k < colors.water.length; k++) expect(colors.water[k]).not.toBe(colors.water[k - 1]);
    expect(colors.lines).toEqual([CLIP.ghost, CLIP.dim, CLIP.bone]);
    const used = new Set([...fills(f.drawn), ...strokes(f.drawn)]);
    for (const own of WT_WATER) expect(used.has(own), own).toBe(false);
    // the interference is in the picture: more than two of the water's steps, and the bright one among them
    const water = colors.water.filter((c) => fills(f.drawn).includes(c));
    expect(water.length).toBeGreaterThanOrEqual(3);
    expect(fills(f.drawn)).toContain(CLIP.vermilion);
    expect(strokes(f.drawn)).toContain(CLIP.bone);
    // (the ring a struck bell throws fades; everything else is drawn whole)
    const faint = f.drawn.filter((d) => d.alpha !== 1);
    for (const d of faint) expect(d.name === "stroke" && d.stroke === CLIP.bone && d.width === clipHair(SIDE), JSON.stringify([d.name, d.stroke, d.fill, d.width, d.alpha])).toBe(true);
    expect(f.layer.ridgesDrawn).toBeGreaterThan(10);
    expect(f.layer.litBells).toBeGreaterThan(0);
    expect(WT_HOUSE_BELL_LIT).toBe(0.25);
    // today's look: the lit blue water
    const own = frame(engine, false);
    expect(fills(own.drawn).some((c) => (WT_WATER as readonly string[]).includes(c))).toBe(true);
    expect(own.drawn.some((d) => d.alpha !== 1)).toBe(true);
    expect(own.layer.ridgesDrawn).toBe(f.layer.ridgesDrawn);
    expect(own.layer.litBells).toBe(f.layer.litBells);
  });

  it("starts on still water: the wave crosses the tank as the start's strike settles, and the bar carries the strike", () => {
    const engine = engineOf(START.waveTank);
    run(engine, 0.1);
    const colors = waveTankHouseColors();
    const hold = frame(engine, true);
    expectFlat(hold.ctx, hold.drawn, "the hold");
    // (the incoming wave behind the wall is drawn; past the wall the water is the ground's own colour)
    const lit = (f: typeof hold) => colors.water.filter((c, k) => k > 0 && k !== 3 && fills(f.drawn).includes(c));
    expect(lit(hold)).toEqual([]);
    expect(fills(hold.drawn)).toContain(colors.water[3]);
    // (no bell is lit before the wave is there, however bright the water's own level; they light with the pillars)
    expect(fills(hold.drawn)).not.toContain(CLIP.vermilion);
    const bar = (f: typeof hold) => Math.max(...f.drawn.filter((d) => d.name === "stroke" && d.stroke === CLIP.bone).map((d) => d.width));
    run(engine, 0.35);
    const crossing = frame(engine, true);
    expect(lit(crossing).length).toBeGreaterThan(0);
    run(engine, 1);
    const there = frame(engine, true);
    expect(lit(there).length).toBeGreaterThanOrEqual(lit(crossing).length);
    expect(lit(there).length).toBeGreaterThanOrEqual(2);
    expect(fills(there.drawn)).toContain(CLIP.vermilion);
    expect(bar(hold)).toBeGreaterThan(2 * bar(there));
    // today's look starts as it always did: lit from its first frame
    const fresh = engineOf(START.waveTank);
    run(fresh, 0.1);
    expect(new Set(fills(frame(fresh, false).drawn).filter((c) => (WT_WATER as readonly string[]).includes(c))).size).toBeGreaterThanOrEqual(3);
  });

  it("strikes the wall to the wall colour at a section change", () => {
    const engine = engineOf(START.waveTank);
    const view = engine.getWaveTankView();
    run(engine, 30, () => view.sectionChanges > 0);
    expect(view.sectionChanges).toBeGreaterThan(0);
    const at = frame(engine, true);
    expectFlat(at.ctx, at.drawn, "the change");
    const slab = at.drawn.filter((d) => d.name === "fill" && d.fill === CLIP.bone);
    run(engine, 2);
    const later = frame(engine, true);
    const settled = later.drawn.filter((d) => d.name === "fill" && d.fill === CLIP.bone);
    expect(slab.length).toBeGreaterThan(settled.length);
    expect(fills(later.drawn)).toContain(clipMix(CLIP.ground, CLIP.bone, 0.62));
  });
});

describe("Wave Tank with point sources in the house look", () => {
  const POINTS = "mode=waveTank&wtSrc=points&wtG=2%4010&wtD=3";
  /** The filled circles of a frame, in the order drawn. */
  const discs = (engine: PhysicsEngine, house: boolean) => {
    const { ctx, g, drawn } = recorder();
    const at: { x: number; y: number; r: number; fill: string }[] = [];
    let arc: number[] | null = null;
    const path = ctx.beginPath as () => void;
    const draw = ctx.arc as (...args: number[]) => void;
    const fill = ctx.fill as (...args: unknown[]) => void;
    ctx.beginPath = () => {
      arc = null;
      path();
    };
    ctx.arc = (...args: number[]) => {
      arc = args;
      draw(...args);
    };
    ctx.fill = (...args: unknown[]) => {
      if (arc) at.push({ x: arc[0], y: arc[1], r: arc[2], fill: String(ctx.fillStyle) });
      fill(...args);
    };
    if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
    const layer = new WaveTankLayer();
    layer.drawStage(g, engine.getWaveTankView(), engine.getElapsedMs() / 1000, { dpr: 1, showGlow: false, background: CLIP.ground });
    endHouse();
    return { ctx, drawn, layer, at };
  };

  it("draws no bar and no wall: a vermilion disc for each source, apart from the bone crests round it", () => {
    const engine = engineOf(POINTS);
    run(engine, 4);
    const view = engine.getWaveTankView();
    expect(view.source).toBe("points");
    const f = discs(engine, true);
    expectFlat(f.ctx, f.drawn, "point sources");
    const colors = waveTankHouseColors();
    // the wall's two tones and the paddle's face are not there
    expect(fills(f.drawn)).not.toContain(clipMix(CLIP.ground, CLIP.bone, 0.62));
    expect(f.at.length).toBe(view.gapX.length + view.bells);
    view.gapX.forEach((_, k) => {
      expect(f.at[k].fill).toBe(CLIP.vermilion);
      expect(f.at[k].r).toBeGreaterThanOrEqual(WT_HOUSE_SOURCE_RADIUS * SIDE - 1e-6);
    });
    // two sources, side by side about the middle of the tank
    expect(f.at[0].x).toBeLessThan(SIDE / 2);
    expect(f.at[1].x).toBeGreaterThan(SIDE / 2);
    expect(f.at[0].y).toBeCloseTo(f.at[1].y, 6);
    // the interference is in the picture, in the look's greys, and the loud bells are vermilion
    expect(colors.water.filter((c) => fills(f.drawn).includes(c)).length).toBeGreaterThanOrEqual(3);
    for (const own of WT_WATER) expect(fills(f.drawn), own).not.toContain(own);
    expect(f.at.slice(2).map((d) => d.fill)).toContain(CLIP.vermilion);
    // today's look: its golden dots on the lit blue water, the same ridges
    const own = discs(engine, false);
    expect(fills(own.drawn).some((c) => (WT_WATER as readonly string[]).includes(c))).toBe(true);
    expect(own.layer.ridgesDrawn).toBe(f.layer.ridgesDrawn);
  });

  it("starts on still water past the sources, with the start's strike on them", () => {
    const engine = engineOf(POINTS);
    run(engine, 0.1);
    const hold = discs(engine, true);
    expectFlat(hold.ctx, hold.drawn, "the hold");
    const bells = (f: typeof hold) => f.at.slice(2).map((d) => d.fill);
    expect(bells(hold)).not.toContain(CLIP.vermilion);
    // the same phase of the push once the strike is over: smaller, and the water has reached the bells
    const cycle = 1 / engine.getWaveTankView().frequency;
    run(engine, Math.ceil(2 / cycle) * cycle);
    const later = discs(engine, true);
    expect(hold.at[0].r).toBeGreaterThan(1.3 * later.at[0].r);
    expect(bells(later)).toContain(CLIP.vermilion);
  });
});

describe("Sand Plate in the house look", () => {
  const frame = (engine: PhysicsEngine, house: boolean) => {
    const { ctx, g, drawn } = recorder();
    if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
    const layer = new SandPlateLayer();
    const view = engine.getSandPlateView();
    layer.drawWorld(g, view);
    layer.drawEffects(g, view);
    const world = drawn.length;
    layer.drawOverlay(g, view);
    endHouse();
    return { ctx, drawn, world: drawn.slice(0, world), dots: drawn.slice(world), view, layer };
  };

  it("gives every note one colour off the look's ramp, low to high", () => {
    expect(sandHouseNote(0, 8)).toBe(houseNoteColor(0));
    expect(sandHouseNote(7, 8)).toBe(houseNoteColor(1));
    expect(sandHouseNote(0, 1)).toBe(houseNoteColor(0));
    const notes = Array.from({ length: 8 }, (_, k) => sandHouseNote(k, 8));
    expect(new Set(notes).size).toBe(8);
    for (const note of notes) expect(RAMP.has(note), note).toBe(true);
    const [rest, sliding, flying] = sandHouseGrains(notes[2]);
    expect(rest).toBe(notes[2]);
    expect(sliding).toBe(clipMix(notes[2], CLIP.bone, 0.55));
    expect(flying).toBe(clipMix(CLIP.ground, CLIP.bone, 0.5));
  });

  it("draws the plate as a struck outline and the sand in the note's colour: flat, whole, and never a hue of the old plate", () => {
    const engine = engineOf(START.sandPlate);
    run(engine, 3);
    const f = frame(engine, true);
    expectFlat(f.ctx, f.drawn, "sand plate");
    for (const d of f.drawn) expect(d.alpha, d.name).toBe(1);
    const note = sandHouseNote(f.view.note, f.view.settings.notes);
    const grains = sandHouseGrains(note);
    const used = fills(f.world);
    expect(used).toContain(grains[0]);
    for (const color of used) expect([...grains, CLIP.ghost], color).toContain(color);
    const outline = f.world.filter((d) => d.name === "strokeRect");
    expect(outline.length).toBe(1);
    expect(outline[0].args).toEqual([f.view.frame.left, f.view.frame.top, f.view.frame.side, f.view.frame.side]);
    expect(outline[0].width).toBeGreaterThanOrEqual(clipLine(SIDE));
    // the dots: the notes played and the one ringing in their colours, the ones to come ghost grey
    expect(f.dots.length).toBe(f.view.settings.notes);
    f.dots.forEach((dot, k) => expect(String(dot.fill), `dot ${k}`).toBe(k <= f.view.note ? sandHouseNote(k, f.view.settings.notes) : CLIP.ghost));
    // (one level row, clear of the plate)
    const heights = new Set(f.ctx.calls.filter((c) => c.name === "arc").slice(-f.dots.length).map((c) => c.args[1]));
    expect(heights.size).toBe(1);
    expect([...heights][0] as number).toBeGreaterThan(f.view.frame.top + f.view.frame.side + 2 * clipLine(SIDE));
    const own = frame(engine, false);
    expect([...fills(own.drawn), ...strokes(own.drawn)].some((c) => /^hsl/.test(c))).toBe(true);
  });

  it("lays the shaking lobes in one flat grey, whatever the note, with a smooth edge", () => {
    const images: Uint8ClampedArray[] = [];
    vi.stubGlobal("document", {
      createElement: () => {
        const canvas = fakeCanvas();
        canvas.ctx.createImageData = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        canvas.ctx.putImageData = (image: { data: Uint8ClampedArray }) => void images.push(image.data.slice());
        return canvas;
      },
    });
    const engine = engineOf(START.sandPlate);
    for (const seconds of [1, 2.4]) {
      run(engine, seconds);
      frame(engine, true);
    }
    expect(images.length).toBe(2); // (one a note)
    const grey = clipMix(CLIP.ground, CLIP.bone, SAND_HOUSE_TINT);
    for (const data of images) {
      let inside = 0;
      let edge = 0;
      const seen = new Set<string>();
      for (let p = 0; p < data.length; p += 4) {
        if (data[p + 3] === 0) continue;
        seen.add(`#${[0, 1, 2].map((k) => data[p + k].toString(16).padStart(2, "0")).join("")}`);
        if (data[p + 3] === 255) inside++;
        else edge++;
      }
      expect([...seen]).toEqual([grey]);
      expect(edge).toBeGreaterThan(100);
      expect(edge).toBeLessThan(0.25 * inside); // (one dot of edge round a flat field, no soft light)
    }
  });

  it("weighs the outline by the start's strike or the note's, the heavier, never both", () => {
    const engine = engineOf(START.sandPlate);
    run(engine, 0.05);
    const first = frame(engine, true).world.filter((d) => d.name === "strokeRect")[0];
    expect(first.width).toBeCloseTo(4 * clipLine(SIDE), 6);
    run(engine, 1.6);
    const calm = frame(engine, true).world.filter((d) => d.name === "strokeRect")[0];
    expect(calm.width).toBeGreaterThanOrEqual(clipLine(SIDE));
    expect(calm.width).toBeLessThanOrEqual(clipLine(SIDE) * (1 + SAND_HOUSE_STRUCK));
  });

  it("ends without a rainbow, a flash or a lift: the colour runs out along the ramp and the plate stays where it was", () => {
    const engine = engineOf(START.sandPlate);
    const view = engine.getSandPlateView();
    const home = { ...view.frame };
    run(engine, 40, () => view.chordSec >= 0 && view.localSec - view.chordSec > 1.2);
    expect(view.chordSec).toBeGreaterThanOrEqual(0);
    const f = frame(engine, true);
    expectFlat(f.ctx, f.drawn, "the chord");
    const outline = f.world.filter((d) => d.name === "strokeRect");
    expect(outline[0].args).toEqual([home.left, home.top, home.side, home.side]);
    const bands = new Set(Array.from({ length: SAND_HOUSE_BANDS }, (_, k) => houseNoteColor(k / (SAND_HOUSE_BANDS - 1))));
    const flooded = fills(f.world).filter((c) => bands.has(c));
    expect(new Set(flooded).size).toBeGreaterThanOrEqual(4);
    for (const color of fills(f.world)) expect(bands.has(color) || color === CLIP.ghost || sandHouseGrains(sandHouseNote(view.note, view.settings.notes)).includes(color), color).toBe(true);
    expect(sandHouseBand(0)).toBe(0);
    expect(sandHouseBand(0.75)).toBe(SAND_HOUSE_BANDS - 1);
    expect(sandHouseBand(0.37)).toBe(3);
    // every dot lit, each in its own note's colour
    f.dots.forEach((dot, k) => expect(String(dot.fill)).toBe(sandHouseNote(k, view.settings.notes)));
    // (the note dots' box, which the live watermark keeps off, is where it was before the chord: nothing makes the badge move)
    const box = { ...f.layer.hudBox };
    const fresh = engineOf(START.sandPlate);
    run(fresh, 1);
    expect({ ...frame(fresh, true).layer.hudBox }).toEqual(box);
  });
});

describe("Drawing Machines in the house look", () => {
  const stage = (engine: PhysicsEngine, house: boolean) => {
    const { ctx, g, drawn } = recorder();
    if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
    const layer = new DrawingMachineLayer();
    const view = engine.getDrawingMachineView();
    layer.drawStage(g, view, { dpr: 1, showGlow: false });
    layer.drawBodies(g, view, { dpr: 1, showGlow: false });
    endHouse();
    return { ctx, drawn };
  };

  it("draws the years through the look's one ramp and leaves the sky to the frame's ground", () => {
    vi.stubGlobal("document", { createElement: () => fakeCanvas(8, 8) });
    const engine = engineOf(START.drawingMachine);
    run(engine, 2);
    const sky = (f: ReturnType<typeof stage>) => f.drawn.filter((d) => d.name === "fillRect" && d.fill === DM_ORBITS_LOOK.sky);
    const own = stage(engine, false);
    expect(sky(own).length).toBe(1);
    expect(sky(own)[0].args).toEqual([0, 0, SIDE, SIDE]);
    const house = stage(engine, true);
    expect(sky(house)).toEqual([]);
    // (nor the light: the sun's three glow rings and the halo of each planet)
    const drawnOf = (f: ReturnType<typeof stage>) => f.drawn.map((d) => `${d.name}|${String(d.fill)}|${String(d.stroke)}`);
    const light = (d: Drawn) => d.name === "fill" && (d.fill === DM_ORBITS_LOOK.sunGlow || d.alpha !== 1);
    expect(own.drawn.filter(light).length).toBe(5);
    expect(house.drawn.filter(light)).toEqual([]);
    const core = (d: Drawn) => d.name === "fill" && d.fill === DM_ORBITS_LOOK.sunCore;
    expect(own.drawn.filter(core).length).toBe(1);
    expect(house.drawn.filter(core)).toEqual([]); // (one flat disc)
    // (nor the stars: specks in the square alone would show where it ends)
    const star = (d: Drawn) => d.name === "fillRect" && /^rgba\((255, 255, 255|200, 215, 255), /.test(String(d.fill));
    expect(own.drawn.filter(star).length).toBe(DM_STAR_COUNT);
    expect(house.drawn.filter((d) => d.name === "fillRect")).toEqual([]);
    expect(house.drawn.length).toBe(own.drawn.length - 7 - DM_STAR_COUNT);
    // the same calls in the same places: the orbits a guide's grey, the sun amber, the marks and their joins bone, the chords
    // on the ramp from vermilion to bone; the planets in the colours they are known by
    const names = (f: ReturnType<typeof stage>) => f.drawn.map((d) => d.name);
    expect(names(house)).toEqual(names({ ...own, drawn: own.drawn.filter((d) => !light(d) && !core(d) && !star(d) && !(d.name === "fillRect" && d.fill === DM_ORBITS_LOOK.sky)) }));
    const strokes = new Set(house.drawn.filter((d) => d.name === "stroke").map((d) => String(d.stroke)));
    const ramp = rampPalette([CLIP.vermilion, CLIP.amber, CLIP.bone], DM_HOUSE_CHORD_ALPHA);
    expect(strokes.has(CLIP.ghost)).toBe(true);
    for (const c of strokes) expect([CLIP.ghost, CLIP.bone, ...ramp]).toContain(c);
    expect([...strokes].some((c) => ramp.includes(c))).toBe(true);
    const fills = drawnOf(house).join();
    const view = engine.getDrawingMachineView();
    for (const c of [view.innerColor, view.outerColor, CLIP.amber]) expect(fills).toContain(c);
  });

  it("lays the look's ramp down as flat paint, never added up to a yellow it does not have", () => {
    const opsOf = (query: string, on: boolean) => {
      const engine = engineOf(query);
      run(engine, 2);
      const ops: string[] = [];
      const { ctx, g } = recorder();
      const stroke = ctx.stroke as () => void;
      ctx.stroke = () => {
        ops.push(String(ctx.globalCompositeOperation));
        stroke();
      };
      if (on) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
      // (no document: the chords go straight onto the frame)
      new DrawingMachineLayer().drawStage(g, engine.getDrawingMachineView(), { dpr: 1, showGlow: true });
      endHouse();
      expect(ctx.globalCompositeOperation).toBe("source-over");
      return new Set(ops);
    };
    expect([...opsOf(START.drawingMachine, true)]).toEqual(["source-over"]);
    expect(opsOf(START.drawingMachine, false).has("lighter")).toBe(true); // (every other look adds light, as it did)
    expect(opsOf(`${START.drawingMachine}&dmi=ocean`, true).has("lighter")).toBe(true); // (an ink the visitor chose, as chosen)
  });

  it("draws the orbits and Chord Stars' circle as wide as the words over them, about their own centre", () => {
    const words = SIDE / 2 - (HOUSE_MARGIN * SIDE) / 1080;
    const line = clipLine(SIDE);
    const orbits = engineOf(START.drawingMachine);
    const m = orbits.getDrawingMachineView();
    const stars = engineOf("mode=starChords");
    const f = stars.getStarChordsView().field;
    for (const [engine, x, y, r] of [
      [orbits, m.cx, m.cy, Math.max(m.innerOrbit, m.outerOrbit)],
      [stars, f.cx, f.cy, f.radius],
    ] as const) {
      const view = houseFieldView(engine, SIDE, SIDE, line)!;
      expect(view.k).toBeGreaterThan(1.02);
      expect(view.k * r + line).toBeCloseTo(words, 6);
      expect([view.k * x + view.x, view.k * y + view.y]).toEqual([expect.closeTo(x, 6), expect.closeTo(y, 6)]);
    }
    // (the harmonograph's paper stays: it is nearly that wide, and its rod hangs from the corner)
    expect(houseFieldView(engineOf("mode=drawingMachine&dmm=harmonograph"), SIDE, SIDE, line)).toBeNull();
    // the layers under them are made at the enlarged size, so the lines are as sharp
    expect(canvasSource).toContain("starRender.dpr = scale * (fieldView?.k ?? 1);");
    expect(canvasSource).toContain("drawingRender.dpr = scale * (fieldView?.k ?? 1);");
  });

  it("draws an ink the visitor chose as chosen, and keeps the machine's own ink out of the look", () => {
    const view = engineOf(START.drawingMachine).getDrawingMachineView();
    expect(view.settings.ink).toBe("auto");
    expect(dmChordInk(view, false)).toBe(view.ink);
    expect(dmChordInk(view, true)).toEqual([CLIP.vermilion, CLIP.amber, CLIP.bone]);
    const chosen = engineOf(`${START.drawingMachine}&dmi=ocean`).getDrawingMachineView();
    expect(dmChordInk(chosen, true)).toBe(chosen.ink);
    const pen = engineOf("mode=drawingMachine&dmm=harmonograph").getDrawingMachineView();
    expect(dmChordInk(pen, true)).toBe(pen.ink); // (the harmonograph's ink lies on paper)
  });
});

describe("the harmonograph in the house look", () => {
  it("lays the paper on the frame's ground: no wood and no grain, and the paper, the rollers, the brass and the ink as they are", () => {
    vi.stubGlobal("document", { createElement: () => fakeCanvas(8, 8) });
    const stage = (engine: PhysicsEngine, house: boolean) => {
      const { g, drawn } = recorder();
      if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
      const layer = new DrawingMachineLayer();
      layer.drawStage(g, engine.getDrawingMachineView(), { dpr: 1, showGlow: false });
      layer.drawBodies(g, engine.getDrawingMachineView(), { dpr: 1, showGlow: false });
      endHouse();
      return drawn;
    };
    const engine = engineOf("mode=drawingMachine&dmm=harmonograph");
    run(engine, 2);
    const L = DM_HARMONOGRAPH_LOOK;
    const table = (d: Drawn) => (d.name === "fillRect" && d.fill === L.wood) || (d.name === "stroke" && (d.stroke === L.grainDark || d.stroke === L.grainLight));
    const key = (d: Drawn) => (d.name.startsWith("stroke") ? `${d.name}|${String(d.stroke)}|${d.width}` : `${d.name}|${String(d.fill)}`); // (a call by what it paints with)
    const own = stage(engine, false);
    expect(own.filter(table).length).toBe(19);
    const house = stage(engine, true);
    expect(house.filter(table)).toEqual([]);
    expect(house.map(key)).toEqual(own.filter((d) => !table(d)).map(key));
    expect(house.some((d) => d.name === "fillRect" && d.fill === L.paper)).toBe(true);
  });
});

describe("Drawing Machines' start", () => {
  it("strikes the orbits once as the run starts, in the house look alone", () => {
    vi.stubGlobal("document", { createElement: () => fakeCanvas(8, 8) });
    const orbits = (engine: PhysicsEngine, house: boolean) => {
      const { g, drawn } = recorder();
      if (house) beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
      new DrawingMachineLayer().drawStage(g, engine.getDrawingMachineView(), { dpr: 1, showGlow: false });
      endHouse();
      return drawn.filter((d) => d.name === "stroke" && d.stroke === (house ? CLIP.ghost : DM_ORBITS_LOOK.orbit)).map((d) => d.width);
    };
    const engine = engineOf(START.drawingMachine);
    run(engine, 0.1);
    const rest = SIDE / 720;
    expect(orbits(engine, false).slice(0, 2)).toEqual([rest, rest]);
    expect(orbits(engine, true).slice(0, 2)).toEqual([4 * rest, 4 * rest]);
    run(engine, 2);
    expect(orbits(engine, true).slice(0, 2)).toEqual([rest, rest]);
  });
});

describe("the head block's words", () => {
  const LOCALES = { en, pl, es } as const;

  it("has a label of its own for every count, lower case, in en, pl and es", () => {
    for (const [locale, m] of Object.entries(LOCALES)) {
      const labels = [m.Simulator.canvasIllusionLinesLabel, m.Simulator.canvasIllusionCyclesLabel, m.WaveTank.canvasGapsLabel, m.WaveTank.canvasSourcesLabel, m.Simulator.canvasHouseNotes, m.Simulator.canvasHouseDropBalls];
      for (const label of labels) {
        expect(typeof label === "string" && label.length > 0, locale).toBe(true);
        expect(label, locale).toBe(label.toLocaleLowerCase(locale));
        expect(label, locale).not.toMatch(/\d|[{[]/);
      }
    }
  });

  it("says its endings in sentence case in every look: no capitals, no exclamation mark", () => {
    expect(DEFAULT_SAND_PLATE_LABELS.doneTitle).toBe(en.SandPlate.canvasTitle);
    for (const [locale, m] of Object.entries(LOCALES)) {
      for (const line of [m.Simulator.canvasIllusionRevealed, m.SandPlate.canvasTitle, m.Simulator.canvasIllusionCircle]) {
        expect(line, locale).not.toMatch(/[!¡]/);
        expect(line, locale).not.toBe(line.toLocaleUpperCase(locale));
        expect(verdictWords(line, locale).replace(/\.$/, ""), locale).toBe(line.replace(/\.$/, ""));
      }
    }
  });

  it("asks what is hidden only where something is: the rings and the nested circles have hooks of their own", () => {
    const counters = { rings: { value: "00.0", unit: "s", label: "" }, nested: { value: "000", unit: "", label: "canvasCollideCount" } };
    for (const [locale, m] of Object.entries(LOCALES)) {
      const labels = { illusionHookRings: m.Simulator.canvasIllusionHookRings, illusionHookNested: m.Simulator.canvasIllusionHookNested };
      expect(illusionHouseHook("lines", labels)).toBe("");
      expect(illusionHouseHook("whitespace", labels)).toBe("");
      expect(new Set([illusionHouseHook("rings", labels), illusionHouseHook("nested", labels), m.ClipHooks.illusion]).size).toBe(3);
      for (const type of ["rings", "nested"] as const) {
        const hook = illusionHouseHook(type, labels);
        expect(hook, `${locale} ${type}`).toMatch(/^[¿]?\p{Lu}[^!¡\d]+$/u);
        const { label, ...count } = counters[type];
        const fit = hookFit(hook, { ...count, label: label ? (m.Simulator as Record<string, string>)[label] : "" });
        expect(fit.lines.join(" "), locale).toBe(hook);
        expect(fit.lines.length, locale).toBeLessThanOrEqual(2);
        expect(fit.size, locale).toBeGreaterThanOrEqual(HOOK_SIZE_MIN);
        for (const line of fit.lines) expect(line.length, `${locale} ${line}`).toBeLessThanOrEqual(HOOK_LINE_MAX);
      }
    }
    expect(illusionHouseHook("rings", {})).toBe("");
    // (a typed title is the visitor's: the page hands it over in `house.title`, and the type's own hook never replaces it)
    expect(canvasSource).toContain("if (ownWords && !ownWords.title?.trim() && illusionView) handHook(illusionHouseHook(illusionView.type, labelsRef.current ?? DEFAULT_LABELS));");
  });

  it("counts the rings down to the moment their balls are back in line", () => {
    expect(illusionHouseSecondsToLine({ cycleSec: 24, timeSec: 0 })).toBe(24);
    expect(illusionHouseSecondsToLine({ cycleSec: 24, timeSec: 23.5 })).toBe(0.5);
    expect(illusionHouseSecondsToLine({ cycleSec: 24, timeSec: 30 })).toBe(18);
    expect(illusionHouseSecondsToLine({ cycleSec: 0, timeSec: 5 })).toBe(0);
    const e = engineOf("mode=illusion&ilt=rings");
    run(e, 60, () => e.getIllusionView().cyclesDone >= 1);
    expect(e.getIllusionView().timeSec).toBeCloseTo(e.getIllusionView().cycleSec, 1); // (the line-up it counts to is the mode's own cycle)
    expect(canvasSource).toMatch(/illusionView\.type === "rings"\) handCounter\(\{ \.\.\.houseSeconds\(illusionHouseSecondsToLine\(illusionView\)\), label: HW\.untilLine \?\? DEFAULT_HOUSE_WORDS\.untilLine \}\);/);
  });

  it("splits the painted share and the orbits' year into a numeral and its label", () => {
    for (const m of Object.values(LOCALES)) {
      expect(counterOfText(m.Simulator.canvasPainted.replace("[pct]", "42"))).toMatchObject({ value: "42", unit: "%" });
      const year = counterOfText(m.DrawingMachine.canvasYear.replace("[value]", "8.0"))!;
      expect(year.value).toBe("8.0");
      expect(year.label).toBe(m.DrawingMachine.canvasYear.replace("[value]", "").trim());
      expect(year.unit).toBeUndefined();
    }
  });
});

describe("the canvas hands the counts and the endings to the head block", () => {
  it("keeps the engine's ball of a pattern mode off the last line, the tail and the launch ring", () => {
    expect(canvasSource).toContain("const houseStage = illusionView !== null || waveView !== null || sandPlateView !== null || drawingView !== null || orbView !== null;");
    expect(canvasSource).toContain("if (houseStage) housePath.x.length = housePath.y.length = housePath.ms.length = 0;");
    expect(canvasSource).toMatch(/else houseTail\.rest\(tailMs, balls\.length > 1\);\n\s+if \(houseStage\) houseTail\.clear\(\);/);
    expect(canvasSource.indexOf("if (houseStage) houseTail.clear();")).toBeLessThan(canvasSource.indexOf("const launch = houseTail.launch;"));
  });

  it("hands each mode's count and verdict over", () => {
    expect(canvasSource).toContain("if (illusionView.revealed) handVerdict(L.illusionCircle ?? DEFAULT_LABELS.illusionCircle!, { value: String(illusionView.count), label: linesLabel }");
    expect(canvasSource).toContain("else handCounter({ value: String(illusionView.joined), unit: `/ ${illusionView.count}`, label: HW.dropBalls });");
    expect(canvasSource).toContain("if (since >= 0) handVerdict(L.illusionRevealed ?? DEFAULT_LABELS.illusionRevealed!, L.painted(100)");
    expect(canvasSource).toContain("if (waveView && house) handCounter({ value: String(engine.getWaveTankHudCount() ?? waveView.gaps), label:");
    expect(canvasSource).toContain("resultInParts(sandPlateView.settings.notes, HW.notes);");
    expect(canvasSource).toContain("handCounter({ value: String(Math.min(sandPlateView.settings.notes, sandPlateView.note + 1)), unit: `/ ${sandPlateView.settings.notes}`, label: HW.notes });");
    // (the wave tank's and the illusion's counts come before the loop HUD's own counter, which the head block would split)
    expect(canvasSource.indexOf("if (waveView && house) handCounter(")).toBeLessThan(canvasSource.indexOf("if (hudFrame?.counter) handCounter(hudFrame.counter);"));
  });
});
