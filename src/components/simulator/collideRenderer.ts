import { HUE_BUCKETS, SQUASH_MS, squashAt, squashScaleAcross, squashScaleAlong, type CollideView } from "@/lib/physics/modes/collide";
import type { Ball } from "@/lib/physics/types";
import type { WobbleLayer } from "./wobbleRenderer";
// --- plate-redesign --- the house look (lib/clipLook.ts): the ramp, the shared type and the flat events
import { CLIP, clipRamp } from "@/lib/clipLook";
import { textFont } from "./clipType";
import { HOUSE_CROWD_TAILS, HOUSE_PULSE_MS, drawHouseRimPulse, drawHouseTail, houseTailFrom } from "./houseFeed";
import { drawHousePieces, drawHouseWiden, houseCount, houseCountRoom, houseStruck } from "./houseEvents";
import { houseFrame, type HouseFrame } from "./ringHouseRenderer";

/**
 * Canvas drawing of the Collision Playground mode (lib/physics/modes/collide.ts): the container (a circle or a
 * square, glowing for a moment after a hit), the orbs – or, on the ring, the lollipops (a stick from the centre
 * to each disc) around a faint track – with short motion streaks, an optional glow, a sparkle on every impact,
 * the squash-and-stretch of squishy orbs and, after the anti-collision switch, the colour change (complementary
 * hues, translucent and additive, so orbs passing through each other light up) with a flash and a caption.
 *
 * Hundreds of orbs at 60 fps: the orbs are coloured by size, so they fall into `HUE_BUCKETS` colours and each
 * colour is one path filled once (arcs appended with moveTo, no per-orb state change); only squashing orbs are
 * drawn one by one as ellipses. The fill strings are cached per bucket, and nothing else is allocated per frame.
 * Called from Canvas.tsx inside the camera transform (arena, bodies) and outside it (the overlay).
 */

export interface CollideRenderOptions {
  /** The canvas' wall colour function (rainbow walls apply), with an optional alpha. */
  wallColor: (index: number, alpha?: number) => string;
  wallThickness: number;
  showWallGlow: boolean;
  showGlow: boolean;
  showTrails: boolean;
  trailThickness: number;
}

const TWO_PI = Math.PI * 2;
/** How long the container glows after a hit (simulation ms). */
export const WALL_GLOW_MS = 300;
/** How long an orb sparkles after an impact (simulation ms). */
export const IMPACT_FLASH_MS = 110;
/** The colour change of the anti-collision switch takes this long (simulation ms). */
export const ANTI_FADE_MS = 450;
/** The screen flash of the switch (simulation ms). */
export const ANTI_FLASH_MS = 380;
/** How long the caption of the switch stays up (simulation ms). */
export const ANTI_LABEL_MS = 2200;
/** Steps back the motion streak of an orb reaches (the engine keeps the last 20 positions). */
const TRAIL_POINTS = 5;
/** Above this many orbs the streaks are skipped (they would cost more than they show). */
export const TRAIL_MAX_BODIES = 600;
// --- collide-pour ---
/** A spark on an impact at least this fast (× the Ball Speed), for this long (simulation ms), at most this many a frame. */
export const SPARK_SPEED = 0.9;
export const SPARK_MS = 160;
export const SPARK_MAX = 48;
/** An orb faster than this (× the Ball Speed) glows white-hot at its core. */
export const HOT_SPEED = 1.15;
/** The opening's edges (warm light) and the orbs-left count behind the orbs (its alpha, its size as a share of the square). */
const POUR_EDGE = "#ffd166";
export const POUR_COUNT_ALPHA = 0.32;
/** The open jar's light: its alpha full and empty. */
export const POUR_GLOW_FROM = 0.04;
export const POUR_GLOW_TO = 0.2;
/** (D2 review) The count's size as a share of the jar's radius (it was 0.3 of the square: the whole picture of an empty jar). */
export const POUR_COUNT_SIZE = 0.62;
/** (D2 review) Once the jar opens, the ghosts turn back into their solid size colours over this long (simulation ms): the pour reads as a sweep from the small hues to the big ones. */
export const POUR_SOLID_MS = 500;
// --- end collide-pour ---

/**
 * How far the orbs are turned into ghosts (0 = their size colours drawn solid, 1 = the complementary ghosts drawn additive): up
 * over ANTI_FADE_MS after the anti-collision switch – --- collide-pour --- (D2 review) and back down over POUR_SOLID_MS once the jar
 * opens: an additive pile at its bottom was one white band, and the pour reads as a sweep from the small hues to the big ones.
 */
export function ghostBlend(view: CollideView): number {
  let blend = view.antiActive ? Math.min(1, ticksAgoMs(view, view.antiTick) / ANTI_FADE_MS) : 0;
  if (blend > 0 && view.pourActive) blend *= Math.max(0, 1 - ticksAgoMs(view, view.pourTick) / POUR_SOLID_MS);
  return blend;
}

/** Simulation ms since sub-step `tick` (Infinity before the event). */
export function ticksAgoMs(view: CollideView, tick: number): number {
  return tick === -Infinity ? Infinity : (view.tick - tick) * view.tickMs;
}

/** Centre hue of a bucket (degrees). */
export function bucketHue(bucket: number): number {
  return (bucket + 0.5) * (360 / HUE_BUCKETS);
}

const solidFills: string[] = [];
const ghostFills: string[] = [];
for (let b = 0; b < HUE_BUCKETS; b++) {
  const h = bucketHue(b);
  solidFills.push(`hsl(${Math.round(h)}, 85%, 60%)`);
  ghostFills.push(`hsla(${Math.round((h + 180) % 360)}, 95%, 68%, 0.6)`);
}

/**
 * Fill of bucket `b` at anti-collision blend `blend` (0 = the normal colours, 1 = the complementary ghosts; the
 * hue sweeps through the wheel in between). Only the fade builds strings; the end states are cached.
 */
export function bucketFill(bucket: number, blend: number): string {
  if (blend <= 0) return solidFills[bucket];
  if (blend >= 1) return ghostFills[bucket];
  const h = (bucketHue(bucket) + 180 * blend) % 360;
  return `hsla(${Math.round(h)}, ${Math.round(85 + 10 * blend)}%, ${Math.round(60 + 8 * blend)}%, ${(1 - 0.4 * blend).toFixed(2)})`;
}

/** The container (or, for the ring, the track and the hub), glowing briefly after a hit. */
export function drawCollideArena(ctx: CanvasRenderingContext2D, view: CollideView, o: CollideRenderOptions, wobble?: WobbleLayer) {
  const f = view.field;
  if (!f) return;
  // --- plate-redesign --- the house look: the stage as one bone line, opening at the pour (below)
  const house = houseFrame();
  if (house) {
    drawCollideHouseArena(ctx, view, house, wobble);
    return;
  }
  const thickness = Math.max(1.5, o.wallThickness);
  ctx.save();
  if (view.settings.ring) {
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1, 0.75 * thickness);
    ctx.strokeStyle = o.wallColor(0, 0.3);
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, view.ringRadius, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const path = () => {
    ctx.beginPath();
    // The circle container is wall 0 of the Wobbly Walls: it bulges where an orb hits it (a plain circle while still).
    if (f.kind === "circle") {
      if (wobble) wobble.traceCircle(ctx, 0, f.cx, f.cy, f.radius);
      else ctx.arc(f.cx, f.cy, f.radius, 0, TWO_PI);
    } else {
      const r = Math.min(10, 0.03 * f.side);
      const x = f.left;
      const y = f.top;
      const w = f.right - f.left;
      const h = f.bottom - f.top;
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  };
  // --- collide-pour --- the open jar: the orbs left, big and faint behind them, and the rim with its opening, edges lit
  if (view.pourActive) {
    drawPourCount(ctx, view, o);
    drawOpenJar(ctx, view, o, thickness);
    ctx.restore();
    return;
  }
  const age = ticksAgoMs(view, view.lastWallHitTick);
  if (o.showWallGlow && age < WALL_GLOW_MS) {
    const strength = 1 - age / WALL_GLOW_MS;
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = o.wallColor(0, 0.25 * strength);
    ctx.lineWidth = thickness + 10 * strength;
    path();
    ctx.stroke();
  }
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = thickness;
  ctx.strokeStyle = o.wallColor(0);
  path();
  ctx.stroke();
  ctx.restore();
}

// --- collide-pour ---
/** The orbs still in the jar, a big faint number in its middle (behind the orbs). */
function drawPourCount(ctx: CanvasRenderingContext2D, view: CollideView, o: CollideRenderOptions) {
  const f = view.field;
  if (!f) return;
  ctx.save();
  // the jar lights up in its colour as it empties
  const poured = view.count > 0 ? 1 - Math.max(0, view.left) / view.count : 1;
  ctx.globalAlpha = POUR_GLOW_FROM + (POUR_GLOW_TO - POUR_GLOW_FROM) * poured;
  ctx.fillStyle = o.wallColor(0);
  ctx.beginPath();
  if (f.kind === "circle") ctx.arc(f.cx, f.cy, f.radius, 0, TWO_PI);
  else ctx.rect(f.left, f.top, f.right - f.left, f.bottom - f.top);
  ctx.fill();
  // (D2 review) the empty jar shows no 0 above the EMPTY! banner: its light alone
  if (!view.empty && view.left > 0) {
    ctx.globalAlpha = POUR_COUNT_ALPHA;
    ctx.fillStyle = o.wallColor(0);
    ctx.font = textFont(Math.round(POUR_COUNT_SIZE * f.radius), 900);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(view.left), f.cx, f.cy);
  }
  ctx.restore();
}

/** The jar with its opening at the bottom (a circle's arc or a box with a slot in its floor) and the opening's lit edges. */
function drawOpenJar(ctx: CanvasRenderingContext2D, view: CollideView, o: CollideRenderOptions, thickness: number) {
  const f = view.field;
  if (!f) return;
  const half = Math.max(0, view.gapHalf);
  let lx: number;
  let rx: number;
  let ey: number;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = thickness;
  ctx.strokeStyle = o.wallColor(0);
  ctx.beginPath();
  if (f.kind === "circle") {
    const phi = Math.asin(Math.min(1, half / Math.max(1e-6, f.radius)));
    ctx.arc(f.cx, f.cy, f.radius, Math.PI / 2 + phi, Math.PI / 2 - phi + TWO_PI);
    lx = f.cx - f.radius * Math.sin(phi);
    rx = f.cx + f.radius * Math.sin(phi);
    ey = f.cy + f.radius * Math.cos(phi);
  } else {
    lx = Math.max(f.left, f.cx - half);
    rx = Math.min(f.right, f.cx + half);
    ey = f.bottom;
    ctx.moveTo(lx, f.bottom);
    ctx.lineTo(f.left, f.bottom);
    ctx.lineTo(f.left, f.top);
    ctx.lineTo(f.right, f.top);
    ctx.lineTo(f.right, f.bottom);
    ctx.lineTo(rx, f.bottom);
  }
  ctx.stroke();
  // (D2 review) the opening's lit edges big enough to read at phone size, with a halo
  const cap = Math.max(4, 2.4 * thickness);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = POUR_EDGE;
  ctx.beginPath();
  ctx.moveTo(lx + 2 * cap, ey);
  ctx.arc(lx, ey, 2 * cap, 0, TWO_PI);
  ctx.moveTo(rx + 2 * cap, ey);
  ctx.arc(rx, ey, 2 * cap, 0, TWO_PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(lx + cap, ey);
  ctx.arc(lx, ey, cap, 0, TWO_PI);
  ctx.moveTo(rx + cap, ey);
  ctx.arc(rx, ey, cap, 0, TWO_PI);
  ctx.fill();
}
// --- end collide-pour ---

/** The orbs (or lollipops): streaks, sticks, glow, bodies by colour, squashed orbs, impact sparkles. */
export function drawCollideBodies(ctx: CanvasRenderingContext2D, balls: Ball[], view: CollideView, o: CollideRenderOptions) {
  const n = view.count;
  const f = view.field;
  if (n === 0 || !f) return;
  // --- plate-redesign --- the house look: flat discs on the ramp by size, hollow while they pass through each other (below)
  const house = houseFrame();
  if (house) {
    drawCollideHouseBodies(ctx, balls, view, o, house);
    return;
  }
  const first = view.firstId;
  const order = view.bucketOrder;
  const start = view.bucketStart;
  const ring = view.settings.ring;
  const squishy = view.settings.squishy;
  const blend = ghostBlend(view);
  const tick = view.tick;
  const tickMs = view.tickMs;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Motion streaks: a line from a few steps back to every orb, one stroke per colour.
  if (o.showTrails && !ring && n <= TRAIL_MAX_BODIES) {
    ctx.globalAlpha = 0.26;
    for (let b = 0; b < HUE_BUCKETS; b++) {
      let width = 0;
      let count = 0;
      ctx.beginPath();
      for (let p = start[b]; p < start[b + 1]; p++) {
        const k = order[p];
        const ball = balls[k];
        if (!ball || ball.id !== first + k) continue;
        const trail = ball.trail;
        const len = trail.length;
        if (len < 2) continue;
        // One straight streak from where the orb was a few steps ago: a motion blur that costs a single segment.
        const pt = trail[(ball.trailIndex + Math.max(0, len - TRAIL_POINTS)) % len];
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(ball.x, ball.y);
        width += ball.radius;
        count++;
      }
      if (count === 0) continue;
      ctx.lineWidth = Math.max(1, (width / count) * o.trailThickness);
      ctx.strokeStyle = bucketFill(b, blend);
      ctx.stroke();
    }
  }

  // Lollipop sticks from the centre to every disc.
  if (ring) {
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1, 0.35 * o.wallThickness + 0.6);
    for (let b = 0; b < HUE_BUCKETS; b++) {
      if (start[b] === start[b + 1]) continue;
      ctx.beginPath();
      for (let p = start[b]; p < start[b + 1]; p++) {
        const k = order[p];
        const ball = balls[k];
        if (!ball || ball.id !== first + k) continue;
        ctx.moveTo(f.cx, f.cy);
        ctx.lineTo(ball.x, ball.y);
      }
      ctx.strokeStyle = bucketFill(b, blend);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = o.wallColor(0);
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, Math.max(3, 0.018 * f.side), 0, TWO_PI);
    ctx.fill();
  }

  // Glow: a soft, wider disc behind every orb.
  if (o.showGlow) {
    ctx.globalAlpha = 0.18;
    for (let b = 0; b < HUE_BUCKETS; b++) {
      if (start[b] === start[b + 1]) continue;
      ctx.beginPath();
      for (let p = start[b]; p < start[b + 1]; p++) {
        const k = order[p];
        const ball = balls[k];
        if (!ball || ball.id !== first + k) continue;
        const r = 1.9 * ball.radius;
        ctx.moveTo(ball.x + r, ball.y);
        ctx.arc(ball.x, ball.y, r, 0, TWO_PI);
      }
      ctx.fillStyle = bucketFill(b, blend);
      ctx.fill();
    }
  }

  // Bodies: one path per colour; after the anti-collision switch they add up where they overlap.
  ctx.globalAlpha = 1;
  if (blend > 0) ctx.globalCompositeOperation = "lighter";
  for (let b = 0; b < HUE_BUCKETS; b++) {
    if (start[b] === start[b + 1]) continue;
    ctx.beginPath();
    let squashing = false;
    for (let p = start[b]; p < start[b + 1]; p++) {
      const k = order[p];
      const ball = balls[k];
      if (!ball || ball.id !== first + k) continue;
      if (squishy && (tick - view.impactTick[k]) * tickMs < SQUASH_MS) {
        squashing = true;
        continue;
      }
      ctx.moveTo(ball.x + ball.radius, ball.y);
      ctx.arc(ball.x, ball.y, ball.radius, 0, TWO_PI);
    }
    const fill = bucketFill(b, blend);
    ctx.fillStyle = fill;
    ctx.fill();
    if (!squashing) continue;
    // Squishy orbs caught in an impact: flattened along the contact normal, bulging across it.
    for (let p = start[b]; p < start[b + 1]; p++) {
      const k = order[p];
      const ball = balls[k];
      if (!ball || ball.id !== first + k) continue;
      const age = (tick - view.impactTick[k]) * tickMs;
      if (!(age < SQUASH_MS)) continue;
      const squash = squashAt(view.impactAmount[k], age);
      ctx.beginPath();
      if (squash > 0.004) ctx.ellipse(ball.x, ball.y, ball.radius * squashScaleAlong(squash), ball.radius * squashScaleAcross(squash), Math.atan2(view.impactNy[k], view.impactNx[k]), 0, TWO_PI);
      else ctx.arc(ball.x, ball.y, ball.radius, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = "source-over";

  // Impact sparkles: a bright core on every orb that was just hit, one path for all of them.
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  let sparkles = 0;
  for (let k = 0; k < n; k++) {
    const age = (tick - view.impactTick[k]) * tickMs;
    if (!(age < IMPACT_FLASH_MS)) continue;
    const ball = balls[k];
    if (!ball || ball.id !== first + k) continue;
    const r = ball.radius * 0.55 * (1 - age / IMPACT_FLASH_MS);
    if (r < 0.3) continue;
    ctx.moveTo(ball.x + r, ball.y);
    ctx.arc(ball.x, ball.y, r, 0, TWO_PI);
    sparkles++;
  }
  if (sparkles > 0) ctx.fill();
  // --- collide-pour --- white-hot cores on the fastest orbs, and sparks on the hardest contacts (a few dozen a frame at most)
  const hot2 = (HOT_SPEED * view.ballSpeed) ** 2;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  let hot = 0;
  for (let k = 0; k < n; k++) {
    const ball = balls[k];
    if (!ball || ball.id !== first + k) continue;
    if (ball.vx * ball.vx + ball.vy * ball.vy < hot2) continue;
    const r = 0.45 * ball.radius;
    ctx.moveTo(ball.x + r, ball.y);
    ctx.arc(ball.x, ball.y, r, 0, TWO_PI);
    hot++;
  }
  if (hot > 0) ctx.fill();
  const sparkSpeed = SPARK_SPEED * view.ballSpeed;
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = "#fff6d5";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let sparks = 0;
  for (let k = 0; k < n && sparks < SPARK_MAX; k++) {
    const age = (tick - view.impactTick[k]) * tickMs;
    if (!(age < SPARK_MS) || !(view.impactSpeed[k] >= sparkSpeed)) continue;
    const ball = balls[k];
    if (!ball || ball.id !== first + k) continue;
    const a = Math.atan2(view.impactNy[k], view.impactNx[k]);
    const r0 = 1.15 * ball.radius;
    const r1 = r0 + (0.4 + 0.9 * (1 - age / SPARK_MS)) * ball.radius;
    for (let q = 0; q < 4; q++) {
      const c = Math.cos(a + (q * Math.PI) / 2);
      const s = Math.sin(a + (q * Math.PI) / 2);
      ctx.moveTo(ball.x + c * r0, ball.y + s * r0);
      ctx.lineTo(ball.x + c * r1, ball.y + s * r1);
    }
    sparks++;
  }
  if (sparks > 0) ctx.stroke();
  ctx.restore();
}

// --- plate-redesign --- Collision Playground in the house look (lib/clipLook.ts)
/*
 * One stage, one family of orbs, three chapters and an ending. The stage is one bone line (the circle keeps its wobble). The
 * orbs are flat discs on the ramp by size: the biggest vermilion, through amber, to the smallest bone (the physics colours
 * them by size on a hue circle: its buckets are mapped here; a run of one size is all vermilion). Chapter one, they collide:
 * an orb just struck is drawn larger for a moment, so the crowd boils. Chapter two, the anti-collision switch: the stage is
 * struck once and throws one ring, and the orbs turn hollow, outlines that cross each other. Chapter three, the pour: the
 * stage opens at the bottom, flat pieces fly from the opening's two ends, the orbs are solid again and heap up under it. The
 * heap under the open stage is the last frame. No streaks, sparkles, hot cores, glow, numeral or flash: the head block
 * counts (Canvas.tsx) and says "Empty.". Everything on the mode's own ticks.
 */
/** How long a struck orb stays larger (simulation ms) and by how much (× its radius, on top of 1). */
export const COLLIDE_HOUSE_HIT_MS = 180;
export const COLLIDE_HOUSE_HIT_SWELL = 0.3;
/** The outline of a hollow orb, in hair lines, and the smallest orb radius (px) drawn as a disc. */
export const COLLIDE_HOUSE_OUTLINE = 1.2;
/** The switch's one ring closes in from the stage to this share of its radius. */
export const COLLIDE_HOUSE_SWITCH_RING = 0.6;
/** The pour's opening: this many flat pieces from each end, this many stage lines long, for this long (simulation ms). */
export const COLLIDE_HOUSE_OPEN = { pieces: 5, reach: 0.22, ms: 520 } as const;

/** Where bucket `bucket` of the physics' hue circle sits on the ramp (0 the biggest orbs, 1 the smallest); a run of one size: 0. */
export function collideHouseShare(bucket: number, spread: boolean): number {
  if (!spread) return 0;
  const hue = bucketHue(bucket);
  return 1 - Math.max(0, Math.min(1, (hue - 10) / 250));
}

const houseFills: string[] = [];
for (let b = 0; b < HUE_BUCKETS; b++) houseFills.push(clipRamp(collideHouseShare(b, true)));

/** The colour of the orbs of bucket `bucket` in the house look. */
export function collideHouseColor(bucket: number, spread: boolean): string {
  return spread ? houseFills[Math.max(0, Math.min(HUE_BUCKETS - 1, Math.trunc(bucket)))] : CLIP.vermilion;
}

/** The chapter the run is in: 0 the orbs collide, 1 they pass through each other, 2 the pour, 3 the stage is empty. */
export function collideHouseChapter(view: Pick<CollideView, "antiActive" | "pourActive" | "empty">): 0 | 1 | 2 | 3 {
  return view.empty ? 3 : view.pourActive ? 2 : view.antiActive ? 1 : 0;
}

/** The head block's counter: the collisions so far, then the orbs still on the stage of all of them. */
export function collideHouseCounter(view: Pick<CollideView, "antiActive" | "pourActive" | "empty" | "collisions" | "left" | "count">, collisionsLabel: string, leftLabel: string, locale?: string): { value: string; unit: string; label: string } {
  if (collideHouseChapter(view) >= 2) return { value: String(Math.max(0, view.left)), unit: `/ ${view.count}`, label: leftLabel };
  return { value: houseCount(view.collisions, locale), unit: "", label: collisionsLabel };
}

/**
 * The room the counter keeps from the first frame on (headBlock.ts `handCounter()`'s reserve): a count in five digits
 * ("40,650"). The head block keeps three digits for a plain count, and this one passes a thousand within the first second:
 * the hook beside it would go from one line to two while it is read. The pour's count of a total keeps its own room.
 */
export function collideHouseReserve(view: Pick<CollideView, "antiActive" | "pourActive" | "empty">, locale?: string): string {
  return collideHouseChapter(view) >= 2 ? "" : houseCountRoom(5, locale);
}

/** The closed stage of a run that pours, as the canvas draws it: its radius (a share of the short side), and how long before the pour it steps back (simulation ms). */
export const COLLIDE_HOUSE_CLOSE = { radius: 0.433, backMs: 900 } as const;

/**
 * Where the canvas draws the stage of a run that pours (houseView.ts: p' = k p + (x, y); null: as it is). The physics lays that stage out smaller and at the top,
 * to keep room for the pour under it; until then that room is empty. So the closed stage is drawn as large as every other ring
 * of the look, in the middle, and steps back to where it is over the last moment before it opens. Draw only, on the mode's own
 * ticks: the world is the engine's.
 */
export function collideHouseZoom(view: Pick<CollideView, "field" | "settings" | "tick" | "tickMs" | "pourActive">, side: number): { k: number; x: number; y: number } | null {
  const f = view.field;
  const at = 1000 * (view.settings.pourAt ?? 0);
  if (!f || !(side > 0) || !(at > 0) || view.settings.ring || view.pourActive || !(f.radius > 0)) return null;
  const u = Math.max(0, Math.min(1, (at - view.tick * view.tickMs) / COLLIDE_HOUSE_CLOSE.backMs));
  if (u === 0) return null;
  const near = u * u * (3 - 2 * u);
  const k = 1 + near * (Math.max(1, (COLLIDE_HOUSE_CLOSE.radius * side) / f.radius) - 1);
  return { k, x: f.cx - k * f.cx, y: f.cy + near * (f.canvasHeight / 2 - f.cy) - k * f.cy };
}

/** The stage in the house look, under the orbs. */
export function drawCollideHouseArena(ctx: CanvasRenderingContext2D, view: CollideView, h: HouseFrame, wobble?: WobbleLayer) {
  const f = view.field;
  if (!f) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  ctx.strokeStyle = h.color;
  if (view.settings.ring) {
    // the lollipops' track: a guide
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, view.ringRadius, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.lineWidth = h.line;
  if (view.pourActive) {
    // the open stage: the line with its opening at the bottom, and flat pieces from the opening's two ends as it opens
    const half = Math.max(0, view.gapHalf);
    let lx: number;
    let rx: number;
    let ey: number;
    ctx.beginPath();
    if (f.kind === "circle") {
      const phi = Math.asin(Math.min(1, half / Math.max(1e-6, f.radius)));
      ctx.arc(f.cx, f.cy, f.radius, Math.PI / 2 + phi, Math.PI / 2 - phi + TWO_PI);
      lx = f.cx - f.radius * Math.sin(phi);
      rx = f.cx + f.radius * Math.sin(phi);
      ey = f.cy + f.radius * Math.cos(phi);
    } else {
      lx = Math.max(f.left, f.cx - half);
      rx = Math.min(f.right, f.cx + half);
      ey = f.bottom;
      ctx.moveTo(lx, f.bottom);
      ctx.lineTo(f.left, f.bottom);
      ctx.lineTo(f.left, f.top);
      ctx.lineTo(f.right, f.top);
      ctx.lineTo(f.right, f.bottom);
      ctx.lineTo(rx, f.bottom);
    }
    ctx.stroke();
    const age = ticksAgoMs(view, view.pourTick);
    if (age < COLLIDE_HOUSE_OPEN.ms) {
      const reach = COLLIDE_HOUSE_OPEN.reach * f.radius;
      drawHousePieces(ctx, lx, ey, age, COLLIDE_HOUSE_OPEN.pieces, 11, reach, 0.05 * f.radius, h.line, h.color, Math.PI / 2, 0.9 * Math.PI, COLLIDE_HOUSE_OPEN.ms);
      drawHousePieces(ctx, rx, ey, age, COLLIDE_HOUSE_OPEN.pieces, 23, reach, 0.05 * f.radius, h.line, h.color, Math.PI / 2, 0.9 * Math.PI, COLLIDE_HOUSE_OPEN.ms);
    }
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if (f.kind === "circle") {
    if (wobble) wobble.traceCircle(ctx, 0, f.cx, f.cy, f.radius);
    else ctx.arc(f.cx, f.cy, f.radius, 0, TWO_PI);
  } else ctx.rect(f.left, f.top, f.right - f.left, f.bottom - f.top);
  ctx.stroke();
  // the switch: the stage struck once, one ring widening inside it
  const antiAge = view.antiActive ? ticksAgoMs(view, view.antiTick) : Infinity;
  if (antiAge < HOUSE_PULSE_MS && f.kind === "circle") {
    drawHouseRimPulse(ctx, f.cx, f.cy, f.radius, antiAge, f.radius, h);
    drawHouseWiden(ctx, f.cx, f.cy, antiAge, f.radius, COLLIDE_HOUSE_SWITCH_RING * f.radius, h.color, h.hair, HOUSE_PULSE_MS);
  }
  ctx.restore();
}

/** The orbs in the house look: flat discs by size on the ramp, a struck one larger, hollow while the collisions are off. */
export function drawCollideHouseBodies(ctx: CanvasRenderingContext2D, balls: Ball[], view: CollideView, o: CollideRenderOptions, h: HouseFrame) {
  const n = view.count;
  const f = view.field;
  if (n === 0 || !f) return;
  const first = view.firstId;
  const order = view.bucketOrder;
  const start = view.bucketStart;
  const ring = view.settings.ring;
  const squishy = view.settings.squishy;
  const spread = view.settings.sizeSpread > 0;
  const blend = ghostBlend(view);
  const tick = view.tick;
  const tickMs = view.tickMs;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  // a handful of orbs has tails, a crowd has none
  if (o.showTrails && !ring && n <= HOUSE_CROWD_TAILS) {
    for (let b = 0; b < HUE_BUCKETS; b++) {
      for (let p = start[b]; p < start[b + 1]; p++) {
        const ball = balls[order[p]];
        if (!ball || ball.id !== first + order[p] || ball.trail.length < 2) continue;
        const len = ball.trail.length;
        drawHouseTail(ctx, len, (i) => ball.trail[(ball.trailIndex + i) % len], ball.radius, collideHouseColor(b, spread), o.trailThickness, houseTailFrom(len, ball.radius, h.side));
      }
    }
  }
  // the lollipops: a guide from the hub to every disc, and the hub
  if (ring) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = CLIP.ghost;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const ball = balls[k];
      if (!ball || ball.id !== first + k) continue;
      ctx.moveTo(f.cx, f.cy);
      ctx.lineTo(ball.x, ball.y);
    }
    ctx.stroke();
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, Math.max(3, 0.018 * f.side), 0, TWO_PI);
    ctx.fill();
  }
  // the bodies: one path a colour; a struck orb larger for a moment, a squishy one flattened along its contact
  const outline = COLLIDE_HOUSE_OUTLINE * h.hair;
  for (let b = 0; b < HUE_BUCKETS; b++) {
    if (start[b] === start[b + 1]) continue;
    ctx.beginPath();
    for (let p = start[b]; p < start[b + 1]; p++) {
      const k = order[p];
      const ball = balls[k];
      if (!ball || ball.id !== first + k) continue;
      const age = (tick - view.impactTick[k]) * tickMs;
      const struck = houseStruck(age, COLLIDE_HOUSE_HIT_MS);
      // (hollow: the outline lies inside the orb's edge, so a hollow orb is as large as a solid one)
      const r = Math.max(0.5, ball.radius * (1 + COLLIDE_HOUSE_HIT_SWELL * struck) - (blend > 0 ? (blend * outline) / 2 : 0));
      const squash = squishy && age < SQUASH_MS ? squashAt(view.impactAmount[k], age) : 0;
      if (squash > 0.004) {
        const turn = Math.atan2(view.impactNy[k], view.impactNx[k]);
        ctx.moveTo(ball.x + r * squashScaleAlong(squash) * Math.cos(turn), ball.y + r * squashScaleAlong(squash) * Math.sin(turn));
        ctx.ellipse(ball.x, ball.y, r * squashScaleAlong(squash), r * squashScaleAcross(squash), turn, 0, TWO_PI);
      } else {
        ctx.moveTo(ball.x + r, ball.y);
        ctx.arc(ball.x, ball.y, r, 0, TWO_PI);
      }
    }
    const color = collideHouseColor(b, spread);
    if (blend < 1) {
      ctx.globalAlpha = 1 - blend;
      ctx.fillStyle = color;
      ctx.fill();
    }
    if (blend > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = outline;
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
// --- end plate-redesign ---

// --- badge-clear --- (round two, B7a) the caption's plate: nearly black under the words, a lime rim, where the caption always was
/** The plate's fill and rim, its padding around the words and its height (shares of the caption's font size). */
export const ANTI_PLATE_FILL = "rgba(9, 11, 16, 0.82)";
export const ANTI_PLATE_RIM = "#93d119";
export const ANTI_PLATE_PAD_X = 0.45;
export const ANTI_PLATE_HEIGHT = 1.45;

/** Where the caption's plate was drawn this frame (screen px; w 0: none), for the live watermark's HUD report. */
export interface CollideLabelPlate {
  x: number;
  y: number;
  w: number;
  h: number;
}

function platePath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
// --- end badge-clear ---

/**
 * Screen space, after the camera: the flash and the caption of the anti-collision switch – the caption across the middle on a
 * small plate (--- badge-clear ---), whose rectangle goes into `plate` (w 0 while no caption shows).
 */
export function drawCollideOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, view: CollideView, caption: string, plate?: CollideLabelPlate) {
  if (plate) plate.w = 0;
  if (!view.antiActive) return;
  if (houseFrame()) return; // --- plate-redesign --- (the house look: no flash of the frame and no plate; the stage and the orbs show the switch)
  const age = ticksAgoMs(view, view.antiTick);
  if (!(age >= 0)) return;
  ctx.save();
  if (age < ANTI_FLASH_MS) {
    ctx.fillStyle = `rgba(147, 209, 25, ${(0.28 * (1 - age / ANTI_FLASH_MS)).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (caption && age < ANTI_LABEL_MS) {
    const alpha = age < 200 ? age / 200 : age > ANTI_LABEL_MS - 600 ? (ANTI_LABEL_MS - age) / 600 : 1;
    const fs = Math.max(18, 0.07 * Math.min(width, height));
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = textFont(fs, 900);
    // --- badge-clear --- the plate under the words (no blur: the rim is a plain stroke)
    const pw = ctx.measureText(caption).width + 2 * ANTI_PLATE_PAD_X * fs;
    const ph = ANTI_PLATE_HEIGHT * fs;
    const px = width / 2 - pw / 2;
    const py = height / 2 - ph / 2;
    platePath(ctx, px, py, pw, ph, 0.3 * ph);
    ctx.fillStyle = ANTI_PLATE_FILL;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, 0.04 * fs);
    ctx.strokeStyle = ANTI_PLATE_RIM;
    ctx.stroke();
    if (plate) {
      plate.x = px;
      plate.y = py;
      plate.w = pw;
      plate.h = ph;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#93d119";
    ctx.shadowBlur = 18;
    ctx.fillText(caption, width / 2, height / 2);
  }
  ctx.restore();
}
