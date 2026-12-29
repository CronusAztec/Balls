import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { MODE_IDS } from "@/lib/physics/types";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- canvas-label --- --- stage-edge --- The stage has a name, and its background reaches the canvas' edge (round three, M1.3).
 *
 * - A screen reader meets the stage as an image named with the mode's name and its one-liner (Modes.<id>.name and
 *   Modes.<id>.description, in the page's language), not as an unnamed canvas. Both visible canvases carry the role and the
 *   label: the studio's own (Canvas.tsx) and a split-screen race's stage (splitScreenCanvas.tsx). A hidden canvas never does:
 *   the fast export's instance and a race's arenas are offline, and Canvas.tsx gives an offline canvas neither.
 * - The flat background is filled over the whole backing store in device px, on both canvases. The world is drawn at a scale
 *   and can end a fraction of a pixel short of the canvas; a column no frame paints collects the live watermark as white
 *   specks (the core-every-mode smoke block measures the pixels at 1366 × 768).
 *
 * Source pins: the canvases are React components with an animation loop, drawn in a browser by the smoke suite.
 */

const ROOT = path.join(__dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");
const strip = (src: string) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
/** Every `<canvas … />` element of a source file (comments stripped), attributes included. */
const canvasElements = (src: string) => [...strip(src).matchAll(/<canvas\b[\s\S]*?\/>/g)].map((m) => m[0]);

const CANVAS = "src/components/simulator/Canvas.tsx";
const STAGE = "src/components/simulator/splitScreenCanvas.tsx";
const FAST = "src/components/simulator/fastRenderCanvas.tsx";
const PAGE = "src/components/simulator/Simulator.tsx";

describe("the stage's name: both visible canvases are an image with a label, an offline canvas has none", () => {
  it("CanvasProps has an optional stageLabel, empty by default", () => {
    const src = strip(read(CANVAS));
    const props = src.slice(src.indexOf("export interface CanvasProps {"), src.indexOf("function outerWallRadius("));
    expect(props).toMatch(/\n  stageLabel\?: string;\n/);
    expect(src).toMatch(/\n    stageLabel = "",\s*\n/);
  });

  it("the studio's canvas: role img and aria-label only with a label and never offline", () => {
    const elements = canvasElements(read(CANVAS));
    expect(elements).toHaveLength(1);
    const el = elements[0];
    expect(el).toContain('role={stageLabel && !offline ? "img" : undefined}');
    expect(el).toContain("aria-label={stageLabel && !offline ? stageLabel : undefined}");
    // one role and one label, both behind the same two conditions: no second, unconditional attribute
    expect(el.match(/\brole=/g)).toHaveLength(1);
    expect(el.match(/\baria-label=/g)).toHaveLength(1);
    expect(el).not.toMatch(/aria-hidden|aria-labelledby|\btitle=/);
    // the offline canvas is the hidden one
    expect(el).toContain('display: offline ? "none" : "block"');
  });

  it("a split-screen race: the stage's canvas takes the page's label, its arenas are offline instances", () => {
    const src = read(STAGE);
    const elements = canvasElements(src);
    expect(elements).toHaveLength(1);
    const el = elements[0];
    expect(el).toContain('data-testid="split-screen-canvas"');
    expect(el).toContain('role={props.stageLabel ? "img" : undefined}');
    expect(el).toContain("aria-label={props.stageLabel || undefined}");
    expect(el).toContain('display: "block"');
    // every arena is the inner canvas with a driver: offline, so without a role or a label whatever props it is handed
    const arenas = [...strip(src).matchAll(/<Inner\b[\s\S]*?\/>/g)].map((m) => m[0]);
    expect(arenas).toHaveLength(2); // the single canvas (one engine) and the arena
    expect(arenas[0]).toBe("<Inner {...props} ref={ref} />");
    expect(arenas[1]).toMatch(/\{\.\.\.props\}[\s\S]*offline=\{driver\}/);
    expect(arenas[1]).not.toMatch(/stageLabel|role=|aria-label/);
  });

  it("the fast export's hidden instance is offline too", () => {
    const src = strip(read(FAST));
    const instances = [...src.matchAll(/<Inner\b[\s\S]*?\/>/g)].map((m) => m[0]);
    expect(instances).toHaveLength(2);
    const hidden = instances.find((i) => i.includes("{...frozen}"));
    expect(hidden).toMatch(/offline=\{job\.driver\}/);
    expect(hidden).not.toMatch(/stageLabel|role=|aria-label/);
    expect(src).not.toMatch(/<canvas\b/); // no canvas element of its own
  });

  // --- lab-stage-name --- (round four M3.3) a Mode Lab game is named by its own name and one-liner (lib/labGame.ts stageWordsKey:
  // the mode's words otherwise, as before; tests/labGame.test.ts holds the keys it picks)
  it("the page names the stage with the mode's name and one-liner: the Canvas call's last prop", () => {
    const src = read(PAGE);
    // --- plate-redesign --- (the canvas sits in the stage's world box, which closes after the call; the frame's own layer follows it)
    const from = src.indexOf("            <Canvas\n");
    const to = src.indexOf("          </div>\n          {/* --- plate-redesign --- what the clip has round the canvas' picture");
    expect(from).toBeGreaterThan(0);
    expect(to).toBeGreaterThan(from);
    const call = strip(src.slice(from, to));
    const props = call.split("\n").map((l) => l.trim()).filter(Boolean);
    expect(props[0]).toBe("<Canvas");
    expect(props[props.length - 3]).toBe("stageLabel={`${t(`${stageWordsKey(s, t.has)}.name`)}. ${t(`${stageWordsKey(s, t.has)}.description`)}`}");
    expect(props.slice(-2)).toEqual(["/>", ")}"]);
    expect(call.match(/stageLabel=/g)).toHaveLength(1);
  });

  it("every mode has a name and a one-liner in en, pl and es, with no argument to fill in", () => {
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      const modes = messages.Modes as unknown as Record<string, { name?: string; description?: string } | string>;
      for (const id of MODE_IDS) {
        const mode = modes[id];
        expect(typeof mode, `${locale} Modes.${id}`).toBe("object");
        const { name, description } = mode as { name?: string; description?: string };
        expect(name?.trim(), `${locale} Modes.${id}.name`).toBeTruthy();
        expect(description?.trim(), `${locale} Modes.${id}.description`).toBeTruthy();
        // the label is `${name}. ${description}`: a name that ends a sentence itself, or an ICU argument, would break it
        expect(name, `${locale} Modes.${id}.name`).not.toMatch(/[.{}<>]\s*$|[{}<>]/);
        expect(description, `${locale} Modes.${id}.description`).not.toMatch(/[{}<>]/);
      }
    }
  });
});

describe("the stage's edge: the flat background covers the whole backing store on both canvases", () => {
  it("the studio's canvas fills canvas.width × canvas.height device px under the identity transform, before the themed background", () => {
    const src = strip(read(CANVAS));
    expect(src).toMatch(/ctx\.fillStyle = p\.backgroundColor;\s*ctx\.save\(\);\s*ctx\.setTransform\(1, 0, 0, 1, 0, 0\);\s*ctx\.fillRect\(0, 0, canvas\.width, canvas\.height\);\s*ctx\.restore\(\);\s*const size = sizeRef\.current;/);
    // the world-px fill that stopped short is gone
    expect(src).not.toMatch(/fillRect\(0, 0, Math\.max\(canvas\.width/);
    expect(src).not.toMatch(/Math\.max\(canvas\.(width|height), sizeRef\.current\.(width|height)\)/);
    // and the gradient or picture is still painted after it, over the world
    const at = src.indexOf("ctx.fillRect(0, 0, canvas.width, canvas.height);");
    expect(src.indexOf("bgPainter().paint(ctx, size.width, size.height, backgroundLook(), scale)")).toBeGreaterThan(at);
  });

  it("the split-screen stage fills in device px before it sets its scale, once a frame", () => {
    const src = strip(read(STAGE));
    expect(src).toMatch(
      /ctx\.setTransform\(1, 0, 0, 1, 0, 0\);\s*ctx\.fillStyle = p\.backgroundColor \?\? "#0a0a0a";\s*ctx\.fillRect\(0, 0, canvas\.width, canvas\.height\);\s*ctx\.setTransform\(dpr, 0, 0, dpr, 0, 0\);\s*liveHud\.reset\(dpr\);\s*painter\.paint\(ctx, W, H, lookOf\(p, bgImageRef\.current\), dpr\);/,
    );
    expect(src).not.toMatch(/fillRect\(0, 0, W, H\)/);
    expect(src.match(/ctx\.setTransform\(/g)).toHaveLength(2);
  });
});
