import { CLIP, clipLine, clipRamp } from "@/lib/clipLook"; // --- plate-redesign ---
import type { Ball } from "@/lib/physics/types";
import { CEILING_CONTACTS, CEILING_THICKNESS, MAX_PL_PARTICLES, PARTICLE_GRAVITY, layerHue, stackTopAt, type PlSequence, type PowerLayersView } from "@/lib/physics/modes/powerLayers";
import { WOBBLE_MAX_AGE_SEC, saturateWobble, wobbleDisplacement } from "@/lib/physics/wobble";
import { textFont } from "./clipType"; // --- plate-redesign --- (the shared type)
import { HOUSE_PULSE_MS, HOUSE_STRIKE, drawHouseStrike, houseSwell } from "./houseFeed"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/**
 * Canvas side of the Power Layers mode (feature odd-power-layers; lib/physics/modes/powerLayers.ts has the physics).
 * One `PowerLayersLayer` lives with the draw loop and draws, in the oddplayground look – neon on black, a navy portrait
 * playfield with a thin grey frame, glowing things with soft colour halos:
 *  - `drawWorld()` (world space, under the ball): the playfield, the stack of rainbow layers (pre-rendered once per
 *    layer count and size into an off-screen canvas and blitted from the current top down, so 800 layers cost one
 *    `drawImage`), the glow of the top layer, the white flash of the band a hit destroyed, the ceiling bar – bending
 *    where the ball touched it with the wobbly-walls wave of lib/physics/wobble.ts – and the ball's colour halo;
 *  - `drawParticles()` (over the ball): the analytic shatter particles, clipped to the playfield;
 *  - `drawOverlay()` (screen space, part of the recording): the corner badge (SOUND ON, the flashing-lights warning or
 *    both), the two rainbow rule pills with the power and the level, and the layers left – big digits over the stack
 *    (--- pl-count ---), the translated line under it – with the −N of every hit where it landed.
 * Nothing here allocates per frame beyond the canvas API's own strings: colours come from tables, gradients and the
 * pre-rendered stack are cached until the size changes.
 */

export interface PowerLayersLabels {
  /** The rule text of every sequence ("Each hit x2 the power", "each hit adds the last two" …). */
  rules: Record<PlSequence, string>;
  power: (n: string) => string;
  level: (n: number) => string;
  newSound: string;
  soundOn: string;
  warningTop: string;
  warningBottom: string;
  layersLeft: (n: number) => string;
  /** --- plate-redesign --- The label over the house look's counter ("layers left"). */
  layersLabel?: string;
  freedom: string;
  freedomSub: (hits: number, seconds: string) => string;
}

export const DEFAULT_POWER_LAYERS_LABELS: PowerLayersLabels = {
  rules: {
    double: "Each hit x2 the power",
    // --- tone-sweep --- (round five M1.1) each rule says what the sequence does (the messages' Simulator.canvasPlRule*)
    fibonacci: "each hit adds the last two",
    primes: "each hit is the next prime",
    plusOne: "every hit +1",
    random: "each hit is a random power",
  },
  power: (n) => `power ${n}`,
  level: (n) => `level ${n}`,
  newSound: "new sound every level",
  soundOn: "Sound on", // --- plate-redesign --- (sentence case, as the messages' Simulator.canvasPl*)
  warningTop: "Flashing lights",
  warningBottom: "The end gets intense",
  layersLeft: (n) => `${n} layer${n !== 1 ? "s" : ""} left`,
  layersLabel: "layers left", // --- plate-redesign ---
  freedom: "FREEDOM!",
  freedomSub: (hits, seconds) => `${hits} hit${hits !== 1 ? "s" : ""} · ${seconds}s`,
};

export interface PowerLayersRenderOptions {
  /** The wall colour (the Wall section's colour or the rainbow), for the ceiling bar. */
  wallColor: (index: number, alpha?: number, angle?: number) => string;
  showWallGlow: boolean;
  /** Device pixel ratio of the canvas (the stack is pre-rendered at device resolution). */
  dpr: number;
  /** --- plate-redesign --- How much larger the canvas draws the field in the house look (`powerHouseZoom()`; 1 or absent: as it is). */
  zoom?: number;
}

/** The playfield colour and its thin grey frame. */
export const PL_NAVY = "#070b1f";
const PL_FRAME = "rgba(150, 156, 176, 0.5)";
/** Points along the ceiling bar while it wobbles. */
const CEILING_POINTS = 40;
/** How far the bar bends at most, in field heights. */
const CEILING_WOBBLE = 0.018;
/** Hue buckets of the colour tables (5° each). */
const HUE_BUCKETS = 72;

// --- pl-count --- (round three, M2.1) the layers left as a count a phone can read, every hit's −N where it landed, and a
// flash band that a 1-layer hit shows too. All sizes are field heights (the field is as high as the recorded square).
/** The count's digits (about 38 px over the stack of a phone's 349 px field). */
export const PL_COUNT_SIZE = 0.11;
/** The translated "layers left: N" line under the stack. */
export const PL_CAPTION_SIZE = 0.03;
/** The hit's −N: the seconds it shows, and its size – a 1-layer hit, 0.01 more per doubling, and the most (128 layers or more). */
export const PL_POP_SEC = 0.6;
export const PL_POP_MIN = 0.05;
export const PL_POP_MAX = 0.12;
/** The least height of the white band a hit flashes. */
export const PL_FLASH_MIN = 0.012;
/** The ink of a line of digits around its middle, in font sizes: the digits and their outline. */
const DIGIT_INK = 0.88;

/** Size of a hit's −N (field heights): by log2 of the layers the hit destroys. */
export function popSize(destroyed: number): number {
  return Math.min(PL_POP_MAX, PL_POP_MIN + 0.01 * Math.log2(Math.max(1, destroyed)));
}
// --- end pl-count ---

function hueIndex(hue: number): number {
  return ((Math.round(hue / (360 / HUE_BUCKETS)) % HUE_BUCKETS) + HUE_BUCKETS) % HUE_BUCKETS;
}

/** A rounded-rectangle path (arcTo, so it works where `roundRect` does not). */
function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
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

/** A power for the pill: whole numbers, thousands grouped with thin spaces. */
export function formatPower(n: number): string {
  const v = Math.max(0, Math.round(n));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// --- plate-redesign ---
/*
 * Power Layers in the house look (lib/clipLook.ts; `houseFrame()` is null in every other look, where the layer draws what
 * it drew): a bar, two walls, the stack and the ball, flat on the ground.
 *  - The field is a bone frame: the ceiling bar the ball bounces off, the two sides and the floor the stack lies on. The
 *    stack is all that stands between the ball and the floor, and the floor opens with the last layer. No navy field, no halo.
 *  - The stack is an ordered series on the ramp, from amber at its top to bone at its bottom, as HOUSE_BANDS flat bars
 *    at full strength with a hairline of ground between two (a stack of few layers: a bar a layer), as Shatter's rings
 *    are. Nothing in it is mixed into the ground: a bar is its colour until a hit takes it. The physics gives a layer a
 *    rainbow hue (`layerHue()`), which only the old look reads: here a layer's colour is its place in the stack.
 *  - What the next hit takes is marked by a hairline cut of ground into the stack's left edge at its depth: the power,
 *    which doubles (or grows by the run's own rule) before the eyes with every hit.
 *  - A hit: the stack's top edge swells and settles (houseFeed.ts), a ceiling contact swells the stretch of the bar it
 *    struck, and the layers a hit broke stay for a moment as a 3 px ghost of where they lay. No white flash, no lit field,
 *    no particles.
 *  - No pills, no badge, no number on the stack: the layers left are the head block's counter (Canvas.tsx), and the
 *    verdict takes the hook's place. After the ball is out the frame stands as a 3 px ghost, and across it a line at
 *    the depth of every hit, in the colour of the layer it struck: side by side at the top, half the field apart at the
 *    bottom, so the still shows the power growing (`PowerHouseCuts`; two that would touch are one).
 * Everything on the simulation clock (`view.timeSec`).
 */
/** The stack's flat steps on the ramp, and from which share of the ramp they start (0.5: amber; the ball keeps vermilion). */
export const PL_HOUSE_BANDS = 8;
const PL_HOUSE_RAMP_FROM = 0.5;
/** The mark of what the next hit takes: a cut of ground into the stack's left edge, this share of the field's width long. */
export const PL_HOUSE_TICK = 0.12;
/** How far along the bar a ceiling contact swells (field widths each way). */
const PL_HOUSE_TOUCH = 0.16;

/** The step of layer `index` of `layers` (0: the top of the full stack). */
export function powerHouseBand(index: number, layers: number): number {
  const bands = Math.max(1, Math.min(PL_HOUSE_BANDS, Math.floor(layers)));
  return Math.max(0, Math.min(bands - 1, Math.floor((Math.max(0, index) * bands) / Math.max(1, layers))));
}

/** The colour of layer `index` of `layers` in the house look: its step on the ramp, amber at the top to bone at the bottom. */
export function powerHouseColor(index: number, layers: number): string {
  const bands = Math.max(1, Math.min(PL_HOUSE_BANDS, Math.floor(layers)));
  const band = powerHouseBand(index, layers);
  return clipRamp(PL_HOUSE_RAMP_FROM + (1 - PL_HOUSE_RAMP_FROM) * (bands > 1 ? band / (bands - 1) : 1));
}

/** The layers the next hit takes: from `gone` down, the power's worth, at most what is left. */
export function powerHouseNext(view: Pick<PowerLayersView, "gone" | "power" | "layers" | "freed">): number {
  if (view.freed) return 0;
  const left = Math.max(0, view.layers - view.gone);
  return Math.max(0, Math.min(left, Math.max(1, Math.floor(view.power))));
}

/** The most the house look enlarges the field, and the margin it keeps to the picture's sides (a share of the side). */
export const PL_HOUSE_ZOOM = 1.5;
export const PL_HOUSE_MARGIN = 0.04;

/**
 * How the canvas draws the field larger in the house look: p' = k p + (x, y). The band above the ceiling bar held the
 * old look's pills and is empty here (the head block has the count), so the field from its bar down is drawn as tall as
 * the whole field was, about its own middle, and never wider than the picture. Draw only: the world is the engine's.
 */
export function powerHouseZoom(f: PowerLayersView["field"], side: number): { k: number; x: number; y: number } {
  const line = clipLine(side);
  const top = f.ceiling - line;
  const seen = f.bottom - top;
  const wide = f.width + 2 * line;
  if (!(seen > 0) || !(wide > 0) || !(side > 0)) return { k: 1, x: 0, y: 0 };
  const k = Math.max(1, Math.min(PL_HOUSE_ZOOM, (f.bottom - f.top) / seen, ((1 - 2 * PL_HOUSE_MARGIN) * side) / wide));
  return { k, x: f.cx - k * f.cx, y: (f.top + f.bottom) / 2 - (k * (top + f.bottom)) / 2 };
}

/** The frame's weights as the enlarged field needs them, so a line is the look's 8 px and a hairline its 3 px on the picture. */
const zoomed: HouseFrame = { side: 0, line: 0, hair: 0, color: "", ground: "", waiting: "", struck: 0, runMs: Infinity };
function houseAtZoom(h: HouseFrame, k: number): HouseFrame {
  if (!(k > 1)) return h;
  zoomed.side = h.side;
  zoomed.line = h.line / k;
  zoomed.hair = h.hair / k;
  zoomed.color = h.color;
  zoomed.ground = h.ground;
  zoomed.waiting = h.waiting;
  zoomed.struck = h.struck;
  zoomed.runMs = h.runMs;
  return zoomed;
}

/** The most depths the still draws (a long chaos run lands thousands of hits: past this the last ones are kept). */
export const PL_HOUSE_CUTS = 64;

/**
 * How deep each hit found the stack (the layers gone as it landed), noted as the frames go by: the physics keeps only the
 * last hit's band. Frames come in order, live and in an export, so a seed notes the same depths; a run that starts over
 * (fewer hits than before) starts them over. A hit that destroyed nothing adds no line.
 */
export class PowerHouseCuts {
  private hits = 0;
  readonly at: number[] = [];

  note(view: Pick<PowerLayersView, "hits" | "flashFrom">): void {
    if (view.hits < this.hits) this.at.length = 0;
    if (view.hits !== this.hits && view.hits > 0 && view.flashFrom > (this.at[this.at.length - 1] ?? -1)) {
      this.at.push(view.flashFrom);
      if (this.at.length > PL_HOUSE_CUTS) this.at.shift();
    }
    this.hits = view.hits;
  }
}

function drawWorldHouse(ctx: CanvasRenderingContext2D, view: PowerLayersView, h: HouseFrame, cuts: readonly number[]) {
  const f = view.field;
  const t = view.timeSec;
  const layers = Math.max(1, view.layers);
  const gone = Math.max(0, Math.min(layers, view.gone));
  const stackH = f.stackBottom - f.stackTop;
  const spacing = stackH / layers;
  const yOf = (layer: number) => stackTopAt(f, layer, layers);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;
  ctx.lineCap = "butt";
  // the stack: flat bars at full strength, each in its step of the ramp, a hairline of ground between two
  if (gone < layers && stackH > 0) {
    const bands = Math.max(1, Math.min(PL_HOUSE_BANDS, Math.floor(layers)));
    for (let b = 0; b < bands; b++) {
      const from = Math.max(gone, Math.ceil((b * layers) / bands));
      const to = b === bands - 1 ? layers : Math.ceil(((b + 1) * layers) / bands);
      if (to <= from) continue;
      const y0 = yOf(from);
      const tall = yOf(to) - y0 - (b < bands - 1 ? h.hair : 0); // (the hairline of ground under every bar but the last)
      if (!(tall > 0)) continue;
      ctx.fillStyle = powerHouseColor(from, layers);
      ctx.fillRect(f.left, y0, f.width, tall);
    }
    // what the next hit takes: a hairline cut of ground into the stack's left edge at its depth
    const next = gone + powerHouseNext(view);
    if (next > gone && next < layers) {
      ctx.fillStyle = h.ground;
      ctx.fillRect(f.left, yOf(next) - h.hair / 2, PL_HOUSE_TICK * f.width, h.hair);
    }
  }
  // the layers the last hit broke: a 3 px ghost of where they lay, fading from its last crack
  const brokeAge = (t - view.lastCrackSec) * 1000;
  if (brokeAge >= 0 && brokeAge < HOUSE_PULSE_MS && view.flashTo > view.flashFrom) {
    const y0 = yOf(view.flashFrom);
    const y1 = yOf(view.flashTo);
    ctx.globalAlpha = 1 - brokeAge / HOUSE_PULSE_MS;
    ctx.strokeStyle = CLIP.ghost;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    for (let y = y0 + h.hair / 2; y < y1 - h.hair / 2; y += Math.max(3 * h.hair, spacing)) {
      ctx.moveTo(f.left, y);
      ctx.lineTo(f.right, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // the field: the ceiling bar, the two sides and the floor the stack lies on (after the ball is out: their ghosts)
  const out = view.freed;
  if (out) {
    ctx.lineWidth = h.line;
    let under = Infinity;
    for (let i = cuts.length - 1; i >= 0; i--) {
      const y = yOf(cuts[i]);
      if (y > under - 2 * h.line) continue;
      under = y;
      ctx.strokeStyle = powerHouseColor(cuts[i], layers);
      ctx.beginPath();
      ctx.moveTo(f.left, y);
      ctx.lineTo(f.right, y);
      ctx.stroke();
    }
  }
  const barY = f.ceiling - h.line / 2;
  const floorY = f.stackBottom + h.line / 2;
  ctx.strokeStyle = out ? CLIP.ghost : h.color;
  ctx.lineWidth = out ? h.hair : h.line;
  ctx.beginPath();
  ctx.moveTo(f.left - h.line / 2, floorY);
  ctx.lineTo(f.left - h.line / 2, barY);
  ctx.lineTo(f.right + h.line / 2, barY);
  ctx.lineTo(f.right + h.line / 2, floorY);
  ctx.closePath();
  ctx.lineJoin = "miter";
  ctx.stroke();
  if (!out) {
    // a ceiling contact: the stretch of the bar it struck
    for (let c = 0; c < CEILING_CONTACTS; c++) {
      const age = (t - view.ceilingSec[c]) * 1000;
      if (!(age >= 0 && age < HOUSE_STRIKE.ms)) continue;
      const x = f.left + view.ceilingX[c] * f.width;
      drawHouseStrike(ctx, Math.max(f.left - h.line, x - PL_HOUSE_TOUCH * f.width), barY, Math.min(f.right + h.line, x + PL_HOUSE_TOUCH * f.width), barY, age, h);
    }
    // a hit: the stack's top edge, in the colour of the layer that is on top now
    const hitAge = (t - Math.max(view.lastHitSec, view.lastCrackSec)) * 1000;
    if (gone < layers && houseSwell(hitAge, HOUSE_STRIKE.ms) > 0) {
      const y = yOf(gone);
      drawHouseStrike(ctx, f.left, y, f.right, y, hitAge, h, powerHouseColor(gone, layers));
    }
  }
  ctx.restore();
}
// --- end plate-redesign ---

export class PowerLayersLayer {
  private readonly houseCuts = new PowerHouseCuts(); // --- plate-redesign --- (the depth of every hit, for the house look's still)
  private stack: HTMLCanvasElement | null = null;
  private stackKey = "";
  private readonly halos: (HTMLCanvasElement | null)[] = new Array(HUE_BUCKETS).fill(null);
  private haloKey = "";
  private readonly solid: string[] = [];
  private readonly glow: string[] = [];
  private readonly wobble = new Float32Array(CEILING_POINTS + 1);
  private readonly pillGradients: ({ key: string; gradient: CanvasGradient } | null)[] = [null, null];
  /** Particles drawn in the last frame (mirrored for tools and the smoke test). */
  particlesDrawn = 0;
  // --- pl-count --- what `drawWorld()` saw of the ball, for the overlay: where it is now (NaN: none), and where it was
  // when the last hit landed (`popHit` is that hit's time) – the count and the −N keep clear of it
  private ballX = NaN;
  private ballY = NaN;
  private ballR = 0;
  private popHit = -Infinity;
  private popX = NaN;
  private popR = 0;
  private popDx = 0;

  constructor() {
    for (let i = 0; i < HUE_BUCKETS; i++) {
      const h = i * (360 / HUE_BUCKETS);
      this.solid.push(`hsl(${h}, 100%, 62%)`);
      this.glow.push(`hsla(${h}, 100%, 70%, 0.9)`);
    }
  }

  /** Pre-renders every layer of the stack (device pixels) into an off-screen canvas; rebuilt when the count or the size changes. */
  private stackImage(view: PowerLayersView, dpr: number): HTMLCanvasElement | null {
    const f = view.field;
    const w = Math.max(1, Math.round(f.width * dpr));
    const h = Math.max(1, Math.round((f.stackBottom - f.stackTop) * dpr));
    const key = `${view.layers}|${w}|${h}`;
    if (this.stack && this.stackKey === key) return this.stack;
    if (typeof document === "undefined") return null;
    const canvas = this.stack ?? document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return null;
    const L = Math.max(1, view.layers);
    // --- unlimited --- more layers than the stack has pixel rows (past the slider): one band per pixel row, in the hue of its
    // middle layer – the same picture as drawing each sub-pixel layer, at a cost of the stack's height instead of 100,000 rects
    const bands = Math.min(L, h);
    const spacing = h / bands;
    const core = Math.max(1, 0.55 * spacing);
    const halo = Math.max(core + 1, 1.8 * spacing);
    g.clearRect(0, 0, w, h);
    for (let b = 0; b < bands; b++) {
      const i = bands === L ? b : Math.min(L - 1, Math.floor(((b + 0.5) * L) / bands));
      const hue = Math.round(layerHue(i, L));
      const y = (b + 0.5) * spacing;
      g.fillStyle = `hsla(${hue}, 100%, 58%, 0.22)`;
      g.fillRect(0, y - halo / 2, w, halo);
      g.fillStyle = `hsl(${hue}, 100%, 62%)`;
      g.fillRect(0, y - core / 2, w, core);
    }
    this.stack = canvas;
    this.stackKey = key;
    return canvas;
  }

  /** A soft radial halo of hue bucket `bucket` for a ball of radius `r` (cached per bucket until the whole-pixel size changes). */
  private halo(bucket: number, r: number, dpr: number): HTMLCanvasElement | null {
    const radius = Math.max(1, Math.round(r));
    const key = `${radius}|${dpr}`;
    if (key !== this.haloKey) {
      this.halos.fill(null);
      this.haloKey = key;
    }
    const cached = this.halos[bucket];
    if (cached) return cached;
    if (typeof document === "undefined") return null;
    const R = 4.5 * radius;
    const size = Math.max(2, Math.ceil(2 * R * dpr));
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    if (!g) return null;
    const h = bucket * (360 / HUE_BUCKETS);
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, `hsla(${h}, 100%, 70%, 0.55)`);
    grad.addColorStop(0.35, `hsla(${h}, 100%, 60%, 0.22)`);
    grad.addColorStop(1, `hsla(${h}, 100%, 55%, 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    this.halos[bucket] = c;
    return c;
  }

  /** The playfield, the stack, the flashes, the ceiling bar and the ball's halo (world space, before the balls). */
  drawWorld(ctx: CanvasRenderingContext2D, view: PowerLayersView, balls: readonly Ball[], o: PowerLayersRenderOptions) {
    // --- plate-redesign --- (the house look: the bar, the sides and the stack on the ramp, flat)
    const house = houseFrame();
    if (house) {
      this.houseCuts.note(view);
      drawWorldHouse(ctx, view, houseAtZoom(house, o.zoom ?? 1), this.houseCuts.at);
      return;
    }
    const f = view.field;
    const t = view.timeSec;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = PL_NAVY;
    ctx.fillRect(f.left, f.top, f.width, f.height);
    ctx.strokeStyle = PL_FRAME;
    ctx.lineWidth = 1;
    ctx.strokeRect(f.left + 0.5, f.top + 0.5, f.width - 1, f.height - 1);

    // The stack from its current top down.
    const top = stackTopAt(f, view.gone, view.layers);
    const stackH = f.stackBottom - f.stackTop;
    if (view.gone < view.layers && stackH > 0) {
      const img = this.stackImage(view, o.dpr);
      if (img) {
        const sy = Math.max(0, Math.min(img.height - 1, ((top - f.stackTop) / stackH) * img.height));
        const sh = img.height - sy;
        if (sh >= 0.5) ctx.drawImage(img, 0, sy, img.width, sh, f.left, top, f.width, f.stackBottom - top);
      }
      // The top layer glows – brighter for a moment after a layer cracked.
      const since = t - Math.max(view.lastHitSec, view.lastCrackSec);
      const pulse = since >= 0 && since < 0.4 ? 1 - since / 0.4 : 0;
      const hue = hueIndex(layerHue(view.gone, view.layers));
      const spacing = stackH / Math.max(1, view.layers);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.25 + 0.35 * pulse;
      ctx.fillStyle = this.solid[hue];
      const band = Math.max(4, 3 * spacing) * (1 + 1.5 * pulse);
      ctx.fillRect(f.left, top - band / 2, f.width, band);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = this.glow[hue];
      ctx.fillRect(f.left, top - 0.75, f.width, Math.max(1.5, 0.6 * spacing));
      ctx.globalCompositeOperation = "source-over";
    }
    // The band the drill has cracked through flashes white, fading from its latest crack, and a big hit lights up the whole field.
    const flashAge = t - view.lastCrackSec;
    if (flashAge >= 0 && flashAge < 0.35 && view.flashTo > view.flashFrom) {
      const y0 = stackTopAt(f, view.flashFrom, view.layers);
      const y1 = stackTopAt(f, view.flashTo, view.layers);
      const k = 1 - flashAge / 0.35;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.85 * k * k;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(f.left, y0 - 1, f.width, Math.max(PL_FLASH_MIN * f.height, y1 - y0 + 2)); // --- pl-count --- (a 1-layer hit is seen on a phone too)
      ctx.globalCompositeOperation = "source-over";
    }
    const bigAge = t - view.lastBigSec;
    if (bigAge >= 0 && bigAge < 0.3) {
      ctx.globalAlpha = 0.16 * (1 - bigAge / 0.3);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(f.left, f.top, f.width, f.height);
    }

    this.drawCeiling(ctx, view, o);

    // The ball's soft halo in the colour of the layer it is about to hit.
    const ball = balls.length > 0 ? balls[0] : null;
    // --- pl-count --- the overlay keeps its digits clear of the ball: where it is, and where it was as the last hit landed
    this.ballX = ball && !view.freed ? ball.x : NaN;
    this.ballY = ball && !view.freed ? ball.y : NaN;
    this.ballR = ball ? ball.radius : 0;
    if (view.lastHitSec !== this.popHit) {
      this.popHit = view.lastHitSec;
      this.popX = this.ballX;
      this.popR = this.ballR;
      this.popDx = 0;
    }
    if (ball && !view.freed) {
      const bucket = hueIndex(layerHue(Math.min(view.gone, view.layers - 1), view.layers));
      const sprite = this.halo(bucket, ball.radius, o.dpr);
      if (sprite) {
        const R = 4.5 * ball.radius;
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(sprite, ball.x - R, ball.y - R, 2 * R, 2 * R);
        ctx.globalCompositeOperation = "source-over";
      }
    }
    ctx.restore();
  }

  /** The ceiling bar: glowing in the wall colour, brighter and bent upward where the ball just touched it. */
  private drawCeiling(ctx: CanvasRenderingContext2D, view: PowerLayersView, o: PowerLayersRenderOptions) {
    const f = view.field;
    const t = view.timeSec;
    const thick = Math.max(3, CEILING_THICKNESS * f.height);
    const y = f.ceiling - thick / 2;
    // The wobble of the recent contacts (the ring-wall wave of wobble.ts, the bar mapped onto half a turn).
    let moving = false;
    let touch = 0;
    for (let c = 0; c < CEILING_CONTACTS; c++) {
      const age = t - view.ceilingSec[c];
      if (age >= 0 && age < WOBBLE_MAX_AGE_SEC) moving = true;
      if (age >= 0 && age < 0.5) touch = Math.max(touch, 1 - age / 0.5);
    }
    const amp = CEILING_WOBBLE * f.height;
    const ys = this.wobble;
    for (let i = 0; i <= CEILING_POINTS; i++) {
      let d = 0;
      if (moving) {
        const phi = (Math.PI * i) / CEILING_POINTS;
        for (let c = 0; c < CEILING_CONTACTS; c++) {
          const age = t - view.ceilingSec[c];
          if (age >= 0 && age < WOBBLE_MAX_AGE_SEC) d += wobbleDisplacement(phi, Math.PI * view.ceilingX[c], age, 1);
        }
      }
      ys[i] = y - amp * saturateWobble(d);
    }
    const trace = () => {
      ctx.beginPath();
      for (let i = 0; i <= CEILING_POINTS; i++) {
        const x = f.left + (f.width * i) / CEILING_POINTS;
        if (i === 0) ctx.moveTo(x, ys[i]);
        else ctx.lineTo(x, ys[i]);
      }
    };
    ctx.save();
    // The glow stays inside the playfield.
    ctx.beginPath();
    ctx.rect(f.left, f.top, f.width, f.height);
    ctx.clip();
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    const color = o.wallColor(0, undefined, 0);
    if (o.showWallGlow) {
      // A soft neon glow: the bar blurred once, added onto the navy (brighter for a moment after a touch).
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.45 + 0.4 * touch;
      ctx.shadowColor = color;
      ctx.shadowBlur = thick * (2.5 + 2 * touch);
      ctx.lineWidth = thick;
      ctx.strokeStyle = color;
      trace();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = thick;
    ctx.strokeStyle = color;
    trace();
    ctx.stroke();
    // A white core along the underside, where the ball bounces.
    ctx.lineWidth = Math.max(1, 0.25 * thick);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.55 + 0.45 * touch).toFixed(2)})`;
    trace();
    ctx.stroke();
    ctx.restore();
  }

  /** The shatter particles, analytic in time, clipped to the playfield (over the ball). */
  drawParticles(ctx: CanvasRenderingContext2D, view: PowerLayersView) {
    if (houseFrame()) return; // --- plate-redesign --- (the house look: a hit is the stack's edge and a ghost, no particles)
    const f = view.field;
    const t = view.timeSec;
    let drawn = 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.left, f.top, f.width, f.height);
    ctx.clip();
    for (let i = 0; i < MAX_PL_PARTICLES; i++) {
      const age = t - view.partT0[i];
      const life = view.partLife[i];
      if (!(age >= 0 && age < life)) continue;
      const x = f.left + (view.partX[i] + view.partVx[i] * age) * f.width;
      const y = f.top + (view.partY[i] + view.partVy[i] * age + 0.5 * PARTICLE_GRAVITY * age * age) * f.height;
      const size = Math.max(1, view.partSize[i] * f.height);
      ctx.globalAlpha = 1 - age / life;
      ctx.fillStyle = this.solid[hueIndex(view.partHue[i])];
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
      drawn++;
    }
    ctx.restore();
    this.particlesDrawn = drawn;
  }

  /** A rainbow pill centred at `cy` with `text`, shrunk to fit the playfield; `slot` keys its cached gradient. Returns its bottom edge (screen y). */
  private pill(ctx: CanvasRenderingContext2D, view: PowerLayersView, text: string, cy: number, slot: number): number {
    const f = view.field;
    let fs = Math.max(9, 0.027 * f.height);
    ctx.font = textFont(fs, 700);
    let tw = ctx.measureText(text).width;
    const maxW = 0.94 * f.width - 1.6 * fs;
    if (tw > maxW && tw > 0) {
      fs = Math.max(7, (fs * maxW) / tw);
      ctx.font = textFont(fs, 700);
      tw = ctx.measureText(text).width;
    }
    const w = tw + 1.6 * fs;
    const h = 1.75 * fs;
    const x0 = f.cx - w / 2;
    const y0 = cy - h / 2;
    const key = `${Math.round(x0)}|${Math.round(w)}`;
    let entry = this.pillGradients[slot];
    if (!entry || entry.key !== key) {
      const gradient = ctx.createLinearGradient(x0, 0, x0 + w, 0);
      for (let i = 0; i <= 6; i++) gradient.addColorStop(i / 6, `hsl(${Math.round((i * 300) / 6)}, 100%, 62%)`);
      entry = { key, gradient };
      this.pillGradients[slot] = entry;
    }
    roundedRect(ctx, x0, y0, w, h, h / 2);
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = "rgba(8, 12, 34, 0.9)";
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1.5, 0.12 * fs);
    ctx.strokeStyle = entry.gradient;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, f.cx, cy + 0.05 * fs);
    return y0 + h;
  }

  /** "SOUND ON" with a little speaker, top-left (or top-right when the warning takes the left corner). Returns its bottom edge. */
  private soundBadge(ctx: CanvasRenderingContext2D, view: PowerLayersView, text: string, right: boolean): number {
    const f = view.field;
    const fs = Math.max(8, 0.02 * f.height);
    ctx.font = textFont(fs, 700);
    const icon = 1.1 * fs;
    const w = ctx.measureText(text).width + icon + 1.9 * fs;
    const h = 1.9 * fs;
    const pad = 0.025 * f.width;
    const x0 = right ? f.right - pad - w : f.left + pad;
    const y0 = f.top + 0.022 * f.height;
    roundedRect(ctx, x0, y0, w, h, 0.45 * h);
    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.stroke();
    // The speaker: a box, a cone and two sound arcs.
    const sx = x0 + 0.7 * fs;
    const sy = y0 + h / 2;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(sx, sy - 0.2 * icon);
    ctx.lineTo(sx + 0.25 * icon, sy - 0.2 * icon);
    ctx.lineTo(sx + 0.55 * icon, sy - 0.45 * icon);
    ctx.lineTo(sx + 0.55 * icon, sy + 0.45 * icon);
    ctx.lineTo(sx + 0.25 * icon, sy + 0.2 * icon);
    ctx.lineTo(sx, sy + 0.2 * icon);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, 0.1 * fs);
    for (let k = 1; k <= 2; k++) {
      ctx.beginPath();
      ctx.arc(sx + 0.55 * icon, sy, 0.22 * icon * k, -Math.PI / 4, Math.PI / 4);
      ctx.stroke();
    }
    ctx.textAlign = "left";
    ctx.fillText(text, sx + icon + 0.35 * fs, sy + 0.05 * fs);
    ctx.textAlign = "center";
    return y0 + h;
  }

  /** The flashing-lights warning: a yellow triangle and two lines, top-left. Returns its bottom edge. */
  private warningBadge(ctx: CanvasRenderingContext2D, view: PowerLayersView, top: string, bottom: string): number {
    const f = view.field;
    const fs = Math.max(7, 0.017 * f.height);
    ctx.font = textFont(fs, 700);
    const icon = 1.9 * fs;
    const w = Math.max(ctx.measureText(top).width, ctx.measureText(bottom).width) + icon + 1.6 * fs;
    const h = 3.1 * fs;
    const x0 = f.left + 0.025 * f.width;
    const y0 = f.top + 0.022 * f.height;
    roundedRect(ctx, x0, y0, w, h, 0.3 * fs);
    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#facc15";
    ctx.stroke();
    const tx = x0 + 0.5 * fs;
    const ty = y0 + h / 2;
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(tx + icon / 2, ty - 0.45 * icon);
    ctx.lineTo(tx + icon, ty + 0.4 * icon);
    ctx.lineTo(tx, ty + 0.4 * icon);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#000000";
    ctx.font = textFont(0.9 * fs, 700);
    ctx.fillText("!", tx + icon / 2, ty + 0.12 * icon);
    ctx.font = textFont(fs, 700);
    ctx.fillStyle = "#facc15";
    ctx.textAlign = "left";
    ctx.fillText(top, tx + icon + 0.45 * fs, ty - 0.62 * fs);
    ctx.fillText(bottom, tx + icon + 0.45 * fs, ty + 0.68 * fs);
    ctx.textAlign = "center";
    return y0 + h;
  }

  // --- pl-count ---
  /** White text with the dark outline at (`x`, `y`), in the font that is set. */
  private outlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number) {
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, 0.14 * fs);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x, y);
  }

  /**
   * The layers left as big digits: centred over the standing stack while it holds them – below the band a hit flashes at
   * its top –, and once it is too thin above it (above the last hit's band), in the half of the field the ball is not in.
   * Returns the top of the digits (screen y) while they stand above the stack, where the hit's −N must end; else Infinity.
   */
  private count(ctx: CanvasRenderingContext2D, view: PowerLayersView): number {
    const f = view.field;
    const text = formatPower(view.layers - view.gone);
    const top = stackTopAt(f, view.gone, view.layers);
    const spacing = (f.stackBottom - f.stackTop) / Math.max(1, view.layers);
    const base = PL_COUNT_SIZE * f.height;
    ctx.font = textFont(base, 700);
    const width = ctx.measureText(text).width;
    // Over the stack: under its top (the flash band's least height and the top layer's glow), down to its bottom.
    let fs = width > 0.9 * f.width ? (base * 0.9 * f.width) / width : base;
    const pad = Math.max((PL_FLASH_MIN + 0.004) * f.height, 2 * spacing);
    const room = f.stackBottom - top - pad;
    if (room >= DIGIT_INK * fs) {
      if (fs !== base) ctx.font = textFont(fs, 700);
      this.outlined(ctx, text, f.cx, top + pad + room / 2, fs);
      return Infinity;
    }
    // Above the stack, where the ball bounces: in the other half of the field (in its middle with no ball), standing on
    // the line the top had as the last hit landed – clear of the band that hit cracked and flashes.
    const ball = Number.isFinite(this.ballX);
    const most = (ball ? 0.42 : 0.9) * f.width;
    fs = width > most ? (base * most) / width : base;
    if (fs !== base) ctx.font = textFont(fs, 700);
    const x = !ball ? f.cx : this.ballX > f.cx ? f.left + 0.25 * f.width : f.right - 0.25 * f.width;
    const bottom = Math.min(top, stackTopAt(f, view.flashFrom, view.layers) - 1) - Math.max(0.02 * f.height, 2 * spacing);
    this.outlined(ctx, text, x, bottom - (DIGIT_INK * fs) / 2, fs);
    return bottom - DIGIT_INK * fs;
  }

  /**
   * The hit's −N for `PL_POP_SEC` after it landed: beside the ball's column on the side with more room, its foot on the
   * line the stack's top had (above `ceiling`, the digits of a count that stands there), rising and fading out at the end.
   * The ball drifting sideways as it rises out of the stack pushes it aside: the −N never covers the ball.
   */
  private pop(ctx: CanvasRenderingContext2D, view: PowerLayersView, ceiling: number) {
    const age = view.timeSec - view.lastHitSec;
    if (!(age >= 0 && age < PL_POP_SEC)) return;
    const f = view.field;
    const text = `−${formatPower(view.lastDestroyed)}`;
    const gap = 0.012 * f.height;
    const edge = 0.03 * f.width;
    const ball = Number.isFinite(this.popX);
    const toRight = ball && this.popX <= f.cx;
    const room = !ball ? Infinity : toRight ? f.right - edge - (this.popX + this.popR + gap) : this.popX - this.popR - gap - (f.left + edge);
    const most = Math.max(0.2 * f.width, Math.min(0.45 * f.width, room));
    let fs = popSize(view.lastDestroyed) * f.height;
    ctx.font = textFont(fs, 700);
    let width = ctx.measureText(text).width;
    if (width > most && width > 0) {
      fs = (fs * most) / width;
      width = most;
      ctx.font = textFont(fs, 700);
    }
    const k = age / PL_POP_SEC;
    const foot = Math.min(stackTopAt(f, view.flashFrom, view.layers) - 0.02 * f.height - 0.05 * f.height * k * (2 - k), ceiling - 0.01 * f.height);
    const y = foot - (DIGIT_INK * fs) / 2;
    const x0 = !ball ? f.cx : toRight ? this.popX + this.popR + gap + width / 2 : this.popX - this.popR - gap - width / 2;
    let x = x0 + this.popDx;
    if (Number.isFinite(this.ballX) && Math.abs(this.ballY - y) < (DIGIT_INK * fs) / 2 + this.ballR + gap) {
      const clear = this.ballR + gap + width / 2;
      x = x >= this.ballX ? Math.max(x, this.ballX + clear) : Math.min(x, this.ballX - clear);
      this.popDx = x - x0; // (it stays where the ball pushed it)
    }
    x = Math.max(f.left + edge + width / 2, Math.min(f.right - edge - width / 2, x));
    ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
    this.outlined(ctx, text, x, y, fs);
    ctx.globalAlpha = 1;
  }
  // --- end pl-count ---

  /**
   * The badges, the rule pills and the layers left (screen space, inside the recorded square). Returns the screen y of the
   * lowest of the top items drawn – the second rule pill, else the corner badge – (0: none), which the top captions start below.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: PowerLayersView, labels: PowerLayersLabels): number {
    if (houseFrame()) return 0; // --- plate-redesign --- (the house look: no pill, no badge, no number on the stack: the head block has the count)
    const f = view.field;
    const s = view.settings;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let topBottom = 0; // --- review fix (modes-gerald-odd) --- the lowest top item, for the captions
    if (s.badge === "warning" || s.badge === "both") topBottom = Math.max(topBottom, this.warningBadge(ctx, view, labels.warningTop, labels.warningBottom));
    if (s.badge === "sound" || s.badge === "both") topBottom = Math.max(topBottom, this.soundBadge(ctx, view, labels.soundOn, s.badge === "both"));
    if (s.pills) {
      topBottom = Math.max(topBottom, this.pill(ctx, view, `${labels.rules[view.sequence]} · ${labels.power(formatPower(view.power))}`, f.top + 0.125 * f.height, 0));
      topBottom = Math.max(topBottom, this.pill(ctx, view, `${labels.level(view.level)} · ${labels.newSound}`, f.top + 0.195 * f.height, 1));
    }
    // --- pl-count --- the layers left: the translated line under the stack (shrunk to fit the field), the big digits
    // over it, and the last hit's −N – (review) all three gone once the ball is free, so no −N shows under the FREEDOM banner
    if (!view.freed) {
      let fs = Math.max(8, PL_CAPTION_SIZE * f.height);
      ctx.font = textFont(fs, 700);
      const text = labels.layersLeft(view.layers - view.gone);
      const tw = ctx.measureText(text).width;
      const maxW = 0.94 * f.width;
      if (tw > maxW && tw > 0) {
        fs = Math.max(7, (fs * maxW) / tw);
        ctx.font = textFont(fs, 700);
      }
      const y = f.bottom - 0.018 * f.height;
      ctx.lineWidth = Math.max(2, 0.2 * fs);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
      ctx.strokeText(text, f.cx, y);
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.fillText(text, f.cx, y);
      this.pop(ctx, view, this.count(ctx, view));
    }
    ctx.restore();
    return topBottom;
  }
}
