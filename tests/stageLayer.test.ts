/*
 * --- plate-redesign --- The layer over the stage's frame (src/components/simulator/stageLayer.ts): the clip's ground in the
 * frame's bars and its head block in the bar above the picture, before, during and after a recording, with nothing of it in
 * the canvas a recorder copies.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyHead, headPlace, headStage, type HeadFrame } from "@/lib/recording/headBlock";
import { barHead, headKey, StageLayer, type LayerFrame } from "@/components/simulator/stageLayer";
import { shrunkCrop } from "@/components/simulator/shrinkStage";
import { FlStagePainter } from "@/components/simulator/fightLeague/stage";
import { STAGE_PALETTES } from "@/components/simulator/fightLeague/palette";
import { drawsOf, fakeCanvas, type FakeCanvas } from "./fakeCanvas";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
const ink = emptyHead().ink;
const head = (over: Partial<HeadFrame> = {}): HeadFrame => ({ ...emptyHead(), hook: "Can it escape?", counter: { value: "7", unit: "/ 7", label: "rings" }, ...over });

/** A canvas in the page: its box in CSS px, and the open sheet round it when asked. */
function placed(box: { left: number; top: number; width: number; height: number }, sheet = { open: false }): FakeCanvas {
  const canvas = fakeCanvas(box.width, box.height);
  return Object.assign(canvas, {
    getBoundingClientRect: () => ({ ...box, right: box.left + box.width, bottom: box.top + box.height }),
    closest: (selector: string) => (selector === ".studio-sheet-open" && sheet.open ? {} : null),
  });
}

let watchers: (() => void)[] = [];
beforeEach(() => {
  watchers = [];
  vi.stubGlobal("window", { devicePixelRatio: 2, addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(call: () => void) {
        watchers.push(call);
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

/** A 9:16 frame 450 px wide on a phone, with the world's square in its middle. */
function phoneFrame(sheet = { open: false }) {
  const layer = placed({ left: 10, top: 20, width: 450, height: 800 }, sheet);
  const source = placed({ left: 10, top: 195, width: 450, height: 450 }, sheet);
  source.width = 900;
  source.height = 900;
  return { layer, source, stage: new StageLayer(layer as unknown as HTMLCanvasElement, source as unknown as HTMLCanvasElement) };
}
const grounds: unknown[][] = [];
const frame = (over: Partial<LayerFrame> = {}): LayerFrame => ({ head: head(), strip: null, worldWidth: 450, ground: (_c, w, h, crop) => grounds.push([w, h, crop]), groundKey: "a", groundImage: null, faces: true, ...over });
beforeEach(() => void (grounds.length = 0));

describe("the layer over the stage's frame", () => {
  it("holds the head block where the clip has it, at the clip's size", () => {
    const { layer, source, stage } = phoneFrame();
    expect(stage.hasBar()).toBe(true);
    expect([layer.width, layer.height]).toEqual([900, 1600]);
    const at = barHead({ x: 0, y: 350, width: 900, height: 900 })!;
    const clip = headPlace(900, 1600).geometry;
    for (const key of ["k", "x0", "x1", "base"] as const) expect(at[key], key).toBeCloseTo(clip[key], 9);
    stage.paint(frame());
    const words = layer.ctx.calls.filter((c) => c.name === "fillText").map((c) => c.args[0]);
    expect(words.join(" ")).toContain("Can it escape?");
    expect(words).toContain("7");
    // every word lies in the bar above the picture, and the picture itself is never touched
    for (const c of layer.ctx.calls.filter((c) => c.name === "fillText")) expect(c.args[2] as number, String(c.args[0])).toBeLessThan(350);
    expect(drawsOf(layer.ctx)).toEqual([]);
    expect(source.ctx.calls).toEqual([]);
  });

  it("paints the bars as an export's, round the picture alone", () => {
    const { layer, stage } = phoneFrame();
    stage.paint(frame({ head: null }));
    expect(grounds).toEqual([[900, 1600, shrunkCrop(900, 900, 0, 350, 1)]]);
    expect(layer.ctx.calls.filter((c) => c.name === "rect").map((c) => c.args)).toEqual([[0, 0, 900, 1600], [0, 350, 900, 900]]);
    expect(layer.ctx.calls.find((c) => c.name === "clip")!.args).toEqual(["evenodd"]);
  });

  it("is drawn again only when its words, its ground, its faces or its size change", () => {
    const { stage } = phoneFrame();
    stage.paint(frame());
    stage.paint(frame());
    expect(grounds).toHaveLength(1);
    stage.paint(frame({ head: head({ counter: { value: "6", unit: "/ 7", label: "rings" } }) }));
    stage.paint(frame({ groundKey: "b" }));
    stage.paint(frame({ groundKey: "b", faces: false }));
    expect(grounds).toHaveLength(4);
    for (const call of watchers) call();
    stage.paint(frame({ groundKey: "b", faces: false }));
    expect(grounds).toHaveLength(5);
  });

  it("shows a recorder's canvas smaller under the strip where the frame has no such bar, as the stage showed it before", () => {
    const layer = placed({ left: 0, top: 0, width: 450, height: 450 });
    const source = placed({ left: 0, top: 0, width: 450, height: 450 });
    const stage = new StageLayer(layer as unknown as HTMLCanvasElement, source as unknown as HTMLCanvasElement);
    expect(stage.hasBar()).toBe(false);
    const strip = headStage(450, 450, 450, 225)!;
    stage.paint(frame({ strip }));
    const [, sx, sy, sw, sh, x, y, w, h] = drawsOf(layer.ctx, source)[0].args as number[];
    expect([sx, sy, sw, sh]).toEqual([0, 0, 450, 450]);
    expect(w).toBe(Math.round(900 * strip.shrink));
    expect(y + h).toBe(900);
    expect(x + w / 2).toBeCloseTo(450, 0);
    // a view follows the canvas on every frame
    stage.paint(frame({ strip }));
    expect(drawsOf(layer.ctx, source)).toHaveLength(2);
    // and is gone with the recording: the canvas is in sight again
    stage.paint(frame());
    expect(drawsOf(layer.ctx, source)).toHaveLength(2);
    expect(source.ctx.calls).toEqual([]);
  });

  it("leaves the bar to nobody while the open sheet shows the world's square alone", () => {
    const sheet = { open: false };
    const { stage } = phoneFrame(sheet);
    expect(stage.hasBar()).toBe(true);
    sheet.open = true;
    expect(stage.hasBar()).toBe(false);
  });

  it("follows a format picked in the open sheet, whose frame is seen scaled down", () => {
    const sheet = { open: false };
    const { layer, source, stage } = phoneFrame(sheet);
    stage.paint(frame({ head: null }));
    // the sheet opens (the frame at half its size), then the frame turns square and the picture fills it
    sheet.open = true;
    const box = { left: 100, top: 20, width: 225, height: 225, right: 325, bottom: 245 };
    for (const c of [layer, source]) Object.assign(c, { getBoundingClientRect: () => box, offsetWidth: 450 });
    for (const call of watchers) call();
    stage.paint(frame({ head: null }));
    expect([layer.width, layer.height]).toEqual([900, 900]);
    expect(layer.ctx.calls.filter((c) => c.name === "rect").map((c) => c.args).slice(-2)).toEqual([[0, 0, 900, 900], [0, 0, 900, 900]]);
    // the sheet closes: the place is read again at full size, without a resize
    sheet.open = false;
    const whole = { left: 10, top: 20, width: 450.4, height: 450.4, right: 460.4, bottom: 470.4 };
    for (const c of [layer, source]) Object.assign(c, { getBoundingClientRect: () => whole });
    stage.paint(frame({ head: null }));
    expect([layer.width, layer.height]).toEqual([901, 901]);
  });

  it("knows the page's background picture as an object, never by its address", () => {
    const { stage } = phoneFrame();
    const picture = {};
    stage.paint(frame({ groundImage: picture }));
    stage.paint(frame({ groundImage: picture }));
    expect(grounds).toHaveLength(1);
    stage.paint(frame({ groundImage: {} }));
    expect(grounds).toHaveLength(2);
    // (a visitor's picture is a data: URL, megabytes long: no part of a key that every frame builds)
    for (const file of ["Canvas.tsx", "splitScreenCanvas.tsx"]) expect(read(`src/components/simulator/${file}`), file).not.toMatch(/image\?\.src/);
  });

  it("keeps Fight League's bars for the page's frame and a recording's side by side", () => {
    let made = 0;
    vi.stubGlobal("document", { createElement: () => (made++, fakeCanvas()) });
    const painter = new FlStagePainter();
    const out = fakeCanvas(1080, 1920).ctx as unknown as CanvasRenderingContext2D;
    const paint = (w: number, h: number) => painter.paintExport(out, STAGE_PALETTES.night, w, h);
    paint(1080, 1920);
    paint(794, 1412);
    const first = made;
    expect(first).toBeGreaterThan(1);
    for (let i = 0; i < 10; i++) {
      paint(1080, 1920);
      paint(794, 1412);
    }
    expect(made).toBe(first);
  });

  it("names every part of a head block in its key", () => {
    const base = headKey(head());
    for (const over of [{ hook: "a" }, { hookParts: [{ text: "Thor", swatch: "#b3b7c1" }] }, { hookParts: [{ text: "Thor", swatch: "#ff5a36" }] }, { hookAlpha: 0.5 }, { sub: "s" }, { counter: null }, { reserve: "00" }, { note: "n" }, { verdict: { text: "Out." } }, { tick: 1 }, { locale: "pl" }, { ink: { ...ink, text: "#000000" } }] as Partial<HeadFrame>[]) expect(headKey(head(over)), Object.keys(over)[0]).not.toBe(base);
    expect(headKey(null)).toBe("");
  });

  it("is a sibling of the canvas, hidden from a screen reader and a pointer, and shares no pixel with a recording", () => {
    const page = read("src/components/simulator/Simulator.tsx");
    expect(page).toMatch(/<canvas ref=\{stageLayerRef\} className="pointer-events-none [^"]*" aria-hidden="true" data-testid="stage-layer" \/>/);
    expect(page).toContain("stageLayer={stageLayerRef}");
    for (const file of ["Canvas.tsx", "splitScreenCanvas.tsx"]) {
      const text = read(`src/components/simulator/${file}`);
      const paint = text.indexOf("frameLayer.paint(");
      expect(paint, file).toBeGreaterThan(text.indexOf("stampLiveFrame("));
      expect(text, file).toContain("frameLayer?.dispose();");
    }
    // a recording draws no head block into the canvas: the compositor has it, and the layer shows it
    const canvas = read("src/components/simulator/Canvas.tsx");
    expect(canvas).toContain("const stage = !recordingRef.current && !headOff ? strip : null;");
    expect(canvas).toContain("if (!stage) stripView = strip;");
  });
});
