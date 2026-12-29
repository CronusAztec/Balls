import { afterEach, describe, expect, it } from "vitest";
import { drawUncapHud, type UncapLabels } from "@/components/simulator/uncapRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { CLIP } from "@/lib/clipLook";
import { beginHead, emptyHead, endHead } from "@/lib/recording/headBlock";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas } from "./fakeCanvas";

/*
 * --- plate-redesign --- The speed readout and the overflow line of a run past its sliders (uncapRenderer.ts) in the house look:
 * plain words in the shared type, no badge, no sign, no capitals. Every other look keeps its badges.
 */

afterEach(() => endHouse());

const wordsOf = (m: typeof en): UncapLabels => {
  const block = (m as unknown as { Uncap: { canvasSpeed: string; canvasOverflow: string } }).Uncap;
  return { speed: (speed) => block.canvasSpeed.replace("[speed]", speed), overflow: (count) => block.canvasOverflow.replace("[count]", count) };
};

function run(labels: UncapLabels, speed = 183) {
  const { ctx } = fakeCanvas(1080, 1080);
  const drawn: { text: string; fill: unknown; font: unknown }[] = [];
  const fillText = ctx.fillText as (...args: unknown[]) => unknown;
  ctx.fillText = (...args: unknown[]) => {
    drawn.push({ text: String(args[0]), fill: ctx.fillStyle, font: ctx.font });
    return fillText(...args);
  };
  drawUncapHud(ctx as unknown as CanvasRenderingContext2D, { speed, bounce: 1, rescued: 3, show: true }, labels, 0, 0, 1080);
  return { ctx, drawn };
}

describe("the readouts of a run past its sliders", () => {
  it("are plain words in the house look, in all three languages", () => {
    for (const [locale, m] of [["en", en], ["pl", pl], ["es", es]] as const) {
      beginHouse(1080, CLIP.bone, CLIP.ground, 5000);
      const { ctx, drawn } = run(wordsOf(m as typeof en));
      expect(drawn.length, locale).toBe(2);
      expect(drawn[1], locale).toMatchObject({ text: "183 px/s", fill: CLIP.dim });
      expect(drawn[0].fill, locale).toBe(CLIP.vermilion);
      for (const d of drawn) {
        expect(d.text, locale).not.toMatch(/\p{Extended_Pictographic}|\p{Lu}{2}/u);
        expect(d.font, locale).toMatch(/"Archivo"/);
      }
      expect(ctx.calls.filter((c) => c.name === "arc" || c.name === "stroke"), locale).toEqual([]);
      endHouse();
    }
  });

  it("stay badges in every other look", () => {
    const { ctx, drawn } = run(wordsOf(en));
    // (each on its flat plate since the clean-up of the tools over the frame: no bolt, no outline)
    expect(drawn[1]).toMatchObject({ text: "183 px/s", fill: CLIP.bone });
    expect(ctx.calls.filter((c) => c.name === "fillRect").length).toBe(2);
    expect(ctx.calls.filter((c) => c.name === "stroke").length).toBe(0);
  });

  it("writes a short speed with the frame's own decimal mark", () => {
    for (const [locale, m, said] of [["en", en, "1.87k px/s"], ["pl", pl, "1,87k px/s"], ["es", es, "1,87k px/s"]] as const) {
      beginHouse(1080, CLIP.bone, CLIP.ground, 5000);
      beginHead(emptyHead(), undefined, locale);
      const { drawn } = run(wordsOf(m as typeof en), 1870);
      endHead();
      expect(drawn[1].text, locale).toBe(said);
    }
  });
});
