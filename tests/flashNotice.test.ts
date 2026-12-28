// --- plate-redesign --- The studio's sentence about flashing lights (src/lib/flashNotice.ts): which runs carry it, and that
// the page says it in the state block and in the narrow bar's foot line.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FLASHING_MODES, runCanFlash } from "@/lib/flashNotice";
import { HOUSE_MODES } from "@/lib/clipLook";
import { MODE_IDS } from "@/lib/physics/types";

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");

describe("the notice about flashing lights", () => {
  it("is said for the modes that carry the notice in their clip, whatever the clip's own switch says", () => {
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
    expect(drawing.sort()).toEqual(FLASHING_MODES.map((mode) => `${mode}Renderer.ts`).sort());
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
