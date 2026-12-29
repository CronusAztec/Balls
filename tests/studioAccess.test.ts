import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// --- plate-redesign --- the studio by keyboard, zoom and high contrast: the rules a browser check found missing

const root = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), "utf8");
const css = read("src/app/globals.css");

describe("the studio's access rules", () => {
  // `hidden` takes a file field out of the Tab order. It may stay only where a real button presses it: the project file and
  // Brick Rebuild's picture.
  it("every file field can be reached by the keyboard, or a button presses it", () => {
    const dir = "src/components/simulator/";
    const files = [`${dir}Controls.tsx`, ...readdirSync(new URL(`${dir}sections/`, root)).filter((f) => f.endsWith(".tsx")).map((f) => `${dir}sections/${f}`)];
    const hidden: string[] = [];
    let seen = 0;
    for (const f of files)
      for (const tag of read(f).match(/<input\b(?:[^>]|=>)*?type="file"(?:[^>]|=>)*>/g) ?? []) {
        seen++;
        if (/className="hidden"/.test(tag)) hidden.push(`${f.split("/").pop()} ${/ref=\{\w+\}/.test(tag) ? "pressed" : "lost"}`);
      }
    expect(seen).toBeGreaterThan(10);
    expect(hidden.filter((h) => h.endsWith("lost"))).toEqual([]);
  });

  it("the rail's focus ring is drawn inside its item, which its scrolling box would cut", () => {
    expect(css).toMatch(/\.studio-rail-item:focus-visible,[^{}]*\{\s*outline-offset: -2px/);
  });

  it("a link under the studio stops above the tab bar when the keyboard reaches it", () => {
    expect(css).toMatch(/:is\(a, button, summary\):not\(\.studio \*, header \*\) \{\s*scroll-margin-bottom: calc\(56px/);
  });

  it("forced colours keep the slider's track and knob, the switch's knob and what is chosen", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    for (const rule of ['input[type="range"]', ".switch-knob", '[aria-pressed="true"]', "Highlight", "CanvasText"]) expect(forced).toContain(rule);
    expect(read("src/components/simulator/ControlPrimitives.tsx")).toMatch(/switch-track[\s\S]*switch-knob/);
  });

  it("an info icon is a button with the page's name for it and the bubble as its description", () => {
    const tip = read("src/components/ui/Tooltip.tsx");
    for (const a of ['role="button"', "aria-label={name}", "aria-expanded={open}", "aria-describedby="]) expect(tip).toContain(a);
    expect(read("src/components/simulator/Controls.tsx")).toContain('<TooltipName.Provider value={site("studio.aboutSetting")}>');
  });
});
