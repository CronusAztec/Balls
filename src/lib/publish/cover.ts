/*
 * --- post-kit --- The cover picture the Publish block saves for a clip: one frame of the finished file, to set as the post's cover by
 * hand. Which second: the clip's own ending where its export knows it, else the second the mode's card shows, else a point near
 * the end (lib/thumbnails/heroMoments.ts heroMomentSec, which the planned clips' covers use too), always inside the file. The
 * picture is drawn from the file and never from the page's canvas, so a free clip's cover carries the clip's watermark.
 */
import { openSourceVideo, seekVideo } from "@/lib/clipEdit/render";
import { heroMomentSec } from "@/lib/thumbnails/heroMoments";
import type { PublishClip } from "./clips";

/** A JPEG: every platform's cover upload takes one, and a 1080 × 1920 frame stays small. */
export const COVER_TYPE = "image/jpeg";
const COVER_QUALITY = 0.92;

/** The second of a file of `durationSec` its cover is taken at. */
export function coverSecOf(clip: Pick<PublishClip, "mode" | "beats">, durationSec: number): number {
  return heroMomentSec({ mode: clip.mode ?? "", clipSec: durationSec, payoffSec: clip.beats?.payoffSec ?? null, cutGapSec: clip.beats?.cutGapSec ?? null }).sec;
}

/** "my-clip.mp4" → "my-clip-cover.jpg". */
export const coverFileName = (clipName: string): string => `${clipName.replace(/\.[a-z0-9]{2,4}$/i, "")}-cover.jpg`;

/** The browser's part (the tests hand their own). */
export interface CoverDeps {
  open: typeof openSourceVideo;
  seek: typeof seekVideo;
  canvas: () => HTMLCanvasElement;
}

const browserDeps: CoverDeps = { open: openSourceVideo, seek: seekVideo, canvas: () => document.createElement("canvas") };

/** The clip's cover at the file's own size; rejects when the browser cannot read the file. */
export async function coverPicture(clip: Pick<PublishClip, "blob" | "mode" | "beats">, deps: CoverDeps = browserDeps): Promise<Blob> {
  const { video, durationSec, release } = await deps.open(clip.blob);
  try {
    await deps.seek(video, coverSecOf(clip, durationSec));
    const canvas = deps.canvas();
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx || !canvas.width || !canvas.height) throw new Error("no frame");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), COVER_TYPE, COVER_QUALITY));
  } finally {
    release();
  }
}
