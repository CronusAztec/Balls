/**
 * --- heavy-rules --- Fight League's second set of rules ("heavy", `flRules`, link key `flRu`): every number of it, in one place.
 * Fewer and heavier blows, and a hurt fighter's weapon grows, so the one behind can still turn the fight. Pure data and pure
 * functions: no random number, no clock, no import of the mode (fightLeague.ts imports this file).
 *
 * Nothing here is read under the classic rules: a fight without `rules: "heavy"` plays every step it played before the
 * setting, and every factor on its view (`reachK`, `sizeK`, `shotK` of FlFighter) stays 1.
 *
 * In use: the weapon's growth (setForm() and growWeapon() in fightLeague.ts), the blows (hit(), the spawn's attack rate, controlSec()),
 * the timing and the balance (`flRules2Damage()` and `flRules2PairK()` at the spawn).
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
/** Between two matches of a show there is no card (classic: 800 ms of finale and the card's `flCard`): the next game of a series starts this long after the last blow. */
export const FL2_INTERLUDE_MS = 700;
/** A bracket's next bout and a boss run's next challenger come this much later still: the fallen one has gone into the ground by then, and the boss heals in the first part of it. */
export const FL2_NEXT_MS = 600;
export const FL2_HEAL_MS = 360;
/**
 * The verdict's hold, on the screen's and the export's clock from the last blow (classic: FL_WIN_HOLD_SEC, 3 s, after the slow
 * finale). The export adds END_STOP_DELAY_MS, so a clip ends 2.0 s after the last blow.
 */
export const FL2_WIN_HOLD_MS = 1500;

/**
 * How long a fight of a show lasts, in seconds a point of health, for the panel's estimate: two fighters against each other, and one
 * match of a boss run. Measured on brackets of 8 to 64 and boss runs of 5 to 40, 20 to 280 health. A boss falls to about its ninth
 * challenger, so a longer run is no longer.
 */
export const FL2_FIGHT_SEC = { pair: 0.115, boss: 0.055 } as const;
export const FL2_BOSS_BOUTS = 9;

/* ------------------------------------------------------------------ how a blow reads (the picture's and the sound's thresholds) */

/** The share of the victim's full health from which a blow (`FlBlow.share` of the view's blows ring: all one step took from it) is medium and heavy (under the first: light). */
export const FL2_MEDIUM = 0.08;
export const FL2_HEAVY = 0.12;
/** The stop of a medium, a heavy and the last blow (`FlBlow.ko` 2) (real ms); no two stops start within the gap, but the last blow's always does. */
export const FL2_STOP_MS = { medium: 50, heavy: 100, last: 200, gap: 250 } as const;

/* ------------------------------------------------------------------ balance */

/**
 * Each fighter's own damage factor under these rules, by roster id, a division at a time (classic fights never read it). Fitted on
 * the finished rules by round robins within the division (140 health, ball size 12, the square and the circle), on other seeds
 * than tests/fightLeagueBalanceHeavy.test.ts judges. A fighter without a row – Gerald, a fighter somebody made – plays at 1.
 */
export const FL2_DAMAGE: Readonly<Record<string, number>> = Object.freeze({
  // Comics A
  thor: 0.684, loki: 1.076, spiderman: 1.895, ironman: 1.336, captainamerica: 0.884, hulk: 1.033, venom: 1.15, thanos: 1.076, deadpool: 1, wolverine: 0.47,
  // Comics B
  superman: 1.233, batman: 1.044, joker: 1.222, wonderwoman: 0.798, flash: 1.05, aquaman: 0.756, harleyquinn: 0.696, darkseid: 1.443,
  // Platformers
  mario: 0.867, link: 0.643, samus: 1.318, captainfalcon: 1.022, littlemac: 0.884, sonic: 0.884, kirby: 0.767, donkeykong: 1.026, bowser: 1.094, shadow: 1.977,
  // MOBA
  yuumi: 1.055, katarina: 1.096, garen: 0.744, jinx: 1.054, ahri: 1.002, lux: 1.365, yasuo: 0.834, leesin: 0.923,
  // Fighting games
  ryu: 0.934, ken: 1.359, chunli: 0.741, scorpion: 0.779, subzero: 1.792, akuma: 0.89, liukang: 0.836, raiden: 1.093, kazuya: 0.911,
  // Game legends
  masterchief: 1.319, doomslayer: 1.075, kratos: 0.663, zeus: 1.386, laracroft: 1.356, cloud: 0.651, sephiroth: 0.735, arthurmorgan: 1.496, pacman: 0.712,
  // Shonen anime
  goku: 0.88, vegeta: 0.915, naruto: 0.906, sasuke: 0.718, luffy: 0.923, saitama: 1.39, zoro: 0.813, itachi: 1.556, frieza: 1.271,
  // Space saga
  luke: 0.97, vader: 1.08, yoda: 1.222, maul: 0.718, obiwan: 0.847, kyloren: 0.925, palpatine: 1.031, mandalorian: 1.345,
  // Fantasy
  harrypotter: 1.487, voldemort: 1.378, gandalf: 0.817, legolas: 1.052, hermione: 1.648, dumbledore: 0.881, aragorn: 0.878, sauron: 0.509, geralt: 0.951,
  // Movie monsters
  godzilla: 0.989, kingkong: 1.162, alien: 0.803, predator: 1.177, trex: 1.17, jaws: 0.787,
  // Action movies
  johnwick: 1.144, neo: 0.753, terminator: 0.966, robocop: 1.458, indianajones: 0.83, jamesbond: 1.218, rambo: 1.109, jacksparrow: 0.81,
  // TV
  homelander: 0.902, omniman: 1.103, aang: 0.808, zuko: 0.936, jonsnow: 0.903, nightking: 1.141, walterwhite: 1.08, eleven: 1.262, daenerys: 0.919,
  // Pocket monsters
  pikachu: 1.114, charizard: 0.75, mewtwo: 1.183, lucario: 0.962, greninja: 1.133, gengar: 0.769, snorlax: 1.208,
  // Modern anime
  gojo: 1.784, sukuna: 0.948, tanjiro: 0.834, nezuko: 0.906, levi: 0.773, eren: 0.706, deku: 1.337, bakugo: 1.05,
  // Sandbox & online games
  steve: 0.675, creeper: 0.878, enderman: 1.127, jonesy: 1.506, peely: 1.107, noob: 0.739, crewmate: 1.348,
  // Horror movies
  freddy: 1.291, jason: 0.82, michaelmyers: 0.676, ghostface: 0.806, pennywise: 1.687, chucky: 0.99, leatherface: 1.029,
  // Animated movies
  buzz: 2.255, woody: 0.545, shrek: 0.899, pussinboots: 0.714, toothless: 0.984, elsa: 1.476, mrincredible: 0.841,
  // Cartoons
  homer: 1.036, spongebob: 1.107, rick: 1.511, bugsbunny: 1.138, tom: 0.683, jerry: 0.702, popeye: 1.04,
});

export function flRules2Damage(id: string): number {
  return Object.prototype.hasOwnProperty.call(FL2_DAMAGE, id) ? FL2_DAMAGE[id] : 1;
}

/**
 * The famous rivals' own handicap at the duel's 140 health, by "id|id": in a duel of exactly these two the first one's damage is times k and the second
 * one's is divided by it, whichever slot either stands in. Tuned after the table above, both slot orders together. It is steep:
 * 0.03 can move a pair by ten points and more, and a match-up without a row is as even as its two fighters' factors make it.
 */
export const FL2_PAIRS: Readonly<Record<string, number>> = Object.freeze({
  "thor|loki": 0.984,
  "vader|luke": 0.978,
  "batman|joker": 0.978,
  "godzilla|kingkong": 1.017,
  "naruto|sasuke": 1.047,
  "cloud|sephiroth": 1.078,
  "superman|batman": 1.008,
  "spiderman|venom": 1.023,
  "goku|frieza": 1.064,
  "goku|vegeta": 1.136,
  "scorpion|subzero": 1.038,
  "zoro|luffy": 1.011,
  "maul|obiwan": 1.078,
  "kratos|zeus": 1.188,
  "mario|sonic": 0.891,
  "hulk|wolverine": 1.011,
  "mario|bowser": 1.086,
  "harrypotter|voldemort": 1.017,
  "alien|predator": 1.102,
  "pikachu|charizard": 0.895,
  "johnwick|neo": 0.996,
});

/**
 * The health a series is played at ("Best of 3", 70 a game). Fights there are so short that one blow more or less decides them,
 * so the rows above no longer hold: at 70 Batman won 99 of 100 series against Superman. A duel or a series at exactly this
 * health reads the table below; at any other health the rows above stand, and they were only measured at 140.
 */
export const FL2_SERIES_HP = 70;

/**
 * The same rivals at FL2_SERIES_HP: "id|id" and the damage factor of each of the two, again whichever slot either stands in. Two
 * numbers, as one of them alone leaves some pairs no even spot (Superman goes from 5 % to 75 % in one step of k). Fitted on series
 * of three (ball size 12, the square), both slot orders together, on other seeds than tests/fightLeagueBalanceHeavy.test.ts judges.
 */
export const FL2_SERIES_PAIRS: Readonly<Record<string, readonly [number, number]>> = Object.freeze({
  "thor|loki": [1.025, 0.976],
  "vader|luke": [1, 1],
  "batman|joker": [0.918, 1.089],
  "godzilla|kingkong": [0.7, 1],
  "naruto|sasuke": [1.075, 0.93],
  "cloud|sephiroth": [1.122, 0.891],
  "superman|batman": [0.95, 0.785],
  "hulk|ironman": [1.28, 0.65],
  "spiderman|venom": [0.94, 1.064],
  "goku|frieza": [0.84, 1.19],
  "goku|vegeta": [1.13, 0.885],
  "scorpion|subzero": [1.225, 0.816],
  "zoro|luffy": [0.967, 1.034],
  "maul|obiwan": [0.975, 1.026],
  "kratos|zeus": [1.04, 0.671],
  "mario|sonic": [0.787, 1.271],
  "hulk|wolverine": [0.951, 1.052],
  "mario|bowser": [1.3, 0.769],
  "harrypotter|voldemort": [0.75, 0.785],
  "alien|predator": [1.235, 0.81],
  "pikachu|charizard": [0.757, 1.321],
  "johnwick|neo": [1.18, 0.847],
});

/** `id`'s damage factor in a duel against `foe` at `hp` health: its pair's row (k for the first one, 1 / k for the second one; at FL2_SERIES_HP its own number), 1 without a row. */
export function flRules2PairK(id: string, foe: string, hp = 0): number {
  const first = `${id}|${foe}`;
  const second = `${foe}|${id}`;
  if (hp === FL2_SERIES_HP) {
    if (Object.prototype.hasOwnProperty.call(FL2_SERIES_PAIRS, first)) return FL2_SERIES_PAIRS[first][0];
    if (Object.prototype.hasOwnProperty.call(FL2_SERIES_PAIRS, second)) return FL2_SERIES_PAIRS[second][1];
  }
  if (Object.prototype.hasOwnProperty.call(FL2_PAIRS, first)) return FL2_PAIRS[first];
  return Object.prototype.hasOwnProperty.call(FL2_PAIRS, second) ? 1 / FL2_PAIRS[second] : 1;
}
