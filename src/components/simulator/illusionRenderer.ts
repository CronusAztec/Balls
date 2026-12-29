import type { Ball } from "@/lib/physics/types";
import { linePhase, linePosition, rollingCircleCentre, type IllusionView } from "@/lib/physics/modes/illusion";
import type { IllusionPattern } from "@/lib/physics/illusionPatterns";
import type { WobbleLayer } from "./wobbleRenderer";
import { CLIP, clipLine, clipMix } from "@/lib/clipLook"; // --- plate-redesign ---
import { drawHouseDisc, drawHouseWiden, houseNoteColor, houseSettle, houseStruck } from "./houseEvents"; // --- plate-redesign ---
import { HOUSE_CROWD_TAILS, drawHouseRimPulse } from "./houseFeed"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---
import { textFont } from "./clipType"; // --- plate-redesign ---

/**
 * Canvas drawing of the Circle Illusion mode (feature jdm-illusions; lib/physics/modes/illusion.ts): the stage of each
 * type under the bodies – the big circle with the diameters and the hidden rolling circle (lines), the ring walls,
 * bands and rails (rings), the fixed arena and the moving hollow circles (nested), the white arena with the paint of the
 * balls stroked into an offscreen layer and the picture's reveal (whitespace) – then the bodies (balls with their note
 * flash, the innermost nested circle, the painters) and, in screen space, the alignment / reveal flash and the paint
 * counter. Every circle a ball can hit is traced through the `WobbleLayer`, so it wobbles where it was hit. Called from
 * Canvas.tsx inside the camera transform (stage, bodies) and outside it (overlay). Positions come from the mode's view;
 * the paint layer is only ever extended (new path points since the last frame), never redrawn, except after a restart
 * or a canvas resize.
 */

export interface IllusionRenderOptions {
  /** The canvas' wall colour function (rainbow walls apply), with an optional alpha. */
  wallColor: (index: number, alpha?: number) => string;
  /** Rainbow walls are on: the ring walls take the colours of their rings. */
  rainbow: boolean;
  wallThickness: number;
  showGlow: boolean;
  showTrails: boolean;
  trailThickness: number;
  /** Device pixel ratio of the canvas (the paint layer is kept in device pixels). */
  dpr: number;
  /** Simulation time of the frame (ms): the flashes and the reveal are timed by it, so a pause freezes them. */
  nowMs: number;
}

/** Translated words of the overlay. */
export interface IllusionLabels {
  revealed: string;
  painted: (pct: number) => string;
}

const TWO_PI = Math.PI * 2;
/** How long a ball stays brightened after its note (simulation ms). */
export const NOTE_FLASH_MS = 220;
/** How long the screen flash of a ring alignment lasts (simulation ms). */
export const ALIGN_FLASH_MS = 520;
/** Length of the whitespace reveal: the last white specks fade, the picture lights up (simulation ms). */
export const REVEAL_MS = 1400;
/** The white the arena starts as. */
const PAPER = "#f4f4f5";
// --- plate-redesign --- the house look (lib/clipLook.ts): what a struck thing gains, and the reveal's one ring
/** A struck ball's swell (× its radius), a struck spoke's and a struck wall's (× their weight). */
export const ILLUSION_HOUSE_SWELL = { ball: 0.45, spoke: 1.6, wall: 0.8 } as const;
/** Half the stretch of the rim a ball's touch makes heavier (rad). */
export const ILLUSION_HOUSE_TOUCH = 0.2;
/** How far the reveal's one ring widens off the big circle, as a share of the room to the edge of the square. */
export const ILLUSION_HOUSE_REACH = 0.8;

/**
 * The hook of a type that hides nothing (the rings, the nested circles) in place of the mode's own, "What is hiding here?",
 * which the lines answer with their circle and the white spaces with their picture; "" for those two.
 */
export function illusionHouseHook(type: IllusionView["type"], labels: { illusionHookRings?: string; illusionHookNested?: string }): string {
  return (type === "rings" ? labels.illusionHookRings : type === "nested" ? labels.illusionHookNested : "") ?? "";
}

/** The rings' counter: the seconds until every ball is back in line (a whole cycle at the start and at each line-up). */
export function illusionHouseSecondsToLine(view: Pick<IllusionView, "cycleSec" | "timeSec">): number {
  if (!(view.cycleSec > 0)) return 0;
  return view.cycleSec - (Math.max(0, view.timeSec) % view.cycleSec);
}
// --- end plate-redesign ---
// --- illusion-stage ---
/** The staged build: a joining ball's pop (s), its burst ring (s), the reveal's fade-in of the rolling circle (s) and its burst (s). */
export const STAGE_POP_SEC = 0.35;
export const STAGE_BURST_SEC = 0.5;
export const STAGE_REVEAL_SEC = 0.6;
export const STAGE_REVEAL_BURST_SEC = 0.9;
/** A joined ball's comet tail along its line: how far back it reaches (s) and its alpha. */
export const STAGE_TAIL_SEC = 0.14;
export const STAGE_TAIL_ALPHA = 0.45;
/** A waiting track's alpha (its ball not joined yet), a joined one's, and the reveal flash's peak. */
export const STAGE_WAITING_ALPHA = 0.1;
export const STAGE_TRACK_ALPHA = 0.32;
export const STAGE_FLASH = 0.32;
/** (D2 review) A ghost touch's dot: its fill's alpha at its brightest (its ring at full). */
export const STAGE_GHOST_FILL = 0.55;

/** How far ball `i` of a staged build has appeared at `nowMs` (0 before it joins, 1 a moment after); 1 without the staged build. */
export function stageAppear(view: IllusionView, i: number, nowMs: number): number {
  if (!view.staged) return 1;
  const since = nowMs / 1000 - (view.joinSec[i] ?? 0);
  return since < 0 ? 0 : Math.min(1, since / 0.12);
}

/** How far the staged build's tracks have faded (0 before `fadeSec`, 1 at the reveal), and its reveal has come in (0 before, 1 after STAGE_REVEAL_SEC). */
export function stageFade(view: IllusionView, nowMs: number): number {
  if (!view.staged || view.fadeSec < 0) return 0;
  const t = nowMs / 1000;
  return t <= view.fadeSec ? 0 : t >= view.revealSec ? 1 : (t - view.fadeSec) / Math.max(1e-6, view.revealSec - view.fadeSec);
}
export function stageReveal(view: IllusionView, nowMs: number): number {
  if (!view.staged || view.revealSec < 0) return 0;
  const since = nowMs / 1000 - view.revealSec;
  return since < 0 ? 0 : Math.min(1, since / STAGE_REVEAL_SEC);
}
// --- end illusion-stage ---

/** Simulation ms since the step count `step` was reached (Infinity for −1). */
export function stepAgeMs(view: IllusionView, step: number, nowMs: number): number {
  if (step < 0) return Infinity;
  return nowMs - step * (view.stepMs > 0 ? view.stepMs : 1000 / 60);
}

/** 1 right after body i's note, fading to 0 over `NOTE_FLASH_MS`. */
export function noteFlash(view: IllusionView, i: number, nowMs: number): number {
  const age = stepAgeMs(view, view.lastHitStep[i], nowMs);
  return age >= 0 && age < NOTE_FLASH_MS ? 1 - age / NOTE_FLASH_MS : 0;
}

/** Progress (0–1) of the whitespace reveal at `nowMs`; 0 before it. */
export function revealProgress(view: IllusionView, nowMs: number): number {
  if (view.revealAtMs < 0) return 0;
  return Math.max(0, Math.min(1, (nowMs - view.revealAtMs) / REVEAL_MS));
}

interface PaintLayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  size: number;
  generation: number;
  pathVersion: number;
  radius: number;
  dpr: number;
  /** --- plate-redesign --- The colour the disc was filled in (the white, or the house look's wall colour): another one repaints it. */
  paper: string;
  /** Floats of each painter's path already stroked into the layer. */
  stamped: Int32Array;
}

/** Adds the white-space shapes of `pattern` (discs, closed outlines, thick strokes) to the current path / draws them. */
function fillPattern(ctx: CanvasRenderingContext2D, pattern: IllusionPattern, style: string) {
  ctx.fillStyle = style;
  ctx.strokeStyle = style;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const d of pattern.discs) {
    ctx.moveTo(d.x + d.r, d.y);
    ctx.arc(d.x, d.y, d.r, 0, TWO_PI);
  }
  for (const p of pattern.polygons) {
    ctx.moveTo(p.points[0], p.points[1]);
    for (let i = 2; i < p.points.length; i += 2) ctx.lineTo(p.points[i], p.points[i + 1]);
    ctx.closePath();
  }
  ctx.fill();
  for (const p of pattern.polygons) {
    ctx.lineWidth = p.thickness;
    ctx.beginPath();
    ctx.moveTo(p.points[0], p.points[1]);
    for (let i = 2; i < p.points.length; i += 2) ctx.lineTo(p.points[i], p.points[i + 1]);
    ctx.closePath();
    ctx.stroke();
  }
  for (const s of pattern.strokes) {
    ctx.lineWidth = s.thickness;
    ctx.beginPath();
    ctx.moveTo(s.points[0], s.points[1]);
    for (let i = 2; i < s.points.length; i += 2) ctx.lineTo(s.points[i], s.points[i + 1]);
    ctx.stroke();
  }
}

/** One per draw loop: the whitespace paint layer and the scratch lists live here. */
export class IllusionLayer {
  private paint: PaintLayer | null = null;
  private readonly faceList: Ball[] = [];
  private readonly point = { x: 0, y: 0 };

  /** Under the bodies: the circles, rings, tracks, reveal lines and the paint of the type. */
  drawStage(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    if (view.count === 0) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // --- plate-redesign --- the house look: flat lines on the ground, nothing lit
    const house = houseFrame();
    if (house) {
      if (view.type === "lines") this.houseLines(ctx, view, o, wobble, house);
      else if (view.type === "rings") this.houseRings(ctx, view, o, wobble, house);
      else if (view.type === "nested") this.houseNested(ctx, view, o, wobble, house);
      else this.houseWhitespace(ctx, view, o, wobble, house);
      ctx.restore();
      return;
    }
    // --- end plate-redesign ---
    if (view.type === "lines") this.stageLines(ctx, view, o, wobble);
    else if (view.type === "rings") this.stageRings(ctx, view, o, wobble);
    else if (view.type === "nested") this.stageNested(ctx, view, o, wobble);
    else this.stageWhitespace(ctx, view, o, wobble);
    ctx.restore();
  }

  /** The bodies: balls with their note flash (lines, rings), the innermost circle (nested), the painters (whitespace). */
  drawBodies(ctx: CanvasRenderingContext2D, balls: readonly Ball[], view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    if (view.count === 0) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // --- plate-redesign ---
    const house = houseFrame();
    if (house) {
      this.houseBodies(ctx, balls, view, o, wobble, house);
      ctx.restore();
      return;
    }
    // --- end plate-redesign ---
    if (view.type === "nested") {
      const i = view.count - 1;
      if (o.showTrails && balls[i]) this.trail(ctx, balls[i], view.colors[i], view.r[i], o);
      this.body(ctx, view, i, o, wobble, i + 1);
    } else {
      const fade = view.type === "whitespace" ? 1 - revealProgress(view, o.nowMs) : 1;
      if (fade > 0.01) {
        ctx.globalAlpha = fade;
        // (A lines ball's trail would only retrace its diameter: the rings' zig-zags are worth a tail.)
        if (o.showTrails && view.type === "rings") for (let i = 0; i < view.count && i < balls.length; i++) this.trail(ctx, balls[i], view.colors[i], view.r[i], o);
        if (view.staged) this.stagedBodies(ctx, view, o); // --- illusion-stage ---
        else for (let i = 0; i < view.count; i++) this.body(ctx, view, i, o, null, -1);
      }
    }
    ctx.restore();
  }

  /** Screen space: the flash of a ring alignment and of the whitespace reveal, the paint counter and "REVEALED!". */
  drawOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, view: IllusionView, nowMs: number, labels: IllusionLabels) {
    if (view.count === 0) return;
    // --- plate-redesign --- the house look: no light over the frame (an alignment and a reveal are a ring off the rim,
    // drawn with the stage), and the paint's share and "Revealed." are the head block's (Canvas.tsx hands them over)
    if (houseFrame()) return;
    let flash = 0;
    if (view.type === "rings") {
      const age = stepAgeMs(view, view.lastAlignStep, nowMs);
      if (age >= 0 && age < ALIGN_FLASH_MS) flash = 0.22 * (1 - age / ALIGN_FLASH_MS);
    } else if (view.type === "whitespace" && view.revealAtMs >= 0) {
      const age = nowMs - view.revealAtMs;
      if (age >= 0 && age < ALIGN_FLASH_MS) flash = 0.28 * (1 - age / ALIGN_FLASH_MS);
    } else if (view.staged && view.revealSec >= 0) {
      // --- illusion-stage --- the reveal's flash
      const age = nowMs - 1000 * view.revealSec;
      if (age >= 0 && age < ALIGN_FLASH_MS) flash = STAGE_FLASH * (1 - age / ALIGN_FLASH_MS);
    }
    if (flash > 0.005) {
      ctx.save();
      ctx.globalAlpha = flash;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    if (view.type !== "whitespace") return;
    const f = view.field;
    const fs = Math.max(13, 0.034 * f.side);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (view.revealAtMs < 0) {
      // The paint counter at the bottom of the square, clear of the picture in the middle.
      const text = labels.painted(Math.min(99, Math.floor(100 * view.coverage)));
      ctx.font = textFont(fs, 700); // --- plate-redesign --- (the clip's shared type, in every look)
      const w = ctx.measureText(text).width + 1.2 * fs;
      const h = 1.5 * fs;
      // Inside the arena near the bottom, clear of the picture (every picture stays within 0.62 of the radius).
      const y = view.cy + 0.84 * view.radius;
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = "#000000";
      roundRect(ctx, f.cx - w / 2, y - h / 2, w, h, h / 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, f.cx, y);
    } else {
      const p = Math.min(1, (nowMs - view.revealAtMs) / 400);
      const big = 1.6 * fs * (0.8 + 0.2 * p);
      ctx.globalAlpha = Math.max(0, p);
      ctx.font = textFont(big, 900); // --- plate-redesign ---
      ctx.lineWidth = Math.max(3, 0.12 * big);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
      const y = view.cy - 0.82 * view.radius;
      ctx.strokeText(labels.revealed, f.cx, y);
      ctx.fillStyle = "#a3e635";
      ctx.shadowColor = "#a3e635";
      ctx.shadowBlur = 18;
      ctx.fillText(labels.revealed, f.cx, y);
    }
    ctx.restore();
  }

  /** The balls the ball characters are drawn on: the innermost circle of the nested type, every ball otherwise (a reused list). */
  faceBalls(balls: readonly Ball[], view: IllusionView, nowMs = Infinity): readonly Ball[] {
    if (view.staged) {
      // --- illusion-stage --- only the balls that have joined
      this.faceList.length = 0;
      for (let i = 0; i < view.count && i < balls.length; i++) if (stageAppear(view, i, nowMs) >= 1) this.faceList.push(balls[i]);
      return this.faceList;
    }
    if (view.type !== "nested") return balls;
    this.faceList.length = 0;
    const inner = balls[view.count - 1];
    if (inner) this.faceList.push(inner);
    return this.faceList;
  }

  /* ------------------------------------------------------------ the types */

  private rim(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer, index: number, x: number, y: number, r: number, color: string, width: number) {
    if (o.showGlow) {
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = color;
      ctx.lineWidth = width * 4;
      ctx.beginPath();
      wobble.traceCircle(ctx, index, x, y, r);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    wobble.traceCircle(ctx, index, x, y, r);
    ctx.stroke();
  }

  private stageLines(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    if (view.staged) {
      this.stageBuild(ctx, view, o, wobble); // --- illusion-stage ---
      return;
    }
    const n = view.count;
    const A = view.amplitude;
    // A faint disc so the illusion reads as "inside the circle".
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = o.wallColor(0);
    ctx.beginPath();
    ctx.arc(view.cx, view.cy, view.radius, 0, TWO_PI);
    ctx.fill();
    if (view.settings.tracks) {
      ctx.lineWidth = Math.max(1, 0.4 * o.wallThickness + 0.8);
      for (let i = 0; i < n; i++) {
        const a = linePhase(i, n) + view.rotation;
        const dx = A * Math.cos(a);
        const dy = A * Math.sin(a);
        ctx.globalAlpha = 0.22 + 0.3 * noteFlash(view, i, o.nowMs);
        ctx.strokeStyle = view.colors[i];
        ctx.beginPath();
        ctx.moveTo(view.cx - dx, view.cy - dy);
        ctx.lineTo(view.cx + dx, view.cy + dy);
        ctx.stroke();
      }
    }
    this.rim(ctx, view, o, wobble, 0, view.cx, view.cy, view.radius, o.wallColor(0), Math.max(2, o.wallThickness + 1));
    if (view.settings.reveal) {
      // The hidden circle: radius A/2, rolling inside the big one; its centre and the spoke to it show the roll.
      rollingCircleCentre(view.theta, A, view.rotation, this.point);
      const x = view.cx + this.point.x;
      const y = view.cy + this.point.y;
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.arc(x, y, A / 2, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(view.cx, view.cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, 0.012 * view.radius), 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- illusion-stage ---
  /**
   * The staged build's stage: the disc lit from the middle, every diameter waiting dim in its ball's colour until the ball joins
   * (a flash as it does), a ghost touch's dot on the rim, the tracks fading out before the reveal, then the rolling circle: the
   * dashed circle, the rainbow polygon through the balls, its centre and spoke, and a burst as it comes in.
   */
  private stageBuild(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    const n = view.count;
    const A = view.amplitude;
    const t = o.nowMs / 1000;
    const fade = stageFade(view, o.nowMs);
    const reveal = stageReveal(view, o.nowMs);
    // the disc, lit from the middle in the rim's colour
    const disc = ctx.createRadialGradient(view.cx, view.cy, 0, view.cx, view.cy, view.radius);
    disc.addColorStop(0, o.wallColor(0, 0.2));
    disc.addColorStop(1, o.wallColor(0, 0.04));
    ctx.globalAlpha = 1;
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(view.cx, view.cy, view.radius, 0, TWO_PI);
    ctx.fill();
    if (view.settings.tracks && fade < 1) {
      ctx.lineWidth = Math.max(1.5, 0.6 * o.wallThickness + 1.2);
      for (let i = 0; i < n; i++) {
        const a = linePhase(i, n) + view.rotation;
        const dx = A * Math.cos(a);
        const dy = A * Math.sin(a);
        const since = t - view.joinSec[i];
        const joinFlash = since >= 0 && since < STAGE_BURST_SEC ? 1 - since / STAGE_BURST_SEC : 0;
        ctx.globalAlpha = (since < 0 ? STAGE_WAITING_ALPHA : Math.min(1, STAGE_TRACK_ALPHA + 0.3 * noteFlash(view, i, o.nowMs) + 0.6 * joinFlash)) * (1 - fade);
        ctx.strokeStyle = view.colors[i];
        ctx.beginPath();
        ctx.moveTo(view.cx - dx, view.cy - dy);
        ctx.lineTo(view.cx + dx, view.cy + dy);
        ctx.stroke();
      }
    }
    this.rim(ctx, view, o, wobble, 0, view.cx, view.cy, view.radius, o.wallColor(0), Math.max(2, o.wallThickness + 1));
    // a ghost touch: the slot of a ball still to come lights a dot on the rim in its colour
    const ghostAge = stepAgeMs(view, view.lastGhostStep, o.nowMs);
    if (ghostAge >= 0 && ghostAge < 1.5 * NOTE_FLASH_MS) {
      const k = 1 - ghostAge / (1.5 * NOTE_FLASH_MS);
      const r = view.r[view.ghostBall] ?? 4;
      // (D2 review) bright: a filled dot in the waiting ball's colour inside its ring, so an empty spoke visibly asks to be filled
      const gx = view.cx + A * Math.cos(view.ghostAngle);
      const gy = view.cy + A * Math.sin(view.ghostAngle);
      ctx.fillStyle = view.colors[view.ghostBall] ?? "#ffffff";
      ctx.globalAlpha = STAGE_GHOST_FILL * k;
      ctx.beginPath();
      ctx.arc(gx, gy, 0.8 * r, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = k;
      ctx.strokeStyle = view.colors[view.ghostBall] ?? "#ffffff";
      ctx.lineWidth = Math.max(2, 0.35 * r);
      ctx.beginPath();
      ctx.arc(gx, gy, r * (0.8 + 0.7 * (1 - k)), 0, TWO_PI);
      ctx.stroke();
    }
    if (reveal > 0) {
      rollingCircleCentre(view.theta, A, view.rotation, this.point);
      const x = view.cx + this.point.x;
      const y = view.cy + this.point.y;
      // the circle's light, its rainbow polygon through the balls (in index order round the circle), the dashed circle
      ctx.globalAlpha = 0.1 * reveal;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, A / 2, 0, TWO_PI);
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, 0.5 * o.wallThickness + 1);
      ctx.globalAlpha = 0.55 * reveal;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        ctx.strokeStyle = view.colors[i];
        ctx.beginPath();
        ctx.moveTo(view.x[i], view.y[i]);
        ctx.lineTo(view.x[j], view.y[j]);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.9 * reveal;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(2.5, 0.8 * o.wallThickness + 1.5);
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(x, y, A / 2, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.45 * reveal;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(view.cx, view.cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 0.9 * reveal;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2.5, 0.015 * view.radius), 0, TWO_PI);
      ctx.fill();
      // the burst as it comes in
      const since = t - view.revealSec;
      if (since >= 0 && since < STAGE_REVEAL_BURST_SEC) {
        const p = since / STAGE_REVEAL_BURST_SEC;
        ctx.globalAlpha = 0.8 * (1 - p);
        ctx.lineWidth = Math.max(2, 6 * (1 - p));
        ctx.beginPath();
        ctx.arc(x, y, (A / 2) * (1 + 0.6 * p), 0, TWO_PI);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The staged build's balls: each from its join with a comet tail along its line, popping in with a burst ring in its colour. */
  private stagedBodies(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions) {
    const t = o.nowMs / 1000;
    const alpha = ctx.globalAlpha;
    // the tails: where each ball was STAGE_TAIL_SEC ago on its line (the phase runs back with the clock), to where it is
    if (view.cycleSec > 0 && !view.finished) {
      const back = view.theta - (view.direction * 2 * Math.PI * STAGE_TAIL_SEC) / view.cycleSec;
      ctx.lineCap = "round";
      for (let i = 0; i < view.count; i++) {
        if (stageAppear(view, i, o.nowMs) < 1) continue;
        linePosition(back, i, view.count, view.amplitude, view.rotation, this.point);
        ctx.globalAlpha = alpha * STAGE_TAIL_ALPHA;
        ctx.strokeStyle = view.colors[i];
        ctx.lineWidth = 1.3 * view.r[i];
        ctx.beginPath();
        ctx.moveTo(view.cx + this.point.x, view.cy + this.point.y);
        ctx.lineTo(view.x[i], view.y[i]);
        ctx.stroke();
      }
    }
    for (let i = 0; i < view.count; i++) {
      const appear = stageAppear(view, i, o.nowMs);
      if (appear <= 0) continue;
      const since = t - view.joinSec[i];
      const pop = since < STAGE_POP_SEC ? 1 + 0.6 * (1 - since / STAGE_POP_SEC) : 1;
      if (since < STAGE_BURST_SEC) {
        const p = since / STAGE_BURST_SEC;
        ctx.globalAlpha = alpha * 0.8 * (1 - p);
        ctx.strokeStyle = view.colors[i];
        ctx.lineWidth = Math.max(1.5, 0.3 * view.r[i] * (1 - p) + 1);
        ctx.beginPath();
        ctx.arc(view.x[i], view.y[i], view.r[i] * (1.4 + 2.6 * p), 0, TWO_PI);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha * appear;
      this.body(ctx, view, i, o, null, -1, pop);
    }
    ctx.globalAlpha = alpha;
  }
  // --- end illusion-stage ---

  // --- plate-redesign --- the house look
  /** How far the one ring of a reveal or an alignment may widen off a circle of `radius`: inside the square. */
  private houseReach(view: IllusionView, radius: number): number {
    const room = Math.max(0, 0.5 * view.field.side - radius);
    return radius + ILLUSION_HOUSE_REACH * room;
  }

  /**
   * The lines, staged or not: the big circle in the wall colour at the look's line (the start's strike is on it), every
   * diameter a ghost hair (one whose ball has not joined yet, fainter), struck to the wall colour and heavier by its ball's
   * touch, with that stretch of the rim; a ghost touch as a hollow ring; and the rolling circle in vermilion, flat, with its
   * centre and spoke: it comes in as the tracks go, and the big circle throws one ring.
   */
  private houseLines(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer, h: HouseFrame) {
    const n = view.count;
    const A = view.amplitude;
    const t = o.nowMs / 1000;
    const fade = stageFade(view, o.nowMs);
    const reveal = view.staged ? stageReveal(view, o.nowMs) : view.settings.reveal ? 1 : 0;
    ctx.globalAlpha = 1;
    ctx.lineCap = "butt";
    if (view.settings.tracks && fade < 1) {
      for (let i = 0; i < n; i++) {
        const a = linePhase(i, n) + view.rotation;
        const dx = A * Math.cos(a);
        const dy = A * Math.sin(a);
        const since = view.staged ? t - view.joinSec[i] : Infinity;
        const struck = since < 0 ? 0 : Math.max(houseStruck(stepAgeMs(view, view.lastHitStep[i], o.nowMs)), houseStruck(1000 * since, 1000 * STAGE_BURST_SEC));
        const rest = since < 0 ? CLIP.hatch : CLIP.ghost;
        const color = houseSettle(h.color, rest, struck);
        ctx.strokeStyle = fade > 0 ? clipMix(color, h.ground, fade) : color;
        ctx.lineWidth = h.hair * (1 + ILLUSION_HOUSE_SWELL.spoke * struck);
        ctx.beginPath();
        ctx.moveTo(view.cx - dx, view.cy - dy);
        ctx.lineTo(view.cx + dx, view.cy + dy);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = h.color;
    ctx.lineWidth = h.line;
    ctx.beginPath();
    wobble.traceCircle(ctx, 0, view.cx, view.cy, view.radius);
    ctx.stroke();
    // a touch: that stretch of the rim, heavier while the note sounds
    for (let i = 0; i < n; i++) {
      const struck = houseStruck(stepAgeMs(view, view.lastHitStep[i], o.nowMs));
      if (struck <= 0 || stageAppear(view, i, o.nowMs) < 1) continue;
      const at = Math.atan2(view.y[i] - view.cy, view.x[i] - view.cx);
      ctx.lineWidth = h.line * (1 + ILLUSION_HOUSE_SWELL.wall * struck);
      ctx.beginPath();
      ctx.arc(view.cx, view.cy, view.radius, at - ILLUSION_HOUSE_TOUCH, at + ILLUSION_HOUSE_TOUCH);
      ctx.stroke();
    }
    // a ghost touch: the slot of a ball still to come, a hollow ring where it would have touched
    const ghostAge = stepAgeMs(view, view.lastGhostStep, o.nowMs);
    if (view.staged && ghostAge >= 0 && ghostAge < 1.5 * NOTE_FLASH_MS) {
      const k = 1 - ghostAge / (1.5 * NOTE_FLASH_MS);
      const r = view.r[view.ghostBall] ?? 4;
      ctx.strokeStyle = clipMix(h.ground, CLIP.dim, k);
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      ctx.arc(view.cx + A * Math.cos(view.ghostAngle), view.cy + A * Math.sin(view.ghostAngle), r * (0.8 + 0.7 * (1 - k)), 0, TWO_PI);
      ctx.stroke();
    }
    if (reveal > 0) {
      rollingCircleCentre(view.theta, A, view.rotation, this.point);
      const x = view.cx + this.point.x;
      const y = view.cy + this.point.y;
      const ink = reveal < 1 ? clipMix(h.ground, CLIP.vermilion, reveal) : CLIP.vermilion;
      ctx.strokeStyle = reveal < 1 ? clipMix(h.ground, CLIP.dim, reveal) : CLIP.dim;
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      ctx.moveTo(view.cx, view.cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = h.line;
      ctx.beginPath();
      ctx.arc(x, y, A / 2, 0, TWO_PI);
      ctx.stroke();
      drawHouseDisc(ctx, x, y, Math.max(h.hair, 0.016 * view.radius), ink);
      // the reveal lands: the big circle is struck and throws its one ring
      if (view.staged) drawHouseRimPulse(ctx, view.cx, view.cy, view.radius, 1000 * (t - view.revealSec), this.houseReach(view, view.radius), h, 1.4, CLIP.vermilion);
    }
    ctx.globalAlpha = 1;
  }

  /** The weight of a ring wall: the look's line, thinner where the rings are too narrow to hold it. */
  private houseWall(view: IllusionView, h: HouseFrame): number {
    const b = view.boundaries;
    const band = view.count > 0 ? (b[view.count] - b[0]) / view.count : 0;
    return Math.max(h.hair, Math.min(h.line, 0.2 * band));
  }

  /** The wall (its index) ring ball `k` is nearer to: the one its last note struck. */
  private houseStruckWall(view: IllusionView, k: number): number {
    const b = view.boundaries;
    const d = Math.hypot(view.x[k] - view.cx, view.y[k] - view.cy);
    return d - b[k] < b[k + 1] - d ? k : k + 1;
  }

  /**
   * The rings: every wall waits in the wall colour mixed into the ground and is struck to the whole colour, heavier, by
   * the ball that touched it (the outermost is whole from the start); the rails ghost hairs; an alignment strikes the outer
   * wall, which throws one ring.
   */
  private houseRings(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer, h: HouseFrame) {
    const K = view.count;
    const b = view.boundaries;
    const weight = this.houseWall(view, h);
    const start = h.line / Math.max(1e-6, houseWallRest(h)); // (the start's strike, as the look's line carries it)
    ctx.globalAlpha = 1;
    ctx.lineCap = "butt";
    if (view.settings.tracks) {
      ctx.strokeStyle = CLIP.ghost;
      ctx.lineWidth = h.hair;
      for (let k = 0; k < K; k++) {
        const a = view.ringAngle[k];
        ctx.beginPath();
        ctx.moveTo(view.cx + b[k] * Math.cos(a), view.cy + b[k] * Math.sin(a));
        ctx.lineTo(view.cx + b[k + 1] * Math.cos(a), view.cy + b[k + 1] * Math.sin(a));
        ctx.stroke();
      }
    }
    for (let j = 0; j <= K; j++) {
      let struck = 0;
      for (let k = Math.max(0, j - 1); k <= j && k < K; k++) {
        const s = houseStruck(stepAgeMs(view, view.lastHitStep[k], o.nowMs));
        if (s > struck && this.houseStruckWall(view, k) === j) struck = s;
      }
      ctx.strokeStyle = j === K ? h.color : houseSettle(h.color, h.waiting, struck);
      ctx.lineWidth = weight * start * (1 + ILLUSION_HOUSE_SWELL.wall * struck);
      ctx.beginPath();
      wobble.traceCircle(ctx, j, view.cx, view.cy, b[j]);
      ctx.stroke();
    }
    if (view.settings.reveal) {
      ctx.strokeStyle = CLIP.dim;
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      for (let k = 0; k < K; k++) {
        if (k === 0) ctx.moveTo(view.x[k], view.y[k]);
        else ctx.lineTo(view.x[k], view.y[k]);
      }
      ctx.stroke();
    }
    drawHouseRimPulse(ctx, view.cx, view.cy, b[K], stepAgeMs(view, view.lastAlignStep, o.nowMs), this.houseReach(view, b[K]), h);
    ctx.globalAlpha = 1;
  }

  /** The nested circles: the arena and every hollow circle an outline in the wall colour, heavier while its collision sounds. */
  private houseNested(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer, h: HouseFrame) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = h.color;
    ctx.lineWidth = h.line;
    ctx.beginPath();
    wobble.traceCircle(ctx, 0, view.layerX[0], view.layerY[0], view.layerR[0]);
    ctx.stroke();
    for (let i = 1; i < view.layerCount - 1; i++) {
      const struck = houseStruck(stepAgeMs(view, view.lastHitStep[i - 1], o.nowMs));
      ctx.lineWidth = h.line * (1 + ILLUSION_HOUSE_SWELL.wall * struck);
      ctx.beginPath();
      wobble.traceCircle(ctx, i, view.layerX[i], view.layerY[i], view.layerR[i]);
      ctx.stroke();
    }
  }

  /**
   * The hidden picture: the arena a flat disc of the wall colour that the painters rub out to the ground; at the reveal
   * the specks they missed go, the picture turns vermilion, flat, and the rim throws one ring.
   */
  private houseWhitespace(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer, h: HouseFrame) {
    const layer = this.ensurePaint(view, o.dpr, h.color);
    const R = view.radius;
    const p = revealProgress(view, o.nowMs);
    if (layer) {
      this.stampPaths(layer, view);
      ctx.globalAlpha = 1 - p;
      if (ctx.globalAlpha > 0.004) ctx.drawImage(layer.canvas, view.cx - R - 1, view.cy - R - 1, layer.size / layer.dpr, layer.size / layer.dpr);
    }
    ctx.globalAlpha = 1;
    if (view.pattern && p > 0) fillPattern(ctx, view.pattern, p < 1 ? clipMix(h.color, CLIP.vermilion, p) : CLIP.vermilion);
    ctx.lineCap = "butt";
    ctx.strokeStyle = h.color;
    ctx.lineWidth = h.line;
    ctx.beginPath();
    wobble.traceCircle(ctx, 0, view.cx, view.cy, R);
    ctx.stroke();
    if (view.revealAtMs >= 0) drawHouseRimPulse(ctx, view.cx, view.cy, R, o.nowMs - view.revealAtMs, this.houseReach(view, R), h, 1.4, CLIP.vermilion);
  }

  /**
   * The bodies: flat discs that swell with their note and keep their colour (the lines' balls the wall colour, a staged one
   * from its join, with one ring as it pops in; the rings' balls on the ramp by their ring; the innermost nested circle and
   * the painters vermilion, the painters shrinking away through the reveal).
   */
  private houseBodies(ctx: CanvasRenderingContext2D, balls: readonly Ball[], view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer, h: HouseFrame) {
    const t = o.nowMs / 1000;
    ctx.globalAlpha = 1;
    if (view.type === "nested") {
      const i = view.count - 1;
      const struck = houseStruck(stepAgeMs(view, view.lastHitStep[i], o.nowMs));
      ctx.fillStyle = CLIP.vermilion;
      ctx.beginPath();
      wobble.traceCircle(ctx, i + 1, view.x[i], view.y[i], view.r[i] * (1 + 0.5 * ILLUSION_HOUSE_SWELL.ball * struck));
      ctx.fill();
      return;
    }
    const left = view.type === "whitespace" ? 1 - revealProgress(view, o.nowMs) : 1;
    if (left <= 0.01) return;
    if (view.type === "rings" && o.showTrails && view.count <= HOUSE_CROWD_TAILS) {
      // (a tail for a few balls only: the look's crowd rule)
      ctx.lineWidth = h.hair;
      for (let i = 0; i < view.count && i < balls.length; i++) {
        const trail = balls[i].trail;
        const len = trail.length;
        if (len < 2) continue;
        ctx.strokeStyle = clipMix(h.ground, this.houseBall(view, i, h), 0.5);
        ctx.beginPath();
        for (let p = 0; p < len; p++) {
          const pt = trail[(balls[i].trailIndex + p) % len];
          if (p === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }
    }
    for (let i = 0; i < view.count; i++) {
      if (stageAppear(view, i, o.nowMs) <= 0) continue;
      const color = this.houseBall(view, i, h);
      const since = view.staged ? t - view.joinSec[i] : Infinity;
      const pop = since < STAGE_POP_SEC ? 1 + 0.6 * (1 - since / STAGE_POP_SEC) : 1;
      if (view.staged) drawHouseWiden(ctx, view.x[i], view.y[i], 1000 * since, 1.2 * view.r[i], 4 * view.r[i], color, h.hair, 1000 * STAGE_BURST_SEC);
      const struck = houseStruck(stepAgeMs(view, view.lastHitStep[i], o.nowMs));
      drawHouseDisc(ctx, view.x[i], view.y[i], view.r[i] * pop * left * (1 + ILLUSION_HOUSE_SWELL.ball * struck), color);
    }
  }

  /** Body i's colour in the house look: it says what the body is, and never changes on a hit. */
  private houseBall(view: IllusionView, i: number, h: HouseFrame): string {
    if (view.type === "rings") return houseNoteColor(view.count > 1 ? i / (view.count - 1) : 0);
    return view.type === "lines" ? h.color : CLIP.vermilion;
  }
  // --- end plate-redesign ---

  private stageRings(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    const K = view.count;
    const b = view.boundaries;
    // Bands in the ring colours, brightened on a note.
    for (let k = 0; k < K; k++) {
      const flash = noteFlash(view, k, o.nowMs);
      ctx.globalAlpha = 0.07 + 0.12 * flash;
      ctx.strokeStyle = view.colors[k];
      ctx.lineWidth = 0.96 * (b[k + 1] - b[k]);
      ctx.beginPath();
      ctx.arc(view.cx, view.cy, (b[k] + b[k + 1]) / 2, 0, TWO_PI);
      ctx.stroke();
    }
    const width = Math.max(1, o.wallThickness);
    // With rainbow walls every wall takes the colour of the ring outside it (the outermost the last ring's).
    for (let j = 0; j <= K; j++) this.rim(ctx, view, o, wobble, j, view.cx, view.cy, b[j], o.rainbow ? view.colors[Math.min(j, K - 1)] : o.wallColor(j), width);
    if (view.settings.tracks) {
      ctx.lineWidth = Math.max(2, 0.6 * width + 1);
      for (let k = 0; k < K; k++) {
        const a = view.ringAngle[k];
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = view.colors[k];
        ctx.beginPath();
        ctx.moveTo(view.cx + b[k] * Math.cos(a), view.cy + b[k] * Math.sin(a));
        ctx.lineTo(view.cx + b[k + 1] * Math.cos(a), view.cy + b[k + 1] * Math.sin(a));
        ctx.stroke();
      }
    }
    if (view.settings.reveal) {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < K; k++) {
        if (k === 0) ctx.moveTo(view.x[k], view.y[k]);
        else ctx.lineTo(view.x[k], view.y[k]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private stageNested(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    const width = Math.max(2, o.wallThickness + 1);
    this.rim(ctx, view, o, wobble, 0, view.layerX[0], view.layerY[0], view.layerR[0], o.wallColor(0), width);
    // The hollow circles in between (the innermost is drawn with the bodies).
    for (let i = 1; i < view.layerCount - 1; i++) {
      const body = i - 1;
      const flash = noteFlash(view, body, o.nowMs);
      ctx.globalAlpha = 0.07 + 0.08 * flash;
      ctx.fillStyle = view.colors[body];
      ctx.beginPath();
      wobble.traceCircle(ctx, i, view.layerX[i], view.layerY[i], view.layerR[i]);
      ctx.fill();
      this.rim(ctx, view, o, wobble, i, view.layerX[i], view.layerY[i], view.layerR[i], view.colors[body], width * (1 + 0.6 * flash));
    }
    ctx.globalAlpha = 1;
  }

  private stageWhitespace(ctx: CanvasRenderingContext2D, view: IllusionView, o: IllusionRenderOptions, wobble: WobbleLayer) {
    const layer = this.ensurePaint(view, o.dpr, PAPER);
    const R = view.radius;
    const p = revealProgress(view, o.nowMs);
    if (layer) {
      this.stampPaths(layer, view);
      // The white that is left (the picture, and any speck the balls missed – it fades away during the reveal).
      ctx.globalAlpha = 1 - p;
      if (ctx.globalAlpha > 0.004) ctx.drawImage(layer.canvas, view.cx - R - 1, view.cy - R - 1, layer.size / layer.dpr, layer.size / layer.dpr);
    }
    const pattern = view.pattern;
    if (pattern && p > 0) {
      // The reveal: the picture stays white while the specks fade, then glows in the accent colour.
      ctx.globalAlpha = p;
      fillPattern(ctx, pattern, PAPER);
      const pulse = 0.5 + 0.5 * Math.sin((o.nowMs - view.revealAtMs) / 180);
      ctx.globalAlpha = p * (0.35 + 0.25 * pulse);
      ctx.shadowColor = "#a3e635";
      ctx.shadowBlur = 24;
      fillPattern(ctx, pattern, "#a3e635");
      ctx.shadowBlur = 0;
    }
    this.rim(ctx, view, o, wobble, 0, view.cx, view.cy, R, o.wallColor(0), Math.max(2, o.wallThickness + 1));
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ the paint layer */

  /** The paint layer for the current run and size: a white disc in device pixels, rebuilt after a restart, a resize or a new dpr. */
  private ensurePaint(view: IllusionView, dpr: number, paper: string /* --- plate-redesign --- (the disc's colour) */): PaintLayer | null {
    const R = view.radius;
    const size = Math.max(4, Math.ceil((2 * R + 2) * dpr));
    let layer = this.paint;
    if (!layer || layer.size !== size || layer.dpr !== dpr) {
      if (typeof document === "undefined") return null;
      const canvas = layer?.canvas ?? document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const c = canvas.getContext("2d");
      if (!c) return null;
      layer = { canvas, ctx: c, size, generation: -1, pathVersion: -1, radius: R, dpr, paper, stamped: new Int32Array(0) };
      this.paint = layer;
    }
    if (layer.generation !== view.generation || layer.pathVersion !== view.pathVersion || layer.radius !== R || layer.paper !== paper) {
      const c = layer.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, size, size);
      layer.paper = paper; // --- plate-redesign ---
      c.fillStyle = paper;
      c.beginPath();
      c.arc(size / 2, size / 2, R * dpr, 0, TWO_PI);
      c.fill();
      layer.generation = view.generation;
      layer.pathVersion = view.pathVersion;
      layer.radius = R;
      layer.stamped = new Int32Array(view.count).fill(-1);
    }
    return layer;
  }

  /** Strokes every painter's path points added since the last frame out of the white (one path per painter, round joins). */
  private stampPaths(layer: PaintLayer, view: IllusionView) {
    const c = layer.ctx;
    const ox = view.cx - view.radius - 1;
    const oy = view.cy - view.radius - 1;
    const s = layer.dpr;
    c.globalCompositeOperation = "destination-out";
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = 2 * view.painterRadius * s;
    c.strokeStyle = "#000000";
    c.fillStyle = "#000000";
    for (let j = 0; j < view.count && j < view.paths.length; j++) {
      const path = view.paths[j];
      const len = view.pathLen[j];
      if (len < 2) continue;
      // `stamped` is the float index of the last point already stroked (−1: none yet).
      let from = layer.stamped[j];
      if (from < 0) {
        // The first point: a dab where the painter started.
        c.beginPath();
        c.arc((path[0] - ox) * s, (path[1] - oy) * s, view.painterRadius * s, 0, TWO_PI);
        c.fill();
        from = 0;
      }
      if (len - 2 > from) {
        c.beginPath();
        c.moveTo((path[from] - ox) * s, (path[from + 1] - oy) * s);
        for (let p = from + 2; p < len; p += 2) c.lineTo((path[p] - ox) * s, (path[p + 1] - oy) * s);
        c.stroke();
      }
      // Keep the last point: the next frame's stroke starts from it.
      layer.stamped[j] = len - 2;
    }
    c.globalCompositeOperation = "source-over";
  }

  /* ------------------------------------------------------------ bodies */

  private trail(ctx: CanvasRenderingContext2D, ball: Ball, color: string, radius: number, o: IllusionRenderOptions) {
    const len = ball.trail.length;
    if (len < 2) return;
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.3;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, radius * o.trailThickness * 0.8);
    ctx.beginPath();
    for (let i = 0; i < len; i++) {
      const pt = ball.trail[(ball.trailIndex + i) % len];
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.globalAlpha = alpha;
  }

  /** Body i: glow, disc (wobbling when `wall` ≥ 0 – the innermost nested circle), highlight and the note flash ring. */
  private body(ctx: CanvasRenderingContext2D, view: IllusionView, i: number, o: IllusionRenderOptions, wobble: WobbleLayer | null, wall: number, scale = 1 /* --- illusion-stage --- a joining ball's pop */) {
    const x = view.x[i];
    const y = view.y[i];
    const r = view.r[i] * scale;
    const color = view.colors[i];
    const flash = noteFlash(view, i, o.nowMs);
    const alpha = ctx.globalAlpha;
    if (o.showGlow || flash > 0) {
      const glow = ctx.createRadialGradient(x, y, 0.5 * r, x, y, r * (2 + flash));
      glow.addColorStop(0, color);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = alpha * (o.showGlow ? 0.35 + 0.4 * flash : 0.45 * flash);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * (2 + flash), 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    if (wobble && wall >= 0) wobble.traceCircle(ctx, wall, x, y, r);
    else ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
    const hl = ctx.createRadialGradient(x - 0.3 * r, y - 0.3 * r, 0, x - 0.3 * r, y - 0.3 * r, r);
    hl.addColorStop(0, "rgba(255, 255, 255, 0.5)");
    hl.addColorStop(0.5, "rgba(255, 255, 255, 0.1)");
    hl.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = hl;
    ctx.fill();
    if (flash > 0.02) {
      ctx.globalAlpha = alpha * 0.85 * flash;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1.5, 0.18 * r);
      ctx.beginPath();
      ctx.arc(x, y, r * (1.15 + 0.35 * (1 - flash)), 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = alpha;
    }
  }
}

// --- plate-redesign ---
/** The look's line at rest, without the start's strike on it (what `h.line` settles to). */
function houseWallRest(h: HouseFrame): number {
  return clipLine(h.side);
}
// --- end plate-redesign ---

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
