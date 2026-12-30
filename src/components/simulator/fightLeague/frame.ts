import type { FightLeagueView, FlFighter } from "@/lib/physics/modes/fightLeague";
import type { FlShape } from "@/lib/physics/modes/fightLeagueRoster";
import { FL_MAX_SLOTS } from "@/lib/physics/modes/fightLeagueFx";
import type { FlHouseInk } from "./houseColour"; // --- heavy-rules ---
import { FL_DEFAULT_STAGE, arenaLook, stagePalette, type FlArenaLook, type FlStagePalette } from "./palette";
import { GlowSprites } from "./sprites";
import { FlTextCache } from "./text";

/**
 * --- fl-overhaul --- (Stage 3) What every module of Fight League's renderer shares within a frame: the labels and options
 * the page hands in, the view and its clocks (the simulation's and the effects' – warped by the KO finale), the scales
 * (device px per CSS px and per world px), the stage's palette and the arena's look, the text and glow caches, and where each
 * fighter is drawn this frame (an impact frame holds it, the finale's drift moves it, the winner bobs).
 */

export interface FightLeagueLabels {
  /** The intro card's "VS". */
  vs: string;
  /** Flashed when the fighters launch. */
  fight: string;
  /** The callout over a knocked-out fighter and the KO flash. */
  ko: string;
  doubleKo: string;
  /** "[name] wins!" (a fighter) and "[names] win!" (a 2v2 team). */
  wins: (name: string) => string;
  winTeam: (names: string) => string;
  draw: string;
  /** The time cap decided it. */
  time: string;
  /** Under the banner: the winner's HP left and hits landed. */
  winSub: (hp: number, hits: number) => string;
  /** The stat lines' words: speed, damage, attack speed, cast speed. */
  speed: string;
  damage: string;
  attack: string;
  cast: string;
  /** The meter is full (waiting for a target). */
  ready: string;
  /** --- fl-overhaul --- The time cap with two sides standing: sudden death in a shrinking arena. */
  sudden: string;
  // --- fl-overhaul --- (Stage 3) the banners, the callouts and the plates
  firstBlood: string;
  perfect: string;
  clutch: string;
  blocked: string;
  dodge: string;
  immune: string;
  interrupted: string;
  clash: string;
  /** --- fl-heavy --- (Stop The World) The callout over a critical blow (a hit of FL_CRIT_FRAC of the foe's maximum HP or more). */
  critical: string;
  /** "[n] HITS" (a combo). */
  combo: (n: number) => string;
  /** The bottom plate during sudden death. */
  suddenDeath: string;
  /** The bottom plate during the fight. */
  whoWins: string;
  /** The bottom plate after the verdict: "[name] WINS". */
  winsPlate: (name: string) => string;
  /** A division's and a role's display names (the VS card's chips). */
  division: (id: string) => string;
  role: (id: string) => string;
  /** The small permanent badge at the bottom of the square: "Fan-made parody. Not affiliated." (legal audit). */
  fanMade: string;
  /** --- fl-overhaul --- (Stage 5) the story's and the shows' words (absent: the English defaults, `DEFAULT_FL_SHOW_LABELS`). */
  shows?: FlShowLabels;
  /** --- fl-noir --- The noir stats block's state tags (absent: the English defaults, `DEFAULT_FL_STATE_LABELS` of noir.ts). */
  states?: FlStateLabels;
  /** --- plate-redesign --- The house look's own words (absent: the English defaults, `DEFAULT_FL_HOUSE_LABELS` of house.ts). */
  house?: FlHouseLabels;
}

/** --- plate-redesign --- The words of Fight League's chrome in the house look (house.ts). */
export interface FlHouseLabels {
  /** The label over the two fighters' health in the head block. */
  health: string;
  /** The label over the count of fighters still standing (three fighters and more, or teams). */
  standing: string;
  /** The block's row of damage dealt. */
  damage: string;
  // --- heavy-rules --- the head of the overhauled look. These are templates as the message has them, the names' places still in
  // brackets ("[a] or [b]?"): the head sets a colour square before each name, so the painter splits them.
  /** The question of two, three and four sides: [a], [b], [c], [d]. */
  hook2: string;
  hook3: string;
  hook4: string;
  /** The question of a bracket (no name) and of a boss run ([a] the boss). */
  hookBracket: string;
  hookBoss: string;
  /** A boss run's verdict: [a] the boss, [n] how many it beat (a language may leave [a] out). */
  bossWins: string;
  /** The labels over the number at the right: the winner's health at the end, a series' games won. */
  healthLeft: string;
  won: string;
}

/** --- fl-noir --- The state tags of the noir stage's stats block ("[NORMAL] | [KNOCKBACK]"). */
export interface FlStateLabels {
  normal: string;
  knockback: string;
  stunned: string;
  casting: string;
  shielded: string;
  slowed: string;
  buffed: string;
  dead: string;
}

/** --- fl-overhaul --- (Stage 5) The story's tags, the shows' banners and cards, the win chance's words. */
export interface FlShowLabels {
  upset: string;
  comeback: string;
  /** "[ability] finish!" */
  finish: (ability: string) => string;
  /** "GAME [n]" */
  game: (n: number) => string;
  seriesPoint: string;
  /** "[name] wins the series [a]–[b]!" */
  seriesWin: (name: string, a: number, b: number) => string;
  rematch: string;
  /** A bracket's round: the round of 16 (and earlier rounds), the quarter-final, the semi-final, the final. */
  round: (code: "r16" | "qf" | "sf" | "final") => string;
  champion: string;
  /** "THE BOSS FALLS – [name]" */
  bossFalls: (name: string) => string;
  /** "BOSS SURVIVES [n]/[total]" */
  bossSurvives: (n: number, total: number) => string;
  /** "WAVE [n]/[m]" */
  wave: (n: number, m: number) => string;
  phase2: string;
  challenger: string;
  underdog: string;
  buffed: string;
  nerfed: string;
  /** "win chance (simulated)" and its estimate mark ("est."). */
  winChance: string;
  est: string;
  decider: string;
  /** The champion's path: "beat [names]". */
  beat: (names: string) => string;
}

/** --- fl-overhaul --- (Stage 5) The English defaults of the shows' words (the page hands in its translations). */
export const DEFAULT_FL_SHOW_LABELS: FlShowLabels = {
  upset: "Upset.",
  comeback: "Comeback.",
  finish: (ability) => `${ability} finish.`,
  game: (n) => `Game ${n}`,
  seriesPoint: "Series point",
  seriesWin: (name, a, b) => `${name} wins the series ${a}–${b}.`,
  rematch: "Rematch.",
  round: (code) => (code === "final" ? "Final" : code === "sf" ? "Semi-final" : code === "qf" ? "Quarter-final" : "Round of 16"),
  champion: "Champion",
  bossFalls: (name) => `The boss falls to ${name}`,
  bossSurvives: (n, total) => `Boss survives ${n}/${total}`,
  wave: (n, m) => `Wave ${n}/${m}`,
  phase2: "Phase 2",
  challenger: "Challenger",
  underdog: "Underdog",
  buffed: "Buffed",
  nerfed: "Nerfed",
  winChance: "win chance (simulated)",
  est: "est.",
  decider: "Decider",
  beat: (names) => `beat ${names}`,
};

export interface FightLeagueRenderOptions {
  /** Device pixels per CSS pixel: the sprites are rasterised at it. */
  dpr: number;
  /** The HP number inside the balls (off while ball faces cover them). */
  numbers: boolean;
  /** 2v2: the two teams' colours (the Teams roster's), drawn as a ring around their fighters; null: the built-in pair. */
  teamColors: readonly string[] | null;
  /** The teams layer draws the winner banner (2v2 with a roster): this layer leaves it out. */
  teamBanner: boolean;
  labels: FightLeagueLabels;
  // --- fl-overhaul --- (Stage 3)
  /** "full" (every recording and the fast export) or "lite" (the page only, while not recording: fewer embers and ghosts). */
  quality?: "full" | "lite";
  /** prefers-reduced-motion (the shake at its default strength is cut to 30 %). */
  reducedMotion?: boolean;
  /** The camera's own Screen Shake is on (the mode's shake stands down). */
  cameraShake?: boolean;
  /** The hit shapes (flDbg=1 in the URL; no panel control). */
  debug?: boolean;
  /**
   * --- fl-heavy --- Real ms since the page's camera began the lethal blow's hit stop (`FightLeagueLayer.cameraCue()`'s
   * `lethal` cue; Infinity: none yet): the noir ink flip lasts FL_KO_FLIP_MS of it. Undefined (no page camera, no dip): the
   * flip is timed on the simulation's clock.
   */
  koStopMs?: number;
  /**
   * --- fl-heavy --- Real ms since the page's camera began the newest heavy hit's stop (any `FightLeagueLayer.cameraCue()`;
   * Infinity: none yet): the white wash (FL_HEAVY_WASH_REAL_MS) and the victim's capped white flash (FL_HEAVY_FLASH_CAP_MS) run
   * on it, since the simulation's and the effects' clocks all but stand still through the dip. Undefined (no page camera, no
   * dip): they run on the effects' and the simulation's clocks.
   */
  heavyStopMs?: number;
}

/** Per-frame shared state (one per layer; its arrays are reused every frame). */
export class FlFrame {
  view: FightLeagueView | null = null;
  o: FightLeagueRenderOptions | null = null;
  /** The simulation clock and the effects' clock (the finale's warp). */
  now = 0;
  fxNow = 0;
  /** Device px per CSS px, and per world px (dpr × the display scale of the field). */
  dpr = 1;
  px = 1;
  pal: FlStagePalette = stagePalette(FL_DEFAULT_STAGE);
  look: FlArenaLook = arenaLook(stagePalette(FL_DEFAULT_STAGE), "clean", null);
  /** The arena unit (world px): 6.5 % of the field's side – the effects' size. */
  unit = 6;
  readonly text = new FlTextCache();
  readonly glow = new GlowSprites();
  /** Where each fighter is drawn (world px) and how far its impact hold has caught up (1: where it is). */
  readonly dx = new Float64Array(FL_MAX_SLOTS);
  readonly dy = new Float64Array(FL_MAX_SLOTS);
  /** Each fighter's impact: its age (ms; Infinity none), heavy or not, where it was held. */
  readonly impactAge = new Float64Array(FL_MAX_SLOTS).fill(Infinity);
  readonly impactHeavy = new Uint8Array(FL_MAX_SLOTS);
  readonly heldX = new Float64Array(FL_MAX_SLOTS);
  readonly heldY = new Float64Array(FL_MAX_SLOTS);
  /**
   * --- fl-noir --- The noir stage draws the field smaller than the mode's display mapping (a render-only scale about the
   * field's display centre, moved to the noir arena's place; 1 elsewhere): the world's px per display px shrink by it.
   */
  noirK = 1;
  noirDx = 0;
  noirDy = 0;
  /** The finale's push-in and --- fl-heavy --- the heavy hit's zoom punch: the scale around (zoomX, zoomY) (1: none). */
  zoomK = 1;
  zoomX = 0;
  zoomY = 0;
  lite = false;
  /**
   * --- fl-heavy --- (Stop The World) The noir ink flip: for FL_KO_FLIP_MS real ms after the lethal blow the arena fills white, the
   * rim and every disc ink, the HP digits white (noir only, never under reduced motion or with Impact Frames off).
   */
  flip = false;
  /**
   * --- fl-heavy --- The real ms since the camera's cue of the newest heavy hit (`o.heavyStopMs` when the page's camera cued it:
   * Impact Frames on, no reduced motion; NaN otherwise, when the effects' clock is real time), that hit's time (`heavyT`, NaN:
   * none), the newest heavy hit's time on each slot (`heavyHitT`, −Infinity: none; its victim's white flash is capped) and the
   * lethal blow whose noir ink flip ran (`koFlipT`, NaN: none; the KO flash stands down after it).
   */
  heavyStopMs = NaN;
  heavyT = NaN;
  readonly heavyHitT = new Float64Array(FL_MAX_SLOTS).fill(-Infinity);
  koFlipT = NaN;
  /**
   * --- fl-heavy --- The noir opener's clock: ms since the match's intro started (fr.now − (introMs − FL_INTRO_MS)) while the
   * noir stage is in its intro; Infinity on the other stages and once the intro is over.
   */
  openerAge = Infinity;
  // --- heavy-rules --- What the painters of the house look (houseBodies.ts, houseWeapons.ts, houseColour.ts, houseFx.ts,
  // houseProjectiles.ts, houseFinish.ts) share beside the above. The rules are the view's (`view.rules`), never the look's.
  /** The frame is in the house look (the theme "plate": `houseFrame()` is open): the house painters draw the fight, on any stage. */
  house = false;
  /** Reduced motion (`o.reducedMotion`): nothing moves for show – chips and wedges stand still, the weapon grows in one step. */
  still = false;
  /** Ms since the match in play began (`now` − its `matchStartMs`): the first frame is 0, a later match of a show starts over. */
  openMs = 0;
  /**
   * Ms since the last blow of a decided match, −1 before the verdict: the finish's clock. After a knock-out whose hit stop the
   * page's camera ran (`o.koStopMs`) it is real time, so the stop never stretches the finish; by the clock, under reduced motion,
   * with Impact frames off or without a page camera it is `view.timeMs` − `view.finishMs`. It never goes back within a match. Under the
   * classic rules the verdict waits FL_KO_GRACE_MS after the blow, so the first value there may be over 0.
   */
  endMs = -1;
  /** Each slot's two colours in the house look, filled once a match (houseColour.ts `fillHouseInks()`). */
  readonly inks: readonly FlHouseInk[] = Array.from({ length: FL_MAX_SLOTS }, () => ({ main: "#ffffff", second: "#ffffff" }));
  /** What houseFinish.ts `pose()` writes for the other house painters: how far a slot's colours have gone to the look's grey (0–1) and the angle its weapons are drawn at (radians; NaN: the rules' own). */
  readonly grey = new Float64Array(FL_MAX_SLOTS);
  readonly pose = new Float64Array(FL_MAX_SLOTS).fill(NaN);
  /**
   * Draws a projectile-shaped sprite (`shape` of radius `pr` in `color`, the owner `f`'s palette) at (x, y) along `angle`
   * – the projectiles' painter, handed to the weapons' (orbiting cards, a bomb in the hand, a portrait's shot).
   */
  shot: (ctx: CanvasRenderingContext2D, shape: FlShape, pr: number, color: string, f: FlFighter, x: number, y: number, angle: number, alpha: number) => void = () => {};

  /** Where `f` is drawn this frame. */
  x(f: FlFighter): number {
    return this.dx[f.slot] ?? f.x;
  }
  y(f: FlFighter): number {
    return this.dy[f.slot] ?? f.y;
  }
}

/**
 * --- plate-redesign --- A fighter's short name as the canvas writes it: the roster's own spelling (its `short`, else its
 * name), never in capitals (`flShortName()` keeps the upper case the finder and the reports read).
 */
export function flDrawnName(row: { name: string; short?: string }): string {
  return row.short ?? row.name;
}
