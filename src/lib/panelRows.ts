import type { ModeId } from "@/lib/physics/types";
import type { SimulatorSettings } from "@/lib/settings";
import { isHouseLook } from "@/lib/clipLook"; // --- fight-panel ---

/*
 * --- dead-controls --- (round three S3.1) Which of the studio panel's shared rows a mode shows: the page-level Ball Speed,
 * Ball Size, Ball Color (with its Rainbow switch) and Gravity, and the theme cards of the starter's Make It Yours. A row
 * that changes nothing in a mode is left out of the panel, its search, the command palette and the mode page's basics;
 * its value and its link key stay (settings.ts is not touched), so every link replays as before. Pure: no React.
 *
 * Each hidden row was checked twice: the still camera (seed 7, seconds 3 and 8) shows the same picture with the value
 * changed both ways by its link key (speed 50 and 800, size 4 and 30, red and the Rainbow Ball, gravity 0 and 2000), and the
 * mode's source never reads it (its balls are the mode's own: placed by its clock, pinned, or drawn by its own layer). Ball
 * Size changes the picture in Pendulum Wave, Polyrhythms and Maze Escape, so it stays there: a smaller size shrinks the bobs
 * and the racers, and Polyrhythms' dots follow it with fewer dots or in its Arcs and Metronomes layouts (a bigger size is
 * held by the room between them).
 *
 * panelKeys.ts ballControlsOf() is the older table of two of these modes (Colour Sort, Mode Lab): the rainbow ball of
 * Simulator.tsx still reads it, and this one repeats it for them.
 */

/** The four page-level rows of the Ball group (each also in the starter's Make It Yours, gravity aside). */
export interface BallRows {
  speed: boolean;
  size: boolean;
  color: boolean;
  gravity: boolean;
}

/**
 * What besides the mode decides a row: Brick Smash's Hollow balls (`brOutline`), Fight League's Stage (`flStage`), and
 * Grow's growth law and Colour by size (`growLaw`, `growHue`: --- dead-controls --- round three, fix). --- fight-panel --- And the
 * house look (`themeId`, or `houseLook` where only that is known): Fight League's fighters wear their own colours in it.
 */
export type PanelRowSettings = Partial<Pick<SimulatorSettings, "brOutline" | "flStage" | "growLaw" | "growHue" | "themeId">> & { houseLook?: boolean };

const ALL_ROWS: BallRows = { speed: true, size: true, color: true, gravity: true };
const NO_ROWS: BallRows = { speed: false, size: false, color: false, gravity: false };
/** The bobs, dots and racers are the mode's own (their speed, colour and pull), but the page's Ball Size scales them. */
const SIZE_ONLY: BallRows = { speed: false, size: true, color: false, gravity: false };

/** The modes that leave out a row; every other mode shows all four. */
const BALL_ROWS: Readonly<Partial<Record<ModeId, BallRows>>> = {
  // --- colour-sort --- the balls' speed and size are the Colour Sort block's and their colours are the sort (as ballControlsOf())
  colourSort: { speed: false, size: false, color: false, gravity: true },
  // --- blueprint --- a Blueprint's balls are the spec's: speed, size, colour and gravity (as ballControlsOf())
  blueprint: NO_ROWS,
  // the machine's ball or marbles, the tank's water, the drawing machine's pen and planets, the falling pieces and the plate's
  // sand are drawn by the mode; the engine's ball is a placeholder there (or a marker the mode moves by its clock)
  beatMachine: NO_ROWS,
  waveTank: NO_ROWS,
  drawingMachine: NO_ROWS,
  perfectFit: NO_ROWS,
  sandPlate: NO_ROWS,
  // Brick Smash's balls keep the mode's size, speed and pull; their colour: see ballRowsOf()
  brickRebuild: NO_ROWS,
  pendulum: SIZE_ONLY,
  polyrhythm: SIZE_ONLY,
  maze: SIZE_ONLY, // (Maze Escape's own Gravity and Speed are its block's)
};

/**
 * The page-level ball rows a mode shows. `s` decides one of them: Brick Smash's balls wear the page's ball look (Ball Color,
 * the Rainbow Ball) only with its Hollow balls switched off, as its tip says; with the switch on (its default) they are
 * white with a dark rim.
 * --- dead-controls --- (round three, fix) And two of Grow's: its add and multiply laws start every ball at the Start Size
 * share of the ring, never at Ball Size, and its Colour by size paints every ball along its ramp, over Ball Color and the
 * Rainbow Ball. The still camera (seed 7, seconds 3 and 8) showed the same picture with Ball Size 4 and 24 under the add and
 * multiply laws, Colour by size on and off, and with red and the Rainbow Ball under each of the three laws with it on (the
 * start look: multiply, on); under the approach law, its bare link's, Ball Size changes the picture, and Ball Color does
 * with Colour by size off.
 */
export function ballRowsOf(mode: ModeId, s: PanelRowSettings = {}): BallRows {
  const rows = BALL_ROWS[mode] ?? ALL_ROWS;
  if (mode === "brickRebuild") return { ...rows, color: s.brOutline === false };
  if (mode === "grow") return { ...rows, size: rows.size && s.growLaw !== "add" && s.growLaw !== "multiply", color: rows.color && s.growHue !== true };
  if (mode === "fightLeague") return { ...rows, color: !(s.houseLook ?? isHouseLook(s)) }; // --- fight-panel ---
  return rows;
}

/**
 * Whether a theme changes this mode's picture, so the mode's page may name the theme among its first settings
 * (starterSettings() in src/lib/modePages.ts). Drawing Machines paints its own wooden table, or its own night
 * sky, over the whole stage, and Fight League's stage is its own unless its Stage is Theme: a theme changes nothing there.
 * --- plate-redesign --- The studio's Make It Yours shows no theme cards any more: the Visual group keeps them in every mode.
 */
export function starterThemeCards(mode: ModeId, s: PanelRowSettings = {}): boolean {
  if (mode === "drawingMachine") return false;
  if (mode === "fightLeague") return s.flStage === "theme";
  return true;
}
