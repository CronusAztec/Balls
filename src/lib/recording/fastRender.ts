import type { PhysicsEngine } from "@/lib/physics/engine";
import type { SoundEvent } from "@/lib/physics/types";
import type { ChirpKind } from "@/lib/audio/characterVoice";
import { FRAME_BUDGET_MS } from "@/lib/simulation/frameBudget"; // --- unlimited ---
import { EXPORT_CATCH_UP_CHUNK, OfflineRealTime } from "@/lib/simulation/realTime"; // --- slow-motion ---
import { ToneGenerator } from "@/lib/audio/toneGenerator";
import { playFightEvent } from "@/lib/audio/flDispatch"; // --- fl-overhaul ---
import { loopPlayOptions, ringVoiceEvent } from "@/lib/audio/loopEvents"; // --- loop-foundation --- --- ring-voices --- (review fix B2)
import { normaliseExportMix } from "@/lib/audio/loudness"; // --- loop-foundation ---
import { WholeLoopCut } from "@/lib/loop/loopContract"; // --- loop-foundation ---
import { withHudPicture, type LoopHudFrame } from "@/lib/loop/hud"; // --- loop-foundation ---
import { EXPORT_BASE_NAME, drawRecordingFrame, recordingTextLayout, type RecordingCrop, type RecordingTextOverlay } from "./recorder";
import {
  AUDIO_BITRATE,
  DIGEST_EVERY,
  EXPORT_CHANNELS,
  EXPORT_EPOCH_MS,
  EXPORT_SAMPLE_RATE,
  ExportEndTracker,
  NO_END_HOLDS,
  SIM_FRAME_MS,
  audioChunks,
  audioFrameCount,
  audioTimestampUs,
  exportDurationSec,
  exportFrameIndex,
  exportFrameRange, // --- uncap-all ---
  exportProgress,
  fnv1a,
  frameDurationUs,
  frameTimestampUs,
  isKeyFrame,
  maxSimFrames,
  offlineAudioSeconds,
  offlineCanvasLayout,
  seededRandom,
  selectExportFormat,
  simFrameTimeMs,
  videoBitrate,
  type EndHolds,
  type ExportFormat,
  type FastExportPhase,
  expectedExportFrames, // --- plate-redesign ---
} from "./fastRenderPlan";
import { EXPORT_FRAME_CEILING } from "@/lib/uncap"; // --- uncap-all ---
import { hardwarePreferred, noteVideoAcceleration, pickDesktopFormat, resolveVideoConfig } from "@/lib/desktop/gpuEncode"; // --- desktop-exe ---
import type { VideoCodec } from "@/lib/desktop/contract";
import { prepareStamp, sealVerdict, sealWatermark } from "@/lib/watermark/seal"; // --- free-watermark ---
import type { LiveHud } from "@/lib/watermark/liveLayout"; // --- low-findings ---
import { publishedHead } from "./headBlock"; // --- post-kit --- (when the verdict came)
import { ClipFeaturesCollector, type ClipFeatures } from "./clipFeatures"; // --- insights ---

/**
 * Faster-than-realtime export ("Fast export"): renders a clip offline instead of recording the screen.
 *
 * A fresh engine (set up like the page's, for the run's seed) is stepped in fixed 60 Hz frames by a second, hidden
 * instance of the page's canvas (`Canvas.tsx` in offline mode, mounted through `FastRenderHost` by
 * `components/simulator/fastRenderCanvas.tsx`), which draws every frame with the very same draw routine into a canvas
 * sized for the export and reads this export's clock instead of the wall clock. Each frame is composed into the export
 * frame like the real-time recorder composes it (`drawRecordingFrame()`: letterbox background, Top / Bottom Text) and
 * encoded with WebCodecs – H.264 into MP4 (mp4-muxer) where the browser can, else VP9 / VP8 into WebM (webm-muxer); see
 * `selectExportFormat()`. The frame's sound events are scheduled into an OfflineAudioContext through a copy of the page's
 * ToneGenerator (`createOfflineTwin()`: tones, melody, hit samples, song slices, the ducked music bed, the characters'
 * chirps), which is rendered once the frames are done, encoded with AudioEncoder (AAC or Opus) and muxed in.
 *
 * Reproducible: while a frame renders, `Math.random` is a generator seeded from the run's seed and `Date.now()` the export
 * clock, so the confetti, shakes and hit glows – everything the engine and the renderers do outside the physics' own
 * seeded generator – replay identically: the same seed and settings give the same frames (`digest`) every time.
 * The run's end follows the page's recorder exactly (`ExportEndTracker`). The page falls back to the real-time recorder
 * where WebCodecs is missing (`fastRenderSupported()`).
 *
 * --- free-watermark --- Everyone may export; an export without a verified Pro licence carries the watermark, drawn by the
 * shared compositor into every frame (`drawRecordingFrame()` with the seal `renderFast()` takes when it starts – see
 * lib/watermark/seal.ts). The batch render, the viral bot and the desktop app's render queue all export through here.
 */

/** What the offline canvas hands the export once it is mounted (Canvas.tsx, `offline` prop). */
export interface OfflineFrameRenderer {
  /** The canvas the frames are drawn into: the world at the driver's scale (device px). */
  readonly canvas: HTMLCanvasElement;
  /** Draws the next frame at the driver's clock: advances the engine exactly as the page's loop does, then draws it. */
  renderFrame(): void;
  /** A wall broke (a "gap" sound event): the ball characters look shocked, as on the page. */
  noteWallBreak(): void;
  /** Song slicer position (0–1) for the progress bar along the bottom edge; null hides it. */
  setSongProgress(progress: number | null): void;
  /** True while the canvas holds the end screen back (the escape replay, a caption's answer). */
  holdsEndScreen(): boolean;
  /** --- review fix (modes-gerald-odd) --- Real ms the camera's slow motion has added to the run so far (the clip is extended by it). */
  slowLagMs(): number;
  /** Paints the export frame's background (theme gradient / picture, so the letterbox bars continue it). */
  paintBackground(ctx: CanvasRenderingContext2D, width: number, height: number, crop: RecordingCrop): void;
  /** True once the pictures a frame needs (ball image, background picture, Picture Paint picture) are decoded. */
  ready(): boolean;
  /**
   * --- low-findings --- The HUD the last frame drew (canvas px, about the canvas' centred square), as the live canvas reports it
   * to its watermark: the export's badge keeps clear of it (a String Circle strip, Fight League's ability boxes, the captions…).
   */
  hud?(): LiveHud | null;
  /** --- hud-room --- How much of the exported square the picture takes (CanvasHandle.loopHudPicture), for the loop HUD's room in a square or landscape frame. */
  loopHudPicture?(): number;
  /**
   * --- slow-motion --- Runs one whole step of the run (`engine.update()` and the camera's after-step, as the page's loop does)
   * and returns its time scale (`PhysicsEngine.getStepTimeScale()`). With the Slow motion switch off a driver that paces the
   * steps (`OfflineCanvasDriver.pacesSteps`) runs a frame's steps through it before `renderFrame()`, which then only draws.
   */
  stepOnce?(): number;
}

/** The export's side of the offline canvas: its size, its clock and the slot the canvas registers its renderer in. */
export interface OfflineCanvasDriver {
  /** The engine's world (the page canvas in CSS px). */
  readonly worldWidth: number;
  readonly worldHeight: number;
  /** Device pixels per CSS px the frames are drawn at (`offlineCanvasLayout()`). */
  readonly scale: number;
  /** The export frame, which the canvas' captions keep clear of the Top / Bottom Text in. */
  readonly exportWidth: number;
  readonly exportHeight: number;
  /** One frame on the export clock (ms). */
  readonly frameMs: number;
  /** The export clock (ms since the clip started), which the canvas reads instead of `performance.now()`. */
  now(): number;
  attach(renderer: OfflineFrameRenderer | null): void;
  /**
   * --- slow-motion --- With the Slow motion switch off the driver runs each frame's steps itself (`stepOnce()`) and
   * `renderFrame()` only draws: the fast export repays the frame's time (`payExportFrame()`), a split-screen race steps its
   * arenas round-robin on one real-time clock. Without it (the stills) a frame pays its own time in `renderFrame()`. With the
   * switch on it changes nothing: `renderFrame()` steps as it always did.
   */
  readonly pacesSteps?: boolean;
}

/** One fast export in progress, as the page's canvas wrapper renders it (a hidden canvas instance on `engine`). */
export interface FastRenderJob {
  id: number;
  engine: PhysicsEngine;
  driver: OfflineCanvasDriver;
  /** A cat face chirped on the offline canvas: the chirp goes into the export's mix. */
  onChirp: (kind: ChirpKind) => void;
  /** The page's run key of the race being exported (race mode only): the export's cup table scores the race under it. */
  raceKey?: string;
  /** --- second-opening --- The line the clip opens with in the place of the page's (its question at the top left). */
  opening?: string;
}

/** Hands the job in progress to the canvas wrapper (a tiny store for `useSyncExternalStore`). */
export class FastRenderHost {
  private job: FastRenderJob | null = null;
  private readonly listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getJob = (): FastRenderJob | null => this.job;
  start(job: FastRenderJob) {
    this.job = job;
    for (const l of this.listeners) l();
  }
  stop() {
    if (!this.job) return;
    this.job = null;
    for (const l of this.listeners) l();
  }
}

export interface FastRenderProgress {
  phase: FastExportPhase;
  /** Overall progress 0–1 (`exportProgress()`). */
  progress: number;
  /** Frames encoded so far and the frames of the full clip length. */
  frame: number;
  frames: number;
  /** Seconds of the clip rendered so far. */
  clipSec: number;
  /** Wall-clock ms since the export started. */
  elapsedMs: number;
}

export interface FastRenderOptions {
  host: FastRenderHost;
  /** A fresh engine set up like the page's for `seed` (its run starts at the first step). Called inside the seeded sandbox. */
  createEngine: () => PhysicsEngine;
  seed: number;
  /** The page canvas in CSS px – the engine's width and height. */
  world: { width: number; height: number };
  resolution: { width: number; height: number };
  /** The clip length (s): the export ends there, or earlier when the run finishes (see `ExportEndTracker`). */
  durationSec: number;
  /**
   * --- plate-redesign --- The clip's length (s) where it is known to be shorter than `durationSec` (a run that has just been
   * played to its end): the frames the progress counts to, and nothing else. The mix, the captions and the file are laid out
   * on `durationSec` as before.
   */
  expectedSec?: number;
  /**
   * --- review fix (modes-gerald-odd) --- The most the camera's slow motion can stretch the clip (1 / its factor with slow motion
   * on near misses, else 1): the clip is extended by the slow motion's lag, and the frames and the mix are sized for it.
   */
  slowMoStretch?: number;
  fps: number;
  /** The page's tone generator: its sound settings, melody, samples, song and music bed are copied into the offline mix. */
  audio: ToneGenerator | null;
  /** The page's holds between the run's end and its end screen (winner banner, finished picture…); called once the run is over. */
  endHolds?: (engine: PhysicsEngine) => EndHolds;
  /** --- second-opening --- The line the clip opens with instead of the page's: the hidden canvas draws it, the page keeps its own. */
  opening?: string;
  /** Race mode: the page's run key of the exported race (`runKey()`), so the export's cup table matches the page's. */
  raceKey?: string;
  textOverlay: RecordingTextOverlay;
  backgroundColor: string;
  onProgress?: (progress: FastRenderProgress) => void;
  signal?: AbortSignal;
  /** --- video-beats --- Awaited before every exported frame with its clip time (ms): the video background seeks to it. */
  beforeFrame?: (timeMs: number) => Promise<void>;
  // --- loop-foundation ---
  /** Export whole loops: a looping run (its mode reports seams) ends just before the seam that closes its last whole cycle. */
  wholeLoops?: boolean;
  /** The loop HUD of the export's frame (its engine at that frame), drawn by the compositor; absent / null = none. */
  loopHud?: (engine: PhysicsEngine) => LoopHudFrame | null;
  // --- end loop-foundation ---
}

export interface FastRenderResult {
  blob: Blob;
  format: ExportFormat;
  /** Length of the exported clip (s). */
  durationSec: number;
  frames: number;
  /** Wall-clock time the export took (ms). */
  wallMs: number;
  /** Hash of sampled, downscaled frames: equal for two exports of the same seed and settings. */
  digest: string;
  /** --- free-watermark --- True when the frames carry the watermark (no verified Pro licence when the export started). */
  watermarked: boolean;
  // --- loop-foundation ---
  /** A whole-loop export: the cycles the clip holds and their mean length (s); absent for a run that does not loop. */
  loopCycles?: number;
  loopCycleSec?: number;
  /** The mix's loudness before and the gain the normaliser applied (dB) – BS.1770, −14 LUFS, true peak ≤ −1 dBTP. */
  loudnessLufs?: number;
  loudnessGainDb?: number;
  /**
   * --- slow-motion --- With the Slow motion switch off: the 60 Hz frames whose steps passed `EXPORT_CATCH_UP_STEPS`, so they
   * play slower than real time (0: the whole clip is real time). Absent with the switch on, where the export is today's.
   */
  laggedFrames?: number;
  /**
   * --- insights --- What the clip looks and sounds like, measured as it was made (clipFeatures.ts: the digest's own
   * thumbnails, the frames' sound events, the finished mix). Absent when the measurement failed: it never fails an export.
   */
  features?: ClipFeatures;
  /**
   * --- cut-keeps-ending --- When the run ended in the clip (s): the moment its end screen would appear on the page (the
   * tracker's `finishedAt`, its holds included). Absent when the run did not end inside the render.
   */
  runEndSec?: number;
  /**
   * --- post-kit --- When the house look's head block first said the run's verdict ("Escaped.") in place of the question (s): it
   * can come before the run's end (a race's winner, before the last ball is home). Absent when no frame said one.
   */
  verdictSec?: number;
}

// --- insights ---
/**
 * One digest sample: the thumbnail's pixels hashed into the digest first, then handed to the clip's features collector
 * (clipFeatures.ts), which only reads them – so the digest is byte for byte what it is without one. Returns the new digest.
 */
export function sampleDigest(pixels: Uint8ClampedArray, digest: number, features: ClipFeaturesCollector | null): number {
  const next = fnv1a(pixels, digest);
  features?.frame(pixels);
  return next;
}
// --- end insights ---

/** --- loop-foundation --- How much longer (s) than the clip a whole-loop export may run to end on its seam (its frames and its mix are sized for it). */
export const LOOP_PAD_SEC = 0.1;

// --- slow-motion ---
/**
 * The export's pacer: none with the Slow motion switch on (the default), where the canvas steps every frame as it always did and
 * an export is byte for byte today's; with it off (and a canvas that can run one step) an `OfflineRealTime` that
 * `payExportFrame()` pays each frame's time with.
 */
export function exportPacer(slowMotionOn: boolean, renderer: Pick<OfflineFrameRenderer, "stepOnce">): OfflineRealTime | null {
  return !slowMotionOn && renderer.stepOnce ? new OfflineRealTime() : null;
}

/**
 * One 60 Hz frame of an export with the Slow motion switch off: the frame owes `frameMs` of playback time, which its steps pay
 * (`step` runs one and returns its time scale: a step the engine's time dilation shortened pays its share, so a dilated run is
 * exported in real time on more steps), at most `pacer.stepCap` of them. They run in chunks of `EXPORT_CATCH_UP_CHUNK` (one
 * step: --- review fix --- a heavy dilated step can cost tens of ms), and `between` is awaited after each chunk while the frame
 * still owes a step (the export yields to the page there once its time slice is spent), so no frame blocks the tab for more
 * than its slice and one step. No wall clock decides anything: the same steps give the same frames, however the chunks and the
 * yields fall. Returns true when the step cap stopped the frame short of real time (counted in `pacer.laggedFrames`).
 */
export async function payExportFrame(pacer: OfflineRealTime, frameMs: number, step: () => number, between: () => Promise<void> | void): Promise<boolean> {
  pacer.beginFrame(frameMs);
  while (pacer.pending) {
    pacer.advance(step, EXPORT_CATCH_UP_CHUNK);
    if (pacer.pending) await between();
  }
  return pacer.endFrame();
}
// --- end slow-motion ---

/** Thrown when the browser has WebCodecs but no codec pair the export can write. */
export class FastRenderUnsupportedError extends Error {
  constructor() {
    super("No supported video / audio encoder for the fast export");
    this.name = "FastRenderUnsupportedError";
  }
}

/** True when the browser has everything the fast export needs (WebCodecs video + audio, OfflineAudioContext). */
export function fastRenderSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof VideoEncoder !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof AudioData !== "undefined" &&
    typeof OfflineAudioContext !== "undefined"
  );
}

/** Plays one engine sound event through `audio` – the page's dispatch (the sound loop in Simulator.tsx); keep the two in step. */
export function playSoundEvent(audio: ToneGenerator, raw: SoundEvent, onWallBreak: () => void) {
  // --- ring-voices --- (review fix B2) a ring mode's voice gives way to the visitor's own song, melody, sample or clip, as on the page
  const ev = raw.ringVoice ? ringVoiceEvent(raw, audio.hasOwnSound(), raw.ringTexture ? audio.ownSoundIsMelody() : false /* --- glass-real --- (E4 review) */) : raw;
  if (!ev) return;
  if (ev.ringVoice === "contact" && ev.type === "gap") onWallBreak(); // --- gerald-faces --- (a ring voice's break widens the eyes too, as on the page)
  // --- jdm-race --- a pass plays the rising chime, the winner the fanfare
  if (ev.race) {
    audio.playRaceArpeggio(ev.race, ev.frequency);
    return;
  }
  if (ev.bumper) {
    audio.playBumper(ev.frequency);
    return;
  }
  // --- odd-string-battle --- a cut thread's pluck, a ball's shatter
  if (ev.sbSound) {
    audio.playStringBattle(ev.sbSound, ev.frequency);
    return;
  }
  // --- string-battle-alive --- the final duel's riser, heartbeat, swell, tail and drone
  if (ev.sbDuel) {
    audio.playStringDuel(ev.sbDuel, ev.frequency, ev.sbDuelBpm, ev.sbDuelSpeed, ev.level);
    return;
  }
  // --- gerald-vortex --- a ball swallowed by the Sound Vortex pews
  if (ev.pew) {
    audio.playPew(ev.frequency);
    return;
  }
  // --- gerald-journey --- a Journey stage transition swooshes
  if (ev.swoosh) {
    audio.playSwoosh();
    return;
  }
  // --- gerald-bullseye --- a Bullseye landing thuds
  if (ev.thud) {
    audio.playThud(ev.frequency, ev.level);
    return;
  }
  // --- beat-drop --- a Beat Drop landing's drum and pad accent, or an off-beat hat
  if (ev.bdDrum) {
    audio.playBeatDrop(ev.bdDrum, ev.bdPad, ev.frequency, ev.accent, ev.level);
    return;
  }
  // --- unlimited --- a ball ate the arena: the gulp
  if (ev.ate) {
    audio.playArenaEaten();
    return;
  }
  // --- gerald-conveyor --- the Conveyor Belt's hum and drop click (and a respawn's drop-in click)
  if (ev.conveyor) {
    audio.playConveyor(ev.conveyor, ev.cvSec, ev.frequency, ev.level);
    return;
  }
  // --- gerald-exit-splat --- a splat of the splat barrier landed: the wet splat (the wall hit sounds as its own event)
  if (ev.splat) {
    audio.playSplat(ev.level);
    return;
  }
  // --- orb-grid --- a Bouncing Orbs voice in its own sound (sleep or metal; notes and music are ordinary hits)
  if (ev.orb) {
    audio.playOrb(ev.orb, ev.frequency, ev.chord, ev.level);
    return;
  }
  // --- fight-league --- a Fight League weapon hit of its kind, an ability's swell, a KO (--- fl-overhaul --- every cue through the one dispatch)
  if (ev.fight || ev.flCue) {
    playFightEvent(audio, ev, 1);
    return;
  }
  // --- power-layers-crack --- a Power Layers layer giving way under the ball
  if (ev.plCrack) {
    audio.playPowerLayerCrack(ev.frequency, ev.level, ev.unpitched); // --- glass-real --- (E4 review) a texture's snap alone under a melody
    return;
  }
  // --- land-claim --- a knocked block's wooden click, a new ball's chime, a column's KO
  if (ev.lcSound) {
    audio.playLandClaim(ev.lcSound, ev.frequency, ev.level, ev.accent);
    return;
  }
  // --- string-circle --- the String Battle circle style's twang of the anchored strings, the snap of strings cut
  if (ev.scSound) {
    audio.playStringCircle(ev.scSound, ev.frequency, ev.chord, ev.level);
    return;
  }
  // --- loop-foundation --- a loop family's voice (a pitched pluck, the completion chord, the reset glide, the hard cut…)
  if (ev.loop) {
    audio.playLoop(ev.loop, ev.frequency, ev.level, loopPlayOptions(ev));
    return;
  }
  if (ev.type === "gap") onWallBreak();
  if (ev.type === "hit") audio.playWallHit(ev.wallIndex, ev.frequency, ev.accent, ev.chord, ev.level, ev.melody !== false);
  else if (ev.type === "gap") audio.playGapPass();
  else if (ev.type === "multiplier") audio.playMultiplier(ev.multiplier ?? 2, ev.melody !== false);
  else audio.playInteraction(ev.type);
}

/** Asks the browser's encoders (the probe `selectExportFormat()` uses). */
async function browserSupportsVideo(codec: string, width: number, height: number, fps: number): Promise<boolean> {
  // --- desktop-exe --- in the desktop app the GPU encoder is asked first ("prefer-hardware"), the plain config is the fallback
  const config = await resolveVideoConfig({ codec, width, height, framerate: fps, bitrate: videoBitrate(width, height, fps) }, (c) => VideoEncoder.isConfigSupported(c));
  return config !== null;
}
async function browserSupportsAudio(codec: string): Promise<boolean> {
  const support = await AudioEncoder.isConfigSupported({ codec, sampleRate: EXPORT_SAMPLE_RATE, numberOfChannels: EXPORT_CHANNELS, bitrate: AUDIO_BITRATE });
  return support.supported === true;
}

/**
 * The format the browser can write for this export size, or null. `codec`: the video codec this export asks for itself
 * (the Clip editor's cut is always H.264); left out, the desktop render queue's codec of the job under way.
 */
export function pickExportFormat(width: number, height: number, fps: number, codec?: VideoCodec): Promise<ExportFormat | null> {
  if (!fastRenderSupported()) return Promise.resolve(null);
  const probe = { video: (c: string) => browserSupportsVideo(c, width, height, fps), audio: browserSupportsAudio };
  // --- desktop-exe --- the desktop render queue's HEVC / AV1 MP4 first when it asks for one (else the usual formats)
  return pickDesktopFormat(width, height, fps, probe, codec).then((desktop) => desktop ?? selectExportFormat(width, height, fps, probe));
}

/** Lets the page breathe (progress bar, Cancel) without the clamping and background throttling of timers. */
export function yieldTask(): Promise<void> { // --- clip-editor --- (shared with lib/clipEdit/render.ts)
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}

/** Waits until an encoder has at most `max` frames queued (backpressure, so memory stays flat). */
export function drainQueue(encoder: VideoEncoder | AudioEncoder, max: number): Promise<void> {
  if (encoder.encodeQueueSize <= max || encoder.state !== "configured") return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (encoder.encodeQueueSize > max && encoder.state === "configured") return;
      encoder.removeEventListener("dequeue", check);
      clearInterval(poll);
      resolve();
    };
    encoder.addEventListener("dequeue", check);
    const poll = setInterval(check, 20);
  });
}

function abortError(): DOMException {
  return new DOMException("Fast export cancelled", "AbortError");
}

/** The muxer of the chosen container, loaded on demand (the page does not carry it until an export starts). */
export interface ExportMuxer {
  addVideoChunk(chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata): void;
  addAudioChunk(chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata): void;
  /** Writes the file and returns its bytes. */
  finalize(): ArrayBuffer;
}

export async function createMuxer(format: ExportFormat, width: number, height: number, fps: number): Promise<ExportMuxer> {
  const audio = { numberOfChannels: EXPORT_CHANNELS, sampleRate: EXPORT_SAMPLE_RATE };
  if (format.container === "mp4") {
    const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: format.videoTrackCodec === "hevc" || format.videoTrackCodec === "av1" ? format.videoTrackCodec : "avc" /* --- desktop-exe --- */, width, height, frameRate: fps }, audio: { codec: format.audioTrackCodec === "aac" ? "aac" : "opus", ...audio }, fastStart: "in-memory" });
    return {
      addVideoChunk: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      addAudioChunk: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      finalize: () => {
        muxer.finalize();
        return target.buffer;
      },
    };
  }
  const { Muxer, ArrayBufferTarget } = await import("webm-muxer");
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: format.videoTrackCodec, width, height, frameRate: fps }, audio: { codec: format.audioTrackCodec, ...audio } });
  return {
    addVideoChunk: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    addAudioChunk: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    finalize: () => {
      muxer.finalize();
      return target.buffer;
    },
  };
}

/** Triggers the download of an export (`jumpingballslive-export.mp4` / `.webm`). */
export function downloadExport(blob: Blob, extension: string, baseName = EXPORT_BASE_NAME) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${baseName}.${extension}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Renders and encodes the clip. Resolves with the file, or null when `signal` aborted it; throws
 * `FastRenderUnsupportedError` when the browser cannot encode any supported format. --- free-watermark --- Without a verified
 * Pro licence the frames carry the watermark (`WatermarkUnavailableError` when it cannot be drawn: no clean export instead).
 */
export async function renderFast(options: FastRenderOptions): Promise<FastRenderResult | null> {
  // --- free-watermark --- the stored licence, verified again now, decides whether this export's frames get the mark
  const seal = await sealWatermark();
  const { host, resolution, fps, signal } = options;
  const width = resolution.width;
  const height = resolution.height;
  const startedAt = performance.now();
  const clipMs = options.durationSec * 1000;
  const expectedFrames = expectedExportFrames(options.durationSec, options.expectedSec, fps); // --- plate-redesign --- (a finished run's own length)
  const report = (phase: FastExportPhase, fraction: number, frame: number, clipSec: number) =>
    options.onProgress?.({ phase, progress: exportProgress(phase, fraction), frame, frames: expectedFrames, clipSec, elapsedMs: performance.now() - startedAt });
  report("prepare", 0, 0, 0);

  const format = await pickExportFormat(width, height, fps);
  if (!format) throw new FastRenderUnsupportedError();
  if (signal?.aborted) return null;

  // The export clock and the sandbox every frame renders in (seeded Math.random, Date.now on the export clock).
  const clock = { ms: 0 };
  const random = seededRandom(options.seed);
  const exportNow = () => EXPORT_EPOCH_MS + clock.ms;
  const sandbox = <T>(fn: () => T): T => {
    const realRandom = Math.random;
    const realNow = Date.now;
    Math.random = random;
    Date.now = exportNow;
    try {
      return fn();
    } finally {
      Math.random = realRandom;
      Date.now = realNow;
    }
  };

  const layout = offlineCanvasLayout(options.world, resolution);
  const slot: { renderer: OfflineFrameRenderer | null; attached: () => void } = { renderer: null, attached: () => {} };
  const whenAttached = new Promise<void>((resolve) => (slot.attached = resolve));
  const driver: OfflineCanvasDriver = {
    worldWidth: options.world.width,
    worldHeight: options.world.height,
    scale: layout.scale,
    exportWidth: width,
    exportHeight: height,
    frameMs: SIM_FRAME_MS,
    now: () => clock.ms,
    attach: (r) => {
      slot.renderer = r;
      if (r) slot.attached();
    },
    pacesSteps: true, // --- slow-motion --- (with the switch off this loop runs each frame's steps: payExportFrame())
  };

  // The offline mix: a copy of the page's sound set-up scheduling into an OfflineAudioContext on the export clock.
  const stretch = Math.max(1, Number.isFinite(options.slowMoStretch) ? (options.slowMoStretch as number) : 1); // --- review fix (modes-gerald-odd) ---
  const loopPadSec = options.wholeLoops ? LOOP_PAD_SEC : 0; // --- loop-foundation --- (a whole-loop cut may run a frame or two past the clip)
  const audioContext = new OfflineAudioContext({ numberOfChannels: EXPORT_CHANNELS, length: audioFrameCount(offlineAudioSeconds(options.durationSec + loopPadSec, stretch)), sampleRate: EXPORT_SAMPLE_RATE });
  const mix = await (options.audio ?? new ToneGenerator()).createOfflineTwin(audioContext, () => clock.ms / 1000);
  if (signal?.aborted) return null;

  const engine = sandbox(() => options.createEngine());
  host.start({ id: Math.floor(startedAt), engine, driver, onChirp: (kind) => mix.playCharacterChirp(kind), raceKey: options.raceKey, opening: options.opening /* --- second-opening --- */ });

  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;
  try {
    // The hidden canvas mounts on the next React render; its pictures (ball image, background, paint picture) decode first.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([whenAttached, new Promise<void>((resolve) => (timer = setTimeout(resolve, 10000)))]);
    clearTimeout(timer);
    for (let waited = 0; slot.renderer && !slot.renderer.ready() && waited < 3000; waited += 20) await new Promise((r) => setTimeout(r, 20));
    const frameRenderer = slot.renderer;
    if (!frameRenderer) throw new Error("The offline canvas did not start");
    if (signal?.aborted) return null;

    const muxer = await createMuxer(format, width, height, fps);
    let failure: unknown = null;
    videoEncoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (failure = e) });
    // --- desktop-exe --- the config the probe settled on: with the GPU hint in the desktop app when the GPU takes it
    const videoConfig: VideoEncoderConfig = { codec: format.videoCodec, width, height, bitrate: videoBitrate(width, height, fps), framerate: fps };
    const accelerated = hardwarePreferred() ? ((await resolveVideoConfig(videoConfig, (c) => VideoEncoder.isConfigSupported(c))) ?? videoConfig) : videoConfig;
    noteVideoAcceleration(format.videoCodec, accelerated);
    videoEncoder.configure({
      ...accelerated, // --- desktop-exe ---
      codec: format.videoCodec,
      width,
      height,
      bitrate: videoBitrate(width, height, fps),
      framerate: fps,
      latencyMode: "quality",
      ...(format.videoTrackCodec === "avc" ? { avc: { format: "avc" as const } } : {}), // --- desktop-exe --- (was: format.container === "mp4"; an HEVC / AV1 MP4 keeps the encoder's defaults)
    });

    // The export frame (letterbox background, the square of the world, Top / Bottom Text) and the digest's thumbnail.
    const frameCanvas = document.createElement("canvas");
    frameCanvas.width = width;
    frameCanvas.height = height;
    const frameCtx = frameCanvas.getContext("2d");
    const thumb = document.createElement("canvas");
    thumb.width = thumb.height = 16;
    const thumbCtx = thumb.getContext("2d", { willReadFrequently: true });
    if (!frameCtx || !thumbCtx) throw new Error("Canvas 2D is not available");
    const textLayout = recordingTextLayout(width, height, options.textOverlay.textSize ?? 1);
    const loopHudOf = options.loopHud; // --- loop-foundation ---
    const composeOptions = { textOverlay: options.textOverlay, drawBackground: (c: CanvasRenderingContext2D, w: number, h: number, crop: RecordingCrop) => frameRenderer.paintBackground(c, w, h, crop), loopHud: loopHudOf ? () => withHudPicture(loopHudOf(engine), frameRenderer.loopHudPicture?.()) /* --- hud-room --- */ : undefined /* --- loop-foundation --- */ };
    prepareStamp(seal, { width, height }); // --- free-watermark --- (a mark that cannot be drawn stops the export before its first frame)
    let digest = 0x811c9dc5;
    const features = new ClipFeaturesCollector(fps / DIGEST_EVERY); // --- insights --- (the digest's samples: fps / DIGEST_EVERY a second)

    const tracker = new ExportEndTracker(clipMs, undefined, undefined, clipMs * (stretch - 1)); // --- review fix (modes-gerald-odd) --- (the slow motion's lag)
    const lastFrame = maxSimFrames(options.durationSec + loopPadSec, stretch); // --- loop-foundation --- (the pad: 0 without whole loops)
    // --- loop-foundation --- the whole-loop cut of a looping run (null: the clip ends as it always did)
    const loopCut = options.wholeLoops && engine.getLoopSeams() !== null ? new WholeLoopCut(options.durationSec, 1 / fps) : null;
    let bedStopped = false;
    let verdictSec: number | null = null; // --- post-kit ---
    let exported = 0;
    let lastYield = performance.now();
    const yieldAfterMs = engine.getUnlimitedView().on ? FRAME_BUDGET_MS : 32; // --- unlimited --- (a heavy run yields every frame budget: the page stays responsive)
    // --- slow-motion --- with the Slow motion switch off each frame's steps repay its time (payExportFrame()), in chunks with a
    // yield between them once the time slice is spent; with it on (the default) the canvas steps the frame as it always did
    const pacer = exportPacer(engine.slowMotionOn(), frameRenderer);
    const stepOnce = () => sandbox(() => frameRenderer.stepOnce!());
    const between = async () => {
      if (performance.now() - lastYield <= yieldAfterMs) return;
      await yieldTask();
      lastYield = performance.now();
      if (signal?.aborted) throw abortError();
    };
    for (let simFrame = 0; simFrame < lastFrame; simFrame++) {
      const t = simFrameTimeMs(simFrame);
      if (simFrame > 0 && t >= tracker.endMs && !(loopCut && t < 1000 * loopCut.limitSec)) break; // --- loop-foundation --- (a whole-loop cut may run on to its seam)
      if (signal?.aborted) throw abortError();
      if (failure) throw failure;
      if (options.beforeFrame && exportFrameIndex(simFrame, fps) >= 0) await options.beforeFrame(t); // --- video-beats ---
      clock.ms = t;
      if (pacer) await payExportFrame(pacer, simFrame > 0 ? t - simFrameTimeMs(simFrame - 1) : SIM_FRAME_MS, stepOnce, between); // --- slow-motion ---
      sandbox(() => {
        frameRenderer.renderFrame();
        for (const ev of engine.consumeSoundEvents()) {
          playSoundEvent(mix, ev, () => frameRenderer.noteWallBreak());
          features.sound(t / 1000, ev); // --- insights ---
        }
        frameRenderer.setSongProgress(mix.getSliceProgress());
        const finished = engine.isSimulationFinished();
        tracker.frame(t, finished, frameRenderer.holdsEndScreen(), finished && options.endHolds ? options.endHolds(engine) : NO_END_HOLDS, frameRenderer.slowLagMs());
        // The page stops the music bed when its end screen appears; the recorder keeps rolling for another half second.
        if (tracker.finishedAt !== null && !bedStopped) {
          mix.getMusicBed().stop();
          bedStopped = true;
        }
      });
      if (verdictSec === null && publishedHead(frameRenderer.canvas)?.verdict) verdictSec = t / 1000; // --- post-kit --- (read only: the frame is drawn)
      // --- loop-foundation --- a frame that shows the seam closing the last whole cycle ends the clip before it (its state is the first frame's)
      if (loopCut && loopCut.frame(t / 1000, engine.getElapsedMs(), engine.getLoopSeams()) === "stop") break;
      // --- uncap-all --- the export frames of this simulation frame (one at 60 fps, none or one at 30, several past 60), and
      // never more than the memory-safety ceiling of one export (the muxer holds the whole file)
      const [firstIndex, endIndex] = exportFrameRange(simFrame, fps);
      if (endIndex <= firstIndex) continue;
      if (firstIndex >= EXPORT_FRAME_CEILING) break;
      drawRecordingFrame(frameCtx, frameRenderer.canvas, width, height, options.backgroundColor, composeOptions, textLayout, { seal, clipMs: t, hud: frameRenderer.hud?.() ?? null }); // --- free-watermark --- (the seal of this export, the clip's time) · --- low-findings --- (the frame's HUD: the badge keeps clear of it)
      for (let index = firstIndex; index < endIndex && index < EXPORT_FRAME_CEILING; index++) {
        const frame = new VideoFrame(frameCanvas, { timestamp: frameTimestampUs(index, fps), duration: frameDurationUs(index, fps) });
        videoEncoder.encode(frame, { keyFrame: isKeyFrame(index, fps) });
        frame.close();
        if (index % DIGEST_EVERY === 0) {
          thumbCtx.drawImage(frameCanvas, 0, 0, 16, 16);
          digest = sampleDigest(thumbCtx.getImageData(0, 0, 16, 16).data, digest, features); // --- insights --- (was: fnv1a(...data, digest); the features read the same pixels)
        }
        exported = index + 1;
        await drainQueue(videoEncoder, 6);
      }
      if (performance.now() - lastYield > yieldAfterMs) {
        report("frames", expectedFrames > 0 ? exported / expectedFrames : 1, exported, t / 1000);
        await yieldTask();
        lastYield = performance.now();
      }
    }
    host.stop();
    await videoEncoder.flush();
    if (failure) throw failure;
    videoEncoder.close();
    videoEncoder = null;
    if (signal?.aborted) return null;

    // The mix, cut to the length of the video, encoded in chunks after the frames.
    const durationSec = exportDurationSec(exported, fps);
    report("audio", 0, exported, durationSec);
    const rendered = await audioContext.startRendering();
    if (signal?.aborted) return null;
    audioEncoder = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => (failure = e) });
    audioEncoder.configure({ codec: format.audioCodec, sampleRate: EXPORT_SAMPLE_RATE, numberOfChannels: EXPORT_CHANNELS, bitrate: AUDIO_BITRATE });
    const total = Math.min(rendered.length, audioFrameCount(durationSec));
    const channels = Array.from({ length: EXPORT_CHANNELS }, (_, c) => rendered.getChannelData(Math.min(c, rendered.numberOfChannels - 1)));
    // --- loop-foundation --- the offline mix normalised to −14 LUFS with its true peak at most −1 dBTP (the live page keeps its limiter)
    const loudness = normaliseExportMix(channels, EXPORT_SAMPLE_RATE, total);
    const chunks = audioChunks(total);
    for (let i = 0; i < chunks.length; i++) {
      const { offset, frames } = chunks[i];
      const planar = new Float32Array(frames * EXPORT_CHANNELS);
      for (let c = 0; c < EXPORT_CHANNELS; c++) planar.set(channels[c].subarray(offset, offset + frames), c * frames);
      const data = new AudioData({ format: "f32-planar", sampleRate: EXPORT_SAMPLE_RATE, numberOfFrames: frames, numberOfChannels: EXPORT_CHANNELS, timestamp: audioTimestampUs(offset), data: planar });
      audioEncoder.encode(data);
      data.close();
      if (failure) throw failure;
      if (i % 64 === 0) {
        await drainQueue(audioEncoder, 32);
        report("audio", i / chunks.length, exported, durationSec);
        await yieldTask();
        if (signal?.aborted) return null;
      }
    }
    await audioEncoder.flush();
    if (failure) throw failure;
    audioEncoder.close();
    audioEncoder = null;

    // --- insights --- the clip's features, the mix as the file holds it included (null when the measurement failed)
    const measured = features.finish({ durationSec, lufs: loudness.inputLufs, mix: { channels, sampleRate: EXPORT_SAMPLE_RATE, frames: total } });
    report("finish", 0, exported, durationSec);
    const blob = new Blob([muxer.finalize()], { type: format.mimeType });
    report("finish", 1, exported, durationSec);
    return {
      blob,
      format,
      durationSec,
      frames: exported,
      wallMs: performance.now() - startedAt,
      digest: digest.toString(16).padStart(8, "0"),
      watermarked: sealVerdict(seal) === "marked" /* --- free-watermark --- */,
      ...(loopCut ? { loopCycles: loopCut.cycles, loopCycleSec: loopCut.cycleSec } : {}), // --- loop-foundation ---
      loudnessLufs: loudness.inputLufs, // --- loop-foundation ---
      loudnessGainDb: loudness.gainDb,
      ...(pacer ? { laggedFrames: pacer.laggedFrames } : {}), // --- slow-motion ---
      ...(measured ? { features: measured } : {}), // --- insights ---
      ...(tracker.finishedAt !== null ? { runEndSec: tracker.finishedAt / 1000 } : {}), // --- cut-keeps-ending ---
      ...(verdictSec !== null ? { verdictSec } : {}), // --- post-kit ---
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return null;
    throw err;
  } finally {
    host.stop();
    for (const encoder of [videoEncoder, audioEncoder]) {
      if (encoder && encoder.state !== "closed") {
        try {
          encoder.close();
        } catch {
          /* already closed */
        }
      }
    }
  }
}
