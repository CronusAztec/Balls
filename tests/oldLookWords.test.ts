/*
 * --- plate-redesign --- The small words of the looks other than Plate: the flashing-lights badge (String Battle, Territory,
 * Maze), Glass Smash's stage banner and Power Layers' verdict, in faces a phone can show.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clipFont, textFont, verdictWords } from "@/components/simulator/clipType";
import { StringBattleLayer } from "@/components/simulator/stringBattleRenderer";
import { TerritoryLayer } from "@/components/simulator/territoryRenderer";
import { MazeLayer } from "@/components/simulator/mazeRenderer";
import { fakeCanvas } from "./fakeCanvas";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("the old looks' small words", () => {
  const L = { badgeTop: "MIGAJĄCE", badgeBottom: "ŚWIATŁA" };
  it("sets the flashing-lights badge in the text face at its normal width, large enough for a phone", () => {
    for (const Layer of [StringBattleLayer, TerritoryLayer, MazeLayer]) {
      const canvas = fakeCanvas(390, 390);
      const fonts: Record<string, string> = {};
      const fill = canvas.ctx.fillText as (...a: unknown[]) => void;
      canvas.ctx.fillText = (...a: unknown[]) => {
        fonts[String(a[0])] = canvas.ctx.font;
        fill(...a);
      };
      const badge = (Layer.prototype as unknown as { drawBadge: (...a: unknown[]) => void }).drawBadge;
      badge.call(Object.assign(Object.create(Layer.prototype), { family: "sans-serif", fonts: new Map() }), canvas.ctx, 10, 10, 390, L, false, () => 1e6);
      canvas.ctx.font = textFont(0.018 * 390, 600);
      expect(fonts[L.badgeTop], Layer.name).toBe(canvas.ctx.font);
      canvas.ctx.font = textFont(0.85 * 0.018 * 390, 600);
      expect(fonts[L.badgeBottom], Layer.name).toMatch(/^600 (5\.97|5\.96\d*)px "Archivo"/);
    }
  });

  it("says Glass Smash's stage in the clip's face and Power Layers' verdict without shouting", () => {
    expect(clipFont(20, 600)).not.toBe(textFont(20, 900));
    expect(read("src/components/simulator/glassRenderer.ts")).toMatch(/opts\.stageLabel\(view\.bannerStage \+ 1\);[^]{0,200}ctx\.font = clipFont\(fs, 600\);/);
    expect(read("src/components/simulator/Canvas.tsx")).toContain("bigBanner(verdictWords(PL.freedom, L.locale)");
    expect([["FREEDOM!", "en"], ["WOLNOŚĆ!", "pl"], ["¡LIBERTAD!", "es"]].map(([text, locale]) => verdictWords(text, locale))).toEqual(["Freedom.", "Wolność.", "Libertad."]);
  });
});
