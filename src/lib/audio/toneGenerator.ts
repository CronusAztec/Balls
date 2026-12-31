import { PluckCache, playVoice, type InstrumentId } from "@/lib/audio/instruments";
import { nextGridTime, quantizeFrequency, type QuantizeGrid, type ScaleId } from "@/lib/audio/scales";
import { INTERACTION_TONES, scheduleInteractionTone, type InteractionKind } from "./interactionTones";
import { CHIRPS, scheduleChirp, type ChirpKind } from "./characterVoice"; // --- gerald-faces ---
import { arpeggioNotes, scheduleArpeggio } from "./multiplierTones"; // --- gerald-multipliers ---
import { DEFAULT_BUMPER_FREQUENCY, scheduleBumperTone } from "./bumperTone"; // --- obstacle-editor ---
import { NoiseCache, scheduleShatterBurst, scheduleStringPluck } from "./stringBattleTones"; // --- odd-string-battle ---
import { raceArpeggioNotes, scheduleRaceNotes, type RaceArpeggioKind } from "./raceTones"; // --- jdm-race ---
import { DEFAULT_PEW_FREQUENCY, pewWaveform, schedulePewTone } from "./pewTone"; // --- gerald-vortex ---
import { scheduleSwooshTone } from "./swooshTone"; // --- gerald-journey ---
import { DEFAULT_THUD_FREQUENCY, scheduleThudTone, thudLevel } from "./thudTone"; // --- gerald-bullseye ---
import { CRACK_SNAP_TONE, crackFrequency, crackLevel, scheduleCrack } from "./powerLayerTones"; // --- power-layers-crack --- --- glass-real --- (E4 review: the snap alone)
import { scheduleGulpTone } from "./gulpTone"; // --- unlimited ---
import { SPLAT_SAMPLE_GAIN, SPLAT_SAMPLE_RATE, scheduleSplatTone, splatLevel } from "./splatTone"; // --- gerald-exit-splat ---
import { DEFAULT_ACCENT_FREQUENCY, beatDropVoices, scheduleHat, scheduleKick, schedulePadAccent, scheduleSnare, type BeatDropVoices } from "./beatDropTones"; // --- beat-drop ---
import type { BeatDropPadKind } from "@/lib/simulation/beatDropPlan"; // --- beat-drop ---
import { DEFAULT_HUM_FREQUENCY, scheduleConveyorClick, scheduleConveyorHum } from "./conveyorTones"; // --- gerald-conveyor ---
import { ORB_SAMPLE_GAIN, scheduleOrbClink, scheduleOrbSleep } from "./orbTones"; // --- orb-grid ---
import { CLICK_HZ, scheduleOrbClick } from "./orbRhythmTones"; // --- orb-rhythm --- the metronome's woodblock click
import { fightDucks, scheduleFightSound } from "./fightTones"; // --- fight-league ---
import type { FightSoundKind } from "@/lib/physics/types"; // --- fight-league ---
// --- fl-overhaul --- (Stage 4) Fight League's synthesized cues (flSoundResolve.ts → flMixer.ts) and the user's clips (flClips.ts)
import type { SoundEvent } from "@/lib/physics/types";
import { FlMixer } from "./flMixer";
import { DEFAULT_FL_SOUND_SETTINGS, FL_SOUND_SETS, NO_FL_CLIPS, resolveFlSound, type FlClipLookup, type FlSoundSettings } from "./flSoundResolve";
import { flClipLookup, parseWav16, type FlClipRecord } from "./flClips";
// --- end fl-overhaul ---
import { DEFAULT_KNOCK_FREQUENCY, DEFAULT_KO_FREQUENCY, lcFrequency, lcLevel, scheduleKnock, scheduleKo, scheduleSpawnChime } from "./landClaimTones"; // --- land-claim ---
import { scLevel, scheduleSnap, scheduleTwang } from "./stringCircleTones"; // --- string-circle ---
import { scheduleDuelRiser, scheduleDuelSwell, scheduleDuelTail, scheduleHeartbeat, startDuelDrone, type DuelDroneHandle } from "./stringDuelTones"; // --- string-battle-alive ---
// --- loop-foundation --- the loop sound families (loopTones.ts), their custom clip slots (loopClips.ts)
import {
  LOOP_PLUCK,
  LoopVoiceBudget,
  pluckT60,
  rescaleVoice,
  scheduleBarStrike,
  scheduleChime,
  scheduleCompletionChord,
  scheduleImpactAccent,
  scheduleLandThump,
  scheduleNoiseWash,
  schedulePentaPluck,
  scheduleProgressStep,
  scheduleRatchet,
  scheduleResetGlide,
  scheduleRiser,
  scheduleScanStrike,
  startDrone,
  startGrooveBed,
  LOOP_CHORD,
  LOOP_DING,
  LOOP_KICK,
  type DroneHandle,
  type GrooveBedHandle,
  type LoopVoice,
} from "./loopTones";
import { LoopClipSlots, type LoopClipSlotId } from "./loopClips";
import type { LoopPlayOptions } from "./loopEvents";
import { startRollingHiss, type RollingHissHandle } from "./funnelTones"; // --- funnel-spin --- the ring release's rolling hiss
export type { LoopPlayOptions } from "./loopEvents";
import { scheduleKick as scheduleLoopKick } from "./beatDropTones";
import { schedulePhraseBass } from "./loopTones"; // --- beat-machine --- (the machines' phrase bass)
import { scanGain, startSectionRoot, type SectionRootHandle } from "./loopTones"; // --- wave-tank --- (the bell row's clip level, the section root)
import type { LoopSoundKind } from "@/lib/physics/types";
import { frequencyToMidi } from "./scales";
// --- end loop-foundation ---
import { MusicBed } from "./musicBed";
import { HitSampler, MAX_VOICES as MAX_SAMPLE_VOICES, hitSamplePlaybackRate, resolveHitSoundSource, wallHitFrequency, type HitSampleStatus, type HitSoundMode } from "./sampler";
import { SlicePlayer } from "./slicePlayer";
import { SameTimeVoices, createMasterBus } from "./masterBus"; // --- review fix (audio) ---
import { clockedAudioContext } from "./offlineContext"; // --- fast-render ---
import { nextGridPointSec } from "@/lib/simulation/beatSource"; // --- video-beats ---
import type { BeatClockConfig } from "@/lib/simulation/beatClock"; // --- video-beats ---

/**
 * Web Audio tone generator. Wall hits play short tones (descending pitch per wall layer,
 * or the next note of a loaded melody), a custom audio clip through the HitSampler in
 * "sample" mode, or the next slice of an uploaded song when the song slicer is on; gap
 * passes play a rising four-note arpeggio or a custom audio clip; a ball merge plays a low
 * tone and a split a high one (interactionTones.ts). Everything is routed
 * through a master gain and a limiter (masterBus.ts) to the speakers and also into a
 * MediaStreamDestination so the recorder can capture the audio track.
 *
 * A wall hit is dispatched in this order: song slicer (while it has a song to play), hit
 * sample (in "sample" mode, once the clip is decoded), otherwise a synthesised voice. The
 * music settings decide how that sound is made: the instrument voice (instruments.ts;
 * melody notes keep a voice of their own), the scale every pitch is snapped to and, when
 * the beat lock is on, the BPM grid the sound – voice or sample – is delayed onto
 * (scales.ts). With the defaults – triangle tones, sine melody, chromatic, lock off – the
 * output is exactly the classic bounce sound. A hit that accompanies the tune instead of
 * being a note of it (`SoundEvent.melody` false: a paddle's wall bounce, a runner's crash)
 * skips the slicer and the melody and leaves its beat-lock slot to the tune.
 *
 * Under all of that the background music bed (musicBed.ts) plays an uploaded track into the
 * same master gain, and every bounce / wall-break sound scheduled here ducks it at the sound's
 * own audio time, so the sidechain lines up with the beat-locked sounds as well.
 */
export interface MusicSettings {
  /** Voice of the wall tones. */
  instrument: InstrumentId;
  /** Voice of the melody notes (a loaded song); sine is the classic melody sound. */
  melodyInstrument: InstrumentId;
  scale: ScaleId;
  /** Semitones above C (0 = C … 11 = B). */
  rootNote: number;
  quantizeToBeat: boolean;
  bpm: number;
  quantizeGrid: QuantizeGrid;
}

export const DEFAULT_MUSIC_SETTINGS: MusicSettings = { instrument: "triangle", melodyInstrument: "sine", scale: "chromatic", rootNote: 0, quantizeToBeat: false, bpm: 120, quantizeGrid: "1/8" };

/** The classic gap-pass arpeggio (C5 E5 G5 C6), snapped to the current scale before playing. */
const GAP_ARPEGGIO = [523.25, 659.25, 783.99, 1046.5];
/** An accented hit (a DVD logo in a corner, a full pendulum chord) plays this much louder and longer than a plain one. */
export const ACCENT_GAIN = 1.6;
export const ACCENT_LENGTH = 1.6;
/** Most notes of one chord that are voiced (a Pendulum Wave with more bobs in line shares the rest). */
export const MAX_CHORD_VOICES = 12;

/** Level of each note of an n-note chord, so a chord is louder than one note but never n times as loud. */
export function chordGain(notes: number): number {
  return 1 / Math.sqrt(Math.max(1, notes));
}

// --- jdm-collisions ---
/** The loudness factor of a hit's `level` (clamped to 0–1; anything that is not a number is a normal hit). */
export function hitLevel(level: number | undefined): number {
  if (typeof level !== "number" || !Number.isFinite(level)) return 1;
  return Math.max(0, Math.min(1, level));
}

/** The distinct pitches a hit plays: the chord when it carries one, else the single pitch (or the wall tone). */
export function hitPitches(wallIndex: number, pitch: number | undefined, chord: readonly number[] | undefined, max = MAX_CHORD_VOICES): number[] {
  if (chord && chord.length > 1) {
    const out: number[] = [];
    for (const f of chord) {
      if (f > 0 && !out.includes(f)) out.push(f);
      if (out.length >= max) break;
    }
    if (out.length > 0) return out;
  }
  return [pitch !== undefined && pitch > 0 ? pitch : wallHitFrequency(wallIndex)];
}

// --- loop-foundation ---
/** The clip slot that stands in for a loop sound's synthesis (null: none). */
const LOOP_CLIP_OF: Partial<Record<LoopSoundKind, LoopClipSlotId>> = { pluck: "bounce", bar: "barStrike", chime: "chime", step: "progressStep", land: "land", chord: "completion", impact: "impact", glide: "reset", wash: "reset", bed: "bed", drone: "drone" };
// --- end loop-foundation ---
// --- wave-tank --- a scanned bell is a tuned-bar strike: the owner's bar-strike clip rings in its place, as loud as the strike
LOOP_CLIP_OF.scan = "barStrike";

export class ToneGenerator {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaStreamDestination: MediaStreamAudioDestinationNode | null = null;
  private masterGain: GainNode | null = null;
  private silentOsc: OscillatorNode | null = null;
  private isPlaying = false;
  private isInitialized = false;
  private customNotes: number[] = [];
  private customNoteIndex = 0;
  private lastCustomNoteTime = 0;
  private readonly NOTE_COOLDOWN = 0.12;
  private wallBreakSoundUrl: string | null = null;
  /** --- glass-real --- (E4 review) The clip is the mode's own default (Glass Smash's glass), not one the visitor chose. */
  private wallBreakIsModeDefault = false;
  private wallBreakBuffer: AudioBuffer | null = null;
  private wallBreakDecoding = false;
  /** --- review fix (audio) --- The wall-break clip that could not be fetched or decoded: the synthesised effects play instead and it is not fetched again. */
  private wallBreakFailedUrl: string | null = null;
  private volume = 1;
  private sampler: HitSampler | null = null;
  private hitSoundMode: HitSoundMode = "tones";
  private hitSampleUrl: string | null = null;
  private hitSamplePitchByWall = true;
  private hitSampleVolume = 1;
  private hitSampleStatusListener: ((status: HitSampleStatus) => void) | null = null;
  /** Song slicer: plays the next bit of an uploaded song on every bounce (see slicePlayer.ts). */
  private readonly slicer = new SlicePlayer();
  /** Background music bed, ducked by every bounce sound (see musicBed.ts). */
  private readonly musicBed = new MusicBed();
  private music: MusicSettings = { ...DEFAULT_MUSIC_SETTINGS };
  private readonly pluckCache = new PluckCache();
  /** AudioContext time the beat grid counts from (the moment the run started). */
  private gridOrigin = 0;
  /** Grid slot already holding a bounce sound; later hits in the same slot are dropped. */
  private lastSlotTime = -1;
  // --- video-beats --- the beat lock on a video's beats or hand-placed markers: the grid (simulation seconds) and the
  // simulation clock the hits are placed on (null = the BPM grid anchored at the run's start, as before)
  private beatSourceClock: BeatClockConfig | null = null;
  private beatSourceSimTime: (() => number) | null = null;
  // --- review fix (audio) --- the synth voices and the hit-sample voices a wall hit started at the current scheduling time
  // (same-time identical voices add up to √n × one, and one time starts at most MAX_CHORD_VOICES / MAX_SAMPLE_VOICES)
  private readonly synthStack = new SameTimeVoices(MAX_CHORD_VOICES);
  private readonly sampleStack = new SameTimeVoices(MAX_SAMPLE_VOICES);

  async start() {
    if (this.isPlaying) return;
    this.initAudioGraph();
    if (this.audioContext && this.audioContext.state === "suspended") await this.audioContext.resume();
    this.isPlaying = true;
    this.resetBeatGrid();
  }

  /** Instruments (wall tones / melody), scale and beat lock; applied to every sound scheduled from now on. */
  setMusicSettings(music: MusicSettings) {
    this.music = { ...music };
    this.lastSlotTime = -1;
  }

  getMusicSettings(): MusicSettings {
    return { ...this.music };
  }

  // --- video-beats ---
  /**
   * The beat lock follows `clock` (a media or manual beat grid; beatSource.ts) instead of the BPM: a sound is delayed to
   * the next point of that grid – subdivided by the grid setting (1/4 = the beats, 1/8 halves, 1/16 quarters) – measured
   * on the simulation clock `simTime` (seconds), so it lands where the music bed's beat is. Null restores the BPM grid.
   */
  setBeatSourceClock(clock: BeatClockConfig | null, simTime: (() => number) | null) {
    this.beatSourceClock = clock;
    this.beatSourceSimTime = clock ? simTime : null;
    this.lastSlotTime = -1;
  }
  // --- end video-beats ---

  /** Re-anchors the beat grid at "now" (call when a run starts or restarts). */
  resetBeatGrid() {
    this.gridOrigin = this.audioContext?.currentTime ?? 0;
    this.lastSlotTime = -1;
  }

  /**
   * When the beat lock is on, the AudioContext time of the next grid point (at most one grid
   * step away); otherwise `now`. The grid maths itself is the pure `nextGridTime()`.
   */
  private scheduleTime(now: number): number {
    if (!this.music.quantizeToBeat) return now;
    // --- video-beats --- on a media / manual grid: the delay to its next point on the simulation clock
    if (this.beatSourceClock && this.beatSourceSimTime) {
      const sim = this.beatSourceSimTime();
      const next = nextGridPointSec(this.beatSourceClock, sim - 0.001, this.music.quantizeGrid === "1/4" ? 1 : this.music.quantizeGrid === "1/8" ? 2 : 4);
      if (Number.isFinite(next)) return now + Math.max(0, next - sim);
    }
    return nextGridTime(now, this.music.bpm, this.music.quantizeGrid, this.gridOrigin);
  }

  private snap(frequency: number): number {
    return quantizeFrequency(frequency, this.music.scale, this.music.rootNote);
  }

  private initAudioGraph() {
    if (this.isInitialized) return;
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioContext = this.audioContext || new Ctor();
      if (!this.masterGain) {
        // --- review fix (audio) --- the master gain feeds the speakers and the recording through the limiter (masterBus.ts)
        this.mediaStreamDestination = this.mediaStreamDestination || this.audioContext.createMediaStreamDestination();
        this.masterGain = createMasterBus(this.audioContext, [this.audioContext.destination, this.mediaStreamDestination], this.volume);
      }
      // The music bed shares the master gain too, so it is heard and recorded like every other sound.
      this.musicBed.attach(this.audioContext, this.masterGain);
      // A near-silent oscillator keeps the recorded audio track alive between hits.
      if (!this.silentOsc && this.mediaStreamDestination) {
        this.silentOsc = this.audioContext.createOscillator();
        this.silentOsc.frequency.value = 1;
        const g = this.audioContext.createGain();
        g.gain.value = 0.001;
        this.silentOsc.connect(g);
        g.connect(this.mediaStreamDestination);
        this.silentOsc.start();
      }
      if (!this.analyser) {
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.8;
        this.analyser.connect(this.masterGain);
      }
      if (!this.sampler) {
        // Hit samples share the master gain, so they reach the speakers and the recording.
        this.sampler = new HitSampler(this.audioContext, this.masterGain);
        this.sampler.setVolume(this.hitSampleVolume);
        this.sampler.setStatusListener(this.hitSampleStatusListener);
      }
      if (!this.flMixer) this.flMixer = this.createFlMixer(this.audioContext, this.masterGain); // --- fl-overhaul --- (Stage 4)
      this.isInitialized = true;
      this.ensureHitSampleLoaded();
    } catch (err) {
      console.error("Failed to create audio context:", err);
    }
  }

  /* ------------------------------------------------------------ hit samples */

  /** "tones" (synth / melody) or "sample" (the clip set with setHitSample). */
  setHitSoundMode(mode: HitSoundMode) {
    this.hitSoundMode = mode;
    if (mode === "sample") this.ensureHitSampleLoaded();
  }

  /** Asset path or blob: URL of the clip to play on every wall hit (null clears it). */
  setHitSample(url: string | null) {
    if (this.hitSampleUrl === url) return;
    this.hitSampleUrl = url;
    if (!url) {
      void this.sampler?.load(null);
      return;
    }
    if (this.hitSoundMode === "sample") this.ensureHitSampleLoaded();
  }

  setHitSamplePitchByWall(enabled: boolean) {
    this.hitSamplePitchByWall = enabled;
  }

  setHitSampleVolume(volume: number) {
    this.hitSampleVolume = Math.max(0, Number.isFinite(volume) ? volume : 1); // --- uncap-all --- past 1 amplifies the clip (it may clip)
    this.sampler?.setVolume(this.hitSampleVolume);
  }

  /**
   * Decodes the selected clip once sample mode is on. Creates the audio graph if needed
   * (initAudioGraph calls back here once the sampler exists); the sampler itself dedupes
   * repeated loads of the same URL.
   */
  private ensureHitSampleLoaded() {
    if (this.hitSoundMode !== "sample" || !this.hitSampleUrl) return;
    if (!this.isInitialized) {
      this.initAudioGraph();
      return;
    }
    const sampler = this.sampler;
    if (!sampler || sampler.getLoadedUrl() === this.hitSampleUrl) return;
    void sampler.load(this.hitSampleUrl);
  }

  isHitSampleReady(): boolean {
    return !!this.sampler?.isReady();
  }

  /** "idle" | "loading" | "ready" | "error" for the selected clip; an "error" means the tones are playing instead. */
  getHitSampleStatus(): HitSampleStatus {
    return this.sampler?.getStatus() ?? "idle";
  }

  /** Reports every change of `getHitSampleStatus()` (also across audio-graph rebuilds), so the panel can show it. */
  setHitSampleStatusListener(listener: ((status: HitSampleStatus) => void) | null) {
    this.hitSampleStatusListener = listener;
    this.sampler?.setStatusListener(listener);
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) this.masterGain.gain.value = this.volume;
  }

  getAudioStream(): MediaStream | null {
    return this.mediaStreamDestination?.stream || null;
  }

  setCustomNotes(notes: number[]) {
    this.customNotes = notes;
    this.customNoteIndex = 0;
    this.lastCustomNoteTime = 0;
  }
  clearCustomNotes() {
    this.setCustomNotes([]);
  }
  hasCustomNotes() {
    return this.customNotes.length > 0;
  }
  resetCustomNoteIndex() {
    this.customNoteIndex = 0;
    this.lastCustomNoteTime = 0;
  }
  getCustomNoteCount() {
    return this.customNotes.length;
  }
  /**
   * --- ring-voices --- (review fix B2) True when the visitor brought a sound of their own: a song for the slicer, a melody, the
   * hit sample, a wall-break clip. A ring mode's own voices then give way to the plain bounce and break (loopEvents.ts
   * `ringVoiceEvent()`), so what the visitor chose is what plays, as in Classic.
   */
  hasOwnSound(): boolean {
    return this.slicer.isActive() || this.customNotes.length > 0 || (this.hitSoundMode === "sample" && !!this.hitSampleUrl) || this.ownWallBreak();
  }
  /** --- glass-real --- (E4 review) A wall-break clip the visitor chose: the mode's own default (Glass Smash's glass) is none. */
  private ownWallBreak(): boolean {
    return !!this.wallBreakSoundUrl && !this.wallBreakIsModeDefault;
  }
  /**
   * --- glass-real --- (E4 review) True when the visitor's own sound is a melody alone (no song to slice, hit sample or wall-break
   * clip): a mode's texture extras (`SoundEvent.ringTexture`, Glass Smash's crack) keep sounding under it, unpitched.
   */
  ownSoundIsMelody(): boolean {
    return this.customNotes.length > 0 && !this.slicer.isActive() && !(this.hitSoundMode === "sample" && !!this.hitSampleUrl) && !this.ownWallBreak();
  }
  /** --- beat-machine --- The loaded melody's pitches (Hz), in order (the Beat Machines' "melody" source plans from them). */
  getCustomNotes(): readonly number[] {
    return this.customNotes;
  }

  /* ------------------------------------------------------------ song slicer & music bed */

  getSlicer() {
    return this.slicer;
  }

  /** The background music bed (transport and options are driven by the Simulator). */
  getMusicBed() {
    return this.musicBed;
  }

  /** Decodes an uploaded audio file (MP3, OGG, WAV, M4A…) with the browser's audio decoder. */
  async decodeAudio(data: ArrayBuffer): Promise<AudioBuffer> {
    this.initAudioGraph();
    if (!this.audioContext) throw new Error("Web Audio is not available");
    return this.audioContext.decodeAudioData(data);
  }

  /** Song position of the slicer as a 0–1 fraction, or null while the slicer is not in use. */
  getSliceProgress(): number | null {
    if (!this.slicer.isActive()) return null;
    return this.slicer.getProgress(this.audioContext?.currentTime ?? 0);
  }

  /**
   * A wall (or obstacle) bounce. `frequency` is an optional pitch in Hz chosen by the mode (Ball Drop maps
   * it from the ball's size); without it the wall index picks the classic descending tone. Either way the
   * pitch is snapped to the current scale, a hit sample is transposed to it and a loaded melody still plays
   * its next note instead. An `accent` (a DVD logo hitting a corner) plays louder and longer – voice, melody
   * note or sample alike. A `chord` (Pendulum Wave bobs in line) plays all its pitches at once as one sound:
   * one beat-grid slot, one duck, the level shared out with `chordGain()`; a melody still plays one note, and so
   * does a hit sample that is not pitched by wall (the copies would all sound the same).
   * `level` (0–1, default 1) scales the loudness of this one hit – voice, melody note or sample (the Collision
   * Playground's soft collision notes, softer still for gentle impacts; see `hitLevel()`).
   * `melody` false (--- jdm-rhythm-runner --- `SoundEvent.melody`): a hit that accompanies the tune instead of being a
   * note of it – a paddle's wall or ceiling bounce, a miss, a runner's crash. It skips the song slicer and the melody (it
   * plays its own pitch or chord with the bounce instrument, or the hit sample), waits out no melody cooldown and never
   * takes a beat-lock slot (it is still dropped from a slot the tune already holds), so it never uses up or silences a
   * note of the song.
   */
  playWallHit(wallIndex = 0, frequency?: number, accent = false, chord?: readonly number[], level = 1, melody = true) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleHit(wallIndex, frequency, accent, chord, level, melody));
      return;
    }
    this.scheduleHit(wallIndex, frequency, accent, chord, level, melody);
  }

  private scheduleHit(wallIndex: number, pitch?: number, accent = false, chord?: readonly number[], level = 1, melody = true) {
    // --- jdm-collisions --- a per-hit loudness (soft collision notes); 1 leaves every other hit as it was.
    const softness = hitLevel(level);
    if (!this.audioContext || !this.masterGain) return;
    const now = this.audioContext.currentTime;
    // 1. The song slicer takes over the bounce sound while it has a song to play (not for an accompaniment hit).
    if (melody && this.slicer.trigger(this.audioContext, this.masterGain)) {
      this.musicBed.duck(now);
      return;
    }
    // 2. Sample mode: the clip, pitched per wall and placed on the beat grid like every other sound.
    if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") {
      const time = this.scheduleTime(now);
      if (this.music.quantizeToBeat && Math.abs(time - this.lastSlotTime) < 1e-6) return;
      if (melody) this.lastSlotTime = time; // an accompaniment hit leaves its slot to the tune
      // Without "pitch by wall" every copy of a chord would play at the same rate, and n identical copies only add up
      // √n times louder (and take every voice): the clip then plays once for the whole chord.
      const pitches = this.hitSamplePitchByWall ? hitPitches(wallIndex, pitch, chord, MAX_SAMPLE_VOICES) : [pitch];
      const level = (accent ? ACCENT_GAIN : 1) * chordGain(pitches.length);
      for (const f of pitches) {
        const rate = hitSamplePlaybackRate(wallIndex, this.hitSamplePitchByWall, pitches.length > 1 || pitch !== undefined ? f : undefined);
        const stack = this.sampleStack.add(time, "sample", rate); // --- review fix (audio) --- same-time copies add up to √n
        if (stack > 0) this.sampler!.play(rate, time, level * softness * stack);
      }
      this.musicBed.duck(time);
      return;
    }
    // 3. A synthesised voice: the next melody note or the wall tone, snapped to the scale.
    try {
      let notes: number[];
      let duration: number;
      let gain: number;
      const melodyNote = melody && this.customNotes.length > 0;
      if (melodyNote) {
        if (now - this.lastCustomNoteTime < this.NOTE_COOLDOWN) return;
        notes = [this.customNotes[this.customNoteIndex % this.customNotes.length]];
        duration = 0.25;
        gain = 0.35;
      } else {
        notes = hitPitches(wallIndex, pitch, chord);
        duration = 0.15;
        gain = 0.25 * chordGain(notes.length);
      }
      if (accent) {
        gain = Math.min(0.6, gain * ACCENT_GAIN);
        duration *= ACCENT_LENGTH;
      }
      if (softness !== 1) gain *= softness;
      const time = this.scheduleTime(now);
      // Beat lock: one bounce sound per grid slot, so the export sits cleanly on the beat (an accompaniment hit only
      // fills a free slot, it never takes one from the tune).
      if (this.music.quantizeToBeat && Math.abs(time - this.lastSlotTime) < 1e-6) return;
      if (melody) this.lastSlotTime = time;
      if (melodyNote) {
        this.lastCustomNoteTime = now;
        this.customNoteIndex++;
      }
      // Melody notes keep their own voice (sine by default), so a song sounds as it always did.
      const instrument = melodyNote ? this.music.melodyInstrument : this.music.instrument;
      for (const frequency of notes) {
        const snapped = this.snap(frequency);
        // --- review fix (audio) --- hits of one frame on one wall start in phase: n of them add up to √n × one, not n ×
        const stack = this.synthStack.add(time, instrument, snapped);
        if (stack > 0) playVoice(this.audioContext, this.masterGain, instrument, { frequency: snapped, time, duration, gain: gain * stack }, this.pluckCache);
      }
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing wall hit sound:", err);
    }
  }

  playGapPass() {
    if (this.useWallBreakClip()) {
      this.playWallBreakBuffer();
      return;
    }
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleGapPass());
      return;
    }
    this.scheduleGapPass();
  }

  private scheduleGapPass() {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const start = this.scheduleTime(this.audioContext.currentTime);
      GAP_ARPEGGIO.forEach((freq, i) => {
        const osc = this.audioContext!.createOscillator();
        const g = this.audioContext!.createGain();
        osc.type = "sine";
        osc.frequency.value = this.snap(freq);
        osc.connect(g);
        g.connect(this.masterGain!);
        const t = start + 0.06 * i;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.25, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
        osc.start(t);
        osc.stop(t + 0.25);
      });
      this.musicBed.duck(start);
    } catch (err) {
      console.error("Error playing gap pass sound:", err);
    }
  }

  /** Ball interaction sounds: a low tone when two balls merge, a high one when a ball splits (see interactionTones.ts). */
  playInteraction(kind: InteractionKind) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleInteraction(kind));
      return;
    }
    this.scheduleInteraction(kind);
  }

  private scheduleInteraction(kind: InteractionKind) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      // On the beat grid and snapped to the scale like every other sound, and it ducks the music bed too.
      const time = this.scheduleTime(this.audioContext.currentTime);
      scheduleInteractionTone(this.audioContext, this.masterGain, INTERACTION_TONES[kind], time, (f) => this.snap(f));
      this.musicBed.duck(time);
    } catch (err) {
      console.error(`Error playing ${kind} sound:`, err);
    }
  }

  // --- gerald-faces ---
  /** Cat face: a meow-like chirp for an ouch, a breaking wall or an escape (see characterVoice.ts). */
  playCharacterChirp(kind: ChirpKind) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleCharacterChirp(kind));
      return;
    }
    this.scheduleCharacterChirp(kind);
  }

  private scheduleCharacterChirp(kind: ChirpKind) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      // On the beat grid and snapped to the scale like every other sound, and it ducks the music bed too.
      const time = this.scheduleTime(this.audioContext.currentTime);
      scheduleChirp(this.audioContext, this.masterGain, CHIRPS[kind], time, (f) => this.snap(f));
      this.musicBed.duck(time);
    } catch (err) {
      console.error(`Error playing the ${kind} chirp:`, err);
    }
  }
  // --- end gerald-faces ---

  // --- gerald-multipliers ---
  /**
   * A stat multiplier stacked (a pickup orb, a gate): a rising arpeggio that climbs with the new `total`
   * (multiplierTones.ts). It goes the way a bounce goes – the next slice while the song slicer plays, the hit sample
   * transposed to every note in sample mode, otherwise the bounce instrument (a loaded melody roots it on its next note
   * with the melody voice) – snapped to the scale, its first note on the beat grid (one slot), ducking the music bed.
   * `melody` false (--- jdm-rhythm-runner --- `SoundEvent.melody`, Paddle Keep-Up's streak chime): the arpeggio
   * accompanies the tune – no slice, no melody root, the bounce instrument, no beat-lock slot of its own – like an
   * accompaniment hit (`playWallHit()`), so it never uses up a note of the song.
   */
  playMultiplier(total: number, melody = true) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleMultiplier(total, melody));
      return;
    }
    this.scheduleMultiplier(total, melody);
  }

  private scheduleMultiplier(total: number, melody = true) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const now = this.audioContext.currentTime;
      if (melody && this.slicer.trigger(this.audioContext, this.masterGain)) {
        this.musicBed.duck(now);
        return;
      }
      const time = this.scheduleTime(now);
      if (this.music.quantizeToBeat && Math.abs(time - this.lastSlotTime) < 1e-6) return;
      if (melody) this.lastSlotTime = time;
      const melodyNote = melody && this.customNotes.length > 0;
      const root = melodyNote ? this.customNotes[this.customNoteIndex % this.customNotes.length] : undefined;
      if (melodyNote) {
        this.customNoteIndex++;
        this.lastCustomNoteTime = now;
      }
      const notes = arpeggioNotes(total, root);
      if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") {
        for (const note of notes) this.sampler!.play(hitSamplePlaybackRate(0, true, this.snap(note.frequency)), time + note.offset, note.gain / 0.25);
      } else {
        scheduleArpeggio(this.audioContext, this.masterGain, melodyNote ? this.music.melodyInstrument : this.music.instrument, notes, time, (f) => this.snap(f), this.pluckCache);
      }
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the multiplier arpeggio:", err);
    }
  }
  // --- end gerald-multipliers ---

  // --- obstacle-editor ---
  /**
   * A bumper of the obstacle editor kicked a ball: the pinball ding (bumperTone.ts) at `frequency`, snapped to the
   * scale, on the beat grid when the beat lock is on (sharing the one-sound-per-slot rule of the bounces) and ducking
   * the music bed. It is an effect like the gap-pass arpeggio, so it plays whatever the hit sound mode is.
   */
  playBumper(frequency = DEFAULT_BUMPER_FREQUENCY) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleBumper(frequency));
      return;
    }
    this.scheduleBumper(frequency);
  }

  private scheduleBumper(frequency: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      if (this.music.quantizeToBeat && Math.abs(time - this.lastSlotTime) < 1e-6) return;
      this.lastSlotTime = time;
      scheduleBumperTone(this.audioContext, this.masterGain, frequency, time, (f) => this.snap(f));
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the bumper sound:", err);
    }
  }
  // --- end obstacle-editor ---

  // --- odd-string-battle ---
  private readonly noiseCache = new NoiseCache();

  /**
   * A String Battle effect (stringBattleTones.ts): a cut thread's pluck at `frequency` – a Karplus–Strong string, or the
   * hit sample transposed to it in sample mode – or a ball's shatter – the chosen wall-break clip when there is one, else
   * a glassy noise burst. Snapped to the scale, on the beat grid when the beat lock is on, ducking the music bed – an
   * effect like the gap arpeggio and the bumper ding, so it never steals a bounce's slot.
   */
  playStringBattle(kind: "pluck" | "shatter", frequency?: number) {
    if (kind === "shatter" && this.useWallBreakClip()) {
      this.playWallBreakBuffer();
      return;
    }
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleStringBattle(kind, frequency));
      return;
    }
    this.scheduleStringBattle(kind, frequency);
  }

  private scheduleStringBattle(kind: "pluck" | "shatter", frequency?: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      if (kind === "pluck") {
        const pitch = frequency !== undefined && frequency > 0 ? frequency : 440;
        if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") this.sampler!.play(hitSamplePlaybackRate(0, true, this.snap(pitch)), time, 0.9);
        else scheduleStringPluck(this.audioContext, this.masterGain, pitch, time, (f) => this.snap(f), this.pluckCache);
      } else scheduleShatterBurst(this.audioContext, this.masterGain, time, this.noiseCache.get(this.audioContext));
      this.musicBed.duck(time);
    } catch (err) {
      console.error(`Error playing the string battle ${kind}:`, err);
    }
  }
  // --- end odd-string-battle ---

  // --- jdm-race ---
  /**
   * A tune of the Square Racing Grand Prix (raceTones.ts): the rising chime of a pass or the winner's fanfare, rooted on
   * `root` (Hz) when given. It goes the way a bounce goes – the next slice while the song slicer plays, the hit sample
   * transposed to every note in sample mode, otherwise the bounce instrument (a loaded melody roots it on its next note
   * with the melody voice) – snapped to the scale, its first note on the beat grid (one slot), ducking the music bed.
   */
  playRaceArpeggio(kind: RaceArpeggioKind, root?: number) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleRaceArpeggio(kind, root));
      return;
    }
    this.scheduleRaceArpeggio(kind, root);
  }

  private scheduleRaceArpeggio(kind: RaceArpeggioKind, root?: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const now = this.audioContext.currentTime;
      if (this.slicer.trigger(this.audioContext, this.masterGain)) {
        this.musicBed.duck(now);
        return;
      }
      const time = this.scheduleTime(now);
      if (this.music.quantizeToBeat && Math.abs(time - this.lastSlotTime) < 1e-6) return;
      this.lastSlotTime = time;
      const melody = this.customNotes.length > 0;
      let base = root;
      if (melody) {
        base = this.customNotes[this.customNoteIndex % this.customNotes.length];
        this.customNoteIndex++;
        this.lastCustomNoteTime = now;
      }
      const notes = raceArpeggioNotes(kind, base);
      if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") {
        for (const note of notes) this.sampler!.play(hitSamplePlaybackRate(0, true, this.snap(note.frequency)), time + note.offset, note.gain / 0.25);
      } else {
        scheduleRaceNotes(this.audioContext, this.masterGain, melody ? this.music.melodyInstrument : this.music.instrument, notes, time, (f) => this.snap(f), this.pluckCache);
      }
      this.musicBed.duck(time);
    } catch (err) {
      console.error(`Error playing the race ${kind}:`, err);
    }
  }
  // --- end jdm-race ---

  // --- gerald-vortex ---
  /**
   * A ball swallowed by the Sound Vortex: the "pew" (pewTone.ts) – a fast downward sweep from `frequency`, snapped to the
   * scale, in the waveform of the bounce instrument, on the beat grid when the beat lock is on, ducking the music bed. It
   * is an effect like the gap arpeggio (it never takes a bounce's beat-grid slot); a chosen wall-break clip plays instead.
   */
  playPew(frequency = DEFAULT_PEW_FREQUENCY) {
    if (this.useWallBreakClip()) {
      this.playWallBreakBuffer();
      return;
    }
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.schedulePew(frequency));
      return;
    }
    this.schedulePew(frequency);
  }

  private schedulePew(frequency: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      schedulePewTone(this.audioContext, this.masterGain, frequency, time, (f) => this.snap(f), pewWaveform(this.music.instrument));
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the pew:", err);
    }
  }
  // --- end gerald-vortex ---

  // --- gerald-journey ---
  /**
   * A Journey stage transition: the swoosh (swooshTone.ts) – band-passed noise sweeping up with a quiet sine glide under
   * it. An effect, not a note (never snapped, never a melody note, a hit sample or a song slice, never a bounce's beat-grid
   * slot): on the beat grid when the beat lock is on, ducking the music bed.
   */
  playSwoosh() {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleSwoosh());
      return;
    }
    this.scheduleSwoosh();
  }

  private scheduleSwoosh() {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      scheduleSwooshTone(this.audioContext, this.masterGain, time, this.noiseCache.get(this.audioContext));
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the swoosh:", err);
    }
  }
  // --- end gerald-journey ---
  // --- gerald-bullseye ---
  /**
   * A Bullseye landing: the thud (thudTone.ts) at `frequency` – the ring's pitch –, `level` loud (0–1), snapped to the
   * scale, on the beat grid when the beat lock is on (it never takes a bounce's slot), ducking the music bed; in sample
   * mode the hit sample plays instead, two octaves above the thud's pitch.
   */
  playThud(frequency = DEFAULT_THUD_FREQUENCY, level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleThud(frequency, level));
      return;
    }
    this.scheduleThud(frequency, level);
  }

  private scheduleThud(frequency: number, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      // The sample plays two octaves above the thud (a bass pitch would stretch the clip six times over).
      if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") this.sampler!.play(hitSamplePlaybackRate(0, true, 4 * this.snap(frequency)), time, thudLevel(level));
      else scheduleThudTone(this.audioContext, this.masterGain, frequency, time, (f) => this.snap(f), level);
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the thud:", err);
    }
  }
  // --- end gerald-bullseye ---
  // --- power-layers-crack ---
  /**
   * One Power Layers layer gives way under the ball (powerLayerTones.ts): a glassy crack at `frequency`, `level` loud. An effect
   * that accompanies the level notes (never a melody note or a song slice); a hit sample plays it when the hit sound is one.
   */
  playPowerLayerCrack(frequency?: number, level = 1, unpitched = false /* --- glass-real --- (E4 review) the snap alone */) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.schedulePowerLayerCrack(frequency, level, unpitched));
      return;
    }
    this.schedulePowerLayerCrack(frequency, level, unpitched);
  }

  private schedulePowerLayerCrack(frequency: number | undefined, level: number, unpitched = false) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const time = this.scheduleTime(ctx.currentTime);
      const pitch = this.snap(crackFrequency(frequency));
      if (unpitched) scheduleCrack(ctx, this.masterGain, time, pitch, this.noiseCache.get(ctx), level, CRACK_SNAP_TONE); // --- glass-real --- (E4 review)
      else if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") this.sampler!.play(hitSamplePlaybackRate(0, true, pitch), time, 0.6 * crackLevel(level));
      else scheduleCrack(ctx, this.masterGain, time, pitch, this.noiseCache.get(ctx), level);
    } catch (err) {
      console.error("Error playing the layer crack:", err);
    }
  }
  // --- end power-layers-crack ---
  // --- unlimited ---
  /**
   * A ball ate the arena (No limits): the gulp (gulpTone.ts) – a diving swallow, a chomp and a blip. An effect, not a note
   * (never snapped, never a melody note, a hit sample or a song slice): on the beat grid when the beat lock is on, ducking
   * the music bed.
   */
  playArenaEaten() {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleArenaEaten());
      return;
    }
    this.scheduleArenaEaten();
  }

  private scheduleArenaEaten() {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      scheduleGulpTone(this.audioContext, this.masterGain, time, this.noiseCache.get(this.audioContext));
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the gulp:", err);
    }
  }
  // --- end unlimited ---

  // --- beat-drop ---
  private readonly bdVoices: BeatDropVoices = { kick: 0, snare: 0, hat: 0, accent: 0 };

  /**
   * A Beat Drop drum hit (beatDropTones.ts): the event's drum – the kick (louder on the downbeat, `accent`), the snare or the
   * off-beat hat – and the accent of the pad the ball landed on (`pad`) at `frequency`, snapped to the scale. It accompanies
   * the tune: it never uses up a melody note or a slicer slice and takes no beat-lock slot (the landing's note, when the mode
   * plays one, is an ordinary hit). With a music bed loaded the bed leads – only the downbeat's kick and the accents play
   * (`beatDropVoices()`). On the beat grid when the beat lock is on; the kick and the accent duck the music bed.
   */
  playBeatDrop(drum: string | undefined, pad: BeatDropPadKind | undefined, frequency?: number, accent = false, level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleBeatDrop(drum, pad, frequency, accent, level));
      return;
    }
    this.scheduleBeatDrop(drum, pad, frequency, accent, level);
  }

  private scheduleBeatDrop(drum: string | undefined, pad: BeatDropPadKind | undefined, frequency: number | undefined, accent: boolean, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const out = this.masterGain;
      const time = this.scheduleTime(ctx.currentTime);
      const v = beatDropVoices(drum, !!pad, this.musicBed.hasTrack(), accent, this.bdVoices);
      const l = hitLevel(level);
      const noise = this.noiseCache.get(ctx);
      if (v.kick > 0) scheduleKick(ctx, out, time, v.kick * l);
      if (v.snare > 0) scheduleSnare(ctx, out, time, noise, v.snare * l);
      if (v.hat > 0) scheduleHat(ctx, out, time, noise, v.hat * l);
      if (v.accent > 0 && pad) schedulePadAccent(ctx, out, pad, this.snap(frequency !== undefined && frequency > 0 ? frequency : DEFAULT_ACCENT_FREQUENCY), time, noise, v.accent * l);
      if (v.kick > 0 || v.accent > 0) this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the beat drop hit:", err);
    }
  }
  // --- end beat-drop ---

  // --- gerald-conveyor ---
  /**
   * The Conveyor Belt's machinery (conveyorTones.ts): "hum" – the belt's motor while it carries a ball, `seconds` long, at
   * `frequency` – or "click" – a ball dropping off the belt (or a respawn dropping in). Machinery, not notes: never snapped,
   * never a melody note, a hit sample or a song slice, never a bounce's beat-grid slot; on the beat grid when the beat lock is
   * on; the click ducks the music bed (the hum sits under it).
   */
  playConveyor(kind: "hum" | "click", seconds?: number, frequency?: number, level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleConveyor(kind, seconds, frequency, level));
      return;
    }
    this.scheduleConveyor(kind, seconds, frequency, level);
  }

  private scheduleConveyor(kind: "hum" | "click", seconds: number | undefined, frequency: number | undefined, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const time = this.scheduleTime(ctx.currentTime);
      if (kind === "hum") scheduleConveyorHum(ctx, this.masterGain, frequency !== undefined && frequency > 0 ? frequency : DEFAULT_HUM_FREQUENCY, time, seconds ?? 1, hitLevel(level));
      else {
        scheduleConveyorClick(ctx, this.masterGain, time, this.noiseCache.get(ctx), hitLevel(level));
        this.musicBed.duck(time);
      }
    } catch (err) {
      console.error("Error playing the conveyor:", err);
    }
  }
  // --- end gerald-conveyor ---

  // --- gerald-exit-splat ---
  /** Splats played so far: each reads the noise from a little further on, so consecutive splats differ. */
  private splatCount = 0;

  /**
   * A splat of the splat barrier landed (splatTone.ts): a short wet noise burst with a low "blop", `level` loud (0–1). An
   * effect, not a note (never snapped, never a melody note or a song slice): on the beat grid when the beat lock is on,
   * without taking a bounce's slot, ducking the music bed; in sample mode the hit sample plays instead, an octave down and
   * softer – the wet version of the bounce.
   */
  playSplat(level = 0.6) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleSplat(level));
      return;
    }
    this.scheduleSplat(level);
  }

  private scheduleSplat(level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const time = this.scheduleTime(this.audioContext.currentTime);
      if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") this.sampler!.play(SPLAT_SAMPLE_RATE, time, SPLAT_SAMPLE_GAIN * splatLevel(level));
      else scheduleSplatTone(this.audioContext, this.masterGain, time, this.noiseCache.get(this.audioContext), level, 0.0173 * this.splatCount++);
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the splat:", err);
    }
  }
  // --- end gerald-exit-splat ---

  // --- orb-grid ---
  /**
   * A Bouncing Orbs voice in one of its own sounds (orbTones.ts): "sleep" – a soft, low-passed pillow of a tone with a long
   * release – or "metal" – a bright inharmonic clink; `frequency` (or the `chord`, one row's landing) already a degree of the
   * scale, snapped once more to the Sound section's scale. An accompaniment, not a note of the tune: never a melody note or a
   * song slice and never a bounce's beat-lock slot; on the beat grid when the beat lock is on; in sample mode the hit sample
   * plays at the voice's pitch instead (softer for sleep); the clink ducks the music bed (the sleep tone sits under it).
   */
  playOrb(kind: "sleep" | "metal" | "click" /* --- orb-rhythm --- */, frequency?: number, chord?: readonly number[], level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleOrb(kind, frequency, chord, level));
      return;
    }
    this.scheduleOrb(kind, frequency, chord, level);
  }

  private scheduleOrb(kind: "sleep" | "metal" | "click", frequency: number | undefined, chord: readonly number[] | undefined, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      // --- orb-rhythm --- the metronome's click is the beat itself: now (never moved onto the beat lock's grid), never a sample,
      // never snapped, no ducking
      if (kind === "click") {
        scheduleOrbClick(ctx, this.masterGain, ctx.currentTime, frequency !== undefined && frequency > 0 ? frequency : CLICK_HZ, hitLevel(level));
        return;
      }
      // --- end orb-rhythm ---
      const time = this.scheduleTime(ctx.currentTime);
      const pitches = (chord && chord.length > 0 ? chord : frequency !== undefined && frequency > 0 ? [frequency] : [wallHitFrequency(0)]).map((f) => this.snap(f));
      const l = hitLevel(level);
      if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") {
        // One copy of the clip at the voice's lowest pitch (copies of one clip only add up √n louder).
        this.sampler!.play(hitSamplePlaybackRate(0, this.hitSamplePitchByWall, pitches[0]), time, ORB_SAMPLE_GAIN[kind] * l);
      } else if (kind === "sleep") scheduleOrbSleep(ctx, this.masterGain, pitches, time, l);
      else scheduleOrbClink(ctx, this.masterGain, pitches, time, l);
      if (kind === "metal") this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the orbs:", err);
    }
  }
  // --- end orb-grid ---

  // --- fight-league ---
  /** Fight League sounds played so far: each reads the noise from a little further on, so consecutive hits differ. */
  private fightCount = 0;

  /**
   * A Fight League sound (fightTones.ts): a weapon hit of its kind at the hitting fighter's pitch (snapped to the scale), an
   * ability's swell or a KO. An effect, not a note (never a melody note, a hit sample or a song slice): on the beat grid when
   * the beat lock is on; the hits duck the music bed.
   */
  playFight(kind: FightSoundKind, frequency?: number, level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleFight(kind, frequency, level));
      return;
    }
    this.scheduleFight(kind, frequency, level);
  }

  private scheduleFight(kind: FightSoundKind, frequency: number | undefined, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const time = this.scheduleTime(ctx.currentTime);
      scheduleFightSound(ctx, this.masterGain, kind, frequency ?? 440, time, this.noiseCache.get(ctx), hitLevel(level), (f) => this.snap(f), 0.0173 * this.fightCount++);
      if (fightDucks(kind)) this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing the fight sound:", err);
    }
  }
  // --- end fight-league ---

  // --- fl-overhaul --- (Stage 4)
  /** Fight League's mixer (created with the audio graph, and for the offline twin), its settings and the user's clips. */
  private flMixer: FlMixer | null = null;
  private flSettings: FlSoundSettings = { ...DEFAULT_FL_SOUND_SETTINGS };
  private flClipRecords: readonly FlClipRecord[] = [];
  private flClips: FlClipLookup = NO_FL_CLIPS;
  /** The clips decoded for a context (a WAV's samples copied into an AudioBuffer of that context). */
  private flClipBuffers = new WeakMap<object, Map<string, { buffer: AudioBuffer; peak: number }>>();

  /** The sound set (signature | kinds | legacy), the announcer and the custom clips switch (presentational settings). */
  setFightSoundSettings(settings: Partial<FlSoundSettings>) {
    const set = settings.set && FL_SOUND_SETS.includes(settings.set) ? settings.set : this.flSettings.set;
    this.flSettings = { set, announcer: settings.announcer ?? this.flSettings.announcer, custom: settings.custom ?? this.flSettings.custom };
  }

  getFightSoundSettings(): FlSoundSettings {
    return { ...this.flSettings };
  }

  /** The user's clips (flClips.ts records; kept on this device only): the cues of their slots play them. */
  setFightClips(records: readonly FlClipRecord[]) {
    this.flClipRecords = records.slice();
    this.flClips = flClipLookup(this.flClipRecords);
    this.flClipBuffers = new WeakMap();
  }

  /** Fight League's mixer (null before the audio graph exists). */
  getFightMixer(): FlMixer | null {
    return this.flMixer;
  }

  /** Every Fight League sound off now (loops, held abilities, voices). */
  stopFightSounds() {
    this.flMixer?.stopEverything();
  }

  /**
   * A Fight League cue (`SoundEvent.flCue`, dispatched by flDispatch.ts `playFightEvent()`): resolved (flSoundResolve.ts) into
   * the fighter's clip, its signature set, its division's tint, its weapon's or ability's row, a match sting or the announcer
   * and mixed (flMixer.ts) – or, with the legacy set (or as the last resort), the old `playFight()` kind. F is the fighter's
   * note folded into C4–B4 and snapped to the scale, R the scale's root in C5–B5. A weapon cue keeps the beat lock (a swing
   * pushed more than 120 ms is dropped); an ability, a sting or a call is never delayed (it waits only for its `flDelay`).
   * `levelScale` scales its level (the other arenas'), `arena` keeps the arenas' loops apart.
   */
  playFightCue(ev: SoundEvent, levelScale = 1, arena = 0) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleFightCue(ev, levelScale, arena));
      return;
    }
    this.scheduleFightCue(ev, levelScale, arena);
  }

  private scheduleFightCue(ev: SoundEvent, levelScale: number, arena: number) {
    const ctx = this.audioContext;
    if (!ctx || !this.masterGain) return;
    try {
      const mixer = this.flMixer ?? (this.flMixer = this.createFlMixer(ctx, this.masterGain));
      const now = ctx.currentTime;
      const at = now + (Number.isFinite(ev.flDelay) ? Math.max(0, ev.flDelay as number) : 0);
      if (ev.flCue === "loopStop") {
        const key = `${arena}:${ev.flLoop ?? -1}`;
        if ((ev.flLoop ?? -1) < 0) mixer.stop(`${arena}:`, at, true);
        else mixer.stop(key, at);
      }
      const res = resolveFlSound(ev, this.flSettings.custom ? this.flClips : NO_FL_CLIPS, this.flSettings);
      if (!res) {
        if (ev.fight) this.scheduleFight(ev.fight, ev.frequency, (ev.level ?? 1) * levelScale);
        return;
      }
      if (res.legacy?.kind) this.scheduleFight(res.legacy.kind, res.legacy.frequency, (res.legacy.level ?? 1) * levelScale);
      if (res.legacy?.chord) this.playWallHit(0, res.legacy.chord[0], true, res.legacy.chord, levelScale, false);
      if (res.voices.length === 0) return;
      let time = at;
      const bus = res.voices[0].bus;
      if ((bus === "swing" || bus === "shoot" || bus === "hit") && this.music.quantizeToBeat && this.flSettings.set !== "struck" /* --- struck --- a sound starts on its blow */) {
        const t = this.scheduleTime(now);
        if (bus === "swing" && t - now > 0.12) return;
        time = Math.max(time, t);
      }
      mixer.play(res, {
        time,
        F: this.flNote(ev.flPitch),
        R: 523.25 * Math.pow(2, (((this.music.rootNote % 12) + 12) % 12) / 12),
        level: (Number.isFinite(ev.flLevel) ? Math.max(0, Math.min(1, ev.flLevel as number)) : 1) * levelScale,
        pan: Number.isFinite(ev.flPan) && ev.flCue !== "announcer" ? Math.max(-1, Math.min(1, ev.flPan as number)) : 0,
        variant: Number.isFinite(ev.flVar) ? (ev.flVar as number) : 0.5,
        slow: Number.isFinite(ev.flSlow) ? (ev.flSlow as number) : 1,
        sustainSec: Number.isFinite(ev.flSec) ? (ev.flSec as number) : undefined,
        stretch: ev.flCue === "telegraph" && Number.isFinite(ev.flSec) && (ev.flSec as number) > 0 ? (ev.flSec as number) / 0.4 : undefined,
        fighter: `${arena}:${ev.flFighter ?? ""}`,
        loopKey: ev.flLoop !== undefined ? `${arena}:${ev.flLoop}` : undefined,
        swish: ev.flCue === "swing",
      });
    } catch (err) {
      console.error("Error playing the fight cue:", err);
    }
  }

  /** The fighter's note folded into C4–B4 and snapped to the scale (E4 without one). */
  private flNote(pitch: number | undefined): number {
    let f = pitch !== undefined && pitch > 0 && Number.isFinite(pitch) ? pitch : 329.63;
    while (f >= 523.25) f /= 2;
    while (f < 261.62) f *= 2;
    return this.snap(f);
  }

  private createFlMixer(ctx: BaseAudioContext, out: AudioNode): FlMixer {
    return new FlMixer(ctx, out, { duckBed: (time) => this.musicBed.duck(time), clip: (key) => this.flClipBuffer(ctx, key) });
  }

  /** Clip `key` as an AudioBuffer of `ctx` (decoded from its WAV once per context), with its peak. */
  private flClipBuffer(ctx: BaseAudioContext, key: string): { buffer: AudioBuffer; peak: number } | null {
    let byKey = this.flClipBuffers.get(ctx);
    if (!byKey) {
      byKey = new Map();
      this.flClipBuffers.set(ctx, byKey);
    }
    const hit = byKey.get(key);
    if (hit) return hit;
    const rec = this.flClipRecords.find((r) => r.key === key);
    const wav = rec ? parseWav16(rec.bytes) : null;
    if (!rec || !wav || wav.channels[0].length === 0) return null;
    const buffer = ctx.createBuffer(wav.channels.length, wav.channels[0].length, wav.sampleRate);
    wav.channels.forEach((d, c) => buffer.copyToChannel(d, c));
    const out = { buffer, peak: rec.peak };
    byKey.set(key, out);
    return out;
  }
  // --- end fl-overhaul ---

  // --- land-claim ---
  /**
   * A Land Claim effect (landClaimTones.ts): "knock" – a block knocked off its column, a short wooden click pitched by the
   * column (the hit sample transposed to it in sample mode) –, "spawn" – a new ball's chime – or "ko" – a column's last block,
   * a low thump (`accent`: the last block of the arena, louder, with a sparkle). The knock and the chime are snapped to the
   * scale; all three go on the beat grid when the beat lock is on without taking a bounce's slot (effects, not melody notes),
   * and the chime and the KO duck the music bed.
   */
  playLandClaim(kind: "knock" | "spawn" | "ko", frequency?: number, level = 1, accent = false) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleLandClaim(kind, frequency, level, accent));
      return;
    }
    this.scheduleLandClaim(kind, frequency, level, accent);
  }

  private scheduleLandClaim(kind: "knock" | "spawn" | "ko", frequency: number | undefined, level: number, accent: boolean) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const out = this.masterGain;
      const time = this.scheduleTime(ctx.currentTime);
      if (kind === "knock") {
        const pitch = this.snap(lcFrequency(frequency, DEFAULT_KNOCK_FREQUENCY));
        if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") this.sampler!.play(hitSamplePlaybackRate(0, true, pitch), time, 0.8 * lcLevel(level));
        else scheduleKnock(ctx, out, time, pitch, this.noiseCache.get(ctx), level);
      } else if (kind === "spawn") {
        scheduleSpawnChime(ctx, out, time, this.snap(lcFrequency(frequency, 2 * DEFAULT_KNOCK_FREQUENCY)), level);
        this.musicBed.duck(time);
      } else {
        scheduleKo(ctx, out, time, lcFrequency(frequency, DEFAULT_KO_FREQUENCY), this.noiseCache.get(ctx), level, accent);
        this.musicBed.duck(time);
      }
    } catch (err) {
      console.error(`Error playing the land claim ${kind}:`, err);
    }
  }
  // --- end land-claim ---

  // --- string-circle ---
  /**
   * A sound of the String Battle's circle style (lib/audio/stringCircleTones.ts): "twang" – the strings the balls anchored, a
   * plucked twang per team note (`chord`, else `frequency`), each snapped to the scale – or "snap" – strings cut, a bright
   * crack over a ping at `frequency`, `level` loud, which ducks the music bed. On the beat grid like the bounce sounds; in the
   * hit-sample mode the twang plays the sample at its lowest note.
   */
  playStringCircle(kind: "twang" | "snap", frequency?: number, chord?: readonly number[], level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleStringCircle(kind, frequency, chord, level));
      return;
    }
    this.scheduleStringCircle(kind, frequency, chord, level);
  }

  private scheduleStringCircle(kind: "twang" | "snap", frequency: number | undefined, chord: readonly number[] | undefined, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const time = this.scheduleTime(ctx.currentTime);
      if (kind === "twang") {
        const pitches = hitPitches(0, frequency, chord, 3).map((f) => this.snap(f));
        if (resolveHitSoundSource(this.hitSoundMode, !!this.sampler?.isReady()) === "sample") this.sampler!.play(hitSamplePlaybackRate(0, true, pitches[0]), time, 0.6 * scLevel(level));
        else scheduleTwang(ctx, this.masterGain, pitches, time, level, this.pluckCache);
      } else {
        scheduleSnap(ctx, this.masterGain, this.snap(frequency !== undefined && frequency > 0 ? frequency : 880), time, this.noiseCache.get(ctx), level);
        this.musicBed.duck(time);
      }
    } catch (err) {
      console.error(`Error playing the string circle ${kind}:`, err);
    }
  }
  // --- end string-circle ---

  // --- string-battle-alive ---
  /** The final duel's voice budget (6 new notes a tick, 24 at once, a thump and a noise burst a tick) and its drone. */
  private readonly duelBudget = new LoopVoiceBudget();
  private duelDrone: DuelDroneHandle | null = null;

  /**
   * A sound of the String Battle's final duel (stringDuelTones.ts) at the context's current time – the simulation clock in the
   * fast export –, never moved onto the beat lock's grid (the heartbeat keeps the battle's own tempo): "start" – the riser into
   * its tom and the drone on `frequency` –, "beat" – a heartbeat at `bpm` –, "cut" – a swell, the drone re-pitched to `frequency`
   * –, "final" – the long noise tail, the drone let go –, "stop" – the drone let go. `speed` (the duel's speed factor) opens the
   * drone's filter; every event renews its lease. The notes keep the voice budget (6 new a tick, 24 at once, one thump and one
   * noise burst a tick); the effects duck the music bed. An accompaniment: it never uses up a melody note.
   */
  playStringDuel(kind: "start" | "beat" | "cut" | "final" | "stop", frequency?: number, bpm?: number, speed?: number, level = 1) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleStringDuel(kind, frequency, bpm, speed, level));
      return;
    }
    this.scheduleStringDuel(kind, frequency, bpm, speed, level);
  }

  private scheduleStringDuel(kind: "start" | "beat" | "cut" | "final" | "stop", frequency: number | undefined, bpm: number | undefined, speed: number | undefined, level: number) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const out = this.masterGain;
      const time = ctx.currentTime;
      const l = typeof level === "number" && Number.isFinite(level) ? Math.max(0, level) : 1;
      const root = frequency !== undefined && frequency > 0 ? frequency : undefined;
      const s = speed !== undefined && Number.isFinite(speed) ? speed : 1;
      // the drone: a new one for a start (or once the old one has run out), else renewed, re-pitched and opened
      if (this.duelDrone && !(time < this.duelDrone.endsAt)) this.duelDrone = null;
      if (kind === "final" || kind === "stop") {
        this.duelDrone?.release(time);
        this.duelDrone = null;
      } else if (!this.duelDrone) this.duelDrone = startDuelDrone(ctx, out, root ?? 73.42, time, s, l);
      else {
        this.duelDrone.renew(time);
        if (root) this.duelDrone.setRoot(root, time);
        this.duelDrone.setSpeed(s, time);
      }
      switch (kind) {
        case "start":
          if (this.duelBudget.noise(time)) scheduleDuelRiser(ctx, out, time, this.noiseCache.get(ctx), l);
          break;
        case "beat":
          if (this.duelBudget.thump(time)) scheduleHeartbeat(ctx, out, time, bpm ?? 100, l);
          break;
        case "cut": {
          const swellRoot = root ?? 73.42;
          const verdict = this.duelBudget.note(time, swellRoot, time + 0.55);
          if (verdict.action === "start") scheduleDuelSwell(ctx, out, swellRoot, time, l);
          break;
        }
        case "final":
          if (this.duelBudget.noise(time)) scheduleDuelTail(ctx, out, time, this.noiseCache.get(ctx), l);
          break;
      }
      if (kind !== "beat" && kind !== "stop") this.musicBed.duck(time);
    } catch (err) {
      console.error(`Error playing the string duel ${kind}:`, err);
    }
  }

  /** Lets the duel's drone go and forgets its budget (a run restarts). */
  resetStringDuel() {
    this.duelDrone?.release(this.audioContext?.currentTime ?? 0);
    this.duelDrone = null;
    this.duelBudget.reset();
  }
  // --- end string-battle-alive ---

  // --- loop-foundation ---
  /** The loop sounds' voice budget, the notes it can still merge into, the clip slots, the bus the hard cut empties, the bed and drone. */
  private readonly loopBudget = new LoopVoiceBudget();
  private readonly loopVoices: (LoopVoice | null)[] = new Array<LoopVoice | null>(12).fill(null);
  private loopClips = new LoopClipSlots();
  private loopSegment: GainNode | null = null;
  private readonly loopOldSegments: GainNode[] = [];
  private loopBed: GrooveBedHandle | null = null;
  private loopDrone: DroneHandle | null = null;
  private loopDroneEnergy = 1;
  private loopHiss: RollingHissHandle | null = null; // --- funnel-spin ---
  // --- wave-tank --- the section root under the scanned bells (or the owner's drone clip in its place)
  private loopRoot: SectionRootHandle | null = null;
  private loopRootClip = false;

  /** The owner's custom clips of the loop families (the panel loads, trims and clears them; the session keeps them). */
  getLoopClips(): LoopClipSlots {
    return this.loopClips;
  }

  /** The bus the loop voices play into: the hard cut ("cut") ramps it to silence and the next sound opens a fresh one. */
  private loopOut(): AudioNode {
    if (!this.audioContext || !this.masterGain) throw new Error("no audio graph");
    if (!this.loopSegment) {
      const seg = this.audioContext.createGain();
      seg.gain.setValueAtTime(1, this.audioContext.currentTime);
      seg.connect(this.masterGain);
      this.loopSegment = seg;
    }
    return this.loopSegment;
  }

  /**
   * A sound of the loop families (loopTones.ts) at the context's current time – the simulation clock in the fast export –
   * never moved onto the beat lock's grid (the loop modes time their events onto the music themselves; delaying a sound
   * would break the picture's sync). A loaded clip of the event's slot (loopClips.ts) plays instead of the synthesis. The
   * notes keep the voice budget (6 new a tick, 24 at once, a same-pitch hit within 30 ms merged); plucks, bars, steps, chimes
   * and scanned bells are snapped to the Sound section's scale. Kinds: see `LoopSoundKind` (types.ts).
   */
  playLoop(kind: LoopSoundKind, frequency?: number, level = 1, opts: LoopPlayOptions = {}) {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().then(() => this.scheduleLoop(kind, frequency, level, opts));
      return;
    }
    this.scheduleLoop(kind, frequency, level, opts);
  }

  private scheduleLoop(kind: LoopSoundKind, frequency: number | undefined, level: number, opts: LoopPlayOptions) {
    if (!this.audioContext || !this.masterGain) return;
    try {
      const ctx = this.audioContext;
      const time = ctx.currentTime;
      const l = typeof level === "number" && Number.isFinite(level) ? Math.max(0, level) : 1;
      const f = frequency !== undefined && frequency > 0 ? frequency : undefined;
      if (kind === "cut") {
        // every loop voice ramped to silence in 10 ms; the next sound opens a fresh bus (the old ones are let go a few cuts later)
        const seg = this.loopSegment;
        if (seg) {
          seg.gain.cancelScheduledValues(time);
          seg.gain.setValueAtTime(1, time);
          seg.gain.linearRampToValueAtTime(0, time + 0.01);
          this.loopOldSegments.push(seg);
          while (this.loopOldSegments.length > 4) {
            try {
              this.loopOldSegments.shift()!.disconnect();
            } catch {
              /* already disconnected */
            }
          }
        }
        this.loopSegment = null;
        this.loopBudget.reset();
        this.loopVoices.fill(null);
        return;
      }
      const out = this.loopOut();
      const slot = LOOP_CLIP_OF[kind];
      const noise = () => this.noiseCache.get(ctx);
      switch (kind) {
        case "pluck":
        case "bar":
        case "chime":
        case "scan":
        case "step": {
          const pitch = opts.exact ? (f ?? 440) : this.snap(f ?? 440); // --- song-ring --- (a fixed tune's note keeps its pitch)
          const t60 = kind === "pluck" ? pluckT60(this.loopBudget.onsetRate(time), !!opts.dense) : 1.5;
          const verdict = this.loopBudget.note(time, pitch, time + LOOP_PLUCK.attack + t60 + LOOP_PLUCK.tail);
          if (verdict.action === "drop") return;
          if (verdict.action === "merge") {
            // n hits on one pitch in one tick sound √n × one; later ones are absorbed by the ringing note
            const voice = this.loopVoices[verdict.slot % this.loopVoices.length];
            if (verdict.sameTick && voice) rescaleVoice(voice, voice.base * Math.sqrt(verdict.count));
            return;
          }
          this.loopVoices[verdict.slot % this.loopVoices.length] = null;
          if (slot && this.loopClips.play(ctx, out, slot, time, { frequency: pitch, level: kind === "scan" ? scanGain(l, 1) : l /* --- wave-tank --- (a scanned bell's clip as loud as its strike) */ })) return;
          if (kind === "pluck") this.loopVoices[verdict.slot % this.loopVoices.length] = schedulePentaPluck(ctx, out, pitch, time, { level: l, t60, bright: opts.bright });
          else if (kind === "bar") scheduleBarStrike(ctx, out, pitch, time, this.loopBudget.noise(time) ? noise() : null, { level: l });
          else if (kind === "chime") scheduleChime(ctx, out, pitch, time, { level: l });
          else if (kind === "scan") scheduleScanStrike(ctx, out, pitch, time, l, this.loopBudget.noise(time) ? noise() : null);
          else scheduleProgressStep(ctx, out, pitch, time, { level: l, last: opts.last, chip: opts.chip });
          return;
        }
        case "ding":
          scheduleBarStrike(ctx, out, f ?? LOOP_CHORD.dingHz, time, null, { level: l, tone: LOOP_DING });
          return;
        case "land":
          if (!this.loopBudget.thump(time)) return;
          if (slot && this.loopClips.play(ctx, out, slot, time, { frequency: f, level: l })) return;
          scheduleLandThump(ctx, out, time, l, f);
          return;
        case "kick":
          if (!this.loopBudget.thump(time)) return;
          if (this.loopBed) this.loopBed.kick(time, l);
          else scheduleLoopKick(ctx, out, time, l, LOOP_KICK);
          return;
        case "chord":
          if (slot && this.loopClips.play(ctx, out, slot, time, { level: l })) return;
          scheduleCompletionChord(ctx, out, opts.exact ? (f ?? 98) : this.snap(f ?? 98) /* --- song-ring --- */, time, { level: l, minor: opts.minor, tremolo: opts.tremolo });
          this.musicBed.duck(time);
          return;
        case "riser":
          scheduleRiser(ctx, out, f ?? 220, time, opts.durationSec ?? 0.75, l);
          return;
        case "impact":
          if (slot && this.loopClips.play(ctx, out, slot, time, { level: l })) return;
          scheduleImpactAccent(ctx, out, time, this.loopBudget.noise(time) ? noise() : null, opts.chord ?? (f ? [f, 1.5 * f, 2 * f] : []), { level: l });
          this.musicBed.duck(time);
          return;
        case "glide":
          if (slot && this.loopClips.play(ctx, out, slot, time, { level: l, durationSec: opts.durationSec })) return;
          scheduleResetGlide(ctx, out, f ?? 98, opts.toFrequency !== undefined && opts.toFrequency > 0 ? opts.toFrequency : 2 * (f ?? 98), time, opts.durationSec ?? 1, l);
          return;
        case "wash":
          if (slot && this.loopClips.play(ctx, out, slot, time, { level: l, durationSec: opts.durationSec })) return;
          if (this.loopBudget.noise(time)) scheduleNoiseWash(ctx, out, time, noise(), opts.durationSec ?? 2, l);
          return;
        case "ratchet":
          scheduleRatchet(ctx, out, time, opts.durationSec ?? 1, noise(), l);
          return;
        case "bed": {
          // starts the groove bed on the chord root `frequency`, or re-voices a playing one
          const root = Math.round(frequencyToMidi(opts.exact ? (f ?? 130.81) : this.snap(f ?? 130.81))); // --- song-ring --- (a fixed tune's own root)
          if (slot && this.loopClips.has(slot)) {
            if (!this.loopBed) this.loopClips.play(ctx, this.masterGain, slot, time, { level: l });
            return;
          }
          if (this.loopBed) this.loopBed.setChord(root, !!opts.minor, time);
          else this.loopBed = startGrooveBed(ctx, this.masterGain, time, root, !!opts.minor, l, this.pluckCache);
          return;
        }
        case "bedStop":
          this.loopBed?.stop(time);
          this.loopBed = null;
          this.loopClips.stopLoop("bed", time);
          return;
        case "drone": {
          // starts the drone on the root `frequency` or updates its energy (`level`: E / E0) and pen speed
          if (slot && this.loopClips.has(slot)) {
            if (!this.loopDrone) this.loopClips.play(ctx, this.masterGain, slot, time, { level: 1 });
            this.loopClips.setLoopLevel(slot, Math.sqrt(l), time);
            return;
          }
          if (!this.loopDrone) this.loopDrone = startDrone(ctx, this.masterGain, f ?? 98, time, noise());
          this.loopDroneEnergy = l;
          this.loopDrone.setEnergy(this.loopDroneEnergy, time);
          if (opts.speed !== undefined) this.loopDrone.setSpeed(opts.speed, time);
          return;
        }
        case "droneStop":
          this.loopDrone?.stop(time);
          this.loopDrone = null;
          this.loopClips.stopLoop("drone", time);
          return;
        // --- beat-machine --- the phrase bass of a machine (a triangle 55–220 Hz, 300 ms attack, 2 s decay) every two bars
        case "bass":
          if (!this.loopBudget.thump(time)) return;
          schedulePhraseBass(ctx, out, f ?? 55, time, l);
          return;
        // --- funnel-spin --- the rolling hiss (lib/audio/funnelTones.ts): started by its first level, faded out by "hissStop"
        case "hiss":
          if (!this.loopHiss) this.loopHiss = startRollingHiss(ctx, this.masterGain, time, noise());
          this.loopHiss.setLevel(l, time);
          return;
        case "hissStop":
          this.loopHiss?.stop(time);
          this.loopHiss = null;
          return;
        // --- wave-tank --- the section root (loopTones' startSectionRoot: a sine + 2f ~13 dB under the bells): "root" starts it on
        // `frequency` or crossfades to it over 1 s, "rootStop" fades it out; a loaded drone clip loops in its place
        case "root": {
          if (this.loopClips.has("drone")) {
            if (!this.loopRootClip) this.loopClips.play(ctx, this.masterGain, "drone", time, { level: 1 });
            this.loopRootClip = true;
            return;
          }
          const hz = f ?? 55;
          if (this.loopRoot) this.loopRoot.setRoot(hz, time);
          else this.loopRoot = startSectionRoot(ctx, this.masterGain, hz, time, l);
          return;
        }
        case "rootStop":
          this.loopRoot?.stop(time);
          this.loopRoot = null;
          if (this.loopRootClip) this.loopClips.stopLoop("drone", time);
          this.loopRootClip = false;
          return;
      }
    } catch (err) {
      console.error(`Error playing the loop sound ${kind}:`, err);
    }
  }

  /** Forgets the loop sounds' state (a run restarts): the budget, the merges, the bus, the bed and the drone. */
  resetLoop() {
    const time = this.audioContext?.currentTime ?? 0;
    this.loopBudget.reset();
    this.loopVoices.fill(null);
    this.loopBed?.stop(time);
    this.loopBed = null;
    this.loopDrone?.stop(time);
    this.loopDrone = null;
    this.loopHiss?.stop(time); // --- funnel-spin ---
    this.loopHiss = null;
    this.loopRoot?.stop(time); // --- wave-tank ---
    this.loopRoot = null;
    if (this.loopRootClip) this.loopClips.stopLoop("drone", time);
    this.loopRootClip = false;
    this.resetStringDuel(); // --- string-battle-alive --- (the duel's drone and budget start over with the run)
  }
  // --- end loop-foundation ---

  /**
   * The wall-break clip (null: the synthesised break). --- glass-real --- (E4 review) `modeDefault`: the mode's own clip
   * (lib/audio/songs.ts `modeWallBreakSound()`), which plays as any clip but is no sound of the visitor's own (`hasOwnSound()`),
   * so the mode's own voices still sound with it: Glass Smash's crack and its HOME chord were left out under its own glass clip.
   */
  setWallBreakSound(url: string | null, modeDefault = false) {
    this.wallBreakSoundUrl = url;
    this.wallBreakIsModeDefault = !!url && modeDefault;
    this.wallBreakBuffer = null;
    this.wallBreakDecoding = false;
    this.wallBreakFailedUrl = null; // choosing a clip (again) tries it (again)
    if (url) void this.decodeWallBreakSound(url);
  }

  // --- review fix (audio) ---
  /**
   * True when the chosen wall-break clip is decoded and plays instead of the synthesised effect (the gap arpeggio, the
   * shatter burst, the pew). While it is still decoding – or when it failed – the effect plays, so a break is never silent;
   * a missing clip starts its decode, once: one that failed is not fetched again.
   */
  private useWallBreakClip(): boolean {
    const url = this.wallBreakSoundUrl;
    if (!url) return false;
    if (this.wallBreakBuffer) return true;
    if (this.wallBreakFailedUrl !== url) void this.decodeWallBreakSound(url);
    return false;
  }
  // --- end review fix (audio) ---

  private async decodeWallBreakSound(url: string) {
    if (this.wallBreakDecoding) return;
    this.wallBreakDecoding = true;
    this.initAudioGraph();
    const ctx = this.audioContext;
    if (!ctx) {
      this.wallBreakDecoding = false;
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`); // --- review fix (audio) ---
      const data = await res.arrayBuffer();
      const buffer = await ctx.decodeAudioData(data);
      if (this.wallBreakSoundUrl === url) this.wallBreakBuffer = buffer;
    } catch (err) {
      // --- review fix (audio) --- a context closed meanwhile (the generator stopped) is not the clip's fault; otherwise the
      // clip is marked as failed: the synthesised effects play instead and it is not fetched again (the upload says so).
      if (this.audioContext === ctx) {
        if (this.wallBreakSoundUrl === url) this.wallBreakFailedUrl = url;
        console.warn("Failed to decode wall-break sound (the synthesised effect plays instead):", err);
      }
    } finally {
      this.wallBreakDecoding = false;
    }
  }

  private playWallBreakBuffer() {
    this.initAudioGraph();
    if (!this.audioContext || !this.masterGain) return;
    if (this.audioContext.state === "suspended") void this.audioContext.resume();
    if (!this.wallBreakBuffer) return; // callers check useWallBreakClip() first
    try {
      const source = this.audioContext.createBufferSource();
      source.buffer = this.wallBreakBuffer;
      source.connect(this.masterGain);
      const time = this.scheduleTime(this.audioContext.currentTime);
      source.start(time);
      this.musicBed.duck(time);
    } catch (err) {
      console.error("Error playing wall-break sound:", err);
    }
  }

  stop() {
    if (this.sampler) {
      this.sampler.dispose();
      this.sampler = null;
    }
    this.slicer.stop();
    this.musicBed.detach();
    if (this.silentOsc) {
      this.silentOsc.stop();
      this.silentOsc.disconnect();
      this.silentOsc = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.audioContext) {
      void this.audioContext.close();
      this.audioContext = null;
    }
    this.mediaStreamDestination = null;
    this.masterGain = null;
    this.pluckCache.clear();
    this.noiseCache.clear(); // --- odd-string-battle ---
    this.flMixer = null; // --- fl-overhaul --- (its context is closed)
    // --- loop-foundation --- the loop sounds start over with the next context (the owner's clips stay)
    this.loopBudget.reset();
    this.loopVoices.fill(null);
    this.loopSegment = null;
    this.loopOldSegments.length = 0;
    this.loopBed = null;
    this.loopDrone = null;
    // --- end loop-foundation ---
    this.duelDrone = null; // --- string-battle-alive --- (its context is closed)
    this.duelBudget.reset();
    this.lastSlotTime = -1;
    this.isInitialized = false;
    this.isPlaying = false;
  }

  getAnalyser() {
    return this.analyser;
  }
  isActive() {
    return this.isPlaying;
  }

  // --- fast-render ---
  /**
   * A copy of this generator that renders into `context` – an OfflineAudioContext (fast export, lib/recording/fastRender.ts)
   * – instead of the speakers: the same volume, instruments, scale, beat lock (its grid starts with the clip), melody (from
   * its first note), hit sample, wall-break clip, song slicer (from the start of the song) and music bed (playing from its
   * start offset at 0 s), all read on `clock` (seconds of the clip) through `clockedAudioContext()`. Every sound then takes
   * the code path it takes on the page (`playWallHit()`, `playGapPass()`, …). Resolves once the hit sample and the
   * wall-break clip are decoded for the offline context.
   */
  async createOfflineTwin(context: BaseAudioContext, clock: () => number): Promise<ToneGenerator> {
    const twin = new ToneGenerator();
    const ctx = clockedAudioContext(context, clock);
    const master = createMasterBus(context, [context.destination], this.volume); // --- review fix (audio) --- the live mix's bus
    twin.audioContext = ctx;
    twin.masterGain = master;
    twin.volume = this.volume;
    twin.music = { ...this.music };
    twin.customNotes = this.customNotes.slice();
    twin.lastCustomNoteTime = -Infinity;
    twin.hitSoundMode = this.hitSoundMode;
    twin.hitSampleUrl = this.hitSampleUrl;
    twin.hitSamplePitchByWall = this.hitSamplePitchByWall;
    twin.hitSampleVolume = this.hitSampleVolume;
    twin.sampler = new HitSampler(ctx, master);
    twin.sampler.setVolume(this.hitSampleVolume);
    twin.wallBreakSoundUrl = this.wallBreakSoundUrl;
    twin.wallBreakIsModeDefault = this.wallBreakIsModeDefault; // --- glass-real --- (E4 review)
    twin.wallBreakBuffer = this.wallBreakBuffer;
    twin.wallBreakFailedUrl = this.wallBreakFailedUrl; // --- review fix (audio) --- a clip that failed on the page is not tried again
    twin.slicer.setOptions(this.slicer.getOptions());
    twin.slicer.setBuffer(this.slicer.getBuffer());
    twin.slicer.setEnabled(this.slicer.isActive());
    twin.loopClips = this.loopClips.copy(); // --- loop-foundation --- (the owner's clips, decoded once, play in the export too)
    twin.musicBed.attach(ctx, master);
    twin.musicBed.setOptions(this.musicBed.getOptions());
    twin.musicBed.setBuffer(this.musicBed.getBuffer());
    // --- fl-overhaul --- (Stage 4) the fight's mixer, sound settings and clips: the export mixes the cues as the page does
    twin.flSettings = { ...this.flSettings };
    twin.setFightClips(this.flClipRecords);
    twin.flMixer = twin.createFlMixer(ctx, master);
    // --- end fl-overhaul ---
    twin.isInitialized = true;
    twin.isPlaying = true;
    twin.resetBeatGrid();
    if (this.beatSourceClock) twin.setBeatSourceClock(this.beatSourceClock, clock); // --- video-beats --- (the export's clock is the simulation's)
    if (twin.hitSoundMode === "sample" && twin.hitSampleUrl) await twin.sampler.load(twin.hitSampleUrl);
    if (twin.wallBreakSoundUrl && !twin.wallBreakBuffer && twin.wallBreakFailedUrl !== twin.wallBreakSoundUrl) await twin.decodeWallBreakSound(twin.wallBreakSoundUrl);
    twin.musicBed.play();
    return twin;
  }
  // --- end fast-render ---
}
