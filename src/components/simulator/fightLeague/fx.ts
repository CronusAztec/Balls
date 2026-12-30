import {
  EV_BLINK,
  EV_BLOCK,
  EV_CAST,
  EV_CLASH,
  EV_CUT,
  EV_DAMAGE,
  EV_DODGE,
  EV_FREEZE,
  EV_GRAZE,
  EV_HEAL,
  EV_HEAVY,
  EV_HIT,
  EV_IMMUNE,
  EV_IMPACT,
  EV_INTERRUPT,
  EV_KO,
  EV_LIGHTNING,
  EV_POP,
  EV_SHOCK,
  EV_SLAM,
  EV_TRANSFORM,
  EV_TRAP,
  EV_TURN,
  FL_EVENT_CAP,
  FL_INTRO_MS,
  FL_WALL_AHEAD,
  FL_WALL_LENGTH,
  type FightLeagueView,
  type FlEvent,
  type FlFighter,
} from "@/lib/physics/modes/fightLeague";
import {
  FL_COMBO_MIN,
  FL_COMBO_MS,
  FL_GIANT_COLOR,
  FL_HEAL_COLOR,
  FL_HEAVY_BURST_AGE_MS,
  FL_HEAVY_FLASH_MS,
  FL_HEAVY_WASH_NOIR,
  FL_HEAVY_WASH_REAL_MS,
  FL_CRIT_FRAC,
  FL_HEAVY_FRAC,
  FL_NUMBER_HEAVY_RISE,
  FL_NUMBER_SLAM,
  FL_NUMBER_MS,
  FL_NUMBER_RISE,
  FL_OPENER_MS,
  FL_REFLECT_COLOR,
  flDamageColor,
  flEffectNow,
  flFinaleZoom,
  flHeavyShare,
  flNumberBlow,
  flNumberFs,
  flNumberHeavyMs,
  flNumberPop,
  flNumberSlam,
  flTelegraphProgress,
  flVolleyTicks,
} from "@/lib/physics/modes/fightLeagueFx";
import { flHeavyAbility, type FlEffect, type FlPrimitive } from "@/lib/physics/modes/fightLeagueRoster";
import { headOpen, localDecimals } from "@/lib/recording/headBlock"; // --- plate-redesign ---
import type { FlBodiesPainter } from "./bodies";
import { DEFAULT_FL_SHOW_LABELS, type FlFrame, type FightLeagueLabels } from "./frame";
import { GOLD, INK, flNoirHeavyColor, rimWidth, withAlpha } from "./palette";
import { TWO_PI, hash, makeSprite, polygonPath, starPath, type Sprite } from "./sprites";
import { HEAL_TEXT, MULT_TEXT, damageText, type FlTextStyle } from "./text";

/**
 * --- fl-overhaul --- (Stage 3) Fight League's effects: the event ring's sparks (batched, one path a colour), damage numbers
 * (from the digit atlas: colour tiers, a giant's gold '×N', heals and drains green, reflected damage violet; each pops
 * 1.35 → 1 and rises 0.9 unit, clamped inside the arena), the crit burst, blocks, clashes, grazes, lightning, shockwaves and
 * bursts, cuts, blinks, freezes, pops, slams, traps snapping, transforms, the impact flash, the KO's ghost (it flies on
 * along its last velocity with four afterimages) and its shards, the side callouts (combos, BLOCK, DODGE!, IMMUNE,
 * INTERRUPTED!, CLASH!, the ability's name rising), every primitive's telegraph preview (`FL_PRIM_FX`), the KO finale's
 * speed lines and spotlight, and the ultimates' super flash. Every age runs on the effects' clock (the finale's warp).
 *
 * --- fl-noir --- The hit particles (`FlParticles`, on every stage – white on noir, the stage's palette elsewhere): on every
 * hit a burst of round dots of mixed sizes (big slow puffs and small fast dots), grey square debris chips and a few red and
 * orange sparks; a heavy impact, a bomb's burst and a KO add a smoke cloud of soft circles that expands and fades; a wall slam
 * its dust. A fixed pool of FL_PARTICLE_CAP (512) typed-array slots filled from the event ring as its events appear (the analytic
 * hash seeded by the event's time: the same particles for the same fight at any frame rate), each particle's position a
 * function of its age (no integration, no allocation a frame), drawn as one path a kind – the dots, the chips, each spark
 * colour – and the smoke puffs from the cached glow sprite: a handful of drawImage calls at most.
 *
 * --- fl-heavy --- (Stop The World) The heavy hits (EV_HEAVY): the white wash of the arena (`drawWash()`, before the HP
 * numbers), a white shock ring chased by one accent ring, a cone of speed lines along the hit, the arena rim popping in the
 * attacker's accent, a bigger burst of particles, the CRITICAL! callout (aux 1); the huge damage number (`drawNumber()`: the
 * heavy tier at 2.4× with the attacker's accent as its stroke, slammed in and jittering, every number divided by the noir
 * scale so noir matches the other stages); the KO blowout to the square's edge (`drawKoBlast()`: 24 shards, 8 streaks, the
 * finale's speed lines white on noir and a white iris ring in place of the vignette); the heavy wind-up (`drawTelegraphs()`:
 * three accent rings converging on a fighter whose ability carries a heavy blow, the rim fading toward the accent, the
 * ability's name slammed into the arena's top; `drawArmed()`: the ring over a loaded punch); the lead turn (EV_TURN: the
 * accent sweeping once round the rim, COMEBACK!); the noir opener (`drawOpener()`: the arrival rings, the rim dash completing
 * before FIGHT!, the launch wash – analytic in the frame's clock, no event, no particle). Accents on noir go through
 * `flNoirHeavyColor()` (the fighter's name colour, its title's and disc's; the lightened accent for a near-white one). Everything
 * stays paths, cached sprites and glyph blits: nothing new costs a fillText or a gradient.
 */

/** Simulation ms the effects last. */
const SPARK_MS = 200;
const KO_MS = 1200;
const LIGHTNING_MS = 380;
const SHOCK_MS = 420;
const BURST_FLASH_MS = 80;
const BURST_RING_MS = 300;
const CUT_MS = 320;
const BLINK_MS = 320;
const CAST_MS = 900;
const HEAL_MS = 800;
const POP_MS = 320;
const FREEZE_MS = 420;
const CALLOUT_MS = 650;
const DODGE_MS = 600;
const SLAM_MS = 360;
const TRAP_MS = 420;
const IMPACT_FLASH_MS = 90;
/**
 * --- heavy-rules --- What the house look leaves out here: everything of a blow (houseFx.ts draws the wedges, the chips and the
 * one number off the blows ring, houseFinish.ts the last one), every word and call-out over the arena, a summoned body's going and
 * the dust of a wall (it bends). What is left is the abilities'.
 */
const HOUSE_LEAVES: readonly number[] = [EV_HIT, EV_DAMAGE, EV_IMPACT, EV_HEAVY, EV_TURN, EV_KO, EV_BLOCK, EV_CLASH, EV_GRAZE, EV_IMMUNE, EV_INTERRUPT, EV_DODGE, EV_POP, EV_SLAM, EV_LIGHTNING, EV_SHOCK, EV_BLINK, EV_CAST, EV_FREEZE];
/** --- fl-heavy --- The KO blowout's shards (12 on the lite tier). */
const SHARDS = 24;
const SHARDS_LITE = 12;
/** The ultimates' super flash (ms). */
export const FL_SUPER_FLASH_MS = 450;
/* --- fl-heavy --- (Stop The World) the heavy hits' lengths (effects clock) */
/** The white shock ring and its accent chaser (the chaser starts HEAVY_RING_LAG_MS later). */
const HEAVY_RING_MS = 420;
const HEAVY_RING_LAG_MS = 60;
/** The cone of speed lines along the hit. */
const HEAVY_CONE_MS = 240;
/** The arena rim popping in the attacker's accent. */
export const FL_HEAVY_EDGE_MS = 300;
/** The CRITICAL! callout: from CRIT_FROM_MS (after the huge number's slam) to CRIT_MS, CRIT_FS_UNIT units tall (0.9 read as small print on a phone). */
const CRIT_MS = 700;
const CRIT_FROM_MS = 140;
const CRIT_FS_UNIT = 1.3;
/** The lead turn: the COMEBACK! callout (TURN_FS_UNIT units tall: 0.8 read as small print on a phone) and the accent's sweep round the rim. */
const TURN_MS = 900;
const TURN_FS_UNIT = 1.2;
export const FL_TURN_SWEEP_MS = 600;
/** A lead turn in the same tick as a heavy blow by its attacker: COMEBACK! waits this long (CRITICAL!'s CRIT_MS: it starts as CRITICAL! ends). */
const TURN_LAG_MS = 700;
/** A heavy blow by the same attacker within this of a lead turn is "the same blow" (the sweep waits for the rim pop, COMEBACK! for the number). */
const TURN_NEAR_MS = 50;
/** The super flash ends at the caster's first heavy blow after the cast: its fade (ms). */
const SUPER_FLASH_END_MS = 60;
/**
 * --- fl-heavy --- A cast's blow may carry an earlier time than the cast's own stamp in the same 60 Hz step (a blink strike's hit
 * at its sub-step, the cast at the step's: Raging Demon's 11817 against 11833): "after the cast" allows one step of slack.
 */
const CAST_STEP_SLACK_MS = 17;
/** The heavy wind-up's name: its floor at the 1080 square (px) and its centre line below the arena's top (in font sizes). */
const WINDUP_FLOOR_PX = 48;
const WINDUP_Y = 1.6;
/** The noir opener: the arrival ring, the rim dash (from, to) and the launch wash at FIGHT!. */
const OPENER_RING_MS = 200;
const OPENER_DASH_FROM_MS = 600;
const OPENER_DASH_TO_MS = 1400;
const OPENER_WASH_MS = 60;
/** The heavy wind-up's name: its pop and its fade after the cast (a loaded blow's landing ends it at once). */
const WINDUP_POP_MS = 110;
const WINDUP_FADE_MS = 150;
/** The heavy wind-up's name holds through a loaded punch's ARMED phase for at most this long after the cast. */
const WINDUP_ARMED_MS = 1200;
/** --- fl-heavy --- A heavy blow's smoke puffs start this many victim radii out (soft white glows up to a unit wide: nearer, they hid the disc on the frozen frame). */
const HEAVY_PUFF_R = 1.5;
/** The ARMED label's size (units) over a loaded heavy punch. */
const ARMED_FS_UNIT = 0.8;
/** The wind-up's name stands down while a huge number's top is within this many name heights of the arena's top. */
const WINDUP_CLEAR = 2.5;

/** What a primitive's telegraph preview looks like (the table the renderer and the tests share). */
export interface FlPrimFx {
  /** The preview drawn while the cast telegraphs. */
  preview: "ring" | "aim" | "fan" | "markers" | "frost" | "tether" | "cuts" | "swirl" | "puff" | "motes" | "badge" | "cloud" | "reticle" | "portal" | "mirror" | "lock" | "clock" | "drops" | "ghostWall" | "grow" | "drain" | "aura";
  /** Its colour (null: the caster's accent). */
  color: string | null;
}

/** Every primitive's telegraph look (fire / sustain / end are the events', the statuses' and the beams' own). */
export const FL_PRIM_FX: Readonly<Record<FlPrimitive, FlPrimFx>> = {
  speedBurst: { preview: "aura", color: "#38bdf8" },
  damageBurst: { preview: "aura", color: "#ef4444" },
  attackSpeedBurst: { preview: "aura", color: GOLD },
  invulnerable: { preview: "aura", color: GOLD },
  freezeAll: { preview: "frost", color: "#7dd3fc" },
  choke: { preview: "tether", color: "#a855f7" },
  arenaCuts: { preview: "cuts", color: "#ef4444" },
  beam: { preview: "aim", color: null },
  volley: { preview: "fan", color: null },
  shockwave: { preview: "ring", color: null },
  pull: { preview: "swirl", color: null },
  decoys: { preview: "puff", color: null },
  heal: { preview: "motes", color: FL_HEAL_COLOR },
  fireRing: { preview: "ring", color: "#f97316" },
  giantHit: { preview: "badge", color: FL_GIANT_COLOR },
  lightning: { preview: "markers", color: null },
  confuse: { preview: "cloud", color: "#86efac" },
  blinkStrike: { preview: "reticle", color: null },
  summon: { preview: "portal", color: null },
  reflect: { preview: "mirror", color: null },
  disarm: { preview: "lock", color: "#9ca3af" },
  slowTime: { preview: "clock", color: "#14b8a6" },
  trap: { preview: "drops", color: null },
  wall: { preview: "ghostWall", color: null },
  transform: { preview: "grow", color: null },
  drain: { preview: "drain", color: "#ef4444" },
};

/** The colours the batched sparks group by this frame (reused). */
const SPARK_COLORS: string[] = [];
/** --- fl-heavy --- The huge number's place, reused (no allocation a frame). */
const NUMBER_AT = { y: 0, below: false };
const FAN: number[] = [];

/* ------------------------------------------------------------------ --- fl-noir --- the hit particles */

/** The particle pool's size (the oldest slot is reused when it is full). */
export const FL_PARTICLE_CAP = 512;
const P_DOT = 0;
const P_CHIP = 1;
const P_SPARK = 2;
const P_SPARK2 = 3;
const P_PUFF = 4;

/**
 * The hit particles' pool: typed arrays allocated once, a ring of FL_PARTICLE_CAP slots. A particle is its start, its
 * velocity (world px a second, eased to a stop over its life), its birth (simulation ms), its life (ms), its size (world
 * px) and its kind.
 */
export class FlParticles {
  readonly x0 = new Float32Array(FL_PARTICLE_CAP);
  readonly y0 = new Float32Array(FL_PARTICLE_CAP);
  readonly vx = new Float32Array(FL_PARTICLE_CAP);
  readonly vy = new Float32Array(FL_PARTICLE_CAP);
  readonly born = new Float64Array(FL_PARTICLE_CAP).fill(-Infinity);
  readonly life = new Float32Array(FL_PARTICLE_CAP);
  readonly size = new Float32Array(FL_PARTICLE_CAP);
  readonly kind = new Uint8Array(FL_PARTICLE_CAP);
  private head = 0;
  /** The event serial the pool has read up to. */
  seen = 0;
  /** Particles spawned this run (data-fl-particles). */
  spawned = 0;

  reset(serial: number) {
    this.born.fill(-Infinity);
    this.head = 0;
    this.seen = serial;
    this.spawned = 0;
  }

  spawn(kind: number, x: number, y: number, vx: number, vy: number, born: number, life: number, size: number) {
    const i = this.head;
    this.head = (i + 1) % FL_PARTICLE_CAP;
    this.kind[i] = kind;
    this.x0[i] = x;
    this.y0[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.born[i] = born;
    this.life[i] = life;
    this.size[i] = size;
    this.spawned++;
  }

  /**
   * A burst at (x, y) of `n` round dots (every fourth a big slow puff, the rest small fast dots), `chips` grey square chips
   * and `sparks` red and orange sparks, flying mostly along (dx, dy) within `spread` radians (a full circle without a
   * direction), seeded by `t` (the event's time) and `salt`. --- fl-heavy --- `r0` starts each particle that far out along its
   * own direction (a heavy burst leaves from the victim's rim) and `age0` ms old (born at t − age0: already spread on the
   * frozen frame of a hit stop).
   */
  burst(x: number, y: number, dx: number, dy: number, spread: number, n: number, chips: number, sparks: number, unit: number, t: number, salt: number, r0 = 0, age0 = 0) {
    const base = dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx);
    const full = dx === 0 && dy === 0 ? TWO_PI : spread;
    const born = t - age0;
    for (let q = 0; q < n; q++) {
      const a = base + (hash(q, t + salt) - 0.5) * full;
      const big = q % 4 === 0;
      const sp = big ? (1.5 + 2.5 * hash(q, t + salt + 1)) * unit : (5 + 9 * hash(q, t + salt + 1)) * unit;
      const size = big ? (0.2 + 0.2 * hash(q, t + salt + 2)) * unit : (0.05 + 0.09 * hash(q, t + salt + 2)) * unit;
      this.spawn(P_DOT, x + Math.cos(a) * r0, y + Math.sin(a) * r0, Math.cos(a) * sp, Math.sin(a) * sp, born, big ? 650 + 300 * hash(q, t + salt + 3) : 320 + 260 * hash(q, t + salt + 3), size);
    }
    for (let q = 0; q < chips; q++) {
      const a = base + (hash(q + 40, t + salt) - 0.5) * (full * 1.1);
      const sp = (4 + 5 * hash(q + 40, t + salt + 1)) * unit;
      this.spawn(P_CHIP, x + Math.cos(a) * r0, y + Math.sin(a) * r0, Math.cos(a) * sp, Math.sin(a) * sp, born, 420 + 220 * hash(q + 40, t + salt + 3), (0.09 + 0.08 * hash(q + 40, t + salt + 2)) * unit);
    }
    for (let q = 0; q < sparks; q++) {
      const a = base + (hash(q + 80, t + salt) - 0.5) * (full * 0.9);
      const sp = (7 + 6 * hash(q + 80, t + salt + 1)) * unit;
      this.spawn(q % 2 === 0 ? P_SPARK : P_SPARK2, x + Math.cos(a) * r0, y + Math.sin(a) * r0, Math.cos(a) * sp, Math.sin(a) * sp, born, 260 + 160 * hash(q + 80, t + salt + 3), (0.06 + 0.04 * hash(q + 80, t + salt + 2)) * unit);
    }
  }

  /**
   * A smoke cloud at (x, y): `n` big soft circles (0.5–1 unit, growing to 2.2×) drifting apart slowly, fading over 0.6–0.9 s.
   * --- fl-heavy --- `r0` (at least 0.35 unit) and `age0` as the burst's.
   */
  cloud(x: number, y: number, n: number, unit: number, t: number, salt: number, r0 = 0, age0 = 0) {
    const off = Math.max(0.35 * unit, r0);
    for (let q = 0; q < n; q++) {
      const a = hash(q + 120, t + salt) * TWO_PI;
      const sp = (1.4 + 2.4 * hash(q + 120, t + salt + 1)) * unit;
      this.spawn(P_PUFF, x + Math.cos(a) * off, y + Math.sin(a) * off, Math.cos(a) * sp, Math.sin(a) * sp, t - age0, 600 + 300 * hash(q + 120, t + salt + 3), (0.5 + 0.5 * hash(q + 120, t + salt + 2)) * unit);
    }
  }
}

/** The effects painter of one layer. */
export class FlFxPainter {
  /** Callouts and telegraphs seen this run (data-fl-callouts, data-fl-telegraphs). */
  readonly callouts = new Set<string>();
  telegraphs = 0;
  private readonly seenTelegraph = new Float64Array(8).fill(-1);
  private generation = -1;
  private matchSerial = -1;
  private vignette: Sprite | null = null;
  /** --- fl-noir --- The hit particles. */
  readonly particles = new FlParticles();
  /** --- fl-heavy --- The top of the highest huge number drawn this frame (world y after the zoom punch; Infinity: none). */
  private heavyNumTop = Infinity;

  begin(view: FightLeagueView) {
    if (view.generation !== this.generation) {
      this.generation = view.generation;
      this.callouts.clear();
      this.telegraphs = 0;
      this.seenTelegraph.fill(-1);
      this.particles.reset(0); // (a restart: the ring is read from its start again)
    }
    // a replay rewound (a seek): forget the particles of the events ahead
    if (view.eventSerial < this.particles.seen) this.particles.reset(view.eventSerial);
    // --- fl-overhaul --- (Stage 5) a show's new match: its slots' telegraphs start over
    if (view.matchSerial !== this.matchSerial) {
      this.matchSerial = view.matchSerial;
      this.seenTelegraph.fill(-1);
    }
  }

  /** The effects' age of an event `t` at the frame (the finale's warp applied to both). */
  private age(fr: FlFrame, view: FightLeagueView, t: number): number {
    return fr.fxNow - flEffectNow(view, t);
  }

  /** --- fl-heavy --- Whether a heavy blow (EV_HEAVY) by the fighter in `slot` landed within TURN_NEAR_MS of `t` (a lead turn's or a giant hit's blow). */
  private heavyNear(view: FightLeagueView, slot: number, t: number): boolean {
    const n = Math.min(view.eventSerial, FL_EVENT_CAP);
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if (e.kind === EV_HEAVY && e.src >= 0 && e.src >> 3 === slot && Math.abs(e.t - t) <= TURN_NEAR_MS) return true;
    }
    return false;
  }

  /** --- fl-heavy --- Undoes the frame's zoom punch (the renderer's `zoom()`): the strokes along the rim belong to the plate, which stays still. */
  private unzoom(ctx: CanvasRenderingContext2D, fr: FlFrame) {
    if (fr.zoomK === 1) return;
    ctx.translate(fr.zoomX, fr.zoomY);
    ctx.scale(1 / fr.zoomK, 1 / fr.zoomK);
    ctx.translate(-fr.zoomX, -fr.zoomY);
  }

  /**
   * --- fl-heavy --- `v` (a centre on one axis, before the zoom punch) clamped so that a box reaching `extent` either side of it
   * stays inside [c − half, c + half] once the frame's zoom (`fr.zoomK` about `z`, the renderer's `zoom()`) is applied: the
   * numbers and callouts of the zoomed pass hold their clamp on screen (the centre if the box is wider than the arena).
   */
  private zoomClamp(fr: FlFrame, v: number, c: number, half: number, z: number, extent: number): number {
    const k = fr.zoomK > 0 ? fr.zoomK : 1;
    const lo = z + (c - half - z) / k + extent;
    const hi = z + (c + half - z) / k - extent;
    return lo > hi ? 0.5 * (lo + hi) : Math.max(lo, Math.min(hi, v));
  }

  /** --- fl-heavy --- A fighter's heavy colour: on noir its name colour (`flNoirHeavyColor()`: its title's and disc's), else its accent. */
  private heavyColor(fr: FlFrame, row: { body: string; accent: string }): string {
    return fr.pal.noir ? flNoirHeavyColor(row) : row.accent;
  }

  /**
   * --- fl-heavy --- Where a huge number sits (y, before the zoom): above the victim, its glyphs' bottom a radius clear of the
   * disc's top `topY` (where the disc was when the blow landed) – or below the disc when the room above it (the number at its
   * slam's peak, and CRITICAL! over it for a critical blow) runs past the arena's top; a lethal blow's number (`dead`) on the
   * KO point's side away from the arena's middle – above a KO in the upper half, below one in the lower half – since the final
   * KO! banner takes the other half (cards.ts) and the victim is a ghost flying off. Rising
   * FL_NUMBER_HEAVY_RISE units over `life`, clamped inside the arena after the zoom. `below` says which side (CRITICAL! goes on
   * the far side from the disc).
   */
  private heavyNumberY(fr: FlFrame, view: FightLeagueView, topY: number, R: number, fs: number, pop: number, age: number, life: number, unit: number, critical: boolean, dead: boolean, out: { y: number; below: boolean }) {
    const field = view.field!;
    const half = field.half;
    const top = field.cy - half;
    const rise = FL_NUMBER_HEAVY_RISE * unit * Math.min(1, age / life);
    const room = topY - R - 1.05 * fs * FL_NUMBER_SLAM - (critical ? 2.2 * Math.max(12, CRIT_FS_UNIT * unit) : 0);
    out.below = dead ? topY + R > field.cy : room < top;
    const y = out.below ? topY + 3 * R + 0.55 * fs * pop - rise : topY - R - 0.55 * fs * pop - rise;
    out.y = this.zoomClamp(fr, y, field.cy, half, fr.zoomY, 0.6 * fs * pop);
    return out;
  }

  /** A text callout clamped inside the arena (the display face, upper case, an ink stroke). */
  private callout(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, name: string, text: string, x: number, y: number, size: number, color: string, alpha: number, pop = 1) {
    const field = view.field;
    if (!field || !(alpha > 0)) return;
    const style: FlTextStyle = { role: "display", color, stroke: INK, strokeK: 0.14 };
    const up = text;
    const w = fr.text.width(up, size, style) * pop;
    const half = field.half;
    // (--- fl-heavy --- clamped so it stays inside the arena after the frame's zoom punch, which the pass is drawn under)
    const cx = this.zoomClamp(fr, x, field.cx, half, fr.zoomX, w / 2 + 2);
    const cy = this.zoomClamp(fr, y, field.cy, half, fr.zoomY, 0.7 * size);
    fr.text.draw(ctx, up, cx, cy, size, style, "center", (2 * half - 4) / (fr.zoomK > 0 ? fr.zoomK : 1), alpha, pop);
    this.callouts.add(name);
  }

  /** The telegraph previews of every casting fighter (under the bodies); --- fl-heavy --- a heavy ability's wind-up first. */
  drawTelegraphs(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const now = fr.now;
    for (const f of view.fighters) {
      if (!f.alive || f.telegraphUntil < 0) continue;
      if (f.slot < this.seenTelegraph.length && this.seenTelegraph[f.slot] !== f.telegraphStart) {
        this.seenTelegraph[f.slot] = f.telegraphStart;
        this.telegraphs++;
      }
      const k = flTelegraphProgress(f.telegraphStart, f.telegraphUntil, now);
      const heavy = flHeavyAbility(f.row.ability);
      if (heavy) this.windup(ctx, fr, view, f, k);
      // (a heavy giant hit's '×N' badge would read ×1 beside a share-based blow: the wind-up's rings stand in for it)
      for (const e of f.row.ability.effects) if (!(heavy && e.p === "giantHit")) this.preview(ctx, fr, view, f, e, k, now);
    }
  }

  /**
   * --- fl-heavy --- (Stop The World) The heavy wind-up under a casting fighter whose ability carries a heavy blow: three rings
   * in the caster's accent converging on the disc from 3.5 R to 1.05 R, a third of the telegraph apart, their line growing
   * 0.04 R → 0.12 R (one ring on the lite tier), and the arena rim fading toward the accent (alpha 0.6 k; it snaps back to
   * white at the cast). The disc's own swell and tremble are the bodies painter's; the ability's name is slammed in the
   * unclipped pass (`drawWindupNames()`).
   */
  private windup(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, k: number) {
    const field = view.field!;
    const accent = this.heavyColor(fr, f.row);
    const x = fr.x(f);
    const y = fr.y(f);
    const R = f.r;
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.9;
    const rings = fr.lite ? 1 : 3;
    for (let i = 0; i < rings; i++) {
      const u = Math.max(0, Math.min(1, 3 * k - i));
      ctx.lineWidth = Math.max(1.5, R * (0.04 + 0.08 * u));
      ctx.beginPath();
      ctx.arc(x, y, R * (3.5 - 2.45 * u), 0, TWO_PI);
      ctx.stroke();
    }
    // the rim toward the accent (inside the arena's clip: a stroke of the field shape just inside the rim)
    const lw = Math.max(2, 2 * rimWidth(fr.pal, 2 * (field.fullHalf > 0 ? field.fullHalf : field.half)));
    ctx.globalAlpha = 0.6 * k;
    ctx.lineWidth = lw;
    fieldPath(ctx, field, lw / 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * --- fl-heavy --- The ability's name slammed into the arena's top centre at the telegraph's start of a heavy ability (0.5
   * unit, 0.6 for an ultimate, never under 48 px at the 1080 square), white with the caster's heavy colour as its stroke,
   * popping 1.4 → 1 over 110 ms, held through the telegraph – and through a loaded punch's ARMED phase (a giant hit left after
   * the cast) for up to WINDUP_ARMED_MS – gone the moment its blow lands, else fading 150 ms after the cast. Its centre
   * line sits 1.6 font sizes below the arena's top edge, clear of the heavy rim pop (0.04 side inside the edge). One name at a
   * time: of two heavy wind-ups at once (a four-way, a 3v3) the newest (its telegraph's start, or its cast) is drawn; none while a
   * huge number sits within WINDUP_CLEAR name heights of the arena's top (the number's slam and rest own that band). It is the
   * ability's 'cast' callout (data-fl-callouts), moved from the cast to the wind-up. Unclipped pass, inside the square, without
   * the zoom punch.
   */
  private drawWindupNames(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, unit: number) {
    const field = view.field!;
    const now = fr.now;
    let pick: FlFighter | null = null;
    let pickStart = -Infinity;
    let pickAlpha = 0;
    let pickAge = 0;
    for (const f of view.fighters) {
      if (!f.alive || !flHeavyAbility(f.row.ability)) continue;
      let alpha = 0;
      let age = 0;
      let start = 0;
      if (f.telegraphUntil >= 0 && f.telegraphStart >= 0 && now >= f.telegraphStart) {
        age = now - f.telegraphStart;
        alpha = 1;
        start = f.telegraphStart;
      } else {
        const since = now - f.lastCastMs;
        if (!(since >= 0)) continue;
        age = WINDUP_POP_MS;
        start = f.lastCastMs;
        if (f.giantLeft > 0 && since < WINDUP_ARMED_MS) {
          // ARMED: held until the blow lands, fading over the hold's last WINDUP_FADE_MS
          alpha = Math.min(1, (WINDUP_ARMED_MS - since) / WINDUP_FADE_MS);
        } else {
          // fading from the cast – gone the moment its blow lands (a heavy blow or a giant hit by this fighter after the cast):
          // the held frame belongs to the blow, and the name at the arena's top would meet a huge number pinned there
          if (since >= WINDUP_FADE_MS || this.blowAfter(view, f.slot, f.lastCastMs) >= 0) continue;
          alpha = 1 - since / WINDUP_FADE_MS;
        }
      }
      if (!(alpha > 0) || start < pickStart) continue;
      pick = f;
      pickStart = start;
      pickAlpha = alpha;
      pickAge = age;
    }
    if (!pick) return;
    const ability = pick.row.ability;
    const fs = Math.max((ability.ultimate ? 0.6 : 0.5) * unit, ((WINDUP_FLOOR_PX / 1080) * field.sqSide) / Math.max(1e-6, field.dk || 1) / fr.noirK);
    // a huge number pinned to the arena's top (its top within WINDUP_CLEAR name heights of the edge) owns the band: the name
    // stands down while it is live (drawn over it, the name hid the number's slam and rest in a four-way)
    if (this.heavyNumTop < field.cy - field.half + WINDUP_CLEAR * fs) return;
    const pop = pickAge < WINDUP_POP_MS ? 1.4 - 0.4 * (pickAge / WINDUP_POP_MS) : 1;
    const style: FlTextStyle = { role: "display", color: "#ffffff", stroke: this.heavyColor(fr, pick.row), strokeK: 0.16 };
    ctx.save();
    this.unzoom(ctx, fr);
    fr.text.draw(ctx, ability.name, field.cx, field.cy - field.half + WINDUP_Y * fs, fs, style, "center", 2 * field.half - 4, pickAlpha, pop);
    ctx.restore();
    this.callouts.add("cast");
  }

  /** --- fl-heavy --- When the fighter in `slot` last landed a heavy blow (EV_HEAVY) or a giant hit (EV_DAMAGE aux 1) at or after `from` (−1: none in the ring). */
  private blowAfter(view: FightLeagueView, slot: number, from: number): number {
    const n = Math.min(view.eventSerial, FL_EVENT_CAP);
    let at = -1;
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if ((e.kind === EV_HEAVY || (e.kind === EV_DAMAGE && e.aux === 1)) && e.src >= 0 && e.src >> 3 === slot && e.t >= from - CAST_STEP_SLACK_MS && e.t > at) at = e.t;
    }
    return at;
  }

  /**
   * --- fl-heavy --- ARMED: a fighter carrying a loaded heavy punch (a giant hit left after the cast, until the blow lands or
   * it is KO'd) wears a solid accent ring at 1.3 R pulsing to 1.45 R at 2 Hz from the cast, and its ability's name over its
   * head (ARMED_FS_UNIT 0.8 unit, white on the heavy colour's stroke: at 0.45 unit it read about 6 CSS px on a phone, and past
   * WINDUP_ARMED_MS it is the only name on screen). After the shields, inside the arena's clip.
   */
  drawArmed(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const field = view.field;
    if (!field || view.matchOver) return;
    const unit = Math.max(6, field.side * 0.065);
    const now = fr.now;
    for (const f of view.fighters) {
      if (!f.alive || f.giantLeft <= 0 || f.telegraphUntil >= 0 || !flHeavyAbility(f.row.ability)) continue;
      const x = fr.x(f);
      const y = fr.y(f);
      const R = f.r;
      const since = Math.max(0, now - f.lastCastMs);
      const pulse = 0.5 + 0.5 * Math.sin(TWO_PI * 2 * (since / 1000));
      const accent = this.heavyColor(fr, f.row);
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(3, 0.14 * R);
      ctx.beginPath();
      ctx.arc(x, y, R * (1.3 + 0.15 * pulse), 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
      const style: FlTextStyle = { role: "display", color: "#ffffff", stroke: accent, strokeK: 0.14 };
      const lfs = Math.max(8, ARMED_FS_UNIT * unit);
      fr.text.draw(ctx, f.row.ability.name, x, y - 1.6 * R - 0.6 * lfs, lfs, style, "center", Math.max(6 * R, 9 * lfs), 0.95);
      this.callouts.add("armed");
    }
  }

  private preview(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, e: FlEffect, k: number, now: number) {
    const fx = FL_PRIM_FX[e.p];
    const color = fx.color ?? f.row.accent;
    const x = fr.x(f);
    const y = fr.y(f);
    const r = f.r;
    const field = view.field!;
    ctx.save();
    ctx.lineCap = "round";
    switch (fx.preview) {
      case "ring": {
        // a dashed radius ring filling in, then the flash (the event)
        const R = "radius" in e && typeof e.radius === "number" ? e.radius * r : f.telegraphArea > 0 ? f.telegraphArea : 3 * r;
        ctx.globalAlpha = 0.12 * k;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.55 + 0.35 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.08 * r);
        ctx.setLineDash([0.4 * r, 0.3 * r]);
        ctx.beginPath();
        ctx.arc(x, y, R, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = Math.max(2, 0.14 * r);
        ctx.beginPath();
        ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + k * TWO_PI);
        ctx.stroke();
        break;
      }
      case "aim": {
        // the aim line to the edge and a charging orb in the hand
        const a = Math.atan2(f.castY - y, f.castX - x);
        const len = 2 * field.side;
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, 0.06 * r);
        ctx.setLineDash([0.3 * r, 0.25 * r]);
        ctx.lineDashOffset = -now / 25;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 1.2 * r, y + Math.sin(a) * 1.2 * r);
        ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
        ctx.setLineDash([]);
        fr.glow.draw(ctx, color, x + Math.cos(a) * 1.25 * r, y + Math.sin(a) * 1.25 * r, (0.5 + 0.7 * k) * r, 0.85);
        break;
      }
      case "fan": {
        const n = "n" in e && typeof e.n === "number" ? e.n : 3;
        const spread = "spread" in e && typeof e.spread === "number" ? e.spread : 30;
        flVolleyTicks(Math.min(12, n), spread, Math.atan2(f.castY - y, f.castX - x), FAN);
        ctx.globalAlpha = 0.5 + 0.4 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.08 * r);
        ctx.beginPath();
        for (const a of FAN) {
          ctx.moveTo(x + Math.cos(a) * 1.5 * r, y + Math.sin(a) * 1.5 * r);
          ctx.lineTo(x + Math.cos(a) * (1.5 + 0.9 * k) * r, y + Math.sin(a) * (1.5 + 0.9 * k) * r);
        }
        ctx.stroke();
        break;
      }
      case "markers":
        // a dark marker over every foe (the bolt lands there)
        for (const o of view.fighters) {
          if (!o.alive || o.team === f.team) continue;
          const ox = fr.x(o);
          const oy = fr.y(o);
          ctx.globalAlpha = 0.25 + 0.3 * k;
          ctx.fillStyle = INK;
          ctx.beginPath();
          ctx.ellipse(ox, oy, 1.3 * o.r, 0.65 * o.r, 0, 0, TWO_PI);
          ctx.fill();
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.5, 0.08 * o.r);
          ctx.beginPath();
          ctx.arc(ox, oy - (2.4 - 1.0 * k) * o.r, 0.35 * o.r, 0, TWO_PI);
          ctx.stroke();
        }
        break;
      case "frost": {
        // frost creeping in from the rim
        const band = (0.05 + 0.18 * k) * field.side;
        ctx.globalAlpha = 0.18 + 0.2 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = band;
        ctx.beginPath();
        if (field.kind === "circle") ctx.arc(field.cx, field.cy, field.half - band / 2, 0, TWO_PI);
        else ctx.rect(field.cx - field.half + band / 2, field.cy - field.half + band / 2, 2 * field.half - band, 2 * field.half - band);
        ctx.stroke();
        break;
      }
      case "tether": {
        const o = nearestFoe(view, f, fr);
        if (!o) break;
        const ox = fr.x(o);
        const oy = fr.y(o);
        ctx.globalAlpha = 0.5 + 0.4 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, (0.06 + 0.1 * k) * r);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(ox, oy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ox, oy, o.r * (2 - 0.85 * k), 0, TWO_PI);
        ctx.stroke();
        break;
      }
      case "swirl": {
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.08 * r);
        for (let q = 0; q < 3; q++) {
          const a0 = now / 200 + (q * TWO_PI) / 3;
          ctx.beginPath();
          ctx.arc(x, y, (1.6 + 0.4 * q) * r, a0, a0 + 1.6);
          ctx.stroke();
        }
        for (const o of view.fighters) {
          if (!o.alive || o.team === f.team) continue;
          ctx.globalAlpha = 0.25 * k;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(fr.x(o), fr.y(o));
          ctx.stroke();
        }
        break;
      }
      case "puff":
      case "cloud": {
        ctx.globalAlpha = 0.3 + 0.3 * k;
        ctx.fillStyle = color;
        for (let q = 0; q < 4; q++) {
          const a = (q * TWO_PI) / 4 + now / 300;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 0.8 * r, y - (fx.preview === "cloud" ? 1.3 * r : 0) + Math.sin(a) * 0.5 * r, (0.35 + 0.25 * k) * r, 0, TWO_PI);
          ctx.fill();
        }
        break;
      }
      case "motes":
        ctx.fillStyle = color;
        for (let q = 0; q < 6; q++) {
          const u = ((now / 900 + hash(q, f.slot)) % 1 + 1) % 1;
          ctx.globalAlpha = 0.8 * (1 - u);
          ctx.beginPath();
          ctx.arc(x + (hash(q, f.slot + 3) - 0.5) * 1.8 * r, y + r - u * 2.4 * r, 0.12 * r, 0, TWO_PI);
          ctx.fill();
        }
        break;
      case "badge": {
        const mult = "mult" in e && typeof e.mult === "number" ? Math.round(e.mult) : 2;
        fr.glow.draw(ctx, color, x, y, 1.9 * r, 0.35 + 0.3 * k);
        fr.text.number(ctx, MULT_TEXT[Math.max(0, Math.min(99, mult))], x, y - 1.7 * r, 0.7 * r, color, INK, "center", 0.6 + 0.4 * k);
        break;
      }
      case "reticle": {
        const o = nearestFoe(view, f, fr);
        if (!o) break;
        const ox = fr.x(o);
        const oy = fr.y(o);
        const R = o.r * (2.2 - 0.9 * k);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.08 * o.r);
        ctx.beginPath();
        ctx.arc(ox, oy, R, 0, TWO_PI);
        for (let q = 0; q < 4; q++) {
          const a = (q * Math.PI) / 2 + now / 400;
          ctx.moveTo(ox + Math.cos(a) * 0.6 * R, oy + Math.sin(a) * 0.6 * R);
          ctx.lineTo(ox + Math.cos(a) * 1.25 * R, oy + Math.sin(a) * 1.25 * R);
        }
        ctx.stroke();
        break;
      }
      case "portal": {
        const a = Math.atan2(f.castY - y, f.castX - x);
        const px = x + Math.cos(a) * 1.9 * r;
        const py = y + Math.sin(a) * 1.9 * r;
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.12 * r);
        ctx.beginPath();
        ctx.ellipse(px, py, (0.3 + 0.9 * k) * r, (0.15 + 0.4 * k) * r, a + Math.PI / 2, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case "mirror":
        ctx.globalAlpha = 0.25 + 0.6 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.1 * r);
        polygonPath(ctx, x, y, (1.8 - 0.5 * k) * r, 6, now / 300);
        ctx.stroke();
        break;
      case "lock": {
        const o = nearestFoe(view, f, fr);
        if (!o) break;
        const ox = fr.x(o) + 1.1 * o.r;
        const oy = fr.y(o) - 1.1 * o.r;
        ctx.globalAlpha = 0.5 + 0.5 * k;
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = Math.max(1.5, 0.12 * o.r);
        ctx.beginPath();
        ctx.moveTo(ox - 0.3 * o.r, oy - 0.3 * o.r);
        ctx.lineTo(ox + 0.3 * o.r, oy + 0.3 * o.r);
        ctx.moveTo(ox + 0.3 * o.r, oy - 0.3 * o.r);
        ctx.lineTo(ox - 0.3 * o.r, oy + 0.3 * o.r);
        ctx.stroke();
        break;
      }
      case "clock": {
        // a radial clock wipe round the caster
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, 2.4 * r, -Math.PI / 2, -Math.PI / 2 + k * TWO_PI);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, 0.06 * r);
        ctx.beginPath();
        for (let q = 0; q < 12; q++) {
          const a = (q * TWO_PI) / 12;
          ctx.moveTo(x + Math.cos(a) * 2.2 * r, y + Math.sin(a) * 2.2 * r);
          ctx.lineTo(x + Math.cos(a) * 2.5 * r, y + Math.sin(a) * 2.5 * r);
        }
        ctx.stroke();
        break;
      }
      case "drops": {
        // where the traps fall: small rings behind the caster
        ctx.globalAlpha = 0.5 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, 0.06 * r);
        const back = Math.atan2(-(f.vy || 0), -(f.vx || 1));
        for (let q = 1; q <= 3; q++) {
          ctx.beginPath();
          ctx.arc(x + Math.cos(back) * 1.4 * q * r, y + Math.sin(back) * 1.4 * q * r, 0.35 * r, 0, TWO_PI);
          ctx.stroke();
        }
        break;
      }
      case "ghostWall": {
        // the wall's ghost outline where it rises (2 R ahead, across the line to the nearest foe)
        const o = nearestFoe(view, f, fr);
        const a = o ? Math.atan2(fr.y(o) - y, fr.x(o) - x) : f.aim;
        const cx = x + Math.cos(a) * FL_WALL_AHEAD * r;
        const cy = y + Math.sin(a) * FL_WALL_AHEAD * r;
        const len = "length" in e && typeof e.length === "number" ? e.length : FL_WALL_LENGTH;
        const half = 0.5 * len * r;
        const px = -Math.sin(a);
        const py = Math.cos(a);
        ctx.globalAlpha = 0.35 + 0.35 * k;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, 0.3 * r);
        ctx.setLineDash([0.35 * r, 0.25 * r]);
        ctx.beginPath();
        ctx.moveTo(cx + px * half, cy + py * half);
        ctx.lineTo(cx - px * half, cy - py * half);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      case "grow": {
        const size = "size" in e && typeof e.size === "number" ? e.size : 1.4;
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.08 * r);
        ctx.setLineDash([0.3 * r, 0.2 * r]);
        ctx.beginPath();
        ctx.arc(x, y, r * (1 + (size - 1) * k), 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      case "drain": {
        const o = nearestFoe(view, f, fr);
        if (!o) break;
        ctx.globalAlpha = 0.3 + 0.3 * k;
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = Math.max(1, 0.08 * r);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(fr.x(o), fr.y(o));
        ctx.stroke();
        ctx.strokeStyle = FL_HEAL_COLOR;
        ctx.setLineDash([0.3 * r, 0.3 * r]);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      case "cuts":
        // the cuts' dashed lines are the scheduled tasks' (drawn with them); a glint on the caster
        fr.glow.draw(ctx, color, x, y, 1.6 * r, 0.3 + 0.3 * k);
        break;
      default:
        fr.glow.draw(ctx, color, x, y, 1.8 * r, 0.3 + 0.35 * k);
        break;
    }
    ctx.restore();
  }

  /**
   * The KO finale inside the arena: the speed lines converging on the KO point (0–600 ms; --- fl-heavy --- in the stage's
   * streak colour, white on noir) and the spotlight vignette (--- fl-heavy --- on noir a white iris ring closing on the KO
   * point instead: a 30 % darkening is invisible on black).
   */
  drawFinale(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const fin = view.finale;
    const field = view.field;
    if (!field || !(fin.from >= 0)) return;
    const ms = fr.now - fin.from;
    const total = fin.until - fin.from;
    if (!(ms >= 0) || ms >= total) return;
    const fade = ms < 150 ? ms / 150 : ms > total - 250 ? Math.max(0, (total - ms) / 250) : 1;
    if (fr.pal.noir) {
      // the iris: a thin white ring closing from 1.6 to 1.0 × the arena's half over 600 ms (--- fl-heavy ---)
      const u = Math.min(1, ms / 600);
      const k = u * u * (3 - 2 * u);
      ctx.save();
      ctx.globalAlpha = 0.35 * fade;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, 0.004 * field.side);
      ctx.beginPath();
      ctx.arc(fin.x, fin.y, (1.6 - 0.6 * k) * field.half, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    } else {
      // the spotlight: the rest darkened by 30 % (a cached sprite – its gradient built once)
      const v = this.vignetteSprite();
      if (v) {
        const R = 1.6 * field.side;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.drawImage(v.canvas, fin.x - R, fin.y - R, 2 * R, 2 * R);
        ctx.restore();
      }
    }
    if (ms < 600) {
      const t = ms / 600;
      ctx.save();
      ctx.globalAlpha = 0.7 * (1 - t);
      ctx.strokeStyle = fr.pal.fx.streak;
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(1.5, 0.008 * field.side);
      ctx.beginPath();
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TWO_PI + 0.2 * hash(k, 41);
        const r0 = (1.1 - 0.5 * t) * field.side;
        const r1 = r0 - (0.25 + 0.2 * hash(k, 42)) * field.side * (1 - 0.5 * t);
        ctx.moveTo(fin.x + Math.cos(a) * r0, fin.y + Math.sin(a) * r0);
        ctx.lineTo(fin.x + Math.cos(a) * r1, fin.y + Math.sin(a) * r1);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  /** The finale's push-in scale at `now` (1 outside it). */
  zoomAt(view: FightLeagueView, now: number): number {
    const fin = view.finale;
    if (!(fin.from >= 0)) return 1;
    return flFinaleZoom(now - fin.from, fin.until - fin.from);
  }

  private vignetteSprite(): Sprite | null {
    if (this.vignette) return this.vignette;
    this.vignette = makeSprite({ x0: -1, y0: -1, x1: 1, y1: 1 }, 256, (g) => {
      const grad = g.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      grad.addColorStop(0, "rgba(11, 11, 15, 0)");
      grad.addColorStop(0.22, "rgba(11, 11, 15, 0)");
      grad.addColorStop(0.55, "rgba(11, 11, 15, 0.3)");
      grad.addColorStop(1, "rgba(11, 11, 15, 0.3)");
      g.fillStyle = grad;
      g.fillRect(-1, -1, 2, 2);
    });
    return this.vignette;
  }

  /** The KO'd fighters' ghosts: flying on along their last velocity with four afterimages (inside the arena's clip). */
  drawKoGhosts(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, bodies: FlBodiesPainter) {
    const n = Math.min(view.eventSerial, FL_EVENT_CAP);
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if (e.kind !== EV_KO) continue;
      const age = this.age(fr, view, e.t);
      if (!(age >= 0) || age >= KO_MS) continue;
      const f = view.fighters[e.slot];
      if (!f) continue;
      const t = age / KO_MS;
      const ghosts = fr.lite ? 1 : 5;
      for (let q = ghosts - 1; q >= 0; q--) {
        const s = Math.max(0, age - 45 * q) / 1000;
        const d = s * (1 - s / 2.6);
        const gx = e.x + e.x2 * d;
        const gy = e.y + e.y2 * d;
        if (this.quiet) bodies.drawFlatAt(ctx, f.row, gx, gy, f.r * (1 - 0.15 * t), (q === 0 ? 0.75 : 0.22 - 0.04 * q) * (1 - t)); // --- plate-redesign ---
        else bodies.drawBodyAt(ctx, fr, f.row, gx, gy, f.r * (1 - 0.15 * t), fr.px, q === 0 ? 0 : 2, (q === 0 ? 0.75 : 0.22 - 0.04 * q) * (1 - t));
      }
    }
  }

  /** --- fl-noir --- Reads the events the pool has not seen and spawns their particles (the lite tier spawns about half). */
  private spawnParticles(fr: FlFrame, view: FightLeagueView, unit: number) {
    const P = this.particles;
    const from = Math.max(P.seen, view.eventSerial - FL_EVENT_CAP);
    const k = fr.lite ? 0.5 : 1;
    for (let s = from; s < view.eventSerial; s++) {
      const e = view.events[s % FL_EVENT_CAP];
      switch (e.kind) {
        case EV_HIT: {
          const heavy = e.value >= 10;
          // (--- fl-heavy --- a heavy blow's burst at the contact point starts FL_HEAVY_BURST_AGE_MS old: on the frozen frame of its
          // hit stop it is already spreading, not a blob on the victim's rim; its smoke is the heavy hit's own, away from the disc)
          const blow = heavy && this.heavyNear(view, e.slot, e.t);
          P.burst(e.x, e.y, e.x2, e.y2, 2.8, Math.round(k * (26 + Math.min(34, 1.6 * e.value))), Math.round(k * (heavy ? 10 : 6)), Math.round(k * (heavy ? 6 : 3)), unit, e.t, e.slot, 0, blow ? FL_HEAVY_BURST_AGE_MS : 0);
          if (heavy && !blow) P.cloud(e.x, e.y, Math.round(k * 6), unit, e.t, 3);
          break;
        }
        case EV_IMPACT:
          if (e.value === 1) {
            // (--- fl-heavy --- on a heavy blow from round the victim and FL_HEAVY_BURST_AGE_MS old, like the heavy burst: centred
            // on the victim at age 0 its puffs hid the disc for the whole frozen frame)
            const victim = view.fighters[e.slot];
            const heavy = !!victim && e.src >= 0 && this.heavyNear(view, e.src >> 3, e.t);
            const R = heavy ? victim.r : 0;
            const age0 = heavy ? FL_HEAVY_BURST_AGE_MS : 0;
            P.cloud(e.x, e.y, Math.round(k * 10), unit, e.t, 7, HEAVY_PUFF_R * R, age0);
            P.burst(e.x, e.y, 0, 0, 0, Math.round(k * 22), Math.round(k * 8), Math.round(k * 4), unit, e.t, 11, R, age0);
          }
          break;
        case EV_KO:
          P.cloud(e.x, e.y, Math.round(k * 12), unit, e.t, 13);
          P.burst(e.x, e.y, 0, 0, 0, Math.round(k * 64), Math.round(k * 14), Math.round(k * 10), unit, e.t, 17);
          break;
        case EV_SLAM: {
          const d = Math.hypot(e.x2, e.y2) || 1;
          P.burst(e.x, e.y, -e.x2 / d, -e.y2 / d, 2.2, Math.round(k * 16), Math.round(k * 5), 0, unit, e.t, 19);
          break;
        }
        case EV_SHOCK:
          if (e.aux === 1) {
            P.cloud(e.x, e.y, Math.round(k * 8), unit, e.t, 23);
            P.burst(e.x, e.y, 0, 0, 0, Math.round(k * 28), Math.round(k * 10), Math.round(k * 6), unit, e.t, 29);
          }
          break;
        case EV_CLASH:
          P.burst(e.x, e.y, 0, 0, 0, Math.round(k * 16), 0, Math.round(k * 4), unit, e.t, 31);
          break;
        case EV_HEAVY: {
          // --- fl-heavy --- on top of the hit's own burst: 44 dots, 14 chips, 12 sparks along the hit and an 8-puff cloud (the
          // lethal blow's cloud is EV_KO's); a lethal chip under the heavy share gets none (its zoom and shake are enough). They
          // leave from the victim's rim (the puffs from HEAVY_PUFF_R × R), FL_HEAVY_BURST_AGE_MS old: on the frozen frame they
          // are already spread off its disc
          const f = view.fighters[e.slot];
          if (!f || flHeavyShare(e.value, f.maxHp) < FL_HEAVY_FRAC) break;
          P.burst(e.x, e.y, e.x2, e.y2, 1.6, Math.round(k * 44), Math.round(k * 14), Math.round(k * 12), unit, e.t, 37, f.r, FL_HEAVY_BURST_AGE_MS);
          if (e.aux !== 2) P.cloud(e.x, e.y, Math.round(k * 8), unit, e.t, 41, HEAVY_PUFF_R * f.r, FL_HEAVY_BURST_AGE_MS);
          break;
        }
        default:
          break;
      }
    }
    P.seen = view.eventSerial;
  }

  /**
   * --- fl-heavy --- (Stop The World) The white wash under a heavy hit: the arena shape filled white at FL_HEAVY_WASH_NOIR 0.55
   * on noir (0.45 on lilac, night and theme) × (1 − t)². On the page it runs on the page's real clock from the camera's cue
   * (`fr.heavyStopMs`, over FL_HEAVY_WASH_REAL_MS 50 real ms: the effects clock all but stops in the dip, which held a 0.3 wash
   * for the whole frozen frame, a flat grey arena), so the frozen frame flashes and ends on a dark arena under the white ring,
   * the cone and the number; without the page's camera (no dip: the effects clock is real time) over FL_HEAVY_FLASH_MS on the
   * effects clock, the strongest of the live heavy hits. 0.3 over FL_HEAVY_FLASH_MS under reduced motion or with Impact Frames
   * off. Drawn in the unclipped pass before the HP numbers (so they stay readable); none while the ink flip has the arena white
   * already.
   */
  drawWash(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const field = view.field;
    if (!field || fr.flip) return;
    const n = Math.min(view.eventSerial, FL_EVENT_CAP);
    let best = 0;
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if (e.kind !== EV_HEAVY) continue;
      const age = this.age(fr, view, e.t);
      if (!(age >= 0) || age >= FL_HEAVY_FLASH_MS) continue;
      const u = 1 - age / FL_HEAVY_FLASH_MS;
      if (u * u > best) best = u * u;
    }
    if (!(best > 0)) return;
    const soft = !!fr.o?.reducedMotion || view.settings.impact === false;
    if (!soft && Number.isFinite(fr.heavyStopMs)) {
      // the page's real clock from the camera's latest cue (a live heavy hit is on the effects clock above)
      const u = 1 - fr.heavyStopMs / FL_HEAVY_WASH_REAL_MS;
      best = u > 0 ? u * u : 0;
      if (!(best > 0)) return;
    }
    const peak = soft ? 0.3 : fr.pal.noir ? FL_HEAVY_WASH_NOIR : 0.45;
    ctx.save();
    ctx.globalAlpha = peak * best;
    ctx.fillStyle = "#ffffff";
    fieldPath(ctx, field);
    ctx.fill();
    ctx.restore();
  }

  /**
   * --- fl-heavy --- The noir opener (noir only, the match's intro, analytic in `fr.openerAge`; no event, no particle): the
   * discs slide in (the renderer offsets where they are drawn) and arrive on the first tick cue with a white ring 0.4 → 1.6 R
   * over 200 ms; from 600 to 1400 ms a white dash three rim widths wide grows clockwise round the rim from the top-left
   * corner, so the square completes right before FIGHT!; at FIGHT! a 60 ms white wash of the arena (0.35 → 0) under the
   * banner. Unclipped pass.
   */
  /** --- plate-redesign --- The house look: no dash round the rim and no wash of the arena at the launch (the frame is the look's, struck once as the run starts). */
  quiet = false;
  drawOpener(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const field = view.field;
    const age = fr.openerAge;
    if (!field || !fr.pal.noir || !Number.isFinite(age) || age < FL_OPENER_MS || age >= FL_INTRO_MS + OPENER_WASH_MS) return;
    ctx.save();
    if (age < FL_OPENER_MS + OPENER_RING_MS) {
      const u = (age - FL_OPENER_MS) / OPENER_RING_MS;
      ctx.globalAlpha = 0.9 * (1 - u);
      ctx.strokeStyle = "#ffffff";
      ctx.beginPath();
      let lw = 2;
      for (const f of view.fighters) {
        if (!f.alive) continue;
        const R = f.r * ((this.quiet ? 1 : 0.4) + 1.2 * u); // (--- plate-redesign --- the house look: from the disc's rim, not over its number)
        lw = Math.max(lw, 0.1 * f.r * (1 - u));
        ctx.moveTo(fr.x(f) + R, fr.y(f));
        ctx.arc(fr.x(f), fr.y(f), R, 0, TWO_PI);
      }
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    if (age >= OPENER_DASH_FROM_MS && age < OPENER_DASH_TO_MS && !this.quiet) {
      const k = (age - OPENER_DASH_FROM_MS) / (OPENER_DASH_TO_MS - OPENER_DASH_FROM_MS);
      const half = field.fullHalf > 0 ? field.fullHalf : field.half;
      const rim = rimWidth(fr.pal, 2 * half);
      const P = perimeter(field, -rim / 2);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3 * rim;
      ctx.setLineDash([Math.max(0.001, k * P), P]);
      ctx.lineDashOffset = 0;
      fieldPath(ctx, field, -rim / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (age >= FL_INTRO_MS && !this.quiet) {
      ctx.globalAlpha = 0.35 * (1 - (age - FL_INTRO_MS) / OPENER_WASH_MS);
      ctx.fillStyle = "#ffffff";
      fieldPath(ctx, field);
      ctx.fill();
    }
    ctx.restore();
  }

  /** --- fl-noir --- Draws the live particles: the dots, the chips and each spark colour as one path, the smoke puffs from the glow sprite. */
  private drawParticles(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const P = this.particles;
    const fx = fr.pal.fx;
    ctx.save();
    // the puffs first (under the dots), then the chips, the dots and the sparks
    for (let i = 0; i < FL_PARTICLE_CAP; i++) {
      if (P.kind[i] !== P_PUFF || P.born[i] === -Infinity) continue;
      const age = this.age(fr, view, P.born[i]);
      const life = P.life[i];
      if (!(age >= 0) || age >= life) continue;
      const t = age / life;
      const u = (age / 1000) * (1 - 0.5 * t);
      fr.glow.draw(ctx, fx.smoke, P.x0[i] + P.vx[i] * u, P.y0[i] + P.vy[i] * u, P.size[i] * (1 + 1.2 * t), 0.55 * (1 - t) * (1 - t));
    }
    ctx.fillStyle = fx.chip;
    ctx.beginPath();
    let any = false;
    for (let i = 0; i < FL_PARTICLE_CAP; i++) {
      if (P.kind[i] !== P_CHIP || P.born[i] === -Infinity) continue;
      const age = this.age(fr, view, P.born[i]);
      const life = P.life[i];
      if (!(age >= 0) || age >= life) continue;
      const t = age / life;
      const u = (age / 1000) * (1 - 0.5 * t);
      const x = P.x0[i] + P.vx[i] * u;
      const y = P.y0[i] + P.vy[i] * u;
      const h = P.size[i] * (1 - 0.4 * t);
      const a = hash(i, 5) * TWO_PI + 6 * t;
      const c = Math.cos(a) * h;
      const sn = Math.sin(a) * h;
      ctx.moveTo(x + c, y + sn);
      ctx.lineTo(x - sn, y + c);
      ctx.lineTo(x - c, y - sn);
      ctx.lineTo(x + sn, y - c);
      ctx.closePath();
      any = true;
    }
    if (any) {
      ctx.globalAlpha = 0.9;
      ctx.fill();
    }
    for (const [kind, color] of [
      [P_DOT, fx.dot],
      [P_SPARK, fx.spark],
      [P_SPARK2, fx.spark2],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      let drawn = false;
      let fading = false;
      for (let i = 0; i < FL_PARTICLE_CAP; i++) {
        if (P.kind[i] !== kind || P.born[i] === -Infinity) continue;
        const age = this.age(fr, view, P.born[i]);
        const life = P.life[i];
        if (!(age >= 0) || age >= life) continue;
        const t = age / life;
        const u = (age / 1000) * (1 - 0.5 * t);
        const x = P.x0[i] + P.vx[i] * u;
        const y = P.y0[i] + P.vy[i] * u;
        // a dot shrinks over its last third (the path is one fill: the fade is in the size)
        const r = P.size[i] * (t > 0.66 ? (1 - t) / 0.34 : 1);
        if (!(r > 0.2)) continue;
        if (t > 0.66) fading = true;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TWO_PI);
        drawn = true;
      }
      if (drawn) {
        ctx.globalAlpha = fading ? 0.92 : 1;
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * --- fl-noir --- The hit particles, spawned from the events as they appear and drawn under the sparks and the numbers;
   * --- fl-heavy --- the renderer draws them before the HP numbers (the heavy burst hid the victim's digits on the held frame).
   */
  drawParticleLayer(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView) {
    const field = view.field;
    if (!field) return;
    this.spawnParticles(fr, view, Math.max(6, field.side * 0.065));
    this.drawParticles(ctx, fr, view);
  }

  /** The effects of the event ring, over the rim (numbers, sparks, callouts), on the effects' clock. */
  drawEvents(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, labels: FightLeagueLabels) {
    const field = view.field!;
    const house = fr.house; // --- heavy-rules --- (the house look: the abilities alone, HOUSE_LEAVES)
    this.heavyNumTop = Infinity;
    const n = Math.min(view.eventSerial, FL_EVENT_CAP);
    const unit = Math.max(6, field.side * 0.065);
    const numbers = view.settings.dmgNumbers !== false;
    const smallFs = Math.max(8, 0.36 * unit);
    // the sparks of the hits: one path a colour
    SPARK_COLORS.length = 0;
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if (e.kind !== EV_HIT || house) continue;
      const age = this.age(fr, view, e.t);
      if (!(age >= 0) || age >= SPARK_MS) continue;
      if (!SPARK_COLORS.includes(e.color)) SPARK_COLORS.push(e.color);
    }
    if (SPARK_COLORS.length > 0) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.9;
      for (const color of SPARK_COLORS) {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 0.07 * unit);
        ctx.beginPath();
        for (let k = 0; k < n; k++) {
          const e = view.events[k];
          if (e.kind !== EV_HIT || e.color !== color) continue;
          const age = this.age(fr, view, e.t);
          if (!(age >= 0) || age >= SPARK_MS) continue;
          const t = age / SPARK_MS;
          const R = (0.25 + 0.6 * t) * unit * (0.7 + Math.min(0.8, e.value / 20));
          const inner = (0.35 + 0.5 * t) * R;
          const base = Math.atan2(e.y2, e.x2);
          for (let q = 0; q < 8; q++) {
            // sparks fly mostly along the hit (its direction in x2, y2)
            const a = base + ((q - 3.5) / 3.5) * 1.3 + hash(q, e.t) * 0.3;
            ctx.moveTo(e.x + Math.cos(a) * inner, e.y + Math.sin(a) * inner);
            ctx.lineTo(e.x + Math.cos(a) * R, e.y + Math.sin(a) * R);
          }
        }
        ctx.stroke();
      }
      // the white cores of every hit, one path
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const e = view.events[k];
        if (e.kind !== EV_HIT) continue;
        const age = this.age(fr, view, e.t);
        if (!(age >= 0) || age >= SPARK_MS) continue;
        const rr = 0.22 * unit * (1 - age / SPARK_MS);
        ctx.moveTo(e.x + rr, e.y);
        ctx.arc(e.x, e.y, rr, 0, TWO_PI);
      }
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if (house && HOUSE_LEAVES.includes(e.kind)) continue;
      const age = this.age(fr, view, e.t);
      if (!(age >= 0)) continue;
      switch (e.kind) {
        case EV_DAMAGE: {
          if (!numbers) break;
          // --- fl-heavy --- the heavy tier (the largest one-step blow merged into it a share of the foe's maximum HP: never two
          // merged sub-heavy blows) lives flNumberHeavyMs() (shorter with three fighters or more)
          const victim = view.fighters[e.slot];
          const heavy = flHeavyShare(flNumberBlow(e.value, e.y2), victim ? victim.maxHp : 100) >= FL_HEAVY_FRAC;
          if (age < (heavy ? flNumberHeavyMs(view.fighters.length) : FL_NUMBER_MS)) this.drawNumber(ctx, fr, view, e, k, age, unit, heavy);
          // a giant hit's crit burst: an 8-point starburst and a ring at 1.6 × (not on a heavy blow: its shock ring and cone
          // stand in, in the attacker's one colour, and the victim's HP digits stay readable on the held frame)
          if (e.aux === 1 && age < 260 && !heavy) {
            const t = age / 260;
            const f = view.fighters[e.slot];
            const R = (f ? f.r : unit) * (1 + 0.6 * t) * 1.6;
            ctx.globalAlpha = 1 - t;
            ctx.fillStyle = FL_GIANT_COLOR;
            starPath(ctx, e.x, e.y + (f ? f.r : 0), 0.9 * R, 0.35 * R, 8, hash(k, e.t));
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(2, 0.1 * unit);
            ctx.beginPath();
            ctx.arc(e.x, e.y + (f ? f.r : 0), R, 0, TWO_PI);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          break;
        }
        case EV_HEAL: {
          if (age >= HEAL_MS || !numbers) break;
          const t = age / HEAL_MS;
          const fs = Math.max(10, 0.55 * unit);
          const text = HEAL_TEXT[Math.min(HEAL_TEXT.length - 1, Math.max(0, Math.round(e.value)))] ?? `+${Math.round(e.value)}`;
          const y = Math.max(field.cy - field.half + 0.6 * fs, e.y - 0.5 * unit - 0.8 * unit * t);
          fr.text.number(ctx, text, clampX(field, e.x, fs * 1.6), y, fs, FL_HEAL_COLOR, INK, "center", t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3, flNumberPop(age));
          break;
        }
        case EV_BLOCK: {
          if (age >= SPARK_MS * 1.6) break;
          const t = age / (SPARK_MS * 1.6);
          ctx.globalAlpha = 1 - t;
          ctx.strokeStyle = e.color;
          ctx.lineWidth = Math.max(2, 0.12 * unit);
          polygonPath(ctx, e.x, e.y, (0.25 + 0.5 * t) * unit, 6, 0);
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(e.x, e.y, 0.18 * unit * (1 - t), 0, TWO_PI);
          ctx.fill();
          ctx.globalAlpha = 1;
          if (age < CALLOUT_MS) this.callout(ctx, fr, view, "block", labels.blocked, e.x, e.y - 0.7 * unit - 0.3 * unit * t, smallFs, "#fef9c3", 1 - t);
          break;
        }
        case EV_CLASH: {
          if (age < SPARK_MS * 1.4) {
            const t = age / (SPARK_MS * 1.4);
            ctx.globalAlpha = 1 - t;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(2, 0.12 * unit * (1 - t));
            ctx.beginPath();
            for (let q = 0; q < 6; q++) {
              const a = (q * TWO_PI) / 6 + 0.3;
              ctx.moveTo(e.x + Math.cos(a) * 0.2 * unit, e.y + Math.sin(a) * 0.2 * unit);
              ctx.lineTo(e.x + Math.cos(a) * (0.5 + 0.6 * t) * unit, e.y + Math.sin(a) * (0.5 + 0.6 * t) * unit);
            }
            ctx.stroke();
            ctx.strokeStyle = INK;
            ctx.lineWidth = Math.max(1, 0.04 * unit);
            ctx.beginPath();
            ctx.arc(e.x, e.y, (0.25 + 0.5 * t) * unit, 0, TWO_PI);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          if (age < CALLOUT_MS) this.callout(ctx, fr, view, "clash", labels.clash, e.x, e.y - 0.8 * unit, smallFs * 1.1, "#ffffff", 1 - age / CALLOUT_MS, age < 90 ? 1.35 - (0.35 * age) / 90 : 1);
          break;
        }
        case EV_GRAZE: {
          if (age >= POP_MS) break;
          const t = age / POP_MS;
          ctx.globalAlpha = 0.6 * (1 - t);
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = Math.max(1, 0.05 * unit);
          ctx.beginPath();
          ctx.arc(e.x, e.y, (0.15 + 0.35 * t) * unit, 0, TWO_PI);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_IMMUNE:
          if (age < CALLOUT_MS) this.callout(ctx, fr, view, "immune", labels.immune, e.x, e.y - 0.6 * unit - 0.4 * unit * (age / CALLOUT_MS), smallFs, GOLD, 1 - age / CALLOUT_MS);
          break;
        case EV_INTERRUPT: {
          if (age >= CALLOUT_MS) break;
          const t = age / CALLOUT_MS;
          const f = view.fighters[e.slot];
          if (f) {
            // the broken telegraph ring
            ctx.globalAlpha = 1 - t;
            ctx.strokeStyle = f.row.accent;
            ctx.lineWidth = Math.max(2, 0.12 * f.r);
            for (let q = 0; q < 4; q++) {
              const a = (q * TWO_PI) / 4 + 0.3;
              ctx.beginPath();
              ctx.arc(fr.x(f), fr.y(f), f.r * (1.6 + 0.8 * t), a, a + 0.9);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
          this.callout(ctx, fr, view, "interrupted", labels.interrupted, e.x, e.y - 0.7 * unit, smallFs, "#f87171", 1 - t);
          break;
        }
        case EV_DODGE:
          if (age < DODGE_MS) this.callout(ctx, fr, view, "dodge", labels.dodge, e.x, e.y - 0.6 * unit - 0.5 * unit * (age / DODGE_MS), 0.85 * smallFs, "#a5f3fc", 1 - age / DODGE_MS);
          break;
        case EV_LIGHTNING: {
          if (age >= LIGHTNING_MS) break;
          const t = age / LIGHTNING_MS;
          const topY = field.cy - field.half;
          ctx.globalAlpha = t < 0.15 ? 1 : 1 - (t - 0.15) / 0.85;
          ctx.lineJoin = "round";
          ctx.beginPath();
          const segs = 8;
          ctx.moveTo(e.x + (hash(0, e.t) - 0.5) * unit, topY);
          for (let q = 1; q < segs; q++) {
            const yy = topY + ((e.y - topY) * q) / segs;
            ctx.lineTo(e.x + (hash(q, e.t + k) - 0.5) * 1.2 * unit, yy);
          }
          ctx.lineTo(e.x, e.y);
          ctx.strokeStyle = e.color;
          ctx.lineWidth = Math.max(3, 0.22 * unit);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = Math.max(1.2, 0.08 * unit);
          ctx.stroke();
          ctx.globalAlpha *= 0.5;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(e.x, e.y, 0.9 * unit * (1 - t), 0, TWO_PI);
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_SHOCK: {
          if (e.aux === 1) {
            // a burst: a flash disc (80 ms), a shock ring (300 ms), ten debris dots
            if (age < BURST_FLASH_MS) {
              ctx.globalAlpha = 0.85 * (1 - age / BURST_FLASH_MS);
              ctx.fillStyle = "#fff7ed";
              ctx.beginPath();
              ctx.arc(e.x, e.y, Math.max(2, 0.8 * e.value), 0, TWO_PI);
              ctx.fill();
            }
            if (age < BURST_RING_MS) {
              const t = age / BURST_RING_MS;
              ctx.globalAlpha = 0.9 * (1 - t);
              ctx.strokeStyle = e.color;
              ctx.lineWidth = Math.max(2, 0.18 * unit * (1 - t));
              ctx.beginPath();
              ctx.arc(e.x, e.y, Math.max(1, e.value * (0.3 + 0.7 * Math.sqrt(t))), 0, TWO_PI);
              ctx.stroke();
              ctx.fillStyle = INK;
              for (let q = 0; q < 10; q++) {
                const a = (q / 10) * TWO_PI + hash(q, e.t);
                const d = e.value * (0.3 + 0.9 * t) * (0.6 + 0.4 * hash(q + 3, e.t));
                ctx.beginPath();
                ctx.arc(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, Math.max(0.8, 0.07 * unit * (1 - t)), 0, TWO_PI);
                ctx.fill();
              }
            }
            ctx.globalAlpha = 1;
            break;
          }
          if (age >= SHOCK_MS) break;
          // (--- fl-heavy --- a giant hit's ring (aux 2) starts at 0.55 R inside the victim's disc in the attacker's accent: on a
          // heavy blow the white shock ring stands in for it, else it sat on the victim, tinting its disc, for the whole freeze)
          if (e.aux === 2 && this.heavyNear(view, e.slot, e.t)) break;
          const t = age / SHOCK_MS;
          ctx.globalAlpha = 0.85 * (1 - t);
          ctx.strokeStyle = e.color;
          ctx.lineWidth = Math.max(2, 0.2 * unit * (1 - t));
          ctx.beginPath();
          ctx.arc(e.x, e.y, Math.max(1, e.value * (0.25 + 0.75 * Math.sqrt(t))), 0, TWO_PI);
          ctx.stroke();
          ctx.globalAlpha = 0.15 * (1 - t);
          ctx.fillStyle = e.color;
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_CUT: {
          if (age >= CUT_MS) break;
          const t = age / CUT_MS;
          if (age < 40) {
            // the cut's 40 ms flash over the arena
            ctx.globalAlpha = 0.35 * (1 - age / 40);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(field.cx - field.half, field.cy - field.half, 2 * field.half, 2 * field.half);
          }
          ctx.globalAlpha = 1 - t;
          ctx.lineCap = "round";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = Math.max(2, 0.18 * unit * (1 - 0.6 * t));
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x2, e.y2);
          ctx.stroke();
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = Math.max(1, 0.06 * unit);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_BLINK: {
          if (age >= BLINK_MS) break;
          const t = age / BLINK_MS;
          const f = view.fighters[e.slot];
          ctx.globalAlpha = 0.5 * (1 - t);
          ctx.fillStyle = f ? f.row.body : e.color;
          ctx.beginPath();
          ctx.arc(e.x, e.y, (f ? f.r : 0.6 * unit) * (1 + 0.3 * t), 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = e.color;
          ctx.setLineDash([4, 5]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x2, e.y2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          break;
        }
        case EV_CAST: {
          if (age >= CAST_MS) break;
          const t = age / CAST_MS;
          const f = view.fighters[e.slot];
          if (t < 0.5) {
            ctx.globalAlpha = 0.8 * (1 - 2 * t);
            ctx.strokeStyle = e.color;
            ctx.lineWidth = Math.max(2, 0.14 * unit);
            ctx.beginPath();
            ctx.arc(e.x, e.y, (0.8 + 2.2 * t) * unit, 0, TWO_PI);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          if (f && !house && !flHeavyAbility(f.row.ability)) {
            // the ability's name rises over the caster (clamped inside the arena: never over the names' band); --- fl-heavy ---
            // a heavy ability's name was slammed into the arena's top at the telegraph's start instead (drawWindupNames)
            // (on noir 0.6 unit in the fighter's heavy colour: 0.36 unit in a dark raw accent was unreadable on black)
            const fs = fr.pal.noir ? Math.max(9, 0.6 * unit) : Math.max(9, 0.36 * unit);
            const pop = t < 0.1 ? 0.7 + 3 * t : 1;
            this.callout(ctx, fr, view, "cast", f.row.ability.name, e.x, e.y - 1.9 * unit - 0.5 * unit * t, fs, withAlpha(this.heavyColor(fr, f.row), 1), t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25, pop);
          }
          break;
        }
        case EV_HEAVY: {
          // --- fl-heavy --- (Stop The World) the shock rings, the cone and the rim pop for a heavy share (a lethal chip gets
          // the zoom, the shake and the wash only); CRITICAL! over the victim for aux 1
          const f = view.fighters[e.slot];
          if (!f) break;
          const R = f.r;
          const attacker = e.src >= 0 ? view.fighters[e.src >> 3] : undefined;
          const accent = attacker ? this.heavyColor(fr, attacker.row) : e.color;
          const heavy = flHeavyShare(e.value, f.maxHp) >= FL_HEAVY_FRAC;
          if (heavy) {
            if (age < HEAVY_RING_MS) {
              // the white shock ring 1.6 R → 4.2 R (ease-out: already open on the held frame), its line tapering 0.26 unit → 0
              const t = age / HEAVY_RING_MS;
              const eo = 1 - (1 - t) ** 3;
              ctx.globalAlpha = 1 - t;
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = Math.max(1, 0.26 * unit * (1 - t));
              ctx.beginPath();
              ctx.arc(e.x, e.y, R * (1.6 + 2.6 * eo), 0, TWO_PI);
              ctx.stroke();
              // the accent ring chasing it 60 ms later to 3.6 R
              if (age >= HEAVY_RING_LAG_MS) {
                const t2 = (age - HEAVY_RING_LAG_MS) / (HEAVY_RING_MS - HEAVY_RING_LAG_MS);
                const eo2 = 1 - (1 - t2) ** 3;
                ctx.globalAlpha = 1 - t2;
                ctx.strokeStyle = accent;
                ctx.lineWidth = Math.max(1, 0.1 * unit);
                ctx.beginPath();
                ctx.arc(e.x, e.y, R * (1 + 2.6 * eo2), 0, TWO_PI);
                ctx.stroke();
              }
            }
            if (age < HEAVY_CONE_MS && !fr.lite && !fr.flip) {
              // a cone of 12 white speed lines leaving the impact point within ± 0.35 rad of the hit, 3 R long, 0.14 unit wide
              // (none under the ink flip: white on its white arena they only cut through the ink number)
              const t = age / HEAVY_CONE_MS;
              const base = Math.atan2(e.y2, e.x2);
              ctx.globalAlpha = 0.8 * (1 - t);
              ctx.strokeStyle = "#ffffff";
              ctx.lineCap = "round";
              ctx.lineWidth = Math.max(1, 0.14 * unit);
              ctx.beginPath();
              const r0 = (0.8 + 2.2 * t) * R;
              const r1 = r0 + 3 * R;
              for (let q = 0; q < 12; q++) {
                const a = base + (hash(q, e.t) - 0.5) * 0.7;
                ctx.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0);
                ctx.lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
              }
              ctx.stroke();
            }
            if (age < FL_HEAVY_EDGE_MS && !fr.flip) {
              // the one-colour pop: the arena rim in the attacker's accent, inside the edge and hugging it (the rim belongs to
              // the plate: drawn without the zoom punch); none under the ink flip, whose rim is ink
              const t = age / FL_HEAVY_EDGE_MS;
              const lw = Math.max(1, 0.04 * field.side * (1 - t));
              ctx.save();
              this.unzoom(ctx, fr);
              ctx.globalAlpha = 0.8 * (1 - t);
              ctx.strokeStyle = accent;
              ctx.lineWidth = lw;
              fieldPath(ctx, field, lw / 2);
              ctx.stroke();
              ctx.restore();
            }
            ctx.globalAlpha = 1;
          }
          if (e.aux === 1 && age >= CRIT_FROM_MS && age < CRIT_MS) {
            // CRITICAL! above the huge number once its slam has landed (1.3 unit, white for its first 50 ms then the accent);
            // below the number when the number is pinned to the arena's top
            const ca = age - CRIT_FROM_MS;
            const t = ca / (CRIT_MS - CRIT_FROM_MS);
            const pop = ca < 120 ? 1.5 - 0.5 * smoothstep(ca / 120) : 1;
            const cfs = Math.max(12, CRIT_FS_UNIT * unit);
            const fs = flNumberFs(e.value, f.maxHp, unit, field.sqSide, field.dk || 1, fr.noirK);
            const npop = fr.o?.reducedMotion || view.settings.impact === false ? flNumberPop(age) : flNumberSlam(age);
            // the huge number's place (EV_HEAVY's y is the disc's centre, the number's anchor its top): CRITICAL! on its far side
            // from the disc (above a number over the victim, below one under it)
            const at = this.heavyNumberY(fr, view, e.y - R, R, fs, npop, age, flNumberHeavyMs(view.fighters.length), unit, true, !f.alive || f.hp <= 0, NUMBER_AT);
            // (the digits' box runs past 0.5 fs with their 0.18 stroke, the callout's with its pop: the gap counts both)
            const gap = 0.7 * fs * npop + 0.75 * cfs * pop;
            const cy = at.below ? at.y + gap : at.y - gap;
            this.callout(ctx, fr, view, "critical", labels.critical, e.x, cy, cfs, ca < 50 ? "#ffffff" : accent, t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3, pop);
          }
          break;
        }
        case EV_TURN: {
          // --- fl-heavy --- the lead changed sides: the attacker's accent runs once round the rim (a dash a quarter of the
          // perimeter long, clockwise from the top-left corner over 600 ms) and COMEBACK! pops over the attacker (900 ms)
          const f = view.fighters[e.slot];
          if (!f) break;
          const accent = this.heavyColor(fr, f.row);
          // the turn of a heavy blow (an EV_HEAVY by the same attacker in the same tick): the sweep starts when the rim pop
          // ends (the pop covers the whole rim in the same accent) and COMEBACK! waits for the number and CRITICAL! to land
          const lagged = this.heavyNear(view, e.slot, e.t);
          const sweepAge = age - (lagged ? FL_HEAVY_EDGE_MS : 0);
          if (sweepAge >= 0 && sweepAge < FL_TURN_SWEEP_MS) {
            const t = sweepAge / FL_TURN_SWEEP_MS;
            const lw = Math.max(1.5, 0.012 * field.side);
            const P = perimeter(field, lw / 2);
            ctx.save();
            this.unzoom(ctx, fr);
            ctx.globalAlpha = sweepAge < FL_TURN_SWEEP_MS - 200 ? 1 : (FL_TURN_SWEEP_MS - sweepAge) / 200;
            ctx.strokeStyle = accent;
            ctx.lineWidth = lw;
            ctx.lineCap = "round";
            ctx.setLineDash([0.25 * P, P]);
            ctx.lineDashOffset = -P * t;
            fieldPath(ctx, field, lw / 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;
            ctx.restore();
            ctx.globalAlpha = 1;
          }
          const turnAge = age - (lagged ? TURN_LAG_MS : 0);
          if (turnAge >= 0 && turnAge < TURN_MS) {
            const t = turnAge / TURN_MS;
            const pop = turnAge < 120 ? 1.5 - 0.5 * smoothstep(turnAge / 120) : 1;
            // over the attacker where it is now (at the event's place it sat beside the victim, under CRITICAL! and the number)
            const ax = f.alive ? fr.x(f) : e.x;
            const ay = f.alive ? fr.y(f) : e.y;
            this.callout(ctx, fr, view, "comeback", (labels.shows ?? DEFAULT_FL_SHOW_LABELS).comeback, ax, ay - 1.6 * f.r, Math.max(10, TURN_FS_UNIT * unit), accent, t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3, pop);
          }
          break;
        }
        case EV_POP: {
          if (age >= POP_MS) break;
          const t = age / POP_MS;
          ctx.globalAlpha = 0.8 * (1 - t);
          ctx.fillStyle = e.color;
          for (let q = 0; q < 6; q++) {
            const a = (q * TWO_PI) / 6 + hash(q, e.t);
            const d = (0.3 + 0.9 * t) * unit;
            ctx.beginPath();
            ctx.arc(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 0.18 * unit * (1 - t), 0, TWO_PI);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          break;
        }
        case EV_FREEZE: {
          if (age >= FREEZE_MS) break;
          const t = age / FREEZE_MS;
          ctx.globalAlpha = 1 - t;
          ctx.strokeStyle = "#7dd3fc";
          ctx.lineWidth = Math.max(1.5, 0.08 * unit);
          ctx.beginPath();
          for (let q = 0; q < 6; q++) {
            const a = (q * Math.PI) / 3;
            const d = (0.6 + 1.2 * t) * unit;
            ctx.moveTo(e.x + Math.cos(a) * 0.4 * unit, e.y + Math.sin(a) * 0.4 * unit);
            ctx.lineTo(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_SLAM: {
          if (age >= SLAM_MS) break;
          const t = age / SLAM_MS;
          // dust puffs off the wall
          const d = Math.hypot(e.x2, e.y2) || 1;
          const ux = e.x2 / d;
          const uy = e.y2 / d;
          ctx.globalAlpha = 0.45 * (1 - t);
          ctx.fillStyle = "#d6d3d1";
          for (let q = 0; q < 5; q++) {
            const a = Math.atan2(-uy, -ux) + (q - 2) * 0.5;
            const dd = (0.4 + 1.1 * t) * unit;
            ctx.beginPath();
            ctx.arc(e.x + Math.cos(a) * dd, e.y + Math.sin(a) * dd, (0.2 + 0.25 * t) * unit, 0, TWO_PI);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          break;
        }
        case EV_TRAP: {
          if (age >= TRAP_MS) break;
          const t = age / TRAP_MS;
          ctx.globalAlpha = 1 - t;
          ctx.fillStyle = "#ffffff";
          starPath(ctx, e.x, e.y, (0.5 + 0.4 * t) * unit, 0.18 * unit, 6, hash(k, e.t));
          ctx.fill();
          ctx.strokeStyle = e.color;
          ctx.lineWidth = Math.max(2, 0.1 * unit);
          ctx.beginPath();
          ctx.arc(e.x, e.y, (0.6 + 0.3 * t) * unit, 0, TWO_PI);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_TRANSFORM: {
          if (age >= 300) break;
          const t = age / 300;
          ctx.globalAlpha = 0.8 * (1 - t);
          if (e.value === 1) {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(2, 0.15 * unit);
            ctx.beginPath();
            ctx.arc(e.x, e.y, (0.6 + 1.6 * t) * unit, 0, TWO_PI);
            ctx.stroke();
          } else {
            ctx.fillStyle = "#e5e7eb";
            for (let q = 0; q < 5; q++) {
              const a = (q / 5) * TWO_PI;
              ctx.beginPath();
              ctx.arc(e.x + Math.cos(a) * (0.5 + 0.8 * t) * unit, e.y + Math.sin(a) * (0.5 + 0.8 * t) * unit, 0.3 * unit * (1 - t), 0, TWO_PI);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
          break;
        }
        case EV_IMPACT: {
          if (age >= IMPACT_FLASH_MS || view.settings.impact === false) break;
          const t = age / IMPACT_FLASH_MS;
          ctx.globalAlpha = 0.9 * (1 - t);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = Math.max(2, 0.16 * unit * (1 - t));
          ctx.beginPath();
          ctx.arc(e.x, e.y, (0.9 + 0.8 * t) * unit, 0, TWO_PI);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case EV_KO: {
          if (age >= KO_MS) break;
          this.drawKoBlast(ctx, fr, view, e, age);
          break;
        }
        default:
          break;
      }
    }
    ctx.restore();
    if (house) return; // --- heavy-rules --- (no word over the arena)
    this.drawCombos(ctx, fr, view, labels, unit);
    // --- fl-heavy --- the heavy wind-ups' names at the arena's top, the noir opener's strokes
    this.drawWindupNames(ctx, fr, view, unit);
    this.drawOpener(ctx, fr, view);
  }

  /**
   * A damage number: colour tier, pop and rise, clamped inside the arena (a giant's gold '×N' beside it). --- fl-heavy ---
   * Every number's base size is divided by the noir scale (`flNumberFs()`: noir matches the other stages); the heavy tier
   * (`heavy`: the largest one-step blow merged into it, EV_DAMAGE's y2, a share of the foe's maximum HP) is 2.4× in white on
   * the attacker's heavy colour (strokeK 0.18), slammed FL_NUMBER_SLAM 1.8 → 0.94 → 1 over 140 ms, jittering 0.06 unit at 22 Hz
   * for its first 120 ms, a radius clear above the victim's disc (below it when the arena's top leaves no room), rising only 0.5
   * unit over `flNumberHeavyMs()` and holding full alpha to 75 %; the '×N' stays for a multiplier giant only (the engine sends
   * x2 = 0 for a share giant). Reduced motion or Impact Frames off: the plain 1.35 pop, no jitter. Under the ink flip the digits
   * are ink with no stroke. Clamped so the zoom punch never pushes a number past the rim.
   */
  private drawNumber(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, e: FlEvent, k: number, age: number, unit: number, heavy: boolean) {
    const field = view.field!;
    const victim = view.fighters[e.slot];
    const life = heavy ? flNumberHeavyMs(view.fighters.length) : FL_NUMBER_MS;
    const t = age / life;
    const blow = flNumberBlow(e.value, e.y2);
    const fs = flNumberFs(e.value, victim ? victim.maxHp : 100, unit, field.sqSide, field.dk || 1, fr.noirK, blow);
    const text = localDecimals(damageText(e.value), headOpen()?.locale); // --- plate-redesign --- (the house look: one decimal mark in a frame)
    const reduced = !!fr.o?.reducedMotion || view.settings.impact === false;
    let color: string;
    let stroke: string | null;
    let strokeK = 0.12;
    if (fr.flip) {
      color = INK;
      stroke = null;
    } else if (heavy) {
      color = "#ffffff";
      const attacker = e.src >= 0 ? view.fighters[e.src >> 3] : undefined;
      stroke = attacker ? this.heavyColor(fr, attacker.row) : e.color;
      strokeK = 0.18;
    } else {
      color = e.aux === 1 ? FL_GIANT_COLOR : e.aux === 2 ? FL_REFLECT_COLOR : flDamageColor(e.value);
      stroke = INK;
    }
    let xo = (hash(k, e.t) - 0.5) * 0.6 * unit;
    if (heavy && age < 120 && !reduced) xo += 0.06 * unit * Math.sin(TWO_PI * 22 * (age / 1000)) * (1 - age / 120);
    const hold = heavy ? 0.75 : 0.7;
    const alpha = t < hold ? 1 : 1 - (t - hold) / (1 - hold);
    const pop = heavy && !reduced ? flNumberSlam(age) : flNumberPop(age);
    const w = fr.text.numberWidth(text, fs, color, stroke, strokeK) * pop;
    const half = field.half;
    // the plain tier rises from just over the disc's top (e.y); the heavy one sits a radius clear of the victim (heavyNumberY())
    let y: number;
    if (heavy) {
      const R = victim ? victim.r : unit;
      const critical = flHeavyShare(blow, victim ? victim.maxHp : 100) >= FL_CRIT_FRAC;
      y = this.heavyNumberY(fr, view, e.y, R, fs, pop, age, life, unit, critical, !!victim && (!victim.alive || victim.hp <= 0), NUMBER_AT).y;
      // its top as drawn (after the zoom punch): the wind-up's name at the arena's top stands down over it (drawWindupNames)
      const zk = fr.zoomK > 0 ? fr.zoomK : 1;
      const top = fr.zoomY + (y - fr.zoomY) * zk - 0.6 * fs * pop * zk;
      if (alpha > 0 && top < this.heavyNumTop) this.heavyNumTop = top;
    } else y = this.zoomClamp(fr, e.y - 0.4 * unit - FL_NUMBER_RISE * unit * t, field.cy, half, fr.zoomY, 0.6 * fs * pop);
    const x = this.zoomClamp(fr, e.x + xo, field.cx, half, fr.zoomX, w / 2 + 2);
    fr.text.number(ctx, text, x, y, fs, color, stroke, "center", alpha, pop, strokeK);
    if (e.aux === 1 && e.x2 >= 1.5) {
      const m = MULT_TEXT[Math.max(0, Math.min(99, Math.round(e.x2)))];
      fr.text.number(ctx, m, Math.min(field.cx + half - 2, x + w / 2 + 0.15 * fs), y - 0.35 * fs, 0.6 * fs, FL_GIANT_COLOR, INK, "left", alpha, pop);
    }
  }

  /**
   * A KO blast (analytic): --- fl-heavy --- a shock ring expanding past the arena's edge (R + 1.6 × the field's side, ease-out,
   * over KO_MS: it crawls through the finale's hold and completes as time returns; white on noir, the body colour elsewhere),
   * a second ring in the body colour at 0.8 of it, 24 shards (two fill paths: white and the body colour) under the old gravity
   * and 8 long streaks from the KO point (one stroke path). Lite: 12 shards, no streaks.
   */
  private drawKoBlast(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, e: FlEvent, age: number) {
    const f = view.fighters[e.slot];
    const field = view.field!;
    const R = f ? f.r : 10;
    const t = age / KO_MS;
    const eo = 1 - (1 - t) ** 3;
    const rad = R + 1.6 * field.side * eo;
    ctx.globalAlpha = 0.85 * (1 - t);
    ctx.strokeStyle = fr.pal.noir ? "#ffffff" : e.color;
    ctx.lineWidth = Math.max(1, 0.05 * field.side * (1 - t));
    ctx.beginPath();
    ctx.arc(e.x, e.y, rad, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = Math.max(1, 0.02 * field.side * (1 - t));
    ctx.beginPath();
    ctx.arc(e.x, e.y, 0.8 * rad, 0, TWO_PI);
    ctx.stroke();
    const sec = age / 1000;
    if (!fr.lite) {
      // the streaks: 8 long lines from the KO point, 0.4 side × t long, their start riding out with the ring
      ctx.globalAlpha = 0.7 * (1 - t);
      ctx.strokeStyle = fr.pal.fx.streak;
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(1.5, 0.006 * field.side);
      ctx.beginPath();
      for (let s = 0; s < 8; s++) {
        const a = TWO_PI * hash(s, e.slot + 11);
        const r0 = R + 0.25 * field.side * eo;
        const r1 = r0 + 0.4 * field.side * t;
        ctx.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0);
        ctx.lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
      }
      ctx.stroke();
    }
    // the shards: alternating white and the body colour, one fill a colour
    const shards = fr.lite ? SHARDS_LITE : SHARDS;
    ctx.globalAlpha = 1 - t;
    for (let colour = 0; colour < 2; colour++) {
      ctx.fillStyle = colour === 0 ? "#ffffff" : e.color;
      ctx.beginPath();
      for (let s = colour; s < shards; s += 2) {
        const a = TWO_PI * (s / shards + 0.3 * hash(s, e.slot));
        const speed = R * (3 + 5 * hash(s, e.slot + 7));
        const d = speed * sec * (1 - 0.35 * sec);
        const size = R * (0.16 + 0.22 * hash(s, e.slot + 3)) * (1 - 0.6 * t);
        const sx = e.x + Math.cos(a) * d;
        const sy = e.y + Math.sin(a) * d + 40 * sec * sec;
        ctx.moveTo(sx + size, sy);
        ctx.arc(sx, sy, size, 0, TWO_PI);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The combo callouts: "N HITS" beside an attacker on a streak (3+ hits on the same foe, each within 1.2 s). */
  private drawCombos(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, labels: FightLeagueLabels, unit: number) {
    for (const f of view.fighters) {
      if (!f.alive || f.comboCount < FL_COMBO_MIN) continue;
      const age = fr.now - f.comboMs;
      if (!(age >= 0) || age > FL_COMBO_MS) continue;
      const alpha = age < 700 ? 1 : 1 - (age - 700) / (FL_COMBO_MS - 700);
      const pop = age < 90 ? 1.35 - (0.35 * age) / 90 : 1;
      this.callout(ctx, fr, view, "combo", labels.combo(f.comboCount), fr.x(f) + 1.6 * f.r, fr.y(f) - 1.4 * f.r, Math.max(9, 0.38 * unit), withAlpha(f.row.accent, 1), alpha, pop);
    }
  }

  /**
   * The ultimates' super flash (screen space, inside the arena's rect): a 35 % veil, a diagonal ribbon in the caster's
   * colours carrying the ability's name, the square's edges tinted – 450 ms from the cast. --- fl-heavy --- A heavy ability
   * (`flHeavyAbility()`: every ultimate) had its name slammed into the arena's top through the wind-up, so it gets no ribbon
   * (the name was on screen already, and the ribbon crossed the huge number); the veil is white at 0.06 on noir and the edges
   * are not tinted there; and the flash ends at the caster's first heavy blow after the cast (a 60 ms fade), so the frozen
   * frame and the number own the arena. It registers the `ultimate` callout.
   */
  drawSuperFlash(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, ax: number, ay: number, aw: number, ah: number, sx: number, sy: number, side: number) {
    let best: FlFighter | null = null;
    for (const f of view.fighters) {
      const ult = f.row.ability.ultimate || f.row.ability.charge >= 13;
      if (!ult) continue;
      const age = fr.now - f.lastCastMs;
      if (age >= 0 && age < FL_SUPER_FLASH_MS && (!best || f.lastCastMs > best.lastCastMs)) best = f;
    }
    if (!best) return;
    const age = fr.now - best.lastCastMs;
    const t = age / FL_SUPER_FLASH_MS;
    let fade = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
    // over at the caster's first heavy blow after the cast
    const n = Math.min(view.eventSerial, FL_EVENT_CAP);
    let blow = Infinity;
    for (let k = 0; k < n; k++) {
      const e = view.events[k];
      if (e.kind === EV_HEAVY && e.src >= 0 && e.src >> 3 === best.slot && e.t >= best.lastCastMs - CAST_STEP_SLACK_MS && e.t < blow) blow = e.t;
    }
    if (fr.now >= blow) fade = Math.min(fade, 1 - (fr.now - blow) / SUPER_FLASH_END_MS);
    if (!(fade > 0)) return;
    const heavy = flHeavyAbility(best.row.ability);
    ctx.save();
    ctx.beginPath();
    ctx.rect(ax, ay, aw, ah);
    ctx.clip();
    // (--- fl-heavy --- the veil is white on noir: an ink veil is invisible on black)
    ctx.globalAlpha = (fr.pal.noir ? 0.06 : 0.35) * fade;
    ctx.fillStyle = fr.pal.noir ? "#ffffff" : INK;
    ctx.fillRect(ax, ay, aw, ah);
    if (!heavy) {
      // the ribbon slides across on a diagonal
      const cx = ax + aw / 2 + (0.5 - Math.min(1, t * 2.2)) * 0.5 * aw;
      const cy = ay + ah / 2;
      const bandH = 0.16 * ah;
      ctx.translate(cx, cy);
      ctx.rotate(-0.22);
      ctx.globalAlpha = 0.95 * fade;
      ctx.fillStyle = best.row.body;
      ctx.fillRect(-aw, -bandH / 2, 2 * aw, bandH);
      ctx.fillStyle = best.row.accent;
      ctx.fillRect(-aw, -bandH / 2 - 0.12 * bandH, 2 * aw, 0.12 * bandH);
      ctx.fillRect(-aw, bandH / 2, 2 * aw, 0.12 * bandH);
      const name = best.row.ability.name;
      fr.text.draw(ctx, name, 0, 0, 0.62 * bandH, { role: "display", color: "#ffffff", stroke: INK, strokeK: 0.12 }, "center", 0.9 * aw, fade);
    }
    ctx.restore();
    // the square's edges tinted in the caster's accent (--- fl-heavy --- not on noir: a raw accent at 0.45 on black read as a
    // muddy second frame outside the rim through the frozen frame; the wind-up's rim fade and the heavy rim pop carry the colour)
    if (!fr.pal.noir) {
      ctx.save();
      ctx.globalAlpha = 0.45 * fade;
      ctx.strokeStyle = best.row.accent;
      ctx.lineWidth = 0.02 * side;
      ctx.beginPath();
      ctx.rect(sx + 0.01 * side, sy + 0.01 * side, 0.98 * side, 0.98 * side);
      ctx.stroke();
      ctx.restore();
    }
    this.callouts.add("ultimate");
  }
}

/** The nearest living foe of `f` (where it is drawn), or null. */
function nearestFoe(view: FightLeagueView, f: FlFighter, fr: FlFrame): FlFighter | null {
  let best: FlFighter | null = null;
  let bd = Infinity;
  for (const o of view.fighters) {
    if (!o.alive || o.team === f.team) continue;
    const d = Math.hypot(fr.x(o) - fr.x(f), fr.y(o) - fr.y(f));
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** `x` clamped so a label `w` wide stays inside the arena. */
function clampX(field: { cx: number; half: number }, x: number, w: number): number {
  return Math.max(field.cx - field.half + w / 2 + 2, Math.min(field.cx + field.half - w / 2 - 2, x));
}

/** --- fl-heavy --- smoothstep on [0, 1]. */
function smoothstep(u: number): number {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
}

/**
 * --- fl-heavy --- The arena's shape as a path, `inset` world px inside its edge (negative: outside): the circle from the
 * right, the square from its top-left corner clockwise (the rim sweeps and the opener's dash run along it).
 */
function fieldPath(ctx: CanvasRenderingContext2D, field: { kind: string; cx: number; cy: number; half: number }, inset = 0) {
  const h = field.half - inset;
  ctx.beginPath();
  if (field.kind === "circle") ctx.arc(field.cx, field.cy, Math.max(0.1, h), -0.75 * Math.PI, 1.25 * Math.PI);
  else ctx.rect(field.cx - h, field.cy - h, 2 * h, 2 * h);
}

/** --- fl-heavy --- The length of `fieldPath()` (world px). */
function perimeter(field: { kind: string; half: number }, inset = 0): number {
  const h = Math.max(0.1, field.half - inset);
  return field.kind === "circle" ? TWO_PI * h : 8 * h;
}
