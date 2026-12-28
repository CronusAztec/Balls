/*
 * --- plate-redesign --- Capture the Flag in the house look (lib/clipLook.ts; the target is drawn in the spec's clip.html):
 * vermilion against cobalt, each on its own half, the half a flat step of the ground toward its side's colour; the field
 * one bone line, the middle a dotted hairline, a base an outline in its side's colour, a flag a bone pole with a pennant
 * (drawn, never an emoji), every square a flat tile. arenaRenderer.ts calls these in place of its own drawing while the
 * look is open (`houseFrame()`).
 *
 * What a thumb-scroller sees change: a wall that is hit swells and settles, a square that is hit swells and settles, a
 * carrier flies the flag it took with a tail behind it, the base it left stands dimmer and empty, and a capture throws
 * one widening ring from the scorer's base while its half steps brighter and settles and the head block's score ticks.
 * The winner's half stays brighter and the other one returns to the ground. No glow, no confetti, no word over the field.
 *
 * Draw only: everything is read from the mode's view and its simulation clock, so the live canvas, the fast export and
 * the render queue draw the same frame.
 */
import { WALL_BOTTOM, WALL_LEFT, WALL_RIGHT, WALL_TOP, type ArenaView } from "@/lib/physics/modes/arenaGames";
import type { Ball } from "@/lib/physics/types";
import { CLIP, CLIP_UNIT, clipMix } from "@/lib/clipLook";
import { clipFont, fillTabular, textFont } from "./clipType";
import { drawHouseStrike, drawHouseTail } from "./houseFeed";
import { HOUSE_WIDEN_MS, drawHouseWiden, houseStruck } from "./houseEvents";
import type { HouseFrame } from "./ringHouseRenderer";

/** How far a half is mixed from the ground toward its side's colour: while the game runs, at a capture's first frame, and the winner's at the end. */
export const CTF_HOUSE_HALF = { rest: 0.12, capture: 0.3, won: 0.24 } as const;
/** A capture lies on the scorer's half and base for this long (simulation ms). */
export const CTF_HOUSE_CAPTURE_MS = 700;
/** The dotted middle line at 1080: its dash and its gap (its weight is the look's hairline). */
export const CTF_HOUSE_MIDDLE = { dash: 4, gap: 14 } as const;
/** A flag's pole as a share of its base's half width, and the flag a carrier flies as a multiple of its half size. */
export const CTF_HOUSE_FLAG = { base: 0.95, carried: 2.6 } as const;
/** A hit square swells for this long (simulation ms), by this share of its size (as in the battle: battleHouseRenderer.ts). */
export const CTF_HOUSE_HIT_MS = 220;
export const CTF_HOUSE_HIT_SWELL = 0.3;
/** The points of its way a square's tail keeps: every square's, and a carrier's. */
export const CTF_HOUSE_TAIL = { square: 8, carrier: 20 } as const;
/** The band over the field at 1080: its words and the squares beside the names. */
export const CTF_HOUSE_BAND = { words: 30, square: 20 } as const;

export interface CtfHouseOptions {
  showTrails: boolean;
  trailThickness: number;
  /** A roster's names under its squares ("" for none). */
  nameOf: ((team: number) => string) | null;
}

/** The colour of a half: the ground a step toward its side's colour (`share` of the way). */
export function ctfHouseHalf(ground: string, color: string, share: number): string {
  return clipMix(ground, color, share);
}

/** How far the half of `team` is mixed at this frame: the rest tint, a capture's step settling on it, and the ending. */
export function ctfHouseHalfShare(view: Pick<ArenaView, "finished" | "winner" | "lastCaptureTeam" | "lastCaptureMs" | "timeMs">, team: number): number {
  if (view.finished) return view.winner < 0 ? CTF_HOUSE_HALF.rest : view.winner === team ? CTF_HOUSE_HALF.won : 0;
  const struck = view.lastCaptureTeam === team ? houseStruck(view.timeMs - view.lastCaptureMs, CTF_HOUSE_CAPTURE_MS) : 0;
  return CTF_HOUSE_HALF.rest + (CTF_HOUSE_HALF.capture - CTF_HOUSE_HALF.rest) * struck;
}

/**
 * A flag standing at (`x`, `y`) (the foot of its pole), `size` tall: the pole a bone line, the cloth a pennant in its
 * side's colour from the pole's top. Flat, and still: nothing waves on a clock of its own.
 */
export function drawCtfHouseFlag(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, h: Pick<HouseFrame, "hair" | "color">, pole: string = h.color): void {
  if (!(size > 0)) return;
  const top = y - size;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + 0.57 * size, top + 0.205 * size);
  ctx.lineTo(x, top + 0.41 * size);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pole;
  ctx.lineWidth = Math.max(h.hair, 0.045 * size);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, top);
  ctx.stroke();
  ctx.restore();
}

/** World space, under the squares: the halves, the field, the middle, the struck walls, the bases, the flags not carried and a capture's ring. */
export function drawCtfHouseStage(ctx: CanvasRenderingContext2D, view: ArenaView, h: HouseFrame, colorOf: (team: number) => string): void {
  const f = view.field;
  if (!f) return;
  const now = view.timeMs;
  const u = h.side / CLIP_UNIT;
  const x0 = f.cx - f.halfW;
  const y0 = f.cy - f.halfH;
  const x1 = f.cx + f.halfW;
  const y1 = f.cy + f.halfH;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  // the halves: each side's own ground
  for (let team = 0; team < 2; team++) {
    const share = ctfHouseHalfShare(view, team);
    if (!(share > 0)) continue;
    ctx.fillStyle = ctfHouseHalf(h.ground, colorOf(team), share);
    ctx.fillRect(team === 0 ? x0 : f.cx, y0, f.halfW, 2 * f.halfH);
  }
  // the middle: a dotted hairline
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.hair;
  ctx.setLineDash([CTF_HOUSE_MIDDLE.dash * u, CTF_HOUSE_MIDDLE.gap * u]);
  ctx.beginPath();
  ctx.moveTo(f.cx, y0);
  ctx.lineTo(f.cx, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  // the bases: an outline in the side's colour (dimmer while its flag is away; heavier for a moment when it scores)
  for (let team = 0; team < view.bases.length; team++) {
    const b = view.bases[team];
    const color = colorOf(team);
    const away = !view.finished && !!view.flags[team] && view.flags[team].state !== "base";
    const scored = view.lastCaptureTeam === team ? houseStruck(now - view.lastCaptureMs, CTF_HOUSE_CAPTURE_MS) : 0;
    ctx.strokeStyle = away ? clipMix(color, h.ground, 0.5) : color;
    ctx.lineWidth = h.hair * (1 + 2 * scored);
    ctx.strokeRect(b.x - b.hw, b.y - b.hh, 2 * b.hw, 2 * b.hh);
  }
  // the field: one bone line (the run's start is on it: h.line), and a wall that was just hit swells and settles
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.strokeRect(x0, y0, 2 * f.halfW, 2 * f.halfH);
  for (let w = 0; w < 4; w++) {
    const age = now - view.wallHitMs[w];
    if (w === WALL_TOP) drawHouseStrike(ctx, x0, y0, x1, y0, age, h);
    else if (w === WALL_RIGHT) drawHouseStrike(ctx, x1, y0, x1, y1, age, h);
    else if (w === WALL_BOTTOM) drawHouseStrike(ctx, x0, y1, x1, y1, age, h);
    else if (w === WALL_LEFT) drawHouseStrike(ctx, x0, y0, x0, y1, age, h);
  }
  // the flags that stand or lie: at home, or where a carrier lost one
  for (let team = 0; team < view.flags.length; team++) {
    const flag = view.flags[team];
    const base = view.bases[team];
    if (!flag || !base) continue;
    const size = CTF_HOUSE_FLAG.base * base.hw;
    if (flag.state === "carried") {
      // (its pole waits at home, without its cloth)
      ctx.strokeStyle = CLIP.ghost;
      ctx.lineWidth = Math.max(h.hair, 0.045 * size);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y + 0.5 * size);
      ctx.lineTo(base.x, base.y - 0.5 * size);
      ctx.stroke();
      continue;
    }
    drawCtfHouseFlag(ctx, flag.x, flag.y + 0.5 * size, size, colorOf(team), h);
  }
  // a capture: one ring widening from the scorer's base, kept inside the field
  if (view.lastCaptureTeam >= 0 && view.bases[view.lastCaptureTeam]) {
    const age = now - view.lastCaptureMs;
    if (age >= 0 && age < HOUSE_WIDEN_MS) {
      const b = view.bases[view.lastCaptureTeam];
      const room = Math.min(b.x - x0, x1 - b.x, b.y - y0, y1 - b.y) - h.line;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, 2 * f.halfW, 2 * f.halfH);
      ctx.clip();
      drawHouseWiden(ctx, b.x, b.y, age, b.hw, Math.max(1.4 * b.hw, Math.min(4 * b.hw, room + 2.5 * b.hw)), h.color, h.hair);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** World space, in place of the balls: every square a flat tile with its tail, a carrier with the flag it took. Returns the squares drawn. */
export function drawCtfHouseBodies(ctx: CanvasRenderingContext2D, balls: readonly Ball[], view: ArenaView, h: HouseFrame, colorOf: (team: number) => string, o: CtfHouseOptions): number {
  const now = view.timeMs;
  const first = view.firstId;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineJoin = "miter";
  let drawn = 0;
  // the tails first, so no tail crosses a tile
  if (o.showTrails && !view.finished) {
    for (const ball of balls) {
      const k = ball.id - first;
      if (k < 0 || k >= view.count || !view.alive[k]) continue;
      const len = ball.trail.length;
      if (len < 3) continue;
      const carrier = view.carrying[k] >= 0;
      drawHouseTail(ctx, len, (n) => ball.trail[(ball.trailIndex + n) % len], ball.radius, colorOf(view.team[k]), (o.trailThickness || 0.8) * (carrier ? 1.25 : 0.8), Math.max(1, len - (carrier ? CTF_HOUSE_TAIL.carrier : CTF_HOUSE_TAIL.square)));
    }
  }
  for (const ball of balls) {
    const k = ball.id - first;
    if (k < 0 || k >= view.count || !view.alive[k]) continue;
    drawn++;
    const team = view.team[k];
    const color = colorOf(team);
    const half = ball.radius;
    const x = ball.x;
    const y = ball.y;
    // the tile: its colour; a hit swells it for a moment (a size, not a flash)
    const hitAge = now - view.hitMs[k];
    const hit = hitAge >= 0 && hitAge < CTF_HOUSE_HIT_MS ? 1 - hitAge / CTF_HOUSE_HIT_MS : 0;
    const big = half * (1 + CTF_HOUSE_HIT_SWELL * hit * hit);
    // (a line of the ground round the tile keeps it apart from a tile, a tail or a half of its own colour)
    const rim = Math.max(1, 0.5 * h.hair);
    ctx.fillStyle = h.ground;
    ctx.fillRect(x - big - rim, y - big - rim, 2 * (big + rim), 2 * (big + rim));
    ctx.fillStyle = color;
    ctx.fillRect(x - big, y - big, 2 * big, 2 * big);
    // a carrier flies the flag it took, from the tile's top
    if (view.carrying[k] >= 0) drawCtfHouseFlag(ctx, x, y - half, CTF_HOUSE_FLAG.carried * half, colorOf(view.carrying[k]), h);
    const name = o.nameOf ? o.nameOf(team) : "";
    if (name) {
      const fs = Math.max(9, 0.5 * half);
      ctx.font = textFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = CLIP.dim;
      ctx.fillText(name, x, y + half + 0.2 * fs);
    }
  }
  ctx.restore();
  return drawn;
}

/**
 * Screen space, the band over the field: the left side's square and name from the field's left edge, the right side's to
 * its right edge, and the time left between them in the quiet colour. The score itself is the head block's counter.
 */
export function drawCtfHouseBand(ctx: CanvasRenderingContext2D, view: ArenaView, h: HouseFrame, colorOf: (team: number) => string, nameOf: (team: number) => string, clock: string): void {
  const f = view.field;
  if (!f) return;
  const u = h.side / CLIP_UNIT;
  const x0 = f.cx - f.halfW;
  const x1 = f.cx + f.halfW;
  let fs = CTF_HOUSE_BAND.words * u;
  const base = f.cy - f.halfH - 0.9 * fs;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.textBaseline = "alphabetic";
  // the words, shrunk together when two long names do not fit the field's width
  const widthAt = (size: number) => {
    ctx.font = textFont(size);
    let sum = 2 * ((CTF_HOUSE_BAND.square / CTF_HOUSE_BAND.words) * size + 0.3 * size) + ctx.measureText(nameOf(0)).width + ctx.measureText(nameOf(1)).width;
    ctx.font = clipFont(size, 500);
    sum += ctx.measureText(clock).width + 1.6 * size;
    return sum;
  };
  const full = widthAt(fs);
  if (full > 2 * f.halfW) fs *= (2 * f.halfW) / full;
  const s = (CTF_HOUSE_BAND.square / CTF_HOUSE_BAND.words) * fs;
  ctx.font = textFont(fs);
  ctx.fillStyle = colorOf(0);
  ctx.fillRect(x0, base - s + 0.06 * fs, s, s);
  ctx.fillStyle = colorOf(1);
  ctx.fillRect(x1 - s, base - s + 0.06 * fs, s, s);
  ctx.fillStyle = h.color;
  ctx.textAlign = "left";
  ctx.fillText(nameOf(0), x0 + s + 0.3 * fs, base);
  ctx.textAlign = "right";
  ctx.fillText(nameOf(1), x1 - s - 0.3 * fs, base);
  if (clock) {
    ctx.font = clipFont(fs, 500);
    ctx.fillStyle = CLIP.dim;
    fillTabular(ctx, clock, f.cx, base, "center");
  }
  ctx.restore();
}
