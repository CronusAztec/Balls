"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { simulateSeed } from "@/lib/simulation/finder";
import { flLengthSeeds, flMedianSec, flPacedHp } from "@/lib/physics/modes/fightLeagueClip";
import { flFinaleSecOf, flShowKind, flWinHoldSecOf } from "@/lib/physics/modes/fightLeague";
import { flShowClipEstimateSec } from "@/lib/physics/modes/fightLeagueShow";
import { flClipBridge, flOwnClipSec } from "./makeClip";

/*
 * --- fight-panel --- How long a fight of the page's matchup lasts, for the panel's Fight length row: the median of a few seeds
 * run headless, one seed a turn while the browser is idle, a moment after the last change (`paused`: not while the page
 * records). A show too long for that (a bracket of more than 32) gives the page's estimate, and its length is not for choosing (`fixed`).
 * `paceTo()` finds the health that brings the length to a target, off the run on the stage; its new health then starts another.
 */

const WORLD = { width: 880, height: 495 };
/** A run is followed this long: one match, and a show of many. */
const MAX_SEC = 240;
const MAX_SHOW_SEC = 900;
/** How often a target is measured again before its health is taken: the length grows with the health, but not in a straight line. */
const PACE_ROUNDS = 3;

/** One seed's turn: when the browser is idle, or half a second later at most. */
function whenIdle(run: () => void) {
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 500 });
  else window.setTimeout(run, 0);
}

/** Everything but one match plays on for MAX_SHOW_SEC. */
const maxSecOf = (s: SimulatorSettings) => (flShowKind({ match: s.flMatch, bestOf: s.flBestOf }) === "single" ? MAX_SEC : MAX_SHOW_SEC);

/** The median length (s) over the seeds of `flLengthSeeds()`, one seed a turn; null once `stale()` says so, or when no seed ends (`cut`: a run that does not end counts as long as it was followed). */
async function measure(settings: SimulatorSettings, stale: () => boolean, cut = false): Promise<number | null> {
  const maxSec = maxSecOf(settings);
  const request = finderRequestOfSettings(settings, WORLD, maxSec);
  const ends: number[] = [];
  for (const seed of flLengthSeeds(settings)) {
    await new Promise<void>((resolve) => whenIdle(resolve));
    if (stale()) return null;
    const ms = simulateSeed(seed, request, 1000 * maxSec);
    if (cut || ms < 1000 * maxSec) ends.push(ms / 1000);
  }
  return flMedianSec(ends);
}

/** What the row says of a show none of whose measured runs ended in time: its estimate, and no less than the time they were followed for. A single match: null. */
export function flUnendedSec(s: SimulatorSettings): number | null {
  return maxSecOf(s) === MAX_SHOW_SEC ? Math.max(MAX_SHOW_SEC, flEstimatedRunSec(s)) : null;
}

/** The estimate of a show too long to measure, as long as its run (the finale and the hold are the clip's: flClipSecFor()). */
export function flEstimatedRunSec(s: SimulatorSettings): number {
  const clipSec = flShowClipEstimateSec({ kind: flShowKind({ match: s.flMatch, bestOf: s.flBestOf }), bestOf: s.flBestOf, bracketSize: s.flBracketSize, bossWaves: s.flBossWaves, cardSec: s.flCardSec, hp: s.flHp, rules: s.flRules });
  return Math.max(0, clipSec - flFinaleSecOf(s) - flWinHoldSecOf(s));
}

/**
 * The health (within PACE_ROUNDS tries) whose measured length is nearest to `targetSec`, and that length; null once `stale()` says
 * so, or when no length could be measured.
 */
export async function flHpForLength(start: SimulatorSettings, targetSec: number, stale: () => boolean): Promise<{ hp: number; sec: number } | null> {
  let s = start;
  let best: { hp: number; sec: number } | null = null;
  for (let round = 0; round <= PACE_ROUNDS; round++) {
    const sec = await measure(s, stale, true);
    if (stale()) return null;
    if (sec === null) break;
    const off = Math.abs(sec - targetSec);
    if (sec < maxSecOf(s) && (!best || off < Math.abs(best.sec - targetSec))) best = { hp: s.flHp, sec };
    const hp = flPacedHp(s.flHp, sec, targetSec, s.flRules);
    if (off < 0.5 || hp === s.flHp) break;
    s = { ...s, flHp: hp };
  }
  return best;
}

/** The settings that only change how a fight looks and sounds. */
const LOOK_KEYS = ["flHud", "flOdds", "flStage", "flArenaStyle", "flShake", "flImpact", "flDmgNumbers", "flPlates", "flTags", "flSound", "flAnnouncer", "flCustomSounds"] as const;
const PLAIN = defaultSettings("fightLeague");
const PLAIN_LOOK: Partial<SimulatorSettings> = Object.fromEntries(LOOK_KEYS.map((key) => [key, PLAIN[key]]));

/** What a fight's length depends on, as text (neither the clip's own length nor the look and the sound is part of it). */
export const fightLengthKey = (settings: SimulatorSettings) => JSON.stringify(finderRequestOfSettings({ ...settings, ...PLAIN_LOOK, recordingDuration: 0 }, WORLD, MAX_SEC));

/** A fight can last this many times its usual length: the room a clip length written here leaves. */
const CLIP_ROOM = 1.4;

/** The clip length for a fight of `s` that usually lasts `sec`: `ownSec`, the page's own, unless the usual fight would already be cut off. */
export function flClipSecFor(s: SimulatorSettings, sec: number, ownSec: number): number {
  const endSec = flFinaleSecOf(s) + flWinHoldSecOf(s);
  return ownSec >= sec + endSec ? ownSec : Math.ceil(CLIP_ROOM * sec + endSec);
}

export interface FightLength {
  /** The measured length (s); null while nothing is measured yet or no seed ends. */
  sec: number | null;
  /** The length asked for (s) while its health is being worked out; null otherwise. */
  target: number | null;
  /** A measurement is on its way. */
  busy: boolean;
  /** The show is too long to measure: `sec` is the estimate, and no other length can be asked for. */
  fixed: boolean;
  /** Writes the health that brings the length to about `targetSec`, and a clip length for it where the page's is too short. The last call wins. */
  paceTo: (targetSec: number) => void;
}

export function useFightLength(settings: SimulatorSettings, update: (patch: Partial<SimulatorSettings>) => void, paused: boolean): FightLength {
  const key = useMemo(() => fightLengthKey(settings), [settings]);
  const [measured, setMeasured] = useState<{ key: string; sec: number | null } | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const latest = useRef({ settings, key, paused });
  useEffect(() => {
    latest.current = { settings, key, paused };
  }, [settings, key, paused]);
  const calls = useRef(0);
  useEffect(() => {
    if (paused) return;
    let gone = false;
    const id = window.setTimeout(() => {
      const s = latest.current.settings;
      if (flLengthSeeds(s).length === 0) {
        setMeasured({ key, sec: flEstimatedRunSec(s) });
        return;
      }
      void measure(s, () => gone).then((sec) => {
        if (gone) return;
        // (a show none of whose runs ended in the time they were followed for: its estimate, and no less than that time)
        setMeasured({ key, sec: sec ?? flUnendedSec(s) });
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
      const call = ++calls.current;
      // (a later choice, another fight or a recording that has begun since: this one is no longer wanted)
      const stale = () => calls.current !== call || latest.current.key !== start.key || (latest.current.paused && !start.paused);
      setTarget(targetSec);
      void (async () => {
        const best = await flHpForLength(start.settings, targetSec, stale);
        if (calls.current === call) setTarget(null);
        if (!best) return;
        const now = latest.current.settings;
        const next = { ...now, flHp: best.hp };
        setMeasured({ key: fightLengthKey(next), sec: best.sec }); // (as measured above: the row says it at once)
        const own = flOwnClipSec(flClipBridge.getStatus().clip, now.recordingDuration);
        const clipSec = flClipSecFor(next, best.sec, own);
        update({ flHp: best.hp, ...(clipSec !== own ? { recordingDuration: clipSec } : {}) });
      })();
    },
    [update],
  );
  return { sec: measured?.sec ?? null, target, busy: measured?.key !== key || target !== null, fixed: flLengthSeeds(settings).length === 0, paceTo };
}
