/*
 * --- plate-redesign --- String Battle's web style in the house look (lib/clipLook.ts): one bone ring, every ball a flat
 * disc of the ordered set (vermilion against cobalt first) with its live threads as a numeral in the ground colour, its
 * threads solid hairlines to flat knots on the ring. A thread that is cut recoils as two hairlines and throws a few flat
 * pieces at the cut; a ball that is knocked out throws pieces and one widening ring, and its threads stay a moment as
 * ghost lines. Under the lives rule a ball carries its lives as small squares. A ball that was just hit and cannot be
 * hit again stands inside a bone ring.
 *
 * stringBattleRenderer.ts calls these while the look is open (`houseFrame()`). No halo, no pulse, no flash, no badge, no
 * panel, no confetti. Draw only, on the battle's simulation clock; what looks random is hashed from a burst's own seed.
 */
import { SB_BURST_MS, ghostLifeMs, type StringBattleView } from "@/lib/physics/modes/stringBattle";
import type { Ball } from "@/lib/physics/types";
import { CLIP } from "@/lib/clipLook";
import { clipFont, textFont } from "./clipType";
import { drawHousePieces, drawHouseWiden } from "./houseEvents";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseLives } from "./sideHouse";

const TWO_PI = Math.PI * 2;

/** The pieces a cut thread throws at the cut, and a knocked-out ball where it was. */
export const SB_HOUSE_CUT_PIECES = 5;
export const SB_HOUSE_BURST_PIECES = 12;
/** A live thread's weight, in hairlines (a thread is the picture here: it has to read at 390 px). */
export const SB_HOUSE_THREAD = 2;
/** Lives are drawn as squares up to this many (more: the numeral on the ball). */
export const SB_HOUSE_LIVES_MAX = 6;

/** World space, under the balls: the ring, the threads leaving and the live threads with their knots. Returns the live threads drawn. */
export function drawStringBattleHouseStage(
  ctx: CanvasRenderingContext2D,
  view: StringBattleView,
  now: number,
  h: HouseFrame,
  colorOf: (slot: number) => string,
  at: (slot: number) => Ball | null,
): number {
  let threads = 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "round";
  // the ring: one bone line (the run's start is on it: h.line)
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.beginPath();
  ctx.arc(view.cx, view.cy, view.radius + h.line / 2, 0, TWO_PI);
  ctx.stroke();
  // the threads leaving: a cut one recoils to both its ends; a knocked-out ball's stay as ghost lines for their moment
  for (let i = 0; i < view.ghostCount; i++) {
    const g = view.ghosts[i];
    const age = now - g.t0;
    const life = ghostLifeMs(g.kind);
    if (age < 0 || age >= life) continue;
    const t = age / life;
    if (g.kind === "snap") {
      const k = (1 - t) * (1 - t);
      ctx.strokeStyle = colorOf(g.slot);
      ctx.lineWidth = SB_HOUSE_THREAD * h.hair;
      ctx.beginPath();
      ctx.moveTo(g.ax, g.ay);
      ctx.lineTo(g.ax + (g.qx - g.ax) * k, g.ay + (g.qy - g.ay) * k);
      ctx.moveTo(g.bx, g.by);
      ctx.lineTo(g.bx + (g.qx - g.bx) * k, g.by + (g.qy - g.by) * k);
      ctx.stroke();
      drawHousePieces(ctx, g.qx, g.qy, age, SB_HOUSE_CUT_PIECES, i + 1 + Math.round(g.t0), 0.09 * view.radius, 0.035 * view.radius, h.hair, h.color);
    } else {
      ctx.strokeStyle = CLIP.ghost;
      ctx.lineWidth = Math.max(1, h.hair * (1 - t));
      ctx.beginPath();
      ctx.moveTo(g.ax, g.ay);
      ctx.lineTo(g.bx, g.by);
      ctx.stroke();
    }
  }
  // the live threads, a path a ball, and their knots on the ring
  const knot = 1.5 * h.hair;
  for (const f of view.fighters) {
    if (!f.alive || f.strings.length === 0) continue;
    const B = at(f.slot);
    if (!B) continue;
    const color = colorOf(f.slot);
    ctx.strokeStyle = color;
    ctx.lineWidth = SB_HOUSE_THREAD * h.hair;
    ctx.beginPath();
    for (const s of f.strings) {
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(B.x, B.y);
      threads++;
    }
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const s of f.strings) {
      ctx.moveTo(s.ax + knot, s.ay);
      ctx.arc(s.ax, s.ay, knot, 0, TWO_PI);
    }
    ctx.fill();
  }
  ctx.restore();
  return threads;
}

export interface StringBattleHouseBodies {
  /** The figure each slot's ball carries ("-" for a ball that is out), and the slots inside a shield's ring. */
  figures: string[];
  shielded: string;
}

/**
 * World space, in place of the balls: flat discs with their figure (the live threads under the strings rule; the lives as
 * squares over the ball otherwise), the shield's ring, a roster's names and the knockouts.
 */
export function drawStringBattleHouseBodies(
  ctx: CanvasRenderingContext2D,
  view: StringBattleView,
  now: number,
  h: HouseFrame,
  colorOf: (slot: number) => string,
  at: (slot: number) => Ball | null,
  shielded: (slot: number) => boolean,
  nameOf: ((slot: number) => string) | null,
  out: StringBattleHouseBodies,
): StringBattleHouseBodies {
  out.figures.length = 0;
  out.shielded = "";
  const strings = view.settings.life === "strings";
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  for (const f of view.fighters) {
    out.figures[f.slot] = "-";
    if (!f.alive) continue;
    const B = at(f.slot);
    if (!B) continue;
    const r = B.radius;
    const color = colorOf(f.slot);
    // (a rim in the ground colour keeps the disc whole where the threads of others cross it)
    ctx.fillStyle = h.ground;
    ctx.beginPath();
    ctx.arc(B.x, B.y, r + 0.5 * h.hair, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(B.x, B.y, r, 0, TWO_PI);
    ctx.fill();
    if (shielded(f.slot)) {
      out.shielded += `${out.shielded ? "," : ""}${f.slot}`;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      ctx.arc(B.x, B.y, r + 2.2 * h.hair, 0, TWO_PI);
      ctx.stroke();
    }
    const shown = strings ? f.strings.length : f.lives;
    out.figures[f.slot] = String(shown);
    if (!strings && view.settings.lives <= SB_HOUSE_LIVES_MAX) {
      drawHouseLives(ctx, B.x, B.y - r - 0.62 * r, view.settings.lives, f.lives, 0.36 * r, color, h);
    } else {
      const fs = (shown >= 10 ? 1.0 : 1.3) * r;
      ctx.font = clipFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = h.ground;
      ctx.fillText(String(shown), B.x, B.y + 0.36 * fs);
    }
    const name = nameOf ? nameOf(f.slot) : "";
    if (name) {
      const fs = Math.max(9, 0.75 * r);
      ctx.font = textFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = CLIP.dim;
      ctx.fillText(name, B.x, B.y + r + 0.35 * fs);
    }
  }
  // a knockout: flat pieces in the ball's colour and one widening ring, where it was
  for (const burst of view.bursts) {
    const age = now - burst.t0;
    if (age < 0 || age >= SB_BURST_MS) continue;
    drawHousePieces(ctx, burst.x, burst.y, age, SB_HOUSE_BURST_PIECES, burst.seed, 6 * burst.radius, 0.9 * burst.radius, h.line, colorOf(burst.slot), 0, TWO_PI, SB_BURST_MS);
    drawHouseWiden(ctx, burst.x, burst.y, age, burst.radius, Math.min(6 * burst.radius, Math.max(1.5 * burst.radius, view.radius - Math.hypot(burst.x - view.cx, burst.y - view.cy))), h.color, h.hair);
  }
  ctx.restore();
  return out;
}
