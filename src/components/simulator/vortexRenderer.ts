import { MAX_SPLASHES, SLOT_FLYING, depthRadiusScale, vortexDepth, type VortexView } from "@/lib/physics/modes/vortex";
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { textFont } from "./clipType"; // --- plate-redesign --- (the shared type)
import { FunnelLayer, VORTEX_HOUSE_RUN, vortexHouseLit } from "./funnelRenderer"; // --- funnel-spin --- the perspective view and the ring release's overlay
import { drawHouseDisc, drawHousePieces, drawHouseWiden, houseNoteColor, houseSettle, houseShare, houseStruck, houseSwell } from "./houseEvents"; // --- plate-redesign ---
import { houseFrame, type HouseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/**
 * Canvas drawing of the Sound Vortex (feature gerald-vortex, lib/physics/modes/vortex.ts). The canvas calls, per frame:
 * `drawWorld()` under the balls – the funnel's depth gradient, the whirlpool arms (logarithmic spirals turning with the
 * balls, their dashes flowing inward), the sound rings (cool at the rim, hot by the hole with the rainbow walls on, else
 * the wall colour; a ring lights up and glows when a ball sinks past it), the rim and the hole; the balls themselves are
 * the canvas' ordinary balls (faces, emoji, trails, glow – the mode shrinks them with depth; --- funnel-spin --- the ring
 * release's marbles and the perspective's are the layer's own, `drawBodies()`); `drawEffects()` over them –
 * the darkening throat of the depth cue, a note pulse around a ball that just played a ring and the splash of a swallowed
 * ball (a ripple and droplets in its colour); and `drawOverlay()` in screen space – the swallowed counter at the top of
 * the square the recorder crops to. Everything animates on the simulation clock (`view.timeMs`), so a pause freezes it and
 * a recording replays it; nothing is allocated per frame but a couple of gradients (cached while the funnel stays put).
 */

export interface VortexRenderOptions {
  /** The wall colour with an alpha (the rings and the rim without the rainbow walls). */
  wallAlpha: (alpha: number) => string;
  /** Rainbow walls on: the rings run from cyan at the rim to magenta by the hole. */
  rainbow: boolean;
  wallThickness: number;
  showWallGlow: boolean;
  /** The Ball Size (px) – the note pulse around a ball is sized from it. */
  ballRadius: number;
}

export interface VortexLabels {
  /** The HUD's title. */
  title: string;
  /** "3 / 12 swallowed" */
  swallowed: (n: number, total: number) => string;
  /** With the loop on: "IN: 17". (--- tone-sweep --- round five M1.1: the balls in, counted plainly) */
  pews: (n: number) => string;
  /** The banner when every ball is gone, and its line (balls, notes). */
  done: string;
  doneSub: (balls: number, notes: number) => string;
  /** --- funnel-spin --- The ring release's title and its lap readout ("lap 1.23 s"). */
  funnelTitle?: string;
  lapTime?: (seconds: string) => string;
}

export const DEFAULT_VORTEX_LABELS: VortexLabels = {
  title: "Sound vortex", // --- plate-redesign --- (sentence case, as the messages' Vortex.canvasTitle)
  swallowed: (n, total) => `${n} / ${total} swallowed`,
  pews: (n) => `In: ${n}`, // --- tone-sweep --- (the messages' Vortex.canvasPews and canvasDone)
  done: "All in.",
  doneSub: (balls, notes) => `${balls} ball${balls !== 1 ? "s" : ""} swallowed · ${notes} notes`,
  funnelTitle: "why marbles speed up in a funnel", // --- funnel-spin ---
  lapTime: (seconds) => `lap ${seconds} s`,
};

/** How long (ms of simulation time) a ring glows after a ball sank past it, a note pulse and a splash last. */
export const RING_FLASH_MS = 380;
export const NOTE_PULSE_MS = 260;
export const SPLASH_MS = 900;
/** --- vortex-finale --- (review fix) How long (simulation ms) the hole's flash lasts after the ring release's last marble. */
export const VORTEX_FINALE_MS = 1200;
/** Whirlpool arms, how many turns each makes from the rim to the hole, and how fast (rad/s) the pattern turns. */
const ARMS = 4;
const ARM_TURNS = 1.75;
const ARM_POINTS = 72;
const ARM_SPIN = 0.35;
const DROPLETS = 10;
const TWO_PI = Math.PI * 2;

/** Hue of ring `i` of `n` with the rainbow walls: cyan at the rim to magenta by the hole. */
export function ringHue(i: number, n: number): number {
  return Math.round(185 + (n > 1 ? i / (n - 1) : 0) * 135) % 360;
}

/** Smooth 0 → 1 over t ∈ [0, 1] (ease-out). */
function easeOut(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u);
}

/** A tiny deterministic hash of a splash number → an angle offset, so every splash looks a little different. */
function splashTurn(n: number) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * TWO_PI;
}

// --- plate-redesign --- the Sound Vortex in the house look (lib/clipLook.ts; the note as an event: houseEvents.ts)
/*
 * One flat ground: no depth gradient under the funnel, no darkening throat, no lime lip, no white flash. The rim is a bone
 * line of the look's weight; the spiral arms and the sound rings are 3 px guides. A marble is a flat disc in the colour of
 * the note it is at: the ramp by its depth, vermilion at the rim (the lowest ring), through amber, to bone by the hole
 * (the highest). The event is the note: a ring a marble sinks past lights in its note's colour at the look's full weight,
 * swells and settles back to a guide. A swallowed marble throws one 3 px ring out of the hole and a few flat pieces, and
 * stays in the picture: the hole fills in bone from its middle, by area the share of the marbles in. After the last one a
 * ring runs from the hole out to the rim and lights every sound ring it passes in its note's colour, for good
 * (`vortexHouseLit()`): the last frame is the whole scale with its hole full, not an empty funnel.
 */
/** How long (ms of simulation time) a struck ring takes to settle, and how much thicker than the look's line it is at the strike. */
export const VORTEX_HOUSE_NOTE_MS = 600;
export const VORTEX_HOUSE_RING_SWELL = 1.6;
/** The pieces a swallowed marble throws. */
export const VORTEX_HOUSE_PIECES = 7;

/** The pitch share of ring `i` of `n` (ring 0, at the rim, is the lowest note). */
export function vortexRingShare(i: number, n: number): number {
  return n > 1 ? Math.max(0, Math.min(1, i / (n - 1))) : 0.5;
}

/** A marble's colour in the house look at radius `r` of the funnel: the ramp by its depth. */
export function vortexHouseColor(field: VortexView["field"], r: number): string {
  return houseNoteColor(vortexDepth(field, r));
}
// --- end plate-redesign ---

export class VortexLayer {
  private bgKey = "";
  private bg: CanvasGradient | null = null;
  private throatKey = "";
  private throat: CanvasGradient | null = null;
  private readonly dash = [0, 0];
  private readonly noDash: number[] = [];
  /** hsla() strings by a numeric key (hue, lightness, alpha in hundredths), so a frame builds no strings once they are cached. */
  private readonly colorCache = new Map<number, string>();
  /** --- funnel-spin --- The perspective view (components/simulator/funnelRenderer.ts). */
  private readonly funnel = new FunnelLayer();

  /**
   * --- funnel-spin --- True while the view is the perspective: the layer draws the marbles itself (`drawBodies()`), not the
   * page's ball pass. --- review fix (funnel-spin) --- And for the ring release from above too: a ring's marbles wear a hue
   * each, more colours than the page's sprite cache holds (SPRITE_CACHE_CAP), which a ring of 360 thrashed on every frame.
   */
  drawsBodies(view: VortexView): boolean {
    return view.funnel.view === "perspective" || view.funnel.release === "rings";
  }
  /** --- funnel-spin --- The perspective's marbles, far to near, and the front lip over them (--- review fix --- or the ring release's from above). */
  drawBodies(ctx: CanvasRenderingContext2D, view: VortexView, opts: VortexRenderOptions) {
    if (view.funnel.view === "perspective") this.funnel.drawBodies(ctx, view, opts);
    else if (houseFrame()) this.drawHouseBodies(ctx, view, opts); // --- plate-redesign ---
    else this.funnel.drawTopBodies(ctx, view, opts);
  }

  // --- plate-redesign ---
  /** The funnel from above in the house look, under the marbles: the turning arms and the rings as guides, a struck ring in its note's colour, the bone rim, the hole. */
  private drawHouseWorld(ctx: CanvasRenderingContext2D, view: VortexView, h: HouseFrame) {
    const f = view.field;
    const { cx, cy, rim, hole } = f;
    const t = view.timeMs / 1000;
    ctx.save();
    ctx.globalAlpha = 1;
    // the arms: logarithmic spirals turning with the marbles, whole lines in the hatch colour under the rings (as dashes in
    // the ghost colour they crossed a dozen rings and read as scratches)
    const turn = view.dir * ARM_SPIN * t;
    const span = ARM_TURNS * TWO_PI * view.dir;
    const ratio = hole / rim;
    ctx.lineCap = "butt";
    ctx.lineWidth = h.hair;
    ctx.strokeStyle = CLIP.hatch;
    ctx.beginPath();
    for (let a = 0; a < ARMS; a++) {
      const base = turn + (a * TWO_PI) / ARMS;
      for (let i = 0; i <= ARM_POINTS; i++) {
        const u = i / ARM_POINTS;
        const r = rim * Math.pow(ratio, u);
        const th = base + span * u;
        if (i === 0) ctx.moveTo(cx + r * Math.cos(th), cy + r * Math.sin(th));
        else ctx.lineTo(cx + r * Math.cos(th), cy + r * Math.sin(th));
      }
    }
    ctx.stroke();
    // the sound rings: guides that wait; a ring a marble sank past is its note, at the look's full weight, and settles; the
    // ring that runs out after the last marble lights them all for good
    for (let i = 0; i < f.ringCount; i++) {
      const struck = houseStruck(view.timeMs - view.ringHitMs[i], VORTEX_HOUSE_NOTE_MS);
      const note = houseNoteColor(vortexRingShare(i, f.ringCount));
      const lit = vortexHouseLit(f, f.rings[i], view.funnel.doneMs, view.timeMs);
      const rest = lit ? h.line : h.hair;
      ctx.lineWidth = struck > 0 ? rest + (h.line * houseSwell(struck, VORTEX_HOUSE_RING_SWELL) - rest) * Math.min(1, 2.5 * struck) : rest;
      ctx.strokeStyle = lit ? note : struck > 0 ? houseSettle(note, h.waiting, struck) : h.waiting;
      ctx.beginPath();
      ctx.arc(cx, cy, f.rings[i], 0, TWO_PI);
      ctx.stroke();
    }
    // the rim: what holds the marbles
    ctx.lineWidth = h.line;
    ctx.strokeStyle = h.color;
    ctx.beginPath();
    ctx.arc(cx, cy, rim, 0, TWO_PI);
    ctx.stroke();
    // the hole: the ground, its lip a bone line that swells flat when it swallows a marble
    const since = view.timeMs - view.lastSwallowMs;
    const pulse = houseStruck(since, 500);
    ctx.fillStyle = h.ground;
    ctx.beginPath();
    ctx.arc(cx, cy, hole, 0, TWO_PI);
    ctx.fill();
    // (the marbles in: the hole fills from its middle, in the colour a marble has at the hole; with the loop on they come
    // back out and nothing fills)
    const fill = view.settings.loop ? 0 : houseShare(view.swallowed, view.slotCount);
    if (fill > 0) drawHouseDisc(ctx, cx, cy, hole * Math.sqrt(fill), houseNoteColor(1));
    ctx.lineWidth = h.hair + (h.line - h.hair) * Math.max(0.35, pulse);
    ctx.strokeStyle = h.color;
    ctx.beginPath();
    ctx.arc(cx, cy, hole + 0.5 * ctx.lineWidth, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  /** Over the marbles in the house look: one 3 px ring round a marble that just played, the last marble's ring out of the hole, a swallowed marble's ring and pieces. */
  private drawHouseEffects(ctx: CanvasRenderingContext2D, view: VortexView, opts: VortexRenderOptions, h: HouseFrame) {
    const f = view.field;
    const { cx, cy, rim, hole } = f;
    const now = view.timeMs;
    for (let s = 0; s < view.slotCount; s++) {
      if (view.slotState[s] !== SLOT_FLYING) continue;
      const age = now - view.slotNoteMs[s];
      if (!(age >= 0 && age < NOTE_PULSE_MS)) continue;
      const size = opts.ballRadius * depthRadiusScale(vortexDepth(f, view.slotR[s]), view.settings.depthScale);
      drawHouseWiden(ctx, view.slotX[s], view.slotY[s], age, 1.3 * size, 3.2 * size, vortexHouseColor(f, view.slotR[s]), h.hair, NOTE_PULSE_MS);
    }
    // (the ring release's last marble down the hole: one bone ring from the hole out to the rim, no flash)
    if (view.funnel.doneMs >= 0) drawHouseWiden(ctx, cx, cy, now - view.funnel.doneMs, hole, hole + VORTEX_HOUSE_RUN * (rim - hole), h.color, h.hair, VORTEX_FINALE_MS);
    const first = Math.max(0, view.splashCount - MAX_SPLASHES);
    const gone = houseNoteColor(1); // (a marble at the hole is at the top of the ramp)
    for (let n = first; n < view.splashCount; n++) {
      const k = n % MAX_SPLASHES;
      const age = now - view.splashMs[k];
      if (!(age >= 0 && age < SPLASH_MS)) continue;
      drawHouseWiden(ctx, cx, cy, age, hole, hole + 0.3 * rim, gone, h.hair, SPLASH_MS);
      drawHousePieces(ctx, view.splashX[k], view.splashY[k], age, VORTEX_HOUSE_PIECES, n, hole + 0.2 * rim, Math.max(4, 0.03 * rim), h.hair, gone, 0, TWO_PI, 0.6 * SPLASH_MS);
    }
  }

  /** The ring release's marbles from above in the house look: flat discs in their note's colour (the ramp by depth). */
  private drawHouseBodies(ctx: CanvasRenderingContext2D, view: VortexView, opts: VortexRenderOptions) {
    const f = view.field;
    if (!(f.rim > 0)) return;
    const depth = view.settings.depthScale;
    ctx.save();
    ctx.globalAlpha = 1;
    for (let s = 0; s < view.slotCount; s++) {
      if (view.slotState[s] !== SLOT_FLYING) continue;
      const struck = houseStruck(view.timeMs - view.slotNoteMs[s], NOTE_PULSE_MS);
      drawHouseDisc(ctx, view.slotX[s], view.slotY[s], Math.max(1, opts.ballRadius * depthRadiusScale(vortexDepth(f, view.slotR[s]), depth)) * houseSwell(struck, 0.35), vortexHouseColor(f, view.slotR[s]));
    }
    ctx.restore();
  }

  /** A ball's colour in the house look where the page's ball pass draws the balls (the stagger release from above): its note's, by its depth. */
  houseBallColor(view: VortexView, x: number, y: number): string {
    return vortexHouseColor(view.field, Math.hypot(x - view.field.cx, y - view.field.cy));
  }
  // --- end plate-redesign ---

  private hsla(h: number, l: number, a: number) {
    const alpha = Math.max(0, Math.min(100, Math.round(100 * a)));
    const key = (Math.round(h) * 101 + Math.round(l)) * 101 + alpha;
    let c = this.colorCache.get(key);
    if (!c) {
      if (this.colorCache.size > 2000) this.colorCache.clear();
      c = `hsla(${Math.round(h)}, 92%, ${Math.round(l)}%, ${(alpha / 100).toFixed(2)})`;
      this.colorCache.set(key, c);
    }
    return c;
  }

  /** Colour of ring `i` at alpha `a`. */
  private ringColor(view: VortexView, i: number, a: number, opts: VortexRenderOptions) {
    return opts.rainbow ? this.hsla(ringHue(i, view.field.ringCount), 62, a) : opts.wallAlpha(a);
  }

  /** The funnel, the whirlpool arms, the rings, the rim and the hole (under the balls). */
  drawWorld(ctx: CanvasRenderingContext2D, view: VortexView, opts: VortexRenderOptions) {
    const f = view.field;
    if (!(f.rim > 0)) return;
    if (view.funnel.view === "perspective") return this.funnel.drawWorld(ctx, view, opts); // --- funnel-spin ---
    const house = houseFrame(); // --- plate-redesign ---
    if (house) return this.drawHouseWorld(ctx, view, house);
    const { cx, cy, rim, hole } = f;
    const t = view.timeMs / 1000;
    ctx.save();
    ctx.globalAlpha = 1;
    // The funnel: lighter at the rim, black in the throat.
    const bgKey = `${cx}|${cy}|${rim}`;
    if (bgKey !== this.bgKey || !this.bg) {
      const g = ctx.createRadialGradient(cx, cy, hole, cx, cy, rim);
      g.addColorStop(0, "rgba(0, 0, 0, 0.95)");
      g.addColorStop(0.35, "rgba(8, 18, 36, 0.8)");
      g.addColorStop(1, "rgba(24, 48, 82, 0.55)");
      this.bg = g;
      this.bgKey = bgKey;
    }
    ctx.fillStyle = this.bg;
    ctx.beginPath();
    ctx.arc(cx, cy, rim, 0, TWO_PI);
    ctx.fill();

    // The whirlpool arms: logarithmic spirals from the rim to the hole, turning with the balls, dashes flowing inward.
    const turn = view.dir * ARM_SPIN * t;
    const span = ARM_TURNS * TWO_PI * view.dir;
    const ratio = hole / rim;
    ctx.lineCap = "round";
    this.dash[0] = Math.max(6, 0.03 * rim);
    this.dash[1] = Math.max(8, 0.045 * rim);
    ctx.setLineDash(this.dash);
    ctx.lineDashOffset = -t * 0.12 * rim;
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass === 0 ? Math.max(4, 0.02 * rim) : Math.max(1.2, 0.006 * rim);
      ctx.strokeStyle = opts.rainbow ? this.hsla(pass === 0 ? 200 : 190, 60, pass === 0 ? 0.07 : 0.28) : opts.wallAlpha(pass === 0 ? 0.06 : 0.22);
      ctx.beginPath();
      for (let a = 0; a < ARMS; a++) {
        const base = turn + (a * TWO_PI) / ARMS;
        for (let i = 0; i <= ARM_POINTS; i++) {
          const u = i / ARM_POINTS;
          const r = rim * Math.pow(ratio, u);
          const th = base + span * u;
          const x = cx + r * Math.cos(th);
          const y = cy + r * Math.sin(th);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }
    ctx.setLineDash(this.noDash);

    // The sound rings, glowing for a moment after a ball sank past.
    const baseWidth = Math.max(1, opts.wallThickness);
    for (let i = 0; i < f.ringCount; i++) {
      const r = f.rings[i];
      const age = view.timeMs - view.ringHitMs[i];
      const flash = age >= 0 && age < RING_FLASH_MS ? 1 - age / RING_FLASH_MS : 0;
      if (flash > 0 && opts.showWallGlow) {
        ctx.lineWidth = baseWidth * (3 + 4 * flash);
        ctx.strokeStyle = this.ringColor(view, i, 0.18 * flash, opts);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.lineWidth = baseWidth * (1 + flash);
      ctx.strokeStyle = this.ringColor(view, i, 0.3 + 0.7 * flash, opts);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TWO_PI);
      ctx.stroke();
    }

    // The rim.
    ctx.lineWidth = baseWidth + 2;
    ctx.strokeStyle = opts.rainbow ? this.hsla(ringHue(0, f.ringCount), 60, 0.9) : opts.wallAlpha(0.9);
    ctx.beginPath();
    ctx.arc(cx, cy, rim, 0, TWO_PI);
    ctx.stroke();

    // The hole: black, with a lime lip that pulses when it swallows a ball.
    const since = view.timeMs - view.lastSwallowMs;
    const pulse = since >= 0 && since < 500 ? 1 - since / 500 : 0;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(cx, cy, hole, 0, TWO_PI);
    ctx.fill();
    ctx.lineWidth = Math.max(2, 0.012 * rim) * (1 + 1.5 * pulse);
    ctx.strokeStyle = `rgba(147, 209, 25, ${(0.55 + 0.45 * pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, hole + 0.5 * ctx.lineWidth, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  /** Over the balls: the darkening throat (depth cue), the note pulses and the splashes. */
  drawEffects(ctx: CanvasRenderingContext2D, view: VortexView, opts: VortexRenderOptions) {
    const f = view.field;
    if (!(f.rim > 0)) return;
    if (view.funnel.view === "perspective") return this.funnel.drawEffects(ctx, view); // --- funnel-spin ---
    const house = houseFrame(); // --- plate-redesign ---
    if (house) return this.drawHouseEffects(ctx, view, opts, house);
    const { cx, cy, rim, hole } = f;
    const now = view.timeMs;
    ctx.save();
    ctx.globalAlpha = 1;
    // The throat: the deeper, the darker (a 3-D-ish funnel).
    const depth = view.settings.depthScale;
    if (depth > 0) {
      const key = `${cx}|${cy}|${rim}|${depth}`;
      if (key !== this.throatKey || !this.throat) {
        const g = ctx.createRadialGradient(cx, cy, hole, cx, cy, 0.6 * rim);
        g.addColorStop(0, `rgba(0, 0, 0, ${(0.6 * depth).toFixed(3)})`);
        g.addColorStop(0.45, `rgba(0, 0, 0, ${(0.25 * depth).toFixed(3)})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        this.throat = g;
        this.throatKey = key;
      }
      ctx.fillStyle = this.throat;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.6 * rim, 0, TWO_PI);
      ctx.fill();
    }
    // A ring of light around a ball that just played its note.
    for (let s = 0; s < view.slotCount; s++) {
      if (view.slotState[s] !== SLOT_FLYING) continue;
      const age = now - view.slotNoteMs[s];
      if (!(age >= 0 && age < NOTE_PULSE_MS)) continue;
      const k = age / NOTE_PULSE_MS;
      const size = opts.ballRadius * depthRadiusScale(vortexDepth(f, view.slotR[s]), view.settings.depthScale);
      ctx.globalAlpha = 0.8 * (1 - k);
      ctx.strokeStyle = view.slotColor[s];
      ctx.lineWidth = 1.5 + 1.5 * (1 - k);
      ctx.beginPath();
      ctx.arc(view.slotX[s], view.slotY[s], size * (1.3 + 1.6 * k), 0, TWO_PI);
      ctx.stroke();
    }
    // --- vortex-finale --- (review fix) the ring release's last marble down the hole: a white flash out of it and a lime shock ring
    const doneAge = view.funnel.doneMs >= 0 ? now - view.funnel.doneMs : -1;
    if (doneAge >= 0 && doneAge < VORTEX_FINALE_MS) {
      const u = doneAge / VORTEX_FINALE_MS;
      const e = easeOut(u);
      ctx.globalAlpha = 0.75 * (1 - u);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy, hole * (1 + 2.5 * e), 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.9 * (1 - u);
      ctx.strokeStyle = "#a3e635";
      ctx.lineWidth = Math.max(2, 0.025 * rim * (1 - 0.6 * u));
      ctx.beginPath();
      ctx.arc(cx, cy, hole + 0.85 * (rim - hole) * e, 0, TWO_PI);
      ctx.stroke();
    }
    // The splashes of swallowed balls: a ripple out of the hole and droplets in the ball's colour.
    const first = Math.max(0, view.splashCount - MAX_SPLASHES);
    for (let n = first; n < view.splashCount; n++) {
      const k = n % MAX_SPLASHES;
      const age = now - view.splashMs[k];
      if (!(age >= 0 && age < SPLASH_MS)) continue;
      const u = age / SPLASH_MS;
      const e = easeOut(u);
      const color = view.splashColor[k];
      ctx.globalAlpha = 0.7 * (1 - u);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, 0.01 * rim) * (1 - 0.7 * u);
      ctx.beginPath();
      ctx.arc(cx, cy, hole + 0.3 * rim * e, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = color;
      const sx = view.splashX[k];
      const sy = view.splashY[k];
      const reach = hole + 0.22 * rim;
      const spin = splashTurn(n);
      const drop = Math.max(1.2, 0.009 * rim) * (1 - 0.8 * u);
      ctx.globalAlpha = 0.9 * (1 - u);
      ctx.beginPath();
      for (let j = 0; j < DROPLETS; j++) {
        const a = spin + (j * TWO_PI) / DROPLETS;
        const d = reach * e * (0.55 + 0.45 * ((j * 7) % DROPLETS) / DROPLETS);
        const x = sx + d * Math.cos(a);
        const y = sy + d * Math.sin(a);
        ctx.moveTo(x + drop, y);
        ctx.arc(x, y, drop, 0, TWO_PI);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Screen space: the title and the swallowed counter in the top-left corner of the square the recorder crops to (the
   * funnel is round, the corners are free); `inset` moves it below the page's buttons over a nearly square canvas.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: VortexView, labels: VortexLabels, inset = 0, hud = false /* --- funnel-spin --- (the loop HUD is on) */) {
    const f = view.field;
    if (!(f.size > 0) || houseFrame()) return; // --- plate-redesign --- (the house look: the count is the head block's, the canvas hands it over)
    // --- funnel-spin --- the ring release: its own title and lap readout (none with the loop HUD, which carries them)
    if (view.funnel.release === "rings") return this.funnel.drawOverlay(ctx, view, { title: labels.funnelTitle ?? DEFAULT_VORTEX_LABELS.funnelTitle ?? "", lapTime: labels.lapTime ?? DEFAULT_VORTEX_LABELS.lapTime ?? String }, inset, hud);
    const left = f.cx - f.size / 2 + 0.035 * f.size;
    const top = f.cy - f.size / 2 + 0.03 * f.size + inset;
    const fs = Math.max(11, 0.03 * f.size);
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = textFont(Number(fs.toFixed(1)), 700); // --- plate-redesign --- (the shared type)
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText(labels.title, left, top + 0.6 * fs);
    ctx.font = textFont(Number((0.8 * fs).toFixed(1)), 700);
    ctx.fillStyle = "#93d119";
    ctx.fillText(view.settings.loop ? labels.pews(view.swallowed) : labels.swallowed(view.swallowed, view.slotCount), left, top + 1.85 * fs);
    ctx.restore();
  }
}

/** The data-vortex-* attributes the canvas mirrors for tools and the smoke test. */
export const VORTEX_DATA_KEYS = ["vortexBalls", "vortexEntered", "vortexSwallowed", "vortexInFlight", "vortexNotes", "vortexChords", "vortexRings", "vortexDeepest", "vortexLoop", "vortexTempo", "vortexDepth", "vortexAllSwallowed", "vortexFinished", "vortexFinishedMs"];
// --- funnel-spin --- the ring release and the perspective view (data-vortex-release, -view, -waves, -cycle…)
export const FUNNEL_DATA_KEYS = ["vortexRelease", "vortexView", "vortexElevation", "vortexWaves", "vortexWaveSizes", "vortexCycle", "vortexSeams", "vortexNextSeamMs", "vortexRefills", "vortexLastRefillMs", "vortexCycleSwallowed", "vortexFirstCycleSwallowed", "vortexLapChimes", "vortexWashes", "vortexLastWashMs", "vortexKicks", "vortexBedChords", "vortexHiss", "vortexLapSec", "vortexDescent", "vortexLapGain", "vortexFrameScale", "vortexSounds", "vortexTimeMs", "vortexDoneMs" /* --- vortex-finale --- */];
VORTEX_DATA_KEYS.push(...FUNNEL_DATA_KEYS);

export function writeVortexDataset(view: VortexView, set: (key: string, value: string) => void) {
  set("vortexBalls", String(view.slotCount));
  set("vortexEntered", String(view.entered));
  set("vortexSwallowed", String(view.swallowed));
  set("vortexInFlight", String(view.inFlight));
  set("vortexNotes", String(view.notes));
  set("vortexChords", String(view.chords));
  set("vortexRings", String(view.field.ringCount));
  set("vortexDeepest", String(view.deepestRing));
  set("vortexLoop", view.settings.loop ? "1" : "0");
  set("vortexTempo", view.tempo.toFixed(3));
  set("vortexDepth", String(view.settings.depthScale));
  set("vortexAllSwallowed", view.allSwallowed ? "1" : "0");
  set("vortexFinished", view.finished ? "1" : "0");
  set("vortexFinishedMs", String(Math.round(view.finishedMs)));
  // --- funnel-spin ---
  const fv = view.funnel;
  set("vortexRelease", fv.release);
  set("vortexView", fv.view);
  set("vortexElevation", String(fv.elevation));
  set("vortexWaves", String(fv.release === "rings" ? fv.waveCount : 0));
  let sizes = "";
  for (let k = 0; k < (fv.release === "rings" ? fv.waveCount : 0); k++) sizes += (k > 0 ? "," : "") + fv.waveSize[k];
  set("vortexWaveSizes", sizes);
  set("vortexCycle", Number.isFinite(fv.cycleSec) && fv.release === "rings" ? fv.cycleSec.toFixed(4) : "");
  set("vortexSeams", String(fv.seams));
  set("vortexNextSeamMs", String(Math.round(fv.nextSeamMs)));
  set("vortexRefills", String(fv.refills));
  set("vortexLastRefillMs", String(Math.round(fv.lastRefillMs)));
  set("vortexCycleSwallowed", String(fv.cycleSwallowed));
  set("vortexFirstCycleSwallowed", String(fv.firstCycleSwallowed));
  set("vortexLapChimes", String(fv.lapChimes));
  set("vortexWashes", String(fv.washes));
  set("vortexLastWashMs", String(Math.round(fv.lastWashMs)));
  set("vortexKicks", String(fv.kicks));
  set("vortexBedChords", String(fv.bedChords));
  set("vortexHiss", fv.hiss.toFixed(3));
  set("vortexLapSec", Number.isFinite(fv.lapSec) ? fv.lapSec.toFixed(3) : "");
  set("vortexDescent", Number.isFinite(fv.descentSec) ? fv.descentSec.toFixed(4) : "");
  set("vortexLapGain", fv.lapGain.toFixed(3));
  set("vortexFrameScale", fv.frame.scale.toFixed(4));
  set("vortexSounds", String(fv.sounds));
  set("vortexTimeMs", String(Math.round(view.timeMs)));
  set("vortexDoneMs", String(Math.round(fv.doneMs))); // --- vortex-finale --- (review fix) the ring release's last marble down (−1: not yet)
}
