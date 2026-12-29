import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CTF_HOUSE_HALF, ctfHouseHalf, ctfHouseHalfShare, drawCtfHouseFlag } from "@/components/simulator/ctfHouseRenderer";
import { HOUSE_START, houseStartWeight } from "@/components/simulator/houseFeed";
import { MAZE_HOUSE_LIST, MAZE_HOUSE_PATH, mazeHousePath, mazeHouseWall } from "@/components/simulator/mazeHouseRenderer";
import { PADDLE_HOUSE_FLIGHTS, PADDLE_HOUSE_LIFE, PaddleHouseFlights, PaddleHouseHold, paddleHouseRoom } from "@/components/simulator/paddleHouseRenderer";
import { RACE_HOUSE_COLORS, RACE_HOUSE_PODIUM, raceHouseColor, raceHouseShift } from "@/components/simulator/raceHouseRenderer";
import { ArenaLayer, DEFAULT_ARENA_LABELS, type ArenaRenderOptions } from "@/components/simulator/arenaRenderer";
import { DEFAULT_JDM_RHYTHM_LABELS, PaddleLayer, type JdmRhythmRenderOptions } from "@/components/simulator/jdmRhythmRenderer";
import { DEFAULT_MAZE_LABELS, MazeLayer, type MazeRenderOptions } from "@/components/simulator/mazeRenderer";
import { DEFAULT_RACE_LABELS, RaceLayer, type CanvasRaceOptions, type RaceRenderOptions } from "@/components/simulator/raceRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { textFont } from "@/components/simulator/clipType";
import { HOUSE_LIST, drawHouseList, houseListRow, houseSideNames, houseSides, type HouseListRow } from "@/components/simulator/sideHouse";
import { defaultRacerNames } from "@/components/simulator/sections/RaceSection";
import { PD_PLATFORM } from "@/lib/physics/modes/paddle";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipLine, clipMix, houseLookDraws } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { TRACK_X0, TRACK_X1 } from "@/lib/physics/raceTrack";
import { RACER_NAME_KEYS, racerColor } from "@/lib/raceRoster";
import { beginHead, emptyHead, endHead, type HeadFrame } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- The four fields with their own lines in the house look: Capture the Flag (vermilion against
 * cobalt on tinted halves, a drawn flag), Maze (bone walls, each runner's way in its own pigment), Race (a bone corridor,
 * flat squares with their place, a drawn podium) and Paddle Keep-Up (a bone frame, lives as squares, one tail). Every
 * frame is flat: no glow, no gradient, no see-through paint, no emoji. The count is the head block's counter and the
 * ending its verdict, a side's or a racer's colour as a square. In every other look each renderer draws what it drew,
 * its words in sentence case.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const FIELD_MODES = ["ctf", "maze", "race", "paddle"] as const;
/** The start looks of the four modes (the modes tool's start settings). */
const START: Record<(typeof FIELD_MODES)[number], string> = {
  ctf: "mode=ctf&s=600&ctfn=3",
  maze: "mode=maze&mzc=14&mzd=25&mzto=1&mzfo=1",
  race: "mode=race&rcl=6&rcst=0&rcmm=0",
  paddle: "mode=paddle&pdsk=0.85&pdg=20",
};
const HEX = /^#[0-9a-f]{6}$/;

const SIDE = 1080;
const STEP = 1000 / 60;
const KEPT = ["fillStyle", "strokeStyle", "lineWidth", "lineCap", "lineJoin", "globalAlpha", "globalCompositeOperation", "font", "textAlign", "textBaseline", "shadowColor", "shadowBlur"];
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

/** A fake canvas whose drawing calls remember the state they were made with, and whose save() and restore() keep that state as a canvas does. */
function recorder(side = SIDE): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(side, side).ctx;
  const drawn: Drawn[] = [];
  const stack: Record<string, unknown>[] = [];
  const save = ctx.save as () => unknown;
  const restore = ctx.restore as () => unknown;
  ctx.save = () => { stack.push(Object.fromEntries(KEPT.map((key) => [key, ctx[key]]))); return save(); };
  ctx.restore = () => { Object.assign(ctx, stack.pop() ?? {}); return restore(); };
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect", "drawImage"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => { drawn.push({ name, args, stroke: ctx.strokeStyle, fill: ctx.fillStyle, alpha: ctx.globalAlpha, width: ctx.lineWidth, font: ctx.font, blur: ctx.shadowBlur }); return logged(...args); };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}
function engineOf(query: string, seed = 2): PhysicsEngine {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, { width: SIDE, height: SIDE }), s.mode, modeSettingsOfSettings(s), seed);
}
function run(engine: PhysicsEngine, seconds: number, until?: () => boolean) {
  for (let i = 0; i < Math.round(seconds * 60); i++) { if (until?.()) return; engine.update(STEP, 0); engine.consumeSoundEvents(); }
}
function frameOpen(runMs = Infinity, locale?: string): { head: HeadFrame; shut: () => HeadFrame } {
  beginHouse(SIDE, CLIP.bone, CLIP.ground, runMs);
  houseSides(null);
  const head = beginHead(emptyHead(), undefined, locale);
  return { head, shut: () => { endHead(); endHouse(); return head; } };
}
const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
const gradients = (ctx: FakeContext) => ctx.calls.filter((c) => /Gradient/.test(c.name)).length;
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => String(d.fill));
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke" || d.name === "strokeRect").map((d) => String(d.stroke));
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText");
/** The words of a frame: a tabular number is drawn a glyph at a time, so the glyphs of one baseline and fill are joined. */
const said = (drawn: Drawn[]) => texts(drawn).map((d) => String(d.args[0])).join(" ");

/**
 * A house frame is flat: nothing glows, no gradient is made, every colour is one flat #rrggbb, every body and word is at
 * full strength (only the shared events' lines fade: a widening ring, the pieces, a strike), nothing is pasted from a
 * sprite unless the frame says so, and the context is left as it was found.
 */
function expectFlat(ctx: FakeContext, drawn: Drawn[], label: string, sprites = 0) {
  expect(drawn.length, label).toBeGreaterThan(0);
  expect(drawn.filter((d) => d.blur !== 0), label).toEqual([]);
  expect(drawn.filter((d) => d.alpha !== 1 && d.name !== "stroke").map((d) => d.name), label).toEqual([]);
  expect(gradients(ctx), label).toBe(0);
  for (const color of [...fills(drawn), ...strokes(drawn), ...texts(drawn).map((d) => String(d.fill))]) expect(color, label).toMatch(HEX);
  for (const d of texts(drawn)) expect(d.font, `${label} ${String(d.args[0])}`).toMatch(/"Archivo(?: Clip)?"/);
  expect(drawn.filter((d) => d.name === "drawImage").length, label).toBe(sprites);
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

const NO_EMOJI = /\p{Extended_Pictographic}/u;
const arenaOptions = (): ArenaRenderOptions => ({ wallColor: () => "#38bdf8", wallThickness: 4, showWallGlow: true, showGlow: true, showTrails: true, roster: null, showNames: false, numbers: true, labels: DEFAULT_ARENA_LABELS, ctfGoal: 3, trailThickness: 1 });
const paddleOptions = (): JdmRhythmRenderOptions => ({ wallColor: () => "#38bdf8", wallThickness: 4, showWallGlow: true, showGlow: true, showTrails: true, bodyColor: CLIP.vermilion });
const mazeOptions = (nowMs: number): MazeRenderOptions => ({ dpr: 1, roster: [], showNames: false, showWallGlow: true, labels: DEFAULT_MAZE_LABELS, nowMs, width: SIDE, height: SIDE }) as MazeRenderOptions;
const RACE_NAMES = ["Red", "Blue", "Amber", "Green", "White", "Violet", "Rose", "Teal", "Orange", "Lime", "Cyan", "Brown", "Indigo", "Silver", "Maroon", "Mint"];
const raceOptions = (): RaceRenderOptions => ({ wallColor: () => "#38bdf8", wallThickness: 4, showGlow: true, showTrails: true, trailThickness: 1 });
const racePage = (patch: Partial<CanvasRaceOptions> = {}): CanvasRaceOptions => ({ names: RACE_NAMES, colors: RACE_NAMES.map((_, i) => racerColor(i)), emoji: RACE_NAMES.map(() => ""), showStandings: false, showMiniMap: false, cupEnabled: false, cup: null, cupTitle: "", runKeyPrefix: "t", labels: DEFAULT_RACE_LABELS, ...patch });

/** One frame of Capture the Flag, in the look or out of it. */
function ctfFrame(engine: PhysicsEngine, look: boolean) {
  const view = engine.getArenaView()!;
  const layer = new ArenaLayer();
  const o = arenaOptions();
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawStage(rec.g, view, o);
  layer.drawBodies(rec.g, engine.getBalls(), view, o);
  layer.drawOverlay(rec.g, SIDE, SIDE, view, o);
  return { view, layer, rec, head: frame?.shut() ?? null };
}

/** One frame of Paddle Keep-Up, as a clip draws it (no controller tag). */
function paddleFrame(engine: PhysicsEngine, look: boolean) {
  const view = engine.getPaddleView();
  const layer = new PaddleLayer();
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawWorld(rec.g, view, paddleOptions());
  layer.drawOverlay(rec.g, view, DEFAULT_JDM_RHYTHM_LABELS, true);
  return { view, layer, rec, head: frame?.shut() ?? null };
}

/** One frame of the maze. */
function mazeFrame(engine: PhysicsEngine, look: boolean) {
  const view = engine.getMazeView();
  const layer = new MazeLayer();
  const rec = recorder();
  const o = mazeOptions(engine.getElapsedMs());
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawStage(rec.g, view, engine.getBalls(), o);
  layer.drawBodies(rec.g, view, o);
  const bottom = layer.drawOverlay(rec.g, view, o, { inset: 0, teamBanner: false });
  return { view, layer, rec, bottom, head: frame?.shut() ?? null };
}

/** One frame of the race: the world under the camera, then the screen. */
function raceFrame(engine: PhysicsEngine, look: boolean, page: CanvasRaceOptions | null = racePage(), locale?: string) {
  const view = engine.getRaceView();
  const layer = new RaceLayer();
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs(), locale) : null;
  rec.g.save();
  layer.applyCamera(rec.g, view, page);
  const moved = rec.ctx.calls.filter((c) => c.name === "translate")[0]?.args as number[];
  layer.drawWorld(rec.g, view, raceOptions(), page, view.cameraY, view.cameraY + SIDE);
  layer.drawRacers(rec.g, engine.getBalls(), view, raceOptions(), page);
  rec.g.restore();
  layer.drawOverlay(rec.g, view, page, 0, 16);
  return { view, layer, rec, moved, head: frame?.shut() ?? null };
}

afterEach(() => {
  endHead();
  endHouse();
  houseSides(null);
  vi.unstubAllGlobals();
});

describe("the fields with their own lines", () => {
  it("are on the look's list, each with its renderer's house drawing: flat by construction, and no emoji", () => {
    for (const mode of FIELD_MODES) {
      expect(HOUSE_MODES, mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
    }
    for (const file of ["ctfHouseRenderer.ts", "mazeHouseRenderer.ts", "raceHouseRenderer.ts", "paddleHouseRenderer.ts"]) {
      const source = read(`src/components/simulator/${file}`);
      expect(source, file).toContain("--- plate-redesign ---");
      expect(source, file).not.toMatch(/shadowBlur = [^0]|shadowColor|create(Linear|Radial|Conic)Gradient|rgba\(|hsla?\(|Emoji/);
      expect(source, file).not.toMatch(NO_EMOJI);
      expect(source, file).not.toMatch(/Math\.random|Date\.now|performance\.now/);
    }
    // nothing of the look reaches the physics: the renderers read a mode's view and its pure geometry, never its rules
    for (const file of ["ctfHouseRenderer.ts", "mazeHouseRenderer.ts", "raceHouseRenderer.ts", "paddleHouseRenderer.ts"]) {
      const imports = read(`src/components/simulator/${file}`).match(/^import [^;]+;/gm) ?? [];
      for (const line of imports.filter((l) => /physics\/modes\//.test(l))) expect(line, file).toMatch(/^import (?:type )?\{[^}]*\} from|^import \{/);
    }
  });

  it("say their words in sentence case in every look, in the three languages: no capitals, no exclamation mark, no emoji", () => {
    const keys: [string, string[]][] = [
      ["ArenaGames", ["capture", "time", "canvasFirstTo", "canvasFinalScore", "canvasTimeScore"]],
      ["JdmRhythm", ["auto", "score", "miss", "gameOver", "win", "canvasCatches", "canvasBestStreak"]],
      ["Maze", ["canvasTitle", "canvasBadgeTop", "canvasBadgeBottom", "canvasWins", "canvasTimeUp", "canvasClosest", "canvasToExit"]],
      ["Simulator", ["canvasRaceGo", "canvasRaceStandings", "canvasRaceLeader", "canvasRaceLap", "canvasRaceFinalLap", "canvasRaceFinish", "canvasRaceSwap", "canvasRaceTakesLead", "canvasRaceSwapped", "canvasRaceWins", "canvasRacePodium", "canvasRaceLapWord", "canvasRaceLeads"]],
    ];
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      for (const [space, list] of keys) {
        const m = (messages as unknown as Record<string, Record<string, string>>)[space];
        for (const key of list) {
          const text = m[key];
          expect(text, `${locale} ${space}.${key}`).toMatch(/\S/);
          expect(text.replace(/\[[a-z]+\]|\{[^{}]*\{|\}|plural|one|few|many|other/g, ""), `${locale} ${space}.${key}`).not.toMatch(/\p{Lu}{2}|[!¡;()–—]/u);
          expect(text, `${locale} ${space}.${key}`).not.toMatch(NO_EMOJI);
        }
      }
    }
    // the canvas's own words (a page without labels) say the English messages
    expect([DEFAULT_ARENA_LABELS.capture, DEFAULT_ARENA_LABELS.time]).toEqual([en.ArenaGames.capture, en.ArenaGames.time]);
    expect([DEFAULT_JDM_RHYTHM_LABELS.gameOver, DEFAULT_JDM_RHYTHM_LABELS.miss, DEFAULT_JDM_RHYTHM_LABELS.catches, DEFAULT_JDM_RHYTHM_LABELS.bestStreak]).toEqual([en.JdmRhythm.gameOver, en.JdmRhythm.miss, en.JdmRhythm.canvasCatches, en.JdmRhythm.canvasBestStreak]);
    expect([DEFAULT_MAZE_LABELS.title, DEFAULT_MAZE_LABELS.badgeTop, DEFAULT_MAZE_LABELS.badgeBottom, DEFAULT_MAZE_LABELS.timeUp, DEFAULT_MAZE_LABELS.toExit]).toEqual([en.Maze.canvasTitle, en.Maze.canvasBadgeTop, en.Maze.canvasBadgeBottom, en.Maze.canvasTimeUp, en.Maze.canvasToExit]);
    expect([DEFAULT_RACE_LABELS.go, DEFAULT_RACE_LABELS.standings, DEFAULT_RACE_LABELS.leader, DEFAULT_RACE_LABELS.finalLap, DEFAULT_RACE_LABELS.finish, DEFAULT_RACE_LABELS.swap, DEFAULT_RACE_LABELS.podium, DEFAULT_RACE_LABELS.lapWord, DEFAULT_RACE_LABELS.leads]).toEqual([
      en.Simulator.canvasRaceGo, en.Simulator.canvasRaceStandings, en.Simulator.canvasRaceLeader, en.Simulator.canvasRaceFinalLap, en.Simulator.canvasRaceFinish, en.Simulator.canvasRaceSwap, en.Simulator.canvasRacePodium, en.Simulator.canvasRaceLapWord, en.Simulator.canvasRaceLeads,
    ]);
    expect(DEFAULT_RACE_LABELS.wins("Red")).toBe(en.Simulator.canvasRaceWins.replace("[a]", "Red"));
    // the page hands the new labels over, a line a word (decision 20: single label lines)
    const page = read("src/components/simulator/Simulator.tsx");
    for (const line of ['catches: t("JdmRhythm.canvasCatches")', 'bestStreak: t("JdmRhythm.canvasBestStreak")', 'toExit: t("Maze.canvasToExit")', 'lapWord: t("Simulator.canvasRaceLapWord")', 'leads: t("Simulator.canvasRaceLeads")']) expect(page, line).toContain(line);
    for (const key of ["canvasFirstTo", "canvasFinalScore", "canvasTimeScore"]) expect(page, key).toContain(`ArenaGames.${key}`);
    // no renderer of these modes draws an emoji in any look (a visitor's own roster emoji is a sprite, not a word)
    for (const file of ["raceRenderer.ts", "mazeRenderer.ts"]) expect(read(`src/components/simulator/${file}`).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ""), file).not.toMatch(NO_EMOJI);
    const paddle = read("src/components/simulator/jdmRhythmRenderer.ts");
    expect(paddle.slice(paddle.indexOf("export class PaddleLayer")).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "")).not.toMatch(/\p{Extended_Pictographic}|♥/u);
  });
});

describe("a ruled list (sideHouse.ts drawHouseList)", () => {
  const rows = (n: number): HouseListRow[] => Array.from({ length: n }, (_, i) => ({ color: CLIP_SET[i % CLIP_SET.length], name: ["Red", "Blue", "Amber", "Green"][i % 4], value: String(10 * (i + 1)), strong: i === 0 }));

  it("draws a square, a name, a right-aligned number and a hairline under each row, as many rows as fit", () => {
    const h = beginHouse(SIDE);
    const rec = recorder();
    const step = houseListRow(SIDE);
    expect(step).toBeCloseTo(HOUSE_LIST.words * HOUSE_LIST.row, 6);
    const n = drawHouseList(rec.g, rows(3), 3, 100, 200, 300, 900, h);
    expect(n).toBe(3);
    const squares = rec.drawn.filter((d) => d.name === "fillRect" && d.fill !== CLIP.ghost);
    expect(squares.map((d) => d.fill)).toEqual([CLIP.vermilion, CLIP.cobalt, CLIP.amber]);
    for (const q of squares) expect([q.args[0], q.args[2], q.args[3]]).toEqual([100, HOUSE_LIST.square, HOUSE_LIST.square]);
    expect(said(rec.drawn)).toBe("Red 1 0 Blue 2 0 Amber 3 0");
    // a rule under each row, in the ghost colour, a third of a hairline thick, across the list's width; no box round it
    const rules = rec.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.ghost);
    expect(rules.map((d) => [d.args[0], d.args[2], d.args[3]])).toEqual([0, 1, 2].map(() => [100, 300, Math.max(1, h.hair / 3)]));
    expect(rules.map((d) => Number(d.args[1]) + Number(d.args[3]))).toEqual([1, 2, 3].map((k) => expect.closeTo(200 + k * step, 6)));
    expect(rec.drawn.filter((d) => d.name === "stroke" || d.name === "strokeRect")).toEqual([]);
    // the first row's number is the bright one, the others the quiet ink; names are bone
    const figures = texts(rec.drawn).filter((d) => /^\d$/.test(String(d.args[0])));
    expect([...new Set(figures.slice(0, 2).map((d) => d.fill))]).toEqual([CLIP.bone]);
    expect([...new Set(figures.slice(2).map((d) => d.fill))]).toEqual([CLIP.dim]);
    for (const d of texts(rec.drawn).filter((d) => /^[A-Z]/.test(String(d.args[0])))) expect(d.fill).toBe(CLIP.bone);
    expectFlat(rec.ctx, rec.drawn, "list");
    // the rows that fit above the bottom, and none where there is no room for one
    const cut = recorder();
    expect(drawHouseList(cut.g, rows(8), 8, 100, 200, 300, 200 + 2.5 * step, h)).toBe(2);
    expect(drawHouseList(recorder().g, rows(8), 8, 100, 200, 300, 200 + 0.5 * step, h)).toBe(0);
    expect(drawHouseList(recorder().g, rows(8), 0, 100, 200, 300, 900, h)).toBe(0);
  });

  it("sets the names in the clip's narrow face, all together, where the longest nearly fits, then a little smaller, and leaves the numbers as they are", () => {
    const h = beginHouse(SIDE);
    const near = rows(2).map((r, i) => ({ ...r, name: i === 0 ? "Bursztynowy" : "Bo" }));
    const at = (width: number) => {
      const rec = recorder();
      expect(drawHouseList(rec.g, near, 2, 100, 200, width, 900, h)).toBe(2);
      const all = texts(rec.drawn);
      const names = all.filter((d) => !/^\d$/.test(String(d.args[0])));
      expect(new Set(all.filter((d) => /^\d$/.test(String(d.args[0]))).map((d) => d.font))).toEqual(new Set([textFont(HOUSE_LIST.words, 500)]));
      expect(names.length === 0 || names.length === 2, `${width}`).toBe(true);
      expect(new Set(names.map((d) => d.font)).size, `${width}`).toBeLessThanOrEqual(1);
      return names[0]?.font ?? "";
    };
    expect(at(600)).toBe(textFont(HOUSE_LIST.words, 500));
    const steps: string[] = [];
    for (let width = 600; width > 2.5 * HOUSE_LIST.words; width -= 2) {
      const font = at(width);
      const step = !font ? "none" : !font.includes("Archivo Clip") ? "wide" : "narrow";
      if (step === "narrow") expect(Number(/([\d.]+)px/.exec(font)![1]), `${width}`).toBeGreaterThanOrEqual(HOUSE_LIST.small * HOUSE_LIST.words - 0.05);
      if (steps[steps.length - 1] !== step) steps.push(step);
    }
    expect(steps).toEqual(["wide", "narrow", "none"]);
  });

  it("drops the names of every row together where the longest does not fit, and keeps the squares and the numbers", () => {
    const h = beginHouse(SIDE);
    const rec = recorder();
    const long = rows(2).map((r, i) => ({ ...r, name: i === 0 ? "A name far too long for this list" : "Bo" }));
    expect(drawHouseList(rec.g, long, 2, 100, 200, 120, 900, h)).toBe(2);
    expect(said(rec.drawn)).toBe("1 0 2 0");
    expect(rec.drawn.filter((d) => d.name === "fillRect" && d.fill !== CLIP.ghost)).toHaveLength(2);
  });
});

describe("Capture the Flag in the house look", () => {
  it("draws vermilion against cobalt on tinted halves and hands the score to the head block under the goal", () => {
    const engine = engineOf(START.ctf);
    run(engine, 6);
    const { view, rec, head } = ctfFrame(engine, true);
    expectFlat(rec.ctx, rec.drawn, "ctf");
    expect(view.scores.slice(0, 2)).toEqual([1, 1]);
    expect(head!.counter).toEqual({ value: "1 : 1", label: "first to 3" });
    expect(head!.verdict).toBeNull();
    // the field's line is bone, the two sides the ordered set's first two, each half its side's colour sunk into the ground
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
    const used = new Set([...fills(rec.drawn), ...strokes(rec.drawn)]);
    expect([used.has(CLIP.vermilion), used.has(CLIP.cobalt)]).toEqual([true, true]);
    for (const team of [0, 1]) expect(fills(rec.drawn), `half ${team}`).toContain(ctfHouseHalf(CLIP.ground, team === 0 ? CLIP.vermilion : CLIP.cobalt, ctfHouseHalfShare(view, team)));
    expect(ctfHouseHalf(CLIP.ground, CLIP.vermilion, CTF_HOUSE_HALF.rest)).toBe(clipMix(CLIP.ground, CLIP.vermilion, CTF_HOUSE_HALF.rest));
    // no colour of today's palette, no hue wheel on the border
    for (const color of used) expect(color).not.toMatch(/^#(?:ef4444|3b82f6|38bdf8)$/);
    // over the field only the two names with their squares and the clock: no "Capture." banner, no score drawn twice
    expect(said(rec.drawn)).toMatch(/^Red Blue \d : \d \d$/);
    const names = texts(rec.drawn).filter((d) => /^(Red|Blue)$/.test(String(d.args[0])));
    expect(names.map((d) => d.fill)).toEqual([CLIP.bone, CLIP.bone]);
  });

  it("draws the flag: a pole and a cloth in the side's colour, never a glyph", () => {
    const h = beginHouse(SIDE);
    const rec = recorder();
    drawCtfHouseFlag(rec.g, 300, 300, 40, CLIP.cobalt, h);
    expect(texts(rec.drawn)).toEqual([]);
    expect(fills(rec.drawn)).toEqual([CLIP.cobalt]);
    expect(strokes(rec.drawn)).toEqual([CLIP.bone]);
    expectFlat(rec.ctx, rec.drawn, "flag");
  });

  it("names the winner by its colour with that colour's square, and the final score as the result", () => {
    const engine = engineOf(START.ctf);
    run(engine, 60, () => engine.getArenaView()!.finished);
    run(engine, 1.5);
    const { view, rec, head, layer } = ctfFrame(engine, true);
    expect([view.finished, view.winner, view.byTime]).toEqual([true, 0, false]);
    expectFlat(rec.ctx, rec.drawn, "ctf end");
    expect(head!.verdict).toMatchObject({ text: "Red wins.", swatch: CLIP.vermilion });
    expect(head!.counter).toEqual({ value: `${view.scores[0]} : ${view.scores[1]}`, label: "final score" });
    // no plate, no confetti over the field: the verdict is the head block's
    expect(said(rec.drawn)).not.toMatch(/wins/);
    expect(layer.endBanner.shown).toBe(true);
    // the winner's half is the brighter one
    expect(ctfHouseHalfShare(view, 0)).toBe(CTF_HOUSE_HALF.won);
    expect(ctfHouseHalfShare(view, 1)).toBeLessThan(CTF_HOUSE_HALF.won);
    // the frame rests under the verdict: a wall hit as the clock stops is not left thick on the last picture
    view.wallHitMs.fill(view.timeMs);
    expect(Math.max(...ctfFrame(engine, true).rec.drawn.filter((d) => d.stroke === CLIP.bone).map((d) => d.width))).toBeCloseTo(clipLine(SIDE), 6);
  });

  it("stays today's picture outside the look: its palette, its glow, its banner, in sentence case", () => {
    const engine = engineOf(START.ctf);
    run(engine, 6);
    const { rec, head } = ctfFrame(engine, false);
    expect(head).toBeNull();
    expectOwnLook(rec.ctx, rec.drawn, "ctf old");
    const used = new Set([...fills(rec.drawn), ...strokes(rec.drawn)]);
    expect([used.has("#ef4444"), used.has("#3b82f6"), used.has(CLIP.vermilion)]).toEqual([true, true, false]);
    expect(texts(rec.drawn).map((d) => String(d.args[0]))).toContain("Capture.");
  });
});

describe("Paddle Keep-Up in the house look", () => {
  it("draws a bone frame, a bar, one ball and its lives as squares, and hands the catches to the head block", () => {
    const engine = engineOf(START.paddle);
    run(engine, 6);
    const { view, rec, head } = paddleFrame(engine, true);
    expectFlat(rec.ctx, rec.drawn, "paddle");
    expect(view.hits).toBeGreaterThan(0);
    expect(head!.counter).toEqual({ value: String(view.hits), unit: "/ 20", label: "catches" });
    expect(head!.verdict).toBeNull();
    // no word over the field: no score, no "Score", no streak, no hearts
    expect(texts(rec.drawn)).toEqual([]);
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
    // the lives: one square for each miss still allowed and one for the ball in play, in the ball's colour
    const lives = rec.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.vermilion && d.args[2] === PADDLE_HOUSE_LIFE && d.args[3] === PADDLE_HOUSE_LIFE);
    expect(lives).toHaveLength(view.settings.misses + 1 - view.misses);
    expect(lives.length).toBe(3);
    // every colour is the look's: bone, the ground, the hatch and the ball's
    for (const color of [...fills(rec.drawn), ...strokes(rec.drawn)]) expect([CLIP.bone, CLIP.ground, CLIP.hatch, CLIP.ghost, CLIP.vermilion]).toContain(color);
  });

  it("keeps the launch ring inside the frame: the room from a point to the walls and the ceiling", () => {
    const engine = engineOf(START.paddle);
    const view = engine.getPaddleView();
    const f = view.field;
    const midX = f.left + f.width / 2;
    const midY = f.top + f.size / 2;
    const room = paddleHouseRoom(view, midX, midY);
    expect(room).toBeGreaterThan(0);
    expect(room).toBeLessThanOrEqual(f.width / 2 + 1e-9);
    expect(paddleHouseRoom(view, f.left + 10, midY)).toBeCloseTo(10, 6);
    expect(paddleHouseRoom(view, f.left + f.width - 7, midY)).toBeCloseTo(7, 6);
  });

  it("ends on the verdict: the catches with the best streak on a win, Game over with the catches on a loss, a lost life a ghost outline", () => {
    const won = engineOf(START.paddle);
    run(won, 60, () => won.getPaddleView().over);
    run(won, 1);
    const w = paddleFrame(won, true);
    expect([w.view.over, w.view.won, w.view.hits]).toEqual([true, true, 20]);
    expectFlat(w.rec.ctx, w.rec.drawn, "paddle won");
    expect(w.head!.verdict).toMatchObject({ text: "20 catches." });
    expect(w.head!.verdict!.swatch).toBeUndefined();
    expect(w.head!.counter).toEqual({ value: String(w.view.bestStreak), label: "best streak" });
    expect(texts(w.rec.drawn)).toEqual([]);
    const lost = engineOf("mode=paddle&pdsk=0.4");
    run(lost, 80, () => lost.getPaddleView().over);
    run(lost, 1);
    const l = paddleFrame(lost, true);
    expect([l.view.over, l.view.won]).toEqual([true, false]);
    expectFlat(l.rec.ctx, l.rec.drawn, "paddle lost");
    expect(l.head!.verdict).toMatchObject({ text: "Game over." });
    expect(l.head!.counter).toEqual({ value: String(l.view.hits), unit: "", label: "catches" });
    // every life lost: three ghost outlines, no square in the ball's colour
    expect(l.rec.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.vermilion)).toEqual([]);
    expect(l.rec.drawn.filter((d) => d.name === "strokeRect" && d.stroke === CLIP.ghost)).toHaveLength(3);
  });

  it("keeps the way to each catch as a ghost line, the newest twenty, and starts over with a new run", () => {
    const engine = engineOf(START.paddle);
    const view = engine.getPaddleView();
    const flights = new PaddleHouseFlights();
    run(engine, 60, () => { flights.note(engine.getPaddleView()); return engine.getPaddleView().won; });
    expect(view.hits).toBe(PADDLE_HOUSE_FLIGHTS);
    expect(flights.done.length).toBeGreaterThan(0);
    expect(flights.done.length).toBeLessThanOrEqual(PADDLE_HOUSE_FLIGHTS);
    for (const { xs, ys } of flights.done) {
      expect(xs.length).toBe(ys.length);
      // it ends where the ball meets the platform, and never runs below it
      expect(ys[ys.length - 1]).toBeCloseTo(PD_PLATFORM - view.r, 6);
      expect(Math.max(...ys)).toBeLessThanOrEqual(PD_PLATFORM);
    }
    const h = beginHouse(SIDE);
    const rec = recorder();
    expect(flights.draw(rec.g, view, h)).toBe(flights.done.length);
    expectFlat(rec.ctx, rec.drawn, "flights");
    expect(new Set(rec.drawn.map((d) => d.width))).toEqual(new Set([h.hair]));
    expect(rec.drawn[rec.drawn.length - 1].stroke).toBe(CLIP.ghost);
    // a new run: the clock and the catches went back
    flights.note({ ...view, timeSec: 0, hits: 0, won: false });
    expect(flights.done).toEqual([]);
  });

  it("never drops the ball past the platform under the verdict of a goal reached: it holds it at the top of that flight", () => {
    let held = 0;
    let caught = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const engine = engineOf(START.paddle, seed);
      const hold = new PaddleHouseHold();
      const view = engine.getPaddleView();
      const line = view.field.top + PD_PLATFORM * view.field.size;
      run(engine, 60, () => {
        const balls = engine.getBalls();
        if (!view.won) expect(hold.balls(balls, view, engine.config.gravity)).toBe(balls); // (the play itself is untouched)
        return view.won;
      });
      expect(view.won, `seed ${seed}`).toBe(true);
      let last: number | null = null;
      let kept = false;
      for (let i = 0; i < 180; i++) {
        engine.update(STEP, 0);
        engine.consumeSoundEvents();
        const drawn = hold.balls(engine.getBalls(), view, engine.config.gravity);
        for (const b of drawn) {
          expect(b.y, `seed ${seed}`).toBeLessThanOrEqual(line);
          last = b.y;
        }
        if (drawn !== engine.getBalls() && drawn.length === 1) kept = true;
      }
      expect(last, `seed ${seed}`).not.toBeNull();
      if (kept) held += 1;
      else caught += 1;
      // a run that would have dropped the ball ends with it in the air
      if (view.phase !== "flight") expect(kept, `seed ${seed}`).toBe(true);
    }
    expect(held).toBeGreaterThan(0);
    expect(caught).toBeGreaterThan(0);
  });

  it("stays today's picture outside the look, its words in sentence case and its lives as squares, not glyphs", () => {
    const engine = engineOf(START.paddle);
    run(engine, 6);
    const { view, rec, head } = paddleFrame(engine, false);
    expect(head).toBeNull();
    expectOwnLook(rec.ctx, rec.drawn, "paddle old");
    const words = texts(rec.drawn).map((d) => String(d.args[0]));
    expect(words).toContain("Score");
    expect(words).toContain(`/20`);
    expect(words.join(" ")).not.toMatch(/♥|SCORE|AUTO/);
    // the lives keep their colour, their place and their count
    expect(rec.drawn.filter((d) => d.name === "fillRect" && d.fill === "#f43f5e")).toHaveLength(view.settings.misses + 1);
  });
});

describe("Maze in the house look", () => {
  it("draws bone walls, each runner's way in its own pigment sunk into the ground, and the leader's steps in the head block", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.maze);
    run(engine, 3);
    const { view, rec, head, layer, bottom } = mazeFrame(engine, true);
    expectFlat(rec.ctx, rec.drawn, "maze", 2); // (the walls and the ways are painted once and pasted: two layers)
    expect(bottom).toBe(0); // (no badge, no box: nothing for the page to keep clear)
    expect(view.count).toBe(3);
    // the runners are the ordered set, by their colour's name: not the physics palette's
    expect([0, 1, 2].map((i) => [layer.colorOf(i), layer.nameOf(i)])).toEqual([[CLIP.vermilion, "Red"], [CLIP.cobalt, "Blue"], [CLIP.amber, "Amber"]]);
    expect(mazeHousePath(CLIP.vermilion, CLIP.ground)).toBe(clipMix(CLIP.ground, CLIP.vermilion, MAZE_HOUSE_PATH));
    // the counter: the passages the nearest runner has left, under its square
    const best = Math.min(...Array.from({ length: view.count }, (_, i) => view.runners[i].dist));
    const leader = Array.from({ length: view.count }, (_, i) => i).find((i) => view.runners[i].dist === best)!;
    expect(head!.counter).toEqual({ value: String(best), label: "steps to the exit", swatch: layer.colorOf(leader) });
    expect(head!.verdict).toBeNull();
    // beside the maze a ruled list: every runner's name and steps; no title, no badge, no warning
    expect(said(rec.drawn)).toBe(["Red", "Blue", "Amber"].map((name, i) => `${name} ${String(view.runners[i].dist).split("").join(" ")}`).join(" "));
    expect(said(rec.drawn)).not.toMatch(/Maze|Flashing|intense/);
    expect(MAZE_HOUSE_LIST.listed).toBeGreaterThanOrEqual(view.count);
  });

  it("strikes the walls at the start with the core's swell, capped by the room a cell leaves the runners", () => {
    const engine = engineOf(START.maze);
    const view = engine.getMazeView();
    const rest = beginHouse(SIDE, CLIP.bone, CLIP.ground, Infinity);
    const quiet = mazeHouseWall(view, rest);
    endHouse();
    const struck = beginHouse(SIDE, CLIP.bone, CLIP.ground, HOUSE_START.hold);
    expect(struck.struck).toBeGreaterThan(0.9);
    const loud = mazeHouseWall(view, struck);
    expect(loud).toBeGreaterThan(quiet);
    const f = view.field;
    expect(loud).toBe(houseStartWeight(f.wall, struck.struck, (f.cell - f.wall) / (3 * HOUSE_START.room)));
    expect(loud).toBeLessThanOrEqual(Math.max(f.wall, (f.cell - f.wall) / 3) + 1e-9); // (a third of a passage at most)
  });

  it("ends on one verdict: who escaped, with its square and its time, and no banner over the maze", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.maze);
    run(engine, 60, () => engine.isSimulationFinished());
    const { view, rec, head, layer } = mazeFrame(engine, true);
    expect([view.verdict, view.winner]).toEqual(["exit", 0]);
    expectFlat(rec.ctx, rec.drawn, "maze end", 2);
    expect(head!.verdict).toMatchObject({ text: "Red escaped.", swatch: CLIP.vermilion });
    expect(head!.counter).toMatchObject({ unit: "s", label: "" });
    expect(head!.counter!.value).toMatch(/^\d+\.\d$/);
    expect(said(rec.drawn)).not.toMatch(/escaped|first ball out/);
    expect(layer.bannerDrawn).toBe(true);
  });

  it("stays today's picture outside the look: the physics palette's names, the warning badge, the box, in sentence case", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.maze);
    run(engine, 3);
    const { rec, head, layer } = mazeFrame(engine, false);
    expect(head).toBeNull();
    expectOwnLook(rec.ctx, rec.drawn, "maze old");
    const words = texts(rec.drawn).map((d) => String(d.args[0]));
    expect(words).toEqual(expect.arrayContaining(["Flashing lights", "The end gets intense", "Maze", "Snow", "Aqua", "Hotpink"]));
    // the canvas writes a palette name in sentence case; the finder and the canvas's data keep the palette's own
    expect([layer.shownName(1), layer.nameOf(1)]).toEqual(["Aqua", "AQUA"]);
    // a roster's name stays as typed
    const typed = new MazeLayer();
    const roster: MazeRenderOptions["roster"] = [{ name: "TEAM ONE", color: "#123456", emoji: "" }];
    typed.drawStage(recorder().g, { ...engine.getMazeView(), teamCount: 1 }, engine.getBalls(), { ...mazeOptions(engine.getElapsedMs()), roster });
    expect([typed.shownName(0), typed.shownName(1), typed.nameOf(0)]).toEqual(["TEAM ONE", "Aqua", "TEAM ONE"]);
  });
});

describe("Race in the house look", () => {
  it("keeps the count's room before the lights go out, so the question keeps its lines when the count comes", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.race);
    run(engine, 0.5);
    const before = raceFrame(engine, true);
    expect(before.view.phase).toBe("countdown");
    expect(before.head!.counter).toBeNull();
    expect(before.head!.room).toMatchObject({ value: "0", unit: "%", label: "leads" });
    run(engine, 2.5);
    const after = raceFrame(engine, true);
    expect(after.view.phase).toBe("racing");
    expect(after.head!.room).toBeUndefined();
    expect(after.head!.counter).toMatchObject({ unit: "%", label: "leads" });
  });

  it("draws a bone corridor and flat squares with their place, and hands the leader's share of the way to the head block", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.race);
    run(engine, 6);
    const { view, rec, head, moved } = raceFrame(engine, true);
    expectFlat(rec.ctx, rec.drawn, "race");
    expect(view.phase).toBe("racing");
    // the corridor is centred while the list and the map are off: the track keeps its left column free for them
    expect(moved[0]).toBeCloseTo((0.5 - (TRACK_X0 + TRACK_X1) / 2) * view.track!.field.size, 6);
    expect(moved[0]).toBe(raceHouseShift(view, false, false));
    expect(raceHouseShift(view, true, false)).toBe(0);
    expect(raceHouseShift(view, false, true)).toBe(0);
    // each racer a square of its slot's pigment, its place on it in the ground colour; no name, no crown, no pill
    const places = texts(rec.drawn).filter((d) => /^\d$/.test(String(d.args[0])));
    expect(places.map((d) => String(d.args[0])).sort()).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    for (const d of places) expect(d.fill).toBe(CLIP.ground);
    expect(texts(rec.drawn)).toHaveLength(8);
    // every tail lies under every racer: none crosses a place
    const tail = (d: Drawn) => d.name === "fill" && (RACE_HOUSE_COLORS as readonly string[]).includes(String(d.fill));
    expect(rec.drawn.filter(tail).length).toBeGreaterThanOrEqual(view.racers);
    expect(rec.drawn.findLastIndex(tail)).toBeLessThan(rec.drawn.indexOf(places[0]));
    for (let i = 0; i < view.racers; i++) expect(fills(rec.drawn), RACE_NAMES[i]).toContain(RACE_HOUSE_COLORS[i]);
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
    // the count: the leader's square over "leads", its share of the way; the newest call the quiet line over the hook
    const leader = view.order[0];
    expect(head!.counter).toMatchObject({ unit: "%", label: "leads", swatch: RACE_HOUSE_COLORS[leader] });
    expect(head!.counter!.value).toMatch(/^\d{1,3}$/);
    expect(head!.verdict).toBeNull();
    expect(head!.hook).toBe("");
    expect(head!.sub).toMatch(/^\w+ (passes \w+|takes the lead)$/);
  });

  it("keeps the default names true: the ordered set first, as in every contest between sides, and a visitor's own colour before it", () => {
    expect(RACE_HOUSE_COLORS).toHaveLength(16);
    expect(new Set(RACE_HOUSE_COLORS).size).toBe(16);
    for (const color of RACE_HOUSE_COLORS) expect(color).toMatch(HEX);
    expect(RACE_HOUSE_COLORS.slice(0, 5)).toEqual([CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.bone]);
    expect(RACE_HOUSE_COLORS.slice(0, 8)).toEqual([...CLIP_SET]);
    expect([raceHouseColor(0, racerColor(0)), raceHouseColor(1, racerColor(1))]).toEqual([CLIP.vermilion, CLIP.cobalt]);
    expect(raceHouseColor(0, "#123456")).toBe("#123456");
    expect(raceHouseColor(17, racerColor(17))).toMatch(HEX);
  });

  it("names a racer in the panel as the clip does, by the names of the other contests, in three languages; the page's own names in any other look", () => {
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
      const t = (key: string) => (messages.Controls as Record<string, unknown>)[key] as string;
      const list = messages.Simulator.canvasHouseSideNames;
      const names = defaultRacerNames(t, { themeId: "plate" }, list);
      expect(names, locale).toHaveLength(RACE_HOUSE_COLORS.length);
      expect(names.slice(0, 8), locale).toEqual(houseSideNames({ mode: "territory", themeId: "plate" }, 8, list));
      expect(new Set(names).size, locale).toBe(16); // (no colour of the sixteen goes by another's name)
      expect(defaultRacerNames(t, { themeId: "neon" }, list), locale).toEqual(RACER_NAME_KEYS.map(t));
    }
    // both callers of the page take the one function: the panel and the clip's own roster
    for (const file of ["src/components/simulator/Simulator.tsx", "src/components/simulator/sections/RaceSection.tsx"]) expect(read(file), file).toMatch(/raceRoster\(s\.teams, defaultRacerNames\((ct|t), s, /);
  });

  it("rules the standings as a list in the left column when the visitor has them on, with the leader's word and the gaps", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.race);
    run(engine, 6);
    const { view, rec, moved } = raceFrame(engine, true, racePage({ showStandings: true, showMiniMap: true }));
    expectFlat(rec.ctx, rec.drawn, "race list");
    expect(moved[0]).toBe(0);
    const words = said(rec.drawn);
    for (let k = 0; k < view.racers; k++) expect(words, RACE_NAMES[view.order[k]]).toContain(RACE_NAMES[view.order[k]]);
    expect(words).toContain(`${RACE_NAMES[view.order[0]]} Leader`);
    // a square for each row in the racer's colour and a hairline under it
    for (let k = 0; k < view.racers; k++) expect(rec.drawn.filter((d) => d.name === "fillRect" && d.fill === RACE_HOUSE_COLORS[view.order[k]]).length).toBeGreaterThanOrEqual(1);
    expect(rec.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.ghost && Number(d.args[3]) <= 1.01).length).toBeGreaterThanOrEqual(view.racers);
    // the gaps in the page's decimal mark, as the head block's count
    const digits = (locale?: string) => texts(raceFrame(engine, true, racePage({ showStandings: true, labels: { ...DEFAULT_RACE_LABELS, locale } })).rec.drawn).map((d) => String(d.args[0])).join("");
    expect(digits()).toMatch(/\+\d+\.\d/);
    for (const locale of ["pl", "es"]) {
      expect(digits(locale), locale).toMatch(/\+\d+,\d/);
      expect(digits(locale), locale).not.toMatch(/\d\.\d/);
    }
  });

  it("ends on the verdict and a drawn podium: three bone steps, the squares on them, the rest a ruled list, no confetti", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.race);
    run(engine, 80, () => engine.isSimulationFinished());
    const { view, rec, head, layer } = raceFrame(engine, true);
    expect(view.finishOrder).toHaveLength(8);
    expectFlat(rec.ctx, rec.drawn, "race end");
    const [first, second, third] = view.finishOrder;
    expect(head!.verdict).toMatchObject({ text: `${RACE_NAMES[first]} wins.`, swatch: RACE_HOUSE_COLORS[first] });
    expect(head!.counter).toMatchObject({ unit: "s", label: "" });
    expect(head!.counter!.value).toMatch(/^\d+\.\d$/);
    // the steps: three bone blocks standing on one baseline, the first the tallest, its numeral in the ground colour
    const size = view.track!.field.size;
    const steps = rec.drawn.filter((d) => d.name === "fillRect" && d.fill === CLIP.bone && Number(d.args[2]) > 0.15 * size && Number(d.args[3]) > 0.1 * size);
    expect(steps).toHaveLength(3);
    const heights = steps.map((d) => Number(d.args[3])).sort((a, b) => b - a);
    expect(heights.map((x) => x / size)).toEqual([...RACE_HOUSE_PODIUM.steps].map((x) => expect.closeTo(x, 6)));
    for (const d of steps) expect(Number(d.args[2]) / size).toBeCloseTo(RACE_HOUSE_PODIUM.width, 6);
    expect(new Set(steps.map((d) => Math.round(Number(d.args[1]) + Number(d.args[3])))).size).toBe(1);
    const numerals = texts(rec.drawn).filter((d) => /^[123]$/.test(String(d.args[0])) && d.fill === CLIP.ground && /800/.test(d.font));
    expect(numerals.map((d) => String(d.args[0])).sort()).toEqual(["1", "2", "3"]);
    // the three names under the steps and every other racer in the list under them
    const words = said(rec.drawn);
    for (const i of [first, second, third]) expect(words).toContain(RACE_NAMES[i]);
    for (let k = 3; k < 8; k++) expect(words, `place ${k + 1}`).toContain(`${k + 1}. ${RACE_NAMES[view.finishOrder[k]]} +`);
    expect(words).not.toMatch(/Podium|wins/);
    // the times under the steps and the gaps of the rest: a point in English, a comma in Polish and Spanish, as in the head block
    expect(words.replace(/ /g, "")).toMatch(/\d+\.\d\ds/);
    for (const locale of ["pl", "es"]) {
      const line = said(raceFrame(engine, true, racePage(), locale).rec.drawn).replace(/ /g, "");
      expect(line, locale).toMatch(/\d+,\d\ds/);
      expect(line, locale).not.toMatch(/\d\.\d/);
    }
    // the page's status region still hears the podium in words
    expect(layer.verdictTitle).toBe(`Podium: 1st ${RACE_NAMES[first]}, 2nd ${RACE_NAMES[second]}, 3rd ${RACE_NAMES[third]}`);
  });

  it("stays today's picture outside the look: the roster's colours, sprites and pills, in sentence case", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.race);
    run(engine, 6);
    const { rec, head, moved } = raceFrame(engine, false);
    expect(head).toBeNull();
    expect(moved[0]).toBe(0);
    expectOwnLook(rec.ctx, rec.drawn, "race old");
    const used = new Set(fills(rec.drawn));
    expect([used.has(racerColor(0)), used.has(CLIP.vermilion)]).toEqual([true, false]);
    expect(said(rec.drawn)).toMatch(/\w+ (passes \w+|takes the lead)$/);
  });
});
