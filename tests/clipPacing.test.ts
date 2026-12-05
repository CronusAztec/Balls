import { describe, expect, it } from "vitest";
import { DAILY_POOL } from "@/lib/dailyCore";
import { FINGERPRINT_CONFIG, FINGERPRINT_MODE_SETTINGS } from "@/lib/agentKit/fingerprint";
import { finderRequestOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest"; // --- find-target-follows --- (physicsConfigOfSettings: the page's world)
import { RECIPES, SERIES_ROSTER } from "@/lib/bot/playbook";
import { DEFAULT_RING_ESCAPE_FIELDS } from "@/lib/physics/ringEscape";
import { clipPacingDefaults, clipPacingFindSec, clipStartSettings, nextFindTarget, type FindTargetAuto } from "@/lib/clipPacing"; // --- find-target-follows --- (round two A2b: the target, the lookup)
import { COLOR_MATCH_SEGMENT_CHOICES, DEFAULT_COLOR_MATCH_SEGMENTS, isColorMatchSegments } from "@/lib/physics/modes/colorMatch";
import { DEFAULT_MERGE_RING_SETTINGS } from "@/lib/physics/modes/mergeRing";
import { DEFAULT_PENDULUM_SETTINGS } from "@/lib/physics/modes/pendulum";
import { DEFAULT_POLYRHYTHM_SETTINGS } from "@/lib/physics/modes/polyrhythm";
import { DEFAULT_SPIRAL_GLASS_SETTINGS } from "@/lib/physics/modes/spiralGlass";
import { perfectShotIndex } from "@/lib/physics/modes/bullseye"; // --- finales-in-clip --- (review fix)
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings, fixedRunDurationSec, simulateSeed } from "@/lib/simulation/finder";
import { lookPatch, lookRow, startSettings } from "@/lib/studioLooks"; // --- pace-as-look --- (the page's pace: what the page itself starts a mode in) --- find-target-follows --- (the Looks row)
import { onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings"; // --- find-target-follows ---
import { pageFinderRequest } from "@/lib/simulation/pageFinderRequest"; // --- find-target-follows --- (the page's own Find request)
import { hoopsClipSec } from "@/lib/physics/hoopsFields"; // --- weak-start-looks --- (round two A8b)

/*
 * --- clip-pacing --- The page's own defaults of the modes whose default run did not end inside the default 30 s clip
 * (lib/clipPacing.ts), and Color Match's segment count as a setting:
 *  - what each mode starts with, and that no other mode's defaults moved;
 *  - the default run's own end inside 27 s (the end banner's 2 s still fit a 30 s clip), measured on seeds 1–12 in the
 *    laptop world and the phone world;
 *  - only start looks (--- pace-as-look --- round two A3a: the pace left the link base): the modes' own constants, the link
 *    base and the fingerprint recipe are what they were, a link that names a value keeps it, and the cards, the gallery and the
 *    daily looks that play a pace write it out;
 *  - nothing the crew's role-eval corpus pins moved: Classic's ring sounds and Accumulation's defaults stay as they were.
 */

const PACED: ModeId[] = ["target", "colorMatch", "pendulum", "polyrhythm", "mergeRing", "spiralGlass", "shatter" /* --- shatter-demolition --- */, "territory" /* --- territory-swing --- */, "runner", "vortex", "bullseye", "race", "journey", "orbGrid", "maze", "paddle" /* --- finales-in-clip --- */];
const WORLDS = [
  { width: 800, height: 450 },
  { width: 450, height: 450 },
];

// --- gallery-in-clip --- (A-g5 review) three of 1.17.0's gallery links as it wrote them (literals of its src/content/gallery.ts,
// never read from today's, whose looks play other runs since round two A6): their old runs and the Find targets of those runs stay
const GALLERY_1_17_0 = {
  "galaxy-pendulum": "mode=pendulum&pwn=30&pwtr=0.6&glow=1&rwalls=0&cc=%237cffcb&bc=%23ffffff&bc2=%23c084fc&lc=%237cffcb&pwl=galaxy&theme=aurora&bgt=gradient&bg1=%23020024&bg2=%23093637&ps=bubbles&trc=%237cffcb%2C%23c084fc&seed=132967117",
  "neon-vortex": "mode=vortex&glow=1&rwalls=0&cc=%23ff00e6&bc=%2300f0ff&bc2=%23faff00&lc=%2300f0ff&face=cute&theme=neon&bgt=gradient&bg1=%230b0014&bg2=%231f0040&ps=sparks&trc=%2300f0ff%2C%23ff00e6&vxn=20&seed=199343859",
  "rainbow-paint": "mode=paint&g=100&r=14&glow=1&seed=914903224",
} as const;

/** The default run of `mode` for `seed` in `world`: when it ends (s), or −1 when it has not by `maxSec`. */
function endOf(mode: ModeId, seed: number, world: { width: number; height: number }, maxSec = 45): number {
  const request = finderRequestOfSettings(startSettings(mode), world, maxSec);
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  for (let frame = 1; frame <= maxSec * 60; frame++) {
    engine.update(1000 / 60, 0);
    engine.consumeSoundEvents();
    if (engine.isSimulationFinished()) return frame / 60;
  }
  return -1;
}

describe("the page's own defaults", () => {
  it("gives each paced mode its measured settings, and no other mode any", () => {
    expect(clipPacingDefaults("classic")).toEqual({});
    expect(clipPacingDefaults("target")).toEqual({ targetCount: 7, ballSpeed: 700, showGlow: true });
    expect(clipPacingDefaults("colorMatch")).toEqual({ colorMatchSegments: 8, colorMatchColorCount: 3, ballSpeed: 700, showGlow: true });
    expect(clipPacingDefaults("accumulation")).toEqual({});
    expect(clipPacingDefaults("pendulum")).toEqual({ pwCycleSeconds: 24, pwBaseOscillations: 20 });
    expect(clipPacingDefaults("polyrhythm")).toEqual({ prCycleSeconds: 24 });
    expect(clipPacingDefaults("mergeRing")).toEqual({ mrInterval: 0.4, mrSpawnTiers: 3, mrGravity: 3 }); // --- merge-ring-staged ---
    expect(clipPacingDefaults("spiralGlass")).toEqual({ sgGlassHp: 1 });
    expect(clipPacingDefaults("shatter")).toEqual({ wallCount: 6, shatterSegments: 36, shatterHits: 2, shatterEvenBricks: true }); // --- shatter-demolition --- (--- shatter-even-bricks ---)
    expect(clipPacingDefaults("territory")).toEqual({ tyRadius: 4, tyPowerEvery: 2 }); // --- territory-swing ---
    for (const mode of MODE_IDS) {
      const own = clipPacingDefaults(mode);
      expect(Object.keys(own).length > 0, mode).toBe(PACED.includes(mode));
      const d = startSettings(mode) as unknown as Record<string, unknown>;
      for (const [key, value] of Object.entries(own)) expect(d[key], `${mode}.${key}`).toBe(value);
    }
    // a mode that is not paced keeps the core defaults: Multiply's gap and speed, Portal's seven rings, the feature's own values
    const multiply = defaultSettings("multiply");
    expect([multiply.gapSize, multiply.ballSpeed, multiply.wallCount, multiply.showGlow, multiply.screenShake, multiply.ringSound]).toEqual([0.3, 400, 7, false, 0, false]);
    expect([multiply.pwCycleSeconds, multiply.prCycleSeconds, multiply.mrTiers, multiply.sgGlassHp, multiply.colorMatchSegments, multiply.targetCount]).toEqual([60, 30, 7, 2, 12, 10]);
    expect([multiply.mrInterval, multiply.mrSpawnTiers, multiply.mrGravity]).toEqual([0.9, 2, 1]); // --- merge-ring-staged ---
    // Classic, the page's first mode, is as it was
    const classic = defaultSettings("classic");
    expect([classic.wallCount, classic.gapSize, classic.ballSpeed]).toEqual([7, 0.4, 400]);
  });

  it("leaves the modes' own constants and the fingerprint's recipe alone: no pinned run moves", () => {
    expect([DEFAULT_PENDULUM_SETTINGS.cycleSeconds, DEFAULT_PENDULUM_SETTINGS.baseOscillations]).toEqual([60, 51]);
    expect(DEFAULT_POLYRHYTHM_SETTINGS.cycleSeconds).toBe(30);
    expect([DEFAULT_MERGE_RING_SETTINGS.tiers, DEFAULT_MERGE_RING_SETTINGS.interval]).toEqual([7, 0.9]);
    expect(DEFAULT_SPIRAL_GLASS_SETTINGS.glassHp).toBe(2);
    expect([FINGERPRINT_CONFIG.wallCount, FINGERPRINT_CONFIG.gapSize, FINGERPRINT_CONFIG.ballSpeed]).toEqual([7, 0.4, 400]);
    expect([FINGERPRINT_MODE_SETTINGS.countdownTotal, FINGERPRINT_MODE_SETTINGS.colorMatchColorCount, FINGERPRINT_MODE_SETTINGS.accumulationTimerMax]).toEqual([10, 7, 4000]);
    // the recipe names no segment count: Color Match runs its own twelve there
    expect(FINGERPRINT_MODE_SETTINGS.colorMatchSegmentCount).toBeUndefined();
    const engine = createEngineForSettings(FINGERPRINT_CONFIG, "colorMatch", FINGERPRINT_MODE_SETTINGS, 12345);
    expect(engine.getColorMatchSegments().length).toBe(DEFAULT_COLOR_MATCH_SEGMENTS);
  });

  // --- pace-as-look --- (round two A3a) the pace is the page's start look, never the link base: a bare link, a preset and a
  // project file that leave the field out read the mode's own value (1.17.0's run), and the start look writes its pace out
  it("keeps a link's own value, reads a bare link on the mode's own values, writes the start look's pace and leaves a default link empty", () => {
    for (const mode of PACED) expect(settingsToSearchParams(defaultSettings(mode)).toString(), mode).toBe(`mode=${mode}`);
    const old = settingsFromSearchParams(new URLSearchParams("mode=target&tc=10&s=400&glow=0"));
    expect([old.targetCount, old.ballSpeed, old.showGlow]).toEqual([10, 400, false]);
    expect(settingsToSearchParams(old).toString()).toBe("mode=target"); // (1.17.0's values are the link base)
    const bare = settingsFromSearchParams(new URLSearchParams("mode=target"));
    expect([bare.targetCount, bare.ballSpeed]).toEqual([10, 400]);
    expect(settingsToSearchParams(startSettings("target")).toString()).toBe("mode=target&s=700&tc=7&glow=1");
    expect(settingsFromSearchParams(new URLSearchParams("mode=target&tc=10&s=400")).targetCount).toBe(10);
    expect(settingsFromSearchParams(new URLSearchParams("mode=pendulum&pwt=60&pwk=51")).pwCycleSeconds).toBe(60);
    // a preset that leaves the field out starts from the link base, one that names it keeps it
    expect(presetToSettings({ mode: "mergeRing" }).mrInterval).toBe(0.9); // --- merge-ring-staged ---
    expect(presetToSettings({ mode: "mergeRing", mrTiers: 6, mrInterval: 0.4 })).toMatchObject({ mrTiers: 6, mrInterval: 0.4 });
  });
});

describe("the default run ends inside the default clip", () => {
  // seeds 1–12, both worlds: how many of the 24 runs end by 27 s (measured when this was written; the seeds are fixed)
  // (--- review fix B3 --- Shatter: seeds 1–24 in one world – its rings follow the shorter side only, 450 px in both worlds,
  // so the two worlds played the very same 12 runs twice)
  const INSIDE: Record<string, number> = { target: 24, colorMatch: 20, mergeRing: 24, spiralGlass: 24, shatter: 23 };
  /** --- merge-ring-staged --- Merge Ring's final forms of those 24 runs (the rest overflowed). */
  const MERGE_RING_FINALS = 16;
  const runsOf = (mode: string): [{ width: number; height: number }, number][] =>
    mode === "shatter" ? Array.from({ length: 24 }, (_, i) => [WORLDS[1], i + 1]) : WORLDS.flatMap((world) => Array.from({ length: 12 }, (_, i) => [world, i + 1] as [typeof world, number]));

  for (const mode of ["target", "colorMatch", "shatter" /* --- shatter-demolition --- (its collapse included) */] as const) {
    it(`${mode}: most seeds are out by 27 s, none in the first 5 s`, () => {
      let inside = 0;
      for (const [world, seed] of runsOf(mode)) {
        const end = endOf(mode, seed, world);
        if (end >= 0 && end <= 27) inside++;
        if (end >= 0) expect(end, `${mode} seed ${seed}`).toBeGreaterThan(5);
      }
      expect(inside).toBe(INSIDE[mode]);
      expect(inside).toBeGreaterThanOrEqual(20); // (five in six: before, none of them was)
    });
  }

  it("pendulum and polyrhythm: back in line at 24.0 s on every seed", () => {
    for (const mode of ["pendulum", "polyrhythm"] as const) for (const world of WORLDS) for (const seed of [1, 7]) expect(endOf(mode, seed, world), mode).toBeCloseTo(24, 1);
  });

  // (--- merge-ring-staged --- Merge Ring's verdict is FINAL FORM or OVERFLOW now, the final form more often: a question with two answers)
  it("mergeRing and spiralGlass: their own endings, a verdict of Merge Ring's and GLASS CLEARED, by 27 s on every seed", { timeout: 60000 }, () => {
    for (const mode of ["mergeRing", "spiralGlass"] as const) {
      let inside = 0;
      let finals = 0;
      for (const world of WORLDS) {
        for (let seed = 1; seed <= 12; seed++) {
          const request = finderRequestOfSettings(startSettings(mode), world, 45);
          const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
          let end = -1;
          for (let frame = 1; frame <= 45 * 60 && end < 0; frame++) {
            engine.update(1000 / 60, 0);
            engine.consumeSoundEvents();
            if (engine.isSimulationFinished()) end = frame / 60;
          }
          if (end >= 0 && end <= 27) inside++;
          if (mode === "mergeRing") {
            const mr = engine.getMergeRingView();
            expect(Math.max(mr.finalMs, mr.overflowMs), `seed ${seed}`).toBeGreaterThan(0);
            if (mr.finalMs > 0) finals++;
          } else expect(engine.getSpiralGlassView().clearedMs, `seed ${seed}`).toBeGreaterThan(0);
        }
      }
      expect(inside, mode).toBe(INSIDE[mode]);
      if (mode === "mergeRing") expect(finals).toBe(MERGE_RING_FINALS);
    }
  });
});

describe("what was measured on the old defaults keeps them", () => {
  it("leaves what the crew's role-eval corpus pins: Classic's ring sounds off, Accumulation's defaults, the ring recipes' own gap and speed", () => {
    // the bot's ring recipes run Classic and Accumulation on the page's defaults, and their plans and measured runs are the
    // corpus a recorded eval answers byte for byte (tests/crewEval.test.ts): a new default there is a new corpus
    const classic = defaultSettings("classic");
    expect([classic.ringSound, classic.showGlow, classic.screenShake, classic.wallCount, classic.gapSize, classic.ballSpeed]).toEqual([DEFAULT_RING_ESCAPE_FIELDS.ringSound, false, 0, 7, 0.4, 400]);
    const accumulation = defaultSettings("accumulation");
    expect([accumulation.accumulationTime, accumulation.gapSize, accumulation.ballSpeed, accumulation.showGlow, accumulation.spikesEnabled]).toEqual([4, 0.3, 400, false, false]);
    const ctx = { rng: () => 0.5, bucket: "standard", ending: "resolved", payoffTarget: 20, roster: SERIES_ROSTER } as unknown as Parameters<(typeof RECIPES)[number]["settings"]>[0];
    for (const id of ["ring-escape", "pip-escape", "maze-race"]) {
      // Classic's pace is the recipe's own: its gap and its speed, named in every plan
      const settings = RECIPES.find((r) => r.id === id)!.settings(ctx) as Partial<SimulatorSettings>;
      expect(typeof settings.gapSize, id).toBe("number");
      expect(typeof settings.ballSpeed, id).toBe("number");
      expect("ringSound" in settings || "accumulationTime" in settings, id).toBe(false);
    }
    // the rhythm recipes name their own cycle
    for (const id of ["pendulum-wave", "polyrhythm"]) {
      const settings = RECIPES.find((r) => r.id === id)!.settings(ctx) as Partial<SimulatorSettings>;
      expect(typeof (settings.pwCycleSeconds ?? settings.prCycleSeconds), id).toBe("number");
    }
  });

  it("keeps 1.17.0's Pendulum Wave preset and the daily Countdown deals on the runs they were picked for", () => {
    // (--- gallery-in-clip --- A-g5 review: 1.17.0's link of the preset, which today's gallery plays on the page's 24 s cycle since
    // round two A6, tests/gallery.test.ts)
    const pendulum = settingsFromSearchParams(new URLSearchParams(GALLERY_1_17_0["galaxy-pendulum"]));
    expect([pendulum.pwCycleSeconds, pendulum.pwBaseOscillations]).toEqual([60, 51]);
    const deal = DAILY_POOL.find((entry) => entry.mode === "target")!;
    const daily = settingsFromSearchParams(new URLSearchParams(`mode=target&${deal.look}`));
    expect([daily.targetCount, daily.ballSpeed, daily.showGlow]).toEqual([6, 400, true]);
  });
});

describe("Color Match's segments as a setting", () => {
  it("is a pick of five counts, twelve unless the page says otherwise", () => {
    expect([...COLOR_MATCH_SEGMENT_CHOICES]).toEqual([6, 8, 12, 16, 24]);
    expect(DEFAULT_COLOR_MATCH_SEGMENTS).toBe(12);
    for (const n of COLOR_MATCH_SEGMENT_CHOICES) expect(isColorMatchSegments(n)).toBe(true);
    for (const n of [0, 7, 12.5, 25, 1e9, Number.NaN, "12", null]) expect(isColorMatchSegments(n)).toBe(false);
    expect(startSettings("colorMatch").colorMatchSegments).toBe(8);
    expect(defaultSettings("classic").colorMatchSegments).toBe(12);
  });

  it("travels in a link and a preset, and refuses what is no count", () => {
    const s = { ...startSettings("colorMatch"), colorMatchSegments: 16 };
    const params = settingsToSearchParams(s);
    expect(params.get("cms")).toBe("16");
    expect(settingsFromSearchParams(params).colorMatchSegments).toBe(16);
    expect(settingsFromSearchParams(new URLSearchParams("mode=colorMatch&cms=12")).colorMatchSegments).toBe(12);
    // (--- pace-as-look --- what is no count falls back to the link base's twelve: the mode's own)
    for (const bad of ["7", "1e9", "-6", "abc", ""]) expect(settingsFromSearchParams(new URLSearchParams(`mode=colorMatch&cms=${bad}`)).colorMatchSegments, bad).toBe(12);
    expect(presetToSettings({ mode: "colorMatch", colorMatchSegments: 24 }).colorMatchSegments).toBe(24);
    expect(presetToSettings({ mode: "colorMatch", colorMatchSegments: 1000 } as never).colorMatchSegments).toBe(12);
    expect(presetToSettings({ mode: "colorMatch", colorMatchSegments: "6" } as never).colorMatchSegments).toBe(12);
    expect(settingsFromSearchParams(new URLSearchParams("mode=colorMatch&cms=8")).colorMatchSegments).toBe(8);
  });

  it("builds the ring the run plays: the finder's engine has as many segments as the setting says", () => {
    for (const count of COLOR_MATCH_SEGMENT_CHOICES) {
      const request = finderRequestOfSettings({ ...startSettings("colorMatch"), colorMatchSegments: count }, WORLDS[0], 30);
      expect(request.modeSettings.colorMatchSegmentCount).toBe(count);
      const engine = createEngineForSettings(request.physicsConfig, "colorMatch", request.modeSettings, 3);
      expect(engine.getColorMatchSegments().length).toBe(count);
      // the colours repeat round the ring, each as often as the others where the count divides
      const colours = new Set(engine.getColorMatchSegments().map((seg) => seg.color));
      expect(colours.size).toBe(3);
    }
  });
});

// --- finales-in-clip --- (B6) the modes whose finale fell after the default clip: their page paces and start looks
describe("--- finales-in-clip --- the finale inside the default clip", () => {
  it("gives each mode its measured page pace, and Hoops and Drawing Machines a start look (their link bases stay: the crew's corpus runs them)", () => {
    expect(clipPacingDefaults("runner")).toEqual({ runnerObstacles: 18, runnerDensity: 0.85 });
    expect(clipPacingDefaults("vortex")).toEqual({ vxRelease: "rings" });
    expect(clipPacingDefaults("bullseye")).toEqual({ byShots: 10, byPerfect: -1 }); // (review fix: the last shot by name)
    expect(clipPacingDefaults("race")).toEqual({ rcTrackLength: 6 });
    expect(clipPacingDefaults("journey")).toEqual({ journeyStages: "rings,pegs,glass,multipliers,funnel,home" });
    expect(clipPacingDefaults("orbGrid")).toEqual({ ogCycle: 26 });
    expect(clipPacingDefaults("maze")).toEqual({ mzFirstOut: true, mzDuration: 25, mzCols: 14 }); // (review fix: 14 columns)
    expect(clipPacingDefaults("paddle")).toEqual({ pdGoal: 20 });
    expect(clipPacingDefaults("hoops")).toEqual({});
    expect(clipPacingDefaults("drawingMachine")).toEqual({});
    expect(clipStartSettings("hoops")).toEqual({ backgroundType: "solid", backgroundColors: ["#0b1020", "#0b1020"], themeId: "", rainbowWalls: true, showWallGlow: true, loopHud: true, hpOmegaStart: 0.56, hpRamp: 24, hpHold: 6, hpReturn: false, hpBed: true }); // (--- weak-start-looks --- round two A8b: ending on all eight up)
    expect(clipStartSettings("drawingMachine")).toEqual({ dmMachine: "orbits", backgroundType: "solid", backgroundColors: ["#05060c", "#05060c"], loopHud: true });
    for (const mode of ["hoops", "drawingMachine"] as const) {
      const start: SimulatorSettings = startSettings(mode);
      expect(settingsFromSearchParams(settingsToSearchParams(start)), mode).toMatchObject(clipStartSettings(mode));
    }
  });

  // measured when this was written (seeds 1–12, both worlds): every run over by 30.0 s, its end card and holds included –
  // Beat Runner 20.1–24.1 s (before: 30.1–34.6 s, none by 30), Sound Vortex 22.5 s (29.1–31.0 s, 5 of 12), Bullseye 23.9–26.5 s
  // (28.6–31.7 s, 6 of 12), Race 18.4–29.7 s, the podium on screen from 26.2 s at the latest (26.1–37.0 s, 10 of 12),
  // Journey 17.4–23.6 s (26.1–38.5 s, 5 of 12), Maze 6.2–27.5 s (8.6–58.8 s, 8 of 12), Paddle Keep-Up 10.6–28.6 s, a win or
  // a GAME OVER (10.6–43.0 s, 7 of 12, every one a GAME OVER)
  it("ends every default run by 30 s, its end card included, never in the first 5 s", { timeout: 180_000 }, () => {
    for (const mode of ["runner", "vortex", "bullseye", "race", "journey", "maze", "paddle"] as const) {
      for (const world of WORLDS) {
        for (let seed = 1; seed <= 6; seed++) {
          const end = endOf(mode, seed, world, 40);
          expect(end, `${mode} seed ${seed} ${world.width}`).toBeGreaterThan(5);
          expect(end, `${mode} seed ${seed} ${world.width}`).toBeLessThanOrEqual(30);
        }
      }
    }
  });

  it("lands Bullseye's last shot in the bull on every seed (before: no bullseye at all on 3 of 12)", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const request = finderRequestOfSettings(startSettings("bullseye"), WORLDS[1], 40);
      const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
      for (let frame = 1; frame <= 40 * 60 && !engine.isSimulationFinished(); frame++) engine.update(1000 / 60, 0);
      const view = engine.getBullseyeView();
      expect(view.perfectShot, `seed ${seed}`).toBe(9);
      expect(view.bullseyes, `seed ${seed}`).toBeGreaterThanOrEqual(1);
    }
  });

  // (--- finales-in-clip --- review fix: the rigged shot was shot 10 by number – shot 10 of 15 in the bull and not the last, and no
  // rigged shot at all below 10 shots; the page's −1 is the last shot, whatever Shots says)
  it("steers Bullseye's last shot into the bull whatever the number of shots", { timeout: 60_000 }, () => {
    expect([perfectShotIndex({ perfect: -1, shots: 8 }), perfectShotIndex({ perfect: -1, shots: 15 }), perfectShotIndex({ perfect: -1, shots: 1 }), perfectShotIndex({ perfect: 10, shots: 8 })]).toEqual([7, 14, 0, -1]);
    for (const shots of [8, 15]) {
      for (const seed of [3, 4]) {
        const request = finderRequestOfSettings({ ...startSettings("bullseye"), byShots: shots }, WORLDS[seed % 2], 60);
        const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
        for (let frame = 1; frame <= 60 * 60 && !engine.isSimulationFinished(); frame++) engine.update(1000 / 60, 0);
        const view = engine.getBullseyeView();
        expect([shots, seed, view.finished, view.perfectShot, view.shotRing[shots - 1]], `${shots} shots, seed ${seed}`).toEqual([shots, seed, true, shots - 1, 0]);
      }
    }
  });
});

// --- find-target-follows --- (round two A2b) Find's target follows the run on the page: the page's own target moves with every
// change that makes another run (a share code, a preset, a project file, the daily, a batch job, the bot's clip, a picker card, the
// Looks row, Reset), a typed one stays while the mode does, and a look's run gets its own measured target
describe("--- find-target-follows --- Find's target follows the run on the page", () => {
  const auto = (mode: ModeId, sec: number): FindTargetAuto => ({ mode, sec });
  /** The page's Find target as Simulator.tsx keeps it: the target, and the one the page last set (its ref). */
  function page(first: SimulatorSettings) {
    let last = auto(first.mode, clipPacingFindSec(first));
    let target = last.sec;
    let typed = false; // (A-g1 review) the page's findTypedRef: the slider or the number field moved it, cleared by a mode change
    return {
      put(settings: SimulatorSettings) {
        const next = auto(settings.mode, clipPacingFindSec(settings));
        if (next.mode !== last.mode) typed = false;
        target = nextFindTarget(last, target, next, typed);
        last = next;
        return target;
      },
      type(sec: number) {
        target = sec;
        typed = true;
      },
    };
  }
  /** `look` of `mode`'s Looks row put on the page's start look (the row's own patch). */
  function onLook(mode: ModeId, look: string): SimulatorSettings {
    const start = startSettings(mode);
    const row = lookRow(mode);
    const found = row.looks.find((entry) => entry.id === look);
    if (!found) throw new Error(`${mode} has no look ${look}`);
    return { ...start, ...lookPatch(row, found, start) };
  }

  it("follows the page's own target, keeps a typed one while the mode stays, and starts a new mode on its own", () => {
    // the page's own: a look, a share code, a preset or Reset put another run on the page
    expect(nextFindTarget(auto("runner", 22), 22, auto("runner", 20.5), false)).toBe(20.5);
    expect(nextFindTarget(auto("runner", 20.5), 20.5, auto("runner", 22), false)).toBe(22);
    // typed: it stays while the mode does, whatever run comes on
    expect(nextFindTarget(auto("runner", 22), 25, auto("runner", 20.5), true)).toBe(25);
    expect(nextFindTarget(auto("runner", 22), 25, auto("runner", 30), true)).toBe(25);
    // (A-g1 review) typed even when it equals a run's own target: a typed 30 stays through a look of 30 and back to the start
    // look's 18 (before, a typed value equal to the page's last own target read as the page's and followed the next run)
    expect(nextFindTarget(auto("classic", 18), 30, auto("classic", 30), true)).toBe(30);
    expect(nextFindTarget(auto("classic", 30), 30, auto("classic", 18), true)).toBe(30);
    // a mode change resets it, typed or not, as picking the mode does
    expect(nextFindTarget(auto("classic", 30), 30, auto("runner", 22), false)).toBe(22);
    expect(nextFindTarget(auto("classic", 30), 12, auto("runner", 22), true)).toBe(22);
    expect(nextFindTarget(auto("runner", 22), 25, auto("classic", 30), true)).toBe(30);
    // nothing changed
    expect(nextFindTarget(auto("runner", 22), 22, auto("runner", 22), false)).toBe(22);
    expect(nextFindTarget(auto("runner", 22), 25, auto("runner", 22), true)).toBe(25);
  });

  // before: a share code (?c=) starts the page on Classic's link base, and only a mode picked on the page set the target, so
  // every paced mode loaded from a code searched for 30 s – Beat Runner, Paddle Keep-Up, Journey, the Maze and Spiral Glass found
  // no seed in 1,000 (final review, modes-missed-25)
  it("gives a paced mode loaded from a share code, a preset or a project file its own target", () => {
    for (const mode of PACED) {
      const own = clipPacingFindSec(startSettings(mode));
      expect([mode, page(defaultSettings("classic")).put(startSettings(mode))]).toEqual([mode, own]);
    }
    expect(PACED.filter((mode) => clipPacingFindSec(startSettings(mode)) !== 30)).toEqual(PACED.filter((mode) => mode !== "territory" && mode !== "orbGrid"));
  });

  it("walks the page's routes: a card, a look, Reset, a typed target and a batch over other modes", () => {
    const studio = page(startSettings("runner"));
    expect(studio.put(onLook("runner", "card"))).toBe(20.5); // the card's denser course
    expect(studio.put(onLook("runner", "retro-runner"))).toBe(25.5); // a gallery look, 24 obstacles
    expect(studio.put(startSettings("runner"))).toBe(22); // Reset: the start look again
    studio.type(24);
    expect(studio.put(onLook("runner", "card"))).toBe(24); // typed: kept through a look
    expect(studio.put(startSettings("runner"))).toBe(24);
    expect(studio.put(startSettings("maze"))).toBe(15); // another mode (a batch job, a share code) starts on its own
    expect(studio.put(onLook("maze", "card"))).toBe(10.5);
    expect(studio.put(startSettings("runner"))).toBe(22); // the page's own settings back: its own target
    // (A-g1 review) a typed target equal to a look's own: the bare studio (Classic's start look, 18), 36 typed, the Challenge look
    // (36) and Plain again keep the 36 the visitor typed (before, Plain took it back to 18) (--- gallery-in-clip --- round two A6:
    // Neon Escape, the look of 30 this walked through, ends in its clip now, with a target of its own)
    const classic = page(startSettings("classic"));
    classic.type(36);
    expect(classic.put(onLook("classic", "daily"))).toBe(36);
    expect(classic.put(startSettings("classic"))).toBe(36);
  });

  it("looks up an exact look first, then the start look, then the pace, then the page's 30", () => {
    // an exact look before the pace: Shatter's card has every field of the pace and a ball of 11
    expect(clipPacingFindSec(startSettings("shatter"))).toBe(15);
    expect(clipPacingFindSec({ ...startSettings("shatter"), ballRadius: 11 })).toBe(13);
    // an exact look needs every field of its run: Beat Runner's density 1 on the pace's 18 obstacles, on 24, and the 1.17.0 course
    // (A-g2 review: the run of the Challenge look, 1.17.0's deal, with a target of its own; a course of its own keeps the page's 30)
    expect(clipPacingFindSec({ ...startSettings("runner"), runnerDensity: 1 })).toBe(20.5);
    expect(clipPacingFindSec({ ...startSettings("runner"), runnerObstacles: 24, runnerDensity: 1 })).toBe(25.5);
    expect(clipPacingFindSec({ ...startSettings("runner"), runnerObstacles: 24, runnerDensity: 0.6 })).toBe(32);
    expect(clipPacingFindSec({ ...startSettings("runner"), runnerObstacles: 20, runnerDensity: 0.6 })).toBe(30);
    // (A-g2 review) a bare link plays the link base, and gets the target of the look whose run that is: Race's and Beat Runner's
    // Challenge looks (1.17.0's deals), Pendulum Wave's 60 s cycle (1.17.0's galaxy-pendulum); a race of its own keeps the page's 30
    expect(["race", "runner", "pendulum"].map((mode) => clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(`mode=${mode}`))))).toEqual([27.5, 32, 60]);
    // --- steady-verdict --- (round two Z1c) String Battle's start look carries the steady verdict; a 1.17.0 link with its clip limit
    // of 25 s, which plays the same battle to the frame without it, keeps the start look's 25 (a link row), another limit the page's 30
    expect(["mode=stringBattle&sbv=1&sbd=25", "mode=stringBattle&sbd=25", "mode=stringBattle&sbd=40", "mode=stringBattle"].map((q) => clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(q))))).toEqual([25, 25, 30, 30]);
    expect(clipPacingFindSec(settingsFromSearchParams(new URLSearchParams("mode=race&rcn=10")))).toBe(30);
    // (--- gallery-in-clip --- A-g5 review) 1.17.0's gallery links play the runs they played then, and keep those runs' targets:
    // Neon Vortex's stagger of twenty, Paint the Circle without the guide, Aurora Galaxy Wave's 60 s cycle
    expect(clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(GALLERY_1_17_0["neon-vortex"])))).toBe(41.5);
    expect(clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(GALLERY_1_17_0["rainbow-paint"])))).toBe(67.5);
    expect(clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(GALLERY_1_17_0["galaxy-pendulum"])))).toBe(60);
    // the start look before the page's 30, with every field of its run; its sounds, effects and glow are its look
    expect(clipPacingFindSec(startSettings("classic"))).toBe(18);
    expect(clipPacingFindSec(defaultSettings("classic"))).toBe(30);
    expect(clipPacingFindSec({ ...startSettings("classic"), gapSize: 0.4 })).toBe(30);
    expect(clipPacingFindSec({ ...startSettings("classic"), ringSound: false, screenShake: 0, showGlow: false, wallBreakStyle: defaultSettings("classic").wallBreakStyle })).toBe(18);
    // the pace, then the page's 30
    expect(clipPacingFindSec(startSettings("runner"))).toBe(22);
    expect(clipPacingFindSec(startSettings("territory"))).toBe(30);
  });

  // measured when this was written: seeds 1–100 in the page's two worlds (800 × 450 and 450 × 450, which agree for these looks),
  // through the page's own request, the target at or above the Find slider's 10 s with the most runs within ± 0.5 s
  // (lib/clipPacing.ts START_FIND_SEC and LOOK_FIND_SEC). Before: the look kept the target its mode started with (the start look's, or 30); "-" marks a look this step
  // leaves where it was
  const TARGETS: Record<string, number> = {
    "classic/start": 18, // before 30 (1 run of 200 within ± 0.5 s; now 27)
    "classic/card": 18, // (0; 26)
    "classic/daily": 36, // (3; 13)
    "classic/neon-escape": 13, // --- gallery-in-clip --- (round two A6: before 30, its runs never ended) --- looks-in-clip --- (round three M1.1: ball speed 650; 82 of 400, seeds 1–200; 30 s: 0; at speed 500 its 21 held 50 of 400)
    "accumulation/start": 15.5, // (5; 20 of 400, seeds 1–200) --- aimed-launch --- (round two A10a: the aimed launch at speed 500; 14.5 before, 12 of 200; A-g7 review: 18 of 400 with the forecast launch and the 60-degree fan)
    "accumulation/card": 18.5, // --- aimed-launch --- (A-g7 review) the start look's six spikes (15.5 s: 2; 19 of 400; 10 s holds 22, whose runs freeze a median 6 balls against 14)
    "multiply/start": 19, // (0; 82)
    "grow/start": 20, // (0; 96) --- weak-start-looks --- (round two A8a: from 20 % at 3 %; its earlier run from 15 % at 4 %, 19.5: 114)
    "illusion/start": 16, // its four cycles, every seed (30 s: "always 16.0 s")
    "illusion/hidden-heart": 21, // (0; 78)
    "collide/start": 19.5, // (0; 192)
    "box/start": 19.5, // (0; 46)
    "box/card": 19.5, // (0; 20)
    "glass/start": 24, // (0; 50)
    "conveyor/start": 24, // (0; 69)
    "conveyor/pastel-conveyor": 21, // (0; 93)
    "conveyor/bowl-overflow": 25.5, // (0; 109)
    "ctf/start": 20, // (8; 12)
    "target/daily": 20, // - (20)
    "pendulum/galaxy-pendulum": 24, // --- gallery-in-clip --- (round two A6) the page's 24 s cycle: IN LINE! at 24.0 s (its 1.17.0 run: 60)
    "polyrhythm/polygon-polyrhythm": 12, // in phase at 12.0 s (before 24)
    "spiralGlass/card": 19.5, // (0; 182)
    "spiralGlass/sunset-spiral": 19.5, // (0; 182)
    "shatter/card": 13, // (2; 22)
    "runner/card": 20.5, // (22; 104)
    "runner/retro-runner": 25.5, // (0; 86)
    "runner/daily": 32, // (20; 44) A-g2 review: 1.17.0's deal on the link base
    "vortex/neon-vortex": 22.5, // --- gallery-in-clip --- (round two A6) the ring release, 22.5 s on every seed (its 1.17.0 run: 41.5)
    "vortex/daily": 30, // (0; 82)
    "bullseye/card": 17.5, // (round two A5: the card plays the start look's run, the pace's target; its earlier run had 10 of its own) (--- paced-start-looks --- round two A9: the start look's shot every 1.4 s, its own target; the pace's 25 before)
    "bullseye/candy-darts": 10.5, // (0; 94)
    "race/grand-prix": 24, // --- gallery-in-clip --- (round two A6) ten racers on the pace's 6 screens (39; 44) (its 1.17.0 run: 30)
    "race/daily": 27.5, // (20; 40) A-g2 review: 1.17.0's deal on the link base
    "journey/card": 22.5, // (32; 42)
    "journey/pastel-commute": 22.5, // (32; 42)
    "maze/card": 10.5, // (12; 20)
    "maze/red-maze-race": 27.5, // --- looks-in-clip --- (round three M1.1: the clip limit of 25 s; 238 of 400, seeds 1–200, the 234 runs the limit ends at 27.5 s among them; 30 s: 0 – before, the 60 s limit and the page's 30: 16 of 400)
    "paddle/sunset-keep-up": 21.5, // --- looks-in-clip --- (round three M1.1: a goal of 15 catches; 108 of 400, seeds 1–200; 30 s: 0 – before, no goal: 19.5, 18 of 400)
    "paddle/daily": 19.5, // (2; 12) A-g2 review: 1.17.0's deal, Sunset Keep-Up's run until round three M1.1
    "paint/rainbow-paint": 16, // --- gallery-in-clip --- (round two A6, A-g5 review) Guide to the Gaps at speed 600 (0; 44) (at speed 400: 24; its 1.17.0 run: 67.5)
    "portal/aurora-portals": 16.5, // --- gallery-in-clip --- (round two A6) the start look's run and target (its 1.17.0 run: 30)
    "portal/daily": 30, // (6; 4: Portal's link base, which keeps the page's 30)
    "lines/string-art": 21, // --- gallery-in-clip --- (round two A6) 64 strings (0; 112) (its 1.17.0 run, endless: 30)
    "grow/matrix-grow": 14, // --- gallery-in-clip --- (round two A6) the multiply law to the fill (0; 92)
    "collide/squishy-orbs": 21.5, // --- gallery-in-clip --- (round two A6) the pour at 14 s (0; 80 of 80)
    "box/countdown-squares": 16, // --- gallery-in-clip --- (round two A6) ball speed 575 (0; 38)
    // --- weak-start-looks --- (round two A8a) the start looks added since
    "multipliers/start": 17.5, // (1; 19) three balls into ten rows (17 s: 23, but none of the 12 seeds below)
    "powerLayers/start": 10.8, // 400 layers: 10.8 s on every seed (30 s: "always 10.8 s")
    // --- weak-start-looks --- (round two A8b) Spinning Hoops' start look ends at 30.0 s on every seed, the page's 30; the Double
    // Pendulum's harp (no start look: the A-g6 review) ends at 30.0 s too, and Drawing Machines' orbits loop (the clip of one loop)
    "hoops/start": 30,
    "doublePendulum/start": 30,
    "drawingMachine/start": 30,
    // --- find-target-follows --- (round two A8a) the link bases two pages start on, without a start look: before, only Make me a
    // clip searched them at these targets, the Find panel at the page's 30
    "drop/start": 14.5, // (0; 37 of 120, seeds 1–60)
    "landClaim/start": 10, // (0; 64 of 120, seeds 1–60)
    // --- paced-start-looks --- (round two A9) the start looks of four paced modes: the pace with fields on top. Two of them set
    // run fields beyond the pace and get targets of their own (seeds 1–40 in both worlds, the pace's target's runs in brackets);
    // the arcs and the track without its standings are draw only and keep the pace's
    "paddle/start": 25, // (4; 44 of 80) skill 0.85
    "paddle/card": 25, // (2; 34 of 80; 24.5 s: 36) the card's spin of 1 on the start look (before: the pace's 28)
    "bullseye/start": 17.5, // (0; 52 of 80) a shot every 1.4 s
    "polyrhythm/start": 24, // IN PHASE! at 24.0 s on every seed, the pace's
    "race/start": 22, // the pace's race, its standings and mini-map off
    // --- steady-verdict --- (round two A10b) String Battle judged at its clip limit of 25 s (seeds 1–100 in both worlds; before,
    // the page's 30: no run of the start look or the card comes near it)
    "stringBattle/start": 25, // (0; 110 of 200) the web style: 108 judged at 25.0 s (round two Z1c: with the steady verdict again, the same runs)
    "stringBattle/card": 25, // (0; 198 of 200) the circle style (A-g7 review: without the steady verdict again; round two Z1c: with it again; 25 with it or without)
    "stringBattle/web-dominion": 25, // --- looks-in-clip --- (round three M1.1) Neon Web: the start look's limit and verdict on the neon style (218 of 400, seeds 1–200; 30 s: 0 – before, no limit and the page's 30: 14 of 400)
  };

  it("gives each look its own target", () => {
    for (const [key, sec] of Object.entries(TARGETS)) {
      const [mode, look] = key.split("/") as [ModeId, string];
      expect([key, clipPacingFindSec(look === "start" ? startSettings(mode) : onLook(mode, look))]).toEqual([key, sec]);
    }
  });

  // seeds 1–12 of the laptop world (1–6 for the four costliest runs, 1–20 for the two looks with the fewest runs on a target),
  // the page's own request: the target lands at least one run within ± 0.5 s, and at least as many as the page's 30 (Classic's
  // Challenge look 1 and 1 here, 13 and 3 of 200); a fixed-length run is its target
  const SEEDS_OF: Record<string, number> = { "collide/start": 6, "conveyor/bowl-overflow": 6, "multiply/start": 6, "classic/daily": 20, "ctf/start": 20, "collide/squishy-orbs": 6 /* --- gallery-in-clip --- */ };
  it("lands the runs of each look it gives a target", { timeout: 240_000 }, () => {
    const world = { width: 800, height: 450 };
    const near = (ends: number[], t: number) => ends.filter((end) => Math.abs(end - t) <= 0.5 + 1e-9).length;
    for (const [key, sec] of Object.entries(TARGETS)) {
      if (sec === 30) continue;
      const [mode, look] = key.split("/") as [ModeId, string];
      const settings = look === "start" ? startSettings(mode) : onLook(mode, look);
      const request = pageFinderRequest(settings, { physicsConfig: physicsConfigOfSettings(settings, world), targetSec: sec, toleranceSec: 0.5, maxSeeds: 1000, depthBudgetMs: 0, panelTargetSec: sec, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(settings), paintPicture: false });
      const fixed = fixedRunDurationSec(mode, request.modeSettings);
      if (fixed !== null) {
        expect([key, Math.abs(fixed - sec) <= 0.5]).toEqual([key, true]);
        continue;
      }
      const ends: number[] = [];
      for (let seed = 1; seed <= (SEEDS_OF[key] ?? 12); seed++) ends.push(simulateSeed(seed, request, request.maxSimTimeSec * 1000) / 1000);
      expect([key, near(ends, sec) >= 1, near(ends, sec) >= near(ends, 30)]).toEqual([key, true, true]);
    }
  });

  // --- gallery-in-clip --- (A-g5 review) the targets kept for the runs only 1.17.0's gallery links play now (LOOK_FIND_SEC's "link"
  // entries) land those runs the same way: seeds 1–12 of the laptop world, the page's own request (before round two A6 the looks'
  // own rows of TARGETS checked them)
  const LINK_TARGETS: Record<string, number> = { "neon-vortex": 41.5, "rainbow-paint": 67.5 };
  it("lands the runs of 1.17.0's gallery links on the targets it keeps for them", { timeout: 120_000 }, () => {
    const world = { width: 800, height: 450 };
    const near = (ends: number[], t: number) => ends.filter((end) => Math.abs(end - t) <= 0.5 + 1e-9).length;
    for (const [id, sec] of Object.entries(LINK_TARGETS)) {
      const params = new URLSearchParams(GALLERY_1_17_0[id as keyof typeof GALLERY_1_17_0]);
      params.delete("seed");
      const settings = settingsFromSearchParams(params);
      expect([id, clipPacingFindSec(settings)]).toEqual([id, sec]);
      const request = pageFinderRequest(settings, { physicsConfig: physicsConfigOfSettings(settings, world), targetSec: sec, toleranceSec: 0.5, maxSeeds: 1000, depthBudgetMs: 0, panelTargetSec: sec, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(settings), paintPicture: false });
      const ends: number[] = [];
      for (let seed = 1; seed <= 12; seed++) ends.push(simulateSeed(seed, request, request.maxSimTimeSec * 1000) / 1000);
      expect([id, near(ends, sec) >= 1, near(ends, sec) >= near(ends, 30)]).toEqual([id, true, true]);
    }
  });

  // --- looks-in-clip --- (round three M1.1) four gallery looks play other runs now. The links made on them before (literals of the
  // gallery before round three, never read from today's) play the runs they played, and keep those runs' targets: Neon Escape at
  // ball speed 500 its 21 (a link entry of LOOK_FIND_SEC), Sunset Keep-Up without a goal the Challenge look's 19.5, Neon Web
  // without a clip limit and Four in the Maze with the 60 s limit the page's 30
  const GALLERY_BEFORE_M1_1 = {
    "neon-escape": "mode=classic&s=500&wc=8&gap=1&tt=1.4&glow=1&rwalls=0&cc=%23ff00e6&bc=%2300f0ff&bc2=%23faff00&lc=%2300f0ff&wbreak=all&theme=neon&bgt=gradient&bg1=%230b0014&bg2=%231f0040&ps=sparks&trc=%2300f0ff%2C%23ff00e6&seed=8",
    "sunset-keep-up": "mode=paddle&glow=1&rwalls=0&cc=%23ffd166&bc=%23ffffff&bc2=%23ef476f&lc=%23ffd166&theme=sunset&bgt=gradient&bg1=%232d1b69&bg2=%23b33951&ps=petals&trc=%23ff9a3c%2C%23ff3c78&pdsp=1&seed=6",
    "web-dominion": "mode=stringBattle&sbst=neon&seed=228323246",
    "red-maze-race": "mode=maze&glow=1&mzn=4&mzbg=0&mzhud=0&seed=7",
  } as const;
  it("keeps the targets of the runs that the earlier links of the looks re-paced in round three play", { timeout: 60_000 }, () => {
    const world = { width: 800, height: 450 };
    const near = (ends: number[], t: number) => ends.filter((end) => Math.abs(end - t) <= 0.5 + 1e-9).length;
    const BEFORE: Record<keyof typeof GALLERY_BEFORE_M1_1, number> = { "neon-escape": 21, "sunset-keep-up": 19.5, "web-dominion": 30, "red-maze-race": 30 };
    for (const [id, sec] of Object.entries(BEFORE)) {
      const params = new URLSearchParams(GALLERY_BEFORE_M1_1[id as keyof typeof GALLERY_BEFORE_M1_1]);
      params.delete("seed");
      const settings = settingsFromSearchParams(params);
      expect([id, clipPacingFindSec(settings)]).toEqual([id, sec]);
      if (sec === 30) continue;
      // seeds 1–12 of the laptop world, the page's own request: the kept target lands one of those runs, and no fewer than 30
      const request = pageFinderRequest(settings, { physicsConfig: physicsConfigOfSettings(settings, world), targetSec: sec, toleranceSec: 0.5, maxSeeds: 1000, depthBudgetMs: 0, panelTargetSec: sec, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(settings), paintPicture: false });
      const ends: number[] = [];
      for (let seed = 1; seed <= 12; seed++) ends.push(simulateSeed(seed, request, request.maxSimTimeSec * 1000) / 1000);
      expect([id, near(ends, sec) >= 1, near(ends, sec) >= near(ends, 30)]).toEqual([id, true, true]);
    }
    // today's looks read other run fields than those links, each with a target of its own (TARGETS above)
    expect(onLook("classic", "neon-escape").ballSpeed).toBe(650);
    expect(onLook("paddle", "sunset-keep-up").pdGoal).toBe(15);
    expect([onLook("stringBattle", "web-dominion").sbDuration, onLook("stringBattle", "web-dominion").sbSteady]).toEqual([25, true]);
    expect(onLook("maze", "red-maze-race").mzDuration).toBe(25);
  });

  // --- find-target-follows --- (round two A8a) Ball Drop's and Land Claim's targets are their link bases' own: every field of the
  // entry is the link base's value, so the page's own start (and a bare link) gets them, and another course keeps the page's 30
  it("gives Ball Drop's and Land Claim's link bases their own targets, and their other courses the page's 30", () => {
    for (const [mode, sec] of [["drop", 14.5], ["landClaim", 10]] as const) {
      expect([mode, clipStartSettings(mode), clipPacingDefaults(mode)]).toEqual([mode, {}, {}]);
      expect([mode, clipPacingFindSec(defaultSettings(mode)), clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(`mode=${mode}`)))]).toEqual([mode, sec, sec]);
      // every field of its run is one the link base has, at that value: changing any one gives the page's 30
      const base = defaultSettings(mode) as unknown as Record<string, unknown>;
      const fields = mode === "drop" ? ["dropBallCount", "dropSizeVariation", "dropGravityVariation", "dropRows", "dropSpawnInterval", "dropLoop"] : ["lcLayout", "lcCols", "lcRows", "lcArena", "lcTeams", "lcBalls", "lcRule", "lcEvery", "lcDuration"];
      for (const key of fields) {
        const value = base[key];
        const other = typeof value === "boolean" ? !value : typeof value === "number" ? value + 1 : key === "lcLayout" ? "pyramid" : key === "lcArena" ? "circle" : "claim";
        expect([mode, key, clipPacingFindSec({ ...defaultSettings(mode), [key]: other } as SimulatorSettings)]).toEqual([mode, key, 30]);
      }
    }
    // the pyramid, Land Claim's other rules and the card's courses keep the page's 30
    for (const query of ["mode=landClaim&lcl=pyramid", "mode=landClaim&lcm=claim", "mode=landClaim&lcm=steal", "mode=drop&dbc=16&dsi=0.2&dsv=0.7", "mode=drop&dloop=1"]) {
      expect([query, clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(query)))]).toEqual([query, 30]);
    }
  });

  it("leaves out of a start look's run only fields that leave the run as it is", { timeout: 60_000 }, () => {
    const world = { width: 800, height: 450 };
    // seeds 1–3 (Collision Playground's 300 orbs: seed 1)
    const lengths = (settings: SimulatorSettings) => (settings.mode === "collide" ? [1] : [1, 2, 3]).map((seed) => simulateSeed(seed, pageFinderRequest(settings, { physicsConfig: physicsConfigOfSettings(settings, world), targetSec: 30, toleranceSec: 0.5, maxSeeds: 1, depthBudgetMs: 0, panelTargetSec: 30, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(settings), paintPicture: false }), 90_000));
    const ignored: string[] = [];
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      const target = clipPacingFindSec(start);
      if (target === 30 || Object.keys(clipPacingDefaults(mode)).length > 0) continue;
      const base = defaultSettings(mode);
      for (const key of Object.keys(clipStartSettings(mode)) as (keyof SimulatorSettings)[]) {
        const off = { ...start, [key]: base[key] } as SimulatorSettings;
        if (clipPacingFindSec(off) !== target) continue; // a run field: the start look's target goes with it
        ignored.push(`${mode}.${key}`);
        expect([mode, key, lengths(off)]).toEqual([mode, key, lengths(start)]);
      }
    }
    expect(ignored.sort()).toEqual(["classic.ringSound", "classic.screenShake", "classic.showGlow", "classic.wallBreakStyle", "accumulation.showGlow", "accumulation.wallThickness" /* --- aimed-launch --- (round two A10a: the card's ring of 4 px) */, "collide.cpPulse", "collide.cpSquishy", "glass.glassLead", "grow.growHue", "grow.growMarkers", "grow.growPitch", "lines.rainbowLines", "stringBattle.sbSteady" /* --- steady-verdict --- (round two Z1c: it judges at the same second, so the battle ends where it did – the crown, not the length; 1.17.0's sbd=25 links keep the 25 by LOOK_FIND_SEC's link row) */].sort());
  });
});
// --- end find-target-follows ---

// --- weak-start-looks --- (round two A8b) Spinning Hoops' start look, measured; the Double Pendulum keeps its harp (the chaos fan,
// measured as its start look, waits for its words and picture: the A-g6 review) and Conveyor Belt its rings (the gallery's Bowl
// Overflow, measured as its start look, spills nothing before 13 s: lib/clipPacing.ts)
describe("--- weak-start-looks --- (round two A8b) Hoops ends on all eight up", () => {
  it("starts the Double Pendulum on its harp, the run its name, words and picture name, and Conveyor Belt on its rings", () => {
    expect(clipStartSettings("doublePendulum")).toEqual({});
    expect(startSettings("doublePendulum")).toEqual(defaultSettings("doublePendulum"));
    expect(clipStartSettings("conveyor")).toEqual({ cvInterval: 2 });
  });

  // measured when this was written: seeds 1–12 in both worlds (the hoops follow the shorter side; their physics is in metres) –
  // the first bead up at 1.33–1.47 s, all eight at 21.42 s, the run over at 30.0 s (before: all eight at 18.5 s, then the return
  // wound them down to 6 at 26 s and 0 at 29 s)
  it("ends Spinning Hoops' start look on all eight beads up at 30.0 s on every seed, the first one up by 1.5 s with the bed", () => {
    expect(hoopsClipSec(startSettings("hoops"))).toBe(30);
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 12; seed++) {
        const request = finderRequestOfSettings(startSettings("hoops"), world, 40);
        const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
        let firstLift = -1;
        let bedAt = -1;
        let end = -1;
        let upAt26 = -1;
        for (let frame = 1; frame <= 40 * 60; frame++) {
          engine.update(1000 / 60, 0);
          const t = frame / 60;
          for (const event of engine.consumeSoundEvents()) if (event.loop === "bed" && bedAt < 0) bedAt = t;
          const view = engine.getHoopsView();
          if (firstLift < 0 && view.lifts > 0) firstLift = t;
          if (frame === 26 * 60) upAt26 = view.upCount;
          if (engine.isSimulationFinished()) {
            end = t;
            break;
          }
        }
        const view = engine.getHoopsView();
        const label = `seed ${seed} ${world.width}`;
        expect([label, Math.round(end * 100) / 100, view.upCount, upAt26, view.settles, view.orderOk]).toEqual([label, 30, 8, 8, 0, true]);
        expect([label, firstLift > 0 && firstLift <= 1.5, bedAt === firstLift, view.firstAllUpMs > 0 && view.firstAllUpMs <= 21_500]).toEqual([label, true, true, true]);
      }
    }
  });
});
// --- end weak-start-looks ---

// --- paced-start-looks --- (round two A9) four paced modes start in their pace with fields on top (lib/clipPacing.ts): the pace
// stays the bot's recipe base, the arcs and Race's bare track are draw only, and Paddle Keep-Up's skill and Bullseye's interval
// make the first visit end on a win and inside 20 s
describe("--- paced-start-looks --- (round two A9) the start looks of Polyrhythm, Race, Paddle Keep-Up and Bullseye", () => {
  /** A run of `settings` for `seed` in `world`: its end (s) and its sound events, frame by frame. */
  const runOf = (settings: SimulatorSettings, seed: number, world: { width: number; height: number }, maxSec = 40) => {
    const request = finderRequestOfSettings(settings, world, maxSec);
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    const sounds: string[] = [];
    let end = -1;
    for (let frame = 1; frame <= maxSec * 60 && end < 0; frame++) {
      engine.update(1000 / 60, 0);
      for (const event of engine.consumeSoundEvents()) sounds.push(`${frame} ${JSON.stringify(event)}`);
      if (engine.isSimulationFinished()) end = frame / 60;
    }
    return { engine, end, sounds };
  };

  it("puts its fields on the pace, which stays as it was", () => {
    expect(clipStartSettings("polyrhythm")).toEqual({ ...clipPacingDefaults("polyrhythm"), prLayout: "arcs" });
    expect(clipStartSettings("race")).toEqual({ ...clipPacingDefaults("race"), rcStandings: false, rcMiniMap: false });
    expect(clipStartSettings("paddle")).toEqual({ ...clipPacingDefaults("paddle"), pdSkill: 0.85 });
    expect(clipStartSettings("bullseye")).toEqual({ ...clipPacingDefaults("bullseye"), byInterval: 1.4 });
    expect([clipPacingDefaults("polyrhythm"), clipPacingDefaults("race"), clipPacingDefaults("paddle"), clipPacingDefaults("bullseye")]).toEqual([{ prCycleSeconds: 24 }, { rcTrackLength: 6 }, { pdGoal: 20 }, { byShots: 10, byPerfect: -1 }]);
    // a bare link still plays the link base, and the start look writes its fields out
    expect([defaultSettings("polyrhythm").prLayout, defaultSettings("race").rcStandings, defaultSettings("race").rcMiniMap, defaultSettings("paddle").pdSkill, defaultSettings("bullseye").byInterval]).toEqual(["rings", true, true, 0.7, 2.2]);
    expect(["polyrhythm", "race", "paddle", "bullseye"].map((mode) => settingsToSearchParams(startSettings(mode as ModeId)).toString())).toEqual(["mode=polyrhythm&prcs=24&prl=arcs", "mode=race&rcl=6&rcst=0&rcmm=0", "mode=paddle&pdsk=0.85&pdg=20", "mode=bullseye&bys=10&byi=1.4&byp=-1"]);
  });

  it("plays the pace's very run on the arcs and on Race's track without its standings and mini-map: the same sounds, the same end", { timeout: 60_000 }, () => {
    for (const mode of ["polyrhythm", "race"] as const) {
      const pace = { ...defaultSettings(mode), ...clipPacingDefaults(mode) };
      for (const seed of [1, 2, 3]) {
        const [a, b] = [runOf(startSettings(mode), seed, WORLDS[seed % 2]), runOf(pace, seed, WORLDS[seed % 2])];
        expect([mode, seed, a.end > 0, a.end, a.sounds.length > 50]).toEqual([mode, seed, true, b.end, true]);
        expect(a.sounds, `${mode} seed ${seed}`).toEqual(b.sounds);
      }
    }
  });

  // measured when this was written, seeds 1–12 in both worlds (which play these two modes the same): Paddle Keep-Up's skill 0.85 wins
  // all 24 at 24.6–28.2 s (at the pace's 0.7: 14 of 24, GAME OVER from 10.6 s); Bullseye's shot every 1.4 s ends at 16.9–19.3 s
  // with the last shot in the bull (at the pace's 2.2 s: 24.0–26.5 s)
  it("ends Paddle Keep-Up's first visit on a win and Bullseye's inside 20 s, its last shot in the bull", { timeout: 60_000 }, () => {
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 12; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const paddle = runOf(startSettings("paddle"), seed, world);
        const pv = paddle.engine.getPaddleView();
        expect([label, pv.won, pv.hits, paddle.end > 24 && paddle.end <= 29]).toEqual([label, true, 20, true]);
        const bullseye = runOf(startSettings("bullseye"), seed, world);
        const bv = bullseye.engine.getBullseyeView();
        expect([label, bv.finished, bv.landed, bv.shotRing[bv.shots - 1], bullseye.end > 16.5 && bullseye.end <= 20]).toEqual([label, true, 10, 0, true]);
      }
    }
  });
});
// --- end paced-start-looks ---
