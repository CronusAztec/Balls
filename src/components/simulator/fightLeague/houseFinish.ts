/*
 * --- heavy-rules --- The first and the last two seconds of a fight in the house look (the theme "plate"): the view that settles and
 * the raised weapons of the opening; the cut across the last blow, the loser's halves, the close-up on the winner and its last
 * swing; between two fights of a show the arena that clears. While `fr.house` is on, under either rules.
 *
 * Owner: lane `frame` (the head's words are its too, in the renderer, not here; when the verdict comes is `flHouseVerdictIn()`).
 *
 * What it gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts). A method leaves the context as it found it;
 * - the opening's clock `fr.openMs` (0 at the first frame of a match) and the finish's: `fr.endMs` (−1 before the verdict; frame.ts)
 *   for everybody, and here `lastMs`, which the renderer sets before `pose()`: ms since the last blow, real time through its stop
 *   where the camera ran one, else the simulation's. The two are one under the heavy rules; the classic verdict may wait
 *   FL_KO_GRACE_MS for a shot in the air, and the loser does not stand whole that long. No other clock and no random number, so the
 *   finish plays when no stop runs, and when the simulation stands still in one;
 * - `fr.still` (reduced motion): no opening zoom, no close-up, no swing; the cut a still shape, then the halves apart;
 * - the end: `view.matchOver`, `view.finished` (false between two matches of a show), `view.winnerTeam` (−1 a draw), `view.byTime`;
 *   a fighter that fell earlier in a fight of more than two goes the same way on the simulation's time since `f.koMs`.
 *
 * What it writes, in `pose()` alone, for the other painters: the view's zoom `fr.zoomK`, `fr.zoomX`, `fr.zoomY` (the frame and the
 * bars do not follow it), the weapons' angles `fr.pose[slot]` (NaN: the rules'), a fighter's way to grey `fr.grey[slot]` (0–1) and,
 * once a match is decided, where the standing are drawn (`fr.dx[slot]`, `fr.dy[slot]`).
 *
 * What it keeps: the line every fallen fighter was cut along, from the first frame that showed it down (its foe flies on).
 */
import { FL_MAX_SLOTS } from "@/lib/physics/modes/fightLeagueFx";
import { FL2_STEPS } from "@/lib/physics/modes/fightLeagueRules2";
import { flWinnerShownMs, type FightLeagueView, type FlField, type FlFighter } from "@/lib/physics/modes/fightLeague";
import { CLIP, clipMix } from "@/lib/clipLook";
import type { FlFrame } from "./frame";
import { flHouseWinner } from "./house";
import type { HouseBodies } from "./houseBodies";
import type { FlHouseInk } from "./houseColour";
import { houseAside, houseTurned } from "./houseWeapons";

/**
 * The first moments of a fight. The view starts `zoom` nearer, less where a body or a weapon would stand out over the wall (`flHouseOpeningMost()`), and settles in `zoomMs`, about the arena's middle. Every weapon is drawn
 * raised (radians: `left` for the fighters in the left half, `right` for the others), leans in from there where the wall is near (`flHouseOpeningLean()`), pulls back by `back` over `backMs`, then comes down to the rules' angle
 * in `downMs` more. Paint alone: the balls are launched at FL2_LAUNCH_MS and the hit tests read the weapon's own angle throughout.
 */
export const FL_HOUSE_OPENING = { zoom: 0.2, zoomMs: 500, left: -1.35, right: -1.79, back: 0.3, backMs: 420, downMs: 240 } as const;

const TWO_PI = 2 * Math.PI;
const share = (t: number) => (t > 0 ? (t < 1 ? t : 1) : 0);
/** Fast, then settling (0–1). */
const settle = (t: number) => 1 - (1 - share(t)) ** 3;

/** How near the view is `openMs` into a match (1: as it stays). */
export function flHouseOpeningZoom(openMs: number): number {
  return openMs >= 0 ? 1 + FL_HOUSE_OPENING.zoom * (1 - settle(openMs / FL_HOUSE_OPENING.zoomMs)) : 1;
}

/** What a body takes up from its middle (radii): its disc with the ground's ring, the corners of the crests (to the sides and up; those of the widest and of the tallest). */
const DISC = 1.07;
const CREST = [1.31, -1.07, 1.02, -1.72] as const;
/** The part of the arena's half side a body and a weapon may reach to in the first frame. */
const OPEN_ROOM = 0.985;

/** How far a raised weapon may lean in from its place (radians: past level), and in what steps it is tried. */
const LEAN_MOST = 1.9;
const LEAN_STEP = 0.1;
/** Two hands' angles from their aim, as they are drawn at rest, and half of a hand's breadth (radii). */
const HANDS = 0.62;
const HAND = 0.5;
/** What a weapon as it is first drawn is longer or shorter than what `weaponExtent()` keeps for it (radii; the others: `RAISED_ELSE`), and half the breadth of a point and of a bow. */
const RAISED: Partial<Record<FlFighter["weapons"][number]["spec"]["kind"], number>> = { sword: -0.3, tail: -0.3, whip: -0.3, hammer: -0.35, chain: -0.15, gun: 0, shotgun: 0, fists: 0, claws: 0, cards: 0.06, shield: 0, bomb: 0.2, staff: 0.15 };
const RAISED_ELSE = -0.15;
const POINT = 0.25;
const BOW = 1.05;

type OpenField = Pick<FlField, "kind" | "cx" | "cy" | "half">;

/** How far from the arena's middle a point is that lies `dx`, `dy` radii from `f`'s (world px, towards the nearest wall). */
function outAt(f: FlFighter, field: OpenField, dx: number, dy: number): number {
  const x = f.x - field.cx + dx * f.r;
  const y = f.y - field.cy + dy * f.r;
  return field.kind === "circle" ? Math.hypot(x, y) : Math.max(Math.abs(x), Math.abs(y));
}

/** How far from the arena's middle a weapon's end is that points at `a`: `long` from the ball's middle, `half` of its breadth to each side. */
const endAt = (f: FlFighter, field: OpenField, a: number, long: number, half: number) =>
  Math.max(outAt(f, field, long * Math.cos(a) - half * Math.sin(a), long * Math.sin(a) + half * Math.cos(a)), outAt(f, field, long * Math.cos(a) + half * Math.sin(a), long * Math.sin(a) - half * Math.cos(a)));

/** How far from the arena's middle `f`'s weapons reach (world px) with the first one raised to `up`. */
function weaponsOut(f: FlFighter, field: OpenField, up: number, e: FlHouseExtent): number {
  const side = f.x < field.cx ? 1 : -1;
  let out = 0;
  for (const w of f.weapons) {
    const { kind, style, count } = w.spec;
    if (kind === "fists" && style === "contact") continue; // (a ball's own point looks at the foe)
    weaponExtent(f, w, e);
    const a = up + houseAside(f, w) * side;
    const long = e.long + (RAISED[kind] ?? RAISED_ELSE);
    const half = kind === "sword" || kind === "cards" ? POINT : kind === "bow" ? BOW : e.half;
    const hands = kind === "fists" || kind === "claws";
    const ends = kind === "cards" ? Math.max(1, count) : style === "double" ? 2 : 1;
    for (let k = 0; k < ends; k++) {
      const at = a + (k * TWO_PI) / ends;
      if (hands) out = Math.max(out, endAt(f, field, at - HANDS, long, HAND), endAt(f, field, at + HANDS, long, HAND));
      else out = Math.max(out, endAt(f, field, at, long, half));
    }
  }
  return out;
}

/** How near the opening's view may be for `f`'s body with its crest alone: 1.2 at most. */
function bodyMost(f: FlFighter, field: OpenField): number {
  const x = Math.abs(f.x - field.cx);
  const y = f.y - field.cy;
  const round = field.kind === "circle";
  let out = round ? Math.hypot(x, y) + DISC * f.r : Math.max(x, Math.abs(y)) + DISC * f.r;
  if (f.row.look && f.row.look.crest !== "none")
    for (let i = 0; i < CREST.length; i += 2) {
      const cx = x + CREST[i] * f.r;
      const cy = y + CREST[i + 1] * f.r;
      out = Math.max(out, round ? Math.hypot(cx, cy) : Math.max(cx, -cy));
    }
  return Math.min(1 + FL_HOUSE_OPENING.zoom, (OPEN_ROOM * field.half) / out);
}

/**
 * How far each raised weapon leans in from its place (radians, into `lean` by slot): towards the arena's middle, by as little as
 * keeps it inside the walls in the first frame and through the pull back; a ring of blades turns to either side, so that none points at the near wall.
 */
export function flHouseOpeningLean(view: Pick<FightLeagueView, "fighters">, field: OpenField, lean: Float64Array): void {
  const { left, right, back, zoom } = FL_HOUSE_OPENING;
  const e: FlHouseExtent = { long: 0, half: 0, round: false };
  const room = OPEN_ROOM * field.half;
  let near = 1 + zoom;
  for (const f of view.fighters) if (f.alive) near = Math.min(near, bodyMost(f, field));
  near = Math.max(1, near);
  for (const f of view.fighters) {
    if (f.slot >= lean.length) continue;
    lean[f.slot] = 0;
    const first = f.weapons[0];
    if (!f.alive || !first) continue;
    const isLeft = f.x < field.cx;
    const way = isLeft ? 1 : -1;
    const ring = first.spec.kind === "cards";
    const most = ring ? Math.PI / Math.max(1, first.spec.count) : LEAN_MOST;
    let best = Infinity;
    for (let step = 0; best > room && step * LEAN_STEP <= most + 1e-9; step++)
      for (let turn = 1; turn >= (ring && step > 0 ? -1 : 1); turn -= 2) {
        const by = way * turn * step * LEAN_STEP;
        const up = (isLeft ? left : right) + by;
        // (the view has come most of its way back when the weapon has been pulled back)
        const out = Math.max(near * weaponsOut(f, field, up, e), (1 + 0.1 * (near - 1)) * weaponsOut(f, field, up - way * back, e));
        if (out < best - 1e-6) {
          best = out;
          lean[f.slot] = by;
        }
      }
  }
}

/** How near the opening's view may be: as near as every standing body with its crest, and every weapon raised as it leans (`lean`), is still whole inside the arena, 1.2 at most and 1 at least. */
export function flHouseOpeningMost(view: Pick<FightLeagueView, "fighters">, field: OpenField, lean: Float64Array): number {
  const { left, right, zoom } = FL_HOUSE_OPENING;
  const e: FlHouseExtent = { long: 0, half: 0, round: false };
  let most = 1 + zoom;
  for (const f of view.fighters)
    if (f.alive) most = Math.min(most, bodyMost(f, field), (OPEN_ROOM * field.half) / Math.max(1e-9, weaponsOut(f, field, (f.x < field.cx ? left : right) + (lean[f.slot] ?? 0), e)));
  return Math.max(1, most);
}

/** The angle a weapon is drawn at `openMs` into a match, whose rules hold it at `angle` (`left`: its fighter stands in the left half; `still`: raised, without the pull back; `lean`: how far in it leans). NaN once it is the rules'. */
export function flHouseOpeningAngle(openMs: number, angle: number, left: boolean, still = false, lean = 0): number {
  const o = FL_HOUSE_OPENING;
  if (!(openMs >= 0) || openMs >= o.backMs + o.downMs) return NaN;
  const up = (left ? o.left : o.right) + lean + (still ? 0 : (left ? -1 : 1) * o.back * settle(openMs / o.backMs));
  let turn = (up - angle) % TWO_PI; // (down the shorter way round)
  if (turn > Math.PI) turn -= TWO_PI;
  else if (turn < -Math.PI) turn += TWO_PI;
  const down = share((openMs - o.backMs) / o.downMs);
  return angle + turn * (1 - down * down * (3 - 2 * down));
}

/* ------------------------------------------------------------------ the finish: its times and its places */

/**
 * The finish, in ms from the last blow. The cut runs out in `cut[0]`, everything holds until `hold`, the cut is gone at `cut[1]`; the
 * halves slide apart until `apart`, turn grey (`grey`) and go into the ground (`gone`), and what else stands or rolls about in the arena
 * goes with the cracks (`things`); the winner's weapon swings through and comes to rest (`swing`) while the view closes on it (`close`,
 * at most `zoom`); the verdict slides up from `verdict` on. `clear`: how long an arena takes to empty before the next match of a show.
 */
export const FL_HOUSE_FINISH = { hold: 200, cut: [60, 420], apart: 820, things: [200, 520], grey: [300, 720], gone: [720, 1100], swing: [260, 1310], close: [420, 1140], zoom: 2.7, verdict: 450, slide: 180, clear: 200 } as const;
/** With reduced motion the cut is one still shape this long; then the halves stand this far apart (of the radius) until they are gone. */
export const FL_HOUSE_STILL = { cut: 400, gap: 0.5 } as const;
/** The cut, in radii of the loser: how far it reaches each way, half its thickness at the middle; its angle to the line between the two; how near it may come to a disc that stands; how far it reaches for a fighter that falls while the fight goes on. */
export const FL_HOUSE_CUT = { reach: 5.6, half: 0.5, turn: (75 * Math.PI) / 180, clear: 0.12, early: 2.4 } as const;

/** Half the cut's thickness (of `half`) at `at` of its reach. */
const taper = (at: number) => 1 - share(at);

/** How far a cut from (`x`, `y`) along `angle` may reach, `reach` at most, before it comes within `clear` of a standing disc (all world px; `half`: half its thickness). */
export function flHouseCutReach(x: number, y: number, angle: number, reach: number, half: number, clear: number, view: Pick<FightLeagueView, "fighters">): number {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let free = reach;
  for (const f of view.fighters) {
    if (!f.alive) continue;
    const along = (f.x - x) * c + (f.y - y) * s;
    const aside = Math.abs((f.y - y) * c - (f.x - x) * s);
    const R = f.r + clear;
    if (along + R <= 0 || along - R >= free || aside - R >= half) continue;
    // (shorter by steps until its whole edge passes the disc)
    for (; free > 0; free -= reach / 28) {
      let meets = false;
      for (let k = 0; k <= 12 && !meets; k++) {
        const a = (k / 12) * free;
        const d = a - along;
        meets = Math.abs(d) < R && aside - Math.sqrt(R * R - d * d) < half * taper(a / free);
      }
      if (!meets) break;
    }
  }
  return Math.max(0, free);
}

/** How far the verdict is in, 0–1, or −1 while it is not due: from FL_HOUSE_FINISH.verdict after a last blow, at once at the clock's end; never before the rules say it (the classic finale). `ms`: since the last blow. */
export function flHouseVerdictIn(fr: Pick<FlFrame, "now" | "still">, view: Pick<FightLeagueView, "finished" | "byTime" | "finishMs" | "finale" | "rules">, ms: number): number {
  const said = fr.now - flWinnerShownMs(view);
  const from = view.byTime || fr.still ? 0 : FL_HOUSE_FINISH.verdict;
  if (!view.finished || !(said >= -1e-6) || !(ms >= from)) return -1;
  return fr.still ? 1 : settle((Math.min(ms - from, said) + 1000 / 60) / FL_HOUSE_FINISH.slide); // (from the later of the two on, begun already in its first frame)
}

/** How far the arena has cleared for the next match of a show, 0–1: its last FL_HOUSE_FINISH.clear ms before that match begins. */
export function flHouseCleared(view: Pick<FightLeagueView, "matchOver" | "finished" | "timeMs" | "show" | "settings" | "rules">): number {
  const { show } = view;
  if (!view.matchOver || view.finished) return 0;
  const card = view.rules === "heavy" ? (show.kind === "series" ? 0 : 1) : view.settings.cardSec; // (whether the finale is the wait's last part: fightLeague.ts `cardMs()`)
  if (show.phase !== "card" && !(show.phase === "finale" && !(card > 0))) return 0;
  return share(1 - (show.phaseUntil - view.timeMs) / FL_HOUSE_FINISH.clear);
}

/** How much is left to see of what stands and rolls about in the arena (decoys, summoned bodies, traps, walls), 1 while the match is on: the winner stands alone at the end. `ms`: since the last blow. */
export function flHouseThings(view: Pick<FightLeagueView, "matchOver">, ms: number): number {
  const [from, to] = FL_HOUSE_FINISH.things;
  return view.matchOver ? 1 - share((ms - from) / (to - from)) : 1;
}

/** What a standing fighter with its weapon raised takes up, in its radii: along the weapon from its middle, half its breadth there, and whether it goes all round. */
export interface FlHouseExtent {
  long: number;
  half: number;
  round: boolean;
}

/** Writes what `f`'s weapon `w` alone takes up into `out`. */
function weaponExtent(f: Pick<FlFighter, "reachK" | "sizeK" | "form">, w: FlFighter["weapons"][number], out: FlHouseExtent): void {
  const grown = FL2_STEPS[Math.max(1, Math.min(3, f.form)) - 1].size;
  const s = w.spec;
  const reach = s.reach * f.reachK;
  const size = s.size * f.sizeK;
  let half = 0.4;
  let l = 1.5 + 1.5 * grown; // (what is held: a staff, a bow, a book)
  switch (s.kind) {
    case "sword":
    case "tail":
      l = 1.3 + reach;
      break;
    case "hammer":
    case "chain":
      l = 1.2 + reach + 1.1 * size;
      half = Math.max(half, 1.1 * size);
      break;
    case "whip":
      l = Math.max(l, 1 + 0.6 * reach);
      break;
    case "gun":
    case "shotgun":
      l = 1.1 + 1.8 * grown;
      break;
    case "fists":
    case "claws":
      l = 1.3 + 1.8 * Math.max(size, 0.4);
      half = 0.75 * l; // (a hand to each side of the aim)
      break;
    case "cards":
      l = reach + 1.2 * size + 0.4;
      break;
    case "shield":
      l = 1.8;
      break;
  }
  out.long = l;
  out.half = half;
  out.round = s.kind === "cards" || s.kind === "shield" || s.style === "double";
}

/** Writes `f`'s extent into `out` (the painter's own object, so that a frame makes none). */
export function flHouseExtent(f: Pick<FlFighter, "weapons" | "reachK" | "sizeK" | "form">, out: FlHouseExtent = { long: 0, half: 0, round: false }): FlHouseExtent {
  let long = 1.35;
  let half = 0.4;
  let round = false;
  for (const w of f.weapons) {
    weaponExtent(f, w, out);
    long = Math.max(long, out.long);
    half = Math.max(half, out.half);
    round ||= out.round;
  }
  out.long = long;
  out.half = half;
  out.round = round;
  return out;
}

/** The half breadth of a body with its crest, in its radii: what no neighbour in a row and no wall may cover. */
export const FL_HOUSE_CORE = 1.4;

/**
 * Where `n` survivors stand side by side in `room`: each one's place from the row's middle into `out` (the painter's own array). `full[i]`
 * is what one takes up to each side with its weapon, `core[i]` its body with the crest. Where all of it does not fit, the weapons go over
 * each other first, then over the walls; the bodies never do. Returns how much smaller the row has to be seen to fit: 1, or less where
 * even the bodies are wider than `room`.
 */
export function flHouseRow(n: number, full: ArrayLike<number>, core: ArrayLike<number>, room: number, out: Float64Array): number {
  const ends = full[0] + full[n - 1];
  const coreEnds = core[0] + core[n - 1];
  let steps = 0;
  let coreSteps = 0;
  for (let i = 1; i < n; i++) {
    steps += full[i - 1] + full[i];
    coreSteps += core[i - 1] + core[i];
  }
  // (of what lies past the bodies: the share kept between two of them, and at the row's two ends)
  const between = steps > coreSteps ? share((room - ends - coreSteps) / (steps - coreSteps)) : 1;
  const outside = ends > coreEnds ? share((room - coreEnds - coreSteps) / (ends - coreEnds)) : 1;
  const at = (i: number, k: number) => core[i] + (full[i] - core[i]) * k;
  let x = 0;
  for (let i = 0; i < n; i++) {
    x += i === 0 ? at(0, outside) : at(i - 1, between) + at(i, between);
    out[i] = x;
  }
  const wide = x + at(n - 1, outside);
  for (let i = 0; i < n; i++) out[i] -= wide / 2;
  return wide > room ? room / wide : 1;
}

/** Where the winner's weapon comes to rest: up to the right; of two or more that stand side by side the left ones' leans left, the right ones' right, and the middle one's stands upright. */
const REST = -Math.PI / 4;
const REST_MIDDLE = -Math.PI / 2;
const REST_LEFT = -1.85;
const REST_RIGHT = -1.2;

/** The way a weapon turns from `from` to rest at `to`: on in the direction it goes (`dir`), at least 0.6 rad, so it is a swing and no twitch. */
export function flHouseSwing(from: number, to: number, dir: number): number {
  const way = dir < 0 ? -1 : 1;
  let turn = (((to - from) * way) % TWO_PI + TWO_PI) % TWO_PI;
  if (turn < 0.6) turn += TWO_PI;
  return way * turn;
}

const GREYS = 12;

/** Every slot's fall as the finish saw it first: the KO's time (NaN: standing), the cut's angle and its two reaches (world px), the striker's slot (−1 none). */
class Falls {
  readonly angle = new Float64Array(FL_MAX_SLOTS);
  readonly ahead = new Float64Array(FL_MAX_SLOTS);
  readonly behind = new Float64Array(FL_MAX_SLOTS);
  readonly by = new Int8Array(FL_MAX_SLOTS).fill(-1);
  private readonly fellT = new Float64Array(FL_MAX_SLOTS).fill(NaN);
  private generation = -1;
  private serial = -1;

  /** Notes how every fighter that has fallen since the last frame is cut: across the line from its striker, or from the foe nearest to it. True where a new match began. */
  note(view: FightLeagueView): boolean {
    const begun = view.generation !== this.generation || view.matchSerial !== this.serial;
    if (begun) {
      this.generation = view.generation;
      this.serial = view.matchSerial;
      this.fellT.fill(NaN);
    }
    for (const f of view.fighters) {
      if (f.slot >= FL_MAX_SLOTS) continue;
      if (f.alive) {
        this.fellT[f.slot] = NaN;
        continue;
      }
      if (this.fellT[f.slot] === f.koMs) continue;
      this.fellT[f.slot] = f.koMs;
      let by: FlFighter | null = f.lastHitBy >= 0 && f.lastHitBy !== f.slot ? (view.fighters[f.lastHitBy] ?? null) : null;
      if (!by || !by.alive || by.team === f.team) {
        by = null;
        for (const g of view.fighters) if (g.alive && g.team !== f.team && (!by || (g.x - f.x) ** 2 + (g.y - f.y) ** 2 < (by.x - f.x) ** 2 + (by.y - f.y) ** 2)) by = g;
      }
      this.by[f.slot] = by ? by.slot : -1;
      const line = by ? Math.atan2(f.y - by.y, f.x - by.x) : 0;
      const { reach, half, turn, clear } = FL_HOUSE_CUT;
      let best = -1;
      // (75° to that line, the other way where a third fighter stands on it, square to it beside a much larger one)
      for (const a of [line + turn, line - turn, line + Math.PI / 2]) {
        const ahead = flHouseCutReach(f.x, f.y, a, reach * f.r, half * f.r, clear * f.r, view);
        const behind = flHouseCutReach(f.x, f.y, a + Math.PI, reach * f.r, half * f.r, clear * f.r, view);
        if (!(ahead + behind > best + 1e-6)) continue;
        best = ahead + behind;
        this.angle[f.slot] = a;
        this.ahead[f.slot] = ahead;
        this.behind[f.slot] = behind;
      }
    }
    return begun;
  }
}

/** The slot the last blow felled, −1 while two sides stand and at a clock's end. */
function lastFallen(view: FightLeagueView, lastMs: number): number {
  let last = -1;
  if (lastMs >= 0 && !view.byTime) for (const f of view.fighters) if (!f.alive && f.slot < FL_MAX_SLOTS && f.koMs === view.lastKoMs) last = f.slot;
  return last;
}

/** Ms since the fall of `f`: with the last blow on its clock, before it on the simulation's; −1 when it stands or has gone into the ground. */
function fallenMs(fr: FlFrame, view: FightLeagueView, f: FlFighter, last: number, lastMs: number): number {
  if (f.alive || f.slot >= FL_MAX_SLOTS) return -1;
  const t = last >= 0 && f.koMs === view.lastKoMs ? lastMs : fr.now - f.koMs;
  return t >= 0 && t < FL_HOUSE_FINISH.gone[1] ? t : -1;
}

export class HouseFinish {
  /** Ms since the last blow of the match in play, −1 while two sides stand (at the head of the file); at a clock's end since the verdict. The renderer sets it before `pose()`. */
  lastMs = -1;
  private readonly falls = new Falls();
  /** How near the opening's view of the match in play may be (`flHouseOpeningMost()`), told once, from the places its fighters start at. */
  private openMost = 1;
  /** How far each slot's raised weapon leans in, told with it (`flHouseOpeningLean()`). */
  private readonly openLean = new Float64Array(FL_MAX_SLOTS);
  private openRun = -1;
  private openMatch = -1;
  private readonly extent: FlHouseExtent = { long: 0, half: 0, round: false };
  /** The survivors of a side from the left, what each takes up to its sides (whole, the body alone) and its place in the row (reused). */
  private readonly row: FlFighter[] = [];
  private readonly rowFull = new Float64Array(FL_MAX_SLOTS);
  private readonly rowCore = new Float64Array(FL_MAX_SLOTS);
  private readonly rowX = new Float64Array(FL_MAX_SLOTS);
  /** A slot's colours on their way to the ground, kept while they do not change. */
  private readonly inks: readonly FlHouseInk[] = Array.from({ length: FL_MAX_SLOTS }, () => ({ main: "", second: "" }));
  private readonly inkStep = new Float64Array(FL_MAX_SLOTS).fill(-1);

  constructor(
    /** The look's bodies: `drawBody()` draws a half. */
    private readonly bodies: HouseBodies,
  ) {}

  /**
   * On every entry of a frame, after `fr.endMs` is known and before anything is drawn – also when only the page's real clock moved
   * on, so it sets its values outright and never adds to them. `fr.pose` is all NaN and `fr.grey` all 0 when it is called; the zoom
   * and `fr.dx`, `fr.dy` hold the fight's own.
   */
  pose(fr: FlFrame, view: FightLeagueView): void {
    const field = view.field;
    if (!field) return;
    if (view.matchOver) {
      this.end(fr, view, field);
      return;
    }
    // the opening
    if (view.generation !== this.openRun || view.matchSerial !== this.openMatch) {
      this.openRun = view.generation;
      this.openMatch = view.matchSerial;
      flHouseOpeningLean(view, field, this.openLean);
      this.openMost = flHouseOpeningMost(view, field, this.openLean);
    }
    const zoom = fr.still ? 1 : 1 + ((this.openMost - 1) / FL_HOUSE_OPENING.zoom) * (flHouseOpeningZoom(fr.openMs) - 1);
    if (zoom > 1) {
      fr.zoomK = zoom;
      fr.zoomX = field.cx;
      fr.zoomY = field.cy;
    }
    for (const f of view.fighters) {
      const w = f.weapons[0];
      if (w && f.alive && f.slot < fr.pose.length) fr.pose[f.slot] = flHouseOpeningAngle(fr.openMs, w.angle, f.x < field.cx, fr.still, this.openLean[f.slot] ?? 0);
    }
  }

  /** After the last blow: the standing hold their place, the losers of a clock turn grey, and at a show's end the view closes on whoever has won. */
  private end(fr: FlFrame, view: FightLeagueView, field: FlField): void {
    const t = this.lastMs;
    // (the classic finale's drift and its push-in are the other looks')
    fr.zoomK = 1;
    fr.zoomX = field.cx;
    fr.zoomY = field.cy;
    let n = 0;
    let r = 0;
    let long = 0;
    let half = 0;
    let round = false;
    let lead: FlFighter | null = null;
    const won = flHouseWinner(view);
    for (const f of view.fighters) {
      if (f.slot >= fr.dx.length || !f.alive) continue;
      fr.dx[f.slot] = f.x;
      fr.dy[f.slot] = f.y;
      if (won < 0) continue;
      if (f.team !== won) {
        fr.grey[f.slot] = fr.still ? 1 : share(t / FL_HOUSE_FINISH.cut[1]);
        continue;
      }
      n++;
      lead ??= f;
      const e = flHouseExtent(f, this.extent);
      r = Math.max(r, f.r);
      long = Math.max(long, e.long);
      half = Math.max(half, e.half);
      round ||= e.round;
    }
    if (!view.finished || !lead || fr.still) return;
    const { swing, close, zoom } = FL_HOUSE_FINISH;
    const p = settle((t - close[0]) / (close[1] - close[0]));
    const q = settle((t - swing[0]) / (swing[1] - swing[0]));
    // what the picture has to hold, in radii: up and to the right of the ball, and down and to its left (a ball with its crest)
    const room = 2 * field.half /* (as the walls stand: sudden death has moved them in) */ * (field.kind === "circle" ? (round && n === 1 ? 0.86 : 0.68) : 0.88);
    const low = round ? Math.max(1.6, long) : 1.5;
    if (n === 1) {
      const high = round ? low : Math.max(1.5, Math.SQRT1_2 * (long + 0.6 * half));
      const k = Math.max(1.02, Math.min(zoom, room / ((high + low) * r)));
      const o = ((high - low) / 2) * r;
      this.closeOn(fr, field, lead.x + o - field.cx, lead.y - o - field.cy, k, p);
      if (q > 0) fr.pose[lead.slot] = this.swung(fr, lead, REST, q);
      return;
    }
    // side by side, by where they stood: the weapons lean out, the group in the middle; where the row is wider than the arena, closer together
    const high = round ? low : Math.max(1.5, long);
    const { row, rowFull, rowCore, rowX } = this;
    row.length = 0;
    for (const f of view.fighters) {
      if (!f.alive || f.team !== won || f.slot >= fr.dx.length) continue;
      let i = row.length;
      for (; i > 0 && row[i - 1].x > f.x; i--) row[i] = row[i - 1];
      row[i] = f;
    }
    let wide = 0;
    for (let i = 0; i < n; i++) {
      rowFull[i] = this.besides(row[i]);
      rowCore[i] = Math.min(rowFull[i], FL_HOUSE_CORE * row[i].r);
      wide += 2 * rowFull[i];
    }
    let k = Math.max(1, Math.min(zoom, room / wide, room / ((high + low) * r)));
    let down = ((high - low) / 2) * r;
    let free = wide;
    if (!(k > 1)) {
      const wall = 0.96 * field.half;
      const circle = field.kind === "circle";
      down = Math.max(0, Math.min(down, (circle ? 0.5 * wall : wall) - low * r)); // (the bodies stay over the arena's foot)
      free = 2 * (circle ? Math.sqrt(Math.max(0, wall * wall - (down + 0.9 * r) ** 2)) : wall);
    }
    k *= flHouseRow(n, rowFull, rowCore, free, rowX);
    for (let i = 0; i < n; i++) {
      const f = row[i];
      fr.dx[f.slot] = f.x + (field.cx + rowX[i] - f.x) * p;
      fr.dy[f.slot] = f.y + (field.cy + down - f.y) * p;
      const at = i - (n - 1) / 2;
      if (q > 0) fr.pose[f.slot] = this.swung(fr, f, at < 0 ? REST_LEFT : at > 0 ? REST_RIGHT : REST_MIDDLE, q);
    }
    fr.zoomK = 1 + (k - 1) * p;
  }

  /** The view `k` times nearer at `p` = 1, the point (`dx`, `dy`) from the arena's middle on its way to that middle. */
  private closeOn(fr: FlFrame, field: FlField, dx: number, dy: number, k: number, p: number): void {
    if (!(p > 0)) return;
    fr.zoomK = 1 + (k - 1) * p;
    fr.zoomX = field.cx + (fr.zoomK * dx) / (k - 1);
    fr.zoomY = field.cy + (fr.zoomK * dy) / (k - 1);
  }

  /** What a survivor in a row takes up to each side of its middle (world px): its body with the crest and a leaning weapon, or all that goes round it. */
  private besides(f: FlFighter): number {
    const e = flHouseExtent(f, this.extent);
    return (e.round ? Math.max(1.6, e.long) : Math.max(1.55, 0.36 * e.long + 0.95 * e.half)) * f.r;
  }

  private swung(fr: FlFrame, f: FlFighter, to: number, q: number): number {
    const w = f.weapons[0];
    if (!w) return NaN;
    const from = houseTurned(fr, f, w); // (as it was held)
    return from + flHouseSwing(from, to, w.spec.kind === "sword" ? w.sweepDir : 1) * q;
  }

  /** Over the floor and the tails, under all weapons and bodies: the halves of the fallen, and the cut of one that fell while the fight goes on – whoever still stands flies over it. */
  drawUnder(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    if (this.falls.note(view)) this.inkStep.fill(-1);
    const last = lastFallen(view, this.lastMs);
    for (const f of view.fighters) {
      const t = fallenMs(fr, view, f, last, this.lastMs);
      if (t >= 0) this.drawHalves(ctx, fr, f, t);
    }
    for (const f of view.fighters) {
      const t = fallenMs(fr, view, f, last, this.lastMs);
      if (t >= 0 && this.falls.by[f.slot] >= 0 && !(last >= 0 && f.koMs === view.lastKoMs)) this.drawCut(ctx, fr, f, t, false);
    }
  }

  /** Over the bodies and the shots, under the chips and the numbers: the last blow's cut, so that nothing in the air crosses it while it is held. */
  drawOver(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    const last = lastFallen(view, this.lastMs);
    if (last < 0 || view.doubleKo || this.falls.by[last] < 0) return;
    // (one cut, in the winner's colour; none where nobody stands to have made it)
    for (const f of view.fighters) if (f.slot === last && this.lastMs < FL_HOUSE_FINISH.gone[1]) this.drawCut(ctx, fr, f, this.lastMs, true);
  }

  /** The cut `t` ms after the blow: flat, pointed at both ends, a bone core along it. */
  private drawCut(ctx: CanvasRenderingContext2D, fr: FlFrame, f: FlFighter, t: number, final: boolean): void {
    const [out, gone] = FL_HOUSE_FINISH.cut;
    if (t >= (fr.still ? FL_HOUSE_STILL.cut : gone)) return;
    const run = fr.still ? 1 : settle((t + 1000 / 60) / out); // (it is on its way in the blow's own frame)
    const thin = fr.still ? 0 : share((t - FL_HOUSE_FINISH.hold) / (gone - FL_HOUSE_FINISH.hold)) ** 2;
    const most = (final ? FL_HOUSE_CUT.reach : FL_HOUSE_CUT.early) * f.r;
    const k = run * (1 - 0.25 * thin);
    const ahead = Math.min(this.falls.ahead[f.slot], most) * k;
    const behind = Math.min(this.falls.behind[f.slot], most) * k;
    const h = FL_HOUSE_CUT.half * f.r * (1 - thin) * (final ? 1 : 0.6);
    const ink = fr.inks[this.falls.by[f.slot]]?.main ?? CLIP.bone;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(this.falls.angle[f.slot]);
    for (let core = 0; core < 2; core++) {
      const long = core ? 0.86 : 1;
      const thick = core ? 0.34 * h : h;
      ctx.fillStyle = core ? CLIP.bone : ink;
      ctx.beginPath();
      ctx.moveTo(ahead * long, 0);
      ctx.lineTo(0, thick);
      ctx.lineTo(-behind * long, 0);
      ctx.lineTo(0, -thick);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** The fallen `t` ms after its blow: whole while everything holds, then two halves that slide apart along the cut, turn grey and go into the ground. */
  private drawHalves(ctx: CanvasRenderingContext2D, fr: FlFrame, f: FlFighter, t: number): void {
    const { hold, apart, grey, gone } = FL_HOUSE_FINISH;
    const r = f.r;
    const a = this.falls.angle[f.slot];
    const p = fr.still ? 0 : settle((t - hold) / (apart - hold));
    const cut = fr.still ? t >= FL_HOUSE_STILL.cut : t >= hold;
    const ink = this.inkOf(fr, f.slot, fr.still ? (cut ? 1 : 0) : share((t - grey[0]) / (grey[1] - grey[0])), fr.still ? 0 : share((t - gone[0]) / (gone[1] - gone[0])));
    if (!cut) {
      this.bodies.drawBody(ctx, fr, f.row, f.x, f.y, r, ink);
      return;
    }
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let side = -1; side <= 1; side += 2) {
      const off = side * r * (fr.still ? FL_HOUSE_STILL.gap / 2 : 0.08 + 0.72 * p);
      const slide = 0.7 * r * p * (side > 0 ? 1 : 0.5);
      ctx.save();
      ctx.translate(f.x - s * off + c * slide, f.y + c * off + s * slide);
      ctx.rotate(0.42 * p * side + a);
      ctx.beginPath();
      ctx.rect(-3 * r, side > 0 ? 0 : -3 * r, 6 * r, 3 * r);
      ctx.clip();
      ctx.rotate(-a);
      this.bodies.drawBody(ctx, fr, f.row, 0, 0, r, ink);
      ctx.restore();
    }
  }

  /** A fallen fighter's colours: `grey` of the way to the look's ghost grey, then `sunk` of it to the ground. */
  private inkOf(fr: FlFrame, slot: number, grey: number, sunk: number): FlHouseInk {
    const ink = this.inks[slot];
    const step = Math.round(GREYS * grey) + Math.round(GREYS * sunk);
    if (step === this.inkStep[slot]) return ink;
    this.inkStep[slot] = step;
    const own = fr.inks[slot];
    const g = Math.min(1, step / GREYS);
    const d = Math.max(0, step / GREYS - 1);
    const of = (color: string, ghost: string) => clipMix(clipMix(color, ghost, g), fr.pal.floor, d);
    ink.main = of(own.main, CLIP.ghost);
    ink.second = of(own.second, CLIP.hatch);
    return ink;
  }
}

/** Between two matches of a show: the ground comes up over the arena (under its frame's line, over everything in it). */
export function drawFlHouseClear(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
  const field = view.field;
  const gone = field ? flHouseCleared(view) : 0;
  if (!field || !(gone > 0)) return;
  const half = field.fullHalf > 0 ? field.fullHalf : field.half;
  ctx.save();
  ctx.globalAlpha = gone;
  ctx.fillStyle = fr.pal.floor;
  ctx.fillRect(field.cx - half, field.cy - half, 2 * half, 2 * half);
  ctx.restore();
}
