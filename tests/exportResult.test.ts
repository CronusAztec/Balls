import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { createTranslator } from "next-intl";
import { exportResultReducer, type ExportResultAction, type ExportResultState } from "@/components/simulator/studio/ExportResult";
import { fastExportDoneLine, type FastExportState } from "@/components/simulator/sections/FastExportSection";
import { EXPORT_BASE_NAME } from "@/lib/recording/recorder";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- export-result --- (round four S2.2) One result for every finished clip (studio/ExportResult.tsx): a fast export's
 * with its length and done line, a recording's without a length (the recorder does not know it), none for a batch's clips
 * (the batch keeps its own), gone once closed or once the next clip starts. Where it shows on each screen is the smoke
 * suite's export-result block. (S2 review) Gone too once a run begins, and once a run of another seed or other settings ends.
 */

type FastDone = Extract<FastExportState, { status: "done" }>;
const DONE: FastDone = { status: "done", durationSec: 10, wallMs: 3500, extension: "mp4", bytes: 1_234_567, digest: "abc123", loopCycles: 2, loopCycleSec: 4.5, loudnessGainDb: 1.06 };
const fastClip = (blob = new Blob([new Uint8Array(1_234_567)], { type: "video/mp4" })) => ({ type: "fast", batch: false, done: DONE, blob, seed: 21, linkKey: "mode=classic&s=900", watermarked: true }) as const satisfies ExportResultAction;

describe("the export result", () => {
  it("holds a fast export's file, length, size, done facts, seed and link", () => {
    const blob = new Blob([new Uint8Array(1_234_567)], { type: "video/mp4" });
    const result = exportResultReducer(null, fastClip(blob));
    expect(result).toEqual<ExportResultState>({ source: "fast", name: `${EXPORT_BASE_NAME}.mp4`, durationSec: 10, bytes: 1_234_567, extension: "mp4", detail: DONE, seed: 21, linkKey: "mode=classic&s=900", watermarked: true, blob });
  });

  it("holds a recording without a length, named as the recorder names its download", () => {
    const blob = new Blob([new Uint8Array(4096)], { type: "video/webm;codecs=vp9,opus" });
    const result = exportResultReducer(null, { type: "recording", blob, seed: 7, linkKey: "mode=maze" });
    expect(result).toEqual<ExportResultState>({ source: "recording", name: `${EXPORT_BASE_NAME}.webm`, durationSec: null, bytes: 4096, extension: "webm", detail: null, seed: 7, linkKey: "mode=maze", watermarked: null, blob });
    // VP9 in MP4 is no .mp4 to play: the recorder downloads it as .webm, and the result names it so
    const vp9InMp4 = exportResultReducer(null, { type: "recording", blob: new Blob(["x"], { type: "video/mp4;codecs=vp09.00.10.08,opus" }), seed: null, linkKey: "" });
    expect(vp9InMp4?.name).toBe(`${EXPORT_BASE_NAME}.webm`);
    const h264 = exportResultReducer(null, { type: "recording", blob: new Blob(["x"], { type: "video/mp4;codecs=avc1.42E01E,mp4a.40.2" }), seed: null, linkKey: "" });
    expect(h264?.name).toBe(`${EXPORT_BASE_NAME}.mp4`);
    expect(h264?.durationSec).toBeNull();
  });

  // (1.21.1) Record Video keeps the speed the run was played at: a clip at 8x says so, one at 1x says nothing of it
  it("keeps the speeds of a recording that was not made at 1x throughout, with a line for them in en, pl and es", () => {
    const made = (speeds?: number[]) => exportResultReducer(null, { type: "recording", blob: new Blob(["clip"], { type: "video/webm" }), seed: 3, linkKey: "k", speeds });
    expect(made([8])?.speeds).toEqual([8]);
    expect(made([1, 4])?.speeds).toEqual([1, 4]);
    for (const plain of [made([1]), made([]), made()]) expect(plain && "speeds" in plain).toBe(false);
    const said = [en, pl, es].map((messages, i) => createTranslator({ locale: ["en", "pl", "es"][i], messages: messages as never, namespace: "FastExport" as never })("recordedAt" as never, { speeds: "8x" } as never));
    expect(said).toEqual(["Recorded at 8x speed.", "Nagrane z prędkością 8x.", "Grabado a velocidad 8x."]);
  });

  // (1.21.1) only Export this run's clip takes a keyboard press's focus on to its result; the bar's own Fast export keeps its focus
  it("marks the clip Export this run made", () => {
    expect(exportResultReducer(null, { ...fastClip(), runEnd: true })?.runEnd).toBe(true);
    const bar = exportResultReducer(null, { ...fastClip(), runEnd: false });
    expect(bar && "runEnd" in bar).toBe(false);
  });

  // --- check-on-result --- one line on a clip that stops before its run's end, and none on any other
  it("marks a fast export that stopped before its run's end, and no other clip", () => {
    expect(exportResultReducer(null, { ...fastClip(), cut: true })?.cut).toBe(true);
    for (const other of [exportResultReducer(null, { ...fastClip(), cut: false }), exportResultReducer(null, fastClip()), exportResultReducer(null, { type: "recording", blob: new Blob(["clip"], { type: "video/webm" }), seed: 3, linkKey: "k" })]) expect(other && "cut" in other).toBe(false);
    expect(exportResultReducer(null, { ...fastClip(), cut: true, batch: true })).toBeNull();
    const result = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/studio/ExportResult.tsx"), "utf8");
    expect(result).toContain('new CustomEvent(OPEN_SETTING_EVENT, { detail: "clipCheck" })');
    expect(result.match(/\{note\}/g)?.length).toBe(2); // (the notes column and the row)
    const page = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    expect(page).toContain("cut: !batchJob && !!exported.engine && clipCutsRun(s, clipCheckPageOf(page), exported.engine)");
  });

  // --- recording-cut ---
  it("marks a recording its Clip Length ended before the run, and only from its own timer", () => {
    const recorded = (cut?: boolean) => exportResultReducer(null, { type: "recording", blob: new Blob(["clip"], { type: "video/webm" }), seed: 3, linkKey: "k", cut });
    expect(recorded(true)?.cut).toBe(true);
    for (const other of [recorded(false), recorded()]) expect(other && "cut" in other).toBe(false);
    const page = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    // the timer's last branch asks the engine, but for a whole-loop cut and a race; every other stop hands nothing over
    const end = page.slice(page.indexOf("const onClipEnd = () => {"), page.indexOf("recordTimerRef.current = setTimeout(onClipEnd, 1000 * settings.recordingDuration)"));
    expect(end).toContain("stopRecordingAndDownload(false, !cut && look.arenaCount < 2 && !!engine && clipCutsRun(look, clipCheckPageOf(engine), engine))");
    expect(page.match(/stopRecordingAndDownload\((?:true|false), /g)).toHaveLength(1);
    expect(page).toContain("const cutShort = cut && made.seed === readClipRun().seed;");
  });

  it("replaces the last result with the next clip's", () => {
    const fast = exportResultReducer(null, fastClip());
    const recording = exportResultReducer(fast, { type: "recording", blob: new Blob(["clip"], { type: "video/webm" }), seed: 3, linkKey: "k" });
    expect(recording?.source).toBe("recording");
    expect(exportResultReducer(recording, fastClip())?.source).toBe("fast");
  });

  it("ignores a batch's clip: no result for it, and the last one stays", () => {
    const batch = { ...fastClip(), batch: true } satisfies ExportResultAction;
    expect(exportResultReducer(null, batch)).toBeNull();
    const shown = exportResultReducer(null, { type: "recording", blob: new Blob(["clip"], { type: "video/webm" }), seed: 3, linkKey: "k" });
    expect(exportResultReducer(shown, batch)).toBe(shown);
  });

  it("goes when it is closed, and when the next clip starts", () => {
    const shown = exportResultReducer(null, fastClip());
    expect(shown).not.toBeNull();
    expect(exportResultReducer(shown, { type: "close" })).toBeNull();
    expect(exportResultReducer(shown, { type: "start" })).toBeNull();
    expect(exportResultReducer(null, { type: "close" })).toBeNull();
  });

  // --- export-result --- (S2 review) an old result hid the next run's end on a phone and lay over its canvas on a laptop
  it("goes when a run begins, and when a run of another seed or other settings ends; the clip of the run that ended stays", () => {
    const shown = exportResultReducer(null, fastClip());
    expect(exportResultReducer(shown, { type: "run" })).toBeNull();
    expect(exportResultReducer(null, { type: "run" })).toBeNull();
    // the run the clip was made of ends (an export mid-run, then the run plays on to its end): the result stays
    expect(exportResultReducer(shown, { type: "ended", seed: 21, linkKey: "mode=classic&s=900" })).toBe(shown);
    // another seed (a Restart mid-run), other settings, or a race's run (no seed) against a seeded clip: it goes
    expect(exportResultReducer(shown, { type: "ended", seed: 22, linkKey: "mode=classic&s=900" })).toBeNull();
    expect(exportResultReducer(shown, { type: "ended", seed: 21, linkKey: "mode=classic&s=800" })).toBeNull();
    expect(exportResultReducer(shown, { type: "ended", seed: null, linkKey: "mode=classic&s=900" })).toBeNull();
    expect(exportResultReducer(null, { type: "ended", seed: 21, linkKey: "mode=classic&s=900" })).toBeNull();
    // a race's recording (no seed) stays at the end of that race
    const race = exportResultReducer(null, { type: "recording", blob: new Blob(["clip"], { type: "video/webm" }), seed: null, linkKey: "mode=race&ar=2" });
    expect(exportResultReducer(race, { type: "ended", seed: null, linkKey: "mode=race&ar=2" })).toBe(race);
  });

  it("is wired to the run: a run that begins or ends tells the result, and the fast export's own pause and resume do not", () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    const block = page.slice(page.indexOf("const runWas = useRef({ started: false, finished: false });"), page.indexOf("}, [isStarted, finished]);"));
    expect(block.length).toBeGreaterThan(200);
    expect(block).toContain('if (isStarted && !finished && (!was.started || was.finished)) setExportResult((last) => exportResultReducer(last, { type: "run" }));');
    expect(block).toContain("else if (isStarted && finished && !was.finished) {");
    expect(block).toContain('setExportResult((last) => exportResultReducer(last, { type: "ended", seed, linkKey }));');
    expect(block).not.toMatch(/isPaused/);
  });

  it("says a fast export's done line as the card under the bar did, whole loops and the levelled sound included, in the three languages", () => {
    const line = (messages: unknown, locale: string) => fastExportDoneLine(createTranslator({ locale, messages: messages as never, namespace: "FastExport" as never }) as never, DONE);
    // the smoke suite reads these words (/Exported a .* s (MP4|WEBM) in/, "Cut to N whole loops of X s", "(+1.1 dB)")
    expect(line(en, "en")).toBe("Exported a 10.0 s MP4 in 3.5 s (2.9× real time). Cut to 2 whole loops of 4.50 s, so it loops seamlessly. Sound levelled towards −14 LUFS (+1.1 dB).");
    for (const [messages, locale] of [
      [pl, "pl"],
      [es, "es"],
    ] as const) {
      const said = line(messages, locale);
      expect(said).toContain("10.0");
      expect(said).toContain("MP4");
      expect(said).toContain("4.50");
      expect(said).toContain("+1.1");
    }
  });

  it("is said in the three languages: Download again, Close, and the page's own Copy link to this run and Publish", () => {
    for (const messages of [en, pl, es] as const) {
      const m = messages as unknown as { FastExport: Record<string, string>; Simulator: Record<string, string>; Controls: Record<string, string> };
      for (const key of ["resultSave", "resultClose"]) expect(m.FastExport[key]?.trim()).toBeTruthy();
      expect(m.Simulator.copyRunLink?.trim()).toBeTruthy();
      expect(m.Controls.publish?.trim()).toBeTruthy();
    }
    expect((en as unknown as { FastExport: Record<string, string> }).FastExport.resultSave).toBe("Download again");
  });

  it("is the only place a finished fast export is shown: no card under the bar, no scroll to it", () => {
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
    const section = read("src/components/simulator/sections/FastExportSection.tsx");
    const page = read("src/components/simulator/Simulator.tsx");
    // the line under the bar says nothing for a finished export (the result does), and the card's store reading is gone
    expect(section).toMatch(/if \(state\.status === "done"\) return null;/);
    expect(section).not.toMatch(/subscribePublishClips/);
    // the page never scrolls for a finished export, and the result renders once, at the stage's foot
    expect(page).not.toMatch(/fast-export-result/);
    expect(page.match(/<ExportResult /g)?.length).toBe(1);
    expect(page).toMatch(/<div className="stage-foot">/);
    // the dock yields its place on a phone while a result shows, and the studio's foot keeps the room for it
    const css = read("src/app/globals.css");
    expect(css).toMatch(/\.studio-stage-column:has\(\.export-result\) \.run-dock \{\s*display: none;/);
    // --- plate-redesign --- and to a running export, whose readout with Cancel is the row under it
    expect(css).toMatch(/\.studio-stage-column:has\(\[data-fast-export="running"\]\) \.run-dock \{\s*display: none;/);
    // --- plate-redesign --- (the phone layout) the room is the bar's second row, as tall as the dock in every state: the
    // page's foot is the rail's alone
    expect(css).toMatch(/\.studio-main:has\(\.studio:not\(\.studio-sheet-open\) \.export-result\) \{\s*padding-bottom: var\(--studio-rail-h\);/);
    expect(css).toMatch(/\.studio-transport > :is\(\.studio-footline, \.stage-speeds\) \{[^}]*height: 52px;/);
    expect(css).toMatch(/\.studio \.export-result \{\s*height: var\(--run-dock-h\);/);
    // (S2 review) the stage's foot is never the browser's scroll anchor (a page scrolled down jumped as the result or the chip
    // came), a narrow card is one row, and on a phone held sideways the sticky bar sits on the result's row, not under it
    const foot = css.slice(css.indexOf("  .stage-foot {"), css.indexOf("}", css.indexOf("  .stage-foot {")));
    expect(foot).toContain("overflow-anchor: none;");
    expect(css).toMatch(/@container export-result \(width < 34rem\) \{\s*\.export-result-text \{\s*display: block;/);
    // --- plate-redesign --- (the phone layout) a phone held sideways has no sticky bar any more: the bar is a column beside
    // the frame, and the result is the card over the frame's foot there, no wider than the frame
    const sideways = css.slice(css.indexOf("  /* --- plate-redesign --- the sideways layout */"), css.indexOf("  /* --- studio-fit --- (the labelled rail on a touch screen"));
    expect(sideways).toMatch(/\.studio-transport \{\s*grid-area: 1 \/ 2 \/ 3 \/ 3;\s*display: grid;\s*grid-template-columns: 44px 44px;/);
    expect(sideways).not.toMatch(/\.studio-transport \{[^}]*position: (sticky|fixed)/);
    expect(sideways).not.toMatch(/\.export-result/);
  });
});
