import { FIRST_IMPACT_SEC } from "@/lib/bot/playbook";
import { simulateFactsSteps } from "@/lib/bot/planner";
import { hudsOn } from "@/lib/crew/hudFlags";
import type { SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings, runNeverFinishes, type FinderRequest } from "@/lib/simulation/finder";
import { pageFinderRequest, type PageFinderInputs } from "@/lib/simulation/pageFinderRequest";
import { ctfSettingsOf } from "@/lib/physics/modes/arenaGames";
import { orbGridSettingsOf } from "@/lib/physics/modes/orbGrid";
import { MODE_IDS } from "@/lib/physics/types";
import { SCORE_SLICE_MS } from "./score";
import { drawsClipQuestion } from "@/lib/clipQuestion"; // --- clip-question ---
import { outcomeContextOfSettings } from "@/lib/simulation/outcomeContext"; // --- check-on-result ---

/*
 * --- clip-check --- (round five S4.1) Clip check: three facts about the run on the stage, before it is exported. The page plays
 * the run ahead, off screen, in its own world and with its own song, melody and On beat (Simulator.tsx builds the request the
 * way its Find does, `pageFinderRequest`), and these functions turn what that run did into three lines:
 *
 * - First sound: the run's first sound (the planner's first impact), "ok" up to the planner's own mark (FIRST_IMPACT_SEC), a
 *   note after it, and a note when the run makes no sound inside the clip. (S4 review) The line says "sound", not "hit": a
 *   look's first sound can be its start sound or a note, not a collision.
 * - Ending: where the run ends against the Clip Length. A run that ends after the clip carries one fix, the Clip Length that
 *   holds the end with a second to spare, unless the clip's length is part of the run itself (a Capture the Flag game's time
 *   limit), where a longer clip would play another run. A look that loops says so, and a run with no end says so.
 * - Words: whether words are on the clip from its first frame (Top Text, Bottom Text, the house look's question, a caption that
 *   enters at 0 s, a mode's own display). A note, never a fault: many creators add text in the app they post from.
 *
 * These are this site's own rules (the planner's), with no score and no grade, and they never predict views. Nothing here runs
 * until the visitor asks: the run is played in slices (SCORE_SLICE_MS of whole steps, then a pause) and stops on its signal.
 */

/** What the run did (s, the run's own playback seconds, as the run-end card counts them). */
export interface ClipCheckFacts {
  /** The first sound of the run, null when none came within the run followed. */
  firstImpactSec: number | null;
  /** Where the run ended on its own, null when it did not end within `horizonSec`. */
  endSec: number | null;
  /** How far the run was followed. */
  horizonSec: number;
}

export type ClipCheckLineId = "firstHit" | "ending" | "words";

/** One line: its id, whether it reads as a note, its message key under ClipCheck and the numbers it names. */
export interface ClipCheckLine {
  id: ClipCheckLineId;
  state: "ok" | "note";
  /** The message key under the ClipCheck namespace ("firstHit.late", "ending.outside"…). */
  words: string;
  /** The second the line names (shown with one decimal, as the run-end card shows it; the horizon for "ending.none"). */
  sec?: number;
  /** The Clip Length the line names ("ending.outside"). */
  clip?: number;
  /** The one fix: the Clip Length that holds the run's end ("ending.outside", when a longer clip keeps the run). */
  fix?: { recordingDuration: number };
}

export interface ClipCheckInput {
  facts: ClipCheckFacts;
  /** The Clip Length (s). */
  clipSec: number;
  /** The look loops (its mode reports seams: Export whole loops cuts it on one). */
  loop: boolean;
  /** The look can never end (runNeverFinishes: Multiply, Lines and Grow without an ending, Ball Drop's rain…). */
  endless: boolean;
  /** Words are on the clip from its first frame (wordsOnClip). */
  wordsOn: boolean;
  /** A longer Clip Length plays another run (a Capture the Flag game's time limit follows it): no fix is offered. */
  lengthMovesRun?: boolean;
}

/** The second a line names and compares: one decimal, as the run-end card writes it. */
export const clipCheckSec = (sec: number): number => Number(sec.toFixed(1));

/** The Clip Length that holds a run ending at `endSec`: its end plus one second, rounded up (36.4 s gives 38 s). */
export function clipCheckFixSec(endSec: number): number {
  return Math.ceil(clipCheckSec(endSec) + 1 - 1e-9);
}

/** Whether words are on the clip from its first frame: Top or Bottom Text, the house look's question, a caption that enters at 0 s, a mode's own display. */
export function wordsOnClip(s: SimulatorSettings): boolean {
  if (s.topText.trim() !== "" || s.bottomText.trim() !== "") return true;
  if (drawsClipQuestion(s)) return true; // --- clip-question --- (the line said "no words" with "Will it get out?" on the picture)
  // (a counter caption draws its numbers with or without a label; a text or a question needs its words)
  if (s.captions.some((c) => c.start <= 0 && (c.text.trim() !== "" || (c.type !== "text" && c.type !== "question")))) return true;
  return hudsOn(s).length > 0;
}

/** The three lines of a check: first hit, ending, words. */
export function clipCheckOf({ facts, clipSec, loop, endless, wordsOn, lengthMovesRun = false }: ClipCheckInput): ClipCheckLine[] {
  const lines: ClipCheckLine[] = [];
  // First hit, against the planner's own one-second mark
  const hit = facts.firstImpactSec === null ? null : clipCheckSec(facts.firstImpactSec);
  if (hit === null || hit >= clipSec) lines.push({ id: "firstHit", state: "note", words: "firstHit.none" });
  else if (hit <= FIRST_IMPACT_SEC) lines.push({ id: "firstHit", state: "ok", words: "firstHit.ok", sec: hit });
  else lines.push({ id: "firstHit", state: "note", words: "firstHit.late", sec: hit });
  // Ending: a loop has none to keep; a run that did not end names how far it was followed
  if (loop) lines.push({ id: "ending", state: "ok", words: "ending.loop" });
  else if (facts.endSec === null) lines.push({ id: "ending", state: endless ? "ok" : "note", words: "ending.none", sec: Math.round(facts.horizonSec) });
  else {
    const end = clipCheckSec(facts.endSec);
    if (end <= clipSec) lines.push({ id: "ending", state: "ok", words: "ending.ok", sec: end });
    else lines.push({ id: "ending", state: "note", words: "ending.outside", sec: end, clip: clipSec, ...(lengthMovesRun ? {} : { fix: { recordingDuration: clipCheckFixSec(end) } }) });
  }
  lines.push(wordsOn ? { id: "words", state: "ok", words: "words.on" } : { id: "words", state: "note", words: "words.off" });
  return lines;
}

/** What the page plays a run with that its settings do not hold: Find's page inputs, without Find's own search. */
export type ClipCheckPage = Pick<PageFinderInputs, "physicsConfig" | "rhythmBeat" | "melody" | "onBeat" | "paintPicture">;

/**
 * The request the check plays: the page's Find request for these settings (`pageFinderRequest`: the page's world, song, melody
 * and On beat), aimed at the Clip Length and followed as far as Find follows a run. Capture the Flag keeps the time limit the
 * stage plays (its clip), where Find widens it to search; (S4 review) Bouncing Orbs keeps the stage's end at the clip, where
 * Find follows its orbs until they rest.
 */
export function clipCheckRequest(settings: SimulatorSettings, page: ClipCheckPage): FinderRequest {
  const clipSec = settings.recordingDuration;
  const request = pageFinderRequest(settings, { ...page, targetSec: clipSec, toleranceSec: 0, maxSeeds: 1, depthBudgetMs: 0, panelTargetSec: clipSec, panelToleranceSec: 0 });
  return { ...request, modeSettings: { ...request.modeSettings, ctf: ctfSettingsOf(settings), orbGrid: orbGridSettingsOf(settings) } };
}

/** Whether the Clip Length `clipSec` plays another run than the settings' own (a Capture the Flag game's time limit follows it). */
export function clipLengthMovesRun(settings: SimulatorSettings, page: ClipCheckPage, clipSec: number): boolean {
  const played = (request: FinderRequest) => {
    // (the request carries every mode's block: only this mode's, and the blocks no mode owns, play the run)
    const own = Object.entries(request.modeSettings).filter(([key]) => key === request.mode || !(MODE_IDS as readonly string[]).includes(key));
    return JSON.stringify([own, request.physicsConfig]);
  };
  return played(clipCheckRequest(settings, page)) !== played(clipCheckRequest({ ...settings, recordingDuration: clipSec }, page));
}

/**
 * Whether the look loops (its mode reports seams from the run's first frame, as the recorder reads them for Export whole loops)
 * and whether it can never end (`runNeverFinishes`, as the page's Find decides), for the run the request plays.
 */
export function clipCheckLook(request: FinderRequest, seed: number): { loop: boolean; endless: boolean } {
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  return { loop: engine.getLoopSeams() !== null, endless: runNeverFinishes(request.mode, request.modeSettings) };
}

// --- check-on-result ---
/** What the engine of a finished export says of its run: whether it had ended in the last frame, and its seams if it loops. */
export interface ExportedRun {
  isSimulationFinished(): boolean;
  getLoopSeams(): unknown;
}

/**
 * Whether a clip stopped before its run's end, as its result says it (studio/ExportResult.tsx). Read off the engine that played it (a
 * fast export's own; the stage's as a recording's timer ends it), so nothing is played a second time. False for a run whose end is in the file, for a loop, for a run that can never
 * end, and for one that ends with its clip whatever the length (Bouncing Orbs, a Capture the Flag game's time limit).
 */
export function clipCutsRun(settings: SimulatorSettings, page: ClipCheckPage, run: ExportedRun): boolean {
  if (run.isSimulationFinished() || run.getLoopSeams() !== null) return false;
  if (outcomeContextOfSettings(settings, { paintPicture: page.paintPicture }).endless) return false;
  return !clipLengthMovesRun(settings, page, clipCheckFixSec(settings.recordingDuration));
}
// --- end check-on-result ---

export interface ClipCheckRunOptions {
  /** Stops the run when it reads true (Stop). */
  signal?: { readonly aborted: boolean };
  /** How far the run has got (0 to 1 of the horizon), after each slice. */
  onProgress?: (share: number) => void;
  /** The clock that times the slices and the pause between them (injectable for tests). */
  now?: () => number;
  pause?: () => Promise<void>;
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * Plays `seed` of the request to its own end (the `finish` strategy: never a recipe's payoff second) or to the request's
 * horizon (`maxSimTimeSec`, the page's Find's: the clip and half a minute), in slices. Null when `signal` stops it.
 */
export async function clipCheckRun(request: FinderRequest, seed: number, options: ClipCheckRunOptions = {}): Promise<ClipCheckFacts | null> {
  const now = options.now ?? clock;
  const pause = options.pause ?? breathe;
  const horizonSec = request.maxSimTimeSec;
  const steps = simulateFactsSteps(request, seed, { strategy: "finish" }, horizonSec, 1); // (a pause may follow any step)
  let mark = now();
  for (;;) {
    if (options.signal?.aborted) return null;
    const next = steps.next();
    if (next.done) {
      const run = next.value;
      return { firstImpactSec: run.firstImpactSec >= 0 ? run.firstImpactSec : null, endSec: run.finishSec >= 0 ? run.finishSec : null, horizonSec };
    }
    if (now() - mark >= SCORE_SLICE_MS) {
      options.onProgress?.(Math.min(1, next.value / 1000 / horizonSec));
      await pause();
      mark = now();
    }
  }
}
// --- end clip-check ---
