/*
 * --- heavy-rules --- The fighters' weapons in the house look (the theme "plate"): every kind in two flat tones and three forms.
 * Drawn in place of weapons.ts while `fr.house` is on, under either rules.
 *
 * Owner: lane `fighters`. The swung, thrust and worn weapons (`houseSwung()`) are as long as the rules reach; the held ones
 * (`houseHeld()`) hit with what they shoot, so their size is the form's alone. What orbits or lies in the hand to be thrown is the
 * shot itself (`fr.shot()`).
 *
 * How a weapon is drawn: a list of flat parts in the fighter's radii, compiled once for its form, length and size and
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
 *   the look alone: the hit test keeps the weapon's own. It grows out of the hand: where it is held does not move;
 * - its form: `f.form` (1–3) and `f.formMs`, the simulation ms it last changed (−Infinity: never). The change takes FL2_FORM_MS
 *   (fightLeagueRules2.ts) of `fr.now`, one step under `fr.still`;
 * - the angle: `fr.pose[f.slot]` when it is a number (radians, the opening's raised weapon and the winner's last swing;
 *   houseFinish.ts writes it), else the weapon's own. The pose is made for `f.weapons[0]`; a fighter's other weapons stand aside of
 *   it (`angleOf()`), so that each is seen, and come to their own angle by the opening's last frame;
 * - its colours: `fr.inks[f.slot]` and `fr.grey[f.slot]`, as houseBodies.ts;
 * - a thing it holds that it will throw (a card, a dagger, a bomb): `fr.shot()`, so that the shot in the air (houseProjectiles.ts,
 *   lane `hits`) is the same object.
 * No clock, no random number, nothing allocated a frame.
 *
 * With a forced winner the hit test's own balancing lengthens a melee weapon and a breath for the chosen side and shortens them for
 * the other (`reachOf()` in fightLeague.ts): `f.rigReach`, drawn here as it hits. The other looks show the plain reach.
 *
 * Order in a frame: `drawWeapons()` of every standing fighter under all bodies, `drawShields()` over them.
 */
import type { FightLeagueView, FlFighter, FlWeaponState } from "@/lib/physics/modes/fightLeague";
import { EV_TRANSFORM, FL_BLOW_CAP, punchExtension, whipExtension } from "@/lib/physics/modes/fightLeague";
import { FL_MAX_SLOTS } from "@/lib/physics/modes/fightLeagueFx";
import { weaponOf, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { FL2_LAUNCH_MS } from "@/lib/physics/modes/fightLeagueRules2";
import { CLIP } from "@/lib/clipLook";
import type { FlFrame } from "./frame";
import { colourGap, mixColour, type FlHouseInk } from "./houseColour";
import { TWO_PI, hash } from "./sprites";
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
const T_FIRE = 12;
const T_EMBER = 13;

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
  // (what glows – a light blade, an orb, a lens – is the second colour, unless that is lost beside the bone or on the ground)
  const light = colourGap(ink.second, bone) < 0.13 || colourGap(ink.second, ground) < 0.36 ? ink.main : ink.second;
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
    CLIP.vermilion,
    CLIP.amber,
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
/** Where a shield's plate begins, clear of the ball. */
const SHIELD_ROOT = 1.2;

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
      ...halves([e - w, 0, e - w, -h, ...face, e + w, -h, ...back]),
      [box(e - w, -h + 0.08 * k, 2 * w, 0.26 * k), T_SECOND],
      [box(e - w, h - 0.34 * k, 2 * w, 0.26 * k), T_WOOD_FAR],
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
    // (the second form has two barbs behind its point; the third is broader, its tip a notch between two points, a stud in its guard)
    const q = Math.min(1, 0.55 * (e - g)); // (what a short blade has room for)
    const barb = (y: number, by: number) => [e - 0.66 * q, -y * w, e - 0.86 * q, -by * w, e - 0.46 * q, -y * w];
    const edge = f === 1 ? [g + 0.12, -w, e - 0.42, -w, e, 0] : f === 2 ? [g + 0.12, -w, ...barb(1.04, 1.7), e, 0] : [g + 0.12, -w, ...barb(1.3, 1.9), e, -0.36 * w, e - 0.36 * q, 0];
    const o: Shape[] = [...grip(0.84, g, 0.2), ...halves([g + 0.12, 0, ...edge])];
    if (e - g > 1.2) o.push([box(g + 0.3, -0.035, e - g - 1, 0.07), T_DARK]);
    if (f >= 3) {
      const horn = [g - 0.04, 0, g - 0.04, -0.4 * k, g + 0.34, -0.58 * k, g + 0.2, -0.28 * k, g + 0.2, 0];
      o.push(...halves(horn, T_SECOND, T_SECOND), [disc(g + 0.08, 0, 0.1), T_BONE]);
    } else o.push([P(g - 0.02, -0.38 * k, g + 0.2, -0.3 * k, g + 0.2, 0.3 * k, g - 0.02, 0.38 * k), T_SECOND]);
    return o;
  },
  greatsword(e, k, f) {
    const w = 0.36 * k;
    const g = 1.4;
    const at = (q: number) => g + 0.1 + q * (e - g - 0.1);
    // (a second plate lies along the back from the second form on, one along the edge at the third)
    const h = 0.24 * k;
    const o: Shape[] = [...grip(0.82, g, 0.22)];
    if (f >= 2) o.push([P(at(0.12), w - 0.1, at(0.12), w + h, at(0.52), w + h, at(0.72), w - 0.1), T_WOOD_FAR]);
    if (f >= 3) o.push([P(at(0.12), 0.1 - w, at(0.12), -w - h, at(0.66), -w - h, at(0.82), 0.1 - w), T_SECOND]);
    o.push(
      [P(g + 0.1, -0.82 * w, at(0.15), -w, e - 0.2, -w, e, -0.1 * w, e - 0.52, w, at(0.15), w, g + 0.1, 0.82 * w), T_FAR],
      [P(g + 0.1, -0.82 * w, at(0.15), -w, e - 0.2, -w, e, -0.1 * w, g + 0.1, 0), T_LIT],
      [box(g + 0.34, -0.09 * k, Math.min(0.9, 0.4 * (e - g)), 0.18 * k), T_DARK],
      [P(g - 0.06, -0.52 * k, g + 0.16, -0.44 * k, g + 0.16, 0.44 * k, g - 0.06, 0.52 * k), T_SECOND],
    );
    return o;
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
    const w = 0.2 * k;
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
    o.push([bar(w), T_DARK], [bar(0.5 * w), T_FAR], [P(0.82, -0.36, 1.55, -0.42, 1.62, 0, 1.55, 0.42, 0.82, 0.36), T_WOOD_FAR], [P(0.82, -0.36, 0.94, -0.37, 1, -0.7, 1.44, -0.7, 1.5, -0.41, 1.55, -0.42, 1.62, 0, 0.82, 0), T_WOOD], [box(1.1, -0.56, 0.26, 0.15), T_GROUND]);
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
  // (a lash grows out of the ball itself, bends twice and runs out to a point; the thorns of the later forms stand along its one side)
  whip(e, k, f) {
    const L = e - ROOT;
    const w = 0.17 + 0.03 * k; // (it grows longer, not stouter)
    const x = [ROOT, ROOT + 0.36 * L, ROOT + 0.66 * L, e];
    const mid = [0, 0.36 * L, -0.44 * L, 0]; // (down first: raised, it leaves the ball beside the crest)
    const wide = [w, 0.8 * w, 0.62 * w, 0];
    const o: Shape[] = [];
    const n = f >= 3 ? 4 : f === 2 ? 2 : 0;
    for (let i = 0; i < n; i++) {
      const t = f >= 3 ? 0.24 + 0.17 * i : 0.36 + 0.26 * i;
      const px = cubicAt(x[0], x[1], x[2], x[3], t);
      const py = cubicAt(mid[0], mid[1], mid[2], mid[3], t);
      const [ax, ay] = [cubicAt(x[0], x[1], x[2], x[3], t + 0.02) - px, cubicAt(mid[0], mid[1], mid[2], mid[3], t + 0.02) - py];
      const [ux, uy] = [ax / Math.hypot(ax, ay), ay / Math.hypot(ax, ay)];
      const h = 0.44 + 0.08 * k - 0.05 * i;
      // (its foot under the lash, its point off the lash's upper side and toward the tip)
      const at = (along: number, off: number) => [px + ux * along + uy * off, py + uy * along - ux * off];
      o.push([P(...at(-0.13, 0), ...at(0.12, h), ...at(0.13, 0)), T_SECOND]);
    }
    o.push([`M${x[0]},${-w}C${x[1]},${mid[1] - wide[1]} ${x[2]},${mid[2] - wide[2]} ${e},0C${x[2]},${mid[2] + wide[2]} ${x[1]},${mid[1] + wide[1]} ${x[0]},${w}Z`, T_BONE]);
    o.push([P(1.06, -1.5 * w - 0.05, 1.24, -1.5 * w - 0.12, 1.24, 1.1 * w - 0.12, 1.06, 1.1 * w - 0.02), T_SECOND]);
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
    const o: Shape[] = [[P(ROOT, -0.2, x - 0.4 * r, -0.56 * r, x - 0.4 * r, 0.56 * r, ROOT, 0.2), T_SECOND]];
    if (f >= 2) for (const y of [-0.66, -0.22, 0.22, 0.66]) o.push([P(front - 0.14 * r, (y - 0.19) * r, e, y * r, front - 0.14 * r, (y + 0.19) * r), T_BONE]);
    o.push(
      [`M${x - 0.7 * r},${-0.6 * r}L${x - 0.2 * r},${-r}H${x + 0.45 * r}Q${front},${-r} ${front},${-0.4 * r}V${0.4 * r}Q${front},${r} ${x + 0.45 * r},${r}H${x - 0.2 * r}L${x - 0.7 * r},${0.6 * r}Z`, T_BODY_FAR],
      [`M${x - 0.7 * r},${-0.6 * r}L${x - 0.2 * r},${-r}H${x + 0.45 * r}Q${front},${-r} ${front},${-0.4 * r}V0H${x - 0.7 * r}Z`, T_BODY],
    );
    for (const y of [-0.45, 0, 0.45]) o.push([box(x + 0.4 * r, (y - 0.045) * r, 0.6 * r, 0.09 * r), T_GROUND]);
    // (the third form's band is wider than the hand)
    if (f >= 3) o.push(...halves([x - 0.4 * r, 0, x - 0.4 * r, -1.18 * r, x + 0.14 * r, -1.32 * r, x + 0.14 * r, 0], T_SECOND, T_WOOD_FAR));
    return o;
  },
  boot(e, k, f, s) {
    const r = 0.98 * s;
    const heel = -0.72 * r;
    const toe = [1.05, 1.5, 1.5][f - 1] * r;
    const x = e - 0.78 * r;
    const o: Shape[] = [
      [P(ROOT, -0.2, x, -0.36 * r, x, 0.36 * r, ROOT, 0.2), T_ARM],
      [box(x - 0.3 * r, -0.6 * r, 0.34 * r, 1.1 * r), T_SECOND],
    ];
    if (f >= 3) o.push([P(e - 0.62 * r, heel + 0.12 * r, e - 0.86 * r, heel - 0.62 * r, e - 0.12 * r, heel + 0.06 * r), T_BONE]);
    o.push(
      [`M${x},${heel}H${e - 0.1 * r}V${toe}H${e - 0.4 * r}Q${e - 0.66 * r},${toe} ${e - 0.6 * r},${toe - 0.42 * r}Q${x + 0.08 * r},${0.6 * r} ${x},${0.42 * r}Z`, T_BODY_FAR],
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
    const h = (ys[ys.length - 1] + 0.08) * q;
    o.push([P(0.86, -0.88 * h, 1.2, -h, 1.2, h, 0.86, 0.88 * h), T_SECOND]);
    return o;
  },
  // (the ball itself is the weapon: a point ahead of it, as long as the ball at last)
  nose(e, k, f) {
    const tip = [1.6, 1.8, 2][f - 1];
    // (it swells to a ram at the second form, and to a long point out of a broad shoulder at the third: fins beside it were cut off by a crest)
    const side = f >= 3 ? [1.12, -0.62, 1.38, -0.26] : f === 2 ? [1.26, -0.56] : [];
    return halves([0.5, 0, 0.5, -0.72, 0.62, -0.72, ...side, tip, 0], T_SECOND, T_ARM);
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

// --- the held weapons: what they hit with is what they shoot, so a drawing depends on its form alone

/** The weapons that are held toward the foe. A palm holds what it throws: a charge, a flame or a bolt, and between two bare hands it lies alone; a staff's head is an orb, a hoop or a balloon. */
export type HouseHeld = "bow" | "nocked" | "pistol" | "rifle" | "minigun" | "shotgun" | "cannon" | "portal" | "palm" | "ember" | "bolt" | "charge" | "flare" | "lens" | "coil" | "spool" | "ice" | "wand" | "staff" | "hoop" | "balloon" | "book" | "maw" | "shield" | "cup";

/** Which drawing a held weapon has (a bow without its arrow; a bomb's hand is the cup it lies in), or null for one that is swung or orbits. */
export function houseHeldOf(spec: { kind: string; look?: string; shape?: string }): HouseHeld | null {
  switch (spec.kind) {
    case "bow":
    case "shotgun":
    case "ice":
    case "wand":
    case "book":
    case "shield":
      return spec.kind;
    case "gun":
      switch (spec.look ?? spec.shape) {
        case "rifle":
        case "blaster":
          return "rifle";
        case "minigun":
        case "portal":
        case "cannon":
          return spec.look === undefined ? "palm" : (spec.look as HouseHeld);
        case "launcher":
        case "rocket":
        case "cannonball":
          return "cannon";
        case "repulsor":
        case "plasma":
        case "charge":
        case "ki":
        case "hadouken":
        case "orb":
        case "megaorb":
        case "aura":
          return "palm";
        case "fireball":
        case "flamewave":
        case "flames":
          return "ember";
        case "bolt":
        case "spearbolt":
          return "bolt";
        default:
          return "pistol";
      }
    case "beam":
      return "lens";
    case "spark":
      return "coil";
    case "web":
      return "spool";
    case "staff":
      return spec.shape === "bubble" ? "hoop" : spec.shape === "balloon" ? "balloon" : "staff";
    case "fire":
      return "maw";
    case "bomb":
      return "cup";
    default:
      return null;
  }
}

/** How much larger a form is than the first. */
const GROWN = [1, 1.18, 1.36] as const;
/** The same polygon on both sides of the axis, the upper one lit. */
const pair = (at: number[], lit = T_LIT, far = T_FAR): Shape[] => [
  [P(...at), lit],
  [P(...at.map((v, i) => (i % 2 ? -v : v))), far],
];
/** The cuff a hand's weapon sits in: the second colour. */
const cuff = (x1: number, h: number): Shape[] => halves([0.84, 0, 0.84, -0.7 * h, x1, -h, x1, 0], T_WOOD, T_WOOD_FAR);
/** A plate round the ball from `r0` to `r1`, between two angles off the axis. */
const plate = (r0: number, r1: number, a0: number, a1: number) => {
  const at = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(4)},${(r * Math.sin(a)).toFixed(4)}`;
  return `M${at(r1, a0)}A${r1},${r1} 0 0 1 ${at(r1, a1)}L${at(r0, a1)}A${r0},${r0} 0 0 0 ${at(r0, a0)}Z`;
};
const bowOf = (k: number, f: number, arrow: boolean): Shape[] => {
  const y = 1.05 * (f >= 2 ? 1.24 : 1);
  const o: Shape[] = [];
  // (the third form's limbs turn forward again at their ends)
  if (f >= 3) o.push([`M1.2,${-y}Q1.02,${-y - 0.22} 1.36,${-y - 0.4}`, T_WOOD, 0.17], [`M1.2,${y}Q1.02,${y + 0.22} 1.36,${y + 0.4}`, T_WOOD_FAR, 0.17]);
  o.push([`M1.2,${-y}Q1.98,${-0.62 * y} 1.88,0`, T_WOOD, 0.19], [`M1.2,${y}Q1.98,${0.62 * y} 1.88,0`, T_WOOD_FAR, 0.19]);
  o.push([arrow ? `M1.2,${-y}L1.04,0L1.2,${y}` : `M1.2,${-y}V${y}`, T_BONE, 0.06]);
  if (arrow) o.push([box(1.06, -0.05, 1.05 + 0.25 * k, 0.1), T_BONE], ...halves([1.98 + 0.25 * k, 0, 1.92 + 0.25 * k, -0.2 * k, 2.02 + 0.68 * k, 0]));
  o.push([box(1.78, -0.21, 0.22, 0.42), T_DARK]);
  return o;
};
/** An arm's barrel with a dark muzzle and what glows in it. */
const cannonOf = (k: number, f: number, prongs: boolean): Shape[] => {
  const x = 1.3 + (f >= 2 ? 0.86 : 0.66) * k;
  const o: Shape[] = [];
  if (prongs) o.push(...pair([x, -0.44 * k, x + 0.62 * k, -0.34 * k, x + 0.5 * k, -0.14 * k, x, -0.2 * k]));
  o.push(...halves([0.85, 0, 0.85, -0.32 * k, 1.28, -0.46 * k, x, -0.38 * k, x, 0]), [box(1.36, -0.46 * k, 0.15, 0.92 * k), T_SECOND]);
  if (f >= 3) o.push([box(x - 0.34 * k, -0.56 * k, 0.17 * k, 1.12 * k), T_SECOND]);
  o.push([box(x, -0.48 * k, 0.42 * k, 0.96 * k), T_DARK], [box(x + 0.13 * k, -0.27 * k, 0.29 * k, 0.54 * k), T_LIGHT], [box(x + 0.26 * k, -0.13 * k, 0.16 * k, 0.26 * k), T_BONE]);
  return o;
};
/** A flame to throw, its point forward. */
const drop = (x: number, k: number, s: number) => `M${x - 0.3 * s * k},0Q${x - 0.3 * s * k},${-0.36 * s * k} ${x + 0.06 * k},${-0.34 * s * k}Q${x + 0.4 * s * k},${-0.3 * s * k} ${x + 1.05 * s * k},0Q${x + 0.4 * s * k},${0.3 * s * k} ${x + 0.06 * k},${0.34 * s * k}Q${x - 0.3 * s * k},${0.36 * s * k} ${x - 0.3 * s * k},0Z`;
/** An open hand: the cuff, two fingers round what it holds, fins from the second form on. */
const palmOf = (k: number, f: number, held: Shape[]): Shape[] => {
  const fin = [1.02, -0.4 * k, 0.86, -0.86 * k, 1.42, -0.56 * k];
  const o: Shape[] = f >= 3 ? pair(fin) : f === 2 ? [[P(...fin), T_LIT]] : [];
  o.push(...held);
  for (const s of [-1, 1]) o.push([`M1.14,${s * 0.1 * k}L1.14,${s * 0.44 * k}Q${1.2 + 0.42 * k},${s * 0.74 * k} ${1.2 + 0.98 * k},${s * 0.44 * k}Q${1.2 + 0.46 * k},${s * 0.46 * k} ${1.2 + 0.2 * k},${s * 0.1 * k}Z`, s < 0 ? T_LIT : T_FAR]);
  o.push(...cuff(1.2, 0.4));
  return o;
};
const staffOf = (k: number, f: number, head: Shape[]): Shape[] => {
  const x = 2.14;
  const o: Shape[] = [...haft(x, 0.19)];
  if (f >= 3) o.push([`M${x + 0.36 * k},${-0.62 * k}A${0.62 * k},${0.62 * k} 0 0 1 ${x + 0.36 * k},${0.62 * k}`, T_LIGHT, 0.12]);
  return [...o, ...head];
};

const HELD: Readonly<Record<HouseHeld, (k: number, f: number) => Shape[]>> = {
  bow: (k, f) => bowOf(k, f, false),
  nocked: (k, f) => bowOf(k, f, true),
  pistol(k, f) {
    const x = 0.92 + 1.1 * k;
    const o: Shape[] = [[P(1, 0, 1.38, 0, 1.28, 0.62 * k, 0.92, 0.56 * k), T_SECOND]];
    if (f >= 2) o.push([box(1.4, 0.04 * k, 0.52 * k, 0.17 * k), T_DARK]);
    if (f >= 3) o.push([box(1.06, -0.5 * k, 0.74 * k, 0.18 * k), T_SECOND]);
    const m = f >= 3 ? 0.36 : 0.26;
    o.push([box(x, -0.13 * k - 0.5 * m * k, 0.17 * k, m * k), T_DARK], [box(0.92, -0.34 * k, 1.1 * k, 0.21 * k), T_LIT], [box(0.92, -0.13 * k, 1.1 * k, 0.21 * k), T_FAR]);
    return o;
  },
  rifle(k, f) {
    const x = 1.16 + 0.95 * k;
    const o: Shape[] = [[P(1.46, 0.12, 1.8, 0.12, 1.72, 0.68 * k, 1.44, 0.64 * k), T_DARK], [box(1.32, -0.46 * k, 0.54 * k, 0.2 * k), T_DARK]];
    if (f >= 2) o.push([box(x - 0.04, 0.02 * k, 0.5 * k, 0.2 * k), T_SECOND]);
    if (f >= 3) o.push([box(x - 0.04, -0.38 * k, 0.5 * k, 0.2 * k), T_SECOND]);
    const m = f >= 3 ? 0.44 : 0.3;
    o.push([box(x, -0.17 * k, 0.6 * k, 0.17 * k), T_FAR], [box(x + 0.54 * k, -0.085 * k - 0.5 * m * k, 0.18 * k, m * k), T_DARK]);
    o.push([box(1.16, -0.29 * k, 0.95 * k, 0.29 * k), T_LIT], [box(1.16, 0, 0.95 * k, 0.23 * k), T_FAR], [P(0.82, -0.14, 1.2, -0.24, 1.2, 0.2, 0.82, 0.4), T_SECOND]);
    return o;
  },
  minigun(k, f) {
    const e = 1.6 + 1.1 * k;
    const o: Shape[] = [];
    if (f >= 2) o.push([box(1.04, 0.42, 0.5, 0.42), T_DARK]);
    if (f >= 3) o.push([box(1.4, -0.72 * k, 0.86 * k, 0.24 * k), T_SECOND]);
    for (const [y, tone] of [[-0.42, T_LIT], [-0.11, T_LIT], [0.2, T_FAR]]) o.push([box(1.5, y * k, e - 1.5, 0.22 * k), tone]);
    const m = f >= 3 ? 0.62 : 0.5;
    o.push([box(1.66, -0.5 * k, 0.15, k), T_DARK], [box(e - 0.32, -m * k, 0.16, 2 * m * k), T_DARK], [P(0.84, -0.42, 1.5, -0.52, 1.5, 0.52, 0.84, 0.42), T_SECOND]);
    return o;
  },
  shotgun(k, f) {
    const e = 1.24 + 1.3 * k;
    const o: Shape[] = [[box(1.7, 0.1 * k, 0.62 * k, 0.25 * k), T_WOOD]];
    if (f >= 2) o.push([box(1.32, -0.46 * k, 0.8 * k, 0.24 * k), T_SECOND]);
    o.push([box(1.24, -0.28 * k, e - 1.24, 0.24 * k), T_LIT], [box(1.24, -0.04 * k, e - 1.24, 0.22 * k), T_FAR]);
    // (the third form's muzzle opens)
    o.push([f >= 3 ? P(e - 0.06, -0.3 * k, e + 0.26 * k, -0.48 * k, e + 0.26 * k, 0.38 * k, e - 0.06, 0.2 * k) : box(e - 0.02, -0.33 * k, 0.13 * k, 0.56 * k), T_DARK]);
    o.push([P(0.8, -0.1, 1.28, -0.28, 1.34, 0.2, 0.84, 0.46), T_SECOND]);
    return o;
  },
  cannon: (k, f) => cannonOf(k, f, false),
  portal: (k, f) => cannonOf(k, f, true),
  palm(k, f) {
    const x = 1.24 + 0.52 * k;
    return palmOf(k, f, [[disc(x, 0, 0.33 * k), T_LIGHT], [disc(x, 0, 0.16 * k), T_BONE]]);
  },
  ember(k, f) {
    const x = 1.24 + 0.4 * k;
    return palmOf(k, f, [[drop(x, k, 1), T_FIRE], [drop(x, k, 0.56), T_EMBER]]);
  },
  bolt(k, f) {
    const x = 1.22;
    return palmOf(k, f, [[P(x, 0.06 * k, x + 0.66 * k, -0.34 * k, x + 0.58 * k, -0.08 * k, x + 1.34 * k, -0.1 * k, x + 0.44 * k, 0.34 * k, x + 0.54 * k, 0.09 * k), T_LIGHT]]);
  },
  charge(k, f) {
    const x = 1.42 + 0.36 * k;
    const [a, b] = [(f >= 2 ? 0.62 : 0.3) * k, (f >= 3 ? 0.62 : 0.3) * k];
    const o: Shape[] = f >= 2 ? [[P(x - a, 0, x - 0.2 * k, -0.2 * k, x, -b, x + 0.2 * k, -0.2 * k, x + a, 0, x + 0.2 * k, 0.2 * k, x, b, x - 0.2 * k, 0.2 * k), T_LIGHT]] : [];
    return [...o, [disc(x, 0, 0.34 * k), T_LIGHT], [disc(x, 0, 0.17 * k), T_BONE]];
  },
  flare(k, f) {
    const x = 1.42 + 0.3 * k;
    const o: Shape[] = f >= 3 ? pair([x, -0.2 * k, x + 0.12 * k, -0.62 * k, x + 0.5 * k, -0.12 * k], T_FIRE, T_FIRE) : [];
    return [...o, [drop(x, k, f >= 2 ? 1.16 : 1), T_FIRE], [drop(x, k, 0.56), T_EMBER]];
  },
  lens(k, f) {
    // (the light itself: a wedge that opens forward out of a dark slit, cut off straight, with a bone core; the later forms add a ray above it, then below)
    const e = 1.5 + 0.62 * k;
    const ray = [1.3, -0.2 * k, 1.5 + 0.8 * k, -0.86 * k, 1.5 + 0.92 * k, -0.62 * k];
    const o: Shape[] = f >= 3 ? pair(ray, T_LIGHT, T_LIGHT) : f === 2 ? [[P(...ray), T_LIGHT]] : [];
    o.push([P(1.16, -0.15 * k, e, -0.44 * k, e, 0.44 * k, 1.16, 0.15 * k), T_LIGHT], [P(1.16, -0.05 * k, e, -0.17 * k, e, 0.17 * k, 1.16, 0.05 * k), T_BONE]);
    o.push([box(1.04, -0.3 * k, 0.17, 0.6 * k), T_DARK]);
    return o;
  },
  coil(k, f) {
    const x = 1.1;
    const e = x + 0.78 * k;
    const o: Shape[] = [];
    // (the points the spark jumps from: none, one, two)
    const horn = [e - 0.12, -0.16 * k, e - 0.02 * k, -0.62 * k, e + 0.78 * k, -0.5 * k, e + 0.2 * k, -0.34 * k, e + 0.16 * k, -0.12 * k];
    if (f >= 3) o.push(...pair(horn));
    else if (f === 2) o.push([P(...horn), T_LIT]);
    o.push(...halves([0.84, 0, 0.84, -0.34 * k, e, -0.22 * k, e, 0]));
    for (let i = 0; i < 2; i++) o.push([box(x + 0.32 * i * k, -(0.5 - 0.07 * i) * k, 0.15 * k, 2 * (0.5 - 0.07 * i) * k), T_SECOND]);
    o.push([disc(e + 0.2 * k, 0, 0.3 * k), T_LIGHT], [disc(e + 0.2 * k, 0, 0.13 * k), T_BONE]);
    return o;
  },
  spool(_k, f) {
    // (a band on the wrist, a short line and the web it ends in: three threads that open forward, tied across)
    const e = [2.61, 2.85, 3.38][f - 1];
    const l = [0.8, 0.96, 1.34][f - 1];
    const w = [0.46, 0.6, 0.76][f - 1];
    const x = e - l;
    const o: Shape[] = [[P(x, 0, e - 0.12, -w, e, 0, e - 0.12, w), T_DARK]];
    const side = (at: number) => [x + at * (l - 0.12), at * w];
    for (const at of f >= 3 ? [0.42, 0.7, 1] : [0.55, 1]) {
      const [sx, sy] = side(at);
      const mid = x + at * l;
      o.push([`M${sx},${-sy}Q${mid - 0.16},${-0.45 * sy} ${mid - 0.04},0Q${mid - 0.16},${0.45 * sy} ${sx},${sy}`, T_BONE, 0.08]);
    }
    o.push([`M${x},0L${e - 0.12},${-w}`, T_BONE, 0.09], [`M${x},0L${e - 0.12},${w}`, T_BONE, 0.09], [box(1.4, -0.045, e - 1.44, 0.09), T_BONE]);
    return [...o, ...cuff(1.42, 0.36), [box(1.24, -0.42, 0.2, 0.84), T_SECOND]];
  },
  ice(k, f) {
    const shard = (y: number, l: number, t: number, w: number): Shape[] => [[P(1.1, y - 0.9 * w, 1 + l, t, 1.1, y + w), T_FAR], [P(1.1, y - w, 1 + l, t, 1.1, y), T_LIT]];
    const side = [0.92, 1.02, 1.66][f - 1];
    const w = 0.2 * k;
    return [...shard(-0.36 * k, side, -0.36 * k - 0.34 * side, w), ...shard(0.36 * k, side, 0.36 * k + 0.34 * side, w), ...shard(0, [1.55, 2.1, 2.25][f - 1], 0, 0.27 * k), [P(0.84, -0.42, 1.12, -0.62 * k, 1.12, 0.62 * k, 0.84, 0.42), T_SECOND]];
  },
  wand(k, f) {
    const x = 1.9 + 0.12 * k;
    const o: Shape[] = halves([0.84, 0, 0.84, -0.15, x, -0.085, x, 0], T_WOOD, T_WOOD_FAR);
    if (f >= 3) o.push(...pair([x - 0.26, -0.04, x + 0.12 * k, -0.52 * k, x + 0.5 * k, -0.46 * k, x + 0.12 * k, -0.18 * k]));
    else if (f === 2) o.push(...pair([x - 0.24, -0.04, x - 0.12, -0.44 * k, x + 0.2 * k, -0.24 * k]));
    o.push([box(0.96, -0.2, 0.15, 0.4), T_DARK], [P(x - 0.1, 0, x + 0.18 * k, -0.3 * k, x + 0.66 * k, 0, x + 0.18 * k, 0.3 * k), T_LIGHT], [P(x + 0.06, 0, x + 0.2 * k, -0.13 * k, x + 0.42 * k, 0, x + 0.2 * k, 0.13 * k), T_BONE]);
    return o;
  },
  staff(k, f) {
    const x = 2.14;
    const arm = (s: number) => `M${x - 0.12},0Q${x - 0.2},${s * 0.56 * k} ${x + 0.42 * k},${s * 0.6 * k}Q${x + 0.1 * k},${s * 0.4 * k} ${x + 0.1 * k},0Z`;
    return staffOf(k, f, [[disc(x + 0.36 * k, 0, 0.33 * k), T_LIGHT], [disc(x + 0.36 * k, 0, 0.15 * k), T_BONE], [arm(-1), T_WOOD], [arm(1), T_WOOD_FAR]]);
  },
  hoop(k, f) {
    const x = 2.14 + 0.4 * k;
    const r = 0.38 * k;
    return staffOf(k, f, [[`M${x - r},0a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`, T_LIGHT, 0.17 * k], [disc(x + 0.02, 0, 0.13 * k), T_BONE]]);
  },
  balloon(k, f) {
    const x = 2.2 + 0.46 * k;
    const r = 0.46 * k;
    return staffOf(k, f, [[P(2.06, -0.16, x - 0.8 * r, 0, 2.06, 0.16), T_DARK], [disc(x, 0, r), T_LIGHT], [disc(x + 0.16 * k, -0.18 * k, 0.1 * k), T_BONE]]);
  },
  book(k, f) {
    const x = 1.16 + 0.68 * k;
    const w = 0.7 * k;
    const o: Shape[] = [
      [P(x - w, -0.46 * k, x, -0.34 * k, x, 0.54 * k, x - w, 0.42 * k), T_SECOND],
      [P(x, -0.34 * k, x + w, -0.46 * k, x + w, 0.42 * k, x, 0.54 * k), T_WOOD_FAR],
      [P(x - 0.62 * k, -0.54 * k, x, -0.4 * k, x, 0.4 * k, x - 0.62 * k, 0.28 * k), T_BONE],
      [P(x, -0.4 * k, x + 0.62 * k, -0.54 * k, x + 0.62 * k, 0.28 * k, x, 0.4 * k), T_FAR],
    ];
    for (const y of [-0.3, -0.04]) o.push([P(x - 0.5 * k, y * k, x - 0.12 * k, (y + 0.085) * k, x - 0.12 * k, (y + 0.185) * k, x - 0.5 * k, (y + 0.1) * k), T_DARK]);
    const m = f >= 3 ? 0.24 : 0.17;
    if (f >= 2) o.push([P(x + 0.31 * k, (-0.08 - 1.2 * m) * k, x + (0.31 + m) * k, -0.08 * k, x + 0.31 * k, (-0.08 + 1.2 * m) * k, x + (0.31 - m) * k, -0.08 * k), T_LIGHT]);
    if (f >= 3) o.push([P(x - 0.13 * k, -0.5 * k, x + 0.13 * k, -0.5 * k, x + 0.13 * k, 0.94 * k, x, 0.76 * k, x - 0.13 * k, 0.94 * k), T_SECOND]);
    return o;
  },
  maw(k, f) {
    // (the third form's jaws stand further open)
    const open = f >= 3 ? 0.16 : 0;
    const tooth = f >= 2 ? 0.34 : 0.24;
    const y = (v: number, x: number) => (v - open * Math.max(0, x)) * k;
    const o: Shape[] = [];
    for (const q of [0.22, 0.48, 0.74]) o.push(...pair([1.26 + (q - 0.1) * k, y(-0.34, q), 1.26 + (q + 0.1) * k, y(-0.36, q), 1.26 + (q - 0.02) * k, y(-0.34 + tooth, q)], T_BONE, T_BONE));
    o.push(...pair([0.84, 0, 0.84, -0.36, 1.26, y(-0.62, 0), 1.26 + 0.6 * k, y(-0.6, 0.6), 1.26 + 0.98 * k, y(-0.4, 0.98), 1.26 + 0.86 * k, y(-0.27, 0.86), 1.26 + 0.2 * k, y(-0.24, 0.2), 1.16, 0], T_SECOND, T_WOOD_FAR));
    return o;
  },
  shield(k, f) {
    // (as wide as the block's own 40 degrees each side, a little over at the last form)
    const h = f >= 3 ? 0.82 : 0.72;
    const [r0, r1] = [SHIELD_ROOT, SHIELD_ROOT + 0.36 * k];
    const o: Shape[] = [];
    if (f >= 2) o.push(...halves([r1 - 0.06, 0, r1 - 0.06, -0.24 * k, r1 + (f >= 3 ? 0.82 : 0.5), 0]));
    o.push([plate(r0, r1, -h, 0), T_LIT], [plate(r0, r1, 0, h), T_FAR], [plate(r0 + 0.12 * k, r1 - 0.12 * k, -h, h), T_SECOND], [plate(r0, r1, -0.19, 0.19), T_DARK]);
    return o;
  },
  cup: (k) => [...cuff(1.14, 0.34), [`M1.1,${-0.44 * k}Q1.62,0 1.1,${0.44 * k}L1.1,0.2Q1.24,0 1.1,-0.2Z`, T_SECOND]],
};

/** A held weapon's drawing at `form` 1 to 3. A builder: a painter keeps what it returns. */
export function houseHeld(kind: HouseHeld, form: number): HousePart[] {
  const f = Math.max(1, Math.min(3, Math.round(form) || 1));
  return HELD[kind](GROWN[f - 1], f).map(([d, tone, line = 0]) => ({ ...housePath(d), tone, line }));
}

// --- what the look's painters keep of a frame's fighters: their colours of the moment, their drawn radius

/** Steps a colour takes on its way to the look's grey: a change makes at most this many new colours. */
const GREY_STEPS = 24;

class Kept {
  readonly ink: { main: string; second: string; grey: number; out: FlHouseInk }[] = Array.from({ length: FL_MAX_SLOTS }, () => ({ main: "", second: "", grey: -1, out: { main: "", second: "" } }));
  // --- the swung weapons' --- (below)
  readonly tones: ({ ink: FlHouseInk; bare: HouseTones; faint: HouseTones } | null)[] = new Array(FL_MAX_SLOTS).fill(null);
  readonly past = new PastAngles();
  readonly turns = new Turns();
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

  /** Weapon `i`'s swing begins anew. */
  forget(i: number): void {
    this.n[i] = 0;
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

/**
 * A blade and a tail are where the rules have them, but the rules let them jump: a sweep starts 60° beside its foe wherever the blade
 * was, a tail stands behind the flight, which turns at a wall. The drawn one turns there the short way in about four frames, under 45°
 * in each, and catches up with the swing it begins; on the frame of a blow it is where it hit.
 */
const STEP_MS = 1000 / 60;
/** A turn over this in a step is a jump and no swing (radians): a sword's, a tail's. */
const JUMP_SWORD = 0.36;
const JUMP_TAIL = 0.6;
/** A jump is made up in this many steps, or in as many as it takes at the most in one (radians). */
const TURN_STEPS = 4;
const TURN_MOST = 0.7;

class Turns {
  /** How far a weapon is drawn from its own angle (radians). */
  readonly off = new Float64Array(FL_MAX_SLOTS * WEAPONS);
  private readonly own = new Float64Array(FL_MAX_SLOTS * WEAPONS).fill(NaN);
  private readonly rate = new Float64Array(FL_MAX_SLOTS * WEAPONS);
  private readonly mask = new Int32Array(FL_MAX_SLOTS * WEAPONS);
  private readonly swing = new Int8Array(FL_MAX_SLOTS * WEAPONS);
  private run = NaN;
  private now = NaN;
  private blows = 0;

  /** Whether weapon `i` is still on its way to its own angle (its swing leaves no wedge yet). */
  late(i: number): boolean {
    return this.off[i] !== 0;
  }

  /** Once a drawn frame. A new run or match, the opening's pose, a jump back or a gap – a new take, a hidden tab – leave every weapon where it is. */
  step(fr: FlFrame, view: FightLeagueView): void {
    const run = view.generation * 4096 + view.matchSerial;
    const steps = (fr.now - this.now) / STEP_MS;
    const anew = run !== this.run || !(steps >= 0 && steps <= 7.2) || fr.openMs < HOUSE_POSE.downTo;
    const from = anew ? view.blowSerial : Math.max(this.blows, view.blowSerial - FL_BLOW_CAP);
    this.run = run;
    this.now = fr.now;
    this.blows = view.blowSerial;
    for (const f of view.fighters)
      for (let j = 0; j < Math.min(WEAPONS, f.weapons.length); j++) {
        const w = f.weapons[j];
        const kind = w.spec.kind;
        if (kind !== "sword" && kind !== "tail") continue;
        const i = f.slot * WEAPONS + j;
        const by = turn(w.angle - this.own[i]);
        const swing = kind === "sword" ? w.sweepDir : w.swingT >= 0 ? 1 : 0;
        const met = swing !== this.swing[i] && swing !== 0 ? w.touchMask : w.touchMask & ~this.mask[i];
        this.own[i] = w.angle;
        this.swing[i] = swing;
        this.mask[i] = w.touchMask;
        let hit = false;
        for (let s = from; s < view.blowSerial; s++) {
          const b = view.blows[s % FL_BLOW_CAP];
          hit ||= (b.by === f.slot && (b.src & 7) === w.index) || (met & (1 << b.slot)) !== 0;
        }
        if (anew || hit || !f.alive) {
          this.off[i] = 0;
          continue;
        }
        if (view.matchOver) {
          this.off[i] = turn(this.off[i] - by); // (everything stands: so does this)
          continue;
        }
        const jump = Math.abs(by) > (kind === "sword" ? JUMP_SWORD : JUMP_TAIL) * Math.max(1, steps);
        if (!jump && this.off[i] === 0) continue;
        // (from where it is drawn to its own angle, which goes on)
        const way = turn(-this.off[i] + by);
        if (jump) this.rate[i] = Math.abs(way) / TURN_STEPS;
        const most = Math.min(TURN_MOST, this.rate[i] + (jump ? 0 : Math.abs(by))) * steps;
        this.off[i] = Math.abs(way) <= most ? 0 : turn(Math.sign(way) * most - way);
      }
  }
}

/** The angle a blade or a tail is drawn at while the rules let it swing: its own, or on its way there (`Turns`). Any other weapon's own. */
export function houseTurned(fr: FlFrame, f: FlFighter, w: FlWeaponState): number {
  const j = f.weapons.indexOf(w);
  return j >= 0 && j < WEAPONS ? w.angle + keptOf(fr).turns.off[f.slot * WEAPONS + j] : w.angle;
}

/** An angle brought into −π … π. */
const turn = (a: number) => a - TWO_PI * Math.round(a / TWO_PI);

/** A weapon as it is drawn: its reach and size (radii) with the form's growth and a loaded giant hit in them. */
const GIANT = 1.6;
const reachOf = (f: FlFighter, w: FlWeaponState) => w.spec.reach * f.reachK * f.rigReach * (f.giantLeft > 0 ? GIANT : 1);
const sizeOf = (f: FlFighter, w: FlWeaponState) => w.spec.size * f.sizeK * (f.giantLeft > 0 ? GIANT : 1);

/** The angle the rules have a weapon at (a blade and a tail on their way there after a jump): a loaded blade's place on its orbit, the way a ball that is its own weapon goes, else the weapon's own – the winner's head still turns in the classic finale. */
function ownAngle(fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState): number {
  const kind = w.spec.kind;
  if (kind === "fists" && w.spec.style === "contact") return Math.hypot(f.vx, f.vy) > 1e-3 ? Math.atan2(f.vy, f.vx) : w.angle;
  const spin = view.finale.from >= 0 && fr.now >= view.finale.from ? f.finSpin : 0;
  if (kind === "cards") return w.orbit + spin;
  return kind === "hammer" || kind === "chain" ? w.angle + spin : houseTurned(fr, f, w);
}

/** The parts of a pose (ms): the opening's weapons come down between these two moments of `fr.openMs` (spec 7), the winner's come to rest between these two of `fr.endMs` (spec 6). */
export const HOUSE_POSE = { downFrom: 420, downTo: 660, restFrom: 260, restTo: 1310 } as const;
/** How far a second weapon stands from the posed one, toward the foe (radians): a raised blade's pistol or shield lies level. A tail stands behind its ball. */
const POSE_ASIDE = 1.35;
const POSE_TAIL = -2.33;

/** Where `w` stands in a pose against the fighter's first weapon (radians; the foe is on the side of the positive ones). Hands keep both sides of what they hold by themselves (`drawSwung()`), and what orbits stands all round. */
export function houseAside(f: FlFighter, w: FlWeaponState): number {
  const first = f.weapons[0];
  if (w === first || w.spec.kind === "cards" || barehanded(w) || barehanded(first)) return 0;
  if (w.spec.kind === "tail") return POSE_TAIL;
  return w.spec.kind === "claws" && isHeld(first) ? 0 : POSE_ASIDE;
}

/**
 * The angle a weapon is drawn at: the finish's or the opening's (`fr.pose`), else its own (`ownAngle()`). The pose is the first
 * weapon's and ends, or begins, at that one's angle: every other weapon is drawn aside of it by a turn that ends, or begins, at its
 * own, so nothing jumps where a pose does. A ball's own point is not raised – it would stand behind the crest –: it looks ahead, at
 * the foe while the fight opens and level at its end.
 */
function angleOf(fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState): number {
  const own = ownAngle(fr, view, f, w);
  const pose = fr.pose[f.slot];
  if (Number.isNaN(pose)) return own;
  const first = f.weapons[0];
  const kind = w.spec.kind;
  const point = kind === "fists" && w.spec.style === "contact";
  if (w === first && kind !== "cards" && !point) return pose;
  // (0: as posed, 1: as the rules have it)
  const { downFrom, downTo, restFrom, restTo } = HOUSE_POSE;
  const done = fr.endMs >= 0;
  const from = kind === "tail" ? FL2_LAUNCH_MS : downFrom; // (a tail swings behind its ball only once that is off)
  const t = Math.max(0, Math.min(1, done ? (fr.still ? 0 : 1 - (fr.endMs - restFrom) / (restTo - restFrom)) : (fr.openMs - from) / (downTo - from)));
  const aside = houseAside(f, w) * (done || !view.field || fr.x(f) < view.field.cx ? 1 : -1);
  // (one blade of an orbit is as good as the next)
  const round = kind === "cards" ? TWO_PI / Math.max(1, w.spec.count) : TWO_PI;
  const at = point ? (done ? 0 : w.angle) : pose + aside;
  const way = own - (point ? at : houseTurned(fr, f, first) + aside);
  return at + (way - round * Math.round(way / round)) * t * t * (3 - 2 * t);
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
      const angle = houseTurned(fr, f, w);
      if (k.turns.late(i)) k.past.forget(i);
      k.past.note(i, fr.now, angle);
      const orbit = kind === "hammer" || kind === "chain";
      if (!shown || away(view, w) || fr.now < f.disarmedUntil || !Number.isNaN(fr.pose[f.slot])) continue;
      if (!orbit && !(kind === "sword" ? w.sweepT > 0 : w.swingT >= 0)) continue;
      const back = Math.max(-WEDGE_MAX, Math.min(WEDGE_MAX, k.past.turned(i, fr.now, orbit ? ORBIT_BACK_MS : SWEEP_BACK_MS)));
      if (Math.abs(back) < WEDGE_MIN) continue;
      const r = houseRadius(fr, view, f);
      const end = 1 + reachOf(f, w);
      const half = (kind === "chain" ? 0.6 : 0.9) * sizeOf(f, w);
      const outer = r * (orbit ? end + half : 0.99 * end);
      const inner = r * (orbit ? Math.max(1, end - half) : Math.min(1.25, 0.6 * end + 0.4));
      ctx.fillStyle = tonesOf(fr, f, false).up[T_DARK];
      wedge(ctx, fr.x(f), fr.y(f), angle, back, inner, outer);
      if (kind === "sword" && w.spec.style === "double") wedge(ctx, fr.x(f), fr.y(f), angle + Math.PI, back, inner, outer);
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
  kind: HouseSwung | HouseHeld;
  form: number;
  len: number;
  size: number;
  parts: HousePart[];
  /** It is drawn turned over, so that a grip hangs down: kept, for a weapon that points straight up not to flicker. */
  over: boolean;
  /** How large it is drawn in this frame against its form's own size: `formGrowth()`, and for a held one a loaded giant hit (a swung one's is in `len` and `size`). */
  grown: number;
  /** The place it is held at, which that growth leaves where it is (radii from the ball's middle): where a held one's drawing begins. */
  root: number;
}

/** How far a hand or a foot at rest stands off the ball beyond the place the hit test starts from (radii): it is seen whole, and out at full stretch it is where it hits. */
const HAND_REST = 0.28;
/** Two hands' or feet's angles from the aim (radians). */
const HAND_ASIDE = 0.62;
/** Claws at rest leave the aim to what else the fighter holds (radians). */
const CLAWS_ASIDE = 1.05;
/** A gun's kick back: how far (radii) and how long (s). */
const KICK = 0.14;
const KICK_SEC = 0.12;
/** A bomb in the hand is at most this large (radii). */
const BOMB_MOST = [0.5, 0.58, 0.66] as const;
/** A zap's life (ms), as the rules' own cue. */
const ZAP_MS = 140;
/** A breath takes this long to its full length, and to go out (ms). */
const FLAME_MS = 110;

export class HouseWeapons {
  private readonly kits: (Kit | undefined)[] = [];

  /** (The old painter is still the renderer's to begin; nothing here asks it any more.) */
  constructor(old: FlWeaponsPainter) {
    void old;
  }

  /** Once a drawn frame, before anything else (the old painter has begun its own). A drawing is kept until its form, its length or its size changes. */
  begin(fr: FlFrame, view: FightLeagueView): void {
    keptOf(fr).turns.step(fr, view);
  }

  /** Every weapon `f` carries but its shield; the number of weapons drawn (`data-fl-weapons`, the smoke test). */
  drawWeapons(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, x: number, y: number): number {
    const r = houseRadius(fr, view, f);
    const tones = tonesOf(fr, f, fr.now < f.disarmedUntil);
    let n = 0;
    for (const w of f.weapons) {
      const swung = houseSwungOf(w.spec);
      if (swung) n += drawSwung(ctx, fr, view, f, w, swung, x, y, r, tones, this.kits);
      else if (w.spec.kind === "cards") n += drawOrbit(ctx, fr, view, f, w, x, y, r);
      else if (w.spec.kind !== "shield") n += drawHeld(ctx, fr, view, f, w, x, y, r, tones, this.kits);
    }
    return n;
  }

  /** The shield `f` holds in front of it, faint while its guard is spent; the number drawn. */
  drawShields(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, x: number, y: number): number {
    let n = 0;
    for (const w of f.weapons) {
      if (w.spec.kind !== "shield" || away(view, w)) continue;
      const kit = kitOf(this.kits, fr, f, w, "shield", 0, 0);
      put(ctx, kit, tonesOf(fr, f, fr.now < f.disarmedUntil || fr.now < w.guardUntil), x, y, angleOf(fr, view, f, w), houseRadius(fr, view, f), 0, 1, false);
      n++;
    }
    return n;
  }
}

/** A change of form: this much of the way it passes the new size, before it comes to rest in it, and how much smaller the form before it was. */
export const HOUSE_FORM = { past: 1.08, from: 0.84 } as const;

/**
 * How large `f`'s weapon is drawn against its form's own size: 1, but for the 220 ms after a change of form (`f.formMs`), in which the
 * new outline grows out of the hand from the size of the form before, a little past its own and back. One step under reduced motion.
 */
export function formGrowth(fr: FlFrame, f: FlFighter): number {
  const q = (fr.now - f.formMs) / HOUSE_GROW_MS;
  if (fr.still || f.form <= 1 || !(q >= 0 && q < 1)) return 1;
  const { past, from } = HOUSE_FORM;
  if (q < 0.6) return past + (from - past) * (1 - q / 0.6) ** 2;
  const b = (q - 0.6) / 0.4;
  return 1 + (past - 1) * (1 - b * b * (3 - 2 * b));
}

const giantOf = (f: FlFighter) => (f.giantLeft > 0 ? GIANT : 1);

/** Seconds since `w` last fired, by its cooldown and the fighter's rate. */
function sinceShot(f: FlFighter, w: FlWeaponState): number {
  const rate = Math.max(0.05, f.attack * (f.atkMulUntil > 0 ? Math.max(1, f.atkMul) : 1));
  return w.cd > 0 ? (w.spec.cooldown - w.cd) / rate : Infinity;
}

/** The blades still loaded on their orbit, each the thing it will be in the air (`fr.shot()`); after the last blow all of them are back. 1 when one was drawn. */
function drawOrbit(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState, x: number, y: number, r: number): number {
  const s = w.spec;
  const n = fr.endMs >= 0 ? s.count : Math.min(w.loaded, s.count);
  if (n <= 0) return 0;
  const from = angleOf(fr, view, f, w);
  const way = s.reach * f.reachK * r;
  // (a blade in orbit cuts with a small disc round its middle: it grows less than that disc, and by its form's outline)
  const size = s.size * f.sizeK ** 0.5 * giantOf(f) * formGrowth(fr, f) * r;
  const color = f.row.weapons[w.index]?.color ?? f.row.accent;
  const alpha = fr.now < f.disarmedUntil ? 0.35 : 1;
  for (let k = 0; k < n; k++) {
    const a = from + (TWO_PI * k) / s.count;
    fr.shot(ctx, s.shape, size, color, f, x + Math.cos(a) * way, y + Math.sin(a) * way, s.shape === "dagger" ? a : a + Math.PI / 2, alpha);
  }
  return 1;
}

const barehanded = (w: FlWeaponState) => w.spec.kind === "fists";
const isHeld = (w: FlWeaponState) => houseHeldOf(w.spec) !== null && w.spec.kind !== "shield";

/** One held weapon, with what is a part of it while it shoots: a breath, a spark's zap, a beam's aim. */
function drawHeld(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState, x: number, y: number, r: number, tones: HouseTones, kits: (Kit | undefined)[]): number {
  const s = w.spec;
  let kind = houseHeldOf(s);
  if (!kind) return 0;
  const angle = angleOf(fr, view, f, w);
  const since = sinceShot(f, w);
  // (the next arrow, the next bomb is in the hand half-way through the wait)
  const ready = !(w.cd > 0.55 * s.cooldown) || fr.endMs >= 0;
  if (kind === "bow" && ready) kind = "nocked";
  if ((kind === "palm" || kind === "ember") && f.weapons.some(barehanded)) kind = kind === "palm" ? "charge" : "flare";
  if (kind === "maw") drawFlame(ctx, fr, f, w, x, y, r, angle);
  else if (kind === "coil") {
    ctx.fillStyle = tones.up[T_LIGHT];
    const from = (ROOT + 1.1 * giantOf(f)) * r;
    if (fr.now - w.zapMs < ZAP_MS) drawZap(ctx, x + Math.cos(w.zapAngle) * from, y + Math.sin(w.zapAngle) * from, w.zapX, w.zapY, r, fr.now, w.zapMs);
    if (fr.now - w.zap2Ms < ZAP_MS) drawZap(ctx, w.zapX, w.zapY, w.zap2X, w.zap2Y, r, fr.now, w.zap2Ms);
  } else if (kind === "lens" && w.glintUntil >= 0 && fr.now < w.glintUntil) drawAim(ctx, tones.up[T_DARK], x, y, w.glintX, w.glintY, r);
  const kit = kitOf(kits, fr, f, w, kind, 0, 0);
  const kick = !fr.still && (s.kind === "gun" || s.kind === "shotgun") && since >= 0 && since < KICK_SEC ? -KICK * (1 - since / KICK_SEC) ** 2 : 0;
  // (a thing with an upper side keeps it up)
  const side = Math.cos(angle);
  if (Math.abs(side) > 0.12) kit.over = side < 0;
  if (kind !== "cup" || !ready) put(ctx, kit, tones, x, y, angle, r, kick, 1, kit.over && (s.kind === "gun" || s.kind === "shotgun" || s.kind === "book" || s.kind === "staff"));
  if (kind === "cup" && ready) {
    // (a bomb larger than this half hides who holds it)
    const size = Math.min(BOMB_MOST[Math.max(1, Math.min(3, f.form)) - 1], s.size * f.shotK) * kit.grown * r;
    const d = 1.2 * r + size;
    fr.shot(ctx, s.shape, size, f.row.weapons[w.index]?.color ?? f.row.accent, f, x + Math.cos(angle) * d, y + Math.sin(angle) * d, 0, fr.now < f.disarmedUntil ? 0.35 : 1);
  }
  return 1;
}

/** The three lengths a tongue of fire flickers between. */
const TONGUES = [0.66, 0.58, 0.74] as const;

/** A breath: one flat flame of three tongues and a lighter one in it, from the jaws to the end of the rules' reach and inside their cone. */
function drawFlame(ctx: CanvasRenderingContext2D, fr: FlFrame, f: FlFighter, w: FlWeaponState, x: number, y: number, r: number, angle: number): void {
  if (!(fr.now >= w.inhaleUntil && fr.now < w.onUntil) || fr.now < f.disarmedUntil) return;
  const range = (1 + w.spec.reach * f.reachK * f.rigReach) * r;
  const half = (0.5 * w.spec.spread * Math.PI) / 180;
  const live = Math.min(1, (fr.now - w.inhaleUntil) / FLAME_MS, (w.onUntil - fr.now) / FLAME_MS);
  const beat = fr.still ? 0 : Math.floor(fr.now / 80) % 3;
  const mouth = 1.3 * r;
  const long = (k: number) => mouth + (range - mouth) * live * k;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // (a short breath is one tongue: the ones beside it would come out behind the jaws)
  const wide = range > 4.1 * r ? 0.66 * half : 0;
  ctx.fillStyle = CLIP.vermilion;
  tongues(ctx, mouth, long(0.97), long(TONGUES[beat]), long(TONGUES[(beat + 1) % 3]), wide);
  ctx.fillStyle = CLIP.amber;
  tongues(ctx, mouth, long(0.62), long(0.62 * TONGUES[(beat + 2) % 3]), long(0.62 * TONGUES[beat]), 0.6 * wide);
  ctx.restore();
}

/** A flame along +x from `at`: its middle tongue `mid` long, one on each side `up`, `down` long at the angle `a` (0: the middle one alone). */
function tongues(ctx: CanvasRenderingContext2D, at: number, mid: number, up: number, down: number, a: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a);
  ctx.beginPath();
  ctx.moveTo(at, -0.12 * at);
  if (a === 0) {
    ctx.quadraticCurveTo(0.7 * at + 0.3 * mid, -0.17 * mid, mid, 0);
    ctx.quadraticCurveTo(0.7 * at + 0.3 * mid, 0.17 * mid, at, 0.12 * at);
    ctx.fill();
    return;
  }
  ctx.quadraticCurveTo(at + 0.4 * (up - at), -s * up * 0.95, up * c, -up * s);
  ctx.quadraticCurveTo(0.5 * (at + up) + 0.12 * up, -0.62 * s * up, 0.5 * (at + mid), -0.34 * s * mid);
  ctx.quadraticCurveTo(0.72 * mid, -0.24 * s * mid, mid, 0);
  ctx.quadraticCurveTo(0.72 * mid, 0.24 * s * mid, 0.5 * (at + mid), 0.34 * s * mid);
  ctx.quadraticCurveTo(0.5 * (at + down) + 0.12 * down, 0.62 * s * down, down * c, down * s);
  ctx.quadraticCurveTo(at + 0.4 * (down - at), s * down * 0.95, at, 0.12 * at);
  ctx.closePath();
  ctx.fill();
}

/** The corners of a zap: a zigzag of five strokes, broad at the hand and a point where it lands. */
const ZAP = 5;
/** A spark's zap from one point to another, one flat zigzag that thins away (the caller's fill). */
function drawZap(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, r: number, now: number, born: number): void {
  const long = Math.hypot(x1 - x0, y1 - y0);
  if (!(long > 0)) return;
  const nx = -(y1 - y0) / long;
  const ny = (x1 - x0) / long;
  const seed = Math.floor(born);
  const w = 0.2 * r * (1 - 0.7 * Math.max(0, Math.min(1, (now - born) / ZAP_MS)) ** 2);
  ctx.beginPath();
  for (let side = 1; side >= -1; side -= 2)
    for (let q = 0; q <= ZAP; q++) {
      const k = side > 0 ? q : ZAP - q;
      const t = k / ZAP;
      const aside = k === 0 || k === ZAP ? 0 : (k % 2 ? 1 : -1) * (0.05 + 0.05 * hash(k, seed)) * long;
      const at = aside + side * w * (1 - 0.85 * t);
      const px = x0 + (x1 - x0) * t + nx * at;
      const py = y0 + (y1 - y0) * t + ny * at;
      if (side > 0 && q === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  ctx.closePath();
  ctx.fill();
}

/** A beam's aim before it fires: a flat line from the hand to the point it took. */
function drawAim(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, tx: number, ty: number, r: number): void {
  const long = Math.hypot(tx - x, ty - y);
  if (long <= 1.6 * r) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ty - y, tx - x));
  ctx.fillStyle = color;
  ctx.fillRect(1.6 * r, -0.05 * r, long - 1.6 * r, 0.1 * r);
  ctx.restore();
}

/** Whether `w` is on its way: thrown, and still in the air. (A match that is decided puts out every shot: the weapon is in the hand again.) */
const away = (view: FightLeagueView, w: FlWeaponState) => w.thrown >= 0 && !!view.projectiles[w.thrown]?.active;

/** One swung weapon; 1 when it was drawn (a thrown hammer leaves the hand empty). */
function drawSwung(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, w: FlWeaponState, kind: HouseSwung, x: number, y: number, r: number, tones: HouseTones, kits: (Kit | undefined)[]): number {
  const s = w.spec;
  const reach = reachOf(f, w);
  const size = sizeOf(f, w);
  if (away(view, w)) {
    if (s.kind !== "chain") return 0;
    const p = view.projectiles[w.thrown];
    drawTaut(ctx, x, y, p.x, p.y, r, tones);
    return 1;
  }
  const worn = kind === "fist" || kind === "boot" || kind === "claws";
  const kit = kitOf(kits, fr, f, w, kind, worn ? 1 + 1.6 * size : 1 + reach, size);
  const angle = angleOf(fr, view, f, w);
  if (kind === "nose") {
    put(ctx, kit, tones, x, y, angle, r, 0, 1, false);
    return 1;
  }
  const out = w.punchT >= 0 && Number.isNaN(fr.pose[f.slot]);
  if (worn) {
    const claws = kind === "claws";
    const hands = claws || s.count < 2 ? 1 : 2;
    const ext = out ? (claws ? Math.min(1, w.punchT / 0.06) : punchExtension(w.punchT)) : 0;
    // (large hands rest further apart, and further still round a charge)
    const aside = Math.max(HAND_ASIDE, Math.min(0.95, 0.3 + 0.62 * size)) + (f.weapons.some(isHeld) ? 0.12 * f.form : 0);
    for (let h = 0; h < hands; h++) {
      const act = out && (hands === 1 || h === w.punchSide);
      const a = act ? w.punchAngle : (out ? w.punchAngle : angle) + (hands === 2 ? (h ? aside : -aside) : claws && f.weapons.some(isHeld) ? CLAWS_ASIDE : 0);
      const e = act ? ext : 0;
      put(ctx, kit, tones, x, y, a, r, e * reach + HAND_REST * (1 - e), 1, hands === 2 && h === 0, e * reach);
    }
    return hands;
  }
  if (kind === "whip") {
    // (at rest it hangs at six tenths of its length; the crack throws it out to the whole)
    const at = 1 + reach * (0.6 + 0.4 * (out ? whipExtension(w.punchT) : 0));
    put(ctx, kit, tones, x, y, out ? w.punchAngle : angle, r, 0, (at - ROOT) / (kit.len - ROOT), false);
    return 1;
  }
  put(ctx, kit, tones, x, y, angle, r, 0, 1, false);
  if (s.kind === "sword" && s.style === "double") put(ctx, kit, tones, x, y, angle + Math.PI, r, 0, 1, false);
  return 1;
}

/** The kept drawing of `f`'s weapon `w`, made anew when its form, its length or its size changed (a bow has two: with its arrow and without; a held weapon has no length and no size). */
function kitOf(kits: (Kit | undefined)[], fr: FlFrame, f: FlFighter, w: FlWeaponState, kind: HouseSwung | HouseHeld, len: number, size: number): Kit {
  const i = 2 * (f.slot * 8 + w.index) + (kind === "nocked" ? 1 : 0);
  let k = kits[i];
  if (!k || k.kind !== kind || k.form !== f.form || k.len !== len || k.size !== size) k = kits[i] = { kind, form: f.form, len, size, ...partsOf(kind, f.form, len, size), over: false, grown: 1 };
  k.grown = formGrowth(fr, f) * (kind in SHAPES ? 1 : giantOf(f));
  return k;
}
function partsOf(kind: HouseSwung | HouseHeld, form: number, len: number, size: number): Pick<Kit, "parts" | "root"> {
  if (kind in SHAPES) return { parts: houseSwung(kind as HouseSwung, form, len, size), root: ROOT };
  const parts = houseHeld(kind as HouseHeld, form);
  if (kind === "shield") return { parts, root: SHIELD_ROOT };
  let near = Infinity;
  for (const p of parts) for (let i = 0; i < p.at.length; i += 2) near = Math.min(near, p.at[i]);
  return { parts, root: Math.max(ROOT, near) };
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
  if (kit.grown !== 1) {
    ctx.translate(kit.root * r * (1 - kit.grown), 0);
    ctx.scale(kit.grown, kit.grown);
  }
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

// --- a weapon of the studio's still pictures (`drawFighterStill()`, houseBodies.ts), at its first form, with no match

/** What the shots' painter draws in a match, for a still: a blade and a bomb of houseProjectiles.ts at their first form, in ball radii along +x. */
const THROWN: Readonly<Record<string, () => Shape[]>> = {
  dagger: () => [[box(-0.5, -0.075, 0.4, 0.15), T_SECOND], ...halves([-0.12, 0, -0.12, -0.17, 0.5, -0.12, 0.74, 0]), [P(-0.2, -0.28, -0.06, -0.22, -0.06, 0.22, -0.2, 0.28), T_SECOND], [disc(-0.54, 0, 0.1), T_SECOND]],
  card: () => [[box(-0.29, -0.42, 0.58, 0.84), T_BONE], [P(0, -0.24, 0.16, 0, 0, 0.24, -0.16, 0), T_SECOND]],
  batarang: () => [[P(0.418, 0, 0.038, -0.152, -0.19, -0.57, -0.095, -0.114, -0.228, 0), T_LIT], [P(0.418, 0, 0.038, 0.152, -0.19, 0.57, -0.095, 0.114, -0.228, 0), T_FAR]],
  shuriken: () => {
    const o: Shape[] = [];
    const at = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r];
    for (let i = 0; i < 4; i++) {
      const a = (i * TWO_PI) / 4;
      o.push([P(0, 0, ...at(a - 0.42, 0.21), ...at(a + 0.1, 0.5)), T_LIT], [P(0, 0, ...at(a + 0.1, 0.5), ...at(a + 0.55, 0.21)), T_FAR]);
    }
    return [...o, [disc(0, 0, 0.09), T_GROUND]];
  },
  grenade: () => [...FUSE(-0.62), [box(-0.15, -0.62, 0.3, 0.26), T_SECOND], [disc(0, 0, 0.46), T_FAR], ["M-0.46,0A0.46,0.46 0 0 1 0.46,0Z", T_LIT], [box(-0.46, -0.06, 0.92, 0.12), T_SECOND]],
  dynamite: () => [...FUSE(-0.5), [box(-0.33, -0.5, 0.21, 1), T_SECOND], [box(-0.105, -0.5, 0.21, 1), T_SECOND], [box(0.12, -0.5, 0.21, 1), T_SECOND], [box(-0.36, -0.26, 0.72, 0.12), T_BONE], [box(-0.36, 0.14, 0.72, 0.12), T_BONE]],
  flask: () => [[box(-0.12, -0.56, 0.24, 0.4), T_BONE], [box(-0.17, -0.62, 0.34, 0.12), T_SECOND], [P(-0.12, -0.2, 0.12, -0.2, 0.48, 0.38, 0.4, 0.5, -0.4, 0.5, -0.48, 0.38), T_BONE], [P(-0.24, 0.08, 0.24, 0.08, 0.39, 0.34, 0.33, 0.42, -0.33, 0.42, -0.39, 0.34), T_BODY]],
};
const FUSE = (y: number): Shape[] => [[P(-0.03, y, 0.02, y - 0.16, 0.12, y - 0.24, 0.16, y - 0.18, 0.08, y - 0.13, 0.04, y), T_BONE], [P(0.13, y - 0.32, 0.25, y - 0.21, 0.13, y - 0.1, 0.05, y - 0.21), T_EMBER]];
/** A still's aim: up to the right; what orbits stands at three places round it. */
export const STILL_AIM = -0.62;
const STILL_ORBIT = 0.8;

/**
 * The first weapon of `row` at rest at its first form, for a ball of radius `r` about the origin, no further to the right than
 * `room` radii (a longer one is drawn smaller). A shield goes in front of the body (`front`), all else behind it.
 */
export function drawStillWeapon(ctx: CanvasRenderingContext2D, row: Pick<FlFighterRow, "weapons">, ink: FlHouseInk, r: number, room: number, front: boolean): void {
  const s = row.weapons.length > 0 ? weaponOf(row.weapons[0]) : null;
  if (!s || (s.kind === "shield") !== front) return;
  const tones = houseTones(ink);
  const parts = (shapes: Shape[]) => shapes.map(([d, tone, line = 0]) => ({ ...housePath(d), tone, line }));
  const piece = (list: readonly HousePart[], angle: number, out: number, turned: number, flip = false) => {
    ctx.save();
    ctx.rotate(angle);
    if (flip) ctx.scale(1, -1);
    ctx.translate(out * r, 0);
    if (turned !== 0) ctx.rotate(turned);
    drawHouseParts(ctx, list, tones.up, r);
    ctx.restore();
  };
  if (s.kind === "cards" || s.kind === "bomb") {
    const list = parts((THROWN[s.shape] ?? THROWN.dagger)());
    if (s.kind === "bomb") piece(list, STILL_AIM, 1.62, -STILL_AIM);
    else for (let i = -1; i <= 1; i++) piece(list, STILL_AIM + i * STILL_ORBIT, 1.75, s.shape === "dagger" ? 0 : Math.PI / 2);
    return;
  }
  const swung = houseSwungOf(s);
  const held = houseHeldOf(s);
  const worn = swung === "fist" || swung === "boot" || swung === "claws";
  const list = swung ? houseSwung(swung, 1, worn ? 1 + 1.6 * s.size : 1 + s.reach, s.size) : held ? houseHeld(held === "bow" ? "nocked" : held, 1) : [];
  // (the ball's own point looks ahead, clear of the crest)
  const aim = swung === "nose" ? 0 : STILL_AIM;
  const [cos, sin] = [Math.cos(aim), Math.sin(aim)];
  let far = 0;
  for (const p of list) for (let i = 0; i < p.at.length; i += 2) far = Math.max(far, p.at[i] * cos - p.at[i + 1] * sin);
  const k = Math.min(1, (room - ROOT * cos) / (far - ROOT * cos));
  ctx.save();
  ctx.rotate(aim);
  ctx.translate(ROOT * r * (1 - k), 0);
  ctx.scale(k, k);
  ctx.rotate(-aim);
  if (worn && swung !== "claws" && s.count >= 2) {
    piece(list, aim - HAND_ASIDE, HAND_REST, 0, true);
    piece(list, aim + HAND_ASIDE, HAND_REST, 0);
  } else piece(list, aim, worn ? HAND_REST : 0, 0);
  ctx.restore();
}
