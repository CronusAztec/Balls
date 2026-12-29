"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Button, { buttonClass } from "@/components/ui/Button";
import { IconCheck, IconInfo } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { Searchable, type Matcher } from "../ControlPrimitives";
import type { ClipCheckLine, ClipCheckLineId } from "@/lib/insights/clipCheck";

/*
 * --- clip-check --- (round five S4.1) The Clip check row of the Recording group (Controls.tsx, a fold row): Check this run plays
 * the run on the stage ahead, off screen, through the page's own callback (Simulator.tsx: the request its Find builds, the seed
 * the stage plays, pinned at the press), and shows three lines (lib/insights/clipCheck.ts): first sound, ending, words. Nothing
 * runs until it is pressed; Stop ends it and leaves the rows empty. The rows keep one height whatever they say (each holds
 * every wording it can show, unseen, in one grid cell), so the panel never jumps when the lines arrive. A change of the
 * settings or of the run after the check marks the lines with "Check again". No score, no grade: a footer says these are the
 * site's own rules. --- plate-redesign --- The three lines are ruled rows; the clip itself is the stage beside them.
 * (S4 review) The list is named after the row and is a polite live region, so a screen reader hears the lines when they
 * arrive. Check and Stop share one place, so a Stop within STOP_GUARD_MS of the press is taken for a double tap and ignored.
 * The fix gives the focus back to Check (the fix is disabled once the lines are out of date).
 * (closing fix) The fix is disabled too while no check can start (a recording, a search, an export): the page locks Clip
 * Length's own slider and field while it records, and the fix sets that same length.
 */

/** Search keys of the row (SECTION_KEYS.recording in Controls.tsx; its label is Controls.clipCheck). */
export const CLIP_CHECK_KEYS = ["clipCheck"];

/** What a check gives back: its lines, the stamp of the settings and the run it checked, and whether it pinned the run. */
export interface ClipCheckResult {
  lines: ClipCheckLine[];
  stamp: string;
  pinned: boolean;
}

export interface ClipCheckPanelProps {
  /** Pins the run on the stage and plays it ahead (null: stopped, and the run unpinned again). */
  run: (signal: AbortSignal, onProgress: (share: number) => void) => Promise<ClipCheckResult | null>;
  /** The page's settings and pinned run now: lines checked under another stamp ask to be checked again. */
  stamp: string;
  /** A recording, a search or an export is on: no check starts. */
  disabled: boolean;
}

type Phase = { kind: "idle" } | { kind: "running"; share: number } | { kind: "done"; result: ClipCheckResult };

/** The longest numbers a line can name, for the room each row keeps. */
const ROOM_SEC = "888.8";
const ROOM_CLIP = 888;

/** Every wording a row can show, for its room. */
const ROOM: Record<ClipCheckLineId, ClipCheckLine[]> = {
  firstHit: [
    { id: "firstHit", state: "ok", words: "firstHit.ok" },
    { id: "firstHit", state: "note", words: "firstHit.late" },
    { id: "firstHit", state: "note", words: "firstHit.none" },
  ],
  ending: [
    { id: "ending", state: "ok", words: "ending.ok" },
    { id: "ending", state: "note", words: "ending.outside", clip: ROOM_CLIP, fix: { recordingDuration: ROOM_CLIP } },
    { id: "ending", state: "ok", words: "ending.loop" },
    { id: "ending", state: "note", words: "ending.none" },
  ],
  words: [
    { id: "words", state: "ok", words: "words.on" },
    { id: "words", state: "note", words: "words.off" },
  ],
};
const ROWS: ClipCheckLineId[] = ["firstHit", "ending", "words"];
/** A Stop this soon after the press is the second tap of a double tap on the shared button (ms). */
const STOP_GUARD_MS = 400;

export default function ClipCheck({ search, matches, check, onFix }: { search: string; matches: Matcher; check: ClipCheckPanelProps; onFix: (recordingDuration: number) => void }) {
  const t = useTranslations("ClipCheck");
  const locale = useLocale(); // --- clip-check --- (round five sweep: the seconds in the page's own way)
  const controls = useTranslations("Controls");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const abortRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef(0);
  const runRef = useRef<HTMLButtonElement | null>(null);
  // (a row closed or a group left mid check stops it: nothing plays on unseen)
  useEffect(() => () => abortRef.current?.abort(), []);

  const start = async () => {
    if (abortRef.current || check.disabled) return;
    const controller = new AbortController();
    abortRef.current = controller;
    startedAtRef.current = performance.now();
    setPhase({ kind: "running", share: 0 });
    try {
      const result = await check.run(controller.signal, (share) => {
        if (!controller.signal.aborted) setPhase({ kind: "running", share });
      });
      if (abortRef.current === controller) setPhase(result && !controller.signal.aborted ? { kind: "done", result } : { kind: "idle" });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };
  const stop = () => {
    if (performance.now() - startedAtRef.current < STOP_GUARD_MS) return;
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase({ kind: "idle" });
  };

  const running = phase.kind === "running";
  const result = phase.kind === "done" ? phase.result : null;
  const stale = !!result && result.stamp !== check.stamp;
  // --- clip-check --- (round five sweep) a second with one decimal in the page's own way: 36.4 s in English, 36,4 s in Polish
  // and Spanish, as their other copy writes it (the room's line too, so it keeps the same characters)
  const oneDecimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });
  const text = (l: ClipCheckLine, room = false) => t(l.words, { sec: room ? oneDecimal.format(Number(ROOM_SEC)) : l.words === "ending.none" ? String(l.sec ?? 0) : oneDecimal.format(l.sec ?? 0), clip: room ? ROOM_CLIP : (l.clip ?? 0) });
  const lineOf = (l: ClipCheckLine, room: boolean): ReactNode => (
    <span className="flex min-w-0 items-start gap-2">
      {l.state === "ok" ? <IconCheck size={14} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" /> : <IconInfo size={14} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />}
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="block">{text(l, room)}</span>
        {l.fix && (
          <button
            type="button"
            className={buttonClass({ variant: "secondary", size: "sm", wrap: true })}
            disabled={room || stale || running || check.disabled}
            tabIndex={room ? -1 : undefined}
            onClick={
              room
                ? undefined
                : () => {
                    onFix(l.fix!.recordingDuration);
                    runRef.current?.focus();
                  }
            }
            data-clip-check-fix={room ? undefined : l.fix.recordingDuration}
          >
            {t("fix.length", { sec: room ? ROOM_CLIP : l.fix.recordingDuration })}
          </button>
        )}
      </span>
    </span>
  );
  // (the status line: what the check is doing, or what changed since; one room for all of it)
  const status = running ? t("checking") : stale ? t("stale") : result?.pinned ? t("pinned") : "";

  return (
    <Searchable search={search} matches={matches} labelKey="clipCheck">
      <div className="space-y-2.5" data-testid="clip-check" data-state={running ? "running" : result ? (stale ? "stale" : "done") : "idle"}>
        <div className="flex items-center gap-3">
          <div className="grid shrink-0">
            {/* (Check and Stop share one place: the button keeps the wider word's width) */}
            <Button size="sm" variant="secondary" onClick={running ? stop : () => void start()} disabled={!running && check.disabled} className="col-start-1 row-start-1" data-clip-check-run="" ref={runRef}>
              {running ? t("stop") : t("run")}
            </Button>
            {[t("run"), t("stop")].map((words) => (
              <span key={words} aria-hidden="true" className={buttonClass({ variant: "secondary", size: "sm", className: "invisible col-start-1 row-start-1" })}>
                {words}
              </span>
            ))}
          </div>
          {/* (beside it, what the check is doing or what changed since, with the run's progress under the words) */}
          <div className="grid min-w-0 flex-1 text-xs" data-clip-check-status="">
            <p role="status" aria-live="polite" className={cx("col-start-1 row-start-1", stale ? "text-warn" : "text-ink-3")}>
              {status}
            </p>
            {[t("checking"), t("stale"), t("pinned")].map((words) => (
              <p key={words} aria-hidden="true" className="invisible col-start-1 row-start-1">
                {words}
              </p>
            ))}
            <div className="col-start-1 row-start-2 mt-1 h-0.5 w-full overflow-hidden bg-surface-3" style={{ visibility: running ? "visible" : "hidden" }} aria-hidden="true">
              <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${Math.round(100 * (phase.kind === "running" ? phase.share : 0))}%` }} />
            </div>
          </div>
        </div>
        {/* --- plate-redesign --- before a check the rows are only room: no rules, and one line that says what will stand there */}
        <div className="relative">
          {!result && (
            <p className="absolute inset-x-0 top-0 text-xs text-ink-3" data-clip-check-lists="">
              {t("lists")} {t("footer")}
            </p>
          )}
        <ul className={cx("divide-y border-y text-sm", result ? "divide-line border-line" : "divide-transparent border-transparent", stale ? "text-ink-3" : "text-ink-2")} aria-label={controls("clipCheck")} aria-live="polite">
          {ROWS.map((id) => {
            const shown = result?.lines.find((l) => l.id === id) ?? null;
            return (
              <li key={id} className="grid py-2" data-clip-check-line={id} data-state={shown?.state ?? ""} data-words={shown?.words ?? ""}>
                {ROOM[id].map((l) => (
                  <span key={l.words} aria-hidden="true" className="invisible col-start-1 row-start-1">
                    {lineOf(l, true)}
                  </span>
                ))}
                {shown && (
                  <span key={`${shown.words}${shown.sec ?? ""}`} className="col-start-1 row-start-1 animate-appear">
                    {lineOf(shown, false)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        </div>
        <p className={cx("text-xs text-ink-3", !result && "invisible")}>{t("footer")}</p>
      </div>
    </Searchable>
  );
}
// --- end clip-check ---
