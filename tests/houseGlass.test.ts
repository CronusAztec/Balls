import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { HOUSE_PANE, drawGlassOverlay, drawGlassShards, drawGlassWorld, housePaneFill, type GlassRenderOptions } from "@/components/simulator/glassRenderer";
import { houseMargin } from "@/components/simulator/houseView";
import { DEFAULT_MERGE_RING_LABELS, HOUSE_MERGE, MergeRingLayer, mergeRingHouseTier, type MergeRingRenderOptions } from "@/components/simulator/mergeRingRenderer";
import { PERFECT_FIT_ENGLISH, PF_HOUSE, PerfectFitLayer, perfectFitHouseColor, perfectFitHouseState, perfectFitTurnSec } from "@/components/simulator/perfectFitRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { HOUSE_SPIRAL_POINTS, DEFAULT_SPIRAL_GLASS_LABELS, HOUSE_GLASS, HOUSE_SPIRAL_BALLS, SpiralGlassLayer, houseGlassFill, spiralGlassHouseBall, spiralHouseView, type SpiralGlassRenderOptions } from "@/components/simulator/spiralGlassRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipHair, clipLine, clipMix, clipRamp } from "@/lib/clipLook";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { puzzleAt } from "@/lib/simulation/polyominoPlan";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- Merge Ring, Perfect Fit, Spiral Glass and Glass Smash in the house look (mergeRingRenderer.ts,
 * perfectFitRenderer.ts, spiralGlassRenderer.ts, glassRenderer.ts): flat shapes of the look's two weights in its own
 * colours, the mode's count in the head block, and nothing that glows, no HUD of the mode's own and no gradient. In every
 * other look the renderers draw what they drew, in the shared type and in sentence case. The runs are the engine's own,
 * on the pages' start looks.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const LOCALES = ["en", "pl", "es"] as const;
const messages = Object.fromEntries(LOCALES.map((locale) => [locale, JSON.parse(read(`messages/${locale}.json`)) as Record<string, Record<string, string>>]));
const WORLD = { width: 450, height: 800 } as const;
const START = {
  mergeRing: "mode=mergeRing&mri=0.4&mrs=3&mrg=3",
  perfectFit: "mode=perfectFit",
  spiralGlass: "mode=spiralGlass&sgh=1",
  glass: "mode=glass&g=500&gll=1",
} as const;
const FILES = ["mergeRingRenderer.ts", "perfectFitRenderer.ts", "spiralGlassRenderer.ts", "glassRenderer.ts"] as const;

function engineOf(mode: keyof typeof START, seed = 2, query: string = START[mode]) {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, WORLD as never), mode, modeSettingsOfSettings(s), seed);
}
const step = (e: ReturnType<typeof engineOf>, until: () => boolean, max = 60 * 60) => {
  for (let k = 0; k < max && !until(); k++) e.update(1000 / 60, 0);
  return until();
};

interface Drawn {
  name: string;
  args: unknown[];
  stroke: unknown;
  fill: unknown;
  alpha: number;
  width: number;
  font: string;
  blur: number;
}

/** A fake canvas whose drawing calls remember the state they were made with. */
function recorder(side = 1080): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}
const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
/** Nothing in a house frame glows, and no gradient is made. */
const flat = (ctx: FakeContext, drawn: Drawn[]) => drawn.every((d) => d.blur === 0) && !ctx.calls.some((c) => /Gradient/.test(c.name));
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText");
/** A colour of the look: a hex, or one of the look's colours with an alpha. No hsl and no named colour. */
const ofTheLook = (value: unknown) => typeof value === "string" && /^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/.test(value);
const HEX = /^#[0-9a-f]{6}$/;

afterEach(() => endHouse());

describe("the four modes are of the house look, whole", () => {
  it("are in the list, each with a hook in en, pl and es and the words of its counter and verdict", () => {
    for (const mode of Object.keys(START)) expect(HOUSE_MODES, mode).toContain(mode);
    for (const locale of LOCALES) {
      const m = messages[locale];
      for (const mode of Object.keys(START)) expect(m.ClipHooks[mode], `${locale} ClipHooks.${mode}`).toMatch(/[?.]$/);
      for (const [space, key] of [
        ["MergeRing", "canvasTopTier"],
        ["MergeRing", "canvasMergesLabel"],
        ["SpiralGlass", "canvasTilesLeft"],
        ["Simulator", "canvasGlassPanes"],
        ["PerfectFit", "canvasPiecesIn"],
        ["PerfectFit", "canvasLinesLabel"],
      ] as const) {
        // (a label under a numeral: lower case, no full stop)
        expect(m[space][key], `${locale} ${space}.${key}`).toMatch(/^\p{Ll}[\p{L} ]+$/u);
      }
      // (a verdict: sentence case with its full stop; the door's sign and a stage: sentence case)
      for (const [space, key] of [
        ["MergeRing", "canvasFinal"],
        ["MergeRing", "canvasOverflow"],
        ["SpiralGlass", "canvasCleared"],
        ["SpiralGlass", "canvasTimeout"],
        ["PerfectFit", "canvasFits"],
        ["Simulator", "canvasGlassHomeTitle"],
      ] as const) {
        expect(m[space][key], `${locale} ${space}.${key}`).toMatch(/^\p{Lu}[\p{Ll}' ]+\.$/u);
      }
      for (const [space, key] of [
        ["MergeRing", "canvasTitle"],
        ["MergeRing", "canvasMerges"],
        ["MergeRing", "canvasTop"],
        ["SpiralGlass", "canvasTitle"],
        ["SpiralGlass", "canvasTiles"],
        ["Simulator", "canvasGlassStage"],
        ["Simulator", "canvasGlassHome"],
      ] as const) {
        const words = m[space][key].replace(/\[[a-z]+\]/g, "");
        expect(words, `${locale} ${space}.${key}`).not.toMatch(/\p{Lu}{2}/u);
      }
    }
    // the fallbacks say the same as the English messages
    const en = messages.en;
    expect([DEFAULT_MERGE_RING_LABELS.title, DEFAULT_MERGE_RING_LABELS.finalTitle, DEFAULT_MERGE_RING_LABELS.overflowTitle, DEFAULT_MERGE_RING_LABELS.topTier, DEFAULT_MERGE_RING_LABELS.mergesLabel]).toEqual([en.MergeRing.canvasTitle, en.MergeRing.canvasFinal, en.MergeRing.canvasOverflow, en.MergeRing.canvasTopTier, en.MergeRing.canvasMergesLabel]);
    expect([DEFAULT_SPIRAL_GLASS_LABELS.title, DEFAULT_SPIRAL_GLASS_LABELS.clearedTitle, DEFAULT_SPIRAL_GLASS_LABELS.timeoutTitle, DEFAULT_SPIRAL_GLASS_LABELS.tilesLeft]).toEqual([en.SpiralGlass.canvasTitle, en.SpiralGlass.canvasCleared, en.SpiralGlass.canvasTimeout, en.SpiralGlass.canvasTilesLeft]);
    expect([PERFECT_FIT_ENGLISH.piecesIn, PERFECT_FIT_ENGLISH.linesLabel, PERFECT_FIT_ENGLISH.fits]).toEqual([en.PerfectFit.canvasPiecesIn, en.PerfectFit.canvasLinesLabel, en.PerfectFit.canvasFits]);
    expect(canvasSource).toContain("glassStage: (n) => `Stage ${n}`,");
    expect(canvasSource).toContain(`glassHome: "${en.Simulator.canvasGlassHome}",`);
    expect(canvasSource).toContain(`glassPanes: "${en.Simulator.canvasGlassPanes}",`);
    expect(en.Simulator.canvasGlassStage).toBe("Stage [n]");
  });

  it("hands each count to the head block and each ending to the verdict, in the canvas", () => {
    // Merge Ring: the top tier of the tiers while it runs, the merges under "Final form.", the tier reached under "Overflow."
    expect(canvasSource).toMatch(/const top: HeadCounter = \{ value: String\(Math\.max\(1, [^)]*\)\), unit: `\/ \$\{[^}]*\}`, label: /);
    expect(canvasSource).toMatch(/else if \(!replay\) handCounter\(top\)/);
    // Spiral Glass: the tiles left of the tiles
    expect(canvasSource).toMatch(/spiralGlassView && house && !replay && p\.sgHud\) handCounter\(/);
    // Glass Smash: the panes smashed, and the same count under "Home."
    expect(canvasSource).toMatch(/if \(glassView\.homeReached\) houseResult = panes;\s*else if \(!replay\) handCounter\(panes\);/);
    // Perfect Fit: the pieces in the box of its pieces (or the lines cleared), and "It fits." while a full box stands
    expect(canvasSource).toMatch(/if \(fit\.fits\) handVerdict\(PF\.fits \?\? PERFECT_FIT_ENGLISH\.fits!, count\);\s*else handCounter\(count\);/);
    // the balls take the look's colours at draw time: the modes' own colours stay what the engine decided
    expect(canvasSource).toMatch(/house && spiralGlassView \? spiralGlassHouseBall\(index\)/);
    expect(canvasSource).toMatch(/house && mergeRingView && mergeRingLayer\.houseBallColor\(mergeRingView, ball\)/);
    // a merge is the mode's own ring and ticks: no core shards over the balls
    expect(canvasSource).toMatch(/for \(const part of engine\.getParticles\(\)\) \{[\s\S]{0,1200}if \(house && mergeRingView\) break;/);
    // Perfect Fit's anchor ball is not drawn, so it leaves no last line, no tail and no launch ring
    expect(canvasSource).toMatch(/balls\.length === 1 && !pfView \/\* [^*]* \*\/\) noteClipPath\(/);
    expect(canvasSource).toMatch(/if \(launch && houseLook && !pfView \/\* [^*]* \*\/\) \{/);
  });

  it("sets every word of the four renderers in the shared type: no system face in any look", () => {
    for (const file of FILES) expect(read(`src/components/simulator/${file}`), file).not.toMatch(/px sans-serif|px system-ui|px Arial/);
  });
});

describe("Merge Ring in the house look", () => {
  const opts: MergeRingRenderOptions = { wallAlpha: (a) => `rgba(233, 231, 224, ${a})`, wallThickness: 8, showWallGlow: false, darkBodies: true };

  it("colours the tiers on the ramp, first tier to final form, the same on every seed", () => {
    expect(mergeRingHouseTier(1, 11)).toBe(clipRamp(0));
    expect(mergeRingHouseTier(11, 11)).toBe(clipRamp(1));
    expect(clipRamp(0)).toBe(CLIP.vermilion);
    expect(clipRamp(1)).toBe(CLIP.bone);
    const tiers = Array.from({ length: 11 }, (_, i) => mergeRingHouseTier(i + 1, 11));
    for (const c of tiers) expect(c).toMatch(HEX);
    expect(new Set(tiers).size).toBe(11);
    // (a tier outside the ladder is its nearest end, and one tier is the final form)
    expect(mergeRingHouseTier(0, 11)).toBe(tiers[0]);
    expect(mergeRingHouseTier(40, 11)).toBe(tiers[10]);
  });

  it("draws a bone rim open at the chute, flat merges and no HUD of its own", () => {
    const e = engineOf("mergeRing");
    const layer = new MergeRingLayer();
    expect(step(e, () => e.getMergeRingView().merges >= 3)).toBe(true);
    const view = e.getMergeRingView();
    const h = beginHouse(1080);
    const { ctx, g, drawn } = recorder();
    layer.drawWorld(g, view, opts);
    layer.drawBodies(g, view, e.getBalls(), opts);
    layer.drawEffects(g, view);
    layer.drawOverlay(g, view, DEFAULT_MERGE_RING_LABELS, 0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    expect(texts(drawn)).toEqual([]);
    expect(ctx.calls.some((c) => c.name === "drawImage")).toBe(false); // (no cached rim, no ladder, no text sprite)
    const rim = drawn.find((d) => d.name === "stroke")!;
    expect([rim.stroke, rim.width]).toEqual([h.color, h.line]);
    for (const d of drawn) expect(ofTheLook(d.name === "stroke" || d.name === "strokeRect" ? d.stroke : d.fill), JSON.stringify(d)).toBe(true);
    // a ball's colour is its tier's on the ramp
    for (const ball of e.getBalls()) {
      const c = layer.houseBallColor(view, ball);
      if (c !== null) expect(c).toMatch(HEX);
    }
    expect(e.getBalls().some((ball) => layer.houseBallColor(view, ball) !== null)).toBe(true);
    expect(HOUSE_MERGE.pieces).toBeGreaterThanOrEqual(6);
    // (a merge's ring opens past the ball that came out and stops short of the pile: three at once are three small rings)
    expect(HOUSE_MERGE.widen).toBeGreaterThan(1.2);
    expect(HOUSE_MERGE.widen).toBeLessThan(HOUSE_MERGE.reach);
  });

  it("warns of the overflow with one vermilion line across the opening, heavier as the risk grows", () => {
    const e = engineOf("mergeRing", 47); // (the page's start look: seed 47 overflows, tests/mergeRingStaged.test.ts)
    const layer = new MergeRingLayer();
    expect(step(e, () => e.getMergeRingView().risk > 0.5 || e.getMergeRingView().overflowMs >= 0, 60 * 120)).toBe(true);
    const view = e.getMergeRingView();
    beginHouse(1080);
    const { ctx, g, drawn } = recorder();
    layer.drawEffects(g, view);
    expect(flat(ctx, drawn)).toBe(true);
    const warning = drawn.filter((d) => d.name === "stroke" && d.stroke === CLIP.vermilion);
    expect(warning.length).toBeGreaterThanOrEqual(1);
    expect(texts(drawn)).toEqual([]);
    endHouse();
    // in every other look the warning is what it was
    const old = recorder();
    layer.drawEffects(old.g, view);
    expect(old.drawn.some((d) => d.stroke === CLIP.vermilion)).toBe(false);
  });

  it("draws what it drew in every other look", () => {
    const e = engineOf("mergeRing");
    const layer = new MergeRingLayer();
    step(e, () => e.getMergeRingView().merges >= 3);
    const { g, drawn } = recorder();
    layer.drawOverlay(g, e.getMergeRingView(), DEFAULT_MERGE_RING_LABELS, 0);
    // (the HUD's words, drawn or through their sprites)
    expect(texts(drawn).length + (g as unknown as FakeContext).calls.filter((c) => c.name === "drawImage").length).toBeGreaterThan(0);
  });
});

describe("Spiral Glass in the house look", () => {
  const opts: SpiralGlassRenderOptions = { wallAlpha: (a) => `rgba(233, 231, 224, ${a})`, wallThickness: 8, showWallGlow: false };

  it("keeps the glass dim and bone, in kept steps, and the balls on the ramp", () => {
    const h = beginHouse(1080);
    expect(houseGlassFill(h, 2, 2)).toBe(clipMix(h.ground, h.color, HOUSE_GLASS.whole));
    expect(houseGlassFill(h, 1, 1)).toBe(houseGlassFill(h, 3, 3));
    for (let hp = 1; hp <= 6; hp++) expect(houseGlassFill(h, hp, 6)).toMatch(HEX);
    expect(new Set(Array.from({ length: 60 }, (_, i) => houseGlassFill(h, i + 1, 60))).size).toBeLessThanOrEqual(HOUSE_GLASS.steps + 1);
    // (glass nearly gone is dimmer than whole glass, never the ground itself)
    expect(houseGlassFill(h, 1, 6)).not.toBe(houseGlassFill(h, 6, 6));
    expect(houseGlassFill(h, 1, 6)).not.toBe(h.ground);
    expect(spiralGlassHouseBall(0)).toBe(clipRamp(0));
    expect(spiralGlassHouseBall(HOUSE_SPIRAL_BALLS - 1)).toBe(clipRamp(1));
    expect(spiralGlassHouseBall(HOUSE_SPIRAL_BALLS)).toBe(spiralGlassHouseBall(0));
    expect(new Set(Array.from({ length: 40 }, (_, i) => spiralGlassHouseBall(i))).size).toBe(HOUSE_SPIRAL_BALLS);
  });

  it("draws one bone spiral that does not change colour, flat tiles, shards and pops, and no badge", () => {
    const e = engineOf("spiralGlass");
    const layer = new SpiralGlassLayer();
    expect(step(e, () => e.getSpiralGlassView().shatters >= 6)).toBe(true);
    const view = e.getSpiralGlassView();
    const h = beginHouse(1080);
    const { ctx, g, drawn } = recorder();
    layer.drawWorld(g, view, opts);
    layer.drawEffects(g, view, DEFAULT_SPIRAL_GLASS_LABELS);
    layer.drawOverlay(g, view, DEFAULT_SPIRAL_GLASS_LABELS, 0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    expect(texts(drawn)).toEqual([]);
    for (const d of drawn) expect(ofTheLook(d.name === "stroke" ? d.stroke : d.fill), JSON.stringify(d)).toBe(true);
    // the line: bone at the look's weight, one stroke colour for the whole spiral
    const line = drawn.filter((d) => d.name === "stroke" && d.width === clipLine(1080));
    expect(line.length).toBeGreaterThanOrEqual(1);
    for (const d of line) expect(d.stroke).toBe(h.color);
    // the seams between the tiles: one hairline of the ground, under the line
    expect(drawn.filter((d) => d.name === "stroke" && d.width === clipHair(1080) && d.stroke === h.ground).length).toBe(1);
    // with the rainbow on (a link that names the theme and nothing else) the same frame
    endHouse();
    beginHouse(1080);
    const again = recorder();
    layer.drawWorld(again.g, { ...view, settings: { ...view.settings, rainbow: true } } as typeof view, opts);
    expect(again.drawn.filter((d) => d.name === "stroke" && d.width === clipLine(1080)).every((d) => d.stroke === h.color)).toBe(true);
    expect(again.drawn.filter((d) => d.name === "stroke").every((d) => d.stroke === h.color || d.stroke === h.ground)).toBe(true);
    expect(again.drawn.every((d) => !/hsl/.test(String(d.stroke)) && !/hsl/.test(String(d.fill)))).toBe(true);
  });

  it("draws the line with no corner in sight: a chord leaves the curve by less than a tenth of a px at 1080", () => {
    const e = engineOf("spiralGlass");
    e.update(1000 / 60, 0);
    const L = e.getSpiralGlassView().layout!;
    expect(L.outerRadius * (1 - Math.cos(Math.PI / HOUSE_SPIRAL_POINTS))).toBeLessThan(0.1);
    const h = beginHouse(1080);
    const { ctx, g } = recorder();
    let points = 0;
    let line = 0;
    ctx.beginPath = () => void (points = 0);
    ctx.lineTo = () => void points++;
    ctx.stroke = () => {
      if (ctx.strokeStyle === h.color) line = Math.max(line, points);
    };
    new SpiralGlassLayer().drawWorld(g, e.getSpiralGlassView(), opts);
    expect(line).toBeGreaterThanOrEqual((L.turns + L.tail) * HOUSE_SPIRAL_POINTS);
  });

  it("is as wide as the words over it and stands in the middle of the square", () => {
    const L = engineOf("spiralGlass").getSpiralGlassView().layout!;
    const line = clipLine(L.side);
    const view = spiralHouseView(L, line)!;
    expect(view.k).toBeGreaterThan(1);
    expect(view.k * L.outerRadius).toBeCloseTo(L.side / 2 - houseMargin(L.side) - line, 6);
    expect(view.k * L.cx + view.x).toBeCloseTo(L.cx, 6);
    expect(view.k * L.cy + view.y).toBeCloseTo(L.top + L.side / 2, 6);
    expect(spiralHouseView(null, line)).toBeNull();
  });

  it("draws what it drew in every other look: the badge and its count", () => {
    const e = engineOf("spiralGlass");
    const layer = new SpiralGlassLayer();
    step(e, () => e.getSpiralGlassView().shatters >= 6);
    const { g, drawn } = recorder();
    layer.drawWorld(g, e.getSpiralGlassView(), opts);
    layer.drawEffects(g, e.getSpiralGlassView(), DEFAULT_SPIRAL_GLASS_LABELS);
    expect(texts(drawn).length).toBeGreaterThan(0);
    for (const t of texts(drawn)) expect(t.font).toMatch(/Archivo/);
  });
});

describe("Glass Smash in the house look", () => {
  const opts: GlassRenderOptions = { wallColor: () => CLIP.bone, wallThickness: 8, showGlow: false, stageLabel: (n) => `Stage ${n}`, homeLabel: "Home", stageTints: true };

  it("fills a pane dim and bone in kept steps, lighter the more it is cracked", () => {
    const h = beginHouse(1080);
    expect(housePaneFill(h, 0)).toBe(clipMix(h.ground, h.color, HOUSE_PANE.whole));
    expect(housePaneFill(h, 1)).toBe(clipMix(h.ground, h.color, HOUSE_PANE.cracked));
    expect(new Set(Array.from({ length: 50 }, (_, i) => housePaneFill(h, i / 49))).size).toBeLessThanOrEqual(HOUSE_PANE.steps + 1);
    expect(housePaneFill(h, Number.NaN)).toBe(housePaneFill(h, 0));
  });

  it("draws bone outlines and flat shards, one label (the door's sign) and no stage name, no hue of a stage", () => {
    const e = engineOf("glass");
    expect(step(e, () => e.getGlassProgress().shattered >= 4)).toBe(true);
    const view = e.getGlassView();
    beginHouse(1080);
    const { ctx, g, drawn } = recorder();
    const level = view.level!;
    drawGlassWorld(g, view, opts, level.field.top - 100, level.home.groundY + 400, e.getBalls()[0]);
    drawGlassShards(g, view, level.field.top - 100, level.home.groundY + 400, true);
    expect(drawGlassOverlay(g, view, opts)).toBe(0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    expect(texts(drawn).map((t) => t.args[0])).toEqual(["Home"]);
    expect(texts(drawn)[0].font).toMatch(/Archivo Clip/);
    for (const d of drawn) expect(ofTheLook(d.name === "stroke" || d.name === "strokeRect" ? d.stroke : d.fill), JSON.stringify(d)).toBe(true);
  });

  it("flies the shards under the ball, keeps a gone pane off the walls and takes the sign down once the ball is home", () => {
    const e = engineOf("glass");
    expect(step(e, () => e.getGlassView().shardCount > 0)).toBe(true);
    const view = e.getGlassView();
    const h = beginHouse(1080);
    const level = view.level!;
    const { g, drawn } = recorder();
    drawGlassWorld(g, view, opts, level.field.top - 100, level.home.groundY + 400, e.getBalls()[0]);
    const shards = drawn.filter((d) => d.name === "fill" && d.fill === h.color).length;
    expect(shards).toBeGreaterThanOrEqual(view.shardCount);
    const over = recorder();
    drawGlassShards(over.g, view, level.field.top - 100, level.home.groundY + 400, true);
    expect(over.drawn).toEqual([]);
    const gone = level.panes.find((p) => p.shattered)!;
    const lit = drawn.filter((d) => d.name === "fillRect" && d.args[1] === gone.y - gone.thickness / 2);
    expect(lit.length).toBeGreaterThan(0);
    for (const d of lit) {
      expect(d.args[0] as number).toBeGreaterThanOrEqual(level.field.left + h.line / 2 - 1e-6);
      expect((d.args[0] as number) + (d.args[2] as number)).toBeLessThanOrEqual(level.field.right - h.line / 2 + 1e-6);
    }
    const home = recorder();
    drawGlassWorld(home.g, { ...view, homeReached: true, homeAtMs: view.timeMs }, opts, level.field.top - 100, level.home.groundY + 400, e.getBalls()[0]);
    expect(texts(home.drawn)).toEqual([]); // (the verdict says "Home.")
  });

  it("draws what it drew in every other look: the stage names, in the shared type", () => {
    const e = engineOf("glass");
    step(e, () => e.getGlassProgress().shattered >= 4);
    const view = e.getGlassView();
    const { g, drawn } = recorder();
    const level = view.level!;
    drawGlassWorld(g, view, opts, level.field.top - 100, level.home.groundY + 400, e.getBalls()[0]);
    const words = texts(drawn).map((t) => String(t.args[0]));
    expect(words.some((w) => w.startsWith("Stage "))).toBe(true);
    expect(words).toContain("Home");
    for (const t of texts(drawn)) expect(t.font).toMatch(/Archivo/);
    expect(drawn.some((d) => /hsl/.test(String(d.fill)) || /hsl/.test(String(d.stroke)))).toBe(true);
  });
});

describe("Perfect Fit in the house look", () => {
  it("colours a piece by its kind: the ordered set, then the set's tints towards bone", () => {
    for (let k = 0; k < CLIP_SET.length; k++) expect(perfectFitHouseColor(k)).toBe(CLIP_SET[k]);
    for (let k = 0; k < CLIP_SET.length; k++) expect(perfectFitHouseColor(CLIP_SET.length + k)).toBe(clipMix(CLIP_SET[k], CLIP.bone, PF_HOUSE.tint));
    // the twelve pentominoes: twelve colours
    expect(new Set(Array.from({ length: 12 }, (_, k) => perfectFitHouseColor(k))).size).toBe(12);
    expect(perfectFitHouseColor(16)).toBe(perfectFitHouseColor(0));
    expect(perfectFitHouseColor(Number.NaN)).toBe(CLIP_SET[0]);
  });

  for (const [name, query] of [
    ["the rectangles", "mode=perfectFit"],
    ["the Tetris well", "mode=perfectFit&pfV=tetris"],
  ] as const) {
    it(`draws ${name} flat through a whole loop: a bone outline, pieces of the set, no shadow, no flash, no band`, () => {
      const e = engineOf("perfectFit", 2, query);
      const view = e.getPerfectFitView();
      expect(view.plan.variant).toBe(name === "the rectangles" ? "pento" : "tetris");
      const layer = new PerfectFitLayer();
      const h = beginHouse(1080);
      const colours = new Set(Array.from({ length: 16 }, (_, k) => perfectFitHouseColor(k)));
      let pieces = 0;
      for (let t = 0; t < view.plan.loopSec; t += 0.11) {
        const { ctx, g, drawn } = recorder();
        layer.drawStage(g, view, t, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
        layer.drawBodies(g, view, t, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
        expect(flat(ctx, drawn), `t=${t}`).toBe(true);
        expect(balanced(ctx), `t=${t}`).toBe(true);
        pieces += layer.piecesDrawn;
        // the outline: bone, never thinner than the look's line
        const box = drawn.filter((d) => d.name === "strokeRect" && d.width >= h.line - 1e-9);
        expect(box.length, `t=${t}`).toBeGreaterThanOrEqual(1);
        for (const d of box) expect(d.stroke).toBe(h.color);
        // (the blocks are of the set, but for the moment a full box is struck: then they are lit towards bone)
        const now = view.plan.puzzles[puzzleAt(view.plan, t).index];
        const struck = now.variant === "pento" && t >= now.tDone && t < now.tDone + 0.45;
        for (const d of drawn) {
          if (!struck && (d.name === "fill" || d.name === "fillRect")) expect(colours.has(String(d.fill)) || d.fill === h.color, `t=${t} ${String(d.fill)}`).toBe(true);
          expect(ofTheLook(d.name === "stroke" || d.name === "strokeRect" ? d.stroke : d.fill), `t=${t} ${JSON.stringify(d)}`).toBe(true);
        }
        // the words under the box only (the rectangles), none in the well: the head block counts the lines
        for (const w of texts(drawn)) expect(w.font, `t=${t}`).toMatch(/Archivo/);
        if (view.plan.variant === "tetris") expect(texts(drawn), `t=${t}`).toEqual([]);
      }
      expect(pieces).toBeGreaterThan(100);
    });
  }

  it("makes the fit the event: the outline is struck and every block lit towards bone, then both settle", () => {
    const e = engineOf("perfectFit");
    const view = e.getPerfectFitView();
    const layer = new PerfectFitLayer();
    const p = view.plan.puzzles[0];
    const h = beginHouse(1080);
    const colours = new Set(Array.from({ length: 16 }, (_, k) => perfectFitHouseColor(k)));
    const frame = (t: number) => {
      const { ctx, g, drawn } = recorder();
      layer.drawStage(g, view, t, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
      layer.drawBodies(g, view, t, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
      expect(flat(ctx, drawn)).toBe(true);
      return { outline: Math.max(...drawn.filter((d) => d.name === "strokeRect").map((d) => d.width)), blocks: drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => String(d.fill)) }; // (a path a piece in a browser, a rect a cell here)
    };
    const before = frame(p.tDone - 0.02);
    const at = frame(p.tDone + 0.02);
    const after = frame(p.tDone + 0.6);
    expect(before.outline).toBeCloseTo(h.line, 6);
    expect(at.outline).toBeGreaterThan(1.5 * h.line);
    expect(after.outline).toBeCloseTo(h.line, 6);
    expect(before.blocks.every((c) => colours.has(c))).toBe(true);
    expect(at.blocks.length).toBeGreaterThanOrEqual(12);
    expect(at.blocks.every((c) => HEX.test(c) && (c === h.color || !colours.has(c)))).toBe(true);
    expect(after.blocks.length).toBe(at.blocks.length);
    expect(after.blocks.every((c) => colours.has(c))).toBe(true);
    expect(PF_HOUSE.lit).toBeGreaterThan(0.4);
    expect(PF_HOUSE.lit).toBeLessThanOrEqual(1);
  });

  it("lets the full box stand until the next one comes in, then bursts it as far as the plan throws its squares", () => {
    const view = engineOf("perfectFit").getPerfectFitView();
    const layer = new PerfectFitLayer();
    const p = view.plan.puzzles[0];
    const shown = (t: number) => {
      const { g } = recorder();
      layer.drawStage(g, view, t, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
      layer.drawBodies(g, view, t, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
      return layer.scatterDrawn;
    };
    const turn = perfectFitTurnSec(p, true);
    expect(turn).toBeCloseTo(PF_HOUSE.turn * p.fadeSec, 9);
    expect(turn).toBeLessThan(p.fadeSec);
    beginHouse(1080);
    expect(shown(p.tDone + p.flashSec + 0.1)).toBe(0);
    expect(shown(p.tEnd - turn - 0.005)).toBe(0);
    expect(shown(p.tEnd - turn / 2)).toBe(60);
    endHouse();
    // the other looks: the plan's own burst and crossfade
    expect(perfectFitTurnSec(p, false)).toBe(p.fadeSec);
    expect(shown(p.tDone + p.flashSec - 0.01)).toBe(0);
    expect(shown(p.tDone + p.flashSec + 0.1)).toBe(60);
    expect(shown(p.tEnd - p.fadeSec + 0.01)).toBe(0);
  });

  it("counts the pieces in the box and says the box fits from its last landing until the next box comes in", () => {
    const e = engineOf("perfectFit");
    const view = e.getPerfectFitView();
    const p = view.plan.puzzles[0];
    expect(p.status).toBe("ok");
    const at = (t: number) => ({ ...perfectFitHouseState(view, t)! }); // (the plan's clock: seconds into the loop)
    expect(puzzleAt(view.plan, p.t0 + 0.001).index).toBe(0);
    expect(at(p.t0 + 0.001)).toMatchObject({ tetris: false, landed: 0, total: 12, fits: false });
    expect(at(p.pieces[0].tLand + 0.001).landed).toBe(1);
    expect(at(p.tDone - 0.001)).toMatchObject({ landed: 11, fits: false });
    expect(at(p.tDone + 0.001)).toMatchObject({ landed: 12, total: 12, fits: true });
    expect(at(p.tEnd - p.fadeSec - 0.001).fits).toBe(true);
    expect(at(p.tEnd - 0.001)).toMatchObject({ landed: 12, total: 12, fits: true }); // (no hook over a box that is making way)
    expect(at(p.tEnd + 0.001).fits).toBe(false);
    // the Tetris well: the lines cleared so far
    const t = engineOf("perfectFit", 2, "mode=perfectFit&pfV=tetris").getPerfectFitView();
    const first = t.plan.puzzles[0];
    expect(perfectFitHouseState(t, first.t0 + 0.001)).toMatchObject({ tetris: true, lines: 0, fits: false });
    expect(perfectFitHouseState(t, first.tDone + 0.001)!.lines).toBe(first.lines);
  });

  it("draws what it drew in every other look: the box's own colours, shadows and the sweep", () => {
    const e = engineOf("perfectFit");
    const view = e.getPerfectFitView();
    const layer = new PerfectFitLayer();
    const p = view.plan.puzzles[0];
    const { ctx, g, drawn } = recorder();
    layer.drawStage(g, view, p.tDone + 0.3, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
    layer.drawBodies(g, view, p.tDone + 0.3, { dpr: 1, showGlow: false }, PERFECT_FIT_ENGLISH);
    expect(drawn.some((d) => d.fill === "#14163a")).toBe(true);
    expect(ctx.calls.some((c) => /Gradient/.test(c.name))).toBe(true);
    for (const w of texts(drawn)) expect(w.font).toMatch(/Archivo/);
  });
});
