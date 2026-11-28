import { describe, expect, it } from "vitest";
import { createHash } from "crypto";
import { finderRequestOfSettings, modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { clipPacingFindSec, clipStartSettings } from "@/lib/clipPacing";
import { AIMED_LAUNCH_CLEARANCE } from "@/lib/physics/modes/accumulation";
import { TWO_PI } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings, simulateSeed } from "@/lib/simulation/finder";
import { pageFinderRequest } from "@/lib/simulation/pageFinderRequest";
import { onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings";
import { startSettings } from "@/lib/studioLooks";
import { modeDetail } from "@/lib/agentKit/modeCatalog";
import type { PhysicsEngine } from "@/lib/physics/engine";
import en from "../messages/en.json";

/*
 * --- aimed-launch --- (round two A10a) Accumulation's aimed first launch (lib/physics/modes/accumulation.ts; final review
 * m1-accumulation-duds: 1 in 6 first visits was over in under a second, "after 0 frozen balls"):
 *  - an option (`accumulationAim`, URL `aim`), off at the link base: off, a run is the one it always was, draw for draw;
 *  - on, the first ball leaves at least 60 degrees from the gap and its rebounds are turned off the gap until it freezes, so no
 *    run ends before the first freeze; the studio's start look turns it on, with ball speed 500 and the card's ring of 4 px.
 */

const STEP = 1000 / 60;
const LAPTOP = { width: 800, height: 450 };
const PHONE = { width: 450, height: 450 };

function engineOf(s: SimulatorSettings, seed: number, world = LAPTOP): PhysicsEngine {
  const request = finderRequestOfSettings(s, world, 60);
  return createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
}

function linkOf(query: string): SimulatorSettings {
  return settingsFromSearchParams(new URLSearchParams(query));
}

/** The run's end (frames), its frozen balls and a digest of its sounds and of every ball's position twice a second. */
function runDigest(s: SimulatorSettings, seed: number) {
  const engine = engineOf(s, seed);
  const hash = createHash("sha256");
  let end = -1;
  for (let f = 1; f <= 60 * 40; f++) {
    engine.update(STEP, 0);
    for (const ev of engine.consumeSoundEvents()) hash.update(`${f}|${ev.type}|${ev.frequency ?? ""}|${ev.ringVoice ?? ""};`);
    if (f % 30 === 0) for (const b of engine.getBalls()) hash.update(`${f}:${Math.round(b.x * 1000)},${Math.round(b.y * 1000)};`);
    if (engine.isSimulationFinished()) {
      end = f;
      break;
    }
  }
  return { end, frozen: engine.getFrozenBalls().length, digest: hash.digest("hex").slice(0, 16) };
}

function pageRequest(s: SimulatorSettings, world: { width: number; height: number }) {
  return pageFinderRequest(s, { physicsConfig: physicsConfigOfSettings(s, world), targetSec: 30, toleranceSec: 0.5, maxSeeds: 1000, depthBudgetMs: 0, panelTargetSec: 30, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(s), paintPicture: false });
}

describe("--- aimed-launch --- the setting and the link", () => {
  it("is off at the link base, a switch of its own key, and a real boolean in links and presets", () => {
    const base = defaultSettings("accumulation");
    expect(base.accumulationAim).toBe(false);
    expect(settingsToSearchParams(base).toString()).toBe("mode=accumulation");
    expect(linkOf("mode=accumulation").accumulationAim).toBe(false);
    const on = { ...base, accumulationAim: true };
    expect(settingsToSearchParams(on).get("aim")).toBe("1");
    expect(linkOf(settingsToSearchParams(on).toString())).toEqual(on);
    expect(linkOf("mode=accumulation&aim=0").accumulationAim).toBe(false);
    expect(linkOf("mode=accumulation&aim=yes").accumulationAim).toBe(false);
    expect(presetToSettings({ mode: "accumulation", accumulationAim: true }).accumulationAim).toBe(true);
    expect(presetToSettings({ mode: "accumulation", accumulationAim: "1" as unknown as boolean }).accumulationAim).toBe(false);
    expect(presetToSettings({ mode: "accumulation" }).accumulationAim).toBe(false);
  });

  it("reaches the finder only when on, and the modes tool lists it with its key", () => {
    const base = defaultSettings("accumulation");
    expect("accumulationAim" in modeSettingsOfSettings(base)).toBe(false);
    expect(modeSettingsOfSettings({ ...base, accumulationAim: true }).accumulationAim).toBe(true);
    const detail = modeDetail("accumulation", en)!;
    expect(detail.fieldList.find((f) => f.key === "accumulationAim")).toMatchObject({ default: false, url: "aim", engine: true, roundTrip: true, resolved: true });
    expect(detail.linkProblems).toEqual([]);
  });
});

describe("--- aimed-launch --- off: every run as it was", () => {
  // computed on the code before the option (round two A10a, on 70a5fd86): the link base, the start look before the step and the
  // card's spiked look, seeds 1–3 in the laptop world – the same balls, sounds and ends with the option off (and without the key)
  const BEFORE: Record<string, { end: number; frozen: number; digest: string }> = {
    "mode=accumulation#1": { end: 860, frozen: 3, digest: "42f648d983dc0b41" },
    "mode=accumulation#2": { end: 1999, frozen: 8, digest: "7b1b39862cc1623c" },
    "mode=accumulation#3": { end: 550, frozen: 2, digest: "1de2585f20a02f95" },
    "mode=accumulation&at=3&gap=0.35&s=450&glow=1#1": { end: 2278, frozen: 12, digest: "032b79907688d6b7" },
    "mode=accumulation&at=3&gap=0.35&s=450&glow=1#2": { end: 441, frozen: 2, digest: "c7cf297c46abdb73" },
    "mode=accumulation&at=3&gap=0.35&s=450&glow=1#3": { end: 880, frozen: 4, digest: "9f60087f1efb909b" },
    "mode=accumulation&at=3&gap=0.35&s=450&spikes=1&wt=4#1": { end: 417, frozen: 6, digest: "e382ab68152dc20b" },
    "mode=accumulation&at=3&gap=0.35&s=450&spikes=1&wt=4#2": { end: 153, frozen: 2, digest: "5888a12f2b488390" },
    "mode=accumulation&at=3&gap=0.35&s=450&spikes=1&wt=4#3": { end: 984, frozen: 13, digest: "cbb7097a71443fc0" },
  };
  it("replays the runs of the code before it, the draws in the same order", () => {
    for (const [key, want] of Object.entries(BEFORE)) {
      const [query, seed] = key.split("#");
      expect([key, runDigest(linkOf(query), Number(seed))]).toEqual([key, want]);
      expect([key, "aim=0", runDigest(linkOf(`${query}&aim=0`), Number(seed))]).toEqual([key, "aim=0", want]);
    }
  });
});

describe("--- aimed-launch --- on", () => {
  it("launches the first ball at least 60 degrees from the gap, on every seed", () => {
    const s = startSettings("accumulation");
    for (let seed = 1; seed <= 40; seed++) {
      const engine = engineOf(s, seed);
      const ball = engine.getBalls()[0];
      const gap = engine.getCircularWalls()[0].gaps[0];
      const away = (edge: number) => {
        let d = (((Math.atan2(ball.vy, ball.vx) - edge) % TWO_PI) + TWO_PI) % TWO_PI;
        if (d > Math.PI) d = TWO_PI - d;
        return d;
      };
      expect([seed, Math.min(away(gap.startAngle), away(gap.endAngle)) >= AIMED_LAUNCH_CLEARANCE - 1e-9]).toEqual([seed, true]);
    }
  });

  it("ends no run of the start look before the first freeze: none under 3 s on seeds 1–12 in both page worlds", { timeout: 60_000 }, () => {
    const s = startSettings("accumulation");
    expect(s.accumulationAim).toBe(true);
    for (const world of [LAPTOP, PHONE]) {
      const request = pageRequest(s, world);
      for (let seed = 1; seed <= 12; seed++) {
        const sec = simulateSeed(seed, request, 60_000) / 1000;
        expect([world.width, seed, sec >= 3]).toEqual([world.width, seed, true]);
      }
    }
  });

  it("keeps the first ball in until it freezes, at the link base's values too", () => {
    for (const s of [startSettings("accumulation"), { ...defaultSettings("accumulation"), accumulationAim: true }]) {
      for (let seed = 1; seed <= 12; seed++) {
        const engine = engineOf(s, seed);
        for (let f = 1; f <= 60 * 60 && !engine.isSimulationFinished(); f++) engine.update(STEP, 0);
        expect([seed, engine.getFrozenBalls().length >= 1]).toEqual([seed, true]);
      }
    }
  });

  it("is deterministic: a seed replays, a restart replays the same run", () => {
    const s = startSettings("accumulation");
    expect(runDigest(s, 7)).toEqual(runDigest(s, 7));
    const engine = engineOf(s, 7);
    const run = () => {
      const out: number[] = [];
      for (let f = 1; f <= 600; f++) {
        engine.update(STEP, 0);
        if (f % 60 === 0) out.push(...engine.getBalls().map((b) => Math.round(b.x * 1000)));
      }
      return out;
    };
    const first = run();
    engine.initMode("accumulation");
    expect(run()).toEqual(first);
  });

  it("is the start look's, with its own Find target; a run without it keeps the page's 30", () => {
    expect(clipStartSettings("accumulation")).toEqual({ accumulationTime: 3, gapSize: 0.35, ballSpeed: 500, showGlow: true, wallThickness: 4, accumulationAim: true });
    expect(clipPacingFindSec(startSettings("accumulation"))).toBe(15.5);
    expect(clipPacingFindSec({ ...startSettings("accumulation"), wallThickness: 2 })).toBe(15.5);
    expect(clipPacingFindSec({ ...startSettings("accumulation"), accumulationAim: false })).toBe(30);
  });
});
