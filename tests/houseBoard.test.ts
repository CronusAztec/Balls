import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { BOX_HOUSE_AIM, BOX_HOUSE_BREAK, boxHouseColor, boxHouseCorner, boxHouseCounter, boxHouseOverMs, drawBoxArena, drawBoxCornerFlash, drawBoxShapes, type BoxRenderOptions } from "@/components/simulator/boxRenderer";
import { BRICK_HOUSE, BRICK_HOUSE_BOX, BrickRebuildLayer, brickHouseCounter, brickHousePaper, brickHouseZoom, brickPalette, type BrickRebuildRenderOptions } from "@/components/simulator/brickRebuildRenderer";
import {
  BULLSEYE_HOUSE_BULL,
  BullseyeHouseNotes,
  BullseyeLayer,
  DEFAULT_BULLSEYE_LABELS,
  bullseyeHouseBall,
  bullseyeHouseCounter,
  bullseyeHouseRing,
  bullseyeHouseVerdict,
  BULLSEYE_HOUSE_DARK,
  bullseyeHouseWaiting,
  drawBullseyeHouse,
  drawBullseyeHouseEffects,
  type BullseyeRenderOptions,
} from "@/components/simulator/bullseyeRenderer";
import {
  collideHouseChapter,
  collideHouseColor,
  collideHouseCounter,
  collideHouseShare,
  drawCollideArena,
  drawCollideBodies,
  drawCollideOverlay,
  collideHouseReserve,
  COLLIDE_HOUSE_CLOSE,
  collideHouseZoom,
  type CollideLabelPlate,
  type CollideRenderOptions,
} from "@/components/simulator/collideRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipHair, clipLine, clipMix, clipRamp, clipSetColor } from "@/lib/clipLook";
import { clipContrast } from "./houseMeasure";
import { HUE_BUCKETS } from "@/lib/physics/modes/collide";
import { BR_EMBLEM_PALETTE, BR_MANDALA_PALETTE, BR_TEXT_PALETTE } from "@/lib/physics/brickPicture";
import { BRICK_REBUILD_LOOK, BR_COLOURS } from "@/lib/physics/brickRebuildSettings";
import { KIND_WALL, SHOT_LANDED } from "@/lib/physics/modes/bullseye";
import type { ObstacleHit } from "@/lib/physics/types";
import { beginHead, counterReserve, emptyHead, endHead, handCounter, handHook, handVerdict, headLayout, headPlace } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";
import { hookFaces } from "./houseHookFit";

/*
 * --- plate-redesign --- Bullseye, Brick Smash, Bouncing Shapes and Collision Playground in the house look
 * (bullseyeRenderer.ts, brickRebuildRenderer.ts, boxRenderer.ts, collideRenderer.ts): flat shapes of the look's two weights
 * in its own colours, the mode's count in the head block and its ending as the verdict, nothing that glows, no HUD of the
 * mode's own, no flash of the frame and no gradient. Brick Smash lays its built-in pictures in the look's colours and
 * keeps a visitor's own on its paper. In every other look the renderers draw what they drew, in the shared type and in sentence case. The runs
 * are the engine's own, on the pages' start looks.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const LOCALES = ["en", "pl", "es"] as const;
const messages = Object.fromEntries(LOCALES.map((locale) => [locale, JSON.parse(read(`messages/${locale}.json`)) as Record<string, Record<string, string>>]));
const WORLD = { width: 1080, height: 1080 } as const;
const START = {
  bullseye: "mode=bullseye&bys=10&byi=1.4&byp=-1",
  brickRebuild: "mode=brickRebuild&brB=6&brE=3&brS=7",
  box: "mode=box&s=575&r=11&bxa=1&bxr=4%3A5%3A6",
  collide: "mode=collide&cpac=10&cppo=14&cpsq=1&cpsy=1&cppl=1",
} as const;
const FILES = ["bullseyeRenderer.ts", "brickRebuildRenderer.ts", "boxRenderer.ts", "collideRenderer.ts"] as const;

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
  composite: string;
}

/** A fake canvas whose drawing calls remember the state they were made with. */
function recorder(side = 1080): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur, composite: ctx.globalCompositeOperation });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}
const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
/** Nothing in a house frame glows or adds light, and no gradient is made. */
const flat = (ctx: FakeContext, drawn: Drawn[]) => drawn.every((d) => d.blur === 0 && d.composite === "source-over") && !ctx.calls.some((c) => /Gradient/.test(c.name));
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText");
const inkOf = (d: Drawn) => (d.name === "stroke" || d.name === "strokeRect" || d.name === "strokeText" ? d.stroke : d.fill);
/** A colour of the look: a hex, or one of the look's colours with an alpha. No hsl and no named colour. */
const ofTheLook = (value: unknown) => typeof value === "string" && /^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/.test(value);
const HEX = /^#[0-9a-f]{6}$/;

afterEach(() => endHouse());

describe("the four modes are of the house look, whole", () => {
  it("are in the list, each with a hook in en, pl and es and the words of its counter and verdict", () => {
    for (const mode of Object.keys(START)) expect(HOUSE_MODES, mode).toContain(mode);
    for (const locale of LOCALES) {
      const m = messages[locale];
      for (const mode of Object.keys(START)) {
        // (a hook: sentence case, a question or a claim, no exclamation mark, no number a setting can change)
        expect(m.ClipHooks[mode], `${locale} ClipHooks.${mode}`).toMatch(/^[¿]?\p{Lu}[^!¡\d]+$/u);
        expect(m.ClipHooks[mode], `${locale} ClipHooks.${mode}`).not.toMatch(/\p{Lu}{2}/u);
      }
      for (const [space, key] of [
        ["Simulator", "canvasBoxLeft"],
        ["Simulator", "canvasBoxBounces"],
        ["Simulator", "canvasBoxCorners"],
        ["Simulator", "canvasCollideCount"],
        ["Simulator", "canvasCollideLeft"],
        ["Simulator", "canvasCollideOut"],
        ["Bullseye", "canvasPoints"],
        ["BrickRebuild", "canvasBricksLabel"],
      ] as const) {
        // (a label under a numeral: lower case, no full stop, no number)
        expect(m[space][key], `${locale} ${space}.${key}`).toMatch(/^\p{Ll}[\p{L} ]+$/u);
      }
      // (a verdict: sentence case with its full stop)
      for (const [space, key] of [
        ["Bullseye", "canvasVerdictBull"],
        ["Bullseye", "canvasVerdictNone"],
        ["Bullseye", "canvasBullseye"],
        ["Simulator", "canvasBoxDone"],
        ["Simulator", "canvasCollideEmpty"],
      ] as const) {
        expect(m[space][key], `${locale} ${space}.${key}`).toMatch(/^\p{Lu}[\p{Ll}' ]+\.$/u);
      }
      // (the words of the other looks: sentence case, no exclamation mark)
      for (const [space, key] of [
        ["Bullseye", "canvasTitle"],
        ["Bullseye", "canvasShot"],
        ["Bullseye", "canvasTotal"],
        ["Bullseye", "canvasMiss"],
        ["Bullseye", "canvasFinal"],
        ["Simulator", "canvasCollideAnti"],
      ] as const) {
        const words = m[space][key].replace(/\[[a-z]+\]/g, "");
        expect(words, `${locale} ${space}.${key}`).not.toMatch(/\p{Lu}{2}|[!¡]/u);
        expect(words, `${locale} ${space}.${key}`).toMatch(/^\p{Lu}/u);
      }
    }
    // the fallbacks say the same as the English messages
    const en = messages.en;
    const D = DEFAULT_BULLSEYE_LABELS;
    expect([D.title, D.total, D.bullseye, D.miss, D.points, D.verdictBull, D.verdictNone]).toEqual([en.Bullseye.canvasTitle, en.Bullseye.canvasTotal, en.Bullseye.canvasBullseye, en.Bullseye.canvasMiss, en.Bullseye.canvasPoints, en.Bullseye.canvasVerdictBull, en.Bullseye.canvasVerdictNone]);
    expect([D.shot(3, 10), D.finalTitle(46)]).toEqual([en.Bullseye.canvasShot.replace("[n]", "3").replace("[total]", "10"), en.Bullseye.canvasFinal.replace("[total]", "46")]);
    expect(canvasSource).toContain(`collideAnti: "${en.Simulator.canvasCollideAnti}",`);
    expect(canvasSource).toContain(`boxLeft: "${en.Simulator.canvasBoxLeft}",`);
    expect(canvasSource).toContain(`boxBounces: "${en.Simulator.canvasBoxBounces}",`);
    expect(canvasSource).toContain(`boxCorners: "${en.Simulator.canvasBoxCorners}",`);
    expect(canvasSource).toContain(`collideCount: "${en.Simulator.canvasCollideCount}",`);
    expect(canvasSource).toContain(`collideLeft: "${en.Simulator.canvasCollideLeft}",`);
    expect(canvasSource).toContain(`collideOut: "${en.Simulator.canvasCollideOut}",`);
    expect(canvasSource).toContain(`bricksLabel ?? "${en.BrickRebuild.canvasBricksLabel}"`);
  });

  it("hands each count to the head block and each ending to the verdict, in the canvas", () => {
    // Bouncing Shapes: the bounces left while it runs, the corner hits under "Counted down."
    expect(canvasSource).toMatch(/if \(house && prog\.finished\) houseResult = \{ value: String\(engine\.getBoxView\(\)\.cornerHits\), label: /);
    expect(canvasSource).toMatch(/else if \(house && !replay\) handCounter\(boxHouseCounter\(engine\.getBoxView\(\), /);
    // Collision Playground: the collisions, then the orbs left, and the orbs poured out under "Empty."
    expect(canvasSource).toMatch(/if \(cpView\.empty\) houseResult = \{ value: String\(cpView\.count\), label: /);
    expect(canvasSource).toMatch(/else if \(!replay\) handCounter\(collideHouseCounter\(cpView, /);
    // Bullseye: the points, and the verdict with the points under it when the card would come up
    expect(canvasSource).toMatch(/houseResult = bullseyeHouseCounter\(bullseyeView, BY\);\s*bigBanner\(bullseyeHouseVerdict\(bullseyeView, BY\), "", /);
    expect(canvasSource).toMatch(/\} else if \(!replay\) handCounter\(bullseyeHouseCounter\(bullseyeView, BY\)\);/);
    // Brick Smash: the bricks standing of all of them, under a label of its own
    expect(canvasSource).toMatch(/if \(brView && house && !replay\) handCounter\(brickHouseCounter\(brView, /);
    // a ball of Bullseye takes its colour at draw time: the shot's own colour stays what the engine decided
    expect(canvasSource).toMatch(/house && bullseyeView \? bullseyeHouseBall\(bullseyeView, index\)/);
    // the field of Bullseye is the house layer's: the old obstacle pass is not run over it
    expect(canvasSource).toMatch(/\} else if \(houseLook && bullseyeView\) \{[\s\S]{0,400}drawBullseyeHouse\(ctx, bullseyeView, bullseyeHouseNotes, houseLook\);\s*\} else if \(obstacles\.length > 0\) \{/);
    // the badge is not pushed mid-frame in the look: the pile's and the corners' reports are the other looks'
    expect(canvasSource).toMatch(/if \(bullseyeView && !house\) noteBullseyePile\(hud, bullseyeView, liveWorld\);/);
    expect(canvasSource).toMatch(/if \(bullseyeView && !house\) noteTitleBlock\(hud, liveSquare, titleInset, 2, "both"\);/);
    // the three that end on their own pieces and the verdict draw no confetti, as flat shards or otherwise
    expect(canvasSource).toMatch(/if \(house && \(engine\.isBoxMode\(\) \|\| engine\.isCollideMode\(\) \|\| bullseyeView\)\) break;/);
    // Spiral Glass, and the door Glass Smash and the Journey end at: the same
    expect(canvasSource).toMatch(/if \(house && \(spiralGlassView \|\| glassView\?\.homeReached \|\| journeyView\?\.homeReached\)\) break;/);
    // Bullseye's first shot and Brick Smash's first ball are one of several: no last line, no lone tail, no launch ring
    expect(canvasSource).toContain("const houseCrowd = bullseyeView !== null || brView !== null;");
    expect(canvasSource).toMatch(/if \(!houseCrowd && balls\.length === 1 && !pfView /);
    expect(canvasSource).toContain("if (houseCrowd) houseTail.rest(tailMs, true);");
    // Brick Smash's square is paper in the look for a picture of the visitor's own, and for nothing else
    expect(canvasSource).toMatch(/if \(house && brickHousePaper\(brView\)\) \{\s*const paperSide = Math\.min\(size\.width, size\.height\);\s*ctx\.fillStyle = BRICK_HOUSE\.paper;/);
  });

  it("sets every word of the four renderers in the shared type: no system face in any look", () => {
    for (const file of FILES) expect(read(`src/components/simulator/${file}`), file).not.toMatch(/px sans-serif|px system-ui|px Arial/);
  });
});

describe("Bouncing Shapes in the house look", () => {
  const opts: BoxRenderOptions = { wallColor: () => "hsl(120, 100%, 60%)", wallThickness: 8, showWallGlow: true, showGlow: true, showTrails: true, trailThickness: 0.8 };

  it("draws a bone box with square corners at the look's weight, flat tiles of the ordered set and numerals in the ground colour", () => {
    const e = engineOf("box");
    expect(step(e, () => e.getBoxView().totalHits >= 3)).toBe(true);
    const view = e.getBoxView();
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 5000);
    const { ctx, g, drawn } = recorder();
    drawBoxArena(g, view, opts);
    drawBoxShapes(g, e.getBalls(), view, opts);
    drawBoxCornerFlash(g, 1080, 1080, view);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    for (const d of drawn) expect(ofTheLook(inkOf(d)), JSON.stringify(d)).toBe(true);
    // the box: one stroked rectangle in the wall colour, and no rounded corner
    const box = drawn.find((d) => d.name === "strokeRect")!;
    expect([box.stroke, box.width]).toEqual([h.color, clipLine(1080)]);
    expect(box.args).toEqual([view.field!.left, view.field!.top, view.field!.width, view.field!.height]);
    expect(ctx.calls.some((c) => c.name === "arcTo" || c.name === "quadraticCurveTo")).toBe(false);
    // the numerals: the narrow face, the ground colour, one a shape still counting
    const digits = texts(drawn);
    expect(digits.length).toBeGreaterThanOrEqual(3);
    for (const t of digits) {
      expect(t.font).toMatch(/Archivo Clip/);
      expect(t.fill).toBe(h.ground);
      expect(t.name).toBe("fillText");
    }
    // the tiles: each shape's place in the ordered set (lit to the wall colour for a moment after a bounce)
    const fills = new Set(drawn.filter((d) => d.name === "fill").map((d) => d.fill));
    expect([...fills].some((c) => c === boxHouseColor(0) || c === boxHouseColor(1) || c === boxHouseColor(2))).toBe(true);
    expect(boxHouseColor(0)).toBe(clipSetColor(0));
    expect(boxHouseColor(9)).toBe(clipSetColor(9));
  });

  it("fills the square with its box on the page's start look", () => {
    const e = engineOf("box");
    e.update(1000 / 60, 0);
    const f = e.getBoxView().field!;
    expect(Math.min(f.width, f.height)).toBeGreaterThan(0.8 * WORLD.width);
  });

  it("strikes the box with the run's start, and a bounce's stretch of the wall", () => {
    const e = engineOf("box");
    expect(step(e, () => e.getBoxView().totalHits >= 1)).toBe(true);
    const view = e.getBoxView();
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 100); // (the start's hold: every line heavy)
    expect(h.line).toBeGreaterThan(clipLine(1080));
    const { g, drawn } = recorder();
    drawBoxArena(g, view, opts);
    expect(drawn.find((d) => d.name === "strokeRect")!.width).toBe(h.line);
    // (the bounce just made: a stroke heavier than the box's line)
    expect(drawn.some((d) => d.name === "stroke" && d.width > h.line)).toBe(true);
  });

  it("answers a corner hit with the whole box and one hair ring from that corner, and marks the corner a shape is aimed at", () => {
    const e = engineOf("box");
    expect(step(e, () => e.getBoxView().cornerHits >= 1, 60 * 90)).toBe(true);
    const view = e.getBoxView();
    expect(boxHouseCorner(view)).toBeGreaterThanOrEqual(0);
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    drawBoxArena(g, view, opts);
    drawBoxCornerFlash(g, 1080, 1080, view);
    expect(flat(ctx, drawn)).toBe(true);
    expect(drawn.find((d) => d.name === "strokeRect")!.width).toBeGreaterThan(h.line); // (the box swells whole)
    expect(drawn.some((d) => d.name === "stroke" && d.width === clipHair(1080))).toBe(true); // (the one ring)
    expect(drawn.some((d) => d.name === "fillRect")).toBe(false); // (no flash of the frame)
    expect(boxHouseCorner({ ...view, lastCornerTick: -Infinity })).toBe(-1);
    expect(BOX_HOUSE_AIM.weight).toBeGreaterThan(1);
  });

  it("prints a number on its own tile and lets a tile that passes over another cover it whole: no number is moved off its tile", () => {
    const e = engineOf("box");
    step(e, () => e.getBoxView().totalHits >= 3);
    const view = e.getBoxView();
    const [under, over, ...rest] = e.getBalls();
    beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { g, drawn } = recorder();
    drawBoxShapes(g, [under, { ...over, x: under.x + 0.4 * under.radius, y: under.y + 0.4 * under.radius }, ...rest], view, opts);
    expect(drawn.some((d) => d.name === "fillRect")).toBe(false); // (no patch)
    // the lower tile, its number, then the upper tile over both
    const lower = drawn.findIndex((d) => d.name === "fillText" && d.fill === CLIP.ground);
    expect(lower).toBeGreaterThan(0);
    expect(drawn.slice(lower).some((d) => d.name === "fill" && d.fill !== CLIP.ground)).toBe(true);
  });

  it("draws the ghost of a shape at 0 under the tiles that still count, whatever their order", () => {
    const e = engineOf("box");
    expect(step(e, () => e.getBoxView().doneCount === 1, 60 * 120)).toBe(true);
    const view = e.getBoxView();
    beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    for (const balls of [[...e.getBalls()], [...e.getBalls()].reverse()]) {
      const { g, drawn } = recorder();
      drawBoxShapes(g, balls, view, opts);
      const ghost = drawn.findIndex((d) => d.name === "fillText" && d.fill === CLIP.ghost);
      const first = drawn.findIndex((d) => d.name === "fillText" && d.fill === CLIP.ground);
      expect(ghost).toBeGreaterThanOrEqual(0);
      expect(first).toBeGreaterThan(ghost);
    }
  });

  it("leaves a shape at 0 as a ghost with its pieces, and counts the bounces left", () => {
    const e = engineOf("box");
    expect(step(e, () => e.getBoxView().doneCount >= 1, 60 * 120)).toBe(true);
    const view = e.getBoxView();
    beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    drawBoxShapes(g, e.getBalls(), view, opts);
    expect(flat(ctx, drawn)).toBe(true);
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.ghost && d.width === clipHair(1080))).toBe(true);
    expect(texts(drawn).some((t) => t.args[0] === "0" && t.fill === CLIP.ghost)).toBe(true);
    expect(BOX_HOUSE_BREAK.pieces).toBeGreaterThanOrEqual(6);
    let left = 0;
    for (const st of view.shapes.values()) left += st.done ? 0 : st.count;
    expect(boxHouseCounter(view, "bounces left", "bounces")).toEqual({ value: String(left), unit: "", label: "bounces left" });
    expect(boxHouseCounter({ ...view, countdown: 0 }, "bounces left", "bounces")).toEqual({ value: String(view.totalHits), unit: "", label: "bounces" });
  });

  it("ends on its tiles: with the last shape at 0 every one is back where it ended, lit and settling into its own colour, its 0 on it", () => {
    const e = engineOf("box");
    expect(step(e, () => e.getBoxView().doneCount >= 1, 60 * 120)).toBe(true);
    expect(boxHouseOverMs(e.getBoxView())).toBe(-1); // (one still counts: the ghosts wait)
    expect(step(e, () => boxHouseOverMs(e.getBoxView()) >= 0, 60 * 120)).toBe(true);
    const view = e.getBoxView();
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const tiles = (v: typeof view) => {
      const { ctx, g, drawn } = recorder();
      drawBoxShapes(g, e.getBalls(), v, opts);
      expect(flat(ctx, drawn)).toBe(true);
      expect(balanced(ctx)).toBe(true);
      expect(drawn.some((d) => d.stroke === CLIP.ghost && d.name === "stroke")).toBe(false);
      const zeros = texts(drawn).filter((t) => t.args[0] === "0");
      expect(zeros.length).toBe(view.shapes.size);
      for (const zero of zeros) expect(zero.fill).toBe(h.ground);
      return drawn.filter((d) => d.name === "fill").map((d) => d.fill);
    };
    expect(tiles(view).slice(0, view.shapes.size)).toEqual(Array(view.shapes.size).fill(h.color));
    const settled = { ...view, tick: view.tick + 600 };
    expect(boxHouseOverMs(settled)).toBeGreaterThan(1000);
    expect(tiles(settled)).toEqual(Array.from({ length: view.shapes.size }, (_, i) => boxHouseColor(i)));
    expect(boxHouseOverMs({ ...view, countdown: 0 })).toBe(-1);
  });

  it("draws what it drew in every other look: the hue of each bounce, in the shared type", () => {
    const e = engineOf("box");
    step(e, () => e.getBoxView().totalHits >= 3);
    const { g, drawn } = recorder();
    drawBoxArena(g, e.getBoxView(), opts);
    drawBoxShapes(g, e.getBalls(), e.getBoxView(), opts);
    expect(drawn.some((d) => /hsl/.test(String(d.fill)) || /hsl/.test(String(d.stroke)))).toBe(true);
    expect(texts(drawn).length).toBeGreaterThan(0);
    for (const t of texts(drawn)) expect(t.font).toMatch(/"Archivo", sans-serif$/);
  });
});

describe("Bullseye in the house look", () => {
  const opts: BullseyeRenderOptions = { wallAlpha: (a) => `rgba(233, 231, 224, ${a})`, wallThickness: 8, showWallGlow: true };

  it("colours the rings on the ramp, the bull vermilion and the rim bone, and a ball by the ring it landed in", () => {
    expect(bullseyeHouseRing(0, 10)).toBe(CLIP.vermilion);
    expect(bullseyeHouseRing(9, 10)).toBe(CLIP.bone);
    expect(bullseyeHouseRing(4, 10)).toBe(clipRamp(4 / 9));
    expect(bullseyeHouseRing(-1, 10)).toBe(CLIP.dim);
    expect(bullseyeHouseRing(10, 10)).toBe(CLIP.dim);
    expect(bullseyeHouseRing(0, 1)).toBe(CLIP.vermilion);
    expect(new Set(Array.from({ length: 10 }, (_, i) => bullseyeHouseRing(i, 10))).size).toBe(10);
    const e = engineOf("bullseye");
    expect(step(e, () => e.getBullseyeView().landed >= 2, 60 * 30)).toBe(true);
    const view = e.getBullseyeView();
    const k = Array.from({ length: view.shots }, (_, i) => i).find((i) => view.shotState[i] === SHOT_LANDED)!;
    // (in flight: vermilion; landed and settled: its ring's colour)
    expect(bullseyeHouseBall(view, view.shots - 1)).toBe(CLIP.vermilion);
    expect(bullseyeHouseBall({ ...view, timeMs: view.shotLandMs[k] + 60_000 }, k)).toBe(bullseyeHouseRing(view.shotRing[k], view.settings.rings));
    expect(bullseyeHouseBall(view, -1)).toBe(CLIP.vermilion);
  });

  it("draws the field flat: bone walls and floor at the look's weight, a target of concentric rings, flat pegs, and no word", () => {
    const e = engineOf("bullseye");
    const notes = new BullseyeHouseNotes();
    expect(
      step(
        e,
        () => {
          notes.note(e.getBullseyeView(), e.getObstacleHits());
          return e.getBullseyeView().landed >= 3;
        },
        60 * 40,
      ),
    ).toBe(true);
    const view = e.getBullseyeView();
    const L = view.layout!;
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    drawBullseyeHouse(g, view, notes, h);
    const layer = new BullseyeLayer();
    layer.drawWorld(g, view, opts);
    layer.drawOverlay(g, view, DEFAULT_BULLSEYE_LABELS, 0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    expect(texts(drawn)).toEqual([]);
    // (the board is the target alone: one flat ellipse a ring round one middle, from the rim in, inside the field)
    const n = view.settings.rings;
    const board = ctx.calls.filter((c) => c.name === "ellipse").map((c) => c.args as number[]);
    expect(board.map((a) => a.slice(0, 2))).toEqual(Array(n).fill([view.targetX, L.floorY]));
    for (let j = 0; j < n; j++) {
      expect(board[j][2]).toBeCloseTo(((n - j) / n) * L.targetRadius, 6);
      expect(board[j][3]).toBeCloseTo(((n - j) / n) * L.targetDepth, 6);
    }
    expect(L.floorY + board[0][3]).toBeLessThan(L.bottom - h.line / 2);
    for (const d of drawn) expect(ofTheLook(inkOf(d)), JSON.stringify(d)).toBe(true);
    // the walls and the floor: strokes of the wall colour at the look's weight
    expect(drawn.filter((d) => d.name === "stroke" && d.stroke === h.color && d.width === h.line).length).toBeGreaterThanOrEqual(2);
    // the target's rings, in the order they are drawn (the first fills of the frame, the rim first): lit or waiting
    const slab = drawn.filter((d) => d.name === "fill").slice(0, n);
    expect(slab.length).toBe(n);
    const rings = Array.from({ length: view.settings.rings }, (_, i) => bullseyeHouseRing(i, view.settings.rings));
    const lit = new Set(Array.from({ length: view.shots }, (_, i) => i).filter((i) => view.shotState[i] === SHOT_LANDED && view.shotRing[i] >= 0).map((i) => view.shotRing[i]));
    for (let i = 0; i < rings.length; i++) {
      // (a ring a shot reached is its full colour or still lit; one no shot reached waits: every other one the waiting colour and a darker step of it, never a hole, round a vermilion bull)
      const fill = slab[n - 1 - i].fill;
      if (!lit.has(i)) expect(fill, `ring ${i}`).toBe(i === 0 ? CLIP.vermilion : (n - 1 - i) % 2 === 0 ? h.waiting : clipMix(h.ground, h.waiting, BULLSEYE_HOUSE_DARK));
      else expect(fill === rings[i] || view.timeMs - view.ringHitMs[i] < 520, `ring ${i}`).toBe(true);
      if (!lit.has(i)) expect(fill).toBe(bullseyeHouseWaiting(i, n, h));
    }
    expect(lit.size).toBeGreaterThan(0);
  });

  it("stamps a struck wall, peg or bumper with the world time of the frame that first shows it, once", () => {
    const e = engineOf("bullseye");
    e.update(1000 / 60, 0);
    const layout = e.getBullseyeView().layout!;
    const peg = layout.kinds.findIndex((k) => k !== KIND_WALL);
    const notes = new BullseyeHouseNotes();
    const hits: ObstacleHit[] = [];
    notes.note({ timeMs: 100, layout }, hits);
    expect(notes.struckAt(peg)).toBe(-Infinity);
    hits.push({ index: peg, x: 10, y: 20, timestamp: 1 });
    notes.note({ timeMs: 200, layout }, hits);
    expect([notes.struckAt(peg), notes.struckY(peg)]).toEqual([200, 20]);
    // (the same hit seen again on a later frame is not a new one)
    notes.note({ timeMs: 300, layout }, hits);
    expect(notes.struckAt(peg)).toBe(200);
    hits.push({ index: 0, x: 0, y: 55, timestamp: 1 });
    notes.note({ timeMs: 400, layout }, hits);
    expect([notes.struckAt(0), notes.struckY(0), notes.struckAt(peg)]).toEqual([400, 55, 200]);
    // (a run that starts over starts the notes over, and the run before's hits are not its own)
    notes.note({ timeMs: 0, layout }, hits);
    expect([notes.struckAt(0), notes.struckAt(peg)]).toEqual([-Infinity, -Infinity]);
    expect(notes.struckAt(-1)).toBe(-Infinity);
    notes.note({ timeMs: 500, layout: null }, hits); // (a view without a field: nothing to note)
    expect(notes.struckAt(0)).toBe(-Infinity);
  });

  it("shows a landing as one ring and its score in the narrow face, the bull as flat pieces, and no callout", () => {
    const e = engineOf("bullseye");
    expect(step(e, () => e.getBullseyeView().bullseyes >= 1, 60 * 40)).toBe(true);
    const view = e.getBullseyeView();
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    const layer = new BullseyeLayer();
    layer.drawEffects(g, view, DEFAULT_BULLSEYE_LABELS);
    layer.drawOverlay(g, view, DEFAULT_BULLSEYE_LABELS, 0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    const words = texts(drawn);
    expect(words.map((t) => t.args[0])).toContain("+10");
    for (const t of words) {
      expect(t.name).toBe("fillText");
      expect(t.font).toMatch(/Archivo Clip/);
      expect(String(t.args[0])).toMatch(/^(\+\d+|Miss)$/);
    }
    for (const d of drawn) expect(ofTheLook(inkOf(d)), JSON.stringify(d)).toBe(true);
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.vermilion && d.width === h.line)).toBe(true); // (the bull's pieces)
    expect(BULLSEYE_HOUSE_BULL.pieces).toBeGreaterThanOrEqual(8);
    // the same call with labels alone (no layer cache)
    const again = recorder();
    drawBullseyeHouseEffects(again.g, view, DEFAULT_BULLSEYE_LABELS, h);
    expect(texts(again.drawn).map((t) => t.args[0])).toContain("+10");
  });

  it("counts the points in the head block and says whether a shot found the bull", () => {
    expect(bullseyeHouseCounter({ total: 46 }, DEFAULT_BULLSEYE_LABELS)).toEqual({ value: "46", unit: "", label: "points" });
    expect(bullseyeHouseCounter({ total: 0 }, { ...DEFAULT_BULLSEYE_LABELS, points: "punkty" })).toEqual({ value: "0", unit: "", label: "punkty" });
    expect(bullseyeHouseVerdict({ bullseyes: 1 }, DEFAULT_BULLSEYE_LABELS)).toBe("Bullseye.");
    expect(bullseyeHouseVerdict({ bullseyes: 0 }, DEFAULT_BULLSEYE_LABELS)).toBe("No bullseye.");
  });

  it("draws what it drew in every other look: the board in perspective, the corners' words in the shared type", () => {
    const e = engineOf("bullseye");
    step(e, () => e.getBullseyeView().landed >= 2, 60 * 30);
    const view = e.getBullseyeView();
    const { ctx, g, drawn } = recorder();
    const layer = new BullseyeLayer();
    layer.drawWorld(g, view, opts);
    layer.drawEffects(g, view, DEFAULT_BULLSEYE_LABELS);
    layer.drawOverlay(g, view, DEFAULT_BULLSEYE_LABELS, 0);
    expect(ctx.calls.some((c) => c.name === "ellipse")).toBe(true);
    const words = texts(drawn).map((t) => String(t.args[0]));
    expect(words).toContain("Bullseye");
    expect(words).toContain("Total");
    expect(words.some((w) => /^Shot \d+\/10$/.test(w))).toBe(true);
    for (const t of texts(drawn)) expect(t.font).toMatch(/"Archivo", sans-serif$/);
  });
});

describe("Collision Playground in the house look", () => {
  const opts: CollideRenderOptions = { wallColor: () => "hsl(200, 100%, 60%)", wallThickness: 8, showWallGlow: true, showGlow: true, showTrails: true, trailThickness: 0.8 };

  it("keeps the room of a five-digit count from the first frame, so the hook beside it never changes its lines", () => {
    const run = { antiActive: false, pourActive: false, empty: false, left: 300, count: 300 };
    for (const locale of LOCALES) {
      const m = messages[locale];
      for (const [width, height] of [[1080, 1920], [500, 500], [1280, 720], [1080, 1350]] as const) {
        const { geometry } = headPlace(width, height);
        const at = (view: typeof run & { collisions: number }) => {
          beginHead(emptyHead(), undefined, locale);
          handHook(m.ClipHooks.collide);
          handCounter(collideHouseCounter(view, m.Simulator.canvasCollideCount, m.Simulator.canvasCollideLeft, locale), collideHouseReserve(view, locale));
          const lay = headLayout(hookFaces(), endHead()!, geometry);
          return [lay.size, ...lay.lines];
        };
        const first = at({ ...run, collisions: 0 });
        expect(first.slice(1).join(" "), locale).toBe(m.ClipHooks.collide);
        for (const collisions of [7, 999, 1000, 9_999, 10_000, 40_650, 99_999]) expect(at({ ...run, collisions }), `${locale} ${width}x${height} ${collisions}`).toEqual(first);
      }
    }
    // the pour counts of a total and keeps its own room; a verdict and a frame outside the look are left alone
    const pour = { ...run, pourActive: true, collisions: 40_650 };
    beginHead(emptyHead(), undefined, "en");
    handCounter(collideHouseCounter(pour, "collisions", "orbs left", "en"), collideHouseReserve(pour, "en"));
    expect(endHead()!.reserve).toBe(counterReserve({ value: "300", unit: "/ 300" }));
    beginHead(emptyHead(), undefined, "en");
    handVerdict("Empty.", { value: "300", label: "orbs poured out" });
    handCounter(collideHouseCounter({ ...run, collisions: 7 }, "collisions", "orbs left", "en"), collideHouseReserve(run, "en"));
    expect(endHead()!.reserve).toBeUndefined();
    expect(() => handCounter("1", collideHouseReserve({ ...run }))).not.toThrow();
    expect(canvasSource).toContain("L.locale), collideHouseReserve(cpView, L.locale));");
  });

  it("maps the physics' size buckets onto the ramp: the biggest vermilion, the smallest bone, a run of one size all vermilion", () => {
    // (the physics: hue 10 for the smallest, 260 for the biggest, in buckets of 15 degrees)
    expect(collideHouseShare(0, true)).toBe(1);
    expect(collideHouseShare(17, true)).toBe(0);
    for (let b = 1; b <= 17; b++) expect(collideHouseShare(b, true)).toBeLessThanOrEqual(collideHouseShare(b - 1, true));
    expect(collideHouseColor(0, true)).toBe(clipRamp(1));
    expect(collideHouseColor(17, true)).toBe(CLIP.vermilion);
    for (let b = 0; b < HUE_BUCKETS; b++) {
      expect(collideHouseColor(b, true)).toMatch(HEX);
      expect(collideHouseColor(b, false)).toBe(CLIP.vermilion);
      expect(collideHouseShare(b, false)).toBe(0);
    }
    expect(collideHouseColor(99, true)).toBe(collideHouseColor(HUE_BUCKETS - 1, true));
  });

  it("draws one bone stage at the look's weight and flat discs on the ramp, with no streak, sparkle, light or word", () => {
    const e = engineOf("collide");
    expect(step(e, () => e.getCollideView().collisions >= 50)).toBe(true);
    const view = e.getCollideView();
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    drawCollideArena(g, view, opts);
    drawCollideBodies(g, e.getBalls(), view, opts);
    const plate: CollideLabelPlate = { x: 1, y: 1, w: 1, h: 1 };
    drawCollideOverlay(g, 1080, 1080, view, "Anti-collision", plate);
    expect(flat(ctx, drawn)).toBe(true);
    expect(balanced(ctx)).toBe(true);
    expect(texts(drawn)).toEqual([]);
    expect(drawn.some((d) => d.name === "fillRect")).toBe(false);
    for (const d of drawn) expect(ofTheLook(inkOf(d)), JSON.stringify(d)).toBe(true);
    const stage = drawn.find((d) => d.name === "stroke")!;
    expect([stage.stroke, stage.width, stage.alpha]).toEqual([h.color, h.line, 1]);
    // the orbs: solid, one fill a size bucket, each a colour of the ramp
    const fills = drawn.filter((d) => d.name === "fill");
    expect(fills.length).toBeGreaterThan(3);
    for (const d of fills) expect(d.alpha).toBe(1);
    expect(new Set(fills.map((d) => d.fill)).size).toBe(fills.length);
    expect(drawn.filter((d) => d.name === "stroke").length).toBe(1);
    expect(collideHouseChapter(view)).toBe(0);
    expect(collideHouseCounter(view, "collisions", "orbs left", "en")).toEqual({ value: new Intl.NumberFormat("en").format(view.collisions), unit: "", label: "collisions" });
  });

  it("draws the closed stage as large as the look's other rings and has stepped back to the engine's own when it opens", () => {
    const e = engineOf("collide");
    expect(step(e, () => e.getCollideView().collisions >= 50)).toBe(true);
    const view = e.getCollideView();
    const f = view.field!;
    const side = Math.min(f.canvasWidth, f.canvasHeight);
    const near = collideHouseZoom(view, side)!;
    expect(near.k * f.radius).toBeCloseTo(COLLIDE_HOUSE_CLOSE.radius * side, 6);
    expect(near.k * f.cx + near.x).toBeCloseTo(f.canvasWidth / 2, 6);
    expect(near.k * f.cy + near.y).toBeCloseTo(f.canvasHeight / 2, 6);
    // on the way back it only shrinks, inside the square, and is the engine's own from the tick the stage opens
    const at = (1000 * view.settings.pourAt!) / view.tickMs;
    let last = near.k;
    for (let ms = COLLIDE_HOUSE_CLOSE.backMs; ms > 0; ms -= 50) {
      const z = collideHouseZoom({ ...view, tick: at - ms / view.tickMs }, side)!;
      expect(z.k).toBeLessThanOrEqual(last + 1e-9);
      expect(z.k * (f.cy - f.radius) + z.y).toBeGreaterThanOrEqual((f.canvasHeight - side) / 2);
      last = z.k;
    }
    expect(last).toBeLessThan(1.02);
    expect(collideHouseZoom({ ...view, tick: at }, side)).toBeNull();
    expect(collideHouseZoom({ ...view, pourActive: true }, side)).toBeNull();
    // (a run that never pours fills the square as it is)
    expect(collideHouseZoom({ ...view, settings: { ...view.settings, pourAt: 0 } }, side)).toBeNull();
  });

  it("turns the orbs hollow at the switch, with the stage struck once and no flash or plate", () => {
    const e = engineOf("collide");
    expect(step(e, () => e.getCollideView().antiActive, 60 * 20)).toBe(true);
    for (let k = 0; k < 40; k++) e.update(1000 / 60, 0); // (past the fade: wholly hollow)
    const view = e.getCollideView();
    expect(view.pourActive).toBe(false);
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    drawCollideArena(g, view, opts);
    drawCollideBodies(g, e.getBalls(), view, opts);
    const plate: CollideLabelPlate = { x: 1, y: 1, w: 1, h: 1 };
    drawCollideOverlay(g, 1080, 1080, view, "Anti-collision", plate);
    expect(plate.w).toBe(0);
    expect(flat(ctx, drawn)).toBe(true);
    expect(texts(drawn)).toEqual([]);
    expect(drawn.some((d) => d.name === "fillRect")).toBe(false);
    expect(drawn.some((d) => d.name === "fill")).toBe(false); // (no orb is filled: outlines that cross)
    const outlines = drawn.filter((d) => d.name === "stroke" && d.width < h.line && d.stroke !== h.color);
    expect(outlines.length).toBeGreaterThan(3);
    for (const d of outlines) expect(d.stroke).toMatch(HEX);
    expect(collideHouseChapter(view)).toBe(1);
    expect(collideHouseCounter(view, "collisions", "orbs left").label).toBe("collisions");
  });

  it("opens the stage for the pour, fills the orbs again and counts the orbs left to the empty stage", () => {
    const e = engineOf("collide");
    expect(step(e, () => e.getCollideView().pourActive, 60 * 25)).toBe(true);
    for (let k = 0; k < 60; k++) e.update(1000 / 60, 0);
    const view = e.getCollideView();
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 60_000);
    const { ctx, g, drawn } = recorder();
    drawCollideArena(g, view, opts);
    drawCollideBodies(g, e.getBalls(), view, opts);
    expect(flat(ctx, drawn)).toBe(true);
    expect(texts(drawn)).toEqual([]); // (no numeral behind the orbs)
    const arc = ctx.calls.find((c) => c.name === "arc")!;
    expect(Math.abs((arc.args[4] as number) - (arc.args[3] as number))).toBeLessThan(2 * Math.PI); // (an open line)
    expect(drawn.find((d) => d.name === "stroke")!.stroke).toBe(h.color);
    expect(drawn.filter((d) => d.name === "fill").length).toBeGreaterThan(3);
    for (const d of drawn.filter((d) => d.name === "fill")) expect(d.alpha).toBe(1);
    expect(collideHouseChapter(view)).toBe(2);
    expect(collideHouseCounter(view, "collisions", "orbs left")).toEqual({ value: String(view.left), unit: `/ ${view.count}`, label: "orbs left" });
    expect(collideHouseChapter({ antiActive: true, pourActive: true, empty: true })).toBe(3);
  });

  it("draws what it drew in every other look: hues, the flash and the caption on its plate, in the shared type", () => {
    const e = engineOf("collide");
    step(e, () => e.getCollideView().antiActive, 60 * 20);
    const view = e.getCollideView();
    const { g, drawn } = recorder();
    drawCollideArena(g, view, opts);
    drawCollideBodies(g, e.getBalls(), view, opts);
    const plate: CollideLabelPlate = { x: 0, y: 0, w: 0, h: 0 };
    drawCollideOverlay(g, 1080, 1080, view, "Anti-collision", plate);
    expect(plate.w).toBeGreaterThan(0);
    expect(drawn.some((d) => /hsl/.test(String(d.fill)) || /hsl/.test(String(d.stroke)))).toBe(true);
    expect(texts(drawn).map((t) => t.args[0])).toEqual(["Anti-collision"]);
    for (const t of texts(drawn)) expect(t.font).toMatch(/"Archivo", sans-serif$/);
  });
});

describe("Brick Smash in the house look", () => {
  const opts: BrickRebuildRenderOptions = { dpr: 1, hudOn: false };

  it("lays the built-in pictures in the look's own flat colours, the box a bone line of the look's weight", () => {
    expect(BRICK_HOUSE.paper).toBe(BRICK_REBUILD_LOOK.backgroundColors[0]);
    expect(BRICK_HOUSE.line).toBe(BR_COLOURS.paddle);
    const e = engineOf("brickRebuild");
    expect(step(e, () => e.getBrickRebuildView().bricks < e.getBrickRebuildView().total)).toBe(true);
    const view = e.getBrickRebuildView();
    const layer = new BrickRebuildLayer();
    const old = recorder();
    layer.drawStage(old.g, view, opts);
    const h = beginHouse(1080, CLIP.bone, CLIP.ground, 100); // (the start's hold: the box is struck with every field's line)
    const house = recorder();
    layer.drawStage(house.g, view, opts);
    const border = house.drawn.find((d) => d.name === "stroke")!;
    expect([border.stroke, border.width]).toEqual([CLIP.bone, h.line]);
    expect(h.line).toBeGreaterThan(clipLine(1080));
    const oldBorder = old.drawn.find((d) => d.name === "stroke")!;
    expect([oldBorder.stroke, oldBorder.width]).toEqual([BR_COLOURS.border, 1.5]);
    // the bricks line under the box is the head block's in the look; in every other look it stays, in the shared type
    expect(texts(house.drawn)).toEqual([]);
    expect(texts(old.drawn).map((t) => t.args[0])).toEqual([`${view.bricks} bricks`]);
    for (const t of texts(old.drawn)) expect(t.font).toMatch(/^600 [\d.]+px "Archivo", sans-serif$/);
    // (everything else of the stage is drawn at the same places, in the look's colours)
    expect(house.drawn.filter((d) => d.name !== "fillText").length).toBe(old.drawn.filter((d) => d.name !== "fillText").length);
  });

  it("has a colour of the look for every colour of the built-in pictures, and keeps a visitor's picture on its paper", () => {
    for (const [source, own] of [["emblem", BR_EMBLEM_PALETTE], ["text", BR_TEXT_PALETTE], ["mandala", BR_MANDALA_PALETTE]] as const) {
      const picture = { cols: 1, rows: 1, palette: [...own], colours: new Uint8Array(1) };
      const colours = brickPalette({ pictureSource: source, picture }, true);
      expect(colours.length, source).toBeGreaterThanOrEqual(own.length);
      expect(new Set(colours).size, source).toBe(colours.length);
      for (const c of colours) {
        expect(CLIP_SET, source).toContain(c);
        expect(clipContrast(c, CLIP.ground), source).toBeGreaterThan(4.5);
      }
      // (any other look: the picture's own palette, the very same list)
      expect(brickPalette({ pictureSource: source, picture }, false), source).toBe(picture.palette);
      expect(brickHousePaper({ pictureSource: source }), source).toBe(false);
    }
    const own = { cols: 1, rows: 1, palette: ["#101018", "#ffffff"], colours: new Uint8Array(1) };
    expect(brickPalette({ pictureSource: "upload", picture: own }, true)).toBe(own.palette);
    expect(brickHousePaper({ pictureSource: "upload" })).toBe(true);
  });

  it("draws the balls as flat discs of the run's ball colour in the look, hollow in every other", () => {
    const e = engineOf("brickRebuild");
    expect(step(e, () => e.getBalls().length > 0)).toBe(true);
    const view = e.getBrickRebuildView();
    const layer = new BrickRebuildLayer();
    const balls = e.getBalls().map((b) => ({ ...b, color: "#ff5a36" }));
    const old = recorder();
    layer.drawBodies(old.g, view, balls, opts);
    expect(new Set(old.drawn.filter((d) => d.name === "fill").map((d) => d.fill))).toEqual(new Set([BR_COLOURS.ballFill]));
    expect(old.drawn.filter((d) => d.name === "stroke").length).toBeGreaterThan(0);
    beginHouse(1080, CLIP.bone, CLIP.ground, 100);
    const house = recorder();
    layer.drawBodies(house.g, view, balls, opts);
    expect(new Set(house.drawn.filter((d) => d.name === "fill").map((d) => d.fill))).toEqual(new Set(["#ff5a36"]));
    expect(house.drawn.filter((d) => d.name === "stroke")).toEqual([]);
  });

  it("draws the box as tall as the square allows, over the watermark's corner, and leaves the circle and the paddle's box as they are", () => {
    const view = engineOf("brickRebuild").getBrickRebuildView();
    const f = view.field;
    const side = 2 * Math.min(f.cx, f.cy);
    const z = brickHouseZoom(view, side)!;
    const top = f.cy - side / 2;
    expect(z.k).toBeGreaterThan(1.1);
    expect(z.k * f.cx + z.x).toBeCloseTo(f.cx, 6);
    expect(z.k * f.y0 + z.y).toBeGreaterThanOrEqual(top + BRICK_HOUSE_BOX.top * side - 1e-6);
    expect(z.k * f.y1 + z.y).toBeLessThanOrEqual(top + BRICK_HOUSE_BOX.bottom * side + 1e-6);
    expect(z.k * (f.x1 - f.x0)).toBeLessThanOrEqual(BRICK_HOUSE_BOX.width * side + 1e-6);
    expect(brickHouseZoom({ ...view, paddleOn: true }, side)).toBeNull();
    expect(brickHouseZoom({ ...view, field: { ...f, layout: "mandala" } }, side)).toBeNull();
  });

  it("draws the box's line outside the walls, at rest and struck: no brick lies on it", () => {
    const view = engineOf("brickRebuild").getBrickRebuildView();
    const f = view.field;
    const opts = { dpr: 1, hudOn: true } as unknown as BrickRebuildRenderOptions;
    const box = (sinceStart: number) => {
      const h = beginHouse(1080, CLIP.bone, CLIP.ground, sinceStart);
      const { g, ctx } = recorder();
      const rects: number[][] = [];
      ctx.rect = (...r: number[]) => void rects.push([...r, ctx.lineWidth]);
      new BrickRebuildLayer().drawStage(g, view, opts);
      return { line: h.line, rect: rects[0] };
    };
    for (const since of [0, 60_000]) {
      const { line, rect } = box(since);
      const [x, y, w, tall, width] = rect;
      expect(width).toBe(line);
      expect([x + width / 2, y + width / 2, x + w - width / 2, y + tall - width / 2].map((v) => Math.round(1e6 * v))).toEqual([f.x0, f.y0, f.x1, f.y1].map((v) => Math.round(1e6 * v)));
    }
    expect(box(0).line).toBeGreaterThan(box(60_000).line);
  });

  it("counts the bricks standing of the whole picture under a label of its own", () => {
    expect(brickHouseCounter({ bricks: 827, total: 900 }, "bricks")).toEqual({ value: "827", unit: "/ 900", label: "bricks" });
    expect(brickHouseCounter({ bricks: 0, total: 900 }, "cegły")).toEqual({ value: "0", unit: "/ 900", label: "cegły" });
  });
});
