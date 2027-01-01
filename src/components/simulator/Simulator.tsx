"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { useLocale, useMessages } from "next-intl"; // --- viral-bot ---
import { useViralBot, type MadeClip } from "./useViralBot"; // --- viral-bot ---
import { useHeroStill } from "./useHeroStill"; // --- mode-thumbnails ---
import { offerPublishClip, type ClipKit } from "@/lib/publish/clips"; // --- social-publish --- finished clips go to the Publish block
import { clipQuestionOf, modeQuestion, otherOpeningOf, type OpeningLines } from "@/lib/clipQuestion"; // --- post-kit --- · --- second-opening --- (otherOpeningOf)
import { beatsOfExport, wholeLoopExport } from "@/lib/clipEdit/propose"; // --- cut-keeps-ending --- (a fast export's beats travel with its clip)
import { measuredFirstImpactSec } from "@/lib/crew/clip"; // --- cut-keeps-ending ---
import { loopCaptionContext } from "@/lib/publish/loopCaption"; // --- low-findings --- (a clip keeps the loop-style words of its run)
import { madeClipWords, openedWith /* --- second-opening --- */ } from "@/lib/publish/copy"; // --- words-from-clip --- (closing fix: a made clip's words travel with its clip)
import { isBotLocale, type BotCopy } from "@/lib/bot/copy"; // --- viral-bot ---
import { botModeNames } from "@/lib/bot/output"; // --- bot-templates --- (studio2 review round 2, 25)
import { parseSeed } from "@/lib/recording/batch"; // --- viral-bot ---
import { useSearchParams } from "next/navigation";
import Canvas, { type CanvasHandle, type CanvasLabels } from "./Canvas";
import Controls, { sectionDefaults, type ControlSection } from "./Controls";
import { SliderTrack } from "./ControlPrimitives"; // --- unlimited-sizes --- (the Find Simulation length's track widens with Wide sliders)
import { ballControlsOf } from "./panelKeys"; // --- low-findings-2 --- (the page's ball colour where a mode's balls are its own)
import type { MusicTrackInfo } from "./sections/MusicSection";
import type { PaintBeatInfo, PaintPictureInfo } from "./sections/PicturePaintSection";
import type { ThemeImageInfo, ThemeImageProps } from "./sections/ThemeSection"; // --- themes
import Tooltip from "./Tooltip";
// --- site-redesign --- the studio's stage: strip, transport bar, mode picker
import StageStrip, { moveRunClock, runClockSec, writeRunClock } from "./studio/StageStrip"; // --- clip-end-mark --- (round four S4.2: the clock's one writer) --- run-clock-end --- (the second it shows)
import { useMediaQuery } from "@/components/ui/useMediaQuery"; // --- plate-redesign --- (the stage from 1024 px)
import ModePicker from "./studio/ModePicker";
import RunEndCard from "./studio/RunEndCard"; // --- run-end --- what to do next once a run is over (under the stage)
import { useTransportWords } from "./studio/transportWords"; // --- transport-words --- (Round two, C9) the bar's words, as many as fit on one line
import { exportSecondsOf, linkSeedOf, linkWithSeed, shareSeedOf, withLinkSeed } from "@/lib/runLink"; // --- run-link --- the pinned seed in the address and the share link (--- whole-run-export --- and the length of a run's file; --- share-midrun --- the run's seed in Share's link)
import { clipRunNoted, clipRunOf, clipRunSeenAnew, recordStartPlan, type ClipRun } from "@/lib/recordTap"; // --- record-tap --- (round four S4.1, D8) what a tap on Record Video does; --- clip-run --- (round four follow-ups) which run a clip shows
import { pressesItself } from "@/lib/studioMemory"; // --- studio-play --- (Space leaves a focused control to the browser)
import { runCanFlash } from "@/lib/flashNotice"; // --- plate-redesign --- the state line's sentence about flashing lights
import { ARRIVAL_SOUND_WAIT_MS, arrivalByKeyboard, heldVoice, takePlayOnArrival } from "@/lib/playOnArrival"; // --- play-on-arrival --- (round two C2) a click on the site plays its run (--- arrival-focus --- arrivalByKeyboard)
import Button, { buttonClass } from "@/components/ui/Button"; // --- transport-words --- (round two Z1d) Find's unseen room
import Segmented from "@/components/ui/Segmented"; // --- review fix (site-redesign) --- the playback speeds (32 px targets, 44 px on touch)
import { IconCheck, IconClose, IconLink, IconPause, IconPlay, IconRecord, IconRestart, IconStop, IconTarget, IconWarning } from "@/components/ui/icons";
import { PhysicsEngine } from "@/lib/physics/engine"; // --- teams --- (the two-ball switch became the ball count: MULTI_BALL_MODES below)
import { physicsExtrasOf } from "@/lib/physics/extras";
import { ballInteractionOf } from "@/lib/physics/interactions";
import { boxSettingsOf } from "@/lib/physics/modes/box";
import { dropSettingsOf } from "@/lib/physics/modes/drop";
import { pendulumSettingsOf } from "@/lib/physics/modes/pendulum";
import { parseCustomRatios, polyrhythmSettingsOf } from "@/lib/physics/modes/polyrhythm"; // --- jdm-polyrhythm ---
// --- jdm-collisions ---
import { collideSettingsOf } from "@/lib/physics/modes/collide";
// --- gerald-glass ---
import { glassSettingsOf } from "@/lib/physics/modes/glass";
import { modeWallBreakSound } from "@/lib/audio/songs";
// --- gerald-multipliers ---
import { multiplierConfigOf } from "@/lib/physics/multipliers";
import { multipliersSettingsOf } from "@/lib/physics/modes/multipliers";
import { illusionSettingsOf } from "@/lib/physics/modes/illusion"; // --- jdm-illusions ---
import { stringBattleSettingsOf } from "@/lib/physics/modes/stringBattle"; // --- odd-string-battle ---
import { paintTargetSeconds } from "@/lib/physics/picturePaint";
import type { ModeId } from "@/lib/physics/types";
import { analyzeBeatsAsync, type BeatAnalysis } from "@/lib/audio/beats";
import { CUSTOM_HIT_SAMPLE_ID, builtInHitSampleUrl, type HitSampleStatus } from "@/lib/audio/sampler";
import { ToneGenerator, type MusicSettings } from "@/lib/audio/toneGenerator";
import { loadMidiFrequencies, parseMidiToFrequencies } from "@/lib/audio/midi";
import { SONGS } from "@/lib/audio/songs";
import { EXPORT_BASE_NAME, VideoRecorder } from "@/lib/recording/recorder";
import { particlePalette, themeById } from "@/lib/themes"; // --- themes
import { FINDER_DEPTH_BUDGET_MS, findSimulation, runNeverFinishes, seedSurvivesResize, type FinderResult } from "@/lib/simulation/finder";
import { characterOf, characterRenderOptions } from "@/lib/character/character"; // --- gerald-faces ---
import type { ChirpKind } from "@/lib/audio/characterVoice"; // --- gerald-faces ---
// --- teams ---
import type { CanvasTeamOptions } from "./teamsRenderer";
import { MULTI_BALL_MODES } from "@/lib/physics/ballStats";
import { effectiveBallCount, teamCarryOver, teamRenderOptions } from "@/lib/teams";
import { uncapConfigOf } from "@/lib/physics/limits"; // --- unlimited --- (--- uncap-all --- engaged by the values, not a switch)
import { findSimulationBudgeted } from "@/lib/simulation/unlimitedFinder"; // --- unlimited ---
import { pageFinderRequest, pageFinderSearch } from "@/lib/simulation/pageFinderRequest"; // --- page-finder-request --- (--- page-finder-search --- round two Z1a)
import { clipCheckFixSec, clipCheckLook, clipCheckOf, clipCheckRequest, clipCheckRun, clipCutsRun /* --- check-on-result --- */, clipLengthMovesRun, wordsOnClip, type ClipCheckPage } from "@/lib/insights/clipCheck"; // --- clip-check ---
import type { ClipCheckPanelProps, ClipCheckResult } from "./studio/ClipCheck"; // --- clip-check ---
import { modeSettingsOfSettings } from "@/lib/bot/finderRequest"; // --- page-finder-request --- (A-g1 review: whether Find shows)
import { forSettledWorld, liveWorldOf } from "@/lib/simulation/world"; // --- world --- --- settled-world ---
import { visualValue } from "@/lib/unlimited"; // --- unlimited ---
import { pastAnyMemoryCeiling, uncappedEngaged } from "@/lib/settings"; // --- uncap-all ---
import NumberField from "./NumberField"; // --- uncap-all --- (the Find Simulation length has a number field too)
import { rulesForRange } from "./unlimitedSlider"; // --- uncap-all ---
import { SLOW_LAG_MIN_MS, cameraSettingsOf, maxSlowLagMs, slowMoStretchOf } from "@/lib/simulation/camera"; // --- camera --- (--- review fix (modes-gerald-odd) --- the slow motion's lag)
import { obstacleConfigOf, obstacleSettingsOf, supportsObstacles, type EditorObstacle } from "@/lib/physics/obstacleEditor"; // --- obstacle-editor ---
import { exitSplatCarryOver, exitSplatConfigOf } from "@/lib/physics/exitSplat"; // --- gerald-exit-splat ---
import { ringEscapeConfigOf } from "@/lib/physics/ringEscape"; // --- ring-escape ---
import type { RingEscapeLook } from "./ringEscapeRenderer"; // --- ring-escape ---
// --- captions ---
import type { CanvasCaptionOptions } from "./captionsRenderer";
import { captionCarryOver, captionRenderOptions } from "@/lib/captions";
// --- rigged ---
import FinderOutcomeFields, { FinderOutcomeSelect, divergeTargetUnreachable, outcomeButtonText, outcomeFoundText, outcomeMissText, outcomeOverlayText, outcomeProgressText, teamChoiceNames } from "./FinderOutcomeFields";
import { BATTLE_WINNER_MODES, forcedWinnerApplies, neverEscapeApplies, riggedConfigOf } from "@/lib/physics/rigged"; // --- odd-string-battle --- (BATTLE_WINNER_MODES)
import { availableOutcomes, effectiveOutcome, type FinderOutcomeKind } from "@/lib/simulation/outcomes";
import { outcomeContextOfSettings } from "@/lib/simulation/outcomeContext"; // --- outcome-context ---
// --- timeline ---
import TimelineBar from "./TimelineBar";
import { useTimelineLivePublisher } from "./timelineLive";
import { engineTimelineOf, serializeKeyframes, timelineCarryOver } from "@/lib/simulation/timeline";
import { doublePendulumSettingsOf } from "@/lib/physics/modes/doublePendulum"; // --- jdm-double-pendulum ---
import { chaosFanClipSec, fanForwardSteps, fanSplitLatestSec, FAN_STEPS_PER_SEC } from "@/lib/physics/chaosFan"; // --- chaos-fan --- (--- low-findings-2 --- the split's reach)
import { ESCAPE_AT_TOLERANCE_SEC } from "@/lib/simulation/outcomes"; // --- low-findings-2 ---
import { powerLayersSettingsOf } from "@/lib/physics/modes/powerLayers"; // --- odd-power-layers ---
// --- fast-render ---
import { FastRenderHost, FastRenderUnsupportedError, downloadExport, fastRenderSupported, pickExportFormat, renderFast } from "@/lib/recording/fastRender";
import { loopPlayOptions, ringVoiceEvent } from "@/lib/audio/loopEvents"; // --- loop-foundation --- --- ring-voices --- (review fix B2)
import { endBannerHoldMs } from "@/lib/endHold"; // --- end-hold --- (a found run's clip length; the canvas holds the banner itself)
// --- loop-foundation --- Grow's fill and loop, the loop contract (whole loops) and the loop HUD
import { growFillSettingsOf } from "@/lib/physics/growFill";
import { growLookOf } from "./growRenderer";
import { isHouseLook } from "@/lib/clipLook"; // --- plate-redesign ---
import { isLightColor, loopHudCount, loopHudFrame, withHudPicture /* --- hud-room --- */, loopHudModeText, type HouseHookSpec /* --- plate-redesign --- */, type LoopHudSpec } from "@/lib/loop/hud"; // (--- low-findings-2 --- the words by the page: loopHudModeText())
import { loopHudMessageKey } from "@/lib/loop/hud"; // --- ellipse-foci ---
import { withOpeningLine } from "@/lib/loop/hud"; // --- second-opening ---
import { EF_RESTART_FIELDS, ellipseFociSettingsOf } from "@/lib/physics/ellipseFoci"; // --- ellipse-foci ---
import { BM_RESTART_FIELDS, beatMachineHudKeys, beatMachineSettingsOf } from "@/lib/physics/beatMachine"; // --- beat-machine ---
import { WT_RESTART_FIELDS, waveTankHudKeys, waveTankSettingsOf } from "@/lib/physics/waveTank"; // --- wave-tank ---
import { BRICK_REBUILD_RESTART_FIELDS, brickRebuildHudKeys, brickRebuildHudValues, brickRebuildSettingsOf } from "@/lib/physics/brickRebuildSettings"; // --- brick-rebuild ---
import { brickField } from "@/lib/physics/brickRebuild"; // --- brick-rebuild ---
import type { BrickPicture } from "@/lib/physics/brickPicture"; // --- brick-rebuild ---
import { brickUploadStore, rasteriseBrickPicture, type BrickUpload } from "./brickUpload"; // --- brick-rebuild ---
import { DM_BODY_LABELS, DM_RESTART_FIELDS, dmOrbitsTitle, dmYearTemplate, drawingMachineHudKeys, drawingMachineSettingsOf } from "@/lib/physics/drawingMachineFields"; // --- drawing-machine ---
import { PF_RESTART_FIELDS, parseBoxes, perfectFitHudKeys, perfectFitSettingsOf, perfectFitTetrisPieces } from "@/lib/physics/perfectFit"; // --- perfect-fit ---
import { WholeLoopCut, waitForDrawnFrame } from "@/lib/loop/loopContract"; // --- low-findings --- (waitForDrawnFrame)
import type { LoopClipSlotId } from "@/lib/audio/loopClips";
import type { LoopClipView, LoopClipsPanelProps } from "./sections/LoopClipsSection";
import { barSeconds } from "@/lib/simulation/outcomes";
// --- end loop-foundation ---
// --- bead-hoops --- Spinning Hoops (beads on spinning hoops climb in order as the spin passes each hoop's critical speed)
import { hoopsClipSec, hoopsSettingsOf } from "@/lib/physics/hoopsFields";
import { END_STOP_DELAY_MS, expectedExportFrames, resolveFastExportFps, type EndHolds } from "@/lib/recording/fastRenderPlan";
import { FastExportButton, FastExportStatus, type FastExportState } from "./sections/FastExportSection";
import ExportResult, { OPENING_BASE_NAME, exportResultReducer, type ExportResultState } from "./studio/ExportResult"; // --- export-result --- (round four S2.2)
// --- project-files ---
import ProjectDropZone from "./ProjectDropZone";
import { ShareCodeNotice, useShareCodeLoader, useShortShareLink } from "./shareLinks";
import { withAttribution } from "@/lib/analytics/attribution"; // --- analytics --- the ad link's campaign names survive the settings mirror
import { landedOnThisPage, trackClipExport, trackShareOpen, trackSimStart } from "@/lib/analytics/events"; // --- analytics --- (README "Analytics events")
import { track } from "@/lib/analytics/track"; // --- analytics ---
import { SoftCeilingNotice } from "./softCeilingNotice"; // --- review fix (security-robustness) ---
import { useProjectFiles, type MediaUploadOptions, type ProjectUploads } from "./useProjectFiles";
// --- jdm-race ---
import { raceSettingsOf } from "@/lib/physics/modes/race";
import { raceCupStore } from "@/lib/raceCup";
import { raceRoster } from "@/lib/raceRoster";
import { resolveRaceTrackSettings } from "@/lib/physics/raceTrack"; // --- review fix (uncap-all) ---
import { raceResultOf, runKey, type CanvasRaceOptions } from "./raceRenderer";
import { BEAT_DROP_ON_TIME_MS } from "./beatDropRenderer"; // --- end-banner ---
import { cupTitleOf, defaultRacerNames, useRaceCup } from "./sections/RaceSection";
// --- jdm-arena-games --- Bouncing Square Battle Royale and Capture the Flag
import { ARENA_WIN_HOLD_SEC, arenaFoundClipSec, battleSettingsOf, ctfFinderSettings, ctfSettingsOf, isArenaGameMode } from "@/lib/physics/modes/arenaGames";
import { useBatchRender, type BatchExportRequest } from "./useBatchRender"; // --- batch-render ---
// --- desktop-exe --- the Windows app's Desktop group (GPU, Render queue, AI, Library): rendered only inside the app
import DesktopSection from "./sections/DesktopSection";
import type { DesktopPageHooks } from "./desktop/pageHooks";
import { isDesktopApp } from "@/lib/desktop/bridge"; // --- leave-guard --- (round three S3.3) the leave-page question is never asked inside the app
// --- jdm-rhythm-runner --- Beat Runner and Paddle Keep-Up
import { runnerPlanOf, runnerSettingsOf, sameRunnerPlan, type RunnerBeatInput, type RunnerPlan } from "@/lib/physics/modes/runner";
import { paddleSettingsOf } from "@/lib/physics/modes/paddle";
import { jdmRhythmPlayedByHand } from "@/lib/physics/modes/jdmRhythmFields";
import { sameBeatSchedule } from "@/lib/simulation/beatSchedule";
// --- split-screen --- 2 or 4 arenas racing on one canvas and one recording
import { useSyncExternalStore } from "react";
import { MultiArenaRunner, arenaPhysicsConfig, findArenaSeeds, playArenaSound, type ArenaFinderProgress, type ArenaHooks } from "@/lib/simulation/multi";
import { playFightEvent } from "@/lib/audio/flDispatch"; // --- fl-overhaul ---
import { flClipStore } from "@/lib/audio/flClips"; // --- fl-overhaul --- (Stage 4) the custom clips, on this device only
import { mergeArenaSettings, resolvedArenas, splitRestartKey, splitScreenCarryOver, withArenaSeeds } from "@/lib/splitScreen";
import { clipFindTarget, clipPacingFindSec, isBareStudioVisit, nextFindTarget, pageFindSec, type ClipFindTarget, type FindTargetAuto } from "@/lib/clipPacing"; // --- clip-start --- (review fix B2) --- finder-target --- (review fix B6) --- find-target-follows --- (round two A2b)
import { pageDecimal, withPageNumbers } from "@/lib/pageNumbers"; // --- plate-redesign --- (seconds in the page's own way)
import { cardLinkPatch, modeChangeStart, notePlainLook, plainLookKept, selectedMode, startSettings } from "@/lib/studioLooks"; // --- card-looks --- --- plate-redesign --- (startSettings: a first visit; modeChangeStart: a mode picked on the page)
import { OPEN_SETTING_EVENT } from "@/lib/siteDesign"; // --- sourced-guide ---
import { wantedSetting } from "@/lib/studioOpen"; // --- sourced-guide ---
import { makeClipAsIs, makeClipKind, wantsMadeClip, type MakeClipFind } from "@/lib/bot/makeClip"; // --- make-clip --- (--- make-clip-start --- the kind, a fixed loop and a start clip's Find)
import { labGameOf, stageWordsKey } from "@/lib/labGame"; // --- lab-stage-name --- (round four M3.3: the Mode Lab game on the stage, kept by Make me a clip)
import { MakeClipStatus, type MakeClipProps } from "./studio/MakeClipButton"; // --- make-clip --- (--- make-clip-status --- its live region)
import type { SplitScreenCanvasOptions, SplitScreenLabels } from "./splitScreenCanvas";
import { vortexSettingsOf } from "@/lib/physics/modes/vortex"; // --- gerald-vortex ---
import { FUNNEL_SPIN_RESTART_FIELDS } from "@/lib/physics/funnelSpin"; // --- funnel-spin ---
import { journeySettingsOf } from "@/lib/physics/modes/journey"; // --- gerald-journey ---
import { bullseyeSettingsOf } from "@/lib/physics/modes/bullseye"; // --- gerald-bullseye ---
import { mergeRingSettingsOf } from "@/lib/physics/modes/mergeRing"; // --- merge-ring ---
import { spiralGlassSettingsOf } from "@/lib/physics/modes/spiralGlass"; // --- spiral-glass ---
import { songRingSettingsOf } from "@/lib/physics/modes/songRing"; // --- song-ring ---
import { sandPlateSettingsOf } from "@/lib/physics/modes/sandPlate"; // --- sand-plate ---
import { blueprintSettingsOf } from "@/lib/physics/modes/blueprint"; // --- blueprint ---
import { BLUEPRINT_CATALOG_IDS } from "@/lib/blueprint/catalog"; // --- blueprint --- (the catalog entries' canvas texts)
// --- gerald-conveyor --- the Conveyor Belt mode and the respawn timer of Classic and Multiply
import { conveyorSettingsOf } from "@/lib/physics/modes/conveyor";
// --- orb-grid --- Bouncing Orbs (thousands of varied bouncing orbs forming a 3D wave)
import { orbGridSettingsOf, type OrbGridFields } from "@/lib/physics/modes/orbGrid";
import { RHYTHM_RATIOS, beatClock } from "@/lib/physics/modes/orbRhythm"; // --- orb-rhythm --- (the metronome's clock moves the cycle)
import { respawnConfigOf } from "@/lib/physics/respawn";
import { growthCapConfigOf, growthCapLivePatch } from "@/lib/physics/growthCaps"; // --- unlimited-sizes --- (the swarm's and the run's ball ceilings)
import { beatDropPlanKeyOf, beatDropSettingsOf, sameBeatDropPlan, type BeatDropPlanKey } from "@/lib/physics/modes/beatDrop"; // --- beat-drop ---
import { territorySettingsOf } from "@/lib/physics/modes/territory"; // --- odd-territory ---
import { mazeSettingsOf } from "@/lib/physics/modes/maze"; // --- odd-maze ---
import { fightLeagueSettingsOf } from "@/lib/physics/modes/fightLeague"; // --- fight-league ---
// --- fl-overhaul --- (Stage 3) the verdict's card comes in the KO finale or after TIME!: the holds count from the finale's end or the card
import { flFinaleSecOf, flHoldEndMs, flHoldStartMs, flWinHoldMs, flWinHoldSecOf } from "@/lib/physics/modes/fightLeague"; // (--- heavy-rules --- the hold and the finale by the fight's rules)
import { flShowKind } from "@/lib/physics/modes/fightLeague"; // (Stage 5) the shows (--- page-finder-request --- their horizon: pageFinderRequest)
// --- fl-overhaul --- (Stage 6) Make a clip
import { flClipKoFraction, flClipRecordingSec, planFlClip, type FlClipPlan } from "@/lib/physics/modes/fightLeagueClip";
import { flShowClipEstimateSec } from "@/lib/physics/modes/fightLeagueShow";
import { flClipBridge, flClipGone, flOwnClipSec, measureFlKoSec } from "./fightLeague/makeClip";
import { fightLengthKey } from "./fightLeague/useFightLength"; // --- fight-panel ---
import { DEFAULT_FL_HOUSE_LABELS, flRaceQuestion } from "./fightLeague/house"; // --- fight-question ---
// --- end fl-overhaul ---
import { LC_HUD_BAND, landClaimClipSec, landClaimSettingsOf } from "@/lib/physics/modes/landClaim"; // --- land-claim --- (--- low-findings-2 --- LC_HUD_BAND: the loop HUD stacks under it)
import { COLOUR_SORT_ENGINE_KEYS, COLOUR_SORT_HUD_KEYS, colourSortCounterTemplate, colourSortSettingsOf, colourSortTotal } from "@/lib/physics/colourSortSettings"; // --- colour-sort ---
import { csSortSettles } from "@/lib/physics/modes/colourSort"; // --- colour-sort --- (a rule that lets balls back in only settles: no first sort to find)
import { starChordsSettingsOf } from "@/lib/physics/starChords"; // --- chord-stars ---
// --- video-beats --- beats from a video or audio file, hand-placed markers, On beat
import { useVideoBeats } from "./useVideoBeats";
import { videoBeatsCarryOver } from "@/lib/simulation/videoBeatsSettings";
// --- daily-gallery --- the daily challenge (lib/daily.ts): `daily=` links, the Play today's run button, the end-of-run panel
import { DAILY_PARAM, dailyFromParam, dailySettings } from "@/lib/daily";
import { useDailyChallenge } from "./useDailyChallenge";
import { DailyBar, DailyResultPanel } from "./DailyChallengeUi";
// --- bounce-math --- rules that change a parameter by a mathematical step on every bounce, pass, collision, break, beat, bar or second
import { bounceMathCarryOver, bounceMathConfigOf, sameRules, type BounceMathConfig } from "@/lib/simulation/bounceMath";
import type { BounceMathPanelProps } from "./sections/BounceMathSection";
import {
  RANGES,
  loadPresets,
  presetToLiveSettings,
  resolutionToSize,
  savePresets,
  settingsFromSearchParams,
  settingsToSearchParams,
  type PresetStore,
  type SimulatorSettings,
} from "@/lib/settings";
import { dropPresetRun, loadPresetRuns, presetRunOf, savePresetRun, type PresetRuns } from "@/lib/presetRuns"; // --- kept-run --- (round five S3.1) the run a saved preset keeps
import { scrollBehavior } from "@/lib/reducedMotion"; // --- review fix (ui-i18n) --- no smooth scrolling under reduced motion
import { frameGround } from "./shrinkStage"; // --- plate-redesign ---
// --- paywall-gate --- the Unlock dialog ("Remove the watermark"; Publish is a Pro feature)
import { UnlockDialogHost } from "@/components/billing/UnlockDialog";
// --- end paywall-gate ---
// --- free-watermark --- everyone records and exports; videos without a Pro licence carry the watermark (lib/watermark/seal.ts)
import WatermarkBadge from "@/components/billing/WatermarkBadge";
import FreeWatermarkNote from "./sections/FreeWatermarkNote";
// --- end free-watermark ---

const SPEEDS = [1, 2, 4, 8];
/** --- review fix (site-redesign) --- the transport bar's speed choices (the kit's Segmented control). */
const SPEED_OPTIONS = SPEEDS.map((speed) => ({ value: speed, label: `${speed}x` }));
// --- unlimited-sizes --- the finder's tolerance (±s) and seed count: the arrow keys' steps (the fields take any value above 0 / from 1)
const FIND_TOLERANCE_RANGE = { min: 0.1, max: 5, step: 0.1 } as const;
const FIND_MAX_SEEDS_RANGE = { min: 100, max: 10_000, step: 100 } as const;
/** --- gerald-multipliers --- who makes it home when the ball has no name. */
const DEFAULT_GERALD_NAME = "Gerald";
/** Picture Paint: how long the finished picture stays crisp on screen before the end screen covers it. */
const PAINT_FINISH_HOLD_MS = 1500;
/** --- teams --- How long the winner banner and its confetti play before the end screen covers them (a recording keeps them). */
const WINNER_HOLD_MS = 3000;
/**
 * --- gerald-multipliers --- How long a multipliers finish – "N Gerald made it home" when the board empties, "OUTGREW THE
 * ARENA" – and its confetti play before the end screen covers them (a recording keeps them); both end the run at once.
 */
const MULT_FINISH_HOLD_MS = 2000;
/**
 * A recording whose length runs out after its run finished waits for the end-of-run hold (winner banner, escape
 * replay, finished picture) instead of cutting it; this long at most (the longest hold is replay + banner, ~7.5 s).
 */
const END_HOLD_FALLBACK_MS = 12000;
/**
 * --- record-tap --- (round three S3.3) A second call of Record Video this soon after the tap that started or stopped a recording
 * is ignored: a double tap used to stop the clip it had just started and download 0 bytes (at gaps of 60 to 250 ms).
 */
const RECORD_TAP_IGNORE_MS = 700;
/** --- jdm-illusions --- How long the Circle Illusion's revealed picture (whitespace) stays on screen before the end screen covers it (a recording keeps it). */
const ILLUSION_REVEAL_HOLD_MS = 2000;
/** --- odd-string-battle --- How long the String Battle's last shatter, ring flash and winner banner play before the end screen covers them (a recording keeps them). */
const STRING_BATTLE_FINISH_HOLD_MS = 3000;
/** --- jdm-race --- This page's prefix of the race run keys: a finished race is scored into the cup once. */
const RACE_RUN_PREFIX = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
/** --- jdm-arena-games --- How long the winner banner of an arena game and its confetti play before the end screen covers them (a recording keeps them). */
const ARENA_WIN_HOLD_MS = 1000 * ARENA_WIN_HOLD_SEC;
/** --- odd-territory --- How long Territory's verdict – the frame's flash, the winner banner (or DRAW) and its confetti – plays before the end screen covers it (a recording keeps it). */
const TERRITORY_FINISH_HOLD_MS = 3000;
// --- fight-league --- (Fight League's verdict is held for `flWinHoldMs()`: 3 s, --- heavy-rules --- 1.5 s from the last blow under the heavy rules)
/** --- land-claim --- How long Land Claim's verdict – DOMINATION / SUCH A CLOSE BATTLE / "[name] claims the most", the winner banner and its confetti – plays before the end screen covers it (a recording keeps it). */
const LAND_CLAIM_FINISH_HOLD_MS = 3000;

/** Sound preferences that survive a mode change (like the wall-break clip does). */
function musicSettingsOf(s: SimulatorSettings): MusicSettings {
  return { instrument: s.instrument, melodyInstrument: s.melodyInstrument, scale: s.scale, rootNote: s.rootNote, quantizeToBeat: s.quantizeToBeat, bpm: s.bpm, quantizeGrid: s.quantizeGrid };
}

// --- fast-render ---
/** The page's holds between a finished run and its end screen (the finish detection in the sound loop), for the fast export. */
function fastExportEndHolds(engine: PhysicsEngine, teamsPlay: boolean): EndHolds {
  const preMs =
    engine.isPaintMode() && engine.getPaintState().picture
      ? PAINT_FINISH_HOLD_MS
      : engine.isIllusionMode() && engine.getIllusionView().type === "whitespace"
        ? ILLUSION_REVEAL_HOLD_MS
        : engine.isStringBattleMode()
          ? STRING_BATTLE_FINISH_HOLD_MS // --- odd-string-battle --- the last shatter, the ring flash and the winner banner, as the page holds them
          : engine.isTerritoryMode()
            ? TERRITORY_FINISH_HOLD_MS // --- odd-territory --- the verdict's flash, banner and confetti, as the page holds them
          : engine.isLandClaimMode()
            ? LAND_CLAIM_FINISH_HOLD_MS // --- land-claim --- the verdict, its banner and confetti, as the page holds them
          : isArenaGameMode(engine.getCurrentModeName())
            ? ARENA_WIN_HOLD_MS // --- jdm-arena-games --- the winner banner and its confetti, as the page holds them
          : engine.isFightLeagueMode()
            ? Math.max(flWinHoldMs(engine.getFightLeagueView()), flHoldEndMs(engine.getFightLeagueView()) - engine.getFightLeagueView().finishMs) // --- fight-league --- the winner banner and its confetti, as the page holds them (--- fl-overhaul --- from the finale's end, or the card's appearance after TIME!)
            : 0;
  // (--- end-hold --- (Lane E, E5 review) an end banner that came with the run's last step is held by the canvas itself,
  // holdsEndScreen(): no hold of its own here, so the two never add up)
  const postMs = Math.max(teamsPlay ? WINNER_HOLD_MS : 0, engine.endsWithMultiplierFinish() ? MULT_FINISH_HOLD_MS : 0);
  return { preMs, postMs };
}

/** How often (ms) the fast export's progress re-renders the page. */
const FAST_PROGRESS_MS = 120;
/** --- edge-text-fit --- A clip's frame width as a multiple of the square it shows (`resolution`: "1080x1920" → 1, "1280x720" → 16/9). */
const frameWidthOf = (resolution: string) => {
  const { width, height } = resolutionToSize(resolution);
  return width / Math.min(width, height);
};
// --- end fast-render ---

/** --- site-redesign --- a store that never changes (useSyncExternalStore for values only the browser knows). */
const subscribeNever = () => () => {};

/**
 * --- review fix (performance) --- The FPS badge's number, twice a second. It re-renders only itself: as page state it
 * re-rendered the whole simulator and its settings panel (~600 components) on almost every tick.
 */
function FpsReadout({ canvasRef, label, className }: { canvasRef: React.RefObject<CanvasHandle | null>; label?: string; className: string }) {
  const [fps, setFps] = useState(60);
  useEffect(() => {
    const id = setInterval(() => {
      const fpsRef = canvasRef.current?.fpsRef;
      if (fpsRef) setFps(Math.round(fpsRef.current));
    }, 500);
    return () => clearInterval(id);
  }, [canvasRef]);
  return (
    <span className={className} data-testid="fps-readout">
      {fps}
      {label ? ` ${label}` : null}
    </span>
  );
}

/**
 * --- plate-redesign --- The notes' state line while a clip is recorded (from 1024 px): "Recording. 0:07 of 0:30.", the
 * seconds since the recording began against the clip's length. Its own timer, four times a second: only this line renders.
 */
function RecordingLine({ clipSec }: { clipSec: number }) {
  const t = useTranslations("SiteRedesign.studio");
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const from = performance.now();
    const id = setInterval(() => setSec(Math.min(clipSec, Math.floor((performance.now() - from) / 1000))), 250);
    return () => clearInterval(id);
  }, [clipSec]);
  const clock = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
  return <>{t("stateRecording", { now: clock(sec), total: clock(clipSec) })}</>;
}

export default function Simulator() {
  const t = useTranslations();
  const locale = useLocale();
  const said = useMemo(() => withPageNumbers(t, locale), [t, locale]); // --- plate-redesign --- (t for a line with a second written as a decimal: "28,4 s" in Polish and Spanish)
  const searchParams = useSearchParams();

  const engineRef = useRef<PhysicsEngine | null>(null);
  const audioRef = useRef<ToneGenerator | null>(null);
  const recorderRef = useRef<VideoRecorder | null>(null);
  const canvasRef = useRef<CanvasHandle | null>(null);
  /** --- jdm-rhythm-runner --- The loaded song's beat grid the Beat Runner plans its course on (null: the manual BPM). */
  const rhythmBeatRef = useRef<RunnerBeatInput | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const timeLabelRef = useRef<HTMLSpanElement | null>(null);
  const recordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopRecordingRef = useRef<((quietIfEmpty?: boolean) => Promise<void>) | null>(null); // --- loop-foundation --- (the whole-loop cut ends a recording) --- record-tap --- (and a mode change, a preset or Reset All)
  // --- record-tap --- (round three S3.3) Record Video's taps: when the last one that started or stopped a recording came, a start
  // still on its way (its sound, the recorder's own start) and a Stop pressed while it was
  const recordTapRef = useRef({ at: Number.NEGATIVE_INFINITY, starting: false, stopAsked: false });
  // --- clip-run --- (round four follow-ups) the run a Find put aside while a clip was recording it (lib/recordTap.ts): noted by
  // the finder before it sets the found seed, read and cleared by Stop, cleared as a recording starts
  const clipRunRef = useRef<ClipRun | null>(null);
  // --- words-from-clip --- (closing fix) the last clip Make me a clip made (the viral bot's, set below): a clip of that run is
  // offered to Publish with its plan's words
  const lastMadeRef = useRef<MadeClip | null>(null);
  // (group 1 review, R4) ...and noted by the frame loop while a run plays under the recorder: the look and the seed it noted last
  const clipSeenRef = useRef<{ look: SimulatorSettings | null; seed: number | null }>({ look: null, seed: null });
  const finderAbortRef = useRef<AbortController | null>(null);
  const autoPausedRef = useRef(false);
  const wallBreakObjectUrlRef = useRef<string | null>(null);
  const hitSampleObjectUrlRef = useRef<string | null>(null);
  const sliceUploadIdRef = useRef(0);
  const musicUploadIdRef = useRef(0);
  const wallBreakUploadIdRef = useRef(0); // --- review fix (security-robustness) --- (a newer wall-break upload wins)
  const projectUploadsRef = useRef<ProjectUploads>({}); // --- project-files --- the uploads' original files (decoded songs keep no bytes)

  // --- daily-gallery --- a `daily=` link opens that day's challenge: its settings are the first settings (its seed is pinned below)
  const [dailyAtLoad] = useState(() => dailyFromParam(searchParams.get(DAILY_PARAM)));
  // Initial settings come from the URL (?mode=..., plus any shared parameters).
  const [settings, setSettings] = useState<SimulatorSettings>(() => {
    if (dailyAtLoad) return dailySettings(dailyAtLoad);
    const params = new URLSearchParams(searchParams.toString());
    const linked = settingsFromSearchParams(params);
    // --- clip-start --- (review fix B2) a bare studio visit starts Classic in its start look (a link is read as it was written)
    return isBareStudioVisit(params, settingsToSearchParams(linked).toString()) ? startSettings(linked.mode) : linked; // (--- plate-redesign --- in the house look)
  });
  const [engineReady, setEngineReady] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingError, setRecordingError] = useState(false); // --- review fix (security-robustness) --- Record Video could not start
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [finished, setFinished] = useState(false);
  const [ballImage, setBallImage] = useState<string | null>(null);
  const [ballEmoji, setBallEmoji] = useState<string | null>(null);
  const [customSoundId, setCustomSoundId] = useState<string | null>(null);
  const [customSoundLoading, setCustomSoundLoading] = useState(false);
  const [customSoundNoteCount, setCustomSoundNoteCount] = useState(0);
  const [customMidiName, setCustomMidiName] = useState<string | null>(null);
  const [customWallBreakName, setCustomWallBreakName] = useState<string | null>(null);
  // The uploaded hit sample stays in memory (blob: URL); settings refer to it as "custom".
  const [customHitSample, setCustomHitSample] = useState<{ name: string; url: string } | null>(null);
  // Decode state of the selected hit sample, shown in the panel (a failed decode is never silent).
  const [hitSampleStatus, setHitSampleStatus] = useState<HitSampleStatus>("idle");
  // Song slicer: the decoded song lives in the ToneGenerator; this is what the panel shows about it.
  const [sliceSongInfo, setSliceSongInfo] = useState<{ name: string; duration: number } | null>(null);
  const [sliceSongLoading, setSliceSongLoading] = useState(false);
  // Background music bed: the decoded track lives in the ToneGenerator's MusicBed; this is what the panel shows.
  const [musicTrack, setMusicTrack] = useState<MusicTrackInfo | null>(null);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  // Picture Paint: the picture uploaded in this session (a data: URL kept in memory, like the ball image) and the
  // beat grids detected in the loaded songs (analysed asynchronously in idle slices; the music bed wins over the slicer).
  const [paintPicture, setPaintPicture] = useState<PaintPictureInfo | null>(null);
  const [musicBeats, setMusicBeats] = useState<BeatAnalysis | null>(null);
  const [sliceBeats, setSliceBeats] = useState<BeatAnalysis | null>(null);
  const [beatJobs, setBeatJobs] = useState(0);
  const beatAbortRef = useRef<{ music: AbortController | null; slice: AbortController | null }>({ music: null, slice: null });
  const paintFinishedAtRef = useRef<number | null>(null);
  // --- teams --- whether teams play in this run (the finish detection then holds the winner banner) and when the banner
  // (or --- gerald-multipliers --- the multipliers' finish banner) appeared
  const teamsPlayRef = useRef(false);
  const winnerShownAtRef = useRef<number | null>(null);
  // --- themes: the background picture uploaded in this session (a data: URL kept in memory, never in links or presets)
  const [backgroundImage, setBackgroundImage] = useState<ThemeImageInfo | null>(null);
  const [presets, setPresets] = useState<PresetStore>({});
  const [presetRuns, setPresetRuns] = useState<PresetRuns>({}); // --- kept-run --- (the seeds beside them: lib/presetRuns.ts)
  const [findDuration, setFindDuration] = useState(() => clipPacingFindSec(settings)); // --- finder-target --- (review fix B6) a paced mode at its page pace: its own run length
  // --- find-target-follows --- (round two A2b) the target follows the run on the page: while it is the page's own (the visitor
  // typed none), every change that makes another run sets that run's own target (lib/clipPacing.ts nextFindTarget) – a share
  // code, a preset, a project file, the daily, a batch job, the bot's clip (all through loadPresetSettings), a picker card's
  // look, the Looks row and Reset. Before, only a mode picked on the page set it (changeMode, below), so a paced mode loaded
  // from a share code searched for the 30 s of the page it replaced (Beat Runner, Paddle Keep-Up, Journey, the Maze, Spiral
  // Glass: no seed in 1,000). A typed target stays until the mode changes.
  // (1.21.1) a planned clip on the page (Make me a clip, the Clip planner's Open) searches at its own length: its words name
  // those seconds, and the look's 30 s found a run longer than the clip said
  const [clipFind, setClipFind] = useState<ClipFindTarget | null>(null);
  const autoFindSec = pageFindSec(settings, clipFind);
  const autoFindRef = useRef<FindTargetAuto>({ mode: settings.mode, sec: autoFindSec });
  // (A-g1 review) the visitor moved the target (the slider, the number field): theirs until the mode changes, whatever its value
  const findTypedRef = useRef(false);
  const typeFindDuration = useCallback((sec: number) => {
    findTypedRef.current = true;
    setFindDuration(sec);
  }, []);
  useEffect(() => {
    const prev = autoFindRef.current;
    const next: FindTargetAuto = { mode: settings.mode, sec: autoFindSec };
    autoFindRef.current = next;
    if (next.mode !== prev.mode) findTypedRef.current = false;
    const typed = findTypedRef.current;
    setFindDuration((current) => nextFindTarget(prev, current, next, typed));
  }, [settings.mode, autoFindSec]);
  // --- end find-target-follows ---
  // --- unlimited-sizes --- the search's tolerance and its seeds are the visitor's too (number fields in the finder strip)
  const [findTolerance, setFindTolerance] = useState(0.5);
  const [findMaxSeeds, setFindMaxSeeds] = useState(1000);
  const [isSearching, setIsSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState<ArenaFinderProgress | null>(null); // --- split-screen --- (the arena being searched in a race)
  const [searchResult, setSearchResult] = useState<FinderResult | null>(null);
  // --- rigged --- Find Simulation's outcome (duration, never escapes, escapes at, winner), its fields and the outcome of the running search
  const [findOutcome, setFindOutcome] = useState<FinderOutcomeKind>("duration");
  const [findEscapeAt, setFindEscapeAt] = useState(10);
  const [findWinner, setFindWinner] = useState(0);
  const [findCount, setFindCount] = useState(1); // --- fl-overhaul --- (Stage 5) the fewest lead changes, the wave the boss falls at
  const [searchOutcome, setSearchOutcome] = useState<FinderOutcomeKind>("duration");
  // --- find-answers --- (round three S1.3) Find on a run that plays answers on the stage. The found run waits at its start,
  // paused, and the page used to say so only under the stage: no ready screen, a grey Resume, the old run's time on the clock
  // (on a phone "Found:" was under the fold). Every found result sets `foundHeld` (runFinderWith's own `isStarted` is stale, so
  // it never asks), and the page reads `foundReady` as it renders: the ready screen with the found length, a primary Resume.
  // Nothing clears the flag by hand at the many places that let a found run go: it falls with the result, or as the run plays
  const [foundHeld, setFoundHeld] = useState(false);
  const foundReady = foundHeld && isStarted && isPaused && !finished && !isRecording && !!searchResult?.found;
  const foundReadyRef = useRef(foundReady); // (Record Video reads it as it is pressed: toggleRecording keeps its dependencies)
  foundReadyRef.current = foundReady;
  useEffect(() => {
    if (foundHeld && (!isPaused || !searchResult?.found)) setFoundHeld(false);
  }, [foundHeld, isPaused, searchResult]);
  // The found run waits at its very first step. The canvas goes on stepping a run until the pause reaches it, a commit later:
  // three to nine steps of the found run ("0.1s" on the clock, and a clip recorded from there began that late). So the found
  // branch holds the run with the recorder's own hold (Canvas holdRun) and counts the find; the commit that carries the count
  // carries the pause too, and lets go once the canvas has it (a child's effects run before this one)
  // (S1 review) The canvas has one hold, and a whole-loop recording keeps it until its recorder has the first frame
  // (toggleRecording; Record Video can be pressed while a search runs): a find that ends just then leaves the hold to the
  // recorder, taking nothing and letting nothing go
  const [foundCount, setFoundCount] = useState(0);
  const recorderHoldsRef = useRef(false);
  const finderHoldsRef = useRef(false);
  useEffect(() => {
    if (!finderHoldsRef.current) return;
    finderHoldsRef.current = false;
    if (!recorderHoldsRef.current) canvasRef.current?.holdRun?.(false);
  }, [foundCount]);
  // --- end find-answers ---
  const [shareCopied, setShareCopied] = useState(false);
  const [shareTooLarge, setShareTooLarge] = useState(false); // --- unlimited-sizes --- (the long link was copied: the settings do not fit a code)
  // --- site-redesign --- read after hydration (the server has no MediaRecorder), so the server-rendered page and the
  // first client render agree
  const recordingSupported = useSyncExternalStore(subscribeNever, () => VideoRecorder.isSupported(), () => false);

  // --- plate-redesign --- the visitor put the page in a look without a theme (the Spectrum card, a saved look): a mode change keeps it
  const plainLookChosenRef = useRef(false);
  useEffect(() => {
    // (the choice outlives a reload of the page, whose address cannot say it: lib/studioLooks.ts)
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    plainLookChosenRef.current = plainLookKept(entry?.type, () => window.sessionStorage);
    if (!plainLookChosenRef.current) notePlainLook(false, () => window.sessionStorage);
  }, []);
  const lookChosen = useCallback((themeId: string | undefined) => {
    plainLookChosenRef.current = !themeId;
    notePlainLook(!themeId, () => window.sessionStorage);
  }, []);
  const update = useCallback((patch: Partial<SimulatorSettings>) => {
    if (patch.themeId !== undefined) lookChosen(patch.themeId); // --- plate-redesign ---
    setSettings((prev) => ({ ...prev, ...patch }));
  }, [lookChosen]);

  /* ------------------------------------------------------------ engine lifecycle */

  // --- brick-rebuild --- Brick Smash's uploaded picture as bricks (cover-fitted into the grid, quantised; null: none or another
  // grid): every engine of the page takes it at its init (the live run, the fast export, the batch render) – it never leaves the page
  const brickPictureRef = useRef<BrickPicture | null>(null);
  const initEngineForMode = useCallback((engine: PhysicsEngine, s: SimulatorSettings) => {
    engine.setBouncier(s.bouncierEnabled);
    engine.setBounciness(s.bounciness); // --- uncap-all --- (the uncapped Bouncier: its gain per bounce)
    engine.setWallBreakStyle(s.wallBreakStyle);
    engine.setCinematicEnabled(s.cinematicEnabled);
    engine.setCountdownTotal(s.targetCount);
    engine.setCountdownRandomOrder(s.countdownRandom);
    engine.setColorMatchColorCount(s.colorMatchColorCount);
    engine.setColorMatchSegmentCount(s.colorMatchSegments); // --- colour-match-segments ---
    engine.setShatterSegmentsPerWall(s.shatterSegments); // --- shatter-demolition --- (the segments and their hits, before the rings are built)
    engine.setShatterHpPerSegment(s.shatterHits);
    engine.setShatterEvenBricks(s.shatterEvenBricks); // --- shatter-even-bricks ---
    engine.setMultiplySpawnCount(s.multiplySpawnCount);
    engine.setMultiplyRace(s.multiplyRace); // --- multiply-race --- (before the init: the aimed start ball)
    engine.setGrowRate(s.growRate);
    engine.setGrowCenterDotEnabled(s.growCenterDot);
    engine.setGrowLinesEnabled(s.growLines);
    engine.setGrowFillSettings(growFillSettingsOf(s)); // --- loop-foundation --- (before the init: the law and the start apply there)
    engine.setHoopsSettings(hoopsSettingsOf(s)); // --- bead-hoops --- (before the init: the hoops, the spin and the beads apply there)
    engine.setLinesCenterDotEnabled(s.linesCenterDot);
    engine.setLinesStrings(s.lnStrings); // --- string-art --- (before the init: the goal applies there)
    engine.setPortalCount(s.ptCount); // --- portal-options --- (before the init: the pairs are laid out there)
    engine.setPortalUses(s.ptUses);
    engine.setPaintGuide(s.paintGuide); // --- paint-full ---
    engine.setDropSettings(dropSettingsOf(s));
    engine.setBoxSettings(boxSettingsOf(s));
    engine.setPendulumSettings(pendulumSettingsOf(s));
    engine.setPolyrhythmSettings(polyrhythmSettingsOf(s)); // --- jdm-polyrhythm ---
    // --- jdm-collisions ---
    engine.setCollideSettings(collideSettingsOf(s));
    engine.setGlassSettings(glassSettingsOf(s)); // --- gerald-glass ---
    engine.setMultipliersSettings(multipliersSettingsOf(s)); // --- gerald-multipliers ---
    engine.setDoublePendulumSettings(doublePendulumSettingsOf(s)); // --- jdm-double-pendulum ---
    engine.setIllusionSettings(illusionSettingsOf(s)); // --- jdm-illusions ---
    engine.setStringBattleSettings(stringBattleSettingsOf(s)); // --- odd-string-battle ---
    engine.setStringBattleSettings({ steady: s.sbSteady }); // --- steady-verdict --- (round two A10b; before the init: the circle style keeps its average from the start)
    engine.setPowerLayersSettings(powerLayersSettingsOf(s)); // --- odd-power-layers ---
    engine.setRaceSettings(raceSettingsOf(s)); // --- jdm-race ---
    // --- jdm-arena-games ---
    engine.setBattleSettings(battleSettingsOf(s));
    engine.setCtfSettings(ctfSettingsOf(s));
    // --- jdm-rhythm-runner ---
    engine.setRunnerSettings(runnerSettingsOf(s, rhythmBeatRef.current));
    engine.setPaddleSettings(paddleSettingsOf(s));
    engine.setVortexSettings(vortexSettingsOf(s)); // --- gerald-vortex ---
    engine.setJourneySettings(journeySettingsOf(s)); // --- gerald-journey ---
    engine.setBullseyeSettings(bullseyeSettingsOf(s)); // --- gerald-bullseye ---
    engine.setMergeRingSettings(mergeRingSettingsOf(s)); // --- merge-ring ---
    engine.setSpiralGlassSettings(spiralGlassSettingsOf(s)); // --- spiral-glass ---
    engine.setSongRingSettings(songRingSettingsOf(s)); // --- song-ring ---
    engine.setSandPlateSettings(sandPlateSettingsOf(s)); // --- sand-plate ---
    engine.setBlueprintSettings(blueprintSettingsOf(s)); // --- blueprint ---
    engine.setBeatDropSettings(beatDropSettingsOf(s, rhythmBeatRef.current)); // --- beat-drop ---
    engine.setTerritorySettings(territorySettingsOf(s)); // --- odd-territory ---
    engine.setMazeSettings(mazeSettingsOf(s)); // --- odd-maze ---
    engine.setConveyorSettings(conveyorSettingsOf(s)); // --- gerald-conveyor ---
    engine.setOrbGridSettings(orbGridSettingsOf(s)); // --- orb-grid ---
    engine.setFightLeagueSettings(fightLeagueSettingsOf(s)); // --- fight-league ---
    engine.setLandClaimSettings(landClaimSettingsOf(s)); // --- land-claim ---
    engine.setColourSortSettings(colourSortSettingsOf(s)); // --- colour-sort ---
    engine.setStarChordsSettings(starChordsSettingsOf(s)); // --- chord-stars ---
    engine.setEllipseFociSettings(ellipseFociSettingsOf(s)); // --- ellipse-foci --- (before the init: the volley, the pool and the timing apply there)
    engine.setBeatMachineSettings(beatMachineSettingsOf(s, audioRef.current?.getCustomNotes() ?? [])); // --- beat-machine --- (before the init: the plan is made there; the loaded melody for its source)
    engine.setWaveTankSettings(waveTankSettingsOf(s)); // --- wave-tank --- (before the init: the water, the sections and the grid are built there)
    engine.setBrickRebuildSettings(brickRebuildSettingsOf(s)); // --- brick-rebuild --- (before the init: the grid, the balls and the variants apply there)
    engine.setBrickRebuildPicture(brickPictureRef.current); // --- brick-rebuild --- (the uploaded picture's bricks, when loaded)
    engine.setDrawingMachineSettings(drawingMachineSettingsOf(s)); // --- drawing-machine --- (before the init: the machine and its numbers apply there)
    engine.setPerfectFitSettings(perfectFitSettingsOf(s)); // --- perfect-fit --- (before the init: the plan is made there, on the page's tempo)
    engine.accumulationMode.setAimedLaunch(s.accumulationAim); // --- aimed-launch --- (round two A10a; before the init: Accumulation's first ball leaves there)
    engine.initMode(s.mode);
    engine.setAccumulationTimerMax(1000 * s.accumulationTime);
    engine.setSpikesEnabled(s.spikesEnabled);
    engine.setSpikeCount(s.spikeCount);
  }, []);

  useEffect(() => {
    if (engineRef.current) return;
    const s = settings;
    const engine = new PhysicsEngine({
      gravity: s.gravity,
      damping: 0,
      bounce: s.bounce,
      width: 800,
      height: 600,
      audioIntensity: 0,
      ballSpeed: s.ballSpeed,
      rotationSpeed: s.rotationEnabled ? s.rotationSpeed : 0,
      wallCount: s.wallCount,
      gapSize: s.gapSize,
      ballColor: s.ballColor,
      ballRadius: s.ballRadius,
      twoBalls: s.twoBalls,
      ballColor2: s.ballColor2,
      ballCount: effectiveBallCount(s), // --- teams ---
      ...physicsExtrasOf(s),
      ...ballInteractionOf(s),
      timeline: engineTimelineOf(s), // --- timeline --- (the first run already starts from the keyframes' values)
      ...ringEscapeConfigOf(s), // --- ring-escape --- (the first run's rings already laid out as the settings say)
      ...growthCapConfigOf(s), // --- unlimited-sizes --- (a link's swl / fbl from the first run; nothing at their defaults)
      ...uncapConfigOf(uncappedEngaged(s), s.ballCount, effectiveBallCount(s), MULTI_BALL_MODES.includes(s.mode), pastAnyMemoryCeiling(s)), // --- unlimited --- (before the first run: its crowd; --- uncap-all --- engaged by any value past its slider)
      ...(s.slowMotion === false ? { slowMotion: false as const } : {}), // --- slow-motion --- (a link's smo=0 from the first run; nothing while it is on)
    });
    initEngineForMode(engine, s);
    engineRef.current = engine;
    audioRef.current = new ToneGenerator();
    audioRef.current.setHitSampleStatusListener(setHitSampleStatus);
    audioRef.current.getMusicBed().setPlayingListener(setMusicPlaying);
    setPresets(loadPresets());
    setPresetRuns(loadPresetRuns()); // --- kept-run ---
    setEngineReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // --- review fix (audio) --- leaving the page (an in-app link, a language switch) closes the AudioContext: the music bed,
  // the keep-alive oscillator, the hit samples and the slicer stop with it. The generator itself is kept – stop() can be
  // restarted (start() rebuilds the context and re-attaches the bed with its track) – so StrictMode's simulated unmount
  // and remount keep the settings already pushed to it.
  useEffect(() => () => audioRef.current?.stop(), []);

  /**
   * Restarts the current mode from scratch: the run and everything that plays along with it – the melody from its first
   * note, the slicer from the start of its song, the beat grid, the music bed from its start offset. The R key and the
   * Restart button resume a paused run (`keepPaused` false); --- jdm-rhythm-runner --- a setting that re-plans the Beat
   * Runner, whose course lands on the music bed's beats, restarts it with `keepPaused`: a paused run stays paused, and its
   * bed starts from its start offset when it resumes.
   */
  const restartRun = useCallback(
    (keepPaused: boolean, opts?: { sameSeed?: boolean }) => {
      const engine = engineRef.current;
      if (!engine) return;
      const paused = keepPaused && isPaused;
      setFinished(false);
      if (!paused) setIsPaused(false);
      // --- review fix (recording-export) --- the end-screen holds start over with the run (the frame loop sets them again)
      paintFinishedAtRef.current = null;
      winnerShownAtRef.current = null;
      illusionRevealAtRef.current = null;
      battleFinishAtRef.current = null;
      arenaWinAtRef.current = null;
      flWinAtRef.current = null; // --- fight-league ---
      audioRef.current?.resetCustomNoteIndex();
      audioRef.current?.getSlicer().reset();
      audioRef.current?.resetBeatGrid();
      audioRef.current?.resetLoop(); // --- loop-foundation --- (the loop voices, the ladder, the bed and the drone start over with the run)
      // The music bed starts over from its start offset with the run (the lifecycle effect below
      // cannot tell a restart from "still running", so it is done here).
      if (isStarted && !paused) audioRef.current?.getMusicBed().restart();
      else audioRef.current?.getMusicBed().stop();
      // --- review fix (recording-export) --- `sameSeed`: the run starts over from its own seed (Record Video on a finished run
      // records the run again – the one the fast export would render); a seed nobody pinned is let go again afterwards, so
      // later restarts roll new ones. (The split-screen arenas start over with this engine's clock, as on any restart.)
      const replaySeed = opts?.sameSeed ? engine.getSeed() : null;
      const pinned = engine.getPinnedSeed() !== null;
      if (replaySeed !== null) engine.setSeed(replaySeed);
      engine.setConfig({ ballRadius: settings.ballRadius });
      initEngineForMode(engine, settings);
      if (replaySeed !== null && !pinned) engine.setSeed(null);
    },
    [settings, isStarted, isPaused, initEngineForMode],
  );
  /** Restart the current mode from scratch (R key / Restart button). */
  const restart = useCallback(() => restartRun(false), [restartRun]);
  /** --- jdm-rhythm-runner --- The latest `restartRun()`, for the effect that re-plans the Beat Runner (it runs on setting changes only). */
  const restartRunRef = useRef(restartRun);
  restartRunRef.current = restartRun;

  // Keep the engine in sync with the settings object.
  const s = settings;
  // --- unlimited --- No limits travels in the physics config (the switch and the crowd: the Ball Count past the team balls).
  // Declared first, so the engine knows the switch before the values past their ranges below reach it.
  // --- uncap-all --- engaged by any value past its slider (whatever the Wide sliders switch), ARENA FULL past a memory ceiling
  const uncapEngaged = uncappedEngaged(s);
  const uncapMemoryFull = pastAnyMemoryCeiling(s);
  useEffect(() => {
    engineRef.current?.setConfig(uncapConfigOf(uncapEngaged, s.ballCount, effectiveBallCount(s), MULTI_BALL_MODES.includes(s.mode), uncapMemoryFull));
  }, [uncapEngaged, uncapMemoryFull, s.ballCount, s.mode, s.teams, s.twoBalls]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- slow-motion --- the Slow motion switch travels in the physics config (`slowMotion: false` only while it is off, so a
  // default config is what it was): the fast export's engines, the batch, the render queue and the finder copy it with the rest.
  // Turning it over drops a found seed, as any setting that can change a run does (Bullseye and the Fight League finale)
  const slowMotionRef = useRef(s.slowMotion);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSlowMotion(s.slowMotion);
    if (slowMotionRef.current === s.slowMotion) return;
    slowMotionRef.current = s.slowMotion;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.slowMotion]);
  // --- end slow-motion ---
  useEffect(() => {
    engineRef.current?.setConfig({
      gravity: s.gravity,
      bounce: s.bounce,
      ballSpeed: s.ballSpeed,
      rotationSpeed: s.rotationEnabled ? s.rotationSpeed : 0,
      wallCount: s.wallCount,
      gapSize: s.gapSize,
      ballColor: s.ballColor,
      twoBalls: s.twoBalls,
      ballColor2: s.ballColor2,
    });
  }, [s.gravity, s.bounce, s.ballSpeed, s.rotationSpeed, s.rotationEnabled, s.wallCount, s.gapSize, s.ballColor, s.twoBalls, s.ballColor2]);
  // --- review fix (blueprint) --- the Ball Size goes to the engine only when it changes: sent with every theme or gravity
  // change, it set every ball back to it (a grown ball, a Blueprint's orbs of every size)
  useEffect(() => {
    engineRef.current?.setConfig({ ballRadius: s.ballRadius });
  }, [s.ballRadius]);
  // Physics extras (drag, wind, spin, bounciness, breathing walls, rotating gravity) travel in the same config.
  useEffect(() => {
    engineRef.current?.setConfig(physicsExtrasOf(s));
  }, [s.airDrag, s.windX, s.windY, s.spinStrength, s.wallBounciness, s.breathingAmplitude, s.breathingSpeed, s.rotatingGravity]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ball interactions (bounce / merge / split / pass and the split limits) travel in the same config.
  useEffect(() => {
    engineRef.current?.setConfig(ballInteractionOf(s));
  }, [s.ballInteraction, s.splitMinRadius, s.maxBalls]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    engineRef.current?.setAccumulationTimerMax(1000 * s.accumulationTime);
  }, [s.accumulationTime]);
  useEffect(() => {
    engineRef.current?.setSpikesEnabled(s.spikesEnabled);
  }, [s.spikesEnabled]);
  useEffect(() => {
    engineRef.current?.setSpikeCount(s.spikeCount);
  }, [s.spikeCount]);
  // --- aimed-launch --- (round two A10a) the aimed first launch switched restarts an Accumulation run and drops a found seed (the
  // first ball leaves at the start)
  const accumulationAimRef = useRef(s.accumulationAim);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.accumulationMode.setAimedLaunch(s.accumulationAim);
    if (accumulationAimRef.current === s.accumulationAim) return;
    accumulationAimRef.current = s.accumulationAim;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "accumulation" && engine.getCurrentModeName() === "accumulation") {
      engine.initMode("accumulation");
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.accumulationAim]);
  // --- end aimed-launch ---
  useEffect(() => {
    engineRef.current?.setMultiplySpawnCount(s.multiplySpawnCount);
  }, [s.multiplySpawnCount]);
  // --- multiply-race --- the race switched restarts a Multiply run and drops a found seed (its start ball is aimed at the start)
  const multiplyRaceRef = useRef(s.multiplyRace);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMultiplyRace(s.multiplyRace);
    if (multiplyRaceRef.current === s.multiplyRace) return;
    multiplyRaceRef.current = s.multiplyRace;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "multiply" && engine.getCurrentModeName() === "multiply") {
      engine.initMode("multiply");
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.multiplyRace]);
  useEffect(() => {
    engineRef.current?.setWallBreakStyle(s.wallBreakStyle);
  }, [s.wallBreakStyle]);
  useEffect(() => {
    engineRef.current?.setBouncier(s.bouncierEnabled);
    engineRef.current?.setBounciness(s.bounciness); // --- uncap-all ---
  }, [s.bouncierEnabled, s.bounciness]);
  useEffect(() => {
    engineRef.current?.setCinematicEnabled(s.cinematicEnabled);
    // --- review fix (modes-rhythm) --- the director changes how a seed plays out: a found run's promise goes with the switch
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.cinematicEnabled]);
  useEffect(() => {
    engineRef.current?.setGrowRate(s.growRate);
  }, [s.growRate]);
  useEffect(() => {
    engineRef.current?.setGrowCenterDotEnabled(s.growCenterDot);
  }, [s.growCenterDot]);
  useEffect(() => {
    engineRef.current?.setGrowLinesEnabled(s.growLines);
  }, [s.growLines]);
  // --- loop-foundation --- Grow's fill and loop: a change of the law, the fill, the step, the start, the hold, the shrink or the
  // pitch restarts a Grow run and drops a found seed (the law and the start apply at the run's start); the look follows live
  const growFillKey = [s.growLaw, s.growOnFill, s.growStep, s.growStart, s.growHold, s.growShrink, s.growPitch].join("|");
  const growFillKeyRef = useRef(growFillKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGrowFillSettings(growFillSettingsOf(s));
    if (growFillKeyRef.current === growFillKey) return;
    growFillKeyRef.current = growFillKey;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "grow" && engine.getCurrentModeName() === "grow") {
      engine.initMode("grow");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [growFillKey]);
  const growLook = useMemo(() => (s.mode === "grow" ? growLookOf(s) : null), [s.mode, s.growHue, s.growRamp, s.growMarkers, s.growMarkerLife]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- bead-hoops --- Spinning Hoops: a change of the hoops, gravity, the spin, the return or the beads restarts its run and
  // drops a found seed (they apply at the run's start); the chime and the bed switches follow live
  const hoopsKey = [s.hpCount, s.hpRadiusMax, s.hpRadiusMin, s.hpGravity, s.hpOmegaStart, s.hpOmegaEnd, s.hpRamp, s.hpRampShape, s.hpHold, s.hpReturn, s.hpReturnSec, s.hpDamping, s.hpJitter].join("|");
  const hoopsKeyRef = useRef(hoopsKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setHoopsSettings(hoopsSettingsOf(s));
    if (hoopsKeyRef.current === hoopsKey) return;
    hoopsKeyRef.current = hoopsKey;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "hoops" && engine.getCurrentModeName() === "hoops") {
      engine.initMode("hoops");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoopsKey, s.hpTick, s.hpBed]);
  // --- end bead-hoops ---
  // The loop HUD's words – the settings' own, else the mode's (translated) – read by the canvas, the recorder and the fast export
  const hudLocale = useLocale();
  const loopHudWords = useMemo<LoopHudSpec | null>(() => {
    if (!s.loopHud) return null;
    // --- chaos-fan --- the fan's own words ("200 pendulums, a hair apart") and its grey state label instead of a counter
    if (s.mode === "doublePendulum" && s.dpFan) {
      const title = s.loopHudTitle || t("LoopHud.chaosFanTitle", { count: s.dpFanCount });
      const subtitle = s.loopHudSubtitle || t("LoopHud.chaosFanSubtitle");
      return { title, subtitle, counter: "", states: { forwards: t("LoopHud.chaosFanForwards"), backwards: t("LoopHud.chaosFanBackwards") }, light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
    }
    // --- end chaos-fan ---
    // --- colour-sort --- the rule as the title, "n / total sorted" under the rings and "mixing again" while the remix runs
    if (s.mode === "colourSort") {
      const words = COLOUR_SORT_HUD_KEYS[s.csRule];
      return { title: s.loopHudTitle || t(`ColourSort.${words.title}`), subtitle: s.loopHudSubtitle || t(`ColourSort.${words.subtitle}`), counter: colourSortCounterTemplate(String(t.raw("ColourSort.canvasSorted")), colourSortTotal({ csColours: s.csColours, csPerColour: s.csPerColour })), alt: t("ColourSort.canvasRemix"), light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
    }
    // --- end colour-sort ---
    // --- beat-machine --- the variant's words (the marble machine's or the staircase's: its two-line title on one line) and its note counter
    if (s.mode === "beatMachine") {
      const words = beatMachineHudKeys(s.bmVariant);
      return { title: s.loopHudTitle || t(words.title).replace(" / ", " "), subtitle: s.loopHudSubtitle || t(words.subtitle), counter: String(t.raw(words.counter)), light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
    }
    // --- end beat-machine ---
    // --- wave-tank --- "the double slit, in water" with its rule in grey, and the section's label ("2 gaps") in amber
    if (s.mode === "waveTank") {
      const words = waveTankHudKeys(s.wtSource);
      return { title: s.loopHudTitle || t(words.title), subtitle: s.loopHudSubtitle || t(words.subtitle), counter: String(t.raw(words.counter)), light: isLightColor(s.backgroundColors[0]), locale: hudLocale, customTitle: !!s.loopHudTitle /* --- wave-chapters --- (round two A8a, lane B's review g4-6: a visitor's own title stays full through the chapters) */ };
    }
    // --- end wave-tank ---
    // --- brick-rebuild --- the variant's words (the smash's, the gold capsules' or the kaleidoscope's "only N of these balls are
    // real") and the bricks' counter
    if (s.mode === "brickRebuild") {
      const words = brickRebuildHudKeys({ brSymmetry: s.brSymmetry, brCapsules: s.brCapsules, brSymmetryMode: s.brSymmetryMode });
      const values = brickRebuildHudValues({ brBalls: s.brBalls, brEvery: s.brEvery, brSplit: s.brSplit, brSymmetry: s.brSymmetry, brSymmetryMode: s.brSymmetryMode });
      return { title: s.loopHudTitle || t(words.title, values), subtitle: s.loopHudSubtitle || t(words.subtitle, values), counter: String(t.raw(words.counter)), light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
    }
    // --- end brick-rebuild ---
    // --- drawing-machine --- the machine's words: the harmonograph's ("three pendulums, one pen", in cream serif, no counter) or the
    // orbits' ("earth and venus draw a flower" with the bodies' names, the amber "year 8.0")
    if (s.mode === "drawingMachine") {
      const words = drawingMachineHudKeys(s.dmMachine);
      if (s.dmMachine === "orbits") {
        const title = s.loopHudTitle || dmOrbitsTitle(String(t.raw(words.title)), s.dmInner, s.dmOuter, (body) => t(`DrawingMachine.${DM_BODY_LABELS[body]}`));
        return { title, subtitle: s.loopHudSubtitle || t(words.subtitle), counter: dmYearTemplate(String(t.raw(words.counter))), light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
      }
      return { title: s.loopHudTitle || t(words.title), subtitle: s.loopHudSubtitle || t(words.subtitle), counter: "", light: isLightColor(s.backgroundColors[0]), locale: hudLocale, serif: true };
    }
    // --- end drawing-machine ---
    // --- perfect-fit --- the variant's words ("all 12 pentominoes" / "every piece fits"); the box's label and the lines cleared are
    // drawn under the box or the well by the mode itself, so the HUD has no counter
    if (s.mode === "perfectFit") {
      const words = perfectFitHudKeys(s.pfVariant);
      const rects = parseBoxes(s.pfBoxes).filter((b) => b.w * b.h === 60 && Math.min(b.w, b.h) >= 4).length;
      const subtitle = s.pfVariant === "tetris" ? t(words.subtitle, { count: perfectFitTetrisPieces({ pfWellW: s.pfWellW, pfSections: s.pfSections }) }) : rects === 3 ? t(words.subtitle) : t("PerfectFit.canvasSubtitlePentoCount", { count: rects });
      return { title: s.loopHudTitle || t(words.title), subtitle: s.loopHudSubtitle || subtitle, counter: "", light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
    }
    // --- end perfect-fit ---
    // --- funnel-spin --- the ring release's words ("why marbles speed up in a funnel", a two-line subtitle) and, with the lap
    // readout, the newest ring's lap ("lap 1.23 s")
    if (s.mode === "vortex" && s.vxRelease === "rings") {
      const counter = s.vxLapReadout ? String(t.raw("Vortex.canvasLapTime")).replace("[value]", "{lap}") : "";
      return { title: s.loopHudTitle || t("Vortex.canvasTitleFunnel"), subtitle: s.loopHudSubtitle || t("Vortex.canvasSubtitleFunnel"), counter, light: isLightColor(s.backgroundColors[0]), locale: hudLocale };
    }
    // --- end funnel-spin ---
    // --- land-claim-pyramid --- Land Claim's pyramid: "a pyramid, one block at a time", the rule under it, the blocks standing in grey
    if (s.mode === "landClaim" && s.lcLayout === "pyramid") {
      return { title: s.loopHudTitle || t("LandClaim.pyramidTitle"), subtitle: s.loopHudSubtitle || t("LandClaim.pyramidSubtitle"), counter: String(t.raw("LandClaim.pyramidCounter")), counterGrey: true, light: isLightColor(s.backgroundColors[0]), locale: hudLocale, topBand: s.lcHud ? LC_HUD_BAND : undefined /* --- low-findings-2 --- (Land Claim's own band on too: the title block under it) */ };
    }
    // --- end land-claim-pyramid ---
    const keys = loopHudModeText(s.mode, { prLayout: s.prLayout, prTempos: s.prTempos }); // --- low-findings-2 --- (the phase spiral's words on the phase spiral only)
    // (--- ellipse-foci --- a mode's words may live in its own namespace: `loopHudMessageKey()`)
    const title = s.loopHudTitle || (keys?.title ? t(loopHudMessageKey(keys.title)) : t(`Modes.${s.mode}.name`));
    const subtitle = s.loopHudSubtitle || (keys?.subtitle ? t(loopHudMessageKey(keys.subtitle)) : "");
    const counterKey = keys?.counterOne && s.mode === "hoops" && s.hpCount === 1 ? keys.counterOne : keys?.counter; // --- bead-hoops --- (one hoop: "the bead up")
    const counter = counterKey ? String(t.raw(loopHudMessageKey(counterKey))) : "";
    return { title, subtitle, counter, light: isLightColor(s.backgroundColors[0]), locale: hudLocale /* --- bead-hoops --- (the counter's decimals on the live canvas) */, topBand: s.mode === "landClaim" && s.lcHud ? LC_HUD_BAND : undefined /* --- low-findings-2 --- */, ringTimer: s.mode === "classic" && s.ringTimer ? { ring: String(t.raw("RingEscape.hudRing")), out: String(t.raw("RingEscape.hudOut")) } : undefined /* --- low-findings-2 --- (Ring Escape's time in the ring: the HUD's counter) */ };
  }, [s.loopHud, s.loopHudTitle, s.loopHudSubtitle, s.mode, s.backgroundColors, t, s.hpCount /* --- bead-hoops --- */, hudLocale, s.csRule, s.csColours, s.csPerColour /* --- colour-sort --- */, s.dpFan, s.dpFanCount /* --- chaos-fan --- */, s.bmVariant /* --- beat-machine --- */, s.vxRelease, s.vxLapReadout /* --- funnel-spin --- */, s.lcLayout /* --- land-claim-pyramid --- */, s.brSymmetry, s.brSymmetryMode, s.brCapsules, s.brBalls, s.brSplit, s.brEvery /* --- brick-rebuild --- */, s.pfVariant, s.pfBoxes, s.pfSections, s.pfWellW /* --- perfect-fit --- */, s.wtSource /* --- wave-tank --- */, s.dmMachine, s.dmInner, s.dmOuter /* --- drawing-machine --- */, s.prLayout, s.prTempos, s.lcHud, s.ringTimer /* --- low-findings-2 --- */]);
  // --- plate-redesign --- the house look's default hook: with no title typed, the head block says the mode's own hook (the
  // message `ClipHooks.<modeId>`; a mode without one shows none) and only a typed subtitle. The other looks keep the words
  // above (lib/loop/hud.ts `loopHudHouseWords()`).
  const loopHudSpec = useMemo<LoopHudSpec | null>(() => {
    if (!loopHudWords) return loopHudWords;
    const key = `ClipHooks.${s.mode}`;
    return { ...loopHudWords, house: { hook: t.has(key) ? t(key) : "", sub: s.loopHudSubtitle, title: s.loopHudTitle } };
  }, [loopHudWords, s.loopHudTitle, s.loopHudSubtitle, s.mode, t]);
  // The start look's question (`clipHook`): the same words for a run in the house look, without the loop HUD, whose counter and
  // lines stay off (null while the loop HUD is on: it says them itself).
  const houseHook = useMemo<HouseHookSpec | null>(() => {
    if (!s.clipHook || s.loopHud) return null;
    const key = `ClipHooks.${s.mode}`;
    return { hook: t.has(key) ? t(key) : "", sub: s.loopHudSubtitle, title: s.loopHudTitle, locale: hudLocale };
  }, [s.clipHook, s.loopHud, s.loopHudTitle, s.loopHudSubtitle, s.mode, t, hudLocale]);
  const loopHudRef = useRef({ spec: loopHudSpec, locale: hudLocale });
  loopHudRef.current = { spec: loopHudSpec, locale: hudLocale };
  /** The HUD of a frame of `engine`'s run (null without the HUD), for the recorder and the fast export. */
  const loopHudFrameOf = useCallback((engine: PhysicsEngine | null, opening?: string /* --- second-opening --- */) => {
    const { spec: own, locale } = loopHudRef.current;
    const spec = own && opening ? withOpeningLine(own, opening) : own;
    return spec && engine ? loopHudFrame(spec, loopHudCount(engine), locale) : null;
  }, []);
  // --- ring-escape --- Classic's Ring Escape look for the canvas: the rainbow by ring and the time-in-ring line's words (null elsewhere)
  const ringEscapeLook = useMemo<RingEscapeLook | null>(
    () => (s.mode === "classic" ? { rainbow: s.ringRainbow, timer: s.ringTimer, ringText: String(t.raw("RingEscape.hudRing")), outText: String(t.raw("RingEscape.hudOut")), locale: hudLocale, light: isLightColor(s.backgroundColors[0]), layout: s.gapLayout, spin: s.ringSpin } : null),
    [s.mode, s.ringRainbow, s.ringTimer, s.gapLayout, s.ringSpin, s.backgroundColors, t, hudLocale],
  );
  // The loop families' clip slots (the owner's own clips, decoded in this session and kept on the device)
  const [loopClipViews, setLoopClipViews] = useState<LoopClipView[]>([]);
  const [loopClipFailed, setLoopClipFailed] = useState<LoopClipSlotId | null>(null);
  const refreshLoopClips = useCallback(() => {
    const slots = audioRef.current?.getLoopClips();
    setLoopClipViews(slots ? slots.entries().map(([slot, clip]) => ({ slot, name: clip.name, gainDb: clip.options.gainDb })) : []);
  }, []);
  const loopClipsPanel = useMemo<LoopClipsPanelProps>(
    () => ({
      clips: loopClipViews,
      failed: loopClipFailed,
      onLoad: (slot, file) => {
        const audio = audioRef.current;
        if (!audio) return;
        void file
          .arrayBuffer()
          .then((data) => audio.decodeAudio(data))
          .then((buffer) => {
            audio.getLoopClips().set(slot, buffer, file.name);
            setLoopClipFailed(null);
            refreshLoopClips();
          })
          .catch(() => setLoopClipFailed(slot));
      },
      onClear: (slot) => {
        audioRef.current?.getLoopClips().clear(slot);
        refreshLoopClips();
      },
      onGain: (slot, gainDb) => {
        audioRef.current?.getLoopClips().setOptions(slot, { gainDb });
        refreshLoopClips();
      },
    }),
    [loopClipViews, loopClipFailed, refreshLoopClips],
  );
  // The whole-loop cut of a recording in progress (null: none) and when its clip started (performance.now())
  const wholeLoopCutRef = useRef<WholeLoopCut | null>(null);
  const loopRecordStartRef = useRef(0);
  // --- end loop-foundation ---
  useEffect(() => {
    engineRef.current?.setLinesCenterDotEnabled(s.linesCenterDot);
  }, [s.linesCenterDot]);
  // --- string-art --- Strings to Finish restarts a Lines run (its goal is set at the start); --- paint-full --- Guide to the Gaps
  // follows live (from the next rebound on)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLinesStrings(s.lnStrings);
    if (s.mode === "lines" && engine.getCurrentModeName() === "lines") {
      engine.setSeed(null);
      engine.initLines();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lnStrings]);
  useEffect(() => {
    engineRef.current?.setPaintGuide(s.paintGuide);
  }, [s.paintGuide]);
  // --- portal-options --- (D3 review) a new Portals or Uses restarts a Portal run (the pairs are laid out at the start)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPortalCount(s.ptCount);
    engine.setPortalUses(s.ptUses);
    if (s.mode === "portal" && engine.getCurrentModeName() === "portal") {
      engine.setSeed(null);
      engine.initPortal();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ptCount, s.ptUses]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setCountdownTotal(s.targetCount);
    engine.setCountdownRandomOrder(s.countdownRandom);
    if (s.mode === "target" && engine.getCurrentModeName() === "target") {
      engine.initCountdown();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.targetCount, s.countdownRandom]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setColorMatchColorCount(s.colorMatchColorCount);
    engine.setColorMatchSegmentCount(s.colorMatchSegments); // --- colour-match-segments --- (a new count restarts the ring, like the colours do)
    if (s.mode === "colorMatch" && engine.getCurrentModeName() === "colorMatch") {
      engine.initColorMatch();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.colorMatchColorCount, s.colorMatchSegments]);
  // --- shatter-demolition --- Shatter: new hits or segments build the rings anew (like Color Match's segments)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setShatterSegmentsPerWall(s.shatterSegments);
    engine.setShatterHpPerSegment(s.shatterHits);
    engine.setShatterEvenBricks(s.shatterEvenBricks); // --- shatter-even-bricks ---
    if (s.mode === "shatter" && engine.getCurrentModeName() === "shatter") {
      engine.initShatter();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.shatterHits, s.shatterSegments, s.shatterEvenBricks]);
  // Ball Drop: a change of the board (ball count, spreads, rows, release interval, rain) restarts it, like Target does.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setDropSettings(dropSettingsOf(s));
    if (s.mode === "drop" && engine.getCurrentModeName() === "drop") {
      engine.initDrop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.dropBallCount, s.dropSizeVariation, s.dropGravityVariation, s.dropRows, s.dropSpawnInterval, s.dropLoop]);
  // Bouncing Shapes: a change of the box (shapes, aspect, gravity, countdown, growth, speed ratio) restarts it too.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBoxSettings(boxSettingsOf(s));
    if (s.mode === "box" && engine.getCurrentModeName() === "box") {
      engine.initBox();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.boxShapeCount, s.boxShape, s.boxAspect, s.boxGravity, s.boxCountdown, s.boxGrowPerHit, s.boxSpeedRatio]);
  // Pendulum Wave: a change of the rig (count, tuning, layout, sound, cycles) restarts it too, so the row starts in line.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPendulumSettings(pendulumSettingsOf(s));
    if (s.mode === "pendulum" && engine.getCurrentModeName() === "pendulum") {
      engine.initPendulum();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.pwCount, s.pwBaseOscillations, s.pwCycleSeconds, s.pwAmplitude, s.pwLayout, s.pwPolygon, s.pwPhasing, s.pwSoundOn, s.pwPitchDirection, s.pwWaveChord, s.pwCycles]);
  // The trails only change the drawing: they follow at once and the run goes on.
  useEffect(() => {
    engineRef.current?.setPendulumSettings({ trails: s.pwTrails });
  }, [s.pwTrails]);
  // --- jdm-polyrhythm --- Metronomes & Polyrhythms: a change of the tempos (voices, series, ratio list, cycle, BPMs) or of the
  // cycles restarts the run with a fresh seed, so every voice starts in phase; a custom list only counts once it parses differently.
  const polyCustomKey = parseCustomRatios(s.prCustom).join(",");
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPolyrhythmSettings(polyrhythmSettingsOf(s));
    if (s.mode === "polyrhythm" && engine.getCurrentModeName() === "polyrhythm") {
      engine.setSeed(null);
      engine.initPolyrhythm();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.prCount, s.prTempos, polyCustomKey, s.prCycleSeconds, s.prBaseBpm, s.prBpmStep, s.prCycles]);
  // The layout, arc style, polygons, accents, pitch mapping and numbers apply live: positions follow the clock, the rhythm carries on.
  useEffect(() => {
    engineRef.current?.setPolyrhythmSettings(polyrhythmSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.prLayout, s.prArcStyle, s.prPolygon, s.prAccentEvery, s.prPitchBy, s.prNumbers, s.prCustom]);
  // --- phase-spiral --- the arms, the in-line meter, the comet tails, the loop sounds and the palette apply live too (a new dot
  // count builds the dots again on the next step; positions follow the clock, so the rhythm carries on)
  useEffect(() => {
    engineRef.current?.setPolyrhythmSettings(polyrhythmSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.prArms, s.prAlignMeter, s.prTrail, s.prLoopSound, s.prPalette, s.loopHud /* --- low-findings-2 --- (the meter in the HUD: the rings keep the field) */]);
  // --- end jdm-polyrhythm ---
  // --- jdm-collisions --- Collision Playground: a change of the playground (count, sizes, container, physics, variants) restarts it.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setCollideSettings(collideSettingsOf(s));
    if (s.mode === "collide" && engine.getCurrentModeName() === "collide") {
      engine.initCollide();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.cpCount, s.cpSizeSpread, s.cpContainer, s.cpGravity, s.cpRestitution, s.cpSquishy, s.cpSyncStart, s.cpAntiCollisionAt, s.cpRing, s.cpRingCount /* --- unlimited-sizes --- */, s.cpPourAt, s.cpPulse /* --- collide-pour --- */]);
  // Any Collision Playground change invalidates a found seed too (the finder hides itself for this endless mode, but a seed may be pinned).
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.cpCount, s.cpSizeSpread, s.cpContainer, s.cpGravity, s.cpRestitution, s.cpSyncStart, s.cpAntiCollisionAt, s.cpRing, s.cpRingCount /* --- unlimited-sizes --- */, s.cpPourAt /* --- collide-pour --- */]);
  // --- gerald-glass --- Glass Smash: a change of the shaft (rows, hit points, stages, sliding panes, holes, gates) restarts it.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGlassSettings(glassSettingsOf(s));
    if (s.mode === "glass" && engine.getCurrentModeName() === "glass") {
      engine.initGlass();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.glassRows, s.glassHp, s.glassStages, s.glassMoving, s.glassHoles, s.glassGates, s.glassLead]);
  // A Glass Smash change invalidates a found seed too (--- glass-real --- but not the camera: the run is the same).
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.glassRows, s.glassHp, s.glassStages, s.glassMoving, s.glassHoles, s.glassGates]);
  // --- end gerald-glass ---
  // --- gerald-multipliers --- pickups, cap and smash threshold travel in the physics config (like the physics extras);
  // a change of the multipliers board restarts it, the count target only matters to the finder.
  useEffect(() => {
    engineRef.current?.setConfig(multiplierConfigOf(s));
  }, [s.mpUnlimited, s.mpCap, s.wallSmashThreshold, s.multiplierPickups, s.pickupRate, s.pickupTypes, s.pickupLifetime]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMultipliersSettings(multipliersSettingsOf(s));
    if (s.mode === "multipliers" && engine.getCurrentModeName() === "multipliers") {
      engine.initMultipliers();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.mpRows, s.mpGateMix, s.mpStartBalls, s.mpMaxBalls]);
  useEffect(() => {
    engineRef.current?.setMultipliersSettings({ target: s.mpTarget });
  }, [s.mpTarget]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.mpUnlimited, s.mpCap, s.wallSmashThreshold, s.multiplierPickups, s.pickupRate, s.pickupTypes, s.pickupLifetime, s.mpRows, s.mpGateMix, s.mpStartBalls, s.mpMaxBalls]);
  // The ball's name for the "N Gerald made it home" banner (read by the canvas labels).
  const ballNameRef = useRef(s.ballName);
  ballNameRef.current = s.ballName;
  // --- end gerald-multipliers ---
  // --- jdm-double-pendulum --- Double Pendulum: a change of the rig (pendulums, rods, lengths, masses, gravity, start, damping,
  // sparring) restarts it and invalidates a found seed; the trail, the strings, their tuning (the Sound section's scale and
  // root) and the end (endless, the clip length) apply live – they change what is drawn and heard, not the swing.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setDoublePendulumSettings(doublePendulumSettingsOf(s));
    if (s.mode === "doublePendulum" && engine.getCurrentModeName() === "doublePendulum") {
      engine.initDoublePendulum();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.dpCount, s.dpSegments, s.dpLength1, s.dpLength2, s.dpLength3, s.dpMass1, s.dpMass2, s.dpMass3, s.dpGravity, s.dpAngle1, s.dpAngle2, s.dpAngle3, s.dpRandomStart, s.dpDamping, s.dpSpar]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.dpCount, s.dpSegments, s.dpLength1, s.dpLength2, s.dpLength3, s.dpMass1, s.dpMass2, s.dpMass3, s.dpGravity, s.dpAngle1, s.dpAngle2, s.dpAngle3, s.dpRandomStart, s.dpDamping, s.dpSpar]);
  useEffect(() => {
    engineRef.current?.setDoublePendulumSettings(doublePendulumSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.dpTrailSeconds, s.dpStrings, s.dpStringLayout, s.dpOctaves, s.dpEndless, s.recordingDuration, s.scale, s.rootNote]);
  // --- end jdm-double-pendulum ---
  // --- chaos-fan --- the chaos fan (its pendulums, start spread, palindrome, forward run and split measure) restarts a Double
  // Pendulum run and drops a found seed (they apply at the run's start, the split decides the finder's outcome); the colours
  // follow live
  const chaosFanKey = [s.dpFan, s.dpFanCount, s.dpSpreadDeg, s.dpPalindrome, s.dpForwardSec, s.dpDivergePx].join("|");
  const chaosFanKeyRef = useRef(chaosFanKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setDoublePendulumSettings(doublePendulumSettingsOf(s));
    if (chaosFanKeyRef.current === chaosFanKey) return;
    chaosFanKeyRef.current = chaosFanKey;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "doublePendulum" && engine.getCurrentModeName() === "doublePendulum") {
      engine.initDoublePendulum();
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaosFanKey, s.dpColourBy]);
  // --- end chaos-fan ---
  // --- obstacle-editor --- the creator's obstacles and the bumper boost travel in the physics config (so the seed finder copies
  // them with it); a new layout invalidates a found seed. A drag on the canvas shows live through the engine and lands here on release.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig(obstacleConfigOf(s));
    engine.setSeed(null);
    // The found seed is gone with the old layout, so its promise goes too: the ready bar and the finder panel stop quoting
    // its duration. (This runs only when the layout or the boost really changed – the finder touches neither.)
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.obstacles, s.bumperBoost]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- end obstacle-editor ---
  // --- gerald-exit-splat --- the exit behaviour and the splat barrier travel in the physics config (the seed finder, the fast
  // export, the arenas and the bot copy it); a change drops a found seed and its promise, like a new obstacle layout
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig(exitSplatConfigOf(s));
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.exitBehavior, s.exitJumpSeconds, s.exitSense, s.exitFleeSpeed, s.splatBarrier, s.splatSize, s.splatMax]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- end gerald-exit-splat ---
  // --- ring-escape --- Classic's gap layout, spiral step and spin travel in the physics config (the finder, the fast export, the
  // arenas and the bot copy it): a change lays the rings out anew and drops a found seed with its promise; the ring sounds only
  // change what the bounces play
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const { gapLayout, gapSpiralStep, ringSpin } = ringEscapeConfigOf(s);
    if (engine.config.gapLayout === gapLayout && engine.config.gapSpiralStep === gapSpiralStep && engine.config.ringSpin === ringSpin) return;
    engine.setConfig({ gapLayout, gapSpiralStep, ringSpin });
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.gapLayout, s.gapSpiralStep, s.ringSpin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    engineRef.current?.setConfig({ ringSound: s.ringSound });
  }, [s.ringSound]);
  // --- end ring-escape ---
  // --- timeline --- the keyframes travel in the physics config: the engine plays them on the simulation clock and the seed finder
  // copies them (the rotation speed's only while the rotation is on). New keyframes drop a found seed with its promise, like a new
  // obstacle layout. The live values of the automated settings are published for the panel (sliders, Timeline section).
  const timelineSignature = serializeKeyframes(engineTimelineOf(s));
  const engineKeyframes = useMemo(() => engineTimelineOf(s), [timelineSignature]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig({ timeline: engineKeyframes });
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [engineKeyframes]);
  const readTimelineTime = useCallback(() => (engineRef.current?.getElapsedMs() ?? 0) / 1000, []);
  const getTimelineEngine = useCallback(() => engineRef.current, []);
  useTimelineLivePublisher(engineKeyframes, readTimelineTime);
  // --- end timeline ---
  // --- jdm-illusions --- Circle Illusion: a change of the type, the counts, the picture, the speed or the cycles restarts it with
  // a fresh seed (so the figure starts in line); the tracks and the reveal only change the drawing and follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setIllusionSettings(illusionSettingsOf(s));
    if (s.mode === "illusion" && engine.getCurrentModeName() === "illusion") {
      engine.setSeed(null);
      engine.initIllusion();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ilType, s.ilBalls, s.ilRings, s.ilDepth, s.ilPainters, s.ilPattern, s.ilSpeed, s.ilCycles, s.ilStage /* --- illusion-stage --- */]);
  useEffect(() => {
    engineRef.current?.setIllusionSettings({ tracks: s.ilTracks, reveal: s.ilReveal });
  }, [s.ilTracks, s.ilReveal]);
  // The nested circles and the painters take their size at the start: a Ball Size change restarts those two types.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || s.mode !== "illusion" || engine.getCurrentModeName() !== "illusion" || (s.ilType !== "nested" && s.ilType !== "whitespace")) return;
    engine.setSeed(null);
    engine.initIllusion();
    setFinished(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ballRadius]);
  const illusionRevealAtRef = useRef<number | null>(null);
  // --- end jdm-illusions ---
  // --- odd-string-battle --- String Battle: a change of the fight (balls, lives, threads, rule, clip limit, finale speed) restarts
  // it and drops a found seed; the style, the wobble, the badge and the HUD only change the drawing and follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStringBattleSettings(stringBattleSettingsOf(s));
    if (s.mode === "stringBattle" && engine.getCurrentModeName() === "stringBattle") {
      engine.initStringBattle();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.sbBalls, s.sbLives, s.sbMaxStrings, s.sbRule, s.sbDuration, s.sbFinaleSpeed]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.sbBalls, s.sbLives, s.sbMaxStrings, s.sbRule, s.sbDuration, s.sbFinaleSpeed]);
  useEffect(() => {
    engineRef.current?.setStringBattleSettings({ style: s.sbStyle, wobble: s.sbWobble, badge: s.sbBadge, hud: s.sbHud });
  }, [s.sbStyle, s.sbWobble, s.sbBadge, s.sbHud]);
  const battleFinishAtRef = useRef<number | null>(null);
  // --- string-circle --- the circle style plays a battle of its own: switching into or out of it, or a change of its arena, its
  // strings a second or its strings per life, restarts the battle and drops a found seed; the title line follows live
  const sbCircle = s.sbStyle === "circle";
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStringBattleSettings(stringBattleSettingsOf(s));
    if (s.mode === "stringBattle" && engine.getCurrentModeName() === "stringBattle") {
      engine.initStringBattle();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sbCircle, s.sbArena, s.sbRate, s.sbCut]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [sbCircle, s.sbArena, s.sbRate, s.sbCut]);
  useEffect(() => {
    engineRef.current?.setStringBattleSettings({ title: s.sbTitle });
  }, [s.sbTitle]);
  // --- end string-circle ---
  // --- string-battle-alive --- a change of the life rule or of the duel's switch is a rule of the fight: it restarts the battle
  // and drops a found seed
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStringBattleSettings(stringBattleSettingsOf(s));
    if (s.mode === "stringBattle" && engine.getCurrentModeName() === "stringBattle") {
      engine.initStringBattle();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.sbLife, s.sbDuel]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.sbLife, s.sbDuel]);
  // --- end string-battle-alive ---
  // --- steady-verdict --- (round two A10b) the steady verdict is a rule of the fight: switching it restarts the battle (its
  // average starts with the battle) and drops a found seed (a clip-limit battle may crown another flag; round two Z1c: or, in
  // the web and neon styles, another ball)
  const sbSteadyRef = useRef(s.sbSteady);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStringBattleSettings({ steady: s.sbSteady });
    if (sbSteadyRef.current === s.sbSteady) return;
    sbSteadyRef.current = s.sbSteady;
    if (!(s.sbDuration > 0)) return; // (A-g7 review) without a Clip Limit it plays nothing: the battle and a found seed stay
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "stringBattle" && engine.getCurrentModeName() === "stringBattle") {
      engine.initStringBattle();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.sbSteady]);
  // --- end steady-verdict ---
  // --- end odd-string-battle ---
  // --- odd-maze --- Maze: a new maze or race (columns, balls, brain, hand, clip limit) restarts the run and drops a found seed;
  // the pull and the speed follow live (and drop the seed: they change the run); the trail, fog, colours, badge and HUD follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMazeSettings(mazeSettingsOf(s));
    if (s.mode === "maze" && engine.getCurrentModeName() === "maze") {
      engine.initMaze();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.mzCols, s.mzBalls, s.mzBrain, s.mzHand, s.mzDuration, s.mzFirstOut /* --- finales-in-clip --- */]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.mzCols, s.mzBalls, s.mzBrain, s.mzHand, s.mzDuration, s.mzFirstOut /* --- finales-in-clip --- */, s.mzGravity, s.mzSpeed]);
  useEffect(() => {
    engineRef.current?.setMazeSettings({ gravity: s.mzGravity, speed: s.mzSpeed, trail: s.mzTrail, trailColor: s.mzTrailColor, trailOwn: s.mzTrailOwn, fog: s.mzFog, wallColor: s.mzWallColor, badge: s.mzBadge, hud: s.mzHud });
  }, [s.mzGravity, s.mzSpeed, s.mzTrail, s.mzTrailColor, s.mzTrailOwn, s.mzFog, s.mzWallColor, s.mzBadge, s.mzHud]);
  // --- end odd-maze ---
  // --- odd-power-layers --- Power Layers: a change of the stack or the flight (layers, sequence, drift, bounce speed – and the
  // Gravity, which shapes the arcs) restarts the run and drops a found seed; the badge, the pills and the Sound section's
  // scale and root (the notes of the levels) follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPowerLayersSettings(powerLayersSettingsOf(s));
    if (s.mode === "powerLayers" && engine.getCurrentModeName() === "powerLayers") {
      engine.initPowerLayers();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.plLayers, s.plSequence, s.plDrift, s.plSpeed, s.gravity]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.plLayers, s.plSequence, s.plDrift, s.plSpeed]);
  useEffect(() => {
    engineRef.current?.setPowerLayersSettings(powerLayersSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.plBadge, s.plPills, s.scale, s.rootNote]);
  // --- end odd-power-layers ---
  // --- jdm-race --- Square Racing Grand Prix: a new track (racers, length, laps, obstacle mix) or favourite restarts the race and
  // drops a found seed; the camera and the shape follow live; the cup only lengthens the run (the cup table), so it drops the seed.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setRaceSettings(raceSettingsOf(s));
    if (s.mode === "race" && engine.getCurrentModeName() === "race") {
      engine.initRace();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rcRacers, s.rcTrackLength, s.rcLaps, s.rcFeature, s.rcWinner]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.rcRacers, s.rcTrackLength, s.rcLaps, s.rcFeature, s.rcWinner, s.rcCup]);
  useEffect(() => {
    engineRef.current?.setRaceSettings({ camera: s.rcCamera, shape: s.rcShape, cup: s.rcCup });
  }, [s.rcCamera, s.rcShape, s.rcCup]);
  // The track is laid out for the racers' size: a Ball Size change restarts the race.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || s.mode !== "race" || engine.getCurrentModeName() !== "race") return;
    engine.initRace();
    setFinished(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ballRadius]);
  // The cup: a race that reached its podium is scored once (its run key) into the table kept in this browser.
  const raceCup = useRaceCup();
  useEffect(() => {
    if (!isStarted || s.mode !== "race" || !s.rcCup) return;
    const id = setInterval(() => {
      const engine = engineRef.current;
      if (!engine || !engine.isRaceMode()) return;
      const view = engine.getRaceView();
      // A race nobody finished scores nothing and is not counted (a safeguard: the time limit's backstop places the racers).
      if ((view.phase === "podium" || view.phase === "cup" || view.phase === "done") && view.finishOrder.length > 0) raceCupStore.addRace(raceResultOf(view), runKey(RACE_RUN_PREFIX, view));
    }, 200);
    return () => clearInterval(id);
  }, [isStarted, s.mode, s.rcCup]);
  // --- end jdm-race ---
  // --- jdm-arena-games --- Battle Royale / Capture the Flag: a change of the game (squares, hit points, damage, arena, zone,
  // power-ups, team size, score to win, the director's nudge) restarts it and drops a found seed; the clip length is capture
  // the flag's time limit and follows live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBattleSettings(battleSettingsOf(s));
    engine.setCtfSettings(ctfSettingsOf(s));
    if (isArenaGameMode(s.mode) && engine.getCurrentModeName() === s.mode) {
      engine.initMode(s.mode);
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.btCount, s.btHp, s.btDamage, s.btArena, s.btShrink, s.btPowerUps, s.ctfPerTeam, s.ctfScoreToWin, s.arenaNudge]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.btCount, s.btHp, s.btDamage, s.btArena, s.btShrink, s.btPowerUps, s.ctfPerTeam, s.ctfScoreToWin, s.arenaNudge]);
  useEffect(() => {
    engineRef.current?.setCtfSettings({ clipSeconds: s.recordingDuration });
  }, [s.recordingDuration]);
  const arenaWinAtRef = useRef<number | null>(null);
  // --- end jdm-arena-games ---
  // --- odd-territory --- Territory: a change of the fight (board, teams, balls, powers, interval, reach, countdown, pegs) restarts
  // it and drops a found seed; the badge and the HUD only change the drawing and follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setTerritorySettings(territorySettingsOf(s));
    if (s.mode === "territory" && engine.getCurrentModeName() === "territory") {
      engine.initTerritory();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.tyCols, s.tyTeams, s.tyBallsPerTeam, s.tyPowers, s.tyPowerEvery, s.tyRadius, s.tyDuration, s.tyPegs]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.tyCols, s.tyTeams, s.tyBallsPerTeam, s.tyPowers, s.tyPowerEvery, s.tyRadius, s.tyDuration, s.tyPegs]);
  useEffect(() => {
    engineRef.current?.setTerritorySettings({ badge: s.tyBadge, hud: s.tyHud });
  }, [s.tyBadge, s.tyHud]);
  const territoryFinishAtRef = useRef<number | null>(null);
  // --- end odd-territory ---
  // --- land-claim --- Land Claim: a change of the battle (columns, rows, arena, competitors, balls, rule, spawn period,
  // duration) restarts it and drops a found seed; the title and the HUD only change the drawing and follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLandClaimSettings(landClaimSettingsOf(s));
    if (s.mode === "landClaim" && engine.getCurrentModeName() === "landClaim") {
      engine.initMode("landClaim");
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lcCols, s.lcRows, s.lcArena, s.lcTeams, s.lcBalls, s.lcRule, s.lcEvery, s.lcDuration]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.lcCols, s.lcRows, s.lcArena, s.lcTeams, s.lcBalls, s.lcRule, s.lcEvery, s.lcDuration]);
  useEffect(() => {
    engineRef.current?.setLandClaimSettings({ title: s.lcTitle, hud: s.lcHud });
  }, [s.lcTitle, s.lcHud]);
  const landClaimFinishAtRef = useRef<number | null>(null);
  // --- end land-claim ---
  // --- land-claim-pyramid --- a change of the pyramid (the layout, its size, steps and blocks, the loop and its rebuild) restarts
  // the run and drops a found seed, like the wall's numbers above
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLandClaimSettings(landClaimSettingsOf(s));
    if (s.mode === "landClaim" && engine.getCurrentModeName() === "landClaim") {
      engine.initMode("landClaim");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lcLayout, s.lcPyramidSize, s.lcSteps, s.lcBlocks, s.lcRebuild, s.lcRebuildSec]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.lcLayout, s.lcPyramidSize, s.lcSteps, s.lcBlocks, s.lcRebuild, s.lcRebuildSec]);
  // --- end land-claim-pyramid ---
  // --- chord-stars --- Chord Stars: a change of the run (balls, stars, drawing time, hold, fade, spread) restarts it and drops a
  // found star set; the look (line width, inner circles, colours) and the sound (voice, chord) follow live. A found star set
  // moves the key itself before it updates the settings (runFinder), so its own change keeps the result on the page.
  const starChordsKey = [s.scBalls, s.scStars, s.scCycle, s.scHold, s.scFade, s.scSpread].join("|");
  const starChordsKeyRef = useRef(starChordsKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStarChordsSettings(starChordsSettingsOf(s));
    if (starChordsKeyRef.current === starChordsKey) return;
    starChordsKeyRef.current = starChordsKey;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "starChords" && engine.getCurrentModeName() === "starChords") {
      engine.initMode("starChords");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [starChordsKey, s.scLineWidth, s.scEnvelope, s.scPalette, s.scVoice, s.scChord]);
  // --- end chord-stars ---
  // --- ellipse-foci --- Focus Shot: a change of the volley, the pool or the timing (EF_RESTART_FIELDS) restarts the run and
  // drops a found result (the seed only colours the run, so it is kept); the look, the groove bed and the pass counter follow
  // live. A found run moves the key itself before it updates the settings (runFinder), so its own change keeps the result.
  const efRunKey = EF_RESTART_FIELDS.map((key) => String(s[key])).join("|");
  const efRunKeyRef = useRef(efRunKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setEllipseFociSettings(ellipseFociSettingsOf(s));
    if (efRunKeyRef.current === efRunKey) return;
    efRunKeyRef.current = efRunKey;
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "ellipseFoci" && engine.getCurrentModeName() === "ellipseFoci") {
      engine.initMode("ellipseFoci");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [efRunKey, s.efSkin, s.efTrail, s.efPaths, s.efBed, s.efCounter]);
  // The groove bed holds its pad: it stops while the run is paused (or over, or another mode runs) and comes back with the
  // run's chord when it resumes (a run from its start sends its first chord itself)
  const efBedLive = s.mode === "ellipseFoci" && isStarted && !isPaused && !finished;
  const efBedLiveRef = useRef(false);
  useEffect(() => {
    const was = efBedLiveRef.current;
    efBedLiveRef.current = efBedLive;
    const engine = engineRef.current;
    if (efBedLive && !was && engine && engine.getElapsedMs() > 0) engine.refreshEllipseFociBed();
    else if (!efBedLive && was) audioRef.current?.resetLoop();
  }, [efBedLive]);
  // --- end ellipse-foci ---
  // --- beat-machine --- Beat Machines: a change of the machine, the tempo or the phrase (BM_RESTART_FIELDS), of the Sound section's
  // scale or root, or of the loaded melody while it is the source, re-plans and restarts the run and drops a found result; the
  // note counter follows live. --- review fix (beat-machine) --- Only while Beat Machines is the mode: the scale, the root and
  // the loaded melody are every mode's, so in another mode a change of them only moves the remembered key (a found Classic
  // seed keeps its "Found:" line), and a later switch to Beat Machines plans the run with them (the mode's init) without a
  // second restart here.
  const bmRunKey = [...BM_RESTART_FIELDS.map((key) => String(s[key])), s.scale, s.rootNote, s.bmSource === "melody" ? `${customSoundId}:${customSoundNoteCount}` : ""].join("|");
  const bmRunKeyRef = useRef(bmRunKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBeatMachineSettings(beatMachineSettingsOf(s, audioRef.current?.getCustomNotes() ?? []));
    if (bmRunKeyRef.current === bmRunKey) return;
    bmRunKeyRef.current = bmRunKey;
    if (s.mode !== "beatMachine") return;
    setSearchResult((r) => (r?.found ? null : r));
    if (engine.getCurrentModeName() === "beatMachine") {
      engine.initMode("beatMachine");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bmRunKey, s.bmCounter]);
  // --- end beat-machine ---
  // --- wave-tank --- Wave Tank: a change of the water (WT_RESTART_FIELDS: the model, the source, the sections, the gaps, the
  // wave, the grid) rebuilds and restarts the run; the bells, the scan, the ridges, the tilt, the bass and the label follow live.
  // The section root holds a note: it stops while the run is paused (or over, or another mode runs) and is sent again when it resumes.
  const wtRunKey = WT_RESTART_FIELDS.map((key) => String(s[key])).join("|");
  const wtRunKeyRef = useRef(wtRunKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setWaveTankSettings(waveTankSettingsOf(s));
    if (wtRunKeyRef.current === wtRunKey) return;
    wtRunKeyRef.current = wtRunKey;
    if (s.mode !== "waveTank") return;
    if (engine.getCurrentModeName() === "waveTank") {
      engine.initMode("waveTank");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wtRunKey, s.wtBells, s.wtScanRate, s.wtRidges, s.wtTilt, s.wtBass, s.wtLabel]);
  const wtRootLive = s.mode === "waveTank" && isStarted && !isPaused && !finished;
  const wtRootLiveRef = useRef(false);
  useEffect(() => {
    const was = wtRootLiveRef.current;
    wtRootLiveRef.current = wtRootLive;
    const engine = engineRef.current;
    if (wtRootLive && !was && engine && engine.getElapsedMs() > 0) engine.refreshWaveTankRoot();
    else if (!wtRootLive && was) audioRef.current?.resetLoop();
  }, [wtRootLive]);
  // --- end wave-tank ---
  // --- brick-rebuild --- Brick Smash: a change of what the physics reads (BRICK_REBUILD_RESTART_FIELDS) or of the tempo (the
  // groove's bar lines) restarts the run and drops a found seed – only while Brick Smash is the mode; the picture, its text, the
  // rebuild's order and the outline follow live. An uploaded picture (the panel's store) is turned into bricks for the run's grid
  // and handed to the engine (the fast export and the batch render take it at their init).
  const brRunKey = [...BRICK_REBUILD_RESTART_FIELDS.map((key) => String(s[key])), s.bpm].join("|");
  const brRunKeyRef = useRef(brRunKey);
  const [brickUpload, setBrickUpload] = useState<BrickUpload | null>(() => brickUploadStore.get());
  useEffect(() => brickUploadStore.subscribe(setBrickUpload), []);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const field = brickField(engine.config.width, engine.config.height, brickRebuildSettingsOf(s));
    const picture = brickUpload ? rasteriseBrickPicture(brickUpload, field) : null;
    brickPictureRef.current = picture;
    engine.setBrickRebuildPicture(picture);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brickUpload, s.brCols, s.brRows, s.brWall, s.brSymmetry, s.brHole]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBrickRebuildSettings(brickRebuildSettingsOf(s));
    if (brRunKeyRef.current === brRunKey) return;
    brRunKeyRef.current = brRunKey;
    if (s.mode !== "brickRebuild") return;
    setSearchResult((r) => (r?.found ? null : r));
    if (engine.getCurrentModeName() === "brickRebuild") {
      engine.initMode("brickRebuild");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brRunKey, s.brPicture, s.brText, s.brOrder, s.brOutline]);
  // --- end brick-rebuild ---
  // --- drawing-machine --- Drawing Machines: a change of the machine or of a number of its pendulums, orbits or timing
  // (DM_RESTART_FIELDS) restarts the run and starts its sounds over; the ink, the pentagram and the sound follow live. The held
  // voices (the harmonograph's drone, the orbits' groove bed) stop while the run is paused (or over, or another mode runs) and
  // come back where the run is when it resumes (a run from its start sends them itself).
  const dmRunKey = DM_RESTART_FIELDS.map((key) => String(s[key])).join("|");
  const dmRunKeyRef = useRef(dmRunKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setDrawingMachineSettings(drawingMachineSettingsOf(s));
    if (dmRunKeyRef.current === dmRunKey) return;
    dmRunKeyRef.current = dmRunKey;
    if (s.mode === "drawingMachine" && engine.getCurrentModeName() === "drawingMachine") {
      engine.initMode("drawingMachine");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dmRunKey, s.dmInk, s.dmPentagram, s.dmSound]);
  const dmSoundLive = s.mode === "drawingMachine" && isStarted && !isPaused && !finished;
  const dmSoundLiveRef = useRef(false);
  useEffect(() => {
    const was = dmSoundLiveRef.current;
    dmSoundLiveRef.current = dmSoundLive;
    const engine = engineRef.current;
    if (dmSoundLive && !was && engine && engine.getElapsedMs() > 0) engine.refreshDrawingMachineSound();
    else if (!dmSoundLive && was) audioRef.current?.resetLoop();
  }, [dmSoundLive]);
  // --- end drawing-machine ---
  // --- perfect-fit --- Perfect Fit: a change of the puzzles, the timing or the solution seed (PF_RESTART_FIELDS) – or of the Sound
  // section's tempo while the landings follow the beat – re-plans and restarts the run and drops a found result (only while
  // Perfect Fit is the mode: in another one a change only moves the remembered key, and a later switch plans with it).
  const pfRunKey = [...PF_RESTART_FIELDS.map((key) => String(s[key])), s.pfBeat ? s.bpm : ""].join("|");
  const pfRunKeyRef = useRef(pfRunKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPerfectFitSettings(perfectFitSettingsOf(s));
    if (pfRunKeyRef.current === pfRunKey) return;
    pfRunKeyRef.current = pfRunKey;
    if (s.mode !== "perfectFit") return;
    setSearchResult((r) => (r?.found ? null : r));
    if (engine.getCurrentModeName() === "perfectFit") {
      engine.initMode("perfectFit");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pfRunKey]);
  // --- end perfect-fit ---
  // --- colour-sort --- Colour Sort: a change of the sort (colours, balls, gates, spin, speed, size, contacts, remix, rule, time
  // limit) restarts it and drops a found seed; the refusal flashes only change the drawing and follow live.
  const colourSortKey = COLOUR_SORT_ENGINE_KEYS.map((key) => String((s as unknown as Record<string, unknown>)[key])).join("|");
  const colourSortKeyRef = useRef(colourSortKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setColourSortSettings(colourSortSettingsOf(s));
    if (colourSortKeyRef.current === colourSortKey) return;
    colourSortKeyRef.current = colourSortKey;
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "colourSort" && engine.getCurrentModeName() === "colourSort") {
      engine.initMode("colourSort");
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colourSortKey]);
  useEffect(() => {
    engineRef.current?.setColourSortSettings({ flashes: s.csFlash });
  }, [s.csFlash]);
  // --- end colour-sort ---
  // --- gerald-vortex --- Sound Vortex: a change of the funnel or the flight (balls, stagger, rings, duration, pull, loop)
  // restarts the run and drops a found seed; the depth cue and the Sound section's scale and root (the ring notes) follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setVortexSettings(vortexSettingsOf(s));
    if (s.mode === "vortex" && engine.getCurrentModeName() === "vortex") {
      engine.initVortex();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.vxBalls, s.vxStagger, s.vxRings, s.vxDuration, s.vxGravity, s.vxLoop]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.vxBalls, s.vxStagger, s.vxRings, s.vxDuration, s.vxGravity, s.vxLoop]);
  useEffect(() => {
    engineRef.current?.setVortexSettings(vortexSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.vxDepthScale, s.scale, s.rootNote]);
  // --- end gerald-vortex ---
  // --- funnel-spin --- the Sound Vortex's ring release: a change of the waves, the timing, the friction, the first lap, the hole
  // or the refill (FUNNEL_SPIN_RESTART_FIELDS) restarts the run, silences its bed and hiss and drops a found result; the view, the
  // camera, the drawn depth, the lap readout and the bed's tempo follow live. A found run moves the key itself before it updates
  // the settings (runFinder), so its own change keeps the result.
  const fsRunKey = FUNNEL_SPIN_RESTART_FIELDS.map((key) => String(s[key])).join("|");
  const fsRunKeyRef = useRef(fsRunKey);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setVortexSettings(vortexSettingsOf(s));
    if (fsRunKeyRef.current === fsRunKey) return;
    fsRunKeyRef.current = fsRunKey;
    setSearchResult((r) => (r?.found ? null : r));
    if (s.mode === "vortex" && engine.getCurrentModeName() === "vortex") {
      engine.initVortex();
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fsRunKey, s.vxView, s.vxElevation, s.vxFunnelDepth, s.vxLapReadout, s.bpm]);
  // the Sound Vortex's own restarts (balls, rings, loop…) start a ring run's bed and hiss over too
  useEffect(() => {
    if (s.vxRelease === "rings") audioRef.current?.resetLoop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.vxBalls, s.vxStagger, s.vxRings, s.vxDuration, s.vxGravity, s.vxLoop]);
  // The bed and the hiss hold their sound: they stop while a ring run is paused (or over, or another mode runs) and come back
  // with the run when it resumes (a run from its start sends its first chord itself)
  const fsBedLive = s.mode === "vortex" && s.vxRelease === "rings" && isStarted && !isPaused && !finished;
  const fsBedLiveRef = useRef(false);
  useEffect(() => {
    const was = fsBedLiveRef.current;
    fsBedLiveRef.current = fsBedLive;
    const engine = engineRef.current;
    if (fsBedLive && !was && engine && engine.getElapsedMs() > 0) engine.refreshVortexBed();
    else if (!fsBedLive && was) audioRef.current?.resetLoop();
  }, [fsBedLive]);
  // --- end funnel-spin ---
  // --- gerald-journey --- Journey: a change of the stage list or the random-stage count restarts the run and drops a found seed.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setJourneySettings(journeySettingsOf(s));
    if (s.mode === "journey" && engine.getCurrentModeName() === "journey") {
      engine.initJourney();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.journeyStages, s.journeyAutoStages]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.journeyStages, s.journeyAutoStages]);
  // --- end gerald-journey ---
  // --- gerald-bullseye --- Bullseye: a change of the shots, the field, the target or the perfect shot restarts the run and
  // drops a found seed; the Sound section's scale and root (the peg notes and the thuds) follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBullseyeSettings(bullseyeSettingsOf(s));
    if (s.mode === "bullseye" && engine.getCurrentModeName() === "bullseye") {
      engine.initBullseye();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.byShots, s.byInterval, s.byChaos, s.byRings, s.byTargetMoving, s.byPerfect]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.byShots, s.byInterval, s.byChaos, s.byRings, s.byTargetMoving, s.byPerfect]);
  useEffect(() => {
    engineRef.current?.setBullseyeSettings(bullseyeSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.scale, s.rootNote]);
  // --- end gerald-bullseye ---
  // --- merge-ring --- Merge Ring: a change of the tiers, the interval, the spawn tiers or the gravity restarts the run and drops a
  // found seed; the rainbow rim follows live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMergeRingSettings(mergeRingSettingsOf(s));
    if (s.mode === "mergeRing" && engine.getCurrentModeName() === "mergeRing") {
      engine.initMergeRing();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.mrTiers, s.mrInterval, s.mrSpawnTiers, s.mrGravity]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.mrTiers, s.mrInterval, s.mrSpawnTiers, s.mrGravity]);
  useEffect(() => {
    engineRef.current?.setMergeRingSettings({ rainbow: s.mrRainbow });
  }, [s.mrRainbow]);
  // --- end merge-ring ---
  // --- spiral-glass --- Spiral Glass: a change of the turns, the hit points, the speed, the ball cap or the chip time restarts the
  // run and drops a found seed; the rainbow line follows live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSpiralGlassSettings(spiralGlassSettingsOf(s));
    if (s.mode === "spiralGlass" && engine.getCurrentModeName() === "spiralGlass") {
      engine.initSpiralGlass();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.sgTurns, s.sgGlassHp, s.sgSpeed, s.sgMaxBalls, s.sgChipEvery]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.sgTurns, s.sgGlassHp, s.sgSpeed, s.sgMaxBalls, s.sgChipEvery]);
  useEffect(() => {
    engineRef.current?.setSpiralGlassSettings({ rainbow: s.sgRainbow });
  }, [s.sgRainbow]);
  // --- end spiral-glass ---
  // --- song-ring --- Song Ring: a change of the tune, the lap, the speed, the balls, the help or the live notes restarts the run
  // (its loop voices with it) and drops a found seed; nothing follows live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSongRingSettings(songRingSettingsOf(s));
    if (s.mode === "songRing" && engine.getCurrentModeName() === "songRing") {
      engine.initSongRing();
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.srSong, s.srLapSec, s.srSpeed, s.srBalls, s.srHelp, s.srLive]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.srSong, s.srLapSec, s.srSpeed, s.srBalls, s.srHelp, s.srLive]);
  // --- end song-ring ---
  // --- sand-plate --- Sand Plate: a change of the notes, the seconds a note, the grains, the shake or the loop restarts the run
  // (its loop voices with it) and drops a found seed; nothing follows live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSandPlateSettings(sandPlateSettingsOf(s));
    if (s.mode === "sandPlate" && engine.getCurrentModeName() === "sandPlate") {
      engine.initSandPlate();
      audioRef.current?.resetLoop();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.spNotes, s.spNoteSec, s.spGrains, s.spShake, s.spLoop]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.spNotes, s.spNoteSec, s.spGrains, s.spShake, s.spLoop]);
  // --- end sand-plate ---
  // --- blueprint --- Mode Lab: another catalog entry, a link's spec or a slider value restarts the run and drops a found seed
  // (every setting of a Blueprint is its run's; nothing follows live).
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBlueprintSettings(blueprintSettingsOf(s));
    if (s.mode === "blueprint" && engine.getCurrentModeName() === "blueprint") {
      engine.initBlueprint();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.blPreset, s.blSpec, s.blParams]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.blPreset, s.blSpec, s.blParams]);
  // --- end blueprint ---
  // --- gerald-conveyor --- Conveyor Belt: a change of the interval, the ball count, the arena, the freeze or the variety restarts
  // the run and drops a found seed; the Sound section's scale and root (the peg, bowl and ring-pass notes) follow live. The
  // respawn timer of Classic and Multiply travels in the physics config (so the finder and the exports run it); a new period
  // drops a found seed with its promise.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConveyorSettings(conveyorSettingsOf(s));
    if (s.mode === "conveyor" && engine.getCurrentModeName() === "conveyor") {
      engine.initConveyor();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.cvInterval, s.cvMaxBalls, s.cvArena, s.cvFreeze, s.cvVariety]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.cvInterval, s.cvMaxBalls, s.cvArena, s.cvFreeze, s.cvVariety]);
  useEffect(() => {
    engineRef.current?.setConveyorSettings(conveyorSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.scale, s.rootNote]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig(respawnConfigOf(s));
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.respawnEvery]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- end gerald-conveyor ---
  // --- unlimited-sizes --- the swarm's and the run's ball ceilings travel in the physics config (the finder, the fast export, the
  // arenas and the bot copy it): a change drops a found seed with its promise; at their defaults the config carries neither
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const patch = growthCapLivePatch(s);
    if (engine.config.swarmLimit === patch.swarmLimit && engine.config.fullBallLimit === patch.fullBallLimit) return;
    engine.setConfig(patch);
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.swarmLimit, s.fullBallLimit]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- orb-grid --- Bouncing Orbs: a change of the field or the variation – or of the gravity the orbs fall under – restarts the
  // run and drops a found seed; the look, the sound, the Sound section's scale and root, the Ball Colour and the clip follow live.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setOrbGridSettings(orbGridSettingsOf(s));
    if (s.mode === "orbGrid" && engine.getCurrentModeName() === "orbGrid") {
      engine.initOrbGrid();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ogColumns, s.ogRows, s.ogArrangement, s.ogVaried, s.ogDistribution, s.ogSpread, s.ogRelease, s.ogStagger, s.ogDropHeight, s.ogOrbSize, s.ogBounciness, s.ogResolve, s.gravity]);
  useEffect(() => {
    engineRef.current?.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r)); // (and its promise: the panel stops quoting a run the new field no longer plays)
  }, [s.ogColumns, s.ogRows, s.ogArrangement, s.ogVaried, s.ogDistribution, s.ogSpread, s.ogRelease, s.ogStagger, s.ogDropHeight, s.ogOrbSize, s.ogBounciness, s.ogResolve]);
  useEffect(() => {
    engineRef.current?.setOrbGridSettings(orbGridSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ogElevation, s.ogRotation, s.ogOrbit, s.ogFloor, s.ogMaterial, s.ogPalette, s.ogHud, s.ogSound, s.scale, s.rootNote, s.ballColor, s.recordingDuration]);
  // --- orb-rhythm --- the rhythm model, the polyrhythm and the field's clock – the cycle, and while the metronome is on (a look
  // or a click) its beat and bars, the tempo being the beat lock's while that is on; the ratio voices' bars – restart a Bouncing
  // Orbs run and drop a found seed with its promise (only there: a tempo change in another mode keeps its found seed); the
  // squash, the metronome's look, the click volume and the melody follow live
  const ogClock = beatClock({ bpm: s.ogBpm, syncBpm: s.quantizeToBeat ? s.bpm : 0, beats: s.ogBeats, bars: s.ogBars, metro: s.ogMetro, click: s.ogClick, cycle: s.ogCycle });
  const ogClockKey = s.mode === "orbGrid" ? [ogClock.on ? 1 : 0, ogClock.cycleSec, ogClock.on ? ogClock.beatSec : 0, ogClock.on || s.ogRhythm in RHYTHM_RATIOS ? ogClock.bars : 0].join("|") : "";
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setOrbGridSettings(orbGridSettingsOf(s));
    if (s.mode !== "orbGrid") return;
    if (engine.getCurrentModeName() === "orbGrid") {
      engine.initOrbGrid();
      setFinished(false);
    }
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ogModel, s.ogEq, s.ogPoly, s.ogGroup, s.ogRhythm, s.ogSteps, ogClockKey]);
  useEffect(() => {
    engineRef.current?.setOrbGridSettings(orbGridSettingsOf(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ogSquash, s.ogMetro, s.ogClick, s.ogMelody]);
  // --- end orb-rhythm ---
  // --- end orb-grid ---
  // --- fight-league --- Fight League: a change of the fighters, the match, the division rule, the HP, a multiplier, the time
  // cap or the arena restarts the fight and drops a found seed; the HUD only changes the drawing and follows live.
  const flFightKey = [s.flFighterA, s.flFighterB, s.flFighterC, s.flFighterD, s.flMatch, s.flSameDivision, s.flHp, s.flTimeCap, s.flArena, s.flSpeedA, s.flSpeedB, s.flSpeedC, s.flSpeedD, s.flDamageA, s.flDamageB, s.flDamageC, s.flDamageD, s.flAttackA, s.flAttackB, s.flAttackC, s.flAttackD, s.flCastA, s.flCastB, s.flCastC, s.flCastD, s.flSeek, s.flSuddenDeath /* --- fl-overhaul --- */, s.flFighterE, s.flFighterF, s.flSpeedE, s.flSpeedF, s.flDamageE, s.flDamageF, s.flAttackE, s.flAttackF, s.flCastE, s.flCastF, s.flBestOf, s.flEntrants, s.flBracketSize, s.flSeeding, s.flBossWaves, s.flBossHp, s.flBossHeal, s.flCardSec /* --- fl-overhaul --- (Stage 5: slots E and F, the shows) */, s.flRules /* --- heavy-rules --- */].join("|");
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setFightLeagueSettings(fightLeagueSettingsOf(s));
    if (s.mode === "fightLeague" && engine.getCurrentModeName() === "fightLeague") {
      engine.initFightLeague();
      setFinished(false);
    }
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flFightKey]);
  useEffect(() => {
    engineRef.current?.setFightLeagueSettings({ hud: s.flHud });
  }, [s.flHud]);
  // --- fl-overhaul --- (Stage 5) the VS card's win chance follows live (the drawing only: no restart, a found seed kept)
  useEffect(() => {
    engineRef.current?.setFightLeagueSettings({ odds: s.flOdds });
  }, [s.flOdds]);
  // --- fl-overhaul --- (Stage 3) the spectacle follows live too – the drawing only: no restart, a found seed kept
  useEffect(() => {
    engineRef.current?.setFightLeagueSettings({ stage: s.flStage, arenaStyle: s.flArenaStyle, shake: s.flShake, slowMo: s.flSlowMo, impact: s.flImpact, dmgNumbers: s.flDmgNumbers, plates: s.flPlates, tags: s.flTags });
  }, [s.flStage, s.flArenaStyle, s.flShake, s.flSlowMo, s.flImpact, s.flDmgNumbers, s.flPlates, s.flTags]);
  // (Stage 4) the sound set, the announcer and the custom clips – the page's ToneGenerator only (no restart, a found seed kept);
  // the clips come from this browser's store (lib/audio/flClips.ts) and never leave the device
  useEffect(() => {
    audioRef.current?.setFightSoundSettings({ set: s.flSound, announcer: s.flAnnouncer, custom: s.flCustomSounds });
  }, [s.flSound, s.flAnnouncer, s.flCustomSounds]);
  useEffect(() => flClipStore().subscribe((records) => audioRef.current?.setFightClips(records)), []);
  // --- end fl-overhaul ---
  const flWinAtRef = useRef<number | null>(null);
  // --- end fight-league ---
  useEffect(() => {
    audioRef.current?.setWallBreakSound(s.wallBreakSound);
  }, [s.wallBreakSound]);
  // --- gerald-glass --- Glass Smash shatters its panes with the glass clip unless a wall-break sound was chosen: the effect
  // above applies a chosen sound, this one the mode's default – and the plain sound again once the default no longer applies.
  const modeBreakRef = useRef<string | null>(null);
  useEffect(() => {
    const url = modeWallBreakSound(s.mode, s.wallBreakSound);
    const isDefault = url !== s.wallBreakSound;
    if (isDefault ? modeBreakRef.current === url : modeBreakRef.current === null) return;
    modeBreakRef.current = isDefault ? url : null;
    audioRef.current?.setWallBreakSound(url, isDefault); // --- glass-real --- (E4 review) the mode's own clip is no sound of the visitor's own
  }, [s.mode, s.wallBreakSound]);
  useEffect(() => {
    audioRef.current?.setHitSoundMode(s.hitSoundMode);
  }, [s.hitSoundMode]);
  useEffect(() => {
    const url = s.hitSampleId === CUSTOM_HIT_SAMPLE_ID ? (customHitSample?.url ?? null) : builtInHitSampleUrl(s.hitSampleId);
    audioRef.current?.setHitSample(url);
  }, [s.hitSampleId, customHitSample]);
  useEffect(() => {
    audioRef.current?.setHitSamplePitchByWall(s.hitSamplePitchByWall);
  }, [s.hitSamplePitchByWall]);
  useEffect(() => {
    audioRef.current?.setHitSampleVolume(s.hitSampleVolume);
  }, [s.hitSampleVolume]);
  useEffect(() => {
    const slicer = audioRef.current?.getSlicer();
    if (!slicer) return;
    slicer.setOptions({ sliceSec: s.sliceMs / 1000, fadeSec: s.sliceFadeMs / 1000, loop: s.sliceLoop });
    slicer.setEnabled(s.sliceSong);
  }, [s.sliceSong, s.sliceMs, s.sliceFadeMs, s.sliceLoop]);
  // A slice that is still sounding stops with the simulation.
  useEffect(() => {
    if (isPaused) audioRef.current?.getSlicer().stop();
  }, [isPaused]);
  useEffect(() => {
    audioRef.current?.getMusicBed().setOptions({ volume: s.musicVolume, ducking: s.musicDucking, releaseMs: s.musicDuckRelease, loop: s.musicLoop, startOffset: s.musicStartOffset });
  }, [s.musicVolume, s.musicDucking, s.musicDuckRelease, s.musicLoop, s.musicStartOffset]);
  // The music bed follows the run: it plays while the simulation runs, pauses with it (keeping its
  // position) and stops when the run ends or a mode / preset change resets it. A track uploaded
  // mid-run starts right away. restart() handles the R key / Restart button.
  // --- record-tap --- (S4 review) while Record Video holds a restarted run at its first frame the bed waits too: a paused or
  // finished run's restart flips isPaused or finished here, and the bed played on the held frame (35-40 ms, then cut as the
  // hold let go). It starts once, from its start offset, as the hold lets the run go (toggleRecording's letGo)
  useEffect(() => {
    const bed = audioRef.current?.getMusicBed();
    if (!bed) return;
    if (!isStarted || finished || recorderHoldsRef.current) bed.stop();
    else if (isPaused) bed.pause();
    else bed.play();
  }, [isStarted, isPaused, finished, musicTrack]);
  useEffect(() => {
    audioRef.current?.setMusicSettings(musicSettingsOf(s));
  }, [s.instrument, s.melodyInstrument, s.scale, s.rootNote, s.quantizeToBeat, s.bpm, s.quantizeGrid]); // eslint-disable-line react-hooks/exhaustive-deps
  // --- themes: the style of the confetti bursts and, with a theme picked, the scene's colours for them (visual only)
  useEffect(() => {
    engineRef.current?.setParticleStyle(s.particleStyle, particlePalette(s));
  }, [s.particleStyle, s.themeId, s.ballColor, s.ballColor2, s.circleColor, s.lineColor, s.trailColors]); // eslint-disable-line react-hooks/exhaustive-deps
  // The latest settings, for changeMode() (its dependency list names only the fields it always keeps).
  const themeLookRef = useRef(settings);
  useEffect(() => {
    themeLookRef.current = settings;
  }, [settings]);
  // --- end themes
  // --- clip-run --- (round four follow-ups) the run on the stage as a clip's run (lib/recordTap.ts ClipRun), from refs alone: Stop
  // and the finder read it whenever they run, whatever render made them
  // --- post-kit --- what a clip's words and notes in the Publish block follow, as the run was made: the question it shows (Circle
  // Illusion's rings and nested circles have their own), whether its sound holds a loaded song, and a frame wider than tall
  // --- fight-question --- the question the clip asks by itself: the mode's (`ClipHooks.<mode>`), and in Fight League the fight's own
  // ("Thor or Loki?"), as the painter writes it, read off the engine that played the run. A race asks it when its arenas all do, else the mode's
  const fightWordsRef = useRef(DEFAULT_FL_HOUSE_LABELS); // (the canvas' words in the page's language, set where `labels` is made, below)
  const ownQuestionOf = (look: SimulatorSettings, engine: PhysicsEngine | null): string => {
    const arenas = look.mode !== "fightLeague" || !engine ? [] : look.arenaCount > 1 ? (splitRunnerRef.current?.getEngines() ?? []) : [engine];
    const fight = flRaceQuestion(arenas.map((arena) => (arena.isFightLeagueMode() ? arena.getFightLeagueView() : null)), fightWordsRef.current);
    return fight || modeQuestion(t, look) /* --- question-gene --- */;
  };
  const clipKitOf = (look: SimulatorSettings, engine: PhysicsEngine | null = engineRef.current): ClipKit => {
    const size = resolutionToSize(look.recordingResolution);
    return { question: clipQuestionOf(look, ownQuestionOf(look, engine)), ownMusic: (!!musicTrack && look.musicVolume > 0) || (look.sliceSong && !!sliceSongInfo), wide: size.width > size.height };
  };
  const clipKitRef = useRef(clipKitOf);
  clipKitRef.current = clipKitOf;
  const ownQuestionRef = useRef(ownQuestionOf); // --- fight-question ---
  ownQuestionRef.current = ownQuestionOf;
  const readClipRun = useCallback((): ClipRun => {
    const look = themeLookRef.current;
    return {
      mode: look.mode,
      res: look.recordingResolution,
      secs: look.recordingDuration,
      seed: engineRef.current?.getSeed() ?? null,
      split: look.arenaCount > 1, // (a race's link carries no seed, as the run-end card's)
      loopCaption: loopCaptionContext(look), // --- low-findings --- (the clip's own loop-style words)
      linkKey: settingsToSearchParams(look).toString(), // --- export-result --- (the clip's settings, as its link writes them)
      game: labGameOf(look), // --- lab-stage-name --- (the Mode Lab game the clip shows)
      kit: clipKitRef.current(look), // --- post-kit ---
    };
  }, []);

  // Picture Paint: the beat grid the Paint mode follows – the music bed's song (its start offset and loop align the
  // grid with the simulation clock), else the slicer's song – and the length the reveal is paced to.
  const songBeats = useMemo(() => {
    if (musicTrack && musicBeats) return { beats: musicBeats, source: "music" as const, offset: s.musicStartOffset, loop: s.musicLoop };
    if (sliceSongInfo && sliceBeats) return { beats: sliceBeats, source: "slicer" as const, offset: 0, loop: s.sliceLoop };
    return null;
  }, [musicTrack, musicBeats, sliceSongInfo, sliceBeats, s.musicStartOffset, s.musicLoop, s.sliceLoop]);
  // --- video-beats --- the beat source picker (BPM | Song | Media | Manual): every rhythm feature below follows the grid it
  // resolves to – the song grid above for "song", an imported video's beats or the hand-placed markers, none for "bpm"
  const videoBeats = useVideoBeats({ settings: s, update, audioRef, engineRef, musicTrack, setMusicTrack, musicBeats, setMusicBeats, musicUploadIdRef, beatAbortRef, projectUploadsRef, songBeats, isStarted, isPaused });
  const videoBeatsRef = useRef(videoBeats);
  videoBeatsRef.current = videoBeats;
  const { resolveActive: resolveActiveBeats } = videoBeats;
  const activeBeats = useMemo(() => resolveActiveBeats(songBeats), [resolveActiveBeats, songBeats]);
  // --- end video-beats ---
  const paintTargetSec = paintTargetSeconds(musicTrack ? musicTrack.duration : sliceSongInfo && s.sliceSong ? sliceSongInfo.duration : 0, musicTrack ? s.musicStartOffset : 0, s.recordingDuration);
  useEffect(() => {
    engineRef.current?.setPaintOptions({ picture: !!paintPicture, brush: s.paintBrush, beatSync: s.paintBeatSync, beatPulse: s.paintBeatPulse, guided: s.paintGuided, paceToSong: s.paintPaceToSong, targetSec: paintTargetSec });
  }, [paintPicture, s.paintBrush, s.paintBeatSync, s.paintBeatPulse, s.paintGuided, s.paintPaceToSong, paintTargetSec]);
  // --- review fix (modes-rhythm) --- a Paint seed is found for the classic run: loading (or removing) a picture changes the run
  // (brush, beat sync, guidance, pacing), so it drops a found seed and its promise
  const hasPaintPicture = !!paintPicture;
  const prevHasPaintPictureRef = useRef(hasPaintPicture);
  useEffect(() => {
    if (prevHasPaintPictureRef.current === hasPaintPicture) return;
    prevHasPaintPictureRef.current = hasPaintPicture;
    if (s.mode !== "paint") return;
    engineRef.current?.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [hasPaintPicture]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    engineRef.current?.setPaintBeat({
      source: s.paintBeatSource,
      manualBpm: s.bpm,
      grid: activeBeats ? { bpm: activeBeats.beats.bpm, beatTimes: activeBeats.beats.beatTimes, duration: activeBeats.beats.duration } : null,
      offset: activeBeats?.offset ?? 0,
      loop: activeBeats?.loop ?? true,
    });
  }, [s.paintBeatSource, s.bpm, activeBeats]);
  const paintBeat = useMemo<PaintBeatInfo>(
    () => ({ bpm: activeBeats && activeBeats.beats.bpm > 0 ? activeBeats.beats.bpm : null, analyzing: beatJobs > 0, hasSong: !!musicTrack || !!sliceSongInfo, source: activeBeats?.source ?? null }),
    [activeBeats, beatJobs, musicTrack, sliceSongInfo],
  );
  // --- jdm-rhythm-runner --- Beat Runner: the course is planned for the beat it follows (the loaded song's detected grid, the
  // same one Picture Paint follows, else the Sound section's BPM) and lands on the music bed's beats, which play from the bed's
  // start offset with the run. So a change of what the run is planned from (`runnerPlanOf()`: auto jump, obstacles, speed,
  // jump height, density, mix, the beat the course follows, the Gravity) restarts the whole run – the course and the music
  // it lands on, the melody, the slicer and the beat grid (`restartRun()`) – and a change of the beat it follows drops a found
  // seed; an input the course does not follow (the BPM of a run on a song's grid, a song finishing its analysis under a run
  // on the BPM) changes nothing, and neither the BPM nor a song touches a seed in any other mode. A change of a Beat Runner
  // or Paddle Keep-Up setting drops a found seed whatever the mode (like every mode's settings), before either re-plans.
  // Paddle Keep-Up restarts on a change of the game (or of the Gravity / Ball Size its flight is scaled with). The Sound
  // section's scale and root – the notes – follow live in both.
  const rhythmBeat = useMemo<RunnerBeatInput | null>(
    () => (activeBeats ? { grid: { bpm: activeBeats.beats.bpm, beatTimes: activeBeats.beats.beatTimes, duration: activeBeats.beats.duration }, offset: activeBeats.offset, loop: activeBeats.loop } : null),
    [activeBeats],
  );
  rhythmBeatRef.current = rhythmBeat;
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.runnerAutoJump, s.runnerObstacles, s.runnerSpeed, s.runnerJump, s.runnerDensity, s.runnerMix, s.runnerBeatSource, s.pdAuto, s.pdSkill, s.pdMisses, s.pdWidth, s.pdSpin, s.pdSpeedUp, s.pdMaxTempo /* --- unlimited-sizes --- */, s.pdGoal /* --- finales-in-clip --- */]);
  /** What the page engine's Beat Runner course was last planned from (null until the first settings pass). */
  const runnerPlanRef = useRef<RunnerPlan | null>(null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setRunnerSettings(runnerSettingsOf(s, rhythmBeat));
    const plan = runnerPlanOf(engine.getRunnerSettings(), s.gravity);
    const before = runnerPlanRef.current;
    runnerPlanRef.current = plan;
    // The engine was created with these settings, or nothing the course is planned from changed.
    if (!before || sameRunnerPlan(before, plan)) return;
    if (s.mode !== "runner" || engine.getCurrentModeName() !== "runner") return;
    if (!sameBeatSchedule(before.beat, plan.beat)) engine.setSeed(null);
    restartRunRef.current(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.runnerAutoJump, s.runnerObstacles, s.runnerSpeed, s.runnerJump, s.runnerDensity, s.runnerMix, s.runnerBeatSource, s.bpm, s.gravity, rhythmBeat]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPaddleSettings(paddleSettingsOf(s));
    if (s.mode === "paddle" && engine.getCurrentModeName() === "paddle") {
      engine.initPaddle();
      setFinished(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.pdAuto, s.pdSkill, s.pdMisses, s.pdWidth, s.pdSpin, s.pdSpeedUp, s.pdMaxTempo /* --- unlimited-sizes --- */, s.pdGoal /* --- finales-in-clip --- */, s.gravity, s.ballRadius]);
  useEffect(() => {
    engineRef.current?.setRunnerSettings({ scale: s.scale, rootNote: s.rootNote });
    engineRef.current?.setPaddleSettings({ scale: s.scale, rootNote: s.rootNote });
  }, [s.scale, s.rootNote]);
  // Played by hand: Space (or ↑ / W) jumps in the Beat Runner – instead of pausing, Escape pauses there – and ← → (A / D) or
  // the pointer over the canvas move the paddle; a tap on the canvas jumps too. Only while the run is going.
  const handPlayed = jdmRhythmPlayedByHand(s); // (the fast export and the batch render leave such a run to Record Video)
  const handPlay = isStarted && !isPaused && !finished && handPlayed;
  useEffect(() => {
    if (!handPlay) return;
    const engine = engineRef.current;
    const canvas = canvasRef.current?.getCanvas() ?? null;
    if (!engine) return;
    const typing = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    };
    const held = new Set<string>();
    const direction = () => (held.has("ArrowRight") || held.has("KeyD") ? 1 : 0) - (held.has("ArrowLeft") || held.has("KeyA") ? 1 : 0);
    const onDown = (e: KeyboardEvent) => {
      // --- picker-keys --- (round two C1) a key pressed in an open dialog (the mode picker, the palette) is the dialog's:
      // it neither jumps nor steers the run behind it, and Space still presses the dialog's focused card or button
      if (typing(e) || document.querySelector("dialog[open]")) return;
      if (s.mode === "runner") {
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat) engine.runnerJump();
        } else if (e.code === "Escape") setIsPaused(true);
      } else if (e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyA" || e.code === "KeyD") {
        e.preventDefault();
        held.add(e.code);
        engine.setPaddleInput({ direction: direction() });
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (!held.delete(e.code)) return;
      engine.setPaddleInput({ direction: direction() });
    };
    const onPointerDown = () => {
      if (s.mode === "runner") engine.runnerJump();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (s.mode !== "paddle" || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      const f = engine.getPaddleView().field;
      // --- world --- the pointer in world px (the canvas draws the fixed world at the frame's scale)
      const seen = (e.clientX - rect.left) / Math.max(1e-6, liveWorldOf(rect).scale);
      const px = canvasRef.current?.pictureX?.(seen) ?? seen; // --- plate-redesign --- (the stage may draw its picture smaller, under the head block)
      // --- split-screen --- during a race the first arena is drawn scaled into its viewport (world px)
      const vp = splitRunnerRef.current?.isActive() ? splitRunnerRef.current.viewports()[0] : undefined;
      const x = vp ? (px - vp.x) / vp.scale : px;
      engine.setPaddleInput({ target: (x - f.left) / Math.max(1, f.width) });
    };
    const onPointerLeave = () => engine.setPaddleInput({ target: null });
    window.addEventListener("keydown", onDown, true);
    window.addEventListener("keyup", onUp, true);
    canvas?.addEventListener("pointerdown", onPointerDown);
    canvas?.addEventListener("pointermove", onPointerMove);
    canvas?.addEventListener("pointerleave", onPointerLeave);
    return () => {
      window.removeEventListener("keydown", onDown, true);
      window.removeEventListener("keyup", onUp, true);
      canvas?.removeEventListener("pointerdown", onPointerDown);
      canvas?.removeEventListener("pointermove", onPointerMove);
      canvas?.removeEventListener("pointerleave", onPointerLeave);
      engine.setPaddleInput({ direction: 0 });
    };
  }, [handPlay, s.mode]);
  // --- end jdm-rhythm-runner ---

  // --- beat-drop --- Beat Drop plans every landing on the beat it follows (the loaded song's detected grid – the one the Beat
  // Runner follows – else the Sound section's BPM), and the landings sit on the music bed's beats: a change of what the run
  // is planned from (`beatDropPlanKeyOf()`: the mix, drift, scroll, bounce height, anticipation and the beat) restarts the
  // whole run with its music (`restartRun()`, like the Beat Runner), and a change of a Beat Drop setting drops a found seed.
  // What a landing plays, the pad colours, the trail, the clip length (where the run ends) and the scale follow live.
  const beatDropPlanRef = useRef<BeatDropPlanKey | null>(null);
  useEffect(() => {
    engineRef.current?.setSeed(null);
  }, [s.bdKinds, s.bdDrift, s.bdScroll, s.bdBounceHeight, s.bdAnticipation]);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setBeatDropSettings(beatDropSettingsOf(s, rhythmBeat));
    const plan = beatDropPlanKeyOf(engine.getBeatDropSettings());
    const before = beatDropPlanRef.current;
    beatDropPlanRef.current = plan;
    if (!before || sameBeatDropPlan(before, plan)) return;
    if (s.mode !== "beatDrop" || engine.getCurrentModeName() !== "beatDrop") return;
    if (!sameBeatSchedule(before.beat, plan.beat)) engine.setSeed(null);
    restartRunRef.current(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.bdKinds, s.bdDrift, s.bdScroll, s.bdBounceHeight, s.bdAnticipation, s.bpm, rhythmBeat]);
  useEffect(() => {
    engineRef.current?.setBeatDropSettings({ sound: s.bdSound, colorMode: s.bdColorMode, trail: s.bdTrail, clipSec: s.recordingDuration, scale: s.scale, rootNote: s.rootNote });
  }, [s.bdSound, s.bdColorMode, s.bdTrail, s.recordingDuration, s.scale, s.rootNote]);
  // --- end beat-drop ---

  // --- bounce-math --- the rules travel in the physics config with the beat grid their beat / bar triggers follow (the beat source in
  // effect – the loaded song's, an imported video's or the hand-placed markers –, else the BPM, like Beat Drop), the starting values of
  // the canvas parameters and Show values; the seed finder, the arenas, the batch renderer and the fast export copy it. New rules – or
  // a new beat while a rule may follow it – drop a found seed with its promise, like new keyframes.
  const bounceMathConfig = useMemo<BounceMathConfig>(
    () => bounceMathConfigOf(s, rhythmBeat),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.bounceMath, s.bounceMathHud, s.bpm, s.wallThickness, s.wallWobble, rhythmBeat],
  );
  const bounceMathSentRef = useRef<BounceMathConfig | null>(null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig({ bounceMath: bounceMathConfig });
    const before = bounceMathSentRef.current;
    bounceMathSentRef.current = bounceMathConfig;
    if (!before) return;
    const followsBeat = bounceMathConfig.rules.some((r) => r.trigger === "beat" || r.trigger === "bar" || r.op === "formula");
    if (!sameRules(before.rules, bounceMathConfig.rules) || (followsBeat && !sameBeatSchedule(before.beat, bounceMathConfig.beat))) {
      engine.setSeed(null);
      setSearchResult((r) => (r?.found ? null : r));
    }
  }, [bounceMathConfig]);
  const bounceMathPanel = useMemo<BounceMathPanelProps>(() => ({ getView: () => engineRef.current?.getBounceMathView() ?? null }), []);
  // --- end bounce-math ---

  // Any physics-relevant change invalidates a seed found by the finder – and its promise: the panel stops quoting a run the
  // page no longer plays (the Cinematic director and Bouncier draw from the seeded RNG and change the rebounds too).
  useEffect(() => {
    engineRef.current?.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.mode, s.bouncierEnabled, s.bounciness /* --- uncap-all --- */, s.gravity, s.bounce, s.ballSpeed, s.rotationSpeed, s.rotationEnabled, s.circleColor, s.ballColor, s.ballRadius, s.wallCount, s.wallThickness, s.gapSize, s.spikesEnabled, s.spikeCount, s.accumulationAim /* --- aimed-launch --- */, s.multiplySpawnCount, s.targetCount, s.colorMatchColorCount, s.colorMatchSegments /* --- colour-match-segments --- */, s.shatterHits, s.shatterSegments /* --- shatter-demolition --- */, s.shatterEvenBricks /* --- shatter-even-bricks --- */, s.growRate, s.airDrag, s.windX, s.windY, s.spinStrength, s.wallBounciness, s.breathingAmplitude, s.breathingSpeed, s.rotatingGravity, s.ballInteraction, s.splitMinRadius, s.maxBalls, s.dropBallCount, s.dropSizeVariation, s.dropGravityVariation, s.dropRows, s.dropSpawnInterval, s.dropLoop, s.boxShapeCount, s.boxShape, s.boxAspect, s.boxGravity, s.boxCountdown, s.boxGrowPerHit, s.boxSpeedRatio, s.pwCount, s.pwBaseOscillations, s.pwCycleSeconds, s.pwAmplitude, s.pwLayout, s.pwPolygon, s.pwPhasing, s.pwSoundOn, s.pwPitchDirection, s.pwWaveChord, s.pwCycles, s.cinematicEnabled]); // --- review fix (modes-rhythm) --- (the Cinematic switch)

  // --- teams --- Live add/remove of balls when the ball count (the old "two balls" switch) or the team roster changes – only in the
  // multi-ball modes (Ball Drop starts with many balls of its own; see engine.setBallCount()). A new count invalidates a found seed.
  const ballCount = effectiveBallCount(s);
  const prevBallCountRef = useRef(ballCount);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || prevBallCountRef.current === ballCount) return;
    prevBallCountRef.current = ballCount;
    engine.setSeed(null);
    engine.setBallCount(ballCount);
  }, [ballCount, s.mode]);

  // --- rigged --- never escape and the forced winner travel in the physics config (the finder's engines copy it); a change
  // drops a found seed, and its promise with it
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setConfig(riggedConfigOf(s));
    engine.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [s.neverEscape, s.forcedWinner]); // eslint-disable-line react-hooks/exhaustive-deps
  // The outcomes the finder can search for here (the run length only when the run can end – "never escape" ends that in
  // the escape modes), the one in effect, the names of the balls that can win and what the panel says about them.
  const flShow = s.mode === "fightLeague" ? flShowKind({ match: s.flMatch, bestOf: s.flBestOf }) : undefined; // --- fl-overhaul --- (Stage 5) the show's own outcomes
  const finderOutcomes = availableOutcomes(s.mode, outcomeContextOfSettings(s, { paintPicture: !!paintPicture })); // --- outcome-context --- (lib/simulation/outcomeContext.ts; the template tests check the bindings against it)
  const finderOutcome = effectiveOutcome(findOutcome, finderOutcomes);
  // --- low-findings-2 --- the chaos fan run backwards only splits on its forward run: a later "Splits at" is said, never searched
  const divergeLatestSec = s.mode === "doublePendulum" && s.dpFan ? fanSplitLatestSec(s, ESCAPE_AT_TOLERANCE_SEC) : null;
  const divergeUnreachable = divergeTargetUnreachable(finderOutcome, findEscapeAt, divergeLatestSec);
  const winnerNames = teamChoiceNames(s, (kind, n) => t(kind === "team" ? "Rigged.teamN" : "Rigged.ballN", { n }), t("Rigged.challengers") /* --- fl-overhaul --- (Stage 5: a boss rush's side 1) */, t("Simulator.canvasHouseSideNames") /* --- plate-redesign --- (the clip's own names) */);
  const findWinnerTeam = Math.max(0, Math.min(findWinner, winnerNames.length - 1));
  const outcomeText = { duration: findDuration, escapeAt: findEscapeAt, winnerName: winnerNames[findWinnerTeam] ?? "", barSec: barSeconds(s.bpm) /* --- loop-foundation --- (fill on a bar line) */, count: findCount /* --- brick-rebuild --- (the fewest balls) */ };
  const riggedNote = [s.neverEscape && neverEscapeApplies(s.mode) ? t("Rigged.noteNeverEscape") : "", forcedWinnerApplies(s.mode, ballCount, s.forcedWinner, s.neverEscape) ? t(s.mode === "landClaim" ? "Rigged.noteFavoured" /* --- land-claim --- (honest steering: the favourite, not a certainty) */ : flShow && flShow !== "single" ? "Rigged.noteShow" /* --- fl-overhaul --- (Stage 5: the format named) */ : "Rigged.noteWinner", { name: winnerNames[s.forcedWinner] ?? "", format: flShow && flShow !== "single" ? t(`Rigged.showFormat_${flShow}`) : "" }) : ""].filter(Boolean).join(" · ");
  // --- end rigged ---

  // --- split-screen --- Split-screen races (lib/splitScreen.ts, lib/simulation/multi.ts, splitScreenCanvas.tsx): 2 or 4 arenas
  // on one canvas and one recording. The first arena is this page's engine – with the first arena's overrides (gravity, ball
  // speed, colour, seed) on top of the settings; the runner keeps an engine for every other arena, built like this one (the
  // fast export's set-up) from the settings plus that arena's overrides, restarts them with this one and times the race.
  const splitRunnerRef = useRef<MultiArenaRunner | null>(null);
  if (!splitRunnerRef.current) splitRunnerRef.current = new MultiArenaRunner();
  const splitRunner = splitRunnerRef.current;
  const splitEngines = useSyncExternalStore(splitRunner.subscribe, splitRunner.getEngines, splitRunner.getEngines);
  const splitSoundAllRef = useRef(false);
  splitSoundAllRef.current = settings.soundArena === "all";
  const splitSettingsRef = useRef(settings);
  splitSettingsRef.current = settings;
  // The Picture Paint beat an arena's engine follows, like this one's (the paint effects above).
  const splitBeatRef = useRef<Parameters<PhysicsEngine["setPaintBeat"]>[0]>({});
  splitBeatRef.current = {
    source: s.paintBeatSource,
    manualBpm: s.bpm,
    grid: activeBeats ? { bpm: activeBeats.beats.bpm, beatTimes: activeBeats.beats.beatTimes, duration: activeBeats.beats.duration } : null,
    offset: activeBeats?.offset ?? 0,
    loop: activeBeats?.loop ?? true,
  };
  const splitHooks = useMemo<ArenaHooks>(
    () => ({
      create: (page) => new PhysicsEngine({ ...page.config }),
      init: (engine, arena, seed, world, page) => {
        engine.setConfig({ ...arenaPhysicsConfig(arena), width: world.width, height: world.height });
        engine.setSeed(seed);
        engine.setParticleStyle(arena.particleStyle, particlePalette(arena));
        engine.setPaintOptions(page.getPaintOptions());
        engine.setPaintBeat(splitBeatRef.current);
        engine.setOnBeat(videoBeatsRef.current.onBeatConfig); // --- video-beats --- every arena's flights land on the same grid
        if (page.config.bounceMath) engine.setConfig({ bounceMath: page.config.bounceMath }); // --- bounce-math --- the page's rules and beat grid
        engine.setSlowMotion(arena.slowMotion !== false); // --- slow-motion --- (every arena plays by the page's switch)
        // A Beat Runner / Paddle Keep-Up played by hand is played in the first arena only: the others play by themselves.
        initEngineForMode(engine, jdmRhythmPlayedByHand(arena) ? { ...arena, runnerAutoJump: true, pdAuto: true } : arena);
      },
      initPage: (page) => {
        page.setConfig({ ballRadius: splitSettingsRef.current.ballRadius });
        initEngineForMode(page, splitSettingsRef.current);
      },
      live: (engine, arena) => {
        engine.setSlowMotion(arena.slowMotion !== false); // --- slow-motion --- (the switch follows live, as on the page's engine)
        engine.setWallBreakStyle(arena.wallBreakStyle);
        engine.setBouncier(arena.bouncierEnabled);
        engine.setBounciness(arena.bounciness ?? (arena.bouncierEnabled ? 1.03 : 1)); // --- uncap-all ---
        engine.setCinematicEnabled(arena.cinematicEnabled);
        engine.setParticleStyle(arena.particleStyle, particlePalette(arena));
        engine.setVortexSettings(vortexSettingsOf(arena)); // --- gerald-vortex --- (the depth cue, scale and root follow live; the rest waits for a restart)
        engine.setBullseyeSettings(bullseyeSettingsOf(arena)); // --- gerald-bullseye --- (the scale and root follow live; the rest waits for a restart)
        engine.setMergeRingSettings({ rainbow: arena.mrRainbow }); // --- merge-ring --- (the rainbow rim follows live; the rest waits for a restart)
        engine.setSpiralGlassSettings({ rainbow: arena.sgRainbow }); // --- spiral-glass --- (the rainbow line follows live; the rest waits for a restart)
        engine.setSongRingSettings(songRingSettingsOf(arena)); // --- song-ring --- (an arena's tune, lap, speed, balls and help apply at its next restart: nothing is live)
        engine.setSandPlateSettings(sandPlateSettingsOf(arena)); // --- sand-plate --- (an arena's notes, timing, sand, shake and loop apply at its next restart: nothing is live)
        engine.setBlueprintSettings(blueprintSettingsOf(arena)); // --- blueprint --- (an arena's Blueprint applies at its next restart: nothing of a Blueprint is live)
        engine.setBeatDropSettings({ sound: arena.bdSound, colorMode: arena.bdColorMode, trail: arena.bdTrail, clipSec: arena.recordingDuration, scale: arena.scale, rootNote: arena.rootNote }); // --- beat-drop --- (what a landing plays, the colours, the trail, the clip and the scale follow live; the plan waits for a restart)
        const bounceMath = engineRef.current?.config.bounceMath; // --- bounce-math --- the page's rules follow live
        if (bounceMath && engine.config.bounceMath !== bounceMath) engine.setConfig({ bounceMath });
        engine.setMazeSettings({ trail: arena.mzTrail, trailColor: arena.mzTrailColor, trailOwn: arena.mzTrailOwn, fog: arena.mzFog, wallColor: arena.mzWallColor, badge: arena.mzBadge, hud: arena.mzHud }); // --- odd-maze --- (the drawing follows live; the maze and the race wait for a restart)
        engine.setConveyorSettings(conveyorSettingsOf(arena)); // --- gerald-conveyor --- (the scale and root follow live; the rest waits for a restart)
        engine.setOrbGridSettings(orbGridSettingsOf(arena)); // --- orb-grid --- (the look, the sound, the scale and the clip follow live; the field waits for a restart)
        engine.setFightLeagueSettings({ hud: arena.flHud }); // --- fight-league --- (the HUD follows live; the fight waits for a restart)
        engine.setFightLeagueSettings({ stage: arena.flStage, arenaStyle: arena.flArenaStyle, shake: arena.flShake, slowMo: arena.flSlowMo, impact: arena.flImpact, dmgNumbers: arena.flDmgNumbers, plates: arena.flPlates, tags: arena.flTags, odds: arena.flOdds }); // --- fl-overhaul --- (Stage 3: the spectacle too; Stage 5: the win chance)
      },
    }),
    [initEngineForMode],
  );
  // The first arena's overrides on this page's engine, after the effects above set the shared values (only what differs is
  // sent, like the config effects do: a mode that recolours its ball keeps its colour).
  const splitOverridesOnPageRef = useRef(false);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    // A single canvas never had them: the config effects' values stand (so do keyframed ones).
    if (settings.arenaCount < 2 && !splitOverridesOnPageRef.current) return;
    splitOverridesOnPageRef.current = settings.arenaCount > 1;
    const first = mergeArenaSettings(settings, settings.arenaCount > 1 ? settings.arenas[0] : undefined, 0);
    const c = engine.config;
    if (c.gravity !== first.gravity || c.ballSpeed !== first.ballSpeed || c.ballColor !== first.ballColor) {
      engine.setConfig({ ...(c.gravity !== first.gravity ? { gravity: first.gravity } : {}), ...(c.ballSpeed !== first.ballSpeed ? { ballSpeed: first.ballSpeed } : {}), ...(c.ballColor !== first.ballColor ? { ballColor: first.ballColor } : {}) });
    }
  }, [settings, engineReady]);
  // A new arena count, or an arena's new seed or mode, starts every arena over together (not paused or unpaused: a found
  // race waits at its start like a found run does); the first arena's seed goes to this page's engine.
  const splitKey = splitRestartKey(settings);
  const splitKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || splitKeyRef.current === splitKey) return;
    const initial = splitKeyRef.current === null;
    splitKeyRef.current = splitKey;
    if (initial && settings.arenaCount < 2) return;
    // (back to one arena, the first arena's fixed seed goes with the race: the single view starts a new run as usual)
    engine.setSeed(settings.arenaCount > 1 ? (resolvedArenas(settings)[0]?.seed ?? null) : null);
    if (initial) return;
    setFinished(false);
    audioRef.current?.resetCustomNoteIndex();
    audioRef.current?.getSlicer().reset();
    audioRef.current?.resetBeatGrid();
    engine.setConfig({ ballRadius: settings.ballRadius });
    initEngineForMode(engine, settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitKey, engineReady]);
  // The other arenas follow every settings change (from scratch before the run starts, live during it).
  useEffect(() => {
    const engine = engineRef.current;
    if (engine) splitRunner.sync(engine, settings, splitHooks);
  }, [settings, engineReady, splitRunner, splitHooks]);
  const splitText = useMemo<SplitScreenLabels>(
    () => ({
      escaped: (label) => t("SplitScreen.escaped", { label }),
      finished: (label) => t("SplitScreen.finished", { label }),
      tie: (labels) => t("SplitScreen.tie", { labels }),
      seconds: (seconds) => t("SplitScreen.seconds", { seconds }),
    }),
    [t],
  );
  const splitRender = useMemo<SplitScreenCanvasOptions | null>(() => {
    if (splitEngines.length < 2) return null;
    const arenas = resolvedArenas(settings);
    return {
      runner: splitRunner,
      engines: splitEngines,
      layout: settings.arenaLayout,
      labels: arenas.map((a) => a.label),
      colors: arenas.map((a) => a.ballColor ?? settings.ballColor),
      soundAll: settings.soundArena === "all",
      text: splitText,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitEngines, splitRunner, settings.arenas, settings.arenaCount, settings.arenaLayout, settings.ballColor, settings.soundArena, splitText]);
  // --- end split-screen ---

  // --- card-looks --- the page writes its settings and its seed into a studio address only (/<locale>/simulator/, the Windows
  // app's too): Back from the studio changes the address before the studio has gone, and a seed pinned in that moment (a mode
  // card's link carries one) was written into the landing page's address ("?sort=az&seed=1"). A language switch stays on one.
  const onStudioAddress = () => /\/simulator(\/|\/index\.html)?$/.test(window.location.pathname);

  // Mirror settings into the URL so any setup can be bookmarked or shared.
  useEffect(() => {
    if (typeof window === "undefined" || !onStudioAddress()) return; // --- card-looks ---
    const params = settingsToSearchParams(settings);
    if (new URLSearchParams(window.location.search).get("flDbg") === "1") params.set("flDbg", "1"); // --- fl-overhaul --- (Stage 3) Fight League's hit shapes: a URL-only switch the mirror keeps (the canvas reads it once it mounts)
    window.history.replaceState(null, "", `${window.location.pathname}?${withAttribution(params, window.location.search).toString()}`); // --- analytics --- (utm_*, gclid, fbclid, ttclid… stay: lib/analytics/attribution.ts)
  }, [settings]);

  /* ------------------------------------------------------------ mode change */

  const changeMode = useCallback(
    (mode: ModeId) => {
      // --- record-tap --- (round three S3.3) a recording ends at the change: the recorder stops in this same task, before the new
      // mode's start screen is drawn (the clip used to film that still screen to its end). No await here: the callers put a
      // card's look on the new mode's settings as soon as this returns
      if (recorderRef.current?.isRecording()) void stopRecordingRef.current?.(true);
      const engine = engineRef.current;
      finderAbortRef.current?.abort();
      finderAbortRef.current = null;
      setIsSearching(false);
      setSearchResult(null);
      setIsStarted(false);
      setIsPaused(false);
      setFinished(false);
      audioRef.current?.resetCustomNoteIndex();
      audioRef.current?.getSlicer().reset();
      audioRef.current?.resetBeatGrid();
      const fresh = {
        // --- clip-start --- (review fix B2) a mode picked on the page starts in its start look --- themes: a theme on the page (Plate,
        // or the one the visitor picked), its colours, the background and the particles carry over (--- low-findings-2 --- a
        // background still the old mode's default gives way to the new mode's own; --- plate-redesign --- lib/studioLooks.ts)
        ...modeChangeStart(mode, themeLookRef.current, plainLookChosenRef.current),
        ...musicSettingsOf(settings),
        recordingResolution: settings.recordingResolution,
        watermarkText: settings.watermarkText,
        wallBreakSound: settings.wallBreakSound,
        hitSoundMode: settings.hitSoundMode,
        hitSampleId: settings.hitSampleId,
        hitSamplePitchByWall: settings.hitSamplePitchByWall,
        hitSampleVolume: settings.hitSampleVolume,
        sliceSong: settings.sliceSong,
        sliceMs: settings.sliceMs,
        sliceLoop: settings.sliceLoop,
        sliceFadeMs: settings.sliceFadeMs,
        musicVolume: settings.musicVolume,
        musicDucking: settings.musicDucking,
        musicDuckRelease: settings.musicDuckRelease,
        musicLoop: settings.musicLoop,
        musicStartOffset: settings.musicStartOffset,
        ...characterOf(settings), // --- gerald-faces --- the character follows the ball into every mode
      };
      Object.assign(fresh, teamCarryOver(themeLookRef.current)); // --- teams --- the roster (and so its balls) and the scoreboard switches carry over
      Object.assign(fresh, obstacleSettingsOf(themeLookRef.current)); // --- obstacle-editor --- the obstacle layout and bumper boost carry over
      Object.assign(fresh, exitSplatCarryOver(themeLookRef.current)); // --- gerald-exit-splat --- the exit behaviour and the splat barrier carry over (ring modes)
      Object.assign(fresh, captionCarryOver(themeLookRef.current)); // --- captions --- the captions are overlays: they carry over
      Object.assign(fresh, riggedConfigOf(themeLookRef.current)); // --- rigged --- the story carries over (never escape, the forced winner with its roster)
      Object.assign(fresh, timelineCarryOver(themeLookRef.current)); // --- timeline --- the keyframes script the clip: they carry over
      fresh.fastExportFps = themeLookRef.current.fastExportFps; // --- fast-render --- the export's frame rate carries over like the resolution
      Object.assign(fresh, videoBeatsCarryOver(themeLookRef.current)); // --- video-beats --- the beat source, markers, On beat and video background are part of the song
      Object.assign(fresh, splitScreenCarryOver(themeLookRef.current)); // --- split-screen --- the arenas carry over (a new mode for the race)
      Object.assign(fresh, bounceMathCarryOver(themeLookRef.current)); // --- bounce-math --- the rules script the clip in every mode: they carry over
      fresh.unlimited = themeLookRef.current.unlimited; // --- unlimited --- the switch carries over (the new mode starts from its defaults)
      fresh.slowMotion = themeLookRef.current.slowMotion; // --- slow-motion --- (review fix) the switch carries over like Wide sliders above it: a new mode never turns it back on
      setSettings(fresh);
      setFindDuration(clipPacingFindSec(fresh)); // --- finder-target --- (review fix B6) a paced mode's own run length to find
      if (engine) {
        engine.setConfig({
          gravity: fresh.gravity,
          bounce: fresh.bounce,
          ballSpeed: fresh.ballSpeed,
          rotationSpeed: fresh.rotationSpeed,
          wallCount: fresh.wallCount,
          gapSize: fresh.gapSize,
          ballColor: fresh.ballColor,
          ballRadius: fresh.ballRadius,
          twoBalls: false,
          ballColor2: fresh.ballColor2,
          ballCount: effectiveBallCount(fresh), // --- teams ---
          ...physicsExtrasOf(fresh),
          ...ballInteractionOf(fresh),
        });
        initEngineForMode(engine, fresh);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.recordingResolution, settings.watermarkText, settings.wallBreakSound, settings.hitSoundMode, settings.hitSampleId, settings.hitSamplePitchByWall, settings.hitSampleVolume, settings.sliceSong, settings.sliceMs, settings.sliceLoop, settings.sliceFadeMs, settings.musicVolume, settings.musicDucking, settings.musicDuckRelease, settings.musicLoop, settings.musicStartOffset, settings.instrument, settings.melodyInstrument, settings.scale, settings.rootNote, settings.quantizeToBeat, settings.bpm, settings.quantizeGrid, initEngineForMode, settings.ballFace, settings.faceOverImage, settings.ballName, settings.nameLabel, settings.ballSquash, settings.faceSounds],
  );

  /* ------------------------------------------------------------ start / pause / loop */

  // --- play-on-arrival --- (C-g3 review) what a run's start sets on the page, in one place: Start (and a pick in the picker,
  // which presses it) and a run that plays on arrival (its block below starts the sound itself, as a refused sound must not
  // leave that run waiting) both begin the run here
  const beginRun = useCallback(() => {
    setIsStarted(true);
    setAudioEnabled(true);
    setIsPaused(false);
  }, []);
  const start = useCallback(async () => {
    if (!audioRef.current) {
      audioRef.current = new ToneGenerator();
      audioRef.current.setHitSampleStatusListener(setHitSampleStatus);
      audioRef.current.getMusicBed().setPlayingListener(setMusicPlaying);
    }
    await audioRef.current.start();
    beginRun();
  }, [beginRun]);

  // Mode picked from the "Game Modes" cards further down the page (custom DOM event).
  // --- studio-play --- every sender of the event is a visitor's pick (the picker, the palette, the stage strip's arrows, a
  // mode card): the new mode plays at once (a press, so its sound may start). A mode from a link or a preset waits as before.
  // --- card-looks --- a card of the picker sends its mode with the look its picture shows (its link): the mode switches as
  // before, then the link's settings go on top and its seed is pinned once they are on the page (below, after pinBotSeed)
  useEffect(() => {
    const handler = (e: Event) => {
      if (batchActiveRef.current) return; // --- review fix (recording-export) --- (a batch puts its own modes on the page)
      const picked = selectedMode((e as CustomEvent<unknown>).detail);
      if (!picked) return;
      const mode = picked.mode;
      const racing = themeLookRef.current.arenaCount > 1; // (a split-screen race: its arenas keep their own runs, the mode alone changes)
      changeMode(mode);
      if (picked.look && !racing) {
        const card = cardLinkPatch(mode, picked.look);
        update(card.patch);
        cardSeedRef.current = card.seed;
      }
      document.getElementById("simulator")?.scrollIntoView({ behavior: scrollBehavior() });
      // (a browser that refuses the sound leaves the run waiting for Start) --- record-tap --- (round three S3.3) a recording has
      // ended at the pick (changeMode): the new mode plays here too
      start().catch(() => undefined);
    };
    window.addEventListener("jumpingballslive:select-mode", handler);
    return () => window.removeEventListener("jumpingballslive:select-mode", handler);
  }, [changeMode, start, update]);
  // --- analytics --- sim_start: the first run of this page load (the mode and how the studio was reached – no settings, no seed);
  // share_open for a daily-challenge link that opened the page itself. Both do nothing without a statistics script (lib/analytics/track.ts).
  useEffect(() => {
    if (isStarted) trackSimStart(settings.mode, !!dailyAtLoad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStarted]);
  useEffect(() => {
    if (dailyAtLoad && landedOnThisPage()) trackShareOpen("daily");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- play-on-arrival --- (round two C2) a run that started on arrival while the browser kept its sound off: its sounds go to
  // a held voice until the first tap brings the sound in (the arrival's block, after make-clip below)
  const soundWaitsRef = useRef(false);
  // Sound events + audio analyser + finished detection, polled once per frame.
  useEffect(() => {
    let raf = 0;
    let bins: Uint8Array<ArrayBuffer> | null = null;
    let tick = 0;
    const loop = () => {
      const engine = engineRef.current;
      const audio = soundWaitsRef.current && audioRef.current ? heldVoice(audioRef.current) : audioRef.current; // --- play-on-arrival ---
      if (engine && audio) {
        const ownSound = audio.hasOwnSound(); // --- ring-voices --- (review fix B2)
        for (const raw of engine.consumeSoundEvents()) {
          // --- ring-voices --- (review fix B2) a ring mode's voice gives way to the visitor's own song, melody, sample or clip
          const ev = raw.ringVoice ? ringVoiceEvent(raw, ownSound, raw.ringTexture ? audio.ownSoundIsMelody() : false /* --- glass-real --- (E4 review) */) : raw;
          if (!ev) continue;
          if (ev.ringVoice === "contact" && ev.type === "gap") canvasRef.current?.noteWallBreak(); // --- gerald-faces --- (a ring voice's break widens the eyes too: its own voice skips the plain path below)
          // --- jdm-race --- a pass plays the rising chime, the winner the fanfare
          if (ev.race) {
            audio.playRaceArpeggio(ev.race, ev.frequency);
            continue;
          }
          // --- obstacle-editor --- a bumper kick plays the pinball ding instead of a bounce tone
          if (ev.bumper) {
            audio.playBumper(ev.frequency);
            continue;
          }
          // --- odd-string-battle --- a cut thread's pluck, a ball's shatter
          if (ev.sbSound) {
            audio.playStringBattle(ev.sbSound, ev.frequency);
            continue;
          }
          // --- string-battle-alive --- the final duel's riser, heartbeat, swell, tail and drone
          if (ev.sbDuel) {
            audio.playStringDuel(ev.sbDuel, ev.frequency, ev.sbDuelBpm, ev.sbDuelSpeed, ev.level);
            continue;
          }
          // --- gerald-vortex --- a ball swallowed by the Sound Vortex pews
          if (ev.pew) {
            audio.playPew(ev.frequency);
            continue;
          }
          // --- gerald-journey --- a Journey stage transition swooshes
          if (ev.swoosh) {
            audio.playSwoosh();
            continue;
          }
          // --- gerald-bullseye --- a Bullseye landing thuds
          if (ev.thud) {
            audio.playThud(ev.frequency, ev.level);
            continue;
          }
          // --- beat-drop --- a Beat Drop landing's drum and pad accent, or an off-beat hat
          if (ev.bdDrum) {
            audio.playBeatDrop(ev.bdDrum, ev.bdPad, ev.frequency, ev.accent, ev.level);
            continue;
          }
          // --- unlimited --- a ball ate the arena: the gulp
          if (ev.ate) {
            audio.playArenaEaten();
            continue;
          }
          // --- gerald-conveyor --- the Conveyor Belt's hum and drop click (and a respawn's drop-in click)
          if (ev.conveyor) {
            audio.playConveyor(ev.conveyor, ev.cvSec, ev.frequency, ev.level);
            continue;
          }
          // --- gerald-exit-splat --- a splat of the splat barrier landed: the wet splat (the wall hit sounds as its own event)
          if (ev.splat) {
            audio.playSplat(ev.level);
            continue;
          }
          // --- orb-grid --- a Bouncing Orbs voice in its own sound (sleep or metal; notes and music are ordinary hits)
          if (ev.orb) {
            audio.playOrb(ev.orb, ev.frequency, ev.chord, ev.level);
            continue;
          }
          // --- fight-league --- a Fight League weapon hit of its kind, an ability's swell, a KO (--- fl-overhaul --- every cue through the one dispatch)
          if (ev.fight || ev.flCue) {
            playFightEvent(audio, ev, 1);
            continue;
          }
          // --- power-layers-crack --- a Power Layers layer giving way under the ball
          if (ev.plCrack) {
            audio.playPowerLayerCrack(ev.frequency, ev.level, ev.unpitched); // --- glass-real --- (E4 review) a texture's snap alone under a melody
            continue;
          }
          // --- land-claim --- a knocked block's wooden click, a new ball's chime, a column's KO
          if (ev.lcSound) {
            audio.playLandClaim(ev.lcSound, ev.frequency, ev.level, ev.accent);
            continue;
          }
          // --- string-circle --- the String Battle circle style's twang of the anchored strings, the snap of strings cut
          if (ev.scSound) {
            audio.playStringCircle(ev.scSound, ev.frequency, ev.chord, ev.level);
            continue;
          }
          // --- loop-foundation --- a loop family's voice (a pitched pluck, the completion chord, the reset glide, the hard cut…)
          if (ev.loop) {
            audio.playLoop(ev.loop, ev.frequency, ev.level, loopPlayOptions(ev));
            continue;
          }
          if (ev.type === "gap") canvasRef.current?.noteWallBreak(); // --- gerald-faces --- wide eyes when a wall breaks
          // --- jdm-rhythm-runner --- `melody: false` accompanies the tune (a paddle's wall bounce, a runner's crash): no melody note used up
          if (ev.type === "hit") audio.playWallHit(ev.wallIndex, ev.frequency, ev.accent, ev.chord, ev.level, ev.melody !== false);
          else if (ev.type === "gap") audio.playGapPass();
          else if (ev.type === "multiplier") audio.playMultiplier(ev.multiplier ?? 2, ev.melody !== false); // --- gerald-multipliers --- the rising arpeggio
          else audio.playInteraction(ev.type);
        }
        canvasRef.current?.setSongProgress(audio.getSliceProgress());
      }
      // --- clip-run --- (group 1 review, R4) a clip's run is the last one that played under the recorder: a frame that shows
      // the stage's run playing notes it, once per run and look (lib/recordTap.ts clipRunSeenAnew). A run set up after it that
      // never plays (the finder's found run, a switch that starts the run again while the clip is paused) is not the clip's
      if (engine && recorderRef.current?.isRecording()) {
        const seen = clipSeenRef.current;
        const look = themeLookRef.current;
        const seed = engine.getSeed();
        if (clipRunSeenAnew(seen, look, seed, engine.getElapsedMs())) {
          seen.look = look;
          seen.seed = seed;
          clipRunRef.current = readClipRun();
        }
      }
      // --- loop-foundation --- the whole-loop cut of a recording in progress: the frame that shows the seam closing its last
      // whole cycle ends it (its state is the clip's first frame's), so the clip loops
      const loopCut = wholeLoopCutRef.current;
      if (loopCut && engine && loopCut.frame((performance.now() - loopRecordStartRef.current) / 1000, engine.getElapsedMs(), engine.getLoopSeams()) === "stop") {
        wholeLoopCutRef.current = null;
        void stopRecordingRef.current?.();
      }
      // --- split-screen --- the other arenas' sounds: heard with "every arena", else dropped (their queues empty every frame)
      splitRunnerRef.current?.drainSounds(audio && splitSoundAllRef.current ? (ev, arena) => playArenaSound(audio, ev, arena) : null); // --- fl-overhaul --- (the arena keeps its loops apart)
      if (isStarted && !isPaused && audioEnabled && audio) {
        const analyser = audio.getAnalyser();
        if (analyser) {
          if (!bins || bins.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(bins);
          tick = (tick + 1) % 4;
          if (tick === 0) {
            let sum = 0;
            for (let i = 0; i < bins.length; i++) sum += bins[i];
            canvasRef.current?.setAudioIntensity(sum / bins.length / 255);
          }
        }
      }
      if (engine && isStarted && !isPaused) {
        let done = engine.isSimulationFinished();
        if (done && !(splitRunnerRef.current?.allFinished() ?? true)) done = false; // --- split-screen --- the race is over when every arena is
        // Picture Paint: hold the finished picture crisp for a moment before the end screen covers it.
        if (done && engine.isPaintMode() && engine.getPaintState().picture) {
          const now = performance.now();
          if (paintFinishedAtRef.current === null) paintFinishedAtRef.current = now;
          if (now - paintFinishedAtRef.current < PAINT_FINISH_HOLD_MS) done = false;
        } else paintFinishedAtRef.current = null;
        // --- jdm-illusions --- the whitespace picture's reveal plays (and records) before the end screen covers it
        if (done && engine.isIllusionMode() && engine.getIllusionView().type === "whitespace") {
          const now = performance.now();
          if (illusionRevealAtRef.current === null) illusionRevealAtRef.current = now;
          if (now - illusionRevealAtRef.current < ILLUSION_REVEAL_HOLD_MS) done = false;
        } else illusionRevealAtRef.current = null;
        // --- odd-string-battle --- the last shatter, the ring flash and the winner banner play (and record) before the end screen
        if (done && engine.isStringBattleMode()) {
          const now = performance.now();
          if (battleFinishAtRef.current === null) battleFinishAtRef.current = now;
          if (now - battleFinishAtRef.current < STRING_BATTLE_FINISH_HOLD_MS) done = false;
        } else battleFinishAtRef.current = null;
        // --- jdm-arena-games --- the winner banner and its confetti play (and record) before the end screen covers them
        if (done && isArenaGameMode(engine.getCurrentModeName())) {
          const now = performance.now();
          if (arenaWinAtRef.current === null) arenaWinAtRef.current = now;
          if (now - arenaWinAtRef.current < ARENA_WIN_HOLD_MS) done = false;
        } else arenaWinAtRef.current = null;
        // --- odd-territory --- the verdict (the frame's flash, the winner banner or DRAW, the confetti) plays (and records) before the end screen
        if (done && engine.isTerritoryMode()) {
          const now = performance.now();
          if (territoryFinishAtRef.current === null) territoryFinishAtRef.current = now;
          if (now - territoryFinishAtRef.current < TERRITORY_FINISH_HOLD_MS) done = false;
        } else territoryFinishAtRef.current = null;
        // --- fight-league --- the winner banner ("Thor wins!", DRAW, DOUBLE KO) and its confetti play (and record) before the end screen
        if (done && engine.isFightLeagueMode()) {
          const now = performance.now();
          // --- fl-overhaul --- (Stage 3) the hold starts at the end of the KO finale (the card is up from 900 ms into it), else
          // when the verdict's card appears (after TIME!, or at once)
          const flv = engine.getFightLeagueView();
          if (flv.timeMs < flHoldStartMs(flv) - 1e-6) {
            flWinAtRef.current = null;
            done = false;
          } else {
            // --- end fl-overhaul ---
            if (flWinAtRef.current === null) flWinAtRef.current = now;
            if (now - flWinAtRef.current < flWinHoldMs(flv)) done = false;
          }
        } else flWinAtRef.current = null;
        // --- land-claim --- the verdict (DOMINATION / SUCH A CLOSE BATTLE / "[name] claims the most", the banner, the confetti) plays (and records) before the end screen
        if (done && engine.isLandClaimMode()) {
          const now = performance.now();
          if (landClaimFinishAtRef.current === null) landClaimFinishAtRef.current = now;
          if (now - landClaimFinishAtRef.current < LAND_CLAIM_FINISH_HOLD_MS) done = false;
        } else landClaimFinishAtRef.current = null;
        if (done && canvasRef.current?.holdsEndScreen()) done = false; // --- camera --- the escape replay plays (and records) before the end screen
        // --- teams --- hold the winner banner and its confetti on screen (and in a recording) before the end screen covers them
        // (after the camera: the banner waits for the escape replay, and its hold starts once the replay is over).
        // --- gerald-multipliers --- so is a multipliers finish ("N Gerald made it home", "OUTGREW THE ARENA"); with teams as
        // well both celebrations play at once, for the longer of the two holds.
        // (--- end-hold --- an end banner that came with the run's last step is the canvas' own hold, holdsEndScreen() above)
        const holdMs = done ? Math.max(teamsPlayRef.current ? WINNER_HOLD_MS : 0, engine.endsWithMultiplierFinish() ? MULT_FINISH_HOLD_MS : 0) : 0;
        if (holdMs > 0) {
          const now = performance.now();
          if (winnerShownAtRef.current === null) winnerShownAtRef.current = now;
          if (now - winnerShownAtRef.current < holdMs) done = false;
        } else if (!done) winnerShownAtRef.current = null;
        setFinished((prev) => (prev !== done ? done : prev));
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [isStarted, isPaused, audioEnabled, readClipRun /* --- clip-run --- (it never changes: refs alone) */]);

  // Elapsed time readout (written directly to the DOM to avoid re-renders).
  // --- clip-end-mark --- (round four S4.2) every write goes through writeRunClock (StageStrip.tsx), which also marks the
  // second the clip ends: the clip length is read anew when it changes
  useEffect(() => {
    // --- studio-undo --- a run set back to its start (a mode, a preset, Reset All, an undo) reads 0.0s again
    if (!isStarted && timeLabelRef.current) writeRunClock(timeLabelRef.current, 0, s.recordingDuration);
    // --- run-clock-end --- (round four follow-ups, D) one writer for the timer and for the end. From the step the engine
    // finished on the clock shows that second (runClockSec), the one the run-end card reads: the engine steps on through a
    // mode's end hold, and the clock ran on with it (Land Claim's card look at 4x: about 28 s over "Run over · 16.1s"). Both
    // conditions are the engine's own runOver. A split-screen race keeps the time played (its arenas end apart), and its
    // clock is left as the timer's last tick wrote it.
    const write = (atEnd: boolean) => {
      const el = timeLabelRef.current;
      const engine = engineRef.current;
      if (!el || !engine) return;
      const endMs = engine.isSimulationFinished() && s.arenaCount <= 1 ? engine.getFinishedAtMs() : -1;
      if (atEnd && endMs < 0) return;
      writeRunClock(el, runClockSec(engine.getElapsedMs(), endMs), s.recordingDuration); // --- find-answers --- (the one formatter, as the found run's 0.0s)
    };
    if (isStarted && finished) write(true); // (a mode without a hold too: its last tick came up to 0.1 s before its end)
    if (!isStarted || isPaused || finished) return;
    const id = setInterval(() => write(false), 100);
    return () => clearInterval(id);
  }, [isStarted, isPaused, finished, s.recordingDuration, s.arenaCount]);

  // Keyboard shortcuts: Space = pause/resume, R = restart.
  // --- studio-play --- Space also starts a run that has not started (when Start Simulator would), and leaves a focused
  // button, link or switch to the browser: Space presses that control
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || pressesItself(e.target) || document.querySelector("dialog[open]")) return;
        e.preventDefault();
        if (isStarted) setIsPaused((p) => !p);
        else if (!isSearching && !isRecording) start().catch(() => undefined); // (as the Start button would)
      } else if (e.code === "KeyR" && !e.metaKey && !e.ctrlKey) {
        // --- picker-keys --- (round two C1) not while a dialog is open: the mode picker invites typing (its search, and
        // letters typed on its cards and chips go there), so an "r" must not restart the run behind it. A focused button or
        // link keeps R, unlike Space (R presses nothing): a visitor who clicked Pause still restarts with R
        if (e.defaultPrevented || e.altKey || document.querySelector("dialog[open]")) return;
        e.preventDefault();
        restart();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isStarted, restart, start, isSearching, isRecording]);

  // Auto-pause when the simulator scrolls out of view or the tab is hidden (not while recording).
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (autoPausedRef.current) {
            autoPausedRef.current = false;
            setIsPaused(false);
          }
        } else {
          setIsPaused((p) => {
            if (p || !isStarted || isRecording) return p;
            autoPausedRef.current = true;
            return true;
          });
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isStarted, isRecording]);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setIsPaused((p) => {
          if (p || !isStarted || isRecording) return p;
          autoPausedRef.current = true;
          return true;
        });
      } else if (autoPausedRef.current) {
        autoPausedRef.current = false;
        setIsPaused(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isStarted, isRecording]);

  /* ------------------------------------------------------------ recording */

  // --- export-result --- (round four S2.2) the last clip's result over the stage (studio/ExportResult.tsx): a recording's, set
  // where it is saved (below), or a fast export's (startFastExport), until it is closed or the next clip starts; never a batch's
  const [exportResult, setExportResult] = useState<ExportResultState | null>(null);
  // --- plate-redesign --- the stage is the frame in the export format's shape at every width (globals.css). From 1024 px the
  // notes column stands beside it; below, a 44 px row above it names the mode and the time, and the notes are a sheet the
  // row's clock opens (Controls.tsx draws it: `stageNotes`)
  const wide = useMediaQuery("(min-width: 1024px)");
  const touch = useMediaQuery("(pointer: coarse)"); // --- plate-redesign --- (the state line names no key on a touch screen)
  // (the sideways layout below 1024 px, the query of Controls.tsx and globals.css: its bar is two columns of icons with no
  // room for the foot line, which is the notes sheet's last line there)
  const sideways = useMediaQuery("(min-width: 768px) and (max-width: 1023.98px) and (orientation: landscape), (min-width: 560px) and (max-width: 1023.98px) and (orientation: landscape) and (max-height: 500px)");
  // --- plate-redesign --- the clock is another element from 1024 px than below it: the new one starts at the second the last
  // one showed (a paused or finished run writes no more, so a tablet turned on its side read 0.0s)
  const clockElRef = useRef<HTMLSpanElement | null>(null);
  const clockClipSec = s.recordingDuration;
  useLayoutEffect(() => {
    const from = clockElRef.current;
    const to = timeLabelRef.current;
    clockElRef.current = to;
    if (from && to && from !== to) moveRunClock(from, to, clockClipSec);
  }, [wide, clockClipSec]);
  const worldBoxRef = useRef<HTMLDivElement>(null);
  const stageLayerRef = useRef<HTMLCanvasElement>(null); // --- plate-redesign --- (the layer over the frame: stageLayer.ts)
  // (the canvas measures its box on a window resize alone: a format, a timeline bar or a layout that resizes the frame says so)
  useEffect(() => {
    const el = worldBoxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let first = true;
    const watch = new ResizeObserver(() => {
      if (first) return void (first = false);
      window.dispatchEvent(new Event("resize"));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // (1.21.1) the speeds the recording has played at, in their order: its result says them when one is not 1x
  const clipSpeedsRef = useRef<number[]>([]);
  useEffect(() => {
    if (!isRecording) clipSpeedsRef.current = [];
    else if (!clipSpeedsRef.current.includes(simSpeed)) clipSpeedsRef.current = [...clipSpeedsRef.current, simSpeed];
  }, [isRecording, simSpeed]);

  // --- clip-check --- what this page plays a run with beside its settings: its world, song, melody, On beat and Picture Paint's picture
  const clipCheckPageOf = useCallback(
    (engine: PhysicsEngine): ClipCheckPage => ({ physicsConfig: { ...engine.config }, rhythmBeat: rhythmBeatRef.current, melody: audioRef.current?.getCustomNotes() ?? [], onBeat: videoBeatsRef.current.onBeatConfig, paintPicture: !!paintPicture }),
    [paintPicture],
  );
  // --- record-tap --- (round three S3.3) `quietIfEmpty`: the recording ends because the page takes other settings (a mode change,
  // a preset, Reset All, an Undo across modes); a clip with nothing in it is then dropped without a word
  // --- recording-cut --- `cut`: its own timer ended it before the run did, and its result says so (onClipEnd below asks the engine)
  const stopRecordingAndDownload = useCallback(async (quietIfEmpty = false, cut = false) => {
    wholeLoopCutRef.current = null; // --- loop-foundation ---
    if (recordTimerRef.current) {
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    canvasRef.current?.setRecording(false);
    const recorder = recorderRef.current;
    if (recorder) {
      // --- record-tap --- what the clip shows, read before the stop: a mode change puts its own mode and seed on the page while
      // the clip is still being sealed
      // --- clip-run --- (round four follow-ups) ...and a Find that landed during the recording has put its found run there, waiting
      // at 0.0: the clip's run is then the note, the last run that played under the recorder (lib/recordTap.ts clipRunOf), not the
      // stage's. Two writers keep that note: the frame loop, on a frame that shows a run playing (group 1 review, R4), and the
      // finder as its find lands, for a run no frame has noted yet (a find in the frame the recording or a changed look began in)
      const made = clipRunOf(clipRunRef.current, readClipRun(), engineRef.current?.getElapsedMs() ?? 0);
      clipRunRef.current = null;
      const cutShort = cut && made.seed === readClipRun().seed; // --- recording-cut --- (a run a Find put on the stage meanwhile is not the clip's)
      const speeds = clipSpeedsRef.current; // --- export-result --- (1.21.1)
      const blob = await recorder.stopRecording();
      // --- record-tap --- a clip of 0 bytes is never downloaded, counted or offered: after a Stop or at the clip's end the page says
      // the recording did not work (a null blob is a recorder that had already stopped: nothing to say)
      const clip = blob && blob.size > 0 ? blob : null;
      if (blob && !clip && !quietIfEmpty) setRecordingError(true);
      if (clip) recorder.downloadBlob(clip, EXPORT_BASE_NAME);
      if (clip) trackClipExport({ kind: "record", mode: made.mode, res: made.res, secs: made.secs }); // --- analytics --- (README "Analytics events")
      if (clip) offerPublishClip({ blob: clip, name: EXPORT_BASE_NAME, source: "recording", mode: made.mode, seed: made.seed, loopCaption: made.loopCaption /* --- low-findings --- (the clip's own loop-style words) */, game: made.game /* --- lab-stage-name --- */, words: madeClipWords(made, lastMadeRef.current) /* --- words-from-clip --- (closing fix) */, ...made.kit, watermarked: recorder.isWatermarked() /* --- post-kit --- */, verdictSec: recorder.verdictAt() }); // --- social-publish ---
      if (clip) setExportResult((last) => exportResultReducer(last, { speeds, cut: cutShort /* --- recording-cut --- */, type: "recording", blob: clip, seed: made.split ? null : made.seed, linkKey: made.linkKey })); // --- export-result --- (a race's link carries no seed, as the run-end card's)
    }
    setIsRecording(false);
  }, [readClipRun]);
  stopRecordingRef.current = stopRecordingAndDownload; // --- loop-foundation --- (the sound loop's whole-loop cut ends the recording through it)

  const toggleRecording = useCallback(async () => {
    const canvas = canvasRef.current?.getCanvas();
    if (!canvas || !recordingSupported) return;
    // --- record-tap --- (round three S3.3) the tap is noted at once, before any await: a second tap within RECORD_TAP_IGNORE_MS
    // of the one that started or stopped a recording is ignored, and a Stop while the start is still on its way is kept for it
    const taps = recordTapRef.current;
    const tappedAt = performance.now();
    if (tappedAt - taps.at < RECORD_TAP_IGNORE_MS) return;
    taps.at = tappedAt;
    if (taps.starting) {
      taps.stopAsked = true;
      return;
    }
    // --- free-watermark --- (was paywall-gate: Record Video is no longer refused – the recorder seals whether it is watermarked)
    // --- record-tap --- (round four S4.1, owner decision D8) what the tap does (lib/recordTap.ts recordStartPlan): it stops a
    // recording; it starts a run that has not started with the clip; and it starts the run on the stage over on its own seed
    // and records it from its first frame – a run in the middle (Classic 4.1 s in gave a clip that began mid-flight; a paused
    // one plays again), a finished run and a whole-loop clip. A hand-played run (the visitor's own play) and a found run
    // waiting at its start (at its first frame already) are recorded from where they are.
    // --- review fix (recording-export) --- a finished run (its end screen, or the hold before it) is recorded again from
    // its own seed, as the fast export renders it – not as half a second of the frozen end screen. restartRun() clears
    // `finished` in this same handler, so the stop-after-the-finish effect below never sees the old run's end.
    const engineNow = engineRef.current;
    const runOver = isStarted && !!engineNow && (finished || (engineNow.isSimulationFinished() && (splitRunnerRef.current?.allFinished() ?? true)));
    const foundWaits = foundReadyRef.current; // --- find-answers --- (round three S1.3) a found run held at its start (read now: recording ends the hold)
    // --- loop-foundation --- Export whole loops: a looping run is recorded from its start (the first frame is a seam), its own seed
    const wholeLoops = settings.exportWholeLoops && !!engineNow?.getLoopSeams();
    // (S4 review) a split-screen race in the middle is recorded from where it is: a restart replays its first arena's seed only
    const plan = recordStartPlan({ recording: isRecording, started: isStarted, elapsedMs: engineNow?.getElapsedMs() ?? 0, finished: runOver, foundWaits, handPlayed: jdmRhythmPlayedByHand(settings), wholeLoops, paused: isPaused, race: settings.arenaCount > 1 });
    if (plan.action === "stop") {
      await stopRecordingAndDownload();
      return;
    }
    // --- low-findings --- ...held at that start until the recorder has copied it as the clip's first frame: the engine used to run
    // on through the awaits below (the audio, the recorder's start), so the clip began a few frames after the seam it ends on
    // (--- record-tap --- (S4.1) every restart is held so, as is a whole-loop clip's plain start: `held`)
    const holdRun = (on: boolean) => {
      recorderHoldsRef.current = on; // --- find-answers --- (S1 review) a find that ends meanwhile leaves this hold alone
      canvasRef.current?.holdRun?.(on);
    };
    const held = plan.holdFirstFrame;
    // --- record-tap --- (S4.1) the hold let go: the run plays from its first frame, its beat grid and music bed starting over
    // with it (restartRun or Start began them before the hold, so they led the run by the recorder's start-up)
    const letGo = () => {
      holdRun(false);
      audioRef.current?.resetBeatGrid();
      audioRef.current?.getMusicBed().restart();
    };
    if (held) holdRun(true);
    if (plan.action === "restart-same-seed-then-record") {
      restartRun(false, { sameSeed: true });
      // --- record-tap --- (S4.1) the music bed waits for the held run: it starts over as the hold lets the run go (below)
      if (held) audioRef.current?.getMusicBed().stop();
    }
    const drawnBefore = canvasRef.current?.framesDrawn() ?? 0;
    clipRunRef.current = null; // --- clip-run --- (a new clip: no run put aside yet)
    clipSeenRef.current = { look: null, seed: null }; // (group 1 review, R4: and none seen playing under its recorder)
    taps.starting = true; // --- record-tap --- (until the recorder's start settles)
    taps.stopAsked = false;
    try {
      if (plan.action === "start-then-record") await start();
      recorderRef.current = recorderRef.current || new VideoRecorder(canvas);
      await audioRef.current?.start();
      // (the recorder copies the canvas as it is: a frame of the held start must be on it first – at most a few frames' wait)
      if (held) await waitForDrawnFrame(() => canvasRef.current?.framesDrawn() ?? Infinity, drawnBefore, 500);
      // --- plate-redesign --- (and a frame without the stage's preview of the head block: the clip's block is the compositor's)
      if (canvasRef.current?.prepareRecording?.()) await waitForDrawnFrame(() => canvasRef.current?.framesDrawn() ?? Infinity, canvasRef.current?.framesDrawn() ?? 0, 500);
    } catch (err) {
      if (held) letGo(); // --- record-tap --- (S4.1: only a hold of its own; a found run's hold is the finder's)
      taps.starting = false; // --- record-tap ---
      throw err;
    }
    const resolution = resolutionToSize(settings.recordingResolution);
    // The canvas starts the captions' clip clock here and keeps them clear of the text lines the recorder draws.
    canvasRef.current?.setRecording(true, resolution);
    setIsRecording(true);
    setRecordingError(false); // --- review fix (security-robustness) ---
    // --- review fix (security-robustness) --- a recorder that throws (it should resolve false) is a failed start too: the page
    // never stays in a "recording" state with nothing recording
    const ok = await recorderRef.current.startRecording({
      // --- review fix (recording-export) --- no preferred type: the recorder's own order (H.264 + AAC in MP4, else WebM)
      resolution,
      audioStream: audioRef.current?.getAudioStream() || null,
      textOverlay: { topText: settings.topText, bottomText: settings.bottomText, textSize: settings.textSize, watermarkText: settings.watermarkText },
      sourceFrames: () => canvasRef.current?.framesDrawn() ?? -1, // --- review fix (performance) --- each frame the canvas drew, copied once
      loopHud: () => withHudPicture(loopHudFrameOf(engineRef.current), canvasRef.current?.loopHudPicture?.()) /* --- hud-room --- */, // --- loop-foundation --- (drawn into every frame at export resolution)
      // --- low-findings --- each frame copied before the canvas' live watermark pass: the video's badge at export resolution, clear
      // of the frame's HUD, and the tiles over the letterbox bars too (the studio's canvas and a split-screen race's stage both tap)
      registerSourceTap: (tap) => canvasRef.current?.setRecordingTap?.(tap),
      // --- themes: the letterbox bars of the export continue the gradient / picture background
      backgroundColor: settings.backgroundColors[0],
      drawBackground: (c, width, height, crop) => canvasRef.current?.paintRecordingBackground(c, width, height, crop),
    }).catch((err: unknown) => {
      console.error("Failed to start recording:", err);
      return false;
    });
    // --- record-tap --- the start has settled: a Stop pressed meanwhile is applied below, once the clip's timers are set
    const stopAsked = taps.stopAsked;
    taps.starting = false;
    taps.stopAsked = false;
    if (!ok) {
      if (held) letGo(); // --- low-findings --- (--- record-tap --- S4.1: only a hold of its own)
      canvasRef.current?.setRecording(false);
      setIsRecording(false);
      setRecordingError(true); // --- review fix (security-robustness) --- (said under the canvas) --- free-watermark --- (no refusal any more)
      return;
    }
    // --- find-answers --- (round three S1.3) Record Video on a found run held at its start (Find on a run that played, then
    // the stage's Ready to start): the recorder has the run's first frame, and the run plays from it. It stayed paused, so the
    // clip was one frozen frame
    if (foundWaits) setIsPaused(false);
    // --- review fix (modes-gerald-odd) --- the clip is measured on the run's pace: the camera's slow motion stretches the real time
    // a run takes, so an unfinished run's clip is extended by the lag it added while recording (re-armed until it stops growing,
    // at most the whole clip at the slowest factor – a paused run adds none) and the finished effect below ends it as usual
    // (--- slow-motion --- with the Slow motion switch off the run plays in real time: no lag, no extension)
    const lag0 = canvasRef.current?.getSlowLagMs() ?? 0;
    const maxExtraMs = settings.slowMotion ? maxSlowLagMs(1000 * settings.recordingDuration, settings.slowMoOnNearMiss ? settings.slowMoFactor : undefined) : 0; // --- unlimited-sizes --- (a factor below the slider's stretches it more, bounded)
    let credited = 0;
    // --- loop-foundation --- the whole-loop cut (the sound loop feeds it every frame)
    loopRecordStartRef.current = performance.now();
    wholeLoopCutRef.current = wholeLoops ? new WholeLoopCut(settings.recordingDuration, 1 / 60) : null;
    // --- low-findings --- the recorder has the seam as its first frame: the run goes on from here, on the cut's clock; the
    // canvas notes the run's time of that first frame (data-loop-record-start-ms: 0, the seam). --- record-tap --- (S4.1) It
    // notes it for every recording (data-record-start-ms: 0 for a clip from the run's start), and a held run goes on from here
    const recordedCanvas = canvasRef.current?.getCanvas();
    const firstFrameMs = String(engineRef.current?.getElapsedMs() ?? -1);
    if (recordedCanvas) recordedCanvas.dataset.recordStartMs = firstFrameMs;
    if (recordedCanvas && wholeLoops) recordedCanvas.dataset.loopRecordStartMs = firstFrameMs;
    if (held) letGo();
    const onClipEnd = () => {
      // --- loop-foundation --- a whole-loop cut waiting for its seam just past the clip runs on to it
      const cut = wholeLoopCutRef.current;
      const waitMs = cut ? 1000 * cut.limitSec - (performance.now() - loopRecordStartRef.current) : 0;
      if (cut && waitMs > 5) {
        recordTimerRef.current = setTimeout(onClipEnd, waitMs);
        return;
      }
      // The run is already over and the page is still holding it (the winner banner, the escape replay, a finished
      // picture): the effect below stops the export once that hold is over instead of cutting it off here. The
      // fallback timer only matters if the hold never ends (the run paused by hand, say).
      if (engineRef.current?.isSimulationFinished() && (splitRunnerRef.current?.allFinished() ?? true)) { // --- split-screen --- (every arena's)
        recordTimerRef.current = setTimeout(() => void stopRecordingAndDownload(), END_HOLD_FALLBACK_MS);
        return;
      }
      const extra = Math.min(maxExtraMs - credited, (canvasRef.current?.getSlowLagMs() ?? 0) - lag0 - credited);
      if (extra > SLOW_LAG_MIN_MS) {
        credited += extra;
        recordTimerRef.current = setTimeout(onClipEnd, extra);
        return;
      }
      // --- recording-cut --- the clip stops here and its run goes on. Not said of a whole-loop cut, nor of a race (this engine is one arena)
      const look = themeLookRef.current;
      const engine = engineRef.current;
      void stopRecordingAndDownload(false, !cut && look.arenaCount < 2 && !!engine && clipCutsRun(look, clipCheckPageOf(engine), engine));
    };
    recordTimerRef.current = setTimeout(onClipEnd, 1000 * settings.recordingDuration);
    if (stopAsked) void stopRecordingAndDownload(); // --- record-tap --- (in the same task as the start's end: no Stop is dropped)
  }, [isRecording, isStarted, isPaused /* --- record-tap --- (S4.1) */, finished, recordingSupported, settings, start, stopRecordingAndDownload, restartRun, loopHudFrameOf, clipCheckPageOf /* --- recording-cut --- */]);

  // Stop the recording shortly after the run finishes.
  useEffect(() => {
    if (!isRecording || !finished) return;
    const id = setTimeout(() => void stopRecordingAndDownload(), 500);
    return () => clearTimeout(id);
  }, [isRecording, finished, stopRecordingAndDownload]);
  // --- split-screen --- the recorder films the canvas element it was made with: a race (or its end) brings another one, so
  // the next recording makes a new recorder – and one running now ends with its canvas.
  const splitCanvasOn = splitRender !== null;
  const splitCanvasOnRef = useRef(splitCanvasOn);
  useEffect(() => {
    if (splitCanvasOnRef.current === splitCanvasOn) return;
    splitCanvasOnRef.current = splitCanvasOn;
    if (isRecording) void stopRecordingAndDownload();
    recorderRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitCanvasOn]);
  // --- end split-screen ---

  /* ------------------------------------------------------------ fast export */
  // --- fast-render --- "Fast export" renders the clip offline (lib/recording/fastRender.ts): a fresh engine set up like the page's
  // for the current run's seed, drawn by a hidden instance of the canvas (fastRenderHost), encoded with WebCodecs and downloaded.
  // The page's run pauses meanwhile and resumes afterwards. Without WebCodecs (or a usable encoder) the button says so and
  // Record Video takes over.
  const fastRenderHost = useMemo(() => new FastRenderHost(), []);
  const [fastExport, setFastExport] = useState<FastExportState>({ status: "idle" });
  const [fastSupported, setFastSupported] = useState<boolean | null>(null);
  useEffect(() => setFastSupported(fastRenderSupported()), []);
  const fastAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => fastAbortRef.current?.abort(), []); // an export stops with the page
  // --- review fix (performance) --- a recording in progress stops with the page too (a client-side navigation keeps the window,
  // its timers and the MediaRecorder alive): its clip timer is cleared and the clip is discarded – no download from a page
  // that is gone. (The audio closes in the effect next to the engine's.)
  useEffect(
    () => () => {
      if (recordTimerRef.current) {
        clearTimeout(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      const recorder = recorderRef.current;
      if (recorder?.isRecording()) void recorder.stopRecording();
    },
    [],
  );
  const fastRunning = fastExport.status === "running";
  // --- batch-render --- a batch job for the next export: its seed, and the file handed back instead of downloaded (useBatchRender.ts)
  const batchExportRef = useRef<BatchExportRequest | null>(null);
  // --- review fix (recording-export) --- while a batch runs (the Batch block's or the viral bot's renders through it) nothing
  // else may put settings on the page: Import project, a dropped project, a saved preset, a mode card or a share code would be
  // rolled back by the batch's next job or by its restore at the end. Set by the batch itself as it starts and ends.
  const [batchActive, setBatchActive] = useState(false);
  const batchActiveRef = useRef(false);
  batchActiveRef.current = batchActive;
  // --- leave-guard --- (round three S3.3) while a clip is being made (a fast export, Record Video, a batch or the clip planner's
  // renders) a reload, a closed tab or a typed address asks first, in the browser's own words. Only meanwhile: a page with this
  // listener can be kept out of the back/forward cache. Never in the Windows app, where a prevented unload refuses to close or
  // reload the window without asking. (The site's own links and a Back within the site move inside the page: they are not asked.)
  const makingClip = fastRunning || isRecording || batchActive;
  useEffect(() => {
    if (!makingClip || isDesktopApp()) return;
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ""; // (older browsers ask only when it is set)
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [makingClip]);
  // --- end leave-guard ---
  // --- export-result --- (round four S2.2) A finished clip's result lies over the stage (studio/ExportResult.tsx) and the page
  // never scrolls for it: the fast export's card under the bar used to scroll the page to show itself (a 1280 × 720 laptop's
  // stage went under the header) and with a phone's sheet open it lay behind the panel. A new clip on its way (a fast export,
  // a batch's job, Record Video) takes the last result away; Copy link to this run is offered while the page's settings are
  // still the clip's.
  useEffect(() => {
    if (fastRunning || isRecording) setExportResult((last) => exportResultReducer(last, { type: "start" }));
  }, [fastRunning, isRecording]);
  // --- export-result --- (S2 review) ...and so does a run that begins (Start, Restart Simulation or New run on a finished run,
  // a mode picked and played), and a run that ends takes away a result of another run (another seed or other settings, as
  // after a Restart mid-run): an old result hid the next run's end on a phone (the dock yields to it) and lay over the next
  // run's canvas on a laptop. The fast export's own pause and resume start no run.
  const runWas = useRef({ started: false, finished: false });
  useEffect(() => {
    const was = runWas.current;
    runWas.current = { started: isStarted, finished };
    if (isStarted && !finished && (!was.started || was.finished)) setExportResult((last) => exportResultReducer(last, { type: "run" }));
    else if (isStarted && finished && !was.finished) {
      const seed = settings.arenaCount > 1 ? null : (engineRef.current?.getSeed() ?? null); // (the seed the run-end card's link carries)
      const linkKey = settingsToSearchParams(settings).toString();
      setExportResult((last) => exportResultReducer(last, { type: "ended", seed, linkKey }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStarted, finished]);
  const exportResultLinked = useMemo(() => exportResult !== null && settingsToSearchParams(settings).toString() === exportResult.linkKey, [exportResult, settings]);
  // --- whole-run-export --- (round four S2.3) `untilSec`: the length of the finished run the run-end card's Export this run
  // renders (only that caller passes it): the file lasts the whole run (lib/runLink.ts exportSecondsOf), never less than the
  // Clip Length. The bar's button hands its click event here and the batch nothing: both keep the Clip Length.
  // --- second-opening --- `opening`: a finished clip's run once more, with another line at its top (the export result's Same run,
  // other opening). Its seed, its length and its race are the first clip's, so the two files differ in that line alone. The line goes
  // to the hidden canvas (fastRenderCanvas.tsx): the page's settings, its stage and its address are never touched.
  const startFastExport = useCallback(async (untilSec?: number, opening?: { line: string; from: ExportResultState }) => {
    const batchJob = batchExportRef.current; // --- batch-render ---
    batchExportRef.current = null;
    const page = engineRef.current;
    if (!page || fastAbortRef.current || isRecording || isSearching) return;
    // --- free-watermark --- (was paywall-gate: the fast export is no longer refused – renderFast seals whether it is watermarked)
    const s = settings;
    // --- jdm-rhythm-runner --- a run played by hand needs its player: the export's fresh engine would run it with no input
    // (the button is off and says so; the batch render fails such a job with its own reason before it gets here).
    if (jdmRhythmPlayedByHand(s)) return;
    // --- split-screen --- the export renders one engine: a race is recorded with Record Video (a batch job says why it failed)
    if (s.arenaCount > 1) {
      batchJob?.settle({ error: t("Controls.splitFastExportNote") });
      return;
    }
    const resolution = resolutionToSize(s.recordingResolution);
    const fps = resolveFastExportFps(s.fastExportFps);
    const clipSec = opening?.from.run?.clipSec /* --- second-opening --- */ ?? (!batchJob && typeof untilSec === "number" ? exportSecondsOf(s.recordingDuration, untilSec) : s.recordingDuration); // --- whole-run-export ---
    // --- plate-redesign --- the progress counts to the finished run's own end (with the page's holds and the recorder's 0.5 s), not
    // to the Clip Length: a 9 s run in a 30 s clip counted to 1800 and jumped from a third to the end
    let expectedSec: number | undefined;
    if (!batchJob && typeof untilSec === "number") {
      const holds = fastExportEndHolds(page, teamsPlayRef.current);
      expectedSec = untilSec + (holds.preMs + holds.postMs + END_STOP_DELAY_MS) / 1000;
    }
    if (opening) expectedSec = opening.from.durationSec ?? undefined; // --- second-opening --- (the same run: as long as the first clip)
    if (!fastRenderSupported()) {
      setFastExport({ status: "fallback", reason: "webcodecs" });
      if (!opening) void toggleRecording();
      return;
    }
    const controller = new AbortController();
    fastAbortRef.current = controller;
    setFastExport({ status: "running", phase: "prepare", progress: 0, frame: 0, frames: expectedExportFrames(clipSec, expectedSec, fps), clipSec: 0, elapsedMs: 0 });
    if (!(await pickExportFormat(resolution.width, resolution.height, fps))) {
      fastAbortRef.current = null;
      setFastExport({ status: "fallback", reason: "codecs" });
      if (!opening) void toggleRecording(); // --- second-opening --- (a recording plays the page's own line)
      return;
    }
    const seed = opening?.from.seed /* --- second-opening --- */ ?? batchJob?.seed ?? page.getSeed(); // --- batch-render --- (a batch job renders its own seed)
    const resume = isStarted && !isPaused;
    if (resume) setIsPaused(true);
    // Everything the page engine got from its settings effects beyond the config and the mode's settings (initEngineForMode).
    const paintOptions = page.getPaintOptions();
    const paintBeat = {
      source: s.paintBeatSource,
      manualBpm: s.bpm,
      grid: activeBeats ? { bpm: activeBeats.beats.bpm, beatTimes: activeBeats.beats.beatTimes, duration: activeBeats.beats.duration } : null,
      offset: activeBeats?.offset ?? 0,
      loop: activeBeats?.loop ?? true,
    };
    const teamsPlay = teamsPlayRef.current;
    // The export's engine is new, so its race's run serial starts at 1: its cup table scores the race under the page's key.
    const raceKey = page.isRaceMode() ? runKey(RACE_RUN_PREFIX, page.getRaceView()) : undefined;
    const exportRaceKey = batchJob && raceKey ? `${RACE_RUN_PREFIX}:batch-${batchJob.key}` : (opening?.from.run?.raceKey /* --- second-opening --- */ ?? raceKey); // --- batch-render --- (a batch job's race is a race of its own)
    let lastProgress = 0;
    // --- video-beats --- the video background seeks to every exported frame (left out, with a note, when seeking is too slow)
    const videoLayerOn = await videoBeatsRef.current.prepareExport().catch(() => false);
    const exported: { engine: PhysicsEngine | null } = { engine: null }; // --- check-on-result --- (the export's own engine: in the last frame it knows whether its run had ended)
    try {
      const result = await renderFast({
        host: fastRenderHost,
        seed,
        createEngine: () => {
          const engine = new PhysicsEngine({ ...page.config });
          exported.engine = engine;
          engine.setSeed(seed);
          engine.setParticleStyle(s.particleStyle, particlePalette(s));
          engine.setPaintOptions(paintOptions);
          engine.setPaintBeat(paintBeat);
          engine.setOnBeat(videoBeatsRef.current.onBeatConfig); // --- video-beats --- the export's flights land on the same grid
          initEngineForMode(engine, s);
          return engine;
        },
        world: { width: page.config.width, height: page.config.height },
        resolution,
        durationSec: clipSec, // --- whole-run-export --- (the Clip Length, or a finished run's whole length)
        expectedSec, // --- plate-redesign ---
        slowMoStretch: s.slowMoOnNearMiss && s.slowMotion ? slowMoStretchOf(Math.max(0, s.slowMoFactor), 1000 * clipSec) : 1, // --- unlimited-sizes --- (1 / the factor from the slider's minimum up, as always; below it the bounded lag, so 0 stays finite) // --- review fix (modes-gerald-odd) --- (the clip is extended by the slow motion's lag) --- slow-motion --- (none with the switch off: the stored setting AND the switch)
        fps,
        audio: audioRef.current,
        endHolds: (engine) => fastExportEndHolds(engine, teamsPlay),
        raceKey: exportRaceKey, // --- batch-render ---
        opening: opening?.line, // --- second-opening ---
        textOverlay: { topText: s.topText, bottomText: s.bottomText, textSize: s.textSize, watermarkText: s.watermarkText },
        backgroundColor: s.backgroundColors[0],
        onProgress: (p) => {
          const now = performance.now();
          if (p.phase === "frames" && now - lastProgress < FAST_PROGRESS_MS) return;
          lastProgress = now;
          setFastExport({ status: "running", ...p });
        },
        signal: controller.signal,
        beforeFrame: videoLayerOn ? videoBeatsRef.current.exportFrame : undefined, // --- video-beats ---
        wholeLoops: s.exportWholeLoops, // --- loop-foundation --- (a looping run: whole cycles)
        loopHud: loopHudRef.current.spec ? (engine) => loopHudFrameOf(engine, opening?.line) : undefined, // --- loop-foundation ---
      });
      batchJob?.settle(result ? { result, kit: clipKitRef.current(s, exported.engine) /* --- post-kit --- */ } : { cancelled: true }); // --- batch-render --- the batch names, downloads and zips its files
      const fileBase = opening ? OPENING_BASE_NAME : EXPORT_BASE_NAME; // --- second-opening --- (two files to tell apart)
      if (!result) {
        setFastExport({ status: "cancelled" });
        if (opening) setExportResult((last) => last ?? opening.from); // --- second-opening --- (the first clip's result is back: that file is made)
      } else {
        if (!batchJob) downloadExport(result.blob, result.format.extension, fileBase); // --- batch-render --- (not for a batch job)
        if (!batchJob) trackClipExport({ kind: "fast", mode: s.mode, res: s.recordingResolution, secs: result.durationSec, watermark: result.watermarked ? "free" : "pro" }); // --- analytics --- (a batch counts its ZIP instead)
        if (!batchJob) offerPublishClip({ blob: result.blob, name: `${fileBase}.${result.format.extension}`, source: "fast", durationSec: result.durationSec, mode: s.mode, seed, words: madeClipWords({ mode: s.mode, seed }, lastMadeRef.current) /* --- words-from-clip --- (closing fix) */, loopCaption: loopCaptionContext(s) /* --- low-findings --- */, game: labGameOf(s) /* --- lab-stage-name --- (round four follow-ups) */, beats: beatsOfExport({ durationSec: result.durationSec, mode: s.mode, firstImpactSec: result.features ? measuredFirstImpactSec(result.features) : null, runEndSec: result.runEndSec ?? null, seamlessLoop: wholeLoopExport(result.loopCycles) }) /* --- cut-keeps-ending --- (review fix: a whole cycle at least, as the export line counts loops) */, ...clipKitRef.current(s, exported.engine), watermarked: result.watermarked /* --- post-kit --- */, verdictSec: result.verdictSec, ...(opening ? { question: opening.line, words: openedWith(madeClipWords({ mode: s.mode, seed }, lastMadeRef.current), opening.line) } : {}) /* --- second-opening --- (its words open with its own line) */ }); // --- social-publish --- (a batch job's clip is offered by the batch, under its name)
        const done: Extract<FastExportState, { status: "done" }> = { status: "done", durationSec: result.durationSec, wallMs: result.wallMs, extension: result.format.extension, bytes: result.blob.size, digest: result.digest, loopCycles: result.loopCycles, loopCycleSec: result.loopCycleSec, loudnessGainDb: result.loudnessGainDb /* --- loop-foundation --- */, laggedFrames: result.laggedFrames /* --- slow-motion --- */ };
        setFastExport(done);
        const own = ownQuestionRef.current(s, exported.engine); // --- fight-question ---
        setExportResult((last) => exportResultReducer(last, { type: "fast", batch: !!batchJob, done, blob: result.blob, seed, linkKey: settingsToSearchParams(s).toString(), watermarked: result.watermarked, runEnd: typeof untilSec === "number" || !!opening /* --- second-opening --- (its button is gone, as that card's) */, cut: !batchJob && !!exported.engine && clipCutsRun(s, clipCheckPageOf(page), exported.engine) /* --- check-on-result --- */, run: { clipSec, raceKey: exportRaceKey, own /* --- fight-question --- */ }, opening: opening?.line /* --- second-opening --- */ })); // --- export-result --- (a batch's clip sets none)
      }
    } catch (err) {
      batchJob?.settle({ error: err instanceof Error ? err.message : String(err) }); // --- batch-render ---
      if (opening) setExportResult((last) => last ?? opening.from); // --- second-opening ---
      if (err instanceof FastRenderUnsupportedError) setFastExport({ status: "fallback", reason: "codecs" }); // --- free-watermark --- (no refusal to turn into the Unlock dialog any more)
      else {
        console.warn("Fast export failed:", err);
        setFastExport({ status: "error", message: err instanceof Error ? err.message : String(err) });
      }
    } finally {
      fastAbortRef.current = null;
      videoBeatsRef.current.finishExport(); // --- video-beats ---
      if (resume) setIsPaused(false);
    }
  }, [settings, isRecording, isSearching, isStarted, isPaused, activeBeats, fastRenderHost, initEngineForMode, toggleRecording, t, loopHudFrameOf /* --- loop-foundation --- */, clipCheckPageOf /* --- check-on-result --- */]); // --- split-screen --- (t: a race refuses the export with the panel's note)
  const cancelFastExport = useCallback(() => fastAbortRef.current?.abort(), []);
  // --- end fast-render ---
  // --- mode-thumbnails --- the still camera of the mode cards' pictures and the viral bot's covers (useHeroStill.ts): the page's
  // settings and seed rendered offline on the fast export's canvas, stepped to a second of the run (window.__jumpingBallsStill).
  // The engine is set up as the fast export sets up its own (startFastExport's createEngine).
  useHeroStill({
    host: fastRenderHost,
    getEngine: () => engineRef.current,
    mode: settings.mode,
    busy: isRecording ? "A recording is running." : isSearching ? "Find Simulation is searching." : fastRunning ? "A fast export is running." : null,
    createEngine: (seed) => {
      const page = engineRef.current;
      if (!page) throw new Error("The simulator is not ready yet.");
      const s = settings;
      const engine = new PhysicsEngine({ ...page.config });
      engine.setSeed(seed);
      engine.setParticleStyle(s.particleStyle, particlePalette(s));
      engine.setPaintOptions(page.getPaintOptions());
      engine.setPaintBeat({
        source: s.paintBeatSource,
        manualBpm: s.bpm,
        grid: activeBeats ? { bpm: activeBeats.beats.bpm, beatTimes: activeBeats.beats.beatTimes, duration: activeBeats.beats.duration } : null,
        offset: activeBeats?.offset ?? 0,
        loop: activeBeats?.loop ?? true,
      });
      engine.setOnBeat(videoBeatsRef.current.onBeatConfig);
      initEngineForMode(engine, s);
      return engine;
    },
  });
  // --- end mode-thumbnails ---

  /* ------------------------------------------------------------ custom media */

  const onBallImageUpload = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setBallImage((e.target?.result as string) || null);
      setBallEmoji(null);
    };
    reader.readAsDataURL(file);
  }, []);

  // --- review fix (security-robustness) --- the media uploads resolve whether the file was loaded (an imported project counts
  // the ones that were not) and take `quiet` for that import, which reports them in its own status line instead of an alert
  const onWallBreakSoundUpload = useCallback(
    async (file: File, options?: MediaUploadOptions): Promise<boolean> => {
      const uploadId = ++wallBreakUploadIdRef.current;
      // --- review fix (audio) --- a clip the browser cannot decode is refused here (like the song and the music track)
      // instead of silently leaving every wall break on the default sound
      try {
        await audioRef.current?.decodeAudio(await file.arrayBuffer());
      } catch (err) {
        if (uploadId !== wallBreakUploadIdRef.current) return true; // a newer upload replaced this one
        console.warn("Failed to decode the wall-break sound:", err);
        if (!options?.quiet) alert(t("Controls.wallBreakDecodeError"));
        return false;
      }
      if (uploadId !== wallBreakUploadIdRef.current) return true;
      if (wallBreakObjectUrlRef.current) URL.revokeObjectURL(wallBreakObjectUrlRef.current);
      const url = URL.createObjectURL(file);
      wallBreakObjectUrlRef.current = url;
      setCustomWallBreakName(file.name);
      projectUploadsRef.current.wallBreakSound = file; // --- project-files ---
      update({ wallBreakSound: url });
      return true;
    },
    [t, update],
  );

  const onHitSampleUpload = useCallback(
    (file: File) => {
      if (hitSampleObjectUrlRef.current) URL.revokeObjectURL(hitSampleObjectUrlRef.current);
      const url = URL.createObjectURL(file);
      hitSampleObjectUrlRef.current = url;
      setCustomHitSample({ name: file.name, url });
      projectUploadsRef.current.hitSample = file; // --- project-files ---
      update({ hitSampleId: CUSTOM_HIT_SAMPLE_ID, hitSoundMode: "sample" });
    },
    [update],
  );

  /**
   * Picture Paint: detects the beat grid of a decoded song in idle slices (lib/audio/beats.ts). A newer song in
   * the same slot cancels the running analysis; null clears the slot.
   */
  const analyzeSong = useCallback((slot: "music" | "slice", buffer: AudioBuffer | null) => {
    beatAbortRef.current[slot]?.abort();
    beatAbortRef.current[slot] = null;
    const setBeats = slot === "music" ? setMusicBeats : setSliceBeats;
    setBeats(null);
    if (!buffer) return;
    const controller = new AbortController();
    beatAbortRef.current[slot] = controller;
    setBeatJobs((n) => n + 1);
    analyzeBeatsAsync(buffer, {}, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setBeats(result);
      })
      .catch((err) => {
        if (!controller.signal.aborted) console.error("Beat analysis failed:", err);
      })
      .finally(() => {
        if (beatAbortRef.current[slot] === controller) beatAbortRef.current[slot] = null;
        setBeatJobs((n) => n - 1);
      });
  }, []);

  const onSliceSongUpload = useCallback(
    async (file: File, options?: MediaUploadOptions): Promise<boolean> => {
      const audio = audioRef.current;
      if (!audio) return false;
      const uploadId = ++sliceUploadIdRef.current;
      setSliceSongLoading(true);
      try {
        const buffer = await audio.decodeAudio(await file.arrayBuffer());
        if (uploadId !== sliceUploadIdRef.current) return true; // a newer upload replaced this one
        audio.getSlicer().setBuffer(buffer);
        analyzeSong("slice", buffer);
        setSliceSongInfo({ name: file.name, duration: buffer.duration });
        projectUploadsRef.current.sliceSong = file; // --- project-files ---
        update({ sliceSong: true });
        return true;
      } catch (err) {
        if (uploadId !== sliceUploadIdRef.current) return true;
        console.error("Failed to decode song for the slicer:", err);
        if (!options?.quiet) alert(t("Controls.sliceDecodeError"));
        return false;
      } finally {
        if (uploadId === sliceUploadIdRef.current) setSliceSongLoading(false);
      }
    },
    [t, update, analyzeSong],
  );

  const onSliceSongClear = useCallback(() => {
    sliceUploadIdRef.current++;
    audioRef.current?.getSlicer().setBuffer(null);
    analyzeSong("slice", null);
    setSliceSongInfo(null);
    setSliceSongLoading(false);
  }, [analyzeSong]);

  const onMusicUpload = useCallback(
    async (file: File, options?: MediaUploadOptions): Promise<boolean> => {
      const audio = audioRef.current;
      if (!audio) return false;
      const uploadId = ++musicUploadIdRef.current;
      setMusicLoading(true);
      try {
        const buffer = await audio.decodeAudio(await file.arrayBuffer());
        if (uploadId !== musicUploadIdRef.current) return true; // a newer upload replaced this one
        audio.getMusicBed().setBuffer(buffer);
        analyzeSong("music", buffer);
        setMusicTrack({ name: file.name, duration: buffer.duration });
        projectUploadsRef.current.musicBed = file; // --- project-files ---
        return true;
      } catch (err) {
        if (uploadId !== musicUploadIdRef.current) return true;
        console.error("Failed to decode the music track:", err);
        if (!options?.quiet) alert(t("Controls.musicDecodeError"));
        return false;
      } finally {
        if (uploadId === musicUploadIdRef.current) setMusicLoading(false);
      }
    },
    [t, analyzeSong],
  );

  const onMusicRemove = useCallback(() => {
    musicUploadIdRef.current++;
    audioRef.current?.getMusicBed().setBuffer(null);
    analyzeSong("music", null);
    setMusicTrack(null);
    setMusicLoading(false);
  }, [analyzeSong]);

  const getMusicDuckGain = useCallback(() => audioRef.current?.getMusicBed().getDuckGain() ?? 1, []);

  /** Picture Paint: the picture is decoded once here (so a file that is not a picture is refused) and kept as a data: URL. */
  const onPaintPictureUpload = useCallback(
    (file: File) => {
      const reject = () => alert(t("Controls.paintPictureError"));
      if (!file.type.startsWith("image/")) {
        reject();
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const url = e.target?.result;
        if (typeof url !== "string") {
          reject();
          return;
        }
        const img = new Image();
        img.onload = () => setPaintPicture({ name: file.name, url });
        img.onerror = reject;
        img.src = url;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    },
    [t],
  );

  const onPaintPictureRemove = useCallback(() => setPaintPicture(null), []);

  // --- themes: the background picture is decoded once here (a file that is not a picture is refused) and kept as a data: URL
  const onBackgroundImageUpload = useCallback(
    (file: File) => {
      const reject = () => alert(t("Controls.themeBgError"));
      if (!file.type.startsWith("image/")) {
        reject();
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const url = e.target?.result;
        if (typeof url !== "string") {
          reject();
          return;
        }
        const img = new Image();
        img.onload = () => {
          setBackgroundImage({ name: file.name, url });
          update({ backgroundType: "image" });
        };
        img.onerror = reject;
        img.src = url;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    },
    [t, update],
  );
  // Removing the picture falls back to the picked theme's background (or the plain solid one).
  const onBackgroundImageRemove = useCallback(() => {
    setBackgroundImage(null);
    setSettings((prev) => (prev.backgroundType === "image" ? { ...prev, backgroundType: themeById(prev.themeId)?.background.type ?? "solid" } : prev));
  }, []);
  const themeImage = useMemo<ThemeImageProps>(() => ({ image: backgroundImage, onUpload: onBackgroundImageUpload, onRemove: onBackgroundImageRemove }), [backgroundImage, onBackgroundImageUpload, onBackgroundImageRemove]);
  // --- end themes

  const onCustomSoundSelect = useCallback(async (id: string | null) => {
    if (!id) {
      audioRef.current?.clearCustomNotes();
      setCustomSoundId(null);
      setCustomSoundNoteCount(0);
      setCustomMidiName(null);
      return;
    }
    const song = SONGS.find((sng) => sng.id === id);
    if (!song) return;
    setCustomSoundId(id);
    setCustomMidiName(null);
    setCustomSoundLoading(true);
    try {
      const notes = await loadMidiFrequencies(song.file);
      audioRef.current?.setCustomNotes(notes);
      setCustomSoundNoteCount(notes.length);
    } catch (err) {
      console.error("Failed to load MIDI file:", err);
      setCustomSoundId(null);
      setCustomSoundNoteCount(0);
      audioRef.current?.clearCustomNotes();
    } finally {
      setCustomSoundLoading(false);
    }
  }, []);

  const onCustomMidiUpload = useCallback(
    async (file: File, options?: MediaUploadOptions): Promise<boolean> => {
      setCustomSoundLoading(true);
      setCustomSoundId("custom-upload");
      setCustomMidiName(file.name);
      try {
        const notes = parseMidiToFrequencies(await file.arrayBuffer());
        audioRef.current?.setCustomNotes(notes);
        setCustomSoundNoteCount(notes.length);
        projectUploadsRef.current.midi = file; // --- project-files ---
        return true;
      } catch (err) {
        console.error("Failed to parse uploaded MIDI file:", err);
        if (!options?.quiet) alert(t("Controls.midiParseError"));
        setCustomSoundId(null);
        setCustomMidiName(null);
        setCustomSoundNoteCount(0);
        audioRef.current?.clearCustomNotes();
        return false;
      } finally {
        setCustomSoundLoading(false);
      }
    },
    [t],
  );

  /* ------------------------------------------------------------ presets */

  // --- kept-run --- (round five S3.1) A saved preset and a project file keep the run pinned on the page. What they keep is
  // the seed the page's links carry right now (currentLinkSeed, declared below with the address's seed and read here through
  // a ref: a found run, a link's or a planned clip's seed, never one of a split-screen race or a daily challenge). What they
  // give back is pinned once the preset's or the project's settings are on the page: about sixty effects let a pinned seed go
  // when a setting makes another run, so the seed waits in a ref for the effect after pinBotSeed, as a picker card's does.
  const keptRunSeedRef = useRef<() => number | null>(() => null);
  const keptRunPinRef = useRef<number | null>(null);
  const [keptRunTick, setKeptRunTick] = useState(0);
  const pinKeptRun = useCallback((seed: number) => {
    keptRunPinRef.current = seed;
    setKeptRunTick((n) => n + 1); // (the effect runs even when the loaded settings are the page's own)
  }, []);
  // --- end kept-run ---

  const onSavePreset = useCallback(
    (name: string) => {
      const next = { ...presets, [name]: { ...settings } };
      setPresets(next);
      savePresets(next);
      // --- kept-run --- its run beside it; a save with no run pinned drops the run an older preset of this name kept
      setPresetRuns(savePresetRun(name, keptRunSeedRef.current()));
    },
    [presets, settings],
  );

  // --- project-files --- a saved preset, an imported project and a share code all load their settings through here
  const loadPresetSettings = useCallback(
    (preset: Partial<SimulatorSettings>) => {
      if (recorderRef.current?.isRecording()) void stopRecordingRef.current?.(true); // --- record-tap --- (round three S3.3) Reset All, a preset or an Undo across modes ends a recording at the tap, as a mode change does
      finderAbortRef.current?.abort();
      finderAbortRef.current = null;
      setIsSearching(false);
      setSearchResult(null);
      // A preset saved with an uploaded clip can only use it while that upload is still in memory: the custom hit sample and
      // the uploaded wall-break sound stay while they are the page's live uploads (--- batch-render --- every batch job and the
      // batch's return to the page's own settings come through here too).
      const loaded = presetToLiveSettings(preset, { hitSample: !!customHitSample, wallBreakSound: wallBreakObjectUrlRef.current });
      setSettings(loaded);
      const engine = engineRef.current;
      if (engine) {
        engine.setConfig({
          gravity: loaded.gravity,
          bounce: loaded.bounce,
          ballSpeed: loaded.ballSpeed,
          rotationSpeed: loaded.rotationEnabled ? loaded.rotationSpeed : 0,
          wallCount: loaded.wallCount,
          gapSize: loaded.gapSize,
          ballColor: loaded.ballColor,
          ballRadius: loaded.ballRadius,
          twoBalls: loaded.twoBalls,
          ballColor2: loaded.ballColor2,
          ballCount: effectiveBallCount(loaded), // --- teams ---
          ...physicsExtrasOf(loaded),
          ...ballInteractionOf(loaded),
          timeline: engineTimelineOf(loaded), // --- timeline --- (the preset's run starts from its own keyframes' values)
        });
        initEngineForMode(engine, loaded);
      }
      audioRef.current?.getSlicer().reset();
      setIsStarted(false);
      setIsPaused(false);
      setFinished(false);
    },
    [customHitSample, initEngineForMode],
  );

  // --- studio-undo --- Reset All, and Undo back across a mode switch. --- plate-redesign --- What comes back in a theme (the start look)
  // is no longer a page whose visitor chose a look without one
  const applySettings = useCallback(
    (next: SimulatorSettings) => {
      loadPresetSettings(next);
      if (next.themeId) lookChosen(next.themeId);
    },
    [loadPresetSettings, lookChosen],
  );

  const onLoadPreset = useCallback(
    (name: string) => {
      if (batchActiveRef.current) return; // --- review fix (recording-export) --- (the Load buttons are off meanwhile)
      const preset = presets[name];
      if (!preset) return;
      loadPresetSettings(preset);
      lookChosen(preset.themeId); // --- plate-redesign --- (the visitor's own look, saved in Spectrum too: a mode change keeps it)
      // --- kept-run --- the run it was saved on, pinned after its settings (here, not in loadPresetSettings: a share code, an
      // imported project and a batch job load through that function too); a preset saved with no run loads as it always did
      const seed = presetRunOf(presetRuns, name);
      if (seed !== null) pinKeptRun(seed);
    },
    [presets, presetRuns, loadPresetSettings, lookChosen, pinKeptRun],
  );

  const onDeletePreset = useCallback(
    (name: string) => {
      const next = { ...presets };
      delete next[name];
      setPresets(next);
      savePresets(next);
      setPresetRuns(dropPresetRun(name)); // --- kept-run ---
    },
    [presets],
  );

  // --- orb-grid --- a Bouncing Orbs preset (the Presets group): another mode switches over first (from Bouncing Orbs' defaults,
  // like a mode card), then the preset's field, look and sound apply – the field restarts the run and drops a found seed
  const applyOrbGridPreset = useCallback(
    (fields: OrbGridFields) => {
      if (batchActiveRef.current) return; // (no preset loads while a batch runs)
      if (settings.mode !== "orbGrid") changeMode("orbGrid");
      update(fields);
    },
    [settings.mode, changeMode, update],
  );

  // --- project-files --- Export / Import project (the settings plus the media in memory) and the short ?c= share codes
  const projectFiles = useProjectFiles({
    settings,
    uploads: projectUploadsRef,
    media: {
      ballImage,
      ballEmoji,
      customHitSampleName: customHitSample?.name ?? null,
      customWallBreakName,
      sliceSongName: sliceSongInfo?.name ?? null,
      musicTrackName: musicTrack?.name ?? null,
      customSoundId,
      customMidiName,
      paintPicture,
      backgroundImage,
      beatMediaName: videoBeats.mediaName, // --- video-beats ---
    },
    actions: {
      loadSettings: (project) => {
        loadPresetSettings(project);
        lookChosen(project.themeId); // --- plate-redesign --- (a project file is a look somebody saved, as a preset is)
      },
      update,
      setBallImage,
      setBallEmoji,
      setPaintPicture,
      setBackgroundImage,
      onHitSampleUpload,
      onWallBreakSoundUpload,
      onSliceSongUpload,
      onSliceSongClear,
      onMusicUpload,
      onMusicRemove,
      onCustomMidiUpload,
      onCustomSoundSelect,
      onBeatMediaUpload: videoBeats.onImport, // --- video-beats ---
      pinSeed: pinKeptRun, // --- kept-run --- (the project's run, once its settings and media are on the page)
    },
    runSeed: () => keptRunSeedRef.current(), // --- kept-run --- (the run an exported project keeps)
    locked: batchActive || fastRunning, // --- review fix (recording-export) --- (refused with a status line meanwhile)
  });
  // --- review fix (recording-export) --- (a share code decoded while a batch runs is not put over the batch's settings)
  const shareCode = useShareCodeLoader(searchParams.toString(), (shared) => {
    trackShareOpen("code"); // --- analytics --- (a share link that decoded: how the studio was reached)
    if (!batchActiveRef.current) {
      loadPresetSettings(shared);
      repinLinkSeed.current = true; // --- run-link --- (the code's settings let a pinned seed go: the link's seed is pinned again after them)
    }
  });
  const shortShareLink = useShortShareLink(settings);
  // --- end project-files ---
  // --- batch-render --- a batch that puts other settings on the page drops a found simulation on the way (the preset loader
  // clears the result, the physics effects the seed): the batch keeps its seed and result as it starts and, once the page has
  // its own settings again, sets the found run up once more – exactly as Find Simulation left it (paused at its start)
  const keepFoundSimulation = useCallback(() => {
    const found = searchResult?.found ? searchResult : null;
    const seed = engineRef.current?.getSeed();
    if (!found || seed === undefined) return null;
    return () => {
      const engine = engineRef.current;
      if (!engine) return;
      const own = themeLookRef.current; // the page's settings as committed (the batch waited for its effects)
      engine.setSeed(seed);
      setFinished(false);
      setIsPaused(true);
      audioRef.current?.resetCustomNoteIndex();
      audioRef.current?.getSlicer().reset();
      audioRef.current?.resetBeatGrid();
      audioRef.current?.getMusicBed().stop();
      engine.setConfig({ ballRadius: own.ballRadius });
      initEngineForMode(engine, own);
      setSearchResult(found);
    };
  }, [searchResult, initEngineForMode]);
  // --- batch-render --- the Batch block of the Recording section: the fast export job after job, each with its seed, link,
  // mode or swept value put on the page first (loadPresetSettings / changeMode); the page gets its settings back afterwards
  const batchRender = useBatchRender({
    settings,
    exportRef: batchExportRef,
    startFastExport,
    applySettings: loadPresetSettings,
    keepFound: keepFoundSimulation,
    changeMode,
    update,
    pageRunning: isStarted && !isPaused,
    setPaused: setIsPaused,
    fastExport,
    supported: fastSupported,
    disabled: isRecording || isSearching || fastRunning || !engineReady || projectFiles.panel.busy === "import" || settings.arenaCount > 1, // --- split-screen --- (not during a race)
    onRunningChange: setBatchActive, // --- review fix (recording-export) ---
  });
  // --- end batch-render ---
  // --- viral-bot --- the Viral video bot block after the Batch block: it plans clips (lib/bot/planner.ts) in this page's
  // world, opens one on the page (its settings, its melody and – pinned like a found simulation – its seed) and renders a
  // plan through the batch renderer; a link's `seed=` (the bot's share links carry one) pins the page's first run on it
  // --- run-link --- the seed the engine has pinned, as the page last read it (below: the address and the share link carry it)
  const [pinnedSeed, setPinnedSeed] = useState<number | null>(null);
  const pinBotSeed = useCallback(
    (seed: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      const own = themeLookRef.current; // the page's settings as committed
      engine.setSeed(seed);
      setPinnedSeed(engine.getPinnedSeed()); // --- make-clip --- (E1 review) read at once, so a made clip shows "Another clip" in the same render its "Making" ends
      setFinished(false);
      audioRef.current?.resetCustomNoteIndex();
      audioRef.current?.getSlicer().reset();
      audioRef.current?.resetBeatGrid();
      audioRef.current?.getMusicBed().stop();
      engine.setConfig({ ballRadius: own.ballRadius });
      initEngineForMode(engine, own);
    },
    [initEngineForMode],
  );
  const botLocale = useLocale();
  const botMessages = useMessages() as Record<string, unknown>;
  const botNames = useMemo(() => botModeNames(botMessages), [botMessages]); // --- bot-templates --- (studio2 review round 2, 25)
  // --- make-clip-start --- (round two A7) a start clip's Find, the page's own search (set below, once runFinderWith is made)
  const makeFindRef = useRef<((find: MakeClipFind, signal: AbortSignal) => Promise<number | null>) | null>(null);
  const viralBot = useViralBot({
    locale: isBotLocale(botLocale) ? botLocale : "en",
    copy: (botMessages.ViralBot ?? {}) as BotCopy,
    modeNames: botNames, // --- bot-templates --- (the files name a template's clips as the panel does)
    // --- split-screen --- during a race the page's engine has the first arena's world: the bot's clips play in the single view's
    getWorld: () => splitRunnerRef.current?.canvasSize() ?? (engineRef.current ? { width: engineRef.current.config.width, height: engineRef.current.config.height } : null),
    applySettings: loadPresetSettings,
    onClipOnPage: (clip) => setClipFind(clipFindTarget(clip.settings, clip.timing.clipSec)), // --- find-target-follows --- (1.21.1)
    selectMelody: onCustomSoundSelect,
    currentMelody: customSoundId,
    pinSeed: pinBotSeed,
    findRun: (find, signal) => makeFindRef.current?.(find, signal) ?? Promise.resolve(null), // --- make-clip-start ---
    // --- make-clip-start --- (A-g4 review) what a start clip that finds nothing, or is stopped, puts back; Paint's picture, which
    // the start look has not (a picture run never ends, so Find would find nothing), comes off for the search
    currentSettings: settings,
    plainLookChosen: () => plainLookChosenRef.current, // --- plate-redesign ---
    currentSeed: () => engineRef.current?.getPinnedSeed() ?? null,
    clearExtras: (mode) => {
      const picture = paintPicture;
      if (mode !== "paint" || !picture) return () => {};
      setPaintPicture(null);
      return () => setPaintPicture(picture);
    },
    // --- end make-clip-start ---
    runJobs: batchRender.runJobs,
    stopBatch: batchRender.panel.onStop,
    batchRun: batchRender.panel.run,
    jobProgress: batchRender.panel.jobProgress,
    supported: fastSupported,
    disabled: isRecording || isSearching || fastRunning || !engineReady || projectFiles.panel.busy === "import" || batchRender.running || settings.arenaCount > 1, // --- split-screen --- (its renders go through the batch, which is off during a race)
    splitRace: settings.arenaCount > 1, // --- split-screen ---
  });
  lastMadeRef.current = viralBot.lastMade; // --- words-from-clip --- (closing fix)
  // The link's seed is read in the first render: the URL mirror (settingsToSearchParams, which has no seed) replaces the
  // address before the engine is ready, and useSearchParams follows it.
  const [urlSeed] = useState(() => parseSeed(searchParams.get("seed")));
  const urlSeedPinned = useRef(false);
  useEffect(() => {
    if (!engineReady || urlSeedPinned.current) return;
    urlSeedPinned.current = true;
    if (urlSeed !== null) pinBotSeed(urlSeed);
    // --- first-run-seed --- (round four S2.3) a first run with no seed pinned plays the run its seed names: the engine was
    // set up in an 800 × 600 world before the canvas measured the stage (800 × 450, a phone's 450 × 450), and the canvas's
    // first measure sets the world without a new set-up, so Last One In's first runs played in a mis-sized world and Copy
    // link to this run, Export this run and the seed's own link replayed another run. Set up once more on the same seed in
    // the measured world (the canvas's effect ran before this one), as the pinned path above and Restart's sameSeed do; the
    // seed stays unpinned. Never under a daily challenge's seed (pinned after this) nor in a split-screen race (its arenas
    // keep their seeds); a ?c= code's settings arrive later and set the engine up again in the measured world themselves.
    else {
      const engine = engineRef.current;
      const own = themeLookRef.current;
      if (engine && engine.getPinnedSeed() === null && own.arenaCount < 2 && !dailyAtLoad) {
        const seed = engine.getSeed();
        engine.setSeed(seed);
        engine.setConfig({ ballRadius: own.ballRadius });
        initEngineForMode(engine, own);
        engine.setSeed(null);
      }
    }
    // --- end first-run-seed ---
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineReady]);
  // --- run-link --- a ?c= link with a seed: the code's settings arrive after the seed was pinned, and the effects above let a
  // pinned seed go on a change that makes another run; the link's seed is pinned again after them (this effect runs later)
  const repinLinkSeed = useRef(false);
  useEffect(() => {
    if (!repinLinkSeed.current || !engineReady) return;
    repinLinkSeed.current = false;
    if (urlSeed !== null) pinBotSeed(urlSeed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, engineReady]);
  // --- card-looks --- a picker card's seed, pinned once its look is on the page (after the effects above that let a pinned seed
  // go when a setting makes another run, as the link's seed is)
  const cardSeedRef = useRef<number | null>(null);
  useEffect(() => {
    const seed = cardSeedRef.current;
    if (seed === null || !engineReady) return;
    cardSeedRef.current = null;
    pinBotSeed(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, engineReady]);
  // --- kept-run --- (round five S3.1) the run of a loaded preset or an imported project, pinned once its settings are on the
  // page (after the effects above, like a card's seed). A split-screen race keeps its arenas' seeds in its settings, so a
  // seed that comes with one (a file written by hand) is not pinned.
  useEffect(() => {
    const seed = keptRunPinRef.current;
    if (seed === null || !engineReady) return;
    keptRunPinRef.current = null;
    if (themeLookRef.current.arenaCount < 2) pinBotSeed(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keptRunTick, settings, engineReady]);
  // --- end viral-bot ---
  // --- daily-gallery --- the daily challenge on the page (after the page's seed effects: its seed is pinned last)
  const daily = useDailyChallenge({
    initial: dailyAtLoad,
    settings,
    engineReady,
    getEngine: () => engineRef.current,
    applySettings: loadPresetSettings,
    pinSeed: pinBotSeed,
    isStarted,
    finished,
  });
  // --- end daily-gallery ---

  // --- run-link --- the seed the address and the share link carry (lib/runLink.ts): the engine's pinned seed (a found run, a
  // link's or the clip planner's seed; a setting that makes another run lets it go), and the link's own until the page has
  // pinned it. The engine is read every 400 ms and after each settings change, and the address is written after the settings
  // mirror and the daily challenge's marker (both above), so a reload, a bookmark and the language switch keep the run.
  useEffect(() => {
    const read = () => setPinnedSeed(engineRef.current?.getPinnedSeed() ?? null);
    read();
    const id = window.setInterval(read, 400);
    return () => window.clearInterval(id);
  }, [engineReady]);
  const dailyOn = !!daily.active;
  const currentLinkSeed = useCallback(
    () => (urlSeedPinned.current ? linkSeedOf({ pinned: engineRef.current?.getPinnedSeed() ?? null, arenaCount: settings.arenaCount, daily: dailyOn }) : urlSeed),
    [settings.arenaCount, dailyOn, urlSeed],
  );
  // --- kept-run --- (round five S3.1) what a saved preset and an exported project keep (above, at the presets), and what the
  // Saved Presets block says: the presets that keep a run, and whether Save would keep one now (the pinned seed as the page
  // last read it, by the rule of the page's links)
  keptRunSeedRef.current = currentLinkSeed;
  const presetsWithRun = useMemo(() => Object.keys(presets).filter((name) => presetRunOf(presetRuns, name) !== null), [presets, presetRuns]);
  const presetKeepsRun = linkSeedOf({ pinned: pinnedSeed, arenaCount: settings.arenaCount, daily: dailyOn }) !== null;
  // --- end kept-run ---
  useEffect(() => {
    if (!onStudioAddress()) return; // --- card-looks --- (the studio's own address only)
    const now = window.location.search.replace(/^\?/, "");
    const next = withLinkSeed(now, currentLinkSeed());
    if (next !== now) window.history.replaceState(null, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
  }, [pinnedSeed, settings, currentLinkSeed, engineReady]);

  // --- make-clip --- "Make me a clip" (the Mode block's starter area, the ready screen, `?make=1`): one clip of the page's mode,
  // made and opened (useViralBot.ts makeClip): a template's plan, or (--- make-clip-start --- round two A7) the start look on a
  // run the page's own Find found. Never while the page records, renders a batch or a fast export, races in split screen (the
  // bot's own `disabled`), plays a daily challenge or plans in the Clip planner. A press plays the clip at once; the address's
  // switch, read in the first render like the link's seed (the URL mirror drops it), only sets it up.
  const makeBlocked = viralBot.disabled || dailyOn || viralBot.planning !== null || viralBot.rerolling !== null;
  const madeOn = !!viralBot.lastMade && pinnedSeed === viralBot.lastMade.seed && settings.mode === viralBot.lastMade.mode;
  const makeClip = useCallback(
    async (play: boolean) => {
      if (makeBlocked) return;
      const clip = await viralBot.makeClip(settings.mode);
      if (!clip || !play) return;
      start().catch(() => undefined); // (a browser that refuses the sound leaves the clip waiting for Start)
      // (E1 review) a press from below the stage plays the clip where the visitor sees it, as a mode card's pick does; the
      // address's `?make=1` opens with the stage in view already
      const stage = canvasRef.current?.getCanvas()?.getBoundingClientRect();
      const seen = stage ? Math.min(stage.bottom, window.innerHeight) - Math.max(stage.top, 0) : 0;
      if (stage && seen < Math.min(stage.height, window.innerHeight) / 2) document.getElementById("simulator")?.scrollIntoView({ behavior: scrollBehavior() });
    },
    [makeBlocked, viralBot, settings.mode, start],
  );
  const makeGame = labGameOf(settings); // --- make-clip-lab --- (round four M3.3) the Mode Lab game a press keeps: the note says what it makes of it
  const makeKind = useMemo(() => makeClipKind(settings.mode, viralBot.options.platform, makeGame), [settings.mode, viralBot.options.platform, makeGame]); // --- make-clip-start ---
  const makeAsIs = useMemo(() => makeClipAsIs(settings.mode, viralBot.options.platform, makeGame), [settings.mode, viralBot.options.platform, makeGame]); // --- make-clip-start --- (A-g4 review) a fixed loop
  // (--- make-clip-start --- a start clip's own Find makes the page search: the press stays busy, not disabled, so the button keeps its focus)
  const makeClipProps: MakeClipProps = { onMake: () => void makeClip(true), busy: viralBot.making, made: madeOn, disabled: makeBlocked && !viralBot.making, kind: makeKind, asIs: makeAsIs, daily: dailyOn };
  // --- plate-redesign --- (the ready screen's own button went with the card over the frame: Make me a clip is the panel's.
  // The two refs stay: a search's Cancel and Pause take the focus the bar loses, below)
  const finderCancelRef = useRef<HTMLButtonElement>(null);
  const pauseButtonRef = useRef<HTMLButtonElement>(null);
  const [makeAtLoad] = useState(() => wantsMadeClip(searchParams.toString()));
  const madeAtLoad = useRef(false);
  useEffect(() => {
    if (!makeAtLoad || madeAtLoad.current || !engineReady || viralBot.disabled || (settings.mode === "fightLeague" && !dailyAtLoad) /* (--- fight-panel --- its own press, below) */) return;
    madeAtLoad.current = true;
    if (!dailyAtLoad) void makeClip(false); // (a daily challenge's link plays the challenge)
  }, [makeAtLoad, engineReady, viralBot.disabled, makeClip, dailyAtLoad, settings.mode]);
  // --- end make-clip ---
  // --- find-answers --- (round three, fix) the page's searches, counted as they start, and the one the Find block's own
  // button started (0: none), so the answer of that very search, and of no other, brings the stage back (below)
  const searchCount = useRef(0);
  const findGoSearch = useRef(0);

  // --- sourced-guide --- (lib/studioOpen.ts) the guide's links open one setting: once the engine is ready the panel shows it, as
  // for a press on the strip's readouts (its listener is on by then: the panel's effects run before the page's)
  const [openAtLoad] = useState(() => wantedSetting(searchParams.toString()));
  const openedAtLoad = useRef(false);
  useEffect(() => {
    if (!openAtLoad || !engineReady || openedAtLoad.current) return;
    openedAtLoad.current = true;
    window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: openAtLoad }));
  }, [openAtLoad, engineReady]);
  // --- end sourced-guide ---

  // --- play-on-arrival --- (round two C2, J-1) A click on one of the site's own ways into the studio (lib/playOnArrival.ts: a
  // mode card, a picture of the hero, a look, a mode page's Open in the studio, the gallery's Try it, the hero's Open the studio)
  // plays its run as soon as the engine is ready, as a pick in the picker does: the run the address names, on its seed (pinned
  // by the effects above, in this same commit), as a press of Start would play it. A shared, typed or pasted link, another
  // site's, a new tab and a reload keep waiting for Start (no click left a word for them), and so do a daily challenge (its own
  // Play), ?make=1 (it sets its clip up), a recording and a Find. A browser that keeps the sound off without a press on this
  // page (the click was on the one before) still plays the run, its sounds held (the frame loop above): the first tap or key
  // brings the sound in. The address is the one the page opened at, read in the first render as the link's seed is.
  const [arrivalQuery] = useState(() => searchParams.toString());
  const arrivalAskedRef = useRef(false);
  const soundWakeRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!engineReady || arrivalAskedRef.current) return;
    arrivalAskedRef.current = true;
    const audio = audioRef.current;
    if (!takePlayOnArrival(arrivalQuery) || !audio || dailyAtLoad || makeAtLoad || isRecording || isSearching || isStarted || batchActiveRef.current) return;
    // --- arrival-focus --- (round four S4.3) a link pressed from the keyboard (Enter) left the focus on the page: the run-focus
    // effect below hands it to Pause once the run plays, as it does for a press of the bar's own Start (a click elsewhere
    // before then forgets it). A mouse, a finger or a pen leaves the focus where it is.
    if (arrivalByKeyboard()) transportFocused.current = true;
    let alive = true;
    const heard = () => {
      soundWaitsRef.current = false;
      soundWakeRef.current?.();
      soundWakeRef.current = null;
    };
    soundWaitsRef.current = true;
    const inTime = audio.start().then(
      () => {
        heard();
        return true;
      },
      () => false,
    );
    const waited = new Promise<boolean>((done) => window.setTimeout(() => done(false), ARRIVAL_SOUND_WAIT_MS));
    void Promise.race([inTime, waited]).then((soundOn) => {
      if (!alive) return;
      if (!soundOn && soundWaitsRef.current) {
        // (each tap or key asks again, in the press itself, until the sound is on)
        const wake = () => void audio.start().then(heard, () => undefined);
        const presses = ["pointerup", "touchend", "keydown"] as const;
        for (const type of presses) window.addEventListener(type, wake, true);
        soundWakeRef.current = () => {
          for (const type of presses) window.removeEventListener(type, wake, true);
        };
      }
      beginRun(); // (C-g3 review: as start() does)
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineReady]);
  useEffect(() => () => soundWakeRef.current?.(), []);
  // --- end play-on-arrival ---

  const onResetSection = useCallback(
    (section: ControlSection) => {
      update(sectionDefaults(section, settings.mode, themeLookRef.current)); // --- pace-as-look --- (A-g1 review) the run the rest of the page is on: the start look's or the link base's
      if (section === "ball") {
        setBallImage(null);
        setBallEmoji(null);
      }
      if (section === "visual") setPaintPicture(null);
      if (section === "visual") setBackgroundImage(null); // --- themes
      if (section === "sound") {
        void onCustomSoundSelect(null);
        onSliceSongClear();
        onMusicRemove();
      }
    },
    [settings.mode, update, onCustomSoundSelect, onSliceSongClear, onMusicRemove],
  );

  /* ------------------------------------------------------------ find simulation */

  const runFinderWith = useCallback(async (flClip: FlClipPlan | null = null /* --- fl-overhaul --- (Stage 6) Make a clip's plan */, made: MakeClipFind | null = null /* --- make-clip-start --- (round two A7) Make me a clip's start clip */): Promise<FinderResult | null> => {
    const engine = engineRef.current;
    if (!engine || isSearching) return null;
    setIsSearching(true);
    setSearchResult(null);
    setSearchProgress(null);
    searchCount.current += 1; // --- find-answers --- (round three, fix)
    const controller = new AbortController();
    finderAbortRef.current = controller;
    // --- page-finder-search --- (round two Z1a) the press's search: the panel's outcome (--- rigged ---) and target, or Make me a
    // clip's start clip (--- make-clip-start ---), or Make a clip's plan with its answer (--- fl-overhaul --- Stage 6), in one pure place
    const search = pageFinderSearch({ outcome: finderOutcome, targetSec: findDuration, toleranceSec: findTolerance, escapeAtSec: findEscapeAt, team: findWinnerTeam, count: findCount, bpm: settings.bpm }, flClip, made);
    // --- fl-overhaul --- (Stage 6) Make a clip searches its own plan through this same search and its strip
    if (flClip) flClipBridge.setStatus({ state: "searching", plan: flClip, key: fightLengthKey(settings) /* --- fight-panel --- */ });
    // --- end fl-overhaul ---
    setSearchOutcome(flClip ? (flClip.outcome?.kind ?? "duration") : made ? (made.outcome ?? "duration") : (finderOutcome ?? "duration"));
    // --- settled-world --- (1.21.1) a phone turned on its side during the search changes the world under it: the search starts
    // again in the new one, or the found seed would play another run than the one it found (not in the games whose seeds replay
    // on any canvas)
    const world = () => (seedSurvivesResize(settings.mode) ? null : (splitRunnerRef.current?.canvasSize() ?? { width: engine.config.width, height: engine.config.height }));
    const result = await forSettledWorld(world, () => findArenaSeeds(
      uncappedEngaged(settings) ? findSimulationBudgeted : findSimulation, // (--- uncap-all --- engaged by the values) --- split-screen --- (in a race, every arena's seed is searched: the first arena's, then the others') --- unlimited --- (No limits: time-sliced by whole steps, fewer seeds when heavy)
      // --- page-finder-request --- (round two A2a) the request the bot, the toolbox and the export build (modeSettingsOfSettings), plus
      // what only the page has: the song's beat grid, the melody, On beat, CTF's widened limit and Paint's picture
      pageFinderRequest(settings, {
        physicsConfig: { ...engine.config },
        ...search, // --- page-finder-search --- (the target, the tolerance, the outcome, Perfect Fit's next tilings and Make a clip's answer)
        maxSeeds: findMaxSeeds,
        depthBudgetMs: FINDER_DEPTH_BUDGET_MS, // --- finder-depth ---
        panelTargetSec: findDuration,
        panelToleranceSec: findTolerance,
        rhythmBeat: rhythmBeatRef.current, // --- jdm-rhythm-runner --- --- beat-drop ---
        melody: audioRef.current?.getCustomNotes() ?? [], // --- beat-machine ---
        onBeat: videoBeatsRef.current.onBeatConfig, // --- video-beats ---
        paintPicture: !!paintPicture, // --- review fix (modes-rhythm) ---
      }),
      // --- end page-finder-request ---
      (p) => setSearchProgress(p),
      controller.signal,
      splitRunnerRef.current?.finderPlan() ?? null, // --- split-screen ---
    ));
    // A search cancelled, or superseded by a mode change or a preset load (they abort it and reset the search state
    // themselves – a newer search may even be running by now), applies nothing: the settings it started with may be stale.
    if (finderAbortRef.current === controller) {
      finderAbortRef.current = null;
      setIsSearching(false);
    }
    if (flClip && (controller.signal.aborted || !result.found)) flClipBridge.setStatus({ state: controller.signal.aborted ? "idle" : "missed", plan: flClip, key: fightLengthKey(settings) /* --- fight-panel --- */ }); // --- fl-overhaul --- (Stage 6)
    if (controller.signal.aborted) return null;
    setSearchResult(result);
    if (result.found) {
      // --- clip-run --- (round four follow-ups) a clip is recording the run on the stage: noted as the clip's run before the found
      // seed takes its place (lib/recordTap.ts; Stop reads the note while the found run waits at 0.0)
      if (recorderRef.current?.isRecording()) clipRunRef.current = clipRunNoted(clipRunRef.current, readClipRun(), engine.getElapsedMs());
      engine.setSeed(result.seed);
      // --- find-answers --- (round three S1.3) the found run is at its start: the clock no longer shows the old run's time, and
      // a run that played does not step on into the found one before the pause reaches the canvas (held until this commit)
      if (timeLabelRef.current) writeRunClock(timeLabelRef.current, 0, settings.recordingDuration); // --- clip-end-mark --- (and the mark goes)
      if (!recorderHoldsRef.current) {
        finderHoldsRef.current = true; // (S1 review: the finder's own hold; a starting whole-loop recording keeps its own)
        canvasRef.current?.holdRun?.(true);
      }
      setFoundCount((n) => n + 1);
      setFinished(false);
      setIsPaused(true);
      setFoundHeld(true); // --- find-answers --- (on every found run: over a run that was playing the stage says Ready to start, as before one)
      audioRef.current?.resetCustomNoteIndex();
      audioRef.current?.getSlicer().reset();
      audioRef.current?.resetBeatGrid();
      audioRef.current?.getMusicBed().stop(); // the found run starts over, so the bed does too
      // --- teams --- the recording also keeps the winner banner's hold after the run (--- gerald-multipliers --- and the
      // board's "made it home", which ends every board run)
      const holdMs = Math.max(teamsPlayRef.current ? WINNER_HOLD_MS : 0, settings.mode === "multipliers" ? MULT_FINISH_HOLD_MS : 0, endBannerHoldMs({ mode: settings.mode, captioned: settings.captions.length > 0, loopHud: settings.loopHud, house: isHouseLook(settings) }) /* --- end-hold --- the canvas' hold of a banner that comes with the last step: a length, not a hold of its own (Merge Ring's OVERFLOW unknown here) */);
      // --- rigged --- a found outcome run that goes on past its clip (never escapes; Multiply) has no end to hold for
      const hold = result.outcome && !result.finished ? 0 : holdMs;
      update({ recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration + hold / 1000)) }); // (--- uncap-all --- a found run longer than the slider keeps its whole length)
      // --- jdm-double-pendulum --- the clip length is this mode's run length (its finale ends the clip): a found seed keeps it
      if (settings.mode === "doublePendulum") update({ recordingDuration: settings.recordingDuration });
      // --- odd-string-battle --- a found battle is recorded with its finish hold (the last shatter and the winner banner)
      if (settings.mode === "stringBattle" && !(result.outcome && !result.finished)) update({ recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration + STRING_BATTLE_FINISH_HOLD_MS / 1000)) }) /* --- uncap-all --- */;
      // --- odd-territory --- a found battle is recorded with its verdict's hold (the winner banner or DRAW)
      if (settings.mode === "territory" && !(result.outcome && !result.finished)) update({ recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration + TERRITORY_FINISH_HOLD_MS / 1000)) }) /* --- uncap-all --- */;
      // --- land-claim --- a found battle is recorded with its verdict's hold (and the teams banner's, with a roster); one that runs on past its clip keeps the clip that covers it
      if (settings.mode === "landClaim") update({ recordingDuration: result.outcome && !result.finished ? Math.max(RANGES.recordingDuration.min, landClaimClipSec(settings.lcDuration)) : Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration + Math.max(LAND_CLAIM_FINISH_HOLD_MS, holdMs) / 1000)) });
      // --- land-claim-pyramid --- a found looping pyramid is recorded for its first whole cycle (the knock-down, the hold, the rebuild)
      if (settings.mode === "landClaim" && settings.lcLayout === "pyramid" && settings.lcRebuild && result.found) update({ recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration)) });
      // --- jdm-arena-games --- the found game plus the winner banner's hold (a capture-the-flag game that ended on time keeps its clip)
      if (isArenaGameMode(settings.mode)) update({ recordingDuration: arenaFoundClipSec(settings.mode, result.duration, ctfFinderSettings(ctfSettingsOf(settings), findDuration, findTolerance).clipSeconds) });
      // --- fight-league --- a found fight is recorded with its winner banner's hold
      if (settings.mode === "fightLeague" && !(result.outcome && !result.finished)) update({ recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration + flFinaleSecOf(settings) + flWinHoldSecOf(settings))) }); // (--- fl-overhaul --- Stage 3: + the KO finale)
      // --- chord-stars --- the star set found and the drawing time that fits the clip in whole loops: the clip is the target, and
      // the run starts over with them (the restart effect's key is moved first, so the change keeps the result on the page)
      const foundStars = settings.mode === "starChords" && result.starChords ? { scStars: result.starChords.stars, scCycle: result.starChords.cycleSec } : null;
      if (foundStars) {
        starChordsKeyRef.current = [settings.scBalls, foundStars.scStars, foundStars.scCycle, settings.scHold, settings.scFade, settings.scSpread].join("|");
        update({ ...foundStars, recordingDuration: Math.max(RANGES.recordingDuration.min, result.duration) });
      }
      // --- bead-hoops --- a found Spinning Hoops run is recorded for one whole cycle (the climb, the hold, the return and the reset)
      if (settings.mode === "hoops") update({ recordingDuration: Math.max(RANGES.recordingDuration.min, hoopsClipSec(settings)) });
      // --- chaos-fan --- a found palindrome is recorded for one whole loop (forwards and back)
      if (settings.mode === "doublePendulum" && settings.dpFan && settings.dpPalindrome) update({ recordingDuration: Math.max(RANGES.recordingDuration.min, chaosFanClipSec(settings)) });
      // --- ellipse-foci --- the transit of whole bars (on the beat) or the start angle (the longest collapse, left to collapse) found,
      // and the clip: whole loops of the run on the beat, the passes until the swarm is a comet and one more for the collapse (the
      // restart effect's key is moved first, so the change keeps the result on the page)
      const foundEf = settings.mode === "ellipseFoci" && result.ellipseFoci ? (result.outcome === "longest-collapse" ? { efAim: result.ellipseFoci.aimDeg, efReset: "collapse" as const } : { efTransit: result.ellipseFoci.transitSec }) : null;
      if (foundEf) {
        efRunKeyRef.current = EF_RESTART_FIELDS.map((key) => String({ ...settings, ...foundEf }[key])).join("|");
        update({ ...foundEf, recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration - 1e-6)) }); // (whole seconds: Export whole loops cuts the clip to the loops)
      }
      // --- funnel-spin --- the wave interval and the spin friction that put the last ring's vanish on a bar line, and the clip:
      // whole cycles of the run (the restart effect's key is moved first, so the change keeps the result on the page)
      const foundFs = settings.mode === "vortex" && result.funnelSpin ? { vxWaveInterval: result.funnelSpin.interval, vxSpinFriction: result.funnelSpin.friction } : null;
      if (foundFs) {
        fsRunKeyRef.current = FUNNEL_SPIN_RESTART_FIELDS.map((key) => String({ ...settings, ...foundFs }[key])).join("|");
        update({ ...foundFs, recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration - 1e-6)) });
      }
      // --- perfect-fit --- the solution seed with the most pieces on the floor, or the landings on the beat, and the clip: whole loops
      // of the run (the restart effect's key is moved first, so the change keeps the result on the page)
      const foundPf = settings.mode === "perfectFit" && result.perfectFit ? (result.outcome === "landings-on-beat" ? { pfBeat: true } : { pfSeed: result.perfectFit.seed }) : null;
      if (foundPf) {
        const next = { ...settings, ...foundPf };
        pfRunKeyRef.current = [...PF_RESTART_FIELDS.map((key) => String(next[key])), next.pfBeat ? next.bpm : ""].join("|");
        update({ ...foundPf, recordingDuration: Math.max(RANGES.recordingDuration.min, Math.ceil(result.duration - 1e-6)) }); // (whole seconds: Export whole loops cuts the clip to the loops)
      }
      engine.setConfig({ ballRadius: settings.ballRadius });
      initEngineForMode(engine, settings);
      if (foundPf) initEngineForMode(engine, { ...settings, ...foundPf }); // --- perfect-fit ---
      if (foundFs) initEngineForMode(engine, { ...settings, ...foundFs }); // --- funnel-spin ---
      if (foundStars) initEngineForMode(engine, { ...settings, ...foundStars }); // --- chord-stars ---
      if (foundEf) initEngineForMode(engine, { ...settings, ...foundEf }); // --- ellipse-foci ---
      // --- split-screen --- every arena keeps the seed found for it (the first arena's is this page's, set above)
      if (result.arenaSeeds) update({ arenas: withArenaSeeds(settings.arenas, settings.arenaCount, result.arenaSeeds) });
      // --- fl-overhaul --- (Stage 6) Fight League's own clip: the clip's length. --- fight-panel --- Nothing else is written: no
      // title and no caption (the visitor's own stay)
      if (flClip && settings.mode === "fightLeague") {
        const recordingSec = flClipRecordingSec(flClip, result.duration, flFinaleSecOf(settings), flWinHoldSecOf(settings));
        update({ recordingDuration: recordingSec });
        const ownSec = flOwnClipSec(flClipBridge.getStatus().clip, settings.recordingDuration);
        flClipBridge.setStatus({ state: "found", plan: flClip, recordingSec, koFraction: flClipKoFraction(flClip, result.duration, recordingSec), clip: { seed: result.seed, key: fightLengthKey(settings), recordingSec, ownSec } });
        setPinnedSeed(engine.getPinnedSeed()); // (read at once: the clip is on the page while its seed is)
      }
      // --- end fl-overhaul ---
    }
    return result; // --- make-clip-start --- (what Make me a clip's start clip pins)
  }, [isSearching, findDuration, findTolerance, findMaxSeeds, settings, update, initEngineForMode, finderOutcome, findEscapeAt, findWinnerTeam, paintPicture, findCount, readClipRun /* --- clip-run --- */]); // --- rigged --- (the outcome) --- review fix (modes-rhythm) --- (paintPicture) --- fl-overhaul --- (findCount)
  const runFinder = useCallback(() => runFinderWith(null), [runFinderWith]); // --- fl-overhaul --- (Stage 6) the Find button: the page's own search
  // --- make-clip-start --- (round two A7) Make me a clip's start clip: the page's own search on the start look the press put on
  // (this render's runFinderWith: the press waits for the look's commit), the found seed read at once (the button turns to
  // Another clip as Making ends). The press's own stop stops the search.
  makeFindRef.current = async (find, signal) => {
    // (A-g4 review) the page reads the run's pin as the search starts: the look let a pinned seed go, and a press that finds nothing
    // or is stopped pins it back, which the address shows only when the page saw it go (useViralBot.ts makeStartClip)
    setPinnedSeed(engineRef.current?.getPinnedSeed() ?? null);
    const stop = () => finderAbortRef.current?.abort();
    signal.addEventListener("abort", stop, { once: true });
    try {
      const result = await runFinderWith(null, find);
      if (!result?.found) return null;
      setPinnedSeed(engineRef.current?.getPinnedSeed() ?? null);
      return result.seed;
    } finally {
      signal.removeEventListener("abort", stop);
    }
  };
  // --- end make-clip-start ---

  // --- clip-check --- (round five S4.1) the Clip check's run (studio/ClipCheck.tsx): the run on the stage (its pinned seed, else the
  // one it plays), played ahead off screen in the page's own world with its song, melody and On beat (the request the page's Find
  // builds: lib/insights/clipCheck.ts clipCheckRequest) to its own end, in slices that Stop ends. The run checked is pinned, as
  // Find pins a found run, so Start, Record and Export play what the lines describe. (S4 review) It is pinned at the press, so the
  // stage goes back to the run's start on the visitor's own tap: a Start, a recording or an export begun while the check plays
  // already plays that run, and nothing resets under them when the check ends. Stop unpins it again (unpinning moves nothing on
  // the stage), unless the page has pinned another run since. A change of the settings or of the pinned run after the press
  // makes the lines read "check again": the stamp names the settings and the run the lines are for.
  const settingsStamp = useMemo(() => JSON.stringify(settings), [settings]);
  const checkClip = useCallback(
    async (signal: AbortSignal, onProgress: (share: number) => void): Promise<ClipCheckResult | null> => {
      const engine = engineRef.current;
      if (!engine) return null;
      const own = settings;
      const page = clipCheckPageOf(engine);
      const pinnedBefore = engine.getPinnedSeed();
      const seed = pinnedBefore ?? engine.getSeed();
      const pinned = pinnedBefore === null && themeLookRef.current === own;
      if (pinned) pinBotSeed(seed);
      const request = clipCheckRequest(own, page);
      const facts = await clipCheckRun(request, seed, { signal, onProgress });
      if (!facts || signal.aborted) {
        if (pinned && engineRef.current === engine && engine.getPinnedSeed() === seed) {
          engine.setSeed(null);
          setPinnedSeed(null);
        }
        return null;
      }
      const look = clipCheckLook(request, seed);
      const lengthMovesRun = facts.endSec !== null && clipLengthMovesRun(own, page, clipCheckFixSec(facts.endSec));
      const lines = clipCheckOf({ facts, clipSec: own.recordingDuration, ...look, wordsOn: wordsOnClip(own), lengthMovesRun });
      return { lines, stamp: `${JSON.stringify(own)}|${seed}`, pinned };
    },
    [settings, clipCheckPageOf, pinBotSeed],
  );
  // --- end clip-check ---

  // --- fl-overhaul --- (Stage 6) Make me a clip: the Fight League block asks (a length and a story); the page measures the matchup's
  // pace (FL_CLIP_PACE_SEEDS headless runs), plans the clip, paces the HP to it when needed (a restart: the search waits for the
  // new settings) and searches it with runFinderWith()
  const [flClipPending, setFlClipPending] = useState<{ plan: FlClipPlan; key: string } | null>(null);
  useEffect(
    () =>
      flClipBridge.onRequest((request) => {
        const engine = engineRef.current;
        if (!engine || isSearching || isRecording || settings.mode !== "fightLeague") return;
        flClipBridge.setStatus({ state: "measuring", plan: null });
        window.setTimeout(() => {
          const kind = flShowKind({ match: settings.flMatch, bestOf: settings.flBestOf });
          const base = (kind === "single" || request.bucket === "own") /* --- fight-panel --- */ ? measureFlKoSec(settings, { width: engine.config.width, height: engine.config.height }) : null;
          const plan = planFlClip({ kind, bucket: request.bucket, story: request.story, hp: settings.flHp, baseKoSec: base, bossWaves: settings.flBossWaves, showEstimateSec: flShowClipEstimateSec({ kind, bestOf: settings.flBestOf, bracketSize: settings.flBracketSize, bossWaves: settings.flBossWaves, cardSec: settings.flCardSec, hp: settings.flHp, rules: settings.flRules }), rules: settings.flRules /* --- heavy-rules --- */ });
          if (plan.hp !== settings.flHp) update({ flHp: plan.hp });
          setFlClipPending({ plan, key: fightLengthKey({ ...settings, flHp: plan.hp }) });
        }, 0);
      }),
    [isSearching, isRecording, settings, update],
  );
  // --- fight-panel --- `?make=1` on Fight League is the panel's own Make me a clip: the address's matchup and rules stay, and an
  // address that names no more than the mode gets the start look first (after the listener above, which answers the request)
  useEffect(() => {
    if (!makeAtLoad || madeAtLoad.current || !engineReady || makeBlocked || settings.mode !== "fightLeague") return;
    if (settingsToSearchParams(settings).toString() === "mode=fightLeague") update(startSettings("fightLeague"));
    else madeAtLoad.current = flClipBridge.request({ bucket: "own", story: "any" });
  }, [makeAtLoad, engineReady, makeBlocked, settings, update]);
  useEffect(() => {
    if (!flClipPending) return;
    setFlClipPending(null);
    // --- fight-panel --- (another fight since the press: its clip is no longer wanted)
    if (fightLengthKey(settings) !== flClipPending.key) flClipBridge.setStatus({ state: "idle" });
    else void runFinderWith(flClipPending.plan);
  }, [flClipPending, settings, runFinderWith]);
  // --- fight-panel --- A search for another fight than the page's ends; a made clip goes once the page plays another run, and the
  // clip length it set goes with it (a search that pinned a run of its own has set its own length)
  useEffect(() => {
    const { state, key, clip } = flClipBridge.getStatus();
    if (state !== "searching" && !clip) return;
    const fight = fightLengthKey(settings);
    if (state === "searching" && key !== fight) finderAbortRef.current?.abort();
    const pinned = engineRef.current?.getPinnedSeed() ?? null;
    if (!clip || !flClipGone(clip, pinned, fight)) return;
    flClipBridge.setStatus({ ...(state === "found" ? { state: "idle", plan: null } : { state, key }), clip: null });
    const own = flOwnClipSec(clip, settings.recordingDuration);
    if ((pinned === null || pinned === clip.seed) && settings.mode === "fightLeague" && own !== settings.recordingDuration) update({ recordingDuration: own });
  }, [pinnedSeed, settings, update]);
  // --- end fl-overhaul ---

  const cancelFinder = useCallback(() => {
    findGoSearch.current = 0; // --- find-answers --- (round three, fix) a cancelled search brings nothing back
    finderAbortRef.current?.abort();
  }, []);
  // --- find-answers --- (round three, fix) the Find block's own button (the sheet layout) marks the search it starts
  const findFromBlock = useCallback(() => {
    findGoSearch.current = searchCount.current + 1;
    void runFinder(); // (a search counts itself as it starts, before its first wait)
    if (findGoSearch.current !== searchCount.current) findGoSearch.current = 0; // (none started: the engine is not there yet)
  }, [runFinder]);

  // --- run-end --- the run that just ended, for the card under the stage: its length (the engine's finish), the seed a link
  // to it carries (none in a split-screen race: its arenas keep theirs) and whether it is pinned
  const [runEnd, setRunEnd] = useState<{ seconds: number; seed: number | null; pinned: boolean } | null>(null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!finished || !isStarted || !engine) {
      setRunEnd(null);
      return;
    }
    const at = engine.getFinishedAtMs();
    setRunEnd({ seconds: (at >= 0 ? at : engine.getElapsedMs()) / 1000, seed: settings.arenaCount > 1 ? null : engine.getSeed(), pinned: engine.getPinnedSeed() !== null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, isStarted]);
  // --- run-end --- (review fix) a run that ends while a control of the bar has the focus hands it to Restart Simulation: the
  // speeds hide and Pause goes at the finish, and the keyboard would drop to the page and skip Restart on the next Tab. Only a
  // focus the finish took away moves (a Find or Record button that still shows keeps it), and a click elsewhere forgets the bar.
  const transportRef = useRef<HTMLDivElement>(null);
  useTransportWords(transportRef); // --- transport-words --- (Round two, C9)
  const barSize = wide ? "md" : "sm"; // --- plate-redesign --- (the bar's buttons are 40 px high from 1024 px)
  // --- plate-redesign --- the notes column shows the clock again once a found run stands on the stage or a run starts: scrolled
  // down to Find, it cut the clock in two for the whole run (from 1024 px only: below, the notes are a sheet of their own). A run
  // that starts over after its end counts; the end itself does not, as somebody may be in a field of the column then
  const notesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (wide && !finished && notesRef.current) notesRef.current.scrollTop = 0;
  }, [wide, foundCount, isStarted, finished]);
  const runPlays = isStarted && !finished; // --- transport-words --- (C-g3 review) Pause, Restart and the speeds show; otherwise their room is held
  const restartButtonRef = useRef<HTMLButtonElement>(null);
  const transportFocused = useRef(false);
  useEffect(() => {
    // --- run-focus --- (round three S2.1) the run-end card counts as the bar: its New run and Next mode go with the run's end too
    const inBar = (e: Event) => e.target instanceof Node && (!!transportRef.current?.contains(e.target) || (e.target instanceof Element && !!e.target.closest('[data-testid="run-end"]')));
    const onFocusIn = (e: FocusEvent) => {
      transportFocused.current = inBar(e);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!inBar(e)) transportFocused.current = false;
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);
  useEffect(() => {
    if (!finished || !transportFocused.current) return;
    const active = document.activeElement;
    const lost = !active || active === document.body || !active.isConnected || (active instanceof HTMLElement && !!transportRef.current?.contains(active) && (active.offsetParent === null || getComputedStyle(active).visibility === "hidden"));
    if (lost) restartButtonRef.current?.focus({ preventScroll: true });
  }, [finished]);
  // --- run-focus --- (round three S2.1) ...and the other way round: a run that plays takes the button that started it off the
  // page (Start, Restart Simulation, the card's New run and Next mode all go with the state they end), and the keyboard used
  // to drop to the page there. A focus the press took away goes to Pause, where the bar's first button now is; one that is
  // still on a button (R on a run that plays, Find, Record Video) stays where it is, and the page does not scroll.
  useEffect(() => {
    if (!runPlays || !transportFocused.current) return;
    const active = document.activeElement;
    const lost = !active || active === document.body || !active.isConnected;
    if (lost) pauseButtonRef.current?.focus({ preventScroll: true });
  }, [runPlays]);
  // --- find-answers --- (round three, fix) The Find block's own button sits far below the stage on a phone, and its answer
  // came there alone: the stage, its Ready to start and the primary Resume stayed above the screen, the focus on the button.
  // A found run that search started now brings the stage back: the page scrolls the stage strip's top to the sticky header's
  // bottom (not with the sheet open: the stage is fitted above it) and the focus goes to Resume. A search that found nothing
  // stays in the block, where its answer is read; the bar's Find, Make me a clip and a cancelled search move nothing.
  useEffect(() => {
    if (!foundReady || !findGoSearch.current) return;
    const ours = findGoSearch.current === searchCount.current;
    findGoSearch.current = 0;
    if (!ours) return;
    const strip = document.querySelector(".stage-row, .stage-strip")?.getBoundingClientRect().top; // (--- plate-redesign --- the mode's row under 1024 px)
    const by = strip === undefined ? 0 : strip - (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
    if (Math.abs(by) >= 1 && !document.querySelector(".studio-sheet-open")) window.scrollBy({ top: by, behavior: scrollBehavior() });
    pauseButtonRef.current?.focus({ preventScroll: true });
  }, [foundReady]);
  // --- run-status --- (round three S2.1) what a screen reader hears when the run is over: the run-end card's line, said by a
  // region that is on the page from the start (the card mounts with its words, and a region has to be there before them).
  // Empty before a run, while one plays, after a restart and while the page records, so the line is said once per finished run.
  // --- run-verdict --- (round four M3.3) ...and the verdict the canvas drew, its title alone ("BLUE STAYS IN"), read once per
  // finished run (Canvas.tsx getVerdict: Mode Lab's banner, a mode's end banner or its verdict plate): the line under it says
  // when the verdict came, which is not the run's length the region says first
  // (group 1 review, R5: a split-screen race says the line alone, in every mode. Each arena draws its end screen in a hidden
  // canvas of its own and the split stage, the page's canvas then, hands the page no verdict (splitScreenCanvas.tsx has no
  // getVerdict). Whether to say its banner, the arena that finished first, or an arena's own verdict is the owner's call)
  const runVerdict = useMemo(() => (runEnd ? (canvasRef.current?.getVerdict?.() ?? "") : ""), [runEnd]);
  const runStatusWords = isStarted && finished && !isRecording && runEnd ? (runVerdict ? said("Simulator.runOverVerdict", { seconds: runEnd.seconds.toFixed(1), verdict: runVerdict }) : said("Simulator.runOver", { seconds: runEnd.seconds.toFixed(1) })) : "";
  /** --- run-end --- New run: the pinned seed goes (with the found run's promise) and another run plays with the same settings. */
  const newRun = useCallback(() => {
    engineRef.current?.setSeed(null);
    setPinnedSeed(null); // --- fight-panel --- (read at once: a made clip goes with its run)
    setSearchResult(null);
    restartRun(false);
  }, [restartRun]);
  /** --- run-link --- The found run's close button: the run's seed goes with it. */
  const unpinFound = useCallback(() => {
    engineRef.current?.setSeed(null);
    setSearchResult(null);
  }, []);

  // --- run-link --- the copied link carries the pinned seed (`runSeed`: the end card's link to the run just watched, null for
  // none), and on a phone the button opens the system share sheet where there is one (the clipboard when it is closed with
  // an error, not when the visitor cancels it). "Link copied" shows as a chip for 2 s at every width.
  // --- share-midrun --- (round four S4.1, D7) the bar's Share (no `runSeed`) carries the seed of the run on the stage once a
  // run has started, pinned or not (lib/runLink.ts shareSeedOf), so a link copied mid-run replays the run being watched; before
  // a run, in a split-screen race and under a daily challenge it carries the link's own seed, as before
  const shareCopiedTimer = useRef(0);
  const copyShareLink = useCallback(
    async (runSeed?: number | null) => {
      try {
        const choice = shortShareLink.get() ?? (await shortShareLink.make()); // --- project-files --- the short ?c= link (the long one without CompressionStream)
        const link = linkWithSeed(choice.link, runSeed !== undefined ? runSeed : (shareSeedOf({ started: isStarted, arenaCount: settings.arenaCount, daily: dailyOn, seed: engineRef.current?.getSeed() ?? null }) ?? currentLinkSeed()));
        setShareTooLarge(choice.tooLarge); // --- unlimited-sizes --- (and the long one for settings too big for a code, said under the canvas)
        if (typeof navigator.share === "function" && window.matchMedia?.("(hover: none) and (pointer: coarse)").matches) {
          try {
            await navigator.share({ url: link });
            track("share_copy"); // --- analytics --- (README "Analytics events")
            return;
          } catch (err) {
            if ((err as { name?: string } | null)?.name === "AbortError") return;
          }
        }
        await navigator.clipboard.writeText(link);
        track("share_copy"); // --- analytics --- (README "Analytics events")
        setShareCopied(true);
        window.clearTimeout(shareCopiedTimer.current);
        shareCopiedTimer.current = window.setTimeout(() => setShareCopied(false), 2000);
      } catch {
        /* clipboard unavailable */
      }
    },
    [shortShareLink, currentLinkSeed, isStarted, settings.arenaCount, dailyOn /* --- share-midrun --- */],
  );

  /* ------------------------------------------------------------ canvas labels */

  const pfNumber = useMemo(() => new Intl.NumberFormat(hudLocale), [hudLocale]); // --- perfect-fit --- (the classic counts: "2,339")
  const labels = useMemo<CanvasLabels>(() => {
    const fill = (key: string, vars: Record<string, string | number>) => {
      let text = t(key);
      for (const [k, v] of Object.entries(vars)) text = text.replace(`[${k}]`, pageDecimal(v, locale)); // --- plate-redesign --- (a second as "17,3" in Polish and Spanish)
      return text;
    };
    return {
      escaped: t("Simulator.canvasEscaped"),
      // --- end-banner --- (the end lines count in the page's language: "1 teleport", "2 teleports", "5 cykli")
      ringsOut: (rings, seconds) => said("Simulator.canvasRingsOut", { rings, time: seconds }),
      ringsLeft: t("Simulator.canvasRingsLeft"), // --- plate-redesign --- (the head block's label over the ring counter)
      frozenLabel: t("Simulator.canvasFrozenLabel"), // --- plate-redesign --- (the labels over the ring family's other counters)
      segmentsLeft: t("Simulator.canvasSegmentsLeft"),
      hitNext: t("Simulator.canvasHitNext"),
      sortedLabel: t("ColourSort.canvasSortedLabel"), // --- plate-redesign --- (Colour Sort's counter and verdict in the head block)
      sortedVerdict: t("ColourSort.canvasSortedVerdict"),
      growShare: t("Simulator.canvasGrowShare"), // --- plate-redesign --- (Grow's and Lines' counters in the head block)
      stringsLabel: t("Simulator.canvasStringsLabel"),
      teleportsLabel: t("Simulator.canvasTeleportsLabel"), // --- plate-redesign ---
      segmentsClearedLabel: (total) => t("Simulator.canvasSegmentsClearedLabel", { total }), // --- plate-redesign --- (the labels over the house look's results)
      hitInOrderLabel: (total) => t("Simulator.canvasHitInOrderLabel", { total }),
      locale: hudLocale, // --- plate-redesign --- (the head block's sentence case and decimal mark)
      growFull: t("Simulator.canvasGrowFull"), // --- grow-fill-clip ---
      growFullSub: (seconds) => said("Simulator.canvasGrowFullSub", { seconds }),
      swarmFull: (count) => t("Simulator.canvasSwarmFull", { count }), // --- multiply-race ---
      swarmFullSub: (seconds) => said("Simulator.canvasSwarmFullSub", { seconds }),
      afterFrozenBalls: (n) => t("Simulator.canvasAfterFrozenBalls", { count: n }),
      frozenCount: (n) => fill("Simulator.canvasFrozenCount", { count: n }),
      painted: (pct) => fill("Simulator.canvasPainted", { pct }),
      teleports: t("Simulator.canvasTeleports"),
      afterTeleports: (n) => t("Simulator.canvasAfterTeleports", { count: n }),
      portalTeleports: (n) => t("Simulator.canvasPortalTeleports", { count: n }), // --- portal-charges ---
      paintFull: t("Simulator.canvasPaintFull"), // --- paint-full ---
      paintFullSub: (seconds) => said("Simulator.canvasPaintFullSub", { seconds }),
      linesCount: (count, total) => t("Simulator.canvasLinesCount", { count, total }), // --- string-art ---
      linesDone: t("Simulator.canvasLinesDone"),
      linesDoneSub: (n) => t("Simulator.canvasLinesDoneSub", { count: n }),
      shattered: t("Simulator.canvasShattered"),
      segmentsDestroyed: (b, total) => fill("Simulator.canvasSegmentsDestroyed", { broken: b, total }),
      segmentsShattered: t("Simulator.canvasSegmentsShattered"),
      matched: t("Simulator.canvasMatched"),
      segmentsCleared: (total) => t("Simulator.canvasSegmentsCleared", { total }), // --- review fix (B2) --- (a plural in every language: "7 segmentów")
      matchColour: t("Simulator.canvasMatchColour"),
      complete: t("Simulator.canvasComplete"),
      segmentsHitInOrder: (total) => t("Simulator.canvasSegmentsHitInOrder", { total }),
      ballsLabel: t("Simulator.canvasBalls"),
      settled: t("Simulator.canvasSettled"),
      ballsAtRest: (n) => t("Simulator.canvasBallsAtRest", { count: n }), // --- end-banner --- (counted: "1 ball at rest")
      boxDone: t("Simulator.canvasBoxDone"),
      boxCounted: (n) => t("Simulator.canvasBoxCounted", { count: n }),
      boxLeft: t("Simulator.canvasBoxLeft"), // --- plate-redesign --- (Bouncing Shapes' counter and result in the head block)
      boxBounces: t("Simulator.canvasBoxBounces"),
      boxCorners: t("Simulator.canvasBoxCorners"),
      pendulumDone: t("Simulator.canvasPendulumDone"),
      pendulumInLine: (n, cycles) => t("Simulator.canvasPendulumInLine", { count: n, cycles }),
      polyrhythmDone: t("Simulator.canvasPolyrhythmDone"), // --- jdm-polyrhythm ---
      polyrhythmAligned: (n, cycles) => t("Simulator.canvasPolyrhythmAligned", { count: n, cycles }),
      polyrhythmInLine: (pct) => fill("Simulator.canvasPolyrhythmInLine", { count: pct }), // --- phase-spiral ---
      brickRebuild: { bricks: (n) => t("BrickRebuild.canvasBricks", { count: n }), balls: (n) => t("BrickRebuild.canvasBalls", { count: n }), bricksLabel: t("BrickRebuild.canvasBricksLabel") /* --- plate-redesign --- (the head block's counter) */ }, // --- brick-rebuild ---
      paintOnSchedule: t("Simulator.canvasPaintOnSchedule"),
      paintBehind: t("Simulator.canvasPaintBehind"),
      paintAhead: t("Simulator.canvasPaintAhead"),
      paintBeat: (bpm) => fill("Simulator.canvasPaintBeat", { bpm }),
      // --- jdm-collisions ---
      collideAnti: t("Simulator.canvasCollideAnti"),
      collideEmpty: t("Simulator.canvasCollideEmpty"), // --- collide-pour ---
      collideEmptySub: (n) => t("Simulator.canvasCollideEmptySub", { count: n }),
      collideCount: t("Simulator.canvasCollideCount"), // --- plate-redesign --- (Collision Playground's counter and result in the head block)
      collideLeft: t("Simulator.canvasCollideLeft"),
      collideOut: t("Simulator.canvasCollideOut"),
      replay: t("Simulator.canvasReplay"), // --- camera ---
      // --- gerald-glass ---
      glassStage: (n) => fill("Simulator.canvasGlassStage", { n }),
      glassHome: t("Simulator.canvasGlassHome"),
      glassHomeTitle: t("Simulator.canvasGlassHomeTitle"),
      glassHomeSub: (panes, stages) => t("Simulator.canvasGlassHomeSub", { panes, stages }),
      glassPanes: t("Simulator.canvasGlassPanes"), // --- plate-redesign --- (Glass Smash's counter in the head block)
      // --- gerald-multipliers ---
      multipliers: {
        speed: t("Simulator.canvasMpSpeed"),
        size: t("Simulator.canvasMpSize"),
        damage: t("Simulator.canvasMpDamage"),
        bounce: t("Simulator.canvasMpBounce"),
        gravity: t("Simulator.canvasMpGravity"),
        balls: t("Simulator.canvasMpBalls"),
        release: t("Simulator.canvasMpRelease"),
        home: t("Simulator.canvasMpHome"),
        slowMo: (factor) => fill("Simulator.canvasMpSlowMo", { factor }),
      },
      outgrew: t("Simulator.canvasMpOutgrew"),
      outgrewSub: (size) => fill("Simulator.canvasMpOutgrewSub", { size }),
      // (--- end-banner --- counted in the page's language: "1 clone along the way", "1 Gerald llegó a casa")
      madeItHome: (n) => t("Simulator.canvasMpMadeItHome", { count: n, name: ballNameRef.current.trim() || DEFAULT_GERALD_NAME }),
      madeItHomeSub: (clones) => t("Simulator.canvasMpMadeItHomeSub", { count: clones }),
      madeItHomeLost: (lost) => t("Simulator.canvasMpMadeItHomeLost", { count: lost }), // --- review fix (modes-gerald-odd) ---
      homeVerdict: t("Simulator.canvasMpHomeVerdict"), // --- plate-redesign ---
      homeOfClones: (clones) => t("Simulator.canvasMpHomeOfClones", { count: clones }), // --- plate-redesign ---
      // --- jdm-double-pendulum ---
      dpDone: t("Simulator.canvasDpDone"),
      dpPlucks: (n) => t("Simulator.canvasDpPlucks", { count: n }),
      dpHits: (n) => t("Simulator.canvasDpHits", { count: n }),
      dpChaos: (seconds) => fill("Simulator.canvasDpChaos", { seconds }),
      // --- plate-redesign --- the house look's own labels and verdicts of the music and the loop modes: one message each, so
      // a label is never cut out of a counted sentence (houseEvents.ts `HouseWords`)
      houseWords: {
        dropSettled: t("Simulator.canvasHouseDropSettled"),
        dropBalls: t("Simulator.canvasHouseDropBalls"),
        onBeat: t("Simulator.canvasHouseOnBeat"),
        notes: t("Simulator.canvasHouseNotes"),
        swallowed: t("Simulator.canvasHouseSwallowed"),
        dpPlucks: t("Simulator.canvasHouseDpPlucks"),
        dpHits: t("Simulator.canvasHouseDpHits"),
        dpChaos: t("Simulator.canvasHouseDpChaos"),
        starsClosing: t("Simulator.canvasHouseStarsClosing"),
        starsClosed: t("Simulator.canvasHouseStarsClosed"),
        starsDone: t("Simulator.canvasHouseStarsDone"),
        hoopsUp: t("Simulator.canvasHouseHoopsUp"),
        hoopsRate: (rate) => fill("Simulator.canvasHouseHoopsRate", { rate }),
        hoopsDone: t("Simulator.canvasHouseHoopsDone"),
        hoopsInner: t("Simulator.canvasHouseHoopsInner"),
        efMeetings: t("Simulator.canvasHouseEfMeetings"),
        efDone: t("Simulator.canvasHouseEfDone"),
        orbs: t("Simulator.canvasHouseOrbs"),
        untilLine: t("Simulator.canvasHouseUntilLine"),
        sideNames: t("Simulator.canvasHouseSideNames"), // --- plate-redesign --- (the contests between sides: sideHouse.ts)
        sideLeads: t("Simulator.canvasHouseSideLeads"),
        sideLeft: t("Simulator.canvasHouseSideLeft"),
        battleHealth: t("Simulator.canvasHouseBattleHealth"),
        tyBoard: t("Simulator.canvasHouseTyBoard"),
        lcLand: t("Simulator.canvasHouseLcLand"),
        lcDown: t("Simulator.canvasHouseLcDown"),
        sbThreads: t("Simulator.canvasHouseSbThreads"),
        sbHeld: t("Simulator.canvasHouseSbHeld"),
        sbCuts: t("Simulator.canvasHouseSbCuts"),
        sbDuel: t("Simulator.canvasHouseSbDuel"),
        scRim: t("Simulator.canvasHouseScRim"),
      },
      // --- jdm-illusions ---
      illusionRevealed: t("Simulator.canvasIllusionRevealed"),
      illusionCycles: (n) => t("Simulator.canvasIllusionCycles", { count: n }),
      illusionCircle: t("Simulator.canvasIllusionCircle"), // --- illusion-stage ---
      illusionCircleSub: t("Simulator.canvasIllusionCircleSub"),
      illusionLinesLabel: t("Simulator.canvasIllusionLinesLabel"), // --- plate-redesign --- (the house look's labels over the numeral)
      illusionCyclesLabel: t("Simulator.canvasIllusionCyclesLabel"),
      illusionHookRings: t("Simulator.canvasIllusionHookRings"),
      illusionHookNested: t("Simulator.canvasIllusionHookNested"),
      waveGaps: t("WaveTank.canvasGapsLabel"), // --- plate-redesign --- (Wave Tank's counter in the head block)
      waveSources: t("WaveTank.canvasSourcesLabel"),
      // --- odd-string-battle ---
      stringBattle: {
        title: t("Simulator.canvasSbTitle"),
        web: (n) => fill("Simulator.canvasSbWeb", { count: n }),
        badgeTop: t("Simulator.canvasSbBadgeTop"),
        badgeBottom: t("Simulator.canvasSbBadgeBottom"),
        wins: (name) => t("Simulator.canvasSbWins").replace("[name]", () => name), // a name may hold "$&"
        kills: (n) => fill("Simulator.canvasSbKills", { count: n }),
        draw: t("Simulator.canvasSbDraw"),
        team: (n) => fill("Simulator.canvasTeamFallback", { n }),
        threads: t("StringDuel.threads"), // --- string-battle-alive --- (the HUD's figure under the strings rule)
        held: t("Simulator.canvasSbHeld"), // --- string-battle-first-look --- (the banner's line when the steady threads crowned the winner)
      },
      stringDuel: { banner: t("StringDuel.banner") }, // --- string-battle-alive --- the FINAL DUEL banner
      // --- odd-power-layers ---
      powerLayers: {
        rules: {
          double: t("Simulator.canvasPlRuleDouble"),
          fibonacci: t("Simulator.canvasPlRuleFibonacci"),
          primes: t("Simulator.canvasPlRulePrimes"),
          plusOne: t("Simulator.canvasPlRulePlusOne"),
          random: t("Simulator.canvasPlRuleRandom"),
        },
        power: (n) => fill("Simulator.canvasPlPower", { n }),
        level: (n) => fill("Simulator.canvasPlLevel", { n }),
        newSound: t("Simulator.canvasPlNewSound"),
        soundOn: t("Simulator.canvasPlSoundOn"),
        warningTop: t("Simulator.canvasPlWarningTop"),
        warningBottom: t("Simulator.canvasPlWarningBottom"),
        layersLeft: (n) => fill("Simulator.canvasPlLayersLeft", { count: n }),
        layersLabel: t("Simulator.canvasPlLayersLabel"), // --- plate-redesign --- (the label over the head block's counter)
        freedom: t("Simulator.canvasPlFreedom"),
        freedomSub: (hits, seconds) => said("Simulator.canvasPlFreedomSub", { hits, seconds }),
      },
      // --- jdm-arena-games ---
      arena: {
        ko: t("ArenaGames.ko"),
        wins: (name) => t("ArenaGames.wins").replace("[name]", () => name),
        draw: t("ArenaGames.draw"),
        left: (n) => fill("ArenaGames.left", { count: n }),
        capture: t("ArenaGames.capture"),
        time: t("ArenaGames.time"),
        battleSub: (kos, hp) => fill("ArenaGames.battleSub", { kos, hp }),
        ctfSub: (a, b) => fill("ArenaGames.ctfSub", { a, b }),
        zone: t("ArenaGames.zone"),
        names: Array.from({ length: 20 }, (_, i) => t(`ArenaGames.name${i + 1}`)),
        firstTo: (n) => fill("ArenaGames.canvasFirstTo", { n }), // --- plate-redesign --- (Capture the Flag in the house look: the labels over the score)
        finalScore: t("ArenaGames.canvasFinalScore"),
        timeScore: t("ArenaGames.canvasTimeScore"),
      },
      // --- jdm-rhythm-runner ---
      jdmRhythm: {
        complete: t("JdmRhythm.complete"),
        completeSub: (jumps, onBeat, landings) => fill("JdmRhythm.completeSub", { jumps, onBeat, landings }),
        attempt: (n) => fill("JdmRhythm.attempt", { n }),
        auto: t("JdmRhythm.auto"),
        jumpHint: t("JdmRhythm.jumpHint"),
        bpm: (bpm) => fill("JdmRhythm.bpm", { bpm }),
        score: t("JdmRhythm.score"),
        miss: t("JdmRhythm.miss"),
        gameOver: t("JdmRhythm.gameOver"),
        gameOverSub: (hits, best) => fill("JdmRhythm.gameOverSub", { hits, best }),
        win: (n) => t("JdmRhythm.win", { n }), // --- finales-in-clip --- (review fix: plural-aware, ICU: "1 CATCH!", "22 ZŁAPANIA!")
        winSub: (best) => fill("JdmRhythm.winSub", { best }),
        streak: (n) => fill("JdmRhythm.streak", { n }),
        moveHint: t("JdmRhythm.moveHint"),
        catches: t("JdmRhythm.canvasCatches"), // --- plate-redesign --- (Paddle Keep-Up in the house look: the labels over the count and a win's result)
        bestStreak: t("JdmRhythm.canvasBestStreak"),
        onBeat: t("JdmRhythm.canvasOnBeat"), // --- plate-redesign --- (the Beat Runner in the house look: the label over its count of landings on the beat)
        tempo: (bpm) => fill("JdmRhythm.canvasTempo", { bpm }), // --- plate-redesign --- (and its tempo in words on the head block's quiet line)
      },
      // --- gerald-vortex ---
      vortex: {
        title: t("Vortex.canvasTitle"),
        swallowed: (n, total) => fill("Vortex.canvasSwallowed", { count: n, total }),
        pews: (n) => fill("Vortex.canvasPews", { count: n }),
        done: t("Vortex.canvasDone"),
        doneSub: (balls, notes) => t("Vortex.canvasDoneSub", { balls, notes }),
        funnelTitle: t("Vortex.canvasTitleFunnel"), // --- funnel-spin ---
        lapTime: (seconds) => fill("Vortex.canvasLapTime", { value: seconds }),
      },
      // --- gerald-journey ---
      journey: {
        banner: (n, total, name) => fill("Journey.canvasBanner", { n, total, name }),
        names: {
          rings: t("Journey.stage_rings"),
          glass: t("Journey.stage_glass"),
          pegs: t("Journey.stage_pegs"),
          multipliers: t("Journey.stage_multipliers"),
          funnel: t("Journey.stage_funnel"),
          bullseye: t("Journey.stage_bullseye"),
          home: t("Journey.stage_home"),
        },
        home: t("Journey.canvasHome"),
        homeTitle: t("Journey.canvasHomeTitle"),
        homeSub: (stages, seconds, score) => (score > 0 ? said("Journey.canvasHomeSubScore", { stages, seconds, score }) : said("Journey.canvasHomeSub", { stages, seconds })),
        score: (points) => fill("Journey.canvasScore", { points }),
      },
      // --- gerald-bullseye ---
      bullseye: {
        title: t("Bullseye.canvasTitle"),
        shot: (n, total) => fill("Bullseye.canvasShot", { n, total }),
        total: t("Bullseye.canvasTotal"),
        bullseye: t("Bullseye.canvasBullseye"),
        miss: t("Bullseye.canvasMiss"),
        finalTitle: (total) => fill("Bullseye.canvasFinal", { total }),
        finalSub: (shot, score, bullseyes) => fill("Bullseye.canvasFinalSub", { shot, score, bullseyes }),
        points: t("Bullseye.canvasPoints"), // --- plate-redesign --- (the head block's counter and verdict)
        verdictBull: t("Bullseye.canvasVerdictBull"),
        verdictNone: t("Bullseye.canvasVerdictNone"),
      },
      // --- merge-ring ---
      mergeRing: {
        title: t("MergeRing.canvasTitle"),
        caption: t("MergeRing.caption"),
        merges: (n) => fill("MergeRing.canvasMerges", { count: n }),
        top: t("MergeRing.canvasTop"),
        tier: (k) => t(`MergeRing.tier${Math.max(1, Math.min(10, k))}`),
        finalTitle: t("MergeRing.canvasFinal"),
        finalSub: (merges, seconds) => said("MergeRing.canvasFinalSub", { merges, seconds }),
        overflowTitle: t("MergeRing.canvasOverflow"),
        overflowSub: (top, merges) => t("MergeRing.canvasOverflowSub", { top, merges }),
        topTier: t("MergeRing.canvasTopTier"), // --- plate-redesign --- (the head block's counter and result)
        mergesLabel: t("MergeRing.canvasMergesLabel"),
      },
      // --- spiral-glass ---
      spiralGlass: {
        title: t("SpiralGlass.canvasTitle"),
        caption: t("SpiralGlass.caption"),
        tiles: (left, total) => fill("SpiralGlass.canvasTiles", { left, total }),
        count: (n) => fill("SpiralGlass.canvasCount", { count: n }),
        clearedTitle: t("SpiralGlass.canvasCleared"),
        clearedSub: (count, seconds) => fill("SpiralGlass.canvasClearedSub", { count, seconds }),
        timeoutTitle: t("SpiralGlass.canvasTimeout"),
        timeoutSub: (tiles) => t("SpiralGlass.canvasTimeoutSub", { tiles }),
        tilesLeft: t("SpiralGlass.canvasTilesLeft"), // --- plate-redesign --- (the head block's counter)
      },
      // --- song-ring ---
      songRing: {
        caption: t("SongRing.caption"),
        count: (lit, total) => fill("SongRing.canvasCount", { lit, total }),
        song: (id) => t(`SongRing.song_${id}`),
        doneSub: (notes, seconds) => fill("SongRing.canvasDoneSub", { notes, seconds }),
        timeoutTitle: t("SongRing.canvasTimeout"),
        timeoutSub: (lit, total) => fill("SongRing.canvasTimeoutSub", { lit, total }),
      },
      // --- sand-plate ---
      sandPlate: {
        doneTitle: t("SandPlate.canvasTitle"),
        doneSub: (notes) => t("SandPlate.canvasDoneSub", { count: notes }),
      },
      // --- beat-machine-tunes --- (the tune's name is Song Ring's)
      beatMachine: {
        tuneSub: (notes) => t("BeatMachine.canvasTuneSub", { count: notes }),
      },
      // --- blueprint --- Mode Lab: the badges, the clock, the team names and every catalog entry's own texts (a spec of a
      // link speaks its author's words)
      blueprint: {
        arenaFull: t("Blueprint.canvasArenaFull"),
        timeLeft: (s) => fill("Blueprint.canvasTimeLeft", { min: Math.floor(s / 60), sec: String(s % 60).padStart(2, "0") }),
        endedAt: (seconds) => fill("Blueprint.canvasEndedAt", { seconds }),
        teamNames: ["red", "blue", "green", "gold", "purple", "cyan"].map((c) => t(`Blueprint.team.${c}`)),
        nobody: t("Blueprint.canvasNobody"),
        fromLink: t("Blueprint.canvasFromLink"), // --- review fix (blueprint) --- (under a shared game's title: it is its author's)
        catalog: Object.fromEntries(
          BLUEPRINT_CATALOG_IDS.map((id) => {
            const has = (k: string) => t.has(`Blueprints.${id}.${k}`);
            const list = (k: string) => [0, 1, 2].filter((i) => has(`${k}${i}`)).map((i) => t(`Blueprints.${id}.${k}${i}`));
            return [id, { name: t(`Blueprints.${id}.name`), hud: list("hud"), says: list("say"), timeoutSay: has("timeoutSay") ? t(`Blueprints.${id}.timeoutSay`) : undefined }];
          }),
        ),
      },
      // --- gerald-conveyor ---
      conveyor: {
        title: t("Conveyor.canvasTitle"),
        loadedEscaped: (loaded, escaped) => fill("Conveyor.canvasLoadedEscaped", { loaded, escaped }),
        loadedOverflow: (loaded, overflow) => fill("Conveyor.canvasLoadedOverflow", { loaded, overflow }),
        loadedLanded: (loaded, landed) => fill("Conveyor.canvasLoadedLanded", { loaded, landed }),
        frozen: (n) => fill("Conveyor.canvasFrozen", { count: n }),
        doneRings: t("Conveyor.canvasDoneRings"),
        doneBowl: t("Conveyor.canvasDoneBowl"),
        donePegs: t("Conveyor.canvasDonePegs"),
        timeUp: t("Conveyor.canvasTimeUp"),
        outWord: t("Conveyor.canvasOutWord"), // --- conveyor-count --- (Lane E, E6) the big counter's word
        loadedWord: t("Conveyor.canvasLoadedWord"),
        landedWord: t("Conveyor.canvasLandedWord"),
        spilled: (n) => fill("Conveyor.canvasSpilled", { count: n }),
      },
      // --- orb-grid ---
      orbGrid: {
        // (ICU plurals: `n` picks the form, `count` is shown as the account writes it – "1089", no grouping)
        hud: (count) => t("OrbGrid.canvasHud", { n: Number(count), count }),
        settledTitle: t("OrbGrid.canvasSettled"),
        settledSub: (count, seconds) => said("OrbGrid.canvasSettledSub", { n: Number(count), count, seconds }),
        timeTitle: t("OrbGrid.canvasTime"),
        timeSub: (settled, count) => t("OrbGrid.canvasTimeSub", { settled, count }),
        // --- orb-rhythm --- the IN PHASE banner and a rhythm clip that ends between two of them
        phaseTitle: t("OrbGrid.canvasPhase"),
        phaseSub: (count, seconds) => said("OrbGrid.canvasPhaseSub", { n: Number(count), count, seconds }),
        rhythmTimeSub: (cycle) => t("OrbGrid.canvasRhythmTimeSub", { cycle }),
      },
      // --- odd-maze ---
      maze: {
        title: t("Maze.canvasTitle"),
        badgeTop: t("Maze.canvasBadgeTop"),
        badgeBottom: t("Maze.canvasBadgeBottom"),
        out: (place) => fill("Maze.canvasOut", { place }),
        wins: (name) => t("Maze.canvasWins").replace("[name]", () => name), // a name may hold "$&"
        time: (seconds) => fill("Maze.canvasTime", { seconds }),
        timeUp: t("Maze.canvasTimeUp"),
        closest: (name) => t("Maze.canvasClosest").replace("[name]", () => name),
        caption: t("Maze.canvasCaption"),
        toExit: t("Maze.canvasToExit"), // --- plate-redesign --- (Maze in the house look: the label over the leader's count)
        team: (n) => fill("Simulator.canvasTeamFallback", { n }),
      },
      // --- beat-drop ---
      beatDrop: {
        title: t("BeatDrop.canvasTitle"),
        bpm: (bpm) => fill("BeatDrop.canvasBpm", { bpm }),
        landings: (n, total) => fill("BeatDrop.canvasLandings", { count: n, total }),
        song: t("BeatDrop.canvasSong"),
        done: t("BeatDrop.canvasDone"),
        // --- end-banner --- (a result a person would say: "32 landings, not one late"; a miss of a millisecond or more is named)
        doneSub: (landings, errorMs) => (errorMs < BEAT_DROP_ON_TIME_MS ? t("BeatDrop.canvasDoneSub", { count: landings }) : t("BeatDrop.canvasDoneSubOff", { count: landings, ms: Math.ceil(errorMs) })),
      },
      // --- bounce-math ---
      bounceMath: {
        bounce: t("BounceMath.hudBounce"),
        speed: t("BounceMath.hudSpeed"),
        size: t("BounceMath.hudSize"),
        gravity: t("BounceMath.hudGravity"),
        rule: (n, fires) => fill("BounceMath.hudRule", { n, fires }),
      },
      // --- unlimited ---
      unlimited: {
        realTime: (ratio) => fill("Unlimited.canvasRealTime", { ratio }),
        arenaFull: t("Unlimited.canvasArenaFull"),
        balls: (count) => fill("Unlimited.canvasBalls", { count }),
        ateArena: t("Unlimited.canvasAteArena"),
      },
      // --- odd-territory ---
      territory: {
        vs: t("Territory.canvasVs"),
        pickSide: t("Territory.canvasPickSide"),
        badgeTop: t("Territory.canvasBadgeTop"),
        badgeBottom: t("Territory.canvasBadgeBottom"),
        powers: { vortex: t("Territory.canvasPowerVortex"), bomber: t("Territory.canvasPowerBomber"), painter: t("Territory.canvasPowerPainter"), ghost: t("Territory.canvasPowerGhost") },
        wins: (name) => t("Territory.canvasWins").replace("[name]", () => name), // a name may hold "$&"
        draw: t("Territory.canvasDraw"),
        share: (pct) => fill("Territory.canvasShare", { pct }),
        team: (n) => fill("Simulator.canvasTeamFallback", { n }),
      },
      // --- land-claim ---
      landClaim: {
        title: t("LandClaim.canvasTitle"),
        domination: t("LandClaim.canvasDomination"),
        close: t("LandClaim.canvasClose"),
        claims: (name) => t("LandClaim.canvasClaims").replace("[name]", () => name), // a name may hold "$&"
        wins: (name) => t("LandClaim.canvasWins").replace("[name]", () => name),
        share: (pct) => fill("LandClaim.canvasShare", { pct }),
        noLand: t("LandClaim.canvasNoLand"),
        left: (count) => fill("LandClaim.canvasLeft", { count }),
        steals: (count) => fill("LandClaim.canvasSteals", { count }),
        balls: (count) => fill("LandClaim.canvasBalls", { count }),
        more: (count) => fill("LandClaim.canvasMore", { count }),
        team: (n) => fill("Simulator.canvasTeamFallback", { n }),
      },
      // --- string-circle --- the String Battle's circle style
      stringCircle: {
        title: t("StringCircle.canvasTitle"),
        wins: (name) => t("StringCircle.canvasWins").replace("[name]", () => name), // a name may hold "$&"
        rim: (pct) => fill("StringCircle.canvasRim", { pct }),
        draw: t("StringCircle.canvasDraw"),
        more: (count) => fill("StringCircle.canvasMore", { count }),
        team: (n) => fill("Simulator.canvasTeamFallback", { n }),
      },
      // --- uncap-all ---
      uncap: {
        speed: (speed) => fill("Uncap.canvasSpeed", { speed }),
        overflow: (count) => fill("Uncap.canvasOverflow", { count }),
      },
      // --- fight-league --- (fighter and ability names are proper names: they stay as they are)
      fightLeague: {
        vs: t("FightLeague.canvasVs"),
        fight: t("FightLeague.canvasFight"),
        ko: t("FightLeague.canvasKo"),
        doubleKo: t("FightLeague.canvasDoubleKo"),
        wins: (name) => t("FightLeague.canvasWins").replace("[name]", () => name), // a name may hold "$&"
        winTeam: (names) => t("FightLeague.canvasWinTeam").replace("[names]", () => names),
        draw: t("FightLeague.canvasDraw"),
        time: t("FightLeague.canvasTime"),
        winSub: (hp, hits) => fill("FightLeague.canvasWinSub", { hp, hits }),
        speed: t("FightLeague.canvasSpeed"),
        damage: t("FightLeague.canvasDamage"),
        attack: t("FightLeague.canvasAttack"),
        cast: t("FightLeague.canvasCast"),
        ready: t("FightLeague.canvasReady"),
        sudden: t("FightLeague.canvasSudden"), // --- fl-overhaul ---
        // --- fl-overhaul --- (Stage 3) the banners, the callouts and the plates (a division's and a role's names: the picker's own)
        firstBlood: t("FightLeague.canvasFirstBlood"),
        perfect: t("FightLeague.canvasPerfect"),
        clutch: t("FightLeague.canvasClutch"),
        blocked: t("FightLeague.canvasBlocked"),
        dodge: t("FightLeague.canvasDodge"),
        immune: t("FightLeague.canvasImmune"),
        interrupted: t("FightLeague.canvasInterrupted"),
        clash: t("FightLeague.canvasClash"),
        critical: t("FightLeague.canvasCritical"), // --- fl-heavy ---
        combo: (n) => t("FightLeague.canvasCombo").replace("[n]", () => String(n)),
        suddenDeath: t("FightLeague.canvasSuddenDeath"),
        whoWins: t("FightLeague.canvasWhoWins"),
        winsPlate: (name) => t("FightLeague.canvasWinsPlate").replace("[name]", () => name),
        division: (id) => t(`FightLeague.division_${id}`),
        role: (id) => t(`FightLeague.role_${id}`),
        fanMade: t("FightLeague.canvasFanMade"), // --- legal-audit --- the permanent badge
        // --- end fl-overhaul ---
        // --- fl-noir --- the noir stats block's state tags
        house: {
          health: t("FightLeague.canvasHouseHealth"),
          standing: t("FightLeague.canvasHouseStanding"),
          damage: t("FightLeague.canvasHouseDamage"),
          // --- heavy-rules --- (the head's words, their [a] and [n] still in: the painter sets the names)
          hook2: t("FightLeague.canvasFlHook2"),
          hook3: t("FightLeague.canvasFlHook3"),
          hook4: t("FightLeague.canvasFlHook4"),
          hookBracket: t("FightLeague.canvasFlHookBracket"),
          hookBoss: t("FightLeague.canvasFlHookBoss"),
          bossWins: t("FightLeague.canvasFlBossWins"),
          healthLeft: t("FightLeague.canvasFlHealthLeft"),
          won: t("FightLeague.canvasFlWon"),
        }, // --- plate-redesign --- (Fight League's chrome in the house look: the counter's labels and the block's row)
        states: {
          normal: t("FightLeague.canvasStateNormal"),
          knockback: t("FightLeague.canvasStateKnockback"),
          stunned: t("FightLeague.canvasStateStunned"),
          casting: t("FightLeague.canvasStateCasting"),
          shielded: t("FightLeague.canvasStateShielded"),
          slowed: t("FightLeague.canvasStateSlowed"),
          buffed: t("FightLeague.canvasStateBuffed"),
          dead: t("FightLeague.canvasStateDead"),
        },
        // --- fl-overhaul --- (Stage 5) the story's tags, the shows' banners and cards, the win chance (a name may hold "$&")
        shows: {
          upset: t("FightLeague.canvasUpset"),
          comeback: t("FightLeague.canvasComeback"),
          finish: (ability) => t("FightLeague.canvasFinish").replace("[ability]", () => ability),
          game: (n) => t("FightLeague.canvasGame").replace("[n]", () => String(n)),
          seriesPoint: t("FightLeague.canvasSeriesPoint"),
          seriesWin: (name, a, b) => t("FightLeague.canvasSeriesWin").replace("[name]", () => name).replace("[a]", () => String(a)).replace("[b]", () => String(b)),
          rematch: t("FightLeague.canvasRematch"),
          round: (code) => t(`FightLeague.canvasRound_${code}`),
          champion: t("FightLeague.canvasChampion"),
          bossFalls: (name) => t("FightLeague.canvasBossFalls").replace("[name]", () => name),
          bossSurvives: (n, total) => t("FightLeague.canvasBossSurvives").replace("[n]", () => String(n)).replace("[total]", () => String(total)),
          wave: (n, m) => t("FightLeague.canvasWave").replace("[n]", () => String(n)).replace("[m]", () => String(m)),
          phase2: t("FightLeague.canvasPhase2"),
          challenger: t("FightLeague.canvasChallenger"),
          underdog: t("FightLeague.canvasUnderdog"),
          buffed: t("FightLeague.canvasBuffed"),
          nerfed: t("FightLeague.canvasNerfed"),
          winChance: t("FightLeague.canvasWinChance"),
          est: t("FightLeague.canvasEst"),
          decider: t("FightLeague.canvasDecider"),
          beat: (names) => t("FightLeague.canvasBeat").replace("[names]", () => names),
        },
      },
      // --- perfect-fit --- the box as the account writes it (rows × columns), its classic count in the page's style, the Tetris
      // counter and a clear's banner in words ("four lines")
      perfectFit: {
        box: (rows, cols) => fill("PerfectFit.canvasBox", { rows, cols }),
        ways: (count) => fill("PerfectFit.canvasWays", { count: pfNumber.format(count) }),
        noDrop: t("PerfectFit.canvasNoDrop"),
        noTiling: t("PerfectFit.canvasNoTiling"),
        lines: (count) => t("PerfectFit.canvasLines", { count }),
        banner: (count) => t("PerfectFit.bannerLines", { count }).replace("[words]", String(t("PerfectFit.numberWords")).split("|")[count] ?? String(count)),
        piecesIn: t("PerfectFit.canvasPiecesIn"), // --- plate-redesign --- (the head block's counter and verdict)
        linesLabel: t("PerfectFit.canvasLinesLabel"),
        fits: t("PerfectFit.canvasFits"),
      },
    };
  }, [t, said, locale, pfNumber /* --- perfect-fit --- */, hudLocale /* --- plate-redesign --- */]);
  fightWordsRef.current = labels.fightLeague?.house ?? DEFAULT_FL_HOUSE_LABELS; // --- fight-question ---

  // --- gerald-faces --- what the canvas needs to draw the ball characters, and the cat chirp through the ToneGenerator
  const characterRender = useMemo(
    () => characterRenderOptions(s),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.ballFace, s.faceOverImage, s.ballName, s.nameLabel, s.ballSquash, s.faceSounds, s.hitSoundMode],
  );
  // (--- play-on-arrival --- (C-g3 review) through the held voice too, while a run that started on arrival waits for its first
  // tap: a suspended context would keep each chirp and play them all at once on that tap)
  const onCharacterChirp = useCallback((kind: ChirpKind) => (soundWaitsRef.current && audioRef.current ? heldVoice(audioRef.current) : audioRef.current)?.playCharacterChirp(kind), []);
  // --- end gerald-faces ---

  // --- teams --- the roster, names, scoreboard and translated labels the canvas draws with (null without a roster)
  const teamRender = useMemo<CanvasTeamOptions | null>(() => {
    const options = teamRenderOptions(s);
    if (!options) return null;
    const fill = (key: string, token: string, value: string | number) => t(key).replace(`[${token}]`, () => String(value)); // a name may hold "$&"
    return {
      ...options,
      labels: {
        bounces: t("Simulator.canvasTeamBounces"),
        walls: t("Simulator.canvasTeamWalls"),
        escapes: t("Simulator.canvasTeamEscapes"),
        kills: t("Simulator.canvasTeamKills"), // --- review fix (modes-gerald-odd) --- a String Battle's columns and banner
        win: t("Simulator.canvasTeamWin"),
        tiles: t("Territory.canvasTiles"), // --- odd-territory --- Territory's tiles column and banner line
        blocks: t("LandClaim.canvasBlocks"), // --- land-claim --- Land Claim's blocks column
        wins: (name) => fill("Simulator.canvasTeamWins", "name", name),
        tie: t("Simulator.canvasTeamTie"),
        team: (n) => fill("Simulator.canvasTeamFallback", "n", n),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.teams, s.showBallNames, s.showScoreboard, s.scoreboardPosition, t]);
  useEffect(() => {
    teamsPlayRef.current = settings.teams.length > 0 && (MULTI_BALL_MODES.includes(settings.mode) || settings.mode === "maze"); // --- odd-maze --- (its roster's winner banner holds too)
  }, [settings.teams, settings.mode]);
  // --- end teams ---

  // --- captions --- the captions, the clip length their countdown / progress run to and the translated canvas words (null without captions)
  const captionRender = useMemo<CanvasCaptionOptions | null>(
    () => captionRenderOptions(s, { wall: t("Simulator.canvasCaptionWall"), question: t("Simulator.canvasCaptionQuestion") }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.captions, s.recordingDuration, t],
  );

  // --- jdm-race --- the racers' names, colours and emoji (the Teams roster, then the racer palette), the overlays, the cup and
  // the translated words the canvas draws with (null outside the race)
  const raceRender = useMemo<CanvasRaceOptions | null>(() => {
    if (s.mode !== "race") return null;
    const ct = (key: string) => t(`Controls.${key}`);
    const roster = raceRoster(s.teams, defaultRacerNames(ct, s, t("Simulator.canvasHouseSideNames")), resolveRaceTrackSettings({ racers: s.rcRacers }).racers); // --- review fix (uncap-all) --- (a slot per racer of the grid)
    const fill = (key: string, vars: Record<string, string | number>) => {
      let text = t(key);
      for (const [k, v] of Object.entries(vars)) text = text.replace(`[${k}]`, () => String(v)); // a name may hold "$&"
      return text;
    };
    return {
      ...roster,
      showStandings: s.rcStandings,
      showMiniMap: s.rcMiniMap,
      cupEnabled: s.rcCup,
      cup: raceCup,
      cupTitle: cupTitleOf(ct, s),
      runKeyPrefix: RACE_RUN_PREFIX,
      labels: {
        go: t("Simulator.canvasRaceGo"),
        standings: t("Simulator.canvasRaceStandings"),
        leader: t("Simulator.canvasRaceLeader"),
        lap: (n, total) => fill("Simulator.canvasRaceLap", { n, total }),
        finalLap: t("Simulator.canvasRaceFinalLap"),
        finish: t("Simulator.canvasRaceFinish"),
        swap: t("Simulator.canvasRaceSwap"),
        passes: (a, b) => fill("Simulator.canvasRacePasses", { a, b }),
        takesLead: (a) => fill("Simulator.canvasRaceTakesLead", { a }),
        swapped: (a, b) => fill("Simulator.canvasRaceSwapped", { a, b }),
        wins: (a) => fill("Simulator.canvasRaceWins", { a }),
        dnf: t("Simulator.canvasRaceDnf"),
        podium: t("Simulator.canvasRacePodium"),
        place: (n) => (n >= 1 && n <= 3 ? t(`Simulator.canvasRacePlace${n}`) : fill("Simulator.canvasRacePlaceN", { n })),
        race: (n) => fill("Simulator.canvasRaceNumber", { n }),
        points: t("Simulator.canvasRacePoints"),
        lapWord: t("Simulator.canvasRaceLapWord"), // --- plate-redesign --- (the race in the house look: the labels over the head block's count)
        leads: t("Simulator.canvasRaceLeads"),
        locale: hudLocale, // --- plate-redesign --- (the gaps in the page's decimal mark)
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.mode, s.teams, s.themeId, s.rcRacers, s.rcStandings, s.rcMiniMap, s.rcCup, s.rcCupTitle, s.rcFeature, raceCup, t]);

  // "Find Simulation" only makes sense for a run that can finish (see runNeverFinishes: endless modes, Rain, countdown off, cycles at never).
  const showFinder = settings.mode === "perfectFit" /* --- perfect-fit --- (the solution seeds and the beat) */ || settings.mode === "brickRebuild" /* --- brick-rebuild --- (its first smash's outcomes) */ || (settings.mode === "landClaim" && settings.lcLayout === "pyramid") /* --- land-claim-pyramid --- (the summit's fall is always there to find) */ || settings.mode === "orbGrid" /* --- orb-rhythm --- (a field that never settles still has its in-phase moment to find) */ || (settings.mode === "doublePendulum" && settings.dpFan) /* --- chaos-fan --- (a looping fan still has its split to find) */ || settings.mode === "hoops" /* --- bead-hoops --- (a looping run still has its lift order and its "all up" moment to find) */ || settings.mode === "ellipseFoci" /* --- ellipse-foci --- (the convergences on the beat, the longest collapse) */ || (settings.mode === "beatMachine" && settings.bmVariant === "marbles") /* --- beat-machine --- (the marble machine's seeded phrases) */ || (settings.mode === "vortex" && settings.vxRelease === "rings") /* --- funnel-spin --- (a looping ring run still has its last ring's vanish to put on a bar line) */ || (settings.mode === "colourSort" && !csSortSettles(settings.csRule)) /* --- colour-sort --- (its first sort's outcomes; a rule that lets balls back in only settles: nothing to find) */ || !runNeverFinishes(settings.mode, { ...modeSettingsOfSettings(settings), paintPicture: !!paintPicture /* --- review fix (modes-rhythm) --- */ }); // --- jdm-double-pendulum --- (endless) --- jdm-illusions --- (illusion) --- page-finder-request --- (A-g1 review) the mode settings Find searches with (modeSettingsOfSettings, as pageFinderRequest), so a later option's loop or finish reaches the decision too (Sand Plate's loop did not)
  // --- jdm-polyrhythm --- a fixed-length run explains itself in the words of its mode.
  const finderFixedKey = settings.mode === "polyrhythm" ? "Simulator.finderFixedPolyrhythm" : settings.mode === "doublePendulum" ? "Simulator.finderFixedDoublePendulum" : settings.mode === "illusion" ? "Simulator.finderFixedIllusion" : settings.mode === "sandPlate" ? "Simulator.finderFixedSandPlate" /* --- sand-plate --- (its notes × the note length, plus the finale) */ : "Simulator.finderFixed"; // --- jdm-double-pendulum --- (the clip length) --- jdm-illusions --- (illusion)
  // --- odd-power-layers --- Power Layers explains a fixed run length as its hit count × the bounce period.
  const plFinderFixedKey = settings.mode === "powerLayers" ? "Simulator.finderFixedPowerLayers" : finderFixedKey;
  // --- odd-territory --- Territory explains a fixed run length as its countdown (the seed only picks the winner).
  const tyFinderFixedKey = settings.mode === "territory" ? "Territory.finderFixed" : settings.mode === "landClaim" ? "LandClaim.finderFixed" /* --- land-claim --- (a steal battle lasts its duration) */ : plFinderFixedKey;
  // --- gerald-multipliers --- with a count target the multipliers board is rigged by count (within 5 %), not by duration.
  const mpCountSearch = settings.mode === "multipliers" && settings.mpTarget > 0;
  // --- obstacle-editor --- the obstacles can be dragged on the canvas while the run is not going (before the start, paused)
  const obstacleEditing = supportsObstacles(s.mode) && s.obstacles.length > 0 && (!isStarted || isPaused) && !finished && !isRecording && !isSearching;
  const onObstaclesChange = useCallback((obstacles: EditorObstacle[]) => update({ obstacles }), [update]);
  // --- review fix (modes-rhythm) --- a found seed was measured at the old canvas size (another size can play out differently,
  // float rounding alone sees to that): a resize drops it and its promise, like the other edits that change the run – but
  // not in the arena games, whose seeds replay exactly on any canvas (seedSurvivesResize)
  const onCanvasSizeChange = useCallback(() => {
    if (seedSurvivesResize(settings.mode)) return;
    engineRef.current?.setSeed(null);
    setSearchResult((r) => (r?.found ? null : r));
  }, [settings.mode]);
  // --- end obstacle-editor ---
  // --- site-redesign --- the studio's mode picker and the stage strip's seed readout
  const [modePickerOpen, setModePickerOpen] = useState(false);
  const openModePicker = useCallback(() => setModePickerOpen(true), []);
  const closeModePicker = useCallback(() => setModePickerOpen(false), []);
  const getStripSeed = useCallback(() => {
    const engine = engineRef.current;
    return engine ? { seed: engine.getSeed(), pinned: engine.getPinnedSeed() !== null } : null;
  }, []);

  // --- desktop-exe --- what the Desktop group (sections/DesktopSection.tsx) may use of the page: it renders nothing on the website
  const desktopPage: DesktopPageHooks = {
    settings,
    update,
    applySettings: loadPresetSettings,
    changeMode,
    runJobs: batchRender.runJobs,
    batchRun: batchRender.panel.run,
    cancelExport: cancelFastExport,
    fastExport,
    busy: isRecording || isSearching || fastRunning || batchRender.running || !engineReady || projectFiles.panel.busy === "import",
    recording: isRecording, // --- manual-update ---
    selectMelody: onCustomSoundSelect,
    currentMelody: customSoundId,
    getWorld: () => splitRunnerRef.current?.canvasSize() ?? (engineRef.current ? { width: engineRef.current.config.width, height: engineRef.current.config.height } : null),
    pageSeed: () => engineRef.current?.getSeed() ?? 1,
    modeQuestion: (look) => modeQuestion(t, look), // --- question-gene ---
    copy: (botMessages.ViralBot ?? {}) as BotCopy,
    locale: isBotLocale(botLocale) ? botLocale : "en",
    actions: {
      startPause: () => (isStarted ? setIsPaused((p) => !p) : void start()),
      restart,
      fastExport: () => void startFastExport(),
      record: () => void toggleRecording(),
      find: () => void (isSearching ? cancelFinder() : runFinder()),
    },
    media: { song: (f) => void onMusicUpload(f), video: (f) => videoBeats.panel.onImport(f), midi: (f) => void onCustomMidiUpload(f), image: onBallImageUpload, project: projectFiles.importFile },
  };
  // --- end desktop-exe ---

  // --- site-redesign --- the studio: the stage (strip, canvas in its frame, timeline, transport bar, Find Simulation, notes)
  // goes between the rail and the panel (Controls.tsx lays the three zones out); the overlays stay on the canvas.
  const fastExportPanel = { state: fastExport, supported: fastSupported, disabled: isRecording || isSearching || !engineReady || projectFiles.panel.busy === "import" || batchRender.running || splitRender !== null, handPlay: handPlayed, onStart: startFastExport, onCancel: cancelFastExport }; // --- fast-render --- (not while a project is being opened: its settings and media arrive over several renders) --- jdm-rhythm-runner --- (nor for a run played by hand) --- split-screen --- (nor during a race: it renders one arena)
  const finderShown = showFinder || finderOutcome !== null; // --- rigged --- (the outcomes)
  // --- clip-check --- (round five S4.1) the Clip check row is offered where the page offers Find, for one arena outside the daily
  // challenge, and not for a run played by hand (a headless run cannot replay it)
  const clipCheckPanel: ClipCheckPanelProps | undefined =
    finderShown && settings.arenaCount < 2 && !dailyOn && !handPlayed ? { run: checkClip, stamp: `${settingsStamp}|${pinnedSeed}`, disabled: isRecording || isSearching || fastRunning || batchRender.running || !engineReady } : undefined;
  // --- find-answers --- (round three S1.3) the words of the Find block's own button: the bar's Find button's
  const finderGoWords = isSearching ? t("Controls.cancelSearch") : (outcomeButtonText(said, finderOutcome, outcomeText) ?? (mpCountSearch ? t("Controls.mpFindTarget", { target: settings.mpTarget }) : said("Controls.findDurationSimulation", { duration: findDuration })));
  const scrim = "absolute inset-0 flex items-center justify-center bg-bg/80";
  // --- plate-redesign --- the stage's parts, placed by width below: the strip, what follows a finished run, the Find block
  // and the notes. From 1024 px they are the notes column beside the frame; below, the notes sheet
  const stripProps = {
    modeName: t(`${stageWordsKey(s, t.has)}.name`), // --- lab-stage-name --- (round four M3.3: a Mode Lab game by its own name)
    onOpenModePicker: openModePicker,
    getSeed: getStripSeed,
    timeLabelRef,
    clipSec: s.recordingDuration,
    resolution: s.recordingResolution,
  };
  // (the state line of the notes column: one sentence for what the stage is doing. A finished run's is the run-end block's verdict)
  const foundHere = !!searchResult?.found && (!isStarted || foundReady);
  const stateLine = isRecording ? (
    <RecordingLine clipSec={s.recordingDuration} />
  ) : isSearching ? (
    t("Simulator.findingSimulation")
  ) : foundHere && searchResult ? (
    said("Simulator.readyToStartSimulationFor", { duration: searchResult.duration.toFixed(1) })
  ) : !isStarted ? (
    searchResult && !searchResult.found ? t("Simulator.didNotFind") : t(touch ? "SiteRedesign.studio.stateReadyTouch" : "SiteRedesign.studio.stateReady")
  ) : finished ? (
    runEnd ? null : runStatusWords
  ) : isPaused ? (
    t("SiteRedesign.studio.statePaused")
  ) : (
    t("SiteRedesign.studio.statePlaying")
  );
  // --- plate-redesign --- the notice about flashing lights as a sentence, before a run that can flash and while it plays
  // (lib/flashNotice.ts: the notes' state block; on the sheet layout the bar's foot line says it before a run too)
  const flashLine = runCanFlash(s) && !isRecording && !(isStarted && finished) ? t("SiteRedesign.studio.stateFlash") : null;
  // --- plate-redesign --- (the sheet layout's bar says what Find is doing and what it found in its second row, in the foot
  // line's place: the notes with the whole of it are one tap away, on the row's clock)
  const findLine = !isStarted && !isRecording && (isSearching || !!searchResult);
  // (a notice of the notes that a visitor has to see – a recording that could not start, a share code that could not be read,
  // a link too long to shorten, a fast export that failed, and on the sideways layout the end of a search – brings the notes
  // sheet up below 1024 px: its key, new for each notice)
  const notesAlert = recordingError ? "recording" : shareCode.notice ? `code-${shareCode.notice}` : shareTooLarge ? "long-link" : fastExport.status === "error" ? "fast-export" : sideways && !isStarted && !isSearching && searchResult ? `find-${searchResult.found ? searchResult.seed : "miss"}` : null;
  const finderRow = "flex min-h-10 items-center justify-between gap-3";
  const finderLabel = "shrink-0 text-ink-2";
  const afterRun = (
    <>
      {/* --- daily-gallery --- a finished daily run: its result and the invitation to share it (--- daily-panel --- under the bar: over the stage it covered the verdict) */}
      {isStarted && finished && !isRecording && daily.result && wide && <DailyResultPanel result={daily.result} />}
      {/* --- run-end --- what to do next once the run is over: under the bar, never on the canvas (so never recorded) */}
      {isStarted && finished && !isRecording && runEnd && (
        <RunEndCard
          seconds={runEnd.seconds}
          pinned={runEnd.pinned}
          exportDisabled={fastRunning ? "busy" : (fastExportPanel.disabled || handPlayed) && !(recordingSupported && !fastRunning && !batchRender.running) /* --- whole-run-export --- (off while an export runs, and busy) */}
          onExport={() => void (fastExportPanel.disabled || handPlayed ? toggleRecording() : startFastExport(runEnd.seconds)) /* --- whole-run-export --- (the file lasts the whole run; Record Video still stops at the Clip Length) */}
          onCopyLink={() => void copyShareLink(runEnd.seed)}
          onNewRun={newRun}
          daily={daily.result /* --- daily-panel --- (a phone's dock says it: the panel under the bar lies behind it) */}
        />
      )}
    </>
  );
  const underBar = (
    <>
      {finderShown && (
        <div className="studio-finder" data-testid="finder-strip">
          {/* --- plate-redesign --- in the notes column (from 1024 px) Find is a group label and rows of label and field */}
          <div className="flex flex-col">
            <span className="mb-1.5 flex items-center text-sm font-medium text-ink-3">
              {t("Controls.findSimulation")}
              <Tooltip text={t("Controls.findSimulationTip")} />
            </span>
            {/* --- rigged --- the outcome to search for */}
            {finderOutcome !== null && <FinderOutcomeSelect outcomes={finderOutcomes} outcome={finderOutcome} onOutcome={setFindOutcome} rows disabled={isSearching} battle={BATTLE_WINNER_MODES.includes(settings.mode) && settings.mode !== "maze"} /* --- odd-string-battle --- --- odd-maze --- (the maze's winner is the first ball out: the classic hint) */ territory={settings.mode === "territory"} /* --- odd-territory --- */ landClaim={settings.mode === "landClaim"} /* --- land-claim --- */ />}
            <div className={finderRow}>
              <label className="min-w-0 leading-tight text-ink-2" /* --- plate-redesign --- (a long name takes two lines: the track keeps 96 px) */ htmlFor="find-duration">
                {t("Controls.duration")}
              </label>
              <SliderTrack id="find-duration" settingKey="findDuration" label={t("Controls.duration")} value={findDuration} range={RANGES.findDuration} onChange={typeFindDuration /* --- find-target-follows --- (A-g1 review) */} className="min-w-24 flex-1 cursor-pointer" namedByLabel /* --- unlimited-sizes --- the wide track with Wide sliders on (its <label> names it, as before) */ />
              {/* --- uncap-all --- any run length from the minimum up (a search for a 10-minute run is the owner's call) (--- unlimited-sizes --- any length above 0) */}
              <NumberField value={findDuration} onCommit={typeFindDuration /* --- find-target-follows --- (A-g1 review) */} label={t("Controls.duration")} range={RANGES.findDuration} rules={rulesForRange(RANGES.findDuration, "findDuration")} disabled={isSearching} settingKey="findDuration" />
            </div>
            {/* --- unlimited-sizes --- how close a found run must come (±s, any tolerance above 0) and how many seeds the search tries (any count)
                (review fix) each label stays with its field, and the pairs wrap: on a phone (360-390 px, the Polish and Spanish
                labels the longest) Max seeds goes onto its own line instead of widening the page */}
            <div className="contents" data-testid="finder-limits">
              <span className={finderRow}>
                <label className={finderLabel} htmlFor="find-tolerance">
                  {t("Controls.tolerance")}
                </label>
                <NumberField id="find-tolerance" value={findTolerance} onCommit={setFindTolerance} label={t("Controls.tolerance")} range={FIND_TOLERANCE_RANGE} rules={{ min: 0, above: true }} disabled={isSearching} settingKey="findTolerance" className="w-20" />
              </span>
              <span className={finderRow}>
                <label className={finderLabel} htmlFor="find-max-seeds">
                  {t("Controls.maxSeeds")}
                </label>
                <NumberField id="find-max-seeds" value={findMaxSeeds} onCommit={setFindMaxSeeds} label={t("Controls.maxSeeds")} range={FIND_MAX_SEEDS_RANGE} rules={{ min: 1, integer: true }} disabled={isSearching} settingKey="findMaxSeeds" className="w-20" />
              </span>
            </div>
          </div>
          {/* --- rigged --- an outcome search's explanation and fields */}
          {finderOutcome !== null && <FinderOutcomeFields outcome={finderOutcome} escapeAt={findEscapeAt} onEscapeAt={setFindEscapeAt} winner={findWinnerTeam} onWinner={setFindWinner} teamNames={winnerNames} disabled={isSearching} battle={BATTLE_WINNER_MODES.includes(settings.mode) && settings.mode !== "maze"} /* --- odd-string-battle --- --- odd-maze --- (the maze's winner is the first ball out: the classic hint) */ territory={settings.mode === "territory"} /* --- odd-territory --- */ landClaim={settings.mode === "landClaim"} /* --- land-claim --- */ count={findCount} onCount={(n) => setFindCount(Math.max(1, Math.round(n)))} /* --- fl-overhaul --- (Stage 5) */ divergeLatestSec={divergeLatestSec} forwardSec={fanForwardSteps(settings.dpForwardSec) / FAN_STEPS_PER_SEC} /* --- low-findings-2 --- */ />}
          {isSearching && searchProgress && (
            <div className="mt-3 space-y-1.5" data-search-arena={searchProgress.arena ?? 0 /* --- split-screen --- */}>
              <div className="h-0.5 w-full overflow-hidden bg-surface-3">
                <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${(searchProgress.seedsTested / searchProgress.maxSeeds) * 100}%` }} />
              </div>
              <div className="flex items-center justify-between text-xs text-ink-3">
                <span className="num">{searchProgress.depthLeftMs !== undefined /* --- finder-depth --- */ ? t("Controls.seedProgressDeeper", { tested: searchProgress.seedsTested, left: Math.ceil(searchProgress.depthLeftMs / 1000) }) : t("Controls.seedProgress", { tested: searchProgress.seedsTested, max: searchProgress.maxSeeds })}</span>
                {searchOutcome !== "duration" /* --- rigged --- */ ? <span>{outcomeProgressText(said, searchOutcome, searchProgress)}</span> : searchProgress.bestDuration > 0 && <span>{said("Controls.closestDuration", { duration: searchProgress.bestDuration.toFixed(1) })}</span>}
              </div>
            </div>
          )}
          {!isSearching && searchResult && !searchResult.found && (
            <div className="mt-3 flex items-start gap-2 border-t border-line pt-3">
              <IconWarning size={16} className="mt-0.5 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-danger">{t("Controls.didNotFind")}</p>
                <p className="text-xs text-ink-2">{outcomeMissText(said, searchResult, outcomeText) /* --- rigged --- */ ?? (searchResult.fixedDuration ? said(settings.mode === "doublePendulum" ? "Controls.dpFixedRunLength" : settings.mode === "powerLayers" ? "Controls.plFixedRunLength" /* --- odd-power-layers --- */ : settings.mode === "territory" ? "Territory.fixedRunLength" /* --- odd-territory --- */ : settings.mode === "landClaim" ? "LandClaim.fixedRunLength" /* --- land-claim --- */ : settings.mode === "sandPlate" ? "Controls.spFixedRunLength" /* --- sand-plate --- */ : "Controls.fixedRunLength", { duration: searchResult.duration.toFixed(1) }) : mpCountSearch ? t("Controls.mpClosestCount", { count: searchResult.count ?? 0, seeds: searchResult.seedsTested }) : said("Controls.closestDurationWithSeeds", { duration: searchResult.duration.toFixed(1), seeds: searchResult.seedsTested }))}</p>
              </div>
              <button type="button" onClick={() => setSearchResult(null)} className="-my-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink cursor-pointer [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11" aria-label={t("Controls.clearSearch")}>
                <IconClose size={14} />
              </button>
            </div>
          )}
          {/* --- unlimited --- a heavy No limits run: fewer seeds were tested, a slice of every frame at a time */}
          {/* --- uncap-all --- no tested seed ever ended: with these values the run never ends */}
          {!isSearching && searchResult?.neverEnded && (
            <p className="text-xs text-warn" data-testid="finder-never-ended">
              {t("Uncap.finderEndless")}
            </p>
          )}
          {!isSearching && searchResult?.limitedSeeds !== undefined && (
            <p className="text-xs text-warn" data-testid="finder-unlimited-note">
              {t("Unlimited.finderLimited", { count: searchResult.limitedSeeds })}
            </p>
          )}
          {/* --- steady-desk --- (round five S3.2) the Found box fades in (globals.css: studio-finder-found), and has a name for the checks */}
          {!isSearching && searchResult && searchResult.found && (
            <div className="studio-finder-found flex items-start gap-2 rounded-md border border-ok/25 bg-ok/5 px-3 py-2" data-testid="find-found">
              <IconCheck size={16} className="mt-0.5 shrink-0 text-ok" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-ok">{outcomeFoundText(said, searchResult, outcomeText) /* --- rigged --- */ ?? (mpCountSearch && searchResult.count !== undefined ? said("Controls.mpFoundCount", { count: searchResult.count, duration: searchResult.duration.toFixed(1) }) : said("Controls.foundDuration", { duration: searchResult.duration.toFixed(1) }))}</p>
                <p className="num text-xs text-ink-3">{t("Controls.seedTested", { seed: searchResult.seed, tested: searchResult.seedsTested })}</p>
                {/* --- video-beats --- On beat: how many beats the found run's wall hits land on */}
                {searchResult.beatsCovered !== undefined && (
                  <p className="text-xs text-ink-2" data-testid="finder-beats-covered">
                    {t("VideoBeats.finderBeats", { beats: searchResult.beatsCovered, hits: searchResult.beatHits ?? 0 })}
                  </p>
                )}
              </div>
              {/* --- run-link --- closing the found run lets its seed go (the next run is a new one, the address drops the seed) */}
              <button type="button" onClick={unpinFound} className="-my-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink cursor-pointer [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11" aria-label={t("Controls.clearSearch")}>
                <IconClose size={14} />
              </button>
            </div>
          )}
          {/* --- plate-redesign --- a found run's note in the notes column: under the Found box, as quiet as it is over the
              canvas below 1024 px. The rows above it (the clock, the state line, the run's facts) stand where they stood */}
          {!isRecording && !isSearching && foundHere && searchResult && <p className="stage-state-note text-xs font-medium leading-snug text-ink-3">{t("Simulator.doNotChangeSettingsWarning")}</p>}
          {/* --- find-answers --- (round three S1.3) the sheet layout (a phone, a tablet held upright): the Find block ends with
              its own button, with its words (the bar's Find is an icon there, above the block). A plain wrapper that
              globals.css shows on that layout only: a Button is inline-flex, which a display rule in the layer cannot hide */}
          {/* --- plate-redesign --- in the notes column this worded button repeats the bar's Find for the eye and the pointer:
              the bar's stays the one Find button a screen reader and the Tab key meet (so it is out of the accessibility tree
              and the tab order there, never a second button of the same name). In the notes sheet below 1024 px it is a
              button like any other: the bar's Find is an icon there, and the sheet may cover it */}
          <div className="studio-finder-go" aria-hidden={wide || undefined}>
            <Button tabIndex={wide ? -1 : undefined} variant="secondary" /* --- plate-redesign --- (outlined: Start is the solid one) */ size="md" block onClick={isSearching ? cancelFinder : findFromBlock /* --- find-answers --- (round three, fix) */} disabled={isRecording || (!isSearching && divergeUnreachable)} icon={<IconTarget size={16} />} data-testid="finder-go">
              {finderGoWords}
            </Button>
          </div>
        </div>
      )}

      <div className="studio-notes">
        {/* --- fast-render --- how the last fast export went (or why it is off) */}
        <FastExportStatus state={fastExport} supported={fastSupported} handPlay={handPlayed} />
        {/* --- plate-redesign --- (the format's sentence and the watermark's are the foot line's, with the bar) */}
        {/* --- project-files --- a ?c= share code that could not be read */}
        <ShareCodeNotice t={t} notice={shareCode.notice} onDismiss={shareCode.dismiss} />
        {/* --- unlimited-sizes --- settings too big for a short link: the long one was copied */}
        <ShareCodeNotice t={t} notice={shareTooLarge ? "tooLarge" : null} onDismiss={() => setShareTooLarge(false)} />
        {/* --- review fix (security-robustness) --- counts past the soft ceilings, and a recording that could not start */}
        <SoftCeilingNotice settings={s} />
        {recordingError && (
          <p className="text-xs leading-relaxed text-danger" role="alert" data-testid="recording-error">
            {t("Simulator.recordingStartError")}
          </p>
        )}
        {/* --- daily-gallery --- the daily challenge on the page and the Play today's run button */}
        <DailyBar active={daily.active} busy={daily.busy} disabled={isRecording || isSearching || fastRunning || batchRender.running || !engineReady} onPlay={() => void daily.playToday()} />
        {/* --- obstacle-editor --- how the obstacles are edited on the canvas */}
        {obstacleEditing && (
          <p className="text-xs leading-relaxed text-ink-2" data-testid="obstacle-canvas-hint">
            {t("Controls.obstacleHint")}
          </p>
        )}
        {/* --- rigged --- the rig is on: said here, outside the canvas, so the recording never shows it */}
        {riggedNote && (
          <p className="text-xs leading-relaxed text-warn" data-testid="rigged-note">
            {riggedNote}
          </p>
        )}
        {/* --- jdm-race --- a staged winner is said here too, outside the canvas */}
        {raceRender && s.rcWinner >= 0 && s.rcWinner < s.rcRacers && (
          <p className="text-xs leading-relaxed text-warn" data-testid="race-rigged-note">
            {t("Controls.rcRigNote", { name: raceRender.names[s.rcWinner] ?? "" })}
          </p>
        )}
      </div>
    </>
  );
  // --- plate-redesign --- the export format's shape (width over height): the frame takes it at every width (globals.css)
  const [frameW, frameH] = s.recordingResolution.split("x").map(Number);
  const frameRatio = frameW > 0 && frameH > 0 ? frameW / frameH : 9 / 16;
  const formatLine = recordingSupported ? t("SiteRedesign.studio.footFormat") : t("Simulator.recordingUnsupported");
  const footLine = (
    <div className="studio-footline">
      <FreeWatermarkNote recording={isRecording} short /* --- free-watermark --- videos without Pro carry the watermark */ />
      <p className="studio-foot-format">{!wide && !sideways && flashLine ? flashLine : formatLine}</p>
    </div>
  );
  // (the notes: the column beside the frame from 1024 px, the sheet the row's clock opens below. The strip's head, the state
  // line, a finished run's block, the run's facts, Find, the notes and today's run at the foot)
  // (--- export-result --- the last clip's result: over the stage's foot below 1024 px, in the notes column from there up)
  // --- fight-question --- the stage's own question for the panel's field: read after every render, once the engine has the settings
  const [stageQuestion, setStageQuestion] = useState("");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- (the same words again are no update)
  useEffect(() => setStageQuestion(ownQuestionOf(s, engineRef.current)));
  // --- second-opening --- offered on a fast export of the page's own settings whose picture says a question, while the page can export
  const openingLines: OpeningLines = { first: exportResult?.run?.own ?? "", alt: t.has(`ClipHooksAlt.${s.mode}`) ? t(`ClipHooksAlt.${s.mode}`) : "" };
  const otherLine = exportResult?.run && !exportResult.opening && exportResultLinked && !fastRunning && !fastExportPanel.disabled && !handPlayed ? otherOpeningOf(s, openingLines) : null;
  const clipResult = exportResult && <ExportResult result={exportResult} onOtherOpening={otherLine ? () => void startFastExport(undefined, { line: otherLine, from: exportResult }) : null} onCopyLink={exportResultLinked && !exportResult.opening /* (the link opens with the page's line) */ ? () => void copyShareLink(exportResult.seed) : null} onClose={() => setExportResult((last) => exportResultReducer(last, { type: "close" }))} column={wide} lead={isStarted && finished && !isRecording} onNewRun={isStarted && finished && !isRecording && runEnd?.pinned ? newRun : null} next={isStarted && finished && !isRecording && !!runEnd} />;
  const notesBlock = (
    <div ref={notesRef} className="stage-notes">
      <StageStrip {...stripProps} fpsReadout={<FpsReadout canvasRef={canvasRef} className="num text-ink-2" />} notes={wide} layout={wide ? undefined : "facts"} recording={isRecording} onNewRun={isRecording || isSearching ? undefined : newRun}>
        {stateLine && (
          <p className="stage-state" data-testid="stage-state" data-state={isRecording ? "recording" : undefined}>
            {stateLine}
          </p>
        )}
        {flashLine && (
          <p className="stage-flash-note text-sm" data-testid="stage-flash">
            {flashLine}
          </p>
        )}
        {wide && clipResult}
        {wide ? afterRun : isStarted && finished && !isRecording && daily.result && <DailyResultPanel result={daily.result} /> /* (below 1024 px the run's end is the dock's, by the bar) */}
      </StageStrip>
      {underBar}
      {!wide && sideways && footLine}
      {/* (where the bar's foot line says that the run can flash, the format's sentence is the notes sheet's last line) */}
      {!wide && !sideways && flashLine && <p className="studio-footline">{formatLine}</p>}
    </div>
  );
  const stage = (
    <div className="studio-stage-column" style={{ "--frame-ratio": String(frameRatio), "--frame-ground": frameGround(s.backgroundType, s.backgroundColors) /* --- plate-redesign --- */ } as CSSProperties}>
      <div className="stage-work">
        {/* --- plate-redesign --- below 1024 px: the row with the mode and the clock (the clock opens the notes sheet) */}
        {!wide && <StageStrip {...stripProps} fpsReadout={null} recording={isRecording} />}
      {/* --- make-clip-status --- (round two C6, Q7) a made clip, announced: the one live region for it, always on the page
          (--- lab-stage-name --- round four M3-R4: named as the strip names the page, a Mode Lab game by its own name) */}
      <MakeClipStatus made={viralBot.lastMade} seconds={s.recordingDuration} mode={s.mode} name={t(`${stageWordsKey(s, t.has)}.name`)} />
      {/* --- run-status --- (round three S2.1) a finished run, announced: its own polite region, always on the page */}
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="run-status">
        {runStatusWords}
      </p>
      <div className="studio-stage-area stage-vignette relative">
        {/* --- export-result --- (round four S2.2) the foot of the stage (globals.css): the chip, and the last clip's result under it */}
        <div className="stage-foot">
          {/* --- run-link --- "Link copied" as a chip for 2 s at every width, over the foot of the stage (a page overlay, never recorded) */}
          {shareCopied && (
            <span className="pointer-events-none inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-line-strong bg-surface-1 px-3 py-1.5 text-sm font-medium text-ink animate-fadeIn" role="status" data-testid="share-copied">
              <IconCheck size={14} className="text-ok" />
              {t("Simulator.shareLinkCopied")}
            </span>
          )}
          {!wide && clipResult}
        </div>
        <div className="stage-frame relative overflow-hidden">
          {/* --- plate-redesign --- the canvas's own box. The frame is the export format's shape and this box keeps the shape
              the world is measured from (lib/simulation/world.ts: 16:9 from 640 px, a square on a narrower screen, as it
              always was), as high as the frame's short side and centred: the frame shows the centred square the recorder
              keeps, where the clip puts it */}
          <div ref={worldBoxRef} className="stage-world">
          {engineReady && engineRef.current && (
            <Canvas
              ref={canvasRef}
              physicsEngine={engineRef.current}
              audioIntensity={0}
              showTrails={s.showTrails}
              trailThickness={visualValue(s.trailThickness) /* --- unlimited --- (--- uncap-all --- as typed; stroked no wider than any canvas) */}
              showGlow={s.showGlow}
              showWallGlow={s.showWallGlow}
              isPaused={isPaused}
              isStarted={isStarted}
              circleColor={s.circleColor}
              wallThickness={visualValue(s.wallThickness) /* --- unlimited --- (--- uncap-all --- as typed; stroked no wider than any canvas) */}
              watermarkText={s.watermarkText}
              rainbowWalls={s.rainbowWalls}
              rainbowWallMode={s.rainbowWallMode}
              rainbowBall={s.rainbowBall && ballControlsOf(s.mode).color /* --- low-findings-2 --- (Colour Sort's colours are the sort: never a rainbow over them) */}
              lineColor={s.lineColor}
              rainbowLines={s.rainbowLines}
              ballImage={ballImage}
              ballEmoji={ballEmoji}
              topText={s.topText}
              bottomText={s.bottomText}
              textSize={s.textSize}
              textFrame={frameWidthOf(s.recordingResolution) /* --- edge-text-fit --- */}
              reactiveBackground={s.reactiveBackground}
              colorTrail={s.colorTrail}
              cameraFollow={s.cameraFollow}
              simSpeed={simSpeed}
              labels={labels}
              paintPicture={paintPicture?.url ?? null}
              paintGhost={s.paintGhost}
              journeyHud={s.journeyHud} // --- templates --- (AI studio step 4b) the Journey's own overlay (draw-only)
              sgHud={s.sgHud} // --- templates --- (AI studio step 4b) Spiral Glass's own overlay (draw-only)
              character={characterRender}
              onCharacterChirp={onCharacterChirp}
              // --- themes
              backgroundColor={s.backgroundColors[0]}
              backgroundType={s.backgroundType}
              backgroundColors={s.backgroundColors}
              backgroundDim={s.backgroundDim}
              backgroundImage={backgroundImage?.url ?? null}
              trailColors={s.trailColors}
              themeId={s.themeId} /* --- plate-redesign --- (the house look: lib/clipLook.ts isHouseLook()) */
              teams={teamRender} // --- teams ---
              // --- camera ---
              camera={cameraSettingsOf(s)}
              // --- obstacle-editor ---
              obstacleEditing={obstacleEditing}
              onObstaclesChange={onObstaclesChange}
              onSizeChange={onCanvasSizeChange} // --- review fix (modes-rhythm) ---
              captions={captionRender} // --- captions ---
              wallWobble={s.wallWobble} // --- jdm-illusions ---
              fastRender={fastRenderHost} // --- fast-render ---
              race={raceRender} // --- jdm-race ---
              videoBackground={videoBeats.videoLayer} // --- video-beats ---
              splitScreen={splitRender} // --- split-screen ---
              growLook={growLook} // --- loop-foundation ---
              loopHud={loopHudSpec} // --- loop-foundation ---
              houseHook={houseHook} // --- plate-redesign --- (the start look's question)
              ringEscape={ringEscapeLook} // --- ring-escape ---
              stageLayer={stageLayerRef} // --- plate-redesign ---
              stageLabel={`${t(`${stageWordsKey(s, t.has)}.name`)}. ${t(`${stageWordsKey(s, t.has)}.description`)}`} // --- canvas-label --- (the stage's name for a screen reader: the mode and its one-liner; --- lab-stage-name --- round four M3.3: a Mode Lab game's own)
            />
          )}
          </div>
          {/* --- plate-redesign --- what the clip has round the canvas' picture: its ground and the head block (stageLayer.ts) */}
          <canvas ref={stageLayerRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" data-testid="stage-layer" />
          {/* --- plate-redesign --- (no REC pill over the frame: the bar's solid button with the red dot, the clock's dot and the
              state line say that a clip is recorded) */}
          {/* --- end-banner --- the run is over: the mode's verdict stays readable. --- run-end --- nothing over the canvas at
              all now: Restart Simulation is in the transport bar and what to do next under it (the run-end card) */}
          {isSearching && (
            <div className={`${scrim} z-20 bg-bg!`} /* --- plate-redesign --- (no last run through it: its verdict stood behind these words) */>
              <div className="w-full max-w-xs space-y-4 px-4 text-center">
                <IconTarget size={32} className="mx-auto text-ink-2" />
                <p className="text-sm text-ink-2">{t("Simulator.findingSimulation")}</p>
                {searchProgress && (
                  <div className="space-y-2">
                    <div className="h-0.5 w-full overflow-hidden bg-surface-3">
                      <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${(searchProgress.seedsTested / searchProgress.maxSeeds) * 100}%` }} />
                    </div>
                    <p className="num text-xs text-ink-2">{searchProgress.depthLeftMs !== undefined /* --- finder-depth --- (deeper: the seeds and the time left) */ ? t("Simulator.seedProgressDeeper", { tested: searchProgress.seedsTested, left: Math.ceil(searchProgress.depthLeftMs / 1000) }) : t("Simulator.seedProgress", { tested: searchProgress.seedsTested, max: searchProgress.maxSeeds })}</p>
                    {searchOutcome !== "duration" /* --- rigged --- */ ? <p className="text-xs text-ink-3">{outcomeProgressText(said, searchOutcome, searchProgress)}</p> : searchProgress.bestDuration > 0 && <p className="text-xs text-ink-3">{mpCountSearch && searchProgress.bestCount !== undefined ? t("Simulator.finderMpClosestCount", { count: searchProgress.bestCount }) : said("Simulator.closestDuration", { duration: searchProgress.bestDuration.toFixed(1) })}</p>}
                  </div>
                )}
                <Button ref={finderCancelRef /* --- make-clip-start --- (A-g4 review) a stage press's focus while it searches */} variant="secondary" size="sm" onClick={cancelFinder}>
                  {t("Simulator.cancel")}
                </Button>
              </div>
            </div>
          )}
          {!isStarted && !isSearching && searchResult && !searchResult.found && (
            <div className={`${scrim} z-20`}>
              <div className="max-w-xs space-y-4 px-4 text-center">
                <IconWarning size={28} className="mx-auto text-danger" />
                <p className="text-md font-medium text-danger">{t("Simulator.didNotFind")}</p>
                <p className="text-xs text-ink-2">
                  {outcomeOverlayText(said, searchResult, outcomeText) /* --- rigged --- */ ?? (searchResult.endless ? t("Simulator.finderEndless") : searchResult.fixedDuration ? said(tyFinderFixedKey /* --- odd-power-layers --- odd-territory --- */, { duration: searchResult.duration.toFixed(1) }) : mpCountSearch ? t("Simulator.finderMpTestedClosest", { tested: searchResult.seedsTested, closest: searchResult.count ?? 0, target: settings.mpTarget }) : said("Simulator.testedSeedsClosest", { tested: searchResult.seedsTested, closest: searchResult.duration.toFixed(1), target: findDuration, tolerance: findTolerance }))}
                </p>
                <Button variant="secondary" size="sm" onClick={() => setSearchResult(null)}>
                  {t("Simulator.tryAgain")}
                </Button>
              </div>
            </div>
          )}
          {/* --- plate-redesign --- no card over the frame at any width: the state line says that the run is ready (the notes
              column, the notes sheet below 1024 px), and Make me a clip is the panel's */}
          {/* --- obstacle-editor --- with a layout in play the ready screen shrinks to a bar at the top, so the obstacles stay visible and draggable */}
          {!isStarted && !isSearching && !(searchResult && !searchResult.found) && obstacleEditing && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-3" data-testid="obstacle-ready-bar">
              <div className={`flex flex-col items-center gap-1 bg-bg/85 px-3 py-2 rounded border border-line`} /* --- plate-redesign --- (a ruled plate, radius 4) */>
                <span className="text-md text-ink-2">{searchResult?.found ? said("Simulator.readyToStartSimulationFor", { duration: searchResult.duration.toFixed(1) }) : t("Simulator.ready")}</span>
                {/* A found seed holds only while nothing changes – moving an obstacle included (it drops the seed). */}
                {searchResult?.found && (
                  <p className="max-w-sm text-center text-xs font-medium leading-snug text-warn" data-testid="obstacle-ready-warning">
                    {t("Simulator.doNotChangeSettingsWarning")}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
        {/* --- plate-redesign --- the notes column beside the frame: the clock, the state line, a finished run's actions, the
            run's facts, Find, the notes and today's run at its foot */}
        {wide && notesBlock}
      </div>
      {/* --- timeline --- the keyframe markers and the playhead above the transport bar */}
      {s.keyframes.length > 0 && (
        <div className="stage-timeline shrink-0 px-3 sm:px-4">
          <TimelineBar keyframes={s.keyframes} clipSec={s.recordingDuration} getEngine={getTimelineEngine} />
        </div>
      )}
      <div ref={transportRef} className="studio-transport @container" role="group" aria-label={t("SiteRedesign.studio.transport")}>
        {/* --- transport-words --- (Round two, C9; C-g3 review) while a run plays: Pause, Restart and the 1x-8x speeds. Before and
            after it, Start or Restart Simulation stands over the room those controls take, held unseen (data-run-room: the
            room of Pause and of Restart without its word, and the speeds themselves), so the bar has the same room for its
            words in every state: the fitter gives Find, Fast export and Copy share link the same words before, during and
            after a run (studio/transportWords.ts), they never move when a run starts or ends, and the bar keeps its height.
            Where a run's controls do not fit on the line with the rest (a phone, whose bar wraps while a run plays) the fitter
            lets the room go, as before. Restart's word comes last: only while a run plays, in what room is left */}
        {/* --- plate-redesign --- Below 1024 px the bar is a row of 44 px targets (a column of them on a sideways screen): Start
            Simulator in words, every other button its icon with its name for a screen reader (globals.css hides the words of
            data-word, data-word-wide and data-bar-word there), and under it a second row of the same height in every
            state: the foot line before a run, the speeds while it plays (with the state line while a clip is recorded),
            and a finished run's dock over it (studio/RunEndCard.tsx). So the frame never moves when a run starts or ends */}
        {runPlays ? (
          <>
            <div className="flex items-center gap-1.5">
              <Button ref={pauseButtonRef /* --- make-clip-start --- (A-g4 review) a stage press's focus once its clip plays */} variant={foundReady ? "primary" : "secondary" /* --- find-answers --- (round three S1.3) Resume starts the found run: the stage's one primary action, as Start is */} size={barSize} className={wide ? "min-w-[7.625rem]" /* --- plate-redesign --- (the 40 px button: Resume in the longest of the three languages, so Pause and Resume are one width; below 1024 px Pause is its icon) */ : undefined} onClick={() => setIsPaused((p) => !p)} icon={isPaused ? <IconPlay size={16} /> : <IconPause size={16} />}>
                <span data-bar-word="">{isPaused ? t("Simulator.resume") : t("Simulator.pause")}</span>
              </Button>
              {!isRecording && (
                <Button variant="ghost" size={barSize} onClick={restart} title={t("Simulator.restartTooltip")} icon={<IconRestart size={16} />}>
                  <span data-word="restart" className="data-[word-off]:sr-only">{t("Simulator.restart")}</span>
                </Button>
              )}
            </div>
            <div className="stage-speeds flex items-center">
              <Segmented label={t("SiteRedesign.studio.speed")} size="xs" mono options={SPEED_OPTIONS} value={simSpeed} onChange={setSimSpeed} />
              {/* --- plate-redesign --- (below 1024 px, while a clip is recorded: the state line beside the speeds) */}
              {!wide && isRecording && (
                <p className="stage-bar-state" data-state="recording">
                  <RecordingLine clipSec={s.recordingDuration} />
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="grid items-center">
            <div className="col-start-1 row-start-1 flex items-center gap-1.5">
              {/* --- studio-play --- Start stays after a Find that found nothing (the miss is said under the bar and over the canvas) */}
              {!isStarted && !isSearching && (
                <Button variant="primary" size={barSize} onClick={start} icon={<IconPlay size={16} />}>
                  <span data-start-word="">{t("Simulator.startSimulator")}</span>
                </Button>
              )}
              {/* --- steady-desk --- (round five S3.2) while Find searches before a run, Start's room stays, unseen: a
                  phone's bar lost its first row with Start (123 px to 71 px at 390 × 844) and took Find, now Cancel
                  Search, 55 px up from under the finger, and a phone held sideways gave the freed room to the other
                  buttons' words, which moved it 95 to 140 px sideways. Start's own icon and words in Start's own box, so
                  the room is Start's in every language. A span, never a button: nothing takes a press, the focus or a
                  key for Start while a search runs, and every lookup of the bar's buttons finds the ones it found */}
              {!isStarted && isSearching && (
                <span aria-hidden="true" data-start-room="" className={buttonClass({ variant: "primary", size: barSize, className: "invisible" })}>
                  <IconPlay size={16} />
                  <span data-start-word="">{t("Simulator.startSimulator")}</span>
                </span>
              )}
              {/* --- run-end --- the run is over: Restart Simulation where Start and Pause were (it was over the canvas) */}
              {isStarted && finished && !isRecording && (
                <Button ref={restartButtonRef} variant="secondary" /* --- plate-redesign --- (Export this run is the one solid button of a finished run: the notes' from 1024 px, the dock's below) */ size={barSize} onClick={restart} title={t("Simulator.restartTooltip")} icon={<IconRestart size={16} />}>
                  <span data-bar-word="">{t("Simulator.restartSimulation")}</span>
                </Button>
              )}
            </div>
            <div data-run-room="" className="invisible col-start-1 row-start-1 flex items-center gap-x-3 data-[room-off]:hidden">
              {/* (after Start in the page, as the speeds were: the bar's first button is Start. Pause's room is its min-w-[6.5rem],
                  Restart's without its word px-3 around a 16 px icon. --- plate-redesign --- From 1024 px the buttons are 40 px
                  high: Pause's min-w-[7.625rem], and Restart without its word keeps 12 px around its icon there, globals.css) */}
              <div className="flex items-center gap-1.5">
                <span className={wide ? "w-[7.625rem]" : "w-[6.5rem]"} />
                <span className="w-10" />
              </div>
              <Segmented label={t("SiteRedesign.studio.speed")} size="xs" mono options={SPEED_OPTIONS} value={simSpeed} onChange={setSimSpeed} />
            </div>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {finderShown ? (
            <Button variant="secondary" size={barSize} onClick={isSearching ? cancelFinder : runFinder} disabled={isRecording || (!isSearching && divergeUnreachable) /* --- low-findings-2 --- (a split the fan can never meet: the field says why) */} icon={<IconTarget size={16} />} title={t("Controls.findSimulationTip")}>
              <span data-word="find" className="data-[word-off]:sr-only">
                {isSearching ? t("Controls.cancelSearch") : (outcomeButtonText(said, finderOutcome, outcomeText) /* --- rigged --- */ ?? (mpCountSearch ? t("Controls.mpFindTarget", { target: settings.mpTarget }) : said("Controls.findDurationSimulation", { duration: findDuration })))}
              </span>
            </Button>
          ) : (
            /* --- transport-words --- (round two Z1d) a mode or a look with nothing to find (Wave Tank, the Drawing Machine, a bare
               link of Lines, Grow, Collide or Illusion) holds Find's room unseen, its icon's: the bar wraps at the same width for
               every mode, as the studio's skeleton does (StudioSkeleton.tsx), and a mode change never moves what is under it */
            <span aria-hidden="true" data-find-room="" className={buttonClass({ variant: "secondary", size: barSize, className: "invisible" })}>
              <IconTarget size={16} />
            </span>
          )}
          {/* --- studio-play --- Record always says what it does, Fast export where the bar has room; both have a title */}
          <Button
            variant={isRecording ? "primary" /* --- plate-redesign --- (the one solid button while a clip is recorded, with the red dot) */ : "secondary"}
            size={barSize}
            onClick={toggleRecording}
            disabled={!(recordingSupported && !fastRunning && !batchRender.running) /* --- fast-render --- (not while a fast export runs) --- batch-render --- (or a batch) */}
            icon={isRecording && !wide ? <IconStop size={16} className="text-danger" /> /* --- plate-redesign --- (below 1024 px the words do not fit: the square says stop, where the dot was Record's own) */ : <IconRecord size={16} className="text-danger" />}
            title={isRecording ? t("Simulator.stopRecordingTooltip") : t("Simulator.recordTooltip")}
          >
            <span data-word-wide="record">{isRecording ? t("Controls.stopExport") : t("Controls.recordVideo")}</span>
            {isRecording && !wide && !sideways && <span aria-hidden="true" data-stop-word="">{t("SiteRedesign.studio.stop")}</span> /* --- plate-redesign --- (the button's name keeps the whole words) */}
            {!isRecording && <WatermarkBadge compact quiet /* --- plate-redesign --- (the foot line with the bar says it once, in words: the tag keeps its place in the button's name) */ /> /* --- free-watermark --- (was the paywall's lock) */}
          </Button>
          <FastExportButton {...fastExportPanel} size={barSize} badge={false} labelClassName="data-[word-off]:sr-only" labelWord="fast" /* --- fast-render --- (--- transport-words --- its word) */ />
          <Button variant="secondary" size={barSize} onClick={() => void copyShareLink()} title={t("Simulator.shareLink")} icon={shareCopied ? <IconCheck size={16} className="text-ok" /> : <IconLink size={16} />} data-word-steady /* --- transport-words --- (Link copied is shorter in every language) */>
            <span data-word="share" className="data-[word-off]:sr-only">{shareCopied ? t("Simulator.shareLinkCopied") : t("Simulator.shareLink")}</span>
          </Button>
        </div>
        {/* --- plate-redesign --- (below 1024 px the foot line is the bar's second row; on the sideways layout the notes' last line) */}
        {!wide &&
          !sideways &&
          (findLine ? (
            <p className="studio-footline stage-bar-find" data-testid="stage-find-line">
              {stateLine}
            </p>
          ) : (
            footLine
          ))}
      </div>
      {!wide && afterRun}
      {/* --- plate-redesign --- the foot line under the bar (from 1024 px): the watermark sentence with its way out, and the format's */}
      {wide && footLine}
    </div>
  );

  // --- review fix (site-redesign) --- scroll-mt-14: a scroll to the studio (a mode picked in the picker, Play today's run,
  // a bot clip opened) stops below the 56 px sticky header instead of sliding the stage strip and the search under it
  return (
    <main id="simulator" ref={mainRef} className="studio-main scroll-mt-14">
      <ProjectDropZone label={t("Controls.projectDropHere")} onFile={projectFiles.importFile} disabled={projectFiles.panel.importLocked} lockedLabel={t("Controls.projectImportLocked")} /* --- project-files --- (the whole studio takes a dropped project file; --- review fix (recording-export) --- not while a render runs) */>
        <Controls
          settings={settings}
          ownQuestion={stageQuestion /* --- fight-question --- */}
          update={update}
          onResetSection={onResetSection}
          isRecording={isRecording}
          recordingSupported={recordingSupported && !fastRunning && !batchRender.running} // --- fast-render --- (not while a fast export runs) --- batch-render --- (or a batch)
          simulationFound={!!searchResult?.found}
          onRecordToggle={toggleRecording}
          ballImage={ballImage}
          onBallImageUpload={onBallImageUpload}
          onBallImageClear={() => setBallImage(null)}
          ballEmoji={ballEmoji}
          onBallEmojiChange={(emoji) => {
            setBallEmoji(emoji);
            if (emoji) setBallImage(null);
          }}
          customSoundId={customSoundId}
          customSoundLoading={customSoundLoading}
          customSoundNoteCount={customSoundNoteCount}
          onCustomSoundSelect={onCustomSoundSelect}
          customMidiName={customMidiName}
          onCustomMidiUpload={onCustomMidiUpload}
          customWallBreakName={customWallBreakName}
          onWallBreakSoundUpload={onWallBreakSoundUpload}
          customHitSampleName={customHitSample?.name ?? null}
          hitSampleStatus={hitSampleStatus}
          onHitSampleUpload={onHitSampleUpload}
          sliceSongName={sliceSongInfo?.name ?? null}
          sliceSongDuration={sliceSongInfo?.duration ?? 0}
          sliceSongLoading={sliceSongLoading}
          onSliceSongUpload={onSliceSongUpload}
          onSliceSongClear={onSliceSongClear}
          musicTrack={musicTrack}
          musicLoading={musicLoading}
          musicPlaying={musicPlaying}
          getMusicDuckGain={getMusicDuckGain}
          onMusicUpload={onMusicUpload}
          onMusicRemove={onMusicRemove}
          paintPicture={paintPicture}
          onPaintPictureUpload={onPaintPictureUpload}
          onPaintPictureRemove={onPaintPictureRemove}
          paintBeat={paintBeat}
          savedPresetNames={Object.keys(presets)}
          presetsWithRun={presetsWithRun} // --- kept-run ---
          presetKeepsRun={presetKeepsRun} // --- kept-run ---
          onSavePreset={onSavePreset}
          onLoadPreset={onLoadPreset}
          onDeletePreset={onDeletePreset}
          themeImage={themeImage} // --- themes
          fastExport={fastExportPanel} // --- fast-render ---
          project={projectFiles.panel} // --- project-files ---
          batch={batchRender.panel} // --- batch-render ---
          videoBeats={videoBeats.panel} // --- video-beats ---
          loopClips={loopClipsPanel} // --- loop-foundation ---
          bot={viralBot} // --- viral-bot ---
          clipCheck={clipCheckPanel} // --- clip-check ---
          bounceMath={bounceMathPanel} // --- bounce-math ---
          batchRunning={batchActive} // --- review fix (recording-export) --- (no preset loads while a batch runs)
          stage={stage} // --- site-redesign ---
          stageNotes={wide ? null : notesBlock} stageNotesAlert={wide ? null : notesAlert} // --- plate-redesign --- (below 1024 px the notes are a sheet of the panel's)
          onOpenModePicker={openModePicker} // --- site-redesign ---
          onOrbGridPreset={applyOrbGridPreset} // --- orb-grid ---
          onApplySettings={applySettings} // --- studio-undo --- (Reset All, and Undo back across a mode switch)
          makeClip={makeClipProps} // --- make-clip ---
        />
      </ProjectDropZone>
      <DesktopSection page={desktopPage} /* --- desktop-exe --- */ />
      {/* --- site-redesign --- the mode picker (the modes wall in a dialog) */}
      {modePickerOpen && <ModePicker current={s.mode} onClose={closeModePicker} />}
      <UnlockDialogHost /* --- paywall-gate --- the dialog every locked action opens */ />
    </main>
  );
}
