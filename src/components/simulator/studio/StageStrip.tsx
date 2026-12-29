"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { OPEN_SETTING_EVENT, aspectRatioLabel, modeNeighbours } from "@/lib/siteDesign";
import { rememberRecentMode } from "@/lib/modeRecent";
import type { ModeId } from "@/lib/physics/types";
import { pageSeconds } from "@/lib/pageNumbers"; // --- plate-redesign ---
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconShuffle } from "@/components/ui/icons";

/*
 * --- site-redesign --- The stage's top strip: the mode (a button that opens the mode picker), then mono readouts like a
 * hardware display – the run's seed, the elapsed time against the clip length, the export format and the frame rate. The
 * elapsed-time span is the page's own timer (Simulator.tsx writes into it every 100 ms), the first `.tabular-nums` of the
 * page as it always was.
 * --- studio-fit --- Two small arrows after the mode button step to the previous and the next mode in the wall's order
 * (the event a mode card sends; each arrow is named after the mode it leads to). The time and the format are buttons too:
 * each opens its setting in Recording (OPEN_SETTING_EVENT, answered by the panel with the palette's jump). The panel hands
 * the current mode in through StageModeContext, so the page needs no new prop.
 * --- frame-guide --- A toggle after the format shows what the clip records on the stage: the centred square the recorder
 * and the fast export keep (lib/recording/recorder.ts drawRecordingFrame), the rest of the stage dimmed. It marks the studio
 * (data-frame-guide) and globals.css draws the guide over the stage frame: a page overlay, never on the canvas, so never
 * recorded. The choice is a per-visitor convenience kept in this browser (read after mounting, never needed).
 * (round four S4.2, owner decision D6) A visitor who never chose sees it wherever the clip is 9:16 (data-frame-guide="auto");
 * a stored "on" shows it for every format, a stored "off" wins, and no new value is stored. It shows only where its toggle
 * does (globals.css: a stage column of 38rem and wider), so a phone never gets a guide it cannot turn off.
 * --- clip-end-mark --- (round four S4.2, idea 9) The clock's clip length turns the accent colour from the second the clip ends
 * (writeRunClock below, the clock's one writer: data-clip-past on the TIME button). Colour only: the readout keeps its width.
 * --- strip-names --- (round two C6, Q2, site-missed-10, Q7) The mode's name takes the strip's free width before anything
 * else gives way: it has no cap of its own, and the seed, the frame rate and the format's long form show only where the
 * stage column has room for them beside the longest name of the three languages (the container queries below, measured
 * with the running clock and a ten-digit pinned seed). Below 46rem the MODE eyebrow goes and the name may take two lines of
 * small text, below 26rem the TIME word is left to screen readers (the clock "1:14.0 / 30s" says what it is), below 24rem
 * the chevron goes too, so all 50 names show whole from a 360 px phone up while a run plays, a clock under ten minutes
 * against a clip of up to 120 s; a longer one still ends in an ellipsis, its title the whole name. On a touch screen every
 * button of the strip is 44 px wide and tall (the site's own rule), and the arrows are named for what they do: "Next mode:
 * Wave Tank". The strip keeps its height, so the stage frame, and with it the world a seed plays in
 * (lib/simulation/world.ts), keeps its shape.
 * --- strip-fit --- (round two C-g4 review) Those widths are the worst name's of three languages, so they hid the seed and
 * the frame rate in 1280 × 800 and 1366 × 768 windows for every mode, where most names leave room for them. The strip now
 * measures the name it shows (fitStrip): it marks itself data-fit="wide" when the name stays whole with the readouts at
 * their earlier widths (the seed from 46rem, the frame rate from 50rem, the format's long form from 60rem), "seed" when it
 * does with the seed alone, and nothing when neither fits, which leaves the widths above (globals.css draws all three).
 * It measures with the readouts at their widest while a run plays (a clock of 9:59.9, a ten-digit seed, a three-digit
 * rate), so a readout never comes or goes during a run, only with the mode, the clip length, the format, the strip's width
 * or the fonts. With a mouse the MODE word and the one-line name come from 42.5rem (a 1024 px window), where a touch
 * screen's 44 px buttons leave them room only from 46rem.
 * --- plate-redesign --- From 1024 px (`notes`) the strip is the head of the notes column beside the stage frame, not a row
 * above it: the run's clock in narrow 72 px figures (the same span, the page's own timer; a red dot before it while a clip
 * is recorded), whatever the page puts under it (the state line, a finished run's Export), then the run's facts as ruled
 * rows: the mode with Change mode and the two arrows, the seed, the clip length and the format (each opens its setting, as
 * the strip's TIME and FORMAT did), and the frame rate. Sentence case, no caps labels. The frame is the format's own shape
 * there, so there is no guide to switch and no guide is drawn.
 * Below 1024 px the strip is two things. The row: one row of 44 px above the frame (beside it on a sideways
 * screen, over the panel), with the mode's name (the picker's way in, the strip's first button as ever), the two arrows and
 * the run's clock. The clock is a button there: it opens the run's notes, a sheet the panel draws (Controls.tsx hands its
 * state in through StageNotesContext). `layout="facts"`: the head of that sheet, the state line and the same ruled rows as the
 * notes column, without the mode (the row names it). The frame is the format's shape below 1024 px too, so the dashed
 * guide and its toggle are gone at every width, and so is the old strip with its caps labels and its fitted readouts.
 */

function runClockText(secs: number, locale?: string): string {
  const m = Math.floor(secs / 60);
  const sec = secs % 60;
  return pageSeconds(m > 0 ? `${m}:${sec.toFixed(1).padStart(4, "0")}` : sec.toFixed(1), locale); // --- plate-redesign --- ("28.4s", in Polish and Spanish "28,4 s")
}

/** --- clip-end-mark --- the seconds each clock shows, so a new clip length marks it again (StageStrip below) */
const clockSeconds = new WeakMap<HTMLElement, number>();

/**
 * --- run-clock-end --- (round four follow-ups, D) The seconds the stage clock shows: the run's own end from the step the
 * engine finished on (`finishedAtMs`, its getFinishedAtMs(): −1 while the run plays), the time played before that. The engine
 * keeps stepping while a mode holds its verdict on the stage (Land Claim, Fight League, a roster's winner banner), so the
 * clock ran on through the hold and stood at about 28 s over a run-end card that said "Run over · 16.1s". Both now read
 * the same number.
 */
export function runClockSec(elapsedMs: number, finishedAtMs: number): number {
  return (finishedAtMs >= 0 ? finishedAtMs : elapsedMs) / 1000;
}

/**
 * --- clip-end-mark --- (round four S4.2, idea 9) The stage clock's one writer (Simulator.tsx: the 100 ms timer and its write
 * at a run's end, --- run-clock-end ---, the 0.0s of a run set back to its start and of a found run): writes `sec` into the
 * clock `el` (the page's own timer, never a render) and marks its TIME button data-clip-past from the second the clip of
 * `clipSec` ends, as the clock reads it (tenths), so the readout's colour and its words agree. A page overlay under the
 * strip, never on the canvas: never recorded.
 */
export function writeRunClock(el: HTMLElement, sec: number, clipSec: number): void {
  el.textContent = runClockText(sec, el.ownerDocument?.documentElement.lang);
  clockSeconds.set(el, sec);
  el.closest('[data-testid="stage-time"]')?.toggleAttribute("data-clip-past", Number(sec.toFixed(1)) >= clipSec);
}

/** --- plate-redesign --- The second the clock `from` shows, on the clock `to` that takes its place where the layout changes (at 1024 px). */
export function moveRunClock(from: HTMLElement, to: HTMLElement, clipSec: number): void {
  const sec = clockSeconds.get(from);
  if (sec !== undefined) writeRunClock(to, sec, clipSec);
}

/**
 * --- plate-redesign --- The run's notes below 1024 px, a sheet the panel draws (Controls.tsx): whether it is open, and the
 * press that opens and closes it (the row's clock). Null where there is no such sheet (from 1024 px, and in a test).
 */
export const StageNotesContext = createContext<{ open: boolean; toggle: () => void } | null>(null);

/** The studio's current mode, provided by the panel (Controls.tsx) around the stage; null leaves the arrows out. */
export const StageModeContext = createContext<ModeId | null>(null);

/**
 * --- run-end-next --- (round three S2.1) One step to another mode of the wall, as the strip's arrows take it and the run-end
 * card's Next mode does: the mode the visitor leaves (`from`) and the one they go to are remembered for the picker's Recent
 * row, then the event a mode card sends switches the mode in place, and its run plays at once.
 */
export function stepToMode(to: ModeId, from: ModeId | null): void {
  if (from) rememberRecentMode(to, from);
  window.dispatchEvent(new CustomEvent("jumpingballslive:select-mode", { detail: to }));
}
export default function StageStrip({
  modeName,
  onOpenModePicker,
  getSeed,
  timeLabelRef,
  clipSec,
  resolution,
  fpsReadout,
  notes = false,
  layout,
  recording = false,
  onNewRun,
  children,
}: {
  modeName: string;
  onOpenModePicker: () => void;
  /** The current run's seed and whether it is pinned (a found, shared or daily run). */
  getSeed: () => { seed: number; pinned: boolean } | null;
  timeLabelRef: RefObject<HTMLSpanElement | null>;
  clipSec: number;
  resolution: string;
  /** The FPS number (Simulator's FpsReadout: it re-renders only itself, twice a second). */
  fpsReadout: ReactNode;
  /** --- plate-redesign --- The head of the notes column (from 1024 px) instead of the strip above the stage. */
  notes?: boolean;
  /** --- plate-redesign --- Below 1024 px the strip is the 44 px row with the mode and the clock; "facts": the head of the notes sheet instead. */
  layout?: "facts";
  /** --- plate-redesign --- A clip is being recorded: the notes' clock carries the red dot. */
  recording?: boolean;
  /** --- plate-redesign --- Another run with the same settings, offered in the notes' Seed row beside a pinned seed. */
  onNewRun?: () => void;
  /** --- plate-redesign --- What stands between the notes' clock and the facts: the state line, a finished run's actions. */
  children?: ReactNode;
}) {
  const t = useTranslations("SiteRedesign");
  const locale = useLocale();
  const sim = useTranslations("Simulator");
  const modes = useTranslations("Modes"); // --- studio-fit ---
  const controls = useTranslations("Controls"); // --- studio-fit --- (the settings' names: Duration, Resolution)
  const mode = useContext(StageModeContext);
  const near = mode ? modeNeighbours(mode) : null;
  const [seed, setSeed] = useState<{ seed: number; pinned: boolean } | null>(null);
  useEffect(() => {
    const read = () =>
      setSeed((prev) => {
        const next = getSeed();
        return prev && next && prev.seed === next.seed && prev.pinned === next.pinned ? prev : next;
      });
    read();
    const id = setInterval(read, 500);
    return () => clearInterval(id);
  }, [getSeed]);
  const stripRef = useRef<HTMLDivElement>(null);
  const sheet = useContext(StageNotesContext);
  // --- clip-end-mark --- a new clip length marks the time shown again (a paused or finished run's clock is not rewritten)
  useLayoutEffect(() => {
    const el = timeLabelRef.current;
    const sec = el ? clockSeconds.get(el) : undefined;
    if (el && sec !== undefined) writeRunClock(el, sec, clipSec);
  }, [clipSec, timeLabelRef]);
  const ratio = aspectRatioLabel(resolution);
  const step = (to: ModeId) => stepToMode(to, mode); // --- run-end-next --- (the run-end card's Next mode takes the same step)
  const openSetting = (key: "videoDuration" | "videoResolution") => window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: key }));
  const arrows = (className: string) =>
    near && (
      <>
        <button type="button" onClick={() => step(near.prev)} aria-label={t("studio.prevMode", { name: modes(`${near.prev}.name`) })} title={t("studio.prevMode", { name: modes(`${near.prev}.name`) })} className={className} data-testid="stage-mode-prev">
          <IconChevronLeft size={16} />
        </button>
        <button type="button" onClick={() => step(near.next)} aria-label={t("studio.nextMode", { name: modes(`${near.next}.name`) })} title={t("studio.nextMode", { name: modes(`${near.next}.name`) })} className={className} data-testid="stage-mode-next">
          <IconChevronRight size={16} />
        </button>
      </>
    );
  // --- plate-redesign --- the row above the frame (below 1024 px): the mode, the two arrows, the clock that opens the notes
  const facts = layout === "facts";
  if (!notes && !facts)
    return (
      <div ref={stripRef} className="stage-row" data-testid="stage-strip">
        {/* (the strip's first button, as it always was: the picker's way in) */}
        <button type="button" onClick={onOpenModePicker} aria-haspopup="dialog" className="stage-row-mode" title={t("studio.changeMode")}>
          <span className="stage-row-name" title={modeName} data-testid="stage-mode-name">{modeName}</span>
          <IconChevronDown size={16} className="shrink-0 text-ink-3" />
        </button>
        {arrows("stage-row-button")}
        {/* (the clock: the page's own timer writes into the span, the first `.tabular-nums` of the page as it always was.
            A press opens the run's notes, the sheet that holds what the notes column shows from 1024 px) */}
        <button type="button" onClick={sheet?.toggle} aria-expanded={sheet?.open ?? false} aria-controls="studio-notes" title={t("studio.runNotes")} className="stage-row-time" data-testid="stage-time">
          {recording && <span className="stage-row-dot" aria-hidden="true" />}
          <span className="sr-only">{t("studio.time")} </span>
          <span className="num">
            <span ref={timeLabelRef} className="tabular-nums">
              {pageSeconds("0.0", locale)}
            </span>
            {/* --- clip-end-mark --- (its colour by globals.css: ink-3, ink once the clip has ended) */}
            <span className="stage-clip-len"> / {pageSeconds(clipSec, locale)}</span>
          </span>
          <span className="sr-only">. {t("studio.runNotes")}</span>
          <IconChevronDown size={16} className="stage-row-more shrink-0 text-ink-3" />
        </button>
      </div>
    );
  // --- plate-redesign --- the notes column's head (from 1024 px), and the notes sheet's below it ("facts": no clock, no Mode row)
  const factArrow = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink cursor-pointer";
  return (
    <>
      {!facts && (
        <>
          {/* (the clock: the page's own timer writes into the span, the first `.tabular-nums` of the page as it always was) */}
          <p className="stage-clock" data-testid="stage-time">
            {recording && <span className="stage-clock-dot" aria-hidden="true" />}
            <span className="sr-only">{t("studio.time")} </span>
            <span ref={timeLabelRef} className="tabular-nums">
              {pageSeconds("0.0", locale)}
            </span>
            {/* --- clip-end-mark --- (the clip length is the Length row's here: these words are a screen reader's) */}
            <span className="stage-clip-len sr-only"> / {pageSeconds(clipSec, locale)}</span>
          </p>
        </>
      )}
      {children}
      <div ref={stripRef} className="stage-facts" data-testid={facts ? undefined : "stage-strip"}>
        {!facts && (
          <>
            {/* (the Mode row is two lines: the name whole on the first, whatever the mode and the language, and what changes it on
                the second. So the rows under it never move with the name's length) */}
            <div className="stage-fact stage-fact-mode" data-arrows={near ? "" : undefined}>
              <span className="stage-fact-key">{t("studio.mode")}</span>
              <span className="stage-fact-value">
                {/* (the strip's first button, as it always was: the picker's way in) */}
                <button type="button" onClick={onOpenModePicker} aria-haspopup="dialog" className="stage-fact-button group min-w-0 text-left" title={t("studio.changeMode")}>
                  <span className="min-w-0 truncate font-medium text-ink" title={modeName} data-testid="stage-mode-name">{modeName}</span>
                  <span className="stage-mode-change text-link shrink-0 text-sm">{t("studio.changeMode")}</span>
                </button>
                {near && <span className="stage-mode-arrows flex shrink-0 items-center">{arrows(factArrow)}</span>}
              </span>
            </div>
          </>
        )}
        <div className="stage-fact" data-strip="seed" title={seed?.pinned ? t("studio.seedPinned") : undefined}>
          <span className="stage-fact-key">{t("studio.seed")}</span>
          <span className="stage-fact-value">
            {/* (a pinned seed's dot: drawn and named only when the seed is pinned, in the row's own gap) */}
            <span role={seed?.pinned ? "img" : undefined} aria-label={seed?.pinned ? t("studio.seedPinned") : undefined} aria-hidden={seed?.pinned ? undefined : true} className={`h-1.5 w-1.5 shrink-0 rounded-full${seed?.pinned ? " bg-ink" : ""}`} />
            <span className="num text-ink">{seed ? seed.seed : "—"}</span>
            {/* (a new seed: New run, which lets a pinned seed go as the run-end block's link does. Always in its place, so the
                number never moves with the pin; off while a clip is recorded or a search runs) */}
            <button type="button" onClick={onNewRun} disabled={!onNewRun} aria-label={sim("newRun")} title={sim("newRunTip")} className={`${factArrow} disabled:cursor-not-allowed disabled:opacity-40`} data-testid="stage-new-run">
              <IconShuffle size={16} />
            </button>
          </span>
        </div>
        <div className="stage-fact">
          <span className="stage-fact-key">{t("studio.length")}</span>
          <span className="stage-fact-value">
            <button type="button" onClick={() => openSetting("videoDuration")} aria-label={`${t("studio.length")} ${pageSeconds(clipSec, locale)}`} title={controls("videoDuration")} className="stage-fact-button" data-testid="stage-length">
              <span className="num stage-length-value">{pageSeconds(clipSec, locale)}</span>
            </button>
          </span>
        </div>
        <div className="stage-fact">
          <span className="stage-fact-key">{t("studio.format")}</span>
          <span className="stage-fact-value">
            <button type="button" onClick={() => openSetting("videoResolution")} aria-label={[t("studio.format"), ratio, resolution.replace("x", "×")].filter(Boolean).join(" ")} title={controls("videoResolution")} className="stage-fact-button" data-testid="stage-format">
              <span className="num">
                {ratio && <span data-strip="ratio">{ratio} · </span>}
                <span className="text-ink-2">{resolution.replace("x", "×")}</span>
              </span>
            </button>
          </span>
        </div>
        <div className="stage-fact" data-strip="fps">
          <span className="stage-fact-key">{sim("fps")}</span>
          <span className="stage-fact-value">{fpsReadout}</span>
        </div>
      </div>
    </>
  );
}
