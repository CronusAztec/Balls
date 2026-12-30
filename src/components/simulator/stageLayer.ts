/*
 * --- plate-redesign --- The layer over the stage's frame: a canvas of its own that shows what the clip has and the stage's
 * canvas has not, so the frame looks like the clip before, during and after a recording. The recorder copies the stage's
 * canvas pixel by pixel, so nothing that is only the page's view may be drawn into it while a clip is recorded.
 *  - Round the picture it paints the ground an export has in its bars (`BackgroundPainter.paintExport()`: a gradient's end
 *    colours, a picture's blurred copy, a mode's own stage).
 *  - In a frame with the bar for it (9:16) it carries the house look's head block there, at the clip's size
 *    (lib/recording/headBlock.ts `headPlace()`); the stage's picture is not touched.
 *  - Where the stage draws its picture smaller under a strip for the block (`headStage()`: a frame without that bar, the
 *    open sheet's cropped square), it shows that same view while the recorder reads the canvas at full size.
 * It has no words for a screen reader, takes no pointer, and never carries the watermark: that stays in the canvas' pixels
 * (lib/watermark/live.ts), which the view of a recording copies with the picture.
 */
import { drawHead, headPreview, type HeadFrame, type HeadGeometry, type HeadStage } from "@/lib/recording/headBlock";
import { paintAround, shrunkCrop, type GroundPainter } from "./shrinkStage";

/** The canvas' picture in the layer's px. */
export interface LayerPicture {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What one frame of the layer shows. */
export interface LayerFrame {
  /** The frame's head block (null: none, or outside the house look). */
  head: HeadFrame | null;
  /** The strip of a view drawn over the canvas (world px of the canvas), null to leave the canvas in sight. */
  strip: HeadStage | null;
  /** The world's px on the canvas: its width. */
  worldWidth: number;
  ground: GroundPainter;
  /** What the ground is painted from: the bars are painted again only when this or the picture changes. */
  groundKey: string;
  /** The page's background picture, compared as an object: its address is the whole file (a data: URL), no key for every frame. */
  groundImage: unknown;
  /** Whether the clip's faces are loaded (the words are drawn again when they arrive). */
  faces: boolean;
}

/** Where the head block lies in the bar above the picture's centred square, as in a clip; null in a frame without that bar. */
export function barHead(picture: LayerPicture): HeadGeometry | null {
  const place = headPreview(2 * (picture.x + picture.width / 2), 0, Math.min(picture.width, picture.height), picture.y + picture.height / 2);
  return place.overSquare ? null : place.geometry;
}

/** One line that names everything a head block draws: the layer is drawn again when it changes. */
export function headKey(head: HeadFrame | null): string {
  if (!head) return "";
  const c = head.counter;
  const v = head.verdict;
  return [head.hook, (head.hookParts ?? []).map((p) => p.swatch ?? "").join("|"), head.hookAlpha ?? 1, head.sub, c ? `${c.value}|${c.unit ?? ""}|${c.label ?? ""}|${c.swatch ?? ""}` : "", head.reserve ?? "", head.note, v ? `${v.text}|${v.swatch ?? ""}|${v.alpha ?? 1}` : "", head.tick ?? 0, head.locale ?? "", head.ink.text, head.ink.quiet].join("\n");
}

export class StageLayer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly picture: LayerPicture = { x: 0, y: 0, width: 0, height: 0 };
  private readonly watch: ResizeObserver | null;
  private stale = true;
  /** The place was read under the sheet's scale, to the nearest px: it is read again without it. */
  private scaled = false;
  private drawn = "";
  private image: unknown = null;

  constructor(
    private readonly layer: HTMLCanvasElement,
    private readonly source: HTMLCanvasElement,
  ) {
    this.ctx = layer.getContext("2d");
    this.watch = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => void (this.stale = true)) : null;
    this.watch?.observe(layer);
    this.watch?.observe(source);
    window.addEventListener("resize", this.onResize);
  }

  private readonly onResize = () => void (this.stale = true);

  /** The open sheet of a phone shows the world's square alone, scaled down: the bars are cut away (globals.css). */
  private get cropped(): boolean {
    return this.layer.closest(".studio-sheet-open") !== null;
  }

  /**
   * The canvas' place in the frame, read again after a change of size. The open sheet scales the frame, never its layout: the
   * layer keeps the px of the unscaled box, and a format picked in the sheet has its own bars at once.
   */
  private measure(): boolean {
    const cropped = this.cropped;
    if (this.stale || (this.scaled && !cropped)) {
      const frame = this.layer.getBoundingClientRect();
      const box = this.source.getBoundingClientRect();
      if (!(frame.width > 0 && frame.height > 0 && box.width > 0 && box.height > 0)) return false;
      const scale = cropped && this.layer.offsetWidth > 0 ? frame.width / this.layer.offsetWidth : 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2) / scale;
      const width = Math.round(frame.width * dpr);
      const height = Math.round(frame.height * dpr);
      if (this.layer.width !== width || this.layer.height !== height) {
        this.layer.width = width;
        this.layer.height = height;
      }
      const kx = width / frame.width;
      const ky = height / frame.height;
      this.picture.x = Math.round((box.left - frame.left) * kx);
      this.picture.y = Math.round((box.top - frame.top) * ky);
      this.picture.width = Math.round((box.right - frame.left) * kx) - this.picture.x;
      this.picture.height = Math.round((box.bottom - frame.top) * ky) - this.picture.y;
      this.stale = false;
      this.scaled = cropped;
      this.drawn = "";
    }
    return this.picture.width > 0;
  }

  /** Whether the head block lies in the frame's own bar now: the stage then leaves its picture as it is. */
  hasBar(): boolean {
    return !!this.ctx && !this.cropped && this.measure() && !!barHead(this.picture);
  }

  /** Draws the layer, after everything the canvas draws (a view of the canvas shows its last pass too). */
  paint(frame: LayerFrame): void {
    const ctx = this.ctx;
    const source = this.source;
    if (!ctx || !this.measure() || !(source.width > 0 && source.height > 0)) return;
    const { layer, picture } = this;
    const bar = !frame.strip && !this.cropped ? barHead(picture) : null;
    const view = !!frame.head && !!frame.strip;
    if (!view) {
      const key = `${frame.groundKey}\n${bar ? `${headKey(frame.head)}\n${frame.faces}` : ""}`;
      if (key === this.drawn && frame.groundImage === this.image) return;
      this.drawn = key;
      this.image = frame.groundImage;
    } else this.drawn = "view";
    const k = picture.width / source.width;
    const shrink = view ? frame.strip!.shrink : 1;
    // (the canvas' picture as it is seen: whole, or smaller about the middle of its bottom edge, as shrinkStage() draws it)
    const width = Math.round(picture.width * shrink);
    const height = Math.round(picture.height * shrink);
    const x = picture.x + Math.round((picture.width - width) / 2);
    const y = picture.y + picture.height - height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, layer.width, layer.height);
    paintAround(ctx, layer.width, layer.height, { x, y, width, height }, shrunkCrop(source.width, source.height, x, y, k * shrink), frame.ground);
    if (view) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, source.width, source.height, x, y, width, height);
      const world = picture.width / frame.worldWidth;
      ctx.setTransform(world, 0, 0, world, picture.x, picture.y);
      drawHead(ctx, frame.head!, frame.strip!.geometry);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else if (bar && frame.head) drawHead(ctx, frame.head, bar);
  }

  /** The canvas is going: the layer shows nothing. */
  dispose(): void {
    this.watch?.disconnect();
    window.removeEventListener("resize", this.onResize);
    this.ctx?.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx?.clearRect(0, 0, this.layer.width, this.layer.height);
  }
}
