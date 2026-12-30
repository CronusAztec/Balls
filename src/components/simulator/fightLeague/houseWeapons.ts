/*
 * --- heavy-rules --- The fighters' weapons in the house look (the theme "plate"): every kind in two flat tones and three forms.
 * Drawn in place of weapons.ts while `fr.house` is on, under either rules.
 *
 * Owner: lane `fighters`. The swung, thrust and worn weapons are drawn here; the held and the orbiting ones still hand over to
 * today's painter (`old`), and the last of them takes the constructor's argument out.
 *
 * How a weapon is drawn: a list of flat parts in the fighter's radii (`houseSwung()`), compiled once for its form, length and size and
 * replayed every frame – first an edge of the ground colour round all of them, which cuts the weapon out of what is behind it, then
 * each in one tone (`houseTones()`): the lit side bone, the far side the owner's colour, the grips its second colour.
 *
 * What a method gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts); (`x`, `y`) where the fighter is drawn. A
 *   method leaves the context as it found it;
 * - the weapon as the hit test has it: `f.weapons[i]` (its `spec`, `angle`, `spec.reach`, `spec.size`) times the fighter's factors –
 *   the reach × `f.reachK`, the width of what it swings × `f.sizeK`, what it throws × `f.shotK`. The drawn length is that reach
 *   exactly (but for a giant hit's, below). All three are 1 under the classic rules;
 * - what an ability does to it, drawn here and nowhere else: disarmed (`fr.now < f.disarmedUntil`) it stands at 35 % alpha; while a
 *   giant hit is loaded (`f.giantLeft > 0`, until the swing that lands it) it is drawn 1.6 times its size, reach and width, for
 *   the look alone: the hit test keeps the weapon's own;
 * - its form: `f.form` (1–3) and `f.formMs`, the simulation ms it last changed (−Infinity: never). The change takes FL2_FORM_MS
 *   (fightLeagueRules2.ts) of `fr.now`, one step under `fr.still`;
 * - the angle: `fr.pose[f.slot]` when it is a number (radians, the opening's raised weapon and the winner's last swing;
 *   houseFinish.ts writes it), else the weapon's own;
 * - its colours: `fr.inks[f.slot]` and `fr.grey[f.slot]`, as houseBodies.ts;
 * - a thing it holds that it will throw (a card, a dagger, a bomb): `fr.shot()`, so that the shot in the air (houseProjectiles.ts,
 *   lane `hits`) is the same object.
 * No clock, no random number, nothing allocated a frame.
 *
 * Order in a frame: `drawWeapons()` of every standing fighter under all bodies, `drawShields()` over them.
 */
import type { FightLeagueView, FlFighter, FlWeaponState } from "@/lib/physics/modes/fightLeague";
import { EV_TRANSFORM, punchExtension, whipExtension } from "@/lib/physics/modes/fightLeague";
import { FL_MAX_SLOTS } from "@/lib/physics/modes/fightLeagueFx";
import type { FlWeaponKind } from "@/lib/physics/modes/fightLeagueRoster";
import { CLIP } from "@/lib/clipLook";
import type { FlFrame } from "./frame";
import { colourGap, mixColour, type FlHouseInk } from "./houseColour";
import { TWO_PI } from "./sprites";
import type { FlWeaponsPainter } from "./weapons";

// --- the drawing kit: flat parts in the fighter's own radii (1 = its radius, the ball's middle at 0, the weapon along +x)

/** The tones of a weapon's parts, by index (`HouseTones`). */
const T_LIT = 0;
const T_FAR = 1;
const T_DARK = 2;
const T_SECOND = 3;
const T_WOOD = 4;
const T_WOOD_FAR = 5;
const T_BODY = 6;
const T_BODY_FAR = 7;
const T_ARM = 8;
const T_LIGHT = 9;
const T_BONE = 10;
const T_GROUND = 11;

/** A path compiled to moves, lines, quadratics, cubics and closes: `at` holds the points in order, so a frame replays it and makes nothing. */
export interface HousePath {
  ops: Uint8Array;
  at: Float64Array;
}
/** One flat part of a weapon: a filled shape, or a line `line` radii wide; `tone` is its place in the tones. */
export interface HousePart extends HousePath {
  tone: number;
  line: number;
}

const MOVE = 0;
const LINE = 1;
const QUAD = 2;
const CUBIC = 3;
const CLOSE = 4;

/** Compiles an SVG path of M, L, H, V, Q, C, A (circles and upright ellipses) and Z, absolute or relative. */
export function housePath(d: string): HousePath {
  const ops: number[] = [];
  const at: number[] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*(?:e-?\d+[^a-zA-Z]*)*)/g)) {
    const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []).map(Number);
    const rel = cmd >= "a";
    const c = cmd.toUpperCase();
    const px = (v: number) => (rel ? x + v : v);
    const py = (v: number) => (rel ? y + v : v);
    if (c === "Z") {
      ops.push(CLOSE);
      x = sx;
      y = sy;
      continue;
    }
    const step = c === "H" || c === "V" ? 1 : c === "Q" ? 4 : c === "C" ? 6 : c === "A" ? 7 : 2;
    for (let i = 0; i + step <= n.length; i += step) {
      if (c === "A") {
        arcOf(x, y, n[i], n[i + 1], n[i + 3] !== 0, n[i + 4] !== 0, px(n[i + 5]), py(n[i + 6]), ops, at);
        [x, y] = [px(n[i + 5]), py(n[i + 6])];
        continue;
      }
      const q: number[] = [];
      if (c === "H") q.push(px(n[i]), y);
      else if (c === "V") q.push(x, py(n[i]));
      else for (let k = 0; k < step; k += 2) q.push(px(n[i + k]), py(n[i + k + 1]));
      ops.push(c === "M" && i === 0 ? MOVE : c === "Q" ? QUAD : c === "C" ? CUBIC : LINE);
      at.push(...q);
      [x, y] = q.slice(-2);
      if (c === "M" && i === 0) [sx, sy] = [x, y];
    }
  }
  return { ops: Uint8Array.from(ops), at: Float64Array.from(at) };
}

/** An elliptic arc from (x0, y0) to (x1, y1) as cubics of a quarter turn at most. */
function arcOf(x0: number, y0: number, rx: number, ry: number, large: boolean, sweep: boolean, x1: number, y1: number, ops: number[], at: number[]): void {
  const ux = (x0 - x1) / 2 / rx;
  const uy = (y0 - y1) / 2 / ry;
  const len = Math.hypot(ux, uy);
  const fit = Math.max(1, len);
  rx *= fit;
  ry *= fit;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / ((len / fit) ** 2 || 1) - 1));
  const cx = (x0 + x1) / 2 + (k * rx * uy) / fit;
  const cy = (y0 + y1) / 2 - (k * ry * ux) / fit;
  const a0 = Math.atan2((y0 - cy) / ry, (x0 - cx) / rx);
  let da = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx) - a0;
  if (sweep && da <= 1e-9) da += TWO_PI;
  if (!sweep && da >= -1e-9) da -= TWO_PI;
  const n = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-6));
  const h = (4 / 3) * Math.tan(da / n / 4);
  for (let i = 0; i < n; i++) {
    const a = a0 + (da * i) / n;
    const b = a0 + (da * (i + 1)) / n;
    ops.push(CUBIC);
    at.push(cx + rx * (Math.cos(a) - h * Math.sin(a)), cy + ry * (Math.sin(a) + h * Math.cos(a)), cx + rx * (Math.cos(b) + h * Math.sin(b)), cy + ry * (Math.sin(b) - h * Math.cos(b)), cx + rx * Math.cos(b), cy + ry * Math.sin(b));
  }
}

/** Lays the compiled path into the context's current path, scaled by `r`. */
export function layHousePath(ctx: CanvasRenderingContext2D, p: HousePath, r: number): void {
  const { ops, at } = p;
  let i = 0;
  for (let k = 0; k < ops.length; k++) {
    switch (ops[k]) {
      case MOVE:
        ctx.moveTo(r * at[i], r * at[i + 1]);
        i += 2;
        break;
      case LINE:
        ctx.lineTo(r * at[i], r * at[i + 1]);
        i += 2;
        break;
      case QUAD:
        ctx.quadraticCurveTo(r * at[i], r * at[i + 1], r * at[i + 2], r * at[i + 3]);
        i += 4;
        break;
      case CUBIC:
        ctx.bezierCurveTo(r * at[i], r * at[i + 1], r * at[i + 2], r * at[i + 3], r * at[i + 4], r * at[i + 5]);
        i += 6;
        break;
      default:
        ctx.closePath();
    }
  }
}

/** The ground-coloured edge that cuts a weapon out of what is behind it (radii, each side). */
export const HOUSE_CUT = 0.1;

/** Draws `parts` in `tones`, `r` world px a radius: first the ground's edge round all of them, then each flat. */
export function drawHouseParts(ctx: CanvasRenderingContext2D, parts: readonly HousePart[], tones: readonly string[], r: number, cut = HOUSE_CUT): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = tones[T_GROUND];
  for (const p of parts) {
    ctx.lineWidth = r * (p.line + 2 * cut);
    ctx.beginPath();
    layHousePath(ctx, p, r);
    ctx.stroke();
  }
  for (const p of parts) {
    ctx.beginPath();
    layHousePath(ctx, p, r);
    if (p.line > 0) {
      ctx.lineWidth = r * p.line;
      ctx.strokeStyle = tones[p.tone];
      ctx.stroke();
    } else {
      ctx.fillStyle = tones[p.tone];
      ctx.fill();
    }
  }
}

// --- the tones: flat, two sides of one light

/** A weapon's tones, and the same with its two sides changed: the light is fixed, so a weapon that turns flashes. */
export interface HouseTones {
  up: readonly string[];
  down: readonly string[];
}

/** The tones of a fighter's weapons in `ink`, `fade` of the way (0 to 1) to the ground: the lit side bone, the far side the owner's own colour, the grips the second colour. */
export function houseTones(ink: FlHouseInk, fade = 0): HouseTones {
  const { ground, bone } = CLIP;
  const light = colourGap(ink.second, bone) < 0.13 ? ink.main : ink.second;
  const list = [
    bone,
    mixColour(ink.main, bone, 0.12),
    mixColour(ink.main, ground, 0.62),
    ink.second,
    mixColour(ink.second, ground, 0.12),
    mixColour(ink.second, ground, 0.45),
    mixColour(ink.main, bone, 0.22),
    mixColour(ink.main, ground, 0.24),
    mixColour(ink.second, ground, 0.35),
    light,
    bone,
    ground,
  ].map((c) => (fade > 0 ? mixColour(c, ground, fade) : c));
  const down = list.slice();
  [down[T_LIT], down[T_FAR]] = [list[T_FAR], list[T_LIT]];
  [down[T_WOOD], down[T_WOOD_FAR]] = [list[T_WOOD_FAR], list[T_WOOD]];
  [down[T_BODY], down[T_BODY_FAR]] = [list[T_BODY_FAR], list[T_BODY]];
  return { up: list, down };
}

/** The tones of a weapon that points along `angle`: the light falls from the upper left. */
export function litTones(tones: HouseTones, angle: number): readonly string[] {
  return Math.sin(-0.72 * Math.PI - angle) > 0 ? tones.down : tones.up;
}

// --- the shapes: every swung weapon in three forms, each form its own outline

/** The weapons that are swung, thrust or worn (the held and the orbiting ones are not in here). */
export type HouseSwung = "hammer" | "mallet" | "pan" | "blade" | "greatsword" | "katana" | "saber" | "trident" | "rapier" | "chainsaw" | "chain" | "hookchain" | "whip" | "tail" | "fist" | "boot" | "claws" | "nose";

/** Which drawing a weapon has, or null for one that is held or orbits. */
export function houseSwungOf(spec: { kind: string; style?: string; look?: string; shape?: string }): HouseSwung | null {
  switch (spec.kind) {
    case "sword":
      if (spec.look === "katana" || spec.look === "saber" || spec.look === "greatsword" || spec.look === "chainsaw" || spec.look === "trident" || spec.look === "rapier") return spec.look;
      return spec.look ? "blade" : spec.style === "glow" ? "saber" : "blade";
    case "hammer":
      return spec.look === "pan" || spec.look === "mallet" ? spec.look : "hammer";
    case "chain":
      return spec.shape === "blades" ? "hookchain" : "chain";
    case "whip":
    case "tail":
    case "claws":
      return spec.kind;
    case "fists":
      return spec.style === "contact" ? "nose" : spec.shape === "kicks" ? "boot" : "fist";
    default:
      return null;
  }
}

/** Every drawing's own size: the hit size (radii) its shapes are drawn for, and how far they stand off the middle there. A head covers at least nine tenths of what it hits. */
const DRAWN: Readonly<Record<HouseSwung, readonly [size: number, half: number]>> = {
  hammer: [0.715, 0.72],
  mallet: [0.715, 0.74],
  pan: [0.715, 0.62],
  blade: [0.26, 0],
  greatsword: [0.26, 0],
  katana: [0.26, 0],
  saber: [0.26, 0],
  trident: [0.26, 0],
  rapier: [0.26, 0],
  chainsaw: [0.26, 0],
  chain: [0.546, 0.44],
  hookchain: [0.546, 0.44],
  whip: [0.39, 0],
  tail: [0.286, 0],
  fist: [1, 1],
  boot: [1, 1],
  claws: [1, 1],
  nose: [1, 1],
};
/** A weapon shorter than this (radii) is drawn this long and pressed together: a hilt, a guard and a tip need the room. */
const SHORTEST = 2.1;
/** Where every weapon leaves the ball (inside its rim). */
const ROOT = 0.8;

type Shape = [d: string, tone: number, line?: number];

const P = (...n: number[]) => {
  let d = "";
  for (let i = 0; i < n.length; i += 2) d += `${i ? "L" : "M"}${n[i].toFixed(4)},${n[i + 1].toFixed(4)}`;
  return `${d}Z`;
};
const box = (x: number, y: number, w: number, h: number) => P(x, y, x + w, y, x + w, y + h, x, y + h);
const disc = (x: number, y: number, r: number) => `M${x - r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`;
/** A shape the axis halves, from its upper outline (from the axis to the axis): whole in the far tone, its upper half lit. */
const halves = (upper: number[], lit = T_LIT, far = T_FAR): Shape[] => {
  const all = upper.slice();
  for (let i = upper.length - 4; i >= 2; i -= 2) all.push(upper[i], -upper[i + 1]);
  return [
    [P(...all), far],
    [P(...upper), lit],
  ];
};
/** The handle of a head: the second colour, darker, with three bands. */
const haft = (x1: number, w: number): Shape[] => {
  const out: Shape[] = halves([ROOT, 0, ROOT, -w / 2, x1, -w / 2, x1, 0], T_WOOD, T_WOOD_FAR);
  for (let i = 0; i < 3; i++) {
    const x = 0.92 + 0.17 * i;
    if (x + 0.14 < x1) out.push([P(x, -w / 2, x + 0.08, -w / 2, x + 0.14, w / 2, x + 0.06, w / 2), T_SECOND]);
  }
  return out;
};
/** The grip of a blade: the second colour, wound. */
const grip = (x0: number, x1: number, w: number): Shape[] => {
  const out: Shape[] = [[box(x0, -w / 2, x1 - x0, w), T_SECOND]];
  for (let x = x0 + 0.1; x < x1 - 0.04; x += 0.13) out.push([P(x, -w / 2, x + 0.045, -w / 2, x + 0.085, w / 2, x + 0.04, w / 2), T_GROUND]);
  return out;
};
const quadAt = (a: number, b: number, c: number, t: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
const cubicAt = (a: number, b: number, c: number, d: number, t: number) => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d;

/** A chain's head in the second form, against the first at the same size (the third has its hooks). */
const HEAVIER = 1.18;

/** The drawings: `e` where the weapon ends (a blade's tip, a head's middle), `k` its width against the drawing's own, `f` its form, `s` the hit size. */
const SHAPES: Readonly<Record<HouseSwung, (e: number, k: number, f: number, s: number) => Shape[]>> = {
  hammer(e, k, f) {
    const w = 0.44 * k;
    const h = 0.72 * k;
    const b = 0.16 * k;
    const peak = f >= 2 ? [e, -h - 0.26 * k] : [];
    const back = f >= 3 ? [e + w, -0.22 * k, e + w + 0.46 * k, 0] : [e + w, 0];
    return [
      ...haft(e - w + 0.06, 0.2 + 0.02 * f),
      ...halves([e - w, 0, e - w, -h + b, e - w + b, -h, ...peak, e + w - b, -h, e + w, -h + b, ...back]),
      [box(e - w, -h + b + 0.1 * k, 2 * w, 0.12 * k), T_SECOND],
      [box(e - w, h - b - 0.22 * k, 2 * w, 0.12 * k), T_SECOND],
      [P(e - 0.13 * k, 0, e, -0.2 * k, e + 0.13 * k, 0, e, 0.2 * k), T_DARK],
    ];
  },
  mallet(e, k, f) {
    const w = 0.42 * k;
    const h = 0.74 * k;
    const face = f >= 2 ? [e - 0.16 * k, -h - 0.08 * k, e, -h - 0.32 * k, e + 0.16 * k, -h - 0.08 * k] : [e, -h - 0.1 * k];
    const back = f >= 3 ? [e + w, -0.22 * k, e + w + 0.46 * k, 0] : [e + w, 0];
    return [
      ...haft(e - w + 0.06, 0.2 + 0.02 * f),
      ...halves([e - w, 0, e - w, -h, ...face, e + w, -h, ...back], T_WOOD, T_WOOD_FAR),
      [box(e - w, -h + 0.12 * k, 2 * w, 0.14 * k), T_LIT],
      [box(e - w, h - 0.26 * k, 2 * w, 0.14 * k), T_FAR],
    ];
  },
  pan(e, k, f) {
    const r = 0.62 * k;
    const R = r * [1, 1.13, 1.26][f - 1];
    const q = 0.8 * r;
    return [
      ...grip(0.82, Math.max(1, e - R + 0.06), f === 3 ? 0.34 : 0.2),
      [disc(e, 0, R), T_DARK],
      [disc(e, 0, q), T_FAR],
      [`M${e - q},0A${q},${q} 0 0 1 ${e + q},0Z`, T_LIT],
    ];
  },
  blade(e, k, f) {
    const w = 0.276 * k;
    const g = 1.36;
    const tip = f >= 3 ? [e - 0.72, -w, e - 0.62, -0.64 * w, e - 0.4, -0.64 * w, e, 0] : [e - 0.42, -w, e, 0];
    const barb = f >= 2 ? [e - 1.12, -w, e - 0.92, -w - 0.24 * k, e - 0.8, -w] : [];
    const o: Shape[] = [...grip(0.84, g, 0.2), ...halves([g + 0.12, 0, g + 0.12, -w, ...barb, ...tip])];
    if (e - g > 1.2) o.push([box(g + 0.3, -0.035, e - g - 1, 0.07), T_DARK]);
    o.push([P(g - 0.02, -0.38 * k, g + 0.2, -0.3 * k, g + 0.2, 0.3 * k, g - 0.02, 0.38 * k), T_SECOND]);
    if (f >= 3) o.push([disc(g + 0.09, 0, 0.1), T_BONE]);
    return o;
  },
  greatsword(e, k, f) {
    const w = 0.36 * k;
    const g = 1.4;
    const at = (q: number) => g + 0.1 + q * (e - g - 0.1);
    // the back edge, from the tip to the guard: one step out, then a second plate on the first
    const steps: number[] = f >= 2 ? [at(0.62), w, at(0.56), w + 0.2 * k] : [at(0.15), w];
    if (f >= 3) steps.push(at(0.36), w + 0.2 * k, at(0.3), w + 0.4 * k, at(0.08), w + 0.4 * k);
    else if (f === 2) steps.push(at(0.08), w + 0.2 * k);
    return [
      ...grip(0.82, g, 0.22),
      [P(g + 0.1, -0.82 * w, at(0.15), -w, e - 0.2, -w, e, -0.1 * w, e - 0.52, w, ...steps, g + 0.1, 0.82 * w), T_FAR],
      [P(g + 0.1, -0.82 * w, at(0.15), -w, e - 0.2, -w, e, -0.1 * w, g + 0.1, 0), T_LIT],
      [box(g + 0.34, -0.09 * k, Math.min(0.9, 0.4 * (e - g)), 0.18 * k), T_DARK],
      [P(g - 0.06, -0.52 * k, g + 0.16, -0.44 * k, g + 0.16, 0.44 * k, g - 0.06, 0.52 * k), T_SECOND],
    ];
  },
  katana(e, k, f) {
    const w = 0.2 * k;
    const g = 1.42;
    const m = (g + e) / 2;
    const s = -0.16;
    const back = f >= 3 ? 0.42 : 0.16;
    const fat = f >= 3 ? 2.1 * w : 1.5 * w; // (the third form's tip is the widest place of the blade)
    const o: Shape[] = [
      ...grip(0.76, g, 0.19),
      [`M${g},${-w}Q${m},${-w + 0.16} ${e},${s}L${e - back},${s + fat}Q${m},${w + 0.16} ${g},${w}Z`, T_FAR],
      [`M${g},${-w}Q${m},${-w + 0.16} ${e},${s}L${e - 0.6 * back},${s + 0.6 * fat}Q${m},${0.16 + 0.3 * w} ${g},${0.1 * w}Z`, T_LIT],
    ];
    if (f >= 2) o.push([P(g + 0.1, w - 0.1, g + 0.56, w - 0.04, g + 0.2, w + 0.3 * k), T_FAR]);
    if (f >= 3) o.push([P(g + 0.1, -w + 0.1, g + 0.56, -w + 0.14, g + 0.22, -w - 0.28 * k), T_LIT]);
    o.push([box(g - 0.03, -0.3 - 0.06 * k, 0.13, 0.6 + 0.12 * k), T_DARK]);
    return o;
  },
  saber(e, k, f) {
    const w = 0.19 * k;
    const g = 1.42;
    const c = w * (f >= 3 ? 0.56 : 0.4);
    const o: Shape[] = [
      [`M${g},${-w}H${e - w}A${w},${w} 0 0 1 ${e - w},${w}H${g}Z`, T_LIGHT],
      [`M${g + 0.05},${-c}H${e - w}A${c},${c} 0 0 1 ${e - w},${c}H${g + 0.05}Z`, T_BONE],
      ...halves([ROOT, 0, ROOT, -0.14, g, -0.14, g, 0]),
      [box(1, -0.14, 0.08, 0.28), T_DARK],
      [box(1.18, -0.14, 0.08, 0.28), T_DARK],
    ];
    if (f >= 2) {
      const l = f >= 3 ? 0.52 : 0.28;
      const y = f >= 3 ? 0.66 : 0.48;
      o.push([P(g - 0.1, -0.16, g - 0.02 + l, -y, g + 0.1, -0.16), T_LIT], [P(g - 0.1, 0.16, g - 0.02 + l, y, g + 0.1, 0.16), T_FAR]);
    }
    o.push([box(g - 0.08, -0.2, 0.12, 0.4), T_DARK]);
    return o;
  },
  trident(e, k, f) {
    const b = e - 0.85 * k;
    const y = 0.56 * k;
    const to = e - (f >= 2 ? 0.06 : 0.3 * k); // (the outer prongs)
    const hook = f >= 3 ? [to - 0.3 * k, -y - 0.02, to - 0.5 * k, -y - 0.28 * k, to - 0.42 * k, -y] : [];
    return [
      ...haft(b, 0.18),
      ...halves([b - 0.12, 0, b - 0.1, -0.34 * k, b + 0.12 * k, -y, ...hook.slice(4), ...hook.slice(2, 4), ...hook.slice(0, 2), to, -y + 0.04 * k, b + 0.32 * k, -y + 0.2 * k, b + 0.14 * k, -0.15 * k, b + 0.3 * k, -0.15 * k, e, 0]),
    ];
  },
  rapier(e, k, f) {
    const w = 0.145 * k;
    const c = [0.42, 0.6, 0.6][f - 1];
    const cup = (x: number, h: number): Shape[] => [[`M${x},${-h}Q${x + 0.42},0 ${x},${h}Q${x + 0.1},0 ${x},${-h}Z`, T_FAR], [`M${x},${-h}Q${x + 0.21},${-0.5 * h} ${x + 0.21},0L${x + 0.05},0Q${x + 0.05},${-0.5 * h} ${x},${-h}Z`, T_LIT]];
    const o: Shape[] = [...grip(ROOT, 1.3, 0.17), ...halves([1.4, 0, 1.4, -w, e, 0])];
    if (f >= 3) o.push(...cup(1.62, 0.44));
    o.push(...cup(1.34, c), [box(1.28, -0.36, 0.1, 0.72), T_SECOND]);
    return o;
  },
  chainsaw(e, k, f) {
    const w = 0.26 * k;
    const o: Shape[] = [];
    const step = f === 1 ? 0.3 : 0.2;
    const tooth = (f === 3 ? 0.26 : 0.15) * k;
    const n = Math.max(1, Math.floor((e - w - 1.66) / step));
    for (let i = 0; i < n; i++) {
      const x = 1.66 + i * step;
      o.push([P(x, -w, x + 0.42 * step, -w - tooth, x + 0.84 * step, -w), T_LIT], [P(x, w, x + 0.42 * step, w + tooth, x + 0.84 * step, w), T_FAR]);
    }
    const bar = (y: number) => `M1.5,${-y}H${e - w}A${y},${y} 0 0 1 ${e - w},${y}H1.5Z`;
    o.push([bar(w), T_DARK], [bar(0.5 * w), T_FAR], [P(0.82, -0.36, 1.55, -0.42, 1.62, 0, 1.55, 0.42, 0.82, 0.36), T_WOOD_FAR], [P(0.82, -0.36, 1.55, -0.42, 1.62, 0, 0.82, 0), T_WOOD], [P(0.98, -0.34, 0.98, -0.62, 1.44, -0.62, 1.44, -0.34, 1.3, -0.34, 1.3, -0.48, 1.12, -0.48, 1.12, -0.34), T_DARK]);
    return o;
  },
  chain(e, k0, f) {
    const k = k0 * (f === 2 ? HEAVIER : 1);
    const x = e - 0.5 * k;
    const barb = f >= 3 ? [e - 0.2 * k, -0.36 * k, e - 0.46 * k, -0.66 * k, e - 0.02 * k, -0.42 * k] : [e - 0.18 * k, -0.42 * k];
    return [...links(x, f), ...halves([x, 0, x, -0.13 * k, ...barb, e + 0.5 * k, 0]), [disc(x, 0, 0.14 * k), T_SECOND]];
  },
  hookchain(e, k0, f) {
    const k = k0 * (f === 2 ? HEAVIER : 1);
    const c = e - 0.28 * k;
    const o: Shape[] = [
      ...links(c - 0.2 * k, f),
      [`M${c - 0.2 * k},${-0.12 * k}Q${c + 0.1 * k},${-0.52 * k} ${c + 0.75 * k},${-0.42 * k}Q${c + 0.62 * k},${0.22 * k} ${c + 0.1 * k},${0.3 * k}L${c - 0.2 * k},${0.12 * k}Z`, T_FAR],
      [`M${c - 0.2 * k},${-0.12 * k}Q${c + 0.1 * k},${-0.52 * k} ${c + 0.75 * k},${-0.42 * k}Q${c + 0.5 * k},${-0.05 * k} ${c + 0.2 * k},${0.06 * k}L${c - 0.2 * k},${0.12 * k}Z`, T_LIT],
    ];
    if (f >= 3) o.push([P(c + 0.04 * k, 0.24 * k, c + 0.12 * k, 0.66 * k, c + 0.4 * k, 0.2 * k), T_FAR], [P(c - 0.06 * k, -0.24 * k, c - 0.12 * k, -0.62 * k, c + 0.24 * k, -0.4 * k), T_LIT]);
    o.push([disc(c - 0.2 * k, 0, 0.14 * k), T_SECOND]);
    return o;
  },
  whip(e, k, f) {
    const w = 0.13 * k;
    const u = (e - 1.3) / 1.9;
    const x = [1.3, 1.3 + 0.6 * u, 1.3 + u, e - 0.1];
    const up = [-w, -0.85, 0.7, -0.1];
    const low = [w, -0.5, 0.98, -0.1];
    const o: Shape[] = [];
    const thorns = f >= 3 ? [0.22, 0.42, 0.6, 0.76] : f === 2 ? [0.36, 0.62] : [];
    thorns.forEach((t, i) => {
      const px = cubicAt(x[0], x[1], x[2], x[3], t);
      const py = cubicAt((up[0] + low[0]) / 2, (up[1] + low[1]) / 2, (up[2] + low[2]) / 2, (up[3] + low[3]) / 2, t);
      const s = i % 2 ? 1 : -1;
      o.push([P(px - 0.12, py, px + 0.06, py + s * 0.36 * k, px + 0.16, py), T_SECOND]);
    });
    o.push([`M${x[0]},${up[0]}C${x[1]},${up[1]} ${x[2]},${up[2]} ${x[3]},${up[3]}C${x[2] + 0.05},${low[2]} ${x[1] + 0.05},${low[1]} ${x[0]},${low[0]}Z`, T_BONE]);
    const l = f >= 3 ? 0.62 : 0.36;
    o.push([P(e - l, -0.2 * k, e, -0.14, e - 0.8 * l, 0.06 * k), T_SECOND], ...grip(0.82, 1.35, 0.21));
    return o;
  },
  tail(e, k, f) {
    const u = (e - 0.7) / 2.4;
    const x = [0.7, 0.7 + u, e - 0.5];
    const up = [-0.46, -0.5 * k, 0.1];
    const o: Shape[] = [];
    // the back's plates: three small ones, three large ones, then all the way to the tip
    const n = f >= 3 ? 5 : 3;
    const h = (f >= 2 ? 0.44 : 0.26) * k;
    for (let i = 0; i < n; i++) {
      const t = 0.22 + (f >= 3 ? 0.17 : 0.2) * i;
      const px = quadAt(x[0], x[1], x[2], t);
      const py = quadAt(up[0], up[1], up[2], t);
      const s = 1 - (f >= 3 ? 0.13 : 0.16) * i;
      o.push([P(px - 0.17 * s, py + 0.1, px + 0.06, py - h * s, px + 0.21 * s, py + 0.12), T_SECOND]);
    }
    o.push(
      [`M${x[0]},${up[0]}Q${x[1]},${up[1]} ${x[2]},${up[2]}L${x[2]},0.36Q${x[1]},${0.62 * k} ${x[0]},0.46Z`, T_BODY_FAR],
      [`M${x[0]},${up[0]}Q${x[1]},${up[1]} ${x[2]},${up[2]}L${x[2]},0.22Q${x[1]},0.1 ${x[0]},0.05Z`, T_BODY],
      [P(e - 0.56, 0.22 - 0.32 * k, e, 0.24, e - 0.56, 0.24 + 0.32 * k, e - 0.46, 0.23), T_FAR],
      [P(e - 0.56, 0.22 - 0.32 * k, e, 0.24, e - 0.46, 0.23), T_LIT],
    );
    return o;
  },
  // (what a hand or a foot hits with reaches 1.6 times its size off the rim: fightLeague.ts `fistShape()`; `e` is that front edge)
  fist(e, k, f, s) {
    const r = 0.98 * s;
    const front = f >= 2 ? e - 0.34 * r : e;
    const x = front - r;
    const o: Shape[] = [[P(ROOT, -0.2, x - 0.4 * r, -0.6 * r, x - 0.4 * r, 0.6 * r, ROOT, 0.2), T_SECOND]];
    if (f >= 2) for (const y of [-0.66, -0.22, 0.22, 0.66]) o.push([P(front - 0.14 * r, (y - 0.19) * r, e, y * r, front - 0.14 * r, (y + 0.19) * r), T_BONE]);
    o.push(
      [`M${x - 0.7 * r},${-r}H${x + 0.45 * r}Q${front},${-r} ${front},${-0.4 * r}V${0.4 * r}Q${front},${r} ${x + 0.45 * r},${r}H${x - 0.7 * r}Z`, T_BODY_FAR],
      [`M${x - 0.7 * r},${-r}H${x + 0.45 * r}Q${front},${-r} ${front},${-0.4 * r}V0H${x - 0.7 * r}Z`, T_BODY],
    );
    for (const y of [-0.45, 0, 0.45]) o.push([box(x + 0.4 * r, (y - 0.045) * r, 0.6 * r, 0.09 * r), T_GROUND]);
    if (f >= 3) o.push([box(x - 0.98 * r, -1.16 * r, 0.42 * r, 2.32 * r), T_BONE]);
    return o;
  },
  boot(e, k, f, s) {
    const r = 0.98 * s;
    const heel = -0.72 * r;
    const toe = [1.05, 1.5, 1.5][f - 1] * r;
    const x = e - 0.78 * r;
    const o: Shape[] = [
      [P(ROOT, -0.2, x, -0.36 * r, x, 0.36 * r, ROOT, 0.2), T_ARM],
      [box(x - 0.3 * r, -0.5 * r, 0.34 * r, r), T_SECOND],
    ];
    if (f >= 3) o.push([P(e - 0.62 * r, heel + 0.12 * r, e - 0.86 * r, heel - 0.62 * r, e - 0.12 * r, heel + 0.06 * r), T_BONE]);
    o.push(
      [`M${x},${heel}H${e - 0.1 * r}V${toe}H${e - 0.34 * r}Q${x + 0.1 * r},${0.75 * toe} ${x},${0.36 * r}Z`, T_BODY_FAR],
      [`M${x},${heel}H${e - 0.1 * r}V0H${x}Z`, T_BODY],
      [box(e - 0.2 * r, heel - 0.04 * r, 0.2 * r, toe - heel + 0.08 * r), T_BONE],
    );
    return o;
  },
  claws(e, k, f, s) {
    const q = s / 0.546;
    const o: Shape[] = [];
    const ys = f >= 3 ? [-0.48, -0.16, 0.16, 0.48] : [-0.34, 0, 0.34];
    for (const y0 of ys) {
      const y = y0 * q;
      // (the outer claws of the first form are the shorter ones)
      const l = (e - 1.14) * (f === 1 && y0 !== 0 ? 0.8 : 1);
      const b = 0.115 * q;
      const tip = `${1.14 + l},${y + b}`;
      o.push(
        [`M1.14,${y - b}Q${1.14 + 0.7 * l},${y - 1.6 * b} ${tip}Q${1.14 + 0.55 * l},${y + 1.2 * b} 1.14,${y + b}Z`, T_FAR],
        [`M1.14,${y - b}Q${1.14 + 0.7 * l},${y - 1.6 * b} ${tip}Q${1.14 + 0.6 * l},${y} 1.14,${y + 0.1 * b}Z`, T_LIT],
      );
    }
    const h = (ys[ys.length - 1] + 0.15) * q;
    o.push([P(0.86, -0.88 * h, 1.2, -h, 1.2, h, 0.86, 0.88 * h), T_SECOND]);
    return o;
  },
  // (the ball itself is the weapon: a point ahead of it, as long as the ball at last)
  nose(e, k, f) {
    const tip = [1.6, 1.8, 2][f - 1];
    return halves([0.5, 0, 0.5, -0.8, 0.62, -0.8, tip, 0], T_SECOND, T_ARM);
  },
};

/** A chain's links from the rim to `x` (radii), one more from the second form on. */
function links(x: number, f: number): Shape[] {
  const n = Math.max(2, Math.round((x - 0.95) / 0.27)) + (f >= 2 ? 1 : 0);
  const step = (x - 0.95) / n;
  const out: Shape[] = [];
  for (let i = 0; i < n; i++) {
    const c = 0.95 + (i + 0.5) * step;
    const a = 0.56 * step;
    const b = i % 2 ? 0.05 : 0.11;
    out.push([`M${c - a},0a${a},${b} 0 1 0 ${2 * a},0a${a},${b} 0 1 0 ${-2 * a},0Z`, i % 2 ? T_FAR : T_LIT, 0.07]);
  }
  return out;
}

/**
 * A swung weapon's drawing: `form` 1 to 3, `len` where it ends in radii from the ball's middle – a blade's tip, a head's middle, the
 * front of a hand or a foot – exactly as the hit test has it, `size` its hit size (radii). A builder: a painter keeps what it
 * returns until one of them changes.
 */
export function houseSwung(kind: HouseSwung, form: number, len: number, size: number): HousePart[] {
  const f = Math.max(1, Math.min(3, Math.round(form) || 1));
  const [at, half] = DRAWN[kind];
  const k = Math.max(0.4, (size / at) ** 0.75, half > 0 ? (0.9 * size) / half : 0);
  const worn = kind === "fist" || kind === "boot" || kind === "claws" || kind === "nose";
  const e = worn ? len : Math.max(SHORTEST, len);
  const press = (len - ROOT) / (e - ROOT);
  return SHAPES[kind](e, k, f, Math.max(0.05, size)).map(([d, tone, line = 0]) => {
    const p = housePath(d);
    if (press !== 1) for (let i = 0; i < p.at.length; i += 2) p.at[i] = ROOT + (p.at[i] - ROOT) * press;
    return { ...p, tone, line };
  });
}

// --- what the look's painters keep of a frame's fighters: their colours of the moment, their drawn radius

/** Steps a colour takes on its way to the look's grey: a change makes at most this many new colours. */
const GREY_STEPS = 24;

class Kept {
  readonly ink: { main: string; second: string; grey: number; out: FlHouseInk }[] = Array.from({ length: FL_MAX_SLOTS }, () => ({ main: "", second: "", grey: -1, out: { main: "", second: "" } }));
  // --- the swung weapons' --- (below)
  readonly tones: ({ ink: FlHouseInk; bare: HouseTones; faint: HouseTones } | null)[] = new Array(FL_MAX_SLOTS).fill(null);
  readonly past = new PastAngles();
}
const kept = new WeakMap<FlFrame, Kept>();
function keptOf(fr: FlFrame): Kept {
  let k = kept.get(fr);
  if (!k) kept.set(fr, (k = new Kept()));
  return k;
}

/** The colours `slot` is drawn in this frame: its own, or on their way to the look's ghost grey (`fr.grey`). The same object until they change. */
export function houseInk(fr: FlFrame, slot: number): FlHouseInk {
  const own = fr.inks[slot];
  const grey = Math.round(GREY_STEPS * Math.max(0, Math.min(1, fr.grey[slot] || 0)));
  const k = keptOf(fr).ink[slot];
  if (k.grey !== grey || k.main !== own.main || k.second !== own.second) {
    k.main = own.main;
    k.second = own.second;
    k.grey = grey;
    const t = grey / GREY_STEPS;
    k.out = { main: grey ? mixColour(own.main, CLIP.ghost, t) : own.main, second: grey ? mixColour(own.second, CLIP.ghost, t) : own.second };
  }
  return k.out;
}

/** A body takes this long to its new size, and back (ms from EV_TRANSFORM). */
export const HOUSE_GROW_MS = 220;

/** The radius `f` is drawn with (world px): its own, but for the 220 ms a transform takes to grow or to go back. The hit tests have the new one at once. */
export function houseRadius(fr: FlFrame, view: FightLeagueView, f: FlFighter): number {
  let size = 0;
  for (const e of f.row.ability.effects) if (e.p === "transform") size = e.size;
  if (!(size > 0) || fr.still) return f.r;
  let at = -Infinity;
  let value = 0;
  for (const e of view.events) {
    if (e.kind !== EV_TRANSFORM || e.slot !== f.slot || !(e.t > at) || e.t > fr.now) continue;
    at = e.t;
    value = e.value;
  }
  const q = (fr.now - at) / HOUSE_GROW_MS;
  if (!(q >= 0 && q < 1)) return f.r;
  const from = value > 0 ? f.r / size : f.r * size;
  return f.r + (from - f.r) * (1 - q) ** 3;
}

// --- the swings: the flat wedge a weapon leaves on its way

/** The angles every weapon had lately, by the simulation's clock: enough for the longest wedge at 300 frames a second. */
const PAST = 96;
const WEAPONS = 4; // (of a fighter's weapons the first four leave a wedge)
/** How far back a wedge starts (ms): a sweep's and a tail's, an orbiting head's. */
const SWEEP_BACK_MS = 167;
const ORBIT_BACK_MS = 317;
/** A turn under this leaves no wedge, one over that is drawn no longer (radians). */
const WEDGE_MIN = 0.34;
const WEDGE_MAX = 1.5;
/** No wedge while the fight opens (ms of the match): the weapons come down from their raised place. */
const WEDGE_FROM_MS = 760;

class PastAngles {
  private readonly t = new Float64Array(FL_MAX_SLOTS * WEAPONS * PAST);
  private readonly a = new Float64Array(FL_MAX_SLOTS * WEAPONS * PAST);
  private readonly n = new Int32Array(FL_MAX_SLOTS * WEAPONS);
  private run = NaN;

  /** A new run or match forgets the last one. */
  begin(view: FightLeagueView): void {
    const run = view.generation * 4096 + view.matchSerial;
    if (run !== this.run) this.n.fill(0);
    this.run = run;
  }

  /** Notes weapon `i`'s angle at `now` (turns are added up, so a head that goes round and round keeps its way). */
  note(i: number, now: number, angle: number): void {
    const at = i * PAST;
    const n = this.n[i];
    const last = at + ((n - 1 + PAST) % PAST);
    // (a jump back or a gap – a new take, a hidden tab – starts over)
    if (n > 0 && (now < this.t[last] || now - this.t[last] > 120)) this.n[i] = 0;
    else if (n > 0 && now === this.t[last]) return;
    const k = this.n[i];
    const next = at + (k % PAST);
    this.t[next] = now;
    this.a[next] = k > 0 ? this.a[last] + turn(angle - this.a[last]) : angle;
    this.n[i] = k + 1;
  }

  /** How far weapon `i` has turned in the last `ms`. */
  turned(i: number, now: number, ms: number): number {
    const at = i * PAST;
    const n = this.n[i];
    if (n < 2) return 0;
    const newest = at + ((n - 1) % PAST);
    let from = newest;
    for (let k = 1; k < Math.min(n, PAST); k++) {
      const j = at + ((n - 1 - k) % PAST);
      if (now - this.t[j] > ms + 1e-6) break;
      from = j;
    }
    return this.a[newest] - this.a[from];
  }
}

/** An angle brought into −π … π. */
const turn = (a: number) => a - TWO_PI * Math.round(a / TWO_PI);

/** A weapon as it is drawn: its reach and size (radii) with the form's growth and a loaded giant hit in them. */
const GIANT = 1.6;
const reachOf = (f: FlFighter, w: FlWeaponState) => w.spec.reach * f.reachK * (f.giantLeft > 0 ? GIANT : 1);
const sizeOf = (f: FlFighter, w: FlWeaponState) => w.spec.size * f.sizeK * (f.giantLeft > 0 ? GIANT : 1);

/** The angle a weapon is drawn at: the finish's or the opening's (`fr.pose`), else its own – the winner's head still turns in the classic finale. */
function angleOf(fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState): number {
  const pose = fr.pose[f.slot];
  if (!Number.isNaN(pose)) return pose;
  const kind = w.spec.kind;
  return view.finale.from >= 0 && fr.now >= view.finale.from && (kind === "hammer" || kind === "chain") ? w.angle + f.finSpin : w.angle;
}

/**
 * The wedges of every swing in play, one flat shape each, under all weapons (houseBodies.ts `drawTrails()` calls it, once a frame):
 * a sweep, a tail's swing and an orbiting head leave one when they turned more than `WEDGE_MIN`. None under reduced motion, in the
 * opening, after the last blow, or by a weapon that cannot hit.
 */
export function drawHouseSwings(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
  const k = keptOf(fr);
  k.past.begin(view);
  const shown = !fr.still && fr.openMs >= WEDGE_FROM_MS && fr.endMs < 0;
  for (const f of view.fighters) {
    if (!f.alive) continue;
    for (let j = 0; j < Math.min(WEAPONS, f.weapons.length); j++) {
      const w = f.weapons[j];
      const kind = w.spec.kind;
      if (kind !== "sword" && kind !== "tail" && kind !== "hammer" && kind !== "chain") continue;
      const i = f.slot * WEAPONS + j;
      k.past.note(i, fr.now, w.angle);
      const orbit = kind === "hammer" || kind === "chain";
      if (!shown || w.thrown >= 0 || fr.now < f.disarmedUntil || !Number.isNaN(fr.pose[f.slot])) continue;
      if (!orbit && !(kind === "sword" ? w.sweepT > 0 : w.swingT >= 0)) continue;
      const back = Math.max(-WEDGE_MAX, Math.min(WEDGE_MAX, k.past.turned(i, fr.now, orbit ? ORBIT_BACK_MS : SWEEP_BACK_MS)));
      if (Math.abs(back) < WEDGE_MIN) continue;
      const r = houseRadius(fr, view, f);
      const end = 1 + reachOf(f, w);
      const half = (kind === "chain" ? 0.6 : 0.9) * sizeOf(f, w);
      const outer = r * (orbit ? end + half : 0.99 * end);
      const inner = r * (orbit ? Math.max(1, end - half) : Math.min(1.25, 0.6 * end + 0.4));
      ctx.fillStyle = tonesOf(fr, f, false).up[T_DARK];
      wedge(ctx, fr.x(f), fr.y(f), w.angle, back, inner, outer);
      if (kind === "sword" && w.spec.style === "double") wedge(ctx, fr.x(f), fr.y(f), w.angle + Math.PI, back, inner, outer);
    }
  }
}

/** One wedge: as broad as the weapon at `angle`, a point where the swing began `back` radians before. */
function wedge(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, back: number, inner: number, outer: number): void {
  const n = 12;
  ctx.beginPath();
  ctx.moveTo(x + outer * Math.cos(angle - back), y + outer * Math.sin(angle - back));
  for (let i = 1; i <= n; i++) {
    const a = angle - back * (1 - i / n);
    ctx.lineTo(x + outer * Math.cos(a), y + outer * Math.sin(a));
  }
  for (let i = n; i > 0; i--) {
    const a = angle - back * (1 - i / n);
    const q = outer - ((outer - inner) * i) / n;
    ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
}

/** A fighter's weapon tones this frame; `faint`: a disarmed one's, 35 % of them on the ground. */
function tonesOf(fr: FlFrame, f: FlFighter, faint: boolean): HouseTones {
  const list = keptOf(fr).tones;
  const ink = houseInk(fr, f.slot);
  let t = list[f.slot];
  if (!t || t.ink !== ink) list[f.slot] = t = { ink, bare: houseTones(ink), faint: houseTones(ink, 0.65) };
  return faint ? t.faint : t.bare;
}

/** What a weapon's drawing was made for, kept until one of them changes. */
interface Kit {
  kind: HouseSwung;
  form: number;
  len: number;
  size: number;
  parts: HousePart[];
}

/** How far a hand or a foot at rest stands off the ball beyond the place the hit test starts from (radii): it is seen whole, and out at full stretch it is where it hits. */
const HAND_REST = 0.28;
/** Two hands' or feet's angles from the aim (radians). */
const HAND_ASIDE = 0.62;

export class HouseWeapons {
  private readonly kits: (Kit | undefined)[] = [];

  constructor(private readonly old: FlWeaponsPainter) {}

  /** Once a drawn frame, before anything else (the old painter has begun its own): sprites of another size or run are dropped here. */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
  }

  /** Every weapon `f` carries but its shield; the number of weapons drawn (`data-fl-weapons`, the smoke test). */
  drawWeapons(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, x: number, y: number): number {
    // (the held and the orbiting weapons are still the old painter's)
    let n = this.old.drawWeapons(ctx, fr, view, f, x, y, isHeld);
    const r = houseRadius(fr, view, f);
    const tones = tonesOf(fr, f, fr.now < f.disarmedUntil);
    for (const w of f.weapons) {
      const kind = houseSwungOf(w.spec);
      if (kind) n += drawSwung(ctx, fr, view, f, w, kind, x, y, r, tones, this.kits);
    }
    return n;
  }

  /** The shield `f` holds in front of it; the number drawn. */
  drawShields(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, x: number, y: number): number {
    void view;
    return this.old.drawShields(ctx, fr, f, x, y);
  }
}

/** The kinds the old painter still draws. */
const isHeld = (kind: FlWeaponKind) => houseSwungOf({ kind }) === null;

/** One swung weapon; 1 when it was drawn (a thrown hammer leaves the hand empty). */
function drawSwung(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState, kind: HouseSwung, x: number, y: number, r: number, tones: HouseTones, kits: (Kit | undefined)[]): number {
  const s = w.spec;
  const reach = reachOf(f, w);
  const size = sizeOf(f, w);
  if (w.thrown >= 0) {
    if (s.kind !== "chain") return 0;
    const p = view.projectiles[w.thrown];
    if (p?.active) {
      drawTaut(ctx, x, y, p.x, p.y, r, tones);
      return 1;
    }
  }
  const worn = kind === "fist" || kind === "boot" || kind === "claws";
  const kit = kitOf(kits, f, w, kind, worn ? 1 + 1.6 * size : 1 + reach, size);
  let angle = angleOf(fr, view, f, w);
  if (kind === "nose") {
    if (Number.isNaN(fr.pose[f.slot]) && Math.hypot(f.vx, f.vy) > 1e-3) angle = Math.atan2(f.vy, f.vx);
    put(ctx, kit, tones, x, y, angle, r, 0, 1, false);
    return 1;
  }
  const out = w.punchT >= 0 && Number.isNaN(fr.pose[f.slot]);
  if (worn) {
    const claws = kind === "claws";
    const hands = claws || s.count < 2 ? 1 : 2;
    const ext = out ? (claws ? Math.min(1, w.punchT / 0.06) : punchExtension(w.punchT)) : 0;
    for (let h = 0; h < hands; h++) {
      const act = out && (hands === 1 || h === w.punchSide);
      const a = act ? w.punchAngle : (out ? w.punchAngle : angle) + (hands === 1 ? 0 : h ? HAND_ASIDE : -HAND_ASIDE);
      const e = act ? ext : 0;
      put(ctx, kit, tones, x, y, a, r, e * reach + HAND_REST * (1 - e), 1, hands === 2 && h === 0, e * reach);
    }
    return hands;
  }
  if (kind === "whip") {
    // (at rest it hangs at not quite half its length; the crack throws it out to the whole)
    const at = 1 + reach * (0.45 + 0.55 * (out ? whipExtension(w.punchT) : 0));
    put(ctx, kit, tones, x, y, out ? w.punchAngle : angle, r, 0, (at - ROOT) / (kit.len - ROOT), false);
    return 1;
  }
  put(ctx, kit, tones, x, y, angle, r, 0, 1, false);
  if (s.kind === "sword" && s.style === "double") put(ctx, kit, tones, x, y, angle + Math.PI, r, 0, 1, false);
  return 1;
}

/** The kept drawing of `f`'s weapon `w`, made anew when its form, its length or its size changed. */
function kitOf(kits: (Kit | undefined)[], f: FlFighter, w: FlWeaponState, kind: HouseSwung, len: number, size: number): Kit {
  const i = f.slot * 8 + w.index;
  const k = kits[i];
  if (k && k.kind === kind && k.form === f.form && k.len === len && k.size === size) return k;
  return (kits[i] = { kind, form: f.form, len, size, parts: houseSwung(kind, f.form, len, size) });
}

/** Draws a kit at the ball's middle along `angle`, moved `out` radii along it, its length × `long`, turned over (`flip`), on an `arm` that long. */
function put(ctx: CanvasRenderingContext2D, kit: Kit, tones: HouseTones, x: number, y: number, angle: number, r: number, out: number, long: number, flip: boolean, arm = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (flip) ctx.scale(1, -1);
  const lit = litTones(tones, angle);
  if (arm > 0.05) {
    ctx.fillStyle = lit[T_GROUND];
    ctx.fillRect(0.6 * r, -0.26 * r, (out + 0.6) * r, 0.52 * r);
    ctx.fillStyle = lit[T_ARM];
    ctx.fillRect(0.6 * r, -0.16 * r, (out + 0.6) * r, 0.32 * r);
  }
  ctx.translate((out + ROOT * (1 - long)) * r, 0);
  if (long !== 1) ctx.scale(long, 1);
  drawHouseParts(ctx, kit.parts, flip ? (lit === tones.up ? tones.down : tones.up) : lit, r);
  ctx.restore();
}

/** The chain to a head in the air (the head itself is the shot, houseProjectiles.ts). */
function drawTaut(ctx: CanvasRenderingContext2D, x: number, y: number, hx: number, hy: number, r: number, tones: HouseTones): void {
  const angle = Math.atan2(hy - y, hx - x);
  const lit = litTones(tones, angle);
  const from = 0.95 * r;
  const len = Math.hypot(hx - x, hy - y) - from;
  if (len <= 0) return;
  const n = Math.max(1, Math.min(60, Math.round(len / (0.27 * r))));
  const step = len / n;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineWidth = 0.07 * r;
  for (let i = 0; i < n; i++) {
    ctx.strokeStyle = lit[i % 2 ? T_FAR : T_LIT];
    ctx.beginPath();
    ctx.ellipse(from + (i + 0.5) * step, 0, 0.56 * step, (i % 2 ? 0.05 : 0.11) * r, 0, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();
}
