import type { SimulatorSettings } from "@/lib/settings";

/*
 * --- lab-stage-name --- (round four M3.3) The Mode Lab game the studio plays, by its own words: the stage strip and the canvas's
 * label say "Last One In" and its one-liner, not "Mode Lab", and Make me a clip makes a clip of that game (--- round four M3-R4 ---
 * and the made clip's announcement and the studio's Mode block name it too). A game of the catalog (`blp=`) is the one the page
 * plays while no Blueprint of a link (`bls=`, the spec of a stranger: its name is its author's) is on. Pure: no catalog import (only Mode Lab's own files import lib/blueprint), the game's words are the page's messages
 * (`Blueprints.<id>.name` and `.description`, in en, pl and es) and the caller asks whether they are there.
 */

/** What the studio reads of the page's settings to name the game it plays. */
export type LabGameSettings = Pick<SimulatorSettings, "mode" | "blPreset" | "blSpec">;

/** The catalog game the page plays (its `blPreset`), or null: another mode, or a Blueprint of a link. */
export function labGameOf(s: LabGameSettings): string | null {
  return s.mode === "blueprint" && !s.blSpec && s.blPreset ? s.blPreset : null;
}

/** The messages of the game the page plays (`Blueprints.<id>`), or null (`labGameOf`). The caller checks they are there. */
export function labGameKey(s: LabGameSettings): string | null {
  const game = labGameOf(s);
  return game === null ? null : `Blueprints.${game}`;
}

/**
 * The game's messages (`labGameKey`) when `has` finds both its `.name` and its `.description` (the page's next-intl `t.has`), else
 * null. (--- round four M3-R4 --- the one test of whether the studio names a game: the stage strip, the made-clip status and the
 * Mode block's title ask it, so all three say "Last One In" together, or all keep their own words.)
 */
export function labGameWordsKey(s: LabGameSettings, has: (key: string) => boolean): string | null {
  const game = labGameKey(s);
  return game !== null && has(`${game}.name`) && has(`${game}.description`) ? game : null;
}

/**
 * The messages the stage names `s` by, `.name` and `.description` under them: the game's (`labGameWordsKey`), else the mode's
 * (`Modes.<mode>`), as before.
 */
export function stageWordsKey(s: LabGameSettings, has: (key: string) => boolean): string {
  return labGameWordsKey(s, has) ?? `Modes.${s.mode}`;
}
// --- end lab-stage-name ---
