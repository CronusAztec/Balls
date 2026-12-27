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
 * both fit; null when no break into two fits (one word, or too many words for two lines).
 */
export function wrapTwo(ctx: ClipMeasurer, text: string, maxWidth: number): string[] | null {
  const one = text.replace(/\s+/g, " ").trim();
  if (!one) return [];
  if (ctx.measureText(one).width <= maxWidth) return [one];
  const words = one.split(" ");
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

/** What `fitLines()` found: the size and the lines at it. */
export interface ClipFit {
  size: number;
  lines: string[];
}

/**
 * The rule of a line of words in a clip: at `one` when it fits one line of `maxWidth`; else from `two` down to `floor` in
 * steps of `step` on up to two lines; past the floor it shrinks on (never under 55 % of the floor), and words that still
 * do not fit two lines keep two lines, the second ending in an ellipsis.
 */
export function fitLines(ctx: ClipMeasurer, text: string, font: (size: number) => string, one: number, two: number, floor: number, step: number, maxWidth: number): ClipFit {
  const words = text.replace(/\s+/g, " ").trim();
  if (!words || !(maxWidth > 0)) return { size: one, lines: words ? [words] : [] };
  if (clipWidth(ctx, words, font(one)) <= maxWidth) return { size: one, lines: [words] };
  const down = Math.max(1e-6, step);
  let size = two;
  for (;;) {
    ctx.font = font(size);
    const lines = wrapTwo(ctx, words, maxWidth);
    if (lines) return { size, lines };
    if (size <= floor + 1e-9) break;
    size = Math.max(floor, size - down);
  }
  const least = 0.55 * floor;
  for (size = floor * 0.94; size >= least; size *= 0.94) {
    ctx.font = font(size);
    const lines = wrapTwo(ctx, words, maxWidth);
    if (lines) return { size, lines };
  }
  ctx.font = font(least);
  const all = wrapWords(ctx, words, maxWidth);
  let last = all[1] ?? "";
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1).trimEnd();
  return { size: least, lines: all.length > 2 ? [all[0], `${last}…`] : all };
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
 * starts with a number is left as it is ("7 rings, one ball").
 */
export function capitalFirst(text: string, locale?: string): string {
  const at = text.search(/[\p{L}\p{N}]/u);
  if (at < 0 || !/\p{L}/u.test(String.fromCodePoint(text.codePointAt(at)!))) return text;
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
