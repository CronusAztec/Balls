import { TRAIL_CAPACITY, finaleStartSec, type DoublePendulumView } from "@/lib/physics/modes/doublePendulum";
import { drawChaosFan } from "./chaosFanRenderer"; // --- chaos-fan ---
import { drawHouseDisc, drawHouseTaper, drawHouseWiden, houseNoteColor, housePlayed, houseSettle, houseStruck, houseSwell } from "./houseEvents"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/**
 * Canvas drawing of the Double Pendulum mode (lib/physics/modes/doublePendulum.ts): the harp strings (vertical or radial,
 * rainbow by pitch or in the wall colour, each vibrating after a pluck with a decaying sine displacement), the long
 * rainbow trails of the last bobs (traced from the mode's sample buffer in bands of one hue and one opacity, fading out
 * completely at the end of the trail), the rods, pivots and bobs, the flashes of the sparring hits and the screen flash
 * of a hard hit. Everything is timed by the simulation clock (`view.timeSec`), so it freezes with a pause and replays
 * exactly in a recording; the colour strings are cached, so a frame allocates nothing once warm. Called from Canvas.tsx
 * inside the camera transform (strings, trails, bodies) and outside it (the screen flash).
 */

export interface DoublePendulumRenderOptions {
  /** The canvas' wall colour function (used for the strings when the rainbow walls are off). */
  wallColor: (index: number, alpha?: number) => string;
  /** Rainbow walls on: every string gets the hue of its pitch. */
  rainbow: boolean;
  wallThickness: number;
  showGlow: boolean;
  /** The Visual section's trail switch and thickness. */
  showTrails: boolean;
  trailThickness: number;
}

const TWO_PI = Math.PI * 2;
/** How long a bob stays brightened after it plucked a string (simulation seconds). */
export const BOB_FLASH_SEC = 0.2;
/** How long the flash of a sparring hit lasts at the contact (simulation seconds). */
export const HIT_FLASH_SEC = 0.35;
/** How long the screen flash of a hard hit lasts (simulation seconds), and the strength from which it shows. */
export const SCREEN_FLASH_SEC = 0.25;
export const SCREEN_FLASH_MIN_STRENGTH = 0.6;
// --- dp-time-flash --- (round two, B9b)
/*
 * TIME! lands as a moment (draw only): as the finale starts – the rig stops under the banner and the closing chord – a white
 * burst lights the frame from its middle and a ring leaves each pendulum's last bob, on the simulation clock (`finaleStartSec()` of the clip), so the fast
 * export draws what the page draws. Nothing changes before the finale or in an endless run.
 */
/** How long (simulation s) the finale's flash and its rings last, and the flash's strength at the finale's first frame. */
export const FINALE_FLASH_SEC = 0.6;
export const FINALE_FLASH_ALPHA = 0.55;
export const FINALE_RING_SEC = 0.9;

/** Seconds into the finale (−1 while it is not on). */
export function dpFinaleAge(view: Pick<DoublePendulumView, "finale" | "timeSec" | "settings">): number {
  if (!view.finale) return -1;
  return Math.max(0, view.timeSec - finaleStartSec(view.settings.clipSeconds));
}

/** The finale flash's alpha `age` s into the finale: FINALE_FLASH_ALPHA at once, easing out to 0 by FINALE_FLASH_SEC (0 outside it). */
export function finaleFlashAlpha(age: number): number {
  if (!(age >= 0) || age >= FINALE_FLASH_SEC) return 0;
  const k = 1 - age / FINALE_FLASH_SEC;
  return FINALE_FLASH_ALPHA * k * k;
}
// --- end dp-time-flash ---

/** Opacity of the trail where it leaves its bob. */
export const TRAIL_ALPHA = 0.9;
/** Bands (strokes of one hue and opacity) per trail: fewer for more pendulums, so the whole rig stays within budget. */
export function trailBands(pendulums: number): number {
  return pendulums <= 1 ? 72 : pendulums === 2 ? 56 : 40;
}

/** Hue (degrees) of a pendulum's rainbow at simulation time `t`: a full turn over the trail length (at least 2 s). */
export function trailHue(baseHue: number, t: number, trailSeconds: number): number {
  const h = baseHue + (360 * t) / Math.max(2, trailSeconds);
  return ((h % 360) + 360) % 360;
}

/** Opacity and width factor of trail samples `age` seconds old on a trail of `trailSeconds`: full at the bob, zero at the end. */
export function trailFade(age: number, trailSeconds: number): number {
  if (!(trailSeconds > 0)) return 0;
  const f = 1 - Math.max(0, age) / trailSeconds;
  return f > 0 ? f : 0;
}

/**
 * Displacement (as a fraction of the maximum) of a string `age` seconds after a pluck of strength `amp`: a sine of
 * the string's visual frequency under an exponential decay – lower strings ring slower and longer. 0 before the
 * first pluck and once it has died away.
 */
export function stringDisplacement(age: number, amp: number, rank: number): number {
  if (!(age >= 0) || !(amp > 0)) return 0;
  const tau = 0.35 + 0.45 * (1 - rank);
  const env = amp * Math.exp(-age / tau);
  if (env < 0.01) return 0;
  const freq = 7 + 9 * rank;
  return env * Math.sin(TWO_PI * freq * age);
}

/** The envelope of that vibration (for the glow): amp · e^(−age / τ). */
export function stringEnvelope(age: number, amp: number, rank: number): number {
  if (!(age >= 0) || !(amp > 0)) return 0;
  const env = amp * Math.exp(-age / (0.35 + 0.45 * (1 - rank)));
  return env < 0.01 ? 0 : env;
}

const HUES: string[] = [];
const LIGHT_HUES: string[] = [];
/** `hsl(h, 100%, 62%)` for a whole-degree hue, cached. */
function hueColor(h: number): string {
  const i = ((Math.round(h) % 360) + 360) % 360;
  return (HUES[i] ??= `hsl(${i}, 100%, 62%)`);
}
/** A lighter tint of that hue for the inner bobs and a flash. */
function lightHueColor(h: number): string {
  const i = ((Math.round(h) % 360) + 360) % 360;
  return (LIGHT_HUES[i] ??= `hsl(${i}, 100%, 84%)`);
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TWO_PI);
  ctx.fill();
}

// --- plate-redesign --- the house look (lib/clipLook.ts): bone strings, the bobs on the ramp, one flat trail a pendulum
/** How long a bob stays swollen after it plucked a string in the house look (ms), and by how much. */
export const DP_HOUSE_PLUCK_MS = 280;
export const DP_HOUSE_SWELL = 0.4;
/** The rods' weight, a share of the look's line weight: the heaviest line of the picture, over any ringing string. */
export const DP_HOUSE_ROD = 1;
/** How much heavier than a waiting string a string is at the top of its ring (the pluck read as line weight, no light). */
export const DP_HOUSE_RING = 0.8;
/** The run's start on the harp: every string this much of a ringing one for a moment (houseFeed.ts `houseStart()`). */
export const DP_HOUSE_START = 0.5;
/** A house trail's half width where it leaves its bob, a share of the bob's radius (it tapers to nothing). */
export const DP_HOUSE_TRAIL = 0.42;
/** How far into the ground a trail's colour is mixed: little, so three crossing trails stay vermilion, amber and bone (at the look's 0.45 the amber was brown). */
export const DP_HOUSE_TRAIL_SHARE = 0.25;
/** Points a house trail is traced at, at most (a longer trail takes every n-th sample). */
export const DP_HOUSE_TRAIL_POINTS = 1200;

/** Pendulum `index` of `count` in the house look: the ramp from vermilion (the first) through amber to bone (the last); one pendulum is vermilion. */
export function dpHouseColor(index: number, count: number): string {
  return houseNoteColor(count > 1 ? index / (count - 1) : 0);
}

const dpTrailX = new Float64Array(DP_HOUSE_TRAIL_POINTS + 1);
const dpTrailY = new Float64Array(DP_HOUSE_TRAIL_POINTS + 1);

function drawHouseStrings(ctx: CanvasRenderingContext2D, view: DoublePendulumView, h: HouseFrame) {
  const f = view.field;
  const g = view.harp;
  const n = view.strings.length;
  if (!f || n === 0 || g.count !== n) return;
  const s = f.scale;
  const now = view.timeSec;
  const radial = g.layout === "radial";
  const gap = radial ? g.angleStep * 0.5 * (g.hub + g.outer) * s : g.spacing * s;
  const maxDisp = Math.min(0.42 * gap, 0.05 * f.side);
  const base = Math.max(1, Math.min(h.hair, 0.3 * gap));
  ctx.save();
  ctx.lineCap = "butt";
  for (let k = 0; k < n; k++) {
    const st = view.strings[k];
    const rank = n > 1 ? k / (n - 1) : 0.5;
    const age = now - st.pluckTime;
    const disp = maxDisp * stringDisplacement(age, st.amp, rank);
    const env = Math.min(1, stringEnvelope(age, st.amp, rank));
    let x0: number;
    let y0: number;
    let x1: number;
    let y1: number;
    let nx: number;
    let ny: number;
    if (radial) {
      const a = g.firstAngle + k * g.angleStep;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      x0 = f.cx + g.hub * s * c;
      y0 = f.cy + g.hub * s * sn;
      x1 = f.cx + g.outer * s * c;
      y1 = f.cy + g.outer * s * sn;
      nx = -sn;
      ny = c;
    } else {
      const x = f.cx + (g.first + k * g.spacing) * s;
      x0 = x;
      x1 = x;
      y0 = f.cy - 0.97 * g.halfHeight * s;
      y1 = f.cy + 0.97 * g.halfHeight * s;
      nx = 1;
      ny = 0;
    }
    // a string waits in the grey of the bone and is bone, a little heavier, while it rings; as the run starts every
    // string is struck once: DP_HOUSE_START of a ringing string's weight and bone, without the bend
    const rings = Math.max(env, DP_HOUSE_START * h.struck);
    ctx.strokeStyle = houseSettle(h.color, h.waiting, rings);
    ctx.lineWidth = base * (1 + DP_HOUSE_RING * rings);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(0.5 * (x0 + x1) + 2 * disp * nx, 0.5 * (y0 + y1) + 2 * disp * ny, x1, y1);
    ctx.stroke();
    const peg = Math.max(1.5, 0.9 * base);
    drawHouseDisc(ctx, x0, y0, peg, h.color);
    drawHouseDisc(ctx, x1, y1, peg, h.color);
  }
  ctx.restore();
}

function drawHouseTrails(ctx: CanvasRenderingContext2D, view: DoublePendulumView, o: DoublePendulumRenderOptions, h: HouseFrame) {
  const f = view.field;
  const T = view.settings.trailSeconds;
  if (!f || !o.showTrails || !(T > 0) || view.pendulums.length === 0) return;
  const s = f.scale;
  const now = view.timeSec;
  const count = view.pendulums.length;
  for (let p = count - 1; p >= 0; p--) {
    const pen = view.pendulums[p];
    const last = pen.chain.links - 1;
    // the samples of the last T seconds, the newest first (the bob itself, then back along its path)
    let inTrail = 0;
    for (let i = 0; i < pen.trailCount; i++) {
      const j = (pen.trailHead - 1 - i + 2 * TRAIL_CAPACITY) % TRAIL_CAPACITY;
      if (now - pen.trailT[j] > T) break;
      inTrail++;
    }
    if (inTrail < 1) continue;
    const stride = Math.max(1, Math.ceil(inTrail / DP_HOUSE_TRAIL_POINTS));
    let n = 0;
    dpTrailX[n] = f.cx + pen.bobX[last] * s;
    dpTrailY[n++] = f.cy + pen.bobY[last] * s;
    for (let i = 0; i < inTrail && n <= DP_HOUSE_TRAIL_POINTS; i += stride) {
      const j = (pen.trailHead - 1 - i + 2 * TRAIL_CAPACITY) % TRAIL_CAPACITY;
      dpTrailX[n] = f.cx + pen.trailX[j] * s;
      dpTrailY[n++] = f.cy + pen.trailY[j] * s;
    }
    drawHouseTaper(ctx, dpTrailX, dpTrailY, n, Math.max(1.2, DP_HOUSE_TRAIL * pen.radius[last] * s) * o.trailThickness, housePlayed(dpHouseColor(p, count), h.ground, DP_HOUSE_TRAIL_SHARE));
  }
}

function drawHouseBodies(ctx: CanvasRenderingContext2D, view: DoublePendulumView, h: HouseFrame) {
  const f = view.field;
  if (!f || view.pendulums.length === 0) return;
  const s = f.scale;
  const now = view.timeSec;
  const count = view.pendulums.length;
  const rod = Math.max(1.5, DP_HOUSE_ROD * h.line);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // (the last pendulum first, so the vermilion one lies on top while they still swing as one)
  for (let p = count - 1; p >= 0; p--) {
    const pen = view.pendulums[p];
    const n = pen.chain.links;
    const pivotX = f.cx + pen.pivotX * s;
    const pivotY = f.cy + pen.pivotY * s;
    ctx.strokeStyle = h.color;
    ctx.lineWidth = rod;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    for (let k = 0; k < n; k++) ctx.lineTo(f.cx + pen.bobX[k] * s, f.cy + pen.bobY[k] * s);
    ctx.stroke();
    drawHouseDisc(ctx, pivotX, pivotY, Math.max(2.5, 1.2 * rod), h.color);
    const color = dpHouseColor(p, count);
    for (let k = 0; k < n; k++) {
      const struck = houseStruck(1000 * (now - pen.pluckTime[k]), DP_HOUSE_PLUCK_MS);
      drawHouseDisc(ctx, f.cx + pen.bobX[k] * s, f.cy + pen.bobY[k] * s, pen.radius[k] * s * houseSwell(struck, DP_HOUSE_SWELL), color);
    }
  }
  // the finale: one ring leaving each pendulum's last bob, in its colour
  const fin = dpFinaleAge(view);
  if (fin >= 0) {
    for (let p = 0; p < count; p++) {
      const pen = view.pendulums[p];
      const last = pen.chain.links - 1;
      const r = pen.radius[last] * s;
      drawHouseWiden(ctx, f.cx + pen.bobX[last] * s, f.cy + pen.bobY[last] * s, 1000 * fin, 1.3 * r, 6.3 * r, dpHouseColor(p, count), h.hair, 1000 * FINALE_RING_SEC);
    }
  }
  // sparring: a small bone disc and one ring at every recent contact
  for (const hit of view.hits) {
    const age = now - hit.time;
    if (!(age >= 0 && age < HIT_FLASH_SEC)) continue;
    const k = 1 - age / HIT_FLASH_SEC;
    const x = f.cx + hit.x * s;
    const y = f.cy + hit.y * s;
    drawHouseDisc(ctx, x, y, (0.01 + 0.02 * hit.strength) * f.side * k + 1, h.color);
    drawHouseWiden(ctx, x, y, 1000 * age, 2, (0.06 + 0.1 * hit.strength) * f.side + 2, h.color, h.hair, 1000 * HIT_FLASH_SEC);
  }
  ctx.restore();
}
// --- end plate-redesign ---

/** The harp: every string in its colour, bent by its vibration, glowing while it rings, with a peg at each end. */
export function drawDoublePendulumStrings(ctx: CanvasRenderingContext2D, view: DoublePendulumView, o: DoublePendulumRenderOptions) {
  const house = houseFrame(); // --- plate-redesign ---
  if (house) return drawHouseStrings(ctx, view, house);
  const f = view.field;
  const g = view.harp;
  const n = view.strings.length;
  if (!f || n === 0 || g.count !== n) return;
  const s = f.scale;
  const now = view.timeSec;
  const base = Math.max(1, 0.75 * o.wallThickness);
  const radial = g.layout === "radial";
  // Room for the bend: most of the gap to the neighbours, never more than a small part of the field.
  const gap = radial ? g.angleStep * 0.5 * (g.hub + g.outer) * s : g.spacing * s;
  const maxDisp = Math.min(0.42 * gap, 0.05 * f.side);
  ctx.save();
  ctx.lineCap = "round";
  for (let k = 0; k < n; k++) {
    const st = view.strings[k];
    const rank = n > 1 ? k / (n - 1) : 0.5;
    const age = now - st.pluckTime;
    const disp = maxDisp * stringDisplacement(age, st.amp, rank);
    const env = stringEnvelope(age, st.amp, rank);
    const color = o.rainbow ? hueColor(st.hue) : o.wallColor(0);
    let x0: number;
    let y0: number;
    let x1: number;
    let y1: number;
    let nx: number;
    let ny: number;
    if (radial) {
      const a = g.firstAngle + k * g.angleStep;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      x0 = f.cx + g.hub * s * c;
      y0 = f.cy + g.hub * s * sn;
      x1 = f.cx + g.outer * s * c;
      y1 = f.cy + g.outer * s * sn;
      nx = -sn;
      ny = c;
    } else {
      const x = f.cx + (g.first + k * g.spacing) * s;
      x0 = x;
      x1 = x;
      y0 = f.cy - 0.97 * g.halfHeight * s;
      y1 = f.cy + 0.97 * g.halfHeight * s;
      nx = 1;
      ny = 0;
    }
    // A quadratic curve whose control point sits 2d off the middle bends the string by d at its middle.
    const cx = 0.5 * (x0 + x1) + 2 * disp * nx;
    const cy = 0.5 * (y0 + y1) + 2 * disp * ny;
    ctx.strokeStyle = color;
    if (env > 0 || o.showGlow) {
      ctx.globalAlpha = 0.08 + 0.3 * env;
      ctx.lineWidth = base + 4 + 6 * env;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.38 + 0.6 * env;
    ctx.lineWidth = base + 1.2 * env;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.7;
    const peg = Math.max(1.5, 0.9 * base);
    dot(ctx, x0, y0, peg);
    dot(ctx, x1, y1, peg);
  }
  ctx.restore();
}

/**
 * The trails of the last bobs, newest first: the samples of the last `trailSeconds` of simulation time, stroked in
 * bands of one hue (the pendulum's rainbow at the band's time, so the colours stay on the path they were drawn with)
 * and one opacity and width (falling to zero at the end of the trail). Nothing accumulates between frames.
 */
export function drawDoublePendulumTrails(ctx: CanvasRenderingContext2D, view: DoublePendulumView, o: DoublePendulumRenderOptions) {
  const house = houseFrame(); // --- plate-redesign ---
  if (house) return drawHouseTrails(ctx, view, o, house);
  const f = view.field;
  const T = view.settings.trailSeconds;
  if (!f || !o.showTrails || !(T > 0) || view.pendulums.length === 0) return;
  const s = f.scale;
  const now = view.timeSec;
  const bandSec = T / trailBands(view.pendulums.length);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const pen of view.pendulums) {
    const last = pen.chain.links - 1;
    const width = Math.max(1.2, 0.5 * pen.radius[last] * s) * o.trailThickness;
    let band = Math.floor(now / bandSec);
    let open = false;
    const stroke = () => {
      const tc = (band + 0.5) * bandSec;
      const fade = trailFade(now - Math.min(now, tc), T);
      if (fade > 0.004) {
        ctx.strokeStyle = hueColor(trailHue(pen.hue, tc, T));
        if (o.showGlow && fade > 0.5) {
          ctx.globalAlpha = 0.12 * fade;
          ctx.lineWidth = 3.2 * width * (0.4 + 0.6 * fade);
          ctx.stroke();
        }
        ctx.globalAlpha = TRAIL_ALPHA * fade;
        ctx.lineWidth = width * (0.35 + 0.65 * fade);
        ctx.stroke();
      }
    };
    ctx.beginPath();
    ctx.moveTo(f.cx + pen.bobX[last] * s, f.cy + pen.bobY[last] * s);
    for (let i = 0; i < pen.trailCount; i++) {
      const j = (pen.trailHead - 1 - i + 2 * TRAIL_CAPACITY) % TRAIL_CAPACITY;
      const t = pen.trailT[j];
      if (now - t > T) break;
      const b = Math.floor(t / bandSec);
      const x = f.cx + pen.trailX[j] * s;
      const y = f.cy + pen.trailY[j] * s;
      if (b !== band) {
        // Close the band up to this sample (so the bands join), stroke it and open the next one here.
        ctx.lineTo(x, y);
        stroke();
        band = b;
        ctx.beginPath();
        ctx.moveTo(x, y);
        open = false;
        continue;
      }
      ctx.lineTo(x, y);
      open = true;
    }
    if (open) stroke();
  }
  ctx.restore();
}

/** Rods, pivots and bobs (rainbow at the trail's head hue, brightened for a moment after a pluck), and the sparring hit flashes. */
export function drawDoublePendulumBodies(ctx: CanvasRenderingContext2D, view: DoublePendulumView, o: DoublePendulumRenderOptions) {
  const f = view.field;
  // --- chaos-fan --- the fan draws itself (chaosFanRenderer.ts): the reach, the batched lines and bobs, the pivot
  if (view.fan && f) {
    drawChaosFan(ctx, view.fan, f, o);
    return;
  }
  const house = houseFrame(); // --- plate-redesign ---
  if (house) return drawHouseBodies(ctx, view, house);
  if (!f || view.pendulums.length === 0) return;
  const s = f.scale;
  const now = view.timeSec;
  const T = view.settings.trailSeconds;
  const rod = Math.max(1.5, 1.1 * o.wallThickness);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const pen of view.pendulums) {
    const n = pen.chain.links;
    const pivotX = f.cx + pen.pivotX * s;
    const pivotY = f.cy + pen.pivotY * s;
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = rod;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    for (let k = 0; k < n; k++) ctx.lineTo(f.cx + pen.bobX[k] * s, f.cy + pen.bobY[k] * s);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    dot(ctx, pivotX, pivotY, Math.max(2.5, 1.6 * rod));
    const hue = trailHue(pen.hue, now, T);
    for (let k = 0; k < n; k++) {
      const x = f.cx + pen.bobX[k] * s;
      const y = f.cy + pen.bobY[k] * s;
      const r = pen.radius[k] * s;
      const age = now - pen.pluckTime[k];
      const flash = age >= 0 && age < BOB_FLASH_SEC ? 1 - age / BOB_FLASH_SEC : 0;
      const glow = (o.showGlow ? 0.55 : 0) + 0.7 * flash;
      if (glow > 0.01) {
        ctx.fillStyle = hueColor(hue);
        ctx.globalAlpha = 0.22 * glow;
        dot(ctx, x, y, 1.4 * r + 2);
        ctx.globalAlpha = 0.1 * glow;
        dot(ctx, x, y, 1.9 * r + 4);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = flash > 0.3 || k < n - 1 ? lightHueColor(hue) : hueColor(hue);
      dot(ctx, x, y, r);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.35 + 0.5 * flash).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  // --- dp-time-flash --- TIME!: a ring leaving each pendulum's last bob, white turning to its hue
  const fin = dpFinaleAge(view);
  if (fin >= 0 && fin < FINALE_RING_SEC) {
    const q = fin / FINALE_RING_SEC;
    const eq = 1 - (1 - q) * (1 - q) * (1 - q);
    for (const pen of view.pendulums) {
      const last = pen.chain.links - 1;
      const r = pen.radius[last] * s;
      ctx.globalAlpha = 0.85 * (1 - q);
      ctx.strokeStyle = q < 0.25 ? "#ffffff" : hueColor(trailHue(pen.hue, now, T));
      ctx.lineWidth = Math.max(1.5, (3 - 2 * eq) * 0.35 * r);
      ctx.beginPath();
      ctx.arc(f.cx + pen.bobX[last] * s, f.cy + pen.bobY[last] * s, r * (1.3 + 5 * eq), 0, TWO_PI);
      ctx.stroke();
    }
  }
  // Sparring: a white core and an expanding ring at every recent contact.
  for (const hit of view.hits) {
    const age = now - hit.time;
    if (!(age >= 0 && age < HIT_FLASH_SEC)) continue;
    const k = 1 - age / HIT_FLASH_SEC;
    const x = f.cx + hit.x * s;
    const y = f.cy + hit.y * s;
    const reach = (0.06 + 0.1 * hit.strength) * f.side;
    ctx.globalAlpha = 0.8 * k;
    ctx.fillStyle = "#ffffff";
    dot(ctx, x, y, (0.01 + 0.02 * hit.strength) * f.side * k + 1);
    ctx.globalAlpha = 0.7 * k;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1 + 3 * k;
    ctx.beginPath();
    ctx.arc(x, y, reach * (1 - k) + 2, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** The white full-screen flash of a hard sparring hit, and TIME!'s (--- dp-time-flash ---) (screen space, outside the camera transform). */
export function drawDoublePendulumFlash(ctx: CanvasRenderingContext2D, width: number, height: number, view: DoublePendulumView) {
  if (houseFrame()) return; // --- plate-redesign --- (the house look flashes no frame: the finale and a hit are rings, drawDoublePendulumBodies)
  // --- dp-time-flash --- TIME!: a white burst from the middle of the frame as the rig stops, fading to nothing at the square's
  // edge (no hard edge against the export's bands)
  const fa = finaleFlashAlpha(dpFinaleAge(view));
  if (fa >= 0.005 && typeof ctx.createRadialGradient === "function") {
    const r = 0.5 * Math.min(width, height);
    const g = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, r);
    g.addColorStop(0, "rgba(255, 255, 255, 1)");
    g.addColorStop(0.55, "rgba(255, 255, 255, 0.55)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.save();
    ctx.globalAlpha = fa;
    ctx.fillStyle = g;
    ctx.fillRect(width / 2 - r, height / 2 - r, 2 * r, 2 * r);
    ctx.restore();
  }
  if (view.lastHitStrength < SCREEN_FLASH_MIN_STRENGTH) return;
  const age = view.timeSec - view.lastHitTime;
  if (!(age >= 0 && age < SCREEN_FLASH_SEC)) return;
  const a = 0.28 * view.lastHitStrength * (1 - age / SCREEN_FLASH_SEC);
  if (a < 0.005) return;
  ctx.save();
  ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
