/*
 * --- heavy-rules --- Fight League's frame in the house look (the theme "plate"; src/components/simulator/fightLeague/house.ts,
 * fightLeagueRenderer.ts): where the arena, the bars and the words lie in a clip of any shape, the watermark's badge clear of all of
 * them, and the head's question for every pair and language. The words handed over in a run: tests/houseSpecial.test.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FightLeagueLayer, DEFAULT_FIGHT_LEAGUE_LABELS, type FightLeagueRenderOptions } from "@/components/simulator/fightLeagueRenderer";
import { DEFAULT_FL_HOUSE_LABELS, FL_HOUSE_STAGE_FAN, FL_HOUSE_LOST_MS, flHouseBout, flHouseCounter, flHouseHook, flHouseLayout, flHouseLost, flHouseName, flHouseParts, flHouseShortName, flHouseSide, flHouseWinner } from "@/components/simulator/fightLeague/house";
import { HouseBodies } from "@/components/simulator/fightLeague/houseBodies";
import { HouseFx } from "@/components/simulator/fightLeague/houseFx";
import { HouseProjectiles } from "@/components/simulator/fightLeague/houseProjectiles";
import { HouseWeapons } from "@/components/simulator/fightLeague/houseWeapons";
import { FL_HOUSE_CORE, FL_HOUSE_CUT, FL_HOUSE_FINISH, FL_HOUSE_OPENING, FL_HOUSE_STILL, HouseFinish, flHouseCleared, flHouseCutReach, flHouseExtent, flHouseOpeningAngle, flHouseOpeningLean, flHouseOpeningZoom, flHouseRow, flHouseSwing, flHouseThings } from "@/components/simulator/fightLeague/houseFinish";
import type { FlHouseLabels } from "@/components/simulator/fightLeague/frame";
import { noteFightLeagueCard } from "@/components/simulator/liveMarkHud";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { CinematicCamera } from "@/components/simulator/cameraRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { EV_POP, FL_BLOW_CAP, flWinnerShownMs, type FightLeagueView, type FlFighter } from "@/lib/physics/modes/fightLeague";
import { FL_HITSTOP_FACTOR } from "@/lib/physics/modes/fightLeagueFx";
import { FL_ROSTER, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { FL2_INTERLUDE_MS, FL2_NEXT_MS } from "@/lib/physics/modes/fightLeagueRules2";
import { beginHead, drawHead, emptyHead, endHead, handHookParts, handVerdict, headLayout, headPlace, headStage, headSubLines, type HeadFrame } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { BADGE_SWITCH_MS, badgeMetrics } from "@/lib/watermark/layout";
import { LiveHud, liveBadgeBox, mapLiveHud, placeLiveBadge, placeVideoBadge, type LivePlacement, type LiveRecording } from "@/lib/watermark/liveLayout";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

const SIDE = 1080;
const STEP = 1000 / 60;
/** The start look's fight (the theme's own part of a link plays no role here: the look is opened by `beginHouse()`). */
const START = "mode=fightLeague";
const HEAVY = "mode=fightLeague&flRu=heavy";
/** The three shapes of a clip, and the smallest it is made in. */
const FRAMES = { tall: [1080, 1920], square: [1080, 1080], wide: [1920, 1080], small: [500, 500] } as const;

afterEach(() => {
  endHead();
  endHouse();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function engineOf(query: string, seed = 2): PhysicsEngine {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, { width: SIDE, height: SIDE }), s.mode, modeSettingsOfSettings(s), seed);
}
function run(engine: PhysicsEngine, seconds: number, until?: () => boolean) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (until?.()) return;
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
  }
}
const options = (over: Partial<FightLeagueRenderOptions> = {}): FightLeagueRenderOptions => ({ dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS, ...over });
interface Shape {
  name: string;
  args: number[];
  fill: string;
  stroke: string;
  width: number;
}
/** A fake canvas that remembers the colour each shape was filled with. */
function recorder(): { ctx: FakeContext; g: CanvasRenderingContext2D; shapes: Shape[] } {
  const ctx = fakeCanvas(SIDE, SIDE).ctx;
  const shapes: Shape[] = [];
  for (const name of ["fillRect", "fillText", "rect", "stroke", "fill"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      shapes.push({ name, args: args.filter((a) => typeof a === "number") as number[], fill: String(ctx.fillStyle), stroke: String(ctx.strokeStyle), width: Number(ctx.lineWidth) });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, shapes };
}
/** A canvas that keeps every point of the shapes drawn on it, turned and moved as they are. */
function tracer(): { g: CanvasRenderingContext2D; points: number[][] } {
  const ctx = fakeCanvas(SIDE, SIDE).ctx as unknown as Record<string, unknown>;
  const points: number[][] = [];
  let pen: number[][] = [];
  let m = [1, 0, 0, 1, 0, 0];
  const kept: number[][] = [];
  const by = (b: number[]) => {
    m = [m[0] * b[0] + m[2] * b[1], m[1] * b[0] + m[3] * b[1], m[0] * b[2] + m[2] * b[3], m[1] * b[2] + m[3] * b[3], m[0] * b[4] + m[2] * b[5] + m[4], m[1] * b[4] + m[3] * b[5] + m[5]];
  };
  const at = (x: number, y: number) => pen.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const ring = (x: number, y: number, rx: number, ry: number) => {
    for (let i = 0; i < 12; i++) at(x + rx * Math.cos((i * Math.PI) / 6), y + ry * Math.sin((i * Math.PI) / 6));
  };
  Object.assign(ctx, {
    save: () => kept.push(m),
    restore: () => (m = kept.pop() ?? m),
    translate: (x: number, y: number) => by([1, 0, 0, 1, x, y]),
    rotate: (a: number) => by([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    scale: (x: number, y: number) => by([x, 0, 0, y, 0, 0]),
    beginPath: () => (pen = []),
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (a: number, b: number, x: number, y: number) => (at((a + x) / 2, (b + y) / 2), at(x, y)),
    bezierCurveTo: (a: number, b: number, c: number, d: number, x: number, y: number) => (at((a + c + 2 * x) / 4, (b + d + 2 * y) / 4), at(x, y)),
    arc: (x: number, y: number, r: number) => ring(x, y, r, r),
    ellipse: ring,
    rect: (x: number, y: number, w: number, h: number) => (at(x, y), at(x + w, y), at(x, y + h), at(x + w, y + h)),
    fill: () => points.push(...pen),
    stroke: () => points.push(...pen),
  });
  return { g: ctx as unknown as CanvasRenderingContext2D, points };
}
/** One frame of a fight in the house look: the stage, the overlay and what the head block was handed. */
function frameOf(engine: PhysicsEngine, layer = new FightLeagueLayer(), over: Partial<FightLeagueRenderOptions> = {}) {
  const view = engine.getFightLeagueView();
  const o = options(over);
  const world = recorder();
  const chrome = recorder();
  beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
  const head: HeadFrame = beginHead(emptyHead());
  layer.applyWorld(world.g, view, o, SIDE);
  layer.drawStage(world.g, view, o);
  layer.drawBodies(world.g, view, o);
  const top = layer.drawOverlay(chrome.g, view, o, { width: SIDE, height: SIDE, inset: 0 });
  endHead();
  endHouse();
  return { view, layer, world, chrome, head, top };
}
/** A frame's place (shares of the world's square) in px of a clip of `width` × `height`. */
function inClip(width: number, height: number) {
  const { square, strip } = headPlace(width, height);
  const at = flHouseLayout(!strip);
  const X = (v: number) => square.x + v * square.side;
  const Y = (v: number) => square.y + v * square.side;
  const S = (v: number) => v * square.side;
  return { at, square, X, Y, S };
}
/** The three languages, and a match as the head's words read it. */
const LOCALES = { en, pl, es } as const;
type View = Parameters<typeof flHouseHook>[0];
const viewOf = (match: string, rows: FlFighterRow[], kind = "single"): View => ({ match, fighters: rows.map((row, slot) => ({ row, slot, team: match === "2v2" ? slot >> 1 : match === "3v3" ? Math.floor(slot / 3) : slot, boss: kind === "boss" && slot === 0, alive: true, hp: 1 })), show: { kind, entrants: [], score: [0, 0], wave: 1, champion: -1 } }) as unknown as View;
const row = (id: string) => FL_ROSTER.find((r) => r.id === id)!;

describe("where the fight lies in a clip", () => {
  it("has the arena, its bars and its words at the places of the design, in 9:16, 1:1 and 16:9", () => {
    const wanted = {
      tall: { arena: [72, 460, 936], bars: [424, 28], word: [505, 1463, 52, 316], fan: [72, 1520, 26] },
      square: { arena: [222, 291, 636], bars: [263, 20], word: [540, 984, 42, 300], fan: [222, 1036, 24] },
      wide: { arena: [642, 291, 636], bars: [263, 20], word: [960, 984, 42, 300], fan: [642, 1036, 24] },
    } as const;
    for (const shape of ["tall", "square", "wide"] as const) {
      const [width, height] = FRAMES[shape];
      const { at, X, Y, S } = inClip(width, height);
      const near = (values: number[], px: readonly number[]) => values.forEach((v, i) => expect(v, `${shape} ${px.join()} [${i}]`).toBeCloseTo(px[i], 6));
      near([X(at.arena.x), Y(at.arena.y), S(at.arena.side)], wanted[shape].arena);
      near([Y(at.bars.y), S(at.bars.h)], wanted[shape].bars);
      near([X(at.word.x), Y(at.word.y), S(at.word.px), S(at.word.w)], wanted[shape].word);
      near([X(at.fan.x), Y(at.fan.y), S(at.fan.px)], wanted[shape].fan);
      expect(S(at.line)).toBeCloseTo(8, 6);
    }
  });

  it("draws what it says: the field and its frame at the arena's place, the bars on its top wall, one a fighter", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    run(engine, 4);
    for (const tall of [true, false]) {
      const layer = new FightLeagueLayer();
      layer.tall = tall;
      const { view, chrome, top } = frameOf(engine, layer);
      const at = flHouseLayout(tall);
      const lay = layer.hudLayout(view, SIDE, tall);
      expect([lay.arena.x, lay.arena.y, lay.arena.w, lay.arena.h]).toEqual([at.arena.x, at.arena.y, at.arena.side, at.arena.side].map((v) => expect.closeTo(v * SIDE, 6)));
      expect(layer.houseBox).toEqual({ x: expect.closeTo((at.arena.x - at.line) * SIDE, 6), y: expect.closeTo(at.bars.y * SIDE, 6), w: expect.closeTo((at.arena.side + 2 * at.line) * SIDE, 6), h: expect.closeTo((at.arena.y + at.arena.side + at.line - at.bars.y) * SIDE, 6) });
      expect(top).toBeCloseTo(at.bars.y * SIDE, 6);
      const tracks = chrome.shapes.filter((s) => s.name === "fillRect" && s.fill === CLIP.hatch);
      expect(tracks).toHaveLength(2);
      expect(tracks[0].args[0]).toBeCloseTo(layer.houseBox.x, 6);
      expect(tracks[1].args[0] + tracks[1].args[2]).toBeCloseTo(layer.houseBox.x + layer.houseBox.w, 6);
      expect(tracks[1].args[0] - tracks[0].args[0] - tracks[0].args[2]).toBeCloseTo(at.gap * SIDE, 6);
      // (the fan-made line is on the canvas where the square has room for it, else in the bar under it: never missing, never twice)
      expect(chrome.shapes.filter((s) => s.name === "fillText")).toHaveLength(tall ? 0 : 1);
      const bar = recorder();
      layer.paintExportBackdrop(bar.g, 1080, 1920, { sx: 0, sy: 0, side: SIDE, dx: 0, dy: 420, dw: 1080, dh: 1080, sourceWidth: SIDE, sourceHeight: SIDE });
      expect(bar.shapes.filter((s) => s.name === "fillText").map((s) => s.args.slice(0, 2))).toEqual(tall ? [[expect.closeTo(72, 6), expect.closeTo(1520, 6)]] : []);
    }
  });

  it("leaves the watermark's badge its corner in every frame, first at the left, then at the right, clear of the arena and the words", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    run(engine, 90, () => engine.getFightLeagueView().finished);
    run(engine, 3);
    for (const [shape, [width, height]] of Object.entries(FRAMES)) {
      const { at, square, X, Y, S } = inClip(width, height);
      const layer = new FightLeagueLayer();
      layer.tall = !headPlace(width, height).strip;
      frameOf(engine, layer); // (the last frame of the fight: no card sends the badge elsewhere)
      const source = new LiveHud();
      source.reset(1);
      expect(noteFightLeagueCard(source, { x0: 0, y0: 0, side: SIDE }, layer, { width, height } as LiveRecording)).toBe(true);
      expect(source.count).toBe(1);
      const frame = { x: square.x, y: square.y, width: square.side, height: square.side };
      const hud = mapLiveHud(source, { x: 0, y: 0, side: SIDE }, frame, new LiveHud());
      const m = badgeMetrics(square.side);
      const badge = { width: 4.4 * m.height, height: m.height, inset: m.inset };
      const words = [
        { x: X(at.word.x - at.word.w / 2), y: Y(at.word.y - 0.74 * at.word.px), w: S(at.word.w), h: S(0.95 * at.word.px) },
        { x: X(at.fan.x), y: Y(at.fan.y - 0.76 * at.fan.px), w: S(0.62), h: S(at.fan.px) },
        { x: X(at.arena.x - at.line), y: Y(at.bars.y), w: S(at.arena.side + 2 * at.line), h: S(at.arena.y + at.arena.side + at.line - at.bars.y) },
      ];
      const corners: string[] = [];
      for (const clipMs of [0, BADGE_SWITCH_MS]) {
        const spot = placeVideoBadge(width, height, frame, badge, clipMs, hud, { x: 0, y: 0, width: 0, height: 0, corner: "bottom-left", free: false } as LivePlacement);
        corners.push(spot.corner);
        expect(spot.free, `${shape} ${clipMs}`).toBe(true);
        for (const w of words) {
          const apart = spot.x + spot.width <= w.x + 0.5 || w.x + w.w <= spot.x + 0.5 || spot.y + spot.height <= w.y + 0.5 || w.y + w.h <= spot.y + 0.5;
          expect(apart, `${shape} at ${clipMs}: the badge ${JSON.stringify(spot)} on ${JSON.stringify(w)}`).toBe(true);
        }
      }
      expect(corners, shape).toEqual(["bottom-left", "bottom-right"]);
    }
  });
});

describe("the stage's own picture in a square or wide frame", () => {
  it("keeps the fan-made line whole between the badge's two bottom corners, on a phone too; a clip keeps the line at the arena's edge", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    const lineOf = (clip: boolean) => {
      const layer = new FightLeagueLayer();
      layer.tall = false;
      layer.clip = clip;
      const { chrome } = frameOf(engine, layer);
      const lines = chrome.shapes.filter((s) => s.name === "fillText");
      expect(lines).toHaveLength(1);
      return lines[0].args[0] / SIDE;
    };
    expect(lineOf(true)).toBeCloseTo(flHouseLayout(false).fan.x, 6);
    expect(lineOf(false)).toBeCloseTo(0.5, 6);
    // (292: the 16:9 stage of a desktop page)
    for (const side of [292, 320, 343, 518, 900]) {
      const box = liveBadgeBox({ area: { x: 0, y: 0, width: side, height: side } });
      const width = Math.ceil(4.6 * box.height);
      const half = (FL_HOUSE_STAGE_FAN / 2) * headStage(side, side, side, side / 2)!.shrink * side;
      for (const clipMs of [0, BADGE_SWITCH_MS]) {
        const spot = placeLiveBadge(box, width, box.height, clipMs, null, { x: 0, y: 0, width: 0, height: 0, corner: "bottom-left", free: false });
        expect(spot.x + spot.width <= side / 2 - half || spot.x >= side / 2 + half, `${side} at ${clipMs}`).toBe(true);
      }
    }
  });

  it("lifts the fan-made line clear of the stage's foot, under the ability's word; a clip, whose frame goes on below, keeps its line", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    const baseline = (clip: boolean) => {
      const layer = new FightLeagueLayer();
      layer.tall = false;
      layer.clip = clip;
      return frameOf(engine, layer).chrome.shapes.filter((s) => s.name === "fillText")[0].args[1] / SIDE;
    };
    const { fan, word } = flHouseLayout(false);
    expect(baseline(true)).toBeCloseTo(fan.y, 6);
    // (the tails of its letters reach about a quarter of its size under the baseline)
    expect(baseline(false) + 0.25 * fan.px).toBeLessThan(1 - 0.25 * fan.px);
    expect(baseline(false) - 0.76 * fan.px).toBeGreaterThan(word.y + 0.25 * word.px);
  });

  it("starts the fan-made line of a tall stage under the square's canvas at every size; a clip's line stays where it is", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    const layer = new FightLeagueLayer();
    layer.tall = true;
    frameOf(engine, layer);
    const { fan } = flHouseLayout(true);
    const baseline = (side: number, dy: number, onStage?: boolean) => {
      const bar = recorder();
      layer.paintExportBackdrop(bar.g, side, Math.round((side * 16) / 9), { sx: 0, sy: 0, side: SIDE, dx: 0, dy, dw: side, dh: side, sourceWidth: SIDE, sourceHeight: SIDE }, onStage);
      const lines = bar.shapes.filter((s) => s.name === "fillText");
      expect(lines).toHaveLength(1);
      return lines[0].args[1];
    };
    // (320: a 1366x768 laptop's stage, one canvas px a page px; the square's canvas ends up to a px under the layer's whole px)
    for (const [side, dy] of [[238, 93], [320, 125], [496, 194], [641, 251], [1080, 420]]) {
      const top = baseline(side, dy, true) - 0.76 * fan.px * side;
      expect(top, `${side}`).toBeGreaterThanOrEqual(dy + side + 1);
      expect(top, `${side}`).toBeLessThan(dy + side + 3);
      expect(baseline(side, dy), `${side}`).toBeCloseTo(dy + fan.y * side, 6);
    }
  });
});

describe("the health bars", () => {
  it("hold what a blow took in bone for a moment, then close, on the fight's own clock", () => {
    const { hold, close } = FL_HOUSE_LOST_MS;
    expect([flHouseLost(-1), flHouseLost(0), flHouseLost(hold - 1), flHouseLost(hold + close), flHouseLost(Infinity), flHouseLost(NaN)]).toEqual([0, 1, 1, 0, 0, 0]);
    let last = 1;
    for (let t = hold; t <= hold + close; t += 10) {
      expect(flHouseLost(t)).toBeLessThanOrEqual(last);
      last = flHouseLost(t);
    }
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    const view = engine.getFightLeagueView();
    run(engine, 30, () => view.blowSerial > 0);
    const struck = view.fighters.find((f) => f.slot === view.blows[0].slot)!;
    const width = (color: string) => frameOf(engine).chrome.shapes.filter((s) => s.name === "fillRect" && s.fill === color).reduce((sum, s) => sum + s.args[2], 0);
    const track = width(CLIP.hatch) / 2;
    expect(width(CLIP.bone) / track).toBeCloseTo(struck.hp / struck.maxHp + view.blows[0].share, 6); // (under the colour, so the lost part alone is seen)
  });

  it("empties the right bar of a duel towards the wall, and marks where the weapon grows", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    run(engine, 6);
    const { view, chrome, layer, head } = frameOf(engine);
    const [left, right] = head.hookParts!.map((p) => chrome.shapes.find((s) => s.name === "fillRect" && s.fill === p.swatch)!);
    expect(left.args[0]).toBeCloseTo(layer.houseBox.x, 6);
    expect(right.args[0] + right.args[2]).toBeCloseTo(layer.houseBox.x + layer.houseBox.w, 6);
    expect(right.args[2] / left.args[2]).toBeCloseTo(view.fighters[1].hp / view.fighters[1].maxHp / (view.fighters[0].hp / view.fighters[0].maxHp), 6);
    expect(chrome.shapes.filter((s) => s.name === "fillRect" && s.fill === CLIP.ground)).toHaveLength(4);
  });

  it("stands a bar a fighter in every match, the sides together", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const [match, n] of [["1v1", 2], ["2v2", 4], ["ffa3", 3], ["ffa4", 4], ["3v3", 6]] as const) {
      const engine = engineOf(`${START}&flM=${match}`);
      run(engine, 1);
      const { view, chrome, layer } = frameOf(engine);
      expect(view.match).toBe(match);
      const tracks = chrome.shapes.filter((s) => s.name === "fillRect" && s.fill === CLIP.hatch);
      expect(tracks, match).toHaveLength(n);
      const gaps = tracks.slice(1).map((t, i) => Math.round(t.args[0] - tracks[i].args[0] - tracks[i].args[2]));
      expect(gaps, match).toEqual(match === "2v2" ? [6, 12, 6] : match === "3v3" ? [6, 6, 12, 6, 6] : gaps.map(() => 12));
      const end = tracks[n - 1];
      expect(end.args[0] + end.args[2]).toBeCloseTo(layer.houseBox.x + layer.houseBox.w, 6);
    }
  });
});

describe("the question", () => {
  const wordsOf = (locale: keyof typeof LOCALES): FlHouseLabels => {
    const m = LOCALES[locale].FightLeague as unknown as Record<string, string>;
    return { ...DEFAULT_FL_HOUSE_LABELS, hook2: m.canvasFlHook2, hook3: m.canvasFlHook3, hook4: m.canvasFlHook4, hookBracket: m.canvasFlHookBracket, hookBoss: m.canvasFlHookBoss, bossWins: m.canvasFlBossWins };
  };
  const inks = Array.from({ length: 6 }, (_, i) => ({ main: `#00000${i}`, second: "#ffffff" }));
  const textOf = (view: View, locale: keyof typeof LOCALES) => flHouseHook(view, wordsOf(locale), inks).map((p) => `${p.swatch ? "■" : ""}${p.text}`).join("");

  it("names the sides, each behind its square, in the language's own order and marks", () => {
    const duel = viewOf("1v1", [row("thor"), row("loki")]);
    expect([textOf(duel, "en"), textOf(duel, "pl"), textOf(duel, "es")]).toEqual(["■Thor or ■Loki?", "■Thor czy ■Loki?", "■¿Thor o ■Loki?"]);
    const four = viewOf("ffa4", [row("thor"), row("loki"), row("hulk"), row("thanos")]);
    expect(textOf(four, "en")).toBe("■Thor, ■Loki, \n■Hulk or ■Thanos?");
    expect(textOf(viewOf("1v1", [row("thor"), row("loki")], "boss"), "en")).toBe("How many can ■Thor beat?");
    expect(textOf(viewOf("1v1", [row("thor"), row("loki")], "boss"), "es")).toBe("¿A cuántos vence ■Thor?");
    expect(textOf(viewOf("1v1", [row("thor"), row("loki")], "bracket"), "en")).toBe("Who takes it?");
    const team = viewOf("2v2", [row("thor"), row("hulk"), row("loki"), row("thanos")]);
    expect(textOf(team, "en")).toBe("■Thor + Hulk or \n■Loki + Thanos?");
    expect(flHouseSide(team, 1)).toBe("Loki + Thanos");
  });

  it("says the Spanish u before the sound o, there and nowhere else", () => {
    const names = (name: string) => [{ name: "Yoda" }, { name }];
    const said = (words: string, name: string) => flHouseParts(words, names(name)).map((p) => p.text).join("");
    expect(said(es.FightLeague.canvasFlHook2, "Obi-Wan")).toBe("¿Yoda u Obi-Wan?");
    expect(said(es.FightLeague.canvasFlHook2, "Homer")).toBe("¿Yoda u Homer?");
    expect(said(es.FightLeague.canvasFlHook2, "Hulk")).toBe("¿Yoda o Hulk?");
    expect(said(en.FightLeague.canvasFlHook2, "Obi-Wan")).toBe("Yoda or Obi-Wan?");
    expect(said(pl.FightLeague.canvasFlHook2, "Obi-Wan")).toBe("Yoda czy Obi-Wan?");
  });

  it("shortens both names of a long duel to proper names, in the question and in the verdict alike", () => {
    const long = viewOf("1v1", [row("obi-wan") ?? FL_ROSTER.find((r) => r.name === "Obi-Wan Kenobi")!, FL_ROSTER.find((r) => r.name === "Darth Vader")!]);
    expect(long.fighters.map((f) => flHouseName(long, f))).toEqual(["Obi-Wan", "Vader"]);
    const short = viewOf("1v1", [FL_ROSTER.find((r) => r.name === "Darth Vader")!, row("loki")]);
    expect(short.fighters.map((f) => flHouseName(short, f))).toEqual(["Darth Vader", "Loki"]);
    const words = (a: string, b: string) => textOf(viewOf("1v1", [FL_ROSTER.find((r) => r.name === a)!, FL_ROSTER.find((r) => r.name === b)!]), "en");
    expect([words("Leatherface", "Ghostface"), words("Wonder Woman", "Mr. Incredible")]).toEqual(["■Leatherface or ■Ghostface?", "■Wonder Woman or ■Mr. Incredible?"]);
    for (const r of FL_ROSTER) {
      const name = flHouseShortName(r);
      expect(name.length, r.name).toBeLessThanOrEqual(r.name.length);
      expect(name[0], r.name).toBe(name[0].toUpperCase());
      expect(["Leather", "Wonder", "Incredible"], r.name).not.toContain(name); // (another word, or half a name)
      expect(name.length > 2 && name === name.toUpperCase() && name !== r.name, `${r.name}: ${name}`).toBe(false);
    }
  });

  it("fits every head: the longest names, two to six of them, in three languages and three frames, no name lost", () => {
    const byLength = [...FL_ROSTER].sort((a, b) => flHouseShortName(b).length - flHouseShortName(a).length || b.name.length - a.name.length);
    const ctx = fakeCanvas(1920, 1920).ctx as unknown as CanvasRenderingContext2D;
    for (const locale of ["en", "pl", "es"] as const) {
      for (const shape of ["tall", "square", "wide"] as const) {
        const [width, height] = FRAMES[shape];
        const g = headPlace(width, height).geometry;
        for (const [match, n] of [["1v1", 2], ["2v2", 4], ["3v3", 6], ["ffa3", 3], ["ffa4", 4]] as const) {
          const view = viewOf(match, byLength.slice(0, n));
          const head = beginHead(emptyHead());
          handHookParts(flHouseHook(view, wordsOf(locale), inks));
          endHead();
          const lay = headLayout(ctx, head, g);
          const at = `${locale} ${shape} ${match}: ${lay.lines.join(" / ")}`;
          expect(lay.lines.length, at).toBeLessThanOrEqual(2);
          expect(lay.lines.join(" "), at).not.toMatch(/…|\.\.\./);
          for (const f of view.fighters) expect(lay.lines.join(" "), at).toContain(flHouseShortName(f.row));
        }
        for (const r of byLength.slice(0, 12)) {
          const head = beginHead(emptyHead());
          handVerdict((LOCALES[locale].FightLeague as unknown as Record<string, string>).canvasWins.replace("[name]", r.name), { value: "100", label: wordsOf(locale).healthLeft }, CLIP.vermilion);
          endHead();
          const lay = headLayout(ctx, head, g);
          expect(lay.lines.length, `${locale} ${shape} ${r.name}`).toBeLessThanOrEqual(2);
          expect(lay.lines.join(" "), `${locale} ${shape} ${r.name}`).toContain(r.name);
        }
      }
    }
  });
});

describe("a head without its question", () => {
  it("keeps to the same column over the arena of a wide clip, in the fight and at its end; a typed title too", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(HEAVY);
    const [width, height] = FRAMES.wide;
    const g = headPlace(width, height).geometry;
    const left = (over: (head: HeadFrame) => void = () => {}) => {
      const layer = new FightLeagueLayer();
      layer.tall = false;
      layer.clip = true;
      layer.question = false;
      const { head } = frameOf(engine, layer);
      over(head);
      expect(head.hookParts).toBeUndefined();
      const ctx = fakeCanvas(width, height).ctx;
      const rect = drawHead(ctx as unknown as CanvasRenderingContext2D, head, g);
      expect(rect.x + rect.width).toBeLessThanOrEqual(484 + 952 + 1e-6);
      return rect.x;
    };
    expect(left()).toBeCloseTo(484, 6);
    expect(left((head) => (head.hook = "My own words"))).toBeCloseTo(484, 6);
    run(engine, 90, () => engine.getFightLeagueView().finished);
    run(engine, 1);
    expect(left()).toBeCloseTo(484, 6);
  });
});

describe("the first frame", () => {
  it("settles the view from 1.2 to 1 in half a second, about the arena's middle; with reduced motion it stands still", () => {
    expect([-1, 0, 500, 5000].map(flHouseOpeningZoom)).toEqual([1, 1.2, 1, 1]);
    for (let t = 10; t < 500; t += 10) expect(flHouseOpeningZoom(t)).toBeLessThan(flHouseOpeningZoom(t - 10));
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(HEAVY);
    const scales = (over: Partial<FightLeagueRenderOptions> = {}) => {
      const { world, view } = frameOf(engine, new FightLeagueLayer(), over);
      const at = world.ctx.calls.findIndex((c) => c.name === "scale" && Math.abs((c.args[0] as number) - flHouseOpeningZoom(view.timeMs)) < 1e-9);
      return at < 0 ? null : world.ctx.calls[at - 1].args.map((v) => Math.round(v as number));
    };
    const field = engine.getFightLeagueView().field!;
    expect(scales()).toEqual([Math.round(field.cx), Math.round(field.cy)]);
    expect(scales({ reducedMotion: true })).toBeNull();
    run(engine, 0.6);
    expect(flHouseOpeningZoom(engine.getFightLeagueView().timeMs)).toBe(1);
  });

  // --- heavy-rules --- (the merged look's review: six fighters at the walls were cut off in the clip's thumbnail)
  it("shows every body whole on frame 0, in every format, with small balls and large ones", () => {
    vi.stubGlobal("document", fakeDocument());
    const nearest: Record<string, number> = {};
    for (const format of ["1v1", "2v2", "3v3", "ffa3", "ffa4", "boss"])
      for (const arena of ["square", "circle"])
        for (const r of [7, 10, 12, 18])
          for (const seed of [1, 2]) {
            const engine = engineOf(`${HEAVY}&flM=${format}&flAr=${arena}&r=${r}&fl1=godzilla&fl2=batman`, seed);
            const layer = new FightLeagueLayer();
            const { view } = frameOf(engine, layer);
            const { zoomK, zoomX, zoomY } = (layer as unknown as { fr: { zoomK: number; zoomX: number; zoomY: number } }).fr;
            const field = view.field!;
            const name = `${format} ${arena} ${r} ${seed}`;
            expect(zoomK, name).toBeLessThanOrEqual(1 + FL_HOUSE_OPENING.zoom);
            expect(zoomK, name).toBeGreaterThanOrEqual(1);
            for (const f of view.fighters) {
              const x = zoomX + (f.x - zoomX) * zoomK - field.cx;
              const y = zoomY + (f.y - zoomY) * zoomK - field.cy;
              const out = field.kind === "circle" ? Math.hypot(x, y) : Math.max(Math.abs(x), Math.abs(y));
              expect((out + f.r * zoomK) / field.half, `${name} ${f.row.id}`).toBeLessThanOrEqual(1);
            }
            nearest[format] = Math.max(nearest[format] ?? 0, zoomK);
            // (told once: a ball that is off does not move the view)
            const before = zoomK;
            view.fighters[0].x = field.cx + field.half - view.fighters[0].r;
            frameOf(engine, layer);
            expect((layer as unknown as { fr: { zoomK: number } }).fr.zoomK, name).toBe(before);
          }
    // (a duel still opens as near as the design has it)
    expect(nearest["1v1"]).toBeCloseTo(1.2, 9);
  });

  it("draws every weapon and shield before the first body, so that none covers a health number", () => {
    vi.stubGlobal("document", fakeDocument());
    const order: string[] = [];
    const real = { drawWeapons: HouseWeapons.prototype.drawWeapons, drawShields: HouseWeapons.prototype.drawShields };
    for (const part of ["drawWeapons", "drawShields"] as const)
      vi.spyOn(HouseWeapons.prototype, part).mockImplementation(function (this: HouseWeapons, ...a) {
        order.push(part);
        return real[part].apply(this, a);
      });
    const body = HouseBodies.prototype.drawFighter;
    vi.spyOn(HouseBodies.prototype, "drawFighter").mockImplementation(function (this: HouseBodies, ...a) {
      order.push("body");
      return body.apply(this, a);
    });
    frameOf(engineOf(`${HEAVY}&fl1=wonderwoman&fl2=harley`, 7), new FightLeagueLayer());
    expect(order).toEqual(["drawWeapons", "drawWeapons", "drawShields", "drawShields", "body", "body"]);
  });

  it("shows every raised weapon whole on frame 0 too: it leans in at a wall, a ring of blades turns, and only then the view stands back", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const painters = { drawWeapons: HouseWeapons.prototype.drawWeapons, drawShields: HouseWeapons.prototype.drawShields };
    let points: number[][] = [];
    for (const part of ["drawWeapons", "drawShields"] as const)
      vi.spyOn(HouseWeapons.prototype, part).mockImplementation(function (this: HouseWeapons, _ctx, fr, view, f, x, y) {
        const traced = tracer();
        const n = painters[part].call(this, traced.g, fr, view, f, x, y);
        points.push(...traced.points);
        return n;
      });
    const zooms: Record<string, number> = {};
    for (const [query, seed] of [["", 2], ["&fl1=batman&fl2=naruto", 3], ["&flM=ffa3&fl1=goku&fl2=sonic&fl3=deadpool", 2], ["&flM=ffa3&fl1=sephiroth&fl2=kratos&fl3=godzilla", 1], ["&flM=2v2&fl1=thor&fl2=superman&fl3=jason&fl4=elsa", 1], ["&flM=3v3&fl1=thor&fl2=vader&fl3=ironman&fl4=cloud&fl5=hulk&fl6=palpatine", 2], ["&flM=ffa4&flA=circle&fl1=thor&fl2=aragorn&fl3=godzilla&fl4=jason", 4]] as const) {
      points = [];
      const layer = new FightLeagueLayer();
      const { view } = frameOf(engineOf(`${HEAVY}&flHp=140&r=12${query}`, seed), layer);
      const { zoomK, zoomX, zoomY } = inside(layer).fr;
      const field = view.field!;
      expect(points.length, query).toBeGreaterThan(20);
      for (const [px, py] of points) {
        const x = zoomX + (px - zoomX) * zoomK - field.cx;
        const y = zoomY + (py - zoomY) * zoomK - field.cy;
        expect((field.kind === "circle" ? Math.hypot(x, y) : Math.max(Math.abs(x), Math.abs(y))) / field.half, `${query} ${seed}`).toBeLessThanOrEqual(1);
      }
      zooms[query] = zoomK;
    }
    expect(zooms[""]).toBeGreaterThan(1.1); // (the design's 1.2 where the weapons leave it room)
    expect(Math.max(...Object.values(zooms))).toBeCloseTo(1.2, 9);
    // a weapon with room above it stands where the design has it; one under the top wall leans to the middle
    const lean = new Float64Array(6);
    const { view } = frameOf(engineOf(`${HEAVY}&flM=3v3&r=12&fl1=vader&fl3=vader&fl5=vader`, 2));
    flHouseOpeningLean(view, view.field!, lean);
    const left = view.fighters.filter((f) => f.x < view.field!.cx).sort((a, b) => a.y - b.y);
    expect(lean[left[left.length - 1].slot]).toBe(0);
    expect(lean[left[0].slot]).toBeGreaterThan(0.3);
  });

  it("raises every weapon, pulls it back, and lets it down to the angle of the rules, without a jump", () => {
    const { left, right, back, backMs, downMs } = FL_HOUSE_OPENING;
    for (const [isLeft, up, away] of [[true, left, -back], [false, right, back]] as const) {
      for (const angle of [0, 2.5, -3, 9]) {
        const near = (a: number, b: number) => expect(Math.cos(a - b)).toBeCloseTo(1, 6);
        near(flHouseOpeningAngle(0, angle, isLeft), up);
        near(flHouseOpeningAngle(backMs, angle, isLeft), up + away);
        near(flHouseOpeningAngle(backMs - 1, angle, isLeft, true), up); // (reduced motion: no pull back)
        near(flHouseOpeningAngle(backMs + downMs - 0.01, angle, isLeft), angle);
        expect(flHouseOpeningAngle(backMs + downMs, angle, isLeft)).toBeNaN();
        let last = flHouseOpeningAngle(0, angle, isLeft);
        for (let t = 5; t < backMs + downMs; t += 5) {
          const now = flHouseOpeningAngle(t, angle, isLeft);
          expect(Math.abs(now - last)).toBeLessThan(0.15);
          last = now;
        }
      }
    }
  });

  it("is a finished picture: the question, full bars, every fighter in its place, no card, no count and no word", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const query of [START, HEAVY, `${HEAVY}&flM=ffa4`]) {
      const engine = engineOf(query);
      const { view, layer, head, chrome } = frameOf(engine);
      expect(view.timeMs).toBe(0);
      expect(head.hookParts!.filter((p) => p.swatch)).toHaveLength(view.fighters.length);
      expect(head.counter ?? head.verdict).toBeNull();
      expect(layer.fightersDrawn).toBe(view.fighters.length);
      expect(chrome.shapes.filter((s) => s.name === "fillText")).toEqual([]);
      const track = chrome.shapes.filter((s) => s.name === "fillRect" && s.fill === CLIP.hatch).reduce((sum, s) => sum + s.args[2], 0);
      const full = chrome.shapes.filter((s) => s.name === "fillRect" && ![CLIP.hatch, CLIP.ground].includes(s.fill as never)).reduce((sum, s) => sum + s.args[2], 0);
      expect(full).toBeCloseTo(track, 6);
    }
  });

  it("has no versus card, no count and no Fight under the heavy rules in the other looks either", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const stage of ["noir", "lilac", "night", "theme"]) {
      const engine = engineOf(`${HEAVY}&flSt=${stage}`);
      const layer = new FightLeagueLayer();
      const g = fakeCanvas(SIDE, SIDE).ctx as unknown as CanvasRenderingContext2D;
      for (let i = 0; i < 30; i++) {
        layer.drawOverlay(g, engine.getFightLeagueView(), options(), { width: SIDE, height: SIDE, inset: 0 });
        expect(layer.vsShown, stage).toBe(false);
        run(engine, 0.1);
      }
      for (const word of ["vs", "count", "fight"]) expect([...layer.bannersShown], stage).not.toContain(word);
    }
  });
});

describe("the stops of the heavy rules", () => {
  type View = ReturnType<PhysicsEngine["getFightLeagueView"]>;
  const strike = (view: View, share: number, ko: 0 | 1 | 2 = 0) => {
    const b = view.blows[view.blowSerial++ % FL_BLOW_CAP];
    Object.assign(b, { step: view.blowSerial, t: view.timeMs, slot: 0, share, ko });
  };

  it("answer to the share a blow took: none under 8 %, 50 ms from there, 100 from 12 %, 200 for the last; the strongest of a frame counts", () => {
    const view = engineOf(HEAVY).getFightLeagueView();
    const layer = new FightLeagueLayer();
    const cue = (sinceMs?: number) => { const c = layer.cameraCue(view, false, sinceMs); return c && { ...c }; };
    expect(cue()).toBeNull();
    for (const [share, ko, dipMs] of [[0.079, 0, 0], [0.08, 0, 50], [0.119, 0, 50], [0.12, 0, 100], [0.4, 1, 100], [0.01, 2, 200]] as const) {
      strike(view, share, ko);
      expect(cue(), `${share} ${ko}`).toEqual(dipMs ? { dipMs, factor: FL_HITSTOP_FACTOR, rampInMs: 0, lethal: ko === 2 } : null);
      expect(cue(), "once").toBeNull();
    }
    for (const share of [0.09, 0.2, 0.05]) strike(view, share);
    expect(cue()?.dipMs).toBe(100);
    // (a sum of hits that rounds just under the threshold reaches it)
    strike(view, 0.1 + 0.02 - 1e-12);
    expect(cue()?.dipMs).toBe(100);
    expect(layer.hitstops).toBe(7);
  });

  it("start 250 ms apart at least: a blow inside the gap has none, then or later; the last blow always has its own", () => {
    const view = engineOf(HEAVY).getFightLeagueView();
    const layer = new FightLeagueLayer();
    strike(view, 0.2);
    expect(layer.cameraCue(view, false, Infinity)?.dipMs).toBe(100);
    strike(view, 0.2);
    expect(layer.cameraCue(view, false, 249)).toBeNull();
    expect(layer.cameraCue(view, false, 400)).toBeNull();
    strike(view, 0.2);
    expect(layer.cameraCue(view, false, 250)?.dipMs).toBe(100);
    strike(view, 0.2, 2);
    expect(layer.cameraCue(view, false, 20)).toMatchObject({ dipMs: 200, lethal: true });
  });

  it("are off with reduced motion, with Slow motion off and with Impact frames off; the classic rules keep their own", () => {
    const view = engineOf(HEAVY).getFightLeagueView();
    const layer = new FightLeagueLayer();
    strike(view, 0.3);
    expect(layer.cameraCue(view, true)).toBeNull();
    strike(view, 0.3, 2);
    expect(layer.cameraCue(view, false, Infinity, false)).toBeNull();
    const impact = view.settings.impact;
    view.settings.impact = false;
    strike(view, 0.3, 2);
    expect(layer.cameraCue(view, false)).toBeNull();
    view.settings.impact = impact;
    expect([layer.cameraCue(view, false), layer.hitstops]).toEqual([null, 0]);
    const classic = engineOf(START).getFightLeagueView();
    strike(classic, 0.3, 2);
    expect(layer.cameraCue(classic, false)).toBeNull();
  });

  /** The page's loop (Canvas.tsx draw()): the slowed clock feeds the fixed steps, the camera moves on, the cue starts the next stop. */
  function play(seed: number, slowMotion: boolean, fps = 60) {
    const engine = engineOf(HEAVY, seed);
    const view = engine.getFightLeagueView();
    const cam = new CinematicCamera();
    cam.slowMotion = slowMotion;
    const layer = new FightLeagueLayer();
    const g = fakeCanvas(SIDE, SIDE).ctx as unknown as CanvasRenderingContext2D;
    const frameMs = 1000 / fps;
    let [acc, real, since, ko, end] = [0, 0, Infinity, Infinity, 0];
    const stops: { at: number; dipMs: number; lethal: boolean }[] = [];
    const finish: number[] = [];
    while (real < 90_000 && (end === 0 || real < end + 1500)) {
      acc += frameMs * cam.timeScale();
      while (acc >= 16.666) {
        engine.update(16.666, 0);
        cam.afterStep(engine);
        acc -= 16.666;
      }
      cam.frame(engine, frameMs, true);
      real += frameMs;
      since += frameMs;
      ko += frameMs;
      const cue = layer.cameraCue(view, false, since, cam.slowMotion);
      if (cue) {
        cam.dip(cue.dipMs, cue.factor, cue.rampInMs);
        since = 0;
        if (cue.lethal) ko = 0;
        stops.push({ at: real, dipMs: cue.dipMs, lethal: cue.lethal });
      }
      engine.consumeSoundEvents();
      if (view.matchOver && end === 0) end = real;
      if (end > 0) {
        beginHouse(SIDE, CLIP.bone, CLIP.ground, engine.getElapsedMs());
        layer.drawStage(g, view, options({ koStopMs: ko, heavyStopMs: since }));
        endHouse();
        finish.push((layer as unknown as { fr: { endMs: number } }).fr.endMs);
      }
    }
    return { view, cam, stops, finish, end, simAtEnd: view.finishMs };
  }

  it("hold a real fight for well under two seconds, and lengthen the clip by exactly what the camera counts, with the fight itself untouched", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const plain = play(2, false);
    const held = play(2, true);
    expect(held.view.finished).toBe(true);
    expect(held.stops.length).toBeGreaterThan(1);
    expect(held.stops.filter((s) => s.lethal)).toHaveLength(1);
    expect(held.stops[held.stops.length - 1]).toMatchObject({ dipMs: 200, lethal: true });
    held.stops.slice(1).forEach((s, i) => expect(s.lethal || s.at - held.stops[i].at >= 250 - 1e-6).toBe(true));
    // one fight, whatever the camera does
    expect([held.simAtEnd, held.view.winnerTeam, held.view.hits, held.view.blowSerial]).toEqual([plain.simAtEnd, plain.view.winnerTeam, plain.view.hits, plain.view.blowSerial]);
    expect([plain.stops.length, plain.cam.getSlowLagMs()]).toEqual([0, 0]);
    // the clip is longer by the stops alone (up to the last blow: all but its own)
    const before = held.stops.slice(0, -1).reduce((sum, s) => sum + s.dipMs, 0);
    expect(held.end - plain.end).toBeGreaterThan(0.5 * before);
    expect(held.end - plain.end).toBeLessThanOrEqual(before + 2 * (1000 / 60));
    expect(held.cam.getSlowLagMs()).toBeLessThan(2000);
    expect(held.cam.getSlowLagMs()).toBeGreaterThan(held.end - plain.end - 2 * (1000 / 60));
  });

  it("start the finish's clock on the last blow, and it runs without a stop too, never backwards", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    for (const slowMotion of [true, false]) {
      const { finish } = play(2, slowMotion);
      expect(finish[0], String(slowMotion)).toBeLessThan(20);
      for (let i = 1; i < finish.length; i++) expect(finish[i]).toBeGreaterThanOrEqual(finish[i - 1]);
      expect(finish[finish.length - 1]).toBeGreaterThan(1400);
      expect(finish[finish.length - 1]).toBeLessThan(1550);
    }
  });
});

/** The layer's own frame and finish: what the poses are read from. */
type Inside = { fr: { endMs: number; zoomK: number; zoomX: number; zoomY: number; dx: Float64Array; dy: Float64Array; pose: Float64Array; grey: Float64Array; now: number }; houseFinish: HouseFinish };
const inside = (layer: FightLeagueLayer) => layer as unknown as Inside;

// --- heavy-rules --- the finish (spec section 6)
describe("the last two seconds", () => {
  const standing = (view: FightLeagueView) => view.fighters.filter((f) => f.alive);

  /** The shapes a finish filled in world px, each with its colour: a canvas that knows its own transform. */
  function filled(finish: HouseFinish, fr: unknown, view: FightLeagueView, part: "under" | "over" | "both" = "both") {
    const out: { fill: string; points: [number, number][] }[] = [];
    let m = [1, 0, 0, 1, 0, 0];
    const stack: number[][] = [];
    let points: [number, number][] = [];
    const at = (x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    const ctx = {
      fillStyle: "",
      globalAlpha: 1,
      save: () => void stack.push([...m]),
      restore: () => void (m = stack.pop()!),
      translate: (x: number, y: number) => void ([m[4], m[5]] = at(x, y)),
      rotate: (a: number) => {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]];
      },
      beginPath: () => void (points = []),
      moveTo: (x: number, y: number) => void points.push(at(x, y)),
      lineTo: (x: number, y: number) => void points.push(at(x, y)),
      closePath: () => {},
      rect: () => {},
      clip: () => {},
      fill: () => void out.push({ fill: ctx.fillStyle, points }),
    };
    if (part !== "over") finish.drawUnder(ctx as unknown as CanvasRenderingContext2D, fr as never, view);
    if (part !== "under") finish.drawOver(ctx as unknown as CanvasRenderingContext2D, fr as never, view);
    return out;
  }
  /** How near a filled shape's edge comes to a point. */
  function nearest(points: [number, number][], x: number, y: number): number {
    let least = Infinity;
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / Math.max(1e-9, (bx - ax) ** 2 + (by - ay) ** 2)));
      least = Math.min(least, Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y));
    });
    return least;
  }
  /** The finish alone, on bodies that note the balls they are asked for. */
  function alone() {
    const bodies: { r: number; main: string }[] = [];
    const finish = new HouseFinish({ drawBody: (_c: unknown, _f: unknown, _row: unknown, _x: number, _y: number, r: number, ink: { main: string }) => void bodies.push({ r, main: ink.main }) } as never);
    return { finish, bodies };
  }
  const frameFor = (view: FightLeagueView, still = false) => ({ now: view.timeMs, still, inks: view.fighters.map((_, i) => ({ main: `#0000${i}${i}`, second: "#ffffff" })), pal: { floor: CLIP.ground } });

  it("cuts across the last blow and never meets a disc that stands, wherever the two are and however large", () => {
    const { reach, half, clear, turn } = FL_HOUSE_CUT;
    expect(turn).toBeCloseTo((75 * Math.PI) / 180, 9);
    for (let i = 0; i < 400; i++) {
      const a = i * 2.39996;
      const big = [10, 20, 34, 70][i % 4];
      const from = 20 + big + (i % 7) * 9;
      const winner = { x: Math.cos(a) * from, y: Math.sin(a) * from, r: big, alive: true };
      const cut = i * 0.7;
      const long = flHouseCutReach(0, 0, cut, reach * 20, half * 20, clear * 20, { fighters: [winner] } as never);
      expect(long).toBeLessThanOrEqual(reach * 20);
      const [c, s] = [Math.cos(cut), Math.sin(cut)];
      for (let k = 0; k <= 60 && long > 0; k++) {
        const h = half * 20 * (1 - k / 60);
        for (const side of [1, -1]) expect(Math.hypot((long * c * k) / 60 - side * h * s - winner.x, (long * s * k) / 60 + side * h * c - winner.y), `${i} ${k}`).toBeGreaterThan(big);
      }
    }
    // (nobody near: its whole length)
    expect(flHouseCutReach(0, 0, 1, 100, 10, 2, { fighters: [{ x: 0, y: 900, r: 20, alive: true }] } as never)).toBe(100);
  });

  it("draws that cut in the winner's colour with a bone core, over the loser, in real fights of every size, and takes it away by 420 ms", { timeout: 60_000 }, () => {
    let cuts = 0;
    for (const [query, seeds] of [[HEAVY, 6], [`${HEAVY}&flM=ffa4`, 2], [`${HEAVY}&flM=2v2`, 2]] as const) {
      for (let seed = 1; seed <= seeds; seed++) {
        const engine = engineOf(query, seed);
        run(engine, 120, () => engine.getFightLeagueView().finished);
        const view = engine.getFightLeagueView();
        if (view.winnerTeam < 0) continue;
        const { finish, bodies } = alone();
        finish.lastMs = 60;
        const shapes = filled(finish, frameFor(view), view);
        expect(shapes.map((s) => s.fill)).toContain(CLIP.bone);
        const last = shapes[shapes.length - 2];
        const winners = standing(view);
        expect(winners.map((f) => `#0000${f.slot}${f.slot}`)).toContain(last.fill);
        for (const shape of shapes) for (const f of winners) expect(nearest(shape.points, f.x, f.y), `${query} ${seed}`).toBeGreaterThan(f.r);
        expect(bodies.length).toBeGreaterThan(0);
        finish.lastMs = 420;
        expect(filled(finish, frameFor(view), view)).toEqual([]);
        cuts++;
      }
    }
    expect(cuts).toBeGreaterThan(6);
  });

  it("draws the cut of a fighter that falls while the fight goes on under everybody who still stands, all its time, and only the last one over them", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    let early = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const engine = engineOf(`${HEAVY}&flM=ffa4`, seed);
      const view = engine.getFightLeagueView();
      run(engine, 120, () => view.fighters.some((f) => !f.alive));
      const { finish } = alone();
      const bone = (part: "under" | "over") => filled(finish, frameFor(view), view, part).filter((s) => s.fill === CLIP.bone).length;
      const fell = view.timeMs;
      while (!view.matchOver && view.timeMs < fell + FL_HOUSE_FINISH.cut[1] - 1) {
        const young = view.fighters.filter((f) => !f.alive && view.timeMs - f.koMs < FL_HOUSE_FINISH.cut[1] - 1).length;
        expect([bone("under"), bone("over")], `${seed} at ${view.timeMs - fell}`).toEqual([young, 0]);
        early++;
        run(engine, 1 / 60);
      }
      run(engine, 120, () => view.finished);
      if (view.doubleKo || view.byTime) continue;
      finish.lastMs = 60;
      expect(bone("over"), String(seed)).toBe(0); // (not seen fall yet: `drawUnder()` notes it)
      filled(finish, frameFor(view), view, "under");
      expect(bone("over"), String(seed)).toBe(1);
    }
    expect(early).toBeGreaterThan(40);
    // the layer draws what lies under before the first body, and the last blow's cut after them all
    const engine = engineOf(`${HEAVY}&flM=ffa4`);
    const [under, body, over] = [vi.spyOn(HouseFinish.prototype, "drawUnder"), vi.spyOn(HouseBodies.prototype, "drawFighter"), vi.spyOn(HouseFinish.prototype, "drawOver")];
    frameOf(engine);
    expect(body).toHaveBeenCalledTimes(4);
    expect(under.mock.invocationCallOrder[0]).toBeLessThan(body.mock.invocationCallOrder[0]);
    expect(over.mock.invocationCallOrder[0]).toBeGreaterThan(body.mock.invocationCallOrder[3]);
  });

  it("holds the loser whole for 200 ms, then two halves that turn grey and are gone by 1100", { timeout: 60_000 }, () => {
    const engine = engineOf(HEAVY);
    run(engine, 90, () => engine.getFightLeagueView().finished);
    const view = engine.getFightLeagueView();
    const { finish, bodies } = alone();
    const seen = (ms: number, still = false) => {
      bodies.length = 0;
      finish.lastMs = ms;
      filled(finish, frameFor(view, still), view);
      return bodies.map((b) => b.main);
    };
    const own = seen(0);
    expect(own).toHaveLength(1);
    expect(seen(199)).toEqual(own);
    expect(seen(250)).toEqual([own[0], own[0]]);
    expect(seen(720)).toEqual([CLIP.ghost, CLIP.ghost]);
    expect(seen(1099)).toHaveLength(2);
    expect(seen(1100)).toEqual([]);
    // reduced motion: the cut a still shape for 400 ms, then the halves, grey at once, stand until 1100
    expect(seen(399, true)).toEqual(own);
    expect(seen(FL_HOUSE_STILL.cut, true)).toEqual([CLIP.ghost, CLIP.ghost]);
    expect(seen(1100, true)).toEqual([]);
    const cut = (ms: number) => ((finish.lastMs = ms), filled(finish, frameFor(view, true), view));
    expect(cut(0)).toEqual(cut(399));
    expect(cut(400)).toEqual([]);
  });

  it("shows no burst of a decoy that ends after the last blow: the winner stands alone from 1100 on", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const drawChips = HouseFx.prototype.drawChips;
    const late: number[] = [];
    for (const seed of [9, 11, 25]) {
      const engine = engineOf(`${HEAVY}&flHp=140&r=12&fl1=thor&fl2=loki`, seed);
      const view = engine.getFightLeagueView();
      run(engine, 120, () => view.finished);
      const ko = view.lastKoMs;
      expect(view.fighters[view.winnerTeam].row.id, `${seed}`).toBe("loki");
      let drawn = 0;
      const spy = vi.spyOn(HouseFx.prototype, "drawChips").mockImplementation(function (this: HouseFx, _ctx, fr, v) {
        const rec = recorder();
        drawChips.call(this, rec.g, fr, v);
        drawn += rec.shapes.filter((s) => s.name === "fill").length;
      });
      const layer = new FightLeagueLayer();
      while (view.timeMs < ko + 2000) {
        run(engine, 1 / 60);
        if (view.timeMs >= ko + 1100) frameOf(engine, layer);
      }
      spy.mockRestore();
      expect(drawn, `${seed}`).toBe(0);
      late.push(...view.events.filter((e) => e.kind === EV_POP && e.t > ko + 1100).map((e) => e.t - ko));
    }
    expect(late.length).toBeGreaterThan(0); // (there were some: the page drew them over the winner)
  });

  it("closes on the winner, at most 2.7 times and whole in the arena with its weapon, turns that once more, and says who won: with a stop and without one", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    for (const query of [HEAVY, `${HEAVY}&flA=circle`, `${HEAVY}&flM=2v2`, `${HEAVY}&flM=ffa4`]) {
      const engine = engineOf(query);
      run(engine, 120, () => engine.getFightLeagueView().finished);
      const { finishMs } = engine.getFightLeagueView();
      const zooms: number[] = [];
      for (let ms = 0; ms <= 1500; ms += 50) {
        run(engine, 5, () => engine.getFightLeagueView().timeMs >= finishMs + ms - 1);
        for (const stop of [{}, { koStopMs: Infinity }]) {
          const layer = new FightLeagueLayer();
          const { head, view, layer: l } = frameOf(engine, layer, stop);
          const { fr } = inside(l);
          if (ms < FL_HOUSE_FINISH.verdict) expect(head.verdict, `${query} ${ms}`).toBeNull();
          if (ms >= FL_HOUSE_FINISH.verdict + 200) expect(head.verdict, `${query} ${ms}`).toMatchObject({ alpha: 1, slide: true });
          expect(fr.zoomK).toBeLessThanOrEqual(FL_HOUSE_FINISH.zoom);
          if (ms < 400) expect(fr.zoomK).toBe(1);
          if (Object.keys(stop).length === 0) zooms.push(fr.zoomK);
          const field = view.field!;
          if (ms < 1200) continue;
          for (const f of standing(view)) {
            const x = fr.zoomX + (fr.dx[f.slot] - fr.zoomX) * fr.zoomK - field.cx;
            const y = fr.zoomY + (fr.dy[f.slot] - fr.zoomY) * fr.zoomK - field.cy;
            expect(field.kind === "circle" ? Math.hypot(x, y) : Math.max(Math.abs(x), Math.abs(y)), `${query} ${f.row.name}`).toBeLessThan(field.half - 1.05 * f.r * fr.zoomK);
          }
        }
      }
      for (let i = 1; i < zooms.length; i++) expect(zooms[i]).toBeGreaterThanOrEqual(zooms[i - 1] - 1e-9);
      expect(zooms[zooms.length - 1]).toBeGreaterThan(1.05);
      // the weapon at rest: up, and to the right where one stands alone
      const layer = new FightLeagueLayer();
      const { view } = frameOf(engine, layer);
      const poses = standing(view).filter((f) => f.weapons.length > 0).map((f) => inside(layer).fr.pose[f.slot]);
      for (const a of poses) expect(Math.sin(a)).toBeLessThan(-0.7);
      if (poses.length === 1 && !query.includes("2v2")) expect(Math.cos(poses[0])).toBeCloseTo(Math.SQRT1_2, 6);
    }
    // (never a twitch: at least 0.6 rad, under a turn and that much, the way it goes)
    for (const from of [-3, -0.8, -0.7, 0, 2, 40]) for (const dir of [1, -1]) {
      const way = flHouseSwing(from, -Math.PI / 4, dir) * dir;
      expect(way).toBeGreaterThanOrEqual(0.6);
      expect(way).toBeLessThan(2 * Math.PI + 0.6);
      expect(Math.cos(from + way * dir + Math.PI / 4)).toBeCloseTo(1, 6);
    }
    expect(flHouseExtent({ weapons: [], reachK: 1, sizeK: 1, form: 1 }).long).toBeGreaterThan(1);
  });

  it("sets a row closer together where it is wider than its room: the weapons over each other, then over the walls, the bodies never", () => {
    const lay = (full: number[], core: number[], room: number) => {
      const out = new Float64Array(6);
      const k = flHouseRow(full.length, full, core, room, out);
      return { k, at: [...out.slice(0, full.length)] };
    };
    // room for all: each beside the next, the row's middle in the middle
    expect(lay([10, 20, 10], [5, 5, 5], 80)).toEqual({ k: 1, at: [-30, 0, 30] });
    // too narrow: the steps shrink and the ends stay whole, then the ends too, then the row is seen smaller
    expect(lay([10, 20, 10], [5, 5, 5], 60)).toEqual({ k: 1, at: [-20, 0, 20] });
    expect(lay([10, 20, 10], [5, 5, 5], 35)).toEqual({ k: 1, at: [-10, 0, 10] });
    expect(lay([10, 20, 10], [5, 5, 5], 15)).toEqual({ k: 0.5, at: [-10, 0, 10] });
    for (let i = 0; i < 300; i++) {
      const n = 2 + (i % 4);
      const core = Array.from({ length: n }, (_, j) => 4 + ((i * 7 + j * 5) % 6));
      const full = core.map((c, j) => c + ((i * 3 + j * 11) % 23));
      const room = 20 + ((i * 13) % 160);
      const { k, at } = lay(full, core, room);
      for (let j = 0; j < n; j++) {
        expect(k * (Math.abs(at[j]) + core[j]), `${i} ${j}`).toBeLessThanOrEqual(room / 2 + 1e-9);
        if (j > 0) expect(at[j] - at[j - 1], `${i} ${j}`).toBeGreaterThanOrEqual(core[j] + core[j - 1] - 1e-9);
      }
    }
  });

  it("stands every surviving team whole in the arena, crests and all: two and three of the whole roster, full-grown weapons, ordinary and large balls, both arenas", { timeout: 60_000 }, () => {
    let wide = 0;
    let n = 0;
    for (const arena of ["", "&flA=circle"]) {
      for (const size of [10, 22]) {
        for (let i = 0; i < 74; i++) {
          const ids = Array.from({ length: 6 }, (_, k) => FL_ROSTER[(i * 6 + k * 37 + size) % FL_ROSTER.length].id);
          const engine = engineOf(`${HEAVY}&flM=3v3&r=${size}${arena}&${ids.map((id, k) => `fl${k + 1}=${id}`).join("&")}`, i + 1);
          const view = engine.getFightLeagueView();
          const field = view.field!;
          const team = i % 2;
          // (the last blow has just been struck: the side that stands, at its weapons' last form, wherever its fighters were)
          Object.assign(view, { matchOver: true, finished: true, winnerTeam: team });
          Object.assign(view.show, { champion: team });
          view.fighters.forEach((f, k) => Object.assign(f, { alive: f.team === team && !(i % 5 === 0 && k % 3 === 0), form: 3, reachK: 1.3, sizeK: 2.08, x: field.cx + (((i * 31 + k * 57) % 100) / 50 - 1) * 0.8 * field.half }));
          const { finish } = alone();
          const fr = { ...frameFor(view), zoomK: 1, zoomX: 0, zoomY: 0, dx: new Float64Array(6), dy: new Float64Array(6), pose: new Float64Array(6).fill(NaN), grey: new Float64Array(6) };
          finish.lastMs = 1400;
          finish.pose(fr as never, view);
          const row = standing(view).sort((a, b) => a.x - b.x || a.slot - b.slot);
          let last = -Infinity;
          for (const f of row) {
            const x = fr.zoomX + (fr.dx[f.slot] - fr.zoomX) * fr.zoomK - field.cx;
            const y = fr.zoomY + (fr.dy[f.slot] - fr.zoomY) * fr.zoomK - field.cy;
            const r = f.r * fr.zoomK;
            const at = `${row.map((g) => g.row.name).join(" + ")} at ${size}${arena}`;
            if (arena) expect(Math.hypot(x, y) + r, at).toBeLessThanOrEqual(field.half);
            else expect(Math.max(Math.abs(x) + FL_HOUSE_CORE * r, Math.abs(y) + 1.07 * r), at).toBeLessThanOrEqual(field.half);
            expect(x - last, at).toBeGreaterThanOrEqual(r); // (in the order they stood in, no disc on another)
            last = x + r;
          }
          if (fr.zoomK <= 1) wide++;
          n++;
        }
      }
    }
    expect(n).toBe(296);
    expect(wide).toBeGreaterThan(30); // (the rows that did not fit)
  });

  it("leaves the winner alone: what stands and rolls about in the arena goes with the cracks, under either rules", { timeout: 60_000 }, () => {
    const [from, to] = FL_HOUSE_FINISH.things;
    expect([[false, 900], [true, 0], [true, from], [true, (from + to) / 2], [true, to], [true, 5000]].map(([matchOver, ms]) => flHouseThings({ matchOver } as never, ms as number))).toEqual([1, 1, 1, 0.5, 0, 0]);
    vi.stubGlobal("document", fakeDocument());
    const alphas: number[] = [];
    vi.spyOn(HouseProjectiles.prototype, "drawUnder").mockImplementation((ctx) => void alphas.push(ctx.globalAlpha));
    for (const query of [START, HEAVY]) {
      const engine = engineOf(`${query}&fl1=thor&fl2=loki`);
      const view = engine.getFightLeagueView();
      run(engine, 3);
      for (const still of [false, true]) {
        alphas.length = 0;
        frameOf(engine, new FightLeagueLayer(), { reducedMotion: still });
        expect(alphas, query).toEqual([1]);
      }
      run(engine, 120, () => view.finished);
      const struck = view.lastKoMs;
      for (const ms of [100, 360, 540, 1900]) {
        run(engine, 5, () => view.timeMs >= struck + ms - 1);
        alphas.length = 0;
        const { layer } = frameOf(engine);
        expect(alphas, `${query} ${ms}`).toEqual(ms > to ? [] : [expect.closeTo(flHouseThings(view, view.timeMs - struck), 6)]);
        if (ms > to) expect(layer.projectilesDrawn).toBe(0);
      }
    }
  });

  it("runs on the stop's own clock while the simulation all but stands still in it", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(HEAVY);
    run(engine, 90, () => engine.getFightLeagueView().finished);
    const layer = new FightLeagueLayer();
    const last: number[] = [];
    for (const koStopMs of [0, 100, 300, 700, 1200]) {
      frameOf(engine, layer, { koStopMs });
      last.push(inside(layer).houseFinish.lastMs);
      if (koStopMs === 1200) expect(inside(layer).fr.zoomK).toBeGreaterThan(1.05);
      if (koStopMs === 0) expect(inside(layer).fr.zoomK).toBe(1); // (set outright, never added to)
    }
    expect(last).toEqual([0, 100, 300, 700, 1200]);
  });

  it("stands still with reduced motion: no close-up, no swing, the verdict at once and whole", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(HEAVY);
    run(engine, 90, () => engine.getFightLeagueView().finished);
    for (let i = 0; i < 20; i++) {
      const layer = new FightLeagueLayer();
      const { head, view } = frameOf(engine, layer, { reducedMotion: true });
      const { fr } = inside(layer);
      expect(head.verdict).toMatchObject({ alpha: 1 });
      expect(fr.zoomK).toBe(1);
      for (const f of standing(view)) expect([fr.dx[f.slot], fr.dy[f.slot], fr.pose[f.slot]]).toEqual([f.x, f.y, NaN]);
      run(engine, 0.08);
    }
  });

  it("plays inside the classic finale: the fallen at once, whoever stands in its place, the words when the rules have them", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START);
    const view = engine.getFightLeagueView();
    run(engine, 120, () => view.finished);
    const layer = new FightLeagueLayer();
    const shown = flWinnerShownMs(view);
    expect(shown - view.finishMs).toBe(900);
    let slid = 0;
    for (let i = 0; i < 90; i++) {
      const { head } = frameOf(engine, layer);
      const { fr, houseFinish } = inside(layer);
      expect(houseFinish.lastMs).toBeCloseTo(view.timeMs - view.lastKoMs, 6);
      expect(!!head.verdict).toBe(view.timeMs >= shown - 1e-6);
      if (head.verdict && head.verdict.alpha! < 1) slid++;
      const [f] = standing(view);
      expect([fr.dx[f.slot], fr.dy[f.slot]]).toEqual([f.x, f.y]);
      run(engine, 1 / 60);
    }
    expect(slid).toBeGreaterThan(4);
  });

  it("turns the other side grey where the clock ends the fight, with no cut, and moves no view for a draw", () => {
    const fighter = (slot: number, hp: number) => ({ slot, team: slot, x: 300 + 200 * slot, y: 500, r: 20, hp, maxHp: 100, alive: true, weapons: [], reachK: 1, sizeK: 1, form: 1, koMs: -1, lastHitBy: -1 }) as unknown as FlFighter;
    const view = (winnerTeam: number) => ({ generation: 1, matchSerial: 1, matchOver: true, finished: true, byTime: true, doubleKo: false, winnerTeam, show: { kind: "single", champion: winnerTeam }, lastKoMs: -1, fighters: [fighter(0, 40), fighter(1, 20)], field: { kind: "square", cx: 400, cy: 400, half: 300, fullHalf: 300 } }) as unknown as FightLeagueView;
    const posed = (v: FightLeagueView, ms: number, still = false) => {
      const { finish, bodies } = alone();
      const fr = { ...frameFor(v, still), zoomK: 1.2, zoomX: 0, zoomY: 0, dx: new Float64Array(6), dy: new Float64Array(6), pose: new Float64Array(6).fill(NaN), grey: new Float64Array(6) };
      finish.lastMs = ms;
      finish.pose(fr as never, v);
      expect(filled(finish, fr, v)).toEqual([]);
      expect(bodies).toEqual([]);
      return fr;
    };
    expect([...posed(view(0), 0).grey.slice(0, 2)]).toEqual([0, 0]);
    expect([...posed(view(0), 600).grey.slice(0, 2)]).toEqual([0, 1]);
    expect([...posed(view(0), 0, true).grey.slice(0, 2)]).toEqual([0, 1]);
    expect(posed(view(0), 2000).zoomK).toBeGreaterThan(2);
    const draw = posed(view(-1), 2000);
    expect([draw.zoomK, ...draw.grey.slice(0, 2), ...draw.dx.slice(0, 2)]).toEqual([1, 0, 0, 300, 500]);
  });

  it("clears the arena in the last 200 ms before a show's next match", () => {
    const at = (left: number, over: object = {}) => flHouseCleared({ matchOver: true, finished: false, timeMs: 1000, rules: "heavy", settings: { cardSec: 2.5 }, show: { kind: "series", phase: "finale", phaseUntil: 1000 + left }, ...over } as never);
    expect([at(700), at(200), at(100), at(0)]).toEqual([0, 0, 0.5, 1]);
    // (the finale of a show with a card is not its end)
    expect(at(100, { rules: "classic" })).toBe(0);
    expect(at(100, { rules: "classic", show: { kind: "series", phase: "card", phaseUntil: 1100 } })).toBe(0.5);
    expect(at(0, { finished: true })).toBe(0);
    expect(at(0, { matchOver: false })).toBe(0);
  });
});

// --- heavy-rules --- the other formats (spec section 10)
describe("a series, a bracket and a boss run", () => {
  const show = (kind: string, over: object = {}) => ({ kind, a: 0, b: 1, champion: -1, winnerSide: -1, round: 0, pair: 0, rematchNext: false, score: [0, 0], wave: 1, waves: 4, rounds: [[{ a: 0, b: 1, winner: -1 }, { a: 2, b: 3, winner: -1 }], [{ a: -2, b: -2, winner: -1 }]], ...over });
  const labelsOf = (locale: "en" | "pl" | "es") => {
    const m = LOCALES[locale].FightLeague as unknown as Record<string, string>;
    return { vs: m.canvasVs, draw: m.canvasDraw, wins: (name: string) => m.canvasWins.replace("[name]", name), shows: { round: (code: string) => m[`canvasRound_${code}`] } } as never;
  };

  it("names the show's own winner, also after a level last match", () => {
    const side = (winnerTeam: number, s: object, finished = true) => flHouseWinner({ winnerTeam, finished, show: s } as never);
    expect(side(1, show("single", { champion: 1 }))).toBe(1);
    expect(side(-1, show("single"))).toBe(-1);
    expect(side(-1, show("series", { champion: 1 }))).toBe(1);
    expect([side(-1, show("bracket", { a: 3, b: 0, champion: 3 })), side(-1, show("bracket", { a: 3, b: 0, champion: 0 }))]).toEqual([0, 1]);
    expect(side(-1, show("boss", { champion: 1 }))).toBe(1);
    expect(side(0, show("series"), false)).toBe(0); // (a match between: its own winner)
  });

  it("says over a question that names no bout who fights, and who won the last one, in three languages, on a line that fits", () => {
    const ctx = fakeCanvas(1920, 1920).ctx as unknown as CanvasRenderingContext2D;
    const pair = viewOf("1v1", [row("thor"), row("loki")]);
    const bout = (locale: "en" | "pl" | "es", s: object, over: object = {}, view = pair) => flHouseBout({ ...view, matchOver: false, finished: false, show: s, ...over } as never, labelsOf(locale));
    const between = { matchOver: true };
    expect(bout("en", show("bracket"))).toBe("Semi-final · Thor vs Loki");
    expect(bout("pl", show("bracket", { round: 1 }))).toBe("Finał · Thor vs Loki");
    const won = show("bracket", { rounds: [[{ a: 0, b: 1, winner: 1 }, { a: 2, b: 3, winner: -1 }], [{ a: 1, b: -2, winner: -1 }]] });
    expect(bout("es", won, between)).toBe("Semifinal · Gana Loki.");
    expect(bout("en", show("bracket", { rematchNext: true }), between)).toBe("Semi-final · Draw.");
    expect(bout("en", show("bracket"), { ...between, finished: true })).toBe("Semi-final · Thor vs Loki"); // (the end is the verdict's)
    expect([bout("en", show("boss")), bout("en", show("boss"), between)]).toEqual(["Thor vs Loki", "Thor wins."]);
    expect([bout("en", show("single")), bout("en", show("series"))]).toEqual(["", ""]);
    const long = viewOf("1v1", [...FL_ROSTER].sort((a, b) => flHouseShortName(b).length - flHouseShortName(a).length).slice(0, 2));
    for (const locale of ["en", "pl", "es"] as const) {
      const words = bout(locale, show("bracket", { rounds: [Array.from({ length: 4 }, () => ({ a: 0, b: 1, winner: -1 }))] }), {}, long);
      const g = headPlace(...FRAMES.tall).geometry;
      expect(headSubLines(ctx, words, g.x1 - g.x0, g.k), words).toHaveLength(1);
    }
  });

  it("counts from the first win of a series and from nought beaten by a boss, and answers the boss's question", { timeout: 60_000 }, () => {
    const at = (s: object) => flHouseCounter({ fighters: [], match: "1v1", show: s } as never, { won: "won" });
    // (a win counts from its blow on, not from the next bout; a draw before a rematch does not)
    const between = (s: object, over: object = {}) => flHouseCounter({ fighters: [], match: "1v1", matchOver: true, finished: false, show: s, ...over } as never, { won: "won" })?.value;
    expect([between(show("boss")), between(show("boss", { wave: 3 })), between(show("boss", { wave: 3, rematchNext: true })), between(show("boss", { wave: 4, champion: 0 }), { finished: true })]).toEqual(["1", "3", "2", "4"]);
    expect([at(show("series")), at(show("series", { score: [0, 1] }))]).toEqual([null, { value: "0 : 1", label: "won" }]);
    expect([at(show("boss")), at(show("boss", { wave: 3 })), at(show("boss", { wave: 4, champion: 0 }))]).toEqual([{ value: "0" }, { value: "2" }, { value: "4" }]);
    vi.stubGlobal("document", fakeDocument());
    const seen = new Set<string>();
    for (const [format, hp] of [["flM=boss&flBw=2", 40], ["flM=bracket&flBr=4", 40], ["flBo=3", 60]] as const) {
      for (let seed = 1; seed <= 3; seed++) {
        const engine = engineOf(`${HEAVY}&${format}&flHp=${hp}`, seed);
        const view = engine.getFightLeagueView();
        const layer = new FightLeagueLayer();
        for (let i = 0; i < 200 && !view.finished; i++) {
          const { head } = frameOf(engine, layer);
          expect(head.verdict).toBeNull();
          if (view.matchOver) expect(inside(layer).fr.zoomK).toBe(1); // (the full finish is the last match's)
          if (view.show.kind === "boss" && !view.finished) expect(head.counter, `${format} ${seed} ${i}`).toMatchObject({ value: String(view.show.wins[0]) });
          run(engine, 0.7, () => view.finished);
        }
        expect(view.finished, `${format} ${seed}`).toBe(true);
        run(engine, 1.3);
        const { head } = frameOf(engine, layer);
        const words = head.verdict!.text;
        const beaten = view.show.champion === 0 ? view.show.wave : view.show.wave - 1;
        const winner = view.fighters.find((f) => f.team === flHouseWinner(view))!;
        expect(words).toBe(view.show.kind === "boss" && beaten > 0 ? `${flHouseName(view, view.fighters.find((f) => f.boss)!)} beats ${beaten}.` : `${flHouseName(view, winner)} wins.`);
        expect(layer.verdictTitle).toBe(words);
        seen.add(view.show.kind);
      }
    }
    expect([...seen].sort()).toEqual(["boss", "bracket", "series"]);
  });

  it("goes from bout to bout in 1.3 s with no card, whatever the link's (flCard), the arena cleared, the boss healed", { timeout: 60_000 }, () => {
    for (const format of ["flM=boss&flBw=3", "flM=bracket&flBr=4", "flM=boss&flBw=3&flCard=0", "flM=bracket&flBr=4&flCard=9"]) {
      const engine = engineOf(`${HEAVY}&${format}&flHp=40`);
      const view = engine.getFightLeagueView();
      let bouts = 0;
      while (!view.finished && view.timeMs < 200_000) {
        run(engine, 120, () => view.matchOver);
        if (view.finished) break;
        const [over, serial, hp] = [view.finishMs, view.matchSerial, view.show.bossHp];
        let [cleared, health] = [0, hp];
        while (view.matchSerial === serial) {
          cleared = flHouseCleared(view);
          if (cleared === 0) expect(view.timeMs - over, format).toBeLessThan(1150); // (the arena clears as the halves have gone)
          if (view.show.kind === "boss") {
            expect(view.fighters[0].hp, format).toBeGreaterThanOrEqual(health - 1e-6); // (its bar fills, it never jumps back)
            health = view.fighters[0].hp;
          }
          run(engine, 1 / 60);
        }
        if (view.show.kind === "boss") expect(health, format).toBeCloseTo(view.show.bossHp, 6);
        expect(cleared, format).toBeGreaterThan(0.85);
        expect(view.show.matchStartMs - over, format).toBeLessThanOrEqual(FL2_INTERLUDE_MS + FL2_NEXT_MS + 2 * STEP + 1e-6);
        if (view.show.kind === "boss") expect(view.show.bossHp).toBeGreaterThan(hp);
        bouts++;
      }
      expect(bouts, format).toBeGreaterThan(0);
    }
  });

  it("shows the last ten seconds of a clock as the number, then the verdict at the cap", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(`${HEAVY}&flHp=5000&flT=15`);
    const view = engine.getFightLeagueView();
    run(engine, 12);
    const { head } = frameOf(engine);
    expect(head.counter).toMatchObject({ unit: "s" });
    run(engine, 60, () => view.finished);
    expect(view.byTime).toBe(true);
    const now = frameOf(engine).head;
    expect(now.verdict!.alpha).toBeGreaterThan(0);
    run(engine, 0.3);
    const { head: end, layer } = frameOf(engine);
    expect(end.verdict).toMatchObject({ alpha: 1, text: view.winnerTeam < 0 ? "Draw." : expect.stringMatching(/ wins\.$/) });
    if (view.winnerTeam < 0) expect([end.counter, inside(layer).fr.zoomK]).toEqual([null, 1]);
  });
});

describe("the painters' rules", () => {
  it("read no clock and no random number, and draw flat: no gradient, no blur, no shadow", () => {
    for (const file of ["house.ts", "houseFinish.ts"]) {
      const source = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/fightLeague", file), "utf8");
      expect(source, file).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date|Gradient|shadowBlur|\.filter\s*=/);
    }
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(HEAVY);
    run(engine, 3);
    const a = frameOf(engine);
    const b = frameOf(engine);
    expect(b.chrome.shapes).toEqual(a.chrome.shapes);
    expect(a.chrome.ctx.calls.length).toBeLessThan(80);
  });

  it("shows the lost ground of a sudden death as hatch with a bone line, and nothing of the old floor: no veil, no scar, no flash on the wall", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const arena of ["square", "circle"]) {
      const engine = engineOf(`${HEAVY}&flHp=5000&flT=4&flA=${arena}`);
      const view = engine.getFightLeagueView();
      run(engine, 7);
      expect(view.field!.half).toBeLessThan(view.field!.fullHalf - 1);
      Object.assign(view, { slowTimeUntil: Infinity, slowTimeTeam: 0 });
      const { world } = frameOf(engine);
      const lines = new Set(world.shapes.filter((s) => s.name === "stroke").map((s) => s.stroke));
      expect(lines.has(CLIP.hatch) && lines.has(CLIP.bone), arena).toBe(true);
      for (const old of ["#3b0d0d", "#0d9488"]) expect(world.shapes.map((s) => s.fill), arena).not.toContain(old);
      for (const old of ["#ef4444", "#ccfbf1", "rgba(220, 38, 38, 0.5)"]) expect([...lines], arena).not.toContain(old);
    }
  });

  it("leaves the engine's own pieces of a won match out: the canvas draws no confetti over a fight in the house look", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(HEAVY);
    run(engine, 60, () => engine.getFightLeagueView().finished);
    run(engine, 0.2);
    expect(engine.getParticles().length).toBeGreaterThan(0); // (the engine still throws them: every other look draws them)
    const canvas = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Canvas.tsx"), "utf8");
    expect(canvas.slice(canvas.indexOf("for (const part of engine.getParticles())")).slice(0, 4000)).toContain("if (house && flView) break;");
  });

  it("writes no name over the arena, in no format, unless the link asks for the tags", () => {
    vi.stubGlobal("document", fakeDocument());
    const tag = vi.spyOn(HouseBodies.prototype, "drawTag");
    for (const query of [START, HEAVY]) {
      for (const match of ["1v1", "2v2", "ffa3", "ffa4", "3v3"]) {
        const engine = engineOf(`${query}&flM=${match}`);
        run(engine, 2);
        const { view, world } = frameOf(engine);
        const names = view.fighters.flatMap((f) => [f.row.name, f.row.short ?? f.row.name].map((w) => w.toLowerCase()));
        const said = world.ctx.calls.filter((c) => /Text$/.test(c.name)).map((c) => String(c.args[0]).toLowerCase());
        expect(said.filter((w) => names.includes(w)), `${query} ${match}`).toEqual([]);
        expect(tag, `${query} ${match}`).not.toHaveBeenCalled();
      }
    }
    const { view } = frameOf(engineOf(`${HEAVY}&flM=2v2&flTg=on`));
    expect(tag).toHaveBeenCalledTimes(view.fighters.length);
  });

  it("draws no card, no count and no word over the arena under either rules, from the first frame to the last", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    // (the ability's name has its own place under the arena: the layout's first test, and tests/fightLeagueHouseFx.test.ts)
    vi.spyOn(HouseFx.prototype, "drawAbilityWord").mockImplementation(() => {});
    for (const query of [START, HEAVY]) {
      const engine = engineOf(query);
      const layer = new FightLeagueLayer();
      const seen = new Set<string>();
      for (let i = 0; i < 90 * 6 && !engine.getFightLeagueView().finished; i++) {
        const { chrome } = frameOf(engine, layer);
        for (const s of chrome.shapes) if (s.name === "fillText") seen.add("words");
        expect(layer.vsShown).toBe(false);
        expect(layer.card.w).toBe(0);
        run(engine, 1 / 6);
      }
      expect([...seen], query).toEqual([]);
      expect([layer.shows.bracketShown, layer.shows.championShown, layer.shows.bossBarShown]).toEqual([false, false, false]);
    }
  });
});
