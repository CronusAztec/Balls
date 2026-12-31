/*
 * --- heavy-rules --- How a blow and an ability read in the house look (the theme "plate"): the cracks in the floor, the six wedges
 * behind a body struck hard, the chips, the one damage number, the wall that bends, the signs of an ability. Drawn in place of
 * fx.ts while `fr.house` is on, under either rules.
 *
 * Owner: lane `hits`. Everything here is this painter's own; today's (fx.ts) is asked for nothing any more, and the
 * constructor's first argument goes with the renderer's next change. The stops are not here (the page's camera:
 * `FightLeagueLayer.cameraCue()`, lane `frame`), the last blow's cut and halves neither (houseFinish.ts).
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
import {
  EV_BLINK,
  EV_BLOCK,
  EV_CAST,
  EV_CLASH,
  EV_CUT,
  EV_HEAL,
  EV_LIGHTNING,
  EV_POP,
  EV_RIM,
  EV_SHOCK,
  EV_SLAM,
  FL_BLOW_CAP,
  FL_EVENT_CAP,
  FL_MAX_SLOTS,
  FL_TRAIL_LEN,
  FL_VIA_ABILITY,
  type FightLeagueView,
  type FlBlow,
  type FlEvent,
  type FlField,
  type FlFighter,
} from "@/lib/physics/modes/fightLeague";
import { FL2_HEAVY, FL2_MEDIUM } from "@/lib/physics/modes/fightLeagueRules2";
import { clipFont } from "../clipType";
import type { FightLeagueLabels, FlFrame } from "./frame";
import type { FlFxPainter } from "./fx";
import { HOUSE_BODY_GAP, type HouseBodies } from "./houseBodies";
import type { FlHouseInk } from "./houseColour";
import { FL_HOUSE_FINISH, FL_HOUSE_STILL } from "./houseFinish";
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

/**
 * Leaves the standing bodies but `own` out of what is drawn next round (`x`, `y`), nothing of it farther off than `reach`: a chip or a sign
 * that would cross a health goes behind that body. True where it had to: the caller restores the context.
 */
function behindBodies(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, x: number, y: number, reach: number, own: FlFighter | null): boolean {
  let cut = false;
  for (const f of view.fighters) {
    if (!f.alive || f === own) continue;
    const fx = fr.x(f);
    const fy = fr.y(f);
    const r = (1 + HOUSE_BODY_GAP) * f.r;
    if (Math.hypot(fx - x, fy - y) >= reach + r) continue;
    if (!cut) ctx.save();
    cut = true;
    ctx.beginPath();
    ctx.rect(x - reach, y - reach, 2 * reach, 2 * reach);
    ctx.moveTo(fx + r, fy);
    ctx.arc(fx, fy, r, 0, TWO_PI);
    ctx.clip("evenodd");
  }
  return cut;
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

/** The number on show: the blow it says, its words and size, its place, told from the arena's middle in half sides, where its victim was then, how long it has been nearer to somebody else, whether that is its second, and since when it goes (Infinity: it stays). */
interface NumberOnShow {
  serial: number;
  moved: boolean;
  out: number;
  half: number;
  text: string;
  font: string;
  px: number;
  w: number;
  h: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lost: number;
  seen: number;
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
    for (let i = 0; i < 60 && Math.hypot(Math.abs(dx) + hw, Math.abs(dy) + hh) > h; i++) {
      dx *= 0.95;
      dy *= 0.95;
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

/** Its place: at least so clear of every body, and no farther from its victim's disc than this (radii). */
const CLEAR = 1.08;
const NEAR = 1;
/** What a place costs (radii of the victim), from never to rather not: over a body; away from its victim, or nearer to another; on something bright; in the way of the bodies, all in all at most. */
const ON_BODY = 1000;
const ASTRAY = 200;
const ON_BRIGHT = 60;
const AHEAD_MOST = 40;
const AHEAD_K = 4;
const OWN_K = 40;
const OWN_LEAD = 1.2;
/** … and so it should still be this long on (ms). */
const OWN_MS = 350;
const OWN_LATER_K = 20;
/** A body that comes to the number, from so deep in its box on (radii; a mere touch does not), sends it once to the next free place, if that is in its first half; later it ends it: gone in this time, and gone before the body is that deep (the healths stand deeper). */
const NUMBER_YIELD_MS = 90;
const NUMBER_YIELD = [0.08, 0.32] as const;
const NUMBER_MOVES_MS = 350;

/** The number goes with its victim (not under reduced motion), and ends once somebody else has been nearer to it for so long, all in all (ms). */
const LOST_MS = 80;
/** Where the number will have gone with its victim, every 90 ms of its time (world px; `placeNumber()` fills it). */
const AHEAD_MS = 90;
const WENT = new Float64Array(2 * Math.ceil(HOUSE_NUMBER_MS / AHEAD_MS));

/** How far a box round (x, y) is from the disc of `f`, `ms` on (below 0: over it). */
function gapTo(fr: FlFrame, field: FlField, f: FlFighter, ms: number, x: number, y: number, hw: number, hh: number): number {
  const lim = Math.max(1, field.half - f.r);
  const fx = ms > 0 ? ahead(fr.x(f), f.vx, ms, field.cx, lim) : fr.x(f);
  const fy = ms > 0 ? ahead(fr.y(f), f.vy, ms, field.cy, lim) : fr.y(f);
  return Math.hypot(Math.max(0, Math.abs(x - fx) - hw), Math.max(0, Math.abs(y - fy) - hh)) - f.r;
}

/** Whether a line `w` px to either side meets a box round (x, y): bone on bone, the number could not be read. */
function lineMeets(x: number, y: number, hw: number, hh: number, x0: number, y0: number, x1: number, y1: number, w: number): boolean {
  const n = 1 + Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, hh));
  for (let i = 0; i <= n; i++) if (depth(x, y, hw, hh, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, w) > 0) return true;
  return false;
}

/** Whether a box round (x, y) meets a strike, a cut, a beam or the square of a fused charge. */
function onBright(fr: FlFrame, view: FightLeagueView, field: FlField, full: number, x: number, y: number, hw: number, hh: number): boolean {
  for (let s = Math.max(0, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
    const e = view.events[s % FL_EVENT_CAP];
    const age = fr.now - e.t;
    const r = view.fighters[e.slot]?.r ?? fr.unit;
    if (e.kind === EV_LIGHTNING && age >= 0 && age < BOLT_MS) {
      const b = boltAt(field, e, r, s === full);
      if (b.y1 > b.y0 && lineMeets(x, y, hw, hh, b.x0, b.y0, e.x, b.y1, 1.2 * b.w)) return true;
    } else if (e.kind === EV_CUT && age >= 0 && age < CUT_MS && lineMeets(x, y, hw, hh, e.x, e.y, e.x2, e.y2, 0.35 * r)) return true;
  }
  for (const b of view.beams) if (b.active && fr.now >= b.born && lineMeets(x, y, hw, hh, b.x0, b.y0, b.x1, b.y1, b.width / 2)) return true;
  for (const t of view.tasks) if (t.active && t.kind === "shock" && depth(x, y, hw, hh, t.x, t.y, 0.6 * (view.fighters[t.owner]?.r ?? fr.unit)) > 0) return true;
  return false;
}

/** What stands in the way of a box round (x, y) that belongs to `victim`, in px: a body now, a place that is another's, something bright, a weapon's head, a name, a body in the next moments. */
function inTheWay(fr: FlFrame, view: FightLeagueView, field: FlField, victim: FlFighter | undefined, r: number, full: number, x: number, y: number, hw: number, hh: number): number {
  let cost = 0;
  let come = 0;
  const own = victim?.alive ? gapTo(fr, field, victim, 0, x, y, hw, hh) : 0;
  const far = 2 * Math.round(OWN_MS / AHEAD_MS);
  const lx = x + WENT[far];
  const ly = y + WENT[far + 1];
  const later = victim?.alive ? gapTo(fr, field, victim, OWN_MS, lx, ly, hw, hh) : 0;
  if (own > NEAR * r) cost += ASTRAY * r;
  for (const f of view.fighters) {
    if (!f.alive) continue;
    const fx = fr.x(f);
    const fy = fr.y(f);
    const lim = Math.max(1, field.half - f.r);
    const over = depth(x, y, hw, hh, fx, fy, CLEAR * f.r);
    if (over > 0) cost += ON_BODY * (r + over);
    if (victim?.alive && f !== victim) {
      // (nearer to its victim than to anybody else, and plainly so)
      const lead = gapTo(fr, field, f, 0, x, y, hw, hh) - own;
      cost += (lead < 0.1 * r ? 1.5 * ASTRAY * r : 0) + OWN_K * Math.max(0, OWN_LEAD * r - lead);
      come += OWN_LATER_K * Math.min(r, Math.max(0, later - gapTo(fr, field, f, OWN_MS, lx, ly, hw, hh)));
    }
    for (let ms = AHEAD_MS, i = 2; ms < HOUSE_NUMBER_MS; ms += AHEAD_MS, i += 2) come += AHEAD_K * (1 - ms / 900) * depth(x + WENT[i], y + WENT[i + 1], hw, hh, ahead(fx, f.vx, ms, field.cx, lim), ahead(fy, f.vy, ms, field.cy, lim), CLEAR * f.r);
    for (let under = 0; under < 2; under++) {
      const tag = tagReach(view, field, f, under === 0);
      if (tag > 0) cost += 6 * depth(x, y, hw, hh, fx, fy + (under ? tag - 0.35 : 0.35 - tag) * f.r, 0.6 * f.r);
    }
    for (const w of f.weapons) {
      const l = f.r * (1 + w.spec.reach * f.reachK);
      if (l > 0.8 * field.half) continue; // (a shot's range, not an arm's length)
      cost += 10 * depth(x, y, hw, hh, fx + Math.cos(w.angle) * l, fy + Math.sin(w.angle) * l, 0.6 * f.r);
    }
  }
  if (onBright(fr, view, field, full, x, y, hw, hh)) cost += ON_BRIGHT * r;
  return cost + Math.min(AHEAD_MOST * r, come);
}

/** The places tried: twenty-four round the victim, the way of the blow first; a grid as far round it as a number may stand; then one over the arena, for a victim between others. */
const AROUND = 24;
const GRID = 11;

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
  const full = fullShape(fr, view);
  const lim = Math.max(1, field.half - r);
  for (let i = 0; i < WENT.length; i += 2) {
    const goes = victim?.alive && !fr.still;
    WENT[i] = goes ? ahead(vx, victim.vx, (i / 2) * AHEAD_MS, field.cx, lim) - vx : 0;
    WENT[i + 1] = goes ? ahead(vy, victim.vy, (i / 2) * AHEAD_MS, field.cy, lim) - vy : 0;
  }
  let best = Infinity;
  for (let i = 0; i < AROUND + 2 * GRID * GRID; i++) {
    let wx: number;
    let wy: number;
    let cost: number;
    if (i < AROUND) {
      const turn = (i + 1) >> 1;
      const d = (turn * (i % 2 ? 1 : -1) * TWO_PI) / AROUND;
      wx = vx + Math.cos(a + d) * (1.5 * r + hw);
      wy = vy + Math.sin(a + d) * (1.5 * r + hh);
      cost = 0.1 * turn * r;
    } else {
      const g = (i - AROUND) % (GRID * GRID);
      const wide = i - AROUND >= GRID * GRID;
      const u = (2 * (g % GRID)) / (GRID - 1) - 1;
      const v = (2 * Math.floor(g / GRID)) / (GRID - 1) - 1;
      wx = wide ? field.cx + u * field.half : vx + u * (hw + (1 + NEAR) * r);
      wy = wide ? field.cy + v * field.half : vy + v * (hh + (1 + NEAR) * r);
      cost = 1.5 * r;
    }
    const at = keepInView(fr, field, wx, wy, hw, hh, gap);
    const x = at.x;
    const y = at.y;
    // (how far it stands from the victim, over the least there is)
    cost += 8 * Math.max(0, Math.hypot(Math.max(0, Math.abs(x - vx) - hw), Math.max(0, Math.abs(y - vy) - hh)) - (1 + NEAR) * r);
    if (cost >= best) continue;
    cost += inTheWay(fr, view, field, victim, r, full, x, y, hw, hh);
    if (cost < best) {
      best = cost;
      n.x = x;
      n.y = y;
    }
  }
  n.half = field.fullHalf || field.half;
  n.x = (n.x - field.cx) / n.half;
  n.y = (n.y - field.cy) / n.half;
  n.vx = (vx - field.cx) / n.half;
  n.vy = (vy - field.cy) / n.half;
  n.seen = fr.now;
}

/** The number goes with its victim, as far as the arena lets it: its place in this frame. */
function followNumber(fr: FlFrame, field: FlField, victim: FlFighter | undefined, n: NumberOnShow, half: number, hw: number, hh: number, gap: number): typeof AT {
  if (victim?.alive && !fr.still) {
    const vx = (fr.x(victim) - field.cx) / half;
    const vy = (fr.y(victim) - field.cy) / half;
    n.x += vx - n.vx;
    n.y += vy - n.vy;
    n.vx = vx;
    n.vy = vy;
  }
  return keepInView(fr, field, field.cx + n.x * half, field.cy + n.y * half, hw, hh, gap);
}

/** Lets the number go once it has stood nearer to somebody else than to its victim for `LOST_MS` in all: it would be read as theirs. */
function letGo(fr: FlFrame, view: FightLeagueView, field: FlField, victim: FlFighter | undefined, n: NumberOnShow, x: number, y: number): void {
  const since = Math.min(2 * STEP_MS, Math.max(0, fr.now - n.seen)); // (a gap in the frames says nothing about the time between)
  n.seen = fr.now;
  if (!victim?.alive) return;
  const own = gapTo(fr, field, victim, 0, x, y, n.w / 2, n.h / 2);
  let near = false;
  for (const f of view.fighters) near ||= f.alive && f !== victim && gapTo(fr, field, f, 0, x, y, n.w / 2, n.h / 2) < own;
  if (near) n.lost += since;
  else if (n.lost >= LOST_MS && !(n.out <= fr.now)) n.lost = 0;
  if (n.lost >= LOST_MS && !(n.out <= fr.now)) n.out = fr.now;
}

/** How deep a body stands in the number's box (radii). */
function bodyIn(fr: FlFrame, view: FightLeagueView, x: number, y: number, hw: number, hh: number): number {
  let deep = 0;
  for (const f of view.fighters) if (f.alive) deep = Math.max(deep, depth(x, y, hw, hh, fr.x(f), fr.y(f), f.r) / f.r);
  return deep;
}

/** How much of the number is left with a body `deep` in it (1: all of it). It gives way to one that comes to it, and does not come back. */
function yieldOf(fr: FlFrame, n: NumberOnShow, deep: number): number {
  if (deep > NUMBER_YIELD[0] && !(n.out <= fr.now)) n.out = fr.now;
  if (!(n.out <= fr.now)) return 1;
  if (fr.still) return 0;
  return Math.max(0, Math.min(1 - (fr.now - n.out) / NUMBER_YIELD_MS, (NUMBER_YIELD[1] - deep) / (NUMBER_YIELD[1] - NUMBER_YIELD[0])));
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

  /** The floor cracks where a strike or a giant hit lands, whatever its size: once, so not where its blow has opened one already. */
  strike(fr: FlFrame, view: FightLeagueView, field: FlField, e: FlEvent): void {
    let share = 0;
    let r = fr.unit;
    let a = Math.PI / 2;
    for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
      const b = view.blows[s % FL_BLOW_CAP];
      if (b.t < e.t - STEP_MS) break; // (a blow tells of its step's first hit)
      const f = view.fighters[b.slot];
      if (!f || Math.hypot(b.x - e.x, b.y - e.y) > f.r) continue;
      if (opens(b)) return;
      share = b.share;
      r = f.r;
      a = Math.atan2(b.dy, b.dx);
    }
    this.add(field, e.x, e.y, (1.5 + 3 * share) * r, a, fr.inks[e.slot]?.main ?? CLIP.bone, e.t);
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
      if (e.kind === EV_SHOCK && e.aux === 0) this.shock(fr, field, e);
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

  /** A shockwave's ring (`drawShock()`) meets the walls within its reach: each gives as the ring comes to it, the less the farther it has come. */
  private shock(fr: FlFrame, field: FlField, e: FlEvent): void {
    const round = field.kind === "circle";
    const dx = e.x - field.cx;
    const dy = e.y - field.cy;
    const off = Math.hypot(dx, dy);
    for (let side = 0; side < (round ? 1 : 4); side++) {
      const d = field.half - (round ? off : side === 0 ? -dy : side === 1 ? dx : side === 2 ? dy : -dx);
      if (!(d < e.value)) continue;
      const t = e.t + shockAt(Math.max(0, d) / e.value);
      const age = fr.now - t;
      if (!(age >= 0 && age < BEND_MS)) continue;
      const x = round ? field.cx + (off > 0 ? dx / off : 1) * field.half : side === 1 ? field.cx + field.half : side === 3 ? field.cx - field.half : e.x;
      const y = round ? field.cy + (off > 0 ? dy / off : 0) * field.half : side === 0 ? field.cy - field.half : side === 2 ? field.cy + field.half : e.y;
      this.add(field, x, y, HOUSE_BEND.bounce + (HOUSE_BEND.slam - HOUSE_BEND.bounce) * (1 - Math.max(0, d) / e.value), t);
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

// --- heavy-rules --- the abilities: a ring closes on the caster, its name rises under the arena, one large flat shape appears

/** The ring's time, up to the cast; the word's, and its way up; a strike's, a shockwave's, a burst's and a blink's copies' (ms). */
export const HOUSE_CAST_MS = 300;
export const HOUSE_WORD_MS = 1300;
const WORD_IN_MS = 160;
const WORD_OUT_MS = 100;
/** The caster's square before the word (in its letters' size), and where the word begins (in squares). */
const WORD_SQUARE = 0.52;
const WORD_GAP = 1.4;
const BOLT_MS = 300;
const SHOCK_MS = 380;
const BURST_MS = 300;
const BLINK_MS = 260;
/** A cut across the arena: whole for the first part, then it thins. */
const CUT_MS = 260;
const CUT_HOLD_MS = 90;
/** The plus over a healed body. */
const HEAL_MS = 300;
/** A step of the simulation. */
const STEP_MS = 1000 / 60;
/** A blow is told by its first hit: what dealt it may have begun up to a step after that (ms). */
const SAME_BLOW_MS = 1.5 * STEP_MS;
/** The ring that closes: from this many radii of the caster to that many. */
const CAST_RING = [2.6, 1.3] as const;
/** The line of a shape across the arena, and of one that gives way to another (px of the design). */
const FULL_LINE = 8;
export const THIN_LINE = 3;

/** How far a shockwave's ring has come at `age`, of its reach. */
function shockOpen(fr: FlFrame, age: number): number {
  return fr.still ? 1 : ease(START + (1 - START) * (age / SHOCK_MS));
}

/** When it comes that far (ms from the cast): the other way round. */
function shockAt(open: number): number {
  return Math.max(0, (SHOCK_MS * (1 - Math.cbrt(1 - open) - START)) / (1 - START));
}

/** Whether the match is decided: the last blow's cut has the arena, and no ability is drawn any more but the one that struck it (`lastStroke()`). */
export function decided(fr: FlFrame, view: FightLeagueView): boolean {
  return view.matchOver || fr.endMs >= 0;
}

/**
 * How much is left of what dealt the last blow (1 to 0): it holds with everything else and goes with the cut, so nobody falls to
 * nothing. (Under the classic rules the verdict waits for the shots in the air, and the ability has run its own time by then.)
 */
export function lastStroke(fr: FlFrame, view: FightLeagueView): number {
  const t = fr.endMs;
  if (!view.matchOver || !(t >= 0) || view.byTime || view.rules !== "heavy") return 0;
  if (fr.still) return t < FL_HOUSE_STILL.cut ? 1 : 0;
  const { hold, cut } = FL_HOUSE_FINISH;
  return t < hold ? 1 : t < cut[1] ? 1 - ((t - hold) / (cut[1] - hold)) ** 2 : 0;
}

/** The blow that decided the match, or null: none (the clock), or it is no longer in the ring. */
export function lastBlow(view: FightLeagueView): FlBlow | null {
  if (!view.matchOver || view.byTime) return null;
  for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
    const b = view.blows[s % FL_BLOW_CAP];
    if (b.t < view.show.matchStartMs) return null;
    if (b.ko === 2) return b;
  }
  return null;
}

/** The weapon that dealt a blow (its place among the striker's), −1 an ability: `FlBlow.src`. */
const weaponOf = (b: FlBlow) => (b.src >= 0 && (b.src & 7) < 7 ? b.src & 7 : -1);

/** How far (`x`, `y`) lies from the line between two points. */
function lineTo(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const l2 = (x1 - x0) ** 2 + (y1 - y0) ** 2;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l2)) : 0;
  return Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0));
}

/** The shape that dealt the last blow, as `fullShape()` answers it (−1: none did): the strike, the ring or the cut of that step, or the beam that lay on the fallen then. */
function struckShape(view: FightLeagueView, b: FlBlow): number {
  const weapon = weaponOf(b);
  const r = view.fighters[b.slot]?.r ?? 0;
  if (weapon < 0) {
    let best = -1;
    let near = Infinity;
    for (let s = view.eventSerial - 1; s >= 0 && s >= view.eventSerial - FL_EVENT_CAP; s--) {
      const e = view.events[s % FL_EVENT_CAP];
      if (e.slot !== b.by || Math.abs(e.t - b.t) >= SAME_BLOW_MS) continue;
      const d = e.kind === EV_LIGHTNING ? Math.hypot(e.x - b.x, e.y - b.y) : e.kind === EV_SHOCK && e.aux === 0 ? Math.hypot(e.x - b.x, e.y - b.y) - e.value : e.kind === EV_CUT ? lineTo(b.x, b.y, e.x, e.y, e.x2, e.y2) : Infinity;
      if (d > 1.5 * r || d >= near) continue;
      best = s;
      near = d;
    }
    if (best >= 0) return best;
  }
  // (the rules have put the beams out with the match: its time tells which was lit)
  for (let i = 0; i < view.beams.length; i++) {
    const q = view.beams[i];
    if (q.owner === b.by && q.ability === weapon < 0 && (weapon < 0 || q.weapon === weapon) && q.born < b.t + SAME_BLOW_MS && q.until > b.t && lineTo(b.x, b.y, q.x0, q.y0, q.x1, q.y1) < q.width / 2 + 1.1 * r) return FULL_BEAM + i;
  }
  return -1;
}

/** What `fullShape()` answers for the beam at `view.beams[i]`: this plus `i` (an event of the ring: its serial). */
export const FULL_BEAM = 2 ** 40;

/**
 * The one shape across the arena of this frame (−1: none): a strike, a shockwave, a cut or an ability's beam. The first to begin keeps the
 * arena until it is over – of the cuts of one caster the newest takes over –; what comes meanwhile is drawn small or as a thin line, so
 * nothing that hurts is ever left out. (A fused charge is never one: `drawTasks()` keeps it small until it goes off.) Once the match
 * is decided it is the one that dealt the last blow, until the cut goes, and no other.
 */
export function fullShape(fr: FlFrame, view: FightLeagueView): number {
  if (decided(fr, view)) {
    const last = lastStroke(fr, view) > 0 ? lastBlow(view) : null;
    return last ? struckShape(view, last) : -1;
  }
  let best = -1;
  let from = Infinity;
  let low = 0;
  for (let s = Math.max(0, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
    const e = view.events[s % FL_EVENT_CAP];
    const life = e.kind === EV_LIGHTNING ? BOLT_MS : e.kind === EV_SHOCK && e.aux === 0 ? SHOCK_MS : e.kind === EV_CUT ? CUT_MS : 0;
    const age = fr.now - e.t;
    if (!(age >= 0 && age < life)) continue;
    if (e.kind === EV_CUT && best >= 0 && view.events[best % FL_EVENT_CAP].kind === EV_CUT && view.events[best % FL_EVENT_CAP].slot === e.slot) {
      best = s;
      continue;
    }
    // (of the strikes of one cast the longest is the large one)
    if (e.t > from || (e.t === from && e.y <= low)) continue;
    best = s;
    from = e.t;
    low = e.y;
  }
  for (let i = 0; i < view.beams.length; i++) {
    const b = view.beams[i];
    if (!b.active || !b.ability || !(fr.now >= b.born) || b.born >= from) continue;
    best = FULL_BEAM + i;
    from = b.born;
  }
  return best;
}

/** The zigzag of a strike, from its top to its point: half widths across, shares of its length down. */
const BOLT = [-0.7, 0, -1.25, 0.44, -0.32, 0.405, -0.95, 0.75, -0.12, 0.715, 0, 1, 0.95, 0.575, 0.2, 0.6, 1.15, 0.255, 0.36, 0.285, 0.9, 0] as const;

/** Where `boltAt()` answers: a strike's top, its point's height, and half its width. */
const BOLT_AT = { x0: 0, y0: 0, y1: 0, w: 0 };

/** Where a strike runs, from the top wall if it is the frame's large shape, else from a little over the victim. */
function boltAt(field: FlField, e: FlEvent, r: number, full: boolean): typeof BOLT_AT {
  const px = designPx(field);
  const y1 = e.y - 0.55 * r;
  const y0 = full ? field.cy - field.half - 20 * px : y1 - 2.6 * r;
  // (it leans in from the middle's side)
  const lean = full ? 150 * px : 0.5 * r;
  const lim = field.half - 120 * px;
  const dir = e.x > field.cx + 0.24 * field.half ? -1 : 1;
  BOLT_AT.x0 = Math.min(field.cx + lim, Math.max(field.cx - lim, e.x + dir * lean));
  BOLT_AT.y0 = y0;
  BOLT_AT.y1 = y1;
  BOLT_AT.w = Math.min(92 * px, 0.2 * (y1 - y0));
  return BOLT_AT;
}

/** A strike on (`x`, `y`): one bone zigzag, `left` of its width. */
function drawBolt(ctx: CanvasRenderingContext2D, fr: FlFrame, field: FlField, e: FlEvent, r: number, age: number, full: boolean, left = 1): void {
  const { x0, y0: top, y1, w: wide } = boltAt(field, e, r, full);
  const L = y1 - top;
  if (!(L > 0)) return;
  // (whole to a third of its time, then it narrows to nothing)
  const u = fr.still ? 0 : Math.max(0, (age / BOLT_MS - 0.3) / 0.7);
  const w = wide * (1 - u * u) * left;
  const side = x0 < e.x ? -1 : 1;
  ctx.fillStyle = CLIP.bone;
  ctx.beginPath();
  for (let i = 0; i < BOLT.length; i += 2) {
    const t = BOLT[i + 1];
    ctx.lineTo(x0 + (e.x - x0) * t + BOLT[i] * w * side, top + L * t);
  }
  ctx.closePath();
  ctx.fill();
}

/** A cut from wall to wall, pointed at both ends, as wide in its middle as it hurts (`h` on either side); one that gives way is a thin line. */
function drawCut(ctx: CanvasRenderingContext2D, fr: FlFrame, e: FlEvent, h: number, px: number, age: number, full: boolean, colour: string): void {
  if (!full) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = THIN_LINE * px;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x2, e.y2);
    ctx.stroke();
    return;
  }
  const w = h * (fr.still ? 1 : 1 - Math.max(0, (age - CUT_HOLD_MS) / (CUT_MS - CUT_HOLD_MS)) ** 2);
  const l = Math.hypot(e.x2 - e.x, e.y2 - e.y) || 1;
  const nx = -(e.y2 - e.y) / l;
  const ny = (e.x2 - e.x) / l;
  for (let i = 0; i < 2; i++) {
    const b = i ? 0.42 * w : w;
    ctx.fillStyle = i ? CLIP.bone : colour;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo((e.x + e.x2) / 2 + nx * b, (e.y + e.y2) / 2 + ny * b);
    ctx.lineTo(e.x2, e.y2);
    ctx.lineTo((e.x + e.x2) / 2 - nx * b, (e.y + e.y2) / 2 - ny * b);
    ctx.closePath();
    ctx.fill();
  }
}

const BURST_FAN = Array.from({ length: 16 }, (_, i) => (i % 2 ? 1 : (i * Math.PI) / 8));

/** The flat copies of a body behind a burst of speed (steps back in its trail) and a blink (shares of the way), the farthest first, each nearer to the ground's colour. */
const COPIES = 3;
const COPY_STEPS = [9, 6, 3] as const;
const COPY_WAY = [0, 0.34, 0.68] as const;
const COPY_FADE = [0.8, 0.66, 0.5] as const;

/** Whether a burst (`until`) runs that is the fighter's own, not a transform's: its new size tells of that one. */
function bursts(f: FlFighter, now: number, until: number, mult: number): boolean {
  return now < until && mult > 1 && !(now < f.transformUntil && until === f.transformUntil);
}

/** Fills the current path in bone, cut out of what is behind it by an edge of the ground: a sign over a body. */
function fillSign(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.lineJoin = "round";
  ctx.lineWidth = 0.14 * r;
  ctx.strokeStyle = CLIP.ground;
  ctx.stroke();
  ctx.fillStyle = CLIP.bone;
  ctx.fill();
}

/** The corner brackets round a held body, `d` radii from its middle. */
function drawBrackets(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, d: number): void {
  const a = d * r;
  const l = (d - 0.52) * r;
  const w = (d - 0.15) * r;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1;
    const sy = i < 2 ? -1 : 1;
    ctx.moveTo(x + sx * a, y + sy * a);
    ctx.lineTo(x + sx * l, y + sy * a);
    ctx.lineTo(x + sx * l, y + sy * w);
    ctx.lineTo(x + sx * w, y + sy * w);
    ctx.lineTo(x + sx * w, y + sy * l);
    ctx.lineTo(x + sx * a, y + sy * l);
    ctx.closePath();
  }
  fillSign(ctx, r);
}

/** Two chevrons, the lower one's foot at `y`. */
function drawChevrons(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const b = y - 0.26 * i * r;
    ctx.moveTo(x - 0.42 * r, b - 0.13 * r);
    ctx.lineTo(x, b - 0.39 * r);
    ctx.lineTo(x + 0.42 * r, b - 0.13 * r);
    ctx.lineTo(x + 0.42 * r, b);
    ctx.lineTo(x, b - 0.26 * r);
    ctx.lineTo(x - 0.42 * r, b);
    ctx.closePath();
  }
  fillSign(ctx, r);
}

/** A plus, its foot at `y`. */
function drawPlus(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const a = (PLUS_H / 2) * r;
  const b = 0.12 * r;
  ctx.beginPath();
  ctx.moveTo(x - b, y - 2 * a);
  ctx.lineTo(x + b, y - 2 * a);
  ctx.lineTo(x + b, y - a - b);
  ctx.lineTo(x + a, y - a - b);
  ctx.lineTo(x + a, y - a + b);
  ctx.lineTo(x + b, y - a + b);
  ctx.lineTo(x + b, y);
  ctx.lineTo(x - b, y);
  ctx.lineTo(x - b, y - a + b);
  ctx.lineTo(x - a, y - a + b);
  ctx.lineTo(x - a, y - a - b);
  ctx.lineTo(x - b, y - a - b);
  ctx.closePath();
  fillSign(ctx, r);
}

/**
 * A ring round a body in `n` dashes, each `share` of its piece of the round (`n` 1, `share` 1: a whole ring), turned by `turn`, in
 * bone on an edge of the ground. The dashes are arcs of one path: `setLineDash()` would make a list a frame.
 */
function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, share: number, turn: number): void {
  const step = TWO_PI / n;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = turn + i * step;
    ctx.moveTo(x + RING * r * Math.cos(a), y + RING * r * Math.sin(a));
    ctx.arc(x, y, RING * r, a, a + share * step);
  }
  ctx.strokeStyle = CLIP.ground;
  ctx.lineWidth = (RING_LINE + 0.1) * r;
  ctx.stroke();
  ctx.strokeStyle = CLIP.bone;
  ctx.lineWidth = RING_LINE * r;
  ctx.stroke();
}
/** The ring's radius and line (radii); the dashes of a slowed and of a confused one; the confused one's turn a radian (ms). */
const RING = 1.25;
const RING_LINE = 0.1;
const SLOW_DASHES = 7;
/** A shot that slows shows its ring this long, once a slow (ms). */
const SLOW_MS = 300;
const DAZE_DASHES = 14;
const DAZE_TURN_MS = 260;
const PLUS_H = 0.62;

/** The chevrons' height (radii), and where a sign over a body begins: over a plain disc, over a crest. */
const CHEVRONS_H = 0.65;
const OVER = 1.17;
const OVER_CREST = 1.45;

/** How far a name tag reaches from the body it stands under, or over at the arena's foot (radii; 0: no tag. Its places are `HouseBodies.drawTag()`'s). */
function tagReach(view: FightLeagueView, field: FlField, f: FlFighter, over: boolean): number {
  if (view.settings.tags !== "on") return 0; // (this look draws them only for who asked for them)
  const size = Math.max(0.5, (0.024 * field.sqSide) / Math.max(1e-6, field.dk || 1) / f.r);
  if (f.y + (1.2 + size) * f.r > field.cy + field.half !== over) return 0;
  return over ? 1.85 + 0.75 * size : 1.3 + size;
}

/** The room over `f` for a sign of `h` radii (px; below 0: the arena's top is too near). */
function roomOver(fr: FlFrame, field: FlField, f: FlFighter, h: number): number {
  const dx = fr.x(f) - field.cx;
  return fr.y(f) - (overOf(f) + h) * f.r - field.cy + (field.kind === "circle" ? Math.sqrt(Math.max(0, field.half ** 2 - dx * dx)) : field.half);
}
const overOf = (f: FlFighter) => (f.row.look && f.row.look.crest !== "none" ? OVER_CREST : OVER);

/** Whether `f` is held: frozen, choked, in a trap or pinned to a wall. */
function held(f: FlFighter, now: number): boolean {
  return now < f.frozenUntil || f.heldBy >= 0 || now < f.pinUntil;
}
/** The brackets close on a body this fast, from this far (radii) to there. */
const HOLD_MS = 180;
const BRACKETS = [1.8, 1.28] as const;

/** The ring that closes on a caster over the last 300 ms before its ability comes: closed, it fires. (Under reduced motion it stands closed.) */
function drawCasts(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
  const px = view.field ? designPx(view.field) : 1;
  for (const f of view.fighters) {
    const left = f.telegraphUntil - fr.now;
    if (!f.alive || f.telegraphUntil < 0 || !(left < HOUSE_CAST_MS)) continue;
    const p = fr.still ? 1 : 1 - Math.max(0, left) / HOUSE_CAST_MS;
    ctx.strokeStyle = fr.inks[f.slot].main;
    ctx.lineWidth = (6 + 8 * p) * px;
    ctx.beginPath();
    ctx.arc(fr.x(f), fr.y(f), (CAST_RING[0] + (CAST_RING[1] - CAST_RING[0]) * p) * f.r, 0, TWO_PI);
    ctx.stroke();
  }
}

/** The shape that dealt the last blow, as it was in that moment, under the finish's cut and going with it: `left` of its breadth. */
function drawStruck(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, field: FlField, full: number, left: number): void {
  if (full < 0 || full >= FULL_BEAM) return; // (a beam: houseProjectiles.ts)
  const px = designPx(field);
  const e = view.events[full % FL_EVENT_CAP];
  const main = fr.inks[e.slot]?.main ?? CLIP.bone;
  const r = view.fighters[e.slot]?.r ?? fr.unit;
  if (e.kind === EV_LIGHTNING) drawBolt(ctx, fr, field, e, r, 0, true, left);
  else if (e.kind === EV_CUT) drawCut(ctx, fr, e, 0.35 * r * left, px, 0, true, main);
  else {
    // (the ring stands where it met the fallen, if it has come as far)
    const b = lastBlow(view);
    const open = Math.max(shockOpen(fr, 0), b ? Math.min(1, Math.hypot(b.x - e.x, b.y - e.y) / Math.max(1e-6, e.value)) : 0);
    ctx.strokeStyle = main;
    ctx.lineWidth = FULL_LINE * px * left;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.value * open, 0, TWO_PI);
    ctx.stroke();
  }
}

/** The strikes, the shockwaves' rings, the cuts and the bursts of what explodes. */
function drawShapes(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, field: FlField): void {
  const full = fullShape(fr, view);
  const over = decided(fr, view);
  const px = designPx(field);
  if (over) drawStruck(ctx, fr, view, field, full, lastStroke(fr, view));
  for (let s = Math.max(0, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
    const e = view.events[s % FL_EVENT_CAP];
    const age = fr.now - e.t;
    if (!(age >= 0 && age < SHOCK_MS)) continue;
    const main = fr.inks[e.slot]?.main ?? CLIP.bone;
    if (e.kind === EV_LIGHTNING) {
      if (age < BOLT_MS && !over) drawBolt(ctx, fr, field, e, view.fighters[e.slot]?.r ?? fr.unit, age, s === full);
    } else if (e.kind === EV_SHOCK && e.aux === 0) {
      if (over) continue;
      ctx.strokeStyle = main;
      ctx.lineWidth = (s === full ? FULL_LINE : THIN_LINE) * px;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.value * shockOpen(fr, age), 0, TWO_PI);
      ctx.stroke();
    } else if (e.kind === EV_CUT) {
      if (age < CUT_MS && !over) drawCut(ctx, fr, e, 0.35 * (view.fighters[e.slot]?.r ?? fr.unit), px, age, s === full, main);
    } else if (e.kind === EV_SHOCK && e.aux === 1 && age < BURST_MS) {
      // (as far as it hurts)
      const p = runOf(fr, age, BURST_MS);
      fillFan(ctx, BURST_FAN, e.x, e.y, 0, e.value, 0.17 * e.value, p, main);
      fillFan(ctx, BURST_FAN, e.x, e.y, 0, 0.6 * e.value, 0.1 * e.value, p, CLIP.bone);
    }
  }
}

/** The flat copies' colours, a slot's worked out again when its own change. */
class Copies {
  private readonly inks: FlHouseInk[][] = Array.from({ length: FL_MAX_SLOTS }, () => COPY_FADE.map(() => ({ main: "", second: "" })));
  private readonly of: FlHouseInk[] = Array.from({ length: FL_MAX_SLOTS }, () => ({ main: "", second: "" }));

  /** The three colours of a slot's copies. */
  tint(slot: number, ink: FlHouseInk | undefined): void {
    const of = this.of[slot];
    if (!of || !ink || (of.main === ink.main && of.second === ink.second)) return;
    of.main = ink.main;
    of.second = ink.second;
    for (let i = 0; i < COPIES; i++) {
      this.inks[slot][i].main = clipMix(ink.main, CLIP.ground, COPY_FADE[i]);
      this.inks[slot][i].second = clipMix(ink.second, CLIP.ground, COPY_FADE[i]);
    }
  }

  /** Three flat copies of a body along the way of a burst of speed and of a blink. */
  draw(ctx: CanvasRenderingContext2D, bodies: HouseBodies, fr: FlFrame, view: FightLeagueView): void {
    // (once the match is decided the blink that dealt the last blow alone: whole while everything holds, then one by one)
    const over = decided(fr, view);
    const last = over && lastStroke(fr, view) > 0 ? lastBlow(view) : null;
    if (over && !last) return;
    const { hold, cut } = FL_HOUSE_FINISH;
    const since = (BLINK_MS * Math.max(0, fr.endMs - hold)) / (cut[1] - hold);
    for (const f of view.fighters) {
      if (over || !f.alive || !bursts(f, fr.now, f.speedMulUntil, f.speedMul)) continue;
      let nx = fr.x(f);
      let ny = fr.y(f);
      let from = COPIES;
      // (told from the body outwards: a copy that would lie under the one before it is left out, with all behind it)
      while (from > 0) {
        const back = COPY_STEPS[from - 1];
        if (back > f.trailCount) break;
        const i = (f.trailHead - back + 2 * FL_TRAIL_LEN) % FL_TRAIL_LEN;
        const d = Math.hypot(f.trail[2 * i] - nx, f.trail[2 * i + 1] - ny);
        if (d < 0.2 * f.r || d > 4 * f.r) break; // (a standing body, a blink)
        nx = f.trail[2 * i];
        ny = f.trail[2 * i + 1];
        from--;
      }
      for (let c = from; c < COPIES; c++) {
        const i = (f.trailHead - COPY_STEPS[c] + 2 * FL_TRAIL_LEN) % FL_TRAIL_LEN;
        bodies.drawBody(ctx, fr, f.row, f.trail[2 * i], f.trail[2 * i + 1], f.r, this.inks[f.slot][c]);
      }
    }
    for (let s = Math.max(0, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
      const e = view.events[s % FL_EVENT_CAP];
      const f = view.fighters[e.slot];
      if (last && (e.slot !== last.by || weaponOf(last) >= 0 || Math.abs(e.t - last.t) >= SAME_BLOW_MS)) continue;
      const age = last ? since : fr.now - e.t;
      if (e.kind !== EV_BLINK || !f || !(age >= 0 && age < BLINK_MS)) continue;
      // (a short way holds one copy, where it left, not three in a heap)
      const way = Math.hypot(e.x2 - e.x, e.y2 - e.y) / f.r;
      for (let c = 0; c < (way < 1.6 ? (way < 0.3 ? 0 : 1) : COPIES); c++) {
        // (they go one by one, from where it left)
        if (!fr.still && age >= ((c + 1) * BLINK_MS) / COPIES) continue;
        bodies.drawBody(ctx, fr, f.row, e.x + (e.x2 - e.x) * COPY_WAY[c], e.y + (e.y2 - e.y) * COPY_WAY[c], f.r, this.inks[f.slot][c]);
      }
    }
  }
}

/** The signs over the bodies: since when a slot is held (NaN: it is not), and whether its sign stands under it. */
class Signs {
  private readonly heldFrom = new Float64Array(FL_MAX_SLOTS).fill(NaN);
  /** Until when a slot's plus shows. */
  private readonly healUntil = new Float64Array(FL_MAX_SLOTS).fill(-Infinity);
  private readonly under = new Uint8Array(FL_MAX_SLOTS);
  /** Since when a shot has slowed a slot (NaN: none has). */
  private readonly slowFrom = new Float64Array(FL_MAX_SLOTS).fill(NaN);

  clear(): void {
    this.heldFrom.fill(NaN);
    this.slowFrom.fill(NaN);
    this.healUntil.fill(-Infinity);
    this.under.fill(0);
  }

  /** Reads the frame of `f`: a hold's and a slow's beginning. */
  read(f: FlFighter, now: number): void {
    if (!f.alive || !(now < f.slowUntil)) this.slowFrom[f.slot] = NaN;
    else if (Number.isNaN(this.slowFrom[f.slot])) this.slowFrom[f.slot] = now;
    if (!f.alive || !held(f, now)) this.heldFrom[f.slot] = NaN;
    else if (Number.isNaN(this.heldFrom[f.slot])) this.heldFrom[f.slot] = now;
  }

  /** Notes a healing: `slot` got health back at `t`. */
  heal(slot: number, t: number): void {
    if (slot >= 0 && slot < FL_MAX_SLOTS) this.healUntil[slot] = t + HEAL_MS;
  }

  /** The foot of a sign of `h` radii at `f`: over the body, or under it where the arena's top is too near – until there is room and to spare, or it would jump at the wall –, and beyond the name tag there. */
  private footOf(fr: FlFrame, view: FightLeagueView, field: FlField, f: FlFighter, h: number): number {
    const room = roomOver(fr, field, f, h);
    if (room < 0) this.under[f.slot] = 1;
    else if (room > 0.5 * f.r) this.under[f.slot] = 0;
    return fr.y(f) + (this.under[f.slot] ? Math.max(OVER, tagReach(view, field, f, false)) + h : -Math.max(overOf(f), tagReach(view, field, f, true))) * f.r;
  }

  draw(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, field: FlField): void {
    const now = fr.now;
    const slows = now < view.slowTimeUntil;
    for (const f of view.fighters) {
      if (!f.alive) continue;
      const x = fr.x(f);
      const y = fr.y(f);
      const from = this.heldFrom[f.slot];
      const free = Number.isNaN(from);
      const whole = now < f.invulnUntil || now < f.reflectUntil;
      // (an ability slows as long as its ring shows; a shot that slows – a web, ice, hit after hit – says so once, or the ring would never go)
      const slow = now - this.slowFrom[f.slot] < SLOW_MS || (slows && f.team !== view.slowTimeTeam);
      const strong = bursts(f, now, f.dmgMulUntil, f.dmgMul) || bursts(f, now, f.atkMulUntil, f.atkMul);
      const healed = now < this.healUntil[f.slot];
      if (free && !whole && !slow && !(now < f.confusedUntil) && !strong && !healed) continue;
      const cut = behindBodies(ctx, fr, view, x, y, 3 * f.r, f);
      // (one ring a body, and none dashed inside the brackets)
      if (whole) drawRing(ctx, x, y, f.r, 1, 1, 0);
      else if (free && now < f.confusedUntil) drawRing(ctx, x, y, f.r, DAZE_DASHES, 0.45, fr.still ? 0 : now / DAZE_TURN_MS);
      else if (free && slow) drawRing(ctx, x, y, f.r, SLOW_DASHES, 0.66, 0);
      if (!free) drawBrackets(ctx, x, y, f.r, fr.still ? BRACKETS[1] : BRACKETS[0] + (BRACKETS[1] - BRACKETS[0]) * ease((now - from) / HOLD_MS));
      if (strong || healed) {
        // (both at once stand one over the other)
        const foot = this.footOf(fr, view, field, f, (strong ? CHEVRONS_H : 0) + (healed ? PLUS_H + (strong ? 0.12 : 0) : 0));
        if (strong) drawChevrons(ctx, x, foot, f.r);
        if (healed) drawPlus(ctx, x, foot - (strong ? CHEVRONS_H + 0.12 : 0) * f.r, f.r);
      }
      if (cut) ctx.restore();
    }
  }
}

export class HouseFx {
  private readonly cracks = new Cracks();
  private readonly bends = new Bends();
  private readonly number: NumberOnShow = { serial: -1, moved: false, out: Infinity, half: 0, text: "", font: "", px: 0, w: 0, h: 0, x: 0, y: 0, vx: 0, vy: 0, lost: 0, seen: 0 };
  private run = -1;
  private match = -1;
  /** The blows noted: a crack outlives the ring's entry. */
  private seen = 0;
  // --- heavy-rules --- the abilities
  /** The events noted: where a strike or a giant hit lands the floor cracks. */
  private seenEvents = 0;
  private readonly copies = new Copies();
  private readonly signs = new Signs();
  /** The word under the arena: its cast, the room it was measured for, its size and width. */
  private readonly word = { serial: -1, room: 0, max: 0, px: 0, w: 0, font: "" };

  constructor(
    old: FlFxPainter,
    /** The look's bodies: `drawBody()` draws a copy. */
    private readonly bodies: HouseBodies,
  ) {
    void old;
  }

  /** Once a drawn frame, before anything else (the old painter has begun its own): a new run or match starts the painter's memory over (`view.generation`, `view.matchSerial`). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    if (view.generation !== this.run || view.matchSerial !== this.match || view.blowSerial < this.seen || view.eventSerial < this.seenEvents) {
      this.run = view.generation;
      this.match = view.matchSerial;
      this.number.serial = -1;
      this.seen = 0;
      this.seenEvents = 0;
      this.signs.clear();
      this.word.serial = -1;
      this.cracks.clear();
    }
    for (const f of view.fighters) {
      this.signs.read(f, fr.now);
      this.copies.tint(f.slot, fr.inks[f.slot]);
    }
    const field = view.field;
    if (!field) return;
    for (let s = Math.max(this.seen, view.blowSerial - FL_BLOW_CAP); s < view.blowSerial; s++) {
      const b = view.blows[s % FL_BLOW_CAP];
      const f = view.fighters[b.slot];
      if (f && opens(b)) this.cracks.add(field, b.x, b.y, (1.5 + 3 * Math.min(1, b.share)) * f.r, Math.atan2(b.dy, b.dx), fr.inks[b.by]?.main ?? CLIP.bone, b.t);
    }
    this.seen = view.blowSerial;
    for (let s = Math.max(this.seenEvents, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
      const e = view.events[s % FL_EVENT_CAP];
      if (e.kind === EV_LIGHTNING || (e.kind === EV_SHOCK && e.aux === 2)) this.cracks.strike(fr, view, field, e);
      if (e.kind === EV_HEAL) this.signs.heal(e.slot, e.t);
    }
    this.seenEvents = view.eventSerial;
    this.bends.read(fr, view, field);
  }

  /** On the floor, under everything: the cracks, the wedges, an ability's closing ring and its large shape. */
  drawFloor(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    if (view.field) this.cracks.draw(ctx, fr, view.field);
    if (!decided(fr, view)) drawCasts(ctx, fr, view);
    // the wedges of a heavy blow, behind both bodies: the victim's colour
    for (let s = view.blowSerial - 1; s >= 0 && s >= view.blowSerial - FL_BLOW_CAP; s--) {
      const b = view.blows[s % FL_BLOW_CAP];
      const age = fr.now - b.t;
      if (!(age < HOUSE_WEDGE_MS)) break; // (the ring is in time's order)
      const f = view.fighters[b.slot];
      if (!f || !opens(b)) continue;
      fillFan(ctx, HEAVY_FAN, b.x - 0.92 * f.r * b.dx, b.y - 0.92 * f.r * b.dy, Math.atan2(b.dy, b.dx), 3.1 * f.r, 0.36 * f.r, runOf(fr, age, HOUSE_WEDGE_MS), fr.inks[b.slot].main);
    }
    this.copies.draw(ctx, this.bodies, fr, view);
    if (view.field) drawShapes(ctx, fr, view, view.field);
  }

  /**
   * The signs on a fighter that an ability leaves, over the bodies, in bone, and the only place they are drawn (lane `fighters` leaves
   * them out of its body; behind every other body): corner brackets round a held one – frozen, choked, trapped or pinned –, two chevrons over a stronger or
   * faster striking one, a plus over a healed one, a ring round an invulnerable or reflecting one, a dashed ring round a slowed or
   * a confused one. A disarmed fighter's sign is its faint weapon, a loaded giant hit's its large one (houseWeapons.ts); a burst
   * of speed leaves copies (`drawFloor()`). None once the match is decided, but the brackets of a grip that dealt the last blow, while
   * everything holds.
   */
  drawSigns(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    if (view.field && !decided(fr, view)) this.signs.draw(ctx, fr, view, view.field);
    const last = lastStroke(fr, view) > 0 && fr.endMs < (fr.still ? FL_HOUSE_STILL.cut : FL_HOUSE_FINISH.hold) ? lastBlow(view) : null;
    const f = last ? view.fighters[last.slot] : undefined;
    if (!last || !f || weaponOf(last) >= 0 || f.heldBy !== last.by) return;
    const cut = behindBodies(ctx, fr, view, f.x, f.y, 3 * f.r, null);
    drawBrackets(ctx, f.x, f.y, f.r, BRACKETS[1]);
    if (cut) ctx.restore();
  }

  /**
   * The chips of the blows off the place struck, in the victim's colour (two under FL2_MEDIUM, three from it on); four of bone where
   * a shot was blocked or two weapons met; five of its owner's colour where a summoned body or a trap went. They pass behind every body.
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
      const long = (light ? 1.3 : 1.9) * f.r;
      const cut = behindBodies(ctx, fr, view, x, y, long, null);
      fillFan(ctx, light ? LIGHT_FAN : MEDIUM_FAN, x, y, Math.atan2(b.dy, b.dx), long, (light ? 0.17 : 0.24) * f.r, runOf(fr, age, ms), fr.inks[b.slot].main);
      if (cut) ctx.restore();
    }
    for (let s = view.eventSerial - 1; s >= 0 && s >= view.eventSerial - FL_EVENT_CAP; s--) {
      const e = view.events[s % FL_EVENT_CAP];
      const age = fr.now - e.t;
      if (!(age >= 0 && age < POP_MS)) continue; // (an event may be told ahead of its time)
      if (view.matchOver && e.t > (view.byTime ? view.finishMs : view.lastKoMs) + 1000 / 60) continue; // (what goes in the last blow's own step bursts with it; later nothing does: the winner stands alone at the end)
      if (e.kind !== EV_POP && ((e.kind !== EV_BLOCK && e.kind !== EV_CLASH) || age >= WARD_MS)) continue;
      const r = view.fighters[e.slot]?.r ?? fr.unit;
      const cut = behindBodies(ctx, fr, view, e.x, e.y, 1.1 * r, null);
      if (e.kind === EV_POP) fillFan(ctx, POP_FAN, e.x, e.y, 0, 1.1 * r, 0.12 * r, runOf(fr, age, POP_MS), fr.inks[e.slot]?.main ?? CLIP.bone);
      else fillFan(ctx, WARD_FAN, e.x, e.y, 0, 0.8 * r, 0.08 * r, runOf(fr, age, WARD_MS), CLIP.bone);
      if (cut) ctx.restore();
    }
  }

  /**
   * The damage number, in the first free place beside its victim and inside the arena: from FL2_HEAVY on, the newest alone, none
   * for the last blow and none once the fight is decided. It goes with its victim, and ends when it comes to stand at somebody else. It gives way to a body that comes to it: no health is ever covered.
   */
  drawNumbers(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, labels: FightLeagueLabels): void {
    void labels;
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
      if (!placed) {
        n.out = Infinity;
        n.moved = false;
        n.lost = 0;
      }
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
    const hw = (n.w / 2) * k;
    const hh = (n.h / 2) * k;
    const rim = 8 * designPx(field);
    const victim = view.fighters[b.slot];
    let p = followNumber(fr, field, victim, n, half, hw, hh, rim);
    let deep = bodyIn(fr, view, p.x, p.y, hw, hh);
    if (deep > NUMBER_YIELD[0] && !n.moved && age < NUMBER_MOVES_MS) {
      n.moved = true;
      placeNumber(fr, view, field, b, n);
      p = followNumber(fr, field, victim, n, half, hw, hh, rim);
      n.lost = LOST_MS; // (a second place at somebody else is none)
      deep = bodyIn(fr, view, p.x, p.y, hw, hh);
    }
    letGo(fr, view, field, victim, n, p.x, p.y);
    const left = Math.min(yieldOf(fr, n, deep), !fr.still && age > HOUSE_NUMBER_MS - NUMBER_OUT_MS ? (HOUSE_NUMBER_MS - age) / NUMBER_OUT_MS : 1);
    if (!(left > 0)) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(k, k);
    ctx.globalAlpha = left;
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
   * on the baseline `box.y`, letters `box.px` high at most and no wider than `box.w`. The renderer calls it from its overlay with the place
   * of its layout. One name at a time, the newest cast's: up in 160 ms, 1.3 s in all. Once the match is decided the name of the ability that
   * dealt the last blow alone, if it is up: it stays until the verdict comes.
   */
  drawAbilityWord(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, box: { cx: number; y: number; px: number; w: number }): void {
    const over = decided(fr, view);
    const last = over && view.rules === "heavy" ? lastBlow(view) : null;
    // (the finish's clock goes on through the last blow's stop, in which the simulation's stands)
    const end = fr.still ? FL_HOUSE_STILL.cut : FL_HOUSE_FINISH.verdict;
    if (over && (!last || fr.endMs >= end || !(weaponOf(last) < 0 || view.fighters[last.slot]?.lastVia === FL_VIA_ABILITY))) return;
    const now = last ? last.t + fr.endMs : fr.now;
    let at = -1;
    for (let s = Math.max(0, view.eventSerial - FL_EVENT_CAP); s < view.eventSerial; s++) {
      const e = view.events[s % FL_EVENT_CAP];
      if (last && (e.slot !== last.by || last.t - e.t >= HOUSE_WORD_MS - WORD_OUT_MS)) continue;
      const age = last ? Math.max(0, last.t - e.t) : now - e.t;
      if (e.kind === EV_CAST && view.fighters[e.slot] && age >= 0 && age < HOUSE_WORD_MS && (at < 0 || e.t >= view.events[at % FL_EVENT_CAP].t)) at = s;
    }
    if (at < 0) return;
    const e = view.events[at % FL_EVENT_CAP];
    const name = view.fighters[e.slot].row.ability.name;
    const w = this.word;
    ctx.save();
    if (w.serial !== at || w.room !== box.w || w.max !== box.px) {
      w.serial = at;
      w.room = box.w;
      w.max = box.px;
      w.font = clipFont(box.px, 600);
      ctx.font = w.font;
      const width = ctx.measureText(name).width + WORD_SQUARE * box.px * WORD_GAP;
      w.px = box.px * Math.min(1, box.w / Math.max(1e-6, width));
      w.w = (width * w.px) / box.px;
      w.font = clipFont(w.px, 600);
    }
    const age = now - e.t;
    const px = w.px;
    const x = box.cx - w.w / 2;
    // (it comes up from behind an edge under its line)
    const y = box.y + (fr.still ? 0 : (1 - ease(age / WORD_IN_MS)) * 1.1 * px);
    ctx.beginPath();
    ctx.rect(x - px, box.y - 1.1 * px, w.w + 2 * px, 1.4 * px);
    ctx.clip();
    const left = last ? end - fr.endMs : HOUSE_WORD_MS - age;
    if (!fr.still && left < WORD_OUT_MS) ctx.globalAlpha = left / WORD_OUT_MS;
    const q = WORD_SQUARE * px;
    ctx.fillStyle = fr.inks[e.slot].main;
    ctx.fillRect(x, y - 0.61 * px, q, q);
    ctx.translate(x + WORD_GAP * q, y);
    ctx.fillStyle = CLIP.bone;
    ctx.font = w.font;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(name, 0, 0);
    ctx.restore();
  }
}
