/*
 * --- plate-redesign --- Where a mode's field stands in the square in the house look (lib/clipLook.ts). Some fields are
 * laid out small or off the middle because the old looks kept room round them for a title, a badge or a scoreboard box. In
 * the look the head block has those words, so the field is drawn larger, or moved to the words' own left margin beside its
 * ruled list. Draw only: the world is the engine's, at its own size and place.
 *
 * A view is one scale and one move (`HouseView`: a world point p is drawn at k * p + (x, y)). `openHouseView()` puts it on
 * the context for the rest of the world pass and thins the open frame's two weights by its scale, so a line is still the
 * look's 8 px and a hairline its 3 px on the picture; `closeHouseView()` gives the weights back to the words over it.
 */
import { CLIP_UNIT } from "@/lib/clipLook";
import { houseFrame } from "./ringHouseRenderer";

export interface HouseView {
  k: number;
  x: number;
  y: number;
}

/** The head block's margin at 1080: the hook starts and the counter ends this far from the square's sides. */
export const HOUSE_MARGIN = 64;
/** That margin (px) in a square of `side` px. */
export function houseMargin(side: number): number {
  return (HOUSE_MARGIN * side) / CLIP_UNIT;
}
/** The most a field is enlarged. */
export const HOUSE_VIEW_MAX = 1.3;
/**
 * The maze (shares of the square's side): the band its chute, its walls and its exit's mark stand in (over the
 * watermark's corner), the room of the list beside it and the gap between the two.
 */
export const HOUSE_VIEW_MAZE = { top: 0.02, bottom: 0.905, list: 0.24, gap: 0.035 } as const;

/** The most runners the maze's list names (mazeHouseRenderer.ts `MAZE_HOUSE_LIST.listed`). */
const HOUSE_VIEW_LISTED = 12;

/** A square of side `side`: its left and its top edge. */
interface Square {
  left: number;
  top: number;
  side: number;
}

/** A round field: enlarged about its middle until it is as wide as the words over it are set (null: it is that wide already). */
export function houseRingView(cx: number, cy: number, radius: number, side: number, line: number): HouseView | null {
  const room = side / 2 - houseMargin(side) - line;
  if (!(radius > 0) || !(room > 0)) return null;
  const k = Math.min(HOUSE_VIEW_MAX, room / radius);
  return k > 1.02 ? { k, x: cx - k * cx, y: cy - k * cy } : null;
}

/** Multiply's meter round its ring reaches this far past it (a share of the ring's radius): it is the field's width there. */
const HOUSE_VIEW_METER = 0.045;

/** The modes of one ring or of a nest of them: the outermost of `radii`, the rings at rest (a pulse does not move the view), as wide as the words. */
export function houseRingsView(radii: readonly number[], cx: number, cy: number, side: number, line: number, metered = false): HouseView | null {
  let outer = 0;
  for (const r of radii) if (r > outer) outer = r;
  return houseRingView(cx, cy, outer * (metered ? 1 + HOUSE_VIEW_METER : 1), side, line);
}

/**
 * The maze: with a list (`listed`) at the left margin, the list from there to the right margin; alone in the middle. As
 * tall as the square lets it be. Null where the field has no room to spare: it stays as it is.
 */
export function houseMazeView(f: { left: number; top: number; width: number; height: number; cell: number }, s: Square, listed: boolean): HouseView | null {
  const V = HOUSE_VIEW_MAZE;
  const margin = houseMargin(s.side);
  const mark = 0.4 * f.cell;
  const tall = f.height + f.cell + mark;
  const wide = s.side - 2 * margin - (listed ? (V.list + V.gap) * s.side : 0);
  if (!(tall > 0) || !(f.width > 0)) return null;
  const k = Math.min(HOUSE_VIEW_MAX, ((V.bottom - V.top) * s.side) / tall, wide / f.width);
  if (!(k >= 1)) return null;
  const left = listed ? s.left + margin : s.left + (s.side - k * f.width) / 2;
  return { k, x: left - k * f.left, y: s.top + V.bottom * s.side - k * (f.top + f.height + mark) };
}

/** What the canvas asks of the engine for a field's view. */
interface FieldEngine {
  isStringBattleMode(): boolean;
  isMazeMode(): boolean;
  isStarChordsMode(): boolean;
  isDrawingMachineMode(): boolean;
  isVortexMode(): boolean;
  getVortexView(): { field: { cx: number; cy: number; rim: number }; funnel: { view: string } };
  getStarChordsView(): { field: { cx: number; cy: number; radius: number } };
  getDrawingMachineView(): { machine: string; cx: number; cy: number; innerOrbit: number; outerOrbit: number };
  getStringBattleView(): { circle: unknown; cx: number; cy: number; radius: number };
  getMazeView(): { count: number; field: { left: number; top: number; width: number; height: number; cell: number } };
}

/** The view of the run's field on a canvas of `width` x `height`: String Battle's web and neon ring, the Maze, Chord Stars' circle, the Drawing Machines' orbits, the Sound Vortex from above; null for every other mode. */
export function houseFieldView(engine: FieldEngine, width: number, height: number, line: number): HouseView | null {
  const side = Math.min(width, height);
  if (engine.isStringBattleMode()) {
    const view = engine.getStringBattleView();
    return view.circle ? null : houseRingView(view.cx, view.cy, view.radius, side, line); // (the circle style keeps its own room round the ring)
  }
  if (engine.isMazeMode()) {
    const view = engine.getMazeView();
    return houseMazeView(view.field, { left: (width - side) / 2, top: (height - side) / 2, side }, view.count >= 2 && view.count <= HOUSE_VIEW_LISTED);
  }
  if (engine.isStarChordsMode()) {
    const f = engine.getStarChordsView().field;
    return houseRingView(f.cx, f.cy, f.radius, side, line);
  }
  if (engine.isDrawingMachineMode()) {
    const view = engine.getDrawingMachineView();
    return view.machine === "orbits" ? houseRingView(view.cx, view.cy, Math.max(view.innerOrbit, view.outerOrbit), side, line) : null; // (the harmonograph's paper is nearly that wide, and its rod hangs from the corner)
  }
  if (engine.isVortexMode()) {
    // (the funnel's rim is laid out wider than the words: drawn a step smaller, so its sides stand under theirs)
    const { field: f, funnel } = engine.getVortexView();
    const k = (side / 2 - houseMargin(side) - line) / f.rim;
    return funnel.view !== "perspective" && k > 0 && k < 1 ? { k, x: f.cx - k * f.cx, y: f.cy - k * f.cy } : null;
  }
  return null;
}

let now: HouseView | null = null;
let thinned = 1;

/** Puts `view` on the context for the rest of the world pass (null: the world as it is). Only while the look is open. */
export function openHouseView(ctx: CanvasRenderingContext2D, view: HouseView | null): void {
  closeHouseView();
  const h = houseFrame();
  now = h ? view : null;
  if (!h || !now) return;
  ctx.translate(now.x, now.y);
  ctx.scale(now.k, now.k);
  h.line /= now.k;
  h.hair /= now.k;
  thinned = now.k;
}

/** The end of the world pass: the frame's weights are the picture's again (the context's own `restore()` takes the scale off). */
export function closeHouseView(): void {
  const h = houseFrame();
  if (h && thinned !== 1) {
    h.line *= thinned;
    h.hair *= thinned;
  }
  thinned = 1;
}

/** The view of the frame being drawn, for words that stand beside the field (null: the world as it is). */
export function houseViewNow(): HouseView | null {
  return houseFrame() ? now : null;
}
