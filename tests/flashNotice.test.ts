// --- plate-redesign --- The studio's sentence about flashing lights (src/lib/flashNotice.ts): which runs carry it, and that
// the page says it in the state block and in the narrow bar's foot line.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIP_NOTICE_MODES, FLASHING_MODES, FRAME_FLASH_MODES, runCanFlash } from "@/lib/flashNotice";
import { HOUSE_MODES } from "@/lib/clipLook";
import { MODE_IDS } from "@/lib/physics/types";

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");

describe("the notice about flashing lights", () => {
  it("is said for every mode that can flash, whatever the clip's own switch says", () => {
    for (const mode of FLASHING_MODES) {
      expect(MODE_IDS as readonly string[], mode).toContain(mode);
      expect(runCanFlash({ mode, themeId: "" }), mode).toBe(true);
      expect(runCanFlash({ mode, themeId: "neon" }), mode).toBe(true);
    }
    expect(runCanFlash({ mode: "classic", themeId: "" })).toBe(false);
  });

  it("covers every renderer that can draw the notice", () => {
    const dir = path.resolve(__dirname, "../src/components/simulator");
    const drawing = fs.readdirSync(dir).filter((f) => f.endsWith("Renderer.ts") && /["']flashing lights["']/i.test(fs.readFileSync(path.join(dir, f), "utf8")));
    expect(drawing.sort()).toEqual(CLIP_NOTICE_MODES.map((mode) => `${mode}Renderer.ts`).sort());
    for (const mode of CLIP_NOTICE_MODES) expect(FLASHING_MODES, mode).toContain(mode);
  });

  it("covers every renderer that lights up the whole frame or its whole arena", () => {
    /** Where each of them draws it. */
    const FLASH: Record<string, [file: string, code: string]> = {
      box: ["boxRenderer.ts", "function drawBoxCornerFlash("],
      pendulum: ["pendulumRenderer.ts", "function drawPendulumChordFlash("],
      polyrhythm: ["polyrhythmRenderer.ts", "function drawPolyrhythmAlignFlash("],
      doublePendulum: ["doublePendulumRenderer.ts", "function drawDoublePendulumFlash("],
      beatDrop: ["beatDropRenderer.ts", "ctx.globalAlpha = this.flash;"],
      illusion: ["illusionRenderer.ts", "flash = STAGE_FLASH * (1 - age / ALIGN_FLASH_MS)"],
      collide: ["collideRenderer.ts", "(0.28 * (1 - age / ANTI_FLASH_MS))"],
      starChords: ["starChordsRenderer.ts", "  drawFlash(ctx"],
      fightLeague: ["fightLeague/fx.ts", "  drawSuperFlash(ctx"],
      mergeRing: ["mergeRingRenderer.ts", "0.55 * (1 - age / FINAL_FLASH_MS)"],
      paint: ["paintRenderer.ts", "0.4 * (1 - age / FULL_FLASH_MS)"],
      perfectFit: ["perfectFitRenderer.ts", "0.85 * (1 - age / flash)"],
    };
    expect(Object.keys(FLASH).sort()).toEqual([...FRAME_FLASH_MODES].sort());
    for (const [mode, [file, code]] of Object.entries(FLASH)) {
      expect(FLASHING_MODES, mode).toContain(mode);
      expect(read(`src/components/simulator/${file}`), mode).toContain(code);
    }
    // a renderer that gains a flash of its own joins the table (the pyramid's is a ring of light on its floor)
    const dir = path.resolve(__dirname, "../src/components/simulator");
    const named = fs.readdirSync(dir).filter((f) => f.endsWith("Renderer.ts") && /(?:function|private|^ ) ?draw\w*Flash\(ctx/m.test(fs.readFileSync(path.join(dir, f), "utf8")));
    const known = [...Object.values(FLASH).map(([file]) => file), "landClaimPyramidRenderer.ts"];
    expect(named.length).toBeGreaterThanOrEqual(5);
    for (const f of named) expect(known).toContain(f);
  });

  it("is not said for a run in the house look, where nothing flashes", () => {
    for (const mode of FLASHING_MODES) expect(runCanFlash({ mode, themeId: "plate" }), mode).toBe(!HOUSE_MODES.includes(mode));
  });

  it("stands in the state block and in the narrow bar's foot line, in the three languages", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain("const flashLine = runCanFlash(s) && !isRecording && !(isStarted && finished) ? t(\"SiteRedesign.studio.stateFlash\") : null;");
    expect(sim).toContain('data-testid="stage-flash"');
    expect(sim).toContain("{!wide && !sideways && flashLine ? flashLine : formatLine}");
    for (const l of ["en", "pl", "es"]) expect(JSON.parse(read(`messages/${l}.json`)).SiteRedesign.studio.stateFlash.length, l).toBeGreaterThan(20);
  });
});
