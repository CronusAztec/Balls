import type { FinderOutcome, FinderOutcomeKind } from "@/lib/simulation/outcomes";
import type { FightLeagueView, FlMatch, FlRules } from "./fightLeague";
import { FL_UNDERDOG, flBestOfGames, type FlShowKind } from "./fightLeagueShow";
import { flLaunchMs, flShowKind } from "./fightLeague";

/*
 * --- fl-overhaul --- (Stage 6) "Make a clip": the pure planning of a Fight League clip (no DOM, no clock, no random numbers).
 *
 * --- fight-panel --- The panel (sections/FightLeagueSection.tsx, "Make me a clip") asks for the page's own fight ("own"): the
 * matchup, the format and the health stay, a run about as long as the matchup usually lasts is found that crowns somebody, and
 * the clip is the whole fight. No title and no caption is written.
 *
 * Everything below about buckets and stories has no button in the app since the panel's clip row became one button: the page asks for
 * { bucket: "own", story: "any" } alone (FightLeagueClipRow.tsx, Simulator.tsx). The plans stay, as tests/fightLeagueClip.test.ts
 * proves them; whoever offers a length or a story again finds them here.
 *
 * A request can also name a length bucket (short 15 s, standard 25 s, long 75 s) and a story (any KO, an upset, a clutch win, a
 * comeback, an ability finish, a cliffhanger; a bracket's champion, the boss falling): the
 * page (Simulator.tsx, `components/simulator/fightLeague/makeClip.ts`) measures how long the current matchup takes to a KO
 * (`FL_CLIP_PACE_SEEDS` seeds headless), asks `planFlClip()` for the plan and runs Find Simulation with it – the existing
 * finder plumbing and its UI:
 *
 *  - one match (1v1, 2v2, 3v3, a free-for-all): the final KO lands at 82–88 % of the bucket (`FL_CLIP_KO_WINDOW`) – "any KO"
 *    through the duration search (its target and tolerance), a story through its Stage 5 outcome with the KO window
 *    (`FinderOutcome.finishWithin`); the match is paced to the clip first (`flPacedHp()`: the HP that puts the measured median
 *    KO at 85 %, so the window is reachable for any matchup – Thor vs Loki at 100 HP is over in 11–19 s);
 *  - the cliffhanger: every side at or under 25 % within the clip's last second with the fight still on at its end (the
 *    both-low-at outcome, `cutWhileOn`): the clip is cut there and the question stays open;
 *  - a show (a series, a bracket, a boss rush): its verdict ends the clip – the champion (a pinned entrant), the boss falling at
 *    its last wave, any finished show or a story of its deciding match; the clip is the bucket or the whole show with its finale
 *    and the winner's hold when that is longer (`flClipRecordingSec()`).
 *
 * The winner's name for a caption of the clip ("[winner]") is `flClipWinnerName()`.
 */

export const FL_CLIP_BUCKETS = ["short", "standard", "long"] as const;
export type FlClipBucket = (typeof FL_CLIP_BUCKETS)[number];
/** --- fight-panel --- What a clip may be asked to last: a bucket, or the fight on the page as it is ("own"). */
export type FlClipLength = FlClipBucket | "own";
/** The clip length of each bucket (s). */
export const FL_CLIP_BUCKET_SEC: Readonly<Record<FlClipBucket, number>> = { short: 15, standard: 25, long: 75 };

export const FL_CLIP_STORIES = ["any", "upset", "clutch", "comeback", "ability", "cliffhanger", "champion", "boss"] as const;
export type FlClipStory = (typeof FL_CLIP_STORIES)[number];

/** Where the final KO lands in a clip of one match (fractions of the clip). */
export const FL_CLIP_KO_WINDOW = { from: 0.82, to: 0.88 } as const;
export const FL_CLIP_KO_MID = (FL_CLIP_KO_WINDOW.from + FL_CLIP_KO_WINDOW.to) / 2;
/** A cliffhanger's match is paced so the median KO comes a little after the cut (the both-low moment comes before it). */
export const FL_CLIP_CLIFF_PACE = 1.08;
/** The seeds the page measures a matchup's pace on (median KO), always the same so the pace is reproducible. */
export const FL_CLIP_PACE_SEEDS: readonly number[] = [104729, 209459, 314189, 418919, 523649, 628379, 733109, 837839];
/** --- fight-panel --- How far a found run of the page's own fight may be from its measured length (a share of it, and at least so many seconds). */
export const FL_CLIP_OWN_TOLERANCE = { share: 0.15, minSec: 1.5 } as const;
/** A show of more bouts than this is not measured: the page's estimate stands in. */
export const FL_CLIP_PACE_BOUTS = 7;

type PaceShow = { flMatch: FlMatch; flBestOf: number; flBracketSize: number; flBossWaves: number };
/** The most matches a show plays (its rematches left out). */
function showBouts(s: PaceShow): number {
  const games = flBestOfGames(s.flBestOf);
  return s.flMatch === "boss" ? s.flBossWaves : s.flMatch === "bracket" ? s.flBracketSize - 1 + games - 1 : games;
}
/** --- fight-panel --- The seeds a matchup's length is measured on: all of them for one match, five for a series, three for a short bracket or boss rush, none for a longer show. */
export function flClipPaceSeeds(s: PaceShow): readonly number[] {
  const kind = flShowKind({ match: s.flMatch, bestOf: s.flBestOf });
  if (kind === "single") return FL_CLIP_PACE_SEEDS;
  return showBouts(s) > FL_CLIP_PACE_BOUTS ? [] : FL_CLIP_PACE_SEEDS.slice(0, kind === "series" ? 5 : 3);
}
/**
 * --- fight-panel --- The panel's Fight length row looks further: a longer show is played on three seeds too (a bracket of sixteen
 * takes a twentieth of a second a seed, and a boss falls to about its tenth challenger however many wait). Past FL_LENGTH_BOUTS matches of a
 * bracket or a series there are none: the row has the estimate, and no length to choose.
 */
export const FL_LENGTH_BOUTS = 31;
export function flLengthSeeds(s: PaceShow): readonly number[] {
  const seeds = flClipPaceSeeds(s);
  return seeds.length === 0 && (s.flMatch === "boss" || showBouts(s) <= FL_LENGTH_BOUTS) ? FL_CLIP_PACE_SEEDS.slice(0, 3) : seeds;
}
/** A measured pace this close to the target keeps the HP as it is (no restart for a nudge). */
export const FL_CLIP_PACE_SLACK = 0.04;
export function isFlClipBucket(value: unknown): value is FlClipBucket {
  return typeof value === "string" && (FL_CLIP_BUCKETS as readonly string[]).includes(value);
}
export function isFlClipStory(value: unknown): value is FlClipStory {
  return typeof value === "string" && (FL_CLIP_STORIES as readonly string[]).includes(value);
}

/** The Stage 5 finder outcome of a story (null: "any KO" – the duration search, or any finished show). */
export function flClipStoryOutcome(story: FlClipStory): FinderOutcomeKind | null {
  switch (story) {
    case "upset":
      return "upset";
    case "clutch":
      return "clutch";
    case "comeback":
      return "comeback";
    case "ability":
      return "ability-finish";
    case "cliffhanger":
      return "both-low-at";
    case "champion":
      return "champion";
    case "boss":
      return "boss-falls-at";
    default:
      return null;
  }
}

export interface FlClipStoryContext {
  /** The run's show kind (`flShowKind()`). */
  kind: FlShowKind;
  /** A bracket's pinned entrants (the champion story names one of them: slot A's). */
  pinned: number;
  /** Whether a side can be an underdog (a win chance under 40 %): random slots can, a measured even pairing cannot. */
  upsetPossible: boolean;
}

/** The stories the format offers: the match's own for one match (the cliffhanger too), a bracket's champion, the boss falling. */
export function flClipStories(ctx: FlClipStoryContext): FlClipStory[] {
  const out: FlClipStory[] = ["any"];
  if (ctx.upsetPossible) out.push("upset");
  out.push("clutch", "comeback", "ability");
  if (ctx.kind === "single") out.push("cliffhanger");
  if (ctx.kind === "bracket" && ctx.pinned >= 1) out.push("champion");
  if (ctx.kind === "boss") out.push("boss");
  return out;
}

/** Whether an upset is possible between these sides' win chances (`flWinChances()`; null: a side is drawn by the seed). */
export function flClipUpsetPossible(chances: readonly number[] | null): boolean {
  if (!chances) return true;
  return chances.some((c) => c < FL_UNDERDOG - 1e-9);
}

/** The median of some run lengths (s); null without any. */
export function flMedianSec(values: readonly number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * The HP that paces a match so its median KO lands at `targetSec` (s into the run), from the median KO `baseSec` measured at
 * `hp`: the fight after the VS card scales with the HP. A whole number from 1 (the setting is uncapped above); `hp` itself when
 * the measured pace is within `FL_CLIP_PACE_SLACK` of the target, or when nothing was measured. --- heavy-rules --- `rules`: the
 * fight's (absent: classic), since the KO is at least their launch (`flLaunchMs()`) into the run.
 */
export function flPacedHp(hp: number, baseSec: number | null, targetSec: number, rules?: FlRules): number {
  const introSec = flLaunchMs(rules) / 1000;
  if (baseSec === null || !(baseSec > introSec + 0.05) || !(targetSec > introSec)) return hp;
  if (Math.abs(baseSec - targetSec) <= FL_CLIP_PACE_SLACK * targetSec) return hp;
  const k = (targetSec - introSec) / (baseSec - introSec);
  return Math.max(1, Math.round(hp * k));
}

export interface FlClipInput {
  kind: FlShowKind;
  bucket: FlClipLength;
  story: FlClipStory;
  /** The HP now and the matchup's median KO measured at it (s into the run; one match, or any fight the page keeps as it is; null otherwise). */
  hp: number;
  baseKoSec: number | null;
  /** A boss rush's waves (the boss story: it falls at the last one). */
  bossWaves: number;
  /** The panel's estimate of a show's clip (s; `flShowClipEstimateSec()`). */
  showEstimateSec: number;
  /** --- heavy-rules --- The rules the fight plays by (absent: classic). */
  rules?: FlRules;
}

export interface FlClipPlan {
  bucket: FlClipLength;
  story: FlClipStory;
  kind: FlShowKind;
  /** The bucket's clip (s); a show's clip grows to the whole show (`flClipRecordingSec()`). */
  clipSec: number;
  /** One match: the KO window (s into the run); null for a show (its verdict ends the clip). */
  window: { fromSec: number; toSec: number } | null;
  /** The HP the match plays with (paced to the clip; the HP as it was for a show). */
  hp: number;
  /** The finder's outcome (null: the duration search – `targetSec` ± `toleranceSec`). */
  outcome: FinderOutcome | null;
  targetSec: number;
  toleranceSec: number;
  /** The cliffhanger: the clip ends with every side low and the fight on, the question unanswered. */
  cliffhanger: boolean;
  /**
   * The question is answered ("[winner] wins!" – every plan but the cliffhanger): the run found must crown a side, so the length
   * search ("any KO", any finished show) passes over a double KO or a draw (`FinderRequest.crowned`; a story's outcome crowns its
   * winner itself).
   */
  crowned: boolean;
}

/** Plans a clip (pure): the window, the pace, the finder's outcome or duration target. */
export function planFlClip(input: FlClipInput): FlClipPlan {
  const story = input.story;
  const kind = input.kind;
  // --- fight-panel --- the page's own fight: nothing is paced, any run about as long as the matchup's usual one that crowns somebody
  if (input.bucket === "own") {
    const targetSec = round3(input.baseKoSec ?? (input.showEstimateSec > 0 ? input.showEstimateSec : FL_CLIP_BUCKET_SEC.short));
    const toleranceSec = input.baseKoSec === null ? targetSec : round3(Math.max(FL_CLIP_OWN_TOLERANCE.minSec, FL_CLIP_OWN_TOLERANCE.share * targetSec));
    return { bucket: input.bucket, story: "any", kind, clipSec: Math.ceil(targetSec), window: null, hp: input.hp, outcome: null, targetSec, toleranceSec, cliffhanger: false, crowned: true };
  }
  const clipSec = FL_CLIP_BUCKET_SEC[input.bucket];
  if (kind !== "single") {
    // a show: its verdict ends the clip (no window); "any" accepts any show that finishes (about its estimate, within twice it)
    const estimate = Math.max(clipSec, input.showEstimateSec);
    const outcomeKind = flClipStoryOutcome(story);
    const outcome: FinderOutcome | null =
      outcomeKind === null || outcomeKind === "both-low-at"
        ? null
        : { kind: outcomeKind, clipSec, ...(outcomeKind === "champion" ? { team: 0 } : {}), ...(outcomeKind === "boss-falls-at" ? { count: Math.max(1, Math.round(input.bossWaves)) } : {}) };
    return { bucket: input.bucket, story, kind, clipSec, window: null, hp: input.hp, outcome, targetSec: estimate, toleranceSec: estimate, cliffhanger: false, crowned: true };
  }
  if (story === "cliffhanger") {
    // every side low within the clip's last second, the fight still on at its end – the clip is cut there
    const hp = flPacedHp(input.hp, input.baseKoSec, FL_CLIP_CLIFF_PACE * clipSec, input.rules);
    const outcome: FinderOutcome = { kind: "both-low-at", clipSec, atSec: clipSec - 0.5, toleranceSec: 0.5, cutWhileOn: true };
    return { bucket: input.bucket, story, kind, clipSec, window: null, hp, outcome, targetSec: clipSec, toleranceSec: 0.5, cliffhanger: true, crowned: false };
  }
  const fromSec = round3(FL_CLIP_KO_WINDOW.from * clipSec);
  const toSec = round3(FL_CLIP_KO_WINDOW.to * clipSec);
  const targetSec = round3(FL_CLIP_KO_MID * clipSec);
  const toleranceSec = round3((toSec - fromSec) / 2);
  const hp = flPacedHp(input.hp, input.baseKoSec, targetSec, input.rules);
  const outcomeKind = flClipStoryOutcome(story);
  const outcome: FinderOutcome | null = outcomeKind === null || outcomeKind === "champion" || outcomeKind === "boss-falls-at" ? null : { kind: outcomeKind, clipSec, finishWithin: { fromSec, toSec } };
  return { bucket: input.bucket, story, kind, clipSec, window: { fromSec, toSec }, hp, outcome, targetSec, toleranceSec, cliffhanger: false, crowned: true };
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * The clip a found run is recorded for (s, whole): the bucket for one match (its KO at 82–88 %, the finale and the start of the
 * winner's card after it) and for a cliffhanger (cut while every side is low); a show's whole run with its finale and the
 * winner's hold – ceil(duration + finale + hold) – when that is longer than the bucket. --- fight-panel --- The page's own fight
 * ("own"): the whole run, its finale and the hold. (--- heavy-rules --- The page passes the
 * rules' own: `flFinaleSecOf()`, `flWinHoldSecOf()`.)
 */
export function flClipRecordingSec(plan: FlClipPlan, foundSec: number, finaleSec: number, holdSec: number): number {
  if (plan.kind === "single" && plan.bucket !== "own") return plan.clipSec;
  return Math.max(plan.bucket === "own" ? 0 : plan.clipSec, Math.ceil(foundSec + finaleSec + holdSec - 1e-9));
}

/** Where the final KO lands in the recorded clip (0–1; null for a cliffhanger, which never shows it). */
export function flClipKoFraction(plan: FlClipPlan, koSec: number, recordingSec: number): number | null {
  if (plan.cliffhanger || !(recordingSec > 0) || !(koSec >= 0)) return null;
  return koSec / recordingSec;
}

/** Whether a KO second lands in the plan's window (one match). */
export function flClipKoInWindow(plan: FlClipPlan, koSec: number): boolean {
  return !!plan.window && koSec >= plan.window.fromSec - 1e-6 && koSec <= plan.window.toSec + 1e-6;
}

/** The data attribute of a plan (`data-fl-clip-plan`): bucket|story|the KO window in % (or "show" / "cut" / "whole"). */
export function flClipPlanAttr(plan: Pick<FlClipPlan, "bucket" | "story" | "kind" | "cliffhanger">): string {
  const window = plan.bucket === "own" ? "whole" : plan.kind !== "single" ? "show" : plan.cliffhanger ? "cut" : `${Math.round(100 * FL_CLIP_KO_WINDOW.from)}-${Math.round(100 * FL_CLIP_KO_WINDOW.to)}`;
  return `${plan.bucket}|${plan.story}|${window}`;
}

/**
 * The winner a question's "[winner]" names once the run is over (the caption tracker reveals the answer at the finish): the
 * winning side's names, a bracket's champion, a boss rush's boss or the challenger who beat it; "" without a winner (a draw).
 */
export function flClipWinnerName(view: Pick<FightLeagueView, "finished" | "winnerTeam" | "doubleKo" | "fighters" | "show">): string {
  if (!view.finished || view.doubleKo) return "";
  const sh = view.show;
  if (sh.kind === "bracket" && sh.champion >= 0) return sh.entrants[sh.champion]?.row.name ?? "";
  if (view.winnerTeam < 0) return "";
  return view.fighters
    .filter((f) => f.team === view.winnerTeam)
    .map((f) => f.row.name)
    .join(" + ");
}
