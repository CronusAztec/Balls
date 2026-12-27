/*
 * --- plate-redesign --- The clip's house look as data (src/lib/clipLook.ts): the palette of DESIGN.md §2, the ordered set,
 * the ramp, the two line weights and the one predicate. The predicate's three promises are tested on the settings and the
 * link code themselves: it survives an unrelated change, a link carries it, and no link, preset or project file made
 * before the theme existed reaches it.
 */
import { describe, expect, it } from "vitest";
import { CLIP, CLIP_HAIR, CLIP_INK_DARK, CLIP_INK_LIGHT, CLIP_LINE, CLIP_SET, HOUSE_THEME_ID, clipAlpha, clipContrast, clipHair, clipInk, clipLine, clipMix, clipRamp, clipSetColor, clipWaiting, isHouseLook } from "@/lib/clipLook";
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

  it("is reached by no link, preset or project file made before it: none names the id, and the same colours without it are not the look", () => {
    // every look a visitor can open today (start looks, the Looks rows, mode pages, the gallery, the lab games), as its
    // settings and as the link it writes
    const routes = everyLookRoute();
    expect(routes.length).toBeGreaterThan(100);
    for (const route of routes) {
      expect(isHouseLook(route.settings), `${route.kind} ${route.mode} ${route.look}`).toBe(false);
      expect(settingsToSearchParams(route.settings).get("theme") ?? "", `${route.kind} ${route.mode} ${route.look}`).not.toBe(HOUSE_THEME_ID);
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
