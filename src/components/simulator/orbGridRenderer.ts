import type { OgMaterial, OgPalette, OrbGridView, OrbLayout } from "@/lib/physics/modes/orbGrid";
// --- orb-rhythm --- the frame's heights at its own simulation time (analytic: smooth at any frame rate), the landing squash,
// the visual metronome and the IN PHASE banner
import { inPhaseBannerOn, sampleOrbHeights } from "@/lib/physics/modes/orbGrid";
import { IN_PHASE_HOLD_MS, SQUASH_AMOUNT, SQUASH_SEC } from "@/lib/physics/modes/orbRhythm";
import { METRO_ACCENT, METRO_BEAT, beatState, drawMetronomeBar, drawMetronomeDots, houseBeatColor, type BeatState, type MetroBox } from "./orbRhythmRenderer";
// --- end orb-rhythm ---
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { textFont } from "./clipType"; // --- plate-redesign --- (the shared type)
import { houseNoteColor, houseSettle } from "./houseEvents"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/**
 * Bouncing Orbs' drawing (feature orb-grid; lib/physics/modes/orbGrid.ts). A perspective view of the field: the camera looks
 * at the field's centre from `elevation` degrees above the slab, the field turned by `rotation` degrees (plus a slow
 * auto-orbit on the simulation clock); the field's bounding cylinder is fitted into the square the recorder crops to, so the
 * framing never changes while the camera turns and the centre stays put. `drawWorld()` paints the floor (a slab with a grid
 * over a blue grid floor, a round dark plate, the grid alone, or nothing), `drawOrbs()` the shadows and the orbs, back to front
 * (a counting sort by projected depth – no Array.prototype.sort per frame), each orb a cached sprite (one per colour bucket ×
 * size bucket × material, painted once) lifted by its height along the screen's up axis, `drawOverlay()` the "1089 bouncing
 * orbs" line. No per-orb work allocates: the buffers grow once and are reused every frame.
 *
 * The quality ladder (`orbQuality()`, by orb count – deterministic, so a fast export draws exactly what the page drew; the
 * thresholds are measured – see the README's Bouncing Orbs section): full (shadow + sprite + a gloss glint – --- orb-rhythm ---
 * painted into the sprite: 2 draws an orb) up to `QUALITY_GLOSS_MAX`, then no glint (2 draws) up to `QUALITY_SHADOW_MAX`, then
 * no shadows (1 draw) up to `QUALITY_SPRITE_MAX`, then flat discs (one path per colour and depth slice) up to
 * `QUALITY_DISC_MAX`, then points in one image. Every orb is drawn at every level.
 */

/* ------------------------------------------------------------------ camera */

/** Camera distance from the field's centre (field widths): a moderate perspective. */
export const CAMERA_DISTANCE = 2.6;
/** The auto-orbit's speed (degrees of the simulation clock per second). */
export const ORBIT_DEG_PER_SEC = 6;
/** Share of the square's side the field's bounding cylinder fills. */
export const FIELD_FILL = 0.95;
/** The tallest part of a bounce the framing keeps in view (field widths): higher bounces leave the frame at the top. */
export const FIT_TOP_MAX = 0.6;

export interface OrbCamera {
  cosA: number;
  sinA: number;
  cosE: number;
  sinE: number;
  distance: number;
  /** World px per field width at unit depth. */
  focal: number;
  /** Where the field's centre would project at depth 1 (the projection's origin). */
  cx: number;
  cy: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  /** Distance along the view axis (field widths; bigger = farther). */
  depth: number;
  /** World px per field width at this point. */
  scale: number;
}

/** The camera's angle around the field (degrees): the rotation plus the auto-orbit on the simulation clock. */
export function cameraAngleDeg(rotation: number, orbit: boolean, timeSec: number): number {
  return rotation + (orbit ? ORBIT_DEG_PER_SEC * timeSec : 0);
}

/** Projects field point (x, y) at height z (field widths) through `cam` into world px. */
export function projectPoint(cam: OrbCamera, x: number, y: number, z: number, out: ProjectedPoint): ProjectedPoint {
  const xr = x * cam.cosA - y * cam.sinA;
  const yr = x * cam.sinA + y * cam.cosA;
  const cy = yr * cam.sinE + z * cam.cosE;
  const depth = yr * cam.cosE - z * cam.sinE + cam.distance;
  const inv = depth > 1e-6 ? cam.focal / depth : 0;
  out.x = cam.cx + xr * inv;
  out.y = cam.cy - cy * inv;
  out.depth = depth;
  out.scale = inv;
  return out;
}

const FIT_SAMPLES = 24;

/**
 * The camera for a view: its angles, and the focal length and origin that fit the field's bounding cylinder (radius
 * `radius`, from the slab to `top`) into the centred square of a `width × height` world. The fit is the cylinder's, which
 * a turn of the field leaves unchanged – so the field's centre stays where it is whatever the rotation and the orbit.
 */
export function orbCamera(elevationDeg: number, angleDeg: number, width: number, height: number, radius: number, top: number, out: OrbCamera): OrbCamera {
  const e = (elevationDeg * Math.PI) / 180;
  const a = (angleDeg * Math.PI) / 180;
  out.cosE = Math.cos(e);
  out.sinE = Math.sin(e);
  out.cosA = Math.cos(a);
  out.sinA = Math.sin(a);
  out.distance = CAMERA_DISTANCE;
  // The cylinder's outline at unit focal length, seen with the field unturned.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const r = radius > 0 ? radius : 0.5;
  const t = Math.max(0, Math.min(FIT_TOP_MAX, top));
  for (let k = 0; k < FIT_SAMPLES; k++) {
    const ang = (k / FIT_SAMPLES) * 2 * Math.PI;
    const x = r * Math.cos(ang);
    const y = r * Math.sin(ang);
    for (const z of [0, t]) {
      const cy = y * out.sinE + z * out.cosE;
      const depth = y * out.cosE - z * out.sinE + CAMERA_DISTANCE;
      if (depth <= 1e-6) continue;
      const px = x / depth;
      const py = cy / depth;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  const side = Math.min(width, height);
  const span = Math.max(1e-6, maxX - minX, maxY - minY);
  out.focal = (FIELD_FILL * side) / span;
  out.cx = width / 2 - out.focal * ((minX + maxX) / 2);
  // A little below the square's middle: the HUD line keeps the top.
  out.cy = height / 2 + out.focal * ((minY + maxY) / 2) + 0.025 * side;
  return out;
}

/* ------------------------------------------------------------------ quality ladder */

/*
 * The thresholds, measured on the simulator page (headless Chromium, 4 cores, 800 × 450 world at 1.13 device px per world px):
 * a frame costs ~5.8 ms of page work plus ~11.5 µs an orb at full quality, ~6.5 µs with shadows and sprites, ~3.4 µs with
 * sprites only and ~2.5 µs as flat discs. Each level holds about 45–50 fps up to its maximum: 1089 orbs at full quality ran
 * at 54.5 fps (1,600 at 41), 1936 with shadows at 54.4, 3025 sprites at 60 and 4900 at 44.3, 6400 discs at 46.3, 12,100
 * points at 60.
 */
/** Orbs up to which every orb gets its shadow, its sprite and a gloss glint. */
export const QUALITY_GLOSS_MAX = 1400;
/** … its shadow and its sprite. */
export const QUALITY_SHADOW_MAX = 2200;
/** … its sprite only (4900 – the account's 70 × 70 – keeps its glossy sprites). */
export const QUALITY_SPRITE_MAX = 5000;
/** … a flat disc, one path per colour and depth slice; beyond, points in one image. */
export const QUALITY_DISC_MAX = 8000;

/** 0 full · 1 no gloss · 2 no shadows · 3 flat discs · 4 points. */
export type OrbQuality = 0 | 1 | 2 | 3 | 4;

export function orbQuality(count: number): OrbQuality {
  if (count <= QUALITY_GLOSS_MAX) return 0;
  if (count <= QUALITY_SHADOW_MAX) return 1;
  if (count <= QUALITY_SPRITE_MAX) return 2;
  if (count <= QUALITY_DISC_MAX) return 3;
  return 4;
}

/* ------------------------------------------------------------------ depth order */

/**
 * Orders `n` orbs back to front by `depth` (bigger = farther first) with a counting sort over `buckets` buckets of the depth
 * range: O(n + buckets), no comparison sort. `counts` has `buckets + 1` entries and `bucketOf` n (scratch).
 */
export function depthOrder(depth: Float32Array, n: number, order: Uint32Array, counts: Uint32Array, bucketOf: Uint32Array, buckets: number): void {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const d = depth[i];
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  counts.fill(0, 0, buckets + 1);
  const span = hi - lo;
  const k = span > 0 ? (buckets - 1) / span : 0;
  for (let i = 0; i < n; i++) {
    const b = Math.min(buckets - 1, Math.max(0, Math.floor((hi - depth[i]) * k)));
    bucketOf[i] = b;
    counts[b + 1]++;
  }
  for (let b = 0; b < buckets; b++) counts[b + 1] += counts[b];
  for (let i = 0; i < n; i++) order[counts[bucketOf[i]]++] = i;
}

/* ------------------------------------------------------------------ colours */

/** Colour buckets of the palettes (the height palette changes an orb's bucket every frame). */
export const HEIGHT_BUCKETS = 24;
export const HUE_BUCKETS = 12;
/** The height palette: green low, then yellow, orange, pink and purple at the top (like the account's clips). */
const HEIGHT_STOPS: readonly [number, number, number, number][] = [
  [0, 52, 211, 120],
  [0.3, 196, 230, 60],
  [0.52, 255, 170, 44],
  [0.74, 255, 92, 160],
  [1, 150, 92, 255],
];

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  if (h.length === 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  return [255, 255, 255];
}

function hslRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** The height palette's colour at t (0 = on the slab, 1 = the highest drop). */
export function heightColor(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < HEIGHT_STOPS.length; i++) {
    const [p1, r1, g1, b1] = HEIGHT_STOPS[i];
    const [p0, r0, g0, b0] = HEIGHT_STOPS[i - 1];
    if (x <= p1) {
      const f = (x - p0) / (p1 - p0);
      return [Math.round(r0 + (r1 - r0) * f), Math.round(g0 + (g1 - g0) * f), Math.round(b0 + (b1 - b0) * f)];
    }
  }
  return [HEIGHT_STOPS[HEIGHT_STOPS.length - 1][1], HEIGHT_STOPS[HEIGHT_STOPS.length - 1][2], HEIGHT_STOPS[HEIGHT_STOPS.length - 1][3]];
}

/** The colours of a palette's buckets. */
export function paletteColors(palette: OgPalette, ballColor: string): [number, number, number][] {
  switch (palette) {
    case "height":
      return Array.from({ length: HEIGHT_BUCKETS }, (_, i) => heightColor(i / (HEIGHT_BUCKETS - 1)));
    case "ball":
      return [hexRgb(ballColor)];
    case "rainbow-field":
      return Array.from({ length: HEIGHT_BUCKETS }, (_, i) => hslRgb((i * 360) / HEIGHT_BUCKETS, 0.85, 0.6));
    default:
      // rings, rows: bands of hues a twelfth of the wheel apart.
      return Array.from({ length: HUE_BUCKETS }, (_, i) => hslRgb((i * 150) % 360, 0.8, 0.6));
  }
}

/** The fixed bucket of every orb for the palettes that do not follow the height (rings, rows, ball, rainbow field). */
export function staticBuckets(palette: OgPalette, layout: OrbLayout, out: Uint8Array) {
  const n = layout.count;
  for (let i = 0; i < n; i++) {
    let b = 0;
    if (palette === "rings") b = layout.ring[i] % HUE_BUCKETS;
    else if (palette === "rows") b = layout.row[i] % HUE_BUCKETS;
    else if (palette === "rainbow-field") {
      const a = Math.atan2(layout.y[i], layout.x[i]) / (2 * Math.PI) + 0.5 + 0.8 * Math.hypot(layout.x[i], layout.y[i]);
      b = Math.floor((a - Math.floor(a)) * HEIGHT_BUCKETS) % HEIGHT_BUCKETS;
    }
    out[i] = b;
  }
}

const rgba = (c: readonly number[], a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const mix = (c: readonly number[], to: number, f: number): [number, number, number] => [Math.round(c[0] + (to - c[0]) * f), Math.round(c[1] + (to - c[1]) * f), Math.round(c[2] + (to - c[2]) * f)];

/** Paints one orb sprite (radius `r` device px, centred in a 2r square) in `material` and `color`. */
export function paintOrbSprite(g: CanvasRenderingContext2D, r: number, color: readonly number[], material: OgMaterial) {
  const TWO_PI = Math.PI * 2;
  g.clearRect(0, 0, 2 * r, 2 * r);
  g.save();
  g.beginPath();
  g.arc(r, r, r, 0, TWO_PI);
  g.clip();
  if (material === "metallic") {
    // Chrome: a bright sky over a dark horizon band, the floor's reflection below, tinted by the colour.
    const tint = color;
    const sky = g.createLinearGradient(0, 0, 0, 2 * r);
    sky.addColorStop(0, rgba(mix(tint, 255, 0.85)));
    sky.addColorStop(0.38, rgba(mix(tint, 255, 0.45)));
    sky.addColorStop(0.5, rgba(mix(tint, 0, 0.75)));
    sky.addColorStop(0.58, rgba(mix(tint, 0, 0.55)));
    sky.addColorStop(0.82, rgba(mix(tint, 255, 0.35)));
    sky.addColorStop(1, rgba(mix(tint, 0, 0.6)));
    g.fillStyle = sky;
    g.fillRect(0, 0, 2 * r, 2 * r);
    const edge = g.createRadialGradient(r, r, 0.55 * r, r, r, r);
    edge.addColorStop(0, "rgba(0, 0, 0, 0)");
    edge.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    g.fillStyle = edge;
    g.fillRect(0, 0, 2 * r, 2 * r);
    const spec = g.createRadialGradient(0.62 * r, 0.5 * r, 0, 0.62 * r, 0.5 * r, 0.3 * r);
    spec.addColorStop(0, "rgba(255, 255, 255, 1)");
    spec.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = spec;
    g.fillRect(0, 0, 2 * r, 2 * r);
  } else if (material === "glass") {
    g.fillStyle = rgba(color, 0.28);
    g.fillRect(0, 0, 2 * r, 2 * r);
    const caustic = g.createRadialGradient(1.3 * r, 1.4 * r, 0, 1.3 * r, 1.4 * r, 0.7 * r);
    caustic.addColorStop(0, rgba(mix(color, 255, 0.6), 0.7));
    caustic.addColorStop(1, rgba(color, 0));
    g.fillStyle = caustic;
    g.fillRect(0, 0, 2 * r, 2 * r);
    g.restore();
    g.save();
    g.lineWidth = Math.max(1, 0.12 * r);
    g.strokeStyle = rgba(mix(color, 255, 0.35), 0.85);
    g.beginPath();
    g.arc(r, r, r - g.lineWidth / 2, 0, TWO_PI);
    g.stroke();
    const spec = g.createRadialGradient(0.65 * r, 0.55 * r, 0, 0.65 * r, 0.55 * r, 0.32 * r);
    spec.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    spec.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = spec;
    g.fillRect(0, 0, 2 * r, 2 * r);
  } else {
    // Glossy (a specular dot and a darker rim) or matte (soft diffuse shading only).
    const glossy = material === "glossy";
    const body = g.createRadialGradient(0.72 * r, 0.62 * r, 0.05 * r, r, r, 1.05 * r);
    body.addColorStop(0, rgba(mix(color, 255, glossy ? 0.5 : 0.3)));
    body.addColorStop(glossy ? 0.3 : 0.4, rgba(mix(color, 255, glossy ? 0.12 : 0.08)));
    body.addColorStop(0.75, rgba(color));
    body.addColorStop(1, rgba(mix(color, 0, glossy ? 0.6 : 0.4)));
    g.fillStyle = body;
    g.fillRect(0, 0, 2 * r, 2 * r);
    if (glossy) {
      const spec = g.createRadialGradient(0.66 * r, 0.56 * r, 0, 0.66 * r, 0.56 * r, 0.26 * r);
      spec.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      spec.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = spec;
      g.fillRect(0, 0, 2 * r, 2 * r);
      // A faint bounce light from the slab along the lower rim.
      const rim = g.createRadialGradient(r, 1.75 * r, 0, r, 1.75 * r, 0.75 * r);
      rim.addColorStop(0, rgba(mix(color, 255, 0.4), 0.35));
      rim.addColorStop(1, rgba(color, 0));
      g.fillStyle = rim;
      g.fillRect(0, 0, 2 * r, 2 * r);
    }
  }
  g.restore();
}

// --- orb-rhythm ---
/**
 * The gloss glint painted into a sprite of radius `r`: the soft additive bloom on the lit side that the full quality level drew
 * over every orb as a second image (centred 0.66 r, 0.56 r from the sprite's corner, 0.62 r wide) – now part of the sprite,
 * inside the orb's outline, so a glossy orb costs one draw.
 */
export function paintOrbGlint(g: CanvasRenderingContext2D, r: number) {
  g.save();
  g.beginPath();
  g.arc(r, r, r, 0, Math.PI * 2);
  g.clip();
  g.globalCompositeOperation = "lighter";
  const gx = 0.66 * r;
  const gy = 0.56 * r;
  const grad = g.createRadialGradient(gx, gy, 0, gx, gy, 0.62 * r);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.7)");
  grad.addColorStop(0.4, "rgba(255, 255, 255, 0.22)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 2 * r, 2 * r);
  g.restore();
}
// --- end orb-rhythm ---

/** Device-px radii of the sprite sizes (an orb uses the smallest one at least as big as it is drawn). */
export const SPRITE_RADII = [4, 8, 16, 32, 64, 128] as const;

/** The sprite size bucket for an orb drawn at `r` device px. */
export function spriteBucket(r: number): number {
  for (let i = 0; i < SPRITE_RADII.length; i++) if (r <= SPRITE_RADII[i]) return i;
  return SPRITE_RADII.length - 1;
}

/* ------------------------------------------------------------------ labels */

export interface OrbGridLabels {
  /** The HUD line: "1089 bouncing orbs" (the count formatted by the page). */
  hud: (count: string) => string;
  /** The end banners: every orb at rest, or the clip over first. */
  settledTitle: string;
  settledSub: (count: string, seconds: string) => string;
  timeTitle: string;
  timeSub: (settled: string, count: string) => string;
  // --- orb-rhythm ---
  /** The IN PHASE banner (every cycle end of a rhythm field) and a rhythm clip ending between two of them. */
  phaseTitle?: string;
  phaseSub?: (count: string, seconds: string) => string;
  rhythmTimeSub?: (cycle: string) => string;
  // --- end orb-rhythm ---
}

export const DEFAULT_ORB_GRID_LABELS: OrbGridLabels = {
  hud: (count) => `${count} bouncing orbs`,
  settledTitle: "All settled.", // --- plate-redesign --- (sentence case and a full stop, as the messages' OrbGrid.canvasSettled)
  settledSub: (count, seconds) => `${count} orbs at rest after ${seconds}s`,
  timeTitle: "Time.",
  timeSub: (settled, count) => `${settled} of ${count} orbs at rest`,
  // --- orb-rhythm ---
  phaseTitle: "In phase.",
  phaseSub: (count, seconds) => `${count} orbs land together at ${seconds}s`,
  rhythmTimeSub: (cycle) => `in phase every ${cycle}s`,
};

/**
 * --- finales-in-clip --- (review fix) How long (ms) the IN PHASE card stays on the canvas after the orbs land together – drawn
 * only: the mode's own IN_PHASE_HOLD_MS (its finish reason, the data-og-in-phase attribute) is what it was.
 */
export const IN_PHASE_SHOW_MS = 4000;

// --- orb-countdown ---
/**
 * (Round three) The countdown to a rhythm field's first IN PHASE, under the count line: until then nothing on the canvas said
 * that every orb lands together at the cycle's end (26 s on the page's start look). A thin bar fills towards that moment with
 * the whole seconds left beside it (digits, no words), both in the IN PHASE lime over the last `COUNTDOWN_LIME_MS`. Drawn
 * with the HUD only, only for an IN PHASE inside the clip, and gone from the first IN PHASE on: the next one is a whole cycle
 * later, past the clip. Draw-only.
 */
/** The bar's width and height (of the square; the height at least `COUNTDOWN_BAR_MIN_PX`: about 3 px on a phone). */
export const COUNTDOWN_BAR_WIDTH = 0.3;
export const COUNTDOWN_BAR_HEIGHT = 0.008;
export const COUNTDOWN_BAR_MIN_PX = 3;
/** The last stretch before IN PHASE drawn in its lime (ms). */
export const COUNTDOWN_LIME_MS = 3000;

/**
 * (Review) How far past the clip's end (ms) a cycle's end may fall and still be reached: the run ends on the first fixed step
 * at or past `maxSec`, at most one 60 Hz step later.
 */
export const COUNTDOWN_END_SLACK_MS = 1000 / 60;

/**
 * Whether this run counts down at all: a rhythm field with the polyrhythm on plans an IN PHASE at the end of its cycle, and
 * (review) that moment falls inside the clip – a cycle longer than the clip (the Sleep preset's 60 s, a 3:2 metronome's 32 s
 * in a 30 s clip) ends on TIME! first, so no countdown promises it.
 */
export function orbCountdownPlanned(view: Pick<OrbGridView, "model" | "resolvePlanMs" | "cycleMs" | "settings">): boolean {
  if (view.model !== "rhythm" || !(view.resolvePlanMs > 0) || !(view.cycleMs > 0)) return false;
  const maxSec = view.settings.maxSec;
  return !(maxSec > 0) || view.cycleMs <= maxSec * 1000 + COUNTDOWN_END_SLACK_MS;
}

/**
 * Ms left at `timeMs` to the field's first IN PHASE, or −1 when no countdown is drawn: none planned (the decay model, the
 * polyrhythm off, a cycle past the clip's end), the moment reached, the run over.
 */
export function orbCountdownMs(view: Pick<OrbGridView, "model" | "resolvePlanMs" | "cycleMs" | "resolveAtMs" | "finished" | "settings">, timeMs: number): number {
  if (!orbCountdownPlanned(view) || view.resolveAtMs >= 0 || view.finished) return -1;
  const left = view.cycleMs - timeMs;
  return left > 0 ? left : -1;
}

/** The countdown row's bottom (screen space) under the count line's baseline `countY` in a font of `fs` px. */
export function orbCountdownBottom(countY: number, fs: number): number {
  return countY + 0.45 * fs + 0.9 * fs + 0.2 * fs;
}

/** The countdown's digits: the whole seconds left, rounded up ("26s" at the start of a 26 s cycle, "1s" in its last second). */
export function orbCountdownText(msLeft: number): string {
  return `${Math.max(1, Math.ceil(msLeft / 1000 - 1e-9))}s`;
}
// --- end orb-countdown ---

// --- plate-redesign --- the house look (lib/clipLook.ts): the orbs flat on the ramp by height, the floor in bone lines
/**
 * An orb's colour in the house look, by its palette's bucket: the ramp from vermilion (on the slab: bucket 0) through amber
 * to bone (the highest drop: the last bucket); the bands of the rings and rows palettes take the ramp in their order.
 */
export function orbHouseColor(bucket: number, buckets: number): string {
  return houseNoteColor(buckets > 1 ? Math.max(0, Math.min(1, bucket / (buckets - 1))) : 0);
}

/** The colours of a palette's buckets in the house look ("#rrggbb"): the ramp, or – the Ball Color palette – that one colour (vermilion when it is no hex). */
export function orbHouseColors(palette: OgPalette, ballColor: string): string[] {
  if (palette === "ball") return [/^#[0-9a-f]{6}$/i.test(ballColor) ? ballColor.toLowerCase() : CLIP.vermilion];
  const n = palette === "height" || palette === "rainbow-field" ? HEIGHT_BUCKETS : HUE_BUCKETS;
  return Array.from({ length: n }, (_, i) => orbHouseColor(i, n));
}

/** An orb's ground-coloured edge in the house look, a share of its drawn radius (it keeps neighbours of one colour apart); none under `ORB_HOUSE_EDGE_MIN` px. */
export const ORB_HOUSE_EDGE = 0.16;
export const ORB_HOUSE_EDGE_MIN = 3;
/** A flat orb against its radius in today's look (which adds a glow round it): a size up, so a field of them moves as much. */
export const ORB_HOUSE_SIZE = 1.08;
/** The run's start on the floor: the slab's or the plate's outline this many hairs heavier for a moment (houseFeed.ts `houseStart()`). */
export const ORB_HOUSE_START = 5;

/**
 * Whether a rhythm field's IN PHASE moment is on show at `timeMs` (from the cycle's end, for IN_PHASE_SHOW_MS): the card
 * under the top of the square in today's look, the head block's verdict in the house look (Canvas.tsx).
 */
export function orbInPhaseShown(view: Pick<OrbGridView, "model" | "lastResolveMs" | "finished">, timeMs: number): boolean {
  if (view.finished || view.model !== "rhythm") return false;
  const since = timeMs - view.lastResolveMs;
  return inPhaseBannerOn(view, timeMs) || (view.lastResolveMs > 0 && since >= 0 && since < IN_PHASE_SHOW_MS);
}
// --- end plate-redesign ---

/** The end banner for a finished view (--- orb-rhythm --- or a rhythm field's IN PHASE banner, at the latest cycle end). */
export function orbGridBanner(view: OrbGridView, labels: OrbGridLabels): { title: string; sub: string } {
  // --- orb-rhythm --- a rhythm field: IN PHASE at the latest cycle end, or – the clip ended between two – TIME! and the cycle
  if (view.model === "rhythm") {
    const D = DEFAULT_ORB_GRID_LABELS;
    if (view.finishReason === "time" || view.lastResolveMs <= 0) {
      const cycle = view.cycleMs / 1000;
      return { title: labels.timeTitle, sub: Number.isFinite(view.periodMs) && cycle > 0 ? (labels.rhythmTimeSub ?? D.rhythmTimeSub!)(cycle.toFixed(1)) : labels.hud(String(view.count)) };
    }
    return { title: labels.phaseTitle ?? D.phaseTitle!, sub: (labels.phaseSub ?? D.phaseSub!)(String(view.count), (view.lastResolveMs / 1000).toFixed(1)) };
  }
  // --- end orb-rhythm ---
  if (view.finishReason === "time") return { title: labels.timeTitle, sub: labels.timeSub(String(view.settled), String(view.count)) };
  return { title: labels.settledTitle, sub: labels.settledSub(String(view.count), (Math.max(0, view.settledAtMs) / 1000).toFixed(1)) };
}

/* ------------------------------------------------------------------ the end banner's look */

/**
 * The end banner (ALL SETTLED / TIME!) sits in the middle of the frame – right over the field, whose resting orbs the height
 * palette paints bright green – and it is the clip's end frame. So it gets a dark rounded backdrop behind both lines, the
 * title in the mode's lime and the subline in white, all drawn opaque (the canvas' screen-space overlays otherwise inherit the
 * world pass's 0.6): legible over any palette (tests/orbGrid.test.ts checks the contrast).
 */
export const ORB_BANNER_TITLE = "#a3e635";
export const ORB_BANNER_SUB = "#ffffff";
/** The backdrop's opacity (black). */
export const ORB_BANNER_BACKDROP_ALPHA = 0.6;
const ORB_BANNER_BACKDROP = `rgba(0, 0, 0, ${ORB_BANNER_BACKDROP_ALPHA})`;
/** The backdrop's padding around the two lines (sideways, above and below) and its corner radius, in title font sizes. */
export const ORB_BANNER_PAD_X = 0.45;
export const ORB_BANNER_PAD_Y = 0.22;
export const ORB_BANNER_RADIUS = 0.3;

/** A rectangle with round corners (world px). */
export interface OrbBannerBox {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

/** The banner block's height: the title (`fs`) and the subline (`sfs`) as every banner stacks them, plus the backdrop's padding. */
export function orbBannerHeight(fs: number, sfs: number): number {
  return fs + 1.2 * sfs + 2 * ORB_BANNER_PAD_Y * fs;
}

/** The backdrop of a banner block starting at `top`, centred on `cx`: as wide as its wider line plus the padding either side. */
export function orbBannerBox(cx: number, top: number, titleWidth: number, subWidth: number, fs: number, sfs: number, out: OrbBannerBox = { x: 0, y: 0, w: 0, h: 0, r: 0 }): OrbBannerBox {
  const w = Math.max(titleWidth, subWidth, 0) + 2 * ORB_BANNER_PAD_X * fs;
  out.x = cx - w / 2;
  out.y = top;
  out.w = w;
  out.h = orbBannerHeight(fs, sfs);
  out.r = Math.min(ORB_BANNER_RADIUS * fs, w / 2, out.h / 2);
  return out;
}

function roundedRectPath(ctx: CanvasRenderingContext2D, b: OrbBannerBox) {
  const { x, y, w, h, r } = b;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------------ the layer */

const TWO_PI = Math.PI * 2;
/** The slab's thickness and margin around the orbs, the blue floor's extent and spacing (field widths). */
const SLAB_THICKNESS = 0.05;
const SLAB_MARGIN = 0.035;
const FLOOR_EXTENT = 1.6;
const FLOOR_STEP = 0.1;
/** Grid lines a side the slab draws at most (a 500-column field draws every k-th line). */
const SLAB_LINES_MAX = 44;
/** Shadow sprites, one per opacity step (a shadow fades with its orb's height). */
const SHADOW_STEPS = 8;
/** --- orb-rhythm --- Shadows kept at their drawn sizes at once (each a few hundred bytes; a field uses a few dozen sizes). */
const SHADOW_CACHE_CAP = 1024;
/** --- orb-rhythm --- Where along the field the orbs whose drawn heights the canvas reports sit (data-og-sample). */
const SAMPLE_SHARES = [0, 0.37, 0.71, 1] as const;
/** Depth slices of the flat-disc level (orbs within a slice are drawn per colour). */
const DISC_SLICES = 16;

export class OrbGridLayer {
  private readonly cam: OrbCamera = { cosA: 1, sinA: 0, cosE: 1, sinE: 0, distance: CAMERA_DISTANCE, focal: 1, cx: 0, cy: 0 };
  private readonly pt: ProjectedPoint = { x: 0, y: 0, depth: 0, scale: 0 };
  // Per-orb buffers (grown on demand).
  private sx = new Float32Array(0);
  private sy = new Float32Array(0);
  private sr = new Float32Array(0);
  private depth = new Float32Array(0);
  private fx = new Float32Array(0);
  private fy = new Float32Array(0);
  private fs = new Float32Array(0);
  private bucket = new Uint8Array(0);
  private fixedBucket = new Uint8Array(0);
  private order = new Uint32Array(0);
  private bucketOf = new Uint32Array(0);
  private counts = new Uint32Array(0);
  private visible = new Uint8Array(0);
  // Sprites: [colour bucket × size bucket] for the current material / palette / colour.
  private sprites: (HTMLCanvasElement | undefined)[] = [];
  private spriteKey = "";
  private colors: [number, number, number][] = [];
  private discColors: string[] = [];
  private packed = new Uint32Array(0);
  private shadows: HTMLCanvasElement[] = [];
  private readonly shadowCache = new Map<number, HTMLCanvasElement>(); // --- orb-rhythm --- (the shadows at their drawn sizes)
  private generation = -1;
  private paletteSeen: OgPalette | "" = "";
  // Field extents (for the slab) and the points layer of the last level.
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private maxY = 0;
  private pointCanvas: HTMLCanvasElement | null = null;
  private pointImage: ImageData | null = null;
  private pointData: Uint32Array | null = null;
  private seenColors = new Uint8Array(HEIGHT_BUCKETS);
  /** The quality level of the last frame (data-og-quality). */
  quality: OrbQuality = 0;
  // --- orb-rhythm ---
  /** The sprite set, glint and size buckets `warm()` has painted every colour of (no colour's first sprite is painted mid-motion). */
  private warmKey = "";
  private warmGlint = false;
  private warmLo = 0;
  private warmHi = -1;
  /** The frame's heights (at its own simulation time) and landing squash (0–1) per orb. */
  private rh = new Float32Array(0);
  private sq = new Float32Array(0);
  /** The simulation time (ms) of the last frame drawn and the box its visual metronome covered (w = 0: none). */
  frameTimeMs = 0;
  readonly metroBox: MetroBox = { x: 0, y: 0, w: 0, h: 0 };
  private readonly beat: BeatState = { index: 0, inBar: 0, since: 0, progress: 0, pulse: 0 };
  /** The heights of a few orbs as last drawn (the smoke test's fluidity check samples them every frame): their indices and heights. */
  readonly sampleIdx: number[] = [];
  readonly sampleH: number[] = [];
  // --- end orb-rhythm ---
  /** The end banner's backdrop as drawn since the last `takeBanner()` (world px; w = 0: none) – the data-og-banner attribute. */
  private readonly banner: OrbBannerBox = { x: 0, y: 0, w: 0, h: 0, r: 0 };
  // --- plate-redesign --- the middle of the field's height in the house look (at unit focal length), and what it was measured for
  private reachGen = -1;
  private reachElevation = NaN;
  private reachTurn = Infinity;
  private reachMid = 0;
  // --- plate-redesign --- the house look's colours for the view's palette (flat discs, and the points level's packed words)
  houseBall?: string;
  private houseKey = "";
  private houseDisc: string[] = [];
  private housePacked = new Uint32Array(0);

  private houseColorsOf(view: OrbGridView): string[] {
    const s = view.settings;
    const ball = this.houseBall || s.ballColor;
    const key = `${s.palette}|${s.palette === "ball" ? ball : ""}`;
    if (key !== this.houseKey) {
      this.houseKey = key;
      this.houseDisc = orbHouseColors(s.palette, ball);
      this.housePacked = new Uint32Array(this.houseDisc.length);
      for (let i = 0; i < this.houseDisc.length; i++) {
        const c = hexRgb(this.houseDisc[i]);
        this.housePacked[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
      }
    }
    return this.houseDisc;
  }

  /**
   * The floor in the house look: the slab or the plate as a bone outline on the ground, the bare grid as hatch hairs, the ring
   * metronome flat. The slab stands on the frame's one ground: no second floor of lines under it, which the square's lower
   * edge would cut.
   */
  private drawHouseWorld(ctx: CanvasRenderingContext2D, view: OrbGridView, cam: OrbCamera, timeMs: number, h: HouseFrame) {
    const floor = view.settings.floor;
    const thin = Math.max(1, h.hair / 3);
    ctx.save();
    ctx.lineJoin = "round";
    if (floor === "grid") {
      const z = 0;
      ctx.strokeStyle = CLIP.hatch;
      ctx.lineWidth = thin;
      ctx.beginPath();
      for (let v = -FLOOR_EXTENT; v <= FLOOR_EXTENT + 1e-9; v += FLOOR_STEP) {
        this.line(ctx, cam, v, -FLOOR_EXTENT, v, FLOOR_EXTENT, z);
        this.line(ctx, cam, -FLOOR_EXTENT, v, FLOOR_EXTENT, v, z);
      }
      ctx.stroke();
    }
    if (floor === "slab") {
      const { minX, maxX, minY, maxY } = this;
      const T = SLAB_THICKNESS;
      const corners: readonly [number, number][] = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY],
      ];
      // the side faces, the farthest first, then the top: the ground's colour inside, a bone outline (the sides' in the waiting tone)
      const faces: [number, number][] = [];
      for (let k = 0; k < 4; k++) {
        const a = corners[k];
        const b = corners[(k + 1) % 4];
        faces.push([projectPoint(cam, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -T / 2, this.pt).depth, k]);
      }
      faces.sort((p, q) => q[0] - p[0]);
      // (the run's start: the slab is struck once, its outline ORB_HOUSE_START hairs heavier and its sides bone, settling)
      const edge = h.hair * (1 + ORB_HOUSE_START * h.struck);
      ctx.fillStyle = h.ground;
      ctx.strokeStyle = houseSettle(h.color, h.waiting, h.struck);
      ctx.lineWidth = Math.max(1, edge / 2);
      for (const [, k] of faces) {
        const a = corners[k];
        const b = corners[(k + 1) % 4];
        this.quad(ctx, cam, [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], -T], [a[0], a[1], -T]]);
        ctx.fill();
        ctx.stroke();
      }
      this.quad(ctx, cam, [
        [minX, minY, 0],
        [maxX, minY, 0],
        [maxX, maxY, 0],
        [minX, maxY, 0],
      ]);
      ctx.fill();
      // the cell grid under the orbs, then the top's outline over its ends
      const L = view.layout!;
      const linesX = Math.max(1, Math.round((maxX - minX) / L.spacing));
      const linesY = Math.max(1, Math.round((maxY - minY) / L.spacing));
      const strideX = Math.max(1, Math.ceil(linesX / SLAB_LINES_MAX));
      const strideY = Math.max(1, Math.ceil(linesY / SLAB_LINES_MAX));
      const stepX = (maxX - minX) / linesX;
      const stepY = (maxY - minY) / linesY;
      ctx.strokeStyle = CLIP.hatch;
      ctx.lineWidth = thin;
      ctx.beginPath();
      for (let k = strideX; k < linesX; k += strideX) this.line(ctx, cam, minX + k * stepX, minY, minX + k * stepX, maxY, 0);
      for (let k = strideY; k < linesY; k += strideY) this.line(ctx, cam, minX, minY + k * stepY, maxX, minY + k * stepY, 0);
      ctx.stroke();
      this.quad(ctx, cam, [
        [minX, minY, 0],
        [maxX, minY, 0],
        [maxX, maxY, 0],
        [minX, maxY, 0],
      ]);
      ctx.strokeStyle = h.color;
      ctx.lineWidth = edge;
      ctx.stroke();
    } else if (floor === "plate") {
      const r = (view.layout?.radius ?? 0.5) + SLAB_MARGIN;
      const edge = h.hair * (1 + ORB_HOUSE_START * h.struck); // (the run's start, as the slab's)
      ctx.fillStyle = h.ground;
      this.ring(ctx, cam, r, -0.04);
      ctx.fill();
      ctx.strokeStyle = houseSettle(h.color, h.waiting, h.struck);
      ctx.lineWidth = Math.max(1, edge / 2);
      ctx.stroke();
      this.ring(ctx, cam, r, 0);
      ctx.fill();
      ctx.strokeStyle = h.color;
      ctx.lineWidth = edge;
      ctx.stroke();
    }
    ctx.restore();
    if (view.model === "rhythm" && view.metroOn && view.settings.metro === "ring" && view.layout) {
      // the ring metronome: a hair in the waiting tone, at the beat's colour and heavier on every beat (no glow)
      const b = beatState(timeMs / 1000, view.beatMs / 1000, view.beats, this.beat);
      const r = view.layout.radius + 3 * SLAB_MARGIN;
      ctx.save();
      this.ring(ctx, cam, r, 0);
      ctx.strokeStyle = houseSettle(houseBeatColor(b.inBar, h.color), h.waiting, b.pulse);
      ctx.lineWidth = h.hair * (1 + b.pulse);
      ctx.stroke();
      ctx.restore();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      const p = this.pt;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TWO_PI;
        projectPoint(cam, r * Math.cos(a), r * Math.sin(a), 0, p);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      this.metroBox.x = minX;
      this.metroBox.y = minY;
      this.metroBox.w = maxX - minX;
      this.metroBox.h = maxY - minY;
    }
  }

  /**
   * The orbs in the house look, back to front: flat discs in the ramp's colours (no shadow, no gloss), each with a thin edge
   * in the ground's colour so neighbours of one colour stay apart; a landing squash flattens the disc on its spot. Past the
   * sprite levels: the flat discs by depth slice, then the points, in the same colours.
   */
  private drawHouseOrbs(ctx: CanvasRenderingContext2D, view: OrbGridView, width: number, height: number, scale: number, quality: OrbQuality, squash: Float32Array | null, h: HouseFrame) {
    const colors = this.houseColorsOf(view);
    const n = view.count;
    if (quality === 4) {
      this.drawPoints(ctx, view, width, height, scale, this.housePacked);
      return;
    }
    const buckets = Math.min(16384, Math.max(256, n));
    if (this.counts.length < buckets + 1) this.counts = new Uint32Array(buckets + 1);
    depthOrder(this.depth, n, this.order, this.counts, this.bucketOf, buckets);
    ctx.save();
    if (quality <= 2) {
      const { order, visible, sx, sy, sr, bucket } = this;
      const m = colors.length;
      ctx.strokeStyle = h.ground;
      for (let k = 0; k < n; k++) {
        const i = order[k];
        if (!visible[i]) continue;
        if (sr[i] < 0.15) continue;
        const r = ORB_HOUSE_SIZE * sr[i];
        const q = squash ? squash[i] : 0;
        ctx.fillStyle = colors[bucket[i] % m];
        ctx.beginPath();
        if (q > 0) ctx.ellipse(sx[i], sy[i] + r * SQUASH_AMOUNT * q, r * (1 + SQUASH_AMOUNT * q), r * (1 - SQUASH_AMOUNT * q), 0, 0, TWO_PI);
        else ctx.arc(sx[i], sy[i], r, 0, TWO_PI);
        ctx.fill();
        if (r >= ORB_HOUSE_EDGE_MIN) {
          ctx.lineWidth = Math.max(1, ORB_HOUSE_EDGE * r);
          ctx.stroke();
        }
      }
    } else this.drawDiscs(ctx, n, colors);
    ctx.restore();
  }
  // --- end plate-redesign ---

  /**
   * The end banner of a block starting at `top` (Canvas.tsx stacks it with the other HUD blocks; `orbBannerHeight()` tall):
   * the dark rounded backdrop, the lime title with its glow and the white subline, opaque whatever alpha the frame is at.
   */
  drawBanner(ctx: CanvasRenderingContext2D, title: string, sub: string, cx: number, top: number, fs: number, sfs: number, alpha = 1 /* --- orb-rhythm --- (the IN PHASE banner fades out) */) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.shadowBlur = 0;
    const titleFont = textFont(fs, 700); // --- plate-redesign --- (the shared type)
    const subFont = textFont(sfs);
    ctx.font = titleFont;
    const titleWidth = ctx.measureText(title).width;
    ctx.font = subFont;
    const subWidth = ctx.measureText(sub).width;
    const box = orbBannerBox(cx, top, titleWidth, subWidth, fs, sfs, this.banner);
    ctx.fillStyle = ORB_BANNER_BACKDROP;
    roundedRectPath(ctx, box);
    ctx.fill();
    const y = top + ORB_BANNER_PAD_Y * fs;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = titleFont;
    ctx.fillStyle = ORB_BANNER_TITLE;
    ctx.shadowColor = ORB_BANNER_TITLE;
    ctx.shadowBlur = 20;
    ctx.fillText(title, cx, y + 0.5 * fs);
    ctx.shadowBlur = 0;
    ctx.font = subFont;
    ctx.fillStyle = ORB_BANNER_SUB;
    ctx.fillText(sub, cx, y + fs + 0.6 * sfs);
    ctx.restore();
  }

  /** The banner's backdrop drawn since the last call (world px, w = 0 when none), cleared for the next frame. */
  takeBanner(out: OrbBannerBox): OrbBannerBox {
    out.x = this.banner.x;
    out.y = this.banner.y;
    out.w = this.banner.w;
    out.h = this.banner.h;
    out.r = this.banner.r;
    this.banner.w = 0;
    return out;
  }

  private ensure(n: number) {
    if (this.sx.length >= n) return;
    const m = Math.max(n, 16);
    this.sx = new Float32Array(m);
    this.sy = new Float32Array(m);
    this.sr = new Float32Array(m);
    this.depth = new Float32Array(m);
    this.fx = new Float32Array(m);
    this.fy = new Float32Array(m);
    this.fs = new Float32Array(m);
    this.bucket = new Uint8Array(m);
    this.fixedBucket = new Uint8Array(m);
    this.order = new Uint32Array(m);
    this.bucketOf = new Uint32Array(m);
    this.visible = new Uint8Array(m);
    this.rh = new Float32Array(m); // --- orb-rhythm ---
    this.sq = new Float32Array(m); // --- orb-rhythm ---
    this.generation = -1;
  }

  /** Re-reads the layout after an init: the field's extents and the static colour buckets. */
  private prepare(view: OrbGridView) {
    const L = view.layout!;
    this.ensure(L.count);
    if (this.generation === view.generation && this.paletteSeen === view.settings.palette) return;
    this.generation = view.generation;
    this.paletteSeen = view.settings.palette;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < L.count; i++) {
      const r = view.radius[i];
      if (L.x[i] - r < minX) minX = L.x[i] - r;
      if (L.x[i] + r > maxX) maxX = L.x[i] + r;
      if (L.y[i] - r < minY) minY = L.y[i] - r;
      if (L.y[i] + r > maxY) maxY = L.y[i] + r;
    }
    this.minX = minX - SLAB_MARGIN;
    this.maxX = maxX + SLAB_MARGIN;
    this.minY = minY - SLAB_MARGIN;
    this.maxY = maxY + SLAB_MARGIN;
    staticBuckets(view.settings.palette, L, this.fixedBucket);
    // --- orb-rhythm --- the orbs whose drawn heights the canvas reports every frame (data-og-sample): a corner, two inside, the far corner
    const last = Math.max(0, L.count - 1);
    this.sampleIdx.length = 0;
    for (const share of SAMPLE_SHARES) this.sampleIdx.push(Math.min(last, Math.round(share * last)));
    this.sampleH.length = this.sampleIdx.length;
  }

  /** The sprites for the view's material, palette and ball colour (rebuilt lazily when one of them changes). */
  private spriteSet(view: OrbGridView) {
    const s = view.settings;
    const key = `${s.material}|${s.palette}|${s.palette === "ball" ? s.ballColor : ""}`;
    if (key === this.spriteKey) return;
    this.spriteKey = key;
    this.sprites = [];
    this.colors = paletteColors(s.palette, s.ballColor);
    this.discColors = this.colors.map((c) => rgba(s.material === "metallic" ? mix(c, 200, 0.45) : c));
    this.packed = new Uint32Array(this.colors.length);
    // Little-endian RGBA in one 32-bit word (ImageData's byte order).
    for (let i = 0; i < this.colors.length; i++) {
      const c = s.material === "metallic" ? mix(this.colors[i], 220, 0.5) : this.colors[i];
      this.packed[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    }
  }

  private sprite(material: OgMaterial, bucket: number, size: number, glint = false): HTMLCanvasElement {
    // (--- orb-rhythm --- the full-quality sprites carry the gloss glint painted in: one drawImage an orb instead of two)
    const index = (bucket * SPRITE_RADII.length + size) * 2 + (glint ? 1 : 0);
    let sprite = this.sprites[index];
    if (!sprite) {
      const r = SPRITE_RADII[size];
      sprite = document.createElement("canvas");
      sprite.width = 2 * r;
      sprite.height = 2 * r;
      const g = sprite.getContext("2d");
      if (g) {
        paintOrbSprite(g, r, this.colors[bucket] ?? [255, 255, 255], material);
        if (glint) paintOrbGlint(g, r);
      }
      this.sprites[index] = sprite;
    }
    return sprite;
  }

  // --- orb-rhythm ---
  /**
   * Paints every colour's sprite for the size buckets `lo`–`hi` ahead. A rhythm field under the height palette walks through
   * every colour within a bounce, so painted lazily the first seconds would paint a few dozen sprites in the middle of the
   * motion (a hitch each); painted ahead they all land in the first frame, before the run starts – and a size bucket the
   * camera brings in later paints its colours at once. Nothing to do while the sizes stay inside the painted range.
   */
  private warm(material: OgMaterial, glint: boolean, lo: number, hi: number) {
    if (this.warmKey !== this.spriteKey || this.warmGlint !== glint) {
      this.warmKey = this.spriteKey;
      this.warmGlint = glint;
      this.warmLo = 0;
      this.warmHi = -1;
    }
    if (lo >= this.warmLo && hi <= this.warmHi) return;
    const from = this.warmHi < this.warmLo ? lo : Math.min(lo, this.warmLo);
    const to = this.warmHi < this.warmLo ? hi : Math.max(hi, this.warmHi);
    for (let size = from; size <= to; size++) {
      if (size >= this.warmLo && size <= this.warmHi) continue;
      for (let b = 0; b < this.colors.length; b++) this.sprite(material, b, size, glint);
    }
    this.warmLo = from;
    this.warmHi = to;
  }

  /**
   * A shadow at its drawn size in device px (`w` × `h`), resampled once from the opacity step's blob: drawn unscaled at a whole
   * device pixel it is the canvas' cheap blit (about half the cost of a scaled, sub-pixel draw – a shadow lies still on the
   * floor, so the whole pixel shows nothing). Cached by (step, width, height), at most `SHADOW_CACHE_CAP` at once.
   */
  private nativeShadow(step: number, w: number, h: number): HTMLCanvasElement {
    const key = (step * 2048 + w) * 2048 + h;
    let c = this.shadowCache.get(key);
    if (!c) {
      if (this.shadowCache.size >= SHADOW_CACHE_CAP) this.shadowCache.clear();
      c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      if (g) g.drawImage(this.shadowSprite(step), 0, 0, w, h);
      this.shadowCache.set(key, c);
    }
    return c;
  }
  // --- end orb-rhythm ---

  private shadowSprite(step: number): HTMLCanvasElement {
    if (this.shadows.length === 0) {
      for (let k = 0; k < SHADOW_STEPS; k++) {
        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 64;
        const g = c.getContext("2d");
        if (g) {
          const a = 0.6 * (1 - k / SHADOW_STEPS);
          const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          grad.addColorStop(0, `rgba(0, 0, 0, ${a.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(0, 0, 0, ${(0.55 * a).toFixed(3)})`);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          g.fillStyle = grad;
          g.fillRect(0, 0, 64, 64);
        }
        this.shadows.push(c);
      }
    }
    return this.shadows[Math.max(0, Math.min(SHADOW_STEPS - 1, step))];
  }

  /** The view's camera this frame (the fit follows the field, the elevation and the world; the angle the clock). */
  camera(view: OrbGridView, width: number, height: number, timeMs = view.timeMs /* --- orb-rhythm --- (the frame's own time: the orbit turns smoothly) */): OrbCamera {
    const L = view.layout;
    const s = view.settings;
    const top = view.maxDrop + 2 * view.baseRadius;
    const cam = orbCamera(s.elevation, cameraAngleDeg(s.rotation, s.orbit, timeMs / 1000), width, height, L ? L.radius + SLAB_MARGIN : 0.7, top, this.cam);
    if (L && houseFrame()) this.centreHouse(cam, view, height); // --- plate-redesign ---
    return cam;
  }

  /**
   * --- plate-redesign --- The house look: the field in the middle of the square, between the highest any orb ever comes and
   * the slab's near edge. (The fit above keeps a line of the old HUD's height over it, and holds a place at the far edge for
   * the highest hop, which is not there.) Measured on the field as it stands turned; where the camera orbits, on each orb's
   * distance from the middle, so the orbit leaves the field where it is.
   */
  private centreHouse(cam: OrbCamera, view: OrbGridView, height: number) {
    const L = view.layout!;
    const s = view.settings;
    const hop = view.model === "rhythm" ? view.apex : view.drop;
    const turn = s.orbit ? NaN : s.rotation;
    if (this.reachGen !== view.generation || this.reachElevation !== s.elevation || !Object.is(this.reachTurn, turn)) {
      this.reachGen = view.generation;
      this.reachElevation = s.elevation;
      this.reachTurn = turn;
      // (a point's height on the screen at unit focal length: `y` away from the camera, `z` over the slab)
      const at = (y: number, z: number) => (y * cam.sinE + z * cam.cosE) / Math.max(1e-6, y * cam.cosE - z * cam.sinE + cam.distance);
      let up = -Infinity;
      let down = Infinity;
      for (let i = 0; i < L.count; i++) {
        const far = Math.hypot(L.x[i], L.y[i]);
        const y = s.orbit ? far : L.x[i] * cam.sinA + L.y[i] * cam.cosA;
        up = Math.max(up, at(y, hop[i] + 2 * view.radius[i]));
        down = Math.min(down, at((s.orbit ? -far : y) * (far > 0 ? 1 + SLAB_MARGIN / far : 1), -SLAB_THICKNESS));
      }
      this.reachMid = L.count > 0 ? (up + down) / 2 : 0;
    }
    cam.cy = height / 2 + cam.focal * this.reachMid;
  }

  /** The floor under the orbs (the world pass): slab + grid over the blue floor, the round plate, the grid alone, or nothing. */
  drawWorld(ctx: CanvasRenderingContext2D, view: OrbGridView, width: number, height: number, timeMs = view.timeMs /* --- orb-rhythm --- */) {
    this.metroBox.w = 0; // --- orb-rhythm --- (a frame's metronome sets it again)
    if (!view.layout) return;
    this.prepare(view);
    const cam = this.camera(view, width, height, timeMs);
    const house = houseFrame(); // --- plate-redesign ---
    if (house) return this.drawHouseWorld(ctx, view, cam, timeMs, house);
    const floor = view.settings.floor;
    if (floor !== "none") {
      ctx.save();
      if (floor === "slab" || floor === "grid") this.drawFloorGrid(ctx, cam, floor === "slab" ? -SLAB_THICKNESS : 0);
      if (floor === "slab") this.drawSlab(ctx, cam, view);
      else if (floor === "plate") this.drawPlate(ctx, cam, view);
      ctx.restore();
    }
    // --- orb-rhythm --- the ring metronome: a ring on the floor around the field, pulsing on every beat
    if (view.model === "rhythm" && view.metroOn && view.settings.metro === "ring") this.drawMetronomeRing(ctx, cam, view, timeMs);
  }

  // --- orb-rhythm ---
  /** The ring metronome: on the floor around the field, brighter and wider on every beat (lime on the downbeat). */
  private drawMetronomeRing(ctx: CanvasRenderingContext2D, cam: OrbCamera, view: OrbGridView, timeMs: number) {
    const L = view.layout;
    if (!L) return;
    const b = beatState(timeMs / 1000, view.beatMs / 1000, view.beats, this.beat);
    const r = L.radius + 3 * SLAB_MARGIN;
    const p = this.pt;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    ctx.save();
    ctx.globalAlpha = 1;
    this.ring(ctx, cam, r, 0);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.stroke();
    ctx.globalAlpha = 0.25 + 0.75 * b.pulse;
    ctx.strokeStyle = b.inBar === 0 ? METRO_ACCENT : METRO_BEAT;
    ctx.lineWidth = 1.5 + 4.5 * b.pulse;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 12 * b.pulse;
    ctx.stroke();
    ctx.restore();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TWO_PI;
      projectPoint(cam, r * Math.cos(a), r * Math.sin(a), 0, p);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    this.metroBox.x = minX;
    this.metroBox.y = minY;
    this.metroBox.w = maxX - minX;
    this.metroBox.h = maxY - minY;
  }
  // --- end orb-rhythm ---

  private line(ctx: CanvasRenderingContext2D, cam: OrbCamera, x0: number, y0: number, x1: number, y1: number, z: number) {
    const p = this.pt;
    projectPoint(cam, x0, y0, z, p);
    if (p.scale <= 0) return;
    ctx.moveTo(p.x, p.y);
    projectPoint(cam, x1, y1, z, p);
    if (p.scale <= 0) return;
    ctx.lineTo(p.x, p.y);
  }

  private drawFloorGrid(ctx: CanvasRenderingContext2D, cam: OrbCamera, z: number) {
    const E = FLOOR_EXTENT;
    ctx.lineWidth = 1;
    // Two passes: the wide, faint lines, then the near half a little brighter (depth cue).
    ctx.strokeStyle = "rgba(70, 130, 255, 0.16)";
    ctx.beginPath();
    for (let v = -E; v <= E + 1e-9; v += FLOOR_STEP) {
      this.line(ctx, cam, v, -E, v, E, z);
      this.line(ctx, cam, -E, v, E, v, z);
    }
    ctx.stroke();
  }

  private quad(ctx: CanvasRenderingContext2D, cam: OrbCamera, pts: readonly (readonly [number, number, number])[]) {
    const p = this.pt;
    ctx.beginPath();
    for (let k = 0; k < pts.length; k++) {
      projectPoint(cam, pts[k][0], pts[k][1], pts[k][2], p);
      if (k === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  }

  private drawSlab(ctx: CanvasRenderingContext2D, cam: OrbCamera, view: OrbGridView) {
    const { minX, maxX, minY, maxY } = this;
    const T = SLAB_THICKNESS;
    // The side faces, farthest first (their middles' depth), then the top.
    const faces: [number, readonly (readonly [number, number, number])[]][] = [];
    const corners: readonly [number, number][] = [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ];
    for (let k = 0; k < 4; k++) {
      const a = corners[k];
      const b = corners[(k + 1) % 4];
      const mid = projectPoint(cam, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -T / 2, this.pt).depth;
      faces.push([mid, [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], -T], [a[0], a[1], -T]]]);
    }
    faces.sort((p, q) => q[0] - p[0]);
    for (const [, pts] of faces) {
      this.quad(ctx, cam, pts);
      ctx.fillStyle = "#0e1730";
      ctx.fill();
      ctx.strokeStyle = "rgba(110, 160, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    this.quad(ctx, cam, [
      [minX, minY, 0],
      [maxX, minY, 0],
      [maxX, maxY, 0],
      [minX, maxY, 0],
    ]);
    ctx.fillStyle = "#16244a";
    ctx.fill();
    ctx.strokeStyle = "rgba(140, 185, 255, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // The cell grid under the orbs: a line between every two rows and columns (every k-th one on a big field).
    const L = view.layout!;
    const s = L.spacing;
    const linesX = Math.max(1, Math.round((maxX - minX) / s));
    const linesY = Math.max(1, Math.round((maxY - minY) / s));
    const strideX = Math.max(1, Math.ceil(linesX / SLAB_LINES_MAX));
    const strideY = Math.max(1, Math.ceil(linesY / SLAB_LINES_MAX));
    ctx.strokeStyle = "rgba(120, 170, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const stepX = (maxX - minX) / linesX;
    const stepY = (maxY - minY) / linesY;
    for (let k = strideX; k < linesX; k += strideX) this.line(ctx, cam, minX + k * stepX, minY, minX + k * stepX, maxY, 0);
    for (let k = strideY; k < linesY; k += strideY) this.line(ctx, cam, minX, minY + k * stepY, maxX, minY + k * stepY, 0);
    ctx.stroke();
  }

  private ring(ctx: CanvasRenderingContext2D, cam: OrbCamera, r: number, z: number) {
    const p = this.pt;
    ctx.beginPath();
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * TWO_PI;
      projectPoint(cam, r * Math.cos(a), r * Math.sin(a), z, p);
      if (k === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  }

  private drawPlate(ctx: CanvasRenderingContext2D, cam: OrbCamera, view: OrbGridView) {
    const r = (view.layout?.radius ?? 0.5) + SLAB_MARGIN;
    // The rim (the plate's lower outline), then the top with a soft light in the middle.
    this.ring(ctx, cam, r, -0.04);
    ctx.fillStyle = "#08090d";
    ctx.fill();
    this.ring(ctx, cam, r, 0);
    const c = projectPoint(cam, 0, 0, 0, this.pt);
    const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * c.scale * 1.1);
    grad.addColorStop(0, "#22252f");
    grad.addColorStop(1, "#0f1016");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  /**
   * The shadows and the orbs, back to front, at the count's quality level (the ball pass); `share`: the arenas drawn into the
   * same frame (split screen), whose orbs together pick the level.
   */
  drawOrbs(ctx: CanvasRenderingContext2D, view: OrbGridView, width: number, height: number, scale: number, share = 1, timeMs = view.timeMs /* --- orb-rhythm --- the frame's own simulation time */) {
    const L = view.layout;
    if (!L || view.count === 0) return;
    this.prepare(view);
    this.spriteSet(view);
    const cam = this.camera(view, width, height, timeMs);
    const n = view.count;
    const quality = orbQuality(n * Math.max(1, Math.round(share)));
    this.quality = quality;
    const s = view.settings;
    const sx = this.sx;
    const sy = this.sy;
    const sr = this.sr;
    const depth = this.depth;
    const fx = this.fx;
    const fy = this.fy;
    const fs = this.fs;
    const bucket = this.bucket;
    const visible = this.visible;
    const x = L.x;
    const y = L.y;
    const radius = view.radius;
    // --- orb-rhythm --- the heights at the frame's own time (analytic between the engine's steps: no 60 Hz stepping, no
    // repeated or skipped states), and a rhythm field's landing squash
    this.frameTimeMs = timeMs;
    const height_ = sampleOrbHeights(view, timeMs / 1000, this.rh);
    const squash = view.model === "rhythm" && s.squash ? this.squashAt(view, timeMs / 1000) : null;
    for (let j = 0; j < this.sampleIdx.length; j++) this.sampleH[j] = height_[this.sampleIdx[j]] ?? 0;
    // --- end orb-rhythm ---
    const heightPalette = s.palette === "height";
    const top = view.maxDrop > 0 ? view.maxDrop : 1;
    const hb = HEIGHT_BUCKETS - 1;
    const { cosA, sinA, cosE, sinE, distance, focal, cx, cy } = cam;
    let minR = Infinity; // --- orb-rhythm --- (the drawn radii's range: the sprite sizes to paint ahead)
    let maxR = 0; // --- orb-rhythm ---
    for (let i = 0; i < n; i++) {
      const xr = x[i] * cosA - y[i] * sinA;
      const yr = x[i] * sinA + y[i] * cosA;
      const r = radius[i];
      const h = height_[i];
      const z = h + r;
      const d = yr * cosE - z * sinE + distance;
      if (d <= 1e-3 || r <= 0) {
        visible[i] = 0;
        depth[i] = 0;
        continue;
      }
      visible[i] = 1;
      const inv = focal / d;
      sx[i] = cx + xr * inv;
      sy[i] = cy - (yr * sinE + z * cosE) * inv;
      sr[i] = r * inv;
      if (sr[i] < minR) minR = sr[i]; // --- orb-rhythm ---
      if (sr[i] > maxR) maxR = sr[i]; // --- orb-rhythm ---
      depth[i] = d;
      // The floor spot (the shadow).
      const fd = yr * cosE + distance;
      const finv = focal / fd;
      fx[i] = cx + xr * finv;
      fy[i] = cy - yr * sinE * finv;
      fs[i] = r * finv;
      bucket[i] = heightPalette ? Math.round(Math.min(1, h / top) * hb) : this.fixedBucket[i];
    }
    const house = houseFrame(); // --- plate-redesign ---
    if (house) return this.drawHouseOrbs(ctx, view, width, height, scale, quality, squash, house);
    if (quality === 4) {
      this.drawPoints(ctx, view, width, height, scale);
      return;
    }
    // Back to front.
    const buckets = Math.min(16384, Math.max(256, n));
    if (this.counts.length < buckets + 1) this.counts = new Uint32Array(buckets + 1);
    depthOrder(depth, n, this.order, this.counts, this.bucketOf, buckets);
    const order = this.order;
    ctx.save();
    if (quality <= 1) {
      // The shadows lie on the floor under every orb: all of them first (--- orb-rhythm --- each at its drawn size, on a whole
      // device pixel: the cheap blit – the orbs themselves keep their sub-pixel positions; under the turning camera of the
      // auto-orbit the floor moves, and its shadows keep their sub-pixel places).
      const flat = Math.max(0.15, sinE);
      const k = scale > 0 ? scale : 1;
      const snap = !s.orbit; // --- orb-rhythm ---
      for (let i = 0; i < n; i++) {
        if (!visible[i]) continue;
        const hn = Math.min(1, height_[i] / top);
        const w = 2.4 * fs[i] * (1 - 0.45 * hn);
        const hh = w * flat;
        const step = Math.floor(hn * (SHADOW_STEPS - 1) + 0.5);
        if (!snap) {
          ctx.drawImage(this.shadowSprite(step), fx[i] - w / 2, fy[i] - hh / 2, w, hh);
          continue;
        }
        const W = Math.max(1, Math.min(2047, Math.round(w * k)));
        const Hh = Math.max(1, Math.min(2047, Math.round(hh * k)));
        ctx.drawImage(this.nativeShadow(step, W, Hh), Math.round((fx[i] - w / 2) * k) / k, Math.round((fy[i] - hh / 2) * k) / k, W / k, Hh / k);
      }
    }
    if (quality <= 2) {
      const material = s.material;
      // (--- orb-rhythm --- the gloss glint is painted into the full-quality sprites: one draw an orb, not two)
      const glint = quality === 0 && material !== "matte";
      if (maxR >= minR) this.warm(material, glint, spriteBucket(Math.max(0.15, minR) * scale), spriteBucket(maxR * scale)); // --- orb-rhythm ---
      for (let k = 0; k < n; k++) {
        const i = order[k];
        if (!visible[i]) continue;
        const r = sr[i];
        if (r < 0.15) continue;
        const sprite = this.sprite(material, bucket[i], spriteBucket(r * scale), glint);
        const q = squash ? squash[i] : 0;
        if (q > 0) {
          // --- orb-rhythm --- the landing squash: flatter and wider, standing on its spot
          const w = 2 * r * (1 + SQUASH_AMOUNT * q);
          const hh = 2 * r * (1 - SQUASH_AMOUNT * q);
          ctx.drawImage(sprite, sx[i] - w / 2, sy[i] + r - hh, w, hh);
        } else ctx.drawImage(sprite, sx[i] - r, sy[i] - r, 2 * r, 2 * r);
      }
    } else this.drawDiscs(ctx, n);
    ctx.restore();
  }

  // --- orb-rhythm ---
  /** A rhythm field's landing squash at `timeSec` (0–1 per orb: 1 at the landing, easing out over `SQUASH_SEC`), into the layer's buffer. */
  private squashAt(view: OrbGridView, timeSec: number): Float32Array {
    const out = this.sq;
    const f = view.freq;
    const p = view.phase;
    const n = Math.min(view.count, out.length, f.length);
    for (let i = 0; i < n; i++) {
      const fi = f[i];
      const x = timeSec * fi - p[i];
      const since = fi > 0 ? (x - Math.floor(x)) / fi : Infinity;
      if (since < SQUASH_SEC && timeSec * fi >= p[i]) {
        const k = 1 - since / SQUASH_SEC;
        out[i] = k * k;
      } else out[i] = 0;
    }
    return out;
  }
  // --- end orb-rhythm ---

  /** Flat discs: per depth slice, one path per colour (the order holds between slices, not inside one). */
  private drawDiscs(ctx: CanvasRenderingContext2D, n: number, palette: readonly string[] = this.discColors /* --- plate-redesign --- (the house look's colours) */) {
    const order = this.order;
    const colors = palette.length;
    if (this.seenColors.length < colors) this.seenColors = new Uint8Array(colors);
    const seen = this.seenColors;
    for (let slice = 0; slice < DISC_SLICES; slice++) {
      const from = Math.floor((slice * n) / DISC_SLICES);
      const to = Math.floor(((slice + 1) * n) / DISC_SLICES);
      seen.fill(0, 0, colors);
      for (let k = from; k < to; k++) seen[this.bucket[order[k]] % colors] = 1;
      for (let c = 0; c < colors; c++) {
        if (!seen[c]) continue;
        ctx.fillStyle = palette[c];
        ctx.beginPath();
        for (let k = from; k < to; k++) {
          const i = order[k];
          if (!this.visible[i] || this.bucket[i] % colors !== c) continue;
          const r = Math.max(0.5, this.sr[i]);
          ctx.moveTo(this.sx[i] + r, this.sy[i]);
          ctx.arc(this.sx[i], this.sy[i], r, 0, TWO_PI);
        }
        ctx.fill();
      }
    }
  }

  /** Points in one image (past the disc level): a device pixel (or a few) per orb, its colour. */
  private drawPoints(ctx: CanvasRenderingContext2D, view: OrbGridView, width: number, height: number, scale: number, packed: Uint32Array = this.packed /* --- plate-redesign --- (the house look's colours) */) {
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (!this.pointCanvas || this.pointCanvas.width !== w || this.pointCanvas.height !== h) {
      this.pointCanvas = document.createElement("canvas");
      this.pointCanvas.width = w;
      this.pointCanvas.height = h;
      this.pointImage = null;
    }
    const pc = this.pointCanvas.getContext("2d");
    if (!pc) return;
    if (!this.pointImage) {
      this.pointImage = pc.createImageData(w, h);
      this.pointData = new Uint32Array(this.pointImage.data.buffer);
    }
    const data = this.pointData!;
    data.fill(0);
    const colors = packed.length;
    const n = view.count;
    for (let i = 0; i < n; i++) {
      if (!this.visible[i]) continue;
      const px = Math.round(this.sx[i] * scale);
      const py = Math.round(this.sy[i] * scale);
      const size = this.sr[i] * scale >= 1.5 ? 2 : 1;
      const color = packed[this.bucket[i] % colors];
      for (let dy = 0; dy < size; dy++) {
        const yy = py + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = 0; dx < size; dx++) {
          const xx = px + dx;
          if (xx >= 0 && xx < w) data[yy * w + xx] = color;
        }
      }
    }
    pc.putImageData(this.pointImage, 0, 0);
    ctx.drawImage(this.pointCanvas, 0, 0, width, height);
  }

  /**
   * The "1089 bouncing orbs" line at the top of the square the recorder crops to (screen space, part of the recording): on the
   * left, or on the right while the teams scoreboard holds the left corner – and under it, on the same side, the countdown to
   * a rhythm field's first IN PHASE (--- orb-countdown ---). Returns their bottom (0 when they are off) – where the top captions
   * start.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: OrbGridView, labels: OrbGridLabels, width: number, height: number, inset = 0, right = false, timeMs = view.timeMs /* --- orb-rhythm --- */): number {
    // --- orb-rhythm --- the visual metronome (the bar at the top, the dot strip at the bottom) and the IN PHASE banner of a
    // rhythm field's cycle end (it fades out after IN_PHASE_HOLD_MS; the end of a run shows its banner in the middle instead)
    const metroBottom = this.drawRhythmOverlay(ctx, view, labels, width, height, inset, timeMs);
    // --- end orb-rhythm ---
    if (houseFrame()) return metroBottom; // --- plate-redesign --- (the count line and the countdown are the head block's counter: Canvas.tsx)
    if (!view.layout || !view.settings.hud) return metroBottom;
    const side = Math.min(width, height);
    const left = width / 2 - side / 2;
    const top = height / 2 - side / 2 + inset;
    const fs = Math.max(11, 0.034 * side);
    const yy = top + 0.03 * side + fs;
    ctx.save();
    ctx.globalAlpha = 1; // (the screen-space overlays inherit the world pass's 0.6)
    ctx.font = textFont(Number(fs.toFixed(1)), 600); // --- plate-redesign --- (the shared type)
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = right ? "right" : "left";
    ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = 6;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.fillText(labels.hud(String(view.count)), right ? left + side - 0.045 * side : left + 0.045 * side, yy);
    ctx.restore();
    // --- orb-countdown --- the bar and the seconds left to the first IN PHASE, under the count line; (review) a run that
    // counts down keeps the row's bottom from start to end, so the top captions never jump up at the IN PHASE moment
    if (orbCountdownPlanned(view)) {
      const msLeft = orbCountdownMs(view, timeMs);
      if (msLeft > 0) this.drawCountdown(ctx, msLeft / view.cycleMs, orbCountdownText(msLeft), msLeft <= COUNTDOWN_LIME_MS, left, side, yy + 0.45 * fs, fs, right);
      return Math.max(orbCountdownBottom(yy, fs), metroBottom);
    }
    // --- end orb-countdown ---
    return Math.max(yy + 0.35 * fs, metroBottom);
  }

  // --- orb-countdown ---
  /**
   * The countdown row starting at `rowTop` (screen space): the bar – a dim track filling from its left end as the cycle runs
   * (`share` of it still to go) – with the digits after it, or before it on the right side; white, the lime once `lime`.
   * Its bottom is `orbCountdownBottom()`.
   */
  private drawCountdown(ctx: CanvasRenderingContext2D, share: number, text: string, lime: boolean, left: number, side: number, rowTop: number, fs: number, right: boolean) {
    const dfs = 0.9 * fs;
    const mid = rowTop + 0.5 * dfs;
    const w = COUNTDOWN_BAR_WIDTH * side;
    const h = Math.max(COUNTDOWN_BAR_MIN_PX, COUNTDOWN_BAR_HEIGHT * side);
    const x0 = right ? left + side - 0.045 * side - w : left + 0.045 * side;
    const color = lime ? ORB_BANNER_TITLE : "rgba(255, 255, 255, 0.92)";
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = 6;
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.fillRect(x0, mid - h / 2, w, h);
    const done = w * Math.max(0, Math.min(1, 1 - share));
    ctx.fillStyle = color;
    if (done > 0) ctx.fillRect(x0, mid - h / 2, done, h);
    ctx.font = textFont(Number(dfs.toFixed(1)), 600); // --- plate-redesign --- (the shared type)
    ctx.textBaseline = "middle";
    ctx.textAlign = right ? "right" : "left";
    ctx.fillText(text, right ? x0 - 0.4 * dfs : x0 + w + 0.4 * dfs, mid);
    ctx.restore();
  }
  // --- end orb-countdown ---

  // --- orb-rhythm ---
  /**
   * A rhythm field's screen-space extras: the bar or dot metronome (the ring is on the floor, `drawWorld()`) and the transient
   * IN PHASE banner under the top of the square – lime title, white subline on the dark backdrop (`drawBanner()`), fading out
   * over its last 400 ms. Returns the bottom of what sits at the top of the square (the bar), 0 without one.
   */
  private drawRhythmOverlay(ctx: CanvasRenderingContext2D, view: OrbGridView, labels: OrbGridLabels, width: number, height: number, inset: number, timeMs: number): number {
    if (!view.layout || view.model !== "rhythm") return 0;
    const side = Math.min(width, height);
    const left = width / 2 - side / 2;
    const top = height / 2 - side / 2 + inset;
    const cx = width / 2;
    let bottom = 0;
    const metro = view.settings.metro;
    if (view.metroOn && (metro === "bar" || metro === "dot")) {
      const b = beatState(timeMs / 1000, view.beatMs / 1000, view.beats, this.beat);
      if (metro === "bar") {
        drawMetronomeBar(ctx, cx, top, side, timeMs / 1000, view.beatMs / 1000, view.beats, b, this.metroBox);
        bottom = this.metroBox.y + this.metroBox.h;
      } else drawMetronomeDots(ctx, left, height / 2 + side / 2, side, view.beats, b, this.metroBox);
    }
    // (--- finales-in-clip --- review fix: the card stays IN_PHASE_SHOW_MS – the page's 26 s cycle to the 30 s clip's end – and its
    // line is 0.036 of the square, 39 px at 1080: at 0.4 of the title it was 26 px, about 5 css px tall on a phone)
    const since = timeMs - view.lastResolveMs;
    if (houseFrame()) return bottom; // --- plate-redesign --- (IN PHASE is the head block's verdict there: Canvas.tsx, `orbInPhaseShown()`)
    if (!view.finished && (inPhaseBannerOn(view, timeMs) || (view.model === "rhythm" && view.lastResolveMs > 0 && since >= 0 && since < IN_PHASE_SHOW_MS))) {
      const hold = Math.max(IN_PHASE_HOLD_MS, IN_PHASE_SHOW_MS);
      const alpha = since > hold - 400 ? Math.max(0, (hold - since) / 400) : 1;
      const fs = Math.max(18, 0.07 * side);
      const banner = orbGridBanner(view, labels);
      let sfs = Math.max(13, 0.036 * side);
      ctx.font = textFont(sfs); // --- plate-redesign --- (the shared type)
      const subWidth = ctx.measureText(banner.sub).width;
      if (subWidth > 0.86 * side) sfs *= (0.86 * side) / subWidth; // (a long line in a language stays inside the square)
      this.drawBanner(ctx, banner.title, banner.sub, cx, Math.max(top + 0.12 * side, bottom + 0.02 * side), fs, sfs, alpha);
    }
    return bottom;
  }
  // --- end orb-rhythm ---
}

/* ------------------------------------------------------------------ data attributes */

// --- orb-rhythm ---
/**
 * The rhythm model's data-og-* attributes: the model, the cycle and how often the field is in phase (ms; "never"), the groups
 * and tempos, the metronome (tempo, beats a bar, beats so far, clicks played, the style and the box it covers this frame),
 * the melody's notes, and – for the fluidity check – the frame count, the frame's rAF timestamp and simulation time and the
 * drawn heights of four orbs.
 */
export const ORB_RHYTHM_DATA_KEYS = ["ogModel", "ogCycle", "ogPeriod", "ogGroups", "ogTempos", "ogBpm", "ogBeats", "ogBeat", "ogClicks", "ogMetro", "ogMetroBox", "ogMelodyNotes", "ogInPhase", "ogFrame", "ogFrameTs", "ogFrameT", "ogSample"];
// --- end orb-rhythm ---

/** The data-og-* attributes the canvas mirrors for tools and the smoke test. */
export const ORB_GRID_DATA_KEYS = ["ogOrbs", "ogRequested", "ogFull", "ogArrangement", "ogReleased", "ogReleasedRings", "ogBounces", "ogLanded", "ogSettled", "ogMoving", "ogResolve", "ogResolveAt", "ogResolves", "ogResolvePlan", "ogTuned", "ogQuality", "ogSound", "ogVoices", "ogNotes", "ogPitches", "ogFinished", "ogFinishedMs", "ogFinish", "ogTime", "ogHud", "ogTempo", "ogBanner", ...ORB_RHYTHM_DATA_KEYS /* --- orb-rhythm --- */];

/** Writes the data-og-* attributes (the pitch list only when it changed; the end banner's backdrop – "x,y,w,h" in world px – while it is drawn). */
export class OrbGridDataset {
  private pitches: number[] | null = null;
  private pitchText = "";
  private readonly banner: OrbBannerBox = { x: 0, y: 0, w: 0, h: 0, r: 0 };

  // --- orb-rhythm --- frames drawn (the smoke test tells a new frame from the same one read twice)
  private frames = 0;

  write(view: OrbGridView, layer: OrbGridLayer, set: (key: string, value: string) => void, frameTs = NaN /* --- orb-rhythm --- the frame's rAF timestamp */) {
    if (view.lastPitches !== this.pitches) {
      this.pitches = view.lastPitches;
      this.pitchText = view.lastPitches.map((f) => f.toFixed(1)).join(",");
    }
    set("ogOrbs", String(view.count));
    set("ogRequested", String(view.requested));
    set("ogFull", view.full ? "1" : "0");
    set("ogArrangement", view.layout?.arrangement ?? "");
    set("ogReleased", String(view.released));
    set("ogReleasedRings", String(view.releasedRings));
    set("ogBounces", String(view.bounces));
    set("ogLanded", String(view.landedStep));
    set("ogSettled", String(view.settled));
    set("ogMoving", String(view.moving));
    set("ogResolve", view.resolve.toFixed(2));
    set("ogResolveAt", String(Math.round(view.resolveAtMs)));
    set("ogResolves", String(view.resolves));
    set("ogResolvePlan", String(Math.round(view.resolvePlanMs)));
    set("ogTuned", String(view.tuned));
    set("ogQuality", String(layer.quality));
    set("ogSound", view.settings.sound);
    set("ogVoices", String(view.voices));
    set("ogNotes", String(view.notes));
    set("ogPitches", this.pitchText);
    set("ogFinished", view.finished ? "1" : "0");
    set("ogFinishedMs", String(Math.round(view.finishedMs)));
    set("ogFinish", view.finishReason);
    set("ogTime", String(Math.round(view.timeMs)));
    set("ogHud", view.settings.hud ? "1" : "0");
    set("ogTempo", view.tempo.toFixed(4));
    const b = layer.takeBanner(this.banner);
    set("ogBanner", b.w > 0 ? `${b.x.toFixed(1)},${b.y.toFixed(1)},${b.w.toFixed(1)},${b.h.toFixed(1)}` : "");
    // --- orb-rhythm ---
    const rhythm = view.model === "rhythm";
    set("ogModel", view.model);
    set("ogCycle", rhythm ? String(Math.round(view.cycleMs)) : "");
    set("ogPeriod", rhythm ? (Number.isFinite(view.periodMs) ? String(Math.round(view.periodMs)) : "never") : "");
    set("ogGroups", rhythm ? String(view.groups) : "");
    set("ogTempos", rhythm ? String(view.tempos) : "");
    set("ogBpm", rhythm && view.metroOn ? String(Math.round(view.bpm * 100) / 100) : "");
    set("ogBeats", rhythm ? String(view.beats) : "");
    set("ogBeat", rhythm ? String(view.beatsSoFar) : "");
    set("ogClicks", rhythm ? String(view.clicks) : "");
    set("ogMetro", rhythm && view.metroOn ? view.settings.metro : "off");
    const m = layer.metroBox;
    set("ogMetroBox", m.w > 0 ? `${m.x.toFixed(1)},${m.y.toFixed(1)},${m.w.toFixed(1)},${m.h.toFixed(1)}` : "");
    set("ogMelodyNotes", String(view.melodyNotes));
    set("ogInPhase", inPhaseBannerOn(view, layer.frameTimeMs) || (view.finished && view.finishReason === "phase") ? "1" : "0");
    this.frames++;
    set("ogFrame", String(this.frames));
    set("ogFrameTs", Number.isFinite(frameTs) ? frameTs.toFixed(3) : "");
    set("ogFrameT", layer.frameTimeMs.toFixed(3));
    let sample = "";
    for (let j = 0; j < layer.sampleH.length; j++) sample += (j > 0 ? "," : "") + layer.sampleH[j].toFixed(6);
    set("ogSample", sample);
    // --- end orb-rhythm ---
  }
}
