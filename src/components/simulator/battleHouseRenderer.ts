/*
 * --- plate-redesign --- Square Battle Royale in the house look (lib/clipLook.ts; the target is drawn in the spec's
 * clip.html): the field a bone line, the ground the zone took hatched, the zone's edge a dotted bone line, every square a
 * flat tile of the ordered set with its health as a numeral in the ground colour and as a hairline over it, a fallen
 * square a ghost outline where it fell, and the winner's colour laid over the ground it kept. arenaRenderer.ts calls
 * these in place of its own drawing while the look is open (`houseFrame()`); Capture the Flag is not drawn here.
 *
 * What a thumb-scroller sees change: a square that is hit swells and settles, a wall that is hit swells
 * and settles, a knockout throws flat pieces of the square and one widening ring and leaves the ghost, the hatch closes
 * in, and the head block's numeral ticks. No glow, no confetti, no word over the picture.
 *
 * Draw only: everything is read from the mode's view and its simulation clock, and what looks random is hashed from the
 * square's own index, so the live canvas, the fast export and the render queue draw the same frame.
 */
import { WALL_BOTTOM, WALL_LEFT, WALL_RIGHT, WALL_TOP, type ArenaView } from "@/lib/physics/modes/arenaGames";
import type { Ball } from "@/lib/physics/types";
import { CLIP, CLIP_SET, CLIP_UNIT, clipMix } from "@/lib/clipLook";
import { clipFont, textFont } from "./clipType";
import { HOUSE_STRIKE, drawHouseStrike, houseSwell } from "./houseFeed";
import { HOUSE_PIECES_MS, HOUSE_WIDEN_MS, drawHousePieces, drawHouseWiden } from "./houseEvents";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseHatch } from "./sideHouse";

const TWO_PI = Math.PI * 2;

/** A hit square swells for this long, settling to its size (simulation ms; the old look's flash lasts as long), by this share of its size. */
export const BATTLE_HOUSE_HIT_MS = 220;
export const BATTLE_HOUSE_HIT_SWELL = 0.3;
/** The zone's dotted edge at 1080: its dash, its gap and its weight. */
export const BATTLE_HOUSE_ZONE = { dash: 4, gap: 14, weight: 4 } as const;
/** How much of the winner's colour lies over the ground it kept. */
export const BATTLE_HOUSE_WON = 0.16;
/** The pieces a knocked-out square throws. */
export const BATTLE_HOUSE_PIECES = 10;

export interface BattleHouseOptions {
  showTrails: boolean;
  /** The health numeral on the tile (off while a ball face covers it). */
  numbers: boolean;
  /** A roster's names under its squares ("" for none). */
  nameOf: ((team: number) => string) | null;
}

function fieldPath(ctx: CanvasRenderingContext2D, view: ArenaView, scale: number, reverse = false): void {
  const f = view.field!;
  if (f.kind === "circle") {
    ctx.moveTo(f.cx + f.radius * scale, f.cy);
    ctx.arc(f.cx, f.cy, f.radius * scale, 0, TWO_PI, reverse);
  } else ctx.rect(f.cx - f.halfW * scale, f.cy - f.halfH * scale, 2 * f.halfW * scale, 2 * f.halfH * scale);
}

/** World space, under the squares: the winner's ground, the hatch, the field, the zone's edge, the struck walls and the power-ups. */
export function drawBattleHouseStage(ctx: CanvasRenderingContext2D, view: ArenaView, h: HouseFrame, colorOf: (team: number) => string): void {
  const f = view.field;
  if (!f) return;
  const now = view.timeMs;
  const z = Math.max(0, Math.min(1, view.zone));
  const u = h.side / CLIP_UNIT;
  const closed = z < 0.999;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  // the winner takes the ground it kept
  if (view.finished && view.winner >= 0) {
    ctx.fillStyle = clipMix(h.ground, colorOf(view.winner), BATTLE_HOUSE_WON); // (one flat colour: the ground a step toward the winner's)
    ctx.beginPath();
    fieldPath(ctx, view, z);
    ctx.fill();
  }
  // lost ground: hatched between the field's edge and the zone's
  if (closed) {
    ctx.save();
    ctx.beginPath();
    fieldPath(ctx, view, 1);
    fieldPath(ctx, view, z);
    ctx.clip("evenodd");
    const R = f.kind === "circle" ? f.radius : Math.max(f.halfW, f.halfH);
    drawHouseHatch(ctx, f.cx - R, f.cy - R, 2 * R, 2 * R, h);
    ctx.restore();
  }
  // the field: one bone line (the run's start is on it: h.line)
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.beginPath();
  fieldPath(ctx, view, 1);
  ctx.stroke();
  // the zone's edge, once it has left the field's: dotted
  if (closed) {
    ctx.lineWidth = BATTLE_HOUSE_ZONE.weight * u;
    ctx.setLineDash([BATTLE_HOUSE_ZONE.dash * u, BATTLE_HOUSE_ZONE.gap * u]);
    ctx.beginPath();
    fieldPath(ctx, view, z);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // a wall that was just hit swells and settles (the zone's edge is the wall the squares meet)
  const hw = f.halfW * z;
  const hh = f.halfH * z;
  const walls = f.kind === "circle" ? 8 : 4;
  for (let w = 0; w < walls; w++) {
    const age = now - view.wallHitMs[w];
    if (!(age >= 0) || age >= HOUSE_STRIKE.ms) continue;
    if (f.kind === "circle") {
      ctx.strokeStyle = h.color;
      ctx.lineWidth = h.line * (1 + (HOUSE_STRIKE.swell - 1) * houseSwell(age, HOUSE_STRIKE.ms));
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, f.radius * z, (w * TWO_PI) / 8, ((w + 1) * TWO_PI) / 8);
      ctx.stroke();
    } else if (w === WALL_TOP) drawHouseStrike(ctx, f.cx - hw, f.cy - hh, f.cx + hw, f.cy - hh, age, h);
    else if (w === WALL_RIGHT) drawHouseStrike(ctx, f.cx + hw, f.cy - hh, f.cx + hw, f.cy + hh, age, h);
    else if (w === WALL_BOTTOM) drawHouseStrike(ctx, f.cx - hw, f.cy + hh, f.cx + hw, f.cy + hh, age, h);
    else if (w === WALL_LEFT) drawHouseStrike(ctx, f.cx - hw, f.cy - hh, f.cx - hw, f.cy + hh, age, h);
  }
  // the power-ups: a bone outline with its sign (a cross heals, a shield shields, a bolt speeds); it waits dimmer before it goes
  for (const p of view.powerUps) {
    const born = Math.min(1, Math.max(0, (now - p.spawnMs) / 250));
    const r = p.r * born;
    if (!(r > 0)) continue;
    const ink = p.expireMs - now < 2000 ? h.waiting : h.color;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TWO_PI);
    ctx.stroke();
    const s = 0.52 * r;
    ctx.beginPath();
    if (p.kind === "heal") {
      const t = 0.3 * s;
      ctx.rect(p.x - t, p.y - s, 2 * t, 2 * s);
      ctx.rect(p.x - s, p.y - t, 2 * s, 2 * t);
    } else if (p.kind === "shield") {
      ctx.moveTo(p.x - 0.85 * s, p.y - 0.8 * s);
      ctx.lineTo(p.x + 0.85 * s, p.y - 0.8 * s);
      ctx.lineTo(p.x + 0.85 * s, p.y + 0.1 * s);
      ctx.lineTo(p.x, p.y + s);
      ctx.lineTo(p.x - 0.85 * s, p.y + 0.1 * s);
      ctx.closePath();
    } else {
      ctx.moveTo(p.x + 0.25 * s, p.y - s);
      ctx.lineTo(p.x - 0.55 * s, p.y + 0.15 * s);
      ctx.lineTo(p.x - 0.05 * s, p.y + 0.15 * s);
      ctx.lineTo(p.x - 0.25 * s, p.y + s);
      ctx.lineTo(p.x + 0.55 * s, p.y - 0.15 * s);
      ctx.lineTo(p.x + 0.05 * s, p.y - 0.15 * s);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();
}

/**
 * World space, in place of the balls: the fallen squares' ghosts and their knockouts, then the squares still in. Returns
 * the squares drawn.
 */
export function drawBattleHouseBodies(ctx: CanvasRenderingContext2D, balls: readonly Ball[], view: ArenaView, h: HouseFrame, colorOf: (team: number) => string, o: BattleHouseOptions): number {
  const now = view.timeMs;
  const first = view.firstId;
  const f = view.field;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineJoin = "miter";
  // the fallen: a ghost outline where each fell, and for a moment its pieces and one widening ring
  for (const ko of view.kos) {
    const age = now - ko.timeMs;
    if (!(age >= 0)) continue;
    const half = ko.half;
    ctx.strokeStyle = CLIP.ghost;
    ctx.lineWidth = h.hair;
    ctx.strokeRect(ko.x - half + h.hair / 2, ko.y - half + h.hair / 2, 2 * half - h.hair, 2 * half - h.hair);
    const color = colorOf(view.team[ko.index] ?? ko.index);
    if (age < HOUSE_PIECES_MS) drawHousePieces(ctx, ko.x, ko.y, age, BATTLE_HOUSE_PIECES, ko.index + 1, 4.5 * half, 0.9 * half, h.line, color);
    if (age < HOUSE_WIDEN_MS) {
      // (the ring stays inside the field: one the frame's edge cuts reads as a stray arc)
      const room = f ? Math.min(f.kind === "circle" ? f.radius - Math.hypot(ko.x - f.cx, ko.y - f.cy) : Math.min(f.halfW - Math.abs(ko.x - f.cx), f.halfH - Math.abs(ko.y - f.cy)), 5 * half) : 5 * half;
      drawHouseWiden(ctx, ko.x, ko.y, age, half, Math.max(1.6 * half, room), h.color, h.hair);
    }
  }
  let drawn = 0;
  for (const ball of balls) {
    const k = ball.id - first;
    if (k < 0 || k >= view.count || !view.alive[k]) continue;
    drawn++;
    const team = view.team[k];
    const color = colorOf(team);
    const half = ball.radius;
    const x = ball.x;
    const y = ball.y;
    const speedy = view.speedUntilMs[k] > now;
    // the way it came: flat steps of its colour sunk into the ground, the older the deeper (more of them while a speed boost lasts)
    if ((o.showTrails || speedy) && ball.trail.length > 2) {
      const len = ball.trail.length;
      const count = speedy ? 5 : 2;
      for (let i = count; i >= 1; i--) {
        if (3 * i >= len) continue;
        const p = ball.trail[(ball.trailIndex - 1 - 3 * i + 4 * len) % len];
        if (!p) continue;
        ctx.fillStyle = clipMix(h.ground, color, (speedy ? 0.5 : 0.36) * (1 - i / (count + 1)));
        ctx.fillRect(p.x - half, p.y - half, 2 * half, 2 * half);
      }
    }
    // the tile: its colour; a hit swells it for a moment (a size, not a flash: bone is a side's colour here)
    const hitAge = now - view.hitMs[k];
    const hit = hitAge >= 0 && hitAge < BATTLE_HOUSE_HIT_MS ? 1 - hitAge / BATTLE_HOUSE_HIT_MS : 0;
    const big = half * (1 + BATTLE_HOUSE_HIT_SWELL * hit * hit);
    ctx.fillStyle = color;
    ctx.fillRect(x - big, y - big, 2 * big, 2 * big);
    // a side past the eighth wears its colour again: a frame in the ground colour inside the tile tells the two apart
    if (team >= CLIP_SET.length) {
      const inset = 0.22 * half;
      ctx.strokeStyle = h.ground;
      ctx.lineWidth = Math.max(1, 0.1 * half);
      ctx.strokeRect(x - half + inset, y - half + inset, 2 * (half - inset), 2 * (half - inset));
    }
    if (view.shieldUntilMs[k] > now) {
      ctx.strokeStyle = h.color;
      ctx.lineWidth = h.hair;
      ctx.strokeRect(x - 1.34 * half, y - 1.34 * half, 2.68 * half, 2.68 * half);
    }
    // health: a hairline over the tile, the numeral on it in the ground colour
    const frac = Math.max(0, Math.min(1, view.hp[k] / Math.max(1e-9, view.maxHp)));
    const bar = Math.max(1.5, 0.14 * half);
    const top = y - half - 0.28 * half - bar;
    ctx.fillStyle = CLIP.hatch;
    ctx.fillRect(x - half, top, 2 * half, bar);
    ctx.fillStyle = h.color;
    ctx.fillRect(x - half, top, 2 * half * frac, bar);
    if (o.numbers) {
      const text = String(Math.ceil(view.hp[k] - 1e-6));
      const fs = (text.length > 2 ? 0.9 : 1.26) * half;
      ctx.font = clipFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = h.ground;
      ctx.fillText(text, x, y + 0.36 * fs);
    }
    const name = o.nameOf ? o.nameOf(team) : "";
    if (name) {
      const fs = Math.max(9, 0.5 * half);
      ctx.font = textFont(fs);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = CLIP.dim;
      ctx.fillText(name, x, y + half + 0.2 * fs);
    }
  }
  ctx.restore();
  return drawn;
}
