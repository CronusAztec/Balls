import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { defaultSettings, settingsFromSearchParams, type SimulatorSettings } from "@/lib/settings";
import { clipStartSettings } from "@/lib/clipPacing";
import { GALLERY } from "@/content/gallery";
import { defaultCaption } from "@/lib/captions";
import { FIRST_IMPACT_SEC } from "@/lib/bot/playbook";
import { DEFAULT_BOT_WORLD, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { simulateFacts } from "@/lib/bot/planner";
import { runFactsSync } from "@/lib/insights/score";
import { onBeatConfigOfSettings } from "@/lib/simulation/videoBeatsSettings";
import { pageFinderRequest } from "@/lib/simulation/pageFinderRequest";
import { createEngineForSettings, simulateSeed, stepPlaybackMs } from "@/lib/simulation/finder";
import { clipCheckFixSec, clipCheckLook, clipCheckOf, clipCheckRequest, clipCheckRun, clipCutsRun, clipLengthMovesRun, wordsOnClip, type ClipCheckFacts, type ClipCheckLine, type ClipCheckPage } from "@/lib/insights/clipCheck";
import { startSettings } from "@/lib/studioLooks";
import { clipQuestionOf, drawsClipQuestion } from "@/lib/clipQuestion";
import { clipHookPatch } from "@/lib/loop/loopSettings";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- clip-check --- (round five S4.1) Clip check: the lines are the run's measured facts under the site's own thresholds (the
 * planner's one-second first hit), the run is the page's own request played to its own end, and a fix is offered only where it
 * holds the run it names.
 */

const startLook = (mode: ModeId): SimulatorSettings => ({ ...defaultSettings(mode), ...clipStartSettings(mode) });
/** The page's inputs in the bot's world (the page passes its own engine's config, song, melody and On beat). */
const pageOf = (s: SimulatorSettings): ClipCheckPage => ({ physicsConfig: physicsConfigOfSettings(s, DEFAULT_BOT_WORLD), rhythmBeat: null, melody: [], onBeat: onBeatConfigOfSettings(s), paintPicture: false });
const facts = (firstImpactSec: number | null, endSec: number | null, horizonSec = 45): ClipCheckFacts => ({ firstImpactSec, endSec, horizonSec });
const line = (lines: ClipCheckLine[], id: ClipCheckLine["id"]) => lines.find((l) => l.id === id)!;
const base = { clipSec: 15, loop: false, endless: false, wordsOn: false };

/** The check as the page runs it, in one go: the facts, the look and the three lines. */
function check(s: SimulatorSettings, seed: number) {
  const page = pageOf(s);
  const request = clipCheckRequest(s, page);
  const run = simulateFacts(request, seed, { strategy: "finish" }, request.maxSimTimeSec);
  const measured = facts(run.firstImpactSec >= 0 ? run.firstImpactSec : null, run.finishSec >= 0 ? run.finishSec : null, request.maxSimTimeSec);
  const look = clipCheckLook(request, seed);
  const lengthMovesRun = measured.endSec !== null && clipLengthMovesRun(s, page, clipCheckFixSec(measured.endSec));
  return { request, facts: measured, look, lines: clipCheckOf({ facts: measured, clipSec: s.recordingDuration, ...look, wordsOn: wordsOnClip(s), lengthMovesRun }) };
}

describe("clip-check: the three lines", () => {
  it("first hit: the planner's one-second mark, a note past it, and none inside the clip", () => {
    expect(FIRST_IMPACT_SEC).toBe(1);
    expect(line(clipCheckOf({ ...base, facts: facts(0.4, 12) }), "firstHit")).toEqual({ id: "firstHit", state: "ok", words: "firstHit.ok", sec: 0.4 });
    expect(line(clipCheckOf({ ...base, facts: facts(1.0, 12) }), "firstHit")).toMatchObject({ state: "ok", words: "firstHit.ok", sec: 1 });
    expect(line(clipCheckOf({ ...base, facts: facts(2.3, 12) }), "firstHit")).toEqual({ id: "firstHit", state: "note", words: "firstHit.late", sec: 2.3 });
    expect(line(clipCheckOf({ ...base, facts: facts(null, 12) }), "firstHit")).toEqual({ id: "firstHit", state: "note", words: "firstHit.none" });
    expect(line(clipCheckOf({ ...base, facts: facts(16, 20) }), "firstHit")).toEqual({ id: "firstHit", state: "note", words: "firstHit.none" });
  });

  it("ending: inside the clip, outside it with the one fix, a loop, and no end", () => {
    expect(line(clipCheckOf({ ...base, facts: facts(0.4, 12) }), "ending")).toEqual({ id: "ending", state: "ok", words: "ending.ok", sec: 12 });
    expect(line(clipCheckOf({ ...base, facts: facts(0.4, 15) }), "ending")).toMatchObject({ words: "ending.ok", sec: 15 });
    expect(line(clipCheckOf({ ...base, facts: facts(0.4, 36.4) }), "ending")).toEqual({ id: "ending", state: "note", words: "ending.outside", sec: 36.4, clip: 15, fix: { recordingDuration: 38 } });
    // the fix holds the end: checked again at that length, the run ends inside the clip
    expect(line(clipCheckOf({ ...base, clipSec: 38, facts: facts(0.4, 36.4) }), "ending")).toMatchObject({ state: "ok", words: "ending.ok", sec: 36.4 });
    expect(clipCheckFixSec(36.4)).toBe(38);
    expect(clipCheckFixSec(37)).toBe(38);
    expect(clipCheckFixSec(36.96)).toBe(38); // (36.96 reads 37.0, as the run-end card writes it)
    // a clip whose length is part of the run (Capture the Flag's time limit) gets the facts and no fix
    expect(line(clipCheckOf({ ...base, lengthMovesRun: true, facts: facts(0.4, 36.4) }), "ending")).toEqual({ id: "ending", state: "note", words: "ending.outside", sec: 36.4, clip: 15 });
    // a loop says so, and never offers a length, whatever its run did
    for (const end of [null, 12, 36.4]) expect(line(clipCheckOf({ ...base, loop: true, facts: facts(0.4, end) }), "ending")).toEqual({ id: "ending", state: "ok", words: "ending.loop" });
    // no end within the run followed: the horizon, no fix
    expect(line(clipCheckOf({ ...base, endless: true, facts: facts(0.4, null, 45) }), "ending")).toEqual({ id: "ending", state: "ok", words: "ending.none", sec: 45 });
    expect(line(clipCheckOf({ ...base, facts: facts(0.4, null, 45) }), "ending")).toEqual({ id: "ending", state: "note", words: "ending.none", sec: 45 });
  });

  it("words: Top Text, a caption at 0 s and a mode's own display count; none is a note", () => {
    const classic = defaultSettings("classic");
    expect(wordsOnClip(classic)).toBe(false);
    expect(wordsOnClip({ ...classic, topText: "Will it escape?" })).toBe(true);
    expect(wordsOnClip({ ...classic, topText: "   " })).toBe(false);
    expect(wordsOnClip({ ...classic, bottomText: "Ring 8" })).toBe(true);
    expect(wordsOnClip({ ...classic, captions: [{ ...defaultCaption("text"), text: "Ring 8", start: 0 }] })).toBe(true);
    expect(wordsOnClip({ ...classic, captions: [{ ...defaultCaption("text"), text: "Ring 8", start: 3 }] })).toBe(false);
    expect(wordsOnClip({ ...classic, captions: [{ ...defaultCaption("countdown"), text: "", start: 0 }] })).toBe(true);
    expect(wordsOnClip(startLook("battle"))).toBe(true); // the squares' own band
    expect(wordsOnClip(startLook("powerLayers"))).toBe(true); // the layers left
    expect(line(clipCheckOf({ ...base, wordsOn: true, facts: facts(0.4, 12) }), "words")).toEqual({ id: "words", state: "ok", words: "words.on" });
    expect(line(clipCheckOf({ ...base, wordsOn: false, facts: facts(0.4, 12) }), "words")).toEqual({ id: "words", state: "note", words: "words.off" });
  });

  // --- clip-question --- the line said "no words" while the start look's question stood on the picture
  it("words: the question of the house look counts, off or in another look it does not", () => {
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      expect(drawsClipQuestion(start), mode).toBe(true);
      expect(wordsOnClip(start), mode).toBe(true);
      expect(clipQuestionOf(start, " Will  it? "), mode).toBe("Will it?");
      expect(clipQuestionOf({ ...start, loopHudTitle: "My own" }, "Will it?"), mode).toBe("My own");
      const off = { ...start, ...clipHookPatch(false) };
      expect(drawsClipQuestion(off), mode).toBe(false);
      expect(clipQuestionOf({ ...off, loopHudTitle: "My own" }, "Will it?"), mode).toBeNull();
      expect(drawsClipQuestion({ ...start, themeId: "neon" }), mode).toBe(false); // (another look never draws it)
    }
    // the modes whose question is their only words
    for (const mode of ["classic", "accumulation", "multiply", "lines", "paint", "target", "portal", "shatter", "colorMatch", "grow", "drop", "box", "pendulum", "polyrhythm", "collide", "doublePendulum", "illusion", "runner", "vortex", "beatDrop"] as const) {
      expect(wordsOnClip({ ...startSettings(mode), ...clipHookPatch(false) }), mode).toBe(false);
      expect(wordsOnClip({ ...startSettings(mode), themeId: "" }), mode).toBe(false);
    }
    // a pyramid of one colour has no question until a title is typed
    const pyramid = { ...startSettings("landClaim"), lcLayout: "pyramid" as const, lcTeams: 1 };
    expect(drawsClipQuestion(pyramid)).toBe(false);
    expect(drawsClipQuestion({ ...pyramid, loopHudTitle: "Brick by brick" })).toBe(true);
    expect(drawsClipQuestion({ ...pyramid, lcTeams: 2 })).toBe(true);
  });

  it("every line names a message in en, pl and es, with the same arguments", () => {
    const keys = ["run", "stop", "checking", "stale", "firstHit.ok", "firstHit.late", "firstHit.none", "ending.ok", "ending.outside", "ending.loop", "ending.none", "words.on", "words.off", "fix.length", "pinned", "footer", "cut", "checkEnding"];
    const at = (messages: unknown, key: string) => key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], (messages as Record<string, unknown>).ClipCheck);
    const args = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of keys) {
      const own = at(en, key);
      expect(typeof own, `en ClipCheck.${key}`).toBe("string");
      for (const other of [pl, es]) expect(args(at(other, key) as string), key).toEqual(args(own as string));
    }
    expect(args(at(en, "ending.outside") as string)).toEqual(["clip", "sec"]);
    expect(args(at(en, "fix.length") as string)).toEqual(["sec"]);
    for (const messages of [en, pl, es]) {
      expect(typeof (messages as { Controls: Record<string, unknown> }).Controls.clipCheck).toBe("string");
      expect(typeof (messages as { Controls: Record<string, unknown> }).Controls.clipCheckTip).toBe("string");
    }
  });
});

// --- clip-check --- (closing fix) the fix sets Clip Length, which the page locks while it records: it is off whenever no check can start
describe("clip-check: the fix button", () => {
  it("is disabled while a recording, a search or an export is on, as Check is", () => {
    const panel = readFileSync(join(process.cwd(), "src/components/simulator/studio/ClipCheck.tsx"), "utf8");
    expect(panel).toMatch(/disabled=\{room \|\| stale \|\| running \|\| check\.disabled\}/);
    expect(panel).toMatch(/disabled=\{!running && check\.disabled\}/);
    const sim = readFileSync(join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    expect(sim).toMatch(/\{ run: checkClip, stamp: [^\n]*disabled: isRecording \|\| isSearching \|\| fastRunning \|\| batchRender\.running/);
  });
});

describe("clip-check: the run is the page's own, played to its own end", () => {
  it("the request is the page's Find request at the Clip Length, with the stage's Capture the Flag time limit", () => {
    const s = { ...startLook("classic"), recordingDuration: 15 };
    const page = pageOf(s);
    const request = clipCheckRequest(s, page);
    const find = pageFinderRequest(s, { ...page, targetSec: 15, toleranceSec: 0, maxSeeds: 1, depthBudgetMs: 0, panelTargetSec: 15, panelToleranceSec: 0 });
    expect(request.physicsConfig).toBe(page.physicsConfig);
    expect(request.maxSimTimeSec).toBe(find.maxSimTimeSec);
    expect(request.maxSimTimeSec).toBe(45);
    const ctf = startLook("ctf");
    expect(clipCheckRequest(ctf, pageOf(ctf)).modeSettings.ctf?.clipSeconds).toBe(ctf.recordingDuration);
    // a longer clip plays another Capture the Flag game (its time limit), never another Classic run
    expect(clipLengthMovesRun(ctf, pageOf(ctf), ctf.recordingDuration + 8)).toBe(true);
    expect(clipLengthMovesRun(s, page, 38)).toBe(false);
  });

  it("(S4 review) Bouncing Orbs ends where the stage ends it, at its clip at the latest, with no fix", () => {
    for (const s of [startLook("orbGrid"), settingsFromSearchParams(new URLSearchParams(GALLERY.find((g) => g.id === "aurora-orbs")!.query))]) {
      const page = pageOf(s);
      // the stage's own Bouncing Orbs settings (its end at the clip), not Find's (its orbs followed until they rest)
      expect(clipCheckRequest(s, page).modeSettings.orbGrid?.maxSec).toBe(s.recordingDuration);
      expect(clipLengthMovesRun(s, page, s.recordingDuration + 8)).toBe(true);
      const { facts: f, lines } = check(s, 1);
      expect(f.endSec).not.toBeNull();
      expect(f.endSec!).toBeLessThanOrEqual(s.recordingDuration + 1e-6);
      expect(line(lines, "ending")).toMatchObject({ words: "ending.ok" });
      expect(line(lines, "ending").fix).toBeUndefined();
    }
  });

  it("each start look and every gallery look answers three lines, and a fix only where the run ends past the clip", { timeout: 300_000 }, () => {
    const looks: [string, SimulatorSettings, number][] = MODE_IDS.map((mode) => [`start:${mode}`, startLook(mode), 1]);
    for (const g of GALLERY) {
      const params = new URLSearchParams(g.query);
      looks.push([`gallery:${g.id}`, settingsFromSearchParams(params), Number(params.get("seed") ?? 1)]);
    }
    expect(looks.length).toBeGreaterThan(MODE_IDS.length);
    for (const [name, s, seed] of looks) {
      const { facts: f, look, lines } = check(s, seed);
      expect(lines.map((l) => l.id), name).toEqual(["firstHit", "ending", "words"]);
      const ending = line(lines, "ending");
      if (look.loop) expect(ending.words, name).toBe("ending.loop");
      if (look.loop || look.endless || f.endSec === null) expect(ending.fix, name).toBeUndefined();
      if (ending.words === "ending.ok") expect(ending.sec!, name).toBeLessThanOrEqual(s.recordingDuration);
      if (ending.fix) {
        expect(ending.words, name).toBe("ending.outside");
        expect(ending.fix.recordingDuration, name).toBeGreaterThanOrEqual(f.endSec! + 1);
        expect(ending.fix.recordingDuration, name).toBeLessThan(f.endSec! + 2.1);
      }
    }
  });

  it("Multiply, Lines and Grow without an ending say so, with no ending fix", () => {
    for (const mode of ["multiply", "lines", "grow"] as const) {
      const s = defaultSettings(mode);
      const { look, lines } = check(s, 1);
      expect(look.endless, mode).toBe(true);
      expect(line(lines, "ending"), mode).toMatchObject({ words: "ending.none" });
      expect(line(lines, "ending").fix, mode).toBeUndefined();
    }
  });

  it("Multiply, Grow and Power Layers report the run's own end, not a recipe's payoff second", () => {
    for (const mode of ["multiply", "grow", "powerLayers"] as const) {
      const s = startLook(mode);
      const { request, facts: f } = check(s, 1);
      expect(f.endSec, mode).not.toBeNull();
      // the finder's own length of the run (what Find and the run-end card read), to the step
      expect(Math.abs(f.endSec! - simulateSeed(1, request, request.maxSimTimeSec * 1000) / 1000), mode).toBeLessThan(1 / 60 + 1e-6);
      // the planner's payoff for the mode's recipe is another moment (Multiply's fill, the planned break); Grow's start look ends
      // at its fill, so there the two meet within a few steps
      const payoff = runFactsSync(s, 1, DEFAULT_BOT_WORLD).payoffSec;
      if (mode === "grow") expect(Math.abs(payoff! - f.endSec!), mode).toBeLessThan(0.1);
      else expect(payoff === null || Math.abs(payoff - f.endSec!) > 0.5, `${mode}: payoff ${payoff} end ${f.endSec}`).toBe(true);
    }
  });

  it("the sliced run gives the same facts as the run in one go, and Stop gives nothing", async () => {
    const s = { ...startLook("classic"), recordingDuration: 15 };
    const request = clipCheckRequest(s, pageOf(s));
    const whole = simulateFacts(request, 21, { strategy: "finish" }, request.maxSimTimeSec);
    let t = 0;
    let pauses = 0;
    const shares: number[] = [];
    const sliced = await clipCheckRun(request, 21, { now: () => (t += 20), pause: async () => void pauses++, onProgress: (p) => shares.push(p) });
    expect(sliced).toEqual({ firstImpactSec: whole.firstImpactSec >= 0 ? whole.firstImpactSec : null, endSec: whole.finishSec >= 0 ? whole.finishSec : null, horizonSec: 45 });
    expect(pauses).toBeGreaterThan(5);
    expect(shares.every((p, i) => p > 0 && p <= 1 && (i === 0 || p >= shares[i - 1]))).toBe(true);
    const stop = { aborted: false };
    const stopped = await clipCheckRun(request, 21, { signal: stop, now: () => (t += 20), pause: async () => void (stop.aborted = true) });
    expect(stopped).toBeNull();
  });
});

// --- check-on-result --- a fast export says when it stopped before its run's end, read off its own engine
describe("clip-check: the finished clip", () => {
  /** The export's engine after the last frame of a clip of `sec` seconds. */
  const exportedAfter = (s: SimulatorSettings, seed: number, sec: number) => {
    const request = clipCheckRequest(s, pageOf(s));
    const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
    for (let ms = 0; ms < sec * 1000 - 1e-6 && !engine.isSimulationFinished(); ms += stepPlaybackMs(engine, 1000 / 60)) engine.update(1000 / 60, 0);
    return engine;
  };
  const cuts = (s: SimulatorSettings, seed = 1) => clipCutsRun(s, pageOf(s), exportedAfter(s, seed, s.recordingDuration));

  it("a run whose end is past the clip is cut, one that ends inside it is not", () => {
    const s = startSettings("classic");
    const end = check(s, 1).facts.endSec!;
    expect(end).toBeGreaterThan(5);
    expect(cuts({ ...s, recordingDuration: Math.floor(end) - 1 })).toBe(true);
    expect(cuts({ ...s, recordingDuration: Math.ceil(end) + 1 })).toBe(false);
  });

  it("says nothing of a loop, a run with no end, or one that ends with its clip", () => {
    for (const mode of ["colourSort", "starChords", "waveTank", "beatMachine"] as const) expect(cuts({ ...startSettings(mode), recordingDuration: 4 }), mode).toBe(false);
    for (const mode of ["multiply", "lines", "grow", "collide"] as const) expect(cuts({ ...defaultSettings(mode), recordingDuration: 4 }), mode).toBe(false);
    expect(cuts({ ...startSettings("classic"), recordingDuration: 4, neverEscape: true })).toBe(false);
    const still = { isSimulationFinished: () => false, getLoopSeams: () => null };
    for (const mode of ["orbGrid", "ctf"] as const) expect(clipCutsRun(startSettings(mode), pageOf(startSettings(mode)), still), mode).toBe(false);
    expect(clipCutsRun(startSettings("classic"), pageOf(startSettings("classic")), still)).toBe(true);
  });
});
