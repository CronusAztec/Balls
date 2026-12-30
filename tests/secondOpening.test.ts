import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { defaultCaption } from "@/lib/captions";
import { clipQuestionOf, openingTitle, otherOpeningOf, type OpeningLines } from "@/lib/clipQuestion";
import { houseHookWords, loopHudHouseWords, withOpeningLine, type LoopHudSpec } from "@/lib/loop/hud";
import { clipHookPatch, resolveLoopFields } from "@/lib/loop/loopSettings";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { openedWith, type ClipWords } from "@/lib/publish/copy";
import { EXPORT_BASE_NAME } from "@/lib/recording/recorder";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { startSettings } from "@/lib/studioLooks";
import { OPENING_BASE_NAME, exportResultReducer, type ExportResultAction } from "@/components/simulator/studio/ExportResult";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";

/*
 * --- second-opening --- Same run, other opening (studio/ExportResult.tsx) and Another line (sections/LoopSection.tsx): which line a
 * clip can open with instead (lib/clipQuestion.ts), what the second export changes (its one line) and what it leaves alone (the
 * seed, the length, the page's settings). The lines themselves are tested in tests/clipHooks.test.ts.
 */

const LOCALES = { en, pl, es } as const;
const linesOf = (mode: ModeId, messages: typeof en | typeof pl | typeof es = en): OpeningLines => ({ first: messages.ClipHooks[mode], alt: messages.ClipHooksAlt[mode] });
const start = (mode: ModeId, patch: Partial<SimulatorSettings> = {}): SimulatorSettings => ({ ...startSettings(mode), ...patch });
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

describe("the other line a clip can open with", () => {
  it("is the mode's second line in every start look, in three languages, but for a Mode Lab game, whose question is its own", () => {
    for (const messages of Object.values(LOCALES)) {
      for (const mode of MODE_IDS) {
        const lines = linesOf(mode, messages);
        expect(otherOpeningOf(start(mode), lines), mode).toBe(mode === "blueprint" ? null : lines.alt);
      }
    }
  });

  it("is the mode's own question once the clip opens with the second line, and either way the field keeps the line whole", () => {
    for (const mode of MODE_IDS.filter((m) => m !== "blueprint")) {
      const lines = linesOf(mode);
      const second = start(mode, { loopHudTitle: openingTitle(start(mode), lines, lines.alt) });
      expect(second.loopHudTitle, mode).toBe(lines.alt);
      expect(resolveLoopFields(second).loopHudTitle, mode).toBe(lines.alt);
      expect(clipQuestionOf(second, lines.first), mode).toBe(lines.alt);
      expect(otherOpeningOf(second, lines), mode).toBe(lines.first);
      expect(openingTitle(second, lines, lines.first), mode).toBe(""); // (the field is empty again: the mode says its own question)
    }
  });

  it("takes the place of a question the visitor typed, or of a planned clip's hook", () => {
    const lines = linesOf("classic");
    expect(otherOpeningOf(start("classic", { loopHudTitle: "Is it over?" }), lines)).toBe(lines.alt);
    const planned = start("classic", { captions: [{ ...defaultCaption("text"), start: 0, head: true as const, text: "Nobody gets out" }] });
    expect(clipQuestionOf(planned, lines.first)).toBe("Nobody gets out");
    expect(otherOpeningOf(planned, lines)).toBe(lines.alt);
    expect(openingTitle(planned, lines, lines.first)).toBe(lines.first); // (an empty field would show the plan's hook)
  });

  it("is not there where the clip draws no question", () => {
    const lines = linesOf("classic");
    expect(otherOpeningOf(start("classic", clipHookPatch(false)), lines)).toBeNull();
    expect(otherOpeningOf(start("classic", { themeId: "neon" }), lines)).toBeNull();
    expect(otherOpeningOf(defaultSettings("classic"), lines)).toBeNull();
    for (const ilType of ["rings", "nested", "whitespace"] as const) expect(otherOpeningOf(start("illusion", { ilType }), linesOf("illusion")), ilType).toBeNull();
  });

  it("is not a line the settings make untrue", () => {
    const untrue: [ModeId, Partial<SimulatorSettings>][] = [
      ["drop", { dropSizeVariation: 0 }],
      ["powerLayers", { plSequence: "random" }],
      ["doublePendulum", { dpCount: 1, dpFan: false }],
      ["hoops", { hpReturn: true }],
      ["stringBattle", { sbLife: "lives" }],
      ["landClaim", { lcRule: "steal" }],
      ["paddle", { pdMisses: 0 }],
      ["glass", { glassStages: 1 }],
      ["brickRebuild", { brEvery: 0 }],
      ["box", { boxCountdown: 0 }],
      ["box", { boxShapeCount: 1 }],
      ["beatMachine", { bmSource: "original" }],
      ["collide", { cpSizeSpread: 0 }],
      ["territory", { tyPowers: "none,none,none,none" }],
      ["territory", { tyTeams: 2, tyPowers: "vortex,painter,bomber,ghost" }], // (the third team does not play)
    ];
    for (const [mode, patch] of untrue) {
      const lines = linesOf(mode);
      expect(otherOpeningOf(start(mode, patch), lines), JSON.stringify(patch)).toBeNull(); // (the clip says the mode's own question already)
      expect(otherOpeningOf(start(mode, { ...patch, loopHudTitle: "Look" }), lines), JSON.stringify(patch)).toBe(lines.first);
    }
  });
});

describe("the second clip", () => {
  const done = { status: "done", durationSec: 9, wallMs: 3000, extension: "mp4", bytes: 10, digest: "d" } as const;
  const blob = new Blob(["clip"], { type: "video/mp4" });
  const fast = { type: "fast", batch: false, done, blob, seed: 21, linkKey: "k", watermarked: true, run: { clipSec: 12 } } as const satisfies ExportResultAction;

  it("has a file name of its own, and its result keeps the line and the run", () => {
    const first = exportResultReducer(null, fast);
    expect(first).toMatchObject({ name: `${EXPORT_BASE_NAME}.mp4`, run: { clipSec: 12 } });
    expect(first && "opening" in first).toBe(false);
    const second = exportResultReducer(null, { ...fast, opening: "Every ring has only one gap" });
    expect(second).toMatchObject({ name: `${OPENING_BASE_NAME}.mp4`, seed: 21, opening: "Every ring has only one gap" });
    expect(OPENING_BASE_NAME).not.toBe(EXPORT_BASE_NAME);
    const recording = exportResultReducer(null, { type: "recording", blob, seed: 21, linkKey: "k" });
    expect(recording && "run" in recording).toBe(false); // (a recording cannot be made again)
  });

  it("draws the line as a typed title, with everything else of the words as it was", () => {
    const spec: LoopHudSpec = { title: "Classic", subtitle: "rings", counter: "{count}", light: false, house: { hook: "Will it get out?", sub: "small line", title: "" } };
    const other = withOpeningLine(spec, "Every ring has only one gap");
    expect(loopHudHouseWords(other, { title: other.title, subtitle: other.subtitle })).toEqual({ hook: "Every ring has only one gap", sub: "small line", alpha: 1 });
    expect({ ...other, title: spec.title, house: spec.house, customTitle: undefined }).toEqual({ ...spec, customTitle: undefined });
    expect(houseHookWords({ hook: "Will it get out?", sub: "", title: "Every ring has only one gap" }).hook).toBe("Every ring has only one gap");
  });

  it("gives Publish the line as its hook, and leaves the rest of a plan's words", () => {
    const words = { hook: "Who wins?", post: { question: "Your pick?", keywords: "ball race", hashtags: [] } } as unknown as ClipWords;
    expect(openedWith(words, "First across the line wins")).toEqual({ ...words, hook: "First across the line wins" });
    expect(openedWith(words, undefined)).toBe(words);
    expect(openedWith(null, "First across the line wins")).toBeNull();
  });

  it("is rendered on the first clip's seed, length and race, and the page's settings are never written", () => {
    const page = read("src/components/simulator/Simulator.tsx");
    const code = page.slice(page.indexOf("const startFastExport = useCallback("), page.indexOf("const cancelFastExport = useCallback("));
    expect(code).toMatch(/const seed = opening\?\.from\.seed .*\?\? batchJob\?\.seed \?\? page\.getSeed\(\)/);
    expect(code).toMatch(/const clipSec = opening\?\.from\.run\?\.clipSec/);
    expect(code).toMatch(/opening\?\.from\.run\?\.raceKey/);
    expect(code).toContain("opening: opening?.line,");
    expect(code).not.toMatch(/setSettings|loadPresetSettings|\bupdate\(/);
    // cancelled or failed: the first clip's result is there again
    expect(code.match(/if \(opening\) setExportResult\(\(last\) => last \?\? opening\.from\)/g)).toHaveLength(2);
    const canvas = read("src/components/simulator/fastRenderCanvas.tsx");
    expect(canvas).toContain("withOpeningLine(props.loopHud, job.opening)");
    expect(canvas).toContain("title: job.opening");
  });

  it("is offered on a fast export of the page's own settings alone, never while the page exports, records or plays by hand", () => {
    const page = read("src/components/simulator/Simulator.tsx");
    const line = page.split("\n").find((l) => l.includes("const otherLine = "))!;
    for (const part of ["exportResult?.run", "!exportResult.opening", "exportResultLinked", "!fastRunning", "!fastExportPanel.disabled", "!handPlayed", "otherOpeningOf(s, openingLines) : null"]) expect(line).toContain(part);
    const result = read("src/components/simulator/studio/ExportResult.tsx");
    expect(result.match(/\{otherOpening\(/g)).toHaveLength(2); // (the notes column and the row)
    // a text link: the view keeps its one solid button
    expect(result.slice(result.indexOf("const otherOpening ="), result.indexOf("// --- end second-opening ---"))).not.toContain("<Button");
  });
});

describe("the words of it", () => {
  it("are said in the three languages", () => {
    for (const messages of Object.values(LOCALES)) {
      expect(messages.FastExport.resultOther.length).toBeLessThanOrEqual(32);
      expect(messages.FastExport.resultOpening).toContain("{line}");
      expect(messages.Controls.clipHookOther.trim()).toBeTruthy();
      expect(messages.Publish.guide.trim()).toBeTruthy();
    }
    expect(new Set(Object.values(LOCALES).map((m) => m.FastExport.resultOther)).size).toBe(3);
  });

  it("Publish links the guide once, in a tab of its own: the block's clips live in the page's memory", () => {
    const publish = read("src/components/simulator/sections/PublishSection.tsx");
    expect(publish.match(/"\/tiktok-ball-videos"/g)).toHaveLength(1);
    expect(publish).toMatch(/<a href=\{pageUrl\(locale, "\/tiktok-ball-videos"\)\} target="_blank" rel="noopener"/);
  });
});
