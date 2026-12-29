/*
 * --- plate-redesign --- Which runs the studio warns about flashing lights for: the state line's sentence beside the stage
 * (Simulator.tsx), before the run starts and while it plays. Pure: no DOM, no React, tested in tests/flashNotice.test.ts.
 *
 * Four modes flash in their finale or on a hit, and their renderers can draw a "Flashing lights" notice into the clip:
 * String Battle, Territory, the Maze and Power Layers. The clip's own notice is a setting (a String Battle opened from the
 * site has it off), the flashes are not: so the studio's sentence asks for the mode alone. Twelve more light up the whole
 * frame, or all of their arena, for a moment (a corner hit in Box, a chord in the Pendulum Wave, a super in Fight League):
 * their clips carry no notice, and the studio says it for them too. In the house look nothing flashes (lib/clipLook.ts), so
 * a run that is drawn in it carries no sentence.
 */

import { houseLookDraws, isHouseLook } from "@/lib/clipLook";

/** The modes whose renderer can draw the "Flashing lights" notice into the clip. */
export const CLIP_NOTICE_MODES: readonly string[] = ["stringBattle", "territory", "maze", "powerLayers"];
/** The modes that light up the whole frame or their whole arena for a moment, and draw no notice of their own. */
export const FRAME_FLASH_MODES: readonly string[] = [
  "box", "pendulum", "polyrhythm", "doublePendulum", "beatDrop", "illusion", "collide", "starChords", "fightLeague", "mergeRing", "paint", "perfectFit",
];
/** The modes whose picture can flash, by the engine's mode names. */
export const FLASHING_MODES: readonly string[] = [...CLIP_NOTICE_MODES, ...FRAME_FLASH_MODES];

/** Whether the run these settings play can flash. */
export function runCanFlash(settings: { mode: string; themeId?: string | null }): boolean {
  return FLASHING_MODES.includes(settings.mode) && !(isHouseLook(settings) && houseLookDraws(settings.mode));
}
