import { afterEach, describe, expect, it, vi } from "vitest";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { resolveStringBattleSettings, steadyThreadCandidates, steadyThreadsPlay, stringBattleSettingsOf, timeoutLeaders, type StringBattleSettings } from "@/lib/physics/modes/stringBattle";
import { DEFAULT_STRING_CIRCLE_SETTINGS, SC_RIM_BINS, SC_STEADY_MS, createCircleState, rimShares, steadyLeaders, updateSteadyShare } from "@/lib/physics/modes/stringCircle";
import { clipStartSettings } from "@/lib/clipPacing";
import { cardQuery } from "@/lib/thumbnails/heroMoments";
import { DEFAULT_STRING_CIRCLE_LABELS, StringCircleLayer, verdictRimOwner, verdictShares, type StringCircleRenderOptions } from "@/components/simulator/stringCircleRenderer";
import { DEFAULT_STRING_BATTLE_LABELS, SB_FINALE_PULSE, StringBattleLayer, type StringBattleRenderOptions } from "@/components/simulator/stringBattleRenderer";

/*
 * --- verdict-freeze --- --- steady-verdict --- --- calm-finale --- String Battle's verdict (lane B, round two, B2):
 *
 *  - the circle style's winner banner reads one "[pct]% OF THE RIM" through the end hold, the share the verdict was taken on,
 *    while the winner's fan goes on painting the rim (it read 73 % -> 46 % on the card before);
 *  - the steady clip-limit verdict behind the battle's `steady` flag: off at the link base (no link, preset or plan sets it, so
 *    the card's seeds name today's winners), and with it on the averaged rim decides a verdict that holds through the clip's
 *    last 0.5 s; (round two Z1c) its banner and strip read the share of the frozen rim its arcs show, and the web style's
 *    steady verdict averages the live threads instead;
 *  - the finale's halos and ring pulse smoothly, slower than 3 times a second (a hard ~12 Hz strobe and a ~7 Hz ring before).
 */

const CARD = "mode=stringBattle&glow=1&trails=1&wglow=1&sbst=circle&sbh=0&sbd=25";
const STEP = 1000 / 60;
const WORLDS = [
  { width: 800, height: 450 },
  { width: 450, height: 450 },
];
/** The card's winners on seeds 1–12 with the flag off (both worlds alike): today's verdict, measured before the change. */
const CARD_WINNERS = [0, 0, 1, 3, 2, 0, 2, 0, 1, 2, 1, 3];

function card(seed: number, world = WORLDS[0], patch: Partial<StringBattleSettings> = {}, forcedWinner?: number) {
  const s = settingsFromSearchParams(new URLSearchParams(CARD));
  const ms = modeSettingsOfSettings(s);
  ms.stringBattle = { ...ms.stringBattle, ...patch };
  const cfg = physicsConfigOfSettings(s, world);
  return createEngineForSettings(forcedWinner === undefined ? cfg : { ...cfg, forcedWinner }, "stringBattle", ms, seed);
}

function step(engine: ReturnType<typeof card>) {
  engine.update(STEP, 0);
  engine.consumeSoundEvents();
}

function noopCtx(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    measureText: (text: string) => ({ width: 7 * String(text).length }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const ctx = new Proxy(target, {
    get: (t, key) => (typeof key === "string" && !(key in t) ? (t[key] = () => {}) : t[key as string]),
    set: (t, key, value) => {
      t[key as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  if (typeof globalThis.document === "undefined") vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  return ctx;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("--- verdict-freeze --- String Circle's winner banner", () => {
  it("reads the share the verdict was taken on from the first frame of the end hold to its last, while the rim goes on changing", { timeout: 120_000 }, () => {
    let moved = 0;
    const zeros: number[] = []; // --- looks-in-clip --- (round three M1.1) the seeds whose winner holds none of the frozen rim
    for (let seed = 1; seed <= 12; seed++) {
      const engine = card(seed);
      const v = engine.getStringBattleView();
      while (!v.finished) step(engine);
      const c = v.circle!;
      expect(v.finishedMs).toBeCloseTo(25_000, 6);
      expect(c.verdictShares).not.toBeNull();
      const layer = new StringCircleLayer();
      const ctx = noopCtx();
      const o: StringCircleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: 0, width: 800, height: 450 };
      const lines: string[] = [];
      const live = new Set<number>();
      // the hold: the banner's first frame (250 ms after the finish), then every 0.5 s to its last (3.9 s)
      for (const at of [250, 500, 1000, 1500, 2000, 2500, 3000, 3500, 3900]) {
        while (engine.getElapsedMs() - v.finishedMs < at) step(engine);
        layer.drawStage(ctx, v, engine.getBalls(), { ...o, nowMs: engine.getElapsedMs() });
        layer.drawOverlay(ctx, v, { ...o, nowMs: engine.getElapsedMs() }, { inset: 0, dtMs: STEP, teamBanner: false });
        expect(layer.bannerDrawn).toBe(true);
        lines.push(layer.verdictLine);
        if (v.winner >= 0) live.add(Math.round(100 * c.coverage.share[v.winner]));
      }
      expect(new Set(lines).size).toBe(1);
      const winner = v.winner;
      // --- looks-in-clip --- (round three M1.1) no line for a share that rounds to 0: "0% OF THE RIM" under the winner's name before
      const pct = winner >= 0 ? Math.round(100 * c.verdictShares![winner]) : 0;
      expect(lines[0]).toBe(pct > 0 ? DEFAULT_STRING_CIRCLE_LABELS.rim(pct) : "");
      expect(lines[0]).not.toBe(DEFAULT_STRING_CIRCLE_LABELS.rim(0));
      if (winner >= 0 && pct === 0) zeros.push(seed);
      // the overlay's shares are the frozen ones (the strip reads them too); the live rim is the fans' painting
      expect(Array.from(verdictShares(v))).toEqual(Array.from(c.verdictShares!));
      if (live.size > 1) moved++;
    }
    // the fans repaint the rim through the hold on most seeds: the number the banner used to follow
    expect(moved).toBeGreaterThanOrEqual(8);
    // --- looks-in-clip --- (round three M1.1) seeds 5 and 12 crown a ball with none of the frozen rim: the banner is its name alone
    expect(zeros).toEqual([5, 12]);
  });

  // (round two, B-g1 review) the rim the viewer sees agrees with the banner: it showed the loser ahead 2.4 s into the card's hold
  it("draws the rim arcs as the verdict left them through the end hold, while the fans go on painting the rim's coverage", { timeout: 120_000 }, () => {
    let moved = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const engine = card(seed);
      const v = engine.getStringBattleView();
      while (!v.finished) step(engine);
      const c = v.circle!;
      const frozen = c.verdictOwner!;
      expect(frozen).not.toBeNull();
      // the clip limit's verdict comes after the step's coverage: the rim then, and its winner's share is the banner's
      expect(Array.from(frozen)).toEqual(Array.from(c.coverage.owner));
      if (v.winner >= 0) expect(Array.from(frozen).filter((t) => t === v.winner).length / SC_RIM_BINS).toBe(c.verdictShares![v.winner]);
      const at0 = Array.from(frozen);
      const layer = new StringCircleLayer();
      const ctx = noopCtx();
      const o: StringCircleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: 0, width: 800, height: 450 };
      const arcs = new Set<number>();
      const live = new Set<string>();
      for (const at of [250, 1000, 2000, 3000, 3900]) {
        while (engine.getElapsedMs() - v.finishedMs < at) step(engine);
        layer.drawStage(ctx, v, engine.getBalls(), { ...o, nowMs: engine.getElapsedMs() });
        expect(verdictRimOwner(v)).toBe(c.verdictOwner);
        arcs.add(layer.arcs);
        live.add(Array.from(c.coverage.owner).join(","));
      }
      expect(Array.from(c.verdictOwner!)).toEqual(at0);
      expect(arcs.size).toBe(1);
      if (live.size > 1) moved++;
    }
    // the coverage goes on changing on most seeds (data-sb-coverage stays live): the rim the arcs used to follow
    expect(moved).toBeGreaterThanOrEqual(8);
  });

  it("leaves a knocked-out ball's arcs off the frozen rim, and keeps the winner's", { timeout: 120_000 }, () => {
    let knockouts = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const engine = card(seed, WORLDS[0], { duration: 0, balls: 2, lives: 1 });
      const v = engine.getStringBattleView();
      let before: Int16Array | null = null;
      for (let i = 0; i < 60 * 120 && !v.finished; i++) {
        before = Int16Array.from(v.circle!.coverage.owner);
        step(engine);
      }
      if (!v.finished || v.winner < 0) continue;
      const c = v.circle!;
      const frozen = Array.from(c.verdictOwner!);
      for (let b = 0; b < frozen.length; b++) {
        const team = frozen[b];
        if (team >= 0) expect(v.fighters[team].alive).toBe(true);
      }
      // the winner's bins are the ones it held when the verdict came (the share the banner names)
      expect(frozen.filter((t) => t === v.winner).length / SC_RIM_BINS).toBe(c.verdictShares![v.winner]);
      if (before && Array.from(before).some((t) => t >= 0 && !v.fighters[t].alive)) knockouts++;
    }
    // a knockout comes before the step's coverage on these seeds: the fallen ball still held rim then
    expect(knockouts).toBeGreaterThan(0);
  });

  it("shows the live shares while the battle goes on and starts every battle unfrozen", () => {
    const engine = card(1);
    const v = engine.getStringBattleView();
    for (let i = 0; i < 120; i++) step(engine);
    expect(v.circle!.verdictShares).toBeNull();
    expect(verdictShares(v)).toBe(v.circle!.coverage.share);
    while (!v.finished) step(engine);
    expect(v.circle!.verdictShares).not.toBeNull();
    expect(v.circle!.verdictOwner).not.toBeNull(); // --- verdict-freeze --- (B-g1 review: the rim's bins too)
    engine.initStringBattle();
    expect(engine.getStringBattleView().circle!.verdictShares).toBeNull();
    expect(engine.getStringBattleView().circle!.verdictOwner).toBeNull();
    expect(verdictRimOwner(engine.getStringBattleView())).toBe(engine.getStringBattleView().circle!.coverage.owner);
  });
});

describe("--- steady-verdict --- String Circle's steady clip-limit verdict", () => {
  it("is off at the link base: no link, default or card sets the flag, and nothing is averaged", () => {
    expect("steady" in resolveStringBattleSettings({})).toBe(false);
    expect("steady" in resolveStringBattleSettings({ style: "circle", duration: 25 })).toBe(false);
    const s = settingsFromSearchParams(new URLSearchParams(CARD));
    expect("steady" in stringBattleSettingsOf(s)).toBe(false);
    expect("steady" in (modeSettingsOfSettings(s).stringBattle ?? {})).toBe(false);
    expect(resolveStringBattleSettings({ steady: true }).steady).toBe(true);
    expect(resolveStringBattleSettings({ steady: "yes" as unknown as boolean })).not.toHaveProperty("steady");
    expect(createCircleState(4, DEFAULT_STRING_CIRCLE_SETTINGS).steadyShare).toBeNull();
    // the flag needs a clip limit: without one the last flag standing wins and nothing is averaged
    const endless = card(1, WORLDS[0], { steady: true, duration: 0 });
    for (let i = 0; i < 60; i++) step(endless);
    expect(endless.getStringBattleView().circle!.steadyShare).toBeNull();
  });

  it("with the flag off, the card's seeds 1–12 name today's winners in both worlds", { timeout: 120_000 }, () => {
    for (const world of WORLDS) {
      const winners: number[] = [];
      for (let seed = 1; seed <= 12; seed++) {
        const engine = card(seed, world);
        const v = engine.getStringBattleView();
        while (!v.finished) step(engine);
        expect(v.circle!.steadyShare).toBeNull();
        winners.push(v.winner);
      }
      expect(winners).toEqual(CARD_WINNERS);
    }
  });

  it("with the flag on, takes a verdict on the averaged rim that does not flip in the clip's last 0.5 s", { timeout: 120_000 }, () => {
    let differs = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const engine = card(seed, WORLDS[0], { steady: true });
      const v = engine.getStringBattleView();
      const leads: string[] = [];
      while (!v.finished) {
        step(engine);
        const c = v.circle!;
        expect(c.steadyShare).not.toBeNull();
        if (!v.finished) leads.push(steadyLeaders(timeoutLeaders(v.fighters, v.forcedWinner, "lives"), c.steadyShare!).join("+"));
      }
      expect(v.finishedMs).toBeCloseTo(25_000, 6);
      const last = leads.slice(-30); // the last 0.5 s of the clip (30 steps)
      expect([seed, new Set(last).size]).toEqual([seed, 1]);
      expect([seed, v.winner]).toEqual([seed, Number(last[last.length - 1])]);
      // (round two Z1c) the banner and the strip show the share of the frozen rim the arcs draw, every slot's; the averaged
      // share only picked the winner (A-g7 review: the banner showed the average, 41 % against arcs at 60 % on seed 1)
      const frozen = Array.from(v.circle!.verdictOwner!);
      expect(Array.from(v.circle!.verdictShares!)).toEqual(v.fighters.map((f) => frozen.filter((t) => t === f.slot).length / SC_RIM_BINS));
      if (v.winner !== CARD_WINNERS[seed - 1]) differs++;
    }
    expect(differs).toBeGreaterThan(0); // (seeds 2, 5 and 12: today's verdict went to the most live strings or one step's rim)
  });

  // (round two Z1c) the A-g7 review's F1: with the flag on, the banner's "[pct]% OF THE RIM" read the averaged share while the
  // arcs showed the final rim – 10 points or more apart on 113 of 200 runs of the card; now the drawn banner names the arcs' share
  it("with the flag on, draws the banner's and the strip's shares from the rim its frozen arcs show, through the end hold", { timeout: 120_000 }, () => {
    let averaged = 0;
    const zeros: string[] = []; // --- looks-in-clip --- (round three M1.1) the runs whose winner holds none of the frozen rim
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 12; seed++) {
        const engine = card(seed, world, { steady: true });
        const v = engine.getStringBattleView();
        while (!v.finished) step(engine);
        const c = v.circle!;
        const arcsOf = (slot: number) => Array.from(c.verdictOwner!).filter((t) => t === slot).length / SC_RIM_BINS;
        expect(Array.from(rimShares(c.verdictOwner!, v.fighters.length))).toEqual(v.fighters.map((f) => arcsOf(f.slot)));
        if (v.winner >= 0 && Math.round(100 * c.steadyShare![v.winner]) !== Math.round(100 * arcsOf(v.winner))) averaged++;
        const layer = new StringCircleLayer();
        const ctx = noopCtx();
        const o: StringCircleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: 0, width: world.width, height: world.height };
        for (const at of [250, 1500, 2900]) {
          while (engine.getElapsedMs() - v.finishedMs < at) step(engine);
          layer.drawStage(ctx, v, engine.getBalls(), { ...o, nowMs: engine.getElapsedMs() });
          layer.drawOverlay(ctx, v, { ...o, nowMs: engine.getElapsedMs() }, { inset: 0, dtMs: STEP, teamBanner: false });
          expect(layer.bannerDrawn).toBe(true);
          // --- looks-in-clip --- (round three M1.1) no line for a share that rounds to 0 (before: "0% OF THE RIM")
          const pct = v.winner >= 0 ? Math.round(100 * arcsOf(v.winner)) : 0;
          expect([world.width, seed, at, layer.verdictLine]).toEqual([world.width, seed, at, pct > 0 ? DEFAULT_STRING_CIRCLE_LABELS.rim(pct) : ""]);
          expect([world.width, seed, at, layer.verdictLine === DEFAULT_STRING_CIRCLE_LABELS.rim(0)]).toEqual([world.width, seed, at, false]);
          if (at === 250 && v.winner >= 0 && pct === 0) zeros.push(`${world.width}:${seed}`);
          for (const f of v.fighters) if (f.alive) expect([seed, f.slot, verdictShares(v)[f.slot]]).toEqual([seed, f.slot, arcsOf(f.slot)]);
        }
      }
    }
    // the average and the frozen rim name other numbers on most of these battles: the number the banner showed before
    expect(averaged).toBeGreaterThanOrEqual(12);
    // --- looks-in-clip --- (round three M1.1) the card's seeds 5 and 12 crown a ball with none of the frozen rim, in both worlds
    // (45 of the laptop world's seeds 1–200 and 44 of the phone world's): the banner is the winner's name alone
    expect(zeros).toEqual(["800:5", "800:12", "450:5", "450:12"]);
  });

  it("keeps the rig's hard constraint: the chosen ball takes a steady verdict", { timeout: 60_000 }, () => {
    for (const chosen of [1, 2]) {
      const engine = card(2, WORLDS[0], { steady: true }, chosen);
      const v = engine.getStringBattleView();
      while (!v.finished) step(engine);
      expect([chosen, v.winner]).toEqual([chosen, chosen]);
    }
  });

  it("averages the rim with a time constant of SC_STEADY_MS, the same at any step length, and ranks by it", () => {
    const avg = new Float64Array(2);
    const share = new Float64Array([1, 0.25]);
    for (let t = 0; t < SC_STEADY_MS - 1e-9; t += STEP) updateSteadyShare(avg, share, STEP);
    expect(avg[0]).toBeGreaterThan(0.62);
    expect(avg[0]).toBeLessThan(0.64);
    expect(avg[1]).toBeCloseTo(0.25 * avg[0], 12);
    for (let t = 0; t < 10 * SC_STEADY_MS; t += STEP) updateSteadyShare(avg, share, STEP);
    expect(avg[0]).toBeCloseTo(1, 3);
    updateSteadyShare(avg, new Float64Array([0, 0]), 0);
    expect(avg[0]).toBeCloseTo(1, 3);
    expect(steadyLeaders([0, 1], avg)).toEqual([0]);
    expect(steadyLeaders([1], avg)).toEqual([1]);
    expect(steadyLeaders([0, 1], new Float64Array([0.3, 0.3]))).toEqual([0, 1]);
  });
});

// --- steady-verdict --- (round two Z1c) the A-g7 review's F2: the start look the page opens on is the web style, where the steady
// flag played nothing; the web and neon styles now average the live threads, behind the same flag
const START = "mode=stringBattle&sbd=25";
/** The start look's winners on seeds 1–12 with the flag off (both worlds alike): 1.17.0's clip-limit verdict, measured before the change. */
const START_WINNERS = [3, 0, 1, 0, 0, 2, 1, 0, 3, 2, 3, 2];

function web(seed: number, world = WORLDS[0], patch: Partial<StringBattleSettings> = {}, forcedWinner?: number) {
  const s = settingsFromSearchParams(new URLSearchParams(START));
  const ms = modeSettingsOfSettings(s);
  ms.stringBattle = { ...ms.stringBattle, ...patch };
  const cfg = physicsConfigOfSettings(s, world);
  return createEngineForSettings(forcedWinner === undefined ? cfg : { ...cfg, forcedWinner }, "stringBattle", ms, seed);
}

describe("--- steady-verdict --- (round two Z1c) the web style's steady clip-limit verdict", () => {
  it("averages the live threads only with the flag, a clip limit and the strings rule, in the web and neon styles", () => {
    const base = resolveStringBattleSettings({ duration: 25 });
    expect(steadyThreadsPlay(base)).toBe(false);
    expect(steadyThreadsPlay({ ...base, steady: true })).toBe(true);
    expect(steadyThreadsPlay({ ...base, steady: true, style: "neon" })).toBe(true);
    expect(steadyThreadsPlay({ ...base, steady: true, style: "circle" })).toBe(false); // (the circle averages its rim)
    expect(steadyThreadsPlay({ ...base, steady: true, duration: 0 })).toBe(false);
    expect(steadyThreadsPlay({ ...base, steady: true, life: "lives" })).toBe(false);
    const off = web(1);
    for (let i = 0; i < 60; i++) step(off);
    expect(off.getStringBattleView().steadyThreads).toBeNull();
    const on = web(1, WORLDS[0], { steady: true });
    for (let i = 0; i < 60; i++) step(on);
    expect(on.getStringBattleView().steadyThreads).not.toBeNull();
    expect(on.getStringBattleView().circle).toBeNull();
    const circle = card(1, WORLDS[0], { steady: true });
    for (let i = 0; i < 60; i++) step(circle);
    expect(circle.getStringBattleView().steadyThreads).toBeNull();
    expect(circle.getStringBattleView().circle!.steadyShare).not.toBeNull();
  });

  it("is what the start look and the card play, and 1.17.0's links do not", () => {
    expect(clipStartSettings("stringBattle")).toEqual({ sbDuration: 25, sbSteady: true, sbBadge: false }); // --- string-battle-first-look --- (round four M1.1, D4: the badge off too)
    expect(new URLSearchParams(cardQuery("stringBattle")).get("sbv")).toBe("1");
    expect(settingsFromSearchParams(new URLSearchParams(START)).sbSteady).toBe(false);
    expect(settingsFromSearchParams(new URLSearchParams(`${START}&sbv=1`)).sbSteady).toBe(true);
  });

  it("with the flag off, the start look's seeds 1–12 name 1.17.0's winners in both worlds", { timeout: 120_000 }, () => {
    for (const world of WORLDS) {
      const winners: number[] = [];
      for (let seed = 1; seed <= 12; seed++) {
        const engine = web(seed, world);
        const v = engine.getStringBattleView();
        while (!v.finished) step(engine);
        expect(v.steadyThreads).toBeNull();
        winners.push(v.winner);
      }
      expect(winners).toEqual(START_WINNERS);
    }
  });

  it("with the flag on, plays the same battles and crowns the most live threads of the last seconds, the crown changing late less often and never a draw", { timeout: 120_000 }, () => {
    let flipsOn = 0;
    let flipsOff = 0;
    let tiesOff = 0;
    let differs = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const runs = [false, true].map((steady) => {
        const engine = web(seed, WORLDS[0], steady ? { steady: true } : {});
        const v = engine.getStringBattleView();
        const leads: string[] = [];
        const ends: number[] = [];
        while (!v.finished) {
          step(engine);
          if (!v.finished && engine.getElapsedMs() >= 24_500) leads.push((v.steadyThreads ? steadyLeaders(steadyThreadCandidates(v.fighters, v.forcedWinner), v.steadyThreads) : timeoutLeaders(v.fighters, v.forcedWinner, v.settings.life)).join("+"));
          ends.push(v.liveStrings);
        }
        return { v, leads, ends, at: v.finishedMs };
      });
      const [off, on] = runs;
      // the same battle to the frame: the average reads the threads and nothing else
      expect([seed, on.at, on.ends]).toEqual([seed, off.at, off.ends]);
      if (on.at < 25_000 - 1e-6) {
        expect([seed, on.v.winner]).toEqual([seed, off.v.winner]); // a knockout: the last ball standing either way
        continue;
      }
      const avg = on.v.steadyThreads!;
      // the crown goes to the survivor whose averaged threads lead (the strings rule: every survivor's lives are its 1; on these
      // battles that one is always within one live thread of the most, steadyThreadCandidates(): the Z-g2 review's case is below)
      const alive = on.v.fighters.filter((f) => f.alive).map((f) => f.slot);
      expect([seed, on.v.winner]).toEqual([seed, alive.reduce((best, slot) => (avg[slot] > avg[best] ? slot : best), alive[0])]);
      expect([seed, on.v.tie]).toEqual([seed, false]);
      if (new Set(on.leads).size > 1) flipsOn++;
      if (new Set(off.leads).size > 1) flipsOff++;
      if (off.v.tie) tiesOff++;
      if (on.v.winner !== off.v.winner) differs++;
    }
    // measured: the crown changed in the last 0.5 s on 3 of these battles without the flag (seeds 8, 19 and 24, a draw) and on 1
    // with it (seed 8, two averages crossing); 18 and 2 of the 108 battles judged at the limit on seeds 1–100 in both worlds (4 with
    // the Z-g2 review's pick, steadyThreadCandidates(): seed 66 too, its winner the same)
    expect(flipsOn).toBeLessThan(flipsOff);
    expect(tiesOff).toBeGreaterThan(0);
    expect(differs).toBeGreaterThan(0);
  });

  it("keeps the rig's hard constraint: the chosen ball takes a steady verdict in the web style", { timeout: 60_000 }, () => {
    for (const chosen of [1, 2, 3]) {
      const engine = web(1, WORLDS[0], { steady: true }, chosen);
      const v = engine.getStringBattleView();
      while (!v.finished) step(engine);
      expect([chosen, v.winner]).toEqual([chosen, chosen]);
    }
  });

  // (Z-g2 review) the average picks among the survivors within one live thread of the most at the limit: a 15 s limit's seed 16
  // read 0,4,0,2 on the HUD and crowned the 2 on its average. Seeds 1–100 in both worlds: such a crown on 4 of 200 runs at 15 s,
  // 6 at 10 s and 2 under the collide rule, none at 25 s, and no other winner moves (Z-g2-fix notes)
  it("crowns no ball two live threads or more behind another at the limit", { timeout: 120_000 }, () => {
    const fighters = (threads: number[]) => threads.map((n) => ({ alive: n > 0, lives: n > 0 ? 1 : 0, strings: new Array<number>(n).fill(0) }));
    expect(steadyThreadCandidates(fighters([0, 4, 0, 2]), -1)).toEqual([1]);
    expect(steadyThreadCandidates(fighters([3, 0, 0, 4]), -1)).toEqual([0, 3]);
    expect(steadyThreadCandidates(fighters([5, 2, 6, 5]), -1)).toEqual([0, 2, 3]);
    expect(steadyThreadCandidates(fighters([0, 4, 0, 2]), 3)).toEqual([3]); // (the rig's chosen ball, whatever it holds)
    const s = settingsFromSearchParams(new URLSearchParams(`${START}&sbv=1`.replace("sbd=25", "sbd=15")));
    expect([s.sbDuration, s.sbSteady]).toEqual([15, true]);
    let judged = 0;
    let narrowed = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const engine = createEngineForSettings(physicsConfigOfSettings(s, WORLDS[0]), "stringBattle", modeSettingsOfSettings(s), seed);
      const v = engine.getStringBattleView();
      while (!v.finished) step(engine);
      if (v.finishedMs < 15_000 - 1e-6) continue; // a knockout: the last ball standing
      judged++;
      const threads = v.fighters.map((f) => (f.alive ? f.strings.length : 0));
      expect([seed, threads[v.winner] >= Math.max(...threads) - 1]).toEqual([seed, true]);
      expect([seed, v.winner, v.tie]).toEqual([seed, steadyLeaders(steadyThreadCandidates(v.fighters, v.forcedWinner), v.steadyThreads!)[0], false]);
      if (steadyLeaders(timeoutLeaders(v.fighters, v.forcedWinner, "lives"), v.steadyThreads!)[0] !== v.winner) narrowed++;
    }
    expect(judged).toBeGreaterThan(12);
    expect(narrowed).toBeGreaterThan(0); // (seed 16: the ball with 4 threads, not the one with 2)
  });
});

describe("--- calm-finale --- String Battle's finale pulse", () => {
  it("pulses the halos and the ring smoothly, slower than 3 times a second", () => {
    expect((SB_FINALE_PULSE * 1000) / (2 * Math.PI)).toBeLessThan(3);
    // a web-style duel is in its finale from the start (two balls): record the halos' alpha frame by frame
    const engine = createEngineForSettings(
      { width: 800, height: 450, gravity: 0, bounce: 1, damping: 0, ballSpeed: 400, rotationSpeed: 1, wallCount: 7, gapSize: 0.4, ballColor: "#ffffff", ballRadius: 8, audioIntensity: 0 },
      "stringBattle",
      { bouncierEnabled: false, countdownTotal: 10, countdownRandom: false, colorMatchColorCount: 7, accumulationTimerMax: 4000, spikesEnabled: false, spikeCount: 6, multiplySpawnCount: 3, shatterSegmentsPerWall: 18, shatterHpPerSegment: 1, growRate: 5, portalCount: 3, twoBalls: false, drop: {}, box: {}, stringBattle: { style: "web", balls: 2 } },
      5,
    );
    for (let i = 0; i < 30; i++) step(engine);
    const v = engine.getStringBattleView();
    expect([v.finale, v.finished]).toEqual([true, false]);
    const alphas: number[] = [];
    let haloAlpha = -1;
    const base = noopCtx();
    const ctx = new Proxy(base as unknown as Record<string, unknown>, {
      get: (t, key) => (key === "drawImage" ? () => void (haloAlpha < 0 && (haloAlpha = t.globalAlpha as number)) : (t as Record<string, unknown>)[key as string]),
      set: (t, key, value) => {
        t[key as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    const layer = new StringBattleLayer();
    const o: StringBattleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_BATTLE_LABELS, nowMs: 0, simDtMs: STEP, contacts: null, width: 800, height: 450 };
    const t0 = engine.getElapsedMs();
    for (let k = 0; k < 120; k++) {
      const at = { ...o, nowMs: t0 + k * STEP };
      layer.drawStage(ctx, v, engine.getBalls(), at);
      haloAlpha = -1;
      layer.drawBodies(ctx, v, at);
      alphas.push(haloAlpha);
    }
    expect(layer.strobeFrames).toBe(120);
    // smooth: no frame jumps by more than a tenth (a strobe switched 1 <-> 0.25); slow: at most 3 swells in 2 s (it swelled about 24 times)
    let jump = 0;
    let swells = 0;
    for (let k = 1; k < alphas.length; k++) {
      jump = Math.max(jump, Math.abs(alphas[k] - alphas[k - 1]));
      if (k > 1 && alphas[k - 1] > alphas[k - 2] && alphas[k - 1] >= alphas[k]) swells++;
    }
    expect(Math.min(...alphas)).toBeGreaterThanOrEqual(0.4 - 1e-9);
    expect(Math.max(...alphas) - Math.min(...alphas)).toBeGreaterThan(0.4);
    expect(jump).toBeLessThan(0.1);
    expect(swells).toBeLessThanOrEqual(6);
  });
});
