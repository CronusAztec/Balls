// --- plate-redesign ---
// Square Racing Grand Prix in the house look ("Plate"): a bone corridor on the ground, the obstacles as bone lines, discs
// and rings, the racers as flat squares with their place in the ground colour, the standings as a ruled list, the podium
// as three drawn steps. No pill, no plate, no glow, no veil, no crown, no confetti, no emoji.
//
// raceRenderer.ts keeps the bookkeeping (the cup's table, the podium's moment, the words the page's status region says)
// and calls these where `houseFrame()` is set. Nothing here reads a clock or writes to the engine: a frame is a function
// of the view.
import { CLIP, CLIP_SET, CLIP_UNIT, clipMix } from "@/lib/clipLook";
import { COUNT_BEAT_MS, type RaceView } from "@/lib/physics/modes/race";
import { hudFixed } from "@/lib/loop/hud"; // (the gaps and the times in the page's decimal mark)
import { segmentEndpoints, type SegmentEnds } from "@/lib/physics/obstacles";
import { TRACK_X0, TRACK_X1, firstRowFrom, type RaceRow, type RaceTrack } from "@/lib/physics/raceTrack";
import type { Ball } from "@/lib/physics/types";
import { racerColor } from "@/lib/raceRoster";
import { headOpen } from "@/lib/recording/headBlock";
import { clipFont, fillTabular, tabularWidth, textFont } from "./clipType";
import { DEFAULT_HOUSE_WORDS, drawHouseWiden, houseStruck } from "./houseEvents";
import { HOUSE_CROWD_TAILS, drawHouseTail, houseTailFrom } from "./houseFeed";
import type { HouseView } from "./houseView";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseHatch, drawHouseList, houseListRow, houseNamesIn, type HouseListRow } from "./sideHouse";

const TWO_PI = Math.PI * 2;

/** A struck obstacle, a used pad and a swap zone stay marked this long (simulation ms): the mode's own flash length. */
export const RACE_HOUSE_FLASH_MS = 350;
/** How much heavier a struck line is, and how much larger a struck peg, at the blow. */
export const RACE_HOUSE_STRUCK = { line: 1.2, peg: 0.3 } as const;
/** A swapped racer's ring: from and to (ball radii), and how long (simulation ms). */
export const RACE_HOUSE_SWAP = { from: 1.3, to: 2.8, ms: 520 } as const;
/** The countdown's numeral, as a share of the field's side, and how much larger it is on its beat. */
export const RACE_HOUSE_COUNT = { size: 0.2, swell: 0.22, ms: 220 } as const;
/** The podium: the steps' heights (first, second, third), a step's width and the gap between two, the line they stand on and where the rest of the order starts, as shares of the field's side. */
export const RACE_HOUSE_PODIUM = { steps: [0.36, 0.27, 0.19], width: 0.29, gap: 0.02, base: 0.6, rest: 0.735, restBottom: 0.918, riseMs: 600, clearMs: 400 } as const;

/**
 * The racer colours in the look, by slot. The first eight are the ordered set in its order, as in every contest between
 * sides (racer 1 vermilion, racer 2 cobalt, racer 3 amber …), so a colour goes by one name in all of them; the next eight
 * are mixes of the same pigments with a name of their own (`RACE_HOUSE_NAME_KEYS`). Sixteen: a larger grid keeps the
 * page's colours.
 */
export const RACE_HOUSE_COLORS: readonly string[] = [
  ...CLIP_SET,
  clipMix(CLIP.vermilion, CLIP.amber, 0.55),
  clipMix(CLIP.viridian, CLIP.amber, 0.5),
  clipMix(CLIP.teal, CLIP.bone, 0.5),
  clipMix(CLIP.amber, CLIP.ground, 0.5),
  clipMix(CLIP.cobalt, CLIP.violet, 0.5),
  CLIP.dim,
  clipMix(CLIP.vermilion, CLIP.ground, 0.5),
  clipMix(CLIP.viridian, CLIP.bone, 0.5),
];

/** The names of the mixes after the ordered set: "Orange", "Lime", "Cyan", "Brown", "Indigo", "Silver", "Maroon", "Mint" (keys of the Controls namespace). */
export const RACE_HOUSE_NAME_KEYS: readonly string[] = ["rcName6", "rcName9", "rcName8", "rcName11", "rcName13", "rcName14", "rcName15", "rcName16"];

/**
 * The racers' names in the look, for the panel and the clip alike: the ordered set's from the message the other contests
 * use (`list`: `Simulator.canvasHouseSideNames`), then the mixes' (`t`: the Controls namespace).
 */
export function raceHouseNames(t: (key: string) => string, list?: string | null): string[] {
  const set = houseNamesIn(list || DEFAULT_HOUSE_WORDS.sideNames || "").slice(0, CLIP_SET.length);
  return [...set, ...RACE_HOUSE_NAME_KEYS.map((key) => t(key))];
}

/**
 * Racer `i`'s colour in the look: the pigment of its slot while it races in the page's default colour for that slot, a
 * colour of the visitor's own (a Teams roster's) as it is.
 */
export function raceHouseColor(i: number, pageColor: string | null | undefined): string {
  if (i >= 0 && i < RACE_HOUSE_COLORS.length && (!pageColor || pageColor.toLowerCase() === racerColor(i).toLowerCase())) return RACE_HOUSE_COLORS[i];
  return pageColor || CLIP.bone;
}

/**
 * How far the look moves the world sideways (px): with the standings and the map both off, the corridor stands in the
 * middle of the square (the track keeps the left of the square for them: lib/physics/raceTrack.ts); 0 otherwise.
 */
export function raceHouseShift(view: Pick<RaceView, "track">, standings: boolean, map: boolean): number {
  const track = view.track;
  if (!track || standings || map) return 0;
  return (0.5 - (TRACK_X0 + TRACK_X1) / 2) * track.field.size;
}

/**
 * With the standings and the map both off the corridor has the square to itself: it is drawn `k` times its size about the
 * height the camera keeps the leader at (`at`, a share of the side), so a racer's place is read at phone size.
 */
export const RACE_HOUSE_ZOOM = { k: 1.3, at: 0.6 } as const;

/** The corridor's view on the scrolled and shifted world (houseView.ts), null while the list or the map stand beside it. */
export function raceHouseView(view: Pick<RaceView, "track" | "cameraY">, standings: boolean, map: boolean): HouseView | null {
  const track = view.track;
  if (!track || standings || map) return null;
  const { k, at } = RACE_HOUSE_ZOOM;
  const px = (track.left + track.right) / 2;
  const py = view.cameraY + track.field.top + at * track.field.size;
  return { k, x: px - k * px, y: py - k * py };
}

export interface RaceHouseLook {
  /** The colour of racer `i` (`raceHouseColor()`). */
  colorOf: (i: number) => string;
  nameOf: (i: number) => string;
  /** A Teams roster's emoji of racer `i` as a sprite (the visitor's own), or null. */
  spriteOf: (i: number) => HTMLCanvasElement | null;
  showTrails: boolean;
  trailThickness: number;
}

/** Milliseconds as seconds with `decimals` decimals, in the page's style ("0.2", "0,2"); never below zero. */
function raceSeconds(ms: number, decimals: number, locale?: string): string {
  return hudFixed(Math.max(0, ms) / 1000, decimals, locale);
}

function words(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, ground: string, align: CanvasTextAlign = "center") {
  ctx.font = textFont(Math.max(8, size), 600);
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, 0.3 * size);
  ctx.strokeStyle = ground;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/**
 * World space, under the racers: the corridor's walls (the run's start on them), the distance ticks, the gate, the
 * lap lines, the finish and the rows in view.
 */
export function drawRaceHouseWorld(
  ctx: CanvasRenderingContext2D,
  view: RaceView,
  h: HouseFrame,
  look: RaceHouseLook,
  labels: { lap: (n: number, total: number) => string; finish: string; swap: string },
  viewTop: number,
  viewBottom: number,
  finishLabel: boolean,
  ends: SegmentEnds,
): void {
  const track = view.track;
  if (!track) return;
  const S = track.field.size;
  const t = view.timeMs;
  const top = Math.max(track.ceilingY, viewTop);
  const bottom = Math.min(track.floorY, viewBottom);
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  // Distance ticks every half screen: what the scroll is read against.
  ctx.strokeStyle = CLIP.ghost;
  ctx.lineWidth = h.hair;
  ctx.lineCap = "butt";
  const tick = 0.5 * S;
  ctx.beginPath();
  for (let y = track.yStart + Math.ceil((top - track.yStart) / tick) * tick; y <= bottom; y += tick) {
    ctx.moveTo(track.left, y);
    ctx.lineTo(track.left + 0.04 * S, y);
    ctx.moveTo(track.right - 0.04 * S, y);
    ctx.lineTo(track.right, y);
  }
  ctx.stroke();
  // The walls.
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.line;
  ctx.lineCap = "square";
  ctx.beginPath();
  ctx.moveTo(track.left, track.ceilingY);
  ctx.lineTo(track.left, track.floorY);
  ctx.moveTo(track.right, track.ceilingY);
  ctx.lineTo(track.right, track.floorY);
  ctx.moveTo(track.left, track.ceilingY);
  ctx.lineTo(track.right, track.ceilingY);
  ctx.moveTo(track.left, track.floorY);
  ctx.lineTo(track.right, track.floorY);
  ctx.stroke();
  drawGate(ctx, view, track, h, t);
  // Lap lines and the finish.
  for (let lap = 1; lap < track.laps; lap++) {
    const y = track.yStart + lap * track.lapLength;
    if (y < viewTop - 20 || y > viewBottom + 20) continue;
    ctx.setLineDash([0.02 * S, 0.015 * S]);
    ctx.strokeStyle = h.color;
    ctx.lineWidth = h.hair;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(track.left, y);
    ctx.lineTo(track.right, y);
    ctx.stroke();
    ctx.setLineDash([]);
    words(ctx, labels.lap(lap + 1, track.laps), track.left + 0.5 * track.width, y - 0.024 * S, 0.026 * S, CLIP.dim, h.ground);
  }
  if (track.finishY >= viewTop - 0.05 * S && track.finishY <= viewBottom + 0.05 * S) {
    const cells = 16;
    const cw = track.width / cells;
    const ch = Math.max(3, 0.012 * S);
    ctx.fillStyle = h.color;
    for (let row = 0; row < 2; row++) for (let c = row; c < cells; c += 2) ctx.fillRect(track.left + c * cw, track.finishY - ch + row * ch, cw, ch);
    if (finishLabel) words(ctx, labels.finish, track.left + track.width / 2, track.finishY + 0.035 * S, 0.028 * S, CLIP.dim, h.ground);
  }
  const rows = track.rows;
  for (let k = firstRowFrom(rows, viewTop - 0.05 * S); k < rows.length && rows[k].top <= viewBottom + 0.05 * S; k++) drawRow(ctx, rows[k], view, track, h, look, labels.swap, t, ends);
  ctx.restore();
}

/** The start gate: a bone bar that slides open into the walls at the gun (the count itself is the numeral over the field). */
function drawGate(ctx: CanvasRenderingContext2D, view: RaceView, track: RaceTrack, h: HouseFrame, t: number) {
  const S = track.field.size;
  const open = Math.max(0, Math.min(1, (t - view.goAtMs) / 300));
  const y = track.yStart;
  const bar = Math.max(3, 0.012 * S);
  const half = track.width / 2;
  const w = half * (1 - open);
  ctx.fillStyle = h.color;
  if (open === 0) ctx.fillRect(track.left, y - bar / 2, track.width, bar); // (one bar while it is shut: no seam in the middle)
  else if (w > 0.5) {
    ctx.fillRect(track.left, y - bar / 2, w, bar);
    ctx.fillRect(track.right - w, y - bar / 2, w, bar);
  }
}

function drawRow(ctx: CanvasRenderingContext2D, row: RaceRow, view: RaceView, track: RaceTrack, h: HouseFrame, look: RaceHouseLook, swapWord: string, t: number, ends: SegmentEnds) {
  if (row.zone) {
    // A swap zone: a hatched band between two hairlines; the lines are struck when it swaps two racers.
    const z = row.zone;
    const zh = z.y1 - z.y0;
    const used = z.used && z.a >= 0;
    const struck = used ? houseStruck(t - z.atMs, 2 * RACE_HOUSE_FLASH_MS) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(track.left, z.y0, track.width, zh);
    ctx.clip();
    drawHouseHatch(ctx, track.left, z.y0, track.width, zh, h, used ? CLIP.hatch : CLIP.ghost);
    ctx.restore();
    ctx.strokeStyle = used && struck <= 0 ? CLIP.ghost : h.color;
    ctx.lineWidth = h.hair * (1 + 2 * struck);
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(track.left, z.y0);
    ctx.lineTo(track.right, z.y0);
    ctx.moveTo(track.left, z.y1);
    ctx.lineTo(track.right, z.y1);
    ctx.stroke();
    words(ctx, swapWord, track.left + track.width / 2, z.y, 0.5 * zh, used ? CLIP.ghost : CLIP.dim, h.ground);
    if (z.first >= 0 && !z.used) {
      // The armed zone shows who waits to be swapped.
      ctx.fillStyle = look.colorOf(z.first);
      ctx.fillRect(track.right - 0.9 * zh, z.y0 + 0.2 * zh, 0.6 * zh, 0.6 * zh);
    }
  }
  for (const pad of row.pads) {
    // A turbo pad: amber chevrons running down it, heavier for a moment under a racer.
    const ph = pad.y1 - pad.y0;
    const struck = houseStruck(t - pad.lastAtMs, RACE_HOUSE_FLASH_MS);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.x0, pad.y0, pad.x1 - pad.x0, ph);
    ctx.clip();
    ctx.strokeStyle = CLIP.amber;
    const weight = Math.max(1.5, 0.14 * ph) * (1 + 0.9 * struck);
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
    const step = 0.9 * ph;
    const shift = ((t / 1000) * 2.5 * ph) % step;
    for (let y = pad.y0 - step + shift; y < pad.y1 + step; y += step) {
      // (a row thins to nothing as it reaches the pad's edge, so no tips are left over at the clip)
      const inside = Math.min(1, (y - 0.25 * ph - pad.y0) / (0.2 * ph), (pad.y1 - y - 0.1 * ph) / (0.2 * ph));
      if (inside <= 0.1) continue;
      ctx.lineWidth = weight * inside;
      ctx.beginPath();
      for (let x = pad.x0 + 0.5 * ph; x < pad.x1; x += 1.6 * ph) {
        ctx.moveTo(x - 0.35 * ph, y - 0.25 * ph);
        ctx.lineTo(x, y + 0.1 * ph);
        ctx.lineTo(x + 0.35 * ph, y - 0.25 * ph);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const o of row.obstacles) {
    const struck = houseStruck(t - o.lastHitMs, RACE_HOUSE_FLASH_MS);
    const by = struck > 0 && o.lastRacer >= 0 ? look.colorOf(o.lastRacer) : h.color; // (a struck thing wears the racer's colour for the moment)
    const shape = o.shape;
    if (shape.kind === "circle") {
      if (o.role === "bumper") {
        // A bumper: a ring, not a disc (it throws a racer back).
        const weight = Math.min(h.line, 0.45 * shape.radius) * (1 + RACE_HOUSE_STRUCK.line * struck);
        ctx.strokeStyle = by;
        ctx.lineWidth = weight;
        ctx.beginPath();
        ctx.arc(shape.x, shape.y, Math.max(0.5, shape.radius - weight / 2), 0, TWO_PI);
        ctx.stroke();
        ctx.fillStyle = by;
        ctx.beginPath();
        ctx.arc(shape.x, shape.y, 0.22 * shape.radius, 0, TWO_PI);
        ctx.fill();
      } else {
        ctx.fillStyle = by;
        ctx.beginPath();
        ctx.arc(shape.x, shape.y, shape.radius * (1 + RACE_HOUSE_STRUCK.peg * struck), 0, TWO_PI);
        ctx.fill();
      }
    } else {
      segmentEndpoints(shape, ends);
      const spinner = o.role === "spinner";
      ctx.strokeStyle = by;
      ctx.lineCap = "butt";
      ctx.lineWidth = Math.max(shape.thickness, 0.75 * h.hair) * (1 + (spinner ? 0.5 : RACE_HOUSE_STRUCK.line) * struck);
      ctx.beginPath();
      ctx.moveTo(ends.x1, ends.y1);
      ctx.lineTo(ends.x2, ends.y2);
      ctx.stroke();
      if (spinner) {
        // Its hub: a ground dot in a line-coloured one.
        ctx.fillStyle = h.color;
        ctx.beginPath();
        ctx.arc(shape.x, shape.y, 1.1 * shape.thickness, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = h.ground;
        ctx.beginPath();
        ctx.arc(shape.x, shape.y, 0.5 * shape.thickness, 0, TWO_PI);
        ctx.fill();
      }
    }
  }
}

/**
 * World space, the racers, last of the standings first so the leader is on top: a short flat tail (every racer's on a
 * small grid, the leader's alone on a large one), under every racer, the flat square or disc with the ground round it, its place in the
 * ground colour (or the roster's emoji), a hairline ring round the leader, and one widening ring after a swap.
 */
export function drawRaceHouseRacers(ctx: CanvasRenderingContext2D, balls: readonly Ball[], view: RaceView, h: HouseFrame, look: RaceHouseLook): void {
  const track = view.track;
  if (!track) return;
  const base = view.ballIds[0];
  const t = view.timeMs;
  const square = view.settings.shape === "square";
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  const ballOf = (i: number): Ball | undefined => (balls[i] && balls[i].id - base === i ? balls[i] : balls.find((b) => b.id - base === i));
  // the tails first, so no tail crosses a racer's place
  for (let k = view.order.length - 1; k >= 0; k--) {
    const ball = ballOf(view.order[k]);
    if (!ball || !look.showTrails || ball.trail.length <= 1 || (view.racers > HOUSE_CROWD_TAILS && k !== 0)) continue;
    const len = ball.trail.length;
    const trail = ball.trail;
    const at0 = ball.trailIndex;
    drawHouseTail(ctx, len, (j) => trail[(at0 + j) % len], ball.radius, look.colorOf(view.order[k]), look.trailThickness, houseTailFrom(len, ball.radius, h.side));
  }
  for (let k = view.order.length - 1; k >= 0; k--) {
    const i = view.order[k];
    const ball = ballOf(i);
    if (!ball) continue;
    const color = look.colorOf(i);
    const r = ball.radius;
    const half = square ? 0.9 * r : r;
    const rim = Math.max(1, Math.min(h.hair, 0.2 * r));
    ctx.save();
    ctx.translate(ball.x, ball.y);
    if (square) ctx.rotate(view.roll[i]);
    ctx.fillStyle = h.ground;
    if (square) ctx.fillRect(-half - rim, -half - rim, 2 * (half + rim), 2 * (half + rim));
    else {
      ctx.beginPath();
      ctx.arc(0, 0, half + rim, 0, TWO_PI);
      ctx.fill();
    }
    ctx.fillStyle = color;
    if (square) ctx.fillRect(-half, -half, 2 * half, 2 * half);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, half, 0, TWO_PI);
      ctx.fill();
    }
    const sprite = look.spriteOf(i);
    if (sprite) ctx.drawImage(sprite, -0.85 * half, -0.85 * half, 1.7 * half, 1.7 * half);
    else if (half >= 5) {
      ctx.rotate(square ? -view.roll[i] : 0);
      ctx.font = clipFont(Math.max(6, 1.25 * half), 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = h.ground;
      ctx.fillText(String(k + 1), 0, 0.06 * half);
    }
    ctx.restore();
    if (k === 0 && view.place[i] === 0 && view.phase === "racing") {
      ctx.strokeStyle = h.color;
      ctx.lineWidth = Math.max(1, 0.66 * h.hair);
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 1.75 * r, 0, TWO_PI);
      ctx.stroke();
    }
    const swap = t - view.swapAtMs[i];
    if (swap >= 0 && swap < RACE_HOUSE_SWAP.ms) drawHouseWiden(ctx, ball.x, ball.y, swap, RACE_HOUSE_SWAP.from * r, RACE_HOUSE_SWAP.to * r, color, h.hair, RACE_HOUSE_SWAP.ms);
    const boost = t - view.boostAtMs[i];
    if (boost >= 0 && boost < RACE_HOUSE_FLASH_MS) drawHouseWiden(ctx, ball.x, ball.y, boost, 1.2 * r, 2.2 * r, CLIP.amber, h.hair, RACE_HOUSE_FLASH_MS);
  }
  ctx.restore();
}

/** The countdown's numeral (or the gun's word for a moment after it), flat in the line colour, larger on its beat. */
export function drawRaceHouseCountdown(ctx: CanvasRenderingContext2D, view: RaceView, h: HouseFrame, go: string, shift: number): void {
  const track = view.track;
  if (!track) return;
  const S = track.field.size;
  const t = view.timeMs;
  let text = "";
  let age = 0;
  let alpha = 1;
  if (view.phase === "countdown") {
    const beat = Math.min(2, Math.floor(t / COUNT_BEAT_MS));
    text = String(3 - beat);
    age = t - beat * COUNT_BEAT_MS;
  } else if (t - view.goAtMs < 700) {
    text = go;
    age = t - view.goAtMs;
    alpha = age < 450 ? 1 : Math.max(0, 1 - (age - 450) / 250);
  }
  if (!text || alpha <= 0) return;
  const fs = RACE_HOUSE_COUNT.size * S * (1 + RACE_HOUSE_COUNT.swell * houseStruck(age, RACE_HOUSE_COUNT.ms));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowBlur = 0;
  ctx.font = clipFont(fs, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, 0.1 * fs);
  ctx.strokeStyle = h.ground;
  const x = (track.left + track.right) / 2 + shift;
  ctx.strokeText(text, x, track.field.cy);
  ctx.fillStyle = h.color;
  ctx.fillText(text, x, track.field.cy);
  ctx.restore();
}

/**
 * Screen space, the left of the square: the standings as a ruled list (sideHouse.ts `drawHouseList`): a racer a row in
 * the order of the race, its square, its name and its gap to the leader (the leader's own word, a finisher's place, DNF).
 * Returns the rows it drew.
 */
export function drawRaceHouseStandings(
  ctx: CanvasRenderingContext2D,
  view: RaceView,
  h: HouseFrame,
  look: RaceHouseLook,
  labels: { leader: string; dnf: string; place: (n: number) => string; locale?: string },
  rows: HouseListRow[],
  insetTop: number,
): number {
  const track = view.track;
  if (!track) return 0;
  const f = track.field;
  const S = f.size;
  const n = view.racers;
  for (let k = 0; k < n; k++) {
    const i = view.order[k];
    const row = rows[k] ?? (rows[k] = { color: "", name: "", value: "", strong: false });
    const place = view.place[i];
    row.color = look.colorOf(i);
    row.name = look.nameOf(i);
    row.value = place < 0 ? labels.dnf : place > 0 ? labels.place(place) : k === 0 ? labels.leader : `+${raceSeconds(view.gapMs[i], 1, labels.locale ?? headOpen()?.locale)}`;
    row.strong = k === 0 || place > 0;
  }
  return drawHouseList(ctx, rows, n, f.left + 0.03 * S, f.top + 0.03 * S + insetTop, (TRACK_X0 - 0.07) * S, f.bottom - 0.1 * S, h);
}

/** Screen space, right of the corridor: the whole track as one hairline, the lap lines as ticks, the view as a bracket, a square a racer. */
export function drawRaceHouseMap(ctx: CanvasRenderingContext2D, view: RaceView, h: HouseFrame, look: RaceHouseLook): void {
  const track = view.track;
  if (!track) return;
  const f = track.field;
  const S = f.size;
  const cx = f.left + (TRACK_X1 + (1 - TRACK_X1) / 2) * S;
  const w = 0.022 * S;
  const y0 = f.top + 0.09 * S;
  const y1 = f.bottom - 0.09 * S;
  const span = Math.max(1, track.finishY - track.yStart);
  const at = (u: number) => y0 + Math.max(0, Math.min(1, u / span)) * (y1 - y0);
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  ctx.strokeStyle = CLIP.ghost;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  ctx.moveTo(cx, y0);
  ctx.lineTo(cx, y1);
  for (let lap = 1; lap < track.laps; lap++) {
    const y = at(lap * track.lapLength);
    ctx.moveTo(cx - 0.6 * w, y);
    ctx.lineTo(cx + 0.6 * w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = h.color;
  ctx.beginPath();
  ctx.moveTo(cx - 0.6 * w, y1);
  ctx.lineTo(cx + 0.6 * w, y1);
  // The part of the track in view: a bracket on the line's left.
  const vt = at(view.cameraY + f.top - track.yStart);
  const vb = Math.max(vt + 2, at(view.cameraY + f.bottom - track.yStart));
  ctx.moveTo(cx - 0.3 * w, vt);
  ctx.lineTo(cx - 0.75 * w, vt);
  ctx.lineTo(cx - 0.75 * w, vb);
  ctx.lineTo(cx - 0.3 * w, vb);
  ctx.stroke();
  const q = Math.max(3, 0.014 * S);
  for (let k = view.order.length - 1; k >= 0; k--) {
    const i = view.order[k];
    const y = at(view.progress[i]);
    const side = k === 0 ? 1.4 * q : q;
    ctx.fillStyle = h.ground;
    ctx.fillRect(cx - side / 2 - 1, y - side / 2 - 1, side + 2, side + 2);
    ctx.fillStyle = look.colorOf(i);
    ctx.fillRect(cx - side / 2, y - side / 2, side, side);
  }
  ctx.restore();
}

/**
 * The field back to the ground, in the current fill: the square, the margin the corridor is drawn past it above and
 * below (the world is drawn 40 px past the view), and as far to a side as the look moved the corridor.
 */
function clearField(ctx: CanvasRenderingContext2D, f: { left: number; top: number; bottom: number; size: number }, shift: number) {
  const past = 44;
  const aside = Math.abs(shift);
  ctx.fillRect(f.left - aside, f.top - past, f.size + 2 * aside, f.bottom - f.top + 2 * past);
}

/**
 * Screen space, the end: the field goes back to the ground (the track steps away over RACE_HOUSE_PODIUM.clearMs), three
 * bone steps rise with their places in the ground colour, the first three stand on them as their squares with their
 * names and times under the line, and the rest of the order is a ruled list in two columns below.
 */
export function drawRaceHousePodium(
  ctx: CanvasRenderingContext2D,
  view: RaceView,
  h: HouseFrame,
  look: RaceHouseLook,
  labels: { dnf: string; place: (n: number) => string; locale?: string },
  ageMs: number,
  rest: { firstPlace: number; racers: number[] },
  rows: HouseListRow[],
  shift = 0,
): void {
  const track = view.track;
  if (!track) return;
  const f = track.field;
  const S = f.size;
  const P = RACE_HOUSE_PODIUM;
  ctx.save();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = Math.max(0, Math.min(1, ageMs / P.clearMs));
  ctx.fillStyle = h.ground;
  clearField(ctx, f, shift);
  ctx.globalAlpha = 1;
  const rise = Math.min(1, Math.max(0, ageMs) / P.riseMs);
  const ease = 1 - (1 - rise) * (1 - rise);
  const order = view.finishOrder;
  const bw = P.width * S;
  const baseY = f.top + P.base * S;
  const first = order[0];
  const slots = [1, 0, 2]; // (second, first, third: left to right)
  ctx.textBaseline = "middle";
  for (let col = 0; col < 3; col++) {
    const slot = slots[col];
    const i = order[slot];
    if (i === undefined) continue;
    const x = f.cx + (col - 1) * (bw + P.gap * S);
    const sh = P.steps[slot] * S * ease;
    ctx.fillStyle = h.color;
    ctx.fillRect(x - bw / 2, baseY - sh, bw, sh);
    if (sh > 0.14 * S) {
      ctx.font = clipFont(0.11 * S, 800);
      ctx.textAlign = "center";
      ctx.fillStyle = h.ground;
      ctx.fillText(String(slot + 1), x, baseY - sh + 0.08 * S);
    }
    // The racer on its step.
    const q = 0.055 * S;
    const sy = baseY - sh - q - 0.012 * S;
    ctx.fillStyle = look.colorOf(i);
    if (view.settings.shape === "square") ctx.fillRect(x - q, sy - q, 2 * q, 2 * q);
    else {
      ctx.beginPath();
      ctx.arc(x, sy, q, 0, TWO_PI);
      ctx.fill();
    }
    const sprite = look.spriteOf(i);
    if (sprite) ctx.drawImage(sprite, x - 0.85 * q, sy - 0.85 * q, 1.7 * q, 1.7 * q);
    // Its name and its time under the line.
    ctx.font = textFont(0.035 * S, 600);
    ctx.textAlign = "center";
    ctx.fillStyle = h.color;
    ctx.fillText(look.nameOf(i), x, baseY + 0.043 * S, bw);
    ctx.font = textFont(0.0315 * S, 500);
    ctx.fillStyle = CLIP.dim;
    const time = slot === 0 ? `${raceSeconds(view.finishMs[i], 2, labels.locale ?? headOpen()?.locale)} s` : `+${raceSeconds(view.finishMs[i] - view.finishMs[first], 1, labels.locale ?? headOpen()?.locale)} s`;
    fillTabular(ctx, time, x - tabularWidth(ctx, time) / 2, baseY + 0.086 * S, "left");
  }
  // The line the steps stand on.
  ctx.fillStyle = h.color;
  ctx.fillRect(f.cx - 1.5 * bw - P.gap * S, baseY, 3 * bw + 2 * P.gap * S, Math.max(1, h.hair));
  // The rest of the order: a ruled list, two columns.
  const n = rest.racers.length;
  if (n > 0) {
    const rowH = houseListRow(h.side);
    const top = f.top + P.rest * S;
    const bottom = f.top + P.restBottom * S;
    const per = Math.max(1, Math.min(Math.ceil(n / 2), Math.floor((bottom - top) / rowH)));
    const wide = 3 * bw + 2 * P.gap * S; // (as wide as the steps: the words' own margins)
    const colW = (wide - 2 * P.gap * S) / 2;
    for (let col = 0; col < 2; col++) {
      let count = 0;
      for (let k = col * per; k < n && count < per; k++, count++) {
        const i = rest.racers[k];
        const row = rows[count] ?? (rows[count] = { color: "", name: "", value: "", strong: false });
        const place = view.place[i];
        row.color = look.colorOf(i);
        row.name = `${rest.firstPlace + k}. ${look.nameOf(i)}`;
        row.value = place < 0 ? labels.dnf : `+${raceSeconds(place === 0 ? view.gapMs[i] : view.finishMs[i] - view.finishMs[first], 1, labels.locale ?? headOpen()?.locale)}`;
        row.strong = place > 0;
      }
      if (count > 0) drawHouseList(ctx, rows, count, f.cx - wide / 2 + col * (colW + 2 * P.gap * S), top, colW, bottom + 1, h);
    }
  }
  ctx.restore();
}

/**
 * Screen space, the cup's table after the podium: the field back to the ground, the cup's name, the race's number and a
 * ruled row a racer (place, square, name, what this race gave, the points). `gained(i)` is this race's points for racer i.
 */
export function drawRaceHouseCup(
  ctx: CanvasRenderingContext2D,
  view: RaceView,
  h: HouseFrame,
  look: RaceHouseLook,
  cup: { racers: number; races: number; points: readonly number[] },
  order: readonly number[],
  title: string,
  raceLine: string,
  points: string,
  gained: (i: number) => number,
  ageMs: number,
  shift = 0,
): void {
  const track = view.track;
  if (!track) return;
  const f = track.field;
  const S = f.size;
  const u = S / CLIP_UNIT;
  ctx.save();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = h.ground;
  clearField(ctx, f, shift);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const x0 = f.left + 0.14 * S;
  const x1 = f.right - 0.14 * S;
  ctx.font = clipFont(0.06 * S, 700);
  ctx.fillStyle = h.color;
  ctx.fillText(title, x0, f.top + 0.085 * S, x1 - x0);
  ctx.font = textFont(0.028 * S, 500);
  ctx.fillStyle = CLIP.dim;
  ctx.fillText(raceLine, x0, f.top + 0.14 * S);
  const n = cup.racers;
  const rh = Math.min(0.05 * S, (0.72 * S) / Math.max(1, n));
  const fs = 0.56 * rh;
  const rule = Math.max(1, h.hair / 3);
  const top = f.top + 0.185 * S;
  ctx.fillStyle = CLIP.ghost;
  ctx.fillRect(x0, top - rule, x1 - x0, rule);
  for (let k = 0; k < order.length; k++) {
    const i = order[k];
    const y = top + k * rh + 0.5 * rh;
    const show = Math.max(0, Math.min(1, (ageMs - 60 * k) / 250));
    if (show <= 0) continue;
    ctx.globalAlpha = show;
    ctx.font = textFont(fs, 500);
    ctx.fillStyle = CLIP.dim;
    fillTabular(ctx, String(k + 1), x0 + 1.4 * fs, y, "right");
    const q = Math.max(4, 0.66 * fs);
    ctx.fillStyle = look.colorOf(i);
    ctx.fillRect(x0 + 1.9 * fs, y - q / 2, q, q);
    ctx.textAlign = "left";
    ctx.fillStyle = h.color;
    ctx.fillText(look.nameOf(i), x0 + 3 * fs, y, Math.max(10 * u, x1 - x0 - 11 * fs));
    const got = gained(i);
    ctx.fillStyle = got > 0 ? h.color : CLIP.ghost;
    fillTabular(ctx, got > 0 ? `+${got}` : "0", x1 - 4.6 * fs, y, "right");
    ctx.fillStyle = h.color;
    const total = String(cup.points[i]);
    ctx.textAlign = "right";
    ctx.fillStyle = CLIP.dim;
    ctx.fillText(points, x1, y);
    const pw = ctx.measureText(points).width;
    ctx.fillStyle = h.color;
    fillTabular(ctx, total, x1 - pw - 0.3 * fs, y, "right");
    ctx.fillStyle = CLIP.ghost;
    ctx.fillRect(x0, top + (k + 1) * rh - rule, x1 - x0, rule);
  }
  ctx.restore();
}
