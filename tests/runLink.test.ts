import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_PARAM, exportSecondsOf, linkSeedOf, linkWithSeed, shareSeedOf, withLinkSeed } from "@/lib/runLink";
import { parseSeed } from "@/lib/recording/batch";
import { shareCodeUrl } from "@/lib/shareCode";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

/*
 * --- run-link --- The seed a studio link carries while a run is pinned (lib/runLink.ts): the address bar and the copied
 * share link name it, so the link opens the same run, and lose it once the run is no longer pinned.
 */

describe("the seed a link carries", () => {
  it("is the pinned seed, never one during a split-screen race or a daily challenge", () => {
    expect(linkSeedOf({ pinned: 899165806, arenaCount: 1, daily: false })).toBe(899165806);
    expect(linkSeedOf({ pinned: 0, arenaCount: 1, daily: false })).toBe(0);
    expect(linkSeedOf({ pinned: -12, arenaCount: 1, daily: false })).toBe(-12);
    expect(linkSeedOf({ pinned: null, arenaCount: 1, daily: false })).toBeNull();
    expect(linkSeedOf({ pinned: 7, arenaCount: 2, daily: false })).toBeNull();
    expect(linkSeedOf({ pinned: 7, arenaCount: 1, daily: true })).toBeNull();
    expect(linkSeedOf({ pinned: Number.NaN, arenaCount: 1, daily: false })).toBeNull();
  });

  it("goes into the address with every other parameter kept, and comes out again", () => {
    expect(withLinkSeed("?mode=pendulum&bc=12", 7)).toBe("mode=pendulum&bc=12&seed=7");
    expect(withLinkSeed("mode=pendulum&seed=3&bc=12", 7)).toBe("mode=pendulum&seed=7&bc=12");
    expect(withLinkSeed("?mode=pendulum&seed=7&bc=12&utm_source=tiktok", null)).toBe("mode=pendulum&bc=12&utm_source=tiktok");
    expect(withLinkSeed("", null)).toBe("");
    expect(withLinkSeed("?daily=2026-11-21&mode=classic", 5)).toBe("daily=2026-11-21&mode=classic&seed=5");
    // what the page reads back on load is the same seed
    expect(parseSeed(new URLSearchParams(withLinkSeed("?mode=classic", 1655893239)).get(SEED_PARAM))).toBe(1655893239);
    expect(parseSeed(new URLSearchParams(withLinkSeed("?mode=classic", -42)).get(SEED_PARAM))).toBe(-42);
  });

  it("goes into a short share link and a long one, its path and hash untouched", () => {
    const short = shareCodeUrl("https://example.test/en/simulator/", "q1bKzU9JVbJSSs5JLC7OTFaqBQA");
    expect(linkWithSeed(short, 899165806)).toBe("https://example.test/en/simulator/?c=q1bKzU9JVbJSSs5JLC7OTFaqBQA&seed=899165806");
    expect(linkWithSeed(short, null)).toBe(short);
    expect(linkWithSeed("https://example.test/en/simulator/?mode=classic&seed=1#studio", 2)).toBe("https://example.test/en/simulator/?mode=classic&seed=2#studio");
    expect(linkWithSeed("https://example.test/en/simulator/?seed=1", null)).toBe("https://example.test/en/simulator/");
    expect(linkWithSeed("/pl/simulator/", 9)).toBe("/pl/simulator/?seed=9");
  });
});

// --- whole-run-export --- (round four S2.3) Export this run renders the run that just ended: its file lasts the whole run, the
// run's finish and its end hold inside it, even when the run outlasts the Clip Length (a 36.4 s run gave a 30.0 s file)
describe("the length of a run's file", () => {
  it("is the Clip Length when the run ended inside it", () => {
    expect(exportSecondsOf(30, 12.3)).toBe(30);
    expect(exportSecondsOf(30, 28.9)).toBe(30);
    expect(exportSecondsOf(30, 29)).toBe(30);
    expect(exportSecondsOf(15, 0)).toBe(15);
  });

  it("is the run's length rounded up and a second more when the run lasted longer", () => {
    expect(exportSecondsOf(30, 36.4)).toBe(38);
    expect(exportSecondsOf(30, 29.01)).toBe(31);
    expect(exportSecondsOf(30, 30)).toBe(31);
    expect(exportSecondsOf(10, 61.5)).toBe(63);
    // the file always holds the run's finish and a second after it, and never less than the Clip Length
    for (const run of [0.1, 9.99, 28.9, 29.5, 30, 30.01, 36.4, 119.2]) {
      expect(exportSecondsOf(30, run)).toBeGreaterThanOrEqual(run + 1);
      expect(exportSecondsOf(30, run)).toBeGreaterThanOrEqual(30);
    }
  });

  it("keeps the Clip Length for a length that is no number", () => {
    expect(exportSecondsOf(30, Number.NaN)).toBe(30);
    expect(exportSecondsOf(30, Number.POSITIVE_INFINITY)).toBe(30);
    expect(exportSecondsOf(30, -1)).toBe(30);
  });

  it("is what the run-end card's Export this run asks the fast export for, and only it (the bar's and the batch's keep the Clip Length)", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    const start = sim.slice(sim.indexOf("const startFastExport = useCallback("), sim.indexOf("const cancelFastExport = useCallback("));
    expect(start).toContain("exportSecondsOf(s.recordingDuration, untilSec)");
    // the length, the frames estimate and the slow motion's clip all follow it
    // (the estimate counts to the finished run's own end, never past the clip's: expectedExportFrames, tests/fastRender.test.ts)
    expect(start).toContain("frames: expectedExportFrames(clipSec, expectedSec, fps)");
    expect(start).toMatch(/let expectedSec: number \| undefined;\s*if \(!batchJob && typeof untilSec === "number"\) \{[^}]*expectedSec = untilSec \+/);
    expect(start).toContain("durationSec: clipSec,");
    expect(start).toContain("1000 * clipSec)");
    expect(start).not.toMatch(/s\.recordingDuration \* fps|durationSec: s\.recordingDuration|1000 \* s\.recordingDuration/);
    const call = sim.slice(sim.indexOf("<RunEndCard"), sim.indexOf("/>", sim.indexOf("<RunEndCard")));
    expect(call).toContain("startFastExport(runEnd.seconds)");
    expect(sim.match(/startFastExport\(runEnd\.seconds\)/g)).toHaveLength(1);
    // and it is off, and busy, while an export runs
    expect(call).toMatch(/exportDisabled=\{fastRunning \? "busy" : /);
  });
});

// --- first-run-seed --- (round four S2.3) the page's first run, with no seed pinned, plays the run its seed names: the engine
// was set up in an 800 × 600 world before the canvas measured the stage, so Last One In's first run and its seed's link played
// two runs (16.1 s against 19.2 s on one seed). The pin effect sets it up once more on the same seed, in the measured world
describe("the page's first run", () => {
  const sim = read("src/components/simulator/Simulator.tsx");
  const effect = sim.slice(sim.indexOf("const urlSeedPinned = useRef(false);"), sim.indexOf("// --- end first-run-seed ---"));

  it("is set up again on its own seed in the measured world once the engine is ready, and the seed stays unpinned", () => {
    expect(effect).toContain("if (urlSeed !== null) pinBotSeed(urlSeed);");
    const own = effect.slice(effect.indexOf("else {"));
    expect(own).toContain("if (engine && engine.getPinnedSeed() === null && own.arenaCount < 2 && !dailyAtLoad) {");
    const steps = ["const seed = engine.getSeed();", "engine.setSeed(seed);", "engine.setConfig({ ballRadius: own.ballRadius });", "initEngineForMode(engine, own);", "engine.setSeed(null);"];
    let at = 0;
    for (const step of steps) {
      const next = own.indexOf(step, at);
      expect(next, step).toBeGreaterThanOrEqual(at);
      at = next + step.length;
    }
  });

  it("is set up before a play-on-arrival run starts and before a daily challenge pins its seed (their effects come later)", () => {
    const at = sim.indexOf("// --- end first-run-seed ---");
    expect(at).toBeGreaterThan(0);
    expect(sim.indexOf("// --- play-on-arrival --- (round two C2, J-1)")).toBeGreaterThan(at);
    expect(sim.indexOf("const daily = useDailyChallenge({")).toBeGreaterThan(at);
    // the canvas's first measure (a child's effect, so before this one) sets the world it plays in
    expect(read("src/components/simulator/Canvas.tsx")).toContain("engine.setConfig({ width: world.width, height: world.height });");
  });
});

// --- share-midrun --- (round four S4.1, owner decision D7) the bar's Share pressed mid-run copies a link that replays the run on
// the stage: Classic at 3.1 s copied .../simulator/?c=... with no seed while the canvas played seed 810213316
describe("the seed the bar's Share copies", () => {
  it("is the seed of the run on the stage once a run has started, pinned or not", () => {
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: false, seed: 810213316 })).toBe(810213316);
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: false, seed: 0 })).toBe(0);
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: false, seed: -42 })).toBe(-42);
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: false, seed: 7.9 })).toBe(7);
  });

  it("is none before a run, in a split-screen race, under a daily challenge and without a seed: the link's own then", () => {
    expect(shareSeedOf({ started: false, arenaCount: 1, daily: false, seed: 810213316 })).toBeUndefined();
    expect(shareSeedOf({ started: true, arenaCount: 2, daily: false, seed: 810213316 })).toBeUndefined();
    expect(shareSeedOf({ started: true, arenaCount: 4, daily: false, seed: 810213316 })).toBeUndefined();
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: true, seed: 810213316 })).toBeUndefined();
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: false, seed: null })).toBeUndefined();
    expect(shareSeedOf({ started: true, arenaCount: 1, daily: false, seed: Number.NaN })).toBeUndefined();
  });

  it("goes into the link the bar's Share copies, and only there: the end card's and the export result's keep their run's seed", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    const copy = sim.slice(sim.indexOf("const copyShareLink = useCallback("), sim.indexOf("/* ------------------------------------------------------------ canvas labels */"));
    expect(copy).toContain("runSeed !== undefined ? runSeed : (shareSeedOf({ started: isStarted, arenaCount: settings.arenaCount, daily: dailyOn, seed: engineRef.current?.getSeed() ?? null }) ?? currentLinkSeed())");
    expect(copy).toMatch(/\[shortShareLink, currentLinkSeed, isStarted, settings\.arenaCount, dailyOn/);
    expect(sim).toContain("onCopyLink={() => void copyShareLink(runEnd.seed)}");
    expect(sim).toContain("void copyShareLink(exportResult.seed)");
    expect(sim.match(/shareSeedOf\(/g)).toHaveLength(1);
  });
});
