import { CLIP, clipHair, clipLine, clipMix, clipRamp, clipSetColor, clipWaiting, type ClipPath } from "@/lib/clipLook";
import { colorMatchColorOf, type ColorMatchSegment } from "@/lib/physics/modes/colorMatch";
import type { FrozenBall } from "@/lib/physics/modes/accumulation";
import { CONTACT_LOG_CAPACITY, type WallContactLog } from "@/lib/physics/wobble";
import { clipFont } from "./clipType";
import { HOUSE_START_MS, houseSeamStart, houseStart, houseStartWeight, houseSwell } from "./houseFeed";

/*
 * --- plate-redesign --- The ring family in the house look (lib/clipLook.ts): Classic, the model for the other modes, and
 * Accumulation, Multiply, Countdown (the mode "target"), Shatter and Color Match by the same rules.
 *
 *  - One ground, no floor: no tinted disc under a ring, no wash, no halo, no faint numeral behind the ball. The count is
 *    the head block's (lib/recording/headBlock.ts).
 *  - Everything a ball can touch is a line of the look's weight (8 px at 1080) in the wall colour (bone). The thing to hit
 *    next is the full colour, what waits is that colour mixed 38 % into the ground, what is broken or done stays as a ghost
 *    (3 px, or a flat ghost disc for a frozen ball): the last frame still shows the run.
 *  - A hit is an event, and it is flat: the struck stretch of the ring swells to three times its weight in the full colour
 *    and settles (`drawHouseHits`); a ring that breaks flashes whole, flies apart in long flat pieces of its own line and
 *    throws one 3 px ring that widens once (`drawHouseRingBreak`). No blur, no confetti, no flash of the frame. What any
 *    mode of the look can call for the same strength (the tail, the launch, a struck straight wall, the feed's numbers)
 *    is houseFeed.ts.
 *  - Colour says one thing. One subject: vermilion. Sides (Color Match's colours): the ordered set, by the colour's index,
 *    the ball and the segments it matches in the same pigment. An ordered series (Shatter's rings): the ramp.
 *  - The end: the ball's last stretch and its way out as one 3 px line that fades towards its old end (`drawHousePath`).
 *
 * How a renderer knows: Canvas.tsx opens the frame's look (`beginHouse`) for a run whose theme is the house theme and
 * closes it (`endHouse`) for every other; `houseFrame()` is null there, and each renderer draws what it always drew. So an
 * old link, a preset or another theme is not touched by anything in this file.
 *
 * Draw only. Everything is read from the modes' state and the simulation clock, every random-looking choice is hashed
 * from the thing's own index: the live canvas, the fast export and the Windows app's render queue draw the same frame.
 * Nothing under lib/physics/ changes. Where a colour is the physics' own (Color Match's segment and ball colours, a frozen
 * ball's colour), it is left there and mapped here by its index.
 */

const TWO_PI = Math.PI * 2;

/** What draws an arc of a ring that may wobble (the canvas' WobbleLayer): a path only, the caller strokes it. */
interface ArcPath {
  pathArc(ctx: CanvasRenderingContext2D, wallIndex: number, cx: number, cy: number, radius: number, start: number, end: number): void;
}

/* ------------------------------------------------------------------ the frame's look */

/** The look of the frame being drawn: the square's side, the two line weights and the colours of what a ball can touch. */
export interface HouseFrame {
  /** The short side of the world (px): what the weights are measured on. */
  side: number;
  /** Everything a ball can touch (8 px at 1080; heavier while the run's start is still on it: `struck`). */
  line: number;
  /** Guides and ghosts (3 px at 1080). */
  hair: number;
  /** The wall colour (the theme's bone, or the visitor's own). */
  color: string;
  /** The ground ("#rrggbb"). */
  ground: string;
  /** A thing that waits its turn: the wall colour mixed 38 % into the ground. */
  waiting: string;
  /** How much of the run's start is left on the field, 1 in the first frame to 0 (houseFeed.ts `houseStart()`): `line` carries it. */
  struck: number;
  /** How long the run has gone on (simulation ms; Infinity for a frame of no run: a still, the idle stage). */
  runMs: number;
}

const frame: HouseFrame = { side: 0, line: 0, hair: 0, color: CLIP.bone, ground: CLIP.ground, waiting: clipWaiting(), struck: 0, runMs: Infinity };
let open = false;

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Opens the house look for the frame that follows, in a world of `side` px with walls of `color` on `ground`, `runMs` into
 * its run (simulation ms; leave it out for a frame of no run). While the run's start is on the field (houseFeed.ts
 * `houseStart()`) every line is that much of HOUSE_START.swell lines heavier, so the renderers that draw with `line` are
 * struck with the canvas' own walls. `seams` are a looping run's (the engine's `getLoopSeams()`): each seam is struck as the
 * start is, the swell rising into it (`houseSeamStart()`).
 */
export function beginHouse(side: number, color: string = CLIP.bone, ground: string = CLIP.ground, runMs = Infinity, seams?: { lastMs: number; nextMs: number } | null): HouseFrame {
  frame.side = Number.isFinite(side) && side > 0 ? side : 0;
  frame.runMs = runMs >= 0 ? runMs : Infinity;
  frame.struck = seams ? houseSeamStart(frame.runMs, seams.lastMs, seams.nextMs) : houseStart(frame.runMs);
  frame.line = houseStartWeight(clipLine(frame.side), frame.struck);
  frame.hair = clipHair(frame.side);
  frame.color = HEX.test(color) ? color : CLIP.bone;
  frame.ground = HEX.test(ground) ? ground : CLIP.ground;
  frame.waiting = clipWaiting(frame.color, frame.ground);
  open = true;
  return frame;
}

/** Closes it: every renderer draws its own look again. */
export function endHouse(): void {
  open = false;
}

/** The look of the frame being drawn: null in every look but the house look. */
export function houseFrame(): HouseFrame | null {
  return open ? frame : null;
}

/** The modes this file draws in the house look (the engine's names; "target" is Countdown). */
const HOUSE_RING_MODES: ReadonlySet<string> = new Set(["classic", "accumulation", "multiply", "target", "shatter", "colorMatch"]);

/** True for a mode of the ring family, drawn by this file in the house look. */
export function isHouseRingMode(mode: string | null | undefined): boolean {
  return !!mode && HOUSE_RING_MODES.has(mode);
}

/** A number in [0, 1) from two integers: the same ring and piece always fly the same way. */
function hash01(a: number, b: number): number {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/* ------------------------------------------------------------------ a hit */

/** How long a struck stretch of a ring stays swollen (simulation ms). */
export const HOUSE_HIT_MS = 340;
/** The stretches drawn in one frame at most (the newest): a swarm's hundred hits a frame stay cheap. */
export const HOUSE_HIT_CAP = 24;
/** The stretch: its half length as a share of the square's side, and how much thicker than the line it starts. */
export const HOUSE_HIT = { half: 0.085, swell: 2.2 } as const;

/**
 * Up to this many hits inside HOUSE_HIT_MS swell in full; past it every swell shrinks in step with the count
 * (`houseHitCalm()`), so a swarm's rim shimmers and does not grow thick and thin patches.
 */
export const HOUSE_HIT_CALM = 6;

/** How much of its swell a hit keeps when `hits` of them are on the rings at once: 1 up to HOUSE_HIT_CALM, then less. */
export function houseHitCalm(hits: number): number {
  return hits > HOUSE_HIT_CALM ? HOUSE_HIT_CALM / hits : 1;
}

/**
 * The struck stretch `ageMs` after the hit: its half length (px along the ring) and its weight; null before or after.
 * `calm` (0 to 1) is the share of the swell it keeps (`houseHitCalm()`).
 */
export function houseHitShape(ageMs: number, h: Pick<HouseFrame, "side" | "line">, calm = 1): { half: number; width: number } | null {
  if (!(ageMs >= 0) || ageMs >= HOUSE_HIT_MS) return null;
  const left = houseSwell(ageMs, HOUSE_HIT_MS); // (houseFeed.ts: the one curve of every hit in the look)
  return { half: HOUSE_HIT.half * h.side * (0.55 + 0.45 * left), width: h.line * (1 + HOUSE_HIT.swell * left * calm) };
}

/**
 * Every bounce off a ring, as an event: the stretch of the ring the ball struck swells to more than three times its weight
 * in the full wall colour and settles in HOUSE_HIT_MS, long and heavy enough to read at the size of a phone's feed. Read from the engine's contact log (wall, angle and simulation time of every
 * contact: the wobble's own record), the newest HOUSE_HIT_CAP of them; a ring that has broken since draws none. With more
 * than HOUSE_HIT_CALM of them at once (a swarm) each swells less. `gone(wall, angle)` says a contact struck something that is
 * no longer there (Color Match's segment that the hit matched: `houseMatchGone()`): it draws none.
 * `span(angle)` gives the ends of the piece a contact struck, where a ring is made of pieces: the stretch keeps inside them.
 */
export function drawHouseHits(
  ctx: CanvasRenderingContext2D,
  log: WallContactLog,
  nowMs: number,
  walls: readonly { radius: number }[],
  broken: ReadonlySet<number>,
  cx: number,
  cy: number,
  h: HouseFrame,
  gone?: (wall: number, angle: number) => boolean,
  span?: (angle: number) => readonly [number, number] | null,
): number {
  let drawn = 0;
  const oldest = log.oldestSerial();
  // (how many are on the rings now, of the newest HOUSE_HIT_CAP: a swarm's hits calm each other)
  let live = 0;
  for (let s = log.serial - 1; s >= oldest && live < HOUSE_HIT_CAP; s--) {
    const age = nowMs - log.timeMs[s % CONTACT_LOG_CAPACITY];
    if (age < 0) continue;
    if (age >= HOUSE_HIT_MS) break;
    live++;
  }
  const calm = houseHitCalm(live);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  ctx.strokeStyle = h.color;
  for (let s = log.serial - 1; s >= oldest && drawn < HOUSE_HIT_CAP; s--) {
    const i = s % CONTACT_LOG_CAPACITY;
    const age = nowMs - log.timeMs[i];
    if (age < 0) continue; // (a contact of a moment the frame has not reached: a view between two steps)
    if (age >= HOUSE_HIT_MS) break;
    const w = log.wall[i];
    const wall = walls[w];
    const shape = houseHitShape(age, h, calm);
    if (!wall || !(wall.radius > 0) || broken.has(w) || !shape || gone?.(w, log.angle[i])) continue;
    const half = Math.min(0.5, shape.half / wall.radius);
    const ends = span?.(log.angle[i]);
    const from = Math.max(log.angle[i] - half, ends ? ends[0] : -Infinity);
    const to = Math.min(log.angle[i] + half, ends ? ends[1] : Infinity);
    if (!(to > from)) continue;
    ctx.lineWidth = shape.width;
    ctx.beginPath();
    ctx.arc(cx, cy, wall.radius, from, to);
    ctx.stroke();
    drawn++;
  }
  ctx.restore();
  return drawn;
}

/** A struck ring answers whole: this many lines heavier at the hit, settling with the stretch (`houseRingsStruck()`). */
export const HOUSE_HIT_RING = 1.6;

/**
 * How much of a hit each ring still carries, for the canvas to draw the whole ring heavier by: `out[w]` is the swell left
 * (0 to 1, the hits' own curve, calmed like the stretches when a swarm strikes) of the newest hit on ring `w`, for the
 * first `rings` rings. The struck stretch says where the ball hit; the ring's own weight says that it was hit, at the size
 * of a phone's feed. A hit before `fromMs` (the run's start, which strikes every line itself) rings no ring: one event at
 * a time. Returns `out`.
 */
export function houseRingsStruck(log: WallContactLog, nowMs: number, rings: number, out: number[], fromMs = HOUSE_START_MS): number[] {
  out.length = Math.max(0, rings);
  out.fill(0);
  const oldest = log.oldestSerial();
  let live = 0;
  for (let s = log.serial - 1; s >= oldest && live < HOUSE_HIT_CAP; s--) {
    const age = nowMs - log.timeMs[s % CONTACT_LOG_CAPACITY];
    if (age < 0) continue;
    if (age >= HOUSE_HIT_MS) break;
    live++;
  }
  if (live === 0) return out;
  const calm = houseHitCalm(live);
  let seen = 0;
  for (let s = log.serial - 1; s >= oldest && seen < HOUSE_HIT_CAP; s--) {
    const i = s % CONTACT_LOG_CAPACITY;
    const age = nowMs - log.timeMs[i];
    if (age < 0) continue;
    if (age >= HOUSE_HIT_MS) break;
    seen++;
    const w = log.wall[i];
    if (!(w >= 0 && w < out.length) || log.timeMs[i] < fromMs) continue;
    const left = houseSwell(age, HOUSE_HIT_MS) * calm;
    if (left > out[w]) out[w] = left;
  }
  return out;
}

/* ------------------------------------------------------------------ a ring breaks */

/** How long a breaking ring's pieces fly (simulation ms), and for how long of that the whole ring flashes first. */
export const HOUSE_BREAK_MS = 900;
export const HOUSE_BREAK_FLASH_MS = 110;
/** The pieces a ring breaks into: few and long, so each one is a shape at the size of a phone's feed. */
export const HOUSE_BREAK_PIECES = 12;
/**
 * How far the pieces and the one ring travel, as shares of the square's side, and how many line weights thick the whole
 * ring flashes first. The one ring never leaves the picture's square: the frame's edge would cut it to a stray arc.
 */
export const HOUSE_BREAK = { pieces: 0.15, ring: 0.26, flash: 2 } as const;

/** The widening ring of a break `ageMs` old: its radius and how strong it is; null before or after. */
export function houseBreakRing(radius: number, ageMs: number, side: number): { r: number; alpha: number } | null {
  if (!(radius > 0) || !(ageMs >= 0) || ageMs >= HOUSE_BREAK_MS) return null;
  const k = ageMs / HOUSE_BREAK_MS;
  const ease = 1 - (1 - k) * (1 - k) * (1 - k);
  const room = Math.max(0, side / 2 - clipHair(side) - radius); // (what is left of the picture's square outside the ring)
  return { r: radius + Math.min(HOUSE_BREAK.ring * side, room) * ease, alpha: 0.8 * (1 - k) };
}

/**
 * A ring of `radius` broken `ageMs` ago, as the event a stranger reads as "one down": for HOUSE_BREAK_FLASH_MS the whole ring
 * in the full wall colour, HOUSE_BREAK.flash lines thick; then HOUSE_BREAK_PIECES long flat pieces of its own line flying
 * outwards, slowing, thinning and fading; and one 3 px ring that widens once, as far as the picture's square lets it. `ring` (the ring's index) seeds the pieces, so every render agrees.
 */
export function drawHouseRingBreak(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, ageMs: number, ring: number, h: HouseFrame): void {
  const wave = houseBreakRing(radius, ageMs, h.side);
  if (!wave) return;
  const k = ageMs / HOUSE_BREAK_MS;
  const ease = 1 - (1 - k) * (1 - k) * (1 - k);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  ctx.strokeStyle = h.color;
  if (ageMs < HOUSE_BREAK_FLASH_MS) {
    ctx.globalAlpha = 1;
    ctx.lineWidth = HOUSE_BREAK.flash * h.line;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TWO_PI);
    ctx.stroke();
  } else {
    const fade = 1 - k;
    ctx.lineWidth = Math.max(h.hair, h.line * (1 - 0.4 * k));
    for (let i = 0; i < HOUSE_BREAK_PIECES; i++) {
      const at = ((i + 0.8 * hash01(ring, i)) / HOUSE_BREAK_PIECES) * TWO_PI;
      const len = (0.2 + 0.2 * hash01(ring, 100 + i)) * (1 - 0.3 * k);
      const far = 0.25 + 0.75 * hash01(ring, 200 + i);
      const drift = (hash01(ring, 300 + i) - 0.5) * 0.3 * ease;
      ctx.globalAlpha = Math.max(0, Math.min(1, fade * (1.25 - 0.5 * far)));
      ctx.beginPath();
      ctx.arc(cx, cy, radius + HOUSE_BREAK.pieces * h.side * far * ease, at + drift, at + drift + len);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = wave.alpha;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  ctx.arc(cx, cy, wave.r, 0, TWO_PI);
  ctx.stroke();
  ctx.restore();
}

/** The breaks a HouseBreakLog keeps (the newest): a run of a thousand rings stays cheap. */
export const HOUSE_BREAK_CAP = 8;

/**
 * The rings that broke in the last HOUSE_BREAK_MS, for `drawHouseRingBreak`: `note()` once a frame with the engine's set of
 * broken walls and the simulation time finds the ones that are new (a set that shrank or a clock that ran back is a new
 * run: the log starts over), `draw()` plays each one's event. Frames come in the run's order in every render (the fast
 * export draws each step), so the same run draws the same events.
 */
export class HouseBreakLog {
  private readonly seen = new Set<number>();
  private readonly wall: number[] = [];
  private readonly atMs: number[] = [];
  private lastMs = -1;

  clear(): void {
    this.seen.clear();
    this.wall.length = this.atMs.length = 0;
    this.lastMs = -1;
  }

  /** The breaks held (for the tests). */
  get count(): number {
    return this.wall.length;
  }

  note(broken: ReadonlySet<number>, nowMs: number): void {
    if (nowMs < this.lastMs || broken.size < this.seen.size) this.clear();
    const first = this.lastMs < 0;
    this.lastMs = nowMs;
    if (broken.size > this.seen.size) {
      for (const w of broken) {
        if (this.seen.has(w)) continue;
        this.seen.add(w);
        if (first && nowMs > HOUSE_BREAK_MS) continue; // (a run joined late: rings broken long ago are not news)
        this.wall.push(w);
        this.atMs.push(nowMs);
      }
    }
    while (this.wall.length > 0 && (this.wall.length > HOUSE_BREAK_CAP || nowMs - this.atMs[0] >= HOUSE_BREAK_MS)) {
      this.wall.shift();
      this.atMs.shift();
    }
  }

  draw(ctx: CanvasRenderingContext2D, walls: readonly { radius: number }[], cx: number, cy: number, nowMs: number, h: HouseFrame): void {
    for (let i = 0; i < this.wall.length; i++) {
      const wall = walls[this.wall[i]];
      if (wall) drawHouseRingBreak(ctx, cx, cy, wall.radius, nowMs - this.atMs[i], this.wall[i], h);
    }
  }
}

/* ------------------------------------------------------------------ the last line */

/** How much of the ball's way the last line shows, as a multiple of the square's side: its last stretch and the way out. */
export const HOUSE_PATH_SIDES = 1.35;
/**
 * The line is its full colour over its newest `full` share and fades from there to `old` at its old end, in `steps` steps.
 * It is the one coloured thing of the last frame, so it stays strong along its length: its old end only softens, where it
 * starts in the middle of the picture.
 */
export const HOUSE_PATH = { old: 0.45, full: 0.7, steps: 12 } as const;

/** How strong the line is `t` of its length from its old end (0) to its new end (1). */
export function housePathAlpha(t: number): number {
  const k = Math.max(0, Math.min(1, t / (1 - HOUSE_PATH.full)));
  return HOUSE_PATH.old + (1 - HOUSE_PATH.old) * k * k;
}

/**
 * The ball's last stretch as one 3 px line in its colour: the newest HOUSE_PATH_SIDES sides of `path` (lib/clipLook.ts
 * `noteClipPath`, oldest first), full over most of its length and softer at its old end, so two bounces and the way out
 * read as one line in the ball's colour.
 *
 * The line ends where the ball left the picture, the square of the look's side round (`cx`, `cy`) that a clip shows (a
 * ball that flew on for seconds would spend the whole line outside it), and there, a ball's width inside the edge,
 * stands the ball as a flat disc of `ballRadius`: the still shows where it got out. A ball that is still in the picture
 * is the canvas' own, and the line ends at it. Without a centre the whole line counts. Returns the length drawn (px).
 */
export function drawHousePath(ctx: CanvasRenderingContext2D, path: ClipPath, color: string, h: HouseFrame, cx = NaN, cy = NaN, ballRadius = 0): number {
  let n = path.x.length;
  const reach = h.side / 2 - Math.max(0, ballRadius) - h.hair;
  let left = false;
  // (the points after the ball's first step out are not the picture's: the line ends at that step)
  for (let i = 0; i < n; i++) {
    if (Math.abs(path.x[i] - cx) > reach || Math.abs(path.y[i] - cy) > reach) {
      n = i;
      left = true;
      break;
    }
  }
  if (n < 2) return 0;
  const cap = HOUSE_PATH_SIDES * h.side;
  // from the newest point back, until the cap
  let first = n - 1;
  let total = 0;
  while (first > 0) {
    const d = Math.hypot(path.x[first] - path.x[first - 1], path.y[first] - path.y[first - 1]);
    if (total + d > cap) break;
    total += d;
    first--;
  }
  if (!(total > 0)) return 0;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = h.hair;
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  let run = 0;
  let i = first;
  for (let step = 0; step < HOUSE_PATH.steps && i < n - 1; step++) {
    const until = (total * (step + 1)) / HOUSE_PATH.steps;
    ctx.globalAlpha = housePathAlpha((step + 0.5) / HOUSE_PATH.steps);
    ctx.beginPath();
    ctx.moveTo(path.x[i], path.y[i]);
    while (i < n - 1 && (run < until || step === HOUSE_PATH.steps - 1)) {
      run += Math.hypot(path.x[i + 1] - path.x[i], path.y[i + 1] - path.y[i]);
      i++;
      ctx.lineTo(path.x[i], path.y[i]);
    }
    ctx.stroke();
  }
  if (left && ballRadius > 0) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(path.x[n - 1], path.y[n - 1], ballRadius, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
  return total;
}

/* ------------------------------------------------------------------ Shatter */

/** The colour of ring `index` of `count` in Shatter: the ramp of an ordered series from its middle (amber, the innermost ring) to bone (the outermost): the ball stays the one vermilion thing. */
export function houseShatterColor(index: number, count: number): string {
  const t = count > 1 ? Math.max(0, Math.min(1, index / (count - 1))) : 1;
  return clipRamp(0.5 + 0.5 * t);
}

/* ------------------------------------------------------------------ Countdown (the mode "target") */

/** What Countdown's ring is drawn from (ringModesRenderer.ts `CountdownRingView`). */
interface CountdownView {
  total: number;
  target: number;
  hit: ReadonlySet<number>;
  map: readonly number[];
  complete: boolean;
}

/** The tile to hit next is this many line weights thick, so it reads at the size of a phone's feed. */
export const HOUSE_TARGET_WEIGHT = 2.5;
/** A hit on Countdown's ring: every waiting tile this many lines heavier at the hit, settling with its flash. */
export const HOUSE_TARGET_RING = 1;

/**
 * Countdown's ring (the canvas draws no wall under it): every number a stretch of the ring in the wall colour with its
 * number inside, the one to hit next vermilion and HOUSE_TARGET_WEIGHT lines thick with a flat pointer outside, a hit
 * one a 3 px ghost with a ghost number. A tile that was just hit flashes in the full wall colour and settles to its
 * ghost (`flash(true, n)`, 0 to 1 of the flash left), and a tile hit out of turn swells for its flash
 * (`flash(false, n)`): no colour changes for it and nothing shakes. The ring answers every hit whole: each tile that
 * still waits is `rung` (0 to 1: what is left of the newest flash of either kind) of HOUSE_TARGET_RING lines heavier,
 * so a bounce reads at the size of a phone's feed.
 */
export function drawHouseCountdown(
  ctx: CanvasRenderingContext2D,
  view: CountdownView,
  cx: number,
  cy: number,
  radius: number,
  numberSize: number,
  detail: boolean,
  flash: (right: boolean, number: number) => number,
  arcs: ArcPath,
  h: HouseFrame,
  rung = 0,
): void {
  const total = Math.max(1, view.total);
  const ring = detail && !view.complete && rung > 0 ? HOUSE_TARGET_RING * Math.min(1, rung) : 0;
  const step = TWO_PI / total;
  const start = -Math.PI / 2;
  const gap = Math.min(0.035, 0.18 * step);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let s = 0; s < total; s++) {
    const number = view.map[s] ?? total - s;
    const a0 = start + s * step;
    const a1 = a0 + step;
    const isHit = view.hit.has(number);
    const isTarget = !view.complete && number === view.target;
    const pop = detail && isHit ? flash(true, number) : 0;
    const wrong = detail && !isHit && !isTarget ? flash(false, number) : 0;
    let color = h.color;
    let width = h.line;
    if (isHit) {
      color = pop > 0 ? clipMix(CLIP.ghost, h.color, pop) : CLIP.ghost;
      width = h.hair + (HOUSE_TARGET_WEIGHT * h.line - h.hair) * pop;
    } else if (isTarget) {
      color = CLIP.vermilion;
      width = HOUSE_TARGET_WEIGHT * h.line;
    } else width = h.line * (1 + wrong + ring);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    arcs.pathArc(ctx, 0, cx, cy, radius, a0 + gap, a1 - gap);
    ctx.stroke();
    if (!detail && !isTarget) continue;
    const mid = (a0 + a1) / 2;
    const cos = Math.cos(mid);
    const sin = Math.sin(mid);
    if (numberSize > 0 || isTarget) {
      const fs = (numberSize > 0 ? numberSize : 12) * (isTarget ? 1.3 : 1);
      const lr = radius - (isTarget ? HOUSE_TARGET_WEIGHT : 1) * h.line * 0.5 - 0.85 * fs;
      ctx.fillStyle = isHit ? CLIP.ghost : isTarget ? h.color : CLIP.dim;
      ctx.font = clipFont(fs);
      ctx.fillText(String(number), cx + lr * cos, cy + lr * sin);
    }
    if (isTarget) {
      // a flat pointer outside the ring, aimed at the tile
      const tip = radius + width / 2 + 0.02 * radius;
      const base = tip + 0.075 * radius;
      const half = 0.045 * radius;
      ctx.fillStyle = CLIP.vermilion;
      ctx.beginPath();
      ctx.moveTo(cx + tip * cos, cy + tip * sin);
      ctx.lineTo(cx + base * cos - half * sin, cy + base * sin + half * cos);
      ctx.lineTo(cx + base * cos + half * sin, cy + base * sin - half * cos);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ Color Match */

/** The pigment of colour `index` of a Color Match run: the ordered set, in its order. */
export function houseMatchPigment(index: number): string {
  return clipSetColor(index);
}

/**
 * The pigment of the ball's colour of the moment (`ballColor`: the physics' own colour string): the pigment of the segments
 * of that colour, so the ball and the segment it has to land on are the same colour. With no such segment left, by the
 * colour's place in the run's colours; a colour that is none of them is drawn as it is.
 */
export function houseMatchColor(ballColor: string, segments: readonly Pick<ColorMatchSegment, "color" | "colorIndex">[]): string {
  let count = 0;
  for (const seg of segments) {
    if (seg.color === ballColor) return houseMatchPigment(seg.colorIndex);
    if (seg.colorIndex + 1 > count) count = seg.colorIndex + 1;
  }
  for (let i = 0; i < count && i < 64; i++) if (colorMatchColorOf(i, count).color === ballColor) return houseMatchPigment(i);
  return ballColor;
}

/**
 * Whether the segment at `angle` of the ring (the ring's own angle: the picture's minus the ring's rotation) has been
 * matched: a hit there struck what is gone, so it swells nothing (`drawHouseHits()`'s `gone`).
 */
export function houseMatchGone(segments: readonly Pick<ColorMatchSegment, "startAngle" | "endAngle" | "broken">[], angle: number): boolean {
  if (!Number.isFinite(angle)) return false;
  const a = ((angle % TWO_PI) + TWO_PI) % TWO_PI;
  for (const seg of segments) {
    if ((a >= seg.startAngle && a < seg.endAngle) || (a + TWO_PI >= seg.startAngle && a + TWO_PI < seg.endAngle)) return !!seg.broken;
  }
  return false;
}

/** Where Color Match's segments end short of their share of the ring (radians), at each end. */
const MATCH_GAP = 0.012;

/**
 * The ends of the segment struck at `angle` of the picture, as the ring stands at `rotation`: a struck stretch that ran on
 * past them left a bone chip in the gap and framed the next segment, which the ball had not touched (`drawHouseHits()`'s `span`).
 */
export function houseMatchSpan(segments: readonly Pick<ColorMatchSegment, "startAngle" | "endAngle">[], angle: number, rotation: number): [number, number] | null {
  if (!Number.isFinite(angle)) return null;
  const a = (((angle - rotation) % TWO_PI) + TWO_PI) % TWO_PI;
  for (const seg of segments) {
    const at = a >= seg.startAngle ? a : a + TWO_PI;
    if (at >= seg.startAngle && at < seg.endAngle) return [angle - (at - seg.startAngle) + MATCH_GAP, angle + (seg.endAngle - at) - MATCH_GAP];
  }
  return null;
}

/** A matched segment's piece flies for this long (simulation ms): ringModesRenderer.ts `SEGMENT_BURST_MS`. */
const MATCH_BURST_MS = 450;

/** A matched segment's ghost ends this far (radians) from each of its ends, so the last frame reads as the segments that were there and not as one circle. */
export const HOUSE_MATCH_GHOST_GAP = 0.03;

/**
 * Color Match's segments (the canvas draws no wall under them): each in the pigment of its colour, the ones of the ball's colour HOUSE_TARGET_WEIGHT
 * lines thick, the others at the line's weight. The weight alone says which ones wait: a pigment is what the viewer reads
 * here, and one sunk into the ground is a brown, not the colour the ball will take. A matched one stays as a 3 px ghost where it
 * stood, a gap between it and its neighbours, and for MATCH_BURST_MS its piece flies outwards in its pigment and fades.
 * Returns the segments still standing.
 */
export function drawHouseColorMatch(
  ctx: CanvasRenderingContext2D,
  segments: readonly ColorMatchSegment[],
  ballColor: string,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  nowMs: number,
  detail: boolean,
  arcs: ArcPath,
  h: HouseFrame,
): number {
  let left = 0;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  for (const seg of segments) {
    const pigment = houseMatchPigment(seg.colorIndex);
    const a0 = seg.startAngle + rotation + MATCH_GAP;
    const a1 = seg.endAngle + rotation - MATCH_GAP;
    if (seg.broken) {
      if (detail) {
        const inset = Math.min(HOUSE_MATCH_GHOST_GAP, 0.2 * (seg.endAngle - seg.startAngle)) - MATCH_GAP;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = CLIP.ghost;
        ctx.lineWidth = h.hair;
        ctx.beginPath();
        arcs.pathArc(ctx, 0, cx, cy, radius, a0 + Math.max(0, inset), a1 - Math.max(0, inset));
        ctx.stroke();
      }
      const age = nowMs - seg.brokenMs;
      if (!detail || seg.brokenMs < 0 || age < 0 || age >= MATCH_BURST_MS) continue;
      const k = age / MATCH_BURST_MS;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = pigment;
      ctx.lineWidth = Math.max(h.hair, HOUSE_TARGET_WEIGHT * h.line * (1 - 0.7 * k));
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 0.16 * radius * (1 - (1 - k) * (1 - k)), a0, a1);
      ctx.stroke();
      continue;
    }
    left++;
    const lit = seg.color === ballColor;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = pigment;
    ctx.lineWidth = lit ? HOUSE_TARGET_WEIGHT * h.line : h.line;
    ctx.beginPath();
    arcs.pathArc(ctx, 0, cx, cy, radius, a0, a1);
    ctx.stroke();
  }
  ctx.restore();
  return left;
}

/* ------------------------------------------------------------------ Multiply */

/** A swarm of up to this many balls keeps its whole tails; past it every tail shortens in step with the count. */
export const HOUSE_SWARM_TAILS = 8;
/**
 * The first point a swarm ball's tail is drawn from, of `length` trail points with `balls` on screen (Multiply): 1, the
 * whole tail, up to HOUSE_SWARM_TAILS balls, then later and later, so two hundred balls read as discs with a stub of a
 * tail and not as a tangle. At least two points are always drawn.
 */
export function houseSwarmTailFrom(length: number, balls: number): number {
  if (!(length > 2) || !(balls > HOUSE_SWARM_TAILS)) return 1;
  return Math.max(1, Math.min(length - 2, length - Math.round((length * HOUSE_SWARM_TAILS) / balls)));
}

/* ------------------------------------------------------------------ Accumulation */

/** A ball that just froze flashes in the full wall colour and throws one ring for this long (simulation ms). */
export const HOUSE_FREEZE_MS = 520;

/**
 * Accumulation's frozen balls as ghosts: flat discs in the ghost colour, no rim, no glint. One that froze less than
 * HOUSE_FREEZE_MS ago is still the full wall colour, settling to the ghost, and throws one 3 px ring that widens once.
 */
export function drawHouseFrozen(ctx: CanvasRenderingContext2D, frozen: readonly FrozenBall[], nowMs: number, h: HouseFrame): void {
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = CLIP.ghost;
  ctx.beginPath();
  for (const f of frozen) {
    ctx.moveTo(f.x + f.radius, f.y);
    ctx.arc(f.x, f.y, f.radius, 0, TWO_PI);
  }
  ctx.fill();
  for (let i = frozen.length - 1; i >= 0; i--) {
    const f = frozen[i];
    const age = nowMs - f.atMs;
    if (!(age >= 0 && age < HOUSE_FREEZE_MS)) break; // (they freeze in order: the first settled one ends the pass)
    const k = age / HOUSE_FREEZE_MS;
    ctx.globalAlpha = 1;
    ctx.fillStyle = clipMix(h.color, CLIP.ghost, k);
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = 0.7 * (1 - k);
    ctx.strokeStyle = h.color;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius * (1.2 + 2.6 * (1 - (1 - k) * (1 - k))), 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** The timer round the live ball: what is left of it as one arc in the wall colour, clockwise from the top, half a line thick. */
export function drawHouseTimerRing(ctx: CanvasRenderingContext2D, x: number, y: number, ballRadius: number, ratio: number, h: HouseFrame): void {
  if (!(ratio > 0)) return;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.lineCap = "butt";
  ctx.strokeStyle = h.color;
  ctx.lineWidth = Math.max(h.hair, 0.5 * h.line);
  ctx.beginPath();
  ctx.arc(x, y, ballRadius + Math.max(5, 0.7 * ballRadius), -Math.PI / 2, -Math.PI / 2 + TWO_PI * Math.min(1, ratio));
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ one ring from a point (Multiply's escapes, the full swarm) */

/**
 * How far a ring thrown from (`x`, `y`) may widen and stay inside the picture, the square of the look's side round
 * (`cx`, `cy`): at most `to`, at least `from`. A ring the frame's edge cuts reads as a stray arc in a still.
 */
export function houseRingReach(x: number, y: number, from: number, to: number, cx: number, cy: number, h: Pick<HouseFrame, "side" | "hair">): number {
  const room = h.side / 2 - Math.max(Math.abs(x - cx), Math.abs(y - cy)) - h.hair;
  return Math.max(from, Math.min(to, room));
}

/** One 3 px ring in the wall colour, `k` (0 to 1) of its life old, widening from `from` to `to` px and fading. */
export function drawHouseRing(ctx: CanvasRenderingContext2D, x: number, y: number, from: number, to: number, k: number, h: HouseFrame): void {
  if (!(k >= 0 && k < 1)) return;
  const ease = 1 - (1 - k) * (1 - k) * (1 - k);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.8 * (1 - k);
  ctx.strokeStyle = h.color;
  ctx.lineWidth = h.hair;
  ctx.beginPath();
  ctx.arc(x, y, from + (to - from) * ease, 0, TWO_PI);
  ctx.stroke();
  ctx.restore();
}
