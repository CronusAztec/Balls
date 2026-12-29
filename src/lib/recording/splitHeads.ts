/*
 * --- plate-redesign --- The head blocks of a split-screen race (components/simulator/splitScreenCanvas.tsx). In the house
 * look an arena writes no word over its own world: its counter, its verdict and its result are in the head block it
 * publishes, and one canvas has one block. A race has two or four worlds, so each arena's block is drawn in its own tile
 * of the composed frame, above its world, by the rule every frame follows (`headPlace()`): a tall tile has the room above
 * its square, any other gets a strip on top and its world is drawn smaller under it. The hook is the race's, said once: it
 * is the block of the composed frame, which the recorder draws at export resolution. Pure: tests/splitHeads.test.ts.
 */
import { HEAD, emptyHead, headPlace, type HeadFrame, type HeadGeometry } from "./headBlock";
import { CLIP_UNIT } from "../clipLook";

export interface SplitTile {
  /** Where the tile's head block lies, in the tile's own px (its corner is 0, 0). */
  geometry: HeadGeometry;
  /** Where the arena's picture goes in the tile: all of it, or smaller under the strip (what sticks out is cut off). */
  picture: { x: number; y: number; width: number; height: number };
  /** True when the picture was made smaller under a strip. */
  strip: boolean;
}

/** The baseline in a tile's strip, above the world (units of HEAD): nearer than in a whole frame, so the arena's name has its room above two lines. */
const TILE_GAP = 20;
/** A tall tile's words against a whole frame's at its width: half a frame wide, a label at the frame's own scale is 17 px of 1080, and the tile has the room above. */
const TALL_SCALE = 1.5;
/** How far up a grid's race banner moves (a share of the square), off the strips of the row under it. */
export const SPLIT_BANNER_RISE = 0.02;

/** The place of an arena's head block and of its picture in a `width` × `height` tile. */
export function splitTile(width: number, height: number): SplitTile {
  const place = headPlace(width, height);
  if (!place.strip) return { geometry: { ...place.geometry, k: TALL_SCALE * place.geometry.k }, picture: { x: 0, y: 0, width, height }, strip: false };
  const short = Math.min(width, height);
  const scale = place.square.side / short;
  return {
    geometry: { ...place.geometry, base: ((HEAD.strip - TILE_GAP) * short) / CLIP_UNIT },
    picture: { x: place.square.x - ((width - short) / 2) * scale, y: place.square.y - ((height - short) / 2) * scale, width: width * scale, height: height * scale },
    strip: true,
  };
}

/** Where in a `width` × `height` tile's own picture the point lies that the tile shows at `x` (the picture may be smaller, under a strip). */
export function splitTileX(x: number, width: number, height: number): number {
  const { picture } = splitTile(width, height);
  return ((x - picture.x) * width) / picture.width;
}

/** The size of an arena's name in its tile: smaller in a strip, where the head block's words stand under it. */
export function splitLabelSize(width: number, height: number, strip: boolean): number {
  return strip ? Math.max(8, 0.052 * Math.min(width, height)) : Math.max(10, Math.min(26, 0.07 * Math.min(width, height)));
}

/** An arena's head block as its tile draws it: its counter, its verdict and its result; the quiet line stays where the race has no hook. */
export function splitTileHead(head: HeadFrame): HeadFrame {
  return { ...head, hook: "", hookAlpha: 1, sub: head.hook ? "" : head.sub };
}

/** The composed frame's own head block: the race's hook and the line over it, from the first arena. Null where no hook is shown. */
export function splitStageHead(first: HeadFrame | null): HeadFrame | null {
  if (!first?.hook) return null;
  return { ...emptyHead(), hook: first.hook, hookAlpha: first.hookAlpha, sub: first.sub, ink: first.ink, locale: first.locale };
}
