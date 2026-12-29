import { TilesLayer, isTileStyle, rgbOf, type TilesRenderOptions } from "./tilesRenderer";
import { noteTitleBlock, type HudSquare } from "./liveMarkHud";
import { defaultCanvasFactory, fillStrokeGlow, plainTransform, rgbOfHex, type CanvasFactory } from "./mergeRingGlow";
import type { LiveHud } from "@/lib/watermark/liveLayout";
import type { Ball } from "@/lib/physics/types";
import { ballLabel, bannerText, endTimeTenths, type BlueprintView } from "@/lib/blueprint/runtime/view";
import { WALL_HALF, type WorldBall } from "@/lib/blueprint/runtime/world";
// --- plate-redesign --- (what blueprintHouseRenderer.ts reads of the language, through this file)
export { DEFAULTS, DEFAULT_PALETTE } from "@/lib/blueprint/schema";
export { WALL_HALF, ballLabel, type BlueprintView };
import { handCounter, handHook, handVerdict, headOpen, localDecimals, type HeadCounter } from "@/lib/recording/headBlock"; // --- plate-redesign ---
// --- plate-redesign --- (the house look: the tile shell kept, a bone rim, the default palette's colours from the ordered set)
import { blueprintHouseColor, blueprintHousePalette, drawBlueprintHouseField, drawBlueprintHouseMarks, drawBlueprintHousePulse, drawBlueprintHouseWalls } from "./blueprintHouseRenderer";
import { clipFont, plainWords, textFont } from "./clipType"; // --- plate-redesign --- (the shared type)
import { houseSeconds } from "./houseEvents"; // --- plate-redesign ---
import { houseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/**
 * Canvas drawing of Mode Lab (feature blueprint, lib/physics/modes/blueprint.ts): a Blueprint's arena and everything in it.
 * The canvas calls, per frame:
 *  - `drawWorld()` under the balls: the arena's floor (a soft glow of the rim's colour in the spec's background), the
 *    tiles (tilesRenderer.ts TilesLayer: glass, brick or neon, cracking as they lose hit points), the pegs, bumpers, bars and
 *    spinners (a peg lights up when hit), the rings with their turning gaps (a broken ring shatters outwards) and the rim with its
 *    exits – --- lab-doorways --- each opening a lit doorway between two white posts, and in a game that ends when no ball
 *    fits through any more, a ghost of the largest ball that still does – or the box;
 *  - `drawTrail()` for each ball while the spec's look asks for trails: a tapering streak in the ball's own colour;
 *  - `drawEffects()` over the balls: a ring in its new colour round a ball a hit just converted to another team, each
 *    ball's label (its tier, or its hit points) and the spec's flash (--- blueprint-catalog-c2 --- in its colour; --- lab-calm-flash
 *    --- under `prefers-reduced-motion` a still ring where it happened, no wash over the arena);
 *  - `drawOverlay()` round the recorder's square: the title and the HUD counters (top left), the clock counting down to the
 *    timeout (top right), ARENA FULL when the ball ceiling refused a ball and, once the run is over, the end banner (the
 *    result line in the winner's colour on a dark band, popping in on the run's clock; --- lab-crowned --- the winner's
 *    balls show through the band, under its words). --- review fix (blueprint) --- The
 *    title block and the clock sit in the frame's free band when it has one (above the square in a portrait frame, beside
 *    it in a landscape one), so they never cover the arena; in a square frame (a phone's stage, a 1:1 clip) they hug its top
 *    corners, which a circle leaves free, set smaller when they must (fitCorner()), and only an arena that leaves no corner
 *    free (a box filling the square) puts them on a dark plate over it. A recorded or exported frame always uses the
 *    square's corners: a clip is the square alone, and the band would leave it without its HUD.
 *    The clock shows only when no HUD counter already shows the time, and only in the last CLOCK_LAST_SEC before the
 *    timeout: one clock on screen, never one counting up beside one counting down.
 * Nothing is blurred per frame (the Merge Ring lesson: a `shadowBlur` draw blurs the whole box of a big shape): what does
 * not move – the floor, a rim that does not turn, the box, the pegs and bars – is drawn once into an offscreen bitmap
 * (`LayerCache`, glow included) and blitted 1:1; the standing tiles are a second bitmap redrawn only when a tile is hit or
 * breaks (`TileView.version`), the flashes and break outlines live on top; a turning rim and the rings get their glow as a
 * gradient annulus (mergeRingGlow.ts `fillStrokeGlow()`), a lit peg a translucent halo, the HUD and the banner a dark outline.
 * A view the bitmaps cannot follow (a rotated camera, no offscreen canvas, a bitmap too big) is drawn live the same way.
 * Everything animates on the run's clock (simulated time), so a pause freezes it and a recording replays it; strings are
 * cached. Text the spec carries (its name, HUD labels, result lines, team names) is the author's; a catalog entry's comes
 * from the page's messages (`labels.catalog`), so the built-in games speak the visitor's language.
 *
 * --- plate-redesign --- In the house look (lib/clipLook.ts; `houseFrame()` is null in every other look) the arena is drawn
 * by blueprintHouseRenderer.ts: the tile shell kept, the rim and the rings in the wall colour, flat shapes, no glow and no
 * wash, drawn live (no bitmap of the still layer: the run's start is on its lines). The overlay is the head block's: the
 * game's name as the quiet line over the hook (the clock in its last seconds, the arena-full notice), the first HUD counter
 * as the counter, the result line as the verdict with the winner's colour square. A Blueprint's look decides: the colours
 * it names stay. In every look the words are in the shared type.
 */

export interface BlueprintRenderOptions {
  /** The wall colour with an alpha (the rim and the rings when the spec's rim colour is the wall's). */
  wallAlpha: (alpha: number) => string;
  wallThickness: number;
  showWallGlow: boolean;
}

/** A catalog entry's texts in the page's language (every field optional: a missing one falls back to the spec's). */
export interface BlueprintCatalogLabels {
  name?: string;
  /** The HUD labels, in the spec's order. */
  hud?: string[];
  /** The result lines of the finish conditions, in order ("[winner] WINS"; the placeholders are the spec's, in brackets). */
  says?: string[];
  timeoutSay?: string;
}

export interface BlueprintLabels {
  /** The badge when the arena refused a ball at the ceiling. */
  arenaFull: string;
  /** The clock: seconds left until the timeout. */
  timeLeft: (seconds: number) => string;
  /** The banner's subline: when the run ended. */
  endedAt: (seconds: string) => string;
  /** The teams' names (palette order) for a catalog entry's {winner}. */
  teamNames: string[];
  /** "Nobody", the {winner} of a run without one. */
  nobody: string;
  /** --- review fix (blueprint) --- The marker under the title of a game from a link (its name and lines are its author's). */
  fromLink?: string;
  /** Each catalog entry's texts, by its id. */
  catalog: Record<string, BlueprintCatalogLabels>;
}

export const DEFAULT_BLUEPRINT_LABELS: BlueprintLabels = {
  arenaFull: "Arena full",
  timeLeft: (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`,
  endedAt: (s) => `${s} s`,
  teamNames: ["red", "blue", "green", "gold", "purple", "cyan"],
  nobody: "nobody",
  fromLink: "From a link",
  catalog: {},
};

/** How long ARENA FULL stays up after the last refused ball, a broken ring shatters and a peg glows (s of the run). */
export const ARENA_FULL_SEC = 1.5;
/** --- review fix (blueprint) --- The countdown shows only in the last this many seconds before the timeout (s of the run). */
export const CLOCK_LAST_SEC = 10;

/** A box of the overlay (world px). */
export interface OverlayRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * --- review fix (blueprint) --- Where the overlay's title block (left) and clock (right) go in a frame of `width` × `height`
 * world px round its recorder square: in the free band above the square (portrait) when the block fits there, else in the
 * square's top corners on a dark plate. `blockH` is the title block's height, `inset` the page's buttons at the top of a
 * live portrait or square frame. --- plate-redesign --- Never beside the square: the stage shows a wide canvas through the
 * clip's own frame, which cuts the bands beside the square away (the title and every counter were gone live). --- review fix (blueprint) --- A frame that is `recorded` (Record
 * Video, the fast export, the batch, the bot, the render queue) keeps everything inside the square: the recorder and the
 * export copy only the square, so a block in the band would never reach the clip. The band is a live-view nicety.
 */
export function overlayPlacement(width: number, height: number, sq: HudSquare, blockH: number, inset: number, recorded = false): { left: number; right: number; top: number; maxWidth: number; plate: boolean } {
  const pad = 0.04 * sq.side;
  if (!recorded) {
    // portrait: the band above the square, the block's bottom just over the square's top edge
    if (sq.y0 >= blockH + inset + 0.02 * sq.side) return { left: sq.x0 + pad, right: sq.x0 + sq.side - pad, top: sq.y0 - 0.02 * sq.side - blockH, maxWidth: 0.6 * sq.side, plate: false };
  }
  // no free band: the square's top corners – on a plate, unless fitCorner() finds the block a place clear of the arena
  return { left: sq.x0 + pad, right: sq.x0 + sq.side - pad, top: sq.y0 + 0.03 * sq.side + inset, maxWidth: 0.6 * sq.side, plate: true };
}

/** --- review fix (blueprint) --- One line of an overlay block: its width at full size (world px), its font size and its centre below the block's top. */
export interface OverlayLine {
  width: number;
  size: number;
  at: number;
}

/** --- review fix (blueprint) --- What the overlay keeps clear of: the arena's centre and outer radius (a box: its half side), and how far (world px). */
export interface ArenaBounds {
  cx: number;
  cy: number;
  r: number;
  box: boolean;
  margin: number;
}

/** --- review fix (blueprint) --- The smallest a corner block is set to keep clear of the arena (× its full size); smaller, it goes on a plate. */
export const CORNER_MIN_SCALE = 0.72;

/**
 * --- review fix (blueprint) --- Whether a line's box (world px; `size` its font size, the outline included) keeps clear of
 * the arena: outside its circle – the rim, the rings – by the margin, or outside its box.
 */
export function lineClear(left: number, right: number, centreY: number, size: number, a: ArenaBounds): boolean {
  const top = centreY - 0.62 * size;
  const bottom = centreY + 0.62 * size;
  const reach = a.r + a.margin;
  if (a.box) return bottom <= a.cy - reach || top >= a.cy + reach || right <= a.cx - reach || left >= a.cx + reach;
  const nx = Math.max(left, Math.min(a.cx, right));
  const ny = Math.max(top, Math.min(a.cy, bottom));
  return Math.hypot(nx - a.cx, ny - a.cy) >= reach;
}

/**
 * --- review fix (blueprint) --- A frame without a free band (a phone's square stage, a 1:1 clip): where a corner block of
 * `lines`, set from `x` (left-aligned, or right-aligned at `x`), keeps clear of the arena – a circle leaves the square's
 * corners free. It tries each of `tops` in turn (the page's inset first) at full size, then each a little smaller, down
 * to CORNER_MIN_SCALE; null when none keeps clear (the block then goes on a plate at full size). A catalog arena fills 0.92
 * of the square, so below a live square stage's 52 px inset no block keeps clear of it: the block then sits in the corner
 * above it – nothing of the page overlays the canvas' top corners (the stage strip sits above the canvas, the transport bar
 * below it; the recording pill shows only while recording, when the inset is 0 anyway).
 */
export function fitCorner(lines: readonly OverlayLine[], x: number, alignRight: boolean, tops: readonly number[], arena: ArenaBounds, maxWidth: number): { top: number; scale: number } | null {
  for (let scale = 1; scale >= CORNER_MIN_SCALE - 1e-9; scale -= 0.04) {
    for (const top of tops) {
      let clear = true;
      for (const l of lines) {
        const w = Math.min(l.width, maxWidth) * scale;
        const o = 0.12 * l.size * scale;
        if (!lineClear(alignRight ? x - w - o : x - o, alignRight ? x + o : x + w + o, top + l.at * scale, l.size * scale, arena)) {
          clear = false;
          break;
        }
      }
      if (clear) return { top, scale };
    }
  }
  return null;
}
export const RING_BREAK_SEC = 0.55;
/** A broken ring's pieces, and how far out they fly (× its radius). */
export const RING_SHARDS = 14;
export const RING_SHARD_SPREAD = 0.2;
export const PEG_GLOW_SEC = 0.25;
/** A trail is as wide as a ball of at most this radius (px) makes it. */
export const TRAIL_MAX_RADIUS = 9;
/** How long a ball that changed team rings out in its new colour (s of the run), and how many rings a frame keeps. */
export const TEAM_PULSE_SEC = 0.4;
export const TEAM_PULSE_MAX = 48;
/** The end banner's pop-in (s of the run after the finish). */
export const BANNER_POP_SEC = 0.3;
/** --- lab-crowned --- The most winning balls the end banner shows through its band (more is a crowd, not a winner). */
export const CROWNED_MAX = 3;
/** --- lab-crowned --- The white ring round a ball shown through the band (world px). */
export const CROWNED_RING = 2;
/** --- lab-doorways --- The light across an opening at the rim's line (its alpha), and how far it reaches into the arena (× the posts' length). */
export const DOORWAY_ALPHA = 0.5;
export const DOORWAY_DEPTH = 3;
/** --- lab-calm-flash --- Under reduced motion, the flash's still ring: its radius (× the arena's) and its alpha at the flash. */
export const CALM_FLASH_RADIUS = 0.07;
export const CALM_FLASH_ALPHA = 0.85;
/** The glow of the rim and the rings (a `shadowBlur` in device px, drawn as a gradient or once into the bitmap). */
export const RIM_GLOW = 10;
/** Largest side of an offscreen bitmap (device px): beyond it the layer is drawn live. */
export const LAYER_CACHE_MAX_SIDE = 4096;
const TWO_PI = Math.PI * 2;

/** "#rrggbb" with an alpha, as rgba(). */
export function withAlpha(color: string, alpha: number): string {
  const [r, g, b] = rgbOf(color);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/** Two "#rrggbb" colours mixed (`t` of the second), as "#rrggbb". */
export function mixHex(a: string, b: string, t: number): string {
  const ca = rgbOf(a);
  const cb = rgbOf(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${ca.map((v, i) => Math.round(v + (cb[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}

/** How strong the live glow of a turning rim or a ring is (the gradient's alpha: the rings sit close, their glows add up). */
export const ARC_GLOW_ALPHA = 0.6;

/**
 * The glow of an arc of a circle drawn without a blur: the gradient annulus of `fillStrokeGlow()` under `ARC_GLOW_ALPHA`,
 * and – where the arc ends, at a gap – a soft round cap, as a blurred stroke spreads past its ends (the annulus alone would
 * end in a hard radial edge). False when the gradient could not stand for the blur (the caller draws no glow).
 */
export function arcGlow(ctx: CanvasRenderingContext2D, k: number, x: number, y: number, r: number, lw: number, rgb: string, a0: number, a1: number): boolean {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * ARC_GLOW_ALPHA;
  const drawn = fillStrokeGlow(ctx, k, x, y, r, lw, RIM_GLOW, rgb, a0, a1);
  if (drawn && a1 - a0 < TWO_PI - 1e-6) {
    const reach = lw / 2 + (1.6 * RIM_GLOW) / k;
    for (const a of [a0, a1]) {
      const cx = x + r * Math.cos(a);
      const cy = y + r * Math.sin(a);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
      g.addColorStop(0, `rgba(${rgb}, 0.35)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, reach, 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.globalAlpha = alpha;
  return drawn;
}

/** The square the recorder crops (world px): the shorter side, centred. */
export function recorderSquare(width: number, height: number, out: HudSquare = { x0: 0, y0: 0, side: 0 }): HudSquare {
  const side = Math.min(width, height);
  out.x0 = (width - side) / 2;
  out.y0 = (height - side) / 2;
  out.side = side;
  return out;
}

/**
 * A result line with its bracketed (a catalog's message) or braced (a spec's own) placeholders filled from the run: the
 * winner's name, the time, the counts and the spec's variables.
 */
export function fillResultLine(template: string, view: BlueprintView, labels: BlueprintLabels): string {
  const bp = view.bp;
  const world = view.world;
  if (!bp || !world) return template;
  const r = view.result;
  const own = view.catalogId === "";
  const names = own ? bp.look.teamNames : labels.teamNames;
  const value = (key: string): string | null => {
    switch (key) {
      case "winner":
        return r.winner >= 0 ? (names[r.winner] ?? bp.look.teamNames[r.winner] ?? `${r.winner + 1}`) : labels.nobody;
      case "time":
        return localDecimals(`${endTimeTenths(r.timeSec).toFixed(1)} s`, headOpen()?.locale) /* --- plate-redesign --- (the head block's decimal mark) */; // --- review fix (blueprint) --- (the frozen HUD clock's rounding)
      case "balls":
        return String(view.balls);
      case "escaped":
        return String(view.escaped);
      case "tiles":
        return String(view.tiles);
      case "rings":
        return String(view.rings);
      case "tier": {
        let t = 0;
        for (const b of world.balls) if (b.alive && b.tier > t) t = b.tier;
        return String(t);
      }
      default: {
        const hud = view.hud.find((h) => h.show === key);
        return hud ? hud.value : null;
      }
    }
  };
  return template.replace(/[[{]([a-z][a-z0-9]{0,7})[\]}]/g, (whole, key: string) => value(key) ?? whole);
}

/** --- plate-redesign --- `text` with a capital first letter (a result line may start with a team's name, a counter with its label). */
const sentence = (text: string) => text.replace(/\p{L}/u, (c) => c.toUpperCase());

/** --- plate-redesign --- The HUD of a game in the house look: the head block's counter, and the second count as words for its quiet line. */
export interface BlueprintHouseCounters {
  counter: HeadCounter | null;
  /** The room the counter keeps beside the hook ("" leaves it to the head block). */
  reserve: string;
  second: string;
}

/**
 * --- plate-redesign --- The HUD's counters (two at most) for the head block. Two teams' counts are one score, "19 : 12" under
 * "red : blue": a race is read by both numbers. Else the first is the counter and the second goes in words on the quiet
 * line. Every count is handed over in its parts, never as one line to split again: a label may end in a digit ("Team 1").
 */
export function blueprintHouseCounters(view: Pick<BlueprintView, "hud" | "bp">, names?: readonly string[], locale?: string): BlueprintHouseCounters {
  const labelOf = (i: number) => plainWords(names?.[i] ?? view.hud[i].label ?? view.hud[i].show, locale);
  const [a, b] = view.hud;
  if (!a) return { counter: null, reserve: "", second: "" };
  if (b) {
    const teams = view.bp?.look.teamNames ?? [];
    const team = (show: string) => teams.some((name) => name.toLowerCase() === show.toLowerCase());
    if (team(a.show) && team(b.show)) return { counter: { value: `${a.value} : ${b.value}`, label: `${labelOf(0)} : ${labelOf(1)}` }, reserve: "00 : 00", second: "" };
  }
  // (a clock's "12 s" is the numeral and its unit)
  const parts = /^(-?\d+(?:\.\d+)?)\s*(.*)$/.exec(a.value);
  const counter: HeadCounter = { value: parts ? parts[1] : a.value };
  if (parts?.[2]) counter.unit = parts[2];
  const label = labelOf(0);
  if (label) counter.label = label;
  return { counter, reserve: "", second: b ? `${labelOf(1)} ${localDecimals(b.value, locale)}`.trim() : "" };
}

/** The end banner's title: the result line, in the page's language for a catalog entry. */
export function endTitle(view: BlueprintView, labels: BlueprintLabels): string {
  const r = view.result;
  if (!r.finished || !view.bp) return "";
  const cat = view.catalogId ? labels.catalog[view.catalogId] : undefined;
  if (cat) {
    const template = r.reason === "condition" ? cat.says?.[r.condition] : r.reason === "timeout" ? cat.timeoutSay : undefined;
    if (template) return sentence(fillResultLine(template, view, labels)); // --- plate-redesign --- (sentence case in every look)
  }
  return bannerText(view);
}

/** The banner's subline: when the run ended (--- review fix (blueprint) --- rounded as the frozen HUD clock is: `endTimeTenths`). */
export function endSub(view: BlueprintView, labels: BlueprintLabels): string {
  return labels.endedAt(endTimeTenths(view.result.timeSec).toFixed(1));
}

/** The banner's colour: the winner's palette colour, else white (a timeout: a soft red). */
export function endColor(view: BlueprintView): string {
  const r = view.result;
  if (r.reason === "timeout" || r.reason === "fault") return "#fb7185";
  if (view.bp && r.winner >= 0) return view.bp.look.palette[r.winner % view.bp.look.palette.length] ?? "#f8fafc";
  return "#f8fafc";
}

/**
 * --- lab-crowned --- The balls the end banner shows through its band, so the winner never hides under it on the last frame
 * (the export's thumbnail): the winning team's balls in the arena when 1 to CROWNED_MAX of them are left, or – a run
 * without a winner – its one ball left. None before the finish, and none for a crowd.
 */
export function crownedBalls(view: BlueprintView, out: WorldBall[] = []): WorldBall[] {
  out.length = 0;
  const w = view.world;
  if (!w || !view.result.finished) return out;
  const winner = view.result.winner;
  for (const b of w.balls) {
    if (!b.alive || (winner >= 0 && b.team !== winner)) continue;
    if (!(Number.isFinite(b.x) && Number.isFinite(b.y) && b.r > 0 && Number.isFinite(b.r))) continue; // (never a disc the canvas cannot draw)
    out.push(b);
    if (out.length > CROWNED_MAX) break;
  }
  if (out.length > CROWNED_MAX || (winner < 0 && out.length !== 1)) out.length = 0;
  return out;
}

/**
 * --- lab-crowned --- (round four M2 review) Keeps, in place, the balls whose disc and white ring reach into a band: a rounded
 * rectangle centred on (cx, cy) with half its width `hw`, half its height `hh` and corners of radius `corner`, all in world px.
 */
export function keepInBand(balls: WorldBall[], cx: number, cy: number, hw: number, hh: number, corner: number): WorldBall[] {
  const k = Math.max(0, Math.min(corner, hw, hh));
  let kept = 0;
  for (const b of balls) {
    const dx = Math.max(0, Math.abs(b.x - cx) - (hw - k));
    const dy = Math.max(0, Math.abs(b.y - cy) - (hh - k));
    if (Math.hypot(dx, dy) - k < b.r + CROWNED_RING / 2) balls[kept++] = b;
  }
  balls.length = kept;
  return balls;
}

/** --- lab-crowned --- What the layer drew of a view in its last frame, for the canvas' dataset (BlueprintDataset). */
interface DrawnFacts {
  crowned: number;
  reducedMotion: boolean;
}
const DRAWN = new WeakMap<BlueprintView, DrawnFacts>();

/** The banner's pop-in at `age` s after the finish: its scale (0.7 → a little over 1 → 1) and its opacity. */
export function bannerPop(age: number): { scale: number; alpha: number } {
  if (!(age >= 0)) return { scale: 0.7, alpha: 0 };
  if (age >= BANNER_POP_SEC) return { scale: 1, alpha: 1 };
  const u = age / BANNER_POP_SEC;
  // ease-out-back: overshoots a little and settles
  const c = 1.7;
  const e = 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
  return { scale: 0.7 + 0.3 * e, alpha: Math.min(1, 0.15 + 1.6 * u) };
}

/**
 * A layer drawn once into an offscreen bitmap in device px and blitted 1:1 (the canvas' transform must only scale evenly
 * and translate). The bitmap holds a square of half side `extent` (world px) round a centre; it is rebuilt when its content
 * key changes (at once) or its geometry does – the scale, the extent, the world – once that change has held for a frame (a
 * zoom or a resize in progress draws live). A camera that slides the layer blits it at the nearest pixel. `draw()` returns
 * false where it cannot help: the caller draws the layer live.
 */
export class LayerCache {
  /** Bitmaps built and blits so far (for the tests). */
  builds = 0;
  blits = 0;
  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private unavailable = false;
  private builtGeom = "";
  private builtContent = "";
  private lastGeom = "";
  private half = 0;
  private fx = 0;
  private fy = 0;

  constructor(private readonly createCanvas: CanvasFactory = defaultCanvasFactory) {}

  /** Blits the layer (building it first with `paint`, in world px, when its keys changed); false when the caller must draw it live. */
  draw(ctx: CanvasRenderingContext2D, cx: number, cy: number, extent: number, geom: string, content: string, paint: (g: CanvasRenderingContext2D) => void): boolean {
    const m = plainTransform(ctx);
    if (!m || this.unavailable) return false;
    const half = Math.ceil(m.k * extent) + 2;
    if (2 * half + 2 > LAYER_CACHE_MAX_SIDE) return false;
    const geomKey = `${geom}|${m.k}|${half}`;
    const devCx = m.k * cx + m.e;
    const devCy = m.k * cy + m.f;
    const held = geomKey === this.lastGeom;
    this.lastGeom = geomKey;
    if (geomKey !== this.builtGeom || content !== this.builtContent) {
      if (geomKey !== this.builtGeom && !held) return false;
      if (!this.build(m.k, cx, cy, devCx, devCy, half, paint)) return false;
      this.builtGeom = geomKey;
      this.builtContent = content;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(this.canvas!, Math.round(devCx - this.fx) - this.half, Math.round(devCy - this.fy) - this.half);
    ctx.restore();
    this.blits++;
    return true;
  }

  private build(k: number, cx: number, cy: number, devCx: number, devCy: number, half: number, paint: (g: CanvasRenderingContext2D) => void): boolean {
    const size = 2 * half + 2;
    if (!this.canvas) {
      this.canvas = this.createCanvas(size, size);
      this.g = this.canvas?.getContext("2d") ?? null;
      if (!this.canvas || !this.g) {
        this.unavailable = true;
        return false;
      }
    }
    const canvas = this.canvas;
    const g = this.g!;
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    this.half = half;
    this.fx = devCx - Math.floor(devCx);
    this.fy = devCy - Math.floor(devCy);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.shadowBlur = 0;
    // world px → the bitmap: the centre at (half + fx, half + fy)
    g.setTransform(k, 0, 0, k, half + this.fx - k * cx, half + this.fy - k * cy);
    g.save();
    paint(g);
    g.restore();
    this.builds++;
    return true;
  }
}

export class BlueprintLayer {
  private readonly tiles = new TilesLayer();
  /** The floor, a rim that does not turn (with its glow), the box, the pegs and the bars. */
  readonly staticLayer: LayerCache;
  /** The standing tiles (redrawn when a tile is hit or breaks). */
  readonly tileLayer: LayerCache;
  private readonly sq: HudSquare = { x0: 0, y0: 0, side: 0 };
  private clockKey = -1;
  private clockText = "";
  private readonly hudKeys: string[] = [];
  private readonly hudTexts: string[] = [];
  /**
   * --- review fix (blueprint) --- Each counter's widest line this run: a corner block is fitted to it, so it never grows back
   * as a count falls and changes size at most when a count gains a digit. A new run (another world, the clock back) resets it.
   */
  private readonly fitWidths: number[] = [];
  private fitRun: object | null = null;
  private fitClock = -1;
  /** HUD lines drawn this frame (the watermark's title block). */
  private lines = 0;
  private arenaFullOn = false;
  /** --- review fix (blueprint) --- The title block and the clock as drawn this frame (world px; w 0: not drawn), for the watermark. */
  readonly hudRect: OverlayRect = { x: 0, y: 0, w: 0, h: 0 };
  readonly clockRect: OverlayRect = { x: 0, y: 0, w: 0, h: 0 };
  /** --- run-verdict --- (round four M3.3) The end banner's title as drawn this frame ("" for none): the page's run-status region says it. */
  bannerTitle = "";
  /** --- review fix (blueprint) --- The rim's line width as last drawn (the overlay keeps clear of it and of the exits' posts). */
  private rimLw = 2;
  private readonly leftLines: OverlayLine[] = [];
  private readonly rightLines: OverlayLine[] = [];
  private readonly arenaBounds: ArenaBounds = { cx: 0, cy: 0, r: 0, box: false, margin: 0 };
  private readonly exitOrder = new Int8Array(4);
  /** The spec the static bitmap was drawn for (a new run of another spec rebuilds it). */
  private staticSpec: object | null = null;
  private staticSerial = 0;
  private readonly tileOpts: TilesRenderOptions = { style: "glass", palette: [], colorBy: "row" };
  /** Trail strokes by colour (three alphas each), cached. */
  private readonly trailColors = new Map<string, string[]>();
  /** Each ball's team as last drawn, and the rings of the balls that changed team (a conquest reads at a glance). */
  private readonly teamOf = new Map<number, number>();
  private teamRun: object | null = null;
  private teamClock = -1;
  private readonly pulses: { x: number; y: number; r: number; color: string; at: number }[] = [];
  /** --- lab-calm-flash --- The visitor asked for reduced motion (followed as it changes, as String Battle's layer does). */
  private reduced = false;
  /**
   * --- lab-crowned --- The transform the balls were drawn under this frame (drawEffects(), inside the page's camera): the
   * overlay draws in screen space after the camera, so it shows the winner through the band only when the two agree.
   */
  private worldMatrix: { a: number; b: number; c: number; d: number; e: number; f: number } | null = null;
  private readonly crowned: WorldBall[] = [];

  constructor(createCanvas: CanvasFactory = defaultCanvasFactory) {
    this.staticLayer = new LayerCache(createCanvas);
    this.tileLayer = new LayerCache(createCanvas);
    // --- lab-calm-flash --- prefers-reduced-motion: the flash becomes a still ring (on the page and in the clips made there)
    try {
      if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
        const query = window.matchMedia("(prefers-reduced-motion: reduce)");
        this.reduced = query.matches;
        query.addEventListener?.("change", (e: MediaQueryListEvent) => {
          this.reduced = e.matches;
        });
      }
    } catch {
      this.reduced = false;
    }
  }

  /** --- lab-calm-flash --- True while the flash is a still ring (prefers-reduced-motion). */
  get reducedMotion() {
    return this.reduced;
  }

  /** Under the balls: the floor, the tiles, the obstacles, the rings and the rim. */
  drawWorld(ctx: CanvasRenderingContext2D, view: BlueprintView, opts: BlueprintRenderOptions) {
    const bp = view.bp;
    const w = view.world;
    if (!bp || !w) return;
    const palette = bp.look.palette;
    const rim = palette[bp.look.rim] ?? palette[0] ?? "#ffffff";
    // --- review fix (uncap-all) --- the Wall Thickness as set, from a floor of 2 px (it stopped at 6: 7 and up did nothing); a
    // still layer too wide for a bitmap draws live, and the page passes a width no wider than any canvas (`visualValue()`)
    const lw = Math.max(2, opts.wallThickness);
    this.rimLw = lw;
    // a rim that turns (exits on a spinning rim) and the rings are drawn every frame; everything else is still
    const rimTurns = w.shape === "circle" && w.exitAt.length > 0 && bp.arena.spinDegPerSec !== 0;
    if (bp !== this.staticSpec) {
      this.staticSpec = bp;
      this.staticSerial++;
    }
    // --- plate-redesign --- the house look: the field, the tiles in the look's palette, then the walls, all flat and live
    const house = houseFrame();
    if (house) {
      drawBlueprintHouseField(ctx, view, house);
      if (bp.tiles && w.tileCount > 0) {
        const o = this.tileOpts;
        o.style = isTileStyle(bp.tiles.style) ? bp.tiles.style : "glass";
        o.palette = blueprintHousePalette(palette);
        o.colorBy = bp.tiles.pitchBy === "col" ? "col" : "row";
        o.lineWidth = undefined;
        o.house = house;
        const paintTiles = (g: CanvasRenderingContext2D) => this.tiles.drawStanding(g, w.tiles, o);
        if (!this.tileLayer.draw(ctx, w.cx, w.cy, w.R + 4, `house|${house.ground}|${house.hair}|${this.staticSerial}|${w.width}x${w.height}|${w.cx},${w.cy},${w.R}`, String(w.tiles.version), paintTiles)) paintTiles(ctx);
        this.tiles.drawTransients(ctx, w.tiles, o);
      }
      drawBlueprintHouseWalls(ctx, view, house, lw);
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    // the still layer: from its bitmap, or live
    const extent = w.R + WALL_HALF + 3 * lw + 2 * RIM_GLOW;
    const geom = `${this.staticSerial}|${w.width}x${w.height}|${w.cx},${w.cy},${w.R}|${lw}|${opts.showWallGlow}`;
    const m = opts.showWallGlow ? plainTransform(ctx) : null;
    // (into the bitmap the glow is blurred once; drawn live, it is a gradient – or nothing on a rotated view)
    if (!this.staticLayer.draw(ctx, w.cx, w.cy, extent, geom, "", (g) => this.paintStatic(g, view, rim, lw, opts.showWallGlow ? -1 : 0, !rimTurns))) this.paintStatic(ctx, view, rim, lw, m ? m.k : 0, !rimTurns);
    // the tiles: the standing ones from their bitmap (redrawn when one is hit), the flashes and breaks live
    if (bp.tiles && w.tileCount > 0) {
      const o = this.tileOpts;
      o.style = isTileStyle(bp.tiles.style) ? bp.tiles.style : "glass";
      o.palette = palette;
      o.colorBy = bp.tiles.pitchBy === "col" ? "col" : "row";
      o.lineWidth = undefined;
      o.house = null; // --- plate-redesign ---
      const paintTiles = (g: CanvasRenderingContext2D) => this.tiles.drawStanding(g, w.tiles, o);
      if (!this.tileLayer.draw(ctx, w.cx, w.cy, w.R + 4, geom, String(w.tiles.version), paintTiles)) paintTiles(ctx);
      this.tiles.drawTransients(ctx, w.tiles, o);
    }
    this.drawLitPegs(ctx, view, rim);
    this.drawSpinners(ctx, view, rim);
    if (w.shape === "rings") this.drawRings(ctx, view, rim, lw, m ? m.k : 0);
    else if (rimTurns) this.drawRim(ctx, view, rim, lw, m ? m.k : 0);
    ctx.restore();
  }

  /**
   * What does not move, in world px (into the bitmap or live): the floor, the pegs at rest, the bumpers and bars, and – when
   * `withRim` – the rim or the box. `glow`: −1 blurred (the bitmap: once), > 0 a gradient (live: device px per world px), 0 none.
   */
  private paintStatic(g: CanvasRenderingContext2D, view: BlueprintView, rim: string, lw: number, glow: number, withRim: boolean) {
    const bp = view.bp!;
    const w = view.world!;
    // the floor: the spec's background, a soft glow of the rim's colour towards the centre
    const bg = bp.look.background;
    const floor = g.createRadialGradient(w.cx, w.cy, 0, w.cx, w.cy, w.R);
    floor.addColorStop(0, withAlpha(mixHex(bg, rim, 0.12), 0.94));
    floor.addColorStop(0.7, withAlpha(mixHex(bg, rim, 0.04), 0.92));
    floor.addColorStop(1, withAlpha(bg, 0.9));
    g.fillStyle = floor;
    g.beginPath();
    if (w.shape === "box") g.rect(w.cx - w.R, w.cy - w.R, 2 * w.R, 2 * w.R);
    else g.arc(w.cx, w.cy, w.R, 0, TWO_PI);
    g.fill();
    // pegs at rest (one path), bumpers (one path, a white ring) – a peg's light is drawn live over it
    const pegFill = withAlpha(mixHex("#e2e8f0", rim, 0.3), 0.92);
    g.beginPath();
    let pegs = false;
    for (let i = 0; i < w.pegX.length; i++) {
      if (w.pegKick[i] !== 0) continue;
      g.moveTo(w.pegX[i] + w.pegR[i], w.pegY[i]);
      g.arc(w.pegX[i], w.pegY[i], w.pegR[i], 0, TWO_PI);
      pegs = true;
    }
    if (pegs) {
      g.fillStyle = pegFill;
      g.fill();
    }
    for (let i = 0; i < w.pegX.length; i++) {
      if (w.pegKick[i] === 0) continue;
      g.beginPath();
      g.arc(w.pegX[i], w.pegY[i], w.pegR[i], 0, TWO_PI);
      g.fillStyle = withAlpha(rim, 0.85);
      g.fill();
      g.lineWidth = Math.max(1.5, 0.25 * w.pegR[i]);
      g.strokeStyle = "rgba(255, 255, 255, 0.85)";
      g.stroke();
    }
    // bars: capsules
    g.lineCap = "round";
    g.strokeStyle = "rgba(226, 232, 240, 0.85)";
    for (let i = 0; i < w.barAx.length; i++) {
      g.lineWidth = Math.max(1, 2 * w.barHalf[i]);
      g.beginPath();
      g.moveTo(w.barAx[i], w.barAy[i]);
      g.lineTo(w.barBx[i], w.barBy[i]);
      g.stroke();
    }
    if (!withRim || (w.shape === "rings" && !w.ringRim)) return; // (--- review fix (blueprint) --- rings inside a solid rim draw it)
    if (w.shape === "box") {
      const x = w.cx - w.R - WALL_HALF;
      const y = w.cy - w.R - WALL_HALF;
      const side = 2 * (w.R + WALL_HALF);
      if (glow > 0) {
        // live: a wide faint line under the wall stands for the glow
        g.lineWidth = 3 * lw;
        g.strokeStyle = withAlpha(rim, 0.22);
        g.strokeRect(x, y, side, side);
      }
      g.lineWidth = lw;
      g.strokeStyle = rim;
      if (glow < 0) {
        g.shadowColor = rim;
        g.shadowBlur = RIM_GLOW;
      }
      g.strokeRect(x, y, side, side);
      g.shadowBlur = 0;
      return;
    }
    this.drawRim(g, view, rim, lw, glow);
  }

  /**
   * The rim: whole, or its arcs between the exits with two white posts at each opening. `k` > 0: the glow as a gradient
   * under the arcs (device px per world px); −1: blurred (into the bitmap); 0: none.
   */
  private drawRim(ctx: CanvasRenderingContext2D, view: BlueprintView, rim: string, lw: number, k: number) {
    const w = view.world!;
    const r = w.R + WALL_HALF;
    const n = w.exitAt.length;
    const rgb = rgbOfHex(rim);
    ctx.lineWidth = lw;
    ctx.strokeStyle = rim;
    ctx.lineCap = "butt";
    const arc = (a0: number, a1: number) => {
      if (k > 0 && rgb) arcGlow(ctx, k, w.cx, w.cy, r, lw, rgb, a0, a1);
      if (k < 0) {
        ctx.shadowColor = rim;
        ctx.shadowBlur = RIM_GLOW;
      }
      ctx.beginPath();
      ctx.arc(w.cx, w.cy, r, a0, a1);
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    if (n === 0) {
      arc(0, TWO_PI);
      return;
    }
    // the openings in angle order, so the arcs between them are drawn in turn (an insertion sort of at most 4 exits)
    const order = this.exitOrder;
    const start = (i: number) => (((w.exitAt[i] + w.rimAngle - w.exitHalf[i]) % TWO_PI) + TWO_PI) % TWO_PI;
    for (let q = 0; q < n; q++) {
      let p = q;
      order[p] = q;
      while (p > 0 && start(order[p - 1]) > start(order[p])) {
        const tmp = order[p - 1];
        order[p - 1] = order[p];
        order[p] = tmp;
        p--;
      }
    }
    for (let q = 0; q < n; q++) {
      const i = order[q];
      const j = order[(q + 1) % n];
      const from = start(i) + 2 * w.exitHalf[i];
      let to = start(j);
      if (to <= from) to += TWO_PI;
      if (to - from > 1e-3) arc(from, to);
    }
    const post = 2.2 * lw + 3;
    // --- lab-doorways --- each opening a lit doorway: the rim's colour, lightened, across the gap – brightest on the rim's
    // line, fading into the arena and outwards (a gradient, never a blur) – between two thicker posts. Nothing reaches past
    // where the old posts' round ends reached (`reach` beyond the rim's line): the overlay keeps clear of exactly that
    // (drawOverlay's margin), so the corner HUD sits where it sat.
    const reach = post + lw / 2;
    const inner = Math.max(0, r - DOORWAY_DEPTH * post);
    const light = mixHex(rim, "#ffffff", 0.4);
    const sill = (r - inner) / (r + reach - inner);
    for (let q = 0; q < n; q++) {
      const a0 = start(q);
      const a1 = a0 + 2 * w.exitHalf[q];
      const glow = ctx.createRadialGradient(w.cx, w.cy, inner, w.cx, w.cy, r + reach);
      glow.addColorStop(0, withAlpha(light, 0));
      glow.addColorStop(sill, withAlpha(light, DOORWAY_ALPHA));
      glow.addColorStop(1, withAlpha(light, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(w.cx, w.cy, r + reach, a0, a1);
      ctx.arc(w.cx, w.cy, inner, a1, a0, true);
      ctx.closePath();
      ctx.fill();
    }
    // the posts: a short white bar across the rim at both edges of every opening, so the way out reads at a glance
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    const postW = Math.max(3, 1.3 * lw);
    ctx.lineWidth = postW;
    ctx.lineCap = "round";
    // (the round end inside `reach`: a thicker post is a little shorter outside)
    const outer = r + Math.max(0, reach - postW / 2);
    ctx.beginPath();
    for (let q = 0; q < n; q++) {
      for (const a of [start(q), start(q) + 2 * w.exitHalf[q]]) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(w.cx + (r - post) * c, w.cy + (r - post) * s);
        ctx.lineTo(w.cx + outer * c, w.cy + outer * s);
      }
    }
    ctx.stroke();
    this.drawFitGauge(ctx, view, light, lw);
  }

  /**
   * --- lab-fit-gauge --- A game that ends when no ball fits through an exit any more (a `fit` count in its finish, Grow or
   * Go): a ghost of the largest ball that still fits (world.exitFitRadius()), snug inside the widest opening and turning with
   * it from the first frame, so the question – can it get out before it no longer fits? – reads before the first bounce.
   * Inside the rim, so the overlay's corners are untouched; none for an exit so wide the ghost would fill half the arena.
   */
  private drawFitGauge(ctx: CanvasRenderingContext2D, view: BlueprintView, light: string, lw: number) {
    const w = view.world!;
    if (!view.bp!.finish.any.some((c) => c.when === "count" && c.what === "fit")) return;
    const fit = w.exitFitRadius();
    if (!(fit > 0) || fit > 0.5 * w.R) return;
    let widest = 0;
    for (const h of w.exitHalf) widest = Math.max(widest, Math.min(h, Math.PI / 2));
    ctx.lineWidth = Math.max(1.5, 0.6 * lw);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fillStyle = withAlpha(light, 0.1);
    ctx.setLineDash([5, 4]);
    for (let i = 0; i < w.exitHalf.length; i++) {
      if (Math.min(w.exitHalf[i], Math.PI / 2) < widest - 1e-9) continue;
      const mid = w.exitAt[i] + w.rimAngle;
      const d = w.R - fit;
      ctx.beginPath();
      ctx.arc(w.cx + d * Math.cos(mid), w.cy + d * Math.sin(mid), fit, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  /** The rings with their gaps (each in its palette colour, its glow as a gradient when `k` > 0) and a broken ring shattering. */
  private drawRings(ctx: CanvasRenderingContext2D, view: BlueprintView, rim: string, lw: number, k: number) {
    const w = view.world!;
    const palette = view.bp!.look.palette;
    const t = view.clockSec; // (the run's clock: it keeps going through the hold, so an effect never freezes at the finish)
    ctx.lineCap = "butt";
    for (let i = 0; i < w.ringR.length; i++) {
      const r = w.ringR[i];
      if (w.ringAlive[i]) {
        const hue = palette[i % palette.length] ?? rim;
        const gap = w.ringGapAt[i];
        const a0 = gap + w.ringGapHalf;
        const a1 = gap - w.ringGapHalf + TWO_PI;
        const rgb = k > 0 ? rgbOfHex(hue) : null;
        if (rgb) arcGlow(ctx, k, w.cx, w.cy, r, lw, rgb, a0, a1);
        ctx.strokeStyle = hue;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(w.cx, w.cy, r, a0, a1);
        ctx.stroke();
      } else {
        const age = t - w.ringBrokeAt[i];
        if (w.ringBrokeAt[i] >= 0 && age >= 0 && age < RING_BREAK_SEC) {
          // the ring shatters: its pieces fly outwards, turning a little, from white-hot to its colour, and fade
          const u = age / RING_BREAK_SEC;
          const out = r * (1 + RING_SHARD_SPREAD * (1 - (1 - u) * (1 - u)));
          const hue = palette[i % palette.length] ?? rim;
          const step = TWO_PI / RING_SHARDS;
          const base = w.ringGapAt[i];
          ctx.strokeStyle = withAlpha(mixHex(hue, "#ffffff", 0.6 * (1 - u)), 1 - u);
          ctx.lineWidth = Math.max(1, lw * (1.3 - 0.8 * u));
          ctx.lineCap = "round";
          ctx.beginPath();
          for (let k = 0; k < RING_SHARDS; k++) {
            const a = base + k * step + (k % 2 === 0 ? 0.18 : -0.18) * u;
            const a0 = a + 0.14 * step;
            ctx.moveTo(w.cx + out * Math.cos(a0), w.cy + out * Math.sin(a0));
            ctx.arc(w.cx, w.cy, out, a0, a + 0.86 * step);
          }
          ctx.stroke();
          ctx.lineCap = "butt";
        }
      }
    }
  }

  /** The pegs hit in the last `PEG_GLOW_SEC`: a halo in the rim's colour and a white core (no blur). */
  private drawLitPegs(ctx: CanvasRenderingContext2D, view: BlueprintView, rim: string) {
    const w = view.world!;
    const t = view.clockSec; // (the run's clock: it keeps going through the hold, so an effect never freezes at the finish)
    for (let i = 0; i < w.pegX.length; i++) {
      const glow = 1 - (t - w.pegHitAt[i]) / PEG_GLOW_SEC;
      if (!(glow > 0) || glow > 1) continue;
      ctx.beginPath();
      ctx.arc(w.pegX[i], w.pegY[i], w.pegR[i] * (1.6 + 0.9 * glow), 0, TWO_PI);
      ctx.fillStyle = withAlpha(rim, 0.38 * glow);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w.pegX[i], w.pegY[i], w.pegR[i], 0, TWO_PI);
      ctx.fillStyle = withAlpha("#ffffff", 0.55 + 0.45 * glow);
      ctx.fill();
    }
  }

  /** The spinners: capsules in the rim's colour turning round a white hub. */
  private drawSpinners(ctx: CanvasRenderingContext2D, view: BlueprintView, rim: string) {
    const w = view.world!;
    if (!w.spinX.length) return;
    ctx.lineCap = "round";
    ctx.strokeStyle = withAlpha(rim, 0.95);
    for (let i = 0; i < w.spinX.length; i++) {
      const c = Math.cos(w.spinAngle[i]) * w.spinLen[i];
      const s = Math.sin(w.spinAngle[i]) * w.spinLen[i];
      ctx.lineWidth = Math.max(1, 2 * w.spinHalf[i]);
      ctx.beginPath();
      ctx.moveTo(w.spinX[i] - c, w.spinY[i] - s);
      ctx.lineTo(w.spinX[i] + c, w.spinY[i] + s);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(w.spinX[i], w.spinY[i], Math.max(1.5, w.spinHalf[i]), 0, TWO_PI);
      ctx.fill();
    }
  }

  /**
   * A ball's trail while the spec's look asks for one: a streak in the ball's own colour, thinner and fainter towards its
   * end – three strokes (the oldest third, the middle, the newest), so a swarm costs three paths a ball.
   */
  drawTrail(ctx: CanvasRenderingContext2D, ball: Ball, color: string, thickness: number) {
    const len = ball.trail.length;
    if (len < 2) return;
    let shades = this.trailColors.get(color);
    if (!shades) {
      shades = [withAlpha(color, 0.1), withAlpha(color, 0.22), withAlpha(color, 0.4)];
      if (this.trailColors.size > 64) this.trailColors.clear();
      this.trailColors.set(color, shades);
    }
    const at = (i: number) => ball.trail[(ball.trailIndex + i) % len];
    // (a streak, not a stick: a big ball's trail stays as thin as a 9 px ball's)
    const width = Math.min(ball.radius, TRAIL_MAX_RADIUS) * Math.max(0.2, thickness);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let part = 0; part < 3; part++) {
      const from = Math.floor((part * (len - 1)) / 3);
      const to = part === 2 ? len - 1 : Math.floor(((part + 1) * (len - 1)) / 3);
      if (to <= from) continue;
      ctx.strokeStyle = shades[part];
      ctx.lineWidth = width * (0.35 + 0.25 * part);
      ctx.beginPath();
      const a = at(from);
      ctx.moveTo(a.x, a.y);
      for (let i = from + 1; i <= to; i++) {
        const b = at(i);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Over the balls: the rings of the balls that just changed team, their labels (tier or hit points) and the spec's flash. */
  drawEffects(ctx: CanvasRenderingContext2D, view: BlueprintView) {
    const w = view.world;
    if (!w) return;
    // --- lab-crowned --- the transform the balls were drawn under (the overlay compares it with its own)
    const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
    this.worldMatrix = m ? { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f } : null;
    // --- plate-redesign --- the house look: the team changes' rings, the labels and the flash, flat (blueprintHouseRenderer.ts)
    const house = houseFrame();
    if (house) {
      this.drawTeamPulses(ctx, view);
      drawBlueprintHouseMarks(ctx, view, house);
      return;
    }
    ctx.save();
    this.drawTeamPulses(ctx, view);
    if (view.showTiers || view.showHp) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
      ctx.lineJoin = "round";
      for (const b of w.balls) {
        if (!b.alive || b.r < 6) continue;
        const text = ballLabel(view, b);
        if (!text) continue;
        const fs = Math.max(8, Math.min(28, 0.95 * b.r));
        ctx.font = clipFont(Number(fs.toFixed(1)), 700); // --- plate-redesign --- (the shared type)
        ctx.lineWidth = Math.max(1.5, 0.18 * fs);
        ctx.strokeText(text, b.x, b.y + 0.04 * fs);
        ctx.fillText(text, b.x, b.y + 0.04 * fs);
      }
    }
    const flash = 1 - (view.clockSec - view.flashAtSec) / 0.3;
    if (flash > 0 && this.reduced) {
      // --- lab-calm-flash --- under reduced motion: a still ring where it happened, in the colour of what made it, fading
      // over the same 0.3 s – it never grows, and nothing washes over the arena (the full flash doubled its brightness)
      ctx.strokeStyle = withAlpha(view.bp?.look.palette[view.flashColor] ?? "#ffffff", CALM_FLASH_ALPHA * flash);
      ctx.lineWidth = Math.max(2, 0.012 * w.R);
      ctx.beginPath();
      ctx.arc(view.flashX, view.flashY, CALM_FLASH_RADIUS * w.R, 0, TWO_PI);
      ctx.stroke();
    } else if (flash > 0) {
      // --- blueprint-catalog-c2 --- review fix (C2): the flash glows out from where it happened, white at its heart and in
      // the colour of what made it further out (a flat white veil over a dark arena read as a grey fog, not a blast)
      const hue = view.bp?.look.palette[view.flashColor] ?? "#ffffff";
      const glow = ctx.createRadialGradient(view.flashX, view.flashY, 0, view.flashX, view.flashY, 1.6 * w.R);
      glow.addColorStop(0, withAlpha("#ffffff", 0.75 * flash));
      glow.addColorStop(0.18, withAlpha(hue, 0.6 * flash));
      glow.addColorStop(1, withAlpha(hue, 0.12 * flash));
      ctx.fillStyle = glow;
      ctx.beginPath();
      if (w.shape === "box") ctx.rect(w.cx - w.R, w.cy - w.R, 2 * w.R, 2 * w.R);
      else ctx.arc(w.cx, w.cy, w.R, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * A ball that changed team since the last frame (a hit converted it) rings out in its new colour: a ring that grows and
   * fades over `TEAM_PULSE_SEC` of the run. The teams are compared frame to frame, so a new run, a restart or a run that went
   * back in time starts over; a paused frame adds nothing.
   */
  private drawTeamPulses(ctx: CanvasRenderingContext2D, view: BlueprintView) {
    const w = view.world!;
    const t = view.clockSec; // (the run's clock: it keeps going through the hold, so an effect never freezes at the finish)
    if (w !== this.teamRun || t < this.teamClock) {
      this.teamRun = w;
      this.teamOf.clear();
      this.pulses.length = 0;
    }
    if (t > this.teamClock) {
      for (const b of w.balls) {
        if (!b.alive) continue;
        const was = this.teamOf.get(b.id);
        if (was !== undefined && was !== b.team && this.pulses.length < TEAM_PULSE_MAX) this.pulses.push({ x: b.x, y: b.y, r: b.r, color: b.ball.color, at: t });
        this.teamOf.set(b.id, b.team);
      }
      if (this.teamOf.size > 4 * w.balls.length + 64) {
        // (the balls that left: forgotten now and then)
        const alive = new Set(w.balls.map((b) => b.id));
        for (const id of this.teamOf.keys()) if (!alive.has(id)) this.teamOf.delete(id);
      }
    }
    this.teamClock = t;
    let keep = 0;
    const house = houseFrame(); // --- plate-redesign ---
    for (const p of this.pulses) {
      const u = (t - p.at) / TEAM_PULSE_SEC;
      if (u >= 1) continue;
      this.pulses[keep++] = p;
      // (--- plate-redesign --- the house look: one hairline ring in the new colour)
      if (house) {
        drawBlueprintHousePulse(ctx, p.x, p.y, p.r, p.color, (t - p.at) * 1000, house);
        continue;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1.2 + 1.8 * u), 0, TWO_PI);
      ctx.strokeStyle = withAlpha(p.color, 0.85 * (1 - u));
      ctx.lineWidth = Math.max(1.5, 0.35 * p.r * (1 - u));
      ctx.stroke();
    }
    this.pulses.length = keep;
  }

  /**
   * The recorder's square: the title and up to two HUD counters at its top left, the clock at its top right, ARENA FULL under
   * it and, once the run is over, the end banner in the middle – the corners in the frame's free band when it has one
   * (overlayPlacement()); `inset` moves them below the page's buttons. --- review fix (blueprint) --- A frame without a free
   * band sets each corner block clear of the arena (fitCorner(): smaller when it must, above the inset when only there it
   * keeps clear), and on a plate at full size only when nothing keeps it clear (a box that fills the square). --- review fix
   * (blueprint) --- A `recorded` frame (a recording or an export: the clip is the square alone) draws them in the square's
   * corners whatever the frame's shape, so every clip carries the title, the counters, the clock and ARENA FULL.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: BlueprintView, labels: BlueprintLabels, inset = 0, recorded = false) {
    this.bannerTitle = ""; // --- run-verdict ---
    const bp = view.bp;
    const w = view.world;
    if (!bp || !w) return;
    const sq = recorderSquare(w.width, w.height, this.sq);
    const fs = Math.max(11, 0.03 * sq.side);
    const cat = view.catalogId ? labels.catalog[view.catalogId] : undefined;
    const accent = bp.look.palette[bp.look.rim] ?? "#22d3ee";
    // (a game from a link says so under its title: its name and lines are its author's, not the site's)
    const marker = view.catalogId === "" && labels.fromLink ? labels.fromLink : "";
    // --- plate-redesign --- the house look: the overlay is the head block's (nothing over the arena)
    if (houseFrame()) {
      this.hudRect.w = 0;
      this.clockRect.w = 0;
      this.lines = 0;
      this.houseOverlay(view, labels, cat, marker);
      return;
    }
    const lines = 1 + (marker ? 1 : 0) + view.hud.length;
    const blockH = (lines + 0.5) * 1.1 * fs;
    const place = overlayPlacement(w.width, w.height, sq, blockH, inset, recorded);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.lineJoin = "round";
    // (an outline, not a blur: the text reads on any floor; `k` the block's scale)
    const text = (s: string, x: number, y: number, size: number, k: number) => {
      ctx.lineWidth = Math.max(2 * k, 0.22 * size);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
      ctx.strokeText(s, x, y, place.maxWidth * k);
      ctx.fillText(s, x, y, place.maxWidth * k);
    };
    const font = (weight: number, size: number) => textFont(Number(size.toFixed(1)), Math.min(700, weight)); // --- plate-redesign --- (the shared type)
    const title = cat?.name ?? bp.meta.name;
    for (let i = 0; i < view.hud.length; i++) {
      const h = view.hud[i];
      const label = cat?.hud?.[i] ?? h.label ?? h.show;
      const key = `${label}|${h.value}`;
      if (this.hudKeys[i] !== key) {
        this.hudKeys[i] = key;
        this.hudTexts[i] = label ? `${sentence(label)} ${h.value}` : h.value;
      }
    }
    // the block's lines at full size: the title, the link's marker, the counters (their widths for the fit, the plate and
    // the watermark)
    const L = this.leftLines;
    L.length = 0;
    ctx.font = font(800, 0.9 * fs);
    L.push({ width: ctx.measureText(title).width, size: 0.9 * fs, at: 0.5 * fs });
    if (marker) {
      ctx.font = font(700, 0.62 * fs);
      L.push({ width: ctx.measureText(marker).width, size: 0.62 * fs, at: 1.5 * fs });
    }
    ctx.font = font(700, 0.78 * fs);
    // (a counter at its widest this run: the block keeps its size while the counts move)
    if (w !== this.fitRun || view.clockSec < this.fitClock) {
      this.fitRun = w;
      this.fitWidths.length = 0;
    }
    this.fitClock = view.clockSec;
    for (let i = 0; i < view.hud.length; i++) {
      this.fitWidths[i] = Math.max(this.fitWidths[i] ?? 0, ctx.measureText(this.hudTexts[i]).width);
      L.push({ width: this.fitWidths[i], size: 0.78 * fs, at: (0.5 + 1.1 * (i + 1 + (marker ? 1 : 0))) * fs });
    }
    let width = 0;
    for (const l of L) width = Math.max(width, l.width);
    width = Math.min(width, place.maxWidth);
    // no free band: the corners, clear of the arena (the rim's line, the exits' posts and a little glow) where they can be
    const a = this.arenaBounds;
    a.cx = w.cx;
    a.cy = w.cy;
    a.r = w.R;
    a.box = w.shape === "box";
    a.margin = WALL_HALF + this.rimLw / 2 + (w.exitAt.length > 0 ? 2.2 * this.rimLw + 3 : 4);
    const tops = inset > 0 ? [place.top, place.top - inset] : [place.top];
    const fitL = place.plate ? fitCorner(L, place.left, false, tops, a, place.maxWidth) : null;
    const top = fitL ? fitL.top : place.top;
    const k = fitL ? fitL.scale : 1;
    const r = this.hudRect;
    r.x = place.left - 0.35 * fs * k;
    r.y = top - 0.2 * fs * k;
    r.w = (width + 0.7 * fs) * k;
    r.h = blockH * k;
    if (place.plate && !fitL) plate(ctx, r, 0.4 * fs);
    ctx.font = font(800, 0.9 * fs * k);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    text(title, place.left, top + 0.5 * fs * k, 0.9 * fs * k, k);
    this.lines = 1;
    if (marker) {
      ctx.font = font(700, 0.62 * fs * k);
      ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
      text(marker, place.left, top + 1.5 * fs * k, 0.62 * fs * k, k);
      this.lines++;
    }
    for (let i = 0; i < view.hud.length; i++) {
      ctx.font = font(700, 0.78 * fs * k);
      ctx.fillStyle = i === 0 ? accent : "rgba(255, 255, 255, 0.82)";
      text(this.hudTexts[i], place.left, top + (0.5 + 1.1 * (i + 1 + (marker ? 1 : 0))) * fs * k, 0.78 * fs * k, k);
      this.lines++;
    }
    // the clock: seconds left until the timeout – one clock on screen (none when a HUD counter shows the time), and only
    // near the end, so a long timeout never promises a long game; ARENA FULL under it
    const left = Math.max(0, Math.ceil(view.timeoutSec - view.timeSec));
    const showClock = !view.result.finished && left <= CLOCK_LAST_SEC && !view.hud.some((h) => h.show === "time");
    this.arenaFullOn = view.clockSec - view.arenaFullAtSec < ARENA_FULL_SEC;
    if (showClock && left !== this.clockKey) {
      this.clockKey = left;
      this.clockText = labels.timeLeft(left);
    }
    const R = this.rightLines;
    R.length = 0;
    if (showClock) {
      ctx.font = font(700, 0.85 * fs);
      R.push({ width: ctx.measureText(this.clockText).width, size: 0.85 * fs, at: 0.5 * fs });
    }
    if (this.arenaFullOn) {
      ctx.font = font(800, 0.75 * fs);
      R.push({ width: ctx.measureText(labels.arenaFull).width, size: 0.75 * fs, at: (showClock ? 1.6 : 0.5) * fs });
    }
    const c = this.clockRect;
    c.w = 0;
    if (R.length > 0) {
      let rightW = 0;
      for (const l of R) rightW = Math.max(rightW, l.width);
      const fitR = place.plate ? fitCorner(R, place.right, true, tops, a, place.maxWidth) : null;
      const rTop = fitR ? fitR.top : place.top;
      const kr = fitR ? fitR.scale : 1;
      c.w = (Math.min(rightW, place.maxWidth) + 0.7 * fs) * kr;
      c.x = place.right + 0.35 * fs * kr - c.w;
      c.y = rTop - 0.2 * fs * kr;
      c.h = (R.length * 1.1 + 0.3) * fs * kr;
      if (place.plate && !fitR) plate(ctx, c, 0.4 * fs);
      ctx.textAlign = "right";
      if (showClock) {
        ctx.font = font(700, 0.85 * fs * kr);
        ctx.fillStyle = left <= 5 ? "#fb7185" : "rgba(255, 255, 255, 0.82)";
        text(this.clockText, place.right, rTop + 0.5 * fs * kr, 0.85 * fs * kr, kr);
      }
      if (this.arenaFullOn) {
        ctx.font = font(800, 0.75 * fs * kr);
        ctx.fillStyle = "#fbbf24";
        text(labels.arenaFull, place.right, rTop + (showClock ? 1.6 : 0.5) * fs * kr, 0.75 * fs * kr, kr);
      }
    }
    ctx.restore();
    // --- lab-crowned --- the winner through the band only where the balls were drawn in this space: never under the page's
    // Camera Zoom, Follow or shake, whose transform the overlay no longer has (a frame without drawEffects() knows no camera)
    const facts = DRAWN.get(view) ?? { crowned: 0, reducedMotion: false };
    DRAWN.set(view, facts);
    facts.reducedMotion = this.reduced;
    facts.crowned = view.result.finished ? this.drawBanner(ctx, view, labels, sq, this.sameSpace(ctx)) : 0;
    this.worldMatrix = null;
  }

  /**
   * --- plate-redesign --- The house look's words, handed to the head block: the game's name as the quiet line over the hook
   * (a game from a link says so after it; the clock takes the line in its last seconds, the arena-full notice while it
   * shows), the HUD's counters (`blueprintHouseCounters()`: the first as the counter with the second at the end of the quiet
   * line, or two teams' counts as one score), and once the run is over the result line as the verdict, with the winner's
   * colour square and when it ended as the result.
   */
  private houseOverlay(view: BlueprintView, labels: BlueprintLabels, cat: BlueprintCatalogLabels | undefined, marker: string) {
    const bp = view.bp!;
    const facts = DRAWN.get(view) ?? { crowned: 0, reducedMotion: false };
    DRAWN.set(view, facts);
    facts.reducedMotion = this.reduced;
    facts.crowned = 0;
    this.worldMatrix = null;
    const left = Math.max(0, Math.ceil(view.timeoutSec - view.timeSec));
    const showClock = !view.result.finished && left <= CLOCK_LAST_SEC && !view.hud.some((h) => h.show === "time");
    this.arenaFullOn = view.clockSec - view.arenaFullAtSec < ARENA_FULL_SEC;
    if (showClock && left !== this.clockKey) {
      this.clockKey = left;
      this.clockText = labels.timeLeft(left);
    }
    const name = cat?.name ?? bp.meta.name;
    const { counter, reserve, second } = blueprintHouseCounters(view, cat?.hud, headOpen()?.locale);
    const line = this.arenaFullOn ? labels.arenaFull : showClock ? this.clockText : marker ? `${name} · ${marker}` : name;
    handHook("", 1, second && !view.result.finished ? `${line} · ${second}` : line);
    if (view.result.finished) {
      const title = endTitle(view, labels);
      if (!title) return;
      this.bannerTitle = title; // --- run-verdict ---
      const winner = view.result.winner;
      handVerdict(title, houseSeconds(endTimeTenths(view.result.timeSec)), winner >= 0 ? blueprintHouseColor(bp.look.palette[winner % bp.look.palette.length] ?? "") || undefined : undefined);
      return;
    }
    if (counter) handCounter(counter, reserve);
  }

  /** --- lab-crowned --- Whether the overlay draws in the space the balls were drawn in this frame (the page's camera is plain). */
  private sameSpace(ctx: CanvasRenderingContext2D): boolean {
    const a = this.worldMatrix;
    const b = a && typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
    if (!a || !b) return true;
    const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y));
    return near(a.a, b.a) && near(a.b, b.b) && near(a.c, b.c) && near(a.d, b.d) && near(a.e, b.e) && near(a.f, b.f);
  }

  /**
   * The end banner in the middle of the square: the result line (fitted to the square) in the winner's colour over a dark
   * band, and when the run ended under it, popping in on the run's clock. Drawn opaque, whatever alpha the frame left.
   * --- lab-crowned --- With `crown`, the winning balls (crownedBalls()) show through the band – clipped to it, in their own
   * colour with a white ring – under its hairline and its words, so a ball never covers the title. Returns how many.
   */
  private drawBanner(ctx: CanvasRenderingContext2D, view: BlueprintView, labels: BlueprintLabels, sq: HudSquare, crown: boolean): number {
    const title = endTitle(view, labels);
    if (!title) return 0;
    const sub = endSub(view, labels);
    const color = endColor(view);
    const { scale, alpha } = bannerPop(view.clockSec - view.result.timeSec);
    if (alpha <= 0) return 0;
    this.bannerTitle = title; // --- run-verdict --- (round four M3.3)
    const cx = sq.x0 + sq.side / 2;
    const cy = sq.y0 + sq.side / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let fs = Math.max(20, 0.075 * sq.side);
    ctx.font = clipFont(Number(fs.toFixed(1)), 700); // --- plate-redesign --- (the shared type)
    const width = ctx.measureText(title).width;
    const room = 0.84 * sq.side;
    if (width > room) {
      fs = Math.max(12, (fs * room) / width);
      ctx.font = clipFont(Number(fs.toFixed(1)), 700);
    }
    const tw = Math.min(room, ctx.measureText(title).width);
    const sfs = Math.max(10, 0.4 * fs);
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    // the band: dark, rounded, a hairline of the winner's colour
    const bw = tw + 1.4 * fs;
    const bh = 1.55 * fs + 1.3 * sfs;
    const r = Math.min(0.35 * fs, bh / 2);
    const band = () => {
      ctx.beginPath();
      ctx.moveTo(-bw / 2 + r, -bh / 2);
      ctx.arcTo(bw / 2, -bh / 2, bw / 2, bh / 2, r);
      ctx.arcTo(bw / 2, bh / 2, -bw / 2, bh / 2, r);
      ctx.arcTo(-bw / 2, bh / 2, -bw / 2, -bh / 2, r);
      ctx.arcTo(-bw / 2, -bh / 2, bw / 2, -bh / 2, r);
      ctx.closePath();
    };
    band();
    ctx.fillStyle = "rgba(6, 8, 16, 0.72)";
    ctx.fill();
    // --- lab-crowned --- the winner shows through the band (back in world px, clipped to it)
    const crowned = this.crowned;
    if (crown) crownedBalls(view, crowned);
    else crowned.length = 0;
    // --- lab-crowned --- (round four M2 review) only the discs the band shows: a winner away from it leaves no pixel there, and
    // the dataset's count says what the viewer sees (its band in world px: the square's centre, scaled by the pop-in)
    keepInBand(crowned, cx, cy, (scale * bw) / 2, (scale * bh) / 2, scale * r);
    if (crowned.length > 0) {
      ctx.save();
      ctx.clip();
      ctx.scale(1 / scale, 1 / scale);
      ctx.translate(-cx, -cy);
      ctx.lineWidth = CROWNED_RING;
      ctx.strokeStyle = "#ffffff";
      for (const b of crowned) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TWO_PI);
        ctx.fillStyle = b.ball.color;
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      band();
    }
    ctx.lineWidth = Math.max(1.5, 0.06 * fs);
    ctx.strokeStyle = withAlpha(color, 0.75);
    ctx.stroke();
    const ty = -bh / 2 + 0.95 * fs;
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, 0.14 * fs);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    ctx.strokeText(title, 0, ty, room);
    ctx.fillStyle = color;
    ctx.fillText(title, 0, ty, room);
    ctx.font = textFont(Number(sfs.toFixed(1)), 600); // --- plate-redesign ---
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.fillText(sub, 0, ty + 0.62 * fs + 0.55 * sfs);
    ctx.restore();
    return crowned.length;
  }

  /** The HUD this frame drew, so the live watermark badge keeps clear of it: the title block and the clock where they were drawn. */
  noteHud(hud: LiveHud, sq: HudSquare, inset: number) {
    if (this.hudRect.w <= 0) {
      noteTitleBlock(hud, sq, inset, Math.max(this.lines, this.arenaFullOn ? 2 : 1), "both");
      return;
    }
    hud.block(this.hudRect.x, this.hudRect.y, this.hudRect.w, this.hudRect.h);
    if (this.clockRect.w > 0) hud.block(this.clockRect.x, this.clockRect.y, this.clockRect.w, this.clockRect.h);
  }
}

/** The data-blueprint-* attributes the canvas mirrors for tools and the smoke test. */
export const BLUEPRINT_DATA_KEYS = ["blueprintName", "blueprintCatalog", "blueprintFinished", "blueprintReason", "blueprintResult", "blueprintBanner", "blueprintHud", "blueprintBalls", "blueprintTiles", "blueprintTime", "blueprintSteps", "blueprintDropped", "blueprintFault", "blueprintEscaped", "blueprintCrowned", "blueprintReducedMotion"];

/** Writes the view's state into the data-blueprint-* attributes (`set` only writes a changed value). */
export class BlueprintDataset {
  write(view: BlueprintView, set: (key: string, value: string) => void, labels: BlueprintLabels = DEFAULT_BLUEPRINT_LABELS) {
    set("blueprintName", view.bp?.meta.name ?? "");
    set("blueprintCatalog", view.catalogId);
    set("blueprintFinished", view.result.finished ? "1" : "0");
    set("blueprintReason", view.result.reason ?? "");
    set("blueprintResult", view.result.result);
    // the banner as drawn (a catalog game's line in the page's language) and the HUD's counters ("label value|…")
    set("blueprintBanner", view.result.finished ? endTitle(view, labels) : "");
    const cat = view.catalogId ? labels.catalog[view.catalogId] : undefined;
    let hud = "";
    for (let i = 0; i < view.hud.length; i++) hud += `${i ? "|" : ""}${cat?.hud?.[i] ?? view.hud[i].label ?? view.hud[i].show} ${view.hud[i].value}`;
    set("blueprintHud", hud);
    set("blueprintBalls", String(view.balls));
    set("blueprintTiles", String(view.tiles));
    set("blueprintTime", view.timeSec.toFixed(1));
    set("blueprintSteps", String(view.steps));
    set("blueprintDropped", String(view.dropped));
    set("blueprintFault", view.faults > 0 ? "1" : "0");
    set("blueprintEscaped", String(view.escaped));
    // --- lab-crowned --- --- lab-calm-flash --- what the layer drew of it last frame: the balls shown through the end
    // banner, and whether its flash is the still ring of reduced motion
    const drawn = DRAWN.get(view);
    set("blueprintCrowned", String(drawn?.crowned ?? 0));
    set("blueprintReducedMotion", drawn?.reducedMotion ? "1" : "0");
  }
}

/** --- review fix (blueprint) --- A dark rounded plate behind overlay text that sits over the arena (a square frame). */
function plate(ctx: CanvasRenderingContext2D, r: OverlayRect, radius: number) {
  const rr = Math.min(radius, r.h / 2, r.w / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + rr, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rr);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rr);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rr);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rr);
  ctx.closePath();
  ctx.fillStyle = "rgba(6, 8, 16, 0.62)";
  ctx.fill();
}
