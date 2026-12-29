/*
 * --- plate-redesign --- String Battle's circle style in the house look (lib/clipLook.ts): one bone line for the wall (the
 * circle or the hexagon), and the stretch of it a side holds in that side's colour of the ordered set, so the wall is the
 * score. Each fan is fine lines in its ball's pigment; a string that is cut recoils to both its ends, a knocked-out
 * ball's stay a moment as ghost lines. The balls are flat discs: under the strings rule with their strings as a numeral,
 * else with their lives as small squares above them, the one now being cut emptying from the top. Who holds the most of
 * the rim is the head block's counter, the winner its verdict with the share it won on.
 *
 * stringCircleRenderer.ts calls these while the look is open (`houseFrame()`). No flag of a country nobody chose, no glow,
 * no pulse, no flash, no chips, no title in the picture, no confetti. Draw only, on the battle's simulation clock.
 */
import { SB_BURST_MS, ghostLifeMs, type StringBattleView } from "@/lib/physics/modes/stringBattle";
import { SC_RIM_BINS } from "@/lib/physics/modes/stringCircle";
import type { Ball } from "@/lib/physics/types";
import { CLIP, CLIP_SET, clipMix } from "@/lib/clipLook";
import { clipFont, textFont } from "./clipType";
import { drawHousePieces, drawHouseWiden } from "./houseEvents";
import type { HouseFrame } from "./ringHouseRenderer";

const TWO_PI = Math.PI * 2;

/** A fan string's weight in hairlines (1.35 px at 1080), and how much of its colour a line lays over what is under it. */
export const SC_HOUSE_STRING = { weight: 0.45, lay: 0.75 } as const;
/** The stretch of the wall a side holds, in lines: heavier than the wall, so the score reads at 390 px. */
export const SC_HOUSE_HELD = 1.5;
/** Lives are drawn as squares up to this many (more: the numeral on the ball). */
export const SC_HOUSE_LIVES_MAX = 6;
/** The mark at a fresh cut: the share of the string's recoil it stays for. */
const CUT_MARK = 0.35;

/** The layer's own ways to trace its wall: whole at `radius`, and the stretch between two bearings. */
export interface StringCircleWall {
  whole: (ctx: CanvasRenderingContext2D, radius: number) => void;
  stretch: (ctx: CanvasRenderingContext2D, radius: number, from: number, to: number) => void;
}

/** What a frame of the stage drew: fan strings, and stretches of the wall in a side's colour. */
export interface StringCircleHouseStage {
  segments: number;
  arcs: number;
}

/** World space, under the balls: the strings leaving, the fans, the wall and the stretches of it each side holds. */
export function drawStringCircleHouseStage(
  ctx: CanvasRenderingContext2D,
  view: StringBattleView,
  now: number,
  h: HouseFrame,
  colorOf: (slot: number) => string,
  at: (slot: number) => Ball | null,
  wall: StringCircleWall,
  owner: ArrayLike<number>,
  stride: number,
  out: StringCircleHouseStage,
): StringCircleHouseStage {
  out.segments = 0;
  out.arcs = 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  ctx.lineWidth = SC_HOUSE_STRING.weight * h.hair;
  // the fans, a path a side (thinned by the string's serial past the layer's cap, a little heavier then)
  const step = Math.max(1, Math.trunc(stride) || 1);
  ctx.globalAlpha = Math.min(1, SC_HOUSE_STRING.lay * Math.sqrt(step));
  for (const f of view.fighters) {
    if (!f.alive || f.strings.length === 0) continue;
    const B = at(f.slot);
    if (!B) continue;
    ctx.strokeStyle = colorOf(f.slot);
    ctx.beginPath();
    for (let k = f.strings.length - 1; k >= 0; k--) {
      const s = f.strings[k];
      if (step > 1 && (s.serial ?? k) % step !== 0) continue;
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(B.x, B.y);
      out.segments++;
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // the strings leaving: a path a side for the cut ones, one for the knocked out, one for the marks at fresh cuts
  for (const f of view.fighters) {
    let any = false;
    for (let i = 0; i < view.ghostCount; i++) {
      const g = view.ghosts[i];
      const age = now - g.t0;
      if (g.slot !== f.slot || g.kind !== "snap" || age < 0 || age >= ghostLifeMs("snap")) continue;
      const k = 1 - age / ghostLifeMs("snap");
      const kk = k * k;
      if (!any) {
        ctx.beginPath();
        any = true;
      }
      ctx.moveTo(g.ax, g.ay);
      ctx.lineTo(g.ax + (g.qx - g.ax) * kk, g.ay + (g.qy - g.ay) * kk);
      ctx.moveTo(g.bx, g.by);
      ctx.lineTo(g.bx + (g.qx - g.bx) * kk, g.by + (g.qy - g.by) * kk);
    }
    if (!any) continue;
    ctx.strokeStyle = colorOf(f.slot);
    ctx.lineWidth = 2 * SC_HOUSE_STRING.weight * h.hair;
    ctx.stroke();
  }
  ctx.strokeStyle = CLIP.ghost;
  ctx.lineWidth = SC_HOUSE_STRING.weight * h.hair;
  ctx.beginPath();
  ctx.fillStyle = h.color;
  for (let i = 0; i < view.ghostCount; i++) {
    const g = view.ghosts[i];
    const age = now - g.t0;
    if (age < 0 || age >= ghostLifeMs(g.kind)) continue;
    if (g.kind === "dissolve") {
      ctx.moveTo(g.ax, g.ay);
      ctx.lineTo(g.bx, g.by);
    } else if (g.kind === "snap" && age < CUT_MARK * ghostLifeMs("snap")) {
      const s = 1.2 * h.hair;
      ctx.fillRect(g.qx - s / 2, g.qy - s / 2, s, s);
    }
  }
  ctx.stroke();
  // the wall: one bone line, then the stretch each side holds over it (walked from a change of owner, so none is split)
  // (from the fifth side on one of them is bone itself: the wall nobody holds waits then, so that side's stretch still reads)
  ctx.lineJoin = "miter";
  ctx.strokeStyle = view.count > CLIP_SET.indexOf(CLIP.bone) ? h.waiting : h.color;
  ctx.lineWidth = h.line;
  ctx.beginPath();
  wall.whole(ctx, view.radius + h.line / 2);
  ctx.stroke();
  const n = Math.min(SC_RIM_BINS, owner.length);
  if (n > 1) {
    let start = 0;
    while (start < n - 1 && owner[(start + 1) % n] === owner[start]) start++;
    start = (start + 1) % n;
    const bin = TWO_PI / n;
    const held = SC_HOUSE_HELD * h.line;
    ctx.lineWidth = held;
    let from = start;
    for (let k = 1; k <= n; k++) {
      const b = (start + k) % n;
      const prev = (start + k - 1) % n;
      if (k < n && owner[b] === owner[prev]) continue;
      const side = owner[prev];
      if (side >= 0) {
        const a0 = from * bin;
        ctx.strokeStyle = colorOf(side);
        ctx.beginPath();
        wall.stretch(ctx, view.radius + held / 2, a0, a0 + (((prev - from + n) % n) + 1) * bin);
        ctx.stroke();
        out.arcs++;
      }
      from = b;
    }
  }
  ctx.restore();
  return out;
}

/** World space, in place of the balls: flat discs with their figure or their lives, the shield's ring, a roster's names, the knockouts. */
export function drawStringCircleHouseBodies(
  ctx: CanvasRenderingContext2D,
  view: StringBattleView,
  now: number,
  h: HouseFrame,
  colorOf: (slot: number) => string,
  at: (slot: number) => Ball | null,
  shielded: (slot: number) => boolean,
  nameOf: ((slot: number) => string) | null,
): void {
  const c = view.circle;
  const strings = view.settings.life === "strings";
  const lives = Math.max(1, view.settings.lives);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  for (const f of view.fighters) {
    if (!f.alive) continue;
    const B = at(f.slot);
    if (!B) continue;
    const r = B.radius;
    const color = colorOf(f.slot);
    // (a rim in the ground colour lifts the disc off its own fan, whose lines all end here)
    ctx.fillStyle = h.ground;
    ctx.beginPath();
    ctx.arc(B.x, B.y, r + 1.2 * h.hair, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(B.x, B.y, r, 0, TWO_PI);
    ctx.fill();
    if (shielded(f.slot)) {
      ctx.strokeStyle = h.color;
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      ctx.arc(B.x, B.y, r + 2.4 * h.hair, 0, TWO_PI);
      ctx.stroke();
    }
    if (!strings && lives <= SC_HOUSE_LIVES_MAX) {
      const drained = c && c.cut > 0 ? Math.min(1, Math.max(0, (c.toward[f.slot] ?? 0) / c.cut)) : 0;
      // (over the ball, or under it where the wall is that close)
      const up = Math.hypot(B.x - view.cx, B.y - 2.4 * r - view.cy) < (c?.sides === 6 ? 0.8 : 0.95) * view.radius;
      drawLives(ctx, B.x, B.y + (up ? -1.75 : 1.75) * r, lives, f.lives, drained, 0.46 * r, h);
    } else {
      const text = String(strings ? f.strings.length : f.lives);
      const fs = (text.length > 2 ? 0.92 : text.length > 1 ? 1.1 : 1.35) * r;
      ctx.font = clipFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = h.ground;
      ctx.fillText(text, B.x, B.y + 0.36 * fs);
    }
    const name = nameOf ? nameOf(f.slot) : "";
    if (name) {
      const fs = Math.max(9, 0.8 * r);
      ctx.font = textFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.strokeStyle = h.ground;
      ctx.lineWidth = 0.3 * fs;
      ctx.strokeText(name, B.x, B.y + r + 0.35 * fs);
      ctx.fillStyle = h.color;
      ctx.fillText(name, B.x, B.y + r + 0.35 * fs);
    }
  }
  // a knockout: flat pieces in the ball's colour and one widening ring, where it was
  for (const burst of view.bursts) {
    const age = now - burst.t0;
    if (age < 0 || age >= SB_BURST_MS) continue;
    drawHousePieces(ctx, burst.x, burst.y, age, 12, burst.seed, 6 * burst.radius, 0.9 * burst.radius, h.line, colorOf(burst.slot), 0, TWO_PI, SB_BURST_MS);
    const room = view.radius - Math.hypot(burst.x - view.cx, burst.y - view.cy);
    drawHouseWiden(ctx, burst.x, burst.y, age, burst.radius, Math.min(6 * burst.radius, Math.max(1.5 * burst.radius, room)), h.color, h.hair);
  }
  ctx.restore();
}

/**
 * A ball's lives over its fan: squares on a plate of the ground colour (a fan's lines run under them), the lost ones as
 * outlines, the one being cut (the last left) empty from the top by `drained` of it.
 */
function drawLives(ctx: CanvasRenderingContext2D, x: number, y: number, total: number, left: number, drained: number, size: number, h: HouseFrame) {
  const step = 1.45 * size;
  const width = (total - 1) * step + size;
  const x0 = x - width / 2;
  const y0 = y - size / 2;
  const pad = 0.4 * size;
  ctx.fillStyle = h.ground;
  ctx.fillRect(x0 - pad, y0 - pad, width + 2 * pad, size + 2 * pad);
  const hair = Math.min(h.hair, 0.22 * size);
  for (let i = 0; i < total; i++) {
    const sx = x0 + i * step;
    const full = i < left - 1 ? 1 : i === left - 1 ? 1 - drained : 0;
    ctx.strokeStyle = full > 0 ? clipMix(h.color, h.ground, 0.4) : CLIP.ghost;
    ctx.lineWidth = hair;
    if (full < 1) ctx.strokeRect(sx + hair / 2, y0 + hair / 2, size - hair, size - hair);
    if (full > 0) {
      ctx.fillStyle = h.color;
      ctx.fillRect(sx, y0 + size * (1 - full), size, size * full);
    }
  }
}
