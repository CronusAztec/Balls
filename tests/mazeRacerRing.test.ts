// Round three (M2.3): Maze racers wear a ring in their own colour between two dark edges, so on a phone they read apart from
// the red trail they paint (a racer was a 5–6 px dot in a maze gone red from 4 s on). The ring's geometry, in cells: at
// least 5 CSS px of radius on the phone's 14-column start look, a dark edge showing between the ball and the ring, and the
// whole mark inside a corridor while the racer runs down its middle. Draw-only (the fingerprints are tests/extras.test.ts's).
import { describe, expect, it } from "vitest";
import { MAZE_RING_EDGE, MAZE_RING_LINE, MAZE_RING_RADIUS, mazeRingClip, mazeRingOf } from "@/components/simulator/mazeRenderer";
import { MZ_BALL_FRACTION, MZ_DX, MZ_DY, buildMazeField, generateMaze, mazeBallRadius, mazeRowsFor, mazeWallH, mazeWallV, type MazeField, type MazeGrid } from "@/lib/physics/mazeGrid";
import { RANGES } from "@/lib/settings";
import { startSettings } from "@/lib/studioLooks";

/** The phone page's stage (390 × 844 at DPR 1): a 364 CSS px canvas showing the 450 px world (measured in the browser). */
const PHONE_CSS_PER_WORLD = 364 / 450;

describe("Maze: the racer ring (round three)", () => {
  it("is at least 5 CSS px round a racer on the phone's start look, a dark edge either side of its line", () => {
    const look = startSettings("maze");
    const cols = look.mzCols;
    expect([cols, look.ballRadius]).toEqual([14, 8]);
    const f = buildMazeField(450, 450, cols, mazeRowsFor(cols));
    const r = mazeBallRadius(look.ballRadius, f.cell);
    const ring = mazeRingOf(r, f.cell);
    expect(ring.radius * PHONE_CSS_PER_WORLD).toBeGreaterThanOrEqual(5);
    expect(ring.radius).toBeCloseTo(MAZE_RING_RADIUS * f.cell, 9);
    expect(ring.line).toBeCloseTo(MAZE_RING_LINE * f.cell, 9);
    // the dark between the ball and the line (the inner edge), and outside the line (the outer edge)
    expect(ring.radius - ring.line / 2 - r).toBeGreaterThanOrEqual(MAZE_RING_EDGE * f.cell - 1e-9);
    expect(ring.outer - (ring.radius + ring.line / 2)).toBeCloseTo(MAZE_RING_EDGE * f.cell, 9);
    // the whole mark is narrower than the corridor between two walls
    expect(2 * ring.outer).toBeLessThan(f.cell - f.wall);
  });

  it("never lies on the body, at any ball size and any maze from 6 to 40 columns, and fits the corridor", () => {
    for (let cols = RANGES.mzCols.min; cols <= RANGES.mzCols.max; cols++) {
      const f = buildMazeField(450, 450, cols, mazeRowsFor(cols));
      for (const size of [RANGES.ballRadius.min, startSettings("maze").ballRadius, RANGES.ballRadius.max, 1000]) {
        const r = mazeBallRadius(size, f.cell);
        expect(r).toBeLessThanOrEqual(MZ_BALL_FRACTION * f.cell + 1e-9);
        const ring = mazeRingOf(r, f.cell);
        expect(ring.radius - ring.line / 2 - r).toBeGreaterThanOrEqual(MAZE_RING_EDGE * f.cell - 1e-9);
        // inside the corridor while the walls are 0.1 of a cell (25 columns and fewer in the 450 px world); past that their
        // 1 px floor makes them thicker, and the mark reaches at most a quarter of a pixel past them (from 31 columns on)
        if (f.wall <= 0.1 * f.cell + 1e-9) expect(2 * ring.outer).toBeLessThan(f.cell - f.wall);
        else expect(2 * ring.outer - (f.cell - f.wall)).toBeLessThan(0.25);
      }
    }
  });

  it("writes into the object it is given (a frame draws without allocating)", () => {
    const out = { radius: 0, line: 0, outer: 0 };
    expect(mazeRingOf(4, 18, out)).toBe(out);
    expect(out.outer).toBeGreaterThan(out.radius);
  });
});

// --- maze-racer-ring --- (round three M2.3 review) A racer bounces off the walls, off its corridor's middle: its ring is clipped to
// the open floor round it, so neither the dark disc nor the coloured line lies on a wall or shows in the corridor behind one.
type Rect = [number, number, number, number];

/** The wall strips the canvas draws (each wall `wall` thick on its lattice line, its round caps inside a square), the chute's three sides too. */
function wallStrips(grid: MazeGrid, f: MazeField): Rect[] {
  const s = f.cell;
  const h = f.wall / 2;
  const out: Rect[] = [];
  for (let j = 0; j <= grid.rows; j++) for (let c = 0; c < grid.cols; c++) if (mazeWallH(grid, c, j)) out.push([f.left + c * s - h, f.top + j * s - h, s + 2 * h, 2 * h]);
  for (let i = 0; i <= grid.cols; i++) for (let r = 0; r < grid.rows; r++) if (mazeWallV(grid, i, r)) out.push([f.left + i * s - h, f.top + r * s - h, 2 * h, s + 2 * h]);
  const ex0 = f.left + grid.entranceCol * s;
  out.push([ex0 - h, f.top - s - h, 2 * h, s + 2 * h], [ex0 + s - h, f.top - s - h, 2 * h, s + 2 * h], [ex0 - h, f.top - s - h, s + 2 * h, 2 * h]);
  return out;
}
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
const inside = (rects: Rect[], x: number, y: number) => rects.some(([rx, ry, w, h]) => x >= rx - 1e-9 && x <= rx + w + 1e-9 && y >= ry - 1e-9 && y <= ry + h + 1e-9);
function clipOf(grid: MazeGrid, f: MazeField, x: number, y: number): Rect[] {
  const raw: number[] = [];
  const n = mazeRingClip(grid, f, x, y, raw);
  expect(n).toBeLessThanOrEqual(14);
  return Array.from({ length: n }, (_, i) => [raw[4 * i], raw[4 * i + 1], raw[4 * i + 2], raw[4 * i + 3]] as Rect);
}
/** A seeded random (the tests' own; the engine seeds its mazes with ctx.random()). */
function lcg(seed: number) {
  let a = seed >>> 0;
  return () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
}

describe("Maze: the racer ring keeps off the walls (round three review)", () => {
  it("would cross a wall round a racer touching it, so it is clipped (the phone's start look)", () => {
    const look = startSettings("maze");
    const f = buildMazeField(450, 450, look.mzCols, mazeRowsFor(look.mzCols));
    const r = mazeBallRadius(look.ballRadius, f.cell);
    const ring = mazeRingOf(r, f.cell);
    // a racer at the contact distance from a wall (r + wall / 2 from its line): the disc reaches past the wall's far face
    expect(ring.outer).toBeGreaterThan(r + f.wall);
  });

  it("is clipped to floor no wall stands on, wherever the racer is in its cell, in the chute and under the exit", () => {
    for (const cols of [6, 14, 25, 40]) {
      for (const seed of [1, 7]) {
        const grid = generateMaze(cols, mazeRowsFor(cols), lcg(seed * 1000 + cols));
        const f = buildMazeField(450, 450, grid.cols, grid.rows);
        const walls = wallStrips(grid, f);
        const s = f.cell;
        const R = mazeBallRadius(8, s) + f.wall / 2; // (the contact distance: a racer's centre is never nearer a wall's line)
        const spots: [number, number][] = [];
        for (let row = 0; row < grid.rows; row++) {
          for (let col = 0; col < grid.cols; col++) {
            const x0 = f.left + col * s;
            const y0 = f.top + row * s;
            for (const fx of [R, s / 2, s - R]) for (const fy of [R, s / 2, s - R]) spots.push([x0 + fx, y0 + fy]);
          }
        }
        const ex = f.left + (grid.entranceCol + 0.5) * s;
        spots.push([ex, f.top - 0.5 * s], [ex - 0.12 * s, f.top - 0.5 * s], [ex + 0.12 * s, f.top - 0.5 * s]); // queued in the chute
        const gx = f.left + (grid.exitCol + 0.5) * s;
        for (const dy of [0.1, 0.5, 1, 3]) spots.push([gx, f.top + f.height + dy * s]); // falling out under the exit
        const crossed: string[] = [];
        let outside = 0;
        for (const [x, y] of spots) {
          const rects = clipOf(grid, f, x, y);
          const near = walls.filter((w) => Math.abs(w[0] + w[2] / 2 - x) < 3 * s && Math.abs(w[1] + w[3] / 2 - y) < 3 * s);
          for (const rect of rects) for (const wall of near) if (overlap(rect, wall) > 1e-9) crossed.push(`${x.toFixed(2)},${y.toFixed(2)}`); // (touching, never across: a rounding hair aside)
          // the racer's own place is always inside: the ring next to the ball is never cut where there is floor
          if (!inside(rects, x, y)) outside++;
        }
        expect([cols, seed, spots.length > 9 * grid.cells, crossed.slice(0, 5), outside]).toEqual([cols, seed, true, [], 0]);
      }
    }
  });

  it("follows the floor through every open side, on into the next cell, and round its corner", () => {
    const grid = generateMaze(14, mazeRowsFor(14), lcg(14007));
    const f = buildMazeField(450, 450, grid.cols, grid.rows);
    const s = f.cell;
    const ring = mazeRingOf(mazeBallRadius(8, s), s);
    let open = 0;
    let closed = 0;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const cx = f.left + (col + 0.5) * s;
        const cy = f.top + (row + 0.5) * s;
        const rects = clipOf(grid, f, cx, cy);
        const standing = [mazeWallH(grid, col, row), mazeWallV(grid, col + 1, row), mazeWallH(grid, col, row + 1), mazeWallV(grid, col, row)];
        for (let d = 0; d < 4; d++) {
          // the ring's line across that side: drawn where the side is open, cut where a wall stands
          const x = cx + MZ_DX[d] * (s / 2);
          const y = cy + MZ_DY[d] * (s / 2);
          expect([col, row, d, inside(rects, x, y)]).toEqual([col, row, d, !standing[d]]);
          if (standing[d]) closed++;
          else open++;
          // and on into the next cell: the outer edge of a ring there
          if (!standing[d] && !(row === 0 && d === 0) && !(row === grid.rows - 1 && d === 2)) {
            expect(inside(rects, cx + MZ_DX[d] * ring.outer, cy + MZ_DY[d] * ring.outer)).toBe(true);
            // round the corner: the next cell's own open sides to either side of the way in
            const nc = col + MZ_DX[d];
            const nr = row + MZ_DY[d];
            const nStanding = [mazeWallH(grid, nc, nr), mazeWallV(grid, nc + 1, nr), mazeWallH(grid, nc, nr + 1), mazeWallV(grid, nc, nr)];
            for (const p of [(d + 1) % 4, (d + 3) % 4]) {
              const px = f.left + (nc + 0.5) * s + MZ_DX[p] * (s / 2);
              const py = f.top + (nr + 0.5) * s + MZ_DY[p] * (s / 2);
              expect([col, row, d, p, inside(rects, px, py)]).toEqual([col, row, d, p, !nStanding[p]]);
            }
          }
        }
      }
    }
    expect(open).toBeGreaterThan(0);
    expect(closed).toBeGreaterThan(0);
  });

  it("writes into the array it is given (a frame draws without allocating)", () => {
    const grid = generateMaze(14, mazeRowsFor(14), lcg(3));
    const f = buildMazeField(450, 450, grid.cols, grid.rows);
    const out: number[] = [];
    const n = mazeRingClip(grid, f, f.left + 0.5 * f.cell, f.top + 0.5 * f.cell, out);
    expect(n).toBeGreaterThan(0);
    expect(out.length).toBe(4 * n);
    expect(mazeRingClip(grid, f, f.left + 0.5 * f.cell, f.top + 0.5 * f.cell, out)).toBe(n);
  });
});
