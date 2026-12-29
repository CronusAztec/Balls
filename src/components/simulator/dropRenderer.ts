import { segmentEndpoints, type Obstacle } from "@/lib/physics/obstacles";
import type { Ball } from "@/lib/physics/types";
import { DROP_ARP_FLASH_MS, DROP_CYCLE_STEP_MS, MIN_DROP_RADIUS, SIZE_SPREAD, dropArpAtMs, type DropView } from "@/lib/physics/modes/drop";
import { drawHouseDisc, drawHouseWiden, houseNoteColor, houseSettle, houseStruck, houseSwell } from "./houseEvents"; // --- plate-redesign ---
import type { HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/** How long (ms of simulation time) a ball's ring shows once it clicked into place. */
export const DROP_LOCK_FLASH_MS = 320;

/**
 * --- drop-lights --- (Lane E, E6) Ball Drop's own drawing beside the canvas' generic obstacle pass (Canvas.tsx draws the pegs, the
 * bars and the walls in the wall colour; lib/physics/modes/drop.ts keeps what is drawn here):
 *  - `drawDropLit()` under the obstacles: every peg and bar a ball has hit keeps a soft halo in the colour of the ball that hit it
 *    last, so the board lights up over the run, brighter for a moment right after the hit;
 *  - `drawDropFinale()` over the balls: a ball that comes to rest clicks into place with a small ring; once every ball is in place
 *    the board plays their notes low to high round and round, then, at SETTLED!, once more fast, and each ball rings as its note
 *    sounds (a ring in its colour, growing and fading).
 *  - --- drop-chord-flash --- (Lane E, E6 review) the finale is seen, not only heard: its rings reach out several ball widths with a
 *    burst of sparks (the balls are about 2 % of the frame: a ring 1.6 radii out read as a thin circle), and at the closing chord
 *    the whole lit board flashes back to its fresh brightness at once while every ball rings with it.
 * Both read the mode's state on the simulation clock (`view.timeMs`), so the live canvas, the fast export and the app's render
 * queue draw the same frame at the same time; nothing is allocated per frame beyond a few colour strings.
 */

/** How long (ms of simulation time) a peg glows bright after a hit before it settles to its lasting halo. */
export const DROP_LIT_FRESH_MS = 600;
/** The lasting halo's opacity, and the bright one's right after a hit. */
const LIT_ALPHA = 0.34;
const FRESH_ALPHA = 0.75;
const TWO_PI = Math.PI * 2;
/** A bar's ends (written per bar, never allocated per frame). */
const ENDS = { x1: 0, y1: 0, x2: 0, y2: 0 };

/** The halo's opacity `ageMs` after the last hit of a lit obstacle (never hit: 0). */
export function dropLitAlpha(ageMs: number): number {
  if (!(ageMs >= 0)) return 0;
  if (ageMs >= DROP_LIT_FRESH_MS) return LIT_ALPHA;
  const k = ageMs / DROP_LIT_FRESH_MS;
  return LIT_ALPHA + (FRESH_ALPHA - LIT_ALPHA) * (1 - k) * (1 - k);
}

/** The glow's layers, outermost first: how far past the peg it reaches (× its radius, + px) and its opacity at the lasting glow. */
const GLOW_LAYERS: readonly (readonly [number, number, number])[] = [
  [3.4, 2, 0.12],
  [2.3, 1, 0.22],
  [1.5, 0.5, 0.5],
];

/**
 * The lit pegs' and bars' glow (in the world, under the obstacles the canvas draws): light added in the colour of the ball that hit
 * each last ("lighter" compositing: it brightens the dark board instead of tinting it), three soft layers, brighter for a moment
 * after a hit.
 */
export function drawDropLit(ctx: CanvasRenderingContext2D, view: DropView, obstacles: readonly Obstacle[], wallThickness: number): void {
  const n = Math.min(obstacles.length, view.litMs.length);
  if (n <= view.wallCount) return;
  // --- drop-chord-flash --- from the closing chord on, every lit peg and bar glows as if it had just been hit, all at once
  const chordAt = view.chordMs >= 0 && view.timeMs >= view.chordMs ? view.chordMs : -Infinity;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (let i = view.wallCount; i < n; i++) {
    const hitAt = view.litMs[i];
    if (!(hitAt >= 0)) continue;
    const boost = dropLitAlpha(view.timeMs - Math.max(hitAt, chordAt)) / LIT_ALPHA;
    const color = view.litColor[i] || "#ffffff";
    const o = obstacles[i];
    if (o.kind === "circle") {
      ctx.fillStyle = color;
      for (const [mul, add, alpha] of GLOW_LAYERS) {
        ctx.globalAlpha = Math.min(1, alpha * boost);
        ctx.beginPath();
        ctx.arc(o.x, o.y, mul * o.radius + add, 0, TWO_PI);
        ctx.fill();
      }
    } else {
      const width = Math.max(o.thickness, wallThickness);
      segmentEndpoints(o, ENDS);
      ctx.strokeStyle = color;
      for (const [mul, add, alpha] of GLOW_LAYERS) {
        ctx.globalAlpha = Math.min(1, alpha * boost);
        ctx.lineWidth = width + 2 * (mul + add);
        ctx.beginPath();
        ctx.moveTo(ENDS.x1, ENDS.y1);
        ctx.lineTo(ENDS.x2, ENDS.y2);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** A ring around `ball` `f` (0–1) of the way through its flash: growing by `grow` of its radius and fading, `width` radii thick. */
function ring(ctx: CanvasRenderingContext2D, ball: Ball, f: number, grow: number, alpha: number, width = 0.35) {
  ctx.globalAlpha = alpha * (1 - f);
  ctx.strokeStyle = ball.color;
  ctx.lineWidth = Math.max(2, width * ball.radius) * (1 - 0.5 * f);
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius * (1.2 + grow * f), 0, TWO_PI);
  ctx.stroke();
}

// --- drop-chord-flash --- (Lane E, E6 review)
/**
 * The finale's ring: how far it grows (radii) and how thick it is (radii) – its reach × its thickness three times the old ring's
 * (1.6 and 0.35) –; and the burst's sparks, how many and how far (radii).
 */
export const DROP_FINALE_RING_GROW = 4;
export const DROP_FINALE_RING_WIDTH = 0.6;
const BURST_SPARKS = 8;
const BURST_REACH = 4.2;
/** How long (ms of simulation time) every ball rings with the closing chord. */
export const DROP_CHORD_RING_MS = 600;

/** A short burst of sparks out of `ball`, `f` (0–1) of the way through: rays in its colour, flying out and shrinking. */
function burst(ctx: CanvasRenderingContext2D, ball: Ball, f: number, alpha: number) {
  const r = ball.radius;
  const from = r * (1.3 + BURST_REACH * f);
  const to = from + r * 1.1 * (1 - f);
  ctx.globalAlpha = alpha * (1 - f);
  ctx.strokeStyle = ball.color;
  ctx.lineWidth = Math.max(1.5, 0.3 * r * (1 - 0.5 * f));
  ctx.beginPath();
  for (let i = 0; i < BURST_SPARKS; i++) {
    const a = (TWO_PI * (i + 0.5)) / BURST_SPARKS;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    ctx.moveTo(ball.x + c * from, ball.y + sn * from);
    ctx.lineTo(ball.x + c * to, ball.y + sn * to);
  }
  ctx.stroke();
}
// --- end drop-chord-flash ---

/** The rings over the balls: a ball's click into place, then the finale's notes (each ball rings as its note sounds). */
export function drawDropFinale(ctx: CanvasRenderingContext2D, view: DropView, balls: readonly Ball[]): void {
  if (view.lockMs.size > 0) {
    ctx.save();
    for (const ball of balls) {
      const at = view.lockMs.get(ball.id);
      if (at === undefined) continue;
      const age = view.timeMs - at;
      if (age < 0 || age > DROP_LOCK_FLASH_MS) continue;
      ring(ctx, ball, age / DROP_LOCK_FLASH_MS, 0.8, 0.7);
    }
    ctx.restore();
  }
  const n = view.arpIds.length;
  if (view.cycleFromMs >= 0 && n > 0) {
    // the cycle's last note of each ball (played while the board had not settled yet)
    const until = view.settledMs >= 0 ? Math.min(view.timeMs, view.settledMs - 1e-6) : view.timeMs;
    const idx = Math.floor((until - view.cycleFromMs) / DROP_CYCLE_STEP_MS + 1e-9);
    if (idx >= 0) {
      ctx.save();
      for (const ball of balls) {
        const k = view.arpIds.indexOf(ball.id);
        if (k < 0 || k > idx) continue;
        const j = k + n * Math.floor((idx - k) / n);
        const age = view.timeMs - (view.cycleFromMs + j * DROP_CYCLE_STEP_MS);
        if (age < 0 || age > DROP_ARP_FLASH_MS) continue;
        ring(ctx, ball, age / DROP_ARP_FLASH_MS, 1.0, 0.6);
      }
      ctx.restore();
    }
  }
  if (view.settledMs < 0 || n === 0) return;
  const t = view.timeMs - view.settledMs;
  // --- drop-chord-flash --- every ball rings with the closing chord, at once
  const chordAge = view.chordMs >= 0 ? view.timeMs - view.chordMs : -1;
  const chordRing = chordAge >= 0 && chordAge <= DROP_CHORD_RING_MS;
  if (!chordRing && (t < 0 || t > dropArpAtMs(view.arpIds.length - 1) + DROP_ARP_FLASH_MS)) return;
  ctx.save();
  for (const ball of balls) {
    const k = view.arpIds.indexOf(ball.id);
    if (k < 0) continue;
    if (chordRing) {
      const f = chordAge / DROP_CHORD_RING_MS;
      ring(ctx, ball, f, DROP_FINALE_RING_GROW, 0.85, DROP_FINALE_RING_WIDTH);
      burst(ctx, ball, f, 0.9);
    }
    const age = t - dropArpAtMs(k);
    if (age < 0 || age > DROP_ARP_FLASH_MS) continue;
    const f = age / DROP_ARP_FLASH_MS;
    // (--- drop-chord-flash --- several ball widths out with a burst of sparks: it was a thin ring 1.6 radii out)
    ring(ctx, ball, f, DROP_FINALE_RING_GROW, 0.9, DROP_FINALE_RING_WIDTH);
    burst(ctx, ball, f, 0.85);
    ctx.globalAlpha = 0.55 * (1 - f);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius * 0.9, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Where Ball Drop's SETTLED! sits (the share of the square its plate's centre is at): in the strip above the board's first row
 * of pegs, between the square's top margin (the 2 % every banner keeps) and the top of that row, so the board, its lit pegs and
 * the pile stay in view. `layout`: the board in the world of `width` × `height` (the canvas, whose centred square a clip shows).
 */
export function dropBannerAt(layout: { obstacles: readonly Obstacle[] } | null, wallCount: number, width: number, height: number): number | undefined {
  if (!layout) return undefined;
  const side = Math.max(1, Math.min(width, height));
  const top = (height - side) / 2;
  let rowTop = Infinity;
  for (let i = wallCount; i < layout.obstacles.length; i++) {
    const o = layout.obstacles[i];
    rowTop = Math.min(rowTop, o.kind === "circle" ? o.y - o.radius : o.y - o.thickness / 2);
  }
  if (!Number.isFinite(rowTop)) return undefined;
  return ((top + 0.02 * side + rowTop) / 2 - top) / side;
}

// --- plate-redesign --- Ball Drop in the house look (lib/clipLook.ts; the note as an event: houseEvents.ts)
/*
 * The board is bone on the flat ground: the walls and the bars lines of the look's weight, the pegs flat discs. A ball is a
 * flat disc in its note's colour, by the ramp: the biggest, lowest ball vermilion, through amber, to the smallest, highest
 * one bone. A struck peg or bar is the event: it lights in the colour of the ball that struck it at full strength, swells
 * and settles back to bone. No halo, no light added, no recolouring wall. The finale is flat too: a ball that clicks into
 * place throws one 3 px ring, a ball whose note sounds swells for a moment, and with the closing chord every peg and bar
 * that was struck keeps the colour of its last note, so the still shows what was played.
 *
 * The physics keeps, per peg, the colour of the ball that hit it (its own hue circle, or the visitor's one ball colour): that
 * stays there. The pitch is read here from the ball itself, at the frame its hit shows (`DropHouseNotes`).
 */

/** How much a struck peg swells (× its radius, on top of 1) and a struck bar thickens. */
export const DROP_HOUSE_PEG_SWELL = 2;
export const DROP_HOUSE_BAR_SWELL = 1.25;
/** How long a struck peg takes to settle (ms of simulation time). */
export const DROP_HOUSE_NOTE_MS = 520;
/** How far the one ring of a ball clicking into place widens, and the finale's (× the ball's radius). */
export const DROP_HOUSE_LOCK_RING = 2.6;
export const DROP_HOUSE_FINALE_RING = 4.5;
/** How far the one ring of a struck peg widens (× the peg's drawn radius), and of a struck bar (× its thickness). */
export const DROP_HOUSE_HIT_RING = 6;

/**
 * Where a ball of `radiusScale` (its size relative to the Ball Size) sits among the pitches a board of `sizeVariation` can
 * make: 0 the biggest, lowest ball, 1 the smallest, highest (the measure the physics colours its balls by: dropBallColor()).
 */
export function dropPitchShare(radiusScale: number, sizeVariation: number): number {
  const spread = Math.max(0, sizeVariation) * SIZE_SPREAD;
  const big = 1 + spread;
  const small = Math.max(MIN_DROP_RADIUS / 8, 1 - spread);
  if (!(big > small + 1e-9) || !(radiusScale > 0)) return 0.5;
  return Math.max(0, Math.min(1, Math.log(big / Math.max(small, Math.min(big, radiusScale))) / Math.log(big / small)));
}

/** A ball's colour in the house look: its note's, on the ramp. */
export function dropHouseBallColor(ball: Pick<Ball, "radiusScale">, sizeVariation: number): string {
  return houseNoteColor(dropPitchShare(ball.radiusScale ?? 1, sizeVariation));
}

/** How far `ball`'s surface is from obstacle `o` (px; negative: overlapping). */
function gapTo(ball: Ball, o: Obstacle): number {
  if (o.kind === "circle") return Math.hypot(ball.x - o.x, ball.y - o.y) - o.radius - ball.radius;
  segmentEndpoints(o, ENDS);
  const dx = ENDS.x2 - ENDS.x1;
  const dy = ENDS.y2 - ENDS.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((ball.x - ENDS.x1) * dx + (ball.y - ENDS.y1) * dy) / len2)) : 0;
  return Math.hypot(ball.x - (ENDS.x1 + t * dx), ball.y - (ENDS.y1 + t * dy)) - o.thickness / 2 - ball.radius;
}

/**
 * Which note struck each peg and bar last: the pitch share of the ball that did. The physics records the hit's time and the
 * ball's colour, not its pitch, so the frame that first shows a hit takes the ball nearest to the struck thing (the hit is at
 * most a frame old: that ball is still on it). Frames come in order, live and in an export, so a seed draws the same notes;
 * a run that starts over (the clock goes back) starts the notes over.
 */
export class DropHouseNotes {
  private seen = new Float64Array(0);
  private share = new Float32Array(0);
  private lastMs = -1;

  note(view: DropView, obstacles: readonly Obstacle[], balls: readonly Ball[], sizeVariation: number): void {
    const n = Math.min(obstacles.length, view.litMs.length);
    if (this.seen.length !== n || view.timeMs < this.lastMs) {
      this.seen = new Float64Array(n).fill(-1);
      this.share = new Float32Array(n).fill(0.5);
    }
    this.lastMs = view.timeMs;
    for (let i = view.wallCount; i < n; i++) {
      const at = view.litMs[i];
      if (at === this.seen[i]) continue;
      this.seen[i] = at;
      if (!(at >= 0)) continue;
      let best: Ball | null = null;
      let bestGap = Infinity;
      for (const ball of balls) {
        const gap = gapTo(ball, obstacles[i]);
        if (gap < bestGap) {
          bestGap = gap;
          best = ball;
        }
      }
      this.share[i] = best ? dropPitchShare(best.radiusScale ?? 1, sizeVariation) : 0.5;
    }
  }

  /** The pitch share of the note that struck obstacle `index` last (the middle of the ramp where none is known). */
  shareOf(index: number): number {
    return index >= 0 && index < this.share.length ? this.share[index] : 0.5;
  }
}

/** The board in the house look, under the balls: bone walls, bars and pegs, the struck ones in their note's colour, swelling and settling. */
export function drawDropHouse(ctx: CanvasRenderingContext2D, view: DropView, obstacles: readonly Obstacle[], notes: DropHouseNotes, h: HouseFrame): void {
  const n = obstacles.length;
  if (n === 0) return;
  // (from the closing chord on, every peg a ball struck sounds once more, all at once: the chord is seen)
  const chordAt = view.chordMs >= 0 && view.timeMs >= view.chordMs ? view.chordMs : -Infinity;
  ctx.save();
  ctx.globalAlpha = 1;
  // the walls: one line each, square at its ends so the corners close
  ctx.lineCap = "square";
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.beginPath();
  for (let i = 0; i < Math.min(n, view.wallCount); i++) {
    const o = obstacles[i];
    if (o.kind === "circle") continue;
    segmentEndpoints(o, ENDS);
    ctx.moveTo(ENDS.x1, ENDS.y1);
    ctx.lineTo(ENDS.x2, ENDS.y2);
  }
  ctx.stroke();
  // the bars and the pegs: bone, and the struck ones in their note's colour
  ctx.lineCap = "butt";
  for (let i = view.wallCount; i < n; i++) {
    const o = obstacles[i];
    const hitAt = i < view.litMs.length ? view.litMs[i] : -1;
    const struck = hitAt >= 0 ? houseStruck(view.timeMs - Math.max(hitAt, chordAt), DROP_HOUSE_NOTE_MS) : 0;
    // (what the chord lit stays lit: the last frame is the board with the notes that were played on it, not a bare one)
    const rest = hitAt >= 0 && chordAt >= 0 ? houseNoteColor(notes.shareOf(i)) : h.color;
    const color = struck > 0 ? houseSettle(houseNoteColor(notes.shareOf(i)), rest, struck) : rest;
    if (o.kind === "circle") {
      const r = Math.max(o.radius, 0.55 * h.line);
      // (the hit itself, not the chord's relight, throws the one ring)
      if (hitAt >= 0) drawHouseWiden(ctx, o.x, o.y, view.timeMs - hitAt, r, DROP_HOUSE_HIT_RING * r, houseNoteColor(notes.shareOf(i)), h.hair, DROP_HOUSE_NOTE_MS);
      drawHouseDisc(ctx, o.x, o.y, r * houseSwell(struck, DROP_HOUSE_PEG_SWELL), color);
    } else {
      segmentEndpoints(o, ENDS);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(o.thickness, h.line) * houseSwell(struck, DROP_HOUSE_BAR_SWELL);
      ctx.beginPath();
      ctx.moveTo(ENDS.x1, ENDS.y1);
      ctx.lineTo(ENDS.x2, ENDS.y2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The finale in the house look, over the balls: a ball that clicks into place throws one 3 px ring; a ball whose note sounds swells, and in the last run of notes and at the chord throws one ring more. */
export function drawDropHouseFinale(ctx: CanvasRenderingContext2D, view: DropView, balls: readonly Ball[], sizeVariation: number, h: HouseFrame): void {
  const n = view.arpIds.length;
  if (view.lockMs.size === 0 && n === 0) return;
  const cycleUntil = view.settledMs >= 0 ? Math.min(view.timeMs, view.settledMs - 1e-6) : view.timeMs;
  const cycleIdx = view.cycleFromMs >= 0 && n > 0 ? Math.floor((cycleUntil - view.cycleFromMs) / DROP_CYCLE_STEP_MS + 1e-9) : -1;
  const sinceSettled = view.settledMs >= 0 ? view.timeMs - view.settledMs : -1;
  const chordAge = view.chordMs >= 0 ? view.timeMs - view.chordMs : -1;
  ctx.save();
  ctx.globalAlpha = 1;
  for (const ball of balls) {
    const color = dropHouseBallColor(ball, sizeVariation);
    const lockedAt = view.lockMs.get(ball.id);
    if (lockedAt !== undefined) drawHouseWiden(ctx, ball.x, ball.y, view.timeMs - lockedAt, 1.15 * ball.radius, DROP_HOUSE_LOCK_RING * ball.radius, color, h.hair, DROP_LOCK_FLASH_MS);
    const k = n > 0 ? view.arpIds.indexOf(ball.id) : -1;
    if (k < 0) continue;
    let struck = 0;
    // (the cycle before the board settled: the ball's last note of it)
    if (cycleIdx >= k) struck = houseStruck(view.timeMs - (view.cycleFromMs + (k + n * Math.floor((cycleIdx - k) / n)) * DROP_CYCLE_STEP_MS), DROP_ARP_FLASH_MS);
    if (sinceSettled >= 0) {
      // (the last run, low to high, and the chord: one ring more, several ball widths out)
      const arpAge = sinceSettled - dropArpAtMs(k);
      struck = Math.max(struck, houseStruck(arpAge, DROP_ARP_FLASH_MS), houseStruck(chordAge, DROP_CHORD_RING_MS));
      drawHouseWiden(ctx, ball.x, ball.y, arpAge, 1.2 * ball.radius, DROP_HOUSE_FINALE_RING * ball.radius, color, h.hair, DROP_ARP_FLASH_MS);
      drawHouseWiden(ctx, ball.x, ball.y, chordAge, 1.2 * ball.radius, DROP_HOUSE_FINALE_RING * ball.radius, color, h.hair, DROP_CHORD_RING_MS);
    }
    if (struck > 0) drawHouseDisc(ctx, ball.x, ball.y, ball.radius * houseSwell(struck, 0.6), color);
  }
  ctx.restore();
}
// --- end plate-redesign ---
