/*
 * --- plate-redesign --- The panel's switches for what the house look does not draw (Controls.tsx): off and idle, with a line
 * that says why.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("the switches the house look does not draw", () => {
  const controls = read("src/components/simulator/Controls.tsx");
  it("stand off and idle under Plate, in the mode's own look, and keep what they are set to", () => {
    expect(controls).toContain("const noGlow = isHouseLook(s) && houseLookDraws(s.mode);");
    for (const [key, setting] of [["ballGlow", "showGlow"], ["wallGlow", "showWallGlow"]]) expect(controls).toContain(`["${key}", "${key}Tip", s.${setting}, () => update({ ${setting}: !s.${setting} }), noGlow]`);
    for (const setting of ["colorTrail", "reactiveBackground"]) expect(controls).toMatch(new RegExp(`on=\\{s\\.${setting} && !noGlow\\} onToggle=\\{\\(\\) => update\\(\\{ ${setting}: !s\\.${setting} \\}\\)\\} disabled=\\{noGlow\\}`));
    // the trails are drawn in the look: their switch stays
    expect(controls).toContain('["trails", "trailsTip", s.showTrails, () => update({ showTrails: !s.showTrails }), false]');
  });
  it("say why once, under the last of them that a search shows", () => {
    expect(controls).toContain('{search && !matches("colorTrail") ? noGlowLine : null');
    expect(controls.match(/\bnoGlowLine\b/g)).toHaveLength(3);
  });
  it("say why in the three languages, by the theme card's own name", () => {
    for (const locale of ["en", "pl", "es"]) {
      const t = JSON.parse(read(`messages/${locale}.json`)).Controls as Record<string, string>;
      expect(t.houseNoGlow.startsWith(`${t.themePlate} `), locale).toBe(true);
    }
  });
});
