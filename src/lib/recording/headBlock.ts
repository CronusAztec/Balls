/*
 * --- plate-redesign --- The head block of a clip in the house look (lib/clipLook.ts): the hook on the left, the counter on
 * the right, on one baseline above the world; at the end the verdict in the hook's place and the result in the counter's.
 * One function draws it for every mode (`drawHead`), one small interface takes a mode's words (`handHook`, `handCounter`,
 * `handVerdict`), and one rule says where it lies in a frame of any shape (`headPlace`). Pure but for the context it is
 * handed: tests/headBlock.test.ts.
 *
 * The quiet line over the hook (`HeadContent.sub`) has one rule. It is the first that exists of: a subtitle the visitor
 * typed for the Loop HUD; a line the mode hands for this run (`handHook("", 1, line)`: Bead Hoops' spin rate); nothing. A
 * mode's own loop subtitle is never said in the look: the hook has taken its place. It is set at 34 units in the hook's
 * column, over the hook's first line, and where there is no hook on the baseline in the hook's place. A line too long for
 * the column is set on two lines, never cut while two lines hold it (`headSubLines()`); a verdict takes its place.
 *
 * Where it lies (all sizes in units of the frame's short side / 1080):
 *  - a portrait frame with a bar of 300 units or more above its square (9:16): in that bar, the baseline 36 units above
 *    the square (y 384 of 1920), x from 64 to 1016. The picture is not touched.
 *  - any other frame (square, wide, 4:5): a strip of 262 units in the ground colour on top carries the block at 0.82 of
 *    its size and the world shrinks under it (38 units stay free below it), as the loop HUD already made room in a square
 *    clip (lib/loop/hud.ts `loopHudRoom()`), made general. In a wide frame the block keeps to a column over the world.
 *  - the block is laid out in the frame, never in the world: a camera that zooms or follows moves the picture under it
 *    and leaves the words where they are. That is the fallback of the zoomed-camera modes: no second layout.
 * Only a run in the house look has a head block. A run in another look keeps its own layout (its pips, pills, plate and
 * the loop HUD's lines) in the new faces: a saved link's picture is not moved.
 *
 * How a frame's words travel: the canvas opens a frame (`beginHead`), its own code and the mode renderers hand their words
 * over while they draw, and it closes it (`endHead`). The canvas keeps that frame published under its element
 * (`publishHead`), so the compositor (recorder.ts `drawRecordingFrame`), which is handed the source canvas, draws the block
 * at export resolution with no new plumbing through the recorders, the batch render or the Windows app.
 */

import { CLIP_INK_DARK, CLIP_UNIT, type ClipInk } from "../clipLook";
import { characters, clipFont, clipWidth, cutLine, fillTabular, fitLines, plainWords, stripEmoji, tabularWidth, textFont, verdictWords, wrapTwo, wrapWords, type ClipMeasurer } from "./clipText";

/** A counter: the numeral, what it counts in ("/ 7", "s", "bounces") and the label above ("rings left"). */
export interface HeadCounter {
  value: string;
  unit?: string;
  label?: string;
  /** The colour square before the label: whose count this is, where sides play ("leads" under vermilion's square; never a coloured word). */
  swatch?: string;
}

/** A verdict: one or two words and a full stop; `swatch` is the colour square before a name ("Amber wins."). */
export interface HeadVerdict {
  text: string;
  swatch?: string;
  /** 0 to 1: the entrance (missing: 1). */
  alpha?: number;
  /** --- heavy-rules --- The entrance is a slide, not a fade: the words and the result come up whole from under the block's lower edge as `alpha` goes to 1. */
  slide?: boolean;
}

/**
 * --- heavy-rules --- One part of a hook that names its sides ("Thor or" and "Loki?"): `swatch` is the colour square before
 * its words. The words keep their own spaces; a part that ends in a line break ("Loki,\n") ends the hook's first line.
 */
export interface HeadHookPart {
  text: string;
  swatch?: string;
}

/** The words of one frame. */
export interface HeadContent {
  hook: string;
  /** --- heavy-rules --- The hook in parts (`handHookParts()`), beside the same words in `hook`. Missing: the hook is drawn as one text. */
  hookParts?: readonly HeadHookPart[];
  /** --- heavy-rules --- In a wide frame the block keeps to a column over the world, whatever its hook says (`keepHeadColumn()`); a hook in parts does so of itself. */
  column?: boolean;
  /** 0 to 1 (missing: 1). */
  hookAlpha?: number;
  /** The quiet line over the hook: a typed subtitle, else a line the mode hands for the run (the rule at the top of the file). */
  sub: string;
  counter: HeadCounter | null;
  /**
   * The widest numeral the running counter is given room for (`counterReserve()`), so the hook beside it keeps its size and
   * its lines while the count gains a digit. Missing at the end: a result is one number and takes the room it needs.
   */
  reserve?: string;
  /**
   * A counter that is not drawn yet but will stand here in the clip (`keepCounterRoom()`: a race's, before the lights go
   * out): its room is kept from the first frame on, so the hook beside it does not go from one line to two when it comes.
   */
  room?: HeadCounter;
  /** The right side as a plain quiet line, when the words hold no number to set large. */
  note: string;
  verdict: HeadVerdict | null;
}

/** A frame's words with what the block is drawn in. */
export interface HeadFrame extends HeadContent {
  /** The words' colours (lib/clipLook.ts `clipInk()` of the ground). */
  ink: ClipInk;
  locale?: string;
  /** The frame's simulation time (ms), when the canvas gave one: the counter's tick runs on it. */
  clockMs?: number;
  /** How much of the counter's tick is left, 0 to 1 (`headTick()`): the numeral is drawn that much of HEAD_TICK.step larger. */
  tick?: number;
  /** What the tick keeps between frames: the last count, when it last ticked, when it was last handed over and when it last changed. */
  counted?: { value: string; atMs: number; seenMs: number; changedMs?: number };
}

export function emptyHead(): HeadFrame {
  return { hook: "", hookAlpha: 1, sub: "", counter: null, note: "", verdict: null, ink: CLIP_INK_DARK };
}

/** Whether a frame has anything to draw. */
export function headHasWords(head: HeadContent | null | undefined): head is HeadContent {
  return !!head && !!(head.hook || head.sub || head.counter || head.note || head.verdict);
}

/* ------------------------------------------------------------------ the frame being drawn */

let open: HeadFrame | null = null;

/** Opens `frame` for the draw that follows (its words cleared); every `hand…` call until `endHead()` fills it. */
export function beginHead(frame: HeadFrame, ink: ClipInk = CLIP_INK_DARK, locale?: string, clockMs?: number): HeadFrame {
  frame.clockMs = clockMs;
  frame.tick = 0;
  frame.hook = "";
  frame.hookParts = undefined; // --- heavy-rules ---
  frame.column = undefined;
  frame.hookAlpha = 1;
  frame.sub = "";
  frame.counter = null;
  frame.reserve = undefined;
  frame.room = undefined;
  frame.note = "";
  frame.verdict = null;
  frame.ink = ink;
  frame.locale = locale;
  open = frame;
  return frame;
}

/** Closes the frame; returns it. */
export function endHead(): HeadFrame | null {
  const frame = open;
  open = null;
  return frame;
}

/** The frame being drawn: null outside the house look, where a renderer draws its own HUD as before. */
export function headOpen(): HeadFrame | null {
  return open;
}

/** Hands the hook over. False when no head block is being drawn (the caller draws its own title). */
export function handHook(text: string, alpha = 1, sub = ""): boolean {
  if (!open) return false;
  if (text) {
    open.hook = plainWords(text, open.locale);
    open.hookParts = undefined; // --- heavy-rules --- (a hook handed later as one text, a typed one, takes the parts' place)
    open.hookAlpha = alpha;
  }
  if (sub) open.sub = plainWords(sub, open.locale);
  return true;
}

// --- heavy-rules --- a hook in parts, with a colour square before each side's name
/** The words of a hook in parts as one text: what a reader is told, and what says that a frame's `hook` is still the parts'. */
function partsText(parts: readonly HeadHookPart[]): string {
  let text = "";
  for (const p of parts) text += p.text;
  return text.replace(/\s+/g, " ").trim();
}

/** A part's words as a clip says them: no emoji, no exclamation mark; a name keeps its own capitals and the part its spaces. */
function partWords(text: string): string {
  const words = stripEmoji(text).replace(/\s*[!¡]+/g, "");
  if (!words) return "";
  return `${/^\s/.test(text) ? " " : ""}${words}${text.includes("\n") ? "\n" : /\s$/.test(text) ? " " : ""}`;
}

/** Hands a hook over in parts, in the hook's place. False when no head block is being drawn (the caller draws its own title). */
export function handHookParts(parts: readonly HeadHookPart[], alpha = 1): boolean {
  if (!open) return false;
  const own = parts.map((p) => ({ text: partWords(p.text), swatch: p.swatch })).filter((p) => p.text !== "");
  const text = partsText(own);
  if (text) {
    open.hook = text;
    open.hookParts = own;
    open.hookAlpha = alpha;
  }
  return true;
}

/** Keeps the whole block of this frame (hook, quiet line, number, verdict) to the column over the world in a wide frame. */
export function keepHeadColumn(): void {
  if (open) open.column = true;
}

/**
 * Hands the counter over: its parts, or a line the block splits (`counterOfText`). The first counter of a frame stays (the
 * canvas' own counters come before a loop HUD's). False when no head block is being drawn (the caller draws its own HUD).
 * `reserve` is the widest numeral the count is meant to reach ("0,000" for one that passes a thousand in its clip): its room
 * is kept from the first frame on, so the hook beside it never goes from one line to two while it is read. A count without
 * one, and a count past the one given, keeps `counterReserve()`'s room.
 */
export function handCounter(counter: HeadCounter | string, reserve = ""): boolean {
  if (!open) return false;
  if (open.counter || open.note) return true;
  if (typeof counter === "string") {
    const words = localDecimals(plainWords(counter, open.locale), open.locale);
    const parts = counterOfText(words);
    if (parts) open.counter = localCounter(parts, open.locale);
    else open.note = words;
  } else if (counter.value) open.counter = localCounter(counter, open.locale);
  if (open.counter) {
    const own = counterReserve(open.counter);
    open.reserve = digits(reserve) > digits(own) ? zeros(reserve) : own;
    open.tick = countTick(open, open.counter.value);
  }
  return true;
}

/** Keeps the room of a counter that comes later in the clip (`HeadContent.room`); one handed over in the same frame takes its place. */
export function keepCounterRoom(counter: HeadCounter): void {
  if (open && !open.room) open.room = localCounter(counter, open.locale);
}

/* ------------------------------------------------------------------ the counter's tick */

/**
 * A count that changes ticks: its numeral is drawn `step` larger about the middle of its own height (`cap`: a digit's
 * height in its font size), so it stays clear of the label over it, and settles in `ms` (simulation time), so a change of
 * the number is something a thumb-scroller sees. A count that runs does not tick: a change less than `quiet` ms after the
 * last one starts no tick (the one that runs plays out), so a numeral that changes many times a second stands still at
 * its size and is read, and never stays enlarged against its label. Two ticks are `rest` ms apart at least. The reserve
 * beside the numeral is unchanged, so the hook does not move.
 */
export const HEAD_TICK = { ms: 240, step: 0.16, rest: 480, quiet: 300, cap: 0.69 } as const;

/** How much of a tick is left `ageMs` after the count changed: 1 at the change, easing to 0 in HEAD_TICK.ms. */
export function headTick(ageMs: number): number {
  if (!(ageMs >= 0) || ageMs >= HEAD_TICK.ms) return 0;
  const k = ageMs / HEAD_TICK.ms;
  return (1 - k) * (1 - k);
}

/**
 * A count of a thousand or more with its groups set off, as `houseCount()` writes it in the page's language: "1,204",
 * "10 204", "10.204". (A decimal has one or two digits after its mark, never three.)
 */
const GROUPED = "\\d{1,3}(?:[.,\\u00a0\\u202f ]\\d{3})+";
const GROUPED_COUNT = new RegExp(`^${GROUPED}$`);
/**
 * A whole count ("7", "1,204"), or a score of two ("2 : 1", its colon set off by spaces: a point for a side is an event):
 * a time or a decimal ("12.4", "0:07") changes every frame and never ticks.
 */
const COUNT = new RegExp(`^(?:-?\\d+|${GROUPED})(?: : \\d+)?$`);

/**
 * Notes the count of the frame on the frame's own memory and says how much of a tick it shows. The first count of a run
 * (no memory, or a clock that ran back) does not tick; a frame with no clock (a still, a test) never does.
 */
function countTick(frame: HeadFrame, value: string): number {
  const now = frame.clockMs;
  if (now === undefined || !Number.isFinite(now)) return 0;
  const was = frame.counted;
  if (!was || now < was.seenMs) {
    frame.counted = { value, atMs: Number.NEGATIVE_INFINITY, seenMs: now };
    return 0;
  }
  if (value !== was.value) {
    const calm = now - (was.changedMs ?? Number.NEGATIVE_INFINITY) >= HEAD_TICK.quiet; // (not a count that runs)
    if (COUNT.test(value) && COUNT.test(was.value) && calm && now - was.atMs >= HEAD_TICK.rest) was.atMs = now;
    was.value = value;
    was.changedMs = now;
  }
  was.seenMs = now;
  return headTick(now - was.atMs);
}

/**
 * Hands the verdict over, with the line that was under it as the result (it replaces the counter): a line the block
 * splits, or its parts where a mode knows them ("frozen" over 2, where the line "After 2 frozen balls" would split into the
 * label "After"). The first verdict of a frame stays. False when no head block is being drawn (the caller draws its own
 * banner).
 */
export function handVerdict(text: string, result: string | HeadCounter = "", swatch?: string, alpha = 1, slide = false): boolean {
  if (!open) return false;
  if (open.verdict) return true;
  const words = verdictWords(text, open.locale);
  if (!words) return true;
  open.verdict = slide ? { text: words, swatch, alpha, slide } : { text: words, swatch, alpha };
  if (typeof result !== "string") {
    if (result.value) {
      open.counter = localCounter(result, open.locale);
      open.reserve = undefined;
      open.note = "";
    }
    return true;
  }
  const line = localDecimals(plainWords(result, open.locale), open.locale);
  if (line) {
    const parts = counterOfText(line);
    // (the line's first words are the label over the time: "From one ball in" is "from one ball in", as every label is)
    if (parts?.label) parts.label = parts.label.charAt(0).toLocaleLowerCase(open.locale) + parts.label.slice(1);
    open.counter = parts ? localCounter(parts, open.locale) : null;
    open.reserve = undefined;
    open.note = parts ? "" : line;
  }
  return true;
}

/* ------------------------------------------------------------------ the frames the compositor reads */

const published = new WeakMap<object, HeadFrame>();

/** Keeps `frame` as the head block of `canvas` (null: none: the run left the house look). */
export function publishHead(canvas: object, frame: HeadFrame | null): void {
  if (frame) published.set(canvas, frame);
  else published.delete(canvas);
}

/** The head block of `canvas`: null when it draws none (another look, a canvas of a test). */
export function publishedHead(canvas: object): HeadFrame | null {
  return published.get(canvas) ?? null;
}

/* ------------------------------------------------------------------ a counter out of a line */

const NUMBER = /\d+(?:[.,:\u00a0\u202f ]\d+)*/g;
/** A unit longer than this goes up into the label ("12 frozen balls on the floor"). */
const UNIT_MAX = 16;

/**
 * A line as a counter: "7 rings in 23.4s" is the label "7 rings in", the numeral "23.4" and the unit "s"; "12 / 40
 * strings" the numeral "12" and the unit "/ 40 strings"; "42% painted" the numeral "42", the unit "%" and the label
 * "painted"; "ring 3: 4.2 s" the label "ring 3". The last number is the numeral, but in "a / b" the first. Null when the
 * line holds no number.
 */
export function counterOfText(text: string): HeadCounter | null {
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return null;
  const of = /^(.*?)(\d+(?:[.,]\d+)*)\s*(\/\s*\d.*)$/.exec(line);
  if (of) return part(of[1], of[2], of[3].replace(/^\/\s*/, "/ "));
  let last: RegExpExecArray | null = null;
  NUMBER.lastIndex = 0;
  for (let m = NUMBER.exec(line); m; m = NUMBER.exec(line)) last = m;
  if (!last) return null;
  return part(line.slice(0, last.index), last[0], line.slice(last.index + last[0].length));
}

function part(before: string, value: string, after: string): HeadCounter {
  let label = before.trim().replace(/[:·,–-]+$/, "").trim();
  let unit = after.trim();
  const percent = /^%\s*(.*)$/.exec(unit);
  if (percent) {
    unit = "%";
    if (percent[1]) label = label ? `${label} ${percent[1]}` : percent[1];
  } else if (unit.length > UNIT_MAX) {
    const words = unit.split(" ");
    let short = "";
    while (words.length > 0 && `${short} ${words[0]}`.trim().length <= UNIT_MAX) short = `${short} ${words.shift()}`.trim();
    const rest = words.join(" ");
    unit = short;
    if (rest) label = label ? `${label} · ${rest}` : rest;
  }
  const counter: HeadCounter = { value };
  if (unit) counter.unit = unit;
  if (label) counter.label = label;
  return counter;
}

/* ------------------------------------------------------------------ a counter's room and its decimal mark */

const zeros = (text: string) => text.replace(/\d/g, "0");
const digits = (text: string) => text.replace(/\D/g, "").length;

/**
 * The widest numeral a running counter is given room for, as digits to measure: with a total ("12 / 200"), the total's
 * digits; a plain count, three digits (a count below 1000 never moves the hook; one past it has its own width); a time or
 * a decimal ("9.9", "0:59"), two digits before its first mark. Never narrower than the value itself.
 */
export function counterReserve(counter: HeadCounter): string {
  const value = zeros(counter.value);
  const of = /^\/\s*(\d+(?:[.,\u00a0\u202f ]\d+)*)/.exec(counter.unit ?? "");
  let room = value;
  if (of) room = zeros(of[1]);
  else if (/^\d+$/.test(value)) room = value.padStart(3, "0");
  else if (GROUPED_COUNT.test(value)) room = value;
  else {
    const lead = /^(\d+)(\D.*)$/.exec(value);
    if (lead) room = `${lead[1].padStart(2, "0")}${lead[2]}`;
  }
  return room.length > value.length ? room : value;
}

const decimalMarks = new Map<string, string>();

/** The decimal mark of `locale` ("," in pl and es); "." when the locale is missing or unknown. */
export function decimalMark(locale?: string): string {
  if (!locale) return ".";
  let mark = decimalMarks.get(locale);
  if (mark === undefined) {
    mark = ".";
    try {
      mark = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ".";
    } catch {
      // an unknown tag: the point
    }
    decimalMarks.set(locale, mark);
  }
  return mark;
}

/**
 * A counter with its numeral's decimal mark in the frame's language: the modes format their seconds with a point
 * ("14.7"), which a 132 px numeral should not carry into a Polish or Spanish clip ("14,7"). Only a number with one or two
 * decimals is touched, so a grouped thousand ("1.000") stays as its message wrote it.
 */
function localCounter(counter: HeadCounter, locale?: string): HeadCounter {
  const mark = decimalMark(locale);
  if (mark === "." || !/^-?\d+\.\d{1,2}$/.test(counter.value)) return counter;
  return { ...counter, value: counter.value.replace(".", mark) };
}

/**
 * The same for words a mode draws over its world ("12.37 s" on a podium, "x1.5" on a gate): a frame has one decimal mark.
 * `locale` is the frame's own (`headOpen()?.locale`). A grouped thousand stays as it was written.
 */
export function localDecimals(text: string, locale?: string): string {
  const mark = decimalMark(locale);
  return mark === "." ? text : text.replace(/(\d)\.(\d{1,2})(?!\d)/g, `$1${mark}$2`);
}

/* ------------------------------------------------------------------ where it lies */

/** --- heavy-rules --- A verdict that slides in: how far it rises, and where under the baseline it is cut off (px at 1080; a comma's tail fits). */
export const HEAD_SLIDE = { rise: 200, edge: 34 } as const;

/** The sizes of the block at 1080 (DESIGN.md §6). */
export const HEAD = {
  /** The margin left and right of the block. */
  margin: 64,
  /** The baseline above the world. */
  gap: 36,
  /** The hook: on one line, on two lines, the floor and the step down. */
  hook: 112,
  hookTwo: 96,
  hookFloor: 72,
  hookStep: 8,
  /** The verdict: from, down to, the step. */
  verdict: 150,
  verdictFloor: 96,
  verdictStep: 6,
  numeral: 132,
  unit: 50,
  label: 34,
  /** The label's baseline above the block's. */
  labelRise: 116,
  /** Between the numeral and its unit, and between the hook and the counter. */
  unitGap: 14,
  between: 48,
  /** A line step, in font sizes. */
  leading: 0.98,
  /** The bar a portrait frame needs above its square for the block to sit in it. */
  bar: 300,
  /** The strip of any other frame, the block's scale in it and the margin left under the world. */
  strip: 262,
  stripScale: 0.82,
  stripFoot: 38,
} as const;

export interface HeadGeometry {
  /** Px per unit of the block's sizes. */
  k: number;
  x0: number;
  x1: number;
  /** The baseline. */
  base: number;
  /** The highest the block's words may reach (the top of the live stage's strip), where there is such an edge: the quiet line keeps to one line when a second would cross it. */
  top?: number;
}

export interface HeadPlace {
  geometry: HeadGeometry;
  /** Where the world's square goes in the frame. */
  square: { x: number; y: number; side: number };
  /** True when the world was shrunk under a strip. */
  strip: boolean;
}

/** Where the head block and the world's square lie in a `width` × `height` frame (the rule at the top of the file). */
export function headPlace(width: number, height: number): HeadPlace {
  const short = Math.min(width, height);
  const u = short / CLIP_UNIT;
  const bar = (height - width) / 2;
  if (bar >= HEAD.bar * u - 1e-6) {
    const y = bar;
    return { geometry: { k: u, x0: HEAD.margin * u, x1: width - HEAD.margin * u, base: y - HEAD.gap * u }, square: { x: 0, y, side: width }, strip: false };
  }
  const k = HEAD.stripScale * u;
  const room = height - (HEAD.strip + HEAD.stripFoot) * u;
  const side = Math.max(1, Math.min(width, room));
  const x = (width - side) / 2;
  const y = HEAD.strip * u + (room - side) / 2;
  const column = Math.min(width - 2 * HEAD.margin * u, 1.6 * side);
  const x0 = (width - column) / 2;
  return { geometry: { k, x0, x1: x0 + column, base: (HEAD.strip - HEAD.gap) * u }, square: { x, y, side }, strip: true };
}

/**
 * Where the canvas previews the block while nothing is recorded, on a `width` × `height` stage whose world square is
 * `side` wide with its centre at `cy`: in the bar above the square where the stage has one (exactly as a 9:16 clip),
 * else over the square's top margin at half size (the stage cannot shrink its world: pointers are mapped to it). The
 * canvas keeps that second place for the frames a hand edits something on the picture, and gives every other frame the
 * strip of `headStage()`.
 */
export function headPreview(width: number, height: number, side: number, cy: number, insetTop = 0): { geometry: HeadGeometry; overSquare: boolean } {
  const u = side / CLIP_UNIT;
  const top = cy - side / 2;
  const left = (width - side) / 2;
  if (top - insetTop >= HEAD.bar * u - 1e-6) return { geometry: { k: u, x0: left + HEAD.margin * u, x1: left + side - HEAD.margin * u, base: top - HEAD.gap * u }, overSquare: false };
  const k = 0.5 * u;
  return { geometry: { k, x0: left + 0.035 * side, x1: left + 0.965 * side, base: Math.max(top, insetTop) + (HEAD.numeral + 30) * k }, overSquare: true };
}

/** The live stage's strip (units of the square's side / 1080): its height, the block's scale in it and the baseline above the world. */
export const HEAD_STAGE = { strip: 122, scale: 0.6, gap: 18 } as const;

export interface HeadStage {
  geometry: HeadGeometry;
  /** How much smaller the stage's picture is drawn (about the middle of its bottom edge) to leave the strip free. */
  shrink: number;
  /** The strip's bottom edge: the top of the world's square as it is drawn. */
  bottom: number;
}

/**
 * The live stage's own strip, where the stage has no bar above its square (a `width` × `height` stage whose world square
 * is `side` wide with its centre at `cy`; null where it has the bar, `headPreview()` then): the finished picture is drawn
 * a little smaller, held at the middle of its bottom edge, and the strip that frees above the square carries the block at
 * six tenths of its size. So the preview is what a clip is, the words above the world and nothing over it. Only the picture is
 * scaled, after it is drawn: the world, the camera and the physics do not know (a pointer does: the canvas shows the
 * picture at full size while something on it is edited by hand).
 */
export function headStage(width: number, height: number, side: number, cy: number, insetTop = 0): HeadStage | null {
  const u = side / CLIP_UNIT;
  const top = cy - side / 2;
  if (top - insetTop >= HEAD.bar * u - 1e-6) return null;
  const strip = HEAD_STAGE.strip * u;
  const below = height - top;
  if (!(below > 0) || !(height - insetTop - strip > 0)) return null;
  const shrink = Math.min(1, (height - insetTop - strip) / below);
  const bottom = height - below * shrink;
  const drawn = side * shrink;
  const left = (width - drawn) / 2;
  const k = HEAD_STAGE.scale * u;
  return { geometry: { k, x0: left + HEAD.margin * k, x1: left + drawn - HEAD.margin * k, base: bottom - HEAD_STAGE.gap * u, top: bottom - strip }, shrink, bottom };
}

/* ------------------------------------------------------------------ the layout and the drawing */

/**
 * --- heavy-rules --- A hook in parts, in letter sizes unless said: the square's side, its gap to the name after it (and to the
 * words before it) and its top edge over the baseline; the size of two lines and their step; the size it may shrink to before
 * it takes a second line and the step down (units); and the widest column of its block (units of the block's own scale: 952 of
 * a strip's frame), so a wide frame's words stand over its world.
 */
export const HEAD_PARTS = { side: 0.52, gap: 0.2, rise: 0.61, two: 96, leading: 1.02, floor: 60, step: 4, column: 952 / HEAD.stripScale } as const;

/** The parts of a frame's hook, or null: none, or `hook` was replaced since. */
function hookPartsOf(head: HeadContent): readonly HeadHookPart[] | null {
  const parts = head.hookParts;
  return parts && parts.length > 0 && head.hook === partsText(parts) ? parts : null;
}

/** The block of a hook in parts (its verdict and its number too), or of a frame that asked for it, in a frame wider than it needs: a column over the world. The live stage's strip is that column already. */
function partsColumn(head: HeadContent, g: HeadGeometry): HeadGeometry {
  const spare = g.x1 - g.x0 - HEAD_PARTS.column * g.k;
  if (!(spare > 1e-6) || g.top !== undefined || !(head.column || hookPartsOf(head))) return g;
  return { ...g, x0: g.x0 + spare / 2, x1: g.x1 - spare / 2 };
}

/** The parts of one line, trimmed at its ends. */
function partsLine(parts: readonly HeadHookPart[]): HeadHookPart[] {
  return parts.map((p, i) => ({ text: i === parts.length - 1 ? p.text.trimEnd() : p.text.replace(/\s+/g, " "), swatch: p.swatch }));
}

/** The width of a line of parts at `size`: `draw` is told where each part's square and words start. */
function runParts(ctx: ClipMeasurer, line: readonly HeadHookPart[], size: number, draw?: (part: HeadHookPart, square: number, words: number) => void): number {
  ctx.font = clipFont(size, 600);
  let x = 0;
  line.forEach((part, i) => {
    let square = x;
    if (part.swatch) {
      if (i > 0) square += HEAD_PARTS.gap * size;
      x = square + (HEAD_PARTS.side + HEAD_PARTS.gap) * size;
    }
    draw?.(part, square, x);
    x += ctx.measureText(part.text).width;
  });
  return x;
}

/**
 * The fit of a hook in parts: on one line from HEAD.hook down to HEAD_PARTS.floor, else on two lines broken between two parts
 * (where a part says so, else the most even break) from HEAD_PARTS.two down – past the floor too, where even two lines do not
 * hold the names: a name is never cut.
 */
function fitParts(ctx: ClipMeasurer, parts: readonly HeadHookPart[], k: number, width: number): { size: number; lines: HeadHookPart[][] } {
  const at = parts.findIndex((p) => p.text.includes("\n"));
  const asked = at >= 0 && at < parts.length - 1 ? at + 1 : 0;
  if (!asked) {
    const line = partsLine(parts);
    for (let size = HEAD.hook * k; size >= HEAD_PARTS.floor * k - 1e-9; size -= HEAD_PARTS.step * k) if (runParts(ctx, line, size) <= width) return { size, lines: [line] };
  }
  let lines = [partsLine(parts)];
  let widest = Infinity;
  const ruler = HEAD_PARTS.two * k;
  for (let i = asked || 1; i < (asked ? asked + 1 : parts.length); i++) {
    const two = [partsLine(parts.slice(0, i)), partsLine(parts.slice(i))];
    const w = Math.max(runParts(ctx, two[0], ruler), runParts(ctx, two[1], ruler));
    if (w < widest) {
      widest = w;
      lines = two;
    }
  }
  if (widest === Infinity) widest = runParts(ctx, lines[0], ruler);
  let size = ruler;
  while (size > HEAD_PARTS.step * k && (widest * size) / ruler > width) size -= HEAD_PARTS.step * k;
  return { size, lines };
}

export interface HeadLayout {
  /** The right side's width (0: nothing there). */
  rightWidth: number;
  /** The room of the hook or the verdict. */
  leftWidth: number;
  /** The left side: its size, its lines (the last on the baseline) and the swatch's side (0: none). */
  size: number;
  lines: string[];
  swatch: number;
  verdict: boolean;
  /** --- heavy-rules --- The lines of a hook in parts (`lines` holds the same words). */
  parts?: HeadHookPart[][];
}

const numeralFont = (k: number) => clipFont(HEAD.numeral * k, 600);
const unitFont = (k: number) => clipFont(HEAD.unit * k, 500);
const labelFont = (k: number) => textFont(HEAD.label * k, 500);
/** The colour square before a counter's label (`HeadCounter.swatch`), in label sizes: its side, and its gap to the label. */
export const HEAD_LABEL_SWATCH = { side: 0.7, gap: 0.36 } as const;

/** The width of the right side: the numeral with its unit, or the label, whichever is wider. */
export function headRightWidth(ctx: ClipMeasurer, head: HeadContent, g: HeadGeometry): number {
  const k = g.k;
  const counter = head.counter ?? (head.note || head.verdict ? null : head.room);
  if (counter) {
    ctx.font = numeralFont(k);
    // (the running counter's room is its widest value's, so the hook does not change size when the count gains a digit)
    const num = Math.max(tabularWidth(ctx, counter.value), head.reserve ? tabularWidth(ctx, head.reserve) : 0);
    const unit = counter.unit ? clipWidth(ctx, counter.unit, unitFont(k)) + HEAD.unitGap * k : 0;
    const label = counter.label ? clipWidth(ctx, counter.label, labelFont(k)) + (counter.swatch ? (HEAD_LABEL_SWATCH.side + HEAD_LABEL_SWATCH.gap) * HEAD.label * k : 0) : 0;
    return Math.max(num + unit, label);
  }
  if (head.note) return Math.min(0.45 * (g.x1 - g.x0), clipWidth(ctx, head.note, labelFont(k)));
  return 0;
}

/** Words that lead on to the next one (articles, short prepositions and possessives, en, es and pl): a line of a hook never ends on one. */
const LEADS_ON = new Set("a an the to of at and its or el la se los las un una al del de en su y o w z i u na do po ze we za od pod dla co jej swój".split(" "));

/**
 * A hook's two lines with such words taken over to the second, while it has the room and the first keeps two words, or one long
 * one; and with a Polish "się" that opens the second taken back to its verb at the end of the first, where it fits there (one
 * before an infinitive belongs to that: "przestaną / się zderzać"). A number that opens a sentence goes with its noun too
 * ("8 fighters. / 1 champion.").
 */
function tidyBreak(ctx: ClipMeasurer, lines: string[], font: string, maxWidth: number): string[] {
  if (lines.length !== 2) return lines;
  let [first, second] = lines;
  if (/^się \S/u.test(second) && !/^się \S*ć(?!\p{L})/u.test(second) && clipWidth(ctx, `${first} się`, font) <= maxWidth) return [`${first} się`, second.slice(4)];
  for (;;) {
    const words = first.split(" ");
    const last = words.pop()!;
    if (words.length === 0 || !(LEADS_ON.has(last.toLowerCase()) || (/^\d+$/.test(last) && /[.!?]$/.test(words.at(-1)!)))) break;
    if (words.length === 1 && characters(words[0]).length < 7) break;
    if (clipWidth(ctx, `${last} ${second}`, font) > maxWidth) break;
    first = words.join(" ");
    second = `${last} ${second}`;
  }
  return [first, second];
}

/** The fit of a frame's words in `g`: the rule of DESIGN.md §6 (the verdict 150 down to 96 by 6, the hook 112, or 96 on two lines down to 72 by 8). */
export function headLayout(ctx: ClipMeasurer, head: HeadContent, frame: HeadGeometry): HeadLayout {
  const g = partsColumn(head, frame); // --- heavy-rules ---
  const k = g.k;
  const rightWidth = headRightWidth(ctx, head, g);
  const leftWidth = Math.max(0, g.x1 - g.x0 - (rightWidth > 0 ? rightWidth + HEAD.between * k : 0));
  const font = (size: number) => clipFont(size, 600);
  if (head.verdict) {
    const words = head.verdict.text;
    const swatchOf = (size: number) => (head.verdict!.swatch ? 0.5 * size + 26 * k : 0);
    for (let size = HEAD.verdict * k; size >= HEAD.verdictFloor * k - 1e-9; size -= HEAD.verdictStep * k) {
      if (clipWidth(ctx, words, font(size)) + swatchOf(size) <= leftWidth) return { rightWidth, leftWidth, size, lines: [words], swatch: head.verdict.swatch ? 0.5 * size : 0, verdict: true };
    }
    const size = HEAD.verdictFloor * k;
    const fit = fitLines(ctx, words, font, size, size, HEAD.hookFloor * k, HEAD.hookStep * k, Math.max(1, leftWidth - swatchOf(size)), !!head.verdict.slide && words.includes(" + ")); // (a fight's winners: no name on two lines)
    return { rightWidth, leftWidth, size: fit.size, lines: fit.lines, swatch: head.verdict.swatch ? 0.5 * fit.size : 0, verdict: true };
  }
  if (!head.hook) return { rightWidth, leftWidth, size: HEAD.hook * k, lines: [], swatch: 0, verdict: false };
  const parts = hookPartsOf(head);
  if (parts) {
    // --- heavy-rules ---
    const own = fitParts(ctx, parts, k, leftWidth);
    return { rightWidth, leftWidth, size: own.size, lines: own.lines.map(partsText), swatch: 0, verdict: false, parts: own.lines };
  }
  const fit = fitLines(ctx, head.hook, font, HEAD.hook * k, HEAD.hookTwo * k, HEAD.hookFloor * k, HEAD.hookStep * k, leftWidth);
  return { rightWidth, leftWidth, size: fit.size, lines: tidyBreak(ctx, fit.lines, font(fit.size), leftWidth), swatch: 0, verdict: false };
}

/** A line step of the quiet line, in its font size. */
export const HEAD_SUB_LEADING = 1.2;

/**
 * The quiet line's lines in a column `width` wide (the context's font is set to the label's): one line where it fits,
 * else the two most even lines that both fit (`most` 2), else two lines with the second cut by an ellipsis; with `most` 1,
 * one line cut by an ellipsis. Nothing for an empty line.
 */
export function headSubLines(ctx: ClipMeasurer, sub: string, width: number, k: number, most = 2): string[] {
  const words = sub.replace(/\s+/g, " ").trim();
  if (!words) return [];
  ctx.font = labelFont(k);
  const cut = (line: string) => (ctx.measureText(line).width > width ? cutLine(ctx, line, width) : line);
  if (ctx.measureText(words).width <= width) return [words];
  if (most < 2) return [cut(words)];
  const two = wrapTwo(ctx, words, width);
  if (two) return two;
  const lines = wrapWords(ctx, words, width);
  return lines.length <= 1 ? [cut(words)] : [cut(lines[0]), cut(lines.slice(1).join(" "))];
}

/** A rectangle the block's words cover (for the watermark's layout). */
export interface HeadRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Draws the head block of `head` in `g`. `outline` (a colour) draws every word with a line of that colour around it: the
 * preview over the picture. Returns the rectangle its words cover (zero-sized when it drew nothing).
 */
export function drawHead(ctx: CanvasRenderingContext2D, head: HeadFrame, frame: HeadGeometry, outline?: string): HeadRect {
  const g = partsColumn(head, frame); // --- heavy-rules ---
  const rect: HeadRect = { x: g.x0, y: g.base, width: 0, height: 0 };
  if (!headHasWords(head)) return rect;
  const k = g.k;
  const ink = head.ink;
  const lay = headLayout(ctx, head, g);
  let top = g.base;
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.lineJoin = "round";
  const say = (text: string, x: number, y: number, tabular = false, align: "left" | "right" = "left") => {
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = Math.max(2, 7 * k);
      ctx.textAlign = align;
      ctx.strokeText(text, x, y);
    }
    if (tabular) fillTabular(ctx, text, x, y, align);
    else {
      ctx.textAlign = align;
      ctx.fillText(text, x, y);
    }
  };
  // --- heavy-rules --- a verdict that slides in: the whole block rises into its place, cut off at its lower edge
  const slide = head.verdict?.slide ? 1 - Math.max(0, Math.min(1, head.verdict.alpha ?? 1)) : 0;
  if (slide > 0) {
    ctx.beginPath();
    ctx.rect(g.x0 - HEAD.margin * k, g.base - 4 * HEAD_SLIDE.rise * k, g.x1 - g.x0 + 2 * HEAD.margin * k, (4 * HEAD_SLIDE.rise + HEAD_SLIDE.edge) * k);
    ctx.clip();
    ctx.translate(0, slide * HEAD_SLIDE.rise * k);
  }
  // the right side: the numeral on the baseline, its unit after it, its label above
  if (head.counter) {
    const c = head.counter;
    let unitWidth = 0;
    if (c.unit) {
      ctx.font = unitFont(k);
      unitWidth = ctx.measureText(c.unit).width + HEAD.unitGap * k;
      ctx.fillStyle = ink.quiet;
      say(c.unit, g.x1, g.base, false, "right");
    }
    ctx.font = numeralFont(k);
    ctx.fillStyle = ink.text;
    const grow = 1 + HEAD_TICK.step * Math.max(0, Math.min(1, head.tick ?? 0));
    if (grow > 1) {
      // the tick: the numeral a step larger from its own right end and about its middle height (to the left into its reserve,
      // up and down by half the step: grown from the baseline it touched the label over it)
      ctx.save();
      ctx.translate(g.x1 - unitWidth, g.base + 0.5 * (grow - 1) * HEAD_TICK.cap * HEAD.numeral * k);
      ctx.scale(grow, grow);
      say(c.value, 0, 0, !outline, "right");
      ctx.restore();
    } else say(c.value, g.x1 - unitWidth, g.base, !outline, "right");
    top = Math.min(top, g.base - 0.76 * HEAD.numeral * k);
    if (c.label) {
      ctx.font = labelFont(k);
      ctx.fillStyle = ink.quiet;
      say(c.label, g.x1, g.base - HEAD.labelRise * k, false, "right");
      if (c.swatch) {
        // the side's square before its label, sitting on the label's baseline
        const side = HEAD_LABEL_SWATCH.side * HEAD.label * k;
        ctx.fillStyle = c.swatch;
        ctx.fillRect(g.x1 - ctx.measureText(c.label).width - HEAD_LABEL_SWATCH.gap * HEAD.label * k - side, g.base - HEAD.labelRise * k - side, side, side);
      }
      top = Math.min(top, g.base - (HEAD.labelRise + HEAD.label) * k);
    }
  } else if (head.note) {
    ctx.font = labelFont(k);
    ctx.fillStyle = ink.quiet;
    let note = head.note;
    const room = 0.45 * (g.x1 - g.x0);
    if (ctx.measureText(note).width > room) note = cutLine(ctx, note, room);
    say(note, g.x1, g.base, false, "right");
    top = Math.min(top, g.base - HEAD.label * k);
  }
  // the left side: the verdict, or the hook, its last line on the baseline
  if (lay.lines.length > 0) {
    ctx.globalAlpha *= Math.max(0, Math.min(1, lay.verdict ? (head.verdict?.slide ? 1 : (head.verdict?.alpha ?? 1)) : (head.hookAlpha ?? 1)));
    ctx.font = clipFont(lay.size, 600);
    const step = (lay.parts ? HEAD_PARTS.leading : HEAD.leading) * lay.size;
    const first = g.base - (lay.lines.length - 1) * step;
    let x = g.x0;
    if (lay.swatch > 0 && head.verdict?.swatch) {
      ctx.fillStyle = head.verdict.swatch;
      ctx.fillRect(x, first - lay.swatch - 0.1 * lay.size, lay.swatch, lay.swatch);
      x += lay.swatch + 26 * k;
    }
    ctx.fillStyle = ink.text;
    if (lay.parts) {
      // --- heavy-rules --- each side's square, then its words
      lay.parts.forEach((line, i) => {
        const y = first + i * step;
        runParts(ctx, line, lay.size, (part, square, words) => {
          if (part.swatch) {
            ctx.fillStyle = part.swatch;
            ctx.fillRect(g.x0 + square, y - HEAD_PARTS.rise * lay.size, HEAD_PARTS.side * lay.size, HEAD_PARTS.side * lay.size);
            ctx.fillStyle = ink.text;
          }
          say(part.text, g.x0 + words, y);
        });
      });
    } else for (let i = 0; i < lay.lines.length; i++) say(lay.lines[i], i === 0 || head.verdict?.slide ? x : g.x0, first + i * step); // (--- heavy-rules --- a fight's: the names stand under each other, clear of the square)
    top = Math.min(top, first - 0.76 * lay.size);
    if (head.sub && !lay.verdict) {
      // the quiet line over the hook's first line: on two lines when one does not hold it, the last nearest the hook
      const y = first - 0.86 * lay.size - 14 * k;
      const step = HEAD_SUB_LEADING * HEAD.label * k;
      const lines = headSubLines(ctx, head.sub, lay.leftWidth, k, g.top !== undefined && y - step - HEAD.label * k < g.top ? 1 : 2);
      ctx.font = labelFont(k);
      ctx.fillStyle = ink.quiet;
      for (let i = 0; i < lines.length; i++) say(lines[i], g.x0, y - (lines.length - 1 - i) * step);
      top = Math.min(top, y - (lines.length - 1) * step - HEAD.label * k);
    }
  } else if (head.sub && !head.verdict) {
    // no hook: the quiet line stands in its place, its last line on the baseline
    const step = HEAD_SUB_LEADING * HEAD.label * k;
    const lines = headSubLines(ctx, head.sub, lay.leftWidth, k);
    ctx.globalAlpha *= Math.max(0, Math.min(1, head.hookAlpha ?? 1));
    ctx.font = labelFont(k);
    ctx.fillStyle = ink.quiet;
    for (let i = 0; i < lines.length; i++) say(lines[i], g.x0, g.base - (lines.length - 1 - i) * step);
    top = Math.min(top, g.base - (lines.length - 1) * step - HEAD.label * k);
  }
  ctx.restore();
  rect.y = top;
  rect.width = g.x1 - g.x0;
  rect.height = g.base + 0.2 * HEAD.unit * k - top;
  return rect;
}
