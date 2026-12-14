import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { recordStartPlan, type RecordTapState } from "@/lib/recordTap";

/*
 * --- record-tap --- (round four S4.1, owner decision D8) What a tap on Record Video does (lib/recordTap.ts): pressed in the
 * middle of a run it starts the run over on its own seed and records it from its first frame (Classic 4.1 s in used to give a
 * clip that began mid-flight); a hand-played run and a found run waiting at its start keep today's flow.
 */

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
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
