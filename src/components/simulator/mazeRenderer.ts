import type { Ball } from "@/lib/physics/types";
import { MZ_DX, MZ_DY, MZ_E, MZ_N, MZ_S, MZ_W, mazeWallH, mazeWallV, type MazeField, type MazeGrid } from "@/lib/physics/mazeGrid";
import { MZ_PALETTE, mazeBallName, mazeProgress, type MazeView } from "@/lib/physics/modes/maze";
import type { TeamEntry } from "@/lib/teams";
import { inCaptionColumn } from "@/lib/captions";
import { EndBannerLayer, contrast, drawEndBannerStrip, luminance } from "./endBanner"; // --- end-banner --- (--- maze-own-trails --- round four M1.2: luminance, contrast)
// --- plate-redesign --- (the house look: mazeHouseRenderer.ts draws the walls, the runners and the row over the maze; every word in the clip's type)
import { handCounter } from "@/lib/recording/headBlock";
import { clipFont, sentenceCase, textFont } from "./clipType";
import { houseSeconds } from "./houseEvents";
import { drawMazeHouseList, drawMazeHouseBodies, drawMazeHouseHits, drawMazeHouseWalls, mazeHouseLeader, mazeHousePath, mazeHouseWall } from "./mazeHouseRenderer";
import { houseMargin, houseViewNow } from "./houseView"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer";
import { houseSideColor, houseSideName, type HouseListRow } from "./sideHouse";

/**
 * Canvas drawing of the Maze escape mode (feature odd-maze; lib/physics/modes/maze.ts), one `MazeLayer` per draw loop,
 * called at fixed points of the frame by Canvas.tsx:
 *
 *  - `drawStage()` (world space, under the balls): the near-black field, the painted trail ("blood": every cell and
 *    passage a ball went through, stamped incrementally into a layer of its own), the glowing walls (drawn once per maze
 *    into a cached layer: merged wall runs with a soft glow, the red entrance chute and slot, the exit chevron), the walls
 *    flaring where they were just hit, and the fog over the cells no ball has visited (a clear circle travels with every
 *    ball);
 *  - `drawBodies()` (world space, the ball pass): soft colour halos, a ring in each racer's colour between two dark
 *    edges (--- maze-racer-ring ---), glossy bodies, the names of a team roster;
 *  - `drawOverlay()` (screen space, inside the square the recorder exports): the "FLASHING LIGHTS – THE END GETS
 *    INTENSE" badge, the HUD – a distance-to-exit bar per ball – and the verdict banner with the maze's rule under an escape (with a
 *    roster the teams banner takes over once the run is finished).
 *
 * Visual only: it reads the view and never writes to the engine. The cached layers are rebuilt only when the maze, the
 * canvas size or a colour changes; steady-state frames allocate nothing but the HUD's few number strings.
 */

export interface MazeLabels {
  /** The HUD title: "MAZE". */
  title: string;
  badgeTop: string;
  badgeBottom: string;
  /** The finishing place in the HUD, short: "#[place]". */
  out: (place: number) => string;
  /** "[name] ESCAPED" – the first ball through the exit. */
  wins: (name: string) => string;
  /** "in [seconds]s". */
  time: (seconds: string) => string;
  /** The clip limit came with nobody out: "TIME'S UP" and "[name] got closest". */
  timeUp: string;
  closest: (name: string) => string;
  /** The caption under an escape's banner: the maze's rule. (--- tone-sweep --- round five M1.1: was a joke at the red trail) */
  caption: string;
  /** Name of an unnamed roster team: "Team 3". */
  team: (n: number) => string;
  /** --- plate-redesign --- The house look: the label over the head block's count, the leader's passages left ("steps to the exit"). */
  toExit?: string;
}

export const DEFAULT_MAZE_LABELS: MazeLabels = {
  title: "Maze",
  badgeTop: "Flashing lights",
  badgeBottom: "The end gets intense",
  out: (place) => `#${place}`,
  wins: (name) => `${name} escaped`,
  time: (seconds) => `in ${seconds}s`,
  timeUp: "Time's up",
  closest: (name) => `${name} got closest`,
  caption: "first ball out wins", // --- tone-sweep --- (the messages' Maze.canvasCaption)
  team: (n) => `Team ${n}`,
  toExit: "steps to the exit",
};

export interface MazeRenderOptions {
  /** Device pixel ratio of the canvas. */
  dpr: number;
  /** The team roster (its colours and names play the first balls); empty = the palette. */
  roster: readonly TeamEntry[];
  /** Names above the balls (a roster's "ball names" switch). */
  showNames: boolean;
  /** The walls glow where they were just hit (the Visual section's Wall Glow). */
  showWallGlow: boolean;
  labels: MazeLabels;
  /** Simulation time now (ms). */
  nowMs: number;
  /** Canvas size in CSS px. */
  width: number;
  height: number;
}

const TWO_PI = Math.PI * 2;
/** The smallest font (CSS px) the badge and the HUD shrink to while they make room for the maze (a tiny canvas: the export scales it up). */
const MIN_OVERLAY_FONT = 4;
/** How long a wall flares after a hit (simulation ms). */
const HIT_GLOW_MS = 320;
// --- maze-scoreboard --- (round four M1.2) The HUD's type and rows, in its font size: a distance bar is at least MAZE_HUD_BAR long,
// and a racer takes MAZE_HUD_ROW on one line or MAZE_HUD_ROW_STACKED on two (its name; its bar and distance under it).
const MAZE_HUD_BAR = 2.4;
const MAZE_HUD_ROW = 1.45;
const MAZE_HUD_ROW_STACKED = 2.3;
/** The HUD's font (CSS px) before it shrinks into the band beside the maze: 9 px at least, 2.4 % of the square's side. */
export function mazeHudFont(side: number): number {
  return Math.max(9, 0.024 * side);
}
interface HudFit {
  fs: number;
  nameW: number;
  tagW: number;
  titleFs: number;
  w: number;
  h: number;
  stacked: boolean;
}
// --- end maze-scoreboard ---
/** The fog's clear circle around a ball, in cells. */
const FOG_RADIUS = 2.6;
const FOG_RGB: [number, number, number] = [3, 6, 5];
const BANNER_DELAY_MS = 200;
/**
 * --- end-banner --- The winner's banner covers the middle of the maze for this long (simulation ms from when it shows); then,
 * while the others run on, it is a strip under the maze, and the whole banner again once the run is over.
 */
export const MAZE_BANNER_FULL_MS = 2200;

/**
 * --- end-banner --- Where the strip goes: its centre (a share of the square's side from the square's left edge) and the
 * widest it may be (a share of the side). It has to leave both bottom corners to the watermark's badge, which is up to a
 * quarter of the side wide: a square or landscape frame keeps its badge 7.5 % from the square's sides, a 9:16 export – its
 * safe zone runs from 6 % to 87.5 % of the width – 8.5 % from the left and 15 % from the right, so there the free middle
 * is narrower and left of the centre. A strip that touched both corners sent the badge up into the maze.
 */
export function mazeStripPlace(portrait: boolean): { centre: number; maxWidth: number } {
  return portrait ? { centre: 0.4675, maxWidth: 0.26 } : { centre: 0.5, maxWidth: 0.34 };
}

/**
 * --- end-banner --- What the verdict's banner is at simulation time `nowMs`: nothing before the verdict (and for
 * BANNER_DELAY_MS after it), the whole banner across the maze for MAZE_BANNER_FULL_MS and again once the run is over, a
 * strip under the maze in between, while the other balls run on.
 */
export function mazeBannerPhase(view: Pick<MazeView, "verdict" | "verdictMs" | "finished">, nowMs: number): "none" | "full" | "strip" {
  if (view.verdict === "") return "none";
  const age = nowMs - view.verdictMs - BANNER_DELAY_MS;
  if (age < 0) return "none";
  return !view.finished && age >= MAZE_BANNER_FULL_MS ? "strip" : "full";
}
const FIELD_FILL = "#050807";
const ENTRANCE_RED = "#ff2b3a";

// --- maze-racer-ring ---
/**
 * (Round three) Every racer wears a ring in its own colour between two dark edges, so it reads apart from the red trail it
 * paints and from the other racers on a phone (it was a 5–6 px dot in a maze gone red from 4 s on). In cells: the ring's
 * radius – 6.4 px of the 450 px world's 18 px cells on the 14-column start look, 5.2 CSS px on a 390 px phone –, its line,
 * and the dark edge either side of the line (a ball is at most 0.27 of a cell: the inner edge shows between it and the
 * line). The whole mark is 0.88 of a cell across: inside a corridor (0.9 of a cell between its walls, 0.1 of a cell thick)
 * while the racer runs down its middle – where the walls' 1 px floor makes them thicker (past 30 columns in the 450 px
 * world), a quarter of a pixel past them at most. A racer bounces off the walls, off the middle: (review) the mark is
 * clipped to the open floor round it (`mazeRingClip()`), so it never paints over a wall or into the corridor beyond one.
 * Draw-only.
 */
export const MAZE_RING_RADIUS = 0.355;
export const MAZE_RING_LINE = 0.08;
export const MAZE_RING_EDGE = 0.045;
const MAZE_RING_DARK = "rgba(5, 8, 7, 0.85)";

export interface MazeRing {
  radius: number;
  line: number;
  outer: number;
}

/** The ring round a racer of radius `r` in cells of `cell` px, into `out`: its radius, line width and the dark disc's radius (px). */
export function mazeRingOf(r: number, cell: number, out: MazeRing = { radius: 0, line: 0, outer: 0 }): MazeRing {
  const line = MAZE_RING_LINE * cell;
  const edge = MAZE_RING_EDGE * cell;
  out.line = line;
  out.radius = Math.max(MAZE_RING_RADIUS * cell, r + 0.5 * line + edge); // (never on the body, whatever the cell)
  out.outer = out.radius + 0.5 * line + edge;
  return out;
}

/** (Review) Whether side `d` of cell (col, row) is open floor, no wall drawn on it: row −1 is the chute, open onto the entrance only; a row under the maze is open all round. */
function ringSideOpen(grid: MazeGrid, col: number, row: number, d: number): boolean {
  if (row < 0) return d === MZ_S && col === grid.entranceCol;
  if (row >= grid.rows) return true;
  if (d === MZ_N) return !mazeWallH(grid, col, row);
  if (d === MZ_S) return !mazeWallH(grid, col, row + 1);
  if (d === MZ_W) return !mazeWallV(grid, col, row);
  return !mazeWallV(grid, col + 1, row);
}

/** Writes rectangle `n` (x, y, w, h) into `out`; returns n + 1. */
function ringRect(out: number[], n: number, x: number, y: number, w: number, h: number): number {
  out[4 * n] = x;
  out[4 * n + 1] = y;
  out[4 * n + 2] = w;
  out[4 * n + 3] = h;
  return n + 1;
}

/** The floor from cell (col, row)'s inside, through its open side `d`, to the inside of the cell beyond (rectangle `n`). */
function ringPassage(f: MazeField, col: number, row: number, d: number, out: number[], n: number): number {
  const h = f.wall / 2;
  const s = f.cell;
  return ringRect(out, n, f.left + Math.min(col, col + MZ_DX[d]) * s + h, f.top + Math.min(row, row + MZ_DY[d]) * s + h, (MZ_DX[d] !== 0 ? 2 : 1) * s - 2 * h, (MZ_DY[d] !== 0 ? 2 : 1) * s - 2 * h);
}

/**
 * (Review) The open floor round a racer centred at (`x`, `y`), as rectangles (x, y, w, h each) into `out`; returns how many
 * (at most 14). Its cell inside the walls (the wall strips are `wall` thick on the lattice lines), each open side's passage
 * on into the next cell, and from that cell its passages to either side – the corner a racer turns round. Nothing beyond a
 * wall: a racer's ring clipped to these never lies on a wall nor shows in the corridor behind one, wherever it bounces in
 * its cell. Above the maze it is the entrance chute; under it, the fall below the bottom wall and the exit cell's floor.
 */
export function mazeRingClip(grid: MazeGrid, f: MazeField, x: number, y: number, out: number[]): number {
  const s = f.cell;
  const h = f.wall / 2;
  let col = Math.max(0, Math.min(grid.cols - 1, Math.floor((x - f.left) / s)));
  let row = Math.floor((y - f.top) / s);
  let n = 0;
  if (row < 0) {
    col = grid.entranceCol;
    row = -1;
  } else if (row >= grid.rows) {
    const below = f.top + f.height + h;
    n = ringRect(out, n, x - s, below, 2 * s, Math.max(0, y - below) + s);
    col = grid.exitCol;
    row = grid.rows - 1;
  }
  n = ringRect(out, n, f.left + col * s + h, f.top + row * s + h, s - 2 * h, s - 2 * h);
  for (let d = 0; d < 4; d++) {
    if (!ringSideOpen(grid, col, row, d)) continue;
    n = ringPassage(f, col, row, d, out, n);
    const c = col + MZ_DX[d];
    const r = row + MZ_DY[d];
    const left = (d + 3) % 4;
    const right = (d + 1) % 4;
    if (ringSideOpen(grid, c, r, left)) n = ringPassage(f, c, r, left, out, n);
    if (ringSideOpen(grid, c, r, right)) n = ringPassage(f, c, r, right, out, n);
  }
  return n;
}
// --- end maze-racer-ring ---

function hexRgb(color: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// --- maze-own-trails ---
/**
 * (Round four M1.2, D12) Own-colour trails (`mzto`, on in the start look): every racer painted its corridors in its own colour and
 * vanished on its own paint (the planner's seed 7 at 14–20 s: a racer on its own colour at 1:1). The trail is the racer's colour
 * mixed toward the field's near-black – from MAZE_OWN_TRAIL_MIX, 5 % more at a time – until the racer reads on it at
 * MAZE_OWN_TRAIL_CONTRAST (WCAG), measured against the trail at full opacity (a lower Trail only darkens it), and never more than
 * MAZE_OWN_TRAIL_MIX_MAX, so a dark roster colour still paints a trail of its own hue. The board still reads as a map of who went
 * where, a shade darker than the racers on it. Draw-only.
 */
export const MAZE_OWN_TRAIL_MIX = 0.45;
export const MAZE_OWN_TRAIL_MIX_MAX = 0.85;
export const MAZE_OWN_TRAIL_CONTRAST = 3;

/** The colour `color` (r, g, b: 0–255) mixed `k` (0–1) of the way toward the field's near-black. */
function towardField(color: [number, number, number], k: number): [number, number, number] {
  const f = hexRgb(FIELD_FILL);
  return [0, 1, 2].map((i) => Math.round(color[i] + (f[i] - color[i]) * k)) as [number, number, number];
}

/** The own-colour trail of a racer of colour `color` ("#rrggbb"): its colour darkened until the racer reads on it (above). */
export function mazeOwnTrailColor(color: string): string {
  const c = hexRgb(color);
  const lc = luminance(c[0], c[1], c[2]);
  let k = MAZE_OWN_TRAIL_MIX;
  let t = towardField(c, k);
  while (k < MAZE_OWN_TRAIL_MIX_MAX - 1e-9 && contrast(lc, luminance(t[0], t[1], t[2])) < MAZE_OWN_TRAIL_CONTRAST) {
    k = Math.min(MAZE_OWN_TRAIL_MIX_MAX, k + 0.05);
    t = towardField(c, k);
  }
  return `#${t.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
// --- end maze-own-trails ---

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

interface Look {
  color: string;
  /** --- maze-own-trails --- The trail it paints with own-colour trails on (`mazeOwnTrailColor()`). */
  trail: string;
  name: string;
  /** --- plate-redesign --- The name as the canvas writes it: a palette name in sentence case ("Aqua"; decision 16), a roster's as typed. */
  shown: string;
  /** rgba strings at alpha 0, 0.05 … 1. */
  alpha: string[];
}

interface Layer {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  key: string;
}

/** A sentence on two lines, broken at the space nearest its middle (one word stays one line). */
function halves(text: string): string[] {
  let at = -1;
  for (let i = text.indexOf(" "); i >= 0; i = text.indexOf(" ", i + 1)) if (at < 0 || Math.abs(i - text.length / 2) < Math.abs(at - text.length / 2)) at = i;
  return at < 0 ? [text] : [text.slice(0, at), text.slice(at + 1)];
}

export class MazeLayer {
  private looks: Look[] = [];
  private looksKey = "";
  private readonly halo = new Map<string, HTMLCanvasElement>();
  private readonly fonts = new Map<number, string>();
  private readonly drawn: (Ball | null)[] = [];
  private walls: Layer | null = null;
  private paint: Layer | null = null;
  private paintStamped = 0;
  private fog: Layer | null = null;
  private fogData: ImageData | null = null;
  /** The box (CSS px) the cached layers cover: the maze, the chute above it and a margin for the glow. */
  private readonly box = { x: 0, y: 0, w: 0, h: 0 };
  /** The widest place tag of the HUD ("#8"), for the labels it was made with. */
  private tagLabels: MazeLabels | null = null;
  private tagText = "";
  /** The widest palette name at the HUD's font size (the cap of the name column), for the size it was measured at. */
  private paletteWidth = 0;
  private paletteWidthKey = -1;
  /** Where the badge and the HUD were drawn this frame (CSS px), for the captions that start below them. */
  private badgeX = 0;
  private badgeW = 0;
  private badgeBottom = 0;
  private hudX = 0;
  private hudW = 0;
  private hudBottom = 0;
  // --- maze-scoreboard --- (round four M1.2) the HUD's two fits, reused every frame, and the one it was drawn in this frame
  private readonly hudOne: HudFit = { fs: 0, nameW: 0, tagW: 0, titleFs: 0, w: 0, h: 0, stacked: false };
  private readonly hudTwo: HudFit = { fs: 0, nameW: 0, tagW: 0, titleFs: 0, w: 0, h: 0, stacked: true };
  /** The HUD's font (CSS px) this frame, and whether a racer took two lines (tests and tools). */
  hudFont = 0;
  hudStacked = false;
  // Mirrored onto the canvas as data-mz-* for tools and the smoke test.
  badgeDrawn = false;
  hudDrawn = false;
  /** The badge and the HUD stayed off the maze and its entrance chute this frame. */
  clear = true;
  bannerDrawn = false;
  /** --- end-banner --- The banner is the strip under the maze this frame (the others still run), and the boxes for the watermark. */
  bannerStrip = false;
  readonly bannerBox = { x: 0, y: 0, w: 0, h: 0 };
  /** --- end-banner --- The verdict's plate (--- run-verdict --- round four M3.3: read by the canvas for the run-status region, its title). */
  readonly endBanner = new EndBannerLayer();
  private readonly ring: MazeRing = { radius: 0, line: 0, outer: 0 }; // --- maze-racer-ring ---
  private readonly ringClip: number[] = []; // --- maze-racer-ring --- (review) the floor a ring is clipped to, reused
  /** --- plate-redesign --- The house look's runner pass (mazeHouseRenderer.ts), and whether its list beside the maze was drawn. */
  private readonly houseBodies = { colorOf: (slot: number) => this.colorOf(slot), nameOf: (slot: number) => this.shownName(slot), showNames: false, named: 0, nowMs: 0 };
  houseBand = false;
  private readonly houseRows: HouseListRow[] = [];
  fogDrawn = false;
  /** Paint strokes stamped into the trail layer this run, and wall flares drawn this frame. */
  stamped = 0;
  flares = 0;

  /* ------------------------------------------------------------------ looks */

  private refreshLooks(view: MazeView, o: MazeRenderOptions) {
    // --- plate-redesign --- the house look: a runner without a roster takes the ordered set's colour and that colour's name
    // (sideHouse.ts), as every contest of sides does; the mode's own palette and its names stay in every other look.
    const house = houseFrame() !== null;
    let key = `${view.count}|${house ? `house:${houseSideName(0)}|` : ""}`;
    for (let i = 0; i < Math.min(o.roster.length, view.teamCount); i++) key += `${o.roster[i].color}:${o.roster[i].name};`;
    if (key === this.looksKey) return;
    this.looksKey = key;
    const looks: Look[] = [];
    for (let i = 0; i < view.count; i++) {
      const team = i < o.roster.length && i < view.teamCount ? o.roster[i] : null;
      const color = house ? houseSideColor(i, team ? team.color : null) : team ? team.color : MZ_PALETTE[i % MZ_PALETTE.length].color;
      if (house) {
        looks.push({ color, trail: mazeHousePath(color), alpha: [], name: team ? team.name || o.labels.team(i + 1) : houseSideName(i), shown: team ? team.name || o.labels.team(i + 1) : houseSideName(i) });
        continue;
      }
      const rgb = hexRgb(color);
      const alpha: string[] = [];
      for (let k = 0; k <= 20; k++) alpha.push(`rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(k / 20).toFixed(2)})`);
      looks.push({ color, trail: mazeOwnTrailColor(color), alpha, name: team ? team.name || o.labels.team(i + 1) : mazeBallName(i), shown: team ? team.name || o.labels.team(i + 1) : sentenceCase(mazeBallName(i)) });
    }
    this.looks = looks;
  }

  /** The colour a ball is drawn in (the roster's or the palette's). */
  colorOf(slot: number): string {
    return this.looks[slot]?.color ?? MZ_PALETTE[((slot % MZ_PALETTE.length) + MZ_PALETTE.length) % MZ_PALETTE.length].color;
  }

  /** The name a ball goes by (the roster's or the palette's). */
  nameOf(slot: number): string {
    return this.looks[slot]?.name ?? mazeBallName(slot);
  }

  /** --- plate-redesign --- The name the canvas writes for a ball: `nameOf()` with a palette name in sentence case (the finder and the canvas's data keep `nameOf()`). */
  shownName(slot: number): string {
    return this.looks[slot]?.shown ?? sentenceCase(mazeBallName(slot));
  }

  private rgba(slot: number, a: number): string {
    const look = this.looks[slot];
    if (!look || look.alpha.length === 0) return `rgba(255, 255, 255, ${a})`;
    return look.alpha[Math.max(0, Math.min(20, Math.round(a * 20)))];
  }

  private font(px: number, weight = 800): string {
    const size = Math.max(3, Math.round(px)); // (3 px: the corner items' smallest lines on a tiny canvas)
    const key = size * 1000 + weight;
    let f = this.fonts.get(key);
    if (!f) {
      f = clipFont(size, Math.min(800, weight)); // --- plate-redesign --- (the clip's narrow face in every look)
      this.fonts.set(key, f);
    }
    return f;
  }

  private haloSprite(color: string): HTMLCanvasElement {
    let s = this.halo.get(color);
    if (!s) {
      s = document.createElement("canvas");
      s.width = 96;
      s.height = 96;
      const g = s.getContext("2d");
      if (g) {
        const [r, gg, b] = hexRgb(color);
        const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
        grad.addColorStop(0, `rgba(${r}, ${gg}, ${b}, 0.6)`);
        grad.addColorStop(0.35, `rgba(${r}, ${gg}, ${b}, 0.22)`);
        grad.addColorStop(1, `rgba(${r}, ${gg}, ${b}, 0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, 96, 96);
      }
      if (this.halo.size > 32) this.halo.clear();
      this.halo.set(color, s);
    }
    return s;
  }

  /** The id → ball map of this frame (the camera's slow motion may hand over balls drawn between two steps). */
  private mapBalls(view: MazeView, balls: readonly Ball[]) {
    this.drawn.length = view.count;
    for (let i = 0; i < view.count; i++) this.drawn[i] = null;
    const first = view.runners[0]?.id ?? 0;
    for (let i = 0; i < balls.length; i++) {
      const slot = balls[i].id - first;
      if (slot >= 0 && slot < view.count && view.runners[slot].id === balls[i].id) this.drawn[slot] = balls[i];
    }
  }

  /* ------------------------------------------------------------------ cached layers */

  private layer(prev: Layer | null, w: number, h: number): Layer | null {
    if (typeof document === "undefined") return null;
    const canvas = prev?.canvas ?? document.createElement("canvas");
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const g = prev?.g ?? canvas.getContext("2d");
    if (!g) return null;
    return { canvas, g, key: prev?.key ?? "" };
  }

  /** The cached layers' box for the current field (CSS px): the maze, the chute above, a margin for the glow. */
  private updateBox(view: MazeView) {
    const f = view.field;
    const pad = Math.max(6, 3 * f.wall);
    this.box.x = f.left - pad;
    this.box.y = f.top - f.cell - pad;
    this.box.w = f.width + 2 * pad;
    this.box.h = f.height + f.cell + 2 * pad;
  }

  private ensureWalls(view: MazeView, o: MazeRenderOptions) {
    const f = view.field;
    // --- plate-redesign --- (the house look: flat walls in the frame's colour, at this frame's weight: heavier through the run's start)
    const h = houseFrame();
    const houseWeight = h ? Math.round(4 * mazeHouseWall(view, h)) / 4 : 0;
    const key = `${view.generation}|${f.left.toFixed(2)}|${f.top.toFixed(2)}|${f.cell.toFixed(3)}|${o.dpr}|${h ? `house|${h.color}|${houseWeight}|${h.hair.toFixed(2)}` : view.settings.wallColor}`;
    if (this.walls && this.walls.key === key) return;
    const W = Math.max(1, Math.ceil(this.box.w * o.dpr));
    const H = Math.max(1, Math.ceil(this.box.h * o.dpr));
    const layer = this.layer(this.walls, W, H);
    if (!layer) return;
    layer.key = key;
    this.walls = layer;
    const g = layer.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(o.dpr, 0, 0, o.dpr, -this.box.x * o.dpr, -this.box.y * o.dpr);
    if (h) {
      drawMazeHouseWalls(g, view, houseWeight, h.color, Math.max(1, Math.min(h.hair, 0.6 * f.wall)));
      return;
    }
    const grid = view.grid;
    const s = f.cell;
    const color = view.settings.wallColor;
    const strokeWalls = () => {
      g.beginPath();
      for (let j = 0; j <= grid.rows; j++) {
        let start = -1;
        for (let c = 0; c <= grid.cols; c++) {
          const on = c < grid.cols && mazeWallH(grid, c, j);
          if (on && start < 0) start = c;
          else if (!on && start >= 0) {
            g.moveTo(f.left + start * s, f.top + j * s);
            g.lineTo(f.left + c * s, f.top + j * s);
            start = -1;
          }
        }
      }
      for (let i = 0; i <= grid.cols; i++) {
        let start = -1;
        for (let r = 0; r <= grid.rows; r++) {
          const on = r < grid.rows && mazeWallV(grid, i, r);
          if (on && start < 0) start = r;
          else if (!on && start >= 0) {
            g.moveTo(f.left + i * s, f.top + start * s);
            g.lineTo(f.left + i * s, f.top + r * s);
            start = -1;
          }
        }
      }
      g.stroke();
    };
    g.lineCap = "round";
    g.lineJoin = "round";
    // The glow: a wide soft pass under the crisp lines.
    g.strokeStyle = color;
    g.globalAlpha = 0.35;
    g.lineWidth = f.wall * 1.6;
    g.shadowColor = color;
    g.shadowBlur = Math.max(4, 1.6 * f.wall) * o.dpr;
    strokeWalls();
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    g.lineWidth = f.wall;
    strokeWalls();
    // The entrance: a red chute above the slot in the top wall, glowing.
    const ex0 = f.left + grid.entranceCol * s;
    const ex1 = ex0 + s;
    g.fillStyle = "rgba(255, 43, 58, 0.1)";
    g.fillRect(ex0, f.top - s, s, s);
    g.strokeStyle = ENTRANCE_RED;
    g.shadowColor = ENTRANCE_RED;
    g.shadowBlur = Math.max(4, 2 * f.wall) * o.dpr;
    g.lineWidth = f.wall;
    g.beginPath();
    g.moveTo(ex0, f.top);
    g.lineTo(ex0, f.top - s);
    g.lineTo(ex1, f.top - s);
    g.lineTo(ex1, f.top);
    g.stroke();
    g.setLineDash([Math.max(1, 0.12 * s), Math.max(1, 0.1 * s)]);
    g.globalAlpha = 0.7;
    g.beginPath();
    g.moveTo(ex0 + f.wall, f.top);
    g.lineTo(ex1 - f.wall, f.top);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    // The exit: a chevron under the gap in the bottom wall.
    const cx = f.left + (grid.exitCol + 0.5) * s;
    const by = f.top + f.height;
    const k = Math.min(0.28 * s, 0.9 * (this.box.y + this.box.h - by));
    if (k > 1) {
      g.strokeStyle = color;
      g.globalAlpha = 0.8;
      g.lineWidth = Math.max(1, 0.6 * f.wall);
      g.beginPath();
      g.moveTo(cx - k, by + 0.25 * k);
      g.lineTo(cx, by + 0.85 * k);
      g.lineTo(cx + k, by + 0.25 * k);
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  private trailColor(view: MazeView, slot: number): string {
    if (houseFrame()) return this.looks[slot]?.trail ?? mazeHousePath(this.colorOf(slot)); // --- plate-redesign --- (the runner's pigment, sunk into the ground)
    return view.settings.trailOwn ? (this.looks[slot]?.trail ?? mazeOwnTrailColor(this.colorOf(slot))) : view.settings.trailColor; // --- maze-own-trails --- (round four M1.2: a shade darker than the racer)
  }

  private ensurePaint(view: MazeView, o: MazeRenderOptions) {
    const f = view.field;
    const key = `${view.generation}|${f.left.toFixed(2)}|${f.top.toFixed(2)}|${f.cell.toFixed(3)}|${o.dpr}|${houseFrame() || view.settings.trailOwn ? this.looksKey : view.settings.trailColor}`;
    const W = Math.max(1, Math.ceil(this.box.w * o.dpr));
    const H = Math.max(1, Math.ceil(this.box.h * o.dpr));
    if (!this.paint || this.paint.key !== key) {
      const layer = this.layer(this.paint, W, H);
      if (!layer) return;
      layer.key = key;
      this.paint = layer;
      layer.g.setTransform(1, 0, 0, 1, 0, 0);
      layer.g.clearRect(0, 0, W, H);
      this.paintStamped = 0;
    }
    if (this.paintStamped > view.paintCount) {
      // A new run in the same maze size (the count went back): start over.
      this.paint.g.setTransform(1, 0, 0, 1, 0, 0);
      this.paint.g.clearRect(0, 0, W, H);
      this.paintStamped = 0;
    }
    if (this.paintStamped === view.paintCount) return;
    const g = this.paint.g;
    g.setTransform(o.dpr, 0, 0, o.dpr, -this.box.x * o.dpr, -this.box.y * o.dpr);
    const grid = view.grid;
    const s = f.cell;
    const m = f.wall / 2 + 0.14 * s; // the paint keeps clear of the walls: a band down the corridors
    const e = 1 / o.dpr; // the connectors overlap the cells by a device pixel: no seams where the rectangles meet
    for (let i = this.paintStamped; i < view.paintCount; i++) {
      const cell = view.paint[3 * i];
      const from = view.paint[3 * i + 1];
      const slot = view.paint[3 * i + 2];
      const col = cell % grid.cols;
      const row = (cell - col) / grid.cols;
      const x0 = f.left + col * s;
      const y0 = f.top + row * s;
      g.fillStyle = this.trailColor(view, slot);
      g.fillRect(x0 + m, y0 + m, s - 2 * m, s - 2 * m);
      if (from < 0) {
        g.fillRect(x0 + m, y0 - m, s - 2 * m, 2 * m + e); // from the chute, through the slot
        continue;
      }
      const fc = from % grid.cols;
      const fr = (from - fc) / grid.cols;
      if (fr === row) {
        const xe = f.left + Math.max(col, fc) * s; // the shared edge
        g.fillRect(xe - m - e, y0 + m, 2 * m + 2 * e, s - 2 * m);
      } else {
        const ye = f.top + Math.max(row, fr) * s;
        g.fillRect(x0 + m, ye - m - e, s - 2 * m, 2 * m + 2 * e);
      }
    }
    this.paintStamped = view.paintCount;
    this.stamped = view.paintCount;
  }

  /** The fog: one pixel per cell, alpha over the cells no ball has visited, cleared around every ball; scaled up smoothly. */
  private drawFog(ctx: CanvasRenderingContext2D, view: MazeView, h: HouseFrame | null = null) {
    const grid = view.grid;
    const f = view.field;
    const W = grid.cols;
    const H = grid.rows;
    if (!this.fog || this.fog.canvas.width !== W || this.fog.canvas.height !== H || !this.fogData || this.fogData.width !== W || this.fogData.height !== H) {
      const layer = this.layer(this.fog, W, H);
      if (!layer) return;
      this.fog = layer;
      this.fogData = layer.g.createImageData(W, H);
    }
    const data = this.fogData!.data;
    const full = Math.round(255 * Math.max(0, Math.min(1, view.settings.fog)));
    const veil = h ? hexRgb(h.ground) : FOG_RGB; // --- plate-redesign --- (the house look: the fog is the ground's own colour)
    for (let i = 0; i < grid.cells; i++) {
      const p = 4 * i;
      data[p] = veil[0];
      data[p + 1] = veil[1];
      data[p + 2] = veil[2];
      data[p + 3] = view.visitedAny[i] ? 0 : full;
    }
    const R = FOG_RADIUS;
    const reach = Math.ceil(R);
    for (let k = 0; k < view.count; k++) {
      const b = this.drawn[k];
      const r = view.runners[k];
      if (!b || !r || r.exited) continue;
      const bc = (b.x - f.left) / f.cell;
      const br = (b.y - f.top) / f.cell;
      const c0 = Math.max(0, Math.floor(bc) - reach);
      const c1 = Math.min(W - 1, Math.floor(bc) + reach);
      const r0 = Math.max(0, Math.floor(br) - reach);
      const r1 = Math.min(H - 1, Math.floor(br) + reach);
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const d = Math.hypot(col + 0.5 - bc, row + 0.5 - br) / R;
          if (d >= 1) continue;
          const p = 4 * (row * W + col) + 3;
          const keep = d * d; // clear at the ball, fog again at the circle's edge
          const a = Math.round(full * keep);
          if (a < data[p]) data[p] = a;
        }
      }
    }
    this.fog!.g.putImageData(this.fogData!, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fog!.canvas, f.left, f.top, f.width, f.height);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ world space */

  /** World space, under the balls: the field, the trail, the walls (and their flares) and the fog. */
  drawStage(ctx: CanvasRenderingContext2D, view: MazeView, balls: readonly Ball[], o: MazeRenderOptions) {
    this.refreshLooks(view, o);
    this.mapBalls(view, balls);
    this.updateBox(view);
    const f = view.field;
    const h = houseFrame(); // --- plate-redesign --- (the house look: the ground is the field, the way is flat, the walls take no glow)
    ctx.save();
    ctx.globalAlpha = 1;
    if (!h) {
      ctx.fillStyle = FIELD_FILL;
      ctx.fillRect(f.left - f.wall, f.top - f.wall, f.width + 2 * f.wall, f.height + 2 * f.wall);
    }
    // The trail.
    if (view.settings.trail > 0) {
      this.ensurePaint(view, o);
      if (this.paint) {
        ctx.globalAlpha = h ? 1 : Math.min(1, view.settings.trail); // (uncap-all: a trail past 1 is fully opaque – the canvas ignores an alpha past 1)
        ctx.drawImage(this.paint.canvas, this.box.x, this.box.y, this.box.w, this.box.h);
        ctx.globalAlpha = 1;
      }
    } else this.stamped = view.paintCount;
    // The walls.
    this.ensureWalls(view, o);
    if (this.walls) ctx.drawImage(this.walls.canvas, this.box.x, this.box.y, this.box.w, this.box.h);
    // Flares where the walls were just hit.
    this.flares = 0;
    if (h) this.flares = drawMazeHouseHits(ctx, view, o.nowMs, mazeHouseWall(view, h), h.color);
    else if (o.showWallGlow) this.drawFlares(ctx, view, o.nowMs);
    // The fog over the unvisited cells.
    this.fogDrawn = view.settings.fog > 0;
    if (this.fogDrawn) this.drawFog(ctx, view, h);
    ctx.restore();
  }

  private drawFlares(ctx: CanvasRenderingContext2D, view: MazeView, nowMs: number) {
    const f = view.field;
    const s = f.cell;
    ctx.lineCap = "round";
    ctx.strokeStyle = view.settings.wallColor;
    ctx.fillStyle = view.settings.wallColor;
    const n = Math.min(view.hits.length, view.hitCount);
    for (let i = 0; i < n; i++) {
      const h = view.hits[i];
      const age = nowMs - h.t;
      if (age < 0 || age >= HIT_GLOW_MS) continue;
      const k = 1 - age / HIT_GLOW_MS;
      this.flares++;
      const x0 = f.left + h.col * s;
      const y0 = f.top + h.row * s;
      ctx.globalAlpha = 0.9 * k * k;
      if (h.dir === 4) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, (0.4 + 0.3 * k) * s * 0.35, 0, TWO_PI);
        ctx.fill();
        continue;
      }
      ctx.lineWidth = f.wall * (1.8 + 1.6 * k);
      ctx.beginPath();
      if (h.dir === MZ_N || h.dir === MZ_S) {
        const y = h.dir === MZ_N ? y0 : y0 + s;
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + s, y);
      } else if (h.dir === MZ_W || h.dir === MZ_E) {
        const x = h.dir === MZ_W ? x0 : x0 + s;
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 + s);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * World space, the ball pass: halos, the racers' rings (--- maze-racer-ring ---), glossy bodies and – with a roster's ball
   * names – the names. Three passes – every halo, every ring, every body – so where two racers meet no ring covers a body.
   */
  drawBodies(ctx: CanvasRenderingContext2D, view: MazeView, o: MazeRenderOptions) {
    // --- plate-redesign --- the house look: flat discs in their rings, no halo, no gloss (mazeHouseRenderer.ts)
    const h = houseFrame();
    if (h) {
      this.houseBodies.showNames = o.showNames;
      this.houseBodies.named = Math.min(o.roster.length, view.teamCount);
      this.houseBodies.nowMs = o.nowMs;
      drawMazeHouseBodies(ctx, view, this.drawn, h, this.houseBodies, (x, y, out) => mazeRingClip(view.grid, view.field, x, y, out), (r) => mazeRingOf(r, view.field.cell, this.ring), this.ringClip);
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    for (let k = 0; k < view.count; k++) {
      const b = this.drawn[k];
      if (!b) continue;
      const hs = b.radius * 6;
      ctx.drawImage(this.haloSprite(this.colorOf(k)), b.x - hs / 2, b.y - hs / 2, hs, hs);
    }
    // --- maze-racer-ring --- a dark disc, then the ring in the racer's colour on it: dark on both sides of the line; (review)
    // both clipped to the open floor round the racer, so neither lies on a wall nor shows behind one
    const clip = this.ringClip;
    for (let k = 0; k < view.count; k++) {
      const b = this.drawn[k];
      if (!b) continue;
      const ring = mazeRingOf(b.radius, view.field.cell, this.ring);
      const n = mazeRingClip(view.grid, view.field, b.x, b.y, clip);
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.rect(clip[4 * i], clip[4 * i + 1], clip[4 * i + 2], clip[4 * i + 3]);
      ctx.clip();
      ctx.fillStyle = MAZE_RING_DARK;
      ctx.beginPath();
      ctx.arc(b.x, b.y, ring.outer, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = this.colorOf(k);
      ctx.lineWidth = ring.line;
      ctx.beginPath();
      ctx.arc(b.x, b.y, ring.radius, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    // --- end maze-racer-ring ---
    for (let k = 0; k < view.count; k++) {
      const b = this.drawn[k];
      if (!b) continue;
      const color = this.colorOf(k);
      const r = b.radius;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.arc(b.x - 0.3 * r, b.y - 0.3 * r, 0.35 * r, 0, TWO_PI);
      ctx.fill();
      if (o.showNames && k < o.roster.length && k < view.teamCount) {
        const fs = Math.max(9, 1.6 * r);
        const ny = b.y - Math.max(1.6 * r, mazeRingOf(r, view.field.cell, this.ring).outer); // --- maze-racer-ring --- (the name above the ring)
        ctx.font = this.font(fs, 800);
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.lineWidth = Math.max(2, 0.18 * fs);
        ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
        ctx.strokeText(this.shownName(k), b.x, ny);
        ctx.fillStyle = this.rgba(k, 1);
        ctx.fillText(this.shownName(k), b.x, ny);
      }
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ screen space */

  /**
   * Screen space, inside the square the recorder exports: the warning badge (top left), the HUD (top right) and the verdict
   * banner – until the run is over when a roster is on (`teamBanner`: the teams banner announces the winner then). `inset`
   * moves the corner items below the page's overlay buttons; `badgeRight` – the teams scoreboard takes the top-left corner
   * (the HUD is off then) – moves the badge to the top-right one. Returns the screen y of the lowest top item that reaches
   * into the captions' centred column (0: none), which the top captions start below.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: MazeView, o: MazeRenderOptions, frame: { inset: number; teamBanner: boolean; badgeRight?: boolean; dtMs?: number; portrait?: boolean }): number {
    const side = Math.min(o.width, o.height);
    const sx = (o.width - side) / 2;
    const sy = (o.height - side) / 2;
    const margin = Math.max(6, 0.018 * side);
    // The maze and its entrance chute, with the walls' glow and a little air: the corner items never cover them (they
    // shrink into the bands beside the maze column; the camera's zoom may still bring the maze under them).
    const f = view.field;
    const air = Math.max(4, 2 * f.wall) + Math.max(2, 0.006 * side);
    const mazeLeft = f.left - air;
    const mazeRight = f.left + f.width + air;
    const chuteLeft = f.left + view.grid.entranceCol * f.cell - air;
    const chuteRight = chuteLeft + f.cell + 2 * air;
    const chuteTop = f.top - f.cell - air;
    const top = sy + frame.inset + margin;
    // --- plate-redesign --- the house look: the leader's passages left are the head block's counter (with its square), the
    // end is its verdict ("[square] Red escaped." with the time, or "Time's up." with who got closest), and over the maze
    // a ruled list beside it names the runners. No badge (nothing flashes in this look), no scoreboard box, no plate and no strip.
    const h = houseFrame();
    this.houseBand = false;
    if (h) {
      const L = o.labels;
      this.badgeDrawn = false;
      this.hudDrawn = false;
      this.clear = true;
      this.bannerStrip = false;
      this.bannerDrawn = false;
      const phase = mazeBannerPhase(view, o.nowMs);
      if (phase !== "none" && !(frame.teamBanner && view.finished && view.winner < view.teamCount)) {
        const winner = view.winner;
        const name = winner >= 0 ? this.shownName(winner) : "";
        const words = this.endBanner.text;
        words.title = view.verdict === "time" ? L.timeUp : L.wins(name);
        words.sub = view.verdict === "time" ? L.closest(name) : "";
        words.note = "";
        words.color = "";
        words.swatch = winner >= 0 ? this.colorOf(winner) : undefined;
        words.result = view.verdict === "time" ? undefined : { ...houseSeconds(view.verdictMs / 1000), label: "" };
        this.endBanner.drawAt(ctx, words, sx + side / 2, sy + 0.46 * side, side, Math.max(0, o.nowMs - view.verdictMs - BANNER_DELAY_MS));
        this.bannerDrawn = true;
        this.bannerBox.x = sx + side / 2;
        this.bannerBox.y = sy + 0.46 * side;
        this.bannerBox.w = 0;
        this.bannerBox.h = 0;
      } else {
        // (the moment between a runner out and its verdict: the count rests on that runner's nought)
        const lead = view.verdict === "exit" && view.winner >= 0 ? view.winner : mazeHouseLeader(view);
        if (lead >= 0) handCounter({ value: String(view.runners[lead].exited ? 0 : view.runners[lead].dist), label: L.toExit ?? DEFAULT_MAZE_LABELS.toExit!, swatch: this.colorOf(lead) });
      }
      this.houseBand = drawMazeHouseList(ctx, view, h, this.houseBodies.colorOf, this.houseBodies.nameOf, L.out, this.houseRows, sx + side - (houseViewNow() ? houseMargin(side) : margin), sy + 0.8 * side) > 0;
      this.endBanner.endFrame();
      return 0;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    this.badgeDrawn = view.settings.badge;
    const badgeRight = !!frame.badgeRight;
    if (view.settings.badge) {
      // Room beside the maze (the band) or, above the maze, beside the chute when the badge reaches down to it.
      const room = (bottom: number) =>
        badgeRight
          ? sx + side - margin - (bottom > f.top - air ? mazeRight : bottom > chuteTop ? chuteRight : -Infinity)
          : (bottom > f.top - air ? mazeLeft : bottom > chuteTop ? chuteLeft : Infinity) - (sx + margin);
      this.drawBadge(ctx, badgeRight ? sx + side - margin : sx + margin, top, side, o.labels, badgeRight, room);
    }
    this.hudDrawn = view.settings.hud;
    // (--- maze-scoreboard --- round four M1.2: and no lower than three quarters down the square, clear of the watermark's corner)
    if (view.settings.hud) this.drawHud(ctx, view, sx + side - margin, top, side, o.labels, sx + side - margin - mazeRight, sy + 0.75 * side - top);
    // Whether they stayed off the maze and its chute (data-mz-clear; only a canvas too small for their smallest font fails).
    const covers = (x: number, w: number, bottom: number) =>
      (x < f.left + f.width && x + w > f.left && bottom > f.top && top < f.top + f.height) ||
      (x < chuteLeft + f.cell + air && x + w > chuteLeft + air && bottom > f.top - f.cell && top < f.top);
    this.clear = !(this.badgeDrawn && covers(this.badgeX, this.badgeW, this.badgeBottom)) && !(this.hudDrawn && covers(this.hudX, this.hudW, this.hudBottom));
    // The corner items the top captions have to start below.
    let topBottom = 0;
    if (this.badgeDrawn && inCaptionColumn(this.badgeX, this.badgeW, sx + side / 2, side)) topBottom = this.badgeBottom;
    if (this.hudDrawn && inCaptionColumn(this.hudX, this.hudW, sx + side / 2, side)) topBottom = Math.max(topBottom, this.hudBottom);
    this.bannerDrawn = false;
    this.bannerStrip = false;
    // (with a roster the teams banner announces a team's win once the run is over; a ball past the six teams keeps this one)
    const phase = mazeBannerPhase(view, o.nowMs);
    if (phase !== "none" && !(frame.teamBanner && view.finished && view.winner < view.teamCount)) {
      this.drawBanner(ctx, view, sx, sy, side, o, frame.dtMs ?? 0, phase === "strip", !!frame.portrait);
      this.bannerDrawn = true;
    }
    this.endBanner.endFrame();
    ctx.restore();
    return topBottom;
  }

  /**
   * The warning badge with its top-left corner at (x, y) – or, `right`, its top-right corner. `room(bottom)` is the width it
   * may take when it reaches down to `bottom` (the band beside the maze, or beside the entrance chute): a wider badge
   * breaks its two sentences in half, and shrinks only when that is still too wide. In the text face at its normal width, so it
   * reads on a phone.
   */
  private drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, side: number, L: MazeLabels, right: boolean, room: (bottom: number) => number) {
    let fs = Math.max(7, 0.018 * side);
    let small = 0;
    let w1 = 0;
    let w2 = 0;
    let icon = 0;
    let pad = 0;
    let w = 0;
    let h = 0;
    let head = [L.badgeTop];
    let rest = [L.badgeBottom];
    for (let pass = 0; pass < 4; pass++) {
      small = 0.85 * fs;
      ctx.font = textFont(fs, 600);
      w1 = Math.max(...head.map((line) => ctx.measureText(line).width));
      ctx.font = textFont(small, 600);
      w2 = Math.max(...rest.map((line) => ctx.measureText(line).width));
      icon = 1.9 * fs;
      pad = 0.55 * fs;
      w = pad * 3 + icon + Math.max(w1, w2);
      h = pad * 2 + fs * (1.1 * head.length - 0.1) + 1.15 * small * rest.length;
      const max = room(y + h);
      if (pass === 3 || w <= max) break;
      if (pass === 0) {
        head = halves(L.badgeTop);
        rest = halves(L.badgeBottom);
        continue;
      }
      if (fs <= MIN_OVERLAY_FONT) break;
      fs = Math.max(MIN_OVERLAY_FONT, 0.97 * fs * (max / w)); // every width scales with the font (rounded: a pass more)
    }
    if (right) x -= w;
    this.badgeX = x;
    this.badgeW = w;
    this.badgeBottom = y + h;
    ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
    roundRect(ctx, x, y, w, h, 0.35 * fs);
    ctx.fill();
    ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
    ctx.lineWidth = Math.max(1, 0.09 * fs);
    ctx.stroke();
    const tx = x + pad;
    const ty = y + (h - icon) / 2;
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(tx + icon / 2, ty);
    ctx.lineTo(tx + icon, ty + icon * 0.9);
    ctx.lineTo(tx, ty + icon * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0b0b0f";
    ctx.font = this.font(0.8 * icon, 900);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", tx + icon / 2, ty + icon * 0.58);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#facc15";
    ctx.font = textFont(fs, 600);
    head.forEach((line, i) => ctx.fillText(line, tx + icon + pad, y + pad + 1.1 * fs * i));
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = textFont(small, 600);
    rest.forEach((line, i) => ctx.fillText(line, tx + icon + pad, y + pad + 1.1 * fs * head.length + 1.15 * small * i));
  }

  /** Width of the widest palette name at the HUD's font size `fs` (the font must be set), cached per size. */
  private paletteNameWidth(ctx: CanvasRenderingContext2D, fs: number): number {
    const key = Math.round(fs * 100);
    if (this.paletteWidthKey !== key) {
      let w = 0;
      for (const p of MZ_PALETTE) w = Math.max(w, ctx.measureText(p.name).width);
      this.paletteWidthKey = key;
      this.paletteWidth = w;
    }
    return this.paletteWidth;
  }

  /**
   * --- maze-scoreboard --- (round four M1.2) How big the HUD fits at a start font `fs0`, one line per racer (`stacked` false:
   * dot, name, bar, distance) or two (its name; its bar and distance under it): at most `maxW` wide and `maxH` tall, shrunk in
   * up to three passes (every width scales with the font). Written into `out` (a frame draws without allocating).
   */
  private fitHud(ctx: CanvasRenderingContext2D, view: MazeView, L: MazeLabels, fs0: number, maxW: number, maxH: number, stacked: boolean, out: HudFit): HudFit {
    let fs = fs0;
    for (let pass = 0; pass < 3; pass++) {
      ctx.font = this.font(fs, 800);
      let nameW = 0;
      for (let i = 0; i < view.count; i++) nameW = Math.max(nameW, ctx.measureText(this.shownName(i)).width);
      nameW = Math.min(nameW, this.paletteNameWidth(ctx, fs)); // every palette name (HOTPINK…) fits; a longer roster name is clipped
      ctx.font = this.font(0.85 * fs, 800);
      const tagW = Math.max(ctx.measureText(this.tagText).width, ctx.measureText("000").width);
      const titleFs = 1.05 * fs;
      ctx.font = this.font(titleFs, 900);
      const titleW = ctx.measureText(L.title).width;
      const inner = stacked
        ? Math.max(1.1 * fs + nameW, 1.1 * fs + MAZE_HUD_BAR * fs + 0.5 * fs + tagW, titleW)
        : Math.max(1.1 * fs + nameW + 0.5 * fs + MAZE_HUD_BAR * fs + 0.5 * fs + tagW, titleW);
      out.fs = fs;
      out.nameW = nameW;
      out.tagW = tagW;
      out.titleFs = titleFs;
      out.w = 1.1 * fs + inner;
      out.h = 1.1 * fs + 1.5 * titleFs + view.count * (stacked ? MAZE_HUD_ROW_STACKED : MAZE_HUD_ROW) * fs;
      out.stacked = stacked;
      const scale = Math.min(Math.max(0, maxW) / out.w, Math.max(0, maxH) / out.h);
      if (pass === 2 || scale >= 1 || fs <= MIN_OVERLAY_FONT) break;
      fs = Math.max(MIN_OVERLAY_FONT, 0.97 * fs * scale); // (rounded: a pass more)
    }
    return out;
  }

  /**
   * The HUD with its top-right corner at (right, top), at most `maxW` wide (the band beside the maze: a wider HUD shrinks).
   * --- maze-scoreboard --- (round four M1.2) Its type starts at `mazeHudFont(side)` – it was max(7, 1.45 % of the square), about
   * 6 CSS px on a phone – and each racer takes two lines (its name; its bar and distance under it) where that keeps the type
   * larger inside the band and above `maxH`: one line per racer filled the phone's band at 7 px already.
   */
  private drawHud(ctx: CanvasRenderingContext2D, view: MazeView, right: number, top: number, side: number, L: MazeLabels, maxW: number, maxH: number) {
    if (this.tagLabels !== L) {
      this.tagLabels = L;
      this.tagText = L.out(8);
    }
    const fs0 = mazeHudFont(side);
    const one = this.fitHud(ctx, view, L, fs0, maxW, Infinity, false, this.hudOne);
    const two = this.fitHud(ctx, view, L, fs0, maxW, maxH, true, this.hudTwo);
    const fit = two.fs > one.fs + 1e-6 && two.w <= maxW + 1e-6 && two.h <= maxH + 1e-6 ? two : one;
    const { fs, nameW, tagW, titleFs, w, h, stacked } = fit;
    this.hudFont = fs;
    this.hudStacked = stacked;
    const rowH = (stacked ? MAZE_HUD_ROW_STACKED : MAZE_HUD_ROW) * fs;
    const pad = 0.55 * fs;
    const barH = 0.42 * fs;
    const x = right - w;
    this.hudX = x;
    this.hudW = w;
    this.hudBottom = top + h;
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    roundRect(ctx, x, top, w, h, 0.45 * fs);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = this.font(titleFs, 900);
    ctx.fillText(L.title, x + pad, top + pad + 0.6 * titleFs);
    // a row's name line (y) and its bar line (barY): one and the same line, or the bar under the name
    let y = top + pad + 1.5 * titleFs + (stacked ? 0.65 * fs : rowH / 2);
    for (let i = 0; i < view.count; i++) {
      const r = view.runners[i];
      if (!r) continue;
      const winner = view.winner === i;
      let cx = x + pad + 0.4 * fs;
      ctx.fillStyle = this.colorOf(i);
      ctx.beginPath();
      ctx.arc(cx, y, 0.4 * fs, 0, TWO_PI);
      ctx.fill();
      cx += 0.7 * fs;
      ctx.font = this.font(fs, 800);
      ctx.fillStyle = winner ? "#facc15" : "#f4f4f5";
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx, y - (stacked ? 0.65 * fs : rowH / 2), nameW, stacked ? 1.3 * fs : rowH);
      ctx.clip();
      ctx.fillText(this.shownName(i), cx, y);
      ctx.restore();
      const barY = stacked ? y + 1.05 * fs : y;
      if (!stacked) cx += nameW + 0.5 * fs;
      // The distance-to-exit bar: full at the exit (stacked: from under the name to the distance).
      const barW = stacked ? Math.max(MAZE_HUD_BAR * fs, x + w - pad - tagW - 0.5 * fs - cx) : MAZE_HUD_BAR * fs;
      const p = r.exited ? 1 : mazeProgress(r.dist, view.entranceDist);
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      roundRect(ctx, cx, barY - barH / 2, barW, barH, barH / 2);
      ctx.fill();
      if (p > 0) {
        ctx.fillStyle = this.rgba(i, 0.95);
        roundRect(ctx, cx, barY - barH / 2, Math.max(barH, barW * p), barH, barH / 2);
        ctx.fill();
      }
      ctx.textAlign = "right";
      ctx.font = this.font(0.85 * fs, 800);
      ctx.fillStyle = r.exited ? "#facc15" : "rgba(255, 255, 255, 0.7)";
      ctx.fillText(r.exited ? L.out(r.place) : String(Math.max(0, r.dist)), x + w - pad, barY);
      ctx.textAlign = "left";
      y += rowH;
    }
  }

  /**
   * --- end-banner --- The verdict: the shared end banner (endBanner.ts: the winner's colour on a dark plate, the time and the
   * maze's rule under it, but on a TIME'S UP) across the middle of the maze while it is news – MAZE_BANNER_FULL_MS – and once the run is over;
   * in between, while the other balls run on, one line on a strip under the maze, so the race stays in view.
   */
  private drawBanner(ctx: CanvasRenderingContext2D, view: MazeView, sx: number, sy: number, side: number, o: MazeRenderOptions, dtMs: number, strip: boolean, portrait: boolean) {
    const L = o.labels;
    const winner = view.winner;
    const name = winner >= 0 ? this.shownName(winner) : "";
    const title = view.verdict === "time" ? L.timeUp : L.wins(name);
    const sub = view.verdict === "time" ? L.closest(name) : L.time((view.verdictMs / 1000).toFixed(1));
    const color = winner >= 0 ? this.colorOf(winner) : "#ffffff";
    const cx = sx + side / 2;
    const box = this.bannerBox;
    if (strip) {
      // under the maze, between the watermark's two bottom corners (mazeStripPlace: a 9:16 export's are not the square's own)
      const f = view.field;
      const cy = Math.min(sy + 0.965 * side, Math.max(f.top + f.height + 0.03 * side, sy + 0.94 * side));
      const place = mazeStripPlace(portrait);
      drawEndBannerStrip(ctx, `${title} · ${sub}`, color, sx + place.centre * side, cy, side, place.maxWidth * side, box);
      this.bannerStrip = true;
      return;
    }
    const words = this.endBanner.text;
    words.title = title;
    words.sub = sub;
    // --- maze-own-trails --- (round four M1.2: the caption only over the red trail) --- tone-sweep --- (round five, M1 review: and
    // only under a ball that got out, as the caption is now the maze's rule, which a TIME'S UP verdict would contradict)
    words.note = view.verdict === "time" || view.settings.trailOwn ? "" : L.caption;
    words.color = color;
    words.swatch = undefined; // --- plate-redesign --- (the house look's square and result are not this plate's)
    words.result = undefined;
    const lay = this.endBanner.layout(ctx, words, side);
    const cy = sy + 0.46 * side;
    this.endBanner.draw(ctx, words, cx, cy, side, dtMs);
    box.x = cx - lay.width / 2;
    box.y = cy - lay.height / 2;
    box.w = lay.width;
    box.h = lay.height;
  }
}

/* ------------------------------------------------------------------ data-mz-* (tools and the smoke test) */

export const MAZE_DATA_KEYS = [
  "mzBalls",
  "mzCols",
  "mzRows",
  "mzEntrance",
  "mzExit",
  "mzBrain",
  "mzVisited",
  "mzPaint",
  "mzStamped",
  "mzExited",
  "mzWinner",
  "mzWinnerName",
  "mzVerdict",
  "mzVerdictMs",
  "mzFinished",
  "mzDist",
  "mzPlaces",
  "mzNotes",
  "mzContacts",
  "mzLeaks",
  "mzRig",
  "mzSealed",
  "mzSlowMos",
  "mzFog",
  "mzBadge",
  "mzHud",
  "mzBanner",
  "mzClear",
  "mzGeneration",
];

export function writeMazeDataset(view: MazeView, layer: MazeLayer, set: (key: string, value: string) => void) {
  let dist = "";
  let places = "";
  for (let i = 0; i < view.runners.length; i++) {
    dist += `${i > 0 ? "," : ""}${view.runners[i].dist}`;
    places += `${i > 0 ? "," : ""}${view.runners[i].place}`;
  }
  set("mzBalls", String(view.count));
  set("mzCols", String(view.grid.cols));
  set("mzRows", String(view.grid.rows));
  set("mzEntrance", String(view.grid.entranceCol));
  set("mzExit", String(view.grid.exitCol));
  set("mzBrain", view.settings.brain);
  set("mzVisited", String(view.visitedCells));
  set("mzPaint", String(view.paintCount));
  set("mzStamped", String(layer.stamped));
  set("mzExited", String(view.exited));
  set("mzWinner", String(view.winner));
  set("mzWinnerName", view.winner >= 0 ? layer.nameOf(view.winner) : "");
  set("mzVerdict", view.verdict);
  set("mzVerdictMs", String(Math.round(view.verdictMs)));
  set("mzFinished", view.finished ? "1" : "0");
  set("mzDist", dist);
  set("mzPlaces", places);
  set("mzNotes", String(view.notes));
  set("mzContacts", String(view.contacts));
  set("mzLeaks", String(view.leaks));
  set("mzRig", String(view.forcedWinner));
  set("mzSealed", String(view.sealed));
  set("mzSlowMos", String(view.slowMos));
  set("mzFog", layer.fogDrawn ? "1" : "0");
  set("mzBadge", layer.badgeDrawn ? "1" : "0");
  set("mzHud", layer.hudDrawn ? "1" : "0");
  set("mzBanner", layer.bannerDrawn ? "1" : "0");
  set("mzClear", layer.clear ? "1" : "0");
  set("mzGeneration", String(view.generation));
}
