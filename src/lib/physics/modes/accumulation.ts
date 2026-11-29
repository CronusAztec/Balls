import type { Ball, GameMode, ModeContext, WallHitResult } from "../types";
import { arenaRadius, normalizeAngle, passableGap, TWO_PI } from "../types";
import { ringPassRadius } from "../ballStats";
import { breathingScale } from "../extras"; // --- aimed-launch --- (A-g7 review: the breathing wall's radius over the flight)
import { cruiseSpeed } from "../multipliers"; // --- gerald-multipliers ---
import { RING_CHORD_HZ } from "../ringEscape";
import { freezeThumpHz, icePlinkHz, timerPluckHz } from "../ringVoices"; // --- ring-voices ---

// --- aimed-launch --- (round two A10a)
/** How far (radians) the aimed first launch stays from either edge of the gap: 60 degrees. */
export const AIMED_LAUNCH_CLEARANCE = Math.PI / 3;
/** The first ball's next bounce keeps this far (radians) from the gap's edges, as the ring will have turned by then … */
const STEER_MARGIN = 0.12;
/** … plus this much per second of flight (the prediction drifts with time). */
const STEER_MARGIN_PER_SEC = 0.1;
/** Its rebound is turned this far at a time (3 degrees) … */
const STEER_STEP = Math.PI / 60;
/**
 * … and stays within this of the wall's inward normal (60 degrees), so it always leaves the wall: (A-g7 review) the engine's own
 * scatter of a rebound (engine.ts, `scatter`), so a turned rebound is one the engine could have played (80 degrees before).
 */
const STEER_FAN = Math.PI / 3;
/** The flight is followed in steps of this many seconds, for at most `STEER_HORIZON_SEC`. */
const FLIGHT_DT = 1 / 120;
const STEER_HORIZON_SEC = 3;

/**
 * The aimed first launch's angle for the draw `u` (0 to 1): spread evenly over the ring outside the gap and 60 degrees either
 * side of it, where the gap is now, so the first ball cannot leave on its first flight (final review m1-accumulation-duds: 1 in
 * 6 first visits was over in under a second, "after 0 frozen balls"). A gap too wide to leave that arc aims straight away from
 * its middle. (A-g7 review) In the next sub-step, once the ring's rate is measured, the launch is forecast like a rebound
 * (`steerFromGap()`, with no fan: from the middle the ball may leave any way), for a ring turning fast, a strong gravity or a
 * breathing wall carry the gap into the first flight's path.
 */
export function aimedLaunchAngle(u: number, ctx: ModeContext): number {
  const wall = ctx.getCircularWalls()[0];
  const gap = wall?.gaps[0];
  if (!gap) return u * Math.PI * 2;
  const rotation = ctx.getWallRotations()[0] || 0;
  let width = gap.endAngle - gap.startAngle;
  if (width < 0) width += TWO_PI;
  const arc = TWO_PI - width - 2 * AIMED_LAUNCH_CLEARANCE;
  if (arc <= 0) return gap.startAngle + rotation + width / 2 + Math.PI;
  return gap.endAngle + rotation + AIMED_LAUNCH_CLEARANCE + u * arc;
}

/**
 * Where a rebound at `angle` meets the ring next: the contact's angle and the seconds of flight, followed in small steps as the
 * engine moves a ball – gravity (scaled by the ball speed, as the engine scales it), the wind, the drag, the boost back to
 * the cruising speed and (A-g7 review) a breathing wall's radius over the flight; not the frozen balls, for there are none while
 * the first ball flies – or null when it does not within the horizon. (Not an exit that jumps or flees: it moves by itself.)
 */
function nextContact(ctx: ModeContext, ball: Ball, angle: number, speed: number, radius: number): { angle: number; sec: number } | null {
  const extras = ctx.getPhysicsExtras();
  // (A-g7 review) a breathing wall: the ring's radius over the flight, from its radius now and the pulse (1 when it does not breathe)
  const amplitude = extras.breathingAmplitude;
  const now = ctx.getElapsedMs() / 1000;
  const pulse = (sec: number) => Math.max(0, breathingScale(amplitude, extras.breathingSpeed, now + sec));
  const baseRadius = amplitude !== 0 && pulse(0) > 0 ? radius / pulse(0) : radius;
  const base = ctx.config.ballSpeed || 400;
  const ax = extras.windX * base;
  const ay = (ctx.config.gravity || 0) * (base / 300) * (ball.gravityScale ?? 1) + extras.windY * base;
  const keep = extras.airDrag > 0 ? Math.pow(Math.max(0, 1 - extras.airDrag), 60 * FLIGHT_DT) : 1;
  const cruise = cruiseSpeed(ball, base);
  const boost = 1 + 0.5 * FLIGHT_DT;
  let x = ball.x - ctx.config.width / 2;
  let y = ball.y - ctx.config.height / 2;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  const steps = Math.ceil(STEER_HORIZON_SEC / FLIGHT_DT);
  for (let i = 1; i <= steps; i++) {
    vx = (vx + ax * FLIGHT_DT) * keep;
    vy = (vy + ay * FLIGHT_DT) * keep;
    const now = Math.hypot(vx, vy);
    if (now > 0 && now < cruise) {
      vx *= boost;
      vy *= boost;
    }
    x += vx * FLIGHT_DT;
    y += vy * FLIGHT_DT;
    const reach = (amplitude !== 0 ? baseRadius * pulse(i * FLIGHT_DT) : radius) - ball.radius - 2;
    if (x * vx + y * vy > 0 && Math.hypot(x, y) >= reach) return { angle: Math.atan2(y, x), sec: i * FLIGHT_DT };
  }
  return null;
}

/** How far (radians) `angle` lies outside the gap's span of `start` to `start + width` (0 inside it). */
function outsideGap(angle: number, start: number, width: number): number {
  const into = normalizeAngle(angle - start);
  return into <= width ? 0 : Math.min(TWO_PI - into, into - width);
}

/**
 * The first ball's rebound as the engine just set it, turned by the least that will do (3 degrees at a time, either way, within
 * `fan` of the wall's inward normal – the engine's own 60 degrees of scatter –, at its own speed) so that its next bounce misses
 * the gap where the turning ring will carry it (`ringRate`, rad/s): the ball does not head for the way out, so a run almost never
 * ends before a ball freezes (an exit that jumps can still land in its path). A rebound already clear, or one that no turn clears,
 * stays as it is. (A-g7 review) The launch from the middle passes a `fan` of π: any way. Draws nothing.
 */
export function steerFromGap(ctx: ModeContext, ball: Ball, ringRate: number, fan = STEER_FAN): void {
  const wall = ctx.getCircularWalls()[0];
  const gap = wall?.gaps[0];
  const speed = Math.hypot(ball.vx, ball.vy);
  if (!gap || !(speed > 0)) return;
  let width = gap.endAngle - gap.startAngle;
  if (width < 0) width += TWO_PI;
  const rotation = ctx.getWallRotations()[0] || 0;
  const inward = Math.atan2(ctx.config.height / 2 - ball.y, ctx.config.width / 2 - ball.x);
  const clear = (angle: number) => {
    const hit = nextContact(ctx, ball, angle, speed, wall.radius);
    if (!hit) return true;
    const margin = STEER_MARGIN + Math.atan2(ball.radius, wall.radius) + STEER_MARGIN_PER_SEC * hit.sec;
    return outsideGap(hit.angle, gap.startAngle + rotation + ringRate * hit.sec, width) > margin;
  };
  const natural = Math.atan2(ball.vy, ball.vx);
  if (clear(natural)) return;
  for (let k = 1; k * STEER_STEP <= 2 * Math.min(fan, Math.PI); k++) {
    for (const sign of [1, -1]) {
      const angle = natural + sign * k * STEER_STEP;
      let off = normalizeAngle(angle - inward);
      if (off > Math.PI) off = TWO_PI - off;
      if ((fan >= Math.PI || off <= fan) && clear(angle)) {
        ball.vx = Math.cos(angle) * speed;
        ball.vy = Math.sin(angle) * speed;
        return;
      }
    }
  }
}
// --- end aimed-launch ---

export interface FrozenBall {
  x: number;
  y: number;
  radius: number;
  color: string;
  /** --- ring-voices --- Simulation time (ms) the ball froze: the canvas bursts its frost from then. */
  atMs: number;
}

/**
 * Accumulation: the ball has a limited time to escape. When the timer runs out it freezes
 * in place and becomes an obstacle for the next ball. Optional spikes on the outer wall
 * freeze the ball on contact. (--- aimed-launch --- round two A10a) The aimed first launch, off at
 * the link base, keeps the first ball from the gap until it freezes.
 */
export class AccumulationMode implements GameMode {
  readonly name = "accumulation";
  private timer = 0;
  private timerMax = 4000;
  private frozenBalls: FrozenBall[] = [];
  private escaped = false;
  private spikesEnabled = false;
  private spikeCount = 6;
  private spikeAngles: number[] = [];
  private spikeLength = 0;
  // --- aimed-launch --- (round two A10a: off, the link base)
  private aimedLaunch = false;
  /** The ring's turn (rad/s) over the last step and where it stood: the steering's forecast of the gap. */
  private ringRate = 0;
  private lastRotation = 0;
  /** The first ball bounced off the ring this sub-step: its rebound is checked once the engine has set it. */
  private reboundToSteer = false;
  /** (A-g7 review) An aimed ball was just launched: its first flight is checked once the ring's rate is measured. */
  private launchToSteer = false;

  init(ctx: ModeContext) {
    this.frozenBalls = [];
    this.escaped = false;
    this.timer = this.timerMax;
    this.ringRate = 0; // --- aimed-launch ---
    this.lastRotation = ctx.getWallRotations()[0] || 0;
    this.reboundToSteer = false;
    this.launchToSteer = false;
    ctx.setDestructionMode(false);
    ctx.setInfiniteMode(false);
    ctx.setBounceSpeedMultiplier(1);
    this.generateSpikeAngles(ctx);
    this.spawnBall(ctx);
  }

  onPreUpdate(ctx: ModeContext, dtMs: number) {
    if (this.escaped) return;
    // --- aimed-launch --- the ring's turn this step (the engine turned it just before), for the steering's forecast
    const rotation = ctx.getWallRotations()[0] || 0;
    let turned = normalizeAngle(rotation - this.lastRotation);
    if (turned > Math.PI) turned -= TWO_PI;
    if (dtMs > 0) this.ringRate = turned / (dtMs / 1000);
    this.lastRotation = rotation;
    this.timer -= dtMs;
    if (this.timer <= 0 && !this.escaped) {
      const balls = ctx.getBalls();
      const active = balls.find((b) => !b.frozen);
      if (active) {
        this.freezeSound(ctx, false); // --- ring-voices --- (the timer's freeze is heard: the thump a step lower per ball frozen, the crack over it)
        this.frozenBalls.push({ x: active.x, y: active.y, radius: active.radius, color: active.color, atMs: ctx.getElapsedMs() });
        ctx.setBalls(balls.filter((b) => b.id !== active.id));
      }
      ctx.setBounceSpeedMultiplier(1);
      this.spawnBall(ctx);
      this.timer = this.timerMax;
    }
  }

  onBallStep() {}

  onPostSubStep(ctx: ModeContext) {
    if (this.escaped) return;
    let balls = ctx.getBalls();
    let active = balls.find((b) => !b.frozen);
    // --- aimed-launch --- (round two A10a) the first ball's rebound, as the engine set it, kept from the gap until it freezes
    if (this.reboundToSteer) {
      this.reboundToSteer = false;
      if (active && this.frozenBalls.length === 0) steerFromGap(ctx, active, this.ringRate);
    }
    // (A-g7 review) the aimed launch, forecast like a rebound with the ring's measured rate (a turning ring, gravity, the wind):
    // from the middle the ball may leave any way, so the turn has no fan
    if (this.launchToSteer) {
      this.launchToSteer = false;
      if (active) steerFromGap(ctx, active, this.ringRate, Math.PI);
    }

    // Spike collisions on the outer wall.
    if (active && this.spikesEnabled && this.spikeAngles.length > 0) {
      const walls = ctx.getCircularWalls();
      if (walls.length > 0) {
        const wall = walls[0];
        const rotation = ctx.getWallRotations()[0] || 0;
        const cx = ctx.config.width / 2;
        const cy = ctx.config.height / 2;
        const dx = active.x - cx;
        const dy = active.y - cy;
        const dist = Math.hypot(dx, dy);
        let angle = Math.atan2(dy, dx);
        if (angle < 0) angle += TWO_PI;
        const innerR = wall.radius - this.spikeLength;
        for (const spike of this.spikeAngles) {
          const sa = (((spike + rotation) % TWO_PI) + TWO_PI) % TWO_PI;
          if (dist + active.radius >= innerR && dist - active.radius <= wall.radius) {
            let d = angle - sa;
            if (d > Math.PI) d -= TWO_PI;
            if (d < -Math.PI) d += TWO_PI;
            const tolerance = 0.06 * (1 - 0.6 * ((wall.radius - dist) / this.spikeLength)) + Math.atan2(active.radius, dist);
            if (Math.abs(d) < tolerance) {
              this.freezeSound(ctx, true); // --- ring-voices --- (a spike's freeze: a thump and a crack where the engine's tone was)
              this.frozenBalls.push({ x: active.x, y: active.y, radius: active.radius, color: active.color, atMs: ctx.getElapsedMs() });
              ctx.setBalls(balls.filter((b) => b.id !== active!.id));
              ctx.setBounceSpeedMultiplier(1);
              this.spawnBall(ctx);
              this.timer = this.timerMax;
              balls = ctx.getBalls();
              active = balls.find((b) => !b.frozen);
              break;
            }
          }
        }
      }
    }

    // Collisions with frozen balls.
    for (const ball of balls) {
      for (const frozen of this.frozenBalls) {
        const dx = ball.x - frozen.x;
        const dy = ball.y - frozen.y;
        const dist = Math.hypot(dx, dy);
        const minDist = ball.radius + frozen.radius;
        if (dist < minDist && dist > 0) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          ball.x += nx * overlap;
          ball.y += ny * overlap;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
          }
          const mult = ctx.getBounceSpeedMultiplier();
          const target = cruiseSpeed(ball, ctx.config.ballSpeed || 400) * mult; // --- gerald-multipliers --- the speed multiplier
          const speed = Math.hypot(ball.vx, ball.vy);
          if (speed > 0) {
            ball.vx = (ball.vx / speed) * target;
            ball.vy = (ball.vy / speed) * target;
          }
          if (ctx.isBouncierEnabled()) ctx.setBounceSpeedMultiplier(mult + (ctx.getBouncierIncrement?.() ?? 0.03)); // --- uncap-all --- (the Bounciness' gain, no ceiling)
          ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, loop: "pluck", frequency: icePlinkHz(this.frozenBalls.indexOf(frozen)), level: 0.5, loopBright: true, melody: false, ringVoice: "contact" }); // --- ring-voices --- (a plink off the ice)
        }
      }
    }
  }

  /** --- ring-voices --- A bounce off the ring: a pluck that climbs as the ball's timer runs down, instead of the engine's tone. */
  onWallHit(ctx?: ModeContext, _ball?: Ball, wallIndex = 0): WallHitResult | void {
    if (!ctx || this.escaped) return;
    if (this.aimedLaunch && this.frozenBalls.length === 0 && wallIndex === 0) this.reboundToSteer = true; // --- aimed-launch ---
    ctx.addPendingSoundEvent({ type: "hit", wallIndex, loop: "pluck", frequency: timerPluckHz(this.timer, this.timerMax), level: 0.7, melody: false, ringVoice: "contact" });
    return { suppressSound: true };
  }
  onGapPass() {
    return true;
  }

  onPostUpdate(ctx: ModeContext) {
    if (this.escaped) return;
    const walls = ctx.getCircularWalls();
    if (walls.length === 0) return;
    const active = ctx.getBalls().find((b) => !b.frozen);
    if (!active) return;
    const wall = walls[0];
    const cx = ctx.config.width / 2;
    const cy = ctx.config.height / 2;
    if (Math.hypot(active.x - cx, active.y - cy) > wall.radius + active.radius + 10) {
      this.escaped = true;
      ctx.getBrokenWalls().add(0);
      ctx.spawnConfetti(active.x, active.y);
      // --- ring-voices --- the way out resolves on the chord (still the "gap" event the camera's shake and the finder count)
      ctx.addPendingSoundEvent({ type: "gap", wallIndex: 0, loop: "chord", frequency: RING_CHORD_HZ, level: 1, melody: false, ringVoice: "contact" });
    }
  }

  onConfigChange(ctx: ModeContext, sizeChanged: boolean, _wallCountChanged: boolean, gapChanged: boolean) {
    if (sizeChanged || gapChanged) {
      const radius = arenaRadius(ctx.config);
      const gap = passableGap(ctx.config.gapSize || 0.3, radius, ringPassRadius(ctx.config, this.name)); // (wide enough for the ball)
      const start = 0.25 * Math.PI;
      ctx.setCircularWalls([{ radius, gaps: [{ startAngle: start, endAngle: start + gap }] }]);
      ctx.setWallRotations([0]);
    }
    return true;
  }
  shouldSkipWallCollision() {
    return false;
  }
  isFinished() {
    return this.escaped;
  }
  getState() {
    return {
      frozenBalls: this.frozenBalls,
      accumulationTimer: this.timer,
      accumulationTimerMax: this.timerMax,
      accumulationEscaped: this.escaped,
      spikesEnabled: this.spikesEnabled,
      spikeCount: this.spikeCount,
      spikeAngles: this.spikeAngles,
      spikeLength: this.spikeLength,
    };
  }

  getFrozenBalls() {
    return this.frozenBalls;
  }
  getTimer() {
    return this.timer;
  }
  getTimerMax() {
    return this.timerMax;
  }
  hasEscaped() {
    return this.escaped;
  }
  getSpikesEnabled() {
    return this.spikesEnabled;
  }
  getSpikeCount() {
    return this.spikeCount;
  }
  getSpikeAngles() {
    return this.spikeAngles;
  }
  getSpikeLength() {
    return this.spikeLength;
  }
  setTimerMax(ms: number) {
    const previous = this.timerMax;
    this.timerMax = ms;
    if (!this.escaped && previous > 0) this.timer = (this.timer / previous) * ms;
  }
  setSpikesEnabled(enabled: boolean, ctx?: ModeContext) {
    this.spikesEnabled = enabled;
    if (ctx) this.generateSpikeAngles(ctx);
  }
  setSpikeCount(count: number, ctx?: ModeContext) {
    this.spikeCount = count;
    if (ctx) this.generateSpikeAngles(ctx);
  }
  // --- aimed-launch --- (round two A10a)
  /** The aimed first launch: the run's first ball leaves at least `AIMED_LAUNCH_CLEARANCE` from the gap (read at the next init), and its rebounds miss the gap until it freezes. */
  setAimedLaunch(on: boolean) {
    this.aimedLaunch = on;
  }
  getAimedLaunch() {
    return this.aimedLaunch;
  }
  // --- end aimed-launch ---
  repositionFrozenBalls(sx: number, sy: number, oldCx: number, oldCy: number, newCx: number, newCy: number) {
    for (const f of this.frozenBalls) {
      f.x = newCx + (f.x - oldCx) * sx;
      f.y = newCy + (f.y - oldCy) * sy;
    }
  }

  /**
   * --- ring-voices --- A freeze: a thump a step lower for every ball already frozen, a glassy crack over it. On a spike the
   * thump stands for the hit the engine's tone was (a "contact"); the timer's freeze had no sound, and the crack is on top of
   * either: those are "extra" (review fix B2: a visitor's own sound leaves them out, the crew's measured moments do not count them).
   */
  private freezeSound(ctx: ModeContext, onSpike: boolean) {
    const frozen = this.frozenBalls.length;
    ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, loop: "land", frequency: freezeThumpHz(frozen), level: 0.9, melody: false, ringVoice: onSpike ? "contact" : "extra" });
    ctx.addPendingSoundEvent({ type: "hit", wallIndex: 0, loop: "pluck", frequency: icePlinkHz(frozen), level: 0.6, loopBright: true, melody: false, ringVoice: "extra" });
  }

  private spawnBall(ctx: ModeContext) {
    const draw = ctx.random();
    // --- aimed-launch --- (round two A10a) the same one draw either way; off (the link base) it is the launch angle as it always was
    const aimed = this.aimedLaunch && this.frozenBalls.length === 0;
    const a = aimed ? aimedLaunchAngle(draw, ctx) : draw * Math.PI * 2;
    this.launchToSteer = aimed; // (A-g7 review) its first flight is forecast in the next sub-step
    const speed = ctx.config.ballSpeed || 400;
    ctx.addBall({
      x: ctx.config.width / 2,
      y: ctx.config.height / 2,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: ctx.config.ballRadius || 8,
      color: ctx.config.ballColor || "#FFFFFF",
    });
  }

  private generateSpikeAngles(ctx: ModeContext) {
    this.spikeAngles = [];
    if (!this.spikesEnabled || this.spikeCount <= 0) return;
    const walls = ctx.getCircularWalls();
    if (walls.length === 0) return;
    const wall = walls[0];
    this.spikeLength = 0.15 * wall.radius;
    const gap = wall.gaps[0];
    if (!gap) return;
    let gapWidth = gap.endAngle - gap.startAngle;
    if (gapWidth < 0) gapWidth += TWO_PI;
    const start = gap.endAngle + 0.15;
    const span = TWO_PI - gapWidth - 0.3;
    if (span <= 0) return;
    for (let i = 0; i < this.spikeCount; i++) {
      this.spikeAngles.push((start + (span / (this.spikeCount + 1)) * (i + 1)) % TWO_PI);
    }
  }
}
