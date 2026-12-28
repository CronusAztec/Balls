/*
 * --- plate-redesign --- Territory in the house look (lib/clipLook.ts): the board a field of flat tiles, each side's colour
 * of the ordered set sunk into the ground (vermilion against cobalt first), inside one bone line; a tile that is taken
 * shows its new side's full colour and settles; a bomber's blast is one widening ring and flat pieces, a vortex' whirl two
 * hairline arms; the balls are flat discs with a ground-colour rim (a ghost a ring, an armed bomber inside a bone ring).
 * The band over the board is a ruled score: each side's square, name and share, and the tug bar as a hairline with a tick
 * at its half. Who leads is the head block's counter under that side's square; the winner its verdict.
 *
 * territoryRenderer.ts calls these while the look is open (`houseFrame()`), with its own tile map in the look's colours.
 * No glow, no flash, no jolt, no badge, no confetti. Draw only, on the mode's simulation clock; what looks random is
 * hashed from a blast's own seed.
 */
import {
  TY_FLIP_LOG,
  TY_PEG_RADIUS,
  TY_PEG_STEP,
  TY_POP_MS,
  TY_SHOCK_MS,
  TY_WHIRL_ARMS,
  TY_WHIRL_MS,
  pegLast,
  whirlPoint,
  whirlReach,
  whirlSwept,
  type TerritoryView,
  type WhirlReach,
} from "@/lib/physics/modes/territory";
import type { Ball } from "@/lib/physics/types";
import { visualValue } from "@/lib/unlimited";
import { CLIP, CLIP_UNIT, clipMix } from "@/lib/clipLook";
import { HOUSE_CROWD_TAILS, drawHouseTail } from "./houseFeed";
import { drawHousePieces, drawHouseWiden } from "./houseEvents";
import { clipFont, fillTabular, tabularWidth, textFont } from "./clipType";
import type { HouseFrame } from "./ringHouseRenderer";

const TWO_PI = Math.PI * 2;

/** How much of a side's colour its tiles hold (the rest is the ground): the balls are the full colour on it. */
export const TERRITORY_HOUSE_TILE = 0.46;
/** The steps a taken tile settles through, from its side's full colour to its tile colour. */
export const TERRITORY_HOUSE_POP_STEPS = 6;
/** The pieces a blast throws. */
export const TERRITORY_HOUSE_PIECES = 12;
/** The band's sizes at 1080: its words, the squares before them, and the tug bar's height. */
export const TERRITORY_HOUSE_BAND = { words: 34, square: 24, bar: 8 } as const;

/** A side in the look: its colour, its tile, the steps of a taken tile (full colour first) and its name. */
export interface TerritoryHouseSide {
  color: string;
  tile: string;
  pop: string[];
  name: string;
}

/** The side of `color` on `ground`. */
export function territoryHouseSide(color: string, ground: string, name: string): TerritoryHouseSide {
  const tile = clipMix(ground, color, TERRITORY_HOUSE_TILE);
  const pop: string[] = [];
  for (let k = 0; k < TERRITORY_HOUSE_POP_STEPS; k++) pop.push(clipMix(color, tile, k / TERRITORY_HOUSE_POP_STEPS));
  return { color, tile, pop, name };
}

/**
 * World space, over the tile map: the tiles that just flipped (the ones a blast's wave has not reached yet in their old
 * colour, the taken ones in their side's full colour, settling), the pegs, the board's line, the blasts and the whirls.
 * `waveMs(col, row, flipMs)` is the layer's `blastWaveMs()`. Returns the tiles drawn settling.
 */
export function drawTerritoryHouseStage(
  ctx: CanvasRenderingContext2D,
  view: TerritoryView,
  now: number,
  h: HouseFrame,
  sides: readonly TerritoryHouseSide[],
  waveMs: (col: number, row: number, flipMs: number) => number,
  maxWaveMs: number,
  reach: WhirlReach,
): number {
  const f = view.field;
  let pops = 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  const gap = Math.max(1, 0.07 * f.tile);
  const count = view.flipCount;
  for (let n = count; n >= 1; n--) {
    const k = (view.flipHead - n + TY_FLIP_LOG) % TY_FLIP_LOG;
    const age = now - view.flipMs[k];
    if (age < 0 || age >= TY_POP_MS + maxWaveMs) continue;
    const idx = view.flipTile[k];
    const col = idx % view.cols;
    const row = (idx - col) / view.cols;
    const delay = waveMs(col, row, view.flipMs[k]);
    const x = f.gx + col * f.tile + gap / 2;
    const y = f.gy + row * f.tile + gap / 2;
    if (age < delay) {
      ctx.fillStyle = sides[view.flipFrom[k]]?.tile ?? h.ground;
      ctx.fillRect(x, y, f.tile - gap, f.tile - gap);
      continue;
    }
    const popAge = age - delay;
    if (popAge >= TY_POP_MS) continue;
    const side = sides[view.flipTeam[k]];
    if (!side) continue;
    ctx.fillStyle = side.pop[Math.min(TERRITORY_HOUSE_POP_STEPS - 1, Math.floor((popAge / TY_POP_MS) * TERRITORY_HOUSE_POP_STEPS))];
    ctx.fillRect(x, y, f.tile - gap, f.tile - gap);
    pops++;
  }
  if (view.settings.pegs) {
    ctx.fillStyle = CLIP.ghost;
    const L = TY_PEG_STEP * f.tile;
    const r = Math.max(0.8, TY_PEG_RADIUS * f.tile);
    ctx.beginPath();
    for (let j = 1; j <= pegLast(view.rows); j++) {
      for (let i = 1; i <= pegLast(view.cols); i++) {
        ctx.moveTo(f.gx + i * L + r, f.gy + j * L);
        ctx.arc(f.gx + i * L, f.gy + j * L, r, 0, TWO_PI);
      }
    }
    ctx.fill();
  }
  // the board's line (the run's start is on it: h.line)
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.lineJoin = "miter";
  ctx.strokeRect(f.gx - h.line / 2, f.gy - h.line / 2, f.gridW + h.line, f.gridH + h.line);
  // a bomber's blast: one ring out to its reach, and flat pieces in its side's colour
  ctx.save();
  ctx.beginPath();
  ctx.rect(f.gx, f.gy, f.gridW, f.gridH);
  ctx.clip();
  for (const s of view.shocks) {
    const age = now - s.t0;
    if (age < 0 || age >= TY_SHOCK_MS) continue;
    const x = f.gx + s.u * f.tile;
    const y = f.gy + s.v * f.tile;
    const R = visualValue(s.radius * f.tile);
    drawHouseWiden(ctx, x, y, age, 0.3 * R, 1.2 * R, h.color, h.hair, TY_SHOCK_MS);
    drawHousePieces(ctx, x, y, age, TERRITORY_HOUSE_PIECES, s.seed, 1.5 * R, 0.5 * f.tile, h.line, sides[s.team]?.color ?? h.color, 0, TWO_PI, TY_SHOCK_MS);
  }
  // a vortex' whirl: both arms out to where the sweep has got, one line in its side's colour
  const q = point;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const tb of view.balls) {
    if (!(tb.whirlMs > -Infinity)) continue;
    const age = now - tb.whirlMs;
    if (age < 0 || age >= TY_WHIRL_MS) continue;
    const w = whirlReach(tb.reach, view.cols, view.rows, reach);
    const R = w.reach * f.tile;
    const p = age / TY_WHIRL_MS;
    const x = f.gx + tb.whirlU * f.tile;
    const y = f.gy + tb.whirlV * f.tile;
    const upTo = Math.max(1, whirlSwept(p, w.samples, w.span));
    ctx.beginPath();
    for (let arm = 0; arm < TY_WHIRL_ARMS; arm++) {
      ctx.moveTo(x, y);
      for (let k = 1; k <= upTo; k++) {
        whirlPoint(k, w.samples, arm, tb.whirlAngle, tb.curve, R, q, w.span);
        ctx.lineTo(x + q.x, y + q.y);
      }
    }
    ctx.strokeStyle = sides[tb.team]?.color ?? h.color;
    ctx.lineWidth = Math.max(h.hair, 0.22 * f.tile);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
  return pops;
}
const point = { x: 0, y: 0 };

/** World space, in place of the balls: flat discs in their side's colour with a ground-colour rim, by power. */
export function drawTerritoryHouseBodies(
  ctx: CanvasRenderingContext2D,
  view: TerritoryView,
  balls: readonly Ball[],
  now: number,
  h: HouseFrame,
  sides: readonly TerritoryHouseSide[],
  o: { showTrails: boolean; trailThickness: number; names: boolean },
): void {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  let labelled = 0;
  const first = view.balls.length > 0 ? view.balls[0].id : 0;
  for (let i = 0; i < balls.length; i++) {
    const B = balls[i];
    const team = B.team !== undefined && B.team >= 0 && B.team < view.teams ? B.team : 0;
    const k = B.id - first;
    const tb = k >= 0 && k < view.balls.length && view.balls[k].id === B.id ? view.balls[k] : null;
    const power = tb ? tb.power : "none";
    const r = B.radius;
    const color = sides[team]?.color ?? h.color;
    const dashing = !!tb && power === "painter" && now < tb.dashUntilMs;
    // a tail only where it is an event (a painter's dash) or the balls are few
    if ((dashing || (o.showTrails && balls.length <= HOUSE_CROWD_TAILS)) && B.trail.length > 1) {
      const len = B.trail.length;
      drawHouseTail(ctx, len, (n) => B.trail[(B.trailIndex + n) % len], r, color, o.trailThickness || 0.8, Math.max(1, len - (dashing ? 12 : 7)));
    }
    const rim = Math.max(1, 0.5 * h.hair);
    if (power === "ghost") {
      // a ghost is a ring: it passes through, and the tiles show through it
      ctx.strokeStyle = h.ground;
      ctx.lineWidth = 0.42 * r + 2 * rim;
      ctx.beginPath();
      ctx.arc(B.x, B.y, 0.79 * r, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.42 * r;
      ctx.stroke();
    } else {
      ctx.fillStyle = h.ground;
      ctx.beginPath();
      ctx.arc(B.x, B.y, r + rim, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(B.x, B.y, r, 0, TWO_PI);
      ctx.fill();
      if (tb && tb.armedMs > -Infinity && !view.finished && !view.ate) {
        // an armed bomber: inside a bone ring until it blows
        ctx.strokeStyle = h.color;
        ctx.lineWidth = h.hair;
        ctx.beginPath();
        ctx.arc(B.x, B.y, 1.5 * r, 0, TWO_PI);
        ctx.stroke();
      }
    }
    const bit = 1 << team;
    if (o.names && !(labelled & bit)) {
      labelled |= bit;
      const fs = Math.max(9, 0.95 * r);
      ctx.font = textFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = h.color;
      ctx.fillText(sides[team]?.name ?? "", B.x, B.y - 1.7 * r);
    }
  }
  ctx.restore();
}

/**
 * Screen space, the band over the board: every side's square, name and share as a ruled row (the first from the left, the
 * last from the right), the time left between them, and the tug bar under it, a hairline cut where the sides meet with a
 * bone tick at its half. `pct` is the sides' whole percentages, `clock` the time left ("0:27", "" for none).
 */
export function drawTerritoryHouseBand(ctx: CanvasRenderingContext2D, view: TerritoryView, top: number, h: HouseFrame, sides: readonly TerritoryHouseSide[], pct: readonly number[], clock: string): void {
  const f = view.field;
  const u = f.side / CLIP_UNIT;
  const n = Math.min(sides.length, view.teams);
  if (n === 0) return;
  const x0 = f.gx;
  const w = f.gridW;
  const barH = TERRITORY_HOUSE_BAND.bar * u;
  const barY = top + f.hudHeight - 3.6 * barH; // (clear of the board's line at its heaviest, the start's)
  const base = barY - 1.5 * barH - 0.3 * TERRITORY_HOUSE_BAND.words * u;
  const sq = TERRITORY_HOUSE_BAND.square * u;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.textBaseline = "alphabetic";
  // the words, shrunk together when four sides do not fit the board's width
  let fs = TERRITORY_HOUSE_BAND.words * u;
  const share = (t: number) => `${pct[t] ?? 0}%`;
  const widthAt = (size: number) => {
    let sum = 0;
    for (let t = 0; t < n; t++) {
      ctx.font = textFont(size);
      sum += (sq * size) / (TERRITORY_HOUSE_BAND.words * u) + 0.3 * size + ctx.measureText(sides[t].name).width + 0.3 * size;
      ctx.font = clipFont(size);
      sum += tabularWidth(ctx, share(t)) + 0.8 * size;
    }
    if (clock && n <= 2) {
      ctx.font = clipFont(size, 500);
      sum += tabularWidth(ctx, clock) + 0.8 * size;
    }
    return sum;
  };
  const full = widthAt(fs);
  if (full > w) fs *= w / full;
  const k = fs / (TERRITORY_HOUSE_BAND.words * u);
  const s = sq * k;
  for (let t = 0; t < n; t++) {
    const right = n > 1 && t === n - 1;
    ctx.font = textFont(fs);
    const nameW = ctx.measureText(sides[t].name).width;
    ctx.font = clipFont(fs);
    const pctW = tabularWidth(ctx, share(t));
    const whole = s + 0.3 * fs + nameW + 0.3 * fs + pctW;
    // the column of side t: the first from the left edge, the last to the right edge, the others centred in theirs
    const x = t === 0 ? x0 : right ? x0 + w - whole : x0 + ((t + 0.5) * w) / n - whole / 2;
    ctx.fillStyle = sides[t].color;
    ctx.fillRect(x, base - s + 0.06 * fs, s, s);
    ctx.fillStyle = h.color;
    ctx.textAlign = "left";
    ctx.font = textFont(fs);
    ctx.fillText(sides[t].name, x + s + 0.3 * fs, base);
    ctx.font = clipFont(fs);
    fillTabular(ctx, share(t), x + s + 0.3 * fs + nameW + 0.3 * fs, base, "left");
  }
  if (clock && n <= 2) {
    ctx.font = clipFont(fs, 500);
    ctx.fillStyle = CLIP.dim;
    fillTabular(ctx, clock, x0 + w / 2, base, "center");
  }
  // the tug bar: each side's share of the board, and the half
  let total = 0;
  for (let t = 0; t < n; t++) total += Math.max(0, view.counts[t]);
  let bx = x0;
  for (let t = 0; t < n; t++) {
    const part = total > 0 ? (w * Math.max(0, view.counts[t])) / total : w / n;
    ctx.fillStyle = sides[t].color;
    ctx.fillRect(bx, barY, t === n - 1 ? x0 + w - bx : part, barH);
    bx += part;
  }
  ctx.fillStyle = h.color;
  ctx.fillRect(x0 + w / 2 - h.hair / 2, barY - barH, h.hair, 3 * barH);
  ctx.restore();
}
