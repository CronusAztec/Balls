import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawChaosFan, fanHouseColor } from "@/components/simulator/chaosFanRenderer";
import { DP_HOUSE_ROD, dpHouseColor, drawDoublePendulumBodies, drawDoublePendulumFlash, drawDoublePendulumStrings, drawDoublePendulumTrails, type DoublePendulumRenderOptions } from "@/components/simulator/doublePendulumRenderer";
import { EF_HOUSE_BALL, EF_HOUSE_PATHS, EF_HOUSE_TAIL_SHARE, EllipseFociLayer, type EllipseFociRenderOptions } from "@/components/simulator/ellipseFociRenderer";
import { HOOPS_HOUSE_LINE, HoopsLayer, hoopsHouseColor, hoopsHouseCounter, hoopsHouseLine } from "@/components/simulator/hoopsRenderer";
import { houseNoteColor, housePlayed, houseSeconds } from "@/components/simulator/houseEvents";
import { DEFAULT_ORB_GRID_LABELS, ORB_HOUSE_EDGE, OrbGridLayer, orbCountdownMs, orbGridBanner, orbHouseColor, orbHouseColors, orbInPhaseShown } from "@/components/simulator/orbGridRenderer";
import { drawMetronomeBar, drawMetronomeDots, houseBeatColor, type BeatState, type MetroBox } from "@/components/simulator/orbRhythmRenderer";
import { PENDULUM_HOUSE_RING, PENDULUM_HOUSE_RING_MS, PendulumHoldClock, drawPendulumBobs, drawPendulumChordFlash, drawPendulumRig, drawPendulumTrails, pendulumHouseAlignAgeMs, pendulumHouseCloses, pendulumHouseColor, pendulumHouseTailSec, trailWindowSec, type PendulumRenderOptions } from "@/components/simulator/pendulumRenderer";
import { drawPolyrhythmAlignFlash, drawPolyrhythmStage, drawPolyrhythmVoices, polyHouseColor, type PolyrhythmRenderOptions } from "@/components/simulator/polyrhythmRenderer";
import { beginHouse, endHouse, houseFrame } from "@/components/simulator/ringHouseRenderer";
import { SC_HOUSE_CLOSE_REACH, StarChordsLayer, starHouseColors, type StarChordsRenderOptions } from "@/components/simulator/starChordsRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, HOUSE_MODES, clipHair, clipLine, clipRamp, houseLookDraws } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { counterOfText } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- The seven loop and pattern modes in the house look: Pendulum Wave, Polyrhythm, Double Pendulum
 * (and its chaos fan), Bouncing Orbs, Chord Stars, Hoops and Focus Shot. A calm pattern holds without glow: the ramp by
 * pitch, height, interval or index (vermilion to amber to bone), bone lines on one flat ground, and the moment the pattern
 * closes shown as one widening ring. The count and the ending are the head block's. In every other look each renderer
 * draws what it drew.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const LOOP_MODES = ["pendulum", "polyrhythm", "doublePendulum", "orbGrid", "starChords", "hoops", "ellipseFoci"] as const;
const RENDERERS = ["pendulumRenderer.ts", "polyrhythmRenderer.ts", "phaseSpiralRenderer.ts", "doublePendulumRenderer.ts", "chaosFanRenderer.ts", "orbGridRenderer.ts", "orbRhythmRenderer.ts", "starChordsRenderer.ts", "hoopsRenderer.ts", "ellipseFociRenderer.ts"];
/** The start looks of the seven modes (the modes tool's start settings). */
const START: Record<(typeof LOOP_MODES)[number], string> = {
  pendulum: "mode=pendulum&pwk=20&pwt=24",
  polyrhythm: "mode=polyrhythm&prcs=24&prl=arcs",
  doublePendulum: "mode=doublePendulum&dpn=3&dptr=2.5",
  orbGrid: "mode=orbGrid&ogCycle=26",
  starChords: "mode=starChords&dur=16",
  hoops: "mode=hoops&hpw0=0.56&hpr=18&hprt=0&hpb=1",
  ellipseFoci: "mode=ellipseFoci&dur=12&efT=3&efR=every&efPa=1",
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
  font: string;
  blur: number;
}

/** A fake canvas whose drawing calls remember the state they were made with. */
function recorder(side = SIDE): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect", "drawImage"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}

const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
const gradients = (ctx: FakeContext) => ctx.calls.filter((c) => /Gradient/.test(c.name)).length;
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => String(d.fill));
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke").map((d) => String(d.stroke));
const words = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText").map((d) => String(d.args[0]));
const onRamp = (colors: string[]) => colors.filter((c) => RAMP.has(c));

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

/** Today's look is not flat: it glows, shades or draws in see-through colours (so the house branch was not taken). */
function expectOwnLook(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  const soft = drawn.some((d) => d.blur !== 0) || gradients(ctx) > 0 || [...fills(drawn), ...strokes(drawn)].some((c) => !HEX.test(c)) || ctx.calls.some((c) => c.name === "drawImage");
  expect(soft, label).toBe(true);
}

/** The engine of a link at its start settings, on a square page. */
function engineOf(query: string, seed = 1): PhysicsEngine {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, { width: SIDE, height: SIDE }), s.mode, modeSettingsOfSettings(s), seed);
}

function run(engine: PhysicsEngine, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
    each?.();
  }
}

afterEach(() => {
  endHouse();
  vi.unstubAllGlobals();
});

describe("the house look's list", () => {
  it("holds the seven loop and pattern modes, drawn in the look when the theme asks for it", () => {
    for (const mode of LOOP_MODES) {
      expect(HOUSE_MODES, mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
    }
  });

  it("gives a pattern's time in parts: tenths of a second, whole seconds from a hundred on, never below zero", () => {
    expect(houseSeconds(24)).toEqual({ value: "24.0", unit: "s" });
    expect(houseSeconds(3.14159)).toEqual({ value: "3.1", unit: "s" });
    expect(houseSeconds(99.94)).toEqual({ value: "99.9", unit: "s" });
    expect(houseSeconds(99.95)).toEqual({ value: "100", unit: "s" });
    expect(houseSeconds(1234.4)).toEqual({ value: "1234", unit: "s" });
    expect(houseSeconds(-2)).toEqual({ value: "0.0", unit: "s" });
    expect(houseSeconds(Infinity)).toEqual({ value: "0.0", unit: "s" });
    expect(houseSeconds(NaN)).toEqual({ value: "0.0", unit: "s" });
  });
});

describe("Pendulum Wave in the house look", () => {
  const wall: PendulumRenderOptions = { wallColor: () => CLIP.bone, wallThickness: clipLine(SIDE), showGlow: false };
  const scratch = { x: 0, y: 0, angle: 0 };
  const frame = (engine: PhysicsEngine, heldMs = 0) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getPendulumView();
    drawPendulumTrails(g, view, scratch);
    drawPendulumRig(g, view, { ...wall, heldMs });
    drawPendulumBobs(g, engine.getBalls(), view, { ...wall, heldMs });
    drawPendulumChordFlash(g, SIDE, SIDE, view);
    return { ctx, drawn, view };
  };

  it("colours a bob by its note: the lowest vermilion, through amber, the highest bone", () => {
    expect(pendulumHouseColor(220, 220, 880)).toBe(CLIP.vermilion);
    expect(pendulumHouseColor(880, 220, 880)).toBe(CLIP.bone);
    expect(pendulumHouseColor(440, 220, 880)).toBe(houseNoteColor(0.5));
    expect(pendulumHouseColor(440, 440, 440)).toMatch(HEX);
  });

  it("keeps a tail to at most half a swing, and the galaxy's to the setting's whole window", () => {
    const full = trailWindowSec(0.5);
    expect(pendulumHouseTailSec(0.5, 100, false)).toBeCloseTo(0.005, 9);
    expect(pendulumHouseTailSec(0.5, 1e-3, false)).toBe(full);
    expect(pendulumHouseTailSec(0.5, 100, true)).toBe(full);
  });

  it("draws a bone bar, hair strings, flat bobs on the ramp and flat tails, with no word of its own", () => {
    const engine = engineOf(START.pendulum);
    const h = beginHouse(SIDE);
    run(engine, 6);
    const { ctx, drawn, view } = frame(engine);
    expectFlat(ctx, drawn, "pendulum at 6 s");
    expect(words(drawn)).toEqual([]);
    // the bar: one stroke at the look's line weight, in bone
    expect(drawn.filter((d) => d.name === "stroke" && d.width === h.line && d.stroke === CLIP.bone).length).toBe(1);
    // every bob a flat disc in its note's colour: the row runs the whole ramp
    const bobs = new Set(onRamp(fills(drawn)));
    expect(bobs.has(CLIP.vermilion)).toBe(true);
    expect(bobs.has(CLIP.bone)).toBe(true);
    expect(bobs.size).toBeGreaterThanOrEqual(Math.min(view.bobs.length, 10));
    // the strings are hairs
    expect(drawn.filter((d) => d.name === "stroke" && d.width === h.hair).length).toBeGreaterThanOrEqual(view.bobs.length);
  });

  it("shows the row back in line as one widening ring on the frames' own time, and a great chord as one too", () => {
    expect(pendulumHouseCloses(15, 15)).toBe(true);
    expect(pendulumHouseCloses(7, 15)).toBe(true);
    expect(pendulumHouseCloses(5, 15)).toBe(false);
    expect(pendulumHouseCloses(2, 2)).toBe(false);
    // the age of the last alignment: none before the first cycle ends or with phasing on, then the time since, the held frames included
    const settings = { cycleSeconds: 24, phasing: false } as ReturnType<PhysicsEngine["getPendulumView"]>["settings"];
    expect(pendulumHouseAlignAgeMs({ settings, timeSec: 23.9, cyclesDone: 0 })).toBe(Infinity);
    expect(pendulumHouseAlignAgeMs({ settings, timeSec: 24, cyclesDone: 1 })).toBe(0);
    expect(pendulumHouseAlignAgeMs({ settings, timeSec: 24, cyclesDone: 1 }, 250)).toBe(250);
    expect(pendulumHouseAlignAgeMs({ settings, timeSec: 24.5, cyclesDone: 1 })).toBeCloseTo(500, 6);
    expect(pendulumHouseAlignAgeMs({ settings: { ...settings, phasing: true }, timeSec: 24, cyclesDone: 1 })).toBe(Infinity);
    // the hold clock: nothing held while the run plays, the frames' time once it is finished
    const clock = new PendulumHoldClock();
    expect(clock.frame({ finished: false, generation: 1, tick: 5 }, 16)).toBe(0);
    expect(clock.frame({ finished: true, generation: 1, tick: 9 }, 16)).toBe(0);
    expect(clock.frame({ finished: true, generation: 1, tick: 9 }, 16)).toBe(16);
    expect(clock.frame({ finished: true, generation: 1, tick: 9 }, 0)).toBe(16);
    expect(clock.frame({ finished: true, generation: 2, tick: 9 }, 16)).toBe(0);

    const engine = engineOf(START.pendulum);
    const h = beginHouse(SIDE);
    const ring = (f: ReturnType<typeof frame>) => f.ctx.calls.filter((c) => c.name === "arc" && (c.args[2] as number) >= PENDULUM_HOUSE_RING.from * SIDE - 1e-6 && (c.args[2] as number) <= PENDULUM_HOUSE_RING.to * SIDE + 1e-6 && c.args[3] === 0);
    run(engine, 3);
    const early = frame(engine);
    expect(ring(early).length).toBe(0);
    // the cycle's end: the run finished with every bob back in line, the ring widening through the held frames and gone after its time
    run(engine, 21.1);
    const end = frame(engine, 100);
    expect(end.view.finished).toBe(true);
    expectFlat(end.ctx, end.drawn, "pendulum at the cycle's end");
    expect(ring(end).length).toBe(1);
    expect(end.drawn.filter((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.hair).length).toBeGreaterThanOrEqual(1);
    const wider = frame(engine, 400);
    expect(ring(wider).length).toBe(1);
    expect(ring(wider)[0].args[2] as number).toBeGreaterThan(ring(end)[0].args[2] as number);
    expect(ring(frame(engine, PENDULUM_HOUSE_RING_MS)).length).toBe(0);
  });

  it("covers every layout: the arc's ring and the floor in bone at the line weight, guides as hairs", () => {
    for (const layout of ["row", "arc", "circle", "galaxy", "sliding", "bouncing"]) {
      const engine = engineOf(`mode=pendulum&pwk=20&pwt=24&pwl=${layout}`);
      beginHouse(SIDE);
      run(engine, 3);
      const { ctx, drawn } = frame(engine);
      expectFlat(ctx, drawn, layout);
      expect(words(drawn), layout).toEqual([]);
      expect(onRamp(fills(drawn)).length, layout).toBeGreaterThan(0);
      endHouse();
    }
  });

  it("draws today's look in every other theme", () => {
    const engine = engineOf(START.pendulum);
    run(engine, 6);
    expect(houseFrame()).toBeNull();
    const { ctx, drawn } = frame(engine);
    expectOwnLook(ctx, drawn, "pendulum, no house frame");
  });

  it("hands the seconds to the row closing to the head block, and the time it took to the verdict", () => {
    expect(canvasSource.includes("if (house && prog.finished) houseResult = houseSeconds(engine.getPendulumView().timeSec);")).toBe(true);
    expect(canvasSource.includes("else if (house && !replay && Number.isFinite(engine.getPendulumSecondsToAlignment())) handCounter(houseSeconds(engine.getPendulumSecondsToAlignment()));")).toBe(true);
  });
});

describe("Polyrhythm in the house look", () => {
  const POLY_LAYOUTS = ["rings", "arcs", "arcs&pras=semicircles", "spiral", "metronomes"];
  const opts: PolyrhythmRenderOptions = { wallColor: () => CLIP.bone, wallThickness: clipLine(SIDE), showGlow: false };
  const frame = (engine: PhysicsEngine, o = opts) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getPolyrhythmView();
    drawPolyrhythmStage(g, view, o);
    drawPolyrhythmVoices(g, view, o);
    drawPolyrhythmAlignFlash(g, SIDE, SIDE, view, o.heldMs);
    return { ctx, drawn, view };
  };

  it("colours a voice by its note on the ramp", () => {
    const view = { pitch: [110, 220, 440], count: 3 };
    const range = { low: 110, high: 440 };
    expect(polyHouseColor(view, 0, range)).toBe(CLIP.vermilion);
    expect(polyHouseColor(view, 2, range)).toBe(CLIP.bone);
    expect(polyHouseColor(view, 1, range)).toBe(houseNoteColor(0.5));
  });

  it("draws the start look flat: a bone circle, guides in a dark tone of each voice, flat dots on the ramp", () => {
    const engine = engineOf(START.polyrhythm);
    const h = beginHouse(SIDE);
    run(engine, 5);
    const { ctx, drawn, view } = frame(engine);
    expectFlat(ctx, drawn, "polyrhythm at 5 s");
    expect(words(drawn)).toEqual([]);
    expect(drawn.filter((d) => d.name === "stroke" && d.width === h.line && d.stroke === CLIP.bone).length).toBe(1);
    const dots = new Set(onRamp(fills(drawn)));
    expect(dots.has(CLIP.vermilion)).toBe(true);
    expect(dots.has(CLIP.bone)).toBe(true);
    expect(dots.size).toBeGreaterThanOrEqual(Math.min(view.count, 10));
  });

  it("covers every layout, the numbers in the narrow face, and the voices back in line as one ring", () => {
    for (const layout of POLY_LAYOUTS) {
      const engine = engineOf(`mode=polyrhythm&prcs=24&prl=${layout}&prnum=1`);
      beginHouse(SIDE);
      run(engine, 4);
      const { ctx, drawn, view } = frame(engine);
      expect(`${view.geometry?.layout}${view.geometry?.arcStyle === "semicircles" && view.geometry.layout === "arcs" ? "&pras=semicircles" : ""}`, layout).toBe(layout);
      expectFlat(ctx, drawn, layout);
      for (const d of drawn.filter((x) => x.name === "fillText")) expect(d.font, layout).toMatch(/^700 [\d.]+px "Archivo Clip"/);
      for (const word of words(drawn)) expect(word, layout).toMatch(/^\d+$/);
      expect(onRamp(fills(drawn)).length, layout).toBeGreaterThan(0);
      endHouse();
    }
  });

  it("draws today's look in every other theme", () => {
    const engine = engineOf(START.polyrhythm);
    run(engine, 5);
    const { ctx, drawn } = frame(engine, { ...opts, wallColor: (_i, a = 1) => `rgba(255, 255, 255, ${a})`, showGlow: true });
    expectOwnLook(ctx, drawn, "polyrhythm, no house frame");
  });

  it("hands the time to the voices lining up, or the in line meter, to the head block, and the time it took to the verdict", () => {
    expect(canvasSource.includes("if (house && prog.finished) houseResult = houseSeconds(pv.timeSec);")).toBe(true);
    expect(canvasSource.includes("else if (house && !replay && Number.isFinite(engine.getPolyrhythmSecondsToAlignment())) handCounter(houseSeconds(engine.getPolyrhythmSecondsToAlignment()));")).toBe(true);
    // the meter's words split into a numeral, a unit and a label
    expect(counterOfText("in line 87%")).toMatchObject({ value: "87" });
  });
});

describe("Double Pendulum in the house look", () => {
  const opts: DoublePendulumRenderOptions = { wallColor: () => CLIP.bone, rainbow: false, wallThickness: clipLine(SIDE), showGlow: false, showTrails: true, trailThickness: 3 };
  const frame = (engine: PhysicsEngine, o = opts) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getDoublePendulumView();
    drawDoublePendulumStrings(g, view, o);
    drawDoublePendulumTrails(g, view, o);
    drawDoublePendulumBodies(g, view, o);
    drawDoublePendulumFlash(g, SIDE, SIDE, view);
    return { ctx, drawn, view };
  };

  it("puts the pendulums on the ramp by their order: the first vermilion, the last bone, one alone vermilion", () => {
    expect(dpHouseColor(0, 3)).toBe(CLIP.vermilion);
    expect(dpHouseColor(1, 3)).toBe(houseNoteColor(0.5));
    expect(dpHouseColor(2, 3)).toBe(CLIP.bone);
    expect(dpHouseColor(0, 1)).toBe(CLIP.vermilion);
  });

  it("draws bone rods, strings waiting in grey, bobs on the ramp and one flat trail a pendulum", () => {
    const engine = engineOf(START.doublePendulum);
    const h = beginHouse(SIDE);
    run(engine, 8);
    const { ctx, drawn, view } = frame(engine);
    expectFlat(ctx, drawn, "double pendulum at 8 s");
    expect(words(drawn)).toEqual([]);
    const count = view.pendulums.length;
    expect(count).toBe(3);
    // the bobs: each pendulum's two in its colour
    for (let p = 0; p < count; p++) expect(fills(drawn), `pendulum ${p}`).toContain(dpHouseColor(p, count));
    // the rods: bone, at a share of the line weight
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && Math.abs(d.width - DP_HOUSE_ROD * h.line) < 1e-9)).toBe(true);
    // the trails: flat, in the played tone of each pendulum's colour
    for (let p = 0; p < count; p++) expect(fills(drawn), `trail ${p}`).toContain(housePlayed(dpHouseColor(p, count), h.ground));
    // the strings wait in the look's waiting tone
    expect(strokes(drawn)).toContain(h.waiting);
  });

  it("stays flat through the finale and in the last frame", () => {
    const engine = engineOf(START.doublePendulum);
    beginHouse(SIDE);
    run(engine, 30.2);
    const { ctx, drawn, view } = frame(engine);
    expect(view.finale).toBeTruthy();
    expectFlat(ctx, drawn, "double pendulum in the finale");
    expect(words(drawn)).toEqual([]);
  });

  it("draws the chaos fan flat: bone lines going to the ramp as they part, a vermilion leader, a bone pivot", () => {
    expect(fanHouseColor(0, false, false)).toBe(CLIP.bone);
    expect(fanHouseColor(0, false, true)).toBe(CLIP.vermilion);
    expect(fanHouseColor(0, true, false)).toBe(CLIP.bone);
    const engine = engineOf("mode=doublePendulum&dpf=1&dpfn=200");
    const h = beginHouse(SIDE);
    run(engine, 6);
    const view = engine.getDoublePendulumView();
    expect(view.fan).toBeTruthy();
    const { ctx, g, drawn } = recorder();
    drawDoublePendulumBodies(g, view, opts);
    expectFlat(ctx, drawn, "the fan");
    expect(fills(drawn)).toContain(CLIP.vermilion);
    expect(fills(drawn)[fills(drawn).length - 1]).toBe(h.color);
    expect(strokes(drawn)[0]).toBe(CLIP.hatch);
    endHouse();
    const old = recorder();
    drawChaosFan(old.g, view.fan!, view.field!, { showGlow: true, wallThickness: 2 });
    expectOwnLook(old.ctx, old.drawn, "the fan, no house frame");
  });

  it("draws today's look in every other theme", () => {
    const engine = engineOf(START.doublePendulum);
    run(engine, 8);
    const { ctx, drawn } = frame(engine, { ...opts, rainbow: true, showGlow: true, wallColor: (_i, a = 1) => `rgba(255, 255, 255, ${a})` });
    expectOwnLook(ctx, drawn, "double pendulum, no house frame");
  });

  it("hands the strings plucked, the hits or the seconds to the head block", () => {
    expect(canvasSource.includes("handCounter(prog.spar ? (L.dpHits ?? DEFAULT_LABELS.dpHits!)(prog.hits) : prog.strings > 0 ? (L.dpPlucks ?? DEFAULT_LABELS.dpPlucks!)(prog.plucks) : (L.dpChaos ?? DEFAULT_LABELS.dpChaos!)(Math.floor(prog.timeSec)));")).toBe(true);
    expect(canvasSource.includes("if (house && engine.isDoublePendulumMode()) break;")).toBe(true); // the finale throws no confetti in the house look
    expect(counterOfText("1,268 strings plucked")).toMatchObject({ value: "1,268" });
  });
});

describe("Bouncing Orbs in the house look", () => {
  const frame = (engine: PhysicsEngine, timeMs?: number) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getOrbGridView();
    const layer = new OrbGridLayer();
    const t = timeMs ?? view.timeMs;
    layer.drawWorld(g, view, SIDE, SIDE, t);
    layer.drawOrbs(g, view, SIDE, SIDE, 1, 1, t);
    const bottom = layer.drawOverlay(g, view, DEFAULT_ORB_GRID_LABELS, SIDE, SIDE, 0, false, t);
    return { ctx, drawn, view, layer, bottom };
  };

  it("puts the orbs on the ramp by height: on the slab vermilion, the highest bone; one colour for the Ball Color palette", () => {
    expect(orbHouseColor(0, 24)).toBe(CLIP.vermilion);
    expect(orbHouseColor(23, 24)).toBe(CLIP.bone);
    expect(orbHouseColor(0, 1)).toBe(CLIP.vermilion);
    const height = orbHouseColors("height", "#00ff00");
    expect(height.length).toBe(24);
    expect(height[0]).toBe(CLIP.vermilion);
    expect(height[23]).toBe(CLIP.bone);
    for (const color of height) expect(color).toMatch(HEX);
    expect(orbHouseColors("ball", "#00FF00")).toEqual(["#00ff00"]);
    expect(orbHouseColors("ball", "hsl(10, 50%, 50%)")).toEqual([CLIP.vermilion]);
    for (const palette of ["rings", "rows", "rainbow-field"] as const) for (const color of orbHouseColors(palette, "")) expect(RAMP.has(color), palette).toBe(true);
    expect(clipRamp(0)).toBe(CLIP.vermilion);
  });

  it("draws 1089 flat orbs with an edge in the ground's colour on a slab drawn in lines, no shadow, no sprite, no word", () => {
    const engine = engineOf(START.orbGrid);
    const h = beginHouse(SIDE);
    run(engine, 6);
    const { ctx, drawn, view, bottom } = frame(engine);
    expectFlat(ctx, drawn, "orbs at 6 s");
    expect(words(drawn)).toEqual([]);
    expect(ctx.calls.filter((c) => c.name === "drawImage").length).toBe(0);
    expect(bottom).toBe(0);
    // every orb one fill in a ramp colour (the slab's faces are filled in the ground's colour)
    const orbFills = fills(drawn).filter((c) => c !== h.ground);
    expect(orbFills.length).toBe(view.count);
    for (const color of orbFills) expect(RAMP.has(color)).toBe(true);
    expect(new Set(orbFills).size).toBeGreaterThan(6);
    // the slab's top outline in bone at the hair weight, its grid in the hatch grey
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.hair)).toBe(true);
    expect(strokes(drawn)).toContain(CLIP.hatch);
    // an orb's edge: the ground's colour, a share of its radius
    const edges = drawn.filter((d) => d.name === "stroke" && d.stroke === h.ground);
    expect(edges.length).toBeGreaterThan(0);
    expect(ORB_HOUSE_EDGE).toBeGreaterThan(0);
    expect(ORB_HOUSE_EDGE).toBeLessThan(0.3);
  });

  it("covers every floor, the metronomes without a glow, and the levels past the sprites in the same colours", () => {
    for (const floor of ["slab", "plate", "grid", "none"]) {
      for (const metro of ["bar", "ring", "dot"] as const) {
        const engine = engineOf(`mode=orbGrid&ogCycle=26&ogC=12&ogR=12&ogF=${floor}`);
        beginHouse(SIDE);
        run(engine, 3);
        const live = engine.getOrbGridView();
        expect(live.settings.floor, floor).toBe(floor);
        const view = { ...live, metroOn: true, settings: { ...live.settings, metro } };
        const { ctx, g, drawn } = recorder();
        const layer = new OrbGridLayer();
        layer.drawWorld(g, view, SIDE, SIDE, view.timeMs);
        layer.drawOrbs(g, view, SIDE, SIDE, 1, 1, view.timeMs);
        layer.drawOverlay(g, view, DEFAULT_ORB_GRID_LABELS, SIDE, SIDE, 0, false, view.timeMs);
        expectFlat(ctx, drawn, `${floor} ${metro}`);
        expect(words(drawn), `${floor} ${metro}`).toEqual([]);
        endHouse();
      }
    }
    // the metronome's bar and dots by themselves: bone and the waiting tone, vermilion on the downbeat
    const h = beginHouse(SIDE);
    expect(houseBeatColor(0)).toBe(CLIP.vermilion);
    expect(houseBeatColor(2)).toBe(CLIP.bone);
    expect(houseBeatColor(2, "#123456")).toBe("#123456");
    const beat: BeatState = { index: 4, inBar: 0, progress: 0.1, pulse: 0.9 } as BeatState;
    const box: MetroBox = { x: 0, y: 0, w: 0, h: 0 };
    const bar = recorder();
    drawMetronomeBar(bar.g, SIDE / 2, 0, SIDE, 1, 0.5, 4, beat, box);
    expectFlat(bar.ctx, bar.drawn, "the bar");
    expect(fills(bar.drawn)).toContain(CLIP.vermilion);
    expect(strokes(bar.drawn)).toEqual([h.waiting, h.color]);
    const dots = recorder();
    drawMetronomeDots(dots.g, 0, SIDE, SIDE, 4, beat, box);
    expectFlat(dots.ctx, dots.drawn, "the dots");
    expect(fills(dots.drawn)).toContain(CLIP.vermilion);
    endHouse();
    const old = recorder();
    drawMetronomeBar(old.g, SIDE / 2, 0, SIDE, 1, 0.5, 4, beat, box);
    expectOwnLook(old.ctx, old.drawn, "the bar, no house frame");
  });

  it("draws the flat-disc and the point levels in the ramp's colours", () => {
    // a document whose canvases keep the point image they are given
    const images: Uint32Array[] = [];
    vi.stubGlobal("document", {
      createElement: () => {
        const canvas = fakeCanvas();
        canvas.ctx.createImageData = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        canvas.ctx.putImageData = (image: { data: Uint8ClampedArray }) => void images.push(new Uint32Array(image.data.buffer.slice(0)));
        return canvas;
      },
    });
    const packed = new Set([...RAMP].map((hex) => ((255 << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0));
    for (const [side, level] of [[80, 3], [200, 4]] as const) {
      const engine = engineOf(`mode=orbGrid&ogCycle=26&ogC=${side}&ogR=${side}`);
      const h = beginHouse(SIDE);
      run(engine, 0.5);
      const { ctx, drawn, layer } = frame(engine);
      expect(layer.quality, String(side)).toBe(level);
      expect(drawn.filter((d) => d.blur !== 0)).toEqual([]);
      expect(gradients(ctx)).toBe(0);
      for (const color of fills(drawn)) expect(color === h.ground || RAMP.has(color), `${side}: ${color}`).toBe(true);
      if (level === 3) expect(onRamp(fills(drawn)).length).toBeGreaterThan(0);
      endHouse();
    }
    // the points: one image, every inked pixel a ramp colour
    expect(images.length).toBe(1);
    const inked = new Set([...images[0]].filter((word) => word !== 0));
    expect(inked.size).toBeGreaterThan(3);
    for (const word of inked) expect(packed.has(word >>> 0), word.toString(16)).toBe(true);
  });

  it("draws today's look in every other theme, its words in the shared type", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.orbGrid);
    run(engine, 6);
    const { ctx, drawn, bottom } = frame(engine);
    expectOwnLook(ctx, drawn, "orbs, no house frame");
    expect(bottom).toBeGreaterThan(0);
    expect(words(drawn)).toContain("1089 bouncing orbs");
    for (const d of drawn.filter((x) => x.name === "fillText")) expect(d.font).toMatch(/^600 [\d.]+px "Archivo", sans-serif$/);
  });

  it("says its endings in sentence case, and hands them, the count and the countdown to the head block", () => {
    expect(DEFAULT_ORB_GRID_LABELS.settledTitle).toBe("All settled.");
    expect(DEFAULT_ORB_GRID_LABELS.timeTitle).toBe("Time.");
    expect(DEFAULT_ORB_GRID_LABELS.phaseTitle).toBe("In phase.");
    const engine = engineOf(START.orbGrid);
    const view = engine.getOrbGridView();
    expect(orbCountdownMs(view, 0)).toBe(26000);
    expect(orbInPhaseShown(view, 0)).toBe(false);
    run(engine, 26.1);
    const after = engine.getOrbGridView();
    expect(orbInPhaseShown(after, after.timeMs)).toBe(true);
    expect(orbGridBanner(after, DEFAULT_ORB_GRID_LABELS)).toEqual({ title: "In phase.", sub: "1089 orbs land together at 26.0s" });
    expect(orbInPhaseShown({ model: "decay", lastResolveMs: 100, finished: false }, 200)).toBe(false);
    expect(orbInPhaseShown({ model: "rhythm", lastResolveMs: 100, finished: true }, 200)).toBe(false);
    expect(canvasSource.includes("if (orbView.allSettled || orbView.finished || orbInPhaseShown(orbView, orbT)) {")).toBe(true);
    expect(canvasSource.includes("handCounter(left > 0 ? { ...houseSeconds(left / 1000), label: OGL.hud(String(orbView.count)) } : OGL.hud(String(orbView.count)));")).toBe(true);
    expect(counterOfText("1089 bouncing orbs")).toMatchObject({ value: "1089" });
  });
});

describe("Chord Stars in the house look", () => {
  const opts: StarChordsRenderOptions = { dpr: 1, wallColor: () => CLIP.bone, rainbow: false, wallThickness: clipLine(SIDE), showGlow: false, showWallGlow: false };
  const frame = (engine: PhysicsEngine, layer: StarChordsLayer, o = opts) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getStarChordsView();
    layer.drawStage(g, view, o);
    layer.drawBodies(g, view, o);
    layer.drawFlash(g, view);
    return { ctx, drawn, view };
  };

  it("colours the stars by interval: the longest chords vermilion, the shortest bone; equal intervals by their order", () => {
    const colors = starHouseColors([{ n: 5, k: 2 }, { n: 7, k: 3 }, { n: 8, k: 3 }, { n: 5, k: 1 }], 4);
    expect(colors.length).toBe(4);
    for (const color of colors) expect(RAMP.has(color)).toBe(true);
    // {7/3} has the smallest inner circle of the four (the longest chords), {5/1} the largest
    expect(colors[1]).toBe(CLIP.vermilion);
    expect(colors[3]).toBe(CLIP.bone);
    const same = starHouseColors([{ n: 5, k: 2 }, { n: 5, k: 2 }, { n: 5, k: 2 }], 3);
    expect(same).toEqual([CLIP.vermilion, houseNoteColor(0.5), CLIP.bone]);
    expect(starHouseColors([{ n: 5, k: 2 }], 1)).toEqual([CLIP.vermilion]);
  });

  it("draws a bone circle, a hairline progress arc and flat balls in their stars' colours", () => {
    const doc = fakeDocument();
    vi.stubGlobal("document", doc);
    const engine = engineOf(START.starChords);
    const h = beginHouse(SIDE);
    const layer = new StarChordsLayer();
    run(engine, 5);
    const { ctx, drawn, view } = frame(engine, layer);
    expectFlat(ctx, drawn.filter((d) => d.name !== "drawImage"), "chord stars at 5 s");
    expect(words(drawn)).toEqual([]);
    // the circle: bone at the line weight
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.line)).toBe(true);
    // the progress arc: a hair, its track in the hatch grey
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.hatch && d.width === h.hair)).toBe(true);
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.hair)).toBe(true);
    // the balls: flat, on the ramp by their star's interval
    const colors = starHouseColors(view.stars, view.count);
    for (const color of new Set(colors)) expect(fills(drawn)).toContain(color);
    // the chords' layer holds no glow and no see-through colour either
    for (const canvas of doc.made) {
      expect(canvas.ctx.shadowBlur).toBe(0);
      expect(canvas.ctx.calls.filter((c) => /Gradient/.test(c.name)).length).toBe(0);
    }
  });

  it("shows every star closing at once as one ring off the rim, and nothing of it afterwards", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.starChords);
    beginHouse(SIDE);
    const layer = new StarChordsLayer();
    const cycle = engine.getStarChordsView().cycleSec;
    expect(cycle).toBeGreaterThan(5);
    run(engine, cycle + 0.1);
    const { ctx, drawn, view } = frame(engine, layer);
    expectFlat(ctx, drawn.filter((d) => d.name !== "drawImage"), "chord stars at the closing");
    const rim = view.field.radius;
    const rings = ctx.calls.filter((c) => c.name === "arc" && (c.args[2] as number) > rim * 1.001 && (c.args[2] as number) <= rim * (1 + SC_HOUSE_CLOSE_REACH) + 1e-6);
    expect(rings.length).toBe(1);
    run(engine, 2);
    const later = frame(engine, layer);
    expect(later.ctx.calls.filter((c) => c.name === "arc" && (c.args[2] as number) > rim * 1.001).length).toBe(0);
  });

  it("draws today's look in every other theme", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.starChords);
    run(engine, 5);
    const { ctx, drawn } = frame(engine, new StarChordsLayer(), { ...opts, showGlow: true, showWallGlow: true, wallColor: (_i, a = 1) => `rgba(255, 255, 255, ${a})` });
    expectOwnLook(ctx, drawn, "chord stars, no house frame");
  });
});

describe("Hoops in the house look", () => {
  const frame = (engine: PhysicsEngine, layer: HoopsLayer, house = true) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getHoopsView();
    layer.draw(g, view, view.timeMs, house ? { wallThickness: clipLine(SIDE), rainbow: false, wallColor: CLIP.bone, wallGlow: false } : { wallThickness: 2, rainbow: true, wallColor: "#ffffff", wallGlow: true });
    return { ctx, drawn, view };
  };

  it("puts the beads on the ramp by their hoop, and thins the hoops' line where they lie close", () => {
    expect(hoopsHouseColor(0, 8)).toBe(CLIP.vermilion);
    expect(hoopsHouseColor(7, 8)).toBe(CLIP.bone);
    expect(hoopsHouseColor(0, 1)).toBe(CLIP.vermilion);
    expect(hoopsHouseLine({ count: 3, radiusPx: Float64Array.of(300, 200, 100) }, 8)).toBeCloseTo(HOOPS_HOUSE_LINE * 8, 9);
    expect(hoopsHouseLine({ count: 3, radiusPx: Float64Array.of(300, 290, 280) }, 8)).toBe(3);
    expect(hoopsHouseLine({ count: 3, radiusPx: Float64Array.of(300, 299, 298) }, 8)).toBe(1);
    expect(hoopsHouseLine({ count: 1, radiusPx: Float64Array.of(300) }, 8)).toBeCloseTo(HOOPS_HOUSE_LINE * 8, 9);
  });

  it("gives the head block the beads up as the numeral and the hoops as the unit, with the loop HUD's words as the label", () => {
    expect(hoopsHouseCounter(3, 18)).toEqual({ value: "3", unit: "/ 18" });
    expect(hoopsHouseCounter(3, 18, " beads up ")).toEqual({ value: "3", unit: "/ 18", label: "beads up" });
    expect(canvasSource.includes("if (hoopsView && house && !loopHudRef.current) handCounter(hoopsHouseCounter(hoopsView.upCount, hoopsView.count));")).toBe(true);
    expect(canvasSource.includes("if (hoopsView && hudFrame.counter) handCounter(hoopsHouseCounter(hoopsView.upCount, hoopsView.count, counterOfText(hudFrame.counter)?.unit));")).toBe(true);
    // the HUD's line as the core would split it: the numeral is the turns, so the canvas hands the beads itself
    expect(counterOfText("0.57 turns a second · 0 of 8 beads up")?.value).not.toBe("0.57");
  });

  it("draws bone hoops and flat beads on the ramp, and a bead's lift as a swell and one ring", () => {
    const engine = engineOf(START.hoops);
    const h = beginHouse(SIDE);
    const layer = new HoopsLayer();
    run(engine, 1);
    const first = frame(engine, layer);
    expectFlat(first.ctx, first.drawn, "hoops at 1 s");
    expect(words(first.drawn)).toEqual([]);
    expect(strokes(first.drawn)).toContain(CLIP.bone);
    expect(strokes(first.drawn)).toContain(h.waiting);
    const count = first.view.count;
    for (const i of [0, count - 1]) expect(fills(first.drawn)).toContain(hoopsHouseColor(i, count));
    // a bead that was up when the layer first saw it throws no event; one that lifts later does
    for (let i = 0; i < count; i++) expect(layer.houseLiftAgeMs(first.view, i, first.view.timeMs)).toBe(Infinity);
    let lifted = -1;
    for (let k = 0; k < 60 * 18 && lifted < 0; k++) {
      const before = engine.getHoopsView().upCount;
      run(engine, 1 / 60);
      const view = frame(engine, layer).view;
      if (view.upCount > before) for (let i = 0; i < count; i++) if (layer.houseLiftAgeMs(view, i, view.timeMs) === 0) lifted = i;
    }
    expect(lifted).toBeGreaterThanOrEqual(0);
    const at = frame(engine, layer);
    expectFlat(at.ctx, at.drawn, "hoops at a lift");
    expect(layer.houseLiftAgeMs(at.view, lifted, at.view.timeMs + 100)).toBe(100);
  });

  it("stays flat with every bead up, and draws today's look in every other theme", () => {
    const engine = engineOf(START.hoops);
    beginHouse(SIDE);
    const layer = new HoopsLayer();
    run(engine, 18.5, () => void 0);
    const { ctx, drawn, view } = frame(engine, layer);
    expect(view.upCount).toBe(view.count);
    expectFlat(ctx, drawn, "hoops, every bead up");
    endHouse();
    const old = frame(engine, new HoopsLayer(), false);
    expectOwnLook(old.ctx, old.drawn, "hoops, no house frame");
  });
});

describe("Focus Shot in the house look", () => {
  const opts: EllipseFociRenderOptions = { dpr: 1, wallColor: CLIP.bone, wallThickness: clipLine(SIDE), showGlow: false };
  const frame = (engine: PhysicsEngine, layer: EllipseFociLayer, o = opts) => {
    const { ctx, g, drawn } = recorder();
    const view = engine.getEllipseFociView();
    layer.drawStage(g, view, o);
    layer.drawBodies(g, view, o);
    return { ctx, drawn, view };
  };

  it("draws a bone ellipse on the ground, vermilion balls with flat tails, the foci as hairs", () => {
    const engine = engineOf(START.ellipseFoci);
    const h = beginHouse(SIDE);
    const layer = new EllipseFociLayer();
    run(engine, 1.5);
    const { ctx, drawn } = frame(engine, layer);
    expectFlat(ctx, drawn, "focus shot at 1.5 s");
    expect(words(drawn)).toEqual([]);
    expect(EF_HOUSE_BALL).toBe(CLIP.vermilion);
    // the wall: one bone stroke at the line weight; no felt, no rim, no fill but the balls and their tails
    expect(drawn.filter((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.line).length).toBe(1);
    expect(new Set(fills(drawn))).toEqual(new Set([CLIP.vermilion, housePlayed(CLIP.vermilion, h.ground, EF_HOUSE_TAIL_SHARE)]));
    // the paths of the start look: one hair path in the hatch grey
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.hatch)).toBe(true);
    expect(layer.pathPoints).toBeGreaterThan(0);
    expect(layer.trailPoints).toBeGreaterThan(0);
  });

  it("shows the volley meeting at the other dot as a bone swell and one ring, and keeps the layer's own counts", () => {
    const engine = engineOf(START.ellipseFoci);
    const house = new EllipseFociLayer();
    const own = new EllipseFociLayer();
    run(engine, 3.02);
    const h = beginHouse(SIDE);
    const at = frame(engine, house);
    expectFlat(at.ctx, at.drawn, "focus shot at the convergence");
    expect(fills(at.drawn)).toContain(h.color);
    endHouse();
    frame(engine, own, { ...opts, wallColor: "#ffffff", showGlow: true });
    expect(house.bloom).toBe(own.bloom);
    // the house web is at most EF_HOUSE_PATHS balls' paths (every n-th ball's beyond that), each as long as the layer's own
    const balls = engine.getEllipseFociView().count;
    const drawnBalls = Math.ceil(balls / Math.ceil(balls / EF_HOUSE_PATHS));
    expect(balls).toBeGreaterThan(EF_HOUSE_PATHS);
    expect(house.pathPoints).toBe((own.pathPoints / balls) * drawnBalls);
    expect(house.pathPoints).toBeGreaterThan(0);
  });

  it("draws today's look in every other theme", () => {
    const engine = engineOf(START.ellipseFoci);
    run(engine, 1.5);
    const { ctx, drawn } = frame(engine, new EllipseFociLayer(), { ...opts, wallColor: "#ffffff", showGlow: true });
    expectOwnLook(ctx, drawn, "focus shot, no house frame");
  });
});

describe("the house frame at other sizes", () => {
  it("keeps every mode flat on a small square and scales its lines with the frame", () => {
    vi.stubGlobal("document", fakeDocument());
    expect(clipLine(500)).toBeLessThan(clipLine(1080));
    expect(clipHair(500)).toBeLessThan(clipHair(1080));
    const side = 500;
    const of = (query: string) => {
      const s = settingsFromSearchParams(new URLSearchParams(query));
      return createEngineForSettings(physicsConfigOfSettings(s, { width: side, height: side }), s.mode, modeSettingsOfSettings(s), 1);
    };
    const scratch = { x: 0, y: 0, angle: 0 };
    const h = beginHouse(side);
    expect(h.line).toBe(clipLine(side));
    {
      const engine = of(START.pendulum);
      run(engine, 3);
      const { ctx, g, drawn } = recorder(side);
      drawPendulumTrails(g, engine.getPendulumView(), scratch);
      drawPendulumRig(g, engine.getPendulumView(), { wallColor: () => CLIP.bone, wallThickness: h.line, showGlow: false });
      drawPendulumBobs(g, engine.getBalls(), engine.getPendulumView(), { wallColor: () => CLIP.bone, wallThickness: h.line, showGlow: false });
      expectFlat(ctx, drawn, "pendulum, 500 px");
      expect(drawn.some((d) => d.name === "stroke" && d.width === h.line)).toBe(true);
    }
    {
      const engine = of(START.hoops);
      run(engine, 3);
      const { ctx, g, drawn } = recorder(side);
      new HoopsLayer().draw(g, engine.getHoopsView(), engine.getHoopsView().timeMs, { wallThickness: h.line, rainbow: false, wallColor: CLIP.bone, wallGlow: false });
      expectFlat(ctx, drawn, "hoops, 500 px");
    }
    {
      const engine = of(START.ellipseFoci);
      run(engine, 2);
      const { ctx, g, drawn } = recorder(side);
      const layer = new EllipseFociLayer();
      layer.drawStage(g, engine.getEllipseFociView(), { dpr: 1, wallColor: CLIP.bone, wallThickness: h.line, showGlow: false });
      layer.drawBodies(g, engine.getEllipseFociView(), { dpr: 1, wallColor: CLIP.bone, wallThickness: h.line, showGlow: false });
      expectFlat(ctx, drawn, "focus shot, 500 px");
    }
  });
});

describe("the words these modes draw", () => {
  const locales = { en, pl, es } as unknown as Record<string, Record<string, Record<string, string>>>;
  // every word of these modes that reaches the canvas
  const DRAWN: [string, string[]][] = [
    ["OrbGrid", ["canvasHud", "canvasSettled", "canvasSettledSub", "canvasTime", "canvasTimeSub", "canvasPhase", "canvasPhaseSub", "canvasRhythmTimeSub"]],
    ["Simulator", ["canvasPendulumDone", "canvasPolyrhythmDone", "canvasDpDone", "canvasDpPlucks"]],
  ];

  it("are sentence case, with no exclamation mark and no emoji, in en, pl and es", () => {
    for (const [locale, messages] of Object.entries(locales)) {
      for (const [space, keys] of DRAWN) {
        for (const key of keys) {
          const text = messages[space][key];
          const label = `${locale} ${space}.${key}`;
          expect(text, label).toBeTruthy();
          expect(text, label).not.toMatch(/[!¡]/);
          expect(text, label).not.toMatch(/\p{Extended_Pictographic}/u);
          const letters = text.replace(/\{[^{}]*\}/g, "").replace(/\[[a-z]+\]/g, "").replace(/[^\p{L}]/gu, "");
          if (letters.length > 3) expect(letters, label).not.toBe(letters.toUpperCase());
        }
      }
    }
    expect(en.OrbGrid.canvasSettled).toBe("All settled.");
    expect(en.OrbGrid.canvasTime).toBe("Time.");
    expect(en.OrbGrid.canvasPhase).toBe("In phase.");
    expect(pl.OrbGrid.canvasSettled).toBe("Wszystkie w spoczynku.");
    expect(pl.OrbGrid.canvasTime).toBe("Koniec czasu.");
    expect(pl.OrbGrid.canvasPhase).toBe("W fazie.");
    expect(es.OrbGrid.canvasSettled).toBe("Todas en reposo.");
    expect(es.OrbGrid.canvasTime).toBe("Tiempo.");
    expect(es.OrbGrid.canvasPhase).toBe("En fase.");
  });

  it("have a hook for each mode in the three locales: a question or a claim of at most two lines of 22 characters", () => {
    for (const [locale, messages] of Object.entries(locales)) {
      const hooks = messages.ClipHooks;
      for (const mode of LOOP_MODES) {
        const hook = hooks[mode];
        const label = `${locale} ${mode}`;
        expect(hook, label).toBeTruthy();
        expect(hook, label).not.toMatch(/[!¡;()–—\d]/);
        const body = hook.replace(/^¿/, "");
        expect(body[0], label).toBe(body[0].toUpperCase());
        expect(body.slice(1), label).toBe(body.slice(1).toLowerCase());
        expect(hook.length, label).toBeLessThanOrEqual(44);
        // it breaks into two lines of at most 22 characters at a space
        const parts = hook.split(" ");
        const fits = parts.some((_, i) => parts.slice(0, i + 1).join(" ").length <= 22 && parts.slice(i + 1).join(" ").length <= 22);
        expect(fits, label).toBe(true);
      }
      // a question is a question in every locale
      for (const mode of LOOP_MODES) expect(hooks[mode].endsWith("?"), `${locale} ${mode}`).toBe((en as unknown as typeof locales.en).ClipHooks[mode].endsWith("?"));
    }
    for (const mode of LOOP_MODES) expect(es.ClipHooks[mode].startsWith("¿"), mode).toBe(es.ClipHooks[mode].endsWith("?"));
    expect(en.ClipHooks.pendulum).toBe("When do they line up again?");
    expect(pl.ClipHooks.hoops).toBe("Który koralik wejdzie ostatni?");
    expect(es.ClipHooks.ellipseFoci).toBe("¿Llegan todas al mismo punto?");
  });

  it("are set in the shared type: no renderer of these modes names a system font or builds a font of its own", () => {
    for (const file of RENDERERS) {
      const source = read(`src/components/simulator/${file}`);
      expect(source, file).not.toMatch(/sans-serif|system-ui|Arial|Helvetica|monospace/);
      for (const line of source.split("\n").filter((l) => /ctx\.font\s*=/.test(l))) expect(line, `${file}: ${line.trim()}`).toMatch(/ctx\.font = (?:textFont|clipFont|titleFont|subFont)\b/);
    }
    const orbs = read("src/components/simulator/orbGridRenderer.ts");
    expect(orbs).toContain("const titleFont = textFont(fs, 700);");
    expect(orbs).toContain("const subFont = textFont(sfs);");
  });

  it("change no physics: the draw code reads the modes' views and nothing under lib/physics names the look", () => {
    for (const mode of ["pendulum", "polyrhythm", "doublePendulum", "orbGrid", "starChords", "hoops", "ellipseFoci"]) {
      const source = read(`src/lib/physics/modes/${mode}.ts`);
      expect(source, mode).not.toMatch(/houseFrame|clipLook|plate-redesign/);
    }
  });
});
