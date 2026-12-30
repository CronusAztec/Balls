import type { FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { drawFighterStill } from "./houseBodies";

/*
 * --- fight-panel --- The pictures of the fighters in the studio's panel: `drawFighterStill()` once per fighter, size and side, kept
 * as a PNG data address. The panel shows a still, never a frame of a run, so no canvas of its own stands on the page (the canvases
 * there play or record a simulation and carry the mark). A changed custom fighter is a new row and gets a new picture.
 */

const pictures = new WeakMap<FlFighterRow, Map<string, string>>();

/** The picture of `row`, `px` device pixels square (`flip`: mirrored, its weapon to the left), as a CSS image; "none" without a canvas. */
export function fighterPicture(row: FlFighterRow, px: number, flip: boolean): string {
  let own = pictures.get(row);
  if (!own) pictures.set(row, (own = new Map()));
  const key = `${px}${flip ? "f" : ""}`;
  const kept = own.get(key);
  if (kept) return kept;
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "none";
  if (flip) ctx.setTransform(-1, 0, 0, 1, px, 0);
  drawFighterStill(ctx, row, px);
  const image = `url(${canvas.toDataURL("image/png")})`;
  own.set(key, image);
  return image;
}
