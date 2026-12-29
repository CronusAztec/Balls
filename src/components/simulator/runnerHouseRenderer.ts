/*
 * --- plate-redesign --- The Beat Runner in the house look (lib/clipLook.ts): a flat square in the ball's colour (vermilion
 * unless the visitor chose another) on one bone ground line, a block a flat bone slab on it, a row of spikes a flat
 * bone hurdle (a post a spike under one bar), a pit a gap in the line over hatched ground, every beat a hairline standing on the ground, and under the
 * course one row of cells, a cell a landing, that fills along the ramp. No sky, no shapes sliding past, no face, no glow.
 * jdmRhythmRenderer.ts calls these in place of its own drawing while the look is open (`houseFrame()`).
 *
 * What a thumb-scroller sees change: the course runs past under a square that turns in the air, the beat's line swells
 * as the square crosses it, a landing lights the stretch of ground it fell on in its colour of the ramp and throws one
 * widening half ring over it, and its cell of the row fills while the head block's count ticks. A crash throws the square's pieces. The
 * beat is in the picture twice: the lines the square meets in time, and the row filling from cool to hot.
 *
 * Draw only: everything is read from the mode's view and its simulation clock, so the live canvas, the fast export and
 * the render queue draw the same frame.
 */
import { CAMERA_AT, MAX_RR_PARTICLES, RR_PARTICLE_GRAVITY, RR_TRAIL, type RunnerView } from "@/lib/physics/modes/runner";
import { CLIP, clipMix, clipRamp } from "@/lib/clipLook";
import { HOUSE_STRIKE, HOUSE_TAIL_HEAD, drawHouseTail, houseSwell } from "./houseFeed";
import { drawHouseWiden } from "./houseEvents";
import { houseViewNow, type HouseView } from "./houseView";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseHatch } from "./sideHouse";

/** How deep the hatch of a pit runs under the ground line, in cube lengths (the posts at its two ends are as long). */
export const RUNNER_HOUSE_PIT = 1.5;
/**
 * A hurdle (cube lengths): how high its bar's top stands (just over the spike's hitbox, SPIKE_HIT_H), how thick the posts
 * and the bar are, and how far the bar runs past the outer posts' middles.
 */
export const RUNNER_HOUSE_HURDLE = { height: 0.7, weight: 0.16, over: 0.3 } as const;
/** The stretch of ground a landing lights, each way from where the square came down (cube lengths). */
export const RUNNER_HOUSE_STRETCH = 1.25;
/** A beat's line: how high it stands over the ground (cube lengths) and how much thicker it is as the square crosses it; `start`: how much more, in the frame's struck lines, as the run starts. */
export const RUNNER_HOUSE_BEAT = { height: 7, swell: 2.2, start: 0.4 } as const;
/** The half ring a landing throws over the ground from where the square came down: from and to (cube lengths), over this long (simulation ms). */
export const RUNNER_HOUSE_RING = { from: 0.5, to: 2.2, ms: 420 } as const;
/**
 * The row of landings under the course: its width (a share of the square's side), how far under the ground line its
 * middle is and how tall a cell is (cube lengths), the gap between two cells (a share of a cell, 0.14 cube lengths at
 * most, none once a cell is under 8 px) and how much taller the cell of the latest landing is.
 */
export const RUNNER_HOUSE_ROW = { width: 1 - 128 / 1080, under: 2.9, height: 0.5, gap: 0.22, swell: 0.8 } as const;
/** The tail's width at the square, as a share of the square's side. */
export const RUNNER_HOUSE_TAIL = 0.36;
/** How high the finish line stands over the ground (cube lengths). */
export const RUNNER_HOUSE_FINISH = 9;
/** A checkpoint's post of a hand-played run, and its square flag (cube lengths). */
export const RUNNER_HOUSE_POST = { height: 1.6, flag: 0.34 } as const;
/** How long the square's squash lasts after a landing (s) and how much of its height it gives (the old look's own numbers). */
export const RUNNER_HOUSE_SQUASH = { sec: 0.14, share: 0.22 } as const;

/**
 * The course is drawn `k` times its size about the point of the ground under the square (`at`: where the camera keeps it, a
 * share of the side), so the square, the hurdles and the beats fill the picture. Not on a hand-played run: a player needs
 * the way ahead.
 */
export const RUNNER_HOUSE_ZOOM = { k: 1.35, at: CAMERA_AT } as const;
/**
 * The end's still: once the square is over the finish, every landing of the run stands up from the ground as a beat's line
 * in its colour of the ramp, each over its own cell of the row, one after the other (`step` ms apart, each rising in `ms`), across the picture.
 */
export const RUNNER_HOUSE_END = { step: 34, ms: 420, weight: 1.75 } as const;

/** The course's view on the scrolled world (houseView.ts); null on a hand-played run. */
export function runnerHouseView(view: Pick<RunnerView, "field" | "camX" | "auto">): HouseView | null {
  if (!view.auto) return null;
  const f = view.field;
  const { k, at } = RUNNER_HOUSE_ZOOM;
  const px = view.camX * f.unit + f.left + at * f.size;
  return { k, x: px - k * px, y: f.floorY - k * f.floorY };
}

/** The square's colour: the ball's own, and vermilion for the plain white ball a link without a colour carries. */
export function runnerHouseBody(color: string): string {
  const c = color.trim().toLowerCase();
  return /^#?(f{3}|f{6})$/.test(c) || c === "white" || c === "" ? CLIP.vermilion : color;
}

/** The colour of landing `index` of `count` once the square has landed on it: its place on the ramp, cool to hot. */
export function runnerHouseMarkColor(index: number, count: number): string {
  return clipRamp(count > 1 ? Math.max(0, Math.min(1, index / (count - 1))) : 1);
}

/**
 * The stretch [x0, x1] (cube lengths) of the surface the square landed on at `x`, `level` cube lengths up: the top of the
 * block under it, or the floor piece, RUNNER_HOUSE_STRETCH each way at most. Null when nothing is under the point.
 */
export function runnerHouseSupport(course: Pick<RunnerView["course"], "floors" | "blocks">, x: number, level: number): { x0: number; x1: number } | null {
  const near = (a: number, b: number) => ({ x0: Math.max(a, x - RUNNER_HOUSE_STRETCH), x1: Math.min(b, x + RUNNER_HOUSE_STRETCH) });
  if (level > 0.01) {
    for (const b of course.blocks) if (Math.abs(b.top - level) < 0.01 && x >= b.x0 - 0.5 && x <= b.x1 + 0.5) return near(b.x0, b.x1);
    return null;
  }
  for (const p of course.floors) if (x >= p.x0 - 0.5 && x <= p.x1 + 0.5) return near(p.x0, p.x1);
  return null;
}

/** Course x (cube lengths) of the beats in [x0, x1]: a period of the tempo apart at the square's speed, counted from the first landing (every landing is a beat). */
export function runnerHouseBeats(course: Pick<RunnerView["course"], "events" | "period" | "physics">, x0: number, x1: number): number[] {
  const step = course.physics.speed * course.period;
  if (!(step > 0.25) || !(x1 > x0)) return [];
  const anchor = course.events[0]?.landX ?? 0;
  const out: number[] = [];
  for (let m = Math.ceil((x0 - anchor) / step); anchor + m * step <= x1 && out.length < 256; m++) out.push(anchor + m * step);
  return out;
}

/**
 * World space (the course's camera is applied), under the square: the beats' lines, the pits' hatch, the ground line,
 * the blocks, the spikes, a landing's swell and ring, the checkpoints of a hand-played run and the finish. `x0` and
 * `x1` are the course x in view. Returns the obstacles drawn (floor pieces, blocks and spikes, as the old look counts them).
 */
export function drawRunnerHouseWorld(ctx: CanvasRenderingContext2D, view: RunnerView, h: HouseFrame, x0: number, x1: number): number {
  const f = view.field;
  const u = f.unit;
  const c = view.course;
  const X = (x: number) => f.left + x * u;
  const Y = (y: number) => f.floorY - y * u;
  const lw = h.line;
  let drawn = 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  // the beats: a hairline standing on the ground a beat, the one the square has just crossed swollen and settling
  const speed = c.physics.speed;
  for (const bx of runnerHouseBeats(c, x0, x1)) {
    if (bx >= c.finishX) break;
    const left = Math.max(h.struck, view.alive && speed > 0 && view.x >= bx ? houseSwell((1000 * (view.x - bx)) / speed, HOUSE_STRIKE.ms) : 0); // (the run's start strikes them all once: houseFeed.ts `houseStart()`)
    // (at the start they stand heavier than a crossed one: they are the field, and the clip opens on them)
    const w = h.hair * (1 + RUNNER_HOUSE_BEAT.swell * left) + RUNNER_HOUSE_BEAT.start * h.struck * h.line;
    ctx.fillStyle = clipMix(CLIP.ghost, h.color, left);
    ctx.fillRect(X(bx) - w / 2, f.floorY - RUNNER_HOUSE_BEAT.height * u, w, RUNNER_HOUSE_BEAT.height * u);
  }
  if (view.crossed) drawRunnerHouseEnd(ctx, view, h);
  // the pits: lost ground between two floor pieces, hatched, a post at each end
  const depth = RUNNER_HOUSE_PIT * u;
  for (let i = 1; i < c.floors.length; i++) {
    const a = c.floors[i - 1].x1;
    const b = c.floors[i].x0;
    if (b < x0 || a > x1 || !(b > a)) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(a), f.floorY, (b - a) * u, depth);
    ctx.clip();
    drawHouseHatch(ctx, X(a), f.floorY, (b - a) * u, depth, h);
    ctx.restore();
    ctx.strokeStyle = h.color;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    ctx.moveTo(X(a) - h.hair / 2, f.floorY);
    ctx.lineTo(X(a) - h.hair / 2, f.floorY + depth);
    ctx.moveTo(X(b) + h.hair / 2, f.floorY);
    ctx.lineTo(X(b) + h.hair / 2, f.floorY + depth);
    ctx.stroke();
  }
  // the ground: one bone line a floor piece, its upper edge the surface the square runs on (the run's start is on it: h.line)
  ctx.fillStyle = h.color;
  for (const p of c.floors) {
    if (p.x1 < x0 || p.x0 > x1) continue;
    const a = X(Math.max(p.x0, x0));
    ctx.fillRect(a, f.floorY, X(Math.min(p.x1, x1)) - a, lw);
    drawn++;
  }
  // the blocks: flat bone slabs standing on the line
  ctx.fillStyle = h.color;
  for (const bl of c.blocks) {
    if (bl.x1 < x0 || bl.x0 > x1) continue;
    ctx.fillRect(X(bl.x0), Y(bl.top), (bl.x1 - bl.x0) * u, f.floorY + lw - Y(bl.top));
    drawn++;
  }
  // the spikes: a row of them is one flat bone hurdle, a post where each stands under one bar
  const post = RUNNER_HOUSE_HURDLE.weight * u;
  for (let i = 0; i < c.spikes.length; ) {
    let j = i;
    while (j + 1 < c.spikes.length && c.spikes[j + 1].base === c.spikes[i].base && c.spikes[j + 1].x - c.spikes[j].x < 1.01) j++;
    const from = c.spikes[i].x;
    const to = c.spikes[j].x;
    if (from > x1 + 1) break;
    if (to >= x0 - 1) {
      const base = Y(c.spikes[i].base);
      const top = base - RUNNER_HOUSE_HURDLE.height * u;
      ctx.fillStyle = h.color;
      ctx.fillRect(X(from - RUNNER_HOUSE_HURDLE.over), top, (to - from + 2 * RUNNER_HOUSE_HURDLE.over) * u, post);
      for (let k = i; k <= j; k++) {
        ctx.fillRect(X(c.spikes[k].x) - post / 2, top, post, base - top);
        drawn++;
      }
    }
    i = j + 1;
  }
  // a landing lights the stretch of ground it fell on, in its colour of the ramp, from the surface down, and it settles
  const landMs = 1000 * (view.timeSec - view.lastLandSec);
  const left = houseSwell(landMs, HOUSE_STRIKE.ms);
  const mark = view.lastLandEvent >= 0 ? runnerHouseMarkColor(view.lastLandEvent, c.events.length) : h.color;
  if (left > 0) {
    const on = runnerHouseSupport(c, view.lastLandX, view.lastLandLevel);
    if (on) {
      ctx.fillStyle = mark;
      ctx.fillRect(X(on.x0), Y(view.lastLandLevel), (on.x1 - on.x0) * u, lw * (1 + HOUSE_STRIKE.swell) * left);
    }
  }
  // and one half ring over the surface from where it came down (bone for a landing off the plan)
  if (landMs >= 0 && landMs < RUNNER_HOUSE_RING.ms) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(x0), Y(view.lastLandLevel) - (RUNNER_HOUSE_RING.to + 1) * u, (x1 - x0) * u, (RUNNER_HOUSE_RING.to + 1) * u);
    ctx.clip();
    drawHouseWiden(ctx, X(view.lastLandX), Y(view.lastLandLevel), landMs, RUNNER_HOUSE_RING.from * u, RUNNER_HOUSE_RING.to * u, mark, h.hair, RUNNER_HOUSE_RING.ms);
    ctx.restore();
  }
  // the checkpoints of a hand-played run: a hairline post and a square flag, bone once it is reached
  if (!view.auto) {
    const flag = RUNNER_HOUSE_POST.flag * u;
    for (let i = 1; i < c.checkpoints.length; i++) {
      const cp = c.checkpoints[i];
      if (cp.x < x0 || cp.x > x1) continue;
      const x = X(cp.x);
      const y = Y(cp.level);
      const reached = i <= view.checkpoint;
      ctx.strokeStyle = reached ? h.color : h.waiting;
      ctx.lineWidth = h.hair;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - RUNNER_HOUSE_POST.height * u);
      ctx.stroke();
      if (reached) {
        ctx.fillStyle = h.color;
        ctx.fillRect(x, y - RUNNER_HOUSE_POST.height * u, flag, flag);
      } else ctx.strokeRect(x + h.hair / 2, y - RUNNER_HOUSE_POST.height * u + h.hair / 2, flag - h.hair, flag - h.hair);
    }
  }
  // the finish: one bone line standing on the ground
  if (c.finishX >= x0 && c.finishX <= x1) {
    ctx.fillStyle = h.color;
    ctx.fillRect(X(c.finishX) - lw / 2, f.floorY - RUNNER_HOUSE_FINISH * u, lw, RUNNER_HOUSE_FINISH * u);
  }
  ctx.restore();
  return drawn;
}

/** The end's still, behind the square: the run's landings as lines of their colours, the ones it missed as ghosts. */
function drawRunnerHouseEnd(ctx: CanvasRenderingContext2D, view: RunnerView, h: HouseFrame): void {
  const f = view.field;
  const n = view.course.events.length;
  const age = 1000 * (view.timeSec - view.crossSec);
  if (!(n > 0) || !(age >= 0)) return;
  const at = houseViewNow();
  const k = at ? at.k : 1;
  // (a point of the picture in the course's world: the camera's scroll and the view undone)
  const world = (sx: number) => (at ? (sx + view.camX * f.unit - at.x) / k : sx + view.camX * f.unit);
  const step = (RUNNER_HOUSE_ROW.width * f.size) / n;
  const x0 = f.left + ((1 - RUNNER_HOUSE_ROW.width) * f.size + step) / 2;
  const w = Math.min(RUNNER_HOUSE_END.weight * h.line, (0.6 * step) / k);
  for (let i = 0; i < n; i++) {
    const t = Math.max(0, Math.min(1, (age - i * RUNNER_HOUSE_END.step) / RUNNER_HOUSE_END.ms));
    if (t <= 0) break;
    const tall = RUNNER_HOUSE_BEAT.height * f.unit * (1 - (1 - t) * (1 - t));
    ctx.fillStyle = i < view.cleared ? runnerHouseMarkColor(i, n) : CLIP.ghost;
    ctx.fillRect(world(x0 + i * step) - w / 2, f.floorY - tall, w, tall);
  }
  // (a line of ground round the square, so it stands before them)
  const reach = f.unit / 2 + h.line;
  ctx.fillStyle = h.ground;
  ctx.fillRect(f.left + view.x * f.unit - reach, f.floorY - view.y * f.unit - f.unit - h.line, 2 * reach, f.unit + h.line);
}

/** The square and its flat tail (hidden after a crash until the respawn): no face, no outline, no inner square. */
export function drawRunnerHouseBody(ctx: CanvasRenderingContext2D, view: RunnerView, color: string, trails: boolean, thickness = 0.8): void {
  if (!view.alive) return;
  const f = view.field;
  const u = f.unit;
  const X = (x: number) => f.left + x * u;
  const body = runnerHouseBody(color);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  const cx = X(view.x);
  const bottom = f.floorY - view.y * u;
  if (trails && view.trailCount > 1) {
    const n = view.trailCount;
    const at = { x: 0, y: 0 };
    // oldest first, then the square itself
    const pointAt = (j: number) => {
      if (j >= n) {
        at.x = cx;
        at.y = bottom - u / 2;
        return at;
      }
      const i = (view.trailHead - n + j + 2 * RR_TRAIL) % RR_TRAIL;
      at.x = X(view.trailX[i]);
      at.y = f.floorY - (view.trailY[i] + 0.5) * u;
      return at;
    };
    drawRunnerHouseTail(ctx, n + 1, pointAt, (RUNNER_HOUSE_TAIL * u) / (2 * HOUSE_TAIL_HEAD), body, thickness);
  }
  const age = view.timeSec - view.lastLandSec;
  const squash = age >= 0 && age < RUNNER_HOUSE_SQUASH.sec ? Math.sin((Math.PI * age) / RUNNER_HOUSE_SQUASH.sec) * RUNNER_HOUSE_SQUASH.share : 0;
  const w = u * (1 + squash);
  const hh = u * (1 - squash);
  ctx.translate(cx, bottom - hh / 2);
  ctx.rotate(view.grounded ? 0 : view.angle);
  ctx.fillStyle = body;
  ctx.fillRect(-w / 2, -hh / 2, w, hh);
  ctx.restore();
}

/** The tail: the canvas' own flat tail (`drawHouseTail()` reads two points at a time, so each is copied out of the one scratch point). */
function drawRunnerHouseTail(ctx: CanvasRenderingContext2D, count: number, pointAt: (i: number) => { x: number; y: number }, radius: number, color: string, thickness: number): number {
  const xs = new Array<number>(count);
  const ys = new Array<number>(count);
  for (let i = 0; i < count; i++) {
    const p = pointAt(i);
    xs[i] = p.x;
    ys[i] = p.y;
  }
  return drawHouseTail(ctx, count, (i) => ({ x: xs[i], y: ys[i] }), radius, color, thickness);
}

/**
 * The particles over the square: a crash's debris in the square's colour, each piece shrinking to nothing (no fade). A
 * landing's dust and the finish's sparks are not drawn (the landing has its light and its ring, and the look has no
 * confetti). Returns the number drawn.
 */
export function drawRunnerHouseParticles(ctx: CanvasRenderingContext2D, view: RunnerView, color: string): number {
  const f = view.field;
  const u = f.unit;
  const t = view.timeSec;
  const body = runnerHouseBody(color);
  let drawn = 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  for (let s = 0; s < MAX_RR_PARTICLES; s++) {
    const kind = view.partKind[s];
    if (kind !== 1) continue;
    const age = t - view.partT0[s];
    if (!(age >= 0) || age > view.partLife[s]) continue;
    const k = 1 - age / view.partLife[s];
    const x = view.partX[s] + view.partVx[s] * age;
    const y = view.partY[s] + view.partVy[s] * age - 0.5 * RR_PARTICLE_GRAVITY * age * age;
    const size = view.partSize[s] * u * k;
    if (!(size > 0.5)) continue;
    ctx.fillStyle = body;
    ctx.fillRect(f.left + x * u - size / 2, f.floorY - y * u - size / 2, size, size);
    drawn++;
  }
  ctx.restore();
  return drawn;
}

/**
 * Screen space, under the course: the row of landings, a cell a landing spot of the course. A cell the square has landed
 * on has its colour of the ramp, the latest one taller for a moment, and the others wait in the hatch's colour (bone for
 * a moment as the run starts). Returns the cells that are lit.
 */
export function drawRunnerHouseRow(ctx: CanvasRenderingContext2D, view: RunnerView, h: Pick<HouseFrame, "color" | "struck">): number {
  const f = view.field;
  const u = f.unit;
  const n = view.course.events.length;
  if (!(n > 0)) return 0;
  const width = RUNNER_HOUSE_ROW.width * f.size;
  const left = f.left + (f.size - width) / 2;
  const cy = f.floorY + RUNNER_HOUSE_ROW.under * u;
  const tall = RUNNER_HOUSE_ROW.height * u;
  const cell = width / n;
  const gap = cell >= 8 ? Math.min(RUNNER_HOUSE_ROW.gap * cell, 0.14 * u) : 0;
  const struck = houseSwell(1000 * (view.timeSec - view.lastLandSec), HOUSE_STRIKE.ms);
  const lit = Math.max(0, Math.min(n, view.cleared));
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = clipMix(CLIP.hatch, h.color, h.struck); // (the run's start strikes the waiting cells once, bone and settling: houseFeed.ts `houseStart()`)
  if (lit < n) {
    if (gap > 0) for (let i = lit; i < n; i++) ctx.fillRect(left + i * cell + gap / 2, cy - tall / 2, cell - gap, tall);
    else ctx.fillRect(left + lit * cell, cy - tall / 2, (n - lit) * cell, tall);
  }
  for (let i = 0; i < lit; i++) {
    const hh = tall * (1 + (i === view.lastLandEvent ? RUNNER_HOUSE_ROW.swell * struck : 0));
    ctx.fillStyle = runnerHouseMarkColor(i, n);
    ctx.fillRect(left + i * cell + gap / 2, cy - hh / 2, Math.max(1, cell - gap), hh);
  }
  ctx.restore();
  return lit;
}
