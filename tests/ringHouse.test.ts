import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { ExitSplatLayer } from "@/components/simulator/exitSplatRenderer";
import { SWARM_PALETTE, SwarmLayer } from "@/components/simulator/multiplySwarmRenderer";
import {
  HOUSE_BREAK_CAP,
  HOUSE_BREAK_FLASH_MS,
  HOUSE_BREAK_MS,
  HOUSE_BREAK_PIECES,
  HOUSE_FREEZE_MS,
  HOUSE_HIT_CALM,
  HOUSE_HIT_CAP,
  HOUSE_MATCH_GHOST_GAP,
  HOUSE_HIT_MS,
  HOUSE_HIT_RING,
  HOUSE_PATH_SIDES,
  HOUSE_SWARM_TAILS,
  HOUSE_TARGET_RING,
  HOUSE_TARGET_WEIGHT,
  HouseBreakLog,
  beginHouse,
  drawHouseColorMatch,
  drawHouseCountdown,
  drawHouseFrozen,
  drawHouseHits,
  drawHousePath,
  drawHouseRing,
  drawHouseRingBreak,
  drawHouseTimerRing,
  endHouse,
  houseBreakRing,
  houseFrame,
  houseRingReach,
  houseRingsStruck,
  houseHitCalm,
  houseHitShape,
  houseMatchColor,
  houseMatchGone,
  houseMatchSpan,
  houseMatchPigment,
  housePathAlpha,
  houseShatterColor,
  houseSwarmTailFrom,
  isHouseRingMode,
} from "@/components/simulator/ringHouseRenderer";
import { HOUSE_START_MS, drawHouseTail, houseSwell, houseTailWidth } from "@/components/simulator/houseFeed";
import { drawAccumulationField, drawAccumulationTimerRing, drawClassicFloor, drawColorMatchHalo, drawColorMatchRing, drawCountdownRing, drawEndGhost, drawRingFloor, type CountdownRingView } from "@/components/simulator/ringModesRenderer";
import { drawShatterDamage, drawShatterShards, shatterBand } from "@/components/simulator/shatterRenderer";
import { CLIP, CLIP_SET, clipHair, clipLine, clipRamp, clipWaiting, emptyClipPath, houseLookDraws } from "@/lib/clipLook";
import type { FrozenBall } from "@/lib/physics/modes/accumulation";
import { colorMatchColorOf, type ColorMatchSegment } from "@/lib/physics/modes/colorMatch";
import { COUNTDOWN_FLASH_MS } from "@/lib/physics/modes/target";
import type { MultiplyView } from "@/lib/physics/modes/multiply";
import type { ShatterSegment, ShatterView } from "@/lib/physics/modes/shatter";
import type { Ball } from "@/lib/physics/types";
import { WallContactLog } from "@/lib/physics/wobble";
import { HOUSE_MARGIN, houseRingsView } from "@/components/simulator/houseView";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- The ring family in the house look (components/simulator/ringHouseRenderer.ts): Classic, the
 * model, and Accumulation, Multiply, Countdown, Shatter and Color Match by the same rules. One ground with no floor,
 * lines of the look's two weights, the thing to hit next in its full colour, what is done as a ghost, a hit as a flat
 * event, the count in the head block, and nothing that glows. In every other look the renderers draw what they drew.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");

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
function recorder(side = 1080): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}

const arcs = {
  pathArc(ctx: CanvasRenderingContext2D, _wall: number, cx: number, cy: number, radius: number, start: number, end: number) {
    ctx.arc(cx, cy, radius, start, end);
  },
};
const arcsOf = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "arc").map((c) => c.args as number[]);
const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
/** Nothing in a house frame glows, and no gradient is made. */
const flat = (ctx: FakeContext, drawn: Drawn[]) => drawn.every((d) => d.blur === 0) && !ctx.calls.some((c) => /Gradient/.test(c.name));

afterEach(() => endHouse());

describe("the frame's look", () => {
  it("is open only between beginHouse and endHouse, with the look's two weights and the wall colour's waiting tone", () => {
    expect(houseFrame()).toBeNull();
    const h = beginHouse(1080);
    expect(houseFrame()).toBe(h);
    expect([h.side, h.line, h.hair]).toEqual([1080, clipLine(1080), clipHair(1080)]);
    expect([h.line, h.hair]).toEqual([8, 3]);
    expect([h.color, h.ground, h.waiting]).toEqual([CLIP.bone, CLIP.ground, clipWaiting()]);
    endHouse();
    expect(houseFrame()).toBeNull();
  });

  it("takes a visitor's own wall colour and ground, and falls back to the look's for anything that is no #rrggbb", () => {
    const own = beginHouse(540, "#6b93ff", "#101014");
    expect([own.color, own.ground, own.waiting, own.line]).toEqual(["#6b93ff", "#101014", clipWaiting("#6b93ff", "#101014"), 4]);
    const odd = beginHouse(540, "rgb(1,2,3)", "hsl(0 0% 0%)");
    expect([odd.color, odd.ground]).toEqual([CLIP.bone, CLIP.ground]);
    expect(beginHouse(Number.NaN).side).toBe(0);
  });

  it("names the six modes of the ring family by the engine's names", () => {
    for (const mode of ["classic", "accumulation", "multiply", "target", "shatter", "colorMatch"]) expect(isHouseRingMode(mode), mode).toBe(true);
    for (const mode of ["grow", "paint", "portal", "fightLeague", "", null, undefined]) expect(isHouseRingMode(mode), String(mode)).toBe(false);
    // the family is drawn in the look: the canvas opens the house frame for each of its modes (lib/clipLook.ts HOUSE_MODES)
    for (const mode of ["classic", "accumulation", "multiply", "target", "shatter", "colorMatch"]) expect(houseLookDraws(mode), mode).toBe(true);
  });
});

describe("a hit", () => {
  const h = () => beginHouse(1080);

  it("swells the struck stretch to more than three times the line and settles to it, then is gone", () => {
    const at = (ms: number) => houseHitShape(ms, h());
    expect(at(0)!.width).toBeGreaterThan(3 * 8);
    expect(at(0)!.half).toBeCloseTo(0.085 * 1080, 6);
    expect(at(120)!.width).toBeLessThan(at(0)!.width);
    expect(at(HOUSE_HIT_MS - 1)!.width).toBeCloseTo(8, 0);
    expect(at(HOUSE_HIT_MS)).toBeNull();
    expect(at(-1)).toBeNull();
    expect(at(Number.NaN)).toBeNull();
  });

  it("draws the newest contacts as flat stretches of their ring in the full wall colour, on the simulation clock", () => {
    const { ctx, g, drawn } = recorder();
    const log = new WallContactLog();
    log.record(0, 1, 1, 1000);
    log.record(1, 2, 1, 1100);
    log.record(1, 3, 1, 700); // (long over)
    const walls = [{ radius: 200 }, { radius: 300 }];
    // the log is read newest first and stops at the first contact that is over
    expect(drawHouseHits(g, log, 1150, walls, new Set(), 540, 540, h())).toBe(0);
    const fresh = new WallContactLog();
    fresh.record(0, 1, 1, 1000);
    fresh.record(1, 2, 1, 1100);
    expect(drawHouseHits(g, fresh, 1150, walls, new Set(), 540, 540, h())).toBe(2);
    expect(drawn.map((d) => [d.name, d.stroke, d.alpha])).toEqual([
      ["stroke", CLIP.bone, 1],
      ["stroke", CLIP.bone, 1],
    ]);
    expect(drawn[0].width).toBeGreaterThan(drawn[1].width); // the newer one is the thicker
    for (const d of drawn) expect(d.width).toBeGreaterThan(8);
    const [newer, older] = arcsOf(ctx);
    expect(newer.slice(0, 3)).toEqual([540, 540, 300]);
    expect((newer[3] + newer[4]) / 2).toBeCloseTo(2, 9);
    expect(older.slice(0, 3)).toEqual([540, 540, 200]);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });

  it("calms a swarm's hits: past six at once every swell shrinks with the count, so the rim does not grow thick and thin patches", () => {
    expect(HOUSE_HIT_CALM).toBe(6);
    expect([1, 6, 12, 24].map(houseHitCalm)).toEqual([1, 1, 0.5, 0.25]);
    const alone = houseHitShape(0, h())!;
    expect(houseHitShape(0, h(), 1)).toEqual(alone);
    const crowded = houseHitShape(0, h(), houseHitCalm(24))!;
    expect(alone.width).toBeCloseTo(8 * 3.2, 9);
    expect(crowded.width).toBeCloseTo(8 * 1.55, 9);
    expect(crowded.half).toBe(alone.half);
    // a few hits keep the full swell; a swarm's are drawn calmer, still thicker than the line
    const few = recorder();
    const fewLog = new WallContactLog();
    for (let i = 0; i < 6; i++) fewLog.record(0, i, 1, 1000);
    drawHouseHits(few.g, fewLog, 1000, [{ radius: 400 }], new Set(), 540, 540, h());
    expect(few.drawn.map((d) => d.width)).toEqual(Array(6).fill(alone.width));
    const many = recorder();
    const manyLog = new WallContactLog();
    for (let i = 0; i < 100; i++) manyLog.record(0, i / 10, 1, 1000);
    drawHouseHits(many.g, manyLog, 1000, [{ radius: 400 }], new Set(), 540, 540, h());
    expect(many.drawn.length).toBe(HOUSE_HIT_CAP);
    for (const d of many.drawn) {
      expect(d.width).toBeCloseTo(crowded.width, 9);
      expect(d.width).toBeGreaterThan(8);
    }
  });

  it("rings the struck ring whole: its line a ring's weight and a half heavier at the hit, settling with the stretch, and not for a hit of the run's start", () => {
    expect(HOUSE_HIT_RING).toBe(1.6);
    const log = new WallContactLog();
    log.record(1, 2, 1, 2000);
    log.record(0, 1, 1, 2100);
    const out: number[] = [];
    expect(houseRingsStruck(log, 2100, 3, out)).toBe(out);
    expect(out).toEqual([1, houseSwell(100, HOUSE_HIT_MS), 0]);
    expect(houseRingsStruck(log, 2100 + HOUSE_HIT_MS / 2, 3, out)[0]).toBeCloseTo(0.25, 9);
    expect(houseRingsStruck(log, 2100 + HOUSE_HIT_MS, 3, out)).toEqual([0, 0, 0]);
    expect(houseRingsStruck(log, 1990, 3, out)).toEqual([0, 0, 0]); // (a moment the frame has not reached)
    expect(houseRingsStruck(log, 2100, 1, out)).toEqual([1]); // (only the rings asked for)
    // a ring keeps its newest hit's swell, not the sum of two
    log.record(0, 3, 1, 2150);
    expect(houseRingsStruck(log, 2150, 2, out)).toEqual([1, houseSwell(150, HOUSE_HIT_MS)]);
    // the start strikes every line itself: a hit while it is on the field rings no ring (one event at a time)
    const early = new WallContactLog();
    early.record(0, 1, 1, HOUSE_START_MS - 1);
    expect(houseRingsStruck(early, HOUSE_START_MS, 1, out)).toEqual([0]);
    early.record(0, 1, 1, HOUSE_START_MS);
    expect(houseRingsStruck(early, HOUSE_START_MS, 1, out)).toEqual([1]);
    expect(houseRingsStruck(early, HOUSE_START_MS, 1, out, 0)).toEqual([1]);
    // a swarm's hits ring calmer, as its stretches are
    const many = new WallContactLog();
    for (let i = 0; i < 24; i++) many.record(0, i / 4, 1, 3000);
    expect(houseRingsStruck(many, 3000, 1, out)[0]).toBeCloseTo(houseHitCalm(24), 9);
    // the canvas draws each ring at that weight, and not the batched thousands or a replay
    expect(canvasSource).toContain("const houseRung = house && !replay && !ringBatch && walls.length <= 64 ? houseRingsStruck(engine.getWallContacts(), simMs, walls.length, houseRungOf) : null;");
    expect(canvasSource).toContain("if (houseRung) ctx.lineWidth = p.wallThickness * (1 + HOUSE_HIT_RING * (houseRung[i] || 0));");
  });

  it("draws none on a ring that has broken, none of a moment the frame has not reached, and at most the cap", () => {
    const { g, drawn } = recorder();
    const log = new WallContactLog();
    log.record(0, 1, 1, 1000);
    log.record(1, 1, 1, 1000);
    log.record(1, 1, 1, 1400); // (ahead of the frame)
    expect(drawHouseHits(g, log, 1100, [{ radius: 200 }, { radius: 300 }], new Set([0]), 540, 540, h())).toBe(1);
    expect(drawn.length).toBe(1);
    const many = new WallContactLog();
    for (let i = 0; i < 100; i++) many.record(0, i / 10, 1, 1000);
    expect(drawHouseHits(g, many, 1010, [{ radius: 200 }], new Set(), 540, 540, h())).toBe(HOUSE_HIT_CAP);
  });
});

describe("a ring that breaks", () => {
  it("throws one ring that widens once and fades to nothing", () => {
    const first = houseBreakRing(300, 0, 1080)!;
    const mid = houseBreakRing(300, HOUSE_BREAK_MS / 2, 1080)!;
    const last = houseBreakRing(300, HOUSE_BREAK_MS - 1, 1080)!;
    expect(first.r).toBe(300);
    expect(mid.r).toBeGreaterThan(first.r);
    expect(last.r).toBeGreaterThan(mid.r);
    expect(last.r).toBeLessThanOrEqual(540 - 3); // (as far as the picture's square lets it: the frame's edge cuts no ring)
    expect(houseBreakRing(100, HOUSE_BREAK_MS - 1, 1080)!.r).toBeLessThanOrEqual(100 + 0.26 * 1080);
    expect(houseBreakRing(100, HOUSE_BREAK_MS - 1, 1080)!.r).toBeGreaterThan(100 + 0.25 * 1080); // (a small ring's reaches far)
    expect(first.alpha).toBeGreaterThan(mid.alpha);
    expect(last.alpha).toBeLessThan(0.01);
    expect(houseBreakRing(300, HOUSE_BREAK_MS, 1080)).toBeNull();
    expect(houseBreakRing(300, -1, 1080)).toBeNull();
    expect(houseBreakRing(0, 10, 1080)).toBeNull();
  });

  it("flashes whole in the full wall colour first, thicker than the line", () => {
    const { ctx, g, drawn } = recorder();
    drawHouseRingBreak(g, 540, 540, 300, HOUSE_BREAK_FLASH_MS / 2, 2, beginHouse(1080));
    expect(drawn.length).toBe(2);
    expect([drawn[0].stroke, drawn[0].alpha, drawn[0].width]).toEqual([CLIP.bone, 1, 16]);
    expect(arcsOf(ctx)[0]).toEqual([540, 540, 300, 0, Math.PI * 2]);
    expect(drawn[1].width).toBe(3); // the one ring
    expect(flat(ctx, drawn)).toBe(true);
  });

  it("then flies apart in flat pieces of its own line, outwards, with one 3 px ring", () => {
    const { ctx, g, drawn } = recorder();
    drawHouseRingBreak(g, 540, 540, 300, 300, 2, beginHouse(1080));
    expect(drawn.length).toBe(HOUSE_BREAK_PIECES + 1);
    const pieces = drawn.slice(0, HOUSE_BREAK_PIECES);
    for (const p of pieces) {
      expect(p.name).toBe("stroke");
      expect(p.stroke).toBe(CLIP.bone);
      expect(p.width).toBeGreaterThan(3);
      expect(p.width).toBeLessThanOrEqual(8);
      expect(p.alpha).toBeGreaterThan(0);
      expect(p.alpha).toBeLessThanOrEqual(1);
    }
    const radii = arcsOf(ctx).slice(0, HOUSE_BREAK_PIECES).map((a) => a[2]);
    for (const r of radii) {
      expect(r).toBeGreaterThan(300);
      expect(r).toBeLessThan(300 + 0.15 * 1080);
    }
    expect(new Set(radii.map((r) => r.toFixed(3))).size).toBeGreaterThan(HOUSE_BREAK_PIECES / 2); // (not one dashed ring)
    expect(drawn[HOUSE_BREAK_PIECES].width).toBe(3);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    // the same ring at the same moment draws the same pieces: the fast export and the live canvas agree
    const again = recorder();
    drawHouseRingBreak(again.g, 540, 540, 300, 300, 2, beginHouse(1080));
    expect(arcsOf(again.ctx)).toEqual(arcsOf(ctx));
    // and nothing once it is over
    const over = recorder();
    drawHouseRingBreak(over.g, 540, 540, 300, HOUSE_BREAK_MS, 2, beginHouse(1080));
    expect(over.drawn.length).toBe(0);
  });

  it("is found from the set of broken walls, once per ring, and forgotten when its event is over", () => {
    const log = new HouseBreakLog();
    const broken = new Set<number>();
    log.note(broken, 0);
    expect(log.count).toBe(0);
    broken.add(0);
    log.note(broken, 1000);
    log.note(broken, 1016);
    expect(log.count).toBe(1);
    broken.add(1);
    log.note(broken, 1200);
    expect(log.count).toBe(2); // two events overlap: each plays through
    const { g, drawn } = recorder();
    log.draw(g, [{ radius: 100 }, { radius: 200 }], 540, 540, 1200, beginHouse(1080));
    expect(drawn.length).toBe(HOUSE_BREAK_PIECES + 1 + 2); // the older in pieces, the newer still its flash
    log.note(broken, 1000 + HOUSE_BREAK_MS);
    expect(log.count).toBe(1);
    log.note(broken, 1200 + HOUSE_BREAK_MS);
    expect(log.count).toBe(0);
  });

  it("starts over with a new run, takes no old break for news and keeps at most the cap", () => {
    const log = new HouseBreakLog();
    log.note(new Set([0]), 5000); // (joined late: that ring broke long ago)
    expect(log.count).toBe(0);
    log.note(new Set([0, 1]), 5100);
    expect(log.count).toBe(1);
    log.note(new Set(), 0); // a new run
    expect(log.count).toBe(0);
    log.note(new Set([0]), 100);
    expect(log.count).toBe(1);
    const all = new Set<number>();
    for (let i = 0; i < 40; i++) all.add(i);
    log.note(all, 120);
    expect(log.count).toBe(HOUSE_BREAK_CAP);
  });
});

describe("the last line", () => {
  const straight = (from: number, to: number, y = 540, step = 8) => {
    const p = emptyClipPath();
    for (let x = from; from < to ? x <= to : x >= to; x += from < to ? step : -step) {
      p.x.push(x);
      p.y.push(y);
      p.ms.push(p.ms.length * 16);
    }
    return p;
  };

  it("is its full colour over most of its length and only softens at its old end: the one coloured thing of the last frame", () => {
    expect(housePathAlpha(1)).toBe(1);
    expect(housePathAlpha(0.7)).toBe(1);
    expect(housePathAlpha(0.35)).toBe(1);
    expect(housePathAlpha(0)).toBeCloseTo(0.45, 9);
    expect(housePathAlpha(0.1)).toBeLessThan(housePathAlpha(0.2));
    const { ctx, g, drawn } = recorder();
    const length = drawHousePath(g, straight(200, 800), CLIP.vermilion, beginHouse(1080), 540, 540, 14);
    expect(length).toBe(600);
    const strokes = drawn.filter((d) => d.name === "stroke");
    expect(strokes.length).toBe(12);
    for (const s of strokes) expect([s.stroke, s.width, s.blur]).toEqual([CLIP.vermilion, 3, 0]);
    const alphas = strokes.map((s) => s.alpha);
    expect(alphas).toEqual([...alphas].sort((a, b) => a - b)); // old to new: only stronger
    expect(alphas[0]).toBeLessThan(0.5);
    expect(alphas[0]).toBeGreaterThanOrEqual(0.45);
    expect(alphas.filter((a) => a === 1).length).toBeGreaterThanOrEqual(8); // two thirds of the line and more at full strength
    expect(alphas[11]).toBe(1);
    // the ball is still in the picture: the canvas draws it, the line draws no disc
    expect(drawn.filter((d) => d.name === "fill").length).toBe(0);
    expect(balanced(ctx)).toBe(true);
  });

  it("is capped at 1.35 sides, counted back from its new end: a line, not a scribble", () => {
    const zigzag = emptyClipPath();
    for (let i = 0; i < 1000; i++) {
      zigzag.x.push(300 + (i % 2) * 400);
      zigzag.y.push(300 + (i % 3) * 100);
      zigzag.ms.push(i * 16);
    }
    const { g } = recorder();
    const length = drawHousePath(g, zigzag, CLIP.vermilion, beginHouse(1080), 540, 540, 14);
    expect(length).toBeLessThanOrEqual(HOUSE_PATH_SIDES * 1080);
    expect(length).toBeGreaterThan(HOUSE_PATH_SIDES * 1080 - 420);
  });

  it("ends where the ball left the picture, with the ball as a flat disc a ball's width inside the edge", () => {
    const { ctx, g, drawn } = recorder();
    // a ball that flies out to the left and on for a long way: the square is 0..1080 round (540, 540)
    const length = drawHousePath(g, straight(600, -4000), CLIP.vermilion, beginHouse(1080), 540, 540, 14);
    const lineTo = ctx.calls.filter((c) => c.name === "lineTo").map((c) => (c.args as number[])[0]);
    expect(Math.min(...lineTo)).toBeGreaterThanOrEqual(14 + 3); // nothing of the line outside the picture
    expect(length).toBeLessThan(600);
    const discs = drawn.filter((d) => d.name === "fill");
    expect(discs.length).toBe(1);
    expect([discs[0].fill, discs[0].alpha]).toEqual([CLIP.vermilion, 1]);
    const disc = arcsOf(ctx).at(-1)!;
    expect(disc[2]).toBe(14);
    expect(disc[0]).toBe(Math.min(...lineTo)); // at the line's end
    expect(disc[0] - disc[2]).toBeGreaterThanOrEqual(0); // whole inside the picture
  });

  it("draws nothing of a line of one point, and the whole line without a centre", () => {
    const { g, drawn } = recorder();
    const dot = emptyClipPath();
    dot.x.push(1);
    dot.y.push(1);
    dot.ms.push(0);
    expect(drawHousePath(g, dot, CLIP.vermilion, beginHouse(1080))).toBe(0);
    expect(drawn.length).toBe(0);
    expect(drawHousePath(g, straight(600, -400), CLIP.vermilion, beginHouse(1080))).toBe(1000);
  });
});

describe("Countdown in the house look", () => {
  const view = (patch: Partial<CountdownRingView> = {}): CountdownRingView => ({ total: 7, target: 5, hit: new Set([7, 6]), flashes: [], map: [7, 6, 5, 4, 3, 2, 1], complete: false, ...patch });

  it("draws the tiles in the wall colour, the one to hit next vermilion and thicker, the hit ones as 3 px ghosts", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    drawCountdownRing(g, view(), 540, 540, 400, 1000, arcs);
    const tiles = drawn.filter((d) => d.name === "stroke");
    expect(tiles.map((t) => [t.stroke, t.width])).toEqual([
      [CLIP.ghost, 3],
      [CLIP.ghost, 3],
      [CLIP.vermilion, HOUSE_TARGET_WEIGHT * 8],
      [CLIP.bone, 8],
      [CLIP.bone, 8],
      [CLIP.bone, 8],
      [CLIP.bone, 8],
    ]);
    for (const t of tiles) expect(t.alpha).toBe(1);
    // every number once, in the clip's face: no huge numeral behind the ball (the head block has it)
    const numbers = drawn.filter((d) => d.name === "fillText");
    expect(numbers.map((n) => String(n.args[0])).sort()).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    for (const n of numbers) expect(n.font).toContain('"Archivo Clip"');
    const sizeOf = (d: Drawn) => Number(/([\d.]+)px/.exec(d.font)![1]);
    expect(Math.max(...numbers.map(sizeOf))).toBeLessThan(100);
    expect(sizeOf(numbers.find((n) => n.args[0] === "5")!)).toBeGreaterThan(sizeOf(numbers.find((n) => n.args[0] === "4")!));
    expect(numbers.find((n) => n.args[0] === "7")!.fill).toBe(CLIP.ghost);
    expect(numbers.find((n) => n.args[0] === "5")!.fill).toBe(CLIP.bone);
    // one flat pointer at the target, and no floor
    const fills = drawn.filter((d) => d.name === "fill");
    expect(fills.map((f) => f.fill)).toEqual([CLIP.vermilion]);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });

  it("flashes a tile that was just hit in the full wall colour, and swells one hit out of turn without a colour of its own", () => {
    const { g, drawn } = recorder();
    const h = beginHouse(1080);
    drawHouseCountdown(g, view(), 540, 540, 400, 30, true, (right, n) => (right && n === 6 ? 1 : !right && n === 2 ? 1 : 0), arcs, h);
    const tiles = drawn.filter((d) => d.name === "stroke");
    expect([tiles[1].stroke, tiles[1].width]).toEqual([CLIP.bone, HOUSE_TARGET_WEIGHT * 8]); // number 6, just hit
    expect([tiles[5].stroke, tiles[5].width]).toEqual([CLIP.bone, 16]); // number 2, hit out of turn
    expect([tiles[4].stroke, tiles[4].width]).toEqual([CLIP.bone, 8]);
  });

  it("answers a hit whole: every tile that still waits a line heavier with the newest flash, the struck one more, and not for a hit of the run's start", () => {
    expect(HOUSE_TARGET_RING).toBe(1);
    const widths = (rung: number) => {
      const { g, drawn } = recorder();
      const h = beginHouse(1080);
      drawHouseCountdown(g, view(), 540, 540, 400, 30, true, (right, n) => (!right && n === 2 ? 1 : 0), arcs, h, rung);
      return drawn.filter((d) => d.name === "stroke").map((t) => t.width);
    };
    const still = widths(0);
    const rung = widths(1);
    expect(still[4]).toBe(8);
    expect(rung[4]).toBe(16); // (a tile that waits)
    expect(rung[5]).toBe(24); // (number 2, the one that was struck out of turn)
    expect(rung[2]).toBe(HOUSE_TARGET_WEIGHT * 8); // (the target keeps its weight: it is the heavy one already)
    expect(rung[1]).toBe(still[1]); // (a ghost stays a ghost)
    expect(widths(0.5)[4]).toBe(12);
    expect(widths(4)[4]).toBe(16);
    // the mode's renderer hands the newest flash over, unless it began while the start was on the field
    const drawAt = (runMs: number) => {
      const { g, drawn } = recorder();
      beginHouse(1080, CLIP.bone, CLIP.ground, runMs);
      drawCountdownRing(g, view({ flashes: [{ segment: 2, time: 0.75 * COUNTDOWN_FLASH_MS, right: false }] }), 540, 540, 400, runMs, arcs);
      return drawn.filter((d) => d.name === "stroke").map((t) => t.width);
    };
    expect(drawAt(HOUSE_START_MS + 0.25 * COUNTDOWN_FLASH_MS)[4]).toBe(8 * 1.75);
    expect(drawAt(HOUSE_START_MS + 0.25 * COUNTDOWN_FLASH_MS - 1)[4]).toBe(8);
    endHouse();
  });

  it("ends on ghosts: a complete ring has no target", () => {
    const { g, drawn } = recorder();
    beginHouse(1080);
    drawCountdownRing(g, view({ hit: new Set([1, 2, 3, 4, 5, 6, 7]), target: 0, complete: true }), 540, 540, 400, 1000, arcs);
    expect(drawn.filter((d) => d.name === "stroke").map((t) => t.stroke)).toEqual(Array(7).fill(CLIP.ghost));
    expect(drawn.filter((d) => d.name === "fill").length).toBe(0);
  });
});

describe("Color Match in the house look", () => {
  const segments = (count = 6, colours = 3, broken: number[] = []): ColorMatchSegment[] =>
    Array.from({ length: count }, (_, i) => {
      const colorIndex = i % colours;
      const c = colorMatchColorOf(colorIndex, colours);
      return { index: i, startAngle: (i * 2 * Math.PI) / count, endAngle: ((i + 1) * 2 * Math.PI) / count, color: c.color, hue: c.hue, colorIndex, broken: broken.includes(i), brokenMs: broken.includes(i) ? 0 : -1 };
    });

  it("a hit swells a segment that stands and none the hit has matched (the ring's own angle: the picture's minus its rotation)", () => {
    const segs = segments(6, 3, [1]);
    const width = (2 * Math.PI) / 6;
    expect(houseMatchGone(segs, 0.5 * width)).toBe(false);
    expect(houseMatchGone(segs, 1.5 * width)).toBe(true);
    expect(houseMatchGone(segs, 1.5 * width - 2 * Math.PI)).toBe(true); // (an angle from atan2)
    expect(houseMatchGone(segs, 1.5 * width + 4 * Math.PI)).toBe(true);
    expect(houseMatchGone(segs, 2.5 * width)).toBe(false);
    expect(houseMatchGone(segs, Number.NaN)).toBe(false);
    expect(houseMatchGone([], 1)).toBe(false);
    const { g, drawn } = recorder();
    const log = new WallContactLog();
    const rotation = 0.3;
    log.record(0, 0.5 * width + rotation, 1, 1000); // a segment that stands
    log.record(0, 1.5 * width + rotation, 1, 1000); // the one the hit matched
    const h = beginHouse(1080);
    expect(drawHouseHits(g, log, 1010, [{ radius: 400 }], new Set(), 540, 540, h, (w, angle) => w !== 0 || houseMatchGone(segs, angle - rotation))).toBe(1);
    expect(drawn.length).toBe(1);
    expect(drawn[0].stroke).toBe(CLIP.bone);
    expect(drawn[0].width).toBeGreaterThan(3 * 8 - 1);
  });

  it("keeps a struck stretch inside the segment the ball struck: no chip in the gap, no frame round its neighbour", () => {
    const segs = segments();
    const width = (2 * Math.PI) / 6;
    const rotation = 0.3;
    const ends = (angle: number) => houseMatchSpan(segs, angle, rotation)!;
    expect(ends(rotation + 0.9 * width)[0]).toBeCloseTo(rotation + 0.012, 9);
    expect(ends(rotation + 0.9 * width)[1]).toBeCloseTo(rotation + width - 0.012, 9);
    expect(ends(rotation - 0.1)[0]).toBeCloseTo(rotation - width + 0.012, 9); // (an angle from atan2, before the first segment)
    expect(ends(rotation - 0.1)[1]).toBeCloseTo(rotation - 0.012, 9);
    expect([houseMatchSpan(segs, Number.NaN, 0), houseMatchSpan([], 1, 0)]).toEqual([null, null]);
    // a hit just before a segment's end: whole on its one side, cut at the end on the other
    const angle = rotation + 0.98 * width;
    const log = new WallContactLog();
    log.record(0, angle, 1, 1000);
    const h = beginHouse(1080);
    const arcOf = (span?: (a: number) => [number, number] | null) => {
      const { ctx, g } = recorder();
      expect(drawHouseHits(g, log, 1010, [{ radius: 400 }], new Set(), 540, 540, h, undefined, span)).toBe(1);
      return ctx.calls.filter((c) => c.name === "arc").pop()!.args as number[];
    };
    const free = arcOf();
    const kept = arcOf((a) => houseMatchSpan(segs, a, rotation));
    expect(free[4]).toBeGreaterThan(rotation + width);
    expect(kept[4]).toBeCloseTo(rotation + width - 0.012, 9);
    expect(kept[3]).toBe(free[3]);
  });

  it("gives every colour of the run its pigment of the ordered set, in the set's order", () => {
    expect([0, 1, 2, 3].map(houseMatchPigment)).toEqual(CLIP_SET.slice(0, 4));
    const segs = segments();
    for (let i = 0; i < 3; i++) expect(houseMatchColor(colorMatchColorOf(i, 3).color, segs)).toBe(CLIP_SET[i]);
  });

  it("keeps the ball's pigment once its segments are all matched, and leaves a colour of no run as it is", () => {
    const left = segments(6, 3).filter((s) => s.colorIndex !== 1);
    expect(houseMatchColor(colorMatchColorOf(1, 3).color, left)).toBe(CLIP_SET[1]);
    expect(houseMatchColor("#123456", left)).toBe("#123456");
    expect(houseMatchColor("#123456", [])).toBe("#123456");
  });

  it("ends on ghosts with a gap between them: the last frame reads as the segments that were there, not as one circle", () => {
    const { ctx, g } = recorder();
    beginHouse(1080);
    const segs = segments(8, 3, [0, 1, 2, 3, 4, 5, 6, 7]);
    drawColorMatchRing(g, segs, colorMatchColorOf(0, 3).color, true, 540, 540, 400, 0, 8, 10_000, arcs);
    const drawnArcs = ctx.calls.filter((c) => c.name === "arc");
    expect(drawnArcs.length).toBe(8);
    for (let i = 0; i < 8; i++) {
      const [, , , from, to] = drawnArcs[i].args as number[];
      expect(from).toBeCloseTo(segs[i].startAngle + HOUSE_MATCH_GHOST_GAP, 9);
      expect(to).toBeCloseTo(segs[i].endAngle - HOUSE_MATCH_GHOST_GAP, 9);
    }
    // 0.06 rad between two ghosts is 24 px of a 400 px ring: seen at a phone's size
    expect(2 * HOUSE_MATCH_GHOST_GAP * 400).toBeGreaterThanOrEqual(20);
    // a ring of very many segments keeps most of each: the gap is at most a fifth of a segment at each end
    const many = recorder();
    const fine = segments(60, 3, [0]);
    drawColorMatchRing(many.g, fine, colorMatchColorOf(0, 3).color, false, 540, 540, 400, 0, 8, 10_000, arcs);
    const [, , , from, to] = many.ctx.calls.filter((c) => c.name === "arc")[0].args as number[];
    expect(to - from).toBeGreaterThan(0.55 * (fine[0].endAngle - fine[0].startAngle));
  });

  it("leaves the last frame's ring to the mode in the canvas: Accumulation's ring stands with its gap, and no ghost circle is drawn over tiles or segments", () => {
    expect(canvasSource).toContain("const stands = houseRing && i === 0 && engine.isAccumulationMode() && broken.has(0);");
    expect(canvasSource).toContain("if (broken.has(i) && !stands) {");
    // it stops turning where it stood when the ball got out, so the last line runs through its gap; a new run starts it again
    expect(canvasSource).toContain("if (i === 0) houseStandRot = stands ? (Number.isNaN(houseStandRot) ? rotations[0] || 0 : houseStandRot) : NaN;");
    expect(canvasSource).toContain("const rot = stands ? houseStandRot : rotations[i] || 0;");
    // Multiply's count stays beside the hook until the verdict's result takes its place
    expect(canvasSource).toContain("if (swarmView && house && !replay) handCounter({ value: String(Math.floor(Math.max(swarmView.count, engine.getBalls().length))),");
    expect(canvasSource).toContain("if (house && !isShatter && ringStride <= 1 && walls.length <= 64 && !(houseRing && i === 0 && (engine.isCountdownMode() || engine.isColorMatchMode()))) {");
  });

  it("draws the segments of the ball's colour in its pigment, and thick, the others in theirs at the line's weight, a matched one as a ghost", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    const segs = segments(6, 3, [3]);
    const ball = colorMatchColorOf(1, 3).color;
    drawColorMatchRing(g, segs, ball, false, 540, 540, 400, 0, 8, 10_000, arcs);
    const strokes = drawn.filter((d) => d.name === "stroke");
    expect(strokes.map((s) => [s.stroke, s.width])).toEqual([
      [CLIP_SET[0], 8],
      [CLIP_SET[1], HOUSE_TARGET_WEIGHT * 8],
      [CLIP_SET[2], 8],
      [CLIP.ghost, 3],
      [CLIP_SET[1], HOUSE_TARGET_WEIGHT * 8],
      [CLIP_SET[2], 8],
    ]);
    // the ball is drawn in the same pigment as the segments it matches
    expect(houseMatchColor(ball, segs)).toBe(strokes[1].stroke);
    // no floor, no numeral, no pictogram: the count is the head block's
    expect(drawn.filter((d) => d.name !== "stroke").length).toBe(0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });

  it("flies a matched segment's piece outwards in its pigment for the burst, over its ghost", () => {
    const { ctx, g, drawn } = recorder();
    const h = beginHouse(1080);
    const left = drawHouseColorMatch(g, segments(6, 3, [3]), "#000000", 540, 540, 400, 0, 200, true, arcs, h);
    expect(left).toBe(5);
    const piece = drawn.filter((d) => d.stroke === CLIP_SET[0] && d.alpha < 1);
    expect(piece.length).toBe(1);
    expect(arcsOf(ctx).some((a) => a[2] > 400)).toBe(true);
  });
});

describe("Accumulation in the house look", () => {
  const frozen: FrozenBall[] = [
    { x: 300, y: 400, radius: 14, color: "#ff5a36", atMs: 1000 },
    { x: 600, y: 500, radius: 14, color: "#ff5a36", atMs: 4000 },
  ];

  it("draws the frozen balls as flat ghosts: no floor, no digits, no rim, no glint", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    drawAccumulationField(g, frozen, 1500, 3000, false, "Frozen: 2", 540, 540, 400, 20_000);
    expect(drawn.map((d) => [d.name, d.fill, d.alpha])).toEqual([["fill", CLIP.ghost, 1]]);
    expect(arcsOf(ctx).map((a) => a.slice(0, 3))).toEqual([
      [300, 400, 14],
      [600, 500, 14],
    ]);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });

  it("shows a ball that just froze in the full wall colour, settling to the ghost, with one 3 px ring", () => {
    const { g, drawn } = recorder();
    const h = beginHouse(1080);
    drawHouseFrozen(g, frozen, 4000 + HOUSE_FREEZE_MS / 4, h);
    expect(drawn.length).toBe(3);
    expect(drawn[1].name).toBe("fill");
    expect(drawn[1].fill).not.toBe(CLIP.ghost);
    expect([drawn[2].name, drawn[2].stroke, drawn[2].width]).toEqual(["stroke", CLIP.bone, 3]);
    const settled = recorder();
    drawHouseFrozen(settled.g, frozen, 4000 + HOUSE_FREEZE_MS, h);
    expect(settled.drawn.length).toBe(1);
  });

  it("draws the timer round the ball as one arc in the wall colour: no track, no colour change", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    drawAccumulationTimerRing(g, 100, 100, 14, 300, 3000, 123);
    expect(drawn.map((d) => [d.name, d.stroke, d.width, d.alpha])).toEqual([["stroke", CLIP.bone, 4, 1]]);
    const arc = arcsOf(ctx)[0];
    expect(arc[4] - arc[3]).toBeCloseTo(0.1 * 2 * Math.PI, 9);
    expect(flat(ctx, drawn)).toBe(true);
    const none = recorder();
    drawHouseTimerRing(none.g, 100, 100, 14, 0, beginHouse(1080));
    expect(none.drawn.length).toBe(0);
  });
});

describe("Multiply in the house look", () => {
  const view = (patch: Partial<MultiplyView> = {}): MultiplyView => ({ count: 16, limit: 256, escapes: 15, genOf: new Map([[1, 0], [2, 3]]), topGen: 4, timeMs: 5000, escapeMs: -1, escapeX: 0, escapeY: 0, doubled: 16, doubledMs: 4900, race: true, fullMs: -1, finished: false, ...patch });
  const ball = (id: number, color: string) => ({ id, color }) as Ball;

  it("is one colour: every ball its own, whatever its generation", () => {
    const layer = new SwarmLayer();
    expect(layer.colorOf(ball(2, "#ff5a36"), view())).toBe(SWARM_PALETTE[2]);
    beginHouse(1080);
    expect(layer.colorOf(ball(2, "#ff5a36"), view())).toBe("#ff5a36");
    expect(layer.colorOf(ball(1, "#ff5a36"), view())).toBe("#ff5a36");
  });

  it("draws no wash and no halo: the meter alone, a 3 px guide with what is reached in the wall colour", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    new SwarmLayer().drawWorld(g, view(), 540, 540, 400, "#ff5a36");
    expect(drawn.every((d) => d.name === "stroke")).toBe(true);
    expect([drawn[0].stroke, drawn[0].width]).toEqual([CLIP.ghost, 3]); // the track
    expect([drawn[1].stroke, drawn[1].width]).toEqual([CLIP.bone, 4]); // the share reached: 4 of 8 doublings
    const share = arcsOf(ctx)[1];
    expect(share[4] - share[3]).toBeCloseTo(Math.PI, 9);
    const ticks = drawn.slice(2);
    expect(ticks.length).toBe(8);
    expect(ticks.map((t) => t.stroke)).toEqual([CLIP.bone, CLIP.bone, CLIP.bone, CLIP.bone, CLIP.ghost, CLIP.ghost, CLIP.ghost, CLIP.ghost]);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    // without a limit there is no meter, and nothing is drawn
    const free = recorder();
    new SwarmLayer().drawWorld(free.g, view({ limit: Infinity }), 540, 540, 400, "#ff5a36");
    expect(free.drawn.length).toBe(0);
  });

  it("keeps both rings inside the picture: neither the ring of an escape at the rim nor the full swarm's is cut by the frame's edge", () => {
    const h = beginHouse(1080);
    // room enough: the ring as asked
    expect(houseRingReach(540, 540, 20, 120, 540, 540, h)).toBe(120);
    // an escape at the top of a 0.42-side ring: only as wide as the way to the edge, less the line
    expect(houseRingReach(540, 540 - 454, 18, 136, 540, 540, h)).toBe(540 - 454 - 3);
    // the full swarm's ring from R: to the edge of the square, not to 1.5 R
    expect(houseRingReach(540, 540, 454, 681, 540, 540, h)).toBe(537);
    // never narrower than it starts
    expect(houseRingReach(540, 10, 18, 136, 540, 540, h)).toBe(18);
    const { ctx, g } = recorder();
    const layer = new SwarmLayer();
    const R = 454;
    for (const ms of [5000, 5100, 5300, 5500, 5700]) layer.drawEffects(g, { ...view({ escapeMs: 5000, escapeX: 540, escapeY: 540 - R - 14, fullMs: 5000 }), timeMs: ms }, 540, 540, R, "#ff5a36", 16);
    const rings = arcsOf(ctx);
    expect(rings.length).toBeGreaterThanOrEqual(6);
    for (const [x, y, r] of rings) {
      expect(y - r, `${x},${y},${r}`).toBeGreaterThanOrEqual(0);
      expect(x + r).toBeLessThanOrEqual(1080);
      expect(y + r).toBeLessThanOrEqual(1080);
    }
    expect(read("src/components/simulator/multiplySwarmRenderer.ts")).not.toMatch(/drawHouseRing\([^;]*, 1\.5 \* R, \(now/);
  });

  it("draws no numeral over the swarm (the head block has the count), and one 3 px ring for an escape and for a full swarm", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    const layer = new SwarmLayer();
    layer.drawCount(g, view(), 540, 540, 400, "#ff5a36", 16);
    expect(drawn.length).toBe(0);
    layer.drawEffects(g, view({ escapeMs: 4900, escapeX: 700, escapeY: 300, fullMs: 4800 }), 540, 540, 400, "#ff5a36", 16);
    expect(drawn.map((d) => [d.name, d.stroke, d.width])).toEqual([
      ["stroke", CLIP.bone, 3],
      ["stroke", CLIP.bone, 3],
    ]);
    expect(arcsOf(ctx)[0].slice(0, 2)).toEqual([700, 300]);
    expect(arcsOf(ctx)[1].slice(0, 2)).toEqual([540, 540]);
    expect(flat(ctx, drawn)).toBe(true);
    // outside the house look the numeral is drawn as before, in the clip's face
    endHouse();
    const old = recorder();
    layer.drawCount(old.g, view(), 540, 540, 400, "#ff5a36", 16);
    expect(old.drawn.filter((d) => d.name === "fillText").map((d) => d.args[0])).toContain("16");
    for (const d of old.drawn.filter((x) => x.name === "fillText")) expect(d.font).toContain('"Archivo Clip"');
  });

  it("shortens every tail as the swarm grows, so two hundred balls are discs and not a tangle", () => {
    expect(houseSwarmTailFrom(20, 1)).toBe(1);
    expect(houseSwarmTailFrom(20, HOUSE_SWARM_TAILS)).toBe(1); // the whole tail
    expect(houseSwarmTailFrom(20, 16)).toBe(10); // half of it
    expect(houseSwarmTailFrom(20, 80)).toBe(18);
    expect(houseSwarmTailFrom(20, 100_000)).toBe(18); // two points at least
    expect(houseSwarmTailFrom(2, 100)).toBe(1);
    expect(houseSwarmTailFrom(Number.NaN, 100)).toBe(1);
    let last = 1;
    for (let balls = 1; balls <= 400; balls++) {
      const from = houseSwarmTailFrom(20, balls);
      expect(from).toBeGreaterThanOrEqual(last);
      last = from;
    }
    // the canvas asks only for Multiply's swarm: every other mode's tail is as whole as its ball's size lets it be
    // (houseFeed.ts `houseTailFrom()`), and its taper is the same formula (`drawHouseTail()`: from nothing at the first
    // point drawn to the tail's head at the ball)
    expect(canvasSource).toContain("else drawHouseTail(ctx, len, at, ball.radius, color, p.trailThickness, Math.max(houseTailFrom(len, ball.radius, houseSide), swarmView ? houseSwarmTailFrom(len, balls.length) : 1));");
    const widths = (from: number) => {
      const tail = recorder();
      drawHouseTail(tail.g, 20, (i) => ({ x: 10 * i, y: 0 }), 20, CLIP.vermilion, 0.8, from);
      return tail.ctx.calls.filter((c) => c.name === "arc").map((c) => 2 * (c.args[2] as number)); // (the tail's width where each stretch ends)
    };
    for (const from of [1, 10, 18]) {
      const w = widths(from);
      expect(w.length).toBe(20 - from);
      expect(w[w.length - 1]).toBeCloseTo(houseTailWidth((20 - from) / (20 - from + 1), 20), 9);
      for (let i = 1; i < w.length; i++) expect(w[i]).toBeGreaterThan(w[i - 1]);
    }
  });

  it("draws the field of a one-ring mode as wide as the words over it are set, about its middle, and leaves one that is that wide alone", () => {
    const words = (1080 - 2 * HOUSE_MARGIN) / 2;
    const view = houseRingsView([408], 540, 540, 1080, 8)!;
    expect(view.k * 408 + 8).toBeCloseTo(words, 9);
    expect([view.k * 540 + view.x, view.k * 540 + view.y]).toEqual([540, 540]);
    // Multiply's meter lies round its ring: with it the field is the same width, so the ring is a little smaller
    expect(houseRingsView([408], 540, 540, 1080, 8, true)!.k).toBeLessThan(view.k);
    // Classic's outermost ring and Shatter's reach the words' margins already; a nest is measured by its outermost
    expect(houseRingsView([200, 300, 459], 540, 540, 1080, 8)).toBeNull();
    expect(houseRingsView([100, 408, 200], 540, 540, 1080, 8)!.k).toBe(view.k);
    expect(houseRingsView([], 540, 540, 1080, 8)).toBeNull();
    // the frame's side is given in the world's px with it, so a reach is still a share of the picture and inside it
    expect(canvasSource).toContain("houseLook.side /= ringView.k;");
    expect(canvasSource).toContain("houseLook.side *= ringView.k;");
    expect(canvasSource).toContain("houseProps.wallThickness /= ringView.k;");
    expect(canvasSource).toContain("houseProps.wallThickness *= ringView.k;");
  });

  it("widens the one ring once and lets it go", () => {
    const { ctx, g, drawn } = recorder();
    const h = beginHouse(1080);
    drawHouseRing(g, 10, 20, 100, 200, 0.5, h);
    expect(drawn.length).toBe(1);
    expect(arcsOf(ctx)[0][2]).toBeGreaterThan(150);
    drawHouseRing(g, 10, 20, 100, 200, 1, h);
    drawHouseRing(g, 10, 20, 100, 200, -0.1, h);
    expect(drawn.length).toBe(1);
  });
});

describe("Shatter in the house look", () => {
  const seg = (ring: number, i: number, patch: Partial<ShatterSegment> = {}): ShatterSegment => ({ wallIndex: ring, segmentIndex: i, startAngle: (i * Math.PI) / 2, endAngle: ((i + 1) * Math.PI) / 2, hp: 2, maxHp: 2, hitMs: -1, brokenMs: -1, hitAngles: [], ...patch }) as ShatterSegment;
  const view = (patch: Partial<ShatterView> = {}): ShatterView => ({ rings: 2, ringsOut: 0, escapedMs: -1, staggerMs: 150, fallMs: 600, collapsed: false, ...patch }) as ShatterView;
  const walls = [{ radius: 200 }, { radius: 300 }];

  it("colours the rings on the ramp, amber at the innermost and bone at the outermost: the ball stays the one vermilion thing", () => {
    expect(houseShatterColor(0, 6)).toBe(clipRamp(0.5));
    expect(houseShatterColor(0, 6)).toBe(CLIP.amber);
    expect(houseShatterColor(5, 6)).toBe(CLIP.bone);
    expect(houseShatterColor(0, 1)).toBe(CLIP.bone);
    const ramp = [0, 1, 2, 3, 4, 5].map((i) => houseShatterColor(i, 6));
    expect(new Set(ramp).size).toBe(6);
    expect(ramp).not.toContain(CLIP.vermilion);
  });

  it("keeps a broken brick as a 3 px ghost, cuts a chipped one's cracks in the ground's colour and flashes its chip in the wall colour", () => {
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    const segments = [
      [seg(0, 0, { hp: 0, brokenMs: 500 }), seg(0, 1, { hp: 1, hitMs: 990, hitAngles: [2] }), seg(0, 2), seg(0, 3)],
      [seg(1, 0), seg(1, 1), seg(1, 2), seg(1, 3)],
    ];
    drawShatterDamage(g, segments, walls, [0, 0], shatterBand(walls, 8), 540, 540, 1000, view());
    expect([drawn[0].name, drawn[0].stroke, drawn[0].width, drawn[0].alpha]).toEqual(["stroke", CLIP.ghost, 3, 1]); // the ghosts, one path
    const flash = drawn.filter((d) => d.name === "fill");
    expect(flash.length).toBe(1);
    expect(flash[0].fill).toBe(CLIP.bone);
    const cracks = drawn.slice(1).filter((d) => d.name === "stroke");
    expect(cracks.length).toBe(1);
    expect([cracks[0].stroke, cracks[0].alpha]).toEqual([CLIP.ground, 1]);
    expect(drawn.some((d) => d.fill === "#000000" || d.stroke === "#ffffff" || d.fill === "#ffffff")).toBe(false);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });

  it("ends on ghosts: once a ring has fallen every brick of it is an outline, and a ring that gives way throws one 3 px ring", () => {
    const segments = [[seg(0, 0), seg(0, 1), seg(0, 2), seg(0, 3)]];
    const fallen = view({ rings: 1, ringsOut: 1, escapedMs: 1000, collapsed: true });
    const { ctx, g, drawn } = recorder();
    beginHouse(1080);
    drawShatterDamage(g, segments, [walls[0]], [0], 40, 540, 540, 9000, fallen);
    expect(drawn.map((d) => [d.name, d.stroke, d.width])).toEqual([["stroke", CLIP.ghost, 3]]);
    expect(ctx.calls.filter((c) => c.name === "closePath").length).toBe(4);
    const falling = recorder();
    drawShatterShards(falling.g, segments, [walls[0]], [0], 40, 540, 540, 1100, fallen, () => CLIP.amber);
    const rings = falling.drawn.filter((d) => d.name === "stroke");
    expect(rings.map((r) => [r.stroke, r.width])).toEqual([[CLIP.bone, 3]]);
    expect(falling.drawn.some((d) => d.stroke === "#ffffff")).toBe(false);
    expect(falling.drawn.filter((d) => d.name === "fill").every((d) => d.fill === CLIP.amber)).toBe(true); // the bricks and shards in the ring's colour
    // (at its full strength to the end: what falls gets smaller, never paler, as amber fading over the ground turns brown)
    expect(falling.drawn.filter((d) => d.name === "fill").every((d) => d.alpha === 1)).toBe(true);
    endHouse();
    const old = recorder();
    drawShatterShards(old.g, segments, [walls[0]], [0], 40, 540, 540, 1100, fallen, () => CLIP.amber);
    expect(old.drawn.filter((d) => d.name === "fill").every((d) => (d.alpha as number) < 1)).toBe(true);
  });
});

describe("nothing of the old looks in a house frame, and the old looks as they were outside it", () => {
  it("draws no floor, halo, band or ghost disc in the house look", () => {
    const { g, drawn } = recorder();
    beginHouse(1080);
    drawRingFloor(g, 540, 540, 400, "#6d7cff");
    drawClassicFloor(g, 540, 540, 300, "#e9e7e0", true, 1000);
    drawColorMatchHalo(g, 100, 100, 14, "#ef4444");
    drawEndGhost(g, 540, 540, 400, "#e9e7e0");
    expect(drawn.length).toBe(0);
    endHouse();
    drawRingFloor(g, 540, 540, 400, "#6d7cff");
    drawClassicFloor(g, 540, 540, 300, "#e9e7e0", true, 1000);
    drawColorMatchHalo(g, 100, 100, 14, "#ef4444");
    drawEndGhost(g, 540, 540, 400, "#e9e7e0");
    expect(drawn.length).toBeGreaterThanOrEqual(4);
  });

  it("the exit and splat layer is the house renderer's client too", () => {
    expect(typeof ExitSplatLayer).toBe("function");
    const source = read("src/components/simulator/exitSplatRenderer.ts");
    expect(source).toContain("if (houseFrame()) continue; // --- plate-redesign --- (flat: no wet highlight)");
    expect(source).toContain('ctx.strokeStyle = house ? CLIP.vermilion : "#ff4d4d";');
  });

  it("no renderer of the family writes a system font stack: every word is in the clip's faces", () => {
    for (const file of ["ringModesRenderer.ts", "ringHouseRenderer.ts", "multiplySwarmRenderer.ts", "shatterRenderer.ts", "ringEscapeRenderer.ts", "exitSplatRenderer.ts", "ringArc.ts", "ringLod.ts"]) {
      expect(read(`src/components/simulator/${file}`), file).not.toMatch(/px (?:sans-serif|serif|monospace)|Georgia|ui-monospace|Times New Roman/);
    }
  });

  it("the house renderer draws with no blur, no gradient and no clock of its own", () => {
    const source = read("src/components/simulator/ringHouseRenderer.ts");
    expect(source).not.toMatch(/shadowBlur = [^0]/);
    expect(source).not.toMatch(/createRadialGradient|createLinearGradient|createConicGradient/);
    expect(source).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date/);
  });
});

describe("the canvas' wiring (Canvas.tsx)", () => {
  it("opens the family's look for a house frame and closes it for every other", () => {
    expect(canvasSource).toContain("const houseRing = house && isHouseRingMode(engine.getCurrentModeName());");
    // (with the run's own time and its loop seams, so the frame's lines carry the run's start and every seam's: houseFeed.ts
    // `houseStart()`, `houseSeamStart()`; the idle stage has none)
    expect(canvasSource).toContain("const houseLook = house ? beginHouse(Math.min(sizeRef.current.width, sizeRef.current.height), p.circleColor, themeLookNow().backgroundColors[0], p.isStarted ? engine.getElapsedMs() : Infinity, engine.getLoopSeams()) : null;");
    expect(canvasSource).toContain("if (!house) endHouse();");
    expect(canvasSource.match(/beginHouse\(/g)!.length).toBe(1);
  });

  it("shakes nothing in the family's house look, and leaves the visitor's camera settings alone", () => {
    expect(canvasSource).toContain("if (houseRing && cam.settings.screenShake > 0) {\n        Object.assign(houseCamera, cam.settings);\n        houseCamera.screenShake = 0;\n        cam.settings = houseCamera;\n      }");
  });

  it("plays a break as the house event, not as the engine's flash ring and specks", () => {
    expect(canvasSource).toContain("houseBreaks.note(broken, simMs);");
    expect(canvasSource).toContain("houseBreaks.draw(ctx, walls, cx, cy, simMs, houseLook);");
    expect(canvasSource).toContain("} else if (!engine.isCountdownMode()) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);");
    // (Color Match's segments swell like a ring, but not one the hit has matched)
    expect(canvasSource).toContain("drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook, (w, angle) => w !== 0 || houseMatchGone(segments, angle - (rotations[0] || 0)), (angle) => houseMatchSpan(segments, angle, rotations[0] || 0));");
    expect(canvasSource).toContain("if (houseRing) continue; // --- plate-redesign --- (the ring family's break is ringHouseRenderer.ts' event, on the simulation clock)");
    expect(canvasSource).toContain("if (houseRing) break; // --- plate-redesign --- (the ring family: a break's own pieces fly, not a cloud of specks over the frame)");
  });

  it("hands every count of the family to the head block", () => {
    expect(canvasSource).toContain("handCounter({ value: String(frozen), unit: \"\", label: L.frozenLabel ?? DEFAULT_LABELS.frozenLabel! });");
    expect(canvasSource).toContain("handCounter({ value: String(Math.max(0, prog.total - prog.broken)), unit: `/ ${prog.total}`, label: L.segmentsLeft ?? DEFAULT_LABELS.segmentsLeft! });");
    expect(canvasSource).toContain("handCounter({ value: String(engine.getCountdownTarget()), unit: \"\", label: L.hitNext ?? DEFAULT_LABELS.hitNext! });");
    expect(canvasSource).toContain("handCounter({ value: String(Math.floor(Math.max(swarmView.count, engine.getBalls().length))), unit: Number.isFinite(swarmView.limit) ? `/ ${swarmView.limit}` : \"\", label: L.ballsLabel });");
  });

  it("draws the last line through the house renderer, the ball in Color Match's pigment and Shatter's rings on the ramp", () => {
    expect(canvasSource).toContain("drawHousePath(ctx, housePath, housePathColor || CLIP.vermilion, houseLook, cx, cy, housePathRadius);");
    expect(canvasSource).toContain("const matchPaint = matchColor && houseRing ? houseMatchColor(matchColor, engine.getColorMatchSegments()) : matchColor;");
    expect(canvasSource).toContain("houseRing && engine.isShatterMode() ? houseShatterColor(index, walls.length)");
    expect(canvasSource).toContain("if (houseRing && i === 0 && (engine.isCountdownMode() || engine.isColorMatchMode())) continue;");
  });
});

describe("the words these modes draw", () => {
  const KEYS = [
    "canvasEscaped",
    "canvasRingsLeft",
    "canvasRingsOut",
    "canvasFrozenLabel",
    "canvasSegmentsLeft",
    "canvasHitNext",
    "canvasSegmentsClearedLabel",
    "canvasHitInOrderLabel",
    "canvasSwarmFull",
    "canvasSwarmFullSub",
    "canvasAfterFrozenBalls",
    "canvasFrozenCount",
    "canvasShattered",
    "canvasSegmentsDestroyed",
    "canvasSegmentsShattered",
    "canvasMatched",
    "canvasSegmentsCleared",
    "canvasMatchColour",
    "canvasComplete",
    "canvasSegmentsHitInOrder",
    "canvasBalls",
  ];

  it("are sentence case, with no exclamation mark and no emoji, in en, pl and es", () => {
    for (const locale of ["en", "pl", "es"]) {
      const messages = JSON.parse(read(`messages/${locale}.json`)).Simulator as Record<string, string>;
      for (const key of KEYS) {
        const text = messages[key];
        expect(typeof text, `${locale} ${key}`).toBe("string");
        expect(text, `${locale} ${key}`).not.toMatch(/[!¡]/);
        expect(text, `${locale} ${key}`).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(text, `${locale} ${key}`).not.toMatch(/\p{Lu}{2,}/u); // no word in capitals
      }
    }
  });

  it("say three results in parts, the label over the number: the lines of the old banner would leave a lone first word as the label", async () => {
    const { counterOfText } = await import("@/lib/recording/headBlock");
    expect(counterOfText("After 2 frozen balls")).toEqual({ value: "2", unit: "frozen balls", label: "After" });
    expect(counterOfText("All 8 segments cleared")).toEqual({ value: "8", unit: "segments cleared", label: "All" });
    expect(canvasSource).toContain("if (engine.hasAccumulationEscaped()) resultInParts(frozen, L.frozenLabel ?? DEFAULT_LABELS.frozenLabel!);");
    expect(canvasSource).toContain("if (engine.hasColorMatchEscaped()) resultInParts(prog.total, (L.segmentsClearedLabel ?? DEFAULT_LABELS.segmentsClearedLabel!)(prog.total));");
    expect(canvasSource).toContain("if (engine.isCountdownMode() && engine.isCountdownComplete()) resultInParts(engine.getCountdownTotal(), (L.hitInOrderLabel ?? DEFAULT_LABELS.hitInOrderLabel!)(engine.getCountdownTotal()));");
    // the parts are the next banner's alone, and only in the house look
    expect(canvasSource).toContain("if (house) houseResult = { value: String(value), label };");
    expect(canvasSource).toMatch(/words\.result = houseResult; \/\/ --- plate-redesign ---\s+houseResult = undefined;/);
    expect(read("src/components/simulator/endBanner.ts")).toContain("handVerdict(text.title, text.result ?? (");
    expect(read("src/components/simulator/Simulator.tsx")).toContain('segmentsClearedLabel: (total) => t("Simulator.canvasSegmentsClearedLabel", { total }),');
    expect(read("src/components/simulator/Simulator.tsx")).toContain('hitInOrderLabel: (total) => t("Simulator.canvasHitInOrderLabel", { total }),');
    // the labels: a plural form for every count, no number in them, lower case as the running labels
    const { IntlMessageFormat } = await import("intl-messageformat");
    const want: Record<string, Record<string, [string, string, string]>> = {
      en: { canvasSegmentsClearedLabel: ["segment cleared", "segments cleared", "segments cleared"], canvasHitInOrderLabel: ["hit", "hit in order", "hit in order"] },
      pl: { canvasSegmentsClearedLabel: ["segment usunięty", "segmenty usunięte", "segmentów usuniętych"], canvasHitInOrderLabel: ["trafiony", "trafione po kolei", "trafionych po kolei"] },
      es: { canvasSegmentsClearedLabel: ["segmento eliminado", "segmentos eliminados", "segmentos eliminados"], canvasHitInOrderLabel: ["golpeado", "golpeados en orden", "golpeados en orden"] },
    };
    for (const locale of ["en", "pl", "es"]) {
      const messages = JSON.parse(read(`messages/${locale}.json`)).Simulator as Record<string, string>;
      for (const key of ["canvasSegmentsClearedLabel", "canvasHitInOrderLabel"]) {
        const format = new IntlMessageFormat(messages[key], locale);
        expect([1, 3, 8].map((total) => format.format({ total })), `${locale} ${key}`).toEqual(want[locale][key]);
      }
    }
  });

  it("word the head block's result line so its number is the numeral and a few words its unit", async () => {
    const { counterOfText } = await import("@/lib/recording/headBlock");
    expect(counterOfText("All 7 hit in order")).toEqual({ value: "7", unit: "hit in order", label: "All" });
    expect(counterOfText("Wszystkie 7 po kolei")).toEqual({ value: "7", unit: "po kolei", label: "Wszystkie" });
    expect(counterOfText("Los 7 en orden")).toEqual({ value: "7", unit: "en orden", label: "Los" });
    for (const locale of ["en", "pl", "es"]) {
      const text = (JSON.parse(read(`messages/${locale}.json`)).Simulator as Record<string, string>).canvasSegmentsHitInOrder;
      const many = /other \{([^}]*)\}/.exec(text)![1].replace("#", "7");
      expect(counterOfText(many)!.label, locale).not.toContain("·");
    }
  });
});
