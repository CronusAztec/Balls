import type { Ball } from "@/lib/physics/types";
import { GROW_MILESTONES, type GrowView } from "@/lib/physics/modes/grow";
import { DEFAULT_GROW_RAMP, parseRamp, rampColor } from "@/lib/physics/growFill";
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { clipFont } from "./clipType"; // --- plate-redesign ---
import { drawHouseRimPulse } from "./houseFeed"; // --- plate-redesign ---
import { drawHouseRing, houseFrame, houseRingReach } from "./ringHouseRenderer"; // --- plate-redesign ---

/*
 * --- loop-foundation --- Grow's fill-and-loop look (lib/physics/modes/grow.ts runs it): the ball's colour by its size along
 * the ramp's colour stops (r / cap), the contact markers – a small ring where the ball hit, fading (and widening) over their
 * lifetime, at most the mode's ring buffer of 64 – and the hold and the shrink drawn as a solid disc. The classic Grow (no
 * colour by size, no loop) keeps the page's own ball drawing.
 */

export interface GrowLook {
  /** Colour by size along `ramp`. */
  hue: boolean;
  ramp: readonly string[];
  /** Contact markers and their lifetime (s). */
  markers: boolean;
  markerLife: number;
}

export const DEFAULT_GROW_LOOK: GrowLook = { hue: false, ramp: DEFAULT_GROW_RAMP.split(","), markers: false, markerLife: 0.3 };

/** The look of the page's settings. */
export function growLookOf(s: { growHue: boolean; growRamp: string; growMarkers: boolean; growMarkerLife: number }): GrowLook {
  return { hue: s.growHue, ramp: parseRamp(s.growRamp), markers: s.growMarkers, markerLife: Number.isFinite(s.growMarkerLife) && s.growMarkerLife >= 0 ? s.growMarkerLife : 0.3 };
}

/** The widest a marker ring grows (px, at the end of its life) and its start radius. */
const MARKER_START_R = 3;
const MARKER_GROW_R = 9;
/** The marker ring's line (world px). */
const MARKER_LINE = 2;

/** The data-grow-* attributes the smoke test and tools read (Canvas.tsx writes them in Grow). */
export const GROW_DATA_KEYS = ["growLaw", "growFill", "growPhase", "growFills", "growFirstFill", "growSeams", "growCycle", "growBounces", "growTotalBounces", "growRadius", "growCap", "growStart", "growMarkers", "growFull" /* --- grow-fill-clip --- */] as const;

// --- grow-fill-clip ---
/*
 * The stake on screen from the first second (draw only, every Grow run): the ring's inside washes with the ball's colour as it
 * grows and glows round its outside, a meter runs round the ring from the top – the ball's width as a share of the ring's,
 * r / cap, the share a viewer reads by eye, with its number over the ring – and every fill lands as a moment: the ring flashes
 * white and a shockwave leaves it.
 * Everything is drawn from the view and the simulation clock, so a frame is the same live, in the fast export and in the
 * Windows app's render queue.
 */
/** How long a fill's burst lasts (simulation ms): the ring's white flash, the shockwave and the meter's flare. */
export const GROW_BURST_MS = 1100;
/** The ring's inside: the ball's colour at this alpha when empty and at the top one full (and a halo round the ring as it fills). */
export const GROW_WASH_MIN = 0.12;
export const GROW_WASH_MAX = 0.36;
export const GROW_HALO_MAX = 0.3;
/** The meter: its line width as a share of the ring's radius, and its track's alpha. */
export const GROW_METER_WIDTH = 0.035;
const GROW_METER_TRACK = 0.16;

/** How full the ring is, 0–1: the smallest ball's width as a share of the most it can grow to, r / cap (a fill is every ball at its cap). */
export function growCoverage(balls: readonly Ball[], cap: number): number {
  if (!(cap > 0) || balls.length === 0) return 0;
  let r = Infinity;
  for (const ball of balls) if (ball.radius > 0) r = Math.min(r, ball.radius);
  if (!Number.isFinite(r)) return 0;
  return Math.min(1, r / cap);
}

// --- review fix (B5) ---
/** Within this many px of the cap the meter reads full: the classic law only closes in on the cap and would read 97–99 % for ever. */
export const GROW_FULL_SNAP_PX = 1.5;

/** The meter's share, 0–1: `growCoverage()` while growing, snapped to full within GROW_FULL_SNAP_PX of the cap; full in the hold and the shrink. */
export function growMeterShare(view: GrowView, balls: readonly Ball[]): number {
  if (view.phase !== "grow") return 1;
  const f = growCoverage(balls, view.cap);
  return f < 1 && view.cap * (1 - f) <= GROW_FULL_SNAP_PX + 1e-9 ? 1 : f;
}

/** The share's number ("63%") is drawn only where a fill can happen: a law that reaches its cap, or a fill that finishes or loops. */
export function growShowsShare(view: GrowView): boolean {
  return view.law !== "approach" || view.onFill !== "stay";
}
// --- end review fix (B5) ---

/** The burst of a fill `ageMs` (simulation ms) after it: its 0–1 progress, or null outside it. */
export function growBurstAt(ageMs: number): number | null {
  return ageMs >= 0 && ageMs < GROW_BURST_MS ? ageMs / GROW_BURST_MS : null;
}

// --- grow-chimes --- (round two, B9b)
/*
 * The fill's milestones on screen (the mode chimes them: lib/physics/modes/grow.ts): a tick across the meter at 25, 50 and 75 %,
 * lit once the meter has passed it, and at each milestone a pulse – the meter and the rim flash white, a ring leaves the rim in
 * the ball's colour and the share's number pops – smaller than a fill's burst, which takes over when they meet.
 */
/** How long a milestone's pulse lasts (simulation ms). */
export const GROW_PULSE_MS = 700;
/** The share's number at the pulse's start (× its size), easing back to 1. */
export const GROW_PULSE_POP = 1.3;

/** The pulse of a milestone passed `ageMs` (simulation ms) ago: its 0–1 progress, or null outside it. */
export function growPulseAt(ageMs: number): number | null {
  return ageMs >= 0 && ageMs < GROW_PULSE_MS ? ageMs / GROW_PULSE_MS : null;
}

/** The view's milestone pulse at `nowMs`: its progress, or null (none, over, or a fill's burst on: the burst says more). */
function pulseOf(view: GrowView, nowMs: number): number | null {
  if (!(view.milestoneMs >= 0)) return null;
  const fill = lastFillOf(view);
  if (fill >= 0 && growBurstAt(nowMs - fill) !== null) return null;
  return growPulseAt(nowMs - view.milestoneMs);
}
// --- end grow-chimes ---

/** The view's newest fill (simulation ms), or −1. */
function lastFillOf(view: GrowView): number {
  return view.fills > 0 ? view.lastFillMs : -1;
}
// --- end grow-fill-clip ---

// --- plate-redesign ---
/*
 * Grow in the house look (lib/clipLook.ts; `houseFrame()` is null in every other look, where everything above and below
 * draws what it drew): a flat disc in a bone ring, and nothing else.
 *  - No wash inside the ring, no halo round it, no meter and no number over the ball: the share is the head block's
 *    counter (Canvas.tsx hands it over) and the disc itself is the meter.
 *  - The ball is one flat disc in one colour for the whole run, its tail thinner as it grows and gone before it is half
 *    the ring (`growHouseTail()`). Colour by Size is a hue that changes on a bounce, which
 *    the look never draws: with it on the disc is the look's one hot colour, vermilion; with it off, the ball's own.
 *  - A contact marker is one 3 px ring that widens once from where the ball struck. The struck stretch of the ring swells
 *    by the canvas' own hit (ringHouseRenderer.ts `drawHouseHits()`).
 *  - A quarter passed and a fill are the ring's moment: it swells whole and throws one 3 px ring (houseFeed.ts
 *    `drawHouseRimPulse()`), a fill heavier than a quarter. No white flash, no shockwaves.
 *  - The end is the full disc in its ring, under the verdict.
 */
/** A contact marker's ring in the house look: from this share of the square's side to this one, however long the marker lives. */
export const GROW_HOUSE_MARKER = { from: 0.012, to: 0.07, minMs: 360 } as const;
/** How much thicker than its line the ring swells at a quarter and at a fill (in lines). */
export const GROW_HOUSE_SWELL = { quarter: 1.2, fill: 2.2 } as const;

/** The tail leaves the disc when it fills this share of what it can grow to. */
export const GROW_HOUSE_TAIL_UNTIL = 0.45;

/**
 * How broad the disc's tail is at its head in the house look: nearly the disc's own width while it is small, nothing from
 * GROW_HOUSE_TAIL_UNTIL of its cap (by the square of the share: broad at the start, gone before the disc is a blob).
 */
export function growHouseTail(radius: number, cap: number): number {
  if (!(radius > 0)) return 0;
  const share = cap > 0 ? Math.min(1, radius / cap) : 0;
  return radius * Math.max(0, 1 - (share / GROW_HOUSE_TAIL_UNTIL) ** 2);
}

/** The disc's colour in the house look: vermilion with Colour by Size on, else the ball's own. */
export function growHouseColor(ball: Pick<Ball, "color">, look: GrowLook | null): string {
  return look && look.hue ? CLIP.vermilion : ball.color || CLIP.vermilion;
}
// --- end plate-redesign ---

export class GrowLayer {
  /** True when Grow draws the balls itself: colour by size, or the loop's hold / shrink (a solid disc). */
  drawsBodies(look: GrowLook | null, view: GrowView): boolean {
    if (houseFrame()) return true; // --- plate-redesign --- (the house look: always the flat disc, and no tail behind it)
    return (!!look && look.hue) || (view.onFill !== "stay" && (view.phase === "hold" || view.phase === "shrink" || view.phase === "done"));
  }

  /** A ball's colour: along the ramp by r / cap with colour by size, else its own. */
  colorOf(ball: Ball, view: GrowView, look: GrowLook | null): string {
    if (houseFrame()) return growHouseColor(ball, look); // --- plate-redesign --- (one colour for the whole run)
    if (!look || !look.hue || !(view.cap > 0)) return ball.color;
    return rampColor(look.ramp, ball.radius / view.cap);
  }

  /** The contact markers alive at `nowMs` (simulation ms): rings fading out over the lifetime, under the balls (`cx`, `cy`: the picture's centre, for the house look's ring). */
  drawMarkers(ctx: CanvasRenderingContext2D, view: GrowView, look: GrowLook, nowMs: number, color: string, cx = NaN, cy = NaN) {
    const life = 1000 * look.markerLife;
    if (!look.markers || !(life > 0)) return;
    const m = view.markers;
    // --- plate-redesign --- the house look: one 3 px ring in the wall colour, widening once from the contact, inside the picture
    const h = houseFrame();
    if (h) {
      const span = Math.max(GROW_HOUSE_MARKER.minMs, life);
      const from = GROW_HOUSE_MARKER.from * h.side;
      const to = GROW_HOUSE_MARKER.to * h.side;
      for (let i = 0; i < m.count; i++) {
        const age = nowMs - m.ts[i];
        if (age < 0 || age >= span) continue;
        // a full disc hits the same spot step after step: the newest ring there alone, not a pile of them
        let again = false;
        for (let j = 0; j < m.count && !again; j++) again = m.ts[j] > m.ts[i] && m.ts[j] <= nowMs && Math.hypot(m.xs[j] - m.xs[i], m.ys[j] - m.ys[i]) < from;
        if (again) continue;
        drawHouseRing(ctx, m.xs[i], m.ys[i], from, Number.isFinite(cx) && Number.isFinite(cy) ? houseRingReach(m.xs[i], m.ys[i], from, to, cx, cy, h) : to, age / span, h);
      }
      return;
    }
    ctx.save();
    ctx.lineWidth = MARKER_LINE;
    ctx.strokeStyle = color;
    for (let i = 0; i < m.count; i++) {
      const age = nowMs - m.ts[i];
      if (age < 0 || age >= life) continue;
      const f = age / life;
      ctx.globalAlpha = 0.9 * (1 - f);
      ctx.beginPath();
      ctx.arc(m.xs[i], m.ys[i], MARKER_START_R + MARKER_GROW_R * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- grow-fill-clip ---
  /**
   * Under the balls: the ring's inside washed with `color` (stronger as the ball covers more of it) and the meter round the
   * ring from the top – a faint track, the covered share in `color`, flaring white at a fill.
   */
  drawWorld(ctx: CanvasRenderingContext2D, view: GrowView, balls: readonly Ball[], nowMs: number, color: string, cx: number, cy: number) {
    const R = view.ring;
    if (!(R > 0)) return;
    if (houseFrame()) return; // --- plate-redesign --- (the house look: no wash, no halo, no meter: the disc and the head block's counter)
    const f = growMeterShare(view, balls); // --- review fix (B5) --- (full within 1.5 px of the cap)
    const fill = lastFillOf(view);
    const burst = fill >= 0 ? growBurstAt(nowMs - fill) : null;
    ctx.save();
    // the halo round the ring, stronger as it fills (one gradient a frame: the colour moves with the ball's size)
    if (f > 0.02 && typeof ctx.createRadialGradient === "function") {
      const halo = ctx.createRadialGradient(cx, cy, R, cx, cy, 1.45 * R);
      halo.addColorStop(0, color);
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = GROW_HALO_MAX * f;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.45 * R, 0, Math.PI * 2);
      ctx.arc(cx, cy, R, 0, Math.PI * 2, true);
      ctx.fill();
    }
    ctx.globalAlpha = GROW_WASH_MIN + (GROW_WASH_MAX - GROW_WASH_MIN) * f;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    const lw = Math.max(2, GROW_METER_WIDTH * R);
    const mr = R + 0.9 * lw;
    ctx.lineCap = "round";
    ctx.lineWidth = lw;
    ctx.globalAlpha = GROW_METER_TRACK;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, mr, 0, Math.PI * 2);
    ctx.stroke();
    const pulse = pulseOf(view, nowMs); // --- grow-chimes --- (the meter flashes white at a milestone too)
    if (f > 0.002) {
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = burst !== null || (pulse !== null && pulse < 0.35) ? "#ffffff" : color;
      ctx.beginPath();
      ctx.arc(cx, cy, mr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, f));
      ctx.stroke();
    }
    // --- grow-chimes --- the milestones' ticks across the meter: faint ahead, lit once passed
    ctx.lineCap = "butt";
    ctx.lineWidth = Math.max(1.5, 0.28 * lw);
    ctx.strokeStyle = "#ffffff";
    for (const m of GROW_MILESTONES) {
      const a = -Math.PI / 2 + Math.PI * 2 * m;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      ctx.globalAlpha = f >= m ? 0.9 : 0.35;
      ctx.beginPath();
      ctx.moveTo(cx + (mr - 0.85 * lw) * c, cy + (mr - 0.85 * lw) * sn);
      ctx.lineTo(cx + (mr + 0.85 * lw) * c, cy + (mr + 0.85 * lw) * sn);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Over the balls: the share's number and a fill's burst – the ring flashing white and a shockwave leaving it in the ball's
   * colour. `balls` are the run's balls (the share while growing; without them it reads 0 % until the hold).
   */
  drawEffects(ctx: CanvasRenderingContext2D, view: GrowView, nowMs: number, color: string, cx: number, cy: number, balls: readonly Ball[] = []) {
    const R = view.ring;
    // --- plate-redesign --- the house look: a quarter passed and a fill as the ring's own moment, flat (no number here)
    const h = houseFrame();
    if (h) {
      if (!(R > 0)) return;
      const reach = houseRingReach(cx, cy, R, R + 0.09 * h.side, cx, cy, h);
      const fillAt = lastFillOf(view);
      const fillAge = fillAt >= 0 ? nowMs - fillAt : -1;
      if (fillAge >= 0 && drawHouseRimPulse(ctx, cx, cy, R, fillAge, reach, h, GROW_HOUSE_SWELL.fill) > 0) return;
      if (view.milestoneMs >= 0 && pulseOf(view, nowMs) !== null) drawHouseRimPulse(ctx, cx, cy, R, nowMs - view.milestoneMs, reach, h, GROW_HOUSE_SWELL.quarter);
      return;
    }
    // --- review fix (B5) --- the number "63%" inside the ring under its top edge, white over the ball (no words: it reads the same
    // in every language): clear of the captions' band over the ring, and only where a fill can happen
    const pulse = R > 0 ? pulseOf(view, nowMs) : null; // --- grow-chimes ---
    if (R > 0 && growShowsShare(view)) {
      const f = growMeterShare(view, balls);
      // (--- grow-chimes --- popping at a milestone: bigger from the same top edge)
      const pop = pulse !== null ? 1 + (GROW_PULSE_POP - 1) * (1 - pulse) * (1 - pulse) : 1;
      const fs = Math.max(12, 0.16 * R) * pop;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.font = clipFont(Math.round(fs)); // --- plate-redesign --- (the clip's face)
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(2, 0.14 * fs);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.65)";
      const text = `${Math.floor(100 * Math.min(1, f) + 1e-9)}%`;
      const ty = cy - R + 0.1 * R;
      ctx.strokeText(text, cx, ty);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, cx, ty);
      ctx.restore();
    }
    // --- grow-chimes --- a milestone's pulse: the rim flashing white and a ring leaving it in the ball's colour
    if (pulse !== null) {
      const eq = 1 - (1 - pulse) * (1 - pulse) * (1 - pulse);
      ctx.save();
      if (pulse < 0.3) {
        ctx.globalAlpha = 0.6 * (1 - pulse / 0.3);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(2, 0.03 * R);
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.8 * (1 - pulse);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, (0.04 - 0.03 * eq) * R);
      ctx.beginPath();
      ctx.arc(cx, cy, R * (1 + 0.3 * eq), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const fill = lastFillOf(view);
    const p = fill >= 0 && R > 0 ? growBurstAt(nowMs - fill) : null;
    if (p === null) return;
    ctx.save();
    // the flash: the whole ring white, fading over the first third
    if (p < 0.35) {
      ctx.globalAlpha = 0.55 * (1 - p / 0.35);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.02, 0, Math.PI * 2);
      ctx.fill();
    }
    // two shockwaves out of the ring, the second a beat behind
    for (const lag of [0, 0.18]) {
      const q = (p - lag) / (1 - lag);
      if (q <= 0) continue;
      const eq = 1 - (1 - q) * (1 - q) * (1 - q);
      ctx.globalAlpha = 0.85 * (1 - q);
      ctx.strokeStyle = lag === 0 ? "#ffffff" : color;
      ctx.lineWidth = Math.max(2, (0.06 - 0.04 * eq) * R);
      ctx.beginPath();
      ctx.arc(cx, cy, R * (1 + 0.55 * eq), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  // --- end grow-fill-clip ---

  /** The balls as flat discs in their colours (the hold and the shrink always flat: the loop's solid disc). */
  drawBodies(ctx: CanvasRenderingContext2D, balls: readonly Ball[], view: GrowView, look: GrowLook | null) {
    for (const ball of balls) {
      if (!(ball.radius > 0)) continue;
      ctx.fillStyle = this.colorOf(ball, view, look);
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Mirrors the run onto the canvas element (data-grow-*): the law, the phase, the fills, the seams, the cycle, the bounces. */
export function writeGrowDataset(view: GrowView, balls: readonly Ball[], set: (key: string, value: string) => void) {
  set("growLaw", view.law);
  set("growFill", view.onFill);
  set("growPhase", view.phase);
  set("growFills", String(view.fills));
  set("growFirstFill", view.firstFillMs >= 0 ? (view.firstFillMs / 1000).toFixed(3) : "");
  set("growSeams", String(view.seams));
  set("growCycle", view.cycleSec > 0 ? view.cycleSec.toFixed(3) : "");
  set("growBounces", String(view.bounces));
  set("growTotalBounces", String(view.totalBounces));
  set("growRadius", balls.length > 0 ? balls[0].radius.toFixed(2) : "");
  set("growCap", view.cap.toFixed(2));
  set("growStart", view.startRadius.toFixed(2));
  set("growMarkers", String(view.markers.count));
  set("growFull", view.cap > 0 ? (100 * growCoverage(balls, view.cap)).toFixed(1) : ""); // --- grow-fill-clip --- (the meter's share, %)
}
