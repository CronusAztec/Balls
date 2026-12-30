import { afterEach, describe, expect, it, vi } from "vitest";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { clipPacingFindSec, DEFAULT_FIND_SEC } from "@/lib/clipPacing";
import { startSettings } from "@/lib/studioLooks";
import { MAKE_CLIP_AS_IS, MAKE_CLIP_ENDING, MAKE_CLIP_TOLERANCE_SEC, makeClipAsIs, makeClipFind, makeClipKind, makeClipPick, makeClipTemplates, type MakeClipFind } from "@/lib/bot/makeClip";
import { LAB_GAMES, isLabGame, isLabGameReady, labTemplateId, readyTemplates, templateById, templatePlayOf } from "@/lib/bot/templates";
import { BOT_PLATFORMS } from "@/lib/bot/playbook";
import { physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { findSimulation } from "@/lib/simulation/finder";
import { PF_FINDER_TRIES } from "@/lib/simulation/perfectFitFinder"; // --- make-clip-start --- (A-g4 review)
import { onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings";
import { pageFinderRequest } from "@/lib/simulation/pageFinderRequest";
import type { SimulatorSettings } from "@/lib/settings";
import { BLUEPRINT_PRESET_IDS } from "@/lib/physics/modes/blueprint"; // --- make-clip-lab ---
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- make-clip --- --- make-clip-start --- (round two A7, R6 and R8) "Make me a clip" stays on the page's mode on every
 * platform: one of the mode's own templates that ends resolved, or the mode's start look on a run the page's own Find finds
 * (lib/bot/makeClip.ts). Before, 14 modes without a template got another mode's clip (Lines, Paint, Race …) and 7 whose
 * templates all cut before the payoff (Target, Portal, Shatter …) got a clip that never showed their finale. The templates
 * themselves (templates.ts, the crew's corpus and the bot's digests) are untouched: tests/botTemplates.test.ts pins them.
 */

/** The modes that get a start clip on this tree: no template of their own, or only templates that cut before the payoff. */
const START_MODES: readonly ModeId[] = [
  // no template of their own (R8)
  "lines", "paint", "drop", "box", "illusion", "race", "runner", "paddle", "vortex", "beatDrop", "beatMachine", "waveTank", "perfectFit", "mergeRing",
  // their templates all end on a cliffhanger, before the payoff (R6)
  "accumulation", "target", "portal", "shatter", "colorMatch", "territory", "landClaim",
];

const WORLDS = [
  { width: 800, height: 450 },
  { width: 450, height: 450 },
] as const;

/** The page's Find on `s`, as Simulator.tsx runs it for a start clip (`find`'s target and search): nothing of the page's own loaded. */
function pageFind(s: SimulatorSettings, world: { width: number; height: number }, find: MakeClipFind) {
  return findSimulation(
    pageFinderRequest(s, {
      physicsConfig: physicsConfigOfSettings(s, world),
      targetSec: find.targetSec,
      toleranceSec: find.toleranceSec,
      maxSeeds: 300,
      depthBudgetMs: 0,
      panelTargetSec: DEFAULT_FIND_SEC,
      panelToleranceSec: 0.5,
      rhythmBeat: null,
      melody: [],
      onBeat: onBeatConfigOfSettings(s),
      paintPicture: false,
      ...(find.outcome ? { outcome: { kind: find.outcome, clipSec: find.targetSec } } : {}),
      ...(find.seedBase !== undefined ? { solutionSeedBase: find.seedBase } : {}), // (A-g4 review) as Simulator.tsx runFinderWith
    }),
    () => {},
  );
}

describe("Make me a clip keeps the page's mode (make-clip-start)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals(); // (A-g4 review) the requestAnimationFrame stub below
  });

  it("plays a template for a mode whose own templates end resolved, else the mode's start look, on every platform", () => {
    for (const platform of BOT_PLATFORMS) {
      const starts: ModeId[] = [];
      for (const mode of MODE_IDS) {
        const own = readyTemplates("all").filter((t) => t.mode === mode && templatePlayOf(t.id)?.platforms.includes(platform));
        const resolved = own.some((t) => templatePlayOf(t.id)!.endings.includes(MAKE_CLIP_ENDING));
        const kind = makeClipKind(mode, platform);
        expect(kind, `${platform} ${mode}`).toBe(resolved ? "template" : "start");
        if (kind === "start") starts.push(mode);
        for (let turn = 0; turn < 3; turn++) {
          const pick = makeClipPick(mode, platform, turn, "salt")!;
          expect(pick, `${platform} ${mode} ${turn}`).not.toBeNull();
          expect(pick.kind, `${platform} ${mode} ${turn}`).toBe(kind);
          expect(pick.mode, `${platform} ${mode} ${turn}`).toBe(mode);
          expect(makeClipPick(mode, platform, turn, "salt"), `${platform} ${mode} ${turn}`).toEqual(pick);
          if (pick.kind === "template") {
            const ids = makeClipTemplates(mode, platform).ids;
            expect(pick.template, `${platform} ${mode} ${turn}`).toBe(ids[turn % ids.length]);
            expect(own.map((t) => t.id), `${platform} ${mode} ${turn}`).toContain(pick.template);
            expect(templatePlayOf(ids[0])!.endings, `${platform} ${mode}`).toContain(MAKE_CLIP_ENDING);
          } else {
            expect(pick.settings, `${platform} ${mode} ${turn}`).toEqual(startSettings(mode));
            expect(pick.find, `${platform} ${mode} ${turn}`).toEqual(makeClipFind(pick.settings, turn)); // (A-g4 review: the press's turn, Perfect Fit's next tilings)
            expect(Number.isInteger(pick.seed) && pick.seed > 0, `${platform} ${mode} ${turn}`).toBe(true);
          }
        }
      }
      expect([...starts].sort(), platform).toEqual([...START_MODES].sort());
    }
  });

  // (round two A8a) Ball Drop's and Land Claim's measured targets moved from lib/bot/makeClip.ts into lib/clipPacing.ts: the Find
  // panel searches their link bases, which their pages start on, at them too, so the press's target is the page's own on every mode
  it("searches a start look at the page's own target, which is no longer the page's 30 where no run of the look comes near it", () => {
    for (const mode of START_MODES) {
      const s = startSettings(mode);
      const find = makeClipFind(s);
      if (MAKE_CLIP_AS_IS.has(mode)) {
        expect(find, mode).toBeNull();
        continue;
      }
      expect(find!.toleranceSec, mode).toBe(MAKE_CLIP_TOLERANCE_SEC);
      // (the run's length, but Perfect Fit's loop: the Find panel's own search on it, the most pieces on the floor)
      expect(find!.outcome, mode).toBe(mode === "perfectFit" ? "most-on-floor" : undefined);
      const own = clipPacingFindSec(s);
      expect(find!.targetSec, mode).toBe(own);
      if (mode === "drop" || mode === "landClaim") {
        expect(own, mode).toBeLessThan(DEFAULT_FIND_SEC);
        expect(find!.targetSec, mode).toBeLessThan(DEFAULT_FIND_SEC);
      }
    }
  });

  it("finds a run of every start look it searches in the page's two worlds, and the fixed loops are what Find cannot search", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
    vi.spyOn(Date, "now").mockReturnValue(20_261_128); // (the finder's seed base: one search, the same on every run of the test)
    for (const mode of START_MODES) {
      const s = startSettings(mode);
      const find = makeClipFind(s);
      for (const world of WORLDS) {
        if (!find) {
          // the Wave Tank's water reads as endless; Beat Machines' tune is one 20.4 s loop on every seed, not the page's 30
          const asIs = await pageFind(s, world, { targetSec: DEFAULT_FIND_SEC, toleranceSec: MAKE_CLIP_TOLERANCE_SEC });
          expect(asIs.found, `${mode} ${world.width}`).toBe(false);
          expect(asIs.endless === true || asIs.duration < s.recordingDuration, `${mode} ${world.width} ${JSON.stringify(asIs)}`).toBe(true);
          continue;
        }
        const result = await pageFind(s, world, find);
        expect(result.found, `${mode} ${world.width} ${JSON.stringify(result)}`).toBe(true);
        // (Perfect Fit's search picks the solution and fits whole loops of it to the clip; every other run lands within the tolerance)
        if (mode === "perfectFit") expect([result.outcome, result.duration <= find.targetSec], `${mode} ${world.width}`).toEqual(["most-on-floor", true]);
        else expect(Math.abs(result.duration - find.targetSec), `${mode} ${world.width}`).toBeLessThanOrEqual(find.toleranceSec + 1e-9);
      }
    }
  }, 60_000);

  // --- contested-runs --- the three contests whose winner a start look can settle early
  it("asks Land Claim, Territory and Race alone for a run that stays open, on every press", () => {
    for (const mode of MODE_IDS) {
      for (const turn of [0, 1]) {
        const find = makeClipFind(startSettings(mode), turn);
        expect(find?.contested, `${mode} ${turn}`).toBe(mode === "landClaim" || mode === "territory" || mode === "race" ? true : undefined);
      }
    }
    for (const mode of ["landClaim", "territory", "race"] as const) expect(makeClipPick(mode, "reels", 0, "salt"), mode).toMatchObject({ kind: "start", find: { contested: true } });
  });

  // --- make-clip-start --- (A-g4 review) "Another clip" only where another clip can differ
  it("plays a fixed loop as it is on every press, and gives Perfect Fit's next presses the next solution seeds", async () => {
    for (const platform of BOT_PLATFORMS) {
      expect(MODE_IDS.filter((mode) => makeClipAsIs(mode, platform)), platform).toEqual(MODE_IDS.filter((mode) => MAKE_CLIP_AS_IS.has(mode)));
      for (const mode of START_MODES) {
        const bases = [0, 1, 2].map((turn) => {
          const pick = makeClipPick(mode, platform, turn, "salt")!;
          return pick.kind === "start" ? pick.find?.seedBase : pick.kind;
        });
        // (every other search draws its own seeds: the finder's base is the clock)
        expect(bases, `${platform} ${mode}`).toEqual(mode === "perfectFit" ? [undefined, 1 + PF_FINDER_TRIES, 1 + 2 * PF_FINDER_TRIES] : [undefined, undefined, undefined]);
      }
    }
    // the first press is the Find button's own search (seed 1 up), each next one another tiling
    const s = startSettings("perfectFit");
    const seeds: number[] = [];
    for (let turn = 0; turn < 3; turn++) {
      const find = makeClipFind(s, turn)!;
      const result = await pageFind(s, WORLDS[0], find);
      expect([turn, result.found, result.outcome], `${turn}`).toEqual([turn, true, "most-on-floor"]);
      expect(result.perfectFit!.seed, `${turn}`).toBeGreaterThanOrEqual(find.seedBase ?? 1);
      expect(result.perfectFit!.seed, `${turn}`).toBeLessThan((find.seedBase ?? 1) + PF_FINDER_TRIES);
      seeds.push(result.perfectFit!.seed);
    }
    expect(new Set(seeds).size, seeds.join()).toBe(3);
    expect(seeds[0]).toBe((await pageFind(s, WORLDS[0], { targetSec: makeClipFind(s)!.targetSec, toleranceSec: MAKE_CLIP_TOLERANCE_SEC, outcome: "most-on-floor" })).perfectFit!.seed);
  });

  it("leaves the templates as they are: a start clip plans none", () => {
    const before = JSON.stringify(readyTemplates("all").map((t) => [t.id, templatePlayOf(t.id)]));
    for (const platform of BOT_PLATFORMS) for (const mode of START_MODES) makeClipPick(mode, platform, 0, "salt");
    expect(JSON.stringify(readyTemplates("all").map((t) => [t.id, templatePlayOf(t.id)]))).toBe(before);
  });

  it("says what the press does in every locale: a start clip's own note, a fixed loop's, and no 'another mode' note left", () => {
    for (const messages of [en, pl, es]) {
      const studio = messages.SiteRedesign.studio as Record<string, string>;
      expect(studio.makeClipStartNote.length).toBeGreaterThan(20);
      expect(studio.makeClipStartNote).not.toBe(studio.makeClipNote);
      // (A-g4 review) a fixed loop's own note: it finds nothing, so it never says it does
      expect(studio.makeClipLoopNote.length).toBeGreaterThan(20);
      expect(new Set([studio.makeClipLoopNote, studio.makeClipStartNote, studio.makeClipNote]).size).toBe(3);
      expect(studio.makeClipOther).toBeUndefined();
      expect(studio.makeClipOtherShort).toBeUndefined();
    }
  });
});

// --- make-clip-lab --- (round four M3.3) Make me a clip on a Mode Lab look makes a clip of that game. Before, every press on a lab
// look (blp=thinIce, blp=lastIn: half the gallery's lab looks) switched the page to Glass Hatchery's clip.
describe("Make me a clip keeps the Mode Lab game (make-clip-lab)", () => {
  /** The game a pick plays: a template's own (its variant's blPreset), or the start look's. */
  const gameOf = (pick: ReturnType<typeof makeClipPick>) => {
    if (!pick) return null;
    if (pick.kind === "start") return pick.settings.blPreset;
    const info = templateById(pick.template)!;
    return info.binding.variants.find((v) => v.id === pick.template)?.own?.patch?.blPreset ?? null;
  };
  const HIDDEN = ["conquer", "tierClimb", "hotPotato", "lastIn", "sleepers", "barJump"];

  it("names a template for every catalog game, and hides the six the planner cannot time", () => {
    expect(LAB_GAMES.map((g) => g.id).sort()).toEqual([...BLUEPRINT_PRESET_IDS].sort());
    for (const { id } of LAB_GAMES) {
      expect(isLabGame(id), id).toBe(true);
      const info = templateById(labTemplateId(id));
      expect(info?.mode, id).toBe("blueprint");
      expect(info!.binding.variants.find((v) => v.id === info!.id)?.own?.patch?.blPreset, id).toBe(id);
      expect(isLabGameReady(id), id).toBe(!HIDDEN.includes(id));
    }
    expect(labTemplateId("hatchery")).toBe("lab-game-blueprint");
    expect(labTemplateId("thinIce")).toBe("lab-game-blueprint-thin-ice");
    expect(isLabGame("noSuchGame")).toBe(false);
  });

  it("keeps the game on every press and platform: a ready game's own template, a hidden game's start look at its own Find length", () => {
    for (const platform of BOT_PLATFORMS) {
      for (const { id: game } of LAB_GAMES) {
        const playsOwn = readyTemplates("all").some((t) => t.id === labTemplateId(game) && templatePlayOf(t.id)?.platforms.includes(platform) && templatePlayOf(t.id)!.endings.includes(MAKE_CLIP_ENDING));
        const kind = makeClipKind("blueprint", platform, game);
        expect(kind, `${platform} ${game}`).toBe(playsOwn ? "template" : "start");
        expect(makeClipAsIs("blueprint", platform, game), `${platform} ${game}`).toBe(false);
        expect(makeClipTemplates("blueprint", platform, game).ids, `${platform} ${game}`).toEqual(playsOwn ? [labTemplateId(game)] : []);
        for (let turn = 0; turn < 3; turn++) {
          const pick = makeClipPick("blueprint", platform, turn, "salt", game)!;
          expect([pick.kind, pick.mode, gameOf(pick)], `${platform} ${game} ${turn}`).toEqual([kind, "blueprint", game]);
          if (pick.kind === "template") expect(pick.template, `${platform} ${game} ${turn}`).toBe(labTemplateId(game));
          else {
            expect(pick.settings, `${platform} ${game} ${turn}`).toEqual({ ...startSettings("blueprint"), blPreset: game });
            expect(pick.find, `${platform} ${game} ${turn}`).toEqual(makeClipFind(pick.settings, turn));
            // (the game's own row, round four M3.1: never the page's 30 nor another game's)
            expect(pick.find!.targetSec, `${platform} ${game}`).toBe(clipPacingFindSec(pick.settings));
            expect(pick.find!.targetSec, `${platform} ${game}`).not.toBe(DEFAULT_FIND_SEC);
          }
        }
      }
    }
    // the plan's four rows, on TikTok: Glass Hatchery keeps hatchery, a ready game itself, a hidden one (Last One In) and a new one
    // (Bar Jump, Wake the Sleepers) their start look with their own blPreset
    const tiktok = (game: string) => makeClipPick("blueprint", "tiktok", 0, "salt", game)!;
    expect([tiktok("hatchery").kind, gameOf(tiktok("hatchery"))]).toEqual(["template", "hatchery"]);
    expect([tiktok("thinIce").kind, gameOf(tiktok("thinIce"))]).toEqual(["template", "thinIce"]);
    for (const game of ["lastIn", "barJump", "sleepers"]) expect([tiktok(game).kind, gameOf(tiktok(game))], game).toEqual(["start", game]);
  });

  it("leaves every other press as it was: no game, a Blueprint of a link (no game) and an unknown game plan as Mode Lab did", () => {
    for (const platform of BOT_PLATFORMS) {
      for (const game of [undefined, null, "noSuchGame"]) {
        expect(makeClipTemplates("blueprint", platform, game), `${platform} ${game}`).toEqual(makeClipTemplates("blueprint", platform));
        expect(makeClipKind("blueprint", platform, game), `${platform} ${game}`).toBe(makeClipKind("blueprint", platform));
        for (let turn = 0; turn < 3; turn++) expect(makeClipPick("blueprint", platform, turn, "salt", game), `${platform} ${game} ${turn}`).toEqual(makeClipPick("blueprint", platform, turn, "salt"));
      }
      // a game named on another mode is no game of its own
      for (const mode of ["classic", "battle", "landClaim"] as const) expect(makeClipPick(mode, platform, 0, "salt", "lastIn"), `${platform} ${mode}`).toEqual(makeClipPick(mode, platform, 0, "salt"));
    }
  });
});
// --- end make-clip-lab ---
