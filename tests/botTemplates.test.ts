import { describe, expect, it, vi } from "vitest";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { MAX_CAPTIONS, sanitizeCaption, type Caption } from "@/lib/captions";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { sameSettings } from "@/lib/recording/batch";
import { RANGES, defaultSettings, presetToSettings, type SimulatorSettings } from "@/lib/settings";
import { startSettings } from "@/lib/studioLooks"; // --- pace-as-look --- (round two A3a: the page's pace is its start look)
import type { BotCopy, BotLocale } from "@/lib/bot/copy";
import { BOT_DEFAULT_FAMILIES, BOT_PLATFORMS, BUCKET_SECONDS, CLIFF_GAP_SEC, HASHTAG_COUNT /* --- tone-sweep --- */, LENGTH_BUCKETS, PAYOFF_BAND, PAYOFF_STRATEGIES, PLATFORMS, RECIPES, recipeById, type BotPlatform, type RecipeContext } from "@/lib/bot/playbook";
import {
  ACTION_GAIN_SEC,
  BOT_PLAN_VERSION,
  bannerCoverSec,
  actionCoverSec,
  bottomEdgeFree,
  captionMessagesOf,
  captionsAtEdge,
  captionWordsOf,
  clipTiming,
  drain,
  evenCaptionLines,
  hashString,
  inReadingOrder,
  MARK_MODES,
  matchupEpisode,
  payoffSecOf,
  PAYOFF_WORDS_LEAD_SEC,
  simplePayoffHalf,
  placeSimpleTexts,
  planClip,
  planDay,
  planTemplate,
  rerollClipSteps,
  seededRandom,
  simulateFacts,
  splitCaptionLines,
  stakeCoverSec, // --- templates --- (studio2 review round 2, 16)
  type ClipPlan,
} from "@/lib/bot/planner";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { clipPacingDefaults } from "@/lib/clipPacing"; // --- finales-in-clip --- (review fix)
import { ACTION_GRID, ACTION_STEP_SEC, BANNER_MODES, STAKE_MODES, actionCellsOf, actionTrackSync, actionUnder, isActionTrack, modeBannersDrawn, stakeUnder, type ActionTrack } from "@/lib/bot/actionTrack";
import { SERIES_ROSTER } from "@/lib/bot/playbook";
import { parseBotState } from "@/lib/bot/store";
import {
  BINDINGS,
  MODE_TEMPLATES,
  SIMPLE_LOOK,
  SIMPLE_TEXT,
  TEMPLATE_FORMATS,
  TEMPLATE_FORMAT_IDS,
  allTemplates,
  botRecipeById,
  readyTemplates,
  askHookText,
  CHORD_WORDS,
  simpleHookText,
  simplePayoffText,
  stakeNumbersOf,
  templateById,
  templateClaimOf, // --- templates --- (step 2's acceptance run) a binding's own claim
  LAB_GAMES, // --- templates --- (step 2's acceptance run) the Mode Lab games, held to the catalog
  templateRecipeById,
  EXPERIMENTAL,
  OUTCOME_FLAG_SETTINGS,
  outcomeFlagHolds,
  ownSettingsOf,
  plannedRecipe,
  strategyCanPlan,
  variantBinding,
  brickSettleSec, // --- templates --- (studio2 review round 2, 7)
  BR_SETTLE_PAST_SEC,
  BALL_FILLS_ARENA_MODES, // --- templates --- (studio2 review round 2, 13)
  simpleLookPatch,
  type OutcomeFlag,
} from "@/lib/bot/templates";
import { AT_END_BUCKETS, AT_END_SEC, CS_STALL_SEC, FILL_OUTCOMES, LC_LEAD_MIN, OUTCOME_MOMENTS, OWN_RUN_MODE_MOMENTS, OWN_RUN_MOMENTS, atEndRecordingSec, bucketPayoffSec, colourSortStallSec, landClaimLeadAt, outcomeRunOf, outcomeStrategyPlans, payoffWindow, strategyOutcome } from "@/lib/bot/outcomeStrategy";
import { CS_HOLD_SEC } from "@/lib/physics/modes/colourSort"; // --- templates --- (studio2 review round 2, 6)
import { LEAD_IN_SEC } from "@/lib/physics/modes/runner"; // --- runner-drums --- (the square's lead-in before its first landing)
import { outcomeContextOfSettings } from "@/lib/simulation/outcomeContext";
import { availableOutcomes } from "@/lib/simulation/outcomes";
import { createEngineForSettings, simulateOutcomeRun, stepPlaybackMs } from "@/lib/simulation/finder";
import { runFactsSync, runSync, scoreRecipeFor } from "@/lib/insights/score";
import { CLAIMS, CLAIM_OF_RECIPE, claimSeen, crewClipOfPlan, payoffHoldSec, payoffUndone } from "@/lib/crew/clip";
import { makesSenseOf } from "@/lib/crew/evidence"; // --- templates --- (step 2's acceptance run) the viewer's read against a binding's own claim
import { CLARITY, beatStandsOut, beatWashPerSec, clarityOf, counterCutReading, hookPushedOverAction } from "@/lib/crew/clarity";
import { HUD_FLAGS, MODE_END_BANNERS, endBannersIn, hudsOn } from "@/lib/crew/hudFlags";
import { intentView, screenView } from "@/lib/crew/dossier";
import { STUDIO_RENDER_WORLD, studioTemplates } from "@/lib/agentKit/studioKit"; // --- templates --- (studio round 1, 1)
import { BLUEPRINT_CATALOG_IDS, catalogBlueprint } from "@/lib/blueprint/catalog"; // --- templates --- (AI studio step 6)
import { END_HOLD_SEC as LAB_END_HOLD_SEC } from "@/lib/physics/modes/blueprint";
import { OWN_HOOK_FIELD, OWN_PAYOFF_FIELD, copyString, parseHashtags } from "@/lib/bot/copy"; // (--- words-from-clip --- copyString, parseHashtags)
import { defaultSongRingFields, resolveSongRingFields } from "@/lib/physics/modes/songRing"; // --- song-ring ---
import { defaultSandPlateFields, resolveSandPlateFields } from "@/lib/physics/modes/sandPlate"; // --- sand-plate ---
import RECORDED_COPY_LINES from "./fixtures/plannerRecordedCopy.json"; // --- plain-planned-words ---
import { crowding, drawnHookText, endBannersShown, overlaysOf, SIMPLE_TRAIL_THICKNESS, textOverActionSec, wordCount } from "@/lib/crew/simplicity";

/*
 * --- templates --- The viral templates (lib/bot/templates.ts) and the Simple look: every mode bound once to one of the ten
 * formats, the 16 proven bindings (15 ready: the square race's one variant is hidden; --- templates --- AI studio step 5: Ball Drop's
 * plays on the beat, its rain looped), the trial bindings AI studio steps 3 to 5 readied with their own settings (TRIAL_READY) and
 * the rest hidden, the adapter the planner plans like a recipe, the template-aware recipe lookups (scoreClip, the re-roll, the Insights
 * score), the bot's own look byte-identical to before, and the Simple look measured – one text at a time, Simple 80 or more,
 * the checklist's look item kept, the run untouched.
 */

// Planning simulates physics seed by seed: a busy machine can take many times the usual couple of seconds per test.
vi.setConfig({ testTimeout: 60_000 });
/**
 * A turn of the event loop between long synchronous plans: vitest runs one synchronous test after another without one, and a
 * minute without it times its worker's RPC out ("Timeout calling onTaskUpdate").
 */
const breathe = () => new Promise<void>((resolve) => setImmediate(resolve));

const COPY: Record<BotLocale, BotCopy> = { en: en.ViralBot as BotCopy, pl: pl.ViralBot as BotCopy, es: es.ViralBot as BotCopy };
const copy = COPY.en;
const SITE = "https://example.test";

/** The 16 modes a playbook recipe plays: the proven bindings. */
const PROVEN: readonly ModeId[] = ["classic", "accumulation", "portal", "glass", "powerLayers", "grow", "multiply", "multipliers", "race", "ctf", "battle", "stringBattle", "fightLeague", "pendulum", "polyrhythm", "drop"];
/**
 * --- templates --- (review round 2, 14 and 21) The proven bindings that plan: all but the square race, whose one variant is
 * hidden (--- templates --- AI studio step 5: and Ball Drop's, hidden in review round 2 for its fading run, plays its rain looped).
 * --- templates --- (studio round 1, 11) Ball Drop's is hidden again: its looped rain's last 1.5 s, its payoff, play what every moment
 * before them did (the beat format's payoff stands out from the run: G2).
 */
const READY_MODES: readonly ModeId[] = PROVEN.filter((m) => m !== "race" && m !== "drop" /* --- templates --- (studio round 1, 11) */);
/**
 * --- templates --- (AI studio step 4) The trial bindings group B readied with their own settings, measured and watched as group A's:
 * the conveyor (its last ball out), the Maze (its first one out), Territory and Land Claim (cut before their verdict), Bullseye (its
 * first bullseye), Bouncing Shapes (its first shape at zero) and Paddle Keep-Up (its GAME OVER). Merge Ring stays experimental: its
 * own question under the ring for the whole run (watched in the render).
 */
// (--- templates --- studio2 review round 2, 17: Bouncing Shapes hidden after a review, its payoff a faded shape: EXPERIMENTAL.box)
const GROUP_B_READY: readonly ModeId[] = ["conveyor", "maze", "territory", "landClaim", "bullseye"];
/**
 * --- templates --- (AI studio step 4b) The two step 3 hid for what they draw of their own, ready since a setting switches it off
 * (`journeyHud`, `sgHud`: HUD flags the Simple look turns off): the Journey (its door marked HOME) and Spiral Glass (GLASS CLEARED),
 * measured and watched as the groups' were.
 */
const OVERLAY_READY: readonly ModeId[] = ["journey", "spiralGlass"];
/**
 * --- templates --- (AI studio step 5) The trial bindings group C readied with their own settings, measured and watched as the
 * groups' before: line up (Chord Stars' close, Focus Shot's convergence, Spinning Hoops' beads all up, Bouncing Orbs in phase,
 * Colour Sort's sort, the chaos fan's split) and on the beat (Beat Machines' phrase, Collision Playground and the Wave Tank to the
 * clip's end). Beat Runner stays experimental, its first note 1.5 s in (G1), and Beat Drop and the Sound Vortex, which plan but draw
 * a HUD or a title of their own under the hook (watched in the render). --- templates --- (studio round 1, 11) Beat Machines and the
 * Wave Tank left the ready ones: nothing stands out at their payoff (G2); Collision Playground stays, timed by its anti-collision drop.
 */
const GROUP_C_READY: readonly ModeId[] = ["starChords", "ellipseFoci", "hoops", "orbGrid", "colourSort", "doublePendulum", "collide"];
/**
 * --- templates --- (AI studio step 6) The trial bindings group D readied, measured and watched as the groups' before: the Drawing
 * Machine (Earth and Venus's five-petal flower, revealed) and Mode Lab (one variant per catalog game bp-check calls playable, each
 * timed by its finish rule). Lines and Circle Illusion stay experimental: no picture to guess in their runs (watched), and the white
 * spaces' hidden picture ends its run as it is revealed (G2).
 */
const GROUP_D_READY: readonly ModeId[] = ["drawingMachine", "blueprint"];
/**
 * --- templates --- (AI studio step 3) The trial bindings readied with their own settings (group A): each planned on 4 plan seeds
 * on every platform it is offered on, 3 or more passing every gate at Simple 80+ and Playbook 75+, in en, pl and es (the tests
 * below plan them with the rest of the ready templates), and watched in a render of each. Paint stays experimental, its run ending
 * at its fill, and so do Spiral Glass, whose own question over the spiral a hook would stack on, and the Journey, whose own banners,
 * mini-map and clock crowd the screen (both watched in the render). --- templates --- (studio round 1, 10) Perfect Fit left the ready
 * ones: its box is full for its 0.15 s flash only before it bursts (G2, the payoff's state held). --- finales-in-clip --- (B6) the box
 * is held 0.85 s now and G2 passes; the template stays out until a review watches its renders again.
 */
/**
 * --- song-ring --- Song Ring, bound when the mode was added: on the beat, its own notes the music, timed by its final chord
 * (END_HOLD_MS before its run's end), its count of the notes lit the countdown. Measured as the groups above: 12 of 12 plans pass
 * every gate in en, pl and es, and 12 of 12 on plan seeds 5-8 in the studio's world (docs/virality-playbook.md §5).
 */
const SONG_RING_READY: readonly ModeId[] = ["songRing"];
/**
 * --- sand-plate --- Sand Plate, bound when the mode was added: a reveal with its own hook, timed by its full chord on the last,
 * finest figure (the run's fixed length less the finale's hold). Measured as the groups above: 36 of 36 plans (plan seeds 1-4, the
 * three platforms, en, pl and es) pass every gate, Simple 89, Playbook 75 to 77 (docs/virality-playbook.md §5); measured again
 * after the C3 review (eight notes of 2 s): 36 of 36, Simple 88, Playbook 80 to 82.
 */
const SAND_PLATE_READY: readonly ModeId[] = ["sandPlate"];
const TRIAL_READY: readonly ModeId[] = ["shatter", "colorMatch", "target", "brickRebuild", ...GROUP_B_READY, ...OVERLAY_READY, ...GROUP_C_READY, ...GROUP_D_READY, ...SONG_RING_READY, ...SAND_PLATE_READY];
/** --- templates --- (AI studio step 3) The variants without a recipe of proven bindings: Classic's one ring (ring-at), Grow's fill that ends the run (fills-by). */
const OWN_VARIANTS = ["get-out-classic-ring", "fill-grow-fills"];
/**
 * The variants of ready bindings that are hidden, and why (they fail a gate on every plan): the square race's 3-2-1-GO opens the
 * gate at 1.8 s (G1, the first impact within 1 s). (--- templates --- AI studio step 5: Ball Drop's, hidden in review round 2 for
 * its run fading out, plays its rain looped on the beat; step 6: the boss rush's, whose hook was over the 7 words of G5, draws its
 * format's own hook; --- templates --- studio round 1, 11: Ball Drop's again, its looped rain's end no payoff that stands out.)
 */
const HIDDEN_VARIANTS = ["fill-grow-fills", "on-the-beat-drop", "who-wins-race"];
/**
 * --- templates --- (review round 2, 21) Ball Drop's recipe in the Simple look, as the studio may still plan it: its run fades out
 * (its template plays the rain looped since AI studio step 5), and the Simple look's placement and line breaks are the look's,
 * whoever planned the clip.
 */
const dropPlan = (seed: number, options: Partial<Parameters<typeof planClip>[3]> = {}) => planClip(recipeById("drop-symphony")!, seed, "reels", { copy, look: "simple", ...options });
/** --- templates --- (review round 2, 21) Ball Drop's recipe as its template played it until AI studio step 5: timed by its last note, no words. */
const lastNoteDrop = () => ({ ...recipeById("drop-symphony")!, strategy: "lastNote" as const, payoffWords: false as const });

/** Every numeric setting that has a range is inside it and on its step (as tests/bot.test.ts checks the recipes). */
function rangeViolations(s: SimulatorSettings): string[] {
  const bad: string[] = [];
  for (const [key, range] of Object.entries(RANGES) as [string, { min: number; max: number; step: number }][]) {
    const value = (s as unknown as Record<string, unknown>)[key];
    if (typeof value !== "number") continue;
    const steps = (value - range.min) / range.step;
    if (!(value >= range.min - 1e-9 && value <= range.max + 1e-9) || Math.abs(steps - Math.round(steps)) > 1e-6) bad.push(`${key}=${value}`);
  }
  return bad;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
const reason = (plan: ClipPlan, id: string) => plan.reasons.find((r) => r.id === id)!;
const ready = readyTemplates("all");
/**
 * --- templates --- (AI studio step 6) The ready templates whose plans take seconds each – Glass Hatchery's shell, up to 121 balls and
 * 120 tiles a run, about 6 s a plan with the seed search –, sampled where every ready template is planned with the seed search on
 * every platform: one platform a seed, rotating, in group D's tests (measured on the full grid, in en, pl and es:
 * docs/virality-playbook.md §5).
 */
const SAMPLED = ["lab-game-blueprint"];
/** The platforms a template's buckets fit. */
const platformsOf = (id: string): BotPlatform[] => {
  const r = templateRecipeById(id)!;
  return BOT_PLATFORMS.filter((p) => !r.buckets || r.buckets.some((b) => PLATFORMS[p].buckets.includes(b)));
};

/** The settings the Simple look may change: its look fields, the theme's, the HUD flags and the texts it draws. */
const LOOK_KEYS = new Set<string>([...Object.keys(SIMPLE_LOOK).filter((k) => k !== "background"), "backgroundType", "backgroundColors", "particleStyle", ...HUD_FLAGS.map((h) => h.key), "topText", "bottomText", "captions"]);

describe("the bindings", () => {
  it("binds every mode once to one of the ten formats; the ids are kebab-case, unique and never a recipe's", () => {
    expect(Object.keys(MODE_TEMPLATES).sort()).toEqual([...MODE_IDS].sort());
    expect(BINDINGS.map((b) => b.mode)).toEqual([...MODE_IDS]);
    for (const b of BINDINGS) {
      expect(MODE_TEMPLATES[b.mode].mode).toBe(b.mode);
      expect(TEMPLATE_FORMAT_IDS).toContain(b.format);
      expect(b.variants.length).toBeGreaterThanOrEqual(1);
    }
    const ids = allTemplates().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(RECIPES.map((r) => r.id)).not.toContain(id);
      expect(recipeById(id)).toBeUndefined();
    }
    const perFormat = Object.fromEntries(TEMPLATE_FORMAT_IDS.map((f) => [f, BINDINGS.filter((b) => b.format === f).length]));
    // (--- song-ring --- Song Ring is the on-the-beat format's eighth binding)
    // (--- sand-plate --- Sand Plate is the reveal format's fourth binding)
    expect(perFormat).toEqual({ getOut: 7, smash: 4, fill: 3, count: 4, whoWins: 8, aim: 3, lineUp: 8, onTheBeat: 8, reveal: 4, labGame: 1 });
    for (const f of TEMPLATE_FORMAT_IDS) {
      expect(TEMPLATE_FORMATS[f].id).toBe(f);
      expect(CLAIMS).toContain(TEMPLATE_FORMATS[f].claim);
    }
    expect(new Set(TEMPLATE_FORMAT_IDS.map((f) => TEMPLATE_FORMATS[f].claim)).size).toBe(TEMPLATE_FORMAT_IDS.length);
  });

  it("readies the proven bindings that have a variant to plan, each variant wrapping a recipe of its mode or playing its own way, and the trial bindings that passed their planning; the rest are declared and hidden", () => {
    const proven = BINDINGS.filter((b) => b.tier === "proven").map((b) => b.mode);
    expect([...proven].sort()).toEqual([...PROVEN].sort());
    // (a binding is ready only while one of its variants plans: the square race's one variant is hidden, so its binding is not)
    expect(BINDINGS.filter((b) => b.ready).map((b) => b.mode).sort()).toEqual([...READY_MODES, ...TRIAL_READY].sort());
    for (const b of BINDINGS) {
      const plans = b.variants.some((v) => !v.hidden && (v.recipe !== null || strategyCanPlan(variantBinding(b, v))));
      expect([b.mode, b.ready], b.mode).toEqual([b.mode, b.tier === "proven" ? plans : b.tier === "trial" && plans]);
    }
    // the proven ones are exactly the modes the playbook's recipes play
    expect([...new Set(RECIPES.flatMap((r) => r.modes))].sort()).toEqual([...PROVEN].sort());
    for (const b of BINDINGS) {
      for (const v of b.variants) {
        if (b.tier === "proven" && v.recipe !== null) {
          const recipe = recipeById(v.recipe);
          expect(recipe, v.id).toBeDefined();
          expect(recipe!.modes, v.id).toContain(b.mode);
          // the crew's claim of the recipe is the format's
          expect(CLAIM_OF_RECIPE[recipe!.id], v.id).toBe(TEMPLATE_FORMATS[b.format].claim);
        } else if (b.tier === "proven") {
          // --- templates --- (AI studio step 3) a variant without a recipe plays its own way: its strategy and outcome over its binding
          expect([v.id, OWN_VARIANTS.includes(v.id), v.own !== undefined, strategyCanPlan(variantBinding(b, v))]).toEqual([v.id, true, true, true]);
          expect(templateRecipeById(v.id) !== undefined, v.id).toBe(!v.hidden);
        } else {
          expect(v.recipe, v.id).toBeNull();
          // (--- templates --- AI studio step 6: a trial binding's variant may be hidden with its reason, Colour Conquest's)
          expect(templateRecipeById(v.id) !== undefined, v.id).toBe(b.ready && !v.hidden);
        }
      }
    }
    expect(allTemplates().filter((t) => t.binding.tier === "proven" && !t.ready).map((t) => t.id)).toEqual(HIDDEN_VARIANTS);
    expect(allTemplates().filter((t) => t.ready).length).toBe(ready.length);
    // (--- song-ring --- 33 bindings without a recipe with Song Ring's, 32 before; the 14 not ready are the same 14)
    // (--- sand-plate --- 34 with Sand Plate's)
    expect(BINDINGS.filter((b) => b.tier !== "proven")).toHaveLength(34);
    expect(BINDINGS.filter((b) => b.tier === "trial").map((b) => b.mode).sort()).toEqual([...TRIAL_READY].sort());
    // (--- templates --- AI studio step 5: the square race the one proven binding not ready, Ball Drop's ready on the beat; studio round
    // 1, 11: Ball Drop's not ready again, its one variant hidden)
    expect(BINDINGS.filter((b) => !b.ready)).toHaveLength(36 - TRIAL_READY.length);
  });

  it("hides a variant whose plans fail a gate on every seed, with its reason: the square race's count-in fails G1 on every plan", () => {
    const race = templateById("who-wins-race")!;
    expect([race.binding.tier, race.binding.ready, race.ready]).toEqual(["proven", false, false]);
    expect(race.binding.variants.find((v) => v.id === race.id)!.hidden).toMatch(/3-2-1-GO.*G1/);
    expect(templateRecipeById(race.id)).toBeUndefined();
    expect(readyTemplates("all").map((t) => t.id)).not.toContain(race.id);
    expect(() => planTemplate(race.id, 1, "reels", { copy, search: false })).toThrow(/ready template/);
    // the reason still holds: the race's own plans in the Simple look fail G1 (when they no longer do, it may be shown again)
    for (const seed of [1, 2, 3, 4]) {
      const plan = planClip(recipeById("square-race")!, seed, "reels", { copy, episode: 3, index: seed, look: "simple" });
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec);
      expect(clarityOf(crewClipOfPlan(plan, { run })).gates.filter((g) => !g.ok).map((g) => g.id), `square-race/${seed}`).toContain("G1");
    }
  });

  // --- templates --- (review round 2, 21) the studio's plans of Ball Drop ended on a faint tick, then 1.7-3.6 s of silence; (AI studio
  // step 5) its template plays the rain looped, so the beat format's payoff, the clip's end, lands on a full board; (studio round 1,
  // 11) a board as full as every moment before it: nothing stands out there, so its template is hidden again
  it("hides Ball Drop's template, its rain looped to the clip's end: its last 1.5 s play what the whole rain did, and its recipe's run fades out to a lone faint tick, then silence", { timeout: 120_000 }, () => {
    const drop = templateById("on-the-beat-drop")!;
    expect([drop.binding.tier, drop.binding.ready, drop.ready, drop.binding.strategy, drop.binding.tune]).toEqual(["proven", false, false, "atEnd", { dropLoop: true }]);
    expect(drop.binding.variants.find((v) => v.id === drop.id)!.hidden).toMatch(/one more stretch of rain.*stand out \(G2\)/);
    expect(templateRecipeById(drop.id)).toBeUndefined();
    const r = plannedRecipe(drop)!;
    expect([r.wraps, r.strategy, r.endings, r.buckets, r.payoffWords]).toEqual(["drop-symphony", "atEnd", ["resolved"], ["short", "standard"], false]);
    // the recipe's draw, the rain looped over it and the clip's length from the payoff target (the bot's own Drop Symphony keeps its own)
    const ctx: RecipeContext = { rng: seededRandom(3), bucket: "short", ending: "resolved", payoffTarget: 12.75, roster: SERIES_ROSTER, planSeed: 3 };
    const own = recipeById("drop-symphony")!.settings({ ...ctx, rng: seededRandom(3) });
    expect(r.settings(ctx)).toEqual({ ...own, dropLoop: true, recordingDuration: atEndRecordingSec(12.75), mode: "drop" });
    expect(own.dropLoop).toBe(false);
    for (const seed of [1, 2]) {
      const plan = planClip(r, seed, "reels", { copy, look: "simple", template: drop.id, episode: 3, index: seed });
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const g2 = clarityOf(crewClipOfPlan(plan, { run })).gates.find((g) => g.id === "G2")!;
      // heard at its payoff, the clip's last 1.5 s: many notes, no quiet end – and no more of them than its busiest moment before,
      // one at a time, no accent: the reason it is hidden (when a plan's end stands out, it may be shown again)
      expect([seed, plan.ending, plan.settings.dropLoop, plan.payoff.atSec]).toEqual([seed, "resolved", true, plan.timing.recordingDuration - AT_END_SEC]);
      expect([seed, run.moment!.sounds >= 3, (run.moment!.quietTailSec ?? 0) < 0.5, run.moment!.chordMax, run.moment!.accent]).toEqual([seed, true, true, 1, false]);
      expect([seed, g2.problems]).toEqual([seed, ["payoffLandsPlain"]]);
    }
    // the beat format's ready templates are Collision Playground's, timed by its drop (group C below), and – --- song-ring --- – Song
    // Ring's, timed by its final chord
    expect(readyTemplates("all").filter((t) => t.format.id === "onTheBeat").map((t) => t.id)).toEqual(["on-the-beat-collide", "on-the-beat-song-ring"]);
    // the reason it was hidden still holds for its recipe's run: timed by its last note, every plan fails G2 – a lone note fewer than
    // the run's usual moment over a board at rest, and the clip ends on silence
    for (const seed of [1, 2, 3, 4]) {
      const plan = planClip(lastNoteDrop(), seed, "reels", { copy, episode: 3, index: seed, look: "simple", ending: "resolved" });
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const g2 = clarityOf(crewClipOfPlan(plan, { run })).gates.find((g) => g.id === "G2")!;
      expect([seed, g2.ok, g2.problems.includes("payoffLandsStill")]).toEqual([seed, false, true]);
    }
  });

  it("narrows a variant to the buckets its seed search finds the payoff in: Gerald's Portal escape plans the standard length, on Shorts too", () => {
    const gerald = templateById("get-out-portal-gerald")!;
    expect(gerald.buckets).toEqual(["standard"]);
    expect(templateRecipeById(gerald.id)!.buckets).toEqual(["standard"]);
    // the binding's other variant keeps the binding's buckets
    expect(templateRecipeById("get-out-portal")!.buckets).toEqual(["short", "standard"]);
    expect(platformsOf(gerald.id)).toEqual([...BOT_PLATFORMS]);
    for (const platform of BOT_PLATFORMS) {
      for (const bucket of ["auto", "short", "standard"] as const) expect(planTemplate(gerald.id, 1, platform, { copy, search: false, bucket }).bucket, `${platform}/${bucket}`).toBe("standard");
    }
  });

  it("never binds a looping mode to 'finish', and keeps only a HUD that shows the countdown", () => {
    for (const mode of ["brickRebuild", "colourSort", "collide", "waveTank", "lines", "drawingMachine", "illusion"] as const) expect(MODE_TEMPLATES[mode].strategy, mode).not.toBe("finish");
    // --- templates --- (AI studio step 4) the conveyor and Merge Ring do not loop (the plan said so; the code does not): their runs
    // end, ALL OUT! 1.5 s after the last ball is out, FINAL FORM 2 s after the final form (or OVERFLOW), so "finish" fires there
    for (const mode of ["conveyor", "mergeRing"] as const) {
      expect([mode, MODE_TEMPLATES[mode].strategy]).toEqual([mode, "finish"]);
      expect([mode, simulateFacts(finderRequestOfSettings(defaultSettings(mode), undefined, 90), 1, { strategy: "finish" }, 90).finishSec > 0]).toEqual([mode, true]);
    }
    for (const b of BINDINGS) {
      if (b.strategy === "outcome") expect(b.outcome, b.mode).toBeDefined();
      if (b.keepHud === null) continue;
      const flag = HUD_FLAGS.find((h) => h.key === b.keepHud);
      expect(flag?.counts, b.mode).toBe(true);
      expect(flag!.modes === "any" || flag!.modes.includes(b.mode), b.mode).toBe(true);
    }
  });

  it("offers the battle family only when it is asked for, as the daily bot does", () => {
    expect(readyTemplates().every((t) => BOT_DEFAULT_FAMILIES.includes(t.family!))).toBe(true);
    expect(readyTemplates().some((t) => t.mode === "fightLeague")).toBe(false);
    expect(readyTemplates("battle").map((t) => t.mode)).toEqual(expect.arrayContaining(["ctf", "battle", "stringBattle", "fightLeague"]));
    // (the square race's one template is hidden, so its binding is not ready: its count-in fails G1 on every plan)
    expect(readyTemplates("battle").map((t) => t.mode)).not.toContain("race");
    expect(readyTemplates("battle").every((t) => t.family === "battle")).toBe(true);
    expect(readyTemplates("all")).toHaveLength(readyTemplates("default").length + readyTemplates("battle").length);
  });
});

describe("the adapter", () => {
  it("plans valid settings for many seeds: inside RANGES, canonical, its mode, its buckets and endings, in the Simple look", () => {
    for (const t of ready) {
      const recipe = templateRecipeById(t.id)!;
      for (const bucket of LENGTH_BUCKETS) {
        for (const ending of ["resolved", "cliffhanger"] as const) {
          for (let seed = 1; seed <= 4; seed++) {
            const plan = planTemplate(t.id, seed * 7919 + bucket.length, "reels", { copy, bucket, ending, search: false });
            const s = plan.settings;
            const where = `${t.id}/${bucket}/${ending}/${seed}`;
            expect(rangeViolations(s), where).toEqual([]);
            expect(s.mode, where).toBe(t.mode);
            expect(plan.mode, where).toBe(t.mode);
            expect(sameSettings(presetToSettings(s), s), where).toBe(true);
            expect(s.captions.length).toBeLessThanOrEqual(MAX_CAPTIONS);
            for (const c of s.captions) expect(sanitizeCaption(c), where).toEqual(c);
            expect(plan.captionRoles).toHaveLength(s.captions.length);
            expect(plan.recipe, where).toBe(t.id);
            expect(plan.template, where).toBe(t.id);
            expect(plan.look, where).toBe("simple");
            if (recipe.buckets) expect(recipe.buckets, where).toContain(plan.bucket);
            expect(recipe.endings ?? ["resolved", "cliffhanger"], where).toContain(plan.ending);
            expect(TEMPLATE_FORMATS[t.binding.format].endings, where).toContain(plan.ending);
          }
        }
      }
    }
  });

  it("is planned from its id, the same for the same inputs, and refuses a hidden or unknown template", () => {
    const a = planTemplate("get-out-classic", 5, "reels", { copy, maxSeeds: 6, siteUrl: SITE });
    const b = planTemplate("get-out-classic", 5, "reels", { copy, maxSeeds: 6, siteUrl: SITE });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(planTemplate("get-out-classic", 6, "reels", { copy, maxSeeds: 6, siteUrl: SITE }))).not.toBe(JSON.stringify(a));
    // (--- templates --- AI studio step 6: the boss rush draws its format's hook and plans; Colour Conquest's game is hidden)
    expect(() => planTemplate("lab-game-blueprint-conquer", 1, "reels", { copy, search: false })).toThrow();
    expect(() => planTemplate("fill-paint", 1, "reels", { copy, search: false })).toThrow(); // (--- templates --- AI studio step 3: Target is offered now)
    expect(() => planTemplate("ring-escape", 1, "reels", { copy, search: false })).toThrow();
    // the bot's own look on request
    const bot = planTemplate("get-out-classic", 5, "reels", { copy, search: false, look: "bot" });
    expect(bot.look).toBeUndefined();
    expect(bot.template).toBe("get-out-classic");
    expect(bot.settings.topText).not.toBe("");
  });

  it("resolves the template's id back wherever a plan's recipe is looked up: scoreClip, scoreRecipeFor, the re-roll", () => {
    for (const t of ready) {
      const recipe = templateRecipeById(t.id)!;
      expect(botRecipeById(t.id)).toBe(recipe);
      // (--- templates --- AI studio step 3: a template without a recipe wraps none and speaks with its format's words)
      expect(recipe.wraps).toBe(t.recipe ? t.recipe.id : undefined);
      expect(recipe.modes).toEqual([t.mode]);
      expect(recipe.copyKey).toBe(t.recipe ? t.recipe.copyKey : t.format.copyKey);
      expect(scoreRecipeFor(t.mode, t.id)).toBe(recipe);
      // another mode than the template's: the mode's own playbook recipe, as for a recipe id
      const other = t.mode === "classic" ? "drop" : "classic";
      expect(scoreRecipeFor(other, t.id)).toBe(scoreRecipeFor(other, null));
    }
    // music-first: the mode's own notes are the melody (no MIDI melody), and the sound item counts it
    const wave = planTemplate("line-up-pendulum", 3, "reels", { copy, search: false });
    expect(wave.melodyId).toBeNull();
    expect(reason(wave, "sound").key).toBe("soundOk");
    expect(reason(wave, "sound").points).toBeGreaterThanOrEqual(8);
    // the character: Gerald's name keeps the series' cast
    const glass = planTemplate("get-out-glass", 3, "reels", { copy, search: false });
    expect(glass.settings.ballName).toBe("Gerald");
    expect(reason(glass, "series").points).toBe(6); // the episode and the cast; no label on the clip in the Simple look
    // the re-roll: the same template, look, mode and place, a new plan seed
    const plan = planTemplate("get-out-classic-gerald", 9, "tiktok", { copy, maxSeeds: 6, episode: 4, index: 2 });
    const again = drain(rerollClipSteps(plan, { copy, maxSeeds: 6 }));
    expect(again.template).toBe(plan.template);
    expect(again.recipe).toBe(plan.recipe);
    expect(again.look).toBe("simple");
    expect(again.mode).toBe("classic");
    expect(again.planSeed).not.toBe(plan.planSeed);
    expect([again.episode, again.index, again.platform, again.ending]).toEqual([plan.episode, plan.index, plan.platform, plan.ending]);
    // a recipe's plan re-rolls in the bot look, as before
    const ring = planClip(recipeById("ring-escape")!, 9, "reels", { copy, search: false });
    const ringAgain = drain(rerollClipSteps(ring, { copy, search: false }));
    expect(ringAgain.look).toBeUndefined();
    expect(ringAgain.template).toBeUndefined();
  });

  it("counts a fight template's matchup by the days of the recipe it wraps", () => {
    const duel = recipeById("fight-duel")!;
    const template = templateRecipeById("who-wins-fight-league")!;
    for (const planSeed of [11, 222, 3333]) {
      const key = duel.matchup!(planSeed).key;
      expect(template.matchup!(planSeed).key).toBe(key);
      for (const episode of [1, 9, 30]) expect(matchupEpisode(template, key, episode)).toBe(matchupEpisode(duel, key, episode));
    }
  });

  it("keeps the plan version at 1: a stored template plan and a stored older one both load", () => {
    expect(BOT_PLAN_VERSION).toBe(1);
    const template = planTemplate("count-multiply", 2, "reels", { copy, search: false });
    const old = planClip(recipeById("clone-per-pass")!, 2, "reels", { copy, search: false });
    const state = parseBotState(JSON.parse(JSON.stringify({ options: {}, plan: { date: "2026-10-28", platform: "reels", kind: "custom", clips: [template, old] } })));
    expect(state.plan?.clips).toHaveLength(2);
    expect(state.plan!.clips[0].template).toBe("count-multiply");
    expect(state.plan!.clips[0].look).toBe("simple");
    expect("template" in state.plan!.clips[1]).toBe(false);
    expect("look" in state.plan!.clips[1]).toBe(false);
  });

  it("gives the crew the template and its format's claim", () => {
    for (const t of ready.slice(0, 6)) {
      const plan = planTemplate(t.id, 1, "reels", { copy, search: false });
      const clip = crewClipOfPlan(plan);
      expect(clip.template).toBe(t.id);
      expect(clip.recipe).toBe(t.id);
      expect(clip.claim).toBe(TEMPLATE_FORMATS[t.binding.format].claim);
      // the hook's author plays the clip's mode (G4)
      expect(clarityOf(clip).gates.find((g) => g.id === "G4")!.problems).not.toContain("wordsMatchPictureHookElsewhere");
    }
  });

  // --- templates --- (step 2's acceptance run) the planner reads the Mode Lab games from its own table, not from the catalog, which
  // only Mode Lab's own files import (tests/blueprintSchema.test.ts, isolation and purity): the table is the catalog's, game for game
  it("holds the Mode Lab games to the catalog: every game, in its order, with its series, one variant each", () => {
    expect(LAB_GAMES.map((g) => g.id)).toEqual([...BLUEPRINT_CATALOG_IDS]);
    for (const g of LAB_GAMES) expect([g.id, g.family]).toEqual([g.id, catalogBlueprint(g.id).meta.family]);
    expect(MODE_TEMPLATES.blueprint.variants.map((v) => v.own?.patch?.blPreset)).toEqual([...BLUEPRINT_CATALOG_IDS]);
  });

  // --- templates --- (step 2's acceptance run) a binding's own claim: the conveyor's hook ("7 balls. Will they all get out?"), its
  // ALL OUT! banner and its own post say out under the count format, so the cold viewer's honest "out" read as a misread and the
  // clip was dropped after its render (the acceptance run's count-conveyor studio)
  it("gives the crew a binding's own claim where its hook and payoff promise another than its format's: the conveyor's out", () => {
    expect(BINDINGS.filter((b) => b.claim).map((b) => [b.mode, b.format, b.claim])).toEqual([["conveyor", "count", "out"]]);
    for (const t of ready) expect([t.id, templateClaimOf(t.id)]).toEqual([t.id, t.id === "count-conveyor" ? "out" : t.format.claim]);
    const plan = planTemplate("count-conveyor", 1, "reels", { copy, episode: 1, index: 1, world: STUDIO_RENDER_WORLD });
    const clip = crewClipOfPlan(plan, { run: runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec) });
    expect(clip.claim).toBe("out");
    expect([claimSeen(clip), clarityOf(clip).pass]).toEqual([true, true]);
    expect([makesSenseOf("out", clip.claim), makesSenseOf("count", clip.claim)]).toEqual(["yes", "no"]);
    expect(intentView(clip).text).toMatch(/^clip\.claim: out$/m);
    expect(studioTemplates({ family: "all" }, copy).templates.find((x) => x.id === "count-conveyor")?.claim).toBe("out");
  }, 60_000);
});

/**
 * The bot look's plans as they were before the templates (a digest of each plan's JSON, planner.ts hashString), on fixtures of
 * every recipe: no search (en, reels, day 4, clip 2; pl, TikTok, day 9, a cliffhanger), a short search and a whole day.
 */
const BOT_DIGESTS: readonly (readonly [string, number, number])[] = [
  ["ring-escape", 2928545730, 3508333869],
  ["pip-escape", 3045835546, 3288528801],
  ["grow-fill", 2861649630, 4149103819],
  ["clone-per-pass", 357437564, 3673670190],
  ["multipliers-board", 548241521, 606634611],
  ["power-layers", 4141176622, 643044147],
  ["pendulum-wave", 3496796328, 2513376003],
  ["polyrhythm", 2825778873, 904885007],
  ["drop-symphony", 1321345401, 1949178032],
  ["glass-smash", 2497111475, 1931926176], // --- words-from-clip --- (round five S1.3) its post carries no rhythm tags: see the test after this one
  ["string-battle", 1277820912, 4028239604],
  ["territory", 2718466655, 3666361527],
  ["battle-royale", 1330852376, 1619894476],
  ["square-race", 2082586849, 1701544269],
  ["maze-race", 2359458233, 2583651853],
  ["fight-duel", 1315369546, 1789989685],
  ["fight-upset", 3073230687, 3826132087],
  ["fight-bracket", 3278532894, 1168343280],
  ["fight-boss", 2037265902, 2935628658],
];
const BOT_SEARCH_DIGESTS: readonly (readonly [string, number])[] = [
  ["ring-escape", 145578475],
  ["drop-symphony", 958429264],
  ["power-layers", 3662482808],
  ["square-race", 2188407354],
];
const BOT_DAY_DIGEST = 4171265516;
/**
 * --- words-from-clip --- (round five S1.3) Glass Smash's recorded row, as cc1fd72 pinned it: the recipe has dropped the rhythm
 * series' tags since (playbook.ts `tagFamily: null`: a pane of glass breaking is no #polyrhythm), so its row above holds the plan
 * as it is now. Planned without that field on the recorded copy, the recipe still gives the recorded plan, byte for byte.
 */
const GLASS_WITH_SERIES_TAGS = [3393907217, 512740862] as const;

// --- plain-planned-words --- (round five, M2.1) The digests were recorded on the copy as it read then, its emoji included:
// the clips they digest are planned on that copy, its changed lines put back from tests/fixtures/plannerRecordedCopy.json, so a
// digest still proves the planner plans byte for byte as before. The test after them plans the same clips on the copy as it
// is and holds them to the same clip in plain words.
// --- tone-sweep --- (round five M1.1, merged into this one recorded copy) The tone sweep rewrote two more lines the digests
// read: the post's common hashtags and its posting-time line (`toneSweep` in the fixture). The copy is held to the recorded
// one in two steps, each by its own test: the recorded copy with only the tone sweep's lines put back is the plain words'
// copy (BEFORE_SWEEP_COPY: the plain-words test, against the digests' plans), and the copy as it is differs from that one
// in the post's hashtags, caption and note alone (the tone-sweep test).
// --- sourced-guide --- The note's line on replies joined the tone sweep's when it stopped naming a first hour (a week, as Instagram's
// FAQ says): put back the same way, so the digests stand as they were recorded.
// --- plain-sentences --- (1.24.1) So did its line on a resolved ending, and the fixture holds the descriptions and the post question that
// lost their spaced dash: the plain-words test lists those word for word (DESCRIPTIONS, QUESTIONS).
const TONE_SWEEP_LINES: readonly string[] = (RECORDED_COPY_LINES as unknown as { toneSweep: string[] }).toneSweep;
/** The copy as it is with the recorded lines put back: all of them (the copy the digests were recorded on), or those named. */
function recordedCopy(locale: "en" | "pl", only?: readonly string[]): BotCopy {
  const out = structuredClone(COPY[locale]) as Record<string, unknown>;
  for (const [key, text] of Object.entries((RECORDED_COPY_LINES as unknown as Record<string, Record<string, string>>)[locale])) {
    if (only && !only.includes(key)) continue;
    const path = key.split(".");
    let node = out;
    for (const part of path.slice(0, -1)) node = node[part] as Record<string, unknown>;
    node[path[path.length - 1]] = text;
  }
  return out;
}
const RECORDED_COPY = { en: recordedCopy("en"), pl: recordedCopy("pl") };
const BEFORE_SWEEP_COPY = { en: recordedCopy("en", TONE_SWEEP_LINES), pl: recordedCopy("pl", TONE_SWEEP_LINES) }; // --- tone-sweep ---
// --- end plain-planned-words ---

describe("the bot's own look", () => {
  /**
   * --- templates --- (AI studio step 4b) Every settings object carries the two overlay switches since that step (`journeyHud`,
   * `sgHud`: true, the overlay shown), so a plan's JSON is the one recorded with those two keys added and nothing else: the digest
   * is of the plan without them – the recorded numbers unchanged –, and every plan below is checked to carry both as true.
   */
  // --- colour-match-segments --- (and Color Match's segment count, a setting since: the mode's own twelve in every recipe's plan – no recipe plans Color Match)
  // --- song-ring --- And Song Ring's six fields since its mode was added (`srSong` … `srLive`, at their defaults in every other mode's
  // settings): the digest is of the plan without them too, and every plan below is checked to carry them at those defaults.
  // --- shatter-demolition --- (and Shatter's hits and segments, settings since: the mode's own one hit and 18 segments in every recipe's plan – no recipe plans Shatter)
  // --- sand-plate --- and Sand Plate's five fields since its mode was added, likewise
  // --- shatter-even-bricks --- (and Shatter's even bricks, a setting since: the mode's own off in every recipe's plan)
  // --- multiply-race --- (merge check) and the ten fields the modes have gained since, at the defaults every mode's settings carry:
  // Multiply's race off (clone-per-pass plays the mode's own), the Beat Machine's tune "ode", Glass's leading camera off (glass-smash
  // plays without it), the Illusion's staged build off and Collide's pour (none) and beat off, and (--- string-art --- --- paint-full ---
  // --- portal-options ---) Lines' strings to finish (0: endless), Paint's guide to the gaps off and Portal's own three pairs of four
  // jumps – no recipe plans the Beat Machine, the Illusion, Collide, Lines, Paint or Portal
  // --- aimed-launch --- (round two A10a) and Accumulation's aimed first launch, a setting since: off, the link base, in every plan
  // (--- steady-verdict --- round two A10b: and String Circle's steady verdict, the same)
  // --- plate-redesign --- and the question at the top of the clip, a setting since: off, the link base, in every plan
  // --- heavy-rules --- and Fight League's rules, a setting since: classic, today's play, in every plan
  const OVERLAY_DEFAULTS: Readonly<Record<string, unknown>> = { journeyHud: true, sgHud: true, colorMatchSegments: 12, shatterHits: 1, shatterSegments: 18, shatterEvenBricks: false, ...defaultSongRingFields(), ...defaultSandPlateFields(), mzFirstOut: false, pdGoal: 0 /* --- finales-in-clip --- */, multiplyRace: false, bmTune: "ode", glassLead: false, ilStage: false, cpPourAt: 0, cpPulse: false, lnStrings: 0, paintGuide: false, ptCount: 3, ptUses: 4 /* --- multiply-race --- (merge check) */, accumulationAim: false /* --- aimed-launch --- */, sbSteady: false /* --- steady-verdict --- */, clipHook: false /* --- plate-redesign --- */, flRules: "classic" /* --- heavy-rules --- */ };
  const withoutOverlayDefaults = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, v) => (Object.hasOwn(OVERLAY_DEFAULTS, key) && v === OVERLAY_DEFAULTS[key] ? undefined : v)));
  const overlaysShown = (plans: readonly ClipPlan[]) => plans.map((p) => [p.recipe, p.settings.journeyHud, p.settings.sgHud]);
  const digest = (value: unknown) => hashString(JSON.stringify(withoutOverlayDefaults(value)));
  // --- tone-sweep --- (round five M1.1) The digests were recorded with the post's common hashtags and its posting-time line as
  // they read before the tone sweep: the recipes are planned for them on the recorded copy above, those two lines put back with
  // the plain words' (one mechanism, tests/fixtures/plannerRecordedCopy.json), so a digest still proves the planner byte for byte.

  // (--- finales-in-clip --- review fix: the recipes are planned once, for the digests and for the fields the digest leaves out,
  // which are checked in a test of their own, so a digest that moved does not hide them)
  let plannedOnce: { recipes: (readonly [string, ClipPlan, ClipPlan])[]; searched: (readonly [string, ClipPlan])[]; day: ReturnType<typeof planDay> } | undefined;
  const planRecipes = () =>
    (plannedOnce ??= {
      recipes: BOT_DIGESTS.map(([id]) => {
        const r = recipeById(id)!;
        const first = planClip(r, 7, "reels", { copy: RECORDED_COPY.en, search: false, siteUrl: SITE, episode: 4, index: 2 });
        const second = planClip(r, 11, "tiktok", { copy: RECORDED_COPY.pl, locale: "pl", search: false, siteUrl: SITE, episode: 9, index: 1, ending: "cliffhanger" });
        return [id, first, second] as const;
      }),
      searched: BOT_SEARCH_DIGESTS.map(([id]) => [id, planClip(recipeById(id)!, 3, "shorts", { copy: RECORDED_COPY.en, siteUrl: SITE, maxSeeds: 6, episode: 2 })] as const),
      day: planDay("2026-10-20", "reels", 3, { copy: RECORDED_COPY.en, siteUrl: SITE, search: false, family: "all" }),
    });

  it("plans every recipe byte for byte as before the templates (no search, a search, a day)", { timeout: 120_000 }, () => {
    expect(BOT_DIGESTS.map(([id]) => id)).toEqual(RECIPES.map((r) => r.id));
    const { recipes, searched: searches, day } = planRecipes();
    for (const [index, [id, a, b]] of BOT_DIGESTS.entries()) {
      const [, first, second] = recipes[index];
      expect(digest(first), id).toBe(a);
      expect(digest(second), id).toBe(b);
    }
    for (const [index, [id, d]] of BOT_SEARCH_DIGESTS.entries()) {
      const searched = searches[index][1];
      expect(digest(searched), id).toBe(d);
    }
    expect(digest(day)).toBe(BOT_DAY_DIGEST);
  });

  // --- tone-sweep --- (round five M1.1) The copy as it is changes only the post's words of the plans above: its hashtags, its
  // caption (which carries them) and its note (the posting-time line), and each post still carries 5 to 10 tags, one word once.
  // (M1 review: the searched plans too, which the digests pin as well)
  // (merge of lanes M and E: "the recorded one" is the copy as it is with the tone sweep's two lines put back, BEFORE_SWEEP_COPY,
  // which the plain-words test below holds to the digests' plans; so the two tests chain the copy as it is to the digests)
  it("plans every recipe with the swept copy exactly as with the recorded one, but for the post's hashtags, caption and note", { timeout: 120_000 }, () => {
    const recipes = BOT_DIGESTS.map(([id]) => {
      const r = recipeById(id)!;
      return [id, planClip(r, 7, "reels", { copy: BEFORE_SWEEP_COPY.en, search: false, siteUrl: SITE, episode: 4, index: 2 }), planClip(r, 11, "tiktok", { copy: BEFORE_SWEEP_COPY.pl, locale: "pl", search: false, siteUrl: SITE, episode: 9, index: 1, ending: "cliffhanger" })] as const;
    });
    const searched = BOT_SEARCH_DIGESTS.map(([id]) => [id, planClip(recipeById(id)!, 3, "shorts", { copy: BEFORE_SWEEP_COPY.en, siteUrl: SITE, maxSeeds: 6, episode: 2 })] as const);
    const day = planDay("2026-10-20", "reels", 3, { copy: BEFORE_SWEEP_COPY.en, siteUrl: SITE, search: false, family: "all" });
    expect(recipes.map(([id]) => id)).toEqual(RECIPES.map((r) => r.id));
    const now = RECIPES.map((r) => [planClip(r, 7, "reels", { copy: COPY.en, search: false, siteUrl: SITE, episode: 4, index: 2 }), planClip(r, 11, "tiktok", { copy: COPY.pl, locale: "pl", search: false, siteUrl: SITE, episode: 9, index: 1, ending: "cliffhanger" })] as const);
    const nowSearched = BOT_SEARCH_DIGESTS.map(([id]) => planClip(recipeById(id)!, 3, "shorts", { copy, siteUrl: SITE, maxSeeds: 6, episode: 2 }));
    const nowDay = planDay("2026-10-20", "reels", 3, { copy, siteUrl: SITE, search: false, family: "all" });
    const before: ClipPlan[] = [...recipes.flatMap(([, first, second]) => [first, second]), ...searched.map(([, plan]) => plan), ...day.clips];
    const after: ClipPlan[] = [...now.flatMap(([first, second]) => [first, second]), ...nowSearched, ...nowDay.clips];
    expect(after.length).toBe(RECIPES.length * 2 + BOT_SEARCH_DIGESTS.length + day.clips.length);
    const unposted = (p: ClipPlan) => ({ ...p, post: { ...p.post, hashtags: [], caption: "", note: "" } });
    expect(after.map(unposted)).toEqual(before.map(unposted));
    expect(after.filter((p, i) => p.post.note === before[i].post.note).map((p) => p.id)).toEqual([]);
    // the caption is the recorded one with its hashtag line swapped; every tag was the recorded post's or is a common one now
    expect(after.map((p, i) => before[i].post.caption.replace(before[i].post.hashtags.join(" "), p.post.hashtags.join(" ")))).toEqual(after.map((p) => p.post.caption));
    for (const [i, p] of after.entries()) {
      const locale = i < now.length * 2 && i % 2 === 1 ? "pl" : "en"; // (each recipe's reels plan in English, its TikTok plan in Polish; the searched and the day's in English)
      const common = String((COPY[locale].hashtags as Record<string, string>).common).split(" ");
      expect([p.id, p.post.hashtags.filter((t) => !before[i].post.hashtags.includes(t) && !common.includes(t))]).toEqual([p.id, []]);
      expect([p.id, p.post.hashtags.length >= HASHTAG_COUNT.min && p.post.hashtags.length <= HASHTAG_COUNT.max]).toEqual([p.id, true]);
      expect([p.id, p.post.hashtags.filter((t) => /^#(asmr|oddlysatisfying|satisfyingvideos)$/i.test(t))]).toEqual([p.id, []]);
    }
  });

  // --- words-from-clip --- (round five S1.3) Glass Smash's post has dropped the rhythm series' tags (playbook.ts `tagFamily: null`:
  // a pane of glass breaking is no #polyrhythm), so its row above holds the plan as it is now. Planned without that field, the
  // recipe gives a plan that differs from it in the post's tags and the caption's tag line alone. (merge of lanes P and M: planned on
  // the recorded copy, as the rows it is compared with are; on it that plan digests to cc1fd72's own row, GLASS_WITH_SERIES_TAGS)
  it("plans Glass Smash as it would with the rhythm series' tags but for its post's tags", { timeout: 120_000 }, () => {
    const { tagFamily, ...asRecorded } = recipeById("glass-smash")!;
    expect([tagFamily, asRecorded.family]).toEqual([null, "rhythm"]);
    const recorded = [
      planClip(asRecorded, 7, "reels", { copy: recordedCopy("en"), search: false, siteUrl: SITE, episode: 4, index: 2 }),
      planClip(asRecorded, 11, "tiktok", { copy: recordedCopy("pl"), locale: "pl", search: false, siteUrl: SITE, episode: 9, index: 1, ending: "cliffhanger" }),
    ];
    expect(recorded.map(digest)).toEqual([...GLASS_WITH_SERIES_TAGS]);
    const [, ...now] = planRecipes().recipes.find(([id]) => id === "glass-smash")!;
    for (const [i, plan] of now.entries()) {
      // the plan as it is now is that one with other tags in its post, and nothing else: the settings, the seed, the hook, the words
      expect({ ...plan, post: { ...plan.post, hashtags: recorded[i].post.hashtags, caption: recorded[i].post.caption } }).toEqual(recorded[i]);
      const [was, is] = [recorded[i].post.hashtags, plan.post.hashtags];
      const series = parseHashtags(copyString(recordedCopy(i === 0 ? "en" : "pl"), "hashtags.rhythm"));
      expect(series.length).toBeGreaterThan(0);
      // the series' tags are out and every other tag it had stays, in its order (the copy's common tags fill the room they left)
      expect(is.filter((t) => series.includes(t))).toEqual([]);
      expect(was.filter((t) => !series.includes(t))).toEqual(is.slice(0, was.length - was.filter((t) => series.includes(t)).length));
      expect(was.filter((t) => series.includes(t)).length).toBeGreaterThan(0);
      expect(is.length).toBeLessThanOrEqual(was.length);
      expect(plan.post.caption.split("\n\n").slice(0, -1)).toEqual(recorded[i].post.caption.split("\n\n").slice(0, -1));
      expect(plan.post.caption.split("\n\n").at(-1)).toBe(is.join(" "));
    }
  });

  // --- plain-planned-words --- the copy as it is plans the very clips the digests hold (no search, a search, a day): the same seed,
  // run, timing, payoff moment, settings and link but for the words; every caption in the same place, size and time with the
  // recorded words less their emoji (a line that held an emoji alone is gone); the same post less its emoji. What reads otherwise
  // is listed below, line by line: Power Layers' verdict closes as its banner does, Polish String Battle's hook names each ball's
  // lives in words, and the post questions whose emoji stood for their end mark (or for a promise: Ring Escape's) close with one.
  // (merge of lanes M and E: "the copy as it is" with the tone sweep's two lines put back, BEFORE_SWEEP_COPY; the tone-sweep test
  // above holds the copy as it is to that one in everything but the post's hashtags, caption and note)
  it("plans the same clips on the copy as it is, in plain words", { timeout: 240_000 }, () => {
    const EMOJI_RUN = /\s*(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\u20E3)+/gu;
    const plainOf = (text: string) => text.replace(EMOJI_RUN, "").trim();
    /** The verdicts that read otherwise than their recorded words less the emoji. */
    const VERDICTS: Readonly<Record<string, string>> = { FREEDOM: "FREEDOM!", WOLNOŚĆ: "WOLNOŚĆ!" };
    const verdictOf = (text: string) => VERDICTS[text] ?? text;
    /** The post questions that read otherwise than their recorded words less the emoji, by plan. */
    const QUESTIONS: Readonly<Record<string, string>> = {
      "ring-escape pl": "Ucieknie czy nie?",
      "pip-escape pl": "Czy Gerald dziś się wydostanie? Tak czy nie?",
      "power-layers pl": "Ile uderzeń do przebicia? Zgaduj.",
      "pendulum-wave pl": "Wrócą do jednej linii? Zgadnij sekundę.",
      "polyrhythm pl": "Zgadnij sekundę, w której wszystkie uderzą razem.",
      "glass-smash pl": "Czy Gerald dotrze do domu? Tak czy nie?",
      "battle-royale pl": "Kto to weźmie? Napisz swój typ.",
      "fight-duel pl": "Jon Snow czy Night King? Napisz, kogo wybierasz.",
      // (closing fix: a colon where the recorded question had a spaced dash, docs/COPY-STYLE.md)
      "multipliers-board pl": "Wynik końcowy: więcej czy mniej niż 500?",
      "maze-race pl": "Blaze, Wave, Volt czy Moss: kto pierwszy na zewnątrz?",
      "string-battle pl": "Kto wygra: Blaze, Wave, Volt czy Moss?",
      // (--- plain-sentences --- 1.24.1: a comma where it had that dash)
      "fight-duel en": "Did you call it, Sasuke or Goku?",
      "ring-escape search": "Escape or not?",
      "power-layers search": "How many hits to break through? Guess.",
    };
    /** The post's description lines whose spaced dash became a full stop or a comma (docs/COPY-STYLE.md), each by the words round it. */
    const DESCRIPTIONS: readonly (readonly [string, string])[] = [
      [" – a new struggle every day", ". A new struggle every day"],
      [" – codziennie nowe wyzwanie", ". Codziennie nowe wyzwanie"],
      [" – a satisfying layer-breaking", ". A satisfying layer-breaking"],
      [" – satysfakcjonująca symulacja", ". Satysfakcjonująca symulacja"],
      [" – a physics symphony", ". A physics symphony"],
      [" – symfonia fizyki", ". Symfonia fizyki"],
      [" – pick a side", ". Pick a side"],
      [" – wybierz stronę", ". Wybierz stronę"],
      [" – recurring racers every episode", ". The same racers return every episode"],
      [" – ci sami zawodnicy", ". Ci sami zawodnicy"],
      [" – which one finds the exit", ". Which one finds the exit"],
      [" – która pierwsza znajdzie", ". Która pierwsza znajdzie"],
      [" – all simulated", ", all simulated"],
      [" – wszystko w symulacji", ", wszystko w symulacji"],
    ];
    const described = (text: string) => DESCRIPTIONS.reduce((line, [was, is]) => line.replace(was, is), text);
    /** The lines drawn at another size than the recorded ones: Polish String Battle's hook in its new words, a step larger (it was 1). */
    const SIZES: Readonly<Record<string, { role: string; size: number }>> = { "string-battle pl": { role: "hook", size: 1.1 } };
    const WORDS = new Set(["hook", "shareUrl", "post", "captionRoles", "reasons", "captions"]);
    const clipOnly = (p: ClipPlan): unknown => JSON.parse(JSON.stringify({ ...p, payoff: { ...p.payoff, text: "" } }, (key, v) => (WORDS.has(key) ? undefined : v)));
    const linkBut = (p: ClipPlan) => [...new URL(p.shareUrl).searchParams].filter(([k]) => k !== "cap");
    const wordsOf = (p: ClipPlan) => [p.hook, p.payoff.text, p.post.caption, p.post.question, p.post.keywords, p.post.note, ...p.post.hashtags, ...p.settings.captions.flatMap((c) => [c.text, c.answer ?? ""])];
    const unworded = (c: Caption) => ({ ...c, text: "", answer: c.answer === undefined ? undefined : "" });
    const textsOf = (captions: readonly Caption[], roles: readonly string[], role: string) => captions.flatMap((c, i) => (roles[i] === role ? [c.text] : []));
    let compared = 0;
    let dropped = 0;
    const met = new Set<string>();
    const compare = (where: string, then: ClipPlan, now: ClipPlan) => {
      compared++;
      if (where in QUESTIONS) met.add(where);
      expect([where, clipOnly(now), linkBut(now)]).toEqual([where, clipOnly(then), linkBut(then)]);
      expect([where, now.payoff.text]).toEqual([where, verdictOf(plainOf(then.payoff.text))]);
      const hook = where === "string-battle pl" ? `Życia każdej: ${now.settings.sbLives}. Przetnij nić, zabierz życie.` : plainOf(then.hook);
      expect([where, now.hook]).toEqual([where, hook]);
      // the captions: the recorded ones less the lines that held an emoji alone, in the same roles, places, sizes and times
      const kept = then.settings.captions.flatMap((c, i) => (plainOf(c.text) ? [[c, then.captionRoles[i]] as const] : []));
      dropped += then.settings.captions.length - kept.length;
      const keptCaptions = kept.map(([c]) => c);
      const keptRoles = kept.map(([, role]) => role);
      expect([where, now.captionRoles]).toEqual([where, keptRoles]);
      const resized = (c: Caption, i: number) => (SIZES[where]?.role === keptRoles[i] ? { ...c, style: { ...c.style, size: SIZES[where].size } } : c);
      expect([where, now.settings.captions.map(unworded)]).toEqual([where, keptCaptions.map(resized).map(unworded)]);
      // and their words: each role's lines read the recorded words less the emoji, line for line where the words are the same
      for (const role of new Set(keptRoles)) {
        const was = textsOf(keptCaptions, keptRoles, role).map(plainOf);
        const is = textsOf(now.settings.captions, now.captionRoles, role);
        const expected = role === "hook" ? hook : verdictOf(was.join(" "));
        if (expected === was.join(" ")) expect([where, role, is]).toEqual([where, role, was]);
        else expect([where, role, is.join(" ")]).toEqual([where, role, expected]);
      }
      expect([where, now.settings.captions.map((c) => c.answer)]).toEqual([where, keptCaptions.map((c) => (c.answer === undefined ? undefined : plainOf(c.answer)))]);
      // the post: its question as listed or less its emoji, its caption the recorded one with that question and the hook, the rest the same
      const question = QUESTIONS[where] ?? plainOf(then.post.question);
      expect([where, now.post.question]).toEqual([where, question]);
      expect([where, now.post.caption]).toEqual([where, then.post.caption.replace(then.post.question, question).replace(then.hook, now.hook).replace(then.post.keywords, described(then.post.keywords))]);
      // (a cliffhanger's note names the answer to pin: the verdict as drawn, with no full stop after its own mark, "UCIEKŁA!")
      const closed = (text: string) => (/[.!?…]$/u.test(text) ? text : `${text}.`);
      expect([where, now.post.note]).toEqual([where, then.post.note.replace(`${then.payoff.text}.`, closed(now.payoff.text))]);
      expect([where, { ...now.post, question: "", caption: "", note: "" }]).toEqual([where, { ...then.post, keywords: described(then.post.keywords), question: "", caption: "", note: "" }]);
      expect([where, wordsOf(now).filter((t) => /\p{Extended_Pictographic}|\uFE0F|\u200D|\u20E3/u.test(t))]).toEqual([where, []]);
    };
    const { recipes, searched, day } = planRecipes();
    for (const [id, recordedFirst, recordedSecond] of recipes) {
      const r = recipeById(id)!;
      compare(`${id} en`, recordedFirst, planClip(r, 7, "reels", { copy: BEFORE_SWEEP_COPY.en, search: false, siteUrl: SITE, episode: 4, index: 2 }));
      compare(`${id} pl`, recordedSecond, planClip(r, 11, "tiktok", { copy: BEFORE_SWEEP_COPY.pl, locale: "pl", search: false, siteUrl: SITE, episode: 9, index: 1, ending: "cliffhanger" }));
    }
    for (const [id, recorded] of searched) compare(`${id} search`, recorded, planClip(recipeById(id)!, 3, "shorts", { copy: BEFORE_SWEEP_COPY.en, siteUrl: SITE, maxSeeds: 6, episode: 2 }));
    const today = planDay("2026-10-20", "reels", 3, { copy: BEFORE_SWEEP_COPY.en, siteUrl: SITE, search: false, family: "all" });
    expect({ ...today, clips: today.clips.length }).toEqual({ ...day, clips: day.clips.length });
    day.clips.forEach((recorded, i) => compare(`day ${i} ${recorded.recipe}`, recorded, today.clips[i]));
    // (every listed question was met, and the plans read did drop the lines that held an emoji alone)
    expect([compared, [...met].sort(), dropped > 0]).toEqual([recipes.length * 2 + searched.length + day.clips.length, Object.keys(QUESTIONS).sort(), true]);
  });

  it("carries the fields the digest leaves out at their defaults in every plan (no search, a search, a day)", { timeout: 120_000 }, () => {
    const { recipes, searched, day } = planRecipes();
    const planned: ClipPlan[] = [...recipes.flatMap(([, first, second]) => [first, second]), ...searched.map(([, plan]) => plan), ...day.clips];
    // (--- templates --- AI studio step 4b: the two keys the digest leaves out, as every default has them: the overlays shown)
    expect(overlaysShown(planned)).toEqual(planned.map((p) => [p.recipe, true, true]));
    expect(planned.map((p) => [p.recipe, p.settings.colorMatchSegments])).toEqual(planned.map((p) => [p.recipe, 12]));
    expect(planned.map((p) => [p.recipe, p.settings.shatterHits, p.settings.shatterSegments])).toEqual(planned.map((p) => [p.recipe, 1, 18])); // --- shatter-demolition ---
    expect(planned.map((p) => [p.recipe, p.settings.shatterEvenBricks])).toEqual(planned.map((p) => [p.recipe, false])); // --- shatter-even-bricks ---
    // (--- song-ring --- and Song Ring's fields, which the digest leaves out too: at their defaults in every plan)
    expect(planned.map((p) => [p.recipe, resolveSongRingFields(p.settings)])).toEqual(planned.map((p) => [p.recipe, defaultSongRingFields()]));
    // (--- sand-plate --- and Sand Plate's, likewise)
    expect(planned.map((p) => [p.recipe, resolveSandPlateFields(p.settings)])).toEqual(planned.map((p) => [p.recipe, defaultSandPlateFields()]));
    // (--- finales-in-clip --- and the maze's first-out rule and Paddle's goal, the two new fields: off and none in every plan)
    expect(planned.map((p) => [p.recipe, p.settings.mzFirstOut, p.settings.pdGoal])).toEqual(planned.map((p) => [p.recipe, false, 0]));
    // (--- multiply-race --- merge check: and the ten fields since, off or at the mode's own in every plan)
    expect(planned.map((p) => [p.recipe, p.settings.multiplyRace, p.settings.bmTune, p.settings.glassLead, p.settings.ilStage, p.settings.cpPourAt, p.settings.cpPulse])).toEqual(planned.map((p) => [p.recipe, false, "ode", false, false, 0, false]));
    expect(planned.map((p) => [p.recipe, p.settings.lnStrings, p.settings.paintGuide, p.settings.ptCount, p.settings.ptUses])).toEqual(planned.map((p) => [p.recipe, 0, false, 3, 4]));
    // (--- heavy-rules --- and Fight League's rules: classic in every plan)
    expect(planned.map((p) => [p.recipe, p.settings.flRules])).toEqual(planned.map((p) => [p.recipe, "classic"]));
  });

  it("is the default: look 'bot' plans what no look plans", () => {
    for (const r of RECIPES) {
      const none = planClip(r, 4, "shorts", { copy, search: false, siteUrl: SITE });
      expect(JSON.stringify(planClip(r, 4, "shorts", { copy, search: false, siteUrl: SITE, look: "bot" })), r.id).toBe(JSON.stringify(none));
      expect("look" in none).toBe(false);
      expect("template" in none).toBe(false);
    }
  });
});

describe("the Simple look", () => {
  it("cuts a long hook and a long payoff by whole clauses, never adding a word", () => {
    expect(simpleHookText("Can it escape in 20 seconds?")).toBe("Can it escape in 20 seconds?");
    expect(simpleHookText("It grows every bounce. Watch it fill the ring.")).toBe("It grows every bounce.");
    expect(simpleHookText("Pick a side: which colour takes the board?")).toBe("Which colour takes the board?");
    expect(simpleHookText("Elige bando: ¿qué color se queda el tablero?")).toBe("¿Qué color se queda el tablero?");
    expect(simpleHookText("Every hit doubles the power. 400 layers to go.")).toBe("Every hit doubles the power.");
    expect(simpleHookText("3 lives each. Cut a string, cost a life.")).toBe("3 lives each.");
    expect(simpleHookText("Can Gerald beat all 3 Sandbox & online games fighters?")).toBe("Can Gerald beat all 3 Sandbox & online games fighters?");
    expect(simplePayoffText("FREE! Gerald made it 🎉")).toBe("FREE!");
    expect(simplePayoffText("UPSET! Thor wins! 😱")).toBe("UPSET! Thor wins! 😱");
    expect(simplePayoffText("Thor is the champion! 🏆")).toBe("Thor is the champion! 🏆");
    expect(SIMPLE_TEXT.hookWordsMax).toBe(7);
  });

  it("draws the calm look: its look fields, the HUDs off but the kept one, no Top or Bottom Text, the checklist's look item at 5", () => {
    expect(SIMPLE_LOOK.trailThickness).toBe(SIMPLE_TRAIL_THICKNESS);
    for (const t of ready) {
      const plan = planTemplate(t.id, 2, "reels", { copy, search: false });
      const s = plan.settings;
      // (--- templates --- studio2 review round 2, 13: a ball that grows to its arena's size draws neither trails nor glow)
      const fills = BALL_FILLS_ARENA_MODES.includes(t.mode);
      for (const [key, value] of Object.entries(SIMPLE_LOOK)) {
        if (key === "background") expect(s.backgroundColors, t.id).toEqual([...SIMPLE_LOOK.background]);
        else if (key === "trailThickness") expect(s.trailThickness, t.id).toBeLessThanOrEqual(SIMPLE_TRAIL_THICKNESS);
        else if (fills && (key === "showTrails" || key === "showGlow")) expect((s as unknown as Record<string, unknown>)[key], `${t.id} ${key}`).toBe(false);
        else expect((s as unknown as Record<string, unknown>)[key], `${t.id} ${key}`).toEqual(value);
      }
      expect(s.backgroundType).toBe("gradient");
      expect(s.particleStyle).not.toBe("confetti");
      expect([s.topText, s.bottomText], t.id).toEqual(["", ""]);
      expect(hudsOn(s).filter((h) => h.flag).map((h) => h.id), t.id).toEqual(t.binding.keepHud ? [t.binding.keepHud] : []);
      // (the look item's 2 points for glow and trails are Grow's to give up: its ball covers its own trail and outgrows the square)
      expect(reason(plan, "look").points, t.id).toBe(fills ? 3 : 5);
      // the series label is in the post caption instead
      expect(plan.post.caption, t.id).toContain(plan.series.label);
    }
  });

  it("puts one text on screen at a time: a hook of at most 7 words on at most 2 lines, every caption in the safe zone, in en, pl and es", { timeout: 120_000 }, () => {
    for (const locale of ["en", "pl", "es"] as const) {
      for (const t of ready) {
        for (const platform of platformsOf(t.id)) {
          for (const seed of [1, 2]) {
            const plan = planTemplate(t.id, seed, platform, { copy: COPY[locale], locale, search: false, episode: 12, index: seed });
            const where = `${locale}/${t.id}/${platform}/${seed}`;
            const clip = crewClipOfPlan(plan);
            const texts = overlaysOf(clip).filter((o) => ["hook", "countdown", "payoff", "question"].includes(o.kind));
            expect(crowding(texts, clip.timing.clipSec).most, where).toBeLessThanOrEqual(1);
            expect(wordCount(plan.hook), where).toBeLessThanOrEqual(SIMPLE_TEXT.hookWordsMax);
            expect(plan.captionRoles.filter((r) => r === "hook").length, where).toBeLessThanOrEqual(2);
            const readable = clarityOf(clip).gates.find((g) => g.id === "G5")!;
            expect(readable.problems, where).toEqual([]);
          }
        }
      }
    }
  });

  it("leaves the run alone: the same settings but the look, the same seed, and runFactsSync identical for every ready template", { timeout: 180_000 }, () => {
    for (const t of ready) {
      for (const seed of [1, 2]) {
        const platform = platformsOf(t.id)[0];
        const simple = planTemplate(t.id, seed, platform, { copy, search: false });
        const bot = planTemplate(t.id, seed, platform, { copy, search: false, look: "bot" });
        const where = `${t.id}/${seed}`;
        expect(simple.seed, where).toBe(bot.seed);
        const changed = Object.keys(simple.settings).filter((k) => JSON.stringify((simple.settings as unknown as Record<string, unknown>)[k]) !== JSON.stringify((bot.settings as unknown as Record<string, unknown>)[k]));
        expect(changed.filter((k) => !LOOK_KEYS.has(k)), where).toEqual([]);
        expect(runFactsSync(simple.settings, simple.seed, simple.world, simple.recipe), where).toEqual(runFactsSync(bot.settings, bot.seed, bot.world, bot.recipe));
      }
    }
  });

  // with the seed search on (DEFAULT_MAX_SEEDS), on every platform a template is offered on: the search ranks and stops on the
  // bot look's score, so the Simple look's 4 series points never send it on to other seeds and other numbers
  for (const platform of BOT_PLATFORMS) {
    it(`leaves the run alone with the seed search on, on ${platform}: the bot look's seed, numbers, payoff and run, 4 series points apart (and a time counter's 10)`, { timeout: 180_000 }, async () => {
      const offered = ready.filter((t) => platformsOf(t.id).includes(platform) && !SAMPLED.includes(t.id));
      expect(offered.length).toBeGreaterThan(0);
      for (const t of offered) {
        for (const seed of [1, 2]) {
          const options = { copy, episode: 3, index: seed };
          const simple = planTemplate(t.id, seed, platform, options);
          const bot = planTemplate(t.id, seed, platform, { ...options, look: "bot" });
          const where = `${t.id}/${platform}/${seed}`;
          expect([simple.seed, simple.timing.seedsTested, simple.payoff.atSec, simple.timing.found], where).toEqual([bot.seed, bot.timing.seedsTested, bot.payoff.atSec, bot.timing.found]);
          const changed = Object.keys(simple.settings).filter((k) => JSON.stringify((simple.settings as unknown as Record<string, unknown>)[k]) !== JSON.stringify((bot.settings as unknown as Record<string, unknown>)[k]));
          expect(changed.filter((k) => !LOOK_KEYS.has(k)), where).toEqual([]);
          expect(runFactsSync(simple.settings, simple.seed, simple.world, simple.recipe), where).toEqual(runFactsSync(bot.settings, bot.seed, bot.world, bot.recipe));
          // the checklist: the series label's 4 points apart, every other item the same – but the countdown's 10 where the Simple
          // look draws no counter: the bot look's bar or timer counts the clip's seconds, which one text at a time would cut short
          // at the payoff (--- templates --- review round 2, 22)
          const moved = bot.reasons.filter((r) => simple.reasons.find((x) => x.id === r.id)?.points !== r.points).map((r) => r.id);
          // (--- templates --- AI studio step 3: a template without a recipe lets the picture count in both looks: no counter to lose)
          const counted = simple.countdown.source === "picture" && t.recipe !== null;
          if (counted) expect([where, bot.settings.captions[bot.captionRoles.indexOf("countdown")]?.type]).toEqual([where, expect.stringMatching(/^(progress|countdown)$/)]);
          // (--- templates --- studio2 review round 2, 13: and Grow's look item's 2, its ball drawn without glow or trails; 15: and the
          // other way round, the countdown's 10 the Simple look gains where it draws a counter that counts and the bot look's HUD does
          // not – Brick Smash's bricks under the box, its loop HUD off)
          const fills = BALL_FILLS_ARENA_MODES.includes(t.mode);
          const gained = reason(simple, "countdown").key === "countdownHud" && reason(simple, "countdown").points > reason(bot, "countdown").points;
          const lost = [...(counted || gained ? ["countdown"] : []), "series", ...(fills ? ["look"] : [])];
          expect([moved, bot.score - simple.score], where).toEqual([bot.reasons.map((r) => r.id).filter((id) => lost.includes(id)), (counted ? 14 : 4) + (fills ? 2 : 0) - (gained ? 10 : 0)]);
          if (gained) expect([where, t.mode, simple.settings.loopHud, bot.settings.loopHud]).toEqual([where, "brickRebuild", false, true]);
        }
        await breathe();
      }
    });
  }

  it("takes the recipes to Simple 80 or more for at most 5 Playbook points, the look item kept", { timeout: 180_000 }, () => {
    const simple: number[] = [];
    const before: number[] = [];
    const after: number[] = [];
    for (const r of RECIPES) {
      const bot = planClip(r, 1, "reels", { copy, episode: 3, index: 1 });
      const calm = planClip(r, 1, "reels", { copy, episode: 3, index: 1, look: "simple" });
      const run = runSync(calm.settings, calm.seed, calm.world, calm.recipe, calm.timing.clipSec);
      simple.push(clarityOf(crewClipOfPlan(calm, { run })).simple.score);
      before.push(bot.score);
      after.push(calm.score);
      // (--- templates --- studio2 review round 2, 13: Grow's ball drawn without glow or trails gives up the item's 2)
      expect(reason(calm, "look").points, r.id).toBe(r.modes.some((m) => BALL_FILLS_ARENA_MODES.includes(m)) ? 3 : 5);
    }
    expect(median(simple)).toBeGreaterThanOrEqual(80);
    expect(median(before) - median(after)).toBeLessThanOrEqual(5);
  });

  // every platform a template is offered on, not only the first (Portal's Gerald had passed on Reels and missed on Shorts), and
  // --- templates --- (review round 2, 13) in every language, not only English: Polish Pendulum Wave had failed G5 on every Shorts plan
  for (const locale of ["en", "pl", "es"] as const)
  for (const platform of BOT_PLATFORMS) {
    it(`every ready template offered on ${platform} passes every clarity gate on 3 of 4 plan seeds at Playbook 75+, each plan at Simple 80+ (${locale})`, { timeout: 240_000 }, async () => {
      const offered = ready.filter((t) => platformsOf(t.id).includes(platform) && !SAMPLED.includes(t.id));
      expect(offered.length).toBeGreaterThan(0);
      for (const t of offered) {
        let passed = 0;
        for (const seed of [1, 2, 3, 4]) {
          const plan = planTemplate(t.id, seed, platform, { copy: COPY[locale], locale, episode: 3, index: seed });
          const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec);
          const clarity = clarityOf(crewClipOfPlan(plan, { run }));
          const where = `${locale}/${t.id}/${platform}/${seed}`;
          expect(clarity.simple.score, where).toBeGreaterThanOrEqual(80);
          // (a plan whose seed search found no payoff fails a gate and loses its payoff points: it is the 1 in 4)
          if (clarity.gates.every((g) => g.ok)) {
            passed++;
            expect(plan.score, where).toBeGreaterThanOrEqual(75);
          }
        }
        expect(passed, `${t.id}/${platform}`).toBeGreaterThanOrEqual(3);
        await breathe();
      }
    });
  }

  // --- templates --- (studio round 1, 1) and past the pinned seeds, in the world the studio plans and renders in: Grow's fill had
  // passed on plan seeds 1-4 in the planner's 800x600 world with no margin and missed on others (16 of 24 Reels plans on seeds
  // 101-124, 2 of 4 on seeds 1-4 in 800x450). Sampled, as the test above takes the full grid: every ready template on plan seeds
  // 5-8 in STUDIO_RENDER_WORLD, one platform and one language a seed, rotating, in two halves of the list for the time
  const beyond = ready.filter((t, i, all) => i < Math.ceil(all.length / 2));
  for (const [half, list] of [["first", beyond], ["second", ready.filter((t) => !beyond.includes(t))]] as const) {
    it(`every ready template passes every clarity gate on 3 of 4 further plan seeds in the studio's world, each plan at Simple 80+ (${half} half, sampled)`, { timeout: 240_000 }, async () => {
      expect(list.length).toBeGreaterThan(0);
      for (const t of list) {
        const platforms = platformsOf(t.id);
        let passed = 0;
        for (const [k, seed] of [5, 6, 7, 8].entries()) {
          const platform = platforms[k % platforms.length];
          const locale = (["pl", "es", "en"] as const)[k % 3];
          const plan = planTemplate(t.id, seed, platform, { copy: COPY[locale], locale, episode: 3, index: seed, world: STUDIO_RENDER_WORLD });
          const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec);
          const clarity = clarityOf(crewClipOfPlan(plan, { run }));
          const where = `${locale}/${t.id}/${platform}/${seed}/800x450`;
          expect([where, plan.world]).toEqual([where, STUDIO_RENDER_WORLD]);
          expect(clarity.simple.score, where).toBeGreaterThanOrEqual(80);
          if (clarity.gates.every((g) => g.ok)) {
            passed++;
            expect(plan.score, where).toBeGreaterThanOrEqual(75);
          }
        }
        expect(passed, `${t.id} (seeds 5-8, 800x450)`).toBeGreaterThanOrEqual(3);
        await breathe();
      }
    });
  }

  it("plans Grow's fill in the short length only, where its seed search finds the fill: never a standard clip that fills too late or not at all", () => {
    const grow = templateById("fill-grow")!;
    expect(grow.buckets).toEqual(["short"]);
    expect(templateRecipeById(grow.id)!.buckets).toEqual(["short"]);
    // (the recipe itself, the bot's, keeps both lengths)
    expect(recipeById("grow-fill")!.buckets).toEqual(["short", "standard"]);
    expect(platformsOf(grow.id)).toEqual([...BOT_PLATFORMS]);
    for (const platform of BOT_PLATFORMS) {
      for (const bucket of ["auto", "short", "standard"] as const) expect(planTemplate(grow.id, 1, platform, { copy, search: false, bucket }).bucket, `${platform}/${bucket}`).toBe("short");
    }
  });

  // --- templates --- (review round 2, 13) "Znów w jednej linii. 🎼" is one clause of 4 words: no clause cut shortens it, and on
  // Shorts its 🎼 took a second line in the 2 s the clip leaves after the payoff – 1 s a line, under G5's 1.2 s, on every plan
  it("gives the Simple payoff the time its lines need: one line where the clip's end is too near for two, its closing emoji left out", () => {
    expect(SIMPLE_TEXT.secPerLine).toBe(CLARITY.secPerLine);
    /** The payoff's captions in reading order (a text at the bottom of the square reads upwards). */
    const payoffOf = (plan: ClipPlan) => inReadingOrder(plan.settings.captions, plan.captionRoles.flatMap((r, i) => (r === "payoff" ? [i] : []))).map((i) => plan.settings.captions[i]);
    // --- plain-planned-words --- (round five, M2.1) the copy's payoff is plain words now ("Znów w jednej linii."); the planner still
    // leaves a closing emoji out where a payoff holds one, so the checks below run on the copy as it was (its 🎼 put back) and on
    // the copy as it is
    const withNote = (c: BotCopy, payoff: string): BotCopy => {
      const recipes = c.recipes as Record<string, Record<string, string>>;
      return { ...c, recipes: { ...recipes, pendulumWave: { ...recipes.pendulumWave, payoff } } };
    };
    const noted = { en: withNote(copy, "Back in line. 🎼"), pl: withNote(COPY.pl, "Znów w jednej linii. 🎼") };
    expect([copyString(copy, "recipes.pendulumWave.payoff"), copyString(COPY.pl, "recipes.pendulumWave.payoff")]).toEqual(["Back in line.", "Znów w jednej linii."]);
    // (in the planner's world and in the page's, where the studio renders)
    for (const plCopy of [noted.pl, COPY.pl]) {
      for (const [world, seed] of [null, { width: 800, height: 450 }].flatMap((w) => [1, 2, 3, 4].map((n) => [w, n] as const))) {
        const plan = planTemplate("line-up-pendulum", seed, "shorts", { copy: plCopy, locale: "pl", episode: 3, index: seed, ...(world ? { world } : {}) });
        const where = `pl/shorts/${world ? "800x450/" : ""}${seed}/${plCopy === COPY.pl ? "plain" : "noted"}`;
        const lines = payoffOf(plan);
        expect([where, lines.map((c) => c.text), plan.payoff.text]).toEqual([where, ["Znów w jednej linii."], "Znów w jednej linii."]);
        // (two lines would have had 1 s each)
        expect(plan.timing.clipSec - lines[0].start, where).toBeLessThan(2 * SIMPLE_TEXT.secPerLine);
        expect(clarityOf(crewClipOfPlan(plan)).gates.find((g) => g.id === "G5")!.ok, where).toBe(true);
      }
    }
    // a payoff that fits one line keeps its emoji ("Back in line. 🎼"), and one with time for two lines keeps both
    const en = planTemplate("line-up-pendulum", 1, "shorts", { copy: noted.en, episode: 3, index: 1 });
    expect(payoffOf(en).map((c) => c.text)).toEqual(["Back in line. 🎼"]);
    const reels = planTemplate("line-up-pendulum", 1, "reels", { copy: noted.pl, locale: "pl", episode: 3, index: 1 });
    const two = payoffOf(reels);
    expect([two.map((c) => c.text), reels.payoff.text]).toEqual([["Znów w jednej linii.", "🎼"], "Znów w jednej linii. 🎼"]);
    expect((reels.timing.clipSec - two[0].start) / two.length).toBeGreaterThanOrEqual(SIMPLE_TEXT.secPerLine);
    // the bot's look draws the recipe's own words, as before
    const bot = planTemplate("line-up-pendulum", 1, "shorts", { copy: noted.pl, locale: "pl", episode: 3, index: 1, look: "bot" });
    expect(bot.payoff.text).toBe("Znów w jednej linii. 🎼");
    // --- plain-planned-words --- the copy as it is: the same words, on one line wherever they are drawn, with the time they need
    expect(payoffOf(planTemplate("line-up-pendulum", 1, "shorts", { copy, episode: 3, index: 1 })).map((c) => c.text)).toEqual(["Back in line."]);
    const plainReels = planTemplate("line-up-pendulum", 1, "reels", { copy: COPY.pl, locale: "pl", episode: 3, index: 1 });
    const one = payoffOf(plainReels);
    expect([one.map((c) => c.text), plainReels.payoff.text]).toEqual([["Znów w jednej linii."], "Znów w jednej linii."]);
    expect((plainReels.timing.clipSec - one[0].start) / one.length).toBeGreaterThanOrEqual(SIMPLE_TEXT.secPerLine);
    expect(planTemplate("line-up-pendulum", 1, "shorts", { copy: COPY.pl, locale: "pl", episode: 3, index: 1, look: "bot" }).payoff.text).toBe("Znów w jednej linii.");
  });

  // --- templates --- (studio round 1, 10) floored to the half second, a payoff's words came up to 0.5 s before the event they name –
  // Perfect Fit's "Full!" 0.33 s before its box was full: the Simple look starts them at the event's half second or after it, the one
  // before it only while they are still entering, and draws none where the clip leaves no time to read a line after the event
  it("never starts the Simple look's payoff words before the event, but while they enter, and draws none it leaves no time to read", async () => {
    expect([PAYOFF_WORDS_LEAD_SEC, simplePayoffHalf(19.333), simplePayoffHalf(9.58), simplePayoffHalf(9.73), simplePayoffHalf(12), simplePayoffHalf(8.17), simplePayoffHalf(13.5)]).toEqual([0.2, 19.5, 9.5, 10, 12, 8, 13.5]);
    let drawn = 0;
    for (const t of ready.filter((x) => !SAMPLED.includes(x.id))) {
      for (const seed of [1, 2]) {
        const platform = platformsOf(t.id)[seed - 1] ?? platformsOf(t.id)[0];
        const plan = planTemplate(t.id, seed, platform, { copy, episode: 3, index: seed });
        const at = plan.payoff.atSec;
        const words = plan.settings.captions.filter((_, i) => plan.captionRoles[i] === "payoff");
        if (at === null || words.length === 0 || plan.ending !== "resolved") continue;
        drawn++;
        const where = `${t.id}/${platform}/${seed}`;
        for (const c of words) expect([where, c.start >= at - PAYOFF_WORDS_LEAD_SEC - 1e-9, (plan.timing.clipSec - c.start) / words.length >= SIMPLE_TEXT.secPerLine - 1e-9]).toEqual([where, true, true]);
      }
      await breathe();
    }
    expect(drawn).toBeGreaterThan(20);
    // the bot look keeps its words at the half second before the payoff, as its plans always had them
    const bot = planTemplate("get-out-classic", 1, "reels", { copy, episode: 3, index: 1, look: "bot", ending: "resolved" });
    const botWords = bot.settings.captions.filter((_, i) => bot.captionRoles[i] === "payoff");
    expect([botWords.length > 0, bot.payoff.atSec! > 5]).toEqual([true, true]);
    expect(botWords.map((c) => c.start)).toEqual(botWords.map(() => Math.floor(bot.payoff.atSec! * 2) / 2));
  }, 240_000);

  // --- templates --- (review round 2, 22) a bar and a timer count the recording's seconds: one text at a time took them off at the
  // payoff, the pendulum's bar at 84 % and Ball Drop's timer at 0:04 – and the templates tool said those formats draw none
  it("draws a counter caption only where the format takes one and it counts what happens: never a bar or a timer cut short at the payoff", () => {
    expect([TEMPLATE_FORMATS.lineUp.countdown, TEMPLATE_FORMATS.fill.countdown, TEMPLATE_FORMATS.count.countdown]).toEqual([["picture", "hud"], ["picture"], ["hud", "picture"]]);
    for (const t of ready) expect([t.id, templateRecipeById(t.id)!.countdownFrom]).toEqual([t.id, t.format.countdown]);
    for (const locale of ["en", "pl", "es"] as const) {
      for (const t of ready) {
        for (const seed of [1, 2]) {
          const plan = planTemplate(t.id, seed, "reels", { copy: COPY[locale], locale, search: false });
          const where = `${locale}/${t.id}/${seed}`;
          const counters = plan.settings.captions.filter((_, i) => plan.captionRoles[i] === "countdown");
          // a caption counts the walls, in a format that takes a caption; else the HUD or the picture counts
          expect([where, counters.map((c) => c.type)]).toEqual([where, plan.countdown.source === "caption" ? ["wallCounter"] : []]);
          if (plan.countdown.source === "caption") expect(t.format.countdown, where).toContain("caption");
          expect([where, counterCutReading(crewClipOfPlan(plan))]).toEqual([where, null]);
        }
      }
    }
    // the ones the review found: the pendulum's bar, Grow's and Clone's time, gone; the picture counts
    for (const id of ["line-up-pendulum", "line-up-polyrhythm", "fill-grow", "count-multiply"]) {
      const plan = planTemplate(id, 1, "reels", { copy, search: false });
      expect([id, plan.countdown.source, plan.captionRoles.includes("countdown")]).toEqual([id, "picture", false]);
      expect([id, reason(plan, "countdown").key]).toEqual([id, "countdownMissing"]);
    }
    // the bot look keeps its own counter, on from the start to the clip's end: it reaches 100 %
    const bot = planTemplate("line-up-pendulum", 1, "reels", { copy, search: false, look: "bot" });
    const bar = bot.settings.captions[bot.captionRoles.indexOf("countdown")];
    expect([bar.type, bar.start, bar.end, counterCutReading(crewClipOfPlan(bot))]).toEqual(["progress", 0, 0, null]);
  });

  it("templates' ids and claims reach the crew from a plan that records them", () => {
    const plan = planTemplate("smash-power-layers", 4, "reels", { copy, search: false });
    expect(templateById(plan.template)?.format.claim).toBe("break");
    expect(crewClipOfPlan(plan).claim).toBe("break");
  });
});

// --- templates --- what the studio's real run showed (review round 1, 21, 22 and 24): a chord promised at the quietest moment
// of a pendulum wave, a "Final chord" over a silent, settled board, and a Power Layers hook cut down to its rule without its goal
describe("a template keeps its format's promise where its recipe's own would break it", () => {
  /** A recipe's draw for a seeded context (the planner's own RecipeContext). */
  const ctxOf = (seed: number): RecipeContext => ({ rng: seededRandom(seed), bucket: "standard", ending: "resolved", payoffTarget: 16, roster: SERIES_ROSTER, planSeed: seed });

  it("times every ready template by its binding's strategy (its recipe's, but where it has one of its own)", () => {
    for (const t of ready) {
      const r = templateRecipeById(t.id)!;
      // (--- templates --- AI studio step 3: a variant without a recipe plays its own strategy over its binding's – Classic's one ring)
      const b = variantBinding(t.binding, t.binding.variants.find((v) => v.id === t.id));
      expect([t.id, (PAYOFF_STRATEGIES as readonly string[]).includes(b.strategy), r.strategy]).toEqual([t.id, true, b.strategy]);
      if (t.mode !== "drop" && t.recipe) expect([t.id, r.strategy]).toEqual([t.id, t.recipe.strategy]);
    }
    // (--- templates --- AI studio step 5: Ball Drop's template plays to the clip's end, its rain looped; its recipe ends on its settle)
    expect([MODE_TEMPLATES.drop.strategy, recipeById("drop-symphony")!.strategy]).toEqual(["atEnd", "finish"]);
  });

  it("plays Pendulum Wave's chord at the realignment: every bob sounds at its turning points, the pendulums in a row", () => {
    expect(MODE_TEMPLATES.pendulum.tune).toEqual({ pwSoundOn: "extremes", pwLayout: "row" });
    const recipe = recipeById("pendulum-wave")!;
    const tpl = templateRecipeById("line-up-pendulum")!;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const own = recipe.settings(ctxOf(seed));
      const played = tpl.settings(ctxOf(seed));
      // the tune is set over the recipe's draw: every other number is the recipe's, and the bot's recipe keeps its own sound
      expect({ ...played, pwSoundOn: own.pwSoundOn, pwLayout: own.pwLayout }).toEqual(own);
      expect([own.pwSoundOn, played.pwSoundOn, played.pwLayout]).toEqual(["center", "extremes", "row"]);
    }
    for (const look of ["simple", "bot"] as const) {
      const plan = planTemplate("line-up-pendulum", 2, "reels", { copy, look });
      const moment = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec).moment!;
      // every bob at once at the realignment, the mode's accented chord (lib/physics/modes/pendulum.ts ACCENT_CHORD_FRACTION)
      expect([look, moment.accent, moment.chordMax]).toEqual([look, true, Math.min(16, plan.settings.pwCount)]);
    }
  });

  // --- templates --- (review round 2, 20) the chord the realignment plays, it plays at the release and half a cycle on too: the
  // template's hook asks the question the line answers and promises no chord
  it("asks whether the pendulums line up, never promises the chord its run plays at half a cycle too, in every language and look", () => {
    expect(MODE_TEMPLATES.pendulum.hookAsk).toBe("cliffQuestion");
    expect(templateRecipeById("line-up-pendulum")!.hookAsk).toBe("cliffQuestion");
    expect(askHookText("22 pendulums. Wait for the chord.", "Do they line up? 👇")).toBe("22 pendulums. Do they line up?");
    expect(askHookText("Wahadła: 22. Czekaj na akord.", "Ustawią się w linii? 👇")).toBe("Wahadła: 22. Ustawią się w linii?");
    expect(askHookText("22 pendulums. Wait for the chord.", "")).toBe("22 pendulums. Wait for the chord.");
    for (const locale of ["en", "pl", "es"] as const) {
      for (const look of ["simple", "bot"] as const) {
        const plan = planTemplate("line-up-pendulum", 1, "reels", { copy: COPY[locale], locale, look, search: false });
        const where = `${locale}/${look}`;
        const own = (COPY[locale].recipes as Record<string, Record<string, string>>).pendulumWave;
        expect([where, CHORD_WORDS.test(own.hook), CHORD_WORDS.test(plan.hook), plan.hook]).toEqual([where, true, false, askHookText(own.hook.replace("{count}", String(plan.settings.pwCount)), own.cliffQuestion)]);
        expect(plan.post.caption.startsWith(plan.hook), where).toBe(true);
      }
    }
    // the bot's own Pendulum Wave keeps its hook (its plans are byte-identical: see above)
    expect(planClip(recipeById("pendulum-wave")!, 1, "reels", { copy, search: false }).hook).toMatch(/Wait for the chord\.$/);
  });

  it("times Ball Drop's payoff at the last ball's last note, not the silent settle after it, and draws no words over it (the strategy its template had until AI studio step 5)", () => {
    for (const seed of [1, 2, 3]) {
      const plan = planClip(lastNoteDrop(), seed, "reels", { copy, look: "simple", ending: "resolved" });
      const horizon = plan.settings.recordingDuration + 5;
      const facts = simulateFacts(finderRequestOfSettings(plan.settings, plan.world, horizon), plan.seed, { strategy: "lastNote" }, horizon);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const where = `drop-lastNote/${seed}`;
      expect([where, plan.timing.found, facts.lastSoundSec !== undefined && facts.lastSoundSec > 0, facts.finishSec > plan.payoff.atSec!]).toEqual([where, true, true, true]);
      expect(plan.payoff.atSec, where).toBeCloseTo(facts.lastSoundSec!, 6);
      expect([where, plan.payoff.text, plan.captionRoles.includes("payoff")]).toEqual([where, "", false]);
      expect([where, run.moment!.sounds > 0]).toEqual([where, true]);
    }
    // the bot's own Drop Symphony still ends on its settle and says its words (its plans are byte-identical: see above)
    const bot = planClip(recipeById("drop-symphony")!, 1, "reels", { copy });
    expect([bot.payoff.text.length > 0, bot.captionRoles.includes("payoff")]).toEqual([true, true]);
  });

  // --- templates --- (review round 2, 23) the rule, not the goal: Power Layers' own HUD counts the layers down from the first
  // frame ("layers left: 250"), while +1, Fibonacci and doubling all open on hits of a layer or two – and a cliffhanger's "One more
  // hit?" hangs on the rule
  it("keeps Power Layers' rule in the Simple hook where its HUD counts the layers, in every language; the goal stays in the post", () => {
    expect(TEMPLATE_FORMATS.smash.stakeHook && TEMPLATE_FORMATS.count.stakeHook).toBe(true);
    expect(TEMPLATE_FORMAT_IDS.filter((f) => TEMPLATE_FORMATS[f].stakeHook)).toEqual(["smash", "count"]);
    // simpleHookText keeps a stake it is given (the planner gives it only where nothing else on screen shows it)
    expect(simpleHookText("Every hit doubles the power. 700 layers to go.", [700])).toBe("700 layers to go.");
    expect(simpleHookText("Every hit adds +1 power. 700 layers to go.", [700])).toBe("700 layers to go.");
    expect(simpleHookText("Cada golpe duplica el poder. Quedan 700 capas.", [700])).toBe("Quedan 700 capas.");
    expect(simpleHookText("Every hit doubles the power. 700 layers to go.")).toBe("Every hit doubles the power.");
    // a question still comes first, and without the clip's number the rule clause stays
    expect(simpleHookText("Every hit doubles the power. Can it break 700?", [700])).toBe("Can it break 700?");
    expect(simpleHookText("Every hit doubles the power. 400 layers to go.", [700])).toBe("Every hit doubles the power.");
    expect(stakeNumbersOf({ layers: 700, sequence: "double", one: 1, text: "12" })).toEqual([700, 12]);
    for (const locale of ["en", "pl", "es"] as const) {
      for (const seed of [1, 2, 3, 4]) {
        const plan = planTemplate("smash-power-layers", seed, "reels", { copy: COPY[locale], locale, search: false, index: seed });
        const where = `${locale}/${seed}`;
        const rule = (COPY[locale].plRules as Record<string, string>)[plan.settings.plSequence];
        // the rule the run plays by, on screen in the hook; the layers on screen in the mode's own counter
        expect([where, plan.hook.includes(rule), plan.countdown.source, plan.settings.plBadge, plan.settings.plPills]).toEqual([where, true, "hud", "none", false]);
        expect(wordCount(plan.hook), where).toBeLessThanOrEqual(SIMPLE_TEXT.hookWordsMax);
        // the whole hook, the goal with it, is in the post
        expect(plan.post.caption, where).toContain(String(plan.settings.plLayers));
        // a cliffhanger's post asks the question the clip ends on ("One more hit?"), not another one
        if (plan.ending === "cliffhanger") {
          const asked = captionWordsOf(plan.settings.captions, plan.captionRoles.flatMap((r, i) => (r === "question" ? [i] : [])));
          expect([where, plan.post.question, plan.post.caption.includes(asked)]).toEqual([where, asked, true]);
        }
      }
    }
    // (the four seeds play more than one rule, and end both ways)
    const plans = [1, 2, 3, 4].map((seed) => planTemplate("smash-power-layers", seed, "reels", { copy, search: false, index: seed }));
    expect(new Set(plans.map((p) => p.settings.plSequence)).size).toBeGreaterThan(1);
    expect(new Set(plans.map((p) => p.ending))).toEqual(new Set(["resolved", "cliffhanger"]));
    // the bot's look draws the recipe's whole hook and its own post question, as before
    const bot = planTemplate("smash-power-layers", 2, "reels", { copy, search: false, look: "bot", index: 2 });
    expect(bot.hook.split(". ").length).toBe(2);
    expect(bot.post.question).toBe((COPY.en.recipes as Record<string, Record<string, string>>).powerLayers[bot.ending === "cliffhanger" ? "cliffPostQuestion" : "postQuestion"].replace("{layers}", String(bot.settings.plLayers)));
  });
});

// --- templates --- what the studio's real run showed (review round 1, 25 and 26): hooks broken mid-phrase ("15 pendulums. Wait
// for" / "the chord."), and texts over the action – Ball Drop's balls entering under the hook, Pendulum Wave's short pendulums
// swinging under it – while the bottom of the square stayed empty
describe("a Simple text reads as one phrase a line, where the run leaves the square clear", () => {
  it("breaks a text of two lines at a clause, else evenly, never leaving a one- or two-word orphan", () => {
    // the three hooks of the run, greedy before
    expect(splitCaptionLines("15 pendulums. Wait for the chord.", 1.2)).toEqual(["15 pendulums. Wait for", "the chord."]);
    expect(evenCaptionLines("15 pendulums. Wait for the chord.", 1.2)).toEqual(["15 pendulums.", "Wait for the chord."]);
    expect(evenCaptionLines("10 balls. Every peg is a note.", 1.2)).toEqual(["10 balls.", "Every peg is a note."]);
    expect(evenCaptionLines("Every hit doubles the power.", 1.2)).toEqual(["Every hit", "doubles the power."]);
    // the other plans' hooks the run split the same way
    expect(evenCaptionLines("Gerald vs 4 floors of glass.", 1.2)).toEqual(["Gerald vs 4", "floors of glass."]);
    expect(evenCaptionLines("10 rhythms. When do they all meet?", 1.2)).toEqual(["10 rhythms.", "When do they all meet?"]);
    expect(evenCaptionLines("x2 x4 x8… until it breaks.", 1.2)).toEqual(["x2 x4 x8…", "until it breaks."]);
    expect(evenCaptionLines("¿Quién gana? Elige un color.", 1.2)).toEqual(["¿Quién gana?", "Elige un color."]);
    // one line stays one line; an emoji takes a line of its own only after a whole sentence, never splitting a name from its verb
    expect(evenCaptionLines("260 layers to go.", 1.2)).toEqual(["260 layers to go."]);
    expect(evenCaptionLines("Back in line. 🎼", 1.2)).toEqual(["Back in line. 🎼"]);
    expect(evenCaptionLines("Harley Quinn wins! 🏆", 1.3)).toEqual(["Harley Quinn wins!", "🏆"]);
    expect(evenCaptionLines("Harley Quinn wins 🏆 🏆 🏆", 1.3).every((line) => /\p{L}/u.test(line))).toBe(true);
    for (const text of ["15 pendulums. Wait for the chord.", "Every hit doubles the power.", "Which colour takes the board?", "8 squares, one survivor. Pick yours now."]) {
      const lines = evenCaptionLines(text, 1.2);
      expect(lines.join(" "), text).toBe(text);
      expect(lines.length, text).toBe(splitCaptionLines(text, 1.2).length);
      if (lines.length === 2 && wordCount(text) >= 5) expect(wordCount(lines[1]), text).toBeGreaterThan(2);
    }
  });

  it("draws the Simple look's hooks so, in every language, and leaves the bot look's as they were", () => {
    for (const locale of ["en", "pl", "es"] as const) {
      // (--- templates --- review round 2, 21: Ball Drop's template is hidden; its recipe in the Simple look breaks its hook so)
      for (const id of ["drop-symphony", "line-up-pendulum"]) {
        const plan = id === "drop-symphony" ? dropPlan(1, { copy: COPY[locale], locale, search: false }) : planTemplate(id, 1, "reels", { copy: COPY[locale], locale, search: false });
        const hook = plan.settings.captions.filter((_, i) => plan.captionRoles[i] === "hook");
        const lines = hook.map((c) => c.text);
        expect([locale, id, lines]).toEqual([locale, id, evenCaptionLines(plan.hook, hook[0].style.size)]);
        // (the hook's first clause takes the first line – its number –, then what to watch: "16 pelotas." / "Cada clavo es una
        // nota." a step smaller rather than "16 pelotas. Cada" / "clavo es una nota.")
        expect([locale, id, lines.length, /[.!?:…]$/u.test(lines[0]), /\d/u.test(lines[0])]).toEqual([locale, id, 2, true, true]);
        expect([locale, id, hook[0].style.size >= 1.0]).toEqual([locale, id, true]);
      }
    }
    // (--- bot-templates --- studio2 review round 2, 4: the bot look's greedy lines are the rotation's, its recipe's plans byte for
    // byte as before; a template's hook breaks at its clauses in either look, as it was written and measured: the test below)
    const bot = planClip(recipeById("pendulum-wave")!, 1, "reels", { copy, search: false });
    const botLines = bot.settings.captions.filter((_, i) => bot.captionRoles[i] === "hook").map((c) => c.text);
    expect(botLines).toEqual(splitCaptionLines(bot.hook, bot.settings.captions[0].style.size));
  });

  // --- bot-templates --- (studio2 review round 2, 4) the bot look's greedy splitter had broken template hooks inside a clause on 24
  // templates in English ("Can it clear all the" / "glass?", "Gerald w drodze. Cel:" / "dom.", "¿Hay salida para la" / "pelota?"):
  // their copy was written and measured with the Simple look's clause breaks
  it("breaks a template's hook at its clauses in the bot look too, in every language, and leaves the rotation's greedy lines", () => {
    const hookLines = (plan: ClipPlan) => plan.settings.captions.filter((_, i) => plan.captionRoles[i] === "hook");
    for (const locale of ["en", "pl", "es"] as const) {
      for (const t of ready) {
        const plan = planTemplate(t.id, 1, "reels", { copy: COPY[locale], locale, search: false, look: "bot" });
        const hook = hookLines(plan);
        expect([locale, t.id, hook.map((c) => c.text)]).toEqual([locale, t.id, evenCaptionLines(plan.hook, hook[0].style.size).slice(0, 2)]);
      }
    }
    const lines = (id: string, locale: BotLocale) => hookLines(planTemplate(id, 1, "reels", { copy: COPY[locale], locale, search: false, look: "bot" })).map((c) => c.text);
    expect(lines("get-out-journey", "pl")).toEqual(["Gerald w drodze.", "Cel: dom."]);
    expect(lines("smash-spiral-glass", "en").at(-1)).not.toBe("glass?");
    expect(lines("get-out-classic-ring", "es").at(-1)).not.toBe("pelota?");
    // the rotation's bot look, the bot's own: greedy, as before (its PINNED plans: tests/bot.test.ts)
    for (const plan of planDay("2026-10-29", "reels", 3, { copy, search: false }).clips) {
      const hook = hookLines(plan);
      expect([plan.recipe, hook.map((c) => c.text)]).toEqual([plan.recipe, splitCaptionLines(plan.hook, hook[0].style.size)]);
    }
  });

  it("puts each text of a searched plan at the edge of the square its run leaves clear: Ball Drop's and Pendulum Wave's hooks at the bottom", { timeout: 120_000 }, async () => {
    // (--- templates --- review round 2, 21: Ball Drop's template is hidden; its recipe in the Simple look is placed the same way)
    for (const id of ["drop-symphony", "line-up-pendulum"]) {
      for (const seed of [1, 2]) {
        const plan = id === "drop-symphony" ? dropPlan(seed, { episode: 3, index: seed }) : planTemplate(id, seed, "reels", { copy, episode: 3, index: seed });
        const where = `${id}/${seed}`;
        const hook = plan.captionRoles.map((r, i) => (r === "hook" ? i : -1)).filter((i) => i >= 0);
        expect([where, hook.map((i) => plan.settings.captions[i].position)]).toEqual([where, hook.map(() => "bottom")]);
        // read as before: the canvas stacks the bottom upwards, so the first line is listed last
        expect([where, captionWordsOf(plan.settings.captions, hook), inReadingOrder(plan.settings.captions, hook)]).toEqual([where, plan.hook, [...hook].reverse()]);
        // the run's track: at the top the hook would hide the balls for a second or more longer
        const track = actionTrackSync(plan.settings, plan.seed, plan.world, plan.timing.clipSec);
        const top = actionCoverSec(captionsAtEdge(plan.settings.captions, hook, "top"), hook, track, plan.timing.clipSec);
        const bottom = actionCoverSec(plan.settings.captions, hook, track, plan.timing.clipSec);
        expect([where, top - bottom >= ACTION_GAIN_SEC, bottom]).toEqual([where, true, 0]);
        // the crew reads it so: every caption in the safe zone, the drawn hook the plan's, nothing over the action left to move
        const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
        const clip = crewClipOfPlan(plan, { run });
        const clarity = clarityOf(clip);
        // (the recipe's own Ball Drop, resolved, ends on its silent settle, which G2 refuses – why its template is hidden – and
        // nothing else; its cliffhanger is cut before it)
        const refused = id === "drop-symphony" && plan.ending === "resolved" ? ["G2"] : [];
        expect([where, clarity.gates.filter((g) => !g.ok).map((g) => g.id), textOverActionSec(clip), drawnHookText(clip)]).toEqual([where, refused, 0, plan.hook]);
        // and the same clip with its texts back at the top owes the Simple score for the action they hide
        const atTop = captionMessagesOf(plan.captionRoles).reduce((caps, m) => captionsAtEdge(caps, m, "top"), plan.settings.captions);
        const back = crewClipOfPlan({ ...plan, settings: { ...plan.settings, captions: atTop } }, { run });
        expect([where, textOverActionSec(back)! >= ACTION_GAIN_SEC]).toEqual([where, true]);
        expect(clarityOf(back).simple.deductions.find((d) => d.id === "textOverAction")?.points, where).toBeGreaterThanOrEqual(2);
        // the link carries the placed captions
        expect(new URL(plan.shareUrl, SITE).searchParams.get("cap"), where).toBeTruthy();
      }
      await breathe();
    }
    // a plan without the search has no run to read: its texts stay at the top, the bot look's place
    const unsearched = dropPlan(1, { search: false });
    expect(unsearched.settings.captions.every((c) => c.position === "top")).toBe(true);
    // the bot look never moves a text
    const bot = planClip(recipeById("drop-symphony")!, 1, "reels", { copy, episode: 3, index: 1 });
    expect(bot.settings.captions.every((c) => c.position === "top")).toBe(true);
  });

  // --- templates --- (step 2's review round 1, 13: the conveyor's first ball rode its belt under "One ball." for half a second)
  it("moves the hook off any action it hides at the top where the bottom hides none; a later text needs a second's gain, as before", () => {
    const plan = dropPlan(1, { search: false });
    const roles = plan.captionRoles;
    const hook = roles.map((r, i) => (r === "hook" ? i : -1)).filter((i) => i >= 0);
    const later = captionMessagesOf(roles).find((m) => roles[m[0]] !== "hook")!;
    const until = plan.timing.clipSec;
    expect([hook.length > 0, !!later]).toEqual([true, true]);
    // balls moving across the square's second and third rows (under the top stack) in one sample, half a second: under ACTION_GAIN_SEC
    const rows = Array.from({ length: 2 * ACTION_GRID }, (_, k) => ACTION_GRID + k);
    const cells = rows.map((c) => c.toString(36).padStart(2, "0")).join("");
    expect(actionCellsOf(cells)).toEqual(rows);
    const once = (atSec: number): ActionTrack => ({ stepSec: ACTION_STEP_SEC, grid: ACTION_GRID, samples: Array.from({ length: Math.ceil(until / ACTION_STEP_SEC) }, (_, k) => (Math.abs((k + 1) * ACTION_STEP_SEC - atSec) < 1e-9 ? cells : "")) });
    const underHook = once(1);
    const atTop = actionCoverSec(captionsAtEdge(plan.settings.captions, hook, "top"), hook, underHook, until);
    const atBottom = actionCoverSec(captionsAtEdge(plan.settings.captions, hook, "bottom"), hook, underHook, until);
    expect([atTop, atBottom, atTop < ACTION_GAIN_SEC]).toEqual([ACTION_STEP_SEC, 0, true]);
    const placed = placeSimpleTexts(plan.settings.captions, roles, underHook, plan.settings, until);
    expect(hook.map((i) => placed[i].position)).toEqual(hook.map(() => "bottom"));
    // read as before, and every other text where it was
    expect([captionWordsOf(placed, hook), roles.flatMap((r, i) => (r === "hook" ? [] : [placed[i].position]))]).toEqual([captionWordsOf(plan.settings.captions, hook), roles.flatMap((r, i) => (r === "hook" ? [] : [plan.settings.captions[i].position]))]);
    // the bottom hiding the action too: no edge is clear, and half a second is no gain
    const low = Array.from({ length: 5 * ACTION_GRID }, (_, k) => 15 * ACTION_GRID + k);
    const both = { ...underHook, samples: underHook.samples.map((x) => (x ? `${x}${low.map((c) => c.toString(36).padStart(2, "0")).join("")}` : x)) };
    expect(actionCellsOf(both.samples[1])).toEqual([...rows, ...low]);
    expect(actionCoverSec(captionsAtEdge(plan.settings.captions, hook, "bottom"), hook, both, until)).toBe(ACTION_STEP_SEC);
    expect(placeSimpleTexts(plan.settings.captions, roles, both, plan.settings, until)).toEqual(plan.settings.captions);
    // a later message hiding the same half second keeps the second's margin (one ball passing once moves no text from edge to edge)
    const laterAt = (Math.floor(plan.settings.captions[later[0]].start / ACTION_STEP_SEC) + 1) * ACTION_STEP_SEC;
    expect(laterAt).toBeLessThan(until);
    const underLater = once(laterAt);
    expect(actionCoverSec(captionsAtEdge(plan.settings.captions, later, "top"), later, underLater, until)).toBe(ACTION_STEP_SEC);
    expect(placeSimpleTexts(plan.settings.captions, roles, underLater, plan.settings, until)).toEqual(plan.settings.captions);
    // the crew's Simple score charges a text only from a second's gain: the hook owes it nothing at either edge
    const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
    for (const captions of [placed, plan.settings.captions]) {
      const clip = crewClipOfPlan({ ...plan, settings: { ...plan.settings, captions } }, { run });
      expect(textOverActionSec({ ...clip, run: { ...clip.run!, action: underHook } })).toBe(0);
    }
  });

  it("puts the conveyor's hook under its square, clear of its first ball on the belt, and never Bullseye's over its dartboard (the page's world, the first plans)", () => {
    const rec = planTemplate("count-conveyor", 1, "reels", { copy, episode: 1, index: 1, world: { width: 800, height: 450 } });
    const hook = rec.captionRoles.map((r, i) => (r === "hook" ? i : -1)).filter((i) => i >= 0);
    const track = actionTrackSync(rec.settings, rec.seed, rec.world, rec.timing.clipSec);
    const top = actionCoverSec(captionsAtEdge(rec.settings.captions, hook, "top"), hook, track, rec.timing.clipSec);
    const bottom = actionCoverSec(rec.settings.captions, hook, track, rec.timing.clipSec);
    expect([hook.map((i) => rec.settings.captions[i].position), top > 0, top < ACTION_GAIN_SEC, bottom]).toEqual([hook.map(() => "bottom"), true, true, 0]);
    const run = runSync(rec.settings, rec.seed, rec.world, rec.recipe, rec.timing.clipSec, rec.payoff.atSec);
    expect(clarityOf(crewClipOfPlan(rec, { run })).gates.filter((g) => !g.ok).map((g) => g.id)).toEqual([]);
    // Bullseye's dartboard lies along the bottom of the square: the hook its run would move there covered it (watched), so its
    // bottom edge is taken and every text stays at the top, over the launcher, as before
    const aim = planTemplate("aim-bullseye", 1, "reels", { copy, episode: 1, index: 1, world: { width: 800, height: 450 } });
    expect([bottomEdgeFree(aim.settings), aim.settings.captions.map((c) => c.position)]).toEqual([false, aim.settings.captions.map(() => "top")]);
  });

  it("never moves a text where the mode draws something of its own along the bottom of the square", () => {
    // (balls moving in the middle of the square's third row, under the hook, the whole clip: cells 49 and 50 of the 20 × 20)
    const track: ActionTrack = { stepSec: 0.5, grid: 20, samples: Array.from({ length: 40 }, () => "1d1e") };
    expect(actionCellsOf("1d1e")).toEqual([49, 50]);
    const plan = dropPlan(1, { search: false });
    // (the hook moves to the bottom where the bottom is free)
    expect(placeSimpleTexts(plan.settings.captions, plan.captionRoles, track, plan.settings, 20).filter((c) => c.position === "bottom").length).toBeGreaterThan(0);
    for (const s of [{ ...plan.settings, mode: "fightLeague" as const }, { ...plan.settings, mode: "multipliers" as const }, { ...plan.settings, loopHud: true }, { ...plan.settings, mode: "classic" as const, ringTimer: true }]) {
      expect(bottomEdgeFree(s), `${s.mode} ${s.loopHud}`).toBe(false);
      expect(placeSimpleTexts(plan.settings.captions, plan.captionRoles, track, s, 20)).toEqual(plan.settings.captions);
    }
  });

  it("keeps the action track small and exact: cells of the square in base 36, read back as written", () => {
    const plan = planTemplate("line-up-pendulum", 1, "reels", { copy, search: false });
    const track = actionTrackSync(plan.settings, plan.seed, plan.world, 5);
    expect(isActionTrack(track)).toBe(true);
    expect([track.stepSec, track.grid, track.samples.length]).toEqual([ACTION_STEP_SEC, ACTION_GRID, 10]);
    for (const sample of track.samples) {
      const cells = actionCellsOf(sample);
      expect(cells.every((c, k) => Number.isInteger(c) && c >= 0 && c < ACTION_GRID * ACTION_GRID && (k === 0 || c > cells[k - 1]))).toBe(true);
    }
    // the pendulums hang from a bar near the top: every bob moves in the upper half of the square, none at its bottom
    const rows = track.samples.flatMap((s) => actionCellsOf(s).map((c) => Math.floor(c / ACTION_GRID)));
    expect(rows.length).toBeGreaterThan(0);
    expect(Math.max(...rows)).toBeLessThan(ACTION_GRID * 0.6);
    // the same seed, the same track; a malformed sample reads as none
    expect(actionTrackSync(plan.settings, plan.seed, plan.world, 5)).toEqual(track);
    expect([actionCellsOf("0"), actionCellsOf("zz!x")]).toEqual([[], []]);
    expect(actionUnder(track, 0, { left: 0, top: 0, right: 1, bottom: 1 })).toBe(actionCellsOf(track.samples[0]).length > 0);
  });
});

// --- templates --- (AI studio step 2, its foundations) the two strategies no playbook recipe uses (lib/bot/outcomeStrategy.ts), a
// binding's own settings with its outcome's context flag on, and the shrink-only experimental table – each strategy proven on one
// binding the planner plans while it is not yet offered
describe("the outcome and atEnd strategies, a binding's own settings and the experimental table", () => {
  /**
   * The experimental table as this release has it: 19 of the 32 bindings without a recipe. Shrink only – a binding leaves the table
   * (and may leave this list) when its planning acceptance passes; one that joins the table fails here.
   */
  // (--- templates --- AI studio step 3: five of group A's trial bindings left it, planned on 3 of 4 seeds on every platform and
  // watched; Paint stays, its run ending at its fill, Spiral Glass, its own question drawn over the spiral, and the Journey, its
  // own banners, mini-map and clock)
  // (--- templates --- AI studio step 4: seven of group B left it, planned on 3 of 4 seeds on every platform and watched; Merge Ring
  // stays, with its own question under the ring)
  // (--- templates --- AI studio step 4b: the Journey and Spiral Glass left it, their own overlays switched off in the Simple look)
  // (--- templates --- AI studio step 5: nine of group C left it, planned on 3 of 4 seeds on every platform and watched; Beat Runner
  // stays, its first note 1.5 s in, and Beat Drop and the Sound Vortex, a HUD and a title of their own under the hook)
  // (--- templates --- AI studio step 6: the Drawing Machine and Mode Lab left it, planned on 3 of 4 seeds on every platform and
  // watched; Lines and Circle Illusion stay, with what was measured and watched)
  // (--- templates --- studio round 1, 10 and 11: three readied before joined it after a review, each with what was measured and
  // watched – Perfect Fit, its box full for a flash; Beat Machines and the Wave Tank, nothing standing out at their payoff)
  // (--- templates --- studio2 review round 2, 17: Bouncing Shapes joined it after a review, its payoff a faded shape the other one outshines)
  const EXPERIMENTAL_PINNED: readonly ModeId[] = ["paint", "mergeRing", "paddle", "beatDrop", "runner", "vortex", "lines", "illusion", "perfectFit", "beatMachine", "waveTank", "box"];
  /** A seeded context as the planner hands a recipe one. */
  const ctxOf = (seed: number, payoffTarget = 12.75): RecipeContext => ({ rng: seededRandom(seed), bucket: "short", ending: "resolved", payoffTarget, roster: SERIES_ROSTER, planSeed: seed });

  it("keeps the experimental table shrink-only: hidden, never ready, with its reason; an outcome only its own search finds keeps a binding in it", () => {
    const table = Object.keys(EXPERIMENTAL) as ModeId[];
    for (const mode of table) expect(EXPERIMENTAL_PINNED, `${mode} joined the experimental table`).toContain(mode);
    for (const b of BINDINGS) {
      const reason = EXPERIMENTAL[b.mode];
      if (reason === undefined) {
        expect([b.mode, b.tier === "experimental"]).toEqual([b.mode, false]);
        continue;
      }
      expect([b.mode, b.tier, b.ready, reason.length > 20]).toEqual([b.mode, "experimental", false, true]);
      for (const v of b.variants) {
        expect([v.id, templateById(v.id)!.ready, templateRecipeById(v.id)]).toEqual([v.id, false, undefined]);
        expect(() => planTemplate(v.id, 1, "reels", { copy, search: false }), v.id).toThrow(/ready template/);
      }
    }
    expect(BINDINGS.filter((b) => b.tier === "proven").every((b) => EXPERIMENTAL[b.mode] === undefined)).toBe(true);
    expect(readyTemplates("all").every((t) => EXPERIMENTAL[t.mode] === undefined)).toBe(true);
    // the outcomes the finder searches over settings, not seeds: each bound one has a seed's moment, read off a run of its own (---
    // templates --- AI studio step 3: Brick Smash's first smash and Perfect Fit's first box full; step 5: Chord Stars' close, Focus
    // Shot's convergence, Beat Machines' phrase and the vortex's last ring, their settings drawn as the finder would search them)
    const ownSearch = BINDINGS.filter((b) => !strategyCanPlan(b));
    expect(ownSearch.map((b) => b.mode)).toEqual([]);
    for (const mode of ["beatMachine", "ellipseFoci", "starChords", "vortex"] as const) expect([mode, outcomeStrategyPlans(MODE_TEMPLATES[mode].outcome), OWN_RUN_MOMENTS[MODE_TEMPLATES[mode].outcome!] !== undefined]).toEqual([mode, true, true]);
    // every other bound outcome has its seed's moment: the finder's own run's, or a run of its own
    for (const b of BINDINGS.filter((x) => x.strategy === "outcome" && strategyCanPlan(x))) expect([b.mode, OUTCOME_MOMENTS[b.outcome!] !== undefined || OWN_RUN_MOMENTS[b.outcome!] !== undefined]).toEqual([b.mode, true]);
    expect(Object.keys(OWN_RUN_MOMENTS).sort()).toEqual(["bricks-cleared-by", "converge-on-beat", "most-on-floor", "no-tube-conflict", "ring-on-bar", "star-set"]);
    // no playbook recipe times its payoff with a template's own strategy
    for (const r of RECIPES) expect(["lastNote", "outcome", "atEnd"], r.id).not.toContain(r.strategy);
  });

  it("switches on the context flag every bound outcome needs: each outcome is there to find on its binding's own settings, never on the defaults alone", () => {
    const FLAG_MODES: Record<OutcomeFlag, ModeId> = { growFinish: "grow", dpFan: "doublePendulum", bmMarbles: "beatMachine", vortexRings: "vortex", pfPento: "perfectFit", ringEscape: "classic", colourSortSettles: "colourSort" };
    for (const [flag, mode] of Object.entries(FLAG_MODES) as [OutcomeFlag, ModeId][]) {
      const on = outcomeContextOfSettings({ ...defaultSettings(mode), ...OUTCOME_FLAG_SETTINGS[flag] } as SimulatorSettings);
      expect([flag, outcomeFlagHolds(flag, on)]).toEqual([flag, true]);
    }
    // the ones the defaults leave off
    for (const flag of ["growFinish", "dpFan", "vortexRings", "ringEscape"] as const) expect([flag, outcomeFlagHolds(flag, outcomeContextOfSettings(defaultSettings(FLAG_MODES[flag])))]).toEqual([flag, false]);
    // (--- finales-in-clip --- the page plays the ring waves: --- pace-as-look --- its start look, where their flag holds; the stagger,
    // the link base again, leaves it off)
    expect(outcomeFlagHolds("vortexRings", outcomeContextOfSettings(startSettings("vortex")))).toBe(true);
    expect(outcomeFlagHolds("vortexRings", outcomeContextOfSettings({ ...defaultSettings("vortex"), vxRelease: "stagger" }))).toBe(false);
    expect(outcomeFlagHolds("colourSortSettles", outcomeContextOfSettings({ ...defaultSettings("colourSort"), csRule: "bothWaysNotOwn" }))).toBe(false);
    const bound = BINDINGS.filter((b) => b.outcome);
    expect(bound.length).toBe(15);
    // (--- templates --- AI studio step 3: and the variants that play an outcome of their own – Classic's ring-at, Grow's fills-by)
    const variantsBound = BINDINGS.flatMap((b) => b.variants.filter((v) => v.own?.outcome).map((v) => variantBinding(b, v)));
    expect(variantsBound.map((b) => [b.mode, b.outcome, b.needs])).toEqual([["classic", "ring-at", "ringEscape"], ["grow", "fills-by", "growFinish"]]);
    for (const b of [...bound, ...variantsBound]) {
      for (const seed of [1, 2, 3, 4]) {
        const s = { ...defaultSettings(b.mode), ...ownSettingsOf(b)(ctxOf(seed)) } as SimulatorSettings;
        const context = outcomeContextOfSettings(s);
        expect([b.mode, seed, availableOutcomes(b.mode, context).includes(b.outcome!)]).toEqual([b.mode, seed, true]);
        if (b.needs) expect([b.mode, outcomeFlagHolds(b.needs, context)]).toEqual([b.mode, true]);
      }
    }
    // (the chaos fan's split, Grow's fill and the ring waves' bar line are not there on the defaults)
    expect(availableOutcomes("doublePendulum", outcomeContextOfSettings(defaultSettings("doublePendulum")))).not.toContain("diverges-at");
    expect(availableOutcomes("vortex", outcomeContextOfSettings(defaultSettings("vortex")))).not.toContain("ring-on-bar");
  });

  it("lays a binding's own settings out in order: its seeded generator (else its patch), its outcome's flag on top, its tune, an atEnd clip's length, its mode", () => {
    // (--- templates --- AI studio step 5: the chaos fan draws its own settings now; without its generator its patch lays them out)
    const fan = { ...MODE_TEMPLATES.doublePendulum, generate: undefined, patch: { dpFan: false, dpFanCount: 9 } };
    expect(ownSettingsOf(fan)(ctxOf(1))).toEqual({ dpFan: true, dpFanCount: 9, mode: "doublePendulum" });
    // (--- templates --- AI studio step 4: the Wave Tank's atEnd binding, the conveyor's ends on its own run's end now)
    const drawn = { ...MODE_TEMPLATES.waveTank, patch: { wtSpacing: 99 }, generate: (ctx: RecipeContext) => ({ wtSpacing: 20 + 10 * Math.floor(ctx.rng() * 3) }) };
    const a = ownSettingsOf(drawn)(ctxOf(5, 17));
    expect(a).toEqual(ownSettingsOf(drawn)(ctxOf(5, 17)));
    expect([a.mode, a.recordingDuration, [20, 30, 40].includes(a.wtSpacing as number)]).toEqual(["waveTank", 20, true]);
    // (--- templates --- AI studio step 3: Shatter draws its own settings now; --- AI studio step 4: the Maze too; step 5: Spinning
    // Hoops too, Beat Runner has neither)
    expect(ownSettingsOf({ ...MODE_TEMPLATES.runner, tune: { ballSpeed: 450 } })(ctxOf(1))).toEqual({ ballSpeed: 450, mode: "runner" });
    // the defaults, where a binding has neither
    expect(ownSettingsOf(MODE_TEMPLATES.runner)(ctxOf(1))).toEqual({ mode: "runner" });
    // a seeded generator draws under its tune: the tune's value wins, every other number is the draw's
    const shatter = ownSettingsOf(MODE_TEMPLATES.shatter)(ctxOf(1));
    expect(ownSettingsOf({ ...MODE_TEMPLATES.shatter, tune: { ballSpeed: 450 } })(ctxOf(1))).toEqual({ ...shatter, ballSpeed: 450 });
  });

  it("adapts a binding without a recipe: its own settings inside RANGES and canonical, its mode, its strategy and outcome, its format's family and copy key", () => {
    const own = allTemplates().filter((t) => t.binding.variants.find((v) => v.id === t.id)!.recipe === null);
    // (the 33 bindings without a recipe – --- song-ring --- 32 before Song Ring's – and – --- templates --- AI studio step 3 – two variants
    // of proven ones that play their own way; --- templates --- AI studio step 6: Mode Lab's binding has a variant per catalog game)
    // (--- sand-plate --- 34 with Sand Plate's)
    expect(own.length).toBe(34 + (BLUEPRINT_CATALOG_IDS.length - 1) + OWN_VARIANTS.length);
    for (const t of own) {
      const b = variantBinding(t.binding, t.binding.variants.find((v) => v.id === t.id));
      const r = plannedRecipe(t);
      expect([t.id, r === null]).toEqual([t.id, !strategyCanPlan(b)]);
      // (--- templates --- AI studio step 6: a variant's own family wins – a Mode Lab game's series is the game's)
      expect([t.id, t.family]).toEqual([t.id, b.family ?? t.format.family]);
      if (!r) continue;
      expect([r.id, r.modes, r.strategy, r.outcome, r.copyKey, r.family, r.wraps]).toEqual([t.id, [t.mode], b.strategy, b.outcome, t.format.copyKey, t.family, undefined]);
      expect([t.id, r.endings!.every((e) => t.format.endings.includes(e))]).toEqual([t.id, true]);
      if (r.strategy === "atEnd") expect([t.id, r.endings, r.buckets]).toEqual([t.id, ["resolved"], AT_END_BUCKETS]);
      for (const bucket of LENGTH_BUCKETS) {
        for (const seed of [1, 2]) {
          const plan = planClip(r, seed * 7919 + bucket.length, "reels", { copy, bucket, search: false, look: "simple", template: t.id });
          const s = plan.settings;
          const where = `${t.id}/${bucket}/${seed}`;
          expect(rangeViolations(s), where).toEqual([]);
          expect([where, s.mode, plan.template, plan.recipe]).toEqual([where, t.mode, t.id, t.id]);
          expect(sameSettings(presetToSettings(s), s), where).toBe(true);
          for (const c of s.captions) expect(sanitizeCaption(c), where).toEqual(c);
          if (b.needs) expect([where, outcomeFlagHolds(b.needs, outcomeContextOfSettings(s))]).toEqual([where, true]);
        }
      }
    }
    // a wrapped recipe's template adapts as before, whatever is offered: the same plan as the offered template's
    const classic = plannedRecipe(templateById("get-out-classic")!)!;
    expect(JSON.stringify(planClip(classic, 3, "reels", { copy, search: false, look: "simple", template: "get-out-classic" }))).toBe(JSON.stringify(planTemplate("get-out-classic", 3, "reels", { copy, search: false })));
    expect(plannedRecipe(templateById("who-wins-race")!)!.wraps).toBe("square-race");
  });

  it("proves the outcome strategy on Shatter's binding (escapes-at): the payoff is the run's first escape, inside the band or 0.5-1 s after the cut, on 3 of 4 plan seeds", async () => {
    const t = templateById("get-out-shatter")!;
    // (--- templates --- AI studio step 3: offered now, cut before its escape – the run ends with it; the strategy is proven on both
    // endings here, the template's recipe asked for the resolved one too)
    expect([t.ready, t.binding.tier, templateRecipeById(t.id)?.endings]).toEqual([true, "trial", ["cliffhanger"]]);
    const r = { ...plannedRecipe(t)!, endings: ["resolved", "cliffhanger"] as const };
    expect([r.strategy, r.outcome, r.endings]).toEqual(["outcome", "escapes-at", ["resolved", "cliffhanger"]]);
    let found = 0;
    const endings = new Set<string>();
    for (const seed of [1, 2, 3, 4]) {
      const options = { copy, look: "simple" as const, template: t.id, episode: 3, index: seed };
      const plan = planClip(r, seed, "shorts", options);
      const where = `shatter/${seed}`;
      expect(JSON.stringify(planClip(r, seed, "shorts", options)), where).toBe(JSON.stringify(plan));
      // the finder's own run of the seed, followed over its whole horizon: its first escape is the payoff
      const horizon = 25;
      const request = finderRequestOfSettings(plan.settings, plan.world, horizon);
      const run = simulateOutcomeRun(plan.seed, request, strategyOutcome("escapes-at", horizon));
      expect([where, run.firstEscapeMs >= 0]).toEqual([where, true]);
      expect(plan.payoff.atSec, where).toBeCloseTo(run.firstEscapeMs / 1000, 9);
      // the score's run reads the same moment (lib/insights/score.ts: the strategy with its outcome)
      const facts = simulateFacts(request, plan.seed, { strategy: "outcome", outcome: "escapes-at" }, horizon);
      expect([where, facts.outcomeRun!.kind, facts.firstEscapeSec]).toEqual([where, "escapes-at", run.firstEscapeMs / 1000]);
      expect(payoffSecOf(r, plan.settings, facts), where).toBeCloseTo(plan.payoff.atSec!, 9);
      if (!plan.timing.found) continue;
      found++;
      endings.add(plan.ending);
      if (plan.ending === "resolved") {
        expect([where, plan.payoff.position! >= PAYOFF_BAND.from - 1e-9 && plan.payoff.position! <= PAYOFF_BAND.accept + 1e-9]).toEqual([where, true]);
      } else {
        // a cut clip ends before the escape, 0.5-1 s before it
        expect([where, plan.payoff.cutGapSec! >= CLIFF_GAP_SEC.min - 1e-9 && plan.payoff.cutGapSec! <= CLIFF_GAP_SEC.max + 1e-9, plan.payoff.atSec! > plan.timing.recordingDuration]).toEqual([where, true, true]);
      }
      await breathe();
    }
    expect(found).toBeGreaterThanOrEqual(3);
    expect(endings).toEqual(new Set(["resolved", "cliffhanger"]));
    // the finder is asked for the outcome around the payoff target, as far either way as the bucket's payoffs reach
    const w = payoffWindow(10, "short", "resolved");
    const reach = bucketPayoffSec("short", "resolved");
    expect([w.atSec, w.atSec - w.toleranceSec <= reach.fromSec + 1e-9, w.atSec + w.toleranceSec >= reach.toSec - 1e-9]).toEqual([10, true, true]);
    expect(strategyOutcome("escapes-at", 20, w)).toEqual({ kind: "escapes-at", clipSec: 20, atSec: 10, toleranceSec: w.toleranceSec });
    expect(strategyOutcome("sorted-by", 20, w)).toEqual({ kind: "sorted-by", clipSec: 20, atSec: 10 + w.toleranceSec });
    expect(strategyOutcome("winner", 20, w)).toEqual({ kind: "winner", clipSec: 20 });
    // a winner's moment: a battle's verdict at its end, else the team out first
    expect(OUTCOME_MOMENTS.winner!.ms({ mode: "territory", durationMs: 30000, finished: true, firstEscapeMs: -1, teams: [] })).toBe(30000);
    expect(OUTCOME_MOMENTS.winner!.ms({ mode: "classic", durationMs: 30000, finished: true, firstEscapeMs: 8000, teams: [] })).toBe(8000);
  });

  it("proves the atEnd strategy on Lines' binding (planned, not yet offered: --- templates --- AI studio step 4, the conveyor ends on its own): the payoff is the clip's last 1.5 s, resolved, in the short and standard lengths", () => {
    const t = templateById("reveal-lines")!;
    expect([t.ready, t.binding.tier, templateRecipeById(t.id)]).toEqual([false, "experimental", undefined]);
    const r = plannedRecipe(t)!;
    expect([r.strategy, r.endings, r.buckets]).toEqual(["atEnd", ["resolved"], ["short", "standard"]]);
    for (const platform of ["reels", "shorts"] as const) {
      for (const seed of [1, 2, 3, 4]) {
        const plan = planClip(r, seed, platform, { copy, look: "simple", template: t.id, episode: 3, index: seed, ending: seed % 2 ? "cliffhanger" : "auto" });
        const where = `lines/${platform}/${seed}`;
        expect([where, plan.ending, plan.timing.found, AT_END_BUCKETS.includes(plan.bucket)]).toEqual([where, "resolved", true, true]);
        expect([where, plan.timing.clipSec, plan.settings.recordingDuration]).toEqual([where, plan.timing.recordingDuration, plan.timing.recordingDuration]);
        expect(plan.payoff.atSec, where).toBeCloseTo(plan.timing.recordingDuration - AT_END_SEC, 9);
        expect([where, plan.payoff.position! >= PAYOFF_BAND.from - 1e-9 && plan.payoff.position! <= PAYOFF_BAND.accept + 1e-9]).toEqual([where, true]);
        // analytic: one seed a settings draw, the run followed to its first sound only
        expect(plan.timing.seedsTested, where).toBeLessThanOrEqual(3);
        const facts = simulateFacts(finderRequestOfSettings(plan.settings, plan.world, 20), plan.seed, { strategy: "atEnd" }, 20);
        expect([where, facts.finishSec, payoffSecOf(r, plan.settings, facts)]).toEqual([where, -1, plan.payoff.atSec]);
      }
    }
    // a long clip is never asked of it: its payoff would come at 97.5 % and later, past the band
    expect(planClip(r, 1, "reels", { copy, bucket: "long", search: false, look: "simple", template: t.id }).bucket).not.toBe("long");
    const s = defaultSettings("lines");
    expect(clipTiming(r, { ...s, recordingDuration: 60 }, null, "resolved", "long")).toMatchObject({ payoffSec: 58.5, clipSec: 60, accepted: false });
    expect(clipTiming(r, { ...s, recordingDuration: 15 }, null, "resolved", "short")).toMatchObject({ payoffSec: 13.5, clipSec: 15, accepted: true });
    expect(clipTiming(r, { ...s, recordingDuration: 15 }, null, "cliffhanger", "short").accepted).toBe(false);
    // the clip's length comes from the payoff target: the clip it is 85 % of, whole seconds, the recording's least at least
    expect([atEndRecordingSec(12.75), atEndRecordingSec(17), atEndRecordingSec(1)]).toEqual([15, 20, RANGES.recordingDuration.min]);
  });
});

// --- templates --- (AI studio step 3) group A: the get-out, smash and fill bindings with their own settings, Classic's one ring and
// Grow's fill that ends the run, and Glass Smash's hook kept clear of the mode's own STAGE banners (the studio's first known gap)
describe("group A: Shatter, Color Match, Target, Brick Smash, Perfect Fit and Classic's one ring", () => {
  // (--- templates --- studio round 1, 10: Perfect Fit hidden, its box full for a flash only: the test after the next one)
  const GROUP_A = ["get-out-shatter", "get-out-color-match", "smash-target", "smash-brick-rebuild", "get-out-classic-ring"];

  it("offers every one of them, in its format's words, its outcome there to find on its own settings; the same inputs plan the same JSON (one platform a seed, rotating)", async () => {
    for (const id of GROUP_A) {
      const t = templateById(id)!;
      const r = templateRecipeById(id)!;
      expect([id, t.ready, r.formatCopy, r.wraps]).toEqual([id, true, true, undefined]);
      const b = variantBinding(t.binding, t.binding.variants.find((v) => v.id === id));
      const platforms = platformsOf(id);
      for (const seed of [1, 2, 3, 4]) {
        const platform = platforms[(seed - 1) % platforms.length];
        const options = { copy, episode: 3, index: seed };
        const plan = planTemplate(id, seed, platform, options);
        const where = `${id}/${platform}/${seed}`;
        expect(JSON.stringify(planTemplate(id, seed, platform, options)), where).toBe(JSON.stringify(plan));
        expect(rangeViolations(plan.settings), where).toEqual([]);
        if (b.outcome) expect([where, availableOutcomes(t.mode, outcomeContextOfSettings(plan.settings)).includes(b.outcome)]).toEqual([where, true]);
      }
      await breathe();
    }
    // the bot's own plans are untouched: no template of group A is a recipe, and none plays a recipe's mode but Classic's ring
    expect(GROUP_A.filter((id) => RECIPES.some((r) => r.modes.includes(templateById(id)!.mode)))).toEqual(["get-out-classic-ring"]);
  });

  it("reads each payoff where the run shows it: the box full and Journey's HOME as the claim's facts, Spiral Glass's clear 2 s before its run's end", () => {
    expect(FILL_OUTCOMES).toEqual(["fills-by", "most-on-floor"]);
    // Perfect Fit (hidden since studio round 1, 10): the first box full is the payoff and the fill the crew's claim reads
    const fit = planClip(plannedRecipe(templateById("fill-perfect-fit")!)!, 1, "reels", { copy, look: "simple", template: "fill-perfect-fit", episode: 3, index: 1 });
    const horizon = fit.timing.clipSec + 2;
    const facts = simulateFacts(finderRequestOfSettings(fit.settings, fit.world, horizon), fit.seed, { strategy: "outcome", outcome: "most-on-floor" }, horizon);
    expect([facts.fillSec > 0, facts.fillSec]).toEqual([true, facts.outcomeRun!.atSec]);
    expect(fit.payoff.atSec).toBeCloseTo(facts.fillSec, 9);
    // Journey (its own overlay off in the Simple look): HOME, then 1.8 s of celebration before its run ends (Glass Smash's), so a resolved clip shows it
    const home = planClip(plannedRecipe(templateById("get-out-journey")!)!, 1, "reels", { copy, look: "simple", template: "get-out-journey", episode: 3, index: 1, ending: "resolved" });
    const jh = home.timing.clipSec + 3;
    const journey = simulateFacts(finderRequestOfSettings(home.settings, home.world, jh), home.seed, { strategy: "finish" }, jh);
    expect([home.ending, journey.homeSec > 0, journey.finishSec - journey.homeSec > 1.5]).toEqual(["resolved", true, true]);
    expect(home.payoff.atSec).toBeCloseTo(journey.homeSec, 9);
    // Spiral Glass (its own overlay off in the Simple look): GLASS CLEARED 2 s before the run finishes
    const spiral = planClip(plannedRecipe(templateById("smash-spiral-glass")!)!, 1, "reels", { copy, look: "simple", template: "smash-spiral-glass", episode: 3, index: 1, ending: "resolved" });
    const sh = spiral.timing.clipSec + 3;
    const sg = simulateFacts(finderRequestOfSettings(spiral.settings, spiral.world, sh), spiral.seed, { strategy: "finish" }, sh);
    expect(spiral.payoff.atSec).toBeCloseTo(sg.finishSec - 2, 9);
    // a run of its own reads Brick Smash's first smash (bricks-cleared-by) and loops on: no end of its own
    const brick = planTemplate("smash-brick-rebuild", 1, "reels", { copy, episode: 3, index: 1 });
    const own = outcomeRunOf(finderRequestOfSettings(brick.settings, brick.world, brick.timing.clipSec + 2), brick.seed, "bricks-cleared-by", brick.timing.clipSec + 2);
    expect([own.facts.atSec > 0, own.facts.endSec, own.summary.finished]).toEqual([true, null, false]);
  });

  // --- templates --- (studio round 1, 10) the full box on screen for a flash before it bursts, its "Full!" before the box was full, while
  // G2 passed on the 1.4 s between the payoff and the clip's end: the payoff's state held is what G2 reads now
  it("keeps Perfect Fit experimental until a review watches its renders again, though its box is held 0.85 s now and G2 passes the payoff's state held", () => {
    expect(EXPERIMENTAL.perfectFit).toMatch(/0\.15 s flash.*0\.8 s G2 asks.*0 of 12 plans.*held 0\.85 s now.*G2 passes/); // (--- finales-in-clip --- its history and the hold now)
    const t = templateById("fill-perfect-fit")!;
    expect([t.ready, t.binding.tier, templateRecipeById(t.id)]).toEqual([false, "experimental", undefined]);
    const r = plannedRecipe(t)!;
    for (const [seed, platform] of [[1, "reels"], [2, "tiktok"], [3, "shorts"]] as const) {
      const plan = planClip(r, seed, platform, { copy, look: "simple", template: t.id, episode: 3, index: seed });
      const where = `${platform}/${seed}`;
      const clip = crewClipOfPlan(plan, { run: runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec) });
      // seconds of clip after the payoff, the box full for 0.85 s of them (--- finales-in-clip --- the hold, a 0.15 s flash before)
      // (the payoff is the first frame the box is full: the hold's 0.85 s from its landing, less the frame's part already gone)
      const held = payoffHoldSec(clip)!;
      expect([where, plan.timing.clipSec - plan.payoff.atSec! >= CLARITY.shownAfterPayoffSec, held >= CLARITY.shownAfterPayoffSec && held <= 0.85 + 1e-9]).toEqual([where, true, true]);
      const g2 = clarityOf(clip).gates.find((g) => g.id === "G2")!;
      expect([where, g2.problems]).toEqual([where, []]);
      // and its words, where a look draws them, start on the payoff's own half second: before it only by less than half their
      // entrance (PAYOFF_WORDS_LEAD_SEC), never a whole half second early as the floored start had them
      const words = plan.settings.captions.filter((_, i) => plan.captionRoles[i] === "payoff");
      for (const c of words) expect([where, c.start, c.start >= plan.payoff.atSec! - PAYOFF_WORDS_LEAD_SEC - 1e-9]).toEqual([where, simplePayoffHalf(plan.payoff.atSec!), true]);
    }
    // a clip of another mode holds its payoff to its end, as far as the crew can tell
    const grow = planTemplate("fill-grow", 1, "shorts", { copy, episode: 3, index: 1 });
    expect(payoffHoldSec(crewClipOfPlan(grow))).toBeNull();
  });

  it("keeps Paint experimental and Grow's fill that ends its run hidden, with their reasons: the run ends at the fill, so a resolved clip shows it for the recorder's 0.5 s (G2)", () => {
    expect(EXPERIMENTAL.paint).toMatch(/95 %.*0\.5 s.*G2/);
    // (--- templates --- AI studio step 4b: the two hidden after watching their render left the table once a setting switched off
    // what they draw of their own, which the Simple look does: tests below, "the overlay switches")
    expect([EXPERIMENTAL.spiralGlass, EXPERIMENTAL.journey]).toEqual([undefined, undefined]);
    const grow = templateById("fill-grow-fills")!;
    expect([grow.ready, grow.binding.ready, grow.binding.variants.find((v) => v.id === grow.id)!.hidden]).toEqual([false, true, expect.stringMatching(/0\.5 s.*G2/)]);
    // the reasons still hold (when they no longer do, they may be shown): every plan fails G2, timed by the fill that ends the run
    for (const id of ["fill-paint", "fill-grow-fills"]) {
      const r = plannedRecipe(templateById(id)!)!;
      for (const seed of [1, 2]) {
        const plan = planClip(r, seed, "reels", { copy, look: "simple", template: id, episode: 3, index: seed });
        const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
        const g2 = clarityOf(crewClipOfPlan(plan, { run })).gates.find((g) => g.id === "G2")!;
        expect([id, seed, plan.ending, g2.ok]).toEqual([id, seed, "resolved", false]);
      }
    }
  });

  it("keeps Glass Smash's hook clear of its STAGE banners: the hook takes the bottom, and the crew's G5 fails a text drawn over a banner", () => {
    for (const seed of [1, 2]) {
      const plan = planTemplate("get-out-glass", seed, "reels", { copy, episode: 3, index: seed });
      const where = `glass/${seed}`;
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const track = run.action!;
      // the run's track keeps the banners it shows: STAGE 1 from the first frame, the next as each stage begins
      expect([where, isActionTrack(track), track.banners?.length, actionCellsOf(track.banners![0]).length > 0]).toEqual([where, true, track.samples.length, true]);
      const hook = plan.captionRoles.flatMap((r, i) => (r === "hook" ? [i] : []));
      expect([where, hook.map((i) => plan.settings.captions[i].position)]).toEqual([where, hook.map(() => "bottom")]);
      expect([where, bannerCoverSec(plan.settings.captions, hook, track, plan.timing.clipSec)]).toEqual([where, 0]);
      const clip = crewClipOfPlan(plan, { run });
      expect([where, clarityOf(clip).gates.find((g) => g.id === "G5")!.problems]).toEqual([where, []]);
      // the same clip with its hook back at the top: two texts stacked, which G5 fails
      const atTop = crewClipOfPlan({ ...plan, settings: { ...plan.settings, captions: captionsAtEdge(plan.settings.captions, hook, "top") } }, { run });
      expect([where, bannerCoverSec(atTop.captions, hook, track, plan.timing.clipSec) >= 1]).toEqual([where, true]);
      expect([where, clarityOf(atTop).gates.find((g) => g.id === "G5")!.problems]).toEqual([where, ["readableOverBanner"]]);
    }
    // only the modes that draw a banner of their own text keep the banners: every other mode's track is as it was
    // (--- templates --- AI studio step 6: and Mode Lab's title block, the game's name and counters the whole run)
    expect([...BANNER_MODES]).toEqual(["glass", "journey", "blueprint"]);
    const pendulum = planTemplate("line-up-pendulum", 1, "reels", { copy, search: false });
    expect("banners" in actionTrackSync(pendulum.settings, pendulum.seed, pendulum.world, 3)).toBe(false);
    expect([isActionTrack({ stepSec: 0.5, grid: 20, samples: [""], banners: [1] }), isActionTrack({ stepSec: 0.5, grid: 20, samples: [""], banners: [""] })]).toEqual([false, true]);
  });
});

// --- templates --- (AI studio step 4) group B: the count, who-wins and aim bindings with their own settings, each timed by its run's
// own moment, and Merge Ring and the square race kept hidden with what was measured
describe("group B: the conveyor, the Maze, Territory, Land Claim, Bullseye and Bouncing Shapes", () => {
  const GROUP_B = ["count-conveyor", "who-wins-maze", "who-wins-territory", "who-wins-land-claim", "aim-bullseye"];
  /** --- conveyor-all-out --- (Lane E, E6 review) The seconds a conveyor plan's last ball rides off after its ALL OUT! (its own run). */
  const conveyorRideOffSec = (plan: { settings: SimulatorSettings; world?: { width: number; height: number }; seed: number }, horizon: number): number => {
    const request = finderRequestOfSettings(plan.settings, plan.world, horizon);
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, plan.seed);
    for (let i = 0; i < horizon * 60 && !engine.isSimulationFinished(); i++) engine.update(1000 / 60, 0);
    const v = engine.getConveyorView();
    expect([v.finished, v.outAtMs >= 0, v.doneAtMs >= v.outAtMs]).toEqual([true, true, true]);
    return (v.doneAtMs - v.outAtMs) / 1000;
  };

  it("offers every one of them, in its format's words or a hook of its own, its outcome there to find on its own settings; the same inputs plan the same JSON (one platform a seed, rotating)", async () => {
    expect(GROUP_B.map((id) => templateById(id)!.mode)).toEqual([...GROUP_B_READY]);
    for (const id of GROUP_B) {
      const t = templateById(id)!;
      const r = templateRecipeById(id)!;
      expect([id, t.ready, t.binding.tier, r.formatCopy, r.wraps]).toEqual([id, true, "trial", true, undefined]);
      const platforms = platformsOf(id);
      for (const seed of [1, 2, 3, 4]) {
        const platform = platforms[(seed - 1) % platforms.length];
        const options = { copy, episode: 3, index: seed };
        const plan = planTemplate(id, seed, platform, options);
        const where = `${id}/${platform}/${seed}`;
        expect(JSON.stringify(planTemplate(id, seed, platform, options)), where).toBe(JSON.stringify(plan));
        expect(rangeViolations(plan.settings), where).toEqual([]);
        if (t.binding.outcome) expect([where, availableOutcomes(t.mode, outcomeContextOfSettings(plan.settings)).includes(t.binding.outcome)]).toEqual([where, true]);
      }
      await breathe();
    }
    // the who-wins ones stay in the battle family, out of the default menus as the daily bot's battles
    expect(GROUP_B.filter((id) => templateById(id)!.family === "battle")).toEqual(["who-wins-maze", "who-wins-territory", "who-wins-land-claim"]);
    expect(readyTemplates().map((t) => t.id).filter((id) => GROUP_B.includes(id)).sort()).toEqual(["aim-bullseye", "count-conveyor"]);
    // the bot's own plans are untouched: no mode of group B is a recipe's (the maze race plays Classic)
    expect(GROUP_B.filter((id) => RECIPES.some((r) => r.modes.includes(templateById(id)!.mode)))).toEqual([]);
  });

  it("times each by its run's own moment: the first bullseye, the first shape at zero, GAME OVER and the last ball out, and the maze's first one out", () => {
    // (--- templates --- AI studio step 6: and a Mode Lab game's finish rule, group D's tests below)
    expect([...MARK_MODES]).toEqual(["bullseye", "box", "mergeRing", "paddle", "conveyor", "blueprint"]);
    // the run's end after its mark (s): GAME OVER and the last ball out end the run; a bullseye and a shape at zero leave it going on
    const holds: Record<string, number | null> = { "aim-bullseye": null, "aim-box": null, "aim-paddle": 2.2, "count-conveyor": 1.5 };
    for (const [id, hold] of Object.entries(holds)) {
      // Paddle's template is hidden (its own HUD under the hook), and Bouncing Shapes' (studio2 review round 2, 17): their plans come from
      // their bindings' recipes, as the tests above
      const plan = templateById(id)!.ready ? planTemplate(id, 2, "reels", { copy, episode: 3, index: 2, ending: "resolved" }) : planClip(plannedRecipe(templateById(id)!)!, 2, "reels", { copy, look: "simple", template: id, episode: 3, index: 2, ending: "resolved" });
      const horizon = plan.timing.clipSec + 4;
      const facts = simulateFacts(finderRequestOfSettings(plan.settings, plan.world, horizon), plan.seed, { strategy: "finish" }, horizon);
      expect([id, plan.ending, (facts.markSec ?? -1) > 0]).toEqual([id, "resolved", true]);
      expect(plan.payoff.atSec, id).toBeCloseTo(facts.markSec!, 9);
      // (--- conveyor-all-out --- Lane E, E6 review: the conveyor's ALL OUT! comes with its last ball out of the rings, the run's
      // end the hold after that ball has also ridden off the field: its ride-off, read off the plan's own run, joins the hold)
      if (hold !== null) expect(facts.finishSec - facts.markSec!, id).toBeCloseTo(hold + (id === "count-conveyor" ? conveyorRideOffSec(plan, horizon) : 0), 1);
      else expect([id, facts.finishSec < 0 || facts.finishSec > plan.timing.clipSec]).toEqual([id, true]);
    }
    // the mark is read only where a finish binding plays a mark mode: every other run's facts are as they were
    expect("markSec" in simulateFacts(finderRequestOfSettings(defaultSettings("classic"), undefined, 3), 1, { strategy: "finish" }, 3)).toBe(false);
    expect("markSec" in simulateFacts(finderRequestOfSettings(defaultSettings("box"), undefined, 3), 1, { strategy: "atEnd" }, 3)).toBe(false);
    // the Maze: its winner is the first ball out, named the moment it leaves – the finder's own run of a winner reads the run's end
    expect(Object.keys(OWN_RUN_MODE_MOMENTS)).toEqual(["maze"]);
    const maze = planTemplate("who-wins-maze", 1, "reels", { copy, episode: 3, index: 1, ending: "resolved" });
    const own = outcomeRunOf(finderRequestOfSettings(maze.settings, maze.world, maze.timing.clipSec + 2), maze.seed, "winner", maze.timing.clipSec + 2);
    expect([own.facts.winner >= 0, own.facts.atSec]).toEqual([true, maze.payoff.atSec]);
    const run = runSync(maze.settings, maze.seed, maze.world, maze.recipe, maze.timing.clipSec, maze.payoff.atSec);
    // a ball without a roster goes by its colour, as the maze's banner names it ("AQUA ESCAPED"), in the plan and the crew's run alike
    expect(maze.payoff.winner).toMatch(/^[A-Z]+$/);
    expect(crewClipOfPlan(maze, { run }).payoff.winner).toBe(maze.payoff.winner);
    expect(clarityOf(crewClipOfPlan(maze, { run })).gates.find((g) => g.id === "G4")!.problems).toEqual([]);
  });

  it("cuts Territory and Land Claim before their verdict, which comes as their run ends and their banner shows for 0.5 s", () => {
    for (const id of ["who-wins-territory", "who-wins-land-claim"]) {
      expect([id, templateRecipeById(id)!.endings]).toEqual([id, ["cliffhanger"]]);
      const plan = planTemplate(id, 1, "shorts", { copy, episode: 3, index: 1 });
      expect([id, plan.ending, plan.timing.found, plan.payoff.cutGapSec! >= CLIFF_GAP_SEC.min - 1e-9 && plan.payoff.cutGapSec! <= CLIFF_GAP_SEC.max + 1e-9]).toEqual([id, "cliffhanger", true, true]);
    }
    // Territory's countdown is on its 5 s step, at or after the payoff target: the verdict comes as it ends
    const t = planTemplate("who-wins-territory", 2, "reels", { copy, episode: 3, index: 2 });
    expect(t.settings.tyDuration % 5).toBe(0);
    expect(t.payoff.atSec).toBeCloseTo(t.settings.tyDuration, 6);
  });

  it("keeps Merge Ring and Paddle Keep-Up experimental, though they plan (Merge Ring's own question, Paddle's score under the hook), and the square race hidden: no seed opens its gate within the first second", () => {
    expect(EXPERIMENTAL.mergeRing).toMatch(/Will it merge into its final form\?.*watched/);
    expect(EXPERIMENTAL.paddle).toMatch(/score.*modeTopHud.*watched/);
    const paddle = planClip(plannedRecipe(templateById("aim-paddle")!)!, 1, "shorts", { copy, look: "simple", template: "aim-paddle", episode: 3, index: 1 });
    const paddleRun = runSync(paddle.settings, paddle.seed, paddle.world, paddle.recipe, paddle.timing.clipSec, paddle.payoff.atSec);
    expect([paddle.hook, paddle.timing.found, clarityOf(crewClipOfPlan(paddle, { run: paddleRun })).pass, paddle.settings.captions.find((_, i) => paddle.captionRoles[i] === "hook")?.position]).toEqual(["How long can it last?", true, true, "top"]);
    const merge = plannedRecipe(templateById("count-merge-ring")!)!;
    const plan = planClip(merge, 1, "reels", { copy, look: "simple", template: "count-merge-ring", episode: 3, index: 1 });
    const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
    expect([plan.hook, plan.timing.found, clarityOf(crewClipOfPlan(plan, { run })).pass]).toEqual(["How far can it merge?", true, true]);
    // the square race: its 3-2-1-GO opens the gate at 1.8 s on every seed the search may try (24 a plan), so its template stays hidden
    const race = recipeById("square-race")!;
    for (const planSeed of [1, 2]) {
      const p = planClip(race, planSeed, "reels", { copy, look: "simple", search: false });
      const request = finderRequestOfSettings(p.settings, p.world, 3);
      for (let i = 0; i < 24; i++) expect([planSeed, i, simulateFacts(request, 1000 * planSeed + i, { strategy: "finish" }, 2.5).firstImpactSec]).toEqual([planSeed, i, expect.toSatisfy((x: number) => x < 0 || x >= 1.8 - 1e-9)]);
    }
  });

  it("speaks with a hook of its own where its format's three do not say what its run does: ViralBot.ownHooks in en, pl and es", () => {
    const own = allTemplates().map((t) => variantBinding(t.binding, t.binding.variants.find((v) => v.id === t.id)).hookKey as string | undefined).filter((k): k is string => !!k && k.startsWith(OWN_HOOK_FIELD));
    // (--- templates --- AI studio step 4b: and Spiral Glass's, the question its own overlay asked; step 5: the chaos fan's, the plan's hook b;
    // step 6: each Mode Lab game's rule)
    // (--- templates --- studio round 1, 12: and the conveyor's, its own count; studio2 review round 2, 9: and Collision Playground's,
    // which says the switch is coming)
    // (--- song-ring --- and Song Ring's, which asks to name the tune)
    // (--- sand-plate --- and Sand Plate's, which says what every note does)
    expect(own.sort()).toEqual(["own.box", "own.collide", "own.conveyor", "own.doublePendulum", "own.mergeRing", "own.sandPlate", "own.songRing", "own.spiralGlass", ...BLUEPRINT_CATALOG_IDS.map((id) => `own.${id}`)].sort());
    for (const locale of ["en", "pl", "es"] as const) {
      const hooks = (COPY[locale] as unknown as { ownHooks: Record<string, string> }).ownHooks;
      expect([locale, Object.keys(hooks)]).toEqual([locale, ["mergeRing", "box", "spiralGlass", "conveyor", "collide", "doublePendulum", "songRing", "sandPlate", ...BLUEPRINT_CATALOG_IDS]]);
      for (const [key, text] of Object.entries(hooks)) {
        const where = `${locale} ${key}: "${text}"`;
        expect([where, wordCount(text) <= SIMPLE_TEXT.hookWordsMax, [...text].length <= (locale === "en" ? 42 : 52), simpleHookText(text) === text, evenCaptionLines(text, 1.2).length <= 2]).toEqual([where, true, true, true, true]);
      }
    }
    // (--- templates --- studio2 review round 2, 17: Bouncing Shapes is hidden, its plan from its binding's recipe, as Paddle's)
    expect(planClip(plannedRecipe(templateById("aim-box")!)!, 1, "reels", { copy: COPY.pl, locale: "pl", look: "simple", template: "aim-box", search: false }).hook).toBe("Zatrzyma się na zerze.");
  });

  // --- templates --- (studio round 1, 12) "One ball. How many by the end?" over a belt that loads a ball every 2-3 s and multiplies
  // nothing, its count only in the banner's small line: the conveyor states its own count and asks what ALL OUT! answers
  it("hooks the conveyor on its own count, which its ALL OUT! answers at the payoff, in en, pl and es, with no words beside the banner", () => {
    expect([MODE_TEMPLATES.conveyor.hookKey, MODE_TEMPLATES.conveyor.payoffWords]).toEqual([`${OWN_HOOK_FIELD}conveyor`, false]);
    for (const locale of ["en", "pl", "es"] as const) {
      for (const look of ["simple", "bot"] as const) {
        const plan = planTemplate("count-conveyor", 2, "reels", { copy: COPY[locale], locale, episode: 3, index: 2, look });
        const where = `${locale}/${look}: "${plan.hook}"`;
        const count = plan.settings.cvMaxBalls;
        const own = (COPY[locale] as unknown as { ownHooks: Record<string, string> }).ownHooks.conveyor.replace("{count}", String(count));
        // its own count in the hook, whole in either look; the hook's number is a fact of the clip (G4)
        expect([where, plan.hook, plan.payoff.text, plan.captionRoles.includes("payoff")]).toEqual([where, own, "", false]);
        expect([where, count >= 3, plan.hook.includes(String(count))]).toEqual([where, true, true]);
        if (look === "simple") {
          const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
          const clip = crewClipOfPlan(plan, { run });
          expect([where, clarityOf(clip).gates.find((g) => g.id === "G4")!.problems, endBannersShown(clip).map((b) => b.banner.words)]).toEqual([where, [], [expect.stringContaining("loaded and escaped")]]);
        }
      }
    }
    expect(planTemplate("count-conveyor", 2, "reels", { copy, search: false }).hook).toMatch(/^\d+ balls\. Will they all get out\?$/);
  });
});

// --- templates --- (AI studio step 4) the studio's known gap "Two endings at once": a mode that draws its own ending
describe("one ending: a mode's own end banner", () => {
  it("draws no payoff words of the Simple look's own beside a mode's end banner, and keeps the bot look's as they were", () => {
    const simple = planTemplate("smash-power-layers", 1, "reels", { copy, episode: 3, index: 1 });
    const bot = planTemplate("smash-power-layers", 1, "reels", { copy, episode: 3, index: 1, look: "bot" });
    expect([simple.ending, simple.captionRoles.includes("payoff"), simple.payoff.text]).toEqual(["resolved", false, ""]);
    expect([bot.captionRoles.includes("payoff"), bot.payoff.text.length > 0]).toEqual([true, true]);
    // where the mode draws none, the Simple look draws its words (Classic's escape)
    const classic = planTemplate("get-out-classic", 1, "reels", { copy, episode: 3, index: 1, ending: "resolved" });
    expect([classic.captionRoles.includes("payoff"), classic.payoff.text.length > 0]).toEqual([true, true]);
    // the Simple score and the screen view see the banner from the payoff on; the clip ends on words to read (no dead air)
    const run = runSync(simple.settings, simple.seed, simple.world, simple.recipe, simple.timing.clipSec, simple.payoff.atSec);
    const clip = crewClipOfPlan(simple, { run });
    const banner = overlaysOf(clip).filter((o) => o.kind === "banner");
    expect(banner.map((o) => [o.start, o.end, o.words])).toEqual([[simple.payoff.atSec, simple.timing.clipSec, "a FREEDOM! banner with the hits and the time"]]);
    expect(screenView(clip).text).toContain("drawn on screen at the end");
    expect(clarityOf(clip).gates.find((g) => g.id === "G2")!.problems).toEqual([]);
  });

  it("times a banner from the payoff or before the run's end, never in a clip cut before the payoff, one for two that come and go together", () => {
    const s = (mode: SimulatorSettings["mode"]) => ({ ...defaultSettings(mode) }) as SimulatorSettings;
    expect(endBannersIn(s("powerLayers"), { ending: "resolved", payoffSec: 10, clipSec: 12, runEndSec: 11.8 }).map((b) => [b.start, b.end])).toEqual([[10, 12]]);
    expect(endBannersIn(s("powerLayers"), { ending: "cliffhanger", payoffSec: 10, clipSec: 9, runEndSec: null })).toEqual([]);
    expect(endBannersIn(s("paddle"), { ending: "resolved", payoffSec: 10, clipSec: 12.7, runEndSec: 12.2 }).map((b) => [b.start, b.end])).toEqual([[10, 12.7]]);
    expect(endBannersIn(s("paddle"), { ending: "resolved", payoffSec: 10, clipSec: 11.5, runEndSec: null })).toEqual([]);
    // Bullseye's callout leaves, its final banner stays; a roster's banner at the same end as the mode's own is one
    expect(endBannersIn(s("bullseye"), { ending: "resolved", payoffSec: 5, clipSec: 30.5, runEndSec: 30 }).map((b) => [b.start, b.end])).toEqual([[5, 6.5], [27.5, 30.5]]);
    expect(endBannersIn({ ...s("territory"), teams: SERIES_ROSTER.slice(0, 2).map((r) => ({ ...r })) } as SimulatorSettings, { ending: "resolved", payoffSec: 20, clipSec: 21, runEndSec: 20 })).toHaveLength(1);
    // Classic draws none in a plan (its ESCAPED! is the page's alone: Canvas.tsx leaves it out of a clip with captions)
    expect(endBannersIn(s("classic"), { ending: "resolved", payoffSec: 10, clipSec: 12, runEndSec: 11 })).toEqual([]);
    // in a stranger's words: no word of the intent, no claim's (the screen view holds no intent: tests/crewDossier.test.ts)
    for (const b of MODE_END_BANNERS) expect([b.mode, b.words.length > 10, /payoff|template|intent|idea/i.test(b.words), CLAIMS.filter((c) => new RegExp(`\\b${c}\\b`, "i").test(b.words))]).toEqual([b.mode, true, false, []]);
  });

  it("matches the engine: the banner shows where the rule says on the ready templates' plans (Power Layers' FREEDOM!, Ball Drop's SETTLED!)", () => {
    const freed = planTemplate("smash-power-layers", 2, "shorts", { copy, episode: 3, index: 2, ending: "resolved" });
    const run = runSync(freed.settings, freed.seed, freed.world, freed.recipe, freed.timing.clipSec, freed.payoff.atSec);
    const shown = endBannersShown(crewClipOfPlan(freed, { run }));
    expect(shown.map((b) => b.start)).toEqual([freed.payoff.atSec]);
    // Ball Drop's recipe in the Simple look (its template is hidden): SETTLED! as its run ends, a second after its payoff
    const drop = dropPlan(2, { ending: "resolved" });
    const dropRun = runSync(drop.settings, drop.seed, drop.world, drop.recipe, drop.timing.clipSec, drop.payoff.atSec);
    const settled = endBannersShown(crewClipOfPlan(drop, { run: dropRun }));
    expect([settled.length, settled[0]?.start]).toEqual([1, dropRun.finishSec]);
    expect([drop.captionRoles.includes("payoff"), drop.payoff.text]).toEqual([false, ""]);
  });
});

// --- templates --- (AI studio step 4b) the two step 3 hid for what they draw of their own, ready since a setting switches it off:
// the Journey (its stage banners, mini-map, clock and HOME! card: journeyHud) and Spiral Glass (its question over the spiral, its
// title, tiles left and progress ring: sgHud), both HUD flags the Simple look turns off as the others; --- templates --- (studio round
// 1, 9) and their templates in the bot look too, the website's default, where the series label sat on Spiral Glass's question and the
// hook on the Journey's stage banner
describe("the overlay switches: the Journey and Spiral Glass, their overlays off in both looks", () => {
  const OVERLAY = [["get-out-journey", "journeyHud"], ["smash-spiral-glass", "sgHud"]] as const;

  it("offers both, resolved only, their overlay off in both looks; the same inputs plan the same JSON (one platform a seed, rotating)", async () => {
    expect(OVERLAY.map(([id]) => templateById(id)!.mode)).toEqual([...OVERLAY_READY]);
    for (const [id, flag] of OVERLAY) {
      const t = templateById(id)!;
      const r = templateRecipeById(id)!;
      expect([id, t.ready, t.binding.tier, r.formatCopy, r.wraps, r.endings]).toEqual([id, true, "trial", true, undefined, ["resolved"]]);
      const platforms = platformsOf(id);
      expect(platforms).toEqual([...BOT_PLATFORMS]);
      for (const seed of [1, 2, 3, 4]) {
        const platform = platforms[(seed - 1) % platforms.length];
        const options = { copy, episode: 3, index: seed };
        const plan = planTemplate(id, seed, platform, options);
        const where = `${id}/${platform}/${seed}`;
        expect(JSON.stringify(planTemplate(id, seed, platform, options)), where).toBe(JSON.stringify(plan));
        expect(rangeViolations(plan.settings), where).toEqual([]);
        expect([where, plan.ending, plan.settings[flag], hudsOn(plan.settings).filter((h) => h.flag)]).toEqual([where, "resolved", false, []]);
        // (--- templates --- studio round 1, 9) the bot look too: its series label stays at the top, where the overlay writes its own words
        const bot = planTemplate(id, seed, platform, { ...options, look: "bot", search: false });
        expect([where, bot.settings[flag], bot.settings.topText !== "", hudsOn(bot.settings).some((h) => h.id === flag)]).toEqual([where, false, true, false]);
      }
      await breathe();
    }
    // neither is in the battle family: both are offered by default
    expect(readyTemplates().map((t) => t.id).filter((id) => OVERLAY.some(([o]) => o === id)).sort()).toEqual(["get-out-journey", "smash-spiral-glass"]);
    // links, presets and the daily bot keep each mode's overlay, which every default shows
    expect([defaultSettings("journey").journeyHud, defaultSettings("spiralGlass").sgHud]).toEqual([true, true]);
  });

  // --- templates --- (studio round 1, 9) the series label drawn into Spiral Glass's question for the whole clip ("WiSmashll mDay1ly?"):
  // the crew's G5 sees a Top Text on the line where the mode writes its own words, so the overlay off is what makes the bot look readable
  it("fails G5 for a Top Text over Spiral Glass's own question, and passes the template's bot look with the overlay off", () => {
    const bot = planTemplate("smash-spiral-glass", 1, "reels", { copy, episode: 3, index: 1, look: "bot", search: false });
    const clip = crewClipOfPlan(bot);
    expect(clarityOf(clip).gates.find((g) => g.id === "G5")!.problems).not.toContain("readableOverModeText");
    const withOverlay = crewClipOfPlan({ ...bot, settings: { ...bot.settings, sgHud: true } });
    const g5 = clarityOf(withOverlay).gates.find((g) => g.id === "G5")!;
    expect([g5.ok, g5.problems]).toEqual([false, expect.arrayContaining(["readableOverModeText"])]);
    // no Top Text, no clash: the Simple look draws none
    expect(clarityOf(crewClipOfPlan({ ...bot, settings: { ...bot.settings, sgHud: true, topText: "" } })).gates.find((g) => g.id === "G5")!.problems).not.toContain("readableOverModeText");
  });

  it("says HOME where the Journey's card did: its hook b and its own payoff words, in en, pl and es", () => {
    const binding = MODE_TEMPLATES.journey;
    expect([binding.hookKey, binding.payoffKey, binding.endings]).toEqual(["hookB", `${OWN_PAYOFF_FIELD}journey`, ["resolved"]]);
    for (const locale of ["en", "pl", "es"] as const) {
      const words = (COPY[locale] as unknown as { ownPayoffs: Record<string, string> }).ownPayoffs;
      expect([locale, Object.keys(words)]).toEqual([locale, ["journey"]]);
      const plan = planTemplate("get-out-journey", 1, "reels", { copy: COPY[locale], locale, episode: 3, index: 1 });
      const where = `${locale}: "${plan.payoff.text}"`;
      // its own words, drawn whole (one clause), as the clip's one ending: no HOME! card beside them with the overlay off
      expect([where, plan.payoff.text, simplePayoffText(words.journey), plan.captionRoles.includes("payoff")]).toEqual([where, words.journey, words.journey, true]);
      expect(endBannersIn(plan.settings, { ending: "resolved", payoffSec: plan.payoff.atSec, clipSec: plan.timing.clipSec, runEndSec: null })).toEqual([]);
      expect([where, wordCount(plan.hook) <= SIMPLE_TEXT.hookWordsMax, plan.hook.includes("Gerald")]).toEqual([where, true, true]);
    }
    expect(planTemplate("get-out-journey", 1, "reels", { copy, episode: 3, index: 1 }).hook).toBe("Will Gerald make it home?");
    // (--- templates --- studio round 1, 9) the bot look says HOME in its own words too, without the card beside them
    const bot = planTemplate("get-out-journey", 1, "reels", { copy, episode: 3, index: 1, look: "bot" });
    expect([bot.payoff.text, endBannersIn(bot.settings, { ending: "resolved", payoffSec: bot.payoff.atSec, clipSec: bot.timing.clipSec, runEndSec: null }).length]).toEqual(["Home!", 0]);
  });

  // --- templates --- (studio round 1, 8) the overlay's own question ("Will the ball multiply?") was answered by the badge's first x2,
  // 44-51 % into the clip, and its ending, GLASS CLEARED, answered another question: the hook asks what the ending answers
  it("asks what its GLASS CLEARED answers, in en, pl and es, and ends on it with no words beside it, in either look", () => {
    const messages = { en, pl, es } as const;
    expect([MODE_TEMPLATES.spiralGlass.hookKey, MODE_TEMPLATES.spiralGlass.endings, MODE_TEMPLATES.spiralGlass.payoffWords]).toEqual([`${OWN_HOOK_FIELD}spiralGlass`, ["resolved"], false]);
    for (const locale of ["en", "pl", "es"] as const) {
      const own = (COPY[locale] as unknown as { ownHooks: Record<string, string> }).ownHooks.spiralGlass;
      const plan = planTemplate("smash-spiral-glass", 2, "reels", { copy: COPY[locale], locale, episode: 3, index: 2 });
      const where = `${locale}: "${plan.hook}"`;
      // the hook names the glass the banner says is cleared, never the multiplying the overlay asked about
      expect([where, plan.hook, plan.hook === messages[locale].SpiralGlass.caption]).toEqual([where, own, false]);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const clip = crewClipOfPlan(plan, { run });
      expect([where, plan.captionRoles.includes("payoff"), plan.payoff.text, endBannersShown(clip).map((b) => b.banner.words)]).toEqual([where, false, "", [expect.stringContaining("GLASS CLEARED")]]);
      const bot = planTemplate("smash-spiral-glass", 2, "reels", { copy: COPY[locale], locale, episode: 3, index: 2, look: "bot", search: false });
      expect([where, bot.captionRoles.includes("payoff"), bot.payoff.text]).toEqual([where, false, ""]);
    }
    expect(planTemplate("smash-spiral-glass", 2, "reels", { copy, search: false }).hook).toBe("Can it clear all the glass?");
    expect([messages.en.SpiralGlass.canvasCleared, messages.pl.SpiralGlass.canvasCleared]).toEqual(["Glass cleared.", "Szkło zbite."]); // (--- plate-redesign --- canvas words in sentence case)
  });

  it("keeps no stage banner on the Journey's action track with its overlay off, so its hook takes the top, clear of nothing it would cover", () => {
    const plan = planTemplate("get-out-journey", 1, "reels", { copy, episode: 3, index: 1 });
    expect([modeBannersDrawn(plan.settings), "banners" in actionTrackSync(plan.settings, plan.seed, plan.world, 4)]).toEqual([false, false]);
    // (--- templates --- studio round 1, 9) in the bot look too; the mode's defaults keep the banners
    const bot = planTemplate("get-out-journey", 1, "reels", { copy, episode: 3, index: 1, look: "bot" });
    expect([modeBannersDrawn(bot.settings), "banners" in actionTrackSync(bot.settings, bot.seed, bot.world, 4)]).toEqual([false, false]);
    expect(modeBannersDrawn({ ...bot.settings, journeyHud: true })).toBe(true);
    const hook = plan.captionRoles.flatMap((r, i) => (r === "hook" ? [i] : []));
    expect(hook.map((i) => plan.settings.captions[i].position)).toEqual(hook.map(() => "top"));
  });
});

// --- templates --- (AI studio step 5) group C: the line-up and on-the-beat bindings with their own settings, each timed by its run's
// own moment or the clip's end, every one its mode's own notes the music; Beat Runner kept hidden with what was measured
describe("group C: line up and on the beat", () => {
  // (--- templates --- studio round 1, 11: Beat Machines and the Wave Tank hidden, nothing standing out at their payoff: the tests below)
  const GROUP_C = ["line-up-star-chords", "line-up-ellipse-foci", "line-up-hoops", "line-up-orb-grid", "line-up-colour-sort", "line-up-double-pendulum", "on-the-beat-collide"];
  /** A hidden group C template's plan from its binding's recipe, as the tests above plan Paddle Keep-Up's. */
  const hiddenPlanOf = (id: string, seed = 1) => planClip(plannedRecipe(templateById(id)!)!, seed, "reels", { copy, look: "simple", template: id, episode: 3, index: seed });
  /** A group C template's plan on reels (Shorts for Chord Stars, short only), resolved. */
  const planOf = (id: string, seed = 1) => planTemplate(id, seed, platformsOf(id).includes("reels") && id !== "line-up-star-chords" ? "reels" : "shorts", { copy, episode: 3, index: seed });

  /**
   * Each group C template offered in its format's words, planned twice on 4 plan seeds (one platform a seed, rotating). --- templates ---
   * (AI studio step 6) Run in the two tests below, the chaos fan's in a test of its own: the nine in one test took 57-59 s of its 60 s,
   * 36 s of them the chaos fan's eight plans, and timed out once the guard ran it beside two other workers.
   */
  async function offersEachOf(ids: readonly string[]) {
    for (const id of ids) {
      const t = templateById(id)!;
      const r = templateRecipeById(id)!;
      expect([id, t.ready, t.binding.tier, r.formatCopy, r.wraps, r.musicFirst, r.endings]).toEqual([id, true, "trial", true, undefined, true, ["resolved"]]);
      const platforms = platformsOf(id);
      for (const seed of [1, 2, 3, 4]) {
        const platform = platforms[(seed - 1) % platforms.length];
        const options = { copy, episode: 3, index: seed };
        const plan = planTemplate(id, seed, platform, options);
        const where = `${id}/${platform}/${seed}`;
        expect(JSON.stringify(planTemplate(id, seed, platform, options)), where).toBe(JSON.stringify(plan));
        expect(rangeViolations(plan.settings), where).toEqual([]);
        // the mode's own notes are the melody: none on top, and the checklist's sound item counts them
        expect([where, plan.melodyId, reason(plan, "sound").points]).toEqual([where, null, 10]);
        if (t.binding.outcome) expect([where, availableOutcomes(t.mode, outcomeContextOfSettings(plan.settings)).includes(t.binding.outcome)]).toEqual([where, true]);
      }
      await breathe();
    }
  }

  it("offers every one in its format's words or a hook of its own, its mode's notes the music, its outcome there to find on its own settings; the same inputs plan the same JSON (one platform a seed, rotating; the chaos fan in the test after)", async () => {
    expect(GROUP_C.map((id) => templateById(id)!.mode)).toEqual([...GROUP_C_READY]);
    await offersEachOf(GROUP_C.filter((id) => id !== "line-up-double-pendulum"));
    // none is in the battle family: every one is offered by default, and none plays a recipe's mode
    expect(readyTemplates().map((x) => x.id).filter((id) => GROUP_C.includes(id)).sort()).toEqual([...GROUP_C].sort());
    expect(GROUP_C.filter((id) => RECIPES.some((r) => r.modes.includes(templateById(id)!.mode)))).toEqual([]);
  });

  it("offers the chaos fan the same way, its plans the slowest of the nine, and in its own hook", async () => {
    await offersEachOf(["line-up-double-pendulum"]);
    // the chaos fan says what it does in its own hook, in en, pl and es (the plan's hook b)
    for (const locale of ["en", "pl", "es"] as const) {
      const plan = planTemplate("line-up-double-pendulum", 1, "reels", { copy: COPY[locale], locale, search: false });
      expect([locale, plan.hook]).toEqual([locale, (COPY[locale] as unknown as { ownHooks: Record<string, string> }).ownHooks.doublePendulum]);
    }
    expect(planTemplate("line-up-double-pendulum", 1, "reels", { copy, search: false }).hook).toBe("Same start. Watch them split.");
  });

  it("reads each payoff off its run: the stars' close on its loop's seam, the volley's landing, every bead up, the orbs in phase, the sort, the split", () => {
    // Chord Stars: every star closes 85 % in, and the clip ends on its loop's seam (the hold and the fade after the close)
    const stars = planOf("line-up-star-chords");
    const s = stars.settings;
    expect([stars.payoff.atSec, stars.timing.clipSec, stars.payoff.position! >= PAYOFF_BAND.from && stars.payoff.position! <= PAYOFF_BAND.to]).toEqual([expect.closeTo(s.scCycle, 1), expect.closeTo(s.scCycle + s.scHold + s.scFade, 6), true]);
    // (a star of as many points as the drawing has seconds: the first bounce inside G1's first second)
    expect(stars.timing.firstImpactSec!).toBeLessThanOrEqual(1);
    // Focus Shot: its transit whole bars of its bed (2 s at 120 bpm), the volley landing on the other focus at once at the payoff,
    // two passes a loop so its seam comes after the clip; short clips only, whose transit stays on its slider (20 s at most)
    expect(templateRecipeById("line-up-ellipse-foci")!.buckets).toEqual(["short"]);
    const foci = planOf("line-up-ellipse-foci");
    expect([foci.settings.efTransit % 2, foci.settings.efPasses, foci.payoff.atSec]).toEqual([0, 2, expect.closeTo(foci.settings.efTransit, 1)]);
    expect(foci.timing.clipSec).toBeLessThan(2 * foci.settings.efTransit);
    // Spinning Hoops, Bouncing Orbs, Colour Sort and the chaos fan: the finder's own run of the seed reads each moment
    for (const [id, outcome] of [["line-up-hoops", "all-up-by"], ["line-up-orb-grid", "resolves-at"], ["line-up-colour-sort", "sorted-by"], ["line-up-double-pendulum", "diverges-at"]] as const) {
      const plan = planOf(id);
      const horizon = plan.timing.clipSec + 2;
      const facts = simulateFacts(finderRequestOfSettings(plan.settings, plan.world, horizon), plan.seed, { strategy: "outcome", outcome }, horizon);
      expect([id, plan.timing.found, facts.outcomeRun!.kind, facts.outcomeRun!.matched]).toEqual([id, true, outcome, true]);
      expect(plan.payoff.atSec, id).toBeCloseTo(facts.outcomeRun!.atSec, 9);
    }
    // Bouncing Orbs land in phase at their cycle, with the field's accented chord
    const orbs = planOf("line-up-orb-grid");
    expect(orbs.payoff.atSec).toBeCloseTo(orbs.settings.ogCycle, 1);
    expect(runSync(orbs.settings, orbs.seed, orbs.world, orbs.recipe, orbs.timing.clipSec, orbs.payoff.atSec).moment!.accent).toBe(true);
    // the chaos fan plays forward for the whole clip: it splits once and never comes back together in it
    const fan = planOf("line-up-double-pendulum");
    expect([fan.settings.dpFan, fan.settings.dpForwardSec >= fan.timing.clipSec]).toEqual([true, true]);
  });

  // --- templates --- (studio2 review round 2, 6) Colour Sort's clip had "There it is. ✨" over the remix's mixed balls for its last
  // 2.8 s, and its sort had waited 5 s for its last ball, 3.35 s of it silent: no words over the remix, a 2 s remix, standard clips
  // only, no seed whose sort stalls, and the crew's G4 and screen view see words over a payoff the run has undone
  it("ends Colour Sort on its chord and bullseye with no words over the remix, never after a sort that stalls", () => {
    const recipe = templateRecipeById("line-up-colour-sort")!;
    expect([recipe.buckets, recipe.payoffWords]).toEqual([["standard"], false]);
    const plan = planOf("line-up-colour-sort");
    expect(rangeViolations(plan.settings)).toEqual([]);
    // the binding's remix, not the mode's default; the clip ends on the loop's seam: the sort, its hold, the remix
    expect([plan.settings.csRemix, defaultSettings("colourSort").csRemix]).toEqual([2, 2.8]);
    expect(plan.captionRoles).not.toContain("payoff");
    expect(plan.timing.clipSec).toBeCloseTo(plan.payoff.atSec! + CS_HOLD_SEC + plan.settings.csRemix, 1);
    // its sort never stood still longer than CS_STALL_SEC; a seed whose sort completes but stalls is refused, the rest matched
    const horizon = plan.timing.clipSec + 2;
    const request = finderRequestOfSettings(plan.settings, plan.world, horizon);
    expect(colourSortStallSec(request, plan.seed, 1000 * plan.payoff.atSec!)).toBeLessThanOrEqual(CS_STALL_SEC);
    let refused = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { facts } = outcomeRunOf(request, seed, "sorted-by", horizon);
      if (facts.atSec < 0) continue;
      const stalls = colourSortStallSec(request, seed, 1000 * facts.atSec) > CS_STALL_SEC;
      expect([seed, facts.matched]).toEqual([seed, !stalls]);
      if (stalls) refused++;
    }
    expect(refused).toBeGreaterThan(0);
    // the crew: every gate passes; the screen view says what the picture does from the remix on
    const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
    const clip = crewClipOfPlan(plan, { run });
    expect(clarityOf(clip).gates.filter((g) => !g.ok).map((g) => g.key)).toEqual([]);
    expect(screenView(clip).text).toMatch(/to the end: every ball is pulled back to where it started/);
    // and the payoff words the clip had stood over the remix: G4 fails them; words that leave as the remix starts pass it
    const withWords = (end: number): ClipPlan => {
      const hook = plan.settings.captions[plan.captionRoles.indexOf("hook")];
      const start = Math.ceil(plan.payoff.atSec! * 2) / 2;
      return { ...plan, settings: { ...plan.settings, captions: [...plan.settings.captions, { ...hook, text: "There it is. ✨", start, end }] }, captionRoles: [...plan.captionRoles, "payoff"] };
    };
    const g4 = (p: ClipPlan) => clarityOf(crewClipOfPlan(p, { run })).gates.find((g) => g.id === "G4")!.problems;
    expect(g4(withWords(0))).toContain("wordsMatchPictureOverUndone");
    expect(g4(withWords(Math.floor((plan.payoff.atSec! + CS_HOLD_SEC) * 10) / 10))).not.toContain("wordsMatchPictureOverUndone");
  }, 120_000);

  it("reads each beat off its run: Beat Machines' phrase with no spare marble over one loop, the vortex's last ring on a bar line, the clip's end where the rest play on", () => {
    // Beat Machines (hidden since studio round 1, 11): one loop a clip, ending on its seam; the seed's phrase needs no spare marble,
    // the payoff one of its notes
    const bm = hiddenPlanOf("on-the-beat-beat-machine");
    const request = finderRequestOfSettings(bm.settings, bm.world, bm.timing.clipSec + 2);
    const machine = outcomeRunOf(request, bm.seed, "no-tube-conflict", bm.timing.clipSec + 2);
    expect([bm.settings.bmLoopBeats / 2, bm.timing.clipSec, machine.facts.matched, machine.facts.seam]).toEqual([bm.timing.recordingDuration, bm.timing.recordingDuration, true, true]);
    expect(machine.facts.atSec).toBeCloseTo(bm.payoff.atSec!, 9);
    // a seed whose phrase needs a spare has no moment: the search moves on
    let spare = -1;
    for (let seed = 1; seed < 40 && spare < 0; seed++) if (outcomeRunOf(request, seed, "no-tube-conflict", 30).facts.atSec < 0) spare = seed;
    expect(spare).toBeGreaterThan(0);
    // the vortex (hidden: its own title): its last ring swallowed at the payoff, on a bar line of its 120 bpm bed (within the
    // finder's 20 ms), the run's end a second later
    const vx = hiddenPlanOf("on-the-beat-vortex");
    const ring = outcomeRunOf(finderRequestOfSettings(vx.settings, vx.world, vx.timing.clipSec + 2), vx.seed, "ring-on-bar", vx.timing.clipSec + 2);
    expect([vx.settings.vxRelease, ring.facts.matched, ring.facts.endSec! - ring.facts.atSec]).toEqual(["rings", true, expect.closeTo(1, 1)]);
    expect(Math.abs(vx.payoff.atSec! / 2 - Math.round(vx.payoff.atSec! / 2)) * 2).toBeLessThanOrEqual(0.02 + 1e-9);
    // the Wave Tank plays on – and Beat Drop (hidden: its own HUD) to its recording's end: the clip's last 1.5 s are the payoff, and
    // the beat is heard there – (--- templates --- studio round 1, 11) but nothing there stands out from the run: as many sounds as its
    // busiest moment before, one at a time, no accent the run had not played (G2), so both are hidden
    for (const id of ["on-the-beat-beat-drop", "on-the-beat-wave-tank"]) {
      const plan = hiddenPlanOf(id);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const clip = crewClipOfPlan(plan, { run });
      // (Beat Drop's run ends with its recording, a moment after the clip's payoff: its facts read no finish while it is hidden,
      // as the score reads a mode without a ready template by its own run)
      expect([id, plan.payoff.atSec, run.moment!.sounds > 0, claimSeen(clip), beatStandsOut(run.moment!)]).toEqual([id, plan.timing.recordingDuration - AT_END_SEC, true, true, false]);
      expect([id, clarityOf(clip).gates.find((g) => g.id === "G2")!.problems]).toEqual([id, ["payoffLandsPlain"]]);
    }
    // Beat Machines' payoff, its loop's note nearest 85 %: one note of a phrase the run already played, no louder (G2)
    const bmRun = runSync(bm.settings, bm.seed, bm.world, bm.recipe, bm.timing.clipSec, bm.payoff.atSec);
    expect([bmRun.moment!.sounds > 0, bmRun.moment!.chordMax, bmRun.moment!.accent, beatStandsOut(bmRun.moment!)]).toEqual([true, 1, false, false]);
    expect(clarityOf(crewClipOfPlan(bm, { run: bmRun })).gates.find((g) => g.id === "G2")!.problems).toEqual(["payoffLandsPlain"]);
  });

  // --- templates --- (studio round 1, 11) Collision Playground's last 1.5 s had played what the whole run did; its drop is the one
  // moment that stands out: the anti-collision switch, timed by the fixed strategy at its setting's second
  it("times Collision Playground by its drop: every orb a new colour, a flash, ANTI-COLLISION and an accented chord no moment before matched", () => {
    expect([MODE_TEMPLATES.collide.strategy, templateRecipeById("on-the-beat-collide")!.strategy]).toEqual(["fixed", "fixed"]);
    for (const seed of [1, 2, 3, 4]) {
      const plan = planOf("on-the-beat-collide", seed);
      const where = `collide/${seed}`;
      const anti = plan.settings.cpAntiCollisionAt;
      expect([where, Number.isInteger(anti) && anti > 0, plan.payoff.atSec, plan.ending, plan.timing.found]).toEqual([where, true, anti, "resolved", true]);
      expect([where, plan.payoff.position! >= PAYOFF_BAND.from - 1e-9 && plan.payoff.position! <= PAYOFF_BAND.to + 1e-9]).toEqual([where, true]);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const m = run.moment!;
      expect([where, m.accent, m.chordMax, (m.chordBefore ?? 0) < m.chordMax, beatStandsOut(m)]).toEqual([where, true, 4, true, true]);
      const clip = crewClipOfPlan(plan, { run });
      expect([where, clarityOf(clip).pass, endBannersShown(clip).map((b) => [b.start, b.banner.words])]).toEqual([where, true, [[anti, expect.stringContaining("ANTI-COLLISION")]]]);
    }
    // the bot's own plans and the mode's default are untouched: no anti-collision unless asked for
    expect(defaultSettings("collide").cpAntiCollisionAt).toBe(0);
    expect(RECIPES.some((r) => r.modes.includes("collide"))).toBe(false);
  });

  it("sees the beat claim where the run plays notes at the clip's own payoff, never where it is silent or read around another second", () => {
    const plan = planOf("on-the-beat-collide");
    const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
    expect(claimSeen(crewClipOfPlan(plan, { run }))).toBe(true);
    expect(claimSeen(crewClipOfPlan(plan, { run: { ...run, moment: { ...run.moment!, sounds: 0, notes: 0 } } }))).toBe(false);
    expect(claimSeen(crewClipOfPlan(plan, { run: { ...run, moment: { ...run.moment!, atSec: run.moment!.atSec - 1 } } }))).toBe(false);
    // a run read without its moment (the bot's own, runSync without the payoff's second) shows it where it sounds before the
    // payoff, and never where it is silent
    expect(claimSeen(crewClipOfPlan(plan, { run: { ...run, moment: undefined } }))).toBe(true);
    expect(claimSeen(crewClipOfPlan(plan, { run: { ...run, moment: undefined, firstImpactSec: -1 } }))).toBe(false);
    expect(claimSeen(crewClipOfPlan(plan, { run: { ...run, moment: undefined, firstImpactSec: plan.payoff.atSec! + 0.5 } }))).toBe(false);
    // a run that ends on its own shows it as before (Ball Drop's recipe settles)
    const settle = dropPlan(1, { ending: "resolved" });
    expect(claimSeen(crewClipOfPlan(settle, { run: runSync(settle.settings, settle.seed, settle.world, settle.recipe, settle.timing.clipSec) }))).toBe(true);
  });

  it("keeps Beat Drop and the Sound Vortex experimental, though they plan: a HUD and a title of their own under the hook (watched)", () => {
    expect(EXPERIMENTAL.beatDrop).toMatch(/HUD of its own.*no setting switches off.*watched/);
    expect(EXPERIMENTAL.vortex).toMatch(/title of its own.*no setting switches off.*watched/);
    for (const id of ["on-the-beat-beat-drop", "on-the-beat-vortex"]) {
      const plan = hiddenPlanOf(id);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      // (--- templates --- studio round 1, 11: every gate but G2 passes; their payoffs do not stand out from their runs either)
      // (--- vortex-finale --- review fix B6: the vortex's last ring now goes down on an accented deep pew and a closing chord – its
      // payoff stands out and G2 passes too; it stays experimental for its title, which no setting switches off)
      expect([id, plan.timing.found, clarityOf(crewClipOfPlan(plan, { run })).gates.filter((g) => !g.ok).map((g) => g.problems.join("+")), plan.captionRoles.includes("hook")]).toEqual([id, true, id === "on-the-beat-vortex" ? [] : ["payoffLandsPlain"], true]);
      expect(() => planTemplate(id, 1, "reels", { copy, search: false }), id).toThrow(/ready template/);
    }
  });

  // (--- review fix (D1) --- re-measured after Lane D's D1, and again at the merge check: the Wave Tank's plan whose payoff catches the
  // change into its grating's climax stands out, 1 of 12; the ones that end later in the climax do not)
  it("keeps Beat Machines and the Wave Tank experimental, with their reasons: nothing stands out at their payoff (G2) but the Wave Tank's change into its climax, on 1 plan of 12", () => {
    expect(EXPERIMENTAL.beatMachine).toMatch(/one note at a time.*repeats a bar heard before it, as loud.*no chord, no accent, and 0 of 12 plans stand out \(G2\)/);
    expect(EXPERIMENTAL.waveTank).toMatch(/one at a time.*only the clip whose payoff catches the change into the grating's climax \(its completion chord, 15 s\) stands out, 1 of 12;.*1 of 12 plans stand out \(G2\)/);
    for (const id of ["on-the-beat-beat-machine", "on-the-beat-wave-tank"]) {
      expect([id, templateById(id)!.ready, templateById(id)!.binding.tier]).toEqual([id, false, "experimental"]);
      expect(() => planTemplate(id, 1, "reels", { copy, search: false }), id).toThrow(/ready template/);
    }
  });

  // (--- runner-drums --- re-measured after Lane E's E4: the drum kit on the course's beat is the plan's first impact, so G1 passes;
  // the square's own first landing still waits for its lead-in, and LEVEL COMPLETE 0.5 s before the clip's end still fails G2)
  it("keeps Beat Runner experimental, with its reason: LEVEL COMPLETE 0.5 s before the clip's end on every plan (G2); its drum kit's first kick, not its first landing 1.5 s in, opens the clip (G1)", () => {
    expect(EXPERIMENTAL.runner).toMatch(/LEAD_IN_SEC.*1\.5-2 s.*drum kit.*first kick and G1 passes.*LEVEL COMPLETE comes 0\.5 s before the clip's end.*\(G2\): 0 of 12 plans passed/);
    const runner = plannedRecipe(templateById("on-the-beat-runner")!)!;
    for (const seed of [1, 2]) {
      const plan = planClip(runner, seed, "reels", { copy, look: "simple", template: "on-the-beat-runner", episode: 3, index: seed });
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      expect([seed, plan.timing.firstImpactSec! <= CLARITY.firstImpactSec, clarityOf(crewClipOfPlan(plan, { run })).gates.filter((g) => !g.ok).map((g) => g.id)]).toEqual([seed, true, ["G2"]]);
      expect([seed, plan.timing.clipSec - plan.payoff.atSec!]).toEqual([seed, expect.closeTo(0.5, 6)]);
      // the first impact is a kick of the drum kit (a sound of its own, ringVoice "extra"); the square's first landing comes after
      // its lead-in, over a second later
      const request = finderRequestOfSettings(plan.settings, plan.world, 4);
      const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, plan.seed);
      let elapsed = 0;
      let firstKick = -1;
      let firstLanding = -1;
      while (elapsed < 4000 && firstLanding < 0) {
        engine.update(1000 / 60, 0);
        elapsed += stepPlaybackMs(engine, 1000 / 60);
        const events = engine.consumeSoundEvents();
        if (firstKick < 0 && events.some((e) => e.bdDrum === "kick")) firstKick = elapsed / 1000;
        if (events.some((e) => e.ringVoice !== "extra")) firstLanding = elapsed / 1000;
      }
      expect([seed, firstKick, firstLanding > LEAD_IN_SEC]).toEqual([seed, expect.closeTo(plan.timing.firstImpactSec!, 6), true]);
    }
  });
});

// --- templates --- (AI studio step 6) group D: the reveal and Mode Lab bindings, Fight League's boss rush in its format's own hook,
// Lines and Circle Illusion kept hidden with what was measured and watched, and the whole table: 48 of 48 bound
describe("group D: the Drawing Machine's flower, Mode Lab's games, the boss rush's hook and the whole table", () => {
  const LAB = allTemplates().filter((t) => t.mode === "blueprint");
  const kebabOf = (id: string) => id.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  /** A template's plan on its first platform, resolved. */
  const planOn = (id: string, seed = 1) => planTemplate(id, seed, platformsOf(id)[0], { copy, episode: 3, index: seed });

  it("offers a Mode Lab template per catalog game, each in its game's rule and series, on the length its finish fills; the same inputs plan the same JSON (one platform a seed, rotating; Glass Hatchery in its sampled test below)", async () => {
    // one variant per built-in game (tests/blueprintCheck.test.ts holds every one 'playable' on the check's seeds), in Mode Lab's
    // order, the first the mode's own default (Glass Hatchery)
    expect(LAB.map((t) => t.id)).toEqual(BLUEPRINT_CATALOG_IDS.map((id, i) => (i === 0 ? "lab-game-blueprint" : `lab-game-blueprint-${kebabOf(id)}`)));
    expect(defaultSettings("blueprint").blPreset).toBe(BLUEPRINT_CATALOG_IDS[0]);
    // (--- blueprint-catalog-c2 --- and Thin Ice and Hot Potato, whose last colour stands about 18 s in: the standard length;
    // --- blueprint-catalog-m3 --- and Last One In, whose last colour stands about 18.7 s in; --- blueprint-catalog-m23 --- and Wake
    // the Sleepers and Bar Jump, whose last sleeper wakes and ceiling falls about 17 and 18 s in)
    const lengths: Record<string, string[]> = { hatchery: ["standard"], ringBreaker: ["short"], conquer: ["short"], tierClimb: ["standard"], plinkoRace: ["short"], growEscape: ["short"], thinIce: ["standard"], hotPotato: ["standard"], lastIn: ["standard"], sleepers: ["standard"], barJump: ["standard"] };
    for (const [i, t] of LAB.entries()) {
      const game = BLUEPRINT_CATALOG_IDS[i];
      const hidden = t.binding.variants.find((v) => v.id === t.id)!.hidden;
      // Colour Conquest hidden after it was watched: the page's run parts from the planner's (its reason holds the two renders);
      // --- templates --- (studio2 review round 2, 8) and Tier Climb: no edge of the square is clear for its hook
      // --- blueprint-catalog-c2 --- and Hot Potato: no edge clear either, its balls all over the ring (measured with the plan tool)
      // --- blueprint-catalog-m3 --- and Last One In: Node and the page play different runs of it (measured in both)
      // --- blueprint-catalog-m23 --- and Wake the Sleepers and Bar Jump: no edge clear for their hooks either (measured with the plan tool)
      expect([t.id, hidden === undefined]).toEqual([t.id, game !== "conquer" && game !== "tierClimb" && game !== "hotPotato" && game !== "lastIn" && game !== "sleepers" && game !== "barJump"]);
      expect([t.id, t.ready, templateRecipeById(t.id) === undefined]).toEqual([t.id, !hidden, !!hidden]);
      const r = plannedRecipe(t)!;
      expect([t.id, t.binding.tier, t.family, r.formatCopy, r.musicFirst, r.strategy, r.endings, r.buckets, r.hookKey]).toEqual([t.id, "trial", catalogBlueprint(game).meta.family, true, true, "finish", ["resolved"], lengths[game], `own.${game}`]);
      if (hidden) {
        expect(hidden).toMatch(game === "tierClimb" ? /no edge of the square is clear.*watched/ : game === "hotPotato" || game === "sleepers" || game === "barJump" ? /no edge of the square is clear.*measured with the plan tool/ : game === "lastIn" ? /page's run parted from the planner's.*Node and Chromium played different runs.*measured/ : /page's run parted from the planner's.*watched/);
        continue;
      }
      const platforms = platformsOf(t.id);
      // (Glass Hatchery's plans take seconds each: its sampled test below plans it, the same checks included)
      for (const seed of game === "hatchery" ? [] : [1, 2, 3, 4]) {
        const platform = platforms[(seed - 1) % platforms.length];
        const options = { copy, episode: 3, index: seed };
        const plan = planTemplate(t.id, seed, platform, options);
        const where = `${t.id}/${platform}/${seed}`;
        expect(JSON.stringify(planTemplate(t.id, seed, platform, options)), where).toBe(JSON.stringify(plan));
        expect([where, plan.settings.blPreset, plan.settings.blSpec, plan.settings.blParams, plan.hook]).toEqual([where, game, "", "", (COPY.en as unknown as { ownHooks: Record<string, string> }).ownHooks[game]]);
        // the game's own notes are the music
        expect([where, plan.melodyId, reason(plan, "sound").points]).toEqual([where, null, 10]);
      }
      await breathe();
    }
    // the others are offered by default; Colour Conquest is a battle, as its catalog entry says – offered, once it is shown again, only
    // where the battle family is asked for (--- blueprint-catalog-c2 --- as Thin Ice is, ready, and Hot Potato, hidden)
    expect(readyTemplates().filter((t) => t.mode === "blueprint").map((t) => t.id)).toEqual(LAB.filter((t) => t.ready && t.family !== "battle").map((t) => t.id));
    expect([templateById("lab-game-blueprint-conquer")!.family, templateById("lab-game-blueprint-thin-ice")!.family, templateById("lab-game-blueprint-hot-potato")!.family, readyTemplates("battle").filter((t) => t.mode === "blueprint").map((t) => t.id)]).toEqual(["battle", "battle", "battle", ["lab-game-blueprint-thin-ice"]]);
    // --- blueprint-catalog-m23 --- Wake the Sleepers is a battle and Bar Jump a rhythm game, as their catalog entries say, both hidden
    expect([templateById("lab-game-blueprint-sleepers")!.family, templateById("lab-game-blueprint-bar-jump")!.family, templateById("lab-game-blueprint-sleepers")!.ready, templateById("lab-game-blueprint-bar-jump")!.ready]).toEqual(["battle", "rhythm", false, false]);
  });

  it("readies Glass Hatchery's template as the others (sampled: one platform a seed, rotating, en; its game, rule and notes; the same inputs plan the same JSON; the seed of the bot look's and the run untouched)", { timeout: 180_000 }, async () => {
    expect(SAMPLED).toEqual(["lab-game-blueprint"]);
    let passed = 0;
    for (const seed of [1, 2, 3, 4]) {
      const platform = BOT_PLATFORMS[(seed - 1) % BOT_PLATFORMS.length];
      const options = { copy, episode: 3, index: seed };
      const plan = planTemplate("lab-game-blueprint", seed, platform, options);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec);
      const clarity = clarityOf(crewClipOfPlan(plan, { run }));
      const where = `${platform}/${seed}`;
      // the game, its rule as the hook and its own notes as the music, as the other games' (the test above)
      expect([where, plan.settings.blPreset, plan.settings.blSpec, plan.settings.blParams, plan.hook, plan.melodyId, reason(plan, "sound").points]).toEqual([where, "hatchery", "", "", (COPY.en as unknown as { ownHooks: Record<string, string> }).ownHooks.hatchery, null, 10]);
      if (seed === 1) expect(JSON.stringify(planTemplate("lab-game-blueprint", seed, platform, options)), where).toBe(JSON.stringify(plan));
      expect(clarity.simple.score, where).toBeGreaterThanOrEqual(80);
      if (clarity.gates.every((g) => g.ok)) {
        passed++;
        expect(plan.score, where).toBeGreaterThanOrEqual(75);
      }
      if (seed <= 2) {
        const bot = planTemplate("lab-game-blueprint", seed, platform, { ...options, look: "bot" });
        expect([where, plan.seed, plan.payoff.atSec]).toEqual([where, bot.seed, bot.payoff.atSec]);
        expect(runFactsSync(plan.settings, plan.seed, plan.world, plan.recipe), where).toEqual(runFactsSync(bot.settings, bot.seed, bot.world, bot.recipe));
      }
      await breathe();
    }
    expect(passed).toBeGreaterThanOrEqual(3);
  });

  it("times each game by the moment its finish rule fires, never its timeout: its end banner the one ending, the run over END_HOLD_SEC later, its title block clear of every text", () => {
    for (const t of LAB.filter((x) => x.ready && x.id !== "lab-game-blueprint")) {
      const plan = planOn(t.id);
      const where = t.id;
      const horizon = plan.timing.clipSec + 2;
      const facts = simulateFacts(finderRequestOfSettings(plan.settings, plan.world, horizon), plan.seed, { strategy: "finish" }, horizon);
      // the rule fires at the payoff (MARK_MODES), the run ends with its banner's hold, and the recorder's 0.5 s ends the clip
      expect([where, MARK_MODES.includes("blueprint"), facts.markSec]).toEqual([where, true, plan.payoff.atSec]);
      expect(facts.finishSec - facts.markSec!, where).toBeCloseTo(LAB_END_HOLD_SEC, 1);
      expect(plan.timing.clipSec - plan.payoff.atSec!, where).toBeCloseTo(LAB_END_HOLD_SEC + 0.5, 1);
      // one ending: the game's own banner, no payoff words of the Simple look's beside it
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const clip = crewClipOfPlan(plan, { run });
      expect([where, plan.captionRoles.includes("payoff"), plan.payoff.text, endBannersShown(clip).map((b) => b.start)]).toEqual([where, false, "", [expect.closeTo(plan.payoff.atSec!, 1)]]);
      // its title block (the game's name and counters, the square's top left) is a banner of its own text the whole run: the hook
      // takes the bottom, and the crew's G5 passes
      expect([where, run.action!.banners!.every((b) => b.length > 0)]).toEqual([where, true]);
      const hook = plan.captionRoles.flatMap((r, i) => (r === "hook" ? [i] : []));
      expect([where, hook.map((i) => plan.settings.captions[i].position)]).toEqual([where, hook.map(() => "bottom")]);
      expect([where, clarityOf(clip).pass]).toEqual([where, true]);
      // a text at the top would sit over it: G5 fails it
      const top = { ...plan, settings: { ...plan.settings, captions: captionsAtEdge(plan.settings.captions, hook, "top") } };
      expect([where, clarityOf(crewClipOfPlan(top, { run })).gates.find((g) => g.id === "G5")!.problems]).toEqual([where, expect.arrayContaining(["readableOverBanner"])]);
    }
  });

  it("reveals Earth and Venus's five-petal flower: drawn into the clip's last 1.5 s, held past its end, the harmonograph's figure never drawn", () => {
    const t = templateById("reveal-drawing-machine")!;
    expect([t.ready, t.binding.tier, t.binding.strategy, templateRecipeById(t.id)!.musicFirst]).toEqual([true, "trial", "atEnd", true]);
    for (const seed of [1, 2, 3, 4]) {
      const platform = BOT_PLATFORMS[(seed - 1) % BOT_PLATFORMS.length];
      const plan = planTemplate(t.id, seed, platform, { copy, episode: 3, index: seed });
      const s = plan.settings;
      const where = `${platform}/${seed}`;
      const drawn = s.dmYears * s.dmSecPerYear;
      expect([where, s.dmMachine, s.dmYears, rangeViolations(s)]).toEqual([where, "orbits", 8, []]);
      // the last lines drawn 0.25–0.65 s into the payoff (sound and motion there: G2), the flower held to the clip's end, its rewind after
      expect([where, drawn - plan.payoff.atSec! >= 0.25 - 1e-9 && drawn - plan.payoff.atSec! <= 0.65 + 1e-9, drawn + s.dmHold > plan.timing.clipSec]).toEqual([where, true, true]);
      // its cycle is longer than the clip, which Export whole loops records at its set length
      expect(drawn + s.dmHold + s.dmRewind, where).toBeGreaterThan(plan.timing.clipSec);
      const run = runSync(s, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      expect([where, clarityOf(crewClipOfPlan(plan, { run })).pass, plan.hook]).toEqual([where, true, "Guess what it draws."]);
      // --- templates --- (step 2's review round 1, 14) the marks left unjoined: no five-pointed star in the orbit's circle over the
      // flower (the mode's default joins them); a drawn-only switch, so the run is the one the star's clip played
      expect([where, s.dmPentagram, defaultSettings("drawingMachine").dmPentagram]).toEqual([where, false, true]);
      if (seed === 1) expect(JSON.stringify(runSync({ ...s, dmPentagram: true }, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec))).toBe(JSON.stringify(run));
    }
  });

  it("draws the boss rush's hook from its format, 'Pick one before it starts.', in en, pl and es, where its recipe's names the boss and the division in one clause over G5's 7 words", () => {
    const boss = templateById("who-wins-fight-league-boss")!;
    expect([boss.ready, boss.family, boss.binding.variants.find((v) => v.id === boss.id)!.hidden]).toEqual([true, "battle", undefined]);
    for (const locale of ["en", "pl", "es"] as const) {
      const plan = planTemplate(boss.id, 1, "reels", { copy: COPY[locale], locale, episode: 3, index: 1 });
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const clarity = clarityOf(crewClipOfPlan(plan, { run }));
      expect([locale, plan.hook, clarity.gates.find((g) => g.id === "G5")!.ok]).toEqual([locale, (COPY[locale] as unknown as { formats: { whoWins: { hookB: string } } }).formats.whoWins.hookB, true]);
    }
    // the reason it was hidden still holds for its recipe's own hook: one clause of 8 words or more, which no clause cut shortens
    const own = planClip(recipeById("fight-boss")!, 1, "reels", { copy, episode: 3, index: 1, look: "simple" });
    expect(wordCount(own.hook)).toBeGreaterThan(SIMPLE_TEXT.hookWordsMax);
    // the bot's own Boss rush keeps its words; the template is offered only where the battle family is asked for
    expect(readyTemplates().map((x) => x.id)).not.toContain(boss.id);
    expect(readyTemplates("battle").map((x) => x.id)).toContain(boss.id);
  });

  it("keeps Lines and Circle Illusion experimental with what was measured and watched: no picture to guess, and the white spaces' revealed as its run ends", () => {
    expect(EXPERIMENTAL.lines).toMatch(/12 of 12.*fan.*never a picture.*watched/);
    expect(EXPERIMENTAL.illusion).toMatch(/fixed length.*no picture.*watched.*0\.5 s.*G2.*0 of 12/);
    // Circle Illusion's run is its fixed length, whole cycles that cover the clip
    const illusion = plannedRecipe(templateById("reveal-illusion")!)!;
    const plan = planClip(illusion, 1, "reels", { copy, look: "simple", template: "reveal-illusion", episode: 3, index: 1 });
    expect([plan.settings.ilType, plan.settings.ilCycles * 4 >= plan.timing.clipSec, plan.settings.ilCycles * 4 < plan.timing.clipSec + 4]).toEqual(["lines", true, true]);
    // the white spaces' picture, timed by its reveal: the run ends there, so the clip shows it for the recorder's 0.5 s (G2)
    const reveal = { ...illusion, strategy: "finish" as const, settings: (ctx: RecipeContext) => ({ ...illusion.settings(ctx), ilType: "whitespace" as const }) };
    for (const seed of [1, 2]) {
      const p = planClip(reveal, seed, "reels", { copy, look: "simple", template: "reveal-illusion", episode: 3, index: seed });
      const run = runSync(p.settings, p.seed, p.world, p.recipe, p.timing.clipSec, p.payoff.atSec);
      expect([seed, clarityOf(crewClipOfPlan(p, { run })).gates.find((g) => g.id === "G2")!.problems]).toEqual([seed, expect.arrayContaining(["payoffLandsNotShown"])]);
    }
  });

  it("binds 50 of 50: every binding ready, or experimental with its reason, or – the square race and Ball Drop – proven with its one variant hidden with its reason", () => {
    expect(BINDINGS).toHaveLength(MODE_IDS.length);
    const perFormat: Record<string, [number, number, number]> = {};
    for (const b of BINDINGS) {
      const row = (perFormat[b.format] ??= [0, 0, 0]);
      if (b.ready) row[0]++;
      else if (b.tier === "experimental") row[1]++;
      else row[2]++;
      if (b.tier === "experimental") expect([b.mode, (EXPERIMENTAL[b.mode] ?? "").length > 80, /waits for/.test(EXPERIMENTAL[b.mode] ?? "")]).toEqual([b.mode, true, false]);
      if (!b.ready && b.tier !== "experimental") expect([b.mode, b.variants.every((v) => (v.hidden ?? "").length > 20)]).toEqual([b.mode, true]);
    }
    // [ready, experimental, proven with every variant hidden]
    // (--- templates --- studio round 1, 10 and 11: Perfect Fit, Beat Machines and the Wave Tank experimental, Ball Drop's one variant
    // hidden; Collision Playground ready, timed by its drop)
    // (--- templates --- studio2 review round 2, 17: Bouncing Shapes experimental, the aim format's Bullseye ready)
    // (--- song-ring --- Song Ring ready on the beat, timed by its final chord: 28 of 28 plans pass every gate read with the payoff's moment)
    expect(perFormat).toEqual({ getOut: [7, 0, 0], smash: [4, 0, 0], fill: [1, 2, 0], count: [3, 1, 0], whoWins: [7, 0, 1], aim: [1, 2, 0], lineUp: [8, 0, 0], onTheBeat: [2, 5, 1], reveal: [2, 2, 0], labGame: [1, 0, 0] });
    // 35 modes as 44 templates (--- templates --- studio2 review round 2, 8: 45 until Tier Climb's was hidden; 17: 44 until Bouncing Shapes'; --- song-ring --- 43 until Song Ring's)
    // (--- blueprint-catalog-c2 --- 45 with Mode Lab's Thin Ice, a variant of a binding already ready)
    // (--- sand-plate --- 36 as 46 with Sand Plate's reveal, timed by its full chord: 36 of 36 plans pass every gate)
    expect([BINDINGS.filter((b) => b.ready).length, readyTemplates("all").length]).toEqual([36, 46]);
  });
});

// --- templates --- (studio2 review round 2, 7-12) what the second review round watched in the renders, measured and fixed at the root
// --- finales-in-clip --- (review fix) The page paces of B6 (lib/clipPacing.ts) are a first visit's run, not the runs the templates
// were measured on: a ready template of a paced mode plays each paced field it does not set itself at the mode's own value – the
// value every other mode's settings carry (Bullseye's rigged 10th shot steered aim-bullseye's payoff into the bull, and the maze's
// first-out rule and 25 s limit ended who-wins-maze's plans 0.5 s before their clips).
describe("--- finales-in-clip --- the templates keep the runs they were measured on", () => {
  const B6_PACED: readonly ModeId[] = ["runner", "vortex", "bullseye", "race", "journey", "orbGrid", "maze", "paddle"];
  it("plays every paced field a ready template does not set at the mode's own value", { timeout: 120_000 }, () => {
    const own = defaultSettings("classic") as unknown as Record<string, unknown>;
    const ready = readyTemplates("all").filter((t) => B6_PACED.includes(t.mode));
    expect(ready.map((t) => t.id).sort()).toEqual(["aim-bullseye", "get-out-journey", "line-up-orb-grid", "who-wins-maze"]);
    for (const t of ready) {
      const paced = Object.keys(clipPacingDefaults(t.mode));
      expect(paced.length, t.id).toBeGreaterThan(0);
      const setByTemplate = new Set<string>();
      for (const bucket of ["short", "standard", "long"] as const) {
        const ctx: RecipeContext = { rng: seededRandom(5), bucket, ending: "resolved", payoffTarget: 16, roster: SERIES_ROSTER, planSeed: 5 };
        for (const key of Object.keys({ ...t.binding.patch, ...t.binding.generate?.(ctx), ...(t.recipe ? t.recipe.settings({ ...ctx, rng: seededRandom(5) }) : {}) })) setByTemplate.add(key);
      }
      for (const seed of [1, 2]) {
        for (const platform of ["reels", "shorts"] as const) {
          const plan = planTemplate(t.id, seed, platform, { copy, search: false });
          const s = plan.settings as unknown as Record<string, unknown>;
          for (const field of paced.filter((f) => !setByTemplate.has(f))) expect([t.id, field, s[field]]).toEqual([t.id, field, own[field]]);
        }
      }
    }
    // the two the review found: no rigged shot in aim-bullseye, every ball out within 60 s in who-wins-maze
    const aim = planTemplate("aim-bullseye", 1, "reels", { copy, search: false });
    const maze = planTemplate("who-wins-maze", 1, "reels", { copy, search: false });
    expect([aim.settings.byPerfect, maze.settings.mzFirstOut, maze.settings.mzDuration]).toEqual([0, false, 60]);
  });

  // --- territory-swing --- (merge check) who-wins-territory was measured on Territory's swing, a power every 2 s with a reach of 4 tiles,
  // the page's pace since B4: the template names it itself, so its plans and links keep it whatever the page's pace is later
  it("plays who-wins-territory on Territory's swing (a reach of 4 every 2 s), set by the template itself, and its links name it", () => {
    const t = templateById("who-wins-territory")!;
    for (const bucket of ["short", "standard"] as const) {
      const ctx: RecipeContext = { rng: seededRandom(5), bucket, ending: "cliffhanger", payoffTarget: 16, roster: SERIES_ROSTER, planSeed: 5 };
      const patch = { ...t.binding.patch, ...t.binding.generate?.(ctx) };
      expect([bucket, patch.tyRadius, patch.tyPowerEvery]).toEqual([bucket, 4, 2]);
    }
    for (const seed of [1, 2]) {
      const plan = planTemplate("who-wins-territory", seed, "reels", { copy, search: false });
      const link = new URL(plan.shareUrl).searchParams;
      expect([seed, plan.settings.tyRadius, plan.settings.tyPowerEvery, link.get("tyr"), link.get("tye")]).toEqual([seed, 4, 2, "4", "2"]);
    }
  });
});

describe("the second review round, findings 7-12: the clip's end, the hook's edge, a beat to hear, a leader to back, the post's words, a climax heard", () => {
  /** A template's plan on its platforms, rotating by seed. */
  const planAt = (id: string, seed: number, options: Partial<Parameters<typeof planTemplate>[3]> = {}) => {
    const platforms = platformsOf(id);
    return planTemplate(id, seed, platforms[(seed - 1) % platforms.length], { copy, episode: 3, index: seed, ...options });
  };
  const gateOf = (plan: ClipPlan, run: ReturnType<typeof runSync>, id: string) => clarityOf(crewClipOfPlan(plan, { run })).gates.find((g) => g.id === id)!;

  it("settles Brick Smash past the clip's end, so the picture never flies back in under 'Smashed.'; the rebuild, where a clip shows it, fails G4 and is named in the screen view", async () => {
    for (const bucket of ["short", "standard"] as const) {
      const sec = brickSettleSec(bucket);
      expect([bucket, rangeViolations({ ...defaultSettings("brickRebuild"), brSettle: sec })]).toEqual([bucket, []]);
      // a resolved clip's payoff comes at 80 % of it or later, so it runs on at most a fifth of its bucket's longest clip after it
      expect(sec).toBeGreaterThanOrEqual((1 - PAYOFF_BAND.from) * (BUCKET_SECONDS[bucket].max + 0.5) + BR_SETTLE_PAST_SEC - 1e-9);
    }
    // the mode's own settle is as it was
    expect(defaultSettings("brickRebuild").brSettle).toBe(1);
    let resolved = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const plan = planAt("smash-brick-rebuild", seed);
      const where = `${plan.platform}/${seed}`;
      expect([where, plan.settings.brSettle]).toEqual([where, brickSettleSec(plan.bucket)]);
      if (plan.ending !== "resolved") continue;
      resolved++;
      const clip = crewClipOfPlan(plan, { run: runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec) });
      expect([where, payoffUndone(clip), clip.timing.clipSec - plan.payoff.atSec! + BR_SETTLE_PAST_SEC <= plan.settings.brSettle + 1e-9]).toEqual([where, null, true]);
      // the run itself: still settling, not rebuilding, at the clip's last frame
      const request = finderRequestOfSettings(plan.settings, plan.world, plan.timing.clipSec + 1);
      const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, plan.seed);
      let elapsed = 0;
      while (elapsed < 1000 * plan.timing.clipSec - 1e-6) {
        engine.update(1000 / 60, 0);
        elapsed += stepPlaybackMs(engine, 1000 / 60);
        engine.consumeSoundEvents();
      }
      expect([where, engine.getBrickRebuildView().phase]).toEqual([where, "settle"]);
      // at the mode's 1 s settle the rebuild comes a second after the payoff, under its words: G4 fails it, and the screen view says so
      const oneSec = crewClipOfPlan({ ...plan, settings: { ...plan.settings, brSettle: 1 } }, { run: clip.run! });
      expect([where, payoffUndone(oneSec)?.sec]).toEqual([where, expect.closeTo(plan.payoff.atSec! + 1, 6)]);
      expect([where, clarityOf(oneSec).gates.find((g) => g.id === "G4")!.problems]).toEqual([where, expect.arrayContaining(["wordsMatchPictureOverUndone"])]);
      expect(screenView(oneSec).text, where).toMatch(/to the end: the bricks fly back in from outside the box and build the picture again/);
      await breathe();
    }
    expect(resolved).toBeGreaterThan(0);
    // its count of bricks under the box, which the renderer draws whenever the loop HUD is off (the Simple look's), is on screen in
    // both views: never "nothing else" beside it, never "no counter drawn"
    const plan = planAt("smash-brick-rebuild", 1);
    expect([plan.settings.loopHud, hudsOn(plan.settings).map((h) => h.id)]).toEqual([false, ["mode:brickRebuild"]]);
    expect(hudsOn({ ...plan.settings, loopHud: true }).map((h) => h.id)).not.toContain("mode:brickRebuild");
    const clip = crewClipOfPlan(plan);
    expect(screenView(clip).text).toContain("also on screen: a count of the bricks left, under the box");
    // (--- templates --- studio2 review round 2, 15: that count is the clip's countdown, its HUD's)
    expect(intentView(clip).text).toMatch(/beats\.countdown: walls by hud/);
  });

  it("hides Tier Climb: its hook, pushed off the game's title block, sat over the merges it describes; no ready template's hook sits so (G5)", async () => {
    const t = templateById("lab-game-blueprint-tier-climb")!;
    expect([t.ready, templateRecipeById(t.id), t.binding.variants.find((v) => v.id === t.id)!.hidden]).toEqual([false, undefined, expect.stringMatching(/no edge of the square is clear.*merges into 3 and 4.*watched/)]);
    // planned all the same (its recipe as the studio would plan it), its hook takes the bottom and hides the orbs there on most plans
    const recipe = plannedRecipe(t)!;
    let pushed = 0;
    for (const seed of [1, 2, 3, 4]) {
      const plan = planClip(recipe, seed, "reels", { copy, look: "simple", template: t.id, episode: 3, index: seed });
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const over = hookPushedOverAction(crewClipOfPlan(plan, { run }));
      if (over) {
        pushed++;
        expect([seed, over.sec > 1, gateOf(plan, run, "G5").problems]).toEqual([seed, true, expect.arrayContaining(["readableHookOverAction"])]);
      }
      await breathe();
    }
    expect(pushed).toBeGreaterThanOrEqual(3);
    // the hooks the same title block (and Glass Smash's STAGE banners) push to the bottom elsewhere hide half their samples at most
    for (const id of ["lab-game-blueprint-ring-breaker", "lab-game-blueprint-plinko-race", "lab-game-blueprint-grow-escape", "get-out-glass"]) {
      for (const seed of [1, 2]) {
        const plan = planAt(id, seed);
        const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
        expect([id, seed, hookPushedOverAction(crewClipOfPlan(plan, { run }))]).toEqual([id, seed, null]);
      }
      await breathe();
    }
  });

  it("gives Collision Playground ten orbs, a bump a note a viewer hears, and a hook that says the switch is coming; a wash of notes fails G4", async () => {
    for (const seed of [1, 2, 3, 4]) {
      const plan = planAt("on-the-beat-collide", seed);
      const where = `${plan.platform}/${seed}`;
      expect([where, plan.settings.cpCount, plan.settings.ballRadius, plan.settings.ballSpeed >= 200 && plan.settings.ballSpeed <= 240, rangeViolations(plan.settings)]).toEqual([where, 10, 4, true, []]);
      expect([where, plan.hook]).toEqual([where, (COPY.en as unknown as { ownHooks: Record<string, string> }).ownHooks.collide]);
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const clip = crewClipOfPlan(plan, { run });
      expect([where, beatWashPerSec(clip), run.moment!.soundsMedian! / 0.75 <= CLARITY.beatNotesPerSecMax]).toEqual([where, null, true]);
      // the 100-140 orbs it had played the sound's ceiling: a wash, which G4 now fails
      if (seed === 1) {
        const crowd = { ...plan.settings, cpCount: 140, ballRadius: defaultSettings("collide").ballRadius, ballSpeed: defaultSettings("collide").ballSpeed };
        const washRun = runSync(crowd, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
        const wash = crewClipOfPlan({ ...plan, settings: crowd }, { run: washRun });
        expect([beatWashPerSec(wash)! > 300, clarityOf(wash).gates.find((g) => g.id === "G4")!.problems]).toEqual([true, expect.arrayContaining(["wordsMatchPictureBeatWash"])]);
      }
      await breathe();
    }
    // its own hook, in every language: at most 7 words, its two clauses the two lines a reader breaks them at
    for (const locale of ["en", "pl", "es"] as const) {
      const hook = (COPY[locale] as unknown as { ownHooks: Record<string, string> }).ownHooks.collide;
      expect([locale, wordCount(hook) <= SIMPLE_TEXT.hookWordsMax, hook.length <= (locale === "en" ? 42 : 52), (hook.match(/[.!?]/g) ?? []).length]).toEqual([locale, true, true, 2]);
    }
  });

  it("cuts Land Claim where one of its two sides leads by a tenth of the land, so 'Who wins?' has a leader to back", async () => {
    expect(LC_LEAD_MIN).toBe(0.1);
    let refusedSeen = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const plan = planAt("who-wins-land-claim", seed);
      const where = `${plan.platform}/${seed}`;
      expect([where, plan.settings.lcTeams, plan.settings.lcRule, plan.ending, plan.timing.found, rangeViolations(plan.settings)]).toEqual([where, 2, "claim", "cliffhanger", true, []]);
      const request = finderRequestOfSettings(plan.settings, plan.world, plan.timing.clipSec + 3);
      expect([where, landClaimLeadAt(request, plan.seed, plan.timing.clipSec) >= LC_LEAD_MIN - 1e-9]).toEqual([where, true]);
      // a seed whose two sides are level at its cut is refused by the outcome it would otherwise meet
      if (!refusedSeen) {
        for (let k = 1; k <= 40 && !refusedSeen; k++) {
          const facts = outcomeRunOf(request, k, "winner", plan.timing.clipSec + 3).facts;
          if (facts.atSec < 0 || facts.winner < 0) continue;
          const lead = landClaimLeadAt(request, k, Math.floor(facts.atSec - CLIFF_GAP_SEC.min + 1e-9));
          if (lead < LC_LEAD_MIN) {
            expect([k, facts.matched]).toEqual([k, false]);
            refusedSeen = true;
          }
        }
      }
      await breathe();
    }
    expect(refusedSeen).toBe(true);
  });

  it("posts the question and the hashtags a template's own hook asks for, never its format's that ask about something else, in en, pl and es", () => {
    const own: Record<string, { hook: RegExp; not: RegExp }> = {
      "aim-box": { hook: /zero/i, not: /bullseye|trickshot|willithit/i },
      "count-conveyor": { hook: /\d/, not: /guessthenumber|guess before/i },
      "line-up-double-pendulum": { hook: /split/i, not: /perfectsync/i },
    };
    for (const [id, words] of Object.entries(own)) {
      const r = templateRecipeById(id) ?? plannedRecipe(templateById(id)!)!; // (--- templates --- studio2 review round 2, 17: a hidden one's binding's)
      expect([id, r.postKey]).toEqual([id, `ownPost.${r.modes[0]}`]);
      for (const locale of ["en", "pl", "es"] as const) {
        const posts = (COPY[locale] as unknown as { ownPosts: Record<string, { postQuestion: string; hashtags: string }> }).ownPosts[r.modes[0]];
        // (--- templates --- studio2 review round 2, 17: a hidden binding's post too – Bouncing Shapes' – from its binding's recipe)
        const t = templateById(id)!;
        const plan = t.ready ? planTemplate(id, 1, platformsOf(id)[0], { copy: COPY[locale], locale, episode: 3, index: 1, search: false }) : planClip(plannedRecipe(t)!, 1, "reels", { copy: COPY[locale], locale, look: "simple", template: id, episode: 3, index: 1, search: false });
        const where = `${id}/${locale}`;
        expect([where, plan.post.question, posts.postQuestion.trim().endsWith("?")]).toEqual([where, posts.postQuestion, true]);
        for (const tag of posts.hashtags.split(/\s+/)) expect([where, plan.post.hashtags]).toEqual([where, expect.arrayContaining([tag])]);
        if (locale === "en") {
          expect([where, words.hook.test(plan.hook), words.not.test(plan.post.caption)]).toEqual([where, true, false]);
          // the studio's listing (the brainstormer's and the producer's) has its own post, and no payoff words where none are drawn
          const listed = studioTemplates({ family: "all" }, COPY.en).templates.find((x) => x.id === id)?.words;
          if (t.ready) expect([where, listed?.postQuestion, listed?.hashtags, !!listed && "payoff" in listed]).toEqual([where, posts.postQuestion, posts.hashtags, r.payoffWords !== false]);
        }
      }
    }
    // every own post exists in the three languages, each with its question and 2-4 tags
    const keys = Object.keys((COPY.en as unknown as { ownPosts: Record<string, unknown> }).ownPosts).sort();
    expect(keys).toEqual(["box", "conveyor", "doublePendulum"]);
    for (const locale of ["pl", "es"] as const) expect(Object.keys((COPY[locale] as unknown as { ownPosts: Record<string, unknown> }).ownPosts).sort()).toEqual(keys);
    for (const locale of ["en", "pl", "es"] as const)
      for (const k of keys) {
        const p = (COPY[locale] as unknown as { ownPosts: Record<string, { postQuestion: string; hashtags: string }> }).ownPosts[k];
        const tags = p.hashtags.split(/\s+/);
        expect([locale, k, tags.length >= 2 && tags.length <= 4, tags.every((t) => /^#[\p{Ll}\p{N}]+$/u.test(t))]).toEqual([locale, k, true, true]);
      }
  });

  it("plays the conveyor's ALL OUT! with its chord, and G2 fails a silent payoff the clip then ends on in silence, words on screen or not", async () => {
    for (const seed of [1, 2, 3, 4]) {
      const plan = planAt("count-conveyor", seed);
      const where = `${plan.platform}/${seed}`;
      const run = runSync(plan.settings, plan.seed, plan.world, plan.recipe, plan.timing.clipSec, plan.payoff.atSec);
      const m = run.moment!;
      expect([where, m.sounds >= 1, m.accent, m.chordMax >= 4]).toEqual([where, true, true, true]);
      const g2 = gateOf(plan, run, "G2");
      expect([where, g2.ok]).toEqual([where, true]);
      // the same clip before the chord: nothing heard at ALL OUT!, then silence to the end under its banner – G2 fails it now
      const silent = { ...run, moment: { ...m, sounds: 0, notes: 0, chordMax: 0, accent: false, silentTailSec: 2.3 } };
      expect([where, gateOf(plan, silent, "G2").problems]).toEqual([where, expect.arrayContaining(["payoffLandsSilentEnd"])]);
      // a payoff heard, with the same silent hold after it (Spiral Glass's GLASS CLEARED, Merge Ring's FINAL FORM, every arena's champion): not this
      expect([where, gateOf(plan, { ...run, moment: { ...m, silentTailSec: 2.3 } }, "G2").problems]).not.toContain("payoffLandsSilentEnd");
      await breathe();
    }
  });
});

// --- templates --- (studio2 review round 2, 13-17) what the second review round's renders showed: Grow's trails and glow, Shatter's
// flicker, Brick Smash's counter, Target's texts over its stake, Bouncing Shapes' payoff – each fixed in its template or the planner
describe("the second review round, findings 13-17: a ball that fills its ring, rings that drift, a counter counted, a stake kept clear, a race to zero", () => {
  const planOn = (id: string, seed: number, platform: BotPlatform, options: Partial<Parameters<typeof planTemplate>[3]> = {}) => planTemplate(id, seed, platform, { copy, episode: 3, index: seed, ...options });

  it("draws Grow's ball without trails or glow in the Simple look only, and grows it at its short length's fastest rate, every fill found", () => {
    expect([...BALL_FILLS_ARENA_MODES]).toEqual(["grow"]);
    expect(simpleLookPatch(defaultSettings("grow"), "picture")).toMatchObject({ showTrails: false, showGlow: false });
    for (const mode of MODE_IDS.filter((m) => m !== "grow")) expect([mode, simpleLookPatch(defaultSettings(mode), "picture")]).toEqual([mode, expect.objectContaining({ showTrails: SIMPLE_LOOK.showTrails, showGlow: SIMPLE_LOOK.showGlow })]);
    for (const platform of BOT_PLATFORMS) {
      for (const seed of [1, 2, 3, 4]) {
        const calm = planOn("fill-grow", seed, platform);
        const bot = planOn("fill-grow", seed, platform, { look: "bot" });
        const where = `${platform}/${seed}`;
        expect([where, calm.settings.showTrails, calm.settings.showGlow, calm.settings.growRate, calm.timing.found, calm.bucket]).toEqual([where, false, false, 10, true, "short"]);
        // the bot look keeps them (its checklist's look item whole); the run and the seed are the same in both looks
        expect([where, bot.settings.showTrails, bot.settings.showGlow, bot.settings.growRate, bot.seed]).toEqual([where, true, true, 10, calm.seed]);
        expect([where, reason(calm, "look").points, calm.score >= 75]).toEqual([where, 3, true]);
      }
    }
    // the bot's own recipe draws its growth as before (7-10 a short clip), its plan byte for byte
    const day = planClip(recipeById("grow-fill")!, 2, "reels", { copy, episode: 3, index: 1 });
    expect([day.settings.showTrails, day.settings.showGlow, day.template]).toEqual([true, true, undefined]);
  });

  it("turns Shatter's rings at a fifth of the mode's speed, so neighbouring rings line up about once a second, not four times", () => {
    const recipe = templateRecipeById("get-out-shatter")!;
    for (const bucket of ["short", "standard"] as const) {
      const s = { ...defaultSettings("shatter"), ...recipe.settings({ rng: seededRandom(7), bucket, ending: "cliffhanger", payoffTarget: 12, roster: SERIES_ROSTER, planSeed: 7 }) };
      expect([bucket, s.rotationSpeed, rangeViolations(s)]).toEqual([bucket, 0.2, []]);
    }
    expect(defaultSettings("shatter").rotationSpeed).toBe(1);
    // 18 segments a ring, the rings turning each the other way at 0.8 × rotationSpeed rad/s (engine.ts wallRotationRate)
    const alignHz = (rs: number) => (2 * 0.8 * rs) / ((2 * Math.PI) / 18);
    expect([alignHz(1) > 4, alignHz(0.2) < 1]).toEqual([true, true]);
    for (const platform of BOT_PLATFORMS) expect([platform, planOn("get-out-shatter", 1, platform).settings.rotationSpeed]).toEqual([platform, 0.2]);
  });

  it("counts Brick Smash's bricks under its box as its countdown where its renderer draws them, the loop HUD off", () => {
    for (const platform of BOT_PLATFORMS) {
      const calm = planOn("smash-brick-rebuild", 1, platform);
      const where = platform;
      expect([where, calm.settings.loopHud, calm.countdown, hudsOn(calm.settings).find((h) => h.id === "mode:brickRebuild")?.counts]).toEqual([where, false, { kind: "walls", source: "hud" }, true]);
      expect([where, reason(calm, "countdown").key, reason(calm, "countdown").points]).toEqual([where, "countdownHud", 10]);
      const clip = crewClipOfPlan(calm, { run: runSync(calm.settings, calm.seed, calm.world, calm.recipe, calm.timing.clipSec) });
      expect([where, screenView(clip).text]).toEqual([where, expect.stringContaining("also on screen: a count of the bricks left, under the box")]);
      // the bot look draws the loop HUD's own counter line in its place, which the checklist does not credit, as before
      const bot = planOn("smash-brick-rebuild", 1, platform, { look: "bot" });
      expect([where, bot.settings.loopHud, reason(bot, "countdown").key]).toEqual([where, true, "countdownMissing"]);
    }
  });

  it("keeps Target's hook and closing question off the segment to hit next: its stake in the action track, ranked before the balls", () => {
    expect([...STAKE_MODES]).toEqual(["target"]);
    const plan = planOn("smash-target", 1, "reels");
    const track = actionTrackSync(plan.settings, plan.seed, plan.world, plan.timing.clipSec);
    expect([isActionTrack(track), track.stakes?.length]).toEqual([true, track.samples.length]);
    expect(track.stakes!.every((x) => actionCellsOf(x).length > 0 || x === "")).toBe(true);
    expect(actionTrackSync(defaultSettings("classic"), 1, null, 3).stakes).toBeUndefined();
    // a stake counts as the action a text may not hide (the Simple score's textOverAction reads actionUnder)
    const stakeAt = track.stakes!.findIndex((x) => x !== "");
    expect([stakeUnder(track, stakeAt, { left: 0, top: 0, right: 1, bottom: 1 }), actionUnder({ ...track, samples: track.samples.map(() => "") }, stakeAt, { left: 0, top: 0, right: 1, bottom: 1 })]).toEqual([true, true]);
    // a stake at the top the whole clip, a ball under the bottom the whole clip: the stake ranks first, the text goes to the bottom
    const g = ACTION_GRID;
    const cellsIn = (rows: number[]) => rows.flatMap((r) => Array.from({ length: g }, (_, c) => (r * g + c).toString(36).padStart(2, "0"))).join("");
    const k = Math.ceil(plan.timing.clipSec / ACTION_STEP_SEC);
    const synthetic: ActionTrack = { stepSec: ACTION_STEP_SEC, grid: g, samples: Array(k).fill(cellsIn([16, 17, 18])), stakes: Array(k).fill(cellsIn([1, 2, 3])) };
    const roles = plan.captionRoles;
    const placed = placeSimpleTexts(plan.settings.captions, roles, synthetic, plan.settings, plan.timing.clipSec);
    for (const message of captionMessagesOf(roles)) expect([roles[message[0]], placed[message[0]].position]).toEqual([roles[message[0]], "bottom"]);
    // every plan: each message covers the stake no longer than it would at the other edge
    for (const platform of BOT_PLATFORMS) {
      for (const seed of [1, 2, 3, 4]) {
        const p = planOn("smash-target", seed, platform);
        const t = actionTrackSync(p.settings, p.seed, p.world, p.timing.clipSec);
        for (const message of captionMessagesOf(p.captionRoles)) {
          const edge = p.settings.captions[message[0]].position as "top" | "bottom";
          const here = stakeCoverSec(p.settings.captions, message, t, p.timing.clipSec);
          const there = stakeCoverSec(captionsAtEdge(p.settings.captions, message, edge === "top" ? "bottom" : "top"), message, t, p.timing.clipSec);
          expect([`${platform}/${seed}/${p.captionRoles[message[0]]}`, here <= there + 1e-9]).toEqual([`${platform}/${seed}/${p.captionRoles[message[0]]}`, true]);
        }
      }
    }
  });

  it("hides Bouncing Shapes with what was watched: its payoff, the first shape at zero, was drawn faded while the other one bounced on bright, and its pop waits for a review", () => {
    const b = MODE_TEMPLATES.box;
    // (--- box-finale --- E4 review: the reason says what was watched and what is drawn now, a pop no review has watched yet)
    expect([b.tier, b.ready, EXPERIMENTAL.box]).toEqual(["experimental", false, expect.stringMatching(/was drawn faded.*pops into confetti.*no review has watched/)]);
    expect(readyTemplates("all").some((t) => t.mode === "box")).toBe(false);
    expect(() => planTemplate("aim-box", 1, "reels", { copy, search: false })).toThrow(/ready template/);
    // its binding still plans – two squares, the first at zero its payoff –: what hid it is what the render showed, a stopped shape faded
    const plan = planClip(plannedRecipe(templateById("aim-box")!)!, 1, "reels", { copy, look: "simple", template: "aim-box", episode: 3, index: 1 });
    expect([plan.settings.boxShapeCount, plan.payoff.type, plan.timing.found]).toEqual([2, "hit", true]);
    // the aim format keeps a ready template: Bullseye's
    expect(readyTemplates().filter((t) => t.format.id === "aim").map((t) => t.id)).toEqual(["aim-bullseye"]);
  });
});
