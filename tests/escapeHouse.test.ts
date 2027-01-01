import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { GROW_HOUSE_MARKER, GROW_HOUSE_SWELL, GROW_HOUSE_TAIL_UNTIL, GrowLayer, growHouseColor, growHouseTail, type GrowLook } from "@/components/simulator/growRenderer";
import { HOUSE_PULSE_MS, HOUSE_STRIKE, drawHouseRimPulse } from "@/components/simulator/houseFeed";
import { LINES_HOUSE, drawLinesArt, linesHouseTone } from "@/components/simulator/linesRenderer";
import {
  PAINT_HOUSE_PIGMENTS,
  PAINT_HOUSE_RUN,
  PAINT_HOUSE_WIDE,
  PaintHouseLayer,
  drawPaintFull,
  drawPaintHouseMoment,
  paintHousePigment,
  strokePaintHouse,
} from "@/components/simulator/paintRenderer";
import { PORTAL_HOUSE, drawPortalGhost, drawPortals, portalHouseBeamGone, portalHousePadDepth, portalHousePigment } from "@/components/simulator/portalRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipMix, clipWaiting } from "@/lib/clipLook";
import { clipContrast } from "./houseMeasure";
import type { PaintPoint, PaintProgressView } from "@/lib/physics/modes/paint";
import type { Portal, PortalJump } from "@/lib/physics/modes/portal";
import type { Ball } from "@/lib/physics/types";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- Grow, Lines, Paint and Portal in the house look (growRenderer.ts, linesRenderer.ts,
 * paintRenderer.ts, portalRenderer.ts; the build's M1): flat shapes of the look's two weights in its own colours, the
 * mode's count in the head block, an event at every bounce, and nothing that glows. In every other look the renderers
 * draw what they drew. The runs are the engine's own, on the pages' start looks.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const WORLD = { width: 450, height: 450 } as const;
const START = {
  grow: "mode=grow&gLaw=multiply&gFill=finish&gStep=3&gStart=20&gHue=1&gMark=1&gPitch=1",
  lines: "mode=lines&s=700&lns=64&rlines=1",
  paint: "mode=paint&s=600&r=12&pgu=1",
  portal: "mode=portal&s=600&ptc=5",
} as const;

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
const arcsOf = (ctx: FakeContext) => called(ctx, /^arc$/).map((c) => c.args as number[]);
const balanced = (ctx: FakeContext) => called(ctx, /^save$/).length === called(ctx, /^restore$/).length;
/** Nothing in a house frame glows or blends, and no gradient is made. */
const flat = (ctx: FakeContext, drawn: Drawn[]) => drawn.every((d) => d.blur === 0 && d.op === "source-over") && called(ctx, /Gradient/).length === 0;
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke");
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill");

afterEach(() => endHouse());

describe("the four modes join the look", () => {
  it("are drawn in the house look, each a file that makes no glow, no gradient and no clock of its own in its house branch", () => {
    for (const mode of ["grow", "lines", "paint", "portal"]) expect(HOUSE_MODES, mode).toContain(mode);
    for (const file of ["growRenderer.ts", "linesRenderer.ts", "paintRenderer.ts", "portalRenderer.ts"]) {
      const source = read(`src/components/simulator/${file}`);
      // every word a renderer draws is in the clip's face
      expect(source, file).not.toMatch(/px (?:sans-serif|serif|monospace)/);
      expect(source, file).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date/);
      // the house blocks: between their markers there is no blur, no gradient, no blending
      const blocks = source.split("// --- plate-redesign ---\n/*").slice(1).map((part) => part.slice(0, part.indexOf("// --- end plate-redesign ---")));
      expect(blocks.length, file).toBeGreaterThanOrEqual(1);
      for (const block of blocks) {
        expect(block.length, file).toBeGreaterThan(200);
        expect(block, file).not.toMatch(/shadowBlur = [^0]/);
        expect(block, file).not.toMatch(/create(?:Radial|Linear|Conic)Gradient|"lighter"|setLineDash/);
      }
    }
  });
});

describe("the ring's own moment (houseFeed.ts drawHouseRimPulse)", () => {
  it("swells the whole ring in the wall colour and throws one 3 px ring that widens once to its reach and fades", () => {
    const h = beginHouse(1080);
    const { ctx, g, drawn } = recorder();
    expect(drawHouseRimPulse(g, 540, 540, 300, 0, 380, h, 2)).toBe(300);
    expect(strokes(drawn).map((d) => [d.stroke, d.width, d.alpha])).toEqual([
      [CLIP.bone, 8 * 3, 1],
      [CLIP.bone, 3, 0.8],
    ]);
    expect(arcsOf(ctx).map((a) => a[2])).toEqual([300, 300]);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    // the swell is over after a hit's life; the ring goes on, wider and fainter, and is gone at the end
    const later = recorder();
    const r = drawHouseRimPulse(later.g, 540, 540, 300, HOUSE_STRIKE.ms + 1, 380, h, 2);
    expect(r).toBeGreaterThan(340);
    expect(r).toBeLessThan(380);
    expect(strokes(later.drawn).map((d) => d.width)).toEqual([3]);
    expect(later.drawn[0].alpha).toBeLessThan(0.4);
    for (const age of [-1, HOUSE_PULSE_MS, Number.NaN]) {
      const none = recorder();
      expect(drawHouseRimPulse(none.g, 540, 540, 300, age, 380, h)).toBe(0);
      expect(none.drawn).toEqual([]);
    }
  });

  it("takes another colour, and with no room to widen only swells", () => {
    const h = beginHouse(1080);
    const { drawn, g } = recorder();
    drawHouseRimPulse(g, 540, 540, 300, 10, 300, h, 1, CLIP.vermilion);
    expect(strokes(drawn).map((d) => d.stroke)).toEqual([CLIP.vermilion]);
    expect(drawn[0].width).toBeGreaterThan(8);
  });
});

describe("Grow in the house look", () => {
  const hue: GrowLook = { hue: true, ramp: ["#22c55e", "#facc15", "#ef4444"], markers: true, markerLife: 0.3 };
  const plain: GrowLook = { ...hue, hue: false };
  const ball = (color: string, radius = 30): Ball => ({ id: 1, x: 225, y: 225, vx: 0, vy: 0, radius, color, trail: [], trailIndex: 0 }) as unknown as Ball;

  it("is one flat disc in one colour for the whole run: vermilion with Colour by Size on, else the ball's own", () => {
    const e = engineOf("grow");
    step(e, () => e.getElapsedMs() > 3000);
    const view = e.getGrowView();
    const layer = new GrowLayer();
    // the other looks: colour by size is the ramp's, and the canvas draws the ball itself without it
    expect(layer.drawsBodies(plain, view)).toBe(false);
    const ramped = layer.colorOf(ball("#3366ff"), view, hue);
    expect(ramped).not.toBe(CLIP.vermilion);
    expect(layer.colorOf(ball("#3366ff"), view, plain)).toBe("#3366ff");
    beginHouse(1080);
    expect(layer.drawsBodies(plain, view)).toBe(true);
    expect(layer.drawsBodies(hue, view)).toBe(true);
    expect(layer.colorOf(ball("#3366ff"), view, hue)).toBe(CLIP.vermilion);
    expect(layer.colorOf(ball("#3366ff", 200), view, hue)).toBe(CLIP.vermilion);
    expect(layer.colorOf(ball("#3366ff"), view, plain)).toBe("#3366ff");
    expect(layer.colorOf(ball("#3366ff"), view, null)).toBe("#3366ff");
    expect([growHouseColor({ color: "" }, plain), growHouseColor({ color: "#123456" }, hue)]).toEqual([CLIP.vermilion, CLIP.vermilion]);
    const { ctx, g, drawn } = recorder();
    layer.drawBodies(g, [ball("#3366ff", 44)], view, hue);
    expect(drawn.map((d) => [d.name, d.fill])).toEqual([["fill", CLIP.vermilion]]);
    expect(arcsOf(ctx)).toEqual([[225, 225, 44, 0, Math.PI * 2]]);
    expect(flat(ctx, drawn)).toBe(true);
  });

  it("thins the disc's tail as it grows and drops it before the disc is half the ring: a disc, not a comet", () => {
    expect(growHouseTail(20, 200)).toBeCloseTo(20 * (1 - (0.1 / GROW_HOUSE_TAIL_UNTIL) ** 2), 9);
    // broad while the disc is small: more than three quarters of its width at a fifth of the ring
    expect(growHouseTail(40, 200)).toBeGreaterThan(0.75 * 40);
    expect(growHouseTail(20, 200)).toBeLessThan(20);
    expect(growHouseTail(80, 200)).toBeLessThan(growHouseTail(40, 200));
    expect([growHouseTail(GROW_HOUSE_TAIL_UNTIL * 200, 200), growHouseTail(150, 200), growHouseTail(0, 200), growHouseTail(Number.NaN, 200)]).toEqual([0, 0, 0, 0]);
    expect(growHouseTail(12, 0)).toBe(12);
    expect(GROW_HOUSE_TAIL_UNTIL).toBeLessThan(0.5);
  });

  it("draws no wash, no halo, no meter and no number: the share is the head block's", () => {
    const e = engineOf("grow");
    step(e, () => e.getElapsedMs() > 6000);
    const view = e.getGrowView();
    const layer = new GrowLayer();
    // today's look draws them
    const old = recorder();
    layer.drawWorld(old.g, view, e.getBalls(), e.getElapsedMs(), "#22c55e", 225, 225);
    layer.drawEffects(old.g, view, e.getElapsedMs(), "#22c55e", 225, 225, e.getBalls());
    expect(called(old.ctx, /createRadialGradient/).length).toBeGreaterThan(0);
    expect(old.drawn.filter((d) => d.name === "fillText").map((d) => String(d.args[0]))).toEqual([expect.stringMatching(/^\d+%$/)]);
    expect(old.drawn.find((d) => d.name === "fillText")!.font).toContain("Archivo Clip");
    beginHouse(1080);
    const { ctx, g, drawn } = recorder();
    layer.drawWorld(g, view, e.getBalls(), e.getElapsedMs(), CLIP.vermilion, 225, 225);
    expect(drawn).toEqual([]);
    expect(ctx.calls.filter((c) => c.name !== "save" && c.name !== "restore")).toEqual([]);
    // far from a milestone and from a fill the effects draw nothing either
    layer.drawEffects(g, { ...view, milestoneMs: -1, fills: 0 }, e.getElapsedMs(), CLIP.vermilion, 225, 225, e.getBalls());
    expect(drawn).toEqual([]);
  });

  it("marks a contact with one 3 px ring in the wall colour that widens once and stays inside the picture", () => {
    const e = engineOf("grow");
    expect(step(e, () => e.getGrowView().markers.count > 0)).toBe(true);
    const view = e.getGrowView();
    const m = view.markers;
    const at = m.ts[m.count - 1];
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    new GrowLayer().drawMarkers(g, view, hue, at + 30, "#22c55e", 225, 225);
    expect(drawn.length).toBeGreaterThanOrEqual(1);
    for (const d of drawn) expect([d.name, d.stroke, d.width]).toEqual(["stroke", CLIP.bone, h.hair]);
    const rings = arcsOf(ctx);
    for (const a of rings) {
      expect(a[2]).toBeGreaterThanOrEqual(GROW_HOUSE_MARKER.from * 450);
      expect(a[2]).toBeLessThanOrEqual(GROW_HOUSE_MARKER.to * 450);
      // inside the square of the look round the centre
      expect(Math.max(Math.abs(a[0] - 225), Math.abs(a[1] - 225)) + a[2]).toBeLessThanOrEqual(225 + GROW_HOUSE_MARKER.from * 450);
    }
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    // a marker lives at least GROW_HOUSE_MARKER.minMs, then it is gone
    const gone = recorder(450);
    new GrowLayer().drawMarkers(gone.g, view, hue, at + GROW_HOUSE_MARKER.minMs + 1, "#22c55e", 225, 225);
    expect(gone.drawn).toEqual([]);
    // three hits on one spot, a step apart (a full disc in its ring): the newest ring there alone, and one elsewhere keeps its own
    const pile = { ...view, markers: { ...m, xs: Float64Array.of(100, 100.5, 100, 300), ys: Float64Array.of(200, 200, 200.5, 200), ts: Float64Array.of(1000, 1017, 1033, 1000), count: 4, head: 4 } } as unknown as typeof view;
    const one = recorder(450);
    new GrowLayer().drawMarkers(one.g, pile, hue, 1050, "#22c55e", 225, 225);
    expect(arcsOf(one.ctx).map((a) => a[0])).toEqual([100, 300]);
  });

  it("plays a quarter passed and a fill as the ring's own moment, a fill the heavier: no white flash, no shockwave", () => {
    const e = engineOf("grow");
    expect(step(e, () => e.getGrowView().milestoneMs >= 0)).toBe(true);
    const view = e.getGrowView();
    const h = beginHouse(450);
    const quarter = recorder(450);
    new GrowLayer().drawEffects(quarter.g, view, view.milestoneMs, CLIP.vermilion, 225, 225, e.getBalls());
    expect(strokes(quarter.drawn).map((d) => [d.stroke, d.width])).toEqual([
      [CLIP.bone, h.line * (1 + GROW_HOUSE_SWELL.quarter)],
      [CLIP.bone, h.hair],
    ]);
    expect(quarter.drawn.some((d) => d.name === "fillText" || d.name === "fill")).toBe(false);
    expect(arcsOf(quarter.ctx)[0][2]).toBe(view.ring);
    expect(flat(quarter.ctx, quarter.drawn)).toBe(true);
    expect(step(e, () => e.getGrowView().fills > 0, 60 * 40)).toBe(true);
    const full = e.getGrowView();
    const fill = recorder(450);
    new GrowLayer().drawEffects(fill.g, full, full.lastFillMs, CLIP.vermilion, 225, 225, e.getBalls());
    expect(strokes(fill.drawn)[0].width).toBe(h.line * (1 + GROW_HOUSE_SWELL.fill));
    expect(fill.drawn.every((d) => d.name === "stroke" && d.stroke === CLIP.bone)).toBe(true);
    // long after: the full disc in its ring and nothing over it
    const still = recorder(450);
    new GrowLayer().drawEffects(still.g, full, full.lastFillMs + 5000, CLIP.vermilion, 225, 225, e.getBalls());
    expect(still.drawn).toEqual([]);
  });
});

describe("Lines in the house look", () => {
  const options = (e: ReturnType<typeof engineOf>, rainbow = true) => ({ rainbow, lineColor: "#ffffff", nowMs: e.getElapsedMs(), cx: 225, cy: 225, radius: e.getCircularWalls()[0].radius, showGlow: true });

  it("tones a string by its age: the newest twelve full, the next two dozen waiting, older ones ghosts, the oldest not at all", () => {
    expect([0, LINES_HOUSE.fresh - 1].map(linesHouseTone)).toEqual([0, 0]);
    expect([LINES_HOUSE.fresh, LINES_HOUSE.fresh + LINES_HOUSE.waiting - 1].map(linesHouseTone)).toEqual([1, 1]);
    expect([LINES_HOUSE.fresh + LINES_HOUSE.waiting, LINES_HOUSE.kept - 1].map(linesHouseTone)).toEqual([2, 2]);
    expect([LINES_HOUSE.kept, 1000].map(linesHouseTone)).toEqual([-1, -1]);
  });

  it("draws flat strings in the wall colour's three tones and the latest one in the ball's colour: no hue, no glow, one peg where the last string struck", () => {
    const e = engineOf("lines");
    expect(step(e, () => e.getLinesView().strings >= 45)).toBe(true);
    const view = e.getLinesView();
    const ball = { ...e.getBalls()[0], color: CLIP.vermilion };
    // today's look: hues, light added over light
    const old = recorder(450);
    drawLinesArt(old.g, view, ball, options(e));
    expect(old.drawn.some((d) => d.op === "lighter")).toBe(true);
    expect(old.drawn.some((d) => /^hsl/.test(String(d.stroke)))).toBe(true);
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    // (between two bounces: the last one's ring and swell are over)
    const quiet = view.times[view.points.length - 1] + LINES_HOUSE.ringMs;
    drawLinesArt(g, view, ball, { ...options(e), nowMs: quiet });
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    // the one fill: the peg of the string that landed last, a flat dot in the wall colour where it struck the ring
    expect(fills(drawn).map((d) => [d.name, d.fill])).toEqual([["fill", CLIP.bone]]);
    const pegAt = view.points[view.points.length - 1];
    expect(arcsOf(ctx)).toContainEqual([pegAt.x, pegAt.y, LINES_HOUSE.peg * h.line, 0, Math.PI * 2]);
    const tones = new Set(strokes(drawn).map((d) => d.stroke));
    expect([...tones].sort()).toEqual([CLIP.bone, CLIP.ghost, clipWaiting(), CLIP.vermilion].sort());
    for (const d of drawn) expect(d.alpha).toBe(1);
    // the last stroke is the latest string: from the last bounce to the ball, in the ball's colour, the heaviest string
    const last = drawn[drawn.length - 1];
    expect([last.name, last.stroke, last.width]).toEqual(["stroke", CLIP.vermilion, LINES_HOUSE.latest * h.hair]);
    const moves = ctx.calls.filter((c) => c.name === "moveTo" || c.name === "lineTo");
    const n = view.points.length;
    expect(moves.slice(-2).map((c) => c.args)).toEqual([
      [view.points[n - 1].x, view.points[n - 1].y],
      [ball.x, ball.y],
    ]);
    // every other string is thinner, in the wall's tones, at the guide weight
    for (const d of strokes(drawn).slice(0, -1)) expect(d.stroke).not.toBe(CLIP.vermilion);
    expect(strokes(drawn).filter((d) => d.stroke === CLIP.bone).every((d) => d.width >= h.hair)).toBe(true);
  });

  it("throws one 3 px ring from a bounce, inside the picture", () => {
    const e = engineOf("lines");
    step(e, () => e.getLinesView().strings >= 10);
    const view = e.getLinesView();
    const n = view.points.length;
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    drawLinesArt(g, view, e.getBalls()[0], { ...options(e), nowMs: view.times[n - 1] + 100 });
    const ring = drawn[drawn.length - 1];
    expect([ring.name, ring.stroke, ring.width]).toEqual(["stroke", CLIP.bone, h.hair]);
    expect(ring.alpha).toBeLessThan(0.8);
    const arc = arcsOf(ctx).pop()!;
    expect([arc[0], arc[1]]).toEqual([view.points[n - 1].x, view.points[n - 1].y]);
    expect(arc[2]).toBeGreaterThan(h.line);
    expect(arc[2]).toBeLessThanOrEqual(LINES_HOUSE.ring * 450);
    expect(Math.max(Math.abs(arc[0] - 225), Math.abs(arc[1] - 225)) + arc[2]).toBeLessThanOrEqual(225 + h.line);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
  });

  it("lands a new string heavy, lets it settle to the latest string's weight and keeps it there until the next one lands, so every bounce changes the picture by a whole string", () => {
    const e = engineOf("lines");
    step(e, () => e.getLinesView().strings >= 10);
    const view = e.getLinesView();
    const h = beginHouse(450);
    const n = view.points.length;
    const at = view.times[n - 1];
    const bone = (nowMs: number) => {
      const { ctx, g, drawn } = recorder(450);
      drawLinesArt(g, view, e.getBalls()[0], { ...options(e), nowMs });
      return { widths: strokes(drawn).filter((d) => d.stroke === CLIP.bone).map((d) => d.width), ctx };
    };
    const widest = (nowMs: number) => Math.max(...bone(nowMs).widths);
    expect(LINES_HOUSE.latest).toBeGreaterThan(1.9 * LINES_HOUSE.weight);
    expect(widest(at)).toBeCloseTo(LINES_HOUSE.latest * h.hair * (1 + HOUSE_STRIKE.swell), 6);
    expect(widest(at + HOUSE_STRIKE.ms / 2)).toBeLessThan(widest(at));
    expect(widest(at + HOUSE_STRIKE.ms)).toBe(LINES_HOUSE.latest * h.hair);
    expect(widest(at + 60_000)).toBe(LINES_HOUSE.latest * h.hair); // (for as long as it is the newest)
    // it is the last bone stroke, the one string from the bounce before to the last; the strings under it keep their weight
    const settled = bone(at + HOUSE_STRIKE.ms);
    expect(settled.widths.filter((w) => w === LINES_HOUSE.latest * h.hair).length).toBe(1);
    expect(settled.widths).toContain(LINES_HOUSE.weight * h.hair);
    const lines = settled.ctx.calls.filter((c) => c.name === "moveTo" || c.name === "lineTo").map((c) => c.args);
    expect(lines).toContainEqual([view.points[n - 2].x, view.points[n - 2].y]);
  });

  it("ends on the art in the wall colour with the ring's one moment: no string to the ball, no flash", () => {
    const e = engineOf("lines");
    expect(step(e, () => e.getLinesView().finished, 60 * 40)).toBe(true);
    const view = e.getLinesView();
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    drawLinesArt(g, view, { ...e.getBalls()[0], color: CLIP.vermilion }, { ...options(e), nowMs: view.finishMs });
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(fills(drawn)).toEqual([]);
    expect(strokes(drawn).some((d) => d.stroke === CLIP.vermilion)).toBe(false);
    expect(new Set(strokes(drawn).map((d) => d.stroke))).toEqual(new Set([CLIP.ghost, CLIP.bone]));
    // the ring's moment at the end, and a still after it
    expect(strokes(drawn).slice(-2).map((d) => d.width)).toEqual([h.line * 3.2, h.hair]);
    const still = recorder(450);
    drawLinesArt(still.g, view, null, { ...options(e), nowMs: view.finishMs + 5000 });
    expect(strokes(still.drawn).every((d) => (d.width === h.hair || d.width === LINES_HOUSE.weight * h.hair) && d.alpha === 1)).toBe(true);
    expect(LINES_HOUSE.weight * h.hair).toBeLessThan(h.line / 2);
  });
});

describe("Paint in the house look", () => {
  const pt = (x: number, y: number, r = 12): PaintPoint => ({ x, y, r, color: "hsl(10, 85%, 55%)" }) as PaintPoint;
  const line = (n: number): PaintPoint[] => Array.from({ length: n }, (_, i) => pt(100 + 4 * (i % 50), 100 + 5 * Math.floor(i / 50)));

  it("loads the brush with one pigment at a time, the ordered set in its order without the brush's own bone, by the point's index", () => {
    expect(PAINT_HOUSE_PIGMENTS).toEqual(CLIP_SET.filter((c) => c !== CLIP.bone));
    expect(PAINT_HOUSE_PIGMENTS.length).toBe(CLIP_SET.length - 1);
    expect([0, 1, PAINT_HOUSE_RUN - 1].map(paintHousePigment)).toEqual([CLIP.vermilion, CLIP.vermilion, CLIP.vermilion]);
    expect(PAINT_HOUSE_PIGMENTS.map((_, k) => paintHousePigment(k * PAINT_HOUSE_RUN))).toEqual([...PAINT_HOUSE_PIGMENTS]);
    expect(paintHousePigment(PAINT_HOUSE_PIGMENTS.length * PAINT_HOUSE_RUN)).toBe(CLIP.vermilion);
    expect([-5, Number.NaN].map(paintHousePigment)).toEqual([CLIP.vermilion, CLIP.vermilion]);
  });

  it("paints flat colour: every pigment reads on the ground and under the brush, and nothing is mixed into the ground", () => {
    for (const pigment of PAINT_HOUSE_PIGMENTS) {
      expect(clipContrast(pigment, CLIP.ground), pigment).toBeGreaterThan(3);
      expect(clipContrast(CLIP.bone, pigment), pigment).toBeGreaterThan(1.25); // (the brush, a bone disc, on its own stroke)
      expect(pigment).not.toBe(clipMix(CLIP.ground, CLIP.bone, 0.15));
    }
  });

  it("draws the ball's way as a band as wide as the ball, opaque, in the pigment of each point: no line work", () => {
    const points = line(PAINT_HOUSE_RUN + 40);
    const { ctx, g, drawn } = recorder();
    strokePaintHouse(g as never, points, 0);
    expect(drawn[0].name).toBe("fill"); // (the first dab)
    // every stroke is the dab the coverage counts: twice the point's radius wide, at full strength
    expect(strokes(drawn).every((d) => d.width === 24 && d.alpha === 1)).toBe(true);
    expect(fills(drawn).every((d) => d.alpha === 1)).toBe(true);
    expect(new Set(drawn.map((d) => (d.name === "fill" ? d.fill : d.stroke)))).toEqual(new Set([CLIP.vermilion, CLIP.cobalt]));
    // the first run is vermilion, the points past it cobalt, in the points' order (a newer stroke lies over an older)
    const colours = drawn.map((d) => (d.name === "fill" ? d.fill : d.stroke));
    expect(colours.lastIndexOf(CLIP.vermilion)).toBeLessThan(colours.indexOf(CLIP.cobalt));
    expect(colours.filter((c) => c === CLIP.cobalt).length).toBe(40);
    // a leap (the next row of the test's points) is a dab, not a band across the picture
    const joined = ctx.calls.filter((c) => c.name === "lineTo").length;
    expect(joined).toBe(points.length - 1 - Math.floor((points.length - 1) / 50));
    expect(fills(drawn).length).toBe(1 + Math.floor((points.length - 1) / 50));
    expect(flat(ctx, drawn)).toBe(true);
    // from a later point on: only the points since
    const rest = recorder();
    strokePaintHouse(rest.g as never, points, points.length - 5);
    expect(rest.drawn.length).toBe(5);
    // the full canvas' strokes under the strokes: the same way in the same pigments, PAINT_HOUSE_WIDE times as wide
    const wide = recorder();
    strokePaintHouse(wide.g as never, points, 0, PAINT_HOUSE_WIDE);
    expect(strokes(wide.drawn).map((d) => d.width)).toEqual(strokes(drawn).map((d) => d.width * PAINT_HOUSE_WIDE));
    expect(wide.drawn.map((d) => (d.name === "fill" ? d.fill : d.stroke))).toEqual(colours);
  });

  it("keeps the painting in one layer, lays only the new points into it and clips it inside the ring's line", () => {
    const made: FakeContext[] = [];
    const layer = new PaintHouseLayer((size) => {
      const c = fakeCanvas(size, size);
      made.push(c.ctx);
      return c as never;
    });
    const h = beginHouse(1080);
    const points = line(30);
    const { ctx, g, drawn } = recorder();
    layer.draw(g, points, 1, 540, 540, 400, 1, h);
    expect(made.length).toBe(1);
    expect(layer.stamped).toBe(30);
    expect(drawn.map((d) => d.name)).toEqual(["drawImage"]);
    expect(arcsOf(ctx)).toEqual([[540, 540, 400 - h.line / 2, 0, Math.PI * 2]]);
    expect(called(ctx, /^clip$/).length).toBe(1);
    expect(balanced(ctx)).toBe(true);
    const laid = () => made.map((c) => c.calls.filter((k) => k.name === "lineTo").length);
    expect(laid()).toEqual([29]);
    // the next frame: five points more, five segments more in the layer
    points.push(...Array.from({ length: 5 }, (_, i) => pt(220 + 4 * i, 100)));
    layer.draw(g, points, 1, 540, 540, 400, 1, h);
    expect(laid()).toEqual([34]);
    expect(layer.stamped).toBe(35);
    // a new run (generation), or fewer points: laid again from the first
    layer.draw(g, points.slice(0, 10), 2, 540, 540, 400, 1, h);
    expect(made.map((c) => c.calls.filter((k) => k.name === "clearRect").length)).toEqual([2]);
    expect(layer.stamped).toBe(10);
    layer.release();
    expect(layer.stamped).toBe(0);
  });

  it("fills the last specks of a full canvas in the pigment of the stroke beside each, with no flash, so 100 % is a filled disc, and marks a milestone as the ring's moment", () => {
    const e = engineOf("paint");
    expect(step(e, () => e.getPaintProgressView().done, 60 * 60)).toBe(true);
    const pv = e.getPaintProgressView();
    const grid = e.getPaintGrid();
    const o = { cx: 225, cy: 225, radius: e.getCircularWalls()[0].radius, nowMs: pv.doneMs + 100 };
    const old = recorder(450);
    drawPaintFull(old.g, grid.grid, grid.size, pv, o, e.getPaintPoints());
    expect(old.drawn.some((d) => d.fill === "#ffffff")).toBe(true); // (today's flash)
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    drawPaintFull(g, grid.grid, grid.size, pv, o, e.getPaintPoints(), h);
    expect(drawn.some((d) => d.fill === "#ffffff")).toBe(false);
    expect(fills(drawn).length).toBeGreaterThan(0);
    // every speck is a pigment the brush was loaded with in this run, at full strength: never the wheel's hue, never a tone of the ground
    const loaded = new Set(Array.from({ length: Math.ceil(e.getPaintPoints().length / PAINT_HOUSE_RUN) }, (_, k) => paintHousePigment(k * PAINT_HOUSE_RUN)));
    for (const d of fills(drawn)) {
      expect(loaded.has(String(d.fill)), String(d.fill)).toBe(true);
      expect(d.alpha).toBe(1);
    }
    expect(arcsOf(ctx)[0][2]).toBe(o.radius - h.line / 2);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    // the ring's moment: at a milestone and, heavier, when the canvas is full; nothing between
    const moment = (view: PaintProgressView, nowMs: number) => {
      const r = recorder(450);
      drawPaintHouseMoment(r.g, view, { ...o, nowMs }, h);
      return strokes(r.drawn).map((d) => d.width);
    };
    expect(moment(pv, pv.doneMs)).toEqual([h.line * 3.2, h.hair]);
    expect(moment({ ...pv, done: false, milestoneMs: 4000 }, 4000)).toEqual([h.line * 2.2, h.hair]);
    expect(moment({ ...pv, done: false, milestoneMs: 4000 }, 4000 + HOUSE_PULSE_MS)).toEqual([]);
    expect(moment({ ...pv, done: false, milestoneMs: Number.NEGATIVE_INFINITY }, 4000)).toEqual([]);
  });
});

describe("Portal in the house look", () => {
  const optionsOf = (e: ReturnType<typeof engineOf>) => ({ cx: 225, cy: 225, radius: e.getCircularWalls()[0].radius, nowMs: e.getElapsedMs(), wallThickness: 8, gaps: e.getCircularWalls()[0].gaps, ringStyle: "#ffffff" });
  const NO_JUMP: PortalJump = { portal: -1, fromAngle: 0, toAngle: 0, ms: -1 } as PortalJump;

  it("gives each pair one pigment of the ordered set in its order, never the ball's vermilion nor the ring's bone", () => {
    expect([0, 1, 2, 3, 4, 5].map(portalHousePigment)).toEqual([CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.violet, CLIP.rose, CLIP.teal]);
    expect(portalHousePigment(6)).toBe(CLIP.cobalt);
    expect([-1, Number.NaN].map(portalHousePigment)).toEqual([CLIP.teal, CLIP.cobalt]);
    for (let id = 0; id < 12; id++) {
      expect([CLIP.vermilion, CLIP.bone]).not.toContain(portalHousePigment(id));
      expect(CLIP_SET as readonly string[]).toContain(portalHousePigment(id));
    }
  });

  it("shows a pair's charges as its pads' depth: full with all of them, thinner with every jump, never thinner than the ring's line", () => {
    expect(portalHousePadDepth(5, 5)).toBe(PORTAL_HOUSE.full);
    expect(portalHousePadDepth(1, 5)).toBe(PORTAL_HOUSE.least);
    const depths = [5, 4, 3, 2, 1].map((left) => portalHousePadDepth(left, 5));
    for (let k = 1; k < depths.length; k++) expect(depths[k]).toBeLessThan(depths[k - 1]);
    expect(PORTAL_HOUSE.least).toBeGreaterThan(1);
    expect([portalHousePadDepth(1, 1), portalHousePadDepth(3, 0), portalHousePadDepth(9, 5)]).toEqual([PORTAL_HOUSE.full, PORTAL_HOUSE.full, PORTAL_HOUSE.full]);
  });

  it("draws two flat pads a pair on the ring and nothing else: no wash, no glow, no swirl, no dashes, no pips", () => {
    const e = engineOf("portal");
    step(e, () => e.getElapsedMs() > 500);
    const portals = e.getPortals();
    expect(portals.length).toBeGreaterThanOrEqual(2);
    const o = optionsOf(e);
    // today's look: a wash, glows, dashed ties
    const old = recorder(450);
    drawPortals(old.g, portals, NO_JUMP, o);
    expect(called(old.ctx, /createRadialGradient/).length).toBeGreaterThan(0);
    expect(called(old.ctx, /^setLineDash$/).length).toBeGreaterThan(0);
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    drawPortals(g, portals, NO_JUMP, o);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(called(ctx, /^setLineDash$/)).toEqual([]);
    expect(fills(drawn)).toEqual([]);
    const live = portals.filter((p) => !p.exhausted);
    expect(strokes(drawn).length).toBe(2 * live.length);
    live.forEach((p, k) => {
      const depth = portalHousePadDepth(p.maxUses - p.uses, p.maxUses) * h.line;
      for (const d of strokes(drawn).slice(2 * k, 2 * k + 2)) expect([d.stroke, d.width, d.alpha]).toEqual([portalHousePigment(p.id), depth, 1]);
    });
    // a pad lies on the ring: from its outer edge inwards, across the mouth the mode tests
    const first = arcsOf(ctx)[0];
    const depth0 = portalHousePadDepth(live[0].maxUses - live[0].uses, live[0].maxUses) * h.line;
    expect(first[2]).toBeCloseTo(o.radius + h.line / 2 - depth0 / 2, 9);
    expect([first[3], first[4]]).toEqual([live[0].angleA - live[0].halfWidth, live[0].angleA + live[0].halfWidth]);
  });

  it("plays a jump as both pads swelling, one flat line in the pair's pigment and one 3 px ring where the ball came out", () => {
    const e = engineOf("portal");
    expect(step(e, () => e.getPortalLastJump().portal >= 0)).toBe(true);
    const jump = e.getPortalLastJump();
    const portals = e.getPortals();
    const pair = portals.find((p) => p.id === jump.portal)!;
    const h = beginHouse(450);
    const o = { ...optionsOf(e), nowMs: jump.ms };
    const { ctx, g, drawn } = recorder(450);
    drawPortals(g, portals, jump, o);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    const pigment = portalHousePigment(pair.id);
    const pads = strokes(drawn).filter((d) => d.stroke === pigment);
    const rest = portalHousePadDepth(pair.maxUses - pair.uses, pair.maxUses) * h.line;
    if (!pair.exhausted) expect(pads.slice(0, 2).map((d) => d.width)).toEqual([rest + PORTAL_HOUSE.swell * h.line, rest + PORTAL_HOUSE.swell * h.line]);
    // the line, then the ring: the last two strokes
    const [beam, ring] = strokes(drawn).slice(-2);
    expect([beam.stroke, beam.width]).toEqual([pigment, PORTAL_HOUSE.beam * h.line]);
    expect([ring.stroke, ring.width]).toEqual([CLIP.bone, h.hair]);
    // the line is clipped to the ring's outer edge: its round ends do not bulge out of the pads
    const clipAt = ctx.calls.findIndex((c) => c.name === "clip");
    expect(ctx.calls[clipAt - 1].args.slice(0, 3)).toEqual([o.cx, o.cy, o.radius + h.line / 2]);
    // the line stays whole at its one weight, then leaves the entry pad and follows the ball out: never thinner, never faded
    const r = o.radius - h.line / 2;
    const entry = [o.cx + r * Math.cos(jump.fromAngle), o.cy + r * Math.sin(jump.fromAngle)];
    const exit = [o.cx + r * Math.cos(jump.toAngle), o.cy + r * Math.sin(jump.toAngle)];
    const lineAt = (age: number) => {
      const rec = recorder(450);
      drawPortals(rec.g, portals, jump, { ...o, nowMs: jump.ms + age });
      const stroke = strokes(rec.drawn).filter((d) => d.width === PORTAL_HOUSE.beam * h.line && d.stroke === pigment && d.alpha === 1);
      const moves = rec.ctx.calls.filter((c) => c.name === "moveTo" || c.name === "quadraticCurveTo").slice(-2).map((c) => (c.args as number[]).slice(-2));
      return { count: stroke.length, moves };
    };
    const whole = lineAt(PORTAL_HOUSE.beamMs * PORTAL_HOUSE.beamHold);
    expect(whole.count).toBe(1);
    expect(whole.moves[0][0]).toBeCloseTo(entry[0], 9);
    expect(whole.moves[0][1]).toBeCloseTo(entry[1], 9);
    expect(whole.moves[1]).toEqual(exit);
    const half = PORTAL_HOUSE.beamMs * (PORTAL_HOUSE.beamHold + (1 - PORTAL_HOUSE.beamHold) / 2);
    const leaving = lineAt(half);
    expect(leaving.count).toBe(1);
    expect(portalHouseBeamGone(half)).toBeCloseTo(0.5, 9);
    // (the line bows into the ring: its bend is PORTAL_HOUSE.bow of the way from the middle to the middle of its two pads)
    const bend = [0, 1].map((k) => 225 + PORTAL_HOUSE.bow * ((entry[k] + exit[k]) / 2 - 225));
    expect(leaving.moves[0][0]).toBeCloseTo((entry[0] + 2 * bend[0] + exit[0]) / 4, 6);
    expect(leaving.moves[0][1]).toBeCloseTo((entry[1] + 2 * bend[1] + exit[1]) / 4, 6);
    expect(leaving.moves[1]).toEqual(exit);
    expect([portalHouseBeamGone(0), portalHouseBeamGone(PORTAL_HOUSE.beamMs * PORTAL_HOUSE.beamHold), portalHouseBeamGone(PORTAL_HOUSE.beamMs)]).toEqual([0, 0, 1]);
    // both are over soon after
    const after = recorder(450);
    drawPortals(after.g, portals, jump, { ...o, nowMs: jump.ms + PORTAL_HOUSE.ringMs });
    expect(strokes(after.drawn).length).toBe(2 * portals.filter((p) => !p.exhausted).length);
  });

  it("burns a pair out in flat pieces of its pigment that fall in and fade, then leaves the gap", () => {
    const spent: Portal = { id: 1, color: "#4ecdc4", angleA: 0.4, angleB: 2.9, halfWidth: 0.2, uses: 5, maxUses: 5, exhausted: true, burnMs: 1000 } as Portal;
    const o = { cx: 225, cy: 225, radius: 180, nowMs: 1200, wallThickness: 8, gaps: [], ringStyle: "#ffffff" };
    beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    drawPortals(g, [spent], NO_JUMP, o);
    expect(fills(drawn).length).toBeGreaterThan(8);
    expect(drawn.every((d) => (d.name === "fill" ? d.fill : d.stroke) === CLIP.amber)).toBe(true);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    const gone = recorder(450);
    drawPortals(gone.g, [spent], NO_JUMP, { ...o, nowMs: 1000 + 800 });
    expect(gone.drawn).toEqual([]);
  });

  it("leaves the ring as a 3 px ghost with its exits open after the escape, the standing pairs as thin arcs in their pigment", () => {
    const live: Portal = { id: 0, color: "#ff6b6b", angleA: 1, angleB: 4, halfWidth: 0.2, uses: 1, maxUses: 5, exhausted: false, burnMs: -1 } as Portal;
    const spent: Portal = { ...live, id: 1, exhausted: true, burnMs: 0 } as Portal;
    const o = { cx: 225, cy: 225, radius: 180, nowMs: 9000, wallThickness: 8, gaps: [{ start: 0.2, end: 0.6 }] as never, ringStyle: "#ffffff" };
    const old = recorder(450);
    drawPortalGhost(old.g, [live, spent], o, "#ffffff", NO_JUMP);
    const h = beginHouse(450);
    const { ctx, g, drawn } = recorder(450);
    drawPortalGhost(g, [live, spent], o, "#ffffff", NO_JUMP);
    expect(flat(ctx, drawn) && balanced(ctx)).toBe(true);
    expect(drawn.map((d) => [d.name, d.stroke, d.width])).toEqual([
      ["stroke", CLIP.ghost, h.hair],
      ["stroke", CLIP.cobalt, 2 * h.hair],
      ["stroke", CLIP.cobalt, 2 * h.hair],
    ]);
    // the ghost is not a closed circle: the exit stays open
    expect(arcsOf(ctx).some((a) => a[2] === 180 && Math.abs(a[4] - a[3]) < Math.PI * 2 - 0.3)).toBe(true);
    expect(old.drawn.length).toBeGreaterThan(0);
  });
});

describe("the canvas' wiring (Canvas.tsx)", () => {
  it("swells the struck stretch of the ring in the four modes, as in the ring family", () => {
    expect(canvasSource).toContain("const houseEscape = house && (engine.isGrowMode() || engine.isLinesMode() || engine.isPaintMode() || engine.isPortalMode());");
    expect(canvasSource).toContain("if (houseEscape && houseLook && !replay) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);");
  });

  it("draws no cloud of specks over them, and no last line over Paint's painting, Grow's full disc or Lines' string art", () => {
    expect(canvasSource).toContain("if (houseEscape) break;");
    expect(canvasSource).toContain("if (houseVerdict && houseLook && housePath.x.length > 1 && !engine.isPaintMode() && !isGrow && !engine.isLinesMode()");
    expect(canvasSource).toContain("houseTail.draw(ctx, growHouseTail(balls[0].radius, growView.cap), growColor, p.trailThickness);");
  });

  it("hands each mode's count to the head block and its ending to the verdict, with the loop HUD on too", () => {
    // Grow: the share of the ring, until the verdict takes its place
    expect(canvasSource).toContain('if (growView && house && !replay && growShowsShare(growView) && !(growView.phase === "done" && growView.firstFillMs >= 0)) handCounter({ value: String(Math.floor(100 * Math.min(1, growMeterShare(growView, engine.getBalls())) + 1e-9)), unit: "%", label: L.growShare ?? DEFAULT_LABELS.growShare! });');
    // Lines: the strings of the goal, or their count in an endless art; the result is the strings as a number
    expect(canvasSource).toContain("if (!handCounter(house ? { value: String(lv.strings), unit: `/ ${lv.target}`, label: stringsLabel } : text)");
    expect(canvasSource).toContain('if (house && !replay && lv.target <= 0) handCounter({ value: String(lv.strings), unit: "", label: stringsLabel });');
    expect(canvasSource).toContain("if (lv.finished && (!loopHudRef.current || house) && !teamLayer.isActive() && (!captionsOver || house)) resultInParts(lv.strings, stringsLabel);");
    // Paint: the share, Picture Paint's beat and schedule in its label; the full canvas' verdict
    expect(canvasSource).toContain("const fullCard = done && !paint.picture && (!loopHudRef.current || house");
    expect(canvasSource).toContain("handCounter(share ? { ...share, label: share.label ? `${share.label} · ${hint}` : hint } : L.painted(pct));");
    // Portal: its teleports under a label of its own, in lower case as the head block's others, and Escaped. with them
    expect(canvasSource).toContain('if (!handCounter(house ? { value: String(count), unit: "", label: teleportsLabel } : teleports)');
    expect(canvasSource).toContain('if (engine.hasPortalEscaped()) {\n            resultInParts(count, teleportsLabel);\n            bigBanner(L.escaped, teleports, "#6c5ce7");');
    for (const locale of ["en", "pl", "es"]) {
      const label = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", `${locale}.json`), "utf8")).Simulator.canvasTeleportsLabel as string;
      expect(label, locale).toBe(label.toLowerCase());
      expect(label, locale).toMatch(/^\p{Ll}+$/u);
    }
    expect(read("src/components/simulator/Simulator.tsx")).toContain('teleportsLabel: t("Simulator.canvasTeleportsLabel"),');
  });

  it("paints the house look's Paint from its own layer, the ball as the brush, and no arc round the ring", () => {
    expect(canvasSource).toContain("paintHouse.draw(ctx, points, paint.generation, cx, cy, R, scale * (ringView?.k ?? 1), houseLook);");
    // (the full canvas: the wider strokes under the strokes, over the last specks)
    const order = ["points, houseLook);", "paintHouseWide.draw(ctx", "paintHouse.draw(ctx"].map((s) => canvasSource.indexOf(s));
    expect(order[0]).toBeGreaterThan(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(canvasSource).toContain("if (houseLook) drawPaintHouseMoment(ctx, pv, ro, houseLook);\n          else drawPaintProgressRing(ctx, paintShownShare(paint.coverage, pv), pv, ro);");
    // (the brush is a disc in the wall colour: it reads on every pigment it lays, its own stroke included)
    expect(canvasSource).toContain("const houseBrush = house && houseLook && engine.isPaintMode() && !engine.getPaintState().picture && !teamLayer.isActive() ? houseLook.color : null;");
    expect(canvasSource.match(/paintHouse\.release\(\)/g)!.length).toBe(2);
    // its tail is the house tail in the pigment: the wet stroke
    expect(canvasSource).toContain("const color = houseBrush ?? (isColorMatch && matchPaint ? matchPaint : teamColor) ??");
  });

  it("opens Portal's ring without a shake and leaves its ghost to the mode", () => {
    expect(canvasSource).toContain("if (house && engine.isPortalMode() && cam.settings.screenShake > 0) {\n        Object.assign(houseCamera, cam.settings);\n        houseCamera.screenShake = 0;\n        cam.settings = houseCamera;\n      }");
    expect(canvasSource).toContain("if (house && broken.has(i) && engine.isPortalMode()) continue;");
  });

  it("draws the centre dot and Grow's strings flat in the wall colour", () => {
    expect(canvasSource).toContain("p.rainbowLines && !houseLook, houseLook ? houseLook.color : p.lineColor, time);");
    expect(canvasSource).toContain("if (houseLook) {\n            // --- plate-redesign --- the house look: a flat dot in the wall colour\n            ctx.fillStyle = houseLook.color;");
  });
});
