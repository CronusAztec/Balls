/*
 * --- plate-redesign --- Mode Lab in the house look (lib/clipLook.ts): a Blueprint's arena with the tile shell kept, the rim
 * and the rings in the wall colour, the pegs, bumpers, bars and spinners as bone shapes, no floor glow, no lit doorway, no
 * wash over the arena. blueprintRenderer.ts calls these in place of its own drawing while the look is open (`houseFrame()`).
 *
 * A Blueprint's look decides. A colour its look names is drawn as named: a palette entry the author wrote, the spec's own
 * background. A colour its look leaves to the language's default palette is the ordered set's colour of the same name
 * (`blueprintHouseColor()`): the default red is vermilion, blue cobalt, green viridian, gold amber, purple violet, cyan
 * teal, so "Green wins" is still said of green balls. The balls' colours are decided in the runtime (src/lib/blueprint/**,
 * a core zone this file only reads), so they are mapped here, at draw time; nothing in the language, the runtime or the
 * catalog changes.
 *
 * Draw only, on the run's clock (`view.clockSec`), so a pause holds it and the fast export replays it.
 */
import { CLIP, clipAlpha, clipLine, clipLuminance } from "@/lib/clipLook";
// (the language's own words reach this file through the renderer alone: tests/blueprintSchema.test.ts lists who may read
// src/lib/blueprint. The two files import each other, so nothing here reads them while the module loads)
import { DEFAULTS, DEFAULT_PALETTE, WALL_HALF, ballLabel, type BlueprintView } from "./blueprintRenderer";
import { clipFont, fillTabular } from "./clipType";
import { drawHouseWiden, houseStruck, houseSwell } from "./houseEvents";
import { HOUSE_START } from "./houseFeed";
import type { HouseFrame } from "./ringHouseRenderer";

const TWO_PI = Math.PI * 2;

/** The ordered set's colour for each colour of the language's default palette, by name: red, blue, green, gold, purple, cyan. */
export const BLUEPRINT_HOUSE_SET: readonly string[] = [CLIP.vermilion, CLIP.cobalt, CLIP.viridian, CLIP.amber, CLIP.violet, CLIP.teal];
/** How long a broken ring's pieces fly (s of the run) and how far out (× its radius): blueprintRenderer.ts' RING_BREAK_SEC and RING_SHARD_SPREAD. */
export const BLUEPRINT_HOUSE_BREAK = { sec: 0.55, spread: 0.2, pieces: 14 } as const;
/** How long a struck peg stays swollen (s of the run): blueprintRenderer.ts' PEG_GLOW_SEC, a little longer so the swell reads. */
export const BLUEPRINT_HOUSE_PEG_SEC = 0.34;
/** The spec's flash as one ring: how long it widens (ms of the run) and between which shares of the arena's radius. */
export const BLUEPRINT_HOUSE_FLASH = { ms: 300, from: 0.05, to: 0.2 } as const;
/** A ball that changed team throws one ring in its new colour: how long (ms), and between which multiples of its radius. */
export const BLUEPRINT_HOUSE_PULSE = { ms: 400, from: 1.2, to: 3 } as const;

let byDefault: Map<string, string> | null = null;

/** A colour of a Blueprint in the house look: a colour of the default palette is the set's colour of that name, any other colour is the author's and stays. */
export function blueprintHouseColor(hex: string): string {
  byDefault ??= new Map(DEFAULT_PALETTE.map((entry, i) => [entry.toLowerCase(), BLUEPRINT_HOUSE_SET[i] ?? entry]));
  return byDefault.get(typeof hex === "string" ? hex.toLowerCase() : "") ?? hex;
}

const palettes = new WeakMap<readonly string[], string[]>();

/** A Blueprint's palette in the house look, entry by entry (kept by the palette's identity: a frame builds none). */
export function blueprintHousePalette(palette: readonly string[]): string[] {
  let mapped = palettes.get(palette);
  if (!mapped) {
    mapped = palette.map(blueprintHouseColor);
    palettes.set(palette, mapped);
  }
  return mapped;
}

/** Whether the spec's look names its own background (anything but the language's default): then the arena's floor is that colour, flat. */
export function blueprintHouseFloor(background: string): string | null {
  return typeof background === "string" && background.toLowerCase() !== DEFAULTS.look.background.toLowerCase() ? background : null;
}

/** The first ring still standing: the next to break, drawn in the wall colour while the others wait (-1: none stands). */
export function blueprintHouseNextRing(alive: ArrayLike<number | boolean>): number {
  for (let i = 0; i < alive.length; i++) if (alive[i]) return i;
  return -1;
}

/** The floor (only one the look names), the pegs, bumpers and bars: under the tiles. */
export function drawBlueprintHouseField(ctx: CanvasRenderingContext2D, view: BlueprintView, h: HouseFrame): void {
  const bp = view.bp;
  const w = view.world;
  if (!bp || !w) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  const floor = blueprintHouseFloor(bp.look.background);
  if (floor) {
    ctx.fillStyle = floor;
    ctx.beginPath();
    if (w.shape === "box") ctx.rect(w.cx - w.R, w.cy - w.R, 2 * w.R, 2 * w.R);
    else ctx.arc(w.cx, w.cy, w.R, 0, TWO_PI);
    ctx.fill();
  }
  // pegs: bone discs, a struck one larger for a moment; a bumper (a peg that kicks) is a ring, so the two read apart
  const t = view.clockSec;
  for (let i = 0; i < w.pegX.length; i++) {
    const struck = houseStruck((t - w.pegHitAt[i]) * 1000, BLUEPRINT_HOUSE_PEG_SEC * 1000);
    const r = w.pegR[i];
    if (w.pegKick[i] === 0) {
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.arc(w.pegX[i], w.pegY[i], r * houseSwell(struck, 0.6), 0, TWO_PI);
      ctx.fill();
    } else {
      const weight = Math.max(h.hair, 0.3 * r) * houseSwell(struck, 1);
      ctx.strokeStyle = h.color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.arc(w.pegX[i], w.pegY[i], Math.max(0.5, r - weight / 2), 0, TWO_PI);
      ctx.stroke();
    }
  }
  ctx.lineCap = "round";
  ctx.strokeStyle = h.color;
  for (let i = 0; i < w.barAx.length; i++) {
    ctx.lineWidth = Math.max(1, 2 * w.barHalf[i]);
    ctx.beginPath();
    ctx.moveTo(w.barAx[i], w.barAy[i]);
    ctx.lineTo(w.barBx[i], w.barBy[i]);
    ctx.stroke();
  }
  ctx.restore();
}

/** The spinners, the rings (or the rim with its exits, or the box): over the tiles, under the balls. `lw` is the wall's weight. */
export function drawBlueprintHouseWalls(ctx: CanvasRenderingContext2D, view: BlueprintView, h: HouseFrame, lw: number): void {
  const bp = view.bp;
  const w = view.world;
  if (!bp || !w) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  // spinners: a bone bar round a hub the ground's colour
  ctx.lineCap = "round";
  for (let i = 0; i < w.spinX.length; i++) {
    const c = Math.cos(w.spinAngle[i]) * w.spinLen[i];
    const s = Math.sin(w.spinAngle[i]) * w.spinLen[i];
    ctx.strokeStyle = h.color;
    ctx.lineWidth = Math.max(1, 2 * w.spinHalf[i]);
    ctx.beginPath();
    ctx.moveTo(w.spinX[i] - c, w.spinY[i] - s);
    ctx.lineTo(w.spinX[i] + c, w.spinY[i] + s);
    ctx.stroke();
    ctx.fillStyle = h.ground;
    ctx.beginPath();
    ctx.arc(w.spinX[i], w.spinY[i], Math.max(1, 0.5 * w.spinHalf[i]), 0, TWO_PI);
    ctx.fill();
  }
  ctx.lineCap = "butt";
  if (w.shape === "rings") drawRings(ctx, view, h, lw);
  if (w.shape === "box") {
    const x = w.cx - w.R - WALL_HALF;
    const side = 2 * (w.R + WALL_HALF);
    ctx.strokeStyle = h.color;
    ctx.lineWidth = lw;
    ctx.strokeRect(x, w.cy - w.R - WALL_HALF, side, side);
  } else if (w.shape !== "rings" || w.ringRim) drawRim(ctx, view, h, lw);
  ctx.restore();
}

/** The rim: whole, or its arcs between the exits, each opening between two short posts; the ghost of the largest ball that still fits. */
function drawRim(ctx: CanvasRenderingContext2D, view: BlueprintView, h: HouseFrame, lw: number): void {
  const w = view.world!;
  const r = w.R + WALL_HALF;
  const n = w.exitAt.length;
  ctx.strokeStyle = h.color;
  ctx.lineWidth = lw;
  ctx.lineCap = "butt";
  if (n === 0) {
    ctx.beginPath();
    ctx.arc(w.cx, w.cy, r, 0, TWO_PI);
    ctx.stroke();
    return;
  }
  const start = (i: number) => (((w.exitAt[i] + w.rimAngle - w.exitHalf[i]) % TWO_PI) + TWO_PI) % TWO_PI;
  const order: number[] = [];
  for (let i = 0; i < n; i++) order.push(i);
  order.sort((a, b) => start(a) - start(b));
  for (let q = 0; q < n; q++) {
    const i = order[q];
    const j = order[(q + 1) % n];
    const from = start(i) + 2 * w.exitHalf[i];
    let to = start(j);
    if (to <= from) to += TWO_PI;
    if (to - from > 1e-3) {
      ctx.beginPath();
      ctx.arc(w.cx, w.cy, r, from, to);
      ctx.stroke();
    }
  }
  // the posts: a short bar across the rim at both edges of every opening (inside the reach the old posts had)
  // (their reach is the settled line's, so the run's start does not push them out of the picture)
  const post = 2.2 * Math.min(lw, clipLine(h.side)) + 3;
  ctx.beginPath();
  for (let q = 0; q < n; q++) {
    for (const a of [start(q), start(q) + 2 * w.exitHalf[q]]) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.moveTo(w.cx + (r - post) * c, w.cy + (r - post) * s);
      ctx.lineTo(w.cx + (r + post) * c, w.cy + (r + post) * s);
    }
  }
  ctx.stroke();
  // a game that ends when no ball fits through any more: the largest ball that still fits, as a hairline in the widest opening
  if (!view.bp!.finish.any.some((c) => c.when === "count" && c.what === "fit")) return;
  const fit = w.exitFitRadius();
  if (!(fit > 0) || fit > 0.5 * w.R) return;
  let widest = 0;
  for (const half of w.exitHalf) widest = Math.max(widest, Math.min(half, Math.PI / 2));
  ctx.strokeStyle = CLIP.dim;
  ctx.lineWidth = h.hair;
  for (let i = 0; i < n; i++) {
    if (Math.min(w.exitHalf[i], Math.PI / 2) < widest - 1e-9) continue;
    const mid = w.exitAt[i] + w.rimAngle;
    const d = w.R - fit;
    ctx.beginPath();
    ctx.arc(w.cx + d * Math.cos(mid), w.cy + d * Math.sin(mid), fit, 0, TWO_PI);
    ctx.stroke();
  }
}

/** The rings: the next to break in the wall colour, the others waiting; a broken one flies apart in flat pieces over a hairline where it stood, then is gone. */
function drawRings(ctx: CanvasRenderingContext2D, view: BlueprintView, h: HouseFrame, lw: number): void {
  const w = view.world!;
  const t = view.clockSec;
  const next = blueprintHouseNextRing(w.ringAlive);
  // (the run's start makes a line heavier, never more than a share of the room between two rings: houseFeed.ts)
  let room = Infinity;
  for (let i = 1; i < w.ringR.length; i++) room = Math.min(room, Math.abs(w.ringR[i] - w.ringR[i - 1]));
  lw = Math.max(Math.min(lw, clipLine(h.side)), Math.min(lw, HOUSE_START.room * room));
  for (let i = 0; i < w.ringR.length; i++) {
    const r = w.ringR[i];
    if (w.ringAlive[i]) {
      const gap = w.ringGapAt[i];
      ctx.strokeStyle = i === next ? h.color : h.waiting;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(w.cx, w.cy, r, gap + w.ringGapHalf, gap - w.ringGapHalf + TWO_PI);
      ctx.stroke();
      continue;
    }
    const age = t - w.ringBrokeAt[i];
    if (!(w.ringBrokeAt[i] >= 0) || !(age >= 0) || age >= BLUEPRINT_HOUSE_BREAK.sec) continue; // (a ring long gone leaves nothing: a late frame is the balls' alone)
    const u = age / BLUEPRINT_HOUSE_BREAK.sec;
    ctx.strokeStyle = CLIP.ghost;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.arc(w.cx, w.cy, r, 0, TWO_PI);
    ctx.stroke();
    const out = r * (1 + BLUEPRINT_HOUSE_BREAK.spread * (1 - (1 - u) * (1 - u)));
    const step = TWO_PI / BLUEPRINT_HOUSE_BREAK.pieces;
    ctx.strokeStyle = clipAlpha(h.color, 1 - u);
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let k = 0; k < BLUEPRINT_HOUSE_BREAK.pieces; k++) {
      const a = w.ringGapAt[i] + k * step + (k % 2 === 0 ? 0.18 : -0.18) * u;
      const a0 = a + 0.14 * step;
      ctx.moveTo(w.cx + out * Math.cos(a0), w.cy + out * Math.sin(a0));
      ctx.arc(w.cx, w.cy, out, a0, a + 0.86 * step);
    }
    ctx.stroke();
  }
}

/** A team change's ring (`ageMs` after it) in the ball's new colour. */
export function drawBlueprintHousePulse(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, ageMs: number, h: HouseFrame): boolean {
  return drawHouseWiden(ctx, x, y, ageMs, BLUEPRINT_HOUSE_PULSE.from * r, BLUEPRINT_HOUSE_PULSE.to * r, blueprintHouseColor(color), h.hair, BLUEPRINT_HOUSE_PULSE.ms);
}

/** Over the balls: each ball's label (its tier or its hit points) in the shared type, and the spec's flash as one ring where it happened. */
export function drawBlueprintHouseMarks(ctx: CanvasRenderingContext2D, view: BlueprintView, h: HouseFrame): void {
  const w = view.world;
  if (!w) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  if (view.showTiers || view.showHp) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const b of w.balls) {
      if (!b.alive || b.r < 6) continue;
      const text = ballLabel(view, b);
      if (!text) continue;
      const fs = Math.max(8, Math.min(34, 1.05 * b.r));
      ctx.font = clipFont(Number(fs.toFixed(1)), 700);
      // (figures the ground's colour on a light ball, bone on a dark one: no outline)
      ctx.fillStyle = clipLuminance(blueprintHouseColor(b.ball.color)) > 0.22 ? CLIP.ground : CLIP.bone;
      fillTabular(ctx, text, b.x, b.y + 0.05 * fs, "center");
    }
  }
  const age = (view.clockSec - view.flashAtSec) * 1000;
  if (age >= 0 && age < BLUEPRINT_HOUSE_FLASH.ms) {
    const hue = blueprintHouseColor(view.bp?.look.palette[view.flashColor] ?? h.color);
    drawHouseWiden(ctx, view.flashX, view.flashY, age, BLUEPRINT_HOUSE_FLASH.from * w.R, BLUEPRINT_HOUSE_FLASH.to * w.R, hue, h.hair, BLUEPRINT_HOUSE_FLASH.ms);
  }
  ctx.restore();
}
