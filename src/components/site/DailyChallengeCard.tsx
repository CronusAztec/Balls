"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { DAILY_PARAM, dailyStreak, formatRunSeconds, loadDailyHistory, todaysChallengeCore, type DailyChallengeCore } from "@/lib/dailyCore"; // --- daily-core --- not lib/daily: that one pulls in every mode's settings

/*
 * --- daily-gallery --- Today's run on the landing page: one mode and one seed a day, the visitor's streak and today's
 * result once played, and the link that opens it in the simulator (`/simulator?daily=1`). The date is the visitor's clock
 * in UTC, read after mount – the page itself is static.
 * --- plate-redesign --- One small block in the hero, under a hairline below its actions: the label and the sentence with
 * the link, then a line for today's mode and seed. That second line is what arrives after mount, so it comes last and its
 * room is kept from the start (one line, two on a phone, where a played day and a streak wrap): nothing in the hero moves
 * when it is filled in. The band with the mode's picture, the date, the number and the countdown is gone.
 */

interface CardState {
  challenge: DailyChallengeCore;
  streak: number;
  todayMs: number | null;
}

function readState(): CardState {
  const now = new Date();
  const challenge = todaysChallengeCore(now);
  const history = loadDailyHistory();
  return { challenge, streak: dailyStreak(history, challenge.date), todayMs: history[challenge.date] ?? null };
}

export default function DailyChallengeCard() {
  const t = useTranslations("Daily");
  const modes = useTranslations("Modes");
  const [state, setState] = useState<CardState | null>(null);
  useEffect(() => {
    setState(readState());
    // (the day turns over at midnight UTC, and a run played in another tab shows up here)
    const id = setInterval(() => setState(readState()), 10_000);
    return () => clearInterval(id);
  }, []);

  const c = state?.challenge;
  return (
    <div className="mt-8 max-w-[39em] border-t border-line pt-3.5 text-sm leading-[1.46] text-ink-2 sm:mt-14 [@media(orientation:landscape)_and_(max-height:500px)]:mt-6" data-testid="daily-card" data-daily-date={c?.date ?? ""} data-daily-mode={c?.mode ?? ""} data-daily-seed={c?.seed ?? ""}>
      <p>
        <strong className="font-semibold text-ink">{t("homeLabel")}</strong> {t("homeText")}{" "}
        {/* (on a touch screen the link's target is 44 px high: the padding is taken back by the margin, so the line keeps its height) */}
        <Link href={`/simulator?${DAILY_PARAM}=1`} className="text-link font-medium whitespace-nowrap [@media(pointer:coarse)]:-my-3 [@media(pointer:coarse)]:inline-block [@media(pointer:coarse)]:py-3" data-testid="daily-play">
          {t("play")}
        </Link>
      </p>
      <p className="num mt-0.5 min-h-[2lh] text-ink-3 sm:min-h-[1lh]">
        {c && t("homeRun", { mode: modes(`${c.mode}.name`), seed: c.seed })}
        {state && state.todayMs !== null && <span data-testid="daily-played"> · {t("cardPlayed", { seconds: formatRunSeconds(state.todayMs) })}</span>}
        {state && state.streak > 0 && <span> · {t("streak", { days: state.streak })}</span>}
      </p>
    </div>
  );
}
