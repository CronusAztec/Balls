import { PhysicsEngine } from "@/lib/physics/engine";
import { resolvePhysicsExtras } from "@/lib/physics/extras";
import { unlimitedExtrasOf } from "@/lib/physics/limits"; // --- unlimited ---
import type { BoxSettings, DropSettings, PendulumSettings } from "@/lib/physics/modes";
import { resolveBoxSettings } from "@/lib/physics/modes/box";
import { resolveDropSettings } from "@/lib/physics/modes/drop";
import { resolvePendulumSettings } from "@/lib/physics/modes/pendulum";
// --- jdm-polyrhythm ---
import { polyrhythmCycleSeconds, resolvePolyrhythmSettings, type PolyrhythmSettings } from "@/lib/physics/modes/polyrhythm";
import type { ModeId, PhysicsConfig } from "@/lib/physics/types";
// --- jdm-collisions ---
import { collideRunFinishes, type CollideSettings } from "@/lib/physics/modes/collide"; // --- collide-pour --- (collideRunFinishes)
import { resolveLinesStrings } from "@/lib/physics/modes/lines"; // --- string-art ---
import { PORTAL_DEFAULT_USES } from "@/lib/physics/modes/portal"; // --- portal-options ---
// --- gerald-glass ---
import type { GlassSettings } from "@/lib/physics/modes/glass";
// --- gerald-multipliers ---
import { countTolerance, resolveMultipliersSettings, type MultipliersSettings } from "@/lib/physics/modes/multipliers";
// --- rigged ---
import { startBallCount } from "@/lib/physics/ballStats";
import { rigNeverFinishes } from "@/lib/physics/rigged";
import { FL_STORY_OUTCOMES, outcomeClipSec, outcomeFigure, outcomeHorizonMs, outcomeMatches, outcomeMiss, outcomeSettled, winnerNeedsEnd, type FinderOutcome, type FinderOutcomeKind, type RunSummary } from "./outcomes";
import { hoopsOutcomeSettled } from "./outcomes"; // --- bead-hoops ---
import { FILL_SLACK_MS } from "./outcomes"; // --- fl-overhaul --- (Stage 6) Make a clip's KO window
import { playbackStepMs } from "./realTime"; // --- slow-motion --- (a run's length as the page plays it)
import { fanOutcomeSettled } from "./outcomes"; // --- chaos-fan ---
import { ringOutcomeSettled } from "./outcomes"; // --- ring-escape ---
// --- jdm-double-pendulum ---
import { resolveDoublePendulumSettings, type DoublePendulumSettings } from "@/lib/physics/modes/doublePendulum";
// --- jdm-illusions ---
import { illusionFixedDurationSec, illusionRunNeverFinishes, type IllusionSettings } from "@/lib/physics/modes/illusion";
// --- odd-string-battle ---
import type { StringBattleSettings } from "@/lib/physics/modes/stringBattle";
// --- odd-power-layers ---
import { powerLayersFixedDurationSec, type PowerLayersSettings } from "@/lib/physics/modes/powerLayers";
import { resolveTerritorySettings, type TerritorySettings } from "@/lib/physics/modes/territory"; // --- odd-territory ---
// --- jdm-race ---
import type { RaceSettings } from "@/lib/physics/modes/race";
// --- jdm-arena-games ---
import type { BattleSettings, CtfSettings } from "@/lib/physics/modes/arenaGames";
// --- jdm-rhythm-runner ---
import type { RunnerSettings } from "@/lib/physics/modes/runner";
import type { PaddleSettings } from "@/lib/physics/modes/paddle";
import { jdmRhythmNeverFinishes } from "@/lib/physics/modes/jdmRhythmFields";
// --- gerald-vortex ---
import { resolveVortexSettings, type VortexSettings } from "@/lib/physics/modes/vortex";
import type { JourneySettings } from "@/lib/physics/modes/journey"; // --- gerald-journey ---
import type { BullseyeSettings } from "@/lib/physics/modes/bullseye"; // --- gerald-bullseye ---
import type { MergeRingSettings } from "@/lib/physics/modes/mergeRing"; // --- merge-ring ---
import type { SpiralGlassSettings } from "@/lib/physics/modes/spiralGlass"; // --- spiral-glass ---
import type { SongRingSettings } from "@/lib/physics/modes/songRing"; // --- song-ring ---
import { resolveSandPlateSettings, sandPlateCycleSec, type SandPlateSettings } from "@/lib/physics/modes/sandPlate"; // --- sand-plate ---
import type { BlueprintSettings } from "@/lib/physics/modes/blueprint"; // --- blueprint ---
// --- beat-drop ---
import type { BeatDropSettings } from "@/lib/physics/modes/beatDrop";
import type { OnBeatConfig } from "@/lib/physics/onBeat"; // --- video-beats ---
import type { MazeSettings } from "@/lib/physics/modes/maze"; // --- odd-maze ---
import type { ConveyorSettings } from "@/lib/physics/modes/conveyor"; // --- gerald-conveyor ---
import { orbGridNeverSettles, type OrbGridSettings } from "@/lib/physics/modes/orbGrid"; // --- orb-grid ---
import { orbRhythmFinderAnswer } from "@/lib/physics/modes/orbGrid"; // --- orb-rhythm --- (a rhythm field's "in phase at", by the cycle maths)
import type { FightLeagueSettings } from "@/lib/physics/modes/fightLeague"; // --- fight-league ---
import { flBothLowNow, flFinderBatch, flRunSummary, flShowHorizonMs, flSideEliminated, resolveFightLeagueSettings } from "@/lib/physics/modes/fightLeague"; // --- fl-overhaul --- (Stage 5)
import { flClipWinnerName } from "@/lib/physics/modes/fightLeagueClip"; // --- fl-overhaul --- (Stage 6) Make a clip's answer (`runCrowned()`)
import { resolveLandClaimSettings, type LandClaimSettings } from "@/lib/physics/modes/landClaim"; // --- land-claim ---
import { lcPyramidLoops, type LcPyramidView } from "@/lib/physics/landClaimPyramid"; // --- land-claim-pyramid ---
import { MAX_TEAMS } from "@/lib/physics/ballStats"; // --- land-claim ---
import type { GrowFillSettings } from "@/lib/physics/modes/grow"; // --- loop-foundation ---
import { growRunFinishes } from "@/lib/physics/growFill"; // --- loop-foundation ---
import { resolveColourSortSettings, type ColourSortSettings } from "@/lib/physics/modes/colourSort"; // --- colour-sort ---
import type { StarChordsSettings } from "@/lib/physics/starChords"; // --- chord-stars ---
import { findStarChordsRun, type StarChordsFound } from "./starChordsFinder"; // --- chord-stars ---
import { hoopsSchedule, resolveHoopsSettings, type HoopsSettings } from "@/lib/physics/modes/hoops"; // --- bead-hoops ---
import type { EllipseFociSettings } from "@/lib/physics/ellipseFoci"; // --- ellipse-foci ---
import { findEllipseFociRun, type EllipseFociFound } from "./ellipseFociFinder"; // --- ellipse-foci ---
import type { BeatMachineSettings } from "@/lib/physics/beatMachine"; // --- beat-machine ---
import { findBeatMachineRun, type BeatMachineFound } from "./beatMachineFinder"; // --- beat-machine ---
import type { DrawingMachineSettings } from "@/lib/physics/drawingMachine"; // --- drawing-machine ---
import type { PerfectFitSettings } from "@/lib/physics/perfectFit"; // --- perfect-fit ---
import { findPerfectFitRun, type PerfectFitFound } from "./perfectFitFinder"; // --- perfect-fit ---
import type { WaveTankSettings } from "@/lib/physics/waveTank"; // --- wave-tank ---
import { findFunnelSpinRun, type FunnelSpinFound } from "./funnelSpinFinder"; // --- funnel-spin ---
import type { BrickRebuildSettings } from "@/lib/physics/brickRebuild"; // --- brick-rebuild ---
import { resolveBrickRebuildSettings } from "@/lib/physics/modes/brickRebuild"; // --- brick-rebuild ---
import { findBrickRebuildRun, type BrickRebuildFound } from "./brickRebuildFinder"; // --- brick-rebuild ---
import { funnelTiming } from "@/lib/physics/funnelSpin"; // --- funnel-spin ---
import { CONTEST_MODES, CONTEST_OPEN_SHARE, ContestTrace, contestStandingsOf, moreOpen, type ContestBudget, type ContestRun } from "./contest"; // --- contested-runs ---

/**
 * Headless seed search: simulates candidate seeds with the current settings until one
 * finishes within `toleranceSec` of the target duration. Runs in slices of about
 * `FINDER_FRAME_BUDGET_MS` per requestAnimationFrame so the UI stays responsive, and can be
 * cancelled with an AbortSignal (it is checked between slices, so within a frame).
 */

export interface ModeSettings {
  bouncierEnabled: boolean;
  /** --- uncap-all --- The numeric Bounciness (the uncapped Bouncier; absent = what `bouncierEnabled` meant: 1.03 or off). */
  bounciness?: number;
  countdownTotal: number;
  countdownRandom: boolean;
  colorMatchColorCount: number;
  /** --- colour-match-segments --- Color Match's segments (absent: the mode's own 12). */
  colorMatchSegmentCount?: number;
  accumulationTimerMax: number;
  spikesEnabled: boolean;
  spikeCount: number;
  /** --- aimed-launch --- (round two A10a) Accumulation's first ball leaves at least 60 degrees from the gap and is kept from it until it freezes (absent: off). */
  accumulationAim?: boolean;
  multiplySpawnCount: number;
  /** --- multiply-race --- Multiply's race to the limit: the start ball aimed at the gap, the swarm's voice, the end at its limit (absent: off). */
  multiplyRace?: boolean;
  shatterSegmentsPerWall: number;
  shatterHpPerSegment: number;
  /** --- shatter-even-bricks --- Shatter's inner rings cut into bricks as long as the outer ring's (absent: every ring the same count). */
  shatterEvenBricks?: boolean;
  growRate: number;
  portalCount: number;
  /** --- portal-options --- (D3 review) Portal: the jumps each pair holds (absent: the mode's own 4). */
  portalUses?: number;
  twoBalls: boolean;
  // --- review fix (modes-rhythm) ---
  /**
   * The Cinematic switch (director on/off); on when left out, like the page's default. The director draws from the run's
   * seeded RNG and steers rebounds, so a seed plays out differently with it off: the finder must run it as the page will.
   */
  cinematicEnabled?: boolean;
  /** Ball Drop: ball count, size / gravity spread, rows, release interval and rain (see modes/drop.ts). */
  drop: Partial<DropSettings>;
  /** Bouncing Shapes: shape count / kind, box aspect, gravity, countdown, growth and speed ratio (see modes/box.ts). */
  box: Partial<BoxSettings>;
  /** Pendulum Wave: count, tuning, layout, sound and cycles (see modes/pendulum.ts); the defaults when left out. */
  pendulum?: Partial<PendulumSettings>;
  // --- jdm-polyrhythm ---
  /** Metronomes & Polyrhythms: voices, tempo series, cycle and cycles (see modes/polyrhythm.ts); the defaults when left out. */
  polyrhythm?: Partial<PolyrhythmSettings>;
  // --- jdm-collisions ---
  /** Collision Playground: count, sizes, container, gravity, restitution and the variants (see modes/collide.ts); the defaults when left out. */
  collide?: Partial<CollideSettings>;
  // --- teams ---
  /** Balls the multi-ball modes start with (1–6, a team roster's size); overrides `twoBalls` when set. */
  ballCount?: number;
  // --- gerald-glass ---
  /** Glass Smash: rows, hit points, stages, sliding panes and holes (see modes/glass.ts); the defaults when left out. Every run ends at HOME, so the finder searches it. */
  glass?: Partial<GlassSettings>;
  // --- gerald-multipliers ---
  /** Multipliers board: rows, gate mix, start balls, ball cap and the count target (see modes/multipliers.ts); the defaults when left out. */
  multipliers?: Partial<MultipliersSettings>;
  // --- jdm-double-pendulum ---
  /** Double Pendulum: rig, start, damping, strings, sparring and the end (clip length or endless; see modes/doublePendulum.ts); the defaults when left out. */
  doublePendulum?: Partial<DoublePendulumSettings>;
  // --- jdm-illusions ---
  /** Circle Illusion: type, counts, pattern, speed and cycles (see modes/illusion.ts); the defaults when left out. The whitespace type ends when its picture is revealed, so the finder searches it. */
  illusion?: Partial<IllusionSettings>;
  // --- odd-string-battle ---
  /** String Battle: balls, lives, threads, rule, clip limit and finale (see modes/stringBattle.ts); the defaults when left out. Every battle ends, so the finder searches it – by length or by winner. */
  stringBattle?: Partial<StringBattleSettings>;
  // --- odd-power-layers ---
  /** Power Layers: layers, sequence, drift and bounce speed (see modes/powerLayers.ts); the defaults when left out. Every run ends in freedom after hits × the bounce period. */
  powerLayers?: Partial<PowerLayersSettings>;
  // --- jdm-race ---
  /** Square Racing Grand Prix: racers, track length, laps, obstacle mix, the favourite and the cup (see modes/race.ts); the defaults when left out. Every race ends (a podium after the last racer home, or DNFs after a grace period), so the finder times it. */
  race?: Partial<RaceSettings>;
  // --- jdm-arena-games ---
  /**
   * Battle Royale and Capture the Flag (see modes/arenaGames.ts); the defaults when left out. A battle always ends with one
   * square standing and a capture-the-flag game on the score or at its time limit (`clipSeconds`), so the finder searches both.
   */
  battle?: Partial<BattleSettings>;
  ctf?: Partial<CtfSettings>;
  // --- jdm-rhythm-runner ---
  /**
   * Beat Runner (see modes/runner.ts; the defaults when left out): the course, the tempo and the loaded song's beat grid.
   * With auto jump the run ends at the finish line, planned at init, so the finder reads its length off the plan; played by
   * hand it has no length to search for (`runNeverFinishes()`).
   */
  runner?: Partial<RunnerSettings>;
  /** Paddle Keep-Up (see modes/paddle.ts): the auto controller below skill 1 misses deterministically, so the finder times the game over; manual or perfect play never ends. */
  paddle?: Partial<PaddleSettings>;
  // --- review fix (modes-rhythm) ---
  /**
   * Paint: true while a picture is loaded (Picture Paint). Its brush, beat sync, guidance and pacing follow the page's picture
   * and song, which a headless engine does not have, so the finder does not search it (`runNeverFinishes()`); classic Paint
   * (no picture) always ends at `COVERAGE_DONE` and is searched like any mode.
   */
  paintPicture?: boolean;
  /** --- paint-full --- Classic Paint's Guide to the Gaps: every rebound turned toward the largest unpainted patch (absent: off). */
  paintGuide?: boolean;
  /** --- string-art --- Lines: Strings to Finish (absent or 0: endless). */
  lines?: { strings: number };
  // --- gerald-vortex ---
  /** Sound Vortex: balls, stagger, rings, duration, pull and loop (see modes/vortex.ts); the defaults when left out. Without the loop every run ends when the last ball is swallowed, and the seed's tempo moves that continuously, so the finder searches it. */
  vortex?: Partial<VortexSettings>;
  // --- gerald-journey ---
  /** Journey: the stage list or the auto count (see modes/journey.ts); the defaults when left out. Every journey reaches HOME (the stages never hold the ball for good), so the finder searches it. */
  journey?: Partial<JourneySettings>;
  // --- gerald-bullseye ---
  /** Bullseye: shots, interval, chaos, rings, the moving target and the perfect shot (see modes/bullseye.ts); the defaults when left out. Every run ends after the last landing, and the seed moves that (the last flight, the bullseyes' slow motion), so the finder searches it. */
  bullseye?: Partial<BullseyeSettings>;
  // --- merge-ring ---
  /** Merge Ring: tiers, interval, spawn tiers, gravity and the rainbow rim (see modes/mergeRing.ts); the defaults when left out. Every run ends with the final form or an overflow, and the seed decides when, so the finder searches it. */
  mergeRing?: Partial<MergeRingSettings>;
  // --- spiral-glass ---
  /** Spiral Glass: turns, hit points, speed, ball cap, rainbow line and chip time (see modes/spiralGlass.ts); the defaults when left out. Every run ends with GLASS CLEARED or a TIMEOUT, and the seed moves when the bands break open and the laps line up, so the finder searches it. */
  spiralGlass?: Partial<SpiralGlassSettings>;
  // --- song-ring ---
  /** Song Ring: the tune, the lap, the speed, the balls, the help and the live notes (see modes/songRing.ts); the defaults when left out. Every run ends with the final chord or a timeout, and the seed moves which notes are found first and when the tune is whole, so the finder searches it. */
  songRing?: Partial<SongRingSettings>;
  // --- sand-plate ---
  /** Sand Plate: the notes, the seconds a note, the grains, the shake and the loop (see modes/sandPlate.ts); the defaults when left out. A run lasts its notes and the finale's hold whatever the seed (fixedRunDurationSec), and with the loop on it never ends; the seed picks the figures, the key and every hop. */
  sandPlate?: Partial<SandPlateSettings>;
  // --- blueprint ---
  /** Mode Lab: the catalog entry, a link's spec and its slider values (see modes/blueprint.ts); the defaults when left out. Every Blueprint ends by a finish condition or its timeout (180 s at most), and the seed moves its spawns, draws and chances, so the finder searches it. */
  blueprint?: Partial<BlueprintSettings>;
  // --- beat-drop ---
  /**
   * Beat Drop: the mix, drift, scroll, bounce, anticipation, the beat it follows and the clip length (see modes/beatDrop.ts);
   * the defaults when left out. The run can never fail – every seed lands every beat – and it ends on the last landing that
   * fits in the clip, so the finder only picks a seed and reports how long the run covering the target's beats lasts.
   */
  beatDrop?: Partial<BeatDropSettings>;
  // --- video-beats ---
  /** On beat (physics/onBeat.ts): the ring modes' flights timed onto the beat grid – part of the run, so the finder searches with it. */
  onBeat?: Partial<OnBeatConfig>;
  // --- odd-territory ---
  /** Territory: board, teams, balls, powers and the countdown (see modes/territory.ts); the defaults when left out. Every run lasts the countdown, so the finder searches its winner. */
  territory?: Partial<TerritorySettings>;
  // --- odd-maze ---
  /**
   * Maze escape: columns, balls, brain, hand, pull, speed and the clip limit (see modes/maze.ts); the defaults when left out.
   * Every run ends – every ball out, or the clip limit – so the finder searches it by length or by winner.
   */
  maze?: Partial<MazeSettings>;
  // --- gerald-conveyor ---
  /**
   * Conveyor Belt: interval, ball count, arena, freeze and variety (see modes/conveyor.ts); the defaults when left out. Every
   * run ends – the last ball out of the rings (the director helps the slow ones) or the arena settled, at the latest a safety
   * timeout after the last drop – and the seed moves that (the escapes, the bounces), so the finder searches it.
   */
  conveyor?: Partial<ConveyorSettings>;
  // --- orb-grid ---
  /**
   * Bouncing Orbs: the field, the variation, the release and the resolve tuning (see modes/orbGrid.ts); the defaults when left
   * out. A field that settles ends by itself and the seed's tempo moves when (and when it resolves), so the finder searches its
   * length, a run that never settles within the clip, or its first resolve moment. The page leaves the clip out here (`maxSec`):
   * the searched run is the physics, not the clip that cuts it.
   */
  orbGrid?: Partial<OrbGridSettings>;
  // --- fight-league ---
  /**
   * Fight League: fighters, match type, HP, multipliers, time cap and arena (see modes/fightLeague.ts); the defaults when left
   * out. Every fight ends – the last side standing, a double KO or the time cap – so the finder searches it by length, by
   * winner ("A wins", "B wins") or for a double KO.
   */
  fightLeague?: Partial<FightLeagueSettings>;
  // --- land-claim ---
  /**
   * Land Claim: the wall, the competitors, the balls, the rule, the spawn period and the duration (see modes/landClaim.ts); the
   * defaults when left out. A knock or claim run ends when the last block is taken – the seed moves that – or at the duration,
   * a steal battle always at the duration; the finder searches the length, the winner and a close battle.
   */
  landClaim?: Partial<LandClaimSettings>;
  // --- loop-foundation ---
  /**
   * Grow's fill and loop: the growth law, what a fill does, the step, the start, the hold, the shrink and the pitch (see
   * modes/grow.ts); the classic Grow when left out. With "finish" the run ends at the fill, so the finder searches its length,
   * a fill within a time limit or a fill on a bar line.
   */
  grow?: Partial<GrowFillSettings>;
  // --- colour-sort ---
  /**
   * Colour Sort: the colours, the balls, the gates, the spin, the speed and size, the contacts, the remix, the rule and the
   * time limit (see modes/colourSort.ts); the defaults when left out. The run loops forever (sort, remix, sort again), so the
   * finder searches its first sort: all sorted within a limit, the colour sorted last, the final ball on a bar line.
   */
  colourSort?: Partial<ColourSortSettings>;
  // --- chord-stars ---
  /**
   * Chord Stars: the balls, the stars, the drawing time, the hold, the fade and the look (see lib/physics/starChords.ts); the
   * defaults when left out. The loop never ends and its stars always close together, so the finder searches star sets and the
   * drawing time that fits the clip instead (starChordsFinder.ts).
   */
  starChords?: Partial<StarChordsSettings>;
  // --- bead-hoops ---
  /**
   * Spinning Hoops: the hoops, the spin, the beads and the return (see modes/hoops.ts); the defaults when left out. With the
   * return a run loops forever (no length to search: the lift order and "all up within" still are); without it the run lasts
   * its ramp and top hold, whatever the seed.
   */
  hoops?: Partial<HoopsSettings>;
  // --- ellipse-foci ---
  /**
   * Focus Shot: the volley, the pool, the timing and the look (see lib/physics/ellipseFoci.ts); the defaults when left out. Its
   * loop never ends and every volley converges by construction, so the finder fits the transit to the tempo or searches the
   * start angle instead of seeds (ellipseFociFinder.ts).
   */
  ellipseFoci?: Partial<EllipseFociSettings>;
  // --- beat-machine ---
  /**
   * Beat Machines: the machine, the tempo, the phrase and the page's scale, root and melody (see lib/physics/beatMachine.ts);
   * the defaults when left out. Its loop never ends and every note lands on its beat by construction, so the finder searches
   * seeded phrases instead (beatMachineFinder.ts).
   */
  beatMachine?: Partial<BeatMachineSettings>;
  // --- wave-tank ---
  /**
   * Wave Tank: the water, the sections and the bells (see lib/physics/waveTank.ts); the defaults when left out. The tank loops
   * forever and has no randomness at all, so there is nothing to search: the fast export and the batch render build it here.
   */
  waveTank?: Partial<WaveTankSettings>;
  // --- brick-rebuild ---
  /**
   * Brick Smash: the grid, the balls, the phases and the variants (see lib/physics/brickRebuild.ts); the defaults when left out.
   * Its run loops forever, so the finder searches its first smash's outcomes (brickRebuildFinder.ts).
   */
  brickRebuild?: Partial<BrickRebuildSettings>;
  // --- drawing-machine ---
  /**
   * Drawing Machines: the machine, the pendulums or the orbits and the cycle's timing (see lib/physics/drawingMachine.ts); the
   * defaults when left out. The drawing is analytic and loops forever, so there is nothing to search (`runNeverFinishes()`):
   * the presets carry the variety. The engines of the bot and the tools still build the run from these.
   */
  drawingMachine?: Partial<DrawingMachineSettings>;
  // --- perfect-fit ---
  /**
   * Perfect Fit: the puzzles, the timing, the solution seed and the page's tempo (see lib/physics/perfectFit.ts); the defaults
   * when left out. Every box ends exactly full by construction and the run loops forever, so the finder searches solution seeds
   * or puts the landings on the beat instead (perfectFitFinder.ts).
   */
  perfectFit?: Partial<PerfectFitSettings>;
}

// --- odd-string-battle ---
/** Seeds of the String Battle simulated per animation frame (a battle takes a few ms per simulated second). */
export const STRING_BATTLE_FINDER_BATCH = 6;
// --- odd-territory ---
/** Seeds of Territory simulated per animation frame (a seed plays its whole countdown). */
export const TERRITORY_FINDER_BATCH = 2;

// --- jdm-race ---
/** Seeds of the race simulated per animation frame (a seed runs a whole race of up to 16 racers). */
export const RACE_FINDER_BATCH = 3;

// --- jdm-illusions ---
/** Seeds of the Circle Illusion simulated per animation frame (a whitespace seed paints a grid for tens of seconds). */
export const ILLUSION_FINDER_BATCH = 4;

// --- review fix (modes-rhythm) ---
/** Seeds of Paint simulated per animation frame (a seed paints for a minute or more before it covers the circle). */
export const PAINT_FINDER_BATCH = 2;

// --- odd-maze ---
/** Seeds of the Maze simulated per animation frame (a seed runs until every ball is out, up to the clip limit). */
export const MAZE_FINDER_BATCH = 6;
// --- fight-league ---
/** Seeds of Fight League simulated per animation frame (a seed fights a whole match, up to the time cap) – --- fl-overhaul --- (Stage 5) a single match's; a series 2, a bracket or a boss rush 1 (`flFinderBatch()`). */
export const FIGHT_LEAGUE_FINDER_BATCH = 4;

// --- land-claim ---
/** Seeds of Land Claim simulated per animation frame (a seed plays its whole battle, its balls multiplying). */
export const LAND_CLAIM_FINDER_BATCH = 3;

// --- review fix (modes-rhythm) ---
/**
 * True when a seed of `mode` plays the same run on any canvas size, a resize before Start or mid-run included (every margin,
 * size and speed is in field units; tests/arenaGames.test.ts checks it exactly), so the page keeps a found seed when the
 * canvas is resized. Any other mode's run can play out differently at another size (px speeds, float rounding), so a
 * resize drops its found seed.
 */
export function seedSurvivesResize(mode: ModeId): boolean {
  return mode === "battle" || mode === "ctf";
}

/**
 * Modes whose run never "finishes" (there is no escape to time), whatever the settings. Paint is not one: it finishes at
 * `COVERAGE_DONE` (the finder searches classic Paint; Picture Paint is left out in `runNeverFinishes()`).
 */
export const ENDLESS_MODES: ModeId[] = ["multiply", "lines", "grow"];

/**
 * True when a run of `mode` with these settings can never finish, so there is no duration to search
 * for: the endless modes, Ball Drop while it rains, Bouncing Shapes with the countdown off and a Pendulum
 * Wave with the cycles set to never. The finder resolves at once with `endless` set instead of simulating,
 * and the page hides its button.
 */
export function runNeverFinishes(mode: ModeId, settings: Pick<ModeSettings, "drop" | "box" | "pendulum" | "polyrhythm" | "doublePendulum" | "illusion" | "runner" | "paddle" | "vortex" | "paintPicture" | "orbGrid" /* --- orb-rhythm --- */> & Partial<Pick<ModeSettings, "grow">> /* --- loop-foundation --- */ & Partial<Pick<ModeSettings, "hoops">> /* --- bead-hoops --- */ & Partial<Pick<ModeSettings, "landClaim">> /* --- land-claim-pyramid --- */ & Partial<Pick<ModeSettings, "multiplyRace">> /* --- multiply-race --- */ & Partial<Pick<ModeSettings, "collide">> /* --- collide-pour --- */ & Partial<Pick<ModeSettings, "lines">> /* --- string-art --- */): boolean {
  if (mode === "landClaim") return lcPyramidLoops(resolveLandClaimSettings(settings.landClaim)); // --- land-claim-pyramid --- (a looping pyramid never ends; its outcomes search the first cycle)
  if (mode === "grow" && growRunFinishes(settings.grow)) return false; // --- loop-foundation --- ("finish": the run ends at the fill)
  if (mode === "multiply" && settings.multiplyRace === true) return false; // --- multiply-race --- (the race ends at the swarm's limit)
  if (mode === "hoops") return resolveHoopsSettings(settings.hoops).returnLoop; // --- bead-hoops --- (the return loops forever)
  if (mode === "lines" && resolveLinesStrings(settings.lines?.strings) > 0) return false; // --- string-art --- (the run ends with its last string)
  if (ENDLESS_MODES.includes(mode)) return true;
  // --- review fix (modes-rhythm) --- Picture Paint follows the page's picture and song: no length the finder can replay
  if (mode === "paint") return settings.paintPicture === true;
  // --- jdm-collisions --- the Collision Playground never finishes (there is no escape or end to time) – --- collide-pour --- but a
  // jar that pours ends empty
  if (mode === "collide") return !collideRunFinishes(settings.collide);
  if (mode === "drop") return resolveDropSettings(settings.drop).loop;
  if (mode === "box") return resolveBoxSettings(settings.box).countdown === 0;
  if (mode === "pendulum") return resolvePendulumSettings(settings.pendulum).cycles === 0;
  // --- jdm-polyrhythm --- (cycles at "never")
  if (mode === "polyrhythm") return resolvePolyrhythmSettings(settings.polyrhythm).cycles === 0;
  // --- jdm-double-pendulum --- (endless: it swings until it is stopped; --- chaos-fan --- a fan's palindrome loops forever)
  if (mode === "doublePendulum") {
    const dp = resolveDoublePendulumSettings(settings.doublePendulum);
    return dp.endless || (dp.fan && dp.palindrome);
  }
  // --- jdm-illusions --- the nested circles bounce forever; lines and rings with the cycles at "never"
  if (mode === "illusion") return illusionRunNeverFinishes(settings.illusion);
  // --- jdm-rhythm-runner --- the runner played by hand (the finder cannot play), the paddle played by hand or perfectly
  if (mode === "runner" || mode === "paddle") return jdmRhythmNeverFinishes(mode, settings);
  // --- gerald-vortex --- with the loop on every swallowed ball comes back: the vortex never ends
  // (--- funnel-spin --- a ring run without friction never slips down: its rings orbit the rim forever)
  if (mode === "vortex") {
    const vx = resolveVortexSettings(settings.vortex);
    return vx.loop || (vx.release === "rings" && !Number.isFinite(funnelTiming(vx).cycleSec));
  }
  // --- orb-grid --- a field that never settles (the period property, an orb bouncing elastically or harder): only the clip ends it
  if (mode === "orbGrid") return orbGridNeverSettles((settings as Pick<ModeSettings, "orbGrid">).orbGrid);
  // --- colour-sort --- it sorts, mixes again and sorts again forever: no length (its outcomes search the first sort)
  if (mode === "colourSort") return true;
  // --- chord-stars --- the loop draws, holds, fades and starts again forever (the finder searches its star sets instead)
  if (mode === "starChords") return true;
  // --- ellipse-foci --- the volleys converge, refire and collapse forever (the finder fits its transit or its start angle instead)
  if (mode === "ellipseFoci") return true;
  // --- beat-machine --- the machine loops forever (the finder searches seeded phrases instead)
  if (mode === "beatMachine") return true;
  // --- wave-tank --- the tank loops forever and every seed is the same run (no randomness): nothing to search
  if (mode === "waveTank") return true;
  // --- brick-rebuild --- it smashes, rebuilds and smashes again forever (its outcomes search the first smash)
  if (mode === "brickRebuild") return true;
  // --- drawing-machine --- the pen draws, the paper scrolls (or the orbits rewind) forever, the same for every seed: nothing to find
  if (mode === "drawingMachine") return true;
  // --- perfect-fit --- the puzzles loop forever (the finder searches solution seeds or the beat instead)
  if (mode === "perfectFit") return true;
  // --- sand-plate --- with the loop on the sand is shaken loose and the run plays again forever
  if (mode === "sandPlate") return resolveSandPlateSettings((settings as Partial<Pick<ModeSettings, "sandPlate">>).sandPlate).loop;
  return false;
}

/**
 * The run length (seconds) when the settings fix it whatever the seed – a Pendulum Wave lasts exactly
 * cycles × cycle length – or null when the length depends on the seed and is worth searching for. The
 * finder does not search a fixed length that misses the target: it resolves at once with `fixedDuration`
 * set and the page says what to change instead.
 */
export function fixedRunDurationSec(mode: ModeId, settings: Pick<ModeSettings, "pendulum" | "polyrhythm" | "doublePendulum" | "illusion">): number | null {
  // (--- uncap-all --- the resolvers below are the engine's: every value past its slider, memory-safety ceilings aside)
  // --- jdm-polyrhythm --- (cycles × the cycle length, the seed only picks the direction)
  if (mode === "polyrhythm") {
    const p = resolvePolyrhythmSettings(settings.polyrhythm);
    return p.cycles > 0 ? p.cycles * polyrhythmCycleSeconds(p) : null;
  }
  // --- jdm-double-pendulum --- (it finishes at the clip length, whatever the seed)
  if (mode === "doublePendulum") {
    const dp = resolveDoublePendulumSettings(settings.doublePendulum);
    return dp.endless || (dp.fan && dp.palindrome) /* --- chaos-fan --- (it loops) */ ? null : dp.clipSeconds;
  }
  // --- jdm-illusions --- lines and rings: cycles × the cycle length, whatever the seed
  if (mode === "illusion") return illusionFixedDurationSec(settings.illusion);
  // --- odd-power-layers --- every sequence but chaos: the plan's hit count × the bounce period (+ the celebration), whatever the seed
  if (mode === "powerLayers") return powerLayersFixedDurationSec((settings as Pick<ModeSettings, "powerLayers">).powerLayers);
  // --- odd-territory --- every run lasts its countdown, whatever the seed (the seed picks the winner)
  if (mode === "territory") return resolveTerritorySettings((settings as Pick<ModeSettings, "territory">).territory).duration;
  // --- land-claim --- a steal battle always lasts its duration (land sways until then); a knock or claim run ends when the wall is taken
  if (mode === "landClaim") {
    const lc = resolveLandClaimSettings((settings as Pick<ModeSettings, "landClaim">).landClaim);
    return lc.rule === "steal" && lc.layout !== "pyramid" /* --- land-claim-pyramid --- (a pyramid only knocks) */ ? lc.duration : null;
  }
  // --- bead-hoops --- without the return a run lasts its ramp and its top hold, whatever the seed (with it, it never ends)
  if (mode === "hoops") {
    const h = resolveHoopsSettings((settings as Partial<Pick<ModeSettings, "hoops">>).hoops);
    return h.returnLoop ? null : hoopsSchedule(h).cycle;
  }
  // --- funnel-spin --- a ring run without the loop lasts one cycle (its waves, the descents, the refill gap), whatever the seed
  if (mode === "vortex") {
    const vx = resolveVortexSettings((settings as Partial<Pick<ModeSettings, "vortex">>).vortex);
    if (vx.release !== "rings" || vx.loop) return null;
    const cycle = funnelTiming(vx).cycleSec;
    return Number.isFinite(cycle) ? cycle : null;
  }
  // --- sand-plate --- a run lasts its notes and the finale's hold, whatever the seed (the seed picks the figures and the key)
  if (mode === "sandPlate") {
    const sp = resolveSandPlateSettings((settings as Partial<Pick<ModeSettings, "sandPlate">>).sandPlate);
    return sp.loop ? null : sandPlateCycleSec(sp);
  }
  if (mode !== "pendulum") return null;
  const p = resolvePendulumSettings(settings.pendulum);
  return p.cycles > 0 ? p.cycles * p.cycleSeconds : null;
}

export interface FinderRequest {
  targetDurationSec: number;
  toleranceSec: number;
  maxSeeds: number;
  maxSimTimeSec: number;
  physicsConfig: PhysicsConfig;
  mode: ModeId;
  modeSettings: ModeSettings;
  // --- rigged ---
  /** What the found run must do (see outcomes.ts); absent or "duration": last `targetDurationSec` ± `toleranceSec`. */
  outcome?: FinderOutcome;
  // --- finder-depth ---
  /**
   * Wall-clock ms the whole run-length search may take when its first `maxSeeds` seeds found nothing (the page and the
   * desktop studio pass `FINDER_DEPTH_BUDGET_MS`): it goes on past them, frame by frame in the same seed order, until a seed
   * matches, the search has taken this long or it is cancelled. Absent or 0: exactly `maxSeeds` seeds (a reproducible
   * search – the tests). Only the plain run-length search goes deeper (not the count or outcome searches, not the time-sliced
   * No limits search, which has its own budget), and only when the runs seen so far ended on both sides of the target's window.
   */
  depthBudgetMs?: number;
  // --- make-clip-start --- (A-g4 review)
  /**
   * Perfect Fit's "most on the floor" search: the first solution seed it tests (absent: 1, the Find panel's own). Make me a clip's
   * "Another clip" starts after the solution seeds the last press tested (lib/bot/makeClip.ts), so it finds another tiling.
   */
  solutionSeedBase?: number;
  // --- fl-overhaul --- (Stage 6) Make a clip's answer
  /**
   * Fight League: the run the length search finds must crown a side – Make a clip's "Who wins?" is answered "[winner] wins!"
   * (`flClipWinnerName()`), so a run that ends in a double KO or a draw at the time cap is no find (`runCrowned()`). Absent: any
   * ending, as the Find panel's own length search always took (a double KO is its own outcome, "double-ko").
   */
  crowned?: boolean;
  // --- contested-runs ---
  /**
   * Make me a clip on Land Claim, Territory and Race (contest.ts `CONTEST_MODES`): the length search does not stop at its first
   * match but goes on within this budget for one whose winner is not settled early, and answers with the most open run it saw.
   * Absent, or in any other mode: the first match, as ever. (Not read by the time-sliced No limits search.)
   */
  contest?: ContestBudget;
}

export interface FinderProgress {
  seedsTested: number;
  /** The seeds the search tests at most – while it goes deeper, the seeds it will have tested when its budget runs out at its pace so far (seeds / max is then the share of the budget spent). */
  maxSeeds: number;
  currentSeed: number;
  bestDuration: number;
  bestSeed: number;
  // --- gerald-multipliers --- a count search (multipliers board with a target): the closest final count so far
  bestCount?: number;
  // --- finder-depth ---
  /** Set while the search goes on past its first `maxSeeds` seeds (`FinderRequest.depthBudgetMs`): the wall-clock ms it may still take. */
  depthLeftMs?: number;
  /** --- fl-overhaul --- (Stage 6) A Fight League show's closest run so far: how far it got ("bout 3/7" – the bout it ended or stopped in). */
  bestBout?: string;
}

export interface FinderResult {
  found: boolean;
  seed: number;
  duration: number;
  seedsTested: number;
  /** The run can never finish with these settings (see `runNeverFinishes()`): nothing was simulated. */
  endless?: boolean;
  /** The run always lasts `duration` with these settings, whatever the seed (see `fixedRunDurationSec()`), and that misses the target: nothing was simulated. */
  fixedDuration?: boolean;
  // --- gerald-multipliers ---
  /** A count search (multipliers board with a target): the final count of the seed found – or of the closest one. */
  count?: number;
  // --- rigged ---
  /**
   * An outcome search (never-escapes, escapes-at, winner): the outcome searched for. `duration` is then the clip to
   * record for a found run (`outcomeClipSec()`) – and for the closest run the figure the page shows (`outcomeFigure()`:
   * its survival, its first escape or its length).
   */
  outcome?: FinderOutcomeKind;
  /** The first escape (seconds) of the run found – or of the closest one – when it had one. */
  escapeAt?: number;
  /** An outcome search: the run found ended (the mode's own finish) within the clip – the page holds its end screen. */
  finished?: boolean;
  // --- orb-grid ---
  /** The first "in phase" moment (seconds) of the run found – or of the closest one – when it had one (Bouncing Orbs). */
  resolveAt?: number;
  // --- end orb-grid ---
  // --- orb-rhythm ---
  /** A rhythm field's "in phase at", answered by the cycle maths (no seed searched): its cycle (seconds; NaN with the polyrhythm off – never in phase). */
  orbCycle?: number;
  // --- end orb-rhythm ---
  // --- video-beats ---
  /** On beat: the distinct beats the found run's wall hits land on, and its timed hits (set when On beat applies). */
  beatsCovered?: number;
  beatHits?: number;
  // --- unlimited ---
  /** A heavy No limits run: the search tested only this many seeds (the time budget; see unlimitedFinder.ts). */
  limitedSeeds?: number;
  // --- uncap-all ---
  /** Not one tested seed ended within the search's horizon: with these values the run never ends (the page says so). */
  neverEnded?: boolean;
  // --- loop-foundation ---
  /** Grow: the first fill (seconds) of the run found – or of the closest one – when it had one. */
  fillAt?: number;
  // --- colour-sort ---
  /** Colour Sort: the first complete sort (seconds) of the run found – or of the closest one – when it had one. */
  sortedAt?: number;
  /** Colour Sort: the colour of the final ball that sort sorted (0 = the core's). */
  lastColour?: number;
  // --- end colour-sort ---
  // --- chord-stars ---
  /** Chord Stars: the star set found, the drawing time that fits the clip, the loops in it and the set's score. */
  starChords?: StarChordsFound;
  // --- bead-hoops ---
  /** Spinning Hoops: when every bead was first up (seconds) in the run found – or in the closest one – when that came. */
  allUpAt?: number;
  /** --- chaos-fan --- The chaos fan: when it first split (seconds) in the run found – or in the closest one – when that came. */
  divergeAt?: number;
  // --- ellipse-foci ---
  /** Focus Shot: the transit on the tempo and the loops in the clip, or the start angle and its collapse. */
  ellipseFoci?: EllipseFociFound;
  // --- beat-machine ---
  /** Beat Machines: the phrase found's spares and the most marbles out at once, the loop and the loops in the clip. */
  beatMachine?: BeatMachineFound;
  /** --- perfect-fit --- Perfect Fit: the solution seed with the most pieces on the floor, or the landings on the beat; the loop and the loops in the clip. */
  perfectFit?: PerfectFitFound;
  /** --- funnel-spin --- The Sound Vortex's ring release: the wave interval and the friction that put the last ring's vanish on a bar line. */
  funnelSpin?: FunnelSpinFound;
  // --- land-claim-pyramid ---
  /** Land Claim's pyramid: when the first cycle's summit fell (seconds) in the run found – or in the closest one – when it did. */
  summitAt?: number;
  /** Land Claim's pyramid: the blocks still standing elsewhere then (0: the summit fell last). */
  summitLeft?: number;
  // --- end land-claim-pyramid ---
  /** --- ring-escape --- Classic: when the first ring was escaped (seconds) in the run found – or in the closest one – when one was. */
  ringAt?: number;
  /** --- brick-rebuild --- Brick Smash: the first smash's clear, its balls then and its distance from a bar line, and the first cycle. */
  brickRebuild?: BrickRebuildFound;
  /** --- contested-runs --- A contested search (`FinderRequest.contest`): how much of the found run was open (contest.ts `openShare()`). */
  openShare?: number;
}

/**
 * Builds a headless engine that mirrors the page's engine for one seed. The physics extras
 * (drag, wind, spin, bounciness, breathing walls, rotating gravity) travel inside `config`
 * and are resolved here exactly as `PhysicsEngine.setConfig()` does, so a found seed replays
 * identically in the page with the same extras.
 */
export function createEngineForSettings(config: PhysicsConfig, mode: ModeId, settings: ModeSettings, seed: number): PhysicsEngine {
  const engine = new PhysicsEngine({ ...config, ...resolvePhysicsExtras(config), ...unlimitedExtrasOf(config), twoBalls: settings.twoBalls, ...(settings.ballCount !== undefined ? { ballCount: settings.ballCount } : {}) }); // --- teams --- (ballCount) --- unlimited --- (the extras past their ranges, as the page's engine runs them)
  engine.setBouncier(settings.bouncierEnabled);
  if (settings.bounciness !== undefined) engine.setBounciness(settings.bounciness); // --- uncap-all ---
  if (mode === "target") {
    engine.setCountdownTotal(settings.countdownTotal);
    engine.setCountdownRandomOrder(settings.countdownRandom);
  }
  if (mode === "colorMatch") {
    engine.setColorMatchColorCount(settings.colorMatchColorCount);
    if (settings.colorMatchSegmentCount !== undefined) engine.setColorMatchSegmentCount(settings.colorMatchSegmentCount); // --- colour-match-segments ---
  }
  if (mode === "accumulation") {
    engine.setAccumulationTimerMax(settings.accumulationTimerMax);
    engine.setSpikesEnabled(settings.spikesEnabled);
    engine.setSpikeCount(settings.spikeCount);
    engine.accumulationMode.setAimedLaunch(settings.accumulationAim === true); // --- aimed-launch --- (round two A10a; before the init, where the first ball leaves)
  }
  if (mode === "multiply") {
    engine.setMultiplySpawnCount(settings.multiplySpawnCount);
    engine.setMultiplyRace(settings.multiplyRace === true); // --- multiply-race ---
  }
  if (mode === "shatter") {
    engine.setShatterSegmentsPerWall(settings.shatterSegmentsPerWall);
    engine.setShatterHpPerSegment(settings.shatterHpPerSegment);
    engine.setShatterEvenBricks(settings.shatterEvenBricks === true); // --- shatter-even-bricks ---
  }
  if (mode === "grow") engine.setGrowRate(settings.growRate);
  if (mode === "portal") engine.setPortalCount(settings.portalCount);
  if (mode === "portal") engine.setPortalUses(settings.portalUses ?? PORTAL_DEFAULT_USES); // --- portal-options ---
  if (mode === "lines") engine.setLinesStrings(settings.lines?.strings ?? 0); // --- string-art ---
  if (mode === "paint") engine.setPaintGuide(settings.paintGuide === true); // --- paint-full ---
  if (mode === "drop") engine.setDropSettings(settings.drop);
  if (mode === "box") engine.setBoxSettings(settings.box);
  if (mode === "pendulum") engine.setPendulumSettings(settings.pendulum ?? {});
  if (mode === "polyrhythm") engine.setPolyrhythmSettings(settings.polyrhythm ?? {}); // --- jdm-polyrhythm ---
  // --- jdm-collisions ---
  if (mode === "collide") engine.setCollideSettings(settings.collide ?? {});
  // --- gerald-glass ---
  if (mode === "glass") engine.setGlassSettings(settings.glass ?? {});
  // --- gerald-multipliers ---
  if (mode === "multipliers") engine.setMultipliersSettings(settings.multipliers ?? {});
  // --- jdm-double-pendulum ---
  if (mode === "doublePendulum") engine.setDoublePendulumSettings(settings.doublePendulum ?? {});
  // --- jdm-illusions ---
  if (mode === "illusion") engine.setIllusionSettings(settings.illusion ?? {});
  // --- odd-string-battle ---
  if (mode === "stringBattle") engine.setStringBattleSettings(settings.stringBattle ?? {});
  // --- odd-power-layers ---
  if (mode === "powerLayers") engine.setPowerLayersSettings(settings.powerLayers ?? {});
  // --- jdm-race ---
  if (mode === "race") engine.setRaceSettings(settings.race ?? {});
  // --- jdm-arena-games ---
  if (mode === "battle") engine.setBattleSettings(settings.battle ?? {});
  if (mode === "ctf") engine.setCtfSettings(settings.ctf ?? {});
  // --- jdm-rhythm-runner ---
  if (mode === "runner") engine.setRunnerSettings(settings.runner ?? {});
  if (mode === "paddle") engine.setPaddleSettings(settings.paddle ?? {});
  // --- gerald-vortex ---
  if (mode === "vortex") engine.setVortexSettings(settings.vortex ?? {});
  if (mode === "journey") engine.setJourneySettings(settings.journey ?? {}); // --- gerald-journey ---
  if (mode === "bullseye") engine.setBullseyeSettings(settings.bullseye ?? {}); // --- gerald-bullseye ---
  if (mode === "mergeRing") engine.setMergeRingSettings(settings.mergeRing ?? {}); // --- merge-ring ---
  if (mode === "spiralGlass") engine.setSpiralGlassSettings(settings.spiralGlass ?? {}); // --- spiral-glass ---
  if (mode === "songRing") engine.setSongRingSettings(settings.songRing ?? {}); // --- song-ring ---
  if (mode === "sandPlate") engine.setSandPlateSettings(settings.sandPlate ?? {}); // --- sand-plate ---
  if (mode === "blueprint") engine.setBlueprintSettings(settings.blueprint ?? {}); // --- blueprint ---
  if (mode === "beatDrop") engine.setBeatDropSettings(settings.beatDrop ?? {}); // --- beat-drop ---
  if (mode === "territory") engine.setTerritorySettings(settings.territory ?? {}); // --- odd-territory ---
  if (mode === "maze") engine.setMazeSettings(settings.maze ?? {}); // --- odd-maze ---
  if (mode === "conveyor") engine.setConveyorSettings(settings.conveyor ?? {}); // --- gerald-conveyor ---
  if (mode === "orbGrid") engine.setOrbGridSettings(settings.orbGrid ?? {}); // --- orb-grid ---
  if (mode === "fightLeague") engine.setFightLeagueSettings(settings.fightLeague ?? {}); // --- fight-league ---
  if (mode === "landClaim") engine.setLandClaimSettings(settings.landClaim ?? {}); // --- land-claim ---
  if (mode === "grow") engine.setGrowFillSettings(settings.grow ?? {}); // --- loop-foundation --- (before the init: the law and the start apply there)
  if (mode === "colourSort") engine.setColourSortSettings(settings.colourSort ?? {}); // --- colour-sort ---
  if (mode === "starChords") engine.setStarChordsSettings(settings.starChords ?? {}); // --- chord-stars ---
  if (mode === "hoops") engine.setHoopsSettings(settings.hoops ?? {}); // --- bead-hoops ---
  if (mode === "ellipseFoci") engine.setEllipseFociSettings(settings.ellipseFoci ?? {}); // --- ellipse-foci ---
  if (mode === "beatMachine") engine.setBeatMachineSettings(settings.beatMachine ?? {}); // --- beat-machine ---
  if (mode === "waveTank") engine.setWaveTankSettings(settings.waveTank ?? {}); // --- wave-tank ---
  if (mode === "brickRebuild") engine.setBrickRebuildSettings(settings.brickRebuild ?? {}); // --- brick-rebuild ---
  if (mode === "drawingMachine") engine.setDrawingMachineSettings(settings.drawingMachine ?? {}); // --- drawing-machine ---
  if (mode === "perfectFit") engine.setPerfectFitSettings(settings.perfectFit ?? {}); // --- perfect-fit ---
  if (settings.onBeat) engine.setOnBeat(settings.onBeat); // --- video-beats ---
  engine.setCinematicEnabled(settings.cinematicEnabled ?? true); // --- review fix (modes-rhythm) --- (as the page's initEngineForMode)
  engine.setSeed(seed);
  engine.initMode(mode);
  return engine;
}

// --- slow-motion ---
/**
 * The playback time (ms) the step `engine` just ran adds to its run's length, as the page plays it: a whole `step` with the
 * Slow motion switch on (one step a frame), its share of a frame with it off (the engine's time dilation repaid with steps,
 * at most the fast export's step cap a frame) – `playbackStepMs()` in realTime.ts. A whole step adds `step` exactly, so every
 * default search measures what it always did, bit for bit. Every duration loop below counts with it.
 */
export function stepPlaybackMs(engine: PhysicsEngine, step: number): number {
  return playbackStepMs(step, engine.slowMotionOn(), engine.getStepTimeScale());
}
// --- end slow-motion ---

/**
 * Simulates one seed headlessly and returns how long it ran (ms) before finishing. `onEnd` (--- fl-overhaul --- Stage 6) gets
 * the engine of a run that finished, at its last step: the length search reads its verdict there (`runCrowned()`). `onStep`
 * (--- contested-runs ---) gets it after every step, with the time played so far: it only looks.
 */
export function simulateSeed(seed: number, request: FinderRequest, maxSimMs: number, onEnd?: (engine: PhysicsEngine) => void, onStep?: (engine: PhysicsEngine, elapsedMs: number) => void): number {
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  // --- odd-power-layers --- the run length is known as soon as the seed's plan is drawn: the hit count × the bounce period + the celebration
  if (request.mode === "powerLayers") return Math.min(maxSimMs, engine.getPowerLayersProgress().plannedMs);
  // --- jdm-rhythm-runner --- an auto runner's length is planned at init (the finish line + the celebration); the paddle game
  // runs on the mode's own fast path (the same 60 Hz steps as the page, without the engine loop around them)
  if (request.mode === "runner") return Math.min(maxSimMs, engine.getRunnerProgress().plannedMs);
  if (request.mode === "paddle") return engine.paddleRunLengthMs(maxSimMs);
  // --- beat-drop --- the run's end is planned at init: the last landing in the clip + the hold
  if (request.mode === "beatDrop") return Math.min(maxSimMs, engine.getBeatDropProgress().plannedMs);
  const step = 1000 / 60;
  let elapsed = 0;
  while (elapsed < maxSimMs) {
    engine.update(step, 0);
    elapsed += stepPlaybackMs(engine, step); // --- slow-motion ---
    onStep?.(engine, elapsed); // --- contested-runs ---
    if (engine.isSimulationFinished()) {
      onEnd?.(engine); // --- fl-overhaul --- (Stage 6)
      return elapsed;
    }
  }
  return maxSimMs;
}

// --- fl-overhaul --- (Stage 6) Make a clip's answer
/** Whether a length search must find a run that crowns a side (`FinderRequest.crowned`): Fight League's Make a clip. */
export function needsCrownedRun(request: Pick<FinderRequest, "mode" | "crowned">): boolean {
  return request.crowned === true && request.mode === "fightLeague";
}

/**
 * Whether the Fight League run in `engine` ended crowning a side: the name the question's "[winner]" shows once the run is
 * over (`flClipWinnerName()`, as the canvas reads it) – not a double KO, not a draw at the time cap, not a run still going.
 */
export function runCrowned(engine: PhysicsEngine): boolean {
  return engine.isSimulationFinished() && flClipWinnerName(engine.getFightLeagueView()) !== "";
}
// --- end fl-overhaul ---

// --- review fix (uncap-all) ---
/** The least simulated time (s) a seed that outlived the search's horizon is followed before a search says the run never ends. */
export const NEVER_ENDS_CONFIRM_SEC = 600;
/** Wall-clock ms the confirmation may take in all; past it the search says nothing about the run ending (it may well end). */
export const NEVER_ENDS_CONFIRM_BUDGET_MS = 20_000;

/** How far (s) a search follows a seed that outlived its horizon before saying the run never ends: 600 s, or ten times the target. */
export function neverEndsHorizonSec(targetDurationSec: number): number {
  return Math.max(NEVER_ENDS_CONFIRM_SEC, 10 * (Number.isFinite(targetDurationSec) ? targetDurationSec : 0));
}

type FrameSchedule = (fn: () => void) => void;

const nextFrame: FrameSchedule = (fn) => {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => fn());
  else setTimeout(fn, 0);
};

/**
 * --- review fix (uncap-all) --- Every seed a search tested outlived its horizon (the page's is only the target + 30 s, and a
 * Paint or Target run of the defaults lasts 100–310 s): before the search says "these values never end a run" it follows
 * `seed` on to `neverEndsHorizonSec()` of simulated time, `frameBudgetMs` of every frame at a time (whole steps, so the run
 * is the page's). Resolves with the run's length (ms) when it ends there, `null` when it still has not (the claim holds), or
 * "unknown" when the wall-clock budget ran out or the search was cancelled first – then nothing is claimed.
 */
export function confirmRunEnds(
  request: FinderRequest,
  seed: number,
  signal?: AbortSignal,
  frameBudgetMs = FINDER_FRAME_BUDGET_MS,
  now: () => number = () => performance.now(),
  schedule: FrameSchedule = nextFrame,
): Promise<number | null | "unknown"> {
  const horizonMs = neverEndsHorizonSec(request.targetDurationSec) * 1000;
  // The modes that know their run's length up front (or run their own fast path) answer at once.
  if (request.mode === "powerLayers" || request.mode === "runner" || request.mode === "paddle" || request.mode === "beatDrop") {
    const ms = simulateSeed(seed, request, horizonMs);
    return Promise.resolve(ms >= horizonMs ? null : ms);
  }
  return new Promise((resolve) => {
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    const step = 1000 / 60;
    const started = now();
    let elapsed = 0;
    const run = () => {
      if (signal?.aborted || now() - started > NEVER_ENDS_CONFIRM_BUDGET_MS) {
        resolve("unknown");
        return;
      }
      const frameStart = now();
      while (now() - frameStart < frameBudgetMs) {
        engine.update(step, 0);
        engine.consumeSoundEvents();
        elapsed += stepPlaybackMs(engine, step); // --- slow-motion ---
        if (engine.isSimulationFinished()) {
          resolve(elapsed);
          return;
        }
        if (elapsed >= horizonMs) {
          resolve(null);
          return;
        }
      }
      schedule(run);
    };
    schedule(run);
  });
}

/**
 * --- review fix (uncap-all) --- The end of a run-length search that found nothing: when every tested seed outlived the
 * horizon the best one is followed on (`confirmRunEnds()`) – `neverEnded` only when it still does not end, else the result
 * carries the length it really has (the closest the search can name).
 */
export function settleUnfound(base: FinderResult, allUnfinished: boolean, request: FinderRequest, signal?: AbortSignal, frameBudgetMs?: number, now?: () => number, schedule?: FrameSchedule): Promise<FinderResult> {
  if (!allUnfinished || base.seedsTested <= 0 || signal?.aborted) return Promise.resolve(base);
  return confirmRunEnds(request, base.seed, signal, frameBudgetMs, now, schedule).then((ended) => {
    if (ended === null) return { ...base, neverEnded: true };
    if (ended === "unknown") return base;
    return { ...base, duration: ended / 1000 };
  });
}
// --- end review fix (uncap-all) ---

// --- beat-drop ---
/**
 * The Beat Drop "search": the run cannot fail (every seed lands every beat), so the first seed is the one. The run for a
 * clip of the target length covers the beats up to the target (less the end hold) and ends then – its length is the
 * duration found, never more than the target.
 */
export function findBeatDropRun(request: Pick<FinderRequest, "targetDurationSec" | "physicsConfig" | "modeSettings">, seed = Date.now() | 0): FinderResult {
  const settings = { ...request.modeSettings, beatDrop: { ...request.modeSettings.beatDrop, clipSec: request.targetDurationSec } };
  const engine = createEngineForSettings(request.physicsConfig, "beatDrop", settings, seed);
  return { found: true, seed, duration: engine.getBeatDropProgress().plannedMs / 1000, seedsTested: 1 };
}
// --- end beat-drop ---
// --- video-beats ---
/**
 * With On beat on (a ring mode, a grid to follow): replays the found seed for `durationMs` and reports how many distinct
 * beats its wall hits landed on and how many hits were timed – the "beats covered" the page shows with a found run.
 */
export function beatCoverage(seed: number, request: FinderRequest, durationMs: number): { beatsCovered?: number; beatHits?: number } {
  if (!request.modeSettings.onBeat?.enabled) return {};
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  const step = 1000 / 60;
  for (let elapsed = 0; elapsed < durationMs - 1e-6; ) {
    engine.update(step, 0);
    engine.consumeSoundEvents();
    elapsed += stepPlaybackMs(engine, step); // --- slow-motion ---
  }
  const stats = engine.getOnBeatStats();
  return stats.active ? { beatsCovered: stats.beatsCovered, beatHits: stats.hits } : {};
}
// --- end video-beats ---

// --- gerald-multipliers ---
/** The count target of a request (a multipliers board with `target` > 0), or 0 for a search by duration. */
export function countTarget(request: Pick<FinderRequest, "mode" | "modeSettings">): number {
  return request.mode === "multipliers" ? resolveMultipliersSettings(request.modeSettings.multipliers).target : 0;
}

/**
 * Simulates one seed of the multipliers board headlessly and returns how long it ran and how many balls made it home.
 * A run that has already sent more than `stopAbove` balls home is cut short (it can only end further off the target).
 */
export function simulateMultipliersSeed(seed: number, request: FinderRequest, maxSimMs: number, stopAbove = Infinity): { durationMs: number; count: number } {
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  const step = 1000 / 60;
  let elapsed = 0;
  while (elapsed < maxSimMs) {
    engine.update(step, 0);
    elapsed += stepPlaybackMs(engine, step); // --- slow-motion ---
    engine.consumeSoundEvents();
    const home = engine.getMultipliersProgress().home;
    if (engine.isSimulationFinished() || home > stopAbove) return { durationMs: elapsed, count: home };
  }
  return { durationMs: maxSimMs, count: engine.getMultipliersProgress().home };
}
// --- end gerald-multipliers ---

/**
 * Real time (ms) a search spends per animation frame before it yields – the duration, count and outcome searches alike. A
 * seed that takes longer still runs whole (one seed a frame); the batch sizes below only cap how many seeds a frame may take.
 */
export const FINDER_FRAME_BUDGET_MS = 30;

// --- finder-depth ---
/**
 * Wall-clock ms a run-length search may take in all when its first `maxSeeds` seeds found nothing – the budget the page's
 * Find Simulation and the desktop studio's search pass (`FinderRequest.depthBudgetMs`). A cheap mode goes on past them: a
 * default Classic seed simulates in a few ms, so the page's 1,000 seeds take ~7 s, and with about 0.2 % of the seeds lasting
 * 30 s ± 0.5 s they missed that target about one search in ten; 25 s holds ~3,600 seeds, fewer than one miss in a thousand
 * searches (still several times fewer misses on a machine twice as slow), and a cheap search that cannot find its run still
 * answers within 25 s. A heavy mode whose first `maxSeeds` seeds took longer than this stops after them, as before; the
 * time-sliced No limits search keeps its own budget (`FINDER_TIME_BUDGET_MS`, unlimitedFinder.ts).
 */
export const FINDER_DEPTH_BUDGET_MS = 25_000;

/**
 * The run-length search (and the gate to the count and outcome searches). `now` and `schedule` are the clock and the frame
 * scheduler (injectable for tests; the page's are `performance.now()` and requestAnimationFrame).
 */
export function findSimulation(
  request: FinderRequest,
  onProgress: (p: FinderProgress) => void,
  signal?: AbortSignal,
  now: () => number = () => performance.now(),
  schedule: FrameSchedule = nextFrame,
): Promise<FinderResult> {
  return new Promise((resolve) => {
    // --- orb-rhythm --- a rhythm field falls into phase on its cycle's clock whatever the seed: "in phase at" is answered at once
    const rhythmAnswer = request.mode === "orbGrid" && request.outcome?.kind === "resolves-at" ? orbRhythmFinderAnswer(request.modeSettings.orbGrid, request.outcome) : null;
    if (rhythmAnswer) {
      resolve(rhythmAnswer);
      return;
    }
    // --- end orb-rhythm ---
    // --- chord-stars --- every star closes on time by construction: the search is over star sets and the loop that fits the clip
    if (request.mode === "starChords") {
      resolve(findStarChordsRun(request));
      return;
    }
    // --- ellipse-foci --- every volley converges on time by construction: the search fits the transit to the tempo or the start angle
    if (request.mode === "ellipseFoci") {
      resolve(findEllipseFociRun(request));
      return;
    }
    // --- beat-machine --- every note lands on its beat by construction: the search is over seeded phrases (a plan a seed)
    if (request.mode === "beatMachine") {
      resolve(findBeatMachineRun(request, (seed) => createEngineForSettings(request.physicsConfig, "beatMachine", request.modeSettings, seed).getBeatMachineView().plan));
      return;
    }
    // --- brick-rebuild --- the run loops forever: the search is over its first smash, each seed's stepped across frames
    if (request.mode === "brickRebuild") {
      const horizonSec = resolveBrickRebuildSettings(request.modeSettings.brickRebuild).duration + 1;
      findBrickRebuildRun(request, horizonSec, (seed) => createEngineForSettings(request.physicsConfig, "brickRebuild", request.modeSettings, seed), onProgress, signal, now, schedule).then(resolve);
      return;
    }
    // --- perfect-fit --- every box ends exactly full by construction: the search is over solution seeds (a plan a seed), or the beat
    if (request.mode === "perfectFit") {
      resolve(findPerfectFitRun(request, request.solutionSeedBase)); // (--- make-clip-start --- A-g4 review: absent, from seed 1)
      return;
    }
    // --- funnel-spin --- a ring run does not depend on the seed: the search fits the wave interval and the friction to the bar lines
    if (request.mode === "vortex" && request.outcome?.kind === "ring-on-bar") {
      resolve(findFunnelSpinRun(request));
      return;
    }
    // --- rigged --- the other outcomes (never escapes, first escape at, winner) search by what happens, not by the length
    if (request.outcome && request.outcome.kind !== "duration") {
      findByOutcome(request, request.outcome, onProgress, signal).then(resolve);
      return;
    }
    if (runNeverFinishes(request.mode, request.modeSettings)) {
      resolve({ found: false, seed: 0, duration: 0, seedsTested: 0, endless: true });
      return;
    }
    // --- orb-grid --- without gravity the orbs hover where they were let go: the field never settles either
    if (request.mode === "orbGrid" && orbGridNeverSettles(request.modeSettings.orbGrid, request.physicsConfig.gravity)) {
      resolve({ found: false, seed: 0, duration: 0, seedsTested: 0, endless: true });
      return;
    }
    // --- rigged --- "never escape" keeps a mode that ends with an escape from ever ending: no length to search for either
    if (rigNeverFinishes(request.mode, request.physicsConfig)) {
      resolve({ found: false, seed: 0, duration: 0, seedsTested: 0, endless: true });
      return;
    }
    // --- beat-drop --- every seed lands every beat: any seed keeps the promise, the clip covers the target's beats
    if (request.mode === "beatDrop") {
      resolve(findBeatDropRun(request));
      return;
    }
    const fixed = fixedRunDurationSec(request.mode, request.modeSettings);
    if (fixed !== null && Math.abs(fixed - request.targetDurationSec) > request.toleranceSec) {
      resolve({ found: false, seed: 0, duration: fixed, seedsTested: 0, fixedDuration: true });
      return;
    }
    const targetMs = request.targetDurationSec * 1000;
    const toleranceMs = request.toleranceSec * 1000;
    const maxSimMs = request.maxSimTimeSec * 1000;
    // --- gerald-multipliers --- a board of hundreds of balls costs a lot per seed: one seed per frame, and a target
    // count turns the search into "final count within 5 % of the target" (any run length)
    const targetCount = countTarget(request);
    if (targetCount > 0) {
      findByCount(request, targetCount, onProgress, signal).then(resolve);
      return;
    }
    const batchSize = request.mode === "multipliers" ? 1 : request.mode === "illusion" ? ILLUSION_FINDER_BATCH : request.mode === "race" ? RACE_FINDER_BATCH : request.mode === "stringBattle" ? STRING_BATTLE_FINDER_BATCH : request.mode === "territory" ? TERRITORY_FINDER_BATCH /* --- odd-territory --- */ : request.mode === "paint" ? PAINT_FINDER_BATCH : request.mode === "maze" ? MAZE_FINDER_BATCH /* --- odd-maze --- */ : request.mode === "fightLeague" ? flFinderBatch(resolveFightLeagueSettings(request.modeSettings.fightLeague)) /* --- fight-league --- (--- fl-overhaul --- Stage 5: per format) */ : request.mode === "landClaim" ? LAND_CLAIM_FINDER_BATCH /* --- land-claim --- */ : 50; // --- jdm-illusions --- (a painted arena costs more per seed) --- jdm-race --- (a whole race per seed) --- odd-string-battle ---
    let tested = 0;
    let bestDuration = Infinity;
    let bestSeed = 0;
    let bestDiff = Infinity;
    let unfinished = 0; // --- uncap-all --- seeds that ran to the horizon without ending
    const base = Date.now() | 0;
    const seedAt = (i: number) => (base + 0x9e3779b1 * i) | 0;
    // --- finder-depth --- past the first `maxSeeds` seeds the search goes on (the same seed order, the same frame slices)
    // while its wall-clock budget lasts – once runs were seen both ending before the target's window and going on past it:
    // with a target out of reach, or runs that all outlive the horizon, more seeds would only spend the budget
    const depthBudgetMs = request.depthBudgetMs !== undefined && request.depthBudgetMs > 0 ? request.depthBudgetMs : 0;
    const began = depthBudgetMs > 0 ? now() : 0;
    let shorter = false;
    let longer = false;
    let deeper = false; // past the first pass
    const crownedOnly = needsCrownedRun(request); // --- fl-overhaul --- (Stage 6) Make a clip's "Who wins?": a run that names its winner
    // --- contested-runs --- from the first match on, the most open run so far is held while the search goes on within the budget
    const contest = request.contest && CONTEST_MODES.has(request.mode) ? request.contest : null;
    let held: ContestRun | null = null;
    let heldAtMs = 0; // the clock and the seeds tested when the first match was held
    let heldAtSeed = 0;
    /** A match of a contested search, seed number `n` of it: held when it is the most open so far. True: the answer is `held`. */
    const holdMatch = (run: ContestRun | null, n: number, seedMs: number): boolean => {
      if (!contest) return false;
      if (run && !held) {
        heldAtMs = now();
        heldAtSeed = n;
      }
      if (run) held = moreOpen(held, run);
      if (!held) return false;
      return held.openShare >= CONTEST_OPEN_SHARE || (contest.maxSeeds !== undefined && n - heldAtSeed >= contest.maxSeeds) || now() - heldAtMs + seedMs > contest.budgetMs;
    };
    const answerHeld = (run: ContestRun, seedsTested: number) => resolve({ found: true, seed: run.seed, duration: run.durationMs / 1000, seedsTested, openShare: run.openShare, ...beatCoverage(run.seed, request, run.durationMs) });
    // (a run that outlasts the target's window is no match, so with one held no seed plays on past it)
    const windowMs = Math.min(maxSimMs, targetMs + toleranceMs + 1000 / 60);
    // --- end contested-runs ---

    const runBatch = () => {
      if (signal?.aborted) {
        resolve({ found: false, seed: bestSeed, duration: bestDuration === Infinity ? 0 : bestDuration / 1000, seedsTested: tested });
        return;
      }
      // Seeds until the frame's time budget is spent (at most `batchSize`): a slice of ~30 ms, whatever a seed costs.
      const start = now();
      const end = deeper ? tested + batchSize : Math.min(tested + batchSize, request.maxSeeds); // --- finder-depth --- (deeper: no cap)
      let i = tested;
      while (i < end) {
        const seed = seedAt(i);
        let crowned = !crownedOnly; // --- fl-overhaul --- (Stage 6)
        // --- contested-runs --- (`trace`: who is ahead, step by step; null in every other search)
        const trace = contest ? new ContestTrace() : null;
        const seedFrom = trace ? now() : 0;
        const watch = trace ? (engine: PhysicsEngine, elapsedMs: number) => { const at = contestStandingsOf(engine, request.mode); if (at) trace.note(at, elapsedMs); } : undefined;
        const durationMs = simulateSeed(seed, request, held ? windowMs : maxSimMs, crownedOnly ? (engine) => { crowned = runCrowned(engine); } : undefined, watch);
        i++;
        if (durationMs >= maxSimMs) unfinished++; // --- uncap-all ---
        const diff = Math.abs(durationMs - targetMs);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestDuration = durationMs;
          bestSeed = seed;
        }
        if (diff <= toleranceMs && crowned && !trace) {
          resolve({ found: true, seed, duration: durationMs / 1000, seedsTested: i, ...beatCoverage(seed, request, durationMs) }); // --- video-beats ---
          return;
        }
        // --- contested-runs ---
        if (trace && holdMatch(diff <= toleranceMs && crowned ? { seed, durationMs, openShare: trace.openShare() } : null, i, now() - seedFrom)) {
          answerHeld(held!, i);
          return;
        }
        if (durationMs < targetMs) shorter = true; // --- finder-depth ---
        else longer = true;
        if (now() - start > FINDER_FRAME_BUDGET_MS) break;
      }
      tested = i;
      // --- contested-runs --- with a match held only its own budget ends the search, or the last seed it may test
      if (held) {
        if (!deeper && tested >= request.maxSeeds) {
          answerHeld(held, tested);
          return;
        }
        onProgress({ seedsTested: tested, maxSeeds: Math.max(tested, request.maxSeeds), currentSeed: seedAt(tested - 1), bestDuration: bestDuration / 1000, bestSeed });
        schedule(runBatch);
        return;
      }
      // --- finder-depth --- the first pass is over: deeper while the budget lasts (the clock is read only when it may)
      const wasDeeper = deeper;
      const elapsedMs = depthBudgetMs > 0 && tested >= request.maxSeeds && shorter && longer ? now() - began : Infinity;
      deeper = elapsedMs < depthBudgetMs;
      // (a search that went deeper and is out of time reports nothing more: its result follows with the seeds it tested)
      if (deeper || !wasDeeper) {
        onProgress({
          seedsTested: tested,
          // deeper: the seeds tested by the end of the budget at this pace, so seeds / max is the share of the budget spent
          maxSeeds: deeper ? Math.max(tested, Math.round((tested * depthBudgetMs) / Math.max(1, elapsedMs))) : request.maxSeeds,
          currentSeed: seedAt(tested - 1),
          bestDuration: bestDuration === Infinity ? 0 : bestDuration / 1000,
          bestSeed,
          ...(deeper ? { depthLeftMs: depthBudgetMs - elapsedMs } : {}),
        });
      }
      if (!deeper && tested >= request.maxSeeds) {
        // --- uncap-all --- (a run that never ends says so – --- review fix (uncap-all) --- once its best seed, followed far past
        // the horizon, still has not ended: the page's horizon is only the target + 30 s)
        settleUnfound({ found: false, seed: bestSeed, duration: bestDuration === Infinity ? 0 : bestDuration / 1000, seedsTested: tested }, unfinished === tested, request, signal, FINDER_FRAME_BUDGET_MS, now, schedule).then(resolve);
      } else {
        schedule(runBatch);
      }
    };
    schedule(runBatch);
  });
}

// --- gerald-multipliers ---
/** The count search of the multipliers board: seeds until one sends a number of balls home within 5 % of the target. */
function findByCount(request: FinderRequest, target: number, onProgress: (p: FinderProgress) => void, signal?: AbortSignal): Promise<FinderResult> {
  return new Promise((resolve) => {
    const tolerance = countTolerance(target);
    const maxSimMs = Math.max(request.maxSimTimeSec, 240) * 1000;
    let tested = 0;
    let best = { seed: 0, count: -1, durationMs: 0, diff: Infinity };
    const base = Date.now() | 0;
    const seedAt = (i: number) => (base + 0x9e3779b1 * i) | 0;
    const runOne = () => {
      if (signal?.aborted) {
        resolve({ found: false, seed: best.seed, duration: best.durationMs / 1000, seedsTested: tested, count: Math.max(0, best.count) });
        return;
      }
      // Seeds until the frame's time budget is spent (a board of hundreds of balls usually takes the whole budget alone).
      const start = performance.now();
      let seed = 0;
      while (tested < request.maxSeeds) {
        seed = seedAt(tested);
        const { durationMs, count } = simulateMultipliersSeed(seed, request, maxSimMs, target + tolerance);
        tested++;
        const diff = Math.abs(count - target);
        if (diff < best.diff) best = { seed, count, durationMs, diff };
        if (diff <= tolerance) {
          resolve({ found: true, seed, duration: durationMs / 1000, seedsTested: tested, count });
          return;
        }
        if (performance.now() - start > FINDER_FRAME_BUDGET_MS) break;
      }
      onProgress({ seedsTested: tested, maxSeeds: request.maxSeeds, currentSeed: seed, bestDuration: best.durationMs / 1000, bestSeed: best.seed, bestCount: best.count });
      if (tested >= request.maxSeeds) resolve({ found: false, seed: best.seed, duration: best.durationMs / 1000, seedsTested: tested, count: Math.max(0, best.count) });
      else requestAnimationFrame(runOne);
    };
    requestAnimationFrame(runOne);
  });
}

// --- rigged ---
/** --- odd-territory --- How far past a fixed run length (ms) a battle's winner search follows a run (its verdict comes in the step that reaches the end). */
export const FIXED_RUN_SLACK_MS = 1000;

/**
 * Simulates one seed headlessly for an outcome search and sums the run up (outcomes.ts): how long it was followed,
 * whether it finished, its first escape (real time, like the recording) and the team totals at the end. It stops as
 * soon as the outcome is settled (`outcomeSettled()`), so a failing seed costs little. A battle's winner search follows
 * the battle to its end (`winnerNeedsEnd()`) – and gives up on it as soon as the chosen ball is out. --- orb-grid --- A
 * Bouncing Orbs run also notes the field's first "in phase" moment and the moment it came to rest (`settledMs`).
 */
export function simulateOutcomeRun(seed: number, request: FinderRequest, outcome: FinderOutcome): RunSummary {
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  // --- odd-territory --- a battle whose settings fix its length (Territory: the countdown – `fixedRunDurationSec()`) has
  // its verdict only at that end, so the search follows every run there, past a shorter clip and horizon (the page's
  // Find Duration + 30 s cut a 61–120 s countdown short: no seed could match, not even with the forced winner)
  const fixedSec = winnerNeedsEnd(outcome, request.mode) ? fixedRunDurationSec(request.mode, request.modeSettings) : null;
  // --- land-claim --- a battle judged at its end (the winner, a close battle) is followed to its duration at the latest
  const lcEndSec = request.mode === "landClaim" && (winnerNeedsEnd(outcome, request.mode) || outcome.kind === "close" || outcome.kind === "summit-last" /* --- land-claim-pyramid --- */) ? resolveLandClaimSettings(request.modeSettings.landClaim).duration : null;
  // --- fl-overhaul --- (Stage 5) a Fight League show is followed FL_SHOW_BOUT_SEC a match at least (--- unlimited-sizes --- more for a raised cap: `flBoutHorizonSec()`), when its verdict is the outcome
  const flSettings = request.mode === "fightLeague" ? resolveFightLeagueSettings(request.modeSettings.fightLeague) : null;
  const flShowMs = flSettings && (winnerNeedsEnd(outcome, request.mode) || outcome.kind === "double-ko" || outcome.kind === "close" || (FL_STORY_OUTCOMES.includes(outcome.kind) && outcome.kind !== "both-low-at")) ? flShowHorizonMs(flSettings) : 0;
  const horizonMs = Math.max(outcomeHorizonMs(outcome, request.maxSimTimeSec * 1000, request.mode), fixedSec !== null ? 1000 * fixedSec + FIXED_RUN_SLACK_MS : 0, lcEndSec !== null ? 1000 * lcEndSec + FIXED_RUN_SLACK_MS : 0, flShowMs);
  // --- odd-string-battle --- the chosen ball of a battle's winner search (−1: none to watch)
  const battleTeam = winnerNeedsEnd(outcome, request.mode) && request.mode === "stringBattle" ? (outcome.team ?? -1) : -1;
  const mazeTeam = winnerNeedsEnd(outcome, request.mode) && request.mode === "maze" ? (outcome.team ?? -1) : -1; // --- odd-maze ---
  const fightTeam = (winnerNeedsEnd(outcome, request.mode) || outcome.kind === "champion") && request.mode === "fightLeague" ? (outcome.team ?? -1) : -1; // --- fight-league --- (--- fl-overhaul --- Stage 5: a bracket's champion too)
  // --- fl-overhaul --- (Stage 5) the cliffhanger's window: a moment in it with every side low and the fight on stops the run
  const lowFrom = outcome.kind === "both-low-at" ? 1000 * ((outcome.atSec ?? 0) - (outcome.toleranceSec ?? 0.5)) : Infinity;
  const lowTo = outcome.kind === "both-low-at" ? 1000 * ((outcome.atSec ?? 0) + (outcome.toleranceSec ?? 0.5)) : -Infinity;
  let bothLowAt = -1;
  const finishLimitMs = outcome.finishWithin ? 1000 * outcome.finishWithin.toSec + FILL_SLACK_MS : Infinity; // --- fl-overhaul --- (Stage 6)
  const step = 1000 / 60;
  let elapsed = 0;
  let firstEscape = -1;
  let finished = false;
  let firstResolve = -1; // --- orb-grid --- (the field's first "in phase" moment, real time)
  // --- orb-grid --- the moment the field came to rest (its last orb settled – the ALL SETTLED banner), real time: the mode
  // itself ends a hold (SETTLE_HOLD_MS) later, so a field at rest within the clip's last 1.5 s is not over before the clip is
  let settledAt = -1;
  const orbs = request.mode === "orbGrid"; // --- orb-grid ---
  const growRun = request.mode === "grow"; // --- loop-foundation --- (Grow's first fill, real time)
  let firstFill = -1;
  const hoopsRun = request.mode === "hoops"; // --- bead-hoops --- (the first moment every bead is up, real time; the first cycle's lift order)
  let allUp = -1;
  const fanRun = request.mode === "doublePendulum" && outcome.kind === "diverges-at"; // --- chaos-fan --- (the fan's first split, real time)
  let diverge = -1;
  const ringRun = request.mode === "classic" && outcome.kind === "ring-at"; // --- ring-escape --- (the first ring escaped, real time)
  let firstRing = -1;
  // --- colour-sort --- the first sort decides every outcome of it: the run is followed until it ends (every ball sorted, or
  // the mode's time limit – the horizon of the colour and the bar line) and no further
  const csRun = request.mode === "colourSort";
  const lcpRun = request.mode === "landClaim" && outcome.kind === "summit-last"; // --- land-claim-pyramid ---
  const csHorizonMs = csRun && outcome.kind !== "sorted-by" ? Math.max(horizonMs, 1000 * resolveColourSortSettings(request.modeSettings.colourSort).limit + FIXED_RUN_SLACK_MS) : horizonMs;
  while (elapsed < csHorizonMs - 1e-6) {
    engine.update(step, 0);
    elapsed += stepPlaybackMs(engine, step); // --- slow-motion ---
    engine.consumeSoundEvents();
    if (firstEscape < 0 && engine.getFirstEscapeMs() >= 0) firstEscape = elapsed;
    if (orbs && firstResolve < 0 && engine.getOrbGridView().resolveAtMs >= 0) firstResolve = elapsed; // --- orb-grid ---
    if (orbs && settledAt < 0 && engine.getOrbGridView().allSettled) settledAt = elapsed; // --- orb-grid ---
    if (growRun && firstFill < 0 && engine.getGrowView().fills > 0) firstFill = elapsed; // --- loop-foundation ---
    if (hoopsRun && allUp < 0 && engine.getHoopsView().firstAllUpMs >= 0) allUp = elapsed; // --- bead-hoops ---
    if (fanRun && diverge < 0 && (engine.getDoublePendulumView().fan?.divergeMs ?? -1) >= 0) diverge = elapsed; // --- chaos-fan ---
    if (ringRun && firstRing < 0 && (engine.getRingEscapeView()?.escaped ?? 0) > 0) firstRing = elapsed; // --- ring-escape ---
    finished = engine.isSimulationFinished();
    if (outcomeSettled(outcome, elapsed, firstEscape, finished, request.mode, firstResolve, settledAt, firstFill)) break;
    if (hoopsRun && hoopsOutcomeSettled(outcome, elapsed, allUp, engine.getHoopsView().orderDecided)) break; // --- bead-hoops ---
    if (fanRun && fanOutcomeSettled(outcome, elapsed, diverge)) break; // --- chaos-fan ---
    if (ringRun && ringOutcomeSettled(outcome, elapsed, firstRing)) break; // --- ring-escape --- (a miss stops; a match plays on to the run's end)
    if (battleTeam >= 0 && engine.getStringBattleView().fighters[battleTeam]?.alive === false) break; // it cannot win any more
    // --- odd-maze --- the maze's verdict is final once a ball is out: another ball's win ends the search of this seed
    if (mazeTeam >= 0 && engine.getMazeView().winner >= 0 && engine.getMazeView().winner !== mazeTeam) break;
    // --- fight-league --- the chosen side is out (every fighter of it knocked out): it cannot win any more (--- fl-overhaul ---
    // Stage 5: out of the show – a series' lost game is no elimination, a bracket's knocked-out entrant is)
    if (fightTeam >= 0 && flSideEliminated(engine.getFightLeagueView(), fightTeam)) break;
    if (elapsed >= lowFrom - 1e-6 && elapsed <= lowTo + 1e-6 && bothLowAt < 0 && flBothLowNow(engine.getFightLeagueView())) {
      bothLowAt = elapsed;
      if (!outcome.cutWhileOn) break; // (--- fl-overhaul --- Stage 6: Make a clip's cliffhanger follows the fight to the window's end – still on there)
    }
    if (elapsed > finishLimitMs) break; // --- fl-overhaul --- (Stage 6) past Make a clip's KO window: this run can no longer end inside it
    if (csRun && engine.getColourSortView().completions > 0) break; // --- colour-sort --- (the first sort has ended: its verdict is in)
    if (lcpRun && (engine.getLandClaimView().pyramid?.ends ?? 0) > 0) break; // --- land-claim-pyramid --- (the first cycle is over: the summit's verdict is in)
  }
  const teamCount = request.mode === "stringBattle" ? engine.getStringBattleView().count : request.mode === "territory" ? engine.getTerritoryView().teams /* --- odd-territory --- */ : request.mode === "maze" ? engine.getMazeView().teamCount /* --- odd-maze --- (one team per ball, the first six) */ : request.mode === "fightLeague" ? engine.getFightLeagueView().sides /* --- fight-league --- (a side per fighter, two in 2v2; --- fl-overhaul --- Stage 5: the run's sides – a bracket's pinned entrants, a boss rush's boss and challengers) */ : startBallCount(engine.config, request.mode); // --- odd-string-battle --- (one team per ball)
  // --- land-claim --- the battle's first six competitors are teams; its verdict's gap between the top two (a close battle)
  const lcView = request.mode === "landClaim" ? engine.getLandClaimView() : null;
  const teams = engine.getTeamStats().slice(0, lcView ? Math.min(lcView.teams, MAX_TEAMS) : teamCount).map((t) => ({ ...t }));
  // --- fight-league --- a finished fight that ended with every side down together: a double KO (--- odd-string-battle --- and a
  // finished battle with nobody standing: its last balls shattered in the same step)
  const doubleKo = !finished ? undefined : request.mode === "fightLeague" ? engine.getFightLeagueView().doubleKo : request.mode === "stringBattle" ? engine.getStringBattleView().alive === 0 : undefined;
  // --- bead-hoops --- the first cycle's lift order: strict size order (and at least one lift), once it was decided
  const hv = hoopsRun ? engine.getHoopsView() : null;
  const hoopsSummary = hv ? { allUpMs: allUp, liftOrderOk: hv.orderDecided && hv.orderOk && hv.firstLifts > 0 } : {};
  // --- fl-overhaul --- (Stage 5) Fight League's story (RunSummary.fl) and its close battle's margin: the winner's HP share
  const fl = request.mode === "fightLeague" ? flRunSummary(engine.getFightLeagueView(), bothLowAt) : null;
  const flMargin = fl && finished && fl.winnerHpFrac >= 0 ? { margin: fl.winnerHpFrac } : {};
  return { mode: request.mode, durationMs: elapsed, finished, firstEscapeMs: firstEscape, teams, ...(lcView && lcView.finished ? { margin: lcView.verdict.margin } : {}), ...flMargin, ...(orbs ? { firstResolveMs: firstResolve, settledMs: settledAt } : {}) /* --- orb-grid --- */, ...(doubleKo !== undefined ? { doubleKo } : {}), ...(growRun ? { firstFillMs: firstFill } : {}) /* --- loop-foundation --- */, ...hoopsSummary /* --- bead-hoops --- */, ...(fanRun ? { divergeMs: diverge } : {}) /* --- chaos-fan --- */, ...(csRun ? colourSortRunFields(engine) : {}) /* --- colour-sort --- */, ...(lcView?.pyramid ? lcPyramidRunFields(lcView.pyramid) : {}) /* --- land-claim-pyramid --- */, ...(fl ? { fl } : {}) /* --- fl-overhaul --- (Stage 5) */, ...(ringRun ? { firstRingMs: firstRing } : {}) /* --- ring-escape --- */ };
}

/** --- fl-overhaul --- (Stage 6) A Fight League show's run as the progress names it: the bout it reached of the show's bouts ("3/7"). */
function flBestBout(run: RunSummary | null): { bestBout?: string } {
  const fl = run?.fl;
  if (!fl || fl.show === "single" || fl.bout === undefined || fl.bouts === undefined || fl.bouts <= 0) return {};
  return { bestBout: `${Math.max(1, Math.min(fl.bouts, fl.bout))}/${fl.bouts}` };
}

// --- colour-sort ---
/** A Colour Sort run's first sort: when it was complete (ms, −1 when the time limit or the equilibrium ended it), the colour sorted last and the cycle it closes. */
function colourSortRunFields(engine: PhysicsEngine): Pick<RunSummary, "sortedMs" | "lastColour" | "cycleMs"> {
  const v = engine.getColourSortView();
  const ended = v.completions > 0;
  const seams = engine.getLoopSeams();
  return {
    sortedMs: ended && v.firstSortSec >= 0 ? 1000 * v.firstSortSec : -1,
    lastColour: ended ? v.firstLastColour : -1,
    ...(ended && seams && seams.nextMs > 0 ? { cycleMs: seams.nextMs - v.cycleStartMs } : {}),
  };
}
// --- end colour-sort ---

// --- land-claim-pyramid ---
/** A pyramid run's first cycle: when its summit fell (real time, from 0: the first cycle starts the run) and the blocks still standing then, and the whole cycle of a looping run once it ended. */
function lcPyramidRunFields(p: LcPyramidView): Pick<RunSummary, "summitLeft" | "summitMs" | "cycleMs"> {
  return {
    summitLeft: p.firstSummitSec >= 0 ? p.firstSummitLeft : -1,
    summitMs: p.firstSummitSec >= 0 ? 1000 * p.firstSummitSec : -1,
    ...(p.rebuild && p.seams === 0 && p.seamMs > 0 ? { cycleMs: p.seamMs - p.cycleStartMs } : p.rebuild && p.cycleSec > 0 ? { cycleMs: 1000 * p.cycleSec } : {}),
  };
}
// --- end land-claim-pyramid ---

/** The outcome search: seeds in the finder's order until one achieves the outcome, reporting the closest run so far. */
function findByOutcome(request: FinderRequest, outcome: FinderOutcome, onProgress: (p: FinderProgress) => void, signal?: AbortSignal): Promise<FinderResult> {
  return new Promise((resolve) => {
    let tested = 0;
    let best: { seed: number; run: RunSummary; miss: number } | null = null;
    const base = Date.now() | 0;
    const seedAt = (i: number) => (base + 0x9e3779b1 * i) | 0;
    const result = (found: boolean, seed: number, run: RunSummary | null): FinderResult => ({
      found,
      seed,
      duration: run ? (found ? outcomeClipSec(outcome, run) : outcomeFigure(outcome, run)) : 0,
      seedsTested: tested,
      outcome: outcome.kind,
      finished: run?.finished ?? false,
      ...(run && run.firstEscapeMs >= 0 ? { escapeAt: run.firstEscapeMs / 1000 } : {}),
      ...(run && (run.firstResolveMs ?? -1) >= 0 ? { resolveAt: (run.firstResolveMs ?? 0) / 1000 } : {}), // --- orb-grid ---
      ...(run && (run.firstFillMs ?? -1) >= 0 ? { fillAt: (run.firstFillMs ?? 0) / 1000 } : {}), // --- loop-foundation ---
      ...(run && (run.sortedMs ?? -1) >= 0 ? { sortedAt: (run.sortedMs ?? 0) / 1000, lastColour: run.lastColour ?? -1 } : {}), // --- colour-sort ---
      ...(run && (run.allUpMs ?? -1) >= 0 ? { allUpAt: (run.allUpMs ?? 0) / 1000 } : {}), // --- bead-hoops ---
      ...(run && (run.divergeMs ?? -1) >= 0 ? { divergeAt: (run.divergeMs ?? 0) / 1000 } : {}), // --- chaos-fan ---
      ...(run && (run.summitMs ?? -1) >= 0 ? { summitAt: (run.summitMs ?? 0) / 1000, summitLeft: run.summitLeft ?? -1 } : {}), // --- land-claim-pyramid ---
      ...(run && (run.firstRingMs ?? -1) >= 0 ? { ringAt: (run.firstRingMs ?? 0) / 1000 } : {}), // --- ring-escape ---
    });
    const runBatch = () => {
      if (signal?.aborted) {
        resolve(result(false, best?.seed ?? 0, best?.run ?? null));
        return;
      }
      const start = performance.now();
      while (tested < request.maxSeeds) {
        const seed = seedAt(tested);
        const run = simulateOutcomeRun(seed, request, outcome);
        tested++;
        if (outcomeMatches(outcome, run)) {
          resolve(result(true, seed, run));
          return;
        }
        const miss = outcomeMiss(outcome, run);
        if (!best || miss < best.miss) best = { seed, run, miss };
        if (performance.now() - start > FINDER_FRAME_BUDGET_MS) break;
      }
      onProgress({ seedsTested: tested, maxSeeds: request.maxSeeds, currentSeed: seedAt(tested - 1), bestDuration: best ? outcomeFigure(outcome, best.run) : 0, bestSeed: best?.seed ?? 0, ...flBestBout(best?.run ?? null) /* --- fl-overhaul --- (Stage 6) */ });
      if (tested >= request.maxSeeds) resolve(result(false, best?.seed ?? 0, best?.run ?? null));
      else requestAnimationFrame(runBatch);
    };
    requestAnimationFrame(runBatch);
  });
}
// --- end rigged ---
