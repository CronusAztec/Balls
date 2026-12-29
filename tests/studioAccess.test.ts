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
    // (the page's last line has nothing below it to scroll to: the footer ends above the bar)
    expect(css).toMatch(/\[data-ground="plate"\]:has\(\.studio\) footer \{\s*padding-bottom: calc\(56px/);
  });

  it("on a phone's bar the arrow keys bring an item into full view, with its whole ring", () => {
    // ("Napisy" had the focus past the edge of a 320 px screen; a 56 px item in a bar of 55 lost the foot of its ring)
    expect(read("src/components/ui/Tabs.tsx")).toMatch(/el\?\.focus\(\);[\s\S]{0,200}if \(el\) revealInStrip\(el\);/);
    expect(css).toMatch(/\.studio-rail-item \{\s*height: 55px;/);
    expect(css).toMatch(/\.studio-transport > \.studio-footline \{[^}]*overflow: clip;\s*overflow-clip-margin: 4px;/);
  });

  it("a narrow stage row gives the mode's name the room of the clip's length, on up to three lines", () => {
    // (50 names in three languages: all whole at 320, 640 and 667 px. "Klasyczn / y" and "Metronomy i ..." before)
    expect(css).toMatch(/\.stage-row \{[^}]*container: stage-row \/ inline-size;/);
    const narrow = css.slice(css.indexOf("@container stage-row (width < 330px)"), css.indexOf("@container stage-row (width < 330px)") + 900);
    expect(narrow).toMatch(/\.stage-row-name \{\s*-webkit-line-clamp: 3;/);
    expect(narrow).toMatch(/\.stage-row-time \.stage-clip-len \{[^}]*clip-path: inset\(50%\);/);
  });

  it("no mode's name breaks inside a word on the smallest phone held sideways", () => {
    // ("Rompecristale|s" in the row and "Rompecri|stales" beside Change mode, at 568 x 320 by touch)
    const sideways = css.slice(css.indexOf("@media (560px <= width < 640px) and (orientation: landscape) and (height <= 500px) and (pointer: coarse)"));
    expect(sideways).toMatch(/^@media[^{]*\{\s*\.stage-row \{\s*padding-inline: 0;\s*\}\s*\.stage-row \.stage-row-mode \{\s*gap: 2px;\s*padding-inline-start: 4px;\s*\}\s*\.stage-row \.stage-row-time \{\s*padding-inline: 4px;/);
    // the panel's title keeps its longest word beside the button, or the button goes under it
    const title = /<span className="([^"]*)" data-testid="studio-mode-name">/.exec(read("src/components/simulator/Controls.tsx"))![1];
    expect(title).toContain("flex-[1_1_min-content]");
    expect(title).toContain("break-words"); // (only a word wider than the whole line is cut)
    expect(title).not.toContain("anywhere"); // (it would make a letter the narrowest the title may be)
  });

  it("forced colours keep the slider's track and knob, the switch's knob and what is chosen", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    for (const rule of ['input[type="range"]', ".switch-knob", '[aria-pressed="true"]', "Highlight", "CanvasText"]) expect(forced).toContain(rule);
    expect(read("src/components/simulator/ControlPrimitives.tsx")).toMatch(/switch-track[\s\S]*switch-knob/);
    // (the rail marks one group there too: "Mode" stays open under the panel shown and was lit beside it)
    expect(forced.split(':not([role="switch"], .studio-rail-under, :has(> .switch-track))')).toHaveLength(3);
  });

  it("an info icon is a button with the page's name for it and the bubble as its description", () => {
    const tip = read("src/components/ui/Tooltip.tsx");
    for (const a of ['role="button"', "aria-label={name}", "aria-expanded={open}", "aria-describedby="]) expect(tip).toContain(a);
    expect(read("src/components/simulator/Controls.tsx")).toContain('<TooltipName.Provider value={site("studio.aboutSetting")}>');
  });
});
