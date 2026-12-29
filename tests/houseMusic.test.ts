import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { BD_HOUSE_END_SEC, BD_HOUSE_END_ZOOM, BD_HOUSE_KIND_COLOR, BD_HOUSE_MARKS_AHEAD, BD_HOUSE_START, BD_HOUSE_ZOOM, BeatDropLayer, DEFAULT_BEAT_DROP_LABELS, beatDropHouseColor, beatDropHouseZoom, type BeatDropRenderOptions } from "@/components/simulator/beatDropRenderer";
import { BM_HOUSE_PLAYED, BM_HOUSE_STRUCK_SEC, BM_STAGE_LOOK, BeatMachineLayer, BM_HOUSE_ZOOM, DEFAULT_BEAT_MACHINE_LABELS, beatMachineHouseZoom, beatMachineShares } from "@/components/simulator/beatMachineRenderer";
import { DROP_HOUSE_NOTE_MS, DropHouseNotes, drawDropHouse, drawDropHouseFinale, drawDropLit, dropHouseBallColor, dropPitchShare } from "@/components/simulator/dropRenderer";
import { DEFAULT_HOUSE_WORDS, HOUSE_NOTE_HOLD, houseCount, houseNoteColor, housePlayed, houseSettle, houseShare } from "@/components/simulator/houseEvents";
import { VORTEX_HOUSE_RUN, vortexHouseLit } from "@/components/simulator/funnelRenderer";
import { HOUSE_START, houseStartWeight } from "@/components/simulator/houseFeed";
import { HOUSE_MARGIN, houseFieldView } from "@/components/simulator/houseView";
import { beginHouse, endHouse, houseFrame } from "@/components/simulator/ringHouseRenderer";
import { DEFAULT_SONG_RING_LABELS, SongRingLayer, songHouseColor } from "@/components/simulator/songRingRenderer";
import { DEFAULT_VORTEX_LABELS, VortexLayer, vortexHouseColor, vortexRingShare } from "@/components/simulator/vortexRenderer";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP, CLIP_SET, HOUSE_MODES, clipHair, clipMix, clipLine, houseLookDraws } from "@/lib/clipLook";
import { BEAT_DROP_KINDS, PAD_GEOMETRY, X_SAFE } from "@/lib/simulation/beatDropPlan";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { verdictWords } from "@/lib/recording/clipText";
import { counterOfText } from "@/lib/recording/headBlock";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas, type FakeContext } from "./fakeCanvas";
import { HOOK_LINE_MAX, HOOK_SIZE_MIN, hookFit } from "./houseHookFit";

/*
 * --- plate-redesign --- The five music modes in the house look: Ball Drop, Beat Drop, Beat Machines, Song Ring and Sound
 * Vortex. The note is the event: a struck peg, pad, key, arc or ring lights at full strength and settles, on one flat
 * ground with no glow, no gradient and no words of the mode's own (the count and the ending are the head block's). In
 * every other look each renderer draws what it drew.
 */

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const canvasSource = read("src/components/simulator/Canvas.tsx");
const MUSIC_MODES = ["drop", "beatDrop", "beatMachine", "songRing", "vortex"] as const;
const RENDERERS = ["houseEvents.ts", "dropRenderer.ts", "beatDropRenderer.ts", "beatMachineRenderer.ts", "songRingRenderer.ts", "vortexRenderer.ts", "funnelRenderer.ts"];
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

/** A fake canvas whose drawing calls remember the state they were made with. */
function recorder(): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(SIDE, SIDE).ctx;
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
const gradients = (ctx: FakeContext) => ctx.calls.filter((c) => /Gradient/.test(c.name)).length;
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fill" || d.name === "fillRect").map((d) => d.fill);
const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.name === "stroke").map((d) => d.stroke);
const words = (drawn: Drawn[]) => drawn.filter((d) => d.name === "fillText" || d.name === "strokeText").map((d) => String(d.args[0]));

/** A house frame is flat: nothing glows, no gradient is made, every colour is one flat #rrggbb, and the context is left as it was found. */
function expectFlat(ctx: FakeContext, drawn: Drawn[], label: string) {
  expect(drawn.length, label).toBeGreaterThan(0);
  expect(drawn.filter((d) => d.blur !== 0), label).toEqual([]);
  expect(gradients(ctx), label).toBe(0);
  for (const color of [...fills(drawn), ...strokes(drawn)]) expect(String(color), label).toMatch(HEX);
  expect(ctx.globalCompositeOperation, label).toBe("source-over");
  expect(balanced(ctx), label).toBe(true);
}

/** The engine of a link at its start settings, on a square page. */
function engineOf(query: string, seed = 1): PhysicsEngine {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, { width: SIDE, height: SIDE }), s.mode, modeSettingsOfSettings(s), seed);
}

function run(engine: PhysicsEngine, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
    each?.();
  }
}

afterEach(() => endHouse());

describe("the house look's list", () => {
  it("holds the five music modes, drawn in the look when the theme asks for it", () => {
    for (const mode of MUSIC_MODES) {
      expect(HOUSE_MODES, mode).toContain(mode);
      expect(houseLookDraws(mode), mode).toBe(true);
    }
  });
});

describe("Ball Drop in the house look", () => {
  const board = () => {
    const engine = engineOf("mode=drop");
    const notes = new DropHouseNotes();
    const spread = engine.getDropSettings().sizeVariation;
    const note = () => notes.note(engine.getDropView(), engine.getObstacles(), engine.getBalls(), spread);
    return { engine, notes, spread, note };
  };

  it("colours a ball by its note: the biggest, lowest ball vermilion, the smallest, highest bone", () => {
    expect(dropPitchShare(1, 0)).toBe(0.5);
    const spread = 0.6;
    const big = dropPitchShare(1 + spread * 0.75, spread);
    const small = dropPitchShare(1 - spread * 0.75, spread);
    expect(big).toBe(0);
    expect(small).toBe(1);
    expect(dropPitchShare(1, spread)).toBeGreaterThan(0);
    expect(dropPitchShare(1, spread)).toBeLessThan(1);
    expect(dropPitchShare(0.8, spread)).toBeGreaterThan(dropPitchShare(1.2, spread));
    expect(dropHouseBallColor({ radiusScale: 1 + spread * 0.75 }, spread)).toBe(CLIP.vermilion);
    expect(dropHouseBallColor({ radiusScale: 1 - spread * 0.75 }, spread)).toBe(CLIP.bone);
    expect(dropHouseBallColor({ radiusScale: 99 }, spread)).toBe(CLIP.vermilion);
  });

  it("draws bone walls and pegs, and a struck peg in the colour of the ball that struck it, swollen, settling back to bone", () => {
    const { engine, notes, spread, note } = board();
    const h = beginHouse(SIDE);
    // run until a peg was struck within the note's full-strength hold
    let struckPeg = -1;
    for (let i = 0; i < 60 * 12 && struckPeg < 0; i++) {
      run(engine, 1 / 60, note);
      const view = engine.getDropView();
      const obstacles = engine.getObstacles();
      for (let o = view.wallCount; o < obstacles.length; o++) {
        if (obstacles[o].kind === "circle" && view.litMs[o] >= 0 && view.timeMs - view.litMs[o] < 0.3 * HOUSE_NOTE_HOLD * DROP_HOUSE_NOTE_MS) struckPeg = o;
      }
    }
    expect(struckPeg).toBeGreaterThanOrEqual(0);
    const view = engine.getDropView();
    const obstacles = engine.getObstacles();
    const { ctx, g, drawn } = recorder();
    drawDropHouse(g, view, obstacles, notes, h);
    expectFlat(ctx, drawn, "the board");
    expect(words(drawn)).toEqual([]);
    // the walls: one bone stroke at the look's line
    expect(drawn[0]).toMatchObject({ name: "stroke", stroke: CLIP.bone, width: clipLine(SIDE) });
    // the struck peg: its note's own colour, larger than it rests
    const peg = obstacles[struckPeg] as { x: number; y: number; radius: number };
    const arcs = ctx.calls.filter((c) => c.name === "arc").map((c) => c.args as number[]);
    // (two arcs at the peg: the one 3 px ring its hit throws, then the peg itself)
    const atPeg = arcs.filter((a) => a[0] === peg.x && a[1] === peg.y);
    expect(atPeg.length).toBe(2);
    expect(atPeg[1][2]).toBeGreaterThan(2 * Math.max(peg.radius, 0.55 * h.line));
    expect(drawn.some((d) => d.name === "stroke" && d.width === h.hair && d.stroke === houseNoteColor(notes.shareOf(struckPeg)))).toBe(true);
    const note1 = houseNoteColor(notes.shareOf(struckPeg));
    expect(fills(drawn)).toContain(note1);
    expect(note1).toBe(houseNoteColor(dropPitchShare(engine.getBalls().reduce((best, ball) => (Math.hypot(ball.x - peg.x, ball.y - peg.y) < Math.hypot(best.x - peg.x, best.y - peg.y) ? ball : best)).radiusScale ?? 1, spread)));
    // a peg nothing struck is bone at its own size; and long after, the struck one is bone again
    const quiet = obstacles.findIndex((o, i) => i >= view.wallCount && o.kind === "circle" && view.litMs[i] < 0);
    expect(quiet).toBeGreaterThanOrEqual(0);
    const quietPeg = obstacles[quiet] as { x: number; y: number; radius: number };
    expect(arcs.filter((a) => a[0] === quietPeg.x && a[1] === quietPeg.y).map((a) => a[2])).toEqual([Math.max(quietPeg.radius, 0.55 * h.line)]);
    const later = recorder();
    drawDropHouse(later.g, { ...view, timeMs: view.litMs[struckPeg] + DROP_HOUSE_NOTE_MS + 4000, litMs: view.litMs.map((ms, i) => (i === struckPeg ? ms : -1)) }, obstacles, notes, h);
    expect(new Set(fills(later.drawn))).toEqual(new Set([CLIP.bone]));
  });

  it("leaves what was played lit after the closing chord: the last frame is the board with its notes on it", () => {
    const { engine, notes, note } = board();
    const h = beginHouse(SIDE);
    run(engine, 30, note);
    const view = engine.getDropView();
    expect(view.chordMs).toBeGreaterThanOrEqual(0);
    const obstacles = engine.getObstacles();
    const colors = (chordMs: number) => {
      const r = recorder();
      drawDropHouse(r.g, { ...view, timeMs: Math.max(view.chordMs, ...view.litMs) + DROP_HOUSE_NOTE_MS + 4000, chordMs }, obstacles, notes, h);
      expectFlat(r.ctx, r.drawn, "the last frame");
      return fills(r.drawn);
    };
    const pegs = obstacles.map((o, i) => ({ o, i })).filter(({ o, i }) => i >= view.wallCount && o.kind === "circle");
    const hit = pegs.filter(({ i }) => view.litMs[i] >= 0);
    expect(hit.length).toBeGreaterThan(5);
    expect(colors(view.chordMs).slice(0, pegs.length).sort()).toEqual(pegs.map(({ i }) => (view.litMs[i] >= 0 ? houseNoteColor(notes.shareOf(i)) : CLIP.bone)).sort());
    // with no chord yet a struck peg settles back to bone, as before
    expect(new Set(colors(-1))).toEqual(new Set([CLIP.bone]));
  });

  it("starts its notes over when the run does, and draws its finale flat: one 3 px ring a ball that clicks into place", () => {
    const { engine, notes, spread, note } = board();
    const h = beginHouse(SIDE);
    run(engine, 30, note);
    const view = engine.getDropView();
    expect(view.lockMs.size).toBeGreaterThan(0);
    const [id, at] = [...view.lockMs.entries()].at(-1)!;
    const { ctx, g, drawn } = recorder();
    drawDropHouseFinale(g, { ...view, timeMs: at + 100, settledMs: -1, chordMs: -1, cycleFromMs: -1 }, engine.getBalls().filter((ball) => ball.id === id), spread, h);
    expectFlat(ctx, drawn, "the finale");
    expect(drawn.map((d) => [d.name, d.width])).toEqual([["stroke", clipHair(SIDE)]]);
    expect(notes.shareOf(-1)).toBe(0.5);
    // a fresh run on the same latch: every peg is unknown again
    const again = engineOf("mode=drop");
    notes.note(again.getDropView(), again.getObstacles(), again.getBalls(), spread);
    for (let i = 0; i < again.getObstacles().length; i++) expect(notes.shareOf(i)).toBe(0.5);
  });

  it("keeps today's lit pegs in every other look", () => {
    const { engine, note } = board();
    run(engine, 6, note);
    const { ctx, g, drawn } = recorder();
    drawDropLit(g, engine.getDropView(), engine.getObstacles(), 4);
    expect(drawn.length).toBeGreaterThan(0);
    expect(ctx.calls.length).toBeGreaterThan(0);
    expect(houseFrame()).toBeNull();
    expect(canvasSource).toContain("const dropHouse = houseLook && engine.isDropMode() ? houseLook : null;");
    expect(canvasSource).toContain("else if (engine.isDropMode()) drawDropFinale(");
    // the finale's confetti belongs to the other looks (Pendulum Wave and Song Ring end the same way)
    expect(canvasSource).toContain("if (house && (engine.isPendulumMode() || engine.isSongRingMode() || engine.isDropMode())) break;");
  });
});

describe("Sound Vortex in the house look", () => {
  const opts = { wallAlpha: () => "rgba(255,255,255,0.5)", rainbow: true, wallThickness: 4, showWallGlow: true, ballRadius: 10 };

  it("puts the rings and the marbles on the ramp: vermilion at the rim, bone by the hole", () => {
    expect(vortexRingShare(0, 8)).toBe(0);
    expect(vortexRingShare(7, 8)).toBe(1);
    expect(vortexRingShare(0, 1)).toBe(0.5);
    const engine = engineOf("mode=vortex&vxrl=rings");
    const field = engine.getVortexView().field;
    expect(vortexHouseColor(field, field.entry)).toBe(CLIP.vermilion);
    expect(vortexHouseColor(field, field.hole)).toBe(CLIP.bone);
    expect(vortexHouseColor(field, Math.sqrt(field.entry * field.hole))).toBe(CLIP.amber);
    expect(new VortexLayer().houseBallColor(engine.getVortexView(), field.cx + field.entry, field.cy)).toBe(CLIP.vermilion);
  });

  for (const [name, query] of [["the perspective", "mode=vortex&vxrl=rings"], ["the view from above", "mode=vortex&vxrl=rings&vxv=top"]] as const) {
    it(`draws ${name} flat, with no words of its own, a bone rim at the look's line, and today's picture in every other look`, () => {
      const engine = engineOf(query);
      run(engine, 9);
      const view = engine.getVortexView();
      const layer = new VortexLayer();
      const old = recorder();
      layer.drawWorld(old.g, view, opts);
      if (layer.drawsBodies(view)) layer.drawBodies(old.g, view, opts);
      layer.drawEffects(old.g, view, opts);
      layer.drawOverlay(old.g, view, DEFAULT_VORTEX_LABELS);
      const oldColors = [...fills(old.drawn), ...strokes(old.drawn)].map(String);
      expect(gradients(old.ctx) + oldColors.filter((c) => !HEX.test(c)).length).toBeGreaterThan(0);
      expect(words(old.drawn).length).toBeGreaterThan(0);
      for (const d of old.drawn.filter((d) => d.name === "fillText")) expect(d.font).toContain("Archivo");

      const h = beginHouse(SIDE);
      const { ctx, g, drawn } = recorder();
      layer.drawWorld(g, view, opts);
      if (layer.drawsBodies(view)) layer.drawBodies(g, view, opts);
      layer.drawEffects(g, view, opts);
      layer.drawOverlay(g, view, DEFAULT_VORTEX_LABELS);
      expectFlat(ctx, drawn, name);
      expect(words(drawn)).toEqual([]);
      expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.line)).toBe(true);
      for (const d of drawn.filter((d) => d.name === "stroke")) expect([h.line, h.hair].some((w) => d.width >= w - 1e-9), `${name} ${d.width}`).toBe(true);
    });
  }

  it("lights every sound ring for good as the last marble's ring runs out over it, from the hole to the rim", () => {
    const field = { rim: 500, hole: 100 };
    const reach = field.hole + VORTEX_HOUSE_RUN * (field.rim - field.hole);
    expect(vortexHouseLit(field, 120, -1, 9000)).toBe(false);
    expect(vortexHouseLit(field, 120, 1000, 900)).toBe(false);
    expect(vortexHouseLit(field, reach - 1, 1000, 1010)).toBe(false);
    for (const r of [101, 250, reach, field.rim]) expect(vortexHouseLit(field, r, 1000, 9000)).toBe(true);
    // inner rings first, and a lit one stays lit
    let was = 0;
    for (let ms = 1000; ms < 2400; ms += 20) {
      const lit = [120, 200, 300, 400].map((r) => vortexHouseLit(field, r, 1000, ms));
      expect(lit).toEqual([...lit].sort((a, b) => Number(b) - Number(a)));
      const n = lit.filter(Boolean).length;
      expect(n).toBeGreaterThanOrEqual(was);
      was = n;
    }
    expect(was).toBe(4);
    for (const query of ["mode=vortex&vxrl=rings", "mode=vortex&vxrl=rings&vxv=perspective"]) {
      const engine = engineOf(query);
      const view = () => engine.getVortexView();
      for (let i = 0; i < 60 * 60 && view().funnel.doneMs < 0; i++) run(engine, 1 / 60);
      const h = beginHouse(SIDE);
      const at = (ms: number) => {
        const r = recorder();
        new VortexLayer().drawWorld(r.g, { ...view(), timeMs: ms }, opts);
        expectFlat(r.ctx, r.drawn, query);
        const notes = new Set(Array.from({ length: view().field.ringCount }, (_, i) => houseNoteColor(vortexRingShare(i, view().field.ringCount))));
        return r.drawn.filter((d) => d.name === "stroke" && d.width === h.line && notes.has(String(d.stroke))).length;
      };
      expect(at(view().funnel.doneMs + 20000), query).toBeGreaterThanOrEqual(view().field.ringCount);
      endHouse();
    }
  });

  it("stands its rim under the words' sides, from above only: the bowl in perspective keeps its place", () => {
    const line = clipLine(SIDE);
    const engine = engineOf("mode=vortex");
    const f = engine.getVortexView().field;
    const view = houseFieldView(engine, SIDE, SIDE, line)!;
    expect(view.k).toBeLessThan(1);
    expect(view.k * f.rim + line).toBeCloseTo(SIDE / 2 - (HOUSE_MARGIN * SIDE) / 1080, 6);
    expect([view.k * f.cx + view.x, view.k * f.cy + view.y]).toEqual([expect.closeTo(f.cx, 6), expect.closeTo(f.cy, 6)]);
    expect(houseFieldView(engineOf("mode=vortex&vxrl=rings&vxv=perspective"), SIDE, SIDE, line)).toBeNull();
  });

  it("fills the hole by the share of the marbles in, so the last frame is no empty funnel", () => {
    expect(houseShare(0, 12)).toBe(0);
    expect(houseShare(3, 12)).toBe(0.25);
    expect(houseShare(12, 12)).toBe(1);
    expect(houseShare(40, 12)).toBe(1);
    expect(houseShare(3, 0)).toBe(0);
    // (the start look from above, the same in perspective, and the stagger release)
    for (const query of ["mode=vortex&vxrl=rings", "mode=vortex&vxrl=rings&vxv=perspective", "mode=vortex"]) {
      const engine = engineOf(query);
      beginHouse(SIDE);
      const layer = new VortexLayer();
      // the bone fills of the frame under the marbles: none before a marble is in, one (the hole, whole) once all are
      const bone = () => {
        const r = recorder();
        layer.drawWorld(r.g, engine.getVortexView(), opts);
        expectFlat(r.ctx, r.drawn, query);
        return r.drawn.filter((d) => d.name === "fill" && d.fill === houseNoteColor(1)).length;
      };
      expect(engine.getVortexView().swallowed, query).toBe(0);
      expect(bone(), query).toBe(0);
      const all = () => engine.getVortexView().swallowed >= engine.getVortexView().slotCount;
      for (let i = 0; i < 60 * 60 && !all(); i++) run(engine, 1 / 60);
      expect(all(), query).toBe(true);
      expect(bone(), query).toBe(1);
      endHouse();
      // every other look draws its hole as it did
      const own = recorder();
      layer.drawWorld(own.g, engine.getVortexView(), opts);
      expect(own.drawn.filter((d) => d.name === "fill" && d.fill === houseNoteColor(1)).length, query).toBe(0);
    }
  });

  it("says its words in sentence case, the count split for the head block", () => {
    expect([DEFAULT_VORTEX_LABELS.title, DEFAULT_VORTEX_LABELS.done, DEFAULT_VORTEX_LABELS.pews(4)]).toEqual(["Sound vortex", "All in.", "In: 4"]);
    expect(counterOfText(DEFAULT_VORTEX_LABELS.swallowed(3, 12))).toMatchObject({ value: "3" });
    // the count in parts, under a label of its own (never the tail of the counted line)
    expect(canvasSource).toContain("handCounter(vortexView.settings.loop ? VX.pews(vortexView.swallowed) : { value: String(vortexView.swallowed), unit: `/ ${vortexView.slotCount}`, label: HW.swallowed });");
    expect(canvasSource.split("resultInParts(vortexView.swallowed, HW.swallowed);").length).toBe(3); // both endings: the result is the counter as it ended
  });
});

describe("Song Ring in the house look", () => {
  const opts = { wallAlpha: () => "rgba(255,255,255,0.5)", wallThickness: 4, showWallGlow: true };

  it("puts the arcs on the ramp by pitch", () => {
    expect([songHouseColor(0), songHouseColor(0.5), songHouseColor(1)]).toEqual([CLIP.vermilion, CLIP.amber, CLIP.bone]);
  });

  it("draws no disc bloom: lit arcs flat in their note's colour, the others an outline that waits, and no count in the hub", () => {
    const engine = engineOf("mode=songRing", 3);
    run(engine, 7);
    const view = engine.getSongRingView();
    expect(view.lit).toBeGreaterThan(0);
    expect(view.lit).toBeLessThan(view.total);
    const layer = new SongRingLayer();
    const old = recorder();
    layer.drawWorld(old.g, view, opts);
    layer.drawEffects(old.g, view);
    layer.drawOverlay(old.g, view, DEFAULT_SONG_RING_LABELS);
    expect(gradients(old.ctx)).toBeGreaterThan(0);
    expect(words(old.drawn)).toEqual([`${view.lit}/${view.total}`, "Name the tune"]);
    for (const d of old.drawn.filter((d) => d.name === "fillText")) expect(d.font).toContain("Archivo");
    expect(layer.hudBox.w).toBeGreaterThan(0);

    const h = beginHouse(SIDE);
    const { ctx, g, drawn } = recorder();
    layer.drawWorld(g, view, opts);
    layer.drawEffects(g, view);
    layer.drawOverlay(g, view, DEFAULT_SONG_RING_LABELS);
    expectFlat(ctx, drawn, "the ring");
    expect(words(drawn)).toEqual([]);
    expect(layer.hudBox.w).toBe(0);
    const lit = new Set<string>();
    for (let i = 0; i < view.total; i++) if (view.litMs[i] >= 0) lit.add(songHouseColor(view.tiles.level[i]));
    for (const color of lit) expect(fills(drawn), color).toContain(color);
    // an arc that waits is an outline in the waiting tone, never a fill
    expect(strokes(drawn)).toContain(h.waiting);
    expect(fills(drawn)).not.toContain(h.waiting);
    // the wall: bone at the look's line
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.line)).toBe(true);
  });

  it("hands the count to the head block and names the tune as the verdict, written as a title is", () => {
    expect(canvasSource).toContain("} else if (songRingView && house) handCounter({ value: String(songRingView.lit), unit: `/ ${songRingView.total}`, label: HW.notes });");
    expect(canvasSource).toContain("houseResult = { value: String(songRingView.lit), unit: `/ ${songRingView.total}`, label: HW.notes };");
    expect(counterOfText(DEFAULT_SONG_RING_LABELS.count(3, 7))).toMatchObject({ value: "3" });
    for (const id of ["twinkle", "ode", "elise", "jacques", "mountain"] as const) {
      const name = DEFAULT_SONG_RING_LABELS.song(id);
      expect(name, id).not.toBe(name.toUpperCase());
      // the head block's verdict keeps a written name as it is, with its full stop
      expect(verdictWords(name), id).toBe(`${name}.`);
    }
    expect(DEFAULT_SONG_RING_LABELS.timeoutTitle).toBe("Time's up.");
    expect(DEFAULT_SONG_RING_LABELS.caption).toBe("Name the tune");
  });
});

describe("Beat Drop in the house look", () => {
  const opts: BeatDropRenderOptions = { wallThickness: 4, showWallGlow: true, showTrail: true, trailThickness: 1, colorTrail: false, teamColors: [], ballColor: CLIP.vermilion };

  it("takes its pads from the ordered set by kind, and leaves the set's first colour to the ball", () => {
    const colors = Object.keys(BD_HOUSE_KIND_COLOR).map((kind) => beatDropHouseColor(kind as keyof typeof BD_HOUSE_KIND_COLOR));
    expect(new Set(colors).size).toBe(colors.length);
    for (const color of colors) expect(CLIP_SET as readonly string[]).toContain(color);
    expect(colors).not.toContain(CLIP.vermilion);
    expect(CLIP_SET[0]).toBe(CLIP.vermilion);
  });

  it("draws one flat ground with no starfield, no wash and no HUD of its own, and today's picture in every other look", () => {
    const engine = engineOf("mode=beatDrop");
    // (between two landings: the pad of the next one has flown in)
    run(engine, 8.47);
    const view = engine.getBeatDropView();
    expect(view.landed).toBeGreaterThan(2);
    expect(engine.getElapsedMs() / 1000).toBeGreaterThan(view.plan.arriveEnd[view.landed]);
    const frame = (layer: BeatDropLayer, r: ReturnType<typeof recorder>) => {
      layer.beginFrame(view, engine.getElapsedMs(), 0);
      layer.drawBackdrop(r.g, view, SIDE, SIDE);
      r.g.save();
      layer.applyCamera(r.g, view, null);
      layer.drawWorld(r.g, view, 10, opts);
      layer.drawEffects(r.g, view, 10, opts);
      r.g.restore();
      layer.drawOverlay(r.g, view, DEFAULT_BEAT_DROP_LABELS);
    };
    const old = recorder();
    frame(new BeatDropLayer(), old);
    expect(gradients(old.ctx)).toBeGreaterThan(0);
    expect(words(old.drawn).length).toBeGreaterThan(0);
    for (const d of old.drawn.filter((d) => d.name === "fillText")) expect(d.font).toContain("Archivo");

    const h = beginHouse(SIDE);
    const house = recorder();
    const houseLayer = new BeatDropLayer();
    frame(houseLayer, house);
    expectFlat(house.ctx, house.drawn, "the fall");
    // the landings to come are marked: a 3 px waiting line where each of the next pads will stand
    expect(houseLayer.marks).toBeGreaterThanOrEqual(BD_HOUSE_MARKS_AHEAD - 1);
    expect(houseLayer.marks).toBeLessThanOrEqual(BD_HOUSE_MARKS_AHEAD);
    // (3 px on the screen: the house camera stands closer, and the line's weight is divided by its zoom)
    expect(houseLayer.zoom()).toBeGreaterThanOrEqual(BD_HOUSE_ZOOM);
    expect(house.drawn.some((d) => d.name === "stroke" && d.stroke === h.waiting && d.width === h.hair / houseLayer.zoom())).toBe(true);
    // the landings behind the ball are its staircase: where each struck pad stood, a line in the pad's colour at the look's weight
    expect(houseLayer.traces).toBeGreaterThan(2);
    expect(houseLayer.traces).toBeLessThanOrEqual(view.landed);
    const traced = house.drawn.filter((d) => d.name === "stroke" && d.width === h.line / houseLayer.zoom());
    expect(traced.length).toBe(houseLayer.traces);
    for (const d of traced) expect(CLIP_SET as readonly string[]).toContain(d.stroke);
    expect(new BeatDropLayer().traces).toBe(0);
    expect(words(house.drawn)).toEqual([]);
    // nothing fills the frame: the ground is the page's own
    expect(house.drawn.filter((d) => d.name === "fillRect" && Number(d.args[2]) >= SIDE && Number(d.args[3]) >= SIDE)).toEqual([]);
    // the beat lines are guides: 3 px in the hatch tone
    expect(house.drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.hatch && d.width === h.hair)).toBe(true);
    // the pad the ball lands on next is in its kind's full colour
    expect(view.landed).toBeLessThan(view.plan.count);
    expect(fills(house.drawn)).toContain(beatDropHouseColor(BEAT_DROP_KINDS[view.plan.kind[view.landed]]));
  });

  it("draws a pad as one flat colour with cuts of ground in it, whole or not there: nothing half seen, nothing sunk into brown", () => {
    const engine = engineOf("mode=beatDrop");
    const h = beginHouse(SIDE);
    const layer = new BeatDropLayer();
    const allowed = new Set<unknown>([h.ground, h.waiting, CLIP.vermilion, ...CLIP_SET, ...CLIP_SET.map((color) => clipMix(color, h.ground, 0.38))]);
    let pads = 0;
    for (let i = 0; i < 60; i++) {
      run(engine, 0.2);
      const view = engine.getBeatDropView();
      const r = recorder();
      layer.beginFrame(view, engine.getElapsedMs(), 0);
      layer.drawWorld(r.g, view, 10, { ...opts, showTrail: false });
      const bodies = r.drawn.filter((d) => d.name === "fill" || d.name === "fillRect");
      pads += bodies.length;
      for (const d of bodies) {
        expect(d.alpha).toBe(1);
        expect(allowed.has(d.fill), String(d.fill)).toBe(true);
      }
    }
    expect(pads).toBeGreaterThan(60);
  });

  it("grows a landing's line from its middle as its pad goes: a whole pad has none under it, a gone one all of it", () => {
    const engine = engineOf("mode=beatDrop");
    beginHouse(SIDE);
    const layer = new BeatDropLayer();
    let part = 0;
    let whole = 0;
    for (let i = 0; i < 400; i++) {
      run(engine, 1 / 60);
      const view = engine.getBeatDropView();
      const r = recorder();
      layer.beginFrame(view, engine.getElapsedMs(), 0);
      layer.drawWorld(r.g, view, 10, { ...opts, showTrail: false });
      const t = engine.getElapsedMs() / 1000;
      const gone = Array.from({ length: view.landed }, (_, k) => k).filter((k) => view.plan.leaveEnd[k] <= t).length;
      const going = Array.from({ length: view.landed }, (_, k) => k).filter((k) => view.plan.leaveStart[k] < t && view.plan.leaveEnd[k] > t).length;
      // never a line under a pad that has not begun to go
      expect(layer.traces).toBeLessThanOrEqual(gone + going);
      if (going > 0) part++;
      if (gone > 0 && layer.traces > 0) whole++;
    }
    expect(part).toBeGreaterThan(0);
    expect(whole).toBeGreaterThan(0);
  });

  it("is struck once as the run starts: the beat lines and the landing marks bone and heavier for a moment, settling to their own", () => {
    const engine = engineOf("mode=beatDrop");
    run(engine, 0.1);
    const view = engine.getBeatDropView();
    const frame = (runMs: number) => {
      const h = beginHouse(SIDE, undefined, undefined, runMs);
      const r = recorder();
      const layer = new BeatDropLayer();
      layer.beginFrame(view, engine.getElapsedMs(), 0);
      layer.drawBackdrop(r.g, view, SIDE, SIDE);
      r.g.save();
      layer.applyCamera(r.g, view, null);
      layer.drawWorld(r.g, view, 10, opts);
      layer.drawEffects(r.g, view, 10, opts);
      r.g.restore();
      expectFlat(r.ctx, r.drawn, `the start at ${runMs} ms`);
      return { h, layer, lines: r.drawn.filter((d) => d.name === "stroke") };
    };
    expect(BD_HOUSE_START).toBe(2);
    // in the hold: every beat line bone, two hairs heavier; every mark bone at the start's weight
    const struck = frame(100);
    expect(struck.h.struck).toBe(1);
    expect(struck.layer.marks).toBe(BD_HOUSE_MARKS_AHEAD);
    expect(struck.lines.some((d) => d.stroke === CLIP.bone && Math.abs(d.width - 3 * struck.h.hair) < 1e-9)).toBe(true);
    expect(struck.lines.some((d) => d.stroke === CLIP.bone && Math.abs(d.width - houseStartWeight(struck.h.hair, 1) / struck.layer.zoom()) < 1e-9)).toBe(true);
    expect(struck.lines.some((d) => d.stroke === CLIP.hatch || d.stroke === struck.h.waiting)).toBe(false);
    // settling: between the two, one flat colour, lighter in weight
    const mid = frame(HOUSE_START.hold + HOUSE_START.ms / 2);
    expect(mid.h.struck).toBeCloseTo(0.25, 9);
    expect(mid.lines.some((d) => d.stroke === houseSettle(CLIP.bone, CLIP.hatch, 0.25) && Math.abs(d.width - 1.5 * mid.h.hair) < 1e-9)).toBe(true);
    expect(mid.lines.some((d) => d.stroke === houseSettle(CLIP.bone, mid.h.waiting, 0.25))).toBe(true);
    // settled, and with no run at all: the hatch lines and the waiting marks at 3 px
    for (const still of [frame(5000), frame(Infinity)]) {
      expect(still.h.struck).toBe(0);
      expect(still.lines.some((d) => d.stroke === CLIP.hatch && d.width === still.h.hair)).toBe(true);
      expect(still.lines.some((d) => d.stroke === still.h.waiting && d.width === still.h.hair / still.layer.zoom())).toBe(true);
      expect(still.lines.some((d) => d.stroke === CLIP.bone && d.width > still.h.hair)).toBe(false);
    }
  });

  it("stands closer than the mode's own camera, as close as the pads' reach allows, and pulls back for the last frame", () => {
    // the widest pad at the plan's outermost place is whole in the square at the zoom the clip runs at
    const reach = X_SAFE + Math.max(...BEAT_DROP_KINDS.map((kind) => PAD_GEOMETRY[kind].halfWidth));
    expect(BD_HOUSE_ZOOM).toBeGreaterThan(1);
    expect(BD_HOUSE_ZOOM * reach).toBeLessThanOrEqual(0.5);
    expect(beatDropHouseZoom(4, 30)).toBe(BD_HOUSE_ZOOM);
    expect(beatDropHouseZoom(30 - BD_HOUSE_END_SEC, 30)).toBe(BD_HOUSE_ZOOM);
    expect(beatDropHouseZoom(30 - BD_HOUSE_END_SEC / 2, 30)).toBeCloseTo((BD_HOUSE_ZOOM + BD_HOUSE_END_ZOOM) / 2, 12);
    expect(beatDropHouseZoom(30, 30)).toBe(BD_HOUSE_END_ZOOM);
    expect(beatDropHouseZoom(31, 30)).toBe(BD_HOUSE_END_ZOOM);
    expect(BD_HOUSE_END_ZOOM).toBeLessThan(1);
    expect(beatDropHouseZoom(12, -Infinity)).toBe(BD_HOUSE_ZOOM);
    // the frames between never jump: the pull back is monotonic
    for (let t = 26; t < 30.5; t += 1 / 60) expect(beatDropHouseZoom(t + 1 / 60, 30)).toBeLessThanOrEqual(beatDropHouseZoom(t, 30) + 1e-12);
    // every other look keeps its own camera: the phrase's punch alone
    const engine = engineOf("mode=beatDrop");
    run(engine, 8.47);
    const own = new BeatDropLayer();
    own.beginFrame(engine.getBeatDropView(), engine.getElapsedMs(), 0);
    expect(own.zoom()).toBeLessThan(1.07);
    beginHouse(SIDE);
    const house = new BeatDropLayer();
    house.beginFrame(engine.getBeatDropView(), engine.getElapsedMs(), 0);
    expect(house.zoom() / own.zoom()).toBeCloseTo(BD_HOUSE_ZOOM, 12);
  });

  it("says its words in sentence case with no note sign, the landings counted for the head block", () => {
    expect([DEFAULT_BEAT_DROP_LABELS.title, DEFAULT_BEAT_DROP_LABELS.song, DEFAULT_BEAT_DROP_LABELS.done, DEFAULT_BEAT_DROP_LABELS.bpm(120)]).toEqual(["Beat drop", "Song", "On beat.", "120 BPM"]);
    expect(counterOfText(DEFAULT_BEAT_DROP_LABELS.landings(5, 32))).toMatchObject({ value: "5" });
    // the landings in parts, "on the beat" the label over the numeral: beside it the words took the hook's room
    expect(canvasSource).toContain("} else if (bdView && house) handCounter({ value: String(bdView.landed), unit: `/ ${bdView.plannedLandings}`, label: HW.onBeat });");
    expect(canvasSource).toContain("if (house) houseResult = { value: String(bdView.landed), unit: `/ ${bdView.plannedLandings}`, label: HW.notes };");
  });
});

describe("Beat Machines in the house look", () => {
  const opts = { dpr: 1, showGlow: true, background: "#0b0b0d", backgroundType: "solid" };
  const machine = (query: string, seconds: number) => {
    const engine = engineOf(query);
    run(engine, seconds);
    return { engine, view: engine.getBeatMachineView(), t: engine.getElapsedMs() / 1000 };
  };

  it("places every key's pitch between the lowest and the highest", () => {
    expect(beatMachineShares([220, 440, 880])).toEqual([0, 0.5, 1]);
    expect(beatMachineShares([440])).toEqual([0.5]);
    expect(beatMachineShares([])).toEqual([]);
  });

  it("is one flat ground over the whole frame: no backdrop, no ovals, nothing painted into an export's bars", () => {
    const { view, t } = machine("mode=beatMachine&bmDh=20&bmSrc=tune&bmC=1", 6);
    expect(view.plan.marbles).toBeTruthy();
    // today's look: the brown stage over the frame, the two lights, and the bars of an export
    const oldLayer = new BeatMachineLayer();
    const old = recorder();
    oldLayer.drawStage(old.g, view, t, { dpr: 1, showGlow: true });
    oldLayer.drawBodies(old.g, view, t, { dpr: 1, showGlow: true });
    expect(oldLayer.fillsFrame).toBe(true);
    expect(fills(old.drawn)).toContain(BM_STAGE_LOOK.backdrop);
    expect(old.ctx.calls.filter((c) => c.name === "ellipse").length).toBeGreaterThanOrEqual(2);
    const oldBars = recorder();
    oldLayer.paintExportBackdrop(oldBars.g, 1080, 1920);
    expect(oldBars.drawn.map((d) => [d.name, d.fill])).toEqual([["fillRect", BM_STAGE_LOOK.backdrop]]);

    const h = beginHouse(SIDE);
    const layer = new BeatMachineLayer();
    const { ctx, g, drawn } = recorder();
    layer.drawStage(g, view, t, opts);
    const stage = drawn.length;
    layer.drawBodies(g, view, t, opts);
    expectFlat(ctx, drawn, "the machine");
    expect(layer.fillsFrame).toBe(false);
    expect(drawn.filter((d) => d.name === "fillRect")).toEqual([]);
    for (const brown of [BM_STAGE_LOOK.backdrop, BM_STAGE_LOOK.light, BM_STAGE_LOOK.spot]) expect(fills(drawn)).not.toContain(brown);
    const bars = recorder();
    layer.paintExportBackdrop(bars.g, 1080, 1920);
    expect(bars.drawn).toEqual([]);
    // the machine is lines: the floor and the rail in bone at the look's line, the rest 3 px guides
    expect(drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === h.line)).toBe(true);
    for (const d of drawn.slice(0, stage).filter((d) => d.name === "stroke")) expect([h.line, h.hair]).toContain(d.width);
    // the marbles: flat discs and the taper behind one in flight, each in a note's colour of the ramp, a bone ring round the next
    const ramp = new Set(beatMachineShares(view.plan.marbles!.bars.map((bar) => bar.frequency)).map((share) => houseNoteColor(share)));
    for (const color of fills(drawn.slice(stage))) expect(ramp.has(String(color)), String(color)).toBe(true);
    for (const color of strokes(drawn.slice(stage))) expect(ramp.has(String(color)) || color === h.color, String(color)).toBe(true);
    // what the smoke suite reads is still counted
    expect(layer.marblesDrawn).toBe(oldLayer.marblesDrawn);
    expect(layer.rungsDrawn).toBe(oldLayer.rungsDrawn);
    expect(layer.glowing).toBe(oldLayer.glowing);
    expect(layer.rings).toBe(oldLayer.rings);
    expect(layer.nextKey).toBe(oldLayer.nextKey);
    expect(layer.trails).toBe(oldLayer.trails);
    // the keys' note names are the shared type, in the ground's colour on the key
    const labels = drawn.filter((d) => d.name === "fillText");
    expect(labels.length).toBe(view.plan.marbles!.bars.length);
    for (const d of labels) {
      expect(d.font).toContain("Archivo");
      expect(d.fill).toBe(h.ground);
    }
  });

  it("lights a struck key in the ramp by its pitch at full strength, and leaves a waiting key the waiting bone", () => {
    const { engine, view } = machine("mode=beatMachine&bmDh=20&bmSrc=tune&bmC=1", 2);
    const h = beginHouse(SIDE);
    const bars = view.plan.marbles!.bars;
    const shares = beatMachineShares(bars.map((bar) => bar.frequency));
    // run to the frame a key was just struck
    let struck = -1;
    for (let i = 0; i < 600 && struck < 0; i++) {
      run(engine, 1 / 60);
      const t = engine.getElapsedMs() / 1000;
      struck = bars.findIndex((_, b) => view.lastNoteSec[b] >= 0 && t - view.lastNoteSec[b] >= 0 && t - view.lastNoteSec[b] < 0.25 * HOUSE_NOTE_HOLD * BM_HOUSE_STRUCK_SEC);
    }
    expect(struck).toBeGreaterThanOrEqual(0);
    const t = engine.getElapsedMs() / 1000;
    const layer = new BeatMachineLayer();
    const { g, drawn } = recorder();
    layer.drawStage(g, view, t, opts);
    const note = houseNoteColor(shares[struck]);
    expect(fills(drawn)).toContain(note);
    expect(strokes(drawn)).toContain(note);
    expect(fills(drawn)).toContain(h.waiting);
    expect(layer.glowing).toBeGreaterThan(0);
    expect(layer.rings).toBeGreaterThan(0);
    // the lowest key is vermilion and the highest bone when they sound
    expect(houseNoteColor(Math.min(...shares))).toBe(CLIP.vermilion);
    expect(houseNoteColor(Math.max(...shares))).toBe(CLIP.bone);
  });

  it("draws the marble machine as wide as the head block's words, whole in the square, and leaves the staircase in its place", () => {
    const { view } = machine("mode=beatMachine&bmDh=20&bmSrc=tune&bmC=1", 0.1);
    const zoom = beatMachineHouseZoom(view, SIDE)!;
    expect(zoom.k).toBeGreaterThan(1.02);
    expect(zoom.k).toBeLessThanOrEqual(BM_HOUSE_ZOOM.most);
    const m = view.plan.marbles!;
    const f = view.frame;
    const x = (u: number) => zoom.k * (f.cx + (u - f.ux) * f.scale) + zoom.x;
    const y = (w: number) => zoom.k * (f.cy + (w - f.uy) * f.scale) + zoom.y;
    const left = x(Math.min(m.floorLeft, m.liftX - 1.7 * m.radius));
    const right = x(Math.max(m.floorRight, m.liftX + 1.7 * m.radius));
    // (in the middle, no nearer the sides than the words, and above and below the room it keeps)
    expect(left + right).toBeCloseTo(SIDE, 6);
    expect(left).toBeGreaterThanOrEqual(BM_HOUSE_ZOOM.side * SIDE - 1e-6);
    expect(y(m.railY - m.radius)).toBeGreaterThanOrEqual(BM_HOUSE_ZOOM.top * SIDE - 1e-6);
    expect(y(m.floorY)).toBeLessThanOrEqual((1 - BM_HOUSE_ZOOM.bottom) * SIDE + 1e-6);
    // one of the three is what stops it
    const stops = [Math.abs(left - BM_HOUSE_ZOOM.side * SIDE), Math.abs(y(m.railY - m.radius) - BM_HOUSE_ZOOM.top * SIDE), Math.abs(zoom.k - BM_HOUSE_ZOOM.most)];
    expect(Math.min(...stops)).toBeLessThan(1e-6);
    expect(beatMachineHouseZoom({ ...view, plan: { ...view.plan, marbles: null } } as unknown as typeof view, SIDE)).toBeNull();
    expect(beatMachineHouseZoom(view, 0)).toBeNull();
    // the canvas asks for it only in the look
    expect(canvasSource).toContain("beatMachineHouseZoom(engine.getBeatMachineView(), Math.min(size.width, size.height))");
  });

  it("keeps a tone of its note on every key that has sounded, so the last frame shows the tune's keys", () => {
    const { view, t } = machine("mode=beatMachine&bmDh=20&bmSrc=tune&bmC=1", 20);
    const h = beginHouse(SIDE);
    const shares = beatMachineShares(view.plan.marbles!.bars.map((bar) => bar.frequency));
    const { g, drawn } = recorder();
    new BeatMachineLayer().drawStage(g, view, t + 0.5 * BM_HOUSE_STRUCK_SEC, opts);
    expect([...view.lastNoteSec].every((sec) => sec >= 0)).toBe(true);
    expect(fills(drawn)).not.toContain(h.waiting);
    const rested = shares.filter((share, b) => t - view.lastNoteSec[b] > BM_HOUSE_STRUCK_SEC && fills(drawn).includes(housePlayed(houseNoteColor(share), h.ground, BM_HOUSE_PLAYED)));
    expect(rested.length).toBeGreaterThan(0);
    // (nearer its note than the ground: the letter on it, drawn in the ground, keeps 4.5 to 1 on every key but the lowest, 3 to 1 there)
    const level = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = shares.map((share) => (level(housePlayed(houseNoteColor(share), h.ground, BM_HOUSE_PLAYED)) + 0.05) / (level(h.ground) + 0.05));
    expect(Math.min(...contrast)).toBeGreaterThanOrEqual(3);
    expect(contrast.filter((c) => c < 4.5).length).toBeLessThanOrEqual(1);
    // struck again at a loop's end, the keys that have sounded show their notes at full strength, not all one bone
    const seam = beginHouse(SIDE, undefined, undefined, 100);
    expect(seam.struck).toBe(1);
    const last = recorder();
    new BeatMachineLayer().drawStage(last.g, view, t + 2 * BM_HOUSE_STRUCK_SEC, opts);
    expect(shares.filter((share) => fills(last.drawn).includes(houseNoteColor(share))).length).toBe(shares.length);
  });

  it("is struck once as the run starts: every key and tube guide bone for a moment, the guides heavier, settling to their own", () => {
    const { view, t } = machine("mode=beatMachine&bmDh=20&bmSrc=tune&bmC=1", 0.1);
    const bars = view.plan.marbles!.bars;
    expect(bars.length).toBeGreaterThan(2);
    const frame = (runMs: number) => {
      const h = beginHouse(SIDE, undefined, undefined, runMs);
      const { ctx, g, drawn } = recorder();
      new BeatMachineLayer().drawStage(g, view, t, opts);
      expectFlat(ctx, drawn, `the machine at ${runMs} ms`);
      return { h, drawn };
    };
    const frame0 = (runMs: number) => frame(runMs).drawn;
    // (the keys that wait: those nothing has just struck, less the next one while it is bone for the beat before its strike)
    const unstruck = bars.filter((_, b) => !(view.lastNoteSec[b] >= 0 && t - view.lastNoteSec[b] < BM_HOUSE_STRUCK_SEC)).length;
    expect(unstruck).toBeGreaterThanOrEqual(bars.length - 1);
    const quiet = fills(frame0(Infinity)).filter((c) => c === beginHouse(SIDE).waiting).length;
    expect(quiet).toBeGreaterThanOrEqual(unstruck - 1);
    expect(quiet).toBeLessThanOrEqual(unstruck);
    const struck = frame(100);
    // every waiting key bone, no key waiting; the guides bone at the start's weight
    expect(fills(struck.drawn).filter((c) => c === CLIP.bone).length - fills(frame0(Infinity)).filter((c) => c === CLIP.bone).length).toBe(quiet);
    expect(fills(struck.drawn)).not.toContain(struck.h.waiting);
    expect(struck.drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.bone && d.width === houseStartWeight(struck.h.hair, 1))).toBe(true);
    // settling: the keys between bone and the waiting bone, the guides between bone and their ghost
    const mid = frame(HOUSE_START.hold + HOUSE_START.ms / 2);
    expect(fills(mid.drawn).filter((c) => c === houseSettle(CLIP.bone, mid.h.waiting, 0.25)).length).toBe(quiet);
    expect(mid.drawn.some((d) => d.name === "stroke" && d.stroke === houseSettle(CLIP.bone, CLIP.ghost, 0.25) && d.width === houseStartWeight(mid.h.hair, 0.25))).toBe(true);
    // settled, and with no run: the keys wait but the next one, the guides are ghosts at 3 px
    for (const still of [frame(5000), frame(Infinity)]) {
      expect(fills(still.drawn).filter((c) => c === still.h.waiting).length).toBe(quiet);
      expect(still.drawn.some((d) => d.name === "stroke" && d.stroke === CLIP.ghost && d.width === still.h.hair)).toBe(true);
      expect(still.drawn.some((d) => d.name === "stroke" && d.width === houseStartWeight(still.h.hair, 1))).toBe(false);
    }
    // the staircase: every step bone in the hold, waiting after it
    const stairs = machine("mode=beatMachine&bmV=stairs", 0.05);
    const steps = stairs.view.plan.stairs!.steps.length;
    const stairFrame = (runMs: number) => {
      const h = beginHouse(SIDE, undefined, undefined, runMs);
      const { g, drawn } = recorder();
      new BeatMachineLayer().drawStage(g, stairs.view, stairs.t, opts);
      return { h, drawn };
    };
    const first = stairFrame(100);
    const later = stairFrame(5000);
    expect(fills(first.drawn).filter((c) => c === CLIP.bone).length - fills(later.drawn).filter((c) => c === CLIP.bone).length).toBeGreaterThanOrEqual(steps - 1);
    expect(fills(later.drawn).filter((c) => c === later.h.waiting).length).toBeGreaterThanOrEqual(steps - 1);
  });

  it("draws the staircase by the same rules: no panel, no dot grid, one vermilion ball", () => {
    const { view, t } = machine("mode=beatMachine&bmV=stairs", 3);
    expect(view.plan.stairs).toBeTruthy();
    const oldLayer = new BeatMachineLayer();
    const old = recorder();
    oldLayer.drawStage(old.g, view, t, { dpr: 1, showGlow: true });
    oldLayer.drawBodies(old.g, view, t, { dpr: 1, showGlow: true });
    expect(old.drawn.some((d) => d.blur > 0)).toBe(true);
    beginHouse(SIDE);
    const layer = new BeatMachineLayer();
    const { ctx, g, drawn } = recorder();
    layer.drawStage(g, view, t, opts);
    const stage = drawn.length;
    layer.drawBodies(g, view, t, opts);
    expectFlat(ctx, drawn, "the stairs");
    expect(ctx.calls.filter((c) => c.name === "rect").length).toBe(0);
    expect(new Set(fills(drawn.slice(stage)))).toEqual(new Set([CLIP.vermilion]));
    expect(layer.litDot).toBe(oldLayer.litDot);
    expect(layer.glowing).toBe(oldLayer.glowing);
  });

  it("hands the notes to the head block in parts, with the loop HUD or without it, and the tune's name is the verdict", () => {
    expect(canvasSource).toContain("} else if (machineView && house) {");
    expect(canvasSource).toContain("if (played) handCounter({ value: String(played.count), unit: `/ ${played.total}`, label: HW.notes });");
    expect(canvasSource).toContain("resultInParts(machineView.plan.notes.length, HW.notes);");
    expect(DEFAULT_HOUSE_WORDS.notes).toBe("notes");
    expect(DEFAULT_BEAT_MACHINE_LABELS.tuneSub(15).split(",")[0].replace(/[\d\s]+/g, " ").trim()).toBe(DEFAULT_HOUSE_WORDS.notes);
  });
});

describe("the words these modes draw", () => {
  const locales = { en, pl, es } as unknown as Record<string, Record<string, Record<string, string>>>;
  // every word of these modes that reaches the canvas
  const DRAWN: [string, string[]][] = [
    ["Vortex", ["canvasTitle", "canvasSwallowed", "canvasPews", "canvasDone"]],
    ["BeatDrop", ["canvasTitle", "canvasBpm", "canvasSong", "canvasDone", "canvasLandings"]],
    ["SongRing", ["canvasTimeout", "canvasCount", "caption", "song_twinkle", "song_ode", "song_elise", "song_jacques", "song_mountain"]],
  ];

  it("are sentence case, with no exclamation mark, no note sign and no emoji, in en, pl and es", () => {
    for (const [locale, messages] of Object.entries(locales)) {
      for (const [space, keys] of DRAWN) {
        for (const key of keys) {
          const text = messages[space][key];
          const label = `${locale} ${space}.${key}`;
          expect(text, label).toBeTruthy();
          expect(text, label).not.toMatch(/[!¡♩♪♫]/);
          expect(text, label).not.toMatch(/\p{Extended_Pictographic}/u);
          const letters = text.replace(/\[[a-z]+\]/g, "").replace(/BPM/g, "").replace(/[^\p{L}]/gu, "");
          if (letters.length > 3) expect(letters, label).not.toBe(letters.toUpperCase());
        }
      }
    }
    expect(en.SongRing.song_elise).toBe("Für Elise");
    expect(pl.SongRing.caption).toBe("Zgadnij melodię");
    expect(es.BeatDrop.canvasDone).toBe("Al pulso.");
  });

  it("set each hook whole beside its mode's widest counter: one line, or two at 96 px, with more than half the block", () => {
    // the widest counter each mode runs with: its numeral and unit at their widest, under its label's message
    const COUNTERS: Record<(typeof MUSIC_MODES)[number], { value: string; unit: string; label: string }> = {
      drop: { value: "00", unit: "/ 00", label: "canvasHouseDropSettled" },
      beatDrop: { value: "000", unit: "/ 000", label: "canvasHouseOnBeat" },
      beatMachine: { value: "000", unit: "/ 000", label: "canvasHouseNotes" },
      songRing: { value: "00", unit: "/ 00", label: "canvasHouseNotes" },
      vortex: { value: "000", unit: "/ 000", label: "canvasHouseSwallowed" },
    };
    for (const [locale, messages] of Object.entries(locales)) {
      for (const mode of MUSIC_MODES) {
        const hook = messages.ClipHooks[mode];
        const row = COUNTERS[mode];
        const fit = hookFit(hook, { value: row.value, unit: row.unit, label: messages.Simulator[row.label] });
        const label = `${locale} ${mode}: ${hook} -> ${JSON.stringify(fit.lines)} at ${fit.size}`;
        expect(fit.lines.join(" "), label).toBe(hook);
        expect(fit.lines.length, label).toBeLessThanOrEqual(2);
        expect(fit.size, label).toBeGreaterThanOrEqual(HOOK_SIZE_MIN);
        for (const line of fit.lines) expect(line.length, label).toBeLessThanOrEqual(HOOK_LINE_MAX);
        expect(fit.share, label).toBeGreaterThan(0.5);
      }
    }
    // no two modes of the two families ask the same thing in the same words
    for (const messages of Object.values(locales)) {
      const hooks = Object.values(messages.ClipHooks).map((hook) => hook.toLowerCase());
      expect(new Set(hooks).size).toBe(hooks.length);
    }
    expect([en.ClipHooks.beatMachine, en.ClipHooks.songRing]).toEqual(["It plays a tune you know", "Can you name the tune?"]);
  });

  it("label every counter with a message of its own: lower case, no number in it, never the tail of a counted sentence", () => {
    const simulatorSource = read("src/components/simulator/Simulator.tsx");
    const LABELS = ["DropSettled", "DropBalls", "OnBeat", "Notes", "Swallowed", "DpPlucks", "DpHits", "DpChaos", "StarsClosing", "StarsClosed", "HoopsUp", "EfMeetings", "Orbs"];
    const VERDICTS = ["StarsDone", "HoopsDone", "HoopsInner", "EfDone"];
    for (const [locale, messages] of Object.entries(locales)) {
      for (const name of LABELS) {
        const text = messages.Simulator[`canvasHouse${name}`];
        const label = `${locale} canvasHouse${name}`;
        expect(text, label).toBeTruthy();
        expect(text, label).toBe(text.toLowerCase());
        expect(text, label).not.toMatch(/[\d[\].!¡?¿;()–—]/);
        expect(text.length, label).toBeLessThanOrEqual(22);
      }
      for (const name of VERDICTS) {
        const text = messages.Simulator[`canvasHouse${name}`];
        const label = `${locale} canvasHouse${name}`;
        expect(text, label).toMatch(/^\p{Lu}[^.!¡?¿;()–—]*\.$/u);
        expect(text.slice(1), label).toBe(text.slice(1).toLowerCase());
        expect(text.length, label).toBeLessThanOrEqual(22);
      }
      expect(messages.Simulator.canvasHouseHoopsRate, locale).toContain("[rate]");
      expect(messages.Simulator.canvasHouseHoopsRate, locale).not.toMatch(/[!¡;()–—]/);
    }
    // every word reaches the canvas through the page's labels, and the canvas' own defaults are the English messages
    for (const [key, word] of Object.entries(DEFAULT_HOUSE_WORDS)) {
      const name = `canvasHouse${key[0].toUpperCase()}${key.slice(1)}`;
      expect(simulatorSource, name).toContain(`"Simulator.${name}"`);
      const message = (en.Simulator as unknown as Record<string, string>)[name];
      expect(typeof word === "function" ? word("0.56") : word, name).toBe(message.replace("[rate]", "0.56"));
    }
    // Polish after a number takes the genitive ("3 z 8 koralików"): a label standing alone is in the nominative
    expect([pl.Simulator.canvasHouseHoopsUp, pl.Simulator.canvasHouseNotes, pl.Simulator.canvasHouseDropBalls]).toEqual(["koraliki w górze", "nuty", "piłki"]);
    expect([es.Simulator.canvasHouseOnBeat, en.Simulator.canvasHouseDropSettled]).toEqual(["al pulso", "settled"]);
    // no label is cut out of a counted line any more
    expect(canvasSource).not.toMatch(/label: [A-Za-z.]+\([^)]*\)\.(replace|split)\(/);
    expect(canvasSource).not.toContain("counterOfText(hudFrame.counter)");
  });

  it("groups a count as the frame's language does, with one formatter for every count", () => {
    expect(houseCount(1186, "en")).toBe("1,186");
    expect(houseCount(1089, "en")).toBe("1,089");
    expect(houseCount(1186, "pl")).toBe("1186");
    expect(houseCount(1186, "es")).toBe("1186");
    expect(houseCount(12345, "es")).toBe("12.345");
    expect(houseCount(12345, "pl").replace(/\s/g, " ")).toBe("12 345");
    expect(houseCount(7)).toBe("7");
    expect(houseCount(-3, "en")).toBe("0");
    expect(houseCount(Number.NaN, "en")).toBe("0");
    expect(houseCount(41.6, "not a locale")).toBe("42");
  });

  it("break no subtitle on a comma: the loop HUD joins its two lines with one", () => {
    for (const [locale, messages] of Object.entries(locales)) {
      for (const [space, keys] of Object.entries(messages)) {
        for (const [key, text] of Object.entries(keys)) {
          if (typeof text === "string" && /subtitle/i.test(key)) expect(text, `${locale} ${space}.${key}`).not.toMatch(/[,.:] \/ /);
        }
      }
    }
    expect(en.Vortex.canvasSubtitleFunnel).toBe("falling in, a marble keeps its spin / so every tighter circle is a faster lap");
    expect(pl.BeatMachine.canvasSubtitleMarbles).not.toContain(", /");
  });

  it("have a hook for each mode in the three locales: a question or a claim of at most two lines of 22 characters", () => {
    for (const [locale, messages] of Object.entries(locales)) {
      const hooks = messages.ClipHooks;
      for (const mode of MUSIC_MODES) {
        const hook = hooks[mode];
        const label = `${locale} ${mode}`;
        expect(hook, label).toBeTruthy();
        expect(hook, label).not.toMatch(/[!¡;()–—]/);
        const body = hook.replace(/^¿/, "");
        expect(body[0], label).toBe(body[0].toUpperCase());
        expect(body.slice(1), label).toBe(body.slice(1).toLowerCase());
        expect(hook.length, label).toBeLessThanOrEqual(44);
        // it breaks into two lines of at most 22 characters at a space
        const parts = hook.split(" ");
        const fits = parts.some((_, i) => parts.slice(0, i + 1).join(" ").length <= 22 && parts.slice(i + 1).join(" ").length <= 22);
        expect(fits, label).toBe(true);
      }
      // a question is a question in every locale
      for (const mode of MUSIC_MODES) expect(hooks[mode].endsWith("?"), `${locale} ${mode}`).toBe((en as unknown as typeof locales.en).ClipHooks[mode].endsWith("?"));
    }
    for (const mode of MUSIC_MODES) expect(es.ClipHooks[mode].startsWith("¿"), mode).toBe(es.ClipHooks[mode].endsWith("?"));
  });

  it("are set in the shared type: no renderer of these modes names a system font or builds a font of its own", () => {
    for (const file of RENDERERS) {
      const source = read(`src/components/simulator/${file}`);
      expect(source, file).not.toMatch(/sans-serif|system-ui|Arial|Helvetica|monospace/);
      for (const line of source.split("\n").filter((l) => /ctx\.font\s*=/.test(l))) expect(line, `${file}: ${line.trim()}`).toMatch(/ctx\.font = (?:textFont|clipFont)\(/);
    }
  });
});
