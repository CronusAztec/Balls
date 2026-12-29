/*
 * --- plate-redesign --- The live stage's strip for the head block (lib/recording/headBlock.ts `headStage()`): the finished
 * picture is drawn again a little smaller, held at the middle of its bottom edge, and what that frees above it and at its
 * sides is the page's background, painted as an export paints its bars: a gradient runs on through them and a picture's
 * edges are its own blurred copy. A flat colour there left a dark band over every other ground.
 */
import type { RecordingCrop } from "@/lib/recording/recorder";

/** Paints a whole frame's background with the canvas' picture lying at `crop` (`BackgroundPainter.paintExport()`). */
export type GroundPainter = (ctx: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop) => void;

/** Where the centred square of a `sw` × `sh` picture lands when all of it is drawn at (`x`, `y`), `scale` times its size. */
export function shrunkCrop(sw: number, sh: number, x: number, y: number, scale: number): RecordingCrop {
  const side = Math.min(sw, sh);
  const sx = (sw - side) / 2;
  const sy = (sh - side) / 2;
  return { sx, sy, side, dx: x + sx * scale, dy: y + sy * scale, dw: side * scale, dh: side * scale, sourceWidth: sw, sourceHeight: sh };
}

/** Where in a picture `width` wide the point lies that the stage shows at `x`, once the picture is drawn `shrink` times its size at the middle. */
export function unshrunkX(x: number, width: number, shrink: number): number {
  return shrink > 0 ? width / 2 + (x - width / 2) / shrink : x;
}

/** The background of a `width` × `height` frame everywhere but in the rectangle where its picture lies. */
export function paintAround(ctx: CanvasRenderingContext2D, width: number, height: number, hole: { x: number; y: number; width: number; height: number }, crop: RecordingCrop, ground: GroundPainter): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.rect(hole.x, hole.y, hole.width, hole.height);
  ctx.clip("evenodd");
  ground(ctx, width, height, crop);
  ctx.restore();
}

/** Draws the canvas' own finished picture `shrink` times its size and the background around it. */
export function shrinkStage(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, shrink: number, ground: GroundPainter): void {
  const w = Math.round(canvas.width * shrink);
  const h = Math.round(canvas.height * shrink);
  const x = Math.round((canvas.width - w) / 2);
  const y = canvas.height - h;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, x, y, w, h);
  paintAround(ctx, canvas.width, canvas.height, { x, y, width: w, height: h }, shrunkCrop(canvas.width, canvas.height, x, y, shrink), ground);
  ctx.restore();
}
