import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArenaLayer, DEFAULT_ARENA_LABELS, type ArenaRenderOptions } from "@/components/simulator/arenaRenderer";
import { BATTLE_HOUSE_HIT_SWELL, BATTLE_HOUSE_WON } from "@/components/simulator/battleHouseRenderer";
import { teamChoiceNames } from "@/components/simulator/FinderOutcomeFields";
import { DEFAULT_HOUSE_WORDS } from "@/components/simulator/houseEvents";
import { LAND_CLAIM_HOUSE_ROWS, landClaimHouseBlocks } from "@/components/simulator/landClaimHouseRenderer";
import { DEFAULT_LAND_CLAIM_LABELS, LandClaimLayer, type LandClaimRenderOptions } from "@/components/simulator/landClaimRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { HOUSE_HATCH_STEP, HOUSE_WON, drawHouseHatch, drawHouseLives, houseLead, houseSideColor, houseSideName, houseSideNames, houseSides, houseWonGround, sideWords } from "@/components/simulator/sideHouse";
import { SB_HOUSE_LIVES_MAX, SB_HOUSE_THREAD } from "@/components/simulator/stringBattleHouseRenderer";
import { DEFAULT_STRING_BATTLE_LABELS, StringBattleLayer, type StringBattleRenderOptions } from "@/components/simulator/stringBattleRenderer";
import { DEFAULT_STRING_CIRCLE_LABELS, StringCircleLayer } from "@/components/simulator/stringCircleRenderer";
import { DEFAULT_TERRITORY_LABELS, TerritoryLayer, type TerritoryRenderOptions } from "@/components/simulator/territoryRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipHair, clipLine, clipMix, houseLookDraws } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { HEAD, HEAD_LABEL_SWATCH, beginHead, drawHead, emptyHead, endHead, headPlace, headRightWidth, type HeadFrame } from "@/lib/recording/headBlock";
import { defaultSettings, settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- The four contests between sides in the house look: Battle, String Battle (its web style),
 * Territory and Land Claim (its wall layout); the other styles and the pyramid are in tests/houseStyles.test.ts. A side takes the ordered set's colour (vermilion against cobalt first) and
 * that colour's name, a numeral stands on its tile in the ground colour, health and tug bars are hairlines, lost ground is
 * hatched or a ghost outline, and the frame is flat: no glow, no gradient, no see-through paint. The count is the head
 * block's counter (a side's square before its label where one side leads) and the ending its verdict, with the winner's
 * square. In every other look each renderer draws what it drew.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const SIDE_MODES = ["battle", "territory", "stringBattle", "landClaim"] as const;
/** The start looks of the four modes (the modes tool's start settings). */
const START: Record<(typeof SIDE_MODES)[number], string> = {
  battle: "mode=battle&s=700&btn=12",
  territory: "mode=territory&tye=2&tyr=4",
  stringBattle: "mode=stringBattle&sbv=1&sbd=25&sbb=0",
  landClaim: "mode=landClaim",
};
const HEX = /^#[0-9a-f]{6}$/;
const SIDE = 1080;
const STEP = 1000 / 60;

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

const KEPT = ["fillStyle", "strokeStyle", "lineWidth", "lineCap", "lineJoin", "globalAlpha", "globalCompositeOperation", "font", "textAlign", "textBaseline", "shadowColor", "shadowBlur"];

/** A fake canvas whose drawing calls remember the state they were made with, and whose save() and restore() keep that state as a canvas does. */
function recorder(side = SIDE): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  const stack: Record<string, unknown>[] = [];
  const save = ctx.save as () => unknown;
  const restore = ctx.restore as () => unknown;
  ctx.save = () => {
    stack.push(Object.fromEntries(KEPT.map((key) => [key, ctx[key]])));
    return save();
  };
  ctx.restore = () => {
    Object.assign(ctx, stack.pop() ?? {});
    return restore();
  };
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect", "drawImage"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}

const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
const gradients = (ctx: FakeContext) => ctx.calls.filter((c) => /Gradient/.test(c.name)).length;
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => String(d.fill));
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke" || d.name === "strokeRect").map((d) => String(d.stroke));
const words = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText").map((d) => String(d.args[0]));

/**
 * A house frame is flat: nothing glows, no gradient is made, every colour is one flat #rrggbb, every body is filled at
 * full strength (only the shared events' lines fade: a widening ring, the pieces, a strike), and the context is left as it
 * was found.
 */
function expectFlat(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  expect(drawn.filter((d) => d.blur !== 0), label).toEqual([]);
  expect(drawn.filter((d) => d.alpha !== 1 && d.name !== "stroke").map((d) => d.name), label).toEqual([]);
  expect(gradients(ctx), label).toBe(0);
  for (const color of [...fills(drawn), ...strokes(drawn)]) expect(color, label).toMatch(HEX);
  expect(ctx.globalCompositeOperation, label).toBe("source-over");
  expect(ctx.shadowBlur, label).toBe(0);
  expect(ctx.globalAlpha, label).toBe(1);
  expect(balanced(ctx), label).toBe(true);
}

/** Today's look is not flat: it glows, shades, pastes a sprite or draws in see-through colours (so the house branch was not taken). */
function expectOwnLook(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  const soft = drawn.some((d) => d.blur !== 0 || d.alpha !== 1) || gradients(ctx) > 0 || [...fills(drawn), ...strokes(drawn)].some((c) => !HEX.test(c)) || drawn.some((d) => d.name === "drawImage");
  expect(soft, label).toBe(true);
}

/** The engine of a link at its start settings, on a square page. */
function engineOf(query: string, seed = 2, side = SIDE): PhysicsEngine {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, { width: side, height: side }), s.mode, modeSettingsOfSettings(s), seed);
}

function run(engine: PhysicsEngine, seconds: number, until?: () => boolean) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (until?.()) return;
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
  }
}

/** Opens the look and the head block for one frame; `shut()` closes both and gives the block's words back. */
function frameOpen(runMs = Infinity, side = SIDE): { head: HeadFrame; shut: () => HeadFrame } {
  beginHouse(side, CLIP.bone, CLIP.ground, runMs);
  houseSides(null);
  const head = beginHead(emptyHead());
  return {
    head,
    shut: () => {
      endHead();
      endHouse();
      return head;
    },
  };
}

const SET = new Set<string>(CLIP_SET);
const NAMES = DEFAULT_HOUSE_WORDS.sideNames!.split(", ");
const arenaOptions = (): ArenaRenderOptions => ({ wallColor: () => "#38bdf8", wallThickness: 4, showWallGlow: true, showGlow: true, showTrails: true, roster: null, showNames: false, numbers: true, labels: DEFAULT_ARENA_LABELS });
const territoryOptions = (nowMs: number): TerritoryRenderOptions => ({ dpr: 1, roster: [], showNames: false, showTrails: true, trailThickness: 1, wallThickness: 4, labels: DEFAULT_TERRITORY_LABELS, nowMs });
const stringOptions = (nowMs: number): StringBattleRenderOptions => ({ dpr: 1, roster: [], showNames: false, wallThickness: 4, labels: DEFAULT_STRING_BATTLE_LABELS, nowMs, simDtMs: STEP, contacts: null, width: SIDE, height: SIDE });
const landOptions = (nowMs: number): LandClaimRenderOptions => ({ dpr: 1, roster: [], showNames: false, showTrails: true, wallThickness: 4, labels: DEFAULT_LAND_CLAIM_LABELS, nowMs });
const FRAME = { inset: 0, dtMs: STEP, teamBanner: false };

/** The paths the block map batches its blocks in (the test's world has no Path2D). */
class FakePath {
  moveTo() {}
  lineTo() {}
  closePath() {}
  rect() {}
  arc() {}
}

afterEach(() => {
  endHead();
  endHouse();
  houseSides(null);
  vi.unstubAllGlobals();
});

describe("the sides of a contest (sideHouse.ts)", () => {
  it("are on the look's list, each with its renderer's house drawing", () => {
    for (const mode of SIDE_MODES) {
      expect(HOUSE_MODES, mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
    }
    for (const file of ["battleHouseRenderer.ts", "territoryHouseRenderer.ts", "stringBattleHouseRenderer.ts", "landClaimHouseRenderer.ts", "sideHouse.ts"]) {
      const source = read(`src/components/simulator/${file}`);
      expect(source, file).toContain("--- plate-redesign ---");
      // flat by construction: no shadow, no gradient, no see-through paint, no hue wheel, no emoji face
      expect(source, file).not.toMatch(/shadowBlur = [^0]|shadowColor|create(Linear|Radial|Conic)Gradient|rgba\(|hsla?\(|Emoji/);
    }
  });

  it("take the ordered set: vermilion against cobalt first, then amber and viridian, and a visitor's own colour before it", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => houseSideColor(i))).toEqual([CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.bone, CLIP.violet, CLIP.rose, CLIP.teal]);
    expect(houseSideColor(8)).toBe(CLIP.vermilion);
    expect(houseSideColor(1, "#123456")).toBe("#123456");
    expect([houseSideColor(1, ""), houseSideColor(1, null)]).toEqual([CLIP.cobalt, CLIP.cobalt]);
  });

  it("go by their colour's name in the page's language, as the page hands the words over", () => {
    houseSides(null);
    expect([0, 1, 2, 3].map((i) => houseSideName(i))).toEqual(["Red", "Blue", "Amber", "Green"]);
    expect(houseSideName(9)).toBe("Blue");
    expect(sideWords()).toMatchObject({ leads: "leads", left: "left", health: "health left", board: "of the board", land: "of the land" });
    houseSides({ ...DEFAULT_HOUSE_WORDS, sideNames: pl.Simulator.canvasHouseSideNames, sideLeads: "prowadzi" });
    expect([houseSideName(0), houseSideName(1), houseSideName(7), houseSideName(8), sideWords().leads]).toEqual(["Czerwony", "Niebieski", "Morski", "Czerwony", "prowadzi"]);
    // a list cut short still names every side: it starts over
    houseSides({ ...DEFAULT_HOUSE_WORDS, sideNames: " Rojos ,Azules," });
    expect([houseSideName(0), houseSideName(1), houseSideName(2)]).toEqual(["Rojos", "Azules", "Rojos"]);
    houseSides({ ...DEFAULT_HOUSE_WORDS, sideNames: "" });
    expect(houseSideName(2)).toBe("Amber");
    // the three languages name eight sides in one message, and every word the head block is handed, none in capitals
    const keys = ["canvasHouseSideNames", "canvasHouseSideLeads", "canvasHouseSideLeft", "canvasHouseBattleHealth", "canvasHouseTyBoard", "canvasHouseLcLand", "canvasHouseSbThreads", "canvasHouseSbHeld", "canvasHouseSbCuts", "canvasHouseSbDuel"];
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      const m = messages.Simulator as Record<string, string>;
      for (const key of keys) {
        expect(m[key], `${locale} Simulator.${key}`).toMatch(/\S/);
        expect(m[key], `${locale} Simulator.${key}`).not.toMatch(/\p{Lu}{2}|[!¡;()–—]/u);
      }
      const sides = m.canvasHouseSideNames.split(", ");
      expect([sides.length, new Set(sides).size], locale).toEqual([8, 8]);
      for (const side of sides) expect(side, `${locale} ${side}`).toMatch(/^\p{Lu}\p{Ll}+$/u);
    }
    expect(en.Simulator.canvasHouseSideNames).toBe(DEFAULT_HOUSE_WORDS.sideNames);
    // the page hands them over in the house words, a line a word (decision 20: single label lines)
    const page = read("src/components/simulator/Simulator.tsx");
    for (const [field, key] of [["sideNames", "SideNames"], ["sideLeads", "SideLeads"], ["sideLeft", "SideLeft"], ["battleHealth", "BattleHealth"], ["tyBoard", "TyBoard"], ["lcLand", "LcLand"], ["sbThreads", "SbThreads"], ["sbHeld", "SbHeld"], ["sbCuts", "SbCuts"], ["sbDuel", "SbDuel"]]) {
      expect(page, field).toContain(`${field}: t("Simulator.canvasHouse${key}"),`);
    }
    expect(read("src/components/simulator/Canvas.tsx")).toContain("else houseSides(labelsRef.current?.houseWords);");
  });

  it("are a side each, not a crowd: the verdict takes one name in the singular, in the three languages", () => {
    // ("Wygrywa: Czerwony.", "Gana Rojo.", as Race's own names are)
    for (const m of [pl, es]) {
      const names = m.Simulator.canvasHouseSideNames.split(", ");
      expect([names[0], names[1]]).toEqual([m.Controls.rcName1, m.Controls.rcName2]);
      expect(names[3]).toBe(m.Controls.rcName3);
    }
  });

  it("have one name on the page and in the clip: the finder's winners are the clip's colours in the look, the palette's in any other", () => {
    const say = (kind: "team" | "ball", n: number) => `${kind} ${n}`;
    const list = en.Simulator.canvasHouseSideNames;
    const contests = [
      ["stringBattle", { sbBalls: 4, sbStyle: "web" }, ["HOTPINK", "AQUA", "ACID", "VIOLET"]],
      ["territory", { tyTeams: 4 }, ["PINK", "CYAN", "LIME", "GOLD"]],
    ] as const;
    for (const [mode, count, palette] of contests) {
      const s = { ...defaultSettings(mode), ...count, teams: [], themeId: "plate" };
      expect(teamChoiceNames(s, say, undefined, list), mode).toEqual(["Red", "Blue", "Amber", "Green"]);
      expect(teamChoiceNames({ ...s, themeId: "neon" }, say, undefined, list), mode).toEqual(palette);
      expect(teamChoiceNames(s, say), mode).toEqual(palette); // (a page that hands no names over keeps the palette's)
      // the visitor's own roster first, as on the canvas
      expect(teamChoiceNames({ ...s, teams: [{ name: "Ada", color: "#00ff00", emoji: "" }, { name: "", color: "#0000ff", emoji: "" }] }, say, undefined, list), mode).toEqual(["Ada", "team 2", "Amber", "Green"]);
    }
    for (const [mode, count] of [["maze", { mzBalls: 3 }], ["landClaim", { lcTeams: 3 }]] as const) {
      const s = { ...defaultSettings(mode), ...count, teams: [], themeId: "plate" };
      expect(teamChoiceNames(s, say, undefined, pl.Simulator.canvasHouseSideNames), mode).toEqual(["Czerwony", "Niebieski", "Bursztynowy"]);
      expect(teamChoiceNames({ ...s, themeId: "neon" }, say, undefined, list), mode).not.toContain("Red");
    }
    // every layout of a contest goes by them: String Battle's circle too, whose countries are another look's; a mode that has
    // no sides of its own does not
    expect(teamChoiceNames({ ...defaultSettings("landClaim"), lcLayout: "pyramid", lcTeams: 3, teams: [], themeId: "plate" }, say, undefined, list)).toEqual(["Red", "Blue", "Amber"]);
    expect(teamChoiceNames({ ...defaultSettings("stringBattle"), sbStyle: "circle", sbBalls: 3, teams: [], themeId: "plate" }, say, undefined, list)).toEqual(["Red", "Blue", "Amber"]);
    expect(houseSideNames({ mode: "classic", themeId: "plate" }, 3, list)).toBeNull();
    // past the eight a list to pick from tells two apart
    expect(houseSideNames({ mode: "maze", themeId: "plate" }, 10, list)!.slice(7)).toEqual(["Teal", "Red 2", "Blue 2"]);
  });

  it("draws every layout a mode has: String Battle's three styles and Land Claim's wall and pyramid open the look alike", () => {
    vi.stubGlobal("document", fakeDocument());
    // (one rule for the canvas, the mode's name: no style or layout is kept out)
    expect([...SIDE_MODES].map((mode) => houseLookDraws(mode))).toEqual([true, true, true, true]);
    const layouts = [
      ["mode=stringBattle", "web", false],
      ["mode=stringBattle&sbst=neon", "neon", false],
      ["mode=stringBattle&sbst=circle", "circle", true],
    ] as const;
    expect(layouts.map(([query]) => engineOf(query).getStringBattleView().settings.style)).toEqual(layouts.map(([, style]) => style));
    expect([!!engineOf("mode=landClaim").getLandClaimView().pyramid, !!engineOf("mode=landClaim&lcl=pyramid").getLandClaimView().pyramid]).toEqual([false, true]);
    // each layout names its first side as the page does: the ordered set's first
    for (const [query, style, circle] of layouts) {
      const engine = engineOf(query);
      const view = engine.getStringBattleView();
      const layer = circle ? new StringCircleLayer() : new StringBattleLayer();
      frameOpen(0);
      if (layer instanceof StringCircleLayer) layer.drawStage(recorder().g, view, engine.getBalls(), { dpr: 1, roster: [], showNames: false, wallThickness: 4, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: 0, width: SIDE, height: SIDE });
      else layer.drawStage(recorder().g, view, engine.getBalls(), stringOptions(0));
      expect([layer.nameOf(0), layer.nameOf(1), layer.colorOf(0), layer.colorOf(1)], style).toEqual(["Red", "Blue", CLIP.vermilion, CLIP.cobalt]);
      endHead();
      endHouse();
    }
    const canvas = read("src/components/simulator/Canvas.tsx");
    expect(canvas).toContain("const house = houseRef.current && houseLookDraws(engine.getCurrentModeName());");
  });

  it("shows who leads: the side the mode names, else the one that holds the most, and no square while two are level", () => {
    expect(houseLead([10, 30, 20], 3)).toEqual({ side: 1, alone: true });
    expect(houseLead([10, 30, 20], 3, 2)).toEqual({ side: 2, alone: false }); // (the mode's own leader, inside its margin)
    expect(houseLead([30, 10], 2, 0)).toEqual({ side: 0, alone: true });
    expect(houseLead([24, 24], 2)).toEqual({ side: 0, alone: false });
    expect(houseLead([0, 0, 0, 0], 4)).toEqual({ side: 0, alone: false });
    expect(houseLead(Int32Array.from([5, 9, 9, 1]), 4)).toEqual({ side: 1, alone: false });
    // (only the sides playing are read, and a leader that is no side is not believed)
    expect(houseLead([5, 9, 40], 2)).toEqual({ side: 1, alone: true });
    expect(houseLead([5, 9], 2, 7)).toEqual({ side: 1, alone: true });
  });

  it("hatches lost ground in hairlines and counts lives in small squares, a lost one a ghost outline", () => {
    const h = beginHouse(SIDE);
    const hatch = recorder();
    drawHouseHatch(hatch.g, 0, 0, 220, 110, h);
    expect(strokes(hatch.drawn)).toEqual([CLIP.hatch]);
    expect(hatch.drawn[0].width).toBe(h.hair);
    // one line a step of the world's grid across the box's width and height
    const lines = hatch.ctx.calls.filter((c) => c.name === "moveTo").length;
    expect(lines).toBeGreaterThanOrEqual(Math.floor((220 + 110) / HOUSE_HATCH_STEP));
    expect(lines).toBeLessThanOrEqual(Math.ceil((220 + 110) / HOUSE_HATCH_STEP) + 2);
    expectFlat(hatch.ctx, hatch.drawn, "hatch");
    const lives = recorder();
    drawHouseLives(lives.g, 100, 100, 5, 3, 12, CLIP.amber, h);
    expect(fills(lives.drawn)).toEqual([CLIP.amber, CLIP.amber, CLIP.amber]);
    expect(strokes(lives.drawn)).toEqual([CLIP.ghost, CLIP.ghost]);
    expectFlat(lives.ctx, lives.drawn, "lives");
  });
});

describe("the head block's counter under a side's square", () => {
  const g = headPlace(1080, 1920).geometry;

  it("keeps room for the square before the label and draws it in the side's colour, never a coloured word", () => {
    const plain = recorder(1920);
    const head = { ...emptyHead(), hook: "Who takes the board?", counter: { value: "58", unit: "%", label: "leads" } };
    const width = headRightWidth(plain.g, head, g);
    const withSquare = { ...head, counter: { ...head.counter, swatch: CLIP.vermilion } };
    const side = HEAD_LABEL_SWATCH.side * HEAD.label * g.k;
    plain.g.font = "";
    expect(headRightWidth(plain.g, withSquare, g)).toBeGreaterThanOrEqual(width);
    // a label wider than its numeral: the square and its gap are the difference
    const wide = { ...head, counter: { value: "5", unit: "", label: "most threads" } };
    const wideSquare = { ...wide, counter: { ...wide.counter, swatch: CLIP.cobalt } };
    expect(headRightWidth(plain.g, wideSquare, g) - headRightWidth(plain.g, wide, g)).toBeCloseTo(side + HEAD_LABEL_SWATCH.gap * HEAD.label * g.k, 6);
    const drawn = recorder(1920);
    drawHead(drawn.g, { ...emptyHead(), ...wideSquare }, g);
    const squares = drawn.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.cobalt);
    expect(squares).toHaveLength(1);
    expect([squares[0].args[2], squares[0].args[3]]).toEqual([side, side]);
    // the label's own words stay the quiet ink: the colour is the square's alone
    const label = drawn.drawn.find((d) => d.name === "fillText" && d.args[0] === "most threads")!;
    expect(label.fill).not.toBe(CLIP.cobalt);
    expect(Number(squares[0].args[0]) + side).toBeLessThan(Number(label.args[1]));
    const none = recorder(1920);
    drawHead(none.g, { ...emptyHead(), ...wide }, g);
    expect(none.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.cobalt)).toHaveLength(0);
  });
});

describe("Battle in the house look", () => {
  it("draws flat tiles of the ordered set with ground-colour numerals, and hands the count of squares left to the head block", () => {
    const engine = engineOf(START.battle);
    run(engine, 3);
    const view = engine.getArenaView()!;
    const layer = new ArenaLayer();
    const o = arenaOptions();
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, o);
    layer.drawBodies(rec.g, engine.getBalls(), view, o);
    layer.drawOverlay(rec.g, SIDE, SIDE, view, o);
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn, "battle");
    // the field's line is bone, the tiles the set's colours, the numerals the ground's
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
    const alive = engine.getBalls().length;
    expect(fills(rec.drawn).filter((c) => SET.has(c)).length).toBeGreaterThanOrEqual(alive);
    const numerals = rec.drawn.filter((d) => d.name === "fillText" && /^\d+$/.test(String(d.args[0])));
    expect(numerals.length).toBe(alive);
    for (const n of numerals) expect([n.fill, /Archivo Clip/.test(n.font)]).toEqual([CLIP.ground, true]);
    expect(alive).toBe(view.alive.reduce((n, a) => n + a, 0));
    expect(head.counter).toEqual({ value: String(alive), unit: `/ ${view.count}`, label: "left" });
    expect(head.verdict).toBeNull();
    expect([BATTLE_HOUSE_HIT_SWELL > 0 && BATTLE_HOUSE_HIT_SWELL < 1, BATTLE_HOUSE_WON > 0 && BATTLE_HOUSE_WON < 0.3]).toEqual([true, true]);
  });

  it("names the winner by its colour with that colour's square, and its health as the result", () => {
    const engine = engineOf(START.battle);
    run(engine, 60, () => engine.getArenaView()!.finished);
    run(engine, 1.5);
    const view = engine.getArenaView()!;
    expect([view.finished, view.winner >= 0]).toEqual([true, true]);
    const layer = new ArenaLayer();
    const o = arenaOptions();
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, o);
    layer.drawBodies(rec.g, engine.getBalls(), view, o);
    layer.drawOverlay(rec.g, SIDE, SIDE, view, o);
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn, "battle verdict");
    const index = view.winner % CLIP_SET.length;
    expect(head.verdict).toMatchObject({ text: `${NAMES[index]} wins.`, swatch: CLIP_SET[index] });
    expect(head.counter).toMatchObject({ unit: `/ ${view.maxHp}`, label: "health left" });
    expect(Number(head.counter!.value)).toBeGreaterThan(0);
    // no plate, no panel: the verdict's words are the head block's alone
    expect(words(rec.drawn).filter((w) => /wins/i.test(w))).toEqual([]);
    // the frame rests under the verdict: a wall hit as the clock stops is not left thick on the last picture
    view.wallHitMs.fill(view.timeMs);
    const still = recorder();
    const again = frameOpen(engine.getElapsedMs());
    layer.drawStage(still.g, view, o);
    again.shut();
    expect(Math.max(...still.drawn.filter((d) => d.stroke === CLIP.bone).map((d) => d.width))).toBeCloseTo(clipLine(SIDE), 6);
  });

  it("keeps today's picture in every other look, its words in sentence case", () => {
    const engine = engineOf(START.battle);
    run(engine, 3);
    const view = engine.getArenaView()!;
    const layer = new ArenaLayer();
    const rec = recorder();
    const head = beginHead(emptyHead());
    layer.drawStage(rec.g, view, arenaOptions());
    layer.drawBodies(rec.g, engine.getBalls(), view, arenaOptions());
    layer.drawOverlay(rec.g, SIDE, SIDE, view, arenaOptions());
    endHead();
    expectOwnLook(rec.ctx, rec.drawn, "battle, another look");
    expect([head.counter, head.verdict]).toEqual([null, null]);
    expect([DEFAULT_ARENA_LABELS.ko, DEFAULT_ARENA_LABELS.wins("Red"), DEFAULT_ARENA_LABELS.draw, DEFAULT_ARENA_LABELS.left(3)]).toEqual(["Out.", "Red wins.", "Draw.", "3 left"]);
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      for (const key of ["ko", "wins", "draw", "left", "battleSub", "zone"]) expect((messages.ArenaGames as Record<string, string>)[key], `${locale} ArenaGames.${key}`).not.toMatch(/\p{Lu}{2}|[!¡]/u);
    }
  });
});

describe("Territory in the house look", () => {
  it("draws the board flat in vermilion against cobalt, a ruled band with a hairline tug bar, and hands the leader's share under its square", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.territory);
    run(engine, 8);
    const view = engine.getTerritoryView();
    const layer = new TerritoryLayer();
    const o = territoryOptions(engine.getElapsedMs());
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, engine.getBalls(), o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, o, FRAME);
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn, "territory");
    expect(fills(rec.drawn)).toEqual(expect.arrayContaining([CLIP.vermilion, CLIP.cobalt]));
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
    const counter = head.counter!;
    expect(counter).toMatchObject({ unit: "%", label: "leads" });
    const share = (t: number) => Math.round((100 * view.counts[t]) / Math.max(1, view.counts[0] + view.counts[1]));
    const lead = houseLead(view.counts, view.teams, view.leader);
    expect(Number(counter.value)).toBe(share(lead.side));
    expect(lead.alone).toBe(view.counts[0] !== view.counts[1]);
    expect(counter.swatch).toBe(lead.alone ? CLIP_SET[lead.side] : undefined);
    // a level board at the start: 50 % with no square, since nobody leads
    const level = engineOf(START.territory);
    const start = frameOpen(0);
    new TerritoryLayer().drawOverlay(recorder().g, level.getTerritoryView(), territoryOptions(0), FRAME);
    expect(start.shut().counter).toEqual({ value: "50", unit: "%", label: "leads", swatch: undefined });
    // the band's words: each side's name in bone, no title in capitals
    for (const word of words(rec.drawn)) expect(word, word).not.toMatch(/\p{Lu}{2}/u);
  });

  it("keeps the band above the arena on a phone's live stage, whose page buttons would push it down onto the play", () => {
    vi.stubGlobal("document", fakeDocument());
    const PHONE = 364;
    for (const query of [START.territory, "mode=territory&tye=4"]) {
      const engine = engineOf(query, 2, PHONE);
      run(engine, 2);
      const view = engine.getTerritoryView();
      const rec = recorder(PHONE);
      const frame = frameOpen(engine.getElapsedMs(), PHONE);
      const bottom = new TerritoryLayer().drawOverlay(rec.g, view, territoryOptions(engine.getElapsedMs()), { ...FRAME, inset: 52 });
      frame.shut();
      const f = view.field;
      const low = rec.drawn.map((d) => (d.name === "fillRect" ? Number(d.args[1]) + Number(d.args[3]) : d.name === "fillText" ? Number(d.args[2]) : -Infinity));
      expect(low.some((y) => y > f.sqTop), query).toBe(true);
      expect(Math.max(...low), query).toBeLessThanOrEqual(f.gy);
      expect(bottom, query).toBeLessThanOrEqual(f.gy);
    }
  });

  it("names the winner with its square and its share of the board", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.territory);
    run(engine, 60, () => engine.getTerritoryView().finished);
    run(engine, 1.5);
    const view = engine.getTerritoryView();
    expect([view.finished, view.winner >= 0]).toEqual([true, true]);
    const layer = new TerritoryLayer();
    const o = territoryOptions(engine.getElapsedMs());
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, engine.getBalls(), o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, o, FRAME);
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn, "territory verdict");
    // (a side goes by its power's name on the start look: "Vortex wins.")
    expect(head.verdict).toMatchObject({ swatch: CLIP_SET[view.winner] });
    expect(head.verdict!.text).toMatch(/^\p{Lu}\p{Ll}+ wins\.$/u);
    expect(head.counter).toMatchObject({ unit: "%", label: "of the board" });
    expect(Number(head.counter!.value)).toBeGreaterThanOrEqual(50);
  });

  it("keeps today's picture in every other look", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.territory);
    run(engine, 8);
    const view = engine.getTerritoryView();
    const layer = new TerritoryLayer();
    const o = territoryOptions(engine.getElapsedMs());
    const rec = recorder();
    const head = beginHead(emptyHead());
    layer.drawStage(rec.g, view, engine.getBalls(), o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, o, FRAME);
    endHead();
    expectOwnLook(rec.ctx, rec.drawn, "territory, another look");
    expect([head.counter, head.verdict]).toEqual([null, null]);
    for (const word of words(rec.drawn)) expect(word, word).not.toMatch(/\p{Lu}{3}/u);
  });
});

describe("String Battle's web in the house look", () => {
  it("draws each ball's threads as lines of its colour to a bone ring, the threads it holds as its numeral, and hands the most threads held", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.stringBattle);
    run(engine, 4);
    const view = engine.getStringBattleView();
    const layer = new StringBattleLayer();
    const o = stringOptions(engine.getElapsedMs());
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, engine.getBalls(), o);
    layer.drawBodies(rec.g, view, o);
    layer.drawOverlay(rec.g, view, o, FRAME);
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn, "string battle");
    const alive = view.fighters.filter((f) => f.alive);
    // a thread is a hairline and a half, in its ball's colour
    const threads = rec.drawn.filter((d) => d.name === "stroke" && SET.has(String(d.stroke)) && Math.abs(d.width - SB_HOUSE_THREAD * clipHair(SIDE)) < 1e-9);
    expect(threads.length).toBeGreaterThanOrEqual(alive.filter((f) => f.strings.length > 0).length);
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
    const numerals = rec.drawn.filter((d) => d.name === "fillText" && /^\d+$/.test(String(d.args[0])));
    expect(numerals.map((n) => String(n.args[0])).sort()).toEqual(alive.map((f) => String(f.strings.length)).sort());
    for (const n of numerals) expect(n.fill).toBe(CLIP.ground);
    const most = Math.max(...alive.map((f) => f.strings.length));
    expect(head.counter).toMatchObject({ value: String(most), label: "most threads" });
    const leaders = alive.filter((f) => f.strings.length === most);
    expect(head.counter!.swatch).toBe(leaders.length === 1 ? CLIP_SET[leaders[0].slot % CLIP_SET.length] : undefined);
    expect(SB_HOUSE_LIVES_MAX).toBeGreaterThanOrEqual(3);
  });

  it("names the winner with its square, and what crowned it as the result", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.stringBattle);
    run(engine, 60, () => engine.getStringBattleView().finished);
    run(engine, 1);
    const view = engine.getStringBattleView();
    expect([view.finished, view.winner >= 0]).toEqual([true, true]);
    const layer = new StringBattleLayer();
    const o = stringOptions(engine.getElapsedMs());
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, engine.getBalls(), o);
    layer.drawBodies(rec.g, view, o);
    layer.drawOverlay(rec.g, view, o, FRAME);
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn, "string battle verdict");
    expect(head.verdict).toMatchObject({ text: `${NAMES[view.winner % 8]} wins.`, swatch: CLIP_SET[view.winner % CLIP_SET.length] });
    expect(["threads held", "knocked out"]).toContain(head.counter!.label);
    // a knockout's pieces stay in the ring (the picture's edge would cut them)
    view.bursts.push({ x: view.cx, y: view.cy - 0.9 * view.radius, slot: 0, t0: o.nowMs - 100, radius: 40, seed: 3 } as (typeof view.bursts)[number]);
    const burst = recorder();
    const again = frameOpen(engine.getElapsedMs());
    layer.drawBodies(burst.g, view, o);
    again.shut();
    const clip = burst.ctx.calls.findIndex((c) => c.name === "clip");
    expect(burst.ctx.calls[clip - 1]).toMatchObject({ name: "arc", args: [view.cx, view.cy, view.radius, 0, 2 * Math.PI] });
    expect(words(rec.drawn).filter((w) => /wins/i.test(w))).toEqual([]);
  });

  it("keeps today's picture in every other look, its palette's names and its words in sentence case", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.stringBattle);
    run(engine, 4);
    const view = engine.getStringBattleView();
    const layer = new StringBattleLayer();
    const o = stringOptions(engine.getElapsedMs());
    const rec = recorder();
    const head = beginHead(emptyHead());
    layer.drawStage(rec.g, view, engine.getBalls(), o);
    layer.drawBodies(rec.g, view, o);
    layer.drawOverlay(rec.g, view, o, FRAME);
    endHead();
    expectOwnLook(rec.ctx, rec.drawn, "string battle, another look");
    expect([head.counter, head.verdict]).toEqual([null, null]);
    expect(layer.nameOf(0)).toMatch(/^\p{Lu}\p{Ll}+$/u);
    for (const word of words(rec.drawn)) expect(word, word).not.toMatch(/\p{Lu}{3}/u);
  });
});

describe("Land Claim's wall in the house look", () => {
  it("paints the wall's blocks bone on the ground, the balls flat in the ordered set, a ruled row a side, and hands the leader's share", () => {
    vi.stubGlobal("document", fakeDocument());
    vi.stubGlobal("Path2D", FakePath);
    const engine = engineOf(START.landClaim);
    run(engine, 4);
    const view = engine.getLandClaimView();
    expect(view.pyramid).toBeNull();
    const layer = new LandClaimLayer();
    const o = landOptions(engine.getElapsedMs());
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, engine.getBalls().length, o, { inset: 0, dtMs: STEP });
    const head = frame.shut();
    // (the block map is an offscreen layer pasted once: every other call is flat)
    const direct = rec.drawn.filter((d) => d.name !== "drawImage");
    expectFlat(rec.ctx, direct, "land claim");
    expect(rec.drawn.filter((d) => d.name === "drawImage")).toHaveLength(1);
    const blocks = landClaimHouseBlocks({ ground: CLIP.ground, color: CLIP.bone });
    expect([blocks.floor, blocks.neutralA]).toEqual([CLIP.ground, CLIP.bone]);
    expect(blocks.neutralB).toMatch(HEX);
    expect(blocks.shade(CLIP.amber)).toMatch(HEX);
    expect(strokes(direct)).toContain(CLIP.bone);
    // the four sides' discs, and their four squares in the band
    for (let t = 0; t < 4; t++) expect(fills(direct).filter((c) => c === CLIP_SET[t]).length, `side ${t}`).toBeGreaterThanOrEqual(2);
    expect(words(direct)).toEqual(expect.arrayContaining(["Red", "Blue", "Amber", "Green"]));
    expect(words(direct)).not.toContain(DEFAULT_LAND_CLAIM_LABELS.title);
    expect(LAND_CLAIM_HOUSE_ROWS).toBe(4);
    const total = Math.max(1, view.total);
    const shares = Array.from({ length: view.teams }, (_, t) => Math.round((100 * view.land[t]) / total));
    expect(head.counter).toMatchObject({ value: String(Math.max(...shares)), unit: "%", label: "leads" });
    const lead = houseLead(view.land, view.teams, view.leader);
    expect(head.counter!.swatch).toBe(lead.alone ? CLIP_SET[lead.side] : undefined);
    expect(shares[lead.side]).toBe(Math.max(...shares));
  });

  it("keeps the band above the arena on a phone's live stage, whose page buttons would push it down onto the play", () => {
    vi.stubGlobal("document", fakeDocument());
    vi.stubGlobal("Path2D", FakePath);
    const PHONE = 364;
    const engine = engineOf(START.landClaim, 2, PHONE);
    run(engine, 2);
    const view = engine.getLandClaimView();
    const rec = recorder(PHONE);
    const frame = frameOpen(engine.getElapsedMs(), PHONE);
    const bottom = new LandClaimLayer().drawOverlay(rec.g, view, engine.getBalls().length, landOptions(engine.getElapsedMs()), { inset: 52, dtMs: STEP });
    frame.shut();
    const f = view.field;
    const low = rec.drawn.map((d) => (d.name === "fillRect" ? Number(d.args[1]) + Number(d.args[3]) : d.name === "fillText" ? Number(d.args[2]) : -Infinity));
    expect(low.some((y) => y > f.sqTop)).toBe(true);
    const arena = f.cy - f.apothem + 1e-6;
    expect(Math.max(...low)).toBeLessThanOrEqual(arena);
    expect(bottom).toBeLessThanOrEqual(arena);
  });

  it("names the winner with its square and its share of the land, with no plate and no confetti", () => {
    vi.stubGlobal("document", fakeDocument());
    vi.stubGlobal("Path2D", FakePath);
    const engine = engineOf(START.landClaim);
    run(engine, 60, () => engine.getLandClaimView().finished);
    run(engine, 1.5);
    const view = engine.getLandClaimView();
    expect([view.finished, view.verdict.winner >= 0]).toEqual([true, true]);
    const layer = new LandClaimLayer();
    const o = landOptions(engine.getElapsedMs());
    const rec = recorder();
    const frame = frameOpen(engine.getElapsedMs());
    layer.drawStage(rec.g, view, o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, engine.getBalls().length, o, { inset: 0, dtMs: STEP });
    layer.drawOverlay(rec.g, view, engine.getBalls().length, o, { inset: 0, dtMs: STEP });
    const head = frame.shut();
    expectFlat(rec.ctx, rec.drawn.filter((d) => d.name !== "drawImage"), "land claim verdict");
    const winner = view.verdict.winner;
    expect(head.verdict).toMatchObject({ text: `${NAMES[winner]} wins.`, swatch: CLIP_SET[winner] });
    expect(head.counter).toEqual({ value: String(Math.round((100 * view.land[winner]) / Math.max(1, view.total))), unit: "%", label: "of the land" });
    expect(layer.bannerDrawn).toBe(true);
    expect(words(rec.drawn).filter((w) => /wins/i.test(w))).toEqual([]);
    // (the winner takes the ground, and of the balls only its own keep their colour)
    const body = recorder();
    beginHouse(SIDE);
    layer.drawBodies(body.g, view, engine.getBalls(), o);
    endHouse();
    expect(new Set(fills(body.drawn))).toEqual(new Set([CLIP.ground, CLIP_SET[winner], CLIP.ghost]));
    expect([houseWonGround({ ground: CLIP.ground }, CLIP_SET[winner]), HOUSE_WON]).toEqual([clipMix(CLIP.ground, CLIP_SET[winner], BATTLE_HOUSE_WON), BATTLE_HOUSE_WON]);
  });

  it("keeps today's picture in every other look, the palette's names and the words in sentence case", () => {
    vi.stubGlobal("document", fakeDocument());
    vi.stubGlobal("Path2D", FakePath);
    const engine = engineOf(START.landClaim);
    run(engine, 4);
    const view = engine.getLandClaimView();
    const layer = new LandClaimLayer();
    const o = landOptions(engine.getElapsedMs());
    const rec = recorder();
    const head = beginHead(emptyHead());
    layer.drawStage(rec.g, view, o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, engine.getBalls().length, o, { inset: 0, dtMs: STEP });
    endHead();
    expectOwnLook(rec.ctx, rec.drawn, "land claim, another look");
    expect([head.counter, head.verdict]).toEqual([null, null]);
    expect(layer.title).toBe("Land claim");
    expect(words(rec.drawn)).toEqual(expect.arrayContaining(["Land claim", "Red", "Blue", "Green", "Gold"]));
    for (const word of words(rec.drawn)) expect(word, word).not.toMatch(/\p{Lu}{3}/u);
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      for (const [key, value] of Object.entries(messages.LandClaim as Record<string, string>)) if (key.startsWith("canvas")) expect(value, `${locale} LandClaim.${key}`).not.toMatch(/\p{Lu}{2}|[!¡]/u);
    }
  });
});

describe("the hooks of the four contests", () => {
  it("ask who wins, in three languages", () => {
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      for (const mode of SIDE_MODES) expect((messages.ClipHooks as Record<string, string>)[mode], `${locale} ${mode}`).toMatch(locale === "es" ? /^¿.+\?$/ : /\?$/);
    }
  });
});
