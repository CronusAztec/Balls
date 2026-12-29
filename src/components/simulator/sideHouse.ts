/*
 * --- plate-redesign --- The contests between sides in the house look (lib/clipLook.ts): what Square Battle Royale, String
 * Battle, Territory and Land Claim share. A side is a colour of the ordered set, always in its order (vermilion against
 * cobalt first, then amber, viridian, bone, violet, rose, teal), and a name that says that colour: a word is never
 * coloured, the name gets its colour as a square (the head block's verdict, "Amber wins.", and the square before a
 * counter's label). Lost ground is hatched, a life is a small square, a bar is a hairline.
 *
 * The physics keep their own palettes (a ball's colour is set where it is made, under lib/physics/): the house look maps
 * a side by its index here, at draw time. A roster's colours and names are a visitor's own and stay.
 *
 * Draw only, flat: no glow, no gradient, nothing on any clock of its own.
 */
import { CLIP, CLIP_UNIT, clipMix, clipSetColor, houseLookDraws, isHouseLook } from "@/lib/clipLook";
import { clipFont, fillTabular, tabularWidth, textFont } from "./clipType";
import { DEFAULT_HOUSE_WORDS, type HouseWords } from "./houseEvents";
import { HOUSE_STRIKE, drawHouseStrike, houseSwell } from "./houseFeed";
import type { HouseFrame } from "./ringHouseRenderer";

/** The words the four modes say in the look (the page's `HouseWords`, each with its English default). */
export interface SideWords {
  /** The names of the ordered set's colours, in its order. */
  names: readonly string[];
  /** The label over the leading side's number, after its square. */
  leads: string;
  /** The label over the sides still in. */
  left: string;
  /** The labels over a winner's result. */
  health: string;
  board: string;
  land: string;
  down: string;
  threads: string;
  held: string;
  cuts: string;
  /** String Battle's circle style: the label under the share of the wall a side holds. */
  rim: string;
  /** The quiet line while two are left. */
  duel: string;
}

/** The names in one message ("Red, Blue, Amber, …"), in order. */
export function houseNamesIn(list: string): string[] {
  return list.split(",").map((name) => name.trim()).filter(Boolean);
}

/** The list the names were last cut from (one message: "Red, Blue, Amber, …"), and the names. */
let namesOf = "";
let names: string[] = [];

const words: SideWords = { names: [], leads: "", left: "", health: "", board: "", land: "", down: "", threads: "", held: "", cuts: "", rim: "", duel: "" };

/** Takes the page's words for the frame that follows (null: the English ones). Called by the canvas as it opens the look. */
export function houseSides(from?: HouseWords | null): SideWords {
  const D = DEFAULT_HOUSE_WORDS;
  const list = from?.sideNames || D.sideNames || "";
  if (list !== namesOf) {
    namesOf = list;
    names = houseNamesIn(list);
  }
  words.names = names;
  words.leads = from?.sideLeads ?? D.sideLeads ?? "";
  words.left = from?.sideLeft ?? D.sideLeft ?? "";
  words.health = from?.battleHealth ?? D.battleHealth ?? "";
  words.board = from?.tyBoard ?? D.tyBoard ?? "";
  words.land = from?.lcLand ?? D.lcLand ?? "";
  words.down = from?.lcDown ?? D.lcDown ?? "";
  words.threads = from?.sbThreads ?? D.sbThreads ?? "";
  words.held = from?.sbHeld ?? D.sbHeld ?? "";
  words.cuts = from?.sbCuts ?? D.sbCuts ?? "";
  words.rim = from?.scRim ?? D.scRim ?? "";
  words.duel = from?.sbDuel ?? D.sbDuel ?? "";
  return words;
}

/** The words of the frame being drawn (the English ones before any frame took the page's). */
export function sideWords(): SideWords {
  if (words.names.length === 0) houseSides(null);
  return words;
}

/** What `houseSideNames()` reads of a run's settings: its mode and its theme. */
export interface HouseSideSettings {
  mode: string;
  themeId?: string | null;
}

/** The contests whose winner the seed finder and the rigged outcomes pick by name. */
const NAMED_CONTESTS: ReadonlySet<string> = new Set(["stringBattle", "territory", "maze", "landClaim"]);

/**
 * The first `count` sides' names for the page (the seed finder's winners, the palette lines of the panels): what the clip
 * will call them, where these settings play in the look (its theme, and a mode the look draws); null where they do not,
 * and the page keeps the mode's own palette names. `list` is the page's message (`Simulator.canvasHouseSideNames`). Past
 * the eight the clip's names start over; a list to pick from tells two apart by a number ("Red 2").
 */
export function houseSideNames(settings: HouseSideSettings, count: number, list?: string | null): string[] | null {
  const { mode } = settings;
  if (!isHouseLook(settings) || !NAMED_CONTESTS.has(mode) || !houseLookDraws(mode)) return null;
  const from = houseNamesIn(list || DEFAULT_HOUSE_WORDS.sideNames || "");
  if (from.length === 0) return null;
  return Array.from({ length: Math.max(0, Math.trunc(count) || 0) }, (_, i) => {
    const round = Math.floor(i / from.length);
    return round > 0 ? `${from[i % from.length]} ${round + 1}` : from[i];
  });
}

/** The colour of side `index`: the visitor's own where a roster gives one, else the ordered set's. */
export function houseSideColor(index: number, own?: string | null): string {
  return own || clipSetColor(index);
}

/** The name of side `index` of the ordered set ("Red", "Blue", "Amber" …; it starts over with the colours). */
export function houseSideName(index: number, from: SideWords = sideWords()): string {
  const n = from.names.length;
  if (n === 0) return "";
  return from.names[((Math.trunc(Number.isFinite(index) ? index : 0) % n) + n) % n];
}

/**
 * The side a contest's counter shows: `leader` where the mode names one, else the side that holds the most (the earlier of
 * two level). `alone` is false while another side holds as much: nobody leads then, so the counter stands without a square.
 */
export function houseLead(held: ArrayLike<number>, sides: number, leader = -1): { side: number; alone: boolean } {
  const n = Math.max(1, Math.min(Math.trunc(sides) || 1, held.length || 1));
  let side = leader >= 0 && leader < n ? leader : 0;
  if (!(leader >= 0 && leader < n)) for (let t = 1; t < n; t++) if (held[t] > held[side]) side = t;
  let alone = (held[side] ?? 0) > 0;
  for (let t = 0; t < n && alone; t++) if (t !== side && held[t] >= held[side]) alone = false;
  return { side, alone };
}

/** A hatch line's distance from the next, at 1080. */
export const HOUSE_HATCH_STEP = 22;

/** How much of the winner's colour lies over the ground at the end of a contest (battleHouseRenderer.ts `BATTLE_HOUSE_WON` is the same step). */
export const HOUSE_WON = 0.16;

/** The ground a contest's winner takes: one flat colour, the look's ground a step toward the side's. */
export function houseWonGround(h: Pick<HouseFrame, "ground">, color: string): string {
  return clipMix(h.ground, color, HOUSE_WON);
}

/**
 * The struck walls of a rectangular field (`x0`, `y0`) to (`x1`, `y1`): each swells and settles (houseFeed.ts
 * `drawHouseStrike()`), and reaches past its ends to the outer edge of the two walls it meets, as heavy as they are at that
 * moment, so a swollen frame keeps its corners. The ages are simulation ms since each wall's last hit.
 */
export function drawHouseWallStrikes(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, ages: { top: number; right: number; bottom: number; left: number }, h: Pick<HouseFrame, "line" | "color">): void {
  const half = (age: number) => (h.line * (1 + HOUSE_STRIKE.swell * houseSwell(age, HOUSE_STRIKE.ms))) / 2;
  const [t, r, b, l] = [half(ages.top), half(ages.right), half(ages.bottom), half(ages.left)];
  drawHouseStrike(ctx, x0 - l, y0, x1 + r, y0, ages.top, h);
  drawHouseStrike(ctx, x1, y0 - t, x1, y1 + b, ages.right, h);
  drawHouseStrike(ctx, x0 - l, y1, x1 + r, y1, ages.bottom, h);
  drawHouseStrike(ctx, x0, y0 - t, x0, y1 + b, ages.left, h);
}

/**
 * Lost ground: hairlines falling to the left, HOUSE_HATCH_STEP apart at 1080, over the rectangle (x, y, w, h), in the
 * hatch colour. The caller clips to the ground that was lost. The lines hang on the world's own grid (their offset is
 * taken from the origin, not from the rectangle), so a hatch that grows does not crawl.
 */
export function drawHouseHatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, look: Pick<HouseFrame, "side" | "hair">, color: string = CLIP.hatch): number {
  if (!(w > 0) || !(h > 0)) return 0;
  const step = Math.max(4, (HOUSE_HATCH_STEP * look.side) / CLIP_UNIT);
  let lines = 0;
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = look.hair;
  ctx.lineCap = "butt";
  ctx.beginPath();
  // a line is x + y = c: from the top edge (c - y, y) down and left to the bottom edge
  const first = Math.ceil((x + y) / step) * step;
  for (let c = first; c <= x + y + w + h; c += step) {
    ctx.moveTo(c - y, y);
    ctx.lineTo(c - y - h, y + h);
    lines++;
  }
  ctx.stroke();
  ctx.restore();
  return lines;
}

/**
 * Lives as small squares in a row centred on (x, y): `left` of `total` in `color`, the lost ones as outlines in the ghost
 * colour. `size` is a square's side; the gap between two is 0.45 of it.
 */
export function drawHouseLives(ctx: CanvasRenderingContext2D, x: number, y: number, total: number, left: number, size: number, color: string, look: Pick<HouseFrame, "hair">): void {
  const n = Math.max(0, Math.trunc(total));
  if (n === 0 || !(size > 0)) return;
  const step = 1.45 * size;
  const x0 = x - ((n - 1) * step) / 2 - size / 2;
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  const hair = Math.min(look.hair, 0.3 * size);
  for (let i = 0; i < n; i++) {
    const sx = x0 + i * step;
    if (i < left) {
      ctx.fillStyle = color;
      ctx.fillRect(sx, y - size / 2, size, size);
    } else {
      ctx.strokeStyle = CLIP.ghost;
      ctx.lineWidth = hair;
      ctx.strokeRect(sx + hair / 2, y - size / 2 + hair / 2, size - hair, size - hair);
    }
  }
  ctx.restore();
}

/**
 * A ruled list's type, square and row on a 1080 px side (the row in type sizes), the room it keeps between a name and its
 * number, and how small its names may be set in the narrow face (a share of the type) before the list goes without them.
 */
export const HOUSE_LIST = { words: 34, square: 22, row: 1.75, gap: 0.4, small: 0.7 } as const;

export interface HouseListRow {
  /** The side's colour (its square). */
  color: string;
  name: string;
  /** What it stands at: a count, a gap, a place. Tabular, right-aligned. */
  value: string;
  /** The row that leads, or is home: its number in the line colour, not the quiet one. */
  strong?: boolean;
}

/** A ruled list's row height (px) on a field whose short side is `side`. */
export function houseListRow(side: number): number {
  return HOUSE_LIST.row * Math.max(8, (HOUSE_LIST.words * side) / CLIP_UNIT);
}

/**
 * Standings as a ruled list, its top-left corner at (x, y), `width` wide: a row a side (its square, its name, its number
 * right-aligned in tabular figures) and a hairline under each. No box, no pill, no fill behind a word. The names go
 * into the clip's narrow face, all together, when the longest does not fit ("Bursztynowy" beside a maze), a little smaller
 * if they must (down to HOUSE_LIST.small of the type), and are left out for every row when that is not enough either. It
 * draws the first `count` rows and stops where the next would pass `bottom`. Returns the rows it drew.
 */
export function drawHouseList(ctx: CanvasRenderingContext2D, rows: readonly HouseListRow[], count: number, x: number, y: number, width: number, bottom: number, look: Pick<HouseFrame, "side" | "hair" | "color">): number {
  const n = Math.min(count, rows.length);
  if (n <= 0 || !(width > 0)) return 0;
  const fs = Math.max(8, (HOUSE_LIST.words * look.side) / CLIP_UNIT);
  const sq = Math.max(5, (HOUSE_LIST.square * look.side) / CLIP_UNIT);
  const row = HOUSE_LIST.row * fs;
  const gap = HOUSE_LIST.gap * fs;
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.font = textFont(fs, 500);
  ctx.textBaseline = "middle";
  let widest = 0;
  let longest = 0;
  for (let i = 0; i < n; i++) {
    widest = Math.max(widest, tabularWidth(ctx, rows[i].value));
    longest = Math.max(longest, ctx.measureText(rows[i].name).width);
  }
  if (sq + gap + widest > width) {
    ctx.restore();
    return 0;
  }
  const numberFont = ctx.font;
  const room = width - sq - 2 * gap - widest;
  let nameFont = numberFont;
  let named = longest <= room;
  if (!named) {
    ctx.font = clipFont(fs, 600);
    longest = 0;
    for (let i = 0; i < n; i++) longest = Math.max(longest, ctx.measureText(rows[i].name).width);
    const share = Math.min(1, room / longest);
    named = share >= HOUSE_LIST.small;
    nameFont = clipFont(Math.floor(20 * share * fs) / 20, 600);
    ctx.font = numberFont;
  }
  const rule = Math.max(1, look.hair / 3);
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    const top = y + i * row;
    if (top + row > bottom) break;
    const mid = top + row / 2;
    ctx.fillStyle = rows[i].color;
    ctx.fillRect(x, mid - sq / 2, sq, sq);
    if (named) {
      ctx.textAlign = "left";
      ctx.fillStyle = look.color;
      ctx.font = nameFont;
      ctx.fillText(rows[i].name, x + sq + gap, mid);
      ctx.font = numberFont;
    }
    ctx.fillStyle = rows[i].strong ? look.color : CLIP.dim;
    fillTabular(ctx, rows[i].value, x + width, mid, "right");
    ctx.fillStyle = CLIP.ghost;
    ctx.fillRect(x, top + row - rule, width, rule);
    drawn++;
  }
  ctx.restore();
  return drawn;
}
