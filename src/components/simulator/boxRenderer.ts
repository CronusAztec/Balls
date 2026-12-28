import { BOX_CORNER_BL, BOX_CORNER_BR, BOX_CORNER_TL, BOX_CORNER_TR, BOX_PULSES, BOX_WALL_BOTTOM, BOX_WALL_LEFT, BOX_WALL_RIGHT, BOX_WALL_TOP, shapeHalfHeight, shapeHalfWidth, type BoxShape, type BoxView } from "@/lib/physics/modes/box";
import type { Ball } from "@/lib/physics/types";
// --- plate-redesign --- the house look (lib/clipLook.ts): the frame's look, the shared type and the flat events
import { CLIP, clipSetColor } from "@/lib/clipLook";
import { clipFont, fillTabular, textFont } from "./clipType";
import { HOUSE_PULSE_MS, HOUSE_STRIKE, drawHouseStrike, drawHouseTail, houseSwell, houseTailFrom } from "./houseFeed";
import { drawHousePieces, houseSettle, houseStruck, houseWiden } from "./houseEvents";
import { houseFrame, type HouseFrame } from "./ringHouseRenderer";

/**
 * Canvas drawing of the Bouncing Shapes mode (lib/physics/modes/box.ts): the box with a glow on the wall
 * that was hit last, the shapes – axis-aligned squares, circles or a stylised DVD-style plate (a rounded
 * rectangle with a disc motif; no trademark artwork) – with their countdown numbers, hit flash, growth and
 * cycling colours, and the full-screen flash of a corner accent. Called from Canvas.tsx inside the camera
 * transform (arena, shapes) and outside it (the flash); it allocates nothing per frame beyond the fill
 * strings, so twelve shapes at 1080×1920 stay well inside the frame budget.
 *
 * --- box-finale --- (Lane E, E4) What a stranger reads on a phone: the countdown digits half as big again, a pulse of the
 * shape's colour at the very spot of the wall it hit (`BoxView.pulse*`), the corner a shape on its way to its final corner is
 * aimed at lighting up as its last counts run out, and a shape that reaches 0 popping into confetti of its colour instead of
 * staying on as a dim ghost. All of it from the simulation's own ticks and the shape's id (`burstHash()`), so a frame is the
 * same live, in the fast export and in the Windows app's render queue.
 *
 * --- box-digits --- (round two, B8) The shapes pass through each other by design, so a shape drawn later covered the countdown
 * digits of one under it (5 of 12 frames of a first visit hid a number). The digits are drawn in a pass of their own over every
 * shape, each outlined in its own shape's colour (on its own body the outline does not show; over another shape or the dark
 * floor it is the number's own patch of colour), and a number whose digits would land on another number's is moved clear of it
 * (`placeBoxDigits()`): above or below, whichever side its own shape is on, inside the box.
 * (B-g4 review) The shape drawn on top keeps its own number on its body (the numbers are placed from it down: a covered
 * shape's number moves, never the visible one's), a number moves past the whole cluster in its way until nothing is (two
 * passes could leave a third on another: "3" over "12"), with the other side and then sideways when one side leaves the box,
 * and past BOX_DIGITS_PLACED numbers they stay on their shapes (the work grows with the square of their count).
 */

export interface BoxRenderOptions {
  /** Colour of wall `index` (BOX_WALL_*), optionally with alpha – the canvas' wall colour function, so rainbow walls apply. */
  wallColor: (index: number, alpha?: number) => string;
  wallThickness: number;
  showWallGlow: boolean;
  showGlow: boolean;
  showTrails: boolean;
  trailThickness: number;
}

const TWO_PI = Math.PI * 2;
/** How long a shape stays brightened after a hit (simulation ms). */
export const HIT_FLASH_MS = 260;
/** How long a wall glows after a hit (simulation ms). */
export const WALL_GLOW_MS = 600;
/** How long the screen flash of a corner accent lasts (simulation ms). */
export const CORNER_FLASH_MS = 380;
// --- box-finale ---
/** How long the pulse at a hit spot of the wall lasts (simulation ms). */
export const HIT_PULSE_MS = 480;
/** A shape that reaches 0 pops (this long) and throws BURST_PIECES pieces of confetti that fly for BURST_MS (simulation ms). */
export const POP_MS = 220;
export const BURST_MS = 1400;
export const BURST_PIECES = 28;
/** The corner a shape is aimed at lights up over its last FINALE_GLOW_COUNT counts. */
export const FINALE_GLOW_COUNT = 6;
/** The countdown digits' size against the shape (1.5× the size they had: readable on a phone). */
export const DIGIT_SCALE = 1.5;
// --- box-digits ---
/** The digits' outline (× their font size), the gap kept between two numbers (× the smaller font size) and the digits' box height (× font size). */
export const DIGIT_OUTLINE = 0.22;
export const DIGIT_GAP = 0.12;
export const DIGIT_BOX_HEIGHT = 0.8;
/** A number to draw: its centre (moved clear of the others by placeBoxDigits()), its box (half width and half height) and its look. */
export interface BoxDigit {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  fs: number;
  count: number;
  /** Its shape's centre: the number moves to the side of the other number its shape is on. */
  shapeY: number;
  fill: string;
  /** --- plate-redesign --- Where the number stood before it was moved clear (the house look gives a moved number a patch of its tile's colour). */
  homeX?: number;
  homeY?: number;
}
/** The numbers drawn in a frame, reused frame after frame (nothing allocated once as many have been drawn). */
const DIGITS: BoxDigit[] = [];
/**
 * (B-g4 review) The most numbers placeBoxDigits() moves clear of each other in a frame. Past it (a box of hundreds or thousands
 * of shapes, up to the entity ceiling) every number stays on its shape: the work grows with the square of the count, and
 * 5,000 shapes cost 68-390 ms a frame.
 */
export const BOX_DIGITS_PLACED = 64;
/** Whether two numbers' boxes, with the gap kept between them, cross. */
function digitsCross(a: BoxDigit, b: BoxDigit): boolean {
  const gap = DIGIT_GAP * Math.min(a.fs, b.fs);
  return Math.abs(a.x - b.x) < a.halfW + b.halfW + gap && Math.abs(a.y - b.y) < a.halfH + b.halfH + gap;
}
/** The four ways a number can move off the others. */
const UP = 0;
const DOWN = 1;
const LEFT = 2;
const RIGHT = 3;
/** A move smaller than this (px) is the floating point's, not a number in the way. */
const DIGIT_EPS = 1e-7;
/**
 * Number `i` moved one way only (`dir`) past every number before it that is in its way, until none is: the farthest of those in
 * its way each time, so it passes the whole cluster it meets; each placed number at most once, as it never moves back. Whether
 * it ends inside the box along that way (`lo` … `hi`: top and bottom, or left and right). `work[0]` counts the pairs compared.
 */
function sweepBoxDigit(digits: readonly BoxDigit[], i: number, dir: number, lo: number, hi: number, work: number[]): boolean {
  const d = digits[i];
  for (;;) {
    let to = Number.NaN;
    for (let j = 0; j < i; j++) {
      const p = digits[j];
      work[0]++;
      if (!digitsCross(d, p)) continue;
      const gap = DIGIT_GAP * Math.min(d.fs, p.fs);
      const past = dir === UP ? p.y - p.halfH - gap - d.halfH : dir === DOWN ? p.y + p.halfH + gap + d.halfH : dir === LEFT ? p.x - p.halfW - gap - d.halfW : p.x + p.halfW + gap + d.halfW;
      // (only a move that gets on: one already past it but for the floating point's last bit is no longer in the way)
      const at = dir === UP || dir === DOWN ? d.y : d.x;
      if (dir === UP || dir === LEFT ? !(past < at - DIGIT_EPS) : !(past > at + DIGIT_EPS)) continue;
      if (Number.isNaN(to) || (dir === UP || dir === LEFT ? past < to : past > to)) to = past;
    }
    if (Number.isNaN(to)) return true;
    if (dir === UP || dir === DOWN) {
      d.y = to;
      if (d.y - d.halfH < lo || d.y + d.halfH > hi) return false;
    } else {
      d.x = to;
      if (d.x - d.halfW < lo || d.x + d.halfW > hi) return false;
    }
  }
}
const SWEEP_WORK = [0];
/**
 * Moves the numbers clear of each other, in their order (the first keeps its place; drawBoxShapes() hands them over from the
 * shape drawn on top down): a number whose box crosses one placed before it goes past the whole cluster of placed numbers in
 * its way – above when its shape's centre is higher than the first one's it met, below otherwise (ties: below) – checked again
 * against every placed number until nothing is in its way. When that leaves the box (`top` … `bottom`) it goes the other way,
 * then sideways (its shape's side of that number first, ties: right; inside `left` … `right`); with no room anywhere it stays
 * where it is. Up to BOX_DIGITS_PLACED numbers (past it none moves). Pure: the same numbers give the same places in every
 * frame. Returns the pairs it compared (the work).
 */
export function placeBoxDigits(digits: readonly BoxDigit[], n: number, top: number, bottom: number, left = -Infinity, right = Infinity): number {
  if (n > BOX_DIGITS_PLACED) return 0;
  const work = SWEEP_WORK;
  work[0] = 0;
  for (let i = 1; i < n; i++) {
    const d = digits[i];
    let first = -1;
    for (let j = 0; j < i && first < 0; j++) {
      work[0]++;
      if (digitsCross(d, digits[j])) first = j;
    }
    if (first < 0) continue;
    const o = digits[first];
    const x0 = d.x;
    const y0 = d.y;
    const v = d.shapeY < o.shapeY ? UP : DOWN;
    const h = x0 < o.x ? LEFT : RIGHT;
    let placed = false;
    for (let t = 0; t < 4 && !placed; t++) {
      const dir = t === 0 ? v : t === 1 ? UP + DOWN - v : t === 2 ? h : LEFT + RIGHT - h;
      d.x = x0;
      d.y = y0;
      placed = dir === UP || dir === DOWN ? sweepBoxDigit(digits, i, dir, top, bottom, work) : sweepBoxDigit(digits, i, dir, left, right, work);
    }
    if (!placed) {
      d.x = x0; // (no room anywhere in this box: it stays on its shape)
      d.y = y0;
    }
  }
  return work[0];
}
// --- end box-digits ---

/** A fixed pseudo-random number in [0, 1) for a shape's burst piece (no random draw: the same frame everywhere). */
export function burstHash(id: number, piece: number, k: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(piece + 1, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const GLOW_LAYERS = [
  { widthMult: 5, alphaMult: 0.06 },
  { widthMult: 2.5, alphaMult: 0.18 },
  { widthMult: 1, alphaMult: 0.65 },
];

/** Simulation ms since sub-step `tick` (Infinity before the first hit). */
export function ticksAgoMs(view: BoxView, tick: number): number {
  return tick === -Infinity ? Infinity : (view.tick - tick) * view.tickMs;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** Traces the outline of a shape centred on the origin (a new path). */
function shapePath(ctx: CanvasRenderingContext2D, shape: BoxShape, hw: number, hh: number) {
  if (shape === "circle") {
    ctx.beginPath();
    ctx.arc(0, 0, hw, 0, TWO_PI);
    ctx.closePath();
  } else if (shape === "dvd") roundedRect(ctx, -hw, -hh, 2 * hw, 2 * hh, 0.45 * hh);
  else roundedRect(ctx, -hw, -hh, 2 * hw, 2 * hh, 0.16 * Math.min(hw, hh));
}

/** The box: a rounded frame in the wall colour, each wall glowing for a moment after it was hit. */
export function drawBoxArena(ctx: CanvasRenderingContext2D, view: BoxView, o: BoxRenderOptions) {
  const f = view.field;
  if (!f) return;
  // --- plate-redesign --- the house look: a bone box with square corners, a struck stretch, the corner hit as the event
  const house = houseFrame();
  if (house) {
    drawBoxHouseArena(ctx, view, house);
    return;
  }
  const thickness = Math.max(1.5, o.wallThickness);
  ctx.save();
  ctx.lineCap = "round";
  if (o.showWallGlow) {
    for (let wall = 0; wall < 4; wall++) {
      const age = ticksAgoMs(view, view.wallLastHitTick[wall]);
      if (age >= WALL_GLOW_MS) continue;
      const t = age / WALL_GLOW_MS;
      const strength = 1 - t * t;
      if (strength < 0.01) continue;
      for (const layer of GLOW_LAYERS) {
        ctx.globalAlpha = layer.alphaMult > 0.2 ? 0.85 : 0.5;
        ctx.strokeStyle = o.wallColor(wall, strength * layer.alphaMult);
        ctx.lineWidth = thickness + (4 + 4 * strength) * layer.widthMult;
        ctx.beginPath();
        if (wall === BOX_WALL_TOP) {
          ctx.moveTo(f.left, f.top);
          ctx.lineTo(f.right, f.top);
        } else if (wall === BOX_WALL_RIGHT) {
          ctx.moveTo(f.right, f.top);
          ctx.lineTo(f.right, f.bottom);
        } else if (wall === BOX_WALL_BOTTOM) {
          ctx.moveTo(f.left, f.bottom);
          ctx.lineTo(f.right, f.bottom);
        } else if (wall === BOX_WALL_LEFT) {
          ctx.moveTo(f.left, f.top);
          ctx.lineTo(f.left, f.bottom);
        }
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = thickness;
  ctx.strokeStyle = o.wallColor(0);
  roundedRect(ctx, f.left, f.top, f.width, f.height, Math.min(10, 0.03 * Math.min(f.width, f.height)));
  ctx.stroke();
  // --- box-finale --- a pulse of the shape's colour at the spot it hit: a bright stretch of the wall that spreads, and a ring
  const side = Math.min(f.width, f.height);
  for (let k = 0; k < BOX_PULSES; k++) {
    const age = ticksAgoMs(view, view.pulseTick[k]);
    if (!(age < HIT_PULSE_MS) || age < 0) continue;
    const t = age / HIT_PULSE_MS;
    const fade = (1 - t) * (1 - t);
    const x = view.pulseX[k];
    const y = view.pulseY[k];
    const hue = Math.round(view.pulseHue[k]);
    const along = (0.05 + 0.13 * Math.sqrt(t)) * side;
    const vertical = x <= f.left + 0.5 || x >= f.right - 0.5;
    ctx.globalAlpha = 0.95 * fade;
    ctx.strokeStyle = `hsl(${hue}, 95%, 70%)`;
    ctx.lineWidth = thickness + 3 + 5 * fade;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(x, Math.max(f.top, y - along));
      ctx.lineTo(x, Math.min(f.bottom, y + along));
    } else {
      ctx.moveTo(Math.max(f.left, x - along), y);
      ctx.lineTo(Math.min(f.right, x + along), y);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.5 * fade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, (0.02 + 0.09 * t) * side, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** --- box-finale --- An L of light in corner `corner` (BOX_CORNER_*) of the box, `strength` 0–1, in the shape's hue. */
function drawCornerGlow(ctx: CanvasRenderingContext2D, view: BoxView, corner: number, hue: number, strength: number) {
  const f = view.field;
  if (!f || strength <= 0) return;
  const x = corner === BOX_CORNER_TL || corner === BOX_CORNER_BL ? f.left : f.right;
  const y = corner === BOX_CORNER_TL || corner === BOX_CORNER_TR ? f.top : f.bottom;
  const sx = x === f.left ? 1 : -1;
  const sy = corner === BOX_CORNER_BR || corner === BOX_CORNER_BL ? -1 : 1;
  const arm = (0.1 + 0.14 * strength) * Math.min(f.width, f.height);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = `hsl(${Math.round(hue)}, 95%, 70%)`;
  for (const [width, alpha] of [
    [20, 0.18],
    [10, 0.42],
    [4, 1],
  ] as const) {
    ctx.globalAlpha = alpha * strength;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x + sx * arm, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * arm);
    ctx.stroke();
  }
  ctx.restore();
}

/** --- box-finale --- A shape that reached 0: it pops (POP_MS) and its colour flies off as confetti (BURST_MS); nothing after. */
function drawBurst(ctx: CanvasRenderingContext2D, view: BoxView, ball: Ball, hw: number, hh: number, hue: number, age: number, id: number) {
  const f = view.field;
  if (!f || !(age >= 0) || age >= BURST_MS) return;
  const shape = view.shape;
  ctx.save();
  if (age < POP_MS) {
    const t = age / POP_MS;
    ctx.translate(ball.x, ball.y);
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = `hsl(${hue}, 90%, ${Math.round(85 - 20 * t)}%)`;
    shapePath(ctx, shape, hw * (1 + 0.35 * t), hh * (1 + 0.35 * t));
    ctx.fill();
    ctx.globalAlpha = 0.8 * (1 - t);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) * (1.2 + 1.4 * t), 0, TWO_PI);
    ctx.stroke();
    ctx.translate(-ball.x, -ball.y);
  }
  const side = Math.min(f.width, f.height);
  const s = age / 1000;
  const fade = 1 - (age / BURST_MS) * (age / BURST_MS);
  for (let i = 0; i < BURST_PIECES; i++) {
    const angle = TWO_PI * ((i + burstHash(id, i, 0)) / BURST_PIECES);
    const speed = (0.28 + 0.42 * burstHash(id, i, 1)) * side;
    const px = ball.x + Math.cos(angle) * speed * s;
    const py = ball.y + Math.sin(angle) * speed * s + 0.45 * side * s * s;
    const size = (0.011 + 0.012 * burstHash(id, i, 2)) * side;
    const turn = burstHash(id, i, 3) * TWO_PI + (burstHash(id, i, 4) - 0.5) * 14 * s;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = `hsl(${Math.round(hue + (burstHash(id, i, 5) - 0.5) * 70)}, 92%, ${Math.round(58 + 22 * burstHash(id, i, 6))}%)`;
    ctx.translate(px, py);
    ctx.rotate(turn);
    ctx.fillRect(-size / 2, -size / 4, size, size / 2);
    ctx.rotate(-turn);
    ctx.translate(-px, -py);
  }
  ctx.restore();
}

/** The shapes: trail, glow, body and DVD motif in the order of the balls, then every countdown number over all of them. */
export function drawBoxShapes(ctx: CanvasRenderingContext2D, balls: Ball[], view: BoxView, o: BoxRenderOptions) {
  // --- plate-redesign --- the house look: flat tiles in the ordered set, numerals in the ground colour (below)
  const house = houseFrame();
  if (house) {
    drawBoxHouseShapes(ctx, balls, view, o, house);
    return;
  }
  const shape = view.shape;
  let digits = 0; // --- box-digits ---
  for (const ball of balls) {
    const st = view.shapes.get(ball.id);
    if (!st) continue;
    const hw = shapeHalfWidth(shape, ball.radius);
    const hh = shapeHalfHeight(shape, ball.radius);
    const age = ticksAgoMs(view, st.lastHitTick);
    const flash = age < HIT_FLASH_MS ? 1 - age / HIT_FLASH_MS : 0;
    const hue = Math.round(st.hue);
    // --- box-finale --- a shape at 0 pops into confetti of its colour (from its final hit), then is gone
    if (st.done) {
      drawBurst(ctx, view, ball, hw, hh, hue, age, st.id);
      continue;
    }
    // --- box-finale --- the corner it is aimed at lights up over its last counts
    if (st.finaleCorner >= 0 && view.countdown > 0 && st.count <= FINALE_GLOW_COUNT) {
      const strength = (FINALE_GLOW_COUNT + 1 - st.count) / FINALE_GLOW_COUNT;
      drawCornerGlow(ctx, view, st.finaleCorner, st.hue, Math.min(1, strength) * (0.75 + 0.25 * Math.cos((view.tick * view.tickMs) / 90)));
    }
    const fill = `hsl(${hue}, 88%, ${Math.round(60 + 25 * flash)}%)`;
    const alpha = 1;
    if (o.showTrails && ball.trail.length > 1) {
      const len = ball.trail.length;
      ctx.strokeStyle = `hsla(${hue}, 88%, 60%, 0.35)`;
      ctx.lineWidth = Math.max(1, 0.35 * ball.radius * o.trailThickness);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      const first = ball.trail[ball.trailIndex % len];
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < len; i++) {
        const pt = ball.trail[(ball.trailIndex + i) % len];
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(ball.x, ball.y);
    // Glow: two enlarged translucent copies of the shape (cheaper than a shadow blur, and it follows the outline).
    const glow = (o.showGlow ? 0.5 : 0) + 0.6 * flash;
    if (glow > 0.01) {
      ctx.fillStyle = fill;
      for (let k = 1; k <= 2; k++) {
        ctx.globalAlpha = alpha * glow * (k === 1 ? 0.22 : 0.1);
        shapePath(ctx, shape, hw * (1 + 0.18 * k) + 2 * k, hh * (1 + 0.18 * k) + 2 * k);
        ctx.fill();
      }
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    shapePath(ctx, shape, hw, hh);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.3 + 0.5 * flash).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (shape === "dvd") {
      // The disc motif of the plate: a dark ellipse ring low on the plate with a small hub.
      ctx.strokeStyle = "rgba(10, 10, 15, 0.75)";
      ctx.lineWidth = Math.max(1, 0.14 * hh);
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * hh, 0.6 * hw, 0.2 * hh, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = "rgba(10, 10, 15, 0.75)";
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * hh, 0.14 * hw, 0.06 * hh, 0, 0, TWO_PI);
      ctx.fill();
    }
    if (view.countdown > 0 && Math.min(hw, hh) >= 7) {
      const width = st.count >= 10 ? 2 : 1;
      // (--- box-finale --- DIGIT_SCALE: half as big again, still inside a square or circle's body)
      const fs = DIGIT_SCALE * (shape === "dvd" ? Math.min(1.05 * hh, (1.5 * hw) / width) : Math.min(1.25 * hh, (1.6 * hw) / width));
      // --- box-digits --- (round two, B8) noted here, drawn in the pass over every shape below
      if (digits >= DIGITS.length) DIGITS.push({ x: 0, y: 0, halfW: 0, halfH: 0, fs: 0, count: 0, shapeY: 0, fill: "" });
      const d = DIGITS[digits++];
      d.x = ball.x;
      d.y = ball.y + (shape === "dvd" ? -0.28 * hh : 0.04 * fs);
      d.shapeY = ball.y;
      d.fs = fs;
      d.count = st.count;
      d.fill = fill;
      d.halfH = 0.5 * DIGIT_BOX_HEIGHT * fs;
      d.halfW = 0; // (measured in the pass below, in the digits' font)
    }
    ctx.restore();
  }
  // --- box-digits --- (round two, B8) the numbers over every shape: each outlined in its own shape's colour, moved clear of another
  if (digits > 0) {
    // (B-g4 review) from the shape drawn on top down: it keeps its own number on its body, a covered shape's number moves
    for (let a = 0, b = digits - 1; a < b; a++, b--) {
      const swap = DIGITS[a];
      DIGITS[a] = DIGITS[b];
      DIGITS[b] = swap;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    if (digits <= BOX_DIGITS_PLACED) {
      for (let i = 0; i < digits; i++) {
        const d = DIGITS[i];
        ctx.font = textFont(Number(d.fs.toFixed(1)), 700);
        d.halfW = 0.5 * ctx.measureText(String(d.count)).width + 0.5 * DIGIT_OUTLINE * d.fs;
      }
      const f = view.field;
      placeBoxDigits(DIGITS, digits, f ? f.top : -Infinity, f ? f.bottom : Infinity, f ? f.left : -Infinity, f ? f.right : Infinity);
    }
    // (the top shape's number drawn last: over any it could not be moved clear of)
    for (let i = digits - 1; i >= 0; i--) {
      const d = DIGITS[i];
      const text = String(d.count);
      ctx.font = textFont(Number(d.fs.toFixed(1)), 700);
      ctx.strokeStyle = d.fill;
      ctx.lineWidth = DIGIT_OUTLINE * d.fs;
      ctx.strokeText(text, d.x, d.y);
      ctx.fillStyle = "rgba(10, 10, 15, 0.9)";
      ctx.fillText(text, d.x, d.y);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// --- plate-redesign --- Bouncing Shapes in the house look (lib/clipLook.ts)
/*
 * The box is one bone line with square corners that fills the square; the shapes are flat tiles in the ordered set, one colour
 * a shape for the whole run (the physics turns a shape's hue at every hit: that stays the old look's), with the countdown in
 * the ground colour on the tile. A bounce is the struck stretch of the wall, heavy for a moment, and the tile lit to the wall
 * colour and settling. A corner hit is the event: the whole box swells and one 3 px ring widens from that corner, inside the
 * box. The corner a shape is aimed at over its last counts is marked by a heavier L that grows count by count. A shape at 0
 * breaks into flat pieces of its colour and stays as a 3 px ghost with its 0 while the others count on. With the last one at 0
 * every tile comes back where it ended, lit to the wall colour and settling into its own, its 0 on it: the last frame.
 * No glow, no flash of the frame, no confetti. Everything on the simulation's own ticks and the shape's id.
 */
/** How long a tile stays lit after a bounce (simulation ms), and how much larger it is drawn at the hit. */
export const BOX_HOUSE_HIT_MS = 420;
export const BOX_HOUSE_HIT_SWELL = 0.1;
/** Half the struck stretch of a wall, as a share of the box's short side. */
export const BOX_HOUSE_STRETCH = 0.11;
/** The corner hit: the box swells this many lines, and its ring reaches this share of the box's short side. */
export const BOX_HOUSE_CORNER = { swell: 1.6, reach: 0.62 } as const;
/** The aimed-at corner's L: this many lines heavy, its arms from `from` to `to` of the box's short side as the counts run out. */
export const BOX_HOUSE_AIM = { weight: 2.25, from: 0.07, to: 0.2 } as const;
/** A shape at 0: this many flat pieces fly this many of its half widths, for this long (simulation ms). */
export const BOX_HOUSE_BREAK = { pieces: 10, reach: 3.2, ms: 520 } as const;
/** The numerals' size in the narrow face, against the old look's (the narrow digits leave room on the tile). */
export const BOX_HOUSE_DIGIT = 1.12;

/** A shape's colour in the house look: its place in the ordered set (the order the shapes were made in). */
export function boxHouseColor(index: number): string {
  return clipSetColor(index);
}

/** The corner (BOX_CORNER_*) of the last corner hit: the corner nearest the wall pulse of that tick, or −1. */
export function boxHouseCorner(view: BoxView): number {
  const f = view.field;
  if (!f || view.lastCornerTick === -Infinity) return -1;
  for (let k = 0; k < BOX_PULSES; k++) {
    if (view.pulseTick[k] !== view.lastCornerTick) continue;
    const left = view.pulseX[k] - f.left < f.right - view.pulseX[k];
    const top = view.pulseY[k] - f.top < f.bottom - view.pulseY[k];
    return top ? (left ? BOX_CORNER_TL : BOX_CORNER_TR) : left ? BOX_CORNER_BL : BOX_CORNER_BR;
  }
  return -1;
}

/** The head block's counter: the bounces every shape still has to make, or with the countdown off the bounces so far. */
export function boxHouseCounter(view: BoxView, leftLabel: string, bouncesLabel: string): { value: string; unit: string; label: string } {
  if (!(view.countdown > 0)) return { value: String(view.totalHits), unit: "", label: bouncesLabel };
  let left = 0;
  for (const st of view.shapes.values()) left += st.done ? 0 : Math.max(0, st.count);
  return { value: String(left), unit: "", label: leftLabel };
}

/** Simulation ms since the last shape came to 0; −1 while a shape still counts, and in a box without a countdown. */
export function boxHouseOverMs(view: BoxView): number {
  if (!(view.countdown > 0) || view.shapes.size === 0) return -1;
  let last = -Infinity;
  for (const st of view.shapes.values()) {
    if (!st.done) return -1;
    last = Math.max(last, st.lastHitTick);
  }
  return Math.max(0, ticksAgoMs(view, last));
}

function boxCornerPoint(f: NonNullable<BoxView["field"]>, corner: number): { x: number; y: number; sx: number; sy: number } {
  const left = corner === BOX_CORNER_TL || corner === BOX_CORNER_BL;
  const top = corner === BOX_CORNER_TL || corner === BOX_CORNER_TR;
  return { x: left ? f.left : f.right, y: top ? f.top : f.bottom, sx: left ? 1 : -1, sy: top ? 1 : -1 };
}

/** The box in the house look, under the shapes. */
export function drawBoxHouseArena(ctx: CanvasRenderingContext2D, view: BoxView, h: HouseFrame) {
  const f = view.field;
  if (!f) return;
  const side = Math.min(f.width, f.height);
  const cornerAge = ticksAgoMs(view, view.lastCornerTick);
  const cornerLeft = houseSwell(cornerAge, HOUSE_STRIKE.ms);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  // the box: one line, heavier whole for a moment after a corner hit
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line * (1 + BOX_HOUSE_CORNER.swell * cornerLeft);
  ctx.strokeRect(f.left, f.top, f.width, f.height);
  // a bounce: the struck stretch of the wall
  for (let k = 0; k < BOX_PULSES; k++) {
    const age = ticksAgoMs(view, view.pulseTick[k]);
    if (!(age >= 0) || age >= HOUSE_STRIKE.ms) continue;
    const x = view.pulseX[k];
    const y = view.pulseY[k];
    const along = BOX_HOUSE_STRETCH * side;
    // (a stretch that reaches a corner runs on by half its own weight, so the corner stays square)
    const over = 0.5 * h.line * (1 + HOUSE_STRIKE.swell * houseSwell(age, HOUSE_STRIKE.ms));
    if (x <= f.left + 0.5 || x >= f.right - 0.5) drawHouseStrike(ctx, x, Math.max(f.top - over, y - along), x, Math.min(f.bottom + over, y + along), age, h);
    else drawHouseStrike(ctx, Math.max(f.left - over, x - along), y, Math.min(f.right + over, x + along), y, age, h);
  }
  // the corner a shape is aimed at over its last counts: a heavier L, longer count by count
  if (view.countdown > 0) {
    for (const st of view.shapes.values()) {
      if (st.done || st.finaleCorner < 0 || st.count > FINALE_GLOW_COUNT) continue;
      const strength = Math.min(1, (FINALE_GLOW_COUNT + 1 - st.count) / FINALE_GLOW_COUNT);
      const c = boxCornerPoint(f, st.finaleCorner);
      const arm = (BOX_HOUSE_AIM.from + (BOX_HOUSE_AIM.to - BOX_HOUSE_AIM.from) * strength) * side;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = BOX_HOUSE_AIM.weight * h.line;
      ctx.beginPath();
      ctx.moveTo(c.x + c.sx * arm, c.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(c.x, c.y + c.sy * arm);
      ctx.stroke();
    }
  }
  // the corner hit: one 3 px ring from that corner, widening once inside the box
  const corner = cornerAge < HOUSE_PULSE_MS ? boxHouseCorner(view) : -1;
  if (corner >= 0) {
    const ring = houseWiden(cornerAge, 0, BOX_HOUSE_CORNER.reach * side, HOUSE_PULSE_MS);
    if (ring && ring.r > 0) {
      const c = boxCornerPoint(f, corner);
      ctx.beginPath();
      ctx.rect(f.left, f.top, f.width, f.height);
      ctx.clip();
      ctx.globalAlpha = ring.alpha;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      ctx.arc(c.x, c.y, ring.r, 0, TWO_PI);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A shape's outline centred on the origin in the house look: a square has square corners. */
function houseShapePath(ctx: CanvasRenderingContext2D, shape: BoxShape, hw: number, hh: number) {
  if (shape === "square") {
    ctx.beginPath();
    ctx.rect(-hw, -hh, 2 * hw, 2 * hh);
  } else shapePath(ctx, shape, hw, hh);
}

/** The shapes in the house look: tail, tile, then every countdown number over all of them. */
export function drawBoxHouseShapes(ctx: CanvasRenderingContext2D, balls: Ball[], view: BoxView, o: BoxRenderOptions, h: HouseFrame) {
  const shape = view.shape;
  const f = view.field;
  let digits = 0;
  // the countdown is over: how long ago the last shape came to 0 (−1 while one still counts)
  const over = boxHouseOverMs(view);
  ctx.save();
  ctx.shadowBlur = 0;
  for (let i = 0; i < balls.length; i++) {
    const ball = balls[i];
    const st = view.shapes.get(ball.id);
    if (!st) continue;
    const hw = shapeHalfWidth(shape, ball.radius);
    const hh = shapeHalfHeight(shape, ball.radius);
    const age = ticksAgoMs(view, st.lastHitTick);
    const color = boxHouseColor(i);
    if (st.done) {
      // at 0: a 3 px ghost where it ended, with its 0; its pieces fly once. With every shape at 0 the tiles are back, in colour
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.globalAlpha = 1;
      if (over >= 0) {
        ctx.fillStyle = houseSettle(h.color, color, houseStruck(over, BOX_HOUSE_HIT_MS));
        houseShapePath(ctx, shape, hw, hh);
        ctx.fill();
      } else {
        ctx.strokeStyle = CLIP.ghost;
        ctx.lineWidth = h.hair;
        houseShapePath(ctx, shape, Math.max(0, hw - h.hair / 2), Math.max(0, hh - h.hair / 2));
        ctx.stroke();
      }
      if (Math.min(hw, hh) >= 7) {
        ctx.fillStyle = over >= 0 ? h.ground : CLIP.ghost;
        ctx.font = clipFont(Number((BOX_HOUSE_DIGIT * DIGIT_SCALE * Math.min(1.25 * hh, 1.6 * hw)).toFixed(1)));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("0", 0, shape === "dvd" ? -0.28 * hh : 0);
      }
      ctx.restore();
      if (age >= 0 && age < BOX_HOUSE_BREAK.ms) {
        ctx.save();
        if (f) {
          ctx.beginPath();
          ctx.rect(f.left, f.top, f.width, f.height);
          ctx.clip();
        }
        drawHousePieces(ctx, ball.x, ball.y, age, BOX_HOUSE_BREAK.pieces, st.id, BOX_HOUSE_BREAK.reach * Math.max(hw, hh), 0.7 * Math.min(hw, hh), h.line, color, 0, TWO_PI, BOX_HOUSE_BREAK.ms);
        const ring = houseWiden(age, Math.max(hw, hh), 2.4 * Math.max(hw, hh), BOX_HOUSE_BREAK.ms);
        if (ring) {
          ctx.globalAlpha = ring.alpha;
          ctx.strokeStyle = color;
          ctx.lineWidth = h.hair;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ring.r, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }
      continue;
    }
    const struck = houseStruck(age, BOX_HOUSE_HIT_MS);
    const fill = houseSettle(h.color, color, struck);
    if (o.showTrails && ball.trail.length > 1) {
      const len = ball.trail.length;
      drawHouseTail(ctx, len, (k) => ball.trail[(ball.trailIndex + k) % len], Math.min(hw, hh), color, o.trailThickness, houseTailFrom(len, Math.min(hw, hh), h.side));
    }
    const grow = 1 + BOX_HOUSE_HIT_SWELL * struck;
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.globalAlpha = 1;
    ctx.fillStyle = fill;
    houseShapePath(ctx, shape, hw * grow, hh * grow);
    ctx.fill();
    if (shape === "dvd") {
      // the plate's disc motif, in the ground colour
      ctx.strokeStyle = h.ground;
      ctx.lineWidth = Math.max(1, 0.14 * hh);
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * hh, 0.6 * hw, 0.2 * hh, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = h.ground;
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * hh, 0.14 * hw, 0.06 * hh, 0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    if (view.countdown > 0 && Math.min(hw, hh) >= 7) {
      const width = st.count >= 10 ? 2 : 1;
      const fs = BOX_HOUSE_DIGIT * DIGIT_SCALE * (shape === "dvd" ? Math.min(1.05 * hh, (1.5 * hw) / width) : Math.min(1.25 * hh, (1.6 * hw) / width));
      if (digits >= DIGITS.length) DIGITS.push({ x: 0, y: 0, halfW: 0, halfH: 0, fs: 0, count: 0, shapeY: 0, fill: "" });
      const d = DIGITS[digits++];
      d.x = ball.x;
      d.y = ball.y + (shape === "dvd" ? -0.28 * hh : 0.04 * fs);
      d.homeX = d.x;
      d.homeY = d.y;
      d.shapeY = ball.y;
      d.fs = fs;
      d.count = st.count;
      d.fill = fill;
      d.halfH = 0.5 * DIGIT_BOX_HEIGHT * fs;
      d.halfW = 0;
    }
  }
  if (digits > 0) {
    // from the shape drawn on top down: it keeps its number on its body, a covered shape's number moves clear (placeBoxDigits())
    for (let a = 0, b = digits - 1; a < b; a++, b--) {
      const swap = DIGITS[a];
      DIGITS[a] = DIGITS[b];
      DIGITS[b] = swap;
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (digits <= BOX_DIGITS_PLACED) {
      for (let i = 0; i < digits; i++) {
        const d = DIGITS[i];
        ctx.font = clipFont(Number(d.fs.toFixed(1)));
        d.halfW = 0.5 * ctx.measureText(String(d.count)).width + 0.5 * DIGIT_OUTLINE * d.fs;
      }
      placeBoxDigits(DIGITS, digits, f ? f.top : -Infinity, f ? f.bottom : Infinity, f ? f.left : -Infinity, f ? f.right : Infinity);
    }
    for (let i = digits - 1; i >= 0; i--) {
      const d = DIGITS[i];
      // a number moved off its tile stands on a patch of the tile's colour: still ground colour on a tile
      if (Math.abs(d.x - (d.homeX ?? d.x)) > 0.5 || Math.abs(d.y - (d.homeY ?? d.y)) > 0.5) {
        ctx.fillStyle = d.fill;
        ctx.fillRect(d.x - d.halfW, d.y - d.halfH, 2 * d.halfW, 2 * d.halfH);
      }
      ctx.font = clipFont(Number(d.fs.toFixed(1)));
      ctx.fillStyle = h.ground;
      fillTabular(ctx, String(d.count), d.x, d.y, "center");
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
// --- end plate-redesign ---

/** The white full-screen flash of a corner accent (drawn in screen space, outside the camera transform). */
export function drawBoxCornerFlash(ctx: CanvasRenderingContext2D, width: number, height: number, view: BoxView) {
  if (houseFrame()) return; // --- plate-redesign --- (the house look: no flash of the frame; the box answers the corner hit, drawBoxHouseArena())
  const age = ticksAgoMs(view, view.lastCornerTick);
  if (age >= CORNER_FLASH_MS) return;
  const a = 0.45 * (1 - age / CORNER_FLASH_MS);
  ctx.save();
  ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
