import { midiToFrequency } from "@/lib/audio/scales";
import { emptyStats, MAX_TEAMS, type BallStats } from "../ballStats";
import type { Ball, GameMode, ModeContext } from "../types";
import { TWO_PI, arenaRadius } from "../types";
import { wobbleStrength } from "../wobble";
import { teamResult } from "@/lib/teams";
import { atLeastMin, memoryCeiling } from "@/lib/uncap"; // --- uncap-all ---
import { ringEndSting } from "../endSting"; // --- end-sting ---
// --- string-circle --- the circle style: its settings, arena, cadence, cut test, coverage and line-up (lib/physics/modes/stringCircle.ts)
import {
  DEFAULT_STRING_CIRCLE_SETTINGS,
  SC_CURL,
  SC_CURL_SPREAD,
  SC_DISSOLVE_GHOSTS,
  SC_SNAP_GHOSTS,
  FAN_BUCKETS,
  FanIndex,
  SC_HEX_APOTHEM,
  SC_SNAP_GAP_STEPS,
  SC_STRING_CEILING,
  SC_TWANG_GAP_STEPS,
  SC_TWANG_LEVEL,
  SC_TWANG_NOTES,
  STRING_CIRCLE_RANGES,
  anchorsDue,
  bearingDelta,
  circleLineup,
  circleSettingsOf,
  coverageLeaders,
  createCircleState,
  readStringCircleParams,
  resolveStringCircleInto,
  rimAt,
  rimHit,
  scCuts,
  snapFrequency,
  snapLevel,
  rimShares,
  steadyLeaders,
  twangFrequency,
  updateCoverage,
  updateSteadyShare,
  verdictRim,
  wallOverlap,
  writeStringCircleParams,
  type ScArena,
  type StringCircleSettingFields,
  type StringCircleSettings,
  type StringCircleState,
} from "./stringCircle";
// --- end string-circle ---
// --- string-battle-alive --- the strings life rule and the final duel (lib/physics/modes/stringDuel.ts)
import {
  DEFAULT_SB_DUEL,
  DEFAULT_SB_LIFE,
  SB_CIRCLE_STALL_GRACE_MS,
  SB_CIRCLE_STALL_MS,
  SB_CIRCLE_STRINGS_CAP,
  SB_DUEL_AIM,
  SB_DUEL_CUT_GAP_MS,
  SB_DUEL_RISER_SEC,
  SB_DUEL_TRAIL_EVERY,
  clearTrails,
  createDuelTrails,
  duelBeatGapMs,
  duelBpm,
  duelDroneFrequency,
  duelSurge,
  homingTurn,
  isSbLife,
  pushTrail,
  stallCap,
  stringsHeld,
  threadLeaders,
  type DuelTrails,
  type SbDuelSound,
  type SbLife,
} from "./stringDuel";
// --- end string-battle-alive ---

/**
 * String Battle ("stringBattle" mode, battle family – feature odd-string-battle): the oddplayground "WEB DOMINION"
 * reel (#stringbattle #circleduel). 2–6 numbered balls bounce inside one thin circular ring. Every wall bounce anchors
 * a glowing "web" string at the impact point on the ring; the string stays attached to its ball and follows it (a
 * straight thread anchor → ball), so every ball drags a fan of threads – at most `maxStrings` of them, the oldest
 * detaching with a fade. The combat rule decides who loses a life:
 *
 *  - `cut` (default): a ball crossing an enemy thread cuts it and the thread's owner loses a life (the thread snaps and
 *    plays a pluck pitched by its length);
 *  - `touch`: a ball touching an enemy thread loses a life itself (the threads are lasers – the one it touched snaps);
 *  - `collide`: ball-to-ball collisions cost the slower ball a life (the threads are decoration). Every ring bounce draws
 *    the ball's cruising speed afresh (`SB_SPEED_SPREAD`), so which ball is the slower one changes from clash to clash.
 *
 * A thread cuts and burns along its whole length, from its anchor on the ring up to its ball (`SB_CUT_SPAN`; only the
 * stub `SB_REACH_GAP` past the two balls' bodies next to its owner is spared, so touching a ball never cuts its whole
 * fan) – and only a ball's own move across it cuts (`cutsThread()`), never the thread sweeping over a ball as its owner
 * flies past.
 *
 * After a lost life a ball is shielded for a moment (`SB_INVULN_MS`: its web cannot be cut, it passes through lasers,
 * it takes no collision damage), so one slash through a fan costs one life and the battle gets its rhythm. A
 * ball at 0 lives shatters (a glass-like burst, a noise burst) and its threads dissolve; the last ball standing wins –
 * or, with a clip limit (`duration`), the survivors with the most lives when it runs out (then the most kills, the most
 * bounces; --- steady-verdict --- with its `steady` flag on: then the most rim, in the circle style, or the most live threads,
 * in the others under the strings rule, of the last seconds, before kills and bounces). When the battle is down to two balls and one of them is one cut from elimination (or the clip limit is 6 s
 * away) the finale starts: every ball's cruising speed ramps up to `finaleSpeed`× and the canvas pulses the halos.
 *
 * The ring is the mode's own ("none" ring layout, like the other modes that own their playfield): `onBallStep()`
 * reflects a ball off it with a seeded scatter and resets its speed to its cruising speed, so the engine's slow-ball
 * boost is off (`ballsMayRest`) and the balls feel no gravity (`gravityScale` 0). Ball-to-ball rebounds are the
 * engine's pair loop (`onBallCollision()` sees them). Everything random – the spawn, the headings, the cruising speeds,
 * every rebound's scatter – comes from `ctx.random()`, so a seed replays exactly and Find Simulation can search it.
 *
 * Scores go into the engine's per-team stats (the balls carry their slot as `team`): bounces (`ctx.creditBounce`),
 * kills as "walls" (`ctx.creditWallBreak`) and the win as an "escape" (`ctx.creditEscape`) – so the teams winner
 * banner, the finder's "winner" outcome and the canvas all rank the battle with the same `teamResult()`. The rigged
 * forced winner (`config.forcedWinner`) is a hard constraint here: the chosen ball never loses its last life and never
 * falls behind another ball still in the battle (`rigAbsorbs()`; under the collide rule it wins such a clash instead), and
 * it takes a clip-limit verdict it shares.
 *
 * --- string-battle-alive --- Two life rules (`life`, stringDuel.ts): under **strings** (the default) none of the above lives
 * are counted – a ball lives while at least one of its own threads is anchored (a lifeline behind its heading at the spawn,
 * one more per bounce); the cut rule snaps EVERY thread an enemy's move crosses, the touch rule takes the toucher's oldest
 * thread per new laser touched, the collide rule the slower ball's oldest; nothing shields a ball afterwards, and its last
 * thread gone it shatters at once (the clip limit's survivors: the most live threads, then kills, then bounces). The rig's
 * chosen ball never loses its last thread (the hit is absorbed and it blinks `SB_RIG_BLINK_MS`). Under **lives** the battle
 * plays exactly as described above. Under both, the finale starts the moment two balls are left – the FINAL DUEL: a quicker
 * ramp to `finaleSpeed` (default 2×) and a surge after every 4 s without a cut, and with `duel` on the homing rebounds, the
 * slow-motion cuts, the banner, the trails and the tension soundtrack (the `sbDuel` sound events).
 */

export const SB_RULES = ["cut", "touch", "collide"] as const;
export type SbRule = (typeof SB_RULES)[number];
export const SB_STYLES = ["web", "neon", "circle"] as const; // --- string-circle --- ("circle": the String Circle style, lib/physics/modes/stringCircle.ts)
export type SbStyle = (typeof SB_STYLES)[number];

export function isSbRule(value: unknown): value is SbRule {
  return typeof value === "string" && (SB_RULES as readonly string[]).includes(value);
}
export function isSbStyle(value: unknown): value is SbStyle {
  return typeof value === "string" && (SB_STYLES as readonly string[]).includes(value);
}

export interface StringBattleSettings {
  /** Balls in the battle, 2–6. */
  balls: number;
  /** Lives every ball starts with, 1–9 (the number on the ball). */
  lives: number;
  /** Threads a ball drags at most, 3–40 (the oldest detaches with a fade). */
  maxStrings: number;
  rule: SbRule;
  /** web: numbered balls, thread segments, the HUD; neon: infinite lines painting moiré art, a jelly ring, glitch bars. */
  style: SbStyle;
  /** Seconds after which the battle is judged (the survivors with the most lives win); 0 = until one ball remains. */
  duration: number;
  /** 1–3: the cruising speed the finale ramps up to. */
  finaleSpeed: number;
  /** 0–1: how much the ring wobbles on every hit in the neon style. */
  wobble: number;
  /** The "FLASHING LIGHTS – THE END GETS INTENSE" warning badge. */
  badge: boolean;
  /** The "WEB DOMINION" HUD (a row per ball, the live threads). */
  hud: boolean;
  // --- string-circle --- the circle style (lib/physics/modes/stringCircle.ts): the arena, the strings a ball anchors a second,
  // the strings cut per life and the title line – the defaults when left out (resolveStringBattleSettings() always fills them)
  arena?: ScArena;
  rate?: number;
  cut?: number;
  title?: string;
  // --- string-battle-alive --- the life rule (strings: alive while a thread holds; lives: the counted lives) and the duel's
  // extras – the defaults when left out (resolveStringBattleSettings() always fills them)
  life?: SbLife;
  duel?: boolean;
  // --- steady-verdict --- the steady clip-limit verdict (stringCircle.ts `SC_STEADY_MS`): the survivors with the most lives,
  // then the highest share of the rim (the circle style) or the most live threads (round two Z1c: the web and neon styles under
  // the strings rule, `steadyThreadsPlay()`) averaged over the last seconds. Off when left out – the link base: only `sbv=1` (the Steady Verdict switch) sets it –, so
  // every other battle plays 1.17.0's verdict (the most lives or live strings, then one step's rim, or kills and bounces)
  steady?: boolean;
}

export const DEFAULT_STRING_BATTLE_SETTINGS: StringBattleSettings = {
  balls: 4,
  lives: 4,
  maxStrings: 12,
  rule: "cut",
  style: "web",
  duration: 0,
  finaleSpeed: 2, // --- string-battle-alive --- (was 1.5: the duel gets faster)
  wobble: 0.6,
  badge: true,
  hud: true,
  ...DEFAULT_STRING_CIRCLE_SETTINGS, // --- string-circle ---
  life: DEFAULT_SB_LIFE, // --- string-battle-alive ---
  duel: DEFAULT_SB_DUEL, // --- string-battle-alive ---
};

/** Slider ranges, keyed by the SimulatorSettings field names so settings.ts can spread them into `RANGES`. */
export const STRING_BATTLE_RANGES = {
  sbBalls: { min: 2, max: MAX_TEAMS, step: 1 },
  sbLives: { min: 1, max: 9, step: 1 },
  sbMaxStrings: { min: 3, max: 40, step: 1 },
  sbDuration: { min: 0, max: 180, step: 5 },
  sbFinaleSpeed: { min: 1, max: 3, step: 0.1 },
  sbWobble: { min: 0, max: 1, step: 0.05 },
  ...STRING_CIRCLE_RANGES, // --- string-circle --- (sbRate, sbCut)
} as const;

/** The String Battle fields of the SimulatorSettings object (URL keys sbn, sbl, sbm, sbr, sbst, sbd, sbf, sbw, sbb, sbh). */
export interface StringBattleSettingFields {
  sbBalls: number;
  sbLives: number;
  sbMaxStrings: number;
  sbRule: SbRule;
  sbStyle: SbStyle;
  sbDuration: number;
  sbFinaleSpeed: number;
  sbWobble: number;
  sbBadge: boolean;
  sbHud: boolean;
  // --- string-circle --- (URL sba, sbrt, sbc, sbti)
  sbArena: ScArena;
  sbRate: number;
  sbCut: number;
  sbTitle: string;
  // --- string-battle-alive --- (URL sblf, sbdl)
  sbLife: SbLife;
  sbDuel: boolean;
}

function clampNumber(value: unknown, range: { min: number; max: number }, fallback: number) {
  const n = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? atLeastMin(n, range) /* --- uncap-all --- never a maximum */ : fallback;
}

/** Fills in the defaults and clamps every value (counts and the duration whole, the finale speed on its 0.1 steps); unknown options and non-boolean flags fall back to the defaults. */
export function resolveStringBattleSettings(config: Partial<StringBattleSettings> | null | undefined): StringBattleSettings {
  const out = { ...DEFAULT_STRING_BATTLE_SETTINGS };
  if (!config) return out;
  const R = STRING_BATTLE_RANGES;
  if (config.balls !== undefined) out.balls = memoryCeiling("sbBalls", Math.round(clampNumber(config.balls, R.sbBalls, out.balls)));
  if (config.lives !== undefined) out.lives = Math.round(clampNumber(config.lives, R.sbLives, out.lives));
  if (config.maxStrings !== undefined) out.maxStrings = memoryCeiling("sbMaxStrings", Math.round(clampNumber(config.maxStrings, R.sbMaxStrings, out.maxStrings)));
  if (isSbRule(config.rule)) out.rule = config.rule;
  if (isSbStyle(config.style)) out.style = config.style;
  if (config.duration !== undefined) out.duration = Math.round(clampNumber(config.duration, R.sbDuration, out.duration));
  if (config.finaleSpeed !== undefined) out.finaleSpeed = Math.round(10 * clampNumber(config.finaleSpeed, R.sbFinaleSpeed, out.finaleSpeed)) / 10;
  if (config.wobble !== undefined) out.wobble = Math.round(100 * clampNumber(config.wobble, R.sbWobble, out.wobble)) / 100;
  if (typeof config.badge === "boolean") out.badge = config.badge;
  if (typeof config.hud === "boolean") out.hud = config.hud;
  resolveStringCircleInto(out as StringBattleSettings & StringCircleSettings, config); // --- string-circle --- a known arena, whole rate and cut counts, a clean title
  // --- string-battle-alive --- a known life rule (anything else: the strings), a real boolean for the duel
  if (isSbLife(config.life)) out.life = config.life;
  if (typeof config.duel === "boolean") out.duel = config.duel;
  if (typeof config.steady === "boolean") out.steady = config.steady; // --- steady-verdict --- (left out: off, and not written)
  return out;
}

/** Picks the String Battle settings out of a bigger object (the SimulatorSettings, a preset…) for `engine.setStringBattleSettings()`. */
export function stringBattleSettingsOf(source: StringBattleSettingFields): StringBattleSettings {
  return {
    balls: source.sbBalls,
    lives: source.sbLives,
    maxStrings: source.sbMaxStrings,
    rule: source.sbRule,
    style: source.sbStyle,
    duration: source.sbDuration,
    finaleSpeed: source.sbFinaleSpeed,
    wobble: source.sbWobble,
    badge: source.sbBadge,
    hud: source.sbHud,
    // --- string-circle ---
    arena: source.sbArena,
    rate: source.sbRate,
    cut: source.sbCut,
    title: source.sbTitle,
    // --- string-battle-alive ---
    life: source.sbLife,
    duel: source.sbDuel,
  };
}

/** Writes resolved settings back into the SimulatorSettings field names. */
export function stringBattleSettingFields(settings: StringBattleSettings): StringBattleSettingFields {
  return {
    sbBalls: settings.balls,
    sbLives: settings.lives,
    sbMaxStrings: settings.maxStrings,
    sbRule: settings.rule,
    sbStyle: settings.style,
    sbDuration: settings.duration,
    sbFinaleSpeed: settings.finaleSpeed,
    sbWobble: settings.wobble,
    sbBadge: settings.badge,
    sbHud: settings.hud,
    ...circleSettingFields(circleSettingsOf(settings)), // --- string-circle ---
    sbLife: isSbLife(settings.life) ? settings.life : DEFAULT_SB_LIFE, // --- string-battle-alive ---
    sbDuel: typeof settings.duel === "boolean" ? settings.duel : DEFAULT_SB_DUEL, // --- string-battle-alive ---
  };
}

// --- string-circle ---
/** The circle style's settings under their SimulatorSettings field names. */
function circleSettingFields(c: StringCircleSettings): StringCircleSettingFields {
  return { sbArena: c.arena, sbRate: c.rate, sbCut: c.cut, sbTitle: c.title };
}
// --- end string-circle ---

/* ------------------------------------------------------------------ settings, URL and presets (settings.ts calls these) */

/** The defaults of the feature's fields. */
export function defaultStringBattleFields(): StringBattleSettingFields {
  return stringBattleSettingFields(DEFAULT_STRING_BATTLE_SETTINGS);
}

/** Validates the feature's fields (URL parameters and presets alike): clamped numbers, known options, real booleans. */
export function resolveStringBattleFields(source: Partial<StringBattleSettingFields>): StringBattleSettingFields {
  return stringBattleSettingFields(
    resolveStringBattleSettings({
      balls: source.sbBalls,
      lives: source.sbLives,
      maxStrings: source.sbMaxStrings,
      rule: source.sbRule,
      style: source.sbStyle,
      duration: source.sbDuration,
      finaleSpeed: source.sbFinaleSpeed,
      wobble: source.sbWobble,
      badge: source.sbBadge,
      hud: source.sbHud,
      // --- string-circle ---
      arena: source.sbArena,
      rate: source.sbRate,
      cut: source.sbCut,
      title: source.sbTitle,
      // --- string-battle-alive ---
      life: source.sbLife,
      duel: source.sbDuel,
    }),
  );
}

/** Up to three decimals, trailing zeros dropped (like settings.ts), so slider values survive the URL. */
function formatNumber(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

const NUMERIC_KEYS = { sbn: "sbBalls", sbl: "sbLives", sbm: "sbMaxStrings", sbd: "sbDuration", sbf: "sbFinaleSpeed", sbw: "sbWobble" } as const;
const BOOLEAN_KEYS = { sbb: "sbBadge", sbh: "sbHud" } as const;

/** Writes the fields that differ from `base` (the mode's defaults) into the URL: sbn, sbl, sbm, sbr, sbst, sbd, sbf, sbw, sbb and sbh. */
export function writeStringBattleParams(settings: StringBattleSettingFields, base: StringBattleSettingFields, params: URLSearchParams) {
  for (const [key, field] of Object.entries(NUMERIC_KEYS)) if (settings[field] !== base[field]) params.set(key, formatNumber(settings[field]));
  if (settings.sbRule !== base.sbRule) params.set("sbr", settings.sbRule);
  if (settings.sbStyle !== base.sbStyle) params.set("sbst", settings.sbStyle);
  for (const [key, field] of Object.entries(BOOLEAN_KEYS)) if (settings[field] !== base[field]) params.set(key, settings[field] ? "1" : "0");
  writeStringCircleParams(settings, base, params); // --- string-circle --- sba, sbrt, sbc, sbti
  // --- string-battle-alive --- sblf (the life rule; absent = the strings), sbdl (the duel's extras)
  if (settings.sbLife !== base.sbLife) params.set("sblf", settings.sbLife);
  if (settings.sbDuel !== base.sbDuel) params.set("sbdl", settings.sbDuel ? "1" : "0");
}

/** Reads the feature's URL parameters into `settings` and validates them; unknown or invalid values fall back to the defaults. */
export function readStringBattleParams(params: URLSearchParams, settings: StringBattleSettingFields) {
  const next: Partial<StringBattleSettingFields> = { ...settings };
  for (const [key, field] of Object.entries(NUMERIC_KEYS)) {
    const raw = params.get(key);
    if (raw === null) continue;
    const value = Number(raw);
    if (Number.isFinite(value)) next[field] = value;
  }
  const rule = params.get("sbr");
  if (isSbRule(rule)) next.sbRule = rule;
  const style = params.get("sbst");
  if (isSbStyle(style)) next.sbStyle = style;
  for (const [key, field] of Object.entries(BOOLEAN_KEYS)) {
    const raw = params.get(key);
    if (raw === "1") next[field] = true;
    else if (raw === "0") next[field] = false;
  }
  readStringCircleParams(params, next); // --- string-circle ---
  // --- string-battle-alive --- an unknown life rule or a duel flag other than 0 / 1 keeps what the settings hold
  const life = params.get("sblf");
  if (isSbLife(life)) next.sbLife = life;
  const duel = params.get("sbdl");
  if (duel === "1") next.sbDuel = true;
  else if (duel === "0") next.sbDuel = false;
  Object.assign(settings, resolveStringBattleFields(next));
}

/* ------------------------------------------------------------------ constants */

/** The default palette (colour and name per ball) when no team roster is set: oddplayground's neon on black. */
export const SB_PALETTE: readonly { name: string; color: string }[] = [
  { name: "HOTPINK", color: "#ff2d95" },
  { name: "AQUA", color: "#22e4ff" },
  { name: "ACID", color: "#b6ff1a" },
  { name: "VIOLET", color: "#a45bff" },
  { name: "SUN", color: "#ffc61a" },
  { name: "MINT", color: "#3dffb4" },
];
/** A ball's radius is the Ball Size setting times this (the reels' balls are big next to the ring). */
export const SB_BALL_SCALE = 2;
/** The balls start evenly spread on a circle of this fraction of the ring's radius. */
export const SB_SPAWN_RADIUS = 0.45;
/** The balls cruise at this fraction of the Ball Speed setting (the reels' duels are unhurried: a ball crosses the ring in two to three seconds). */
export const SB_SPEED_SCALE = 0.4;
/**
 * Each ball cruises at the Ball Speed times a seeded factor in [1 − SPREAD, 1 + SPREAD], drawn afresh at every ring bounce
 * (the collide rule needs a slower ball – and a different one from clash to clash, not the one that spawned slowest).
 */
export const SB_SPEED_SPREAD = 0.1;
/** Largest random turn (radians) added to a mirror rebound off the ring. */
export const SB_SCATTER = 0.3;
/** A rebound always leaves the ring at least this far (radians) off the tangent. */
export const SB_MIN_INCIDENCE = 0.22;
/** A ball slower than its cruising speed (after a collision) speeds up by this factor per second. */
export const SB_RECOVER = 1.5;
/** A thread is cuttable up to its ball's radius plus the cutter's radius plus this (px) short of its ball: touching a ball's body never cuts its whole fan. */
export const SB_REACH_GAP = 2;
/**
 * The shield after a lost life, per rule (simulation ms): the cut rule's web cannot be cut, the touch rule's ball passes
 * through lasers and the collide rule's ball takes no damage – one slash through a fan costs one life, and the battle
 * gets a rhythm (a ball that lost a life blinks, then is fair game again).
 */
export const SB_INVULN_MS: Record<SbRule, number> = { cut: 2500, touch: 2500, collide: 800 };
/**
 * The share of a thread, from its anchor, that can be cut or burns: the whole thread (`cuttableSpan()` still spares the
 * stub next to its ball, `SB_REACH_GAP` past the two bodies). The shield after a lost life (`SB_INVULN_MS`) sets the
 * battle's pace – a battle of the defaults lasts about 10–20 s and every seed plays out differently. The helpers take a
 * smaller share as an argument (a ring-side-only variant).
 */
export const SB_CUT_SPAN = 1;
/** Lifetimes (simulation ms) of a detached thread's fade, a snapped thread's recoil, a dissolving fan and a shatter burst. */
export const SB_FADE_MS = 450;
export const SB_SNAP_MS = 380;
export const SB_DISSOLVE_MS = 800;
export const SB_BURST_MS = 1400;
/** The finale ramps the cruising speed over this long (simulation ms). (--- string-battle-alive --- 1.5 s, was 2.5 s: the duel bites at once) */
export const SB_FINALE_RAMP_MS = 1500;
/** With a clip limit the finale starts this long before it (simulation ms). */
export const SB_FINALE_LAST_MS = 6000;
/** Plucks queued per 60 Hz step at most (a slash through a fan snaps many threads at once). */
export const SB_MAX_PLUCKS_PER_STEP = 3;
/** Visual effects (fading / snapped / dissolving threads) kept at most, and shatter bursts. */
export const SB_MAX_GHOSTS = 200;
export const SB_MAX_BURSTS = 8;
/** Bounce notes, one scale degree per ball (C-major pentatonic from C5): the ToneGenerator snaps them to the chosen scale. */
export const SB_BOUNCE_MIDI: readonly number[] = [72, 74, 76, 79, 81, 84];

/* ------------------------------------------------------------------ pure helpers (unit-tested) */

/** The palette name of ball `slot` ("HOTPINK", "AQUA"…): the name it goes by without a team roster. */
export function stringBattleBallName(slot: number): string {
  const n = SB_PALETTE.length;
  return SB_PALETTE[((Math.round(slot) % n) + n) % n].name;
}

/**
 * Whether the battle's HUD is drawn: the web style's WEB DOMINION HUD – --- string-circle --- or the circle style's standings
 * strip – with the HUD switched on (the neon style is the bare art). Either takes the teams scoreboard's place.
 */
export function sbHudShown(settings: Pick<StringBattleSettings, "hud" | "style">): boolean {
  return settings.hud && settings.style !== "neon";
}

/** The bounce note of ball `slot` (Hz). */
export function bounceFrequency(slot: number): number {
  const n = SB_BOUNCE_MIDI.length;
  return midiToFrequency(SB_BOUNCE_MIDI[((Math.round(slot) % n) + n) % n]);
}

// --- end-sting --- (round two, B5b)
/** The note (Hz, before the sting's fold) the battle's verdict is held on: the winner's own – its bounce note, the circle style's twang. */
export function sbStingRoot(slot: number, circle: boolean): number {
  return circle ? twangFrequency(slot) : bounceFrequency(slot);
}
/**
 * The circle style's sting level (the web and neon styles ring END_STING_LEVEL): the winner's victory lap goes on twanging under
 * it. Measured on the card's fast export (seed 1): at END_STING_LEVEL the hold's loudest 3 s came 1.3 LU over the battle's and
 * the export's normalisation pulled the battle down 0.6 LU.
 */
export const SB_CIRCLE_STING_LEVEL = 0.2;
// --- end end-sting ---

/** The pluck of a thread of `length` px in a ring of `radius`: D6 for a stub, C4 for a thread across the whole ring (Hz). */
export function pluckFrequency(length: number, radius: number): number {
  const t = radius > 0 ? Math.max(0, Math.min(1, length / (2 * radius))) : 0;
  return midiToFrequency(Math.round(86 - 26 * t));
}

/** The anchor on the ring (centre cx, cy, radius r) of a bounce at (px, py): the ring point on the same radius. Written into `out`. */
export function anchorPoint(cx: number, cy: number, r: number, px: number, py: number, out: { x: number; y: number; angle: number }) {
  const angle = Math.atan2(py - cy, px - cx);
  out.x = cx + r * Math.cos(angle);
  out.y = cy + r * Math.sin(angle);
  out.angle = angle;
  return out;
}

/**
 * The cuttable length of a thread of `len` px: its anchor-side `share` (`SB_CUT_SPAN`: all of it), and never closer than
 * `reach` px to its ball (the part next to the ball's body – an enemy touching the ball must not cut its whole fan at once).
 */
export function cuttableSpan(len: number, reach: number, share = SB_CUT_SPAN): number {
  return Math.min(len - reach, share * len);
}

/**
 * Squared distance from the point (px, py) to the cuttable part of the thread from its anchor (ax, ay) to its ball at
 * (bx, by) (`cuttableSpan()`; `share` of it from the anchor, at most up to `reach` px short of the ball). Infinity when
 * nothing of it is cuttable. The closest point goes into `out` when given.
 */
export function threadDistanceSq(ax: number, ay: number, bx: number, by: number, px: number, py: number, reach: number, out?: { x: number; y: number }, share = SB_CUT_SPAN): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const span = cuttableSpan(len, reach, share);
  if (!(span > 0)) return Infinity;
  const ux = dx / len;
  const uy = dy / len;
  let t = (px - ax) * ux + (py - ay) * uy;
  if (t < 0) t = 0;
  else if (t > span) t = span;
  const qx = ax + ux * t;
  const qy = ay + uy * t;
  if (out) {
    out.x = qx;
    out.y = qy;
  }
  const ex = px - qx;
  const ey = py - qy;
  return ex * ex + ey * ey;
}

/** Whether a ball of `radius` at (px, py) touches the burning part of the thread anchor (ax, ay) → ball (bx, by) whose ball has `ownerRadius` (the touch rule). */
export function touchesThread(ax: number, ay: number, bx: number, by: number, ownerRadius: number, px: number, py: number, radius: number, share = SB_CUT_SPAN): boolean {
  return threadDistanceSq(ax, ay, bx, by, px, py, ownerRadius + radius + SB_REACH_GAP, undefined, share) < radius * radius;
}

/**
 * The cut rule's test: whether a ball whose centre moved from (p0x, p0y) to (p1x, p1y) crossed the cuttable part of the
 * thread from its anchor (ax, ay) toward its ball at (bx, by) (`cuttableSpan()`). Only the ball's own move cuts: a thread
 * swinging over a ball as its owner flies past does not. The cut point goes into `out`.
 */
export function cutsThread(ax: number, ay: number, bx: number, by: number, reach: number, p0x: number, p0y: number, p1x: number, p1y: number, out?: { x: number; y: number }, share = SB_CUT_SPAN): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const span = cuttableSpan(len, reach, share);
  if (!(span > 0)) return false;
  const rx = (dx / len) * span;
  const ry = (dy / len) * span;
  const sx = p1x - p0x;
  const sy = p1y - p0y;
  const denom = rx * sy - ry * sx;
  if (denom === 0) return false;
  const qx = p0x - ax;
  const qy = p0y - ay;
  const t = (qx * sy - qy * sx) / denom; // along the thread
  const u = (qx * ry - qy * rx) / denom; // along the ball's move
  if (t < 0 || t > 1 || u <= 0 || u > 1) return false;
  if (out) {
    out.x = ax + t * rx;
    out.y = ay + t * ry;
  }
  return true;
}

/**
 * The part of the infinite line through (x0, y0) and (x1, y1) inside the rectangle [left, right] × [top, bottom] – the
 * neon style draws every thread as that line. Written into `out`; false when the line misses the rectangle or the two
 * points coincide.
 */
export function lineThroughRect(x0: number, y0: number, x1: number, y1: number, left: number, top: number, right: number, bottom: number, out: { x1: number; y1: number; x2: number; y2: number }): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (dx === 0 && dy === 0) return false;
  // Liang–Barsky on the parametric line p(t) = p0 + t·d, t unbounded.
  let tMin = -Infinity;
  let tMax = Infinity;
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > tMin) tMin = r;
    } else if (r < tMax) tMax = r;
    return true;
  };
  if (!clip(-dx, x0 - left) || !clip(dx, right - x0) || !clip(-dy, y0 - top) || !clip(dy, bottom - y0)) return false;
  if (!(tMin <= tMax) || !Number.isFinite(tMin) || !Number.isFinite(tMax)) return false;
  out.x1 = x0 + tMin * dx;
  out.y1 = y0 + tMin * dy;
  out.x2 = x0 + tMax * dx;
  out.y2 = y0 + tMax * dy;
  return true;
}

/**
 * The finale's speed factor `sinceMs` after it started: a smooth ramp from 1 to `finaleSpeed` over `SB_FINALE_RAMP_MS`,
 * plus the duel's `surge` (--- string-battle-alive --- `duelSurge()` and what the duel banked: 0 before the duel).
 */
export function finaleFactor(sinceMs: number, finaleSpeed: number, surge = 0): number {
  const top = Number.isFinite(finaleSpeed) ? Math.max(1, finaleSpeed) : 1;
  const extra = surge > 0 ? surge : 0;
  if (!(sinceMs > 0)) return 1 + extra;
  const x = Math.min(1, sinceMs / SB_FINALE_RAMP_MS);
  return 1 + (top - 1) * x * x * (3 - 2 * x) + extra;
}

/**
 * Whether the finale is due: --- string-battle-alive --- the moment two balls are left (whatever their lives or threads: the
 * final duel – it used to wait until one of the two was a cut from the end), or – with a clip limit of `durationSec` – the
 * last `SB_FINALE_LAST_MS` of it. Never once the battle is down to one ball.
 */
export function finaleDue(alive: number, elapsedMs: number, durationSec: number): boolean {
  if (alive <= 1) return false;
  if (alive === 2) return true;
  return durationSec > 0 && elapsedMs >= 1000 * durationSec - SB_FINALE_LAST_MS;
}

// --- steady-verdict ---
/**
 * (round two Z1c) Whether a battle of these settings takes the web and neon styles' steady verdict, its live threads averaged
 * (`StringBattleView.steadyThreads`): the `steady` flag on, a clip limit, the strings rule – the live threads are its verdict;
 * the lives rule's lives and kills change only at a hit, and its balls and HUD show them – and any style but the circle, whose
 * rim is averaged instead (`createCircleState()`). Seeds 1–100 in both worlds of the start look (`sbd=25`, the web style): the
 * crown changes in the clip's last 0.5 s on 2 of the 108 battles judged at the limit (18 without), no tie (2), the same runs. (Z-g2
 * review: 4 with `steadyThreadCandidates()`, seed 66 too, whose winner stays; the 200 winners are the same with it and without.)
 */
export function steadyThreadsPlay(s: Pick<StringBattleSettings, "steady" | "duration" | "style" | "life">): boolean {
  return s.steady === true && s.duration > 0 && s.style !== "circle" && (s.life ?? DEFAULT_SB_LIFE) === "strings";
}

/**
 * (Z-g2 review) The survivors a web or neon steady verdict picks from by their averaged live threads (`steadyLeaders()`): every
 * survivor – the strings rule's lives are 1 each – within one live thread of the most at the limit, so the HUD's THREADS column
 * never shows the crowned ball two or more behind (a 15 s limit crowned 2 threads over 4 on seed 16); just the rig's chosen ball
 * when it is one of them. Reads the threads only.
 */
export function steadyThreadCandidates(fighters: readonly { alive: boolean; lives: number; strings: readonly unknown[] }[], forcedWinner: number): number[] {
  const out = timeoutLeaders(fighters, forcedWinner, "lives");
  if (out.length <= 1) return out;
  let most = 0;
  for (const slot of out) if (fighters[slot].strings.length > most) most = fighters[slot].strings.length;
  return out.filter((slot) => fighters[slot].strings.length >= most - 1);
}
// --- end steady-verdict ---

/** The effective forced winner of a battle of `balls` balls: the rigged slot when it plays, else −1. */
export function battleForcedWinner(forcedWinner: number | undefined, balls: number): number {
  const w = forcedWinner ?? -1;
  return Number.isInteger(w) && w >= 0 && w < balls ? w : -1;
}

/**
 * The rig's hard constraint: whether a hit on `victim` is absorbed – the chosen ball (`forcedWinner`) never loses its
 * last life and never falls behind (fewer lives than) another ball still in the battle, so it is always the last one
 * standing and always among the leaders of a clip-limit verdict.
 */
export function rigAbsorbs(victim: number, forcedWinner: number, fighters: readonly { alive: boolean; lives: number }[]): boolean {
  if (forcedWinner < 0 || victim !== forcedWinner) return false;
  const me = fighters[victim];
  if (!me) return false;
  if (me.lives <= 1) return true;
  let maxOther = 0;
  for (let i = 0; i < fighters.length; i++) if (i !== victim && fighters[i].alive && fighters[i].lives > maxOther) maxOther = fighters[i].lives;
  return me.lives - 1 < maxOther;
}

/**
 * The slots that take a clip-limit verdict: the survivors with the most lives – just the rig's chosen ball when it is one of
 * them. (--- string-battle-alive --- under the strings rule, `life` "strings": the survivors with the most live threads,
 * `threadLeaders()` – then the most kills and bounces, as `teamResult()` ranks them.)
 */
export function timeoutLeaders(fighters: readonly { alive: boolean; lives: number; strings?: readonly unknown[] }[], forcedWinner: number, life: SbLife = "lives"): number[] {
  if (life === "strings") return threadLeaders(fighters.map((f) => ({ alive: f.alive, strings: f.strings ?? [] })), forcedWinner); // --- string-battle-alive ---
  let best = 0;
  for (const f of fighters) if (f.alive && f.lives > best) best = f.lives;
  const out: number[] = [];
  fighters.forEach((f, i) => {
    if (f.alive && f.lives === best && best > 0) out.push(i);
  });
  if (forcedWinner >= 0 && out.includes(forcedWinner)) return [forcedWinner];
  return out;
}

/* ------------------------------------------------------------------ state and view */

/** A thread: anchored on the ring at (ax, ay) (angle `angle` from the centre), attached to its ball. */
export interface SbString {
  ax: number;
  ay: number;
  angle: number;
  bornMs: number;
  /** --- string-circle --- Its place in its ball's sequence of strings (the circle style: two in a row claim the rim between them). */
  serial?: number;
}

/** A thread that left the battle, drawn for a moment: detached (fade), cut (snap: both halves recoil from the cut) or dissolving with its shattered ball. */
export interface SbGhost {
  kind: "fade" | "snap" | "dissolve";
  slot: number;
  ax: number;
  ay: number;
  /** Where its ball was when it left. */
  bx: number;
  by: number;
  /** The cut point (snap). */
  qx: number;
  qy: number;
  /** Simulation time (ms) it left. */
  t0: number;
}

/** A ball shattering: where, whose, when (simulation ms) and the seed its shards fly from. */
export interface SbBurst {
  slot: number;
  x: number;
  y: number;
  radius: number;
  t0: number;
  seed: number;
}

export interface SbFighter {
  slot: number;
  /** The engine ball's id. */
  id: number;
  /** Palette colour (the canvas uses the team roster's when one is set). */
  color: string;
  lives: number;
  kills: number;
  alive: boolean;
  /** Simulation time (ms) it was eliminated; −1 while it fights. */
  eliminatedMs: number;
  /** Simulation time (ms) of its last hit (a lost life or a hit the rig absorbed): the invulnerability window and the blink. */
  hurtMs: number;
  /** Cruising speed as a multiple of the Ball Speed (seeded; drawn afresh at every ring bounce). */
  cruise: number;
  /** Speed (px/s) after its latest move, before the sub-step's collisions (the collide rule compares it). */
  preSpeed: number;
  /** Latest position (where it shatters when its ball is gone). */
  x: number;
  y: number;
  /** Position at the end of the previous sub-step (the cut rule tests the move from there). */
  px: number;
  py: number;
  radius: number;
  /** Live threads, oldest first. */
  strings: SbString[];
  /** Its scoreboard: bounces, kills ("walls"), the win ("escapes") – what the engine's team stats get. */
  stats: BallStats;
}

export interface StringBattleView {
  /** The settings of the last init, with the display fields (style, HUD, badge, wobble) applied at once. */
  settings: StringBattleSettings;
  /** Incremented by every init. */
  generation: number;
  cx: number;
  cy: number;
  /** The ring's radius, px. */
  radius: number;
  /** Balls the battle started with. */
  count: number;
  fighters: SbFighter[];
  /** Fading, snapped and dissolving threads (use `ghostCount`). */
  ghosts: SbGhost[];
  ghostCount: number;
  bursts: SbBurst[];
  alive: number;
  /** Threads attached right now. */
  liveStrings: number;
  /** Threads cut or snapped so far. */
  cuts: number;
  /** Lives lost so far (the neon style glitches on every one). */
  livesLost: number;
  /** Simulation time (ms) and slot of the latest lost life (−1 / −Infinity before the first). */
  lastHurtMs: number;
  lastHurtSlot: number;
  bounces: number;
  /** The rig's chosen ball (−1 off) and the hits it absorbed. */
  forcedWinner: number;
  shields: number;
  finale: boolean;
  finaleStartMs: number;
  finaleFactor: number;
  finished: boolean;
  finishedMs: number;
  /** The winning slot (−1 while the battle goes on, or for a dead heat). */
  winner: number;
  tie: boolean;
  /** Slow-motion and shake requests made (the camera's near-miss and impact hooks). */
  slowMos: number;
  impacts: number;
  /** --- string-circle --- The circle style's state (the arena's sides, the cadence, the cuts toward a life, the rim's coverage); null in the web and neon styles. */
  circle: StringCircleState | null;
  // --- string-battle-alive --- the strings life rule and the final duel (stringDuel.ts)
  /** Threads lost to an enemy so far (the strings rule: cut, touched or collided away). */
  threadsLost: number;
  /** Simulation time (ms) the battle came down to its last two balls (−1 before): the duel's start, with or without its extras. */
  twoLeftMs: number;
  /** The final duel is on: two balls left and the duel switch on (the homing, the slow-motion cuts, the banner, the trails, the soundtrack). */
  duel: boolean;
  /** The duel's moments – its cuts, those closer than `SB_DUEL_CUT_GAP_MS` being one –, the latest one's time (ms), cutter and victim. */
  duelCuts: number;
  lastDuelCutMs: number;
  lastDuelCutter: number;
  lastDuelVictim: number;
  /** Simulation time (ms) of the latest hit since the battle was down to two: the surge's clock (−Infinity before). */
  lastCutMs: number;
  /** The surge the duel banked at its cuts, and the surge now (× the cruising speed, on top of the finale's ramp). */
  surgeBank: number;
  surge: number;
  /** Ring bounces of the duel turned toward the opponent, and the largest turn (radians; at most SB_DUEL_HOMING). */
  homings: number;
  maxHoming: number;
  /** Heartbeats emitted, the next one's time (simulation ms), and the duel's sound events in all. */
  beats: number;
  nextBeatMs: number;
  duelSounds: number;
  /** 60 Hz steps since the duel started (the trails take every SB_DUEL_TRAIL_EVERY-th). */
  duelSteps: number;
  /** The balls' comet trails, recorded during the duel. */
  trails: DuelTrails;
  /** The duel ended on its final cut (not a clip limit): the long slow motion and the noise tail. */
  duelFinal: boolean;
  /** The strings rule's stalemate rule: the latest knockout (simulation ms; 0 at the start) and the live threads a ball may keep now. */
  lastKoMs: number;
  threadCap: number;
  // --- end string-battle-alive ---
  /**
   * --- steady-verdict --- (round two Z1c) The web and neon styles' steady verdict: per slot, its live threads averaged over the
   * last seconds (`updateSteadyShare()`, the circle's `SC_STEADY_MS`), which a clip-limit verdict is taken on. Null – the verdict
   * of one step, the most live threads (or lives) then kills – unless `steadyThreadsPlay()` (the circle averages its rim instead:
   * `StringCircleState.steadyShare`).
   */
  steadyThreads: Float64Array | null;
}

function createView(): StringBattleView {
  return {
    settings: { ...DEFAULT_STRING_BATTLE_SETTINGS },
    generation: 0,
    cx: 0,
    cy: 0,
    radius: 0,
    count: 0,
    fighters: [],
    ghosts: [],
    ghostCount: 0,
    bursts: [],
    alive: 0,
    liveStrings: 0,
    cuts: 0,
    livesLost: 0,
    lastHurtMs: -Infinity,
    lastHurtSlot: -1,
    bounces: 0,
    forcedWinner: -1,
    shields: 0,
    finale: false,
    finaleStartMs: 0,
    finaleFactor: 1,
    finished: false,
    finishedMs: -1,
    winner: -1,
    tie: false,
    slowMos: 0,
    impacts: 0,
    circle: null, // --- string-circle ---
    steadyThreads: null, // --- steady-verdict ---
    // --- string-battle-alive ---
    threadsLost: 0,
    twoLeftMs: -1,
    duel: false,
    duelCuts: 0,
    lastDuelCutMs: -Infinity,
    lastDuelCutter: -1,
    lastDuelVictim: -1,
    lastCutMs: -Infinity,
    surgeBank: 0,
    surge: 0,
    homings: 0,
    maxHoming: 0,
    beats: 0,
    nextBeatMs: Infinity,
    duelSounds: 0,
    duelSteps: 0,
    trails: createDuelTrails(MAX_TEAMS),
    duelFinal: false,
    lastKoMs: 0,
    threadCap: Infinity,
  };
}

/** How long a ghost of `kind` is drawn (simulation ms). */
export function ghostLifeMs(kind: SbGhost["kind"]): number {
  return kind === "fade" ? SB_FADE_MS : kind === "snap" ? SB_SNAP_MS : SB_DISSOLVE_MS;
}

/* ------------------------------------------------------------------ the mode */

export class StringBattleMode implements GameMode {
  readonly name = "stringBattle" as const;
  /** The mode keeps each ball at its own cruising speed itself: no engine slow-ball boost toward one base speed. */
  readonly ballsMayRest = true;
  private settings: StringBattleSettings = { ...DEFAULT_STRING_BATTLE_SETTINGS };
  private readonly view: StringBattleView = createView();
  /** The engine ball of each slot this sub-step (null once it is gone). */
  private readonly ballOf: (Ball | null)[] = new Array<Ball | null>(MAX_TEAMS).fill(null);
  /** Slots that reached 0 lives this sub-step, and who took their last life (−1: nobody). */
  private readonly pending: number[] = [];
  private killerOf = new Int32Array(MAX_TEAMS).fill(-1); // (--- unlimited --- grown at init for more balls than the slider's MAX_TEAMS)
  private readonly spareStrings: SbString[] = [];
  private readonly spareGhosts: SbGhost[] = [];
  private readonly scratch = { x: 0, y: 0, angle: 0 };
  private plucksThisStep = 0;
  // --- string-circle --- the circle style's scratch: a rim point, a wall's outward normal, a fan's angular index, the window of
  // a move in it and the strings a sub-step cut (by index)
  private readonly rimPoint = { x: 0, y: 0, angle: 0 };
  private readonly wallNormal = { x: 0, y: 0 };
  private readonly fanIndex = new FanIndex();
  private readonly fanWindow = { first: 0, count: 0 };
  private cutMarks = new Uint8Array(64);

  getSettings(): StringBattleSettings {
    return { ...this.settings };
  }

  /** Balls, lives, threads, rule, clip limit and finale speed apply on the next init; the style, HUD, badge and wobble at once. */
  setSettings(patch: Partial<StringBattleSettings>) {
    this.settings = resolveStringBattleSettings({ ...this.settings, ...patch });
    const live = this.view.settings;
    // --- string-circle --- the circle style plays another battle (anchors on a cadence, its arena, cuts per life): a switch into or
    // out of it waits for the next init (the page restarts the battle); the title line follows live
    if ((live.style === "circle") === (this.settings.style === "circle")) live.style = this.settings.style;
    live.title = this.settings.title;
    live.hud = this.settings.hud;
    live.badge = this.settings.badge;
    live.wobble = this.settings.wobble;
  }

  /** Live battle state for the canvas and the HUD; the same object every call. */
  getView(): StringBattleView {
    return this.view;
  }

  getProgress() {
    const v = this.view;
    return { count: v.count, alive: v.alive, cuts: v.cuts, livesLost: v.livesLost, liveStrings: v.liveStrings, finished: v.finished, winner: v.winner, tie: v.tie, finale: v.finale };
  }

  /** The team stats of every slot (bounces, kills as walls, the win as an escape): what `teamResult()` ranks. */
  getTeamStats(): BallStats[] {
    return this.view.fighters.map((f) => f.stats);
  }

  init(ctx: ModeContext) {
    ctx.setDestructionMode(false);
    ctx.setInfiniteMode(false);
    ctx.setBounceSpeedMultiplier(1);
    const s = this.settings;
    const v = this.view;
    v.settings = { ...s };
    v.generation++;
    const cfg = ctx.config;
    v.cx = cfg.width / 2;
    v.cy = cfg.height / 2;
    v.radius = arenaRadius(cfg);
    v.count = s.balls;
    for (const f of v.fighters) for (const str of f.strings) this.spareStrings.push(str);
    v.fighters.length = 0;
    v.ghostCount = 0;
    v.bursts.length = 0;
    v.alive = s.balls;
    v.liveStrings = 0;
    v.cuts = 0;
    v.livesLost = 0;
    v.lastHurtMs = -Infinity;
    v.lastHurtSlot = -1;
    v.bounces = 0;
    v.forcedWinner = battleForcedWinner(cfg.forcedWinner, s.balls);
    v.shields = 0;
    v.finale = false;
    v.finaleStartMs = 0;
    v.finaleFactor = 1;
    v.finished = false;
    v.finishedMs = -1;
    v.winner = -1;
    v.tie = false;
    this.pending.length = 0;
    this.ballOf.fill(null);
    if (this.killerOf.length < s.balls) this.killerOf = new Int32Array(s.balls).fill(-1); // --- unlimited --- (more balls than MAX_TEAMS; a typed array never grows by itself)
    this.plucksThisStep = 0;
    const base = (cfg.ballSpeed || 400) * SB_SPEED_SCALE;
    const radius = (cfg.ballRadius || 8) * SB_BALL_SCALE;
    const theta0 = ctx.random() * TWO_PI;
    for (let i = 0; i < s.balls; i++) {
      const a = theta0 + (TWO_PI * i) / s.balls;
      const rho = SB_SPAWN_RADIUS * v.radius;
      const x = v.cx + Math.cos(a) * rho;
      const y = v.cy + Math.sin(a) * rho;
      const heading = ctx.random() * TWO_PI;
      const cruise = 1 - SB_SPEED_SPREAD + 2 * SB_SPEED_SPREAD * ctx.random();
      const color = SB_PALETTE[i % SB_PALETTE.length].color;
      const id = ctx.getNextId();
      ctx.addBall({ x, y, vx: Math.cos(heading) * base * cruise, vy: Math.sin(heading) * base * cruise, radius, radiusScale: SB_BALL_SCALE, gravityScale: 0, color, team: i });
      v.fighters.push({ slot: i, id, color, lives: s.life === "strings" ? 1 : s.lives /* --- string-battle-alive --- (the strings rule counts no lives: 1 while it stands) */, kills: 0, alive: true, eliminatedMs: -1, hurtMs: -Infinity, cruise, preSpeed: base * cruise, x, y, px: x, py: y, radius, strings: [], stats: emptyStats() });
    }
    v.circle = s.style === "circle" ? this.initCircle(ctx) : null; // --- string-circle ---
    v.steadyThreads = steadyThreadsPlay(s) ? new Float64Array(s.balls) : null; // --- steady-verdict --- (round two Z1c)
    // --- string-battle-alive --- the duel's state, and under the strings rule every ball's lifeline
    v.threadsLost = 0;
    v.twoLeftMs = -1;
    v.duel = false;
    v.duelCuts = 0;
    v.lastDuelCutMs = -Infinity;
    v.lastDuelCutter = -1;
    v.lastDuelVictim = -1;
    v.lastCutMs = -Infinity;
    v.surgeBank = 0;
    v.surge = 0;
    v.homings = 0;
    v.maxHoming = 0;
    v.beats = 0;
    v.nextBeatMs = Infinity;
    v.duelSounds = 0;
    v.duelSteps = 0;
    if (v.trails.head.length < s.balls) v.trails = createDuelTrails(s.balls);
    clearTrails(v.trails);
    v.duelFinal = false;
    v.lastKoMs = 0;
    v.threadCap = s.life === "strings" ? this.baseCap() : Infinity;
    if (s.life === "strings") this.anchorLifelines(ctx);
    // --- end string-battle-alive ---
  }

  private fighterOf(ball: Ball): SbFighter | null {
    const t = ball.team;
    if (t === undefined || t < 0 || t >= this.view.fighters.length) return null;
    const f = this.view.fighters[t];
    return f.id === ball.id ? f : null;
  }

  onPreUpdate(ctx: ModeContext) {
    const v = this.view;
    // The rig follows the config (the page may pick a forced winner mid-battle); the seed finder's engines carry it from the start.
    v.forcedWinner = battleForcedWinner(ctx.config.forcedWinner, v.count);
    // (--- string-battle-alive --- plus the duel's surge: what it banked, and the steps since its last cut)
    if (v.finale && !v.finished) {
      if (v.twoLeftMs >= 0) v.surge = v.surgeBank + duelSurge(ctx.getElapsedMs() - Math.max(v.twoLeftMs, v.lastCutMs));
      v.finaleFactor = finaleFactor(ctx.getElapsedMs() - v.finaleStartMs, v.settings.finaleSpeed, v.surge);
    }
    this.plucksThisStep = 0;
  }

  onBallStep(ctx: ModeContext, ball: Ball, dtSec: number) {
    const f = this.fighterOf(ball);
    if (!f) return;
    if (this.view.circle) return this.circleBallStep(ctx, ball, f, dtSec); // --- string-circle --- (the curl, the circle or hexagon wall)
    const v = this.view;
    // The cruising speed without the ball's own factor (the finale, a speed pickup), and with it.
    const scale = (ctx.config.ballSpeed || 400) * SB_SPEED_SCALE * v.finaleFactor * (ball.mult ? ball.mult.speed : 1);
    const cruise = scale * f.cruise;
    // A ball a collision slowed down picks its speed up again (no random numbers: the seed decides only at the ring).
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0 && speed < cruise) {
      const k = Math.min(cruise / speed, 1 + SB_RECOVER * dtSec);
      ball.vx *= k;
      ball.vy *= k;
    } else if (speed === 0) ball.vx = cruise;
    const dx = ball.x - v.cx;
    const dy = ball.y - v.cy;
    const d = Math.hypot(dx, dy);
    const limit = v.radius - ball.radius;
    if (d > limit && d > 0) {
      const nx = dx / d;
      const ny = dy / d;
      ball.x = v.cx + nx * Math.max(0, limit);
      ball.y = v.cy + ny * Math.max(0, limit);
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn > 0) this.bounce(ctx, ball, f, nx, ny, vn, scale);
    }
    f.x = ball.x;
    f.y = ball.y;
    f.radius = ball.radius;
    f.preSpeed = Math.hypot(ball.vx, ball.vy);
  }

  /**
   * A rebound off the ring: mirror + seeded scatter at a freshly drawn cruising speed (`scale` × the ball's new factor –
   * the collide rule's slower ball changes from clash to clash), a new thread, a note, a wobble.
   */
  private bounce(ctx: ModeContext, ball: Ball, f: SbFighter, nx: number, ny: number, vn: number, scale: number) {
    const v = this.view;
    const now = ctx.getElapsedMs();
    let a = this.reboundHeading(ctx, ball, nx, ny, vn); // --- string-circle --- (the heading's maths shared with the circle style)
    if (v.duel) a = this.homeIn(a, ball, f, nx, ny); // --- string-battle-alive --- (after the scatter's draw, before the cruise's: no draw of its own)
    f.cruise = 1 - SB_SPEED_SPREAD + 2 * SB_SPEED_SPREAD * ctx.random();
    const out = scale * f.cruise * ctx.getPhysicsExtras().wallBounciness;
    ball.vx = Math.cos(a) * out;
    ball.vy = Math.sin(a) * out;
    const angle = Math.atan2(ny, nx);
    const ax = v.cx + nx * v.radius;
    const ay = v.cy + ny * v.radius;
    // The new thread; beyond the limit the oldest detaches (and fades where it was).
    let str: SbString | undefined;
    if (f.strings.length >= Math.min(v.settings.maxStrings, v.threadCap) /* --- string-battle-alive --- (the stalemate rule's cap) */) {
      str = f.strings.shift()!;
      this.addGhost("fade", f.slot, str.ax, str.ay, ball.x, ball.y, str.ax, str.ay, now);
    } else str = this.spareStrings.pop();
    if (!str) str = { ax, ay, angle, bornMs: now };
    str.ax = ax;
    str.ay = ay;
    str.angle = angle;
    str.bornMs = now;
    f.strings.push(str);
    ctx.recordWallContact?.(0, angle, wobbleStrength(vn, ctx.config.ballSpeed || 400), now);
    ctx.addWallHit(0, angle, v.radius);
    ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, frequency: bounceFrequency(f.slot) });
    f.stats.bounces++;
    v.bounces++;
    ctx.creditBounce?.(ball);
  }

  /** The heading off a wall of outward normal (nx, ny) hit at normal speed `vn`: the mirror image plus a seeded scatter, never flatter than `SB_MIN_INCIDENCE`. */
  private reboundHeading(ctx: ModeContext, ball: Ball, nx: number, ny: number, vn: number): number {
    const rvx = ball.vx - 2 * vn * nx;
    const rvy = ball.vy - 2 * vn * ny;
    const a = Math.atan2(rvy, rvx) + (2 * ctx.random() - 1) * SB_SCATTER;
    const inward = Math.atan2(-ny, -nx);
    let off = a - inward;
    off -= TWO_PI * Math.round(off / TWO_PI);
    const maxOff = Math.PI / 2 - SB_MIN_INCIDENCE;
    if (off > maxOff) off = maxOff;
    else if (off < -maxOff) off = -maxOff;
    return inward + off;
  }

  private addGhost(kind: SbGhost["kind"], slot: number, ax: number, ay: number, bx: number, by: number, qx: number, qy: number, t0: number) {
    const v = this.view;
    if (v.ghostCount >= SB_MAX_GHOSTS) {
      // Full: the oldest goes (they are kept in time order).
      const first = v.ghosts[0];
      v.ghosts.copyWithin(0, 1, v.ghostCount);
      v.ghosts[v.ghostCount - 1] = first;
      v.ghostCount--;
    }
    let g = v.ghosts[v.ghostCount];
    if (!g) {
      g = { kind, slot, ax, ay, bx, by, qx, qy, t0 };
      v.ghosts[v.ghostCount] = g;
    } else {
      g.kind = kind;
      g.slot = slot;
      g.ax = ax;
      g.ay = ay;
      g.bx = bx;
      g.by = by;
      g.qx = qx;
      g.qy = qy;
      g.t0 = t0;
    }
    v.ghostCount++;
  }

  onPostSubStep(ctx: ModeContext) {
    const v = this.view;
    if (v.finished) return;
    const now = ctx.getElapsedMs();
    const balls = ctx.getBalls();
    // Which ball each slot has now; a slot whose ball vanished (fused by the "merge" interaction) is out of the battle.
    for (const f of v.fighters) {
      if (!f.alive) {
        this.ballOf[f.slot] = null;
        continue;
      }
      let found: Ball | null = null;
      for (let i = 0; i < balls.length; i++) {
        if (balls[i].id === f.id) {
          found = balls[i];
          break;
        }
      }
      this.ballOf[f.slot] = found;
      if (!found && !this.pending.includes(f.slot)) {
        f.lives = 0;
        this.killerOf[f.slot] = -1;
        this.pending.push(f.slot);
      }
    }
    // --- string-circle --- the circle style cuts its own way (every rival string, a life per `cut` strings cut)
    if (v.circle) {
      if (v.settings.life !== "strings" || !stringsHeld(now, v.twoLeftMs, v.duel)) this.circleCrossings(ctx, now); // (--- string-battle-alive --- the opening, the duel's banner)
    } else if (v.settings.life === "strings") {
      if (v.settings.rule !== "collide" && !stringsHeld(now, v.twoLeftMs, v.duel)) this.crossingsStrings(ctx, now); // --- string-battle-alive --- (no lives, no shield)
    } else if (v.settings.rule !== "collide") this.crossings(ctx, now);
    for (const f of v.fighters) {
      const B = this.ballOf[f.slot];
      if (!B) continue;
      f.px = B.x;
      f.py = B.y;
    }
    if (this.pending.length > 0) this.eliminate(ctx, now);
  }

  /** The cut / touch rule: every ball against every enemy thread. */
  private crossings(ctx: ModeContext, now: number) {
    const v = this.view;
    const touch = v.settings.rule === "touch";
    const invuln = SB_INVULN_MS[v.settings.rule];
    const q = this.scratch;
    for (const a of v.fighters) {
      if (!a.alive) continue;
      const A = this.ballOf[a.slot];
      if (!A) continue;
      if (touch && now - a.hurtMs < invuln) continue; // a laser-struck ball passes through lasers for a moment
      const r2 = A.radius * A.radius;
      for (const o of v.fighters) {
        if (o === a || !o.alive || o.strings.length === 0) continue;
        if (!touch && now - o.hurtMs < invuln) continue; // a shielded web cannot be cut: the next cut waits for the shield to drop
        const B = this.ballOf[o.slot];
        if (!B) continue;
        const reach = B.radius + A.radius + SB_REACH_GAP;
        let longest = -1;
        for (let k = o.strings.length - 1; k >= 0; k--) {
          const s = o.strings[k];
          if (touch ? threadDistanceSq(s.ax, s.ay, B.x, B.y, A.x, A.y, reach, q) >= r2 : !cutsThread(s.ax, s.ay, B.x, B.y, reach, a.px, a.py, A.x, A.y, q)) continue;
          const len = Math.hypot(B.x - s.ax, B.y - s.ay);
          if (len > longest) longest = len;
          this.addGhost("snap", o.slot, s.ax, s.ay, B.x, B.y, q.x, q.y, now);
          o.strings.splice(k, 1);
          this.spareStrings.push(s);
          v.cuts++;
          if (touch) break; // one laser at a time
        }
        if (longest < 0) continue;
        this.pluck(ctx, pluckFrequency(longest, v.radius));
        if (touch) this.noteDuelHit(ctx, now, o.slot, a.slot); // --- string-battle-alive --- (a moment of the duel: the laser's owner struck)
        else this.noteDuelHit(ctx, now, a.slot, o.slot);
        if (!touch) this.damage(o, a, now);
        else if (this.damage(a, o, now) || now - a.hurtMs < invuln) break; // struck: no more lasers for it this sub-step
      }
    }
  }

  private pluck(ctx: ModeContext, frequency: number) {
    if (this.plucksThisStep >= SB_MAX_PLUCKS_PER_STEP) return;
    this.plucksThisStep++;
    ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, frequency, sbSound: "pluck" });
  }

  /** `victim` loses a life to `attacker` (null: nobody) unless it is invulnerable or the rig absorbs it. True when a life was lost. */
  private damage(victim: SbFighter, attacker: SbFighter | null, now: number): boolean {
    const v = this.view;
    if (v.finished || !victim.alive || victim.lives <= 0) return false;
    if (now - victim.hurtMs < SB_INVULN_MS[v.settings.rule]) return false;
    victim.hurtMs = now;
    if (rigAbsorbs(victim.slot, v.forcedWinner, v.fighters)) {
      v.shields++;
      return false;
    }
    victim.lives--;
    v.livesLost++;
    v.lastHurtMs = now;
    v.lastHurtSlot = victim.slot;
    if (victim.lives <= 0) {
      victim.lives = 0;
      this.killerOf[victim.slot] = attacker ? attacker.slot : -1;
      if (!this.pending.includes(victim.slot)) this.pending.push(victim.slot);
    }
    return true;
  }

  /** The balls that reached 0 lives shatter: kill credit, dissolving threads, the burst, the sound, the camera; then the verdict. */
  private eliminate(ctx: ModeContext, now: number) {
    const v = this.view;
    let removed = false;
    for (const slot of this.pending) {
      const f = v.fighters[slot];
      if (!f || !f.alive) continue;
      f.alive = false;
      f.eliminatedMs = now;
      v.alive--;
      v.lastKoMs = now; // --- string-battle-alive --- (the stalemate rule starts over)
      const B = this.ballOf[slot];
      const x = B ? B.x : f.x;
      const y = B ? B.y : f.y;
      const killer = this.killerOf[slot];
      if (killer >= 0 && killer !== slot) {
        const k = v.fighters[killer];
        k.kills++;
        k.stats.walls++;
        const K = this.ballOf[killer];
        if (K) ctx.creditWallBreak?.(K);
      }
      // (--- string-circle --- a circle style's dense fan leaves at most SC_DISSOLVE_GHOSTS of its strings dissolving)
      const every = v.circle ? Math.max(1, Math.ceil(f.strings.length / SC_DISSOLVE_GHOSTS)) : 1;
      for (let k = 0; k < f.strings.length; k++) {
        const s = f.strings[k];
        if (k % every === 0) this.addGhost("dissolve", slot, s.ax, s.ay, x, y, s.ax, s.ay, now);
        this.spareStrings.push(s);
      }
      f.strings.length = 0;
      if (v.bursts.length >= SB_MAX_BURSTS) v.bursts.shift();
      v.bursts.push({ slot, x, y, radius: f.radius, t0: now, seed: (v.generation * 7919 + slot * 104729 + Math.round(now)) | 0 });
      if (B) removed = true;
      ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, sbSound: "shatter" });
      ctx.noteImpact?.();
      v.impacts++;
    }
    this.pending.length = 0;
    if (removed) ctx.setBalls(ctx.getBalls().filter((b) => b.team === undefined || b.team < 0 || b.team >= v.fighters.length || v.fighters[b.team].alive || v.fighters[b.team].id !== b.id));
    if (v.alive <= 1 && !v.finished) {
      // The last one standing wins; when the last two went down together they share the verdict (then kills, bounces).
      const leaders: number[] = [];
      for (const f of v.fighters) if (f.alive) leaders.push(f.slot);
      if (leaders.length === 0) for (const f of v.fighters) if (f.eliminatedMs === now) leaders.push(f.slot);
      this.finish(ctx, leaders, now);
      // Slow motion on the final cut (the camera's near-miss hook).
      ctx.noteNearMiss?.();
      v.slowMos++;
      // --- string-battle-alive --- the duel's final cut: the long slow motion (the canvas) and the noise tail, the drone let go
      if (v.duel) {
        v.duelFinal = true;
        this.duelSound(ctx, "final");
      }
    }
  }

  /**
   * The battle is over: `leaders` take the win (an escape in the team stats) and the verdict is ranked like the scoreboard.
   * (--- verdict-freeze --- the circle style keeps the rim the verdict left – its bins for the arcs, its shares for the banner
   * and the strip – to draw through the end hold. --- steady-verdict --- round two Z1c: a `steady` verdict too, whose averaged
   * shares only picked the winner: the banner's "[pct]% OF THE RIM" is the share its frozen arcs show.)
   */
  private finish(ctx: ModeContext, leaders: readonly number[], now: number, steady = false) {
    const v = this.view;
    for (const slot of leaders) {
      const f = v.fighters[slot];
      if (!f || f.stats.escapes > 0) continue;
      f.stats.escapes = 1;
      f.stats.firstEscapeMs = now;
      ctx.creditEscape?.(this.ballOf[slot] ?? { id: f.id, team: f.slot });
    }
    v.finished = true;
    v.finishedMs = now;
    const result = teamResult(this.getTeamStats(), v.fighters.length);
    v.tie = result.tie;
    v.winner = result.tie ? -1 : result.winner;
    if (v.circle) {
      v.circle.verdictOwner = verdictRim(v.circle.coverage.owner, v.fighters); // --- verdict-freeze --- (B-g1 review: the rim arcs too; view only)
      // --- verdict-freeze --- (view only) --- steady-verdict --- (round two Z1c: a steady verdict's shares are its frozen rim's, not the average)
      v.circle.verdictShares = steady ? rimShares(v.circle.verdictOwner, v.fighters.length) : Float64Array.from(v.circle.coverage.share);
    }
    // --- end-sting --- (round two, B5b) the verdict held through the page's STRING_BATTLE_FINISH_HOLD_MS: the winner's note as a
    // held chord (the first slot's, minor, for a shared verdict). PIN_DEFAULT and PIN_HEXAGON count the sounds of their first
    // 6 s, and both battles end after it at 30, 60 and 120 fps (B5b's pre-check), so neither pin moves
    ringEndSting(ctx, sbStingRoot(Math.max(0, v.winner), v.circle !== null), { minor: v.winner < 0, level: v.circle ? SB_CIRCLE_STING_LEVEL : undefined });
  }

  onPostUpdate(ctx: ModeContext, stepMs = 1000 / 60) {
    const v = this.view;
    const now = ctx.getElapsedMs();
    if (v.circle) this.circleStep(ctx, stepMs); // --- string-circle --- the step's anchors, the rim's coverage, the twangs and snaps
    else if (v.steadyThreads && !v.finished) this.steadyThreadStep(v.steadyThreads, stepMs); // --- steady-verdict --- (round two Z1c)
    if (!v.finished) {
      // The clip limit: the survivors with the most lives take the verdict.
      if (v.settings.duration > 0 && now >= 1000 * v.settings.duration) {
        for (const f of v.fighters) this.ballOf[f.slot] = f.alive ? (ctx.getBalls().find((b) => b.id === f.id) ?? null) : null;
        const leaders = timeoutLeaders(v.fighters, v.forcedWinner, v.settings.life); // (--- string-battle-alive --- the strings rule: the most live threads)
        const steady = v.circle ? v.circle.steadyShare : v.steadyThreads; // --- steady-verdict --- (round two Z1c: the web and neon styles' live threads too)
        if (steady) this.finish(ctx, steadyLeaders(v.circle ? timeoutLeaders(v.fighters, v.forcedWinner, "lives") : steadyThreadCandidates(v.fighters, v.forcedWinner), steady), now, true); // --- steady-verdict --- (the most lives – every survivor under the strings rule –, then the most rim, or live threads, of the last seconds; Z-g2 review: of the survivors within one live thread of the most)
        else this.finish(ctx, v.circle ? coverageLeaders(leaders, v.circle.coverage.bins) : leaders, now); // --- string-circle --- (level lives: the most rim)
        if (v.duel) this.duelSound(ctx, "stop"); // --- string-battle-alive --- (the clip ran out mid-duel: the soundtrack fades)
      } else if (!v.finale) {
        // --- string-battle-alive --- the moment two balls are left (whatever their lives), or the clip limit's last seconds
        if (finaleDue(v.alive, now, v.settings.duration)) {
          v.finale = true;
          v.finaleStartMs = now;
        }
      }
      // --- string-battle-alive --- the battle is down to its last two: the final duel (its heartbeat on the battle's clock, the trails)
      if (!v.finished && v.alive === 2 && v.twoLeftMs < 0) this.startDuel(ctx, now);
      if (v.duel && !v.finished) this.duelStep(ctx, now);
      if (v.settings.life === "strings" && !v.finished) this.stallStep(now);
    }
    // Retire the effects that have played out (kept in time order, so from the front); their objects are reused.
    let drop = 0;
    while (drop < v.ghostCount && now - v.ghosts[drop].t0 >= ghostLifeMs(v.ghosts[drop].kind)) drop++;
    if (drop > 0) {
      const spare = this.spareGhosts;
      for (let i = 0; i < drop; i++) spare[i] = v.ghosts[i];
      v.ghosts.copyWithin(0, drop, v.ghostCount);
      v.ghostCount -= drop;
      for (let i = 0; i < drop; i++) v.ghosts[v.ghostCount + i] = spare[i];
    }
    while (v.bursts.length > 0 && now - v.bursts[0].t0 >= SB_BURST_MS) v.bursts.shift();
    let live = 0;
    for (const f of v.fighters) live += f.strings.length;
    v.liveStrings = live;
  }

  onBallCollision(ctx: ModeContext, a: Ball, b: Ball) {
    const v = this.view;
    if (v.settings.rule !== "collide" || v.finished) return;
    const fa = this.fighterOf(a);
    const fb = this.fighterOf(b);
    if (!fa || !fb || !fa.alive || !fb.alive) return;
    let loser: SbFighter;
    let winner: SbFighter;
    if (fa.preSpeed < fb.preSpeed - 1e-6) {
      loser = fa;
      winner = fb;
    } else if (fb.preSpeed < fa.preSpeed - 1e-6) {
      loser = fb;
      winner = fa;
    } else return;
    // --- string-battle-alive --- the strings rule: the slower ball loses its oldest thread (no shield; the rig only keeps the
    // chosen ball's last one – the clash is absorbed, not turned round)
    if (v.settings.life === "strings") {
      const now = ctx.getElapsedMs();
      if (!stringsHeld(now, v.twoLeftMs, v.duel) && this.takeOldest(ctx, loser, loser === fa ? a : b, winner, now)) this.pluck(ctx, bounceFrequency(loser.slot) / 2);
      return;
    }
    // The rig: the chosen ball wins every clash it could not afford to lose (a level one it still may).
    if (loser.slot === v.forcedWinner && rigAbsorbs(loser.slot, v.forcedWinner, v.fighters)) {
      const chosen = loser;
      loser = winner;
      winner = chosen;
    }
    const now = ctx.getElapsedMs();
    if (this.damage(loser, winner, now)) {
      this.pluck(ctx, bounceFrequency(loser.slot) / 2);
      this.noteDuelHit(ctx, now, winner.slot, loser.slot); // --- string-battle-alive ---
    }
  }

  onWallHit() {
    return undefined;
  }

  onGapPass() {
    return true;
  }

  /**
   * A resize: the ring, its anchors, the balls and the effects follow the arena, all scaled with the ring. The engine
   * stretched the balls with the canvas (x and y apart – a portrait-to-landscape turn would push them out of the ring),
   * so they are put back where they were in the ring; and a ball's previous position moves with it, so the cut rule
   * never sees the resize as a move across the arena (a slash through every thread on its way).
   */
  onConfigChange(ctx: ModeContext, sizeChanged: boolean) {
    if (!sizeChanged) return true;
    const v = this.view;
    const oldCx = v.cx;
    const oldCy = v.cy;
    const oldR = v.radius;
    v.cx = ctx.config.width / 2;
    v.cy = ctx.config.height / 2;
    v.radius = arenaRadius(ctx.config);
    const k = oldR > 0 ? v.radius / oldR : 1;
    const mx = (x: number) => v.cx + (x - oldCx) * k;
    const my = (y: number) => v.cy + (y - oldCy) * k;
    for (const f of v.fighters) {
      for (const s of f.strings) {
        s.ax = v.cx + v.radius * Math.cos(s.angle);
        s.ay = v.cy + v.radius * Math.sin(s.angle);
      }
      f.x = mx(f.x);
      f.y = my(f.y);
      f.px = mx(f.px);
      f.py = my(f.py);
    }
    // The balls: undo the engine's stretch (it scaled x by width / old width about the canvas centre, y likewise), then
    // scale with the ring (a ball keeps its size, so in a smaller ring it is kept inside) – every fighter and its previous
    // position on its ball.
    const ux = v.cx > 0 && oldCx > 0 ? oldCx / v.cx : 1;
    const uy = v.cy > 0 && oldCy > 0 ? oldCy / v.cy : 1;
    for (const b of ctx.getBalls()) {
      const f = this.fighterOf(b);
      if (!f) continue;
      b.x = mx(oldCx + (b.x - v.cx) * ux);
      b.y = my(oldCy + (b.y - v.cy) * uy);
      const dx = b.x - v.cx;
      const dy = b.y - v.cy;
      const d = Math.hypot(dx, dy);
      const limit = Math.max(0, v.radius - b.radius);
      if (d > limit) {
        b.x = v.cx + (dx / d) * limit;
        b.y = v.cy + (dy / d) * limit;
      }
      f.x = f.px = b.x;
      f.y = f.py = b.y;
    }
    for (let i = 0; i < v.ghostCount; i++) {
      const g = v.ghosts[i];
      g.ax = mx(g.ax);
      g.ay = my(g.ay);
      g.bx = mx(g.bx);
      g.by = my(g.by);
      g.qx = mx(g.qx);
      g.qy = my(g.qy);
    }
    for (const b of v.bursts) {
      b.x = mx(b.x);
      b.y = my(b.y);
    }
    // --- string-circle --- the hexagon's anchors back on its sides, every ball inside its wall, the anchors' interpolation points moved
    const c = v.circle;
    if (c) {
      for (const f of v.fighters) {
        if (c.sides === 6) {
          for (const s of f.strings) {
            rimAt(v.cx, v.cy, v.radius, 6, s.angle, this.rimPoint);
            s.ax = this.rimPoint.x;
            s.ay = this.rimPoint.y;
          }
        }
        c.stepX[f.slot] = mx(c.stepX[f.slot]);
        c.stepY[f.slot] = my(c.stepY[f.slot]);
      }
      for (const b of ctx.getBalls()) {
        const f = this.fighterOf(b);
        if (f && this.keepInsideCircleArena(b)) {
          f.x = f.px = b.x;
          f.y = f.py = b.y;
        }
      }
    }
    return true;
  }

  /* ------------------------------------------------------------------ --- string-circle --- the circle style */

  /** The circle style's start: its state, the cut rule, the line-up's colours, every ball's curl and first anchor time. */
  private initCircle(ctx: ModeContext): StringCircleState {
    const v = this.view;
    const s = this.settings;
    const c = createCircleState(s.balls, circleSettingsOf(s), s.steady === true && s.duration > 0 /* --- steady-verdict --- */);
    // --- low-findings --- the new state before the balls are put inside it: keepInsideCircleArena() reads `v.circle`, which
    // still held the previous battle's (a circle battle's, so a hexagon battle after it kept its balls inside the old circle)
    v.circle = c;
    v.settings.rule = "cut"; // always the cut rule: its shield, and no collision damage
    const looks = circleLineup([], s.balls);
    const balls = ctx.getBalls();
    const interval = 1000 / c.rate;
    for (const f of v.fighters) {
      const ball = balls.find((b) => b.id === f.id) ?? null;
      f.color = looks[f.slot].color;
      if (ball) {
        ball.color = f.color;
        this.keepInsideCircleArena(ball);
        f.x = f.px = ball.x;
        f.y = f.py = ball.y;
      }
      c.curl[f.slot] = this.drawCurl(ctx);
      // The first strings come at once, staggered by slot so the balls' twangs do not all land in one step.
      c.nextAnchorMs[f.slot] = (interval * f.slot) / Math.max(1, s.balls);
      c.stepX[f.slot] = f.x;
      c.stepY[f.slot] = f.y;
      c.stepHeading[f.slot] = ball ? Math.atan2(ball.vy, ball.vx) : 0;
    }
    return c;
  }

  /** A ball's curl (`SC_CURL` × a seeded strength, either way round). */
  private drawCurl(ctx: ModeContext): number {
    const sign = ctx.random() < 0.5 ? -1 : 1;
    return sign * SC_CURL * (1 - SC_CURL_SPREAD + 2 * SC_CURL_SPREAD * ctx.random());
  }

  /** Puts a ball that is past the arena's wall back inside it (a hexagon's corner may take two sides); true when it moved. */
  private keepInsideCircleArena(ball: Ball): boolean {
    const v = this.view;
    const c = v.circle;
    const sides = c ? c.sides : this.settings.arena === "hexagon" ? 6 : 0;
    const n = this.wallNormal;
    const room = (sides === 6 ? v.radius * SC_HEX_APOTHEM : v.radius) - ball.radius;
    if (!(room > 0)) {
      const moved = ball.x !== v.cx || ball.y !== v.cy;
      ball.x = v.cx;
      ball.y = v.cy;
      return moved;
    }
    let moved = false;
    for (let pass = 0; pass < 3; pass++) {
      const over = wallOverlap(v.cx, v.cy, v.radius, sides, ball.x, ball.y, ball.radius, n);
      if (!(over > 0)) break;
      ball.x -= n.x * over;
      ball.y -= n.y * over;
      moved = true;
    }
    return moved;
  }

  /**
   * One sub-step of a ball in the circle style: back toward its cruising speed (as in the web style), its heading curled by
   * `curl × speed / R × dt`, and a rebound off the circle – or off the hexagon's sides – with the battle's seeded scatter,
   * a fresh cruising speed and a fresh curl (no string: the circle style anchors on a cadence, `circleStep()`).
   */
  private circleBallStep(ctx: ModeContext, ball: Ball, f: SbFighter, dtSec: number) {
    const v = this.view;
    const c = v.circle!;
    const scale = (ctx.config.ballSpeed || 400) * SB_SPEED_SCALE * v.finaleFactor * (ball.mult ? ball.mult.speed : 1);
    const cruise = scale * f.cruise;
    let speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0 && speed < cruise) {
      const k = Math.min(cruise / speed, 1 + SB_RECOVER * dtSec);
      ball.vx *= k;
      ball.vy *= k;
      speed *= k;
    } else if (speed === 0) {
      ball.vx = cruise;
      speed = cruise;
    }
    if (v.radius > 0 && speed > 0) {
      const turn = (c.curl[f.slot] * speed * dtSec) / v.radius;
      const cs = Math.cos(turn);
      const sn = Math.sin(turn);
      const vx = ball.vx;
      ball.vx = vx * cs - ball.vy * sn;
      ball.vy = vx * sn + ball.vy * cs;
    }
    const n = this.wallNormal;
    const room = (c.sides === 6 ? v.radius * SC_HEX_APOTHEM : v.radius) - ball.radius;
    if (!(room > 0)) {
      ball.x = v.cx;
      ball.y = v.cy;
    } else {
      for (let pass = 0; pass < 2; pass++) {
        const over = wallOverlap(v.cx, v.cy, v.radius, c.sides, ball.x, ball.y, ball.radius, n);
        if (!(over > 0)) break;
        ball.x -= n.x * over;
        ball.y -= n.y * over;
        const vn = ball.vx * n.x + ball.vy * n.y;
        if (vn > 0) this.circleBounce(ctx, ball, f, n.x, n.y, vn, scale);
      }
    }
    f.x = ball.x;
    f.y = ball.y;
    f.radius = ball.radius;
    f.preSpeed = Math.hypot(ball.vx, ball.vy);
  }

  /** A rebound off the circle style's wall: the web style's heading and fresh cruising speed, a fresh curl, the bounce credited. */
  private circleBounce(ctx: ModeContext, ball: Ball, f: SbFighter, nx: number, ny: number, vn: number, scale: number) {
    const v = this.view;
    let a = this.reboundHeading(ctx, ball, nx, ny, vn);
    if (v.duel) a = this.homeIn(a, ball, f, nx, ny); // --- string-battle-alive --- (no draw of its own)
    f.cruise = 1 - SB_SPEED_SPREAD + 2 * SB_SPEED_SPREAD * ctx.random();
    v.circle!.curl[f.slot] = this.drawCurl(ctx);
    const out = scale * f.cruise * ctx.getPhysicsExtras().wallBounciness;
    ball.vx = Math.cos(a) * out;
    ball.vy = Math.sin(a) * out;
    f.stats.bounces++;
    v.bounces++;
    ctx.creditBounce?.(ball);
  }

  /**
   * The circle style's cut rule, after every sub-step: every ball's own move against every rival string's cuttable part
   * (`scCuts()`: the web style's cut on the anchor-side `SC_CUT_SPAN` of the string). A cut string snaps; every `cut`
   * strings of one owner cut take a life from it (`damage()`: the rig) and its count starts again. After a lost life its fan
   * is shielded like the web style's web (`SB_INVULN_MS.cut`): nothing of it can be cut, and it grows back.
   *
   * Fan by fan, its rivals in slot order: the fan's angular index (`FanIndex`, built once a sub-step when a rival moved) hands
   * each rival only the strings its move may cross; the strings cut are marked and leave the fan, in its order, once every
   * rival had its turn. A slice draws at most `SC_SNAP_GHOSTS` of its strings snapping.
   */
  private circleCrossings(ctx: ModeContext, now: number) {
    const v = this.view;
    const c = v.circle!;
    // --- string-battle-alive --- under the strings rule no fan is ever shielded (and no lives are counted: the strings left decide)
    const strings = v.settings.life === "strings";
    const shield = strings ? 0 : SB_INVULN_MS.cut;
    const index = this.fanIndex;
    const win = this.fanWindow;
    for (const o of v.fighters) {
      if (!o.alive || o.strings.length === 0 || now - o.hurtMs < shield) continue; // a shielded fan cannot be cut (as the web style's web): it grows back
      const B = this.ballOf[o.slot];
      if (!B) continue;
      const list = o.strings;
      const n = list.length;
      let built = false;
      let removed = 0;
      let cutter: SbFighter | null = null; // --- string-battle-alive --- (the latest rival that sliced it: a KO's killer)
      for (const a of v.fighters) {
        if (a === o || !a.alive || now - o.hurtMs < shield) continue; // (shielded by an earlier rival's slice this sub-step)
        const A = this.ballOf[a.slot];
        if (!A || (a.px === A.x && a.py === A.y)) continue;
        if (!built) {
          index.build(list, B.x, B.y);
          if (this.cutMarks.length < n) this.cutMarks = new Uint8Array(Math.max(n, 2 * this.cutMarks.length));
          this.cutMarks.fill(0, 0, n);
          built = true;
        }
        const marks = this.cutMarks;
        const reach = B.radius + A.radius + SB_REACH_GAP;
        index.window(a.px - B.x, a.py - B.y, A.x - B.x, A.y - B.y, win);
        let cut = 0;
        for (let w = 0; w < win.count; w++) {
          const bucket = (win.first + w) % FAN_BUCKETS;
          for (let j = index.start[bucket]; j < index.start[bucket + 1]; j++) {
            const k = index.items[j];
            if (marks[k]) continue;
            const s = list[k];
            const t = scCuts(s.ax, s.ay, B.x, B.y, reach, a.px, a.py, A.x, A.y);
            if (t < 0) continue;
            marks[k] = 1;
            if (cut < SC_SNAP_GHOSTS) this.addGhost("snap", o.slot, s.ax, s.ay, B.x, B.y, s.ax + t * (B.x - s.ax), s.ay + t * (B.y - s.ay), now);
            cut++;
          }
        }
        if (cut === 0) continue;
        removed += cut;
        v.cuts += cut;
        c.cuts += cut;
        c.lost[o.slot] += cut;
        c.cutBy[a.slot] += cut;
        c.stepCuts[o.slot] += cut;
        // --- string-battle-alive --- the strings rule: no strings per life – a moment of the duel, and the fan's size decides
        if (strings) {
          cutter = a;
          this.noteDuelHit(ctx, now, a.slot, o.slot);
          continue;
        }
        c.toward[o.slot] += cut;
        if (c.toward[o.slot] < c.cut) continue;
        c.toward[o.slot] = 0;
        if (this.damage(o, a, now)) c.lives++;
      }
      if (removed === 0) continue;
      // The cut strings leave the fan (the others keep their order); their objects are kept for the next anchors.
      const marks = this.cutMarks;
      // --- string-battle-alive --- under the strings rule the rig's chosen flag keeps its newest string when every one was cut
      if (strings && removed >= n && v.forcedWinner === o.slot) {
        marks[n - 1] = 0;
        removed--;
        v.cuts--;
        c.cuts--;
        c.lost[o.slot]--;
        if (cutter) c.cutBy[cutter.slot]--;
        c.stepCuts[o.slot]--;
        this.rigBlink(o, now);
      }
      let keep = 0;
      for (let k = 0; k < n; k++) {
        if (marks[k]) this.spareStrings.push(list[k]);
        else list[keep++] = list[k];
      }
      list.length = keep;
      // --- string-battle-alive --- under the strings rule a flag whose last string was cut is out
      if (strings) {
        v.threadsLost += removed;
        if (keep === 0) this.knockOut(o, cutter, now);
      }
    }
  }

  // --- steady-verdict ---
  /**
   * (round two Z1c) Once a step in the web and neon styles with the steady flag on, before the clip limit is judged: every
   * slot's live threads (0 once it is out) folded into its average, as the circle folds in its share of the rim. Reads the
   * threads only (no random number, no sound), so the battle plays as it did; only the verdict at the limit reads the average.
   */
  private steadyThreadStep(average: Float64Array, stepMs: number) {
    const fighters = this.view.fighters;
    let threads = this.steadyScratch;
    if (threads.length !== average.length) threads = this.steadyScratch = new Float64Array(average.length);
    for (let i = 0; i < threads.length; i++) threads[i] = fighters[i]?.alive ? fighters[i].strings.length : 0;
    updateSteadyShare(average, threads, stepMs);
  }
  private steadyScratch = new Float64Array(0);
  // --- end steady-verdict ---

  /**
   * Once a step in the circle style: every ball still in the battle (the winner too, once it is over: its victory lap paints
   * the rim) anchors the strings its cadence owes – each from where it was at its due time (between the last step's end and
   * now) to the rim point straight ahead of it –, then the rim's coverage and the step's sounds.
   */
  private circleStep(ctx: ModeContext, stepMs: number) {
    const v = this.view;
    const c = v.circle!;
    const now = ctx.getElapsedMs();
    const interval = 1000 / c.rate;
    const t0 = now - stepMs;
    const hit = this.rimPoint;
    for (const f of v.fighters) {
      if (!f.alive) continue;
      const B = this.ballOf[f.slot];
      if (!B) continue;
      const slot = f.slot;
      const h1 = Math.atan2(B.vy, B.vx);
      const due = anchorsDue(c.nextAnchorMs[slot], now, c.rate);
      if (due > 0) {
        // More than the ceiling at once (a huge rate): the ones that would fade at once are skipped.
        const skip = due > SC_STRING_CEILING ? due - SC_STRING_CEILING : 0;
        const h0 = c.stepHeading[slot];
        const dh = bearingDelta(h0, h1);
        const bounced = Math.abs(dh) > Math.PI / 2; // a wall in between: the new heading throughout
        for (let k = skip; k < due; k++) {
          const tk = c.nextAnchorMs[slot] + k * interval;
          const u = stepMs > 0 ? Math.min(1, Math.max(0, (tk - t0) / stepMs)) : 1;
          const px = c.stepX[slot] + (B.x - c.stepX[slot]) * u;
          const py = c.stepY[slot] + (B.y - c.stepY[slot]) * u;
          const h = bounced ? h1 : h0 + dh * u;
          rimHit(v.cx, v.cy, v.radius, c.sides, px, py, Math.cos(h), Math.sin(h), hit);
          this.anchorString(f, B, hit.x, hit.y, hit.angle, tk);
        }
        c.nextAnchorMs[slot] += due * interval;
        c.anchors += due - skip;
        c.anchored[slot] = 1;
      }
      c.stepX[slot] = B.x;
      c.stepY[slot] = B.y;
      c.stepHeading[slot] = h1;
    }
    updateCoverage(c.coverage, v.fighters);
    if (c.steadyShare && !v.finished) updateSteadyShare(c.steadyShare, c.coverage.share, stepMs); // --- steady-verdict ---
    this.circleSounds(ctx);
  }

  /** A new string of `f` anchored at (ax, ay) – bearing `angle` – at `bornMs`; past the ceiling its oldest fades out. */
  private anchorString(f: SbFighter, B: Ball, ax: number, ay: number, angle: number, bornMs: number) {
    const c = this.view.circle!;
    let str: SbString | undefined;
    if (f.strings.length >= Math.min(SC_STRING_CEILING, this.view.threadCap) /* --- string-battle-alive --- (the stalemate rule's cap) */) {
      str = f.strings.shift()!;
      this.addGhost("fade", f.slot, str.ax, str.ay, B.x, B.y, str.ax, str.ay, bornMs);
    } else str = this.spareStrings.pop();
    if (!str) str = { ax, ay, angle, bornMs };
    str.ax = ax;
    str.ay = ay;
    str.angle = angle;
    str.bornMs = bornMs;
    str.serial = c.serial[f.slot]++;
    f.strings.push(str);
  }

  /**
   * The circle style's sounds of a step: a twang for the teams that anchored since the last one – grouped into one event of
   * at most `SC_TWANG_NOTES` team notes, at most every `SC_TWANG_GAP_STEPS` steps, the teams taking turns – and a snap for
   * the strings cut (pitched by the fan that lost the most, louder with more strings), at most every `SC_SNAP_GAP_STEPS`.
   * The KO is the battle's shatter. All are accompaniment (`melody: false`).
   */
  private circleSounds(ctx: ModeContext) {
    const c = this.view.circle!;
    const n = this.view.fighters.length;
    if (c.stepsSinceTwang < SC_TWANG_GAP_STEPS) c.stepsSinceTwang++;
    if (c.stepsSinceTwang >= SC_TWANG_GAP_STEPS) {
      let chord: number[] | null = null;
      let last = -1;
      for (let k = 0; k < n; k++) {
        const slot = (c.twangCursor + k) % n;
        if (!c.anchored[slot]) continue;
        c.anchored[slot] = 0;
        (chord ??= []).push(twangFrequency(slot));
        last = slot;
        if (chord.length >= SC_TWANG_NOTES) break;
      }
      if (chord) {
        chord.sort((x, y) => x - y);
        c.twangCursor = (last + 1) % n;
        c.stepsSinceTwang = 0;
        c.twangs++;
        ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, frequency: chord[0], chord: chord.length > 1 ? chord : undefined, level: SC_TWANG_LEVEL, melody: false, scSound: "twang" });
      }
    }
    if (c.stepsSinceSnap < SC_SNAP_GAP_STEPS) c.stepsSinceSnap++;
    if (c.stepsSinceSnap >= SC_SNAP_GAP_STEPS) {
      let total = 0;
      let most = -1;
      for (let i = 0; i < n; i++) {
        total += c.stepCuts[i];
        if (c.stepCuts[i] > 0 && (most < 0 || c.stepCuts[i] > c.stepCuts[most])) most = i;
      }
      if (total > 0) {
        c.stepCuts.fill(0);
        c.stepsSinceSnap = 0;
        c.snaps++;
        ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, frequency: snapFrequency(most), level: snapLevel(total), melody: false, scSound: "snap" });
      }
    }
  }
  // --- end string-circle ---

  /* ------------------------------------------------------------------ --- string-battle-alive --- the strings rule and the duel */

  /**
   * The strings rule's start: every ball anchors one lifeline thread at the rim point straight behind its heading (`rimHit()`
   * against the ring – or the circle style's circle or hexagon), so no ball is ever without a thread before its first bounce.
   * It takes no random number: the anchor follows from the heading the ball's second draw chose, so the seeded sequence – the
   * start's angle, then per ball its heading and cruise, then the circle style's curls – is the one it always was.
   */
  private anchorLifelines(ctx: ModeContext) {
    const v = this.view;
    const balls = ctx.getBalls();
    const sides = v.circle ? v.circle.sides : 0;
    const hit = this.rimPoint;
    for (const f of v.fighters) {
      const ball = balls.find((b) => b.id === f.id);
      if (!ball) continue;
      rimHit(v.cx, v.cy, v.radius, sides, ball.x, ball.y, -ball.vx, -ball.vy, hit);
      if (v.circle) {
        this.anchorString(f, ball, hit.x, hit.y, hit.angle, 0);
        continue;
      }
      let str = this.spareStrings.pop();
      if (!str) str = { ax: hit.x, ay: hit.y, angle: hit.angle, bornMs: 0 };
      str.ax = hit.x;
      str.ay = hit.y;
      str.angle = hit.angle;
      str.bornMs = 0;
      str.serial = undefined;
      f.strings.push(str);
    }
  }

  /**
   * The cut and touch rules under the strings rule, after every sub-step: every ball against every enemy's threads, no shield.
   * Cut: EVERY thread of the enemy its own move crosses snaps (`cutsThread()`, the whole cuttable span, the stub next to the
   * owner spared), one slash may take a fan. Touch: a ball that newly touches an enemy laser (it did not at the sub-step's
   * start) loses its own oldest thread – the laser stays; one laser per enemy a sub-step. A ball whose last thread went is out.
   */
  private crossingsStrings(ctx: ModeContext, now: number) {
    const v = this.view;
    const touch = v.settings.rule === "touch";
    const q = this.scratch;
    for (const a of v.fighters) {
      if (!a.alive) continue;
      const A = this.ballOf[a.slot];
      if (!A) continue;
      const r2 = A.radius * A.radius;
      for (const o of v.fighters) {
        if (o === a || !o.alive || o.strings.length === 0) continue;
        if (touch && a.strings.length === 0) break; // out already: no more lasers for it
        const B = this.ballOf[o.slot];
        if (!B) continue;
        const reach = B.radius + A.radius + SB_REACH_GAP;
        if (touch) {
          let laser = -1;
          for (let k = o.strings.length - 1; k >= 0; k--) {
            const s = o.strings[k];
            if (threadDistanceSq(s.ax, s.ay, B.x, B.y, A.x, A.y, reach, q) >= r2) continue;
            if (threadDistanceSq(s.ax, s.ay, o.px, o.py, a.px, a.py, reach) < r2) continue; // still the touch it already paid for
            laser = k;
            break;
          }
          if (laser < 0) continue;
          const s = o.strings[laser];
          const len = Math.hypot(B.x - s.ax, B.y - s.ay);
          if (this.takeOldest(ctx, a, A, o, now)) this.pluck(ctx, pluckFrequency(len, v.radius));
          continue;
        }
        let longest = -1;
        let lost = 0;
        for (let k = o.strings.length - 1; k >= 0; k--) {
          const s = o.strings[k];
          if (!cutsThread(s.ax, s.ay, B.x, B.y, reach, a.px, a.py, A.x, A.y, q)) continue;
          if (o.strings.length === 1 && v.forcedWinner === o.slot) {
            this.rigBlink(o, now); // the rig: the chosen ball keeps its last thread
            break;
          }
          const len = Math.hypot(B.x - s.ax, B.y - s.ay);
          if (len > longest) longest = len;
          this.addGhost("snap", o.slot, s.ax, s.ay, B.x, B.y, q.x, q.y, now);
          o.strings.splice(k, 1);
          this.spareStrings.push(s);
          v.cuts++;
          lost++;
        }
        if (lost === 0) continue;
        this.pluck(ctx, pluckFrequency(longest, v.radius));
        this.loseThreads(ctx, o, a, lost, now);
      }
    }
  }

  /**
   * `victim` (its ball `ball`) loses its oldest thread to `attacker` – the touch and collide rules under the strings rule: it
   * snaps where it hangs. The rig's chosen ball keeps a last thread (it blinks instead). True when a thread went.
   */
  private takeOldest(ctx: ModeContext, victim: SbFighter, ball: Ball, attacker: SbFighter | null, now: number): boolean {
    const v = this.view;
    if (v.finished || !victim.alive || victim.strings.length === 0) return false;
    if (victim.strings.length === 1 && v.forcedWinner === victim.slot) {
      this.rigBlink(victim, now);
      return false;
    }
    const s = victim.strings.shift()!;
    this.addGhost("snap", victim.slot, s.ax, s.ay, ball.x, ball.y, (s.ax + ball.x) / 2, (s.ay + ball.y) / 2, now);
    this.spareStrings.push(s);
    v.cuts++;
    this.loseThreads(ctx, victim, attacker, 1, now);
    return true;
  }

  /** `victim` lost `n` threads to `attacker` (null: nobody): the duel's moment, and out when its last one went. */
  private loseThreads(ctx: ModeContext, victim: SbFighter, attacker: SbFighter | null, n: number, now: number) {
    this.view.threadsLost += n;
    this.noteDuelHit(ctx, now, attacker ? attacker.slot : -1, victim.slot);
    if (victim.strings.length === 0) this.knockOut(victim, attacker, now);
  }

  /** Under the strings rule `victim` has no thread left: it is out (the shatter, the kill credit and the verdict follow in `eliminate()`). */
  private knockOut(victim: SbFighter, attacker: SbFighter | null, now: number) {
    const v = this.view;
    if (!victim.alive || victim.lives <= 0) return;
    victim.lives = 0;
    victim.hurtMs = now;
    v.livesLost++;
    v.lastHurtMs = now;
    v.lastHurtSlot = victim.slot;
    this.killerOf[victim.slot] = attacker ? attacker.slot : -1;
    if (!this.pending.includes(victim.slot)) this.pending.push(victim.slot);
  }

  /** The rig kept the chosen ball's last thread: it blinks (`SB_RIG_BLINK_MS`), and the absorbed hit is counted. */
  private rigBlink(f: SbFighter, now: number) {
    f.hurtMs = now;
    this.view.shields++;
  }

  /**
   * A hit landed (a thread cut or lost, a life lost) on `victim` by `cutter` (−1: nobody). Once the battle is down to two it
   * banks the surge and restarts its clock; with the duel on, a hit more than `SB_DUEL_CUT_GAP_MS` after the last one is a
   * moment of the duel – a slow-motion dip, a punch and a ring flash on the canvas, a swell and a drone a semitone higher.
   */
  private noteDuelHit(ctx: ModeContext, now: number, cutter: number, victim: number) {
    const v = this.view;
    if (v.twoLeftMs < 0 || v.finished) return;
    v.surgeBank += duelSurge(now - Math.max(v.twoLeftMs, v.lastCutMs));
    v.lastCutMs = now;
    if (!v.duel || now - v.lastDuelCutMs < SB_DUEL_CUT_GAP_MS) return;
    v.duelCuts++;
    v.lastDuelCutMs = now;
    v.lastDuelCutter = cutter;
    v.lastDuelVictim = victim;
    this.duelSound(ctx, "cut", duelDroneFrequency(v.duelCuts));
  }

  /** Two balls are left: the duel's clock starts (the surge) and, with the duel on, its extras – the riser, then the heartbeat. */
  private startDuel(ctx: ModeContext, now: number) {
    const v = this.view;
    v.twoLeftMs = now;
    v.duel = v.settings.duel !== false;
    if (!v.duel) return;
    v.duelSteps = 0;
    clearTrails(v.trails);
    v.nextBeatMs = now + 1000 * SB_DUEL_RISER_SEC;
    this.duelSound(ctx, "start", duelDroneFrequency(0));
  }

  /** Once a 60 Hz step of the duel: the heartbeat on the battle's clock (100 → 160 BPM over 20 s) and the comet trails. */
  private duelStep(ctx: ModeContext, now: number) {
    const v = this.view;
    for (let guard = 0; guard < 8 && now >= v.nextBeatMs; guard++) {
      const since = v.nextBeatMs - v.twoLeftMs;
      v.beats++;
      this.duelSound(ctx, "beat", undefined, duelBpm(since));
      v.nextBeatMs += duelBeatGapMs(since);
    }
    if (v.duelSteps++ % SB_DUEL_TRAIL_EVERY === 0) for (const f of v.fighters) if (f.alive) pushTrail(v.trails, f.slot, f.x, f.y);
  }

  /** A sound of the duel (`SoundEvent.sbDuel`, an accompaniment): its drone root, its heartbeat tempo, the speed factor now. */
  private duelSound(ctx: ModeContext, kind: SbDuelSound, frequency?: number, bpm?: number) {
    const v = this.view;
    v.duelSounds++;
    ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, frequency, sbDuel: kind, sbDuelBpm: bpm, sbDuelSpeed: v.finaleFactor, melody: false });
  }

  /** The strings rule's cap before any stalemate: Threads per Ball in the web and neon styles, `SB_CIRCLE_STRINGS_CAP` in the circle style. */
  private baseCap(): number {
    return this.view.circle ? Math.min(SC_STRING_CEILING, SB_CIRCLE_STRINGS_CAP) : this.view.settings.maxStrings;
  }

  /**
   * The strings rule's stalemate rule, once a step: every `SB_STALL_MS` without a knockout halves the threads a ball may keep
   * (`stallCap()`, at least one), and a fan past the cap loses its oldest threads at once, fading where they hung (never the
   * last: no knockout comes of it). A knockout starts it over.
   */
  private stallStep(now: number) {
    const v = this.view;
    v.threadCap = v.circle ? stallCap(this.baseCap(), now - v.lastKoMs, SB_CIRCLE_STALL_MS, SB_CIRCLE_STALL_GRACE_MS) : stallCap(this.baseCap(), now - v.lastKoMs);
    if (v.threadCap >= this.baseCap()) return;
    for (const f of v.fighters) {
      if (!f.alive || f.strings.length <= v.threadCap) continue;
      const B = this.ballOf[f.slot];
      const bx = B ? B.x : f.x;
      const by = B ? B.y : f.y;
      let shown = 0;
      while (f.strings.length > v.threadCap) {
        const s = f.strings.shift()!;
        if (shown++ < SC_SNAP_GHOSTS) this.addGhost("fade", f.slot, s.ax, s.ay, bx, by, s.ax, s.ay, now);
        this.spareStrings.push(s);
      }
    }
  }

  /**
   * A rebound in the duel turned toward the opponent (`homingTurn()`: at most `SB_DUEL_HOMING`, after the seeded scatter), then
   * kept off the tangent as every rebound (`SB_MIN_INCIDENCE`) – the two keep crossing each other's fans. No random number.
   */
  private homeIn(heading: number, ball: Ball, f: SbFighter, nx: number, ny: number): number {
    const v = this.view;
    let o: SbFighter | null = null;
    for (const g of v.fighters) {
      if (g !== f && g.alive) {
        o = g;
        break;
      }
    }
    if (!o) return heading;
    // the aim: just behind the opponent, across its newest thread – past the stub next to its body that no cut reaches
    // (`SB_DUEL_AIM` of its body's radius further) – its body itself while that thread is shorter
    let tx = o.x;
    let ty = o.y;
    const newest = o.strings[o.strings.length - 1];
    if (newest) {
      const dx = newest.ax - o.x;
      const dy = newest.ay - o.y;
      const len = Math.hypot(dx, dy);
      const reach = o.radius + f.radius + SB_REACH_GAP + SB_DUEL_AIM * o.radius;
      if (len > reach) {
        tx = o.x + (dx / len) * reach;
        ty = o.y + (dy / len) * reach;
      }
    }
    const turned = homingTurn(heading, ball.x, ball.y, tx, ty);
    const inward = Math.atan2(-ny, -nx);
    let off = turned - inward;
    off -= TWO_PI * Math.round(off / TWO_PI);
    const maxOff = Math.PI / 2 - SB_MIN_INCIDENCE;
    if (off > maxOff) off = maxOff;
    else if (off < -maxOff) off = -maxOff;
    const out = inward + off;
    const turn = Math.abs(bearingDelta(heading, out));
    v.homings++;
    if (turn > v.maxHoming) v.maxHoming = turn;
    return out;
  }
  // --- end string-battle-alive ---

  shouldSkipWallCollision() {
    return true;
  }

  isFinished() {
    return this.view.finished;
  }

  getState() {
    const v = this.view;
    return { alive: v.alive, count: v.count, cuts: v.cuts, livesLost: v.livesLost, winner: v.winner, finished: v.finished };
  }
}
