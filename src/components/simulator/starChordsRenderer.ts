import { SC_CHORD_CEILING, type StarChordsView } from "@/lib/physics/modes/starChords";
import { envelopeRadius, vertexAngle } from "@/lib/physics/starChords";
import { LOOP_HUD_AMBER } from "@/lib/loop/hud"; // --- finales-in-clip --- (review fix: the counter's amber)
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { drawHouseDisc, drawHouseWiden, houseNoteColor } from "./houseEvents"; // --- plate-redesign ---
import { HOUSE_START } from "./houseFeed"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---
import { houseViewNow } from "./houseView"; // --- plate-redesign ---

/*
 * --- chord-stars --- Chord Stars on the canvas (the mode: lib/physics/modes/starChords.ts). In world space, under the balls: the
 * thin circle, the inner circles every star's chords touch (always, never, or appearing as the star closes), the chords drawn so
 * far – kept in an offscreen layer that only ever adds the chords completed since the last frame and starts over with every
 * cycle –, the chord each ball is drawing now (from its last vertex to the ball) and a glint where it last bounced; then the
 * balls with a small glow, and the flash when every star closes. The drawing holds through the hold and fades out over the fade,
 * so the last frame of a cycle is the empty circle the next one starts from (a seamless loop). The title, the subtitle and the
 * "stars closed 3/5" counter are the loop HUD's (lib/loop/hud.ts), drawn into every export frame by the compositor.
 *
 * Everything is read from the view, the run's state on the simulation clock, so the fast export's offline canvas – a frame at
 * its own rate – draws the same picture. The layer strokes every chord on its own (a crossing blends the same whatever frame a
 * chord came in); a frame with more than SC_FRAME_CHORDS new chords (a star of a million points) draws the newest of them, and
 * past SC_CHORD_CEILING chords in a cycle the layer fades the oldest by half every quarter of the ceiling – nothing is stored
 * per chord, so the work stays bounded whatever the stars.
 *
 * --- star-lift --- (round two) A run whose stars can all be lit (`starChordsStaged()`: up to SC_LIT_BALLS_MAX balls and
 * SC_LIT_CHORDS_MAX chords of reduced stars, the default five, the presets and a dozen balls) is drawn staged: the layer holds the
 * chords at SC_OLDER_SHARE of the bright strength, and every frame each ball's newest two chords and the one it is drawing go on top,
 * bright, wider and with a soft glow, so the eye follows five pens instead of a tangle. Every cycle opens with the first ball's star
 * shown bright and the other pens dimmed for its first SC_FOCUS_SEC; then, as each pen gets onto its star's last chord (the HUD's
 * "stars closing" count), its whole star lights with a ring pulse from its inner circle to the rim, one by one, until every star
 * closes with the flash and a ring off the rim; the lit drawing holds and fades with the loop, the inner circles drawn over it. All
 * of it is read from the view on the cycle's clock, so every cycle draws the same (the seamless loop) and the fast export draws what
 * the page draws. Nothing reaches the run or its sounds. A bigger run keeps the look before (the layer at full strength, the pens as
 * they were).
 */

/** The look's knobs the canvas hands over every frame. */
export interface StarChordsRenderOptions {
  /** Device px per world px (the layer's raster scale). */
  dpr: number;
  /** The page's wall colour (with an alpha; by angle for rainbow walls) – the circle's. */
  wallColor: (index: number, alpha?: number, angle?: number) => string;
  rainbow: boolean;
  wallThickness: number;
  /** A bigger glow round the balls (the page's Ball Glow); a small one is always there. */
  showGlow: boolean;
  /** The glints where the balls bounce (the page's Wall Glow). */
  showWallGlow: boolean;
}

/** The canvas' data-sc-* attributes (the smoke test and tools read the run there). */
export const STAR_CHORDS_DATA_KEYS = ["scBalls", "scCycles", "scPhase", "scClosed", "scChords", "scCycleChords", "scLastCycleChords", "scTotalChords", "scClosings", "scStars", "scEnvelope", "scPeriod", "scLayerChords", "scFaded", "scLayerLast", "scLayerLastCycle"] as const;

/** Chords the layer draws in one frame at most (the newest of them when a frame brings more). */
export const SC_FRAME_CHORDS = 20_000;
/** Above this many new chords a frame, a ball's are stroked as one path (a crossing inside it no longer blends twice). */
const PER_CHORD_LIMIT = 512;
const CHORD_ALPHA = 0.82;
/** --- finales-in-clip --- (review fix) The countdown arc's colour: the "stars closing" counter's amber. */
export const STAR_ARC_COLOR = LOOP_HUD_AMBER;
/** Seconds a bounce's glint, the closing flash and an inner circle's appearance take. */
const GLINT_SEC = 0.28;
const FLASH_SEC = 0.75;
const ENVELOPE_IN_SEC = 0.35;
/** The layer's fade past the ceiling: every quarter of it, the chords so far at half their strength. */
const FADE_EVERY = SC_CHORD_CEILING / 4;
/**
 * --- low-findings-2 --- The glow sprites kept at most: a memory-safety ceiling above any palette's distinct colours (the rainbow
 * and the pastel hues are whole degrees – 360 at most – plus the twelve pastels; the Ball Color palette is one), so the live
 * palette's sprites are all kept whatever the ball count and none is made again frame after frame. Past it (a palette that
 * never fits) a ball's glow is a plain soft disc, never a sprite made anew.
 */
export const SC_GLOW_SPRITE_CEILING = 512;

// --- star-lift --- the staged look's knobs
/** Balls a staged run has at most (each ball's bright chords are a couple of strokes a frame). */
export const SC_LIT_BALLS_MAX = 64;
/** Chords of the reduced stars (Σ n / laps) a staged run has at most: what lighting every star draws in a frame. */
export const SC_LIT_CHORDS_MAX = 2048;
/** The bright chords' strength and width (× the line width), and their glow's (a wider, faint stroke under them). */
export const SC_BRIGHT_ALPHA = 0.95;
export const SC_BRIGHT_WIDTH = 1.5;
/** A lit star's older chords: bright, a little finer than the pens (the closed figure stays a fine mandala). */
export const SC_LIT_WIDTH = 1.2;
const GLOW_WIDTH = 3.6;
const GLOW_ALPHA = 0.16;
/** The older chords' strength in a staged run, a share of the bright ones'. */
export const SC_OLDER_SHARE = 0.4;
/** Seconds of every cycle's opening with the first ball's star bright (at most a quarter of the drawing time). */
export const SC_FOCUS_SEC = 2;
const FOCUS_IN_SEC = 0.25;
/** The opening's guide star (× the bright strength) and the other pens' strength at the cycle's start. */
const FOCUS_GUIDE = 0.6;
const FOCUS_DIM = 0.45;
/** Seconds a star takes to light once its pen is on its last chord (from a glimmer), and its ring pulse. */
const LIGHT_IN_SEC = 0.3;
const LIGHT_FIRST = 0.12;
const PULSE_SEC = 0.7;

/** Ease in-out (sine): the fade of the drawing. */
function ease(p: number): number {
  const x = p < 0 ? 0 : p > 1 ? 1 : p;
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

/** --- star-lift --- True when every star of the run can be lit (the staged look); a bigger run keeps the look before. */
export function starChordsStaged(view: StarChordsView): boolean {
  if (!(view.count >= 1) || view.count > SC_LIT_BALLS_MAX) return false;
  let chords = 0;
  for (let i = 0; i < view.count; i++) {
    const s = view.stars?.[i];
    if (!s) return false;
    chords += s.n / Math.max(1, view.laps[i] ?? 1);
    if (chords > SC_LIT_CHORDS_MAX) return false;
  }
  return true;
}

/** --- star-lift --- The chords of ball `i`'s reduced star (n / laps: the star it closes). */
function starPoints(view: StarChordsView, i: number): number {
  return view.stars[i].n / Math.max(1, view.laps[i]);
}

/** --- star-lift --- The cycle time ball `i`'s pen gets onto its star's last chord: when the star lights (the HUD counts it closing). */
export function starLightAt(view: StarChordsView, i: number): number {
  return ((starPoints(view, i) - 1) * view.cycleSec) / view.stars[i].n;
}

/** --- star-lift --- How lit ball `i`'s star is (0–1): from its last chord on, a glimmer rising in LIGHT_IN_SEC; whole after the closing. */
export function starLitAt(view: StarChordsView, i: number): number {
  if (view.phase !== "draw") return 1;
  if (view.bounces[i] < starPoints(view, i) - 1) return 0;
  return Math.max(LIGHT_FIRST, ease((view.cycleTime - starLightAt(view, i)) / LIGHT_IN_SEC));
}

/** --- star-lift --- The opening's strength (0–1) at this frame: rising at the cycle's start, gone by its focus time. */
export function starFocusAt(view: StarChordsView): number {
  const span = Math.min(SC_FOCUS_SEC, 0.25 * view.cycleSec);
  const t = view.cycleTime;
  if (view.phase !== "draw" || !(span > 0) || t >= span) return 0;
  return Math.min(1, Math.max(0, t) / FOCUS_IN_SEC) * (1 - ease(t / span));
}

/** --- star-lift --- The other pens' strength during the opening (FOCUS_DIM at the cycle's start, whole by its focus time). */
function othersDim(view: StarChordsView): number {
  const span = Math.min(SC_FOCUS_SEC, 0.25 * view.cycleSec);
  if (view.phase !== "draw" || !(span > 0) || view.cycleTime >= span) return 1;
  return FOCUS_DIM + (1 - FOCUS_DIM) * ease(view.cycleTime / span);
}

// --- plate-redesign --- the house look (lib/clipLook.ts): bone chords, the stars on the ramp by their interval
/** How long the one ring of every star closing widens off the rim (ms), and how far (× the circle's radius, on top of 1). */
export const SC_HOUSE_CLOSE_MS = 760;
export const SC_HOUSE_CLOSE_REACH = 0.13;
/** The house look's weights: its bright chords against the Line Width setting, its balls against their own radius (a hair and a disc that read at feed size). */
export const SC_HOUSE_CHORD = 1.24;
export const SC_HOUSE_BALL = 1.15;
/** How long the ring of one star lighting widens from its inner circle to the rim (ms). */
export const SC_HOUSE_PULSE_MS = 700;

/**
 * The stars' colours in the house look: the ramp by interval. The star with the longest chords (the smallest inner circle)
 * is vermilion, through amber, to the one with the shortest (its inner circle the nearest the rim), bone; stars of one
 * interval spread by their order.
 */
export function starHouseColors(stars: readonly { n: number; k: number }[], count: number, out: string[] = []): string[] {
  out.length = count;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < count; i++) {
    const r = stars[i] ? envelopeRadius(1, stars[i]) : 0;
    if (r < low) low = r;
    if (r > high) high = r;
  }
  for (let i = 0; i < count; i++) {
    const r = stars[i] ? envelopeRadius(1, stars[i]) : 0;
    out[i] = houseNoteColor(high - low > 1e-9 ? (r - low) / (high - low) : count > 1 ? i / (count - 1) : 0);
  }
  return out;
}
// --- end plate-redesign ---

export class StarChordsLayer {
  private layer: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  /** What the layer was painted for: the run, the raster, the circle, the line, the colours. */
  private gen = -1;
  private size = 0;
  private dpr = 0;
  private half = 0;
  private cx = 0;
  private cy = 0;
  private chordRadius = 0;
  private lineWidth = 0;
  private colorVersion = -1;
  private cycle = -1;
  /** --- plate-redesign --- The look the layer's chords were stroked in ("": the palette's colours; the house look's key otherwise): a change repaints it. */
  private look = "";
  private houseColors: string[] = [];
  private houseKey = "";
  /** --- star-lift --- The strength the layer strokes its chords at (the older chords' in a staged run): a change repaints it. */
  chordAlpha = 0;
  /** Per ball: the chords already on the layer this cycle. */
  private drawn = new Float64Array(0);
  /** Chords on the layer this cycle, and the fades the ceiling made. */
  layerChords = 0;
  faded = 0;
  /**
   * The chords the layer took in the last cycle it saw to its end (−1 before one ended), and that cycle's index: what the
   * picture drew, counted apart from the run's clock (Σn when no chord was skipped – the smoke test's three-cycle check).
   */
  lastCycleLayerChords = -1;
  lastLayerCycle = -1;
  private readonly glowSprites = new Map<string, HTMLCanvasElement>();
  /** --- low-findings-2 --- The run and the colours the sprites were made for (a new run or palette starts the cache over). */
  private glowGen = -1;
  private glowColorVersion = -1;
  /** For the tests: the glow sprites made so far. */
  glowSpritesMade = 0;

  // --- plate-redesign --- the house look
  /** The stars' house colours, kept for the run (the ramp by interval). */
  private houseColorsOf(view: StarChordsView): string[] {
    const key = `${view.generation}|${view.count}|${view.starsText}`;
    if (key !== this.houseKey) {
      this.houseKey = key;
      starHouseColors(view.stars, view.count, this.houseColors);
    }
    return this.houseColors;
  }

  /**
   * The stage in the house look: the bone circle at the line weight, a hairline progress arc round it, the chords so far in
   * the waiting tone (a staged run: the pens and the lit stars go over them in their stars' colours, flat) or in their stars'
   * colours (a bigger run), the inner circles as hairs, and a star's lighting as one ring from its inner circle to the rim.
   */
  private drawHouseStage(ctx: CanvasRenderingContext2D, view: StarChordsView, o: StarChordsRenderOptions, h: HouseFrame) {
    const f = view.field;
    // (the closed stars stay whole through the hold and the fade, to the end of the cycle: the verdict's picture, and a
    // clip's last frame, is every star closed, not a ring fading back to empty)
    const alpha = 1;
    const staged = starChordsStaged(view);
    const colors = this.houseColorsOf(view);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowBlur = 0;
    ctx.strokeStyle = h.color;
    // (under the closed stars the circle rests: the swell of a loop's seam, rising into the clip's last frame, stood four lines
    // thick over the balls and the chords' ends; the next cycle still starts struck)
    ctx.lineWidth = view.phase === "draw" ? h.line : h.line / (1 + HOUSE_START.swell * h.struck);
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, f.radius, 0, 2 * Math.PI);
    ctx.stroke();
    if (view.phase === "draw" && view.cycleSec > 0) {
      // the countdown to the closing: a hair round the circle from the top, complete on the closing frame
      const k = Math.max(0, Math.min(1, view.cycleTime / view.cycleSec));
      const r = f.radius + 0.5 * h.line + Math.max(4, 0.018 * f.radius) + 0.5 * h.hair;
      ctx.lineWidth = h.hair;
      ctx.lineCap = "butt";
      ctx.strokeStyle = CLIP.hatch;
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, r, 0, 2 * Math.PI);
      ctx.stroke();
      if (k > 0) {
        const end = -Math.PI / 2 + 2 * Math.PI * k;
        ctx.strokeStyle = h.color;
        ctx.beginPath();
        ctx.arc(f.cx, f.cy, r, -Math.PI / 2, end);
        ctx.stroke();
        drawHouseDisc(ctx, f.cx + r * Math.cos(end), f.cy + r * Math.sin(end), 1.5 * h.hair, h.color);
      }
      ctx.lineCap = "round";
    }
    if (view.envelope !== "off" && !staged) this.drawHouseEnvelopes(ctx, view, alpha, colors);
    this.paintLayer(view, o.dpr, 1, staged ? h.waiting : colors, `house|${staged ? h.waiting : "ramp"}`);
    if (this.layer && this.size > 0 && alpha > 0.002) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(this.layer, f.cx - this.half, f.cy - this.half, 2 * this.half, 2 * this.half);
      ctx.globalAlpha = 1;
    }
    if (staged) {
      if (view.phase === "draw") {
        for (let i = 0; i < view.count; i++) {
          if (view.bounces[i] < starPoints(view, i) - 1) continue;
          drawHouseWiden(ctx, f.cx, f.cy, 1000 * Math.max(0, view.cycleTime - starLightAt(view, i)), envelopeRadius(f.chordRadius, view.stars[i]), f.radius, colors[i], h.hair, SC_HOUSE_PULSE_MS);
        }
      }
      this.drawBrightChords(ctx, view, alpha, colors);
      if (view.envelope !== "off") this.drawHouseEnvelopes(ctx, view, alpha, colors);
    } else if (view.phase === "draw") this.drawCurrentChords(ctx, view, colors, 1);
    ctx.restore();
  }

  /** The inner circles in the house look: hairs in their stars' colours (appearing as each star closes, or there all the time). */
  private drawHouseEnvelopes(ctx: CanvasRenderingContext2D, view: StarChordsView, alpha: number, colors: readonly string[]) {
    const f = view.field;
    for (let i = 0; i < view.count; i++) {
      let a = 1;
      if (view.envelope !== "on") {
        const at = view.closedAt[i];
        if (at < 0) continue;
        a = Math.min(1, Math.max(0, (view.cycleTime - at) / ENVELOPE_IN_SEC));
      }
      a *= alpha;
      if (a <= 0.004) continue;
      const r = envelopeRadius(f.chordRadius, view.stars[i]);
      if (!(r > 0.5)) continue;
      ctx.strokeStyle = colors[i];
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(0.75, (view.envelope === "closed" ? 1.3 : 0.8) * view.lineWidth);
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The balls in the house look: flat discs in their stars' colours (the first ball swollen through the cycle's opening). */
  private drawHouseBodies(ctx: CanvasRenderingContext2D, view: StarChordsView) {
    const r = SC_HOUSE_BALL * view.field.ballRadius;
    const focus = starChordsStaged(view) ? starFocusAt(view) : 0;
    const colors = this.houseColorsOf(view);
    for (let i = 0; i < view.count; i++) drawHouseDisc(ctx, view.x[i], view.y[i], i === 0 ? r * (1 + 0.5 * focus) : r, colors[i]);
  }
  // --- end plate-redesign ---

  /** World space, under the balls: the circle, the inner circles, the chords (faded with the loop), the chords being drawn, the glints. */
  drawStage(ctx: CanvasRenderingContext2D, view: StarChordsView, o: StarChordsRenderOptions) {
    const house = houseFrame(); // --- plate-redesign ---
    if (house) return this.drawHouseStage(ctx, view, o, house);
    const f = view.field;
    const alpha = view.phase === "fade" ? 1 - ease(view.phaseProgress) : 1;
    const staged = starChordsStaged(view); // --- star-lift ---
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowBlur = 0;
    this.drawCircle(ctx, view, o);
    if (view.envelope !== "off" && !staged) this.drawEnvelopes(ctx, view, alpha);
    this.paintLayer(view, o.dpr, staged ? SC_OLDER_SHARE * SC_BRIGHT_ALPHA : CHORD_ALPHA);
    if (this.layer && this.size > 0 && alpha > 0.002) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(this.layer, f.cx - this.half, f.cy - this.half, 2 * this.half, 2 * this.half);
      ctx.globalAlpha = 1;
    }
    // --- star-lift --- staged: the stars' ring pulses as they light, then the bright chords (the newest, the lit stars, the opening's star)
    if (staged) {
      this.drawPulses(ctx, view);
      this.drawBrightChords(ctx, view, alpha);
      if (view.envelope !== "off") this.drawEnvelopes(ctx, view, alpha); // (the inner circles over the lit chords: the payoff on top)
    } else if (view.phase === "draw") this.drawCurrentChords(ctx, view);
    if (o.showWallGlow) this.drawGlints(ctx, view);
    ctx.restore();
  }

  /** The balls: a small glow (a bigger one with Ball Glow on) and the disc, in their colours. */
  drawBodies(ctx: CanvasRenderingContext2D, view: StarChordsView, o: StarChordsRenderOptions) {
    if (houseFrame()) return this.drawHouseBodies(ctx, view); // --- plate-redesign ---
    const r = view.field.ballRadius;
    const glowR = (o.showGlow ? 3.2 : 2.2) * r;
    // --- star-lift --- the opening: the first ball's glow grows, the others' dims with their pens
    const focus = starChordsStaged(view) ? starFocusAt(view) : 0;
    const dim = focus > 0 ? othersDim(view) : 1;
    // --- low-findings-2 --- the sprites of the live palette: started over only with a new run or new colours
    if (view.generation !== this.glowGen || view.colorVersion !== this.glowColorVersion) {
      this.glowSprites.clear();
      this.glowGen = view.generation;
      this.glowColorVersion = view.colorVersion;
    }
    ctx.save();
    ctx.shadowBlur = 0;
    for (let i = 0; i < view.count; i++) {
      const color = view.colors[i] ?? "#ffffff";
      const x = view.x[i];
      const y = view.y[i];
      ctx.globalAlpha = (o.showGlow ? 0.85 : 0.6) * (i === 0 ? 1 : dim);
      const gr = i === 0 && focus > 0 ? glowR * (1 + 0.5 * focus) : glowR; // --- star-lift ---
      const sprite = this.glowSprite(color);
      if (sprite) ctx.drawImage(sprite, x - gr, y - gr, 2 * gr, 2 * gr);
      else {
        // (past the sprite ceiling: a faint disc in the ball's colour)
        ctx.globalAlpha *= 0.25;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 0.7 * gr, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The closing flash: a soft light from the centre over the circle as every star closes together. */
  drawFlash(ctx: CanvasRenderingContext2D, view: StarChordsView) {
    if (view.lastAllClosedSec < 0) return;
    const age = view.timeSec - view.lastAllClosedSec;
    // --- plate-redesign --- the house look: no light over the circle; every star closing is one ring widening once off the rim
    const house = houseFrame();
    if (house) {
      const r = view.field.radius * (houseViewNow()?.k ?? 1); // (the circle as the world pass drew it: houseView.ts)
      drawHouseWiden(ctx, view.field.cx, view.field.cy, 1000 * age, r + house.line, r * (1 + SC_HOUSE_CLOSE_REACH), house.color, house.hair, SC_HOUSE_CLOSE_MS);
      return;
    }
    if (age < 0 || age >= FLASH_SEC) return;
    const f = view.field;
    const k = 1 - age / FLASH_SEC;
    const grad = ctx.createRadialGradient(f.cx, f.cy, 0, f.cx, f.cy, 1.08 * f.radius);
    grad.addColorStop(0, `rgba(255, 255, 255, ${(0.3 * k * k).toFixed(3)})`);
    grad.addColorStop(0.6, `rgba(200, 190, 255, ${(0.12 * k * k).toFixed(3)})`);
    grad.addColorStop(1, "rgba(200, 190, 255, 0)");
    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, 1.08 * f.radius, 0, 2 * Math.PI);
    ctx.fill();
    // --- star-lift --- and a ring pulse off the rim, out and fading with the flash
    const out = ease(age / FLASH_SEC);
    ctx.globalAlpha = 0.55 * k * k;
    ctx.strokeStyle = "#f4f0ff";
    ctx.lineWidth = Math.max(1.5, 0.012 * f.radius) * (1.6 - 0.8 * out);
    ctx.beginPath();
    ctx.arc(f.cx, f.cy, f.radius * (1 + 0.12 * out), 0, 2 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * --- star-lift --- The bright chords of a staged run, over the older ones the layer holds: the opening's star (the first ball's,
   * whole, for the cycle's first seconds), each lit star's older chords (lighting up from its last chord on) and every ball's newest
   * two chords with the one it is drawing – each a wide faint glow under a bright core. Bounded: a staged run lights at most
   * SC_LIT_CHORDS_MAX chords and has at most SC_LIT_BALLS_MAX balls.
   */
  private drawBrightChords(ctx: CanvasRenderingContext2D, view: StarChordsView, alpha: number, house?: readonly string[] /* --- plate-redesign --- (the house look's colours: flat strokes, no glow under them) */) {
    if (alpha <= 0.002) return;
    const palette = house ?? view.colors;
    const flat = !!house;
    const w = Math.max(0.5, view.lineWidth) * (flat ? SC_HOUSE_CHORD : 1);
    const focus = starFocusAt(view);
    const dim = othersDim(view);
    if (focus > 0.002 && view.count > 0) {
      ctx.beginPath();
      this.traceChords(ctx, view, 0, 0, starPoints(view, 0), false);
      this.strokeBright(ctx, palette[0] ?? "#ffffff", alpha * FOCUS_GUIDE * focus, w, SC_LIT_WIDTH, flat);
    }
    const drawing = view.phase === "draw";
    for (let i = 0; i < view.count; i++) {
      const n = view.stars[i].n;
      const b = Math.min(n, view.bounces[i]);
      const color = palette[i] ?? "#ffffff";
      const a = alpha * (i === 0 || flat ? 1 : dim); // (--- plate-redesign --- the house look dims no pen)
      const newest = Math.max(0, b - 2);
      const lit = starLitAt(view, i);
      // the star lit: its older chords (all of them once its pen went round; a retraced star's first pass is all of it)
      if (lit > 0.002 && newest > 0) {
        ctx.beginPath();
        this.traceChords(ctx, view, i, 0, Math.min(newest, starPoints(view, i)), false);
        this.strokeBright(ctx, color, a * lit, w, SC_LIT_WIDTH, flat);
      }
      // the newest two chords and the one being drawn (to the ball)
      const toBall = drawing && b < n;
      if (b > newest || toBall) {
        ctx.beginPath();
        this.traceChords(ctx, view, i, newest, b, toBall);
        this.strokeBright(ctx, color, a, w, SC_BRIGHT_WIDTH, flat);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** --- star-lift --- A lit star's ring pulse: from its inner circle out to the rim, fading, in the ball's colour. */
  private drawPulses(ctx: CanvasRenderingContext2D, view: StarChordsView) {
    if (view.phase !== "draw") return;
    const f = view.field;
    for (let i = 0; i < view.count; i++) {
      if (view.bounces[i] < starPoints(view, i) - 1) continue;
      const age = Math.max(0, view.cycleTime - starLightAt(view, i));
      if (age >= PULSE_SEC) continue;
      const p = age / PULSE_SEC;
      const r0 = envelopeRadius(f.chordRadius, view.stars[i]);
      ctx.strokeStyle = view.colors[i] ?? "#ffffff";
      ctx.globalAlpha = 0.75 * (1 - p) * (1 - p);
      ctx.lineWidth = Math.max(1, 2.4 * view.lineWidth * (1 - 0.6 * p));
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, r0 + (f.radius - r0) * ease(p), 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** --- star-lift --- Adds ball `i`'s chords from vertex `from` to vertex `to` to the path (and on to the ball with `toBall`). */
  private traceChords(ctx: CanvasRenderingContext2D, view: StarChordsView, i: number, from: number, to: number, toBall: boolean) {
    const f = view.field;
    const r = f.chordRadius;
    const s = view.stars[i];
    let a = vertexAngle(view.theta0[i], from, s);
    ctx.moveTo(f.cx + r * Math.cos(a), f.cy + r * Math.sin(a));
    for (let j = from + 1; j <= to; j++) {
      a = vertexAngle(view.theta0[i], j, s);
      ctx.lineTo(f.cx + r * Math.cos(a), f.cy + r * Math.sin(a));
    }
    if (toBall) ctx.lineTo(view.x[i], view.y[i]);
  }

  /** --- star-lift --- Strokes the path bright: a wide faint glow, then the core (strength `a`, 0–1, of the bright chords'; `core` × the line width). */
  private strokeBright(ctx: CanvasRenderingContext2D, color: string, a: number, w: number, core: number, flat = false) {
    if (a <= 0.002) return;
    ctx.strokeStyle = color;
    if (flat) {
      // --- plate-redesign --- the house look: the core alone, at its whole strength
      ctx.globalAlpha = a;
      ctx.lineWidth = core * w;
      ctx.stroke();
      return;
    }
    ctx.globalAlpha = GLOW_ALPHA * a;
    ctx.lineWidth = GLOW_WIDTH * w;
    ctx.stroke();
    ctx.globalAlpha = SC_BRIGHT_ALPHA * a;
    ctx.lineWidth = core * w;
    ctx.stroke();
  }

  /** The thin circle (the page's wall colour; by angle with rainbow walls), brighter for a moment as the stars close. */
  private drawCircle(ctx: CanvasRenderingContext2D, view: StarChordsView, o: StarChordsRenderOptions) {
    const f = view.field;
    const age = view.lastAllClosedSec >= 0 ? view.timeSec - view.lastAllClosedSec : Infinity;
    const lit = age >= 0 && age < FLASH_SEC ? 1 - age / FLASH_SEC : 0;
    ctx.lineWidth = Math.max(1, 0.75 * o.wallThickness) * (1 + 0.6 * lit);
    if (o.rainbow) {
      const segments = 72;
      for (let s = 0; s < segments; s++) {
        const a0 = (2 * Math.PI * s) / segments;
        const a1 = (2 * Math.PI * (s + 1)) / segments + 0.004;
        ctx.strokeStyle = o.wallColor(0, undefined, a0);
        ctx.beginPath();
        ctx.arc(f.cx, f.cy, f.radius, a0, a1);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = o.wallColor(0);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, f.radius, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // --- finales-in-clip --- (B6) the countdown to the closing: a bright arc just outside the circle from the top, round with the
    // cycle's clock and complete on the closing frame (no words: it reads the same in every language)
    // (--- finales-in-clip --- review fix: a band in the counter's amber, about three times the circle's line and clear of it, with a
    // bright head – a 3 px line at 1080 px was one css px on a phone, a second edge of the circle)
    if (view.phase === "draw" && view.cycleSec > 0) {
      const k = Math.max(0, Math.min(1, view.cycleTime / view.cycleSec));
      const band = Math.max(4.5, 0.02 * f.radius, 3 * ctx.lineWidth);
      const r = f.radius + 0.5 * ctx.lineWidth + Math.max(4, 0.018 * f.radius) + 0.5 * band;
      ctx.save();
      ctx.lineWidth = band;
      ctx.lineCap = "round";
      ctx.strokeStyle = STAR_ARC_COLOR;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, r, 0, 2 * Math.PI);
      ctx.stroke();
      if (k > 0) {
        const end = -Math.PI / 2 + 2 * Math.PI * k;
        ctx.globalAlpha = 0.75 + 0.25 * k;
        ctx.beginPath();
        ctx.arc(f.cx, f.cy, r, -Math.PI / 2, end);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#fff7e0";
        ctx.beginPath();
        ctx.arc(f.cx + r * Math.cos(end), f.cy + r * Math.sin(end), 0.75 * band, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** The inner circles: faint all the time ("on"), or appearing – brighter, with a soft halo – as each star closes ("closed"). */
  private drawEnvelopes(ctx: CanvasRenderingContext2D, view: StarChordsView, alpha: number) {
    const f = view.field;
    const halo = view.count <= 24;
    for (let i = 0; i < view.count; i++) {
      let a: number;
      if (view.envelope === "on") a = 0.32;
      else {
        const at = view.closedAt[i];
        if (at < 0) continue;
        a = 0.95 * Math.min(1, Math.max(0, (view.cycleTime - at) / ENVELOPE_IN_SEC));
      }
      a *= alpha;
      if (a <= 0.004) continue;
      const r = envelopeRadius(f.chordRadius, view.stars[i]);
      if (!(r > 0.5)) continue;
      ctx.strokeStyle = view.colors[i] ?? "#ffffff";
      if (halo && view.envelope === "closed") {
        ctx.globalAlpha = 0.22 * a;
        ctx.lineWidth = 4 * Math.max(1, view.lineWidth);
        ctx.beginPath();
        ctx.arc(f.cx, f.cy, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(0.75, (view.envelope === "closed" ? 1.3 : 0.8) * view.lineWidth);
      ctx.beginPath();
      ctx.arc(f.cx, f.cy, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The chord every ball is drawing: from its last vertex to the ball (committed to the layer when the ball gets there). */
  private drawCurrentChords(ctx: CanvasRenderingContext2D, view: StarChordsView, colors: readonly string[] = view.colors, strength = CHORD_ALPHA /* --- plate-redesign --- (the house look's colours, whole) */) {
    const f = view.field;
    ctx.globalAlpha = strength;
    ctx.lineWidth = view.lineWidth;
    for (let i = 0; i < view.count; i++) {
      const s = view.stars[i];
      const b = view.bounces[i];
      if (b >= s.n) continue;
      const a = vertexAngle(view.theta0[i], b, s);
      ctx.strokeStyle = colors[i] ?? "#ffffff";
      ctx.beginPath();
      ctx.moveTo(f.cx + f.chordRadius * Math.cos(a), f.cy + f.chordRadius * Math.sin(a));
      ctx.lineTo(view.x[i], view.y[i]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** A short glint where each ball last bounced (and, as the stars close, at every start point). */
  private drawGlints(ctx: CanvasRenderingContext2D, view: StarChordsView) {
    const f = view.field;
    const T = view.cycleSec;
    for (let i = 0; i < view.count; i++) {
      const s = view.stars[i];
      const b = view.bounces[i];
      if (b <= 0) continue;
      const at = b >= s.n ? T : (b * T) / s.n;
      const age = view.cycleTime - at;
      if (age < 0 || age >= GLINT_SEC) continue;
      const k = 1 - age / GLINT_SEC;
      const a = vertexAngle(view.theta0[i], b, s);
      const x = f.cx + f.chordRadius * Math.cos(a);
      const y = f.cy + f.chordRadius * Math.sin(a);
      ctx.globalAlpha = 0.65 * k;
      ctx.fillStyle = view.colors[i] ?? "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, f.ballRadius * (1 + 1.6 * (1 - k)), 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Keeps the offscreen layer in step with the view: started over with a new run, raster, circle, line width or colours (the
   * chords of the cycle so far redrawn) and with every new cycle (empty); otherwise only the chords completed since the last frame.
   * --- star-lift --- The chords go on at `chordAlpha` (a change repaints the layer too).
   */
  private paintLayer(view: StarChordsView, dpr: number, chordAlpha: number, colors: readonly string[] | string = view.colors, look = "" /* --- plate-redesign --- (the house look's colours and its key) */) {
    if (typeof document === "undefined") return;
    const f = view.field;
    const half = f.radius + 4 + 2 * view.lineWidth;
    const size = Math.max(1, Math.ceil(2 * half * dpr));
    const newRun = view.generation !== this.gen;
    const fresh = newRun || size !== this.size || dpr !== this.dpr || f.cx !== this.cx || f.cy !== this.cy || f.chordRadius !== this.chordRadius || view.lineWidth !== this.lineWidth || view.colorVersion !== this.colorVersion || view.count !== this.drawn.length || chordAlpha !== this.chordAlpha /* --- star-lift --- */ || look !== this.look; /* --- plate-redesign --- */
    if (fresh || !this.layer || !this.g) {
      if (!this.layer) this.layer = document.createElement("canvas");
      if (this.layer.width !== size) this.layer.width = size;
      if (this.layer.height !== size) this.layer.height = size;
      this.g = this.layer.getContext("2d");
      this.gen = view.generation;
      this.size = size;
      this.dpr = dpr;
      this.half = half;
      this.cx = f.cx;
      this.cy = f.cy;
      this.chordRadius = f.chordRadius;
      this.lineWidth = view.lineWidth;
      this.colorVersion = view.colorVersion;
      this.chordAlpha = chordAlpha; // --- star-lift ---
      this.look = look; // --- plate-redesign ---
      if (this.drawn.length !== view.count) this.drawn = new Float64Array(view.count);
      this.cycle = -1;
      // (a new run forgets the last cycle's count; a repaint for a new size, line or colours keeps it)
      if (newRun) {
        this.lastCycleLayerChords = -1;
        this.lastLayerCycle = -1;
      }
    }
    const g = this.g;
    if (!g) return;
    if (view.cycleIndex !== this.cycle) {
      // the cycle the layer held is over (the run went on from it): its count is what the picture drew of it
      if (this.cycle >= 0 && view.cycleIndex > this.cycle) {
        this.lastCycleLayerChords = this.layerChords;
        this.lastLayerCycle = this.cycle;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, size, size);
      this.drawn.fill(0);
      this.cycle = view.cycleIndex;
      this.layerChords = 0;
      this.faded = 0;
    }
    // world px onto the layer's device px (the circle's centre in its middle)
    g.setTransform(dpr, 0, 0, dpr, (half - f.cx) * dpr, (half - f.cy) * dpr);
    let pending = 0;
    for (let i = 0; i < view.count; i++) pending += Math.max(0, view.bounces[i] - this.drawn[i]);
    if (pending <= 0) return;
    // past the ceiling the oldest fade: the layer at half strength every FADE_EVERY chords
    const before = Math.max(0, this.layerChords - SC_CHORD_CEILING);
    const after = Math.max(0, this.layerChords + pending - SC_CHORD_CEILING);
    const fades = Math.floor(after / FADE_EVERY) - Math.floor(before / FADE_EVERY) + (before === 0 && after > 0 ? 1 : 0);
    for (let k = 0; k < fades; k++) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "rgba(0, 0, 0, 0.5)";
      g.fillRect(0, 0, size, size);
      g.restore();
      this.faded++;
    }
    const share = pending > SC_FRAME_CHORDS ? SC_FRAME_CHORDS / pending : 1;
    const perChord = pending <= PER_CHORD_LIMIT;
    g.globalAlpha = chordAlpha; // --- star-lift --- (the older chords' strength in a staged run)
    g.lineWidth = view.lineWidth;
    g.lineCap = "round";
    g.lineJoin = "round";
    const r = f.chordRadius;
    for (let i = 0; i < view.count; i++) {
      const target = view.bounces[i];
      const waiting = target - this.drawn[i];
      if (waiting <= 0) continue;
      const s = view.stars[i];
      const from = share < 1 ? Math.max(this.drawn[i], target - Math.ceil(waiting * share)) : this.drawn[i];
      g.strokeStyle = (typeof colors === "string" ? colors : colors[i]) ?? "#ffffff";
      let a = vertexAngle(view.theta0[i], from, s);
      let x = f.cx + r * Math.cos(a);
      let y = f.cy + r * Math.sin(a);
      if (!perChord) {
        g.beginPath();
        g.moveTo(x, y);
      }
      for (let j = from + 1; j <= target; j++) {
        a = vertexAngle(view.theta0[i], j, s);
        const nx = f.cx + r * Math.cos(a);
        const ny = f.cy + r * Math.sin(a);
        if (perChord) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(nx, ny);
          g.stroke();
        } else g.lineTo(nx, ny);
        x = nx;
        y = ny;
      }
      if (!perChord) g.stroke();
      this.drawn[i] = target;
    }
    g.globalAlpha = 1;
    this.layerChords += pending;
  }

  /** A soft round glow in `color` (one sprite per colour, scaled to any size); null past `SC_GLOW_SPRITE_CEILING` colours. */
  private glowSprite(color: string): HTMLCanvasElement | null {
    let sprite = this.glowSprites.get(color);
    if (sprite) return sprite;
    if (this.glowSprites.size >= SC_GLOW_SPRITE_CEILING) return null;
    const size = 64;
    sprite = document.createElement("canvas");
    sprite.width = size;
    sprite.height = size;
    const g = sprite.getContext("2d");
    if (g) {
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, color);
      grad.addColorStop(0.35, color);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.globalAlpha = 0.5;
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
    }
    this.glowSprites.set(color, sprite);
    this.glowSpritesMade++;
    return sprite;
  }
}

/** Mirrors the run onto the canvas (data-sc-*): the balls, the cycles, the phase, the stars closed, the chords, the layer (this cycle's and the last finished one's). */
export function writeStarChordsDataset(view: StarChordsView, layer: StarChordsLayer, set: (key: string, value: string) => void) {
  set("scBalls", String(view.count));
  set("scCycles", String(view.cycles));
  set("scPhase", view.phase);
  set("scClosed", String(view.closed));
  set("scChords", String(view.chordsThisCycle));
  set("scCycleChords", String(view.chordsPerCycle));
  set("scLastCycleChords", String(view.lastCycleChords));
  set("scTotalChords", String(view.totalChords));
  set("scClosings", String(view.closings));
  set("scStars", view.starsText);
  set("scEnvelope", view.envelope);
  set("scPeriod", view.periodSec.toFixed(3));
  set("scLayerChords", String(layer.layerChords));
  set("scFaded", String(layer.faded));
  // the chords the layer drew in the last cycle it saw end, and that cycle (−1 before one ended)
  set("scLayerLast", String(layer.lastCycleLayerChords));
  set("scLayerLastCycle", String(layer.lastLayerCycle));
}
