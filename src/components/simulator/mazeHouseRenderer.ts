// --- plate-redesign ---
// Maze in the house look ("Plate"): bone walls, each runner's way through in its own pigment sunk into the ground, the
// runners as flat discs, and one verdict in the head block. No glow, no halo, no gloss, no badge, no scoreboard box.
//
// mazeRenderer.ts keeps the caches, the fog and the bookkeeping, and calls these where `houseFrame()` is set. Nothing here
// reads a clock or writes to the engine: a frame is a function of the view and the time the caller hands in.
import { CLIP, clipMix } from "@/lib/clipLook";
import { MZ_E, MZ_N, MZ_S, MZ_W, mazeWallH, mazeWallV } from "@/lib/physics/mazeGrid";
import type { MazeView } from "@/lib/physics/modes/maze";
import type { Ball } from "@/lib/physics/types";
import { textFont } from "./clipType";
import { HOUSE_VIEW_MAZE, houseViewNow } from "./houseView";
import { drawHouseWiden } from "./houseEvents";
import { HOUSE_START, houseStartWeight, houseSwell } from "./houseFeed";
import type { HouseFrame } from "./ringHouseRenderer";
import { drawHouseList, type HouseListRow } from "./sideHouse";

const TWO_PI = Math.PI * 2;

/** How much of a runner's pigment its way through the maze holds, the rest the ground: the runner itself stays the brightest thing on it. */
export const MAZE_HOUSE_PATH = 0.4;
/** A wall struck by a runner is this much heavier for this long (simulation ms), then back to the wall's weight. */
export const MAZE_HOUSE_HIT = { ms: 260, swell: 1.4 } as const;
/** A runner out of the exit: one ring widens from the gap for this long (simulation ms), this many cells wide at the most. */
export const MAZE_HOUSE_OUT = { ms: 620, reach: 2.4 } as const;
/** The ring round a runner, so a small disc is found at 390 px: its weight in ball radii (and at least a hairline). */
export const MAZE_HOUSE_RING = 0.22;
/** The colour of a runner's way: its pigment sunk into the ground. */
export function mazeHousePath(color: string, ground: string = CLIP.ground): string {
  return clipMix(ground, color, MAZE_HOUSE_PATH);
}

/**
 * The weight of the maze's walls this frame (px): the mode's own (what a runner collides with), heavier while the run's
 * start is still on the field, and never more than the share of a corridor the core's start allows.
 */
export function mazeHouseWall(view: Pick<MazeView, "field">, h: Pick<HouseFrame, "struck">): number {
  const f = view.field;
  return houseStartWeight(f.wall, h.struck, (f.cell - f.wall) / (3 * HOUSE_START.room)); // (a third of a corridor at the most)
}

/**
 * The walls, the entrance's chute and the exit's mark, flat in the wall colour (into the layer mazeRenderer.ts caches).
 * `weight` is this frame's wall weight; the chute and the mark are hairlines.
 */
export function drawMazeHouseWalls(g: CanvasRenderingContext2D, view: Pick<MazeView, "grid" | "field">, weight: number, color: string, hair: number): void {
  const grid = view.grid;
  const f = view.field;
  const s = f.cell;
  g.save();
  g.globalAlpha = 1;
  g.shadowBlur = 0;
  g.strokeStyle = color;
  g.lineCap = "square";
  g.lineJoin = "miter";
  g.lineWidth = weight;
  g.beginPath();
  for (let j = 0; j <= grid.rows; j++) {
    let start = -1;
    for (let c = 0; c <= grid.cols; c++) {
      const on = c < grid.cols && mazeWallH(grid, c, j);
      if (on && start < 0) start = c;
      else if (!on && start >= 0) {
        g.moveTo(f.left + start * s, f.top + j * s);
        g.lineTo(f.left + c * s, f.top + j * s);
        start = -1;
      }
    }
  }
  for (let i = 0; i <= grid.cols; i++) {
    let start = -1;
    for (let r = 0; r <= grid.rows; r++) {
      const on = r < grid.rows && mazeWallV(grid, i, r);
      if (on && start < 0) start = r;
      else if (!on && start >= 0) {
        g.moveTo(f.left + i * s, f.top + start * s);
        g.lineTo(f.left + i * s, f.top + r * s);
        start = -1;
      }
    }
  }
  g.stroke();
  // The entrance: a chute over the slot in the top wall, three hairlines.
  const ex0 = f.left + grid.entranceCol * s;
  g.lineWidth = hair;
  g.lineCap = "butt";
  g.beginPath();
  g.moveTo(ex0, f.top - weight / 2);
  g.lineTo(ex0, f.top - s);
  g.lineTo(ex0 + s, f.top - s);
  g.lineTo(ex0 + s, f.top - weight / 2);
  g.stroke();
  // The exit: a mark under the gap in the bottom wall.
  const cx = f.left + (grid.exitCol + 0.5) * s;
  const by = f.top + f.height;
  const k = 0.26 * s;
  g.beginPath();
  g.moveTo(cx - k, by + 0.3 * k + weight / 2);
  g.lineTo(cx, by + 0.95 * k + weight / 2);
  g.lineTo(cx + k, by + 0.3 * k + weight / 2);
  g.stroke();
  g.restore();
}

/** The walls a runner just struck: the cell's side heavier for a moment, in the wall colour. Returns how many it drew. */
export function drawMazeHouseHits(ctx: CanvasRenderingContext2D, view: Pick<MazeView, "field" | "hits" | "hitCount">, nowMs: number, weight: number, color: string): number {
  const f = view.field;
  const s = f.cell;
  const n = Math.min(view.hits.length, view.hitCount);
  let drawn = 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineCap = "square";
  for (let i = 0; i < n; i++) {
    const hit = view.hits[i];
    const age = nowMs - hit.t;
    if (age < 0 || age >= MAZE_HOUSE_HIT.ms || hit.dir === 4) continue; // (4: a corner, no side to strike)
    const x0 = f.left + hit.col * s;
    const y0 = f.top + hit.row * s;
    ctx.lineWidth = weight * (1 + MAZE_HOUSE_HIT.swell * houseSwell(age, MAZE_HOUSE_HIT.ms));
    ctx.beginPath();
    if (hit.dir === MZ_N || hit.dir === MZ_S) {
      const y = hit.dir === MZ_N ? y0 : y0 + s;
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + s, y);
    } else if (hit.dir === MZ_W || hit.dir === MZ_E) {
      const x = hit.dir === MZ_W ? x0 : x0 + s;
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + s);
    } else continue;
    ctx.stroke();
    drawn++;
  }
  ctx.restore();
  return drawn;
}

export interface MazeHouseBodies {
  colorOf: (slot: number) => string;
  nameOf: (slot: number) => string;
  /** Names over the runners (a roster's "ball names" switch) for the first `named` of them. */
  showNames: boolean;
  named: number;
  nowMs: number;
}

/**
 * The runners: a ring in the pigment on the ground (found at 390 px), then a flat disc, the ground round it so it parts
 * from its own way. A runner just out leaves one widening ring at the exit. `clipOf` gives the open floor round a runner
 * (rectangles x, y, w, h in `out`), so no ring lies on a wall.
 */
export function drawMazeHouseBodies(
  ctx: CanvasRenderingContext2D,
  view: Pick<MazeView, "field" | "grid" | "count" | "runners">,
  drawn: readonly (Ball | null)[],
  h: Pick<HouseFrame, "hair" | "ground" | "color">,
  o: MazeHouseBodies,
  clipOf: (x: number, y: number, out: number[]) => number,
  ringOf: (radius: number) => { radius: number; outer: number },
  clip: number[],
): void {
  const f = view.field;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  // A runner out: the ring from the exit's gap, under the field's bottom wall.
  const ex = f.left + (view.grid.exitCol + 0.5) * f.cell;
  const ey = f.top + f.height;
  for (let k = 0; k < view.count; k++) {
    const r = view.runners[k];
    if (!r || !r.exited || r.exitMs < 0) continue;
    const age = o.nowMs - r.exitMs;
    if (age < 0 || age >= MAZE_HOUSE_OUT.ms) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.left - f.cell, ey, f.width + 2 * f.cell, MAZE_HOUSE_OUT.reach * f.cell + h.hair);
    ctx.clip();
    drawHouseWiden(ctx, ex, ey, age, 0.3 * f.cell, MAZE_HOUSE_OUT.reach * f.cell, o.colorOf(k), 1.6 * h.hair, MAZE_HOUSE_OUT.ms);
    ctx.restore();
  }
  for (let k = 0; k < view.count; k++) {
    const b = drawn[k];
    if (!b) continue;
    const ring = ringOf(b.radius);
    const n = clipOf(b.x, b.y, clip);
    const weight = Math.max(h.hair * 0.66, MAZE_HOUSE_RING * b.radius);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.rect(clip[4 * i], clip[4 * i + 1], clip[4 * i + 2], clip[4 * i + 3]);
    ctx.clip();
    ctx.fillStyle = h.ground;
    ctx.beginPath();
    ctx.arc(b.x, b.y, ring.outer, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = o.colorOf(k);
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(b.radius + weight, ring.outer - weight / 2), 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }
  for (let k = 0; k < view.count; k++) {
    const b = drawn[k];
    if (!b) continue;
    ctx.fillStyle = o.colorOf(k);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, TWO_PI);
    ctx.fill();
    if (o.showNames && k < o.named) {
      const fs = Math.max(9, 1.6 * b.radius);
      ctx.font = textFont(fs, 600);
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(2, 0.22 * fs);
      ctx.strokeStyle = h.ground;
      const ny = b.y - Math.max(1.6 * b.radius, ringOf(b.radius).outer);
      ctx.strokeText(o.nameOf(k), b.x, ny);
      ctx.fillStyle = h.color;
      ctx.fillText(o.nameOf(k), b.x, ny);
    }
  }
  ctx.restore();
}

/** The runner that leads: the fewest passages to the exit among those still in (the lower slot on a tie), −1 with nobody in. */
export function mazeHouseLeader(view: Pick<MazeView, "count" | "runners">): number {
  let best = -1;
  for (let k = 0; k < view.count; k++) {
    const r = view.runners[k];
    if (!r || r.exited) continue;
    if (best < 0 || r.dist < view.runners[best].dist) best = k;
  }
  return best;
}

/** The list beside the maze: how wide it may be (shares of the field's short side; `column`: beside a maze the look has moved to the margin) and how many runners it lists. */
export const MAZE_HOUSE_LIST = { width: 0.19, column: 0.32, air: 0.02, listed: 12 } as const;

/**
 * Screen space, beside the maze on its right: the runners as a ruled list (sideHouse.ts), each with its square, its name
 * and the passages it has left, or its place once it is out. `right` is the edge it may reach (px). Nothing for a lone
 * runner, past twelve (the head block's counter carries the leader), or where the room beside the maze is too narrow
 * for a square and a number. Returns the rows it drew.
 */
export function drawMazeHouseList(
  ctx: CanvasRenderingContext2D,
  view: Pick<MazeView, "field" | "count" | "runners">,
  h: Pick<HouseFrame, "side" | "hair" | "color">,
  colorOf: (slot: number) => string,
  nameOf: (slot: number) => string,
  placeOf: (place: number) => string,
  rows: HouseListRow[],
  right: number,
  bottom: number,
): number {
  const n = view.count;
  if (n < 2 || n > MAZE_HOUSE_LIST.listed) return 0;
  const f = view.field;
  // (while the look's view is on the maze it stands at the words' left margin, and the list is the column that ends at `right`, their right one)
  const at = houseViewNow();
  const top = at ? at.k * f.top + at.y - 0.5 * at.k * f.wall : f.top;
  const from = at ? at.k * (f.left + f.width) + at.x + HOUSE_VIEW_MAZE.gap * h.side : f.left + f.width + MAZE_HOUSE_LIST.air * h.side;
  const width = Math.min((at ? MAZE_HOUSE_LIST.column : MAZE_HOUSE_LIST.width) * h.side, right - from);
  const x = at ? right - width : from;
  let lead = -1;
  for (let k = 0; k < n; k++) {
    const r = view.runners[k];
    const row = rows[k] ?? (rows[k] = { color: "", name: "", value: "", strong: false });
    row.color = colorOf(k);
    row.name = nameOf(k);
    row.value = r.exited ? placeOf(r.place) : String(r.dist);
    row.strong = r.exited && r.place === 1;
    if (!r.exited && (lead < 0 || r.dist < view.runners[lead].dist)) lead = k;
  }
  let out = false;
  for (let k = 0; k < n; k++) if (view.runners[k].exited) out = true;
  if (!out && lead >= 0) rows[lead].strong = true; // (until somebody is out, the leader's number is the bright one)
  return drawHouseList(ctx, rows, n, x, top, width, bottom, h);
}
