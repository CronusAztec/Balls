"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Button from "@/components/ui/Button";
import WatermarkBadge from "@/components/billing/WatermarkBadge";
import { IconCheck, IconClose, IconCopy, IconDownload, IconUpload } from "@/components/ui/icons";
import { fastExportDoneLine, type FastExportState } from "../sections/FastExportSection";
import { downloadExport } from "@/lib/recording/fastRender";
import { EXPORT_BASE_NAME, recordingExtension } from "@/lib/recording/recorder";
import { formatBytes } from "@/lib/project";
import { pageWritten, withPageNumbers } from "@/lib/pageNumbers"; // --- plate-redesign ---
import { modeNeighbours, OPEN_SETTING_EVENT } from "@/lib/siteDesign";
import { focusExportCancel } from "./exportFocus"; // --- second-opening ---
import { StageModeContext, stepToMode } from "./StageStrip";

/*
 * --- export-result --- (round four S2.2) What a finished clip offers, the same on every screen: a fast export and Record Video
 * end with one result, over the foot of the stage, until it is closed. The file's name, its length (a recording's is not
 * known) and size, the done line a fast export has always said ("Exported a 4.0 s WEBM in 1.4 s …"), Download again, Copy
 * link to this run (while the page's settings are still the clip's: the link is those settings and the clip's seed),
 * Publish (opens the Publish block, which lists the clip) and Close. The page sets it (Simulator.tsx) and never scrolls for
 * it: the fast export's card under the bar scrolled a 1280 × 720 laptop's stage under the header and lay wholly behind a
 * phone's open sheet, and a recording said nothing at all.
 * Where it shows is globals.css's: beside the desk (a laptop, a phone held sideways at 768 px and up) a card of one or two
 * rows over the bottom of the stage frame, under the "Link copied" chip; on a phone or a portrait tablet with the sheet
 * closed one row fixed in the run-end dock's place above the tab rail (the dock yields to it); with the sheet open the same
 * row at the foot of the stage, right above the transport bar. Download again, Copy link and Close are icons named by their
 * labels, so a laptop's card keeps to two rows; Publish keeps its word but on a narrow row, and there the done line follows
 * the size on the row's second line, cut short. A short row cuts the file's name, never its extension. A batch's clips are the
 * batch's (its block names, zips and lists them): they set no result. The testids of the fast export's card it replaces
 * (fast-export-result, fast-export-file, fast-export-publish) are kept. No Web Share of the file (D19: no free Share).
 * (S2 review) A run that begins takes the result away, and a run that ends takes away a result of another run (the page,
 * through the reducer below): an old result hid the next run's end on a phone and lay over its canvas on a laptop. Where the
 * row cuts the done line short (a phone, a narrow card) a tap on the words shows it whole. Close from the keyboard hands the
 * focus back to the control that made the clip, or to the bar's Fast export, never to the page.
 * --- plate-redesign --- From 1024 px it stands in the notes column (`column`): the frame beside it is the clip's own plate and
 * nothing lies over the picture. The file's name, two ruled rows (its length and size, how it was made), Download again
 * (solid once the run is over, when no other button in view is: `lead`) and the other ways on as text links. It takes the run
 * end's place there, as it takes the dock's on a phone, and gives it back once closed. Below 1024 px it is the one row it was.
 * --- check-on-result --- A fast export that stopped before its run's end says so in one line, with a link to Clip check
 * (lib/insights/clipCheck.ts clipCutsRun: a fact about the file, never a fault, and nothing is held back for it). --- recording-cut ---
 * So does a recording its Clip Length ended before the run did. One the visitor stopped, a whole-loop cut and a race have no such line. On a phone's row the line stands in the file name's place, underlined as what a press opens, and the tap that
 * shows the done line whole shows the name and the link too. A folded row keeps its links in the Tab order: the focus on one opens
 * the row (it was a tap alone, and neither link could be reached from the keyboard).
 * --- second-opening --- A fast export whose picture opens with a question offers Same run, other opening: the same run exported once
 * more with another line in the question's place, so there are two files to try that differ in one thing. Its own result says the line
 * it opens with. A text link, never a second solid button; on a phone's row it stands in the file name's place.
 */

/** --- second-opening --- The file name of the second clip of a run, beside the first one's EXPORT_BASE_NAME. */
export const OPENING_BASE_NAME = `${EXPORT_BASE_NAME}-opening-2`;

type FastDone = Extract<FastExportState, { status: "done" }>;

/** A finished clip, as the result shows it (null: none, or closed). */
export interface ExportResultState {
  source: "fast" | "recording";
  /** The downloaded file's name. */
  name: string;
  /** The clip's length in seconds; null for a recording (the recorder does not know it: PublishClip.durationSec is null too). */
  durationSec: number | null;
  bytes: number;
  extension: string;
  /** A fast export's outcome, for its done line; null for a recording, which has none. */
  detail: FastDone | null;
  /** The run's seed for Copy link to this run (null: a race, whose link carries none). */
  seed: number | null;
  /** The clip's settings as its link writes them (settingsToSearchParams): Copy link to this run is offered while the page's are the same. */
  linkKey: string;
  /** The fast export sealed the watermark into the clip (null: not known, a recording: the tag follows the licence). */
  watermarked: boolean | null;
  /** (1.21.1) The speeds a recording played at, in their order, when one was not 1x: the file plays that fast too. */
  speeds?: readonly number[];
  /** (1.21.1) The run-end card's Export this run made it: a press from the keyboard goes on to the result (below). */
  runEnd?: boolean;
  /** --- check-on-result --- The clip stopped before its run ended (absent: it did not, or nobody asked: a recording the visitor stopped, a race). */
  cut?: boolean;
  /** --- second-opening --- What a fast export needs to render the same run again: the length asked for and its race's key. */
  run?: OpeningRun;
  /** --- second-opening --- The line this clip opens with in the place of the page's (absent: the page's own, any other clip). */
  opening?: string;
  blob: Blob;
}

/** --- second-opening --- */
export interface OpeningRun {
  clipSec: number;
  raceKey?: string;
  /** --- fight-question --- The question the run asks by itself (Simulator.tsx ownQuestionOf): a fight's names its fighters. */
  own?: string;
}

export type ExportResultAction =
  | { type: "fast"; batch: boolean; done: FastDone; blob: Blob; seed: number | null; linkKey: string; watermarked: boolean; runEnd?: boolean; cut?: boolean; run?: OpeningRun; opening?: string /* --- second-opening --- */ }
  | { type: "recording"; blob: Blob; seed: number | null; linkKey: string; speeds?: readonly number[]; cut?: boolean /* --- recording-cut --- */ }
  /** A new clip is being made (a fast export, a recording, a batch's job): the last one's result goes. */
  | { type: "start" }
  /** --- export-result --- (S2 review) A run begins (Start, Restart Simulation, New run, a mode picked and played): the result goes. */
  | { type: "run" }
  /** A run ends: a result of another run (another seed, or other settings) goes, so that run's own end shows. */
  | { type: "ended"; seed: number | null; linkKey: string }
  | { type: "close" };

/**
 * The result after `action`: a fast export's or a recording's clip, nothing for a batch's (the last result stays), none once
 * closed, once a run begins, or once a run of another seed or other settings ends (the clip of the run that ended stays).
 */
export function exportResultReducer(state: ExportResultState | null, action: ExportResultAction): ExportResultState | null {
  switch (action.type) {
    case "fast":
      if (action.batch) return state;
      return { source: "fast", name: `${action.opening ? OPENING_BASE_NAME : EXPORT_BASE_NAME}.${action.done.extension}`, durationSec: action.done.durationSec, bytes: action.done.bytes, extension: action.done.extension, detail: action.done, seed: action.seed, linkKey: action.linkKey, watermarked: action.watermarked, ...(action.runEnd ? { runEnd: true } : {}), ...(action.cut ? { cut: true } : {}) /* --- check-on-result --- */, ...(action.run ? { run: action.run } : {}), ...(action.opening ? { opening: action.opening } : {}) /* --- second-opening --- */, blob: action.blob };
    case "recording": {
      const extension = recordingExtension(action.blob.type); // (the recorder's own download name: never .mp4 for VP9 in MP4)
      return { source: "recording", name: `${EXPORT_BASE_NAME}.${extension}`, durationSec: null, bytes: action.blob.size, extension, detail: null, seed: action.seed, linkKey: action.linkKey, watermarked: null, ...(action.speeds?.some((speed) => speed !== 1) ? { speeds: action.speeds } : {}), ...(action.cut ? { cut: true } : {}) /* --- recording-cut --- */, blob: action.blob };
    }
    case "ended":
      return state && state.seed === action.seed && state.linkKey === action.linkKey ? state : null;
    case "start":
    case "run":
    case "close":
      return null;
  }
}

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/** The result of the last clip. `onCopyLink` null: the page's settings are no longer the clip's, so no link can replay it. */
export default function ExportResult({ result, onCopyLink, onClose, column = false, lead = false, onNewRun = null, next = false, onOtherOpening = null }: { result: ExportResultState; /** --- second-opening --- Exports the same run with another opening line (null: this clip has none to offer) */ onOtherOpening?: (() => void) | null; onCopyLink: (() => void) | null; onClose: () => void; /** --- plate-redesign --- in the notes column, from 1024 px */ column?: boolean; /** Download again is the one solid button (the bar's is not) */ lead?: boolean; /** The run has ended with its seed pinned: New run, as the run end offers it (null: not) */ onNewRun?: (() => void) | null; /** The run has ended: Next mode, as the run end offers it */ next?: boolean }) {
  const locale = useLocale();
  const t = withPageNumbers(useTranslations("FastExport"), locale);
  const sim = useTranslations("Simulator");
  const controls = useTranslations("Controls");
  // (Copy link to this run turns into a tick for 2 s, as the run-end dock's does: the "Link copied" chip may be off the screen)
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  // (1.21.1) a recording at another speed than 1x says so: after a run that ended at 8x the bar's speeds are gone, Record Video
  // still records at 8x (on purpose), and a 4 s file held 32 s of play with no word of it. The speed stands before the size too,
  // where no row cuts it
  const speeds = result.speeds?.map((speed) => `${speed}x`).join(", ");
  const line = result.detail ? fastExportDoneLine(t, result.detail) : speeds ? t("recordedAt", { speeds }) : null;
  // --- plate-redesign --- the length and the size with the page's decimal mark ("15,2 s · 8,4 MB" in Polish and Spanish)
  const length = result.durationSec === null ? null : pageWritten(`${one(result.durationSec)} s`, locale);
  const size = pageWritten(formatBytes(result.bytes), locale);
  const dot = result.name.lastIndexOf(".");
  const icon = "min-w-8 shrink-0 [@media(pointer:coarse)]:min-w-11";
  // (S2 review) where the row cuts the done line short, a tap on the words shows it whole (globals.css), and another cuts it again
  const [whole, setWhole] = useState(false);
  // (S2 review) Close pressed while the result has the focus (from the keyboard) hands it to the control that made the clip
  // (the bar's Fast export or Record Video keeps the focus through its clip), else to the bar's Fast export or its first
  // button: the focus fell to the page. A tap that gives no focus moves none.
  const root = useRef<HTMLDivElement>(null);
  const maker = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const at = document.activeElement;
    maker.current = at instanceof HTMLElement && at.closest(".studio-transport") ? at : null;
    // (1.21.1) Export this run pressed from the keyboard: its focus waits on the export's Cancel, then on the bar's Fast export
    // (RunEndCard.tsx, FastExportSection.tsx), and the result stands before the bar in the page, so Publish was 107 Tabs on. The
    // focus goes on to the result, whose buttons are the next Tabs. Only from there: a visitor who has moved the focus since,
    // or pressed with a mouse or a finger (no focus ring), keeps it, and the bar's own Fast export keeps its own
    if (result.runEnd && maker.current?.closest("[data-fast-export]") && maker.current.matches(":focus-visible")) root.current?.focus({ preventScroll: true });
  }, [result]);
  const close = () => {
    const held = !!root.current?.contains(document.activeElement);
    onClose();
    if (!held) return;
    window.requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const bar = document.querySelector(".studio-transport");
      const to = [maker.current, bar?.querySelector<HTMLElement>("[data-fast-export] button"), bar?.querySelector<HTMLElement>("button")].find((b) => !!b && b.isConnected && !(b as HTMLButtonElement).disabled);
      to?.focus({ preventScroll: true });
    });
  };
  // --- plate-redesign --- (in the notes column the result stands where the run's end does: its New run and Next mode stay)
  const studio = useTranslations("SiteRedesign.studio");
  const modes = useTranslations("Modes");
  const mode = useContext(StageModeContext);
  const after = next && mode ? (modeNeighbours(mode)?.next ?? null) : null;
  const publish = () => window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: "publish" }));
  // --- check-on-result ---
  const check = useTranslations("ClipCheck");
  // --- second-opening ---
  const openWords = result.opening ? <span className="export-result-opening-words">{t("resultOpening", { line: result.opening })} </span> : null;
  const otherOpening = (look: string) => onOtherOpening && (
    <button
      type="button"
      className={look}
      onClick={(e) => {
        e.stopPropagation(); // (a tap on the row's words opens and folds it)
        const button = e.currentTarget;
        const held = document.activeElement === button;
        onOtherOpening();
        if (held) focusExportCancel(button);
      }}
      data-testid="export-result-other"
    >
      {t("resultOther")}
    </button>
  );
  // --- end second-opening ---
  const note = result.cut || openWords ? (
    <p className="export-result-note" data-testid="export-result-note">
      {openWords}
      {result.cut && <span className="export-result-note-words">{check("cut")}</span>}{" "}
      {result.cut && onCopyLink && ( // (the check plays the run on the stage: offered while the page's settings are still the clip's)
        <button
          type="button"
          className="text-link cursor-pointer"
          onClick={(e) => {
            e.stopPropagation(); // (a tap on the row's words opens and folds it)
            window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: "clipCheck" }));
          }}
          data-testid="export-result-check"
        >
          {check("checkEnding")}
        </button>
      )}
    </p>
  ) : null;
  // --- end check-on-result ---
  // --- plate-redesign --- (the notes column: the same words, buttons and order, ruled rows and text links)
  if (column) {
    const link = "text-link cursor-pointer text-left text-sm";
    return (
      <div ref={root} tabIndex={-1} className="export-result-notes" role="status" data-testid="fast-export-result" data-export-source={result.source} data-export-seed={result.seed}>
        <div className="export-result-text">
          <p className="export-result-name" data-testid="fast-export-file" title={result.name}>
            <span className="export-result-base">{result.name.slice(0, dot)}</span>
            <span className="shrink-0">{result.name.slice(dot)}</span>
          </p>
          <p className="export-result-sub">
            <span className="export-result-meta num">
              {length && `${length} · `}
              {speeds && `${speeds} · `}
              {size}
              {result.watermarked !== false && <WatermarkBadge compact quiet /* (the foot line under the bar says it in words) */ />}
            </span>
          </p>
          {line && <p className="export-result-line">{line}</p>}
          {note}
        </div>
        <Button block size="md" variant={lead ? "primary" : "secondary"} onClick={() => downloadExport(result.blob, result.extension, result.name.slice(0, dot))} icon={<IconDownload size={16} />} data-testid="export-result-save">
          {t("resultSave")}
        </Button>
        <div className="run-end-links">
          {onCopyLink && (
            <button type="button" onClick={onCopyLink} className={link} data-testid="export-result-copy">
              {sim("copyRunLink")}
            </button>
          )}
          <button type="button" onClick={publish} className={link} data-testid="fast-export-publish">
            {controls("publish")}
          </button>
          <button type="button" onClick={close} className={link} data-testid="export-result-close">
            {t("resultClose")}
          </button>
          {otherOpening(link) /* --- second-opening --- */}
          {/* (last: Save, Copy link, Publish and Close keep their order for the Tab key) */}
          {onNewRun && (
            <button type="button" onClick={onNewRun} title={sim("newRunTip")} className={link}>
              {sim("newRun")}
            </button>
          )}
          {after && mode && (
            <button type="button" onClick={() => stepToMode(after, mode)} className={link} data-testid="export-result-next">
              {studio("nextMode", { name: modes(`${after}.name`) })}
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div ref={root} tabIndex={-1} className="export-result" role="status" data-testid="fast-export-result" data-export-source={result.source} data-export-seed={result.seed} data-whole={whole || undefined}>
      <IconCheck size={16} className="export-result-tick text-ok" />
      {/* (--- check-on-result --- a link the folded row hides opens it as the focus gets there; only from the keyboard: a press that grew the row would miss its button) */}
      <div className="export-result-text" onClick={line || note || onOtherOpening ? () => setWhole((w) => !w) : undefined} onFocus={(e) => e.target.matches(":focus-visible") && setWhole(true)}>
        <p className="export-result-name" data-testid="fast-export-file" title={result.name}>
          {/* a short row cuts the name, never its extension: "jumpingballslive-ex….webm" */}
          <span className="export-result-base">{result.name.slice(0, dot)}</span>
          <span className="shrink-0">{result.name.slice(dot)}</span>
        </p>
        {note}
        {otherOpening("export-result-other text-link cursor-pointer") /* --- second-opening --- */}
        {/* --- second-opening --- (a tap here is the row's own: a phone hands a tap to the nearest thing that takes one, and that was the link above) */}
        <p className="export-result-sub" onClick={onOtherOpening ? () => {} : undefined} title={line ?? undefined}>
          <span className="export-result-meta num">
            {length && `${length} · `}
            {speeds && `${speeds} · `}
            {size}
            {result.watermarked !== false && <WatermarkBadge compact quiet /* --- free-watermark --- (a Free clip carries the watermark: said, not drawn, as in the notes column) */ />}
          </span>
          {line && <span className="export-result-line">{line}</span>}
        </p>
      </div>
      <div className="export-result-actions">
        <Button size="sm" variant={lead ? "primary" : "secondary"} onClick={() => downloadExport(result.blob, result.extension, result.name.slice(0, dot))} aria-label={t("resultSave")} title={t("resultSave")} icon={<IconDownload size={16} />} className={icon} data-testid="export-result-save" />
        {onCopyLink && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              onCopyLink();
              setCopied(true);
            }}
            aria-label={sim("copyRunLink")}
            title={sim("copyRunLink")}
            icon={copied ? <IconCheck size={16} className="text-ok" /> : <IconCopy size={16} />}
            className={icon}
            data-testid="export-result-copy"
          />
        )}
        <Button size="sm" variant="secondary" onClick={publish} aria-label={controls("publish")} title={controls("publish")} icon={<IconUpload size={16} />} className="shrink-0 [@media(pointer:coarse)]:min-w-11" data-testid="fast-export-publish">
          <span data-result-word="">{controls("publish")}</span>
        </Button>
        <Button size="sm" variant="ghost" onClick={close} aria-label={t("resultClose")} title={t("resultClose")} icon={<IconClose size={16} />} className={icon} data-testid="export-result-close" />
      </div>
    </div>
  );
}
