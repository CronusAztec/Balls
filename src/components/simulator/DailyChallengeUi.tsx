"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { dailyLink, formatRunSeconds, type DailyChallenge } from "@/lib/daily";
import { utcDateKey } from "@/lib/dailyCore";
import type { DailyResult } from "./useDailyChallenge";

/*
 * --- daily-gallery --- The simulator's daily-challenge UI in the run's notes: the line with the challenge on the page and
 * the "Play today's seed" button, and the end-of-run block that invites to share the run (it copies the challenge's
 * link); on a phone, where the notes are a sheet, the run-end dock by the bar says the result and copies the
 * link too (studio/RunEndCard.tsx). Nothing here is drawn on or over the canvas, so a recording never shows it and it covers no verdict.
 */

/** Which challenge is on the page, and the button that loads today's. */
// --- plate-redesign --- the foot of the run's notes (the column beside the stage, the notes sheet below 1024 px): "Today's
// run." and its link as one line, or the challenge being played: today's stands alone (it was offered again while it was on the
// page), a past day's with the link to today's under it. The seed is the notes' own row
export function DailyBar({ active, busy, disabled, onPlay }: { active: DailyChallenge | null; busy: boolean; disabled: boolean; onPlay: () => void }) {
  const t = useTranslations("Daily");
  const modes = useTranslations("Modes");
  const today = !!active && active.date === utcDateKey(new Date());
  // (the pressed link goes as its run comes: the line that takes its place takes a keyboard's focus too)
  const line = useRef<HTMLParagraphElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!today || !pressed.current) return;
    pressed.current = false;
    if (!document.activeElement || document.activeElement === document.body) line.current?.focus({ preventScroll: true });
  }, [today]);
  return (
    <p ref={line} tabIndex={today ? -1 : undefined} className="stage-today" data-testid="daily-bar" data-daily-active={active ? active.date : ""}>
      <span className={active ? "block text-ink-2" : "font-semibold text-ink"}>{active ? t("barActive", { number: active.number, mode: modes(`${active.mode}.name`) }) : t("homeLabel")}</span>{" "}
      {/* (a text link with a button's 32 px to press) */}
      {!today && (
        <button
          type="button"
          onClick={() => {
            pressed.current = true;
            onPlay();
          }}
          disabled={disabled || busy}
          className="text-link inline-flex min-h-8 [@media(pointer:coarse)]:min-h-11 cursor-pointer items-center text-ink-2 disabled:cursor-not-allowed disabled:text-ink-3 disabled:no-underline"
        >
          {t("play")}
        </button>
      )}
    </p>
  );
}

/** Copies the challenge's link (`daily=<date>`, which stays the same challenge whenever it is opened); throws where the clipboard is off. */
export const copyDailyLink = (challenge: DailyChallenge): Promise<void> => navigator.clipboard.writeText(dailyLink(`${window.location.origin}${window.location.pathname}`, challenge));

/** The end-of-run panel of a finished daily run: its number, mode and run length, the streak, and the share button. */
// --- plate-redesign --- in the run's notes (the column beside the stage, the notes sheet below 1024 px), a ruled block of
// plain lines with its link: the one solid button is the run-end block's
export function DailyResultPanel({ result }: { result: DailyResult }) {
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
  return (
    <div className="mt-4 border-t border-line pt-3 animate-fade-in" data-testid="daily-result" data-daily-date={challenge.date} data-daily-ms={Math.round(ms)} role="status">
      <p className="text-sm text-ink-3">{t("resultTitle", { number: challenge.number })}</p>
      <p className="mt-1 text-ink">
        <span className="font-semibold">{modes(`${challenge.mode}.name`)}</span> · <span className="tabular-nums">{t("resultTime", { seconds: formatRunSeconds(ms) })}</span>
        {streak > 0 && <span className="text-ink-2"> · {t("streak", { days: streak })}</span>}
      </p>
      <p className="mt-1 text-sm leading-snug text-ink-2">{t("resultInvite")}</p>
      <button type="button" onClick={copy} className="text-link inline-flex min-h-8 [@media(pointer:coarse)]:min-h-11 cursor-pointer items-center text-sm text-ink">
        {copied ? `${t("copied")}` : `${t("copyResult")}`}
      </button>
    </div>
  );
}
