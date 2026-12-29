/*
 * --- plate-redesign --- The words of a split-screen race in the house look (src/lib/recording/splitHeads.ts, drawn by
 * components/simulator/splitScreenCanvas.tsx), and the background round a live stage's smaller picture (shrinkStage.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { drawHead, emptyHead, headStage, type HeadFrame } from "@/lib/recording/headBlock";
import { SPLIT_BANNER_RISE, splitLabelSize, splitStageHead, splitTile, splitTileHead } from "@/lib/recording/splitHeads";
import { arenaViewports, bannerAnchor } from "@/lib/splitScreen";
import { shrinkStage, shrunkCrop } from "@/components/simulator/shrinkStage";
import { fakeCanvas } from "./fakeCanvas";

const head = (over: Partial<HeadFrame>): HeadFrame => ({ ...emptyHead(), ...over });
const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("an arena's head block in its tile", () => {
  it("lies above the arena's world in every layout, inside its tile, and clear of the arena's name", () => {
    const verdicts = ["Escaped.", "All 7 rings cleared.", "Wszystkie pierścienie zniknęły."];
    for (const [count, layout] of [[2, "row"], [2, "grid"], [4, "row"], [4, "grid"]] as const) {
      for (const vp of arenaViewports(450, 800, count, layout)) {
        const tile = splitTile(vp.width, vp.height);
        const at = `${count} ${layout}`;
        const short = Math.min(vp.width, vp.height);
        // the world's square as the tile shows it
        const scale = tile.picture.width / vp.width;
        const top = tile.picture.y + ((vp.height - short) / 2) * scale;
        expect(tile.picture.height / vp.height, at).toBeCloseTo(scale, 9);
        expect(top + short * scale, at).toBeLessThanOrEqual(vp.height + 1e-6);
        expect(tile.geometry.base, at).toBeLessThan(top);
        const size = splitLabelSize(vp.width, vp.height, tile.strip);
        const nameBottom = (tile.strip ? 0.2 : 0.35) * size + 1.6 * size;
        for (const text of verdicts) {
          const ctx = fakeCanvas(vp.width, vp.height).ctx as unknown as CanvasRenderingContext2D;
          const rect = drawHead(ctx, head({ verdict: { text }, counter: { value: "23.4", unit: "s" } }), tile.geometry);
          expect(rect.height, at).toBeGreaterThan(0);
          expect(rect.y, `${at} ${text}`).toBeGreaterThanOrEqual(nameBottom);
          expect(rect.y + rect.height, `${at} ${text}`).toBeLessThanOrEqual(top);
          expect(rect.x, at).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("keeps a tall tile's picture whole and draws any other smaller under a strip", () => {
    expect(splitTile(540, 1080)).toMatchObject({ strip: false, picture: { x: 0, y: 0, width: 540, height: 1080 } });
    const square = splitTile(540, 540);
    expect(square.strip).toBe(true);
    expect(square.picture).toEqual({ x: 75, y: 131, width: 390, height: 390 });
    const wide = splitTile(1080, 540);
    expect(wide.picture.width / wide.picture.height).toBeCloseTo(2, 9);
    expect(wide.picture.x + wide.picture.width / 2).toBeCloseTo(540, 9);
  });

  it("says each arena's counter and verdict, and the race's hook once, in the composed frame's own block", () => {
    const run = head({ hook: "Which one gets out?", sub: "two seeds", counter: { value: "7", unit: "/ 7", label: "rings" }, reserve: "0" });
    expect(splitTileHead(run)).toMatchObject({ hook: "", sub: "", counter: { value: "7", unit: "/ 7", label: "rings" } });
    expect(splitTileHead(head({ sub: "Ring breaker" })).sub).toBe("Ring breaker"); // (with no hook the quiet line stays with its arena)
    expect(splitTileHead(head({ verdict: { text: "Escaped." } })).verdict).toEqual({ text: "Escaped." });
    expect(splitStageHead(run)).toMatchObject({ hook: "Which one gets out?", sub: "two seeds", counter: null, verdict: null });
    expect(splitStageHead(head({ counter: { value: "7" } }))).toBeNull();
    expect(splitStageHead(null)).toBeNull();
  });

  it("holds a grid's race banner off the words of the row under it", () => {
    const side = 450;
    const tile = splitTile(side / 2, side / 2);
    const bannerBottom = (bannerAnchor("grid", 4) - SPLIT_BANNER_RISE) * side + 1.15 * 0.05 * side;
    const ctx = fakeCanvas(225, 225).ctx as unknown as CanvasRenderingContext2D;
    const rect = drawHead(ctx, head({ counter: { value: "7", unit: "/ 7", label: "rings" } }), tile.geometry);
    expect(side / 2 + rect.y).toBeGreaterThanOrEqual(bannerBottom);
  });

  it("is what the stage draws: every arena's published block in its tile, and the hook published as the stage's own", () => {
    const stage = read("src/components/simulator/splitScreenCanvas.tsx");
    expect(stage).toMatch(/const head = publishedHead\(r\.canvas\);/);
    expect(stage).toMatch(/drawHead\(ctx, own, tile\.geometry\)/);
    expect(stage).toMatch(/publishHead\(canvas, stageHead\)/);
    // the times of its names and its banner carry the head blocks' decimal mark
    expect(stage).toMatch(/const secondsOf = \(ms: number\) => localDecimals\(formatRaceSeconds\(ms\), locale\);/);
    expect(stage.match(/text\.seconds\(secondsOf\(/g)).toHaveLength(2);
  });
});

describe("the background round the live stage's smaller picture", () => {
  it("is painted as an export's bars are, with the picture's square where it lies, and only outside it", () => {
    const canvas = fakeCanvas(800, 450);
    const stage = headStage(800, 450, 450, 225)!;
    const grounds: unknown[][] = [];
    shrinkStage(canvas.ctx as unknown as CanvasRenderingContext2D, canvas as unknown as HTMLCanvasElement, stage.shrink, (_c, w, h, crop) => grounds.push([w, h, crop]));
    const names = canvas.ctx.calls.map((c) => c.name);
    const [, , , , , x, y, w, h] = canvas.ctx.calls.find((c) => c.name === "drawImage")!.args as number[];
    expect(y + h).toBe(450);
    expect(x + w / 2).toBeCloseTo(400, 0);
    expect(canvas.ctx.calls.find((c) => c.name === "clip")!.args).toEqual(["evenodd"]);
    expect(canvas.ctx.calls.filter((c) => c.name === "rect").map((c) => c.args)).toEqual([[0, 0, 800, 450], [x, y, w, h]]);
    expect(names.indexOf("clip")).toBeGreaterThan(names.indexOf("drawImage"));
    expect(grounds).toEqual([[800, 450, shrunkCrop(800, 450, x, y, stage.shrink)]]);
    // the crop is the export's own words for it: the centred square of the source and where it lands
    const crop = shrunkCrop(800, 450, 0, 0, 1);
    expect(crop).toEqual({ sx: 175, sy: 0, side: 450, dx: 175, dy: 0, dw: 450, dh: 450, sourceWidth: 800, sourceHeight: 450 });
  });

  it("is the painter of the export on the single canvas too, never one flat colour", () => {
    const canvas = read("src/components/simulator/Canvas.tsx");
    expect(canvas).toMatch(/shrinkStage\(ctx, canvas, stage\.shrink, paintGround\)/);
    expect(canvas).toMatch(/paintBackground: paintGround,/);
  });
});
