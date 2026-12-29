import { CLIP, clipMix, clipRamp } from "@/lib/clipLook";

/*
 * --- plate-redesign --- The note as an event in the house look (lib/clipLook.ts), for the music modes: Ball Drop, Beat
 * Drop, Beat Machines, Song Ring and Sound Vortex. In these modes nothing breaks and no side wins: a struck peg, pad, key,
 * arc or ring is the event, and the count of notes or the tune's progress is the counter.
 *
 *  - A struck thing lights in the ramp by its pitch (vermilion, the lowest, through amber to bone, the highest) at full
 *    strength, swells, and settles to what it was (`houseStruck`, `houseNoteColor`, `houseSettle`).
 *  - What a note throws is flat: one 3 px ring that widens once (`houseWiden`, `drawHouseWiden`) or a few flat pieces of
 *    the thing's own line (`housePiece`, `drawHousePieces`). No glow, no blur, no white flash of the frame.
 *
 * Pure and draw only: everything is a function of an age on the simulation clock and of the thing's own index, so the live
 * canvas, the fast export and the Windows app's render queue draw the same frame. This file stands beside
 * ringHouseRenderer.ts (the ring family's events) and uses none of its private parts, so the two fold together.
 */

const TWO_PI = Math.PI * 2;

/** How long (ms of simulation time) a struck thing takes to settle. */
export const HOUSE_NOTE_MS = 420;
/** The share of its settling a struck thing keeps its full colour for (then it eases back to what it was). */
export const HOUSE_NOTE_HOLD = 0.4;
/** How much a struck thing swells at the strike (× its size, on top of 1). */
export const HOUSE_NOTE_SWELL = 0.9;
/** How long the one ring a note throws widens for (ms). */
export const HOUSE_WIDEN_MS = 520;

/** 1 the moment a thing is struck, easing to 0 over `lengthMs` (0 before the strike and after it settled). */
export function houseStruck(ageMs: number, lengthMs: number = HOUSE_NOTE_MS): number {
  if (!(ageMs >= 0) || !(lengthMs > 0) || ageMs >= lengthMs) return 0;
  const u = 1 - ageMs / lengthMs;
  return u * u;
}

/** How much of the note's colour a struck thing shows at `struck` (`houseStruck()`): all of it at first, none once settled. */
export function houseNoteShare(struck: number): number {
  if (!(struck > 0)) return 0;
  const hold = (1 - HOUSE_NOTE_HOLD) * (1 - HOUSE_NOTE_HOLD);
  return struck >= hold ? 1 : struck / hold;
}

/** Where `hz` sits between `lowHz` and `highHz` by ear (a share of the octaves between them, 0–1; one pitch only: the middle). */
export function pitchShare(hz: number, lowHz: number, highHz: number): number {
  if (!(hz > 0) || !(lowHz > 0) || !(highHz > lowHz)) return 0.5;
  return Math.max(0, Math.min(1, Math.log(hz / lowHz) / Math.log(highHz / lowHz)));
}

/** The steps of the ramp a note's colour is kept at (so a frame builds no colour string of its own). */
export const HOUSE_NOTE_STEPS = 24;
const noteColors: string[] = [];

/** A note's colour: the ramp at its pitch's share (0 the lowest: vermilion, through amber, to 1 the highest: bone). */
export function houseNoteColor(share: number): string {
  const k = Number.isFinite(share) ? Math.max(0, Math.min(1, share)) : 0.5;
  const step = Math.round(k * HOUSE_NOTE_STEPS);
  return (noteColors[step] ??= clipRamp(step / HOUSE_NOTE_STEPS));
}

const SETTLE_STEPS = 12;
const mixes = new Map<string, string[]>();

/** `a` mixed `step` twelfths of the way to `b` (kept: a pair of colours is mixed once a step). */
function keptMix(a: string, b: string, step: number): string {
  if (step <= 0) return a;
  if (step >= SETTLE_STEPS) return b;
  const key = `${a}|${b}`;
  let row = mixes.get(key);
  if (!row) {
    if (mixes.size > 512) mixes.clear();
    row = [];
    mixes.set(key, row);
  }
  return (row[step] ??= clipMix(a, b, step / SETTLE_STEPS));
}

/** The colour of a thing `struck` (`houseStruck()`) into its settling: `note` at full strength, easing back to `rest`. */
export function houseSettle(note: string, rest: string, struck: number): string {
  return keptMix(rest, note, Math.round(houseNoteShare(struck) * SETTLE_STEPS));
}

/** A struck thing's size at `struck`: × (1 + `swell`) at the strike, its own once settled. */
export function houseSwell(struck: number, swell: number = HOUSE_NOTE_SWELL): number {
  return 1 + swell * Math.max(0, Math.min(1, struck));
}

/** The one ring a note throws, `ageMs` after it: its radius between `from` and `to` (fast, then slow) and how much is left of it; null before and after. */
export function houseWiden(ageMs: number, from: number, to: number, lengthMs: number = HOUSE_WIDEN_MS): { r: number; alpha: number } | null {
  if (!(ageMs >= 0) || !(lengthMs > 0) || ageMs >= lengthMs) return null;
  const u = ageMs / lengthMs;
  const ease = 1 - (1 - u) * (1 - u) * (1 - u);
  return { r: from + (to - from) * ease, alpha: (1 - u) * (1 - u) };
}

/** Draws that ring: a flat line of `weight` px (the look's 3 px), fading as it widens. Returns whether anything was drawn. */
export function drawHouseWiden(ctx: CanvasRenderingContext2D, x: number, y: number, ageMs: number, from: number, to: number, color: string, weight: number, lengthMs: number = HOUSE_WIDEN_MS): boolean {
  const ring = houseWiden(ageMs, from, to, lengthMs);
  if (!ring || !(ring.r > 0)) return false;
  ctx.save();
  ctx.globalAlpha = ring.alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.beginPath();
  ctx.arc(x, y, ring.r, 0, TWO_PI);
  ctx.stroke();
  ctx.restore();
  return true;
}

/** A number in [0, 1) from two whole numbers (a thing's index and a salt): every random-looking choice of an event comes from here. */
export function houseHash(a: number, b: number): number {
  let h = (Math.imul(Math.trunc(a) | 0, 0x9e3779b1) ^ Math.imul(Math.trunc(b) | 0, 0x85ebca6b)) | 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** How long a note's flat pieces fly (ms). */
export const HOUSE_PIECES_MS = 460;

/**
 * Piece `index` of `count` thrown by the event `seed`, `ageMs` after it: where it is from the event's point (px, `reach` at
 * the end of its flight, fast at first), how it is turned and how much is left of it. The pieces fan over `spread` radians
 * around `aim` (a whole turn by default), each a little off its even place. Null before and after the flight.
 */
export function housePiece(index: number, count: number, seed: number, ageMs: number, reach: number, aim = 0, spread = TWO_PI, lengthMs: number = HOUSE_PIECES_MS): { dx: number; dy: number; turn: number; alpha: number } | null {
  if (!(ageMs >= 0) || !(lengthMs > 0) || ageMs >= lengthMs || !(count > 0)) return null;
  const u = ageMs / lengthMs;
  const ease = 1 - (1 - u) * (1 - u);
  const whole = spread >= TWO_PI - 1e-9;
  const place = whole ? (index + houseHash(index, seed)) / count : count > 1 ? (index + 0.5 + 0.6 * (houseHash(index, seed) - 0.5)) / count : 0.5;
  const angle = aim + (whole ? TWO_PI * place : spread * (place - 0.5));
  const far = reach * (0.55 + 0.45 * houseHash(index, seed + 7)) * ease;
  return { dx: Math.cos(angle) * far, dy: Math.sin(angle) * far, turn: angle + TWO_PI * houseHash(index, seed + 13) * u, alpha: 1 - u * u };
}

/** Draws an event's flat pieces: short stubs of a line `weight` px thick and `length` px long, in `color`. */
export function drawHousePieces(ctx: CanvasRenderingContext2D, x: number, y: number, ageMs: number, count: number, seed: number, reach: number, length: number, weight: number, color: string, aim = 0, spread = TWO_PI, lengthMs: number = HOUSE_PIECES_MS): void {
  if (!(ageMs >= 0) || ageMs >= lengthMs) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.lineCap = "butt";
  for (let i = 0; i < count; i++) {
    const piece = housePiece(i, count, seed, ageMs, reach, aim, spread, lengthMs);
    if (!piece) continue;
    const hx = (Math.cos(piece.turn) * length) / 2;
    const hy = (Math.sin(piece.turn) * length) / 2;
    ctx.globalAlpha = piece.alpha;
    ctx.beginPath();
    ctx.moveTo(x + piece.dx - hx, y + piece.dy - hy);
    ctx.lineTo(x + piece.dx + hx, y + piece.dy + hy);
    ctx.stroke();
  }
  ctx.restore();
}

/** A flat disc: a ball, a marble or a peg of the look (no gloss, no rim, no shadow). */
export function drawHouseDisc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  if (!(radius > 0)) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TWO_PI);
  ctx.fill();
}

/**
 * A flat taper through `n` points of a flight, the newest first: `radius` to each side at the first point, a point at the
 * last (a ball's or a marble's trail: one filled shape, no fading discs).
 */
export function drawHouseTaper(ctx: CanvasRenderingContext2D, xs: ArrayLike<number>, ys: ArrayLike<number>, n: number, radius: number, color: string): void {
  if (!(n >= 2) || !(radius > 0)) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  // (down one side of the flight, back up the other)
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n; k++) {
      const i = pass === 0 ? k : n - 1 - k;
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      let dx = xs[b] - xs[a];
      let dy = ys[b] - ys[a];
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const w = radius * (1 - i / (n - 1)) * (pass === 0 ? 1 : -1);
      if (pass === 0 && k === 0) ctx.moveTo(xs[i] - dy * w, ys[i] + dx * w);
      else ctx.lineTo(xs[i] - dy * w, ys[i] + dx * w);
    }
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Seconds as the head block's counter ("7.3" over the unit "s", the same in every locale but for the decimal mark, which the
 * block sets): the time left until a pattern closes, or the time it took. Whole seconds from a hundred on; never below zero.
 */
export function houseSeconds(seconds: number): { value: string; unit: string } {
  const s = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return { value: s >= 99.95 ? String(Math.round(s)) : s.toFixed(1), unit: "s" };
}

/**
 * The house look's own words of the music and the loop modes: the label over each counter, and the verdicts of the three
 * modes that had none (Spinning Hoops, Chord Stars, Ellipse Foci). One message each (`Simulator.canvasHouse*` in en, pl and
 * es), so a label is never cut out of a counted sentence: "koraliki w górze" over "3 / 8", not the genitive "koralików"
 * that follows a number.
 */
export interface HouseWords {
  /** Ball Drop: the balls in place while the rest still bounce, and the result under "Settled.". */
  dropSettled: string;
  dropBalls: string;
  /** Beat Drop: the landings so far. */
  onBeat: string;
  /** Beat Machines and Song Ring: the notes played or found. */
  notes: string;
  /** Sound Vortex: the marbles in. */
  swallowed: string;
  /** Double Pendulum: the strings plucked, the sparring hits, the seconds of chaos. */
  dpPlucks: string;
  dpHits: string;
  dpChaos: string;
  /** Chord Stars: the stars on their last chord, the stars closed, and the verdict as they close together. */
  starsClosing: string;
  starsClosed: string;
  starsDone: string;
  /** Spinning Hoops: the beads up, the spin as the quiet line over the hook, and the verdicts (every bead up; the inner hoop's last). */
  hoopsUp: string;
  hoopsRate: (rate: string) => string;
  hoopsDone: string;
  hoopsInner: string;
  /** Ellipse Foci: the volleys that met at the dot, and the verdict. */
  efMeetings: string;
  efDone: string;
  orbs: string;
  /** Pendulum Wave, the polyrhythm and Circle Illusion's rings: the seconds left until everything is back in line. */
  untilLine?: string;
  /**
   * The contests between sides (sideHouse.ts): the names of the ordered set's colours in its order, the label after the
   * leading side's square and the one over the sides still in; then the labels over a winner's result: a square's health,
   * a side's share of the board or of the land, a ball's threads, and the quiet line of String Battle's last two.
   */
  /** (one message, a comma between two names: "Red, Blue, Amber, Green, White, Violet, Rose, Teal") */
  sideNames?: string;
  sideLeads?: string;
  sideLeft?: string;
  battleHealth?: string;
  tyBoard?: string;
  lcLand?: string;
  /** (its pyramid played by one colour, which has no rival to beat: the verdict once every block is gone) */
  lcDown?: string;
  sbThreads?: string;
  sbHeld?: string;
  sbCuts?: string;
  sbDuel?: string;
  /** (its circle style: the share of the wall the leading side holds) */
  scRim?: string;
}

/** The English words (the messages' own), for a canvas without a page. */
export const DEFAULT_HOUSE_WORDS: HouseWords = {
  dropSettled: "settled",
  dropBalls: "balls",
  onBeat: "on the beat",
  notes: "notes",
  swallowed: "swallowed",
  dpPlucks: "strings plucked",
  dpHits: "hits",
  dpChaos: "seconds of chaos",
  starsClosing: "stars closing",
  starsClosed: "stars closed",
  starsDone: "All at once.",
  hoopsUp: "beads up",
  hoopsRate: (rate) => `${rate} turns a second`,
  hoopsDone: "All up.",
  hoopsInner: "The inner one.",
  efMeetings: "meetings",
  efDone: "On the dot.",
  orbs: "bouncing orbs",
  untilLine: "until they line up",
  sideNames: "Red, Blue, Amber, Green, White, Violet, Rose, Teal",
  sideLeads: "leads",
  sideLeft: "left",
  battleHealth: "health left",
  tyBoard: "of the board",
  lcLand: "of the land",
  lcDown: "All down.",
  sbThreads: "most threads",
  sbHeld: "threads held",
  sbCuts: "knocked out",
  sbDuel: "Final duel",
  scRim: "of the rim",
};

const countFormats = new Map<string, Intl.NumberFormat | null>();
const countRooms = new Map<string, string>();

/**
 * The room of a count in `digits` digits, as headBlock.ts `handCounter()` takes it ("0,000" for four in English, "0000" in
 * Polish and Spanish): for a count that passes a thousand while the hook beside it is read.
 */
export function houseCountRoom(digits: number, locale?: string): string {
  const key = `${digits}/${locale ?? ""}`;
  let room = countRooms.get(key);
  if (room === undefined) countRooms.set(key, (room = houseCount(10 ** (digits - 1), locale).replace(/\d/g, "0")));
  return room;
}

/**
 * A whole count as the head block's numeral, grouped as the frame's language groups it ("1,186" in English, "1186" in
 * Polish and Spanish, which group from five digits on): one formatter for every count of these modes.
 */
export function houseCount(count: number, locale?: string): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
  const key = locale ?? "";
  let format = countFormats.get(key);
  if (format === undefined) {
    try {
      format = new Intl.NumberFormat(locale || "en");
    } catch {
      format = null;
    }
    countFormats.set(key, format);
  }
  return format ? format.format(n) : String(n);
}

/** The share of a whole that is done, 0 to 1: the marbles in out of all of them (the Sound Vortex's hole fills by it, by area). */
export function houseShare(done: number, total: number): number {
  return total > 0 && done > 0 ? Math.min(1, done / total) : 0;
}

/** The colour a thing rests in once its note has played, where a played thing stays told from one that waits: its note's colour, `share` of the way to the ground. */
export function housePlayed(note: string, ground: string = CLIP.ground, share = 0.45): string {
  return keptMix(note, ground, Math.round(Math.max(0, Math.min(1, share)) * SETTLE_STEPS));
}
