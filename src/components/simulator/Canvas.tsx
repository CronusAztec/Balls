"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { PhysicsEngine } from "@/lib/physics/engine";
import type { PaintPoint } from "@/lib/physics/modes";
import { segmentEndpoints, type SegmentEnds } from "@/lib/physics/obstacles";
import { boxHouseCounter, drawBoxArena, drawBoxCornerFlash, drawBoxShapes, type BoxRenderOptions } from "./boxRenderer";
import { PendulumHoldClock /* --- plate-redesign --- */, drawPendulumBobs, drawPendulumChordFlash, drawPendulumRig, drawPendulumTrails, type PendulumRenderOptions } from "./pendulumRenderer";
import { ELLIPSE_FOCI_DATA_KEYS, EllipseFociLayer, ellipseFociExtentPx, ellipseHouseVerdict, writeEllipseFociDataset, type EllipseFociRenderOptions } from "./ellipseFociRenderer"; // --- ellipse-foci ---
import { BEAT_MACHINE_DATA_KEYS, BeatMachineLayer, DEFAULT_BEAT_MACHINE_LABELS, beatMachineBannerShows, beatMachineExtentPx, beatMachineHouseZoom, writeBeatMachineDataset, type BeatMachineLabels, type BeatMachineRenderOptions } from "./beatMachineRenderer"; // --- beat-machine ---
import { WAVE_TANK_DATA_KEYS, WaveTankLayer, waveTankExtentPx, writeWaveTankDataset, type WaveTankRenderOptions } from "./waveTankRenderer"; // --- wave-tank ---
import { BRICK_HOUSE, BRICK_REBUILD_DATA_KEYS, BrickRebuildLayer, brickHouseCounter, brickHousePaper, brickHouseZoom, brickRebuildExtentPx, writeBrickRebuildDataset, type BrickRebuildRenderOptions } from "./brickRebuildRenderer"; // --- brick-rebuild ---
import { DRAWING_MACHINE_DATA_KEYS, DrawingMachineLayer, drawingMachineExtentPx, writeDrawingMachineDataset, type DrawingMachineRenderOptions } from "./drawingMachineRenderer"; // --- drawing-machine ---
import { PERFECT_FIT_DATA_KEYS, PERFECT_FIT_ENGLISH, PerfectFitLayer, perfectFitExtentPx, perfectFitHouseState, writePerfectFitDataset, type PerfectFitLabels, type PerfectFitRenderOptions } from "./perfectFitRenderer"; // --- perfect-fit ---
// --- jdm-polyrhythm ---
import { drawPolyrhythmAlignFlash, drawPolyrhythmStage, drawPolyrhythmVoices, type PolyrhythmRenderOptions } from "./polyrhythmRenderer";
import { PolyrhythmHoldClock, polyrhythmBannerAt, polyrhythmBannerWidth } from "./polyrhythmRenderer"; // --- poly-hold --- --- poly-banner ---
import { inLinePercent } from "@/lib/physics/phaseSpiral"; // --- phase-spiral ---
// --- jdm-collisions ---
import { collideHouseCounter, drawCollideArena, drawCollideBodies, drawCollideOverlay, collideHouseReserve, collideHouseZoom, type CollideLabelPlate, type CollideRenderOptions } from "./collideRenderer";
// --- gerald-glass ---
import { applyGlassCamera, drawGlassOverlay, drawGlassShards, drawGlassWorld, type GlassRenderOptions } from "./glassRenderer";
// --- gerald-multipliers ---
import { DEFAULT_MULTIPLIER_LABELS, MULTIPLIER_DATA_KEYS, drawMultiplierHud, drawMultipliersBalls, drawMultipliersBoard, drawPickupOrbs, multipliersHouseResult, writeMultiplierDataset, type MultiplierLabels, type MultiplierRenderOptions } from "./multiplierRenderer";
import { formatMultiplier } from "@/lib/physics/multipliers";
import { COVERAGE_DONE } from "@/lib/physics/picturePaint";
import { FrameGate, GLOW_SPRITE_SIZE, PaintTrailLayer, bodySpriteRadius, cacheSprite, drawStringArt } from "./renderBudget"; // --- review fix (performance) ---
import { remeasuredWorld } from "@/lib/simulation/world"; // --- world --- (the fixed world the canvas scales)
// --- gerald-faces ---
import { FaceLayer } from "./faceRenderer";
import type { CharacterRenderOptions } from "@/lib/character/character";
import type { ChirpKind } from "@/lib/audio/characterVoice";
import type { BoxView } from "@/lib/physics/modes";
// --- end gerald-faces ---
import { BackgroundPainter, drawStyledParticle, drawThemedTrail, trailColorTable, type BackgroundLook } from "./themeRenderer"; // --- themes
import { recordingTextLayout, type RecordingCrop } from "@/lib/recording/recorder"; // --- themes (--- captions --- the export's text lines)
import { DEFAULT_BACKGROUND_COLORS, type BackgroundType } from "@/lib/themes"; // --- themes
import { TeamLayer, type CanvasTeamOptions } from "./teamsRenderer"; // --- teams ---
import type { RainbowWallMode } from "@/lib/settings";
import { ACCENT } from "@/lib/site";
// --- camera --- zoom, screen shake, slow motion on near misses and the escape replay (lib/simulation/camera.ts)
import { CinematicCamera, EdgeFade, exportEdgeFades /* --- edge-fade --- */ } from "./cameraRenderer";
import { DEFAULT_CAMERA_SETTINGS, cameraTransform, type CameraSettings } from "@/lib/simulation/camera";
// --- obstacle-editor --- the creator's pegs, bumpers, blockers and spinners: drawing and pointer / Backspace editing
import { ObstacleEditorLayer, isTextEntryTarget, type ObstacleRenderOptions } from "./obstacleEditorRenderer";
import { ExitSplatLayer } from "./exitSplatRenderer"; // --- gerald-exit-splat ---
import type { EditorObstacle } from "@/lib/physics/obstacleEditor";
import { CaptionLayer, handCaptions /* --- plate-redesign --- */, type CanvasCaptionOptions, type CaptionView } from "./captionsRenderer"; // --- captions ---
import { captionsAtHead /* --- plate-redesign --- */, drawEdgeText /* --- edge-text-fit --- */, edgeTextBounds, emptyEdgeTextLines, exportEdgeTextLines, liveEdgeTextLines } from "@/lib/captions"; // --- captions ---
import { writeRigDataset } from "./riggedRenderer"; // --- rigged ---
// --- jdm-double-pendulum ---
import { drawDoublePendulumBodies, drawDoublePendulumFlash, drawDoublePendulumStrings, drawDoublePendulumTrails, type DoublePendulumRenderOptions } from "./doublePendulumRenderer";
// --- jdm-illusions --- wobbly walls (every ring mode and the Circle Illusion) and the Circle Illusion's own drawing
import { WobbleLayer } from "./wobbleRenderer";
import { IllusionLayer, illusionHouseHook, illusionHouseSecondsToLine, stageReveal /* --- plate-redesign --- */, type IllusionLabels, type IllusionRenderOptions } from "./illusionRenderer";
import { drawLinesArt } from "./linesRenderer"; // --- string-art ---
import { PAINT_HOUSE_WIDE, PaintHouseLayer, drawPaintFull, drawPaintHouseMoment, drawPaintProgressRing, drawTopPill, paintShownShare } from "./paintRenderer"; // --- paint-full --- (--- plate-redesign --- and the house look's painting)
import { drawPortalGhost, drawPortals } from "./portalRenderer"; // --- portal-charges ---
import { ringArc } from "./ringArc"; // --- ring-arc --- (D3 review)
// --- odd-string-battle --- the String Battle's ring, threads, bodies, badge, HUD, banner and glitch bars
import { DEFAULT_STRING_BATTLE_LABELS, StringBattleLayer, sbFaceLayout, type StringBattleLabels, type StringBattleRenderOptions } from "./stringBattleRenderer";
// --- string-battle-alive --- the FINAL DUEL's banner, trails, ring flash, punch and slow-motion dips; every fighter's live threads
import { DEFAULT_STRING_DUEL_LABELS, STRING_DUEL_DATA_KEYS, StringDuelLayer, writeStringDuelDataset, type StringDuelLabels } from "./stringDuelRenderer";
import { threadsText } from "@/lib/physics/modes/stringDuel";
import type { Ball } from "@/lib/physics/types";
import { gapWrap } from "@/lib/physics/types";
import type { TeamEntry } from "@/lib/teams";
// --- odd-power-layers --- the Power Layers playfield, stack, particles, badges and rule pills
import { DEFAULT_POWER_LAYERS_LABELS, PowerLayersLayer, powerHouseZoom, type PowerLayersLabels, type PowerLayersRenderOptions } from "./powerLayersRenderer";
// --- fast-render --- offline mode (the fast export's hidden instance) and the wrapper that mounts it
import type { FastRenderHost, OfflineCanvasDriver } from "@/lib/recording/fastRender";
import { withFastRender } from "./fastRenderCanvas";
// --- jdm-race --- the Square Racing Grand Prix: track, racers, standings, mini-map, callouts, podium and cup
import { RACE_DATA_KEYS, RaceLayer, writeRaceDataset, type CanvasRaceOptions, type RaceRenderOptions } from "./raceRenderer";
// --- jdm-arena-games --- Bouncing Square Battle Royale and Capture the Flag
import { ArenaLayer, DEFAULT_ARENA_LABELS, type ArenaLabels, type ArenaRenderOptions } from "./arenaRenderer";
import { HUD_BAND } from "@/lib/physics/modes/arenaGames"; // --- viral-bot --- (the captions keep below the arena's scoreboard band)
// --- jdm-rhythm-runner --- the Beat Runner (course, square, progress) and Paddle Keep-Up (field, platform, score)
import { DEFAULT_JDM_RHYTHM_LABELS, PADDLE_DATA_KEYS, PaddleLayer, RUNNER_DATA_KEYS, RunnerLayer, writePaddleDataset, writeRunnerDataset, type JdmRhythmLabels, type JdmRhythmRenderOptions } from "./jdmRhythmRenderer";
// --- split-screen --- 2 or 4 arenas: every arena drawn by its own offline instance of this canvas, composed by the wrapper
import { withSplitScreen, type SplitScreenCanvasOptions } from "./splitScreenCanvas";
// --- gerald-vortex --- the Sound Vortex: funnel, whirlpool, sound rings, hole, splashes and the counter
import { DEFAULT_VORTEX_LABELS, VORTEX_DATA_KEYS, VortexLayer, writeVortexDataset, type VortexLabels, type VortexRenderOptions } from "./vortexRenderer";
import { funnelExtentPx } from "./funnelRenderer"; // --- funnel-spin --- (the live loop HUD keeps clear of the funnel)
// --- gerald-journey --- the Journey: the stages in view, the banner, the mini-map, the clock and score
import { DEFAULT_JOURNEY_LABELS, JOURNEY_DATA_KEYS, JourneyLayer, writeJourneyDataset, type JourneyLabels, type JourneyRenderOptions } from "./journeyRenderer";
// --- gerald-bullseye --- Bullseye: the target, the launcher, bumper rings, score popups, the HUD and BULLSEYE!
import { BULLSEYE_DATA_KEYS, BullseyeDataset, BullseyeHouseNotes, BullseyeLayer, DEFAULT_BULLSEYE_LABELS, bullseyeCardShown, bullseyeHouseBall, bullseyeHouseCounter, bullseyeHouseVerdict, drawBullseyeHouse, type BullseyeLabels, type BullseyeRenderOptions } from "./bullseyeRenderer";
// --- merge-ring --- Merge Ring: the rainbow rim, the tier bodies and emblems, the halos, the ladder, the caption and the HUD
import { DEFAULT_MERGE_RING_LABELS, MERGE_RING_DATA_KEYS, MergeRingDataset, MergeRingLayer, trailStrokeUnderBody, trailUnderBody, type MergeRingLabels, type MergeRingRenderOptions } from "./mergeRingRenderer";
import { plainTransform } from "./mergeRingGlow";
import { FINAL_BANNER_DELAY_MS } from "@/lib/physics/modes/mergeRing"; // --- merge-ring-staged ---
// --- spiral-glass --- Spiral Glass: the glass tiles, the rainbow line, the shards, the pops, the badge, the caption and the HUD
import { DEFAULT_SPIRAL_GLASS_LABELS, SPIRAL_GLASS_DATA_KEYS, SpiralGlassDataset, SpiralGlassLayer, clearedSeconds, spiralGlassHouseBall, spiralHouseView, type SpiralGlassLabels, type SpiralGlassRenderOptions } from "./spiralGlassRenderer";
// --- song-ring --- Song Ring: the note tiles, the wall, the hub, the playhead, the sparks, the count and the end banner
import { DEFAULT_SONG_RING_LABELS, SONG_RING_DATA_KEYS, SongRingDataset, SongRingLayer, completeSeconds, type SongRingLabels, type SongRingRenderOptions } from "./songRingRenderer";
import { DEFAULT_SAND_PLATE_LABELS, SAND_PLATE_DATA_KEYS, SandPlateDataset, SandPlateLayer, sandPlateBannerShows, type SandPlateLabels } from "./sandPlateRenderer"; // --- sand-plate ---
// --- blueprint --- Mode Lab: a Blueprint's arena, tiles, obstacles, ball labels, HUD and end banner
import { blueprintHouseColor } from "./blueprintHouseRenderer"; // --- plate-redesign ---
import { BLUEPRINT_DATA_KEYS, BlueprintDataset, BlueprintLayer, DEFAULT_BLUEPRINT_LABELS, type BlueprintLabels, type BlueprintRenderOptions } from "./blueprintRenderer";
// --- beat-drop --- Beat Drop: the dark scene, the obstructions, the ball's squash and trail, the landing effects and the HUD
import { BEAT_DROP_DATA_KEYS, BeatDropLayer, DEFAULT_BEAT_DROP_LABELS, writeBeatDropDataset, type BeatDropLabels, type BeatDropRenderOptions } from "./beatDropRenderer";
import { BOUNCE_MATH_DATA_KEYS, BounceMathLayer, DEFAULT_BOUNCE_MATH_LABELS, writeBounceMathDataset, type BounceMathHudLabels } from "./bounceMathRenderer"; // --- bounce-math ---
import type { VideoBackgroundLayer } from "./videoBeatsRenderer"; // --- video-beats ---
// --- odd-territory --- Territory: the tile map (offscreen, repainted where tiles flip), pops, blasts, whirls, bodies, the HUD band and the banner
import { DEFAULT_TERRITORY_LABELS, TERRITORY_DATA_KEYS, TerritoryLayer, writeTerritoryDataset, type TerritoryLabels, type TerritoryRenderOptions } from "./territoryRenderer";
// --- unlimited --- No limits: levels of detail, the crowd, the real-time / ARENA FULL badges and the frame budget
import { DEFAULT_UNLIMITED_LABELS, UnlimitedLayer, ateSizeLabel, cappedEffects, lodOf, writeSlowMotionDataset, writeUnlimitedDataset, type UnlimitedLabels } from "./unlimitedRenderer";
import { FrameBudget } from "@/lib/simulation/frameBudget";
import { OfflineRealTime, RealTimeClock, STEP_MS as REAL_TIME_STEP_MS, realWallMs, type RealTimeInput, type RealTimeStepper } from "@/lib/simulation/realTime"; // --- slow-motion --- (the live loop with the switch off; offline, the frames that pay their own time)
import { EXTRA_BALL_COLORS } from "@/lib/physics/ballStats";
// --- uncap-all --- the speed readout (the fastest ball, short numbers) and Numbers overflowed
import { DEFAULT_UNCAP_LABELS, drawUncapHud, fastestSpeed, showUncap, uncapLines, writeUncapDataset, type UncapInfo, type UncapLabels } from "./uncapRenderer";
import { ringDrawStride, ringDrawn } from "./ringLod"; // --- review fix (recording-export) --- rings past the slider drawn at about one per pixel
// --- odd-maze --- the Maze: the field, the painted trail, the glowing walls, the fog, the halos, the badge, the HUD and the banner
import { DEFAULT_MAZE_LABELS, MAZE_DATA_KEYS, MazeLayer, writeMazeDataset, type MazeLabels, type MazeRenderOptions } from "./mazeRenderer";
// --- gerald-conveyor --- the Conveyor Belt: the belts, the hatch, the loading tube, the bowl, the bins, the frost and the counter
import { DropHouseNotes, dropBannerAt, dropHouseBallColor, drawDropFinale, drawDropHouse, drawDropHouseFinale, drawDropLit } from "./dropRenderer"; // --- drop-lights --- Ball Drop's lit pegs, its finale's rings and its banner's place
import { CONVEYOR_DATA_KEYS, ConveyorDataset, ConveyorLayer, DEFAULT_CONVEYOR_LABELS, conveyorBanner, conveyorBannerAt, conveyorBannerShown, conveyorHouseCounter, CONVEYOR_HOUSE_TAILS, type ConveyorLabels, type ConveyorRenderOptions } from "./conveyorRenderer";
// --- orb-grid --- Bouncing Orbs: the perspective field (floor, shadows, sprites back to front), the HUD line and the data-og-* writer
import { DEFAULT_ORB_GRID_LABELS, ORB_GRID_DATA_KEYS, OrbGridDataset, OrbGridLayer, orbBannerHeight, orbCountdownMs, orbGridBanner, orbInPhaseShown, type OrbGridLabels } from "./orbGridRenderer";
// --- orb-rhythm --- the frame's own simulation time (the orbs are analytic in time: drawn between the engine's steps) and the refresh it may draw at
import { orbRenderTimeMs } from "@/lib/physics/modes/orbRhythm";
import { OrbFrameCost } from "./orbRhythmRenderer";
// --- fight-league --- Fight League: the arena, the fighters with their weapons, the projectiles and effects, the HUD and the banner
import { DEFAULT_FIGHT_LEAGUE_LABELS, FIGHT_LEAGUE_DATA_KEYS, FightLeagueDataset, FightLeagueLayer, type FightLeagueLabels, type FightLeagueRenderOptions } from "./fightLeagueRenderer";
// --- fl-overhaul --- (Stage 3) the fonts the fast export waits for, the page's reduced motion
import { flFontsLoaded } from "./fightLeague/text";
// --- plate-redesign --- the house look (lib/clipLook.ts), the clip's type and its loader (clipType.ts) and the head block
import { HOUSE_COLORS, houseBallColor, houseRunColors, linkBaseColors, type RunBase, type RunColors } from "@/lib/houseColors"; // --- plate-redesign ---
import { CLIP, clipAlpha, clipHair, clipInk, clipLine, clipWaiting, emptyClipPath, houseLookDraws, isHouseLook, noteClipPath } from "@/lib/clipLook";
import { capitalFirst, clipFont, clipFontsLoaded, clipFontsReady, textFont, verdictWords } from "./clipType";
import { shrinkHud, shrinkStage, unshrunkX } from "./shrinkStage"; // --- plate-redesign ---
import { StageLayer } from "./stageLayer"; // --- plate-redesign ---
import { beginHead, counterOfText, drawHead, emptyHead, endHead, handCounter, handHook, handVerdict, headOpen, headPlace, headPreview, headStage, publishHead, type HeadCounter, type HeadFrame, type HeadStage } from "@/lib/recording/headBlock";
import { DEFAULT_HOUSE_WORDS, houseCount, houseCountRoom, houseSeconds, type HouseWords } from "./houseEvents"; // --- plate-redesign --- (the loop and pattern modes' countdown to the pattern closing; the music and the loop modes' own labels and verdicts)
import { HOUSE_HIT_RING, HouseBreakLog, beginHouse, drawHouseHits, drawHousePath, endHouse, houseMatchColor, houseMatchGone, houseMatchSpan, houseRingReach, houseRingsStruck, houseShatterColor, houseSwarmTailFrom, isHouseRingMode } from "./ringHouseRenderer"; // --- plate-redesign --- (the ring family in the house look)
import { closeHouseView, houseFieldView, houseRingsView, openHouseView } from "./houseView"; // --- plate-redesign --- (where String Battle's ring and the Maze stand in the square)
import { houseSides } from "./sideHouse"; // --- plate-redesign --- (Square Battle Royale, String Battle, Territory and Land Claim in the house look)
import { paddleHouseRoom } from "./paddleHouseRenderer"; // --- plate-redesign --- (Paddle Keep-Up's frame: the launch ring stays inside it)
import { HOUSE_CROWD_TAILS, HOUSE_LAUNCH, HouseTail, drawHouseLaunch, drawHouseTail, houseEdgeRoom, houseSeamStart, houseStartWeight, houseTailFrom, houseTailReach, setHouseEdge } from "./houseFeed"; // --- plate-redesign --- (the feed's strength: the start, the tail, the launch)
import { flClipWinnerName } from "@/lib/physics/modes/fightLeagueClip"; // --- fl-overhaul --- (Stage 6) Make a clip's answer
import { prefersReducedMotion } from "@/lib/reducedMotion";
// --- end fl-overhaul ---
// --- land-claim --- Land Claim: the arena's blocks (offscreen, repainted where columns change), pops, flying blocks, badges, the HUD band and the verdict
import { DEFAULT_LAND_CLAIM_LABELS, LAND_CLAIM_DATA_KEYS, LandClaimLayer, landClaimVerdictShows, writeLandClaimDataset, type LandClaimLabels, type LandClaimRenderOptions } from "./landClaimRenderer"; // (--- verdict-plate --- landClaimVerdictShows)
import { DEFAULT_STRING_CIRCLE_LABELS, STRING_CIRCLE_DATA_KEYS, StringCircleLayer, writeStringCircleDataset, type StringCircleLabels, type StringCircleRenderOptions } from "./stringCircleRenderer"; // --- string-circle ---
// --- watermark-everywhere --- the live watermark of a visitor without a Pro licence: the frame's last pass (lib/watermark/live.ts)
import { LiveHud, primeLiveWatermark, stampLiveFrame, type LiveFrame } from "@/lib/watermark/live";
import { noteBullseyePile, noteCollideHeap, noteCornerReadouts, noteEdgeText, noteFightLeagueCard, noteFlCardCaptions, noteHomeBand, noteHomeCounter, noteJourneyHud, notePendulumBar, noteRaceHud, noteRhythmBand, noteTitleBlock, type HudSquare, type HudView } from "./liveMarkHud";
import { GROW_DATA_KEYS, GrowLayer, growHouseTail, growMeterShare, growShowsShare, writeGrowDataset, type GrowLook } from "./growRenderer"; // --- loop-foundation ---
import { SWARM_DATA_KEYS, SwarmLayer, restingSwarm /* --- plate-redesign --- */, writeSwarmDataset } from "./multiplySwarmRenderer"; // --- multiply-race ---
import { COLOUR_SORT_DATA_KEYS, ColourSortLayer, colourSortHouseColor, writeColourSortDataset, type ColourSortRenderOptions } from "./colourSortRenderer"; // --- colour-sort ---
import { STAR_CHORDS_DATA_KEYS, StarChordsLayer, writeStarChordsDataset, type StarChordsRenderOptions } from "./starChordsRenderer"; // --- chord-stars ---
import { HOOPS_DATA_KEYS, HoopsLayer, hoopsExtentPx, hoopsHouseAllUp, hoopsHouseCounter, hoopsHouseInnerLast, hoopsHouseRate, hoopsRenderTimeMs, type HoopsRenderOptions } from "./hoopsRenderer"; // --- bead-hoops ---
import { writeChaosFanData } from "./chaosFanRenderer"; // --- chaos-fan ---
import { LOOP_HUD_MARGIN_MODES /* --- hud-room --- */, drawLoopHud, loopHudBands, loopHudCount, loopHudFrame, loopHudHouseLine /* --- plate-redesign --- */, loopHudHouseWords /* --- plate-redesign --- */, loopHudLiveLayout, loopHudStackShare, stackLoopHudBelow, houseHookWords /* --- plate-redesign --- */, type HouseHookSpec, type LoopHudSpec } from "@/lib/loop/hud"; // --- loop-foundation --- (--- low-findings-2 --- stacked under a mode's band)
import { RingTimerLine, ringRainbowColor, writeRingEscapeData, type RingEscapeLook } from "./ringEscapeRenderer"; // --- ring-escape ---
import { EndBannerLayer, accumulationBannerAt, endBannerMarkY, placeEndBanner } from "./endBanner"; // --- end-banner --- (--- mark-clear ---)
import { SHATTER_INSET, collapseDone, drawShatterDamage, drawShatterShards, ringFallStartMs, shatterBand } from "./shatterRenderer"; // --- shatter-demolition ---
import { drawAccumulationField, drawAccumulationTimerRing, drawClassicFloor, drawColorMatchHalo, drawColorMatchRing, drawCountdownRing, drawEndGhost, drawRingBurst, drawRingPips, type CountdownRingView } from "./ringModesRenderer"; // --- ring-looks --- (--- end-ghost --- review fix B2)
import { ringRunOut } from "@/lib/physics/ringEscape"; // --- end-banner --- (Classic's end card)

/** Strings drawn on the canvas (mode counters, "Escaped." etc.). Provided by the page so they are translated. */
export interface CanvasLabels {
  escaped: string;
  /** --- end-banner --- Classic's end card under ESCAPED!: "7 rings in 62.4 s". */
  ringsOut?: (rings: number, seconds: string) => string;
  /** --- plate-redesign --- The label over the house look's ring counter ("rings left"). */
  ringsLeft?: string;
  /** --- plate-redesign --- The house look's own labels and verdicts of the music and the loop modes (houseEvents.ts `HouseWords`). */
  houseWords?: HouseWords;
  /** --- plate-redesign --- The labels over the house look's other counters: Accumulation's frozen balls, Color Match's segments to go, Countdown's number to hit. */
  frozenLabel?: string;
  segmentsLeft?: string;
  hitNext?: string;
  /** --- plate-redesign --- Colour Sort in the house look: the label over its counter ("sorted") and its verdict ("Sorted."). */
  sortedLabel?: string;
  sortedVerdict?: string;
  /** --- plate-redesign --- The labels over the house look's counters of Grow (the share of the ring the ball fills) and Lines (its strings). */
  growShare?: string;
  stringsLabel?: string;
  /** --- plate-redesign --- Portal's count in the head block ("teleports") and Multipliers' ending there ("Home.", "of 255 clones"). */
  teleportsLabel?: string;
  homeVerdict?: string;
  homeOfClones?: (clones: number) => string;
  /** --- plate-redesign --- The labels over the house look's results, the number under them: Color Match's "segments cleared", Countdown's "hit in order". */
  segmentsClearedLabel?: (total: number) => string;
  hitInOrderLabel?: (total: number) => string;
  /** --- plate-redesign --- The page's language (a BCP 47 tag): the head block's sentence case and its numerals' decimal mark. */
  locale?: string;
  afterFrozenBalls: (n: number) => string;
  frozenCount: (n: number) => string;
  painted: (pct: number) => string;
  teleports: string;
  afterTeleports: (n: number) => string;
  /** --- portal-charges --- The teleports so far (the pill above the ring and the end card's line). */
  portalTeleports?: (n: number) => string;
  /** --- paint-full --- The full canvas' end card: its title and the time it took. */
  paintFull?: string;
  paintFullSub?: (seconds: string) => string;
  /** --- string-art --- Lines: the strings so far of the goal (the pill above the ring), and the finished art's end card. */
  linesCount?: (count: number, total: number) => string;
  linesDone?: string;
  linesDoneSub?: (n: number) => string;
  shattered: string;
  segmentsDestroyed: (broken: number, total: number) => string;
  segmentsShattered: string;
  matched: string;
  segmentsCleared: (total: number) => string;
  matchColour: string;
  complete: string;
  segmentsHitInOrder: (total: number) => string;
  ballsLabel: string;
  /** Ball Drop: every ball has come to rest. */
  settled: string;
  ballsAtRest: (n: number) => string;
  /** Bouncing Shapes: every countdown reached zero. */
  boxDone: string;
  boxCounted: (n: number) => string;
  /** --- plate-redesign --- The labels over the house look's counter and result: "bounces left" over 12, "bounces" with the countdown off, "corner hits" under the verdict. */
  boxLeft?: string;
  boxBounces?: string;
  boxCorners?: string;
  /** Pendulum Wave: the row is back in line after the last cycle. */
  pendulumDone: string;
  pendulumInLine: (n: number, cycles: number) => string;
  // --- jdm-polyrhythm ---
  /** Metronomes & Polyrhythms: every voice back in phase after the last cycle. */
  polyrhythmDone: string;
  polyrhythmAligned: (n: number, cycles: number) => string;
  /** --- phase-spiral --- The in-line meter under the disc ("in line 87%"; English without it). */
  polyrhythmInLine?: (pct: number) => string;
  /** --- brick-rebuild --- Brick Smash's counters under the box ("N bricks", "N balls"; English without them). */
  brickRebuild?: { bricks: (n: number) => string; balls: (n: number) => string; bricksLabel?: string /* --- plate-redesign --- (the label over the house look's counter: "bricks") */ };
  /** Picture Paint HUD hints: the schedule state and the beat the ball moves to. */
  paintOnSchedule: string;
  paintBehind: string;
  paintAhead: string;
  paintBeat: (bpm: number) => string;
  // --- jdm-collisions ---
  /** Collision Playground: the caption of the anti-collision switch. */
  collideAnti?: string;
  /** --- collide-pour --- The emptied jar's end card: its title and the orbs poured out. */
  collideEmpty?: string;
  collideEmptySub?: (n: number) => string;
  /** --- plate-redesign --- The labels over the house look's counter and result: "collisions", "orbs left", "orbs poured out". */
  collideCount?: string;
  collideLeft?: string;
  collideOut?: string;
  /** --- camera --- the badge over the escape replay. */
  replay?: string;
  // --- gerald-glass ---
  /** Glass Smash: the stage banner and markers ("STAGE 3"), the sign over the door, and the banner at the end. */
  glassStage?: (n: number) => string;
  glassHome?: string;
  glassHomeTitle?: string;
  glassHomeSub?: (panes: number, stages: number) => string;
  /** --- plate-redesign --- The label over the house look's counter: "panes smashed" over 12. */
  glassPanes?: string;
  // --- gerald-multipliers ---
  /** Stat words, RELEASE, HOME and SLOW-MO of the multipliers HUD, gates and orbs. */
  multipliers?: MultiplierLabels;
  /** A ball outgrew the arena (the run is over), with its size multiplier. */
  outgrew?: string;
  outgrewSub?: (size: string) => string;
  /** The multipliers board is done: "N Gerald made it home", with the clones made along the way. */
  madeItHome?: (n: number) => string;
  madeItHomeSub?: (clones: number) => string;
  /** --- review fix (modes-gerald-odd) --- "N lost" after the clones when balls got stuck for good (they are not hidden). */
  madeItHomeLost?: (lost: number) => string;
  // --- jdm-double-pendulum ---
  /** Double Pendulum: the banner at the end of the clip, with the plucks, the sparring hits or the seconds of chaos. */
  dpDone?: string;
  dpPlucks?: (n: number) => string;
  dpHits?: (n: number) => string;
  dpChaos?: (seconds: number) => string;
  // --- jdm-illusions ---
  /** Circle Illusion: the whitespace picture is revealed; the cycles a lines / rings run finished after. */
  illusionRevealed?: string;
  illusionCycles?: (n: number) => string;
  /** --- illusion-stage --- The staged build's end card: the balls made a circle, each on its straight line. */
  illusionCircle?: string;
  illusionCircleSub?: string;
  /** --- plate-redesign --- The house look's labels over the head block's numeral: the staged build's result, and the cycles of a lines / rings run. */
  illusionLinesLabel?: string;
  illusionCyclesLabel?: string;
  /** --- plate-redesign --- The hooks of the two types where nothing is hidden (the mode's own hook asks what is). */
  illusionHookRings?: string;
  illusionHookNested?: string;
  /** --- plate-redesign --- Wave Tank's labels over the head block's numeral: the section's gaps, or its point sources. */
  waveGaps?: string;
  waveSources?: string;
  // --- odd-string-battle ---
  /** String Battle: the HUD title and thread count, the warning badge, the winner banner. */
  stringBattle?: StringBattleLabels;
  /** --- string-battle-alive --- The FINAL DUEL banner. */
  stringDuel?: StringDuelLabels;
  // --- odd-power-layers ---
  /** Power Layers: the rule pills, the badges, the layers left and the freedom banner. */
  powerLayers?: PowerLayersLabels;
  // --- jdm-arena-games ---
  /** Battle Royale / Capture the Flag: KO, winner, draw, squares left, capture, time, the banner lines and the built-in names. */
  arena?: ArenaLabels;
  // --- jdm-rhythm-runner ---
  /** Beat Runner / Paddle Keep-Up: LEVEL COMPLETE!, the attempt counter, the tempo badge, score, MISS! and GAME OVER. */
  jdmRhythm?: JdmRhythmLabels;
  // --- gerald-vortex ---
  /** Sound Vortex: the HUD title, the swallowed / pew counter and the banner when every ball is gone. */
  vortex?: VortexLabels;
  // --- gerald-journey ---
  /** Journey: the stage banner ("Stage 2/5: Glass"), the stage names, the sign over the door, the finish banner and the score. */
  journey?: JourneyLabels;
  // --- gerald-bullseye ---
  /** Bullseye: the HUD title, the shot counter, the total, BULLSEYE!, MISS and the final banner. */
  bullseye?: BullseyeLabels;
  // --- merge-ring ---
  /** Merge Ring: the HUD title, the merge counter, the top tier, the tier names, the caption and the end banners. */
  mergeRing?: MergeRingLabels;
  // --- spiral-glass ---
  /** Spiral Glass: the HUD title, the tiles left, the badge, the caption and the end banners. */
  spiralGlass?: SpiralGlassLabels;
  // --- song-ring ---
  /** Song Ring: the count, the caption under it, the tunes' names and the end banners. */
  songRing?: SongRingLabels;
  // --- sand-plate ---
  /** Sand Plate: the end banner's title and its line. */
  sandPlate?: SandPlateLabels;
  // --- beat-machine-tunes ---
  /** Beat Machines: the line under a known tune's name on its end banner. */
  beatMachine?: BeatMachineLabels;
  // --- grow-fill-clip ---
  /** Grow: the fill that ends the run, FULL! and the time it took. */
  growFull?: string;
  growFullSub?: (seconds: string) => string;
  // --- multiply-race ---
  /** Multiply's race to the limit: the swarm's count as the banner's title, and the time it took from one ball. */
  swarmFull?: (count: number) => string;
  swarmFullSub?: (seconds: string) => string;
  // --- blueprint ---
  /** Mode Lab: ARENA FULL, the clock, the banner's subline, the team names and the catalog entries' own texts. */
  blueprint?: BlueprintLabels;
  // --- beat-drop ---
  /** Beat Drop: the HUD title, the tempo, the landing counter and the banner on the last landing. */
  beatDrop?: BeatDropLabels;
  // --- odd-territory ---
  /** Territory: VS, PICK A SIDE, the warning badge, the power names, the winner banner, DRAW and the share of the board. */
  territory?: TerritoryLabels;
  // --- bounce-math ---
  /** Bounce math: the words of the "Show values" badge (bounciness, speed, size, gravity, a rule's fire count). */
  bounceMath?: BounceMathHudLabels;
  // --- unlimited ---
  /** No limits: the ball count, "x0.4 real time" and ARENA FULL badges. */
  unlimited?: UnlimitedLabels;
  // --- uncap-all ---
  /** Uncapped everything: the speed readout and Numbers overflowed. */
  uncap?: UncapLabels;
  // --- odd-maze ---
  /** Maze: the HUD title, the badge, the distances, the places and the verdict banner with its caption. */
  maze?: MazeLabels;
  // --- gerald-conveyor ---
  /** Conveyor Belt: the HUD title, the counter ("Loaded 17 / Escaped 4"), the frozen count and the final banner. */
  conveyor?: ConveyorLabels;
  // --- orb-grid ---
  /** Bouncing Orbs: the HUD line ("1089 bouncing orbs") and the end banners. */
  orbGrid?: OrbGridLabels;
  // --- fight-league ---
  /** Fight League: VS, FIGHT!, KO!, the winner banner's words and the stat lines' abbreviations. */
  fightLeague?: FightLeagueLabels;
  // --- land-claim ---
  /** Land Claim: the title line, the counters and the verdict – "[name] WINS", the share of the land, DOMINATION / SUCH A CLOSE BATTLE as its tag (--- verdict-plate --- `claims` is no longer drawn). */
  landClaim?: LandClaimLabels;
  // --- string-circle ---
  /** The String Battle's circle style: the title line, the winner banner and its share of the rim, the standings strip's "+N". */
  stringCircle?: StringCircleLabels;
  // --- perfect-fit ---
  /** Perfect Fit: the box's "6 × 10", "one of 2,339 ways", the Tetris counter and a clear's banner ("four lines"). */
  perfectFit?: PerfectFitLabels;
}

export interface CanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  /**
   * The page records (or stopped): the canvas leaves the Top / Bottom Text to the recorder and, from now on, runs the
   * captions' countdown and progress bar on the clip's clock. `exportSize` is the export frame the recorder draws its
   * copy of the texts into (the captions keep clear of them).
   */
  setRecording: (recording: boolean, exportSize?: { width: number; height: number }) => void;
  setAudioIntensity: (v: number) => void;
  /** Song slicer position (0–1) for the HUD progress bar; null hides the bar. */
  setSongProgress: (v: number | null) => void;
  fpsRef: React.RefObject<number>;
  /** --- gerald-faces --- A wall broke (a "gap" sound event): the ball characters look shocked. */
  noteWallBreak: () => void;
  // --- themes: the recorder paints each exported frame's background through this (gradient / picture, seamless letterbox bars)
  paintRecordingBackground: (ctx: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop) => void;
  // --- end themes
  /** --- camera --- True while the escape replay is about to play or playing: the page holds the end screen (and a recording) back. */
  holdsEndScreen: () => boolean;
  /**
   * --- review fix (modes-gerald-odd) --- Real ms the camera's slow motion has added to the run so far (the split screen: the most of
   * any arena). A recording measures its clip on the run's pace: it is extended by what this grows while it records.
   */
  getSlowLagMs: () => number;
  /**
   * --- hud-room --- How much of the exported square the picture takes (a share of its side, about its centre; 1: all of it), as the
   * frame before a recording showed it: a square or landscape export lays the loop HUD's lines around the picture (`loopHudRoom()`
   * in lib/loop/hud.ts).
   */
  loopHudPicture?: () => number;
  /** --- review fix (performance) --- Frames drawn so far (the recorder copies each drawn frame once, not every animation frame). */
  framesDrawn: () => number;
  /**
   * --- low-findings --- Holds the run at the frame it shows (no physics steps; the canvas keeps drawing it) while `on`: a
   * whole-loop recording restarts the run on its seam and holds it there until the recorder has copied that frame, so the
   * clip starts on the seam it ends on.
   */
  holdRun?: (on: boolean) => void;
  /**
   * --- low-findings --- The page recorder's tap (null: none): called with every frame just before the live watermark pass,
   * with the HUD the frame reported – the recorder copies the frame without the live mark and stamps the video's own at export
   * resolution (lib/recording/recorder.ts `registerSourceTap`).
   */
  setRecordingTap?: (tap: ((hud: LiveHud | null) => void) | null) => void;
  /**
   * --- plate-redesign --- Called as a recording is about to start: the house look's preview of the head block (a strip of
   * the stage above a picture drawn smaller, or the block over the picture) stays off the next frames, and the answer says
   * whether the frame on the canvas carried it. The recorder copies the canvas as it stands for its first frame, so the page
   * waits for one drawn frame when it did.
   */
  prepareRecording?: () => boolean;
  /**
   * --- plate-redesign --- The world x under a pointer at `x` (world px of the visible canvas), where the house look's live
   * stage draws its picture smaller under the head block's strip: what is steered by hand follows the picture as it is seen.
   */
  pictureX?: (x: number) => number;
  /**
   * --- run-verdict --- (round four M3.3) The title of the verdict the canvas drew ("BLUE STAYS IN", "RED WINS!"), "" for none:
   * Mode Lab's end banner, a mode's end banner (the last of the stack) or the verdict plate a mode draws itself (the arenas' winner
   * card, LEVEL COMPLETE!, GAME OVER, the paddle's win card, Land Claim's verdict, the maze's winner). The title alone: the line
   * under it says when the verdict came, not the run's length. Kept while the run is over, gone once a run plays without one. The
   * page's run-status region says it after the run's length (Simulator.tsx runStatusWords). Absent: a split-screen race.
   */
  getVerdict?: () => string;
}

export interface CanvasProps {
  physicsEngine: PhysicsEngine;
  audioIntensity?: number;
  showTrails: boolean;
  showGlow: boolean;
  showWallGlow: boolean;
  isPaused: boolean;
  isStarted?: boolean;
  backgroundColor?: string;
  circleColor?: string;
  wallThickness?: number;
  watermarkText?: string;
  rainbowWalls?: boolean;
  rainbowWallMode?: RainbowWallMode;
  rainbowBall?: boolean;
  lineColor?: string;
  rainbowLines?: boolean;
  ballImage?: string | null;
  ballEmoji?: string | null;
  topText?: string;
  bottomText?: string;
  textSize?: number;
  /** --- edge-text-fit --- The clip's frame width as a multiple of its exported square (1 in 9:16 and 1:1, 16/9 in landscape): the live Top / Bottom Text fits it, as the clip's does. */
  textFrame?: number;
  trailThickness?: number;
  reactiveBackground?: boolean;
  colorTrail?: boolean;
  simSpeed?: number;
  cameraFollow?: boolean;
  labels?: CanvasLabels;
  /** Picture Paint: data: URL of the picture the Paint mode reveals (null = the classic rainbow trail). */
  paintPicture?: string | null;
  /** Opacity of the greyscale ghost of the unrevealed picture. */
  paintGhost?: number;
  // --- templates --- (AI studio step 4b) the modes' own overlays (the settings `journeyHud` and `sgHud`): drawn unless false. Draw-only:
  // the engine never sees them, so the run is the same either way
  /** Journey: the stage banners, the stage names at the wall, the mini-map, the clock and score, and the HOME! card. */
  journeyHud?: boolean;
  /** Spiral Glass: the title and the tiles left, the progress ring and the question over the spiral (GLASS CLEARED stays). */
  sgHud?: boolean;
  // --- gerald-faces ---
  /** Ball characters: face, name label and squash (null = none); see lib/character and faceRenderer.ts. */
  character?: CharacterRenderOptions | null;
  /** Called when a cat face chirps (an ouch, a breaking wall, an escape); the page plays it through the ToneGenerator. */
  onCharacterChirp?: (kind: ChirpKind) => void;
  // --- themes (lib/themes.ts, themeRenderer.ts): the background is `backgroundColor` for "solid"; gradients run top → bottom
  backgroundType?: BackgroundType;
  backgroundColors?: readonly string[];
  /** 0–1: darkening of the background picture. */
  backgroundDim?: number;
  /** data: URL of the uploaded background picture (cover-fitted; null = none). */
  backgroundImage?: string | null;
  /** Two colours the colour trail cycles between instead of the rainbow (empty = rainbow). */
  trailColors?: readonly string[];
  /**
   * --- plate-redesign --- The run's theme id (settings `themeId`; "" or missing: none). The canvas asks one thing of it:
   * whether the run is in the house look (lib/clipLook.ts `isHouseLook()`): flat shapes, the two line weights and the
   * head block. Every colour stays the settings' own.
   */
  themeId?: string;
  // --- end themes
  // --- teams --- team colours, emoji and names on the balls, the scoreboard and the winner banner (null = no roster); see teamsRenderer.ts
  teams?: CanvasTeamOptions | null;
  /** --- camera --- Cinematic camera: zoom, shake, slow motion on near misses, escape replay (all off by default). */
  camera?: CameraSettings;
  // --- obstacle-editor ---
  /** The obstacles can be edited on the canvas (the run is not going and a layout is in play): drag to move, Backspace to delete. */
  obstacleEditing?: boolean;
  /** A drag (on release) or a delete on the canvas changed the obstacle list. */
  onObstaclesChange?: (obstacles: EditorObstacle[]) => void;
  /**
   * --- review fix (modes-rhythm) --- The world changed after its first measurement (the engine already has the new one) –
   * --- world --- the frame's shape changed (square ↔ 16:9), a window resize only rescales the drawing: a seed found in the
   * old world may play out differently now, so the page drops it. Never called offline.
   */
  onSizeChange?: (width: number, height: number) => void;
  /** --- captions --- Animated captions drawn in the exported square on the simulation clock (null = none); see captionsRenderer.ts. */
  captions?: CanvasCaptionOptions | null;
  /** --- jdm-illusions --- Wobbly Walls, 0–1: circular walls deform with a travelling wave where a ball hits them (0 = perfect circles). */
  wallWobble?: number;
  // --- fast-render ---
  /** The page's fast-export host: while it has a job, a second, hidden instance of this canvas renders it (fastRenderCanvas.tsx). */
  fastRender?: FastRenderHost | null;
  /**
   * Offline mode – that hidden instance: no animation loop (the export calls the draw routine once per frame), the export's
   * clock instead of the wall clock, the world drawn at the export's scale, recording from the first frame (lib/recording/fastRender.ts).
   */
  offline?: OfflineCanvasDriver | null;
  // --- end fast-render ---
  /** --- jdm-race --- The race's names, colours and emoji (Teams roster), overlays and cup (null outside the race). */
  race?: CanvasRaceOptions | null;
  /** --- video-beats --- The imported video, drawn dimmed behind the arena on the simulation clock (null = none). */
  videoBackground?: VideoBackgroundLayer | null;
  /** --- split-screen --- A split-screen race: its engines, layout and labels (null / one engine = this canvas alone); see splitScreenCanvas.tsx. */
  splitScreen?: SplitScreenCanvasOptions | null;
  /** --- plate-redesign --- The layer over the stage's frame, where the page has one: the bars' ground, and the clip's head block in the bar (stageLayer.ts). */
  stageLayer?: React.RefObject<HTMLCanvasElement | null>;
  // --- orb-grid ---
  /**
   * The arenas drawn into one frame (a split-screen arena's canvas gets their count): Bouncing Orbs picks its quality level for
   * all of their orbs together – four arenas of 1089 orbs draw like 4356 (the lean version of split screen).
   */
  orbArenas?: number;
  // --- end orb-grid ---
  // --- loop-foundation ---
  /** Grow's fill-and-loop look: colour by size along a ramp, contact markers (null = the classic look); see growRenderer.ts. */
  growLook?: GrowLook | null;
  /** The loop HUD's words (null = off): previewed around the ring live; the recorder draws it into every export frame. */
  loopHud?: LoopHudSpec | null;
  /** --- plate-redesign --- The house look's question while the loop HUD is off (null: none); no other look draws it. */
  houseHook?: HouseHookSpec | null;
  // --- end loop-foundation ---
  /** --- ring-escape --- Classic's Ring Escape look: the rainbow by ring and the time-in-ring line (null outside Classic); see ringEscapeRenderer.ts. */
  ringEscape?: RingEscapeLook | null;
  /**
   * --- canvas-label --- The stage's name for a screen reader (the page gives the mode's name and its one-liner): the visible
   * canvas is an image with this label. Empty or absent: no role and no label. Never on an offline canvas (the fast export's
   * hidden instance, a race's arenas), which nobody meets; a race's own stage takes it (splitScreenCanvas.tsx).
   */
  stageLabel?: string;
}

/** --- low-findings-2 --- The outermost ring's radius (the rings may run inner to outer, as Classic's do); undefined without rings. */
function outerWallRadius(walls: readonly { radius: number }[]): number | undefined {
  let outer: number | undefined;
  for (let i = 0; i < walls.length; i++) if (outer === undefined || walls[i].radius > outer) outer = walls[i].radius;
  return outer;
}

const NO_TRAIL_COLORS: readonly string[] = []; // --- themes
const NO_ROSTER: readonly TeamEntry[] = []; // --- odd-string-battle ---

const DEFAULT_LABELS: CanvasLabels = {
  escaped: "Escaped.",
  ringsLeft: "rings left", // --- plate-redesign ---
  frozenLabel: "frozen", // --- plate-redesign ---
  segmentsLeft: "segments left",
  hitNext: "next number",
  sortedLabel: "sorted",
  sortedVerdict: "Sorted.",
  growShare: "filled",
  stringsLabel: "strings",
  teleportsLabel: "teleports",
  homeVerdict: "Home.",
  homeOfClones: (clones) => `of ${clones} clone${clones !== 1 ? "s" : ""}`,
  segmentsClearedLabel: (total) => (total === 1 ? "segment cleared" : "segments cleared"),
  hitInOrderLabel: (total) => (total === 1 ? "hit" : "hit in order"),
  ringsOut: (rings, seconds) => `${rings} ring${rings !== 1 ? "s" : ""} in ${seconds}s`, // --- end-banner --- (Lane E, E5: "36.7s", as the page's English line, not "62.5 s")
  afterFrozenBalls: (n) => `After ${n} frozen ball${n !== 1 ? "s" : ""}`,
  frozenCount: (n) => `Frozen: ${n}`,
  painted: (pct) => `${pct}% painted`,
  teleports: "teleports",
  afterTeleports: (n) => `After ${n} teleport${n !== 1 ? "s" : ""}`,
  portalTeleports: (n) => `Teleports: ${n}`, // --- portal-charges ---
  paintFull: "Full canvas.", // --- paint-full ---
  paintFullSub: (seconds) => `100% painted in ${seconds}s`,
  linesCount: (count, total) => `Strings ${count}/${total}`, // --- string-art ---
  linesDone: "String art.",
  linesDoneSub: (n) => `${n} strings, one ball`,
  shattered: "Shattered.",
  segmentsDestroyed: (b, t) => `${b}/${t} segments destroyed`,
  segmentsShattered: "segments shattered",
  matched: "Matched.",
  segmentsCleared: (t) => `All ${t} segments cleared`,
  matchColour: "Match colour:",
  complete: "Complete.",
  segmentsHitInOrder: (t) => `All ${t} hit in order`, // (--- plate-redesign --- short: the head block's result line is its number and a few words)
  ballsLabel: "balls",
  settled: "Settled.",
  ballsAtRest: (n) => `All ${n} balls at rest`,
  boxDone: "Counted down.",
  boxCounted: (n) => `All ${n} shape${n !== 1 ? "s" : ""} reached zero`,
  boxLeft: "bounces left", // --- plate-redesign ---
  boxBounces: "bounces",
  boxCorners: "corner hits",
  pendulumDone: "In line.",
  pendulumInLine: (n, c) => `All ${n} pendulums back in phase after ${c} cycle${c !== 1 ? "s" : ""}`,
  polyrhythmDone: "In phase.", // --- jdm-polyrhythm ---
  polyrhythmAligned: (n, c) => `All ${n} voices back in phase after ${c} cycle${c !== 1 ? "s" : ""}`,
  paintOnSchedule: "on schedule",
  paintBehind: "behind schedule",
  paintAhead: "ahead of schedule",
  paintBeat: (bpm) => `${bpm} BPM`,
  // --- jdm-collisions ---
  collideAnti: "Anti-collision",
  collideEmpty: "Empty.", // --- collide-pour ---
  collideEmptySub: (n) => `All ${n} orbs poured out`,
  collideCount: "collisions", // --- plate-redesign ---
  collideLeft: "orbs left",
  collideOut: "orbs poured out",
  replay: "REPLAY", // --- camera ---
  // --- gerald-glass ---
  glassStage: (n) => `Stage ${n}`,
  glassHome: "Home",
  glassHomeTitle: "Home.",
  glassHomeSub: (panes, stages) => `${panes} panes smashed in ${stages} stage${stages !== 1 ? "s" : ""}`,
  glassPanes: "panes smashed", // --- plate-redesign ---
  // --- gerald-multipliers ---
  multipliers: DEFAULT_MULTIPLIER_LABELS,
  outgrew: "Outgrew the arena.",
  outgrewSub: (size) => `SIZE ${size}`,
  madeItHome: (n) => `${n} Gerald made it home`,
  madeItHomeSub: (clones) => `${clones} clone${clones === 1 ? "" : "s"} along the way`, // (Lane E, E5: "1 clone", as the page's plural)
  madeItHomeLost: (lost) => `${lost} lost`,
  // --- jdm-double-pendulum ---
  dpDone: "Time.",
  dpPlucks: (n) => `${n} string${n === 1 ? "" : "s"} plucked`,
  dpHits: (n) => `${n} hit${n === 1 ? "" : "s"}`,
  dpChaos: (seconds) => `${seconds}s of chaos`,
  // --- jdm-illusions ---
  illusionRevealed: "Revealed.", // --- plate-redesign --- (sentence case in every look: the build's decision 16)
  illusionCycles: (n) => `After ${n} cycle${n !== 1 ? "s" : ""}`,
  illusionCircle: "It was a circle.", // --- illusion-stage ---
  illusionCircleSub: "Every ball only moved in a straight line",
  illusionLinesLabel: "straight lines", // --- plate-redesign ---
  illusionCyclesLabel: "cycles",
  illusionHookRings: "When are they back in line?",
  illusionHookNested: "Circles trapped in circles",
  waveGaps: "gaps", // --- plate-redesign ---
  waveSources: "sources",
  powerLayers: DEFAULT_POWER_LAYERS_LABELS, // --- odd-power-layers ---
  vortex: DEFAULT_VORTEX_LABELS, // --- gerald-vortex ---
  journey: DEFAULT_JOURNEY_LABELS, // --- gerald-journey ---
  bullseye: DEFAULT_BULLSEYE_LABELS, // --- gerald-bullseye ---
  mergeRing: DEFAULT_MERGE_RING_LABELS, // --- merge-ring ---
  spiralGlass: DEFAULT_SPIRAL_GLASS_LABELS, // --- spiral-glass ---
  songRing: DEFAULT_SONG_RING_LABELS, // --- song-ring ---
  sandPlate: DEFAULT_SAND_PLATE_LABELS, // --- sand-plate ---
  beatMachine: DEFAULT_BEAT_MACHINE_LABELS, // --- beat-machine-tunes ---
  growFull: "Full.", // --- grow-fill-clip ---
  growFullSub: (seconds) => `Filled the ring in ${seconds}s`,
  swarmFull: (count) => `${count} ball${count !== 1 ? "s" : ""}`, // --- multiply-race --- (--- plate-redesign --- sentence case, as the page's line)
  swarmFullSub: (seconds) => `From one ball in ${seconds}s`,
  blueprint: DEFAULT_BLUEPRINT_LABELS, // --- blueprint ---
  beatDrop: DEFAULT_BEAT_DROP_LABELS, // --- beat-drop ---
  unlimited: DEFAULT_UNLIMITED_LABELS, // --- unlimited ---
  uncap: DEFAULT_UNCAP_LABELS, // --- uncap-all ---
  maze: DEFAULT_MAZE_LABELS, // --- odd-maze ---
  conveyor: DEFAULT_CONVEYOR_LABELS, // --- gerald-conveyor ---
  orbGrid: DEFAULT_ORB_GRID_LABELS, // --- orb-grid ---
  fightLeague: DEFAULT_FIGHT_LEAGUE_LABELS, // --- fight-league ---
};

const TWO_PI = Math.PI * 2;
const GLOW_LAYERS = [
  { widthMult: 5, alphaMult: 0.06 },
  { widthMult: 2.5, alphaMult: 0.18 },
  { widthMult: 1, alphaMult: 0.65 },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  if (h.length === 3) return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16) };
  if (h.length === 6) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  return { r: 6, g: 182, b: 212 };
}

/** --- plate-redesign --- How long the head block's preview stays off the stage for a recording about to start (prepareRecording()). */
const HEAD_OFF_MS = 2000;

/**
 * The canvas renderer. It runs its own requestAnimationFrame loop, advances the physics
 * engine (respecting pause and playback speed) and draws walls, mode overlays, balls,
 * trails, glow, particles, HUD text and overlays. Visual props are mirrored into a ref so
 * the loop never has to restart when they change.
 */
// --- plate-redesign --- the background a frame is drawn on, with its trail colours, and the colours of a run in the house look
interface ThemeLookNow {
  backgroundType: BackgroundType;
  backgroundColors: readonly string[];
  backgroundDim: number;
  trailColors: readonly string[];
}

/** The settings' colours of a run (`run`), its mode's link base and what the clip is drawn with (`colors`, the same object when nothing changes), kept for the props they were read from. */
interface HouseRun {
  own: object;
  look: ThemeLookNow;
  mode: string | null | undefined;
  run: RunColors;
  base: RunBase | null;
  colors: RunColors;
  themeLook: ThemeLookNow;
}

type OwnColors = Pick<RunColors, "circleColor" | "rainbowWalls" | "lineColor" | "rainbowLines">;

/**
 * The colours of a run in the house look: the settings', and the look's own wherever nobody chose one (a link that names the
 * theme and nothing else holds the link base's: lib/houseColors.ts). Kept in `memo` until a prop changes.
 */
function houseRunOf(memo: { current: HouseRun | null }, mode: string | null | undefined, own: OwnColors, look: ThemeLookNow): HouseRun {
  const kept = memo.current;
  if (kept && kept.own === own && kept.look === look && kept.mode === mode) return kept;
  const run: RunColors = { circleColor: own.circleColor, rainbowWalls: own.rainbowWalls, lineColor: own.lineColor, rainbowLines: own.rainbowLines, backgroundType: look.backgroundType, backgroundColors: look.backgroundColors, trailColors: look.trailColors };
  const base = linkBaseColors(mode);
  const colors = base ? houseRunColors(run, base) : run;
  const themeLook = colors === run ? look : { ...look, backgroundType: colors.backgroundType, backgroundColors: colors.backgroundColors, trailColors: colors.trailColors };
  return (memo.current = { own, look, mode, run, base, colors, themeLook });
}

/** The background and the trail colours a frame is drawn with: the settings', and in the house look `houseRunOf()`'s. */
function themeLookOf(house: boolean, mode: string | null | undefined, memo: { current: HouseRun | null }, own: OwnColors, look: ThemeLookNow): ThemeLookNow {
  if (!house || !houseLookDraws(mode)) return look;
  return houseRunOf(memo, mode, own, look).themeLook;
}

const Canvas = forwardRef<CanvasHandle, CanvasProps>(function Canvas(
  {
    physicsEngine,
    audioIntensity = 0,
    showTrails,
    showGlow,
    showWallGlow,
    isPaused,
    isStarted = false,
    backgroundColor = "#0a0a0a",
    circleColor = "#06b6d4",
    wallThickness = 2,
    watermarkText = "",
    rainbowWalls = false,
    rainbowWallMode = "pulse",
    rainbowBall = false,
    lineColor = "#ffffff",
    rainbowLines = false,
    ballImage = null,
    ballEmoji = null,
    topText = "",
    bottomText = "",
    textSize = 1,
    textFrame = 1,
    trailThickness = 0.8,
    reactiveBackground = false,
    colorTrail = false,
    simSpeed = 1,
    cameraFollow = false,
    labels,
    paintPicture = null,
    paintGhost = 0.12,
    journeyHud = true, // --- templates --- (AI studio step 4b)
    sgHud = true, // --- templates --- (AI studio step 4b)
    character = null,
    onCharacterChirp,
    // --- themes
    backgroundType = "solid",
    backgroundColors = DEFAULT_BACKGROUND_COLORS,
    backgroundDim = 0.35,
    backgroundImage = null,
    trailColors = NO_TRAIL_COLORS,
    themeId = "", // --- plate-redesign ---
    // --- end themes
    teams = null, // --- teams ---
    camera = DEFAULT_CAMERA_SETTINGS, // --- camera ---
    obstacleEditing = false, // --- obstacle-editor ---
    onObstaclesChange,
    onSizeChange, // --- review fix (modes-rhythm) ---
    captions = null, // --- captions ---
    wallWobble = 0, // --- jdm-illusions ---
    offline = null, // --- fast-render ---
    fastRender = null, // --- fast-render ---
    race = null, // --- jdm-race ---
    videoBackground = null, // --- video-beats ---
    orbArenas = 1, // --- orb-grid ---
    growLook = null, // --- loop-foundation ---
    loopHud = null, // --- loop-foundation ---
    houseHook = null, // --- plate-redesign ---
    ringEscape = null, // --- ring-escape ---
    stageLabel = "", // --- canvas-label ---
    stageLayer, // --- plate-redesign ---
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const lastTimeRef = useRef(0); // (--- plate-redesign --- on the frames' own clock, performance.now(): set where the loop starts)
  const elapsedRef = useRef(0);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const imageLoadedRef = useRef(false);
  const emojiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordingRef = useRef(false);
  const holdRunRef = useRef(false); // --- low-findings --- (holdRun(): the run waits at its seam for the recorder)
  const recordingTapRef = useRef<((hud: LiveHud | null) => void) | null>(null); // --- low-findings --- (setRecordingTap())
  // --- plate-redesign --- (prepareRecording(): whether the last frame carried the head block's preview on the stage's own
  // pixels, and until when it stays off for a recording that is about to start)
  const headOnStageRef = useRef(false);
  const headOffUntilRef = useRef(0);
  const stageShrinkRef = useRef(1); // (pictureX(): how much smaller the last frame drew its picture)
  /** --- captions --- performance.now() when the current recording started, and the export frame it records into. */
  const clipStartRef = useRef(0);
  /** --- review fix (modes-gerald-odd) --- the camera's slow-motion lag when the recording started (the clip clock subtracts what it adds since). */
  const clipLag0Ref = useRef(0);
  const exportSizeRef = useRef<{ width: number; height: number } | null>(null);
  // --- fl-overhaul --- (Stage 3) Fight League's layer while it draws (the recorder's background hook paints its stage and plates)
  const flLayerRef = useRef<FightLeagueLayer | null>(null);
  const machineLayerRef = useRef<BeatMachineLayer | null>(null); // --- stage-fill --- (round two, B8: the recorder's bars)
  const labelsRef = useRef<CanvasLabels | undefined>(labels);
  const sizeRef = useRef({ width: 800, height: 600 });
  const fpsRef = useRef(60);
  const lastFpsSampleRef = useRef(0);
  /** --- review fix (performance) --- Frames the page's canvas has drawn (the recorder copies each one once, recorder.ts). */
  const framesDrawnRef = useRef(0);
  const camXRef = useRef(0);
  const camYRef = useRef(0);
  const audioRef = useRef(audioIntensity);
  const songProgressRef = useRef<number | null>(null);
  /** Picture Paint: the decoded picture (null until it loads, or without one). */
  const paintImageRef = useRef<HTMLImageElement | null>(null);
  labelsRef.current = labels;
  const orbArenasRef = useRef(orbArenas); // --- orb-grid --- (read by the draw loop)
  orbArenasRef.current = orbArenas;
  // --- loop-foundation --- Grow's look and the loop HUD's words, read by the draw loop
  const growLookRef = useRef<GrowLook | null>(growLook);
  growLookRef.current = growLook;
  const loopHudRef = useRef<LoopHudSpec | null>(loopHud);
  loopHudRef.current = loopHud;
  const houseHookRef = useRef<HouseHookSpec | null>(houseHook); // --- plate-redesign ---
  houseHookRef.current = houseHook;
  const loopHudPictureRef = useRef(-1); // --- hud-room --- (−1: not measured yet)
  const ringEscapeRef = useRef<RingEscapeLook | null>(ringEscape); // --- ring-escape --- (read by the draw loop)
  ringEscapeRef.current = ringEscape;
  // --- gerald-faces --- the characters' options and chirp callback, read by the draw loop; the face layer lives with the loop
  const characterRef = useRef<CharacterRenderOptions | null>(character);
  characterRef.current = character;
  const chirpRef = useRef(onCharacterChirp);
  chirpRef.current = onCharacterChirp;
  const facesRef = useRef<FaceLayer | null>(null);
  // --- teams --- the roster options, read by the draw loop
  const teamsRef = useRef<CanvasTeamOptions | null>(teams);
  teamsRef.current = teams;
  // --- camera --- the camera settings the draw loop reads; the camera itself lives with the loop
  const cameraRef = useRef<CameraSettings>(camera);
  cameraRef.current = camera;
  const cinematicRef = useRef<CinematicCamera | null>(null);
  // --- end camera ---
  // --- obstacle-editor --- the editing layer (selection, drag) shared by the draw loop and the pointer handlers, and the props it reads
  const obstacleLayerRef = useRef<ObstacleEditorLayer | null>(null);
  const obstacleEditingRef = useRef(obstacleEditing);
  obstacleEditingRef.current = obstacleEditing;
  const onObstaclesChangeRef = useRef(onObstaclesChange);
  onObstaclesChangeRef.current = onObstaclesChange;
  // --- review fix (modes-rhythm) --- the size the engine got last (null before the first measurement, which sets the initial size)
  const onSizeChangeRef = useRef(onSizeChange);
  onSizeChangeRef.current = onSizeChange;
  const measuredSizeRef = useRef<{ width: number; height: number } | null>(null);
  // --- end obstacle-editor ---
  // --- captions --- the caption options, read by the draw loop
  const captionsRef = useRef<CanvasCaptionOptions | null>(captions);
  captionsRef.current = captions;
  const captionLayerRef = useRef<CaptionLayer | null>(null);
  /** --- end-banner --- A verdict that came with the run's last step is still being read (the frame drawn last): the end screen waits. */
  const endBannerHoldRef = useRef(false);
  /** --- run-verdict --- (round four M3.3) The title of the verdict drawn last (getVerdict), "" for none. */
  const verdictRef = useRef("");
  // --- jdm-illusions --- the Wobbly Walls amount, read by the draw loop
  const wobbleAmountRef = useRef(wallWobble);
  wobbleAmountRef.current = wallWobble;
  // --- fast-render --- the pictures an offline frame waits for (decoded asynchronously by the effects below), and the page's
  // export host: the visible canvas rests while an export renders, so the export has the main thread to itself
  const picturesRef = useRef({ ballImage, paintPicture, backgroundImage });
  picturesRef.current = { ballImage, paintPicture, backgroundImage };
  const fastRenderRef = useRef(fastRender);
  fastRenderRef.current = fastRender;
  // --- jdm-race --- the race options, read by the draw loop
  const raceRef = useRef<CanvasRaceOptions | null>(race);
  raceRef.current = race;
  // --- video-beats --- the video background layer, read by the draw loop
  const videoLayerRef = useRef<VideoBackgroundLayer | null>(videoBackground);
  videoLayerRef.current = videoBackground;
  // --- themes: the look the draw loop reads, the decoded background picture and the painter (shared with the recorder)
  const themeLookRef = useRef({ backgroundType, backgroundColors, backgroundDim, trailColors });
  useEffect(() => {
    themeLookRef.current = { backgroundType, backgroundColors, backgroundDim, trailColors };
  }, [backgroundType, backgroundColors, backgroundDim, trailColors]);
  // --- plate-redesign --- the house look of this run, read by the draw loop, and the frame's head block (kept published
  // under the canvas element for the export compositor: lib/recording/headBlock.ts)
  const houseRef = useRef(false);
  houseRef.current = isHouseLook({ themeId });
  const headRef = useRef<HeadFrame | null>(null);
  if (!headRef.current) headRef.current = emptyHead();
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgPainterRef = useRef<BackgroundPainter | null>(null);
  const bgPainter = () => (bgPainterRef.current ??= new BackgroundPainter());
  // --- plate-redesign --- (the background and the trail colours the frame is drawn with, on the stage and in the bands of an
  // export: `themeLookOf()` above)
  const engineNowRef = useRef(physicsEngine);
  engineNowRef.current = physicsEngine;
  const houseRunRef = useRef<HouseRun | null>(null);
  const themeLookNow = () => themeLookOf(houseRef.current, engineNowRef.current.getCurrentModeName(), houseRunRef, propsRef.current, themeLookRef.current);
  const backgroundLook = (): BackgroundLook => {
    const look = themeLookOf(houseRef.current, engineNowRef.current.getCurrentModeName(), houseRunRef, propsRef.current, themeLookRef.current);
    return { type: look.backgroundType, colors: look.backgroundColors, dim: look.backgroundDim, image: bgImageRef.current };
  };
  useEffect(() => {
    if (!backgroundImage) {
      bgImageRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      bgImageRef.current = img;
    };
    img.onerror = () => {
      bgImageRef.current = null;
    };
    img.src = backgroundImage;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [backgroundImage]);
  // --- end themes

  const propsRef = useRef({
    showTrails,
    showGlow,
    showWallGlow,
    isPaused,
    isStarted,
    backgroundColor,
    circleColor,
    wallThickness,
    watermarkText,
    rainbowWalls,
    rainbowWallMode,
    rainbowBall,
    lineColor,
    rainbowLines,
    topText,
    bottomText,
    textSize,
    textFrame,
    trailThickness,
    reactiveBackground,
    colorTrail,
    simSpeed,
    cameraFollow,
    paintGhost,
    journeyHud, // --- templates --- (AI studio step 4b)
    sgHud,
  });
  useEffect(() => {
    propsRef.current = {
      showTrails,
      showGlow,
      showWallGlow,
      isPaused,
      isStarted,
      backgroundColor,
      circleColor,
      wallThickness,
      watermarkText,
      rainbowWalls,
      rainbowWallMode,
      rainbowBall,
      lineColor,
      rainbowLines,
      topText,
      bottomText,
      textSize,
      textFrame,
      trailThickness,
      reactiveBackground,
      colorTrail,
      simSpeed,
      cameraFollow,
      paintGhost,
      journeyHud, // --- templates --- (AI studio step 4b)
      sgHud,
    };
  }, [
    showTrails,
    showGlow,
    showWallGlow,
    isPaused,
    isStarted,
    backgroundColor,
    circleColor,
    wallThickness,
    watermarkText,
    rainbowWalls,
    rainbowWallMode,
    rainbowBall,
    lineColor,
    rainbowLines,
    topText,
    bottomText,
    textSize,
    textFrame,
    trailThickness,
    reactiveBackground,
    colorTrail,
    simSpeed,
    cameraFollow,
    paintGhost,
    journeyHud, // --- templates --- (AI studio step 4b)
    sgHud,
  ]);

  const circleRgbRef = useRef(hexToRgb(circleColor));
  useEffect(() => {
    circleRgbRef.current = hexToRgb(circleColor);
  }, [circleColor]);

  useEffect(() => {
    audioRef.current = audioIntensity;
  }, [audioIntensity]);

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
    setRecording: (v: boolean, exportSize?: { width: number; height: number }) => {
      if (v && !recordingRef.current) {
        clipStartRef.current = performance.now(); // --- captions --- the clip's clock starts
        clipLag0Ref.current = cinematicRef.current?.getSlowLagMs() ?? 0; // --- review fix (modes-gerald-odd) --- (and the slow motion's lag it leaves out)
      }
      recordingRef.current = v;
      exportSizeRef.current = v ? (exportSize ?? null) : null;
    },
    setAudioIntensity: (v: number) => {
      audioRef.current = v;
    },
    setSongProgress: (v: number | null) => {
      songProgressRef.current = v;
    },
    fpsRef,
    framesDrawn: () => framesDrawnRef.current, // --- review fix (performance) ---
    holdRun: (on: boolean) => void (holdRunRef.current = on), // --- low-findings ---
    setRecordingTap: (tap) => void (recordingTapRef.current = tap), // --- low-findings ---
    // --- plate-redesign ---
    prepareRecording: () => {
      headOffUntilRef.current = performance.now() + HEAD_OFF_MS;
      return headOnStageRef.current;
    },
    pictureX: (x: number) => unshrunkX(x, sizeRef.current.width, stageShrinkRef.current), // --- plate-redesign ---
    noteWallBreak: () => facesRef.current?.noteWallBreak(), // --- gerald-faces ---
    // --- themes
    paintRecordingBackground: (c: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop) => {
      bgPainter().paintExport(c, width, height, crop, backgroundLook());
      flLayerRef.current?.paintExportBackdrop(c, width, height, crop); // --- fl-overhaul --- (Stage 3) the stage in the bars, the 9:16 plates
      machineLayerRef.current?.paintExportBackdrop(c, width, height); // --- stage-fill --- (round two, B8) Beat Machines' stage in the bars
    },
    // --- end themes
    holdsEndScreen: () => (cinematicRef.current?.holdsEndScreen() ?? false) || (captionLayerRef.current?.holdsEndScreen() ?? false) || endBannerHoldRef.current, // --- camera --- (--- captions --- and the question's answer; --- end-banner --- and a verdict not read yet)
    getSlowLagMs: () => cinematicRef.current?.getSlowLagMs() ?? 0, // --- review fix (modes-gerald-odd) ---
    loopHudPicture: () => Math.abs(loopHudPictureRef.current), // --- hud-room ---
    getVerdict: () => verdictRef.current, // --- run-verdict --- (round four M3.3)
  }));

  useEffect(() => {
    if (ballImage) {
      const img = new Image();
      img.onload = () => {
        imageRef.current = img;
        imageLoadedRef.current = true;
      };
      img.onerror = () => {
        imageRef.current = null;
        imageLoadedRef.current = false;
      };
      img.src = ballImage;
    } else {
      imageRef.current = null;
      imageLoadedRef.current = false;
    }
  }, [ballImage]);

  // Picture Paint: decode the uploaded picture once; the draw loop builds its layers from it.
  useEffect(() => {
    if (!paintPicture) {
      paintImageRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      paintImageRef.current = img;
    };
    img.onerror = () => {
      paintImageRef.current = null;
    };
    img.src = paintPicture;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [paintPicture]);

  useEffect(() => {
    if (ballEmoji) {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const g = c.getContext("2d")!;
      g.clearRect(0, 0, 128, 128);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = "172.8px serif";
      g.fillText(ballEmoji, 64, 74.24);
      emojiCanvasRef.current = c;
    } else {
      emojiCanvasRef.current = null;
    }
  }, [ballEmoji]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const engine = physicsEngine;
    const dpr = offline ? offline.scale : Math.min(window.devicePixelRatio || 1, 2); // --- fast-render --- (offline: the export's scale)
    // --- world --- device px per world px: the fixed world (lib/simulation/world.ts) drawn scaled to the canvas' CSS size –
    // the sprites, paint layers and line widths below are rasterised at this scale (offline: the export's scale, as before)
    let scale = dpr;

    const resize = () => {
      let world: { width: number; height: number };
      let reshaped = false;
      if (offline) {
        // --- fast-render --- (offline: the engine's world at the export's scale)
        world = { width: offline.worldWidth, height: offline.worldHeight };
        scale = offline.scale;
        canvas.width = world.width * scale;
        canvas.height = world.height * scale;
      } else {
        const rect = canvas.getBoundingClientRect();
        // --- kept-world --- a frame without a size (the layout is changing across 1024 px): the canvas, the world and the seed
        // stay, and the frame's own observer (Simulator.tsx) measures again once it has one. The scale is the kept canvas' own
        const live = remeasuredWorld(rect, measuredSizeRef.current);
        if (!live) {
          scale = canvas.height / sizeRef.current.height;
          return;
        }
        reshaped = live.changed;
        world = { width: live.width, height: live.height };
        scale = dpr * live.scale;
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      sizeRef.current = world;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      if (!offline) {
        engine.setConfig({ width: world.width, height: world.height }); // --- fast-render --- (the export's engine already has the page's world)
        if (canvas.dataset.world !== `${world.width}x${world.height}`) canvas.dataset.world = `${world.width}x${world.height}`; // for tools and the smoke test
        // --- review fix (modes-rhythm) --- a new world after the first measurement (the frame's shape changed – a window resize
        // only rescales the drawing) invalidates a found seed
        measuredSizeRef.current = scale > 0 ? world : null; // (--- kept-world --- a frame not laid out yet is no measurement)
        if (reshaped) onSizeChangeRef.current?.(world.width, world.height);
      }
    };
    resize();
    if (!offline) window.addEventListener("resize", resize); // --- fast-render ---

    const alphaCache = new Map<string, string>();
    const ballSpriteCache = new Map<string, HTMLCanvasElement>();
    const glowSpriteCache = new Map<string, HTMLCanvasElement>();
    // --- review fix (performance) --- ≤ 60 drawn frames a second on the rAF timestamps; classic Paint's incremental trail layer
    const frameGate = new FrameGate();
    const paintTrail = new PaintTrailLayer();
    const paintHouse = new PaintHouseLayer(); // --- plate-redesign --- (the house look's painting: paintRenderer.ts)
    const paintHouseWide = new PaintHouseLayer(undefined, PAINT_HOUSE_WIDE); // (the full canvas: the strokes under the strokes)
    let accumulator = 0;
    // Scratch space for the obstacle pass (Ball Drop): the age of the latest hit per obstacle and a bar's endpoints.
    let obstacleHitAges = new Float64Array(0);
    const ends: SegmentEnds = { x1: 0, y1: 0, x2: 0, y2: 0 };
    // Bouncing Shapes: the renderer's options, refreshed per frame (one object for the life of the loop).
    const boxRender: BoxRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showWallGlow: true, showGlow: false, showTrails: true, trailThickness: 0.8 };
    // Pendulum Wave: the renderer's options and the scratch placement the trails are sampled into (one object each for the life of the loop).
    const pendulumRender: PendulumRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showGlow: false };
    const pendulumTrailPoint = { x: 0, y: 0, angle: 0 };
    const pendulumHold = new PendulumHoldClock(); // --- plate-redesign --- (the frame time a finished row is held: the house look's closing ring widens through it)
    // --- ellipse-foci --- Focus Shot's layer (the hue buckets, the comet trails' buffers) and its per-frame options
    const efLayer = new EllipseFociLayer();
    const efRender: EllipseFociRenderOptions = { dpr: scale, wallColor: "#ffffff", wallThickness: 2, showGlow: false };
    // --- beat-machine --- Beat Machines' layer and its per-frame options
    const machineLayer = new BeatMachineLayer();
    const machineRender: BeatMachineRenderOptions = { dpr: scale, showGlow: false };
    // --- wave-tank --- Wave Tank's layer (the ridges' buffers) and its per-frame options
    const waveLayer = new WaveTankLayer();
    const waveRender: WaveTankRenderOptions = { dpr: scale, showGlow: false, background: "#070b17" };
    // --- brick-rebuild --- Brick Smash's layer (the cached bricks, the ghosts, the flights) and its per-frame options
    const brLayer = new BrickRebuildLayer();
    const brRender: BrickRebuildRenderOptions = { dpr: scale, hudOn: false };
    // --- drawing-machine --- Drawing Machines' layer (the sheet's trace, the chords) and its per-frame options
    const drawingLayer = new DrawingMachineLayer();
    const drawingRender: DrawingMachineRenderOptions = { dpr: scale, showGlow: false };
    // --- perfect-fit --- Perfect Fit's layer (the cached piece paths) and its per-frame options
    const pfLayer = new PerfectFitLayer();
    const pfRender: PerfectFitRenderOptions = { dpr: scale, showGlow: false };
    // --- gerald-faces --- ball characters (faces, name label, squash); the Box / Pendulum / Polyrhythm / Collide bodies get faces through drawOverlays()
    const faces = new FaceLayer();
    facesRef.current = faces;
    const teamLayer = new TeamLayer(); // --- teams ---
    const edgeFade = new EdgeFade(); // --- edge-fade ---
    const scoreboardBox = { x: 0, y: 0, w: 0, h: 0 }; // --- gerald-multipliers --- where the scoreboard goes this frame (the HUD keeps clear)
    let multHudTop = -1;
    // --- review fix (modes-gerald-odd) --- screen y of the lowest top overlay a mode drew in the square this frame (Power Layers' pills,
    // Glass Smash's stage dots, the multiplier badges, the String Battle's badge and HUD; 0 = none): the top captions start below it
    let modeTopHud = 0;
    const multTopOut = { bottom: 0 };
    const boxHueColors: string[] = [];
    const boxBodyColor = (ball: { id: number }) => {
      const st = engine.getBoxView().shapes.get(ball.id);
      const hue = st ? ((Math.round(st.hue) % 360) + 360) % 360 : 0;
      return (boxHueColors[hue] ??= `hsl(${hue}, 88%, 60%)`);
    };
    const boxShapeGone = (ball: { id: number }) => !!engine.getBoxView().shapes.get(ball.id)?.done; // --- box-finale --- (a shape at 0 bursts: no face on it)
    const bobBodyColor = (ball: { color: string }) => ball.color;
    // --- jdm-polyrhythm --- Metronomes & Polyrhythms: the renderer's options, refreshed per frame.
    const polyRender: PolyrhythmRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showGlow: false };
    const polyHold = new PolyrhythmHoldClock(); // --- poly-hold --- (round two, B1) the frame time a finished run is held: its flashes fade
    // --- jdm-collisions --- Collision Playground: the renderer's options, refreshed per frame.
    const collideRender: CollideRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showWallGlow: true, showGlow: false, showTrails: true, trailThickness: 0.8 };
    // --- jdm-double-pendulum --- Double Pendulum: the renderer's options, refreshed per frame.
    const dpRender: DoublePendulumRenderOptions = { wallColor: () => "#fff", rainbow: true, wallThickness: 2, showGlow: false, showTrails: true, trailThickness: 0.8 };
    // --- camera --- the cinematic camera (view transform, slow-motion clock, escape replay) of this loop
    const cam = new CinematicCamera();
    cinematicRef.current = cam;
    const captionLayer = new CaptionLayer(); // --- captions ---
    captionLayerRef.current = captionLayer;
    // --- captions --- the view the captions are laid out in and the Top / Bottom Text lines they keep clear of (reused per frame)
    const captionView: CaptionView = { width: 0, height: 0, insetTop: 0, insetBottom: 0, topMin: 0, bottomMax: Infinity, dtMs: 0, clipTimeSec: -1 };
    const edgeLines = emptyEdgeTextLines();
    const exportText = { fontSize: 0, topY: 0, bottomY: 0 };
    /** The numbers data-caption-stack and data-edge-text were last written for (the strings are rebuilt only on a change). */
    const mirrored = { stackTop: NaN, stackBottom: NaN, textTop: NaN, textBottom: NaN, textFs: NaN };
    // --- gerald-glass --- Glass Smash: the renderer's options, refreshed per frame.
    const glassRender: GlassRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showGlow: false, stageLabel: DEFAULT_LABELS.glassStage!, homeLabel: DEFAULT_LABELS.glassHome!, stageTints: true /* --- glass-real --- (E4 review) */ };
    // --- gerald-multipliers --- the board / orbs / HUD renderer's options, refreshed per frame.
    const multRender: MultiplierRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showWallGlow: true, showGlow: false, showTrails: true, rainbowBall: false, time: 0 };
    // --- obstacle-editor --- the editor obstacles' renderer options, refreshed per frame, and the layer that draws and edits them
    const obstacleRender: ObstacleRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showWallGlow: true, gradient: false, editing: false, house: null };
    const obstacleLayer = (obstacleLayerRef.current ??= new ObstacleEditorLayer());
    const exitSplatLayer = new ExitSplatLayer(); // --- gerald-exit-splat --- the splats and the moving exits' effects
    // --- jdm-illusions --- the wobbly walls (contacts → displacement waves) and the Circle Illusion's layers, with their per-frame options
    const wobble = new WobbleLayer();
    const illusionLayer = new IllusionLayer();
    const illusionRender: IllusionRenderOptions = { wallColor: () => "#fff", rainbow: false, wallThickness: 2, showGlow: false, showTrails: true, trailThickness: 0.8, dpr: scale, nowMs: 0 };
    const illusionLabels: IllusionLabels = { revealed: DEFAULT_LABELS.illusionRevealed!, painted: DEFAULT_LABELS.painted };
    // --- odd-string-battle --- the String Battle's layer, its per-frame options and the simulation time of the last frame
    const sbLayer = new StringBattleLayer();
    const sbRender: StringBattleRenderOptions = { dpr: scale, roster: NO_ROSTER, showNames: false, wallThickness: 2, labels: DEFAULT_STRING_BATTLE_LABELS, nowMs: 0, simDtMs: 0, contacts: null, width: 0, height: 0 };
    let sbLastMs = 0;
    const sbBodyColor = (ball: Ball) => sbLayer.colorOf(ball.team ?? 0);
    // --- string-circle --- the circle style's layer (fans, rim arcs, flag badges, title, standings strip) and its per-frame options
    const scLayer = new StringCircleLayer();
    const scRender: StringCircleRenderOptions = { dpr: scale, roster: NO_ROSTER, showNames: false, wallThickness: 2, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: 0, width: 0, height: 0 };
    const scBodyColor = (ball: Ball) => scLayer.colorOf(ball.team ?? 0);
    // --- string-battle-alive --- the duel's layer, its punch this frame and the colour of a slot in either layer
    const duelLayer = new StringDuelLayer();
    const duelPunch = { x: 0, y: 0 };
    const sbSlotColor = (slot: number) => sbLayer.colorOf(slot);
    const scSlotColor = (slot: number) => scLayer.colorOf(slot);
    // --- odd-power-layers --- the Power Layers layer (cached stack, halos, gradients) and its per-frame options
    const plLayer = new PowerLayersLayer();
    const plRender: PowerLayersRenderOptions = { wallColor: () => "#fff", showWallGlow: true, dpr: scale };
    // --- jdm-race --- the race's layer (row easing, sprite and text caches) and its per-frame options
    const raceLayer = new RaceLayer();
    const raceRender: RaceRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showGlow: false, showTrails: true, trailThickness: 0.8 };
    // --- jdm-arena-games --- the arena games' layer and its per-frame options (the Teams roster names and colours the squares)
    const arenaLayer = new ArenaLayer();
    const arenaRender: ArenaRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showWallGlow: true, showGlow: false, showTrails: true, roster: null, showNames: true, numbers: true, labels: DEFAULT_ARENA_LABELS };
    // --- jdm-rhythm-runner --- the Beat Runner's and Paddle Keep-Up's layers and their per-frame options
    const rrLayer = new RunnerLayer();
    const pdLayer = new PaddleLayer();
    const jrRender: JdmRhythmRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showWallGlow: true, showGlow: false, showTrails: true, bodyColor: "#fff" };
    const jrBodyColor = () => jrRender.bodyColor;
    // --- gerald-vortex --- the Sound Vortex's layer (cached gradients) and its per-frame options
    const vortexLayer = new VortexLayer();
    const vortexRender: VortexRenderOptions = { wallAlpha: () => "#fff", rainbow: true, wallThickness: 2, showWallGlow: true, ballRadius: 8 };
    // --- gerald-journey --- the Journey's layer (the stage painter) and its per-frame options
    const journeyLayer = new JourneyLayer();
    const journeyRender: JourneyRenderOptions = { wallColor: () => "#fff", wallThickness: 2, showGlow: false, showWallGlow: true, gapSize: 0.3, ballRadius: 8 };
    // --- gerald-bullseye --- the Bullseye layer, its per-frame options and the data-bullseye-* writer
    const bullseyeLayer = new BullseyeLayer();
    const bullseyeRender: BullseyeRenderOptions = { wallAlpha: () => "#fff", wallThickness: 2, showWallGlow: true };
    const bullseyeData = new BullseyeDataset();
    const bullseyeHouseNotes = new BullseyeHouseNotes(); // --- plate-redesign --- (Bullseye in the house look: when each wall, peg and bumper was struck)
    // --- merge-ring --- the Merge Ring layer, its per-frame options and the data-merge-* writer
    const mergeRingLayer = new MergeRingLayer();
    const mergeRingRender: MergeRingRenderOptions = { wallAlpha: () => "#fff", wallThickness: 2, showWallGlow: true, darkBodies: true };
    const mergeRingData = new MergeRingDataset();
    // --- spiral-glass --- the Spiral Glass layer, its per-frame options and the data-spiral-* writer
    const spiralGlassLayer = new SpiralGlassLayer();
    const spiralGlassRender: SpiralGlassRenderOptions = { wallAlpha: () => "#fff", wallThickness: 2, showWallGlow: true };
    const spiralGlassData = new SpiralGlassDataset();
    // --- song-ring --- the Song Ring layer, its per-frame options and the data-song-* writer
    const songRingLayer = new SongRingLayer();
    const songRingRender: SongRingRenderOptions = { wallAlpha: () => "#fff", wallThickness: 2, showWallGlow: true };
    const songRingData = new SongRingDataset();
    // --- sand-plate --- Sand Plate's layer and its dataset
    const sandPlateLayer = new SandPlateLayer();
    const sandPlateData = new SandPlateDataset();
    // --- blueprint --- the Mode Lab layer, its per-frame options and the data-blueprint-* writer
    const blueprintLayer = new BlueprintLayer();
    const blueprintRender: BlueprintRenderOptions = { wallAlpha: () => "#fff", wallThickness: 2, showWallGlow: true };
    const blueprintData = new BlueprintDataset();
    // --- gerald-conveyor --- the Conveyor Belt's layer, its per-frame options and the data-cv-* writer
    const conveyorLayer = new ConveyorLayer();
    const conveyorRender: ConveyorRenderOptions = { wallAlpha: () => "#fff", wallThickness: 2, showWallGlow: true };
    const conveyorData = new ConveyorDataset();
    // --- end-banner --- the modes' end banners (endBanner.ts): a frame shows one, seldom two (a mode's own and OUTGREW THE ARENA)
    const endBanners = [new EndBannerLayer()];
    // --- ring-looks --- Countdown's ring as its renderer reads it (filled every frame: nothing allocated)
    const countdownView: CountdownRingView = { total: 0, target: 0, hit: new Set<number>(), flashes: [], map: [], complete: false };
    let endBannerMid = false; // (one in the middle of the square this frame: the teams' winner banner goes lower)
    // --- orb-grid --- the Bouncing Orbs layer (its sprite caches and per-orb buffers) and the data-og-* writer
    const orbLayer = new OrbGridLayer();
    const orbData = new OrbGridDataset();
    const orbFrameCost = new OrbFrameCost(); // --- orb-rhythm ---
    // --- fight-league --- Fight League's layer, its per-frame options and the data-fl-* writer
    const flLayer = new FightLeagueLayer();
    const flRender: FightLeagueRenderOptions = { dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS };
    const flTeamColors: string[] = [];
    const flData = new FightLeagueDataset();
    // --- fl-overhaul --- (Stage 3) the hit shapes (flDbg=1 in the URL only), reduced motion, the page's lite tier (never while
    // recording or exporting), the render time measured around drawBodies + drawOverlay (data-fl-render-ms)
    const flDebug = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("flDbg") === "1";
    const flReduced = prefersReducedMotion();
    let flLite = false;
    let flBodiesMs = 0;
    // --- fl-heavy --- real ms since the camera's last lethal hit stop began (the noir ink flip's clock; Infinity: none yet) and
    // since its last hit stop of any kind (the heavy hit's wash and the victim's capped flash)
    let flKoStopMs = Infinity;
    let flHeavyStopMs = Infinity;
    // --- end fl-overhaul ---
    // --- beat-drop --- Beat Drop's layer and its per-frame options (the roster's colours are rebuilt only when the roster changes)
    const bdLayer = new BeatDropLayer();
    const bmLayer = new BounceMathLayer(); // --- bounce-math ---
    const bdRender: BeatDropRenderOptions = { wallThickness: 2, showWallGlow: true, showTrail: true, trailThickness: 0.8, colorTrail: true, teamColors: [], ballColor: "#ffffff" };
    let bdTeams: CanvasTeamOptions | null | undefined;
    // --- odd-territory --- Territory's layer (the offscreen tile map, sprites, the bar's easing) and its per-frame options
    const tyLayer = new TerritoryLayer();
    const tyRender: TerritoryRenderOptions = { dpr: scale /* --- world --- device px per world px */, roster: NO_ROSTER, showNames: false, showTrails: true, trailThickness: 0.8, wallThickness: 2, labels: DEFAULT_TERRITORY_LABELS, nowMs: 0 };
    const tyBodyColor = (ball: Ball) => tyLayer.colorOf(ball.team ?? 0);
    const tyJolt = { x: 0, y: 0 }; // a bomber blast's jolt of the board this frame
    // --- land-claim --- Land Claim's layer (the offscreen arena, badges, the bars' easing) and its per-frame options
    const lcLayer = new LandClaimLayer();
    const lcRender: LandClaimRenderOptions = { dpr: scale /* --- world --- device px per world px */, roster: NO_ROSTER, showNames: false, showTrails: true, wallThickness: 2, labels: DEFAULT_LAND_CLAIM_LABELS, nowMs: 0 };
    const lcBodyColor = (ball: Ball) => lcLayer.colorOf(ball.team ?? 0);
    const growLayer = new GrowLayer(); // --- loop-foundation --- Grow's colour by size, contact markers and the loop's solid disc
    const swarmLayer = new SwarmLayer(); // --- multiply-race --- Multiply's generations, doubling meter, count and full-swarm burst
    // --- colour-sort --- Colour Sort's layer (the band tints, the neon rings and pins, the refusal flashes) and its options
    const csLayer = new ColourSortLayer();
    const csRender: ColourSortRenderOptions = { showWallGlow: true, nowMs: 0 };
    // --- chord-stars --- Chord Stars: the chord layer (offscreen, a cycle at a time) and the look it is drawn with, refreshed per frame
    const starLayer = new StarChordsLayer();
    const starRender: StarChordsRenderOptions = { dpr: scale, wallColor: () => "#fff", rainbow: false, wallThickness: 2, showGlow: false, showWallGlow: true };
    // --- bead-hoops --- Spinning Hoops' layer (the glow sprites, the hoops' colours) and its per-frame options
    const hoopsLayer = new HoopsLayer();
    const hoopsRender: HoopsRenderOptions = { wallThickness: 2, rainbow: true, wallColor: "#ffffff", wallGlow: true };
    const loopHudLive = { top: -Infinity, bottom: Infinity }; // --- loop-foundation --- the bands of the loop HUD this frame drew (the live watermark keeps clear of them)
    // --- low-findings --- where the live loop HUD's lines went against the ring (world px; "" while none is previewed), for data-loop-hud-live
    let loopHudLiveText = "";
    const ringLine = new RingTimerLine(); // --- ring-escape --- the time-in-ring line (its text cached by the tenth of a second)
    let ringLineBottom = Infinity; // --- ring-escape --- the line's top edge this frame (the live watermark's bottom band; Infinity: none)
    const clearRingData = (key: string) => {
      if (canvas.dataset[key] !== undefined) delete canvas.dataset[key];
    }; // --- ring-escape --- (made once, not per frame)
    // --- unlimited --- the frame budget (whole steps only; off offline, where the export renders simulation time) and the layer
    const frameBudget = new FrameBudget();
    const uncapInfo: UncapInfo = { speed: 0, bounce: 1, rescued: 0, show: false }; // --- uncap-all --- (reused every frame)
    const unlimitedLayer = new UnlimitedLayer();
    const crowdPalette: string[] = [];
    // --- odd-maze --- the Maze's layer (cached walls, trail and fog) and its per-frame options
    const mazeLayer = new MazeLayer();
    const mazeRender: MazeRenderOptions = { dpr: scale /* --- world --- device px per world px */, roster: NO_ROSTER, showNames: false, showWallGlow: true, labels: DEFAULT_MAZE_LABELS, nowMs: 0, width: 0, height: 0 };
    const mazeBodyColor = (ball: Ball) => {
      const first = engine.getMazeView().runners[0]?.id ?? 0;
      return mazeLayer.colorOf(ball.id - first);
    };
    /** Writes a data-* attribute only when it changed (the HUD state is mirrored onto the element for tools and tests). */
    const setCanvasData = (key: string, value: string) => {
      if (canvas.dataset[key] !== value) canvas.dataset[key] = value;
    };

    /*
     * Picture Paint layers, all in device pixels over the arena's bounding square: the picture cover-fitted
     * into the circle (`source`), its greyscale ghost, the brush mask the dabs are stamped into incrementally
     * (never redrawn from scratch) and the reveal (`source` through the mask), re-composited only when new
     * dabs arrived. Rebuilt when the picture or the arena size changes; cleared when the run restarts.
     */
    interface PaintLayers {
      image: HTMLImageElement;
      size: number;
      source: HTMLCanvasElement;
      ghost: HTMLCanvasElement;
      mask: HTMLCanvasElement;
      maskCtx: CanvasRenderingContext2D;
      reveal: HTMLCanvasElement;
      revealCtx: CanvasRenderingContext2D;
      /** Paint points already stamped into the mask. */
      stamped: number;
      /** The paint run the mask belongs to (`PicturePaintState.generation`). */
      generation: number;
      dirty: boolean;
    }
    let paintLayers: PaintLayers | null = null;
    const layerCanvas = (size: number) => {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      return c;
    };
    const ensurePaintLayers = (image: HTMLImageElement, size: number): PaintLayers | null => {
      if (paintLayers && paintLayers.image === image && paintLayers.size === size) return paintLayers;
      const iw = image.naturalWidth || image.width;
      const ih = image.naturalHeight || image.height;
      if (!(iw > 0 && ih > 0)) return null;
      const source = layerCanvas(size);
      const ghost = layerCanvas(size);
      const mask = layerCanvas(size);
      const reveal = layerCanvas(size);
      const sctx = source.getContext("2d");
      const gctx = ghost.getContext("2d");
      const maskCtx = mask.getContext("2d");
      const revealCtx = reveal.getContext("2d");
      if (!sctx || !gctx || !maskCtx || !revealCtx) return null;
      // Cover-fit: the shorter side fills the diameter, centred, clipped to the circle.
      sctx.beginPath();
      sctx.arc(size / 2, size / 2, size / 2, 0, TWO_PI);
      sctx.clip();
      const fit = Math.max(size / iw, size / ih);
      sctx.drawImage(image, (size - iw * fit) / 2, (size - ih * fit) / 2, iw * fit, ih * fit);
      // The ghost of what is still hidden: greyscale, through the canvas filter where it exists and by hand elsewhere.
      if (typeof gctx.filter === "string") {
        gctx.filter = "grayscale(1)";
        gctx.drawImage(source, 0, 0);
        gctx.filter = "none";
      } else {
        gctx.drawImage(source, 0, 0);
        const data = gctx.getImageData(0, 0, size, size);
        const d = data.data;
        for (let i = 0; i < d.length; i += 4) {
          const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          d[i] = d[i + 1] = d[i + 2] = l;
        }
        gctx.putImageData(data, 0, 0);
      }
      maskCtx.fillStyle = "#ffffff";
      paintLayers = { image, size, source, ghost, mask, maskCtx, reveal, revealCtx, stamped: 0, generation: -1, dirty: true };
      return paintLayers;
    };
    /** Stamps the dabs recorded since the last frame into the mask – one path, one fill – in device pixels. */
    const stampPaintDabs = (layers: PaintLayers, points: PaintPoint[], originX: number, originY: number, scale: number) => {
      if (layers.stamped >= points.length) return;
      const m = layers.maskCtx;
      m.beginPath();
      for (let i = layers.stamped; i < points.length; i++) {
        const pt = points[i];
        const x = (pt.x - originX) * scale;
        const y = (pt.y - originY) * scale;
        const r = Math.max(0.5, pt.r * scale);
        m.moveTo(x + r, y);
        m.arc(x, y, r, 0, TWO_PI);
      }
      m.fill();
      layers.stamped = points.length;
      layers.dirty = true;
    };

    const withAlpha = (color: string, alpha: number) => {
      const key = `${color}_${alpha.toFixed(2)}`;
      const cached = alphaCache.get(key);
      if (cached) return cached;
      let out: string;
      if (color.startsWith("hsl")) out = color.replace(")", `, ${alpha})`).replace("hsl(", "hsla(");
      else {
        const { r, g, b } = hexToRgb(color);
        out = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
      if (alphaCache.size > 2000) alphaCache.clear();
      alphaCache.set(key, out);
      return out;
    };

    // --- watermark-everywhere --- the live watermark's state for the life of the loop (nothing is allocated per frame): the HUD
    // report, the square, the recorder's text lines mapped onto the canvas while it records, and the frame handed over
    const liveHud = new LiveHud();
    const liveBoard = { x: 0, y: 0, w: 0, h: 0 };
    const liveSquare: HudSquare = { x0: 0, y0: 0, side: 0 };
    // --- badge-clear --- (round two, B7a) the world's view for the HUD report, and Collision Playground's caption plate
    const liveWorld: HudView = { scale: 1, tx: 0, ty: 0 };
    const collidePlate: CollideLabelPlate = { x: 0, y: 0, w: 0, h: 0 };
    const liveText = { fontSize: 0, topY: 0, bottomY: 0 };
    const liveEdge = emptyEdgeTextLines();
    const liveRecording = { startMs: 0, width: 0, height: 0 };
    const liveFrame: LiveFrame = { canvas, ctx, nowMs: 0, recording: null, hud: liveHud };
    const frameLayer = !offline && stageLayer?.current ? new StageLayer(stageLayer.current, canvas) : null; // --- plate-redesign ---
    if (!offline) void primeLiveWatermark();
    void clipFontsReady(); // --- plate-redesign --- (the clip's faces, the Polish file too: the fast export's first frame waits for them, ready())
    // --- plate-redesign --- the house look's props: the settings' own, with the glows off and the walls at the look's weight
    const houseProps = { ...propsRef.current };
    const head = headRef.current!;
    const housePath = emptyClipPath(); // (the one ball's last seconds, for the line under the verdict)
    let housePathColor = ""; // (the colour that ball was last drawn in)
    let housePathRadius = 0; // (and its radius: the disc the line ends in once the ball has left the picture)
    let houseStandRot = NaN; // (Accumulation's ring as it stood when the ball got out: the last frame's ring, the gap on the last line)
    const houseBreaks = new HouseBreakLog(); // (the ring family: the rings that just broke, each one's event)
    const houseTail = new HouseTail(); // (a lone ball's longer tail and its launch: houseFeed.ts)
    const houseRungOf: number[] = []; // (how much of a hit each ring still carries: ringHouseRenderer.ts `houseRingsStruck()`)
    const dropHouseNotes = new DropHouseNotes(); // (Ball Drop: which note struck each peg last)
    const houseCamera = { ...cam.settings }; // (the ring family: the camera's settings without the screen shake)
    // --- end watermark-everywhere ---

    // --- slow-motion --- Slow motion off, live: the run plays in real time (lib/simulation/realTime.ts). The clock owes the run
    // every wall-clock ms × playback speed and pays it with whole steps on every callback – a step the engine's time dilation
    // shortened pays only its share, so a dilated run plays in real time on more steps – and the frame gate decides the draws
    // only: under load the page drops drawn frames, never simulated time (it still draws at least 10 a second, each drawn frame's
    // frameMs covering the callbacks it skipped, for the camera, the Fight League clocks and the elapsed time). What the device
    // cannot simulate past the debt cap is lost and shown: the real-time badge, No limits or not. --- review fix --- A frame
    // drawn while the run still owes never runs fewer steps than the old loop would have (its frame budget only with No limits
    // on), so the switch off never plays a run slower than on – a dear picture beside dear steps draws as rarely as that loop
    // did – and the clock is told what each picture took. With Slow motion on (the default) and offline (the fast export, a
    // race's arenas), draw() keeps the loop it always had.
    const realTime = new RealTimeClock();
    /** The last callback ran the real-time loop (one of the old loop, or a fast export, in between starts its clock over). */
    let realTimeLive = false;
    const realTimeInput: RealTimeInput = { running: false, simSpeed: 1, drawDue: false, frameBudget: true };
    const realTimeStepper: RealTimeStepper = {
      step: () => {
        engine.update(16.666, audioRef.current);
        cam.afterStep(engine); // --- camera: the escape replay's ring buffer
        return engine.getStepTimeScale(); // what the step pays: its share of a fixed step after the engine's time dilation
      },
      now: () => performance.now(),
    };
    const drawRealTime = (now: number) => {
      if (!realTimeLive) {
        realTime.reset();
        frameBudget.reset();
        realTimeLive = true;
      }
      const p = bmLayer.props(propsRef.current, engine.getBounceMathView()); // --- bounce-math --- (a rule's wall thickness; the props themselves otherwise)
      cam.settings = cameraRef.current; // --- camera ---
      cam.slowMotion = false; // every camera moment in real time: no near-miss window, no dip, no view between steps, the replay at 1×
      const held = holdRunRef.current; // --- low-findings --- (a whole-loop recording waits for its first frame)
      const running = !p.isPaused && !!p.isStarted && !held;
      realTimeInput.running = running;
      realTimeInput.simSpeed = p.simSpeed;
      realTimeInput.frameBudget = engine.getUnlimitedView().on; // --- review fix --- (the old loop's frame budget: No limits on; off, a drawn frame runs at least that loop's steps)
      realTimeInput.runMs = engine.getElapsedMs(); // --- review fix --- (a new run – R, Restart, a new mode or seed – takes the clock back: it starts over)
      // (--- orb-rhythm --- a rhythm field that draws cheaply enough takes every refresh, as in the old loop)
      realTimeInput.drawDue = frameGate.due(now) || (orbFrameCost.fast && engine.isOrbGridMode() && engine.getOrbGridView().model === "rhythm");
      const orbDrawStart = performance.now(); // --- orb-rhythm --- (the frame's cost)
      frameBudget.enabled = false; // (the clock budgets its own steps)
      const tick = realTime.tick(now, realTimeInput, realTimeStepper);
      lastTimeRef.current = now;
      // the honest badge: the playback time the steps paid against what the wall clock asked for (a finished run's clock stands
      // still; --- review fix --- a new run's badge starts over with its clock)
      if (!running || engine.isSimulationFinished() || tick.restarted) frameBudget.reset();
      else frameBudget.note(tick.wallMs, tick.wantedMs, tick.paidMs);
      if (!tick.draw) {
        rafRef.current = requestAnimationFrame(draw); // a dropped frame: the steps ran, nothing is drawn
        return;
      }
      framesDrawnRef.current++;
      accumulator = REAL_TIME_STEP_MS * realTime.stepFraction; // the share of the next step already owed: where the views between steps stand
      const paintStart = performance.now();
      paintFrame(now, tick.frameMs, p, held, orbDrawStart);
      realTime.drew(performance.now() - paintStart); // --- review fix --- (what the picture takes: a skipped frame would free it for steps)
    };
    // --- end slow-motion ---

    // --- slow-motion --- Slow motion off, offline: the fast export (the batch and the render queue with it), a split-screen
    // race's arenas and the stills. Every camera moment plays in real time, and the frame's steps pay its time, a step the engine's
    // time dilation shortened its share – so a dilated run is drawn in real time on more steps. A driver that paces the steps
    // itself (`OfflineCanvasDriver.pacesSteps`: the export's payExportFrame(), the race stage's round-robin clock) has run them
    // through stepOnce() before this frame, which then only draws; any other driver's frame pays its own time here (at most
    // EXPORT_CATCH_UP_STEPS steps). No wall clock: the same seed gives the same frames.
    const offlineRealTime = new OfflineRealTime();
    const drawOffline = (now: number) => {
      const orbDrawStart = performance.now(); // --- orb-rhythm --- (the frame's cost)
      const frameMs = realWallMs(now - lastTimeRef.current);
      lastTimeRef.current = now;
      const p = bmLayer.props(propsRef.current, engine.getBounceMathView());
      cam.settings = cameraRef.current;
      cam.slowMotion = false;
      frameBudget.enabled = false;
      frameBudget.reset(); // (an export's lag is counted in its result, never drawn into its frames)
      if (!p.isPaused && p.isStarted && !offline?.pacesSteps) {
        offlineRealTime.beginFrame(frameMs * p.simSpeed);
        offlineRealTime.advance(realTimeStepper.step);
        offlineRealTime.endFrame();
      }
      accumulator = 0; // (no view between steps: nothing slows down)
      paintFrame(now, frameMs, p, false, orbDrawStart);
    };
    // --- end slow-motion --- (offline)

    /** The page's background round this canvas' picture: in an export's bars, and in the strip and at the sides of the live stage's smaller picture (--- plate-redesign --- shrinkStage.ts). */
    const paintGround = (c: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop) => {
      bgPainter().paintExport(c, width, height, crop, backgroundLook());
      if (engine.isFightLeagueMode()) flLayer.paintExportBackdrop(c, width, height, crop); // --- fl-overhaul --- (Stage 3) the stage in the bars, the 9:16 plates
      if (engine.isBeatMachineMode()) machineLayer.paintExportBackdrop(c, width, height); // --- stage-fill --- (round two, B8) Beat Machines' stage in the bars
    };

    // --- plate-redesign --- (what those bars are painted from: the layer over the stage's frame paints them again only when it
    // changes. Fight League's own stage carries its fighters' plates there, which change with the fight)
    const groundKey = (inLook: boolean) => {
      const look = backgroundLook();
      const own = engine.isFightLeagueMode() && !inLook ? framesDrawnRef.current : engine.isBeatMachineMode() && machineLayer.fillsFrame;
      return `${look.type}|${look.colors.join()}|${look.dim}|${engine.getCurrentModeName()}|${own}|${engine.isFightLeagueMode() ? flLayer.houseGround : "" /* --- heavy-rules --- (its fan-made line lies in the bar) */}`;
    };

    const draw = (ts?: number) => {
      const now = offline ? offline.now() : (ts ?? performance.now()); // --- fast-render --- (offline: the export's clock) --- review fix (performance) --- (the rAF timestamp: vsync-aligned)
      // --- fast-render --- the page's canvas keeps its last frame while a fast export renders (the run is paused meanwhile)
      if (!offline && fastRenderRef.current?.getJob()) {
        lastTimeRef.current = now;
        realTimeLive = false; // --- slow-motion --- (the real-time clock starts over after the export)
        rafRef.current = requestAnimationFrame(draw);
        return;
      }
      // --- slow-motion --- Slow motion off, live: the real-time loop (drawRealTime() above) runs this callback's steps and draws
      // through paintFrame() when its clock says so. On – the default – and offline: the loop below, as it always was
      if (!offline && !engine.slowMotionOn()) {
        drawRealTime(now);
        return;
      }
      realTimeLive = false;
      // --- slow-motion --- and offline with it off: drawOffline() (above), the frame's steps paid in real time or run by the driver
      if (offline && !engine.slowMotionOn()) {
        drawOffline(now);
        return;
      }
      // --- review fix (performance) --- a 60 fps budget phase-locked to the display (75 / 90 / 144 Hz draw 60 fps, not 37–55, and a
      // late 60 Hz callback is not dropped); the fast export draws every frame it asks for
      if (!offline) {
        // (--- orb-rhythm --- a rhythm field that draws cheaply enough takes every refresh: its heights are new at any time)
        if (!frameGate.due(now) && !(orbFrameCost.fast && engine.isOrbGridMode() && engine.getOrbGridView().model === "rhythm")) {
          rafRef.current = requestAnimationFrame(draw);
          return;
        }
        framesDrawnRef.current++;
      }
      const orbDrawStart = performance.now(); // --- orb-rhythm --- (the frame's cost)
      const wallMs = realWallMs(now - lastTimeRef.current); // --- slow-motion --- (uncapped, for the real-time badge only: the steps keep the 100 ms cap)
      const frameMs = Math.min(now - lastTimeRef.current, 100);
      lastTimeRef.current = now;
      const p = bmLayer.props(propsRef.current, engine.getBounceMathView()); // --- bounce-math --- (a rule's wall thickness; the props themselves otherwise)
      cam.settings = cameraRef.current; // --- camera ---
      cam.slowMotion = engine.slowMotionOn(); // --- slow-motion --- (on here live; offline the export's engine says, and with it off every camera moment plays in real time)

      const held = holdRunRef.current && !offline; // --- low-findings --- (a whole-loop recording waits for its first frame)
      if (held) accumulator = 0;
      if (!p.isPaused && p.isStarted && !held) {
        accumulator += frameMs * p.simSpeed * cam.timeScale(); // --- camera: slow motion feeds the engine less time; its fixed steps stay the same
        if (accumulator > 250) accumulator = 250;
        // --- unlimited --- with No limits on (live only) a frame stops after the step that used up its budget and drops the rest
        frameBudget.enabled = !offline && engine.getUnlimitedView().on;
        frameBudget.begin(performance.now());
        const simBefore = engine.getElapsedMs();
        while (accumulator >= 16.666) {
          engine.update(16.666, audioRef.current);
          cam.afterStep(engine); // --- camera: the escape replay's ring buffer
          accumulator -= 16.666;
          if (frameBudget.exceeded(performance.now())) accumulator = 0; // --- unlimited ---
        }
        if (engine.isSimulationFinished()) frameBudget.reset(); // --- unlimited --- (a finished run's clock stands still: not slow motion)
        else frameBudget.note(wallMs, wallMs * p.simSpeed * cam.timeScale(), engine.getElapsedMs() - simBefore); // --- unlimited --- (--- slow-motion --- the uncapped wall time: a 300 ms frame no longer reads as real time)
      } else frameBudget.reset(); // --- unlimited --- (paused or not started: no slow-motion badge)
      paintFrame(now, frameMs, p, held, orbDrawStart); // --- slow-motion ---
    };
    // --- plate-redesign --- the balls of a run in the look whose colours nobody chose take the look's (the engine paints its
    // balls; a colour is no part of a run), and have the settings' back when the run leaves the look
    let lentBall: string | null = null;
    let lentBall2: string | null = null;
    const lendHouseBalls = (run: HouseRun) => {
      if (!run.base) return;
      const { ballColor, ballColor2 } = engine.config;
      const one = houseBallColor(run.run, ballColor, run.base, 0);
      const two = houseBallColor(run.run, ballColor2, run.base, 1);
      if (!one && !two) return;
      if (one) lentBall = ballColor ?? null;
      if (two) lentBall2 = ballColor2 ?? null;
      engine.setConfig({ ...(one ? { ballColor: one } : {}), ...(two ? { ballColor2: two } : {}) });
    };
    const returnHouseBalls = () => {
      if (lentBall === null && lentBall2 === null) return;
      const patch: { ballColor?: string; ballColor2?: string } = {};
      if (lentBall !== null && engine.config.ballColor === HOUSE_COLORS.ballColor) patch.ballColor = lentBall;
      if (lentBall2 !== null && engine.config.ballColor2 === HOUSE_COLORS.ballColor2) patch.ballColor2 = lentBall2;
      lentBall = lentBall2 = null;
      engine.setConfig(patch);
    };
    // --- slow-motion --- the frame's picture once its steps ran, from the camera on: both loops draw through it
    const paintFrame = (now: number, frameMs: number, pIn: typeof propsRef.current, held: boolean, orbDrawStart: number) => {
      // --- plate-redesign --- the house look (a run whose theme is "plate"): no glow, no reactive flashes, every wall at the
      // look's weight (8 px at 1080), through the switches the modes' renderers already read; the frame's head block opens
      // here and takes the words the canvas and the renderers hand over while they draw (lib/recording/headBlock.ts)
      // (a mode whose renderer does not draw the look yet plays its own look in the theme's colours: lib/clipLook.ts HOUSE_MODES)
      const house = houseRef.current && houseLookDraws(engine.getCurrentModeName());
      const houseVerdict = house && !!head.verdict; // (the frame before this one drew a verdict: the run is over)
      let p = pIn;
      if (house) {
        Object.assign(houseProps, pIn);
        // (never a hue circle in the look: with Rainbow Walls on, as on a link that names the theme and no colour, the lines are bone)
        if (houseProps.rainbowWalls) {
          houseProps.rainbowWalls = false;
          houseProps.circleColor = CLIP.bone;
        }
        // (a colour nobody chose is the look's own: the ring, the line, the ground, and the balls the engine colours)
        const run = houseRunOf(houseRunRef, engine.getCurrentModeName(), propsRef.current, themeLookRef.current);
        if (run.colors !== run.run) {
          if (!run.colors.rainbowWalls) houseProps.circleColor = run.colors.circleColor;
          houseProps.lineColor = run.colors.lineColor;
          houseProps.rainbowLines = run.colors.rainbowLines;
          houseProps.backgroundColor = run.colors.backgroundColors[0] ?? pIn.backgroundColor;
        }
        lendHouseBalls(run);
        houseProps.showGlow = false;
        houseProps.showWallGlow = false;
        houseProps.reactiveBackground = false;
        // (the run's start: every line of the field is struck once, heavy as the clip opens and settling; rings that stand
        // close are struck less, so they stay apart: houseFeed.ts `houseStart()`, `houseStartWeight()`; a run that loops is
        // struck again at every seam, the swell rising into it, so a loop's last frame meets its first: `houseSeamStart()`)
        const houseSeams = engine.getLoopSeams();
        const houseStruck = houseSeamStart(engine.getElapsedMs(), houseSeams?.lastMs, houseSeams?.nextMs, !!pIn.isStarted);
        let houseGap = Infinity;
        if (houseStruck > 0) {
          const rings = engine.getCircularWalls();
          for (let i = 1; i < rings.length && i < 64; i++) houseGap = Math.min(houseGap, Math.abs(rings[i].radius - rings[i - 1].radius) || Infinity);
        }
        houseProps.wallThickness = houseStartWeight(clipLine(Math.min(sizeRef.current.width, sizeRef.current.height)), houseStruck, houseGap);
        p = houseProps;
        const look = themeLookNow();
        beginHead(head, clipInk(look.backgroundType === "image" ? null : (look.backgroundColors[0] ?? p.backgroundColor)), labelsRef.current?.locale, engine.getElapsedMs());
      } else endHead();
      if (!house) returnHouseBalls();
      publishHead(canvas, house ? head : null);
      // --- plate-redesign --- the ring family (Classic, Accumulation, Multiply, Countdown, Shatter, Color Match) in the house
      // look: its renderers read the frame's look from ringHouseRenderer.ts, and a break shakes nothing
      const houseRing = house && isHouseRingMode(engine.getCurrentModeName());
      // --- plate-redesign --- captions drawn over the picture: not those of a planned clip in the house look, whose words are the
      // head block's (lib/bot/clipDoor.ts), so that clip shows the mode's own count, verdict and full-size picture
      const captionsOver = house && captionsAtHead(captionsRef.current?.captions) ? null : captionsRef.current;
      const houseLook = house ? beginHouse(Math.min(sizeRef.current.width, sizeRef.current.height), p.circleColor, themeLookNow().backgroundColors[0], p.isStarted ? engine.getElapsedMs() : Infinity, engine.getLoopSeams()) : null;
      openHouseView(ctx, null); // --- plate-redesign --- (the last frame's view goes; the race and the runner open theirs with their camera)
      if (!house) endHouse();
      else houseSides(labelsRef.current?.houseWords); // --- plate-redesign --- (the contests between sides: the page's words for their colours' names and labels, sideHouse.ts)
      // (Grow, Lines, Paint and Portal in the look: their renderers read the same frame; growRenderer.ts, linesRenderer.ts, paintRenderer.ts, portalRenderer.ts)
      const houseEscape = house && (engine.isGrowMode() || engine.isLinesMode() || engine.isPaintMode() || engine.isPortalMode());
      if (houseRing && cam.settings.screenShake > 0) {
        Object.assign(houseCamera, cam.settings);
        houseCamera.screenShake = 0;
        cam.settings = houseCamera;
      }
      // (Portal's escape too: its ring opens, nothing shakes)
      if (house && engine.isPortalMode() && cam.settings.screenShake > 0) {
        Object.assign(houseCamera, cam.settings);
        houseCamera.screenShake = 0;
        cam.settings = houseCamera;
      }
      cam.frame(engine, frameMs, !p.isPaused && !!p.isStarted && !held); // --- camera: shake on wall breaks, slow motion on near misses, the replay at the end
      // --- string-battle-alive --- the duel: a slow-motion dip at every cut (the final one longer), its balls drawn between steps
      if (engine.isStringBattleMode()) {
        const duelView = engine.getStringBattleView();
        cam.modeSlowView = duelView.duel;
        const cue = duelLayer.frame(duelView);
        if (cue) cam.dip(cue.dipMs, cue.factor);
      } else cam.modeSlowView = false;
      // --- fl-heavy --- (Stop The World) Fight League's hit stop: a heavy hit freezes the page camera for 90 real ms (150 on
      // the lethal blow) at factor 0.05, already slowed on the frame after the cue (ramp-in 0) – the engine's clock and its
      // fixed steps are untouched; bodies do not glide here, so modeSlowView stays false. The lethal cue starts the noir ink
      // flip's real clock (flRender.koStopMs), every cue the heavy hit's (flRender.heavyStopMs).
      // --- merge-ring-staged --- the final form's merge plays in slow motion (the camera's dip; the engine's clock is untouched)
      if (engine.isMergeRingMode()) {
        const mrCamView = engine.getMergeRingView();
        // (review fix B4) from the final merge on, its balls are drawn between steps: the dip runs a step only every few frames
        cam.modeSlowView = mrCamView.finalMs >= 0;
        const cue = mergeRingLayer.cameraCue(mrCamView);
        if (cue) cam.dip(cue.dipMs, cue.factor);
      }
      if (engine.isFightLeagueMode()) {
        flKoStopMs += frameMs;
        flHeavyStopMs += frameMs;
        const cue = flLayer.cameraCue(engine.getFightLeagueView(), flReduced, flHeavyStopMs, cam.slowMotion); // (--- heavy-rules --- under the heavy rules the stops keep a gap, and none runs with Slow motion off)
        if (cue) {
          cam.dip(cue.dipMs, cue.factor, cue.rampInMs);
          flHeavyStopMs = 0;
          if (cue.lethal) flKoStopMs = 0;
        }
      }
      elapsedRef.current += frameMs;
      const time = elapsedRef.current;
      // --- camera --- while the escape replay plays, the recorded walls and balls are drawn instead of the live ones;
      // with slow motion on, the balls and walls between the last two physics steps (a slowed clock runs a step only
      // every few frames, so the raw positions would stand still and jump)
      const replay = cam.replayView();
      const slow = replay ? null : cam.slowView(engine, accumulator / 16.666);
      // --- merge-ring-staged --- (review fix B4) the final merge's flash, halos and pulse at the time the balls are drawn at
      mergeRingLayer.timeOffsetMs = slow && engine.isMergeRingMode() ? -(1 - Math.max(0, Math.min(1, accumulator / 16.666))) * 16.666 : 0;
      const walls = replay ? replay.walls : slow ? slow.walls : engine.getCircularWalls();
      const rotations = replay ? replay.rotations : slow ? slow.rotations : engine.getWallRotations();
      const broken = replay ? replay.broken : engine.getBrokenWalls();
      const drawnBalls = replay ? replay.balls : slow ? slow.balls : engine.getBalls();
      const circleAlpha = (a: number) => {
        const { r, g, b } = circleRgbRef.current;
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      };

      /** Colour for wall `index`, optionally with alpha and (for gradient mode) an angle. */
      // --- plate-redesign --- the house look: the next ring to break is the wall colour, the others wait, mixed 38 % into
      // the ground (a mode of one wall: that wall)
      let houseNext = 0;
      if (house) while (houseNext < walls.length - 1 && broken.has(houseNext)) houseNext++;
      const houseGround = themeLookNow().backgroundColors[0] ?? CLIP.ground;
      const houseWaiting = house ? clipWaiting(p.circleColor, houseGround) : "";
      const wallColor = (index: number, alpha?: number, angle?: number) => {
        if (house && !p.rainbowWalls) {
          // (Shatter: an ordered series, the ramp from the innermost ring out)
          // (the Conveyor Belt's rings and walls, the Multipliers board's: none of them waits its turn, each is the wall colour)
          const c = houseRing && engine.isShatterMode() ? houseShatterColor(index, walls.length) : index === houseNext || walls.length <= 1 || engine.isConveyorMode() || engine.isMultipliersMode() ? p.circleColor : houseWaiting;
          return alpha !== undefined ? clipAlpha(c, alpha) : c;
        }
        if (!p.rainbowWalls) return alpha !== undefined ? circleAlpha(alpha) : p.circleColor;
        if (p.rainbowWallMode === "gradient" && angle !== undefined) {
          const hue = Math.floor((((0.03 * time) % 360) + (angle / TWO_PI) * 360) % 360);
          return alpha !== undefined ? `hsla(${hue}, 100%, 60%, ${alpha})` : `hsl(${hue}, 100%, 60%)`;
        }
        const hue = Math.floor((((0.05 * time) % 360) + (walls.length > 1 ? (index / walls.length) * 360 : 0)) % 360);
        return alpha !== undefined ? `hsla(${hue}, 100%, 60%, ${alpha})` : `hsl(${hue}, 100%, 60%)`;
      };

      // --- world --- the renderers' raster scale follows the window (resize() above)
      illusionRender.dpr = scale;
      sbRender.dpr = scale;
      scRender.dpr = scale; // --- string-circle --- (the fans' hairlines and the title's sprite)
      plRender.dpr = scale;
      tyRender.dpr = scale; // --- odd-territory --- (the board's and trails' layers)
      mazeRender.dpr = scale; // --- odd-maze --- (the walls' and the paint's layers)
      lcRender.dpr = scale; // --- land-claim --- (the arena's layer)
      starRender.dpr = scale; // --- chord-stars --- (the chord layer)
      // Background
      // --- stage-edge --- the whole backing store, in device px (was: the world's px at the drawing scale, which also took the
      // canvas' device width for a world width). A world drawn below 1 device px per px ends a fraction of a pixel short of the
      // canvas – a stage under 800 px wide, a split-screen arena – and a column no frame paints collects the live watermark
      // until it shows as white specks. A gradient or a picture (below) still ends at the world: its hair is this flat colour
      ctx.fillStyle = p.backgroundColor;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      const size = sizeRef.current;
      // --- themes: a gradient or picture background over the solid fill (the reactive flashes below still land on top)
      const themeLook = themeLookNow();
      if (themeLook.backgroundType !== "solid") bgPainter().paint(ctx, size.width, size.height, backgroundLook(), scale);
      setCanvasData("background", themeLook.backgroundType === "image" && !bgImageRef.current ? "solid" : themeLook.backgroundType);
      setCanvasData("particleStyle", engine.getParticleStyle());
      // --- end themes
      // --- fl-overhaul --- (Stage 3) Fight League's stage over the background (lilac or night; the theme stage keeps the theme)
      if (engine.isFightLeagueMode()) flLayer.drawBackdrop(ctx, engine.getFightLeagueView(), size.width, size.height, scale);
      flLayerRef.current = engine.isFightLeagueMode() ? flLayer : null;
      // --- end fl-overhaul ---
      // --- video-beats --- the imported video, dimmed, over the background and under everything else (on the simulation clock)
      // (--- beat-drop --- Beat Drop paints its own nearly opaque scene first: there the video goes over that backdrop, below)
      const videoLayer = videoLayerRef.current;
      const videoOn = !!videoLayer?.isActive();
      if (videoOn && !engine.isBeatDropMode()) videoLayer!.draw(ctx, size.width, size.height, engine.getElapsedMs() / 1000, !p.isPaused && !!p.isStarted, !!offline);
      // The run's seed (data-seed), for tools and the smoke test: a found run is the one the page restarts.
      setCanvasData("seed", String(engine.getSeed()));
      const cx = size.width / 2;
      const cy = size.height / 2;
      const arena = (Math.min(size.width, size.height) / 2) * 0.85;

      if (p.reactiveBackground) {
        const hits = engine.getWallHits();
        const obstacleHits = engine.getObstacleHits();
        const nowMs = Date.now();
        const maxR = 0.7 * Math.max(size.width, size.height);
        const hueBase = 0.05 * time;
        let drawn = 0;
        const flash = (angle: number, age: number) => {
          const alpha = (1 - age / 400) * 0.15;
          const hue = Math.floor(((180 * angle) / Math.PI + hueBase) % 360);
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
          grad.addColorStop(0, `hsla(${hue},100%,60%,${alpha.toFixed(3)})`);
          grad.addColorStop(0.5, `hsla(${hue},80%,40%,${(0.4 * alpha).toFixed(3)})`);
          grad.addColorStop(1, `hsla(${hue},60%,20%,0)`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, size.width, size.height);
        };
        for (let i = hits.length - 1; i >= 0 && drawn < 3; i--) {
          const hit = hits[i];
          const age = nowMs - hit.timestamp;
          if (age >= 400) continue;
          drawn++;
          flash(hit.angle, age);
        }
        // Obstacle hits (Ball Drop) flash too, coloured by where the contact sits around the centre.
        for (let i = obstacleHits.length - 1; i >= 0 && drawn < 3; i--) {
          const hit = obstacleHits[i];
          const age = nowMs - hit.timestamp;
          if (age >= 400) continue;
          drawn++;
          flash(Math.atan2(hit.y - cy, hit.x - cx), age);
        }
      }

      ctx.save();
      ctx.lineWidth = p.wallThickness;
      ctx.globalAlpha = house ? 1 : 0.6; // (--- plate-redesign --- the house look's lines are their colour, not a share of it)
      ctx.save();
      const isMult = engine.isMultipliersMode(); // --- gerald-multipliers --- the board has its own scrolling camera (below)
      if (!isMult && cam.applyView(ctx, engine, p.cameraFollow, cx, cy, arena, Math.min(size.width, size.height), camXRef.current, camYRef.current)) {
        // --- camera --- zoom, shake or the replay own the view; the classic follow picks up from where it is
        camXRef.current = -cam.view.offsetX;
        camYRef.current = -cam.view.offsetY;
      } else if (p.cameraFollow && !isMult) {
        const balls = drawnBalls;
        if (balls.length > 0) {
          const b = balls[0];
          const limit = 0.5 * arena;
          const tx = Math.max(-limit, Math.min(limit, cx - b.x));
          const ty = Math.max(-limit, Math.min(limit, cy - b.y));
          camXRef.current += (tx - camXRef.current) * 0.08;
          camYRef.current += (ty - camYRef.current) * 0.08;
          ctx.translate(camXRef.current, camYRef.current);
        }
      } else {
        camXRef.current = 0;
        camYRef.current = 0;
        if (isMult) {
          // --- gerald-multipliers --- no zoom or shake on the board: the view stays the board's own
          cam.view.offsetX = 0;
          cam.view.offsetY = 0;
          cam.view.scale = 1;
        }
      }
      // --- odd-territory --- a bomber's blast jolts the board (the camera's own Screen Shake shakes it instead while that is on)
      if (engine.isTerritoryMode() && !(cam.settings.screenShake > 0) && tyLayer.blastJolt(engine.getTerritoryView(), engine.getElapsedMs(), Math.min(size.width, size.height), tyJolt)) ctx.translate(tyJolt.x, tyJolt.y);
      // --- string-battle-alive --- every cut of the duel punches the camera 4 px away from the cutter
      if (engine.isStringBattleMode() && !house /* --- plate-redesign --- (the house look punches nothing) */ && duelLayer.punch(engine.getStringBattleView(), engine.getElapsedMs(), duelPunch)) ctx.translate(duelPunch.x, duelPunch.y);
      // --- gerald-glass --- Glass Smash scrolls the world down the shaft with its own camera: the view Camera Follow or the
      // cinematic camera set up above is dropped (back to the state saved before it, saved again for the camera restore).
      const glassView = engine.isGlassMode() ? engine.getGlassView() : null;
      if (glassView) {
        ctx.restore();
        ctx.save();
        applyGlassCamera(ctx, glassView);
      }
      // --- jdm-race --- the race scrolls down its track with its own camera, like Glass Smash (the view set up above is dropped)
      const raceView = engine.isRaceMode() ? engine.getRaceView() : null;
      if (raceView) {
        ctx.restore();
        ctx.save();
        raceLayer.applyCamera(ctx, raceView, raceRef.current); // (--- plate-redesign --- the options: the house look centres the corridor when the standings and the map are off)
      }
      // --- jdm-rhythm-runner --- the Beat Runner scrolls sideways with the square (its own camera, like the race)
      const rrView = engine.isRunnerMode() ? engine.getRunnerView() : null;
      const pdView = engine.isPaddleMode() ? engine.getPaddleView() : null;
      if (rrView) {
        ctx.restore();
        ctx.save();
        rrLayer.applyCamera(ctx, rrView);
      }
      // --- gerald-journey --- the Journey scrolls down its stages with its own camera, like Glass Smash (the view set up above is dropped)
      const journeyView = engine.isJourneyMode() ? engine.getJourneyView() : null;
      if (journeyView) {
        ctx.restore();
        ctx.save();
        journeyLayer.applyCamera(ctx, journeyView);
      }
      // --- beat-drop --- Beat Drop draws its own dark scene and follows the ball with its own critically damped camera (the view
      // set up above is dropped; the cinematic camera's shake still applies); the frame is drawn at the engine's time plus the
      // leftover accumulator, so the ball and the pads move sub-frame smoothly at any playback speed
      const bdView = engine.isBeatDropMode() ? engine.getBeatDropView() : null;
      if (bdView) {
        ctx.restore();
        bdLayer.beginFrame(bdView, engine.getElapsedMs(), accumulator);
        bdLayer.drawBackdrop(ctx, bdView, size.width, size.height);
        if (videoOn) videoLayer!.draw(ctx, size.width, size.height, engine.getElapsedMs() / 1000, !p.isPaused && !!p.isStarted, !!offline); // --- video-beats --- (over Beat Drop's backdrop)
        ctx.save();
        bdLayer.applyCamera(ctx, bdView, cam.shakeNow());
        if (teamsRef.current !== bdTeams) {
          bdTeams = teamsRef.current;
          bdRender.teamColors = bdTeams ? bdTeams.roster.map((team) => team.color) : [];
        }
        bdRender.wallThickness = p.wallThickness;
        bdRender.showWallGlow = p.showWallGlow;
        bdRender.showTrail = bdView.settings.trail && p.showTrails;
        bdRender.trailThickness = p.trailThickness;
        bdRender.colorTrail = p.colorTrail;
        bdRender.ballColor = drawnBalls[0]?.color ?? "#ffffff";
      }
      // --- gerald-multipliers --- the multipliers board scrolls down with its lowest ball (the mode's own, simulation-timed camera)
      const multBoard = isMult ? engine.getMultipliersView() : null;
      const multView = engine.getMultiplierView();
      const unlimitedView = engine.getUnlimitedView(); // --- unlimited ---
      const multLabels = (labelsRef.current ?? DEFAULT_LABELS).multipliers ?? DEFAULT_MULTIPLIER_LABELS;
      const multTop = multBoard ? multBoard.cameraY : 0;
      const multBottom = multTop + size.height;
      if (multBoard) ctx.translate(0, -multBoard.cameraY);
      // --- end gerald-multipliers ---

      // --- jdm-illusions --- the Circle Illusion's view, and this frame's wobbly walls: new contacts, the simulation time, the amount
      const illusionView = engine.isIllusionMode() ? engine.getIllusionView() : null;
      const plView = engine.isPowerLayersMode() ? engine.getPowerLayersView() : null; // --- odd-power-layers ---
      // --- plate-redesign --- Power Layers in the house look: the field from its ceiling bar down is drawn larger, as tall
      // as the whole field (the band above the bar held the old look's pills). Draw only, and not while a hand edits
      // something on the picture: pointers are mapped to the world as it is.
      const plZoom = plView && house && !replay && !obstacleEditingRef.current ? powerHouseZoom(plView.field, Math.min(size.width, size.height)) : null;
      plRender.zoom = plZoom ? plZoom.k : 1;
      if (plZoom && plZoom.k > 1) {
        ctx.translate(plZoom.x, plZoom.y);
        ctx.scale(plZoom.k, plZoom.k);
      }
      // --- plate-redesign --- String Battle's ring and the Maze in the house look: the field larger, or beside its list (houseView.ts)
      const fieldView = houseLook && !replay && !obstacleEditingRef.current && !captionsOver ? houseFieldView(engine, size.width, size.height, clipLine(Math.min(size.width, size.height))) : null;
      // (the modes of one ring – the ring family, Grow, Lines, Paint and Portal –: the ring as wide as the words over it are set.
      // The frame's side is the square's in the world's px, so every reach stays a share of the picture and inside it)
      const ringView = (houseRing || houseEscape) && houseLook && !obstacleEditingRef.current && !captionsOver ? houseRingsView(engine.getWallBaseRadii(), cx, cy, Math.min(size.width, size.height), clipLine(Math.min(size.width, size.height)), engine.isMultiplyModeActive()) : null;
      // (Collision Playground's closed stage and Brick Smash's box: laid out small in the square to keep room for the pour and the old counters)
      const stageView =
        houseLook && !replay && !obstacleEditingRef.current && !captionsOver
          ? engine.isCollideMode()
            ? collideHouseZoom(engine.getCollideView(), Math.min(size.width, size.height))
            : engine.isBrickRebuildMode()
              ? brickHouseZoom(engine.getBrickRebuildView(), Math.min(size.width, size.height))
              : engine.isBeatMachineMode()
                ? beatMachineHouseZoom(engine.getBeatMachineView(), Math.min(size.width, size.height)) // (the marble machine: as wide as the words over it)
                : engine.isSpiralGlassMode()
                  ? spiralHouseView(engine.getSpiralGlassView().layout, clipLine(Math.min(size.width, size.height)))
                  : null
          : null;
      // (none of these: the race's and the runner's own view, opened with their camera above, stays)
      const houseView = fieldView ?? ringView ?? stageView;
      if (houseView) openHouseView(ctx, houseView);
      if (fieldView) sbRender.dpr = mazeRender.dpr = scale * fieldView.k;
      if (ringView && houseLook) {
        houseLook.side /= ringView.k;
        houseProps.wallThickness /= ringView.k;
      }
      // (a ball that leaves the ring narrows into the picture's edge, not cut by it: houseFeed.ts `houseEdgeRoom()`)
      if (houseRing || houseEscape) {
        const k = ringView?.k ?? 1;
        setHouseEdge(cx - cx / k, cy - cy / k, cx + cx / k, cy + cy / k);
      } else setHouseEdge();
      const vortexView = engine.isVortexMode() ? engine.getVortexView() : null; // --- gerald-vortex ---
      const bullseyeView = engine.isBullseyeMode() ? engine.getBullseyeView() : null; // --- gerald-bullseye ---
      const mergeRingView = engine.isMergeRingMode() ? engine.getMergeRingView() : null; // --- merge-ring ---
      const swarmRun = engine.isMultiplyModeActive() ? engine.getMultiplyView() : null; // --- multiply-race ---
      const swarmView = swarmRun && house ? restingSwarm(swarmRun, engine.config) : swarmRun; // --- plate-redesign --- (its limit stands before the start too)
      const spiralGlassView = engine.isSpiralGlassMode() ? engine.getSpiralGlassView() : null; // --- spiral-glass ---
      const songRingView = engine.isSongRingMode() ? engine.getSongRingView() : null; // --- song-ring ---
      const sandPlateView = engine.isSandPlateMode() ? engine.getSandPlateView() : null; // --- sand-plate ---
      const blueprintView = engine.isBlueprintMode() ? engine.getBlueprintView() : null; // --- blueprint ---
      const conveyorView = engine.isConveyorMode() ? engine.getConveyorView() : null; // --- gerald-conveyor ---
      const orbView = engine.isOrbGridMode() ? engine.getOrbGridView() : null; // --- orb-grid ---
      // --- orb-rhythm --- the frame's simulation time: what the page has fed the engine, a step behind (the step that made the sound)
      const orbT = orbView ? orbRenderTimeMs(engine.getElapsedMs(), engine.getStepRemainderMs(), accumulator, orbView.stepMs, orbView.finished ? orbView.finishedMs : -1) : 0;
      const flView = engine.isFightLeagueMode() ? engine.getFightLeagueView() : null; // --- fight-league ---
      // --- fl-overhaul --- (Stage 3) Fight League's world: the mode's own shake (none while the camera's Screen Shake is on) and
      // the field drawn at its display scale; the options the layer reads this frame (full every recording and export)
      if (flView) {
        const recordingNow = recordingRef.current || !!offline;
        if (recordingNow) flLite = false;
        else if (!flLite && fpsRef.current < 38) flLite = true;
        else if (flLite && fpsRef.current > 52) flLite = false;
        flRender.dpr = scale;
        flRender.quality = flLite ? "lite" : "full";
        flRender.reducedMotion = flReduced;
        flRender.cameraShake = cam.settings.screenShake > 0;
        flRender.debug = flDebug;
        flRender.koStopMs = flView.rules === "heavy" && !cam.slowMotion ? Infinity : flKoStopMs; // --- fl-heavy --- (--- heavy-rules --- no stop ran with Slow motion off: not an earlier run's clock)
        flRender.heavyStopMs = flHeavyStopMs;
        flRender.labels = (labelsRef.current ?? DEFAULT_LABELS).fightLeague ?? DEFAULT_FIGHT_LEAGUE_LABELS;
        // --- heavy-rules --- the frame the house look is laid out for: the clip's while one is made, else the stage's, which has the
        // clip's shape (a phone's open sheet shows the square alone, under a strip); and whether the clip asks its question
        const flOut = exportSizeRef.current;
        flLayer.tall = flOut ? !headPlace(flOut.width, flOut.height).strip : frameLayer ? frameLayer.hasBar() : !headPreview(size.width, size.height, Math.min(size.width, size.height), cy).overSquare;
        flLayer.clip = !!flOut;
        flLayer.question = !!houseHookRef.current || !!loopHudRef.current;
        flLayer.applyWorld(ctx, flView, flRender, Math.min(size.width, size.height));
      }
      // --- end fl-overhaul ---
      const hoopsView = engine.isHoopsMode() ? engine.getHoopsView() : null; // --- bead-hoops ---
      const wobbleAmount = bmLayer.wobble(wobbleAmountRef.current, engine.getBounceMathView()); // --- bounce-math --- (a rule's wobble)
      wobble.beginFrame(engine.getWallContacts(), engine.getElapsedMs(), illusionView ? Math.max(wobbleAmount, illusionView.intrinsicWobble) : wobbleAmount);

      let conicCache: { time: number; alpha: number | undefined; gradient: CanvasGradient } | null = null;
      const conicGradient = (alpha?: number) => {
        if (conicCache && conicCache.time === time && conicCache.alpha === alpha) return conicCache.gradient;
        const g = ctx.createConicGradient(0, cx, cy);
        const base = (0.03 * time) % 360;
        for (let i = 0; i <= 16; i++) {
          const t = i / 16;
          const hue = Math.floor((base + 360 * t) % 360);
          g.addColorStop(t, alpha !== undefined ? `hsla(${hue},100%,60%,${alpha})` : `hsl(${hue},100%,60%)`);
        }
        conicCache = { time, alpha, gradient: g };
        return g;
      };
      // --- review fix (recording-export) --- a thousand rings (a link's wc=3000; the physics runs up to LIVE_RING_LIMIT): about one per pixel of
      // the band is drawn (ringLod.ts) and, in one colour (the gradient or a solid colour), all of them as one path, one stroke
      const ringStride = ringDrawStride(walls.length, arena);
      // --- ring-escape --- Classic's rainbow by ring (a colour per ring, red outside to cyan inside) instead of the wall colour
      const ringRainbow = !!ringEscapeRef.current?.rainbow && !engine.isShatterMode();
      const ringBatch = ringStride > 1 && !(p.rainbowWalls && p.rainbowWallMode !== "gradient") && !ringRainbow /* --- ring-escape --- */ ? new Path2D() : null;
      const strokeArc = (index: number, radius: number, from: number, to: number, alpha?: number) => {
        if (ringBatch && alpha === undefined && !wobble.active(index)) {
          ringArc(ringBatch, cx, cy, radius, from, to, true); // --- ring-arc --- (D3 review: a full turn as the whole circle)
          return;
        }
        ctx.strokeStyle = ringRainbow ? ringRainbowColor(index, walls.length, alpha) /* --- ring-escape --- */ : p.rainbowWalls && p.rainbowWallMode === "gradient" ? conicGradient(alpha) : wallColor(index, alpha);
        if (wobble.strokeArc(ctx, index, cx, cy, radius, from, to)) return; // --- jdm-illusions --- a wobbling wall follows its displacement wave
        ctx.beginPath();
        ringArc(ctx, cx, cy, radius, from, to); // --- ring-arc --- (D3 review) a ring without gaps: Chromium dropped a turned full turn on about 1.5 % of frames
        ctx.stroke();
      };

      const isShatter = engine.isShatterMode();
      const shatterSegments = isShatter ? engine.getShatterSegments() : null;
      const shatterView = isShatter ? engine.getShatterView() : null; // --- shatter-demolition --- (the collapse after the escape)
      const simMs = engine.getElapsedMs();
      const sectorBatch = ringBatch && isShatter ? new Path2D() : null; // --- review fix (recording-export) --- (Shatter's segments of thousands of rings: one fill)

      // --- ring-looks --- Classic: the ring the ball is in lit in its own colour, under the rings (ringModesRenderer.ts). Not in
      // the Ring Escape poster's pure black look (its rainbow by ring), a loop clip, a roster's race or a replay.
      let classicRings = engine.getCurrentModeName() === "classic" && !isShatter && !ringRainbow && !loopHudRef.current && !teamLayer.isActive() && !replay ? engine.getRingEscapeView() : null;
      if (house) classicRings = null; // --- plate-redesign --- (the house look: no lit floor, halo or shock ring: flat)
      const classicRingColor = (index: number) => wallColor(index);
      if (classicRings && classicRings.escaped < walls.length && classicRings.outMs < 0) {
        const k = classicRings.escaped;
        drawClassicFloor(ctx, cx, cy, walls[k].radius, classicRingColor(k), walls.length > 1 && k === walls.length - 1, engine.getElapsedMs());
      } else if (classicRings && walls.length > 0 && classicRings.escaped >= walls.length) {
        drawEndGhost(ctx, cx, cy, walls[walls.length - 1].radius, classicRingColor(walls.length - 1)); // --- end-ghost --- (review fix B2) the last ring under ESCAPED!
      }
      // --- shatter-demolition --- the ring the ball is digging through lit from inside in its colour (Classic's light), and once
      // the last ring has fallen the outer ring's ghost under the banner
      if (isShatter && shatterView && walls.length > 0 && !loopHudRef.current && !replay && !house /* --- plate-redesign --- */) {
        if (shatterView.escapedMs < 0) {
          const k = Math.min(walls.length - 1, shatterView.ringsOut);
          drawClassicFloor(ctx, cx, cy, walls[k].radius, wallColor(k), walls.length > 1 && k === walls.length - 1, simMs);
        } else if (collapseDone(shatterView)) drawEndGhost(ctx, cx, cy, walls[walls.length - 1].radius, wallColor(walls.length - 1));
      }

      // --- plate-redesign --- the house look: a ring that was just struck is drawn heavier whole, settling with the struck
      // stretch (not the batched thousands of rings, not a replay: the contact log is the live run's)
      const houseRung = house && !replay && !ringBatch && walls.length <= 64 ? houseRingsStruck(engine.getWallContacts(), simMs, walls.length, houseRungOf) : null;
      // Walls
      for (let i = 0; i < walls.length; i++) {
        // --- plate-redesign --- (the house look's last frame: Accumulation's ring was left through its gap, not broken, so
        // it stands as it stood, the gap where the ball went out: it stops turning there)
        const stands = houseRing && i === 0 && engine.isAccumulationMode() && broken.has(0);
        if (i === 0) houseStandRot = stands ? (Number.isNaN(houseStandRot) ? rotations[0] || 0 : houseStandRot) : NaN;
        if (house && broken.has(i) && engine.isPortalMode()) continue; // (--- plate-redesign --- Portal's ghost keeps its exits open: portalRenderer.ts)
        if (broken.has(i) && !stands) {
          // --- plate-redesign --- the house look keeps a broken ring as a ghost: a 3 px line where it stood, so the last
          // frame still shows what was there (not Shatter's bricks: its shards are its own; not thousands of rings; not
          // Countdown's tiles or Color Match's segments, whose own ghosts keep the gaps between them)
          if (house && !isShatter && ringStride <= 1 && walls.length <= 64 && !(houseRing && i === 0 && (engine.isCountdownMode() || engine.isColorMatchMode()))) {
            ctx.save();
            ctx.strokeStyle = CLIP.ghost;
            ctx.lineWidth = houseLook ? houseLook.hair : clipHair(Math.min(size.width, size.height));
            ctx.beginPath();
            ringArc(ctx, cx, cy, walls[i].radius, 0, TWO_PI);
            ctx.stroke();
            ctx.restore();
          }
          continue;
        }
        if (ringStride > 1 && !ringDrawn(i, walls.length, ringStride)) continue; // --- review fix (recording-export) ---
        // --- plate-redesign --- (the house look: Countdown's tiles and Color Match's segments are the ring, a done one its ghost: no wall under them)
        if (houseRing && i === 0 && (engine.isCountdownMode() || engine.isColorMatchMode())) continue;
        const wall = walls[i];
        const rot = stands ? houseStandRot : rotations[i] || 0; // (--- plate-redesign --- the ring that stands at the end)
        if (houseRung) ctx.lineWidth = p.wallThickness * (1 + HOUSE_HIT_RING * (houseRung[i] || 0)); // (--- plate-redesign --- a struck ring answers whole: ringHouseRenderer.ts `houseRingsStruck()`)
        if (isShatter && shatterSegments && shatterSegments[i]) {
          if (shatterView && simMs >= ringFallStartMs(shatterView, i)) continue; // --- shatter-demolition --- (falling: shatterRenderer.ts draws it)
          const thickness = shatterBand(walls, p.wallThickness); // --- shatter-demolition --- (as thick as the rings' spacing allows)
          for (const seg of shatterSegments[i]) {
            if (seg.hp <= 0) continue;
            const inset = (seg.endAngle - seg.startAngle) * SHATTER_INSET; // --- shatter-demolition --- (bricks, not dashes)
            const a0 = seg.startAngle + rot + inset / 2;
            const a1 = seg.endAngle + rot - inset / 2;
            const mid = (a0 + a1) / 2;
            const rIn = wall.radius - thickness / 2;
            const rOut = wall.radius + thickness / 2;
            if (sectorBatch && !wobble.active(i)) {
              // --- review fix (recording-export) --- (the gradient's hue by angle, as the conic gradient of the fill below)
              sectorBatch.moveTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
              sectorBatch.arc(cx, cy, rOut, a0, a1);
              sectorBatch.lineTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn);
              sectorBatch.arc(cx, cy, rIn, a1, a0, true);
              sectorBatch.closePath();
              continue;
            }
            ctx.globalAlpha = house ? 1 : 0.85; // (--- plate-redesign --- a brick is its colour)
            ctx.fillStyle = wallColor(i, undefined, p.rainbowWalls && p.rainbowWallMode === "gradient" ? ((mid % TWO_PI) + TWO_PI) % TWO_PI : undefined);
            if (wobble.fillSector(ctx, i, cx, cy, rIn, rOut, a0, a1, wall.radius)) continue; // --- jdm-illusions ---
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
            ctx.arc(cx, cy, rOut, a0, a1);
            ctx.lineTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn);
            ctx.arc(cx, cy, rIn, a1, a0, true);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          // The wall between the gaps (sorted, starting in [0, 2π)); a last gap across 0 (ending above 2π) moves the start past its end.
          const c0 = gapWrap(wall.gaps);
          let cursor = c0;
          for (const gap of wall.gaps) {
            const start = gap.startAngle + rot;
            if (start > cursor + rot) strokeArc(i, wall.radius, cursor + rot, start);
            cursor = gap.endAngle;
          }
          if (cursor < TWO_PI + c0) strokeArc(i, wall.radius, cursor + rot, TWO_PI + c0 + rot);
        }
      }
      if (houseRung) ctx.lineWidth = p.wallThickness;
      if (ringBatch) {
        // --- review fix (recording-export) --- the batched rings (and Shatter's segments), in the walls' alpha and colour
        ctx.strokeStyle = p.rainbowWalls ? conicGradient() : p.circleColor;
        ctx.stroke(ringBatch);
        if (sectorBatch) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = p.rainbowWalls ? conicGradient() : p.circleColor;
          ctx.fill(sectorBatch);
        }
      }
      ctx.globalAlpha = 1;
      // --- shatter-demolition --- the cracks and chips on the standing segments, the shards of a break and the collapse after the
      // escape (shatterRenderer.ts), on the simulation clock
      if (isShatter && shatterSegments && shatterView) {
        const thickness = shatterBand(walls, p.wallThickness); // --- shatter-demolition --- (as thick as the rings' spacing allows)
        drawShatterDamage(ctx, shatterSegments, walls, rotations, thickness, cx, cy, simMs, shatterView);
        drawShatterShards(ctx, shatterSegments, walls, rotations, thickness, cx, cy, simMs, shatterView, (ring, angle) => wallColor(ring, undefined, p.rainbowWalls && p.rainbowWallMode === "gradient" ? ((angle % TWO_PI) + TWO_PI) % TWO_PI : undefined));
      }
      // --- ring-looks --- Classic: the ring just broken thrown out as a shock ring in its colour, on the simulation clock
      if (classicRings && classicRings.escaped > 0 && classicRings.escaped <= walls.length) {
        const k = classicRings.escaped - 1;
        drawRingBurst(ctx, cx, cy, walls[k].radius, classicRingColor(k), engine.getElapsedMs() - (classicRings.outMs >= 0 ? classicRings.outMs : classicRings.enteredMs));
      }
      // --- plate-redesign --- the ring family in the house look: a bounce swells the stretch of the ring it struck, and a ring
      // that breaks flashes, flies apart in flat pieces and throws one 3 px ring (ringHouseRenderer.ts; the bricks, the tiles
      // and the segments of Shatter, Countdown and Color Match have their own events)
      if (houseRing && houseLook && !replay && !isShatter) {
        houseBreaks.note(broken, simMs);
        houseBreaks.draw(ctx, walls, cx, cy, simMs, houseLook);
        // (Countdown's tiles flash on their own; Color Match's segments swell like a ring, but not one the hit has matched)
        if (engine.isColorMatchMode()) {
          const segments = engine.getColorMatchSegments();
          drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook, (w, angle) => w !== 0 || houseMatchGone(segments, angle - (rotations[0] || 0)), (angle) => houseMatchSpan(segments, angle, rotations[0] || 0));
        } else if (!engine.isCountdownMode()) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);
      } else houseBreaks.clear();

      // Obstacles (pegs, bars and straight walls – Ball Drop) in the wall colour; recent hits glow like the walls.
      const obstacles = engine.getObstacles();
      // --- plate-redesign --- Ball Drop in the house look: the board bone and flat, a struck peg in its note's colour (dropRenderer.ts)
      const dropHouse = houseLook && engine.isDropMode() ? houseLook : null;
      if (dropHouse) {
        dropHouseNotes.note(engine.getDropView(), obstacles, engine.getBalls(), engine.getDropSettings().sizeVariation);
        drawDropHouse(ctx, engine.getDropView(), obstacles, dropHouseNotes, dropHouse);
      } else if (house && journeyView) {
        // --- plate-redesign --- (the Journey in the house look: its layer draws the pegs and walls with the stages, each in the colour of its place on the way: journeyHouseRenderer.ts)
      } else if (houseLook && bullseyeView) {
        // --- plate-redesign --- Bullseye in the house look: the walls and the floor bone, the pegs and bumpers flat, the board a
        // target on the floor, the launcher (bullseyeRenderer.ts; the old pass and the layer's drawWorld() draw nothing then)
        bullseyeHouseNotes.note(bullseyeView, engine.getObstacleHits());
        drawBullseyeHouse(ctx, bullseyeView, bullseyeHouseNotes, houseLook);
      } else if (obstacles.length > 0) {
        const nowMs = Date.now();
        if (obstacleHitAges.length < obstacles.length) obstacleHitAges = new Float64Array(obstacles.length);
        obstacleHitAges.fill(Infinity, 0, obstacles.length);
        if (p.showWallGlow) {
          for (const hit of engine.getObstacleHits()) {
            const age = nowMs - hit.timestamp;
            if (hit.index < obstacles.length && age < obstacleHitAges[hit.index]) obstacleHitAges[hit.index] = age;
          }
        }
        const gradientHue = p.rainbowWalls && p.rainbowWallMode === "gradient";
        if (engine.isDropMode()) drawDropLit(ctx, engine.getDropView(), obstacles, p.wallThickness); // --- drop-lights --- every peg a ball hit keeps a glow in its colour
        ctx.save();
        ctx.lineCap = "round";
        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          const angle = gradientHue ? ((Math.atan2(o.y - cy, o.x - cx) % TWO_PI) + TWO_PI) % TWO_PI : undefined;
          const age = obstacleHitAges[i];
          const strength = age < 1000 ? 1 - (age / 1000) * (age / 1000) : 0;
          if (o.kind === "circle") {
            if (strength > 0.01) {
              for (const layer of GLOW_LAYERS) {
                ctx.globalAlpha = layer.alphaMult > 0.2 ? 0.85 : 0.5;
                ctx.fillStyle = wallColor(i, strength * layer.alphaMult, angle);
                ctx.beginPath();
                ctx.arc(o.x, o.y, o.radius + (2 + 2 * strength) * layer.widthMult, 0, TWO_PI);
                ctx.fill();
              }
            }
            ctx.globalAlpha = houseLook ? 1 : 0.9; // --- plate-redesign --- (bone is bone in the look)
            ctx.fillStyle = wallColor(i, undefined, angle);
            ctx.beginPath();
            ctx.arc(o.x, o.y, o.radius, 0, TWO_PI);
            ctx.fill();
          } else {
            segmentEndpoints(o, ends);
            const width = Math.max(o.thickness, p.wallThickness);
            if (strength > 0.01) {
              for (const layer of GLOW_LAYERS) {
                ctx.globalAlpha = layer.alphaMult > 0.2 ? 0.85 : 0.5;
                ctx.strokeStyle = wallColor(i, strength * layer.alphaMult, angle);
                ctx.lineWidth = width + (4 + 4 * strength) * layer.widthMult;
                ctx.beginPath();
                ctx.moveTo(ends.x1, ends.y1);
                ctx.lineTo(ends.x2, ends.y2);
                ctx.stroke();
              }
            }
            ctx.globalAlpha = houseLook ? 1 : 0.85; // --- plate-redesign ---
            ctx.strokeStyle = wallColor(i, undefined, angle);
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(ends.x1, ends.y1);
            ctx.lineTo(ends.x2, ends.y2);
            ctx.stroke();
          }
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }

      // --- obstacle-editor --- the creator's pegs, bumpers, blockers and spinners (ring modes), under the balls; editable while the run is not going
      const editorField = engine.getEditorObstacles();
      if (editorField) {
        obstacleRender.wallColor = wallColor;
        obstacleRender.wallThickness = p.wallThickness;
        obstacleRender.showWallGlow = p.showWallGlow;
        obstacleRender.gradient = p.rainbowWalls && p.rainbowWallMode === "gradient";
        obstacleRender.editing = obstacleEditingRef.current && !replay;
        obstacleRender.house = houseLook ? { color: p.circleColor, ground: houseGround } : null; // --- plate-redesign ---
        obstacleLayer.draw(ctx, editorField, engine.getElapsedMs(), obstacleRender);
      }
      // --- end obstacle-editor ---
      // --- gerald-exit-splat --- the splats (under the balls, turning with their rings) and the moving exits' flashes; data-exit-* / data-splat*
      exitSplatLayer.draw(ctx, engine, walls, rotations, broken, cx, cy, time, p.rainbowBall, canvas.dataset);

      // Bouncing Shapes: the box, its walls glowing on recent hits like the rings do.
      const isBox = engine.isBoxMode();
      if (isBox) {
        boxRender.wallColor = wallColor;
        boxRender.wallThickness = p.wallThickness;
        boxRender.showWallGlow = p.showWallGlow;
        boxRender.showGlow = p.showGlow;
        boxRender.showTrails = p.showTrails;
        boxRender.trailThickness = p.trailThickness;
        drawBoxArena(ctx, engine.getBoxView(), boxRender);
      }

      // Pendulum Wave: the fading trails under everything, then the rig (bar and pivots, ring, radial guides, rails or floor).
      const isPendulum = engine.isPendulumMode();
      if (isPendulum) {
        pendulumRender.wallColor = wallColor;
        pendulumRender.wallThickness = p.wallThickness;
        pendulumRender.showGlow = p.showGlow;
        const view = engine.getPendulumView();
        pendulumRender.heldMs = pendulumHold.frame(view, !p.isPaused && p.isStarted ? frameMs : 0); // --- plate-redesign ---
        drawPendulumTrails(ctx, view, pendulumTrailPoint);
        drawPendulumRig(ctx, view, pendulumRender);
      }
      // --- chord-stars --- Chord Stars: the circle, the inner circles, the chords so far (faded with the loop), the chords being drawn
      const starView = engine.isStarChordsMode() ? engine.getStarChordsView() : null;
      if (starView) {
        starRender.wallColor = wallColor;
        starRender.rainbow = p.rainbowWalls;
        starRender.wallThickness = p.wallThickness;
        starRender.showGlow = p.showGlow;
        starRender.showWallGlow = p.showWallGlow;
        starRender.dpr = scale * (fieldView?.k ?? 1); // --- plate-redesign --- (the chords as sharp as the enlarged circle)
        starLayer.drawStage(ctx, starView, starRender);
      }

      // --- ellipse-foci --- Focus Shot: the pool (table, neon or minimal), the focus markers, the paths and the comet trails
      const efView = engine.isEllipseFociMode() ? engine.getEllipseFociView() : null;
      if (efView) {
        efRender.dpr = scale;
        efRender.wallColor = wallColor(0);
        efRender.wallThickness = p.wallThickness;
        efRender.showGlow = p.showGlow;
        efLayer.drawStage(ctx, efView, efRender);
      }
      // --- beat-machine --- Beat Machines: the machine (the panel, steps, track and dots, or the floor, lift, rail, tubes and bars)
      // drawn from the plan at the frame's own simulation time
      const machineView = engine.isBeatMachineMode() ? engine.getBeatMachineView() : null;
      const machineT = machineView ? hoopsRenderTimeMs(engine.getElapsedMs(), engine.getStepRemainderMs(), accumulator) / 1000 : 0;
      machineLayerRef.current = machineView ? machineLayer : null; // --- stage-fill --- (the recorder's bars follow the stage drawn)
      if (machineView) {
        machineRender.dpr = scale;
        machineRender.showGlow = p.showGlow;
        machineRender.background = p.backgroundColor; // --- stage-fill --- (round two, B8: the stage fills the frame on the machine's own look)
        machineRender.backgroundType = themeLookNow().backgroundType;
        machineLayer.drawStage(ctx, machineView, machineT, machineRender);
      }
      // --- wave-tank --- Wave Tank: the ridge lines back to front with the barrier among them, the wave-maker and the bells
      const waveView = engine.isWaveTankMode() ? engine.getWaveTankView() : null;
      if (waveView) {
        waveRender.dpr = scale;
        waveRender.showGlow = p.showGlow;
        waveRender.background = p.backgroundColor;
        waveLayer.drawStage(ctx, waveView, engine.getElapsedMs() / 1000, waveRender);
      }
      // --- brick-rebuild --- Brick Smash: the box (or the kaleidoscope's circle), the cached bricks, the breaks' ghosts, the paddle
      // and its capsules, the rebuild's bricks in flight and – without the loop HUD – the counters under the box
      const brView = engine.isBrickRebuildMode() ? engine.getBrickRebuildView() : null;
      if (brView) {
        // --- plate-redesign --- the house look: the built-in pictures lie on the look's own ground; a picture of the visitor's
        // own keeps the paper its colours were made for, in the square
        if (house && brickHousePaper(brView)) {
          const paperSide = Math.min(size.width, size.height);
          ctx.fillStyle = BRICK_HOUSE.paper;
          ctx.fillRect(cx - paperSide / 2, cy - paperSide / 2, paperSide, paperSide);
        }
        brRender.dpr = scale * (stageView?.k ?? 1);
        brRender.hudOn = !!loopHudRef.current;
        brRender.bricksLabel = (labelsRef.current ?? DEFAULT_LABELS).brickRebuild?.bricks;
        brRender.ballsLabel = (labelsRef.current ?? DEFAULT_LABELS).brickRebuild?.balls;
        brLayer.drawStage(ctx, brView, brRender);
      }
      // --- drawing-machine --- Drawing Machines: the wood, the paper, its trace and the rollers – or the sky, the orbits, the chords and the sun
      const drawingView = engine.isDrawingMachineMode() ? engine.getDrawingMachineView() : null;
      if (drawingView) {
        drawingRender.dpr = scale * (fieldView?.k ?? 1);
        drawingRender.showGlow = p.showGlow;
        drawingLayer.drawStage(ctx, drawingView, drawingRender);
      }
      // --- perfect-fit --- Perfect Fit: the box (or the well), its grid and the words under it, from the plan at the frame's own time
      const pfView = engine.isPerfectFitMode() ? engine.getPerfectFitView() : null;
      const pfT = pfView ? hoopsRenderTimeMs(engine.getElapsedMs(), engine.getStepRemainderMs(), accumulator) / 1000 : 0;
      const pfLabels = pfView ? ((labelsRef.current ?? DEFAULT_LABELS).perfectFit ?? PERFECT_FIT_ENGLISH) : PERFECT_FIT_ENGLISH;
      if (pfView) {
        pfRender.dpr = scale;
        pfRender.showGlow = p.showGlow;
        pfLayer.drawStage(ctx, pfView, pfT, pfRender, pfLabels);
      } else pfLayer.labelRect.w = 0;

      // --- jdm-polyrhythm --- Metronomes & Polyrhythms: the stage (rings / polygons, chords, semicircles, metronome bodies, spiral).
      const isPoly = engine.isPolyrhythmMode();
      if (isPoly) {
        polyRender.wallColor = wallColor;
        polyRender.wallThickness = p.wallThickness;
        polyRender.showGlow = p.showGlow;
        polyRender.inLineLabel = (labelsRef.current ?? DEFAULT_LABELS).polyrhythmInLine; // --- phase-spiral ---
        polyRender.meterInHud = !!loopHudRef.current; // --- phase-spiral --- (the loop HUD's counter and bar show the meter instead)
        // --- poly-hold --- the steps stop at the finish: the last alignment's flash and its ticks fade on the frames' own time
        polyRender.heldMs = polyHold.frame(engine.getPolyrhythmView(), !p.isPaused && p.isStarted ? frameMs : 0);
        drawPolyrhythmStage(ctx, engine.getPolyrhythmView(), polyRender);
      }

      // --- jdm-collisions --- Collision Playground: the container (or the lollipop track), glowing after a hit.
      const isCollide = engine.isCollideMode();
      if (isCollide) {
        collideRender.wallColor = wallColor;
        collideRender.wallThickness = p.wallThickness;
        collideRender.showWallGlow = p.showWallGlow;
        collideRender.showGlow = p.showGlow;
        collideRender.showTrails = p.showTrails;
        collideRender.trailThickness = p.trailThickness;
        drawCollideArena(ctx, engine.getCollideView(), collideRender, wobble); // --- jdm-illusions --- the circle container wobbles
      }

      // --- jdm-double-pendulum --- Double Pendulum: the harp strings (vibrating after a pluck), then the rainbow trails.
      const isDp = engine.isDoublePendulumMode();
      if (isDp) {
        dpRender.wallColor = wallColor;
        dpRender.rainbow = p.rainbowWalls;
        dpRender.wallThickness = p.wallThickness;
        dpRender.showGlow = p.showGlow;
        dpRender.showTrails = p.showTrails;
        dpRender.trailThickness = p.trailThickness;
        const view = engine.getDoublePendulumView();
        drawDoublePendulumStrings(ctx, view, dpRender);
        drawDoublePendulumTrails(ctx, view, dpRender);
      }

      // --- jdm-illusions --- Circle Illusion: the big circle and its diameters, the rings, the nested circles, or the white arena and its paint.
      if (illusionView) {
        illusionRender.wallColor = wallColor;
        illusionRender.rainbow = p.rainbowWalls;
        illusionRender.wallThickness = p.wallThickness;
        illusionRender.showGlow = p.showGlow;
        illusionRender.showTrails = p.showTrails;
        illusionRender.trailThickness = p.trailThickness;
        illusionRender.nowMs = engine.getElapsedMs();
        illusionLayer.drawStage(ctx, illusionView, illusionRender, wobble);
      }

      // --- odd-string-battle --- String Battle: the ring (the neon style's jelly ring and outline rings), the threads and the threads leaving.
      const sbView = engine.isStringBattleMode() ? engine.getStringBattleView() : null;
      if (sbView) {
        const tr = teamsRef.current;
        sbRender.roster = tr ? tr.roster : NO_ROSTER;
        sbRender.showNames = !!tr && tr.showNames;
        sbRender.wallThickness = p.wallThickness;
        sbRender.labels = (labelsRef.current ?? DEFAULT_LABELS).stringBattle ?? DEFAULT_STRING_BATTLE_LABELS;
        const simNow = engine.getElapsedMs();
        sbRender.simDtMs = simNow >= sbLastMs ? simNow - sbLastMs : 0;
        sbLastMs = simNow;
        sbRender.nowMs = simNow;
        sbRender.contacts = engine.getWallContacts();
        sbRender.width = size.width;
        sbRender.height = size.height;
        // --- string-circle --- the circle style: the wall (circle or hexagon), the fans batched per team, the rim arcs
        if (sbView.circle) {
          scRender.roster = sbRender.roster;
          scRender.showNames = sbRender.showNames;
          scRender.wallThickness = p.wallThickness;
          scRender.labels = (labelsRef.current ?? DEFAULT_LABELS).stringCircle ?? DEFAULT_STRING_CIRCLE_LABELS;
          scRender.nowMs = simNow;
          scRender.width = size.width;
          scRender.height = size.height;
          scLayer.drawStage(ctx, sbView, drawnBalls, scRender);
        } else sbLayer.drawStage(ctx, sbView, drawnBalls, sbRender);
        if (!house) duelLayer.drawStage(ctx, sbView, sbView.circle ? scSlotColor : sbSlotColor, simNow); // --- string-battle-alive --- the ring's flash, the comet trails (--- plate-redesign --- not in the house look: no flash, and the balls carry no comet)
      }
      // --- odd-territory --- Territory: the tile map, the pops of flipped tiles, the pegs, the frame, the blasts and the whirls.
      const tyView = engine.isTerritoryMode() ? engine.getTerritoryView() : null;
      if (tyView) {
        const tr = teamsRef.current;
        tyRender.roster = tr ? tr.roster : NO_ROSTER;
        tyRender.showNames = !!tr && tr.showNames;
        tyRender.showTrails = p.showTrails;
        tyRender.trailThickness = p.trailThickness;
        tyRender.wallThickness = p.wallThickness;
        tyRender.labels = (labelsRef.current ?? DEFAULT_LABELS).territory ?? DEFAULT_TERRITORY_LABELS;
        tyRender.nowMs = engine.getElapsedMs();
        tyLayer.drawStage(ctx, tyView, drawnBalls, tyRender);
      }
      // --- land-claim --- Land Claim: the arena's floor and blocks, the wall, the pops and the flying blocks.
      const lcView = engine.isLandClaimMode() ? engine.getLandClaimView() : null;
      if (lcView) {
        const tr = teamsRef.current;
        lcRender.roster = tr ? tr.roster : NO_ROSTER;
        lcRender.showNames = !!tr && tr.showNames;
        lcRender.showTrails = p.showTrails;
        lcRender.wallThickness = p.wallThickness;
        lcRender.labels = (labelsRef.current ?? DEFAULT_LABELS).landClaim ?? DEFAULT_LAND_CLAIM_LABELS;
        lcRender.nowMs = engine.getElapsedMs();
        // --- low-findings-2 --- the loop HUD stacked under Land Claim's band: the pyramid leaves its title block the room
        // (--- hud-room --- but not in a square or landscape export, whose title and counter lie outside the picture)
        const lcExport = recordingRef.current ? exportSizeRef.current : null;
        lcRender.loopHudStack = loopHudRef.current?.topBand && !(lcExport && lcExport.height <= lcExport.width) ? loopHudStackShare(loopHudRef.current) : 0;
        lcLayer.drawStage(ctx, lcView, lcRender);
      }
      // --- colour-sort --- Colour Sort: the band tints, the neon rings with their pins, the outer wall and the refusal flashes
      // (under the balls, which the shared ball pass draws in their colours)
      const csView = engine.isColourSortMode() ? engine.getColourSortView() : null;
      const csHouse = house ? csView : null; // --- plate-redesign --- (the house look: the rings and the balls in the ordered set; colourSortRenderer.ts)
      // (the Conveyor Belt in the house look: every ball the run's ball colour; the physics varies each ball's hue, which stays the old look's)
      const cvHouseColor = house && conveyorView ? engine.config.ballColor || CLIP.vermilion : null;
      if (csView) {
        csRender.showWallGlow = p.showWallGlow;
        csRender.nowMs = engine.getElapsedMs();
        csLayer.drawStage(ctx, csView, csRender);
      }

      // --- odd-maze --- Maze: the near-black field, the painted trail, the glowing walls (flaring where hit) and the fog.
      const mazeView = engine.isMazeMode() ? engine.getMazeView() : null;
      if (mazeView) {
        const tr = teamsRef.current;
        mazeRender.roster = tr ? tr.roster : NO_ROSTER;
        mazeRender.showNames = !!tr && tr.showNames;
        mazeRender.showWallGlow = p.showWallGlow;
        mazeRender.labels = (labelsRef.current ?? DEFAULT_LABELS).maze ?? DEFAULT_MAZE_LABELS;
        mazeRender.nowMs = engine.getElapsedMs();
        mazeRender.width = size.width;
        mazeRender.height = size.height;
        mazeLayer.drawStage(ctx, mazeView, drawnBalls, mazeRender);
      }

      // --- jdm-arena-games --- Battle Royale / Capture the Flag: the box or circle (and the shrinking zone), power-ups, bases and flags.
      const arenaView = engine.getArenaView();
      if (arenaView) {
        const roster = teamsRef.current?.roster ?? null;
        arenaRender.wallColor = wallColor;
        arenaRender.wallThickness = p.wallThickness;
        arenaRender.showWallGlow = p.showWallGlow;
        arenaRender.showGlow = p.showGlow;
        arenaRender.showTrails = p.showTrails;
        arenaRender.roster = roster && roster.length > 0 ? roster : null;
        arenaRender.showNames = teamsRef.current?.showNames ?? false;
        arenaRender.numbers = !(characterRef.current && characterRef.current.face !== "none");
        arenaRender.labels = (labelsRef.current ?? DEFAULT_LABELS).arena ?? DEFAULT_ARENA_LABELS;
        arenaRender.ctfGoal = arenaView.game === "ctf" ? engine.getCtfSettings().scoreToWin : 0; // --- plate-redesign --- (the look's "first to 3" over the score)
        arenaRender.trailThickness = p.trailThickness;
        arenaLayer.drawStage(ctx, arenaView, arenaRender);
      }

      // --- gerald-glass --- Glass Smash: stage markers, panes, cracks and the HOME doorway under the ball.
      if (glassView) {
        const GL = labelsRef.current ?? DEFAULT_LABELS;
        glassRender.wallColor = wallColor;
        glassRender.wallThickness = p.wallThickness;
        glassRender.showGlow = p.showGlow;
        glassRender.stageLabel = GL.glassStage ?? DEFAULT_LABELS.glassStage!;
        glassRender.homeLabel = GL.glassHome ?? DEFAULT_LABELS.glassHome!;
        glassRender.multLabels = GL.multipliers ?? DEFAULT_MULTIPLIER_LABELS; // --- gerald-multipliers --- the gate labels
        drawGlassWorld(ctx, glassView, glassRender, glassView.cameraY - 40, glassView.cameraY + size.height + 40, drawnBalls[0]); // (--- glass-real --- the ball's halo)
      }
      // --- odd-power-layers --- Power Layers: the navy playfield, the rainbow stack, the ceiling bar and the ball's halo under the ball.
      if (plView) {
        plRender.wallColor = wallColor;
        plRender.showWallGlow = p.showWallGlow;
        plLayer.drawWorld(ctx, plView, drawnBalls, plRender);
      }
      // --- gerald-vortex --- Sound Vortex: the funnel, the whirlpool arms, the sound rings, the rim and the hole under the balls.
      if (vortexView) {
        vortexRender.wallAlpha = circleAlpha;
        vortexRender.rainbow = p.rainbowWalls;
        vortexRender.wallThickness = p.wallThickness;
        vortexRender.showWallGlow = p.showWallGlow;
        vortexRender.ballRadius = engine.config.ballRadius || 8;
        vortexLayer.drawWorld(ctx, vortexView, vortexRender);
      }
      // --- gerald-journey --- Journey: the stage markers and every stage in view (rings, glass, gates, funnels, bullseye, HOME) under the ball.
      if (journeyView) {
        const JL = labelsRef.current ?? DEFAULT_LABELS;
        journeyRender.wallColor = wallColor;
        journeyRender.wallThickness = p.wallThickness;
        journeyRender.showGlow = p.showGlow;
        journeyRender.showWallGlow = p.showWallGlow;
        journeyRender.multLabels = JL.multipliers ?? DEFAULT_MULTIPLIER_LABELS;
        journeyRender.gapSize = engine.config.gapSize;
        journeyRender.ballRadius = drawnBalls[0]?.radius ?? (engine.config.ballRadius || 8);
        journeyRender.stageLabels = p.journeyHud; // --- templates --- (AI studio step 4b) the stage names at the wall are the overlay's
        journeyRender.obstacles = obstacles; // --- plate-redesign --- (the house look draws them with the stages)
        journeyRender.obstacleHits = engine.getObstacleHits();
        journeyLayer.drawWorld(ctx, journeyView, journeyRender, JL.journey ?? DEFAULT_JOURNEY_LABELS, size.height);
      }
      // --- gerald-bullseye --- Bullseye: the bumper rings, the landing line, the target and the launcher under the balls.
      if (bullseyeView) {
        bullseyeRender.wallAlpha = circleAlpha;
        bullseyeRender.wallThickness = p.wallThickness;
        bullseyeRender.showWallGlow = p.showWallGlow;
        bullseyeLayer.drawWorld(ctx, bullseyeView, bullseyeRender);
      }
      // --- merge-ring --- Merge Ring: the rainbow rim under the balls (the chute walls are obstacles, drawn above).
      if (mergeRingView) {
        mergeRingRender.wallAlpha = circleAlpha;
        mergeRingRender.wallThickness = p.wallThickness;
        mergeRingRender.showWallGlow = p.showWallGlow;
        mergeRingRender.darkBodies = !faces.isActive() && !emojiCanvasRef.current && !(imageLoadedRef.current && imageRef.current);
        mergeRingLayer.drawWorld(ctx, mergeRingView, mergeRingRender);
      }
      // --- spiral-glass --- Spiral Glass: the glass tiles and the spiral line under the balls.
      if (spiralGlassView) {
        spiralGlassRender.wallAlpha = circleAlpha;
        spiralGlassRender.wallThickness = p.wallThickness;
        spiralGlassRender.showWallGlow = p.showWallGlow;
        spiralGlassLayer.drawWorld(ctx, spiralGlassView, spiralGlassRender);
      }
      // --- song-ring --- Song Ring: the note tiles, the wall, the hub and the playhead under the balls.
      if (songRingView) {
        songRingRender.wallAlpha = circleAlpha;
        songRingRender.wallThickness = p.wallThickness;
        songRingRender.showWallGlow = p.showWallGlow;
        songRingLayer.drawWorld(ctx, songRingView, songRingRender);
      }
      // --- sand-plate --- Sand Plate: the plate, its ringing rim and the sand under the (undrawn) placeholder ball.
      if (sandPlateView) sandPlateLayer.drawWorld(ctx, sandPlateView);
      // --- blueprint --- Mode Lab: the arena's floor, the tiles, the obstacles, the rings and the rim under the balls.
      if (blueprintView) {
        blueprintRender.wallAlpha = circleAlpha;
        blueprintRender.wallThickness = p.wallThickness;
        blueprintRender.showWallGlow = p.showWallGlow;
        blueprintLayer.drawWorld(ctx, blueprintView, blueprintRender);
      }
      // --- gerald-conveyor --- Conveyor Belt: the belts, the hatch, the loading tube, the bowl's glass and the bins under the balls.
      if (conveyorView) {
        conveyorRender.wallAlpha = circleAlpha;
        conveyorRender.wallThickness = p.wallThickness;
        conveyorRender.showWallGlow = p.showWallGlow;
        // --- conveyor-glow --- (round two, B9b) the rings lit over the walls drawn above: those walls, turned as drawn, in their stroke
        conveyorRender.walls = walls;
        conveyorRender.rotations = rotations;
        conveyorRender.ringStyle = (i, a) => (ringRainbow ? ringRainbowColor(i, walls.length, a) : p.rainbowWalls && p.rainbowWallMode === "gradient" ? conicGradient(a) : wallColor(i, a));
        conveyorLayer.drawWorld(ctx, conveyorView, conveyorRender);
      }
      // --- orb-grid --- Bouncing Orbs: the slab, the plate or the grid floor under the orbs (the field's perspective)
      orbLayer.houseBall = house ? engine.config.ballColor : undefined; // --- plate-redesign --- (the "ball" palette in the look: the ball's colour as the clip has it)
      if (orbView) orbLayer.drawWorld(ctx, orbView, size.width, size.height, orbT /* --- orb-rhythm --- */);
      // --- fight-league --- Fight League: the arena under the fighters (the 2v2 teams wear the roster's colours)
      if (flView) {
        const roster = teamsRef.current?.roster ?? null;
        flTeamColors.length = 0;
        if (roster) for (const team of roster) flTeamColors.push(team.color);
        flRender.dpr = scale;
        flRender.numbers = !(characterRef.current && characterRef.current.face !== "none");
        flRender.teamColors = flTeamColors.length >= 2 ? flTeamColors : null;
        flRender.labels = (labelsRef.current ?? DEFAULT_LABELS).fightLeague ?? DEFAULT_FIGHT_LEAGUE_LABELS;
        flLayer.drawStage(ctx, flView, flRender);
      }
      // --- beat-drop --- the obstructions (flying in, settled, squashing, glowing with the beat, leaving) and the ball's trail
      if (bdView) bdLayer.drawWorld(ctx, bdView, drawnBalls[0]?.radius ?? engine.config.ballRadius, bdRender);
      // --- jdm-race --- the corridor, the start gate, the rows in view, the lap lines and the finish, under the racers
      if (raceView) {
        raceRender.wallColor = wallColor;
        raceRender.wallThickness = p.wallThickness;
        raceRender.showGlow = p.showGlow;
        raceRender.showTrails = p.showTrails;
        raceRender.trailThickness = p.trailThickness;
        raceLayer.drawWorld(ctx, raceView, raceRender, raceRef.current, raceView.cameraY - 40, raceView.cameraY + size.height + 40);
      }
      // --- jdm-rhythm-runner --- the course (floor, pits, blocks, spikes, beat markers, finish) / the paddle's field, platform and sparks
      if (rrView || pdView) {
        jrRender.wallColor = wallColor;
        jrRender.wallThickness = p.wallThickness;
        jrRender.showWallGlow = p.showWallGlow;
        jrRender.showGlow = p.showGlow;
        jrRender.showTrails = p.showTrails;
        jrRender.bodyColor = p.rainbowBall ? `hsl(${Math.floor((0.08 * time) % 360)}, 100%, 55%)` : (drawnBalls[0]?.color ?? "#ffffff");
        jrRender.ownFace = !faces.isActive(); // --- runner-look --- (the cube's own eyes, unless a character's face is on it)
        jrRender.trailThickness = p.trailThickness; // --- plate-redesign --- (the Beat Runner's flat tail in the house look)
        if (rrView) rrLayer.drawWorld(ctx, rrView, jrRender);
        if (pdView) pdLayer.drawWorld(ctx, pdView, jrRender);
      }
      // --- gerald-multipliers --- the multipliers board (gates, pegs, bumpers, blockers, HOME) and the pickup orbs of the ring modes
      multRender.wallColor = wallColor;
      multRender.wallThickness = p.wallThickness;
      multRender.showWallGlow = p.showWallGlow;
      multRender.showGlow = p.showGlow;
      multRender.showTrails = p.showTrails;
      multRender.rainbowBall = p.rainbowBall;
      multRender.time = time;
      multRender.ballColor = engine.config.ballColor || CLIP.vermilion; // --- plate-redesign --- (the house look: every ball of the board the run's one colour)
      // --- end-banner --- (the board done: a gate label the end banner's plate would cut in half is not drawn – the plate of the frame before, in the board's own y)
      multRender.quietTop = multBoard && multBoard.done && endBanners[0].shown ? endBanners[0].rect.y + multTop : NaN;
      multRender.quietBottom = multRender.quietTop + endBanners[0].rect.h;
      if (multBoard) drawMultipliersBoard(ctx, multBoard, multRender, multLabels, multTop, multBottom);
      if (multView.orbs.length > 0) drawPickupOrbs(ctx, multView, engine.getElapsedMs(), multLabels, time);

      // Color Match segments (--- ring-looks --- the ball's colour lit, the others dim, a match bursting: ringModesRenderer.ts)
      if (engine.isColorMatchMode() && walls.length > 0) {
        drawColorMatchRing(ctx, engine.getColorMatchSegments(), engine.getColorMatchBallColor(), broken.has(0), cx, cy, walls[0].radius, rotations[0] || 0, p.wallThickness, engine.getElapsedMs(), wobble);
        ctx.globalAlpha = 1;
      }

      // Paint: the rainbow trail – or, with a picture loaded, the picture revealed through the brush mask (Picture Paint)
      if (engine.isPaintMode()) {
        const points = engine.getPaintPoints();
        const balls = engine.getBalls();
        const radius = balls.length > 0 ? balls[0].radius : 8;
        const paint = engine.getPaintState();
        // (--- paint-full --- the stroke as wide as the dab the coverage counts: the ball itself, or Guide to the Gaps' wider brush)
        const lineWidth = 2 * (!paint.picture && points.length > 0 ? points[points.length - 1].r : radius);
        const picture = paint.picture ? paintImageRef.current : null;
        const baseRadii = engine.getWallBaseRadii();
        const R = baseRadii.length > 0 ? baseRadii[0] : walls.length > 0 ? walls[0].radius : arena;
        const layers = picture ? ensurePaintLayers(picture, Math.max(2, Math.round(2 * R * scale))) : null;
        if (layers) {
          if (layers.generation !== paint.generation) {
            layers.maskCtx.clearRect(0, 0, layers.size, layers.size);
            layers.stamped = 0;
            layers.dirty = true;
            layers.generation = paint.generation;
          }
          stampPaintDabs(layers, points, cx - R, cy - R, scale);
          if (layers.dirty) {
            const rc = layers.revealCtx;
            rc.globalCompositeOperation = "source-over";
            rc.clearRect(0, 0, layers.size, layers.size);
            rc.drawImage(layers.source, 0, 0);
            rc.globalCompositeOperation = "destination-in";
            rc.drawImage(layers.mask, 0, 0);
            rc.globalCompositeOperation = "source-over";
            layers.dirty = false;
          }
          const x0 = cx - R;
          const y0 = cy - R;
          if (paint.coverage >= COVERAGE_DONE) {
            // Finished: the whole picture, crisp, until the end screen takes over.
            ctx.drawImage(layers.source, x0, y0, 2 * R, 2 * R);
          } else {
            if (p.paintGhost > 0) {
              ctx.globalAlpha = p.paintGhost;
              ctx.drawImage(layers.ghost, x0, y0, 2 * R, 2 * R);
              ctx.globalAlpha = 1;
            }
            ctx.drawImage(layers.reveal, x0, y0, 2 * R, 2 * R);
          }
        } else if (houseLook) {
          // --- plate-redesign --- the house look: one pigment at a time, flat, the stroke as wide as the ball, inside the
          // ring's line; the ball is the brush (paintRenderer.ts `PaintHouseLayer`)
          paintTrail.release();
          // (the full canvas: the last specks, then the strokes wider, lie under the strokes: a gap closes with a smooth side)
          const pv = engine.getPaintProgressView();
          if (pv.done) {
            const g = engine.getPaintGrid();
            drawPaintFull(ctx, g.grid, g.size, pv, { cx, cy, radius: R, nowMs: engine.getElapsedMs() }, points, houseLook);
            paintHouseWide.draw(ctx, points, paint.generation, cx, cy, R, scale * (ringView?.k ?? 1), houseLook);
          } else paintHouseWide.release();
          paintHouse.draw(ctx, points, paint.generation, cx, cy, R, scale * (ringView?.k ?? 1), houseLook);
        } else if (points.length > 0) {
          // --- review fix (performance) --- only the points since the last frame are stroked (into the trail layer), not the whole history
          paintTrail.draw(ctx, points, paint.generation, cx, cy, R, lineWidth, scale);
          const last = points[points.length - 1];
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = last.color;
          ctx.beginPath();
          ctx.arc(last.x, last.y, radius, 0, TWO_PI);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (layers) paintTrail.release(); // --- review fix (performance) ---
        if (layers || !houseLook) {
          // --- plate-redesign ---
          paintHouse.release();
          paintHouseWide.release();
        }
        // --- paint-full --- classic Paint: the canvas painted round the ring, and once it is full its last specks filling in under a flash
        if (!layers) {
          const pv = engine.getPaintProgressView();
          const ro = { cx, cy, radius: R, nowMs: engine.getElapsedMs() };
          if (pv.done && !houseLook) {
            const g = engine.getPaintGrid();
            drawPaintFull(ctx, g.grid, g.size, pv, ro, points); // (D3 review: round dabs in the colour of the stroke nearest each)
          }
          // (--- plate-redesign --- the house look: no arc round the ring, the share is the head block's; a milestone is the ring's moment)
          if (houseLook) drawPaintHouseMoment(ctx, pv, ro, houseLook);
          else drawPaintProgressRing(ctx, paintShownShare(paint.coverage, pv), pv, ro);
        }
      } else {
        paintTrail.release(); // --- review fix (performance) ---
        paintHouse.release(); // --- plate-redesign ---
        paintHouseWide.release();
      }

      // Target segments (--- ring-looks --- a bright tile per number, the next one pulsing, its number huge behind the ball: ringModesRenderer.ts)
      if (engine.isCountdownMode() && walls[0]) {
        countdownView.total = engine.getCountdownTotal();
        countdownView.target = engine.getCountdownTarget();
        countdownView.hit = engine.getCountdownHit();
        countdownView.flashes = engine.getCountdownWrongFlashes();
        countdownView.map = engine.getCountdownSegmentMap();
        countdownView.complete = engine.isCountdownComplete();
        drawCountdownRing(ctx, countdownView, cx, cy, walls[0].radius, engine.getElapsedMs(), wobble);
      }

      // Portals (--- portal-charges --- swirling mouths with their charges, a jump's beam, a burnt-out pair crumbling, and after the escape
      // the ring ghosted with its open exits under the end card: portalRenderer.ts)
      if (engine.isPortalMode()) {
        const wall = walls[0];
        if (wall) {
          // (--- portal-fill --- D3 review: the ring glowing at 2 % of its radius in the page's wall colours with its exits open, over a wash)
          const ringStyle = p.rainbowWalls && p.rainbowWallMode === "gradient" ? conicGradient() : wallColor(0);
          const po = { cx, cy, radius: wall.radius, nowMs: engine.getElapsedMs(), wallThickness: p.wallThickness, gaps: wall.gaps, ringStyle };
          // --- plate-redesign --- (the house look: a bounce's struck stretch lies under the pads and the jump's line, not over them)
          if (houseEscape && houseLook && !replay) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);
          if (!broken.has(0)) drawPortals(ctx, engine.getPortals(), engine.getPortalLastJump(), po);
          else drawPortalGhost(ctx, engine.getPortals(), po, wallColor(0), engine.getPortalLastJump());
        }
      }
      // --- plate-redesign --- Grow, Lines, Paint and Portal in the house look: a bounce swells the stretch of the ring it
      // struck, as in the ring family (over the painting and the pads, under the strings and the ball)
      if (houseEscape && houseLook && !replay && !engine.isPortalMode()) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);
      // (the Conveyor Belt's rings the same way: conveyorRenderer.ts draws the belts and the rings' own moment)
      if (house && conveyorView && houseLook && !replay) drawHouseHits(ctx, engine.getWallContacts(), simMs, walls, broken, cx, cy, houseLook);

      // Spikes
      if (engine.isAccumulationMode() && engine.getSpikesEnabled()) {
        const angles = engine.getSpikeAngles();
        const length = engine.getSpikeLength();
        const wall = walls[0];
        const rot = rotations[0] || 0;
        if (wall && !broken.has(0) && angles.length > 0) {
          ctx.fillStyle = "#FF4444";
          ctx.globalAlpha = 0.85;
          for (const a of angles) {
            const t = a + rot;
            const outer = wall.radius;
            const inner = outer - length;
            ctx.beginPath();
            ctx.moveTo(cx + outer * Math.cos(t - 0.06), cy + outer * Math.sin(t - 0.06));
            ctx.lineTo(cx + outer * Math.cos(t + 0.06), cy + outer * Math.sin(t + 0.06));
            ctx.lineTo(cx + inner * Math.cos(t), cy + inner * Math.sin(t));
            ctx.closePath();
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      // Wall glow on recent hits
      if (p.showWallGlow) {
        const hits = engine.getWallHits();
        const nowMs = Date.now();
        const latest: Record<number, number> = {};
        for (const h of hits) if (latest[h.wallIndex] === undefined || h.timestamp > latest[h.wallIndex]) latest[h.wallIndex] = h.timestamp;
        for (const key of Object.keys(latest)) {
          const wi = Number(key);
          const age = nowMs - latest[wi];
          if (age >= 1000) continue;
          const t = age / 1000;
          const strength = 1 - t * t;
          if (strength < 0.01 || wi >= walls.length || broken.has(wi)) continue;
          const wall = walls[wi];
          const rot = rotations[wi];
          if (isShatter && shatterSegments && shatterSegments[wi]) {
            const thickness = shatterBand(walls, p.wallThickness); // --- shatter-demolition --- (as thick as the rings' spacing allows)
            const arcs: { sA: number; eA: number }[] = [];
            for (const seg of shatterSegments[wi]) {
              if (seg.hp <= 0) continue;
              const inset = (seg.endAngle - seg.startAngle) * SHATTER_INSET; // --- shatter-demolition --- (bricks, not dashes)
              arcs.push({ sA: seg.startAngle + rot + inset / 2, eA: seg.endAngle + rot - inset / 2 });
            }
            if (arcs.length === 0) continue;
            for (const layer of GLOW_LAYERS) {
              const alpha = strength * layer.alphaMult;
              ctx.fillStyle = p.rainbowWalls ? (p.rainbowWallMode === "gradient" ? conicGradient(alpha) : wallColor(wi, alpha)) : circleAlpha(alpha);
              ctx.globalAlpha = layer.alphaMult > 0.2 ? 0.85 : 0.5;
              for (const arc of arcs) {
                const rIn = wall.radius - (thickness / 2) * layer.widthMult - 1;
                const rOut = wall.radius + (thickness / 2) * layer.widthMult + 1;
                if (wobble.fillSector(ctx, wi, cx, cy, rIn, rOut, arc.sA, arc.eA, wall.radius)) continue; // --- jdm-illusions ---
                ctx.beginPath();
                ctx.arc(cx, cy, rOut, arc.sA, arc.eA);
                ctx.arc(cx, cy, rIn, arc.eA, arc.sA, true);
                ctx.closePath();
                ctx.fill();
              }
            }
            ctx.globalAlpha = 1;
          } else {
            const arcs: { start: number; end: number }[] = [];
            const c0 = gapWrap(wall.gaps);
            let cursor = c0;
            for (const gap of wall.gaps) {
              const start = gap.startAngle + rot;
              if (start > cursor + rot) arcs.push({ start: cursor + rot, end: start });
              cursor = gap.endAngle;
            }
            if (cursor < TWO_PI + c0) arcs.push({ start: cursor + rot, end: TWO_PI + c0 + rot });
            for (const layer of GLOW_LAYERS) {
              ctx.lineWidth = (4 + 4 * strength) * layer.widthMult;
              const alpha = strength * layer.alphaMult;
              ctx.strokeStyle = ringRainbow ? ringRainbowColor(wi, walls.length, alpha) /* --- ring-escape --- */ : p.rainbowWalls ? (p.rainbowWallMode === "gradient" ? conicGradient(alpha) : wallColor(wi, alpha)) : circleAlpha(alpha);
              ctx.globalAlpha = layer.alphaMult > 0.2 ? 0.85 : 0.5;
              for (const arc of arcs) {
                if (wobble.strokeArc(ctx, wi, cx, cy, wall.radius, arc.start, arc.end)) continue; // --- jdm-illusions ---
                ctx.beginPath();
                ringArc(ctx, cx, cy, wall.radius, arc.start, arc.end); // --- ring-arc --- (D3 review)
                ctx.stroke();
              }
            }
            ctx.globalAlpha = 1;
          }
        }
      }

      // Lines mode strings
      // --- review fix (performance) --- one path per colour (per hue bucket with Rainbow Lines), not a stroke and a fill per point
      // (camera: the strings end at the ball where it is drawn, replayed or between steps)
      const drawStrings = (points: { x: number; y: number }[]) => drawStringArt(ctx, points, drawnBalls.length > 0 ? drawnBalls[0] : null, p.rainbowLines && !houseLook, houseLook ? houseLook.color : p.lineColor, time); // (--- plate-redesign --- the house look: the wall colour, never a hue circle)
      // --- string-art --- Lines: the finished art (each bounce to the next), the fan to the ball, the ring as a keyboard (linesRenderer.ts;
      // Grow keeps the plain fan below)
      if (engine.isLinesMode()) drawLinesArt(ctx, engine.getLinesView(), drawnBalls.length > 0 ? drawnBalls[0] : null, { rainbow: p.rainbowLines, lineColor: p.lineColor, nowMs: engine.getElapsedMs(), cx, cy, radius: walls[0]?.radius ?? arena, showGlow: p.showGlow });

      // Frozen balls (Accumulation) (--- ring-looks --- ice with a frost burst, the timer's digits faint behind them: ringModesRenderer.ts)
      if (engine.isAccumulationMode()) {
        const frozen = engine.getFrozenBalls();
        drawAccumulationField(ctx, frozen, engine.getAccumulationTimer(), engine.getAccumulationTimerMax(), engine.hasAccumulationEscaped(), frozen.length > 0 ? (labelsRef.current ?? DEFAULT_LABELS).frozenCount(frozen.length) : "", cx, cy, walls[0]?.radius ?? arena, engine.getElapsedMs());
        ctx.globalAlpha = 1;
      }

      // Center dot (Grow / Lines) and Grow strings
      const isGrow = engine.isGrowMode();
      const isLines = engine.isLinesMode();
      if (isGrow || isLines) {
        const state = isGrow ? engine.getGrowState() : engine.getLinesState();
        if (state.centerDotEnabled) {
          const r = state.centerDotRadius;
          ctx.save();
          if (houseLook) {
            // --- plate-redesign --- the house look: a flat dot in the wall colour
            ctx.fillStyle = houseLook.color;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, TWO_PI);
            ctx.fill();
          } else {
            ctx.shadowColor = "#ffffff";
            ctx.shadowBlur = 12;
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, TWO_PI);
            ctx.fill();
            const grad = ctx.createRadialGradient(cx - 0.3 * r, cy - 0.3 * r, 0, cx, cy, r);
            grad.addColorStop(0, "rgba(255,255,255,0.6)");
            grad.addColorStop(0.5, "rgba(255,255,255,0.1)");
            grad.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, TWO_PI);
            ctx.fill();
          }
          ctx.restore();
        }
        if (isGrow && engine.getGrowState().linesEnabled) drawStrings(engine.getGrowBouncePoints());
      }
      // --- loop-foundation --- Grow's contact markers (fading rings where the ball hit), under the balls
      const growView = isGrow ? engine.getGrowView() : null;
      const growLookNow = growLookRef.current;
      // --- grow-fill-clip --- the ring's wash and the meter round it, in the ball's colour (under the markers and the balls)
      const growColor = growView ? (engine.getBalls()[0] ? growLayer.colorOf(engine.getBalls()[0], growView, growLookNow) : engine.config.ballColor || "#ffffff") : "";
      if (growView) growLayer.drawWorld(ctx, growView, engine.getBalls(), engine.getElapsedMs(), growColor, cx, cy);
      // --- multiply-race --- the ring's wash in the newest generation's colour and the doubling meter (under the balls)
      if (swarmView) swarmLayer.drawWorld(ctx, swarmView, cx, cy, walls[0]?.radius ?? 0, engine.config.ballColor || "#ffffff");
      if (growView && growLookNow && growLookNow.markers) {
        growLayer.drawMarkers(ctx, growView, growLookNow, engine.getElapsedMs(), growColor, cx, cy);
      }

      // --- unlimited --- the crowd under the full-physics balls: batched discs, or points in one image past 20,000
      if (unlimitedView.crowd > 0) {
        crowdPalette.length = 0;
        crowdPalette.push(engine.config.ballColor || "#FFFFFF", engine.config.ballColor2 || "#FF3366", ...EXTRA_BALL_COLORS);
        unlimitedLayer.drawCrowd(ctx, engine.getCrowd(), crowdPalette, engine.config.width, engine.config.height);
      }

      // Balls
      const balls = bdView ? bdLayer.frameBalls(drawnBalls, bdView, bdRender) : house && pdView ? pdLayer.houseHold.balls(drawnBalls, pdView, engine.config.gravity) /* --- plate-redesign --- (Paddle Keep-Up: no miss under the verdict) */ : drawnBalls; // --- camera: the replayed balls and trails during the escape replay, or the balls between steps in slow motion (--- beat-drop --- the ball where the plan has it at the frame's time)
      // --- plate-redesign --- the house look's last line: the one ball's last seconds as one 3 px line in its colour, under
      // the ball, once the verdict is up, and on to where the ball went: the last frame is a still of how the run ended
      // (lib/clipLook.ts `noteClipPath()`; a run of several balls draws none)
      if (house) {
        // --- plate-redesign --- (Bullseye's first shot is one of several and Brick Smash's ball one of a crowd to come: no last
        // line, no lone tail and no launch ring for either)
        const houseCrowd = bullseyeView !== null || brView !== null;
        // (the escape replay shows the ball's last way itself: nothing is noted from it, and the line and its disc wait for its end)
        if (replay) {
          // (the path stays as the run left it)
        } else if (!houseCrowd && balls.length === 1 && !pfView /* (Perfect Fit's anchor ball is not drawn: no last line, no tail, no launch ring) */) noteClipPath(housePath, balls[0].x, balls[0].y, engine.getElapsedMs(), 0.25 * Math.min(size.width, size.height), houseVerdict);
        else if (balls.length > 1 || (!houseVerdict && engine.getElapsedMs() < (housePath.ms[housePath.ms.length - 1] ?? 0))) housePath.x.length = housePath.y.length = housePath.ms.length = 0;
        // --- plate-redesign --- (the pattern modes – Circle Illusion, Wave Tank, Sand Plate, Drawing Machines – draw their own
        // bodies, or none: the engine's ball there leaves no last line, no tail and no launch ring)
        const houseStage = illusionView !== null || waveView !== null || sandPlateView !== null || drawingView !== null || orbView !== null;
        if (houseStage) housePath.x.length = housePath.y.length = housePath.ms.length = 0;
        // (full at its new end and fading towards its old one, at most 1.35 sides long, and ending in the ball's disc where
        // the ball left the picture: a line, not a scribble; ringHouseRenderer.ts)
        if (balls.length === 1) housePathRadius = balls[0].radius;
        if (houseVerdict && houseLook && housePath.x.length > 1 && !engine.isPaintMode() && !isGrow && !engine.isLinesMode() && !journeyView && !replay /* (Paint's still is its painting, Grow's the full disc, Lines' its string art, the Journey's the ball in its lit door) */ && !arenaView && !sbView && !tyView && !lcView /* (a contest between sides: its still is the ground the winner kept) */ && !mazeView /* (Maze: the ways through it are the lines) */) drawHousePath(ctx, housePath, housePathColor || CLIP.vermilion, houseLook, cx, cy, housePathRadius);
        // the feed's strength (houseFeed.ts): a lone ball's way for its longer tail, and its launch as one 3 px ring from
        // where it entered, so the first event of a clip is its first frame; a swarm keeps the engine's tails
        const tailMs = engine.getElapsedMs();
        const tailSide = Math.min(size.width, size.height);
        // (the tail: shorter the larger the ball, and never longer than the radius of the ring the ball is shut in)
        const tailRoom = walls.length > 0 && houseNext < walls.length && !broken.has(houseNext) ? walls[houseNext].radius : Infinity;
        if (houseCrowd) houseTail.rest(tailMs, true);
        else if (balls.length === 1 && !replay) houseTail.note(balls[0].id, balls[0].x, balls[0].y, balls[0].radius, tailMs, 0.25 * tailSide, houseTailReach(balls[0].radius, tailSide, tailRoom));
        else houseTail.rest(tailMs, balls.length > 1);
        if (houseStage) houseTail.clear(); // --- plate-redesign --- (the pattern modes: see `houseStage`)
        const launch = houseTail.launch;
        if (launch && houseLook && !pfView /* (Perfect Fit's anchor ball is not drawn: no launch ring in the box) */) {
          const sq = Math.min(size.width, size.height);
          // (Power Layers: the ring stays inside the field's sides and under its bar)
          if (plView) drawHouseLaunch(ctx, launch.x, launch.y, launch.radius, tailMs - launch.atMs, Math.min(HOUSE_LAUNCH.reach * sq, launch.x - plView.field.left, plView.field.right - launch.x, launch.y - plView.field.ceiling), houseLook);
          else if (pdView) drawHouseLaunch(ctx, launch.x, launch.y, launch.radius, tailMs - launch.atMs, Math.min(HOUSE_LAUNCH.reach * sq, paddleHouseRoom(pdView, launch.x, launch.y) - houseLook.line), houseLook); // (Paddle Keep-Up: inside its frame)
          else drawHouseLaunch(ctx, launch.x, launch.y, launch.radius, tailMs - launch.atMs, houseRingReach(launch.x, launch.y, launch.radius, HOUSE_LAUNCH.reach * sq, cx, cy, houseLook), houseLook);
        }
      }
      const isColorMatch = engine.isColorMatchMode();
      // --- plate-redesign --- (the house look's Paint: the ball is the brush, a flat disc in the wall colour that reads on
      // every pigment, with the look's own tail over the stroke it lays; a picture's ball keeps its own)
      const houseBrush = house && houseLook && engine.isPaintMode() && !engine.getPaintState().picture && !teamLayer.isActive() ? houseLook.color : null;
      const dropSpread = dropHouse ? engine.getDropSettings().sizeVariation : 0; // --- plate-redesign ---
      const matchColor = isColorMatch ? engine.getColorMatchBallColor() : null;
      // --- plate-redesign --- (the house look: the ball in the pigment of the segments it matches; the physics' colour is the key)
      const matchPaint = matchColor && houseRing ? houseMatchColor(matchColor, engine.getColorMatchSegments()) : matchColor;
      const rainbowColors: string[] = [];
      if (p.rainbowBall && !isColorMatch) {
        const base = (0.08 * time) % 360;
        for (let i = 0; i < balls.length; i++) {
          rainbowColors.push(`hsl(${Math.floor((base + (balls.length > 1 ? (i / balls.length) * 360 : 0)) % 360)}, 100%, 55%)`);
        }
      }
      const personality = engine.getPersonalityState();
      // Picture Paint: the beat envelope scales the glow and draws a pulse ring around the ball.
      const paintBeat = engine.isPaintMode() ? engine.getPaintState() : null;
      const beatEnvelope = paintBeat && paintBeat.beatActive ? paintBeat.envelope : 1;
      // --- gerald-faces --- advance the characters on the simulation clock; a cat face may chirp
      const chirp = faces.beginFrame(engine, characterRef.current, { started: p.isStarted });
      if (chirp) chirpRef.current?.(chirp);
      const hasSprite = !!emojiCanvasRef.current || (imageLoadedRef.current && !!imageRef.current);
      teamLayer.beginFrame(engine, teamsRef.current); // --- teams ---
      const customImage = imageLoadedRef.current && !!imageRef.current; // --- teams --- a custom picture beats the team emoji
      // --- merge-ring --- (the lag fix) Merge Ring paints an opaque dark body over every ball (drawBodies below): under it the
      // ball is a plain disc in its colour (only its thin outer edge shows), and a trail that lies wholly under the body is not drawn
      const mrUnderBodies = !!mergeRingView && mergeRingRender.darkBodies;
      const mrScale = mrUnderBodies ? (plainTransform(ctx)?.k ?? 0) : 0;
      // Bouncing Shapes draws its own squares / circles / plates (with countdown numbers) instead of the balls.
      if (isBox) drawBoxShapes(ctx, balls, engine.getBoxView(), boxRender);
      else if (isPendulum) drawPendulumBobs(ctx, balls, engine.getPendulumView(), pendulumRender);
      else if (starView) starLayer.drawBodies(ctx, starView, starRender); // --- chord-stars --- the balls with their glow
      else if (efView) efLayer.drawBodies(ctx, efView, efRender); // --- ellipse-foci --- the volley by hue, the convergence bloom
      else if (machineView) machineLayer.drawBodies(ctx, machineView, machineT, machineRender); // --- beat-machine --- the stairs' ball and its trail, or the glossy marbles
      else if (waveView) { /* --- wave-tank --- the tank is the stage: its placeholder ball is not drawn */ }
      else if (sandPlateView) { /* --- sand-plate --- the plate and its sand are the stage: the placeholder ball is not drawn */ }
      else if (brView && brLayer.drawsBodies(brView)) brLayer.drawBodies(ctx, brView, balls, brRender); // --- brick-rebuild --- hollow balls with their kaleidoscope images, the rebuild's fades
      else if (drawingView) drawingLayer.drawBodies(ctx, drawingView, drawingRender); // --- drawing-machine --- the brass rod and the pen, or the marks, the pentagram and the planets
      else if (pfView) pfLayer.drawBodies(ctx, pfView, pfT, pfRender, pfLabels); // --- perfect-fit --- the tray, the falling and landed pieces, the scatter, the banners (the anchor ball is not drawn)
      else if (vortexView && vortexLayer.drawsBodies(vortexView)) vortexLayer.drawBodies(ctx, vortexView, vortexRender); // --- funnel-spin --- the perspective's glossy marbles, far to near, under the front lip (--- review fix (funnel-spin) --- and the ring release's from above: a hue a marble outruns the sprite cache below)
      else if (isPoly) drawPolyrhythmVoices(ctx, engine.getPolyrhythmView(), polyRender); // --- jdm-polyrhythm ---
      // --- jdm-collisions --- Collision Playground: hundreds of orbs (or lollipops) batched by colour.
      else if (isCollide) drawCollideBodies(ctx, balls, engine.getCollideView(), collideRender);
      else if (isMult) drawMultipliersBalls(ctx, balls, multRender, multTop, multBottom); // --- gerald-multipliers --- hundreds of balls, batched
      else if (isDp) drawDoublePendulumBodies(ctx, engine.getDoublePendulumView(), dpRender); // --- jdm-double-pendulum --- rods, bobs and hit flashes
      else if (illusionView) illusionLayer.drawBodies(ctx, balls, illusionView, illusionRender, wobble); // --- jdm-illusions --- balls, the innermost circle, painters
      else if (sbView && sbView.circle) scLayer.drawBodies(ctx, sbView, scRender); // --- string-circle --- glows, flags in their rings of lives, names, bursts
      else if (sbView) sbLayer.drawBodies(ctx, sbView, sbRender); // --- odd-string-battle --- halos, bodies with their lives, names, shatter bursts
      else if (tyView) tyLayer.drawBodies(ctx, tyView, balls, tyRender); // --- odd-territory --- trails, halos, bodies by power, charge rings, names
      else if (mazeView) mazeLayer.drawBodies(ctx, mazeView, mazeRender); // --- odd-maze --- halos, glossy bodies, names
      else if (lcView) lcLayer.drawBodies(ctx, lcView, balls, lcRender); // --- land-claim --- trails, glows, flag badges in rings, names
      else if (raceView) raceLayer.drawRacers(ctx, balls, raceView, raceRender, raceRef.current); // --- jdm-race --- rolling squares / circles in their colours
      else if (arenaView) arenaLayer.drawBodies(ctx, balls, arenaView, arenaRender); // --- jdm-arena-games --- squares, HP bars, flags, KO blasts
      else if (flView) {
        // --- fight-league --- weapons, fighters, HP, projectiles, effects (--- fl-overhaul --- timed: data-fl-render-ms)
        const t0 = performance.now();
        flLayer.drawBodies(ctx, flView, flRender);
        flBodiesMs = performance.now() - t0;
      }
      else if (rrView) rrLayer.drawBodies(ctx, rrView, jrRender); // --- jdm-rhythm-runner --- the trail and the rotating square
      else if (orbView) orbLayer.drawOrbs(ctx, orbView, size.width, size.height, scale, orbArenasRef.current, orbT /* --- orb-rhythm --- */); // --- orb-grid --- thousands of orbs back to front (the placeholder ball is not drawn)
      else if (growView && growLayer.drawsBodies(growLookNow, growView)) {
        // --- plate-redesign --- (the house look: the disc's flat tail behind it while it is small, thinner as it fills the ring: a disc, not a comet)
        if (house && balls.length === 1 && p.showTrails && houseTail.count > 1 && growView.phase === "grow") houseTail.draw(ctx, growHouseTail(balls[0].radius, growView.cap), growColor, p.trailThickness);
        if (house) housePathColor = growColor;
        growLayer.drawBodies(ctx, balls, growView, growLookNow); // --- loop-foundation --- (colour by size; the hold and the shrink as a solid disc)
      }
      // --- bead-hoops --- the spinning hoops and their beads at the frame's own simulation time (the placeholder balls are the beads: not drawn)
      else if (hoopsView) {
        hoopsRender.wallThickness = p.wallThickness;
        hoopsRender.rainbow = p.rainbowWalls;
        hoopsRender.wallColor = p.circleColor;
        hoopsRender.wallGlow = p.showWallGlow;
        hoopsLayer.draw(ctx, hoopsView, hoopsRenderTimeMs(engine.getElapsedMs(), engine.getStepRemainderMs(), accumulator, hoopsView.stepMs), hoopsRender);
      }
      // --- unlimited --- thousands of balls (or one too big for the sprites): plain discs, one path per colour
      else if (unlimitedLayer.wantsPlain(balls, unlimitedView)) unlimitedLayer.drawPlainBalls(ctx, balls, (ball) => (isColorMatch && matchColor ? matchColor : teamLayer.colorOf(ball) ?? (csHouse ? colourSortHouseColor(csHouse, ball.color) /* --- plate-redesign --- */ : cvHouseColor ?? (house && blueprintView ? blueprintHouseColor(ball.color) /* --- plate-redesign --- (Mode Lab: the default palette's colours from the ordered set) */ : ball.color))));
      else balls.forEach((ball, index) => {
        // --- review fix (blueprint) --- a ball whose position or radius is not a finite number (a stranger's link may make one
        // for a sub-step) is not drawn: a gradient on it would throw and stop the frame loop (the plain path skips it the same way)
        if (!(Number.isFinite(ball.x) && Number.isFinite(ball.y) && ball.radius > 0 && Number.isFinite(ball.radius))) return;
        // --- teams --- a team ball wears its team colour (Color Match keeps the colour to match) and its emoji
        const teamColor = isColorMatch ? null : teamLayer.colorOf(ball);
        const teamSprite = isColorMatch || customImage ? null : teamLayer.spriteOf(ball);
        // --- review fix (blueprint) --- Mode Lab's balls wear their palette colour (a team, a tier): never the Rainbow Ball's
        // (--- plate-redesign --- Colour Sort in the house look: a ball's colour is its colour's place in the ordered set)
        const color = houseBrush ?? (isColorMatch && matchPaint ? matchPaint : teamColor) ?? (csHouse ? colourSortHouseColor(csHouse, ball.color) : cvHouseColor ? cvHouseColor : dropHouse ? dropHouseBallColor(ball, dropSpread) /* --- plate-redesign --- (Ball Drop: the ball in its note's colour, by the ramp) */ : house && vortexView ? vortexLayer.houseBallColor(vortexView, ball.x, ball.y) /* --- plate-redesign --- (the Sound Vortex: by its depth) */ : house && blueprintView ? blueprintHouseColor(ball.color) /* --- plate-redesign --- (Mode Lab: a colour the Blueprint's look leaves to the default palette is the ordered set's of that name; one it names stays) */ : house && spiralGlassView ? spiralGlassHouseBall(index) /* --- plate-redesign --- (Spiral Glass: the ramp, a step a ball) */ : house && mergeRingView && mergeRingLayer.houseBallColor(mergeRingView, ball) ? mergeRingLayer.houseBallColor(mergeRingView, ball)! /* --- plate-redesign --- (Merge Ring: its tier's place on the ramp) */ : house && bullseyeView ? bullseyeHouseBall(bullseyeView, index) /* --- plate-redesign --- (Bullseye: vermilion in flight, then the colour of the ring it landed in) */ : p.rainbowBall && !blueprintView ? rainbowColors[index] : swarmView ? swarmLayer.colorOf(ball, swarmView) /* --- multiply-race --- its generation's colour */ : ball.color);
        if (house && index === 0) housePathColor = color; // --- plate-redesign --- (the last line's colour: the ball's own)
        // Trail
        // --- blueprint --- Mode Lab: a Blueprint's look decides (look.trail): a streak in the ball's own colour, never the rainbow
        if (blueprintView) {
          if (p.showTrails && index < 30 && blueprintView.bp?.look.trail) {
            // --- plate-redesign --- (the house look's tail: flat, tapering, shorter the more balls there are; houseFeed.ts)
            const len = ball.trail.length;
            if (house && len > 1) drawHouseTail(ctx, len, (i) => ball.trail[(ball.trailIndex + i) % len], ball.radius, color, p.trailThickness, Math.max(houseTailFrom(len, ball.radius, Math.min(size.width, size.height)), houseSwarmTailFrom(len, balls.length)));
            else if (!house) blueprintLayer.drawTrail(ctx, ball, color, p.trailThickness);
          }
        } else if (p.showTrails && index < 30 && ball.trail.length > 1) {
          const intensity = personality.trailIntensity;
          const len = ball.trail.length;
          const at = (i: number) => ball.trail[(ball.trailIndex + i) % len];
          const themedTrail = p.colorTrail && !house ? trailColorTable(themeLookNow().trailColors) : null; // --- themes: a theme's trail colours replace the rainbow hues
          if (house) {
            // --- plate-redesign --- the house look's tail: flat, in the ball's colour, tapering to nothing at its old end
            // (houseFeed.ts: narrower than the ball at its head, the disc whole over it; a lone ball's is longer than the engine's twenty points)
            const houseSide = Math.min(size.width, size.height);
            if (balls.length === 1 && houseTail.count > 1) houseTail.draw(ctx, ball.radius, color, p.trailThickness);
            else if (cvHouseColor) {
              if (balls.length <= HOUSE_CROWD_TAILS) drawHouseTail(ctx, len, at, ball.radius, color, p.trailThickness, Math.max(houseTailFrom(len, ball.radius, houseSide), houseSwarmTailFrom(len, CONVEYOR_HOUSE_TAILS))); // (the conveyor's first balls: a short tail each; a crowd on the belts has none)
            } else drawHouseTail(ctx, len, at, ball.radius, color, p.trailThickness, Math.max(houseTailFrom(len, ball.radius, houseSide), swarmView ? houseSwarmTailFrom(len, balls.length) : 1)); // (Multiply: the more balls, the shorter each tail; a large ball's is shorter too)
          } else if (themedTrail) drawThemedTrail(ctx, ball, themedTrail, p.trailThickness, time, index, intensity); // --- themes
          else if (mrScale > 0 && mergeRingView!.tierOf.has(ball.id) && trailUnderBody(ball, p.trailThickness, mrScale)) { /* --- merge-ring --- hidden under the dark body */ }
          else if (p.colorTrail) {
            // --- merge-ring --- (the lag fix) a stroke wholly under the ball's opaque dark body is not drawn (each stroke is its own path)
            const mrHide = mrScale > 0 && mergeRingView!.tierOf.has(ball.id);
            for (let i = 1; i < len; i++) {
              const t = i / len;
              const width = ball.radius * p.trailThickness * (0.3 + 0.7 * t);
              const a = at(i - 1);
              const b = at(i);
              if (mrHide && trailStrokeUnderBody(ball, a.x, a.y, b.x, b.y, width, mrScale)) continue;
              const hue = Math.floor((0.1 * time + 15 * i + 60 * index) % 360);
              const alpha = Math.min(1, (0.1 + 0.5 * t) * intensity);
              ctx.strokeStyle = `hsla(${hue}, 100%, 60%, ${alpha})`;
              ctx.lineWidth = width;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          } else {
            ctx.strokeStyle = color;
            ctx.lineWidth = ball.radius * p.trailThickness;
            ctx.globalAlpha = Math.min(1, 0.3 * intensity);
            ctx.beginPath();
            ctx.moveTo(at(0).x, at(0).y);
            for (let i = 1; i < len; i++) ctx.lineTo(at(i).x, at(i).y);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
        // Glow
        if (p.showGlow) {
          const pulse = 1 + 0.15 * Math.sin(time * personality.glowPulseRate * 0.001 * TWO_PI) * personality.glowScale;
          const scale = personality.glowScale * pulse;
          const glowR = 2 * ball.radius * scale * beatEnvelope;
          if (p.rainbowBall || isColorMatch) {
            const grad = ctx.createRadialGradient(ball.x, ball.y, 0, ball.x, ball.y, glowR);
            grad.addColorStop(0, color);
            grad.addColorStop(0.5, withAlpha(color, 0.27));
            grad.addColorStop(1, withAlpha(color, 0));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, glowR, 0, TWO_PI);
            ctx.fill();
          } else {
            // --- review fix (performance) --- one sprite per colour (the gradient scales smoothly), not one per integer radius
            let sprite = glowSpriteCache.get(color);
            if (!sprite) {
              const h = GLOW_SPRITE_SIZE / 2;
              sprite = document.createElement("canvas");
              sprite.width = GLOW_SPRITE_SIZE;
              sprite.height = GLOW_SPRITE_SIZE;
              const g = sprite.getContext("2d")!;
              const grad = g.createRadialGradient(h, h, 0, h, h, h);
              grad.addColorStop(0, color);
              grad.addColorStop(0.5, withAlpha(color, 0.27));
              grad.addColorStop(1, withAlpha(color, 0));
              g.fillStyle = grad;
              g.beginPath();
              g.arc(h, h, h, 0, TWO_PI);
              g.fill();
              cacheSprite(glowSpriteCache, color, sprite);
            }
            ctx.drawImage(sprite, ball.x - glowR, ball.y - glowR, 2 * glowR, 2 * glowR);
          }
        }
        const fading = ball.lifetime !== undefined && ball.lifetime < 1000;
        if (fading) {
          ctx.save();
          ctx.globalAlpha = ball.lifetime! / 1000;
        }
        // --- gerald-faces --- squash-and-stretch around the body, the cat's ears behind it
        const squashed = faces.pushSquash(ctx, ball);
        const bdSquashed = bdView ? bdLayer.pushBallSquash(ctx, ball, bdView) : false; // --- beat-drop --- squash on impact, stretch in flight
        faces.drawBehind(ctx, ball, color, hasSprite || !!teamSprite, index);
        // Body: emoji, image or shaded disc
        if (mrUnderBodies && mergeRingView!.tierOf.has(ball.id)) {
          // --- merge-ring --- under the dark body: a plain disc in the ball's colour (the sprite's shading would be painted over)
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius, 0, TWO_PI);
          ctx.fill();
        } else if (teamSprite) {
          // --- teams --- the team's emoji, turned by the spin like the custom emoji
          ctx.save();
          ctx.translate(ball.x, ball.y);
          if (ball.angle !== 0) ctx.rotate(ball.angle);
          ctx.beginPath();
          ctx.arc(0, 0, ball.radius, 0, TWO_PI);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(teamSprite, -ball.radius, -ball.radius, 2 * ball.radius, 2 * ball.radius);
          ctx.restore();
        } else if (emojiCanvasRef.current) {
          ctx.save();
          ctx.translate(ball.x, ball.y);
          if (ball.angle !== 0) ctx.rotate(ball.angle); // the "spin" physics extra turns the sprite
          ctx.beginPath();
          ctx.arc(0, 0, ball.radius, 0, TWO_PI);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(emojiCanvasRef.current, -ball.radius, -ball.radius, 2 * ball.radius, 2 * ball.radius);
          ctx.restore();
        } else if (imageLoadedRef.current && imageRef.current) {
          ctx.save();
          ctx.translate(ball.x, ball.y);
          if (ball.angle !== 0) ctx.rotate(ball.angle); // the "spin" physics extra turns the sprite
          ctx.beginPath();
          ctx.arc(0, 0, ball.radius, 0, TWO_PI);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(imageRef.current, -ball.radius, -ball.radius, 2 * ball.radius, 2 * ball.radius);
          ctx.restore();
        } else {
          // --- review fix (performance) --- sprites per colour and power-of-two device-px radius (at most five a colour, sharp on
          // HiDPI); a ball bigger than the largest is drawn directly, like the rainbow / Color Match bodies
          const r = bodySpriteRadius(ball.radius, scale);
          if (house) {
            // --- plate-redesign --- the house look's ball: a flat disc, no shading, no outline
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, houseEdgeRoom(ball.x, ball.y, ball.radius), 0, TWO_PI);
            ctx.fill();
          } else if (p.rainbowBall || isColorMatch || r === 0) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, ball.radius, 0, TWO_PI);
            ctx.fill();
            const hl = ctx.createRadialGradient(ball.x - 0.3 * ball.radius, ball.y - 0.3 * ball.radius, 0, ball.x - 0.3 * ball.radius, ball.y - 0.3 * ball.radius, ball.radius);
            hl.addColorStop(0, "rgba(255, 255, 255, 0.5)");
            hl.addColorStop(0.5, "rgba(255, 255, 255, 0.1)");
            hl.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = hl;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, ball.radius, 0, TWO_PI);
            ctx.fill();
          } else {
            const key = `${color}_${r}`;
            let sprite = ballSpriteCache.get(key);
            if (!sprite) {
              sprite = document.createElement("canvas");
              sprite.width = 2 * r;
              sprite.height = 2 * r;
              const g = sprite.getContext("2d")!;
              g.fillStyle = color;
              g.beginPath();
              g.arc(r, r, r, 0, TWO_PI);
              g.fill();
              const hl = g.createRadialGradient(0.7 * r, 0.7 * r, 0, 0.7 * r, 0.7 * r, r);
              hl.addColorStop(0, "rgba(255, 255, 255, 0.5)");
              hl.addColorStop(0.5, "rgba(255, 255, 255, 0.1)");
              hl.addColorStop(1, "rgba(255, 255, 255, 0)");
              g.fillStyle = hl;
              g.beginPath();
              g.arc(r, r, r, 0, TWO_PI);
              g.fill();
              cacheSprite(ballSpriteCache, key, sprite); // --- review fix (performance) --- (a small cap, the oldest first)
            }
            ctx.drawImage(sprite, ball.x - ball.radius, ball.y - ball.radius, 2 * ball.radius, 2 * ball.radius);
          }
        }
        // --- gerald-faces --- the face on the body (squashed with it), then the name label under the ball
        faces.drawFront(ctx, ball, color, hasSprite || !!teamSprite, index);
        if (bdSquashed) ctx.restore(); // --- beat-drop ---
        if (squashed) ctx.restore();
        faces.drawLabel(ctx, ball, index);
        // --- teams --- a ring in the team colour where the body does not wear it, and the team's name above its first ball
        if (teamLayer.isActive()) teamLayer.drawBallExtras(ctx, ball, !isColorMatch && !teamSprite && !hasSprite, !!teamSprite);
        // Personality ring (tension indicator)
        if (personality.state !== "calm" && !emojiCanvasRef.current && !house /* --- plate-redesign --- (no halo ring) */) {
          const hue =
            personality.state === "aggressive" ? 10 : personality.state === "chaotic" ? 280 : personality.state === "unstable" ? 45 : personality.state === "overcharged" ? 55 : 200;
          const alpha = 0.3 + 0.5 * personality.tension;
          const pulse = 1 + 0.3 * Math.sin(time * personality.glowPulseRate * 0.001 * TWO_PI);
          ctx.strokeStyle = `hsla(${hue}, 100%, 60%, ${alpha})`;
          ctx.lineWidth = 1.5 + personality.tension;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius + 2 * pulse, 0, TWO_PI);
          ctx.stroke();
        }
        if (paintBeat && paintBeat.beatActive && paintBeat.pulse > 0.02) {
          ctx.strokeStyle = withAlpha(ACCENT, 0.15 + 0.6 * paintBeat.pulse);
          ctx.lineWidth = 1.5 + 2 * paintBeat.pulse;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius * (1.3 + 0.9 * paintBeat.pulse) + 2, 0, TWO_PI);
          ctx.stroke();
        }
        if (fading) ctx.restore();
        ctx.globalAlpha = 1;
      });
      // --- ring-looks --- Color Match: a halo of the ball's colour of the moment; Accumulation: the timer as a ring round the live ball
      if (isColorMatch && matchColor && !engine.hasColorMatchEscaped()) for (let i = 0; i < balls.length && i < 16; i++) drawColorMatchHalo(ctx, balls[i].x, balls[i].y, balls[i].radius, matchColor);
      if (classicRings && classicRings.escaped < walls.length && classicRings.outMs < 0 && balls.length === 1) drawColorMatchHalo(ctx, balls[0].x, balls[0].y, balls[0].radius, classicRingColor(classicRings.escaped)); // (Classic: a halo of the ring to beat)
      if (engine.isAccumulationMode() && !engine.hasAccumulationEscaped()) {
        for (const ball of balls) {
          if (ball.frozen) continue;
          drawAccumulationTimerRing(ctx, ball.x, ball.y, ball.radius, engine.getAccumulationTimer(), engine.getAccumulationTimerMax(), engine.getElapsedMs());
          break;
        }
      }
      if (brView && !brLayer.drawsBodies(brView) && brView.images > 1) brLayer.drawBodies(ctx, brView, balls, brRender, true); // --- brick-rebuild --- (the page's ball look: the kaleidoscope's images of its real balls)
      // --- gerald-faces --- faces on the shapes / bobs / voices / orbs the Bouncing Shapes, Pendulum Wave, Metronomes &
      // Polyrhythms and Collision Playground renderers drew (the ball colour is the body colour of all but the shapes)
      if (faces.isActive() && (isBox || isPendulum || isPoly || isCollide || isMult)) {
        const boxView: BoxView | null = isBox ? engine.getBoxView() : null;
        faces.drawOverlays(ctx, balls, isBox ? boxBodyColor : bobBodyColor, boxView ? { shape: boxView.shape, countdown: boxView.countdown > 0, gone: boxShapeGone } : null);
      }
      // --- jdm-double-pendulum --- faces on the Double Pendulum's bobs too
      if (faces.isActive() && isDp) faces.drawOverlays(ctx, balls, bobBodyColor, null);
      // --- jdm-illusions --- faces on the Circle Illusion's balls (on the innermost of the nested circles)
      if (faces.isActive() && illusionView) faces.drawOverlays(ctx, illusionLayer.faceBalls(balls, illusionView, engine.getElapsedMs() /* --- illusion-stage --- (the balls that have joined) */), bobBodyColor, null);
      // --- odd-string-battle --- faces on the fighters (--- review fix (modes-gerald-odd) --- in the web style two eyes above the lives the body shows)
      if (faces.isActive() && sbView) faces.drawOverlays(ctx, balls, sbView.circle ? scBodyColor : sbBodyColor, sbFaceLayout(sbView.settings.style)); // (--- string-circle --- the circle style's colours)
      if (faces.isActive() && tyView) faces.drawOverlays(ctx, balls, tyBodyColor, null); // --- odd-territory --- faces on the team balls
      if (faces.isActive() && mazeView) faces.drawOverlays(ctx, balls, mazeBodyColor, null); // --- odd-maze --- faces on the maze runners
      if (faces.isActive() && lcView && !lcView.pyramid /* --- land-claim-pyramid --- (its balls are drawn isometrically, not where the engine keeps them) */) faces.drawOverlays(ctx, balls, lcBodyColor, null); // --- land-claim --- faces on the competitors' balls
      // --- jdm-race --- faces on the racers too
      if (faces.isActive() && raceView) faces.drawOverlays(ctx, balls, raceLayer.bodyColor, { shape: raceView.settings.shape === "circle" ? "circle" : "square", countdown: false });
      // --- jdm-arena-games --- faces on the squares
      if (faces.isActive() && arenaView) faces.drawOverlays(ctx, balls, arenaLayer.bodyColor, { shape: "square", countdown: false });
      if (faces.isActive() && flView) faces.drawOverlays(ctx, flLayer.faceBalls(balls, flView), flLayer.bodyColor, null); // --- fight-league --- faces on the fighters (--- fl-overhaul --- where they are drawn)
      if (faces.isActive() && rrView && rrView.alive) faces.drawOverlays(ctx, balls, jrBodyColor, { shape: "square", countdown: false }); // --- jdm-rhythm-runner --- a face on the square (--- plate-redesign --- the visitor's own in every look; the house look only leaves out the mode's old one)

      if (mergeRingView) mergeRingLayer.drawBodies(ctx, mergeRingView, balls, mergeRingRender); // --- merge-ring --- the tier bodies, rims and emblems over the balls (the emblem alone over a face, an emoji or an image)
      // --- gerald-glass --- the shards of shattered panes fly over the ball.
      if (glassView) drawGlassShards(ctx, glassView, glassView.cameraY - 40, glassView.cameraY + size.height + 40, true /* --- glass-real --- (E4 review) the stage tints */);
      if (plView) plLayer.drawParticles(ctx, plView); // --- odd-power-layers --- the shattered layers fly over the ball
      if (rrView) rrLayer.drawParticles(ctx, rrView, jrRender); // --- jdm-rhythm-runner --- landing dust, crash debris, finish sparks
      if (vortexView) vortexLayer.drawEffects(ctx, vortexView, vortexRender); // --- gerald-vortex --- the throat's shade, note pulses and splashes over the balls
      if (journeyView) journeyLayer.drawEffects(ctx, journeyView, size.height); // --- gerald-journey --- the glass stages' shards over the ball
      if (bullseyeView) bullseyeLayer.drawEffects(ctx, bullseyeView, (labelsRef.current ?? DEFAULT_LABELS).bullseye ?? DEFAULT_BULLSEYE_LABELS); // --- gerald-bullseye --- score popups and the bullseye's starburst
      if (mergeRingView) mergeRingLayer.drawEffects(ctx, mergeRingView); // --- merge-ring --- the halos of the merges
      if (growView) growLayer.drawEffects(ctx, growView, engine.getElapsedMs(), growColor, cx, cy, engine.getBalls()); // --- grow-fill-clip --- a fill's flash and shockwave (--- review fix (B5) --- and the share's number, over the ball)
      if (swarmView) swarmLayer.drawEffects(ctx, swarmView, cx, cy, walls[0]?.radius ?? 0, engine.config.ballColor || "#ffffff", engine.getBalls().length, false); // --- multiply-race --- an escape's flash and the full swarm's burst (--- review fix (B5) --- the count after the particles)
      if (spiralGlassView) spiralGlassLayer.drawEffects(ctx, spiralGlassView, (labelsRef.current ?? DEFAULT_LABELS).spiralGlass ?? DEFAULT_SPIRAL_GLASS_LABELS); // --- spiral-glass --- the shards, the pops and the badge over the balls
      if (songRingView) songRingLayer.drawEffects(ctx, songRingView); // --- song-ring --- the sparks and the chord's flash over the balls
      if (sandPlateView) sandPlateLayer.drawEffects(ctx, sandPlateView); // --- sand-plate --- the chord's flash on the plate
      if (blueprintView) blueprintLayer.drawEffects(ctx, blueprintView); // --- blueprint --- the balls' tiers or hit points, the spec's flash
      if (bdView) bdLayer.drawEffects(ctx, bdView, drawnBalls[0]?.radius ?? engine.config.ballRadius, bdRender); // --- beat-drop --- ripples and puffs of the landings
      if (conveyorView) conveyorLayer.drawEffects(ctx, conveyorView); // --- gerald-conveyor --- the frost on the frozen balls
      if (dropHouse) drawDropHouseFinale(ctx, engine.getDropView(), engine.getBalls(), dropSpread, dropHouse); // --- plate-redesign --- (flat: one 3 px ring a click, the sounding ball swells)
      else if (engine.isDropMode()) drawDropFinale(ctx, engine.getDropView(), engine.getBalls()); // --- drop-lights --- each ball rings as its note of the finale sounds

      // Wall-break flashes and shockwaves
      for (const flash of cappedEffects(engine.getWallBreakFlashes(), unlimitedView)) { // --- unlimited --- (the newest few with No limits on)
        const a = (flash.life / flash.maxLife) * 0.6;
        if (houseRing) continue; // --- plate-redesign --- (the ring family's break is ringHouseRenderer.ts' event, on the simulation clock)
        if (house) {
          // --- plate-redesign --- the house look's break: one 3 px ring in the wall colour that widens once and is gone
          const k = 1 - flash.life / flash.maxLife;
          ctx.save();
          ctx.globalAlpha = 0.5 * (1 - k);
          ctx.strokeStyle = p.circleColor;
          ctx.lineWidth = clipHair(Math.min(size.width, size.height));
          ctx.beginPath();
          ctx.arc(cx, cy, flash.wallRadius * (1 + 0.12 * k), 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
          continue;
        }
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 8 * (flash.life / flash.maxLife);
        ctx.shadowColor = "#FFFFFF";
        ctx.shadowBlur = 30 * a;
        ctx.beginPath();
        ctx.arc(cx, cy, flash.wallRadius, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      for (const wave of cappedEffects(engine.getShockwaves(), unlimitedView)) { // --- unlimited --- (the newest few with No limits on)
        const a = (wave.life / wave.maxLife) * 0.5;
        if (house) continue; // --- plate-redesign --- (the break's one ring above says it)
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = wave.color;
        ctx.lineWidth = 2 + 3 * (wave.life / wave.maxLife);
        ctx.shadowColor = wave.color;
        ctx.shadowBlur = 15 * a;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      // Particles
      for (const part of engine.getParticles()) {
        if (houseRing) break; // --- plate-redesign --- (the ring family: a break's own pieces fly, not a cloud of specks over the frame)
        if (houseEscape) break; // (Grow, Lines, Paint and Portal: a hit, a jump and a burn-out are drawn by the mode)
        if (house && (multBoard || conveyorView || plView)) break; // (the board, the belt and the layers: a gate's bar, a ring and the stack's edge swell instead)
        if (house && engine.isDoublePendulumMode()) break; // --- plate-redesign --- (the double pendulum's finale is its rings and the verdict: no confetti, as flat shards or otherwise)
        if (house && (engine.isPendulumMode() || engine.isSongRingMode() || engine.isDropMode())) break; // --- plate-redesign --- (Pendulum Wave, Song Ring and Ball Drop end on their own ring, notes and pegs and the verdict: no confetti)
        if (house && (engine.isPolyrhythmMode() || engine.isIllusionMode())) break; // --- plate-redesign --- (Polyrhythm and Circle Illusion strike nothing: their only pieces were the finale's confetti)
        if (house && mergeRingView) break; // --- plate-redesign --- (Merge Ring: a merge is its own ring and ticks, mergeRingRenderer.ts)
        if (house && (spiralGlassView || glassView?.homeReached || journeyView?.homeReached)) break; // --- plate-redesign --- (Spiral Glass, and the door Glass Smash and the Journey end at: their own shards, the lit door and the verdict, no confetti)
        if (house && flView) break; // --- heavy-rules --- (Fight League: a blow's own chips and the last blow's halves, houseFx.ts and houseFinish.ts; no confetti)
        if (house && (engine.isBoxMode() || engine.isCollideMode() || bullseyeView)) break; // --- plate-redesign --- (Bouncing Shapes, Collision Playground and Bullseye end on their own pieces and the verdict: no confetti)
        ctx.save();
        ctx.translate(part.x, part.y);
        ctx.rotate(part.rotation);
        const life = part.life / part.maxLife;
        ctx.globalAlpha = life;
        if (house) {
          // --- plate-redesign --- the house look's hit: flat shards in the wall colour, whatever the burst's style
          const s = Math.max(2, part.size);
          ctx.fillStyle = p.circleColor;
          ctx.beginPath();
          ctx.moveTo(-0.6 * s, -0.25 * s);
          ctx.lineTo(0.55 * s, -0.1 * s);
          ctx.lineTo(-0.2 * s, 0.4 * s);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          continue;
        }
        // --- themes: sparks, petals, pixels and bubbles draw themselves (themeRenderer.ts)
        if (part.style !== undefined) {
          drawStyledParticle(ctx, part, life);
          ctx.restore();
          continue;
        }
        // --- end themes
        if (part.type === "shard") {
          ctx.fillStyle = part.color;
          if (life > 0.3) {
            ctx.shadowColor = "#88CCFF";
            ctx.shadowBlur = 3;
          }
          const s = part.size;
          ctx.beginPath();
          ctx.moveTo(-0.5 * s, -0.2 * s);
          ctx.lineTo(0.1 * s, -0.5 * s);
          ctx.lineTo(0.5 * s, 0.1 * s);
          ctx.lineTo(0.2 * s, 0.4 * s);
          ctx.lineTo(-0.3 * s, 0.3 * s);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.5)";
          ctx.lineWidth = 0.5;
          ctx.stroke();
        } else if (part.type === "spark") {
          ctx.fillStyle = "#FFFFFF";
          ctx.shadowColor = "#FFFFFF";
          ctx.shadowBlur = 4;
          ctx.beginPath();
          ctx.arc(0, 0, part.size, 0, TWO_PI);
          ctx.fill();
        } else if (part.type === "burst") {
          // Merge / split bursts: glowing dots in the ball's own colour
          ctx.fillStyle = part.color;
          ctx.shadowColor = part.color;
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(0, 0, part.size, 0, TWO_PI);
          ctx.fill();
        } else {
          ctx.fillStyle = part.color;
          ctx.fillRect(-part.size / 2, -part.size / 4, part.size, part.size / 2);
          if (life > 0.6) {
            ctx.shadowColor = part.color;
            ctx.shadowBlur = 4;
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (swarmView) swarmLayer.drawCount(ctx, swarmView, cx, cy, walls[0]?.radius ?? 0, engine.config.ballColor || "#ffffff", engine.getBalls().length); // --- review fix (B5) --- Multiply's count over the escapes' confetti
      ctx.restore(); // camera
      closeHouseView(); // --- plate-redesign ---
      setHouseEdge();
      if (ringView && houseLook) {
        houseLook.side *= ringView.k;
        houseProps.wallThickness *= ringView.k;
      }
      // --- edge-fade --- a zoomed or following camera pushes the rings past the exported square: where the export goes on beyond it (the
      // bars of a 9:16 or landscape clip, or the loop HUD's room around the picture) they fade out before the edge, not cut by it
      const fadeExport = recordingRef.current ? exportSizeRef.current : null;
      if (fadeExport) {
        const side = Math.min(size.width, size.height);
        // --- neon-web-paint --- (String Battle's neon web fills the whole canvas: its painted lines ended at the bars in the same cut)
        const [fadeX, fadeY] = exportEdgeFades(fadeExport, !!loopHudRef.current || house /* --- plate-redesign --- (the world shrinks under the head block's strip) */, cam.view, arena, side, !!sbView && !sbView.circle && sbView.settings.style === "neon");
        edgeFade.draw(ctx, { width: size.width, height: size.height, dpr: scale }, fadeX, fadeY, (g) => {
          g.fillStyle = p.backgroundColor;
          g.fillRect(0, 0, size.width, size.height);
          if (themeLookNow().backgroundType !== "solid") bgPainter().paint(g, size.width, size.height, backgroundLook(), scale);
          machineLayerRef.current?.paintExportBackdrop(g, size.width, size.height); // --- stage-fill --- (the bars of a Beat Machine clip hold its stage: a fade into the page's background was a dark frame round the picture)
        });
      }

      // Bouncing Shapes: a DVD logo in a corner lights up the whole frame (screen space, part of the recording).
      if (isBox) drawBoxCornerFlash(ctx, size.width, size.height, engine.getBoxView());
      // Pendulum Wave: a big chord (most of the row in line) lights up the frame too.
      if (isPendulum) drawPendulumChordFlash(ctx, size.width, size.height, engine.getPendulumView());
      if (starView) starLayer.drawFlash(ctx, starView); // --- chord-stars --- every star closing together lights up the circle
      // --- jdm-polyrhythm --- every voice ticking at once lights up the frame.
      if (isPoly) drawPolyrhythmAlignFlash(ctx, size.width, size.height, engine.getPolyrhythmView(), polyRender.heldMs); // (--- poly-hold --- fading in the hold)
      // --- jdm-collisions --- Collision Playground: the flash and caption of the anti-collision switch.
      if (isCollide) drawCollideOverlay(ctx, size.width, size.height, engine.getCollideView(), (labelsRef.current ?? DEFAULT_LABELS).collideAnti ?? DEFAULT_LABELS.collideAnti ?? "", collidePlate); // (--- badge-clear --- on a plate)
      // --- jdm-double-pendulum --- a hard sparring hit lights up the frame.
      if (isDp) drawDoublePendulumFlash(ctx, size.width, size.height, engine.getDoublePendulumView());
      // --- hud-alpha --- (Lane E, E5) the counters, titles and banners over the square at full opacity: the camera pass's 0.6 (the
      // rings' alpha, set before it and restored with it) left every mid-run counter 60 % opaque; the flashes above keep it
      ctx.globalAlpha = 1;
      // --- gerald-glass --- Glass Smash: the stage dots and the "STAGE n" banner (screen space, part of the recording).
      modeTopHud = 0; // --- review fix (modes-gerald-odd) ---
      if (glassView) modeTopHud = Math.max(modeTopHud, drawGlassOverlay(ctx, glassView, glassRender));
      // --- jdm-race --- standings, mini-map, callouts, the countdown, the podium and the cup table (screen space, part of the recording);
      // live, below the page's buttons over a nearly square canvas
      if (raceView) raceLayer.drawOverlay(ctx, raceView, raceRef.current, 0, !p.isPaused && p.isStarted ? frameMs : 0);
      // --- jdm-illusions --- Circle Illusion: the alignment / reveal flash, the paint counter and "REVEALED!" (screen space, part of the recording).
      if (illusionView) {
        const IL = labelsRef.current ?? DEFAULT_LABELS;
        illusionLabels.revealed = IL.illusionRevealed ?? DEFAULT_LABELS.illusionRevealed!;
        illusionLabels.painted = IL.painted;
        illusionLayer.drawOverlay(ctx, size.width, size.height, illusionView, engine.getElapsedMs(), illusionLabels);
      }
      // --- odd-power-layers --- Power Layers: the corner badge, the rule pills and the layers left (screen space, part of the recording).
      if (plView) modeTopHud = Math.max(modeTopHud, plLayer.drawOverlay(ctx, plView, (labelsRef.current ?? DEFAULT_LABELS).powerLayers ?? DEFAULT_POWER_LAYERS_LABELS)); // --- review fix (modes-gerald-odd) --- (the pills' bottom)
      // --- gerald-vortex --- Sound Vortex: the title and the swallowed counter (screen space, part of the recording).
      if (vortexView) vortexLayer.drawOverlay(ctx, vortexView, (labelsRef.current ?? DEFAULT_LABELS).vortex ?? DEFAULT_VORTEX_LABELS, 0, !!loopHudRef.current /* --- funnel-spin --- (the ring release's words are the HUD's) */);
      // --- gerald-journey --- Journey: the stage banner, the mini-map, the clock and the score (screen space, part of the recording).
      // (--- templates --- AI studio step 4b: none of them with its overlay switched off)
      if (journeyView && p.journeyHud) journeyLayer.drawOverlay(ctx, journeyView, (labelsRef.current ?? DEFAULT_LABELS).journey ?? DEFAULT_JOURNEY_LABELS);
      // --- gerald-bullseye --- Bullseye: the shot counter, the running total and BULLSEYE! (screen space, part of the recording).
      if (bullseyeView) bullseyeLayer.drawOverlay(ctx, bullseyeView, (labelsRef.current ?? DEFAULT_LABELS).bullseye ?? DEFAULT_BULLSEYE_LABELS, 0);
      // --- merge-ring --- Merge Ring: the merge counter, the top tier, the ladder and the caption (screen space, part of the recording).
      if (mergeRingView) mergeRingLayer.drawOverlay(ctx, mergeRingView, (labelsRef.current ?? DEFAULT_LABELS).mergeRing ?? DEFAULT_MERGE_RING_LABELS, 0);
      // --- spiral-glass --- Spiral Glass: the tiles left, the progress ring and the caption (screen space, part of the recording).
      // (--- templates --- AI studio step 4b: none of them with its overlay switched off; the badge and GLASS CLEARED stay)
      if (spiralGlassView && p.sgHud) spiralGlassLayer.drawOverlay(ctx, spiralGlassView, (labelsRef.current ?? DEFAULT_LABELS).spiralGlass ?? DEFAULT_SPIRAL_GLASS_LABELS, 0);
      // --- song-ring --- Song Ring: the count of the notes lit and the caption under it, in the hub (screen space, part of the recording).
      if (songRingView) songRingLayer.drawOverlay(ctx, songRingView, (labelsRef.current ?? DEFAULT_LABELS).songRing ?? DEFAULT_SONG_RING_LABELS);
      // --- sand-plate --- Sand Plate: the note dots under the plate, rising with the scale (screen space, part of the recording).
      if (sandPlateView) sandPlateLayer.drawOverlay(ctx, sandPlateView);
      // --- blueprint --- Mode Lab: the title, the HUD counters, the clock, ARENA FULL and the end banner (screen space, part of the recording).
      // (--- review fix (blueprint) --- a recorded or exported frame keeps the HUD inside the square: the clip is the square alone)
      if (blueprintView) blueprintLayer.drawOverlay(ctx, blueprintView, (labelsRef.current ?? DEFAULT_LABELS).blueprint ?? DEFAULT_BLUEPRINT_LABELS, 0, recordingRef.current || !!offline);
      // --- gerald-conveyor --- Conveyor Belt: the title and the counter (screen space, part of the recording).
      if (conveyorView) conveyorLayer.drawOverlay(ctx, conveyorView, (labelsRef.current ?? DEFAULT_LABELS).conveyor ?? DEFAULT_CONVEYOR_LABELS, size.width, size.height, 0);
      // --- beat-drop --- Beat Drop: the title, the tempo, the landings and the bar's beats (screen space, part of the recording)
      if (bdView) bdLayer.drawOverlay(ctx, bdView, (labelsRef.current ?? DEFAULT_LABELS).beatDrop ?? DEFAULT_BEAT_DROP_LABELS, 0);
      // --- jdm-arena-games --- the scoreboard band, the "CAPTURE!" banner and the winner banner with confetti (screen space, part of the recording).
      if (arenaView) arenaLayer.drawOverlay(ctx, size.width, size.height, arenaView, arenaRender);
      // --- jdm-rhythm-runner --- progress, tempo, attempts and LEVEL COMPLETE! / score, lives, MISS! and GAME OVER (screen space,
      // part of the recording; live, below the page's buttons over a nearly square canvas)
      if (rrView) rrLayer.drawOverlay(ctx, rrView, (labelsRef.current ?? DEFAULT_LABELS).jdmRhythm ?? DEFAULT_JDM_RHYTHM_LABELS, jrRender, 0);
      if (pdView) pdLayer.drawOverlay(ctx, pdView, (labelsRef.current ?? DEFAULT_LABELS).jdmRhythm ?? DEFAULT_JDM_RHYTHM_LABELS, recordingRef.current || !!offline); // (--- paddle-look --- review fix: no AUTO tag in a clip)
      // --- plate-redesign --- no button stands over the stage any more (they are in the bar below it), so a
      // run's words and boards lie where a recording has them: no room kept free at the top or the foot of a live canvas
      const teamInset = 0;
      // --- gerald-multipliers --- stat badges, SLOW-MO and the HOME counter, inside the square the recorder crops to (so exports
      // have them), clear of the teams' scoreboard in a top corner of the same square
      multHudTop = -1;
      // (--- plate-redesign --- the Journey in the house look: no pills over the picture, a gate's row says what it did)
      if (multView.active && !(house && journeyView)) {
        const sq = Math.min(size.width, size.height);
        const avoid = teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, scoreboardBox) ? scoreboardBox : null;
        multHudTop = drawMultiplierHud(ctx, multView, multLabels, cx - sq / 2, cy - sq / 2, sq, engine.getElapsedMs(), multBoard, avoid, multTopOut, realTimeLive || (offline && !engine.slowMotionOn()) ? engine.getStepTimeScale() : 1); // --- slow-motion --- (the switch off, live or exported: the dilation the steps repay is no SLOW-MO)
        modeTopHud = Math.max(modeTopHud, multTopOut.bottom); // --- review fix (modes-gerald-odd) ---
      }
      // --- unlimited --- the ball count, "x0.4 real time" and ARENA FULL, bottom right of the square the recorder crops to
      // (--- slow-motion --- with Slow motion off the real-time badge shows whenever the device cannot keep up, No limits or not)
      const realTimeBadge = realTimeLive && frameBudget.slow;
      if (unlimitedView.on || realTimeBadge) {
        const sq = Math.min(size.width, size.height);
        unlimitedLayer.drawHud(ctx, unlimitedView, frameBudget, (labelsRef.current ?? DEFAULT_LABELS).unlimited ?? DEFAULT_UNLIMITED_LABELS, cx - sq / 2, cy - sq / 2, sq, time, 0, realTimeBadge);
      }
      // --- uncap-all --- the fastest ball's speed (and Numbers overflowed) while the run is extreme: a value its engine reads
      // past its slider, a Bounciness that grew the rebounds past the old ×3, an obstacle kick past the old cap – the engine's
      // runtime engaged (--- review fix (uncap-all) --- not for a plain Bouncier or a setting the run never reads: a classic
      // 1.03 Bouncier clip, a 180 s clip or a big text stay as they were)
      uncapInfo.speed = fastestSpeed(engine.getBalls());
      uncapInfo.bounce = engine.getBounceSpeedMultiplier();
      uncapInfo.rescued = unlimitedView.rescued;
      showUncap(uncapInfo, unlimitedView.on, house && flView !== null /* --- fight-panel --- */);
      if (orbView) uncapInfo.show = false; // --- orb-grid --- (the orbs have no ball speed to read out: the placeholder ball stands still)
      if (uncapInfo.show) {
        const sq = Math.min(size.width, size.height);
        drawUncapHud(ctx, uncapInfo, (labelsRef.current ?? DEFAULT_LABELS).uncap ?? DEFAULT_UNCAP_LABELS, cx - sq / 2, cy - sq / 2, sq, 0);
      }

      // --- odd-string-battle --- the warning badge, the WEB DOMINION HUD and – without a roster (the teams banner takes over) – the winner banner
      // (--- review fix (modes-gerald-odd) --- the badge takes the top-right corner when the teams scoreboard sits in the top-left one;
      // the badge and the HUD are what the top captions start below)
      // --- string-circle --- the circle style: the title line, the standings strip and – unless the teams banner crowns a roster's
      // winner (a winner past the six teams has none: the style's own banner names it) – the winner banner
      if (sbView && sbView.circle) {
        const teamBanner = teamLayer.crownsBattleWinner(sbView); // --- low-findings --- (the rule the web style now shares)
        // --- low-findings --- the title keeps clear of the teams' scoreboard (shown in a top corner while the strip is off)
        const board = teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, scoreboardBox) ? scoreboardBox : null;
        modeTopHud = Math.max(modeTopHud, scLayer.drawOverlay(ctx, sbView, scRender, { inset: teamInset, dtMs: !p.isPaused && p.isStarted ? frameMs : 0, teamBanner, avoid: board }));
      } else if (sbView) {
        const boardLeft = teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, scoreboardBox) && scoreboardBox.x + scoreboardBox.w / 2 < cx;
        // --- low-findings --- the teams banner takes over only when it crowns a team (a winner past the six teams has none)
        modeTopHud = Math.max(modeTopHud, sbLayer.drawOverlay(ctx, sbView, sbRender, { inset: teamInset, dtMs: !p.isPaused && p.isStarted ? frameMs : 0, teamBanner: teamLayer.crownsBattleWinner(sbView), badgeRight: boardLeft }));
      }
      // --- string-battle-alive --- the FINAL DUEL banner, centred in the exported square (clear of the watermark's corners)
      if (sbView && house) {
        // --- plate-redesign --- (the house look: the last two are the quiet line over the hook, not a banner over the picture)
        duelLayer.bannerOn = false;
        if (sbView.duel && !sbView.finished) handHook("", 1, (labelsRef.current?.houseWords ?? DEFAULT_HOUSE_WORDS).sbDuel ?? "");
      } else if (sbView) {
        const duelSide = Math.min(size.width, size.height);
        duelLayer.drawBanner(ctx, sbView, sbView.circle ? scSlotColor : sbSlotColor, engine.getElapsedMs(), (size.width - duelSide) / 2, (size.height - duelSide) / 2, duelSide, (labelsRef.current ?? DEFAULT_LABELS).stringDuel ?? DEFAULT_STRING_DUEL_LABELS);
      } else duelLayer.bannerOn = false;
      // --- odd-territory --- the HUD band (badge, PICK A SIDE, countdown, the VS line, the bar) and – without a roster (the teams banner takes over) – the winner
      // banner; the badge takes the top-right corner when the teams scoreboard sits in the top-left one, and the band is what the top captions start below
      if (tyView) {
        const boardLeft = teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, scoreboardBox) && scoreboardBox.x + scoreboardBox.w / 2 < cx;
        modeTopHud = Math.max(modeTopHud, tyLayer.drawOverlay(ctx, tyView, tyRender, { inset: teamInset, dtMs: !p.isPaused && p.isStarted ? frameMs : 0, teamBanner: teamLayer.isActive(), badgeRight: boardLeft }));
      }
      // --- odd-maze --- the warning badge, the distance-to-exit HUD and the verdict banner (with a roster the teams banner takes over at the end;
      // the badge moves to the top-right corner when the scoreboard – the HUD off – sits in the top-left one; the captions start below them)
      if (mazeView) {
        const boardLeft = teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, scoreboardBox) && scoreboardBox.x + scoreboardBox.w / 2 < cx;
        const mazeExport = recordingRef.current ? exportSizeRef.current : null; // --- end-banner --- (a 9:16 export: the strip keeps between its badge's corners)
        modeTopHud = Math.max(modeTopHud, mazeLayer.drawOverlay(ctx, mazeView, mazeRender, { inset: teamInset, teamBanner: teamLayer.isActive(), badgeRight: boardLeft, dtMs: !p.isPaused && p.isStarted ? frameMs : 0 /* --- end-banner --- (the banner's entrance) */, portrait: !!mazeExport && mazeExport.height > mazeExport.width }));
      }
      // --- orb-grid --- Bouncing Orbs: "1089 bouncing orbs" at the top of the square the recorder crops to – on the right while the
      // teams scoreboard holds the top-left corner; the top captions start below it
      if (orbView) {
        const boardLeft = teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, scoreboardBox) && scoreboardBox.x + scoreboardBox.w / 2 < cx;
        // (a split-screen arena: on the right too – the arena's letter badge holds the top-left corner)
        modeTopHud = Math.max(modeTopHud, orbLayer.drawOverlay(ctx, orbView, (labelsRef.current ?? DEFAULT_LABELS).orbGrid ?? DEFAULT_ORB_GRID_LABELS, size.width, size.height, teamInset, boardLeft || orbArenasRef.current > 1, orbT /* --- orb-rhythm --- */));
      }
      // --- fight-league --- the names, the time left, the VS card, the ability boxes, the KO flash and – unless the teams banner
      // takes over (a won 2v2 with a roster) – the winner banner, inside the exported square; the names' band is what the top
      // captions start below (the ability boxes are what the bottom ones stay above, below)
      if (flView) {
        flRender.teamBanner = teamLayer.isActive() && flView.winnerTeam >= 0;
        const t1 = performance.now(); // --- fl-overhaul --- (Stage 3) data-fl-render-ms; a 9:16 export keeps the square's right 10 % free of text
        const flExport = recordingRef.current ? exportSizeRef.current : null;
        modeTopHud = Math.max(modeTopHud, flLayer.drawOverlay(ctx, flView, flRender, { width: size.width, height: size.height, inset: 0, portrait: !!flExport && flExport.height > flExport.width }));
        flLayer.noteRenderMs(flBodiesMs + performance.now() - t1);
      }
      // --- land-claim --- the HUD band (the title, the counters, a bar per competitor) and the verdict banner with its confetti; the band is
      // what the top captions start below (--- verdict-plate --- round two, B6: the plate names the winner with a roster too, and the teams
      // layer's winner card stays out, below)
      if (lcView) {
        modeTopHud = Math.max(modeTopHud, lcLayer.drawOverlay(ctx, lcView, engine.getBalls().length, lcRender, { inset: teamInset, dtMs: !p.isPaused && p.isStarted ? frameMs : 0 }));
      }

      // HUD: mode counters in the centre
      {
        const L = labelsRef.current ?? DEFAULT_LABELS;
        const HW = L.houseWords ?? DEFAULT_HOUSE_WORDS; // --- plate-redesign --- (the music and the loop modes' labels and verdicts in the house look)
        const minDim = Math.min(size.width, size.height);
        const blocks: { height: number; draw: (y: number) => void; at?: number }[] = [];
        const bannerFs = Math.max(24, 0.08 * minDim); // (the title size of the orb field's own banner; its subline is 0.4 of it)
        // --- end-banner --- every mode's end banner: the title in the mode's colour and the line under it on a dark plate over
        // the balls, at full opacity (this pass runs at the camera's 0.6), with a short entrance on the frames' own clock
        // (endBanner.ts). It is stacked in the middle with the counters, or – `at` – its centre sits at that share of the square
        // (a mode whose payoff is in the middle: the Journey's door, the conveyor's pile).
        const bannerDt = !p.isPaused && p.isStarted ? frameMs : 0;
        let bannersUsed = 0;
        // (--- poly-banner --- `at` may ask by the plate's height, and `maxWidth` keeps the plate inside a figure: its words narrower)
        // --- plate-redesign --- the house look's result in parts, for the banner called next: where the line under a title does
        // not split into a numeral and its label ("After 2 frozen balls"), the mode says the parts before it calls bigBanner()
        let houseResult: HeadCounter | undefined;
        const resultInParts = (value: number | string, label: string, unit?: string) => {
          if (house) houseResult = { value: String(value), label };
          if (houseResult && unit) houseResult.unit = unit; // (a result with its total: the conveyor's "8 / 8")
        };
        const bigBanner = (text: string, sub: string, color: string, at?: number | ((height: number) => number | undefined), maxWidth?: number) => {
          if (bannersUsed >= endBanners.length) endBanners.push(new EndBannerLayer());
          const layer = endBanners[bannersUsed++];
          const words = layer.text;
          words.title = text;
          words.sub = sub;
          words.color = color;
          words.maxWidth = maxWidth; // --- poly-banner ---
          words.result = houseResult; // --- plate-redesign ---
          houseResult = undefined;
          if (house) {
            // --- plate-redesign --- the house look: the verdict goes to the head block, in the hook's place, and the line under
            // it becomes the result (the layer hands them over and keeps its clock for the hold); nothing over the picture
            layer.draw(ctx, words, cx, cy, minDim, bannerDt);
            return;
          }
          const lay = layer.layout(ctx, words, minDim);
          blocks.push({ height: lay.height, at: typeof at === "function" ? at(lay.height) : at, draw: (y) => layer.draw(ctx, words, cx, y + lay.height / 2, minDim, bannerDt) });
        };
        if (engine.isAccumulationMode()) {
          const frozen = engine.getFrozenBalls().length;
          // (--- end-banner --- the card counts the frozen balls: it goes over the top or the bottom of the ring, wherever it covers fewer of them)
          // (--- plate-redesign --- the house look's result is the counter as it ended: "frozen" over the number)
          if (engine.hasAccumulationEscaped()) resultInParts(frozen, L.frozenLabel ?? DEFAULT_LABELS.frozenLabel!);
          if (engine.hasAccumulationEscaped()) bigBanner(L.escaped, L.afterFrozenBalls(frozen), "#4ECDC4", accumulationBannerAt(engine.getFrozenBalls(), cy, minDim));
          // --- plate-redesign --- the house look: the balls frozen so far are the head block's numeral (the timer is the arc round the ball)
          else if (house && !replay) handCounter({ value: String(frozen), unit: "", label: L.frozenLabel ?? DEFAULT_LABELS.frozenLabel! });
          // (--- ring-looks --- the timer and the frozen count are the field's own now: big and faint behind the balls)
        }
        // --- paint-full --- Paint's counter in a pill above the ring, off the painting (it swells as a milestone passes), and the full
        // canvas' card (classic Paint, in a clip without captions, a loop HUD or a roster: their words are its ending)
        const pillFs = Math.max(14, 0.042 * minDim);
        const PILL_AT = 0.065;
        // (D3 review) the card of a finished picture (STRING ART!, FULL CANVAS!): its centre asked for at a tenth of the square, so it
        // sits on the square's top margin over the ring's top edge and the art below stays in view (in the middle it hid about a
        // third of it; at the bottom it would meet the watermark's badge)
        const ART_BANNER_AT = 0.1;
        if (engine.isPaintMode()) {
          const paint = engine.getPaintState();
          const pv = engine.getPaintProgressView();
          const nowMs = engine.getElapsedMs();
          const coverage = paint.picture ? paint.coverage : paintShownShare(paint.coverage, pv);
          const pct = Math.round(100 * coverage);
          const done = paint.coverage >= COVERAGE_DONE;
          const color = done ? "#4ECDC4" : "#ffffff";
          const popAge = nowMs - pv.milestoneMs;
          const pop = popAge >= 0 && popAge < 400 ? 1 - popAge / 400 : 0;
          // Picture Paint: a second line with the beat the ball moves to and the schedule (on schedule / behind / ahead)
          const hints: string[] = [];
          if (paint.picture && paint.beatActive) hints.push(L.paintBeat(Math.round(paint.bpm)));
          if (paint.picture && paint.pace && !done) hints.push(paint.pace === "behind" ? L.paintBehind : paint.pace === "ahead" ? L.paintAhead : L.paintOnSchedule);
          const hint = hints.join(" · ");
          const hintColor = paint.pace === "behind" ? "#f59e0b" : paint.pace === "ahead" ? "#38bdf8" : ACCENT;
          const sfs = 0.5 * pillFs;
          const pillH = 1.45 * pillFs + (hint ? 1.4 * sfs : 0);
          // (D3 review) the full canvas' card over the ring's top edge, where the pill was (its line says the same 100 %): the
          // finished painting stays in view under it
          const fullCard = done && !paint.picture && (!loopHudRef.current || house /* --- plate-redesign --- (the verdict is the head block's) */) && !teamLayer.isActive() && (!captionsOver || house);
          if (fullCard) bigBanner(L.paintFull ?? DEFAULT_LABELS.paintFull!, (L.paintFullSub ?? DEFAULT_LABELS.paintFullSub!)((pv.doneMs / 1000).toFixed(1)), "#4ECDC4", ART_BANNER_AT);
          else if (house) {
            // --- plate-redesign --- the house look: the share is the head block's counter; Picture Paint's beat and schedule
            // go over it, in its label
            const share = hint ? counterOfText(L.painted(pct)) : null;
            handCounter(share ? { ...share, label: share.label ? `${share.label} · ${hint}` : hint } : L.painted(pct));
          }
          else blocks.push({
            height: pillH,
            at: PILL_AT + (hint ? (0.7 * sfs) / minDim : 0),
            draw: (y) => {
              drawTopPill(ctx, L.painted(pct), cx, y + 0.725 * pillFs, pillFs, color, pop, done);
              if (hint) {
                ctx.save();
                ctx.font = textFont(sfs, 600); // --- plate-redesign ---
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillStyle = hintColor;
                ctx.fillText(hint, cx, y + 1.45 * pillFs + 0.7 * sfs);
                ctx.restore();
              }
            },
          });
        }
        // --- portal-charges --- Portal's teleports in a pill above the ring (no longer a dim number over the ring's middle), and on
        // the end card over the ghosted ring
        if (engine.isPortalMode()) {
          const count = engine.getPortalTeleportCount();
          const teleports = (L.portalTeleports ?? DEFAULT_LABELS.portalTeleports!)(count);
          const teleportsLabel = L.teleportsLabel ?? DEFAULT_LABELS.teleportsLabel!; // --- plate-redesign --- (a label of its own, in lower case as the head block's others)
          if (engine.hasPortalEscaped()) {
            resultInParts(count, teleportsLabel);
            bigBanner(L.escaped, teleports, "#6c5ce7");
          } else {
            const jump = engine.getPortalLastJump();
            const age = engine.getElapsedMs() - jump.ms;
            const pop = jump.portal >= 0 && age >= 0 && age < 400 ? 1 - age / 400 : 0;
            if (!handCounter(house ? { value: String(count), unit: "", label: teleportsLabel } : teleports) /* --- plate-redesign --- (the house look: the head block's counter) */) blocks.push({ height: 1.45 * pillFs, at: PILL_AT, draw: (y) => drawTopPill(ctx, teleports, cx, y + 0.725 * pillFs, pillFs, "#ffffff", pop) });
          }
        }
        // --- string-art --- Lines with Strings to Finish: the strings so far of the goal in a pill above the ring, and the finished
        // art's card (not in a clip with captions, a loop HUD or a roster)
        if (engine.isLinesMode()) {
          const lv = engine.getLinesView();
          const stringsLabel = L.stringsLabel ?? DEFAULT_LABELS.stringsLabel!; // --- plate-redesign ---
          // (--- plate-redesign --- the house look: an endless art counts its strings in the head block too)
          if (house && !replay && lv.target <= 0) handCounter({ value: String(lv.strings), unit: "", label: stringsLabel });
          if (lv.target > 0) {
            // (--- plate-redesign --- the house look: the verdict with the loop HUD or a visitor's own captions on too, its result the strings as a number)
            if (lv.finished && (!loopHudRef.current || house) && !teamLayer.isActive() && (!captionsOver || house)) resultInParts(lv.strings, stringsLabel);
            if (lv.finished && (!loopHudRef.current || house) && !teamLayer.isActive() && (!captionsOver || house)) bigBanner(L.linesDone ?? DEFAULT_LABELS.linesDone!, (L.linesDoneSub ?? DEFAULT_LABELS.linesDoneSub!)(lv.strings), "#a3e635", ART_BANNER_AT); // (D3 review: over the ring's top edge, the art in view)
            else if (!lv.finished) {
              const age = engine.getElapsedMs() - lv.lastKeyMs;
              const pop = age >= 0 && age < 250 ? 1 - age / 250 : 0;
              const text = (L.linesCount ?? DEFAULT_LABELS.linesCount!)(lv.strings, lv.target);
              if (!handCounter(house ? { value: String(lv.strings), unit: `/ ${lv.target}`, label: stringsLabel } : text) /* --- plate-redesign --- (the house look: the head block's counter) */) blocks.push({ height: 1.45 * pillFs, at: PILL_AT, draw: (y) => drawTopPill(ctx, text, cx, y + 0.725 * pillFs, pillFs, "#ffffff", 0.5 * pop) });
            }
          }
        }
        // --- shatter-demolition --- Shatter's rings to go: a pip per ring in its colour, the ones the ball has left hollow (the
        // corner and the clips of Classic's pips)
        // (--- plate-redesign --- the house look: the rings left are the head block's counter, with a loop HUD's title as its hook)
        const ringsLeftLabel = L.ringsLeft ?? DEFAULT_LABELS.ringsLeft!;
        if (engine.isShatterMode() && (!loopHudRef.current || house) && !teamLayer.isActive() && !captionsOver && !replay) {
          const sv = engine.getShatterView();
          if (sv.rings > 1 && house) handCounter({ value: String(Math.max(0, sv.rings - sv.ringsOut)), unit: `/ ${sv.rings}`, label: ringsLeftLabel });
          else if (sv.rings > 1) modeTopHud = Math.max(modeTopHud, drawRingPips(ctx, sv.rings, sv.ringsOut, (i) => wallColor(i), cx - minDim / 2, cy - minDim / 2, minDim, teamInset));
        }
        // --- end-banner --- Classic: out of the last ring – ESCAPED! with the rings and the time it took, where the frame was
        // empty before. Not in a loop clip (its HUD counter says "out in 11.2 s" and its seam needs the last frame clean), not
        // with a roster (the winner banner is the card) and not in a clip with captions of its own: their words are its
        // ending, as in every clip the bot and the studio plan, which stay as they were
        const ringsVerdict = (ringView: ReturnType<typeof engine.getRingEscapeView>) => {
          if (ringView && ringRunOut(ringView)) bigBanner(L.escaped, (L.ringsOut ?? DEFAULT_LABELS.ringsOut!)(ringView.rings, (ringView.outMs / 1000).toFixed(1)), "#a3e635");
        };
        if (engine.getCurrentModeName() === "classic" && (!loopHudRef.current || house) && !teamLayer.isActive() && !captionsOver) {
          const ringView = engine.getRingEscapeView();
          // --- ring-looks --- the rings left: a pip per ring in its colour, in the square's top-left corner (the same clips as
          // the end card: a roster's scoreboard has that corner, a clip's captions count its walls themselves)
          if (ringView && !replay && house && ringEscapeRef.current?.timer) handCounter(ringLine.textAt(ringView, engine.getElapsedMs(), ringEscapeRef.current)); // --- plate-redesign --- (the Ring Escape look's time in the ring: the counter, before the rings left)
          if (ringView && ringView.rings > 1 && !replay && house) handCounter({ value: String(Math.max(0, ringView.rings - ringView.escaped)), unit: `/ ${ringView.rings}`, label: ringsLeftLabel });
          else if (ringView && ringView.rings > 1 && !replay) {
            const rainbowRings = !!ringEscapeRef.current?.rainbow;
            modeTopHud = Math.max(modeTopHud, drawRingPips(ctx, ringView.rings, ringView.escaped, (i) => (rainbowRings ? ringRainbowColor(i, ringView.rings, 1) : wallColor(i)), cx - minDim / 2, cy - minDim / 2, minDim, teamInset));
          }
          ringsVerdict(ringView);
        } else if (house && captionsOver && engine.getCurrentModeName() === "classic" && !teamLayer.isActive()) {
          // --- plate-redesign --- the house look with captions of the visitor's own over the picture: the verdict has the head block,
          // as in every other mode; the rings left are not counted there (such captions may count them)
          ringsVerdict(engine.getRingEscapeView());
        }
        // --- gerald-multipliers --- the outgrow finish and the "N Gerald made it home" banner (--- end-banner --- the shared
        // banner fits a long title to the square and its plate covers the gate labels under it)
        if (multView.outgrown) bigBanner(unlimitedView.ate ? (L.unlimited ?? DEFAULT_UNLIMITED_LABELS).ateArena : L.outgrew ?? DEFAULT_LABELS.outgrew ?? "", (L.outgrewSub ?? DEFAULT_LABELS.outgrewSub!)(unlimitedView.ate && multView.size <= 1 ? ateSizeLabel(unlimitedView.ateRadius) : formatMultiplier(multView.size)), unlimitedView.ate ? "#93d119" : "#c4b5fd"); // --- unlimited --- (No limits: THE BALL ATE THE ARENA; a Ball Size past the arena shows its size in px)
        else if (multBoard && multBoard.done) {
          // (--- review fix (modes-gerald-odd) --- and the balls lost on the way, when there are any)
          const sub = (L.madeItHomeSub ?? DEFAULT_LABELS.madeItHomeSub!)(multBoard.clones);
          // (--- plate-redesign --- the house look's verdict is one word and its result the hook's answer: the balls home,
          // over the clones they came from and the lost ones)
          const mpEnd = multipliersHouseResult(multBoard.home, (L.homeOfClones ?? DEFAULT_LABELS.homeOfClones!)(multBoard.clones), multBoard.lost > 0 ? (L.madeItHomeLost ?? DEFAULT_LABELS.madeItHomeLost!)(multBoard.lost) : "");
          resultInParts(mpEnd.value, mpEnd.label);
          bigBanner(house ? L.homeVerdict ?? DEFAULT_LABELS.homeVerdict! : (L.madeItHome ?? DEFAULT_LABELS.madeItHome!)(multBoard.home), multBoard.lost > 0 ? `${sub} · ${(L.madeItHomeLost ?? DEFAULT_LABELS.madeItHomeLost!)(multBoard.lost)}` : sub, "#a3e635");
        }
        // --- plate-redesign --- (the board in the house look: the balls home are the head block's one count; multiplierRenderer.ts)
        else if (multBoard && house && !replay) handCounter({ value: String(multBoard.home), unit: "", label: multLabels.home }, "0000"); // (a tall course sends more than a thousand home)
        // --- end gerald-multipliers ---
        // --- shatter-demolition --- the banner once the last ring has fallen: the rings it got through and when it was out
        if (engine.isShatterMode() && engine.hasShatterEscaped() && collapseDone(engine.getShatterView())) {
          const sv = engine.getShatterView();
          bigBanner(L.shattered, (L.ringsOut ?? DEFAULT_LABELS.ringsOut!)(sv.rings, (sv.escapedMs / 1000).toFixed(1)), "#ef4444");
        }
        if (engine.isDropMode()) {
          const prog = engine.getDropProgress();
          // --- drop-lights --- (Lane E, E6) the title alone, in the strip above the first row of pegs: the board stays in view
          // --- plate-redesign --- the house look: the balls in place are the counter, and the verdict's result
          // (the counter says what it counts: the balls come to rest, "settled", while the others still bounce)
          if (prog.finished) resultInParts(prog.total, HW.dropBalls);
          else if (house) handCounter({ value: String(Math.min(prog.total, engine.getDropView().lockMs.size)), unit: `/ ${prog.total}`, label: HW.dropSettled });
          if (prog.finished) bigBanner(L.settled, "", "#a3e635", dropBannerAt(engine.getDropLayout(), engine.getDropView().wallCount, size.width, size.height));
        }
        if (isBox) {
          const prog = engine.getBoxProgress();
          // --- plate-redesign --- the house look: the bounces left are the head block's counter, the corner hits the result
          // under "Counted down."
          if (house && prog.finished) houseResult = { value: String(engine.getBoxView().cornerHits), label: L.boxCorners ?? DEFAULT_LABELS.boxCorners! };
          else if (house && !replay) handCounter(boxHouseCounter(engine.getBoxView(), L.boxLeft ?? DEFAULT_LABELS.boxLeft!, L.boxBounces ?? DEFAULT_LABELS.boxBounces!));
          if (prog.finished) bigBanner(L.boxDone, L.boxCounted(prog.total), "#a3e635");
        }
        if (isPendulum) {
          const prog = engine.getPendulumProgress();
          // --- plate-redesign --- the house look: the head block counts the seconds down to the row back in line, and the
          // verdict's result is the time the row took
          if (house && prog.finished) houseResult = houseSeconds(engine.getPendulumView().timeSec);
          else if (house && !replay && Number.isFinite(engine.getPendulumSecondsToAlignment())) handCounter({ ...houseSeconds(engine.getPendulumSecondsToAlignment()), label: HW.untilLine ?? DEFAULT_HOUSE_WORDS.untilLine });
          if (prog.finished) bigBanner(L.pendulumDone, L.pendulumInLine(prog.count, prog.total), "#a3e635", 0.8); // --- end-banner --- (under the row of bobs back in line: the picture the words are about)
        }
        // --- plate-redesign --- Spinning Hoops in the house look: the beads up are the head block's counter under a label of
        // its own, the spin is the quiet line over the hook (the cause of the climb; a subtitle of the loop HUD takes its
        // place), and every bead up is the verdict, held while they stay up, with the counter as its result
        if (hoopsView && house) {
          const beads = hoopsHouseCounter(hoopsView.upCount, hoopsView.count, HW.hoopsUp);
          if (hoopsHouseAllUp(hoopsView)) {
            houseResult = beads;
            bigBanner(hoopsHouseInnerLast(hoopsView) ? HW.hoopsInner : HW.hoopsDone, "", "#a3e635");
          } else if (!replay) {
            handCounter(beads);
            handHook("", 1, HW.hoopsRate(hoopsHouseRate(hoopsView.omega, L.locale)));
          }
        }
        // --- plate-redesign --- Chord Stars in the house look: the stars on their last chord are the counter, and every star
        // closed is the verdict, from the closing to the end of the cycle (the stage keeps the closed stars through the fade:
        // starChordsRenderer.ts), with the stars closed as its result
        if (starView && house) {
          if (starView.phase !== "draw") {
            resultInParts(starView.count, HW.starsClosed);
            bigBanner(HW.starsDone, "", "#a3e635");
          } else if (!replay) handCounter({ value: String(starView.closing ?? starView.closed), unit: `/ ${starView.count}`, label: HW.starsClosing });
        }
        // --- plate-redesign --- Ellipse Foci in the house look: the volleys that met at the dot are the counter, and the first
        // meeting is the verdict, which stays with that count under it (ellipseFociRenderer.ts)
        if (efView && house) {
          const meetings: HeadCounter = { value: houseCount(efView.convergences, L.locale), label: HW.efMeetings };
          if (ellipseHouseVerdict(efView)) {
            houseResult = meetings;
            bigBanner(HW.efDone, "", "#a3e635");
          } else if (!replay) handCounter(meetings);
        }
        // --- jdm-polyrhythm ---
        if (isPoly) {
          const prog = engine.getPolyrhythmProgress();
          const pv = engine.getPolyrhythmView();
          // (--- end-banner --- the rings' dots line up from the centre to the top: the banner goes over the lower half;
          // --- poly-banner --- (round two, B1) the arcs' dots end their paths on the baseline or the rim: the banner goes under the
          // semicircles' baseline, or inside the chords' circle, narrowed to the room between the dots on its rim)
          const arcsAt = pv.settings.layout === "arcs" ? (height: number) => polyrhythmBannerAt(pv, minDim, height) : undefined;
          // --- plate-redesign --- the house look: the head block holds the in-line meter where the run shows one, or else
          // counts the seconds down to every voice ticking together, and the verdict's result is the time the voices took
          if (house && prog.finished) houseResult = houseSeconds(pv.timeSec);
          else if (house && !replay && pv.settings.alignMeter) handCounter(L.polyrhythmInLine ? L.polyrhythmInLine(inLinePercent(pv.inLine)) : `in line ${inLinePercent(pv.inLine)}%`);
          else if (house && !replay && Number.isFinite(engine.getPolyrhythmSecondsToAlignment())) handCounter({ ...houseSeconds(engine.getPolyrhythmSecondsToAlignment()), label: HW.untilLine ?? DEFAULT_HOUSE_WORDS.untilLine });
          if (prog.finished) bigBanner(L.polyrhythmDone, L.polyrhythmAligned(prog.count, prog.total), "#a3e635", arcsAt ?? (pv.settings.layout === "rings" ? 0.73 : undefined), polyrhythmBannerWidth(pv, minDim));
        }
        // --- jdm-double-pendulum --- the finale of the clip: what the harp played (or the sparring hits, or the seconds of chaos).
        if (isDp) {
          const prog = engine.getDoublePendulumProgress();
          // --- plate-redesign --- the house look: what the finale sums up counts in the head block while the clip runs (the
          // strings plucked, the sparring hits or the seconds of chaos), the words as the label over the numeral: a count of
          // four digits beside its words would take the hook's room
          const dpCount: HeadCounter = prog.spar ? { value: houseCount(prog.hits, L.locale), label: HW.dpHits } : prog.strings > 0 ? { value: houseCount(prog.plucks, L.locale), label: HW.dpPlucks } : { value: String(Math.floor(prog.timeSec)), label: HW.dpChaos };
          if (prog.finale || prog.finished) {
            if (house) houseResult = dpCount;
            const summary = prog.spar ? (L.dpHits ?? DEFAULT_LABELS.dpHits!)(prog.hits) : prog.strings > 0 ? (L.dpPlucks ?? DEFAULT_LABELS.dpPlucks!)(prog.plucks) : (L.dpChaos ?? DEFAULT_LABELS.dpChaos!)(Math.round(prog.timeSec));
            bigBanner(L.dpDone ?? DEFAULT_LABELS.dpDone!, summary, "#a3e635");
          } else if (house && !replay) handCounter(dpCount, prog.spar || prog.strings > 0 ? houseCountRoom(4, L.locale) : ""); // (the strings pass a thousand in a clip: the hook keeps its lines)
        }
        // --- jdm-illusions --- lines / rings run for a set number of cycles: the figure is back where it started.
        // (--- end-banner --- over the lower half: the figure starts, and so ends, with its bodies in the upper one)
        // (--- illusion-stage --- the staged build's card names the trick: the circle was made of straight lines)
        // --- plate-redesign --- the house look: the count is the head block's (the balls that have joined a staged build, the
        // collisions of the nested circles, the cycles of the lines, the rings' seconds to the next line-up, the hidden picture's painted share), and a
        // reveal is its verdict from the moment it lands: "It was a circle." as the rolling circle comes in, "Revealed." as
        // the picture turns. The staged build's result is the count of its lines, under a label of its own.
        if (house && illusionView && !replay) {
          const linesLabel = L.illusionLinesLabel ?? DEFAULT_LABELS.illusionLinesLabel!;
          const cyclesLabel = L.illusionCyclesLabel ?? DEFAULT_LABELS.illusionCyclesLabel!;
          if (illusionView.type === "whitespace") {
            const since = illusionView.revealAtMs >= 0 ? engine.getElapsedMs() - illusionView.revealAtMs : -1;
            if (since >= 0) handVerdict(L.illusionRevealed ?? DEFAULT_LABELS.illusionRevealed!, L.painted(100), undefined, Math.min(1, since / 400));
            else handCounter(L.painted(Math.min(99, Math.floor(100 * illusionView.coverage))));
          } else if (illusionView.staged) {
            if (illusionView.revealed) handVerdict(L.illusionCircle ?? DEFAULT_LABELS.illusionCircle!, { value: String(illusionView.count), label: linesLabel }, undefined, illusionView.finished ? 1 : stageReveal(illusionView, engine.getElapsedMs()));
            else handCounter({ value: String(illusionView.joined), unit: `/ ${illusionView.count}`, label: HW.dropBalls });
          } else if (illusionView.type === "nested") handCounter({ value: houseCount(illusionView.collisions, L.locale), label: L.collideCount ?? DEFAULT_LABELS.collideCount! }, houseCountRoom(4, L.locale));
          else if (illusionView.finished) resultInParts(illusionView.cyclesDone, cyclesLabel);
          else if (illusionView.type === "rings") handCounter({ ...houseSeconds(illusionHouseSecondsToLine(illusionView)), label: HW.untilLine ?? DEFAULT_HOUSE_WORDS.untilLine }); // (a cycle is 24 s and more: the seconds left until the balls are back in line)
          else handCounter(illusionView.settings.cycles > 0 ? { value: String(illusionView.cyclesDone), unit: `/ ${illusionView.settings.cycles}`, label: cyclesLabel } : { value: houseCount(illusionView.cyclesDone, L.locale), label: cyclesLabel });
        }
        if (illusionView && illusionView.finished && illusionView.staged) bigBanner(L.illusionCircle ?? DEFAULT_LABELS.illusionCircle!, L.illusionCircleSub ?? DEFAULT_LABELS.illusionCircleSub!, "#a3e635", 0.75);
        else if (illusionView && illusionView.finished && illusionView.type !== "whitespace") bigBanner(L.complete, (L.illusionCycles ?? DEFAULT_LABELS.illusionCycles!)(illusionView.cyclesDone), "#a3e635", 0.75);
        // --- odd-power-layers --- Power Layers: the ball fell out of the bottom – freedom, with the hits and the time.
        if (plView && plView.freed) {
          const PL = L.powerLayers ?? DEFAULT_POWER_LAYERS_LABELS;
          bigBanner(verdictWords(PL.freedom, L.locale) /* --- plate-redesign --- (a word, not a shout) */, PL.freedomSub(plView.hits, plView.freedSec.toFixed(1)), "#a3e635");
        }
        // --- plate-redesign --- (the house look: the layers left are the head block's one count; powerLayersRenderer.ts)
        else if (plView && house && !replay) handCounter({ value: String(Math.max(0, plView.layers - plView.gone)), unit: `/ ${plView.layers}`, label: (L.powerLayers ?? DEFAULT_POWER_LAYERS_LABELS).layersLabel ?? DEFAULT_POWER_LAYERS_LABELS.layersLabel! });
        // --- collide-pour --- Collision Playground: the jar poured empty, the biggest orbs last
        // --- plate-redesign --- the house look: the collisions, then the orbs left, are the head block's counter, and the orbs
        // poured out the result under "Empty."
        if (house && engine.isCollideMode()) {
          const cpView = engine.getCollideView();
          if (cpView.empty) houseResult = { value: String(cpView.count), label: L.collideOut ?? DEFAULT_LABELS.collideOut! };
          else if (!replay) handCounter(collideHouseCounter(cpView, L.collideCount ?? DEFAULT_LABELS.collideCount!, L.collideLeft ?? DEFAULT_LABELS.collideLeft!, L.locale), collideHouseReserve(cpView, L.locale)); // (the room of five digits from the start: the hook keeps its lines)
        }
        if (engine.isCollideMode() && engine.getCollideView().empty) bigBanner(L.collideEmpty ?? DEFAULT_LABELS.collideEmpty!, (L.collideEmptySub ?? DEFAULT_LABELS.collideEmptySub!)(engine.getCollideView().count), "#a3e635");
        // --- gerald-vortex --- Sound Vortex: every ball swallowed – pew! (from the last swallow, through the hold before the end)
        // --- plate-redesign --- the house look: the marbles in are the counter
        if (vortexView && house && !vortexView.allSwallowed && vortexView.funnel.doneMs < 0) {
          const VX = L.vortex ?? DEFAULT_VORTEX_LABELS;
          handCounter(vortexView.settings.loop ? VX.pews(vortexView.swallowed) : { value: String(vortexView.swallowed), unit: `/ ${vortexView.slotCount}`, label: HW.swallowed });
        }
        if (vortexView && vortexView.allSwallowed) {
          const VX = L.vortex ?? DEFAULT_VORTEX_LABELS;
          resultInParts(vortexView.swallowed, HW.swallowed); // --- plate-redesign --- (the house look's result: the counter as it ended)
          bigBanner(VX.done, VX.doneSub(vortexView.swallowed, vortexView.notes), "#a3e635");
        } else if (vortexView && vortexView.funnel.doneMs >= 0) {
          // --- vortex-finale --- (review fix) the ring release's last marble down the hole: the same card, above the hole's flash
          const VX = L.vortex ?? DEFAULT_VORTEX_LABELS;
          resultInParts(vortexView.swallowed, HW.swallowed); // --- plate-redesign ---
          bigBanner(VX.done, VX.doneSub(vortexView.swallowed, vortexView.notes), "#a3e635", 0.2);
        }
        // --- gerald-journey --- Journey: Gerald is HOME – the stages, the total time and the score.
        // (--- templates --- AI studio step 4b: the overlay's card, gone with it – the door marked HOME is the picture's)
        if (journeyView && journeyView.homeReached && p.journeyHud) {
          const JL = L.journey ?? DEFAULT_JOURNEY_LABELS;
          // --- plate-redesign --- (the house look's result on a route with a bullseye: the score, under the stages and the time; any other route's line splits into the time under the stages)
          const jPoints = house && journeyView.score > 0 ? counterOfText(JL.score(journeyView.score)) : null;
          if (jPoints) resultInParts(jPoints.value, JL.homeSub(journeyView.stages.length, (journeyView.homeAtMs / 1000).toFixed(1), 0), jPoints.unit);
          bigBanner(JL.homeTitle, JL.homeSub(journeyView.stages.length, (journeyView.homeAtMs / 1000).toFixed(1), journeyView.score), "#a3e635", 0.27); // --- end-banner --- (where the stage banners were: above the door and its sign)
        }
        // --- gerald-bullseye --- Bullseye: every shot has landed – the total and the best shot (from the last landing, through the hold)
        // (--- finales-in-clip --- review fix: after a BULLSEYE! of the last shots has gone, never under it)
        // (--- plate-redesign --- the house look: the points are the head block's counter, and the verdict says whether a
        // shot found the bull, with the points under it)
        if (bullseyeView && house) {
          const BY = L.bullseye ?? DEFAULT_BULLSEYE_LABELS;
          if (bullseyeCardShown(bullseyeView)) {
            houseResult = bullseyeHouseCounter(bullseyeView, BY);
            bigBanner(bullseyeHouseVerdict(bullseyeView, BY), "", "#a3e635");
          } else if (!replay) handCounter(bullseyeHouseCounter(bullseyeView, BY));
        } else if (bullseyeView && bullseyeCardShown(bullseyeView)) {
          const BY = L.bullseye ?? DEFAULT_BULLSEYE_LABELS;
          bigBanner(BY.finalTitle(bullseyeView.total), BY.finalSub(bullseyeView.bestShot + 1, bullseyeView.best, bullseyeView.bullseyes), "#a3e635");
        }
        // --- plate-redesign --- Brick Smash in the house look: the bricks standing of all of them are the head block's counter
        // under a label of its own (before the loop HUD's counted line, which the block would have to cut a label out of)
        if (brView && house && !replay) handCounter(brickHouseCounter(brView, L.brickRebuild?.bricksLabel ?? "bricks"));
        // --- merge-ring --- Merge Ring: the final form (from its appearance, through the hold) or the overflow
        // --- multiply-race --- a race that reached the swarm's limit: the count and the time from one ball, a beat after the burst
        if (swarmView && swarmView.race && swarmView.fullMs >= 0 && swarmView.timeMs >= swarmView.fullMs + 300) bigBanner((L.swarmFull ?? DEFAULT_LABELS.swarmFull!)(Number.isFinite(swarmView.limit) ? swarmView.limit : swarmView.count), (L.swarmFullSub ?? DEFAULT_LABELS.swarmFullSub!)((swarmView.fullMs / 1000).toFixed(1)), "#22d3ee");
        // --- grow-fill-clip --- the fill that ends the run ("finish"): FULL! and the time it took, over the full ball
        // (--- plate-redesign --- the house look: the share of the ring the ball fills is the head block's counter, not a number over the ball)
        if (growView && house && !replay && growShowsShare(growView) && !(growView.phase === "done" && growView.firstFillMs >= 0)) handCounter({ value: String(Math.floor(100 * Math.min(1, growMeterShare(growView, engine.getBalls())) + 1e-9)), unit: "%", label: L.growShare ?? DEFAULT_LABELS.growShare! });
        if (growView && growView.phase === "done" && growView.firstFillMs >= 0) bigBanner(L.growFull ?? DEFAULT_LABELS.growFull!, (L.growFullSub ?? DEFAULT_LABELS.growFullSub!)((growView.firstFillMs / 1000).toFixed(1)), "#facc15");
        // --- plate-redesign --- the house look: the top tier of all the tiers is the head block's counter, the merges the
        // result under "Final form.", and the tier the run reached the result under "Overflow."
        if (mergeRingView && house) {
          const MR = L.mergeRing ?? DEFAULT_MERGE_RING_LABELS;
          const top: HeadCounter = { value: String(Math.max(1, mergeRingView.topTier)), unit: `/ ${mergeRingView.settings.tiers}`, label: MR.topTier ?? DEFAULT_MERGE_RING_LABELS.topTier! };
          if (mergeRingView.finalMs >= 0 && mergeRingView.timeMs >= mergeRingView.finalMs + FINAL_BANNER_DELAY_MS - 1e-6) houseResult = { value: houseCount(mergeRingView.merges, L.locale), label: MR.mergesLabel ?? DEFAULT_MERGE_RING_LABELS.mergesLabel! };
          else if (mergeRingView.finalMs < 0 && mergeRingView.overflowMs >= 0) houseResult = top;
          else if (!replay) handCounter(top);
        }
        if (mergeRingView && (mergeRingView.finalMs >= 0 || mergeRingView.overflowMs >= 0)) {
          const MR = L.mergeRing ?? DEFAULT_MERGE_RING_LABELS;
          // (--- merge-ring-staged --- the final form's banner a beat after its merge: the slow motion and the flash first)
          if (mergeRingView.finalMs >= 0) {
            if (mergeRingView.timeMs >= mergeRingView.finalMs + FINAL_BANNER_DELAY_MS - 1e-6) bigBanner(MR.finalTitle, MR.finalSub(mergeRingView.merges, (mergeRingView.finalMs / 1000).toFixed(1)), "#f8fafc", 0.2); // --- end-banner --- (over the chute: the final form and its burst are in the pile below)
          } else bigBanner(MR.overflowTitle, MR.overflowSub(MR.tier(Math.max(1, mergeRingView.topTier)), mergeRingView.merges), "#fb7185");
        }
        // --- spiral-glass --- Spiral Glass: GLASS CLEARED (from the last tile, through the hold) or the TIMEOUT
        // --- plate-redesign --- the house look: the tiles left are the head block's counter (with the mode's own HUD, which
        // the Simple look switches off), the balls it took the result under "Glass cleared." and the tiles left under "Time's up."
        if (spiralGlassView && (spiralGlassView.clearedMs >= 0 || spiralGlassView.timeoutMs >= 0)) {
          const SG = L.spiralGlass ?? DEFAULT_SPIRAL_GLASS_LABELS;
          if (house && spiralGlassView.clearedMs >= 0) houseResult = { value: houseCount(spiralGlassView.count, L.locale), label: L.ballsLabel };
          else if (house) houseResult = { value: String(spiralGlassView.tilesLeft), unit: `/ ${spiralGlassView.tilesTotal}`, label: SG.tilesLeft ?? DEFAULT_SPIRAL_GLASS_LABELS.tilesLeft! };
          if (spiralGlassView.clearedMs >= 0) bigBanner(SG.clearedTitle, SG.clearedSub(spiralGlassView.count, clearedSeconds(spiralGlassView)), "#f8fafc", 0.82); // --- end-banner --- (under the spiral's centre, where the last glass breaks)
          else bigBanner(SG.timeoutTitle, SG.timeoutSub(spiralGlassView.tilesLeft), "#fb7185");
        } else if (spiralGlassView && house && !replay && p.sgHud) handCounter({ value: String(spiralGlassView.tilesLeft), unit: `/ ${spiralGlassView.tilesTotal}`, label: (L.spiralGlass ?? DEFAULT_SPIRAL_GLASS_LABELS).tilesLeft ?? DEFAULT_SPIRAL_GLASS_LABELS.tilesLeft! });
        // --- song-ring --- Song Ring: the tune's name, only now (from the final chord, through the hold), or the TIMEOUT
        if (songRingView && (songRingView.chordMs >= 0 || songRingView.timeoutMs >= 0)) {
          const SR = L.songRing ?? DEFAULT_SONG_RING_LABELS;
          if (songRingView.chordMs < 0 && house) houseResult = { value: String(songRingView.lit), unit: `/ ${songRingView.total}`, label: HW.notes }; // --- plate-redesign --- (the timeout's result: the notes found)
          if (songRingView.chordMs >= 0) bigBanner(SR.song(songRingView.song), SR.doneSub(songRingView.total, completeSeconds(songRingView)), "#fde68a");
          else bigBanner(SR.timeoutTitle, SR.timeoutSub(songRingView.lit, songRingView.total), "#fb7185");
        } else if (songRingView && house) handCounter({ value: String(songRingView.lit), unit: `/ ${songRingView.total}`, label: HW.notes }); // --- plate-redesign --- (the notes found: the head block's counter)
        // --- beat-machine-tunes --- Beat Machines: a known tune's name from its last note's chord to the loop's end, over the tubes
        // (the keys and the marbles stay in sight)
        if (machineView && beatMachineBannerShows(machineView, machineT)) {
          // --- plate-redesign --- (the house look's result: the notes played, under the word the line names them by)
          resultInParts(machineView.plan.notes.length, HW.notes);
          bigBanner((L.songRing ?? DEFAULT_SONG_RING_LABELS).song(machineView.plan.tune!.tune), (L.beatMachine ?? DEFAULT_BEAT_MACHINE_LABELS).tuneSub(machineView.plan.notes.length), "#fde68a", 0.2);
        } else if (machineView && house) {
          // --- plate-redesign --- (the notes played of the loop's: the head block's counter, its label a word of its own, with
          // the loop HUD or without it)
          const played = engine.getBeatMachineHudCount();
          if (played) handCounter({ value: String(played.count), unit: `/ ${played.total}`, label: HW.notes });
        }
        // --- sand-plate --- Sand Plate: from just after the full chord, at the foot of the square over the dots (the plate has risen
        // out of its way, so the final figure stays whole above it: sandPlateBannerShows(), drawnFrame())
        // --- plate-redesign --- Wave Tank in the house look: the section's gaps (or its sources) as the head block's counter
        // under a label of its own (the loop HUD's "2 gaps" is a counted sentence), with the loop HUD or without it
        if (waveView && house) handCounter({ value: String(engine.getWaveTankHudCount() ?? waveView.gaps), label: waveView.source === "line" ? (L.waveGaps ?? DEFAULT_LABELS.waveGaps!) : (L.waveSources ?? DEFAULT_LABELS.waveSources!) });
        if (sandPlateView && sandPlateBannerShows(sandPlateView)) {
          const SP = L.sandPlate ?? DEFAULT_SAND_PLATE_LABELS;
          resultInParts(sandPlateView.settings.notes, HW.notes); // --- plate-redesign --- (the house look's result: the notes, under their label)
          bigBanner(SP.doneTitle, SP.doneSub(sandPlateView.settings.notes), "#fde68a", 0.92);
        } else if (sandPlateView && house) {
          // --- plate-redesign --- (the note that rings, of the run's: the head block's counter)
          handCounter({ value: String(Math.min(sandPlateView.settings.notes, sandPlateView.note + 1)), unit: `/ ${sandPlateView.settings.notes}`, label: HW.notes });
        }
        // --- blueprint --- (Mode Lab's end banner is its overlay's: blueprintLayer.drawOverlay(), opaque, on a dark band)
        // --- gerald-conveyor --- Conveyor Belt: every ball out (or frozen) / the arena settled (through the hold before the end)
        if (conveyorView && conveyorBannerShown(conveyorView)) { // --- conveyor-all-out --- (E6 review: from the last ball out, with its chord)
          const CV = conveyorBanner(conveyorView, L.conveyor ?? DEFAULT_CONVEYOR_LABELS);
          // (--- plate-redesign --- the house look's result is the counter as it ended: "balls" over 8 / 8, as the verdict says "All out.")
          const cvEnd = conveyorHouseCounter(conveyorView, L.conveyor ?? DEFAULT_CONVEYOR_LABELS, L.ballsLabel);
          resultInParts(cvEnd.value, cvEnd.label, cvEnd.unit);
          bigBanner(CV.title, CV.sub, "#a3e635", conveyorBannerAt(conveyorView, size.width, size.height)); // --- end-banner --- (under the bowl and its pile, not over them; --- conveyor-count --- (Lane E, E6) above the rings and the pegs)
        }
        // --- plate-redesign --- (the house look: the balls out, loaded or landed are the head block's counter; conveyorRenderer.ts)
        else if (conveyorView && conveyorView.layout && house && !replay) handCounter(conveyorHouseCounter(conveyorView, L.conveyor ?? DEFAULT_CONVEYOR_LABELS));
        // --- plate-redesign --- Colour Sort in the house look: the balls in their own band are the head block's counter
        // (before the loop HUD's line, which says the remix), and a sort that ended with every ball home is the verdict
        // with its "200 / 200" while it holds and through the remix, so a clip's last frame carries the result whenever it
        // ends (the census falls as the balls mix again: the result is the sort's, not the frame's)
        if (csHouse && !replay) {
          const sortedLabel = L.sortedLabel ?? DEFAULT_LABELS.sortedLabel!;
          if (csHouse.phase !== "sort" && csHouse.completeOk) handVerdict(L.sortedVerdict ?? DEFAULT_LABELS.sortedVerdict!, { value: String(csHouse.total), unit: `/ ${csHouse.total}`, label: L.ballsLabel });
          else if (csHouse.phase !== "remix") handCounter({ value: String(csHouse.sorted), unit: `/ ${csHouse.total}`, label: sortedLabel });
        }
        // --- orb-grid --- Bouncing Orbs: every orb at rest (from the last landing, through the hold before the end) / the clip over
        // while an orb still bounces – on a dark backdrop, the subline white (the field under it rests bright green; the end frame)
        if (orbView && house) {
          // --- plate-redesign --- the house look: the ending (every orb at rest, the clip over) and a rhythm field's IN PHASE
          // moment are the head block's verdict, with the line under them as the result; until then the block counts the
          // seconds down to the orbs landing together, under the count line, or shows the count under its own label
          const OGL = L.orbGrid ?? DEFAULT_ORB_GRID_LABELS;
          const grouped = (line: string) => line.replace(String(orbView.count), houseCount(orbView.count, L.locale)); // (the count grouped as every count of the look: "1,089")
          if (orbView.allSettled || orbView.finished || orbInPhaseShown(orbView, orbT)) {
            const OG = orbGridBanner(orbView, OGL);
            bigBanner(OG.title, grouped(OG.sub), "#a3e635");
          } else if (!replay && orbView.settings.hud) {
            const left = orbCountdownMs(orbView, orbT);
            const orbs = grouped(OGL.hud(String(orbView.count)));
            handCounter(left > 0 ? { ...houseSeconds(left / 1000), label: orbs } : { value: houseCount(orbView.count, L.locale), label: HW.orbs }, houseCountRoom(4, L.locale)); // (the seconds and the count of a thousand orbs share one room: the hook keeps its lines)
          }
        } else if (orbView && (orbView.allSettled || orbView.finished)) {
          const OG = orbGridBanner(orbView, L.orbGrid ?? DEFAULT_ORB_GRID_LABELS);
          const sfs = 0.4 * bannerFs;
          blocks.push({ height: orbBannerHeight(bannerFs, sfs), draw: (y) => orbLayer.drawBanner(ctx, OG.title, OG.sub, cx, y, bannerFs, sfs) });
        }
        // --- beat-drop --- Beat Drop: the clip's last landing – every one on the beat (from it, through the hold before the end)
        // (--- end-banner --- round two, B8: over the top of the square, above the ball's path; the title block fades out under it)
        if (bdView && bdLayer.finale(bdView)) {
          const BD = L.beatDrop ?? DEFAULT_BEAT_DROP_LABELS;
          // --- plate-redesign --- (the house look's result: the counter's own last line under the verdict, its label "notes": the verdict says "On beat." itself)
          if (house) houseResult = { value: String(bdView.landed), unit: `/ ${bdView.plannedLandings}`, label: HW.notes };
          bigBanner(BD.done, BD.doneSub(bdView.landed, bdView.maxErrorMs), "#a3e635", (height) => bdLayer.bannerAt(bdView, height));
        } else if (bdView && house) handCounter({ value: String(bdView.landed), unit: `/ ${bdView.plannedLandings}`, label: HW.onBeat }); // --- plate-redesign --- (the landings on the beat: the head block's counter)
        // --- gerald-glass --- Glass Smash: Gerald is HOME.
        // --- plate-redesign --- Perfect Fit in the house look: the pieces in the box (or the lines cleared) are the head
        // block's counter, and a box just filled is the verdict, with that count under it, until the next box comes in
        if (pfView && house && !replay) {
          const fit = perfectFitHouseState(pfView, pfT);
          const PF = L.perfectFit ?? PERFECT_FIT_ENGLISH;
          if (fit) {
            const count: HeadCounter = fit.tetris ? { value: houseCount(fit.lines, L.locale), label: PF.linesLabel ?? PERFECT_FIT_ENGLISH.linesLabel! } : { value: String(fit.landed), unit: `/ ${fit.total}`, label: PF.piecesIn ?? PERFECT_FIT_ENGLISH.piecesIn! };
            if (fit.fits) handVerdict(PF.fits ?? PERFECT_FIT_ENGLISH.fits!, count);
            else handCounter(count);
          }
        }
        // --- plate-redesign --- the house look: the panes smashed are the head block's counter, and the result under "Home."
        if (glassView && house) {
          const panes: HeadCounter = { value: String(engine.getGlassProgress().shattered), label: L.glassPanes ?? DEFAULT_LABELS.glassPanes! };
          if (glassView.homeReached) houseResult = panes;
          else if (!replay) handCounter(panes);
        }
        if (glassView && glassView.homeReached) {
          const prog = engine.getGlassProgress();
          bigBanner(L.glassHomeTitle ?? DEFAULT_LABELS.glassHomeTitle!, (L.glassHomeSub ?? DEFAULT_LABELS.glassHomeSub!)(prog.shattered, prog.stages), "#a3e635");
        }
        if (isColorMatch) {
          const prog = engine.getColorMatchProgress();
          // (--- plate-redesign --- the house look's result: "segments cleared" over the number)
          if (engine.hasColorMatchEscaped()) resultInParts(prog.total, (L.segmentsClearedLabel ?? DEFAULT_LABELS.segmentsClearedLabel!)(prog.total));
          if (engine.hasColorMatchEscaped()) bigBanner(L.matched, L.segmentsCleared(prog.total), "#22c55e"); // (--- ring-looks --- the counter and the rule are the ring's own now)
          // --- plate-redesign --- the house look: the segments still to match are the head block's numeral
          else if (house && !replay) handCounter({ value: String(Math.max(0, prog.total - prog.broken)), unit: `/ ${prog.total}`, label: L.segmentsLeft ?? DEFAULT_LABELS.segmentsLeft! });
        }
        // (--- plate-redesign --- the house look's result: "hit in order" over the number)
        if (engine.isCountdownMode() && engine.isCountdownComplete()) resultInParts(engine.getCountdownTotal(), (L.hitInOrderLabel ?? DEFAULT_LABELS.hitInOrderLabel!)(engine.getCountdownTotal()));
        if (engine.isCountdownMode() && engine.isCountdownComplete()) bigBanner(L.complete, L.segmentsHitInOrder(engine.getCountdownTotal()), "#22c55e"); // (--- ring-looks --- the number to hit is the ring's own now)
        // --- plate-redesign --- the house look: the number to hit next is the head block's numeral
        else if (engine.isCountdownMode() && house && !replay) handCounter({ value: String(engine.getCountdownTarget()), unit: "", label: L.hitNext ?? DEFAULT_LABELS.hitNext! });
        // --- plate-redesign --- the house look: Multiply's count is the head block's numeral, of the Swarm Limit when it has one
        // (the count stays once the swarm is full, until the verdict's result takes its place: the hook beside it keeps its size)
        if (swarmView && house && !replay) handCounter({ value: String(Math.floor(Math.max(swarmView.count, engine.getBalls().length))), unit: Number.isFinite(swarmView.limit) ? `/ ${swarmView.limit}` : "", label: L.ballsLabel });
        if (replay) blocks.length = 0; // --- camera --- the mode banners wait for the end of the escape replay
        // (--- end-banner --- a banner with a place of its own is not part of the stack in the middle)
        let totalH = 0;
        let stacked = 0;
        for (const b of blocks) {
          if (b.at !== undefined) continue;
          totalH += b.height;
          stacked++;
        }
        totalH += 8 * Math.max(0, stacked - 1);
        let y = cy - totalH / 2;
        const squareTop = cy - minDim / 2;
        for (const b of blocks) {
          if (b.at !== undefined) {
            // inside the square, and between the captions' stacks as the frame before drew them (a clip's own words keep their place)
            let top = squareTop + 0.02 * minDim;
            let bottom = squareTop + 0.98 * minDim;
            if (captionLayer.usesTop && captionLayer.stackEdges.top > top) top = captionLayer.stackEdges.top + 0.01 * minDim;
            if (captionLayer.usesBottom && captionLayer.stackEdges.bottom < bottom) bottom = captionLayer.stackEdges.bottom - 0.01 * minDim;
            b.draw(placeEndBanner(squareTop + b.at * minDim - b.height / 2, b.height, top, bottom, cy - b.height / 2));
            continue;
          }
          b.draw(y);
          y += b.height + 8;
        }
        // --- end-banner --- a banner not drawn this frame plays its entrance again the next time; one in the middle of the
        // square moves the teams' winner banner lower
        endBannerMid = false;
        let bannerFresh = false;
        for (const layer of endBanners) {
          layer.endFrame();
          if (!layer.shown) continue;
          if (layer.fresh()) bannerFresh = true;
          const mid = (layer.rect.y + layer.rect.h / 2 - squareTop) / minDim;
          if (mid > 0.34 && mid < 0.64) endBannerMid = true;
        }
        // --- end-banner --- a verdict that came with the run's last step stays up END_BANNER_HOLD_MS before the end screen (and
        // the end of a recording): the page and the fast export ask holdsEndScreen(). Not where the page holds the ending
        // itself (a roster's winner banner, a multipliers finish: the holds would add up) and not in a clip with captions of
        // its own, whose length the planner set (the bot's and the studio's clips stay as they were).
        endBannerHoldRef.current = bannerFresh && !captionsRef.current && !teamLayer.isActive() && !engine.endsWithMultiplierFinish();
        if (p.watermarkText) {
          ctx.save();
          const fs = Math.max(14, 0.045 * minDim);
          ctx.font = clipFont(fs, 600); // --- plate-redesign ---
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.globalAlpha = 0.15;
          ctx.fillStyle = "#ffffff";
          // --- mark-clear --- (round two, B-g1 review) under the stack in the middle, and under a plate with a place of its own it would
          // cross: Polyrhythm's IN PHASE! inside the circle of chords (--- poly-banner ---) has its centre in the middle
          const wy = endBannerMarkY(cy, fs, stacked > 0 ? cy + totalH / 2 : undefined, endBanners);
          ctx.fillText(p.watermarkText, cx, wy);
          ctx.restore();
        }
      }

      // --- teams --- the scoreboard in a corner of the exported square and, when the run is over, the winner banner with confetti
      if (teamLayer.isActive()) {
        teamLayer.drawOverlay(ctx, engine, {
          width: size.width,
          height: size.height,
          dtMs: !p.isPaused && p.isStarted ? frameMs : 0,
          inset: teamInset,
          // The mode's own banner in the middle – an escape, or --- gerald-multipliers --- OUTGREW THE ARENA – moves the winner's lower.
          modeBanner: (engine.isShatterMode() && engine.hasShatterEscaped() && collapseDone(engine.getShatterView())) /* --- shatter-demolition --- */ || (isColorMatch && engine.hasColorMatchEscaped()) || multView.outgrown || (!!lcView && lcView.finished) /* --- land-claim --- (its verdict in the middle) */ || endBannerMid /* --- end-banner --- (any mode's end banner there) */,
          holdBanner: cam.holdsEndScreen(), // --- camera --- the winner banner waits for the escape replay
          modeVerdict: !!lcView && landClaimVerdictShows(lcView) /* --- verdict-plate --- (Land Claim's plate names the winner: no second card) */ || (!!flView && !!house), // --- heavy-rules --- (the fight's own verdict in the house look, when its finish says so)
          ownCounter: !!loopHudRef.current || (!!flView && house) /* --- heavy-rules --- (a fight counts no team's walls) */, // --- plate-redesign --- (the loop HUD's counter is handed below: it stands before the leading team's)
        });
      }

      // Top / bottom text (the recorder draws its own copy at export resolution)
      liveEdgeTextLines(Math.min(size.width, size.height), cy, arena, p.textSize, !!p.topText, !!p.bottomText, edgeLines);
      if ((p.topText || p.bottomText) && !recordingRef.current) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = 0.95;
        ctx.shadowColor = "rgba(0, 0, 0, 0.7)";
        ctx.shadowBlur = 8;
        const textWidth = Math.min(size.width, Math.min(size.width, size.height) * p.textFrame); // --- edge-text-fit ---
        if (p.topText) drawEdgeText(ctx, p.topText, cx, edgeLines.topY, edgeLines.fontSize, textWidth);
        if (p.bottomText) drawEdgeText(ctx, p.bottomText, cx, edgeLines.bottomY, edgeLines.fontSize, textWidth);
        ctx.restore();
      }
      // --- loop-foundation --- the loop HUD, previewed live around the ring (the recorder draws it into the export frame itself)
      const hudSpec = loopHudRef.current;
      // --- low-findings-2 --- the HUD's counter shows Ring Escape's time in the ring (while recording the recorder draws it: "")
      let hudRingText: string | null = hudSpec?.ringTimer ? "" : null;
      let hudRingY = -1;
      loopHudLive.top = -Infinity;
      loopHudLive.bottom = Infinity;
      loopHudLiveText = "";
      const measureHud = !!hudSpec && (!recordingRef.current || loopHudPictureRef.current < 0); // --- hud-room --- (a recording keeps the share it started with)
      if (hudSpec && measureHud) {
        const ring = pfView ? perfectFitExtentPx(pfView) /* --- perfect-fit --- (the square: the tray, the box and its words) */ : brView ? brickRebuildExtentPx(brView) /* --- brick-rebuild --- (the box and its counters, or the circle) */ : waveView ? waveTankExtentPx(waveView) /* --- wave-tank --- (the tank, its crests and its bells) */ : drawingView ? drawingMachineExtentPx(drawingView) /* --- drawing-machine --- (the paper and its rollers, or the outer orbit) */ : machineView ? beatMachineExtentPx(machineView) /* --- beat-machine --- (the machine's box) */ : efView ? ellipseFociExtentPx(efView) /* --- ellipse-foci --- (the pool and its rim) */ : vortexView && vortexView.funnel.view === "perspective" ? funnelExtentPx(vortexView) /* --- funnel-spin --- (the perspective's whole funnel) */ : hoopsView ? hoopsExtentPx(hoopsView) /* --- bead-hoops --- (the hoops, the axis' tip and the pivot) */ : (outerWallRadius(engine.getCircularWalls()) /* --- low-findings-2 --- (the outermost ring: Classic's rings run inner to outer) */ ?? (starView ? starView.field.radius /* --- chord-stars --- (its own circle) */ : arena));
        // --- hud-room --- the share of the square the picture takes, for a square export's title and counter around it: all of it under
        // a mode's or the teams' band, a Top / Bottom Text or a caption at the edges, and in every mode that may write at the
        // square's edges itself (Portal's teleports, the vortex's title)
        {
          const side = Math.min(size.width, size.height);
          const edgeCaption = captionsRef.current?.captions.some((c) => c.position !== "center") ?? false;
          const ownField = LOOP_HUD_MARGIN_MODES.includes(engine.getCurrentModeName()) && (!isPoly || engine.getPolyrhythmView().geometry?.layout === "rings") && (!isDp || !!engine.getDoublePendulumView().fan);
          const whole = !ownField || modeTopHud > 0 || teamLayer.isActive() || !!arenaView?.field || !!p.topText || !!p.bottomText || edgeCaption;
          loopHudPictureRef.current = whole ? 1 : Math.min(1, (2 * ring) / side + 0.03); // (0.03: the ring's own line and glow)
        }
        if (house) loopHudPictureRef.current = 1; // --- plate-redesign --- (no lines around the picture: the head block has its own room)
        if (!recordingRef.current && !house) {
          const hudFrame = loopHudFrame(hudSpec, loopHudCount(engine));
          const hudLayout = loopHudLiveLayout(size.width, size.height, cy, Math.min(ring, Math.min(size.width, size.height) / 2));
          if (hudFrame.topBand && modeTopHud > 0) stackLoopHudBelow(hudLayout, modeTopHud); // --- low-findings-2 --- (under Land Claim's band, never over it)
          drawLoopHud(ctx, size.width, hudFrame, hudLayout);
          loopHudBands(hudLayout, hudFrame, loopHudLive);
          if (hudSpec.ringTimer) {
            hudRingText = hudFrame.counter;
            hudRingY = hudFrame.counter ? hudLayout.counterY : -1;
          }
          // --- low-findings --- the ring's top and bottom, then each line's centre and font size (−1: left out – no room in its margin)
          const hudRing = Math.min(ring, Math.min(size.width, size.height) / 2);
          loopHudLiveText = [cy - hudRing, cy + hudRing, hudFrame.title ? hudLayout.titleY : -1, hudLayout.titleSize, hudFrame.counter ? hudLayout.counterY : -1, hudLayout.counterSize].map((v) => v.toFixed(1)).join(",");
        }
      }
      // --- plate-redesign --- the house look: the loop HUD's title is the head block's hook, its subtitle the quiet line over
      // it and its counter the block's counter, unless the canvas' own counter is there already. Its lines around the ring
      // are not drawn, live or in a clip. The hook is the title as it was written (the loop HUD sets its own in lower case),
      // with a capital first letter: a name in it keeps its capital. With no title typed the hook is the mode's default
      // (the message `ClipHooks.<modeId>`, handed over in the spec), and a mode without one shows none (lib/loop/hud.ts
      // `loopHudHouseWords()`). The start look says the same words with the loop HUD off (`houseHook`, the setting `clipHook`):
      // no counter comes with them, the mode hands its own.
      const hookSpec = hudSpec ? null : houseHookRef.current;
      if (house && (hudSpec || hookSpec)) {
        const hudFrame = hudSpec ? loopHudFrame(hudSpec, loopHudCount(engine)) : null;
        const words = hudSpec && hudFrame ? loopHudHouseWords(hudSpec, hudFrame) : houseHookWords(hookSpec!);
        const { house: ownWords, locale } = hudSpec ?? { house: hookSpec!, locale: hookSpec!.locale };
        const oneColour = !!lcView?.pyramid && lcView.teams < 2; // (a pyramid of one colour has nobody to claim more land than: the loop HUD's title, or no question)
        const held = (!!hookSpec && !hookSpec.title?.trim() && (!!headOpen()?.hook || oneColour)) || (!!flView && !ownWords?.title?.trim()) /* --- heavy-rules --- (Fight League asks with its fighters' names, under a loop HUD too) */; // (a title typed in the mode's own field, String Battle's or Land Claim's, is the hook already)
        handHook(held ? "" : capitalFirst(words.hook, locale), words.alpha, capitalFirst(loopHudHouseLine(words.sub), locale));
        if (ownWords && !ownWords.title?.trim() && illusionView) handHook(illusionHouseHook(illusionView.type, labelsRef.current ?? DEFAULT_LABELS)); // (Circle Illusion's rings and nested circles hide nothing: a hook of their own, while no title is typed)
        if (hudSpec?.house && !hudSpec.house.title?.trim() && oneColour) handHook(capitalFirst(hudSpec.title, locale));
        if (hudFrame?.counter) handCounter(hudFrame.counter);
      }
      // --- ring-escape --- Classic's time in the ring: "ring k: t s" in the loop HUD's amber counter style under the rings (inside
      // the recorded square, so the clips carry it), "out in t s" once the ball is out; data-ring-* for tools and the smoke test
      {
        const reLook = ringEscapeRef.current;
        const reView = reLook ? engine.getRingEscapeView() : null;
        ringLineBottom = Infinity;
        let reText = "";
        if (reLook && reView && reLook.timer && hudRingText !== null) {
          // --- low-findings-2 --- the loop HUD is on: its counter shows the time in the ring (the line under the rings would repeat it)
          reText = hudRingText;
          ringLine.y = hudRingY;
        } else if (reLook && reView && reLook.timer && house) {
          // --- plate-redesign --- the house look: no amber line under the rings; the time in the ring is the head block's
          // counter (handed over above, before the rings left)
          reText = ringLine.textAt(reView, engine.getElapsedMs(), reLook);
          ringLine.y = -1;
        } else if (reLook && reView && reLook.timer) {
          reText = ringLine.textAt(reView, engine.getElapsedMs(), reLook);
          const outer = walls.length > 0 ? walls[walls.length - 1].radius : arena;
          const bands = ringLine.draw(ctx, size.width, size.height, cy, Math.min(outer, Math.min(size.width, size.height) / 2), reText, reLook.light);
          ringLineBottom = bands.bottom;
        } else ringLine.y = -1;
        writeRingEscapeData(setCanvasData, clearRingData, reView, reLook, walls, reText, ringLine.y);
      }

      // --- captions --- countdown, wall counter, progress bar, question and text captions inside the exported square (so
      // recordings have them), animated on the simulation clock; live, they keep clear of the page's buttons and the scoreboard,
      // and always of the Top / Bottom Text – the canvas' own lines, or while recording the ones the recorder draws into the
      // export frame. While a clip is recorded the countdown and the progress bar count the clip (real seconds since Record).
      const captionOptions = captionsRef.current;
      if (captionOptions) {
        const side = Math.min(size.width, size.height);
        const exportSize = recordingRef.current ? exportSizeRef.current : null;
        if (exportSize && (p.topText || p.bottomText)) {
          recordingTextLayout(exportSize.width, exportSize.height, p.textSize, exportText);
          exportEdgeTextLines(exportText, exportSize.width, exportSize.height, side, cy - side / 2, !!p.topText, !!p.bottomText, edgeLines);
        }
        captionView.width = size.width;
        captionView.height = size.height;
        captionView.insetTop = 0;
        captionView.insetBottom = 0;
        // --- viral-bot --- an arena game's scoreboard band (the top HUD_BAND of the square) is the top captions' limit too
        const arenaHudBottom = arenaView?.field ? (size.height - side) / 2 + HUD_BAND * side : 0;
        edgeTextBounds(edgeLines, Math.max(teamLayer.isActive() ? teamLayer.scoreboardBottom : 0, arenaHudBottom, modeTopHud), captionView); // --- review fix (modes-gerald-odd) --- (the mode's top HUD)
        if (flView && flLayer.boxesTop < Infinity) captionView.bottomMax = Math.min(captionView.bottomMax, flLayer.boxesTop); // --- fight-league --- (above the ability boxes)
        if (sbView && sbView.circle && scLayer.stripTop < Infinity) captionView.bottomMax = Math.min(captionView.bottomMax, scLayer.stripTop); // --- string-circle --- (above the standings strip)
        captionView.dtMs = !p.isPaused && p.isStarted ? frameMs : 0;
        captionView.winner = lcView && lcView.finished && lcView.verdict.winner >= 0 ? lcLayer.nameOf(lcView.verdict.winner) : ""; // --- land-claim --- a question's [winner]
        if (sbView && sbView.finished && sbView.winner >= 0) captionView.winner = sbView.circle ? scLayer.nameOf(sbView.winner) : sbLayer.nameOf(sbView.winner); // --- string-circle --- (the String Battle's winner too)
        if (flView && flView.finished) captionView.winner = flClipWinnerName(flView); // --- fl-overhaul --- (Stage 6) Make a clip's "[winner] wins!" (a bracket's champion, the boss or its conqueror)
        // (--- review fix (modes-gerald-odd) --- on the run's pace: less the real time the slow motion added since Record, as the clip is extended by it)
        captionView.clipTimeSec = recordingRef.current ? Math.max(0, now - clipStartRef.current - Math.max(0, cam.getSlowLagMs() - clipLag0Ref.current)) / 1000 : -1;
        captionView.house = house; // --- plate-redesign ---
        captionLayer.draw(ctx, engine, captionOptions, captionView);
        if (house) handCaptions(captionLayer.head, hudSpec ? !hudSpec.house?.title?.trim() : !!hookSpec && !hookSpec.title?.trim()); // --- plate-redesign ---
      } else captionLayer.clear();

      // --- bounce-math --- "Show values": the ball that bounced last and every rule's fire count, inside the recorded square (so
      // clips have it) – in its bottom-left corner above the bottom text and the song bar, or in the top-right
      // corner below the scoreboard, SLOW-MO and the top text while bottom captions are on screen
      {
        const bmView = engine.getBounceMathView();
        if (bmView.active && bmView.showValues) {
          const side = Math.min(size.width, size.height);
          let bottom = cy + side / 2;
          if (p.bottomText) bottom = Math.min(bottom, edgeLines.bottomY - 0.75 * edgeLines.fontSize);
          if (songProgressRef.current !== null) bottom = Math.min(bottom, size.height - 14);
          if (multBoard) bottom = Math.min(bottom, cy + side / 2 - 0.025 * side - 1.5 * Math.max(16, 0.06 * side) - 6); // (above the multipliers board's HOME counter)
          const slowMo = multView.active && multView.dilation < 1 ? 0.025 * side + 1.6 * Math.max(11, 0.034 * side) + 6 : 0;
          const top = Math.max(cy - side / 2 + slowMo, teamLayer.isActive() ? teamLayer.scoreboardBottom + 6 : 0, p.topText ? edgeLines.topY + 0.75 * edgeLines.fontSize : 0);
          const bmLabels = (labelsRef.current ?? DEFAULT_LABELS).bounceMath ?? DEFAULT_BOUNCE_MATH_LABELS;
          bmLayer.drawHud(ctx, bmView, bmLabels, { x0: cx - side / 2, y0: cy - side / 2, side, bottom, top, toTop: captionLayer.usesBottom }, engine.getElapsedMs());
        } else bmLayer.drawn = false;
      }

      // Song slicer: thin progress bar along the bottom edge (part of the recording too)
      const songProgress = songProgressRef.current;
      if (songProgress !== null) {
        const barW = 2 * arena;
        const x0 = cx - barW / 2;
        const y0 = size.height - 6;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + barW, y0);
        ctx.stroke();
        if (songProgress > 0) {
          ctx.strokeStyle = CLIP.bone; // --- plate-redesign --- (a tool's line: bone, no glow)
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + barW * songProgress, y0);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Audio-reactive outer ring
      const intensity = audioRef.current;
      if (intensity > 0.3) {
        ctx.strokeStyle = `rgba(6, 182, 212, ${0.3 * intensity})`; // (--- hud-alpha --- 0.5 at the pass's old 0.6: as bright as it was)
        ctx.lineWidth = 3 + 4 * intensity;
        ctx.beginPath();
        ctx.arc(cx, cy, arena + 20 * intensity, 0, TWO_PI);
        ctx.stroke();
      }
      // --- camera --- the REPLAY badge (screen space, part of the recording too); at the bottom when the top text or the
      // teams' scoreboard is there (below the scoreboard when the bottom text is in use too)
      const scoreboardBottom = Math.max(teamLayer.isActive() ? teamLayer.scoreboardBottom : 0, modeTopHud); // --- teams --- (--- review fix (modes-gerald-odd) --- and the mode's top HUD)
      const replayAtBottom = (!!p.topText || scoreboardBottom > 0 || (captionLayer.usesTop && !captionLayer.usesBottom)) && !p.bottomText; // --- captions --- (top captions)
      cam.drawOverlay(ctx, size.width, size.height, (labelsRef.current ?? DEFAULT_LABELS).replay ?? "REPLAY", replayAtBottom, replayAtBottom ? 0 : scoreboardBottom);
      if (sbView) sbLayer.applyGlitch(ctx); // --- odd-string-battle --- the neon style's glitch bars over the finished frame
      ctx.restore();

      // Picture Paint: mirror what the HUD shows onto the element (data-paint-*) so tools and the smoke test can read it.
      if (engine.isPaintMode()) {
        const paint = engine.getPaintState();
        setCanvasData("paintCoverage", String(Math.round(100 * paint.coverage)));
        setCanvasData("paintPicture", paint.picture ? "1" : "0");
        setCanvasData("paintPace", paint.pace ?? "");
        setCanvasData("paintBeat", paint.beatActive ? String(Math.round(paint.bpm)) : "0");
      } else if (canvas.dataset.paintCoverage !== undefined) {
        for (const key of ["paintCoverage", "paintPicture", "paintPace", "paintBeat"]) delete canvas.dataset[key];
      }
      // Bouncing Shapes: hit, corner and finished-shape counts (data-box-*) for tools and the smoke test.
      if (isBox) {
        const view = engine.getBoxView();
        setCanvasData("boxHits", String(view.totalHits));
        setCanvasData("boxCorners", String(view.cornerHits));
        setCanvasData("boxDone", String(view.doneCount));
      } else if (canvas.dataset.boxHits !== undefined) {
        for (const key of ["boxHits", "boxCorners", "boxDone"]) delete canvas.dataset[key];
      }
      // Pendulum Wave: note, chord and cycle counts (data-pendulum-*) for tools and the smoke test.
      if (isPendulum) {
        const view = engine.getPendulumView();
        setCanvasData("pendulumNotes", String(view.noteCount));
        setCanvasData("pendulumChords", String(view.chordCount));
        setCanvasData("pendulumCycles", String(view.cyclesDone));
      } else if (canvas.dataset.pendulumNotes !== undefined) {
        for (const key of ["pendulumNotes", "pendulumChords", "pendulumCycles"]) delete canvas.dataset[key];
      }
      // --- ellipse-foci --- Focus Shot: convergences, volleys, wall hits, sound events, spreads, the arrival error (data-ef-*)
      if (efView) writeEllipseFociDataset(efView, efLayer, setCanvasData);
      else if (canvas.dataset.efBalls !== undefined) for (const key of ELLIPSE_FOCI_DATA_KEYS) delete canvas.dataset[key];
      // --- beat-machine --- Beat Machines: notes, sounds, seams and the seam check, marbles in flight, spares (data-bm-*)
      if (machineView) writeBeatMachineDataset(machineView, machineLayer, setCanvasData);
      else if (canvas.dataset.bmVariant !== undefined) for (const key of BEAT_MACHINE_DATA_KEYS) delete canvas.dataset[key];
      // --- wave-tank --- Wave Tank: the section and its changes, the seam check, the bells' levels and strikes, NaN guard (data-wt-*)
      if (waveView) writeWaveTankDataset(waveView, waveLayer, setCanvasData);
      else if (canvas.dataset.wtModel !== undefined) for (const key of WAVE_TANK_DATA_KEYS) delete canvas.dataset[key];
      // --- brick-rebuild --- Brick Smash: the phase, the bricks, the balls, the seams, the first clear, the rebuild, the layer (data-br-*)
      if (brView) writeBrickRebuildDataset(brView, brLayer, setCanvasData);
      else if (canvas.dataset.brPhase !== undefined) for (const key of BRICK_REBUILD_DATA_KEYS) delete canvas.dataset[key];
      // --- drawing-machine --- Drawing Machines: the cycle and its phase, the year and its peak, scrolls, rewinds, the trace, chords, marks and sounds (data-dm-*)
      if (drawingView) writeDrawingMachineDataset(drawingView, drawingLayer, setCanvasData);
      else if (canvas.dataset.dmMachine !== undefined) for (const key of DRAWING_MACHINE_DATA_KEYS) delete canvas.dataset[key];
      // --- perfect-fit --- Perfect Fit: rectangles, lines, seams and the empty box at each, pieces, sounds, the beat (data-pf-*)
      if (pfView) writePerfectFitDataset(pfView, pfLayer, setCanvasData);
      else if (canvas.dataset.pfVariant !== undefined) for (const key of PERFECT_FIT_DATA_KEYS) delete canvas.dataset[key];
      // --- jdm-polyrhythm --- voice, tick, alignment and cycle counts (data-poly-*) for tools and the smoke test.
      if (isPoly) {
        const view = engine.getPolyrhythmView();
        setCanvasData("polyVoices", String(view.count));
        setCanvasData("polyTicks", String(view.tickCount));
        setCanvasData("polyAlignments", String(view.alignCount));
        setCanvasData("polyCycles", String(view.cyclesDone));
        setCanvasData("polyLayout", view.settings.layout);
        // --- phase-spiral --- arms, dots, the in-line meter (%), its riser crossings, the loop sounds and the palette
        setCanvasData("polyArms", String(view.arms));
        setCanvasData("polyDots", String(view.dotCount));
        setCanvasData("polyInLine", String(inLinePercent(view.inLine)));
        setCanvasData("polyCrossings", String(view.progressCrossings));
        setCanvasData("polyLoopSound", view.settings.loopSound ? "1" : "0");
        setCanvasData("polyPalette", view.settings.palette);
      } else if (canvas.dataset.polyTicks !== undefined) {
        for (const key of ["polyVoices", "polyTicks", "polyAlignments", "polyCycles", "polyLayout"]) delete canvas.dataset[key];
        for (const key of ["polyArms", "polyDots", "polyInLine", "polyCrossings", "polyLoopSound", "polyPalette"]) delete canvas.dataset[key]; // --- phase-spiral ---
      }

      // --- gerald-faces --- the characters (face style, the first ball's expression, faces drawn, label) as data-face-* for tools and the smoke test
      if (faces.isActive()) {
        setCanvasData("face", faces.face());
        setCanvasData("faceExpression", faces.primaryExpression());
        setCanvasData("faceCount", String(faces.facesDrawn));
        setCanvasData("nameLabel", faces.labelShown);
      } else if (canvas.dataset.face !== undefined) {
        for (const key of ["face", "faceExpression", "faceCount", "nameLabel"]) delete canvas.dataset[key];
      }
      // --- jdm-collisions --- Collision Playground: bodies, collisions, notes and the anti-collision state (data-collide-*) for tools and the smoke test.
      if (isCollide) {
        const view = engine.getCollideView();
        setCanvasData("collideBodies", String(view.count));
        setCanvasData("collideCollisions", String(view.collisions));
        setCanvasData("collideNotes", String(view.notes));
        setCanvasData("collideAnti", view.antiActive ? "1" : "0");
        setCanvasData("collideLeft", String(view.left)); // --- collide-pour ---
        setCanvasData("collideEmpty", view.empty ? "1" : "0");
      } else if (canvas.dataset.collideBodies !== undefined) {
        for (const key of ["collideBodies", "collideCollisions", "collideNotes", "collideAnti", "collideLeft", "collideEmpty"]) delete canvas.dataset[key];
      }
      // --- jdm-double-pendulum --- pendulums, rods, strings, plucks, sparring hits, the energy drift (ppm) and the finish (data-dp-*) for tools and the smoke test.
      if (isDp) {
        const view = engine.getDoublePendulumView();
        setCanvasData("dpPendulums", String(view.count));
        setCanvasData("dpSegments", String(view.segments));
        setCanvasData("dpStrings", String(view.strings.length));
        setCanvasData("dpLayout", view.settings.stringLayout);
        setCanvasData("dpSpar", view.settings.spar ? "1" : "0");
        setCanvasData("dpPlucks", String(view.plucks));
        setCanvasData("dpHits", String(view.hitCount));
        setCanvasData("dpDrift", String(Math.round(1e6 * engine.getDoublePendulumEnergyDrift())));
        setCanvasData("dpDone", view.finished ? "1" : "0");
        writeChaosFanData(view.fan, setCanvasData, canvas.dataset); // --- chaos-fan --- (data-dp-fan-*: the spread, forwards / backwards, the split, the step budget)
      } else if (canvas.dataset.dpPendulums !== undefined) {
        writeChaosFanData(null, setCanvasData, canvas.dataset); // --- chaos-fan ---
        for (const key of ["dpPendulums", "dpSegments", "dpStrings", "dpLayout", "dpSpar", "dpPlucks", "dpHits", "dpDrift", "dpDone"]) delete canvas.dataset[key];
      }
      // --- jdm-illusions --- Circle Illusion (data-illusion-*) and the wobbly walls (data-wobble: walls wobbling this frame) for tools and the smoke test
      if (illusionView) {
        const iv = illusionView;
        setCanvasData("illusionType", iv.type);
        setCanvasData("illusionBodies", String(iv.count));
        setCanvasData("illusionNotes", String(iv.noteCount));
        setCanvasData("illusionCycles", String(iv.cyclesDone));
        setCanvasData("illusionAlignments", String(iv.alignCount));
        setCanvasData("illusionCollisions", String(iv.collisions));
        setCanvasData("illusionCoverage", String(Math.floor(100 * iv.coverage)));
        setCanvasData("illusionPattern", iv.pattern ? iv.pattern.id : "");
        setCanvasData("illusionFinished", iv.finished ? "1" : "0");
        setCanvasData("illusionCircleError", iv.circleError.toFixed(3));
        setCanvasData("illusionJoined", String(iv.joined)); // --- illusion-stage ---
        setCanvasData("illusionCircleShown", iv.revealed ? "1" : "0");
        setCanvasData("illusionProbe", iv.pattern ? `${Math.round(iv.pattern.probeX)},${Math.round(iv.pattern.probeY)}` : "");
        setCanvasData("illusionPaper", iv.type === "whitespace" ? `${Math.round(iv.cx)},${Math.round(iv.cy + 0.85 * iv.radius)}` : "");
      } else if (canvas.dataset.illusionType !== undefined) {
        for (const key of ["illusionType", "illusionBodies", "illusionNotes", "illusionCycles", "illusionAlignments", "illusionCollisions", "illusionCoverage", "illusionPattern", "illusionFinished", "illusionCircleError", "illusionProbe", "illusionPaper"]) delete canvas.dataset[key];
      }
      if (wobble.on) {
        setCanvasData("wobble", String(wobble.wobbling));
        // The largest displacement drawn this run, px and as a share of that wall's full amplitude (the cap: below 1).
        setCanvasData("wobbleMaxPx", wobble.runMaxPx.toFixed(1));
        setCanvasData("wobblePeak", wobble.runPeak.toFixed(3));
      } else if (canvas.dataset.wobble !== undefined) for (const key of ["wobble", "wobbleMaxPx", "wobblePeak"]) delete canvas.dataset[key];
      // --- end jdm-illusions ---
      // --- odd-string-battle --- String Battle (data-sb-*): balls, lives, kills, threads, the rule and style, the finale, the verdict, the rig and what was drawn
      if (sbView) {
        let lives = "";
        let kills = "";
        for (let i = 0; i < sbView.fighters.length; i++) {
          lives += `${i > 0 ? "," : ""}${sbView.fighters[i].lives}`;
          kills += `${i > 0 ? "," : ""}${sbView.fighters[i].kills}`;
        }
        setCanvasData("sbBalls", String(sbView.count));
        setCanvasData("sbAlive", String(sbView.alive));
        setCanvasData("sbLives", lives);
        setCanvasData("sbKills", kills);
        setCanvasData("sbStrings", String(sbView.liveStrings));
        setCanvasData("sbCuts", String(sbView.cuts));
        setCanvasData("sbLivesLost", String(sbView.livesLost));
        setCanvasData("sbBounces", String(sbView.bounces));
        setCanvasData("sbRule", sbView.settings.rule);
        setCanvasData("sbStyle", sbView.settings.style);
        setCanvasData("sbFinale", sbView.finale ? "1" : "0");
        setCanvasData("sbSpeed", sbView.finaleFactor.toFixed(2));
        setCanvasData("sbFinished", sbView.finished ? "1" : "0");
        setCanvasData("sbWinner", String(sbView.winner));
        setCanvasData("sbWinnerName", sbView.finished && sbView.winner >= 0 ? sbLayer.nameOf(sbView.winner) : "");
        setCanvasData("sbRig", String(sbView.forcedWinner));
        setCanvasData("sbShields", String(sbView.shields));
        setCanvasData("sbSlowMos", String(sbView.slowMos));
        setCanvasData("sbGlitches", String(sbLayer.glitches));
        setCanvasData("sbStrobe", String(sbLayer.strobeFrames));
        setCanvasData("sbPainted", String(sbLayer.painted));
        setCanvasData("sbWobble", String(sbLayer.wobbling));
        setCanvasData("sbBadge", sbLayer.badgeDrawn ? "1" : "0");
        setCanvasData("sbBadgeRight", sbLayer.badgeDrawn && sbLayer.badgeRight ? "1" : "0"); // --- review fix (modes-gerald-odd) --- (clear of the scoreboard)
        setCanvasData("sbHud", sbLayer.hudDrawn ? "1" : "0");
        setCanvasData("sbBanner", sbLayer.bannerDrawn ? "1" : "0");
        setCanvasData("sbReducedMotion", sbLayer.reducedMotion ? "1" : "0");
        // Where the cut rule tests each fighter's next move from (its previous position) against its ball – the largest
        // gap, 0 between steps – and whether every ball is inside the ring: a resize must keep both.
        let stalePx = 0;
        let inRing = true;
        for (const b of engine.getBalls()) {
          const t = b.team;
          if (t === undefined || t < 0 || t >= sbView.fighters.length) continue;
          const f = sbView.fighters[t];
          if (!f.alive || f.id !== b.id) continue;
          const gap = Math.hypot(b.x - f.px, b.y - f.py);
          if (gap > stalePx) stalePx = gap;
          if (Math.hypot(b.x - sbView.cx, b.y - sbView.cy) + b.radius > sbView.radius + 1) inRing = false;
        }
        setCanvasData("sbStalePx", stalePx.toFixed(1));
        setCanvasData("sbInRing", inRing ? "1" : "0");
        // --- string-circle --- the circle style (data-sb-*): the arena, the rim's coverage and the fans per team, the strings
        // anchored, the sounds, the title, the badges and names, what was drawn – and its overlay's own badge / HUD / banner
        if (sbView.circle) {
          writeStringCircleDataset(sbView, scLayer, engine.getBalls(), setCanvasData);
          setCanvasData("sbWinnerName", sbView.finished && sbView.winner >= 0 ? scLayer.nameOf(sbView.winner) : "");
          setCanvasData("sbBadge", "0");
          setCanvasData("sbBadgeRight", "0");
          setCanvasData("sbHud", scLayer.hudDrawn ? "1" : "0");
          setCanvasData("sbBanner", scLayer.bannerDrawn ? "1" : "0");
        } else if (canvas.dataset.sbArena !== undefined) for (const key of STRING_CIRCLE_DATA_KEYS) delete canvas.dataset[key];
        // --- string-battle-alive --- the life rule, every fighter's live threads and the final duel
        setCanvasData("sbLife", sbView.settings.life === "lives" ? "lives" : "strings");
        setCanvasData("sbThreads", threadsText(sbView.fighters));
        setCanvasData("sbThreadsLost", String(sbView.threadsLost));
        setCanvasData("sbNumbers", sbView.circle ? "" : sbLayer.numbers);
        setCanvasData("sbShielded", sbView.circle ? "" : sbLayer.shieldedSlots);
        writeStringDuelDataset(sbView, duelLayer, setCanvasData);
        setCanvasData("sbDips", String(cam.dips));
      } else if (canvas.dataset.sbBalls !== undefined) {
        for (const key of ["sbLife", "sbThreads", "sbThreadsLost", "sbNumbers", "sbShielded", "sbDips", ...STRING_DUEL_DATA_KEYS]) delete canvas.dataset[key]; // --- string-battle-alive ---
        for (const key of STRING_CIRCLE_DATA_KEYS) delete canvas.dataset[key]; // --- string-circle ---
        for (const key of ["sbBalls", "sbAlive", "sbLives", "sbKills", "sbStrings", "sbCuts", "sbLivesLost", "sbBounces", "sbRule", "sbStyle", "sbFinale", "sbSpeed", "sbFinished", "sbWinner", "sbWinnerName", "sbRig", "sbShields", "sbSlowMos", "sbGlitches", "sbStrobe", "sbPainted", "sbWobble", "sbBadge", "sbBadgeRight", "sbHud", "sbBanner", "sbReducedMotion", "sbStalePx", "sbInRing"]) delete canvas.dataset[key];
      }
      // --- end odd-string-battle ---
      // --- odd-territory --- Territory (data-ty-*): the board, counts and percentages, the powers' work, the verdict, the rig and what was drawn
      if (tyView) writeTerritoryDataset(tyView, tyLayer, engine.getBalls(), setCanvasData);
      else if (canvas.dataset.tyTeams !== undefined) for (const key of TERRITORY_DATA_KEYS) delete canvas.dataset[key];
      // --- land-claim --- Land Claim (data-lc-*): the wall, the land and balls per competitor, knocks / spawns / steals, the verdict, the rig and what was drawn
      if (lcView) writeLandClaimDataset(lcView, lcLayer, engine.getBalls(), setCanvasData);
      else if (canvas.dataset.lcTeams !== undefined) for (const key of LAND_CLAIM_DATA_KEYS) delete canvas.dataset[key];
      // --- jdm-arena-games --- the arena game in play (data-arena-*): squares alive, clashes, KOs, power-ups taken, the zone, the
      // score, the flags, captures / drops / returns, notes and the result, for tools and the smoke test
      if (arenaView) {
        let alive = 0;
        for (let k = 0; k < arenaView.count; k++) alive += arenaView.alive[k];
        setCanvasData("arenaGame", arenaView.game);
        setCanvasData("arenaSquares", String(arenaView.count));
        setCanvasData("arenaAlive", String(alive));
        setCanvasData("arenaDrawn", String(arenaLayer.squaresDrawn));
        setCanvasData("arenaHits", String(arenaView.hits));
        setCanvasData("arenaKos", String(arenaView.kos.length));
        setCanvasData("arenaPickups", String(arenaView.pickups));
        setCanvasData("arenaZone", String(Math.round(100 * arenaView.zone)));
        setCanvasData("arenaScore", `${arenaView.scores[0]}:${arenaView.scores[1]}`);
        setCanvasData("arenaFlags", arenaView.flags.map((f) => f.state).join(","));
        setCanvasData("arenaCaptures", String(arenaView.captures));
        setCanvasData("arenaDrops", String(arenaView.drops));
        setCanvasData("arenaReturns", String(arenaView.returns));
        setCanvasData("arenaNotes", String(arenaView.notes));
        setCanvasData("arenaFinished", arenaView.finished ? "1" : "0");
        setCanvasData("arenaWinner", arenaView.finished ? (arenaView.winner >= 0 ? arenaLayer.nameOf(arenaView.winner) : "draw") : "");
        setCanvasData("arenaFinishSec", arenaView.finished ? (arenaView.finishMs / 1000).toFixed(3) : "");
      } else if (canvas.dataset.arenaGame !== undefined) {
        for (const key of ["arenaGame", "arenaSquares", "arenaAlive", "arenaDrawn", "arenaHits", "arenaKos", "arenaPickups", "arenaZone", "arenaScore", "arenaFlags", "arenaCaptures", "arenaDrops", "arenaReturns", "arenaNotes", "arenaFinished", "arenaWinner", "arenaFinishSec"]) delete canvas.dataset[key];
      }
      // --- end jdm-arena-games ---
      cam.syncData(canvas); // --- camera --- replay phase, view scale, time scale and the shake / slow-motion / replay counts (data-camera-*)
      // --- obstacle-editor --- obstacles in play, editing, the selection, hits, bumper kicks and the first spinner's angle (data-obstacle*) for tools and the smoke test
      if (editorField) {
        setCanvasData("obstacles", String(editorField.count));
        setCanvasData("obstacleEditing", obstacleRender.editing ? "1" : "0");
        setCanvasData("obstacleSelected", String(obstacleLayer.selected));
        setCanvasData("obstacleHits", String(editorField.hitCount));
        setCanvasData("bumperHits", String(editorField.bumpCount));
        const spinner = editorField.kinds.indexOf("spinner");
        const spinItem = spinner >= 0 ? editorField.items[spinner] : null;
        setCanvasData("spinnerAngle", spinItem && spinItem.kind === "segment" ? String(Math.round((spinItem.angle * 180) / Math.PI)) : "");
      } else if (canvas.dataset.obstacles !== undefined) {
        for (const key of ["obstacles", "obstacleEditing", "obstacleSelected", "obstacleHits", "bumperHits", "spinnerAngle"]) delete canvas.dataset[key];
      }

      // --- teams --- teams in play, per-team "bounces/walls/escapes" and first escape, the winner, the names drawn and the scoreboard (data-team-*) for tools and the smoke test
      if (teamLayer.isActive()) {
        const o = teamsRef.current;
        setCanvasData("teams", String(teamLayer.teamsInPlay()));
        setCanvasData("teamStats", teamLayer.statsText(engine));
        setCanvasData("teamFirstEscapes", teamLayer.firstEscapesText(engine)); // who got out first, whatever flies out after the run is over
        setCanvasData("teamWinner", teamLayer.winnerText());
        setCanvasData("teamLabels", String(teamLayer.labelsDrawn));
        setCanvasData("scoreboard", o && o.showScoreboard ? o.position : "off");
        setCanvasData("scoreboardBottom", String(Math.round(teamLayer.scoreboardBottom))); // --- gerald-multipliers --- the HUD starts below it
      } else if (canvas.dataset.teams !== undefined) {
        for (const key of ["teams", "teamStats", "teamFirstEscapes", "teamWinner", "teamLabels", "scoreboard", "scoreboardBottom"]) delete canvas.dataset[key];
      }
      // --- captions --- captions drawn, the values they show ("0:27 | Wall 2/7 | Will it escape? → YES!") and the answer's reveal
      // (data-caption-*); where the top / bottom stacks start and the Top / Bottom Text lines they keep clear of ("top,bottom" and
      // "top,bottom,font size", CSS px – while recording, the lines the recorder draws, mapped onto the canvas)
      if (captionOptions) {
        setCanvasData("captions", String(captionLayer.drawn));
        setCanvasData("captionTexts", captionLayer.summary);
        setCanvasData("captionReveal", captionLayer.revealed ? "1" : "0");
        setCanvasData("captionModeHud", modeTopHud.toFixed(1)); // --- review fix (modes-gerald-odd) --- the mode's top HUD the stack starts below (0: none)
        const st = captionLayer.starts;
        if (st.top !== mirrored.stackTop || st.bottom !== mirrored.stackBottom) {
          mirrored.stackTop = st.top;
          mirrored.stackBottom = st.bottom;
          setCanvasData("captionStack", `${st.top.toFixed(1)},${st.bottom.toFixed(1)}`);
        }
        if (edgeLines.top || edgeLines.bottom) {
          if (edgeLines.topY !== mirrored.textTop || edgeLines.bottomY !== mirrored.textBottom || edgeLines.fontSize !== mirrored.textFs) {
            mirrored.textTop = edgeLines.topY;
            mirrored.textBottom = edgeLines.bottomY;
            mirrored.textFs = edgeLines.fontSize;
            setCanvasData("edgeText", `${edgeLines.topY.toFixed(1)},${edgeLines.bottomY.toFixed(1)},${edgeLines.fontSize.toFixed(1)}`);
          }
        } else if (canvas.dataset.edgeText !== undefined) {
          delete canvas.dataset.edgeText;
          mirrored.textTop = NaN;
        }
      } else if (canvas.dataset.captions !== undefined) {
        for (const key of ["captions", "captionTexts", "captionReveal", "captionStack", "edgeText", "captionModeHud"]) delete canvas.dataset[key];
        mirrored.stackTop = NaN;
        mirrored.textTop = NaN;
      }
      // --- gerald-glass --- Glass Smash: stage, hits, shattered / total panes, HOME, the camera and the gate rows gone through (data-glass-*) for tools and the smoke test.
      if (glassView) {
        const prog = engine.getGlassProgress();
        setCanvasData("glassStage", String(prog.stage));
        setCanvasData("glassStages", String(prog.stages));
        setCanvasData("glassHits", String(prog.hits));
        setCanvasData("glassShattered", String(prog.shattered));
        setCanvasData("glassPanes", String(prog.panes));
        setCanvasData("glassHome", prog.home ? "1" : "0");
        setCanvasData("glassCamera", String(Math.round(glassView.cameraY)));
        setCanvasData("glassGates", String(prog.gates)); // --- gerald-multipliers ---
      } else if (canvas.dataset.glassStage !== undefined) {
        for (const key of ["glassStage", "glassStages", "glassHits", "glassShattered", "glassPanes", "glassHome", "glassCamera", "glassGates"]) delete canvas.dataset[key];
      }
      // --- gerald-multipliers --- the badges (data-mult-speed / -size / -damage / -balls …), pickups, slow-mo, outgrow and the board's counters
      if (multView.active) {
        if (!multBoard && canvas.dataset.multHome !== undefined) for (const key of ["multHome", "multActive", "multClones", "multGates", "multDone"]) delete canvas.dataset[key];
        writeMultiplierDataset(multView, multBoard, setCanvasData);
        setCanvasData("multHudTop", String(Math.round(multHudTop))); // the first badge row (−1: none shown), clear of the scoreboard
      } else if (canvas.dataset.multSpeed !== undefined) {
        for (const key of MULTIPLIER_DATA_KEYS) delete canvas.dataset[key];
      }
      writeRigDataset(engine, setCanvasData); // --- rigged --- the rules in effect, what the rig did, the first escape (data-rig-*, data-first-escape)
      writeUnlimitedDataset(unlimitedView, frameBudget, lodOf(unlimitedView), setCanvasData, canvas.dataset); // --- unlimited --- (data-unlimited-*)
      writeSlowMotionDataset(engine.slowMotionOn(), realTimeLive ? realTime : null, frameBudget, cam.dipsSkipped, setCanvasData, canvas.dataset); // --- slow-motion --- (data-slow-motion, data-realtime-*: none while it is on)
      writeUncapDataset(uncapInfo, setCanvasData); // --- uncap-all --- (data-uncap-*)
      // --- odd-power-layers --- Power Layers: hits, layers gone, power, level, the last hit's layers, freedom and the particles drawn (data-pl-*)
      if (plView) {
        setCanvasData("plSequence", plView.sequence);
        setCanvasData("plLayers", String(plView.layers));
        setCanvasData("plHits", String(plView.hits));
        setCanvasData("plTotalHits", String(plView.totalHits));
        setCanvasData("plGone", String(plView.gone));
        setCanvasData("plPower", String(plView.power));
        setCanvasData("plLevel", String(plView.level));
        setCanvasData("plLastDestroyed", String(plView.lastDestroyed));
        setCanvasData("plBigHits", String(plView.bigHits));
        setCanvasData("plPeriod", String(Math.round(1000 * plView.periodSec)));
        setCanvasData("plFreed", plView.freed ? "1" : "0");
        setCanvasData("plFinished", plView.finished ? "1" : "0");
        setCanvasData("plParticles", String(plLayer.particlesDrawn));
        setCanvasData("plBadge", plView.settings.badge);
        setCanvasData("plPills", plView.settings.pills ? "1" : "0");
      } else if (canvas.dataset.plHits !== undefined) {
        for (const key of ["plSequence", "plLayers", "plHits", "plTotalHits", "plGone", "plPower", "plLevel", "plLastDestroyed", "plBigHits", "plPeriod", "plFreed", "plFinished", "plParticles", "plBadge", "plPills"]) delete canvas.dataset[key];
      }
      // --- jdm-race --- racers, phase, leader, winner, finishers, passes, swaps, boosts, hits, lap, camera, order and callouts (data-race-*)
      if (raceView) writeRaceDataset(raceView, setCanvasData);
      else if (canvas.dataset.raceRacers !== undefined) for (const key of RACE_DATA_KEYS) delete canvas.dataset[key];
      // --- jdm-rhythm-runner --- the runner's landings on the beat, jumps, crashes and progress (data-rr-*), the paddle's score (data-pd-*)
      if (rrView) writeRunnerDataset(rrView, rrLayer, setCanvasData);
      else if (canvas.dataset.rrEvents !== undefined) for (const key of RUNNER_DATA_KEYS) delete canvas.dataset[key];
      if (pdView) writePaddleDataset(pdView, pdLayer, setCanvasData);
      else if (canvas.dataset.pdHits !== undefined) for (const key of PADDLE_DATA_KEYS) delete canvas.dataset[key];
      // --- gerald-vortex --- balls, entered, swallowed, in flight, notes, chords, rings, the deepest ring, loop, tempo, depth, finished (data-vortex-*)
      if (vortexView) writeVortexDataset(vortexView, setCanvasData);
      else if (canvas.dataset.vortexBalls !== undefined) for (const key of VORTEX_DATA_KEYS) delete canvas.dataset[key];
      // --- gerald-journey --- stage, stages, kind, sequence, swooshes, score, HOME and its time, finished, camera, notes (data-journey-*)
      if (journeyView) {
        writeJourneyDataset(journeyView, setCanvasData);
        setCanvasData("journeyHud", p.journeyHud ? "1" : "0"); // --- templates --- (AI studio step 4b) the overlay drawn (1) or switched off (0)
      } else if (canvas.dataset.journeyStage !== undefined) {
        for (const key of JOURNEY_DATA_KEYS) delete canvas.dataset[key];
        delete canvas.dataset.journeyHud; // --- templates ---
      }
      // --- gerald-bullseye --- shots, landings, total, best, bullseyes, scores, notes, thuds, slow motion, target, perfect shot, finished (data-bullseye-*)
      if (bullseyeView) bullseyeData.write(bullseyeView, setCanvasData);
      else if (canvas.dataset.bullseyeShots !== undefined) for (const key of BULLSEYE_DATA_KEYS) delete canvas.dataset[key];
      // --- merge-ring --- tiers, spawned, balls, merges, top tier, notes, thuds, final, overflow, finished (data-merge-*)
      if (mergeRingView) mergeRingData.write(mergeRingView, setCanvasData);
      else if (canvas.dataset.mergeTiers !== undefined) for (const key of MERGE_RING_DATA_KEYS) delete canvas.dataset[key];
      // --- spiral-glass --- count, balls, tiles, hp, chips, shatters, notes, cleared, timeout, finished (data-spiral-*)
      if (spiralGlassView) {
        spiralGlassData.write(spiralGlassView, setCanvasData);
        setCanvasData("spiralHud", p.sgHud ? "1" : "0"); // --- templates --- (AI studio step 4b) the overlay drawn (1) or switched off (0)
      } else if (canvas.dataset.spiralCount !== undefined) {
        for (const key of SPIRAL_GLASS_DATA_KEYS) delete canvas.dataset[key];
        delete canvas.dataset.spiralHud; // --- templates ---
      }
      // --- song-ring --- lit, total, hits, notes, nudges, balls, phase, complete, chord, timeout, finished, the tune once named (data-song-*)
      if (songRingView) songRingData.write(songRingView, setCanvasData);
      else if (canvas.dataset.songLit !== undefined) for (const key of SONG_RING_DATA_KEYS) delete canvas.dataset[key];
      // --- sand-plate --- the note, the notes, the grains, the moving share, the chord, finished, the seams, the sounds, the figure (data-sand-*)
      if (sandPlateView) sandPlateData.write(sandPlateView, setCanvasData);
      else if (canvas.dataset.sandNote !== undefined) for (const key of SAND_PLATE_DATA_KEYS) delete canvas.dataset[key];
      // --- blueprint --- name, catalog, finished, reason, result, banner, HUD, balls, tiles, time, steps, dropped, fault, escaped (data-blueprint-*)
      if (blueprintView) blueprintData.write(blueprintView, setCanvasData, (labelsRef.current ?? DEFAULT_LABELS).blueprint ?? DEFAULT_BLUEPRINT_LABELS);
      else if (canvas.dataset.blueprintFinished !== undefined) for (const key of BLUEPRINT_DATA_KEYS) delete canvas.dataset[key];
      // --- gerald-conveyor --- arena, balls, loaded, escaped / overflow / landed, frozen, carried, passes, notes, drops, the end (data-cv-*)
      if (conveyorView) conveyorData.write(conveyorView, setCanvasData);
      else if (canvas.dataset.cvArena !== undefined) for (const key of CONVEYOR_DATA_KEYS) delete canvas.dataset[key];
      // --- orb-grid --- orbs, released (orbs and rings), bounces, landed, settled, moving, the resolve detector, quality, sound, the end (data-og-*)
      if (orbView) orbData.write(orbView, orbLayer, setCanvasData, now /* --- orb-rhythm --- */);
      else if (canvas.dataset.ogOrbs !== undefined) for (const key of ORB_GRID_DATA_KEYS) delete canvas.dataset[key];
      // --- fight-league --- names, HP, hits, casts, KOs, the winner, the end, the HUD's names and boxes, the VS card (data-fl-*)
      if (flView) flData.write(flView, flLayer, setCanvasData);
      else if (canvas.dataset.flMatch !== undefined) for (const key of FIGHT_LEAGUE_DATA_KEYS) delete canvas.dataset[key];
      // --- loop-foundation --- Grow's run (data-grow-*) and the loop contract's cycle and seams of any looping run (data-loop-*)
      if (growView) writeGrowDataset(growView, engine.getBalls(), setCanvasData);
      else if (canvas.dataset.growLaw !== undefined) for (const key of GROW_DATA_KEYS) delete canvas.dataset[key];
      if (swarmView) writeSwarmDataset(swarmView, setCanvasData); // --- multiply-race ---
      else if (canvas.dataset.swarmCount !== undefined) for (const key of SWARM_DATA_KEYS) delete canvas.dataset[key];
      // --- colour-sort --- the phase, the census, the loop's counts and the checks (data-cs-*)
      if (csView) writeColourSortDataset(csView, setCanvasData);
      else if (canvas.dataset.csPhase !== undefined) for (const key of COLOUR_SORT_DATA_KEYS) delete canvas.dataset[key];
      // --- chord-stars --- Chord Stars' run (data-sc-*: the balls, the cycles, the stars closed, the chords, the layer)
      if (starView) writeStarChordsDataset(starView, starLayer, setCanvasData);
      else if (canvas.dataset.scBalls !== undefined) for (const key of STAR_CHORDS_DATA_KEYS) delete canvas.dataset[key];
      // --- bead-hoops --- Spinning Hoops' run (data-hoops-*): beads up, lifts in order, the spin, the cycle
      if (hoopsView) hoopsLayer.writeData(setCanvasData, hoopsView);
      else if (canvas.dataset.hoopsCount !== undefined) for (const key of HOOPS_DATA_KEYS) delete canvas.dataset[key];
      const loopSeams = engine.getLoopSeams();
      if (loopSeams) {
        const cycle = engine.getCycleSeconds();
        setCanvasData("loopCycle", cycle !== null ? cycle.toFixed(3) : "");
        setCanvasData("loopSeams", String(loopSeams.count));
      } else if (canvas.dataset.loopSeams !== undefined) for (const key of ["loopCycle", "loopSeams"]) delete canvas.dataset[key];
      if (hudSpec) setCanvasData("loopHud", "1");
      else if (canvas.dataset.loopHud !== undefined) delete canvas.dataset.loopHud;
      // --- low-findings --- ringTop,ringBottom,titleY,titleSize,counterY,counterSize of the live preview (data-loop-hud-live)
      if (loopHudLiveText) setCanvasData("loopHudLive", loopHudLiveText);
      else if (canvas.dataset.loopHudLive !== undefined) delete canvas.dataset.loopHudLive;
      // (the respawn timer of Classic and Multiply: balls dropped in this run, and the balls in play – data-respawns, data-respawn-balls)
      if ((engine.config.respawnEvery ?? 0) > 0) {
        setCanvasData("respawns", String(engine.getRespawnCount()));
        setCanvasData("respawnBalls", String(engine.getBalls().length));
      } else if (canvas.dataset.respawns !== undefined) {
        delete canvas.dataset.respawns;
        delete canvas.dataset.respawnBalls;
      }
      // --- beat-drop --- landings (measured times and their beats), error, tempo, pads alive, drums, camera, finish (data-bd-*)
      if (bdView) writeBeatDropDataset(bdView, bdLayer, setCanvasData);
      else if (canvas.dataset.bdLanded !== undefined) for (const key of BEAT_DROP_DATA_KEYS) delete canvas.dataset[key];
      // --- odd-maze --- the maze, the runners' distances and places, the paint, the notes, containment, the verdict (data-mz-*)
      if (mazeView) writeMazeDataset(mazeView, mazeLayer, setCanvasData);
      else if (canvas.dataset.mzBalls !== undefined) for (const key of MAZE_DATA_KEYS) delete canvas.dataset[key];
      // --- video-beats --- On beat: how the timed wall hits land on the grid (data-onbeat-*)
      const onBeat = engine.getOnBeatStats();
      if (onBeat.active) {
        setCanvasData("onbeatHits", String(onBeat.hits));
        setCanvasData("onbeatOnBeat", String(onBeat.onBeat));
        setCanvasData("onbeatFree", String(onBeat.unplanned));
        setCanvasData("onbeatMaxErr", onBeat.maxErrMs.toFixed(1));
        setCanvasData("onbeatMeanErr", onBeat.meanErrMs.toFixed(1));
        setCanvasData("onbeatBeats", String(onBeat.beatsCovered));
        setCanvasData("onbeatWarp", onBeat.warp.toFixed(2));
      } else if (canvas.dataset.onbeatHits !== undefined) for (const key of ["onbeatHits", "onbeatOnBeat", "onbeatFree", "onbeatMaxErr", "onbeatMeanErr", "onbeatBeats", "onbeatWarp"]) delete canvas.dataset[key];

      // --- bounce-math --- the readout: rules, fire counts, the last ball's bounciness / speed / size, gravity, the badge (data-bm-*)
      const bmData = engine.getBounceMathView();
      if (bmData.active) writeBounceMathDataset(bmData, bmLayer, setCanvasData, engine.getElapsedMs());
      else if (canvas.dataset.bmRules !== undefined) for (const key of BOUNCE_MATH_DATA_KEYS) delete canvas.dataset[key];

      // --- run-verdict --- (round four M3.3) the verdict's title this frame drew, read only: Mode Lab's end banner, else the verdict
      // plate a mode draws itself, else the last end banner of the stack (one seldom shows with another: OUTGREW THE ARENA). A run
      // that is over keeps the one it drew last; a run that plays without one has none.
      // (M3 review: and the winner cards a mode draws without a plate layer, each layer's verdictTitle, "" on a frame without one:
      // Fight League's end card over the arena, "THOR WINS!", String Battle's and String Circle's banner, "VIOLET WINS", and
      // Territory's, "VORTEX WINS", without their trophy)
      {
        const plate = arenaView && arenaLayer.endBanner.shown ? arenaLayer.endBanner : rrView && rrLayer.endBanner.shown ? rrLayer.endBanner : pdView && pdLayer.endBanner.shown ? pdLayer.endBanner : lcView && lcLayer.endBanner.shown ? lcLayer.endBanner : mazeView && mazeLayer.endBanner.shown ? mazeLayer.endBanner : null;
        const card = (flView && flLayer.bannerShown ? flLayer.verdictTitle : "") || (sbView && sbView.circle && scLayer.bannerDrawn ? scLayer.verdictTitle : "") || (sbView && !sbView.circle && sbLayer.bannerDrawn ? sbLayer.verdictTitle : "") || (tyView && tyLayer.bannerDrawn ? tyLayer.verdictTitle : "");
        let stacked = "";
        for (const layer of endBanners) if (layer.shown && layer.text.title) stacked = layer.text.title;
        // (round four follow-ups) and the end screens two layers draw themselves, when nothing above spoke: Race's podium, "PODIUM:
        // 1st Green, 2nd Blue, 3rd Gold", and the teams' winner banner, "Red wins!", without its trophy and emoji
        if (!stacked) stacked = (raceView ? raceLayer.verdictTitle : "") || (teamLayer.isActive() ? teamLayer.verdictTitle : "");
        const drawn = (blueprintView ? blueprintLayer.bannerTitle : "") || plate?.text.title || card || stacked;
        verdictRef.current = drawn || (engine.isSimulationFinished() ? verdictRef.current : "");
      }

      // --- watermark-everywhere --- The frame's last pass: the watermark of a visitor without a Pro licence, drawn into this
      // canvas' own pixels after everything else (lib/watermark/live.ts: free-watermark's sealed gate decides, nothing on the
      // page does) – clear of the HUD this frame drew, reported here in world px. Never offline: the fast export's frames are
      // stamped by its compositor and a split-screen race's by the stage that composes the arenas (once per frame).
      // --- low-findings --- The HUD is reported offline too: the fast export's compositor keeps its badge clear of it (the
      // offline renderer's hud()), and so does the page recorder's, which copies each frame before the live pass (its tap).
      // --- plate-redesign --- the house look's head block, closed and previewed: in the bar above the square where the stage
      // has one (outside the exported square, so also while a clip is recorded), else in a strip of the stage's own above
      // the world, and only while nothing is recorded: a clip's block is drawn by the compositor at export resolution
      // (recorder.ts)
      let headBottom = 0;
      let stripView: HeadStage | null = null; // (the strip the layer shows over a canvas a recorder reads)
      const block = endHead();
      {
        if (block) {
          const sq = Math.min(size.width, size.height);
          const preview = headPreview(size.width, size.height, sq, cy, !recordingRef.current && (size.width - sq) / 2 < 170 ? 52 : 0);
          // (a stage with no bar above its square: the finished picture is drawn a little smaller and the block lies in the
          // strip that frees above it, as in a clip, nothing over the world. Not while a clip is recorded, whose frames are
          // these pixels, and not while obstacles are edited, whose pointers are mapped to the picture at full size)
          // and not on the frames a recording about to start copies as they stand (prepareRecording())
          const headOff = !offline && performance.now() < headOffUntilRef.current;
          // and not where the frame's own layer holds the block, in the bar above the square as in the clip (stageLayer.ts); on
          // the frames a recorder reads, that layer shows the stage with its strip, so nothing on it moves
          const inBar = frameLayer?.hasBar() ?? false;
          const strip = !offline && !obstacleEditingRef.current && !inBar ? headStage(size.width, size.height, sq, cy) : null;
          const stage = !recordingRef.current && !headOff ? strip : null;
          if (!stage) stripView = strip;
          headOnStageRef.current = false;
          stageShrinkRef.current = 1;
          if (stage && canvas.width > 0 && canvas.height > 0 /* (a canvas without a size cannot be copied) */) {
            shrinkStage(ctx, canvas, stage.shrink, paintGround);
            stageShrinkRef.current = stage.shrink;
            ctx.save();
            ctx.globalAlpha = 1;
            drawHead(ctx, block, stage.geometry);
            ctx.restore();
            headBottom = stage.bottom;
            headOnStageRef.current = true;
          } else if (inBar || (headOff && preview.overSquare)) {
            // (nothing over the picture: the clip's block is the compositor's)
          } else if (!offline && (!preview.overSquare || !recordingRef.current)) {
            ctx.save();
            ctx.globalAlpha = 1;
            const rect = drawHead(ctx, block, preview.geometry, preview.overSquare ? (themeLookNow().backgroundColors[0] ?? CLIP.ground) : undefined);
            ctx.restore();
            if (preview.overSquare && rect.height > 0) headBottom = rect.y + rect.height;
            if (preview.overSquare) headOnStageRef.current = true;
          }
          setCanvasData("head", `${block.verdict ? block.verdict.text : block.hook}|${block.counter ? [block.counter.label ?? "", block.counter.value, block.counter.unit ?? ""].join(";") : block.note}`);
        } else {
          headOnStageRef.current = false;
          stageShrinkRef.current = 1;
          clearRingData("head"); // (the helper that takes a data-* attribute off)
        }
      }
      {
        const hud = liveHud.reset(scale);
        const sq = Math.min(size.width, size.height);
        liveSquare.x0 = cx - sq / 2;
        liveSquare.y0 = cy - sq / 2;
        liveSquare.side = sq;
        const recording = recordingRef.current;
        const titleInset = 0;
        hud.topBand(modeTopHud);
        if (teamLayer.isActive() && teamLayer.scoreboardRect(ctx, size.width, size.height, teamInset, liveBoard)) hud.block(liveBoard.x, liveBoard.y, liveBoard.w, liveBoard.h);
        if (arenaView?.field) hud.topBand(liveSquare.y0 + HUD_BAND * sq);
        // --- fl-card-badge --- (round two, B7b) the end card up: the card, the boxes and the fan-made line as blocks, so the badge takes
        // the strip under the boxes where it holds the badge (the live square, a portrait export); else the boxes' band, as before
        if (flView && flLayer.boxesTop < Infinity && !noteFightLeagueCard(hud, liveSquare, flLayer, recording ? exportSizeRef.current : null)) hud.bottomBand(flLayer.boxesTop);
        if (sbView && sbView.circle && scLayer.stripTop < Infinity) hud.bottomBand(scLayer.stripTop);
        if (sbView && duelLayer.bannerOn) hud.block(duelLayer.bannerBox.x, duelLayer.bannerBox.y, duelLayer.bannerBox.w, duelLayer.bannerBox.h); // --- string-battle-alive --- (the FINAL DUEL banner)
        if (bmLayer.drawn) hud.block(bmLayer.rect.x, bmLayer.rect.y, bmLayer.rect.w, bmLayer.rect.h);
        for (const layer of endBanners) if (layer.shown) hud.block(layer.rect.x, layer.rect.y, layer.rect.w, layer.rect.h); // --- end-banner --- (the badge never sits on the verdict)
        if (mazeView && mazeLayer.bannerDrawn) hud.block(mazeLayer.bannerBox.x, mazeLayer.bannerBox.y, mazeLayer.bannerBox.w, mazeLayer.bannerBox.h); // --- end-banner --- (the maze's banner, or its strip under the maze)
        // --- verdict-plate --- (round two, B6) the plates the modes draw their verdicts on themselves: the arenas' winner card, LEVEL
        // COMPLETE!, GAME OVER or the paddle's win card, and Land Claim's verdict
        if (arenaView && arenaLayer.endBanner.shown) hud.block(arenaLayer.endBanner.rect.x, arenaLayer.endBanner.rect.y, arenaLayer.endBanner.rect.w, arenaLayer.endBanner.rect.h);
        if (rrView && rrLayer.endBanner.shown) hud.block(rrLayer.endBanner.rect.x, rrLayer.endBanner.rect.y, rrLayer.endBanner.rect.w, rrLayer.endBanner.rect.h);
        if (pdView && pdLayer.endBanner.shown) hud.block(pdLayer.endBanner.rect.x, pdLayer.endBanner.rect.y, pdLayer.endBanner.rect.w, pdLayer.endBanner.rect.h);
        if (lcView && lcLayer.endBanner.shown) hud.block(lcLayer.endBanner.rect.x, lcLayer.endBanner.rect.y, lcLayer.endBanner.rect.w, lcLayer.endBanner.rect.h);
        if (unlimitedView.on) noteCornerReadouts(hud, liveSquare, true, (unlimitedView.full ? 1 : 0) + (frameBudget.slow ? 1 : 0) + (unlimitedView.crowd > 0 ? 1 : 0), 0);
        else if (realTimeBadge) noteCornerReadouts(hud, liveSquare, true, 1, 0); // --- slow-motion --- (the real-time badge alone)
        if (uncapInfo.show) noteCornerReadouts(hud, liveSquare, false, uncapLines(uncapInfo), 0);
        if (journeyView && p.journeyHud) noteJourneyHud(hud, journeyView.field); // (--- templates --- AI studio step 4b: none switched off)
        if (raceView) noteRaceHud(hud, raceView, raceRef.current, titleInset);
        if (multBoard) noteHomeCounter(hud, liveSquare);
        // --- badge-clear --- (round two, B7a) the payoffs drawn in the world: the HOME zone on screen (the board's own scroll), the
        // target and its pile, the heap under a pouring jar and the ANTI-COLLISION plate (through the camera's view; the support bar below)
        if (multBoard?.board) noteHomeBand(hud, liveSquare, multBoard.board.homeY - multBoard.cameraY);
        cameraTransform(cam.view, cx, cy, 0, 0, liveWorld);
        if (bullseyeView && !house) noteBullseyePile(hud, bullseyeView, liveWorld); // (--- plate-redesign --- the house look: no popup lane to clear, the badge keeps its corner: decision 17)
        if (isCollide) {
          noteCollideHeap(hud, engine.getCollideView(), liveWorld);
          if (collidePlate.w > 0) hud.block(collidePlate.x, collidePlate.y, collidePlate.w, collidePlate.h);
        }
        if (vortexView || bdView) noteTitleBlock(hud, liveSquare, titleInset, bdView ? 4 : 2, "left");
        if (conveyorView) noteTitleBlock(hud, liveSquare, titleInset, 5 + (conveyorView.settings.arena === "bowl" && conveyorView.overflow > 0 ? 1 : 0) + (conveyorView.settings.freeze && conveyorView.frozen > 0 ? 1 : 0), "right"); // --- conveyor-count --- (the big counter: five title lines tall, a line more for the spilled and the frozen balls)
        if (bullseyeView && !house) noteTitleBlock(hud, liveSquare, titleInset, 2, "both"); // (--- plate-redesign --- the house look has no corners)
        if (mergeRingView) {
          // --- merge-ring --- the corners, and the caption under the ring and the ladder as the layer drew them this frame
          if (!house) noteTitleBlock(hud, liveSquare, titleInset, 2, "both"); // (--- plate-redesign --- the house look has no corners)
          mergeRingLayer.noteHud(hud);
        }
        if (spiralGlassView && p.sgHud && !house) noteTitleBlock(hud, liveSquare, titleInset, 2, "both"); // --- spiral-glass --- (--- templates --- AI studio step 4b: none switched off)
        if (songRingView) songRingLayer.noteHud(hud); // --- song-ring --- (the count in the hub; the mode has no title block)
        if (sandPlateView) sandPlateLayer.noteHud(hud); // --- sand-plate --- (the note dots under the plate; the mode has no title block)
        if (blueprintView) blueprintLayer.noteHud(hud, liveSquare, titleInset); // --- blueprint --- (the title, the HUD counters, the clock and ARENA FULL)
        if (rrView) noteRhythmBand(hud, liveSquare, 0, "runner");
        if (pdView) noteRhythmBand(hud, liveSquare, 0, "paddle");
        if (captionLayer.usesTop) hud.topBand(captionLayer.stackEdges.top);
        // --- fl-card-badge --- (B-g3 review) with Fight League's end card holding the strip under the boxes, the bottom captions (kept
        // above the boxes) are a block where they are: their band would end the free band above the strip and leave the badge no corner
        if (captionLayer.usesBottom && !(flView && noteFlCardCaptions(hud, liveSquare, flLayer, recording ? exportSizeRef.current : null, size.width, captionLayer.stackEdges.bottom, captionLayer.starts.bottom))) hud.bottomBand(captionLayer.stackEdges.bottom);
        if (songProgressRef.current !== null) hud.bottomBand(size.height - 9);
        // --- loop-foundation --- the loop HUD drawn live: its title along the top, its counter along the bottom (while recording
        // the recorder draws it into the export frame, clear of the badge there)
        hud.topBand(loopHudLive.top);
        hud.bottomBand(loopHudLive.bottom);
        hud.bottomBand(ringLineBottom); // --- ring-escape --- (the time-in-ring line under the rings)
        // --- badge-clear --- Pendulum Wave's support bar, held while nothing but its IN LINE! verdict holds the bottom of the square:
        // with captions or the Bottom Text there too, the verdict and the bar could leave no corner, and the badge would fall back
        // over their words (it keeps its old place then)
        if (isPendulum && !Number.isFinite(hud.bottom) && !p.bottomText) notePendulumBar(hud, engine.getPendulumView(), liveWorld);
        if (pfView && pfLayer.labelRect.w > 0) hud.block(pfLayer.labelRect.x, pfLayer.labelRect.y, pfLayer.labelRect.w, pfLayer.labelRect.h); // --- perfect-fit --- (the words under the box or the well)
        const exportSize = recording ? exportSizeRef.current : null;
        // the Top / Bottom Text: the canvas' own lines, or while recording the recorder's (it draws them into the export frame)
        if (p.topText || p.bottomText) {
          if (exportSize) {
            recordingTextLayout(exportSize.width, exportSize.height, p.textSize, liveText);
            exportEdgeTextLines(liveText, exportSize.width, exportSize.height, sq, liveSquare.y0, !!p.topText, !!p.bottomText, liveEdge);
            noteEdgeText(hud, cx, liveEdge, p.topText, p.bottomText, loopHudRef.current && exportSize.height <= exportSize.width ? sq : 0 /* --- hud-room --- */);
          } else noteEdgeText(hud, cx, edgeLines, p.topText, p.bottomText);
        }
        // --- plate-redesign --- the words above lie in the picture: where the stage drew it smaller, they went with it. The head block's
        // own strip (or its preview over the square) is reported as it lies
        shrinkHud(hud, canvas.width, canvas.height, stageShrinkRef.current);
        if (headBottom > 0) hud.topBand(headBottom);
        if (!offline) {
          liveFrame.nowMs = now;
          if (exportSize) {
            liveRecording.startMs = clipStartRef.current;
            liveRecording.width = exportSize.width;
            liveRecording.height = exportSize.height;
            liveFrame.recording = liveRecording;
          } else liveFrame.recording = null;
          if (recording) recordingTapRef.current?.(hud); // --- low-findings --- (the page recorder's copy of the frame, before the live mark)
          stampLiveFrame(liveFrame);
        }
      }
      // --- end watermark-everywhere ---
      // --- plate-redesign --- the layer over the frame, once the canvas is done: the page's view only, never in a recorded frame
      if (frameLayer) {
        frameLayer.paint({ head: block, strip: stripView, worldWidth: size.width, ground: paintGround, groundKey: groundKey(!!block), groundImage: bgImageRef.current, faces: clipFontsLoaded() });
        if (stripView) stageShrinkRef.current = stripView.shrink; // (pictureX(): a pointer follows the picture that is seen)
      }

      // FPS estimate
      if (lastFpsSampleRef.current === 0) lastFpsSampleRef.current = now;
      const delta = now - lastFpsSampleRef.current;
      lastFpsSampleRef.current = now;
      if (delta > 0) fpsRef.current = 0.9 * fpsRef.current + (1000 / delta) * 0.1;
      if (orbView && !offline) orbFrameCost.note(performance.now() - orbDrawStart); // --- orb-rhythm ---
      if (!offline) rafRef.current = requestAnimationFrame(draw); // --- fast-render --- (offline, the export calls draw() per frame)
    };
    // --- fast-render --- offline, the export draws every frame itself, on its clock from 0 (one frame per call), recording from the start
    if (offline) {
      lastTimeRef.current = -offline.frameMs;
      elapsedRef.current = 0;
      recordingRef.current = true;
      clipStartRef.current = 0;
      clipLag0Ref.current = 0; // --- review fix (modes-gerald-odd) --- (a fresh camera)
      exportSizeRef.current = { width: offline.exportWidth, height: offline.exportHeight };
      offline.attach({
        canvas,
        renderFrame: draw,
        noteWallBreak: () => faces.noteWallBreak(),
        setSongProgress: (v) => {
          songProgressRef.current = v;
        },
        holdsEndScreen: () => cam.holdsEndScreen() || captionLayer.holdsEndScreen() || endBannerHoldRef.current, // (--- end-banner --- a verdict not read yet)
        slowLagMs: () => cam.getSlowLagMs(), // --- review fix (modes-gerald-odd) ---
        loopHudPicture: () => Math.abs(loopHudPictureRef.current), // --- hud-room ---
        hud: () => liveHud, // --- low-findings --- (the HUD the last frame reported, in canvas px)
        stepOnce: realTimeStepper.step, // --- slow-motion --- (a driver that paces the steps with the switch off: one whole step, its time scale)
        paintBackground: paintGround,
        ready: () => {
          const pics = picturesRef.current;
          return clipFontsLoaded() /* --- plate-redesign --- (the clip's faces: no first frame in a stand-in face) */ && (!pics.ballImage || imageLoadedRef.current) && (!pics.paintPicture || !!paintImageRef.current) && (!pics.backgroundImage || !!bgImageRef.current) && (!engine.isFightLeagueMode() || flFontsLoaded()); // (--- fl-overhaul --- Fight League's fonts)
        },
      });
    } else {
      // --- plate-redesign --- The first frame is counted from here. It was counted from the calendar's clock, 56 years back: with
      // Start pressed before this canvas was there, the run owed minus 56 years of steps and never moved, Restart or not.
      lastTimeRef.current = performance.now();
      draw();
    }
    // --- end fast-render ---
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
      frameLayer?.dispose(); // --- plate-redesign ---
      offline?.attach(null); // --- fast-render ---
    };
  }, [physicsEngine, offline, stageLayer]); // --- fast-render --- (offline)

  // --- obstacle-editor --- Backspace / Delete remove the selected obstacle while the run is not going; the selection goes when it starts
  useEffect(() => {
    if (!obstacleEditing) {
      obstacleLayerRef.current?.clear(canvasRef.current, onObstaclesChangeRef.current);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Backspace" && e.key !== "Delete") return;
      // Typing in a text field keeps its keys; a slider, toggle, dropdown or button left focused by the panel does not.
      if (isTextEntryTarget(e.target as HTMLElement | null)) return;
      const commit = onObstaclesChangeRef.current;
      if (commit && obstacleLayerRef.current?.deleteSelected(physicsEngine.getEditorObstacles(), commit)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [obstacleEditing, physicsEngine]);
  /** Pointer editing (mouse, pen, touch): press on an obstacle to select and drag it; the move is committed on release. */
  const onObstaclePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const layer = obstacleLayerRef.current;
    if (!canvas || !layer || !obstacleEditingRef.current) return;
    const field = physicsEngine.getEditorObstacles();
    if (e.type === "pointerdown") {
      if (layer.pointerDown(e.nativeEvent, canvas, field)) {
        e.preventDefault();
        // preventDefault() also keeps the focus where it was – often a panel slider just nudged. Let it go, so the
        // editing keys (Backspace / Delete) reach the canvas' selection instead of a control.
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused !== document.body) focused.blur();
      }
    } else if (e.type === "pointermove") {
      layer.pointerMove(e.nativeEvent, canvas, field, physicsEngine);
    } else if (e.type === "pointerleave") {
      if (!layer.isDragging()) {
        layer.hover = -1;
        canvas.style.cursor = "";
      }
    } else {
      const commit = onObstaclesChangeRef.current;
      if (commit) layer.pointerUp(e.nativeEvent, canvas, commit);
    }
  };
  // --- end obstacle-editor ---

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full rounded-lg"
      style={{ display: offline ? "none" : "block", touchAction: obstacleEditing ? "none" : undefined }} // --- fast-render --- (the export's canvas is hidden)
      role={stageLabel && !offline ? "img" : undefined} // --- canvas-label --- (the visible stage: an image with a name)
      aria-label={stageLabel && !offline ? stageLabel : undefined}
      onPointerDown={onObstaclePointer}
      onPointerMove={onObstaclePointer}
      onPointerUp={onObstaclePointer}
      onPointerCancel={onObstaclePointer}
      onPointerLeave={onObstaclePointer}
    />
  );
});

export default withSplitScreen(withFastRender(Canvas)); // --- fast-render --- (a hidden second instance renders the fast export) --- split-screen --- (and one per arena of a race)
