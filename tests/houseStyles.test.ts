import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LAND_CLAIM_LABELS, LandClaimLayer } from "@/components/simulator/landClaimRenderer";
import { LCP_HOUSE, lcPyramidHouseTones } from "@/components/simulator/landClaimPyramidRenderer";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { houseSides } from "@/components/simulator/sideHouse";
import { SB_HOUSE_PRINT, stringBattleFarEnd } from "@/components/simulator/stringBattleHouseRenderer";
import { DEFAULT_STRING_BATTLE_LABELS, StringBattleLayer } from "@/components/simulator/stringBattleRenderer";
import { SC_HOUSE_HELD } from "@/components/simulator/stringCircleHouseRenderer";
import { DEFAULT_STRING_CIRCLE_LABELS, StringCircleLayer, verdictShares } from "@/components/simulator/stringCircleRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, clipLine, clipMix } from "@/lib/clipLook";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { beginHead, emptyHead, endHead, type HeadFrame } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import type { TeamEntry } from "@/lib/teams";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";

/*
 * --- plate-redesign --- The styles and layouts of a contest beside its start look, in the house look: String Battle's
 * neon and circle styles and Land Claim's pyramid. They are as whole as the web style and the wall layout
 * (tests/houseSides.test.ts): flat colours of the look and nothing else on the canvas, the sides the ordered set's, every
 * word in the head block, the winner a verdict with its square, and no change in any other look.
 */

const SIDE = 1080;
const STEP = 1000 / 60;
const HEX = /^#[0-9a-f]{6}$/;
const NAMES = ["Red", "Blue", "Amber", "Green", "White", "Violet", "Rose", "Teal"];
const ROSTER: TeamEntry[] = [{ name: "Ada", color: "#00ff00", emoji: "🇵🇱" }, { name: "Bo", color: "#ff00ff", emoji: "" }];

interface Drawn {
  name: string;
  args: unknown[];
  stroke: string;
  fill: string;
  alpha: number;
  width: number;
}

/** A fake canvas that notes every call that paints, with the state it was made in. */
function recorder(): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[]; worst: { blur: number; blend: Set<string> } } {
  const ctx = fakeCanvas(SIDE, SIDE).ctx;
  const drawn: Drawn[] = [];
  const worst = { blur: 0, blend: new Set<string>() };
  for (const name of ["stroke", "fill", "fillText", "strokeText", "fillRect", "strokeRect", "drawImage"]) {
    const logged = ctx[name] as (...args: unknown[]) => unknown;
    ctx[name] = (...args: unknown[]) => {
      worst.blur = Math.max(worst.blur, Number(ctx.shadowBlur) || 0);
      worst.blend.add(String(ctx.globalCompositeOperation));
      drawn.push({ name, args, stroke: String(ctx.strokeStyle), fill: String(ctx.fillStyle), alpha: Number(ctx.globalAlpha), width: Number(ctx.lineWidth) });
      return logged(...args);
    };
  }
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn, worst };
}

/** Flat: no glow, no gradient, no see-through colour, nothing added up to white. */
function expectFlat(rec: ReturnType<typeof recorder>, label: string) {
  expect(rec.drawn.length, label).toBeGreaterThan(0);
  expect(rec.worst.blur, label).toBe(0);
  expect([...rec.worst.blend].filter((mode) => mode !== "source-over"), label).toEqual([]);
  expect(rec.ctx.calls.filter((c) => /Gradient/.test(c.name)).length, label).toBe(0);
  for (const d of rec.drawn) {
    if (d.name === "stroke" || d.name === "strokeRect") expect(d.stroke, label).toMatch(HEX);
    if (d.name === "fill" || d.name === "fillRect") expect(d.fill, label).toMatch(HEX);
  }
}

const words = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText").map((d) => String(d.args[0]));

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

/** One frame of the engine's own layer, in the look or out of it: what it drew and what the head block was handed. */
function frameOf(engine: PhysicsEngine, look = true, roster: readonly TeamEntry[] = []) {
  const nowMs = engine.getElapsedMs();
  const rec = recorder();
  if (look) beginHouse(SIDE, CLIP.bone, CLIP.ground, nowMs);
  houseSides(null);
  const head: HeadFrame = beginHead(emptyHead());
  const frame = { inset: 0, dtMs: STEP, teamBanner: false };
  let name: (slot: number) => string = () => "";
  if (engine.isLandClaimMode()) {
    const view = engine.getLandClaimView();
    const layer = new LandClaimLayer();
    const o = { dpr: 1, roster, showNames: false, showTrails: true, wallThickness: 4, labels: DEFAULT_LAND_CLAIM_LABELS, nowMs };
    layer.drawStage(rec.g, view, o);
    layer.drawBodies(rec.g, view, engine.getBalls(), o);
    layer.drawOverlay(rec.g, view, engine.getBalls().length, o, { inset: 0, dtMs: STEP });
    name = (slot) => layer.nameOf(slot);
  } else {
    const view = engine.getStringBattleView();
    if (view.circle) {
      const layer = new StringCircleLayer();
      const o = { dpr: 1, roster, showNames: false, wallThickness: 4, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs, width: SIDE, height: SIDE };
      layer.drawStage(rec.g, view, engine.getBalls(), o);
      layer.drawBodies(rec.g, view, o);
      layer.drawOverlay(rec.g, view, o, frame);
      name = (slot) => layer.nameOf(slot);
    } else {
      const layer = new StringBattleLayer();
      const o = { dpr: 1, roster, showNames: false, wallThickness: 4, labels: DEFAULT_STRING_BATTLE_LABELS, nowMs, simDtMs: STEP, contacts: null, width: SIDE, height: SIDE };
      layer.drawStage(rec.g, view, engine.getBalls(), o);
      layer.drawBodies(rec.g, view, o);
      layer.drawOverlay(rec.g, view, o, frame);
      name = (slot) => layer.nameOf(slot);
    }
  }
  endHead();
  endHouse();
  return { rec, head, name };
}

/** The four pictures: the link, and the counter's label while it plays. */
const STYLES = [
  ["neon", "mode=stringBattle&sbst=neon&sbv=1&sbd=20", "most threads"],
  ["neon, counted lives", "mode=stringBattle&sbst=neon&sblf=lives&sbd=20", "left"],
  ["circle", "mode=stringBattle&sbst=circle&sbv=1&sbd=20", "of the rim"],
  ["hexagon, counted lives", "mode=stringBattle&sbst=circle&sba=hexagon&sblf=lives&sbn=6&sbd=20", "of the rim"],
  ["pyramid", "mode=landClaim&lcl=pyramid&lct=2&lcb=3&lcd=20&lcrb=0", "leads"],
] as const;

afterEach(() => {
  endHead();
  endHouse();
  houseSides(null);
  vi.unstubAllGlobals();
});

describe("the other styles and layouts of a contest in the house look", () => {
  it("are flat at the start, in play and at the end, in the look's colours, with every word in the head block", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const [label, query, counted] of STYLES) {
      const engine = engineOf(query);
      const over = () => (engine.isLandClaimMode() ? engine.getLandClaimView().finished : engine.getStringBattleView().finished);
      const start = frameOf(engine);
      expectFlat(start.rec, `${label}, the first frame`);
      run(engine, 1);
      const early = frameOf(engine);
      expectFlat(early.rec, `${label}, after a second`);
      // the sides wear the ordered set, the first of it vermilion against cobalt
      const painted = new Set(early.rec.drawn.flatMap((d) => [d.fill, d.stroke]));
      expect([painted.has(CLIP.vermilion), painted.has(CLIP.cobalt)], label).toEqual([true, true]);
      run(engine, 4, over);
      const play = frameOf(engine);
      expectFlat(play.rec, `${label}, in play`);
      expect(play.head.counter, label).toMatchObject({ label: counted });
      expect(play.head.verdict, label).toBeNull();
      run(engine, 60, over);
      run(engine, 1);
      const end = frameOf(engine);
      expectFlat(end.rec, `${label}, the end`);
      const winner = engine.isLandClaimMode() ? engine.getLandClaimView().verdict.winner : engine.getStringBattleView().winner;
      expect(winner, label).toBeGreaterThanOrEqual(0);
      expect(end.head.verdict, label).toMatchObject({ text: `${NAMES[winner]} wins.`, swatch: CLIP_SET[winner] });
      expect(end.head.counter?.value, label).toMatch(/^\d+$/);
      // (numerals on the balls and the pyramid's ruled band are the only words on the picture)
      for (const word of [...words(play.rec.drawn), ...words(end.rec.drawn)]) expect(NAMES.includes(word) || /^\d*%?$/.test(word), `${label}: ${word}`).toBe(true);
    }
  }, 120_000);

  it("say the share the rim's winner won on, and hold it through the end", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(STYLES[2][1]);
    run(engine, 60, () => engine.getStringBattleView().finished);
    run(engine, 1);
    const view = engine.getStringBattleView();
    const first = frameOf(engine).head;
    const pct = Math.round(100 * (verdictShares(view)[view.winner] ?? 0));
    expect(first.counter).toMatchObject(pct > 0 ? { value: String(pct), unit: "%", label: "of the rim" } : { label: "knocked out" });
    run(engine, 2);
    expect(frameOf(engine).head.counter).toEqual(first.counter);
    for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) expect(messages.StringCircle.canvasRim, locale).toBe(`[pct]% ${messages.Simulator.canvasHouseScRim}`);
  }, 60_000);

  it("draw the circle's wall as the score: a stretch in a side's colour, heavier than the wall, for every run of the rim it holds", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf(STYLES[2][1]);
    run(engine, 5);
    const owner = Array.from(engine.getStringBattleView().circle!.coverage.owner);
    const runs = owner.filter((team, i) => team >= 0 && team !== owner[(i + owner.length - 1) % owner.length]).length;
    const { rec } = frameOf(engine);
    const held = rec.drawn.filter((d) => d.name === "stroke" && Math.abs(d.width - SC_HOUSE_HELD * clipLine(SIDE)) < 1e-6);
    expect(held.length).toBe(runs);
    for (const d of held) expect(CLIP_SET).toContain(d.stroke);
  });

  it("print the neon style's lines in the balls' own pigments, never brighter: its layer is laid over, not added up", () => {
    // a thread runs on through its ball to the far side of the ring
    const out = { x: 0, y: 0 };
    expect(stringBattleFarEnd({ cx: 0, cy: 0 }, -100, 0, -20, 0, out)).toBe(true);
    expect([out.x, out.y].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([100, 0]);
    expect(stringBattleFarEnd({ cx: 0, cy: 0 }, 0, 100, 60, 20, out)).toBe(true);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(100, 6);
    expect(stringBattleFarEnd({ cx: 0, cy: 0 }, 5, 5, 5, 5, out)).toBe(false);
    expect(SB_HOUSE_PRINT.lay).toBeLessThan(1);
    expect(clipMix(CLIP.amber, CLIP.ground, SB_HOUSE_PRINT.ground)).toMatch(HEX);
  });

  it("draw the pyramid in three flat tones a step, whole at the summit and nearer the ground below", () => {
    const look = { color: CLIP.bone, ground: CLIP.ground };
    const light = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    const steps = [0, 1, 2, 3, 4].map((s) => lcPyramidHouseTones(s, 5, look));
    expect(steps[4].top).toBe(CLIP.bone);
    for (let s = 1; s < 5; s++) expect(light(steps[s].top)).toBeGreaterThan(light(steps[s - 1].top));
    for (const t of steps) expect([light(t.top) > light(t.left), light(t.left) > light(t.right), light(t.right) > light(CLIP.ground)]).toEqual([true, true, true]);
    expect(lcPyramidHouseTones(0, 1, look).top).toBe(CLIP.bone);
    expect(LCP_HOUSE.base).toBeLessThan(0.5);
  });

  it("count the blocks still standing for a pyramid of one colour, which has no rival and no verdict", () => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf("mode=landClaim&lcl=pyramid&lct=1&lcb=3");
    run(engine, 3);
    const { rec, head } = frameOf(engine);
    expectFlat(rec, "a pyramid of one");
    expect(head.counter).toMatchObject({ value: String(engine.getLandClaimView().pyramid!.shown), label: "blocks left" });
    expect(head.verdict).toBeNull();
    expect(words(rec.drawn)).toEqual([]);
    expect(rec.drawn.some((d) => d.fill === CLIP.vermilion)).toBe(true);
    // every block down: the verdict, with the time it took; a pyramid that builds up again says none
    const small = engineOf("mode=landClaim&lcl=pyramid&lct=1&lcb=12&lcg=5&lcs=2&lcbk=40&lce=2&lcrb=0&lcd=60");
    run(small, 60, () => small.getLandClaimView().finished);
    run(small, 1);
    const view = small.getLandClaimView();
    expect([view.finished, view.remaining]).toEqual([true, 0]);
    const end = frameOf(small).head;
    expect(end.verdict).toMatchObject({ text: en.Simulator.canvasHouseLcDown, swatch: undefined });
    expect(end.counter).toMatchObject({ value: view.pyramid!.firstClearSec.toFixed(1), unit: "s" });
  });

  it("keep a visitor's roster, its names and its colours, and a title somebody typed as the hook", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const [label, query] of STYLES) {
      const engine = engineOf(query);
      run(engine, 2);
      const { rec, name } = frameOf(engine, true, ROSTER);
      expect([name(0), name(1)], label).toEqual(["Ada", "Bo"]);
      expect(rec.drawn.some((d) => d.fill === "#00ff00") && rec.drawn.some((d) => d.fill === "#ff00ff"), label).toBe(true);
    }
    const titled = engineOf("mode=stringBattle&sbst=circle&sbti=Four%20flags%2C%20one%20rim");
    run(titled, 1);
    expect(frameOf(titled).head.hook).toBe("Four flags, one rim");
    const plain = engineOf("mode=stringBattle&sbst=circle");
    run(plain, 1);
    expect(frameOf(plain).head.hook).toBe("");
  });

  it("leave every other look as it was: its glow, its flags and its words on the picture, nothing for the head block", () => {
    vi.stubGlobal("document", fakeDocument());
    for (const [label, query] of STYLES) {
      const engine = engineOf(query);
      run(engine, 4);
      const { rec, head, name } = frameOf(engine, false);
      const soft = rec.worst.blur > 0 || rec.worst.blend.size > 1 || rec.drawn.some((d) => d.name === "drawImage" || (d.name === "fill" && !HEX.test(d.fill)));
      expect(soft, label).toBe(true);
      expect([head.counter, head.verdict, head.hook], label).toEqual([null, null, ""]);
      if (engine.isStringBattleMode()) expect(name(0), label).not.toBe("Red");
    }
  });
});
