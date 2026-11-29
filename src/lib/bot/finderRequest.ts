import { PhysicsEngine } from "@/lib/physics/engine";
import { physicsExtrasOf } from "@/lib/physics/extras";
import { ballInteractionOf } from "@/lib/physics/interactions";
import { battleSettingsOf, ctfSettingsOf } from "@/lib/physics/modes/arenaGames";
import { boxSettingsOf } from "@/lib/physics/modes/box";
import { collideSettingsOf } from "@/lib/physics/modes/collide";
import { doublePendulumSettingsOf } from "@/lib/physics/modes/doublePendulum";
import { dropSettingsOf } from "@/lib/physics/modes/drop";
import { glassSettingsOf } from "@/lib/physics/modes/glass";
import { illusionSettingsOf } from "@/lib/physics/modes/illusion";
import { jdmRhythmFinderSettingsOf } from "@/lib/physics/modes/jdmRhythmFields";
import { multipliersSettingsOf } from "@/lib/physics/modes/multipliers";
import { pendulumSettingsOf } from "@/lib/physics/modes/pendulum";
import { polyrhythmSettingsOf } from "@/lib/physics/modes/polyrhythm";
import { powerLayersSettingsOf } from "@/lib/physics/modes/powerLayers";
import { raceSettingsOf } from "@/lib/physics/modes/race";
import { stringBattleSettingsOf } from "@/lib/physics/modes/stringBattle";
import { bullseyeSettingsOf } from "@/lib/physics/modes/bullseye";
import { PORTAL_DEFAULT_USES } from "@/lib/physics/modes/portal"; // --- portal-options ---
import { mergeRingSettingsOf } from "@/lib/physics/modes/mergeRing"; // --- merge-ring ---
import { spiralGlassSettingsOf } from "@/lib/physics/modes/spiralGlass"; // --- spiral-glass ---
import { songRingSettingsOf } from "@/lib/physics/modes/songRing"; // --- song-ring ---
import { sandPlateSettingsOf } from "@/lib/physics/modes/sandPlate"; // --- sand-plate ---
import { blueprintSettingsOf } from "@/lib/physics/modes/blueprint"; // --- blueprint ---
import { journeySettingsOf } from "@/lib/physics/modes/journey";
import { vortexSettingsOf } from "@/lib/physics/modes/vortex";
import { beatDropSettingsOf } from "@/lib/physics/modes/beatDrop"; // --- beat-drop ---
import { territorySettingsOf } from "@/lib/physics/modes/territory"; // --- odd-territory ---
import { mazeSettingsOf } from "@/lib/physics/modes/maze"; // --- odd-maze ---
import { conveyorSettingsOf } from "@/lib/physics/modes/conveyor"; // --- gerald-conveyor ---
import { landClaimSettingsOf } from "@/lib/physics/modes/landClaim"; // --- land-claim ---
import { respawnConfigOf } from "@/lib/physics/respawn"; // --- gerald-conveyor ---
import { orbGridSettingsOf } from "@/lib/physics/modes/orbGrid"; // --- orb-grid ---
import { fightLeagueSettingsOf } from "@/lib/physics/modes/fightLeague"; // --- fight-league ---
import { flShowHorizonMs, flShowKind } from "@/lib/physics/modes/fightLeague"; // --- fl-overhaul --- (Stage 6) a show's horizon
import type { FinderOutcome } from "@/lib/simulation/outcomes"; // --- fl-overhaul --- (Stage 6)
import { growFillSettingsOf } from "@/lib/physics/growFill"; // --- loop-foundation ---
import { colourSortSettingsOf } from "@/lib/physics/colourSortSettings"; // --- colour-sort ---
import { starChordsSettingsOf } from "@/lib/physics/starChords"; // --- chord-stars ---
import { hoopsSettingsOf } from "@/lib/physics/hoopsFields"; // --- bead-hoops ---
import { ellipseFociSettingsOf } from "@/lib/physics/ellipseFoci"; // --- ellipse-foci ---
import { beatMachineSettingsOf } from "@/lib/physics/beatMachine"; // --- beat-machine ---
import { waveTankSettingsOf } from "@/lib/physics/waveTank"; // --- wave-tank ---
import { brickRebuildSettingsOf } from "@/lib/physics/brickRebuildSettings"; // --- brick-rebuild ---
import { drawingMachineSettingsOf } from "@/lib/physics/drawingMachineFields"; // --- drawing-machine ---
import { perfectFitSettingsOf } from "@/lib/physics/perfectFit"; // --- perfect-fit ---
import { multiplierConfigOf } from "@/lib/physics/multipliers";
import { obstacleConfigOf } from "@/lib/physics/obstacleEditor";
import { exitSplatConfigOf } from "@/lib/physics/exitSplat"; // --- gerald-exit-splat ---
import { ringEscapeConfigIfSet } from "@/lib/physics/ringEscape"; // --- ring-escape ---
import { growthCapConfigOf } from "@/lib/physics/growthCaps"; // --- unlimited-sizes ---
import { riggedConfigOf } from "@/lib/physics/rigged";
import type { PhysicsConfig } from "@/lib/physics/types";
import { defaultSettings, pastAnyMemoryCeiling, uncappedEngaged, type SimulatorSettings } from "@/lib/settings";
import type { FinderRequest, ModeSettings } from "@/lib/simulation/finder";
import { engineTimelineOf } from "@/lib/simulation/timeline";
import { effectiveBallCount } from "@/lib/teams";
import { markerBeatInputOf, onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings"; // --- video-beats ---
import { bounceMathConfigOf } from "@/lib/simulation/bounceMath"; // --- bounce-math ---
import { uncapConfigOf } from "@/lib/physics/limits"; // --- unlimited --- (--- uncap-all --- engaged by the values, not a switch)
import { MULTI_BALL_MODES } from "@/lib/physics/ballStats"; // --- unlimited ---

/*
 * --- viral-bot --- The seed finder's view of a settings object, without a page: the physics config and the mode settings the
 * page's engine gets from the same settings (Simulator.tsx: the engine set-up, the settings effects and `initEngineForMode()`,
 * which the fast export's engine copies). The bot plans clips with it headlessly – in the page (with the page canvas's world
 * size, so a planned seed replays exactly in the export) and in Node (the CLI's dry run, with a nominal world).
 */

/** The size of the simulated world in CSS px: the page canvas's (engine.config.width / height), 800 × 600 before it has one. */
export interface BotWorld {
  width: number;
  height: number;
}

export const DEFAULT_BOT_WORLD: BotWorld = { width: 800, height: 600 };

/** The physics config the page engine runs with for these settings (the page's `new PhysicsEngine({...})` plus every config effect). */
export function physicsConfigOfSettings(s: SimulatorSettings, world: BotWorld = DEFAULT_BOT_WORLD): PhysicsConfig {
  return {
    width: world.width,
    height: world.height,
    gravity: s.gravity,
    damping: 0,
    bounce: s.bounce,
    audioIntensity: 0,
    ballSpeed: s.ballSpeed,
    rotationSpeed: s.rotationEnabled ? s.rotationSpeed : 0,
    wallCount: s.wallCount,
    gapSize: s.gapSize,
    ballColor: s.ballColor,
    ballRadius: s.ballRadius,
    twoBalls: s.twoBalls,
    ballColor2: s.ballColor2,
    ballCount: effectiveBallCount(s),
    ...physicsExtrasOf(s),
    ...ballInteractionOf(s),
    ...multiplierConfigOf(s),
    ...obstacleConfigOf(s),
    ...exitSplatConfigOf(s), // --- gerald-exit-splat ---
    timeline: engineTimelineOf(s),
    ...riggedConfigOf(s),
    ...(s.bounceMath.length > 0 ? { bounceMath: bounceMathConfigOf(s, markerBeatInputOf(s)) } : {}), // --- bounce-math --- (the hand-placed markers, else the BPM: a page's song is not there)
    ...(s.respawnEvery > 0 ? respawnConfigOf(s) : {}), // --- gerald-conveyor --- the respawn timer of Classic and Multiply (nothing while it is off)
    ...ringEscapeConfigIfSet(s), // --- ring-escape --- Classic's gap layout, spin and ring sounds (nothing at their defaults)
    ...growthCapConfigOf(s), // --- unlimited-sizes --- the swarm's and the run's ball ceilings (nothing at their defaults)
    // --- unlimited --- the extreme-values runtime as the page's engine gets it (--- uncap-all --- engaged by any value past its
    // slider, whatever the switch: planned steps, the crowd, ARENA FULL); nothing at the sliders' values
    ...uncapConfigIfEngaged(s),
    ...(s.slowMotion === false ? { slowMotion: false as const } : {}), // --- slow-motion --- (only while it is off: nothing in a default config)
  };
}

/** --- uncap-all --- The page's `uncapConfigOf()` of these settings (Simulator.tsx), or nothing when it engages nothing (the default run's config). */
function uncapConfigIfEngaged(s: SimulatorSettings): Partial<PhysicsConfig> {
  const config = uncapConfigOf(uncappedEngaged(s), s.ballCount, effectiveBallCount(s), MULTI_BALL_MODES.includes(s.mode), pastAnyMemoryCeiling(s));
  return config.unlimited || config.memoryFull ? config : {};
}

let probe: PhysicsEngine | null = null;
/** The engine's own defaults the page reads from its engine (Shatter's segments and hit points, the portal count). */
function engineDefaults(): { shatterSegmentsPerWall: number; shatterHpPerSegment: number; portalCount: number } {
  probe ??= new PhysicsEngine(physicsConfigOfSettings(defaultSettings("classic")));
  return { shatterSegmentsPerWall: probe.getShatterSegmentsPerWall(), shatterHpPerSegment: probe.getShatterHpPerSegment(), portalCount: probe.getPortalCount() };
}

/** The mode settings the page's `initEngineForMode()` gives the engine (and the finder copies), for these settings. */
export function modeSettingsOfSettings(s: SimulatorSettings): ModeSettings {
  const d = engineDefaults();
  const markerBeat = markerBeatInputOf(s); // --- video-beats --- the beat the Beat Runner and Beat Drop follow: the hand-placed markers, else the BPM
  return {
    bouncierEnabled: s.bouncierEnabled,
    bounciness: s.bounciness, // --- uncap-all ---
    countdownTotal: s.targetCount,
    countdownRandom: s.countdownRandom,
    colorMatchColorCount: s.colorMatchColorCount,
    colorMatchSegmentCount: s.colorMatchSegments, // --- colour-match-segments ---
    accumulationTimerMax: 1000 * s.accumulationTime,
    spikesEnabled: s.spikesEnabled,
    spikeCount: s.spikeCount,
    ...(s.accumulationAim ? { accumulationAim: true } : {}), // --- aimed-launch --- (round two A10a; absent when off: a plan's request is what it was)
    multiplySpawnCount: s.multiplySpawnCount,
    ...(s.multiplyRace ? { multiplyRace: true } : {}), // --- multiply-race --- (absent when off: a plan's request is what it was)
    shatterSegmentsPerWall: s.shatterSegments, // --- shatter-demolition --- (settings now: the mode's own 18 and 1 unless the page says otherwise)
    shatterHpPerSegment: s.shatterHits,
    shatterEvenBricks: s.shatterEvenBricks, // --- shatter-even-bricks ---
    growRate: s.growRate,
    portalCount: Number.isFinite(s.ptCount) ? s.ptCount : d.portalCount, // --- portal-options --- (D3 review: the visitor's Portals; 3, the engine's own, at the link base)
    ...(Number.isFinite(s.ptUses) && s.ptUses !== PORTAL_DEFAULT_USES ? { portalUses: s.ptUses } : {}), // (absent at the link base: a plan's request is what it was)
    ...(s.lnStrings > 0 ? { lines: { strings: s.lnStrings } } : {}), // --- string-art --- (absent at the link base: a plan's request is what it was)
    ...(s.paintGuide ? { paintGuide: true } : {}), // --- paint-full --- (the same)
    twoBalls: s.twoBalls,
    cinematicEnabled: s.cinematicEnabled, // --- review fix (modes-rhythm) --- (the director steers the run, as in the page)
    drop: dropSettingsOf(s),
    box: boxSettingsOf(s),
    pendulum: pendulumSettingsOf(s),
    polyrhythm: polyrhythmSettingsOf(s),
    collide: collideSettingsOf(s),
    ballCount: effectiveBallCount(s),
    glass: glassSettingsOf(s),
    multipliers: multipliersSettingsOf(s),
    doublePendulum: doublePendulumSettingsOf(s),
    illusion: illusionSettingsOf(s),
    stringBattle: { ...stringBattleSettingsOf(s), ...(s.sbSteady ? { steady: true } : {}) }, // --- steady-verdict --- (round two A10b; absent when off: a plan's request is what it was)
    powerLayers: powerLayersSettingsOf(s),
    race: raceSettingsOf(s),
    // The export's engine plays capture the flag with the clip as its time limit (not the finder panel's widened one).
    battle: battleSettingsOf(s),
    ctf: ctfSettingsOf(s),
    ...jdmRhythmFinderSettingsOf(s, markerBeat), // --- video-beats --- (no song without a page)
    vortex: vortexSettingsOf(s),
    journey: journeySettingsOf(s), // --- gerald-journey ---
    bullseye: bullseyeSettingsOf(s), // --- gerald-bullseye ---
    mergeRing: mergeRingSettingsOf(s), // --- merge-ring ---
    spiralGlass: spiralGlassSettingsOf(s), // --- spiral-glass ---
    songRing: songRingSettingsOf(s), // --- song-ring ---
    sandPlate: sandPlateSettingsOf(s), // --- sand-plate ---
    blueprint: blueprintSettingsOf(s), // --- blueprint ---
    beatDrop: beatDropSettingsOf(s, markerBeat), // --- beat-drop --- (the bot plans without a loaded song)
    onBeat: onBeatConfigOfSettings(s), // --- video-beats --- On beat on the BPM or the hand-placed markers (no song without a page)
    territory: territorySettingsOf(s), // --- odd-territory ---
    maze: mazeSettingsOf(s), // --- odd-maze ---
    conveyor: conveyorSettingsOf(s), // --- gerald-conveyor ---
    orbGrid: { ...orbGridSettingsOf(s), maxSec: 0 }, // --- orb-grid --- (a run ends when every orb is at rest, as on the page)
    fightLeague: fightLeagueSettingsOf(s), // --- fight-league ---
    landClaim: landClaimSettingsOf(s), // --- land-claim ---
    grow: growFillSettingsOf(s), // --- loop-foundation --- (Grow's fill and loop: the law, the fill, the hold, the shrink)
    colourSort: colourSortSettingsOf(s), // --- colour-sort ---
    starChords: starChordsSettingsOf(s), // --- chord-stars ---
    hoops: hoopsSettingsOf(s), // --- bead-hoops --- (the hoops, the spin, the beads, the return)
    ellipseFoci: ellipseFociSettingsOf(s), // --- ellipse-foci ---
    beatMachine: beatMachineSettingsOf(s), // --- beat-machine --- (the bot has no loaded melody: that source plays the original phrase)
    waveTank: waveTankSettingsOf(s), // --- wave-tank --- (the fast export and the batch render build the same water)
    brickRebuild: brickRebuildSettingsOf(s), // --- brick-rebuild --- (the bot has no upload: an upload picture plays the emblem)
    drawingMachine: drawingMachineSettingsOf(s), // --- drawing-machine ---
    perfectFit: perfectFitSettingsOf(s), // --- perfect-fit --- (the puzzles, the timing and the tempo)
  };
}

/**
 * A finder request for these settings (the target is the caller's). --- fl-overhaul --- (Stage 6) It carries the caller's outcome
 * when given (the bot's fight recipes: upset, both-low-at; Make a clip's stories) and follows a Fight League show at least
 * FL_SHOW_BOUT_SEC a bout (`flShowHorizonMs()`; --- unlimited-sizes --- more for a raised bout cap), as the page's find request does.
 */
export function finderRequestOfSettings(s: SimulatorSettings, world: BotWorld = DEFAULT_BOT_WORLD, maxSimTimeSec = 120, outcome?: FinderOutcome): FinderRequest {
  const fl = s.mode === "fightLeague" ? fightLeagueSettingsOf(s) : null; // --- fl-overhaul --- (Stage 6)
  const showSec = fl && flShowKind(fl) !== "single" ? flShowHorizonMs(fl) / 1000 : 0;
  return {
    targetDurationSec: s.recordingDuration,
    toleranceSec: 0.5,
    maxSeeds: 1,
    maxSimTimeSec: Math.max(maxSimTimeSec, showSec),
    physicsConfig: physicsConfigOfSettings(s, world),
    mode: s.mode,
    modeSettings: modeSettingsOfSettings(s),
    ...(outcome ? { outcome } : {}), // --- fl-overhaul --- (Stage 6)
  };
}
