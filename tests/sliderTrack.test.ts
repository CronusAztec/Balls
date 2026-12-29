/*
 * --- panel-foot --- (round five S3.3) The wide slider track in the site's own colours (src/components/simulator/
 * unlimitedSlider.tsx, trackStyle()). Wide sliders is on by default, so this track is the one most sliders show. It drew its
 * empty part in #27272a and everything past the comfort range in a brown (#3f2a12), on every slider all the time: a warning
 * colour with nothing to warn about. Now: the panel's surface token for the empty track, the ink for the fill, a 1 px tick
 * where the comfort range ends, and amber only where the thumb is past that end.
 */
import { describe, expect, it } from "vitest";
import { LINEAR_SPAN, SLIDER_SPAN } from "@/lib/unlimited";
import { WIDE_TRACK_AMBER, trackStyle } from "@/components/simulator/unlimitedSlider";

const HEX = /#[0-9a-f]{3,8}\b/i;
/** The colour stops of the track's gradient, in order (a colour, then its positions). */
const stops = (background: string) => {
  const body = background.slice(background.indexOf("(") + 1, background.lastIndexOf(")"));
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "(") depth++;
    else if (body[i] === ")") depth--;
    else if (body[i] === "," && depth === 0) {
      parts.push(body.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(body.slice(from).trim());
  return parts.slice(1); // (the first part is the direction)
};
/** A stop's colour: a `var(…)` whole, else the word before its position. */
const colourOf = (stop: string) => (stop.startsWith("var(") ? stop.slice(0, stop.indexOf(")") + 1) : stop.split(" ")[0]);

describe("the wide slider track (--- panel-foot ---)", () => {
  it("inside the usual range it names no raw colour: the ink up to the thumb, the panel's surface after it, a tick at the range's end", () => {
    for (const pos of [0, 1, LINEAR_SPAN / 4, LINEAR_SPAN / 2, LINEAR_SPAN - 1, LINEAR_SPAN]) {
      const style = trackStyle(pos);
      expect(style.background, String(pos)).not.toMatch(HEX);
      expect(style.accentColor).toBe("var(--color-ink)");
      expect(style.background).toMatch(/^linear-gradient\(to right, var\(--color-ink\) 0%, var\(--color-ink\) [\d.]+%, var\(--color-surface-3\) [\d.]+%/);
      expect(style.background).toMatch(/var\(--color-surface-3\) 100%\)$/);
      expect(style.background).not.toContain(WIDE_TRACK_AMBER);
    }
    // the comfort range's end: a 1 px tick in the hairline's colour on the empty track, at the very place the range ends
    const normal = (LINEAR_SPAN / SLIDER_SPAN) * 100;
    const at = trackStyle(LINEAR_SPAN / 2).background;
    expect(at).toContain(`var(--color-line-strong) ${normal}%, var(--color-line-strong) calc(${normal}% + 1px), var(--color-surface-3) calc(${normal}% + 1px)`);
    // (once the fill reaches the end, the fill marks it and the tick is not drawn)
    expect(trackStyle(LINEAR_SPAN).background).not.toContain("--color-line-strong");
  });

  it("past the usual range amber runs from the range's end to the thumb, and only there; the rest stays on the tokens", () => {
    const normal = (LINEAR_SPAN / SLIDER_SPAN) * 100;
    for (const pos of [LINEAR_SPAN + 1, (LINEAR_SPAN + SLIDER_SPAN) / 2, SLIDER_SPAN]) {
      const pct = (pos / SLIDER_SPAN) * 100;
      const bg = trackStyle(pos).background;
      expect(bg, String(pos)).toContain(`var(--color-ink) ${normal}%, ${WIDE_TRACK_AMBER} ${normal}%, ${WIDE_TRACK_AMBER} ${pct}%, var(--color-surface-3) ${pct}%`);
      // --- plate-redesign --- no raw colour at all: the amber is the ground's own warning token, the ink before it
      expect(bg, String(pos)).not.toMatch(HEX);
      const filled = stops(bg).map(colourOf).filter((c) => c !== "var(--color-surface-3)");
      expect(new Set(filled), String(pos)).toEqual(new Set(["var(--color-ink)", WIDE_TRACK_AMBER]));
      expect(bg).not.toContain("--color-line-strong");
    }
    expect(WIDE_TRACK_AMBER).toBe("var(--color-warn)");
  });

  it("the old track colours are gone from the slider's file", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const src = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/unlimitedSlider.tsx"), "utf8");
    expect(src).not.toMatch(/#27272a|#3f2a12/i);
  });
});
