import { CAMERA_AT, FINISH_HOLD_SEC, MAX_RR_PARTICLES, RR_PARTICLE_GRAVITY, RR_TRAIL, VIEW_UNITS, type RunnerView } from "@/lib/physics/modes/runner";
import { GAME_OVER_HOLD_SEC, MAX_PD_PARTICLES, PD_ASPECT, PD_CEILING, PD_PLATFORM, PD_THICKNESS, playedSkill, type PaddleView } from "@/lib/physics/modes/paddle"; // (--- uncap-all --- (review fix) playedSkill: the controller's tag)
import { EndBannerLayer } from "./endBanner"; // --- verdict-plate ---
// --- plate-redesign --- (Paddle Keep-Up in the house look: paddleHouseRenderer.ts draws it; every word of both modes in the clip's type)
import { handCounter, handHook } from "@/lib/recording/headBlock";
import { CLIP } from "@/lib/clipLook";
import { clipFont, textFont } from "./clipType";
import { PaddleHouseFlights, PaddleHouseHold, drawPaddleHouseBand, drawPaddleHouseWorld } from "./paddleHouseRenderer";
import { closeHouseView, openHouseView } from "./houseView";
import { drawRunnerHouseBody, drawRunnerHouseParticles, drawRunnerHouseRow, drawRunnerHouseWorld, runnerHouseView } from "./runnerHouseRenderer";
import { houseFrame } from "./ringHouseRenderer";

/**
 * Canvas side of feature jdm-rhythm-runner (lib/physics/modes/runner.ts and paddle.ts have the physics).
 *
 * `RunnerLayer` – the Beat Runner in a Geometry Dash look: `applyCamera()` scrolls the world sideways with the square
 * (Canvas.tsx drops the Camera Follow / cinematic view for it, like the race and Glass Smash); `drawWorld()` (world space,
 * under the square) draws a beat-pulsing grid, the floor with its pits, the blocks, the spike rows, a marker on every
 * landing spot (lit once it is cleared), the checkpoints of a hand-played run and the checkered finish; `drawBodies()`
 * the trail and the rotating square (squashed for a moment on every landing); `drawParticles()` the landing dust, the
 * crash debris and the finish sparks; `drawOverlay()` (screen space, inside the square the recorder crops to) the progress
 * bar with its percentage, the tempo badge, the attempt counter, the "Space to jump" hint and the "Level complete."
 * banner. Only what is in view is drawn.
 *
 * --- runner-look --- (Lane E, E4) The look of the game it quotes: the sky behind the course takes a new neon colour every 8 beats
 * (`runnerSectionHue()`, a quick crossfade on the bar line) with two layers of shapes sliding past slower than the course
 * (parallax), the floor glows on its top edge with stripes that scroll with the course, the spikes glow, the whole frame breathes
 * on every beat, a landing sends a ring along the floor, and the square is a coloured cube with a face (the section's colour
 * unless the Ball colour is set; the face is left to the character when one is on). Everything reads the run's own clock and
 * course numbers, so a frame is the same live, in the fast export and in the render queue.
 *
 * `PaddleLayer` – Paddle Keep-Up: `drawWorld()` the field (walls and ceiling glowing where the ball touched them, the
 * miss zone), the platform (flashing and dipping on a catch) and the sparks; the ball is the canvas' own ball pass (trail,
 * glow, face, emoji); `drawOverlay()` the score, the lives, the streak, "MISS!" and the "GAME OVER" banner.
 *
 * --- verdict-plate --- (round two, B6) LEVEL COMPLETE!, GAME OVER and the win card ("20 CATCHES!") come on the shared end banner's
 * plate (endBanner.ts), its entrance on the run's own clock: the finish pole and the bouncing ball crossed the bare words. Each
 * layer's `endBanner` reports the plate's box, which the canvas hands to the watermark.
 */

export interface JdmRhythmLabels {
  complete: string;
  completeSub: (jumps: number, onBeat: number, landings: number) => string;
  attempt: (n: number) => string;
  auto: string;
  jumpHint: string;
  bpm: (bpm: number) => string;
  score: string;
  miss: string;
  gameOver: string;
  gameOverSub: (hits: number, best: number) => string;
  /** --- finales-in-clip --- The win card of a goal reached: "20 CATCHES!" and its line. */
  win?: (n: number) => string;
  winSub?: (best: number) => string;
  streak: (n: number) => string;
  moveHint: string;
  // --- plate-redesign --- (Paddle Keep-Up in the house look: the labels over the head block's count and over a win's result)
  catches?: string;
  bestStreak?: string;
  // --- plate-redesign --- (the Beat Runner in the house look: the label over the head block's count of landings on the beat)
  onBeat?: string;
  /** (the tempo in words on the head block's quiet line: "120 beats a minute") */
  tempo?: (bpm: number) => string;
}

export const DEFAULT_JDM_RHYTHM_LABELS: JdmRhythmLabels = {
  complete: "Level complete.", // --- plate-redesign --- (decision 16: sentence case on a canvas in every look, no exclamation mark; it was "LEVEL COMPLETE!")
  completeSub: (jumps, onBeat, landings) => `${jumps} jumps · ${onBeat}/${landings} landings on the beat`,
  attempt: (n) => `Attempt ${n}`,
  auto: "Auto",
  jumpHint: "Space to jump",
  bpm: (bpm) => `♩ ${bpm} BPM`,
  score: "Score",
  miss: "Miss.",
  gameOver: "Game over.",
  gameOverSub: (hits, best) => `Score ${hits} · best streak ${best}`,
  win: (n) => `${n} ${n === 1 ? "catch" : "catches"}.`, // --- finales-in-clip --- (review fix: one catch)
  winSub: (best) => `Goal reached · best streak ${best}`,
  streak: (n) => `${n} in a row`,
  moveHint: "← → or the pointer moves the platform",
  catches: "catches",
  bestStreak: "best streak",
  onBeat: "on the beat",
  tempo: (bpm) => `${bpm} beats a minute`,
};

export interface JdmRhythmRenderOptions {
  /** The wall colour (the Wall section's colour or the rainbow): floor lines, blocks, spikes, walls, ceiling, platform. */
  wallColor: (index: number, alpha?: number, angle?: number) => string;
  wallThickness: number;
  showWallGlow: boolean;
  showGlow: boolean;
  showTrails: boolean;
  /** The square's colour (the Ball colour, or the rainbow). */
  bodyColor: string;
  /** --- runner-look --- The cube draws its own eyes (off while a character's face is drawn on it). */
  ownFace?: boolean;
  /** --- plate-redesign --- The visitor's trail thickness (the Beat Runner's flat tail in the house look; 0.8 when missing). */
  trailThickness?: number;
}

// --- runner-look ---
/** Neon hues the sky cycles through, one per 8-beat section. */
export const RUNNER_SECTION_HUES: readonly number[] = [262, 196, 318, 150, 28, 222, 344, 96];
/** Beats in a colour section. */
export const RUNNER_SECTION_BEATS = 8;
/** The hue of the section beat `beatIndex` is in (the first section before the first beat). */
export function runnerSectionHue(beatIndex: number): number {
  const k = Math.max(0, Math.floor(Math.max(0, beatIndex) / RUNNER_SECTION_BEATS));
  return RUNNER_SECTION_HUES[k % RUNNER_SECTION_HUES.length];
}
/** A fixed pseudo-random number in [0, 1) for the parallax shape `i` of layer `layer` (no random draw). */
function shapeHash(i: number, layer: number): number {
  let h = Math.imul(i + 7919 * layer, 0x9e3779b1) ^ 0x85ebca6b;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}
/** The cube's colour: the Ball colour, or (a plain white ball) the neon facing the section's across the colour wheel. */
function cubeColor(body: string, hue: number): string {
  return /^#?(f{3}|f{6})$/i.test(body.trim()) || body.trim().toLowerCase() === "white" ? `hsl(${(hue + 150) % 360}, 95%, 62%)` : body;
}

const GOLD = "#fde047";
const TWO_PI = Math.PI * 2;

function bannerText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number, color: string) {
  ctx.font = clipFont(fs, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, 0.12 * fs);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
  ctx.strokeText(text, x, y);
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function subText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fs: number, color = "#f4f4f5") {
  ctx.font = textFont(fs, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, 0.14 * fs);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Fits a font size so `text` is at most `maxWidth` wide (bold). */
function fitFont(ctx: CanvasRenderingContext2D, text: string, fs: number, maxWidth: number, weight = 800): number {
  ctx.font = weight >= 800 ? clipFont(fs, weight) : textFont(fs, weight); // (the face `bannerText()` and `subText()` then draw in)
  const w = ctx.measureText(text).width;
  return w > maxWidth ? (fs * maxWidth) / Math.max(1, w) : fs;
}

/* ------------------------------------------------------------------ Beat Runner */

export class RunnerLayer {
  /** Obstacles and particles drawn in the last frame (mirrored for tools and the smoke test). */
  obstaclesDrawn = 0;
  particlesDrawn = 0;
  /** --- verdict-plate --- "Level complete."'s plate: `shown` and `rect` after a frame. */
  readonly endBanner = new EndBannerLayer();

  applyCamera(ctx: CanvasRenderingContext2D, view: RunnerView) {
    ctx.translate(-view.camX * view.field.unit, 0);
    if (houseFrame()) openHouseView(ctx, runnerHouseView(view)); // --- plate-redesign --- (the course larger, at the look's own weights: houseView.ts)
  }

  /** The range of course x (cube lengths) in view, with a margin. */
  private visible(view: RunnerView): [number, number] {
    const f = view.field;
    return [view.camX - f.left / f.unit - 2, view.camX + (f.width - f.left) / f.unit + 2];
  }

  drawWorld(ctx: CanvasRenderingContext2D, view: RunnerView, o: JdmRhythmRenderOptions) {
    const f = view.field;
    const u = f.unit;
    const c = view.course;
    const [x0, x1] = this.visible(view);
    const X = (x: number) => f.left + x * u;
    const Y = (y: number) => f.floorY - y * u;
    // --- plate-redesign --- the house look: one bone ground line, bone shapes, the beats on the ramp (runnerHouseRenderer.ts)
    const house = houseFrame();
    if (house) {
      this.obstaclesDrawn = drawRunnerHouseWorld(ctx, view, house, x0, x1);
      return;
    }
    let drawn = 0;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    // --- runner-look --- the sky: the section's neon (a crossfade over the first half beat of a section), breathing on the beat
    const pulse = view.beatPulse;
    const sky0 = f.top - f.size;
    const skyH = 3 * f.size;
    const beatsIn = view.beatIndex < 0 ? 0 : view.beatIndex % RUNNER_SECTION_BEATS;
    const hue = runnerSectionHue(view.beatIndex);
    const prevHue = runnerSectionHue(view.beatIndex - RUNNER_SECTION_BEATS);
    const fadeIn = beatsIn === 0 && view.beatIndex >= RUNNER_SECTION_BEATS ? Math.min(1, 1 - pulse + 0.15) : 1;
    for (const [h, a] of fadeIn < 1 ? ([[prevHue, 1], [hue, fadeIn]] as const) : ([[hue, 1]] as const)) {
      const sky = ctx.createLinearGradient(0, f.top, 0, f.floorY);
      sky.addColorStop(0, `hsl(${h}, 65%, ${(8 + 4 * pulse).toFixed(1)}%)`);
      sky.addColorStop(1, `hsl(${h}, 80%, ${(17 + 6 * pulse).toFixed(1)}%)`);
      ctx.globalAlpha = a;
      ctx.fillStyle = sky;
      ctx.fillRect(X(x0), sky0, (x1 - x0) * u, f.floorY - sky0);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#06060c"; // (under the floor line the void: a pit is dark, as in the game)
    ctx.fillRect(X(x0), f.floorY, (x1 - x0) * u, sky0 + skyH - f.floorY);
    // --- runner-look --- two layers of shapes sliding past slower than the course: far pillars, near tilted outlines
    for (let layer = 0; layer < 2; layer++) {
      const k = layer === 0 ? 0.25 : 0.55; // (the share of the course's speed the layer moves at)
      const step = layer === 0 ? 3.2 : 4.6; // (cube lengths between two shapes of the layer)
      const shift = view.camX * (1 - k); // (course x of the layer's origin: it lags the camera)
      const first = Math.floor((x0 - shift) / step) - 1;
      const last = Math.ceil((x1 - shift) / step) + 1;
      ctx.fillStyle = `hsla(${hue}, 80%, ${layer === 0 ? 30 : 45}%, ${layer === 0 ? 0.55 : 0.4})`;
      ctx.strokeStyle = `hsla(${(hue + 40) % 360}, 95%, 70%, ${layer === 0 ? 0.25 : 0.5})`;
      ctx.lineWidth = Math.max(1.5, 0.06 * u);
      for (let i = first; i <= last; i++) {
        const r = shapeHash(i, layer);
        const cx = X(shift + i * step + r * 1.2);
        if (layer === 0) {
          const h = (1.6 + 4.2 * r) * u;
          const w = (0.9 + 0.8 * shapeHash(i, 2)) * u;
          ctx.fillRect(cx - w / 2, f.floorY - h, w, h);
          ctx.strokeRect(cx - w / 2, f.floorY - h, w, h);
        } else {
          const side = (0.6 + 0.7 * r) * u;
          const cy = Y(3.4 + 4 * shapeHash(i, 3));
          const turn = (shapeHash(i, 4) - 0.5) * 1.2 + 0.4 * view.timeSec * (shapeHash(i, 5) - 0.5);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(turn);
          ctx.strokeRect(-side / 2, -side / 2, side, side);
          ctx.restore();
        }
      }
    }
    // A grid that pulses with the beat, behind everything.
    ctx.strokeStyle = o.wallColor(0, 0.06 + 0.12 * pulse);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const top = f.top - f.size;
    const bottom = f.top + 2 * f.size;
    for (let gx = Math.floor(x0 / 2) * 2; gx <= x1; gx += 2) {
      ctx.moveTo(X(gx), top);
      ctx.lineTo(X(gx), bottom);
    }
    for (let gy = 2; gy <= VIEW_UNITS; gy += 2) {
      ctx.moveTo(X(x0), Y(gy));
      ctx.lineTo(X(x1), Y(gy));
    }
    ctx.stroke();
    // The floor pieces (pits between them).
    const floorDepth = Math.max(f.height, f.top + f.size) - f.floorY + f.size;
    for (const p of c.floors) {
      if (p.x1 < x0 || p.x0 > x1) continue;
      const a = X(Math.max(p.x0, x0));
      const b = X(Math.min(p.x1, x1));
      ctx.fillStyle = "rgba(10, 12, 24, 0.92)";
      ctx.fillRect(a, f.floorY, b - a, floorDepth);
      ctx.fillStyle = o.wallColor(1, 0.12);
      ctx.fillRect(a, f.floorY, b - a, 0.5 * u);
      // --- runner-look --- slanted stripes that scroll with the course, and the top edge's glow (brighter on the beat)
      ctx.save();
      ctx.beginPath();
      ctx.rect(a, f.floorY, b - a, floorDepth);
      ctx.clip();
      ctx.strokeStyle = `hsla(${hue}, 90%, 60%, 0.22)`;
      ctx.lineWidth = 0.3 * u;
      ctx.beginPath();
      for (let sx = Math.floor(Math.max(p.x0, x0)) - 2; sx <= Math.min(p.x1, x1) + 1; sx++) {
        ctx.moveTo(X(sx), f.floorY + 2 * u);
        ctx.lineTo(X(sx + 1.2), f.floorY);
      }
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = o.wallColor(1, 0.18 + 0.25 * pulse);
      ctx.lineWidth = Math.max(6, 3 * o.wallThickness) + 6 * pulse;
      ctx.beginPath();
      ctx.moveTo(a, f.floorY);
      ctx.lineTo(b, f.floorY);
      ctx.stroke();
      ctx.strokeStyle = o.wallColor(1);
      ctx.lineWidth = Math.max(2, o.wallThickness);
      ctx.beginPath();
      ctx.moveTo(a, f.floorY);
      ctx.lineTo(b, f.floorY);
      if (p.x0 >= x0) {
        ctx.moveTo(X(p.x0), f.floorY);
        ctx.lineTo(X(p.x0), f.floorY + 1.5 * u);
      }
      if (p.x1 <= x1) {
        ctx.moveTo(X(p.x1), f.floorY);
        ctx.lineTo(X(p.x1), f.floorY + 1.5 * u);
      }
      ctx.stroke();
      drawn++;
    }
    // Blocks: pillars from the floor up, outlined, with an inner square per cube cell.
    for (let i = 0; i < c.blocks.length; i++) {
      const bl = c.blocks[i];
      if (bl.x1 < x0 || bl.x0 > x1) continue;
      const a = X(bl.x0);
      const w = (bl.x1 - bl.x0) * u;
      const y = Y(bl.top);
      const h = f.floorY - y;
      ctx.fillStyle = "rgba(8, 10, 22, 0.95)";
      ctx.fillRect(a, y, w, h);
      ctx.fillStyle = o.wallColor(i + 2, 0.16);
      ctx.fillRect(a, y, w, h);
      const color = o.wallColor(i + 2);
      if (o.showWallGlow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, o.wallThickness);
      ctx.strokeRect(a, y, w, h);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = o.wallColor(i + 2, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let cx = Math.ceil(bl.x0 + 0.25); cx < bl.x1 - 0.25; cx++) {
        ctx.moveTo(X(cx), y);
        ctx.lineTo(X(cx), f.floorY);
      }
      for (let cy = 1; cy < bl.top; cy++) {
        ctx.moveTo(a, Y(cy));
        ctx.lineTo(a + w, Y(cy));
      }
      ctx.stroke();
      drawn++;
    }
    // Spikes.
    ctx.lineJoin = "round";
    for (let i = 0; i < c.spikes.length; i++) {
      const s = c.spikes[i];
      if (s.x < x0) continue;
      if (s.x > x1) break;
      const base = Y(s.base);
      const color = o.wallColor(i + 7);
      ctx.beginPath();
      ctx.moveTo(X(s.x - 0.5), base);
      ctx.lineTo(X(s.x), base - u);
      ctx.lineTo(X(s.x + 0.5), base);
      ctx.closePath();
      ctx.fillStyle = "#07070d";
      ctx.fill();
      ctx.fillStyle = o.wallColor(i + 7, 0.3 + 0.25 * pulse); // --- runner-look --- the spike glows from inside
      ctx.fill();
      if (o.showWallGlow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, 0.8 * o.wallThickness);
      ctx.stroke();
      ctx.shadowBlur = 0;
      drawn++;
    }
    // A marker on every landing spot – the beat – lit once it is cleared, flashing as the square lands on it.
    for (let i = 0; i < c.events.length; i++) {
      const ev = c.events[i];
      if (ev.landX < x0) continue;
      if (ev.landX > x1) break;
      const x = X(ev.landX);
      const y = Y(ev.toLevel);
      const lit = i < view.cleared;
      const age = view.lastLandEvent === i ? view.timeSec - view.lastLandSec : Infinity;
      const flash = age >= 0 && age < 0.3 ? 1 - age / 0.3 : 0;
      const r = 0.14 * u * (1 + 0.8 * flash);
      ctx.fillStyle = lit ? GOLD : "rgba(255, 255, 255, 0.28)";
      ctx.beginPath();
      ctx.moveTo(x, y - 0.2 * u - r);
      ctx.lineTo(x + r, y - 0.2 * u);
      ctx.lineTo(x, y - 0.2 * u + r);
      ctx.lineTo(x - r, y - 0.2 * u);
      ctx.closePath();
      ctx.fill();
      if (flash > 0) {
        ctx.globalAlpha = 0.5 * flash;
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y - 0.5 * u, (0.6 + 1.6 * (1 - flash)) * u, 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    // --- runner-look --- a landing sends a ring along the floor under the square
    const landAge = view.timeSec - view.lastLandSec;
    if (landAge >= 0 && landAge < 0.4) {
      const t = landAge / 0.4;
      ctx.globalAlpha = 0.8 * (1 - t);
      ctx.strokeStyle = `hsl(${hue}, 95%, 75%)`;
      ctx.lineWidth = Math.max(2, 0.12 * u * (1 - t));
      ctx.beginPath();
      ctx.ellipse(X(view.lastLandX), Y(view.lastLandLevel), (0.6 + 2.6 * t) * u, (0.15 + 0.5 * t) * u, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Checkpoints of a hand-played run, and the attempt counter floating over the current one.
    if (!view.auto) {
      for (let i = 1; i < c.checkpoints.length; i++) {
        const cp = c.checkpoints[i];
        if (cp.x < x0 || cp.x > x1) continue;
        const x = X(cp.x);
        const y = Y(cp.level);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - 1.6 * u);
        ctx.stroke();
        ctx.fillStyle = i <= view.checkpoint ? "#34d399" : "rgba(255, 255, 255, 0.5)";
        ctx.beginPath();
        ctx.moveTo(x, y - 1.6 * u);
        ctx.lineTo(x + 0.7 * u, y - 1.35 * u);
        ctx.lineTo(x, y - 1.1 * u);
        ctx.closePath();
        ctx.fill();
      }
    }
    // The finish: a checkered band across the view's height.
    if (c.finishX >= x0 && c.finishX <= x1) {
      const x = X(c.finishX);
      const cell = 0.5 * u;
      const rows = Math.ceil((f.floorY - (f.top - 0.5 * f.size)) / cell);
      for (let r = 0; r < rows; r++) {
        for (let k = 0; k < 2; k++) {
          ctx.fillStyle = (r + k) % 2 === 0 ? "rgba(255, 255, 255, 0.85)" : "rgba(0, 0, 0, 0.7)";
          ctx.fillRect(x + (k - 1) * cell, f.floorY - (r + 1) * cell, cell, cell);
        }
      }
    }
    ctx.restore();
    this.obstaclesDrawn = drawn;
  }

  /** The trail and the square (hidden after a crash until the respawn). */
  drawBodies(ctx: CanvasRenderingContext2D, view: RunnerView, o: JdmRhythmRenderOptions) {
    if (!view.alive) return;
    // --- plate-redesign --- the house look: a flat square and its flat tail, no face
    if (houseFrame()) {
      drawRunnerHouseBody(ctx, view, o.bodyColor, o.showTrails, o.trailThickness);
      return;
    }
    const f = view.field;
    const u = f.unit;
    const X = (x: number) => f.left + x * u;
    const Y = (y: number) => f.floorY - (y + 0.5) * u;
    ctx.save();
    const trailColor = cubeColor(o.bodyColor, runnerSectionHue(view.beatIndex)); // --- runner-look --- (the cube's own colour)
    // The trail: fading, shrinking squares at the last positions.
    if (o.showTrails && view.trailCount > 1) {
      for (let k = view.trailCount - 1; k >= 1; k--) {
        const i = (view.trailHead - 1 - k + 2 * RR_TRAIL) % RR_TRAIL;
        const a = 1 - k / view.trailCount;
        const s = (0.25 + 0.55 * a) * u;
        ctx.globalAlpha = 0.35 * a;
        ctx.fillStyle = trailColor;
        ctx.save();
        ctx.translate(X(view.trailX[i]), Y(view.trailY[i]));
        ctx.rotate(view.trailA[i]);
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // Squash for a moment after a landing (render-only).
    const age = view.timeSec - view.lastLandSec;
    const squash = age >= 0 && age < 0.14 ? Math.sin((Math.PI * age) / 0.14) * 0.22 : 0;
    const cx = X(view.x);
    const bottom = f.floorY - view.y * u;
    const w = u * (1 + squash);
    const h = u * (1 - squash);
    ctx.translate(cx, bottom - h / 2);
    ctx.rotate(view.grounded ? 0 : view.angle);
    // --- runner-look --- a coloured cube: the section's neon (or the Ball colour), a lighter inner square, and a face
    const body = cubeColor(o.bodyColor, runnerSectionHue(view.beatIndex));
    if (o.showGlow || view.beatPulse > 0.6) {
      ctx.shadowColor = body;
      ctx.shadowBlur = 12 + 14 * view.beatPulse;
    }
    ctx.fillStyle = body;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
    ctx.lineWidth = Math.max(1.5, 0.08 * u);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(-0.34 * w, -0.34 * h, 0.68 * w, 0.68 * h);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    ctx.lineWidth = Math.max(1, 0.05 * u);
    ctx.strokeRect(-0.34 * w, -0.34 * h, 0.68 * w, 0.68 * h);
    if (o.ownFace !== false) {
      // Two square eyes that look the way it flies (up in the air, squinting on a landing) and a flat mouth.
      const look = view.grounded ? 0 : -0.05 * h;
      const eyeH = (0.2 - 0.12 * Math.min(1, squash * 5)) * h;
      ctx.fillStyle = "#0b0b12";
      ctx.fillRect(-0.24 * w, -0.16 * h + look, 0.16 * w, eyeH);
      ctx.fillRect(0.08 * w, -0.16 * h + look, 0.16 * w, eyeH);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-0.2 * w, -0.14 * h + look, 0.06 * w, Math.min(eyeH, 0.07 * h));
      ctx.fillRect(0.12 * w, -0.14 * h + look, 0.06 * w, Math.min(eyeH, 0.07 * h));
      ctx.fillStyle = "#0b0b12";
      ctx.fillRect(-0.2 * w, 0.14 * h, 0.4 * w, 0.07 * h);
    }
    ctx.restore();
  }

  drawParticles(ctx: CanvasRenderingContext2D, view: RunnerView, o: JdmRhythmRenderOptions) {
    // --- plate-redesign --- the house look: a crash's flat pieces, no dust, no sparks
    if (houseFrame()) {
      this.particlesDrawn = drawRunnerHouseParticles(ctx, view, o.bodyColor);
      return;
    }
    const f = view.field;
    const u = f.unit;
    const t = view.timeSec;
    let drawn = 0;
    ctx.save();
    for (let s = 0; s < MAX_RR_PARTICLES; s++) {
      const age = t - view.partT0[s];
      if (!(age >= 0) || age > view.partLife[s]) continue;
      const k = 1 - age / view.partLife[s];
      const x = view.partX[s] + view.partVx[s] * age;
      const y = view.partY[s] + view.partVy[s] * age - 0.5 * RR_PARTICLE_GRAVITY * age * age;
      const size = view.partSize[s] * u * (view.partKind[s] === 0 ? 0.6 + 0.4 * k : 1);
      const kind = view.partKind[s];
      ctx.globalAlpha = kind === 0 ? 0.55 * k : k;
      ctx.fillStyle = kind === 0 ? "#e4e4e7" : kind === 1 ? o.bodyColor : s % 2 === 0 ? GOLD : o.wallColor(s);
      ctx.fillRect(f.left + x * u - size / 2, f.floorY - y * u - size / 2, size, size);
      drawn++;
    }
    ctx.restore();
    this.particlesDrawn = drawn;
  }

  /** Screen space, inside the square the recorder crops to (part of the recording). */
  drawOverlay(ctx: CanvasRenderingContext2D, view: RunnerView, L: JdmRhythmLabels, o: JdmRhythmRenderOptions, inset = 0) {
    const f = view.field;
    const side = f.size;
    const left = f.left;
    const top = f.top + inset;
    const c = view.course;
    // --- plate-redesign --- the house look: the landings on the beat are the head block's counter ("7 / 18" under "on the
    // beat"), the tempo its quiet line, the end its verdict ("Level complete." with the landings as the result). No bar, no
    // badge, no flash over the frame: a crash is the square's pieces.
    const house = houseFrame();
    if (house) {
      closeHouseView();
      const onBeat = L.onBeat ?? DEFAULT_JDM_RHYTHM_LABELS.onBeat!;
      const tempo = (L.tempo ?? DEFAULT_JDM_RHYTHM_LABELS.tempo!)(Math.round(view.bpm));
      handHook("", 1, view.auto ? tempo : `${tempo} · ${L.attempt(view.attempt)}`);
      if (view.crossed) {
        const words = this.endBanner.text;
        words.title = L.complete;
        words.sub = "";
        words.color = "";
        words.swatch = undefined;
        words.result = { value: String(view.onBeat), unit: `/ ${view.landings}`, label: onBeat };
        this.endBanner.drawAt(ctx, words, left + side / 2, f.top + 0.42 * side, side, 1000 * (view.timeSec - view.crossSec));
      } else handCounter({ value: String(view.onBeat), unit: `/ ${c.events.length}`, label: onBeat });
      drawRunnerHouseRow(ctx, view, house);
      if (!view.auto && view.timeSec < 3 && view.deaths === 0) {
        ctx.save();
        ctx.font = textFont(Math.max(12, fitFont(ctx, L.jumpHint, 0.03 * side, 0.9 * side, 500)));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = CLIP.dim;
        ctx.fillText(L.jumpHint, left + side / 2, top + 0.32 * side);
        ctx.restore();
      }
      this.endBanner.endFrame();
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    // The progress bar.
    const pct = Math.max(0, Math.min(1, view.x / Math.max(1e-6, c.finishX)));
    const barW = 0.56 * side;
    const barH = Math.max(6, 0.018 * side);
    const bx = left + (side - barW) / 2;
    const by = top + 0.05 * side;
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = o.wallColor(0);
    ctx.fillRect(bx, by, barW * pct, barH);
    const fs = Math.max(11, 0.032 * side);
    ctx.font = clipFont(fs, 700);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f4f4f5";
    ctx.fillText(`${Math.floor(100 * pct)}%`, bx + barW + 0.6 * fs, by + barH / 2);
    // The tempo badge (and AUTO), top left of the square; the attempt counter top right.
    const bfs = Math.max(10, 0.026 * side);
    ctx.font = textFont(bfs, 600);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(244, 244, 245, 0.85)";
    const beatAlpha = 0.45 + 0.55 * view.beatPulse;
    const badge = view.auto ? `${L.bpm(Math.round(view.bpm))} · ${L.auto}` : L.bpm(Math.round(view.bpm));
    ctx.globalAlpha = beatAlpha;
    ctx.fillText(badge, left + 0.04 * side, by + barH + 1.4 * bfs);
    ctx.globalAlpha = 1;
    if (!view.auto) {
      ctx.textAlign = "right";
      ctx.fillText(L.attempt(view.attempt), left + 0.96 * side, by + barH + 1.4 * bfs);
      // The hint for the first seconds of the run.
      if (view.timeSec < 3 && view.deaths === 0) {
        ctx.globalAlpha = view.timeSec < 2.4 ? 1 : (3 - view.timeSec) / 0.6;
        subText(ctx, L.jumpHint, left + side / 2, top + 0.32 * side, Math.max(14, 0.045 * side), GOLD);
        ctx.globalAlpha = 1;
      }
    }
    // A crash flashes the frame red for a moment.
    const crash = view.timeSec - view.deathSec;
    if (crash >= 0 && crash < 0.35) {
      ctx.globalAlpha = 0.28 * (1 - crash / 0.35);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(left, f.top, side, side);
      ctx.globalAlpha = 1;
    }
    // Level complete. (--- verdict-plate --- on the plate, over the finish pole and the cube; its entrance from the crossing)
    if (view.crossed) {
      const words = this.endBanner.text;
      words.title = L.complete;
      words.sub = L.completeSub(view.jumps, view.onBeat, view.landings);
      words.color = GOLD;
      words.result = undefined;
      this.endBanner.drawAt(ctx, words, left + side / 2, f.top + 0.42 * side, side, 1000 * (view.timeSec - view.crossSec));
    }
    ctx.restore();
    this.endBanner.endFrame(); // --- verdict-plate ---
  }
}

/* ------------------------------------------------------------------ Paddle Keep-Up */

/**
 * --- uncap-all --- (review fix) The controller's tag over the field ("AUTO · 85%"): the Skill the controller plays
 * (`playedSkill`, 100% at most), as the panel's note under the Skill says, never a typed Skill past 100% ("AUTO · 300%").
 */
export function paddleControllerTag(auto: string, skill: number): string {
  return `${auto} · ${Math.round(100 * playedSkill(skill))}%`;
}

/**
 * --- paddle-look --- (review fix) Paddle Keep-Up's field in colour: lit in the walls' colour (brighter for a moment after a catch),
 * the score drawn big behind the play, and from `PD_STREAK_FROM` catches in a row a comet behind the ball, longer with every catch
 * and gold from 10 (`PD_STREAK_DOTS` dots, no list). Everything is read from the view at the frame's simulation time.
 */
export const PD_STREAK_FROM = 3;
const PD_STREAK_DOTS = 10;

export class PaddleLayer {
  particlesDrawn = 0;
  /** --- verdict-plate --- GAME OVER's (or the win card's) plate: `shown` and `rect` after a frame. */
  readonly endBanner = new EndBannerLayer();
  /** --- paddle-look --- The big score's text, made again only when the score changes. */
  private scoreHits = -1;
  private scoreText = "";
  /** --- plate-redesign --- The ball's colour of the frame's `drawWorld()` (the lives are squares of it). */
  private houseBall: string = CLIP.vermilion;
  /** The house look's flights behind the play, and the ball it holds under the verdict (paddleHouseRenderer.ts). */
  private readonly houseFlights = new PaddleHouseFlights();
  readonly houseHold = new PaddleHouseHold();

  drawWorld(ctx: CanvasRenderingContext2D, view: PaddleView, o: JdmRhythmRenderOptions) {
    const f = view.field;
    const s = f.size;
    const X = (x: number) => f.left + x * s;
    const Y = (y: number) => f.top + y * s;
    const t = view.timeSec;
    // --- plate-redesign --- the house look: a bone frame, a flat bar, the hatch under it (paddleHouseRenderer.ts)
    const h = houseFrame();
    if (h) {
      if (view.inPlay) this.houseBall = o.bodyColor; // (between two balls and after the last one the canvas has no ball to take the colour from)
      drawPaddleHouseWorld(ctx, view, h, o.bodyColor, this.houseFlights);
      this.particlesDrawn = 0;
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    // The field.
    ctx.fillStyle = "rgba(9, 11, 26, 0.9)";
    ctx.fillRect(f.left, Y(PD_CEILING), f.width, Y(1) - Y(PD_CEILING));
    // --- paddle-look --- (review fix) lit in the walls' colour, a flash brighter after a catch, and the score big behind the play
    const catchAge = t - view.lastHitSec;
    const glow = catchAge >= 0 && catchAge < 0.35 ? 1 - catchAge / 0.35 : 0;
    const tint = ctx.createLinearGradient(0, Y(PD_CEILING), 0, Y(PD_PLATFORM));
    tint.addColorStop(0, o.wallColor(0, 0.22 + 0.14 * glow));
    tint.addColorStop(1, o.wallColor(0, 0.05));
    ctx.fillStyle = tint;
    ctx.fillRect(f.left, Y(PD_CEILING), f.width, Y(PD_PLATFORM) - Y(PD_CEILING));
    if (view.hits !== this.scoreHits) {
      this.scoreHits = view.hits;
      this.scoreText = String(view.hits);
    }
    const big = Math.min(0.62 * f.width, 0.3 * s) * (1 + 0.12 * glow);
    ctx.font = clipFont(Number(big.toFixed(1)), 800);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const overFade = view.over ? Math.max(0, 1 - (t - view.overSec) / 0.3) : 1; // (gone under the win card and GAME OVER)
    if (overFade > 0) {
      ctx.globalAlpha = (0.18 + 0.22 * glow) * overFade;
      ctx.fillStyle = view.won || view.streak >= 10 ? GOLD : o.wallColor(0);
      ctx.fillText(this.scoreText, X(PD_ASPECT / 2), Y(0.47));
      ctx.globalAlpha = 1;
    }
    // The miss zone under the platform: red, brighter right after a miss.
    const missAge = t - view.lastMissSec;
    const missFlash = missAge >= 0 && missAge < 0.6 ? 1 - missAge / 0.6 : 0;
    const zone = ctx.createLinearGradient(0, Y(PD_PLATFORM), 0, Y(1));
    zone.addColorStop(0, "rgba(239, 68, 68, 0)");
    zone.addColorStop(1, `rgba(239, 68, 68, ${(0.18 + 0.5 * missFlash).toFixed(3)})`);
    ctx.fillStyle = zone;
    ctx.fillRect(f.left, Y(PD_PLATFORM), f.width, Y(1) - Y(PD_PLATFORM));
    // Walls and ceiling, glowing where the ball touched them.
    const lw = Math.max(3, 1.5 * o.wallThickness);
    const wallAge = t - view.lastWallSec;
    const wallFlash = wallAge >= 0 && wallAge < 0.25 ? 1 - wallAge / 0.25 : 0;
    const ceilAge = t - view.lastCeilingSec;
    const ceilFlash = ceilAge >= 0 && ceilAge < 0.3 ? 1 - ceilAge / 0.3 : 0;
    const color = o.wallColor(0);
    if (o.showWallGlow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(X(0), Y(1));
    ctx.lineTo(X(0), Y(PD_CEILING));
    ctx.lineTo(X(PD_ASPECT), Y(PD_CEILING));
    ctx.lineTo(X(PD_ASPECT), Y(1));
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (wallFlash > 0) {
      ctx.globalAlpha = wallFlash;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = lw + 2;
      ctx.beginPath();
      const wx = view.lastWallSide > 0 ? X(PD_ASPECT) : X(0);
      ctx.moveTo(wx, Y(PD_CEILING));
      ctx.lineTo(wx, Y(1));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (ceilFlash > 0) {
      ctx.globalAlpha = ceilFlash;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = lw + 2;
      ctx.beginPath();
      ctx.moveTo(X(Math.max(0, view.lastCeilingX - 0.12)), Y(PD_CEILING));
      ctx.lineTo(X(Math.min(PD_ASPECT, view.lastCeilingX + 0.12)), Y(PD_CEILING));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // The platform: dips and flashes on a catch.
    const hitAge = t - view.lastHitSec;
    const hitFlash = hitAge >= 0 && hitAge < 0.18 ? 1 - hitAge / 0.18 : 0;
    const px = X(view.px - view.halfWidth);
    const pw = 2 * view.halfWidth * s;
    const py = Y(PD_PLATFORM) + 0.25 * PD_THICKNESS * s * hitFlash;
    const ph = PD_THICKNESS * s;
    const pColor = hitFlash > 0.5 ? "#ffffff" : o.wallColor(1);
    if (o.showWallGlow || hitFlash > 0) {
      ctx.shadowColor = pColor;
      ctx.shadowBlur = 10 + 16 * hitFlash;
    }
    ctx.fillStyle = pColor;
    const rad = Math.min(ph / 2, pw / 2);
    ctx.beginPath();
    ctx.moveTo(px + rad, py);
    ctx.lineTo(px + pw - rad, py);
    ctx.arcTo(px + pw, py, px + pw, py + rad, rad);
    ctx.arcTo(px + pw, py + ph, px + pw - rad, py + ph, rad);
    ctx.lineTo(px + rad, py + ph);
    ctx.arcTo(px, py + ph, px, py + ph - rad, rad);
    ctx.arcTo(px, py, px + rad, py, rad);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // The sweet spot in the middle of the platform.
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(X(view.px) - 0.12 * pw, py + 0.3 * ph, 0.24 * pw, 0.4 * ph);
    // --- paddle-look --- (review fix) the streak's comet behind the ball, inside the field
    if (view.inPlay && !view.over && view.streak >= PD_STREAK_FROM) {
      const speed = Math.hypot(view.bvx, view.bvy);
      if (speed > 1e-6) {
        const len = Math.min(0.3, 0.05 + 0.015 * view.streak);
        const ux = -view.bvx / speed;
        const uy = -view.bvy / speed;
        ctx.save();
        ctx.beginPath();
        ctx.rect(f.left, Y(PD_CEILING), f.width, Y(1) - Y(PD_CEILING));
        ctx.clip();
        ctx.fillStyle = view.streak >= 10 ? GOLD : o.wallColor(0);
        for (let k = PD_STREAK_DOTS; k >= 1; k--) {
          const u = k / PD_STREAK_DOTS;
          ctx.globalAlpha = 0.6 * (1 - u) + 0.05;
          ctx.beginPath();
          ctx.arc(X(view.bx + ux * len * u), Y(view.by + uy * len * u), Math.max(1, view.r * s * (1 - 0.75 * u)), 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
    // Sparks of the catches.
    let drawn = 0;
    for (let k = 0; k < MAX_PD_PARTICLES; k++) {
      const age = t - view.partT0[k];
      if (!(age >= 0) || age > view.partLife[k]) continue;
      const a = 1 - age / view.partLife[k];
      const x = view.partX[k] + view.partVx[k] * age;
      const y = view.partY[k] + view.partVy[k] * age + 1.2 * age * age;
      const size = Math.max(1.5, 0.008 * s * a);
      ctx.globalAlpha = a;
      ctx.fillStyle = k % 3 === 0 ? GOLD : o.bodyColor;
      ctx.fillRect(X(x) - size / 2, Y(y) - size / 2, size, size);
      drawn++;
    }
    ctx.restore();
    this.particlesDrawn = drawn;
  }

  /**
   * The score and lives above the field, the streak, "MISS!" and "GAME OVER" (screen space, part of the recording).
   * (--- paddle-look --- review fix: `exporting` – a recording or an export – leaves the controller's AUTO tag out of the clip.)
   */
  drawOverlay(ctx: CanvasRenderingContext2D, view: PaddleView, L: JdmRhythmLabels, exporting = false) {
    const f = view.field;
    const s = f.size;
    const cx = f.left + f.width / 2;
    const t = view.timeSec;
    const band = PD_CEILING * s;
    // --- plate-redesign --- the house look: the catches are the head block's counter ("7 / 20" under "catches"), the end its
    // verdict ("20 catches." with the best streak, or "Game over." with the catches as the result), and over the frame only
    // the lives as squares in the ball's colour. No word over the field, no veil.
    const h = houseFrame();
    if (h) {
      const goalOf = view.settings.goal ?? 0;
      const catches = L.catches ?? DEFAULT_JDM_RHYTHM_LABELS.catches!;
      if (view.over) {
        const words = this.endBanner.text;
        words.title = view.won ? (L.win ?? DEFAULT_JDM_RHYTHM_LABELS.win!)(view.hits) : L.gameOver;
        words.sub = "";
        words.color = "";
        words.swatch = undefined;
        words.maxWidth = f.width;
        words.result = view.won
          ? { value: String(view.bestStreak), label: L.bestStreak ?? DEFAULT_JDM_RHYTHM_LABELS.bestStreak! }
          : { value: String(view.hits), unit: goalOf > 0 ? `/ ${goalOf}` : "", label: catches };
        this.endBanner.drawAt(ctx, words, cx, f.top + 0.44 * s, s, 1000 * Math.max(0, t - view.overSec));
      } else handCounter({ value: String(view.hits), unit: goalOf > 0 ? `/ ${goalOf}` : "", label: catches });
      drawPaddleHouseBand(ctx, view, h, this.houseBall, !exporting && view.settings.auto ? paddleControllerTag(L.auto, view.settings.skill) : "");
      if (!view.settings.auto && t < 3) {
        ctx.save();
        ctx.font = textFont(Math.max(12, fitFont(ctx, L.moveHint, 0.03 * s, 0.9 * f.width, 500)));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = CLIP.dim;
        ctx.fillText(L.moveHint, cx, f.top + 0.45 * s);
        ctx.restore();
      }
      this.endBanner.endFrame();
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    // Score, big, in the band over the ceiling (it pops on a catch).
    const hitAge = t - view.lastHitSec;
    const pop = hitAge >= 0 && hitAge < 0.2 ? 1 + 0.25 * (1 - hitAge / 0.2) : 1;
    const fs = 0.5 * band * pop;
    ctx.font = clipFont(fs, 800);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f4f4f5";
    ctx.fillText(String(view.hits), cx, f.top + 0.55 * band);
    // --- finales-in-clip --- the goal beside the score ("/20", no words), gold once it is reached
    const goal = view.settings.goal ?? 0;
    if (goal > 0) {
      const w = ctx.measureText(String(view.hits)).width;
      ctx.font = clipFont(0.26 * band, 700);
      ctx.textAlign = "left";
      ctx.fillStyle = view.won ? GOLD : "rgba(244, 244, 245, 0.55)";
      ctx.fillText(`/${goal}`, cx + w / 2 + 0.04 * band, f.top + 0.62 * band);
      ctx.textAlign = "center";
    }
    const lfs = 0.2 * band;
    ctx.font = textFont(lfs, 600);
    ctx.fillStyle = "rgba(244, 244, 245, 0.6)";
    ctx.fillText(L.score, cx, f.top + 0.16 * band);
    // Lives: one square per miss still allowed + the ball in play (--- plate-redesign --- they were heart glyphs: no emoji
    // on a canvas, in any look; the same colours, places and count).
    const lives = view.settings.misses + 1;
    const left = Math.max(0, lives - view.misses);
    const hs = 0.22 * band;
    for (let i = 0; i < lives && i < 10; i++) {
      ctx.globalAlpha = i < left ? 1 : 0.25;
      ctx.fillStyle = i < left ? "#f43f5e" : "#71717a";
      ctx.fillRect(f.left + 0.03 * f.width + i * 1.05 * hs + 0.14 * hs, f.top + 0.5 * band - 0.36 * hs, 0.72 * hs, 0.72 * hs);
    }
    ctx.globalAlpha = 1;
    // The streak (right) and the controller (auto) or the controls hint (manual).
    ctx.textAlign = "right";
    ctx.font = textFont((exporting ? 0.24 : 0.18) * band, 700); // (--- paddle-look --- review fix: bigger in a clip, where the AUTO tag under it is left out)
    ctx.fillStyle = view.streak >= 10 ? GOLD : "rgba(244, 244, 245, 0.75)";
    if (view.streak >= 2) ctx.fillText(L.streak(view.streak), f.left + 0.97 * f.width, f.top + (exporting ? 0.5 : 0.36) * band);
    ctx.fillStyle = "rgba(244, 244, 245, 0.5)";
    ctx.font = textFont(0.15 * band, 600);
    if (!exporting) ctx.fillText(view.settings.auto ? paddleControllerTag(L.auto, view.settings.skill) : "", f.left + 0.97 * f.width, f.top + 0.68 * band); // --- uncap-all --- (review fix) (the Skill it plays)
    if (!view.settings.auto && t < 3) subText(ctx, L.moveHint, cx, f.top + 0.45 * s, Math.max(12, fitFont(ctx, L.moveHint, 0.035 * s, 0.92 * f.width, 700)), GOLD);
    // MISS!
    const missAge = t - view.lastMissSec;
    if (!view.over && missAge >= 0 && missAge < 0.9) {
      ctx.globalAlpha = missAge < 0.6 ? 1 : 1 - (missAge - 0.6) / 0.3;
      bannerText(ctx, L.miss, cx, f.top + 0.5 * s, 0.09 * s * (1 + 0.15 * Math.max(0, 1 - missAge / 0.15)), "#f87171");
      ctx.globalAlpha = 1;
    }
    // GAME OVER (--- finales-in-clip --- or the win card of a goal reached: gold, over a lighter veil).
    if (view.over) {
      const age = Math.max(0, t - view.overSec);
      const k = Math.min(1, age / 0.3);
      ctx.globalAlpha = (view.won ? 0.35 : 0.55) * k;
      ctx.fillStyle = "#000";
      ctx.fillRect(f.left, f.top, f.width, s);
      ctx.globalAlpha = 1;
      // --- verdict-plate --- (round two, B6) on the plate, kept inside the field's walls, over the ball still bouncing under the veil;
      // its entrance from the game's end
      const words = this.endBanner.text;
      words.title = view.won ? (L.win ?? DEFAULT_JDM_RHYTHM_LABELS.win!)(view.hits) : L.gameOver;
      words.sub = view.won ? (L.winSub ?? DEFAULT_JDM_RHYTHM_LABELS.winSub!)(view.bestStreak) : L.gameOverSub(view.hits, view.bestStreak);
      words.color = view.won ? GOLD : "#f87171";
      words.swatch = undefined; // --- plate-redesign --- (the house look's result is not this plate's)
      words.result = undefined;
      words.maxWidth = f.width;
      this.endBanner.drawAt(ctx, words, cx, f.top + 0.44 * s, s, 1000 * age);
    }
    ctx.restore();
    this.endBanner.endFrame(); // --- verdict-plate ---
  }
}

/* ------------------------------------------------------------------ the canvas dataset (tools and the smoke test) */

export const RUNNER_DATA_KEYS = ["rrEvents", "rrCleared", "rrLandings", "rrOnBeat", "rrJumps", "rrDeaths", "rrAttempt", "rrAuto", "rrBpm", "rrAlive", "rrCrossed", "rrFinished", "rrEndSec", "rrX", "rrCamX", "rrObstacles", "rrParticles"];
export const PADDLE_DATA_KEYS = ["pdHits", "pdMisses", "pdAllowed", "pdStreak", "pdBest", "pdOver", "pdFinished", "pdEndSec", "pdAuto", "pdTempo", "pdX", "pdWalls", "pdCeiling", "pdInPlay", "pdParticles", "pdGoal", "pdWon" /* --- finales-in-clip --- */];

export function writeRunnerDataset(view: RunnerView, layer: RunnerLayer, set: (key: string, value: string) => void) {
  set("rrEvents", String(view.course.events.length));
  set("rrCleared", String(view.cleared));
  set("rrLandings", String(view.landings));
  set("rrOnBeat", String(view.onBeat));
  set("rrJumps", String(view.jumps));
  set("rrDeaths", String(view.deaths));
  set("rrAttempt", String(view.attempt));
  set("rrAuto", view.auto ? "1" : "0");
  set("rrBpm", String(Math.round(view.bpm)));
  set("rrAlive", view.alive ? "1" : "0");
  set("rrCrossed", view.crossed ? "1" : "0");
  set("rrFinished", view.finished ? "1" : "0");
  set("rrEndSec", view.finished ? (view.crossSec + FINISH_HOLD_SEC).toFixed(3) : "");
  set("rrX", view.x.toFixed(2));
  set("rrCamX", (view.camX + CAMERA_AT * VIEW_UNITS).toFixed(2));
  set("rrObstacles", String(layer.obstaclesDrawn));
  set("rrParticles", String(layer.particlesDrawn));
}

export function writePaddleDataset(view: PaddleView, layer: PaddleLayer, set: (key: string, value: string) => void) {
  set("pdHits", String(view.hits));
  set("pdMisses", String(view.misses));
  set("pdAllowed", String(view.settings.misses));
  set("pdStreak", String(view.streak));
  set("pdBest", String(view.bestStreak));
  set("pdOver", view.over ? "1" : "0");
  set("pdFinished", view.finished ? "1" : "0");
  set("pdEndSec", view.finished ? (view.overSec + GAME_OVER_HOLD_SEC).toFixed(3) : "");
  set("pdAuto", view.settings.auto ? "1" : "0");
  set("pdTempo", view.tempo.toFixed(2));
  set("pdX", (view.px / PD_ASPECT).toFixed(3));
  set("pdWalls", String(view.wallHits));
  set("pdCeiling", String(view.ceilingHits));
  set("pdInPlay", view.inPlay ? "1" : "0");
  set("pdParticles", String(layer.particlesDrawn));
  set("pdGoal", String(view.settings.goal ?? 0)); // --- finales-in-clip ---
  set("pdWon", view.won ? "1" : "0");
}
