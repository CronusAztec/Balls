import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { WORLD_SIDE, forSettledWorld, liveWorldOf, remeasuredWorld, snapRatio } from "@/lib/simulation/world";

describe("the simulation world (lib/simulation/world)", () => {
  it("runs 800 × 450 in a 16:9 frame of any size – the stage's frames included, a px or two off the exact ratio – drawn at the frame's scale", () => {
    for (const [w, h] of [
      [790, 444.4],
      [906, 509.6],
      [906, 509],
      [786, 441],
      [1250, 702],
      [1250, 703.1],
      [640, 360],
      [1920, 1080],
    ]) {
      const world = liveWorldOf({ width: w, height: h });
      expect([world.width, world.height]).toEqual([800, 450]);
      expect(world.scale).toBeCloseTo(h / WORLD_SIDE, 6);
    }
  });

  it("runs a 450 × 450 world in a square frame – a 340 px phone canvas draws it at 0.76", () => {
    const phone = liveWorldOf({ width: 340, height: 340 });
    expect(phone).toEqual({ width: 450, height: 450, scale: 340 / 450 });
    expect(liveWorldOf({ width: 364, height: 363 })).toEqual({ width: 450, height: 450, scale: 363 / 450 });
    const tablet = liveWorldOf({ width: 600, height: 600 });
    expect([tablet.width, tablet.height, tablet.scale]).toEqual([450, 450, 600 / 450]);
  });

  it("keeps the shorter side at WORLD_SIDE for any shape, portrait included, and rounds to whole world px", () => {
    const portrait = liveWorldOf({ width: 450, height: 800 });
    expect(portrait).toEqual({ width: 450, height: 800, scale: 1 });
    const odd = liveWorldOf({ width: 1000.4, height: 333.3 });
    expect(odd.height).toBe(WORLD_SIDE);
    expect(odd.width).toBe(Math.round((1000.4 / 333.3) * WORLD_SIDE));
    expect(Number.isInteger(odd.width)).toBe(true);
  });

  it("snaps a frame within 2 % of a known shape to it and leaves the others alone", () => {
    expect(snapRatio(906 / 509)).toBe(16 / 9);
    expect(snapRatio(509 / 906)).toBe(9 / 16);
    expect(snapRatio(364 / 363)).toBe(1);
    expect(snapRatio(3)).toBe(3);
    expect(snapRatio(1.3)).toBe(1.3);
  });

  it("gives an unmeasured or broken frame the square world and no scale", () => {
    for (const rect of [
      { width: 0, height: 0 },
      { width: 0, height: 300 },
      { width: NaN, height: 300 },
      { width: -5, height: 300 },
    ]) {
      expect(liveWorldOf(rect)).toEqual({ width: WORLD_SIDE, height: WORLD_SIDE, scale: 0 });
    }
  });
});

// --- kept-world --- a window narrowed across 1024 px in the middle of a run (a zoom, a half-screen snap): the frame has no size
// for a moment
describe("a frame measured again while a run plays (remeasuredWorld)", () => {
  const wide = { width: 800, height: 450 };

  it("changes nothing while the frame has no width or no height, so the world, the seed and the canvas stay", () => {
    for (const rect of [{ width: 0, height: 0 }, { width: 569, height: 0 }, { width: 0, height: 320 }]) expect(remeasuredWorld(rect, wide)).toBeNull();
  });

  it("keeps the world in a frame of the same shape and says so when the shape is another", () => {
    expect(remeasuredWorld({ width: 452, height: 254.25 }, wide)).toEqual({ width: 800, height: 450, scale: 254.25 / WORLD_SIDE, changed: false });
    expect(remeasuredWorld({ width: 353, height: 353 }, wide)).toMatchObject({ width: 450, height: 450, changed: true });
  });

  it("gives the first measurement a world, without calling it a change", () => {
    expect(remeasuredWorld({ width: 906, height: 509 }, null)).toMatchObject({ width: 800, height: 450, changed: false });
    expect(remeasuredWorld({ width: 0, height: 0 }, null)).toEqual({ width: WORLD_SIDE, height: WORLD_SIDE, scale: 0, changed: false });
  });

  it("is what the stage's canvas measures with: an empty frame returns before the canvas or the engine is given a size", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Canvas.tsx"), "utf8");
    expect(src).toMatch(/remeasuredWorld\(rect, measuredSizeRef\.current\);\s*if \(!live\) \{[^}]*return;\s*\}/);
    expect(src).not.toMatch(/liveWorldOf\(/);
  });
});

// --- settled-world --- (1.21.1) a phone turned on its side during a search or while a clip is made
describe("what is made for the world on the stage (forSettledWorld)", () => {
  const upright = { width: 450, height: 450 };
  const wide = { width: 800, height: 450 };

  it("makes it again for the new world when the frame's shape changed meanwhile, and once when it did not", async () => {
    let world = upright;
    const madeFor: number[] = [];
    const make = async () => {
      madeFor.push(world.width);
      if (madeFor.length === 1) world = wide; // (turned while the first is made)
      return madeFor.length;
    };
    expect(await forSettledWorld(() => ({ ...world }), make)).toBe(2);
    expect(madeFor).toEqual([450, 800]);
    expect(await forSettledWorld(() => ({ ...world }), make)).toBe(3);
  });

  it("keeps what was made where the world makes no difference or is not there yet, and passes a stop on", async () => {
    let made = 0;
    expect(await forSettledWorld(() => null, async () => ++made)).toBe(1);
    await expect(forSettledWorld(() => upright, () => Promise.reject(new Error("stopped")))).rejects.toThrow("stopped");
  });

  it("holds Find and Make me a clip to it", () => {
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), "src/components/simulator", file), "utf8");
    expect(read("Simulator.tsx")).toMatch(/await forSettledWorld\(world, \(\) => findArenaSeeds\(/);
    expect(read("useViralBot.ts")).toMatch(/await forSettledWorld\(\(\) => latest\.current\.getWorld\(\), \(\) => runSliced\(planTemplateSteps\(/);
  });
});
// --- end settled-world ---
