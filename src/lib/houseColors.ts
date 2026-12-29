/*
 * --- plate-redesign --- The colours of a run in the house look when nobody chose them. Pure: no DOM, no React, tested in
 * tests/houseColors.test.ts.
 *
 * The theme's card writes its whole patch (lib/themes.ts `applyTheme()`): the ground, the ring, the line, the balls and the
 * trail. A link may name the theme and nothing else (`theme=plate`). Its settings then hold the link base's colours: a white
 * ball, rainbow rings, a mode's own ground (Perfect Fit's indigo page, Brick Smash's paper). The link base does not move, an
 * old link plays as it did, so the clip decides at the frame which of these colours a visitor chose:
 *  - a colour that is not the link base's own is a choice, and it is drawn;
 *  - a colour that is the link base's own is the look's, unless the look was put on by its card: two of the four colours
 *    the card writes and a hand seldom does (the ring, the line, the ground, the trail) are there already. Then every colour
 *    is as the visitor left it, a white ball too.
 * The balls' colours count for no evidence, as the clip itself hands the engine the look's (Canvas.tsx).
 */
import { HOUSE_THEME_ID } from "@/lib/clipLook";
import { isModeId, type ModeId } from "@/lib/physics/types";
import { defaultSettings } from "@/lib/settings";
import { normalizeHexColor, themeById, type BackgroundType } from "@/lib/themes";

/** The colours of a run as the settings hold them. */
export interface RunColors {
  circleColor: string;
  rainbowWalls: boolean;
  lineColor: string;
  rainbowLines: boolean;
  backgroundType: BackgroundType;
  backgroundColors: readonly string[];
  trailColors: readonly string[];
}

/** The colours of a set of settings with its two ball colours: the link base's of a mode, and the look's own. */
export interface RunBase extends RunColors {
  ballColor: string;
  ballColor2: string;
}

/** The look's own colours: its card's (lib/themes.ts `THEMES`). */
export const HOUSE_COLORS: RunBase = (() => {
  const theme = themeById(HOUSE_THEME_ID)!;
  return { circleColor: theme.circleColor, rainbowWalls: false, lineColor: theme.lineColor, rainbowLines: false, backgroundType: theme.background.type, backgroundColors: theme.background.colors, trailColors: theme.trailColors, ballColor: theme.ballColor, ballColor2: theme.ballColor2 };
})();

const same = (a: string | undefined, b: string | undefined) => a !== undefined && b !== undefined && normalizeHexColor(a) === normalizeHexColor(b);
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((color, i) => same(color, b[i]));
const sameGround = (a: RunColors, b: RunColors) => a.backgroundType === b.backgroundType && sameList(a.backgroundColors, b.backgroundColors);

/** Whether the look was put on by its card: two of the ring, the line, the ground and the trail are the look's own. */
export function houseColorsPicked(run: RunColors): boolean {
  let found = 0;
  if (same(run.circleColor, HOUSE_COLORS.circleColor)) found++;
  if (same(run.lineColor, HOUSE_COLORS.lineColor)) found++;
  if (sameList(run.backgroundColors, HOUSE_COLORS.backgroundColors)) found++; // (whatever stands on it: a picture of the visitor's keeps the card's ground under it)
  if (sameList(run.trailColors, HOUSE_COLORS.trailColors)) found++;
  return found >= 2;
}

/**
 * The colours a run in the house look is drawn with: `run` itself when its card put the look on, else `run` with the look's
 * own wherever it holds `base`'s (the link base of its mode). `run` is returned as it is, the same object, when nothing changes.
 */
export function houseRunColors(run: RunColors, base: RunColors): RunColors {
  if (houseColorsPicked(run)) return run;
  const ring = run.rainbowWalls === base.rainbowWalls && same(run.circleColor, base.circleColor);
  const line = run.rainbowLines === base.rainbowLines && same(run.lineColor, base.lineColor);
  const ground = sameGround(run, base);
  const trail = sameList(run.trailColors, base.trailColors);
  if (!ring && !line && !ground && !trail) return run;
  return {
    circleColor: ring ? HOUSE_COLORS.circleColor : run.circleColor,
    // (a chosen ring colour under the link base's rainbow was a choice that never showed: the look has no hue circle)
    rainbowWalls: ring ? false : run.rainbowWalls && same(run.circleColor, base.circleColor),
    lineColor: line ? HOUSE_COLORS.lineColor : run.lineColor,
    rainbowLines: line ? false : run.rainbowLines,
    backgroundType: ground ? HOUSE_COLORS.backgroundType : run.backgroundType,
    backgroundColors: ground ? HOUSE_COLORS.backgroundColors : run.backgroundColors,
    trailColors: trail ? HOUSE_COLORS.trailColors : run.trailColors,
  };
}

/** The look's own ball colour for the first (0) or the second (1) ball while it holds the link base's, else null: it was chosen. */
export function houseBallColor(run: RunColors, color: string | undefined, base: RunBase, which: 0 | 1): string | null {
  if (houseColorsPicked(run)) return null;
  const [mine, own] = which ? [base.ballColor2, HOUSE_COLORS.ballColor2] : [base.ballColor, HOUSE_COLORS.ballColor];
  return same(color, mine) && !same(mine, own) ? own : null;
}

const bases = new Map<ModeId, RunBase>();

/** The link base's colours of `mode` (lib/settings.ts `defaultSettings()`), or null for a name that is no mode. */
export function linkBaseColors(mode: string | null | undefined): RunBase | null {
  if (!isModeId(mode)) return null;
  let base = bases.get(mode);
  if (!base) {
    const s = defaultSettings(mode);
    bases.set(mode, (base = { circleColor: s.circleColor, rainbowWalls: s.rainbowWalls, lineColor: s.lineColor, rainbowLines: s.rainbowLines, backgroundType: s.backgroundType, backgroundColors: s.backgroundColors, trailColors: s.trailColors, ballColor: s.ballColor, ballColor2: s.ballColor2 }));
  }
  return base;
}
