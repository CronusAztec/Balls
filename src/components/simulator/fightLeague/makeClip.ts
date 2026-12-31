import { finderRequestOfSettings, type BotWorld } from "@/lib/bot/finderRequest";
import type { SimulatorSettings } from "@/lib/settings";
import { simulateSeed } from "@/lib/simulation/finder";
import { flClipPaceSeeds, flMedianSec, type FlClipLength, type FlClipPlan, type FlClipStory } from "@/lib/physics/modes/fightLeagueClip";

/*
 * --- fl-overhaul --- (Stage 6) "Make me a clip" between the Fight League block and the page: the block asks for a clip (a length
 * and a story) through `flClipBridge`; Simulator.tsx measures the matchup's pace (`measureFlKoSec()`), plans the clip
 * (lib/physics/modes/fightLeagueClip.ts), runs Find Simulation with it – its progress and its result in the finder's own strip –
 * and reports back here (searching, found with the KO's place in the clip, or missed), which the block shows and writes into
 * its data attributes (data-fl-clip-plan, data-fl-clip-ko, data-fl-clip-state).
 */

export interface FlClipRequest {
  bucket: FlClipLength;
  story: FlClipStory;
}

export type FlClipState = "idle" | "measuring" | "searching" | "found" | "missed";

/** --- fight-panel --- The clip on the page: the run it was found on and its fight (`fightLengthKey()`), the clip length it set, and the one the page had before (s). */
export interface FlMadeClip {
  seed: number;
  key: string;
  recordingSec: number;
  ownSec: number;
}

export interface FlClipStatus {
  state: FlClipState;
  plan: FlClipPlan | null;
  /** The found clip: its length (s) and the final KO's place in it (0–1; null for a cliffhanger). */
  recordingSec: number | null;
  koFraction: number | null;
  /** --- fight-panel --- The clip on the page, kept through the next search; the page takes it away once it plays another run (`flClipGone()`). */
  clip: FlMadeClip | null;
  /** --- fight-panel --- The fight a search is for, or found nothing for (`fightLengthKey()`): a line about another fight is not shown. */
  key: string | null;
}

const IDLE: FlClipStatus = { state: "idle", plan: null, recordingSec: null, koFraction: null, clip: null, key: null };

/** --- fight-panel --- The clip length the page has without the made clip (s): the one before it, unless somebody has changed it since. */
export function flOwnClipSec(clip: FlMadeClip | null, recordingSec: number): number {
  return clip && recordingSec === clip.recordingSec ? clip.ownSec : recordingSec;
}

/** --- fight-panel --- Whether the page plays another run than the made clip's: another seed (New run lets it go: `pinned` null, a search pins its own) or another fight. */
export function flClipGone(clip: FlMadeClip, pinned: number | null, key: string): boolean {
  return clip.seed !== pinned || clip.key !== key;
}

type RequestListener = (request: FlClipRequest) => void;
type StatusListener = () => void;

/** The page's one bridge: requests from the block to the page, the status back (a store for useSyncExternalStore). */
class FlClipBridge {
  private requestListeners = new Set<RequestListener>();
  private statusListeners = new Set<StatusListener>();
  private status: FlClipStatus = IDLE;

  /** The page listens for requests (returns the unsubscribe). */
  onRequest = (listener: RequestListener) => {
    this.requestListeners.add(listener);
    return () => {
      this.requestListeners.delete(listener);
    };
  };

  /** The block asks for a clip; false when no page listens. */
  request(request: FlClipRequest): boolean {
    if (this.requestListeners.size === 0) return false;
    for (const l of [...this.requestListeners]) l(request);
    return true;
  }

  subscribe = (listener: StatusListener) => {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  };

  getStatus = (): FlClipStatus => this.status;
  getServerStatus = (): FlClipStatus => IDLE;

  setStatus(status: Partial<FlClipStatus> & { state: FlClipState }) {
    this.status = { ...IDLE, clip: this.status.clip, ...(status.state === "found" || status.state === "missed" || status.state === "searching" || status.state === "measuring" ? { plan: this.status.plan } : {}), ...status };
    for (const l of [...this.statusListeners]) l();
  }

  reset() {
    this.status = IDLE;
    for (const l of [...this.statusListeners]) l();
  }
}

export const flClipBridge = new FlClipBridge();

/**
 * The matchup's median KO (s into the run) at its current settings: the seeds of `flClipPaceSeeds()` simulated headless in the page's
 * world (the seed finder's engine and request – lib/bot/finderRequest.ts – so it is the run the finder will search), each followed
 * at most `maxSec`. Null when no seed finished. Deterministic: the same settings always give the same pace.
 */
export function measureFlKoSec(settings: SimulatorSettings, world: BotWorld, maxSec = 240): number | null {
  const request = finderRequestOfSettings(settings, world, maxSec);
  const ends: number[] = [];
  for (const seed of flClipPaceSeeds(settings)) {
    const ms = simulateSeed(seed, request, 1000 * maxSec);
    if (ms < 1000 * maxSec) ends.push(ms / 1000);
  }
  return flMedianSec(ends);
}
