import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { MODE_IDS } from "@/lib/physics/types";
import { HOUSE_COLORS, houseBallColor, houseColorsPicked, houseRunColors, linkBaseColors, type RunBase } from "@/lib/houseColors";
import { defaultSettings, settingsFromSearchParams, settingsToSearchParams } from "@/lib/settings";
import { startSettings } from "@/lib/studioLooks";
import { applyTheme } from "@/lib/themes";

/*
 * --- plate-redesign --- A run in the house look whose colours nobody chose (lib/houseColors.ts): a link that names the theme
 * and nothing else is drawn in the look's own colours, a colour a visitor chose is drawn as chosen, and a run whose card put
 * the look on is drawn exactly as its settings say. The canvas reads the same function (the last block).
 */

const colorsOf = (s: RunBase): RunBase => ({ circleColor: s.circleColor, rainbowWalls: s.rainbowWalls, lineColor: s.lineColor, rainbowLines: s.rainbowLines, backgroundType: s.backgroundType, backgroundColors: s.backgroundColors, trailColors: s.trailColors, ballColor: s.ballColor, ballColor2: s.ballColor2 });
const link = (query: string) => settingsFromSearchParams(new URLSearchParams(query));
/** What the clip draws for a set of settings: the ground, the ring, the line, the trail and the two balls. */
const drawn = (s: ReturnType<typeof link>) => {
  const run = colorsOf(s);
  const base = linkBaseColors(s.mode)!;
  return { ...houseRunColors(run, base), ballColor: houseBallColor(run, s.ballColor, base, 0) ?? s.ballColor, ballColor2: houseBallColor(run, s.ballColor2, base, 1) ?? s.ballColor2 };
};

describe("the colours of a run in the house look (lib/houseColors.ts)", () => {
  it("draws a link that names the theme and nothing else in the look's own colours, on every mode", () => {
    for (const mode of MODE_IDS) {
      const s = link(`mode=${mode}&theme=plate`);
      expect(s.themeId, mode).toBe("plate");
      expect(drawn(s), mode).toEqual(HOUSE_COLORS); // (Perfect Fit's page, Brick Smash's paper, the Drawing Machine's desk and every other mode's ground)
      const card = applyTheme(s, "plate");
      expect(drawn(s), mode).toEqual({ ...drawn(card), rainbowLines: false }); // (the same as its card's)
    }
  });

  it("keeps a colour a visitor chose, one by one, with the look's own around it", () => {
    const chosen = [
      ["bc=%2300ff00", { ballColor: "#00ff00" }],
      ["bc2=%2300ff00", { ballColor2: "#00ff00" }],
      ["lc=%2300ff00", { lineColor: "#00ff00" }],
      ["rwalls=0&cc=%2300ff00", { circleColor: "#00ff00" }],
      ["cc=%2300ff00", { circleColor: "#00ff00" }],
      ["trc=%2300ff00%2C%230000ff", { trailColors: ["#00ff00", "#0000ff"] }],
      ["bgt=solid&bg1=%23102030&bg2=%23102030", { backgroundColors: ["#102030", "#102030"] }],
      ["bgt=gradient&bg1=%23102030&bg2=%23405060", { backgroundType: "gradient", backgroundColors: ["#102030", "#405060"] }],
    ] as const;
    for (const mode of ["classic", "perfectFit", "brickRebuild", "starChords"]) {
      for (const [query, want] of chosen) expect(drawn(link(`mode=${mode}&theme=plate&${query}`)), `${mode} ${query}`).toEqual({ ...HOUSE_COLORS, ...want });
    }
  });

  it("changes nothing on a run whose card put the look on: a white ball, the link base's ring or its ground are choices then", () => {
    for (const mode of MODE_IDS) {
      const base = linkBaseColors(mode)!;
      for (const start of [startSettings(mode), defaultSettings(mode)]) {
        const card = applyTheme(start, "plate");
        expect(houseColorsPicked(card), mode).toBe(true);
        expect(houseRunColors(card, base), mode).toBe(card); // (the very object: no frame of such a run can move)
        const edits = [{ ballColor: base.ballColor }, { circleColor: base.circleColor, rainbowWalls: base.rainbowWalls }, { lineColor: base.lineColor }, { backgroundType: base.backgroundType, backgroundColors: [...base.backgroundColors] }, { trailColors: [...base.trailColors] }];
        for (const edit of edits) {
          const edited = { ...card, ...edit };
          expect(houseRunColors(edited, base), `${mode} ${JSON.stringify(edit)}`).toBe(edited);
          expect(houseBallColor(edited, edited.ballColor, base, 0), mode).toBeNull();
          expect(houseBallColor(edited, edited.ballColor2, base, 1), mode).toBeNull();
          // and it survives the link: the reader gives back the same colours
          const back = settingsFromSearchParams(settingsToSearchParams(edited));
          expect(drawn(back), mode).toEqual(colorsOf(edited));
        }
      }
    }
  });

  it("does not move the link base: a link, a preset or a file with the theme alone still reads as it did", () => {
    const s = link("mode=perfectFit&theme=plate");
    const base = defaultSettings("perfectFit");
    expect([s.ballColor, s.circleColor, s.rainbowWalls, s.backgroundType, s.backgroundColors]).toEqual([base.ballColor, base.circleColor, base.rainbowWalls, base.backgroundType, base.backgroundColors]);
    expect(settingsToSearchParams(s).toString()).toBe("mode=perfectFit&theme=plate");
    expect(linkBaseColors("nothing")).toBeNull();
    expect(linkBaseColors("")).toBeNull();
  });

  it("is asked by the canvas in the house look alone, for the stage and for the bands of an export", () => {
    const canvas = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Canvas.tsx"), "utf8");
    // one reader decides, and only in the look; every other look gets the settings' own object
    expect(canvas).toContain("if (!house || !houseLookDraws(mode)) return look;");
    expect(canvas.match(/themeLookRef\.current/g)!.length).toBe(4); // (its writer, and three readers that all go through houseRunOf())
    // the recorder's and the fast export's bands take the ground from it (themeRenderer.ts paintExport fills them)
    expect(canvas).toMatch(/const backgroundLook = \(\): BackgroundLook => \{\n\s+const look = themeLookOf\(houseRef\.current, /);
    expect(canvas.match(/paintExport\(c, width, height, crop, backgroundLook\(\)\)/g)).toHaveLength(2);
  });
});
