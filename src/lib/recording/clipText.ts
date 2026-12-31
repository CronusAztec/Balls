/*
 * --- plate-redesign --- The type of a clip, pure: the two faces every canvas word is set in, the font strings, tabular
 * figures and the fit rules (shrink in steps, wrap to two lines). No DOM: a caller hands the context it measures with, so
 * the compositor (recorder.ts), the loop HUD, the edge text and the head block draw with it and Node tests it
 * (tests/clipType.test.ts). components/simulator/clipType.ts is the renderers' door to it and adds the loader that says
 * when the faces are in.
 *
 * The faces (src/app/globals.css, src/app/fonts.ts): "Archivo" at its normal width for anything read as a label, and
 * "Archivo Clip", the same files pinned to the narrow width, for the words and numerals inside a clip (a canvas cannot ask
 * for a width in its font shorthand in every browser). After them the normal width and a plain sans, for a frame drawn
 * before the files are in (the tests, a worker).
 */

/** The family names, as src/app/fonts.ts declares them. */
export const TEXT_FAMILY = "Archivo";
export const CLIP_FAMILY = "Archivo Clip";

/** The stacks a canvas font string ends in. */
export const TEXT_STACK = `"${TEXT_FAMILY}", sans-serif`;
export const CLIP_STACK = `"${CLIP_FAMILY}", "${TEXT_FAMILY}", sans-serif`;

/** A canvas font string in the narrow face: the words and numerals inside a clip (weight 600 unless given). */
export function clipFont(size: number, weight: number | string = 600): string {
  return `${weight} ${size}px ${CLIP_STACK}`;
}

/** A canvas font string in the normal width: labels and small lines (weight 500 unless given). */
export function textFont(size: number, weight: number | string = 500): string {
  return `${weight} ${size}px ${TEXT_STACK}`;
}

/** What the fit rules need of a context. */
export type ClipMeasurer = Pick<CanvasRenderingContext2D, "font" | "measureText">;

/** The width of `text` in `font` (the context's font is left set to it). */
export function clipWidth(ctx: ClipMeasurer, text: string, font: string): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

/* ------------------------------------------------------------------ tabular figures */

const isDigit = (code: number) => code >= 48 && code <= 57;
/** The widest digit of each font (measured once a font): the cell every digit of a tabular line takes. */
const cells = new Map<string, number>();

/** The cell of a digit in the context's current font. */
export function tabularCell(ctx: ClipMeasurer): number {
  const font = ctx.font;
  let cell = cells.get(font);
  if (cell === undefined) {
    cell = 0;
    for (let d = 0; d <= 9; d++) cell = Math.max(cell, ctx.measureText(String(d)).width);
    if (cells.size > 96) cells.clear();
    cells.set(font, cell);
  }
  return cell;
}

/** Forgets the measured cells (the faces came in: a cell measured in the fallback is wrong). */
export function resetTabularCells(): void {
  cells.clear();
}

/** The width of `text` in the context's font with every digit in a cell as wide as the widest digit (the runs between digits measured whole). */
export function tabularWidth(ctx: ClipMeasurer, text: string): number {
  const cell = tabularCell(ctx);
  let w = 0;
  let run = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i < text.length && !isDigit(text.charCodeAt(i))) continue;
    if (i > run) w += ctx.measureText(text.slice(run, i)).width;
    if (i < text.length) w += cell;
    run = i + 1;
  }
  return w;
}

/**
 * Draws `text` at (x, y) in the context's font with tabular figures: every digit centred in a cell as wide as the widest, so
 * a ticking number never moves its neighbours. `align` is where x lies in the line. Returns the width drawn.
 */
export function fillTabular(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, align: "left" | "center" | "right" = "left"): number {
  const cell = tabularCell(ctx);
  const w = tabularWidth(ctx, text);
  const before = ctx.textAlign;
  ctx.textAlign = "left";
  let left = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  let run = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i < text.length && !isDigit(text.charCodeAt(i))) continue;
    if (i > run) {
      const part = text.slice(run, i);
      ctx.fillText(part, left, y);
      left += ctx.measureText(part).width;
    }
    if (i < text.length) {
      const digit = text[i];
      ctx.fillText(digit, left + (cell - ctx.measureText(digit).width) / 2, y);
      left += cell;
    }
    run = i + 1;
  }
  ctx.textAlign = before;
  return w;
}

/* ------------------------------------------------------------------ fit */

/**
 * The biggest size from `from` down to `floor` in steps of `step` at which `text` is no wider than `maxWidth` in
 * `font(size)`; `floor` when it fits at none (the caller wraps or shrinks further).
 */
export function fitSteps(ctx: ClipMeasurer, text: string, font: (size: number) => string, from: number, floor: number, step: number, maxWidth: number): number {
  const down = Math.max(1e-6, step);
  for (let size = from; size > floor + 1e-9; size -= down) if (clipWidth(ctx, text, font(size)) <= maxWidth) return size;
  return floor;
}

/** `text` broken at its spaces into lines no wider than `maxWidth` in the context's font (a word wider than that keeps a line of its own). */
export function wrapWords(ctx: ClipMeasurer, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(next).width <= maxWidth) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * `text` on one line when it fits `maxWidth` in the context's font, else on the two most even lines its words allow that
 * both fit; null when no break into two fits (one word, or too many words for two lines). `sides`: names joined with " + ",
 * which break after a plus only, so that no name stands on two lines.
 */
export function wrapTwo(ctx: ClipMeasurer, text: string, maxWidth: number, sides = false): string[] | null {
  const one = text.replace(/\s+/g, " ").trim();
  if (!one) return [];
  if (ctx.measureText(one).width <= maxWidth) return [one];
  const words = sides ? one.split(" + ").map((name, i, all) => (i < all.length - 1 ? `${name} +` : name)) : one.split(" ");
  let best: string[] | null = null;
  let bestWidth = Infinity;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(" ");
    const b = words.slice(k).join(" ");
    const w = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
    if (w <= maxWidth && w < bestWidth) {
      bestWidth = w;
      best = [a, b];
    }
  }
  return best;
}

/** The characters of `text` as a reader counts them: an emoji of several code points, or a letter with its accent, is one. */
export function characters(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (part) => part.segment);
  return Array.from(text);
}

/** A script written without spaces between its words: a line of it may break after any character. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
/** What never starts a line in those scripts: a closing mark, a stop, a long vowel or a small kana. */
const NO_LINE_START = /^[\p{Pe}\p{Pf}\p{Po}ーぁぃぅぇぉっゃゅょァィゥェォッャュョ々]/u;

/**
 * Words with no space to break at (Japanese, Chinese, Thai) on two lines that both fit `maxWidth` in the context's font,
 * the break nearest the middle; null for a text of any other script, or when two lines do not hold it.
 */
function breakUnspaced(ctx: ClipMeasurer, text: string, maxWidth: number): string[] | null {
  if (!UNSPACED.test(text)) return null;
  const chars = characters(text);
  const middle = chars.length / 2;
  const order = chars.map((_, i) => i).slice(1).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  for (const at of order) {
    if (NO_LINE_START.test(chars[at])) continue;
    const lines = [chars.slice(0, at).join("").trim(), chars.slice(at).join("").trim()];
    if (lines.every((line) => line && ctx.measureText(line).width <= maxWidth)) return lines;
    if (Math.abs(at - middle) > 3) break; // (away from the middle one line only gets longer)
  }
  return null;
}

/** `text` cut to whole characters so that it fits `maxWidth` with an ellipsis at its end. */
export function cutLine(ctx: ClipMeasurer, text: string, maxWidth: number): string {
  const chars = characters(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join("").trimEnd()}…`).width > maxWidth) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

/** What `fitLines()` found: the size and the lines at it. */
export interface ClipFit {
  size: number;
  lines: string[];
}

/**
 * The rule of a line of words in a clip: at `one` when it fits one line of `maxWidth`; else from `two` down to `floor` in
 * steps of `step` on up to two lines; past the floor it shrinks on (never under 55 % of the floor), and words that still
 * do not fit two lines keep two lines, the second ending in an ellipsis. No line is ever wider than `maxWidth`: a text
 * without spaces breaks between its characters, and a word too long for its line goes on in the next. `sides`: as in `wrapTwo()`.
 */
export function fitLines(ctx: ClipMeasurer, text: string, font: (size: number) => string, one: number, two: number, floor: number, step: number, maxWidth: number, sides = false): ClipFit {
  const words = text.replace(/\s+/g, " ").trim();
  if (!words || !(maxWidth > 0)) return { size: one, lines: words ? [words] : [] };
  if (clipWidth(ctx, words, font(one)) <= maxWidth) return { size: one, lines: [words] };
  const down = Math.max(1e-6, step);
  let size = two;
  for (;;) {
    ctx.font = font(size);
    const lines = wrapTwo(ctx, words, maxWidth, sides) ?? breakUnspaced(ctx, words, maxWidth);
    if (lines) return { size, lines };
    if (size <= floor + 1e-9) break;
    size = Math.max(floor, size - down);
  }
  const least = 0.55 * floor;
  for (size = floor * 0.94; size >= least; size *= 0.94) {
    ctx.font = font(size);
    const lines = wrapTwo(ctx, words, maxWidth, sides) ?? breakUnspaced(ctx, words, maxWidth);
    if (lines) return { size, lines };
  }
  // (names too long for whole ones on two lines at any size: they break as any words do)
  if (sides) return fitLines(ctx, text, font, one, two, floor, step, maxWidth);
  ctx.font = font(least);
  // the first line: the words that fit, or as many characters of a word wider than a line; the second: the rest, cut
  const first = wrapWords(ctx, words, maxWidth)[0];
  let head = first;
  if (ctx.measureText(first).width > maxWidth) {
    const chars = characters(first);
    while (chars.length > 1 && ctx.measureText(chars.join("")).width > maxWidth) chars.pop();
    head = chars.join("");
  }
  const rest = words.slice(head.length).trim();
  if (!rest) return { size: least, lines: [head] };
  return { size: least, lines: [head, ctx.measureText(rest).width <= maxWidth ? rest : cutLine(ctx, rest, maxWidth)] };
}

/* ------------------------------------------------------------------ a verdict's words */

/** Pictographs and their joiners: no emoji in a clip's words. */
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu;

/** `text` without emoji, its spaces collapsed. */
export function stripEmoji(text: string): string {
  return text.replace(EMOJI, "").replace(/\s+/g, " ").trim();
}

/**
 * A line with a capital first letter, past any mark before it ("¿conseguirá salir?" is "¿Conseguirá salir?"). A line that
 * starts with a number is left as it is ("7 rings, one ball"), and so is one that starts with a factor ("x2 x4 x8").
 */
export function capitalFirst(text: string, locale?: string): string {
  const at = text.search(/[\p{L}\p{N}]/u);
  if (at < 0 || !/\p{L}/u.test(String.fromCodePoint(text.codePointAt(at)!))) return text;
  if (/^x\d/.test(text.slice(at))) return text; // --- plate-redesign --- (a multiplier, not a word)
  const letter = String.fromCodePoint(text.codePointAt(at)!);
  let upper: string;
  try {
    upper = letter.toLocaleUpperCase(locale);
  } catch {
    upper = letter.toUpperCase();
  }
  return upper === letter ? text : text.slice(0, at) + upper + text.slice(at + letter.length);
}

/**
 * A line in sentence case: words set all in capitals ("ESCAPED!", "GAME OVER") become "Escaped!", "Game over"; a line
 * with a lower-case letter in it is left as its author wrote it (a name, "9 Gerald made it home").
 */
export function sentenceCase(text: string, locale?: string): string {
  const letters = text.replace(/[^\p{L}]/gu, "");
  if (!letters) return text;
  let upper: string;
  let lower: string;
  try {
    upper = text.toLocaleUpperCase(locale);
    lower = text.toLocaleLowerCase(locale);
  } catch {
    upper = text.toUpperCase();
    lower = text.toLowerCase();
  }
  if (text !== upper || text === lower) return text;
  const at = lower.search(/\p{L}/u);
  return at < 0 ? lower : lower.slice(0, at) + upper.charAt(at) + lower.slice(at + 1);
}

/**
 * A verdict as a clip says it: no emoji, sentence case, and a full stop in place of an exclamation mark ("ESCAPED!" is
 * "Escaped."); a line that ends in no stop gets one, a question keeps its mark.
 */
export function verdictWords(text: string, locale?: string): string {
  let words = sentenceCase(stripEmoji(text), locale).replace(/\s*[!¡]+/g, (mark, at: number, all: string) => (at + mark.length >= all.length ? "." : ""));
  words = words.replace(/\s+/g, " ").trim();
  if (!words) return "";
  return /[.?…:]$/.test(words) ? words : `${words}.`;
}

/** A line under a verdict, or a counter's words: no emoji, sentence case kept as written, no exclamation mark. */
export function plainWords(text: string, locale?: string): string {
  return sentenceCase(stripEmoji(text), locale).replace(/\s*[!¡]+/g, "").replace(/\s+/g, " ").trim();
}
