// Round three (M2.3): Maze racers wear a ring in their own colour between two dark edges, so on a phone they read apart from
// the red trail they paint (a racer was a 5–6 px dot in a maze gone red from 4 s on). The ring's geometry, in cells: at
// least 5 CSS px of radius on the phone's 14-column start look, a dark edge showing between the ball and the ring, and the
// whole mark inside a corridor while the racer runs down its middle. Draw-only (the fingerprints are tests/extras.test.ts's).
import { describe, expect, it } from "vitest";
import { MAZE_RING_EDGE, MAZE_RING_LINE, MAZE_RING_RADIUS, mazeRingOf } from "@/components/simulator/mazeRenderer";
import { MZ_BALL_FRACTION, buildMazeField, mazeBallRadius, mazeRowsFor } from "@/lib/physics/mazeGrid";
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
