/*
 * --- heavy-rules --- The objects that are thrown, shot or orbit in the house look (the theme "plate"), as lists of flat parts: one per
 * shape and form, in the shot's own size. houseProjectiles.ts draws them in the air, in orbit and in the hand, houseWeapons.ts in the
 * studio's still pictures, so a dagger is one drawing. Numbers alone: nothing is painted here and nothing kept.
 */
import type { FlShape } from "@/lib/physics/modes/fightLeagueRoster";
import { TWO_PI } from "./sprites";

// --- heavy-rules --- the objects: flat parts in a few tones, one list for the thing in the air, in orbit and in the hand

/**
 * The tones. The light is fixed over the arena, so an object's upper half is bone and its lower half the owner's colour, and the two
 * swap when it turns over (`LIT` and `FAR`).
 */
export const LIT = 0;
export const FAR = 1;
export const BONE = 2;
export const MAIN = 3;
export const SECOND = 4;
export const DARK = 5;
export const GRIP = 6;
export const GROUND = 7;
export const AMBER = 8;
export const TAIL = 9;
/** The far side's colour on a thing that has no upper side (a star). */
export const SIDE = 10;
export const TONES = 11;

/** One flat part: a polygon, a disc, the upper half of one, or a ring; in the object's own units, +x the way it flies. */
export interface Part {
  tone: number;
  kind: "poly" | "disc" | "half" | "ring";
  /** A polygon's x, y …; a disc's and a half's x, y, radius; a ring's x, y, outer and inner radius. */
  at: readonly number[];
}

/** A thing at one form. Its parts are drawn in units of the shot's hit radius times `k`. */
export interface Thing {
  k: number;
  parts: readonly Part[];
  /** The wedge behind it in flight: half its width and its length, in hit radii. */
  tail: readonly [number, number];
  /** It has an upper side, which stays up when it flies to the left. */
  upright: boolean;
  /** How far its drawing goes from its middle, in hit radii. */
  reach: number;
}

type Form = 1 | 2 | 3;
const poly = (tone: number, ...at: number[]): Part => ({ tone, kind: "poly", at });
const box = (tone: number, x: number, y: number, w: number, h: number): Part => poly(tone, x, y, x + w, y, x + w, y + h, x, y + h);
const disc = (tone: number, x: number, y: number, r: number): Part => ({ tone, kind: "disc", at: [x, y, r] });
const half = (tone: number, x: number, y: number, r: number): Part => ({ tone, kind: "half", at: [x, y, r] });
const ring = (tone: number, outer: number, inner: number): Part => ({ tone, kind: "ring", at: [0, 0, outer, inner] });
/** The same polygon, mirrored in the object's axis. */
const mirror = (at: readonly number[]): number[] => at.map((v, i) => (i % 2 ? -v : v));
/** An object of two halves: the upper outline from tip to tail and its mirror image. */
const halves = (...at: number[]): Part[] => [poly(LIT, ...at), poly(FAR, ...mirror(at))];
const reachOf = (p: Part): number => (p.kind === "poly" ? Math.max(...p.at.map((v, i) => (i % 2 ? 0 : Math.hypot(v, p.at[i + 1])))) : Math.hypot(p.at[0], p.at[1]) + p.at[2]);
const thing = (k: number, parts: readonly Part[], tail: readonly [number, number] = [0.92, 4.4], upright = false): Thing => ({ k, parts, tail, upright, reach: k * Math.max(...parts.map(reachOf)) });

/** A haft in two tones with three wraps, from `x0` to `x1`. */
function haft(x0: number, x1: number, w: number): Part[] {
  const out = [box(SECOND, x0, -w / 2, x1 - x0, w / 2), box(GRIP, x0, 0, x1 - x0, w / 2)];
  for (let i = 0; i < 3; i++) {
    const x = x0 + 0.12 + 0.17 * i;
    out.push(poly(GROUND, x, -w / 2, x + 0.06, -w / 2, x + 0.12, w / 2, x + 0.06, w / 2));
  }
  return out;
}

function hammer(f: Form): Part[] {
  const w = 0.44;
  const h = 0.72;
  const b = 0.16;
  const out = haft(-1.35, -w + 0.06, 0.2 + 0.02 * f);
  if (f > 1) out.push(...halves(-0.55 * w, -h + 0.02, 0, -h - 0.24, 0.55 * w, -h + 0.02));
  if (f > 2) out.push(...halves(w - 0.04, 0, w - 0.04, -0.24, w + 0.5, 0));
  out.push(...halves(w, 0, w, -h + b, w - b, -h, -w + b, -h, -w, -h + b, -w, 0));
  out.push(box(SECOND, -w, -h + b + 0.1, 2 * w, 0.12), box(SECOND, -w, h - b - 0.22, 2 * w, 0.12), poly(DARK, 0, -0.17, 0.13, 0, 0, 0.17, -0.13, 0));
  return out;
}

/** The same head as in the hand (houseWeapons.ts): a barrel in the two sides' tones with a band near each end. */
function mallet(f: Form): Part[] {
  const w = 0.42;
  const h = 0.74;
  const face = f > 1 ? [-0.16, -h - 0.08, 0, -h - 0.32, 0.16, -h - 0.08] : [0, -h - 0.1];
  const back = f > 2 ? [w, -0.22, w + 0.46, 0] : [w, 0];
  return [...haft(-1.35, -w + 0.06, 0.2 + 0.02 * f), ...halves(-w, 0, -w, -h, ...face, w, -h, ...back), box(SECOND, -w, -h + 0.08, 2 * w, 0.26), box(GRIP, -w, h - 0.34, 2 * w, 0.26)];
}

function pan(f: Form): Part[] {
  const w = f > 2 ? 0.3 : 0.2;
  const out = [box(SECOND, -1.5, -w / 2, 0.98, w)];
  for (let i = 0; i < 5; i++) {
    const x = -1.4 + 0.15 * i;
    out.push(poly(GROUND, x, -w / 2, x + 0.05, -w / 2, x + 0.09, w / 2, x + 0.04, w / 2));
  }
  out.push(disc(DARK, 0, 0, f > 1 ? 0.76 : 0.64), disc(FAR, 0, 0, 0.5), half(LIT, 0, 0, 0.5));
  return out;
}

/** The shield from the front; its spikes stand round the rim. */
function shield(f: Form): Part[] {
  const out: Part[] = [];
  for (let i = 0; f > 1 && i < 4; i++) {
    const a = (i * TWO_PI) / 4;
    const tip = f > 2 ? 1.4 : 1.24;
    out.push(poly(BONE, Math.cos(a - 0.24), Math.sin(a - 0.24), Math.cos(a) * tip, Math.sin(a) * tip, Math.cos(a + 0.24), Math.sin(a + 0.24)));
  }
  out.push(disc(BONE, 0, 0, 1.06), disc(SECOND, 0, 0, 0.75), disc(BONE, 0, 0, 0.35));
  return out;
}

/** The head of a chain: a point, longer at form 2, with hooks at form 3. */
function spear(f: Form): Part[] {
  const tip = f > 1 ? 2.05 : 1.7;
  const out = [box(SECOND, -1.15, -0.24, 0.55, 0.48)];
  if (f > 2) out.push(...halves(0.3, -0.62, -0.75, -1.35, -0.4, -0.3));
  out.push(...halves(tip, 0, 0, -0.8, -0.7, 0));
  return out;
}

/** A curved blade: a sickle's, longer at form 2, with a second edge at form 3. */
function sickle(f: Form): Part[] {
  const tip = f > 1 ? 2.05 : 1.7;
  const out = [box(SECOND, -1.3, -0.42, 0.45, 0.9)];
  if (f > 2) out.push(poly(FAR, -0.7, 0.3, 0.3, 0.32, 1.05, 0.9, 0.05, 0.86));
  out.push(poly(LIT, -0.9, -0.4, -0.2, -0.82, 0.45, -0.92, 1.1, -0.62, tip, 0.1, 1, -0.24, 0.4, -0.3, -0.25, -0.05, -0.9, 0.5));
  return out;
}

function dagger(f: Form): Part[] {
  const tip = f > 1 ? 1.02 : 0.74;
  const edge = f > 2 ? [tip, 0, 0.55, -0.13, 0.22, -0.16, 0.02, -0.38, -0.12, -0.17, -0.12, 0] : [tip, 0, tip - 0.24, -0.12, -0.12, -0.17, -0.12, 0];
  return [box(SECOND, -0.5, -0.075, 0.4, 0.15), ...halves(...edge), poly(SECOND, -0.2, -0.28, -0.06, -0.22, -0.06, 0.22, -0.2, 0.28), disc(SECOND, -0.54, 0, 0.1)];
}

/** A throwing star: four points, longer at form 2, four short ones between them at form 3. */
function star(f: Form): Part[] {
  const R = f > 1 ? 0.66 : 0.5;
  const p = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r];
  const out: Part[] = [];
  for (let i = 0; f > 2 && i < 4; i++) {
    const a = (i * TWO_PI) / 4 + 0.9;
    out.push(poly(DARK, ...p(a - 0.6, 0.16), ...p(a, 0.42), ...p(a + 0.6, 0.16)));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * TWO_PI) / 4;
    out.push(poly(BONE, 0, 0, ...p(a - 0.42, 0.21), ...p(a + 0.1, R)), poly(SIDE, 0, 0, ...p(a + 0.1, R), ...p(a + 0.55, 0.21)));
  }
  out.push(disc(GROUND, 0, 0, 0.09));
  return out;
}

/** A card: its corners drawn out at form 2, a second card behind it at form 3. */
function card(f: Form): Part[] {
  const w = 0.29;
  const h = 0.42;
  const out: Part[] = [];
  if (f > 2) out.push(poly(MAIN, -w - 0.13, -h + 0.1, w - 0.1, -h - 0.16, w + 0.16, h - 0.08, -w + 0.1, h + 0.17));
  out.push(f > 1 ? poly(BONE, -w, -h, 0, -h - 0.14, w, -h, w, h, 0, h + 0.14, -w, h) : box(BONE, -w, -h, 2 * w, 2 * h));
  out.push(poly(SECOND, 0, -0.24, 0.16, 0, 0, 0.24, -0.16, 0));
  return out;
}

function wing(f: Form): Part[] {
  const s = 0.38;
  const at = f > 2 ? [1.1, 0, 0.1, -0.4, 0.2, -1.05, -0.16, -0.72, -0.8, -1.9, -0.3, -0.3, -0.6, 0] : f > 1 ? [1.25, 0, 0.1, -0.4, -0.8, -1.9, -0.3, -0.3, -0.6, 0] : [1.1, 0, 0.1, -0.4, -0.5, -1.5, -0.25, -0.3, -0.6, 0];
  return halves(...at.map((v) => v * s));
}

/** An arrow or a heavier bolt with its shaft `w` wide. */
function arrow(f: Form, w: number, head: number): Part[] {
  const tip = f > 1 ? 1 : 0.8;
  const out = [box(BONE, -1, -w, 1.6, 2 * w), poly(SECOND, -1.05, 0, -1.2, -0.2, -0.85, -0.2, -0.65, 0, -0.85, 0.2, -1.2, 0.2)];
  if (f > 2) out.push(...halves(0.32, 0, -0.02, -head, 0.06, 0));
  out.push(...halves(tip, 0, 0.36, -head, 0.44, 0));
  return out;
}

/** A shard of ice; a second one along its side at form 3. */
function shard(f: Form, long: number): Part[] {
  const tip = f > 1 ? long + 0.5 : long;
  const out: Part[] = [];
  if (f > 2) out.push(poly(MAIN, 0.7, -1.35, -0.55, -0.75, -1.2, -1, -0.35, -1.4), poly(MAIN, 0.7, 1.35, -0.55, 0.75, -1.2, 1, -0.35, 1.4));
  out.push(...halves(tip, 0, 0, -0.8, -1.1, 0));
  return out;
}

/** A round: pointed ahead, flat behind; the longer point at form 2, a band in the second colour at form 3. */
function slug(f: Form, long: number, body: number, core: number): Part[] {
  const tip = f > 1 ? 2.2 : 1.7;
  const out = [poly(body, tip, 0, 0.5, -1, -long, -1, -long, 1, 0.5, 1)];
  if (f > 2) out.push(box(SECOND, -long - 0.45, -1, 0.7, 2));
  if (core !== body) out.push(box(core, -long + 0.6, -0.35, long + 0.2, 0.7));
  return out;
}

function rocket(f: Form): Part[] {
  const tip = f > 1 ? 2.7 : 2.2;
  const fin = f > 2 ? 1.75 : 1.3;
  return [poly(SECOND, -0.6, -0.6, -1.7, -fin, -2.1, -fin, -1.8, 0, -2.1, fin, -1.7, fin, -0.6, 0.6), ...halves(1, 0, 1, -0.75, -1.8, -0.75, -1.8, 0), poly(MAIN, tip, 0, 1.55, -0.6, 1, -0.75, 1, 0.75, 1.55, 0.6)];
}

/** A shot of energy: a disc in the owner's colour with a bone core towards the front; a ring cut into it at form 2, two at form 3. */
function energy(f: Form): Part[] {
  const out = [disc(MAIN, 0, 0, 1.05)];
  if (f > 1) out.push(ring(GROUND, 0.9, 0.78));
  if (f > 2) out.push(ring(GROUND, 0.68, 0.56));
  out.push(disc(BONE, 0.21 - 0.07 * f, 0, 0.6 - 0.07 * f));
  return out;
}

/** Fire: the disc drawn out behind into three tongues, longer at form 2, five at form 3. */
function flame(f: Form): Part[] {
  const back = f > 1 ? -2.3 : -1.9;
  const side = f > 1 ? -1.8 : -1.5;
  const at = f > 2 ? [0.3, -1, -0.7, -1.05, -1.35, -1.05, -1.05, -0.75, side - 0.2, -0.6, -1.2, -0.3, back, 0] : [0.3, -1, -0.7, -1.05, side, -1.05, -1.1, -0.5, back, 0];
  const out = [poly(MAIN, ...at), poly(MAIN, ...mirror(at)), disc(MAIN, 0, 0, 1.05)];
  if (f > 2) out.push(poly(AMBER, 0.2, -0.75, -1.35, 0, 0.2, 0.75));
  out.push(disc(AMBER, 0.2, 0, 0.72), disc(BONE, 0.38, 0, 0.36));
  return out;
}

/** A hoop: a portal, a bubble, a loop of rope. A second ring at form 2, teeth inwards at form 3. */
function hoop(f: Form, tone: number, inside: number): Part[] {
  const out: Part[] = [];
  const studs: Part[] = [];
  for (let i = 0; f > 2 && i < 4; i++) {
    const a = ((i + 0.5) * TWO_PI) / 4;
    studs.push(poly(tone, 0.9 * Math.cos(a - 0.3), 0.9 * Math.sin(a - 0.3), 0.4 * Math.cos(a), 0.4 * Math.sin(a), 0.9 * Math.cos(a + 0.3), 0.9 * Math.sin(a + 0.3)));
  }
  if (inside >= 0) out.push(disc(inside, 0, 0, 0.95));
  out.push(ring(tone, 1.05, 0.8), ...studs);
  if (f > 1) out.push(ring(BONE, 0.62, 0.5));
  else out.push(poly(BONE, 0.2, -0.64, 0.5, -0.46, 0.62, -0.2, 0.42, -0.32));
  return out;
}

/** A web: three threads across and the strands between them; a second row of strands at form 2, a third at form 3. */
function web(f: Form): Part[] {
  const out: Part[] = [];
  const c = (i: number, r: number) => r * Math.cos((i * TWO_PI) / 6);
  const s = (i: number, r: number) => r * Math.sin((i * TWO_PI) / 6);
  for (let i = 0; i < 3; i++) out.push(poly(BONE, c(i, 1.3) - s(i, 0.08), s(i, 1.3) + c(i, 0.08), -c(i, 1.3) - s(i, 0.08), -s(i, 1.3) + c(i, 0.08), -c(i, 1.3) + s(i, 0.08), -s(i, 1.3) - c(i, 0.08), c(i, 1.3) + s(i, 0.08), s(i, 1.3) - c(i, 0.08)));
  for (let k = 0; k < f; k++) {
    const r = [1.06, 0.72, 0.42][k];
    for (let i = 0; i < 6; i++) out.push(poly(BONE, c(i, r), s(i, r), c(i + 0.5, 0.78 * r), s(i + 0.5, 0.78 * r), c(i + 1, r), s(i + 1, r), c(i + 1, r - 0.17), s(i + 1, r - 0.17), c(i + 0.5, 0.78 * r - 0.14), s(i + 0.5, 0.78 * r - 0.14), c(i, r - 0.17), s(i, r - 0.17)));
  }
  return out;
}

/** The fuse of a bomb from (`x`, `y`), longer with every form, with its tip in amber. */
function fuse(f: Form, x: number, y: number): Part[] {
  const l = 0.07 + 0.09 * f;
  return [poly(BONE, x - 0.03, y, x + 0.02, y - l, x + 0.12, y - l - 0.08, x + 0.16, y - l - 0.02, x + 0.08, y - l + 0.03, x + 0.04, y), poly(AMBER, x + 0.13, y - l - 0.16, x + 0.25, y - l - 0.05, x + 0.13, y - l + 0.06, x + 0.05, y - l - 0.05)];
}

const grenade = (f: Form): Part[] => [...fuse(f, 0, -0.62), box(SECOND, -0.15, -0.62, 0.3, 0.26), disc(FAR, 0, 0, 0.46), half(LIT, 0, 0, 0.46), box(SECOND, -0.46, -0.06, 0.92, 0.12)];
const dynamite = (f: Form): Part[] => [...fuse(f, 0, -0.5), box(SECOND, -0.33, -0.5, 0.21, 1), box(SECOND, -0.105, -0.5, 0.21, 1), box(SECOND, 0.12, -0.5, 0.21, 1), box(BONE, -0.36, -0.26, 0.72, 0.12), box(BONE, -0.36, 0.14, 0.72, 0.12)];
const flask = (f: Form): Part[] => [
  box(BONE, -0.12, -0.56, 0.24, 0.4),
  box(SECOND, -0.17, -0.56 - 0.06 * f, 0.34, 0.06 + 0.06 * f),
  ...(f > 2 ? [box(SECOND, -0.2, -0.24, 0.4, 0.09)] : []),
  poly(BONE, -0.12, -0.2, 0.12, -0.2, 0.48, 0.38, 0.4, 0.5, -0.4, 0.5, -0.48, 0.38),
  poly(MAIN, -0.24, 0.08, 0.24, 0.08, 0.39, 0.34, 0.33, 0.42, -0.33, 0.42, -0.39, 0.34),
];
const balloon = (f: Form): Part[] => [poly(DARK, -1.05, 0, -1.5, -0.32, -1.5, 0.32), ...(f > 2 ? [ring(SECOND, 0.98, 0.88)] : []), disc(MAIN, 0, 0, 1.05), disc(BONE, 0.35, -0.42, 0.2), ...(f > 1 ? [ring(SECOND, 0.8, 0.66)] : [])];
const page = (f: Form): Part[] => [
  ...(f > 2 ? [poly(MAIN, -0.95, -1.1, 0.5, -1.35, 0.95, 1, -0.5, 1.3)] : []),
  poly(BONE, -0.8, -1.05, 0.8, -0.85, 0.8, 1.05, -0.8, 0.85),
  box(SECOND, -0.8, -0.86, 0.22, 1.7),
  ...[-0.4, 0, 0.4].map((y) => box(DARK, -0.4, y - 0.07, 0.95, 0.14)),
  ...(f > 1 ? [poly(SECOND, 0.3, -0.4, 0.6, 0, 0.3, 0.4, 0, 0)] : []),
];
const boot = (f: Form): Part[] => [
  ...(f > 2 ? [poly(BONE, -0.95, 0.2, -1.6, 0.05, -0.95, 0.6)] : []),
  poly(SECOND, -1, -0.62, 0.35, -0.62, 0.55, 0, 1.35, 0.1, 1.35, 0.6, -1, 0.6),
  poly(BONE, -1, 0.6, f > 1 ? 1.75 : 1.35, 0.6, 1.35, 0.85, -1, 0.85),
];
const air = (f: Form): Part[] => [
  poly(MAIN, -0.5, -1.3, 0.5, -1, 1.15, -0.4, f > 1 ? 1.65 : 1.35, 0, 1.15, 0.4, 0.5, 1, -0.5, 1.3, 0.25, 0.55, 0.45, 0, 0.25, -0.55),
  poly(BONE, -0.8, -0.75, -0.05, -0.5, 0.25, 0, -0.05, 0.5, -0.8, 0.75, -0.35, 0),
  ...(f > 2 ? [poly(MAIN, -1.6, -0.5, -0.95, -0.3, -0.75, 0, -0.95, 0.3, -1.6, 0.5, -1.25, 0)] : []),
];
const saber = (f: Form): Part[] => [
  box(FAR, -1.9, -0.2, 0.85, 0.4),
  ...(f > 1 ? [poly(LIT, -1.1, -0.2, -0.6, -0.62 - 0.14 * f, -0.8, -0.2), poly(FAR, -1.1, 0.2, -0.6, 0.62 + 0.14 * f, -0.8, 0.2)] : []),
  poly(SECOND, -1, -0.27, 1.75, -0.27, 2, 0, 1.75, 0.27, -1, 0.27),
  box(BONE, -1, f > 2 ? -0.13 : -0.08, 2.75, f > 2 ? 0.26 : 0.16),
];
const boulder = (f: Form): Part[] => [poly(LIT, 1.12, 0, 0.8, -0.75, 0.15, -1.1, -0.65, -0.9, -1.12, -0.25, -1.1, 0), poly(FAR, 1.12, 0, 0.95, 0.6, 0.3, 1.08, -0.55, 0.98, -1.1, 0), poly(DARK, -0.4, -0.5, 0.05, -0.3, 0.1, 0.15, 0.4, 0.5, 0, 0.3, -0.1, -0.15), ...(f > 1 ? [poly(DARK, 0.45, -0.45, 0.75, -0.1, 0.55, 0.05)] : []), ...(f > 2 ? [poly(DARK, -0.8, 0.1, -0.35, 0.45, -0.5, 0.65)] : [])];
const cannonball = (f: Form): Part[] => [disc(FAR, 0, 0, 1.1), half(LIT, 0, 0, 1.1), box(SECOND, -1.1, -0.14, 2.2, 0.28), ...(f > 1 ? [disc(SECOND, 0, 0, 0.4)] : []), ...(f > 2 ? [ring(BONE, 0.7, 0.56)] : [])];
const car = (f: Form): Part[] => [
  poly(MAIN, -1.6, 0.4, -1.6, -0.15, -1.05, -0.25, -0.65, -0.8, 0.45, -0.8, 0.85, -0.25, 1.6, -0.05, 1.6, 0.4),
  poly(GROUND, -0.78, -0.27, -0.5, -0.63, 0.32, -0.63, 0.56, -0.27),
  box(SECOND, -1.6, 0.05, 3.2, 0.12),
  ...(f > 1 ? [box(BONE, 1.35, 0.2, 0.42, 0.22)] : []),
  ...(f > 2 ? [box(BONE, -1.8, 0.2, 0.42, 0.22)] : []),
  disc(BONE, -0.9, 0.42, 0.36),
  disc(GROUND, -0.9, 0.42, 0.15),
  disc(BONE, 0.9, 0.42, 0.36),
  disc(GROUND, 0.9, 0.42, 0.15),
];
const block = (f: Form): Part[] => [box(BONE, -1, -1, 2, 2), box(GROUND, -1, -0.4, 2, 0.1), box(GROUND, -1, 0.3, 2, 0.1), box(GROUND, -0.05, -1, 0.1, 0.62), box(GROUND, 0.45, -0.3, 0.1, 0.6), box(GROUND, -0.55, -0.3, 0.1, 0.6), box(GROUND, -0.05, 0.4, 0.1, 0.6), ...(f > 1 ? [box(SECOND, -1, -1.2, 2, 0.24)] : []), ...(f > 2 ? [box(SECOND, -1, 0.96, 2, 0.24)] : [])];
const lash = (f: Form): Part[] => [poly(SECOND, -1.6, -0.2, -0.3, -0.35, -0.3, 0.35, -1.6, 0.2), ...halves(f > 1 ? 1.9 : 1.5, 0, 0, -0.75, -0.5, 0), ...(f > 2 ? [poly(SECOND, -1.1, -0.2, -1.3, -0.8, -0.7, -0.25), poly(SECOND, -1.1, 0.2, -1.3, 0.8, -0.7, 0.25)] : [])];
/** A summoned body where a painter asks for one as a shape: the disc and its band, at any form (it is no weapon). */
const BODY = thing(1, [disc(MAIN, 0, 0, 1), box(SECOND, -0.92, 0.32, 1.84, 0.2)], [0, 0]);

/** What a thrown thing's hit radius is, in radii of the ball at form 1: its own size over this is the scale of its drawing. */
const CARD_R = 0.22 / 0.95;
const HAMMER_R = 0.495;
const BOMB_R = 0.3;
const SPIN_TAIL = [0.55, 5] as const;
const HEAD_TAIL = [0.8, 4.6] as const;
const ROUND_TAIL = [0.8, 7] as const;
const NO_TAIL = [0, 0] as const;

const DRAWN: Record<FlShape, (f: Form) => Thing> = {
  // the thrown weapons
  hammer: (f) => thing(1 / HAMMER_R, hammer(f), HEAD_TAIL),
  mallet: (f) => thing(1 / HAMMER_R, mallet(f), HEAD_TAIL),
  pan: (f) => thing(1 / HAMMER_R, pan(f), HEAD_TAIL),
  shield: (f) => thing(1, shield(f), [0.8, 3.4]),
  spear: (f) => thing(1.5, spear(f), NO_TAIL),
  blades: (f) => thing(1.1, sickle(f), NO_TAIL),
  // what orbits its owner
  dagger: (f) => thing(1 / CARD_R, dagger(f), SPIN_TAIL),
  card: (f) => thing(1 / CARD_R, card(f), SPIN_TAIL),
  shuriken: (f) => thing(1 / CARD_R, star(f), SPIN_TAIL),
  batarang: (f) => thing(1 / CARD_R, wing(f), SPIN_TAIL),
  saber: (f) => thing(1, saber(f), SPIN_TAIL),
  // rounds
  arrow: (f) => thing(1 / 0.16, arrow(f, 0.045, 0.2), NO_TAIL),
  spearbolt: (f) => thing(1 / 0.14, arrow(f, 0.07, 0.26), NO_TAIL),
  bullet: (f) => thing(1.1, slug(f, 1.6, BONE, BONE), ROUND_TAIL),
  pellet: (f) => thing(1.1, slug(f, 0.9, BONE, BONE), [0.8, 5]),
  bolt: (f) => thing(1.1, slug(f, 1.6, MAIN, BONE), ROUND_TAIL),
  rocket: (f) => thing(1, rocket(f), [0.6, 5.5]),
  ice: (f) => thing(1, shard(f, 1.9), [0.7, 4]),
  icespear: (f) => thing(1, shard(f, 2.6), [0.7, 4]),
  web: (f) => thing(1, web(f), [0.5, 4]),
  page: (f) => thing(1, page(f), SPIN_TAIL),
  // energy and fire
  repulsor: (f) => thing(1, energy(f)),
  plasma: (f) => thing(1, energy(f)),
  charge: (f) => thing(1, energy(f)),
  ki: (f) => thing(1, energy(f)),
  hadouken: (f) => thing(1, energy(f)),
  orb: (f) => thing(1, energy(f)),
  megaorb: (f) => thing(1, energy(f)),
  aura: (f) => thing(1, energy(f)),
  fireball: (f) => thing(1, flame(f)),
  flamewave: (f) => thing(1, flame(f)),
  flames: (f) => thing(1, flame(f)),
  air: (f) => thing(1, air(f), NO_TAIL),
  windwall: (f) => thing(1, air(f), NO_TAIL),
  // hoops
  portal: (f) => thing(1, hoop(f, MAIN, DARK)),
  bubble: (f) => thing(1, hoop(f, BONE, -1), NO_TAIL),
  lasso: (f) => thing(1, hoop(f, SECOND, -1), NO_TAIL),
  jaws: (f) => thing(1, hoop(f, BONE, DARK), NO_TAIL),
  // things
  grenade: (f) => thing(1 / BOMB_R, grenade(f), NO_TAIL),
  dynamite: (f) => thing(1 / BOMB_R, dynamite(f), NO_TAIL),
  flask: (f) => thing(1 / BOMB_R, flask(f), NO_TAIL),
  balloon: (f) => thing(1, balloon(f), [0.5, 3]),
  boulder: (f) => thing(1, boulder(f), [0.8, 3]),
  cannonball: (f) => thing(1, cannonball(f), [0.8, 4]),
  car: (f) => thing(1, car(f), [0.5, 3], true),
  brickwall: (f) => thing(1, block(f), NO_TAIL),
  kicks: (f) => thing(1, boot(f), [0.6, 3], true),
  lash: (f) => thing(1, lash(f), NO_TAIL),
  // the summoned
  wolf: () => BODY,
  wight: () => BODY,
  clone: () => BODY,
  shark: () => BODY,
  hyena: () => BODY,
  jellyfish: () => BODY,
  ghost: () => BODY,
  horse: () => BODY,
};

/** Every shape at its three forms, worked out once. */
const THINGS = new Map<FlShape, readonly Thing[]>((Object.keys(DRAWN) as FlShape[]).map((s) => [s, ([1, 2, 3] as const).map((f) => DRAWN[s](f))]));
/** `shape` at `form`; a shape without a drawing is the shot of energy. */
export const thingOf = (shape: FlShape, form: number): Thing => (THINGS.get(shape) ?? THINGS.get("orb")!)[Math.max(0, Math.min(2, form - 1))];
