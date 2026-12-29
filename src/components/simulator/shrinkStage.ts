/*
 * --- plate-redesign --- The live stage's strip for the head block (lib/recording/headBlock.ts `headStage()`): the finished
 * picture is drawn again a little smaller, held at the middle of its bottom edge, and what that frees above it and at its
 * sides is the page's background, painted as an export paints its bars: a gradient runs on through them and a picture's
 * edges are its own blurred copy. A flat colour there left a dark band over every other ground.
 */
import type { RecordingCrop } from "@/lib/recording/recorder";
import type { LiveHud } from "@/lib/watermark/liveLayout";

/** Paints a whole frame's background with the canvas' picture lying at `crop` (`BackgroundPainter.paintExport()`). */
export type GroundPainter = (ctx: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop) => void;

/**
 * The CSS background of the stage's frame round the canvas, as an export's bars have it (`paintExport()`): a gradient lies over
 * the picture alone, so the bar above it is its first colour and the one below its last. Any other ground is one colour here.
 */
export function frameGround(type: string, colors: readonly string[]): string {
  const [first = "#000", last = first] = colors;
  return type === "gradient" ? `linear-gradient(${first} 50%, ${last} 50%)` : first;
}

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

/** Moves what a frame reported of its words (canvas px, as drawn at full size) to where the smaller picture shows them: the watermark's badge keeps clear of them there. */
export function shrinkHud(hud: LiveHud, width: number, height: number, shrink: number): void {
  if (!(shrink > 0) || shrink === 1) return;
  const x = (width * (1 - shrink)) / 2;
  const y = height * (1 - shrink);
  for (let i = 0; i < 4 * hud.count; i += 4) {
    hud.blocks[i] = x + hud.blocks[i] * shrink;
    hud.blocks[i + 1] = y + hud.blocks[i + 1] * shrink;
    hud.blocks[i + 2] *= shrink;
    hud.blocks[i + 3] *= shrink;
  }
  hud.top = y + hud.top * shrink; // (no band stays none: it is infinite)
  hud.bottom = y + hud.bottom * shrink;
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
