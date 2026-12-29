/*
 * --- plate-redesign --- The Journey in the house look (lib/clipLook.ts): one wall colour for the whole way down. The stage
 * the ball is in is the wall colour, what lies ahead waits (38 % into the ground), what it has left is a 3 px ghost, so a
 * frame says where the ball is on its way without a map beside it. journeyRenderer.ts calls these in place of its own
 * drawing while the look is open (`houseFrame()`); the ball is the canvas' own, the live rings are the engine's, drawn by
 * the canvas as Classic's are.
 *
 * What is not drawn in the look: the stage colours, the wash behind the pegs, the glow of the chute, the names at the wall,
 * the mini-map with its glyphs, the clock and the stage banner. The head block has the stage's number and name, and the
 * verdict the time.
 *
 * A stage that is another mode's picture (glass panes, the gate rows, the door: glassRenderer.ts) is drawn by that mode's
 * renderer, which asks the same frame: in the look once that mode draws it, in the theme's colours until then.
 *
 * Draw only. A struck peg or wall is read from the engine's obstacle hits, which carry the wall clock: `JourneyHouseHits`
 * notes each hit once, at the simulation time of the frame that first shows it, so a pause holds the swell and the fast
 * export replays it.
 */
import type { BullseyeStage } from "@/lib/physics/journey/bullseye";
import { BULLSEYE_BANDS } from "@/lib/physics/journey/bullseye";
import type { FunnelStage } from "@/lib/physics/journey/funnel";
import type { HomeStage } from "@/lib/physics/journey/home";
import type { RingsStage } from "@/lib/physics/journey/rings";
import type { JourneyView } from "@/lib/physics/modes/journey";
import { segmentEndpoints, type Obstacle, type SegmentEnds } from "@/lib/physics/obstacles";
import type { ObstacleHit } from "@/lib/physics/types";
import { CLIP, clipLine, clipRamp } from "@/lib/clipLook";
import { clipFont, fillTabular } from "./clipType";
import { houseStruck, houseSwell } from "./houseEvents";
import { HOUSE_STRIKE, drawHouseStrike } from "./houseFeed";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseHatch } from "./sideHouse";

const TWO_PI = Math.PI * 2;

/** How far each way from the hit a struck wall swells (a share of the short side): a long wall answers where it was struck, not whole. */
export const JOURNEY_HOUSE_STRETCH = 0.09;
/** How much larger a struck peg is drawn at the hit (a share of its radius), settling in houseEvents.ts' HOUSE_NOTE_MS. */
export const JOURNEY_HOUSE_PEG = 0.9;
/** How long a bullseye's score stands over the landing (simulation ms): the old look's pop-up is as long. */
export const JOURNEY_HOUSE_SCORE_MS = 1300;
/** The score's size at 1080. */
export const JOURNEY_HOUSE_SCORE = 56;

/** Ends this near to a stage's edge (px) are on it. */
const PLACE_EPS = 0.01;

/**
 * Where a thing stands on the way: behind the ball (-1), in the stage the ball is in (0) or ahead of it (1). A thing from
 * `y` to `y1` (a wall down several stages) is in the ball's stage when any of it is; one that ends where the stage begins is
 * behind, and one that begins where it ends is the way on.
 */
export function journeyHousePlace(view: Pick<JourneyView, "stages" | "active">, y: number, y1: number = y): -1 | 0 | 1 {
  const stage = view.stages[view.active];
  if (!stage) return 0;
  // (a wall that only touches the stage's edge: the same on both sides of the column, whatever the last digit of its end is)
  if (Math.max(y, y1) < stage.bounds.top + PLACE_EPS) return -1;
  if (Math.min(y, y1) > stage.bounds.bottom + PLACE_EPS) return 1;
  return 0;
}

/** The last stage: where the ground the ball lands on is set (a share of the visible field from its top), and how long the way there takes (simulation ms). */
export const JOURNEY_HOUSE_HOME = { ground: 0.9, ms: 1100 } as const;

/**
 * The world offset the look draws a frame at: the journey's own camera, but in the last stage, which is shorter than the view.
 * There the camera centres the stage and leaves a third of the picture empty under the door, so the world is set down until its
 * ground stands at the picture's foot and the stage just left fills the top. Draw only; the camera itself is the engine's.
 */
export function journeyHouseCamera(view: Pick<JourneyView, "stages" | "active" | "field" | "cameraY" | "bannerAtMs" | "timeMs">): number {
  const f = view.field;
  const stage = view.stages[view.active];
  if (!f || !stage || stage.kind !== "home") return view.cameraY;
  const ground = (stage as HomeStage).groundY;
  const rest = (stage.bounds.top + stage.bounds.bottom) / 2 - f.height / 2 - f.top; // (where the engine's camera comes to rest: the stage in the middle)
  const down = Math.max(0, JOURNEY_HOUSE_HOME.ground * f.height + f.top - (ground - rest));
  const u = Math.max(0, Math.min(1, (view.timeMs - view.bannerAtMs) / JOURNEY_HOUSE_HOME.ms));
  return view.cameraY - down * u * u * (3 - 2 * u);
}

/** The colour of a line at that place: the wall colour, waiting, or the ghost. */
export function journeyHouseColor(place: -1 | 0 | 1, h: Pick<HouseFrame, "color" | "waiting">): string {
  return place === 0 ? h.color : place > 0 ? h.waiting : CLIP.ghost;
}

/**
 * The obstacle hits of a run on the simulation clock: each hit of the engine's list is noted once, at the simulation time
 * of the frame that first sees it, on the obstacle it struck. A clock that ran back (a new run) forgets them.
 */
export class JourneyHouseHits {
  private seen = new WeakSet<ObstacleHit>();
  private at = new WeakMap<Obstacle, { ms: number; x: number; y: number }>();
  private lastMs = -Infinity;

  note(hits: readonly ObstacleHit[], obstacles: readonly Obstacle[], simMs: number): void {
    if (simMs < this.lastMs) {
      this.seen = new WeakSet();
      this.at = new WeakMap();
    }
    this.lastMs = simMs;
    for (const hit of hits) {
      if (this.seen.has(hit)) continue;
      this.seen.add(hit);
      const o = obstacles[hit.index];
      if (o) this.at.set(o, { ms: simMs, x: hit.x, y: hit.y });
    }
  }

  /** How long ago `obstacle` was struck (simulation ms; Infinity: never, or before this run). */
  age(obstacle: Obstacle, simMs: number): number {
    const t = this.at.get(obstacle);
    return t === undefined ? Infinity : simMs - t.ms;
  }

  /** Where it was struck (null: never). */
  where(obstacle: Obstacle): { x: number; y: number } | null {
    return this.at.get(obstacle) ?? null;
  }
}

const ends: SegmentEnds = { x1: 0, y1: 0, x2: 0, y2: 0 };

/**
 * The pegs, bars and walls of every stage in view (the engine's obstacles), in place of the canvas' own pass: flat, in the
 * colour of their place on the way, a struck one swelling and settling. `top` and `bottom` are the world y in view.
 * Returns how many it drew.
 */
export function drawJourneyHouseObstacles(ctx: CanvasRenderingContext2D, view: JourneyView, obstacles: readonly Obstacle[], hits: JourneyHouseHits, simMs: number, h: HouseFrame, top: number, bottom: number): number {
  let drawn = 0;
  const rest = clipLine(h.side);
  const f = view.field;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const o of obstacles) {
    if (o.kind === "circle") {
      if (o.y + 2 * o.radius < top || o.y - 2 * o.radius > bottom) continue;
      const place = journeyHousePlace(view, o.y);
      const struck = houseStruck(hits.age(o, simMs));
      // (a peg set into the column's wall is part of that line: never a grey dot on it, and gone with the stage)
      const inWall = f !== null && (o.x - o.radius <= f.left || o.x + o.radius >= f.right);
      if (inWall && place < 0) continue;
      ctx.fillStyle = struck > 0 || inWall ? h.color : journeyHouseColor(place, h);
      ctx.beginPath();
      ctx.arc(o.x, o.y, Math.max(1, o.radius * (place < 0 ? 0.7 : 1) * houseSwell(struck, JOURNEY_HOUSE_PEG)), 0, TWO_PI);
      ctx.fill();
      drawn++;
      continue;
    }
    segmentEndpoints(o, ends);
    if (Math.max(ends.y1, ends.y2) < top || Math.min(ends.y1, ends.y2) > bottom) continue;
    const place = journeyHousePlace(view, ends.y1, ends.y2);
    // (what the ball has left is a ghost at the hair's weight; what it can touch has the line's, with the run's start on it)
    ctx.strokeStyle = journeyHouseColor(place, h);
    ctx.lineWidth = place < 0 ? h.hair : place > 0 ? rest : h.line;
    ctx.beginPath();
    ctx.moveTo(ends.x1, ends.y1);
    ctx.lineTo(ends.x2, ends.y2);
    ctx.stroke();
    const age = hits.age(o, simMs);
    if (age < HOUSE_STRIKE.ms) {
      // (the stretch round the hit: a short bar whole, a long wall JOURNEY_HOUSE_STRETCH of the side each way)
      const at = hits.where(o);
      const reach = Math.min(o.halfLength, JOURNEY_HOUSE_STRETCH * h.side);
      const c = Math.cos(o.angle);
      const sn = Math.sin(o.angle);
      const along = at ? Math.max(-o.halfLength + reach, Math.min(o.halfLength - reach, (at.x - o.x) * c + (at.y - o.y) * sn)) : 0;
      const mx = o.x + c * along;
      const my = o.y + sn * along;
      drawHouseStrike(ctx, mx - c * reach, my - sn * reach, mx + c * reach, my + sn * reach, age, h);
    }
    drawn++;
  }
  ctx.restore();
  return drawn;
}

/** A hairline where each stage in view begins, across the column: the way's ruled steps. */
export function drawJourneyHouseSteps(ctx: CanvasRenderingContext2D, view: JourneyView, h: HouseFrame, top: number, bottom: number): void {
  const f = view.field;
  if (!f) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.strokeStyle = CLIP.ghost;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  for (let i = 1; i < view.stages.length; i++) {
    const b = view.stages[i].bounds;
    if (b.top < top || b.top > bottom) continue;
    ctx.moveTo(b.left, b.top);
    ctx.lineTo(b.right, b.top);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * A rings stage that is not live yet: its rings as they will stand, the innermost in the wall colour (the first to break)
 * and the others waiting, as the canvas draws the live ones; the chute into the core as two hairlines while the ball has
 * not come through.
 */
export function drawJourneyHouseRings(ctx: CanvasRenderingContext2D, view: JourneyView, stage: RingsStage, h: HouseFrame, ballRadius: number, gapSize: number): void {
  const place = journeyHousePlace(view, stage.cy);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  if (!stage.live && stage.phase === "waiting") {
    ctx.lineWidth = place === 0 ? h.line : clipLine(h.side);
    for (let i = 0; i < stage.radii.length; i++) {
      const gap = stage.gapWidth(i, ballRadius, gapSize);
      const a0 = stage.startAngles[i] + gap;
      ctx.strokeStyle = place === 0 && i === 0 ? h.color : h.waiting;
      ctx.beginPath();
      ctx.arc(stage.cx, stage.cy, stage.radii[i], a0, a0 + TWO_PI - gap);
      ctx.stroke();
    }
  }
  if (stage.phase === "waiting" || stage.phase === "chute") {
    const inner = stage.radii[0] ?? 0;
    const w = Math.max(10, 0.03 * stage.bounds.viewH);
    const y0 = stage.bounds.top;
    const y1 = stage.cy - 0.4 * inner;
    ctx.strokeStyle = CLIP.ghost;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.moveTo(stage.cx - w, y0);
    ctx.lineTo(stage.cx - w, y1);
    ctx.moveTo(stage.cx + w, y0);
    ctx.lineTo(stage.cx + w, y1);
    ctx.stroke();
  }
  ctx.restore();
}

/** A funnel's dead ground under each arm, hatched: the hopper reads as solid (its walls are the engine's obstacles). */
export function drawJourneyHouseFunnel(ctx: CanvasRenderingContext2D, stage: FunnelStage, h: HouseFrame): void {
  const b = stage.bounds;
  for (const f of stage.funnels) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(b.left, f.top);
    ctx.lineTo(f.mouthX - f.mouth / 2, f.bottom);
    ctx.lineTo(b.left, f.bottom);
    ctx.closePath();
    ctx.moveTo(b.right, f.top);
    ctx.lineTo(f.mouthX + f.mouth / 2, f.bottom);
    ctx.lineTo(b.right, f.bottom);
    ctx.closePath();
    ctx.clip();
    drawHouseHatch(ctx, b.left, f.top, b.width, f.bottom - f.top, h);
    ctx.restore();
  }
}

/** The colour of a bullseye band from the bull outward: the ramp, then the ghost for the rest of the platform. */
export function journeyHouseBand(index: number): string {
  return index < BULLSEYE_BANDS.length ? clipRamp(BULLSEYE_BANDS.length > 1 ? index / (BULLSEYE_BANDS.length - 1) : 0) : CLIP.ghost;
}

/** The bullseye: its bands on the ramp along each half of the trapdoor, and the landing's score as plain figures over it. */
export function drawJourneyHouseBullseye(ctx: CanvasRenderingContext2D, view: JourneyView, stage: BullseyeStage, h: HouseFrame): void {
  const b = stage.bounds;
  const w = b.width;
  const thick = Math.max(h.line, 0.012 * b.viewH);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.lineWidth = thick;
  for (let half = 0; half < 2; half++) {
    const hx = half === 0 ? b.left : b.right;
    const len = half === 0 ? stage.targetX - b.left : b.right - stage.targetX;
    const bar = half === 0 ? stage.left : stage.right;
    const angle = bar ? bar.angle : half === 0 ? 0 : Math.PI;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const lift = (thick / 2) * Math.abs(c);
    let from = 0;
    for (let i = 0; i <= BULLSEYE_BANDS.length && from < len; i++) {
      const to = Math.min(len, i < BULLSEYE_BANDS.length ? BULLSEYE_BANDS[i][0] * w : len);
      if (to > from) {
        const u0 = len - from;
        const u1 = len - to;
        ctx.strokeStyle = journeyHouseBand(i);
        ctx.beginPath();
        ctx.moveTo(hx + c * u0, stage.platformY + sn * u0 - lift);
        ctx.lineTo(hx + c * u1, stage.platformY + sn * u1 - lift);
        ctx.stroke();
      }
      from = to;
    }
  }
  const age = view.timeMs - stage.landedAtMs;
  if (stage.landed && age >= 0 && age < JOURNEY_HOUSE_SCORE_MS) {
    const t = age / JOURNEY_HOUSE_SCORE_MS;
    const fs = Math.max(14, (JOURNEY_HOUSE_SCORE * h.side) / 1080);
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.font = clipFont(fs);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = h.color;
    fillTabular(ctx, `+${stage.score}`, Math.max(b.left + fs, Math.min(b.right - fs, stage.landX)), stage.platformY - 0.06 * b.viewH);
  }
  ctx.restore();
}
