import {
  EV_CAST,
  EV_HEAVY,
  EV_HIT,
  EV_IMPACT,
  EV_KO,
  EV_SHOCK,
  EV_SLAM,
  FB_CLUTCH,
  FB_PERFECT,
  FL_BANNER_CAP,
  FL_EVENT_CAP,
  FL_INTRO_MS,
  type FightLeagueView,
  type FlField, // --- heavy-rules ---
  type FlFighter,
} from "@/lib/physics/modes/fightLeague";
import {
  FL_HEAVY_ZOOM_MS,
  FL_HITSTOP_FACTOR,
  FL_HITSTOP_KO_MS,
  FL_HITSTOP_MS,
  FL_KO_FLIP_MS,
  FL_MAX_SLOTS,
  FL_OPENER_MS,
  FL_SHAKES,
  flEffectNow,
  flHeavyZoom,
  flImpactBlend,
  flHudLayout,
  flShakeAt,
  flShakeStrength,
  flNameColor,
  type FlHudLayout,
  type FlRect, // --- fl-card-badge ---
} from "@/lib/physics/modes/fightLeagueFx";
import { FL_DIVISION_LABELS, type FlDivision } from "@/lib/physics/modes/fightLeagueRoster";
import type { Ball } from "@/lib/physics/types";
import type { RecordingCrop } from "@/lib/recording/recorder";
import { FlBodiesPainter } from "./fightLeague/bodies";
import { FlCardsPainter } from "./fightLeague/cards";
import { drawDebug } from "./fightLeague/debug";
import { FlFrame, type FightLeagueLabels, type FightLeagueRenderOptions } from "./fightLeague/frame";
import { BADGE_HEIGHT, BADGE_INSET } from "@/lib/watermark/layout"; // --- legal-audit --- the fan-made badge sits in the watermark strip
import { FlFxPainter } from "./fightLeague/fx";
import { FlHudPainter } from "./fightLeague/hud";
import { DEFAULT_FL_STATE_LABELS, FL_NOIR_ARENA_FRAC, FL_NOIR_ARENA_TOP, FlNoirHudPainter } from "./fightLeague/noir"; // --- fl-noir ---
import { FL_ARENA_FRAC } from "@/lib/physics/modes/fightLeague";
import { INK, arenaLook, matchDivision, rimWidth, stagePalette } from "./fightLeague/palette";
import { drawPlates } from "./fightLeague/plates";
import { FlProjectilesPainter } from "./fightLeague/projectiles";
import { FlStagePainter } from "./fightLeague/stage";
import { TWO_PI } from "./fightLeague/sprites";
import { flFontsReady } from "./fightLeague/text";
import { FlWeaponsPainter } from "./fightLeague/weapons";
// --- fl-overhaul --- (Stage 5) the shows' overlays (series, brackets, boss rushes), the win chance and the story's words
import { FlShowsPainter } from "./fightLeague/shows";
import { DEFAULT_FL_SHOW_LABELS } from "./fightLeague/frame";
import { FB_DOUBLE_KO, FB_DRAW, FB_WIN, PK_BOMB, flWinnerShownMs } from "@/lib/physics/modes/fightLeague"; // (--- fl-overhaul --- Stage 7: PK_BOMB)
// --- plate-redesign --- the chrome of the house look (fightLeague/house.ts): the places, the health bars, the head block's words
import { handCounter, handHook, handHookParts, handVerdict, keepHeadColumn, type HeadHookPart } from "@/lib/recording/headBlock";
import { DEFAULT_FL_HOUSE_LABELS, FL_HOUSE_STAGE, FL_HOUSE_STAGE_FAN, FL_HOUSE_STAGE_FAN_Y, FL_HOUSE_TALL, FlHouseHudPainter, flHouseBeaten, flHouseBout, flHouseClock, flHouseCounter, flHouseHealthLeft, flHouseHook, flHouseLayout, flHouseMatchup, flHouseName, flHouseSide, flHouseWinner, type FlHouseLayout } from "./fightLeague/house";
import { textFont } from "./clipType";
import { houseFrame } from "./ringHouseRenderer";
// --- heavy-rules --- the house look's own painters of the fight (each file's head is its contract)
import { HouseBodies } from "./fightLeague/houseBodies";
import { fillHouseInks } from "./fightLeague/houseColour";
import { drawFlHouseClear, flHouseThings, flHouseVerdictIn, HouseFinish } from "./fightLeague/houseFinish";
import { HouseFx } from "./fightLeague/houseFx";
import { HouseProjectiles } from "./fightLeague/houseProjectiles";
import { HouseWeapons } from "./fightLeague/houseWeapons";
import { FL_BLOW_CAP } from "@/lib/physics/modes/fightLeague";
import { FL2_HEAVY, FL2_MEDIUM, FL2_STOP_MS } from "@/lib/physics/modes/fightLeagueRules2";
import { flRoundShort } from "@/lib/physics/modes/fightLeagueShow";

/**
 * Canvas drawing of Fight League (feature fight-league, see lib/physics/modes/fightLeague.ts) – --- fl-overhaul --- (Stage 3)
 * the facade of the renderer in components/simulator/fightLeague/ (palette, text, stage, bodies, weapons, projectiles, fx,
 * hud, cards, plates, debug). Created once with the canvas loop:
 *
 * - `drawBackdrop()` (screen space, right after the background and the theme painter): the stage – --- fl-noir --- noir by
 *   default (pitch black), lilac, night, or nothing on the theme stage;
 * - `applyWorld()` (after the camera): the mode's own screen shake and the display scale of the field (the physics field
 *   keeps its size and place – the replays hold – and is drawn at FL_ARENA_FRAC under the names band of FL_ARENA_TOP);
 * - `drawStage()` (inside the world transform, under everything): the pre-rendered arena plate, the slow-time veil, the
 *   decals, the rim flashes;
 * - `drawBodies()` (in place of the balls, clipped to the arena; the KO finale's push-in): the telegraph previews, fire
 *   rings, strikes, beams, minions, walls, the knockback ribbons, every fighter's weapons, bodies and statuses, shields,
 *   projectiles, the KO ghosts and the finale's speed lines and spotlight – then over the rim the HP bars and numbers, the
 *   name tags, the event ring's effects and callouts (and the hit shapes with flDbg=1);
 * - `drawOverlay()` (screen space, after the HUD, part of the recording): the names band, the timer and the lead bar, the
 *   ability boxes, the VS card, the super flash, the centre banners, the KO flash and the verdict's card (--- fl-noir --- on
 *   the noir stage the reel layout instead: the weapon icons and the pixel title above the arena, the stats block below it,
 *   no VS card – fightLeague/noir.ts);
 * - `paintExportBackdrop()` (the recorder's background hook): the stage in the export's letterbox bars and the 9:16 plates.
 *
 * Every pixel is a function of the view, its simulation clock and the options: the effects run on the effects' clock (the
 * finale's warp), randomness only through the analytic hash, no wall clock.
 *
 * --- fl-heavy --- (Stop The World) The heavy hits (EV_HEAVY) and lead turns (EV_TURN) the mode pushes: `cameraCue()` hands
 * the page the hit stop (a wall-clock dip of the page camera, 90 ms, 150 on the lethal blow: the engine's clock never
 * freezes); `begin()` finds the newest heavy hit for the zoom punch about its impact point (`flHeavyZoom()`, with the
 * finale's push-in never past 1.2), the noir ink flip (`fr.flip`, FL_KO_FLIP_MS real ms after a lethal blow on the page's
 * clock, `o.koStopMs`) and the heavy hit's real clock (`fr.heavyStopMs` from `o.heavyStopMs`: the wash, the victim's capped
 * flash); `drawStage()` paints the flip (the arena white, the rim ink); `drawBodies()` adds the ARMED ring, the white wash and
 * the hit particles under the HP numbers; the noir opener offsets where the discs are drawn for their first FL_OPENER_MS
 * (sliding in from outside the arena). The effects themselves are fx.ts's, the discs' swell, heartbeat and squash
 * bodies.ts's. data-fl-hitstops counts the cues.
 */

export type { FightLeagueLabels, FightLeagueRenderOptions };
export { flNameColor };

const cap = (s: string) => (s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s);

export const DEFAULT_FIGHT_LEAGUE_LABELS: FightLeagueLabels = {
  vs: "vs",
  fight: "Fight.",
  ko: "Out.",
  doubleKo: "Both out.",
  wins: (name) => `${name} wins.`,
  winTeam: (names) => `${names} win.`,
  draw: "Draw.",
  time: "Time.",
  winSub: (hp, hits) => `Health left: ${hp} · Hits: ${hits}`,
  speed: "Speed",
  damage: "Damage",
  attack: "Attack",
  cast: "Cast",
  ready: "Ready",
  sudden: "Sudden death.",
  // --- fl-overhaul --- (Stage 3)
  firstBlood: "First hit.",
  perfect: "Perfect.",
  clutch: "Close call.",
  blocked: "Block",
  dodge: "Dodge.",
  immune: "Immune",
  interrupted: "Interrupted.",
  clash: "Clash.",
  critical: "Critical.", // --- fl-heavy ---
  combo: (n) => `${n} hits`,
  suddenDeath: "Sudden death",
  whoWins: "Who wins?",
  winsPlate: (name) => `${name} wins`,
  division: (id) => FL_DIVISION_LABELS[id as FlDivision] ?? id,
  role: (id) => cap(id),
  fanMade: "Fan-made parody. Not affiliated.",
  shows: DEFAULT_FL_SHOW_LABELS, // --- fl-overhaul --- (Stage 5)
  states: DEFAULT_FL_STATE_LABELS, // --- fl-noir ---
};

/** The arena unit's share of the field (the effects' size), as the mode uses it. */
const UNIT_FRAC = 0.065;
/** --- heavy-rules --- How far the fan-made line's letters reach over their baseline, in shares of its size. */
const FAN_TOP = 0.76;

/** --- heavy-rules --- A share at a threshold counts as reaching it (a sum of a step's hits carries rounding). */
const SHARE_EPS = 1e-9;

/** --- heavy-rules --- A knock-out this close to a lethal heavy hit (ms, two steps) is that hit's: the page's camera stopped on it. A burn's or a poison's has none. */
const BLOW_KO_MS = 34;

/**
 * --- fl-heavy --- (Stop The World) The camera's cue for a frame: the page camera's slow-motion dip
 * (`cam.dip(dipMs, factor, rampInMs)`) that is the heavy hit's hit stop – a freeze through the page's wall clock, never the
 * engine's: 90 real ms at factor 0.05, 150 ms on the lethal blow (`lethal`: the page starts the ink flip's real clock,
 * `FightLeagueRenderOptions.koStopMs`). `rampInMs` 0: the dip starts already slowed, so the frame after the cue feeds the
 * steps 0.05 × its length and holds the impact frame (measured in the page's loop: at 60 fps one or two fixed steps pass inside
 * the 90 ms and the 150 ms, at 30 fps none or one inside the 90 ms and one or two inside the 150 ms).
 */
export interface FlCameraCue {
  dipMs: number;
  factor: number;
  rampInMs: number;
  lethal: boolean;
}

/** --- fl-heavy --- easeInOutCubic on [0, 1] (the noir opener's slide: most of its motion ends on the arrival's squash). */
const easeInOutCubic = (u: number) => {
  const x = Math.max(0, Math.min(1, u));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

export class FightLeagueLayer {
  private readonly fr = new FlFrame();
  private readonly stagePainter = new FlStagePainter();
  private readonly bodies = new FlBodiesPainter();
  private readonly weapons = new FlWeaponsPainter();
  private readonly projectiles = new FlProjectilesPainter();
  private readonly fx = new FlFxPainter();
  private readonly hud = new FlHudPainter();
  /** --- fl-noir --- The noir stage's HUD (the reel layout). */
  private readonly noir = new FlNoirHudPainter();
  // --- plate-redesign --- the house look's bars, and whether the frame being drawn is in the look
  private readonly houseHud = new FlHouseHudPainter();
  private house = false;
  // --- heavy-rules --- the frame the look is laid out for, set by the page before a frame is drawn: `tall` (9:16: the head block has a
  // bar of its own over the world's square) or not (it has a strip there), and whether the clip asks its question (the setting
  // `clipHook`; without it the names stand on the head's quiet line), and whether it is a clip's (`clip`) or the stage's own, whose badge
  // keeps the picture's very corners. The places of the frame being drawn, the hook of the match in play
  tall = true;
  question = true;
  clip = false;
  private place: FlHouseLayout = FL_HOUSE_TALL;
  private readonly wordBox = { cx: 0, y: 0, px: 0, w: 0 };
  private hookParts: HeadHookPart[] = [];
  /** --- heavy-rules --- The quiet line over it, built when a match begins and when it is decided. */
  private boutKey = "";
  private boutLabels: FightLeagueLabels | null = null;
  private boutLine = "";
  private hookKey = "";
  private hookWords: unknown = null;
  /** The arena in the house look with its frame and its bars (screen px, the last frame's; w 0 in every other look): what the watermark's badge keeps off. */
  readonly houseBox: FlRect = { x: 0, y: 0, w: 0, h: 0 };
  // --- heavy-rules --- the look's painters of the fight, the match their colours were chosen for, and the frame's own places and
  // zoom, which `pose()` starts from every time
  private readonly houseBodies = new HouseBodies();
  private readonly houseWeapons = new HouseWeapons();
  private readonly houseShots = new HouseProjectiles(this.houseBodies);
  private readonly houseFx = new HouseFx(this.houseBodies);
  private readonly houseFinish = new HouseFinish(this.houseBodies);
  private inkGeneration = -1;
  private inkSerial = -1;
  private readonly baseX = new Float64Array(FL_MAX_SLOTS);
  private readonly baseY = new Float64Array(FL_MAX_SLOTS);
  private readonly baseZoom = { k: 1, x: 0, y: 0 };
  private readonly cards = new FlCardsPainter();
  /** --- fl-overhaul --- (Stage 5) The shows' overlays (the data attributes read what it drew). */
  readonly shows = new FlShowsPainter();
  private view: FightLeagueView | null = null;
  private labels: FightLeagueLabels = DEFAULT_FIGHT_LEAGUE_LABELS;
  private frameKey = "";
  private generation = -1;
  private readonly shakeOut = { x: 0, y: 0 };
  private shakeSerial = 0;
  private readonly facePool: Ball[] = [];
  private readonly faceList: Ball[] = [];
  /** What the last frame drew (the data attributes and the smoke test): names, ability boxes, the VS card, sprites in use. */
  namesDrawn = 0;
  boxesDrawn = 0;
  vsShown = false;
  bannerShown = false;
  /**
   * --- run-verdict --- (round four M3 review) The title of the end card this frame drew ("THOR WINS!", "DRAW!", a bracket's
   * "CHAMPION THOR"), "" without one: the page's run-status region says it after the run's length (Canvas.tsx getVerdict).
   */
  verdictTitle = "";
  fightersDrawn = 0;
  projectilesDrawn = 0;
  weaponsDrawn = 0;
  /** Where the ability boxes started last frame (screen y; Infinity without them): the bottom captions keep above it. */
  boxesTop = Infinity;
  /**
   * --- fl-card-badge --- (round two, B7b) What the watermark badge keeps off at the end (screen px, the last frame's): the end card
   * over the arena – the verdict's (the winner's, DRAW, DOUBLE KO) or a bracket's champion – (`card`, w 0 without one), where
   * the ability boxes or the noir stats block end (`boxesBottom`, Infinity without them: the strip under them is kept a badge's
   * height and inset tall, `flHudLayout()`) and the fan-made line in that strip (`fanLine`, w 0 when not drawn).
   */
  readonly card: FlRect = { x: 0, y: 0, w: 0, h: 0 };
  boxesBottom = Infinity;
  readonly fanLine: FlRect = { x: 0, y: 0, w: 0, h: 0 };
  /**
   * --- fl-overhaul --- (fl-overhaul fix) The last frame's boxes: their rows, and their ability names as drawn – the smallest
   * size (a share of the square's side), the narrowest horizontal squeeze and how many were ellipsised.
   */
  boxRows = 0;
  boxNameMin = 0;
  /** --- low-findings-2 --- The smallest size a fighter's name was drawn at in the names band last frame (a share of the square's side; 0: none). */
  bandNameMin = 0;
  boxNameSqueeze = 1;
  boxNamesCut = 0;
  // --- fl-overhaul --- (Stage 3)
  /** The moving average of drawBodies + drawOverlay (ms, measured by the page – `noteRenderMs()`). */
  renderMs = 0;
  /** Shakes seen this run, whether the plates were drawn in an export and whether the hit shapes are on. */
  shakes = 0;
  platesShown = false;
  debugOn = false;
  /** --- fl-heavy --- Hit stops (camera dips) cued this run (data-fl-hitstops), the event serial `cameraCue()` has read up to and its generation. */
  hitstops = 0;
  private heavySerial = 0;
  private cueGeneration = -1;
  // --- heavy-rules --- the blow serial `blowCue()` has read up to
  private stopBlow = 0;
  private readonly cue: FlCameraCue = { dipMs: FL_HITSTOP_MS, factor: FL_HITSTOP_FACTOR, rampInMs: 0, lethal: false };
  /** --- fl-heavy --- The newest lethal EV_HEAVY's time this frame (NaN: none, not noir, or Impact Frames off): the ink flip's event. */
  private lethalT = NaN;
  /** --- heavy-rules --- The newest lethal blow of the match in play that the page's camera stopped on (NaN: none, or no stop runs): the finish's real clock. */
  private lastBlowT = NaN;

  /** The body colour of a fighter ball (the ball faces). */
  readonly bodyColor = (ball: { id: number }): string => {
    const v = this.view;
    if (v) for (const f of v.fighters) if (f.ballId === ball.id) return f.row.body;
    return "#ffffff";
  };

  constructor() {
    this.fr.shot = this.projectiles.drawShape;
    void flFontsReady();
  }

  /** The banner kinds shown this run (data-fl-banners). */
  get bannersShown(): ReadonlySet<string> {
    return this.cards.shown;
  }
  /** The callouts shown this run (data-fl-callouts). */
  get callouts(): ReadonlySet<string> {
    return this.fx.callouts;
  }
  /** Telegraph previews drawn this run and knockback ribbons drawn (data-fl-telegraphs, data-fl-trails). */
  get telegraphs(): number {
    return this.fx.telegraphs;
  }
  get trails(): number {
    return this.bodies.trails;
  }
  /** --- fl-noir --- Hit particles spawned this run (data-fl-particles). */
  get particles(): number {
    return this.fx.particles.spawned;
  }
  /** --- fl-noir --- Whether the frame draws the noir stage (the reel layout). */
  get noirOn(): boolean {
    return this.fr.pal.noir;
  }
  /** --- fl-noir-names --- The noir block's ability rows last frame: 1 (beside the meters), 2 (a name over two lines), 0 (none). */
  get noirAbilityRows(): number {
    return this.fr.pal.noir ? this.noir.abilityRows : 0;
  }
  /** --- fl-heavy --- Whether the frame draws the noir ink flip (the lethal blow's FL_KO_FLIP_MS). */
  get flipOn(): boolean {
    return this.fr.flip;
  }

  /** The page's measure of a frame's drawBodies + drawOverlay (ms): a moving average (no clock in the renderer). */
  noteRenderMs(ms: number) {
    if (Number.isFinite(ms) && ms >= 0) this.renderMs = this.renderMs === 0 ? ms : 0.9 * this.renderMs + 0.1 * ms;
  }

  /**
   * --- fl-heavy --- (Stop The World) Once a frame after the physics steps (Canvas.tsx, beside the String Battle duel's cue):
   * the camera's hit stop for the heavy hits that appeared since the last call – the longest of the frame, FL_HITSTOP_KO_MS
   * for a lethal blow (aux 2) else FL_HITSTOP_MS, at FL_HITSTOP_FACTOR – or null when nothing new landed, under reduced
   * motion or with Impact Frames off (`view.settings.impact === false`). The serial it has read up to starts over with a new
   * generation and follows a rewind (like the particles' `seen`). Counted in `hitstops` (data-fl-hitstops). Never called by
   * the headless tests' engine loop: the engine's clock, fingerprints and replays never see the dip.
   *
   * --- heavy-rules --- Under the heavy rules a stop answers to the share of its health a fighter lost in one step (the view's blows
   * ring), in every look: `blowCue()`. `sinceMs`: real ms since the last cue; `slowMotion`: the page's switch. The classic
   * rules read neither.
   */
  cameraCue(view: FightLeagueView, reducedMotion: boolean, sinceMs = Infinity, slowMotion = true): FlCameraCue | null {
    if (view.generation !== this.cueGeneration) {
      this.cueGeneration = view.generation;
      this.heavySerial = 0;
      this.hitstops = 0;
      this.stopBlow = 0;
    }
    if (view.rules === "heavy") return this.blowCue(view, reducedMotion || !slowMotion || view.settings.impact === false, sinceMs);
    if (view.eventSerial < this.heavySerial) this.heavySerial = view.eventSerial;
    let dip = 0;
    for (let s = Math.max(this.heavySerial, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
      const e = view.events[s % FL_EVENT_CAP];
      if (e.kind !== EV_HEAVY) continue;
      dip = Math.max(dip, e.aux === 2 ? FL_HITSTOP_KO_MS : FL_HITSTOP_MS);
    }
    this.heavySerial = view.eventSerial;
    if (!(dip > 0) || reducedMotion || view.settings.impact === false) return null;
    this.hitstops++;
    this.cue.dipMs = dip;
    this.cue.factor = FL_HITSTOP_FACTOR;
    this.cue.rampInMs = 0;
    this.cue.lethal = dip === FL_HITSTOP_KO_MS;
    return this.cue;
  }

  /**
   * --- heavy-rules --- The heavy rules' stop: of the blows since the last call the strongest counts, none under FL2_MEDIUM, 50 ms from
   * there, 100 from FL2_HEAVY, 200 for the last blow of a match. A stop inside FL2_STOP_MS.gap of the one before is left
   * out, not put off – so none starts another again – but the last blow's always runs. `off`: no stop at all; what landed is still read.
   */
  private blowCue(view: FightLeagueView, off: boolean, sinceMs: number): FlCameraCue | null {
    const to = view.blowSerial;
    if (to < this.stopBlow) this.stopBlow = to; // (a rewind)
    let dip = 0;
    let last = false;
    for (let s = Math.max(this.stopBlow, to - FL_BLOW_CAP); s < to; s++) {
      const b = view.blows[s % FL_BLOW_CAP];
      if (b.ko === 2) last = true;
      dip = Math.max(dip, b.ko === 2 ? FL2_STOP_MS.last : b.share >= FL2_HEAVY - SHARE_EPS ? FL2_STOP_MS.heavy : b.share >= FL2_MEDIUM - SHARE_EPS ? FL2_STOP_MS.medium : 0);
    }
    this.stopBlow = to;
    if (!(dip > 0) || off || (!last && sinceMs < FL2_STOP_MS.gap)) return null;
    this.hitstops++;
    this.cue.dipMs = dip;
    this.cue.factor = FL_HITSTOP_FACTOR;
    this.cue.rampInMs = 0;
    this.cue.lethal = last;
    return this.cue;
  }

  /** Once per frame (any entry point): the clocks, the scales, the palette, where every fighter is drawn. */
  private begin(view: FightLeagueView, o: FightLeagueRenderOptions) {
    this.view = view;
    this.labels = o.labels;
    const fr = this.fr;
    fr.view = view;
    fr.o = o;
    if (view.generation !== this.generation) {
      this.generation = view.generation;
      this.shakes = 0;
      this.shakeSerial = view.eventSerial;
      this.platesShown = false;
    }
    const field = view.field;
    const dpr = Math.max(0.25, o.dpr || 1);
    const dk = field?.dk || 1;
    // (the options may change within a frame – the page's lite tier, the hit shapes)
    fr.lite = o.quality === "lite";
    this.debugOn = !!o.debug;
    // --- plate-redesign --- the house look is open (the canvas' frame): the chrome is house.ts', on any stage
    const house = !!houseFrame();
    this.house = house;
    this.cards.quiet = house;
    this.fx.quiet = house;
    fr.glow.flat = house;
    fr.house = house; // --- heavy-rules --- (the house painters' switch and their reduced motion)
    fr.still = !!o.reducedMotion;
    fr.shot = house ? this.houseShots.drawShape : this.projectiles.drawShape;
    const key = `${view.generation}|${view.timeMs}|${dpr}|${dk}|${view.eventSerial}|${view.settings.stage}|${view.settings.arenaStyle}|${house ? (this.tall ? 2 : 1) : 0}`;
    if (key === this.frameKey) {
      this.realNow(o); // (the page's real clock moves on through a hit stop while the simulation's stands still)
      if (house) this.housePose(view); // --- heavy-rules ---
      return;
    }
    this.frameKey = key;
    fr.now = view.timeMs;
    fr.fxNow = flEffectNow(view, view.timeMs);
    fr.openMs = view.timeMs - view.show.matchStartMs; // --- heavy-rules ---
    fr.dpr = dpr;
    fr.px = dpr * dk;
    fr.pal = house ? FL_HOUSE_STAGE : stagePalette(view.settings.stage);
    fr.look = arenaLook(fr.pal, view.settings.arenaStyle, matchDivision(view));
    this.place = flHouseLayout(this.tall); // --- heavy-rules ---
    // --- fl-noir --- the noir arena is a smaller square lower in the frame: a render-only scale and shift of the display
    // mapping (the physics field keeps its size and place – every replay and fingerprint holds)
    if (fr.pal.noir && field) {
      const frac = house ? this.place.arena.side : FL_NOIR_ARENA_FRAC; // --- plate-redesign --- (the house look's arena is larger)
      const top = house ? this.place.arena.y : FL_NOIR_ARENA_TOP;
      fr.noirK = frac / FL_ARENA_FRAC;
      fr.noirDx = 0;
      fr.noirDy = field.sqTop + (top + frac / 2) * field.sqSide - field.dcy;
    } else {
      fr.noirK = 1;
      fr.noirDx = 0;
      fr.noirDy = 0;
    }
    fr.unit = field ? Math.max(6, UNIT_FRAC * field.side) : 6;
    fr.text.begin();
    this.weapons.begin(view, fr.px);
    this.projectiles.begin(view, fr.px);
    this.bodies.begin(view);
    this.fx.begin(view);
    this.hud.begin(view);
    this.noir.begin(view); // --- fl-noir ---
    this.cards.begin(view);
    this.shows.begin(view); // --- fl-overhaul --- (Stage 5)
    if (house) this.beginHouse(view); // --- heavy-rules ---
    // where each fighter is drawn: the finale's drift, held by an impact frame (50 / 80 ms) and catching up (60 ms)
    const now = fr.now;
    const fin = view.finale.from >= 0 && now >= view.finale.from;
    fr.impactAge.fill(Infinity);
    if (view.settings.impact !== false) {
      const n = Math.min(view.eventSerial, FL_EVENT_CAP);
      for (let k = 0; k < n; k++) {
        const e = view.events[k];
        if (e.kind !== EV_IMPACT) continue;
        const age = now - e.t;
        if (!(age >= 0) || age >= 200) continue;
        const target = e.slot;
        const attacker = e.src >= 0 ? e.src >> 3 : -1;
        if (target >= 0 && target < FL_MAX_SLOTS && age < fr.impactAge[target]) {
          fr.impactAge[target] = age;
          fr.impactHeavy[target] = e.value === 1 ? 1 : 0;
          fr.heldX[target] = e.x;
          fr.heldY[target] = e.y;
        }
        if (attacker >= 0 && attacker < FL_MAX_SLOTS && age < fr.impactAge[attacker]) {
          fr.impactAge[attacker] = age;
          fr.impactHeavy[attacker] = e.value === 1 ? 1 : 0;
          fr.heldX[attacker] = e.x2;
          fr.heldY[attacker] = e.y2;
        }
      }
    }
    // --- fl-heavy --- the noir opener's clock: ms since the match's intro started, on noir and while the intro runs
    const introAge = now - (view.introMs - FL_INTRO_MS);
    fr.openerAge = view.rules !== "heavy" /* --- heavy-rules --- (no opener: the fight starts at once) */ && !house /* (its first frame is a finished picture: houseFinish.ts) */ && fr.pal.noir && introAge >= 0 && introAge < FL_INTRO_MS + 100 ? introAge : Infinity;
    const slideIn = field && fr.openerAge < FL_OPENER_MS ? (1 - easeInOutCubic(fr.openerAge / FL_OPENER_MS)) * 1.3 * field.half : 0;
    for (const f of view.fighters) {
      if (f.slot >= FL_MAX_SLOTS) continue;
      let x = fin && f.alive ? f.finX : f.x;
      let y = fin && f.alive ? f.finY : f.y;
      const age = fr.impactAge[f.slot];
      if (age < Infinity && !fin) {
        const k = flImpactBlend(age, fr.impactHeavy[f.slot] === 1);
        x = fr.heldX[f.slot] + (x - fr.heldX[f.slot]) * k;
        y = fr.heldY[f.slot] + (y - fr.heldY[f.slot]) * k;
      }
      if (slideIn > 0 && f.alive && field) {
        // the noir opener: the disc slides in from 1.3 × half outside the arena along the vector from the centre through it
        let nx = f.x - field.cx;
        let ny = f.y - field.cy;
        const d = Math.hypot(nx, ny);
        if (d > 1e-6) {
          nx /= d;
          ny /= d;
        } else {
          nx = 0;
          ny = -1;
        }
        x += nx * slideIn;
        y += ny * slideIn;
      }
      fr.dx[f.slot] = x;
      fr.dy[f.slot] = y;
    }
    // --- fl-heavy --- the newest heavy hit: the zoom punch about its impact point (beside the finale's push-in, never past
    // 1.2 together) and the newest lethal blow, whose noir ink flip lasts FL_KO_FLIP_MS real ms (realNow())
    let punch = 1; // (--- heavy-rules --- none in the house look: its view moves at the start and at the end alone)
    let px = view.finale.x;
    let py = view.finale.y;
    this.lethalT = NaN;
    this.lastBlowT = NaN; // --- heavy-rules ---
    fr.heavyT = NaN;
    fr.heavyHitT.fill(-Infinity);
    const impactOn = view.settings.impact !== false && !o.reducedMotion;
    {
      // (in serial order: of two heavy hits in one step the later push is the newest)
      let newest = -Infinity;
      for (let s = Math.max(0, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
        const e = view.events[s % FL_EVENT_CAP];
        if (e.kind !== EV_HEAVY) continue;
        if (e.aux === 2 && view.rules !== "heavy" && impactOn && e.t <= now && e.t >= view.show.matchStartMs && !(e.t < this.lastBlowT)) this.lastBlowT = e.t; // --- heavy-rules ---
        if (e.aux === 2 && fr.pal.noir && !house /* --- plate-redesign --- (no ink flip in the house look: a whole-arena flash) */ && impactOn && e.t <= now && !(e.t < this.lethalT)) this.lethalT = e.t;
        // the newest heavy hit (the camera's latest cue) and each victim's newest (its white flash is capped)
        if (e.t <= now && !(e.t < fr.heavyT)) fr.heavyT = e.t;
        if (e.slot >= 0 && e.slot < FL_MAX_SLOTS && e.t <= now && e.t > fr.heavyHitT[e.slot]) fr.heavyHitT[e.slot] = e.t;
        if (e.t < newest || !impactOn || house) continue; // (no zoom punch with Impact Frames off or under reduced motion, like the dip and the flip)
        const fxAge = fr.fxNow - flEffectNow(view, e.t);
        if (fxAge >= 0 && fxAge < FL_HEAVY_ZOOM_MS) {
          newest = e.t;
          punch = flHeavyZoom(fxAge, e.aux === 2);
          px = e.x;
          py = e.y;
        }
      }
    }
    // --- heavy-rules --- (the heavy rules' stop answers to the blows, not to the heavy hits' events: the match's last one)
    if (view.rules === "heavy" && view.matchOver && impactOn) {
      for (let s = Math.max(0, view.blowSerial - FL_BLOW_CAP); s < view.blowSerial; s++) {
        const b = view.blows[s % FL_BLOW_CAP];
        if (b.ko === 2 && b.t <= now && b.t >= view.show.matchStartMs) this.lastBlowT = b.t;
      }
    }
    if (fin) {
      fr.zoomK = Math.min(1.2, this.fx.zoomAt(view, now) * punch);
      fr.zoomX = view.finale.x;
      fr.zoomY = view.finale.y;
    } else {
      fr.zoomK = punch;
      fr.zoomX = px;
      fr.zoomY = py;
    }
    fr.koFlipT = this.lethalT;
    this.realNow(o);
    if (house) {
      // --- heavy-rules ---
      this.baseX.set(fr.dx);
      this.baseY.set(fr.dy);
      this.baseZoom.k = fr.zoomK;
      this.baseZoom.x = fr.zoomX;
      this.baseZoom.y = fr.zoomY;
      this.housePose(view);
    }
  }

  /** --- heavy-rules --- The house painters' own start of a frame: the match's colours when a match began, then each painter's. */
  private beginHouse(view: FightLeagueView) {
    const fr = this.fr;
    if (view.generation !== this.inkGeneration || view.matchSerial !== this.inkSerial) {
      this.inkGeneration = view.generation;
      this.inkSerial = view.matchSerial;
      fillHouseInks(view, fr.inks);
    }
    this.houseBodies.begin(fr, view);
    this.houseWeapons.begin(fr, view);
    this.houseShots.begin(fr, view);
    this.houseFx.begin(fr, view);
  }

  /** --- heavy-rules --- The opening's and the finish's pose, from the fight's own places and zoom (also when only the real clock moved on). */
  private housePose(view: FightLeagueView) {
    const fr = this.fr;
    fr.dx.set(this.baseX);
    fr.dy.set(this.baseY);
    fr.zoomK = this.baseZoom.k;
    fr.zoomX = this.baseZoom.x;
    fr.zoomY = this.baseZoom.y;
    fr.pose.fill(NaN);
    fr.grey.fill(0);
    this.houseFinish.pose(fr, view);
  }

  /**
   * --- fl-heavy --- What runs on the page's real clock through a hit stop (the simulation's and the effects' clocks all but
   * stand still in the dip, so a window on them would hold for the whole freeze): the noir ink flip (`fr.flip`, FL_KO_FLIP_MS
   * of real time from the lethal blow: `o.koStopMs`, real ms since the camera's lethal hit stop began) and the heavy hit's clock
   * (`fr.heavyStopMs`: `o.heavyStopMs`, real ms since the camera's latest cue, for the wash and the victim's capped flash; NaN
   * when Impact Frames are off or under reduced motion, where the camera never dips). Without them (a render with no page
   * camera, so no dip either: the simulation then runs at real speed) the simulation's and the effects' clocks. No clock is read.
   */
  private realNow(o: FightLeagueRenderOptions) {
    const fr = this.fr;
    const hs = o.heavyStopMs;
    fr.heavyStopMs = hs !== undefined && hs >= 0 && fr.heavyT <= fr.now && fr.view?.settings.impact !== false && !o.reducedMotion ? hs : NaN;
    // --- heavy-rules --- the finish's clock: real time from the last blow's stop, else the simulation's from the verdict
    const v = fr.view;
    const stopped = !!v && !v.byTime && Math.abs(v.lastKoMs - this.lastBlowT) <= BLOW_KO_MS && o.koStopMs !== undefined && o.koStopMs >= 0 && o.koStopMs < Infinity ? o.koStopMs : -1;
    if (!v || !v.matchOver) fr.endMs = -1;
    else fr.endMs = stopped >= 0 ? stopped : Math.max(0, fr.now - v.finishMs);
    // (and the fallen's own, from the blow itself: the classic verdict may come FL_KO_GRACE_MS after it)
    this.houseFinish.lastMs = !v || (!v.matchOver && !oneSideLeft(v)) ? -1 : v.byTime ? fr.endMs : stopped >= 0 ? stopped : Math.max(0, fr.now - v.lastKoMs);
    const t = this.lethalT;
    if (!(t <= fr.now)) {
      fr.flip = false;
      return;
    }
    const ko = o.koStopMs;
    fr.flip = ko === undefined ? fr.now - t < FL_KO_FLIP_MS : ko >= 0 && ko < FL_KO_FLIP_MS;
  }

  /* ------------------------------------------------------------------ the stage */

  /** The stage's backdrop over the whole canvas (`w` × `h` CSS px, `scale` device px each): lilac, night, or nothing on the theme stage. */
  drawBackdrop(ctx: CanvasRenderingContext2D, view: FightLeagueView, w: number, h: number, scale = 1) {
    if (houseFrame()) return; // --- plate-redesign --- (the look's own ground shows)
    this.stagePainter.drawBackdrop(ctx, stagePalette(view.settings.stage), w, h, scale);
  }

  /**
   * The world's transform for this frame (after the camera): the mode's screen shake – a translate, `side` the square's
   * side in screen px; none while the camera's own Screen Shake is on, × 0.3 under reduced motion at the default strength –
   * then the field drawn at its display scale (FL_ARENA_FRAC under FL_ARENA_TOP).
   */
  applyWorld(ctx: CanvasRenderingContext2D, view: FightLeagueView, o: FightLeagueRenderOptions, side: number) {
    const field = view.field;
    if (!field) return;
    this.begin(view, o);
    const strength = this.house ? 0 /* --- plate-redesign --- (the look never shakes the picture) */ : flShakeStrength(view.settings.shake, !!o.reducedMotion, !!o.cameraShake);
    // count the shakes this run saw (data-fl-shakes)
    if (strength > 0) {
      const from = Math.max(this.shakeSerial, view.eventSerial - FL_EVENT_CAP);
      for (let s = from; s < view.eventSerial; s++) {
        const e = view.events[s % FL_EVENT_CAP];
        if ((e.kind === EV_HIT && e.value >= FL_SHAKES.hit.minDamage) || e.kind === EV_SLAM || e.kind === EV_KO || (e.kind === EV_SHOCK && e.aux <= 1) || (e.kind === EV_CAST && e.aux === 1) || e.kind === EV_HEAVY /* --- fl-heavy --- */) this.shakes++;
      }
    }
    this.shakeSerial = view.eventSerial;
    if (strength > 0) {
      flShakeAt(view, this.fr.fxNow, side, strength, this.shakeOut);
      if (this.shakeOut.x !== 0 || this.shakeOut.y !== 0) ctx.translate(this.shakeOut.x, this.shakeOut.y);
    }
    const dk = field.dk || 1;
    const fr = this.fr;
    if (fr.noirK !== 1 || fr.noirDy !== 0) {
      // --- fl-noir --- the noir arena's place and size (about the field's display centre)
      ctx.translate(field.dcx + fr.noirDx, field.dcy + fr.noirDy);
      ctx.scale(fr.noirK, fr.noirK);
      ctx.translate(-field.dcx, -field.dcy);
    }
    if (dk !== 1 || field.dcx !== field.cx || field.dcy !== field.cy) {
      ctx.translate(field.dcx, field.dcy);
      ctx.scale(dk, dk);
      ctx.translate(-field.cx, -field.cy);
    }
  }

  drawStage(ctx: CanvasRenderingContext2D, view: FightLeagueView, o: FightLeagueRenderOptions) {
    const field = view.field;
    if (!field) return;
    this.begin(view, o);
    this.fr.text.scale = this.fr.px;
    ctx.save();
    ctx.globalAlpha = 1;
    this.stagePainter.drawPlate(ctx, this.fr, view);
    if (this.fr.flip) {
      // --- fl-heavy --- the noir ink flip: the arena white, its rim ink at the plate's rim width (the discs fill ink too)
      const rim = rimWidth(this.fr.pal, 2 * (field.fullHalf > 0 ? field.fullHalf : field.half));
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = INK;
      ctx.lineWidth = rim;
      ctx.beginPath();
      if (field.kind === "circle") ctx.arc(field.cx, field.cy, field.half, 0, TWO_PI);
      else ctx.rect(field.cx - field.half, field.cy - field.half, 2 * field.half, 2 * field.half);
      ctx.fill();
      ctx.beginPath();
      if (field.kind === "circle") ctx.arc(field.cx, field.cy, field.half + rim / 2, 0, TWO_PI);
      else ctx.rect(field.cx - field.half - rim / 2, field.cy - field.half - rim / 2, 2 * field.half + rim, 2 * field.half + rim);
      ctx.stroke();
    }
    // --- plate-redesign --- the house look: the arena's frame, one bone line outside it at the look's weight (in the world's own
    // scale), from the first frame to the last. The floor stays the ground's: the winner is in the arena, large
    const h = houseFrame();
    if (h) {
      const lw = (this.place.line * field.sqSide) / Math.max(1e-6, this.fr.noirK * (field.dk || 1));
      const half = (field.fullHalf > 0 ? field.fullHalf : field.half) + lw / 2;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = lw;
      ctx.lineJoin = "miter";
      ctx.beginPath();
      this.houseFx.wallPath(ctx, this.fr, view, field, half); // --- heavy-rules ---
      ctx.stroke();
    }
    ctx.save();
    ctx.beginPath();
    if (field.kind === "circle") ctx.arc(field.cx, field.cy, field.half, 0, TWO_PI);
    else ctx.rect(field.cx - field.half, field.cy - field.half, 2 * field.half, 2 * field.half);
    ctx.clip();
    this.stagePainter.drawOverlays(ctx, this.fr, view);
    ctx.restore();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ fighters, weapons, projectiles, effects */

  private zoom(ctx: CanvasRenderingContext2D) {
    const fr = this.fr;
    if (fr.zoomK === 1) return;
    ctx.translate(fr.zoomX, fr.zoomY);
    ctx.scale(fr.zoomK, fr.zoomK);
    ctx.translate(-fr.zoomX, -fr.zoomY);
  }

  drawBodies(ctx: CanvasRenderingContext2D, view: FightLeagueView, o: FightLeagueRenderOptions) {
    const field = view.field;
    if (!field) return;
    this.begin(view, o);
    const fr = this.fr;
    fr.text.scale = fr.px;
    if (this.house) {
      this.drawHouseBodies(ctx, view, o, field); // --- heavy-rules ---
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    // everything in play is clipped to the arena (a weapon past the rim is cut by it); the finale pushes in round the KO
    ctx.beginPath();
    if (field.kind === "circle") ctx.arc(field.cx, field.cy, field.half, 0, TWO_PI);
    else ctx.rect(field.cx - field.half, field.cy - field.half, 2 * field.half, 2 * field.half);
    ctx.clip();
    this.zoom(ctx);
    this.fx.drawTelegraphs(ctx, fr, view);
    this.projectiles.drawFireRings(ctx, fr, view);
    this.projectiles.drawTasks(ctx, fr, view);
    this.projectiles.drawBeams(ctx, fr, view);
    this.projectiles.drawMinions(ctx, fr, view);
    this.projectiles.drawWalls(ctx, fr, view);
    this.bodies.drawTrails(ctx, fr, view);
    let weapons = 0;
    let drawn = 0;
    for (const f of view.fighters) if (f.alive) weapons += this.weapons.drawWeapons(ctx, fr, view, f, fr.x(f), fr.y(f));
    for (const f of view.fighters) {
      if (!f.alive) continue;
      this.bodies.drawFighter(ctx, fr, view, f);
      drawn++;
    }
    // held shields go in front of their fighter (counted with the weapons drawn)
    for (const f of view.fighters) if (f.alive) weapons += this.weapons.drawShields(ctx, fr, f, fr.x(f), fr.y(f));
    this.fx.drawArmed(ctx, fr, view); // --- fl-heavy --- the ARMED ring over a loaded heavy punch
    this.projectilesDrawn = this.projectiles.drawProjectiles(ctx, fr, view);
    this.fx.drawKoGhosts(ctx, fr, view, this.bodies);
    this.fx.drawFinale(ctx, fr, view);
    ctx.restore();
    // bars, numbers, tags and effects over the rim
    ctx.save();
    ctx.globalAlpha = 1;
    this.fx.drawWash(ctx, fr, view); // --- fl-heavy --- the heavy hit's white wash, under the HP numbers (the arena's shape: before the zoom punch, so it never spills past the rim)
    this.zoom(ctx);
    this.fx.drawParticleLayer(ctx, fr, view); // --- fl-heavy --- the hit particles under the HP numbers (a heavy burst hid the victim's digits on the held frame)
    const tags = view.settings.tags === "on" || (view.settings.tags !== "off" && view.fighters.length >= 3);
    for (const f of view.fighters) {
      if (!f.alive) continue;
      this.bodies.drawHp(ctx, fr, view, f, o.numbers);
      if (tags) this.bodies.drawTag(ctx, fr, view, f);
    }
    this.fx.drawEvents(ctx, fr, view, o.labels);
    ctx.restore();
    if (o.debug) drawDebug(ctx, view, fr.now);
    this.fightersDrawn = drawn;
    this.weaponsDrawn = weapons;
  }

  /**
   * --- heavy-rules --- The fight in the house look, by the look's own painters (fightLeague/house*.ts): the floor's marks, what
   * stands and flies under the bodies, the tails, the finish's halves, all weapons, the shields, all bodies, the signs, the shots,
   * the finish's cut; then the chips, the health numbers over them (a body is never covered) and the damage number, and between two matches
   * of a show the arena's clearing. Both passes are clipped to the arena: nothing flies out over the head, the block or the
   * margins. No wash (--- plate-redesign ---).
   */
  private drawHouseBodies(ctx: CanvasRenderingContext2D, view: FightLeagueView, o: FightLeagueRenderOptions, field: FlField) {
    const fr = this.fr;
    let weapons = 0;
    let drawn = 0;
    ctx.save();
    ctx.globalAlpha = 1;
    this.clipArena(ctx, field);
    this.zoom(ctx);
    this.houseFx.drawFloor(ctx, fr, view);
    // (what stands and rolls about goes with the cracks: whoever has won stands alone in the last picture. No shot is left then either)
    const things = flHouseThings(view, this.houseFinish.lastMs);
    if (things > 0) {
      ctx.globalAlpha = things;
      this.houseShots.drawUnder(ctx, fr, view);
      ctx.globalAlpha = 1;
    }
    this.houseBodies.drawTrails(ctx, fr, view);
    this.houseFinish.drawUnder(ctx, fr, view);
    for (const f of view.fighters) if (f.alive) weapons += this.houseWeapons.drawWeapons(ctx, fr, view, f, fr.x(f), fr.y(f));
    // (a shield over the other weapons and under the bodies too: no weapon ever covers a health number)
    for (const f of view.fighters) if (f.alive) weapons += this.houseWeapons.drawShields(ctx, fr, view, f, fr.x(f), fr.y(f));
    for (const f of view.fighters) {
      if (!f.alive) continue;
      this.houseBodies.drawFighter(ctx, fr, view, f);
      drawn++;
    }
    this.houseFx.drawSigns(ctx, fr, view);
    this.projectilesDrawn = things > 0 ? this.houseShots.drawShots(ctx, fr, view) : 0;
    this.houseFinish.drawOver(ctx, fr, view);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 1;
    this.clipArena(ctx, field);
    this.zoom(ctx);
    this.houseFx.drawChips(ctx, fr, view);
    const tags = view.settings.tags === "on"; // (the names stand in the question: here only for who asked for them)
    for (const f of view.fighters) {
      if (!f.alive) continue;
      this.houseBodies.drawHealth(ctx, fr, view, f, o.numbers);
      if (tags) this.houseBodies.drawTag(ctx, fr, view, f);
    }
    this.houseFx.drawNumbers(ctx, fr, view, o.labels);
    drawFlHouseClear(ctx, fr, view);
    ctx.restore();
    if (o.debug) drawDebug(ctx, view, fr.now);
    this.fightersDrawn = drawn;
    this.weaponsDrawn = weapons;
  }

  /** Clips to the arena's inside. */
  private clipArena(ctx: CanvasRenderingContext2D, field: FlField) {
    ctx.beginPath();
    if (field.kind === "circle") ctx.arc(field.cx, field.cy, field.half, 0, TWO_PI);
    else ctx.rect(field.cx - field.half, field.cy - field.half, 2 * field.half, 2 * field.half);
    ctx.clip();
  }

  /* ------------------------------------------------------------------ screen space */

  /** A size-1 fighter's radius in display px (the HUD layout's HP number). */
  private ballRadius(view: FightLeagueView): number {
    const f = view.fighters[0];
    const dk = view.field?.dk || 1;
    if (!f) return 10;
    return (f.baseR / Math.max(0.05, f.row.stats.size)) * dk;
  }

  /** The HUD's layout for a frame (the tests read it too; --- fl-noir --- the noir stage's arena rect in place of the band's). */
  hudLayout(view: FightLeagueView, side: number, portrait: boolean): FlHudLayout {
    const lay = flHudLayout(side, view.fighters.length, view.match, portrait, this.ballRadius(view) * this.fr.noirK);
    if (this.fr.pal.noir) {
      const S = lay.side;
      const frac = this.house ? this.place.arena.side : FL_NOIR_ARENA_FRAC; // --- plate-redesign ---
      lay.arena = { x: (0.5 - frac / 2) * S, y: (this.house ? this.place.arena.y : FL_NOIR_ARENA_TOP) * S, w: frac * S, h: frac * S };
      lay.unit = 0.065 * lay.arena.w;
    }
    return lay;
  }

  /**
   * The HUD inside the exported square: the names band, the timer and the lead bar, the ability boxes, the VS card, the
   * super flash, the centre banners, the KO flash and the verdict's card. `inset` moves the names below the page's buttons;
   * `portrait` (a 9:16 export) keeps the right 10 % of the square free of text. Returns the bottom of the names' band
   * (screen y; 0 without the HUD) – the top captions start below it; `boxesTop` is where the ability boxes start.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: FightLeagueView, o: FightLeagueRenderOptions, frame: { width: number; height: number; inset: number; portrait?: boolean }): number {
    this.namesDrawn = 0;
    this.boxesDrawn = 0;
    this.vsShown = false;
    this.bannerShown = false;
    this.boxesTop = Infinity;
    this.boxesBottom = Infinity; // --- fl-card-badge ---
    this.card.w = 0;
    this.fanLine.w = 0;
    this.houseBox.w = 0; // --- heavy-rules ---
    this.boxRows = 0;
    this.boxNameMin = 0;
    this.bandNameMin = 0; // --- low-findings-2 ---
    this.boxNameSqueeze = 1;
    this.boxNamesCut = 0;
    this.cards.vsShown = false;
    this.cards.bannerShown = false;
    this.cards.verdictTitle = ""; // --- run-verdict ---
    this.verdictTitle = "";
    const field = view.field;
    if (!field) return 0;
    this.begin(view, o);
    const fr = this.fr;
    fr.text.scale = fr.dpr;
    const side = Math.min(frame.width, frame.height);
    const ox = (frame.width - side) / 2;
    const oy = (frame.height - side) / 2;
    const L = o.labels;
    const lay = this.hudLayout(view, side, !!frame.portrait);
    let hudBottom = 0;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (houseFrame()) {
      // --- plate-redesign --- --- heavy-rules --- the house look has no table, no cards and no words over the arena, in any show
      hudBottom = this.drawHouseOverlay(ctx, view, L, ox, oy, side);
      ctx.restore();
      return hudBottom;
    }
    if (view.settings.hud && fr.pal.noir) {
      // --- fl-noir --- the reel layout: the weapon icons and the title above the arena, the stats block (the ability lines
      // folded in: they count as the boxes) below it
      hudBottom = this.noir.drawTop(ctx, fr, view, L, lay, ox, oy + frame.inset, this.weapons, this.shows);
      this.boxesTop = this.noir.drawBlock(ctx, fr, view, L, lay, ox, oy);
      if (this.boxesTop < Infinity) this.boxesBottom = oy + lay.boxesBottom; // --- fl-card-badge --- (the block's letters end by it, as the boxes do)
      this.namesDrawn = this.noir.namesDrawn;
      this.boxesDrawn = this.noir.abilitiesDrawn;
      this.boxRows = this.noir.abilitiesDrawn > 0 ? 1 : 0;
      this.boxNameMin = this.noir.abilityFsMin;
      this.bandNameMin = 0;
      // --- fl-noir-names --- as drawn: the narrowest squeeze and the names ellipsised (the block fits them like the boxes)
      this.boxNameSqueeze = this.noir.abilitySqueezeMin;
      this.boxNamesCut = this.noir.abilitiesCut;
      if (view.show.kind === "boss") this.shows.drawBossBar(ctx, fr, view, L, lay, ox, oy);
    } else if (view.settings.hud) {
      hudBottom = this.hud.drawBand(ctx, fr, view, L, lay, ox, oy + frame.inset, this.bodies, this.shows);
      this.boxesTop = this.hud.drawBoxes(ctx, fr, view, L, lay, ox, oy, this.bodies, this.weapons);
      if (this.boxesTop < Infinity) this.boxesBottom = oy + lay.boxesBottom; // --- fl-card-badge ---
      this.namesDrawn = this.hud.namesDrawn;
      this.boxesDrawn = this.hud.boxesDrawn;
      this.boxRows = this.hud.boxesDrawn > 0 ? lay.boxRows : 0;
      this.boxNameMin = this.hud.boxNameMin;
      this.bandNameMin = Number.isFinite(this.hud.bandNameMin) ? this.hud.bandNameMin : 0; // --- low-findings-2 ---
      this.boxNameSqueeze = this.hud.boxNameSqueeze;
      this.boxNamesCut = this.hud.boxNamesCut;
      // --- fl-overhaul --- (Stage 5) a boss rush's boss bar across the top of the arena and its challengers' queue
      if (view.show.kind === "boss") this.shows.drawBossBar(ctx, fr, view, L, lay, ox, oy);
    }
    if (view.rules !== "heavy") this.cards.drawVs(ctx, fr, view, L, lay, ox, oy, this.bodies, this.weapons, view.settings.hud, this.shows); // --- heavy-rules --- (no VS card, in any look)
    this.cards.drawKoFlash(ctx, fr, view, lay, ox, oy);
    this.fx.drawSuperFlash(ctx, fr, view, ox + lay.arena.x, oy + lay.arena.y, lay.arena.w, lay.arena.h, ox, oy, side);
    const kind = this.cards.drawCentre(ctx, fr, view, L, lay, ox, oy);
    // (--- fl-overhaul --- Stage 5: a show's interludes get their card – the score, the bracket, the boss –, a bracket's end its champion)
    const show = view.show;
    if (view.finished && !o.teamBanner) {
      if (show.kind === "bracket" && show.champion >= 0 && (kind === FB_WIN || kind === FB_DRAW || kind === FB_DOUBLE_KO)) {
        this.shows.drawChampion(ctx, fr, view, L, lay, ox, oy, Math.max(0, fr.now - flWinnerShownMs(view)), 1);
        this.cards.bannerShown = true;
        this.cards.verdictTitle = this.shows.championTitle; // --- run-verdict ---
        this.cards.shown.add("champion");
      } else this.cards.drawVerdict(ctx, fr, view, L, lay, ox, oy, this.bodies, this.weapons, kind, this.shows);
    } else if (view.matchOver && !view.finished && show.phase === "card" && view.rules !== "heavy" /* --- heavy-rules --- (no card between two matches) */) this.shows.drawInterlude(ctx, fr, view, L, lay, ox, oy);
    // --- fl-card-badge --- (round two, B7b) the end card drawn this frame covers the whole arena (cards.ts `drawVerdict`, shows.ts
    // `drawChampion`): its rect for the watermark's HUD report
    if (this.cards.bannerShown) {
      this.card.x = ox + lay.arena.x;
      this.card.y = oy + lay.arena.y;
      this.card.w = lay.arena.w;
      this.card.h = lay.arena.h;
    }
    // --- legal-audit --- the permanent fan-made badge: small and muted, centred in the strip under the ability boxes (the
    // watermark badge keeps to a corner), HUD or not, in the recording too
    const fanFs = 0.016 * side;
    const fanY = oy + side * (1 - BADGE_INSET - BADGE_HEIGHT / 2);
    const fanW = fr.text.draw(ctx, L.fanMade, ox + side / 2, fanY, fanFs, { role: "ui", color: fr.pal.hud.source, stroke: null, weight: 600 }, "center", 0.5 * side, 0.85);
    // --- fl-card-badge --- (and the line as drawn: the badge keeps off it when the end card sends it into the strip)
    this.fanLine.x = ox + side / 2 - fanW / 2;
    this.fanLine.y = fanY - 0.6 * fanFs;
    this.fanLine.w = fanW;
    this.fanLine.h = 1.2 * fanFs;
    ctx.restore();
    this.vsShown = this.cards.vsShown;
    this.bannerShown = this.cards.bannerShown;
    this.verdictTitle = this.cards.bannerShown ? this.cards.verdictTitle : ""; // --- run-verdict ---
    return hudBottom;
  }

  /**
   * --- plate-redesign --- --- heavy-rules --- What the house look draws over the fight, all outside the arena: the health bars on its
   * top wall, the ability's word and the fan-made line under it (in a 9:16 frame that line is in the bar: `paintExportBackdrop()`).
   * The words go to the head block. Returns where the bars begin (screen y: the top captions end there).
   */
  private drawHouseOverlay(ctx: CanvasRenderingContext2D, view: FightLeagueView, L: FightLeagueLabels, ox: number, oy: number, S: number): number {
    const fr = this.fr;
    const { arena, line, bars, word, fan } = this.place;
    const box = this.houseBox;
    const top = view.settings.hud ? bars.y : arena.y - line;
    box.x = ox + (arena.x - line) * S;
    box.y = oy + top * S;
    box.w = (arena.side + 2 * line) * S;
    box.h = (arena.y + arena.side + line - top) * S;
    this.boxesTop = box.y + box.h; // (the bottom captions stay above the ability's word)
    if (view.settings.hud) {
      this.houseHud.drawBars(ctx, view, fr.inks, this.place, ox, oy, S, fr.pal.floor);
      const at = this.wordBox;
      at.cx = ox + word.x * S;
      at.y = oy + word.y * S;
      at.px = word.px * S;
      at.w = word.w * S;
      this.houseFx.drawAbilityWord(ctx, fr, view, at);
    }
    // (on the stage the line stands in the middle, between the badge's two corners)
    if (!this.tall) this.drawFanLine(ctx, L.fanMade, ox + (this.clip ? fan.x : 0.5) * S, oy + (this.clip ? fan.y : FL_HOUSE_STAGE_FAN_Y) * S, fan.px * S, (this.clip ? fan.w : FL_HOUSE_STAGE_FAN) * S, this.clip ? "left" : "center");
    // (the schedule of the moments is still read, for the page's data; `quiet`: nothing of it is drawn)
    this.cards.drawCentre(ctx, fr, view, L, this.hudLayout(view, S, this.tall), ox, oy);
    this.handHouse(view, L);
    this.bannerShown = this.cards.bannerShown;
    this.verdictTitle = this.cards.verdictTitle; // --- run-verdict ---
    return box.y;
  }

  /** --- legal-audit --- The permanent fan-made line in the house look: on one line from `x` (or about it), on the baseline `y`, smaller where it would pass `w`. */
  private drawFanLine(ctx: CanvasRenderingContext2D, words: string, x: number, y: number, px: number, w: number, align: "left" | "center" = "left") {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = FL_HOUSE_STAGE.hud.source;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.font = textFont(px, 500);
    const wide = ctx.measureText(words).width;
    if (wide > w) ctx.font = textFont((px * w) / wide, 500);
    ctx.fillText(words, x, y);
    ctx.restore();
  }

  /** --- heavy-rules --- What the stage's bars hold of the fight in the house look (the layer over the frame paints them again when it changes): the fan-made line of a 9:16 frame. */
  get houseGround(): string {
    return this.house && this.tall ? this.labels.fanMade : "";
  }

  /**
   * --- plate-redesign --- --- heavy-rules --- The house look's words for the head block: the question with each side's square, the
   * score of a series or a boss run and the last seconds of a clock as the number at the right, and at the end the verdict with
   * the winner's square and its health. A frame hands them every time; the question's parts are built once a match. The verdict is
   * its own with a Teams roster too (Canvas.tsx leaves the teams layer's out): it comes when the finish says so, in the question's names.
   */
  private handHouse(view: FightLeagueView, L: FightLeagueLabels) {
    const words = L.house ?? DEFAULT_FL_HOUSE_LABELS;
    keepHeadColumn();
    if (this.question) {
      const key = `${view.generation}|${view.matchSerial}`;
      if (key !== this.hookKey || words !== this.hookWords) {
        this.hookKey = key;
        this.hookWords = words;
        this.hookParts = flHouseHook(view, words, this.fr.inks);
      }
      handHookParts(this.hookParts);
    }
    // (the quiet line: who fights, where the question does not say it)
    const bout = `${view.generation}|${view.matchSerial}|${view.matchOver && !view.finished ? 1 : 0}|${this.question ? 1 : 0}`;
    if (bout !== this.boutKey || L !== this.boutLabels) {
      this.boutKey = bout;
      this.boutLabels = L;
      this.boutLine = flHouseBout(view, L) || (this.question ? "" : flHouseMatchup(view, L.vs));
    }
    if (this.boutLine) handHook("", 1, this.boutLine);
    this.namesDrawn = view.fighters.length;
    const due = flHouseVerdictIn(this.fr, view, this.houseFinish.lastMs);
    if (due < 0) {
      const left = flHouseClock(view);
      const counter = left >= 0 ? { value: String(left), unit: "s" } : flHouseCounter(view, words);
      if (counter) handCounter(counter);
      if (!view.finished) return;
    }
    const side = flHouseWinner(view);
    const winners = view.fighters.filter((f) => side >= 0 && f.team === side);
    const lead = winners.find((f) => f.alive) ?? winners[0] ?? null;
    let title = view.doubleKo ? L.doubleKo : L.draw;
    let swatch = lead ? this.fr.inks[lead.slot]?.main : undefined;
    let left = lead ? flHouseHealthLeft(view, side) : 0;
    // (a boss run asks how many: that number is the answer, whoever stands at the end; a boss that beat nobody has lost, simply)
    const beaten = view.show.kind === "boss" ? flHouseBeaten(view.show) : 0;
    const boss = beaten > 0 ? view.fighters.find((f) => f.boss) : undefined;
    if (lead && boss) {
      title = words.bossWins.replace("[a]", flHouseName(view, boss)).replace("[n]", String(beaten));
      swatch = this.fr.inks[boss.slot]?.main;
      if (side !== boss.team) left = 0;
    } else if (lead) title = winners.length > 1 ? L.winTeam(flHouseSide(view, side)) : L.wins(flHouseName(view, lead));
    this.cards.verdictTitle = title; // --- run-verdict --- (known from the finish on; the head says it when it is due)
    if (due < 0) return;
    handVerdict(title, left > 0 ? { value: String(left), label: words.healthLeft } : "", swatch, due, true);
    this.cards.bannerShown = true;
    if (lead) this.cards.shown.add("win");
  }

  /**
   * The export frame's background (the recorder's hook, before the square and the watermark): the stage in the letterbox
   * bars (not on the theme stage) and – in a 9:16 frame with the plates on – the plates above and below the square.
   * `onStage`: the bars are the page's own, round the canvas that lies over them (stageLayer.ts), no frame of a clip.
   */
  paintExportBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop | null, onStage = false) {
    const view = this.view;
    if (!view) return;
    if (this.house) {
      // --- plate-redesign --- the house look: the theme's ground in the bars, the head block in the plates' place; --- heavy-rules --- and
      // under the square of a 9:16 frame the fan-made line, clear of the watermark's badge over it
      const { fan } = this.place;
      if (this.tall && crop) {
        const px = fan.px * crop.dw;
        const y = crop.dy + fan.y * crop.dh;
        // (on a small stage that is under a px from the square, whose canvas lies over the bar and cut the letters' tops: whole px, clear of it)
        const clear = onStage ? Math.ceil(crop.dy + crop.dh + FAN_TOP * px) + 1 : y;
        this.drawFanLine(ctx, this.labels.fanMade, crop.dx + fan.x * crop.dw, Math.max(y, clear), px, fan.w * crop.dw);
      }
      return;
    }
    const pal = stagePalette(view.settings.stage);
    this.stagePainter.paintExport(ctx, pal, width, height, crop);
    if (view.settings.plates === false || !crop) return;
    const drawn = drawPlates(ctx, this.fr.text, view, this.labels, width, height, crop.dy, crop.dy + crop.dh);
    if (drawn) this.platesShown = true;
  }

  /** The balls the ball characters' faces go on: where the fighters are drawn this frame (a reused list). */
  faceBalls(balls: readonly Ball[], view: FightLeagueView): readonly Ball[] {
    const fr = this.fr;
    this.faceList.length = 0;
    for (const ball of balls) {
      let f: FlFighter | null = null;
      for (const g of view.fighters) if (g.ballId === ball.id) f = g;
      if (!f || f.slot >= FL_MAX_SLOTS || !Number.isFinite(fr.dx[f.slot])) {
        this.faceList.push(ball);
        continue;
      }
      let b = this.facePool[this.faceList.length];
      if (!b) {
        b = { ...ball };
        this.facePool[this.faceList.length] = b;
      } else Object.assign(b, ball);
      let x = fr.dx[f.slot];
      let y = fr.dy[f.slot];
      let r = ball.radius;
      if (fr.zoomK !== 1) {
        x = fr.zoomX + (x - fr.zoomX) * fr.zoomK;
        y = fr.zoomY + (y - fr.zoomY) * fr.zoomK;
        r *= fr.zoomK;
      }
      // (--- fl-noir --- the noir arena's scale and shift are in the world transform the faces are drawn under: nothing to add)
      b.x = x;
      b.y = y;
      b.radius = r;
      this.faceList.push(b);
    }
    return this.faceList;
  }
}

/** --- heavy-rules --- Whether at most one side is left standing. */
function oneSideLeft(view: FightLeagueView): boolean {
  let team = -1;
  for (const f of view.fighters) {
    if (!f.alive || f.team === team) continue;
    if (team >= 0) return false;
    team = f.team;
  }
  return true;
}

/** The data attributes of a Fight League run (data-fl-*), for tools and the smoke test. */
export const FIGHT_LEAGUE_DATA_KEYS = [
  "flMatch",
  "flArena",
  "flNames",
  "flIds",
  "flHp",
  "flMaxHp",
  "flHits",
  "flCasts",
  "flAbilities",
  "flAlive",
  "flKos",
  "flShots",
  "flBlocks",
  "flClashes",
  "flSounds",
  "flWinner",
  "flWinnerTeam",
  "flFinished",
  "flFinishSec",
  "flDoubleKo",
  "flByTime",
  "flForced",
  "flHud",
  "flHudNames",
  "flBoxes",
  "flBoxesTop", // where the ability boxes start (canvas px; "" without them): the bottom captions keep above it
  "flVs", // the VS card was drawn this run
  "flBanner",
  "flFighters",
  "flWeapons",
  "flProjectiles",
  "flTime",
  // --- fl-overhaul --- the fair hit pipeline's counters and sudden death
  "flGrazes",
  "flClashes2",
  "flImmunes",
  "flInterrupts",
  "flDodges",
  "flSudden",
  // --- fl-overhaul --- (Stage 3) the stage, the render cost, the banners and callouts shown, the spectacle's counters
  "flStage",
  "flArenaStyle",
  "flRenderMs",
  "flBanners",
  "flFirstBlood",
  "flPerfect",
  "flClutch",
  "flFinale",
  "flShakes",
  "flTrails",
  "flTelegraphs",
  "flPlates",
  "flDebug",
  "flCallouts",
  // --- fl-overhaul --- (Stage 5) the shows and the story: the show's kind, the bout ('5/7'), a bracket's round, a series' score,
  // the champion, the boss's wave ('3/6'), the win chance shown ('62,38'; "" hidden), the handicap tags, the story's flags, the
  // lead changes, the finisher, the combo peak, the match index, the scores, the bracket's results, the boss's wave and HP, and
  // what the overlays drew (the bracket card, the champion card, the boss bar)
  "flShow",
  "flBout",
  "flRound",
  "flSeries",
  "flChampion",
  "flBoss",
  "flOdds",
  "flHcTags",
  "flStory",
  "flLeadChanges",
  "flFinisher",
  "flCombos",
  "flMatchIndex",
  "flScores",
  "flBracket",
  "flWave",
  "flBossHp",
  "flBracketShown",
  "flChampionShown",
  "flBossBar",
  // --- fl-overhaul --- (Stage 7) the heavy kit's ground layer: the most walls standing at once this run, and the most ground
  // hazards marked at once (traps lying in wait and the landing zones of lobbed bombs – both drawn on the arena floor)
  "flWalls",
  "flTraps",
  // --- fl-overhaul --- (fl-overhaul fix) the ability boxes' rows (1 or 2) and their names as drawn: the smallest size scaled to
  // the 1080 px square (never under the 26 px floor), the narrowest horizontal squeeze (≥ 0.75) and how many were ellipsised
  "flBoxRows",
  "flBoxNameFs",
  "flBandNameFs", // --- low-findings-2 ---
  "flBoxNameSqueeze",
  "flBoxNamesCut",
  // --- end fl-overhaul ---
  // --- fl-noir --- the hit particles spawned this run
  "flParticles",
  // --- fl-heavy --- (Stop The World) the hit stops (camera dips) the heavy hits cued this run
  "flHitstops",
];

/** Writes the data-fl-* attributes (the strings are rebuilt only when their values change). */
export class FightLeagueDataset {
  private generation = -1;
  private names = "";
  private ids = "";
  private abilities = "";
  private maxHp = "";
  private hpKey = "";
  /** The VS card was drawn this run. */
  private vsSeen = false;
  // --- fl-overhaul --- (Stage 3)
  private bannersSize = -1;
  private banners = "";
  private calloutsSize = -1;
  private callouts = "";
  // --- fl-overhaul --- (Stage 5) the match the names belong to, the bracket's results (rebuilt when a result changes)
  private matchSerial = -1;
  private bracketKey = -1;
  private bracket = "";
  // --- fl-overhaul --- (Stage 7) the run's peaks of walls standing and of ground hazards marked (data-fl-walls, data-fl-traps)
  private wallsPeak = 0;
  private trapsPeak = 0;

  write(view: FightLeagueView, layer: FightLeagueLayer, set: (key: string, value: string) => void) {
    if (view.generation !== this.generation || view.matchSerial !== this.matchSerial || this.names === "") {
      const newRun = view.generation !== this.generation;
      this.generation = view.generation;
      this.matchSerial = view.matchSerial;
      this.names = view.fighters.map((f) => f.row.name).join(",");
      this.ids = view.fighters.map((f) => f.row.id).join(",");
      this.abilities = view.fighters.map((f) => f.row.ability.name).join(",");
      this.maxHp = view.fighters.map((f) => String(Math.round(f.maxHp * 10) / 10)).join(",");
      this.hpKey = "";
      if (newRun) {
        this.vsSeen = false;
        this.bannersSize = -1;
        this.calloutsSize = -1;
        this.bracketKey = -1;
        this.wallsPeak = 0; // --- fl-overhaul --- (Stage 7)
        this.trapsPeak = 0;
      }
    }
    let key = "";
    for (const f of view.fighters) key += `${Math.round(Math.max(0, f.hp) * 10)}/${f.hits}/${f.casts}/${f.alive ? 1 : 0};`;
    if (key !== this.hpKey) {
      this.hpKey = key;
      set("flHp", view.fighters.map((f) => String(Math.round(Math.max(0, f.hp) * 10) / 10)).join(","));
      set("flHits", view.fighters.map((f) => String(f.hits)).join(","));
      set("flCasts", view.fighters.map((f) => String(f.casts)).join(","));
      set("flAlive", view.fighters.map((f) => (f.alive ? "1" : "0")).join(","));
    }
    set("flMatch", view.match);
    set("flArena", view.field?.kind ?? "");
    set("flNames", this.names);
    set("flIds", this.ids);
    set("flAbilities", this.abilities);
    set("flMaxHp", this.maxHp);
    set("flKos", String(view.kos));
    set("flShots", String(view.shots));
    set("flBlocks", String(view.blocks));
    set("flClashes", String(view.clashes));
    set("flSounds", String(view.sounds));
    let winner = "";
    if (view.finished) {
      if (view.doubleKo) winner = "double-ko";
      else if (view.winnerTeam < 0) winner = "draw";
      else winner = view.fighters.filter((f) => f.team === view.winnerTeam).map((f) => f.row.name).join(" + ");
    }
    set("flWinner", winner);
    set("flWinnerTeam", view.finished ? String(view.winnerTeam) : "");
    set("flFinished", view.finished ? "1" : "0");
    set("flFinishSec", view.finished ? (view.finishMs / 1000).toFixed(3) : "");
    set("flDoubleKo", view.doubleKo ? "1" : "0");
    set("flByTime", view.byTime ? "1" : "0");
    set("flForced", String(view.forcedWinner));
    set("flHud", view.settings.hud ? "1" : "0");
    set("flHudNames", String(layer.namesDrawn));
    set("flBoxes", String(layer.boxesDrawn));
    set("flBoxesTop", layer.boxesTop < Infinity ? layer.boxesTop.toFixed(1) : "");
    if (layer.vsShown) this.vsSeen = true;
    set("flVs", this.vsSeen ? "1" : "0");
    set("flBanner", layer.bannerShown ? "1" : "0");
    set("flFighters", String(layer.fightersDrawn));
    set("flWeapons", String(layer.weaponsDrawn));
    set("flProjectiles", String(layer.projectilesDrawn));
    set("flTime", (view.timeMs / 1000).toFixed(1));
    set("flGrazes", String(view.grazes)); // --- fl-overhaul ---
    set("flClashes2", String(view.clashes2));
    set("flImmunes", String(view.immunes));
    set("flInterrupts", String(view.interrupts));
    set("flDodges", String(view.dodges));
    set("flSudden", view.suddenMs >= 0 ? "1" : "0");
    // --- fl-overhaul --- (Stage 3)
    set("flStage", view.settings.stage);
    set("flArenaStyle", view.settings.arenaStyle);
    set("flRenderMs", layer.renderMs.toFixed(2));
    const banners = layer.bannersShown;
    if (banners.size !== this.bannersSize) {
      this.bannersSize = banners.size;
      this.banners = [...banners].join(",");
    }
    set("flBanners", this.banners);
    const first = view.firstBloodSlot >= 0 ? view.fighters[view.firstBloodSlot] : null;
    set("flFirstBlood", first ? first.row.name : "");
    let perfect = false;
    let clutch = false;
    for (let s = Math.max(0, view.bannerSerial - FL_BANNER_CAP); s < view.bannerSerial; s++) {
      const b = view.banners[s % FL_BANNER_CAP];
      if (b.kind === FB_PERFECT) perfect = true;
      else if (b.kind === FB_CLUTCH) clutch = true;
    }
    set("flPerfect", perfect ? "1" : "0");
    set("flClutch", clutch ? "1" : "0");
    set("flFinale", view.finale.from >= 0 && view.timeMs >= view.finale.from && view.timeMs < view.finale.until ? "1" : "0");
    set("flShakes", String(layer.shakes));
    set("flTrails", String(layer.trails));
    set("flTelegraphs", String(layer.telegraphs));
    set("flPlates", layer.platesShown ? "1" : "0");
    set("flDebug", layer.debugOn ? "1" : "0");
    const callouts = layer.callouts;
    if (callouts.size !== this.calloutsSize) {
      this.calloutsSize = callouts.size;
      this.callouts = [...callouts].join(",");
    }
    set("flCallouts", this.callouts);
    // --- fl-overhaul --- (Stage 5) the shows and the story
    const sh = view.show;
    const st = view.story;
    set("flShow", sh.kind);
    set("flMatchIndex", String(sh.matchIndex));
    set("flBout", sh.kind === "series" ? `${Math.min(sh.games + (view.matchOver ? 0 : 1), sh.maxGames)}/${sh.bouts}` : sh.kind === "single" ? "1/1" : `${sh.bout}/${sh.bouts}`);
    set("flRound", sh.kind === "bracket" && sh.round >= 0 ? flRoundShort(sh.rounds, sh.round) : "");
    set("flSeries", sh.kind === "series" || sh.maxGames > 1 ? `${sh.score[0]}-${sh.score[1]}` : "");
    set("flChampion", sh.kind === "bracket" && sh.champion >= 0 ? (sh.entrants[sh.champion]?.row.name ?? "") : "");
    set("flBoss", sh.kind === "boss" ? `${sh.wave}/${sh.waves}` : "");
    set("flWave", sh.kind === "boss" ? String(sh.wave) : "");
    let bossHp = sh.bossHp;
    for (const f of view.fighters) if (f.boss) bossHp = Math.max(0, f.alive ? f.hp : 0);
    set("flBossHp", sh.kind === "boss" ? String(Math.round(10 * bossHp) / 10) : "");
    const oddsOn = st.oddsShown && st.chances.length >= 2; // (what the mode shows: none with a handicap, none under the heavy rules)
    set("flOdds", oddsOn ? st.chances.map((c) => String(Math.round(100 * c))).join(",") : "");
    set("flHcTags", layer.shows.hcTags); // (the BUFFED / NERFED tags the VS card drew this run)
    const flags: string[] = [];
    if (st.perfect) flags.push("perfect");
    if (st.upset) flags.push("upset");
    if (st.comeback) flags.push("comeback");
    if (st.clutch) flags.push("clutch");
    if (st.abilityFinish) flags.push("ability-finish");
    if (st.sudden && st.decided) flags.push("sudden");
    set("flStory", flags.join(","));
    set("flLeadChanges", String(st.leadChanges));
    set("flFinisher", st.finisher);
    set("flCombos", String(st.comboPeak));
    set("flScores", sh.kind === "boss" ? `${sh.wins[0] ?? 0}-${sh.wins[1] ?? 0}` : `${sh.score[0]}-${sh.score[1]}`);
    if (sh.kind === "bracket" && sh.resultSerial !== this.bracketKey) {
      this.bracketKey = sh.resultSerial;
      const parts: string[] = [];
      sh.rounds.forEach((round, r) => {
        for (const b of round) {
          if (b.winner < 0 || b.a < 0 || b.b < 0) continue;
          parts.push(`${flRoundShort(sh.rounds, r)}:${sh.entrants[b.a]?.row.id}v${sh.entrants[b.b]?.row.id}>${sh.entrants[b.winner]?.row.id}`);
        }
      });
      this.bracket = parts.join(",");
    }
    set("flBracket", sh.kind === "bracket" ? this.bracket : "");
    set("flBracketShown", layer.shows.bracketShown ? "1" : "0");
    set("flChampionShown", layer.shows.championShown ? "1" : "0");
    set("flBossBar", layer.shows.bossBarShown ? "1" : "0");
    // --- fl-overhaul --- (Stage 7) the ground layer's peaks (fixed pools scanned in place: no allocation)
    let walls = 0;
    for (const w of view.walls) if (w.active) walls++;
    let traps = 0;
    for (const m of view.minions) if (m.active && m.trap) traps++;
    for (const p of view.projectiles) if (p.active && p.kind === PK_BOMB) traps++;
    if (walls > this.wallsPeak) this.wallsPeak = walls;
    if (traps > this.trapsPeak) this.trapsPeak = traps;
    set("flWalls", String(this.wallsPeak));
    set("flTraps", String(this.trapsPeak));
    // --- fl-overhaul --- (fl-overhaul fix) the boxes' rows and names
    set("flBoxRows", String(layer.boxRows));
    set("flBoxNameFs", layer.boxNameMin > 0 ? (layer.boxNameMin * 1080).toFixed(1) : "");
    set("flBandNameFs", layer.bandNameMin > 0 ? (layer.bandNameMin * 1080).toFixed(1) : ""); // --- low-findings-2 --- (the names band's smallest name, at 1080 px)
    set("flBoxNameSqueeze", layer.boxNameMin > 0 ? layer.boxNameSqueeze.toFixed(3) : "");
    set("flBoxNamesCut", String(layer.boxNamesCut));
    // --- end fl-overhaul ---
    set("flParticles", String(layer.particles)); // --- fl-noir ---
    set("flHitstops", String(layer.hitstops)); // --- fl-heavy ---
  }
}
