import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { IntlMessageFormat } from "intl-messageformat";
import en from "../messages/en.json";
import type { Translate } from "@/components/simulator/ControlPrimitives";
import { paletteKeyGroups, type ControlSection } from "@/components/simulator/Controls";
import { ballControlsOf, searchKeyShown, sectionKeyShown, type PanelShown } from "@/components/simulator/panelKeys";
import EscapeModeSection from "@/components/simulator/sections/EscapeModeSection";
import PicturePaintSection from "@/components/simulator/sections/PicturePaintSection";
import { FL_STAGES } from "@/lib/physics/modes/fightLeague";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { ballRowsOf, starterThemeCards } from "@/lib/panelRows";
import { starterSettings } from "@/lib/modePages";
import { startSettings } from "@/lib/studioLooks"; // --- dead-controls --- (round three, fix) Grow's start look
import { defaultSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";

/*
 * --- dead-controls --- (round three S3.1) The rows the studio panel leaves out where they change nothing: the page-level
 * Ball Speed, Ball Size, Ball Color and Gravity of eleven modes (lib/panelRows.ts), the starter's theme cards in Drawing
 * Machines and in Fight League off its Theme stage, Grow's Growth Rate under the laws that never read it and Paint's
 * picture-only controls without a picture. A hidden row leaves the panel's search and the command palette too; its value
 * and its link key stay.
 */

// The components are compiled with the classic JSX transform here (tsconfig keeps JSX for Next): React must be global.
(globalThis as { React?: unknown }).React = React;

const controls = en.Controls as Record<string, string>;
const t = ((key: string, values?: Record<string, unknown>) => String(new IntlMessageFormat(controls[key] ?? key, "en").format(values as Record<string, string>))) as unknown as Translate;
const render = (child: React.ReactElement) => renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", messages: en, timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>, child));
const source = (file: string) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const PANEL: Omit<PanelShown, "mode"> = { ballPicture: false, showTrails: true, glassGates: false, wobblyWalls: false, simulationFound: false, bannerText: false, arenas: false, teams: false, captions: false, videoBackground: false, videoBeats: true, batch: true, bot: true };
const RAIL: ControlSection[] = ["ball", "wall", "visual", "sound", "teams", "captions", "timeline", "arenas", "recording"];
const ROW_KEYS = { speed: "ballSpeed", size: "ballSize", color: "ballColor", gravity: "gravity" } as const;
/** The rows' search keys a mode's palette offers (under Ball & Physics). */
const offered = (mode: ModeId, extra: Partial<PanelShown> = {}) => {
  const ball = paletteKeyGroups({ ...PANEL, ...extra, mode }, RAIL, false).find((g) => g.section === "ball")!.keys;
  return Object.values(ROW_KEYS).filter((key) => ball.includes(key));
};

const ALL = { speed: true, size: true, color: true, gravity: true };
const NONE = { speed: false, size: false, color: false, gravity: false };
const SIZE_ONLY = { speed: false, size: true, color: false, gravity: false };
/** Every mode that leaves a row out, and what it shows (Brick Smash with its Hollow balls on, its default). */
const PINNED: Partial<Record<ModeId, typeof ALL>> = {
  colourSort: { speed: false, size: false, color: false, gravity: true },
  blueprint: NONE,
  beatMachine: NONE,
  waveTank: NONE,
  brickRebuild: NONE,
  drawingMachine: NONE,
  perfectFit: NONE,
  sandPlate: NONE,
  pendulum: SIZE_ONLY,
  polyrhythm: SIZE_ONLY,
  maze: SIZE_ONLY,
};

describe("the panel's ball rows (lib/panelRows.ts)", () => {
  it("give every mode a row of four, all shown but in the eleven pinned modes", () => {
    for (const mode of MODE_IDS) {
      const rows = ballRowsOf(mode);
      expect(Object.keys(rows).sort(), mode).toEqual(["color", "gravity", "size", "speed"]);
      expect(Object.values(rows).every((v) => typeof v === "boolean"), mode).toBe(true);
      expect(rows, mode).toEqual(PINNED[mode] ?? ALL);
    }
    expect(Object.keys(PINNED)).toHaveLength(11);
  });

  it("keep Colour Sort's and Mode Lab's rows as ballControlsOf() has them (the rainbow ball still reads that table)", () => {
    for (const mode of ["colourSort", "blueprint"] as const) expect(ballRowsOf(mode), mode).toEqual(ballControlsOf(mode));
    expect(ballControlsOf("waveTank")).toEqual(ALL); // (unchanged: only the panel hides the rows)
  });

  it("keep Ball Size in Pendulum Wave, Polyrhythms and Maze Escape, where it changes the picture", () => {
    for (const mode of ["pendulum", "polyrhythm", "maze"] as const) {
      expect(ballRowsOf(mode).size, mode).toBe(true);
      expect(offered(mode), mode).toEqual(["ballSize"]);
    }
  });

  it("show Brick Smash's Ball Color only with its Hollow balls off, when the balls wear the page's ball look", () => {
    expect(ballRowsOf("brickRebuild", { brOutline: true })).toEqual(NONE);
    expect(ballRowsOf("brickRebuild", { brOutline: false })).toEqual({ ...NONE, color: true });
    expect(defaultSettings("brickRebuild").brOutline).toBe(true);
    expect(offered("brickRebuild")).toEqual([]);
    expect(offered("brickRebuild", { brOutline: false })).toEqual(["ballColor"]);
    expect(offered("brickRebuild", { brOutline: false, ballPicture: true })).toEqual([]);
    expect(en.BrickRebuild.brOutlineTip).toMatch(/Off: the balls use your ball look/);
  });

  // --- dead-controls --- (round three, fix) Grow's chord laws (add, multiply) start every ball at the Start Size share of the
  // ring, not at Ball Size, and its Colour by size paints every ball along its ramp: the still camera showed the same picture
  // with Ball Size 4 and 24 under those two laws, and with red and the Rainbow Ball under each law with Colour by size on
  it("leave Grow's Ball Size out under its chord laws and its Ball Color while it colours by size; its bare link shows all four", () => {
    const look = startSettings("grow");
    expect([look.growLaw, look.growHue]).toEqual(["multiply", true]);
    expect(ballRowsOf("grow", look)).toEqual({ ...ALL, size: false, color: false });
    expect(ballRowsOf("grow", { growLaw: "add", growHue: false })).toEqual({ ...ALL, size: false });
    expect(ballRowsOf("grow", { growLaw: "multiply", growHue: false })).toEqual({ ...ALL, size: false });
    expect(ballRowsOf("grow", { growLaw: "add", growHue: true })).toEqual({ ...ALL, size: false, color: false });
    expect(ballRowsOf("grow", { growLaw: "approach", growHue: true })).toEqual({ ...ALL, color: false });
    expect(ballRowsOf("grow", defaultSettings("grow"))).toEqual(ALL);
    expect(defaultSettings("grow").growLaw).toBe("approach");
    expect(offered("grow", { growLaw: "multiply", growHue: true })).toEqual(["ballSpeed", "gravity"]);
    expect(offered("grow", { growLaw: "add", growHue: false })).toEqual(["ballSpeed", "ballColor", "gravity"]);
    expect(offered("grow", { growLaw: "approach", growHue: false })).toEqual(["ballSpeed", "ballSize", "ballColor", "gravity"]);
    expect(starterSettings("grow")).toEqual(["theme", "ballSpeed", "durationSpan", "topText"]);
    // the palette and the panel's search read the same two settings as the panel
    expect(source("src/components/simulator/Controls.tsx")).toContain("growLaw: s.growLaw,");
    expect(source("src/components/simulator/Controls.tsx")).toContain("growHue: s.growHue,");
  });

  it("leave a hidden row out of the panel's search and the command palette, and every shown row in", () => {
    for (const mode of MODE_IDS) {
      const rows = ballRowsOf(mode);
      for (const [row, key] of Object.entries(ROW_KEYS) as [keyof typeof ROW_KEYS, string][]) {
        expect(sectionKeyShown(key, { ...PANEL, mode }, false), `${mode} ${key}`).toBe(rows[row]);
        expect(searchKeyShown(key, { ...PANEL, mode }, false), `${mode} ${key}`).toBe(rows[row]);
      }
      expect(offered(mode), mode).toEqual(Object.entries(ROW_KEYS).filter(([row]) => rows[row as keyof typeof ROW_KEYS]).map(([, key]) => key));
    }
    expect(offered("waveTank")).toEqual([]);
    expect(offered("classic")).toEqual(["ballSpeed", "ballSize", "ballColor", "gravity"]);
  });

  it("keep a hidden row's value and link key: a link with Ball Speed 900 reads and writes back as it was", () => {
    for (const mode of Object.keys(PINNED) as ModeId[]) {
      const read = settingsFromSearchParams(new URLSearchParams(`mode=${mode}&s=900&r=21&g=1500`));
      expect([mode, read.ballSpeed, read.ballRadius, read.gravity]).toEqual([mode, 900, 21, 1500]);
      const back = settingsToSearchParams(read);
      expect([mode, back.get("s"), back.get("r"), back.get("g")]).toEqual([mode, "900", "21", "1500"]);
    }
  });

  it("are the rows the panel itself draws: Controls.tsx reads ballRowsOf() for all four and no longer ballControlsOf()", () => {
    const code = source("src/components/simulator/Controls.tsx");
    expect(code).not.toContain("ballControlsOf(");
    expect(code).toContain("const ballSpeedControl = () => ballRowsOf(s.mode, s).speed && ");
    expect(code).toContain("const ballSizeControl = () => ballRowsOf(s.mode, s).size && ");
    expect(code).toMatch(/ballRowsOf\(s\.mode, s\)\.color && \(\s*<Searchable search=\{search\} matches=\{matches\} labelKey="ballColor">/);
    expect(code).toMatch(/\{ballRowsOf\(s\.mode, s\)\.gravity [^\n]*&& \(\s*<Slider [^\n]*labelKey="gravity"/);
    expect(code).toContain("brOutline: s.brOutline,");
  });
});

describe("the starter's theme cards", () => {
  it("leave Make It Yours in Drawing Machines, and in Fight League unless its Stage is Theme; every other mode keeps them", () => {
    for (const mode of MODE_IDS) {
      if (mode === "drawingMachine" || mode === "fightLeague") continue;
      expect(starterThemeCards(mode), mode).toBe(true);
    }
    expect(starterThemeCards("drawingMachine")).toBe(false);
    expect(starterThemeCards("drawingMachine", { flStage: "theme" })).toBe(false);
    for (const flStage of FL_STAGES) expect(starterThemeCards("fightLeague", { flStage }), flStage).toBe(flStage === "theme");
    expect(defaultSettings("fightLeague").flStage).not.toBe("theme");
  });

  it("are drawn behind that rule in the starter only: the Visual group keeps its theme block", () => {
    const code = source("src/components/simulator/Controls.tsx");
    const starter = code.slice(code.indexOf("const starterBlock = () => {"), code.indexOf("const modePanel = "));
    // --- plate-redesign --- the theme grid stands once, in the Visual group: Make It Yours held a second copy of it, which
    // left the Mode block (the panel draws the cards nowhere itself, the Visual group's section does)
    expect(starter).not.toMatch(/<ThemeCards /);
    expect(code).not.toMatch(/<ThemeCards /);
    expect(source("src/components/simulator/sections/ThemeSection.tsx").match(/<ThemeCards /g)).toHaveLength(1);
    expect(sectionKeyShown("theme", { ...PANEL, mode: "drawingMachine" }, false)).toBe(true);
    expect(sectionKeyShown("theme", { ...PANEL, mode: "fightLeague" }, false)).toBe(true);
  });

  // --- mode-order --- (round four S4.2, owner decision D3) the Mode block's order; smoke panel-basics and studio-fit see it drawn
  it("fold away last in the Mode block (D3): the card, Make me a clip, the Looks row, the three steps with Continue, the mode's own controls, then Make It Yours", () => {
    const code = source("src/components/simulator/Controls.tsx");
    const panel = code.slice(code.indexOf("const modePanel = "), code.indexOf("const panelBody = "));
    const order = ['t("modeDisplay")', "makeRow()", "<LooksRow ", "continueRow()", 'id="studio-mode-own"', "starterBlock()"].map((piece) => [piece, panel.indexOf(piece), panel.split(piece).length - 1] as const);
    for (const [piece, at, count] of order) {
      expect(at, piece).toBeGreaterThan(0);
      expect(count, piece).toBe(1);
    }
    expect(order.map(([, at]) => at)).toEqual(order.map(([, at]) => at).sort((a, b) => a - b));
    // the steps row holds the three steps and Continue, the fold the theme cards and the six settings
    // --- plate-redesign --- the three step cards left the panel (Change mode heads the block, Make It Yours is the fold,
    // Recording a tab of the rail): the row under the looks holds Continue alone
    const steps = code.slice(code.indexOf("const continueRow = () => {"), code.indexOf("const modePanel = "));
    const fold = code.slice(code.indexOf("const starterBlock = () => {"), code.indexOf("const continueRow = () => {"));
    expect(code.indexOf("const starterBlock = () => {")).toBeLessThan(code.indexOf("const continueRow = () => {"));
    for (const id of ['data-testid="studio-steps-row"', 'data-testid="studio-continue"']) {
      expect(steps, id).toContain(id);
      expect(fold, id).not.toContain(id);
    }
    expect(code).not.toContain('data-testid="studio-steps"');
    expect(steps).not.toContain("<ThemeCards ");
    expect(steps).not.toContain('id="studio-starter-title"');
    expect(fold).toContain('data-testid="studio-starter"');
    expect(fold).toContain('id="studio-starter-title"');
    expect(fold).not.toContain("<ThemeCards ");
    expect(fold).toContain('bannerTextControl("topText", "starter-")');
  });
});

describe("the mode pages' basics (lib/modePages.ts starterSettings)", () => {
  it("list the starter's rows of the mode's start look", () => {
    expect(starterSettings("classic")).toEqual(["theme", "ballColor", "ballSize", "ballSpeed", "durationSpan", "topText"]);
    for (const mode of ["beatMachine", "waveTank", "brickRebuild", "perfectFit", "sandPlate"] as const) expect(starterSettings(mode), mode).toEqual(["theme", "durationSpan", "topText"]);
    expect(starterSettings("drawingMachine")).toEqual(["durationSpan", "topText"]);
    for (const mode of ["pendulum", "polyrhythm", "maze"] as const) expect(starterSettings(mode), mode).toEqual(["theme", "ballSize", "durationSpan", "topText"]);
    // (--- fight-panel --- its start look is the house look, where the fighters wear their own colours: no Ball Color)
    expect(starterSettings("fightLeague")).toEqual(["ballSize", "ballSpeed", "durationSpan", "topText"]);
    expect([ballRowsOf("fightLeague").color, ballRowsOf("fightLeague", { themeId: "plate" }).color, ballRowsOf("fightLeague", { houseLook: true }).color, ballRowsOf("classic", { themeId: "plate" }).color]).toEqual([true, false, false, true]);
    expect(starterSettings("colourSort")).toEqual(["theme", "durationSpan", "topText"]);
  });
});

describe("Grow's Growth Rate", () => {
  const grow = (patch: Partial<SimulatorSettings>, search = "") =>
    render(createElement(EscapeModeSection, { t, search, matches: (key: string) => key === "growthRate", settings: { ...defaultSettings("grow"), ...patch }, update: () => {} }));
  const slider = `aria-label="${t("growthRate")}"`;
  it("shows under the approach law, the one that reads it, and to a search under any law", () => {
    expect(defaultSettings("grow").growLaw).toBe("approach");
    expect(grow({ growLaw: "approach" })).toContain(slider);
    for (const growLaw of ["multiply", "add"] as const) {
      expect(grow({ growLaw }), growLaw).not.toContain(slider);
      expect(grow({ growLaw }, "Growth"), growLaw).toContain(slider);
    }
  });
});

describe("Paint's picture controls", () => {
  const beat = { bpm: null, analyzing: false, hasSong: false, source: null };
  const paint = (picture: boolean, patch: Partial<SimulatorSettings> = {}, search = "") =>
    render(
      createElement(PicturePaintSection, {
        t,
        search,
        matches: () => true,
        showAdvanced: false,
        settings: { ...defaultSettings("paint"), ...patch },
        update: () => {},
        picture: picture ? { name: "picture.png", url: "data:image/png;base64,AAAA" } : null,
        onUpload: () => {},
        onRemove: () => {},
        beat,
      }),
    );
  const SLIDERS = ["paintGhost", "paintBrush", "paintBeatPulse"];
  const SWITCHES = ["paintBeatSync", "paintGuided", "paintPace"];
  const shown = (html: string) => [...SLIDERS.filter((key) => html.includes(`aria-label="${t(key)}"`)), ...SWITCHES.filter((key) => html.includes(`>${t(key)}</span>`)), ...(html.includes(`>${t("paintBeatSource")}</label>`) ? ["paintBeatSource"] : [])].sort();

  it("show the seven only with a picture (the beat's source and pulse with Beat Sync on) or a search", () => {
    expect(shown(paint(false, { paintBeatSync: true }))).toEqual([]);
    expect(paint(false)).toContain(`>${t("paintGuide")}</span>`); // (classic Paint's own switch stays)
    expect(shown(paint(true, { paintBeatSync: false }))).toEqual(["paintBeatSync", "paintBrush", "paintGhost", "paintGuided", "paintPace"]);
    expect(shown(paint(true, { paintBeatSync: true }))).toEqual(["paintBeatPulse", "paintBeatSource", "paintBeatSync", "paintBrush", "paintGhost", "paintGuided", "paintPace"]);
    expect(shown(paint(false, { paintBeatSync: false }, "a"))).toEqual(["paintBeatPulse", "paintBeatSource", "paintBeatSync", "paintBrush", "paintGhost", "paintGuided", "paintPace"]);
  });
});
