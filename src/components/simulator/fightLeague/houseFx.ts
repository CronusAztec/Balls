/*
 * --- heavy-rules --- How a blow and an ability read in the house look (the theme "plate"): the cracks in the floor, the six wedges
 * behind a body struck hard, the chips, the one damage number, the wall that bends, the signs of an ability. Drawn in place of
 * fx.ts while `fr.house` is on, under either rules.
 *
 * Owner: lane `hits`. The blows are drawn here; the abilities still come from today's painter (`old`), which leaves everything of a
 * blow out of a frame in this look (fx.ts `HOUSE_LEAVES`). As a method gets its own drawing it stops calling `old`, and the last
 * one takes the constructor's argument out. The stops are not here (the page's camera: `FightLeagueLayer.cameraCue()`, lane
 * `frame`), the last blow's cut and halves neither (houseFinish.ts).
 *
 * What a method gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts). A method leaves the context as it found it;
 * - the blows: the ring `view.blows` (`view.blowSerial`, `FlBlow` of fightLeague.ts), under either rules: one entry a victim and
 *   step, with its size (`share` of the victim's full health: FL2_MEDIUM, FL2_HEAVY of fightLeagueRules2.ts), its striker, its
 *   place and direction, its time and whether it was the last (`ko` 2). The number, the chips, the wedges and the cracks read it, and
 *   so does the heavy rules' stop (`cameraCue()`, lane `frame`). Never EV_DAMAGE, which is the old looks' number: hits by one
 *   attacker within 150 ms grow it in place, its `t` and `value` with them, and its serial tells of none of it. The ring is longer
 *   than a heavy duel; a painter that shows a blow longer than that notes it as it comes;
 * - what else happens: the event ring `view.events` (`view.eventSerial`; EV_CAST, EV_HEAL, EV_BLINK, EV_SLAM …) with its times `e.t`;
 * - a body where no fighter stands (the flat copies behind a burst of speed or a blink): `this.bodies.drawBody()`, the look's own
 *   disc, mark and crest, and no second way to draw one;
 * - the colours: `fr.inks[slot]` of the striker and the victim (houseColour.ts);
 * - time: `fr.now` for what belongs to the fight. It all but stands still in a stop, so what must run through one reads
 *   `fr.heavyStopMs`; `fr.endMs` (≥ 0 from the last blow) lets the cracks go. No clock, no random number (a chip's place comes from
 *   the event's own numbers), nothing allocated a frame;
 * - `fr.still` (reduced motion): chips and wedges show as long but stand still, no wall bends.
 *
 * The abilities (section 5.7 of the design) are this painter's and houseProjectiles.ts', but for what is a weapon or a body itself:
 * the weapon of a giant hit and of a disarmed fighter is houseWeapons.ts', a transform's growth houseBodies.ts' (lane `fighters`).
 *
 * Order in a frame: `drawFloor()` first of all, `drawSigns()` over the bodies and under the shots, `drawChips()` over the shots,
 * `drawNumbers()` last, over the health numbers. `wallPath()` is the outline of the arena's frame, asked for by the renderer.
 */
import { CLIP, clipMix } from "@/lib/clipLook";
import { EV_BLOCK, EV_CLASH, EV_POP, EV_RIM, EV_SLAM, FL_BLOW_CAP, FL_EVENT_CAP, type FightLeagueView, type FlBlow, type FlField } from "@/lib/physics/modes/fightLeague";
import { FL2_HEAVY, FL2_MEDIUM } from "@/lib/physics/modes/fightLeagueRules2";
import { clipFont } from "../clipType";
import type { FightLeagueLabels, FlFrame } from "./frame";
import type { FlFxPainter } from "./fx";
import type { HouseBodies } from "./houseBodies";
import { TWO_PI } from "./sprites";

// --- heavy-rules --- the blows: every shape is one flat wedge, open already on a frame that a stop holds

/** The side of the 9:16 arena in the design's px: a size of the design is worth `designPx()` world px in any frame. */
const ARENA_PX = 936;
/** World px per px of the design: everything here grows with the arena. */
export function designPx(field: FlField): number {
  return (2 * (field.fullHalf > 0 ? field.fullHalf : field.half)) / ARENA_PX;
}

/** How long the chips of a light and of a harder blow, the wedges of a heavy one, and the number show (ms). */
export const HOUSE_CHIP_MS = { light: 140, medium: 200 } as const;
export const HOUSE_WEDGE_MS = 340;
export const HOUSE_NUMBER_MS = 700;
/** A ward's and a crossing's wedges, and those of a summoned body that goes (ms). */
const WARD_MS = 200;
const POP_MS = 260;
/** A shape starts this far on: a stop holds the frame of the blow, and it must show there. */
const START = 0.24;
/** Reduced motion: every wedge stands at this point of its run for as long as it shows. */
const STILL = 0.4;
/** The number's own movement: from this much over its size to its size, and the way out. */
const POP_K = 0.2;
const POP_IN_MS = 140;
const NUMBER_OUT_MS = 100;

/** The wedges of a blow: angles off its direction, and lengths in the longest. */
const HEAVY_FAN = [1.25, 1, -1.25, 1, 2.05, 0.72, -2.05, 0.72, 0.45, 0.86, -0.45, 0.86] as const;
const MEDIUM_FAN = [Math.PI - 1, 1, Math.PI + 1, 1, Math.PI, 0.7] as const;
const LIGHT_FAN = [Math.PI - 1.1, 1, Math.PI + 1.1, 1] as const;
const WARD_FAN = [0.6, 1, -0.6, 1, Math.PI - 0.6, 1, Math.PI + 0.6, 1] as const;
const POP_FAN = [0, 1, TWO_PI / 5, 1, (2 * TWO_PI) / 5, 1, (3 * TWO_PI) / 5, 1, (4 * TWO_PI) / 5, 1] as const;

/** 0 to 1 and out at the end: the look's one easing (cubic). */
function ease(u: number): number {
  return u <= 0 ? 0 : u >= 1 ? 1 : 1 - (1 - u) ** 3;
}

/**
 * Fills a fan of flat wedges from (x, y): each runs out to its tip, then its root follows until nothing is left. `a`: the angle the
 * fan is told from; `L`, `w`: the longest wedge and half its root; `p`: how far on (0–1).
 */
function fillFan(ctx: CanvasRenderingContext2D, fan: readonly number[], x: number, y: number, a: number, L: number, w: number, p: number, colour: string): void {
  const tip = ease(1.6 * p);
  const root = ease((p - 0.35) / 0.65);
  if (tip - root < 0.004) return;
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < fan.length; i += 2) {
    const c = Math.cos(a + fan[i]);
    const s = Math.sin(a + fan[i]);
    const l = L * fan[i + 1];
    const b = l * root;
    const v = w * (1 - root);
    ctx.moveTo(x + b * c + v * s, y + b * s - v * c);
    ctx.lineTo(x + l * tip * c, y + l * tip * s);
    ctx.lineTo(x + b * c - v * s, y + b * s + v * c);
    if (root === 0) ctx.lineTo(x - 0.3 * w * c, y - 0.3 * w * s);
    ctx.closePath();
  }
  ctx.fill();
}

/** How far on a shape of `ms` is at `age`. */
function runOf(fr: FlFrame, age: number, ms: number): number {
  return fr.still ? STILL : START + (1 - START) * (age / ms);
}

/** Whether the light blow of serial `s` throws chips: a hurt that ticks step by step (a flame, a beam) throws them once in a chip's time, not every step on top of the last; a harder one always does. */
function throwsChips(view: FightLeagueView, s: number, b: FlBlow, ms: number): boolean {
  const cell = Math.floor(b.t / ms);
  for (let q = s - 1; q >= 0 && q > view.blowSerial - FL_BLOW_CAP; q--) {
    const o = view.blows[q % FL_BLOW_CAP];
    if (!(o.t >= cell * ms)) return true;
    if (o.slot === b.slot && o.share >= 0.8 * b.share) return false;
  }
  return true;
}

/** A blow that opens the wedges and the number's size of blow: a heavy one, and the last whatever its size. */
function opens(b: FlBlow): boolean {
  return b.share >= FL2_HEAVY || b.ko === 2;
}

// --- heavy-rules --- the one damage number

/** Its size in px of the design: by the share of the full health it says, smaller where three or more fight. */
export function houseNumberPx(share: number, fighters: number): number {
  return fighters > 2 ? Math.min(170, Math.max(110, 90 + 240 * share)) : Math.min(220, Math.max(140, 120 + 280 * share));
}

/** What it says: the share of the victim's full health, as the healths are written (U+2212, no sign after it). */
export function houseNumberText(share: number): string {
  return `\u2212${Math.min(100, Math.max(1, Math.round(100 * share)))}`;
}

/** The number on show: the blow it says, its words and size, and its place, chosen once and told from the arena's middle in half sides. */
interface NumberOnShow {
  serial: number;
  half: number;
  text: string;
  font: string;
  px: number;
  w: number;
  h: number;
  x: number;
  y: number;
}

/** Where `keepInside()` answers: the nearest place to (x, y) that keeps a box inside the arena. */
const AT = { x: 0, y: 0 };

/** Moves the middle (x, y) of a box of half sides `hw`, `hh` into the arena, `gap` clear of its wall. */
function keepInside(field: FlField, x: number, y: number, hw: number, hh: number, gap: number): typeof AT {
  const h = field.half - gap;
  if (field.kind === "circle") {
    let dx = x - field.cx;
    let dy = y - field.cy;
    // (the corner farthest out decides: towards the middle until it is in)
    for (let i = 0; i < 24 && Math.hypot(Math.abs(dx) + hw, Math.abs(dy) + hh) > h; i++) {
      dx *= 0.88;
      dy *= 0.88;
    }
    AT.x = field.cx + dx;
    AT.y = field.cy + dy;
    return AT;
  }
  const mx = Math.max(0, h - hw);
  const my = Math.max(0, h - hh);
  AT.x = field.cx + Math.min(mx, Math.max(-mx, x - field.cx));
  AT.y = field.cy + Math.min(my, Math.max(-my, y - field.cy));
  return AT;
}

/** The same under the view's zoom: a view that closes in must not push the box past the wall. */
function keepInView(fr: FlFrame, field: FlField, x: number, y: number, hw: number, hh: number, gap: number): typeof AT {
  const z = fr.zoomK > 0 ? fr.zoomK : 1;
  const at = keepInside(field, fr.zoomX + (x - fr.zoomX) * z, fr.zoomY + (y - fr.zoomY) * z, hw * z, hh * z, gap);
  at.x = fr.zoomX + (at.x - fr.zoomX) / z;
  at.y = fr.zoomY + (at.y - fr.zoomY) / z;
  return at;
}

/** How deep a disc of radius `r` at (x, y) reaches into a box round (bx, by). */
function depth(bx: number, by: number, hw: number, hh: number, x: number, y: number, r: number): number {
  return Math.max(0, r - Math.hypot(Math.max(0, Math.abs(bx - x) - hw), Math.max(0, Math.abs(by - y) - hh)));
}

/** Where a body is `ms` on, thrown back by the walls (only to keep the number out of its way). */
function ahead(p: number, v: number, ms: number, mid: number, lim: number): number {
  let q = p + (v * ms) / 1000 - mid;
  if (q > lim) q = 2 * lim - q;
  else if (q < -lim) q = -2 * lim - q;
  return mid + q;
}

/** What a body that will come there counts for, against the way from the victim. */
const AHEAD_K = 4;

/** What stands in the way of a box round (x, y): a body now (never over one, whatever the others cost), one where it will be in the next moments, a weapon's head. */
function inTheWay(fr: FlFrame, view: FightLeagueView, field: FlField, x: number, y: number, hw: number, hh: number): number {
  let cost = 0;
  for (const f of view.fighters) {
    if (!f.alive) continue;
    const fx = fr.x(f);
    const fy = fr.y(f);
    const lim = Math.max(1, field.half - f.r);
    const over = depth(x, y, hw, hh, fx, fy, 1.03 * f.r);
    if (over > 0) cost += 30 * (f.r + over);
    cost += 4 * depth(x, y, hw, hh, fx, fy, 1.2 * f.r);
    for (let ms = 90; ms < HOUSE_NUMBER_MS; ms += 90) cost += AHEAD_K * (1 - ms / 900) * depth(x, y, hw, hh, ahead(fx, f.vx, ms, field.cx, lim), ahead(fy, f.vy, ms, field.cy, lim), 1.05 * f.r);
    for (const w of f.weapons) {
      const l = f.r * (1 + w.spec.reach * f.reachK);
      if (l > 0.8 * field.half) continue; // (a shot's range, not an arm's length)
      cost += depth(x, y, hw, hh, fx + Math.cos(w.angle) * l, fy + Math.sin(w.angle) * l, 0.6 * f.r);
    }
  }
  return cost;
}

/** The places tried: sixteen round the victim, the way of the blow first, then a grid over the arena for a victim in a corner or between others. */
const AROUND = 16;
const GRID = 9;

/** Chooses the first free place beside the victim, inside the arena; where no place beside it is free, the nearest free one. */
function placeNumber(fr: FlFrame, view: FightLeagueView, field: FlField, b: FlBlow, n: NumberOnShow): void {
  const victim = view.fighters[b.slot];
  const r = victim ? victim.r : 0.13 * field.half;
  const hw = (n.w / 2) * (1 + POP_K);
  const hh = (n.h / 2) * (1 + POP_K);
  const gap = 22 * designPx(field);
  const vx = victim?.alive ? fr.x(victim) : b.x;
  const vy = victim?.alive ? fr.y(victim) : b.y;
  const a = Math.atan2(b.dy, b.dx);
  let best = Infinity;
  for (let i = 0; i < AROUND + GRID * GRID; i++) {
    let wx: number;
    let wy: number;
    let cost: number;
    if (i < AROUND) {
      const turn = (i + 1) >> 1;
      const d = turn * (i % 2 ? 1 : -1) * (Math.PI / 8);
      wx = vx + Math.cos(a + d) * (1.5 * r + hw);
      wy = vy + Math.sin(a + d) * (1.5 * r + hh);
      cost = 0.1 * turn * r;
    } else {
      const g = i - AROUND;
      wx = field.cx + field.half * ((2 * (g % GRID)) / (GRID - 1) - 1);
      wy = field.cy + field.half * ((2 * Math.floor(g / GRID)) / (GRID - 1) - 1);
      cost = 2 * r;
    }
    const at = keepInView(fr, field, wx, wy, hw, hh, gap);
    const x = at.x;
    const y = at.y;
    // (how far it stands from the victim, over the least there is)
    cost += 0.4 * Math.max(0, Math.hypot(Math.max(0, Math.abs(x - vx) - hw), Math.max(0, Math.abs(y - vy) - hh)) - 1.5 * r);
    if (i < AROUND) cost += 0.4 * Math.hypot(x - wx, y - wy);
    if (cost >= best) continue;
    cost += inTheWay(fr, view, field, x, y, hw, hh);
    if (cost < best) {
      best = cost;
      n.x = x;
      n.y = y;
    }
  }
  n.half = field.fullHalf || field.half;
  n.x = (n.x - field.cx) / n.half;
  n.y = (n.y - field.cy) / n.half;
}

// --- heavy-rules --- the cracks in the floor

/** The most there are at a time: the oldest goes. */
export const HOUSE_CRACKS = 6;
/** How long one takes to open, how far open it starts, and when the finish lets them all go (ms from the last blow). */
const CRACK_MS = 120;
const CRACK_FROM = 0.45;
const CRACKS_GO = [200, 520] as const;
/** The rays of a crack: an angle off the way of the blow, a length in its radius. */
const CRACK_RAYS = [0.35, 1, -0.5, 0.86, 1.5, 0.62, -1.75, 0.7, 2.75, 0.5, -2.7, 0.42] as const;
/** Half a ray's outline, along it (in its length) and across (in the crack's width): in and out, never a straight spike. */
const CRACK_RAY = [0.18, -1, 0.5, -0.25, 0.62, -0.8, 1, 0.2, 0.56, 0.3, 0.3, 1] as const;

/** The floor's cracks, kept until the match is over or six newer ones came: places and radii in half sides of the arena, so a change of its size keeps them. */
class Cracks {
  private readonly x = new Float64Array(HOUSE_CRACKS);
  private readonly y = new Float64Array(HOUSE_CRACKS);
  private readonly r = new Float64Array(HOUSE_CRACKS);
  private readonly a = new Float64Array(HOUSE_CRACKS);
  private readonly t = new Float64Array(HOUSE_CRACKS);
  private readonly colour: string[] = Array.from({ length: HOUSE_CRACKS }, () => CLIP.ground as string);
  private made = 0;

  clear(): void {
    this.made = 0;
  }

  /** One more, `r` world px long, open towards `a`, in the striker's colour, most of the way to the ground: opaque, so two never add up. */
  add(field: FlField, x: number, y: number, r: number, a: number, ink: string, t: number): void {
    const half = field.fullHalf || field.half;
    const i = this.made++ % HOUSE_CRACKS;
    this.x[i] = (x - field.cx) / half;
    this.y[i] = (y - field.cy) / half;
    this.r[i] = r / half;
    this.a[i] = a;
    this.t[i] = t;
    this.colour[i] = clipMix(ink, CLIP.ground, 0.73);
  }

  draw(ctx: CanvasRenderingContext2D, fr: FlFrame, field: FlField): void {
    const left = fr.endMs < 0 ? 1 : 1 - (fr.endMs - CRACKS_GO[0]) / (CRACKS_GO[1] - CRACKS_GO[0]);
    if (this.made === 0 || left <= 0) return;
    const half = field.fullHalf || field.half;
    ctx.globalAlpha = Math.min(1, left);
    for (let k = Math.max(0, this.made - HOUSE_CRACKS); k < this.made; k++) {
      const i = k % HOUSE_CRACKS;
      const open = fr.still ? 1 : CRACK_FROM + (1 - CRACK_FROM) * ease((fr.now - this.t[i]) / CRACK_MS);
      const R = this.r[i] * half * open;
      const w = 0.09 * R;
      const x = field.cx + this.x[i] * half;
      const y = field.cy + this.y[i] * half;
      ctx.fillStyle = this.colour[i];
      ctx.beginPath();
      for (let q = 0; q < CRACK_RAYS.length; q += 2) {
        const c = Math.cos(this.a[i] + CRACK_RAYS[q]);
        const s = Math.sin(this.a[i] + CRACK_RAYS[q]);
        const l = R * CRACK_RAYS[q + 1];
        ctx.moveTo(x - 0.3 * w * c, y - 0.3 * w * s);
        for (let j = 0; j < CRACK_RAY.length; j += 2) {
          const u = l * CRACK_RAY[j];
          const v = w * CRACK_RAY[j + 1];
          ctx.lineTo(x + u * c - v * s, y + u * s + v * c);
        }
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// --- heavy-rules --- the wall that bends

/** How far a wall gives, in px of the design: struck hard, and by a mere bounce; how long it rings. */
export const HOUSE_BEND = { slam: 34, bounce: 9 } as const;
const BEND_MS = 420;
/** A body thrown into the wall by a medium or heavy blow this short a time ago strikes it hard too (EV_SLAM alone, twice the body's own pace, is rare). */
const THROWN_MS = 350;
/** The most places at once, the reach of one along its wall (half sides; on a round arena radians), and the points an outline is drawn with (a side; the whole circle). */
const BENDS = 16;
const BEND_REACH = 0.26;
const SIDE_POINTS = 40;
const ROUND_POINTS = 120;

/** Whether the body of `slot` that met a wall at `t` was on its way from a blow. */
function thrown(view: FightLeagueView, slot: number, t: number): boolean {
  for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
    const b = view.blows[s % FL_BLOW_CAP];
    if (!(t - b.t < THROWN_MS)) return false;
    if (b.slot === slot && b.t <= t && b.share >= FL2_MEDIUM) return true;
  }
  return false;
}

/** The bends of this frame: the side (0 top, 1 right, 2 bottom, 3 left; 4 a round arena), the place along it (−1 to 1, or the angle) and how far out it stands (world px). */
class Bends {
  private readonly side = new Uint8Array(BENDS);
  private readonly at = new Float64Array(BENDS);
  private readonly out = new Float64Array(BENDS);
  private readonly t = new Float64Array(BENDS);
  count = 0;

  /** Reads what the walls were struck with, off the event ring. */
  read(fr: FlFrame, view: FightLeagueView, field: FlField): void {
    this.count = 0;
    if (fr.still) return;
    for (let s = view.eventSerial - 1; s >= 0 && s >= view.eventSerial - FL_EVENT_CAP; s--) {
      const e = view.events[s % FL_EVENT_CAP];
      if (e.kind !== EV_RIM && e.kind !== EV_SLAM) continue;
      const age = fr.now - e.t;
      if (!(age >= 0 && age < BEND_MS)) continue;
      this.add(field, e.x, e.y, e.kind === EV_SLAM || thrown(view, e.slot, e.t) ? HOUSE_BEND.slam : HOUSE_BEND.bounce, e.t);
    }
    // from the size of the blow to where the wall stands now: out in 30 ms, then it swings to rest
    const px = designPx(field);
    for (let i = 0; i < this.count; i++) {
      const q = (fr.now - this.t[i]) / 1000;
      this.out[i] *= px * (q < 0.03 ? q / 0.03 : Math.exp(-9 * (q - 0.03)) * Math.cos(26 * (q - 0.03)));
    }
  }

  private add(field: FlField, x: number, y: number, size: number, t: number): void {
    const dx = (x - field.cx) / field.half;
    const dy = (y - field.cy) / field.half;
    const round = field.kind === "circle";
    const flat = Math.abs(dx) > Math.abs(dy);
    const side = round ? 4 : flat ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    const at = round ? Math.atan2(dy, dx) : flat ? dy : dx;
    for (let i = 0; i < this.count; i++) {
      // (a hard blow is told as a bounce too, and two bodies may strike one place: the harder counts)
      if (this.side[i] !== side || Math.abs(this.at[i] - at) > 0.1 || Math.abs(this.t[i] - t) > 40) continue;
      this.out[i] = Math.max(this.out[i], size);
      return;
    }
    if (this.count >= BENDS) return;
    this.side[this.count] = side;
    this.at[this.count] = at;
    this.out[this.count] = size;
    this.t[this.count++] = t;
  }

  /** How far the wall `side` stands out at `u`, `max` at most. */
  private bend(side: number, u: number, max: number): number {
    let d = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.side[i] !== side) continue;
      let v = u - this.at[i];
      if (side === 4) v -= TWO_PI * Math.round(v / TWO_PI);
      d += this.out[i] * Math.exp(-((v / BEND_REACH) ** 2));
    }
    return Math.max(-max, Math.min(max, side === 4 ? d : d * (1 - u ** 6))); // (the corners hold)
  }

  /** The bent outline, `half` from the middle. */
  path(ctx: CanvasRenderingContext2D, field: FlField, half: number): void {
    const { cx, cy } = field;
    const max = HOUSE_BEND.slam * designPx(field);
    if (field.kind === "circle") {
      for (let i = 0; i < ROUND_POINTS; i++) {
        const a = (i / ROUND_POINTS) * TWO_PI;
        const r = half + this.bend(4, a, max);
        if (i === 0) ctx.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        else ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
      }
      ctx.closePath();
      return;
    }
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < SIDE_POINTS; i++) {
        const u = (side < 2 ? 1 : -1) * ((2 * i) / SIDE_POINTS - 1);
        const d = half + this.bend(side, u, max);
        const x = side === 1 ? cx + d : side === 3 ? cx - d : cx + u * half;
        const y = side === 0 ? cy - d : side === 2 ? cy + d : cy + u * half;
        if (side === 0 && i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
  }
}

export class HouseFx {
  private readonly cracks = new Cracks();
  private readonly bends = new Bends();
  private readonly number: NumberOnShow = { serial: -1, half: 0, text: "", font: "", px: 0, w: 0, h: 0, x: 0, y: 0 };
  private run = -1;
  private match = -1;
  /** The blows noted: a crack outlives the ring's entry. */
  private seen = 0;

  constructor(
    private readonly old: FlFxPainter,
    /** The look's bodies: `drawBody()` draws a copy. */
    private readonly bodies: HouseBodies,
  ) {}

  /** Once a drawn frame, before anything else (the old painter has begun its own): a new run or match starts the painter's memory over (`view.generation`, `view.matchSerial`). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void this.bodies;
    if (view.generation !== this.run || view.matchSerial !== this.match || view.blowSerial < this.seen) {
      this.run = view.generation;
      this.match = view.matchSerial;
      this.number.serial = -1;
      this.seen = 0;
      this.cracks.clear();
    }
    const field = view.field;
    if (!field) return;
    for (let s = Math.max(this.seen, view.blowSerial - FL_BLOW_CAP); s < view.blowSerial; s++) {
      const b = view.blows[s % FL_BLOW_CAP];
      const f = view.fighters[b.slot];
      if (f && opens(b)) this.cracks.add(field, b.x, b.y, (1.5 + 3 * Math.min(1, b.share)) * f.r, Math.atan2(b.dy, b.dx), fr.inks[b.by]?.main ?? CLIP.bone, b.t);
    }
    this.seen = view.blowSerial;
    this.bends.read(fr, view, field);
  }

  /** On the floor, under everything: the cracks, the wedges, an ability's closing ring and its large shape. */
  drawFloor(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    if (view.field) this.cracks.draw(ctx, fr, view.field);
    this.old.drawTelegraphs(ctx, fr, view);
    // the wedges of a heavy blow, behind both bodies: the victim's colour
    for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
      const b = view.blows[s % FL_BLOW_CAP];
      const age = fr.now - b.t;
      if (!(age < HOUSE_WEDGE_MS)) break; // (the ring is in time's order)
      const f = view.fighters[b.slot];
      if (!f || !opens(b)) continue;
      fillFan(ctx, HEAVY_FAN, b.x - 0.92 * f.r * b.dx, b.y - 0.92 * f.r * b.dy, Math.atan2(b.dy, b.dx), 3.1 * f.r, 0.36 * f.r, runOf(fr, age, HOUSE_WEDGE_MS), fr.inks[b.slot].main);
    }
  }

  /**
   * The signs on a fighter that an ability leaves, over the bodies, and the only place they are drawn: held, frozen, choked,
   * trapped or pinned; slowed; confused; invulnerable or reflecting; faster, stronger or healing; about to strike. (A disarmed
   * fighter's sign is its faint weapon, houseWeapons.ts.) For now this draws the last alone and today's bodies.ts draws the others
   * inside `drawFighter()` (`drawStatuses()`): lane `fighters` leaves them out of its own body, lane `hits` draws them all here, so
   * until both are merged a sign may be missing or stand twice.
   */
  drawSigns(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawArmed(ctx, fr, view);
  }

  /**
   * The chips of the blows off the place struck, in the victim's colour (two under FL2_MEDIUM, three from it on); four of bone where
   * a shot was blocked or two weapons met; five of its owner's colour where a summoned body or a trap went.
   */
  drawChips(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
      const b = view.blows[s % FL_BLOW_CAP];
      const age = fr.now - b.t;
      if (!(age < HOUSE_CHIP_MS.medium)) break;
      const f = view.fighters[b.slot];
      const light = b.share < FL2_MEDIUM;
      const ms = light ? HOUSE_CHIP_MS.light : HOUSE_CHIP_MS.medium;
      if (!f || age >= ms || b.ko === 2 || (light && !throwsChips(view, s, b, ms))) continue;
      const x = b.x - 0.92 * f.r * b.dx;
      const y = b.y - 0.92 * f.r * b.dy;
      fillFan(ctx, light ? LIGHT_FAN : MEDIUM_FAN, x, y, Math.atan2(b.dy, b.dx), (light ? 1.3 : 1.9) * f.r, (light ? 0.17 : 0.24) * f.r, runOf(fr, age, ms), fr.inks[b.slot].main);
    }
    for (let s = view.eventSerial - 1; s >= 0 && s >= view.eventSerial - FL_EVENT_CAP; s--) {
      const e = view.events[s % FL_EVENT_CAP];
      const age = fr.now - e.t;
      if (!(age >= 0 && age < POP_MS)) continue; // (an event may be told ahead of its time)
      const r = view.fighters[e.slot]?.r ?? fr.unit;
      if (e.kind === EV_POP) fillFan(ctx, POP_FAN, e.x, e.y, 0, 1.1 * r, 0.12 * r, runOf(fr, age, POP_MS), fr.inks[e.slot]?.main ?? CLIP.bone);
      else if ((e.kind === EV_BLOCK || e.kind === EV_CLASH) && age < WARD_MS) fillFan(ctx, WARD_FAN, e.x, e.y, 0, 0.8 * r, 0.08 * r, runOf(fr, age, WARD_MS), CLIP.bone);
    }
  }

  /**
   * The damage number, in the first free place beside its victim and inside the arena: from FL2_HEAVY on, the newest alone, none
   * for the last blow and none once the fight is decided.
   */
  drawNumbers(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, labels: FightLeagueLabels): void {
    this.old.drawEvents(ctx, fr, view, labels);
    const field = view.field;
    if (!field || view.matchOver || view.settings.dmgNumbers === false) return;
    let at = -1;
    for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
      const b = view.blows[s % FL_BLOW_CAP];
      if (!(fr.now - b.t < HOUSE_NUMBER_MS)) break;
      if (at >= 0 && b.t < view.blows[at % FL_BLOW_CAP].t) break;
      // (of two struck in one step the harder)
      if (b.share >= FL2_HEAVY && b.ko !== 2 && view.fighters[b.slot] && (at < 0 || b.share > view.blows[at % FL_BLOW_CAP].share)) at = s;
    }
    if (at < 0) return;
    const b = view.blows[at % FL_BLOW_CAP];
    const n = this.number;
    const half = field.fullHalf || field.half;
    if (n.serial !== at || n.half !== half) {
      const text = houseNumberText(b.share);
      const px = houseNumberPx(b.share, view.fighters.length) * designPx(field);
      const placed = n.serial === at;
      n.serial = at;
      n.text = text;
      n.px = px;
      n.font = clipFont(px, 700);
      ctx.font = n.font;
      n.w = ctx.measureText(text).width + 24 * designPx(field);
      n.h = 0.74 * px + 24 * designPx(field);
      if (placed) n.half = half; // (the arena changed its size: the place is told in its half sides)
      else placeNumber(fr, view, field, b, n);
    }
    const age = fr.now - b.t;
    const k = fr.still ? 1 : 1 + POP_K * (1 - ease(age / POP_IN_MS));
    const p = keepInView(fr, field, field.cx + n.x * half, field.cy + n.y * half, (n.w / 2) * k, (n.h / 2) * k, 8 * designPx(field));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(k, k);
    if (!fr.still && age > HOUSE_NUMBER_MS - NUMBER_OUT_MS) ctx.globalAlpha = (HOUSE_NUMBER_MS - age) / NUMBER_OUT_MS;
    ctx.font = n.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    ctx.lineWidth = 24 * designPx(field);
    ctx.strokeStyle = CLIP.ground;
    ctx.strokeText(n.text, 0, 0.34 * n.px);
    ctx.fillStyle = CLIP.bone;
    ctx.fillText(n.text, 0, 0.34 * n.px);
    ctx.restore();
  }

  /**
   * Adds the arena's outline to the current path (a circle or a square, by `field.kind`), `half` world px from its middle: the
   * renderer strokes it as the frame and fills it as the ground. A wall struck a moment ago bends there. The caller has begun the
   * path. A wall nobody struck is the plain outline.
   */
  wallPath(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, field: FlField, half: number): void {
    void fr;
    void view;
    if (this.bends.count > 0) this.bends.path(ctx, field, half);
    else if (field.kind === "circle") ctx.arc(field.cx, field.cy, half, 0, TWO_PI);
    else ctx.rect(field.cx - half, field.cy - half, 2 * half, 2 * half);
  }

  /**
   * The ability's name under the arena, with the caster's square: screen px, outside the world's transform, its middle at `box.cx`
   * on the baseline `box.y`, letters `box.px` high at most and no wider than `box.w`. The renderer of lane `frame` calls it from
   * `drawOverlay()` with the place of its layout; until then nobody does. (For now: nothing is drawn.)
   */
  drawAbilityWord(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, box: { cx: number; y: number; px: number; w: number }): void {
    void ctx;
    void fr;
    void view;
    void box;
  }
}
