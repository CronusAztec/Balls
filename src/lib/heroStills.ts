import type { ModeId } from "@/lib/physics/types";
import table from "@/content/heroStills.json";

/*
 * --- plate-redesign --- The still pictures of the home page's hero (components/site/LivePreview.tsx): the first frame of each of
 * its four runs, public/home/hero-<mode>.webp, drawn by the preview's own code and stamped with the free watermark by the live
 * canvas's own pass, so the badge does not come in with the canvas. The picture holds the frame without its words; the page sets
 * the hook and the count over it in its own language, as the clip's head block sets them on that frame. Pictures and table come
 * from scripts/generate-hero-stills.mjs (tests/heroStills.test.ts holds the table to the engine and the messages). Read on the
 * server (Hero.tsx), so the page carries its own language's lines alone. A light module: no settings and no engine.
 */

export type HeroMode = Extract<ModeId, "classic" | "multiply" | "drop" | "grow">;

/** The words over a still: the count's numeral and unit, and the hook's lines at their size (units of the frame's width / 1080). */
export interface HeroStillWords {
  value: string;
  unit: string;
  size: number;
  lines: readonly string[];
}

/** The words of `mode`'s still under `hook`; a hook the table does not hold is set as one the block breaks (two even lines at 96). */
export function heroStillWords(mode: HeroMode, hook: string): HeroStillWords {
  const hooks: Readonly<Record<string, { size: number; lines: string[] }>> = table.hooks;
  return { ...table.counts[mode], ...(hooks[hook] ?? { size: 96, lines: [hook] }) };
}

/** The picture's width: a phone's plate on a 2x screen (358 px; a tablet's is 296 px). Its height is 16 to 9 of it. */
export const HERO_STILL_SIZE = 720;
/** The most one picture may weigh. */
export const HERO_STILL_MAX_BYTES = 24 * 1024;

export const heroStillPath = (mode: HeroMode): string => `/home/hero-${mode}.webp`;
