import { MAX_SPLASHES, SLOT_FLYING, depthRadiusScale, vortexDepth, type VortexView } from "@/lib/physics/modes/vortex";
import { funnelDepthKey, funnelDrawOrder, funnelZ, projectFunnel, type FunnelFrame } from "@/lib/physics/funnelSpin";
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign ---
import { textFont } from "./clipType"; // --- plate-redesign --- (the shared type)
import { drawHouseDisc, houseNoteColor, houseSettle, houseShare, houseStruck, houseSwell, houseWiden } from "./houseEvents"; // --- plate-redesign ---
import { houseFrame } from "./ringHouseRenderer"; // --- plate-redesign ---

/*
 * --- funnel-spin --- The Sound Vortex in perspective (components/simulator/vortexRenderer.ts hands its layer's calls here while
 * the view is "perspective"): the funnel the loop clip shows, seen from the camera elevation – a translucent navy surface of
 * revolution z(r) = −depth · 0.2 · R · (R / r − 1) (#1a2a55 at 40 %), a faint mesh of rings (the sound rings, flashing as a ring
 * of marbles sinks past) and spokes, the spout narrowing to a dark elliptical hole, the pale 1.5 px rim (#9fb3e0) – and the
 * marbles as glossy spheres in their colours, depth-sorted far to near (`funnelDrawOrder()`), every one behind the front lip,
 * which is stroked last. Everything is projected at draw time from the marbles' (r, θ), so a live change of the camera moves
 * them while the run is paused; the outline and the spokes are cached while the layout stays put (no allocation per frame
 * besides the sort's comparator call).
 *
 * The ring release's overlay (both views): with the loop HUD off, its title and the optional lap readout in the corner of the
 * square (with the HUD on, the HUD carries them).
 *
 * --- review fix (funnel-spin) --- The ring release from above (`drawTopBodies()`): the same glossy marbles at their top-view
 * places and sizes (the Ball Size times the depth cue). A ring's marbles each wear their own hue, so the page's ball pass – one
 * cached sprite per colour and size, SPRITE_CACHE_CAP (64) of them – re-created a sprite and its gradient for most marbles of
 * a ring of more than 64 on every frame (the Galaxy preset's 360: a fraction of the frame rate); drawn here, a marble costs a
 * few path fills and nothing is allocated.
 */

/** The funnel's look. */
export const FUNNEL_FILL = "rgba(26, 42, 85, 0.4)";
export const FUNNEL_MESH = "rgba(159, 179, 224, 0.13)";
export const FUNNEL_RIM = "#9fb3e0";
export const FUNNEL_HOLE = "#03050c";
/** Spokes of the mesh and the points along each (and along the outline). */
const SPOKES = 24;
const SPOKE_POINTS = 28;
const OUTLINE_POINTS = 96;
const TWO_PI = Math.PI * 2;
/** How long (ms) a mesh ring glows after a ring of marbles sank past it. */
const RING_FLASH_MS = 380;
// --- plate-redesign --- (the house look's struck ring, as from above: vortexRenderer.ts VORTEX_HOUSE_NOTE_MS and VORTEX_HOUSE_RING_SWELL)
const HOUSE_RING_MS = 600;
const HOUSE_RING_SWELL = 1.6;
/** The ring that runs out of the hole after the last marble (vortexRenderer.ts VORTEX_FINALE_MS long): to this share of the way to the rim. */
export const VORTEX_HOUSE_RUN = 0.9;
const HOUSE_RUN_MS = 1200;

/** Whether that ring (it starts at `doneMs`; under 0: not yet) has passed the sound ring at radius `r` by `nowMs`: from then on the sound ring stays lit. */
export function vortexHouseLit(field: Pick<VortexView["field"], "rim" | "hole">, r: number, doneMs: number, nowMs: number): boolean {
  if (!(doneMs >= 0) || !(nowMs >= doneMs)) return false;
  const run = houseWiden(nowMs - doneMs, field.hole, field.hole + VORTEX_HOUSE_RUN * (field.rim - field.hole), HOUSE_RUN_MS);
  return run === null || run.r >= r;
}
const SPLASH_MS = 900;

export interface FunnelRenderOptions {
  /** The Ball Size (px): a marble's radius is this times the fit. */
  ballRadius: number;
  wallThickness: number;
}

export interface FunnelLabels {
  /** The ring release's title ("why marbles speed up in a funnel"). */
  title: string;
  /** "lap 1.23 s" */
  lapTime: (seconds: string) => string;
}

/** A marble as a glossy sphere: its colour, a faint dark outline, a soft highlight and a specular dot (no allocation). */
function glossyMarble(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TWO_PI);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
  ctx.beginPath();
  ctx.arc(x - 0.3 * radius, y - 0.3 * radius, 0.5 * radius, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.beginPath();
  ctx.arc(x - 0.38 * radius, y - 0.4 * radius, 0.18 * radius, 0, TWO_PI);
  ctx.fill();
}

export class FunnelLayer {
  private key = "";
  /** The outline: the rim's far arc (top) and the lower envelope, as x, y pairs; the spokes' points. */
  private readonly top = new Float64Array(2 * (OUTLINE_POINTS + 1));
  private readonly bottom = new Float64Array(2 * (OUTLINE_POINTS + 1));
  private readonly spokes = new Float64Array(2 * SPOKES * (SPOKE_POINTS + 1));
  private keys = new Float64Array(64);
  private order = new Int32Array(64);
  private slots = new Int32Array(64);
  private readonly p = { x: 0, y: 0 };

  /** The cached outline and spokes for the frame (recomputed when it changes). */
  private layout(frame: FunnelFrame) {
    const key = `${frame.cx}|${frame.cy0}|${frame.scale}|${frame.sinE}|${frame.cosE}|${frame.rim}|${frame.hole}|${frame.depth}`;
    if (key === this.key) return;
    this.key = key;
    const { rim, hole } = frame;
    const s = frame.scale;
    const sinE = Math.abs(frame.sinE);
    // the rim's far arc along the top, and the lower envelope of every level's ellipse (sampled down to the hole)
    for (let i = 0; i <= OUTLINE_POINTS; i++) {
      const u = -1 + (2 * i) / OUTLINE_POINTS;
      const dx = u * rim;
      this.top[2 * i] = frame.cx + s * dx;
      this.top[2 * i + 1] = frame.cy0 - s * Math.sqrt(Math.max(0, rim * rim - dx * dx)) * sinE;
      let low = -Infinity;
      for (let j = 0; j <= SPOKE_POINTS; j++) {
        const r = rim * Math.pow(hole / rim, j / SPOKE_POINTS);
        if (r < Math.abs(dx)) break;
        const y = Math.sqrt(Math.max(0, r * r - dx * dx)) * sinE - funnelZ(frame, r) * frame.cosE;
        if (y > low) low = y;
      }
      this.bottom[2 * i] = frame.cx + s * dx;
      this.bottom[2 * i + 1] = frame.cy0 + s * (Number.isFinite(low) ? low : 0);
    }
    // the spokes: from the rim down to the hole, geometric in r (denser by the spout)
    for (let k = 0; k < SPOKES; k++) {
      const th = (k * TWO_PI) / SPOKES;
      for (let j = 0; j <= SPOKE_POINTS; j++) {
        const r = rim * Math.pow(hole / rim, j / SPOKE_POINTS);
        projectFunnel(frame, r, th, this.p);
        const at = 2 * (k * (SPOKE_POINTS + 1) + j);
        this.spokes[at] = this.p.x;
        this.spokes[at + 1] = this.p.y;
      }
    }
  }

  /** The level ellipse of radius `r`: its centre's y, its radii (screen px). */
  private ellipseAt(ctx: CanvasRenderingContext2D, frame: FunnelFrame, r: number, start = 0, end = TWO_PI) {
    const cy = frame.cy0 - frame.scale * funnelZ(frame, r) * frame.cosE;
    const rx = Math.max(0.01, frame.scale * r);
    const ry = Math.max(0.01, frame.scale * r * Math.abs(frame.sinE));
    ctx.ellipse(frame.cx, cy, rx, ry, 0, start, end);
  }

  /** Under the marbles: the surface, the mesh, the hole and the rim's far half. */
  drawWorld(ctx: CanvasRenderingContext2D, view: VortexView, opts: FunnelRenderOptions) {
    const frame = view.funnel.frame;
    if (!(frame.rim > 0)) return;
    this.layout(frame);
    // --- plate-redesign --- the house look: no surface (one flat ground), the spokes and the rings 3 px guides, a struck
    // ring in its note's colour at the look's full weight, the hole the ground with a bone lip, the rim a bone line
    const house = houseFrame();
    ctx.save();
    ctx.globalAlpha = 1;
    if (!house) {
      // the translucent surface
      ctx.fillStyle = FUNNEL_FILL;
      ctx.beginPath();
      for (let i = 0; i <= OUTLINE_POINTS; i++) {
        if (i === 0) ctx.moveTo(this.top[0], this.top[1]);
        else ctx.lineTo(this.top[2 * i], this.top[2 * i + 1]);
      }
      for (let i = OUTLINE_POINTS; i >= 0; i--) ctx.lineTo(this.bottom[2 * i], this.bottom[2 * i + 1]);
      ctx.closePath();
      ctx.fill();
    }
    // the mesh: the spokes, then the sound rings (a ring glows a moment after a ring of marbles sank past it)
    ctx.lineWidth = house ? house.hair : 1;
    ctx.strokeStyle = house ? CLIP.hatch : FUNNEL_MESH;
    ctx.beginPath();
    for (let k = 0; k < SPOKES; k++) {
      for (let j = 0; j <= SPOKE_POINTS; j++) {
        const at = 2 * (k * (SPOKE_POINTS + 1) + j);
        if (j === 0) ctx.moveTo(this.spokes[at], this.spokes[at + 1]);
        else ctx.lineTo(this.spokes[at], this.spokes[at + 1]);
      }
    }
    ctx.stroke();
    const f = view.field;
    for (let i = 0; i < f.ringCount; i++) {
      const age = view.timeMs - view.ringHitMs[i];
      const flash = age >= 0 && age < RING_FLASH_MS ? 1 - age / RING_FLASH_MS : 0;
      if (house) {
        const struck = houseStruck(age, HOUSE_RING_MS);
        const note = houseNoteColor(f.ringCount > 1 ? i / (f.ringCount - 1) : 0.5);
        const lit = vortexHouseLit(f, f.rings[i], view.funnel.doneMs, view.timeMs);
        const rest = lit ? house.line : house.hair;
        ctx.lineWidth = struck > 0 ? rest + (house.line * houseSwell(struck, HOUSE_RING_SWELL) - rest) * Math.min(1, 2.5 * struck) : rest;
        ctx.strokeStyle = lit ? note : struck > 0 ? houseSettle(note, CLIP.ghost, struck) : CLIP.ghost;
      } else {
        ctx.lineWidth = 1 + 1.5 * flash;
        ctx.strokeStyle = flash > 0 ? `rgba(159, 179, 224, ${(0.13 + 0.5 * flash).toFixed(2)})` : FUNNEL_MESH;
      }
      ctx.beginPath();
      this.ellipseAt(ctx, frame, f.rings[i]);
      ctx.stroke();
    }
    // the hole: dark, its lip lime for a moment when it swallows a marble
    ctx.fillStyle = house ? house.ground : FUNNEL_HOLE;
    ctx.beginPath();
    this.ellipseAt(ctx, frame, frame.hole);
    ctx.fill();
    // --- plate-redesign --- (the marbles in stay in the picture: the hole fills from its middle, by area their share of
    // all of them, in the colour a marble has at the hole; with the loop on they come back out and nothing fills)
    const filled = house && !view.settings.loop ? houseShare(view.swallowed, view.slotCount) : 0;
    if (filled > 0) {
      const k = Math.sqrt(filled);
      ctx.fillStyle = houseNoteColor(1);
      ctx.beginPath();
      ctx.ellipse(frame.cx, frame.cy0 - frame.scale * funnelZ(frame, frame.hole) * frame.cosE, Math.max(0.01, frame.scale * frame.hole * k), Math.max(0.01, frame.scale * frame.hole * k * Math.abs(frame.sinE)), 0, 0, TWO_PI);
      ctx.fill();
    }
    const since = view.timeMs - view.lastSwallowMs;
    const pulse = since >= 0 && since < 500 ? 1 - since / 500 : 0;
    ctx.lineWidth = house ? house.hair + (house.line - house.hair) * pulse : 1.5 + 1.5 * pulse;
    ctx.strokeStyle = house ? house.color : pulse > 0 ? `rgba(147, 209, 25, ${(0.4 + 0.6 * pulse).toFixed(2)})` : "rgba(159, 179, 224, 0.35)";
    ctx.beginPath();
    this.ellipseAt(ctx, frame, frame.hole);
    ctx.stroke();
    // the rim's far half (the near half – the front lip – is stroked over the marbles)
    ctx.lineWidth = house ? house.line : Math.max(1.5, 0.75 * opts.wallThickness);
    ctx.strokeStyle = house ? house.color : FUNNEL_RIM;
    ctx.beginPath();
    this.ellipseAt(ctx, frame, frame.rim, frame.sinE >= 0 ? Math.PI : 0, frame.sinE >= 0 ? TWO_PI : Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  /** The marbles in the funnel as glossy spheres, far to near, then the front lip over them. */
  drawBodies(ctx: CanvasRenderingContext2D, view: VortexView, opts: FunnelRenderOptions) {
    const frame = view.funnel.frame;
    if (!(frame.rim > 0)) return;
    const n = view.slotCount;
    if (this.keys.length < n) {
      const size = Math.max(n, 2 * this.keys.length);
      this.keys = new Float64Array(size);
      this.order = new Int32Array(size);
      this.slots = new Int32Array(size);
    }
    let count = 0;
    for (let s = 0; s < n; s++) {
      if (view.slotState[s] !== SLOT_FLYING) continue;
      this.slots[count] = s;
      this.keys[count] = funnelDepthKey(frame, view.slotR[s], view.slotTheta[s]);
      count++;
    }
    const drawn = funnelDrawOrder(this.keys, count, this.order);
    const radius = Math.max(1, opts.ballRadius * frame.scale);
    const house = houseFrame(); // --- plate-redesign --- (flat discs in their note's colour: the ramp by depth; a bone lip)
    ctx.save();
    ctx.globalAlpha = 1;
    for (let i = 0; i < drawn; i++) {
      const s = this.slots[this.order[i]];
      projectFunnel(frame, view.slotR[s], view.slotTheta[s], this.p);
      if (house) drawHouseDisc(ctx, this.p.x, this.p.y, radius, houseNoteColor(vortexDepth(view.field, view.slotR[s])));
      else glossyMarble(ctx, this.p.x, this.p.y, radius, view.slotColor[s]);
    }
    // the front lip: every marble is inside the funnel, behind it
    ctx.lineWidth = house ? house.line : Math.max(1.5, 0.75 * opts.wallThickness);
    ctx.strokeStyle = house ? house.color : FUNNEL_RIM;
    ctx.beginPath();
    this.ellipseAt(ctx, frame, frame.rim, frame.sinE >= 0 ? 0 : Math.PI, frame.sinE >= 0 ? Math.PI : TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * --- review fix (funnel-spin) --- The ring release from above: every marble in the funnel as a glossy sphere at its place on
   * the screen, sized as the run sizes its ball (the Ball Size times the depth cue), in slot order – the earlier, deeper waves
   * first, so the newer rings above them sit on top. (No faces, emoji, trails or glow: the marbles are the funnel's, as in the
   * perspective.)
   */
  drawTopBodies(ctx: CanvasRenderingContext2D, view: VortexView, opts: FunnelRenderOptions) {
    const f = view.field;
    if (!(f.rim > 0)) return;
    const depth = view.settings.depthScale;
    ctx.save();
    ctx.globalAlpha = 1;
    for (let s = 0; s < view.slotCount; s++) {
      if (view.slotState[s] !== SLOT_FLYING) continue;
      const radius = Math.max(1, opts.ballRadius * depthRadiusScale(vortexDepth(f, view.slotR[s]), depth));
      glossyMarble(ctx, view.slotX[s], view.slotY[s], radius, view.slotColor[s]);
    }
    ctx.restore();
  }

  /** Over the marbles: the splashes of the stagger release, as ripples spreading round the hole's level. */
  drawEffects(ctx: CanvasRenderingContext2D, view: VortexView) {
    const frame = view.funnel.frame;
    if (!(frame.rim > 0) || view.splashCount === 0) return;
    ctx.save();
    const first = Math.max(0, view.splashCount - MAX_SPLASHES);
    for (let n = first; n < view.splashCount; n++) {
      const k = n % MAX_SPLASHES;
      const age = view.timeMs - view.splashMs[k];
      if (!(age >= 0 && age < SPLASH_MS)) continue;
      const u = age / SPLASH_MS;
      const house = houseFrame(); // --- plate-redesign --- (one 3 px ring in the top of the ramp: a marble at the hole)
      ctx.globalAlpha = (house ? 1 : 0.7) * (1 - u);
      ctx.strokeStyle = house ? houseNoteColor(1) : view.splashColor[k];
      ctx.lineWidth = house ? house.hair : 2 * (1 - 0.7 * u);
      ctx.beginPath();
      this.ellipseAt(ctx, frame, frame.hole * (1 + 1.5 * u));
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The ring release's corner title and lap readout (only without the loop HUD, which carries them otherwise). */
  drawOverlay(ctx: CanvasRenderingContext2D, view: VortexView, labels: FunnelLabels, inset = 0, hud = false) {
    const f = view.field;
    if (hud || !(f.size > 0) || houseFrame()) return; // --- plate-redesign --- (the house look: the words are the head block's)
    const left = f.cx - f.size / 2 + 0.035 * f.size;
    const top = f.cy - f.size / 2 + 0.03 * f.size + inset;
    const fs = Math.max(11, 0.03 * f.size);
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = textFont(Number(fs.toFixed(1)), 700); // --- plate-redesign --- (the shared type)
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText(labels.title, left, top + 0.6 * fs);
    const fv = view.funnel;
    if (fv.lapReadout && fv.newestWave >= 0 && Number.isFinite(fv.lapSec)) {
      ctx.font = textFont(Number((0.8 * fs).toFixed(1)), 700);
      ctx.fillStyle = "#f2c46a";
      ctx.fillText(labels.lapTime(fv.lapSec.toFixed(2)), left, top + 1.85 * fs);
    }
    ctx.restore();
  }
}

/** How far (px) the funnel reaches above or below its rim's centre on the screen: the live loop HUD keeps its lines outside it. */
export function funnelExtentPx(view: VortexView): number {
  const frame = view.funnel.frame;
  const f = view.field;
  if (view.funnel.view !== "perspective" || !(frame.rim > 0)) return f.rim;
  const s = frame.scale;
  const sinE = Math.abs(frame.sinE);
  const zh = funnelZ(frame, frame.hole);
  const top = frame.cy0 + s * Math.min(-frame.rim * sinE, -zh * frame.cosE - frame.hole * sinE);
  const bottom = frame.cy0 + s * Math.max(frame.rim * sinE, -zh * frame.cosE + frame.hole * sinE);
  return Math.max(f.cy - top, bottom - f.cy, 1);
}
