import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  HOUSE_LAUNCH,
  HOUSE_CROWD_TAILS,
  HOUSE_START,
  HOUSE_START_MS,
  HOUSE_STRIKE,
  HOUSE_TAIL_BALL,
  HOUSE_TAIL_HEAD,
  HOUSE_TAIL_MS,
  HOUSE_TAIL_POINTS,
  HOUSE_TAIL_REACH,
  HOUSE_TAIL_TAPER,
  HouseTail,
  drawHouseLaunch,
  drawHouseStrike,
  drawHouseTail,
  houseEdgeRoom,
  houseSeamStart,
  setHouseEdge,
  houseStart,
  houseStartWeight,
  houseSwell,
  houseTailFrom,
  houseTailReach,
  houseTailShare,
  houseTailWidth,
} from "@/components/simulator/houseFeed";
import { HOUSE_HIT_MS, beginHouse, endHouse, houseHitShape } from "@/components/simulator/ringHouseRenderer";
import { CLIP } from "@/lib/clipLook";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";
import { HOUSE_FEED, houseFeedReached, houseFeedTarget } from "./houseMeasure";

/*
 * --- plate-redesign --- The house look's feed strength (components/simulator/houseFeed.ts): the flat means every mode of
 * the look can call so a clip holds a thumb: the run's start, the tail as a dart behind a whole disc, a lone ball's longer
 * tail and its launch, a struck straight wall, the one curve of a hit, and the numbers the feed is judged by. Nothing
 * glows, nothing is a gradient.
 */

interface Drawn {
  name: string;
  stroke: unknown;
  fill: unknown;
  alpha: number;
  width: number;
  cap: string;
  blur: number;
}

function recorder(side = 1080): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, cap: ctx.lineCap, blur: ctx.shadowBlur });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}
const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
const flat = (ctx: FakeContext, drawn: Drawn[]) => drawn.every((d) => d.blur === 0) && !ctx.calls.some((c) => /Gradient/.test(c.name));

describe("the numbers the feed is judged by", () => {
  it("asks for a first motion in the first 1.5 s and a mean of 0.009 or three quarters of the old look's, whichever is lower", () => {
    expect(HOUSE_FEED).toEqual({ firstMotionSec: 1.5, meanMotion: 0.009, share: 0.75 });
    expect(houseFeedTarget(0.0138)).toBe(0.009);
    expect(houseFeedTarget(0.0056)).toBeCloseTo(0.0042, 9);
    expect(houseFeedTarget(0)).toBe(0);
    for (const none of [undefined, null, Number.NaN, -1]) expect(houseFeedTarget(none)).toBe(0.009);
  });

  it("says which of the two a measured clip reaches", () => {
    expect(houseFeedReached({ meanMotion: 0.0105, firstMotionSec: 0.5 }, 0.0138)).toEqual({ mean: true, first: true });
    expect(houseFeedReached({ meanMotion: 0.0064, firstMotionSec: null }, 0.0138)).toEqual({ mean: false, first: false });
    expect(houseFeedReached({ meanMotion: 0.0045, firstMotionSec: 22 }, 0.0056)).toEqual({ mean: true, first: false });
    expect(houseFeedReached({ meanMotion: 0.009, firstMotionSec: 1.5 })).toEqual({ mean: true, first: true });
    expect(houseFeedReached({ meanMotion: 0.0089, firstMotionSec: 1.51 })).toEqual({ mean: false, first: false });
  });
});

describe("a swell", () => {
  it("is whole at the hit, eases to nothing over its life and is nothing outside it", () => {
    expect(houseSwell(0, 300)).toBe(1);
    expect(houseSwell(150, 300)).toBeCloseTo(0.25, 9);
    expect(houseSwell(299, 300)).toBeLessThan(0.001);
    for (const [age, life] of [[300, 300], [-1, 300], [Number.NaN, 300], [10, 0], [10, Number.NaN]]) expect(houseSwell(age, life)).toBe(0);
    let last = 1;
    for (let ms = 1; ms < 300; ms++) {
      const now = houseSwell(ms, 300);
      expect(now).toBeLessThan(last);
      last = now;
    }
  });

  it("is the curve of a ring's hit", () => {
    const h = beginHouse(1080);
    for (const ms of [0, 60, 200, HOUSE_HIT_MS - 1]) expect(houseHitShape(ms, h)!.width).toBeCloseTo(8 * (1 + 2.2 * houseSwell(ms, HOUSE_HIT_MS)), 9);
    endHouse();
  });

  it("draws a struck straight wall over its line in the full wall colour, more than three lines thick at the hit, then nothing", () => {
    const h = { line: 8, color: CLIP.bone };
    const { ctx, g, drawn } = recorder();
    expect(drawHouseStrike(g, 100, 200, 500, 200, 0, h)).toBeCloseTo(8 * (1 + HOUSE_STRIKE.swell), 9);
    expect(drawn.length).toBe(1);
    expect([drawn[0].stroke, drawn[0].alpha, drawn[0].cap]).toEqual([CLIP.bone, 1, "butt"]);
    expect(drawn[0].width).toBeGreaterThan(3 * 8);
    expect(ctx.calls.filter((c) => c.name === "moveTo" || c.name === "lineTo").map((c) => c.args)).toEqual([[100, 200], [500, 200]]);
    const later = drawHouseStrike(g, 100, 200, 500, 200, HOUSE_STRIKE.ms / 2, h, CLIP.vermilion);
    expect(later).toBeGreaterThan(8);
    expect(later).toBeLessThan(drawn[0].width);
    expect(drawn[1].stroke).toBe(CLIP.vermilion);
    expect(drawHouseStrike(g, 100, 200, 500, 200, HOUSE_STRIKE.ms, h)).toBe(0);
    expect(drawHouseStrike(g, 100, 200, 500, 200, -1, h)).toBe(0);
    expect(drawn.length).toBe(2);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });
});

describe("the run's start", () => {
  it("strikes the field once: whole through the hold, settling on the hit's curve, over well inside the first second", () => {
    expect(HOUSE_START).toEqual({ hold: 240, ms: 460, rest: 300, swell: 3, room: 0.6 });
    expect(HOUSE_START_MS).toBe(1000);
    expect([0, 120, 240].map((ms) => houseStart(ms))).toEqual([1, 1, 1]);
    expect(houseStart(240 + 230)).toBeCloseTo(0.25, 9);
    expect(houseStart(240 + 115)).toBeGreaterThan(houseStart(240 + 230));
    for (const ms of [700, 701, 5000, Infinity]) expect(houseStart(ms)).toBe(0);
    // not before the run starts (the idle stage, a still), and never for a time that is no time
    expect(houseStart(0, false)).toBe(0);
    expect(houseStart(-1)).toBe(0);
    expect(houseStart(Number.NaN)).toBe(0);
  });

  it("strikes a looping run again at every seam, the swell rising into it, so a loop's last frame meets its first", () => {
    // no seam known: the run's start alone
    for (const ms of [0, 120, 240, 355, 470, 700, 5000]) expect(houseSeamStart(ms)).toBe(houseStart(ms));
    for (const ms of [0, 240, 470, 5000]) expect(houseSeamStart(ms, -1, -1)).toBe(houseStart(ms));
    // the seam ahead: nothing until HOUSE_START.ms before it, then the curve of the settling run backwards, whole at the seam
    expect(houseSeamStart(12000 - 461, -1, 12000)).toBe(0);
    expect(houseSeamStart(12000 - 230, -1, 12000)).toBeCloseTo(0.25, 9);
    expect(houseSeamStart(12000 - 115, -1, 12000)).toBeGreaterThan(houseSeamStart(12000 - 230, -1, 12000));
    expect(houseSeamStart(12000 - 1e-6, -1, 12000)).toBeCloseTo(1, 6);
    // after the seam: the start again, on the seam's own clock, and the rise into the next one
    expect([0, 120, 240].map((ms) => houseSeamStart(12000 + ms, 12000, 24000))).toEqual([1, 1, 1]);
    expect(houseSeamStart(12000 + 240 + 230, 12000, 24000)).toBeCloseTo(0.25, 9);
    expect(houseSeamStart(12000 + 700, 12000, 24000)).toBe(0);
    expect(houseSeamStart(24000 - 230, 12000, 24000)).toBeCloseTo(0.25, 9);
    // the frame before a seam and the frame after it are as heavy: no jump a clip cut there could show
    const before = houseSeamStart(12000 - 1000 / 60, -1, 12000);
    expect(before).toBeGreaterThan(0.9);
    expect(houseSeamStart(12000, 12000, 24000) - before).toBeLessThan(0.1);
    // a short loop never drops under the heavier of the two; a seam that is past, a time that is no time and an idle stage: none
    expect(houseSeamStart(300, -1, 600)).toBe(Math.max(houseStart(300), houseSwell(300, HOUSE_START.ms)));
    expect(houseSeamStart(5000, -1, 4000)).toBe(0);
    expect(houseSeamStart(5000, Number.NaN, Number.NaN)).toBe(0);
    expect(houseSeamStart(12000, 12000, 24000, false)).toBe(0);
    expect(houseSeamStart(-1, -1, 100)).toBe(0);
    // the frame of a looping run carries it on its line (ringHouseRenderer.ts `beginHouse()`), a run without seams the start
    expect(beginHouse(1080, undefined, undefined, 12000 - 1e-6, { lastMs: -1, nextMs: 12000 }).line).toBeCloseTo(32, 4);
    expect(beginHouse(1080, undefined, undefined, 6000, { lastMs: -1, nextMs: 12000 }).line).toBe(8);
    expect(beginHouse(1080, undefined, undefined, 12100, { lastMs: 12000, nextMs: 24000 }).struck).toBe(1);
    expect(beginHouse(1080, undefined, undefined, 100, null).struck).toBe(1);
    expect(beginHouse(1080, undefined, undefined, Infinity, { lastMs: -1, nextMs: 12000 }).struck).toBe(0);
    endHouse();
  });

  it("weighs a line by it: three lines heavier at most, and rings that stand close stay apart", () => {
    expect(houseStartWeight(8, 0)).toBe(8);
    expect(houseStartWeight(8, 1)).toBe(32);
    expect(houseStartWeight(8, 0.5)).toBe(20);
    expect(houseStartWeight(8, 2)).toBe(32);
    expect(houseStartWeight(8, 1, 40)).toBe(24); // (rings 40 px apart: six tenths of the gap)
    expect(houseStartWeight(8, 1, 10)).toBe(8); // (never thinner than the line)
    expect(houseStartWeight(8, 1, 400)).toBe(32);
    expect(houseStartWeight(8, 1, 0)).toBe(32);
    expect(houseStartWeight(0, 1)).toBe(0);
    // the frame of a run carries it on its line, for every renderer that draws with it; a frame of no run does not
    expect(beginHouse(1080).line).toBe(8);
    expect([beginHouse(1080).struck, beginHouse(1080).runMs]).toEqual([0, Infinity]);
    expect(beginHouse(1080, CLIP.bone, CLIP.ground, 0).line).toBe(32);
    expect(beginHouse(1080, CLIP.bone, CLIP.ground, 0).hair).toBe(3); // (a guide is not struck)
    expect(beginHouse(1080, CLIP.bone, CLIP.ground, 470).struck).toBeCloseTo(0.25, 9);
    expect(beginHouse(1080, CLIP.bone, CLIP.ground, 700).line).toBe(8);
    expect(beginHouse(1080, CLIP.bone, CLIP.ground, 1234).runMs).toBe(1234);
    endHouse();
  });
});

describe("the tail", () => {
  it("is six tenths of the ball's width at the ball and nothing at its old end, a straight dart: the disc stays whole", () => {
    expect([HOUSE_TAIL_HEAD, HOUSE_TAIL_TAPER]).toEqual([0.6, 1]);
    expect(houseTailWidth(1, 20)).toBe(24);
    expect(houseTailWidth(0, 20)).toBe(0);
    expect(houseTailWidth(0.5, 20)).toBe(12); // (a straight taper: never as broad as the ball anywhere)
    expect(houseTailWidth(0.5, 20)).toBeLessThan(40);
    expect(houseTailWidth(2, 20)).toBe(24);
    expect(houseTailWidth(1, 20, 0.4)).toBe(12); // (a visitor's thinner trail)
    expect(houseTailWidth(1, 20, 3)).toBe(24); // (never broader than its head)
    expect(houseTailWidth(1, 20, 0)).toBe(0);
    expect(houseTailWidth(1, 0)).toBe(0);
    expect(houseTailWidth(Number.NaN, 20)).toBe(0);
  });

  it("shortens with the ball's size: whole for a small ball, none for one a tenth of the field across, never longer than the ring it is in", () => {
    expect(HOUSE_TAIL_BALL).toEqual({ small: 0.04, big: 0.1 });
    // 1080: a ball up to 43 px across keeps the whole tail, one of 108 px across has none
    expect(houseTailShare(20, 1080)).toBe(1);
    expect(houseTailShare(21.6, 1080)).toBe(1);
    expect(houseTailShare(37.8, 1080)).toBeCloseTo(0.5, 9);
    expect(houseTailShare(54, 1080)).toBe(0);
    expect(houseTailShare(200, 1080)).toBe(0);
    for (const none of [houseTailShare(0, 1080), houseTailShare(20, 0), houseTailShare(Number.NaN, 1080)]) expect(none).toBe(0);
    expect(houseTailReach(20, 1080)).toBe(HOUSE_TAIL_REACH * 1080);
    expect(houseTailReach(37.8, 1080)).toBeCloseTo(0.5 * HOUSE_TAIL_REACH * 1080, 9);
    expect(houseTailReach(54, 1080)).toBe(0);
    expect(houseTailReach(20, 1080, 150)).toBe(150); // (the innermost ring's radius: the tail does not wrap round it)
    expect(houseTailReach(20, 1080, 9000)).toBe(HOUSE_TAIL_REACH * 1080);
    // the engine's own trail points, for a ball that is not alone: the same share of them
    expect(houseTailFrom(20, 20, 1080)).toBe(1);
    expect(houseTailFrom(20, 37.8, 1080)).toBe(10);
    expect(houseTailFrom(20, 54, 1080)).toBe(20); // (nothing is drawn from the last point on)
    expect(houseTailFrom(1, 20, 1080)).toBe(1);
    expect(HOUSE_CROWD_TAILS).toBe(4);
  });

  it("draws one flat shape in one colour with straight sides that grow towards the ball", () => {
    const { ctx, g, drawn } = recorder();
    expect(drawHouseTail(g, 20, (i) => ({ x: 10 * i, y: 5 }), 20, CLIP.vermilion)).toBe(19);
    expect(drawn.length).toBe(1);
    for (const d of drawn) expect([d.name, d.fill, d.alpha]).toEqual(["fill", CLIP.vermilion, 1]);
    // (its width where each stretch ends: the round joint there)
    const widths = ctx.calls.filter((c) => c.name === "arc").map((c) => 2 * (c.args[2] as number));
    expect(widths.length).toBe(19);
    for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1]);
    expect(widths[18]).toBeGreaterThan(0.9 * 24);
    expect(widths[18]).toBeLessThanOrEqual(24);
    // a stretch starts as wide as the one before it ended: no steps along its sides
    const sides = ctx.calls.filter((c) => c.name === "lineTo").map((c) => c.args as number[]);
    for (let i = 1; i < 19; i++) {
      const [, , startLow] = sides.slice(3 * i, 3 * i + 3);
      expect(startLow[1] - 5).toBeCloseTo(widths[i - 1] / 2, 9);
    }
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    // nothing for a tail of one point, of no ball, or cut to nothing
    for (const none of [drawHouseTail(g, 1, () => ({ x: 0, y: 0 }), 20, CLIP.vermilion), drawHouseTail(g, 20, () => ({ x: 0, y: 0 }), 0, CLIP.vermilion), drawHouseTail(g, 20, () => ({ x: 0, y: 0 }), 20, CLIP.vermilion, 0.8, 20)]) expect(none).toBe(0);
    expect(drawn.length).toBe(1);
  });

  it("narrows a disc and its tail into the picture's edge, so the square cuts neither", () => {
    expect(houseEdgeRoom(5, 5, 20)).toBe(20); // (no edge set)
    setHouseEdge(0, 0, 1080, 1080);
    expect([houseEdgeRoom(540, 540, 20), houseEdgeRoom(540, 1070, 20), houseEdgeRoom(8, 540, 20), houseEdgeRoom(540, 1080, 20), houseEdgeRoom(540, 1300, 20)]).toEqual([20, 10, 8, 0, 0]);
    const { ctx, g } = recorder();
    drawHouseTail(g, 20, (i) => ({ x: 500, y: 900 + 10 * i }), 20, CLIP.vermilion);
    const joints = ctx.calls.filter((c) => c.name === "arc").map((c) => c.args as number[]);
    expect(joints.length).toBe(19);
    expect(joints.filter(([, , r]) => r === 0).length).toBe(2); // (at the edge and past it: nothing)
    for (const [, y, r] of joints) if (r > 0) expect(y + r).toBeLessThanOrEqual(1080);
    setHouseEdge();
    expect(houseEdgeRoom(540, 1300, 20)).toBe(20);
  });

  it("keeps a lone ball's way for HOUSE_TAIL_MS: longer than the engine's twenty points, never more than its points or its reach", () => {
    expect(HOUSE_TAIL_MS).toBeGreaterThan((20 * 1000) / 60);
    expect(HOUSE_TAIL_REACH).toBeLessThan(0.5);
    const tail = new HouseTail();
    const step = 1000 / 60;
    for (let i = 0; i <= 120; i++) tail.note(7, 4 * i, 0, 20, i * step, 270);
    expect(tail.count).toBe(Math.floor(HOUSE_TAIL_MS / step) + 1);
    expect(tail.count).toBeGreaterThan(20);
    expect(tail.pointAt(tail.count - 1)).toEqual({ x: 480, y: 0 });
    // a fast ball's tail ends at the reach
    const fast = new HouseTail();
    for (let i = 0; i <= 120; i++) fast.note(7, 20 * i, 0, 20, i * step, 270, 486);
    const length = 20 * (fast.count - 1);
    expect(length).toBeLessThanOrEqual(486 + 20);
    expect(length).toBeGreaterThan(486 - 20);
    // a slow-motion frame every millisecond: at most the points
    const dense = new HouseTail();
    for (let i = 0; i <= 2000; i++) dense.note(7, 0.9 * i, 0, 20, i, 270);
    expect(dense.count).toBe(HOUSE_TAIL_POINTS);
    // the same moment drawn again (a paused frame): the newest point follows the ball, none is added
    const count = tail.count;
    tail.note(7, 481, 1, 20, 120 * step, 270);
    expect(tail.count).toBe(count);
    expect(tail.pointAt(count - 1)).toEqual({ x: 481, y: 1 });
    const { ctx, g } = recorder();
    expect(tail.draw(g, 20, CLIP.vermilion)).toBe(count - 1);
    const head = 2 * (ctx.calls.filter((c) => c.name === "arc").pop()!.args[2] as number); // (the tail's width at the ball)
    expect(head).toBeGreaterThan(0.95 * 24);
    expect(head).toBeLessThanOrEqual(24);
  });

  it("starts over with another ball, a leap or a new run, and has none in a frame without a lone ball", () => {
    const tail = new HouseTail();
    for (let i = 0; i < 10; i++) tail.note(1, 10 * i, 0, 20, 16 * i, 270);
    expect(tail.count).toBe(10);
    tail.note(2, 95, 0, 20, 160, 270); // another ball, close by: no streak from the old ball to it
    expect(tail.count).toBe(1);
    tail.note(2, 100, 0, 20, 176, 270);
    tail.note(2, 800, 0, 20, 192, 270); // a leap (a portal, a respawn)
    expect(tail.count).toBe(1);
    tail.note(2, 810, 0, 20, 208, 270);
    expect(tail.count).toBe(2);
    tail.rest(224);
    expect(tail.count).toBe(0);
    tail.note(2, 820, 0, 20, 240, 270);
    tail.note(2, 830, 0, 20, 100, 270); // the clock ran back: a new run
    expect(tail.count).toBe(1);
    tail.note(2, Number.NaN, 0, 20, 300, 270);
    expect(tail.count).toBe(1);
    tail.clear();
    expect([tail.count, tail.launch]).toEqual([0, null]);
  });
});

describe("the launch", () => {
  it("is the run's first ball as the run starts, and a ball that takes another's place: not a run joined late, not a swarm's last ball", () => {
    const tail = new HouseTail();
    tail.note(1, 540, 540, 20, 0, 270);
    expect(tail.launch).toEqual({ x: 540, y: 540, atMs: 0, radius: 20 });
    tail.note(1, 560, 540, 20, 16, 270);
    expect(tail.launch).toEqual({ x: 540, y: 540, atMs: 0, radius: 20 }); // (where it entered, not where it is)
    tail.note(1, 700, 540, 20, HOUSE_LAUNCH.ms, 270);
    expect(tail.launch).toBeNull(); // over
    // Accumulation's next ball: the old one froze, a new id enters
    tail.note(2, 540, 540, 20, 3000, 270);
    expect(tail.launch).toEqual({ x: 540, y: 540, atMs: 3000, radius: 20 });
    // a frame with no ball between two balls keeps the next one a launch
    tail.rest(3600);
    expect(tail.launch).toBeNull();
    tail.note(3, 540, 540, 20, 3616, 270);
    expect(tail.launch?.atMs).toBe(3616);
    // Multiply: the swarm's last ball is no launch
    tail.rest(4200, true);
    tail.rest(4216, true);
    tail.note(9, 300, 300, 20, 4232, 270);
    expect(tail.launch).toBeNull();
    // a run joined late (the first frame seen is seconds in): no launch
    const late = new HouseTail();
    late.note(1, 300, 300, 20, 5000, 270);
    expect(late.launch).toBeNull();
    // a leap of the same ball is no launch
    late.note(1, 900, 900, 20, 5016, 270);
    expect(late.launch).toBeNull();
    // a new run plays its launch again, and a launch plays out through a swarm's frames
    late.note(1, 540, 540, 20, 0, 270);
    expect(late.launch?.atMs).toBe(0);
    late.rest(100, true);
    expect(late.launch?.atMs).toBe(0);
    late.rest(HOUSE_LAUNCH.ms, true);
    expect(late.launch).toBeNull();
  });

  it("throws one 3 px ring in the wall colour that widens once from the ball to its reach and fades", () => {
    const h = { hair: 3, color: CLIP.bone };
    const { ctx, g, drawn } = recorder();
    const radii = [0, 100, 300, HOUSE_LAUNCH.ms - 1].map((ms) => drawHouseLaunch(g, 540, 540, 20, ms, 324, h));
    expect(radii[0]).toBe(20);
    for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeGreaterThan(radii[i - 1]);
    expect(radii[3]).toBeLessThanOrEqual(324);
    expect(radii[3]).toBeGreaterThan(323);
    expect(drawn.length).toBe(4);
    for (const d of drawn) expect([d.name, d.stroke, d.width]).toEqual(["stroke", CLIP.bone, 3]);
    for (let i = 1; i < drawn.length; i++) expect(drawn[i].alpha).toBeLessThan(drawn[i - 1].alpha);
    expect(drawn[3].alpha).toBeLessThan(0.01);
    expect(ctx.calls.filter((c) => c.name === "arc").map((c) => (c.args as number[]).slice(0, 2))).toEqual(Array(4).fill([540, 540]));
    for (const none of [drawHouseLaunch(g, 540, 540, 20, HOUSE_LAUNCH.ms, 324, h), drawHouseLaunch(g, 540, 540, 20, -1, 324, h), drawHouseLaunch(g, 540, 540, 20, 10, 20, h)]) expect(none).toBe(0);
    expect(drawn.length).toBe(4);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
  });
});

describe("the canvas' wiring (Canvas.tsx)", () => {
  const canvasSource = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Canvas.tsx"), "utf8");

  it("draws a lone ball's tail from its own way and a swarm's from the engine's points, in the house look only", () => {
    expect(canvasSource).toContain("if (balls.length === 1 && houseTail.count > 1) houseTail.draw(ctx, ball.radius, color, p.trailThickness);");
    expect(canvasSource).toContain("if (balls.length === 1 && !replay) houseTail.note(balls[0].id, balls[0].x, balls[0].y, balls[0].radius, tailMs, 0.25 * tailSide, houseTailReach(balls[0].radius, tailSide, tailRoom));");
    // (the room: the radius of the innermost ring that stands, so the tail does not wrap round the ring the ball is shut in)
    expect(canvasSource).toContain("const tailRoom = walls.length > 0 && houseNext < walls.length && !broken.has(houseNext) ? walls[houseNext].radius : Infinity;");
    expect(canvasSource).toContain("else houseTail.rest(tailMs, balls.length > 1);");
    const at = canvasSource.indexOf("houseTail.note(");
    expect(canvasSource.lastIndexOf("if (house) {", at)).toBeGreaterThan(canvasSource.lastIndexOf("// Balls", at)); // (inside the house look's block)
  });

  it("strikes the canvas' own walls with the run's start, close rings less, and never the idle stage", () => {
    // (a run that loops is struck at every seam as well: `houseSeamStart()` with the engine's seams, the run's start without)
    expect(canvasSource).toContain("const houseSeams = engine.getLoopSeams();");
    expect(canvasSource).toContain("const houseStruck = houseSeamStart(engine.getElapsedMs(), houseSeams?.lastMs, houseSeams?.nextMs, !!pIn.isStarted);");
    expect(canvasSource).toContain("for (let i = 1; i < rings.length && i < 64; i++) houseGap = Math.min(houseGap, Math.abs(rings[i].radius - rings[i - 1].radius) || Infinity);");
    expect(canvasSource).toContain("houseProps.wallThickness = houseStartWeight(clipLine(Math.min(sizeRef.current.width, sizeRef.current.height)), houseStruck, houseGap);");
  });

  it("keeps the launch's ring inside the picture and gives the head block the simulation clock for the counter's tick", () => {
    expect(canvasSource).toContain("drawHouseLaunch(ctx, launch.x, launch.y, launch.radius, tailMs - launch.atMs, houseRingReach(launch.x, launch.y, launch.radius, HOUSE_LAUNCH.reach * sq, cx, cy, houseLook), houseLook);");
    expect(canvasSource).toContain("labelsRef.current?.locale, engine.getElapsedMs());");
  });
});
