import type { ModeContext, SoundEvent } from "./types";

/*
 * --- end-sting --- (round two, B4) The end sting: the held completion chord a mode rings on its verdict's step (ESCAPED!,
 * IN LINE!, the podium, FINAL FORM …), so the picture the run ends on is heard to the clip's end instead of falling silent
 * under its banner. One event (`endStingEvent()`):
 *  - type "hit" with loop "chord": the completion chord of lib/audio/loopTones.ts (`scheduleCompletionChord()`: five voices on
 *    the root, its ding and its sub thump), with `loopTremolo` (held 2 s with its 1.7 Hz tremolo, then the ~15 dB/s decay) and
 *    `loopMinor` for a loss;
 *  - `melody: false`: an accompaniment, which never uses up a melody note or a slice of the visitor's song;
 *  - ringVoice "extra": a sound with no contact behind it. A page with the visitor's own sound leaves it out, and the crew's
 *    measured moments (lib/insights/score.ts `contactSounds()`) and the planner's last note (lib/bot/planner.ts `lastSoundSec`)
 *    never count it, so every plan, digest and brief reads the run as before.
 * Never type "gap": bounce math's on-break rule counts the gap events of a step's queue (bounceMathRuntime.ts `endStep()`) and the
 * camera counts them (engine.ts `wallBreakSerial`), so a gap would play other physics on a link with that rule. Never a merge,
 * split or multiplier either. The root comes from the mode's state (its key, its chord), folded into the chord's register; the
 * sting takes no `ctx.random()` draw and writes no physics state, so no fingerprint moves. It rings on or after the run's first
 * contact only: the planner's `firstImpactSec` counts any event, so a sting before it would move every plan of the mode.
 */

/** The register the sting's root is folded into (Hz): from G2 up to, not including, G3 – the completion chord's own. */
export const END_STING_LOW_HZ = 98;
export const END_STING_HIGH_HZ = 196;

/** `hz` moved by whole octaves into [END_STING_LOW_HZ, END_STING_HIGH_HZ): the root of a sting on that note (C5 → C3). */
export function endStingRoot(hz: number): number {
  if (!(hz > 0) || !Number.isFinite(hz)) return END_STING_LOW_HZ;
  let f = hz;
  while (f >= END_STING_HIGH_HZ) f /= 2;
  while (f < END_STING_LOW_HZ) f *= 2;
  return f;
}

/**
 * The sting's level (the completion chord's `level`): a tail under the banner, about as loud as the clip's body, never its
 * climax. Measured on the fast export of the seven start looks it was built for (seed 7): at level 1 the held chord came 4–13 LU
 * over the run before it, so the export's loudness normalisation pulled that run down by up to 7 LU (Portal's 7.0, Journey's 5.1,
 * Polyrhythm's 4.4, the race's 4.1) to make room for its last 2 s; at 0.3 every run keeps its loudness within 0.6 LU and no clip
 * ends in silence. A mode whose run is quieter rings it lower (`EndStingOptions.level`: Polyrhythm's POLY_STING_LEVEL; and, measured
 * as a tail against the body – the loudest 3 s of the clip's last 3.5 s within about 1 LU of the loudest 3 s before them –
 * Bullseye's, Paddle Keep-Up's and the Beat Runner's, B-g5 review). (round two, Z1e) Measured that way on the start looks a visit
 * now plays (seed 7, 390 px; A9 changed only what the race and Polyrhythm draw): the race's tail ends +0.4 LU over its body (−0.8
 * without the sting), Polyrhythm's on its arcs (at POLY_STING_LEVEL) +0.6 (0.0) and String Battle's 25 s battle +0.2 (−0.5).
 */
export const END_STING_LEVEL = 0.3;

export interface EndStingOptions {
  /** A loss (GAME OVER, a fail): the chord's minor 10th. */
  minor?: boolean;
  /** The chord's level, 0–1 (END_STING_LEVEL when absent). */
  level?: number;
}

/** The sting's sound event on the note `rootHz` (folded by `endStingRoot()`). */
export function endStingEvent(rootHz: number, opts: EndStingOptions = {}): SoundEvent {
  const level = opts.level !== undefined && Number.isFinite(opts.level) ? Math.max(0, Math.min(1, opts.level)) : END_STING_LEVEL;
  const event: SoundEvent = { type: "hit", wallIndex: 0, loop: "chord", frequency: endStingRoot(rootHz), level, loopTremolo: true, melody: false, ringVoice: "extra" };
  if (opts.minor) event.loopMinor = true;
  return event;
}

/** Rings the sting: queues `endStingEvent()` on the step it is called in (the verdict's). */
export function ringEndSting(ctx: Pick<ModeContext, "addPendingSoundEvent">, rootHz: number, opts?: EndStingOptions): void {
  ctx.addPendingSoundEvent(endStingEvent(rootHz, opts));
}

/*
 * (round two, B5a) The drum ending: a verdict that lands on a beat (Beat Drop's last landing under ON BEAT!) closes on a crash
 * instead of a held chord – the loop voices' impact accent (lib/audio/loopTones.ts `scheduleImpactAccent()`: a kick, an 80 ms
 * high-passed noise crack and up to four chord stabs ringing out over 1.2 s) on a chord of the mode's own key, under the sting's
 * rules: a "hit" with ringVoice "extra", melody false, never a "gap", no random draw, on or after the run's first contact.
 */

/** The crash's level: over the landing's own drum and note, under the clip's loudest bars (measured: B5a's notes). */
export const END_CRASH_LEVEL = 0.5;

/** The crash's sound event on the chord `chordHz` (its first four positive notes; G2 alone if none). */
export function endCrashEvent(chordHz: readonly number[], opts: Pick<EndStingOptions, "level"> = {}): SoundEvent {
  const level = opts.level !== undefined && Number.isFinite(opts.level) ? Math.max(0, Math.min(1, opts.level)) : END_CRASH_LEVEL;
  const chord = chordHz.filter((f) => f > 0 && Number.isFinite(f)).slice(0, 4);
  if (chord.length === 0) chord.push(END_STING_LOW_HZ);
  return { type: "hit", wallIndex: 0, loop: "impact", frequency: chord[0], chord, level, melody: false, ringVoice: "extra" };
}
// --- end end-sting ---
