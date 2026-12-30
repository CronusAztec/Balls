/*
 * --- post-kit --- The cover picture the Publish block saves for a clip: one frame of the finished file, to set as the post's cover by
 * hand. Which second: a clip that shows a question keeps it open on its cover, so the frame comes before the verdict; any other
 * clip's is its own ending where its export knows it. Else the second the mode's card shows, else a point near the end
 * (lib/thumbnails/heroMoments.ts heroMomentSec, which the planned clips' covers use too). Always inside the file, and before the
 * end card of a cut, which names the site and shows nothing of the run. The picture is drawn from the file and never from the
 * page's canvas, so a free clip's cover carries the clip's watermark.
 */
import { openSourceVideo, seekVideo } from "@/lib/clipEdit/render";
import type { ClipEditSpec } from "@/lib/clipEdit/spec";
import { heroMomentSec } from "@/lib/thumbnails/heroMoments";
import type { PublishClip } from "./clips";

/** A JPEG: every platform's cover upload takes one, and a 1080 × 1920 frame stays small. */
export const COVER_TYPE = "image/jpeg";
const COVER_QUALITY = 0.92;

/** What a clip says about its own picture, as far as its cover goes. */
export type CoverClip = Pick<PublishClip, "mode" | "beats" | "question" | "verdictSec" | "actionSec"> & Partial<Pick<PublishClip, "cutFile" | "library">>;

/** When the clip gives its question's answer: the verdict on its picture, or the run's end where that comes first. Null: not known, or it never does. */
function answerSecOf(clip: Pick<CoverClip, "beats" | "verdictSec">): number | null {
  const known = [clip.verdictSec, clip.beats?.payoffSec].filter((sec): sec is number => typeof sec === "number" && Number.isFinite(sec) && sec >= 0);
  return known.length ? Math.min(...known) : null;
}

/** Where a cut's action ends in its file (its end card follows): its own mark, else the spec a Library cut was saved with. Null: not known, or no cut. */
function actionSecOf(clip: Partial<Pick<CoverClip, "actionSec" | "cutFile" | "library">>): number | null {
  const sec = clip.actionSec ?? (clip.cutFile ? clip.library?.cut?.lengthSec : undefined);
  return typeof sec === "number" && Number.isFinite(sec) && sec > 0 ? sec : null;
}

/** The second of a file of `durationSec` its cover is taken at. */
export function coverSecOf(clip: CoverClip, durationSec: number): number {
  const clipSec = Math.min(durationSec, actionSecOf(clip) ?? durationSec);
  const mode = clip.mode ?? "";
  // (the run up to its answer, taken as a clip of its own: the card's second, else a point near its end, half a second clear of the answer)
  if (clip.question) return heroMomentSec({ mode, clipSec: Math.min(clipSec, answerSecOf(clip) ?? clipSec), payoffSec: null }).sec;
  return heroMomentSec({ mode, clipSec, payoffSec: clip.beats?.payoffSec ?? null, cutGapSec: clip.beats?.cutGapSec ?? null }).sec;
}

/** What a cut of `source` keeps for its cover: where its action ends, when it has an end card (its own, or one in the file it trims), and when it gives the answer. */
export function cutMarks(source: Partial<CoverClip> | null | undefined, cut: Pick<ClipEditSpec, "startSec" | "lengthSec" | "cardSec">): Pick<PublishClip, "actionSec" | "verdictSec"> {
  const marks: Pick<PublishClip, "actionSec" | "verdictSec"> = {};
  const inFile = source ? actionSecOf(source) : null;
  const action = Math.min(cut.lengthSec, inFile === null ? cut.lengthSec : inFile - cut.startSec);
  if (action > 0 && (cut.cardSec > 0 || action < cut.lengthSec)) marks.actionSec = action;
  const answer = source ? answerSecOf(source) : null;
  if (answer !== null && answer > cut.startSec && answer < cut.startSec + cut.lengthSec) marks.verdictSec = answer - cut.startSec;
  return marks;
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
export async function coverPicture(clip: Pick<PublishClip, "blob"> & CoverClip, deps: CoverDeps = browserDeps): Promise<Blob> {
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
