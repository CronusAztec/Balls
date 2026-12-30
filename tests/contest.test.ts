import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClipFind } from "@/lib/bot/makeClip";
import { physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { DEFAULT_FIND_SEC } from "@/lib/clipPacing";
import type { ModeId } from "@/lib/physics/types";
import { CONTEST_BUDGET_MS, CONTEST_MODES, CONTEST_OPEN_SHARE, ContestTrace, contestStandingsOf, moreOpen, soleLeader, type ContestBudget, type ContestRun } from "@/lib/simulation/contest";
import { createEngineForSettings, findSimulation, stepPlaybackMs, type FinderRequest, type FinderResult } from "@/lib/simulation/finder";
import { pageFinderRequest } from "@/lib/simulation/pageFinderRequest";
import { onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings";
import { startSettings } from "@/lib/studioLooks";

/*
 * --- contested-runs --- Make me a clip prefers a run whose winner is not settled early (lib/simulation/contest.ts), and only
 * where a search asks for it. The searches here count seeds, never the clock, so they pick the same runs on every machine.
 */

/** The open share of a run given as [ms, scores] rows, its result standing at the last one. */
function shareOf(rows: [number, number[]][], winner: number): number {
  const trace = new ContestTrace();
  rows.forEach(([atMs, scores], i) => trace.note({ sides: scores.length, scores, over: i === rows.length - 1, winner }, atMs));
  return trace.openShare();
}

describe("the open share of a run (contested-runs)", () => {
  it("names the one side ahead, and nobody while the top is level", () => {
    expect(soleLeader([3, 1, 2], 3)).toBe(0);
    expect(soleLeader([1, 4, 4], 3)).toBe(-1);
    expect(soleLeader([4, 4, 5], 3)).toBe(2);
    expect(soleLeader([1, 2, 9], 2)).toBe(1); // (the third slot does not play)
    expect(soleLeader([], 0)).toBe(-1);
  });

  it("is the moment the winner took the lead for good, as a share of the time to the result", () => {
    // ahead from the first moment to the last: settled at once
    expect(shareOf([[0, [1, 0]], [500, [2, 0]], [1000, [3, 1]]], 0)).toBe(0);
    // behind, then ahead for good from 600 ms
    expect(shareOf([[0, [0, 0]], [300, [0, 2]], [600, [3, 2]], [1000, [5, 2]]], 0)).toBe(0.6);
    // the lead lost and won back counts from the last time, level moments as open
    expect(shareOf([[0, [0, 0]], [100, [1, 0]], [400, [1, 2]], [700, [2, 2]], [800, [3, 2]], [1000, [4, 2]]], 0)).toBe(0.8);
    // three sides: who the winner passes last does not matter, only when it is ahead of all
    expect(shareOf([[200, [5, 0, 1]], [500, [5, 0, 6]], [900, [5, 8, 6]], [1000, [5, 9, 6]]], 1)).toBe(0.9);
  });

  it("is 1 for a winner the rules pick from a level top, and 0 for a draw or a run without a result", () => {
    expect(shareOf([[500, [2, 1]], [1000, [2, 2]]], 1)).toBe(1);
    expect(shareOf([[500, [2, 1]], [1000, [2, 2]]], -1)).toBe(0);
    const going = new ContestTrace();
    going.note({ sides: 2, scores: [0, 1], over: false, winner: -1 }, 500);
    expect(going.openShare()).toBe(0);
  });

  it("reads nothing after the result (a race goes on to its podium)", () => {
    const trace = new ContestTrace();
    trace.note({ sides: 2, scores: [1, 0], over: false, winner: -1 }, 400);
    trace.note({ sides: 2, scores: [1, 2], over: true, winner: 1 }, 800);
    const at = trace.openShare();
    trace.note({ sides: 2, scores: [9, 2], over: true, winner: 1 }, 2000);
    expect([at, trace.openShare()]).toEqual([1, 1]);
  });

  it("holds the more open run, the first one found on a tie", () => {
    const run = (seed: number, openShare: number): ContestRun => ({ seed, durationMs: 1000, openShare });
    expect(moreOpen(null, run(1, 0)).seed).toBe(1);
    expect(moreOpen(run(1, 0.4), run(2, 0.5)).seed).toBe(2);
    expect(moreOpen(run(1, 0.5), run(2, 0.4)).seed).toBe(1);
    expect(moreOpen(run(1, 0.5), run(2, 0.5)).seed).toBe(1);
  });
});

describe("the contested length search (contested-runs)", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** The press's search on `mode`'s start look, by seeds (`contest`), or its first match (none). */
  function request(mode: ModeId, contest?: ContestBudget, maxSeeds = 300): FinderRequest {
    const s = startSettings(mode);
    const find = makeClipFind(s)!;
    const page = pageFinderRequest(s, {
      physicsConfig: physicsConfigOfSettings(s, { width: 800, height: 450 }),
      targetSec: find.targetSec,
      toleranceSec: find.toleranceSec,
      maxSeeds,
      depthBudgetMs: 0,
      panelTargetSec: DEFAULT_FIND_SEC,
      panelToleranceSec: 0.5,
      rhythmBeat: null,
      melody: [],
      onBeat: onBeatConfigOfSettings(s),
      paintPicture: false,
    });
    return contest ? { ...page, contest } : page;
  }
  /** One search from a fixed seed base (the finder's is the clock). */
  function search(base: number, req: FinderRequest, now?: () => number): Promise<FinderResult> {
    vi.spyOn(Date, "now").mockReturnValue(base);
    return findSimulation(req, () => {}, undefined, now);
  }
  /** The run of `seed`, played on its own: its length and its open share. */
  function play(seed: number, req: FinderRequest): { durationSec: number; openShare: number } {
    const engine = createEngineForSettings(req.physicsConfig, req.mode, req.modeSettings, seed);
    const trace = new ContestTrace();
    let elapsed = 0;
    while (elapsed < req.maxSimTimeSec * 1000 && !engine.isSimulationFinished()) {
      engine.update(1000 / 60, 0);
      elapsed += stepPlaybackMs(engine, 1000 / 60);
      trace.note(contestStandingsOf(engine, req.mode)!, elapsed);
    }
    return { durationSec: elapsed / 1000, openShare: trace.openShare() };
  }
  const bySeeds = (maxSeeds: number): ContestBudget => ({ budgetMs: Infinity, maxSeeds });
  const BASES = Array.from({ length: 24 }, (_, i) => 20_261_230 + 7919 * i);

  it("picks Land Claim runs that stay open longer than the first match, still inside the length's tolerance, the same ones every time", async () => {
    const plain = request("landClaim");
    const contested = request("landClaim", bySeeds(24));
    const before: number[] = [];
    const after: number[] = [];
    for (const base of BASES.slice(0, 12)) {
      const first = await search(base, plain);
      const picked = await search(base, contested);
      expect([first.found, picked.found], `${base}`).toEqual([true, true]);
      expect(Math.abs(picked.duration - plain.targetDurationSec), `${base}`).toBeLessThanOrEqual(plain.toleranceSec + 1e-9);
      const run = play(picked.seed, plain);
      // (what the search says of the run is what the run does when it is played again)
      expect([run.durationSec, run.openShare], `${base}`).toEqual([picked.duration, picked.openShare]);
      const firstShare = play(first.seed, plain).openShare;
      expect(run.openShare, `${base}`).toBeGreaterThanOrEqual(firstShare);
      before.push(firstShare);
      after.push(run.openShare);
    }
    expect(await search(BASES[0], contested)).toEqual(await search(BASES[0], contested));
    // the point of it: early decisions among the first matches, none among the picked
    expect(before.filter((share) => share < 0.4).length).toBeGreaterThan(0);
    expect(after.filter((share) => share < 0.4)).toEqual([]);
    expect(after.filter((share) => share >= CONTEST_OPEN_SHARE).length).toBeGreaterThan(before.filter((share) => share >= CONTEST_OPEN_SHARE).length);
  }, 60_000);

  it("reads Territory's and Race's contests too, and keeps a first match that is open long enough", async () => {
    for (const mode of ["territory", "race"] as const) {
      const plain = request(mode);
      let kept = 0;
      for (const base of BASES.slice(0, 6)) {
        const first = await search(base, plain);
        const picked = await search(base, request(mode, bySeeds(24)));
        const firstShare = play(first.seed, plain).openShare;
        expect(picked.openShare, `${mode} ${base}`).toBeGreaterThanOrEqual(firstShare);
        if (firstShare < CONTEST_OPEN_SHARE) continue;
        kept++;
        expect([picked.seed, picked.seedsTested], `${mode} ${base}`).toEqual([first.seed, first.seedsTested]);
      }
      expect(kept, mode).toBeGreaterThan(0);
    }
  }, 60_000);

  it("answers with its first match when the budget holds no second run, by the clock or by seeds", async () => {
    for (const base of BASES.slice(0, 4)) {
      const first = await search(base, request("landClaim"));
      for (const contest of [{ budgetMs: 0 }, { budgetMs: Infinity, maxSeeds: 0 }]) {
        // (a clock that moves on at every reading: a seed always costs something)
        let t = 0;
        const picked = await search(base, request("landClaim", contest), () => (t += 1));
        expect([picked.found, picked.seed, picked.duration, picked.seedsTested], `${base}`).toEqual([true, first.seed, first.duration, first.seedsTested]);
      }
    }
  }, 60_000);

  it("answers with what it holds when the seeds it may test run out", async () => {
    let early = 0;
    for (const base of BASES.slice(0, 4)) {
      const first = await search(base, request("landClaim"));
      if (play(first.seed, request("landClaim")).openShare < CONTEST_OPEN_SHARE) early++; // (the search would have gone on)
      const picked = await search(base, request("landClaim", bySeeds(1000), first.seedsTested));
      expect([picked.found, picked.seed, picked.seedsTested], `${base}`).toEqual([true, first.seed, first.seedsTested]);
    }
    expect(early).toBeGreaterThan(0);
  }, 60_000);

  it("keeps the match it holds when the first one came past the first pass, whatever is left of that search's own budget", async () => {
    // Race: one run in four has the length, so a first pass of 4 seeds often misses it and the search goes deeper. The clock
    // moves on by the frame (3 races each), and the depth budget is over as the match is held: the search still ends on its own
    let past = 0;
    for (const base of BASES) {
      const first = await search(base, request("race"));
      const frames = Math.ceil(first.seedsTested / 3);
      if (first.seedsTested <= 4 || play(first.seed, request("race")).openShare >= CONTEST_OPEN_SHARE) continue;
      let t = 0;
      vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb((t += 100)), 0));
      const picked = await search(base, { ...request("race", bySeeds(12), 4), depthBudgetMs: 100 * frames + 50 }, () => t);
      const wide = await search(base, request("race", bySeeds(12)));
      expect([picked.found, picked.seed, picked.openShare, picked.seedsTested], `${base}`).toEqual([true, wide.seed, wide.openShare, wide.seedsTested]);
      past++;
    }
    expect(past).toBeGreaterThan(0);
  }, 60_000);

  it("changes nothing where it is not asked for, nor in a mode without a contest to read", async () => {
    const plain = await search(BASES[0], request("landClaim"));
    expect("openShare" in plain).toBe(false);
    const box = await search(BASES[0], request("box"));
    expect(await search(BASES[0], request("box", bySeeds(24)))).toEqual(box);
    // the search the Find button, the bot and the toolbox run: nothing asks for a contest but the press
    expect("contest" in request("landClaim")).toBe(false);
  }, 60_000);

  it("takes under a second of the press", () => {
    expect(CONTEST_BUDGET_MS).toBeLessThan(1000);
    expect([...CONTEST_MODES].sort()).toEqual(["landClaim", "race", "territory"]);
  });
});
