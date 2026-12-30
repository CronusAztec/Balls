/**
 * --- heavy-rules --- Fight League's second set of rules ("heavy", `flRules`, link key `flRu`): every number of it, in one place.
 * Fewer and heavier blows, and a hurt fighter's weapon grows, so the one behind can still turn the fight. Pure data and pure
 * functions: no random number, no clock, no import of the mode (fightLeague.ts imports this file).
 *
 * Nothing here is read under the classic rules: a fight without `rules: "heavy"` plays every step it played before the
 * setting, and every factor on its view (`reachK`, `sizeK`, `shotK` of FlFighter) stays 1.
 *
 * In use today: the timing (`FL2_LAUNCH_MS`, `FL2_KO_GRACE_MS`, `FL2_INTERLUDE_MS`, `FL2_WIN_HOLD_MS`). The growth, the blows and the damage table are the numbers the
 * mode's hit tests and damage take when they are wired in; `flRules2Damage()` answers 1 for everybody until the table is filled.
 */

/* ------------------------------------------------------------------ the weapon grows */

/** The health shares (of the maximum) at which the weapon steps up: from the first one down it is step 1, from the second step 2. A step never goes back, also after a heal. */
export const FL2_STEP_AT = [2 / 3, 1 / 3] as const;

/** What a step of the weapon multiplies. */
export interface Fl2Step {
  /** The damage of a weapon's hit, and of an ability's. */
  weapon: number;
  ability: number;
  /** The head's size, the blade's width and a shot's radius. */
  size: number;
  /** The reach (the part of the weapon past the ball, `reach` of its spec). */
  reach: number;
}

/** The three steps: 0 at full health, 1 from two thirds, 2 from one third (the view's `form` is the step + 1). */
export const FL2_STEPS: readonly Readonly<Fl2Step>[] = [
  { weapon: 1, ability: 1, size: 1, reach: 1 },
  { weapon: 1.6, ability: 1.5, size: 1.3, reach: 1.15 },
  { weapon: 2.2, ability: 2, size: 1.6, reach: 1.3 },
];

/** The step a health share asks for (0–2). The mode keeps the highest one a fighter has had in the match. */
export function fl2StepAt(share: number): 0 | 1 | 2 {
  const h = share - 1e-9;
  return h <= FL2_STEP_AT[1] ? 2 : h <= FL2_STEP_AT[0] ? 1 : 0;
}

/** A change of form takes this long on the picture (ms, from the view's `formMs`), its overshoot included. */
export const FL2_FORM_MS = 220;

/* ------------------------------------------------------------------ fewer, heavier blows */

/** The attack rate × this (half as many swings and shots). */
export const FL2_ATTACK_K = 0.5;
/** A weapon's hit × this, an ability's × that, then every damage × the last. */
export const FL2_WEAPON_DAMAGE_K = 2;
export const FL2_ABILITY_DAMAGE_K = 1.5;
export const FL2_DAMAGE_K = 0.75;
/** A blade's, a head's, a fist's and a beam's width × this (`sizeK` of a fighter is this × its step's `size`). */
export const FL2_WIDTH_K = 1.3;
/** A shot's radius × this (`shotK` of a fighter is this × its step's `size`). */
export const FL2_SHOT_K = 1.6;
/** The time of a hard control (a freeze, a choke, a trap) × this. */
export const FL2_CONTROL_K = 0.6;

/** The health a side's last fighter keeps when the blow that would fell it would leave no side standing: min(what it had, this). */
export const FL2_LAST_HP = 1;

/* ------------------------------------------------------------------ the timing */

/** The fighters launch this long after a match starts, with no versus card, no count and no word (classic: FL_INTRO_MS, 1500). */
export const FL2_LAUNCH_MS = 500;
/** After the last blow no shot in the air is waited for (classic: FL_KO_GRACE_MS, 250): the verdict comes in the blow's step, so every time of the finish counts from it. */
export const FL2_KO_GRACE_MS = 0;
/** Between two games of a series: the next one starts this long after the last blow, with no card (classic: 800 ms of finale and the card's `flCard`). */
export const FL2_INTERLUDE_MS = 700;
/**
 * The verdict's hold, on the screen's and the export's clock from the last blow (classic: FL_WIN_HOLD_SEC, 3 s, after the slow
 * finale). The export adds END_STOP_DELAY_MS, so a clip ends 2.0 s after the last blow.
 */
export const FL2_WIN_HOLD_MS = 1500;

/* ------------------------------------------------------------------ how a blow reads (the picture's and the sound's thresholds) */

/** The share of the victim's full health from which a blow (`FlBlow.share` of the view's blows ring: all one step took from it) is medium and heavy (under the first: light). */
export const FL2_MEDIUM = 0.08;
export const FL2_HEAVY = 0.12;
/** The stop of a medium, a heavy and the last blow (`FlBlow.ko` 2) (real ms); no two stops start within the gap, but the last blow's always does. */
export const FL2_STOP_MS = { medium: 50, heavy: 100, last: 200, gap: 250 } as const;

/* ------------------------------------------------------------------ balance */

/**
 * Each fighter's own damage factor under these rules, by roster id (classic fights never read it). Empty until the balance
 * is tuned on the finished rules; a fighter without a row – Gerald, a fighter somebody made – plays at 1.
 */
export const FL2_DAMAGE: Readonly<Record<string, number>> = Object.freeze({});

export function flRules2Damage(id: string): number {
  return Object.prototype.hasOwnProperty.call(FL2_DAMAGE, id) ? FL2_DAMAGE[id] : 1;
}
