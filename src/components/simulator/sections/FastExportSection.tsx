"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import Tooltip from "../Tooltip";
import { buttonClass } from "@/components/ui/Button"; // --- site-redesign ---
import { IconBolt } from "@/components/ui/icons"; // --- site-redesign ---
import { Searchable, offBtn, onBtn, type Matcher, type Translate } from "../ControlPrimitives";
import { FAST_EXPORT_FPS, FAST_EXPORT_RANGES, realtimeFactor, resolveFastExportFps, type FastExportPhase } from "@/lib/recording/fastRenderPlan";
import NumberField from "../NumberField"; // --- uncap-all ---
import WatermarkBadge from "@/components/billing/WatermarkBadge"; // --- free-watermark --- (was the paywall's lock: everyone renders, watermarked without Pro)
import type { SimulatorSettings } from "@/lib/settings";
// --- panel-basics --- the finished export's card: its file, and the way to the Publish block
import { EXPORT_BASE_NAME } from "@/lib/recording/recorder";
import { publishClips, subscribePublishClips, type PublishClip } from "@/lib/publish/clips";
import { formatBytes } from "@/lib/project";
import { OPEN_SETTING_EVENT } from "@/lib/siteDesign";
import { isChunkLoadFailure } from "@/lib/chunkLoad"; // --- page-failed --- (round three S3.2)

/*
 * --- fast-render --- The panel side of the fast export (lib/recording/fastRender.ts): the "Fast export" button under
 * Record Video with its progress bar, Cancel and the outcome line, and the frame-rate picker of the Recording section.
 */

/** Search keys of the Recording section's fast-export control (added to SECTION_KEYS.recording in Controls.tsx). */
export const FAST_EXPORT_KEYS = ["fastExportFps"];

/** Where a fast export stands, as the page tracks it (Simulator.tsx). */
export type FastExportState =
  | { status: "idle" }
  | { status: "running"; phase: FastExportPhase; progress: number; frame: number; frames: number; clipSec: number; elapsedMs: number }
  | { status: "done"; durationSec: number; wallMs: number; extension: string; bytes: number; digest: string; loopCycles?: number; loopCycleSec?: number; loudnessGainDb?: number /* --- loop-foundation --- (whole loops; the normaliser's gain) */; laggedFrames?: number /* --- slow-motion --- (Slow motion off: frames past the step cap) */ }
  /** WebCodecs is missing ("webcodecs") or has no encoder the export can write ("codecs"): the real-time recorder took over. */
  | { status: "fallback"; reason: "webcodecs" | "codecs" }
  | { status: "cancelled" }
  | { status: "error"; message: string };

export interface FastExportPanelProps {
  state: FastExportState;
  /** Whether the browser has WebCodecs (null until known after mounting): without it the button records in real time. */
  supported: boolean | null;
  /** Record Video or Find Simulation is busy, or a project file is being opened. */
  disabled: boolean;
  /**
   * --- jdm-rhythm-runner --- The run is played by hand (a Beat Runner without Auto Jump, a Paddle Keep-Up without Auto
   * Platform): the export would render it without the player's input, so the button is off and says to use Record Video.
   */
  handPlay?: boolean;
  onStart: () => void;
  onCancel: () => void;
}

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/**
 * --- low-findings --- What a finished export did to the clip besides rendering it, for the done line: the whole loops it was
 * cut to (Export whole loops on a looping run: `loopCycles` × `loopCycleSec`) and the loudness normaliser's gain (−14 LUFS),
 * signed to one decimal ("+1.1", "−2.3"; null when it rounds to nothing – the clip kept its level).
 */
export function fastExportDoneDetail(state: Extract<FastExportState, { status: "done" }>): { loops: { count: number; cycle: string } | null; gain: string | null } {
  const loops = state.loopCycles !== undefined && state.loopCycles >= 1 && state.loopCycleSec !== undefined && state.loopCycleSec > 0 ? { count: state.loopCycles, cycle: (Math.round(state.loopCycleSec * 100) / 100).toFixed(2) } : null;
  const g = state.loudnessGainDb;
  const rounded = g !== undefined && Number.isFinite(g) ? Math.round(g * 10) / 10 : 0;
  const gain = rounded !== 0 ? `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)}` : null;
  return { loops, gain };
}

/** How the fast export went, or why its button is off – the line under the studio's transport bar (null: nothing to say). */
function fastExportMessage(t: ReturnType<typeof useTranslations>, { state, supported, handPlay = false }: Pick<FastExportPanelProps, "state" | "supported" | "handPlay">): { message: string; tone: string } | null {
  const running = state.status === "running";
  if (handPlay && !running) return { message: t("handPlayNote"), tone: "text-warn" }; // why the button is off – it outranks how the last export went
  if (state.status === "done") {
    // --- low-findings --- and why the clip is shorter than asked (cut to whole loops) or louder / quieter than the live page
    const detail = fastExportDoneDetail(state);
    const parts = [t("done", { seconds: one(state.durationSec), format: state.extension.toUpperCase(), wall: one(state.wallMs / 1000), speed: one(realtimeFactor(state.durationSec, state.wallMs)) })];
    if (detail.loops) parts.push(t("doneLoops", { count: detail.loops.count, cycle: detail.loops.cycle }));
    if (detail.gain) parts.push(t("doneGain", { gain: detail.gain }));
    // --- slow-motion --- with the Slow motion switch off: the frames too heavy to export in real time (they play slower)
    if (state.laggedFrames !== undefined && state.laggedFrames > 0) parts.push(t("doneLagged", { count: state.laggedFrames }));
    return { message: parts.join(" "), tone: "text-accent" };
  }
  if (state.status === "fallback") return { message: t(state.reason === "webcodecs" ? "fallbackWebCodecs" : "fallbackCodecs"), tone: "text-warn" };
  if (state.status === "cancelled") return { message: t("cancelled"), tone: "text-ink-2" };
  // --- page-failed --- (round three S3.2) the export's code that did not arrive (a flaky connection) is said in the visitor's
  // language, not as the browser's raw English line with the chunk's address; every other failure keeps its own words
  if (state.status === "error") return { message: isChunkLoadFailure(state.message) ? t("errorLoad") : t("error", { message: state.message }), tone: "text-danger" };
  if (supported === false) return { message: t("unsupportedNote"), tone: "text-warn" };
  return null;
}

/**
 * The "Fast export" button of the studio's transport bar – while it runs, a compact progress readout with Cancel in its
 * place. --- site-redesign --- the line saying how it went is FastExportStatus, under the transport bar.
 * --- transport-words --- (Round two, C9) `labelWord` names its word for the bar's fitter (studio/transportWords.ts).
 * --- phone-studio --- (round three S1.1) The readout is never wider than its bar: its label gives way first (it kept its
 * 11rem and widened a phone's page to 638-674 px, Cancel off the screen), and on a touch screen it and Cancel are 44 px
 * high. While an export runs it is kept in view inside the bar: over a phone's open sheet the bar is one scrolling line
 * (globals.css).
 * --- fast-export-focus --- (round three, fix) The start button and Cancel take each other's place, so a press from the
 * keyboard dropped the focus to the page, and it stayed there after the export: the one that comes takes the focus from
 * the one that held it as it went (without a scroll). A press whose button did not hold the focus changes nothing.
 */
export function FastExportButton({ state, disabled, handPlay = false, onStart, onCancel, labelClassName, labelWord }: FastExportPanelProps & { labelClassName?: string; labelWord?: string }) {
  const t = useTranslations("FastExport");
  const running = state.status === "running";
  const pct = running ? Math.round(100 * state.progress) : 0;
  const label = !running
    ? ""
    : state.phase === "frames"
      ? t("rendering", { frame: state.frame, frames: Math.max(state.frame, state.frames) })
      : state.phase === "audio"
        ? t("mixing")
        : state.phase === "finish"
          ? t("finishing")
          : t("preparing");
  const speed = running ? realtimeFactor(state.clipSec, state.elapsedMs) : 0;
  // --- phone-studio --- (round three S1.1) a running export shows its progress and Cancel where the visitor looks: over a
  // phone's open sheet the bar is one scrolling line, and the readout's end stays clear of the bar's own end (its padding
  // there, under the fade). (S1 review) Only the bar's sideways scroll moves, never the page: scrollIntoView took the
  // whole page to the bar on every layout, under the sticky header, and again for each clip of a batch. The readout is
  // kept there for as long as the export runs (the bar's box and its own are watched), so a sheet opened during an export
  // shows Cancel too; and once the export is over the bar is back where the visitor left it (it stayed at its end, Start
  // off the screen), unless they have swiped it further back since. A bar that wraps has nothing to scroll.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    const bar = root?.closest<HTMLElement>(".studio-transport");
    if (!running || !root || !bar || typeof ResizeObserver === "undefined") return;
    let left: number | null = null; // the bar's scroll before this export first moved it
    const show = () => {
      if (bar.scrollWidth <= bar.clientWidth) return;
      const over = root.getBoundingClientRect().right - (bar.getBoundingClientRect().right - (parseFloat(getComputedStyle(bar).paddingRight) || 0));
      if (over < 1) return;
      if (left === null) left = bar.scrollLeft;
      bar.scrollLeft += over;
    };
    const watch = new ResizeObserver(show);
    watch.observe(bar);
    watch.observe(root);
    return () => {
      watch.disconnect();
      if (left !== null) bar.scrollLeft = Math.min(bar.scrollLeft, left);
    };
  }, [running]);
  // --- fast-export-focus --- (round three, fix) a ref's cleanup runs before its button leaves the page, while it still holds
  // the focus; the button that takes its place reads that as it comes, once the focus has fallen to the page
  const focusLeaving = useRef(false);
  const passFocus = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    if (focusLeaving.current) {
      focusLeaving.current = false;
      if (!document.activeElement || document.activeElement === document.body) button.focus({ preventScroll: true });
    }
    return () => {
      focusLeaving.current = document.activeElement === button;
    };
  }, []);
  return (
    <div
      className="flex items-center"
      data-fast-export={state.status}
      data-fast-digest={state.status === "done" ? state.digest : undefined}
      data-fast-bytes={state.status === "done" ? state.bytes : undefined}
      data-fast-seconds={state.status === "done" ? state.durationSec.toFixed(4) : undefined /* --- loop-foundation --- (the clip's exact length) */}
      data-fast-loops={state.status === "done" && state.loopCycles !== undefined ? state.loopCycles : undefined /* --- loop-foundation --- (whole cycles) */}
      data-fast-loop-cycle={state.status === "done" && state.loopCycleSec !== undefined ? state.loopCycleSec.toFixed(4) : undefined}
      data-fast-gain={state.status === "done" && state.loudnessGainDb !== undefined && Number.isFinite(state.loudnessGainDb) ? state.loudnessGainDb.toFixed(2) : undefined /* --- loop-foundation --- (the loudness normaliser) */}
      data-fast-hand-play={handPlay ? "1" : undefined}
      data-fast-lagged={state.status === "done" && state.laggedFrames !== undefined ? state.laggedFrames : undefined /* --- slow-motion --- (only with the switch off) */}
      ref={rootRef /* --- phone-studio --- */}
    >
      {running ? (
        <div className="flex h-8 min-w-0 max-w-full items-center gap-2 rounded-md border border-line bg-surface-2 pl-2.5 pr-1 [@media(pointer:coarse)]:h-11" title={speed > 0 ? t("speed", { speed: one(speed) }) : undefined}>
          <IconBolt size={16} className="shrink-0 text-accent" />
          <span className="num min-w-0 max-w-[11rem] truncate text-xs text-ink-2">{label}</span>
          <div className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label={t("progressLabel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="h-full rounded-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
          </div>
          <span className="num w-9 shrink-0 text-right text-xs text-ink">{pct}%</span>
          {/* (on a touch screen as tall as the readout, its 1 px lines included) */}
          <button type="button" ref={passFocus /* --- fast-export-focus --- */} onClick={onCancel} className="h-6 shrink-0 rounded-[5px] px-2 text-xs font-medium text-ink-2 hover:bg-surface-3 hover:text-ink cursor-pointer [@media(pointer:coarse)]:-my-px [@media(pointer:coarse)]:h-11">
            {t("cancel")}
          </button>
        </div>
      ) : (
        <button type="button" ref={passFocus /* --- fast-export-focus --- */} onClick={onStart} disabled={disabled || handPlay} title={t("buttonTip")} className={buttonClass({ variant: "secondary", size: "sm" })}>
          <IconBolt size={16} />
          <span className={labelClassName} data-word={labelWord /* --- transport-words --- */}>{t("button")}</span>
          <WatermarkBadge compact /* --- free-watermark --- */ />
        </button>
      )}
    </div>
  );
}

const NO_CLIPS: readonly PublishClip[] = [];

/**
 * --- site-redesign --- The fast export's outcome line (done, fallback, cancelled, error) or why it is off, under the transport
 * bar. --- panel-basics --- A finished export is a card: the file's name (the clip the Publish block lists, else the
 * download's), its length and size, the line saying how it went, and a button that opens the Publish block.
 */
export function FastExportStatus(props: Pick<FastExportPanelProps, "state" | "supported" | "handPlay">) {
  const t = useTranslations("FastExport");
  const controls = useTranslations("Controls");
  const clips = useSyncExternalStore(subscribePublishClips, publishClips, () => NO_CLIPS);
  const line = fastExportMessage(t, props);
  if (!line) return null;
  const { state } = props;
  if (state.status === "done" && !(props.handPlay ?? false)) {
    const clip = clips.find((c) => c.source !== "recording" && c.bytes === state.bytes) ?? null;
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-surface-1 px-3 py-2.5" role="status" data-testid="fast-export-result">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink" data-testid="fast-export-file">
            {clip?.name ?? `${EXPORT_BASE_NAME}.${state.extension}`}
          </p>
          <p className="num text-xs text-ink-2">
            {one(state.durationSec)} s · {formatBytes(state.bytes)}
          </p>
          <p className={`mt-1 text-xs leading-snug ${line.tone}`}>{line.message}</p>
        </div>
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: "publish" }))} className={buttonClass({ variant: "secondary", size: "sm" })} data-testid="fast-export-publish">
          {controls("publish")}
        </button>
      </div>
    );
  }
  return (
    <p className={`text-xs leading-snug ${line.tone}`} role="status">
      {line.message}
    </p>
  );
}

/** The Recording section's frame-rate picker for the fast export (the real-time recorder always records the screen's rate). */
export function FastExportFpsControl({ t, search, matches, settings: s, update, disabled }: { t: Translate; search: string; matches: Matcher; settings: SimulatorSettings; update: (patch: Partial<SimulatorSettings>) => void; disabled?: boolean }) {
  const fps = resolveFastExportFps(s.fastExportFps);
  return (
    <Searchable search={search} matches={matches} labelKey="fastExportFps">
      <div className="space-y-2">
        <span className="text-sm font-medium text-ink-2 flex items-center">
          {t("fastExportFps")}
          <Tooltip text={t("fastExportFpsTip")} />
        </span>
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-2 gap-2" role="group" aria-label={t("fastExportFps")}>
            {FAST_EXPORT_FPS.map((value) => (
              <button
                key={value}
                type="button"
                disabled={disabled}
                onClick={() => update({ fastExportFps: value })}
                aria-pressed={fps === value}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${fps === value ? onBtn : offBtn}`}
              >
                {t(value === 30 ? "fastExportFps30" : "fastExportFps60")}
              </button>
            ))}
          </div>
          {/* --- uncap-all --- any other frame rate (from 30 up, 240, 1000…): typed */}
          <NumberField value={fps} onCommit={(v) => update({ fastExportFps: v })} label={t("fastExportFps")} range={FAST_EXPORT_RANGES.fastExportFps} rules={{ min: FAST_EXPORT_RANGES.fastExportFps.min }} disabled={disabled} settingKey="fastExportFps" />
        </div>
      </div>
    </Searchable>
  );
}
