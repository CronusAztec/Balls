import { describe, expect, it } from "vitest";
import type { ModeId, SoundEvent } from "@/lib/physics/types";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { clipStartSettings } from "@/lib/clipPacing";
import { endBannerHoldMs } from "@/lib/endHold";
import { END_STOP_DELAY_MS } from "@/lib/recording/fastRenderPlan";
import { LOOP_CHORD } from "@/lib/audio/loopTones";
import { midiToFrequency } from "@/lib/audio/scales";
import { END_CRASH_LEVEL, END_STING_HIGH_HZ, END_STING_LEVEL, END_STING_LOW_HZ, endCrashEvent, endStingEvent, endStingRoot, ringEndSting } from "@/lib/physics/endSting";
import { PODIUM_MS, CUP_MS, RACE_STING_HZ } from "@/lib/physics/modes/race";
import { POLY_RATIO_BASE_MIDI, POLY_STING_LEVEL } from "@/lib/physics/modes/polyrhythm";
import { HOME_CHORD } from "@/lib/physics/modes/glass";
import { linesKeyFrequency } from "@/lib/physics/modes/lines";
import { clearChord } from "@/lib/physics/modes/spiralGlass";
import { finalChord, OVERFLOW_STING_HZ } from "@/lib/physics/modes/mergeRing";
import { PS_CHORD_HZ } from "@/lib/physics/phaseSpiral";
// --- end-sting --- (round two, B5a) the games and fixed-length modes
import { BULLSEYE_STING_LEVEL, bullseyeCardShown, fanfareRoot } from "@/lib/physics/modes/bullseye";
import { rhythmChord } from "@/lib/physics/modes/jdmRhythm";
import { PD_STING_LEVEL } from "@/lib/physics/modes/paddle";
import { RUNNER_STING_LEVEL } from "@/lib/physics/modes/runner";
import { HOLD_SOUND_SEC, beatDropCrash, holdLandingLevel, holdLandingSound, landingSounds } from "@/lib/physics/modes/beatDrop";
import { BEAT_DROP_KINDS } from "@/lib/simulation/beatDropPlan";
import { closingChordEvent } from "@/lib/physics/modes/doublePendulum";
// --- end-sting --- (round two, B5b) the modes with sound-counting protected pins, and Colour Sort's wait
import { settingsFromSearchParams } from "@/lib/settings";
import { cardQuery } from "@/lib/thumbnails/heroMoments";
import { spawnFrequency } from "@/lib/physics/modes/landClaim";
import { SB_CIRCLE_STING_LEVEL, sbStingRoot } from "@/lib/physics/modes/stringBattle";
import { CS_RISER_LEVEL, CS_RISER_SEC, CS_TICK_IDLE_SEC, CS_TICK_LEVEL, CS_TICK_SEC, colourSortPitch, colourSortTickPitch } from "@/lib/physics/modes/colourSort";

/*
 * --- end-sting --- (round two, B4) The end sting (lib/physics/endSting.ts): the held completion chord a verdict rings on its own
 * step, so the picture a run ends on – the race's podium, IN LINE!, IN PHASE!, HOME, ESCAPED!, GLASS CLEARED, FINAL FORM – is
 * heard to the clip's end. Each mode's start look (a bare studio visit) on seeds 1–3, headless: the sting comes on the verdict's
 * step, and from the verdict to the clip's end (the run's end, the canvas' banner hold, the recorder's stop) nothing goes quiet
 * for more than 1.5 s. A sting is a "hit" with ringVoice "extra", never a "gap", pitched from the mode's state.
 */

const WORLD = { width: 800, height: 450 };
const STEP_MS = 1000 / 60;
/** How long a held completion chord is heard (s): its tremolo hold, then the first 20 dB of its decay. */
const HELD_SEC = LOOP_CHORD.sustain + 20 / LOOP_CHORD.decayDbPerSec;
/** How long any other sound is counted as heard (s): a short note, on the safe side. */
const NOTE_SEC = 0.25;
/** The longest silence allowed between the verdict and the clip's end (s). */
const MAX_QUIET_SEC = 1.5;

/** The start look's engine of `mode` (a bare studio visit) for `seed`, with `patch` over it. */
function startEngine(mode: ModeId, seed: number, patch: Partial<SimulatorSettings> = {}): PhysicsEngine {
  const s = { ...defaultSettings(mode), ...clipStartSettings(mode), ...patch } as SimulatorSettings;
  const f = finderRequestOfSettings(s, WORLD, 60);
  return createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, seed) as PhysicsEngine;
}

interface Logged {
  sec: number;
  ev: SoundEvent;
}

/** Runs to the run's end (at most `capSec`), logging every sound and the first step `verdict` holds. */
function runToEnd(e: PhysicsEngine, verdict: (e: PhysicsEngine) => boolean, capSec = 120): { log: Logged[]; verdictSec: number; endSec: number } {
  const log: Logged[] = [];
  let verdictSec = -1;
  for (let frame = 0; frame < capSec * 60 && !e.isSimulationFinished(); frame++) {
    e.update(STEP_MS, 0);
    const sec = e.getElapsedMs() / 1000;
    for (const ev of e.consumeSoundEvents()) log.push({ sec, ev });
    if (verdictSec < 0 && verdict(e)) verdictSec = sec;
  }
  return { log, verdictSec, endSec: e.getElapsedMs() / 1000 };
}

/** The longest stretch from `fromSec` to `toSec` that no logged sound covers (s). */
function longestQuiet(log: readonly Logged[], fromSec: number, toSec: number): number {
  const spans = log.map(({ sec, ev }) => [sec, sec + (ev.loop === "chord" && ev.loopTremolo ? HELD_SEC : NOTE_SEC)] as const).sort((a, b) => a[0] - b[0]);
  let quiet = 0;
  let heardTo = fromSec;
  for (const [a, b] of spans) {
    if (b <= heardTo) continue;
    if (a > heardTo) quiet = Math.max(quiet, Math.min(a, toSec) - heardTo);
    heardTo = Math.max(heardTo, b);
    if (heardTo >= toSec) break;
  }
  return Math.max(quiet, toSec - heardTo);
}

/** The clip's end (s) for a run of `mode` that finished at `endSec`: the canvas' banner hold, then the recorder's stop. */
function clipEndSec(mode: ModeId, endSec: number): number {
  return endSec + (endBannerHoldMs({ mode, captioned: false, loopHud: false }) + END_STOP_DELAY_MS) / 1000;
}

interface Verdict {
  mode: ModeId;
  /** The verdict's first step. */
  at: (e: PhysicsEngine) => boolean;
  /** The root (Hz, before the fold) the sting is pitched on, read from the run's state. */
  root: (e: PhysicsEngine) => number;
  /** The sting's level, where the mode rings it under END_STING_LEVEL. */
  level?: number;
}

const VERDICTS: Verdict[] = [
  { mode: "race", at: (e) => e.getRaceProgress().phase === "podium", root: () => RACE_STING_HZ },
  { mode: "pendulum", at: (e) => e.getPendulumProgress().finished, root: (e) => Math.min(...e.getPendulumView().bobs.map((b) => b.pitch)) },
  { mode: "polyrhythm", at: (e) => e.getPolyrhythmProgress().finished, root: () => midiToFrequency(POLY_RATIO_BASE_MIDI), level: POLY_STING_LEVEL },
  { mode: "journey", at: (e) => e.getJourneyView().homeReached, root: () => HOME_CHORD[0] },
  { mode: "portal", at: (e) => e.hasPortalEscaped(), root: () => linesKeyFrequency(0) },
  { mode: "spiralGlass", at: (e) => e.getSpiralGlassView().clearedMs >= 0, root: (e) => clearChord(e.getSpiralGlassView().layout!.turns)[0] },
  { mode: "mergeRing", at: (e) => e.getMergeRingView().finalMs >= 0, root: (e) => finalChord(e.getMergeRingView().settings.tiers)[0] },
];

describe("the end sting (lib/physics/endSting.ts)", () => {
  it("is one held completion chord: a 'hit' of its own (ringVoice 'extra'), never a 'gap', folded into G2–G3", () => {
    expect(endStingEvent(523.25)).toEqual({ type: "hit", wallIndex: 0, loop: "chord", frequency: 523.25 / 4, level: END_STING_LEVEL, loopTremolo: true, melody: false, ringVoice: "extra" });
    // a tail under the banner, not the clip's climax: a full-level held chord pulled a sparse export's whole run down 4-7 LU
    expect(END_STING_LEVEL).toBeGreaterThan(0);
    expect(END_STING_LEVEL).toBeLessThanOrEqual(0.5);
    expect(endStingEvent(110, { minor: true, level: 0.6 })).toEqual({ type: "hit", wallIndex: 0, loop: "chord", frequency: 110, level: 0.6, loopTremolo: true, melody: false, ringVoice: "extra", loopMinor: true });
    for (const hz of [27.5, 98, 130.81, 195.99, 196, 440, 4186]) {
      const f = endStingRoot(hz);
      expect([hz, f >= END_STING_LOW_HZ && f < END_STING_HIGH_HZ]).toEqual([hz, true]);
      expect(Math.log2(f / hz) % 1).toBeCloseTo(0, 9); // whole octaves only: the same note
    }
    // a bad note still rings (on G2), and a bad level is clamped into 0–1
    expect(endStingRoot(Number.NaN)).toBe(END_STING_LOW_HZ);
    expect(endStingRoot(-5)).toBe(END_STING_LOW_HZ);
    expect(endStingEvent(110, { level: 7 }).level).toBe(1);
    // queued as it is, through the mode's context alone: no random draw, nothing else touched
    const queued: SoundEvent[] = [];
    ringEndSting({ addPendingSoundEvent: (ev) => queued.push(ev) }, 261.63, { minor: true });
    expect(queued).toEqual([endStingEvent(261.63, { minor: true })]);
  });

  for (const v of VERDICTS) {
    it(`rings on ${v.mode}'s verdict step, and its start look's clip never goes quiet for 1.5 s after it (seeds 1-3)`, () => {
      let stung = 0;
      for (const seed of [1, 2, 3]) {
        const e = startEngine(v.mode, seed);
        let root = -1;
        const { log, verdictSec, endSec } = runToEnd(e, (x) => {
          const now = v.at(x);
          if (now && root < 0) root = v.root(x);
          return now;
        });
        expect([v.mode, seed, e.isSimulationFinished()]).toEqual([v.mode, seed, true]);
        if (v.mode === "mergeRing" && verdictSec < 0) {
          // an OVERFLOW instead of the final form: its own minor chord, held with its tremolo, as before (merge-ring-staged)
          const last = log.filter((l) => l.sec >= endSec - 1e-9);
          expect(last.some((l) => l.ev.loop === "chord" && l.ev.loopMinor && l.ev.loopTremolo && l.ev.frequency === OVERFLOW_STING_HZ)).toBe(true);
          expect(log.some((l) => l.ev.ringVoice === "extra" && l.ev.loop === "chord")).toBe(false);
          continue;
        }
        stung++;
        expect([v.mode, seed, verdictSec > 0]).toEqual([v.mode, seed, true]);
        const stings = log.filter((l) => l.ev.loop === "chord" && l.ev.ringVoice === "extra");
        // one sting, on the verdict's step (race: and one more if the cup table comes up), on the note the state names
        expect([v.mode, seed, stings.length > 0 ? stings[0].sec : -1]).toEqual([v.mode, seed, verdictSec]);
        expect(stings[0].ev).toEqual(endStingEvent(root, { level: v.level }));
        expect(stings).toHaveLength(1);
        // a sound of its own, on or after the run's first sound (the planner's firstImpactSec counts any event)
        expect(log[0].sec).toBeLessThan(verdictSec);
        expect(log.every((l) => l.ev.type !== "gap" || l.ev.ringVoice !== "extra")).toBe(true);
        const quiet = longestQuiet(log, verdictSec, clipEndSec(v.mode, endSec));
        expect([v.mode, seed, quiet <= MAX_QUIET_SEC]).toEqual([v.mode, seed, true]);
      }
      expect(stung).toBeGreaterThan(0);
    }, 120_000);
  }

  it("rings the race's cup table in too, so a race with the cup is heard to its end", () => {
    for (const seed of [1, 2]) {
      const e = startEngine("race", seed, { rcCup: true });
      let cupSec = -1;
      const { log, verdictSec, endSec } = runToEnd(e, (x) => x.getRaceProgress().phase === "podium");
      for (const l of log) if (cupSec < 0 && l.sec >= verdictSec + PODIUM_MS / 1000 - 1e-9 && l.ev.ringVoice === "extra") cupSec = l.sec;
      const stings = log.filter((l) => l.ev.loop === "chord" && l.ev.ringVoice === "extra");
      expect(stings.map((l) => l.sec)).toEqual([verdictSec, cupSec]);
      expect(stings.every((l) => l.ev.frequency === endStingRoot(RACE_STING_HZ))).toBe(true);
      expect(endSec - cupSec).toBeCloseTo(CUP_MS / 1000, 1);
      expect(longestQuiet(log, verdictSec, clipEndSec("race", endSec))).toBeLessThanOrEqual(MAX_QUIET_SEC);
    }
  }, 120_000);

  it("closes a drum ending on a crash: the impact accent on the mode's chord, a 'hit' of its own (ringVoice 'extra'), never a 'gap'", () => {
    expect(endCrashEvent([130.81, 164.81, 196, 261.63, 329.63])).toEqual({ type: "hit", wallIndex: 0, loop: "impact", frequency: 130.81, chord: [130.81, 164.81, 196, 261.63], level: END_CRASH_LEVEL, melody: false, ringVoice: "extra" });
    expect(END_CRASH_LEVEL).toBeGreaterThan(0);
    expect(END_CRASH_LEVEL).toBeLessThanOrEqual(0.6);
    // bad notes are left out (G2 alone if none is left), a bad level is clamped into 0–1
    expect(endCrashEvent([Number.NaN, -1, 0]).chord).toEqual([END_STING_LOW_HZ]);
    expect(endCrashEvent([110], { level: 3 }).level).toBe(1);
    expect(endCrashEvent([110], { level: Number.NaN }).level).toBe(END_CRASH_LEVEL);
  });

  it("rings the phase spiral's own IN PHASE! chord as every alignment before it, and the sting under it on its root", () => {
    // (B-g5 review) held at level 1 with its tremolo, the phase spiral's last alignment chord made the clip's last 3.5 s its loudest
    // by 3.1 LU: it rings unheld, as every alignment's, and the sting holds IN PHASE! on at POLY_STING_LEVEL, as on the plain path
    const e = startEngine("polyrhythm", 1, { prLoopSound: true });
    const { log, endSec } = runToEnd(e, (x) => x.getPolyrhythmProgress().finished);
    const last = log.filter((l) => l.sec >= endSec - 1e-9 && l.ev.loop === "chord");
    expect(last.map((l) => l.ev)).toEqual([{ type: "hit", wallIndex: 0, loop: "chord", frequency: PS_CHORD_HZ, level: 1, melody: false }, endStingEvent(PS_CHORD_HZ, { level: POLY_STING_LEVEL })]);
    // every alignment before it rings its chord as before: not held, and no sting
    expect(log.filter((l) => l.sec < endSec - 1e-9 && l.ev.loop === "chord").every((l) => !l.ev.loopTremolo && !l.ev.ringVoice)).toBe(true);
    expect(log.filter((l) => l.ev.ringVoice === "extra").map((l) => l.sec)).toEqual([endSec]);
  }, 120_000);
});

/*
 * (round two, B5a) The games and the fixed-length modes, each from its own hold: Bullseye's TOTAL (FINAL_HOLD_MS) as its card comes
 * up, the Beat Runner's LEVEL COMPLETE! (FINISH_HOLD_SEC), Paddle Keep-Up's win card or GAME OVER (GAME_OVER_HOLD_SEC; minor for
 * the loss), Beat Drop's last landing under ON BEAT! (END_HOLD_SEC; a crash) and Double Pendulum's TIME! (its finale). The page and
 * the fast export keep stepping a finished run to the clip's end, so the run is followed there.
 */

/** Runs to the clip's end (the run's end, the canvas' banner hold, the recorder's stop), logging every sound and the verdict's first step. */
function runToClipEnd(mode: ModeId, e: PhysicsEngine, verdict: (e: PhysicsEngine) => boolean, capSec = 120): { log: Logged[]; verdictSec: number; endSec: number; clipEnd: number } {
  const log: Logged[] = [];
  let verdictSec = -1;
  let endSec = -1;
  let clipEnd = capSec;
  for (let frame = 0; frame < capSec * 60; frame++) {
    e.update(STEP_MS, 0);
    const sec = e.getElapsedMs() / 1000;
    for (const ev of e.consumeSoundEvents()) log.push({ sec, ev });
    if (verdictSec < 0 && verdict(e)) verdictSec = sec;
    if (endSec < 0 && e.isSimulationFinished()) {
      endSec = sec;
      clipEnd = clipEndSec(mode, endSec);
    }
    if (endSec >= 0 && sec >= clipEnd - 1e-9) break;
  }
  return { log, verdictSec, endSec, clipEnd };
}

interface GameVerdict {
  mode: ModeId;
  /** The verdict's first step. */
  at: (e: PhysicsEngine) => boolean;
  /** The sting it rings, from the run's state on that step. */
  sting: (e: PhysicsEngine) => SoundEvent;
}

const GAME_VERDICTS: GameVerdict[] = [
  { mode: "bullseye", at: (e) => bullseyeCardShown(e.getBullseyeView()), sting: (e) => endStingEvent(fanfareRoot(e.getBullseyeView().settings.rootNote), { level: BULLSEYE_STING_LEVEL }) },
  {
    mode: "runner",
    at: (e) => e.getRunnerView().crossed,
    sting: (e) => {
      const { scale, rootNote } = e.getRunnerView().settings;
      return endStingEvent(rhythmChord(7, scale, rootNote)[0], { level: RUNNER_STING_LEVEL });
    },
  },
  {
    mode: "paddle",
    at: (e) => e.getPaddleView().over,
    sting: (e) => {
      const v = e.getPaddleView();
      const { scale, rootNote } = v.settings;
      return v.won ? endStingEvent(rhythmChord(7, scale, rootNote)[0], { level: PD_STING_LEVEL }) : endStingEvent(rhythmChord(-7, scale, rootNote)[0], { minor: true, level: PD_STING_LEVEL });
    },
  },
  {
    mode: "beatDrop",
    at: (e) => {
      const v = e.getBeatDropView();
      return v.plannedLandings > 0 && v.landed >= v.plannedLandings;
    },
    sting: (e) => {
      const { scale, rootNote } = e.getBeatDropView().settings;
      return beatDropCrash(scale, rootNote);
    },
  },
  { mode: "doublePendulum", at: (e) => e.getDoublePendulumView().finale, sting: (e) => endStingEvent(closingChordEvent(e.getDoublePendulumView().settings).frequency!) },
];

/** A sting of the B5a modes: the held chord or the crash (the hold's landings are extras too, but plain hits). */
const isSting = (ev: SoundEvent) => ev.ringVoice === "extra" && (ev.loop === "chord" || ev.loop === "impact");

describe("the end sting, part 2: the games and fixed-length modes, from their own holds (B5a)", () => {
  for (const v of GAME_VERDICTS) {
    it(`rings on ${v.mode}'s verdict step, and its start look's clip never goes quiet for 1.5 s after it (seeds 1-3)`, () => {
      for (const seed of [1, 2, 3]) {
        const e = startEngine(v.mode, seed);
        let expected: SoundEvent | null = null;
        const { log, verdictSec, endSec, clipEnd } = runToClipEnd(v.mode, e, (x) => {
          const now = v.at(x);
          if (now && !expected) expected = v.sting(x);
          return now;
        });
        expect([v.mode, seed, endSec > 0, verdictSec > 0]).toEqual([v.mode, seed, true, true]);
        const stings = log.filter((l) => isSting(l.ev));
        // one sting, on the verdict's step, as the state names it
        expect([v.mode, seed, stings.map((l) => l.sec)]).toEqual([v.mode, seed, [verdictSec]]);
        expect(stings[0].ev).toEqual(expected);
        // a sound of its own, after the run's first sound (the planner's firstImpactSec counts any event); no extra is a gap
        expect(log[0].sec).toBeLessThan(verdictSec);
        expect(log.every((l) => l.ev.type !== "gap" || l.ev.ringVoice !== "extra")).toBe(true);
        const quiet = longestQuiet(log, verdictSec, clipEnd);
        expect([v.mode, seed, quiet <= MAX_QUIET_SEC]).toEqual([v.mode, seed, true]);
      }
    }, 120_000);
  }

  it("rings Paddle Keep-Up's win card on the tonic and its GAME OVER on the low tonic's minor chord", () => {
    const outcomes: string[] = [];
    // (round two, Z1e) the GAME OVER case pins the link base's skill of 0.7: on the start look's 0.85 (A9) seed 2 lasts to 73 s,
    // at 0.7 it is out at 12 s, the early GAME OVER this case was written on
    for (const [patch, seed] of [[{ pdGoal: 5, pdSkill: 1 }, 1] as const, [{ pdGoal: 0, pdSkill: 0.7 }, 2] as const]) {
      const e = startEngine("paddle", seed, patch);
      const { log, verdictSec } = runToClipEnd("paddle", e, (x) => x.getPaddleView().over);
      const view = e.getPaddleView();
      const { scale, rootNote } = view.settings;
      outcomes.push(view.won ? "won" : "over");
      const stings = log.filter((l) => isSting(l.ev));
      expect(stings.map((l) => l.sec)).toEqual([verdictSec]);
      expect(stings[0].ev).toEqual(view.won ? endStingEvent(rhythmChord(7, scale, rootNote)[0], { level: PD_STING_LEVEL }) : endStingEvent(rhythmChord(-7, scale, rootNote)[0], { minor: true, level: PD_STING_LEVEL }));
    }
    expect(outcomes).toEqual(["won", "over"]);
  }, 120_000);

  it("plays Beat Drop's hold out: the landings after the clip's last one sound as extras, fading, then nothing", () => {
    for (const seed of [1, 2]) {
      const e = startEngine("beatDrop", seed);
      const view = e.getBeatDropView();
      // the page keeps stepping a finished run: follow it 3 s past its end
      const log: Logged[] = [];
      for (let frame = 0; frame < 120 * 60; frame++) {
        e.update(STEP_MS, 0);
        const sec = e.getElapsedMs() / 1000;
        for (const ev of e.consumeSoundEvents()) log.push({ sec, ev });
        if (e.isSimulationFinished() && sec > view.finishMs / 1000 + 3) break;
      }
      const { plan, settings: s } = view;
      const last = view.lastLanding;
      const lastSec = plan.t[last];
      expect([seed, view.landed, last >= 0]).toEqual([seed, view.plannedLandings, true]);
      // every landing after the clip's last one, up to HOLD_SOUND_SEC, sounds on its own step as before – extras, fading
      let heard = 0;
      for (let k = last + 1; k < plan.count && plan.t[k] <= lastSec + HOLD_SOUND_SEC + 1e-9; k++) {
        const n = k - last;
        const expected = landingSounds(s.sound, BEAT_DROP_KINDS[plan.kind[k]] ?? "plank", plan.drum[k], plan.downbeat[k] === 1, view.landed - 1 + n, s.scale, s.rootNote, []).map((ev) => holdLandingSound(ev, holdLandingLevel(n)));
        const at = log.filter((l) => l.ev.ringVoice === "extra" && !isSting(l.ev) && Math.abs(l.sec - plan.t[k]) < STEP_MS / 1000 + 1e-6);
        expect([seed, k, at.map((l) => l.ev)]).toEqual([seed, k, expected]);
        heard++;
      }
      expect(heard).toBeGreaterThanOrEqual(2);
      expect(holdLandingLevel(2)).toBeLessThan(holdLandingLevel(1));
      // nothing after the hold's window; the counters and the ON BEAT! card read the clip's landings only
      expect(log.filter((l) => l.sec > lastSec + HOLD_SOUND_SEC + STEP_MS / 1000 + 1e-6)).toEqual([]);
      expect(log.filter((l) => l.sec > lastSec + 1e-9).every((l) => l.ev.ringVoice === "extra" || l.ev.bdDrum === "hat")).toBe(true);
      expect(view.landed).toBe(view.plannedLandings);
    }
  }, 120_000);
});

/*
 * (round two, B5b) The modes whose protected pins count their sounds: Land Claim's verdict (the wall's finish(), after its KO)
 * and String Battle's (every style's finish()), each held through the page's own finish hold (Simulator.tsx
 * LAND_CLAIM_FINISH_HOLD_MS, STRING_BATTLE_FINISH_HOLD_MS: 3 s, then the recorder's stop). Their pins count every sound of a
 * seed-7 run's first 6 s at 30, 60 and 120 fps, so the sting rings only where the verdict lands after that window: every pinned
 * run's does (tests/landClaim.test.ts `pinned`, tests/stringCircle.test.ts PIN_DEFAULT and PIN_HEXAGON). And Colour Sort's
 * wait for its last stragglers, which ran up to 8.6 s with no sound before its completion chord.
 */

/** The page's finish hold of Land Claim and String Battle (s): Simulator.tsx LAND_CLAIM_FINISH_HOLD_MS and STRING_BATTLE_FINISH_HOLD_MS. */
const ARENA_FINISH_HOLD_SEC = 3;

/** The engine of `settings` for `seed` in `world` (the pins' own worlds), as the finder builds it. */
function engineOf(settings: SimulatorSettings, seed: number, world = WORLD): PhysicsEngine {
  const f = finderRequestOfSettings(settings, world, 60);
  return createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, seed) as PhysicsEngine;
}

/** String Battle's sting from its verdict's state: the winner's note (the first slot's, minor, when shared), lower in the circle style. */
function stringBattleSting(e: PhysicsEngine): SoundEvent {
  const v = e.getStringBattleView();
  const circle = v.circle !== null;
  return endStingEvent(sbStingRoot(Math.max(0, v.winner), circle), { minor: v.winner < 0, level: circle ? SB_CIRCLE_STING_LEVEL : undefined });
}

interface ArenaVerdict {
  label: string;
  mode: ModeId;
  settings: () => SimulatorSettings;
  at: (e: PhysicsEngine) => boolean;
  sting: (e: PhysicsEngine) => SoundEvent;
}

const ARENA_VERDICTS: ArenaVerdict[] = [
  {
    label: "Land Claim's start look",
    mode: "landClaim",
    settings: () => ({ ...defaultSettings("landClaim"), ...clipStartSettings("landClaim") }) as SimulatorSettings,
    at: (e) => e.getLandClaimView().finished,
    sting: (e) => {
      const w = e.getLandClaimView().verdict.winner;
      return endStingEvent(spawnFrequency(Math.max(0, w)), { minor: w < 0 });
    },
  },
  {
    label: "Land Claim's card",
    mode: "landClaim",
    settings: () => settingsFromSearchParams(new URLSearchParams(cardQuery("landClaim"))) as SimulatorSettings,
    at: (e) => e.getLandClaimView().finished,
    sting: (e) => {
      const w = e.getLandClaimView().verdict.winner;
      return endStingEvent(spawnFrequency(Math.max(0, w)), { minor: w < 0 });
    },
  },
  {
    label: "String Battle's start look",
    mode: "stringBattle",
    settings: () => ({ ...defaultSettings("stringBattle"), ...clipStartSettings("stringBattle") }) as SimulatorSettings,
    at: (e) => e.getStringBattleView().finished,
    sting: (e) => stringBattleSting(e),
  },
  {
    label: "String Battle's card (String Circle, its clip limit)",
    mode: "stringBattle",
    settings: () => settingsFromSearchParams(new URLSearchParams(cardQuery("stringBattle"))) as SimulatorSettings,
    at: (e) => e.getStringBattleView().finished && e.getStringBattleView().circle !== null,
    sting: (e) => stringBattleSting(e),
  },
];

describe("the end sting, part 3: the modes whose protected pins count their sounds (B5b)", () => {
  for (const v of ARENA_VERDICTS) {
    it(`rings on ${v.label} verdict step, and its finish hold never goes quiet for 1.5 s (seeds 1-3)`, () => {
      for (const seed of [1, 2, 3]) {
        const e = engineOf(v.settings(), seed);
        let expected: SoundEvent | null = null;
        const log: Logged[] = [];
        let verdictSec = -1;
        // the page and the fast export step a finished run through its finish hold, then the recorder's stop
        for (let frame = 0; frame < 150 * 60; frame++) {
          e.update(STEP_MS, 0);
          const sec = e.getElapsedMs() / 1000;
          for (const ev of e.consumeSoundEvents()) log.push({ sec, ev });
          if (verdictSec < 0 && v.at(e)) {
            verdictSec = sec;
            expected = v.sting(e);
          }
          if (verdictSec >= 0 && sec >= verdictSec + ARENA_FINISH_HOLD_SEC + END_STOP_DELAY_MS / 1000 - 1e-9) break;
        }
        expect([v.label, seed, verdictSec > 0, e.isSimulationFinished()]).toEqual([v.label, seed, true, true]);
        const stings = log.filter((l) => l.ev.ringVoice === "extra");
        // one sting, on the verdict's step, as the state names it (Land Claim's: right after its KO, still the run's last contact sound)
        expect([v.label, seed, stings.map((l) => l.sec)]).toEqual([v.label, seed, [verdictSec]]);
        expect(stings[0].ev).toEqual(expected);
        if (v.mode === "landClaim") {
          const onStep = log.filter((l) => l.sec === verdictSec);
          expect(onStep.slice(-2).map((l) => l.ev)).toEqual([expect.objectContaining({ lcSound: "ko", accent: true }), expected]);
        }
        expect(log[0].sec).toBeLessThan(verdictSec);
        expect(log.every((l) => l.ev.type !== "gap" || l.ev.ringVoice !== "extra")).toBe(true);
        const quiet = longestQuiet(log, verdictSec, verdictSec + ARENA_FINISH_HOLD_SEC + END_STOP_DELAY_MS / 1000);
        expect([v.label, seed, quiet <= MAX_QUIET_SEC]).toEqual([v.label, seed, true]);
      }
    }, 120_000);
  }

  it("rings no pinned run's sting inside the 6 s its protected pin counts sounds over, at 30, 60 and 120 fps", () => {
    // the pinned configs of tests/landClaim.test.ts (`pinned`, 800 × 800) and tests/stringCircle.test.ts (PIN_DEFAULT, PIN_HEXAGON, 800 × 450), seed 7
    const lc = (patch: Partial<SimulatorSettings>) => ({ ...defaultSettings("landClaim"), ...patch }) as SimulatorSettings;
    const sc = (patch: Partial<SimulatorSettings>) => ({ ...defaultSettings("stringBattle"), sbStyle: "circle", sbLife: "lives", ...patch }) as SimulatorSettings;
    const pins: [string, SimulatorSettings, { width: number; height: number }][] = [
      ["landClaim {}", lc({}), { width: 800, height: 800 }],
      ["landClaim claim hexagon", lc({ lcRule: "claim", lcArena: "hexagon" }), { width: 800, height: 800 }],
      ["landClaim steal circle 10 s", lc({ lcRule: "steal", lcArena: "circle", lcDuration: 10 }), { width: 800, height: 800 }],
      ["PIN_DEFAULT", sc({}), { width: 800, height: 450 }],
      ["PIN_HEXAGON", sc({ sbArena: "hexagon", sbBalls: 6, sbLives: 2, sbRate: 20, sbCut: 80 }), { width: 800, height: 450 }],
    ];
    for (const [name, settings, world] of pins) {
      for (const fps of [30, 60, 120]) {
        const e = engineOf(settings, 7, world);
        const frameMs = 1000 / fps;
        let extras = 0;
        for (let i = 0; i < Math.round(6000 / frameMs); i++) {
          e.update(frameMs, 0);
          extras += e.consumeSoundEvents().filter((ev) => ev.ringVoice === "extra").length;
        }
        expect([name, fps, e.isSimulationFinished(), extras]).toEqual([name, fps, false, 0]);
      }
    }
  }, 120_000);
});

describe("Colour Sort's wait for its last stragglers: the gates' tick and the time limit's riser (B5b)", () => {
  it("ticks while the sort waits, climbing to the chord, so its first visit never goes quiet for 1 s from the first pass to the chord (seeds 1-3)", () => {
    let ticked = 0;
    for (const seed of [1, 2, 3]) {
      const e = startEngine("colourSort", seed);
      const v = e.getColourSortView();
      const log: Logged[] = [];
      let completeSec = -1;
      for (let frame = 0; frame < 90 * 60 && completeSec < 0; frame++) {
        e.update(STEP_MS, 0);
        const sec = e.getElapsedMs() / 1000;
        for (const ev of e.consumeSoundEvents()) log.push({ sec, ev });
        if (v.completions > 0) completeSec = sec;
      }
      expect([seed, completeSec > 0, v.firstEnd]).toEqual([seed, true, "sorted"]);
      // the run's first sound is a gate pass's pluck, as before (the planner's firstImpactSec counts any event)
      expect(log[0].ev.loop).toBe("pluck");
      expect(log[0].ev.ringVoice).toBeUndefined();
      const ticks = log.filter((l) => l.ev.ringVoice === "extra");
      ticked += ticks.length;
      for (const t of ticks) {
        expect(t.ev).toMatchObject({ type: "hit", wallIndex: 0, loop: "step", level: CS_TICK_LEVEL, melody: false, ringVoice: "extra" });
        // each tick comes CS_TICK_IDLE_SEC after the last pass at the earliest, and no pass's pluck shares its step
        const before = log.filter((l) => l.sec < t.sec + 1e-9 && l.ev.loop === "pluck");
        const lastPass = before[before.length - 1].sec;
        expect(t.sec - lastPass).toBeGreaterThanOrEqual(CS_TICK_IDLE_SEC - STEP_MS / 1000 - 1e-6);
        expect(log.some((l) => l.sec === t.sec && l.ev.loop === "pluck")).toBe(false);
      }
      // the ticks of one wait climb, CS_TICK_SEC apart (whole steps), on the colour of the stragglers
      const waits: Logged[][] = [];
      for (const t of ticks) {
        const prev = waits[waits.length - 1];
        if (prev && t.sec - prev[prev.length - 1].sec < CS_TICK_SEC + STEP_MS / 1000 + 1e-6) prev.push(t);
        else waits.push([t]);
      }
      for (const w of waits) {
        for (let k = 1; k < w.length; k++) {
          expect(w[k].sec - w[k - 1].sec).toBeCloseTo(CS_TICK_SEC, 1);
          expect(w[k].ev.frequency!).toBeGreaterThanOrEqual(w[k - 1].ev.frequency!);
        }
        const pitches = [0, 1, 2, 3].map((c) => colourSortTickPitch(c, v.colours, 0));
        expect(pitches.some((p) => Math.abs(p - w[0].ev.frequency!) < 1e-9)).toBe(true);
      }
      // from the cycle's first pass to its completion chord, nothing is quiet for 1 s
      expect([seed, longestQuiet(log, log[0].sec, completeSec) <= 1]).toEqual([seed, true]);
    }
    expect(ticked).toBeGreaterThan(0);
  }, 120_000);

  it("plays every cycle's wait alike: the loop's second cycle sounds as its first", () => {
    const e = startEngine("colourSort", 2);
    const v = e.getColourSortView();
    const cycles: string[][] = [[], []];
    for (let frame = 0; frame < 120 * 60 && v.seams < 2; frame++) {
      e.update(STEP_MS, 0);
      const at = v.seams;
      const t = Math.round(e.getElapsedMs() - v.cycleStartMs);
      for (const ev of e.consumeSoundEvents()) if (at < 2) cycles[at].push(`${t} ${ev.loop} ${ev.frequency ?? ""} ${ev.level ?? ""} ${ev.ringVoice ?? ""}`);
    }
    expect(v.seams).toBe(2);
    expect(cycles[0].filter((x) => x.endsWith("extra")).length).toBeGreaterThan(0);
    // (the seam's cut opens the second cycle; the first has none)
    const sounds = (c: string[]) => c.filter((x) => !x.includes(" cut "));
    expect(cycles[1].filter((x) => x.includes(" cut "))).toHaveLength(1);
    expect(sounds(cycles[1])).toEqual(sounds(cycles[0]));
  }, 120_000);

  it("rises into a timed-out sort's chord: one riser, its last CS_RISER_SEC, from the outer colour's note", () => {
    const e = startEngine("colourSort", 1, { csLimit: 5 } as Partial<SimulatorSettings>);
    const v = e.getColourSortView();
    const log: Logged[] = [];
    let completeSec = -1;
    for (let frame = 0; frame < 30 * 60 && completeSec < 0; frame++) {
      e.update(STEP_MS, 0);
      const sec = e.getElapsedMs() / 1000;
      for (const ev of e.consumeSoundEvents()) log.push({ sec, ev });
      if (v.completions > 0) completeSec = sec;
    }
    expect(v.firstEnd).toBe("limit");
    const risers = log.filter((l) => l.ev.loop === "riser");
    expect(risers).toHaveLength(1);
    const r = risers[0];
    expect(r.ev).toMatchObject({ type: "hit", wallIndex: 0, frequency: colourSortPitch(v.colours - 1, v.colours), level: CS_RISER_LEVEL, melody: false, ringVoice: "extra" });
    expect(r.sec).toBeGreaterThanOrEqual(5 - CS_RISER_SEC - 1e-6);
    expect(r.sec).toBeLessThan(5 - CS_RISER_SEC + STEP_MS / 1000 + 1e-6);
    expect(r.sec + r.ev.loopSec!).toBeCloseTo(completeSec, 1);
    expect(log.find((l) => l.ev.loop === "chord")!.ev.loopMinor).toBe(true);
  }, 120_000);
});
// --- end end-sting ---
