import type { ClipMeasurer } from "@/lib/recording/clipText";
import { HEAD, counterReserve, headLayout, headPlace, type HeadContent, type HeadCounter } from "@/lib/recording/headBlock";

/*
 * --- plate-redesign --- How a hook sits in the head block beside a mode's widest counter: the one measurer and the one fit
 * of the house tests (tests/clipHooks.test.ts for every mode's default hook, tests/houseMusic.test.ts and
 * tests/houseLoops.test.ts for their modes' labels). No test of its own: the fit on a 1080 x 1920 frame, measured with the
 * faces' advances, so a hook or a label that grows too long for its row fails where it is written.
 */

/**
 * A measurer with the faces' advances: the clip face (Archivo at 62 % width, weight 600) sets the hooks at 0.28 to 0.36 em
 * a glyph, measured in Chromium over the three locales (the widest: "One ball becomes how many?", 0.362 em); 0.38 leaves a
 * margin. Its figures are 0.41 em (a 132 px numeral: 54.6 px). The text face (Archivo, the label) is taken at 0.52 em.
 */
export function hookFaces(): ClipMeasurer {
  return {
    font: "",
    measureText(text: string) {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10);
      const clip = this.font.includes("Archivo Clip");
      let em = 0;
      for (const ch of text) em += /\d/.test(ch) ? 0.415 : clip ? 0.38 : 0.52;
      return { width: em * size } as TextMetrics;
    },
  };
}

/** The most characters a line of a hook may have. */
export const HOOK_LINE_MAX = 22;
/** The smallest size a default hook is set at: two lines at 96 px. */
export const HOOK_SIZE_MIN = HEAD.hookTwo;

/** The fit of `hook` beside `counter` in a portrait clip's head block: its lines, its size, and the share of the block it has. */
export function hookFit(hook: string, counter: HeadCounter): { lines: string[]; size: number; share: number } {
  const g = headPlace(1080, 1920).geometry;
  const head: HeadContent = { hook, sub: "", counter, reserve: counterReserve(counter), note: "", verdict: null };
  const lay = headLayout(hookFaces(), head, g);
  return { lines: lay.lines, size: lay.size, share: lay.leftWidth / (g.x1 - g.x0) };
}
