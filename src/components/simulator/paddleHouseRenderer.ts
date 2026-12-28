/*
 * --- plate-redesign --- Paddle Keep-Up in the house look (lib/clipLook.ts): the field a bone frame open at the bottom, the
 * platform a flat bone bar, the ground under it hatched (a ball that falls there is lost), a life a small square in the
 * ball's colour, and one trail: the canvas' own flat tail behind the ball. jdmRhythmRenderer.ts calls these in place of
 * its own drawing while the look is open (`houseFrame()`); the ball itself is the canvas' ball.
 *
 * What a thumb-scroller sees change: a wall or the ceiling that is hit swells and settles, a catch swells the platform
 * and throws one widening ring from where the ball met it while the head block's count ticks, and a miss throws the
 * ball's pieces up from the hatch and turns one life into a ghost outline. No glow, no tint, no number behind the play,
 * no word over the field.
 *
 * Draw only: everything is read from the mode's view and its simulation clock, and what looks random is hashed from the
 * miss's own number, so the live canvas, the fast export and the render queue draw the same frame.
 */
import { PD_ASPECT, PD_CEILING, PD_PLATFORM, PD_THICKNESS, type PaddleView } from "@/lib/physics/modes/paddle";
import { CLIP, CLIP_UNIT } from "@/lib/clipLook";
import { textFont } from "./clipType";
import { HOUSE_STRIKE, drawHouseStrike, houseSwell } from "./houseFeed";
import { HOUSE_PIECES_MS, HOUSE_WIDEN_MS, drawHousePieces, drawHouseWiden } from "./houseEvents";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseHatch, drawHouseLives } from "./sideHouse";

/** The stretch of the ceiling a hit swells, each way from the hit (field heights; the old look's flash is as long). */
export const PADDLE_HOUSE_CEILING = 0.12;
/**
 * How much thicker the platform is at a catch (a share of its thickness), settling in HOUSE_STRIKE.ms: a struck wall's
 * own swell (the catch is the mode's event, and at 390 px a platform a hair thicker did not read).
 */
export const PADDLE_HOUSE_CATCH = HOUSE_STRIKE.swell;
/** The ring a catch throws: how far it widens, in ball radii, and its weight in hairlines (Maze's exit ring is as heavy). */
export const PADDLE_HOUSE_RING = 7;
export const PADDLE_HOUSE_RING_WEIGHT = 1.6;
/** The pieces a missed ball throws up from the hatch. */
export const PADDLE_HOUSE_PIECES = 8;
/** A life's square at 1080, and the most lives the row shows. */
export const PADDLE_HOUSE_LIFE = 26;
export const PADDLE_HOUSE_LIVES = 10;

/** How far the point (x, y) (px) is from the nearest of the frame's two walls and its ceiling: a ring from it stays inside. */
export function paddleHouseRoom(view: Pick<PaddleView, "field">, x: number, y: number): number {
  const f = view.field;
  return Math.max(0, Math.min(x - f.left, f.left + PD_ASPECT * f.size - x, y - f.top - PD_CEILING * f.size));
}

/** World space, under the ball: the hatch under the platform, the frame, its struck stretches, the platform, a catch's ring and a miss's pieces. */
export function drawPaddleHouseWorld(ctx: CanvasRenderingContext2D, view: PaddleView, h: HouseFrame, ballColor: string): void {
  const f = view.field;
  const s = f.size;
  const X = (x: number) => f.left + x * s;
  const Y = (y: number) => f.top + y * s;
  const t = view.timeSec;
  const x0 = X(0);
  const x1 = X(PD_ASPECT);
  const yc = Y(PD_CEILING);
  const y1 = Y(1);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  // lost ground: the strip under the platform, hatched
  const ph = PD_THICKNESS * s;
  const lost = Y(PD_PLATFORM) + 2.4 * ph;
  if (y1 > lost) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, lost, x1 - x0, y1 - lost);
    ctx.clip();
    drawHouseHatch(ctx, x0, lost, x1 - x0, y1 - lost, h);
    ctx.restore();
  }
  // the frame: one bone line, open at the bottom (the run's start is on it: h.line)
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.beginPath();
  ctx.moveTo(x0, y1);
  ctx.lineTo(x0, yc);
  ctx.lineTo(x1, yc);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  // a wall or the ceiling that was just hit swells and settles
  const wallAge = 1000 * (t - view.lastWallSec);
  if (wallAge >= 0 && wallAge < HOUSE_STRIKE.ms) {
    const wx = view.lastWallSide > 0 ? x1 : x0;
    drawHouseStrike(ctx, wx, yc, wx, y1, wallAge, h);
  }
  const ceilAge = 1000 * (t - view.lastCeilingSec);
  if (ceilAge >= 0 && ceilAge < HOUSE_STRIKE.ms) drawHouseStrike(ctx, X(Math.max(0, view.lastCeilingX - PADDLE_HOUSE_CEILING)), yc, X(Math.min(PD_ASPECT, view.lastCeilingX + PADDLE_HOUSE_CEILING)), yc, ceilAge, h);
  // the platform: a flat bone bar, thicker for a moment at a catch
  const hitAge = 1000 * (t - view.lastHitSec);
  const caught = houseSwell(hitAge, HOUSE_STRIKE.ms);
  const pw = 2 * view.halfWidth * s;
  const px = X(view.px - view.halfWidth);
  const py = Y(PD_PLATFORM);
  ctx.fillStyle = h.color;
  ctx.fillRect(px, py, pw, ph * (1 + PADDLE_HOUSE_CATCH * caught));
  // (its middle, where a catch sends the ball straight up: a notch in the ground colour)
  ctx.fillStyle = h.ground;
  ctx.fillRect(X(view.px) - h.hair / 2, py + 0.45 * ph, h.hair, 0.55 * ph);
  // a catch: one ring from where the ball met the platform, kept inside the frame
  if (hitAge >= 0 && hitAge < HOUSE_WIDEN_MS && view.hits > 0) {
    const r = Math.max(1, view.r * s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, yc, x1 - x0, py - yc);
    ctx.clip();
    drawHouseWiden(ctx, X(view.lastHitX), py, hitAge, r, PADDLE_HOUSE_RING * r, h.color, PADDLE_HOUSE_RING_WEIGHT * h.hair);
    ctx.restore();
  }
  // a miss: the ball's pieces, thrown up from where it fell
  const missAge = 1000 * (t - view.lastMissSec);
  if (missAge >= 0 && missAge < HOUSE_PIECES_MS && view.misses > 0) {
    const r = Math.max(1, view.r * s);
    drawHousePieces(ctx, X(Math.max(0, Math.min(PD_ASPECT, view.lastMissX))), y1 - r, missAge, PADDLE_HOUSE_PIECES, view.misses, 7 * r, 1.1 * r, h.line, ballColor, -Math.PI / 2, 0.9 * Math.PI);
  }
  ctx.restore();
}

/**
 * Screen space, the band over the ceiling: the lives as squares from the frame's left edge (one for each miss still
 * allowed and one for the ball in play; a lost one a ghost outline), and `tag` (the controller's, on the live stage only)
 * as quiet words to its right edge. The count is the head block's counter.
 */
export function drawPaddleHouseBand(ctx: CanvasRenderingContext2D, view: PaddleView, h: HouseFrame, ballColor: string, tag: string): void {
  const f = view.field;
  const s = f.size;
  const u = h.side / CLIP_UNIT;
  const size = PADDLE_HOUSE_LIFE * u;
  const y = f.top + PD_CEILING * s - 1.3 * size - h.line;
  const lives = Math.min(PADDLE_HOUSE_LIVES, view.settings.misses + 1);
  const left = Math.max(0, Math.min(lives, view.settings.misses + 1 - view.misses));
  // (drawHouseLives centres its row: the row's middle, so that it starts at the frame's left edge)
  drawHouseLives(ctx, f.left + (1.45 * size * (lives - 1) + size) / 2, y, lives, left, size, ballColor, h);
  if (!tag) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.font = textFont(0.9 * size);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = CLIP.dim;
  ctx.fillText(tag, f.left + f.width, y);
  ctx.restore();
}
