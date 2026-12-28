"use client";

import { useTranslations } from "next-intl";
import Tooltip from "./Tooltip";
import { selectClass, sliderStyle, type Translate } from "./ControlPrimitives";
import { RANGES, type SimulatorSettings } from "@/lib/settings";
import { effectiveBallCount } from "@/lib/teams";
import { stringBattleBallName } from "@/lib/physics/modes/stringBattle"; // --- odd-string-battle ---
import { TY_PALETTE } from "@/lib/physics/modes/territory"; // --- odd-territory ---
import { mazeBallName } from "@/lib/physics/modes/maze"; // --- odd-maze ---
import { flSideNames } from "@/lib/physics/modes/fightLeague"; // --- fight-league ---
import { lcPaletteName } from "@/lib/physics/modes/landClaim"; // --- land-claim ---
import { circleLineup } from "@/lib/physics/modes/stringCircle"; // --- string-circle ---
import { colourSortColourNames, colourSortCounts } from "@/lib/physics/modes/colourSort"; // --- colour-sort ---
import { ESCAPE_AT_TOLERANCE_SEC, type FinderOutcomeKind } from "@/lib/simulation/outcomes";
import { barLineDistanceMs } from "@/lib/simulation/outcomes"; // --- loop-foundation ---
import { houseSideNames } from "./sideHouse"; // --- plate-redesign ---
import type { FinderProgress, FinderResult } from "@/lib/simulation/finder";
import NumberField from "./NumberField"; // --- uncap-all --- a number field next to every numeric control

/*
 * --- rigged --- The "Outcome" part of the Find Simulation panel (Simulator.tsx): what the found run must do – last the
 * chosen length (the classic search), never let a ball escape, have its first escape at a chosen second, or be won by
 * the chosen team. A compact select sits in the panel's title row (`FinderOutcomeSelect`), so the classic panel keeps
 * its height and its button stays where it was; an outcome search adds its explanation and its own field below
 * (`FinderOutcomeFields`). The text helpers give the panel and the canvas overlay their outcome-specific wording (null:
 * the classic duration wording applies). Strings live under `Rigged` in every messages file.
 */

const OUTCOME_LABELS: Record<FinderOutcomeKind, string> = {
  duration: "outcomeDuration",
  "never-escapes": "outcomeNeverEscapes",
  "escapes-at": "outcomeEscapesAt",
  winner: "outcomeWinner",
  // --- orb-grid ---
  "never-settles": "outcomeNeverSettles",
  "resolves-at": "outcomeResolvesAt",
  "double-ko": "outcomeDoubleKo", // --- fight-league ---
  close: "outcomeClose", // --- land-claim ---
  "fills-by": "outcomeFillsBy", // --- loop-foundation ---
  "fill-on-bar": "outcomeFillOnBar", // --- loop-foundation ---
  "star-set": "outcomeStarSet", // --- chord-stars ---
  "lift-order": "outcomeLiftOrder", // --- bead-hoops ---
  "all-up-by": "outcomeAllUpBy", // --- bead-hoops ---
  "diverges-at": "outcomeDivergesAt", // --- chaos-fan ---
  "converge-on-beat": "outcomeConvergeOnBeat", // --- ellipse-foci ---
  "longest-collapse": "outcomeLongestCollapse", // --- ellipse-foci ---
  // --- colour-sort ---
  "sorted-by": "outcomeSortedBy",
  "last-colour": "outcomeLastColour",
  "sorted-on-bar": "outcomeSortedOnBar",
  // --- fl-overhaul --- (Stage 5) Fight League's story
  upset: "outcomeUpset",
  clutch: "outcomeClutch",
  perfect: "outcomePerfect",
  comeback: "outcomeComeback",
  "ability-finish": "outcomeAbilityFinish",
  "lead-changes": "outcomeLeadChanges",
  "both-low-at": "outcomeBothLowAt",
  decider: "outcomeDecider",
  sudden: "outcomeSudden",
  champion: "outcomeChampion",
  "boss-falls-at": "outcomeBossFallsAt",
  // --- beat-machine ---
  "no-tube-conflict": "outcomeNoTubeConflict",
  "most-in-flight": "outcomeMostInFlight",
  "ring-on-bar": "outcomeRingOnBar", // --- funnel-spin ---
  "summit-last": "outcomeSummitLast", // --- land-claim-pyramid ---
  "ring-at": "outcomeRingAt", // --- ring-escape ---
  // --- brick-rebuild ---
  "bricks-cleared-by": "outcomeBricksClearedBy",
  "last-brick-on-bar": "outcomeLastBrickOnBar",
  "final-balls": "outcomeFinalBalls",
  // --- perfect-fit ---
  "most-on-floor": "outcomeMostOnFloor",
  "landings-on-beat": "outcomeLandingsOnBeat",
};

const OUTCOME_HINTS: Record<FinderOutcomeKind, string> = {
  duration: "hintDuration",
  "never-escapes": "hintNeverEscapes",
  "escapes-at": "hintEscapesAt",
  winner: "hintWinner",
  // --- orb-grid ---
  "never-settles": "hintNeverSettles",
  "resolves-at": "hintResolvesAt",
  "double-ko": "hintDoubleKo", // --- fight-league ---
  close: "hintClose", // --- land-claim ---
  "fills-by": "hintFillsBy", // --- loop-foundation ---
  "fill-on-bar": "hintFillOnBar", // --- loop-foundation ---
  "star-set": "hintStarSet", // --- chord-stars ---
  "lift-order": "hintLiftOrder", // --- bead-hoops ---
  "all-up-by": "hintAllUpBy", // --- bead-hoops ---
  "diverges-at": "hintDivergesAt", // --- chaos-fan ---
  "converge-on-beat": "hintConvergeOnBeat", // --- ellipse-foci ---
  "longest-collapse": "hintLongestCollapse", // --- ellipse-foci ---
  // --- colour-sort ---
  "sorted-by": "hintSortedBy",
  "last-colour": "hintLastColour",
  "sorted-on-bar": "hintSortedOnBar",
  // --- fl-overhaul --- (Stage 5) Fight League's story
  upset: "hintUpset",
  clutch: "hintClutch",
  perfect: "hintPerfect",
  comeback: "hintComeback",
  "ability-finish": "hintAbilityFinish",
  "lead-changes": "hintLeadChanges",
  "both-low-at": "hintBothLowAt",
  decider: "hintDecider",
  sudden: "hintSudden",
  champion: "hintChampion",
  "boss-falls-at": "hintBossFallsAt",
  // --- beat-machine ---
  "no-tube-conflict": "hintNoTubeConflict",
  "most-in-flight": "hintMostInFlight",
  "ring-on-bar": "hintRingOnBar", // --- funnel-spin ---
  "summit-last": "hintSummitLast", // --- land-claim-pyramid ---
  "ring-at": "hintRingAt", // --- ring-escape ---
  // --- brick-rebuild ---
  "bricks-cleared-by": "hintBricksClearedBy",
  "last-brick-on-bar": "hintLastBrickOnBar",
  "final-balls": "hintFinalBalls",
  // --- perfect-fit ---
  "most-on-floor": "hintMostOnFloor",
  "landings-on-beat": "hintLandingsOnBeat",
};

/** --- fl-overhaul --- (Stage 5) An outcome's label key (`Rigged.*`): the story outcomes' generic texts name it. */
export function outcomeLabelKey(outcome: FinderOutcomeKind): string {
  return OUTCOME_LABELS[outcome];
}

/** The explanation of `outcome` (--- odd-string-battle --- a battle's winner is the last ball standing: its own hint; --- odd-territory --- Territory's the most tiles at the countdown). */
function hintKey(outcome: FinderOutcomeKind, battle: boolean | undefined, territory?: boolean, landClaim?: boolean): string {
  if (territory && outcome === "winner") return "hintWinnerTerritory";
  if (landClaim && outcome === "winner") return "hintWinnerLandClaim"; // --- land-claim --- (the most land at the end)
  return battle && outcome === "winner" ? "hintWinnerBattle" : OUTCOME_HINTS[outcome];
}

/**
 * The names of the balls that can win (one per start slot): the team roster's names ("Team 3" for an unnamed team), or
 * "Ball 1", "Ball 2" … without a roster. `name(kind, n)` translates the fallbacks.
 * --- plate-redesign --- `houseNames` (the message `Simulator.canvasHouseSideNames`): in the house look a side goes by the
 * name of the colour it is drawn in, so the page says the winner the clip will say.
 */
export function teamChoiceNames(settings: Pick<SimulatorSettings, "mode" | "ballCount" | "twoBalls" | "teams"> & { sbBalls?: number; tyTeams?: number; mzBalls?: number /* --- odd-maze --- */; lcTeams?: number /* --- land-claim --- */; sbStyle?: string /* --- string-circle --- */; themeId?: string; lcLayout?: string /* --- plate-redesign --- */ } & Partial<Pick<SimulatorSettings, "flMatch" | "flFighterA" | "flFighterB" | "flFighterC" | "flFighterD" | "flFighterE" | "flFighterF">> /* --- fight-league --- */, name: (kind: "team" | "ball", n: number) => string, challengers?: string /* --- fl-overhaul --- (Stage 5: a boss rush's side 1, translated) */, houseNames?: string /* --- plate-redesign --- */): string[] {
  // --- fight-league --- Fight League's sides: "A · Thor", "B · Loki" (a random slot "A · ?"), in 2v2 "A+B · Naruto + Sasuke"
  // (--- fl-overhaul --- Stage 5: slots A–F – a 3v3's teams, a bracket's pinned entrants, a boss rush's boss and challengers)
  if (settings.mode === "fightLeague") return flSideNames(settings.flMatch, [settings.flFighterA, settings.flFighterB, settings.flFighterC, settings.flFighterD, settings.flFighterE, settings.flFighterF], challengers);
  const count = effectiveBallCount(settings);
  // --- string-circle --- the circle style's balls past the roster play the line-up's countries, named by their codes (TR, IN…) as on the canvas
  if (settings.mode === "stringBattle" && settings.sbStyle === "circle") return circleLineup(settings.teams.slice(0, count), count).map((l, i) => (i < settings.teams.length ? settings.teams[i].name || name("team", i + 1) : l.name));
  // --- end string-circle ---
  // --- plate-redesign --- the house look's contests: the roster's names, then the ordered set's as the canvas says them (sideHouse.ts)
  const sides = houseNames ? houseSideNames(settings, count, houseNames) : null;
  if (sides) return sides.map((side, i) => (i < settings.teams.length ? settings.teams[i].name || name("team", i + 1) : side));
  // --- odd-string-battle --- the String Battle's balls go by the roster's names, then by their palette names (HOTPINK, AQUA…)
  if (settings.mode === "stringBattle") return Array.from({ length: count }, (_, i) => (i < settings.teams.length ? settings.teams[i].name || name("team", i + 1) : stringBattleBallName(i)));
  // --- odd-territory --- Territory's teams go by the roster's names, then by their palette names (PINK, CYAN, LIME, GOLD)
  if (settings.mode === "territory") return Array.from({ length: count }, (_, i) => (i < settings.teams.length ? settings.teams[i].name || name("team", i + 1) : TY_PALETTE[i % TY_PALETTE.length].name));
  // --- odd-maze --- the Maze's balls go by the roster's names, then by their palette names (SNOW, AQUA…)
  if (settings.mode === "maze") return Array.from({ length: count }, (_, i) => (i < settings.teams.length ? settings.teams[i].name || name("team", i + 1) : mazeBallName(i)));
  // --- land-claim --- Land Claim's competitors go by the roster's names (its countries), then by their palette names (RED, BLUE…)
  if (settings.mode === "landClaim") return Array.from({ length: count }, (_, i) => (i < settings.teams.length ? settings.teams[i].name || name("team", i + 1) : lcPaletteName(i) || name("team", i + 1)));
  // --- colour-sort --- Colour Sort's colours (the colour sorted last) go by their palette names, the core's first (RED, AMBER, GREEN, BLUE…)
  if (settings.mode === "colourSort") return colourSortColourNames(colourSortCounts({ colours: (settings as { csColours?: number }).csColours ?? 4, perColour: 1 }).colours);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (settings.teams.length > 0) out.push(settings.teams[i]?.name || name("team", i + 1));
    else out.push(name("ball", i + 1));
  }
  return out;
}

export interface FinderOutcomeSelectProps {
  /** The outcomes the finder can search for in this mode (`availableOutcomes()`). */
  outcomes: readonly FinderOutcomeKind[];
  /** The outcome in effect (`effectiveOutcome()`). */
  outcome: FinderOutcomeKind;
  onOutcome: (outcome: FinderOutcomeKind) => void;
  disabled?: boolean;
  /** --- odd-string-battle --- a battle mode (`BATTLE_WINNER_MODES`): the winner is the last ball standing. */
  battle?: boolean;
  /** --- odd-territory --- Territory: the winner is the team with the most tiles when the countdown runs out. */
  territory?: boolean;
  /** --- land-claim --- Land Claim: the winner is the competitor with the most land when the run ends. */
  landClaim?: boolean;
}

/**
 * The compact Outcome select in the Find Simulation panel's title row (so the classic panel keeps its height); nothing
 * when the run length is all the finder can search in this mode.
 */
export function FinderOutcomeSelect({ outcomes, outcome, onOutcome, disabled, battle, territory, landClaim }: FinderOutcomeSelectProps) {
  const r = useTranslations("Rigged");
  if (outcomes.length === 0 || (outcomes.length === 1 && outcomes[0] === "duration")) return null;
  return (
    <span className="ml-auto flex items-center gap-1 min-w-0" data-testid="finder-outcome">
      <label className="text-xs font-bold uppercase tracking-wider text-ink-3 hidden sm:flex items-center shrink-0" htmlFor="find-outcome">
        {r("outcome")}
        <Tooltip text={r("outcomeTip")} />
      </label>
      <select
        id="find-outcome"
        value={outcome}
        aria-label={r("outcome")}
        title={r(hintKey(outcome, battle, territory, landClaim))}
        disabled={disabled}
        onChange={(e) => onOutcome(e.target.value as FinderOutcomeKind)}
        className="h-8 min-w-0 max-w-[11rem] px-2 bg-surface-2 text-ink text-xs rounded-md border border-line-strong focus:border-accent-dim cursor-pointer disabled:opacity-50 [@media(pointer:coarse)]:min-h-11" /* --- review fix (site-redesign) --- a 32 px target (44 px on touch) */
      >
        {outcomes.map((kind) => (
          <option key={kind} value={kind}>
            {r(OUTCOME_LABELS[kind])}
          </option>
        ))}
      </select>
    </span>
  );
}

export interface FinderOutcomeFieldsProps {
  /** The outcome in effect (`effectiveOutcome()`). */
  outcome: FinderOutcomeKind;
  /** Escapes at: the target second (--- orb-grid --- resolves at: the same field, the first resolve's second). */
  escapeAt: number;
  onEscapeAt: (sec: number) => void;
  /** Winner: the team slot and the names to pick from. */
  winner: number;
  onWinner: (team: number) => void;
  teamNames: readonly string[];
  disabled?: boolean;
  /** --- odd-string-battle --- a battle mode (`BATTLE_WINNER_MODES`): the winner is the last ball standing, the battle played to its end. */
  battle?: boolean;
  /** --- odd-territory --- Territory: the winner is the team with the most tiles when the countdown runs out. */
  territory?: boolean;
  /** --- land-claim --- Land Claim: the winner is the competitor with the most land when the run ends. */
  landClaim?: boolean;
  /** --- fl-overhaul --- (Stage 5) lead-changes: the fewest lead changes; boss-falls-at: the wave (both whole numbers from 1). */
  count?: number;
  onCount?: (n: number) => void;
  /** --- low-findings-2 --- diverges-at: the latest second the fan can split at (its forward run, `fanSplitLatestSec()`), and that run's length; null: any second. */
  divergeLatestSec?: number | null;
  forwardSec?: number;
}

/** --- low-findings-2 --- Whether a "Splits at" target lies past what the fan's forward run can reach (`latest` null: no bound). */
export function divergeTargetUnreachable(outcome: FinderOutcomeKind | null, target: number, latest: number | null | undefined): boolean {
  return outcome === "diverges-at" && latest !== null && latest !== undefined && target > latest + 1e-9;
}

/** An outcome search's one-line explanation and its own field (the escape second, the team to win); nothing for the classic run-length search. */
export default function FinderOutcomeFields({ outcome, escapeAt, onEscapeAt, winner, onWinner, teamNames, disabled, battle, territory, landClaim, count = 1, onCount, divergeLatestSec = null, forwardSec = 0 }: FinderOutcomeFieldsProps) {
  const r = useTranslations("Rigged");
  if (outcome === "duration") return null;
  const range = RANGES.findEscapeAt;
  const countRange = RANGES.findCount; // --- fl-overhaul --- (Stage 5)
  return (
    <div className="space-y-3" data-testid="finder-outcome-fields">
      <p className="text-xs text-ink-3 leading-relaxed" data-testid="finder-outcome-hint">{r(hintKey(outcome, battle, territory, landClaim))}</p>
      {/* --- fl-overhaul --- (Stage 5) the fewest lead changes, the wave the boss falls at */}
      {(outcome === "lead-changes" || outcome === "boss-falls-at" || outcome === "final-balls") /* --- brick-rebuild --- (final-balls: the fewest balls at the smash's end) */ && (
        <div className="space-y-1.5" data-testid="finder-count">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-count">
              {r(outcome === "lead-changes" ? "leadChangesCount" : outcome === "final-balls" ? "finalBallsCount" : "bossWave")}
            </label>
            <span className="text-xs font-mono text-accent">{outcome === "lead-changes" || outcome === "final-balls" ? `≥ ${count}` : count}</span>
          </div>
          <input
            id="find-count"
            type="range"
            min={countRange.min}
            max={countRange.max}
            step={countRange.step}
            value={count}
            disabled={disabled}
            onChange={(e) => onCount?.(Number(e.target.value))}
            aria-label={r(outcome === "lead-changes" ? "leadChangesCount" : outcome === "final-balls" ? "finalBallsCount" : "bossWave")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(count, countRange.min, countRange.max)}
          />
          <NumberField value={count} onCommit={(n) => onCount?.(Math.max(1, Math.round(n)))} label={r(outcome === "lead-changes" ? "leadChangesCount" : outcome === "final-balls" ? "finalBallsCount" : "bossWave")} range={countRange} rules={{ min: countRange.min, integer: true }} disabled={disabled} settingKey="findCount" />
        </div>
      )}
      {(outcome === "escapes-at" || outcome === "resolves-at" || outcome === "both-low-at") /* --- orb-grid --- (--- fl-overhaul --- Stage 5: the cliffhanger's second) */ && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-escape-at">
              {r(outcome === "resolves-at" ? "resolveAt" : outcome === "both-low-at" ? "bothLowAt" : "escapeAt")}
            </label>
            <span className="text-xs font-mono text-accent">
              {escapeAt.toFixed(1)}s ±{ESCAPE_AT_TOLERANCE_SEC}s
            </span>
          </div>
          <input
            id="find-escape-at"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r(outcome === "resolves-at" ? "resolveAt" : outcome === "both-low-at" ? "bothLowAt" : "escapeAt")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r(outcome === "resolves-at" ? "resolveAt" : outcome === "both-low-at" ? "bothLowAt" : "escapeAt")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" /* --- uncap-all --- */ />
        </div>
      )}
      {/* --- loop-foundation --- the fill's time limit (the escape slider's range and field) */}
      {outcome === "fills-by" && (
        <div className="space-y-1.5" data-testid="finder-fill-by">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-fill-by">
              {r("fillBy")}
            </label>
            <span className="text-xs font-mono text-accent">≤ {escapeAt.toFixed(1)}s</span>
          </div>
          <input
            id="find-fill-by"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r("fillBy")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r("fillBy")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" />
        </div>
      )}
      {/* --- end loop-foundation --- */}
      {/* --- bead-hoops --- every bead up within a time limit (the escape slider's range and field) */}
      {outcome === "all-up-by" && (
        <div className="space-y-1.5" data-testid="finder-all-up-by">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-all-up-by">
              {r("allUpBy")}
            </label>
            <span className="text-xs font-mono text-accent">≤ {escapeAt.toFixed(1)}s</span>
          </div>
          <input
            id="find-all-up-by"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r("allUpBy")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r("allUpBy")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" />
        </div>
      )}
      {/* --- end bead-hoops --- */}
      {/* --- chaos-fan --- the fan's split at a chosen second ± 0.5 s (the escape slider's range and field) */}
      {outcome === "diverges-at" && (
        <div className="space-y-1.5" data-testid="finder-diverge-at">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-diverge-at">
              {r("divergeAt")}
            </label>
            <span className="text-xs font-mono text-accent">
              {escapeAt.toFixed(1)}s ±{ESCAPE_AT_TOLERANCE_SEC}s
            </span>
          </div>
          <input
            id="find-diverge-at"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r("divergeAt")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r("divergeAt")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" />
          {/* --- low-findings-2 --- a target the fan can never meet (past its forward run): said plainly, never clamped */}
          {divergeTargetUnreachable(outcome, escapeAt, divergeLatestSec) && (
            <p className="text-xs text-danger leading-relaxed" role="alert" data-testid="finder-diverge-unreachable">
              {r("divergeAtUnreachable", { forward: forwardSec.toFixed(1), max: (divergeLatestSec ?? 0).toFixed(1) })}
            </p>
          )}
        </div>
      )}
      {/* --- end chaos-fan --- */}
      {/* --- ring-escape --- the first ring at a chosen second ± 0.5 s (the escape slider's range and field) */}
      {outcome === "ring-at" && (
        <div className="space-y-1.5" data-testid="finder-ring-at">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-ring-at">
              {r("ringAt")}
            </label>
            <span className="text-xs font-mono text-accent">
              {escapeAt.toFixed(1)}s ±{ESCAPE_AT_TOLERANCE_SEC}s
            </span>
          </div>
          <input
            id="find-ring-at"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r("ringAt")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r("ringAt")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" />
        </div>
      )}
      {/* --- end ring-escape --- */}
      {/* --- colour-sort --- the sort's time limit (the escape slider's range and field) and the colour to be sorted last */}
      {outcome === "sorted-by" && (
        <div className="space-y-1.5" data-testid="finder-sorted-by">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-sorted-by">
              {r("sortedBy")}
            </label>
            <span className="text-xs font-mono text-accent">≤ {escapeAt.toFixed(1)}s</span>
          </div>
          <input
            id="find-sorted-by"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r("sortedBy")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r("sortedBy")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" />
        </div>
      )}
      {outcome === "last-colour" && (
        <div className="space-y-1.5" data-testid="finder-last-colour">
          <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-last-colour">
            {r("lastColourPick")}
          </label>
          <select id="find-last-colour" value={Math.min(winner, teamNames.length - 1)} disabled={disabled} onChange={(e) => onWinner(Number(e.target.value))} className={`${selectClass} text-sm disabled:opacity-50`}>
            {teamNames.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      {/* --- end colour-sort --- */}
      {/* --- brick-rebuild --- the smash's time limit for its last brick (the escape slider's range and field) */}
      {outcome === "bricks-cleared-by" && (
        <div className="space-y-1.5" data-testid="finder-cleared-by">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-cleared-by">
              {r("clearedBy")}
            </label>
            <span className="text-xs font-mono text-accent">≤ {escapeAt.toFixed(1)}s</span>
          </div>
          <input
            id="find-cleared-by"
            type="range"
            min={range.min}
            max={range.max}
            step={range.step}
            value={escapeAt}
            disabled={disabled}
            onChange={(e) => onEscapeAt(Number(e.target.value))}
            aria-label={r("clearedBy")}
            className="w-full h-1.5 bg-surface-2 rounded-full appearance-none cursor-pointer disabled:opacity-50"
            style={sliderStyle(escapeAt, range.min, range.max)}
          />
          <NumberField value={escapeAt} onCommit={onEscapeAt} label={r("clearedBy")} range={range} rules={{ min: range.min }} disabled={disabled} settingKey="findEscapeAt" />
        </div>
      )}
      {/* --- end brick-rebuild --- */}
      {(outcome === "winner" || outcome === "champion") /* (--- fl-overhaul --- Stage 5: a bracket's champion among its pinned entrants) */ && (
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-ink-3" htmlFor="find-winner">
            {r(outcome === "champion" ? "championPick" : "winnerTeam")}
          </label>
          <select id="find-winner" value={Math.min(winner, teamNames.length - 1)} disabled={disabled} onChange={(e) => onWinner(Number(e.target.value))} className={`${selectClass} text-sm disabled:opacity-50`}>
            {teamNames.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ texts (root translator: "Rigged.*" keys) */

export interface OutcomeTextContext {
  /** The duration slider (the clip for never-escapes, the longest run for the winner). */
  duration: number;
  escapeAt: number;
  winnerName: string;
  /** --- loop-foundation --- The bar's length (s) a fill-on-bar search aims at (four beats at the page's BPM). */
  barSec?: number;
  /** --- brick-rebuild --- final-balls: the fewest balls in play when the smash ends (the count field). */
  count?: number;
}

// --- loop-foundation ---
/** How far (s) a fill at `fillAt` s lands from the nearest bar line, as the panel shows it. */
function barOffsetText(fillAt: number | undefined, barSec: number | undefined): string {
  if (fillAt === undefined || !(barSec !== undefined && barSec > 0)) return "?";
  return (barLineDistanceMs(1000 * fillAt, 1000 * barSec) / 1000).toFixed(3);
}
// --- end loop-foundation ---

/** The finder button's label for an outcome search; null for the classic duration search. */
export function outcomeButtonText(t: Translate, outcome: FinderOutcomeKind | null, c: OutcomeTextContext): string | null {
  switch (outcome) {
    case "never-escapes":
      return t("Rigged.findNeverEscapes", { duration: c.duration });
    case "escapes-at":
      return t("Rigged.findEscapesAt", { time: c.escapeAt.toFixed(1) });
    case "winner":
      return t("Rigged.findWinner", { name: c.winnerName });
    // --- orb-grid ---
    case "never-settles":
      return t("Rigged.findNeverSettles", { duration: c.duration });
    case "resolves-at":
      return t("Rigged.findResolvesAt", { time: c.escapeAt.toFixed(1) });
    case "double-ko": // --- fight-league ---
      return t("Rigged.findDoubleKo");
    case "close": // --- land-claim ---
      return t("Rigged.findClose");
    case "fills-by": // --- loop-foundation ---
      return t("Rigged.findFillsBy", { time: c.escapeAt.toFixed(1) });
    case "fill-on-bar": // --- loop-foundation ---
      return t("Rigged.findFillOnBar");
    case "star-set": // --- chord-stars ---
      return t("Rigged.findStarSet", { duration: c.duration });
    case "lift-order": // --- bead-hoops ---
      return t("Rigged.findLiftOrder");
    case "all-up-by": // --- bead-hoops ---
      return t("Rigged.findAllUpBy", { time: c.escapeAt.toFixed(1) });
    // --- fl-overhaul --- (Stage 5) the story's outcomes (one wording, the outcome's own label); the cliffhanger's second; the champion's name
    case "both-low-at":
      return t("Rigged.findBothLowAt", { time: c.escapeAt.toFixed(1) });
    case "champion":
      return t("Rigged.findChampion", { name: c.winnerName });
    case "upset":
    case "clutch":
    case "perfect":
    case "comeback":
    case "ability-finish":
    case "lead-changes":
    case "decider":
    case "sudden":
    case "boss-falls-at":
      return t("Rigged.findStory", { story: t(`Rigged.${OUTCOME_LABELS[outcome]}`) });
    case "diverges-at": // --- chaos-fan ---
      return t("Rigged.findDivergesAt", { time: c.escapeAt.toFixed(1) });
    case "converge-on-beat": // --- ellipse-foci ---
      return t("Rigged.findConvergeOnBeat");
    case "longest-collapse": // --- ellipse-foci ---
      return t("Rigged.findLongestCollapse");
    // --- colour-sort ---
    case "sorted-by":
      return t("Rigged.findSortedBy", { time: c.escapeAt.toFixed(1) });
    case "last-colour":
      return t("Rigged.findLastColour", { name: c.winnerName });
    case "sorted-on-bar":
      return t("Rigged.findSortedOnBar");
    // --- beat-machine ---
    case "no-tube-conflict":
      return t("Rigged.findNoTubeConflict");
    case "most-in-flight":
      return t("Rigged.findMostInFlight");
    case "ring-on-bar": // --- funnel-spin ---
      return t("Rigged.findRingOnBar");
    case "summit-last": // --- land-claim-pyramid ---
      return t("Rigged.findSummitLast");
    case "ring-at": // --- ring-escape ---
      return t("Rigged.findRingAt", { time: c.escapeAt.toFixed(1) });
    // --- brick-rebuild ---
    case "bricks-cleared-by":
      return t("Rigged.findBricksClearedBy", { time: c.escapeAt.toFixed(1) });
    case "last-brick-on-bar":
      return t("Rigged.findLastBrickOnBar");
    case "final-balls":
      return t("Rigged.findFinalBalls", { count: c.count ?? 1 });
    // --- perfect-fit ---
    case "most-on-floor":
      return t("Rigged.findMostOnFloor");
    case "landings-on-beat":
      return t("Rigged.findLandingsOnBeat");
    default:
      return null;
  }
}

/** The panel's "Found!" line for an outcome result; null for a duration result. */
export function outcomeFoundText(t: Translate, result: FinderResult, c: OutcomeTextContext): string | null {
  switch (result.outcome) {
    case "never-escapes":
      return t("Rigged.foundNeverEscapes", { duration: result.duration.toFixed(1) });
    case "escapes-at":
      return t("Rigged.foundEscapesAt", { time: (result.escapeAt ?? 0).toFixed(1) });
    case "winner":
      return t("Rigged.foundWinner", { name: c.winnerName, duration: result.duration.toFixed(1) });
    // --- orb-grid ---
    case "never-settles":
      return t("Rigged.foundNeverSettles", { duration: result.duration.toFixed(1) });
    case "resolves-at":
      return t("Rigged.foundResolvesAt", { time: (result.resolveAt ?? 0).toFixed(1) });
    case "double-ko": // --- fight-league ---
      return t("Rigged.foundDoubleKo", { duration: result.duration.toFixed(1) });
    case "close": // --- land-claim ---
      return t("Rigged.foundClose", { duration: result.duration.toFixed(1) });
    case "fills-by": // --- loop-foundation ---
      return t("Rigged.foundFillsBy", { time: (result.fillAt ?? 0).toFixed(2) });
    case "fill-on-bar": // --- loop-foundation ---
      return t("Rigged.foundFillOnBar", { time: (result.fillAt ?? 0).toFixed(2) });
    case "star-set": // --- chord-stars --- (the stars found, the loops in the clip and the drawing time of each)
      return t("Rigged.foundStarSet", { stars: starSetText(result), loops: result.starChords?.loops ?? 0, cycle: (result.starChords?.cycleSec ?? 0).toFixed(2) });
    case "lift-order": // --- bead-hoops ---
      return t("Rigged.foundLiftOrder");
    case "all-up-by": // --- bead-hoops ---
      return t("Rigged.foundAllUpBy", { time: (result.allUpAt ?? 0).toFixed(2) });
    // --- fl-overhaul --- (Stage 5)
    case "upset":
    case "clutch":
    case "perfect":
    case "comeback":
    case "ability-finish":
    case "lead-changes":
    case "both-low-at":
    case "decider":
    case "sudden":
    case "champion":
    case "boss-falls-at":
      return t("Rigged.foundStory", { story: t(`Rigged.${OUTCOME_LABELS[result.outcome]}`), duration: result.duration.toFixed(1) });
    case "diverges-at": // --- chaos-fan ---
      return t("Rigged.foundDivergesAt", { time: (result.divergeAt ?? 0).toFixed(2) });
    case "converge-on-beat": // --- ellipse-foci --- (the transit of whole bars, the loops in the clip)
      return t("Rigged.foundConvergeOnBeat", { transit: (result.ellipseFoci?.transitSec ?? 0).toFixed(2), bars: result.ellipseFoci?.bars ?? 0, loops: result.ellipseFoci?.loops ?? 0 });
    case "longest-collapse": // --- ellipse-foci --- (the start angle and the passes until the swarm is a comet)
      return t("Rigged.foundLongestCollapse", { aim: (result.ellipseFoci?.aimDeg ?? 0).toFixed(1), passes: result.ellipseFoci?.collapse ?? 0 });
    // --- colour-sort ---
    case "sorted-by":
      return t("Rigged.foundSortedBy", { time: (result.sortedAt ?? 0).toFixed(2) });
    case "last-colour":
      return t("Rigged.foundLastColour", { name: c.winnerName, time: (result.sortedAt ?? 0).toFixed(2) });
    case "sorted-on-bar":
      return t("Rigged.foundSortedOnBar", { time: (result.sortedAt ?? 0).toFixed(2) });
    // --- beat-machine --- (the loops in the clip; the most marbles out at once)
    case "no-tube-conflict":
      return t("Rigged.foundNoTubeConflict", { loops: result.beatMachine?.loops ?? 0, notes: result.beatMachine?.notes ?? 0 });
    case "most-in-flight":
      return t("Rigged.foundMostInFlight", { marbles: result.beatMachine?.inFlightMax ?? 0, loops: result.beatMachine?.loops ?? 0 });
    case "ring-on-bar": // --- funnel-spin --- (the interval and the friction found, the vanish, its bars and the loops in the clip)
      return t("Rigged.foundRingOnBar", { interval: (result.funnelSpin?.interval ?? 0).toFixed(2), friction: (result.funnelSpin?.friction ?? 0).toFixed(4), time: (result.funnelSpin?.vanishSec ?? 0).toFixed(2), bars: result.funnelSpin?.bars ?? 0, loops: result.funnelSpin?.loops ?? 0 });
    case "summit-last": // --- land-claim-pyramid --- (the summit's fall, the cycle the clip loops)
      return t("Rigged.foundSummitLast", { time: (result.summitAt ?? 0).toFixed(1), duration: result.duration.toFixed(1) });
    case "ring-at": // --- ring-escape ---
      return t("Rigged.foundRingAt", { time: (result.ringAt ?? 0).toFixed(2) });
    // --- brick-rebuild --- (the last brick's second, its distance from the bar line, the balls then; the clip is the first loop)
    case "bricks-cleared-by":
    case "last-brick-on-bar":
    case "final-balls":
      return t(result.outcome === "final-balls" ? "Rigged.foundFinalBalls" : result.outcome === "last-brick-on-bar" ? "Rigged.foundLastBrickOnBar" : "Rigged.foundBricksClearedBy", brickRebuildValues(result));
    // --- perfect-fit --- (the pieces on the floor and the solution seed; the beat and the loops in the clip)
    case "most-on-floor":
      return t("Rigged.foundMostOnFloor", { floor: result.perfectFit?.floor ?? 0, pieces: result.perfectFit?.pieces ?? 0, seed: result.perfectFit?.seed ?? 0 });
    case "landings-on-beat":
      return t("Rigged.foundLandingsOnBeat", { bpm: (result.perfectFit?.beatSec ?? 0) > 0 ? Math.round(60 / (result.perfectFit?.beatSec ?? 1)) : 0, loop: (result.perfectFit?.loopSec ?? 0).toFixed(2), loops: result.perfectFit?.loops ?? 0 });
    default:
      return null;
  }
}

/** The panel's short "closest" line for an outcome search that found nothing; null for a duration search. */
export function outcomeMissText(t: Translate, result: FinderResult, c: OutcomeTextContext): string | null {
  switch (result.outcome) {
    case "never-escapes":
      return t("Rigged.missNeverEscapes", { duration: result.duration.toFixed(1), seeds: result.seedsTested });
    case "escapes-at":
      return result.escapeAt === undefined ? t("Rigged.missNoEscape", { seeds: result.seedsTested }) : t("Rigged.missEscapesAt", { time: result.escapeAt.toFixed(1), seeds: result.seedsTested });
    case "winner":
      return t("Rigged.missWinner", { name: c.winnerName, seeds: result.seedsTested });
    // --- orb-grid ---
    case "never-settles":
      return t("Rigged.missNeverSettles", { duration: result.duration.toFixed(1), seeds: result.seedsTested });
    case "resolves-at":
      if (result.orbCycle !== undefined) return orbCycleText(t, result, c); // --- orb-rhythm --- (the cycle maths' answer: no seeds searched)
      return result.resolveAt === undefined ? t("Rigged.missNoResolve", { seeds: result.seedsTested }) : t("Rigged.missResolvesAt", { time: result.resolveAt.toFixed(1), seeds: result.seedsTested });
    case "double-ko": // --- fight-league ---
      return t("Rigged.missDoubleKo", { seeds: result.seedsTested });
    case "close": // --- land-claim --- (the closest gap between the top two, in percent of the land)
      return t("Rigged.missClose", { margin: result.duration.toFixed(1), seeds: result.seedsTested });
    case "fills-by": // --- loop-foundation ---
      return t("Rigged.missFillsBy", { time: c.escapeAt.toFixed(1), seeds: result.seedsTested });
    case "fill-on-bar": // --- loop-foundation ---
      return result.fillAt === undefined ? t("Rigged.missNoFill", { seeds: result.seedsTested }) : t("Rigged.missFillOnBar", { offset: barOffsetText(result.fillAt, c.barSec), seeds: result.seedsTested });
    case "star-set": // --- chord-stars --- (not even one loop fits the clip: `duration` is the shortest loop)
      return t("Rigged.missStarSet", { duration: result.duration.toFixed(1) });
    case "lift-order": // --- bead-hoops ---
      return t("Rigged.missLiftOrder", { seeds: result.seedsTested });
    case "all-up-by": // --- bead-hoops ---
      return result.allUpAt === undefined ? t("Rigged.missNoAllUp", { seeds: result.seedsTested }) : t("Rigged.missAllUpBy", { time: result.allUpAt.toFixed(1), seeds: result.seedsTested });
    // --- fl-overhaul --- (Stage 5)
    case "upset":
    case "clutch":
    case "perfect":
    case "comeback":
    case "ability-finish":
    case "lead-changes":
    case "both-low-at":
    case "decider":
    case "sudden":
    case "champion":
    case "boss-falls-at":
      return t("Rigged.missStory", { story: t(`Rigged.${OUTCOME_LABELS[result.outcome]}`), seeds: result.seedsTested });
    case "diverges-at": // --- chaos-fan ---
      return result.divergeAt === undefined ? t("Rigged.missNoDiverge", { seeds: result.seedsTested }) : t("Rigged.missDivergesAt", { time: result.divergeAt.toFixed(1), seeds: result.seedsTested });
    case "converge-on-beat": // --- ellipse-foci --- (never: every volley converges on time)
    case "longest-collapse": // --- ellipse-foci --- (a circle, or a swarm still wide at the horizon)
      return t("Rigged.missLongestCollapse", { seeds: result.seedsTested });
    // --- colour-sort ---
    case "sorted-by":
      return result.sortedAt === undefined ? t("Rigged.missNoSort", { seeds: result.seedsTested }) : t("Rigged.missSortedBy", { time: result.sortedAt.toFixed(1), seeds: result.seedsTested });
    case "last-colour":
      return t("Rigged.missLastColour", { name: c.winnerName, seeds: result.seedsTested });
    case "sorted-on-bar":
      return result.sortedAt === undefined ? t("Rigged.missNoSort", { seeds: result.seedsTested }) : t("Rigged.missSortedOnBar", { offset: barOffsetText(result.sortedAt, c.barSec), seeds: result.seedsTested });
    // --- beat-machine --- (the fewest spares any seed needed)
    case "no-tube-conflict":
    case "most-in-flight":
      return t("Rigged.missNoTubeConflict", { spares: result.beatMachine?.spares ?? 0, seeds: result.seedsTested });
    case "ring-on-bar": // --- funnel-spin --- (no friction to slip down with, or no interval and friction within reach)
      return t("Rigged.missRingOnBar", { tested: result.seedsTested });
    case "summit-last": // --- land-claim-pyramid --- (the fewest blocks standing elsewhere when the summit fell; −1: it never fell)
      return result.duration < 0 ? t("Rigged.missNoSummit", { seeds: result.seedsTested }) : t("Rigged.missSummitLast", { count: Math.round(result.duration), seeds: result.seedsTested });
    case "ring-at": // --- ring-escape ---
      return result.ringAt === undefined ? t("Rigged.missNoRing", { seeds: result.seedsTested }) : t("Rigged.missRingAt", { time: result.ringAt.toFixed(1), seeds: result.seedsTested });
    // --- brick-rebuild --- (the closest smash: its last brick, its distance from the bar line, its balls; none ever cleared)
    case "bricks-cleared-by":
    case "last-brick-on-bar":
    case "final-balls":
      return brickRebuildMissText(t, result);
    // --- perfect-fit --- (no box of the list can be filled by dropping: nothing to land)
    case "most-on-floor":
    case "landings-on-beat":
      return t("Rigged.missPerfectFit", { seeds: result.seedsTested });
    default:
      return null;
  }
}

/** The canvas overlay's explanation for an outcome search that found nothing; null for a duration search. */
export function outcomeOverlayText(t: Translate, result: FinderResult, c: OutcomeTextContext): string | null {
  switch (result.outcome) {
    case "never-escapes":
      return t("Rigged.overlayNeverEscapes", { tested: result.seedsTested, closest: result.duration.toFixed(1), target: c.duration });
    case "escapes-at":
      return result.escapeAt === undefined
        ? t("Rigged.overlayNoEscape", { tested: result.seedsTested, target: c.escapeAt.toFixed(1) })
        : t("Rigged.overlayEscapesAt", { tested: result.seedsTested, closest: result.escapeAt.toFixed(1), target: c.escapeAt.toFixed(1), tolerance: ESCAPE_AT_TOLERANCE_SEC });
    case "winner":
      return t("Rigged.overlayWinner", { tested: result.seedsTested, name: c.winnerName });
    // --- orb-grid ---
    case "never-settles":
      return t("Rigged.overlayNeverSettles", { tested: result.seedsTested, closest: result.duration.toFixed(1), target: c.duration });
    case "resolves-at":
      if (result.orbCycle !== undefined) return orbCycleText(t, result, c); // --- orb-rhythm ---
      return result.resolveAt === undefined
        ? t("Rigged.overlayNoResolve", { tested: result.seedsTested, target: c.escapeAt.toFixed(1) })
        : t("Rigged.overlayResolvesAt", { tested: result.seedsTested, closest: result.resolveAt.toFixed(1), target: c.escapeAt.toFixed(1), tolerance: ESCAPE_AT_TOLERANCE_SEC });
    case "double-ko": // --- fight-league ---
      return t("Rigged.overlayDoubleKo", { tested: result.seedsTested });
    case "close": // --- land-claim ---
      return t("Rigged.overlayClose", { tested: result.seedsTested, margin: result.duration.toFixed(1) });
    case "fills-by": // --- loop-foundation ---
      return t("Rigged.overlayFillsBy", { tested: result.seedsTested, target: c.escapeAt.toFixed(1) });
    case "fill-on-bar": // --- loop-foundation ---
      return result.fillAt === undefined ? t("Rigged.overlayNoFill", { tested: result.seedsTested }) : t("Rigged.overlayFillOnBar", { tested: result.seedsTested, offset: barOffsetText(result.fillAt, c.barSec) });
    case "star-set": // --- chord-stars ---
      return t("Rigged.overlayStarSet", { duration: result.duration.toFixed(1), target: c.duration });
    case "lift-order": // --- bead-hoops ---
      return t("Rigged.overlayLiftOrder", { tested: result.seedsTested });
    case "all-up-by": // --- bead-hoops ---
      return t("Rigged.overlayAllUpBy", { tested: result.seedsTested, target: c.escapeAt.toFixed(1) });
    // --- fl-overhaul --- (Stage 5)
    case "upset":
    case "clutch":
    case "perfect":
    case "comeback":
    case "ability-finish":
    case "lead-changes":
    case "both-low-at":
    case "decider":
    case "sudden":
    case "champion":
    case "boss-falls-at":
      return t("Rigged.overlayStory", { tested: result.seedsTested, story: t(`Rigged.${OUTCOME_LABELS[result.outcome]}`) });
    case "diverges-at": // --- chaos-fan ---
      return result.divergeAt === undefined
        ? t("Rigged.overlayNoDiverge", { tested: result.seedsTested, target: c.escapeAt.toFixed(1) })
        : t("Rigged.overlayDivergesAt", { tested: result.seedsTested, closest: result.divergeAt.toFixed(1), target: c.escapeAt.toFixed(1), tolerance: ESCAPE_AT_TOLERANCE_SEC });
    case "converge-on-beat": // --- ellipse-foci ---
    case "longest-collapse": // --- ellipse-foci ---
      return t("Rigged.overlayLongestCollapse", { tested: result.seedsTested });
    // --- colour-sort ---
    case "sorted-by":
      return result.sortedAt === undefined ? t("Rigged.overlayNoSort", { tested: result.seedsTested }) : t("Rigged.overlaySortedBy", { tested: result.seedsTested, closest: result.sortedAt.toFixed(1), target: c.escapeAt.toFixed(1) });
    case "last-colour":
      return t("Rigged.overlayLastColour", { tested: result.seedsTested, name: c.winnerName });
    case "sorted-on-bar":
      return result.sortedAt === undefined ? t("Rigged.overlayNoSort", { tested: result.seedsTested }) : t("Rigged.overlaySortedOnBar", { tested: result.seedsTested, offset: barOffsetText(result.sortedAt, c.barSec) });
    // --- beat-machine ---
    case "no-tube-conflict":
    case "most-in-flight":
      return t("Rigged.overlayNoTubeConflict", { tested: result.seedsTested, spares: result.beatMachine?.spares ?? 0 });
    case "ring-on-bar": // --- funnel-spin ---
      return t("Rigged.missRingOnBar", { tested: result.seedsTested });
    case "summit-last": // --- land-claim-pyramid ---
      return result.duration < 0 ? t("Rigged.overlayNoSummit", { tested: result.seedsTested }) : t("Rigged.overlaySummitLast", { tested: result.seedsTested, count: Math.round(result.duration) });
    case "ring-at": // --- ring-escape ---
      return result.ringAt === undefined
        ? t("Rigged.overlayNoRing", { tested: result.seedsTested, target: c.escapeAt.toFixed(1) })
        : t("Rigged.overlayRingAt", { tested: result.seedsTested, closest: result.ringAt.toFixed(1), target: c.escapeAt.toFixed(1), tolerance: ESCAPE_AT_TOLERANCE_SEC });
    case "bricks-cleared-by": // --- brick-rebuild ---
    case "last-brick-on-bar":
    case "final-balls":
      return brickRebuildMissText(t, result);
    // --- perfect-fit ---
    case "most-on-floor":
    case "landings-on-beat":
      return t("Rigged.overlayPerfectFit", { tested: result.seedsTested });
    default:
      return null;
  }
}

// --- brick-rebuild ---
/** A Brick Smash result's figures for the texts: the last brick's second, its offset from the bar line (s), the balls, the loop and the seeds. */
function brickRebuildValues(result: FinderResult) {
  const br = result.brickRebuild;
  return { time: (br?.clearedSec ?? 0).toFixed(2), offset: ((br?.barOffsetMs ?? 0) / 1000).toFixed(3), balls: br?.balls ?? 0, cycle: (br?.cycleSec ?? 0).toFixed(1), seeds: result.seedsTested };
}
/** A Brick Smash search that found nothing: the closest smash (no smash cleared at all: its own line). */
function brickRebuildMissText(t: Translate, result: FinderResult): string {
  const v = brickRebuildValues(result);
  if (result.outcome === "final-balls") return t("Rigged.missFinalBalls", v);
  if ((result.brickRebuild?.clearedSec ?? -1) < 0) return t("Rigged.missNoClear", v);
  return t(result.outcome === "last-brick-on-bar" ? "Rigged.missLastBrickOnBar" : "Rigged.missBricksClearedBy", v);
}
// --- end brick-rebuild ---

// --- chord-stars ---
/** A Chord Stars result's stars as the panel shows them ("5/2, 7/3, 8/3"; the first twelve of a bigger set, then "…"). */
function starSetText(result: FinderResult): string {
  const stars = (result.starChords?.stars ?? "").split(",").filter(Boolean);
  return stars.length > 12 ? `${stars.slice(0, 12).join(", ")}, …` : stars.join(", ");
}
// --- end chord-stars ---

// --- orb-rhythm ---
/**
 * A rhythm field's "In phase at" that missed – answered by the cycle maths, not by seeds: the field is in phase at every
 * multiple of its cycle (the nearest one named, and the cycle that would put one on the target), or never with the
 * polyrhythm off.
 */
export function orbCycleText(t: Translate, result: FinderResult, c: OutcomeTextContext): string {
  const cycle = result.orbCycle ?? NaN;
  if (!Number.isFinite(cycle) || result.resolveAt === undefined) return t("Rigged.missResolvesNever");
  return t("Rigged.missResolvesCycle", { cycle: cycle.toFixed(1), time: result.resolveAt.toFixed(1), target: c.escapeAt.toFixed(1) });
}
// --- end orb-rhythm ---

/** The progress line of an outcome search (the closest run so far); null for a duration search or when there is nothing to say yet. */
export function outcomeProgressText(t: Translate, outcome: FinderOutcomeKind | null, progress: FinderProgress): string | null {
  if (progress.bestBout) return t("Rigged.progressBout", { bout: progress.bestBout }); // --- fl-overhaul --- (Stage 6) a Fight League show: how far the closest run got ("bout 3/7")
  if (outcome === "never-escapes") return t("Rigged.progressNeverEscapes", { duration: progress.bestDuration.toFixed(1) });
  if (outcome === "escapes-at") return progress.bestDuration > 0 ? t("Rigged.progressEscapesAt", { time: progress.bestDuration.toFixed(1) }) : null;
  // --- orb-grid ---
  if (outcome === "never-settles") return t("Rigged.progressNeverSettles", { duration: progress.bestDuration.toFixed(1) });
  if (outcome === "resolves-at") return progress.bestDuration > 0 ? t("Rigged.progressResolvesAt", { time: progress.bestDuration.toFixed(1) }) : null;
  if (outcome === "close") return progress.bestDuration < 100 ? t("Rigged.progressClose", { margin: progress.bestDuration.toFixed(1) }) : null; // --- land-claim ---
  if (outcome === "all-up-by") return progress.bestDuration > 0 ? t("Rigged.progressAllUpBy", { time: progress.bestDuration.toFixed(1) }) : null; // --- bead-hoops ---
  if (outcome === "diverges-at") return progress.bestDuration > 0 ? t("Rigged.progressDivergesAt", { time: progress.bestDuration.toFixed(1) }) : null; // --- chaos-fan ---
  if (outcome === "ring-at") return progress.bestDuration > 0 ? t("Rigged.progressRingAt", { time: progress.bestDuration.toFixed(1) }) : null; // --- ring-escape ---
  return null;
}
