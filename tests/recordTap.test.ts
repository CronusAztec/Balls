import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clipRunNoted, clipRunOf, clipRunSeenAnew, recordStartPlan, type ClipRun, type RecordTapState } from "@/lib/recordTap";

/*
 * --- record-tap --- (round four S4.1, owner decision D8) What a tap on Record Video does (lib/recordTap.ts): pressed in the
 * middle of a run it starts the run over on its own seed and records it from its first frame (Classic 4.1 s in used to give a
 * clip that began mid-flight); a hand-played run and a found run waiting at its start keep today's flow.
 */

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const tapOf = (sim: string) => sim.slice(sim.indexOf("const toggleRecording = useCallback("), sim.indexOf("// Stop the recording shortly after the run finishes.")); // --- clip-run ---
const at = (o: Partial<RecordTapState>): RecordTapState => ({ recording: false, started: true, elapsedMs: 4100, finished: false, foundWaits: false, handPlayed: false, wholeLoops: false, paused: false, ...o });

describe("a tap on Record Video", () => {
  it("stops a recording, whatever the run", () => {
    for (const o of [{}, { started: false }, { finished: true }, { wholeLoops: true }, { handPlayed: true }, { paused: true }]) expect(recordStartPlan(at({ ...o, recording: true }))).toEqual({ action: "stop", holdFirstFrame: false });
  });

  it("starts a run that has not started with the clip, held at its start only for whole loops", () => {
    expect(recordStartPlan(at({ started: false, elapsedMs: 0 }))).toEqual({ action: "start-then-record", holdFirstFrame: false });
    expect(recordStartPlan(at({ started: false, elapsedMs: 0, wholeLoops: true }))).toEqual({ action: "start-then-record", holdFirstFrame: true });
  });

  it("starts a run in the middle over on its seed, held at its first frame until the recorder has it", () => {
    expect(recordStartPlan(at({}))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ elapsedMs: 16.666 }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ elapsedMs: 600000 }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
  });

  it("starts a paused run in the middle over too (it plays again)", () => {
    expect(recordStartPlan(at({ paused: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ paused: true, elapsedMs: 0 }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
  });

  it("records a run still at its first step from there", () => {
    expect(recordStartPlan(at({ elapsedMs: 0 }))).toEqual({ action: "record-now", holdFirstFrame: false });
  });

  it("records a finished run again from its own seed, held at its first frame", () => {
    expect(recordStartPlan(at({ finished: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ finished: true, handPlayed: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ finished: true, paused: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
  });

  it("records a found run waiting at its start from there (it is at its first frame)", () => {
    expect(recordStartPlan(at({ foundWaits: true, paused: true, elapsedMs: 0 }))).toEqual({ action: "record-now", holdFirstFrame: false });
    expect(recordStartPlan(at({ foundWaits: true, paused: true, elapsedMs: 16.666 }))).toEqual({ action: "record-now", holdFirstFrame: false });
  });

  it("records a hand-played run (Beat Runner, Paddle) from where it is: the visitor's own play is the clip", () => {
    expect(recordStartPlan(at({ handPlayed: true }))).toEqual({ action: "record-now", holdFirstFrame: false });
    expect(recordStartPlan(at({ handPlayed: true, paused: true }))).toEqual({ action: "record-now", holdFirstFrame: false });
  });

  it("records whole loops from the run's start on its seam, as before (a found run and a hand-played one too)", () => {
    expect(recordStartPlan(at({ wholeLoops: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ wholeLoops: true, foundWaits: true, paused: true, elapsedMs: 0 }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ wholeLoops: true, handPlayed: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ wholeLoops: true, elapsedMs: 0 }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
  });

  it("records a split-screen race in the middle from where it is (a restart would replay its first arena only)", () => {
    expect(recordStartPlan(at({ race: true }))).toEqual({ action: "record-now", holdFirstFrame: false });
    expect(recordStartPlan(at({ race: true, paused: true }))).toEqual({ action: "record-now", holdFirstFrame: false });
    expect(recordStartPlan(at({ race: true, elapsedMs: 0 }))).toEqual({ action: "record-now", holdFirstFrame: false });
    // as before the review: a race not started starts with the clip, a finished one and a whole-loop clip start over
    expect(recordStartPlan(at({ race: true, started: false, elapsedMs: 0 }))).toEqual({ action: "start-then-record", holdFirstFrame: false });
    expect(recordStartPlan(at({ race: true, finished: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ race: true, wholeLoops: true }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
    expect(recordStartPlan(at({ race: true, recording: true }))).toEqual({ action: "stop", holdFirstFrame: false });
    // one arena is no race
    expect(recordStartPlan(at({ race: false }))).toEqual({ action: "restart-same-seed-then-record", holdFirstFrame: true });
  });

  it("never restarts without holding the first frame", () => {
    const flags = [false, true];
    for (const started of flags)
      for (const finished of flags)
        for (const foundWaits of flags)
          for (const handPlayed of flags)
            for (const wholeLoops of flags)
              for (const paused of flags)
                for (const elapsedMs of [0, 4100]) {
                  const plan = recordStartPlan({ recording: false, started, elapsedMs, finished, foundWaits, handPlayed, wholeLoops, paused });
                  if (plan.action === "restart-same-seed-then-record") expect(plan.holdFirstFrame).toBe(true);
                  if (plan.action === "restart-same-seed-then-record") expect(started).toBe(true);
                  if (!started) expect(plan.action).toBe("start-then-record");
                }
  });
});

describe("the studio's Record Video", () => {
  const sim = read("src/components/simulator/Simulator.tsx");
  const tap = sim.slice(sim.indexOf("const toggleRecording = useCallback("), sim.indexOf("// Stop the recording shortly after the run finishes."));

  it("follows the plan: a restart on the run's own seed, held until the recorder has the first frame", () => {
    expect(tap).toContain("const plan = recordStartPlan({ recording: isRecording, started: isStarted, elapsedMs: engineNow?.getElapsedMs() ?? 0, finished: runOver, foundWaits, handPlayed: jdmRhythmPlayedByHand(settings), wholeLoops, paused: isPaused, race: settings.arenaCount > 1 });");
    const steps = ["if (held) holdRun(true);", 'if (plan.action === "restart-same-seed-then-record") {', "restartRun(false, { sameSeed: true });", 'if (plan.action === "start-then-record") await start();', "if (held) await waitForDrawnFrame(", "await recorderRef.current.startRecording({", "recordedCanvas.dataset.recordStartMs = firstFrameMs;", "if (held) letGo();"];
    let i = 0;
    for (const step of steps) {
      const next = tap.indexOf(step, i);
      expect(next, step).toBeGreaterThanOrEqual(i);
      i = next + step.length;
    }
    // one restart only, and no start of a run that already plays
    expect(tap.match(/restartRun\(false/g)).toHaveLength(1);
    expect(tap).not.toContain("if (!isStarted) await start();");
    expect(tap).toMatch(/\[isRecording, isStarted, isPaused [^\]]*\]\);\s*$/);
  });

  it("lets the held run go with its beat grid and music bed started over, and only a hold of its own", () => {
    const letGo = tap.slice(tap.indexOf("const letGo = () => {"), tap.indexOf("};", tap.indexOf("const letGo = () => {")));
    expect(letGo).toContain("holdRun(false);");
    expect(letGo).toContain("audioRef.current?.resetBeatGrid();");
    expect(letGo).toContain("audioRef.current?.getMusicBed().restart();");
    // every release is the hold's own (a found run's hold is the finder's)
    expect(tap.match(/holdRun\(false\)/g)).toHaveLength(1);
    expect(tap.match(/if \(held\) letGo\(\);/g)).toHaveLength(3);
    // the whole-loop note stays, beside the note of every recording's first frame
    expect(tap).toContain("if (recordedCanvas && wholeLoops) recordedCanvas.dataset.loopRecordStartMs = firstFrameMs;");
  });

  it("keeps the music bed quiet while the recorder holds the restarted run (S4 review: a paused or finished run's restart)", () => {
    const bed = sim.slice(sim.indexOf("const bed = audioRef.current?.getMusicBed();"), sim.indexOf("}, [isStarted, isPaused, finished, musicTrack]);"));
    expect(bed).toContain("if (!isStarted || finished || recorderHoldsRef.current) bed.stop();");
    expect(bed).toContain("else bed.play();");
    expect(tap).toContain("recorderHoldsRef.current = on;");
  });
});

/*
 * --- clip-run --- (round four follow-ups) Which run a recorded clip shows (lib/recordTap.ts): the last run that played under
 * the recorder. A Find that lands during a recording puts its found run on the stage, waiting at 0.0; the result's Copy link,
 * the Publish offer and the export count named that run, which the clip never showed.
 */
describe("the run a recorded clip shows (clip-run)", () => {
  const run = (seed: number, patch: Partial<ClipRun> = {}): ClipRun => ({ mode: "classic", res: "500x500", secs: 30, seed, split: false, loopCaption: { mode: "classic", hookKey: "seconds", factKey: "", count: 30 }, linkKey: "mode=classic&res=500x500", game: null, ...patch });
  const played = run(801957240);
  const found = run(736230139);

  it("without a find the clip's run is the stage's at Stop, played or not (a plain recording, a changed setting, the R key)", () => {
    expect(clipRunOf(null, played, 4100)).toBe(played);
    expect(clipRunOf(null, played, 0)).toBe(played);
    const changed = run(801957240, { secs: 12, linkKey: "mode=classic&res=500x500&dur=12" });
    expect(clipRunOf(null, changed, 5200)).toBe(changed);
    const again = run(99);
    expect(clipRunOf(null, again, 1500)).toBe(again);
  });

  it("a find landing on a run that played notes that run, and Stop reads the note while the found run waits at 0.0", () => {
    const noted = clipRunNoted(null, played, 2600);
    expect(noted).toBe(played);
    expect(clipRunOf(noted, found, 0)).toBe(played);
    // the note keeps the clip's own look: a find that also set the Clip Length does not move the clip's link key
    const longer = run(736230139, { secs: 31, linkKey: "mode=classic&res=500x500&dur=31" });
    expect(clipRunOf(noted, longer, 0)).toEqual(played);
    expect(clipRunOf(noted, longer, 0).linkKey).toBe("mode=classic&res=500x500");
  });

  it("a found run that played under the recorder is the clip's run (Resume), and so is a run restarted after the find", () => {
    const noted = clipRunNoted(null, played, 2600);
    expect(clipRunOf(noted, found, 16.666)).toBe(found);
    expect(clipRunOf(noted, found, 7300)).toBe(found);
    const again = run(99);
    expect(clipRunOf(noted, again, 900)).toBe(again);
  });

  it("a second find over a found run that never played keeps the first note; over one that played it notes that one", () => {
    const first = clipRunNoted(null, played, 2600);
    const second = run(555);
    expect(clipRunNoted(first, found, 0)).toBe(played);
    expect(clipRunOf(clipRunNoted(first, found, 0), second, 0)).toBe(played);
    // the first found run was resumed and played: it is the run the clip showed last
    expect(clipRunNoted(first, found, 3000)).toBe(found);
    expect(clipRunOf(clipRunNoted(first, found, 3000), second, 0)).toBe(found);
  });

  it("a find landing on a stage that has not played notes nothing: the found run is the one the clip begins on", () => {
    expect(clipRunNoted(null, played, 0)).toBeNull();
    expect(clipRunOf(clipRunNoted(null, played, 0), found, 0)).toBe(found);
    // a clock that is no number (no engine) never counts as played
    expect(clipRunNoted(null, played, Number.NaN)).toBeNull();
    expect(clipRunOf(played, found, Number.NaN)).toBe(played);
  });

  it("is what the page does: the finder notes the run before it sets the found seed, Stop reads through the note, a new clip clears it", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain('import { clipRunNoted, clipRunOf, clipRunSeenAnew, recordStartPlan, type ClipRun } from "@/lib/recordTap";');
    expect(sim).toContain("const clipRunRef = useRef<ClipRun | null>(null);");
    // the reader takes everything from refs, so Stop and the finder read the stage as it is, whatever render made them
    const reader = sim.slice(sim.indexOf("const readClipRun = useCallback((): ClipRun => {"), sim.indexOf("}, []);", sim.indexOf("const readClipRun = useCallback((): ClipRun => {")));
    for (const field of ["const look = themeLookRef.current;", "mode: look.mode,", "res: look.recordingResolution,", "secs: look.recordingDuration,", "seed: engineRef.current?.getSeed() ?? null,", "split: look.arenaCount > 1,", "loopCaption: loopCaptionContext(look),", "linkKey: settingsToSearchParams(look).toString(),", "game: labGameOf(look),"]) expect(reader, field).toContain(field);
    expect(reader).not.toMatch(/\bsettings\./);
    // the finder: inside the found branch, the note stands before the found seed is set
    const finder = sim.slice(sim.indexOf("const runFinderWith = useCallback("), sim.indexOf("const runFinder = useCallback("));
    const foundAt = finder.indexOf("if (result.found) {");
    const note = "if (recorderRef.current?.isRecording()) clipRunRef.current = clipRunNoted(clipRunRef.current, readClipRun(), engine.getElapsedMs());";
    const noteAt = finder.indexOf(note);
    const seedAt = finder.indexOf("engine.setSeed(result.seed);");
    expect(foundAt).toBeGreaterThan(0);
    expect(noteAt).toBeGreaterThan(foundAt);
    expect(seedAt).toBeGreaterThan(noteAt);
    expect(finder.match(/engine\.setSeed\(result\.seed\);/g)).toHaveLength(1);
    // Stop: read through the note before the recorder is stopped, the note cleared, and every reader of the clip's run takes it
    const stop = sim.slice(sim.indexOf("const stopRecordingAndDownload = useCallback("), sim.indexOf("stopRecordingRef.current = stopRecordingAndDownload;"));
    const made = "const made = clipRunOf(clipRunRef.current, readClipRun(), engineRef.current?.getElapsedMs() ?? 0);";
    const steps = [made, "clipRunRef.current = null;", "const blob = await recorder.stopRecording();", 'trackClipExport({ kind: "record", mode: made.mode, res: made.res, secs: made.secs });', "mode: made.mode, seed: made.seed, loopCaption: made.loopCaption", 'type: "recording", blob: clip, seed: made.split ? null : made.seed, linkKey: made.linkKey }'];
    let i = 0;
    for (const step of steps) {
      const next = stop.indexOf(step, i);
      expect(next, step).toBeGreaterThanOrEqual(i);
      i = next + step.length;
    }
    expect(stop).not.toContain("themeLookRef.current");
    expect(stop).not.toContain("engineRef.current?.getSeed()");
    // a new clip starts with no run put aside, before the recorder's start is awaited
    expect(tapOf(sim).indexOf("clipRunRef.current = null;")).toBeGreaterThan(0);
    expect(tapOf(sim).indexOf("clipRunRef.current = null;")).toBeLessThan(tapOf(sim).indexOf("taps.starting = true;"));
    expect(sim.match(/clipRunRef\.current = /g)).toHaveLength(4); // (group 1 review, R4: and the frame loop's note, pinned below)
  });

  // (group 1 review, R4) The finder's note alone went stale. Reproduced in Accumulation: a find landed under the recorder
  // (note: run A), the found run B was resumed and played, was paused, the first-ball switch went on and off (run C on the
  // stage, unplayed), and Stop's Copy link carried A's seed. The page now also notes the run a frame shows playing.
  it("a frame under the recorder shows a run to note when the stage's run has played and its look or seed is new", () => {
    const look = { id: "look" };
    const other = { id: "look" }; // (the same settings in a new object: a changed setting gives the page a new one)
    expect(clipRunSeenAnew({ look: null, seed: null }, look, 5, 16.666)).toBe(true);
    expect(clipRunSeenAnew({ look, seed: 5 }, look, 5, 4100)).toBe(false); // (noted already: a frame of the same run and look)
    expect(clipRunSeenAnew({ look, seed: 5 }, look, 6, 4100)).toBe(true); // (another run)
    expect(clipRunSeenAnew({ look, seed: 5 }, other, 5, 4100)).toBe(true); // (another look)
    expect(clipRunSeenAnew({ look, seed: 5 }, look, null, 4100)).toBe(true);
    // a run waiting at its start is never noted, whatever it is; nor is one on a clock that is no number
    expect(clipRunSeenAnew({ look: null, seed: null }, look, 5, 0)).toBe(false);
    expect(clipRunSeenAnew({ look, seed: 5 }, other, 6, 0)).toBe(false);
    expect(clipRunSeenAnew({ look: null, seed: null }, look, 5, Number.NaN)).toBe(false);
  });

  /** The page's three writers of the note and Stop's read, as Simulator.tsx calls them (pinned in the test after this one). */
  function recorderOf() {
    let noted: ClipRun | null = null;
    let seen: { look: object | null; seed: number | null } = { look: null, seed: null };
    return {
      /** A frame drawn while the clip records: `stage` is the run on the stage, `look` the page's settings object, `ms` the run's clock. */
      frame(stage: ClipRun, look: object, ms: number) {
        if (!clipRunSeenAnew(seen, look, stage.seed, ms)) return;
        seen = { look, seed: stage.seed };
        noted = stage;
      },
      /** A find lands: the finder's note, taken before the found run is set up. */
      find(stage: ClipRun, ms: number) {
        noted = clipRunNoted(noted, stage, ms);
      },
      stop: (stage: ClipRun, ms: number) => clipRunOf(noted, stage, ms),
    };
  }

  it("the clip's run is the last one that played under the recorder, whatever set up the run that waits at Stop", () => {
    const look = {};
    const a = run(957564034);
    const b = run(109602830);
    const c = run(1361572950);
    // the reproduced case: A plays, a find lands, the found run B plays and is paused, a switch sets up C, Stop
    const stale = recorderOf();
    for (const ms of [16, 700, 1300]) stale.frame(a, look, ms);
    stale.find(a, 1300);
    stale.frame(b, look, 0); // (the found run waits: nothing noted)
    expect(stale.stop(b, 0)).toBe(a); // (Stop here is the case the follow-up fixed: the clip's own run)
    for (const ms of [16, 800, 1500]) stale.frame(b, look, ms);
    stale.frame(c, look, 0);
    expect(stale.stop(c, 0)).toBe(b);
    expect(stale.stop(c, 0)).not.toBe(a); // (the finder's old note)
    // the found run never played: the switch's run waits at Stop, and the clip's run is still the one it showed
    const unplayed = recorderOf();
    for (const ms of [16, 1300]) unplayed.frame(a, look, ms);
    unplayed.find(a, 1300);
    unplayed.frame(b, look, 0);
    unplayed.frame(c, look, 0);
    expect(unplayed.stop(c, 0)).toBe(a);
    // no find at all: A plays, is paused, the switch sets up C: the clip showed A (the page named C, a run it never showed)
    const plain = recorderOf();
    for (const ms of [16, 1300]) plain.frame(a, look, ms);
    plain.frame(c, look, 0);
    expect(plain.stop(c, 0)).toBe(a);
    // a run that plays at Stop is the clip's, as before: the stage is read then (a setting changed while it records, the R key)
    const playing = recorderOf();
    for (const ms of [16, 1300]) playing.frame(a, look, ms);
    const changedLook = {};
    const changed = run(957564034, { secs: 12, linkKey: "mode=classic&res=500x500&dur=12" });
    playing.frame(changed, changedLook, 1316);
    const atStop = run(957564034, { secs: 12, linkKey: "mode=classic&res=500x500&dur=12" });
    expect(playing.stop(atStop, 2000)).toBe(atStop);
    // ...and paused after the change, with a run set up after it: the changed look is the one the clip showed last
    playing.frame(c, changedLook, 0);
    expect(playing.stop(c, 0)).toBe(changed);
    // nothing played under the recorder (a clip stopped on a run that waits): the stage's run, as before
    const still = recorderOf();
    still.frame(a, look, 0);
    expect(still.stop(a, 0)).toBe(a);
  });

  it("is what the page does: the frame loop notes the run that plays under the recorder, and a new clip forgets the last one seen", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain("const clipSeenRef = useRef<{ look: SimulatorSettings | null; seed: number | null }>({ look: null, seed: null });");
    // the frame loop (the page's one loop, which runs on every frame): under the recorder only, from refs alone
    const loop = sim.slice(sim.indexOf("// Sound events + audio analyser + finished detection, polled once per frame."), sim.indexOf("// Elapsed time readout (written directly to the DOM to avoid re-renders)."));
    const steps = ["const engine = engineRef.current;", "if (engine && recorderRef.current?.isRecording()) {", "const seen = clipSeenRef.current;", "const look = themeLookRef.current;", "const seed = engine.getSeed();", "if (clipRunSeenAnew(seen, look, seed, engine.getElapsedMs())) {", "seen.look = look;", "seen.seed = seed;", "clipRunRef.current = readClipRun();", "raf = requestAnimationFrame(loop);"];
    let i = 0;
    for (const step of steps) {
      const next = loop.indexOf(step, i);
      expect(next, step).toBeGreaterThanOrEqual(i);
      i = next + step.length;
    }
    expect(sim.match(/clipRunSeenAnew\(/g)).toHaveLength(1);
    // the reader it notes with is declared before the loop's effect and never changes, so the loop is not set up again for it
    expect(sim.indexOf("const readClipRun = useCallback((): ClipRun => {")).toBeLessThan(sim.indexOf("// Sound events + audio analyser + finished detection, polled once per frame."));
    // a new clip: the note and the last run seen both go, before the recorder's start is awaited
    const tap = tapOf(sim);
    const cleared = tap.indexOf("clipSeenRef.current = { look: null, seed: null };");
    expect(cleared).toBeGreaterThan(tap.indexOf("clipRunRef.current = null;"));
    expect(cleared).toBeLessThan(tap.indexOf("taps.starting = true;"));
    expect(sim.match(/clipSeenRef\.current = /g)).toHaveLength(1);
  });
});
// --- end clip-run ---
