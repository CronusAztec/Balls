import type { PhysicsEngine } from "@/lib/physics/engine";
import {
  DEFAULT_CAMERA_SETTINGS,
  REPLAY_MIN_MS,
  REPLAY_POST_ROLL_MS,
  REPLAY_SPEED,
  SHAKE_DECAY_MS,
  SlowMotion,
  allBallsOutside,
  cameraFeaturesOn,
  cameraTransform,
  createCameraFrame,
  createCameraView,
  replayDurationMs,
  replayEligible,
  replayTimeAt,
  shakeAmplitude,
  slowViewEligible,
  shakeOffset,
  slowMoTimeScale, // --- string-battle-alive ---
  stepCameraView,
  type CameraSettings,
  type CameraTransform,
} from "@/lib/simulation/camera";
import { ReplayBuffer, type ReplayView } from "@/lib/simulation/replay";
import { StepInterpolator, type StepView } from "@/lib/simulation/stepInterpolation";
import { ACCENT } from "@/lib/site";

/**
 * Where the escape replay is: waiting for the run to end, holding on for the escape's post-roll, playing, or
 * played (until the run restarts).
 */
export type ReplayPhase = "idle" | "postroll" | "playing" | "done";

/** Balls (besides the followed one) that the zoom keeps in frame. */
const FIT_BALLS = 8;
const TWO_PI = Math.PI * 2;
const DATA_KEYS = ["cameraReplay", "cameraScale", "cameraTimeScale", "cameraShakes", "cameraSlowMo", "cameraReplays", "cameraSlowFrames", "cameraSlowStill", "cameraSlowLag"] as const;
/** The replay speed next to the label ("½×" at half speed). */
const SPEED_LABEL = REPLAY_SPEED === 0.5 ? "½×" : `${REPLAY_SPEED}×`;
/** --- slow-motion --- The label of a replay played at real time (the Slow motion switch off). */
const REAL_TIME_SPEED_LABEL = "1×";
/**
 * --- slow-motion --- The simulated time (ms) between two escape-replay entries with the Slow motion switch off: one 60 Hz frame
 * (a hair under, for the rounding of the engine's clock). The page then runs a dilated run's steps many to a frame, so one entry a
 * step would hold only 2 s × the dilation; one a frame of simulated time holds the last 2 s of what the viewer saw.
 */
const REPLAY_REAL_TIME_ENTRY_MS = 1000 / 60 - 1e-6;

// --- edge-fade ---
/** The fade's length at an edge of the exported square the world runs past, as a share of the square's side. */
const EDGE_FADE = 0.1;

/**
 * How far (px) the world fades out before an edge of the exported square of `side` px: 0 while the view keeps the arena (radius
 * `arena`, seen at `scale` with its centre `offset` world px off) inside the square, growing to `EDGE_FADE` as it runs past it.
 */
export function edgeFadeLength(arena: number, side: number, scale: number, offset: number): number {
  const over = scale * (arena + Math.abs(offset)) - side / 2;
  return EDGE_FADE * side * Math.max(0, Math.min(1, over / (0.05 * side)));
}

/** The fade under a picture that fills the whole canvas (String Battle's neon web), as a share of the square's side: it ends just outside the ring. */
const FULL_BLEED_FADE = 0.07;

/**
 * The fades [along the sides, along the top and bottom] (px) of a frame exported at `frame`: only where the frame goes on beyond
 * the square – the bars, or all round a square or landscape one's with `room` (the loop HUD's lines around the picture; a portrait
 * frame has them in its bars, and ends at the square's sides) – and only where the world runs past
 * it: a moved camera's (`view`, `edgeFadeLength()`), or a picture without an edge of its own (`fullBleed`).
 */
export function exportEdgeFades(frame: { width: number; height: number }, room: boolean, view: { scale: number; offsetX: number; offsetY: number }, arena: number, side: number, fullBleed: boolean): [number, number] {
  const moved = view.scale > 1.001 || Math.abs(view.offsetX) > 0.5 || Math.abs(view.offsetY) > 0.5;
  const length = (offset: number) => Math.max(fullBleed ? FULL_BLEED_FADE * side : 0, moved ? edgeFadeLength(arena, side, view.scale, offset) : 0);
  const around = room && frame.height <= frame.width; // (as loopHudRoom() in lib/loop/hud.ts)
  return [around || frame.width > frame.height ? length(view.offsetX) : 0, around || frame.height > frame.width ? length(view.offsetY) : 0];
}

/**
 * A zoomed or following camera pushes the rings past the exported square. Where the frame goes on beyond the square – the bars of a
 * 9:16 export – they ended there in a hard cut; this lays the page's background over the world with a gradient, so they fade out
 * before the edge. Drawn after the world and before the counters and texts, only while a recording or an export needs it.
 */
export class EdgeFade {
  private strip: HTMLCanvasElement | null = null;

  /** Fades one strip of the view (px): opaque background along its outer edge (`from`), none along the opposite one (`to`). */
  private fade(ctx: CanvasRenderingContext2D, dpr: number, x: number, y: number, w: number, h: number, from: readonly [number, number], to: readonly [number, number], paint: (g: CanvasRenderingContext2D) => void) {
    const strip = (this.strip ??= document.createElement("canvas"));
    const [pw, ph] = [Math.ceil(w * dpr), Math.ceil(h * dpr)];
    if (strip.width < pw) strip.width = pw;
    if (strip.height < ph) strip.height = ph;
    const g = strip.getContext("2d");
    if (!g || !(pw > 0 && ph > 0)) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, strip.width, strip.height);
    g.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr);
    paint(g);
    const ramp = g.createLinearGradient(from[0], from[1], to[0], to[1]);
    ramp.addColorStop(0, "rgba(0, 0, 0, 1)");
    ramp.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = ramp;
    g.fillRect(x, y, w, h);
    ctx.drawImage(strip, 0, 0, pw, ph, x, y, pw / dpr, ph / dpr);
  }

  /** Fades the world along the square's top and bottom by `fadeY` px and along its sides by `fadeX` (0: not there). `paint` draws the page's background over the whole view. */
  draw(ctx: CanvasRenderingContext2D, view: { width: number; height: number; dpr: number }, fadeX: number, fadeY: number, paint: (g: CanvasRenderingContext2D) => void) {
    if (!(fadeX > 0) && !(fadeY > 0)) return;
    const { width, height, dpr } = view;
    const side = Math.min(width, height);
    const left = (width - side) / 2;
    const top = (height - side) / 2;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    // (each strip starts 1 px outside the square: the export's crop is whole device px, so a hair beyond the edge can be in it)
    if (fadeY > 0) {
      this.fade(ctx, dpr, left, top - 1, side, fadeY + 1, [0, top], [0, top + fadeY], paint);
      this.fade(ctx, dpr, left, top + side - fadeY, side, fadeY + 1, [0, top + side], [0, top + side - fadeY], paint);
    }
    if (fadeX > 0) {
      this.fade(ctx, dpr, left - 1, top, fadeX + 1, side, [left, 0], [left + fadeX, 0], paint);
      this.fade(ctx, dpr, left + side - fadeX, top, fadeX + 1, side, [left + side, 0], [left + side - fadeX, 0], paint);
    }
    ctx.restore();
  }
}
// --- end edge-fade ---

/**
 * The canvas side of the cinematic camera (the maths lives in lib/simulation/camera.ts and replay.ts).
 * Canvas.tsx owns one per draw loop and calls it at fixed points of its frame:
 *
 *  - `timeScale()` before feeding the engine: the slow-motion factor for this frame (the engine still runs
 *    its fixed 60 Hz steps, it just gets less wall-clock time, so the physics stay deterministic);
 *  - `afterStep()` after every `engine.update()`: records the step into the replay buffer (and, with the slow
 *    motion on, keeps the step before it for the interpolation);
 *  - `frame()` once the physics are done: new wall breaks kick the shake, new near misses start the slow
 *    motion, and the end of an escape run starts the replay;
 *  - `replayView()` while drawing: the recorded walls and balls to draw instead of the live ones;
 *  - `slowView()` while drawing in slow motion: the balls and walls between the last two physics steps (the
 *    engine moves in whole 60 Hz steps, which a slowed clock runs only every few frames), so they glide instead
 *    of standing still and jumping;
 *  - `applyView()` in place of the classic camera follow: zoom + follow + shake, or false to let the
 *    classic follow run untouched when no camera feature needs the view;
 *  - `drawOverlay()` last, in screen space: the "REPLAY" badge (so it is part of recordings too);
 *  - `holdsEndScreen()` for the page: true while the replay is pending or playing;
 *  - `getSlowLagMs()` for the page: the real time the slow motion has added to this run so far (a recording's clip is
 *    measured on the run's pace, so it is extended by the lag – and its countdown runs on the same clock).
 *
 * It only reads the engine – except that a wall breaking inside the replayed window spawns the wall-break
 * particles again (`spawnWallBreakByStyle`, visual only: particles use Math.random, never the seeded
 * generator, and the run is already over). Nothing here can change a run.
 *
 * --- slow-motion --- `slowMotion` is the page's Slow motion switch (Canvas.tsx sets it every frame from the engine's
 * config). Off, every camera moment plays in real time while the stored settings stay as they are (the effective value is
 * the stored one AND the switch): `timeScale()` is 1, a near miss opens no window, a mode's dip is a no-op (counted in
 * `dipsSkipped`), no view is drawn between steps, the lag stays 0 and the escape replay plays at 1×.
 */
export class CinematicCamera {
  settings: CameraSettings = DEFAULT_CAMERA_SETTINGS;
  readonly view = createCameraView();
  readonly slowMo = new SlowMotion();
  readonly replay = new ReplayBuffer();
  /** The step before the latest one, for drawing the live slow motion between steps. */
  readonly steps = new StepInterpolator();
  private slow: StepView | null = null;
  private readonly frameIn = createCameraFrame();
  private readonly transform: CameraTransform = { scale: 1, tx: 0, ty: 0 };
  private readonly shake = { x: 0, y: 0 };
  private shakeAge = Infinity;
  private shakeSeed = 0;
  private phase: ReplayPhase = "idle";
  private replayElapsed = 0;
  private replayStart = 0;
  private replayEnd = 0;
  private replayBreak = 0;
  private replayMask = 0;
  private finishedAt = 0;
  private current: ReplayView | null = null;
  private lastElapsed = 0;
  private lastSeed = NaN;
  private lastBreaks = -1;
  private lastMisses = -1;
  private scaleNow = 1;
  /**
   * --- review fix (modes-gerald-odd) --- Real ms the slow motion has added to this run: every frame played in a window takes
   * `frameMs × (1 − timeScale)` longer than the run itself moves on. Reset with the run (`checkRestart()`).
   */
  private slowLagMs = 0;
  /** Shakes, slow-motion windows and replays in this run (mirrored onto the canvas as data-camera-* for tools and the smoke test). */
  private shakes = 0;
  private replays = 0;
  /** Frames drawn in a slow-motion window while the run plays, and those that drew the first ball exactly where the frame before did (a stutter). */
  private slowFrames = 0;
  private slowStill = 0;
  private running = false;
  private drawnId = NaN;
  private drawnX = NaN;
  private drawnY = NaN;
  // --- slow-motion ---
  /**
   * The Slow motion switch (`PhysicsConfig.slowMotion`, set by the canvas every frame): off, the near-miss slow motion, a
   * mode's dips and the replay's half speed give way to real time. The stored camera settings are never rewritten.
   */
  slowMotion = true;
  /** Dips a mode asked for while the switch was off (not applied; mirrored by the canvas as data-dips-skipped). */
  dipsSkipped = 0;
  /** The speed the running replay plays at, fixed when it starts (`REPLAY_SPEED`, or 1 with the switch off). */
  private replaySpeed = REPLAY_SPEED;
  // --- end slow-motion ---

  /** Real → simulation time factor for this frame: the slow-motion window, 1 otherwise (and around the replay). */
  timeScale(): number {
    // --- slow-motion --- the switch off: real time, whatever window or dip is open
    if (!this.slowMotion) {
      this.scaleNow = 1;
      return 1;
    }
    const s = this.settings;
    this.scaleNow = s.slowMoOnNearMiss && this.phase === "idle" ? this.slowMo.timeScale(s.slowMoMs, s.slowMoFactor) : 1;
    // --- string-battle-alive --- a mode's own dip (the String Battle's duel cuts), whatever the switch: the slower of the two
    if (this.phase === "idle" && this.dipElapsed < this.dipMs) this.scaleNow = Math.min(this.scaleNow, slowMoTimeScale(this.dipElapsed, this.dipMs, this.dipFactor, this.dipRampIn));
    return this.scaleNow;
  }

  // --- string-battle-alive ---
  /** Real ms into the mode's slow-motion dip (Infinity: none), its length and its time scale. */
  private dipElapsed = Infinity;
  private dipMs = 0;
  private dipFactor = 1;
  /** --- fl-heavy --- The dip's ease-in (real ms; undefined: slowMoTimeScale's own). */
  private dipRampIn: number | undefined = undefined;
  /** Dips started this run (mirrored as data-camera-dips). */
  dips = 0;
  /**
   * A mode asks for the balls to be drawn between steps (the String Battle's duel, whose cuts dip into slow motion with the
   * slow-motion switch off too): `slowView()` interpolates while it is set, as it does with the switch on.
   */
  modeSlowView = false;

  /**
   * A short slow-motion dip a mode asks for (the String Battle's duel: every cut, the final one longer): `ms` of real time
   * eased down to `factor` and back (`slowMoTimeScale()`), independent of the slow-motion switch, counted in the slow motion's
   * lag (`getSlowLagMs()`: a recording is extended by it). A dip inside a dip starts it again. Ignored around the replay.
   * --- fl-heavy --- `rampInMs` sets the ease-in (undefined: the slow motion's own): Fight League's hit stop passes 0, so the
   * frame after the cue (whose `timeScale()` samples the dip at 0 ms) already runs at `factor` and holds the impact frame.
   */
  dip(ms: number, factor: number, rampInMs?: number) {
    if (this.phase !== "idle" || !(ms > 0)) return;
    // --- slow-motion --- the switch off: the dip is counted, never applied (the mode's own counters and flashes go on)
    if (!this.slowMotion) {
      this.dipsSkipped++;
      return;
    }
    this.dipElapsed = 0;
    this.dipMs = ms;
    this.dipFactor = Number.isFinite(factor) ? factor : 1;
    this.dipRampIn = rampInMs !== undefined && rampInMs >= 0 ? rampInMs : undefined;
    this.dips++;
  }
  // --- end string-battle-alive ---

  getPhase(): ReplayPhase {
    return this.phase;
  }

  /** Real ms the slow motion has stretched this run by so far (0 without it; see `slowLagMs`). */
  getSlowLagMs(): number {
    return this.slowLagMs;
  }

  isReplaying() {
    return this.phase === "playing";
  }

  /** The page keeps the end screen (and a running recording) back while this is true: the replay is about to play or playing. */
  holdsEndScreen() {
    return this.phase === "postroll" || this.phase === "playing";
  }

  /** The recorded scene to draw instead of the live walls and balls, or null while live. */
  replayView(): ReplayView | null {
    return this.phase === "playing" ? this.current : null;
  }

  /**
   * With the slow motion switched on: the balls, walls and rotations `alpha` (the canvas' leftover accumulator ÷ one
   * step) of the way from the step before the latest one to the latest one, to draw instead of the engine's
   * whole-step positions – in a 0.2× window a step comes only every fifth frame, and the balls glide instead of
   * standing still and jumping. It draws one step behind the engine all the time the switch is on, not only inside a
   * window, so the view never jumps back or ahead by a step when a window opens or closes. Null with the switch off,
   * around the replay, or before two consecutive steps were captured – the canvas then draws the engine's state as
   * it always did. Call it after `frame()`.
   */
  slowView(engine: PhysicsEngine, alpha: number): StepView | null {
    this.slow = null;
    if (!this.interpolating(engine)) return null;
    this.slow = this.steps.sample(engine.getElapsedMs(), engine.getBalls(), engine.getCircularWalls(), engine.getWallRotations(), alpha);
    // Count the slow-motion frames that drew the first ball where it already was (mirrored for the smoke test).
    const balls = this.slow ? this.slow.balls : engine.getBalls();
    if (balls.length > 0) {
      const b = balls[0];
      if (this.running && this.scaleNow < 1 && b.id === this.drawnId) {
        this.slowFrames++;
        if (b.x === this.drawnX && b.y === this.drawnY) this.slowStill++;
      }
      this.drawnId = b.id;
      this.drawnX = b.x;
      this.drawnY = b.y;
    }
    return this.slow;
  }

  /** A restart or a mode change sends the engine clock back (or draws a new seed): forget the replay and the running effects. */
  private checkRestart(engine: PhysicsEngine) {
    const elapsed = engine.getElapsedMs();
    const seed = engine.getSeed();
    if (elapsed < this.lastElapsed || seed !== this.lastSeed) {
      this.replay.clear();
      this.steps.reset();
      this.slow = null;
      this.phase = "idle";
      this.current = null;
      this.replayElapsed = 0;
      this.slowMo.reset();
      this.slowMo.started = 0;
      this.shakeAge = Infinity;
      this.shakes = 0;
      this.replays = 0;
      this.slowFrames = 0;
      this.slowStill = 0;
      this.slowLagMs = 0;
      this.dipElapsed = Infinity; // --- string-battle-alive ---
      this.dips = 0;
      this.dipsSkipped = 0; // --- slow-motion ---
      this.drawnId = NaN;
      this.lastBreaks = engine.getWallBreakSerial();
      this.lastMisses = engine.getNearMissSerial();
    }
    this.lastElapsed = elapsed;
    this.lastSeed = seed;
  }

  /** The live view is drawn between steps: slow motion on, a ring mode, and no replay around (--- slow-motion --- never with the switch off). */
  private interpolating(engine: PhysicsEngine) {
    return this.slowMotion && (this.settings.slowMoOnNearMiss || this.modeSlowView) /* --- string-battle-alive --- */ && this.phase === "idle" && slowViewEligible(engine.getCurrentModeName());
  }

  private recording(engine: PhysicsEngine) {
    return this.settings.replayOnEscape && (this.phase === "idle" || this.phase === "postroll") && replayEligible(engine.getCurrentModeName());
  }

  /**
   * After every engine.update(): keeps the step for the slow motion's interpolation (while it is on) and records it
   * for the escape replay (only while a replay can follow).
   */
  afterStep(engine: PhysicsEngine) {
    this.checkRestart(engine);
    const t = engine.getElapsedMs();
    const walls = engine.getCircularWalls();
    const balls = engine.getBalls();
    if (this.interpolating(engine)) this.steps.capture(t, balls, walls, engine.getWallRotations());
    if (!this.recording(engine)) return;
    // --- slow-motion --- (the switch off: an entry a frame of simulated time, so a dilated run's buffer spans 2 s of real time;
    // a whole step is a frame, so an undilated run records every step as with it on – a time before the newest is a restart)
    const newest = this.replay.endTime();
    if (this.slowMotion || !(t >= newest && t - newest < REPLAY_REAL_TIME_ENTRY_MS)) this.replay.record(t, balls, walls, engine.getWallRotations(), engine.getBrokenWalls(), engine.getWallBreakSerial());
    let outer = 0;
    for (let i = 0; i < walls.length; i++) if (walls[i].radius > outer) outer = walls[i].radius;
    this.replay.noteEscape(t, allBallsOutside(balls, engine.config.width / 2, engine.config.height / 2, outer));
  }

  private kickShake(seed: number) {
    this.shakeAge = 0;
    this.shakeSeed = seed;
    this.shakes++;
  }

  /**
   * Once per frame after the physics. `running` is false while the run is paused or not started: the
   * shake, the slow-motion window and the replay only advance while it plays.
   */
  frame(engine: PhysicsEngine, frameMs: number, running: boolean) {
    this.checkRestart(engine);
    this.slow = null; // set again by this frame's slowView()
    this.running = running;
    const s = this.settings;
    const live = this.phase === "idle";
    const breaks = engine.getWallBreakSerial();
    if (this.lastBreaks < 0 || breaks < this.lastBreaks) this.lastBreaks = breaks;
    else if (breaks > this.lastBreaks) {
      this.lastBreaks = breaks;
      if (s.screenShake > 0 && live) this.kickShake(breaks);
    }
    const misses = engine.getNearMissSerial();
    if (this.lastMisses < 0 || misses < this.lastMisses) this.lastMisses = misses;
    else if (misses > this.lastMisses) {
      this.lastMisses = misses;
      if (s.slowMoOnNearMiss && live && this.slowMotion) this.slowMo.trigger(s.slowMoMs); // --- slow-motion --- (no window with the switch off)
    }
    // --- slow-motion --- the switch off: no window or dip stays open (turning it back on never resumes one) and the time scale is 1
    if (!this.slowMotion) {
      this.slowMo.reset();
      this.dipElapsed = Infinity;
      this.scaleNow = 1;
    }
    if (!running) return;
    // --- review fix (modes-gerald-odd) --- the real time this frame's slow motion added (this frame's time scale, see timeScale())
    if (this.phase === "idle") this.slowLagMs += frameMs * (1 - this.scaleNow);
    this.shakeAge += frameMs;
    this.slowMo.advance(frameMs, s.slowMoMs);
    if (this.dipElapsed < this.dipMs) this.dipElapsed += frameMs; // --- string-battle-alive --- (the dip runs in real time)

    if (this.phase === "idle") {
      if (s.replayOnEscape && replayEligible(engine.getCurrentModeName()) && engine.isSimulationFinished()) {
        this.finishedAt = engine.getElapsedMs();
        this.phase = "postroll";
      }
    }
    if (this.phase === "postroll") {
      // Keep recording until the escape's post-roll is in the buffer (Classic has it long before its run ends;
      // Accumulation, Portal and Colour Match end the moment the ball is out), then play.
      if (!s.replayOnEscape) this.phase = "done";
      else if (this.replay.isFrozen() || engine.getElapsedMs() - this.finishedAt >= REPLAY_POST_ROLL_MS) this.startReplay(engine);
    } else if (this.phase === "playing") {
      this.replayElapsed += frameMs;
      if (!s.replayOnEscape || this.replayElapsed >= replayDurationMs(this.replayEnd - this.replayStart, this.replaySpeed)) {
        this.phase = "done";
        this.current = null;
      }
    }
    if (this.phase === "playing") this.sampleReplay(engine);
  }

  private startReplay(engine: PhysicsEngine) {
    const buffer = this.replay;
    buffer.freeze();
    const start = buffer.windowStart();
    const end = buffer.endTime();
    if (!(buffer.size > 1 && end - start >= REPLAY_MIN_MS)) {
      this.phase = "done";
      return;
    }
    this.phase = "playing";
    this.replayStart = start;
    this.replayEnd = end;
    this.replayElapsed = 0;
    this.replaySpeed = this.slowMotion ? REPLAY_SPEED : 1; // --- slow-motion --- (the switch off: the replay plays at real time)
    this.replays++;
    this.slowMo.reset();
    this.shakeAge = Infinity;
    this.current = buffer.sample(start, engine.getCircularWalls());
    this.replayBreak = this.current ? this.current.breakSerial : 0;
    this.replayMask = this.current ? this.current.brokenMask : 0;
  }

  /** The replayed scene for this frame; a wall that breaks inside the window shakes the view and bursts again. */
  private sampleReplay(engine: PhysicsEngine) {
    const view = this.replay.sample(replayTimeAt(this.replayElapsed, this.replayStart, this.replayEnd, this.replaySpeed), engine.getCircularWalls());
    this.current = view;
    if (!view) return;
    if (view.breakSerial > this.replayBreak) {
      this.replayBreak = view.breakSerial;
      if (this.settings.screenShake > 0) this.kickShake(this.replayBreak);
    }
    const fresh = view.brokenMask & ~this.replayMask;
    this.replayMask = view.brokenMask;
    if (fresh === 0 || view.balls.length === 0) return;
    const cx = engine.config.width / 2;
    const cy = engine.config.height / 2;
    for (let w = 0; w < view.walls.length; w++) {
      if (!(fresh & (1 << w))) continue;
      // The burst goes where the ball crossing that wall is: the replayed ball nearest to its ring.
      const radius = view.walls[w].radius;
      let best = view.balls[0];
      let bestDist = Infinity;
      for (let k = 0; k < view.balls.length; k++) {
        const b = view.balls[k];
        const d = Math.abs(Math.hypot(b.x - cx, b.y - cy) - radius);
        if (d < bestDist) {
          bestDist = d;
          best = b;
        }
      }
      engine.spawnWallBreakByStyle(w, best.x, best.y);
    }
  }

  // --- beat-drop --- a mode that owns its camera (Beat Drop) applies the screen shake itself
  private readonly shakeInfo = { amount: 0, ageMs: 0, seed: 0 };
  /** The screen shake running this frame – its strength, age (ms) and seed, for `shakeOffset()` – or null while there is none. */
  shakeNow(): { amount: number; ageMs: number; seed: number } | null {
    const amount = this.settings.screenShake;
    if (!(amount > 0) || !(this.shakeAge < SHAKE_DECAY_MS)) return null;
    this.shakeInfo.amount = amount;
    this.shakeInfo.ageMs = this.shakeAge;
    this.shakeInfo.seed = this.shakeSeed;
    return this.shakeInfo;
  }
  // --- end beat-drop ---

  /** The camera needs the view: zoom (or a zoom still easing out), shake or the replay. */
  private ownsView() {
    const s = this.settings;
    return s.cameraZoom > 0 || s.screenShake > 0 || this.phase === "playing" || Math.abs(this.view.scale - 1) > 1e-3;
  }

  /**
   * Applies this frame's view transform – follow and zoom toward the first ball (the replayed one during the
   * replay), plus the shake – and returns true. Returns false when no camera feature needs the view: the
   * classic camera follow then runs as it always did, and the view picks up from its offset (`classicX/Y`,
   * the classic translation) so switching between the two never jumps.
   */
  applyView(ctx: CanvasRenderingContext2D, engine: PhysicsEngine, cameraFollow: boolean, cx: number, cy: number, arena: number, minDim: number, classicX: number, classicY: number): boolean {
    if (!this.ownsView()) {
      this.view.offsetX = -classicX;
      this.view.offsetY = -classicY;
      this.view.scale = 1;
      return false;
    }
    const s = this.settings;
    const f = this.frameIn;
    const replay = this.replayView();
    const balls = replay ? replay.balls : this.slow ? this.slow.balls : engine.getBalls();
    f.centerX = cx;
    f.centerY = cy;
    f.arena = arena;
    f.halfView = minDim / 2;
    f.zoom = s.cameraZoom;
    f.follow = cameraFollow || s.cameraZoom > 0;
    f.hasTarget = balls.length > 0;
    f.spread = 0;
    if (f.hasTarget) {
      const b = balls[0];
      f.targetX = b.x;
      f.targetY = b.y;
      // Keep the other balls in play (inside the arena) in frame when zooming.
      if (s.cameraZoom > 0) {
        const n = Math.min(balls.length, FIT_BALLS + 1);
        const inside = 1.2 * arena;
        for (let i = 1; i < n; i++) {
          const o = balls[i];
          if (Math.hypot(o.x - cx, o.y - cy) > inside) continue;
          const d = Math.hypot(o.x - b.x, o.y - b.y) + o.radius;
          if (d > f.spread) f.spread = d;
        }
      }
    }
    stepCameraView(this.view, f);
    let sx = 0;
    let sy = 0;
    if (s.screenShake > 0 && this.shakeAge < SHAKE_DECAY_MS) {
      shakeOffset(this.shakeAge, shakeAmplitude(s.screenShake, minDim), this.shakeSeed, this.shake);
      sx = this.shake.x;
      sy = this.shake.y;
    }
    const t = cameraTransform(this.view, cx, cy, sx, sy, this.transform);
    ctx.translate(t.tx, t.ty);
    if (t.scale !== 1) ctx.scale(t.scale, t.scale);
    return true;
  }

  /**
   * The "REPLAY" badge – a blinking red dot, the label, the speed and a progress bar – centred at the top
   * of the square the recorder exports, or at its bottom when the top text is in use there. `topMin` (screen
   * px) keeps a badge at the top below something already drawn there – the teams' scoreboard.
   */
  drawOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, label: string, atBottom: boolean, topMin = 0) {
    if (this.phase !== "playing") return;
    const minDim = Math.min(width, height);
    const fs = Math.max(11, 0.034 * minDim);
    const speed = this.replaySpeed === REPLAY_SPEED ? SPEED_LABEL : REAL_TIME_SPEED_LABEL; // --- slow-motion --- ("1×" with the switch off)
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `900 ${fs}px sans-serif`;
    const labelW = ctx.measureText(label).width;
    ctx.font = `700 ${0.8 * fs}px sans-serif`;
    const speedW = ctx.measureText(speed).width;
    const dot = 0.28 * fs;
    const pad = 0.55 * fs;
    const gapW = 0.45 * fs;
    const w = pad + 2 * dot + gapW + labelW + gapW + speedW + pad;
    const h = 1.8 * fs;
    const margin = 0.6 * fs;
    const x = width / 2 - w / 2;
    const y = atBottom ? height / 2 + minDim / 2 - margin - h - 0.35 * fs - 2 : Math.max(height / 2 - minDim / 2 + margin, topMin > 0 ? topMin + 0.5 * margin : 0);
    // Pill
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.moveTo(x + h / 2, y);
    ctx.lineTo(x + w - h / 2, y);
    ctx.arc(x + w - h / 2, y + h / 2, h / 2, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + h / 2, y + h);
    ctx.arc(x + h / 2, y + h / 2, h / 2, Math.PI / 2, (3 * Math.PI) / 2);
    ctx.closePath();
    ctx.fill();
    // Blinking red dot
    ctx.globalAlpha = 0.55 + 0.45 * Math.cos((TWO_PI * this.replayElapsed) / 900);
    ctx.fillStyle = "#ef4444";
    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x + pad + dot, y + h / 2, dot, 0, TWO_PI);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Label and speed
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${fs}px sans-serif`;
    const tx = x + pad + 2 * dot + gapW;
    ctx.fillText(label, tx, y + h / 2);
    ctx.fillStyle = ACCENT;
    ctx.font = `700 ${0.8 * fs}px sans-serif`;
    ctx.fillText(speed, tx + labelW + gapW, y + h / 2);
    // Progress bar under the pill
    const duration = replayDurationMs(this.replayEnd - this.replayStart, this.replaySpeed);
    const progress = duration > 0 ? Math.min(1, this.replayElapsed / duration) : 1;
    const by = y + h + 0.35 * fs;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + h / 2, by, w - h, 2);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = ACCENT;
    ctx.fillRect(x + h / 2, by, (w - h) * progress, 2);
    ctx.restore();
  }

  /**
   * Mirrors the camera state onto the canvas element (data-camera-*) while any camera feature is on, for tools
   * and the smoke test: the replay phase, the view scale, the time scale, the shake / slow-motion / replay
   * counts, the slow-motion frames drawn (and how many of them stood still) and the real ms the slow motion added to the
   * run (data-camera-slow-lag). Removed again when the camera is off.
   */
  syncData(canvas: HTMLCanvasElement) {
    const data = canvas.dataset;
    if (!cameraFeaturesOn(this.settings) && this.phase === "idle") {
      if (data.cameraReplay !== undefined) for (const key of DATA_KEYS) delete data[key];
      return;
    }
    setData(data, "cameraReplay", this.phase);
    setData(data, "cameraScale", this.view.scale.toFixed(2));
    setData(data, "cameraTimeScale", this.scaleNow.toFixed(2));
    setData(data, "cameraShakes", String(this.shakes));
    setData(data, "cameraSlowMo", String(this.slowMo.started));
    setData(data, "cameraReplays", String(this.replays));
    setData(data, "cameraSlowFrames", String(this.slowFrames));
    setData(data, "cameraSlowStill", String(this.slowStill));
    setData(data, "cameraSlowLag", String(Math.round(this.slowLagMs))); // --- review fix (modes-gerald-odd) --- the real ms the slow motion added
  }
}

/** Writes a data-* attribute only when it changed. */
function setData(data: DOMStringMap, key: (typeof DATA_KEYS)[number], value: string) {
  if (data[key] !== value) data[key] = value;
}
