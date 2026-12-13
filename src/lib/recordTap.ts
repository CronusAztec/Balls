/*
 * --- record-tap --- (round four S4.1, owner decision D8) What a tap on Record Video does, as one pure plan. Pressed in the
 * middle of a run it used to start recording where the run was (Classic 4.1 s in: the clip began mid-flight, its first
 * bounces missing); now the run starts over on its own seed and the clip begins with the run's first frame, as Record Video
 * on a finished run and a whole-loop recording already did. The page (Simulator.tsx toggleRecording) follows the plan: it
 * holds the restarted run at its first frame until the recorder has copied it (`holdFirstFrame`), then lets it play and
 * starts the music bed and the beat grid over with it, so the bed does not lead the run by the recorder's start-up.
 * Kept as they were: a hand-played run (Beat Runner, Paddle: the visitor's own play is the clip) and a found run waiting at
 * its start (Find's Ready to start: it is at its first frame already) record from where they are. A paused run in the middle
 * restarts unpaused. No new words: Record Video's tooltip ("Records the stage as it plays") stays true.
 */

/** What the page knows as Record Video is pressed. */
export interface RecordTapState {
  /** A recording runs: the tap stops it. */
  recording: boolean;
  /** A run has been started (Start, a pick, a run on arrival). */
  started: boolean;
  /** The run's own clock (the engine's elapsed time, ms). */
  elapsedMs: number;
  /** The run is over (its end screen, or the hold before it). */
  finished: boolean;
  /** A found run held at its start (Find's Ready to start). */
  foundWaits: boolean;
  /** A run the visitor plays by hand (Beat Runner without auto jump, Paddle without auto). */
  handPlayed: boolean;
  /** Export whole loops on a looping run: the clip starts on a seam, the run's start. */
  wholeLoops: boolean;
  /** The run is paused. */
  paused: boolean;
}

export type RecordTapAction = "stop" | "start-then-record" | "record-now" | "restart-same-seed-then-record";

export interface RecordTapPlan {
  action: RecordTapAction;
  /** Hold the run at its first frame until the recorder has copied it, then let it go (and the music bed with it). */
  holdFirstFrame: boolean;
}

/** The plan of one tap on Record Video (see the header). */
export function recordStartPlan(s: RecordTapState): RecordTapPlan {
  if (s.recording) return { action: "stop", holdFirstFrame: false };
  // a run not started yet starts with the recording; a whole-loop clip holds that start, as it holds a restart
  if (!s.started) return { action: "start-then-record", holdFirstFrame: s.wholeLoops };
  // a finished run is recorded again from its own seed (review fix recording-export), and a whole-loop clip from its seam
  if (s.finished || s.wholeLoops) return { action: "restart-same-seed-then-record", holdFirstFrame: true };
  // the visitor's own play, and a found run already at its first frame, record from where they are
  if (s.handPlayed || s.foundWaits) return { action: "record-now", holdFirstFrame: false };
  // a run in the middle (or paused in it) starts over on its seed; one still at its first step plays on from there
  if (s.elapsedMs > 0 || s.paused) return { action: "restart-same-seed-then-record", holdFirstFrame: true };
  return { action: "record-now", holdFirstFrame: false };
}
// --- end record-tap ---
