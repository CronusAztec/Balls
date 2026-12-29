/*
 * --- plate-redesign --- The house look's feed strength: the flat means that make a clip hold a thumb at the size of a
 * phone's feed, for every mode drawn in the look (lib/clipLook.ts `houseLookDraws()`), not only the ring family.
 *
 * A clip in the look has no glow, blur, shake, lit floor or flash of the whole frame to move the eye, so what moves has to
 * be large and flat:
 *   - the start: as the run starts every line of the field is struck once, heavy for a moment and settling to its
 *     weight, so a clip opens on an event the size of the picture (`HOUSE_START`, `houseStart()`); a run that loops is
 *     struck the same way at every seam, the swell rising into it, so the last frame of a loop meets its first
 *     (`houseSeamStart()`);
 *   - the tail: a dart behind the disc, narrower than the ball at its head so the ball stays a disc, tapering to nothing,
 *     shorter the larger the ball and never longer than the room the ball is in (`drawHouseTail()`, `HouseTail`,
 *     `houseTailReach()`); a crowd has none (`HOUSE_CROWD_TAILS`);
 *   - the launch: a ball that enters alone throws one 3 px ring, so the first event of a clip is its first frame
 *     (`HouseTail.launch`, `drawHouseLaunch()`);
 *   - a hit: the struck stretch swells to a visibly heavier line for a few frames (`houseSwell()`, the one curve; a ring's
 *     stretch is ringHouseRenderer.ts `drawHouseHits()`, a straight wall's `drawHouseStrike()` here);
 *   - a moment of the whole ring (a quarter filled, a canvas full): the ring swells whole and throws one 3 px ring
 *     (`drawHouseRimPulse()`).
 *
 * Everything here is drawn at full strength in one colour: no gradient, no shadow. The times are simulation time, so the
 * live canvas, the fast export and the bot draw the same frames.
 */
import type { HouseFrame } from "./ringHouseRenderer";

const TWO_PI = Math.PI * 2;

/* ------------------------------------------------------------------ a swell */

/**
 * How much of its swell a struck thing still has `ageMs` after the hit, of a swell that lasts `lifeMs`: 1 at the hit,
 * easing to 0, and 0 before the hit and after its life. The one curve of every hit in the look.
 */
export function houseSwell(ageMs: number, lifeMs: number): number {
  if (!(ageMs >= 0) || !(lifeMs > 0) || ageMs >= lifeMs) return 0;
  const k = ageMs / lifeMs;
  return (1 - k) * (1 - k);
}

/** How long a struck straight stretch stays swollen (simulation ms), and how much thicker than the line it starts. */
export const HOUSE_STRIKE = { ms: 340, swell: 2.2 } as const;

/**
 * A straight wall, bar or floor from (`x0`, `y0`) to (`x1`, `y1`) struck `ageMs` ago: the stretch drawn over its line in
 * the full wall colour (or `color`), HOUSE_STRIKE.swell lines thicker at the hit and settling to the line. Draws nothing
 * before the hit or after HOUSE_STRIKE.ms. Returns the weight it drew (0: nothing).
 */
export function drawHouseStrike(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, ageMs: number, h: Pick<HouseFrame, "line" | "color">, color: string = h.color): number {
  const left = houseSwell(ageMs, HOUSE_STRIKE.ms);
  if (!(left > 0)) return 0;
  const width = h.line * (1 + HOUSE_STRIKE.swell * left);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.lineCap = "butt";
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
  return width;
}

/** A whole ring struck (a milestone, a fill): how long its one 3 px ring widens (simulation ms). */
export const HOUSE_PULSE_MS = 620;

/**
 * A ring that marks a moment of its own (Grow's quarter, Paint's milestone, a fill): the whole ring of `radius` round
 * (`cx`, `cy`) swells to `swell` lines thicker in the wall colour (or `color`) and settles in HOUSE_STRIKE.ms, and one 3 px
 * ring leaves it once, widening to `reach` px (the caller keeps it inside the picture) and fading, over HOUSE_PULSE_MS.
 * Draws nothing before the moment or after it. Returns the widening ring's radius (0: nothing drawn).
 */
export function drawHouseRimPulse(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, ageMs: number, reach: number, h: Pick<HouseFrame, "line" | "hair" | "color">, swell = 1.4, color: string = h.color): number {
  if (!(ageMs >= 0) || ageMs >= HOUSE_PULSE_MS || !(radius > 0)) return 0;
  const left = houseSwell(ageMs, HOUSE_STRIKE.ms);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  ctx.strokeStyle = color;
  if (left > 0) {
    ctx.globalAlpha = 1;
    ctx.lineWidth = h.line * (1 + Math.max(0, swell) * left);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TWO_PI);
    ctx.stroke();
  }
  const k = ageMs / HOUSE_PULSE_MS;
  const ease = 1 - (1 - k) * (1 - k) * (1 - k);
  const r = radius + Math.max(0, reach - radius) * ease;
  if (reach > radius) {
    ctx.globalAlpha = 0.8 * (1 - k);
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();
  return r;
}

/* ------------------------------------------------------------------ the start */

/**
 * The run's start: every line of the field is `swell` lines thicker for the first `hold` ms, then settles to its weight
 * in `ms` on the curve of every hit (simulation time). The field is struck as the ball is let go: line weight only, no
 * flash. The hold is there because nobody sees a clip's first fifth of a second: the eye lands, then the field lets go.
 * For `rest` ms more the start owns the field: a hit in that time swells the stretch it struck and rings no ring whole
 * (ringHouseRenderer.ts `houseRingsStruck()`), one event at a time. Rings that stand close are struck less: a ring is
 * never heavier than `room` of the gap to its neighbour (`houseStartWeight()`).
 */
export const HOUSE_START = { hold: 240, ms: 460, rest: 300, swell: 3, room: 0.6 } as const;

/** The start is over this long into the run (ms): from here on a hit rings its ring whole. */
export const HOUSE_START_MS = HOUSE_START.hold + HOUSE_START.ms + HOUSE_START.rest;

/** How much of the start's swell is left `elapsedMs` into a run that has started: 1 through the hold, 0 after it has settled and before the start. */
export function houseStart(elapsedMs: number, started = true): number {
  if (!started || !(elapsedMs >= 0)) return 0;
  return elapsedMs <= HOUSE_START.hold ? 1 : houseSwell(elapsedMs - HOUSE_START.hold, HOUSE_START.ms);
}

/**
 * The start of a run that loops (the engine's `getLoopSeams()`: its last seam and its next, simulation ms; -1: none or
 * not known). A seam is the run's start again, so it is struck as the start is, and the swell rises into it over
 * HOUSE_START.ms on the same curve it settles on: the frame before a seam is as heavy as the frame after it, and a clip
 * cut on its seam (lib/loop/loopContract.ts) loops without a jump in the field's weight. A run that does not loop:
 * `houseStart()`.
 */
export function houseSeamStart(elapsedMs: number, lastSeamMs = -1, nextSeamMs = -1, started = true): number {
  if (!started || !(elapsedMs >= 0)) return 0;
  const start = houseStart(lastSeamMs > 0 && elapsedMs >= lastSeamMs ? elapsedMs - lastSeamMs : elapsedMs);
  return nextSeamMs > elapsedMs ? Math.max(start, houseSwell(nextSeamMs - elapsedMs, HOUSE_START.ms)) : start;
}

/**
 * The weight of a line of `line` px with `start` (0 to 1, `houseStart()`) of the run's start left on it, among rings
 * `gap` px apart (Infinity: a line with no neighbour): HOUSE_START.swell lines heavier at most, and never more than
 * HOUSE_START.room of the gap, so rings that stand close stay apart.
 */
export function houseStartWeight(line: number, start: number, gap = Infinity): number {
  if (!(start > 0) || !(line > 0)) return line;
  const heavy = line * (1 + HOUSE_START.swell * Math.min(1, start));
  return gap > 0 && Number.isFinite(gap) ? Math.max(line, Math.min(heavy, HOUSE_START.room * gap)) : heavy;
}

/* ------------------------------------------------------------------ the tail */

/**
 * A lone ball's tail holds this much of its way (simulation ms), at most this many points, and no more of its way than
 * this share of the square's side: a fast ball's tail is a tail, not a hand that sweeps the picture.
 */
export const HOUSE_TAIL_MS = 560;
export const HOUSE_TAIL_POINTS = 96;
export const HOUSE_TAIL_REACH = 0.45;
/** The tail's width at the ball, as a share of the ball's: narrower than the disc, so the ball reads as a disc with a tail and not as a comet, a carrot or an arrowhead. */
export const HOUSE_TAIL_HEAD = 0.6;
/** The tail's taper: its width at `u` of its length is its width at the ball times `u` to this power (1: a straight dart). */
export const HOUSE_TAIL_TAPER = 1;
/**
 * A ball up to `small` of the square's side across has the whole tail; from there the tail shortens with the ball's size,
 * and a ball `big` of the side across or more has none: a large disc is the picture, not a thing with a beak.
 */
export const HOUSE_TAIL_BALL = { small: 0.04, big: 0.1 } as const;
/** More balls than this on a board or a belt (Multipliers, the Conveyor Belt) and none has a tail: a crowd is its discs. */
export const HOUSE_CROWD_TAILS = 4;

/** How much of a tail a ball of `ballRadius` keeps in a square of `side`: 1 for a small ball, 0 from HOUSE_TAIL_BALL.big on. */
export function houseTailShare(ballRadius: number, side: number): number {
  if (!(ballRadius > 0) || !(side > 0)) return 0;
  const across = (2 * ballRadius) / side;
  return Math.max(0, Math.min(1, (HOUSE_TAIL_BALL.big - across) / (HOUSE_TAIL_BALL.big - HOUSE_TAIL_BALL.small)));
}

/**
 * How long a ball's tail may be (px): HOUSE_TAIL_REACH of the square's side for a small ball, less the larger the ball
 * (`houseTailShare()`), and never more than `room`, the radius of the ring the ball is in, so a tail does not wrap round
 * the ring it is shut in.
 */
export function houseTailReach(ballRadius: number, side: number, room = Infinity): number {
  const reach = HOUSE_TAIL_REACH * side * houseTailShare(ballRadius, side);
  return room > 0 ? Math.min(reach, room) : reach;
}

/**
 * The first point a tail of `length` engine points is drawn from, for a ball of `ballRadius` in a square of `side`: 1,
 * the whole tail, for a small ball, later the larger the ball, `length` (nothing) from HOUSE_TAIL_BALL.big on.
 */
export function houseTailFrom(length: number, ballRadius: number, side: number): number {
  if (!(length > 1)) return 1;
  return Math.max(1, Math.min(length, length - Math.round((length - 1) * houseTailShare(ballRadius, side))));
}

/**
 * The tail's width `u` of the way from its old end (0) to the ball (1): HOUSE_TAIL_HEAD of the ball's width at the ball,
 * nothing at the old end. `thickness` is the visitor's trail thickness (0.8, the default, and above: the full width).
 */
export function houseTailWidth(u: number, ballRadius: number, thickness = 0.8): number {
  if (!(u > 0) || !(ballRadius > 0)) return 0;
  return 2 * ballRadius * HOUSE_TAIL_HEAD * Math.min(1, Math.max(0, thickness) / 0.8) * Math.pow(Math.min(1, u), HOUSE_TAIL_TAPER);
}

/* The picture's edge, for the frame being drawn: a ball that flies out of the square is not cut by it. */
let edgeLeft = -Infinity;
let edgeTop = -Infinity;
let edgeRight = Infinity;
let edgeBottom = Infinity;

/**
 * Sets the picture's edge for the frame (the world's px); called with nothing there is none. A vertical clip goes on above
 * and below the square, so a disc or a tail the square cut off stood there with a straight edge. In a mode whose balls
 * leave the ring the canvas sets it, and a disc narrows into the edge instead (`houseEdgeRoom()`).
 */
export function setHouseEdge(left = -Infinity, top = -Infinity, right = Infinity, bottom = Infinity): void {
  edgeLeft = left;
  edgeTop = top;
  edgeRight = right;
  edgeBottom = bottom;
}

/** The radius a flat body of `radius` at (`x`, `y`) is drawn with: its own, less from where it would touch the edge, 0 on it and past it. */
export function houseEdgeRoom(x: number, y: number, radius: number): number {
  return Math.max(0, Math.min(radius, x - edgeLeft, edgeRight - x, y - edgeTop, edgeBottom - y));
}

/**
 * A tail of `count` points, oldest first (`pointAt(i)`), in one flat colour: one shape with straight sides, growing from
 * nothing to HOUSE_TAIL_HEAD of the ball's width (`houseTailWidth()`), round where the way turns; the ball's own disc is
 * drawn over its head. The points from `from` on are drawn (ringHouseRenderer.ts `houseSwarmTailFrom()` shortens a
 * swarm's), and it narrows into the picture's edge (`houseEdgeRoom()`). Returns the stretches it is made of.
 */
export function drawHouseTail(ctx: CanvasRenderingContext2D, count: number, pointAt: (i: number) => { x: number; y: number }, ballRadius: number, color: string, thickness = 0.8, from = 1): number {
  const first = Math.max(1, Math.floor(from));
  if (!(count > first) || !(ballRadius > 0)) return 0;
  let drawn = 0;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  const span = count - first + 1;
  let was = 0; // (half the width at the stretch's old end)
  for (let i = first; i < count; i++) {
    const a = pointAt(i - 1);
    const b = pointAt(i);
    const half = houseEdgeRoom(b.x, b.y, Math.max(0.25, houseTailWidth((i - first + 1) / span, ballRadius, thickness) / 2));
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      // (its sides, and the joint at its new end, turn the same way round, so the one fill has no holes where they overlap)
      const nx = -dy / len;
      const ny = dx / len;
      ctx.moveTo(a.x - nx * was, a.y - ny * was);
      ctx.lineTo(b.x - nx * half, b.y - ny * half);
      ctx.lineTo(b.x + nx * half, b.y + ny * half);
      ctx.lineTo(a.x + nx * was, a.y + ny * was);
      ctx.closePath();
    }
    ctx.moveTo(b.x + half, b.y);
    ctx.arc(b.x, b.y, half, 0, TWO_PI);
    was = half;
    drawn++;
  }
  ctx.fill();
  ctx.restore();
  return drawn;
}

/** A launch's ring widens for this long (simulation ms), to this share of the square's side at most. */
export const HOUSE_LAUNCH = { ms: 520, reach: 0.3 } as const;

/**
 * A lone ball's way over the last HOUSE_TAIL_MS, for a tail longer than the engine's twenty points, and where and when
 * it entered. `note()` once a frame with the ball (its id, where it is drawn, the simulation time); a new id, a clock that
 * ran back or a leap of more than `leap` px starts the tail over, and the tail is at most `reach` px long
 * (HOUSE_TAIL_REACH of the square's side). A ball first seen as the run starts, or one that takes
 * the place of another (Accumulation's next ball), is a launch: `launch` holds it until its ring is over. A frame with no
 * lone ball calls `rest()`: the tail goes, a launch plays out; after a swarm (`crowd`) the one ball left is no launch.
 */
export class HouseTail {
  private readonly xs: number[] = [];
  private readonly ys: number[] = [];
  private readonly ms: number[] = [];
  private id = -1;
  private lastMs = -1;
  private crowd = false;
  /** The launch being shown: where, when and the ball's radius; null when there is none. */
  launch: { x: number; y: number; atMs: number; radius: number } | null = null;

  /** The points held, oldest first. */
  get count(): number {
    return this.ms.length;
  }

  readonly pointAt = (i: number): { x: number; y: number } => ({ x: this.xs[i], y: this.ys[i] });

  clear(): void {
    this.xs.length = this.ys.length = this.ms.length = 0;
    this.id = -1;
    this.lastMs = -1;
    this.crowd = false;
    this.launch = null;
  }

  /** A frame without a lone ball (none, or a swarm: `crowd`): no tail of this kind; a launch still plays to its end. */
  rest(nowMs: number, crowd = false): void {
    if (nowMs < this.lastMs) this.clear();
    if (crowd) this.crowd = true;
    this.xs.length = this.ys.length = this.ms.length = 0;
    this.id = -1;
    this.lastMs = nowMs;
    this.expire(nowMs);
  }

  note(id: number, x: number, y: number, radius: number, nowMs: number, leap: number, reach = Infinity): void {
    if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(nowMs))) return;
    const back = nowMs < this.lastMs;
    if (back) this.clear();
    const n = this.ms.length;
    const fresh = id !== this.id;
    const leapt = n > 0 && (x - this.xs[n - 1]) ** 2 + (y - this.ys[n - 1]) ** 2 > leap * leap;
    if (fresh || leapt) {
      // a launch: the run's first ball as the run starts, or a ball that takes another's place while the run is watched
      const first = this.lastMs < 0;
      if (fresh && (first ? nowMs <= 50 : !this.crowd)) this.launch = { x, y, atMs: nowMs, radius };
      this.crowd = false;
      this.xs.length = this.ys.length = this.ms.length = 0;
      this.id = id;
    }
    this.lastMs = nowMs;
    const m = this.ms.length;
    if (m === 0 || nowMs > this.ms[m - 1]) {
      this.xs.push(x);
      this.ys.push(y);
      this.ms.push(nowMs);
    } else {
      // (the same moment drawn again: a paused frame; the newest point follows the ball)
      this.xs[m - 1] = x;
      this.ys[m - 1] = y;
    }
    let old = 0;
    while (old < this.ms.length - 1 && (this.ms[old] < nowMs - HOUSE_TAIL_MS || this.ms.length - old > HOUSE_TAIL_POINTS)) old++;
    // (no longer than `reach`: measured back from the ball, the points past it go)
    let way = 0;
    for (let i = this.ms.length - 1; i > old; i--) {
      way += Math.hypot(this.xs[i] - this.xs[i - 1], this.ys[i] - this.ys[i - 1]);
      if (way > reach) {
        old = i;
        break;
      }
    }
    if (old > 0) {
      this.xs.splice(0, old);
      this.ys.splice(0, old);
      this.ms.splice(0, old);
    }
    this.expire(nowMs);
  }

  private expire(nowMs: number): void {
    if (this.launch && (nowMs < this.launch.atMs || nowMs - this.launch.atMs >= HOUSE_LAUNCH.ms)) this.launch = null;
  }

  /** The tail, in the ball's colour (`drawHouseTail()`). */
  draw(ctx: CanvasRenderingContext2D, ballRadius: number, color: string, thickness = 0.8): number {
    return drawHouseTail(ctx, this.ms.length, this.pointAt, ballRadius, color, thickness);
  }
}

/**
 * The launch: one 3 px ring in the wall colour that widens once from the ball, `ageMs` after it entered at (`x`, `y`), to
 * `reach` px (the caller keeps it inside the picture: ringHouseRenderer.ts `houseRingReach()`), and fades. Returns its
 * radius (0: nothing drawn).
 */
export function drawHouseLaunch(ctx: CanvasRenderingContext2D, x: number, y: number, ballRadius: number, ageMs: number, reach: number, h: Pick<HouseFrame, "hair" | "color">): number {
  if (!(ageMs >= 0) || ageMs >= HOUSE_LAUNCH.ms || !(reach > ballRadius)) return 0;
  const k = ageMs / HOUSE_LAUNCH.ms;
  const ease = 1 - (1 - k) * (1 - k) * (1 - k);
  const r = ballRadius + (reach - ballRadius) * ease;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.9 * (1 - k);
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TWO_PI);
  ctx.stroke();
  ctx.restore();
  return r;
}
