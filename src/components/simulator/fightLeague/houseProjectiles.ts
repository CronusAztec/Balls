/*
 * --- heavy-rules --- What flies, burns, stands and walks in the arena in the house look (the theme "plate"): the shots, the beams,
 * the fire rings, the strikes, the walls, the summoned and the decoys. Drawn in place of projectiles.ts while `fr.house` is on,
 * under either rules.
 *
 * Owner: lane `hits`. Every object is the look's own (`drawShape()`); today's painter is asked for nothing any more, and the
 * constructor's first argument goes with the renderer's next change.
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
 * The objects are the lists of flat parts below (`DRAWN`), one per shape and form, in the shot's own size: `fr.shot()` draws a card
 * in orbit, `drawShots()` the same card in the air. Size comes from the radius alone, a form only adds to the outline; a round thing (a
 * shot of energy, fire, a hoop) stays in its hit radius at every form, so a miss looks like a miss.
 */
import { CLIP, clipMix } from "@/lib/clipLook";
import { FL_MAX_SLOTS, FL_VIA_BURN, PK_BOMB, PK_HAMMER, PK_SHIELD, flBombHeight, type FightLeagueView, type FlFighter, type FlMinion, type FlProjectile, type FlWall } from "@/lib/physics/modes/fightLeague";
import type { FlShape } from "@/lib/physics/modes/fightLeagueRoster";
import type { FlFrame } from "./frame";
import { FULL_BEAM, HOUSE_CAST_MS, THIN_LINE, decided, designPx, fullShape, lastBlow, lastStroke } from "./houseFx";
import type { HouseBodies } from "./houseBodies";
import { shapeOf, type FlProjectilesPainter } from "./projectiles";
import { TWO_PI } from "./sprites";
import { spinsShape } from "./weapons";

// --- heavy-rules --- the objects: flat parts in a few tones, one list for the thing in the air, in orbit and in the hand

/**
 * The tones. The light is fixed over the arena, so an object's upper half is bone and its lower half the owner's colour, and the two
 * swap when it turns over (`LIT` and `FAR`).
 */
const LIT = 0;
const FAR = 1;
const BONE = 2;
const MAIN = 3;
const SECOND = 4;
const DARK = 5;
const GRIP = 6;
const GROUND = 7;
const AMBER = 8;
const TAIL = 9;
/** The far side's colour on a thing that has no upper side (a star). */
const SIDE = 10;
const TONES = 11;

/** One flat part: a polygon, a disc, the upper half of one, or a ring; in the object's own units, +x the way it flies. */
interface Part {
  tone: number;
  kind: "poly" | "disc" | "half" | "ring";
  /** A polygon's x, y …; a disc's and a half's x, y, radius; a ring's x, y, outer and inner radius. */
  at: readonly number[];
}

/** A thing at one form. Its parts are drawn in units of the shot's hit radius times `k`. */
interface Thing {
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

function mallet(f: Form): Part[] {
  const w = 0.42;
  const h = 0.74;
  const out = haft(-1.35, -w + 0.05, 0.2);
  if (f > 1) out.push(poly(SECOND, -0.5 * w, -h - 0.06, 0, -h - 0.3, 0.5 * w, -h - 0.06), poly(GRIP, -0.5 * w, h + 0.06, 0, h + 0.3, 0.5 * w, h + 0.06));
  if (f > 2) out.push(...halves(w - 0.02, 0, w - 0.02, -0.22, w + 0.46, 0));
  out.push(poly(SECOND, -w, 0, -w, -h, -0.5 * w, -h - 0.07, 0.5 * w, -h - 0.07, w, -h, w, 0), poly(GRIP, -w, 0, -w, h, -0.5 * w, h + 0.07, 0.5 * w, h + 0.07, w, h, w, 0));
  out.push(box(BONE, -w, -h + 0.14, 2 * w, 0.15), box(BONE, -w, h - 0.29, 2 * w, 0.15));
  return out;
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
const thingOf = (shape: FlShape, form: number): Thing => (THINGS.get(shape) ?? THINGS.get("orb")!)[Math.max(0, Math.min(2, form - 1))];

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

  constructor(
    old: FlProjectilesPainter,
    /** The look's bodies: `drawBody()` draws a summoned one. */
    private readonly bodies: HouseBodies,
  ) {
    void old;
  }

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
  if (b) bar(ctx, b.x0, b.y0, b.x1, b.y1, Math.max(b.ability ? 14 * px : 9 * px, b.width) * left, fr.inks[b.owner].main);
  const by = view.fighters[last.by];
  if (by?.alive && view.fighters[last.slot]?.lastVia === FL_VIA_BURN && last.t < by.fireRingUntil) drawRingOfFire(ctx, shots, fr, by, left);
  ctx.globalAlpha = alpha;
}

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
    const main = b.ability && full !== FULL_BEAM + i ? null : fr.inks[b.owner].main;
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
