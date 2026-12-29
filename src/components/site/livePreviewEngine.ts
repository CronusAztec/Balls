import { createEngineForSettings } from "@/lib/simulation/finder";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { settingsFromSearchParams } from "@/lib/settings";
import { gapWrap, type Ball, type ModeId } from "@/lib/physics/types";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { segmentEndpoints, type SegmentEnds } from "@/lib/physics/obstacles";
import { ringArc } from "@/components/simulator/ringArc"; // --- ring-arc --- (round two, B8)
import { CLIP, CLIP_UNIT, clipHair, clipLine, clipWaiting } from "@/lib/clipLook";
import { beginHead, drawHead, emptyHead, endHead, handCounter, handHook, headPlace, type HeadFrame } from "@/lib/recording/headBlock";
import { clipFontsReady } from "@/components/simulator/clipType";
import { HouseBreakLog, beginHouse, drawHouseHits, endHouse, houseRingReach, houseSwarmTailFrom, type HouseFrame } from "@/components/simulator/ringHouseRenderer";
import { HOUSE_LAUNCH, HouseTail, drawHouseLaunch, drawHouseTail, houseTailFrom, houseTailReach } from "@/components/simulator/houseFeed";
import { DropHouseNotes, drawDropHouse, drawDropHouseFinale, dropHouseBallColor } from "@/components/simulator/dropRenderer";
import { GrowLayer, growHouseColor, growHouseTail, growLookOf, growMeterShare, type GrowLook } from "@/components/simulator/growRenderer";
import { HERO_WORLD } from "@/lib/thumbnails/heroFrame";
import { HERO_MOMENTS, cardQuery } from "@/lib/thumbnails/heroMoments";

/*
 * --- site-redesign --- The landing page's live preview: the real PhysicsEngine – the studio's, with a mode's settings and a
 * fixed seed, so it plays the same run on every visit – drawn by a small renderer of its own (rings with their gaps, pegs and
 * bars, the balls) instead of the studio's canvas, which keeps the landing page light. This module is loaded on demand
 * (LivePreview.tsx imports it after the page is up).
 * --- plate-redesign --- The preview is a clip in the house look: the run its card opens (`cardQuery()`: the card's settings
 * and its seed, in the world the card's picture is taken in), the world's square in the middle of the 9:16 frame and the head
 * block over it, the hook and the count, laid out by the clip's own rule (`headPlace()`). What makes the look is the canvas'
 * own code: the hits and the breaks (ringHouseRenderer.ts), the tail and the launch (houseFeed.ts), Ball Drop's notes
 * (dropRenderer.ts), Grow's disc (growRenderer.ts), the words (lib/recording/headBlock.ts). So the frame a visitor watches is
 * the clip they get. A mode whose first seconds hold little starts a little way into its run (PREVIEW_FROM_SEC).
 */

/** The modes the preview rotates through: ring and peg modes the small renderer draws completely. */
export const PREVIEW_MODES: readonly ModeId[] = ["classic", "multiply", "drop", "grow"];
const STEP_MS = 16.666;
const TWO_PI = Math.PI * 2;

/**
 * --- plate-redesign --- How far into its run a mode's preview starts (seconds): Classic at a hit, its first ring about to break,
 * Multiply where it is a swarm, Grow where the ball is no longer a dot. That first frame is also the still picture the hero
 * shows until the run plays (lib/heroStills.ts), so a change here needs `node scripts/generate-hero-stills.mjs`.
 */
export const PREVIEW_FROM_SEC: Readonly<Partial<Record<ModeId, number>>> = { classic: 1.3, multiply: 9, drop: 2, grow: 5 };
/** --- plate-redesign --- The steps before that frame whose events are noted, so the first frame has its tail and its hits (longer than a tail). */
const PREVIEW_LEAD_STEPS = 30;

/** --- plate-redesign --- A mode's words in the preview: the hook, and what its count counts (the canvas' own messages, in the page's language). */
export interface PreviewWords {
  hook: string;
  count: string;
}

/** --- plate-redesign --- What a preview keeps between two frames of a run: its events, its tail and its head block. */
export interface PreviewScene {
  mode: ModeId;
  /** The world the run plays in (the drawing scales its square to the frame's width). */
  world: { width: number; height: number };
  words: PreviewWords;
  locale: string;
  tail: HouseTail;
  breaks: HouseBreakLog;
  notes: DropHouseNotes;
  grow: GrowLayer;
  growLook: GrowLook | null;
  head: HeadFrame;
}

/** A headless engine for `mode`: the settings and the seed its card opens, in the world its card's picture is taken in, `PREVIEW_FROM_SEC` into the run. */
export function createPreviewEngine(mode: ModeId, words: PreviewWords, locale: string, fromSec = PREVIEW_FROM_SEC[mode] ?? 0): { engine: PhysicsEngine; scene: PreviewScene } {
  void clipFontsReady();
  const settings = settingsFromSearchParams(new URLSearchParams(cardQuery(mode)));
  const engine = createEngineForSettings(physicsConfigOfSettings(settings, HERO_WORLD), mode, modeSettingsOfSettings(settings), HERO_MOMENTS[mode].seed);
  engine.setWallBreakStyle("none"); // (the look draws a break itself: no particles)
  const scene: PreviewScene = { mode, world: HERO_WORLD, words, locale, tail: new HouseTail(), breaks: new HouseBreakLog(), notes: new DropHouseNotes(), grow: new GrowLayer(), growLook: mode === "grow" ? growLookOf(settings) : null, head: emptyHead() };
  for (let i = Math.round((fromSec * 1000) / STEP_MS); i > 0; i--) {
    engine.update(STEP_MS, 0);
    if (i > 1 && i <= PREVIEW_LEAD_STEPS) notePreview(engine, scene); // (the last step's are noted as it is drawn)
  }
  return { engine, scene };
}

/** What the scene keeps of the frame the engine is at: a ring that broke, a note that sounded, the ball's way. */
function notePreview(engine: PhysicsEngine, scene: PreviewScene): void {
  const side = Math.min(scene.world.width, scene.world.height);
  const balls = engine.getBalls();
  const now = engine.getElapsedMs();
  const broken = engine.getBrokenWalls();
  if (scene.mode === "drop") scene.notes.note(engine.getDropView(), engine.getObstacles(), balls, engine.getDropSettings().sizeVariation);
  else scene.breaks.note(broken, now);
  if (balls.length !== 1) {
    scene.tail.rest(now, balls.length > 1);
    return;
  }
  const room = engine.getCircularWalls().find((_, i) => !broken.has(i))?.radius ?? Infinity;
  scene.tail.note(balls[0].id, balls[0].x, balls[0].y, balls[0].radius, now, 0.25 * side, houseTailReach(balls[0].radius, side, room));
}

/** Advances the engine by a frame's worth of fixed steps (at most four, so a slow frame never snowballs). */
export function stepPreview(engine: PhysicsEngine, state: { acc: number }, frameMs: number): void {
  state.acc = Math.min(state.acc + frameMs, STEP_MS * 4);
  while (state.acc >= STEP_MS) {
    engine.update(STEP_MS, 0);
    state.acc -= STEP_MS;
  }
}

export interface PreviewPalette {
  background: string;
  wall: string;
  ball: string;
}

const ends: SegmentEnds = { x1: 0, y1: 0, x2: 0, y2: 0 };

/** --- plate-redesign --- The head block's margin at 1080 (headBlock.ts), and the most a field is drawn larger. */
const WORDS_MARGIN = 64;
const RING_SCALE_MAX = 1.3;

/** How much larger a mode of one ring is drawn: its ring as wide as the words over it are set, as in the clip (1 for every other field). */
export function previewRingScale(mode: ModeId, radius: number, side: number, line: number): number {
  if ((mode !== "multiply" && mode !== "grow") || !(radius > 0)) return 1;
  return Math.min(RING_SCALE_MAX, Math.max(1, (side / 2 - (WORDS_MARGIN * side) / CLIP_UNIT - line) / radius));
}

/** Every ring: the next one to break in the wall colour, the ones behind it waiting, a broken one a hairline where it stood. */
function drawRings(ctx: CanvasRenderingContext2D, engine: PhysicsEngine, cx: number, cy: number, side: number, line: number, palette: PreviewPalette): void {
  const walls = engine.getCircularWalls();
  const rotations = engine.getWallRotations();
  const broken = engine.getBrokenWalls();
  let next = 0;
  while (next < walls.length - 1 && broken.has(next)) next++;
  const waiting = clipWaiting(palette.wall, palette.background);
  ctx.lineCap = "butt";
  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    if (broken.has(i)) {
      ctx.strokeStyle = CLIP.ghost;
      ctx.lineWidth = clipHair(side);
      ctx.beginPath();
      ringArc(ctx, cx, cy, wall.radius, 0, TWO_PI);
      ctx.stroke();
      continue;
    }
    ctx.strokeStyle = i === next ? palette.wall : waiting;
    ctx.lineWidth = line;
    const rot = rotations[i] || 0;
    const c0 = gapWrap(wall.gaps);
    let cursor = c0;
    for (const gap of wall.gaps) {
      const start = gap.startAngle + rot;
      if (start > cursor + rot) {
        ctx.beginPath();
        ctx.arc(cx, cy, wall.radius, cursor + rot, start);
        ctx.stroke();
      }
      cursor = gap.endAngle;
    }
    if (cursor < TWO_PI + c0) {
      ctx.beginPath();
      // --- ring-arc --- (round two, B8) a ring without gaps as the whole circle from 0, as Canvas.tsx draws it: Chromium strokes
      // nothing for a turned full turn on about 1.5 % of its angles, so the landing's preview lost its ring for a frame or two
      ringArc(ctx, cx, cy, wall.radius, cursor + rot, TWO_PI + c0 + rot);
      ctx.stroke();
    }
  }
}

function disc(ctx: CanvasRenderingContext2D, ball: Ball, color: string): void {
  if (!(Number.isFinite(ball.x) && Number.isFinite(ball.y) && ball.radius > 0)) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, TWO_PI);
  ctx.fill();
}

/** The balls: each one flat disc with its tail, Ball Drop's in their notes' colours, Grow's disc without one once it is large. */
function drawBalls(ctx: CanvasRenderingContext2D, engine: PhysicsEngine, scene: PreviewScene, cx: number, cy: number, side: number, h: HouseFrame, palette: PreviewPalette): void {
  const balls = engine.getBalls();
  const now = engine.getElapsedMs();
  const drop = scene.mode === "drop";
  const spread = drop ? engine.getDropSettings().sizeVariation : 0;
  const launch = scene.tail.launch;
  if (launch) drawHouseLaunch(ctx, launch.x, launch.y, launch.radius, now - launch.atMs, houseRingReach(launch.x, launch.y, launch.radius, HOUSE_LAUNCH.reach * side, cx, cy, h), h);
  const grow = scene.growLook ? engine.getGrowView() : null;
  for (let i = 0; i < balls.length; i++) {
    const ball = balls[i];
    const color = drop ? dropHouseBallColor(ball, spread) : grow ? growHouseColor(ball, scene.growLook) : palette.ball;
    if (balls.length === 1) {
      if (scene.tail.count > 1) scene.tail.draw(ctx, grow ? growHouseTail(ball.radius, grow.cap) : ball.radius, color);
    } else if (i < 30 && ball.trail.length > 1) {
      const len = ball.trail.length;
      drawHouseTail(ctx, len, (k) => ball.trail[(ball.trailIndex + k) % len], ball.radius, color, 0.8, Math.max(houseTailFrom(len, ball.radius, side), houseSwarmTailFrom(len, balls.length)));
    }
    disc(ctx, ball, color);
  }
}

/** The count of the mode's own head block: the rings left, the balls, the notes in place, the share of the ring filled. */
function handCount(engine: PhysicsEngine, scene: PreviewScene): void {
  const label = scene.words.count;
  if (scene.mode === "classic") {
    const view = engine.getRingEscapeView();
    if (view && view.rings > 1) handCounter({ value: String(Math.max(0, view.rings - view.escaped)), unit: `/ ${view.rings}`, label });
  } else if (scene.mode === "multiply") {
    const view = engine.getMultiplyView();
    handCounter({ value: String(Math.floor(Math.max(view.count, engine.getBalls().length))), unit: Number.isFinite(view.limit) ? `/ ${view.limit}` : "", label });
  } else if (scene.mode === "drop") {
    const total = engine.getDropProgress().total;
    handCounter({ value: String(Math.min(total, engine.getDropView().lockMs.size)), unit: `/ ${total}`, label });
  } else if (scene.mode === "grow") {
    handCounter({ value: String(Math.floor(100 * Math.min(1, growMeterShare(engine.getGrowView(), engine.getBalls())) + 1e-9)), unit: "%", label });
  }
}

/**
 * Draws one frame of the run into `ctx` (scaled so that the frame is `width` × `height`): the ground, the world's square
 * across the frame's width and the head block over it. Without a scene, the rings, the bars and the balls alone, in a world
 * of the frame's size.
 */
export function drawPreview(ctx: CanvasRenderingContext2D, engine: PhysicsEngine, width: number, height: number, palette: PreviewPalette, scene?: PreviewScene): void {
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);
  if (!scene) {
    const side = Math.min(width, height);
    drawRings(ctx, engine, width / 2, height / 2, side, clipLine(side), palette);
    ctx.strokeStyle = palette.wall;
    ctx.fillStyle = palette.wall;
    for (const o of engine.getObstacles()) {
      ctx.beginPath();
      if (o.kind === "circle") {
        ctx.arc(o.x, o.y, o.radius, 0, TWO_PI);
        ctx.fill();
      } else {
        segmentEndpoints(o, ends);
        ctx.lineWidth = Math.max(clipLine(side), o.thickness);
        ctx.moveTo(ends.x1, ends.y1);
        ctx.lineTo(ends.x2, ends.y2);
        ctx.stroke();
      }
    }
    for (const ball of engine.getBalls()) disc(ctx, ball, palette.ball);
    return;
  }
  const { world } = scene;
  const side = Math.min(world.width, world.height);
  const place = headPlace(width, height);
  const cx = world.width / 2;
  const cy = world.height / 2;
  const now = engine.getElapsedMs();
  const h = beginHouse(side, palette.wall, palette.background, now);
  notePreview(engine, scene);
  ctx.save();
  ctx.beginPath();
  ctx.rect(place.square.x, place.square.y, place.square.side, place.square.side);
  ctx.clip();
  ctx.translate(place.square.x + place.square.side / 2, place.square.y + place.square.side / 2);
  const k = previewRingScale(scene.mode, engine.getCircularWalls()[0]?.radius ?? 0, side, clipLine(side));
  ctx.scale((k * place.square.side) / side, (k * place.square.side) / side);
  h.line /= k; // (a line keeps the look's weight on the picture)
  h.hair /= k;
  ctx.translate(-cx, -cy);
  if (scene.mode === "drop") {
    const view = engine.getDropView();
    drawDropHouse(ctx, view, engine.getObstacles(), scene.notes, h);
  } else {
    const walls = engine.getCircularWalls();
    const broken = engine.getBrokenWalls();
    drawRings(ctx, engine, cx, cy, side, h.line, palette);
    scene.breaks.draw(ctx, walls, cx, cy, now, h);
    drawHouseHits(ctx, engine.getWallContacts(), now, walls, broken, cx, cy, h);
  }
  const grow = scene.growLook ? engine.getGrowView() : null;
  if (grow && scene.growLook) scene.grow.drawMarkers(ctx, grow, scene.growLook, now, palette.wall, cx, cy);
  drawBalls(ctx, engine, scene, cx, cy, side, h, palette);
  if (scene.mode === "drop") drawDropHouseFinale(ctx, engine.getDropView(), engine.getBalls(), engine.getDropSettings().sizeVariation, h);
  if (grow) scene.grow.drawEffects(ctx, grow, now, palette.ball, cx, cy, engine.getBalls());
  ctx.restore();
  endHouse();
  beginHead(scene.head, undefined, scene.locale, now);
  handHook(scene.words.hook);
  handCount(engine, scene);
  endHead();
  drawHead(ctx, scene.head, place.geometry);
}
