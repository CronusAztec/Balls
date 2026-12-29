import { afterEach, describe, expect, it } from "vitest";
import { closeHouseView, houseMargin, houseMazeView, houseRingView, houseViewNow, openHouseView, HOUSE_VIEW_MAZE } from "@/components/simulator/houseView";
import { RACE_HOUSE_ZOOM, raceHouseView } from "@/components/simulator/raceHouseRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { RUNNER_HOUSE_ZOOM, runnerHouseView } from "@/components/simulator/runnerHouseRenderer";
import { drawHouseWallStrikes } from "@/components/simulator/sideHouse";
import type { RaceView } from "@/lib/physics/modes/race";
import type { RunnerView } from "@/lib/physics/modes/runner";
import { fakeCanvas } from "./fakeCanvas";

/*
 * --- plate-redesign --- Where a field stands in the square in the house look (houseView.ts): String Battle's ring as wide
 * as the words over it, the maze at their left margin with its list beside it, the race and the runner larger. The two
 * line weights stay the look's own on the picture, and nothing happens outside the look.
 */

const SIDE = 1080;
afterEach(() => {
  closeHouseView();
  endHouse();
});

describe("the look's view on a field", () => {
  it("widens a round field about its middle to the words' margins, and leaves one that is as wide alone", () => {
    const view = houseRingView(540, 540, 410, SIDE, 8)!;
    expect(view.k * 540 + view.x).toBeCloseTo(540, 6);
    expect(view.k * (540 - 410) + view.x - 8).toBeCloseTo(houseMargin(SIDE), 6);
    expect(houseRingView(540, 540, 470, SIDE, 8)).toBeNull();
  });

  it("stands the maze at the left margin with room for its list, alone in the middle, always over the watermark", () => {
    const f = { left: 240, top: 80, width: 600, height: 850, cell: 42 };
    const square = { left: 0, top: 0, side: SIDE };
    const listed = houseMazeView(f, square, true)!;
    expect(listed.k * f.left + listed.x).toBeCloseTo(houseMargin(SIDE), 6);
    expect(SIDE - houseMargin(SIDE) - (listed.k * (f.left + f.width) + listed.x)).toBeGreaterThanOrEqual((HOUSE_VIEW_MAZE.list + HOUSE_VIEW_MAZE.gap) * SIDE - 1e-6);
    const alone = houseMazeView(f, square, false)!;
    expect(alone.k * (f.left + f.width / 2) + alone.x).toBeCloseTo(540, 6);
    for (const v of [listed, alone]) {
      expect(v.k * (f.top + f.height) + v.y).toBeLessThan(HOUSE_VIEW_MAZE.bottom * SIDE);
      expect(v.k * (f.top - f.cell) + v.y).toBeGreaterThanOrEqual(HOUSE_VIEW_MAZE.top * SIDE - 1e-6);
    }
    expect(houseMazeView({ ...f, height: 1000 }, square, true)).toBeNull();
  });

  it("enlarges the corridor only while it has the square to itself, and the runner's course only on a run that plays itself", () => {
    const race = { cameraY: 300, track: { left: 378, right: 977, field: { top: 0, size: SIDE } } } as unknown as RaceView;
    const at = raceHouseView(race, false, false)!;
    const middle = (378 + 977) / 2;
    expect(at.k).toBe(RACE_HOUSE_ZOOM.k);
    expect([at.k * middle + at.x, at.k * (300 + 0.6 * SIDE) + at.y]).toEqual([expect.closeTo(middle, 6), expect.closeTo(300 + 0.6 * SIDE, 6)]);
    expect([raceHouseView(race, true, false), raceHouseView(race, false, true)]).toEqual([null, null]);
    const runner = { auto: true, camX: 4, field: { unit: 60, left: 0, size: SIDE, floorY: 780 } } as unknown as RunnerView;
    const course = runnerHouseView(runner)!;
    expect(course.k).toBe(RUNNER_HOUSE_ZOOM.k);
    expect(course.k * 780 + course.y).toBeCloseTo(780, 6);
    expect(runnerHouseView({ ...runner, auto: false } as RunnerView)).toBeNull();
  });

  it("keeps the two weights the look's own on the picture, once however often it is closed, and does nothing outside the look", () => {
    const { ctx } = fakeCanvas(SIDE, SIDE);
    const g = ctx as unknown as CanvasRenderingContext2D;
    openHouseView(g, { k: 1.25, x: 1, y: 2 });
    expect(houseViewNow()).toBeNull();
    const h = beginHouse(SIDE);
    const [line, hair] = [h.line, h.hair];
    openHouseView(g, { k: 1.25, x: 1, y: 2 });
    expect([h.line * 1.25, h.hair * 1.25]).toEqual([expect.closeTo(line, 9), expect.closeTo(hair, 9)]);
    closeHouseView();
    closeHouseView();
    expect([h.line, h.hair]).toEqual([expect.closeTo(line, 9), expect.closeTo(hair, 9)]);
  });
});

describe("a struck frame", () => {
  it("keeps its corners: a swollen wall reaches the outer edge of the walls it meets", () => {
    const lines: number[][] = [];
    let from: number[] = [];
    const noop = () => undefined;
    const g = { save: noop, restore: noop, beginPath: noop, stroke: noop, moveTo: (x: number, y: number) => void (from = [x, y]), lineTo: (x: number, y: number) => void lines.push([...from, x, y]) } as unknown as CanvasRenderingContext2D;
    const h = { line: 10, color: "#e9e7e0" };
    drawHouseWallStrikes(g, 100, 100, 900, 900, { top: 0, right: Infinity, bottom: Infinity, left: 0 }, h);
    // (the top and the left wall just hit: 10 * (1 + 2.2) wide; the right and the bottom one at rest)
    expect(lines).toEqual([
      [84, 100, 905, 100],
      [100, 84, 100, 905],
    ]);
    drawHouseWallStrikes(g, 100, 100, 900, 900, { top: Infinity, right: Infinity, bottom: Infinity, left: Infinity }, h);
    expect(lines).toHaveLength(2);
  });
});
