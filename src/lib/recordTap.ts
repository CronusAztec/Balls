import type { SimulatorSettings } from "@/lib/settings"; // (types only: the module stays pure)
import type { LoopCaptionContext } from "@/lib/publish/loopCaption"; // (a type only)
import type { ClipKit } from "@/lib/publish/clips"; // (a type only)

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
 * (S4 review) A split-screen race in the middle is recorded from where it is, as before: a restart replays the first arena's
 * seed only, and the other arenas would start a new race (their seeds stay unknown unless Find or a link set them), so the
 * clip would not be the race on the stage (Share's link leaves a race's seeds to its settings too: runLink.ts shareSeedOf).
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
  /** A split-screen race is on (two or four arenas): only the first arena's seed is the page's to replay. */
  race?: boolean;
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
  // (S4 review) a race in the middle too: a restart would replay its first arena only, the others on new seeds
  if (s.race) return { action: "record-now", holdFirstFrame: false };
  // a run in the middle (or paused in it) starts over on its seed; one still at its first step plays on from there
  if (s.elapsedMs > 0 || s.paused) return { action: "restart-same-seed-then-record", holdFirstFrame: true };
  return { action: "record-now", holdFirstFrame: false };
}
// --- end record-tap ---

/*
 * --- clip-run --- (round four follow-ups) Which run a recorded clip shows. The page read it as the recording stopped: the
 * look and the seed on the stage then. A Find that lands during a recording has put its found run there already (its seed
 * set, the run waiting at 0.0), so the result's Copy link, the Publish offer and the export count named a run the clip never
 * showed (Classic at 500 x 500: the clip played seed 801957240, its link said 736230139). The clip's run is the last run
 * that played under the recorder. The finder notes the run on the stage as its find lands during a recording, before it sets
 * the found seed (`clipRunNoted`), and Stop takes that note while the found run has not played (`clipRunOf`). Every other
 * flow reads the stage at Stop, as before: a plain recording, a setting changed while it records (the clip goes on with it),
 * the R key (the rest of the clip shows the new run), a found run resumed under the recorder (it played), and a find that
 * landed before the recorder ran (the clip begins on the found run).
 * (Group 1 review, R4) The finder's note alone went stale: once the found run had played under the recorder and a setting
 * then set the run up again while the clip was paused (Accumulation's first-ball switch, on and off), Stop read the old note,
 * and the result's Copy link carried the first run's seed, not the found run's, the last one the clip showed. So the page
 * also notes the stage's run on a frame that shows it playing under the recorder (`clipRunSeenAnew`: once per run and look).
 * The note is then the last run that played, whatever put the next one on the stage, and a run that waits at 0.0 at Stop
 * never names the clip: with no find at all, the same switch used to leave the link of a run the clip never showed.
 */

/** What the page keeps of the run a clip shows: for the export count, the Publish offer and the result's Copy link. */
export interface ClipRun {
  mode: SimulatorSettings["mode"];
  /** The clip's format (`recordingResolution`) and its Clip Length in seconds. */
  res: SimulatorSettings["recordingResolution"];
  secs: number;
  /** The first arena's seed (null: no engine). */
  seed: number | null;
  /** A split-screen race: its link carries no seed (the arenas keep their own). */
  split: boolean;
  /** The loop-style words of the run (lib/publish/loopCaption.ts). */
  loopCaption: LoopCaptionContext;
  /** The run's settings as its link writes them (`settingsToSearchParams`): the result offers Copy link while the page still shows them. */
  linkKey: string;
  /** --- lab-stage-name --- The Mode Lab game the run plays (lib/labGame.ts labGameOf), null for any other run. */
  game: string | null;
  /** --- post-kit --- The question the run shows and whether its sound holds a loaded song (lib/publish/clips.ts), for the Publish offer. */
  kit?: ClipKit;
}

/**
 * The note as a find lands during a recording, taken before the found seed is set: the run on the stage (`onStage`) when it
 * has played (`stageElapsedMs` > 0), else the earlier note (a second find over a found run that never played keeps the
 * first note; with none, the stage's run is still the one Stop will read).
 */
export function clipRunNoted<R>(noted: R | null, onStage: R, stageElapsedMs: number): R | null {
  return stageElapsedMs > 0 ? onStage : noted;
}

/**
 * The clip's run as the recording stops: the note when there is one and the stage's run has not played (a found run waiting
 * at its start: the clip never showed it), else the run on the stage (`atStop`).
 */
export function clipRunOf<R>(noted: R | null, atStop: R, stageElapsedMs: number): R {
  return noted !== null && !(stageElapsedMs > 0) ? noted : atStop;
}

/**
 * (Group 1 review, R4) Whether a frame drawn while a clip records shows a run the page has not noted yet: the stage's run has
 * played (`stageElapsedMs` > 0) and its look or its seed is not the one seen last (`seen`). The page then notes that run as
 * the clip's. The look is compared as the object the page holds (a changed setting is a new object) and the run by its seed,
 * so a frame costs two comparisons and the note is made once per run and look, not once per frame.
 */
export function clipRunSeenAnew<L>(seen: { look: L | null; seed: number | null }, look: L, seed: number | null, stageElapsedMs: number): boolean {
  return stageElapsedMs > 0 && (seen.look !== look || seen.seed !== seed);
}
// --- end clip-run ---
