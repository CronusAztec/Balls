import { describe, expect, it } from "vitest";
import { applyTheme } from "@/lib/themes"; // --- plate-redesign ---
import { runQueryOf } from "./houseQuery"; // --- plate-redesign ---
import { DAILY_POOL } from "@/lib/dailyCore";
import { FINGERPRINT_CONFIG, FINGERPRINT_MODE_SETTINGS } from "@/lib/agentKit/fingerprint";
import { finderRequestOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest"; // --- find-target-follows --- (physicsConfigOfSettings: the page's world)
import { RECIPES, SERIES_ROSTER } from "@/lib/bot/playbook";
import { DEFAULT_RING_ESCAPE_FIELDS } from "@/lib/physics/ringEscape";
import { clipFindTarget, clipPacingDefaults, clipPacingFindSec, clipStartSettings, nextFindTarget, pageFindSec, type FindTargetAuto } from "@/lib/clipPacing"; // --- find-target-follows --- (round two A2b: the target, the lookup)
import { COLOR_MATCH_SEGMENT_CHOICES, DEFAULT_COLOR_MATCH_SEGMENTS, isColorMatchSegments } from "@/lib/physics/modes/colorMatch";
import { DEFAULT_MERGE_RING_SETTINGS } from "@/lib/physics/modes/mergeRing";
import { DEFAULT_PENDULUM_SETTINGS } from "@/lib/physics/modes/pendulum";
import { DEFAULT_POLYRHYTHM_SETTINGS } from "@/lib/physics/modes/polyrhythm";
import { DEFAULT_SPIRAL_GLASS_SETTINGS } from "@/lib/physics/modes/spiralGlass";
import { powerLayersFixedDurationSec, powerLayersSettingsOf } from "@/lib/physics/modes/powerLayers"; // --- find-target-follows --- (round three: a look's fixed length)
import { perfectShotIndex } from "@/lib/physics/modes/bullseye"; // --- finales-in-clip --- (review fix)
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, RANGES, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings"; // --- find-every-look --- (RANGES: the Find slider's 10 s)
import { createEngineForSettings, fixedRunDurationSec, simulateSeed } from "@/lib/simulation/finder";
import { lookPatch, lookRow, startSettings } from "@/lib/studioLooks"; // --- pace-as-look --- (the page's pace: what the page itself starts a mode in) --- find-target-follows --- (the Looks row)
import { onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings"; // --- find-target-follows ---
import { pageFinderRequest } from "@/lib/simulation/pageFinderRequest"; // --- find-target-follows --- (the page's own Find request)
import { hoopsClipSec } from "@/lib/physics/hoopsFields"; // --- weak-start-looks --- (round two A8b)
import { WholeLoopCut } from "@/lib/loop/loopContract"; // --- loop-whole-cycles --- (round four M1.4: the recordings' whole-loop cut)
import { cardQuery } from "@/lib/thumbnails/heroMoments"; // --- hoops-payoff-end --- (round four M1 review: the card's link)
import { everyLookRoute, type LookRoute } from "@/lib/lookRoutes"; // --- find-every-look --- (round four M3.1: every look a visitor opens)
import { availableOutcomes, effectiveOutcome } from "@/lib/simulation/outcomes"; // --- find-every-look ---
import { outcomeContextOfSettings } from "@/lib/simulation/outcomeContext"; // --- find-every-look ---
import { BLUEPRINT_CATALOG_IDS } from "@/lib/blueprint/catalog"; // --- find-every-look ---
import { GALLERY } from "@/content/gallery"; // --- find-every-look ---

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
    expect(runQueryOf(settingsToSearchParams(startSettings("target")).toString())).toBe("mode=target&s=700&tc=7&glow=1");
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
    expect(clipStartSettings("hoops")).toEqual({ backgroundType: "solid", backgroundColors: ["#0b1020", "#0b1020"], themeId: "", rainbowWalls: true, showWallGlow: true, loopHud: true, hpOmegaStart: 0.56, hpRamp: 18, hpHold: 1, hpReturn: false, hpBed: true }); // (--- weak-start-looks --- round two A8b: ending on all eight up; --- hoops-payoff-end --- round four M1.3: over 18 s and held 1 s, the run over at 19.0 s – 24 s and 6 s before)
    expect(clipStartSettings("drawingMachine")).toEqual({ dmMachine: "orbits", backgroundType: "solid", backgroundColors: ["#05060c", "#05060c"], loopHud: true });
    for (const mode of ["hoops", "drawingMachine"] as const) {
      const start: SimulatorSettings = startSettings(mode);
      expect(settingsFromSearchParams(settingsToSearchParams(start)), mode).toEqual({ ...applyTheme({ ...defaultSettings(mode), ...clipStartSettings(mode) }, "plate"), clipHook: true }); // --- plate-redesign --- its fields, drawn in the house look, with the mode's question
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
  /**
   * --- challenge-on-start --- (round four M3.2, D2) The daily deal's run of `mode`, as a `daily=` link and Play today's seed play
   * it: the deal's look read on the link base. The Challenge look of the Looks row ("daily") plays on the start look since.
   */
  function onDeal(mode: ModeId): SimulatorSettings {
    const deal = DAILY_POOL.find((entry) => entry.mode === mode);
    if (!deal) throw new Error(`${mode} has no daily deal`);
    return settingsFromSearchParams(new URLSearchParams([`mode=${mode}`, deal.look].filter(Boolean).join("&")));
  }
  /** A row of TARGETS read into settings: "start" the start look, "deal" the daily deal's run, any other a look of the row. */
  const settingsOfKey = (mode: ModeId, look: string) => (look === "start" ? startSettings(mode) : look === "deal" ? onDeal(mode) : onLook(mode, look));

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

  // (1.21.1) a planned clip (Make me a clip, the Clip planner's Open) draws words that name its own seconds: Find's target is
  // that clip's length, where the look's 30 s found a 30 s run under "Can it escape in 25 seconds?"
  it("searches a planned clip on the page at the clip's own length, until another run's words are on the page", () => {
    const caption = (text: string) => ({ ...startSettings("classic").captions[0], text }) as SimulatorSettings["captions"][number];
    const planned: SimulatorSettings = { ...defaultSettings("classic"), recordingDuration: 25, captions: [caption("Can it escape"), caption("in 25 seconds?")] };
    const clip = clipFindTarget(planned, 24.1);
    expect(clip.sec).toBe(24); // (down to the slider's 0.5 s: a run found at it is out within the 25 s)
    expect(pageFindSec(planned, null)).toBe(30); // the look's own, what the page searched for before
    expect(pageFindSec(planned, clip)).toBe(24);
    // the run Find then finds sets the clip length, and a colour is no other run: the target stays
    expect(pageFindSec({ ...planned, recordingDuration: 26, ballColor: "#123456" }, clip)).toBe(24);
    // Reset, a look, a share code, another clip or another mode: that run's own
    expect(pageFindSec(defaultSettings("classic"), clip)).toBe(30);
    expect(pageFindSec({ ...planned, captions: [caption("Day 1.")] }, clip)).toBe(30);
    expect(pageFindSec(startSettings("runner"), clip)).toBe(clipPacingFindSec(startSettings("runner")));
    // a clip without words claims no run (every plain look has none)
    expect(pageFindSec(defaultSettings("classic"), clipFindTarget(defaultSettings("classic"), 12))).toBe(30);
    // never under the slider's own start
    expect(clipFindTarget(planned, 8.2).sec).toBe(RANGES.findDuration.min);
    // a typed target still stays while the mode does
    expect(nextFindTarget(auto("classic", 30), 12, auto("classic", pageFindSec(planned, clip)), true)).toBe(12);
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
    // --- challenge-on-start --- (round four M3.2, D2) the Challenge look plays on the start look since, with a target of its own
    // (12; the daily deal's run keeps its 36): a typed 12, equal to it, stays through the look and Plain too
    const challenge = page(startSettings("classic"));
    expect(challenge.put(onLook("classic", "daily"))).toBe(12);
    expect(challenge.put(startSettings("classic"))).toBe(18);
    challenge.type(12);
    expect(challenge.put(onLook("classic", "daily"))).toBe(12);
    expect(challenge.put(startSettings("classic"))).toBe(12);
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
    "classic/deal": 36, // (3; 13) --- challenge-on-start --- (round four M3.2, D2: the daily deal's run on the link base, a `daily=` link's; the Challenge look's until then)
    "classic/daily": 12, // --- challenge-on-start --- (round four M3.2, D2) the Challenge look on the start look: five rings at gap 1.0 and speed 500 (the start look's 18: 11 of 200; 23 of 200, seeds 1–100)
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
    "target/deal": 20, // - (20) (--- challenge-on-start --- the daily deal's run; the Challenge look's until round four M3.2)
    "target/daily": 12, // --- challenge-on-start --- (round four M3.2, D2) six targets at the start look's speed 700 (30 s: 0; 24 of 200, seeds 1–100; 17 s: 14)
    "pendulum/galaxy-pendulum": 24, // --- gallery-in-clip --- (round two A6) the page's 24 s cycle: IN LINE! at 24.0 s (its 1.17.0 run: 60)
    "polyrhythm/polygon-polyrhythm": 12, // in phase at 12.0 s (before 24)
    "spiralGlass/card": 19.5, // (0; 182)
    "spiralGlass/sunset-spiral": 19.5, // (0; 182)
    "shatter/card": 13, // (2; 22)
    "runner/card": 20.5, // (22; 104)
    "runner/retro-runner": 25.5, // (0; 86)
    "runner/deal": 32, // (20; 44) A-g2 review: 1.17.0's deal on the link base (--- challenge-on-start --- the Challenge look's until round four M3.2)
    "runner/daily": 22, // --- challenge-on-start --- (round four M3.2, D2) the start look's pace under the deal's face: the pace's 22 (20 of 80)
    "vortex/neon-vortex": 22.5, // --- gallery-in-clip --- (round two A6) the ring release, 22.5 s on every seed (its 1.17.0 run: 41.5)
    "vortex/deal": 30, // (0; 82) (--- challenge-on-start --- the daily deal's run; round four M3.2: the Challenge look is the card's run since, one chip)
    "bullseye/card": 17.5, // (round two A5: the card plays the start look's run, the pace's target; its earlier run had 10 of its own) (--- paced-start-looks --- round two A9: the start look's shot every 1.4 s, its own target; the pace's 25 before)
    "bullseye/candy-darts": 10.5, // (0; 94)
    "race/grand-prix": 24, // --- gallery-in-clip --- (round two A6) ten racers on the pace's 6 screens (39; 44) (its 1.17.0 run: 30)
    "race/deal": 27.5, // (20; 40) A-g2 review: 1.17.0's deal on the link base (--- challenge-on-start --- round four M3.2: the Challenge look is the card's run since, one chip)
    "journey/card": 22.5, // (32; 42)
    "journey/pastel-commute": 22.5, // (32; 42)
    "maze/card": 10.5, // (12; 20)
    "maze/red-maze-race": 27.5, // --- looks-in-clip --- (round three M1.1: the clip limit of 25 s; 238 of 400, seeds 1–200, the 234 runs the limit ends at 27.5 s among them; 30 s: 0 – before, the 60 s limit and the page's 30: 16 of 400)
    "paddle/sunset-keep-up": 21.5, // --- looks-in-clip --- (round three M1.1: a goal of 15 catches; 108 of 400, seeds 1–200; 30 s: 0 – before, no goal: 19.5, 18 of 400)
    "paddle/deal": 19.5, // (2; 12) A-g2 review: 1.17.0's deal, Sunset Keep-Up's run until round three M1.1 (--- challenge-on-start --- round four M3.2: the Challenge look is the card's run since, one chip)
    "paint/rainbow-paint": 16, // --- gallery-in-clip --- (round two A6, A-g5 review) Guide to the Gaps at speed 600 (0; 44) (at speed 400: 24; its 1.17.0 run: 67.5)
    "portal/aurora-portals": 16, // --- gallery-in-clip --- (round two A6) the start look's run and target (its 1.17.0 run: 30) --- portal-options --- (round three M3.1: five pairs of four jumps at ball speed 600, 120 of 1,200 within ± 0.5 s on seeds 1–600 in both worlds; 30 s: 4 – before, five pairs of three at 400: 16.5)
    "portal/deal": 30, // (6; 4: Portal's link base, which keeps the page's 30) (--- challenge-on-start --- the Challenge look's until round four M3.2)
    "portal/daily": 16, // --- challenge-on-start --- (round four M3.2, D2) the start look's run under the deal's glow and shockwave: the start look's 16
    "lines/string-art": 21, // --- gallery-in-clip --- (round two A6) 64 strings (0; 112) (its 1.17.0 run, endless: 30)
    "grow/matrix-grow": 14, // --- gallery-in-clip --- (round two A6) the multiply law to the fill (0; 92)
    "collide/squishy-orbs": 21.5, // --- gallery-in-clip --- (round two A6) the pour at 14 s (0; 80 of 80)
    "box/countdown-squares": 16, // --- gallery-in-clip --- (round two A6) ball speed 575 (0; 38)
    // --- weak-start-looks --- (round two A8a) the start looks added since
    "multipliers/start": 17.5, // (1; 19) three balls into ten rows (17 s: 23, but none of the 12 seeds below)
    "powerLayers/start": 10.8, // 400 layers: 10.8 s on every seed (30 s: "always 10.8 s")
    "powerLayers/power-800": 11.8, // --- find-target-follows --- (round three) 800 layers: ten hits in 11.8 s on every seed (before, the page's 30: "always 11.8 s")
    // --- weak-start-looks --- (round two A8b) Spinning Hoops' start look ends at 30.0 s on every seed, the page's 30; the Double
    // Pendulum's harp (no start look: the A-g6 review) ends at 30.0 s too, and Drawing Machines' orbits loop (the clip of one loop)
    // (--- hoops-payoff-end --- round four M1.3: the hoops' ramp of 18 s and hold of 1 s end at 19.0 s on every seed, a fixed
    // length – the page's 30 would find nothing, the finder answering a fixed length at once –; --- dp-three-start --- the
    // Double Pendulum's three pendulums, re-measured: still over at 30.0 s on every seed, the clip, so the page's 30)
    "hoops/start": 19,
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
    // --- battle-in-clip --- (round three M1.2) Square Battle Royale's start look, twelve squares at ball speed 700 (seeds 1–200 in
    // both worlds, which play it the same): the median run, 17.48 s, rounded to the Find slider's 0.5 s. Before, the page's 30 on
    // the link base (22 of 400) and on the card's twelve squares at speed 400 (32)
    "battle/start": 17.5, // (0; 28 of 400) no length stands out: 18 s holds 42, 15 s 40
    "battle/card": 17.5, // the start look's run under the card's glow
    // --- find-target-follows --- (round three M1.2) Ball Drop's card look (the Challenge look too) and Marimba Pachinko, each at
    // its median run (seeds 1–200 in both worlds; before, the page's 30: no run of 400 within ± 0.5 s, "closest" after 1,000 seeds)
    "drop/card": 14, // (0; 98 of 400) median 14.17 s, over at 11.1–21.3 s
    "drop/marimba-pachinko": 15.5, // (0; 77 of 400) median 15.63 s, over at 11.6–24.8 s
    // --- find-every-look --- (round four M3.1) the looks the page's 30 found nothing on, or next to nothing (seeds 1–40 in both
    // worlds, of 80; the Mode Lab games in Chromium, lib/clipPacing.ts LOOK_FIND_SEC): Fight League's, Song Ring's and Sand Plate's
    // link bases, which their start looks, cards and gallery looks play, each Mode Lab game, four gallery looks, Multipliers' and
    // Capture the Flag's Challenge looks and the Countdown card
    "fightLeague/start": 14.5, // --- heavy-rules --- (0; 26) the heavy duel at 140 health (the classic link base's 17 before)
    "fightLeague/card": 14.5, // (0; 26) the start look's run under the card's glow
    "fightLeague/thunder-duel": 12.5, // --- heavy-rules --- (0; 24) the heavy duel in the round arena, over sooner than in the square one
    "songRing/start": 21, // (0; 22)
    "songRing/aurora-song": 21, // (0; 22)
    "sandPlate/start": 17.8, // eight notes of 2 s and the hold: 17.8 s on every seed (30 s: "always lasts exactly 17.8s")
    "blueprint/start": 19, // (0; 32) Hatchery
    "blueprint/card": 11, // (0; 11) Ring Breaker
    "blueprint/thin-ice": 19, // (0; 25)
    "blueprint/hot-potato": 18.5, // (0; 36)
    "blueprint/colour-conquest": 10, // (0; 7) no length stands out: 11 s and 13 s hold 6
    "blueprint/peg-race": 10, // (0; 33)
    "blueprint/last-one-in": 17, // (0; 12) since its balls start apart (round four M2.1: 21.5 before)
    "blueprint/wake-the-sleepers": 15.5, // (0; 18)
    "blueprint/bar-jump": 22, // (0; 17)
    "multipliers/multiplier-mayhem": 20.5, // (0; 13)
    "multipliers/deal": 13.5, // (0; 14) three balls on the link base's eight rows (--- challenge-on-start --- the daily deal's run; round four M3.2: the Challenge look is the card's run since, one chip)
    "battle/circle-royale": 19.5, // (4; 12) no length stands out: 20 s holds 10
    "ctf/neon-flag-raid": 25, // (2; 4) the link base's median 24.8 s: the time limit moves with the target, so 31.5 s holds none
    "ctf/deal": 25, // (2; 4) the link base's run under the glow (--- challenge-on-start --- the daily deal's; round four M3.2: the Challenge look is the card's run since, one chip)
    "accumulation/frozen-spikes": 17.5, // (3; 6)
    "target/card": 13.5, // (the pace's 20: 2; 12)
    "target/sunset-countdown": 13.5, // (2; 12) the card's run
    // --- challenge-on-start --- (round four M3.2, D2) the Challenge looks on the start look that are chips of their own (seeds 1–100
    // in both worlds, of 200, Node and Chromium alike for these: before, the deal's run and its target) and --- claim-in-clip --- Land
    // Claim's card and Four Flags with one ball a country (before, over at 7.0–9.6 s on every seed, under the Find slider's 10 s)
    "battle/daily": 16.5, // (0; 22) ten squares at the start look's speed 700, over at 8.3–26.8 s
    "shatter/daily": 15, // the start look's pace under the deal's glow and shatter: the pace's 15 (12 of 80)
    "box/daily": 19.5, // the start look's box under the deal's shape: the start look's 19.5 (16 of 80)
    "landClaim/card": 16, // (0; 102, Chromium 95) over at 14.0–18.8 s, median 15.9 s
    "landClaim/flag-wall": 16, // the card's run under Four Flags' dressing and clip of 20 s
  };

  it("gives each look its own target", () => {
    for (const [key, sec] of Object.entries(TARGETS)) {
      const [mode, look] = key.split("/") as [ModeId, string];
      expect([key, clipPacingFindSec(settingsOfKey(mode, look))]).toEqual([key, sec]);
    }
  });

  // seeds 1–12 of the laptop world (1–6 for the four costliest runs, 1–20 for the two looks with the fewest runs on a target),
  // the page's own request: the target lands at least one run within ± 0.5 s, and at least as many as the page's 30 (Classic's
  // daily deal 1 and 1 here, 13 and 3 of 200: its Challenge look's until round four M3.2); a fixed-length run is its target
  const SEEDS_OF: Record<string, number> = { "collide/start": 6, "conveyor/bowl-overflow": 6, "multiply/start": 6, "classic/deal": 20 /* (--- challenge-on-start --- round four M3.2: the Challenge look's run until then) */, "ctf/start": 20, "collide/squishy-orbs": 6 /* --- gallery-in-clip --- */, "battle/circle-royale": 20, "blueprint/colour-conquest": 20 /* --- find-every-look --- (round four M3.1: two looks on which no length stands out, the walk's listed exceptions below) */ };
  it("lands the runs of each look it gives a target", { timeout: 240_000 }, async () => {
    const world = { width: 800, height: 450 };
    const near = (ends: number[], t: number) => ends.filter((end) => Math.abs(end - t) <= 0.5 + 1e-9).length;
    for (const [key, sec] of Object.entries(TARGETS)) {
      if (sec === 30) continue;
      await breathe(); // --- find-every-look --- (round four M3.1: the rows of every look take this past a minute; --- colour-sort-payoff --- below)
      const [mode, look] = key.split("/") as [ModeId, string];
      const settings = settingsOfKey(mode, look);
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

  // --- find-target-follows --- (round three) a Power Layers run lasts what its settings fix, the same on every seed
  // (powerLayersFixedDurationSec: the plan's hits times the bounce period, plus the celebration), so each look of its row gets that
  // length: the 800 Layers look read "Find 30s Simulation", and its first press answered "always lasts exactly 11.8s"
  it("gives each look of Power Layers the length its settings fix", () => {
    const looks = lookRow("powerLayers").looks.map((look) => look.id);
    expect(looks).toContain("power-800");
    for (const id of looks) {
      const settings = onLook("powerLayers", id);
      const fixed = powerLayersFixedDurationSec(powerLayersSettingsOf(settings));
      expect([id, fixed !== null && fixed >= 10, clipPacingFindSec(settings)]).toEqual([id, true, fixed]);
    }
  });

  // --- hoops-payoff-end --- (round four M1 review) Spinning Hoops' start look lasts 19.0 s on every seed, a length its ramp and
  // its top hold fix without the return, and the finder answers a fixed length that misses the target at once. Its 19 held only
  // on the very settings object the start look put on the page: a reload, the card's link, a carried theme or any of its page
  // dressing gave the page's 30, and Find said "Didn't find simulation – always 19.0s"
  it("keeps Spinning Hoops' 19 through a reload, the card's link, a carried theme and its page dressing, and every start look's target through its link", () => {
    const read = (query: string) => settingsFromSearchParams(new URLSearchParams(query));
    const start = startSettings("hoops");
    const base = defaultSettings("hoops");
    const card = read(cardQuery("hoops"));
    expect([card.hpRamp, card.hpHold, card.hpReturn]).toEqual([18, 1, false]);
    const fixed = fixedRunDurationSec("hoops", finderRequestOfSettings(start, { width: 450, height: 450 }, 40).modeSettings);
    expect(fixed).toBeCloseTo(19, 6);
    const kept: [string, SimulatorSettings][] = [
      ["the start look", start],
      ["reloaded", read(settingsToSearchParams(start).toString())],
      ["the card's link", card],
      ["a copy", structuredClone(start)],
      ["a black page", { ...start, backgroundColors: ["#000000", "#000000"] }],
      ["the wall glow off", { ...start, showWallGlow: false }],
      ["the rainbow off", { ...start, rainbowWalls: false }],
      ["the loop HUD off", { ...start, loopHud: false }],
      ["the groove bed off", { ...start, hpBed: false }],
      ["a theme carried over", { ...start, themeId: "neon" }],
      ["the link base's start spin", { ...start, hpOmegaStart: base.hpOmegaStart }],
    ];
    for (const [label, settings] of kept) expect([label, clipPacingFindSec(settings)]).toEqual([label, 19]);
    // another ramp, another hold, the return (the link base) are other runs: the page's 30
    const others: [string, SimulatorSettings][] = [
      ["a ramp of 24 s", { ...start, hpRamp: 24 }],
      ["a hold of 6 s", { ...start, hpHold: 6 }],
      ["the return on", { ...start, hpReturn: true }],
      ["the link base", base],
    ];
    for (const [label, settings] of others) expect([label, clipPacingFindSec(settings)]).toEqual([label, 30]);
    // a link of any mode's start look, read back, keeps the start look's target (a list field is compared by its items)
    for (const mode of MODE_IDS) {
      const own = clipPacingFindSec(startSettings(mode));
      expect([mode, clipPacingFindSec(read(settingsToSearchParams(startSettings(mode)).toString())), clipPacingFindSec(structuredClone(startSettings(mode)))]).toEqual([mode, own, own]);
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
        // (--- find-target-follows --- round three M1.2: the other layout is the pyramid, which has a target of its own since)
        expect([mode, key, clipPacingFindSec({ ...defaultSettings(mode), [key]: other } as SimulatorSettings)]).toEqual([mode, key, key === "lcLayout" ? 17.5 : 30]);
      }
    }
    // Land Claim's other rules and a looped Drop keep the page's 30; (--- find-target-follows --- round three M1.2) the pyramid and
    // the Drop card's course, which kept it too, have the targets measured on their runs
    expect(["mode=landClaim&lcl=pyramid", "mode=landClaim&lcm=claim", "mode=landClaim&lcm=steal", "mode=drop&dbc=16&dsi=0.2&dsv=0.7", "mode=drop&dloop=1"].map((query) => [query, clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(query)))])).toEqual([
      ["mode=landClaim&lcl=pyramid", 17.5],
      ["mode=landClaim&lcm=claim", 30],
      ["mode=landClaim&lcm=steal", 30],
      ["mode=drop&dbc=16&dsi=0.2&dsv=0.7", 14],
      ["mode=drop&dloop=1", 30],
    ]);
  });

  // --- find-target-follows --- (round three M1.2) three runs whose every length is far from the page's 30 – Find went through its
  // 1,000 seeds and said "closest" – have the targets measured on them: Ball Drop's card course (16 balls, one every 0.2 s: the
  // card and the Challenge look), Marimba Pachinko's (24 balls, one every 0.15 s) and Land Claim's pyramid. Each entry names the
  // fields that make its run, at the values it was measured on, so another course keeps the page's 30
  it("gives the Drop card's course, Marimba Pachinko's and Land Claim's pyramid the targets measured on their runs, and another course the page's 30", { timeout: 60_000 }, () => {
    const read = (query: string) => settingsFromSearchParams(new URLSearchParams(query));
    const COURSES: [string, number, string[]][] = [
      ["mode=drop&dbc=16&dsi=0.2&dsv=0.7", 14, ["dropBallCount", "dropSizeVariation", "dropGravityVariation", "dropRows", "dropSpawnInterval", "dropLoop"]],
      ["mode=drop&dbc=24&dsv=0.8&dsi=0.15", 15.5, ["dropBallCount", "dropSizeVariation", "dropGravityVariation", "dropRows", "dropSpawnInterval", "dropLoop"]],
      ["mode=landClaim&lcl=pyramid", 17.5, ["lcLayout", "lcTeams", "lcBalls", "lcEvery", "lcDuration", "lcPyramidSize", "lcSteps", "lcBlocks", "lcRebuild"]],
    ];
    for (const [query, sec, fields] of COURSES) {
      const course = read(query);
      expect([query, clipPacingFindSec(course)]).toEqual([query, sec]);
      // every field of the entry: moved off its value, the course is another one and keeps the page's 30 (the pyramid's layout
      // moved is the wall, with the link base's own 10)
      for (const key of fields) {
        const value = (course as unknown as Record<string, unknown>)[key];
        const other = typeof value === "boolean" ? !value : typeof value === "number" ? value + 1 : "wall";
        expect([query, key, clipPacingFindSec({ ...course, [key]: other } as SimulatorSettings)]).toEqual([query, key, key === "lcLayout" ? 10 : 30]);
      }
    }
    // the looks that play these courses get them: the card and the Challenge look of Ball Drop, and Marimba Pachinko's own link
    expect(clipPacingFindSec(read(`mode=drop&${DAILY_POOL.find((entry) => entry.mode === "drop")!.look}`))).toBe(14);
    expect([onLook("drop", "card").dropBallCount, onLook("drop", "marimba-pachinko").dropBallCount]).toEqual([16, 24]);
    // the pyramid never reads the wall's columns, rows, arena and rule: a pyramid picked after they were changed is the same run
    const pyramid = read("mode=landClaim&lcl=pyramid");
    const afterTheWall = { ...pyramid, lcCols: 30, lcRows: 8, lcArena: "circle", lcRule: "claim" } as SimulatorSettings;
    expect(clipPacingFindSec(afterTheWall)).toBe(17.5);
    const world = { width: 800, height: 450 };
    const ends = (settings: SimulatorSettings, seeds: number) => {
      const request = pageFinderRequest(settings, { physicsConfig: physicsConfigOfSettings(settings, world), targetSec: 17.5, toleranceSec: 0.5, maxSeeds: 1000, depthBudgetMs: 0, panelTargetSec: 17.5, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(settings), paintPicture: false });
      return Array.from({ length: seeds }, (_, i) => simulateSeed(i + 1, request, request.maxSimTimeSec * 1000) / 1000);
    };
    expect(ends(afterTheWall, 3)).toEqual(ends(pyramid, 3));
    // the pyramid is on no Looks row, so its runs are landed here as the looks' are above: seeds 1–12 of the laptop world, the
    // page's own request (measured when this was written: 10 of 12 within ± 0.5 s of 17.5 s, every run over at 16.98–18.03 s)
    const near = (list: number[], t: number) => list.filter((end) => Math.abs(end - t) <= 0.5 + 1e-9).length;
    const pyramidEnds = ends(pyramid, 12);
    expect([near(pyramidEnds, 17.5) >= 6, near(pyramidEnds, 30), Math.min(...pyramidEnds) > 15, Math.max(...pyramidEnds) < 20]).toEqual([true, 0, true, true]);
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
    expect(ignored.sort()).toEqual(["classic.ringSound", "classic.screenShake", "classic.showGlow", "classic.wallBreakStyle", "accumulation.showGlow", "accumulation.wallThickness" /* --- aimed-launch --- (round two A10a: the card's ring of 4 px) */, "collide.cpPulse", "collide.cpSquishy", "glass.glassLead", "grow.growHue", "grow.growMarkers", "grow.growPitch", "lines.rainbowLines", "stringBattle.sbSteady" /* --- steady-verdict --- (round two Z1c: it judges at the same second, so the battle ends where it did – the crown, not the length; 1.17.0's sbd=25 links keep the 25 by LOOK_FIND_SEC's link row) */, "stringBattle.sbBadge" /* --- string-battle-first-look --- (round four M1.1, D4: the start look's badge off, the same battles) */, "hoops.backgroundType", "hoops.hpHold", "hoops.rainbowWalls", "hoops.showWallGlow", "hoops.themeId" /* --- hoops-payoff-end --- (round four M1.3: the hoops' start look has a target since; these five of its fields – four of its page dressing, HOOPS_LOOK, and the 1 s hold – are the link base's own values, so the run without them is the start look's run) */, "hoops.backgroundColors", "hoops.hpBed", "hoops.hpOmegaStart", "hoops.loopHud" /* (M1 review: the target goes by the fields that fix the run's length, the ramp, the hold and no return – the start spin, the groove bed and the rest of the page dressing leave the 19.0 s as it is) */, "fightLeague.flSound", "fightLeague.flOdds" /* --- heavy-rules --- (the struck sounds and no win chance line: the same fight) */].sort());
  });
});
// --- end find-target-follows ---

// --- weak-start-looks --- (round two A8b) Spinning Hoops' start look, measured; the Double Pendulum keeps its harp (the chaos fan,
// measured as its start look, waits for its words and picture: the A-g6 review) and Conveyor Belt its rings (the gallery's Bowl
// Overflow, measured as its start look, spills nothing before 13 s: lib/clipPacing.ts)
describe("--- weak-start-looks --- (round two A8b) Hoops ends on all eight up", () => {
  // --- dp-three-start --- (round four M1.3, D5) the harp with three pendulums and 2.5 s trails since; the link base keeps one
  it("starts the Double Pendulum on its harp with three pendulums (the link base keeps one), and Conveyor Belt on its rings", () => {
    expect(clipStartSettings("doublePendulum")).toEqual({ dpCount: 3, dpTrailSeconds: 2.5 });
    expect(startSettings("doublePendulum")).toEqual({ ...applyTheme({ ...defaultSettings("doublePendulum"), dpCount: 3, dpTrailSeconds: 2.5 }, "plate"), clipHook: true }); // --- plate-redesign ---
    expect([defaultSettings("doublePendulum").dpCount, defaultSettings("doublePendulum").dpTrailSeconds, defaultSettings("doublePendulum").dpFan]).toEqual([1, 4, false]);
    expect(clipStartSettings("conveyor")).toEqual({ cvInterval: 2 });
  });

  // --- dp-three-start --- (round four M1.3, D5) measured when this was written: seeds 1–12 in both worlds, which play it the same –
  // the last bobs 0.3 arm lengths apart at 2.67–8.03 s (median 3.7 s), the run over at 30.0 s with TIME! on every seed, never more
  // than 0.4 s without a sound
  it("splits the Double Pendulum's three pendulums within the first 8.5 s of its start look, the run the 30 s clip", { timeout: 120_000 }, () => {
    const splits: number[] = [];
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 12; seed++) {
        const request = finderRequestOfSettings(startSettings("doublePendulum"), world, 40);
        const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
        let split = -1;
        let end = -1;
        let last = 0;
        let gap = 0;
        for (let frame = 1; frame <= 40 * 60 && end < 0; frame++) {
          engine.update(1000 / 60, 0);
          const t = frame / 60;
          if (engine.consumeSoundEvents().length > 0) {
            gap = Math.max(gap, t - last);
            last = t;
          }
          const view = engine.getDoublePendulumView();
          if (split < 0) {
            const lasts = view.pendulums.map((p) => [p.bobX[p.bobX.length - 1], p.bobY[p.bobY.length - 1]] as const);
            const spread = Math.max(...lasts.flatMap(([ax, ay]) => lasts.map(([bx, by]) => Math.hypot(ax - bx, ay - by))));
            if (spread > 0.3) split = t;
          }
          if (engine.isSimulationFinished()) end = t;
        }
        const view = engine.getDoublePendulumView();
        const label = `seed ${seed} ${world.width}`;
        expect([label, view.pendulums.length, Math.round(end * 100) / 100, view.finale, split > 0.5 && split <= 8.5, gap <= 0.5]).toEqual([label, 3, 30, true, true, true]);
        splits.push(split);
      }
    }
    // most of them by 4 s: the harp has something new long before TIME!
    expect(splits.filter((t) => t <= 4).length).toBeGreaterThanOrEqual(14);
  });

  // measured when this was written: seeds 1–12 in both worlds (the hoops follow the shorter side; their physics is in metres) –
  // the first bead up at 1.33–1.47 s, all eight at 21.42 s, the run over at 30.0 s (before: all eight at 18.5 s, then the return
  // wound them down to 6 at 26 s and 0 at 29 s). (--- hoops-payoff-end --- round four M1.3: over 18 s and held 1 s since – the
  // first bead up at 0.95–1.32 s, all eight at 16.07–16.10 s, every one up on every frame from there to the run's end at 19.0 s;
  // before, 8.6 s of the same picture after all eight were up, to 30.0 s)
  it("ends Spinning Hoops' start look on all eight beads up at 19.0 s on every seed, the first one up by 1.5 s with the bed", () => {
    expect(hoopsClipSec(startSettings("hoops"))).toBe(19);
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 12; seed++) {
        const request = finderRequestOfSettings(startSettings("hoops"), world, 40);
        expect(fixedRunDurationSec(request.mode, request.modeSettings)).toBe(19);
        const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
        let firstLift = -1;
        let bedAt = -1;
        let end = -1;
        let leastUpAfterAll = 8;
        for (let frame = 1; frame <= 40 * 60; frame++) {
          engine.update(1000 / 60, 0);
          const t = frame / 60;
          for (const event of engine.consumeSoundEvents()) if (event.loop === "bed" && bedAt < 0) bedAt = t;
          const view = engine.getHoopsView();
          if (firstLift < 0 && view.lifts > 0) firstLift = t;
          if (view.firstAllUpMs > 0) leastUpAfterAll = Math.min(leastUpAfterAll, view.upCount);
          if (engine.isSimulationFinished()) {
            end = t;
            break;
          }
        }
        const view = engine.getHoopsView();
        const label = `seed ${seed} ${world.width}`;
        expect([label, Math.round(end * 100) / 100, view.upCount, leastUpAfterAll, view.settles, view.orderOk]).toEqual([label, 19, 8, 8, 0, true]);
        expect([label, firstLift > 0 && firstLift <= 1.5, bedAt === firstLift, view.firstAllUpMs > 0 && view.firstAllUpMs <= 16_500, end * 1000 - view.firstAllUpMs >= 2500]).toEqual([label, true, true, true, true]);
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
    expect(["polyrhythm", "race", "paddle", "bullseye"].map((mode) => runQueryOf(settingsToSearchParams(startSettings(mode as ModeId)).toString()))).toEqual(["mode=polyrhythm&prcs=24&prl=arcs", "mode=race&rcl=6&rcst=0&rcmm=0", "mode=paddle&pdsk=0.85&pdg=20", "mode=bullseye&bys=10&byi=1.4&byp=-1"]);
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

// --- battle-in-clip --- (round three M1.2) Square Battle Royale starts on twelve squares at ball speed 700 with the link base's
// 10 HP (lib/clipPacing.ts): a first visit and the card crown their winner inside the clip. The link base, the Challenge look and
// the gallery's Circle Royale keep the mode's own eight squares and speed 400
describe("--- battle-in-clip --- (round three M1.2) Square Battle Royale's start look", () => {
  it("starts on twelve squares at ball speed 700, on the link base's 10 HP, and leaves the link base as it was", () => {
    expect(clipStartSettings("battle")).toEqual({ btCount: 12, ballSpeed: 700 });
    expect(clipPacingDefaults("battle")).toEqual({});
    const base = defaultSettings("battle");
    expect([base.btCount, base.btHp, base.btDamage, base.ballSpeed]).toEqual([8, 10, 1, 400]);
    expect(settingsToSearchParams(base).toString()).toBe("mode=battle");
    const start = startSettings("battle");
    expect([start.btCount, start.btHp, start.btDamage, start.ballSpeed]).toEqual([12, 10, 1, 700]);
    // the start look writes its fields out in a link, and a bare link still reads the link base
    expect(runQueryOf(settingsToSearchParams(start).toString())).toBe("mode=battle&s=700&btn=12");
    const bare = settingsFromSearchParams(new URLSearchParams("mode=battle"));
    expect([bare.btCount, bare.ballSpeed]).toEqual([8, 400]);
    // Find's target is the start look's own while both of its fields are on it; the link base keeps the page's 30
    expect([clipPacingFindSec(start), clipPacingFindSec(base), clipPacingFindSec({ ...start, ballSpeed: 400 }), clipPacingFindSec({ ...start, btCount: 8 })]).toEqual([17.5, 30, 30, 30]);
  });

  it("keeps Circle Royale and the daily deal on the link base's pace, the Challenge look on the start look's, each its own chip of the Looks row", () => {
    const row = lookRow("battle");
    expect(row.looks.map((look) => look.id)).toEqual(["plain", "card", "circle-royale", "daily"]);
    const start = startSettings("battle");
    const on = (id: string) => ({ ...start, ...lookPatch(row, row.looks.find((look) => look.id === id)!, start) });
    // the card is the start look under the hero look's glow: the same squares, HP and speed
    expect([on("card").btCount, on("card").btHp, on("card").ballSpeed, on("card").showGlow, start.showGlow]).toEqual([12, 10, 700, true, false]);
    // a look is read on the link base: Circle Royale's twelve squares play at speed 400, as before;
    // --- find-every-look --- (round four M3.1) Circle Royale offers its own 19.5 s (before, the page's 30)
    expect([on("circle-royale").btCount, on("circle-royale").ballSpeed, on("circle-royale").btArena, clipPacingFindSec(on("circle-royale"))]).toEqual([12, 400, "circle", 19.5]);
    // --- challenge-on-start --- (round four M3.2, D2) the Challenge look's ten squares play at the start look's speed 700 and
    // offer 16.5 s (seeds 1–100 in both worlds: 22 of 200 within 0.5 s, over at 8.3–26.8 s); the daily deal itself (a `daily=`
    // link, Play today's seed) keeps its ten squares at speed 400 and the page's 30, as the Challenge look did until then
    expect([on("daily").btCount, on("daily").ballSpeed, clipPacingFindSec(on("daily"))]).toEqual([10, 700, 16.5]);
    const deal = settingsFromSearchParams(new URLSearchParams(`mode=battle&${DAILY_POOL.find((entry) => entry.mode === "battle")!.look}`));
    expect([deal.btCount, deal.ballSpeed, clipPacingFindSec(deal)]).toEqual([10, 400, 30]);
  });

  // measured when this was written, through the finder's engine: seeds 1–24 in both worlds (which play the mode the same) – the
  // start look's winner stands at 9.35–25.68 s on every seed (the link base, eight squares at speed 400: past 27 s on 7 of 24,
  // past 30 s on 6, the longest 39.1 s); seeds 1–200: 195 by 27 s and none past 30 s (the link base 140 and 34); seeds 1–1,000:
  // 966 by 27 s, 6 past 30 s, 29 under 10 s, the shortest 6.8 s
  it("crowns the first visit's winner by 27 s on seeds 1–24 in both worlds, never in the first 8 s, and the card plays that run", { timeout: 60_000 }, () => {
    const start = startSettings("battle");
    const row = lookRow("battle");
    const card = { ...start, ...lookPatch(row, row.looks.find((look) => look.id === "card")!, start) };
    const endOfRun = (settings: SimulatorSettings, seed: number, world: { width: number; height: number }) => {
      const request = finderRequestOfSettings(settings, world, 45);
      const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
      for (let frame = 1; frame <= 45 * 60; frame++) {
        engine.update(1000 / 60, 0);
        engine.consumeSoundEvents();
        if (engine.isSimulationFinished()) return { end: frame / 60, winner: engine.getArenaView()!.winner };
      }
      return { end: -1, winner: -1 };
    };
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 24; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const run = endOfRun(start, seed, world);
        expect([label, run.end >= 8 && run.end <= 27, run.winner >= 0]).toEqual([label, true, true]);
        expect([label, endOfRun(card, seed, world)]).toEqual([label, run]);
      }
    }
  });
});
// --- end battle-in-clip ---

// --- colour-sort-payoff --- (round three M2.2) A turn of the event loop between the long runs of the start-look blocks below:
// vitest runs one synchronous test after another without one, and a minute without it times its worker's RPC out ("Timeout
// calling onTaskUpdate"; the blocks of Colour Sort, Focus Shot and Brick Smash run for about 80 s together)
const breathe = () => new Promise<void>((resolve) => setImmediate(resolve));

// --- colour-sort-payoff --- (round three M2.2) Colour Sort starts on 50 balls a colour, nearly twice as wide (size 8 against
// 4.5), at ball speed 340 through gates of 55° (lib/clipPacing.ts): the bullseye sorts and mixes again two to four times a clip,
// where the link base – 90 balls a colour of size 4.5 at speed 300 through gates of 35° – sorts once, at about 15 s. The link
// base, its links, the card's gallery chip (Colour Bullseye) and the bot's templates keep the mode's own values; a loop keeps the
// page's 30 for Find
describe("--- colour-sort-payoff --- (round three M2.2) Colour Sort's start look", () => {
  /** A run of `settings` for `seed` in `world`, 30 s: when each sort completes (s) and the balls' radius (world px). */
  const sortsOf = (settings: SimulatorSettings, seed: number, world: { width: number; height: number }) => {
    const request = finderRequestOfSettings(settings, world, 35);
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    const view = engine.getColourSortView();
    const sorts: number[] = [];
    for (let frame = 1; frame <= 30 * 60; frame++) {
      engine.update(1000 / 60, 0);
      engine.consumeSoundEvents();
      if (view.completions > sorts.length) sorts.push(frame / 60);
    }
    return { sorts, radius: view.ballRadius, balls: view.total, end: view.firstEnd };
  };

  it("starts on 50 balls a colour of size 8 at speed 340 through gates of 55°, and leaves the link base as it was", () => {
    expect(clipStartSettings("colourSort")).toEqual({ csGateWidth: 55, csPerColour: 50, csSize: 8, csSpeed: 340, recordingDuration: 17 }); // (--- loop-whole-cycles --- round four M1.4: its clip of one whole cycle)
    expect(clipPacingDefaults("colourSort")).toEqual({});
    const base = defaultSettings("colourSort");
    expect([base.csGateWidth, base.csPerColour, base.csSize, base.csSpeed, base.csColours, base.csGates]).toEqual([35, 90, 4.5, 300, 4, 4]);
    expect(settingsToSearchParams(base).toString()).toBe("mode=colourSort");
    // the start look writes its fields out in a link, and a bare link still reads the link base
    expect(runQueryOf(settingsToSearchParams(startSettings("colourSort")).toString())).toBe("mode=colourSort&dur=17&csn=50&csw=55&csv=340&csr=8");
    const bare = settingsFromSearchParams(new URLSearchParams("mode=colourSort"));
    expect([bare.csGateWidth, bare.csPerColour, bare.csSize, bare.csSpeed]).toEqual([35, 90, 4.5, 300]);
    expect([bare.recordingDuration, base.recordingDuration]).toEqual([30, 30]); // --- loop-whole-cycles --- (round four M1.4: the link base keeps the page's 30)
    // a loop: Find keeps the page's 30 on the start look and on the link base
    expect([clipPacingFindSec(startSettings("colourSort")), clipPacingFindSec(base)]).toEqual([30, 30]);
  });

  it("opens the start look from its card and keeps the gallery's Colour Bullseye on the link base's run", () => {
    const row = lookRow("colourSort");
    expect(row.looks.map((look) => look.id)).toEqual(["plain", "card", "colour-bullseye"]);
    const start = startSettings("colourSort");
    const on = (id: string) => ({ ...start, ...lookPatch(row, row.looks.find((look) => look.id === id)!, start) });
    const run = (s: SimulatorSettings) => [s.csGateWidth, s.csPerColour, s.csSize, s.csSpeed];
    // the card is the start look under the hero look's trails; the gallery chip plays the mode's own balls, as before
    expect([run(on("card")), on("card").showTrails, start.showTrails]).toEqual([[55, 50, 8, 340], true, false]);
    expect(run(on("colour-bullseye"))).toEqual([35, 90, 4.5, 300]);
    // --- loop-whole-cycles --- (round four M1.4) the card keeps the start look's clip of one whole cycle; the gallery chip puts the
    // page's 30 back, the clip of the link base's longer sorts
    expect([start.recordingDuration, on("card").recordingDuration, on("colour-bullseye").recordingDuration]).toEqual([17, 17, 30]);
  });

  // measured when this was written, through the finder's engine on seeds 1–60 in both worlds: the first sort at a median 6.6 s
  // (800 × 450) and 7.1 s (450 × 450), 4.9–13.1 s, and 2 to 4 sorts in 30 s (3 on 87 of 120 runs); the link base's first sort
  // at a median 15.3 and 15.2 s (10.6–25.7 s), one sort in 30 s on 97 of 120 runs and never more than two. The balls' radius
  // 2.5 world px against 1.41. Below: seeds 1–12 of the start look in each world (first sorts 5.0–13.1 s), seeds 1–6 of the link
  // base (11.5–25.7 s on seeds 1–12), one world a test so the worker answers between them
  for (const world of WORLDS) {
    it(`sorts two to four times in a 30 s clip on seeds 1–12 in the ${world.width} × ${world.height} world`, { timeout: 120_000 }, async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const now = sortsOf(startSettings("colourSort"), seed, world);
        expect([label, now.balls, now.end, now.sorts.length >= 2 && now.sorts.length <= 4, now.sorts[0] >= 4.5 && now.sorts[0] <= 14]).toEqual([label, 200, "sorted", true, true]);
        await breathe();
      }
    });
  }

  it("where the link base sorts once or twice, the first time past 11 s, with balls 1.75 times narrower (seeds 1–6, both worlds)", { timeout: 120_000 }, async () => {
    let once = 0;
    for (const world of WORLDS) {
      for (let seed = 1; seed <= 6; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const before = sortsOf(defaultSettings("colourSort"), seed, world);
        expect([label, before.balls, before.sorts.length >= 1 && before.sorts.length <= 2, before.sorts[0] > 11]).toEqual([label, 360, true, true]);
        if (before.sorts.length === 1) once++;
        if (seed === 1) expect([label, sortsOf(startSettings("colourSort"), seed, world).radius / before.radius >= 1.75]).toEqual([label, true]);
        await breathe();
      }
    }
    expect(once).toBeGreaterThanOrEqual(9);
  });
});
// --- end colour-sort-payoff ---

// --- focus-shot-full-table --- (round three M2.2) Focus Shot starts on a fresh volley at every pass, the paths drawn and a transit
// of 3 s (lib/clipPacing.ts): the whole volley crosses the table on every pass and meets every 3 s, where the link base – a refire
// every four passes of 4 s – narrows onto the long axis and holds a cluster and a few strays from about 9 s to the refire at 16 s.
// The link base, its links, the card's gallery chip (Comet Volley) and the bot's templates keep the mode's own values; a loop
// keeps the page's 30 for Find
describe("--- focus-shot-full-table --- (round three M2.2) Focus Shot's start look", () => {
  /** A run of `settings` for `seed` in `world`, 30 s: the frames of its convergences, its volleys, every transit's spread, its sounds. */
  const passesOf = (settings: SimulatorSettings, seed: number, world: { width: number; height: number }) => {
    const request = finderRequestOfSettings(settings, world, 35);
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    const view = engine.getEllipseFociView();
    const frames: number[] = [];
    let sounds = 0;
    for (let frame = 1; frame <= 30 * 60; frame++) {
      engine.update(1000 / 60, 0);
      sounds += engine.consumeSoundEvents().length;
      if (view.convergences > frames.length) frames.push(frame);
    }
    return { frames, volleys: view.volleys, spreads: [...view.spreads], sounds, paths: view.settings.paths };
  };

  it("starts on a volley every pass, the paths drawn and a transit of 3 s, and leaves the link base as it was", () => {
    expect(clipStartSettings("ellipseFoci")).toEqual({ efReset: "every", efPaths: true, efTransit: 3, recordingDuration: 12 }); // (--- loop-whole-cycles --- round four M1.4: its clip of two whole passes)
    expect(clipPacingDefaults("ellipseFoci")).toEqual({});
    const base = defaultSettings("ellipseFoci");
    expect([base.efReset, base.efPaths, base.efTransit, base.efPasses, base.efTrail]).toEqual(["refire", false, 4, 4, 0.2]);
    expect(settingsToSearchParams(base).toString()).toBe("mode=ellipseFoci");
    // the start look writes its fields out in a link, and a bare link still reads the link base
    expect(runQueryOf(settingsToSearchParams(startSettings("ellipseFoci")).toString())).toBe("mode=ellipseFoci&dur=12&efT=3&efR=every&efPa=1");
    const bare = settingsFromSearchParams(new URLSearchParams("mode=ellipseFoci"));
    expect([bare.efReset, bare.efPaths, bare.efTransit]).toEqual(["refire", false, 4]);
    expect([bare.recordingDuration, base.recordingDuration]).toEqual([30, 30]); // --- loop-whole-cycles --- (round four M1.4: the link base keeps the page's 30)
    // a loop: Find keeps the page's 30 on the start look and on the link base
    expect([clipPacingFindSec(startSettings("ellipseFoci")), clipPacingFindSec(base)]).toEqual([30, 30]);
  });

  it("opens the start look from its card and keeps the gallery's Comet Volley on the link base's run", () => {
    const row = lookRow("ellipseFoci");
    expect(row.looks.map((look) => look.id)).toEqual(["plain", "card", "comet-volley"]);
    const start = startSettings("ellipseFoci");
    const on = (id: string) => ({ ...start, ...lookPatch(row, row.looks.find((look) => look.id === id)!, start) });
    const run = (s: SimulatorSettings) => [s.efReset, s.efPaths, s.efTransit, s.efTrail];
    // the card is the start look under the hero look's glow and long trails; the gallery chip plays the refire, as before
    expect([run(on("card")), on("card").showGlow, start.showGlow]).toEqual([["every", true, 3, 0.45], true, false]);
    expect(run(on("comet-volley"))).toEqual(["refire", false, 4, 0.45]);
    // --- loop-whole-cycles --- (round four M1.4) the card keeps the start look's clip of two whole passes; the gallery chip puts the
    // page's 30 back, the clip of the link base's 16 s refire
    expect([start.recordingDuration, on("card").recordingDuration, on("comet-volley").recordingDuration]).toEqual([12, 12, 30]);
  });

  // measured when this was written, through the finder's engine on seeds 1–12 in both worlds, and in Chromium the same: the motion
  // is analytic and the seed picks only the hues and the bed's chords, so every seed plays these passes
  for (const world of WORLDS) {
    it(`meets every 3 s with the whole volley on every pass, where the link base narrows to a cluster (seeds 1–12, ${world.width} × ${world.height})`, async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const now = passesOf(startSettings("ellipseFoci"), seed, world);
        const before = passesOf(defaultSettings("ellipseFoci"), seed, world);
        // ten convergences, the last on the clip's last frame, and a fresh volley at each; the link base seven and one refire
        expect([label, now.frames, now.volleys, now.paths]).toEqual([label, [180, 360, 540, 720, 900, 1080, 1260, 1440, 1620, 1800], 11, true]);
        expect([label, before.frames, before.volleys, before.paths]).toEqual([label, [240, 480, 720, 960, 1200, 1440, 1680], 2, false]);
        // every pass as wide as the first (145 world px), where the link base's fourth is under a quarter of its first (29 of 145)
        expect([label, now.spreads.length, now.spreads.every((spread) => Math.abs(spread - now.spreads[0]) < 1), now.spreads[0] > 140]).toEqual([label, 10, true, true]);
        expect([label, before.spreads[0] > 140, before.spreads[3] < before.spreads[0] / 4]).toEqual([label, true, true]);
        // more passes, more wall hits: over twice the sound events (15.3 a second against 6.6 on seed 1)
        expect([label, now.sounds > 2 * before.sounds]).toEqual([label, true]);
        await breathe();
      }
    });
  }
});
// --- end focus-shot-full-table ---

// --- brick-smash-start-look --- (round three M2.2) Brick Smash starts on six balls of size 7 that add a ball every 3rd break, with
// no gold capsules (lib/clipPacing.ts): the emblem breaks open in the first seconds and is gone at about 12.6 s, where the link
// base – three balls of size 5, a ball more every 4th break – chips a third of it in 10 s and clears it at about 20 s. The card
// plays the start look at its own speed 600. The link base, its links, the card's gallery chip (Emblem Smash) and the bot's
// templates keep the mode's own values; a loop keeps the page's 30 for Find
describe("--- brick-smash-start-look --- (round three M2.2) Brick Smash's start look", () => {
  /** A run of `settings` for `seed` in `world`, 30 s: the share of bricks gone at 10 s, when the emblem clears (s), its balls. */
  const smashOf = (settings: SimulatorSettings, seed: number, world: { width: number; height: number }) => {
    const request = finderRequestOfSettings(settings, world, 35);
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    const view = engine.getBrickRebuildView();
    const clears: number[] = [];
    let goneAt10 = -1;
    let wasClear = false;
    for (let frame = 1; frame <= 30 * 60; frame++) {
      engine.update(1000 / 60, 0);
      engine.consumeSoundEvents();
      const clear = view.clearedMs >= 0;
      if (clear && !wasClear) clears.push(frame / 60);
      wasClear = clear;
      if (frame === 10 * 60) goneAt10 = 1 - view.bricks / view.total;
    }
    return { clears, goneAt10, balls: view.firstBalls, radius: view.ballRadius, capsules: view.settings.capsules };
  };

  it("starts on six balls of size 7 that add a ball every 3rd break, and leaves the link base as it was", () => {
    expect(clipStartSettings("brickRebuild")).toEqual({ brBalls: 6, brEvery: 3, brSize: 7 });
    expect(clipPacingDefaults("brickRebuild")).toEqual({});
    const base = defaultSettings("brickRebuild");
    expect([base.brBalls, base.brEvery, base.brSpeed, base.brSize, base.brCapsules]).toEqual([3, 4, 450, 5, false]);
    expect(settingsToSearchParams(base).toString()).toBe("mode=brickRebuild");
    // the start look writes its fields out in a link, and a bare link still reads the link base; no gold capsules in either
    expect(runQueryOf(settingsToSearchParams(startSettings("brickRebuild")).toString())).toBe("mode=brickRebuild&brB=6&brE=3&brS=7");
    expect(startSettings("brickRebuild").brCapsules).toBe(false);
    const bare = settingsFromSearchParams(new URLSearchParams("mode=brickRebuild"));
    expect([bare.brBalls, bare.brEvery, bare.brSize]).toEqual([3, 4, 5]);
    // a loop: Find keeps the page's 30 on the start look and on the link base
    expect([clipPacingFindSec(startSettings("brickRebuild")), clipPacingFindSec(base)]).toEqual([30, 30]);
  });

  it("opens the start look from its card at the card's speed and keeps the gallery's Emblem Smash on the link base's run", () => {
    const row = lookRow("brickRebuild");
    expect(row.looks.map((look) => look.id)).toEqual(["plain", "card", "emblem-smash"]);
    const start = startSettings("brickRebuild");
    const on = (id: string) => ({ ...start, ...lookPatch(row, row.looks.find((look) => look.id === id)!, start) });
    const run = (s: SimulatorSettings) => [s.brBalls, s.brEvery, s.brSpeed, s.brSize, s.brCapsules];
    // the card is the start look at speed 600 under the hero look's trails and glow; the gallery chip plays the mode's own balls
    expect([run(on("card")), on("card").showTrails, start.showTrails]).toEqual([[6, 3, 600, 7, false], true, false]);
    expect(run(on("emblem-smash"))).toEqual([3, 4, 600, 5, false]);
  });

  // measured when this was written, through the finder's engine on seeds 1–24 in both worlds, which play it the same (and Chromium
  // run for run): the emblem cleared at a median 12.6 s (8.9–15.5 s) with 306 balls, 83 % gone at 10 s (median), a second clear
  // inside 30 s on 9 of 24; the link base at a median 20.2 s (16.6–23.2 s) with 228 balls, 32 % gone at 10 s; the card's speed
  // 600 at a median 9.5 s (8.1–11.4 s), twice in 30 s on all 24. Below: seeds 1–12 (start look 10.9–14.2 s, at least 62 % gone at
  // 10 s; link base 18.8–23.2 s, at most 47 %), the card on seeds 1–6, one world a test so the worker answers between them
  for (const world of WORLDS) {
    it(`clears the emblem by 9–16 s on seeds 1–12, where the link base waits past 16 s (${world.width} × ${world.height})`, { timeout: 120_000 }, async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const now = smashOf(startSettings("brickRebuild"), seed, world);
        const before = smashOf(defaultSettings("brickRebuild"), seed, world);
        expect([label, now.balls, now.capsules, now.clears[0] >= 9 && now.clears[0] <= 16, now.goneAt10 >= 0.55]).toEqual([label, 306, false, true, true]);
        expect([label, before.balls, before.clears.length, before.clears[0] > 16, before.goneAt10 <= 0.5]).toEqual([label, 228, 1, true, true]);
        if (seed <= 6) {
          // the card: the start look at speed 600 clears by 12 s and again inside the clip
          const card = smashOf({ ...startSettings("brickRebuild"), brSpeed: 600 }, seed, world);
          expect([label, card.clears.length, card.clears[0] <= 12]).toEqual([label, 2, true]);
        }
        if (seed === 1) expect([label, now.radius / before.radius >= 1.35]).toEqual([label, true]);
        await breathe();
      }
    });
  }
});
// --- end brick-smash-start-look ---

// --- loop-whole-cycles --- (round four M1.4) Three loop start looks record whole cycles, not repeats (lib/clipPacing.ts): with Export
// whole loops on (the default) a recording ends on the seam that closes its last whole cycle, and a seam is the run's first frame
// again, so the page's 30 s held the same loop several times – Focus Shot five passes of 6 s, Chord Stars two loops of 15 s, Colour
// Sort two or three sorts –, while the platform's own replay loops a seamless clip anyway. Their clips: 12 s (two passes), 16 s (one
// loop of 15 s, cut on its seam) and 17 s (one sort with its hold and remix: Colour Sort's cycle is its run's, 8.0–16.5 s on seeds
// 1–200 in both worlds, in Node and in Chromium). The clip length reaches no engine, so the runs, their links, Find and the
// fingerprints stay
describe("--- loop-whole-cycles --- (round four M1.4) Loop start looks record whole cycles", () => {
  /**
   * A run of `settings` for `seed` in `world`, 60 frames a second, under the recordings' whole-loop cut of its own clip and of the
   * page's 30 s, ended as the fast export ends a clip (lib/recording/fastRender.ts: the frame at the set length is not exported,
   * nor shown to the cut, unless the cut waits for a seam past it): each cut's end (s), whole cycles and whether it ended on a
   * seam, and the run's seams (s, on the recording's clock: the frames a cut without an end takes for seams).
   */
  const cutsOf = (settings: SimulatorSettings, seed: number, world: { width: number; height: number }) => {
    const request = finderRequestOfSettings(settings, world, 35);
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    const cuts = [new WholeLoopCut(settings.recordingDuration, 1 / 60), new WholeLoopCut(30, 1 / 60)];
    const endless = new WholeLoopCut(Infinity, 1 / 60);
    const ends: (number | null)[] = [null, null];
    const seams: number[] = [];
    const sec = (frame: number) => Math.round((1000 * frame) / 60) / 1000;
    for (let frame = 1; frame <= 31 * 60 && ends.some((end) => end === null); frame++) {
      engine.update(1000 / 60, 0);
      engine.consumeSoundEvents();
      const now = engine.getLoopSeams();
      endless.frame(frame / 60, engine.getElapsedMs(), now);
      if (endless.cycles > seams.length) seams.push(sec(frame));
      cuts.forEach((cut, i) => {
        if (ends[i] !== null) return;
        if (frame / 60 >= cut.durationSec - 1e-9 && frame / 60 >= cut.limitSec - 1e-9) ends[i] = sec(frame);
        else if (cut.frame(frame / 60, engine.getElapsedMs(), now) === "stop") ends[i] = sec(frame);
      });
    }
    const of = (i: number) => ({ end: ends[i], cycles: cuts[i].cycles, onSeam: cuts[i].cutOnSeam });
    return { clip: of(0), page: of(1), seams };
  };

  it("starts Chord Stars on its link base's run in a clip of 16 s, and leaves every run, link and Find target as it was", () => {
    expect(clipStartSettings("starChords")).toEqual({ recordingDuration: 16 });
    expect(startSettings("starChords")).toEqual({ ...applyTheme({ ...defaultSettings("starChords"), recordingDuration: 16 }, "plate"), clipHook: true }); // --- plate-redesign ---
    expect(runQueryOf(settingsToSearchParams(startSettings("starChords")).toString())).toBe("mode=starChords&dur=16");
    expect(settingsFromSearchParams(new URLSearchParams("mode=starChords")).recordingDuration).toBe(30);
    // the Looks row: Plain and the card play the clip of one loop, the gallery's Golden Stars the page's 30
    expect(lookRow("starChords").looks.map((look) => [look.id, look.settings.recordingDuration])).toEqual([["plain", 16], ["card", 16], ["golden-stars", 30]]);
    for (const mode of ["ellipseFoci", "colourSort", "starChords"] as const) {
      const start = startSettings(mode);
      // the clip length reaches neither the engine nor its world: the run is the start look's at any length, and Find keeps 30 (it
      // reaches only the modes that end on it – Double Pendulum, Capture the Flag and Beat Drop –, never these three)
      const runOf = (s: SimulatorSettings) => {
        const { physicsConfig, modeSettings } = finderRequestOfSettings(s);
        const bag = { ...modeSettings } as unknown as Record<string, Record<string, unknown>>;
        for (const [key, field] of [["doublePendulum", "clipSeconds"], ["ctf", "clipSeconds"], ["beatDrop", "clipSec"]] as const) bag[key] = { ...bag[key], [field]: null };
        return JSON.stringify([physicsConfig, bag]);
      };
      expect([mode, runOf(start)]).toEqual([mode, runOf({ ...start, recordingDuration: 30 })]);
      expect([mode, clipPacingFindSec(start), clipPacingFindSec(defaultSettings(mode)), defaultSettings(mode).recordingDuration]).toEqual([mode, 30, 30, 30]);
    }
  });

  // measured when this was written, and in Chromium the same: both motions are analytic, Focus Shot's seam every 6.0 s and Chord
  // Stars' every 15.0 s on every seed in both worlds. A clip of exactly 15 s ends at its length on the seam's own frame, which the
  // cut is never shown (the fast export of seed 1 counted no loop): Chord Stars' clip is 16 s, cut on that seam; Focus Shot's seam
  // at 6 s already lets its cut of 12 s run on to the one at 12 s
  for (const world of WORLDS) {
    it(`cuts Focus Shot's and Chord Stars' start looks on their seams at 12.0 and 15.0 s, where 30 s held five and two loops (seeds 1–12, ${world.width} × ${world.height})`, { timeout: 60_000 }, async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const focus = cutsOf(startSettings("ellipseFoci"), seed, world);
        expect([label, focus.seams.slice(0, 2), focus.clip, focus.page]).toEqual([label, [6, 12], { end: 12, cycles: 2, onSeam: true }, { end: 30, cycles: 5, onSeam: true }]);
        const stars = cutsOf(startSettings("starChords"), seed, world);
        expect([label, stars.seams.slice(0, 2), stars.clip, stars.page]).toEqual([label, [15, 30], { end: 15, cycles: 1, onSeam: true }, { end: 30, cycles: 2, onSeam: true }]);
        if (seed === 1) expect([label, cutsOf({ ...startSettings("starChords"), recordingDuration: 15 }, seed, world).clip]).toEqual([label, { end: 15, cycles: 0, onSeam: false }]);
        await breathe();
      }
    });
  }

  // measured when this was written, through the finder's engine on seeds 1–200 in both worlds: the first seam at 8.17–16.43 s
  // (medians 10.4 s at 450 × 450, 10.2 s at 800 × 450), and in Chromium, which plays other runs, at 8.02–16.5 s – 13 s, about seed
  // 1's cycle in the phone world, would cut 26 of the 400 runs and 27 of the 400 in Chromium mid-sort; 17 s cuts all 800 on a seam,
  // after one cycle on 784 and two on the 16 whose cycle is 8.5 s or shorter (30 s: one on 6, two on 504, three on 290). A seam is
  // the run's first frame again, so every cycle of a run is as long as its first. Below: seeds 1–12 (first seams 8.3–16.43 s; two
  // cycles on seed 6 in the phone world, 8.3 s), one world a test so the worker answers between them
  for (const world of WORLDS) {
    it(`cuts Colour Sort's start look on a seam after one whole sort, two where it takes 8.5 s or less, where 30 s held two or three (seeds 1–12, ${world.width} × ${world.height})`, { timeout: 120_000 }, async () => {
      let twice = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const label = `seed ${seed} ${world.width}`;
        const sort = cutsOf(startSettings("colourSort"), seed, world);
        const cycle = sort.seams[0];
        const cycles = 2 * cycle <= 17 + 1 / 60 ? 2 : 1;
        if (cycles === 2) twice++;
        expect([label, cycle >= 8 && cycle <= 16.5, sort.clip]).toEqual([label, true, { end: sort.seams[cycles - 1], cycles, onSeam: true }]);
        // the page's 30 s: the same cycle again on every seed but the longest (16.43 s: seed 2 in the phone world)
        expect([label, sort.page.onSeam, sort.page.end === sort.seams[sort.page.cycles - 1], sort.page.cycles > cycles || cycle > 15]).toEqual([label, true, true, true]);
        await breathe();
      }
      expect(twice).toBe(world.width === 450 ? 1 : 0);
    });
  }

  it("ends Colour Sort's longest first sort of seeds 1–12, 16.43 s, on its seam, where a clip of 13 s ends it mid-sort", () => {
    const phone = { width: 450, height: 450 };
    const sort = cutsOf(startSettings("colourSort"), 2, phone);
    expect([sort.seams[0], sort.clip]).toEqual([16.433, { end: 16.433, cycles: 1, onSeam: true }]);
    const short = cutsOf({ ...startSettings("colourSort"), recordingDuration: 13 }, 2, phone);
    expect(short.clip).toEqual({ end: 13, cycles: 0, onSeam: false });
  });
});
// --- end loop-whole-cycles ---

// --- find-every-look --- (round four M3.1) Every look a visitor can open offers a Find length its runs reach: each mode's start
// look, each look of its Looks row, the links of its mode page, every gallery preset and each Mode Lab game (lib/lookRoutes.ts
// everyLookRoute; a bare link is no look). Before, Fight League, Song Ring, Sand Plate, Mode Lab and four gallery looks offered
// "Find 30s Simulation", which none of their runs reached, and on Sand Plate Find answered at once "always lasts exactly 17.8s"
describe("--- find-every-look --- (round four M3.1) every look a visitor opens offers a Find length its runs reach", () => {
  const routes = everyLookRoute();
  /** A route's look as the lists below name it: its mode and look, a mode page's plain link being the start look. */
  const nameOf = (route: LookRoute) => `${route.mode}/${route.look === "plain" ? "start" : route.look}`;
  /**
   * The listed exceptions, each named: runs on which no length stands out, whose target meets none of seeds 1–12 in a world,
   * so the walk asks one of seeds 1–40 there (the audit's seeds; in brackets the runs within ± 0.5 s of 80 in both worlds, the
   * most any 0.5 s step holds after them). Power Layers' bare link (120 layers, 8.8 s on every seed) is the other listed
   * exception: no look plays it, so the walk never meets it. --- challenge-on-start --- (round four M3.2, D2) Classic's and
   * Portal's Challenge looks play on the start look since and land their 12 s and 16 s on seeds 1–12 in both worlds: off the list.
   * Capture the Flag's plays its start look's run under the deal's glow, the card's run (the Looks row shows it once, as the card,
   * and the mode page leaves it out): listed with them, its 20 s first met on seed 17 in both worlds.
   */
  const SPREAD: Record<string, string> = {
    "colorMatch/start": "the pace's 22 s (6; 21 s: 8) over at 10.0–41.5 s",
    "maze/start": "the pace's 15 s (12) over at 6.7–27.5 s",
    "mergeRing/start": "the pace's 23 s (12; 19.5 s: 18) over at 15.5–33.4 s",
    "mergeRing/card": "the start look's run under the card's glow",
    "mergeRing/neon-merge": "the start look's run under Neon Merge's dressing",
    "ctf/start": "20 s (6 below the time limit; its 27.0 s: 22) over at 6.8–27 s",
    "ctf/card": "the start look's run under the card's glow",
    "ctf/daily": "the start look's run under the deal's glow, the card's (--- challenge-on-start --- round four M3.2, D2; before, the deal's 25 s on the link base)",
    "battle/circle-royale": "19.5 s (12; 20 s: 10) over at 12.6–34.6 s",
    "blueprint/colour-conquest": "10 s (Chromium 7, Node 5; 11 s and 13 s: 6) over at 4.7–28.7 s",
    "blueprint/conquer": "Colour Conquest's game by its name",
    "blueprint/tierClimb": "21 s (Chromium 11, Node 11) over at 15.3–60 s",
  };
  /**
   * The looks whose every run is over before the Find slider's 10 s, so no target can be theirs. --- claim-in-clip --- (round
   * four M3.2) Land Claim's card look and Four Flags were (over at 7.0–9.2 s); one ball a country plays their claim to 14.0–18.8 s
   * since, and both offer 16 s: none is left, and a look that comes back under 10 s fails the walk until it is listed here.
   */
  const UNDER_TEN: Record<string, string> = {};

  it("walks each mode's start look, its Looks row and mode page, every gallery preset and every Mode Lab game, and keeps each look's target through a reload and its dressing", { timeout: 60_000 }, async () => {
    const names = new Set(routes.map(nameOf));
    for (const mode of MODE_IDS) expect([mode, routes.some((route) => route.kind === "start" && route.mode === mode)]).toEqual([mode, true]);
    for (const preset of GALLERY) expect([preset.id, routes.some((route) => route.kind === "gallery" && route.look === preset.id)]).toEqual([preset.id, true]);
    for (const id of BLUEPRINT_CATALOG_IDS) expect([id, names.has(`blueprint/${id}`)]).toEqual([id, true]);
    // (the M1 review: Spinning Hoops' 19 held on the start look's own object alone) a reload of the look's link, a theme, a
    // glow, trails or a background put on it leave its target as it is
    const dressings = ["glow=0", "glow=1", "trails=1", "trails=0", "wglow=1", "ctrail=1", "rball=1", "rwalls=1", "tt=2.5", "theme=ocean&bgt=gradient&bg1=%23001d3d&bg2=%23005f73&ps=bubbles&trc=%234cc9f0%2C%2380ffdb"];
    for (const route of routes) {
      await breathe(); // (a turn of the event loop per look: --- colour-sort-payoff --- above)
      const own = clipPacingFindSec(route.settings);
      const link = settingsToSearchParams(route.settings);
      const kept = [clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(link))), clipPacingFindSec(structuredClone(route.settings))];
      for (const dressing of dressings) {
        const params = new URLSearchParams(link);
        for (const [key, value] of new URLSearchParams(dressing)) params.set(key, value);
        kept.push(clipPacingFindSec(settingsFromSearchParams(params)));
      }
      expect([route.kind, nameOf(route), kept]).toEqual([route.kind, nameOf(route), kept.map(() => own)]);
    }
    // a run of the visitor's own keeps the page's 30: another fighter, tune, note count, lab spec or slider, team size
    const read = (query: string) => clipPacingFindSec(settingsFromSearchParams(new URLSearchParams(query)));
    expect([read("mode=fightLeague"), read("mode=fightLeague&flHp=150"), read("mode=fightLeague&flSm=0"), read("mode=fightLeague&smo=0")]).toEqual([17, 30, 30, 30]);
    // --- heavy-rules --- the start look's fight: its sound and its slow motion switches are no part of the run, its health, rules and ball size are
    const heavy = "mode=fightLeague&flRu=heavy&flHp=140&r=12";
    expect([read(heavy), read(`${heavy}&flSm=0`), read(`${heavy}&flSnd=struck`), read("mode=fightLeague&flRu=heavy"), read(`${heavy}&fl2=vader`), read(`${heavy}&flBo=3`), read("mode=fightLeague&flHp=140&r=12")]).toEqual([14.5, 14.5, 14.5, 30, 30, 30, 30]);
    expect([read("mode=songRing"), read("mode=songRing&srb=2")]).toEqual([21, 30]);
    expect([read("mode=sandPlate"), read("mode=sandPlate&spn=12"), read("mode=sandPlate&spl=1")]).toEqual([17.8, 30, 30]);
    expect([read("mode=blueprint"), read("mode=blueprint&blp=lastIn"), read("mode=blueprint&blp=tierClimb")]).toEqual([19, 17, 21]);
    expect([read("mode=ctf"), read("mode=ctf&ctfn=3"), read("mode=ctf&ctfw=2")]).toEqual([25, 30, 30]);
    expect([read("mode=multipliers&mpsb=3"), read("mode=multipliers&mpsb=3&mprw=12"), read("mode=multipliers")]).toEqual([13.5, 20.5, 30]);
  });

  it("lands each look's target on one of seeds 1–12 in both page worlds, but the listed exceptions", { timeout: 240_000 }, async () => {
    const near = (end: number, sec: number) => Math.abs(end - sec) <= 0.5 + 1e-9;
    // the ends (s) of seeds 1, 2, … of each request, as far as the walk asked: the looks that play one run share them
    const runs = new Map<string, number[]>();
    const endsOf = (request: ReturnType<typeof pageFinderRequest>) => {
      const id = JSON.stringify([request.mode, request.modeSettings, request.physicsConfig, request.maxSimTimeSec]);
      let ends = runs.get(id);
      if (!ends) runs.set(id, (ends = []));
      return ends;
    };
    /** The first of seeds 1–`upTo` whose run ends within ± 0.5 s of `sec`, or 0. */
    const firstNear = (request: ReturnType<typeof pageFinderRequest>, sec: number, upTo: number) => {
      const ends = endsOf(request);
      for (let seed = 1; seed <= upTo; seed++) {
        if (ends.length < seed) ends.push(simulateSeed(seed, request, request.maxSimTimeSec * 1000) / 1000);
        if (near(ends[seed - 1], sec)) return seed;
      }
      return 0;
    };
    const excepted = new Set<string>();
    let walked = 0;
    for (const route of routes) {
      await breathe(); // (the walk runs for about 40 s: a turn of the event loop per look, --- colour-sort-payoff --- above)
      const settings = route.settings;
      const name = nameOf(route);
      // (a look whose Find searches its own outcome – an orb grid's resolve, a colour sort, Perfect Fit's tiling – or reads as
      // endless has no length to offer)
      if (effectiveOutcome("duration", availableOutcomes(settings.mode, outcomeContextOfSettings(settings, { paintPicture: false }))) !== "duration") continue;
      const sec = clipPacingFindSec(settings);
      walked++;
      for (const world of WORLDS) {
        const label = `${route.kind} ${name} ${world.width}x${world.height} at ${sec} s`;
        const request = pageFinderRequest(settings, { physicsConfig: physicsConfigOfSettings(settings, world), targetSec: sec, toleranceSec: 0.5, maxSeeds: 1000, depthBudgetMs: 0, panelTargetSec: sec, panelToleranceSec: 0.5, rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(settings), paintPicture: false });
        const fixed = fixedRunDurationSec(settings.mode, request.modeSettings);
        if (fixed !== null) {
          // a fixed-length run is its target (Sand Plate's 17.8 s, a cycle, a countdown)
          expect([label, near(fixed, sec)]).toEqual([label, true]);
          continue;
        }
        if (firstNear(request, sec, 12) > 0) continue;
        excepted.add(name);
        if (name in UNDER_TEN) {
          const ends = endsOf(request).slice(0, 12);
          expect([label, ends.length, ends.every((end) => end < RANGES.findDuration.min)]).toEqual([label, 12, true]);
          continue;
        }
        expect([label, "a listed exception", name in SPREAD]).toEqual([label, "a listed exception", true]);
        expect([label, "one of seeds 13–40", firstNear(request, sec, 40) > 12]).toEqual([label, "one of seeds 13–40", true]);
      }
    }
    expect(walked).toBeGreaterThan(300); // (355 of the 421 looks when this was written: the rest search an outcome of their own)
    // every exception is one: a look listed that lands on seeds 1–12 in both worlds comes off the list
    expect([...excepted].sort()).toEqual([...Object.keys(SPREAD), ...Object.keys(UNDER_TEN)].sort());
  });
});
// --- end find-every-look ---
