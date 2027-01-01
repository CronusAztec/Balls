"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { withPageNumbers } from "@/lib/pageNumbers"; // --- plate-redesign --- (seconds in the page's own way)
import Dialog from "@/components/ui/Dialog";
import { ghostBtn, inputClass, primaryBtn, rowBtn } from "@/components/simulator/desktop/ui";
import type { DesktopApi, LibraryMeta } from "@/lib/desktop/contract";
import { blobBytes } from "@/lib/desktop/bridge";
import { downloadExport } from "@/lib/recording/fastRender";
import { offerPublishClip, publishLibraryOf, setPublishClipKit, setPublishClipMarks /* --- post-kit --- */, type PublishClip, type PublishClipLibrary } from "@/lib/publish/clips";
import { cutMarks, type CoverClip } from "@/lib/publish/cover"; // --- post-kit ---
import type { LoopCaptionContext } from "@/lib/publish/loopCaption"; // --- low-findings ---
import { sealWatermark, type WatermarkSeal } from "@/lib/watermark/seal";
import { drawEditFrame, fanMadeLine } from "@/lib/clipEdit/draw";
import { composeCutSpec, cutFileTrim, editCutJobId } from "@/lib/clipEdit/propose"; // --- cut-reedit ---
import { endingPlace, endingSecOf, hasCutRule, cutOnQuestion /* --- post-kit --- */, keepEnding, openingCut, rememberedEdit, ruleCut, ruleCutParts, type ClipBeats, type RuleCutParts } from "@/lib/clipEdit/propose"; // --- cut-keeps-ending ---
import { clipEditErrorKey, liveProgress, openSourceVideo, renderClipEdit, seekVideo, type ClipEditProgress, type ClipEditResult } from "@/lib/clipEdit/render";
import { genesOfEditorCut } from "@/lib/insights/genes"; // --- insights ---
import { cutHookOf, shownHookOf } from "@/lib/insights/score"; // --- insights --- (review fix) the hook the clip shows: its cut is told apart from that
import { CLIP_EDIT_OUTPUT, CLIP_EDIT_RANGES, CLIP_EDIT_TEXT_MAX, DEFAULT_CLIP_EDIT, clipEditTrack, clipTimeline, editFileName, fitClipEdit, hasStoredClipEdit, loadClipEdit, localClipEdit, parseClipEdit, saveClipEdit, sourceTimeAt, type ClipEditNumberKey, type ClipEditSpec } from "@/lib/clipEdit/spec";
import { SliderRow } from "@/components/simulator/ControlPrimitives"; // --- review fix (unlimited-sizes) --- (the wide tracks)

/*
 * --- clip-editor --- The Clip editor: a finished video (a fast export, a recording, a file, the Windows app's Library)
 * cut for TikTok – start, length, crop-in, the hook and the address at the top, the end card – previewed frame for frame
 * and rendered in the browser (lib/clipEdit). On the website the file downloads and joins the Publish block's clips. In the
 * Windows app it is saved to the Library through the bridge, as every render is, and joins the Publish clips too.
 *
 * --- ai-cut --- The dialog can open on a cut it did not remember (`initialSpec`: the proposal a Library item carries in its
 * meta) and, in the Windows app, ask the local AI for one (`desktop.suggest`, the "Suggest with AI" button): the answer
 * lands in the same sliders and the same preview, to be judged and rendered like any other cut. Only the user's own edits
 * are remembered (saved as they are made), so a proposal never overwrites the spec the user settled on.
 *
 * --- cut-reedit --- A cut file opened as it is (`source.cutFile`: a Library cut with no master there, a Publish clip that is a
 * cut) already shows its look: the dialog only trims it (start and length, cutFileTrim; the crop-in, hook, address and card
 * controls are left out and a line says why), so its save as a cut of its master (composeCutSpec) is the video it shows, and
 * its own fan-made badge stays the one badge. The dialog remembers none of the edits made on it (its spec is the neutral one,
 * no address included, which must not become the look of the user's next cut). A cut of a Library item is saved under that
 * item's job (`<job>-cut`), so the Library and the autopilot know it for the same video.
 *
 * --- cut-cancel --- Cancel stops the render. Once the file is made it is being saved, so the button says so and does nothing.
 *
 * --- cut-keeps-ending --- A fast export carries its beats (`beats`: its first hit, the run's end inside the file, whole loops).
 * Opened for the first time, it opens on the rule's cut (lib/clipEdit/propose.ts openingCut: 8 to 15 s ending just after the
 * run's end, or a loop's whole file), and a line says what the cut keeps. A mark on the scrub bar shows the ending; a cut
 * that leaves it out says so, with Keep the ending. Suggest a cut sets the rule's cut again and My last cut brings back the
 * cut remembered before the dialog opened (when one was). The rule's start and length are never remembered: an edit of the
 * look on the rule's cut is remembered on the cut remembered before (rememberedEdit), and a start or a length the user sets
 * is theirs. (closing fix) So is a loop's cut with no End card: the card remembered before stays until the user sets one. The Windows app's AI (`desktop.suggest`) keeps its own opening, its own button and its own line: the rule
 * stays out of its way.
 */

/** --- cut-keeps-ending --- The clips (their beats) the editor has opened this session: only a clip's first opening gets the rule's cut. */
const openedBeats = new WeakSet<ClipBeats>();

export interface ClipEditorSource {
  blob: Blob;
  name: string;
  mode?: string | null;
  /** --- lab-stage-name --- (round four follow-ups, review) A Publish clip's Mode Lab game: its cut is still that game's clip ("Bar Jump", where a cut said "Mode Lab" again). */
  game?: string | null;
  seed?: number | null;
  /** --- low-findings --- A Publish clip's viral bot clip id and "Loop style" words: the cut keeps the source's copy and run. */
  botClipId?: string | null;
  loopCaption?: LoopCaptionContext | null;
  /** --- cut-reedit --- The file is a cut with its look burned in (lib/clipEdit/propose.ts `libraryEditOpen`, a Publish clip's `cutFile`). */
  cutFile?: boolean;
  /**
   * --- badge-safe --- The file's frames are known to carry the fan-made badge (a clip the page made, a Library item's
   * `fanMadeBurned`). Absent, a Fight League cut draws the badge on every frame.
   */
  fanMadeBurned?: boolean;
}

/** --- post-kit --- A Publish clip's question at its top, loaded song and watermark: the cut keeps them, and no default hook is written over the question. */
export type ClipEditorKit = Pick<PublishClip, "question" | "ownMusic" | "watermarked"> & Partial<CoverClip>;

export interface ClipEditorDesktop {
  bridge: DesktopApi;
  /** The Library item the source is: its job and copy, and for a cut file the `cut` it was cut from its master with. */
  meta?: Partial<LibraryMeta>;
  onSaved?: () => void;
  /** --- ai-cut --- Asks the app's AI for a cut of the open source (`current`: the spec the preview shows); the signal is the dialog closing. */
  suggest?: (input: { durationSec: number; current: ClipEditSpec; request?: string; signal?: AbortSignal }) => Promise<{ spec: ClipEditSpec; summary: string }>;
}

type RenderState = { status: "idle" } | { status: "rendering"; progress: ClipEditProgress } | { status: "done"; result: ClipEditResult; where: "downloaded" | "saved" } | { status: "error"; message: string };
/** --- ai-cut --- The AI's proposal: asked for, landed (its one-line summary), or failed. */
type SuggestState = { status: "idle" } | { status: "running" } | { status: "done"; summary: string } | { status: "error"; message: string };

const HOOK_IDEAS = ["escape", "winner", "wait", "count"] as const;

/** --- clip-locale --- A failure the editor expects (the browser, the file) in the page's language; any other as it came. */
function failureText(err: unknown, t: (key: "unsupported" | "cannotOpen" | "cannotSeek") => string): string {
  const key = clipEditErrorKey(err);
  if (key) return t(key);
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : String(err);
}

/** The preview canvas: a quarter of the output, drawn with the same compositor. */
const PREVIEW_SCALE = 0.25;

export default function ClipEditorDialog({ source, onClose, desktop, initialSpec, beats, kit }: { kit?: ClipEditorKit /* --- post-kit --- */; source: ClipEditorSource; onClose: () => void; desktop?: ClipEditorDesktop | null; initialSpec?: Partial<ClipEditSpec>; beats?: ClipBeats | null }) {
  const plainT = useTranslations("ClipEditor");
  const locale = useLocale();
  const t = useMemo(() => withPageNumbers(plainT, locale), [plainT, locale]); // --- plate-redesign --- ("3,0 s" in Polish and Spanish)
  const fl = useTranslations("FightLeague"); // --- legal-audit --- the fan-made badge's line
  // --- ai-cut --- the remembered spec, under the cut the source came with (a Library item's proposal) when there is one;
  // --- clip-locale --- nothing remembered yet: the default with the hook in the page's language
  const [remembered] = useState<ClipEditSpec>(() => {
    const defaults = localClipEdit(t("ideas.escape"));
    return parseClipEdit({ ...loadClipEdit(undefined, defaults), ...initialSpec }, defaults);
  });
  const cutFile = source.cutFile === true;
  const ownQuestion = !!kit?.question && !cutFile; // --- post-kit ---
  // --- cut-keeps-ending --- a clip with beats opened for the first time opens on the rule's cut (never with a cut handed in,
  // never a cut file's trim, never beside the app's AI); `remembered` is what My last cut brings back
  const ruleOn = !!beats && !cutFile && !desktop?.suggest;
  // --- post-kit --- (a clip that shows its own question opens with no default hook over it and no default crop-in; never with a cut handed in)
  const [opening] = useState(() => cutOnQuestion(openingCut(ruleOn && !initialSpec ? beats : null, remembered, !!beats && !openedBeats.has(beats)), initialSpec ? null : kit?.question, t("ideas.escape")));
  const [spec, setSpec] = useState<ClipEditSpec>(opening.spec);
  const specRef = useRef(spec);
  specRef.current = spec;
  // --- cut-keeps-ending --- (review fix) which of the start and the length on screen are the rule's (it opened on the rule's cut,
  // Suggest a cut, Keep the ending), the spec last remembered, and whether one was stored before (My last cut has one to bring back)
  const [openedOnRule] = useState(() => ruleOn && !initialSpec && !!beats && !openedBeats.has(beats) && hasCutRule(beats));
  // (closing fix: and whether the card is the rule's, a loop's cut having none)
  const fromRuleRef = useRef<RuleCutParts>(openedOnRule && beats ? ruleCutParts(beats) : { startSec: false, lengthSec: false });
  // --- post-kit --- (the empty hook and the full frame are the editor's until the user sets them: what was remembered stays)
  if (opening.parts.hook && fromRuleRef.current.hook === undefined) fromRuleRef.current = { ...fromRuleRef.current, ...opening.parts };
  const savedRef = useRef(remembered);
  const [hadStored] = useState(() => hasStoredClipEdit());
  const [suggestion, setSuggestion] = useState<SuggestState>({ status: "idle" });
  // --- clip-a11y --- which of the two answers came last (the render's or the AI's): the one the live region says
  const [latest, setLatest] = useState<"render" | "suggest">("render");
  const suggestAbortRef = useRef<AbortController | null>(null);
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [openError, setOpenError] = useState<{ error: unknown } | null>(null); // --- clip-locale --- (worded at render, in the page's language)
  const [scrub, setScrub] = useState(0);
  const [render, setRender] = useState<RenderState>({ status: "idle" });
  const [saving, setSaving] = useState(false); // --- cut-cancel --- the file is made and being saved: Cancel can no longer stop it
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<{ video: HTMLVideoElement; release: () => void } | null>(null);
  // the preview's seal: state, so a seal that comes after the video (a licence renewal still in flight) draws the frame then
  const [seal, setSeal] = useState<WatermarkSeal | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const drawToken = useRef(0);
  const suggestCutRef = useRef<HTMLButtonElement>(null); // --- cut-keeps-ending --- (where the focus goes when Keep the ending leaves)

  // --- cut-reedit --- a cut file is only trimmed, whatever the spec holds: its look is in its frames already
  const own = cutFile ? cutFileTrim(spec) : spec;
  const fitted = durationSec ? fitClipEdit(own, durationSec) : own;
  // (1.21.1) before the file is open, the cut as it fits the length its export is known to have: the rule's line and the ending mark
  // are right at once
  const fileSec = durationSec ?? (beats && beats.durationSec > 0 ? beats.durationSec : null);
  const placed = durationSec === null && fileSec ? fitClipEdit(own, fileSec) : fitted;
  // (1.21.1) until the source is open its length is not known, and the remembered cut's own numbers were on screen ("0.0 s /
  // 12.5 s", a Length of 11 s over an 8 s file): the time line says the video is opening, and the start and the length wait
  // (a video that cannot be opened has no length either: the line under the preview says so, and no number stands beside it)
  const unread = durationSec === null;
  const timeline = clipTimeline(placed, CLIP_EDIT_OUTPUT.fps);
  const card = useMemo(() => ({ title: t("cardTitle"), note: t("cardNote") }), [t]);
  // --- legal-audit --- a Fight League source's cut carries the fan-made badge again, in the preview and in the file, where the
  // source's own is cut away or covered (--- badge-once --- draw.ts decides frame by frame; a cut file's own counts only uncropped;
  // --- badge-safe --- a file not known to carry one gets it on every frame)
  const fanMade = fanMadeLine(source.mode, fl("canvasFanMade"));
  const fanMadeBurned = source.fanMadeBurned === true; // --- badge-safe ---
  const rendering = render.status === "rendering";
  const suggesting = suggestion.status === "running";
  // the spec is the user's or the AI's, never both at once: no edits while a suggestion is on its way
  const busy = rendering || suggesting;
  // --- cut-keeps-ending --- the beats measured against the file as it opened, the ending's place in the cut and on the bar
  const fileBeats = beats && durationSec ? { ...beats, durationSec } : (beats ?? null);
  const ruleShown = ruleOn && hasCutRule(beats);
  const endingSec = ruleShown ? endingSecOf(fileBeats) : null;
  const place = endingPlace(placed, ruleShown && fileSec !== null && !openError ? fileBeats : null); // (1.21.1: never of a file that cannot be opened)
  const loopWhole = ruleShown && beats?.seamlessLoop === true && durationSec !== null && fitted.startSec === 0 && fitted.lengthSec >= durationSec - 0.05;
  const markAt = endingSec !== null && place === "in" && timeline.totalSec > 0 ? Math.min(1, (endingSec - placed.startSec) / timeline.totalSec) : null;
  const ruleText = place === "in" && endingSec !== null ? t("cutSuggested", { seconds: placed.lengthSec.toFixed(1), end: endingSec.toFixed(1) }) : loopWhole ? t("loopWhole") : "";
  // a cut that leaves the ending out ("after": a start past it, which a run's ending in the file's last half second never
  // allows, but a whole-loop export cut before its first seam, whose run ended earlier, does)
  const warn = endingSec !== null && (place === "before" || place === "after");
  const warnText = (at: "before" | "after", end: number) => t(at === "before" ? "endsBefore" : "startsAfter", { end: end.toFixed(1) });

  // --- cut-keeps-ending --- the clip counts as opened once the dialog is on screen (a second opening starts from the remembered cut)
  useEffect(() => {
    if (beats) openedBeats.add(beats);
  }, [beats]);

  // The source, opened once for the preview; the seal of the preview's frames (the file's run seals again).
  useEffect(() => {
    let live = true;
    void sealWatermark().then((sealed) => live && setSeal(sealed));
    void openSourceVideo(source.blob)
      .then((opened) => {
        if (!live) return opened.release();
        videoRef.current = { video: opened.video, release: opened.release };
        setDurationSec(opened.durationSec);
      })
      .catch((err: unknown) => live && setOpenError({ error: err }));
    return () => {
      live = false;
      videoRef.current?.release();
      videoRef.current = null;
      abortRef.current?.abort();
      suggestAbortRef.current?.abort(); // --- ai-cut --- a proposal still on its way is dropped with the dialog
    };
  }, [source.blob]);

  // The preview frame at the scrub time (drawn after the seek lands; a newer request wins), once the seal is there.
  useEffect(() => {
    const canvas = canvasRef.current;
    const opened = videoRef.current;
    if (!canvas || !opened || durationSec === null || rendering || !seal) return;
    const token = ++drawToken.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tSec = Math.min(scrub, timeline.totalSec);
    void seekVideo(opened.video, sourceTimeAt(fitted, tSec))
      .catch(() => undefined)
      .then(() => {
        if (token !== drawToken.current) return;
        const { video } = opened;
        drawEditFrame(ctx, { image: video, width: video.videoWidth || canvas.width, height: video.videoHeight || canvas.height, ownQuestion /* --- post-kit --- */ }, canvas.width, canvas.height, fitted, timeline, tSec, card, { seal, clipMs: tSec * 1000, fanMade, cutFile, fanMadeBurned });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrub, fitted.startSec, fitted.lengthSec, fitted.zoom, fitted.hook, fitted.url, fitted.cardSec, durationSec, rendering, card.title, card.note, fanMade, cutFile, fanMadeBurned, ownQuestion, seal]);

  // --- ai-cut --- the user's own edits are what is remembered (not the cut the dialog opened on, not the AI's proposal;
  // --- cut-reedit --- nor a trim of a cut file, made on its neutral spec)
  const set = <K extends keyof ClipEditSpec>(key: K, value: ClipEditSpec[K]) => {
    const shown = { ...specRef.current, [key]: value };
    specRef.current = shown;
    if (key === "hook" || key === "zoom") fromRuleRef.current = { ...fromRuleRef.current, [key]: false }; // --- post-kit --- (theirs now, an empty hook too)
    // --- cut-keeps-ending --- (review fix) a start or a length the user sets is theirs; the rule's start and length stay out of
    // what is remembered, so a hook typed on the rule's cut keeps the cut remembered before
    if (key === "startSec" || key === "lengthSec" || key === "cardSec") fromRuleRef.current = { ...fromRuleRef.current, [key]: false };
    const next = rememberedEdit(savedRef.current, shown, fromRuleRef.current);
    savedRef.current = next;
    if (!source.cutFile) saveClipEdit(next);
    if (next.hook !== shown.hook || next.zoom !== shown.zoom) return setSpec(shown); // --- post-kit ---
    if (next.startSec !== shown.startSec || next.lengthSec !== shown.lengthSec || next.cardSec !== shown.cardSec) return setSpec(shown); // (the rule's start, length or card stays on screen)
    setSpec(next);
  };

  // --- cut-keeps-ending --- the rule's tools: each sets the cut on screen, marks whose its start and length are, and has the
  // line it leaves said through the live region (--- review fix --- a screen reader hears what the cut keeps now)
  const ruleTool = (next: ClipEditSpec, fromRule: RuleCutParts) => {
    fromRuleRef.current = { ...fromRule, hook: fromRuleRef.current.hook, zoom: fromRuleRef.current.zoom }; // (--- post-kit --- no tool of the rule touches the hook or the crop-in)
    specRef.current = next;
    setSpec(next);
    setLatest("suggest");
  };

  // --- ai-cut --- the app's AI proposes a cut of the open source; it lands in the sliders and the preview, unsaved until edited
  const suggest = useCallback(async () => {
    const ask = desktop?.suggest;
    if (!ask || durationSec === null) return;
    const controller = new AbortController();
    suggestAbortRef.current?.abort();
    suggestAbortRef.current = controller;
    setRender((r) => (r.status === "error" ? { status: "idle" } : r)); // the one error slot shows the newest failure
    setSuggestion({ status: "running" });
    setLatest("suggest"); // --- clip-a11y --- the live region says this answer next
    try {
      const { spec: proposed, summary } = await ask({ durationSec, current: fitted, signal: controller.signal });
      if (controller.signal.aborted) return;
      setSpec(parseClipEdit(proposed));
      setSuggestion({ status: "done", summary });
    } catch (err) {
      if (controller.signal.aborted) return;
      const error = err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : String(err);
      setSuggestion({ status: "error", message: t("suggestFailed", { error }) });
    } finally {
      if (suggestAbortRef.current === controller) suggestAbortRef.current = null;
    }
  }, [desktop, durationSec, fitted, t]);

  const start = useCallback(async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setSuggestion((s) => (s.status === "error" ? { status: "idle" } : s)); // the one error slot shows the newest failure
    setLatest("render"); // --- clip-a11y --- the live region says this outcome next
    setRender({ status: "rendering", progress: { phase: "prepare", progress: 0, frame: 0, frames: 0 } });
    try {
      const result = await renderClipEdit({ source: source.blob, spec: fitted, card, fanMade, cutFile, fanMadeBurned, ownQuestion /* --- post-kit --- */, signal: controller.signal, onProgress: (progress) => setRender({ status: "rendering", progress }) });
      // --- cut-cancel --- a Cancel that came while the file was finished: nothing is saved, downloaded or offered
      if (!result || controller.signal.aborted) return setRender({ status: "idle" });
      setSaving(true);
      const name = editFileName(source.name, result.format.extension);
      let where: "downloaded" | "saved" = "downloaded";
      let library: PublishClipLibrary | null = null;
      if (desktop) {
        // a cut file, as the queue names them (`<job>-cut`): a Library item's cut under its job, so the Library opens that
        // master again and the autopilot takes them for one video; any other source's as its own (opened as it is)
        const jobId = `edit-${Date.now().toString(36)}-cut`;
        // --- cut-reedit --- a trim of a cut file is measured on that file: saved as a cut of the master (the cut file's own
        // spec moved by the trim, its look kept), or with no spec when that is not known, so the Library opens the master's own
        const parentCut = cutFile ? desktop.meta?.cut : undefined;
        const cut = !cutFile ? result.spec : parentCut ? composeCutSpec(parentCut, result.spec) : undefined;
        const hook = cut ? cut.hook : fitted.hook;
        const caption = desktop.meta?.caption ?? null;
        const hashtags = desktop.meta?.hashtags ?? [];
        // --- insights --- a cut of a clip with genes keeps them as a cut (its length, its hook, told apart from the hook the clip
        // shows: a master's drawn one, not an AI clip's own); any other cut is the editor's
        const genes = genesOfEditorCut(desktop.meta ? { genes: desktop.meta.genes, hook: shownHookOf(desktop.meta) } : null, { mode: desktop.meta?.mode ?? source.mode ?? null, durationSec: result.durationSec, copy: { hook: cutHookOf(hook, desktop.meta) /* --- question-gene --- */, caption, hashtags } });
        const meta: LibraryMeta = { title: desktop.meta?.title ?? name, mode: desktop.meta?.mode ?? source.mode ?? "", seed: desktop.meta?.seed ?? source.seed ?? 0, link: desktop.meta?.link ?? "", platform: "tiktok", hook, caption, hashtags, queueJobId: editCutJobId(desktop.meta?.queueJobId), ...(cut ? { cut } : {}), ...(fanMade ? { fanMadeBurned: true } : {}) /* --- badge-safe --- a Fight League cut carries the badge, drawn or kept */, genes };
        await desktop.bridge.render.save({ jobId, folder: "", name: name.replace(/\.[a-z0-9]+$/i, ""), extension: result.format.extension, data: await blobBytes(result.blob), durationSec: result.durationSec, transcode: null, meta });
        desktop.onSaved?.();
        where = "saved";
        // --- cut-reedit --- the Publish clip is that Library item: a cut of it in the block stays under the same job
        // (--- insights --- with the cut's hook and genes: a trim of it is a cut of those genes)
        library = publishLibraryOf(meta);
      } else downloadExport(result.blob, result.format.extension, name.replace(/\.[a-z0-9]+$/i, ""));
      const cutClip = offerPublishClip({ blob: result.blob, name, source: "edit", durationSec: result.durationSec, mode: source.mode ?? null, game: source.game ?? null /* --- lab-stage-name --- (the cut keeps its clip's game) */, seed: source.seed ?? null, botClipId: source.botClipId ?? null, loopCaption: source.loopCaption ?? null, library });
      setPublishClipMarks(cutClip.id, cutMarks(kit, result.spec)); // --- post-kit --- (its cover stays before the end card and the verdict)
      setPublishClipKit(cutClip.id, { ...kit, watermarked: result.watermarked || kit?.watermarked }); // --- post-kit ---
      setRender({ status: "done", result, where });
    } catch (err) {
      setRender({ status: "error", message: failureText(err, t) });
    } finally {
      abortRef.current = null;
      setSaving(false);
    }
  }, [source, fitted, card, fanMade, cutFile, fanMadeBurned, desktop, t, kit, ownQuestion]);

  const number = (key: ClipEditNumberKey, label: string, format: (v: number) => string, sourceTop?: number) => {
    // --- review fix (unlimited-sizes) --- the comfort range, then the wide track: to the source's own end for the start and the
    // length (the track only: a typed length past the file is cut at its end), to a cut's longest file for the card, on for the
    // crop-in; the number field takes any value from the spec's floor up (parseClipEdit())
    const { range, top } = clipEditTrack(key, sourceTop);
    const waits = unread && (key === "startSec" || key === "lengthSec"); // (1.21.1) their room stays, so nothing moves as they come
    // --- plate-redesign --- (the studio's own slider row: the name, its value with the unit in the field, the track under them)
    // --- clip-a11y --- the track's name is the label alone (it does not change on every step) and the value is said as it is shown
    return (
      <div className={waits ? "[&_[data-field-unit]]:invisible [&_input]:invisible [&_label>:last-child]:invisible" : undefined}>
        <SliderRow settingKey={`clipEdit:${key}`} label={label} value={fitted[key]} range={range} top={top} display={format(fitted[key])} valueText={format(fitted[key])} onChange={(v) => set(key, v)} rules={{ min: CLIP_EDIT_RANGES[key].min }} disabled={busy} testId={`clip-edit-${key}`} fieldTestId={`clip-edit-${key}-value`} />
      </div>
    );
  };

  const sec = (v: number) => t("seconds", { sec: v.toFixed(1) });
  const canRender = durationSec !== null && !openError && !rendering && !suggesting;
  // --- ai-cut --- the one error slot: a render that failed, else a proposal that did
  const errorMessage = render.status === "error" ? render.message : suggestion.status === "error" ? suggestion.message : null;
  // --- clip-a11y --- the live region's words while it renders: the phase and the progress in quarters, never every frame
  const live = render.status === "rendering" ? liveProgress(render.progress) : null;
  const progressText = !live ? "" : live.phase === "frames" ? t("framesLive", { percent: live.percent }) : t(`phase.${live.phase}`, { frame: 0, frames: 0, percent: live.percent });
  // the render's outcome and the AI's answer, shown in their lines below and said through the one live region
  const doneText = render.status === "done" ? `${t(render.where === "saved" ? "savedLibrary" : "downloaded", { sec: render.result.durationSec.toFixed(1), mb: (render.result.blob.size / 1048576).toFixed(1) })}${render.result.watermarked ? ` ${t("watermarked")}` : ""}` : "";
  // --- ai-cut --- a model may leave its summary out: the line then says the cut is set, never a bare "AI: "
  const suggestedText = suggestion.status !== "done" ? ruleText /* --- cut-keeps-ending --- */ : suggestion.summary.trim() ? t("suggested", { summary: suggestion.summary.trim() }) : t("suggestedPlain");
  // --- clip-a11y --- the region stays mounted and only its words change (one inserted already filled is often not read): the
  // render's progress, the AI being asked, then the newest answer. The lines below carry no role, so nothing is read twice.
  const liveText = rendering ? progressText : suggesting ? t("suggesting") : latest === "suggest" ? suggestedText : doneText;
  const percent = render.status === "rendering" ? Math.round(render.progress.progress * 100) : 0;

  return (
    <Dialog title={t("title")} closeLabel={t("close")} onClose={onClose} placement="center" id="clip-editor" bodyClassName="p-4 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:gap-6" data-testid="clip-editor" data-clip-editor={render.status}>
        <div className="space-y-2 mx-auto">
          <canvas ref={canvasRef} width={CLIP_EDIT_OUTPUT.width * PREVIEW_SCALE} height={CLIP_EDIT_OUTPUT.height * PREVIEW_SCALE} className="bg-black border border-line-strong w-[200px] sm:w-[270px] h-auto" aria-label={t("previewAlt")} />
          {/* --- cut-keeps-ending --- the run's ending on the scrub bar: its word over the track and a tick on it while the cut holds
              it (the word's row is there whenever an ending is known, so nothing moves when the tick comes and goes; the tick
              follows the thumb's travel, 14 px with a mouse and 24 px on a touch screen) */}
          <div className="[--thumb:14px] [@media(pointer:coarse)]:[--thumb:24px]">
            {endingSec !== null && (
              <div className="relative h-3.5" aria-hidden="true">
                <span className={`absolute top-0 -translate-x-1/2 text-xs leading-none text-ink-2 whitespace-nowrap ${markAt === null ? "invisible" : ""}`} style={{ left: `clamp(1rem, calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${markAt ?? 0}), calc(100% - 1rem))` }} data-testid="clip-edit-ending-mark" data-ending-sec={endingSec.toFixed(1)} data-in-cut={markAt !== null}>
                  {t("endingMark")}
                </span>
              </div>
            )}
            <div className="relative flex">
              <input type="range" min={0} max={timeline.totalSec} step={1 / CLIP_EDIT_OUTPUT.fps} value={Math.min(scrub, timeline.totalSec)} disabled={rendering || durationSec === null} onChange={(e) => setScrub(Number(e.target.value))} className="w-full" aria-label={t("scrub")} aria-valuetext={sec(Math.min(scrub, timeline.totalSec))} data-testid="clip-edit-scrub" />
              {endingSec !== null && <span aria-hidden="true" className={`pointer-events-none absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-ink ${markAt === null ? "invisible" : ""}`} style={{ left: `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${markAt ?? 0})` }} />}
            </div>
          </div>
          <p className="text-xs text-ink-3 text-center tabular-nums" data-testid="clip-edit-time">
            {unread ? (openError ? "\u00a0" : t("phase.prepare")) : `${sec(Math.min(scrub, timeline.totalSec))} / ${sec(timeline.totalSec)}`}
            {durationSec !== null && <span> · {t("sourceLength", { sec: durationSec.toFixed(1) })}</span>}
          </p>
        </div>

        <div className="space-y-3 min-w-0">
          <p className="text-xs text-ink-3 leading-snug" data-testid="clip-edit-intro">
            {cutFile ? t("cutFileNote") : t("intro")}
          </p>
          {openError && (
            <p className="text-xs text-danger" role="alert">
              {failureText(openError.error, t)}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* (the source's own end is the start's and the length's track top, never a cap on the value) */}
            {number("startSec", t("start"), sec, durationSec ? Math.max(0, durationSec - 1) : undefined)}
            {number("lengthSec", t("length"), sec, durationSec ? Math.max(CLIP_EDIT_RANGES.lengthSec.min, durationSec - fitted.startSec) : undefined)}
            {/* --- cut-reedit --- a cut file shows its crop-in and card already: only its start and length are set here */}
            {!cutFile && number("zoom", t("zoom"), (v) => `${Math.round((v - 1) * 100)} %`)}
            {!cutFile && number("cardSec", t("card"), sec)}
          </div>
          {/* --- cut-keeps-ending --- the rule's cut on demand and the cut remembered before (when there is one), then one slot for
              what the cut keeps, or for a cut that leaves the ending out with the way back */}
          {ruleShown && (
            <div className="flex flex-wrap gap-2">
              <button ref={suggestCutRef} type="button" disabled={busy} onClick={() => fileBeats && ruleTool(ruleCut(fileBeats, specRef.current), ruleCutParts(fileBeats))} className={ghostBtn} data-testid="clip-edit-suggest-cut">
                {t("suggestCut")}
              </button>
              {hadStored && (
                <button type="button" disabled={busy} onClick={() => ruleTool({ ...specRef.current, startSec: remembered.startSec, lengthSec: remembered.lengthSec }, { ...fromRuleRef.current, startSec: false, lengthSec: false })} className={ghostBtn} data-testid="clip-edit-last-cut">
                  {t("lastCut")}
                </button>
              )}
            </div>
          )}
          {/* (--- review fix --- the slot's layers share one grid cell, so it is as tall as its tallest state at every width, on a
              touch screen and in every language: the warning with Keep the ending is there unseen while the line shows, and
              nothing below moves when one turns into the other) */}
          {ruleShown && (
            <div className="grid text-xs" data-testid="clip-edit-cut-slot">
              {endingSec !== null && (
                <div aria-hidden="true" className="invisible [grid-area:1/1] flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <p>{[warnText("before", endingSec), warnText("after", endingSec)].reduce((a, b) => (b.length > a.length ? b : a))}</p>
                  <button type="button" tabIndex={-1} className={ghostBtn}>
                    {t("keepEnding")}
                  </button>
                </div>
              )}
              {suggestedText && (
                <p className="[grid-area:1/1] self-center text-xs text-ink-2" data-testid="clip-edit-suggested">
                  {suggestedText}
                </p>
              )}
              {warn && (
                <div className="[grid-area:1/1] flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <p className="text-warn" role="alert" data-testid="clip-edit-ending-warning">
                    {warnText(place === "after" ? "after" : "before", endingSec)}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      ruleTool(keepEnding(specRef.current, fileBeats, durationSec ?? 0), { ...fromRuleRef.current, startSec: true });
                      suggestCutRef.current?.focus(); // (the warning and this button go: the focus stays in the cut's tools)
                    }}
                    className={ghostBtn}
                    data-testid="clip-edit-keep-ending"
                  >
                    {t("keepEnding")}
                  </button>
                </div>
              )}
            </div>
          )}
          {!cutFile && (
            <>
              <label className="block text-sm text-ink-2 space-y-1.5">
                <span>{t("hook")}</span>
                <input type="text" value={spec.hook} maxLength={CLIP_EDIT_TEXT_MAX} disabled={busy} onChange={(e) => set("hook", e.target.value)} placeholder={t("hookPlaceholder")} className={`${inputClass} w-full`} data-testid="clip-edit-hook" />
              </label>
              <div className="flex flex-wrap gap-x-4">
                {HOOK_IDEAS.map((idea) => (
                  <button key={idea} type="button" disabled={busy} onClick={() => set("hook", t(`ideas.${idea}`))} className={rowBtn}>
                    {t(`ideas.${idea}`)}
                  </button>
                ))}
              </div>
              <label className="block text-sm text-ink-2 space-y-1.5">
                <span>{t("url")}</span>
                <input type="text" value={spec.url} maxLength={CLIP_EDIT_TEXT_MAX} disabled={busy} onChange={(e) => set("url", e.target.value)} placeholder={DEFAULT_CLIP_EDIT.url} className={`${inputClass} w-full`} data-testid="clip-edit-url" />
              </label>
            </>
          )}

          {/* --- clip-a11y --- the bar is a progressbar and its line changes every few frames, so neither is live: the region
              below stays mounted and changes only with the phase or a quarter of the render */}
          {render.status === "rendering" && (
            <div className="space-y-1">
              <div className="h-0.5 overflow-hidden bg-surface-3" role="progressbar" aria-label={t("progressLabel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} data-testid="clip-edit-progress">
                <div className="h-full bg-ink transition-[width]" style={{ width: `${percent}%` }} />
              </div>
              <p className="text-xs text-ink-3 tabular-nums">{t(`phase.${render.progress.phase}`, { frame: render.progress.frame, frames: render.progress.frames, percent })}</p>
            </div>
          )}
          <p className="sr-only" role="status" aria-live="polite" data-testid="clip-edit-live">
            {liveText}
          </p>
          {render.status === "done" && (
            <p className="text-xs text-ink-2" data-testid="clip-edit-done">
              {doneText}
            </p>
          )}
          {/* --- ai-cut --- the AI's answer, under its button's row as before (--- cut-keeps-ending --- the rule, never beside the AI, has its slot above) */}
          {!ruleShown && suggestion.status === "done" && (
            <p className="text-xs text-ink-2" data-testid="clip-edit-suggested">
              {suggestedText}
            </p>
          )}
          {errorMessage && (
            <p className="text-xs text-danger" role="alert" data-testid="clip-edit-error">
              {errorMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {/* --- cut-cancel --- the same button while the file is saved (a keyboard user keeps the focus), aria-disabled, no click */}
            {rendering ? (
              <button type="button" className={ghostBtn} aria-disabled={saving || undefined} onClick={saving ? undefined : () => abortRef.current?.abort()} data-testid="clip-edit-cancel">
                {saving ? t("saving") : t("cancel")}
              </button>
            ) : (
              <button type="button" className={primaryBtn} disabled={!canRender} onClick={() => void start()} data-testid="clip-edit-render">
                {desktop ? t("renderSave") : t("renderDownload")}
              </button>
            )}
            {/* --- ai-cut --- only in the Windows app, once the source is open: the local AI proposes the cut. --- clip-a11y --- While
                it is asked (or a render runs) the button is aria-disabled with no click, never natively disabled, which would drop
                a keyboard user's focus to the dialog */}
            {desktop?.suggest && durationSec !== null && (
              <button type="button" className={ghostBtn} aria-disabled={busy || undefined} aria-busy={suggesting} onClick={busy ? undefined : () => void suggest()} data-testid="clip-edit-suggest">
                {suggesting ? t("suggesting") : t("suggest")}
              </button>
            )}
            {render.status === "done" && (
              <button type="button" className={ghostBtn} onClick={() => downloadExport(render.result.blob, render.result.format.extension, editFileName(source.name).replace(/\.[a-z0-9]+$/i, ""))}>
                {t("downloadAgain")}
              </button>
            )}
            <button type="button" className={`${rowBtn} px-2`} onClick={onClose}>
              {t("close")}
            </button>
          </div>
          <p className="text-xs text-ink-3 leading-snug">{t("tip")}</p>
        </div>
      </div>
    </Dialog>
  );
}
