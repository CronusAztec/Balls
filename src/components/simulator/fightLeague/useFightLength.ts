"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SimulatorSettings } from "@/lib/settings";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { simulateSeed } from "@/lib/simulation/finder";
import { flClipPaceSeeds, flMedianSec, flPacedHp } from "@/lib/physics/modes/fightLeagueClip";
import { flShowKind } from "@/lib/physics/modes/fightLeague";
import { flShowClipEstimateSec } from "@/lib/physics/modes/fightLeagueShow";

/*
 * --- fight-panel --- How long a fight of the page's matchup lasts, for the panel's Fight length row: the median of a few seeds
 * run headless, one seed a turn while the browser is idle, a moment after the last change (`paused`: not while the page
 * records). A show too long for that (a bracket of sixteen) gives the page's estimate. `paceTo()` finds the health that brings
 * the length to a target. Nothing here touches the run on the stage.
 */

const WORLD = { width: 880, height: 495 };
const MAX_SEC = 240;
/** How often a target is measured again before its health is taken: the length grows with the health, but not in a straight line. */
const PACE_ROUNDS = 3;

/** One seed's turn: when the browser is idle, or half a second later at most. */
function whenIdle(run: () => void) {
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 500 });
  else window.setTimeout(run, 0);
}

/** The median length (s) over the seeds of `flClipPaceSeeds()`, one seed a turn; null once `stale()` says so, or when no seed ends. */
async function measure(settings: SimulatorSettings, stale: () => boolean): Promise<number | null> {
  const request = finderRequestOfSettings(settings, WORLD, MAX_SEC);
  const ends: number[] = [];
  for (const seed of flClipPaceSeeds(settings)) {
    await new Promise<void>((resolve) => whenIdle(resolve));
    if (stale()) return null;
    const ms = simulateSeed(seed, request, 1000 * MAX_SEC);
    if (ms < 1000 * MAX_SEC) ends.push(ms / 1000);
  }
  return flMedianSec(ends);
}

/** What a fight's length depends on, as text (the clip's own length is no part of it). */
export const fightLengthKey = (settings: SimulatorSettings) => JSON.stringify(finderRequestOfSettings({ ...settings, recordingDuration: 0 }, WORLD, MAX_SEC));

export interface FightLength {
  /** The measured length (s); null while nothing is measured yet or no seed ends. */
  sec: number | null;
  /** A measurement is on its way. */
  busy: boolean;
  /** Writes the health that brings the length to about `targetSec`. */
  paceTo: (targetSec: number) => void;
}

export function useFightLength(settings: SimulatorSettings, update: (patch: Partial<SimulatorSettings>) => void, paused: boolean): FightLength {
  const key = useMemo(() => fightLengthKey(settings), [settings]);
  const [measured, setMeasured] = useState<{ key: string; sec: number | null } | null>(null);
  const [pacing, setPacing] = useState<string | null>(null);
  const latest = useRef({ settings, key });
  useEffect(() => {
    latest.current = { settings, key };
  }, [settings, key]);
  useEffect(() => {
    if (paused) return;
    let gone = false;
    const id = window.setTimeout(() => {
      const s = latest.current.settings;
      if (flClipPaceSeeds(s).length === 0) {
        setMeasured({ key, sec: flShowClipEstimateSec({ kind: flShowKind({ match: s.flMatch, bestOf: s.flBestOf }), bestOf: s.flBestOf, bracketSize: s.flBracketSize, bossWaves: s.flBossWaves, cardSec: s.flCardSec, rules: s.flRules }) });
        return;
      }
      void measure(s, () => gone).then((sec) => {
        if (!gone) setMeasured({ key, sec });
      });
    }, 400);
    return () => {
      gone = true;
      window.clearTimeout(id);
    };
  }, [key, paused]);
  const paceTo = useCallback(
    (targetSec: number) => {
      const start = latest.current;
      const stale = () => latest.current.key !== start.key;
      setPacing(start.key);
      void (async () => {
        let s = start.settings;
        let best = { hp: s.flHp, off: Infinity };
        for (let round = 0; round <= PACE_ROUNDS; round++) {
          const sec = await measure(s, stale);
          if (stale() || sec === null) break;
          const off = Math.abs(sec - targetSec);
          if (off < best.off) best = { hp: s.flHp, off };
          const hp = flPacedHp(s.flHp, sec, targetSec, s.flRules);
          if (off < 0.5 || hp === s.flHp) break;
          s = { ...s, flHp: hp };
        }
        setPacing(null);
        if (!stale() && best.off < Infinity) update({ flHp: best.hp });
      })();
    },
    [update],
  );
  return { sec: measured?.sec ?? null, busy: measured?.key !== key || pacing === key, paceTo };
}
