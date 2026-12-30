import type { Obstacle } from "./obstacles";
import type { BallMultipliers, MultiplierConfig, MultiplierRuntime } from "./multipliers"; // --- gerald-multipliers ---
import type { EditorObstacle } from "./obstacleEditor"; // --- obstacle-editor ---
import type { Keyframe } from "@/lib/simulation/timeline"; // --- timeline ---
import type { BeatDropPadKind } from "@/lib/simulation/beatDropPlan"; // --- beat-drop ---
import type { BounceMathConfig } from "@/lib/simulation/bounceMath"; // --- bounce-math ---
import type { UnlimitedConfig } from "./limits"; // --- unlimited ---
import type { ExitBehavior } from "./exitSplat"; // --- gerald-exit-splat ---
import type { GapLayout, RingSpin } from "./ringEscape"; // --- ring-escape ---

/**
 * Shared types for the physics engine and its game modes.
 *
 * The engine (engine.ts) owns balls, walls, obstacles, particles and the RNG. Each game mode is a
 * small plugin that implements the GameMode interface and mutates the simulation through
 * the ModeContext it receives. To add a new mode, create a class in ./modes, register it in
 * ./modes/index.ts and add its id to MODE_IDS below.
 */

export const MODE_IDS = [
  "classic",
  "accumulation",
  "multiply",
  "lines",
  "paint",
  "target",
  "portal",
  "shatter",
  "colorMatch",
  "grow",
  "drop",
  "box",
  "pendulum",
  // --- jdm-polyrhythm ---
  "polyrhythm",
  // --- jdm-collisions ---
  "collide",
  // --- gerald-glass ---
  "glass",
  // --- gerald-multipliers ---
  "multipliers",
  // --- jdm-double-pendulum ---
  "doublePendulum",
  // --- jdm-illusions ---
  "illusion",
  // --- odd-string-battle ---
  "stringBattle",
  // --- odd-power-layers ---
  "powerLayers",
  // --- jdm-race ---
  "race",
  // --- jdm-arena-games --- Bouncing Square Battle Royale and Capture the Flag
  "battle",
  "ctf",
  // --- jdm-rhythm-runner --- Beat Runner (a Geometry Dash-style runner on the beat) and Paddle Keep-Up (a moving platform)
  "runner",
  "paddle",
  // --- gerald-vortex --- Sound Vortex
  "vortex",
  // --- gerald-journey --- Journey: a multi-stage commute home
  "journey",
  // --- gerald-bullseye --- Bullseye (a scoring target at the bottom of a peg field)
  "bullseye",
  // --- beat-drop --- Beat Drop (a ball landing on obstructions that fly in on the beat)
  "beatDrop",
  // --- odd-territory --- Territory (pong-wars teams painting a tile map)
  "territory",
  // --- odd-maze --- Maze escape (oddplayground: balls race through a seeded maze, leaving a red trail)
  "maze",
  // --- gerald-conveyor --- Conveyor Belt (a belt drops a ball into the arena below every few seconds)
  "conveyor",
  // --- orb-grid --- Bouncing Orbs (thousands of varied bouncing orbs forming a 3D wave)
  "orbGrid",
  // --- fight-league --- Fight League (weapon-wielding fighter balls duel with HP, abilities and stats; the arena games' family)
  "fightLeague",
  // --- land-claim --- Land Claim (balls knock the top blocks off the columns lining the arena; every eighth block a new ball)
  "landClaim",
  // --- colour-sort --- Colour Sort (balls sorted into a bullseye by one-way colour gates on rotating rings, then mixed again)
  "colourSort",
  // --- chord-stars --- Chord Stars (balls in a circle drawing star polygons that all close at the same moment; the loop family)
  "starChords",
  // --- bead-hoops --- Spinning Hoops (beads on spinning hoops climb in order as the spin passes each hoop's critical speed)
  "hoops",
  // --- ellipse-foci --- Focus Shot (an elliptical pool: a volley fired from one focus converges on the other every transit; the loop family)
  "ellipseFoci",
  // --- beat-machine --- Beat Machines (the marble xylophone and the eight-step staircase: every note a ball landing on the beat; the loop family)
  "beatMachine",
  // --- wave-tank --- Wave Tank (a ripple tank: crests through 1, 2 or 7 gaps drawn as perspective ridge lines, sonified by a row of bells; the loop family)
  "waveTank",
  // --- brick-rebuild --- Brick Smash (a picture of bricks smashed by multiplying balls, then rebuilt colour layer by colour layer; the loop family)
  "brickRebuild",
  // --- drawing-machine --- Drawing Machines (a three-pendulum harmonograph and the planets' orbit flowers; the loop family)
  "drawingMachine",
  // --- perfect-fit --- Perfect Fit (pentomino rectangles and Tetris perfect clears dropped into a container that ends exactly full; the loop family)
  "perfectFit",
  // --- merge-ring --- Merge Ring (balls drop through a chute into a rainbow ring and fuse tier by tier toward the final form)
  "mergeRing",
  // --- spiral-glass --- Spiral Glass (balls circle a glass spiral and chip it away from the outside in, multiplying every lap)
  "spiralGlass",
  // --- song-ring --- Song Ring (a ball lights the notes of a tune lining a ring, and a playhead plays what is lit every lap)
  "songRing",
  // --- sand-plate --- Sand Plate (sand on a ringing plate: every new note shakes it into a finer figure; the loop family)
  "sandPlate",
  // --- blueprint --- Mode Lab (a game mode described as data – a Blueprint – played by one sandboxed interpreter)
  "blueprint",
] as const;

export type ModeId = (typeof MODE_IDS)[number];

export function isModeId(value: unknown): value is ModeId {
  return typeof value === "string" && (MODE_IDS as readonly string[]).includes(value);
}

export interface Point {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  trail: Point[];
  trailIndex: number;
  /** Remaining life in ms for temporary balls (e.g. escaped balls in Multiply mode). */
  lifetime?: number;
  frozen?: boolean;
  /** Angular velocity in rad/s (only non-zero with the "spin" physics extra; see extras.ts). */
  spin: number;
  /** Rotation of the ball's sprite in radians, integrated from `spin`; the canvas rotates images / emoji by it. */
  angle: number;
  /** Per-ball gravity multiplier (Ball Drop gives every ball its own weight); 1 when absent. */
  gravityScale?: number;
  /** Size of the ball relative to the configured ball radius (Ball Drop's size spread), so a live change of the ball size keeps the spread; 1 when absent. */
  radiusScale?: number;
  // --- teams ---
  /** Start slot of the ball (0 … 5) in the multi-ball modes – its team; balls it spawns or splits into inherit it (see ballStats.ts). */
  team?: number;
  // --- gerald-multipliers ---
  /** Stacked stat multipliers – speed, size, damage, bounce, gravity (see multipliers.ts); absent = a plain ×1 ball. */
  mult?: BallMultipliers;
  // --- bounce-math --- per-ball values of the bounce-math rules (lib/physics/bounceMathRuntime.ts); absent = untouched
  /** Restitution of the ball's rebounds – bounce math's "bounciness" (a factor on the engine's ring rebounds and obstacle hits); 1 when absent. */
  restitution?: number;
  /** Degrees bounce math has turned the ball's colour ("hue"); 0 when absent. */
  hueShift?: number;
  /** Semitones bounce math adds to the ball's bounce notes ("pitch"); 0 when absent. */
  pitchShift?: number;
  // --- end bounce-math ---
}

export type NewBall = Omit<Ball, "id" | "trail" | "trailIndex" | "spin" | "angle">;

export interface Gap {
  startAngle: number;
  endAngle: number;
}

export interface CircularWall {
  radius: number;
  gaps: Gap[];
}

/**
 * Optional physics extras (all off by default, so a seed behaves identically without them).
 * Resolved with defaults by `resolvePhysicsExtras()` in extras.ts, which also documents the units.
 */
export interface PhysicsExtras {
  /** Fraction of the velocity lost per 60 Hz step (0–0.05). */
  airDrag: number;
  /** Constant sideways / vertical acceleration as a fraction of the ball speed per second (−0.5…0.5). */
  windX: number;
  windY: number;
  /** 0–1: how much wall contact spins the ball and how strongly the spin curves its flight (Magnus effect). */
  spinStrength: number;
  /** Restitution applied to the rebound speed at every wall hit (0.5–1.2; 1 = unchanged). */
  wallBounciness: number;
  /** Wall radii pulse sinusoidally by ±this fraction of their base radius (0–0.3); gaps follow. */
  breathingAmplitude: number;
  /** Breathing pulses per second (0.1–3). */
  breathingSpeed: number;
  /** Degrees per second the gravity vector rotates (0–180; 0 = gravity stays downward). */
  rotatingGravity: number;
}

/**
 * What balls do to each other (see interactions.ts): "bounce" is the classic elastic rebound, "merge"
 * fuses two touching balls into one, "split" halves a ball every time it breaks through a wall and
 * "pass" lets balls fly through each other.
 */
export const BALL_INTERACTIONS = ["bounce", "merge", "split", "pass"] as const;
export type BallInteraction = (typeof BALL_INTERACTIONS)[number];

export function isBallInteraction(value: unknown): value is BallInteraction {
  return typeof value === "string" && (BALL_INTERACTIONS as readonly string[]).includes(value);
}

/**
 * Ball interaction settings (bounce by default, so a seed behaves identically without them).
 * Resolved with defaults by `resolveBallInteraction()` in interactions.ts.
 */
export interface BallInteractionConfig {
  ballInteraction: BallInteraction;
  /** Smallest ball (radius in px) a split may produce; a ball whose halves would be smaller stays whole (4–20). */
  splitMinRadius: number;
  /** Splitting stops once this many balls are in play (2–64). */
  maxBalls: number;
}

// --- gerald-multipliers --- the stat-multiplier settings (cap, smash threshold, pickups) travel in the config too
export interface PhysicsConfig extends Partial<PhysicsExtras>, Partial<BallInteractionConfig>, Partial<MultiplierConfig>, Partial<UnlimitedConfig> /* --- unlimited --- */ {
  width: number;
  height: number;
  gravity: number;
  bounce: number;
  damping: number;
  ballSpeed: number;
  rotationSpeed: number;
  wallCount: number;
  gapSize: number;
  ballColor: string;
  ballRadius: number;
  audioIntensity: number;
  twoBalls?: boolean;
  ballColor2?: string;
  // --- teams ---
  /** Balls the multi-ball modes start with (1–6); overrides `twoBalls` when set (see ballStats.ts `startBallCount()`). */
  ballCount?: number;
  // --- obstacle-editor ---
  /** The creator's pegs, bumpers, blockers and spinners (arena-relative; obstacleEditor.ts), in play in the ring modes. */
  editorObstacles?: readonly EditorObstacle[];
  /** Speed factor a bumper gives a ball on a hard hit, 1–2. */
  bumperBoost?: number;
  // --- end obstacle-editor ---
  // --- rigged --- guaranteed outcomes (rigged.ts): the director's hard constraints, off by default
  /** No ball ever leaves the outermost intact wall (the modes that end with an escape then never finish). */
  neverEscape?: boolean;
  /** Team slot (0–5) the director makes win in the multi-ball escape modes; −1 or absent = off. */
  forcedWinner?: number;
  // --- end rigged ---
  // --- timeline ---
  /**
   * Keyframed settings (lib/simulation/timeline.ts): the engine applies them at the start of every fixed step from the
   * simulation clock, and the seed finder copies them with the rest of the config. Empty / absent = no automation.
   */
  timeline?: readonly Keyframe[];
  // --- end timeline ---
  // --- bounce-math ---
  /**
   * Bounce math (lib/simulation/bounceMath.ts): the rules, the beat grid their beat / bar triggers follow and the canvas
   * parameters' starting values. The seed finder, the arenas and the fast export copy it with the rest of the config.
   */
  bounceMath?: BounceMathConfig;
  // --- end bounce-math ---
  // --- gerald-conveyor ---
  /** Seconds between two respawns in Classic and Multiply (lib/physics/respawn.ts): a new ball drops in from the top; 0 / absent = off. */
  respawnEvery?: number;
  // --- end gerald-conveyor ---
  // --- unlimited-sizes --- the growth caps as settings (lib/physics/growthCaps.ts): present only when they differ from their defaults
  /** The most full-physics balls a swarm grows to while the extreme-values runtime is off (Multiply, respawns, bounce math's copies); absent = 200. */
  swarmLimit?: number;
  /** The most full-physics balls a run with the extreme-values runtime engaged holds before spawns join the crowd; absent = 2,000. */
  fullBallLimit?: number;
  // --- end unlimited-sizes ---
  // --- gerald-exit-splat --- moving exits and splat barriers of the ring modes (exitSplat.ts, movingExits.ts, splats.ts); off by default
  /** How the rings' exits move: "rotate" (with their rings, as always), "jump", "flee" or "shrink" (the rings then hold still). */
  exitBehavior?: ExitBehavior;
  /** Jump: seconds between two jumps; shrink: seconds an exit takes to close. */
  exitJumpSeconds?: number;
  /** Degrees round the ring a ball may come to an exit before it jumps away or runs (0 = never). */
  exitSense?: number;
  /** Flee: the exit's top speed along its ring, degrees a second. */
  exitFleeSpeed?: number;
  /** Wall hits leave solid splats of paint (the ball builds its own barrier). */
  splatBarrier?: boolean;
  /** A splat's radius as a multiple of the ball's. */
  splatSize?: number;
  /** The most splats at once; past it the oldest fade out. */
  splatMax?: number;
  // --- end gerald-exit-splat ---
  // --- ring-escape --- Classic's rings (lib/physics/ringEscape.ts); absent: the classic even layout, alternating spin, the classic tones
  /** even (as always) | random (seeded) | aligned | spiral: where each ring's gap starts. */
  gapLayout?: GapLayout;
  /** Degrees between neighbouring gaps of the spiral layout. */
  gapSpiralStep?: number;
  /** alternate (even rings one way, odd the other, as always) | together (every ring the same way). */
  ringSpin?: RingSpin;
  /** The loop family's voices: a pluck per bounce pitched by the ring, a rising step per ring escaped, the chord at the way out. */
  ringSound?: boolean;
  // --- end ring-escape ---
  // --- slow-motion ---
  /**
   * Slow motion is off (the settings' `slowMotion`, link `smo=0`): the run plays in real time. Only ever `false` – while it is
   * on (the default) the key is absent, so a default config is byte for byte what it was (`physicsConfigOfSettings()`,
   * `PhysicsEngine.setSlowMotion()`). Read it as `config.slowMotion !== false`. The page, the fast export and the finder pace
   * the same steps by it; a mode whose own clock slows down for a moment reads it there.
   */
  slowMotion?: false;
  // --- end slow-motion ---
}

export interface SoundEvent {
  /**
   * A wall bounce, a wall break / gap pass, two balls fusing ("merge" interaction), a ball splitting in two ("split")
   * or a stat multiplier stacking ("multiplier": a pickup or a gate – the rising arpeggio of multipliers.ts).
   */
  type: "hit" | "gap" | "merge" | "split" | "multiplier";
  wallIndex: number;
  /** Pitch of a "hit" in Hz chosen by the mode (Ball Drop maps it from the ball's size); without it the wall index picks the pitch. */
  frequency?: number;
  /** An accented "hit" (a DVD logo hitting a corner in Bouncing Shapes, a full Pendulum Wave chord): the tone generator plays it louder and longer. */
  accent?: boolean;
  /**
   * Pitches (Hz) of a chord: several "hit"s that happen at once and are played together, as one sound in one beat-grid
   * slot with the level shared out (Pendulum Wave bobs crossing the centre together). `frequency` is its lowest note.
   */
  chord?: number[];
  // --- jdm-collisions ---
  /** Loudness of a "hit" relative to a normal one, 0–1 (Collision Playground plays soft notes scaled by the impact); 1 when absent. */
  level?: number;
  // --- gerald-multipliers ---
  /** A "multiplier" event: the stat's new total (or the ball count), which the arpeggio climbs with. */
  multiplier?: number;
  // --- obstacle-editor ---
  /** A "hit" on a bumper of the obstacle editor: the page plays the pinball ding (`ToneGenerator.playBumper()`) at `frequency`. */
  bumper?: boolean;
  // --- odd-string-battle ---
  /** A String Battle effect instead of a bounce: a thread's pluck at `frequency` or a ball's shatter (`ToneGenerator.playStringBattle()`). */
  sbSound?: "pluck" | "shatter";
  // --- jdm-race ---
  /** A "hit" that plays a tune of the race (`ToneGenerator.playRaceArpeggio()`): the rising chime of a pass, the winner's fanfare; rooted on `frequency`. */
  race?: "chime" | "fanfare";
  // --- jdm-rhythm-runner ---
  /**
   * `false`: a "hit" or "multiplier" that accompanies the tune instead of being a note of it (Paddle Keep-Up's walls, ceiling,
   * misses, game over and streak chime, the Beat Runner's crash). While a melody or the song slicer is loaded it still plays
   * its own sound – its pitch (or chord) with the bounce instrument, the arpeggio unrooted – and it never advances the melody
   * or the slicer, never waits out the melody's cooldown and never takes a beat-lock slot, so every catch / landing plays the
   * next note of the song. Absent: the hit is a note of the tune like every other.
   */
  melody?: false;
  // --- gerald-vortex ---
  /** A ball swallowed by the Sound Vortex: the page plays the "pew" (`ToneGenerator.playPew()`), a fast downward sweep from `frequency`. */
  pew?: boolean;
  // --- gerald-journey ---
  /** A Journey stage transition: the page plays the swoosh (`ToneGenerator.playSwoosh()`) – a filtered noise whoosh, not a note. */
  swoosh?: boolean;
  // --- gerald-bullseye ---
  /** A Bullseye landing: the page plays the thud (`ToneGenerator.playThud()`) at `frequency`, `level` loud. */
  thud?: boolean;
  // --- beat-drop ---
  /**
   * A Beat Drop drum hit – the kick or the snare of a landing, or an off-beat hat ("none": the pad's accent alone) – which
   * the page plays through `ToneGenerator.playBeatDrop()` instead of a bounce, with the accent of `bdPad` (the obstruction
   * the ball landed on) pitched at `frequency`. An accompaniment: it never uses up a melody note or a slicer slice.
   */
  bdDrum?: "kick" | "snare" | "hat" | "none";
  bdPad?: BeatDropPadKind;
  // --- unlimited ---
  /** A ball ate the arena (No limits): the page plays the gulp (`ToneGenerator.playArenaEaten()`) instead of a wall break. */
  ate?: boolean;
  // --- gerald-conveyor ---
  /**
   * The Conveyor Belt's machinery (`ToneGenerator.playConveyor()`, lib/audio/conveyorTones.ts) instead of a bounce: "hum" – the
   * belt's motor while it carries a ball, `cvSec` seconds long – or "click" – a ball dropping off the belt (and a respawn
   * dropping in). An accompaniment: it never uses up a melody note or a slicer slice.
   */
  conveyor?: "hum" | "click";
  cvSec?: number;
  // --- end gerald-conveyor ---
  // --- power-layers-crack ---
  /**
   * One Power Layers layer gave way under the ball: the page plays the glassy crack (`ToneGenerator.playPowerLayerCrack()`,
   * lib/audio/powerLayerTones.ts) at `frequency`, `level` loud, instead of a bounce. Sent with `melody: false`, so a page that
   * does not know it plays an accompaniment hit, never a melody note.
   */
  plCrack?: boolean;
  // --- gerald-exit-splat ---
  /**
   * A splat of the splat barrier landed (splats.ts): the page plays the wet splat (`ToneGenerator.playSplat()`) at `level`
   * instead of a bounce – the hit itself sounds as its own event. Sent with `melody: false`, so a page that does not know it
   * plays an accompaniment hit, never a melody note.
   */
  splat?: boolean;
  // --- orb-grid ---
  /**
   * Bouncing Orbs' own timbres (lib/audio/orbTones.ts, `ToneGenerator.playOrb()`) instead of a bounce: "sleep" – a very soft,
   * low-passed, long note – or "metal" – a bright clink – at `frequency` (or the `chord`), `level` loud. Sent with
   * `melody: false`, so a page that does not know it plays an accompaniment hit, never a melody note. (The orbs' plain notes and
   * their composed melody are ordinary hits.)
   */
  orb?: "sleep" | "metal" | "click" /* --- orb-rhythm --- the metronome's woodblock click (lib/audio/orbRhythmTones.ts) at `frequency`, `level` loud */;
  // --- end orb-grid ---
  // --- fight-league ---
  /**
   * A Fight League sound (lib/physics/modes/fightLeague.ts) instead of a bounce: a weapon's hit by its kind – "blade" (a
   * metallic ring), "blunt" (a thud: hammers, flails, fists, tails), "arrow" (a twang), "gun" (a shot), "fire" (a whoosh),
   * "magic" (a chime) – a shield's "block", an ability's "ability" swell or a "ko" (`ToneGenerator.playFight()`, lib/audio/
   * fightTones.ts) at `frequency`, `level` loud. Sent with `melody: false`, so a page that does not know it plays an
   * accompaniment hit, never a melody note.
   */
  fight?: FightSoundKind;
  // --- end fight-league ---
  // --- fl-overhaul --- (Stage 4)
  /**
   * A Fight League cue (fightLeague.ts → lib/audio/flDispatch.ts `playFightEvent()` → `ToneGenerator.playFightCue()`, which
   * resolves it – flSoundResolve.ts – into synthesized recipes or the user's clip): a weapon's "swing", "shoot", "hit", …, an
   * ability's "charge", "telegraph", "fire", "sustain", "impact", …, a held sound's "loopStart" / "loopStop", a "match" sting
   * or an "announcer" call (`flRow`). Sent with `melody: false`; `fight` keeps the legacy kind of a cue that had one, so a
   * page that only knows `fight` still plays it.
   */
  flCue?: FlCue;
  /** The fighter's slot (the attacker, blocker, caster, victim or winner; absent: none) and its roster id. */
  flFighter?: number;
  flId?: string;
  /** The weapon's kind, style and colour, the projectile's shape, the ability's primitive. */
  flWeapon?: string;
  flStyle?: string;
  flColor?: string;
  flShape?: string;
  flPrim?: string;
  /** A sting's or a call's row (FL_MATCH_SOUNDS / FL_ANNOUNCER). */
  flRow?: string;
  /** A row's variant (the countdown's step, a telegraph's class, a loop's ignition or retraction, the clock's last tick). */
  flVariant?: number;
  /** A held sound's length (s): a sustain's duration, a loop's lease, a telegraph's length. */
  flSec?: number;
  /** Stereo position (±0.6, from the fighter's x). */
  flPan?: number;
  /** 0–1, per fighter: ±40 cents and the noise's read position. */
  flVar?: number;
  /** The fighter's note (Hz; folded into C4–B4 and snapped to the scale when played). */
  flPitch?: number;
  /** A held sound's key (a fighter's loop or sustain); −1 with "loopStop": every one of the arena. */
  flLoop?: number;
  /** Seconds after the step that wrote it (a banner's sting on the banner's own clock). */
  flDelay?: number;
  /** The slowed side's factor (0.5 + 0.5 × the slow): pitch × it, lengths ÷ it. */
  flSlow?: number;
  /** The cue's loudness in the new mix, 0–1 (a hit's by its damage; absent: 1). `level` stays the legacy kind's. */
  flLevel?: number;
  // --- struck --- (only under the heavy rules: no cue of a classic fight has one of these)
  /** The fighter's weapon form when the cue was written. */
  flForm?: 1 | 2 | 3;
  /** The share of the victim's full health: a "blow" cue's whole, or a "hit" / "impact" cue's own (it is then part of a blow). */
  flShare?: number;
  /** A "blow" cue: 1 it felled its victim, 2 it was the last blow of the match (`FlBlow.ko`). */
  flKo?: 1 | 2;
  // --- end struck ---
  // --- end fl-overhaul ---
  // --- land-claim ---
  /**
   * A Land Claim effect instead of a bounce (`ToneGenerator.playLandClaim()`, lib/audio/landClaimTones.ts): "knock" – a block
   * knocked off its column, a short wooden click at `frequency` (pitched by the column) –, "spawn" – a new ball, a chime – or
   * "ko" – a column's last block (louder with `accent`: the last block of the arena). Sent with `melody: false`, so a page
   * that does not know it plays an accompaniment hit, never a melody note.
   */
  lcSound?: "knock" | "spawn" | "ko";
  // --- end land-claim ---
  // --- string-circle ---
  /**
   * A String Circle sound (the circle style of the String Battle; `ToneGenerator.playStringCircle()`, lib/audio/
   * stringCircleTones.ts) instead of a bounce: "twang" – the strings the balls anchored, a plucked twang per team (`frequency`
   * its lowest note, `chord` the teams' notes) – or "snap" – strings cut, a short bright snap at `frequency`, `level` loud. The
   * KO is the battle's own shatter. Sent with `melody: false`, so a page that does not know it plays an accompaniment hit.
   */
  scSound?: "twang" | "snap";
  // --- end string-circle ---
  // --- loop-foundation ---
  /**
   * A sound of the loop families (lib/audio/loopTones.ts, `ToneGenerator.playLoop()`) instead of a bounce: "pluck" – the
   * pentatonic pluck at `frequency`, `level` loud (`loopBright`: with its 3f partial) –, "chord" – the completion chord on the
   * root `frequency` with its ding and sub –, "glide" – the reset glide from `frequency` to `loopTo` over `loopSec` –, "cut" –
   * every loop voice ramped to silence in 10 ms –, and the other families' voices (`LoopSoundKind`). Sent with
   * `melody: false`, so a page that does not know it plays an accompaniment hit, never a melody note.
   */
  loop?: LoopSoundKind;
  /** The glide's target pitch (Hz). */
  loopTo?: number;
  /** Seconds a glide, a wash, a ratchet or a riser lasts. */
  loopSec?: number;
  /** The pluck's 3f partial: a small or fast object. */
  loopBright?: boolean;
  // --- end loop-foundation ---
  // --- ellipse-foci --- --- colour-sort ---
  /**
   * The loop chord is minor: a "bed" event's chord (the groove bed's ii, iii and vi: `ToneGenerator.playLoop()`'s `minor`,
   * Focus Shot) or the completion chord's "fail" ending (Colour Sort's time limit ran out before every ball was sorted).
   */
  loopMinor?: boolean;
  /** The completion chord held 2 s with its 1.7 Hz tremolo before it decays (Colour Sort's resolve). */
  loopTremolo?: boolean;
  // --- end ellipse-foci --- --- end colour-sort ---
  // --- drawing-machine ---
  /** A "drone" event's pen speed (0–1 of its top speed): the drone's ripple and the pen's scratch follow it (Drawing Machines). */
  loopSpeed?: number;
  // --- end drawing-machine ---
  // --- perfect-fit ---
  /** A "step" of the progress ladder on the chip voice (square, Perfect Fit's Tetris pieces) instead of the sine ladder. */
  loopChip?: boolean;
  // --- end perfect-fit ---
  // --- song-ring ---
  /**
   * A loop sound played at its pitch as given, never snapped to the Sound section's scale: a note of a fixed tune (Song Ring's
   * phrase, its bed and its chord), which a pentatonic scale would turn into another tune.
   */
  loopExact?: boolean;
  // --- end song-ring ---
  // --- string-battle-alive ---
  /**
   * A sound of the String Battle's final duel (`ToneGenerator.playStringDuel()`, lib/audio/stringDuelTones.ts) instead of a
   * bounce: "start" – the riser into a low tom and the tension drone on its root `frequency` –, "beat" – a heartbeat at
   * `sbDuelBpm` –, "cut" – a swell, the drone a semitone higher on `frequency` –, "final" – the long noise tail, the drone let
   * go – and "stop" (the drone let go). `sbDuelSpeed` (the duel's speed factor) opens the drone's low-pass. Sent with
   * `melody: false`, so a page that does not know it plays an accompaniment hit, never a melody note.
   */
  sbDuel?: "start" | "beat" | "cut" | "final" | "stop";
  sbDuelBpm?: number;
  sbDuelSpeed?: number;
  // --- end string-battle-alive ---
  // --- ring-voices --- (review fix B2)
  /**
   * A ring mode's own voice (lib/physics/ringVoices.ts: Countdown, Color Match, Accumulation; Shatter's glass). "contact"
   * stands for the plain bounce ("hit") or break ("gap") the engine would have sent: a page whose visitor brought a sound of
   * their own (a song to slice, a melody, a hit sample, a wall-break clip: `ToneGenerator.hasOwnSound()`) plays that plain
   * event instead (lib/audio/loopEvents.ts `ringVoiceEvent()`). "extra" is a sound with no contact behind it (Accumulation's
   * freeze, Shatter's collapse): such a page leaves it out, and the crew's measured moments do not count it
   * (lib/insights/score.ts), so they read what the run played before it was heard.
   */
  ringVoice?: "contact" | "extra";
  /**
   * --- glass-real --- (E4 review) An "extra" that dresses a contact rather than standing alone (Glass Smash's crack): a visitor's
   * melody alone keeps it, played `unpitched` so it never clashes with the tune's key (`ringVoiceEvent()`); a song, a hit sample
   * or a clip still leaves it out, as every extra.
   */
  ringTexture?: boolean;
  /** --- glass-real --- (E4 review) A crack (`plCrack`) played as its snap alone, without the pitched ping (a texture under a melody). */
  unpitched?: boolean;
  // --- end ring-voices ---
}

// --- loop-foundation --- the voices of the loop sound families (lib/audio/loopTones.ts; `ToneGenerator.playLoop()`)
export const LOOP_SOUND_KINDS = ["pluck", "bar", "chime", "ding", "step", "land", "chord", "riser", "impact", "kick", "glide", "wash", "ratchet", "scan", "cut", "bed", "bedStop", "drone", "droneStop", "bass" /* --- beat-machine --- the phrase bass of a machine (loopTones.ts schedulePhraseBass) */] as const;
// --- funnel-spin --- the Sound Vortex ring release's rolling hiss: "hiss" starts it or sets its level, "hissStop" fades it out
export const FUNNEL_SOUND_KINDS = ["hiss", "hissStop"] as const;
// --- wave-tank --- the section root under the Wave Tank's scanned bells: "root" starts it on a frequency or crossfades to it (1 s), "rootStop" fades it out
export const WAVE_TANK_SOUND_KINDS = ["root", "rootStop"] as const;
export type LoopSoundKind = (typeof LOOP_SOUND_KINDS)[number] | (typeof FUNNEL_SOUND_KINDS)[number] | (typeof WAVE_TANK_SOUND_KINDS)[number] /* --- wave-tank --- */;

// --- fight-league --- the sound families of Fight League's weapons, abilities and KOs
export type FightSoundKind = "blade" | "blunt" | "arrow" | "gun" | "fire" | "magic" | "ability" | "ko" | "block";
// --- fl-overhaul --- (Stage 4) the cues of Fight League's sound (SoundEvent.flCue)
export type FlCue = "swing" | "shoot" | "hit" | "block" | "return" | "ricochet" | "graze" | "immune" | "clash" | "blink" | "snag" | "fuse" | "charge" | "telegraph" | "fire" | "sustain" | "impact" | "end" | "explode" | "spin" | "ringBlades" | "loopStart" | "loopStop" | "match" | "announcer" | "blow" | "grow" /* --- struck --- (heavy rules) one step's blow on one fighter; a weapon's change of form */;

/** Recent obstacle contact for the canvas glow (visual only, wall-clock timestamps like `WallHit`). */
export interface ObstacleHit {
  index: number;
  x: number;
  y: number;
  timestamp: number;
}

export type ParticleType = "confetti" | "shard" | "spark" | "burst";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  rotation: number;
  rotationSpeed: number;
  type?: ParticleType;
  // --- themes: a styled burst particle (lib/physics/particleStyles.ts) – how the theme renderer draws it and a
  // multiplier of the particle gravity (1 when absent; bubbles rise, petals float). Visual only.
  style?: "sparks" | "petals" | "pixels" | "bubbles";
  gravity?: number;
  // --- end themes
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface WallBreakFlash {
  wallRadius: number;
  life: number;
  maxLife: number;
}

export interface WallHit {
  wallIndex: number;
  angle: number;
  radius: number;
  timestamp: number;
}

export const WALL_BREAK_STYLES = ["confetti", "shatter", "shockwave", "all", "none"] as const;
export type WallBreakStyle = (typeof WALL_BREAK_STYLES)[number];

export interface WallHitResult {
  /** Do not register a wall-glow flash for this hit. */
  suppressGlow?: boolean;
  /** The mode handled the velocity itself; skip the default rebound. */
  suppressBounce?: boolean;
  /** Reset the "bouncier" speed multiplier instead of increasing it. */
  resetBouncier?: boolean;
  /** --- loop-foundation --- Do not queue the engine's own "hit" sound: the mode plays its own (Grow's pitched plucks). */
  suppressSound?: boolean;
}

/** What a mode wants done about a ball hitting an obstacle (see obstacles.ts); the rebound itself is always applied. */
export interface ObstacleHitResult {
  /** Do not queue the "hit" sound event for this contact. */
  suppressSound?: boolean;
  /** Do not register the obstacle glow for this contact. */
  suppressGlow?: boolean;
  /** Pitch of the hit sound in Hz (Ball Drop maps it from the ball's size); without it the sound is the innermost-wall tone. */
  frequency?: number;
}

/** The API a game mode uses to talk to the engine. */
export interface ModeContext {
  readonly config: PhysicsConfig;
  getBalls(): Ball[];
  setBalls(balls: Ball[]): void;
  addBall(ball: NewBall): void;
  getNextId(): number;
  getCircularWalls(): CircularWall[];
  setCircularWalls(walls: CircularWall[]): void;
  getWallRotations(): number[];
  setWallRotations(rotations: number[]): void;
  getBrokenWalls(): Set<number>;
  getLastWallLayer(): Map<number, number>;
  addWallHit(wallIndex: number, angle: number, radius: number): void;
  addPendingSoundEvent(event: SoundEvent): void;
  spawnWallBreakByStyle(wallIndex: number, x: number, y: number): void;
  spawnConfetti(x: number, y: number): void;
  // --- merge-ring ---
  /** The "merge" interaction's burst (a ring of glowing dots in `color` around a ball of `radius` at (x, y)), for a mode that fuses balls itself. */
  spawnMergeBurst?(x: number, y: number, color: string, radius: number): void;
  /**
   * Tells the engine that `ball` just broke through (or escaped) wall `wallIndex`. Modes that break walls
   * themselves call this next to their "gap" sound event; with the "split" interaction the ball then splits
   * in two at the end of the step (see interactions.ts).
   */
  reportWallBreak(ball: Ball, wallIndex: number): void;
  // --- teams ---
  /** Credits `ball` with a broken wall segment in the per-ball stats only (no split): Color Match's segment breaks. */
  creditWallBreak?(ball: Ball): void;
  isBouncierEnabled(): boolean;
  /** --- uncap-all --- The rebound gain per bounce of the Bounciness (0.03 = the old Bouncier), with no ceiling. */
  getBouncierIncrement?(): number;
  getBounceSpeedMultiplier(): number;
  setBounceSpeedMultiplier(value: number): void;
  setDestructionMode(enabled: boolean): void;
  setInfiniteMode(enabled: boolean): void;
  /** Deterministic random in [0, 1). Always use this instead of Math.random in modes. */
  random(): number;
  getElapsedMs(): number;
  /** Wall radii without the breathing pulse (equal to the live `radius` while breathing is off). */
  getWallBaseRadii(): number[];
  /** The physics extras in effect (defaults filled in, clamped to their ranges). */
  getPhysicsExtras(): PhysicsExtras;
  /** Pegs, bars and straight walls the balls bounce off (obstacles.ts); empty in the ring modes. */
  getObstacles(): Obstacle[];
  /** Replaces the obstacle list (the engine resolves every ball against it from the next sub-step on). */
  setObstacles(obstacles: Obstacle[]): void;
  // --- gerald-multipliers ---
  /** The run's stat multipliers (cap, pickups, outgrow): modes stack multipliers through it (see multipliers.ts). */
  getMultipliers?(): MultiplierRuntime;
  // --- rigged ---
  /**
   * True while the rigged outcomes keep wall `wallIndex` closed to `ball` (a ball inside it): a mode that breaks walls
   * itself must not break it open for that ball (Shatter takes no damage, Color Match keeps its last segment).
   */
  isWallSealed?(ball: Ball, wallIndex: number): boolean;
  // --- jdm-illusions ---
  /**
   * Records a wall contact for the canvas' wobbly walls (render-only, see wobble.ts): wall `wallIndex` (a mode that
   * draws its own circles numbers them itself) was hit at `angle` (radians, seen from the wall's centre) with
   * `strength` (positive pushes the wall outward, negative inward; 1 = a head-on hit at the ball speed), at simulation
   * time `timeMs` (the current time when left out). Never changes the physics.
   */
  recordWallContact?(wallIndex: number, angle: number, strength: number, timeMs?: number): void;
  // --- end jdm-illusions ---
  // --- odd-string-battle --- a mode that keeps its own score and walls (the battle modes)
  /** Credits `ball` with a wall bounce in the per-ball / per-team stats (a mode resolving its own walls). */
  creditBounce?(ball: Pick<Ball, "id" | "team">): void;
  /** Credits `ball` with an escape at the current simulation time – a battle mode's win: the teams banner and the finder's "winner" rank it first. */
  creditEscape?(ball: Pick<Ball, "id" | "team">): void;
  /** The camera's near-miss event (slow motion when that feature is on), for a mode's own dramatic moment. */
  noteNearMiss?(): void;
  /** The camera's impact event (a screen shake when that feature is on), like a wall break – without its sound. */
  noteImpact?(): void;
  // --- end odd-string-battle ---
  // --- gerald-journey ---
  /**
   * Moves the engine's world state by (dx, dy): every ball and its trail, the particles, the shockwaves and the recent
   * obstacle contacts – a floating origin for a mode that scrolls through a long world (the Journey keeps its active stage
   * centred on the canvas, where the ring walls live). The mode moves its own obstacles; the physics is unchanged.
   */
  shiftWorld?(dx: number, dy: number): void;
  // --- bounce-math ---
  /**
   * A mode that resolves its own walls reports a bounce of `ball` (bounce math's "bounce" trigger). `rebound`: the mode has
   * just reflected the ball keeping its speed (Bouncing Shapes' walls) – the ball's bounce-math bounciness then applies to
   * that rebound once; without it nothing else changes.
   */
  noteBounce?(ball: Ball, rebound?: boolean): void;
  /** A mode that resolves its own ball-to-ball contacts reports a hit of `a` and `b` (bounce math's "ball hit" trigger). */
  noteCollide?(a: Ball, b: Ball): void;
  /** --- blueprint --- A mode that resolves its own gaps reports `ball` passing gap `wallIndex` (bounce math's "pass" trigger, once per pass). */
  notePass?(ball: Ball, wallIndex: number): void;
  // --- end bounce-math ---
  // --- unlimited ---
  /** With No limits on, how many more full-physics balls the run may hold; null while the switch is off (the modes' own caps apply). */
  unlimitedRoom?(): number | null;
  /** With No limits on, adds `count` balls to the crowd at (x, y), fanned out from `angle` at `speed`; false once the crowd is full. */
  spawnCrowd?(count: number, x: number, y: number, speed: number, radius: number, angle: number, slot: number): boolean;
  /** --- unlimited-sizes --- With No limits on, the crowd balls in play (0 while it is off): the swarm's ceiling counts them too. */
  crowdBalls?(): number;
  /** With No limits on, a mode refused a clone at its ball limit (a mode without a crowd): the canvas shows ARENA FULL. A no-op while the switch is off. */
  noteArenaFull?(): void;
}

export interface GameMode {
  readonly name: ModeId;
  /**
   * True when balls may come to rest (Ball Drop): the engine then skips the slow-ball boost that keeps
   * a ball moving in the ring modes, so a ball can actually settle on a floor.
   */
  readonly ballsMayRest?: boolean;
  /**
   * True when balls fly through each other whatever the ball interaction says (Bouncing Shapes): the engine
   * then skips the pair loop, so a collision can never disturb the shapes' rhythms.
   */
  readonly ballsPassThrough?: boolean;
  /**
   * --- review fix (blueprint) --- The most sub-steps a planned step of this mode may take (a work ceiling: Mode Lab's
   * BLUEPRINT_SUBSTEP_CEILING); past it the engine shortens the step instead – slow motion, as past its own 64. Unset: the
   * engine's own plan, exactly as before.
   */
  readonly subStepCeiling?: number;
  /**
   * --- review fix (blueprint) --- The mode sizes every ball itself (Mode Lab: a Blueprint's bodies, grows and merges): a
   * config patch's `ballRadius` (the page's Ball Size, sent again whenever a theme or the gravity changes) leaves its balls'
   * radii alone. Unset: every ball takes the configured radius × its `radiusScale`, exactly as before.
   */
  readonly ownsBallSize?: boolean;
  init(ctx: ModeContext): void;
  onPreUpdate(ctx: ModeContext, dtMs: number): void;
  onBallStep(ctx: ModeContext, ball: Ball, dtSec: number): void;
  onPostSubStep(ctx: ModeContext): void;
  onWallHit(ctx: ModeContext, ball: Ball, wallIndex: number, angle: number): WallHitResult | void;
  /**
   * Last word on a default rebound: called with the outgoing angle (radians) after the engine's scatter
   * and the cinematic director's nudge, right before the velocity is set. Return the angle to use (Paint
   * steers it toward the least-revealed part of a picture). Not called when `onWallHit` suppressed the bounce.
   */
  adjustRebound?(ctx: ModeContext, ball: Ball, wallIndex: number, outAngle: number): number;
  /** Return true when the mode fully handles the gap pass (no default wall break). */
  onGapPass(ctx: ModeContext, ball: Ball, wallIndex: number): boolean;
  onPostUpdate(ctx: ModeContext, dtMs: number): void;
  /** Return true when the mode rebuilt its own walls; false lets the engine rebuild classic walls. */
  onConfigChange(
    ctx: ModeContext,
    sizeChanged: boolean,
    wallCountChanged: boolean,
    gapChanged: boolean,
  ): boolean;
  shouldSkipWallCollision(ball: Ball): boolean;
  isFinished(ctx: ModeContext): boolean;
  getState(): Record<string, unknown>;
  onBallCollision?(ctx: ModeContext, a: Ball, b: Ball): void;
  /** A ball split in two (the "split" interaction): `parent` kept its id, `half` is the new ball. Copy per-ball state here. */
  onBallSplit?(ctx: ModeContext, parent: Ball, half: Ball): void;
  /**
   * `ball` hit obstacle `index` at `impactSpeed` px/s along the contact normal, hard enough to count as a hit
   * (soft resting contacts are not reported). The rebound has already been applied; return a pitch for the
   * sound or suppress the sound / glow.
   */
  onObstacleHit?(ctx: ModeContext, ball: Ball, obstacle: Obstacle, index: number, impactSpeed: number): ObstacleHitResult | void;
  /**
   * Called by `engine.consumeSoundEvents()` right before it hands the queue over – once per consumed batch, i.e.
   * once per rendered frame however many 60 Hz steps the frame ran (1–8+ with the playback speed). A mode that
   * budgets its sounds per frame (Collision Playground: the 12 most energetic collisions) collects them across the
   * steps and queues them here with `ctx.addPendingSoundEvent()`. Must not touch the physics (determinism).
   */
  flushPendingSounds?(ctx: ModeContext): void;
  /**
   * --- review fix (uncap-all) --- The fastest (px/s) a ball of the mode may move within the next step when that may outrun
   * the engine's own sub-steps (0 = nothing to plan): instead of clamping a user-driven speed, a mode that moves its balls
   * itself (Collision Playground's restitution, the Journey's fall) reports it and the engine plans the step for it –
   * enough sub-steps that no ball moves more than half its radius, time dilation past 64 (`planStep()`). A mode reports 0
   * while its balls stay under what it used to clamp them to, so those runs replay exactly as before.
   */
  stepSpeedBound?(ctx: ModeContext, stepSec: number): number;
  // --- loop-foundation --- the loop contract (lib/loop/loopContract.ts)
  /**
   * The length (s) of the mode's seamless cycle when it has one and knows it (Grow's fill-and-loop: the last whole cycle,
   * fill to relaunch, measured on the simulation clock); null when the mode does not loop or the cycle is not known yet.
   */
  cycleSeconds?(ctx: ModeContext): number | null;
  /** The seams of a looping run so far (each the start of a new cycle: the state equals the run's start), or null when it does not loop. */
  loopSeams?(ctx: ModeContext): LoopSeams | null;
  // --- end loop-foundation ---
  // --- colour-sort ---
  /** The page's Ball Color repainted every ball (`setConfig()`): a mode that colours its balls itself paints them back. */
  onBallColorChange?(ctx: ModeContext): void;
  // --- end colour-sort ---
}

// --- loop-foundation ---
/**
 * A looping run's seams: how many there were, the simulation time (ms) of the last one (−1 before the first) and of the next
 * one once it is known (−1 until then: Grow knows it from the fill on – the hold and the shrink have fixed lengths). At a
 * seam the state equals the run's start, so a clip cut there loops without a jump.
 */
export interface LoopSeams {
  count: number;
  lastMs: number;
  nextMs: number;
}
// --- end loop-foundation ---

export interface PersonalityVisuals {
  state: PersonalityState;
  speedMultiplier: number;
  trailIntensity: number;
  glowPulseRate: number;
  colorShiftDeg: number;
  glowScale: number;
  tension: number;
}

export type PersonalityState = "calm" | "aggressive" | "chaotic" | "unstable" | "overcharged";

export function arenaRadius(config: PhysicsConfig, factor = 0.75): number {
  return (Math.min(config.width, config.height) / 2) * factor;
}

/**
 * The gap (radians) a ring of radius `ringRadius` gets for the configured `gap` when a ball of radius `ballRadius` must be
 * able to pass it. The wall pass only counts a gap spanning 2.5 × the ball's angular radius (`atan2(r, R)`), so a gap too
 * narrow for the ball – a big Ball Size, a merged ball, a small inner ring – is widened to that plus 0.01 rad; a gap the
 * ball fits through keeps exactly its configured size (and every run with it replays as before).
 */
export function passableGap(gap: number, ringRadius: number, ballRadius: number): number {
  if (!(ballRadius > 0) || !(ringRadius > 0)) return gap;
  const need = 2.5 * Math.atan2(ballRadius, ringRadius);
  return gap >= need ? gap : need + 0.01;
}

export const TWO_PI = Math.PI * 2;

export function normalizeAngle(a: number): number {
  return ((a % TWO_PI) + TWO_PI) % TWO_PI;
}

/**
 * Where the walk around a ring's wall starts (radians, unrotated): 0 – or, when the last of its gaps (sorted, each starting
 * in [0, 2π)) runs past 2π, the angle past 0 where that gap ends. The canvas strokes the wall from there to the first gap,
 * between the gaps and on to that start + 2π, so a gap across 0 is left open like the others.
 */
export function gapWrap(gaps: readonly Gap[]): number {
  const last = gaps.length > 0 ? gaps[gaps.length - 1] : null;
  return last && last.endAngle > TWO_PI ? last.endAngle - TWO_PI : 0;
}
