/*
 * --- plate-redesign --- The clip's house look as data (src/lib/clipLook.ts): the palette of DESIGN.md §2, the ordered set,
 * the ramp, the two line weights and the one predicate. The predicate's three promises are tested on the settings and the
 * link code themselves: it survives an unrelated change, a link carries it, and no link, preset or project file made
 * before the theme existed reaches it.
 */
import { describe, expect, it } from "vitest";
import { CLIP, CLIP_HAIR, CLIP_INK_DARK, CLIP_INK_LIGHT, CLIP_LINE, CLIP_SET, HOUSE_THEME_ID, clipAlpha, clipHair, clipInk, clipLine, clipMix, clipRamp, clipSetColor, clipWaiting, CLIP_PATH_MS, CLIP_PATH_POINTS, emptyClipPath, noteClipPath, isHouseLook, HOUSE_MODES, houseLookDraws } from "@/lib/clipLook";
import { clipContrast } from "./houseMeasure";
import { everyLookRoute } from "@/lib/lookRoutes";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams } from "@/lib/settings";
import { THEMES, applyTheme, plainLookPatch, themeById, themeCarryOver } from "@/lib/themes";
import { MODE_IDS } from "@/lib/physics/types";

describe("the clip palette", () => {
  it("is the palette of the design, to the digit", () => {
    expect(CLIP).toEqual({
      ground: "#0b0b0d",
      bone: "#e9e7e0",
      dim: "#9a9aa1",
      ghost: "#55555c",
      hatch: "#2a2a2e",
      vermilion: "#ff5a36",
      cobalt: "#6b93ff",
      amber: "#ffb224",
      viridian: "#3fb68b",
      violet: "#a68ae0",
      rose: "#e87a9c",
      teal: "#4fb3c8",
    });
  });

  it("orders the eight sides: vermilion, cobalt, amber, viridian, bone, violet, rose, teal, and starts over after the eighth", () => {
    expect(CLIP_SET).toEqual(["#ff5a36", "#6b93ff", "#ffb224", "#3fb68b", "#e9e7e0", "#a68ae0", "#e87a9c", "#4fb3c8"]);
    expect(new Set(CLIP_SET).size).toBe(8);
    expect(clipSetColor(0)).toBe(CLIP.vermilion);
    expect(clipSetColor(1)).toBe(CLIP.cobalt);
    expect(clipSetColor(8)).toBe(CLIP.vermilion);
    expect(clipSetColor(-1)).toBe(CLIP.teal);
    expect(clipSetColor(Number.NaN)).toBe(CLIP.vermilion);
  });

  it("reads on the ground: words at 7:1 or more, every side at 4.5:1 or more, a ghost still seen", () => {
    expect(clipContrast(CLIP.bone, CLIP.ground)).toBeGreaterThan(15);
    expect(clipContrast(CLIP.dim, CLIP.ground)).toBeGreaterThan(7);
    for (const color of CLIP_SET) expect(clipContrast(color, CLIP.ground), color).toBeGreaterThan(4.5);
    expect(clipContrast(CLIP.ghost, CLIP.ground)).toBeGreaterThan(2);
    expect(clipContrast(CLIP.hatch, CLIP.ground)).toBeLessThan(clipContrast(CLIP.ghost, CLIP.ground));
  });

  it("ramps an ordered series from vermilion through amber to bone, and nowhere else", () => {
    expect(clipRamp(0)).toBe(CLIP.vermilion);
    expect(clipRamp(0.5)).toBe(CLIP.amber);
    expect(clipRamp(1)).toBe(CLIP.bone);
    expect(clipRamp(-3)).toBe(CLIP.vermilion);
    expect(clipRamp(7)).toBe(CLIP.bone);
    expect(clipRamp(Number.NaN)).toBe(CLIP.vermilion);
    expect(clipRamp(0.25)).toBe(clipMix(CLIP.vermilion, CLIP.amber, 0.5));
    expect(clipRamp(0.75)).toBe(clipMix(CLIP.amber, CLIP.bone, 0.5));
    // the red channel never drops and the blue one only rises after the middle: no trip round the hue circle
    let blue = -1;
    for (let i = 50; i <= 100; i++) {
      const b = parseInt(clipRamp(i / 100).slice(5, 7), 16);
      expect(b).toBeGreaterThanOrEqual(blue);
      blue = b;
    }
  });

  it("mixes a waiting thing 38 % into the ground and writes an alpha as rgba()", () => {
    expect(clipMix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(clipMix(CLIP.bone, CLIP.ground, 0)).toBe(CLIP.bone);
    expect(clipMix(CLIP.bone, CLIP.ground, 1)).toBe(CLIP.ground);
    expect(clipWaiting()).toBe(clipMix(CLIP.bone, CLIP.ground, 0.38));
    expect(clipWaiting()).toBe("#959390");
    expect(clipWaiting("#ffffff", "#000000")).toBe("#9e9e9e");
    expect(clipAlpha(CLIP.vermilion, 0.5)).toBe("rgba(255, 90, 54, 0.5)");
    expect(clipAlpha(CLIP.bone, 7)).toBe("rgba(233, 231, 224, 1)");
  });

  it("picks the words' ink by the ground: bone and dim on a dark one, the dark pair on a light one", () => {
    expect(clipInk(CLIP.ground)).toBe(CLIP_INK_DARK);
    expect(CLIP_INK_DARK).toEqual({ text: CLIP.bone, quiet: CLIP.dim });
    expect(clipInk("#ffffff")).toBe(CLIP_INK_LIGHT);
    expect(clipInk("#f5f0e6")).toBe(CLIP_INK_LIGHT);
    expect(clipInk("#1f0040")).toBe(CLIP_INK_DARK);
    expect(clipInk(null)).toBe(CLIP_INK_DARK);
    expect(clipInk("not a colour")).toBe(CLIP_INK_DARK);
    expect(clipContrast(CLIP_INK_LIGHT.text, "#ffffff")).toBeGreaterThan(15);
    expect(clipContrast(CLIP_INK_LIGHT.quiet, "#ffffff")).toBeGreaterThan(4.5);
  });
});

describe("the two line weights", () => {
  it("are 8 and 3 px at 1080 and scale with the frame", () => {
    expect([CLIP_LINE, CLIP_HAIR]).toEqual([8, 3]);
    expect(clipLine(1080)).toBe(8);
    expect(clipHair(1080)).toBe(3);
    expect(clipLine(2160)).toBe(16);
    expect(clipHair(2160)).toBe(6);
    expect(clipLine(540)).toBe(4);
    expect(clipHair(540)).toBe(1.5);
  });

  it("stay a line on a small live stage and never fail on a size that is not a number", () => {
    expect(clipLine(120)).toBe(1.5);
    expect(clipHair(120)).toBe(0.75);
    expect(clipLine(Number.NaN)).toBe(1.5);
    expect(clipHair(-4)).toBe(0.75);
  });
});

describe("the one predicate: does this run want the house look?", () => {
  const plate = applyTheme(defaultSettings("classic"), HOUSE_THEME_ID);

  it("is the theme id alone, and the theme of that id exists", () => {
    expect(HOUSE_THEME_ID).toBe("plate");
    expect(themeById(HOUSE_THEME_ID)).toBeDefined();
    expect(isHouseLook(plate)).toBe(true);
    expect(isHouseLook({ themeId: "plate" })).toBe(true);
    for (const value of [{ themeId: "" }, { themeId: "Plate" }, { themeId: "neon" }, {}, null, undefined]) expect(isHouseLook(value)).toBe(false);
  });

  it("is drawn where a mode's renderer has the look: every mode of the catalog, all fifty", () => {
    expect([...HOUSE_MODES]).toEqual(["classic", "accumulation", "multiply", "target", "shatter", "colorMatch", "grow", "lines", "paint", "portal", "powerLayers", "multipliers", "colourSort", "conveyor", "drop", "beatDrop", "beatMachine", "songRing", "vortex", "pendulum", "polyrhythm", "doublePendulum", "orbGrid", "starChords", "hoops", "ellipseFoci", "battle", "territory", "stringBattle", "landClaim", "ctf", "maze", "race", "paddle", "journey", "blueprint", "runner", "fightLeague", "mergeRing", "perfectFit", "glass", "spiralGlass", "bullseye", "brickRebuild", "box", "collide", "illusion", "waveTank", "sandPlate", "drawingMachine"]);
    for (const mode of HOUSE_MODES) {
      expect(MODE_IDS as readonly string[], mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
    }
    expect([...HOUSE_MODES].sort()).toEqual([...MODE_IDS].sort());
    // a word that is no mode's id asks for nothing
    for (const mode of ["Fightleague", "Runner", "Paint", "Classic", "", null, undefined]) expect(houseLookDraws(mode), String(mode)).toBe(false);
    for (const mode of MODE_IDS) expect(houseLookDraws(mode), mode).toBe(HOUSE_MODES.includes(mode));
  });

  it("is not the start look: no mode's default settings and no bare link ask for it", () => {
    for (const mode of MODE_IDS) {
      expect(isHouseLook(defaultSettings(mode)), mode).toBe(false);
      expect(isHouseLook(settingsFromSearchParams(new URLSearchParams(`mode=${mode}`))), mode).toBe(false);
    }
  });

  it("survives a change of any unrelated setting, a colour included, and a change of mode", () => {
    const edited = { ...plate, ballRadius: 31, wallCount: 3, gapSize: 0.9, circleColor: "#00ff00", ballColor: "#123456", backgroundColors: ["#101010", "#101010"], showGlow: true, showTrails: false, topText: "Mine" };
    expect(isHouseLook(edited)).toBe(true);
    expect(isHouseLook(presetToSettings(edited))).toBe(true);
    const moved = { ...defaultSettings("shatter"), ...themeCarryOver(plate) };
    expect(moved.mode).toBe("shatter");
    expect(isHouseLook(moved)).toBe(true);
  });

  it("leaves with the look: another theme or the Spectrum card", () => {
    expect(isHouseLook(applyTheme(plate, "neon"))).toBe(false);
    expect(isHouseLook({ ...plate, ...plainLookPatch(plate, defaultSettings("classic")) })).toBe(false);
  });

  it("is carried by a link, with its colours, and read back", () => {
    const params = settingsToSearchParams(plate);
    expect(params.get("theme")).toBe("plate");
    const back = settingsFromSearchParams(new URLSearchParams(params.toString()));
    expect(isHouseLook(back)).toBe(true);
    expect([back.circleColor, back.ballColor, back.backgroundColors[0]]).toEqual([CLIP.bone, CLIP.vermilion, CLIP.ground]);
    // the id alone is enough for the predicate: a hand-written link is in the look with its own colours
    expect(isHouseLook(settingsFromSearchParams(new URLSearchParams("mode=classic&theme=plate")))).toBe(true);
  });

  it("is reached by the id alone: the start looks name it, no link, preset or project file made before it does, and the same colours without it are not the look", () => {
    // every look a visitor can open today (start looks, the Looks rows, mode pages, the gallery, the lab games), as its
    // settings and as the link it writes: the house look exactly where that link says so
    const routes = everyLookRoute();
    expect(routes.length).toBeGreaterThan(100);
    for (const route of routes) {
      const said = `${route.kind} ${route.mode} ${route.look}`;
      expect(isHouseLook(route.settings), said).toBe(settingsToSearchParams(route.settings).get("theme") === HOUSE_THEME_ID);
      if (route.kind === "start") expect(isHouseLook(route.settings), said).toBe(true); // (every mode starts in it)
      // (saved looks keep their own; --- heavy-rules --- the one gallery look made of the start look's fight is in its look too)
      const ofStart = route.kind === "gallery" && route.mode === "fightLeague" && route.look === "thunder-duel";
      if (route.kind === "gallery" || route.kind === "lab-game") expect(isHouseLook(route.settings), said).toBe(ofStart);
    }
    // every other theme's link
    for (const theme of THEMES) {
      if (theme.id === HOUSE_THEME_ID) continue;
      expect(isHouseLook(settingsFromSearchParams(settingsToSearchParams(applyTheme(defaultSettings("classic"), theme.id)))), theme.id).toBe(false);
    }
    // the very colours of the look, set by hand without the id (a link of colours, or a project file's settings)
    const { themeId: _id, ...colours } = plate;
    void _id;
    const byHand = presetToSettings({ ...colours, themeId: "" });
    expect(byHand.circleColor).toBe(CLIP.bone);
    expect(isHouseLook(byHand)).toBe(false);
    const link = settingsToSearchParams(byHand);
    expect(link.has("theme")).toBe(false);
    expect(isHouseLook(settingsFromSearchParams(link))).toBe(false);
    // an id the reader does not know is dropped, as "plate" was before the row existed
    expect(isHouseLook(settingsFromSearchParams(new URLSearchParams("mode=classic&theme=plate2")))).toBe(false);
    expect(isHouseLook(presetToSettings({ ...defaultSettings("classic"), themeId: "PLATE" }))).toBe(false);
  });
});

describe("the last line: the ball's last seconds", () => {
  it("keeps the last 2.5 s of the ball's way, oldest first, and drops what is older", () => {
    expect(CLIP_PATH_MS).toBe(2500);
    const path = emptyClipPath();
    for (let i = 0; i <= 300; i++) noteClipPath(path, 10 + 2 * i, 20, (i * 1000) / 60, 200);
    expect(path.ms[path.ms.length - 1]).toBeCloseTo(5000, 6);
    expect(path.ms[0]).toBeGreaterThanOrEqual(2500 - 1e-6);
    expect(path.ms[0]).toBeLessThan(2500 + 1000 / 60);
    expect(path.x.length).toBe(151);
    expect(path.y.length).toBe(151);
    expect(path.ms.length).toBe(151);
    expect(path.x[path.x.length - 1]).toBe(610);
    for (let i = 1; i < path.x.length; i++) expect(path.x[i]).toBeGreaterThan(path.x[i - 1]);
  });

  it("adds nothing for a ball that has not moved a pixel, and keeps the line when there is no ball to note", () => {
    const path = emptyClipPath();
    noteClipPath(path, 100, 100, 0, 200);
    noteClipPath(path, 100.4, 100.2, 16, 200);
    noteClipPath(path, 100.4, 100.2, 5000, 200);
    expect(path.x).toEqual([100]);
    expect(path.ms).toEqual([0]);
    noteClipPath(path, 103, 100, 32, 200);
    expect(path.x).toEqual([100, 103]);
  });

  it("starts over when the clock goes back (a new run) and at a leap (a portal, a respawn)", () => {
    const path = emptyClipPath();
    noteClipPath(path, 100, 100, 1000, 200);
    noteClipPath(path, 110, 100, 1016, 200);
    noteClipPath(path, 120, 100, 500, 200);
    expect(path.x).toEqual([120]);
    expect(path.ms).toEqual([500]);
    noteClipPath(path, 130, 100, 516, 200);
    noteClipPath(path, 400, 100, 532, 200);
    expect(path.x).toEqual([400]);
    noteClipPath(path, 400, 300, 548, 200);
    expect(path.x).toEqual([400, 400]);
    expect(path.y).toEqual([100, 300]);
  });

  it("only grows once the verdict is up: the run's last seconds stay, a respawned ball adds nothing, and it is bounded", () => {
    const path = emptyClipPath();
    for (let i = 0; i <= 150; i++) noteClipPath(path, 10 + 2 * i, 20, (i * 1000) / 60, 200);
    expect(path.x.length).toBe(151);
    for (let i = 151; i <= 600; i++) noteClipPath(path, 10 + 2 * i, 20, (i * 1000) / 60, 200, true);
    expect(path.x.length).toBe(601);
    expect(path.x[0]).toBe(10);
    expect(path.ms[0]).toBe(0);
    expect(path.x[600]).toBe(1210);
    noteClipPath(path, 100, 900, 10016, 200, true);
    noteClipPath(path, 1212, 20, 500, 200, true);
    expect(path.x.length).toBe(601);
    expect(CLIP_PATH_POINTS).toBe(2048);
    for (let i = 601; i <= 4000; i++) noteClipPath(path, 10 + 2 * i, 20, (i * 1000) / 60, 200, true);
    expect(path.x.length).toBe(2048);
    expect(path.y.length).toBe(2048);
    expect(path.ms.length).toBe(2048);
    expect(path.x[0]).toBe(10);
  });
});
