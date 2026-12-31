/*
 * --- heavy-rules --- What flies, burns, stands and walks in the arena in the house look (the theme "plate"): the shots, the beams,
 * the fire rings, the strikes, the walls, the summoned and the decoys. Drawn in place of projectiles.ts while `fr.house` is on,
 * under either rules.
 *
 * Every object is the look's own (`drawShape()`); projectiles.ts is asked for nothing.
 *
 * What a method gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts). A method leaves the context as it found it;
 * - a shot's size as the hit test has it: `p.r`, a beam's `b.width` (the rules' factors are already in them; `f.shotK` and `f.sizeK`
 *   of the owner say how much, for a shape drawn before it is thrown);
 * - the owner's colours: `fr.inks[slot]` (houseColour.ts);
 * - a summoned body: `this.bodies.drawBody()`, the look's own disc, mark and crest, without a number, and no second way to draw one. A
 *   decoy is an outline: a stroked circle of its radius `m.r`;
 * - time: `fr.now` (simulation ms) against the thing's own `born` and `until`. No clock, no random number, nothing allocated a frame;
 * - `fr.still` (reduced motion): a shape may turn with its flight, nothing pulses for show.
 *
 * Order in a frame: `drawUnder()` on the floor's marks and under the weapons, `drawShots()` over all bodies. A shot that meets a body is
 * drawn in the first, under it, so that no health number is ever crossed; every other one in the second.
 *
 * The objects are the lists of flat parts of houseThings.ts, one per shape and form, in the shot's own size: `fr.shot()` draws a card
 * in orbit, `drawShots()` the same card in the air. Size comes from the radius alone, a form only adds to the outline; a round thing (a
 * shot of energy, fire, a hoop) stays in its hit radius at every form, so a miss looks like a miss.
 */
import { CLIP, clipMix } from "@/lib/clipLook";
import { FL_MAX_SLOTS, FL_VIA_BURN, PK_BOMB, PK_HAMMER, PK_SHIELD, flBombHeight, type FightLeagueView, type FlFighter, type FlMinion, type FlProjectile, type FlWall } from "@/lib/physics/modes/fightLeague";
import type { FlShape } from "@/lib/physics/modes/fightLeagueRoster";
import type { FlFrame } from "./frame";
import { FULL_BEAM, HOUSE_CAST_MS, THIN_LINE, decided, designPx, fullShape, lastBlow, lastStroke } from "./houseFx";
import type { HouseBodies } from "./houseBodies";
import { shapeOf } from "./projectiles";
import { AMBER, BONE, DARK, FAR, GRIP, GROUND, LIT, MAIN, SECOND, SIDE, TAIL, TONES, thingOf, type Part, type Thing } from "./houseThings";
import { TWO_PI } from "./sprites";
import { houseLight } from "./houseWeapons";
import { spinsShape } from "./weapons";

/** Adds one part to the path, `s` px per unit, `up` −1 for an object whose upper side would face down. */
function trace(ctx: CanvasRenderingContext2D, p: Part, s: number, up: number): void {
  const at = p.at;
  if (p.kind === "poly") {
    ctx.moveTo(at[0] * s, at[1] * s * up);
    for (let i = 2; i < at.length; i += 2) ctx.lineTo(at[i] * s, at[i + 1] * s * up);
    ctx.closePath();
    return;
  }
  const x = at[0] * s;
  const y = at[1] * s * up;
  const r = at[2] * s;
  ctx.moveTo(p.kind === "half" ? x - r : x + r, y);
  if (p.kind === "half") ctx.arc(x, y, r, Math.PI, TWO_PI);
  else ctx.arc(x, y, r, 0, TWO_PI);
  ctx.closePath();
  if (p.kind === "ring") {
    ctx.moveTo(x + at[3] * s, y);
    ctx.arc(x, y, at[3] * s, TWO_PI, 0, true);
    ctx.closePath();
  }
}

/** The edge in the ground's colour that cuts an object out of what is behind it: radii of the ball, and at most of the shot. */
const EDGE = 0.1;
const EDGE_SHOT = 0.35;
/** A shot that carries a giant hit has a line round it, bone or its second colour, this share of the edge outwards and at most so many of its radii: it is as large as it hits, not 1.6 times as the swung weapon (houseWeapons.ts). */
const GIANT_RIM = 0.62;
const GIANT_RIM_SHOT = 0.1;
/** A tail is no longer than the way flown in this time (ms): a shot that hangs in the air has none. */
const TAIL_MS = 220;

/** One object at (`x`, `y`) along `angle`, `pr` its hit radius, `ball` its owner's radius; `giant`: it carries a giant hit. */
function paintThing(ctx: CanvasRenderingContext2D, t: Thing, tones: readonly string[], pr: number, ball: number, x: number, y: number, angle: number, alpha: number, giant: boolean): void {
  if (!(pr > 0) || !(alpha > 0)) return;
  const s = pr * t.k;
  const over = Math.cos(angle) < 0;
  const up = over && t.upright ? -1 : 1;
  const turned = over && !t.upright;
  const edge = 2 * Math.min(EDGE * ball, EDGE_SHOT * pr);
  ctx.save();
  ctx.translate(x, y);
  if (angle !== 0) ctx.rotate(angle);
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.lineJoin = "round";
  ctx.lineWidth = edge;
  ctx.strokeStyle = CLIP.ground;
  ctx.beginPath();
  for (const p of t.parts) trace(ctx, p, s, up);
  ctx.stroke();
  if (giant) {
    ctx.lineWidth = Math.min(GIANT_RIM * edge, 2 * GIANT_RIM_SHOT * pr);
    // (a thing of bone, such as a web or a bubble's skin, has its second colour round it: bone on bone would close its gaps to one blot)
    ctx.strokeStyle = t.parts[0].tone === BONE ? tones[SECOND] : CLIP.bone;
    ctx.stroke();
  }
  for (const p of t.parts) {
    ctx.fillStyle = tones[turned && p.tone <= FAR ? FAR - p.tone : p.tone];
    ctx.beginPath();
    trace(ctx, p, s, up);
    ctx.fill();
  }
  ctx.restore();
}

/** How far a shot keeps off a body (radii: its disc, pressed wide by a blow, and the ring of ground round it) to be drawn over the bodies. */
const BODY_ROOM = 1.24;

/** The way from (`x`, `y`) to the line from (`x0`, `y0`) to (`x1`, `y1`). */
function lineTo(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  const k = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2)) : 0;
  return Math.hypot(x - x0 - k * dx, y - y0 - k * dy);
}

/** Whether a shot's drawing, its tail with it, meets a standing body: it goes under them all then, and no health number is crossed. */
function meetsBody(fr: FlFrame, view: FightLeagueView, p: FlProjectile, t: Thing): boolean {
  const y = p.kind === PK_BOMB ? p.y - flBombHeight(p, fr.now) : p.y;
  const reach = t.reach * p.r;
  const l = p.kind === PK_BOMB ? 0 : tailOf(p, t.tail, fr.now);
  const v = Math.hypot(p.vx, p.vy);
  const x1 = l > 0 ? p.x - (p.vx / v) * l : p.x;
  const y1 = l > 0 ? y - (p.vy / v) * l : y;
  for (const f of view.fighters) {
    if (!f.alive) continue;
    const room = BODY_ROOM * f.r;
    if (Math.hypot(fr.x(f) - p.x, fr.y(f) - y) < room + reach) return true;
    if (l > 0 && lineTo(fr.x(f), fr.y(f), p.x, y, x1, y1) < room + t.tail[0] * p.r) return true;
  }
  return false;
}

/** The shots in the air that meet a body (`under`) or the others, the tails under all of them; how many. */
function paintShots(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, tones: readonly string[][], under: boolean): number {
  const now = fr.now;
  for (const p of view.projectiles) {
    const owner = view.fighters[p.owner];
    if (!p.active || p.kind === PK_BOMB || now < p.born || !owner) continue;
    const t = thingOf(shapeOf(p, view), owner.form);
    if (meetsBody(fr, view, p, t) === under) tail(ctx, p, t.tail, tones[p.owner][TAIL], now);
  }
  let n = 0;
  for (const p of view.projectiles) {
    const owner = view.fighters[p.owner];
    if (!p.active || now < p.born || !owner) continue;
    const shape = shapeOf(p, view);
    const t = thingOf(shape, owner.form);
    if (meetsBody(fr, view, p, t) !== under) continue;
    const lift = p.kind === PK_BOMB ? flBombHeight(p, now) : 0;
    const spins = p.kind === PK_BOMB || p.kind === PK_HAMMER || p.kind === PK_SHIELD || spinsShape(shape);
    // (a point thrown on a chain comes home the way it went, tip outwards)
    const back = p.ret === 2 && shape === "spear" ? Math.PI : 0;
    paintThing(ctx, t, tones[p.owner], p.r, owner.r, p.x, p.y - lift, spins ? p.spin : Math.atan2(p.vy, p.vx) + back, 1, p.giant > 0);
    n++;
  }
  return n;
}

export class HouseProjectiles {
  /** The owners' tones, a row a slot, worked out again when its colours change. */
  private readonly tones: string[][] = Array.from({ length: FL_MAX_SLOTS }, () => new Array<string>(TONES).fill(CLIP.bone));
  private readonly of: string[] = new Array<string>(FL_MAX_SLOTS).fill("");
  private readonly second: string[] = new Array<string>(FL_MAX_SLOTS).fill("");
  /** The shots this frame has drawn under the bodies. */
  private met = 0;

  /** `bodies`: the look's own, whose `drawBody()` draws a summoned one. */
  constructor(private readonly bodies: HouseBodies) {}

  /**
   * One object of the look at (`x`, `y`) along `angle`, radius `pr`: a shot in the air, and the same thing while it orbits its owner
   * or lies in its hand. The renderer hands it to every painter as `fr.shot` while the look is on; the arguments are `fr.shot`'s.
   * Its size is `pr` alone (the rules' shot factor is in it); the owner's form adds to its outline. The colours are the owner's.
   */
  readonly drawShape: FlFrame["shot"] = (ctx: CanvasRenderingContext2D, shape: FlShape, pr: number, color: string, owner: FlFighter, x: number, y: number, angle: number, alpha: number) => {
    void color;
    paintThing(ctx, thingOf(shape, owner.form), this.tones[owner.slot] ?? this.tones[0], pr, owner.r, x, y, angle, alpha, false);
  };

  /** Once a drawn frame, before anything else (the old painter has begun its own). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void view;
    for (let i = 0; i < this.tones.length; i++) {
      const ink = fr.inks[i];
      if (!ink || (ink.main === this.of[i] && ink.second === this.second[i])) continue;
      this.of[i] = ink.main;
      this.second[i] = ink.second;
      // (a second colour that is bone would be lost on the bone side)
      const second = ink.second === CLIP.bone ? ink.main : ink.second;
      const row = this.tones[i];
      row[LIT] = CLIP.bone;
      row[FAR] = clipMix(ink.main, CLIP.bone, 0.12);
      row[SIDE] = row[FAR];
      row[BONE] = CLIP.bone;
      row[MAIN] = ink.main;
      row[SECOND] = second;
      row[DARK] = clipMix(ink.main, CLIP.ground, 0.62);
      row[GRIP] = clipMix(second, CLIP.ground, 0.45);
      row[GROUND] = CLIP.ground;
      row[AMBER] = CLIP.amber;
      row[TAIL] = clipMix(ink.main, CLIP.ground, 0.45);
    }
  }

  /** Where the bombs come down, on the floor; then fire rings, strikes, beams, summoned bodies and walls; and the shots that meet a body. */
  drawUnder(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    const px = view.field ? designPx(view.field) : 1;
    const over = decided(fr, view);
    for (const m of view.minions) if (m.active && m.trap && view.fighters[m.owner]) drawTrap(ctx, fr, m, this.tones[m.owner]);
    if (!over) drawTasks(ctx, fr, view, px);
    for (const p of view.projectiles) {
      if (p.active && p.kind === PK_BOMB && fr.now >= p.born && view.fighters[p.owner]) landing(ctx, p, this.tones[p.owner][MAIN], px, fr.now);
    }
    for (const w of view.walls) if (w.active && view.fighters[w.owner]) drawWall(ctx, fr, w, px, this.tones[w.owner][MAIN]);
    if (!over) {
      drawFlames(ctx, this, fr, view);
      drawBeams(ctx, fr, view);
      drawPulls(ctx, fr, view, px);
    } else drawStruck(ctx, this, fr, view, px);
    for (const m of view.minions) {
      const f = view.fighters[m.owner];
      if (!m.active || m.trap || !f) continue;
      // (it grows out of the floor in 160 ms)
      const r = m.r * (fr.still ? 1 : Math.min(1, 0.35 + (fr.now - m.born) / 246));
      if (m.summon) this.bodies.drawBody(ctx, fr, f.row, m.x, m.y, r, fr.inks[f.slot]);
      else drawDecoy(ctx, m.x, m.y, r, fr.inks[f.slot].main);
    }
    this.met = paintShots(ctx, fr, view, this.tones, true);
  }

  /** The shots in the air that meet no body; the number drawn, with those of `drawUnder()` (`data-fl-shots`' picture side). */
  drawShots(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): number {
    return this.met + paintShots(ctx, fr, view, this.tones, false);
  }
}

/** What a ring of fire is made of: the object, its size in radii of its owner, how far it reaches outwards in its own size. */
const FLAMES = { shape: "flames", size: 0.34, out: 1.35 } as const;
const KICKS = { shape: "kicks", size: 0.36, out: 0.85 } as const;
const BLADES = { shape: "dagger", size: 0.3, out: 1.3 } as const;
/** The ring turns a radian in this time (ms). */
const FLAME_TURN_MS = 320;

/** A straight bar from (`x0`, `y0`), pointed there, `w` wide at the other end, with a bone core; `colour` null: the core alone. */
function bar(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, colour: string | null): void {
  const l = Math.hypot(x1 - x0, y1 - y0);
  if (!(l > 0) || !(w > 0)) return;
  const ux = (x1 - x0) / l;
  const uy = (y1 - y0) / l;
  if (colour) barPart(ctx, x0, y0, ux, uy, l, Math.min(0.7 * w, l), 0.2 * w, 0.5 * w, colour);
  barPart(ctx, x0, y0, ux, uy, l, Math.min(w, l), 0.1 * w, 0.22 * w, CLIP.bone);
}

/** One tone of it: from half its width `a` at the start to `b` from `n` on. */
function barPart(ctx: CanvasRenderingContext2D, x: number, y: number, ux: number, uy: number, l: number, n: number, a: number, b: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x + uy * a, y - ux * a);
  ctx.lineTo(x + ux * n + uy * b, y + uy * n - ux * b);
  ctx.lineTo(x + ux * l + uy * b, y + uy * l - ux * b);
  ctx.lineTo(x + ux * l - uy * b, y + uy * l + ux * b);
  ctx.lineTo(x + ux * n - uy * b, y + uy * n + ux * b);
  ctx.lineTo(x - uy * a, y + ux * a);
  ctx.closePath();
  ctx.fill();
}

/** How long the wedge behind a shot is: no longer than the way it has flown, and none (0) shorter than it is wide. */
function tailOf(p: FlProjectile, size: readonly [number, number], now: number): number {
  const l = Math.min(size[1] * p.r, (Math.hypot(p.vx, p.vy) * Math.min(TAIL_MS, now - p.born)) / 1000);
  return size[0] > 0 && l > size[0] * p.r ? l : 0;
}

/** The flat wedge behind a shot, in its owner's colour 45 % to the ground. */
function tail(ctx: CanvasRenderingContext2D, p: FlProjectile, size: readonly [number, number], colour: string, now: number): void {
  const l = tailOf(p, size, now);
  if (!(l > 0)) return;
  const v = Math.hypot(p.vx, p.vy);
  const w = size[0] * p.r;
  const ux = p.vx / v;
  const uy = p.vy / v;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(p.x - uy * w, p.y + ux * w);
  ctx.lineTo(p.x - ux * l, p.y - uy * l);
  ctx.lineTo(p.x + uy * w, p.y - ux * w);
  ctx.closePath();
  ctx.fill();
}

/** Where a bomb comes down: a ring of its blast's size, a second one that closes on it while its fuse burns, and its shadow. */
function landing(ctx: CanvasRenderingContext2D, p: FlProjectile, colour: string, px: number, now: number): void {
  ctx.save();
  if (p.splash > 0) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 5 * px;
    ctx.beginPath();
    ctx.arc(p.x1, p.y1, p.splash, 0, TWO_PI);
    ctx.stroke();
    if (p.fuseUntil > now && p.fuseMs > 0) {
      ctx.beginPath();
      ctx.arc(p.x1, p.y1, p.r + (p.splash - p.r) * Math.min(1, (p.fuseUntil - now) / p.fuseMs), 0, TWO_PI);
      ctx.stroke();
    }
  }
  ctx.fillStyle = CLIP.hatch;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 1.2 * p.r, 0, TWO_PI);
  ctx.fill();
  ctx.restore();
}

/** Six flat flames round a fighter – the kicks and the blades of a ring made of those –, their outer edge where the ring stops hurting. */
function drawFlames(ctx: CanvasRenderingContext2D, shots: HouseProjectiles, fr: FlFrame, view: FightLeagueView): void {
  for (const f of view.fighters) {
    if (f.alive && fr.now < f.fireRingUntil) drawRingOfFire(ctx, shots, fr, f, 1);
  }
}

/** The six of them round `f`, each `k` of its size. */
function drawRingOfFire(ctx: CanvasRenderingContext2D, shots: HouseProjectiles, fr: FlFrame, f: FlFighter, k: number): void {
  const kind = f.fireRingShape === "flames" ? FLAMES : f.fireRingShape === "kicks" ? KICKS : BLADES;
  const s = kind.size * f.r * k;
  const d = f.fireRingRadius - kind.out * s;
  const turn = fr.still ? 0 : fr.now / FLAME_TURN_MS;
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * TWO_PI) / 6;
    shots.drawShape(ctx, kind.shape, s, "", f, fr.x(f) + d * Math.cos(a), fr.y(f) + d * Math.sin(a), a + Math.PI / 2, 1);
  }
}

/** Once the match is decided, what dealt the last blow and nothing else: the beam or the ring of fire that lay on the fallen, whole while everything holds, then going with the finish's cut (the strikes, the rings and the cuts: houseFx.ts). */
function drawStruck(ctx: CanvasRenderingContext2D, shots: HouseProjectiles, fr: FlFrame, view: FightLeagueView, px: number): void {
  const left = lastStroke(fr, view);
  const last = left > 0 ? lastBlow(view) : null;
  if (!last) return;
  // (it thins out as the cut does; it does not fade with what else stands in the arena)
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = 1;
  const b = view.beams[fullShape(fr, view) - FULL_BEAM];
  if (b) bar(ctx, b.x0, b.y0, b.x1, b.y1, Math.max(b.ability ? 14 * px : 9 * px, b.width) * left, beamColour(fr, view, b));
  const by = view.fighters[last.by];
  if (by?.alive && view.fighters[last.slot]?.lastVia === FL_VIA_BURN && last.t < by.fireRingUntil) drawRingOfFire(ctx, shots, fr, by, left);
  ctx.globalAlpha = alpha;
}

/** A weapon's beam has the colour of the wedge it leaves, an ability's its owner's. */
const beamColour = (fr: FlFrame, view: FightLeagueView, b: { ability: boolean; owner: number }): string => (b.ability ? fr.inks[b.owner].main : houseLight(fr, view.fighters[b.owner]));

/** The beams, as thick as they hurt: a straight bar with a bone core, the core alone while another shape has the arena; and the thin bar of a drain, to the fighter it feeds on. */
function drawBeams(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
  const px = view.field ? designPx(view.field) : 1;
  const full = fullShape(fr, view);
  for (let i = 0; i < view.beams.length; i++) {
    const b = view.beams[i];
    if (!b.active || !view.fighters[b.owner] || !(fr.now >= b.born)) continue;
    // (out in 60 ms, thin to nothing in its last 80)
    const out = fr.still ? 1 : Math.min(1, 0.4 + (fr.now - b.born) / 100);
    const w = Math.max(b.ability ? 14 * px : 9 * px, b.width) * (fr.still ? 1 : Math.min(1, Math.max(0, (b.until - fr.now) / 80)));
    const main = b.ability && full !== FULL_BEAM + i ? null : beamColour(fr, view, b);
    bar(ctx, b.x0, b.y0, b.x0 + (b.x1 - b.x0) * out, b.y0 + (b.y1 - b.y0) * out, w, main);
  }
  for (const f of view.fighters) {
    const t = view.fighters[f.targetSlot];
    if (!f.alive || !(fr.now < f.drainUntil) || !t?.alive || t.team === f.team) continue;
    bar(ctx, fr.x(t), fr.y(t), fr.x(f), fr.y(f), 14 * px, fr.inks[f.slot].main);
  }
}

/** A decoy: a body's outline with nothing in it. */
function drawDecoy(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  ctx.fillStyle = CLIP.ground;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.12 * r;
  ctx.beginPath();
  ctx.arc(x, y, 0.94 * r, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
}

/** A trap on the floor: a ring with its teeth inwards, dim until it is armed. */
function drawTrap(ctx: CanvasRenderingContext2D, fr: FlFrame, m: FlMinion, tones: readonly string[]): void {
  ctx.fillStyle = ctx.strokeStyle = tones[fr.now >= m.armedAt ? MAIN : DARK];
  ctx.lineWidth = 0.16 * m.r;
  ctx.beginPath();
  ctx.arc(m.x, m.y, 0.92 * m.r, 0, TWO_PI);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < TEETH; i++) {
    const a = ((i + 0.5) * TWO_PI) / TEETH;
    ctx.moveTo(m.x + 0.86 * m.r * Math.cos(a - 0.22), m.y + 0.86 * m.r * Math.sin(a - 0.22));
    ctx.lineTo(m.x + 0.42 * m.r * Math.cos(a), m.y + 0.42 * m.r * Math.sin(a));
    ctx.lineTo(m.x + 0.86 * m.r * Math.cos(a + 0.22), m.y + 0.86 * m.r * Math.sin(a + 0.22));
    ctx.closePath();
  }
  ctx.fill();
}
const TEETH = 8;

/** A charge's ring as it is lit (radii of its owner), and the four marks where it will hurt to: half their angle. */
const FUSE_RING = 1.8;
const REACH_MARK = 0.13;

/**
 * What is still to land: a cut's line over its last 300 ms; a fused charge as its square with a small ring that closes on it as the
 * fuse burns, and four short marks where it will hurt to. A charge is no shape across the arena (`fullShape()`): that is the
 * shockwave it goes off in, and two of them may burn at once.
 */
function drawTasks(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, px: number): void {
  for (const t of view.tasks) {
    const f = view.fighters[t.owner];
    if (!t.active || !f || !f.alive || fr.now >= t.at || t.kind === "blink") continue;
    ctx.strokeStyle = ctx.fillStyle = fr.inks[t.owner].main;
    if (t.kind === "cut") {
      if (t.at - fr.now > HOUSE_CAST_MS) continue;
      ctx.lineWidth = THIN_LINE * px;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
      continue;
    }
    const s = 0.3 * f.r;
    ctx.fillRect(t.x - s, t.y - s, 2 * s, 2 * s);
    ctx.lineWidth = 6 * px;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * TWO_PI) / 4 - REACH_MARK;
      ctx.moveTo(t.x + t.radius * Math.cos(a), t.y + t.radius * Math.sin(a));
      ctx.arc(t.x, t.y, t.radius, a, a + 2 * REACH_MARK);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(t.x, t.y, s + (Math.min(t.radius, FUSE_RING * f.r) - s) * Math.min(1, (t.at - fr.now) / Math.max(1, t.at - t.born)), 0, TWO_PI);
    ctx.stroke();
  }
}

/** A wall: bone with an end in its owner's colour, out from its middle in 160 ms. One that only stops shots is two bars with a gap. */
function drawWall(ctx: CanvasRenderingContext2D, fr: FlFrame, w: FlWall, px: number, colour: string): void {
  const k = fr.still ? 1 : Math.min(1, 0.3 + (fr.now - w.born) / 229);
  const mx = (w.x1 + w.x2) / 2;
  const my = (w.y1 + w.y2) / 2;
  const hx = ((w.x2 - w.x1) / 2) * k;
  const hy = ((w.y2 - w.y1) / 2) * k;
  const l = Math.hypot(hx, hy);
  if (!(l > 0)) return;
  const nx = -hy / l;
  const ny = hx / l;
  ctx.lineCap = "butt";
  for (let i = w.solid ? 0 : -1; i <= 1; i += 2) {
    const o = w.solid ? 0 : 8 * i * px;
    ctx.lineWidth = (w.solid ? 22 : 7) * px;
    ctx.strokeStyle = CLIP.bone;
    ctx.beginPath();
    ctx.moveTo(mx - hx + nx * o, my - hy + ny * o);
    ctx.lineTo(mx + hx + nx * o, my + hy + ny * o);
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.beginPath();
    for (let e = -1; e <= 1; e += 2) {
      ctx.moveTo(mx + e * hx + nx * o, my + e * hy + ny * o);
      ctx.lineTo(mx + e * hx * 0.86 + nx * o, my + e * hy * 0.86 + ny * o);
    }
    ctx.stroke();
  }
}

/** The taut line between a fighter that is pulled and the one that pulls it. */
function drawPulls(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, px: number): void {
  for (const f of view.fighters) {
    const by = view.fighters[f.pullBy];
    if (!f.alive || !(fr.now < f.pullUntil) || !by?.alive) continue;
    ctx.strokeStyle = fr.inks[by.slot].main;
    ctx.lineWidth = 6 * px;
    ctx.beginPath();
    ctx.moveTo(fr.x(by), fr.y(by));
    ctx.lineTo(fr.x(f), fr.y(f));
    ctx.stroke();
  }
}
