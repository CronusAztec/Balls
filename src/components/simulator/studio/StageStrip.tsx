"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { OPEN_SETTING_EVENT, aspectRatioLabel, modeNeighbours } from "@/lib/siteDesign";
import { rememberRecentMode } from "@/lib/modeRecent";
import type { ModeId } from "@/lib/physics/types";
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
 * there, so there is no guide to switch and no guide is drawn (the stored choice is kept for the strip below 1024 px).
 */

const FRAME_GUIDE_KEY = "jumpingballslive_frame_guide";

/** --- frame-guide --- (round four S4.2, D6) The visitor's stored choice, or null for one who never chose. */
type FrameGuideChoice = "on" | "off" | null;

/**
 * --- frame-guide --- (round four S4.2, D6) The guide a choice shows for a format: "on" for a stored on (every format), "auto"
 * for a visitor who never chose and a 9:16 clip, none otherwise (a stored off wins). The value of the studio's data-frame-guide.
 */
export function frameGuideOf(choice: FrameGuideChoice, resolution: string): "on" | "auto" | null {
  if (choice === "on") return "on";
  return choice === null && aspectRatioLabel(resolution) === "9:16" ? "auto" : null;
}

/** --- find-answers --- (round three S1.3) The stage strip's run clock: "12.3s", "1:02.3" from a minute on, "0.0s" at a run's start. */
function runClockText(secs: number): string {
  const m = Math.floor(secs / 60);
  const sec = secs % 60;
  return m > 0 ? `${m}:${sec.toFixed(1).padStart(4, "0")}` : `${sec.toFixed(1)}s`;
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
  el.textContent = runClockText(sec);
  clockSeconds.set(el, sec);
  el.closest('[data-testid="stage-time"]')?.toggleAttribute("data-clip-past", Number(sec.toFixed(1)) >= clipSec);
}

/** --- strip-fit --- The strip's looks, roomiest first: every readout at its earlier width, then the seed alone (none: neither fits). */
const STRIP_FITS = ["wide", "seed"] as const;

/**
 * --- strip-fit --- Marks `strip` with the roomiest look (STRIP_FITS) in which its mode name stays whole and the strip does not
 * scroll, measured with the readouts at their widest while a run plays: the clock at six characters ("9:59.9"), the seed at
 * eleven (-2147483648, the room it always keeps), the frame rate at three. All in one task, before the browser paints: the looks it tries are never seen.
 */
function fitStrip(strip: HTMLElement, clock: HTMLElement | null): void {
  const name = strip.querySelector<HTMLElement>('[data-testid="stage-mode-name"]');
  if (!name) return;
  const widest: [HTMLElement | null, string][] = [
    [clock, "6ch"],
    [strip.querySelector<HTMLElement>('[data-strip="seed"] > .num'), "11ch"], // (the number's own lasting room, as drawn)
    [strip.querySelector<HTMLElement>('[data-strip="fps"] > :first-child'), "3ch"],
  ];
  for (const [el, width] of widest) {
    if (!el) continue;
    el.style.display = "inline-block";
    el.style.minWidth = width;
  }
  const cut = () => name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 1 || strip.scrollWidth > strip.clientWidth + 1;
  let fit: string | null = null;
  for (const look of STRIP_FITS) {
    strip.dataset.fit = look;
    if (!cut()) {
      fit = look;
      break;
    }
  }
  if (fit === null) delete strip.dataset.fit;
  for (const [el] of widest) {
    if (!el) continue;
    el.style.display = "";
    el.style.minWidth = "";
  }
}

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
  /** --- plate-redesign --- A clip is being recorded: the notes' clock carries the red dot. */
  recording?: boolean;
  /** --- plate-redesign --- Another run with the same settings, offered in the notes' Seed row beside a pinned seed. */
  onNewRun?: () => void;
  /** --- plate-redesign --- What stands between the notes' clock and the facts: the state line, a finished run's actions. */
  children?: ReactNode;
}) {
  const t = useTranslations("SiteRedesign");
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
  // --- frame-guide ---
  const stripRef = useRef<HTMLDivElement>(null);
  // (round four S4.2, D6) undefined until the stored choice is read, before the first paint: no guide comes and goes
  const [choice, setChoice] = useState<FrameGuideChoice | undefined>(undefined);
  useLayoutEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(FRAME_GUIDE_KEY);
    } catch {
      /* no storage: nothing chosen */
    }
    setChoice(stored === "on" || stored === "off" ? stored : null);
  }, []);
  const guide = choice === undefined || notes /* --- plate-redesign --- (the frame is the format's shape: nothing to guide) */ ? null : frameGuideOf(choice, resolution);
  useLayoutEffect(() => {
    const studio = stripRef.current?.closest(".studio");
    if (!studio) return;
    if (guide) studio.setAttribute("data-frame-guide", guide);
    else studio.removeAttribute("data-frame-guide");
    return () => studio.removeAttribute("data-frame-guide");
  }, [guide]);
  // --- strip-fit --- the look is measured again when the name changes (React's text, or any other writer of it), when the
  // strip's width changes, when the fonts arrive, and when the readouts' own words change (the clip length, the format, a
  // pinned seed's dot, the arrows)
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip || notes) return; // --- plate-redesign --- (the notes' rows have nothing to fit)
    const fit = () => fitStrip(strip, timeLabelRef.current);
    const name = strip.querySelector('[data-testid="stage-mode-name"]');
    const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    resized?.observe(strip);
    const renamed = name && typeof MutationObserver !== "undefined" ? new MutationObserver(fit) : null;
    if (name) renamed?.observe(name, { characterData: true, childList: true, subtree: true });
    // (a face that arrives later, the latin-ext one a Polish name asks for, measures again too)
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    let live = true;
    fonts?.ready.then(() => live && fit()).catch(() => {});
    fonts?.addEventListener?.("loadingdone", fit);
    return () => {
      live = false;
      resized?.disconnect();
      renamed?.disconnect();
      fonts?.removeEventListener?.("loadingdone", fit);
    };
  }, [timeLabelRef, notes]);
  const pinned = !!seed?.pinned;
  const hasArrows = !!near;
  useLayoutEffect(() => {
    if (stripRef.current && !notes) fitStrip(stripRef.current, timeLabelRef.current);
  }, [modeName, clipSec, resolution, pinned, hasArrows, timeLabelRef, notes]);
  // --- clip-end-mark --- a new clip length marks the time shown again (a paused or finished run's clock is not rewritten)
  useLayoutEffect(() => {
    const el = timeLabelRef.current;
    const sec = el ? clockSeconds.get(el) : undefined;
    if (el && sec !== undefined) writeRunClock(el, sec, clipSec);
  }, [clipSec, timeLabelRef]);
  const toggleGuide = () => {
    const next = guide ? "off" : "on"; // (D6: the first press over the auto guide stores off)
    setChoice(next);
    try {
      localStorage.setItem(FRAME_GUIDE_KEY, next);
    } catch {
      /* not kept: it still applies on this page */
    }
  };
  const ratio = aspectRatioLabel(resolution);
  const readout = "flex shrink-0 items-baseline gap-2 whitespace-nowrap";
  const fitReadout = "shrink-0 items-baseline gap-2 whitespace-nowrap"; // --- strip-fit --- (shown by globals.css: data-strip)
  // --- studio-fit --- a readout that opens its setting: the same line, in a button with a hover plate
  const readoutButton = "-mx-1.5 h-8 shrink-0 items-center rounded-md px-1.5 hover:bg-surface-2 cursor-pointer [@media(pointer:coarse)]:h-11";
  const arrow = "inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink cursor-pointer [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"; // --- strip-names --- (44 px on touch: was 36)
  const step = (to: ModeId) => stepToMode(to, mode); // --- run-end-next --- (the run-end card's Next mode takes the same step)
  const openSetting = (key: "videoDuration" | "videoResolution") => window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: key }));
  // (the strip, below 1024 px)
  const strip = () => (
    <div ref={stripRef} className="stage-strip flex h-11 shrink-0 items-center gap-2 overflow-x-auto border-b border-line px-3 sm:gap-5 sm:px-4 [@media(pointer:coarse)]:h-12" data-testid="stage-strip">
      {/* --- studio-fit --- the mode button stays the strip's first button (the picker's way in), the arrows follow it */}
      {/* --- review fix (studio-fit) --- a long mode name gives way (it ends in an ellipsis, its title the whole name): the
          readouts after it keep their width, the clip length and the format are never pushed off the strip */}
      {/* --- strip-names --- the name has no cap: the readouts below show only where the longest name fits beside them, and
          a phone's strip (below 46rem) leaves out the eyebrow and lets the name take two lines of small text */}
      <div className="-ml-1.5 flex min-w-0 shrink items-center gap-0.5">
        <button type="button" onClick={onOpenModePicker} aria-haspopup="dialog" className="group flex h-8 min-w-0 shrink items-center gap-2 rounded-md px-1.5 text-left hover:bg-surface-2 cursor-pointer [@media(pointer:coarse)]:h-11" title={t("studio.changeMode")}>
          {/* --- strip-fit --- (C-g4 review) with a mouse the eyebrow and the one-line name from 42.5rem (StudioSkeleton.tsx too) */}
          <span className="eyebrow hidden shrink-0 text-ink-3 @[46rem]:inline [@media(pointer:fine)]:@[42.5rem]:inline">{t("studio.mode")}</span>
          <span className="line-clamp-2 min-w-0 break-words text-xs leading-tight font-medium text-ink @[46rem]:line-clamp-1 @[46rem]:text-sm @[46rem]:leading-5 [@media(pointer:fine)]:@[42.5rem]:line-clamp-1 [@media(pointer:fine)]:@[42.5rem]:text-sm [@media(pointer:fine)]:@[42.5rem]:leading-5" title={modeName} data-testid="stage-mode-name">{modeName}</span>
          <IconChevronDown size={16} className="hidden shrink-0 text-ink-3 group-hover:text-ink-2 @[24rem]:block" />
        </button>
        {near && (
          <>
            <button type="button" onClick={() => step(near.prev)} aria-label={t("studio.prevMode", { name: modes(`${near.prev}.name`) })} title={t("studio.prevMode", { name: modes(`${near.prev}.name`) })} className={arrow} data-testid="stage-mode-prev">
              <IconChevronLeft size={16} />
            </button>
            <button type="button" onClick={() => step(near.next)} aria-label={t("studio.nextMode", { name: modes(`${near.next}.name`) })} title={t("studio.nextMode", { name: modes(`${near.next}.name`) })} className={arrow} data-testid="stage-mode-next">
              <IconChevronRight size={16} />
            </button>
          </>
        )}
      </div>
      <span className="h-4 w-px shrink-0 bg-line" aria-hidden="true" />
      {/* --- studio-fit --- the seed, the format and the frame rate show where the stage column has room for them (container
          queries: the stage is narrower beside the desk column and the labelled rail), so the time is never cut */}
      {/* --- strip-names --- (round two C6) and the longest mode name with them: the seed from 56rem (was 46rem), the frame
          rate from 62rem (was 50rem), the format's long form from 68rem (was 60rem); the time and the format's ratio stay */}
      {/* --- strip-fit --- (C-g4 review) or from their earlier widths, where the name the strip shows leaves room for them:
          globals.css shows each data-strip readout by the strip's data-fit (fitStrip above) */}
      <span className={`${fitReadout} relative`} data-strip="seed" title={seed?.pinned ? t("studio.seedPinned") : undefined}>
        <span className="eyebrow text-ink-3">{t("studio.seed")}</span>
        {/* --- steady-desk --- (round five sweep) the number keeps the widest seed's room, right-aligned in it: eleven
            characters, a link's -2147483648 too (parseSeed takes a sign and ten digits). A found or a new run's seed of
            another length moved TIME, FORMAT and the frame guide 8 px along the strip */}
        <span className="num inline-block min-w-[11ch] text-right text-sm text-ink-2">{seed ? seed.seed : "—"}</span>
        {/* --- steady-desk --- (round five S3.2) the pin's dot is there whether the seed is pinned or not: a dot that came
            and went with the pin (Find, a found run closed, a preset with its run) moved the time and the format 14 px. Only
            a pinned seed's dot is drawn and named. (S3 review) It takes no room: it stands in the gap after the number
            (absolute), so the readout is as wide as its words and fitStrip measures the strip as before the dot had a
            place (a slot in the row cost the seed its place on some strips, Fight League's at 768 px in Spanish) */}
        <span role={seed?.pinned ? "img" : undefined} aria-label={seed?.pinned ? t("studio.seedPinned") : undefined} aria-hidden={seed?.pinned ? undefined : true} className={`absolute top-1/2 left-full ml-1.5 h-1.5 w-1.5 -translate-y-1/2 rounded-full${seed?.pinned ? " bg-accent" : ""}`} />
      </span>
      <button type="button" onClick={() => openSetting("videoDuration")} title={controls("videoDuration")} className={`${readoutButton} flex`} data-testid="stage-time">
        <span className={readout}>
          {/* --- strip-names --- (round two C6) below 26rem the word is for screen readers only: the name keeps its room */}
          <span className="eyebrow text-ink-3 @max-[26rem]:sr-only">{t("studio.time")}</span>
          <span className="num text-sm text-ink">
            <span ref={timeLabelRef} className="tabular-nums">
              0.0s
            </span>
            {/* --- clip-end-mark --- (its colour by globals.css: ink-3, the accent once the clip has ended) */}
            <span className="stage-clip-len"> / {clipSec}s</span>
          </span>
        </span>
      </button>
      <button type="button" onClick={() => openSetting("videoResolution")} title={controls("videoResolution")} className={`${readoutButton} hidden @[38rem]:flex`} data-testid="stage-format">
        <span className={readout}>
          <span className="eyebrow text-ink-3">{t("studio.format")}</span>
          {/* --- frame-guide --- (review fix) below 68rem (--- strip-names --- was 60rem) a format with a ratio shows the ratio
              alone (9:16), so the guide's toggle beside it never takes the mode name's room, a found run's long seed shown too */}
          {/* --- strip-fit --- (the long form and the ratio's colour by data-strip, as the seed) */}
          <span className="num text-sm text-ink-2">
            <span data-strip={ratio ? "format-long" : undefined}>{resolution.replace("x", "×")}</span>
            {ratio && (
              <span data-strip="ratio">
                <span data-strip="format-long"> · </span>
                {ratio}
              </span>
            )}
          </span>
        </span>
      </button>
      {/* --- frame-guide --- the guide's toggle, right after the format it shows */}
      <button type="button" onClick={toggleGuide} aria-pressed={!!guide} aria-label={t("studio.frameGuide")} title={t("studio.frameGuide")} className={`-ml-2 hidden h-8 w-7 shrink-0 items-center justify-center rounded-md hover:bg-surface-2 hover:text-ink cursor-pointer sm:-ml-4 @[38rem]:inline-flex [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${guide ? "bg-surface-2 text-accent" : "text-ink-3"}`} data-testid="stage-frame-guide">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true" focusable="false">
          <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
          <rect x="7" y="7" width="6" height="6" rx="1" />
        </svg>
      </button>
      <span className={`${fitReadout} ml-auto`} data-strip="fps">
        {fpsReadout}
        <span className="eyebrow text-ink-3">{sim("fps")}</span>
      </span>
    </div>
  );
  if (!notes) return strip();
  // --- plate-redesign --- the notes column's head (from 1024 px)
  const factArrow = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink cursor-pointer";
  return (
    <>
      {/* (the clock: the page's own timer writes into the span, the first `.tabular-nums` of the page as it always was) */}
      <p className="stage-clock" data-testid="stage-time">
        {recording && <span className="stage-clock-dot" aria-hidden="true" />}
        <span className="sr-only">{t("studio.time")} </span>
        <span ref={timeLabelRef} className="tabular-nums">
          0.0s
        </span>
        {/* --- clip-end-mark --- (the clip length is the Length row's here: these words are a screen reader's) */}
        <span className="stage-clip-len sr-only"> / {clipSec}s</span>
      </p>
      {children}
      <div ref={stripRef} className="stage-facts" data-testid="stage-strip">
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
            {near && (
              <span className="stage-mode-arrows flex shrink-0 items-center">
                <button type="button" onClick={() => step(near.prev)} aria-label={t("studio.prevMode", { name: modes(`${near.prev}.name`) })} title={t("studio.prevMode", { name: modes(`${near.prev}.name`) })} className={factArrow} data-testid="stage-mode-prev">
                  <IconChevronLeft size={16} />
                </button>
                <button type="button" onClick={() => step(near.next)} aria-label={t("studio.nextMode", { name: modes(`${near.next}.name`) })} title={t("studio.nextMode", { name: modes(`${near.next}.name`) })} className={factArrow} data-testid="stage-mode-next">
                  <IconChevronRight size={16} />
                </button>
              </span>
            )}
          </span>
        </div>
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
            <button type="button" onClick={() => openSetting("videoDuration")} title={controls("videoDuration")} className="stage-fact-button" data-testid="stage-length">
              <span className="num stage-length-value">{clipSec}s</span>
            </button>
          </span>
        </div>
        <div className="stage-fact">
          <span className="stage-fact-key">{t("studio.format")}</span>
          <span className="stage-fact-value">
            <button type="button" onClick={() => openSetting("videoResolution")} title={controls("videoResolution")} className="stage-fact-button" data-testid="stage-format">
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
