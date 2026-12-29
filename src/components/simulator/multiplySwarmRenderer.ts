import type { Ball } from "@/lib/physics/types";
import type { MultiplyView } from "@/lib/physics/modes/multiply";
import type { PhysicsConfig } from "@/lib/physics/types"; // --- plate-redesign ---
import { swarmLimitOf } from "@/lib/physics/growthCaps"; // --- plate-redesign ---
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { clipFont } from "./clipType"; // --- plate-redesign --- (the clip's faces)
import { drawHouseRing, houseFrame, houseRingReach } from "./ringHouseRenderer"; // --- plate-redesign ---

/*
 * --- multiply-race --- Multiply's look (lib/physics/modes/multiply.ts keeps the view; draw only, every run): the swarm in
 * colours by generation – the start ball in its own colour, its children cyan, theirs lime, then yellow, orange, pink … –
 * the ring's inside washed in the newest generation's colour as the swarm grows, a meter round the ring on a doubling scale
 * (every doubling the same step, a tick at 2, 4, 8 … up to the Swarm Limit) with a halo round the ring as the swarm doubles,
 * the count in big digits in the middle that pops
 * with a "×2" at every doubling, a flash where a ball leaves the ring, and – a race that reached its limit – the ring's white
 * flash and a shockwave under the end banner (Canvas.tsx draws the banner). Everything comes from the view and the
 * simulation clock: a frame is the same live, in the fast export and in the Windows app's render queue. No list grows here:
 * the doubling ticks are at most log2 of the limit (a 1,000,000-ball limit: 20).
 *
 * --- plate-redesign --- In the house look (ringHouseRenderer.ts `houseFrame()`) the swarm is one colour, the ball's own: no
 * generation colours, no wash, no halo. The meter is a 3 px guide round the ring with what is reached in the wall colour, an
 * escape and a full swarm throw one 3 px ring each, and the count is the head block's numeral (Canvas.tsx hands it over):
 * `drawCount()` draws nothing there.
 */

/** The generations' colours after the start ball's own (cycled past the eighth). */
export const SWARM_PALETTE: readonly string[] = ["#22d3ee", "#a3e635", "#facc15", "#fb923c", "#f472b6", "#a78bfa", "#60a5fa", "#34d399"];
/** How long a doubling's pop, an escape's flash and a full swarm's burst last (simulation ms). */
export const DOUBLE_POP_MS = 650;
export const ESCAPE_FLASH_MS = 450;
export const FULL_BURST_MS = 1300;
/** The ring's wash: the newest generation's colour at this alpha with one ball and at the top one at the limit. */
export const SWARM_WASH_MIN = 0.1;
export const SWARM_WASH_MAX = 0.3;
/** The halo round the ring at the limit (none with one ball). */
export const SWARM_HALO_MAX = 0.28;
/** The meter's line width as a share of the ring's radius. */
const METER_WIDTH = 0.035;
/** The most doubling ticks drawn (a limit past 2^24 draws the first 24). */
const MAX_TICKS = 24;

/** The colour of generation `gen`: the start ball's own (`base`), then the palette. */
export function generationColor(gen: number, base: string): string {
  if (!(gen >= 1)) return base;
  return SWARM_PALETTE[(Math.floor(gen) - 1) % SWARM_PALETTE.length];
}

/** The meter's share, 0–1: log2(count) / log2(limit) – every doubling the same step (0 without a finite limit above 1). */
export function swarmShare(count: number, limit: number): number {
  if (!(limit > 1) || !Number.isFinite(limit) || !(count >= 1)) return 0;
  return Math.min(1, Math.log2(count) / Math.log2(limit));
}

/**
 * --- plate-redesign --- The view with the limit of the run to come: the mode writes it at its first step, so before the
 * start the counter said "1" for "1 / 200" and the question beside it went from one line to two as the run began. For the
 * house look (an older look draws its first frame as before). A run with No limits on may have none, and says none.
 */
export function restingSwarm(view: MultiplyView, config: Partial<Pick<PhysicsConfig, "swarmLimit" | "unlimited">>): MultiplyView {
  return view.timeMs > 0 || view.count > 0 || Number.isFinite(view.limit) || config.unlimited ? view : { ...view, limit: swarmLimitOf(config) };
}

/** A doubling's pop `ageMs` after it: the count's scale (1.35 → 1). */
export function doublePopScale(ageMs: number): number {
  if (!(ageMs >= 0) || ageMs >= DOUBLE_POP_MS) return 1;
  const k = 1 - ageMs / DOUBLE_POP_MS;
  return 1 + 0.35 * k * k;
}

export class SwarmLayer {
  /** A ball's colour: its generation's (the canvas asks only when no team colour applies: a roster's teams keep theirs). */
  colorOf(ball: Ball, view: MultiplyView): string {
    if (houseFrame()) return ball.color; // --- plate-redesign --- (one subject, one colour)
    return generationColor(view.genOf.get(ball.id) ?? 0, ball.color);
  }

  /** Under the balls: the ring's wash and the doubling meter round it. `base` is the start ball's colour. */
  drawWorld(ctx: CanvasRenderingContext2D, view: MultiplyView, cx: number, cy: number, R: number, base: string) {
    if (!(R > 0)) return;
    const color = generationColor(view.topGen, base);
    const share = swarmShare(view.count, view.limit);
    // --- plate-redesign --- the house look: the meter alone, a 3 px guide with what is reached in the wall colour
    const house = houseFrame();
    if (house) {
      if (!(Number.isFinite(view.limit) && view.limit > 1)) return;
      const mr = R + house.line + 2 * house.hair;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.lineCap = "butt";
      ctx.globalAlpha = 1;
      ctx.lineWidth = house.hair;
      ctx.strokeStyle = CLIP.ghost;
      ctx.beginPath();
      ctx.arc(cx, cy, mr, 0, Math.PI * 2);
      ctx.stroke();
      if (share > 0) {
        ctx.strokeStyle = house.color;
        ctx.lineWidth = Math.max(house.hair, 0.5 * house.line);
        ctx.beginPath();
        ctx.arc(cx, cy, mr, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * share);
        ctx.stroke();
      }
      const steps = Math.log2(view.limit);
      const ticks = Math.min(MAX_TICKS, Math.floor(steps));
      ctx.lineWidth = house.hair;
      for (let k = 1; k <= ticks; k++) {
        const a = -Math.PI / 2 + (2 * Math.PI * k) / steps;
        ctx.strokeStyle = view.count >= Math.pow(2, k) ? house.color : CLIP.ghost;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (mr - house.line), cy + Math.sin(a) * (mr - house.line));
        ctx.lineTo(cx + Math.cos(a) * (mr + house.line), cy + Math.sin(a) * (mr + house.line));
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    ctx.save();
    // the halo round the ring, stronger as the swarm doubles (one gradient a frame: the colour moves with the generations)
    if (share > 0.02 && typeof ctx.createRadialGradient === "function") {
      const halo = ctx.createRadialGradient(cx, cy, R, cx, cy, 1.45 * R);
      halo.addColorStop(0, color);
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = SWARM_HALO_MAX * share;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.45 * R, 0, Math.PI * 2);
      ctx.arc(cx, cy, R, 0, Math.PI * 2, true);
      ctx.fill();
    }
    ctx.globalAlpha = SWARM_WASH_MIN + (SWARM_WASH_MAX - SWARM_WASH_MIN) * share;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    if (Number.isFinite(view.limit) && view.limit > 1) {
      const lw = Math.max(2, METER_WIDTH * R);
      const mr = R + 1.1 * lw;
      ctx.lineCap = "round";
      ctx.lineWidth = lw;
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, mr, 0, Math.PI * 2);
      ctx.stroke();
      if (share > 0) {
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(cx, cy, mr, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * share);
        ctx.stroke();
      }
      // a tick at every doubling (2, 4, 8 …), bright once the swarm passed it
      const steps = Math.log2(view.limit);
      const ticks = Math.min(MAX_TICKS, Math.floor(steps));
      ctx.lineCap = "butt";
      ctx.lineWidth = Math.max(1.5, 0.35 * lw);
      for (let k = 1; k <= ticks; k++) {
        const a = -Math.PI / 2 + (2 * Math.PI * k) / steps;
        const reached = view.count >= Math.pow(2, k);
        ctx.globalAlpha = reached ? 0.95 : 0.35;
        ctx.strokeStyle = reached ? "#ffffff" : color;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (mr - 0.9 * lw), cy + Math.sin(a) * (mr - 0.9 * lw));
        ctx.lineTo(cx + Math.cos(a) * (mr + 0.9 * lw), cy + Math.sin(a) * (mr + 0.9 * lw));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Over the balls: an escape's flash where it left the ring, the count in the middle with its "×2" pop (hidden under a race's
   * end banner; at least `ballsNow`, the balls on the field), and a full swarm's burst – the ring flashing white and a shockwave.
   * `withCount` false leaves the count out (--- review fix (B5) --- the canvas draws it with `drawCount()` over the confetti).
   */
  drawEffects(ctx: CanvasRenderingContext2D, view: MultiplyView, cx: number, cy: number, R: number, base: string, ballsNow = 0, withCount = true) {
    if (!(R > 0)) return;
    const now = view.timeMs;
    const color = generationColor(view.topGen, base);
    // --- plate-redesign --- the house look: one 3 px ring where a ball left, one from the ring when the swarm is full,
    // each only as wide as the picture has room for (the frame's edge cuts neither)
    const house = houseFrame();
    if (house) {
      if (view.escapeMs >= 0) drawHouseRing(ctx, view.escapeX, view.escapeY, 0.04 * R, houseRingReach(view.escapeX, view.escapeY, 0.04 * R, 0.3 * R, cx, cy, house), (now - view.escapeMs) / ESCAPE_FLASH_MS, house);
      if (view.fullMs >= 0) drawHouseRing(ctx, cx, cy, R, houseRingReach(cx, cy, R, 1.5 * R, cx, cy, house), (now - view.fullMs) / FULL_BURST_MS, house);
      return;
    }
    ctx.save();
    // the escape's flash: a ring opening where the ball left, in the new generation's colour
    const ea = now - view.escapeMs;
    if (view.escapeMs >= 0 && ea >= 0 && ea < ESCAPE_FLASH_MS) {
      const p = ea / ESCAPE_FLASH_MS;
      ctx.globalAlpha = 0.9 * (1 - p);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, 0.02 * R * (1 - p) + 1);
      ctx.beginPath();
      ctx.arc(view.escapeX, view.escapeY, 0.06 * R + 0.22 * R * p, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (withCount) this.drawCount(ctx, view, cx, cy, R, base, ballsNow);
    // a race's full swarm: the ring flashes white and a shockwave leaves it
    const fa = now - view.fullMs;
    if (view.fullMs >= 0 && fa >= 0 && fa < FULL_BURST_MS) {
      const p = fa / FULL_BURST_MS;
      if (p < 0.3) {
        ctx.globalAlpha = 0.5 * (1 - p / 0.3);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.02, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const lag of [0, 0.2]) {
        const q = (p - lag) / (1 - lag);
        if (q <= 0) continue;
        const e = 1 - (1 - q) * (1 - q) * (1 - q);
        ctx.globalAlpha = 0.85 * (1 - q);
        ctx.strokeStyle = lag === 0 ? "#ffffff" : color;
        ctx.lineWidth = Math.max(2, (0.06 - 0.04 * e) * R);
        ctx.beginPath();
        ctx.arc(cx, cy, R * (1 + 0.6 * e), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * The count: big digits in the middle, popping at every doubling, with its "×2" (hidden under a race's end banner). --- review
   * fix (B5) --- white digits on a soft dark disc, the newest generation's colour as their outline and the "×2": the canvas draws
   * it after the particles, so an escape's confetti at the centre and the new balls under it never hide it.
   */
  drawCount(ctx: CanvasRenderingContext2D, view: MultiplyView, cx: number, cy: number, R: number, base: string, ballsNow = 0) {
    if (!(R > 0) || view.fullMs >= 0 || houseFrame() /* --- plate-redesign --- (the count is the head block's) */) return;
    const now = view.timeMs;
    const color = generationColor(view.topGen, base);
    const pop = view.doubledMs >= 0 ? doublePopScale(now - view.doubledMs) : 1;
    const fs = Math.max(16, 0.34 * R) * pop;
    const text = String(Math.floor(Math.max(view.count, ballsNow))); // (before the first step the view has not counted the start ball yet)
    ctx.save();
    // the disc: a soft shade a little wider than the digits (one gradient a frame)
    const dr = 0.42 * fs + 0.2 * fs * Math.max(0, text.length - 1);
    if (typeof ctx.createRadialGradient === "function") {
      const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, dr);
      shade.addColorStop(0, "rgba(0, 0, 0, 0.55)");
      shade.addColorStop(0.65, "rgba(0, 0, 0, 0.4)");
      shade.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(cx, cy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = clipFont(Math.round(fs), 700); // --- plate-redesign ---
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = Math.max(4, 0.14 * fs);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
    ctx.strokeText(text, cx, cy);
    ctx.lineWidth = Math.max(2, 0.06 * fs);
    ctx.strokeStyle = color;
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, cx, cy);
    const da = now - view.doubledMs;
    if (view.doubledMs >= 0 && da >= 0 && da < DOUBLE_POP_MS && view.doubled >= 2) {
      const k = da / DOUBLE_POP_MS;
      const small = Math.max(12, 0.13 * R);
      ctx.font = clipFont(Math.round(small), 700); // --- plate-redesign ---
      ctx.globalAlpha = 0.95 * (1 - k);
      ctx.lineWidth = Math.max(2, 0.12 * small);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
      const y = cy - 0.62 * fs - 0.25 * R * k;
      ctx.strokeText("×2", cx, y);
      ctx.fillStyle = color;
      ctx.fillText("×2", cx, y);
    }
    ctx.restore();
  }
}

/** The data-swarm-* attributes (Canvas.tsx writes them in Multiply and removes them in every other mode). */
export const SWARM_DATA_KEYS = ["swarmCount", "swarmLimit", "swarmEscapes", "swarmTopGen", "swarmRace", "swarmFull"] as const;

/** The data-swarm-* attributes the smoke test and tools read (Canvas.tsx writes them in Multiply). */
export function writeSwarmDataset(view: MultiplyView, set: (key: string, value: string) => void) {
  set("swarmCount", String(view.count));
  set("swarmLimit", Number.isFinite(view.limit) ? String(view.limit) : "");
  set("swarmEscapes", String(view.escapes));
  set("swarmTopGen", String(view.topGen));
  set("swarmRace", view.race ? "1" : "0");
  set("swarmFull", view.fullMs >= 0 ? (view.fullMs / 1000).toFixed(3) : "");
}
