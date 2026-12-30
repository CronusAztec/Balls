import type { PhysicsConfig } from "@/lib/physics/types";
import type { OnBeatConfig } from "@/lib/physics/onBeat";
import { ctfFinderSettings, ctfSettingsOf } from "@/lib/physics/modes/arenaGames";
import { runnerSettingsOf, type RunnerBeatInput } from "@/lib/physics/modes/runner";
import { beatDropSettingsOf } from "@/lib/physics/modes/beatDrop";
import { beatMachineSettingsOf } from "@/lib/physics/beatMachine";
import { fightLeagueSettingsOf, flShowHorizonMs, flShowKind } from "@/lib/physics/modes/fightLeague";
import { modeSettingsOfSettings } from "@/lib/bot/finderRequest";
import type { SimulatorSettings } from "@/lib/settings";
import type { FinderRequest, ModeSettings } from "@/lib/simulation/finder";
import { barSeconds, type FinderOutcome, type FinderOutcomeKind } from "@/lib/simulation/outcomes"; // --- page-finder-search --- (barSeconds)
import type { FlClipPlan } from "@/lib/physics/modes/fightLeagueClip"; // --- page-finder-search --- (Fight League's Make a clip)
import type { MakeClipFind } from "@/lib/bot/makeClip"; // --- page-finder-search --- (Make me a clip's start clip)
import { CONTEST_BUDGET_MS } from "@/lib/simulation/contest"; // --- contested-runs ---

/*
 * --- page-finder-request --- (round two A2a) The page's Find Simulation request, built in one place. Its mode settings are
 * `modeSettingsOfSettings()`, the same ones the bot, the toolbox, the batch render and the fast export's engine get, so every
 * field a mode or an option adds there reaches the page's Find too. On top go only the inputs a page has and a settings
 * object does not (`PAGE_FINDER_OVERRIDES`): the loaded song's beat grid, the loaded melody, On beat as the page resolves it,
 * Capture the Flag's time limit widened to the Find panel's target, and whether Paint holds a picture.
 *
 * Before, Simulator.tsx built the request by hand and missed what came later: Lines' Strings to Finish (the Lines start look
 * read as endless, so Find said "never ends") and Paint's Guide to the Gaps (no seed in 1,000 at the start look's 21 s). The
 * split-screen search (multi.ts `arenaFinderRequest`) spreads this request, so its arenas get the same fields.
 */

/** The mode-settings keys the page sets from its own inputs, on top of `modeSettingsOfSettings()`: every other key is that one's. */
export const PAGE_FINDER_OVERRIDES = ["runner", "beatDrop", "beatMachine", "ctf", "onBeat", "paintPicture"] as const satisfies readonly (keyof ModeSettings)[];

/** What the page's Find knows that its settings do not. */
export interface PageFinderInputs {
  /** The page engine's live physics config: its world and every config effect (`{ ...engine.config }`). */
  physicsConfig: PhysicsConfig;
  /** The search's target and tolerance (s): the Find panel's, or the plan of Fight League's Make a clip. */
  targetSec: number;
  toleranceSec: number;
  maxSeeds: number;
  depthBudgetMs: number;
  /** The Find panel's own target and tolerance (s): Capture the Flag's widened time limit follows them, as it always did. */
  panelTargetSec: number;
  panelToleranceSec: number;
  /** The loaded song's beat grid the Beat Runner and Beat Drop follow (null: none, the BPM). */
  rhythmBeat: RunnerBeatInput | null;
  /** The loaded melody Beat Machines plays (empty: none). */
  melody: readonly number[];
  /** On beat as the page resolves it (a song's, a video's or the markers' grid). */
  onBeat: OnBeatConfig;
  /** A picture is loaded in Paint: Picture Paint follows the page's picture and song, so it is not searched. */
  paintPicture: boolean;
  /** --- rigged --- An outcome search instead of the run length (absent: the length). */
  outcome?: FinderOutcome;
  /** --- make-clip-start --- (A-g4 review) Perfect Fit's first solution seed to test: Make me a clip's next tilings (absent: 1). */
  solutionSeedBase?: number;
  /** --- fl-overhaul --- (Stage 6) Fight League's Make a clip answers "Who wins?": the run found must crown a side (absent: any ending). */
  crowned?: boolean;
  /** --- contested-runs --- Make me a clip on Land Claim, Territory and Race: a run whose winner is not settled early (absent: the first run of the length). */
  contested?: boolean;
}

/** The page's mode settings for Find: the bot's and the export's for these settings, plus the page's own inputs. */
export function pageFinderModeSettings(settings: SimulatorSettings, page: Pick<PageFinderInputs, "panelTargetSec" | "panelToleranceSec" | "rhythmBeat" | "melody" | "onBeat" | "paintPicture">): ModeSettings {
  return {
    ...modeSettingsOfSettings(settings),
    runner: runnerSettingsOf(settings, page.rhythmBeat), // --- jdm-rhythm-runner --- (the course is planned for the loaded song's grid)
    beatDrop: beatDropSettingsOf(settings, page.rhythmBeat), // --- beat-drop --- (it cannot fail: the clip covers the target's beats)
    beatMachine: beatMachineSettingsOf(settings, page.melody), // --- beat-machine --- (seeded phrases are searched: a plan a seed)
    ctf: ctfFinderSettings(ctfSettingsOf(settings), page.panelTargetSec, page.panelToleranceSec), // --- jdm-arena-games --- (a time limit past the target, so a game won on the score can match it)
    onBeat: page.onBeat, // --- video-beats --- (the ring modes' flights timed onto the grid)
    paintPicture: page.paintPicture, // --- review fix (modes-rhythm) --- (Picture Paint is not searched)
  };
}

/** The page's Find Simulation request for these settings. */
export function pageFinderRequest(settings: SimulatorSettings, page: PageFinderInputs): FinderRequest {
  // --- fl-overhaul --- (Stage 5: a show, FL_SHOW_BOUT_SEC a match; Stage 6: raised by it, 90 s × bouts on top of the target)
  const showSec = settings.mode === "fightLeague" && flShowKind({ match: settings.flMatch, bestOf: settings.flBestOf }) !== "single" ? flShowHorizonMs(fightLeagueSettingsOf(settings)) / 1000 : 0;
  return {
    targetDurationSec: page.targetSec,
    toleranceSec: page.toleranceSec,
    maxSeeds: page.maxSeeds,
    depthBudgetMs: page.depthBudgetMs, // --- finder-depth --- (nothing in the first 1,000 seeds: on while the budget lasts, when seeds are cheap)
    maxSimTimeSec: page.targetSec + (settings.mode === "colorMatch" ? 90 : 30) + showSec,
    physicsConfig: page.physicsConfig,
    mode: settings.mode,
    modeSettings: pageFinderModeSettings(settings, page),
    ...(page.outcome ? { outcome: page.outcome } : {}), // --- rigged ---
    ...(page.solutionSeedBase !== undefined ? { solutionSeedBase: page.solutionSeedBase } : {}), // --- make-clip-start --- (A-g4 review)
    ...(page.crowned ? { crowned: true } : {}), // --- fl-overhaul --- (Stage 6) Make a clip's answer
    ...(page.contested ? { contest: { budgetMs: CONTEST_BUDGET_MS } } : {}), // --- contested-runs ---
  };
}
// --- end page-finder-request ---

// --- page-finder-search --- (round two Z1a) What one press searches for, built in one place: the Find panel's own search, a start
// clip's (Make me a clip, `MakeClipFind`) or Fight League's Make a clip plan (`FlClipPlan`). Simulator.tsx's runFinderWith spreads it
// into `pageFinderRequest()`, so the clip's answer ("[winner] wins!": a run that crowns a side, `FlClipPlan.crowned`) travels with
// the clip's own target and cannot be left behind by the page (task #79: a double KO captioned "? wins!").

/** The Find panel's own search: its outcome (`effectiveOutcome()`; null or "duration": the run's length) and the panel's fields. */
export interface PanelFinderSearch {
  outcome: FinderOutcomeKind | null;
  /** The panel's target and tolerance (s). */
  targetSec: number;
  toleranceSec: number;
  /** "Escapes at" and the other timed outcomes: when (s). */
  escapeAtSec: number;
  /** "Winner": the team slot that must win. */
  team: number;
  /** --- fl-overhaul --- (Stage 5) the fewest lead changes, the wave the boss falls at. */
  count: number;
  /** The page's BPM: the outcomes on a bar line search a bar of four beats at it. */
  bpm: number;
}

/** What a press searches: its target and tolerance, and what the run must also do (absent: nothing more). */
export type PageFinderSearch = Pick<PageFinderInputs, "targetSec" | "toleranceSec" | "outcome" | "solutionSeedBase" | "crowned" | "contested">;

/** The search of the Find button (`flClip` and `made` null), of Make me a clip's start clip (`made`) or of Make a clip (`flClip`). */
export function pageFinderSearch(panel: PanelFinderSearch, flClip: FlClipPlan | null, made: MakeClipFind | null): PageFinderSearch {
  // --- rigged --- an outcome search (never escapes, escapes at, winner) instead of the run length
  // (a first escape later than the clip gets a clip that runs a few seconds past it)
  const clipSec = panel.outcome === "escapes-at" || panel.outcome === "resolves-at" /* --- orb-grid --- (the first resolve) */ ? Math.max(panel.targetSec, Math.ceil(panel.escapeAtSec + 3)) : panel.targetSec;
  let outcome: FinderOutcome | undefined = panel.outcome && panel.outcome !== "duration" ? { kind: panel.outcome, clipSec, atSec: panel.escapeAtSec, team: panel.team, count: panel.count /* --- fl-overhaul --- (Stage 5) */ } : undefined;
  if (outcome?.kind === "fill-on-bar") outcome.atSec = barSeconds(panel.bpm); // --- loop-foundation --- (a bar of four beats at the page's BPM)
  if (outcome?.kind === "converge-on-beat") outcome.atSec = barSeconds(panel.bpm); // --- ellipse-foci --- (the transit: whole bars at the page's BPM)
  if (outcome?.kind === "ring-on-bar") outcome.atSec = barSeconds(panel.bpm); // --- funnel-spin --- (the last ring's vanish on a bar line at the page's BPM)
  if (outcome?.kind === "sorted-on-bar") outcome.atSec = barSeconds(panel.bpm); // --- colour-sort --- (the final ball sorted on a bar line, ±20 ms)
  if (outcome?.kind === "last-brick-on-bar") outcome.atSec = barSeconds(panel.bpm); // --- brick-rebuild --- (the last brick on a bar line, ±20 ms)
  // --- fl-overhaul --- (Stage 6) Make a clip searches its own plan: a story's outcome with the KO window, or the run length
  // that puts the KO at 85 % of the clip (a show: any finished show), through this same search and its strip
  if (flClip) outcome = flClip.outcome ?? undefined;
  // --- make-clip-start --- (round two A7) a start clip searches at its own target with the search the Find panel starts its look on:
  // the run's length, or Perfect Fit's most pieces on the floor (an outcome the visitor picked in the panel is their own search)
  if (made) outcome = made.outcome ? { kind: made.outcome, clipSec: made.targetSec, atSec: panel.escapeAtSec, team: panel.team, count: panel.count } : undefined;
  return {
    targetSec: flClip ? flClip.targetSec : made ? made.targetSec : panel.targetSec, // (--- fl-overhaul --- Stage 6: Make a clip's target)
    toleranceSec: flClip ? flClip.toleranceSec : made ? made.toleranceSec : panel.toleranceSec,
    ...(outcome ? { outcome } : {}),
    ...(made?.seedBase !== undefined ? { solutionSeedBase: made.seedBase } : {}), // --- make-clip-start --- (A-g4 review) Perfect Fit's next tilings
    ...(flClip?.crowned ? { crowned: true } : {}), // --- fl-overhaul --- (Stage 6) "[winner] wins!" names someone: no double KO, no draw
    ...(made?.contested ? { contested: true } : {}), // --- contested-runs ---
  };
}
// --- end page-finder-search ---
