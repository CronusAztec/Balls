import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  HOUSE_NOTE_HOLD,
  HOUSE_NOTE_MS,
  HOUSE_NOTE_STEPS,
  HOUSE_NOTE_SWELL,
  HOUSE_PIECES_MS,
  HOUSE_WIDEN_MS,
  drawHouseDisc,
  drawHousePieces,
  drawHouseTaper,
  drawHouseWiden,
  houseHash,
  houseNoteColor,
  houseNoteShare,
  housePiece,
  housePlayed,
  houseSettle,
  houseStruck,
  houseSwell,
  houseWiden,
  pitchShare,
} from "@/components/simulator/houseEvents";
import { CLIP, clipMix, clipRamp } from "@/lib/clipLook";
import { fakeCanvas } from "./fakeCanvas";

/*
 * --- plate-redesign --- The note as an event in the house look (components/simulator/houseEvents.ts): what a struck peg,
 * pad, key, arc or ring does in the music modes. A struck thing lights in the ramp by its pitch at full strength, swells
 * and settles; what it throws is one flat ring that widens once, or a few flat pieces. Pure: an age on the simulation
 * clock and the thing's own index, never a clock or a random number of its own.
 */

const source = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/houseEvents.ts"), "utf8");
const HEX = /^#[0-9a-f]{6}$/;

describe("a struck thing", () => {
  it("is at full strength the moment it is struck and settles to nothing, with no life before the strike or after", () => {
    expect(houseStruck(0)).toBe(1);
    expect(houseStruck(HOUSE_NOTE_MS / 2)).toBeCloseTo(0.25, 9);
    expect(houseStruck(HOUSE_NOTE_MS)).toBe(0);
    expect(houseStruck(-1)).toBe(0);
    expect(houseStruck(Number.NaN)).toBe(0);
    expect(houseStruck(Infinity)).toBe(0);
    expect(houseStruck(10, 0)).toBe(0);
    expect(houseStruck(100, 400)).toBeCloseTo(0.5625, 9);
    let last = 2;
    for (let ms = 0; ms <= HOUSE_NOTE_MS; ms += 20) {
      const now = houseStruck(ms);
      expect(now).toBeLessThan(last);
      last = now;
    }
  });

  it("keeps its note's whole colour for the first part of its settling, then eases back to what it was", () => {
    expect(HOUSE_NOTE_HOLD).toBeGreaterThan(0.25);
    expect(HOUSE_NOTE_HOLD).toBeLessThan(0.6);
    for (let ms = 0; ms <= HOUSE_NOTE_HOLD * HOUSE_NOTE_MS; ms += 10) expect(houseNoteShare(houseStruck(ms)), String(ms)).toBe(1);
    const later = houseNoteShare(houseStruck(0.8 * HOUSE_NOTE_MS));
    expect(later).toBeGreaterThan(0);
    expect(later).toBeLessThan(0.5);
    expect(houseNoteShare(0)).toBe(0);
    expect(houseNoteShare(-1)).toBe(0);
    // the colour: the note's own at the strike, the thing's own once settled, a kept mix of the two between
    const note = houseNoteColor(0);
    expect(houseSettle(note, CLIP.bone, 1)).toBe(note);
    expect(houseSettle(note, CLIP.bone, houseStruck(0.3 * HOUSE_NOTE_MS))).toBe(note);
    expect(houseSettle(note, CLIP.bone, 0)).toBe(CLIP.bone);
    const half = houseSettle(note, CLIP.bone, houseStruck(0.8 * HOUSE_NOTE_MS));
    expect(half).toMatch(HEX);
    expect([note, CLIP.bone]).not.toContain(half);
    expect(houseSettle(note, CLIP.bone, houseStruck(0.8 * HOUSE_NOTE_MS))).toBe(half);
  });

  it("swells at the strike and is its own size once settled", () => {
    expect(houseSwell(1)).toBe(1 + HOUSE_NOTE_SWELL);
    expect(houseSwell(0)).toBe(1);
    expect(houseSwell(0.5, 0.2)).toBeCloseTo(1.1, 9);
    expect(houseSwell(7, 0.2)).toBeCloseTo(1.2, 9);
    expect(houseSwell(-3, 0.2)).toBe(1);
  });
});

describe("a note's colour", () => {
  it("is the ramp by pitch: vermilion the lowest, amber the middle, bone the highest", () => {
    expect(houseNoteColor(0)).toBe(CLIP.vermilion);
    expect(houseNoteColor(0.5)).toBe(CLIP.amber);
    expect(houseNoteColor(1)).toBe(CLIP.bone);
    expect(houseNoteColor(-4)).toBe(CLIP.vermilion);
    expect(houseNoteColor(9)).toBe(CLIP.bone);
    expect(houseNoteColor(Number.NaN)).toBe(CLIP.amber);
    for (let step = 0; step <= HOUSE_NOTE_STEPS; step++) expect(houseNoteColor(step / HOUSE_NOTE_STEPS), String(step)).toBe(clipRamp(step / HOUSE_NOTE_STEPS));
    // a share between two steps takes the nearer one: a frame builds no colour of its own
    expect(houseNoteColor(0.26)).toBe(houseNoteColor(6 / HOUSE_NOTE_STEPS));
    expect(new Set(Array.from({ length: 200 }, (_, i) => houseNoteColor(i / 199))).size).toBe(HOUSE_NOTE_STEPS + 1);
  });

  it("places a pitch between the lowest and the highest by ear, an octave each the same share", () => {
    expect(pitchShare(220, 220, 880)).toBe(0);
    expect(pitchShare(440, 220, 880)).toBeCloseTo(0.5, 9);
    expect(pitchShare(880, 220, 880)).toBe(1);
    expect(pitchShare(100, 220, 880)).toBe(0);
    expect(pitchShare(5000, 220, 880)).toBe(1);
    // one pitch only, or no pitch: the middle of the ramp
    expect(pitchShare(440, 440, 440)).toBe(0.5);
    expect(pitchShare(0, 220, 880)).toBe(0.5);
    expect(pitchShare(Number.NaN, 220, 880)).toBe(0.5);
  });

  it("rests, once played, in its own colour part of the way to the ground", () => {
    expect(housePlayed(CLIP.vermilion, CLIP.ground, 0)).toBe(CLIP.vermilion);
    expect(housePlayed(CLIP.vermilion, CLIP.ground, 1)).toBe(CLIP.ground);
    expect(housePlayed(CLIP.vermilion, CLIP.ground, 0.5)).toBe(clipMix(CLIP.vermilion, CLIP.ground, 0.5));
    expect(housePlayed(CLIP.amber)).toMatch(HEX);
    expect([CLIP.amber, CLIP.ground]).not.toContain(housePlayed(CLIP.amber));
  });
});

describe("what a note throws", () => {
  it("is one ring that widens once, fast and then slow, and fades as it goes", () => {
    expect(houseWiden(0, 10, 110)).toEqual({ r: 10, alpha: 1 });
    const mid = houseWiden(HOUSE_WIDEN_MS / 2, 10, 110)!;
    expect(mid.r).toBeCloseTo(10 + 100 * 0.875, 9);
    expect(mid.alpha).toBeCloseTo(0.25, 9);
    expect(houseWiden(HOUSE_WIDEN_MS, 10, 110)).toBeNull();
    expect(houseWiden(-1, 10, 110)).toBeNull();
    expect(houseWiden(Number.NaN, 10, 110)).toBeNull();
    expect(houseWiden(5, 10, 110, 0)).toBeNull();
    const { ctx } = fakeCanvas(400, 400);
    const g = ctx as unknown as CanvasRenderingContext2D;
    let width = 0;
    let stroke: unknown = "";
    const logged = ctx.stroke as () => void;
    ctx.stroke = () => {
      width = ctx.lineWidth;
      stroke = ctx.strokeStyle;
      logged();
    };
    expect(drawHouseWiden(g, 200, 200, 100, 10, 110, CLIP.amber, 3)).toBe(true);
    expect([width, stroke]).toEqual([3, CLIP.amber]);
    expect(ctx.calls.filter((c) => c.name === "arc").length).toBe(1);
    expect(ctx.calls.filter((c) => c.name === "save").length).toBe(ctx.calls.filter((c) => c.name === "restore").length);
    expect(ctx.shadowBlur).toBe(0);
    ctx.calls.length = 0;
    expect(drawHouseWiden(g, 200, 200, HOUSE_WIDEN_MS, 10, 110, CLIP.amber, 3)).toBe(false);
    expect(drawHouseWiden(g, 200, 200, -5, 10, 110, CLIP.amber, 3)).toBe(false);
    expect(ctx.calls.length).toBe(0);
  });

  it("or a few flat pieces: the same pieces for the same event, each on its own way, all inside their reach", () => {
    for (let i = 0; i < 9; i++) {
      const a = housePiece(i, 9, 41, 200, 60)!;
      expect(housePiece(i, 9, 41, 200, 60)).toEqual(a);
      expect(Math.hypot(a.dx, a.dy)).toBeLessThanOrEqual(60 + 1e-9);
      expect(a.alpha).toBeGreaterThan(0);
      expect(a.alpha).toBeLessThanOrEqual(1);
    }
    // they leave the point, never jump: nothing at the strike, more later
    expect(Math.hypot(housePiece(2, 9, 41, 0, 60)!.dx, housePiece(2, 9, 41, 0, 60)!.dy)).toBe(0);
    expect(Math.hypot(housePiece(2, 9, 41, 300, 60)!.dx, housePiece(2, 9, 41, 300, 60)!.dy)).toBeGreaterThan(Math.hypot(housePiece(2, 9, 41, 100, 60)!.dx, housePiece(2, 9, 41, 100, 60)!.dy));
    expect(housePiece(0, 9, 41, HOUSE_PIECES_MS, 60)).toBeNull();
    expect(housePiece(0, 9, 41, -1, 60)).toBeNull();
    expect(housePiece(0, 0, 41, 10, 60)).toBeNull();
    // a whole turn: the pieces go every way round
    const angles = Array.from({ length: 8 }, (_, i) => {
      const p = housePiece(i, 8, 5, 300, 60)!;
      return (Math.atan2(p.dy, p.dx) + 2 * Math.PI) % (2 * Math.PI);
    });
    for (let q = 0; q < 4; q++) expect(angles.some((a) => a >= (q * Math.PI) / 2 && a < ((q + 1) * Math.PI) / 2), String(q)).toBe(true);
    // a fan about an aim: every piece on its side (upwards here: no piece below the point)
    for (let i = 0; i < 6; i++) expect(housePiece(i, 6, 5, 300, 60, -Math.PI / 2, Math.PI * 0.8)!.dy, String(i)).toBeLessThan(0);
    // another event throws other pieces
    expect(housePiece(1, 8, 5, 300, 60)).not.toEqual(housePiece(1, 8, 6, 300, 60));
  });

  it("draws those pieces as short stubs of one flat line, and nothing once they have flown", () => {
    const { ctx } = fakeCanvas(400, 400);
    const g = ctx as unknown as CanvasRenderingContext2D;
    drawHousePieces(g, 200, 200, 120, 7, 3, 80, 12, 3, CLIP.vermilion);
    expect(ctx.calls.filter((c) => c.name === "stroke").length).toBe(7);
    expect(ctx.calls.filter((c) => c.name === "fill").length).toBe(0);
    for (let i = 0; i < ctx.calls.length; i++) {
      if (ctx.calls[i].name !== "lineTo") continue;
      const [x1, y1] = ctx.calls[i - 1].args as number[];
      const [x2, y2] = ctx.calls[i].args as number[];
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(12, 6);
    }
    expect([ctx.strokeStyle, ctx.lineWidth, ctx.lineCap, ctx.shadowBlur]).toEqual([CLIP.vermilion, 3, "butt", 0]);
    ctx.calls.length = 0;
    drawHousePieces(g, 200, 200, HOUSE_PIECES_MS, 7, 3, 80, 12, 3, CLIP.vermilion);
    drawHousePieces(g, 200, 200, -1, 7, 3, 80, 12, 3, CLIP.vermilion);
    expect(ctx.calls.length).toBe(0);
  });

  it("draws a trail as one flat taper: as wide as the ball at its newest point, a point at its oldest", () => {
    const { ctx } = fakeCanvas(400, 400);
    const g = ctx as unknown as CanvasRenderingContext2D;
    drawHouseTaper(g, [100, 100, 100, 100], [100, 80, 60, 40], 4, 9, CLIP.vermilion);
    expect(ctx.calls.filter((c) => c.name === "fill").length).toBe(1);
    expect(ctx.calls.filter((c) => c.name === "stroke").length).toBe(0);
    const points = ctx.calls.filter((c) => c.name === "moveTo" || c.name === "lineTo").map((c) => c.args as number[]);
    expect(points.length).toBe(8);
    // at the newest point the two sides stand a ball's width apart, at the oldest they meet
    expect(Math.hypot(points[0][0] - points[7][0], points[0][1] - points[7][1])).toBeCloseTo(18, 9);
    expect(Math.hypot(points[3][0] - points[4][0], points[3][1] - points[4][1])).toBeCloseTo(0, 9);
    for (const [x, y] of points) {
      expect(Math.abs(x - 100)).toBeLessThanOrEqual(9 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(40);
      expect(y).toBeLessThanOrEqual(100);
    }
    expect([ctx.fillStyle, ctx.shadowBlur]).toEqual([CLIP.vermilion, 0]);
    ctx.calls.length = 0;
    drawHouseTaper(g, [100], [100], 1, 9, CLIP.vermilion);
    drawHouseTaper(g, [100, 100], [100, 80], 2, 0, CLIP.vermilion);
    expect(ctx.calls.length).toBe(0);
  });

  it("draws a ball, a marble or a peg as one flat disc", () => {
    const { ctx } = fakeCanvas(400, 400);
    const g = ctx as unknown as CanvasRenderingContext2D;
    drawHouseDisc(g, 50, 60, 9, CLIP.bone);
    expect(ctx.calls.map((c) => c.name)).toEqual(["beginPath", "arc", "fill"]);
    expect(ctx.calls[1].args.slice(0, 3)).toEqual([50, 60, 9]);
    expect(ctx.fillStyle).toBe(CLIP.bone);
    ctx.calls.length = 0;
    drawHouseDisc(g, 50, 60, 0, CLIP.bone);
    drawHouseDisc(g, 50, 60, Number.NaN, CLIP.bone);
    expect(ctx.calls.length).toBe(0);
  });
});

describe("the file itself", () => {
  it("takes every random-looking choice from the event's own numbers", () => {
    const seen = new Set<number>();
    for (let a = 0; a < 40; a++) {
      for (let b = 0; b < 5; b++) {
        const v = houseHash(a, b);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
        expect(houseHash(a, b)).toBe(v);
        seen.add(v);
      }
    }
    expect(seen.size).toBeGreaterThan(190);
    for (const banned of ["Math.random", "Date.now", "performance.now", "new Date"]) expect(source, banned).not.toContain(banned);
  });

  it("has nothing that glows: no shadow, no gradient, no light added, and no colour outside the look's", () => {
    for (const banned of ["shadowBlur", "shadowColor", "createRadialGradient", "createLinearGradient", '"lighter"', '"screen"', "filter"]) expect(source, banned).not.toContain(banned);
    expect(source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(source).not.toMatch(/\b(?:rgba?|hsla?)\(/);
  });
});
