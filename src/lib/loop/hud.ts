import type { ModeId } from "@/lib/physics/types";
import { badgeMetrics, badgeZone, exportSquare } from "@/lib/watermark/layout";
import { TEXT_STACK } from "@/lib/recording/clipText"; // --- plate-redesign --- (the clip's faces: the loop HUD's lines keep the width their layout was made for)
import { hudPluralText } from "./hudPlural"; // --- ellipse-foci --- (a counter's plural forms)
import { waveTankTitleAlpha, type WaveTankTitleView } from "@/lib/physics/waveTank"; // --- wave-chapters --- (round two, B8)

/*
 * --- loop-foundation --- The loop HUD, in the style of the loop clips: a bold lowercase title at about 16 % of the frame's
 * height, an optional grey subtitle under a thin grey rule, and at most one counter – amber (#f2c46a), grey on a light page –
 * at about 85 %. The recording compositor draws it into every export frame (`drawRecordingFrame()` in lib/recording/recorder.ts:
 * the page recorder, the fast export and through it the batch render), at export resolution, so the clips carry it in their
 * pixels; the live canvas previews it around the ring (`loopHudLiveLayout()`). In a portrait export the title and the counter
 * sit in the bars above and below the arena's square, clear of the watermark's badge (which stays inside the square); a square or
 * landscape export has no such bars, so its picture makes room for them (`loopHudRoom()`).
 *
 * The words: the settings' own title and subtitle, else the mode's (`LOOP_HUD_MODE_TEXT`, translated under `LoopHud`; any other
 * mode's title is its name). The counter is the mode's (`loopHudCount()`: Grow's bounces in the current cycle).
 *
 * --- colour-sort --- Colour Sort counts its sorted balls ("n / 360 sorted"); while its remix runs there is no count and the
 * counter's line shows the spec's `alt` words instead ("mixing again").
 */

export const LOOP_HUD_AMBER = "#f2c46a";
/** The subtitle and the rule (on a dark page and on a light one), the counter on a light page, the title on a light page. */
export const LOOP_HUD_GREY = "#9a9a9a";
export const LOOP_HUD_GREY_LIGHT = "#6e6e6e";
export const LOOP_HUD_TITLE_DARK = "#141414";
/** Where the title's and the counter's lines are centred, as a share of the frame's height. */
export const LOOP_HUD_TITLE_Y = 0.16;
export const LOOP_HUD_COUNTER_Y = 0.85;

/** What one frame of the HUD shows (texts already resolved and lowercased; "" leaves a line out). */
export interface LoopHudFrame {
  title: string;
  subtitle: string;
  counter: string;
  /** A light page: a dark title and a grey counter. */
  light: boolean;
  /** --- chaos-fan --- The counter line is a state label (the chaos fan's "running forwards"): grey, not amber. */
  counterGrey?: boolean;
  /** --- phase-spiral --- A thin bar under the counter filled to this share (0–1; Metronomes & Polyrhythms' "in line 87%"); none when left out. */
  bar?: number;
  /** --- drawing-machine --- The harmonograph's paper style: a cream serif title and an italic serif subtitle (the counter stays sans). */
  serif?: boolean;
  /** --- drawing-machine --- The counter in tabular digits (every digit as wide as the widest): a ticking "year 3.1" never jitters. */
  tabular?: boolean;
  /** --- low-findings-2 --- The spec's `topBand`: the title block stacks under the mode's own band. */
  topBand?: number;
  /** --- wave-chapters --- (round two, B8) The title's light (0–1; missing: full): Wave Tank's title dims away from its chapter. */
  titleAlpha?: number;
  /** --- hud-room --- How much of the exported square the picture takes (`loopHudRoom()`; missing: the lines lie over the square, as `loopHudLayout()` places them). */
  picture?: number;
}

/** The HUD's static words for a page: the title, the subtitle and the counter's template ("{count} bounces"). */
export interface LoopHudSpec {
  title: string;
  subtitle: string;
  counter: string;
  light: boolean;
  /** --- colour-sort --- The counter's line while the mode has no count (Colour Sort's remix: "mixing again"); absent: no line then. */
  alt?: string;
  /** --- bead-hoops --- The page's language: the counter's decimals in its style on the live canvas too ("0,13" in Polish). */
  locale?: string;
  /** --- chaos-fan --- The state labels a run's counter line may show instead of a count (`LoopHudState`), by state. */
  states?: Readonly<Record<string, string>>;
  /** --- land-claim-pyramid --- The counter in grey instead of amber (Land Claim's pyramid: the clip's grey "1144 blocks"). */
  counterGrey?: boolean;
  /** --- drawing-machine --- The title and the subtitle in serif (the harmonograph's: a cream bold title, an italic subtitle). */
  serif?: boolean;
  /**
   * --- low-findings-2 --- A band of the mode's own at the top of the exported square, a share of its side (Land Claim's HUD band
   * with its title, counters and bars): the HUD's title, rule and subtitle stack under it wherever they would cover it.
   */
  topBand?: number;
  /**
   * --- low-findings-2 --- Classic's Ring Escape with its Time in ring on: the counter is the time in the ring ("ring 3: 1.4 s",
   * "out in 11.2 s" once out), from these two templates (`{ring}`, `{time}`) and the run's ring timer (`LoopHudRingTime`).
   */
  ringTimer?: { ring: string; out: string };
  /**
   * --- wave-chapters --- (B-g4 review) The title is the visitor's own (URL `lht`), not the mode's: a chapter's light (Wave Tank's
   * title dimmed away from the double slit) leaves it full. The page sets it with the title; missing: the mode's own title.
   */
  customTitle?: boolean;
  /**
   * --- plate-redesign --- The house look's words when no title was typed: the mode's default hook (the message
   * `ClipHooks.<modeId>`; "" for a mode that has none: no hook) and the quiet line over it (a typed subtitle, or ""). The
   * page sets it only while the title is the mode's own; missing: a title was typed, and the house look shows the title
   * and the subtitle (`loopHudHouseWords()`). `title` is for a page that sets `house` always: the title the visitor
   * typed ("" or missing: none), which then is the hook, over it the typed subtitle alone. The other looks never read it:
   * they keep their loop words.
   */
  house?: { hook: string; sub: string; title?: string };
}

/**
 * --- plate-redesign --- The house look's question without the loop HUD (`clipHook`, lib/loop/loopSettings.ts): the words of
 * `LoopHudSpec.house` and the page's language. The canvas hands them to the head block in every frame; the loop HUD's counter,
 * its lines and its room are not asked for.
 */
export interface HouseHookSpec {
  hook: string;
  sub: string;
  title?: string;
  locale?: string;
}
/** What the head block says for it: `loopHudHouseWords()` with a title that is always shown. */
export function houseHookWords(spec: HouseHookSpec): { hook: string; sub: string; alpha: number } {
  return loopHudHouseWords({ title: spec.title ?? "", subtitle: spec.sub, house: spec }, { title: spec.title ?? "", subtitle: spec.sub });
}

// --- second-opening ---
/** The words of a clip that opens with another line: as if `title` had been typed, and nothing else of them. */
export function withOpeningLine(spec: LoopHudSpec, title: string): LoopHudSpec {
  const { house, ...words } = spec;
  return { ...words, title, customTitle: true, ...(house ? { house: { ...house, title } } : {}) };
}
// --- end second-opening ---

/**
 * --- plate-redesign --- What the house look's head block says for a loop HUD: the hook, the quiet line over it and how
 * strong the hook is. A typed title wins (it is the hook, with the subtitle, while the HUD's own frame shows them: `shown`
 * is the frame's title, subtitle and title alpha); with none, the mode's default hook at full strength, or nothing for a
 * mode without one. The lines come back as they were written (the loop HUD's own are lower case), with single spaces.
 * The quiet line is a subtitle the visitor typed, never the mode's own: with `house` the page hands the typed subtitle
 * alone, and with `house.title` (the typed title) the same holds over a typed hook. Without `house` (a page that hands a
 * typed title the old way) the subtitle is the spec's, typed or the mode's own, as nothing tells them apart.
 */
export function loopHudHouseWords(spec: Pick<LoopHudSpec, "title" | "subtitle" | "house">, shown: { title: string; subtitle: string; titleAlpha?: number }): { hook: string; sub: string; alpha: number } {
  const plain = (line: string | undefined) => (line ?? "").replace(/\s+/g, " ").trim();
  const house = spec.house;
  if (house) {
    // (a typed title the page hands over with the typed subtitle alone: the mode's own subtitle is not said over it)
    const typed = plain(house.title);
    if (typed) return { hook: shown.title ? typed : "", sub: shown.title ? plain(house.sub) : "", alpha: shown.titleAlpha ?? 1 };
    return { hook: plain(house.hook), sub: plain(house.sub), alpha: 1 };
  }
  return { hook: shown.title ? plain(spec.title) : "", sub: shown.subtitle ? plain(spec.subtitle) : "", alpha: shown.titleAlpha ?? 1 };
}

/**
 * --- plate-redesign --- A loop subtitle as the head block's one quiet line: the break a visitor wrote (" / ", two lines in
 * the other looks) is said as a comma, unless the line before it already ends on a mark of its own ("first, / then" is
 * "first, then", never "first,, then").
 */
export function loopHudHouseLine(sub: string): string {
  const parts = ` ${sub} `.split(HUD_SUBTITLE_BREAK).map((part) => part.replace(/\s+/g, " ").trim()).filter(Boolean);
  let line = "";
  for (const part of parts) line = !line ? part : /[,;:.!?…]$/u.test(line) ? `${line} ${part}` : `${line}, ${part}`;
  return line;
}

/** Translation keys (namespace `LoopHud`) of the modes with words of their own; any other mode's title is its name. */
export const LOOP_HUD_MODE_TEXT: Readonly<Partial<Record<ModeId, { title: string; subtitle: string; counter: string; counterOne?: string /* --- bead-hoops --- (the counter of a run with one of its things) */ }>>> = {
  grow: { title: "growTitle", subtitle: "growSubtitle", counter: "growCounter" },
  starChords: { title: "starChordsTitle", subtitle: "starChordsSubtitle", counter: "starChordsCounter" }, // --- chord-stars ---
  hoops: { title: "hoopsTitle", subtitle: "hoopsSubtitle", counter: "hoopsCounter", counterOne: "hoopsCounterOne" }, // --- bead-hoops ---
  polyrhythm: { title: "polyrhythmTitle", subtitle: "polyrhythmSubtitle", counter: "polyrhythmCounter" }, // --- phase-spiral --- (the counter: the in-line meter)
  ellipseFoci: { title: "EllipseFoci.canvasTitle", subtitle: "EllipseFoci.canvasSubtitle", counter: "EllipseFoci.canvasPasses" }, // --- ellipse-foci --- (its own namespace)
  beatMachine: { title: "BeatMachine.canvasTitleMarbles", subtitle: "BeatMachine.canvasSubtitleMarbles", counter: "BeatMachine.canvasCounterMarbles" }, // --- beat-machine --- (the marble machine's; the page picks the variant's: beatMachineHudKeys())
  waveTank: { title: "WaveTank.canvasTitle", subtitle: "WaveTank.canvasSubtitle", counter: "WaveTank.sectionMany" }, // --- wave-tank --- (the page picks the source's words: waveTankHudKeys())
  brickRebuild: { title: "BrickRebuild.canvasTitle", subtitle: "BrickRebuild.canvasSubtitle", counter: "BrickRebuild.canvasCounter" }, // --- brick-rebuild --- (the smash's; the page picks the variant's: brickRebuildHudKeys())
};

// --- low-findings-2 ---
/**
 * Whether a Metronomes & Polyrhythms page plays the phase spiral its loop words describe ("each ring gains one lap on the
 * next", "watch the spiral straighten into one line"): harmonic rings, each one lap ahead of the next (the caption's test too).
 */
export function isPhaseSpiralPage(s: { prLayout?: string; prTempos?: string }): boolean {
  return s.prLayout === "rings" && s.prTempos === "harmonic";
}

/**
 * The loop HUD's word keys of `mode` on this page (`LOOP_HUD_MODE_TEXT`): Metronomes & Polyrhythms away from the phase spiral –
 * another layout, another tempo series – keeps only its in-line meter's counter (the title is then the mode's name, no subtitle).
 */
export function loopHudModeText(mode: ModeId, s: { prLayout?: string; prTempos?: string }): { title?: string; subtitle?: string; counter: string; counterOne?: string } | undefined {
  const keys = LOOP_HUD_MODE_TEXT[mode];
  if (keys && mode === "polyrhythm" && !isPhaseSpiralPage(s)) return { counter: keys.counter };
  return keys;
}
// --- end low-findings-2 ---

// --- chord-stars --- a counter toward a total ("stars closed 3/5") and a subtitle of two lines
/** A counter with the total it counts toward: the template's `{count}` and `{total}`. */
export interface LoopHudCount {
  count: number;
  total: number;
}
/** Where a subtitle breaks into its second line (the account's subtitles are one or two lines: "line one / line two"). */
export const HUD_SUBTITLE_BREAK = " / ";
/** A subtitle's lines: split at its first " / " (at most two, each trimmed; an empty half is left out). */
export function subtitleLines(subtitle: string): string[] {
  const at = subtitle.indexOf(HUD_SUBTITLE_BREAK);
  if (at < 0) return subtitle ? [subtitle] : [];
  return [subtitle.slice(0, at).trim(), subtitle.slice(at + HUD_SUBTITLE_BREAK.length).trim()].filter(Boolean);
}
/** The distance (font sizes) from a subtitle's first line to its second. */
export const HUD_SUBTITLE_LEADING = 1.2;
/** How far through Chord Stars' fade (0–1) its "stars closed" counter goes back to 0 (`loopHudCount()`). */
export const STAR_CHORDS_HUD_RESET = 0.5;
// --- end chord-stars ---

// --- ellipse-foci ---
/** The full message key of a LOOP_HUD_MODE_TEXT entry: under `LoopHud`, or – a key that names its namespace ("EllipseFoci.canvasTitle") – as it is. */
export function loopHudMessageKey(key: string): string {
  return key.includes(".") ? key : `LoopHud.${key}`;
}
// --- end ellipse-foci ---

/** The HUD's lines in a `width` × `height` frame (px): centres of the lines, font sizes, the rule and the widest a line may be. */
export interface LoopHudLayout {
  titleY: number;
  titleSize: number;
  ruleY: number;
  ruleWidth: number;
  subtitleY: number;
  subtitleSize: number;
  counterY: number;
  counterSize: number;
  maxWidth: number;
}

/**
 * The export frame's layout: the title centred at 16 % of the height, the counter at 85 %, sizes from the frame's shorter
 * side. Where the counter's line would reach the band of the watermark's badge (a square or landscape frame: the badge sits
 * at the bottom of the arena's square, which fills the height) it moves up just above it; in a portrait frame the counter is
 * in the bar under the square, far from the badge, and stays at 85 %.
 */
export function loopHudLayout(width: number, height: number, topBand = 0 /* --- low-findings-2 --- (a mode's own band: the title block stacks under it) */): LoopHudLayout {
  const w = Number.isFinite(width) && width > 0 ? width : 0;
  const h = Number.isFinite(height) && height > 0 ? height : 0;
  const unit = Math.min(w, h);
  const titleSize = Math.max(12, Math.round(0.07 * unit));
  const subtitleSize = Math.max(9, Math.round(0.032 * unit));
  const counterSize = Math.max(11, Math.round(0.058 * unit));
  const titleY = LOOP_HUD_TITLE_Y * h;
  const ruleY = titleY + 0.66 * titleSize;
  let counterY = LOOP_HUD_COUNTER_Y * h;
  if (w > 0 && h > 0) {
    const square = exportSquare(w, h);
    const zone = badgeZone(w, h, square);
    const badge = badgeMetrics(square.width);
    const badgeBottom = zone.y + zone.height - badge.inset;
    const badgeTop = badgeBottom - badge.height - badge.shadowPad;
    const half = HUD_LINE_HALF * counterSize;
    if (counterY + half > badgeTop && counterY - half < badgeBottom + badge.shadowPad) counterY = badgeTop - half - 0.25 * counterSize;
  }
  const layout: LoopHudLayout = {
    titleY,
    titleSize,
    ruleY,
    ruleWidth: Math.min(0.42 * w, 5 * titleSize),
    subtitleY: ruleY + 0.95 * subtitleSize,
    subtitleSize,
    counterY,
    counterSize,
    maxWidth: 0.86 * w,
  };
  // --- low-findings-2 --- a mode's own band at the top of the square: the title block under it where it would cover it (a
  // square or landscape frame; a portrait frame's title sits in the bar above the square and stays)
  if (topBand > 0 && w > 0 && h > 0) {
    const square = exportSquare(w, h);
    if (titleY + HUD_LINE_HALF * titleSize > square.y) stackLoopHudBelow(layout, square.y + topBand * square.height);
  }
  return layout;
}

// --- low-findings-2 ---
/** The gap between a mode's band and the title stacked under it, in title sizes. */
export const HUD_STACK_GAP = 0.25;

/**
 * Moves the title, the rule and the subtitle down so the title's line starts `HUD_STACK_GAP` under `y` (a mode's own band: Land
 * Claim's HUD); a layout whose title already sits lower, or that leaves the title out (−1), stays as it is. Changes `layout`.
 */
export function stackLoopHudBelow(layout: LoopHudLayout, y: number): LoopHudLayout {
  if (!(layout.titleY >= 0) || !Number.isFinite(y)) return layout;
  const shift = y + HUD_STACK_GAP * layout.titleSize - (layout.titleY - HUD_LINE_HALF * layout.titleSize);
  if (shift <= 0) return layout;
  layout.titleY += shift;
  if (layout.ruleY >= 0) layout.ruleY += shift;
  if (layout.subtitleY >= 0) layout.subtitleY += shift;
  return layout;
}

/**
 * How much of the exported square's side the stacked title block takes under a mode's band (the gap, the title, the rule and
 * the subtitle's lines at the export's sizes of a square frame): the room the mode's picture leaves for it (Land Claim's pyramid).
 */
export function loopHudStackShare(spec: Pick<LoopHudSpec, "title" | "subtitle">): number {
  if (!spec.title && !spec.subtitle) return 0;
  const title = 0.07;
  const subtitle = 0.032;
  const lines = subtitleLines(spec.subtitle).length;
  const titleBlock = (HUD_STACK_GAP + 2 * HUD_LINE_HALF) * title;
  if (lines === 0) return titleBlock;
  return (HUD_STACK_GAP + HUD_LINE_HALF + 0.66) * title + (0.95 + (lines - 1) * HUD_SUBTITLE_LEADING + HUD_LINE_HALF) * subtitle;
}
// --- end low-findings-2 ---

// --- hud-room ---
/** Where a square or landscape export frame puts the picture's square (its scale and the y of its centre) and the HUD's lines around it. */
export interface LoopHudRoom {
  scale: number;
  centerY: number;
  layout: LoopHudLayout;
}

/** The modes whose picture is one round or square field and nothing beside it (no counter or title of their own at the square's edges): the HUD's lines may use the margins around it. */
export const LOOP_HUD_MARGIN_MODES: readonly ModeId[] = ["grow", "starChords", "hoops", "polyrhythm", "ellipseFoci", "beatMachine", "waveTank", "brickRebuild", "perfectFit", "drawingMachine", "colourSort", "doublePendulum"];

/** The gap between the frame's edges, the HUD's lines and the picture, as a share of the frame's shorter side. */
const HUD_ROOM_GAP = 0.012;

/**
 * The room for the loop HUD in a frame without bars above and below the square (a square or landscape export; null for a portrait
 * one, whose lines sit in its bars): the title block above the picture and the counter's line below it, the picture moved and, where
 * its own margins are too thin, made as much smaller as the lines need – they lay over the arena. `frame.picture` is the picture's
 * height as a share of the square's side, about the square's centre (1: all of it; missing: null, not measured). The counter's line keeps its room while the frame has no counter, so the picture never moves in a clip.
 */
export function loopHudRoom(width: number, height: number, frame: LoopHudFrame): LoopHudRoom | null {
  const picture = frame.picture ?? 0;
  if (!(picture > 0) || !(width > 0) || !(height > 0) || height > width || (!frame.title && !frame.subtitle && !frame.counter)) return null;
  const unit = height;
  const gap = HUD_ROOM_GAP * unit;
  const titleSize = 0.06 * unit;
  const subtitleSize = 0.032 * unit;
  const counterSize = 0.046 * unit;
  const lines = subtitleLines(frame.subtitle).length;
  // the title block from its line's top edge: the title's line, the rule and the subtitle's lines
  const ruleAt = (HUD_LINE_HALF + 0.66) * titleSize;
  const block = lines === 0 ? 2 * HUD_LINE_HALF * titleSize : ruleAt + (0.95 + (lines - 1) * HUD_SUBTITLE_LEADING + HUD_LINE_HALF) * subtitleSize;
  const above = 2 * gap + block;
  const below = 2.5 * gap + 2 * HUD_LINE_HALF * counterSize;
  const size = Math.min(1, picture) * unit;
  const scale = Math.min(1, (height - above - below) / size);
  const half = 0.5 * scale * size;
  const centerY = Math.max(above + half, Math.min(height - below - half, height / 2));
  const titleY = Math.max(gap, 0.5 * (centerY - half - block)) + HUD_LINE_HALF * titleSize; // (centred in a taller margin)
  const ruleY = titleY + 0.66 * titleSize;
  return {
    scale,
    centerY,
    layout: {
      titleY,
      titleSize,
      ruleY,
      ruleWidth: Math.min(0.42 * width, 5 * titleSize),
      subtitleY: ruleY + 0.95 * subtitleSize,
      subtitleSize,
      counterY: height - 0.7 * gap - HUD_LINE_HALF * counterSize, // (under the row of the watermark's badge)
      counterSize,
      maxWidth: 0.86 * width,
    },
  };
}

/** A frame of the HUD with the picture's share of the square the canvas measured (all of it when it measured none). */
export function withHudPicture(frame: LoopHudFrame | null, picture: number | undefined): LoopHudFrame | null {
  if (frame) frame.picture = picture ?? 1;
  return frame;
}
// --- end hud-room ---

/** Half a HUD line's height, in font sizes (the band a line covers around its centre). */
export const HUD_LINE_HALF = 0.6;

/** --- low-findings --- The smallest line the live preview draws (px); a margin that cannot hold its band leaves the line out. */
export const LIVE_HUD_MIN_SIZE = 10;

/**
 * The live canvas' layout: the title in the margin above the ring (below `insetTop`, the page's buttons), the counter in the
 * margin below it; the subtitle only where the margin holds both lines (ruleY / subtitleY are then −1 when it does not).
 * --- low-findings --- A margin thinner than the smallest line (`LIVE_HUD_MIN_SIZE` px, the em of its letters – a phone's
 * square canvas has no margin at all above the ring under the page's buttons) leaves that line out of the preview:
 * titleY (and the subtitle's) or counterY is then −1, and `drawLoopHud()` skips it – the line would sit on the ring. The
 * recorder lays the export frame out by `loopHudLayout()`, so the clips carry every line.
 */
export function loopHudLiveLayout(width: number, height: number, centerY: number, ring: number, insetTop = 0): LoopHudLayout {
  const base = loopHudLayout(width, height);
  const top = Math.max(0, centerY - ring - insetTop);
  const bottom = Math.max(0, height - (centerY + ring));
  const titleSize = Math.max(LIVE_HUD_MIN_SIZE, Math.min(base.titleSize, 0.5 * top));
  const subtitleSize = Math.max(8, Math.min(base.subtitleSize, 0.5 * titleSize));
  const counterSize = Math.max(LIVE_HUD_MIN_SIZE, Math.min(base.counterSize, 0.5 * bottom));
  const titleFits = top >= LIVE_HUD_MIN_SIZE;
  const counterFits = bottom >= LIVE_HUD_MIN_SIZE;
  const roomForSubtitle = titleFits && top >= 2.2 * titleSize + 2 * subtitleSize;
  const titleY = !titleFits ? -1 : insetTop + (roomForSubtitle ? 0.15 * top + 0.5 * titleSize : top / 2);
  const ruleY = roomForSubtitle ? titleY + 0.66 * titleSize : -1;
  return {
    ...base,
    titleY,
    titleSize,
    ruleY,
    ruleWidth: Math.min(0.42 * width, 5 * titleSize),
    subtitleY: roomForSubtitle ? ruleY + 0.95 * subtitleSize : -1,
    subtitleSize,
    counterY: counterFits ? centerY + ring + bottom / 2 : -1,
    counterSize,
  };
}

/** The rectangles (px) the HUD's lines may cover in a frame, for a line `textWidth` px wide at most (the watermark's tests). */
export function loopHudRects(layout: LoopHudLayout, width: number, subtitle: boolean, subtitleLineCount = 1 /* --- chord-stars --- */): { x: number; y: number; width: number; height: number }[] {
  const line = (y: number, size: number) => ({ x: (width - layout.maxWidth) / 2, y: y - HUD_LINE_HALF * size, width: layout.maxWidth, height: 2 * HUD_LINE_HALF * size });
  const out: { x: number; y: number; width: number; height: number }[] = [];
  if (layout.titleY >= 0) out.push(line(layout.titleY, layout.titleSize)); // --- low-findings --- (a line the live preview left out covers nothing)
  if (layout.counterY >= 0) out.push(line(layout.counterY, layout.counterSize));
  if (subtitle && layout.subtitleY >= 0) for (let i = 0; i < Math.max(1, subtitleLineCount); i++) out.push(line(layout.subtitleY + i * HUD_SUBTITLE_LEADING * layout.subtitleSize, layout.subtitleSize));
  return out;
}

/** The HUD's edges as bands of the frame (px): `top`, the lowest edge of the lines at the top; `bottom`, the counter's top edge. */
export interface LoopHudBands {
  top: number;
  bottom: number;
}

/**
 * The bands a frame of the HUD covers – the title (and the subtitle under it) along the top, the counter along the bottom;
 * −Infinity / Infinity for lines the frame leaves out. The live canvas reports them to the live watermark (watermark-
 * everywhere's `LiveHud`: a mode's title line is a top band), so its badge sits in the free band between them. Writes into `out`.
 */
export function loopHudBands(layout: LoopHudLayout, frame: LoopHudFrame, out: LoopHudBands = { top: -Infinity, bottom: Infinity }): LoopHudBands {
  out.top = -Infinity;
  out.bottom = Infinity;
  if (frame.title && layout.titleY >= 0) out.top = layout.titleY + HUD_LINE_HALF * layout.titleSize; // --- low-findings --- (left out: no band)
  if (frame.subtitle && layout.subtitleY >= 0) out.top = Math.max(out.top, layout.subtitleY + (subtitleLines(frame.subtitle).length - 1) * HUD_SUBTITLE_LEADING * layout.subtitleSize + HUD_LINE_HALF * layout.subtitleSize); // --- chord-stars --- (a second line lower)
  if (frame.counter && layout.counterY >= 0) out.bottom = layout.counterY - HUD_LINE_HALF * layout.counterSize;
  return out;
}

/** True for a light colour (relative luminance above one half): the HUD's dark-on-light colours. */
export function isLightColor(color: string | undefined | null): boolean {
  const m = typeof color === "string" ? /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim()) : null;
  if (!m) return false;
  const hex = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const n = parseInt(hex, 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return y > 0.5;
}

/** A HUD line as shown: one line, trimmed and lowercased in the page's language. */
export function hudText(text: string | undefined | null, locale?: string): string {
  if (typeof text !== "string") return "";
  const one = text.replace(/\s+/g, " ").trim();
  try {
    return one.toLocaleLowerCase(locale);
  } catch {
    return one.toLowerCase();
  }
}

/** The counter's line: the template with `{count}` replaced ("" without a count or a template) – --- chord-stars --- and `{total}`;
 * --- bead-hoops --- and `values`' placeholders. */
export function hudCounterText(template: string, count: number | LoopHudCount | null, locale?: string, values?: Readonly<Record<string, number>>, decimals?: number /* --- drawing-machine --- */): string {
  const value = typeof count === "number" || count === null ? count : count.count;
  if (!template || value === null || !Number.isFinite(value)) return "";
  let text = hudPluralText(template, Math.round(value), locale).replace("{count}", String(Math.round(value))); // (--- ellipse-foci --- the count's plural form first: "1 pass", "3 passes")
  if (count !== null && typeof count === "object" && Number.isFinite(count.total)) text = text.replace("{total}", String(Math.round(count.total))); // --- chord-stars ---
  if (values) for (const key in values) text = text.replace(`{${key}}`, hudNumber(values[key], locale, decimals)); // --- bead-hoops --- (--- drawing-machine --- a fixed number of decimals)
  return hudText(text, locale);
}

// --- bead-hoops ---
/** A counter with values besides `{count}` (Spinning Hoops: "{rate} turns a second · {count} of {total} beads up"). */
export interface LoopHudCounter {
  count: number;
  /** The template's other placeholders: a whole number as it is, any other with two decimals in the page's style. */
  values: Readonly<Record<string, number>>;
  /** --- drawing-machine --- Every value with exactly this many decimals instead, whole numbers too ("year 8.0"). */
  decimals?: number;
}

const hudNumberFormats = new Map<string, Intl.NumberFormat>();
/** A HUD value: a whole number as it is, any other with two decimals ("0.13"; with a language its separator: "0,13"). */
export function hudNumber(value: number, locale?: string, decimals?: number /* --- drawing-machine --- */): string {
  if (!Number.isFinite(value)) return "";
  if (decimals !== undefined) return hudFixed(value, decimals, locale); // --- drawing-machine ---
  if (Number.isInteger(value)) return String(value);
  if (!locale) return value.toFixed(2);
  let format = hudNumberFormats.get(locale);
  if (!format) {
    try {
      format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
    } catch {
      return value.toFixed(2);
    }
    hudNumberFormats.set(locale, format);
  }
  return format.format(value);
}

// --- drawing-machine ---
const hudFixedFormats = new Map<string, Intl.NumberFormat>();
/** A HUD value with exactly `decimals` decimals (0–6), in the page's style when a language is given ("8.0", "8,0"). */
export function hudFixed(value: number, decimals: number, locale?: string): string {
  if (!Number.isFinite(value)) return "";
  const d = Number.isFinite(decimals) ? Math.max(0, Math.min(6, Math.round(decimals))) : 0;
  if (!locale) return value.toFixed(d);
  const key = `${locale}|${d}`;
  let format = hudFixedFormats.get(key);
  if (!format) {
    try {
      format = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
    } catch {
      return value.toFixed(d);
    }
    hudFixedFormats.set(key, format);
  }
  return format.format(value);
}
// --- end drawing-machine ---

/** The hoops' counter, reused every frame: the beads up, the spin (turns a second) and the hoop count. */
const HOOPS_COUNTER = { count: 0, values: { rate: 0, total: 0 } };
// --- end bead-hoops ---

// --- chaos-fan ---
/** A state instead of a count (the Double Pendulum's chaos fan: "forwards" / "backwards"), shown by its label (`LoopHudSpec.states`), in grey. */
export interface LoopHudState {
  state: string;
}
// --- low-findings-2 ---
/** Classic's time in the ring for the counter (Ring Escape): the ring the run is in, of how many, the seconds in it, and out yet. */
export interface LoopHudRingTime {
  ringSec: number;
  ring: number;
  rings: number;
  out: boolean;
}
/** The ring time, reused every frame. */
const RING_TIME: LoopHudRingTime = { ringSec: 0, ring: 1, rings: 0, out: false };
// --- wave-chapters --- (round two, B8)
/** A counter (or none) with the title's light: Wave Tank's section label while its title is dimmed (`waveTankTitleAlpha()`). */
export interface LoopHudTitled {
  count: number | null;
  titleAlpha: number;
}
/** Wave Tank's label and title light, reused every frame. */
const WAVE_TANK_TITLED: LoopHudTitled = { count: null, titleAlpha: 1 };
const ringTimeFormats = new Map<string, Intl.NumberFormat>();
/** Seconds with one decimal, in the page's style ("1.4"; "1,4" in Polish and Spanish). */
function oneDecimal(value: number, locale?: string): string {
  if (!locale) return value.toFixed(1);
  let format = ringTimeFormats.get(locale);
  if (!format) {
    try {
      format = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });
    } catch {
      return value.toFixed(1);
    }
    ringTimeFormats.set(locale, format);
  }
  return format.format(value);
}
/**
 * The time-in-ring line ("ring k: t s" down to the tenth below, "out in t s" once the last ring is behind; lowercase, the page's
 * decimal separator): the loop HUD's counter with Ring Escape's timer on, and the line under the rings without the HUD.
 */
export function ringTimeText(templates: { ring: string; out: string }, time: Pick<LoopHudRingTime, "ringSec" | "ring" | "rings" | "out">, locale?: string): string {
  const seconds = oneDecimal(Math.floor(10 * time.ringSec + 1e-6) / 10, locale);
  const template = time.out ? templates.out : templates.ring;
  return hudText(template.replace("{ring}", String(Math.min(time.ring, Math.max(1, time.rings)))).replace("{time}", seconds), locale);
}
// --- end low-findings-2 ---
/** The fan's state, reused every frame. */
const FAN_STATE: LoopHudState = { state: "forwards" };
// --- end chaos-fan ---
// --- phase-spiral ---
/** A counter with a bar under it (Metronomes & Polyrhythms' in-line meter: the percentage and its share). */
export interface LoopHudBarCount extends LoopHudCount {
  bar: number;
}
/** The meter's counter, reused every frame. */
const POLY_METER_COUNTER: LoopHudBarCount = { count: 0, total: 100, bar: 0 };
// --- end phase-spiral ---
/** --- funnel-spin --- The ring release's lap readout, reused every frame: the newest ring's laps and its lap (s). */
const FUNNEL_LAP_COUNTER = { count: 0, values: { lap: 0 } };

/** The counter of the mode's run (Grow: the bounces of the current cycle; --- chord-stars --- Chord Stars: the stars closed of all;
 * --- bead-hoops --- Spinning Hoops: the beads up, with the spin and the hoop count; --- phase-spiral --- Metronomes & Polyrhythms
 * with its meter on: "in line N%" over a bar; --- ellipse-foci --- Focus Shot: the passes of the current loop, with its counter
 * on; --- chaos-fan --- the Double Pendulum's chaos fan: its state, forwards or backwards), or null when the mode has none. */
export function loopHudCount(engine: {
  getCurrentModeName(): string;
  getGrowView(): { bounces: number };
  getStarChordsView?(): { closed: number; closing?: number; count: number; phase: string; phaseProgress: number }; // --- chord-stars --- (--- finales-in-clip --- closing)
  getHoopsView?(): { upCount: number; count: number; omega: number }; // --- bead-hoops ---
  getDoublePendulumView?(): { fan: { running: string } | null }; // --- chaos-fan ---
  getPolyrhythmView?(): { inLine: number; settings: { alignMeter: boolean } }; // --- phase-spiral ---
  getEllipseFociHudCount?(): number | null; // --- ellipse-foci ---
  getColourSortView?(): { sorted: number; phase: string }; // --- colour-sort ---
  getBeatMachineHudCount?(): LoopHudCount | null; // --- beat-machine ---
  getWaveTankHudCount?(): number | null; // --- wave-tank ---
  getWaveTankView?(): WaveTankTitleView; // --- wave-chapters --- (round two, B8: the title's light)
  getBrickRebuildHudCount?(): number | null; // --- brick-rebuild ---
  getDrawingMachineHudCount?(): LoopHudCounter | null; // --- drawing-machine ---
  getVortexView?(): { funnel: { release: string; lapReadout: boolean; newestWave: number; lapSec: number; waveLaps: ArrayLike<number> } }; // --- funnel-spin ---
  getLandClaimView?(): { pyramid: { shown: number } | null }; // --- land-claim-pyramid ---
  getRingEscapeView?(): { rings: number; ring: number; enteredMs: number; outMs: number } | null; // --- low-findings-2 ---
  getElapsedMs?(): number; // --- low-findings-2 ---
}): number | LoopHudCount | LoopHudCounter | LoopHudState | LoopHudRingTime | LoopHudTitled | null {
  // --- low-findings-2 --- Classic's time in the ring (the counter of a page with Ring Escape's timer on: `LoopHudSpec.ringTimer`)
  if (engine.getCurrentModeName() === "classic" && engine.getRingEscapeView && engine.getElapsedMs) {
    const view = engine.getRingEscapeView();
    if (view && view.rings > 0) {
      RING_TIME.out = view.outMs >= 0;
      RING_TIME.ringSec = RING_TIME.out ? view.outMs / 1000 : Math.max(0, engine.getElapsedMs() - view.enteredMs) / 1000;
      RING_TIME.ring = view.ring;
      RING_TIME.rings = view.rings;
      return RING_TIME;
    }
  }
  // --- land-claim-pyramid --- Land Claim's pyramid: the blocks standing (counting down to the summit's fall, back up in the rebuild)
  if (engine.getCurrentModeName() === "landClaim" && engine.getLandClaimView) {
    const pyramid = engine.getLandClaimView().pyramid;
    if (pyramid) return pyramid.shown;
  }
  // --- chaos-fan --- the Double Pendulum's chaos fan: running forwards, or its tape backwards
  if (engine.getCurrentModeName() === "doublePendulum" && engine.getDoublePendulumView) {
    const fan = engine.getDoublePendulumView().fan;
    if (fan) {
      FAN_STATE.state = fan.running;
      return FAN_STATE;
    }
  }
  // --- phase-spiral --- the in-line meter (a whole percentage, the bar its share); no counter with the meter off
  if (engine.getCurrentModeName() === "polyrhythm" && engine.getPolyrhythmView) {
    const view = engine.getPolyrhythmView();
    if (!view.settings.alignMeter) return null;
    const share = view.inLine > 1 ? 1 : view.inLine < 0 ? 0 : view.inLine;
    POLY_METER_COUNTER.count = Math.round(100 * share);
    POLY_METER_COUNTER.bar = share;
    return POLY_METER_COUNTER;
  }
  // --- chord-stars --- (the fade is the loop's reset: halfway through it the counter is back at 0, so the clip's last frames
  // read like its first – the payoff's "5/5" still shows through the hold and the first half of the fade, a hold of 0 too)
  if (engine.getCurrentModeName() === "starChords" && engine.getStarChordsView) {
    const v = engine.getStarChordsView();
    // --- finales-in-clip --- (B6) the stars count as they near closing – a star on its last chord – so the counter climbs in the
    // cycle's last seconds instead of reading 0 until the closing frame
    return { count: v.phase === "fade" && v.phaseProgress >= STAR_CHORDS_HUD_RESET ? 0 : (v.closing ?? v.closed), total: v.count };
  }
  // --- bead-hoops --- Spinning Hoops: the beads up of its hoops, at the spin's turns a second
  if (engine.getCurrentModeName() === "hoops" && engine.getHoopsView) {
    const view = engine.getHoopsView();
    HOOPS_COUNTER.count = view.upCount;
    HOOPS_COUNTER.values.rate = view.omega;
    HOOPS_COUNTER.values.total = view.count;
    return HOOPS_COUNTER;
  }
  if (engine.getCurrentModeName() === "ellipseFoci") return engine.getEllipseFociHudCount?.() ?? null; // --- ellipse-foci --- (the pass counter, when it is on)
  // --- colour-sort --- the balls in their own bands; none while the remix runs (the counter's line then says the spec's `alt`)
  if (engine.getCurrentModeName() === "colourSort" && engine.getColourSortView) {
    const view = engine.getColourSortView();
    return view.phase === "remix" ? null : view.sorted;
  }
  // --- end colour-sort ---
  if (engine.getCurrentModeName() === "beatMachine") return engine.getBeatMachineHudCount?.() ?? null; // --- beat-machine --- (the notes of the loop, with the counter on)
  // --- wave-tank --- (the section's gaps, with the label on; --- wave-chapters --- round two, B8: with the title's light while it is dimmed)
  if (engine.getCurrentModeName() === "waveTank") {
    const count = engine.getWaveTankHudCount?.() ?? null;
    const alpha = engine.getWaveTankView ? waveTankTitleAlpha(engine.getWaveTankView()) : 1;
    if (!(alpha < 1)) return count;
    WAVE_TANK_TITLED.count = count;
    WAVE_TANK_TITLED.titleAlpha = alpha;
    return WAVE_TANK_TITLED;
  }
  if (engine.getCurrentModeName() === "brickRebuild") return engine.getBrickRebuildHudCount?.() ?? null; // --- brick-rebuild --- (the bricks standing: down to 0, back up in the rebuild)
  if (engine.getCurrentModeName() === "drawingMachine") return engine.getDrawingMachineHudCount?.() ?? null; // --- drawing-machine --- (the orbits' "year 8.0"; none for the harmonograph)
  // --- funnel-spin --- the Sound Vortex's ring release with the lap readout: the newest ring's lap ("lap 1.23 s"); none while the funnel is empty
  if (engine.getCurrentModeName() === "vortex" && engine.getVortexView) {
    const f = engine.getVortexView().funnel;
    if (f.release !== "rings" || !f.lapReadout || f.newestWave < 0 || !Number.isFinite(f.lapSec)) return null;
    FUNNEL_LAP_COUNTER.count = f.waveLaps[f.newestWave] ?? 0;
    FUNNEL_LAP_COUNTER.values.lap = Math.round(100 * f.lapSec) / 100;
    return FUNNEL_LAP_COUNTER;
  }
  return engine.getCurrentModeName() === "grow" ? engine.getGrowView().bounces : null;
}

/** One frame of the HUD from the page's words and the run's counter. */
export function loopHudFrame(spec: LoopHudSpec, count: number | LoopHudCount | LoopHudCounter | LoopHudState | LoopHudRingTime | LoopHudTitled | null, locale?: string): LoopHudFrame {
  // --- wave-chapters --- (round two, B8) a counter with the title's light: the frame of the counter, its title at that light
  if (count !== null && typeof count === "object" && "titleAlpha" in count) {
    const frame = loopHudFrame(spec, count.count, locale);
    if (!spec.customTitle) frame.titleAlpha = Math.max(0, Math.min(1, count.titleAlpha)); // (B-g4 review: a visitor's own title stays full)
    return frame;
  }
  // --- low-findings-2 --- Classic's time in the ring: the counter with Ring Escape's timer on, none without it
  if (count !== null && typeof count === "object" && "ringSec" in count) {
    const frame: LoopHudFrame = { title: hudText(spec.title, locale), subtitle: hudText(spec.subtitle, locale), counter: spec.ringTimer ? ringTimeText(spec.ringTimer, count, locale ?? spec.locale) : hudCounterText(spec.counter, null), light: spec.light };
    if (spec.topBand) frame.topBand = spec.topBand;
    return frame;
  }
  // --- chaos-fan --- a state: its label from the spec, grey (nothing without a label)
  if (count !== null && typeof count === "object" && "state" in count) return { title: hudText(spec.title, locale), subtitle: hudText(spec.subtitle, locale), counter: hudText(spec.states?.[count.state] ?? "", locale ?? spec.locale), light: spec.light, counterGrey: true };
  const counter = count !== null && typeof count === "object" && "values" in count ? count : null; // --- bead-hoops --- (a counter with values)
  const value = counter ? counter.count : (count as number | LoopHudCount | null);
  const frame: LoopHudFrame = { title: hudText(spec.title, locale), subtitle: hudText(spec.subtitle, locale), counter: count === null && spec.alt ? hudText(spec.alt, locale ?? spec.locale) /* --- colour-sort --- */ : hudCounterText(spec.counter, value, locale ?? spec.locale, counter?.values, counter?.decimals /* --- drawing-machine --- */), light: spec.light };
  if (spec.serif) frame.serif = true; // --- drawing-machine --- (the harmonograph's serif title and subtitle)
  if (counter?.decimals !== undefined && frame.counter) frame.tabular = true; // --- drawing-machine --- (a fixed-decimals value ticks: tabular digits)
  const bar = count !== null && typeof count === "object" && "bar" in count ? (count as LoopHudBarCount).bar : NaN; // --- phase-spiral --- (the meter's bar)
  if (frame.counter && Number.isFinite(bar)) frame.bar = bar;
  if (spec.counterGrey) frame.counterGrey = true; // --- land-claim-pyramid ---
  if (spec.topBand) frame.topBand = spec.topBand; // --- low-findings-2 ---
  return frame;
}

/** Draws one line centred at (`x`, `y`), shrunk to `maxWidth` when it is wider (--- drawing-machine --- in `family`). */
// --- plate-redesign --- The loop HUD's layout (its sizes, its rule 0.66 title sizes under the title, the room it takes of a
// square clip) was made for a face of normal width. So its lines are set in the clip's text face, Archivo at its normal
// width, where they are as wide and as heavy as they always were (measured: 98 % of the old bold). The narrow face is the
// head block's (lib/recording/headBlock.ts), whose sizes were made for it: at the loop HUD's sizes it is a third narrower
// and thinner, and raised to the old width its descenders cross the rule.
function fitLine(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: string, maxWidth: number, family = TEXT_STACK) {
  ctx.font = `${weight} ${size}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxWidth && w > 0) ctx.font = `${weight} ${Math.max(6, Math.floor((size * maxWidth) / w))}px ${family}`;
  ctx.fillText(text, x, y);
}

// --- drawing-machine ---
/** The harmonograph's paper style: the cream of its title (on a dark page). --- plate-redesign --- (its serif family went: every canvas word is set in the clip's faces) */
export const LOOP_HUD_CREAM = "#f3ecdc";

/** The widest digit's width in each font (measured once a font): the cell every digit of a tabular line takes. */
const tabularCells = new Map<string, number>();
function tabularCell(ctx: CanvasRenderingContext2D, font: string): number {
  let cell = tabularCells.get(font);
  if (cell === undefined) {
    cell = 0;
    for (let d = 0; d <= 9; d++) cell = Math.max(cell, ctx.measureText(String(d)).width);
    if (tabularCells.size > 64) tabularCells.clear(); // (a few fonts a page: the canvas' sizes)
    tabularCells.set(font, cell);
  }
  return cell;
}
const isDigit = (code: number) => code >= 48 && code <= 57;
/** The width of `text` with every digit in a cell of `cell` px (the runs between digits measured whole, so their kerning stays). */
function tabularWidth(ctx: CanvasRenderingContext2D, text: string, cell: number): number {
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
/** `fitLine()` in tabular digits: the line centred at (`x`, `y`), every digit centred in a cell as wide as the widest digit. */
function fitTabularLine(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: string, maxWidth: number) {
  let font = `${weight} ${size}px ${TEXT_STACK}`;
  ctx.font = font;
  let cell = tabularCell(ctx, font);
  let w = tabularWidth(ctx, text, cell);
  if (w > maxWidth && w > 0) {
    font = `${weight} ${Math.max(6, Math.floor((size * maxWidth) / w))}px ${TEXT_STACK}`;
    ctx.font = font;
    cell = tabularCell(ctx, font);
    w = tabularWidth(ctx, text, cell);
  }
  const align = ctx.textAlign;
  ctx.textAlign = "left";
  let left = x - w / 2;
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
  ctx.textAlign = align;
}
// --- end drawing-machine ---

/** Paints the HUD into a frame (the compositor, the live canvas). */
export function drawLoopHud(ctx: CanvasRenderingContext2D, width: number, frame: LoopHudFrame, layout: LoopHudLayout) {
  if (!frame.title && !frame.subtitle && !frame.counter) return;
  const cx = width / 2;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  if (frame.title && layout.titleY >= 0) {
    // --- low-findings --- (−1: the live preview's margin has no room for it)
    ctx.fillStyle = frame.light ? LOOP_HUD_TITLE_DARK : frame.serif ? LOOP_HUD_CREAM /* --- drawing-machine --- */ : "#ffffff";
    if (frame.titleAlpha !== undefined) ctx.globalAlpha = frame.titleAlpha; // --- wave-chapters --- (round two, B8)
    fitLine(ctx, frame.title, cx, layout.titleY, layout.titleSize, "700", layout.maxWidth); // --- plate-redesign --- (one face for every title, at the weight the old bold had: the paper style keeps its cream)
    ctx.globalAlpha = 1;
  }
  if (frame.subtitle && layout.subtitleY >= 0) {
    const grey = frame.light ? LOOP_HUD_GREY_LIGHT : LOOP_HUD_GREY;
    ctx.strokeStyle = grey;
    ctx.lineWidth = Math.max(1, Math.round(0.08 * layout.subtitleSize));
    ctx.beginPath();
    ctx.moveTo(cx - layout.ruleWidth / 2, layout.ruleY);
    ctx.lineTo(cx + layout.ruleWidth / 2, layout.ruleY);
    ctx.stroke();
    ctx.fillStyle = grey;
    // --- chord-stars --- a subtitle of two lines ("line one / line two"): the second under the first
    const lines = subtitleLines(frame.subtitle);
    lines.forEach((line, i) => fitLine(ctx, line, cx, layout.subtitleY + i * HUD_SUBTITLE_LEADING * layout.subtitleSize, layout.subtitleSize, "500", layout.maxWidth));
  }
  if (frame.counter && layout.counterY >= 0) {
    ctx.fillStyle = frame.light ? LOOP_HUD_GREY_LIGHT : frame.counterGrey ? LOOP_HUD_GREY /* --- chaos-fan --- (a state label) */ : LOOP_HUD_AMBER;
    if (frame.tabular) fitTabularLine(ctx, frame.counter, cx, layout.counterY, layout.counterSize, "700", layout.maxWidth); // --- drawing-machine ---
    else fitLine(ctx, frame.counter, cx, layout.counterY, layout.counterSize, "700", layout.maxWidth);
    // --- phase-spiral --- a thin bar under the counter, filled to its share (inside the counter line's band)
    if (typeof frame.bar === "number" && Number.isFinite(frame.bar)) {
      const bar = hudBarRect(layout);
      ctx.fillStyle = frame.light ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.16)";
      ctx.fillRect(cx - bar.width / 2, bar.y, bar.width, bar.height);
      ctx.fillStyle = frame.light ? LOOP_HUD_GREY_LIGHT : LOOP_HUD_AMBER;
      ctx.fillRect(cx - bar.width / 2, bar.y, bar.width * Math.max(0, Math.min(1, frame.bar)), bar.height);
    }
  }
  ctx.restore();
}

// --- phase-spiral ---
/** The counter's bar: the rule's width, a thin line just under the counter's text, inside the band the counter's line covers. */
export function hudBarRect(layout: LoopHudLayout): { y: number; width: number; height: number } {
  const height = Math.max(2, Math.round(0.07 * layout.counterSize));
  return { y: layout.counterY + (HUD_LINE_HALF - 0.02) * layout.counterSize - height, width: layout.ruleWidth, height };
}
// --- end phase-spiral ---
