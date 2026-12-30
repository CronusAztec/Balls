/*
 * --- social-publish --- The clips the Publish block can send: the page hands every finished video in here – the last
 * recording (Record Video), a fast export, every clip of a batch or of the viral bot's render – and the block lists the
 * newest few (a picked file joins them too). A small module-level store, so a clip made while the Recording section is
 * closed is there when it opens; kept in memory only (never in storage), the oldest dropped past MAX_CLIPS.
 */
import { SITE_SLUG } from "@/lib/site";
import type { LoopCaptionContext } from "./loopCaption"; // --- low-findings ---
import type { LibraryMeta } from "@/lib/desktop/contract"; // --- cut-reedit --- (a type only)
import type { ClipGenes } from "@/lib/insights/genes"; // --- insights --- (a type only)
import type { ClipBeats } from "@/lib/clipEdit/propose"; // --- cut-keeps-ending --- (a type only)
import type { ClipWords } from "./copy"; // --- words-from-clip --- (a type only)

export const CLIP_SOURCES = ["recording", "fast", "batch", "bot", "file", "edit" /* --- clip-editor --- */] as const;
export type ClipSource = (typeof CLIP_SOURCES)[number];

/**
 * --- cut-reedit --- The Windows app's Library item a clip is (a Library clip staged in the block, the queue's master, the
 * queue's or the editor's cut as saved): its job and its post copy. "Edit for TikTok" in the block hands them to the editor,
 * so a cut of it is saved as `<job>-cut` with that copy, the way the Library's own Edit for TikTok saves it, and the
 * autopilot sees one video. A cut's `cut` is the spec it was cut from its master with: a trim of it is saved as a cut of
 * that master (lib/clipEdit/propose.ts composeCutSpec), so the Library opens the master on the part the trim kept.
 * --- insights --- With the item's hook and genes: a cut made in the block keeps the clip's genes as a cut (its recipe, family
 * and score), its own hook told apart from the clip's (lib/insights/genes.ts genesOfEditorCut), as the Library's cut does.
 */
export const PUBLISH_LIBRARY_KEYS = ["title", "link", "caption", "hashtags", "queueJobId", "cut", "hook", "genes" /* --- insights --- */] as const satisfies readonly (keyof LibraryMeta)[];
export type PublishClipLibrary = Partial<Pick<LibraryMeta, (typeof PUBLISH_LIBRARY_KEYS)[number]>>;

/** --- insights --- The Publish clip's part of a Library item's meta (every PUBLISH_LIBRARY_KEYS key it has), for the sites that offer one. */
export function publishLibraryOf(meta: Partial<LibraryMeta>): PublishClipLibrary {
  const out: Record<string, unknown> = {};
  for (const key of PUBLISH_LIBRARY_KEYS) if (meta[key] !== undefined) out[key] = meta[key];
  return out as PublishClipLibrary;
}

export interface PublishClip {
  id: string;
  /** File name, with the extension of its container. */
  name: string;
  blob: Blob;
  /** MIME type ("video/mp4", "video/webm"). */
  type: string;
  bytes: number;
  source: ClipSource;
  /** Length in seconds when known (a fast export knows it; a recording's is read from the file). */
  durationSec: number | null;
  mode: string | null;
  /**
   * --- lab-stage-name --- (round four follow-ups) The Mode Lab game the clip shows (a game of the catalog, lib/labGame.ts
   * labGameOf), null for any other clip: the block names the clip "Bar Jump", where it said "Mode Lab".
   */
  game: string | null;
  seed: number | null;
  /** The viral bot's clip id (its file base) for a bot render: its copy comes from the bot's plan. */
  botClipId: string | null;
  /**
   * --- low-findings --- The "Loop style" words of the run the clip was made of, taken when it was offered (null: unknown – a
   * picked file, the desktop Library's): the caption follows the clip, not the page's settings of the moment.
   */
  loopCaption: LoopCaptionContext | null;
  /**
   * --- cut-reedit --- The file is a cut with its look burned in (the Clip editor's or the queue's cut, a Library cut): its
   * "Edit for TikTok" opens it as it is, with no second hook, crop-in, end card or badge.
   */
  cutFile: boolean;
  /** --- cut-reedit --- The Library item the clip is, in the Windows app (null: none, a recording, a picked file, the website). */
  library: PublishClipLibrary | null;
  /**
   * --- badge-safe --- The file's frames are known to carry the fan-made badge (a clip the page made, or the editor's or the
   * queue's cut: this build burns or draws it; a Library item that says so). A picked file is not known to: a Fight League
   * cut of it draws the badge on every frame.
   */
  fanMadeBurned: boolean;
  /**
   * --- cut-keeps-ending --- What a fast export knows of its run (its first hit, the run's end inside the file, whole loops):
   * the Clip editor opens it on a cut that keeps the ending. Absent: not known (a recording, a picked file, a cut).
   */
  beats?: ClipBeats;
  /**
   * --- words-from-clip --- (closing fix) The plan's words of the run, when Make me a clip made it (useViralBot.ts MadeClip),
   * taken when the clip was offered: the clip keeps them after Another clip has made the next one. Absent: none.
   */
  words?: ClipWords;
  /** --- post-kit --- The question the clip shows at its top (lib/clipQuestion.ts clipQuestionOf): its words open with it. Absent: none, or not known. */
  question?: string;
  /** --- post-kit --- Its sound holds a song the visitor loaded (background music, or the song cut into the hits). Absent: none, or not known. */
  ownMusic?: boolean;
  /** --- post-kit --- Its frame is wider than tall. Absent: it is not, or it is not known. */
  wide?: boolean;
  /** --- post-kit --- Its frames carry the free watermark (the export's own seal). Absent: they do not, or it is not known (a picked file, a Library item). */
  watermarked?: boolean;
  /** --- post-kit --- When its picture begins to say the run's verdict (s into the file): the suggested cover stays before it. Absent: it says none, or not known. */
  verdictSec?: number;
  /** --- post-kit --- Where the action of a cut ends and its end card stands (s into the file): the cover stays before it. Absent: no card, or not known. */
  actionSec?: number;
  createdAt: number;
}

export interface OfferClipInput {
  blob: Blob;
  /** A file name or a base; the extension follows the blob's container. */
  name: string;
  source: ClipSource;
  durationSec?: number | null;
  mode?: string | null;
  /** --- lab-stage-name --- The Mode Lab game of the look the clip was made with (absent: none: a file, a Library item; a cut made in the Clip editor keeps its clip's). */
  game?: string | null;
  seed?: number | null;
  botClipId?: string | null;
  /** --- low-findings --- `loopCaptionContext()` of the settings the clip was made with. */
  loopCaption?: LoopCaptionContext | null;
  /** --- cut-reedit --- The file is a cut (absent: a clip of the "edit" source is one, any other is not). */
  cutFile?: boolean;
  /** --- cut-reedit --- The Library item's job and copy (absent: none). */
  library?: PublishClipLibrary | null;
  /** --- badge-safe --- The file carries the fan-made badge (absent: a clip the page made does, a picked file does not). */
  fanMadeBurned?: boolean;
  /** --- cut-keeps-ending --- The export's beats (lib/clipEdit/propose.ts beatsOfExport); absent: none known. */
  beats?: ClipBeats | null;
  /** --- words-from-clip --- (closing fix) The plan's words of the made clip this run is (lib/publish/copy.ts madeClipWords); absent: none. */
  words?: ClipWords | null;
  /** --- post-kit --- The question the clip shows at its top (lib/clipQuestion.ts clipQuestionOf): its words open with it. Absent: none, or not known. */
  question?: string | null;
  /** --- post-kit --- Its sound holds a song the visitor loaded (background music, or the song cut into the hits). Absent: none, or not known. */
  ownMusic?: boolean;
  /** --- post-kit --- Its frame is wider than tall. Absent: it is not, or it is not known. */
  wide?: boolean;
  /** --- post-kit --- Its frames carry the free watermark (the export's own seal). Absent: they do not, or it is not known (a picked file, a Library item). */
  watermarked?: boolean;
  /** --- post-kit --- When its picture begins to say the run's verdict (s into the file). Absent or null: it says none, or not known. */
  verdictSec?: number | null;
  /** --- post-kit --- Where the action of a cut ends and its end card stands (s into the file; cover.ts cutMarks). Absent: no card, or not known. */
  actionSec?: number;
}

/** --- post-kit --- What the page reads off a run's settings for its clip's words and notes, when the clip is made (Simulator.tsx clipKitOf). */
export type ClipKit = Pick<OfferClipInput, "question" | "ownMusic" | "wide">;

/** Clips kept (each can be tens of MB). */
export const MAX_CLIPS = 8;

/** "mp4" / "webm" / "mov" from a MIME type, else from the name, else "mp4". */
export function clipExtension(type: string, name = ""): string {
  const t = type.toLowerCase();
  if (t.includes("webm")) return "webm";
  if (t.includes("quicktime")) return "mov";
  if (t.includes("mp4")) return "mp4";
  const m = /\.([a-z0-9]{2,4})$/i.exec(name);
  return m ? m[1].toLowerCase() : "mp4";
}

/** A MIME type for the clip: the blob's, else guessed from the name. */
export function clipType(blob: Blob, name: string): string {
  if (blob.type) return blob.type.split(";")[0].trim() || blob.type;
  const ext = clipExtension("", name);
  return ext === "webm" ? "video/webm" : ext === "mov" ? "video/quicktime" : "video/mp4";
}

/** The clip's file name with the right extension. */
export function clipFileName(name: string, type: string): string {
  const ext = clipExtension(type, name);
  const base = name.replace(/\.(mp4|webm|mov|m4v|mkv)$/i, "").trim() || `${SITE_SLUG}-clip`;
  return `${base}.${ext}`;
}

let clips: PublishClip[] = [];
let serial = 0;
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of listeners) l();
};

/** Hands a finished video to the Publish block; returns the clip (the newest now). */
export function offerPublishClip(input: OfferClipInput): PublishClip {
  const type = clipType(input.blob, input.name);
  serial += 1;
  const clip: PublishClip = {
    id: `clip-${Date.now().toString(36)}-${serial}`,
    name: clipFileName(input.name, type),
    blob: input.blob,
    type,
    bytes: input.blob.size,
    source: input.source,
    durationSec: input.durationSec !== undefined && input.durationSec !== null && Number.isFinite(input.durationSec) && input.durationSec > 0 ? input.durationSec : null,
    mode: input.mode ?? null,
    game: input.game ?? null, // --- lab-stage-name ---
    seed: input.seed ?? null,
    botClipId: input.botClipId ?? null,
    loopCaption: input.loopCaption ?? null, // --- low-findings ---
    cutFile: input.cutFile ?? input.source === "edit", // --- cut-reedit ---
    library: input.library ?? null, // --- cut-reedit ---
    fanMadeBurned: input.fanMadeBurned ?? input.source !== "file", // --- badge-safe ---
    ...(input.beats ? { beats: input.beats } : {}), // --- cut-keeps-ending ---
    ...(input.words ? { words: input.words } : {}), // --- words-from-clip --- (closing fix)
    // --- post-kit ---
    ...(input.question?.trim() ? { question: input.question.trim() } : {}),
    ...(input.ownMusic ? { ownMusic: true } : {}),
    ...(input.wide ? { wide: true } : {}),
    ...(input.watermarked ? { watermarked: true } : {}),
    ...(typeof input.verdictSec === "number" ? { verdictSec: input.verdictSec } : {}),
    ...(typeof input.actionSec === "number" ? { actionSec: input.actionSec } : {}),
    createdAt: Date.now(),
  };
  clips = [clip, ...clips].slice(0, MAX_CLIPS);
  emit();
  return clip;
}

/** The clips, newest first. */
export function publishClips(): readonly PublishClip[] {
  return clips;
}

/** Sets a clip's length once it is known (read from the file). */
export function setClipDuration(id: string, durationSec: number): void {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return;
  let changed = false;
  clips = clips.map((c) => {
    if (c.id !== id || c.durationSec !== null) return c;
    changed = true;
    return { ...c, durationSec };
  });
  if (changed) emit();
}

/**
 * --- insights --- The render queue's master is offered when its export is done, before the queue saves it: once saved, the
 * genes it was saved with (its file's length, what the export measured, the score of its run) replace the ones it was
 * offered with, on every Publish clip of that job, so a cut made in the block is a cut of the Library item's genes.
 */
export function setPublishClipGenes(queueJobId: string, genes: ClipGenes): void {
  let changed = false;
  clips = clips.map((c) => {
    if (!c.library || c.library.queueJobId !== queueJobId) return c;
    changed = true;
    return { ...c, library: { ...c.library, genes } };
  });
  if (changed) emit();
}

/** --- post-kit --- What a cut made in the Clip editor keeps of the clip it was cut from, put on it as it is offered. */
export function setPublishClipKit(id: string, kit: Pick<PublishClip, "question" | "ownMusic" | "watermarked">): void {
  const { question, ownMusic, watermarked } = kit;
  if (!clips.some((c) => c.id === id) || !(question || ownMusic || watermarked)) return;
  clips = clips.map((c) => (c.id !== id ? c : { ...c, ...(question ? { question } : {}), ...(ownMusic ? { ownMusic } : {}), ...(watermarked ? { watermarked } : {}) }));
  emit();
}

/** --- post-kit --- Where a cut made in the Clip editor has its end card and its verdict, put on it as it is offered (lib/publish/cover.ts cutMarks). */
export function setPublishClipMarks(id: string, marks: Pick<PublishClip, "actionSec" | "verdictSec">): void {
  if (!clips.some((c) => c.id === id) || !Object.keys(marks).length) return;
  clips = clips.map((c) => (c.id === id ? { ...c, ...marks } : c));
  emit();
}

export function removePublishClip(id: string): void {
  const next = clips.filter((c) => c.id !== id);
  if (next.length === clips.length) return;
  clips = next;
  emit();
}

export function subscribePublishClips(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** For the tests. */
export function resetPublishClips(): void {
  clips = [];
  emit();
}
