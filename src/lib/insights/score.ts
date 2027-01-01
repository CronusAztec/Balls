import { defaultCaption, headPart, isOpenEnded, type Caption } from "@/lib/captions";
import { clipQuestionOf, drawsClipQuestion } from "@/lib/clipQuestion"; // --- question-gene ---
import { captionBaseFont, captionWordsOf, drain, endHoldsSec, FACTS_SLICE_STEPS, hasTopHud, payoffSecOf, scoreClip, simulateFactsSteps, type CaptionRole, type ClipPlan, type FactsRecipe, type PayoffMoment, type RunFacts, type ScoreReason } from "@/lib/bot/planner";
import { createEngineForSettings, stepPlaybackMs } from "@/lib/simulation/finder"; // --- crew --- (the payoff's moment)
import { BOT_FRAME, BOT_PLATFORMS, HOOK_SEC, PLATFORMS, RECIPES, type BotPlatform, type BotRecipe, type CountdownKind, type EndingStyle, type LengthBucket } from "@/lib/bot/playbook";
import { DEFAULT_BOT_WORLD, finderRequestOfSettings, type BotWorld } from "@/lib/bot/finderRequest";
import { actionTrackSteps, actionTrackSync } from "@/lib/bot/actionTrack"; // --- templates --- (where the run moves)
import { botRecipeById } from "@/lib/bot/templates"; // --- templates --- (a plan's recipe may be a template's)
import { settingsFromSearchParams, type SimulatorSettings } from "@/lib/settings";
import type { ClipFeatures } from "@/lib/recording/clipFeatures";
import type { SoundEvent } from "@/lib/physics/types"; // --- ring-voices --- (review fix B2)
import { recordingTextLayout } from "@/lib/recording/recorder";
import { linkParams } from "@/lib/recording/batch"; // --- insights --- (review fix) a Library clip's link, read for the hook it draws
import { SHARE_CODE_PARAM } from "@/lib/shareCode";
import { bucketOfPlannedLength, bucketOfSeconds, genesWithScore, type ClipGenes, type ClipGenesFeatures } from "./genes";

/*
 * --- insights --- A score on every clip (C6 part 2): the viral bot's 0–100 checklist score (lib/bot/planner.ts scoreClip,
 * docs/virality-playbook.md §3) for a clip scored from its settings and its run, so it gets the same score and the same
 * reasons as a planned clip: a link's or the page's setup with a seed, and an AI clip (its plan as the AI's tools left it:
 * set_clip_settings and find_simulation change what the run plays, so the plan's own facts are not the file's). scoreClip
 * itself is untouched: `planLikeFromSettings()` builds the few fields of a ClipPlan it reads (`ScorePlan`;
 * tests/insightsScore.test.ts proves it reads no other) from the settings and the facts.
 *
 * What the plan-like holds:
 *  - the captions' roles, inferred: a counter caption (it shows a live number: its [time], [n] / [total] or [pct]) is the
 *    countdown; else a caption that enters inside the hook's window (before 3 s, HOOK_SEC.max) is the hook – scoreClip
 *    grades one that enters after 0.05 s as badly timed (hookTiming), so a hook entering at 0.3 s is still a hook; else a
 *    question caption, or one that asks something, is the closing question while it is on screen at the clip's end (the
 *    bot's own enters 2 s before it and stays) and the payoff's words when it has left by then; a caption with a number
 *    token (a digit) is the countdown, and the rest the payoff's words (scoreClip reads no payoff role). A clip with no hook
 *    caption and a Top Text has that line as its hook (`hookedSettings()`): the viral bot's Top Text is its series label,
 *    the page's one-liner on top is what a viewer reads first. --- question-gene --- A clip in the house look that says a question
 *    at its top has that question as its hook, before a Top Text (lib/clipQuestion.ts clipQuestionOf). A caption that enters at or after the clip's end is never on
 *    screen: it is none of these (the payoff's words), whatever it says. The hook these roles give is the one the clip's
 *    genes describe (`drawnHookOf()`);
 *  - the plan's recipe where it has one that plays the mode, else the mode's recipe in the playbook (the first that plays
 *    it): its payoff strategy, whether the mode's own notes are the melody and the recurring cast its series uses. No recipe
 *    plays the mode: the payoff is the run's own end;
 *  - the facts: when the first impact comes, when the payoff comes and how long the clip is. The ending follows from them:
 *    a clip cut before the result has its payoff after its end, or none inside it and a question on screen at its end; a
 *    planned cliffhanger (ScoreContext.ending) with its question on screen at its end stays one with its payoff inside it
 *    (it shows the result, then asks for it: the planner's payoffCutWrong); any other clip is resolved. A payoff more than
 *    3 s after the end (SCORE_PAYOFF_REACH_SEC, as far as scoreClip grades a cut) counts as none, whatever times it: the run
 *    is followed no further, and a payoff a strategy knows without one (a pendulum's cycle) is read the same way. A payoff
 *    inside the clip comes at its end at the latest: the run's 1/60 s steps add up to a hair past a whole second, so a run
 *    that ends with the clip has its payoff at its last frame, 100 % in, never past it;
 *  - the platform the clip is for (else the one whose default bucket is the clip's), its series day and its melody, and the
 *    bucket: a plan's while the clip is the length it was planned at or its length fits it, else the bucket of the clip's
 *    length.
 * A clip that is not part of the series (series day 0) has no series label: its series item reads no Top or Bottom Text
 * (`scorePlanLike()`), so a one-off clip is never "part of a series".
 *
 * The facts come from the planner's own simulation of the seed (`simulateFacts`, here in slices so the page stays
 * responsive: `runFactsOf()`), which needs no export, and from the fast export's measurement of the file (ClipFeatures,
 * lib/recording/clipFeatures.ts): the file's real length, and its first motion or sound where the run heard no impact. The
 * export measures no payoff (nothing in its pixels says which moment it is), so a clip is scored only with a run.
 *
 * The score is the playbook's, not yet measured on the channel: advice, shown as a chip with its reasons (ScoreChip.tsx),
 * never a gate on posting. Pure but for `runFactsOf()`'s pauses (its clock times the slices, never the run).
 */

// --- insights ---

/** A hook that enters this early (s) is on screen from the start: scoreClip's own test (later inside the window it is a hook scored as badly timed). */
export const HOOK_START_SEC = 0.05;
/**
 * A caption that enters before this (s) is the hook: inside the 2–3 s the hook is on screen (HOOK_SEC.max). Strictly before:
 * the planner's own payoff line and closing question enter at 3 s at the earliest (its hook's end, 2.5 s or more, + 0.5 s).
 */
export const HOOK_WINDOW_SEC = HOOK_SEC.max;
/** The caption types that show a live number: the countdown. */
export const COUNTER_CAPTIONS = ["countdown", "wallCounter", "progress"] as const satisfies readonly Caption["type"][];
/** The countdown a counter caption shows (playbook COUNTDOWN_KINDS). */
const COUNTER_KIND: Record<(typeof COUNTER_CAPTIONS)[number], CountdownKind> = { countdown: "timer", wallCounter: "walls", progress: "percent" };
/** A number token in a caption's words: a counter's placeholder or a digit ("3 walls left"). */
const NUMBER_TOKEN = /\[(?:time|n|total|pct)\]|\p{Nd}/u;
const ASKS = /[?？¿]/;
/** How far past the clip's end scoreClip grades a payoff (s): up to 3 s after the cut, a clip "cut a little early" (payoffCutFar). Farther: none inside the clip. */
export const SCORE_PAYOFF_REACH_SEC = 3;
/** Ball Drop's rest (s, planner.ts DROP_REST_SEC): its run ends a second after its last ball landed, its payoff. */
const DROP_REST_SEC = 1;
/**
 * How far past the clip's end the run is followed (s): as far as a payoff is graded (SCORE_PAYOFF_REACH_SEC), and Ball Drop's
 * rest past that, since its payoff is known only when its run ends a second later. A payoff right after the cut is a clip cut
 * before it.
 */
export const SCORE_RUN_MARGIN_SEC = SCORE_PAYOFF_REACH_SEC + DROP_REST_SEC;
/** A caption that ends this close before the clip's end (s) is still on screen at the end (rounding). */
const END_SLACK_SEC = 1e-6;
/** Wall-clock ms `runFactsOf()` simulates before it lets the page breathe (the seed finder's frame budget). */
export const SCORE_SLICE_MS = 12;

/** The fields of a ClipPlan that scoreClip reads (and only those). */
export type ScorePlan = Pick<ClipPlan, "settings" | "recipe" | "platform" | "bucket" | "ending" | "episode" | "melodyId" | "captionRoles"> & {
  /** --- question-gene --- Whether the clip has captions of its own, which decides its end banner's hold: the question or the Top Text read as its hook is none. Absent: as `settings.captions` says. */
  captioned?: boolean;
  countdown: Pick<ClipPlan["countdown"], "kind" | "source">;
  timing: Pick<ClipPlan["timing"], "clipSec" | "firstImpactSec">;
  payoff: Pick<ClipPlan["payoff"], "atSec" | "position" | "cutGapSec">;
};
/** ScorePlan's fields, the nested ones as `parent.field` (tests/insightsScore.test.ts checks scoreClip reads these alone). */
export const SCORE_PLAN_FIELDS = ["settings", "recipe", "platform", "bucket", "ending", "episode", "melodyId", "captionRoles", "captioned", "countdown.kind", "countdown.source", "timing.clipSec", "timing.firstImpactSec", "payoff.atSec", "payoff.position", "payoff.cutGapSec"] as const;

/** What a clip did, as the score reads it (s). */
export interface ScoreFacts {
  /** When the first impact comes: the run's first sound event, else the export's first motion or sound; null: not measured. */
  firstImpactSec: number | null;
  /** When the payoff comes (after `clipSec` for a clip cut before it); null: none within the run followed. */
  payoffSec: number | null;
  /** The clip's length: the file's, else the run's own end with the page's holds, at most the clip length; null: the clip length. */
  clipSec: number | null;
}

/** What the score knows of a clip besides its settings and facts. */
export interface ScoreContext {
  /** The platform it is for (a bot plan's, a platform preset's); null: the platform whose default bucket is the clip's. */
  platform?: BotPlatform | null;
  /** The bot series' day (0 or null: not part of the series). */
  episode?: number | null;
  /** The melody it plays (the genes' `melody`): a built-in melody id, "ladder" (the mode's own notes), "none"; null: not known. */
  melody?: string | null;
  /** The plan's recipe (a RECIPES id, the genes' `recipe`): scored with it while it plays the clip's mode; null: the mode's own. */
  recipe?: string | null;
  /** The bucket the clip was planned for: kept while the clip's length fits it (genes.ts bucketKept); null: the length's own. */
  bucket?: LengthBucket | null;
  /**
   * --- insights --- (review fix) The length the clip was planned at (s, the genes' `durationSec`): at a clip length within
   * GENE_BUCKET_SLACK_SEC of it the planned bucket is kept even where the length is outside it, as the bot scores its plan
   * (lengthOut: genes.ts bucketOfPlannedLength); null: kept only while the length fits it.
   */
  bucketSec?: number | null;
  /**
   * --- insights --- (review fix) The ending the clip was planned with (the genes' `ending`): a cliffhanger with its question on
   * screen at its end stays one with its payoff inside the clip, as the planner scores that plan; null: the ending follows from
   * where the payoff falls (see the header).
   */
  ending?: EndingStyle | null;
  /** --- question-gene --- The mode's own question in the page's words, which a clip in the house look opens with (clipQuestion.ts modeQuestion). */
  question?: string;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * The roles of a clip's captions (see the header): what scoreClip reads as its hook, countdown and closing question.
 * `clipSec`: the clip's length, so a question that stays to it is on screen at the end; without one only a caption that stays
 * to the end of the run (no end of its own) is. A caption that enters at or after the clip's end is never on screen in it
 * (lib/captions.ts captionPhase: nothing of it before its start), so it is the payoff's words, a role scoreClip reads nothing
 * of: never the hook, the countdown or the closing question (an AI clip set_clip_settings cut short keeps its plan's captions).
 */
export function captionRolesOf(captions: readonly Pick<Caption, "type" | "text" | "start" | "end">[], clipSec?: number | null): CaptionRole[] {
  const atEnd = (c: Pick<Caption, "start" | "end">) => isOpenEnded(c) || (finite(clipSec) && c.end >= clipSec - END_SLACK_SEC);
  const unseen = (c: Pick<Caption, "start">) => finite(clipSec) && c.start >= clipSec - END_SLACK_SEC; // --- insights --- (review fix)
  return captions.map((c) => {
    if (unseen(c)) return "payoff";
    if ((COUNTER_CAPTIONS as readonly string[]).includes(c.type)) return "countdown";
    if (c.start < HOOK_WINDOW_SEC) return "hook";
    if (c.type === "question") return atEnd(c) ? "question" : "payoff";
    if (NUMBER_TOKEN.test(c.text)) return "countdown";
    if (ASKS.test(c.text)) return atEnd(c) ? "question" : "payoff";
    return "payoff";
  });
}

/** The playbook recipe of a mode: the first that plays it (the playbook's order: Ring Escape for Classic and Portal); null for none. */
export function scoreRecipeOf(mode: SimulatorSettings["mode"]): BotRecipe | null {
  return RECIPES.find((r) => r.modes.includes(mode)) ?? null;
}

/**
 * The recipe a clip is scored with: the plan's (`id`) while it plays the mode (the AI may have changed the mode), else the mode's own.
 * --- templates --- The plan's id may be a template's (lib/bot/templates.ts): its recipe, the wrapped one pinned to its mode.
 */
export function scoreRecipeFor(mode: SimulatorSettings["mode"], id?: string | null): BotRecipe | null {
  const own = id ? botRecipeById(id) : undefined;
  return (own && own.modes.includes(mode) ? own : undefined) ?? scoreRecipeOf(mode);
}

/**
 * The settings and caption roles scoreClip reads for a clip: its captions' inferred roles and, for a clip with no hook caption
 * and a Top Text, that line as its hook – a top caption of the Top Text's size, on screen from the start for the whole clip,
 * moved out of the series label's slot (the Top Text is drawn on top: the recorder's line). Not over an arena game's
 * scoreboard: there the Top Text covers the band and neither can be read, as scoreClip says (seriesCovered, countdownHudCovered).
 * `clipSec`: the clip's length (captionRolesOf).
 *
 * --- question-gene --- The question a clip in the house look opens with is its hook too, on screen from its first frame to its last
 * as a Top Text is, and it comes before the Top Text. The head block draws it, so no scoreboard is under it. `own` is the
 * mode's question in the page's words (clipQuestion.ts modeQuestion); without it only a typed one is known. A planned clip's hook
 * captions are that very question, unless a title typed over them took their place.
 */
export function hookedSettings(settings: SimulatorSettings, clipSec?: number | null, own = ""): { settings: SimulatorSettings; roles: CaptionRole[] } {
  let roles = captionRolesOf(settings.captions, clipSec);
  const question = clipQuestionOf(settings, own);
  if (roles.includes("hook")) {
    const replaced = question !== null && settings.loopHudTitle.trim() !== "" && roles.every((r, i) => r !== "hook" || headPart(settings.captions[i]) === "hook");
    if (!replaced) return { settings, roles };
    roles = roles.map((r) => (r === "hook" ? "payoff" : r)); // (not on screen: the title is)
  }
  const top = question ?? settings.topText.trim();
  if (!top || (question === null && hasTopHud(settings.mode))) return { settings, roles };
  const base = defaultCaption("text", { text: top });
  // the recorder's Top Text size over the captions' base size, in the frame scoreClip measures
  const size = recordingTextLayout(BOT_FRAME.width, BOT_FRAME.height, settings.textSize).fontSize / captionBaseFont(Math.min(BOT_FRAME.width, BOT_FRAME.height));
  const hook: Caption = { ...base, position: "top", start: 0, end: 0, style: { ...base.style, size } };
  return { settings: { ...settings, ...(question === null ? { topText: "" } : {}), captions: [hook, ...settings.captions] }, roles: ["hook", ...roles] };
}

// --- insights --- (review fix) the hook a clip draws: what its genes describe and a cut of it is told apart from
/**
 * The hook a clip draws, as the score reads it (`hookedSettings()`): the words of its hook captions, joined as scoreClip joins
 * them, else --- question-gene --- the question the house look opens it with (`own`: the mode's, hookedSettings), else its Top
 * Text where that line is its hook (no hook caption, no arena scoreboard under it); null for none. A bot
 * plan's is its hook (its hook captions are its lines); an AI clip's is its plan's, as the AI's tools left the plan
 * (set_clip_settings changes no caption), never the AI's own hook, which only the TikTok cut's card shows. `clipSec`: the
 * clip's length (captionRolesOf; the settings' clip length when absent). --- question-gene --- A question the clip draws whose
 * words are not known here (`own` left out) is null too: the Top Text under it is not its hook.
 */
export function drawnHookOf(settings: SimulatorSettings, clipSec?: number | null, own = ""): string | null {
  const { settings: hooked, roles } = hookedSettings(settings, finite(clipSec) && clipSec > 0 ? clipSec : settings.recordingDuration, own);
  if (drawsClipQuestion(settings) && clipQuestionOf(settings, own) === null && hooked.captions.length > settings.captions.length) return null; // --- question-gene ---
  // --- templates --- (in the order a viewer reads them: a hook at the bottom of the square is stacked upwards)
  const text = captionWordsOf(
    hooked.captions,
    hooked.captions.map((c, i) => (roles[i] === "hook" && c ? i : -1)).filter((i) => i >= 0),
  );
  return text || null;
}

/**
 * The hook a Library clip shows, which the Clip editor's cut of it is told apart from (genes.ts genesOfEditorCut): a TikTok
 * cut's is its card's, its meta's hook; a master's is the hook its settings draw, read from its link (`drawnHookOf()`: an AI
 * clip's meta hook is the AI's own, drawn on its cut's card alone, and a page clip's Top Text is its hook only without a hook
 * caption). A link this cannot read at once (a short `?c=` link: its code is decoded later) gives the meta's hook.
 */
export function shownHookOf(clip: { hook?: string | null; link?: string | null; genes?: Pick<ClipGenes, "cut"> | null } | null | undefined): string | null {
  if (!clip) return null;
  const params = clip.genes?.cut !== "tiktok" && clip.link ? linkParams(clip.link) : null;
  if (!params || params.has(SHARE_CODE_PARAM)) return clip.hook ?? null;
  return drawnHookOf(settingsFromSearchParams(params));
}

/** --- question-gene --- The hook of the Clip editor's cut of a clip: its own, and where it has none the question the clip opens with, which stays on the cut. */
export function cutHookOf(hook: string, clip: Parameters<typeof shownHookOf>[0]): string | null {
  const params = !hook.trim() && clip && clip.genes?.cut !== "tiktok" && clip.link ? linkParams(clip.link) : null;
  return params && drawsClipQuestion(settingsFromSearchParams(params)) ? shownHookOf(clip) : hook;
}
// --- end insights ---

/** The platform a clip of this bucket suits best: the one whose default bucket it is, else the first it fits. */
export function platformForBucket(bucket: LengthBucket): BotPlatform {
  return BOT_PLATFORMS.find((p) => PLATFORMS[p].defaultBucket === bucket) ?? BOT_PLATFORMS.find((p) => PLATFORMS[p].buckets.includes(bucket)) ?? BOT_PLATFORMS[0];
}

/** The platform of a render-queue clip: its meta's, else its output preset's when that is one (TikTok, Reels, Shorts). */
export function platformOf(platform: string | null | undefined, preset?: string | null): BotPlatform | null {
  const named = (BOT_PLATFORMS as readonly string[]).includes(platform ?? "") ? (platform as BotPlatform) : null;
  return named ?? ((BOT_PLATFORMS as readonly string[]).includes(preset ?? "") ? (preset as BotPlatform) : null);
}

/**
 * The plan-like scoreClip reads for a clip made from settings: the inferred caption roles, the mode's recipe, the ending
 * from where the payoff falls, the bucket of the clip's length and the context (see the header).
 */
export function planLikeFromSettings(clipSettings: SimulatorSettings, facts: ScoreFacts, context: ScoreContext = {}): ScorePlan {
  const recipe = scoreRecipeFor(clipSettings.mode, context.recipe);
  const clipSec = finite(facts.clipSec) && facts.clipSec > 0 ? facts.clipSec : clipSettings.recordingDuration;
  const bucket = (context.bucket ? bucketOfPlannedLength(context.bucket, context.bucketSec, clipSec) : bucketOfSeconds(clipSec)) ?? "short"; // --- insights --- (review fix) (the plan's length)
  // (a payoff past scoreClip's reach is none inside the clip, for every strategy: see the header)
  const payoff = finite(facts.payoffSec) && facts.payoffSec >= 0 && facts.payoffSec - clipSec <= SCORE_PAYOFF_REACH_SEC ? facts.payoffSec : null;
  const { settings, roles } = hookedSettings(clipSettings, clipSec, context.question);
  // cut before the result: the payoff after the clip's end, or none inside it and the clip ends on a question (the bot's never-escapes cut)
  const asks = roles.some((r, i) => r === "question" && settings.captions[i]);
  // --- insights --- (review fix) a planned cliffhanger asking at its end with its payoff inside the clip: the result, then the question
  const cut = payoff !== null ? payoff > clipSec + 1e-9 || (context.ending === "cliffhanger" && asks) : asks;
  // --- insights --- (review fix) a payoff inside the clip comes at its last frame at the latest (the steps' sum runs a hair past it)
  const at = payoff === null ? null : cut ? payoff : Math.min(payoff, clipSec);
  const counter = settings.captions[roles.indexOf("countdown")];
  const counterKind = counter && (COUNTER_CAPTIONS as readonly string[]).includes(counter.type) ? COUNTER_KIND[counter.type as (typeof COUNTER_CAPTIONS)[number]] : null;
  const melody = context.melody && context.melody !== "none" ? context.melody : null;
  return {
    settings,
    recipe: recipe?.id ?? "",
    platform: context.platform ?? platformForBucket(bucket),
    bucket,
    ending: cut ? "cliffhanger" : "resolved",
    episode: finite(context.episode) ? context.episode : 0,
    melodyId: melody, // ("ladder" counts as a melody, as a recipe whose mode plays its own notes does)
    captionRoles: roles,
    captioned: clipSettings.captions.length > 0, // --- question-gene --- (not the hook hookedSettings() adds: the canvas holds the end banner)
    countdown: { kind: counterKind ?? recipe?.countdown.kind ?? "timer", source: counter ? "caption" : "hud" },
    timing: { clipSec, firstImpactSec: finite(facts.firstImpactSec) && facts.firstImpactSec >= 0 ? facts.firstImpactSec : null },
    payoff: at === null ? { atSec: null, position: null, cutGapSec: null } : { atSec: at, position: at / clipSec, cutGapSec: cut ? at - clipSec : null },
  };
}

/** When scoreClip looks at where the hook sits (s): its box at 0.1 s (planner.ts captionBoxAt). */
export const HOOK_LOOK_SEC = 0.1;

/**
 * scoreClip's verdict on a plan-like (it reads only ScorePlan's fields), with two items read as the clip shows them:
 *  - a clip that is not part of the series (series day 0) has no series label: its series item is scoreClip's on the same
 *    plan-like without its Top and Bottom Text, so its line on screen never makes it "part of a series" (a line over an
 *    arena game's scoreboard still covers it: that verdict stands);
 *  - a hook that enters after scoreClip's look at 0.1 s (HOOK_LOOK_SEC) is not on screen there, which scoreClip would read as
 *    a hook outside the safe zone: its hook item is scoreClip's with that hook on screen from 0.1 s, so where it sits is
 *    measured and its late start still costs it the timing (it never enters by 0.05 s: hookTiming at best).
 * scoreClip itself is untouched; the total is the items' sum.
 */
export function scorePlanLike(plan: ScorePlan): { score: number; reasons: ScoreReason[] } {
  const scored = scoreClip(plan as unknown as ClipPlan);
  const itemOf = (id: string, like: ScorePlan) => scoreClip(like as unknown as ClipPlan).reasons.find((r) => r.id === id);
  let reasons = scored.reasons;
  const swap = (id: string, reason: ScoreReason | undefined) => {
    if (reason) reasons = reasons.map((r) => (r.id === id ? reason : r));
  };
  const own = scored.reasons.find((r) => r.id === "series");
  if (plan.episode < 1 && own && own.key !== "seriesCovered") swap("series", itemOf("series", { ...plan, settings: { ...plan.settings, topText: "", bottomText: "" } }));
  const late = plan.captionRoles.map((r, i) => r === "hook" && plan.settings.captions[i] && plan.settings.captions[i].start > HOOK_LOOK_SEC);
  if (late.some(Boolean)) swap("hook", itemOf("hook", { ...plan, settings: { ...plan.settings, captions: plan.settings.captions.map((c, i) => (late[i] ? { ...c, start: HOOK_LOOK_SEC } : c)) } }));
  return reasons === scored.reasons ? scored : { score: reasons.reduce((sum, r) => sum + r.points, 0), reasons };
}

/** The playbook's score of a clip made from settings: scoreClip on `planLikeFromSettings()`. */
export function scoreOfSettings(settings: SimulatorSettings, facts: ScoreFacts, context: ScoreContext = {}): { score: number; reasons: ScoreReason[] } {
  return scorePlanLike(planLikeFromSettings(settings, facts, context));
}

/** The facts of a run the planner simulated (simulateFacts): its first impact, its payoff by the recipe's strategy, its length. */
export function factsOfRun(settings: SimulatorSettings, run: RunFacts, recipe: Pick<BotRecipe, "strategy">): ScoreFacts {
  const ownEnd = run.finishSec >= 0 ? run.finishSec + endHoldsSec(settings) : Infinity;
  return { firstImpactSec: run.firstImpactSec >= 0 ? run.firstImpactSec : null, payoffSec: payoffSecOf(recipe, settings, run), clipSec: Math.min(settings.recordingDuration, ownEnd) };
}

/** What the fast export measured that the score reads: the file's length and its first motion or sound (the earlier). */
export function factsOfExport(features: Pick<ClipFeatures | ClipGenesFeatures, "firstMotionSec" | "firstSoundSec"> | null | undefined, durationSec: number | null | undefined): Pick<ScoreFacts, "firstImpactSec" | "clipSec"> {
  const firsts = [features?.firstMotionSec, features?.firstSoundSec].filter((v): v is number => finite(v) && v >= 0);
  return { firstImpactSec: firsts.length ? Math.min(...firsts) : null, clipSec: finite(durationSec) && durationSec > 0 ? durationSec : null };
}

/** The run's facts with the export's: the file's length over the run's estimate, the run's first impact over the export's first motion. */
export function mergeFacts(run: ScoreFacts, measured: Pick<ScoreFacts, "firstImpactSec" | "clipSec"> | null): ScoreFacts {
  return { firstImpactSec: run.firstImpactSec ?? measured?.firstImpactSec ?? null, payoffSec: run.payoffSec, clipSec: measured?.clipSec ?? run.clipSec };
}

/**
 * The strategy the score times a clip's payoff with: its recipe's (the plan's while it plays the mode), else the run's own end.
 * --- templates --- With a template's `outcome` strategy, its bound outcome too (lib/bot/outcomeStrategy.ts): the run's moment of it.
 */
const strategyOf = (mode: SimulatorSettings["mode"], recipe?: string | null): FactsRecipe => {
  const own = scoreRecipeFor(mode, recipe);
  return own?.strategy === "outcome" && own.outcome ? { strategy: own.strategy, outcome: own.outcome } : { strategy: own?.strategy ?? "finish" };
};

/** The planner's simulation of a clip's seed (the finder's request for the settings in `world`), followed SCORE_RUN_MARGIN_SEC past its length. */
function runSteps(settings: SimulatorSettings, seed: number, world: BotWorld | null | undefined, clipSec?: number | null, recipe?: string | null) {
  const horizon = (finite(clipSec) && clipSec > 0 ? Math.max(clipSec, settings.recordingDuration) : settings.recordingDuration) + SCORE_RUN_MARGIN_SEC;
  const request = finderRequestOfSettings(settings, world ?? DEFAULT_BOT_WORLD, horizon);
  return simulateFactsSteps(request, seed, strategyOf(settings.mode, recipe), horizon);
}

/** The facts of a clip's run, in one go (tests, the CLI); `recipe`: the plan's, as in RunFactsOptions. */
export function runFactsSync(settings: SimulatorSettings, seed: number, world?: BotWorld | null, recipe?: string | null): ScoreFacts {
  const steps = runSteps(settings, seed, world, undefined, recipe);
  for (;;) {
    const next = steps.next();
    if (next.done) return factsOfRun(settings, next.value, strategyOf(settings.mode, recipe));
  }
}

// --- crew ---
/**
 * The run itself (the planner's RunFacts: the winner, the first escape, the finish – what the score's facts leave out), in one
 * go: the run runFactsSync() reads, followed past `clipSec` when given (the file's length). The crew's rules and dossier read it
 * (lib/crew/clip.ts). With `payoffSec` (the clip's payoff) it carries the payoff's moment too (payoffMomentSync: RunFacts.moment),
 * and --- templates --- with `clipSec` where the run moves over the clip (lib/bot/actionTrack.ts: RunFacts.action, the crew's
 * Simple score's textOverAction).
 */
export function runSync(settings: SimulatorSettings, seed: number, world?: BotWorld | null, recipe?: string | null, clipSec?: number | null, payoffSec?: number | null): RunFacts {
  const run = drain(runSteps(settings, seed, world, clipSec, recipe));
  const withMoment = finite(payoffSec) && payoffSec >= 0 ? { ...run, moment: payoffMomentSync(settings, seed, world, payoffSec, clipSec) } : run;
  return finite(clipSec) && clipSec > 0 ? { ...withMoment, action: actionTrackSync(settings, seed, world, clipSec) } : withMoment; // --- templates ---
}

/** The payoff's moment: from this long before the payoff (s)… */
export const MOMENT_BEFORE_SEC = 0.25;
/** …to this long after it (s): a beat to land in, and the second a viewer takes to see it. */
export const MOMENT_AFTER_SEC = 0.5;
/** The motion is sampled this often (s of the clip): a quarter second, as the export's own motion samples. */
const MOTION_STEP_SEC = 0.25;
/**
 * --- crew --- (the studio's second review round, 21) Balls at most this share of the run's median motion are still: the crew's
 * gate G2 reads a payoff (and a clip's end) still at it (lib/crew/clarity.ts CLARITY.stillShareMax).
 */
export const STILL_MOTION_SHARE = 0.25;
/** --- crew --- (review round 2, 20) The accented events kept outside the payoff's moment, the largest first: PayoffMoment.accents. */
export const MOMENT_ACCENTS_MAX = 24;

/**
 * The run around its payoff second (PayoffMoment): the seed played again from the start, in the finder's engine and in the
 * world the page plays it in, to MOMENT_AFTER_SEC past the payoff. It counts the sound events from MOMENT_BEFORE_SEC before the
 * payoff to MOMENT_AFTER_SEC after it – their notes (a chord's each), the most in one, whether the mode accents one (Pendulum
 * Wave's full chord) – and samples the balls every MOTION_STEP_SEC: their mean speed (each ball's way since the sample before,
 * by its id) in the window, and the median of the samples before it from the first second on. The sound the export plays is
 * these very events (the tone generator voices them), so this reads what the clip plays at its payoff, deterministically,
 * before any render; a mode with no balls has no motion (null). The crew's gate G2 reads it (lib/crew/clarity.ts).
 *
 * --- crew --- (the studio's second review round, 20 and 21) It also counts the sound events of the run's windows of the same
 * length before the payoff, from the first second on (their median: soundsMedian – how much a moment of this run usually
 * plays), and, with `clipSec` (the clip's end, past the moment), follows the run to it: the accented events outside the moment
 * (accents: where else the mode plays its chord and flash) and the quiet stretch the clip ends on (quietTailSec: no sound, the
 * balls at most STILL_MOTION_SHARE of their median) – --- crew --- (studio2 review round 2, 12) and the silent one, whatever moves
 * (silentTailSec: no sound from the payoff or its last sound to the clip's end).
 *
 * --- crew --- (studio round 1, 11) And what the run played before the moment at its most: the busiest of those windows (soundsMax)
 * and the largest chord (chordBefore), so the crew's gate G2 can tell a beat's payoff that stands out from one more bar of the same.
 */
export function payoffMomentSync(settings: SimulatorSettings, seed: number, world: BotWorld | null | undefined, payoffSec: number, clipSec?: number | null): PayoffMoment {
  return drain(payoffMomentSteps(settings, seed, world, payoffSec, clipSec));
}

/**
 * --- bot-templates --- payoffMomentSync() as a generator: the same run and the same moment, with a pause (it yields the playback
 * ms so far) every FACTS_SLICE_STEPS steps, so the page follows it in slices (runOf with `payoffSec`: the Bot section's clarity
 * lines). The pauses never change the run.
 */
export function* payoffMomentSteps(settings: SimulatorSettings, seed: number, world: BotWorld | null | undefined, payoffSec: number, clipSec?: number | null): Generator<number, PayoffMoment> {
  const from = payoffSec - MOMENT_BEFORE_SEC;
  const to = payoffSec + MOMENT_AFTER_SEC;
  const clipEnd = finite(clipSec) && clipSec > 0 ? clipSec : null; // --- crew --- (review round 2, 20 and 21)
  const until = Math.max(to, clipEnd ?? 0);
  const request = finderRequestOfSettings(settings, world ?? DEFAULT_BOT_WORLD, until + 1);
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  const step = 1000 / 60;
  let elapsed = 0;
  let sounds = 0;
  let notes = 0;
  let chordMax = 0;
  let accent = false;
  let last: { sec: number; at: Map<number, { x: number; y: number }> } | null = null;
  const before: number[] = [];
  const inside: number[] = [];
  let anyBalls = false;
  // --- crew --- (review round 2, 20 and 21) the windows before the moment, the accents outside it, the clip's end
  const windowSec = MOMENT_BEFORE_SEC + MOMENT_AFTER_SEC;
  const windows: number[] = [];
  const accents: [number, number][] = [];
  let chordBefore = 0; // --- crew --- (studio round 1, 11) the largest chord before the moment
  let lastSoundSec = -1;
  const after: { sec: number; speed: number }[] = [];
  let stepsRun = 0; // --- bot-templates ---
  while (elapsed / 1000 < until - 1e-9) {
    engine.update(step, 0);
    elapsed += stepPlaybackMs(engine, step);
    const sec = elapsed / 1000;
    const events = contactSounds(engine.consumeSoundEvents()); // --- ring-voices --- (review fix B2)
    const inMoment = sec >= from - 1e-9 && sec <= to + 1e-9;
    if (inMoment) {
      for (const e of events) {
        const n = e.chord && e.chord.length > 0 ? e.chord.length : 1;
        sounds++;
        notes += n;
        chordMax = Math.max(chordMax, n);
        if (e.accent) accent = true;
      }
    } else if (sec <= until + 1e-9) {
      if (sec >= 1 - 1e-9 && sec < from - 1e-9) {
        const w = Math.floor((sec - 1) / windowSec + 1e-9);
        if ((w + 1) * windowSec + 1 <= from + 1e-9) {
          while (windows.length <= w) windows.push(0);
          windows[w] += events.length;
        }
      }
      for (const e of events) if (e.accent) accents.push([Math.round(sec * 100) / 100, e.chord && e.chord.length > 0 ? e.chord.length : 1]);
      if (sec < from - 1e-9) for (const e of events) chordBefore = Math.max(chordBefore, e.chord && e.chord.length > 0 ? e.chord.length : 1); // --- crew --- (studio round 1, 11)
    }
    if (events.length > 0 && (clipEnd === null || sec <= clipEnd + 1e-9)) lastSoundSec = sec;
    if (!last || sec - last.sec >= MOTION_STEP_SEC - 1e-9 || engine.isSimulationFinished()) {
      const at = new Map<number, { x: number; y: number }>();
      for (const b of engine.getBalls()) at.set(b.id, { x: b.x, y: b.y });
      if (at.size > 0) anyBalls = true;
      if (last && sec > last.sec) {
        let sum = 0;
        let count = 0;
        for (const [id, p] of at) {
          const q = last.at.get(id);
          if (!q) continue;
          sum += Math.hypot(p.x - q.x, p.y - q.y);
          count++;
        }
        const speed = count > 0 ? sum / count / (sec - last.sec) : 0;
        if (sec > from - 1e-9 && last.sec < to + 1e-9) inside.push(speed);
        else if (sec < from && last.sec >= 1 - 1e-9) before.push(speed);
        if (last.sec >= payoffSec - 1e-9 && clipEnd !== null && sec <= clipEnd + 1e-9) after.push({ sec, speed }); // --- crew --- (the clip's end, after its payoff)
      }
      last = { sec, at };
    }
    if (engine.isSimulationFinished()) break;
    if (++stepsRun % FACTS_SLICE_STEPS === 0) yield elapsed; // --- bot-templates --- (a pause between whole steps: the run is the same)
  }
  const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const median = (xs: readonly number[]) => {
    if (!xs.length) return null;
    const sorted = [...xs].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
  const motionMedian = anyBalls ? median(before) : null;
  // --- crew --- (review round 2, 21) the clip's quiet end: from its last sound, or the payoff, while every sample is still
  let quietTailSec: number | null = null;
  if (clipEnd !== null && clipEnd > payoffSec) {
    let stillFrom = clipEnd;
    if (motionMedian === null || motionMedian <= 0) stillFrom = payoffSec;
    else for (let i = after.length - 1; i >= 0 && after[i].speed <= STILL_MOTION_SHARE * motionMedian + 1e-9; i--) stillFrom = Math.max(payoffSec, after[i].sec - MOTION_STEP_SEC);
    // (a run that ended before the clip's end stands still from its end on)
    if (engine.isSimulationFinished() && elapsed / 1000 < clipEnd) stillFrom = Math.min(stillFrom, Math.max(payoffSec, elapsed / 1000));
    quietTailSec = Math.round(Math.max(0, clipEnd - Math.max(stillFrom, lastSoundSec, payoffSec)) * 100) / 100;
  }
  // --- crew --- (studio2 review round 2, 12) the clip's silent end, whatever moves: from its last sound, or the payoff
  const silentTailSec = clipEnd !== null && clipEnd > payoffSec ? Math.round(Math.max(0, clipEnd - Math.max(lastSoundSec, payoffSec)) * 100) / 100 : null;
  const largest = [...accents].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, MOMENT_ACCENTS_MAX).sort((a, b) => a[0] - b[0]);
  return {
    atSec: Math.round(payoffSec * 1000) / 1000,
    sounds,
    notes,
    chordMax,
    accent,
    motion: anyBalls ? r2(mean(inside) ?? 0) : null,
    motionMedian: r2(motionMedian),
    soundsMedian: windows.length ? median(windows) : null,
    // --- crew --- (studio round 1, 11) the busiest window before the moment and the largest chord before it: what the run played
    soundsMax: windows.length ? Math.max(...windows) : null,
    chordBefore,
    accents: largest,
    ...(quietTailSec !== null ? { quietTailSec } : {}),
    ...(silentTailSec !== null ? { silentTailSec } : {}), // --- crew --- (studio2 review round 2, 12)
  };
}

// --- ring-voices --- (review fix B2)
/**
 * A step's sound events without a mode's extra voices (`SoundEvent.ringVoice` "extra": Accumulation's freeze, Shatter's
 * collapse), which have no bounce or break behind them: the moment counts what the run's contacts play, as it did before those
 * voices were heard, so the crew's measured moments (tests/fixtures/crew, which a recorded eval answers) stay what they were.
 * The same array when there is none (no allocation on the common step).
 */
function contactSounds(events: SoundEvent[]): SoundEvent[] {
  for (const e of events) if (e.ringVoice === "extra") return events.filter((x) => x.ringVoice !== "extra");
  return events;
}
// --- end ring-voices ---

/**
 * The run of a clip's seed in slices, as runFactsOf() follows it (the same pauses); null when `signal` aborts it. With `clipSec`,
 * --- templates --- where the run moves over the clip too (RunFacts.action), as runSync() reads it. --- bot-templates --- With
 * `payoffSec`, the payoff's moment too (RunFacts.moment): the very run runSync() gives for the same arguments, in slices.
 */
export async function runOf(settings: SimulatorSettings, seed: number, options: RunFactsOptions = {}): Promise<RunFacts | null> {
  const now = options.now ?? clock;
  const pause = options.pause ?? breathe;
  let mark = now();
  // (each generator drained in slices: the same pauses, and an abort between any two)
  async function drained<T>(steps: Generator<unknown, T>): Promise<T | null> {
    for (;;) {
      if (options.signal?.aborted) return null;
      const next = steps.next();
      if (next.done) return next.value;
      if (now() - mark >= SCORE_SLICE_MS) {
        await pause();
        mark = now();
      }
    }
  }
  const facts = await drained(runSteps(settings, seed, options.world, options.clipSec, options.recipe));
  if (!facts) return null;
  // --- bot-templates --- the payoff's moment, as runSync() reads it (RunFacts.moment)
  const payoffSec = options.payoffSec;
  let run: RunFacts = facts;
  if (finite(payoffSec) && payoffSec >= 0) {
    const moment = await drained(payoffMomentSteps(settings, seed, options.world, payoffSec, options.clipSec));
    if (!moment) return null;
    run = { ...run, moment };
  }
  if (!(finite(options.clipSec) && options.clipSec > 0)) return run;
  // --- templates --- where the run moves over the clip, as runSync() reads it (RunFacts.action)
  const action = await drained(actionTrackSteps(settings, seed, options.world, options.clipSec));
  return action ? { ...run, action } : null;
}
// --- end crew ---

export interface RunFactsOptions {
  /** The world the page simulates in (its canvas in CSS px), so the run is the one the export played; 800 × 600 without one. */
  world?: BotWorld | null;
  /** The clip's length (the file's): the run is followed past it. */
  clipSec?: number | null;
  /** The plan's recipe (ScoreContext.recipe): the payoff is timed by its strategy while it plays the mode. */
  recipe?: string | null;
  /** --- bot-templates --- The clip's payoff (s): runOf() reads its moment too (RunFacts.moment), as runSync() does. */
  payoffSec?: number | null;
  /** Stops the run when it reads true (an AbortSignal, or the queue's own cancel). */
  signal?: { readonly aborted: boolean };
  /** The clock that times the slices and the pause between them (injectable for tests). */
  now?: () => number;
  pause?: () => Promise<void>;
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * The facts of a clip's run, in slices: whole steps for SCORE_SLICE_MS, then a pause, so a heavy run never freezes the page
 * (the slices never change the run). Null when `signal` aborts it.
 */
export async function runFactsOf(settings: SimulatorSettings, seed: number, options: RunFactsOptions = {}): Promise<ScoreFacts | null> {
  const now = options.now ?? clock;
  const pause = options.pause ?? breathe;
  const steps = runSteps(settings, seed, options.world, options.clipSec, options.recipe);
  let mark = now();
  for (;;) {
    if (options.signal?.aborted) return null;
    const next = steps.next();
    if (next.done) return factsOfRun(settings, next.value, strategyOf(settings.mode, options.recipe));
    if (now() - mark >= SCORE_SLICE_MS) {
      await pause();
      mark = now();
    }
  }
}

/**
 * The clips scored here from their run when they are saved: a link's, the page's setup's and an AI clip (the AI's tools change
 * what its run plays after the plan was scored), and a bot plan's that carries no score (a job journalled before 1.6.0, or the
 * re-render of a TikTok cut, the whole clip again: a cut keeps no score, genes.ts genesOfCut). A bot plan's with its score
 * keeps it: the planner's run is the one rendered.
 */
export function scoresFromSettings(genes: ClipGenes | null | undefined): genes is ClipGenes {
  return !!genes && (genes.source === "link" || genes.source === "seed" || genes.source === "ai" || (genes.source === "plan" && genes.planScore === null));
}

export interface SavedClipScore {
  settings: SimulatorSettings;
  seed: number;
  /** The page's world (DesktopPageHooks.getWorld()). */
  world: BotWorld | null;
  /** The file's length and what the fast export measured of it (FastRenderResult.features). */
  durationSec: number | null;
  features: ClipFeatures | null | undefined;
  platform: BotPlatform | null;
  /** The melody the page played the clip with when the genes know none (DesktopPageHooks.currentMelody: a built-in id, or null). */
  melody?: string | null;
  /** --- question-gene --- The mode's own question in the page's words (DesktopPageHooks.modeQuestion). */
  question?: string;
  signal?: { readonly aborted: boolean };
  now?: () => number;
  pause?: () => Promise<void>;
}

/**
 * The genes of a saved clip scored from its run (scoresFromSettings), with the playbook's score: the run of its seed in the
 * page's world, the file's length and first motion, the platform and melody it was made for and, for a planned clip (an AI
 * clip, an old bot plan job), its plan's recipe, series day, bucket and ending – that bucket the one its genes have for the
 * file (genes.ts genesOfSavedFile: kept at the planned length, or while the file's length fits it), and its ending the run's
 * (an AI clip's new run may resolve where the plan was cut, or not; a cliffhanger asking at its end stays one). Anything
 * else, an aborted run or a failure: the genes as they were (a score can never fail a save).
 */
export async function scoreSavedClip(genes: ClipGenes, clip: SavedClipScore): Promise<ClipGenes> {
  if (!scoresFromSettings(genes)) return genes;
  try {
    const planned = genes.source === "ai" || genes.source === "plan";
    const run = await runFactsOf(clip.settings, clip.seed, { world: clip.world, clipSec: clip.durationSec, recipe: genes.recipe, signal: clip.signal, now: clip.now, pause: clip.pause });
    if (!run) return genes;
    const facts = mergeFacts(run, factsOfExport(clip.features ?? genes.features, clip.durationSec));
    const melody = genes.melody ?? (typeof clip.melody === "string" && clip.melody ? clip.melody : null);
    // (--- insights --- (review fix) the bucket the genes have for this length, and the ending they were planned with)
    const like = planLikeFromSettings(clip.settings, facts, { platform: clip.platform, episode: genes.episode, melody, recipe: genes.recipe, bucket: planned ? genes.bucket : null, bucketSec: planned ? genes.durationSec : null, ending: planned ? genes.ending : null, question: clip.question });
    return genesWithScore({ ...genes, melody, ...(planned ? { bucket: like.bucket, ending: like.ending } : {}) }, scorePlanLike(like));
  } catch {
    return genes;
  }
}

// --- crew ---
/** A saved clip's genes as scoreSavedClip() gives them, with the run they were scored from and the facts the score read. */
export interface SavedClipFacts {
  genes: ClipGenes;
  /** The run of its seed in the page's world (null: aborted, or a failure). */
  run: RunFacts | null;
  /** The run's facts with the export's (mergeFacts), null without a run. */
  facts: ScoreFacts | null;
}

/**
 * scoreSavedClip() that keeps what it measured: the genes it gives (the same record), the run of the clip's seed and the facts
 * the score read – for the crew's after-save look (lib/crew/clip.ts crewClipOfSaved), which needs the run's winner, escapes and
 * finish. Unlike scoreSavedClip(), the seed is run for every clip, a bot plan's that keeps its own score too (its genes are
 * then returned as they were). Anything else, an aborted run or a failure: the genes as they were, no run and no facts.
 */
export async function scoreSavedClipWithFacts(genes: ClipGenes, clip: SavedClipScore): Promise<SavedClipFacts> {
  try {
    const run = await runOf(clip.settings, clip.seed, { world: clip.world, clipSec: clip.durationSec, recipe: genes.recipe, signal: clip.signal, now: clip.now, pause: clip.pause });
    if (!run) return { genes, run: null, facts: null };
    const facts = mergeFacts(factsOfRun(clip.settings, run, strategyOf(clip.settings.mode, genes.recipe)), factsOfExport(clip.features ?? genes.features, clip.durationSec));
    if (!scoresFromSettings(genes)) return { genes, run, facts };
    const planned = genes.source === "ai" || genes.source === "plan";
    const melody = genes.melody ?? (typeof clip.melody === "string" && clip.melody ? clip.melody : null);
    const like = planLikeFromSettings(clip.settings, facts, { platform: clip.platform, episode: genes.episode, melody, recipe: genes.recipe, bucket: planned ? genes.bucket : null, bucketSec: planned ? genes.durationSec : null, ending: planned ? genes.ending : null, question: clip.question });
    return { genes: genesWithScore({ ...genes, melody, ...(planned ? { bucket: like.bucket, ending: like.ending } : {}) }, scorePlanLike(like)), run, facts };
  } catch {
    return { genes, run: null, facts: null };
  }
}
// --- end crew ---

// --- end insights ---
