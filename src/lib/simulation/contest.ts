import type { PhysicsEngine } from "@/lib/physics/engine";
import type { ModeId } from "@/lib/physics/types";

/*
 * --- contested-runs --- How long a contest stays open: Make me a clip's start clips of Land Claim, Territory and Race prefer a
 * run whose winner is not settled early. A run's open share is the moment its winner took the lead for good, as a share of the
 * time to the result: 0 when the winner led from the start, near 1 when the lead was lost and won until the end.
 *
 * The length search (finder.ts findSimulation) reads it only when it is asked to (`FinderRequest.contest`): from its first run
 * of the right length it goes on for a short budget, stops at the first run that is open long enough, and answers with the most
 * open run it saw. Find Simulation, the bot's plans, the templates and the toolbox never ask, so their seeds stay as they were.
 *
 * Measured on 300 fixed seeds a mode at the start looks (800 × 450 and 450 × 450): half the Land Claim runs of the right length
 * are settled in the first half of the battle, and about one in four is still open at three quarters. Territory's and Race's are
 * open that long three times in four, so there the first run usually is the answer.
 */

/** The modes the search can read a contest from: every one has sides with a score to follow and names a winner. */
export const CONTEST_MODES: ReadonlySet<ModeId> = new Set<ModeId>(["landClaim", "territory", "race"]);

/** A run open for this share of the time to its result is good enough: the search stops there. */
export const CONTEST_OPEN_SHARE = 0.75;

/** The wall-clock ms the page's press may spend on it, counted from the first run of the right length. */
export const CONTEST_BUDGET_MS = 800;

/** The search's budget past its first run of the right length. */
export interface ContestBudget {
  /** Wall-clock ms: no seed is begun that would not fit in, going by the last one's cost. */
  budgetMs: number;
  /** Seeds at most (absent: the clock alone decides). A search that counts seeds picks the same run on every machine. */
  maxSeeds?: number;
}

/** The sides of a contest at one moment. */
export interface ContestStandings {
  /** How many of `scores` play. */
  sides: number;
  /** A side's score, more is better: its blocks, its tiles, how far down the track it is. */
  scores: ArrayLike<number>;
  /** The result stands. */
  over: boolean;
  /** The winning side once it does (-1: a draw, nobody). */
  winner: number;
}

/** The side ahead of every other one, or -1 while the top is level (or nobody plays). */
export function soleLeader(scores: ArrayLike<number>, sides: number): number {
  let best = -1;
  let level = false;
  for (let i = 0; i < sides; i++) {
    if (best < 0 || scores[i] > scores[best]) {
      best = i;
      level = false;
    } else if (scores[i] === scores[best]) level = true;
  }
  return level ? -1 : best;
}

/** Follows one run's standings to its result. Reads only: the run plays as it would unwatched. */
export class ContestTrace {
  private leader = -1;
  private openMs = 0;
  private result: { winner: number; atMs: number } | null = null;

  /** The standings `atMs` into the run; nothing after the result counts. */
  note(standings: ContestStandings, atMs: number): void {
    if (this.result) return;
    const leader = soleLeader(standings.scores, standings.sides);
    // (level: still open; a new leader: open until now)
    if (leader < 0 || leader !== this.leader) this.openMs = atMs;
    this.leader = leader;
    if (standings.over) this.result = { winner: standings.winner, atMs };
  }

  /**
   * The run's open share, 0 to 1. A winner who is not ahead at the result (a level top settled by the rules) was open to the
   * end. 0 without a result, and for a draw: a clip that asks who wins should end with a winner.
   */
  openShare(): number {
    const { result } = this;
    if (!result || result.winner < 0 || !(result.atMs > 0)) return 0;
    return result.winner === this.leader ? Math.min(1, this.openMs / result.atMs) : 1;
  }
}

/** A run the search holds: its seed, its length (ms) and its open share. */
export interface ContestRun {
  seed: number;
  durationMs: number;
  openShare: number;
}

/** The more open of two runs; level, the one found first, so the same seeds always give the same answer. */
export function moreOpen(held: ContestRun | null, next: ContestRun): ContestRun {
  return held && held.openShare >= next.openShare ? held : next;
}

/** The standings of the run in `engine`, or null in a mode without a contest to read. */
export function contestStandingsOf(engine: PhysicsEngine, mode: ModeId): ContestStandings | null {
  if (mode === "landClaim") {
    const v = engine.getLandClaimView();
    return { sides: v.teams, scores: v.land, over: v.finished, winner: v.verdict.winner };
  }
  if (mode === "territory") {
    const v = engine.getTerritoryView();
    return { sides: v.teams, scores: v.counts, over: v.finished, winner: v.winner };
  }
  if (mode === "race") {
    // (the result is the winner's finish: the others' way home and the podium come after it)
    const v = engine.getRaceView();
    return { sides: v.racers, scores: v.progress, over: v.winner >= 0, winner: v.winner };
  }
  return null;
}
