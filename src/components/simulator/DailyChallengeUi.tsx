"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { dailyLink, formatRunSeconds, type DailyChallenge } from "@/lib/daily";
import type { DailyResult } from "./useDailyChallenge";

/*
 * --- daily-gallery --- The simulator's daily-challenge UI: the bar under the canvas (the challenge on the page and the
 * "Play today's seed" button) and the end-of-run panel under the transport bar that invites to share the run (it copies the
 * challenge's link); on a phone, where that place is under the fixed run-end dock, the dock says the result and copies the
 * link too (studio/RunEndCard.tsx). Nothing here is drawn on or over the canvas, so a recording never shows it and it covers no verdict.
 */

/** The bar under the canvas: which challenge is on the page, and the button that loads today's. */
// --- plate-redesign --- `notes`: the foot of the notes column beside the stage (from 1024 px), "Today's run." and its
// link as one line, or the challenge being played
export function DailyBar({ active, busy, disabled, onPlay, notes = false }: { active: DailyChallenge | null; busy: boolean; disabled: boolean; onPlay: () => void; notes?: boolean }) {
  const t = useTranslations("Daily");
  const modes = useTranslations("Modes");
  if (notes)
    return (
      <p className="stage-today" data-testid="daily-bar" data-daily-active={active ? active.date : ""}>
        <span className={active ? "text-ink-2" : "font-semibold text-ink"}>{active ? t("barActive", { number: active.number, mode: modes(`${active.mode}.name`), seed: active.seed }) : t("homeLabel")}</span>{" "}
        {/* (a text link with a button's 32 px to press) */}
        <button type="button" onClick={onPlay} disabled={disabled || busy} className="text-link inline-flex min-h-8 cursor-pointer items-center text-ink-2 disabled:cursor-not-allowed disabled:text-ink-3 disabled:no-underline">
          {t("play")}
        </button>
      </p>
    );
  return (
    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs" data-testid="daily-bar" data-daily-active={active ? active.date : ""}>
      <span className={active ? "text-accent/90 font-medium" : "text-ink-3"}>
        {active ? `${t("barActive", { number: active.number, mode: modes(`${active.mode}.name`), seed: active.seed })}` : t("barIdle")}
      </span>
      <button
        type="button"
        onClick={onPlay}
        disabled={disabled || busy}
        className="inline-flex h-8 shrink-0 items-center px-3 rounded-md bg-accent/10 border border-accent/25 text-accent hover:bg-accent/20 hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed [@media(pointer:coarse)]:min-h-11" /* --- review fix (site-redesign) --- a 32 px target (44 px on touch) */
      >
        {t("play")}
      </button>
    </div>
  );
}

/** Copies the challenge's link (`daily=<date>`, which stays the same challenge whenever it is opened); throws where the clipboard is off. */
export const copyDailyLink = (challenge: DailyChallenge): Promise<void> => navigator.clipboard.writeText(dailyLink(`${window.location.origin}${window.location.pathname}`, challenge));

/** The end-of-run panel of a finished daily run: its number, mode and run length, the streak, and the share button. */
// --- plate-redesign --- `notes`: in the notes column beside the stage (from 1024 px), a ruled block of plain lines with
// its link, under the run-end block and its one solid button
export function DailyResultPanel({ result, notes = false }: { result: DailyResult; notes?: boolean }) {
  const t = useTranslations("Daily");
  const modes = useTranslations("Modes");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const { challenge, ms, streak } = result;
  const copy = useCallback(async () => {
    try {
      await copyDailyLink(challenge);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard unavailable */
    }
  }, [challenge]);
  if (notes)
    return (
      <div className="mt-4 border-t border-line pt-3 animate-fade-in" data-testid="daily-result" data-daily-date={challenge.date} data-daily-ms={Math.round(ms)} role="status">
        <p className="text-sm text-ink-3">{t("resultTitle", { number: challenge.number })}</p>
        <p className="mt-1 text-ink">
          <span className="font-semibold">{modes(`${challenge.mode}.name`)}</span> · <span className="tabular-nums">{t("resultTime", { seconds: formatRunSeconds(ms) })}</span>
          {streak > 0 && <span className="text-ink-2"> · {t("streak", { days: streak })}</span>}
        </p>
        <p className="mt-1 text-sm leading-snug text-ink-2">{t("resultInvite")}</p>
        <button type="button" onClick={copy} className="text-link inline-flex min-h-8 cursor-pointer items-center text-sm text-ink">
          {copied ? `${t("copied")}` : `${t("copyResult")}`}
        </button>
      </div>
    );
  return (
    // --- daily-panel --- under the bar, as the run-end card is: over the stage it covered the run's own verdict (a phone's COMPLETE!)
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-accent/30 bg-surface-1 px-3 py-2.5 animate-fade-in sm:px-4"
      data-testid="daily-result"
      data-daily-date={challenge.date}
      data-daily-ms={Math.round(ms)}
      role="status"
    >
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">{t("resultTitle", { number: challenge.number })}</p>
        <p className="mt-0.5 text-sm text-ink">
          <span className="font-semibold">{modes(`${challenge.mode}.name`)}</span> · <span className="font-mono tabular-nums">{t("resultTime", { seconds: formatRunSeconds(ms) })}</span>
          {streak > 0 && <span className="text-warn"> · {t("streak", { days: streak })}</span>}
        </p>
        <p className="mt-0.5 text-xs leading-snug text-ink-2">{t("resultInvite")}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded-lg bg-accent-dim px-3.5 py-1.5 text-xs font-bold text-accent-ink transition-all hover:bg-accent [@media(pointer:coarse)]:min-h-11"
      >
        {copied ? `${t("copied")}` : `${t("copyResult")}`}
      </button>
    </div>
  );
}
