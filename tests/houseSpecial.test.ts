import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BLUEPRINT_HOUSE_SET, blueprintHouseColor, blueprintHouseFloor, blueprintHouseNextRing, blueprintHousePalette } from "@/components/simulator/blueprintHouseRenderer";
import { BlueprintLayer, DEFAULT_BLUEPRINT_LABELS, blueprintHouseCounters, endTitle, type BlueprintLabels } from "@/components/simulator/blueprintRenderer";
import { FL_HOUSE_STRIP, FL_HOUSE_TALL, flHouseClock, flHouseCounter, flHouseHealthLeft, flHouseHook, flHouseHp, flHouseMatchup, DEFAULT_FL_HOUSE_LABELS } from "@/components/simulator/fightLeague/house";
import { flDrawnName } from "@/components/simulator/fightLeague/frame";
import { DEFAULT_FIGHT_LEAGUE_LABELS, FightLeagueLayer, type FightLeagueRenderOptions } from "@/components/simulator/fightLeagueRenderer";
import { DEFAULT_JDM_RHYTHM_LABELS, RunnerLayer, type JdmRhythmRenderOptions } from "@/components/simulator/jdmRhythmRenderer";
import { journeyHouseBand, journeyHouseColor, journeyHousePlace } from "@/components/simulator/journeyHouseRenderer";
import { DEFAULT_JOURNEY_LABELS, JourneyLayer, STAGE_GLYPHS, type JourneyRenderOptions } from "@/components/simulator/journeyRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { houseWonGround } from "@/components/simulator/sideHouse";
import { RUNNER_HOUSE_HURDLE, runnerHouseBeats, runnerHouseBody, runnerHouseMarkColor } from "@/components/simulator/runnerHouseRenderer";
import { BLUEPRINT_CATALOG_IDS, catalogBlueprint } from "@/lib/blueprint";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipRamp, houseLookDraws } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { FL_ROSTER, flShortName } from "@/lib/physics/modes/fightLeagueRoster";
import { HEAD, beginHead, counterReserve, emptyHead, endHead, headLayout, headPlace, type HeadCounter, type HeadFrame } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- The four modes with a stage of their own in the house look: Fight League (the ruled block and the
 * head block in the place of the ribbon, the title and the monospace lines), the Beat Runner (a flat square over bone
 * shapes, the landings on the ramp), the Journey (one wall colour all the way down, no map) and Mode Lab (the tile shell
 * kept, the Blueprint's own colours before the look's). The count is the head block's counter and the ending its verdict.
 * In every other look each renderer draws what it drew, its words in sentence case and in the shared type.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const MESSAGES = { en, pl, es } as const;
const SPECIAL = ["journey", "blueprint", "runner", "fightLeague"] as const;
/** The start looks of the four modes. */
const START: Record<(typeof SPECIAL)[number], string> = {
  fightLeague: "mode=fightLeague",
  runner: "mode=runner&rrn=18&rrd=0.85",
  journey: "mode=journey&js=rings%2Cpegs%2Cfunnel%2Chome",
  blueprint: "mode=blueprint",
};
const HEX = /^#[0-9a-f]{6}$/i;
const SIDE = 1080;
const STEP = 1000 / 60;
const KEPT = ["fillStyle", "strokeStyle", "lineWidth", "globalAlpha", "globalCompositeOperation", "font", "shadowColor", "shadowBlur"];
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

/** A fake canvas whose drawing calls remember the state they were made with (tests/houseFields.test.ts has the same one). */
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
function frameOpen(runMs: number): { shut: () => HeadFrame } {
  beginHouse(SIDE, CLIP.bone, CLIP.ground, runMs);
  const head = beginHead(emptyHead());
  return { shut: () => { endHead(); endHouse(); return head; } };
}
const balanced = (ctx: FakeContext) => ctx.calls.filter((c) => c.name === "save").length === ctx.calls.filter((c) => c.name === "restore").length;
const gradients = (ctx: FakeContext) => ctx.calls.filter((c) => /Gradient/.test(c.name)).length;
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => String(d.fill));
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke" || d.name === "strokeRect").map((d) => String(d.stroke));
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText");
const said = (drawn: Drawn[]) => texts(drawn).map((d) => String(d.args[0])).join(" ");
const NO_EMOJI = /\p{Extended_Pictographic}/u;

/** Nothing glows, no gradient is made, every colour is one flat #rrggbb, every word is in the clip's type, and the context is left as it was found. */
function expectFlat(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  expect(drawn.filter((d) => d.blur !== 0), label).toEqual([]);
  expect(gradients(ctx), label).toBe(0);
  for (const color of [...fills(drawn), ...strokes(drawn), ...texts(drawn).map((d) => String(d.fill))]) expect(color, label).toMatch(HEX);
  for (const d of texts(drawn)) expect(d.font, `${label} ${String(d.args[0])}`).toMatch(/"Archivo(?: Clip)?"/);
  expect(ctx.globalCompositeOperation, label).toBe("source-over");
  expect(ctx.shadowBlur, label).toBe(0);
  expect(ctx.globalAlpha, label).toBe(1);
  expect(balanced(ctx), label).toBe(true);
}
/** Today's look is not flat, so the house branch was not taken. */
function expectOwnLook(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  const soft = drawn.some((d) => d.blur !== 0 || d.alpha !== 1) || gradients(ctx) > 0 || [...fills(drawn), ...strokes(drawn)].some((c) => !HEX.test(c)) || drawn.some((d) => d.name === "drawImage");
  expect(soft, label).toBe(true);
}

const runnerOptions = (bodyColor = "#ffffff"): JdmRhythmRenderOptions => ({ wallColor: () => "#38bdf8", wallThickness: 4, showWallGlow: true, showGlow: true, showTrails: true, bodyColor, ownFace: true });
function runnerFrame(engine: PhysicsEngine, look: boolean) {
  const view = engine.getRunnerView();
  const layer = new RunnerLayer();
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawWorld(rec.g, view, runnerOptions());
  layer.drawBodies(rec.g, view, runnerOptions());
  layer.drawParticles(rec.g, view, runnerOptions());
  layer.drawOverlay(rec.g, view, DEFAULT_JDM_RHYTHM_LABELS, runnerOptions());
  return { view, layer, rec, head: frame?.shut() ?? null };
}
const journeyOptions = (engine: PhysicsEngine): JourneyRenderOptions => ({ wallColor: () => "#38bdf8", wallThickness: 4, showGlow: true, showWallGlow: true, gapSize: 0.6, ballRadius: 12, stageLabels: true, obstacles: engine.getObstacles(), obstacleHits: [] });
function journeyFrame(engine: PhysicsEngine, look: boolean) {
  const view = engine.getJourneyView();
  const layer = new JourneyLayer();
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawWorld(rec.g, view, journeyOptions(engine), DEFAULT_JOURNEY_LABELS, SIDE);
  layer.drawOverlay(rec.g, view, DEFAULT_JOURNEY_LABELS);
  return { view, layer, rec, head: frame?.shut() ?? null };
}
const fightOptions = (): FightLeagueRenderOptions => ({ dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS });
function fightFrame(engine: PhysicsEngine, look: boolean, layer = new FightLeagueLayer()) {
  const view = engine.getFightLeagueView();
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawBackdrop(rec.g, view, SIDE, SIDE);
  layer.drawStage(rec.g, view, fightOptions());
  layer.drawBodies(rec.g, view, fightOptions());
  const over = recorder();
  layer.drawOverlay(over.g, view, fightOptions(), { width: SIDE, height: SIDE, inset: 0 });
  return { view, layer, rec, over, head: frame?.shut() ?? null };
}
const labOptions = { showGlow: true, wallColor: "#38bdf8", wallAlpha: () => "rgba(56, 189, 248, 0.5)", wallThickness: 4, showWallGlow: true };
/** The page's words of the games in a language, as Simulator.tsx builds them. */
function labLabels(locale: keyof typeof MESSAGES): BlueprintLabels {
  const m = MESSAGES[locale];
  const games = m.Blueprints as unknown as Record<string, Record<string, string>>;
  const list = (id: string, key: string) => [0, 1, 2].map((i) => games[id][`${key}${i}`]).filter((w) => typeof w === "string");
  return {
    ...DEFAULT_BLUEPRINT_LABELS,
    arenaFull: m.Blueprint.canvasArenaFull,
    teamNames: ["red", "blue", "green", "gold", "purple", "cyan"].map((c) => (m.Blueprint.team as Record<string, string>)[c]),
    nobody: m.Blueprint.canvasNobody,
    catalog: Object.fromEntries(BLUEPRINT_CATALOG_IDS.map((id) => [id, { name: games[id].name, hud: list(id, "hud"), says: list(id, "say"), timeoutSay: games[id].timeoutSay }])),
  };
}
function labFrame(engine: PhysicsEngine, look: boolean, labels = labLabels("en")) {
  const view = engine.getBlueprintView();
  const layer = new BlueprintLayer(() => null);
  const rec = recorder();
  const frame = look ? frameOpen(engine.getElapsedMs()) : null;
  layer.drawWorld(rec.g, view, labOptions);
  layer.drawEffects(rec.g, view);
  layer.drawOverlay(rec.g, view, labels, 0, true);
  return { view, layer, rec, head: frame?.shut() ?? null };
}

afterEach(() => {
  endHead();
  endHouse();
  vi.unstubAllGlobals();
});

describe("the four modes with a stage of their own", () => {
  it("are on the look's list, each with its renderer's house drawing: flat by construction, no emoji, no clock of the machine", () => {
    for (const mode of SPECIAL) {
      expect(HOUSE_MODES, mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
    }
    for (const file of ["runnerHouseRenderer.ts", "journeyHouseRenderer.ts", "blueprintHouseRenderer.ts", "fightLeague/house.ts"]) {
      const source = read(`src/components/simulator/${file}`);
      expect(source, file).toContain("--- plate-redesign ---");
      expect(source, file).not.toMatch(/shadowBlur = [^0]|create(Linear|Radial|Conic)Gradient|rgba\(|hsla?\(/);
      expect(source, file).not.toMatch(NO_EMOJI);
      expect(source, file).not.toMatch(/Math\.random|Date\.now|performance\.now/);
    }
  });

  it("say their words in sentence case in every look, in the three languages: no capitals, no exclamation mark, no emoji", () => {
    const initials = new Set(["MVP"]);
    for (const [locale, m] of Object.entries(MESSAGES)) {
      const words: [string, string][] = [];
      for (const [key, v] of Object.entries(m.FightLeague)) if (key.startsWith("canvas") && typeof v === "string") words.push([`FightLeague.${key}`, v]);
      for (const [key, v] of Object.entries(m.Journey)) if (typeof v === "string") words.push([`Journey.${key}`, v]);
      for (const key of ["complete", "attempt", "jumpHint", "canvasOnBeat", "canvasTempo"] as const) words.push([`JdmRhythm.${key}`, m.JdmRhythm[key]]);
      for (const [key, v] of Object.entries(m.Blueprint)) if (key.startsWith("canvas") && typeof v === "string") words.push([`Blueprint.${key}`, v]);
      for (const [key, v] of Object.entries(m.Blueprint.team)) words.push([`Blueprint.team.${key}`, v]);
      for (const [id, game] of Object.entries(m.Blueprints)) for (const [key, v] of Object.entries(game)) if (/^(hud|say)\d$|^timeoutSay$/.test(key)) words.push([`Blueprints.${id}.${key}`, String(v)]);
      expect(words.length, locale).toBeGreaterThan(90);
      for (const [key, text] of words) {
        const at = `${locale} ${key}: ${text}`;
        expect(text, at).not.toMatch(/[!¡]/);
        expect(text, at).not.toMatch(NO_EMOJI);
        for (const word of text.replace(/\{[^}]*\}|\[[^\]]*\]/g, " ").match(/\p{L}{2,}/gu) ?? []) expect(initials.has(word) || word !== word.toUpperCase(), `${at} (${word})`).toBe(true);
      }
    }
  });
});

describe("Fight League", () => {
  it("draws the frame, the discs and the health bars, asks with the two names and their colours, and writes no word over the arena", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.fightLeague);
    run(engine, 5);
    const { view, over, rec, head, layer } = fightFrame(engine, true);
    expect(layer.bannerShown).toBe(false);
    expect(head!.hook).toBe(`${view.fighters[0].row.name} or ${view.fighters[1].row.name}?`);
    expect(head!.hookParts!.map((p) => p.swatch)).toEqual([expect.stringMatching(HEX), expect.stringMatching(HEX)]);
    expect(head!.sub).toBe("");
    expect(head!.counter).toBeNull(); // (a duel has no number: the health is in the bodies and the bars)
    expect(head!.verdict).toBeNull();
    expectFlat(over.ctx, over.drawn, "fight bars");
    // the bars, each in its fighter's colour as the hook's squares say, and no word: no table, no meters, no clock
    for (const p of head!.hookParts!) expect(fills(over.drawn)).toContain(p.swatch);
    expect(texts(over.drawn)).toEqual([]);
    // no backdrop and no glow of the mode's own: the look's ground shows
    expect(gradients(rec.ctx)).toBe(0);
    expect(strokes(rec.drawn)).toContain(CLIP.bone);
  });

  it("asks nothing where the question is switched off: the two names stand on the quiet line", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.fightLeague);
    run(engine, 5);
    const layer = new FightLeagueLayer();
    layer.question = false;
    const { view, head } = fightFrame(engine, true, layer);
    expect(head!.sub).toBe(`${view.fighters[0].row.name} vs ${view.fighters[1].row.name}`);
    expect(head!.hook).toBe("");
  });

  it("writes a health whole, a team's as its sum, and as the number at the right only a series' games, a boss's wins and the last ten seconds of a clock", () => {
    const words = { won: "won" };
    const f = (hp: number, team: number, alive = true, maxHp = 100) => ({ hp, maxHp, alive, team, slot: team, row: FL_ROSTER[team] });
    const view = (match: string, show: object, ...fighters: ReturnType<typeof f>[]) => ({ match, fighters, show: { kind: "single", score: [0, 0], wave: 0, champion: -1, ...show }, winnerTeam: 0 }) as unknown as Parameters<typeof flHouseCounter>[0] & Parameters<typeof flHouseHealthLeft>[0];
    expect([f(100, 0), f(87.2, 1), f(9, 1, false)].map(flHouseHp)).toEqual([100, 88, 0]);
    expect([f(140, 0, true, 140), f(41.3, 1, true, 140), f(0.2, 1, true, 140)].map(flHouseHp)).toEqual([100, 30, 1]); // (a share of the full health, as the ball writes it)
    expect(flHouseHealthLeft(view("2v2", {}, f(60, 0), f(0, 0, false), f(9.4, 0), f(50, 1)), 0)).toBe(70);
    expect(flHouseCounter(view("1v1", {}, f(100, 0), f(87.2, 1)), words)).toBeNull();
    expect(flHouseCounter(view("ffa3", {}, f(60, 0), f(0, 1, false), f(9, 2)), words)).toBeNull();
    expect(flHouseCounter(view("1v1", { kind: "series" }, f(60, 0), f(9, 1)), words)).toBeNull();
    expect(flHouseCounter(view("1v1", { kind: "series", score: [1, 0] }, f(60, 0), f(9, 1)), words)).toEqual({ value: "1 : 0", label: "won" });
    expect(flHouseCounter(view("1v1", { kind: "boss", wave: 3 }, f(60, 0), f(9, 1)), words)).toEqual({ value: "2" });
    const clock = (timeMs: number, capSec = 90, matchOver = false) => flHouseClock({ timeMs, capSec, matchOver, introMs: 500 });
    expect([clock(500), clock(79_000), clock(80_500), clock(90_400), clock(89_000, 90, true), clock(89_000, 0)]).toEqual([-1, -1, 10, 1, -1, -1]);
    expect(flHouseMatchup(view("1v1", {}, f(1, 0), f(1, 1)), "vs")).toBe(`${FL_ROSTER[0].name} vs ${FL_ROSTER[1].name}`);
    expect(flHouseHook(view("1v1", {}, f(1, 0), f(1, 1)), DEFAULT_FL_HOUSE_LABELS, [{ main: "#111111", second: "#fff" }, { main: "#222222", second: "#fff" }]).map((p) => p.swatch)).toEqual(["#111111", "#222222"]);
  });

  it("writes every name as the roster spells it, and never in capitals", () => {
    for (const row of FL_ROSTER) {
      expect(flDrawnName(row)).toBe(row.short ?? row.name);
      expect(flDrawnName(row).toUpperCase()).toBe(flShortName(row));
    }
  });

  it("puts the bars on the arena's top wall and the ability's word and the fan-made line under it, in either frame", () => {
    for (const at of [FL_HOUSE_TALL, FL_HOUSE_STRIP]) {
      expect(at.bars.y + at.bars.h).toBeCloseTo(at.arena.y - at.line, 6);
      expect(at.arena.y + at.arena.side + at.line).toBeLessThan(at.word.y - 0.74 * at.word.px);
      expect(at.word.y).toBeLessThan(at.fan.y - at.fan.px);
      expect(at.fan.x).toBe(at.arena.x);
    }
  });

  it("ends on the winner's verdict with its colour and the health it has left, with no card over the arena and its floor as it was", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.fightLeague);
    run(engine, 90, () => engine.getFightLeagueView().finished);
    run(engine, 3);
    const layer = new FightLeagueLayer();
    const { view, rec, over, head } = fightFrame(engine, true, layer);
    const winner = view.fighters.find((f) => f.team === view.winnerTeam)!;
    expect(head!.verdict).toMatchObject({ text: `${winner.row.name} wins.`, swatch: expect.stringMatching(HEX) });
    expect(head!.verdict!.swatch).toBe((layer as unknown as { fr: { inks: { main: string }[] } }).fr.inks[winner.slot].main); // (the ball's own colour)
    expect(head!.counter).toEqual({ value: String(flHouseHp(winner)), label: "health left" });
    expect(flHouseHp(winner)).toBeGreaterThan(0);
    expect(layer.verdictTitle).toBe(`${winner.row.name} wins.`); // (the page's status region hears it)
    expect(said(over.drawn)).not.toContain("wins");
    expect(fills(rec.drawn)).not.toContain(houseWonGround({ ground: CLIP.ground }, head!.verdict!.swatch!)); // (the winner does not colour the floor)
    expect(rec.drawn.filter((d) => d.name === "fill" && d.fill === winner.row.accent && d.alpha < 1)).toEqual([]); // (and no see-through disc stands round it)
  });

  it("stays today's picture outside the look: the noir stage with its own title, icons and block", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.fightLeague);
    run(engine, 5);
    const { over, head, layer } = fightFrame(engine, false);
    expect(head).toBeNull();
    expect(layer.noirOn).toBe(true);
    expectOwnLook(over.ctx, over.drawn, "fight old");
  });
});

describe("the Beat Runner", () => {
  it("draws a flat vermilion square over bone shapes, the landings on the ramp, and hands the count over", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.runner);
    run(engine, 6);
    const { view, rec, head } = runnerFrame(engine, true);
    expectFlat(rec.ctx, rec.drawn, "runner");
    const used = new Set([...fills(rec.drawn), ...strokes(rec.drawn)]);
    expect([used.has(CLIP.vermilion), used.has(CLIP.bone), used.has("#38bdf8")]).toEqual([true, true, false]);
    expect(used).toContain(runnerHouseMarkColor(0, view.course.events.length));
    expect(texts(rec.drawn)).toEqual([]);
    expect(head!.counter).toMatchObject({ value: String(view.onBeat), unit: `/ ${view.course.events.length}`, label: "on the beat" });
    expect(head!.sub).toBe(`${Math.round(view.bpm)} beats a minute`);
    expect(view.onBeat).toBeGreaterThan(0);
  });

  it("puts the landings on the ramp from cool to hot, the beats a period apart, and a hurdle lower than the square", () => {
    expect([runnerHouseMarkColor(0, 18), runnerHouseMarkColor(17, 18), runnerHouseMarkColor(0, 1)]).toEqual([clipRamp(0), clipRamp(1), clipRamp(1)]);
    const course = engineOf(START.runner).getRunnerView().course;
    const beats = runnerHouseBeats(course, 0, 60);
    expect(beats.length).toBeGreaterThan(4);
    for (let i = 1; i < beats.length; i++) expect(beats[i] - beats[i - 1]).toBeCloseTo(course.physics.speed * course.period, 6);
    for (const e of course.events.filter((x) => x.landX < 60)) expect(beats.some((x) => Math.abs(x - e.landX) < 0.05), `landing at ${e.landX}`).toBe(true);
    expect(RUNNER_HOUSE_HURDLE.height).toBeLessThan(1);
    expect(runnerHouseBody("#ffffff")).toBe(CLIP.vermilion);
    expect(runnerHouseBody("#123456")).toBe("#123456");
  });

  it("ends on \"Level complete.\" with the landings as the result, with no bar and no confetti", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.runner);
    run(engine, 60, () => engine.getRunnerView().crossed);
    run(engine, 1);
    const { view, rec, head } = runnerFrame(engine, true);
    expect(view.crossed).toBe(true);
    expect(head!.verdict).toMatchObject({ text: "Level complete." });
    expect(head!.counter).toMatchObject({ value: String(view.onBeat), unit: `/ ${view.landings}`, label: "on the beat" });
    expectFlat(rec.ctx, rec.drawn, "runner end");
    // (the last frame is the run: every landing stands on the ground as a line of its colour, over its own cell of the row)
    const n = view.course.events.length;
    for (let i = 0; i < n; i++) {
      const mark = rec.drawn.filter((d) => d.name === "fillRect" && d.fill === (i < view.cleared ? runnerHouseMarkColor(i, n) : CLIP.ghost));
      expect(mark.some((d) => Math.abs(Number(d.args[1]) + Number(d.args[3]) - view.field.floorY) < 1e-6 && Number(d.args[3]) > 6 * view.field.unit), `landing ${i}`).toBe(true);
    }
  });

  it("wears the face a visitor chose, in the look too: only the mode's own old face stays out", () => {
    // (the page draws a chosen face over the bodies, one call for every look; the renderer's own needs `ownFace`, above)
    const page = read("src/components/simulator/Canvas.tsx").split("\n").filter((line) => /faces\.isActive\(\) && rrView\b/.test(line));
    expect(page).toHaveLength(1);
    expect(page[0].slice(0, page[0].indexOf("faces.drawOverlays"))).not.toContain("house");
  });

  it("stays today's picture outside the look: the sky, the face and the glow", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.runner);
    run(engine, 6);
    const { rec, head } = runnerFrame(engine, false);
    expect(head).toBeNull();
    expectOwnLook(rec.ctx, rec.drawn, "runner old");
    expect(strokes(rec.drawn).concat(fills(rec.drawn))).toContain("#38bdf8");
  });
});

describe("the Journey", () => {
  it("draws every stage in one wall colour, the ones ahead waiting and the ones behind as ghosts, with the stage's name over the counter and no map", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.journey);
    run(engine, 2);
    const { view, rec, head } = journeyFrame(engine, true);
    expectFlat(rec.ctx, rec.drawn, "journey");
    const used = new Set([...fills(rec.drawn), ...strokes(rec.drawn)].map((c) => c.toLowerCase()));
    const kind = view.stages[view.active].kind;
    expect(used.has("#38bdf8")).toBe(false);
    expect(used).toContain(CLIP.bone);
    for (const glyph of Object.values(STAGE_GLYPHS)) expect(said(rec.drawn)).not.toContain(glyph);
    expect(head!.counter).toMatchObject({ value: String(view.active + 1), unit: `/ ${view.stages.length}`, label: DEFAULT_JOURNEY_LABELS.names[kind] });
  });

  it("knows where a thing stands on the way: behind, in the ball's stage or ahead", () => {
    const view = { active: 1, stages: [{ bounds: { top: 0, bottom: 100 } }, { bounds: { top: 100, bottom: 200 } }, { bounds: { top: 200, bottom: 300 } }] } as unknown as Parameters<typeof journeyHousePlace>[0];
    expect([journeyHousePlace(view, 50), journeyHousePlace(view, 150), journeyHousePlace(view, 250), journeyHousePlace(view, 50, 250)]).toEqual([-1, 0, 1, 0]);
    // (a wall that ends where the stage begins is behind and one that begins where it ends is the way on, whatever the rounding: the column's two sides agree)
    expect([100 - 1e-9, 100, 100 + 1e-9].map((y) => journeyHousePlace(view, 60, y))).toEqual([-1, -1, -1]);
    expect([200 - 1e-9, 200, 200 + 1e-9].map((y) => journeyHousePlace(view, y, 260))).toEqual([0, 0, 0]);
    const h = { color: CLIP.bone, waiting: "#777777" };
    expect([journeyHouseColor(-1, h), journeyHouseColor(0, h), journeyHouseColor(1, h)]).toEqual([CLIP.ghost, CLIP.bone, "#777777"]);
    for (let i = 0; i < 6; i++) expect(journeyHouseBand(i)).toMatch(HEX);
  });

  it("draws no peg as a grey dot on the column's wall: one set into the wall is bone, and gone with its stage", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.journey);
    run(engine, 40, () => engine.getJourneyView().stages[engine.getJourneyView().active].kind === "funnel");
    const f = engine.getJourneyView().field!;
    const inWall = engine.getObstacles().filter((o) => o.kind === "circle" && (o.x - o.radius <= f.left || o.x + o.radius >= f.right));
    expect(inWall.length).toBeGreaterThan(0);
    const { rec } = journeyFrame(engine, true);
    const dots = rec.ctx.calls.filter((c) => c.name === "arc").map((c) => c.args as number[]);
    expect(inWall.some((o) => dots.some(([x, y]) => x !== o.x && y === o.y))).toBe(true); // (their rows are in view: the pegs beside them are drawn)
    for (const o of inWall) expect(dots.some(([x, y]) => x === o.x && y === o.y), `peg at ${Math.round(o.x)}, ${Math.round(o.y)}`).toBe(false);
  });

  it("stays today's picture outside the look: the map with its glyphs, the clock and the stages' own colours", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.journey);
    run(engine, 2);
    const { rec, head } = journeyFrame(engine, false);
    expect(head).toBeNull();
    expectOwnLook(rec.ctx, rec.drawn, "journey old");
    expect(said(rec.drawn)).toContain(STAGE_GLYPHS.home);
  });
});

describe("Mode Lab", () => {
  it("lets the Blueprint's look decide: the default palette in the ordered set's colours, a colour the author named kept", () => {
    for (const color of BLUEPRINT_HOUSE_SET) expect(CLIP_SET as readonly string[]).toContain(color);
    expect(blueprintHouseColor("#123456")).toBe("#123456");
    const own = catalogBlueprint("hatchery").look.palette;
    const mapped = blueprintHousePalette(own);
    expect(mapped).toHaveLength(own.length);
    expect(blueprintHousePalette(own)).toBe(mapped); // (one array a palette: a frame builds none)
    expect(blueprintHousePalette(["#0a0a0a"])).toEqual(["#0a0a0a"]);
    expect(blueprintHouseFloor("#102030")).toBe("#102030");
    expect([blueprintHouseNextRing([0, 0, 1, 1]), blueprintHouseNextRing([]), blueprintHouseNextRing([0])]).toEqual([2, -1, -1]);
  });

  it("draws every built-in game flat, its name on the quiet line and its first counter as the counter, in the three languages", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    for (const id of BLUEPRINT_CATALOG_IDS) {
      const engine = engineOf(`mode=blueprint&blp=${id}`);
      run(engine, 1.5);
      for (const locale of ["en", "pl", "es"] as const) {
        const labels = labLabels(locale);
        const { view, layer, rec, head } = labFrame(engine, true, labels);
        const at = `${locale} ${id}`;
        expect(drawnGlow(rec), at).toEqual([]);
        expect(layer.bannerTitle, at).toBe("");
        // the game's name on the quiet line, and its second count after it; two teams' counts are one score
        const [first, second] = view.hud;
        const words = labels.catalog[id].hud!;
        const score = id === "sleepers";
        expect(head!.sub, at).toBe(second && !score ? `${labels.catalog[id].name} · ${words[1]} ${second.value}` : labels.catalog[id].name);
        expect(head!.verdict, at).toBeNull();
        if (first) expect(head!.counter!.label, at).toBe(score ? `${words[0]} : ${words[1]}` : words[0]);
        if (score) expect(head!.counter!.value, at).toBe(`${first.value} : ${second.value}`);
      }
    }
  });

  it("hands a count over in its parts: its label as written, a minus sign, a digit in a label and a clock's unit", () => {
    const hudOf = (...hud: { show: string; label: string; value: string }[]) => ({ hud, bp: null });
    expect(blueprintHouseCounters(hudOf({ show: "a", label: "Team 1", value: "7" })).counter).toEqual({ value: "7", label: "Team 1" });
    expect(blueprintHouseCounters(hudOf({ show: "a", label: "points", value: "-3" })).counter).toEqual({ value: "-3", label: "points" });
    expect(blueprintHouseCounters(hudOf({ show: "a", label: "to go / 40", value: "12" })).counter).toEqual({ value: "12", label: "to go / 40" });
    expect(blueprintHouseCounters(hudOf({ show: "time", label: "time", value: "12 s" })).counter).toEqual({ value: "12", unit: "s", label: "time" });
    const two = blueprintHouseCounters(hudOf({ show: "a", label: "rings", value: "3" }, { show: "b", label: "speed", value: "1.5" }), undefined, "pl");
    expect(two).toEqual({ counter: { value: "3", label: "rings" }, reserve: "", second: "speed 1,5" });
    expect(blueprintHouseCounters(hudOf())).toEqual({ counter: null, reserve: "", second: "" });
  });

  it("leaves the hook its room beside every game's counter, in the three languages", () => {
    const g = headPlace(1080, 1920).geometry;
    for (const locale of ["en", "pl", "es"] as const) {
      for (const id of BLUEPRINT_CATALOG_IDS) {
        const counter: HeadCounter = { value: "000", unit: "", label: labLabels(locale).catalog[id].hud![0] };
        const hook = MESSAGES[locale].ClipHooks.blueprint;
        const lay = headLayout(fakeCanvas(1080, 1920).ctx as unknown as CanvasRenderingContext2D, { ...emptyHead(), hook, counter, reserve: counterReserve(counter) }, g);
        expect(lay.lines.join(" "), `${locale} ${id}`).toBe(hook);
        expect(lay.lines.length, `${locale} ${id}`).toBeLessThanOrEqual(2);
        expect(lay.size, `${locale} ${id}`).toBeGreaterThanOrEqual(HEAD.hookFloor);
      }
    }
  });

  it("ends on the game's own line as the verdict, the winner's colour before it and the time as the result", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf("mode=blueprint&blp=plinkoRace");
    run(engine, 60, () => engine.getBlueprintView().result.finished);
    const { view, layer, head } = labFrame(engine, true);
    const names = ["Red", "Blue", "Green", "Gold", "Purple", "Cyan"];
    const title = `${names[view.result.winner]} wins the race.`;
    expect(view.result.winner).toBeGreaterThanOrEqual(0);
    expect(head!.verdict).toMatchObject({ text: title, swatch: blueprintHousePalette(view.bp!.look.palette)[view.result.winner] });
    expect(layer.bannerTitle).toBe(title);
    expect(head!.counter).toEqual({ value: expect.any(String), unit: "s" });
    // a line that starts with a name has its capital, in Polish too; Spanish says the name inside the line
    expect(endTitle(view, labLabels("pl"))).toMatch(/^\p{Lu}\p{Ll}+ wygrywa wyścig\.$/u);
    expect(endTitle(view, labLabels("es"))).toMatch(/^El \p{Ll}+ gana la carrera\.$/u);
  });

  it("stays today's picture outside the look: the title and the counters in the corner", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(START.blueprint);
    run(engine, 1.5);
    const { rec, head } = labFrame(engine, false);
    expect(head).toBeNull();
    expectOwnLook(rec.ctx, rec.drawn, "lab old");
    expect(said(rec.drawn)).toContain("Glass Hatchery");
    expect(said(rec.drawn)).toMatch(/Tiles \d+/);
  });
});

/** What of a Mode Lab frame is not flat (the tiles' shaded sprites are the kept shell, tileField.ts's own). */
function drawnGlow(rec: ReturnType<typeof recorder>): Drawn[] {
  return rec.drawn.filter((d) => d.blur !== 0);
}
