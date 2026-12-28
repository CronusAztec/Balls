/*
 * --- steady-desk --- (round five S3.2) The site's motion, pinned where it is written (src/app/globals.css), and the three
 * places of the studio that hold still for it.
 *  - One easing curve: every `transition-*` utility eases on the site's `--ease-out` (it was Tailwind's own curve on about
 *    190 of them, the site's only in hand-written rules).
 *  - `appear`: what arrives over or under the stage (the export result with its done line, Find's Found box) fades in over
 *    180 ms, opacity only, so nothing moves while it comes.
 *  - `sheet-in`: a phone's settings sheet slides up solid. Its fade showed the stage and the page's notes through it for its
 *    first frames (the sheet's opacity ran 0, 0, 0.33, 0.60, 0.77 …).
 *  - Reduced motion still ends every animation and transition at once, and the stage frame still re-measures without a
 *    transition.
 *  - The strip's dot for a pinned seed takes no room in the row, and the note over a found run is quiet text.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const css = read("src/app/globals.css");

/** The body of the first block whose head is `head` (the text between its braces, inner blocks included). */
function block(source: string, head: string): string {
  const at = source.indexOf(`${head} {`);
  if (at < 0) return "";
  const open = at + head.length + 1;
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return source.slice(open + 1, i);
  }
  return "";
}

/** The properties a keyframes body sets, in any of its steps. */
function keyframeProps(body: string): string[] {
  const props = new Set<string>();
  for (const step of body.matchAll(/\{([^}]*)\}/g)) for (const decl of step[1].split(";")) if (decl.includes(":")) props.add(decl.split(":")[0].trim());
  return [...props].sort();
}

describe("the motion tokens (--- steady-desk ---)", () => {
  const theme = block(css, "@theme");

  it("the theme gives every transition utility the site's easing curve", () => {
    expect(theme).toContain("--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);");
    expect(theme).toContain("--default-transition-timing-function: var(--ease-out);");
    // (the duration stays Tailwind's 150 ms: no smoke wait changes)
    expect(theme).not.toContain("--default-transition-duration");
  });

  it("appear is 180 ms on that curve and changes opacity only, from 0 to 1", () => {
    expect(theme).toContain("--animate-appear: appear 180ms var(--ease-out) both;");
    const appear = block(theme, "@keyframes appear");
    expect(keyframeProps(appear)).toEqual(["opacity"]);
    expect(appear).toMatch(/from\s*\{\s*opacity: 0;\s*\}/);
    expect(appear).toMatch(/to\s*\{\s*opacity: 1;\s*\}/);
  });

  it("the phone sheet slides up solid: sheet-in moves 16 px and has no opacity step", () => {
    expect(theme).toContain("--animate-sheet-in: sheet-in 200ms var(--ease-out) both;");
    const sheet = block(theme, "@keyframes sheet-in");
    expect(keyframeProps(sheet)).toEqual(["transform"]);
    expect(sheet).toMatch(/from\s*\{\s*transform: translateY\(16px\);\s*\}/);
    expect(sheet).toMatch(/to\s*\{\s*transform: none;\s*\}/);
    // (the other arrivals keep their fade: a menu, a dialog and a tooltip come over the page, not from under the screen)
    expect(keyframeProps(block(theme, "@keyframes fade-in"))).toEqual(["opacity", "transform"]);
    expect(keyframeProps(block(theme, "@keyframes dialog-in"))).toEqual(["opacity", "transform"]);
    expect(css).toMatch(/\.studio-panel \{\s*height: calc\(var\(--studio-sheet-h\) - var\(--studio-rail-h\)\);[^}]*animation: var\(--animate-sheet-in\);/);
  });

  it("the export result and Find's Found box fade in with appear, and nothing else of theirs is animated", () => {
    // beside the desk the result is a card over the stage's foot: the whole card fades in
    expect(block(css, "  .export-result")).toContain("animation: var(--animate-appear);");
    // a phone's result stands in the run-end dock's place: its surface comes at once (the dock's stood there, and the bar
    // lies under it), its words and buttons fade in
    // (S3 review) by a length of none, never a name of none: a new animation-name plays the fade again, and a phone's result
    // faded in anew each time its sheet opened or closed. So the card and its parts carry appear everywhere, and a state
    // changes only which of them lasts 180 ms
    expect(css).toMatch(/\.studio:not\(\.studio-sheet-open\) \.export-result \{[^}]*animation-duration: 0s;/);
    expect(css).not.toMatch(/\.export-result[^{]*\{[^}]*animation: none/);
    expect(css).not.toMatch(/\.export-result[^{]*\{[^}]*animation-name/);
    expect(block(css, "  .export-result > *").trim()).toBe("animation: var(--animate-appear);\n    animation-duration: 0s;");
    expect(css).toMatch(/\.studio:not\(\.studio-sheet-open\) \.export-result > \* \{\s*animation: var\(--animate-appear\);/);
    expect(block(css, "  .studio-finder-found")).toMatch(/^\s*animation: var\(--animate-appear\);\s*$/);
    // --- plate-redesign --- from 1024 px the result stands in the notes column: the block fades in whole
    expect(block(css, "  .export-result-notes")).toContain("animation: var(--animate-appear);");
    expect(css.match(/var\(--animate-appear\)/g)?.length).toBe(5);
    // (the result's markup is tests/exportResult.test.ts's: the animation is the stylesheet's, no class of the component's)
    expect(read("src/components/simulator/studio/ExportResult.tsx")).not.toMatch(/animate-|appear/);
  });

  it("reduced motion still ends every animation and transition at once", () => {
    const reduced = block(css, "@media (prefers-reduced-motion: reduce)");
    expect(reduced).toMatch(/\*,\s*\*::before,\s*\*::after \{/);
    const all = block(reduced, "  *::after");
    for (const line of ["animation-duration: 0.01ms !important;", "animation-iteration-count: 1 !important;", "transition-duration: 0.01ms !important;"]) expect(all).toContain(line);
    // the phone's sheet does not slide at all there: a slide cut to 0.01 ms still draws its first frame, 16 px low, and that
    // frame is solid now (it was see-through, so nothing showed)
    expect(block(reduced, "  .studio-panel").trim()).toBe("animation: none !important;");
  });

  it("the stage frame still re-measures without a transition, and glides only under the open sheet", () => {
    expect(css).toMatch(/\.studio-sheet-open\[data-stage-measure\] \.stage-frame \{\s*transition: none;\s*\}/);
    expect(css).toMatch(/\.studio-sheet-open\[data-stage-measure=""\] \.stage-frame \{\s*transform: none;\s*margin-bottom: 0;\s*\}/);
    expect(css).toMatch(/\.studio-sheet-open \.stage-frame \{[^}]*transition:\s*transform 200ms var\(--ease-out\),\s*margin-bottom 200ms var\(--ease-out\);/);
  });
});

describe("the desk holds still (--- steady-desk ---)", () => {
  const sim = read("src/components/simulator/Simulator.tsx");

  it("the Found box is named for the checks and fades in by the stylesheet's rule", () => {
    expect(sim).toContain('<div className="studio-finder-found flex items-start gap-2 rounded-md border border-ok/25 bg-ok/5 px-3 py-2" data-testid="find-found">');
    expect(sim.match(/data-testid="find-found"/g)?.length).toBe(1);
  });

  it("the note over a found run is quiet text with the same words", () => {
    // --- plate-redesign --- (the phone layout) the card over the canvas is gone at every width: the note is the notes' own,
    // under the state line, beside the frame and in the notes sheet
    expect(sim).toContain('{!isRecording && !isSearching && foundHere && searchResult && <p className="stage-state-note text-xs font-medium leading-snug text-ink-3">{t("Simulator.doNotChangeSettingsWarning")}</p>}');
    for (const l of ["en", "pl", "es"]) expect(JSON.parse(read(`messages/${l}.json`)).Simulator.doNotChangeSettingsWarning.length, l).toBeGreaterThan(20);
    // (the words stay: two smoke checks quote them)
    expect(JSON.parse(read("messages/en.json")).Simulator.doNotChangeSettingsWarning).toBe("Please do not change settings during playback to ensure simulation accuracy.");
  });

  it("the strip keeps a slot for the pinned seed's dot: the dot shows and is named only while the seed is pinned", () => {
    const strip = read("src/components/simulator/studio/StageStrip.tsx");
    // --- plate-redesign --- (the phone layout) the seed is the notes' Seed row at every width (beside the frame, and in the
    // notes sheet below 1024 px): its key, then the dot, the number and New run in the value
    const seed = strip.slice(strip.indexOf('<div className="stage-fact" data-strip="seed"'), strip.indexOf('data-testid="stage-new-run">'));
    expect(seed.length).toBeGreaterThan(200);
    // (S3 review) and the number never moves with the pin: the dot's box is always there, before the number, and New run
    // always after it
    expect(seed).toContain('<span role={seed?.pinned ? "img" : undefined} aria-label={seed?.pinned ? t("studio.seedPinned") : undefined} aria-hidden={seed?.pinned ? undefined : true} className={`h-1.5 w-1.5 shrink-0 rounded-full${seed?.pinned ? " bg-ink" : ""}`} />');
    expect(seed.match(/<span /g)?.length).toBe(4);
    // (no dot that comes and goes with the pin: it moved the time and the format 14 px)
    expect(seed).not.toMatch(/\{seed\?\.pinned && </);
  });
});
