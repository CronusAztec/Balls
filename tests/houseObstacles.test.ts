/*
 * --- plate-redesign --- The creator's obstacles as the house look draws them (obstacleEditorRenderer.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ObstacleEditorLayer, type ObstacleRenderOptions } from "@/components/simulator/obstacleEditorRenderer";
import { circleObstacle, segmentObstacle } from "@/lib/physics/obstacles";
import type { ObstacleField } from "@/lib/physics/obstacleEditor";
import { fakeCanvas } from "./fakeCanvas";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("the creator's obstacles in the house look", () => {
  const items = [circleObstacle(100, 100, 12), circleObstacle(200, 100, 20), segmentObstacle(100, 200, 40, 0, { thickness: 10 }), segmentObstacle(200, 200, 40, 1, { thickness: 10 })];
  const kinds = ["peg", "bumper", "blocker", "spinner"];
  const field = (hit: number) => ({ items, kinds, definitions: [], lastHitMs: items.map(() => hit), frame: { cx: 150, cy: 150, r: 150 } }) as unknown as ObstacleField;
  const options = (house: ObstacleRenderOptions["house"]): ObstacleRenderOptions => ({ wallColor: (_i, a = 1) => `rgba(1, 2, 3, ${a})`, wallThickness: 6, showWallGlow: true, gradient: false, editing: false, house });
  const draw = (hit: number, now: number, house: ObstacleRenderOptions["house"] = { color: "#e9e7e0", ground: "#0b0b0d" }) => {
    const canvas = fakeCanvas(300, 300);
    const inks = new Set<unknown>();
    for (const name of ["fill", "stroke"]) {
      const was = canvas.ctx[name] as () => void;
      canvas.ctx[name] = () => {
        inks.add(name === "fill" ? canvas.ctx.fillStyle : canvas.ctx.strokeStyle);
        was();
      };
    }
    new ObstacleEditorLayer().draw(canvas.ctx as unknown as CanvasRenderingContext2D, field(hit), now, options(house));
    return { inks: [...inks], calls: canvas.ctx.calls };
  };

  it("are flat shapes in the lines' colour: no halo, no shading and no swelling body", () => {
    const rest = draw(-1e9, 0);
    expect(rest.inks).toEqual(["#e9e7e0", "#0b0b0d"]);
    const arcs = (calls: { name: string; args: unknown[] }[]) => calls.filter((c) => c.name === "arc").map((c) => c.args[2] as number);
    // a peg and a bumper at rest are open rings inside the radius a ball bounces off
    expect(arcs(rest.calls).slice(0, 2)).toEqual([9, 20 - 9.6 / 2]);
    const struck = draw(0, 40);
    expect(struck.inks).toEqual(["#e9e7e0", "#0b0b0d"]);
    expect(Math.max(...arcs(struck.calls))).toBe(20);
    // a hit fills them for its flash
    expect(struck.calls.filter((c) => c.name === "fill").length).toBeGreaterThan(rest.calls.filter((c) => c.name === "fill").length);
  });

  it("stay as they were in every other look", () => {
    const old = draw(0, 40, null);
    expect(old.inks.some((c) => String(c).startsWith("rgba(1, 2, 3"))).toBe(true);
    expect(old.inks).not.toContain("#e9e7e0");
    expect(read("src/components/simulator/Canvas.tsx")).toContain("obstacleRender.house = houseLook ? { color: p.circleColor, ground: houseGround } : null;");
  });
});
