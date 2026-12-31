/**
 * --- heavy-rules --- Fight League's fighters in the house look (the theme "plate"): their colours (houseColour.ts), their bodies
 * (houseBodies.ts) and their weapons (houseWeapons.ts). Pure painters: every test draws into the recording canvas and measures
 * what was drawn.
 */
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { CLIP } from "@/lib/clipLook";
import { EV_TRANSFORM, FL_SHIELD_ARC_DEG, fistShape, headShape, bladeShape, type FightLeagueView, type FlFighter } from "@/lib/physics/modes/fightLeague";
import { FL_LOOK_CRESTS, FL_LOOK_PATTERNS, FL_ROSTER, weaponOf, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { FL2_STEPS, FL2_WIDTH_K } from "@/lib/physics/modes/fightLeagueRules2";
import { settingsFromSearchParams, defaultSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { DEFAULT_FIGHT_LEAGUE_LABELS, FightLeagueLayer } from "@/components/simulator/fightLeagueRenderer";
import { FlFrame } from "@/components/simulator/fightLeague/frame";
import { HOUSE_BODY_GAP, HOUSE_SQUASH, HouseBodies, drawFighterStill } from "@/components/simulator/fightLeague/houseBodies";
import { houseHealth } from "@/components/simulator/fightLeague/house";
import { FAR, LIT, thingOf } from "@/components/simulator/fightLeague/houseThings";
import { HOUSE_FORM, HOUSE_POSE, HouseWeapons, drawHouseSwings, housePath, houseHeld, houseHeldOf, houseRadius, houseSwung, houseSwungOf, houseTones, houseTurned, litTones, type HouseHeld, type HousePart, type HousePath, type HouseSwung } from "@/components/simulator/fightLeague/houseWeapons";
import { FlBodiesPainter } from "@/components/simulator/fightLeague/bodies";
import { FlWeaponsPainter } from "@/components/simulator/fightLeague/weapons";
import { FL_INK_GAP, colourGap, fillHouseInks, matchColours, mixColour, pigment, secondColour, type FlHouseInk, type FlHouseRow } from "@/components/simulator/fightLeague/houseColour";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { fakeCanvas, type FakeCall, type FakeContext } from "./fakeCanvas";

const row = (id: string): FlFighterRow => FL_ROSTER.find((r) => r.id === id)!;
/** The clip's own pigments: what a fighter wears only when none of its own colours works. */
const SET = [CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.violet, CLIP.rose, CLIP.teal] as string[];
/** The smallest gap between any two of `colours`. */
const nearest = (colours: readonly string[]) => {
  let gap = Infinity;
  colours.forEach((a, i) => colours.slice(i + 1).forEach((b) => (gap = Math.min(gap, colourGap(a, b)))));
  return gap;
};

describe("a fighter's colours (houseColour.ts)", () => {
  it("are the roster's own as flat pigments: the design's table", () => {
    const drawn = (id: string) => {
      const main = pigment(row(id).body);
      return [main, secondColour(row(id), main)];
    };
    expect(drawn("thor")).toEqual(["#b3b7c1", "#da534d"]);
    expect(drawn("loki")).toEqual(["#539677", "#e9c46a"]);
    expect(drawn("spiderman")).toEqual(["#d9544a", "#5180eb"]);
    expect(drawn("vader")).toEqual(["#778094", "#d9544a"]);
    expect(drawn("kirby")).toEqual(["#f9a8d4", "#d9544a"]);
    for (const r of FL_ROSTER) {
      const main = pigment(r.body);
      // every body stands well off the ground, under bone, and its mark reads on it
      expect(colourGap(main, CLIP.ground), r.id).toBeGreaterThan(0.4);
      expect(colourGap(main, CLIP.bone), r.id).toBeGreaterThan(0.08);
      expect(colourGap(secondColour(r, main), main), r.id).toBeGreaterThanOrEqual(0.13);
    }
  });

  it("move apart where two fighters of a division are too near, by their own colours, and stay where they are not", () => {
    let pairs = 0;
    let moved = 0;
    for (const a of FL_ROSTER)
      for (const b of FL_ROSTER) {
        if (a === b || a.division !== b.division) continue;
        pairs++;
        const inks = matchColours([a, b]);
        const own = [pigment(a.body), pigment(b.body)];
        expect(colourGap(inks[0], inks[1]), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(FL_INK_GAP.duel);
        // (counted once a pair: each comes in both orders)
        if (colourGap(own[0], own[1]) >= FL_INK_GAP.duel) expect(inks, `${a.id} ${b.id}`).toEqual(own);
        else moved += Number(inks[1] !== own[1]);
        for (const ink of inks) expect(SET, `${a.id} ${b.id}`).not.toContain(ink);
      }
    expect(pairs).toBeGreaterThan(1000);
    expect(moved / pairs).toBeLessThan(0.15);
  });

  it("belong to the fighter, not to the slot: a swap changes no colour, in a duel, with three and with four", () => {
    for (let i = 0; i < FL_ROSTER.length; i++) {
      const at = (k: number) => FL_ROSTER[(i * 7 + k * 31) % FL_ROSTER.length];
      for (const n of [2, 3, 4]) {
        const rows = Array.from({ length: n }, (_, k) => at(k));
        const inks = matchColours(rows);
        expect(nearest(inks), rows.map((r) => r.id).join()).toBeGreaterThanOrEqual(n > 2 ? FL_INK_GAP.more : FL_INK_GAP.duel);
        const turned = matchColours([...rows].reverse()).reverse();
        expect(turned).toEqual(inks);
        const rolled = matchColours([...rows.slice(1), rows[0]]);
        expect([rolled[n - 1], ...rolled.slice(0, -1)]).toEqual(inks);
      }
    }
  });

  it("hold apart twins, six of a kind and colours somebody typed", () => {
    for (const n of [2, 3, 4, 6]) {
      const inks = matchColours(Array.from({ length: n }, () => row("thor")));
      expect(new Set(inks).size).toBe(n);
      if (n <= 4) expect(nearest(inks)).toBeGreaterThanOrEqual(n > 2 ? FL_INK_GAP.more : FL_INK_GAP.duel);
    }
    const made: FlHouseRow[] = [
      { body: "#000000", accent: "#000000" },
      { body: "#fff", accent: "red" },
      { body: "", accent: "#FFFFFF" },
      { body: "#0b0b0d", accent: "#0b0b0e" },
    ];
    for (const ink of matchColours(made)) expect(ink).toMatch(/^#[0-9a-f]{6}$/);
    expect(nearest(matchColours(made))).toBeGreaterThanOrEqual(FL_INK_GAP.more);
    expect(pigment("#FFF")).toBe(pigment("#ffffff"));
    expect(matchColours([])).toEqual([]);
  });

  it("are the sides' in a team match, each fighter's own on its mark", () => {
    const rows = [row("thor"), row("captainamerica"), row("loki"), row("deadpool")];
    expect(matchColours(rows, [0, 0, 1, 1])).toEqual([CLIP.vermilion, CLIP.vermilion, CLIP.cobalt, CLIP.cobalt]);
    const inks: FlHouseInk[] = Array.from({ length: 6 }, () => ({ main: "", second: "" }));
    const fighters = rows.map((r, i) => ({ row: r, slot: i, team: i < 2 ? 0 : 1 }));
    fillHouseInks({ fighters, match: "2v2" } as unknown as Parameters<typeof fillHouseInks>[0], inks);
    expect(inks[0]).toEqual({ main: CLIP.vermilion, second: pigment(row("thor").body) });
    // (a red fighter on the red side: its mark is bone)
    fillHouseInks({ fighters: [{ row: row("deadpool"), slot: 0, team: 0 }], match: "3v3" } as unknown as Parameters<typeof fillHouseInks>[0], inks);
    expect(inks[0].second).toBe(CLIP.bone);
    expect(inks[4]).toEqual({ main: "", second: "" });
  });

  it("mix evenly between two colours", () => {
    expect(mixColour("#ff5a36", "#0b0b0d", 0)).toBe("#ff5a36");
    expect(mixColour("#ff5a36", "#0b0b0d", 1)).toBe("#0b0b0d");
    expect(colourGap(mixColour(CLIP.ground, CLIP.bone, 0.5), CLIP.ground)).toBeCloseTo(colourGap(CLIP.ground, CLIP.bone) / 2, 1);
  });
});

// --- what a painter drew: the recorded calls with the transform of the moment laid on their points

type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
interface Drawn {
  kind: "fill" | "stroke" | "text";
  color: string;
  points: number[][];
  text?: string;
  /** The transform it was drawn under. */
  m: Matrix;
}
/** Records what `paint` draws: every fill, stroke and text with its colour and its points where they land. */
function record(paint: (ctx: CanvasRenderingContext2D) => void): { drawn: Drawn[]; calls: FakeCall[]; ctx: FakeContext } {
  const { ctx } = fakeCanvas(900, 900);
  const drawn: Drawn[] = [];
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  const stack: { m: Matrix; fill: unknown; stroke: unknown }[] = [];
  let points: number[][] = [];
  const at = (x: number, y: number) => points.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const wrap = (name: string, f: (...a: number[]) => void) => {
    const own = ctx[name] as (...a: unknown[]) => unknown;
    ctx[name] = (...a: unknown[]) => {
      f(...(a as number[]));
      return own(...a);
    };
  };
  let px = 0;
  let py = 0;
  const to = (x: number, y: number) => {
    at(x, y);
    [px, py] = [x, y];
  };
  wrap("save", () => stack.push({ m, fill: ctx.fillStyle, stroke: ctx.strokeStyle }));
  wrap("restore", () => {
    const top = stack.pop()!;
    m = top.m;
    ctx.fillStyle = top.fill;
    ctx.strokeStyle = top.stroke;
  });
  wrap("translate", (x, y) => (m = times(m, [1, 0, 0, 1, x, y])));
  wrap("rotate", (a) => (m = times(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0])));
  wrap("scale", (x, y) => (m = times(m, [x, 0, 0, y, 0, 0])));
  wrap("beginPath", () => (points = []));
  wrap("moveTo", to);
  wrap("lineTo", to);
  wrap("quadraticCurveTo", (cx, cy, x, y) => {
    const [x0, y0] = [px, py];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      to((1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y);
    }
  });
  wrap("bezierCurveTo", (ax, ay, bx, by, x, y) => {
    const [x0, y0] = [px, py];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const mix = (a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d;
      to(mix(x0, ax, bx, x), mix(y0, ay, by, y));
    }
  });
  wrap("arc", (x, y, r) => {
    for (let i = 0; i < 16; i++) at(x + r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8));
  });
  wrap("ellipse", (x, y, rx, ry) => {
    for (let i = 0; i < 16; i++) at(x + rx * Math.cos((i * Math.PI) / 8), y + ry * Math.sin((i * Math.PI) / 8));
  });
  wrap("fill", () => drawn.push({ kind: "fill", color: String(ctx.fillStyle), points, m }));
  wrap("stroke", () => drawn.push({ kind: "stroke", color: String(ctx.strokeStyle), points, m }));
  wrap("fillRect", (x, y, w, h) => {
    points = [];
    for (const [a, b] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) at(a, b);
    drawn.push({ kind: "fill", color: String(ctx.fillStyle), points, m });
  });
  const fillText = ctx.fillText as (...a: unknown[]) => unknown;
  ctx.fillText = (text: unknown, ...a: unknown[]) => {
    drawn.push({ kind: "text", color: String(ctx.fillStyle), points: [], text: String(text), m });
    return fillText(text, ...a);
  };
  paint(ctx as unknown as CanvasRenderingContext2D);
  expect(stack).toHaveLength(0);
  return { drawn, calls: ctx.calls, ctx };
}
const fills = (d: readonly Drawn[]) => d.filter((x) => x.kind === "fill");

/** A duel as a link plays it. */
function play(query: string, seed = 2) {
  const s = { ...defaultSettings("fightLeague"), ...settingsFromSearchParams(new URLSearchParams(`mode=fightLeague&${query}`)) };
  const engine = createEngineForSettings(physicsConfigOfSettings(s, { width: 450, height: 450 }), s.mode, modeSettingsOfSettings(s), seed);
  const view = engine.getFightLeagueView();
  return { view, engine, step: (n = 1) => { for (let i = 0; i < n; i++) engine.update(1000 / 60, 0); } };
}
/** A frame of the house look over `view`, as the renderer hands it to the painters. */
function frameOf(view: FightLeagueView): FlFrame {
  const fr = new FlFrame();
  fr.view = view;
  fr.house = true;
  fr.now = view.timeMs;
  fr.openMs = view.timeMs;
  for (const f of view.fighters) {
    fr.dx[f.slot] = f.x;
    fr.dy[f.slot] = f.y;
  }
  fillHouseInks(view, fr.inks);
  return fr;
}
/** A painter whose old hand draws nothing: only the look's own drawings are recorded. */
const weapons = () => new HouseWeapons();

describe("a fighter's body (houseBodies.ts)", () => {
  const paint = (r: FlFighterRow, ink = { main: pigment(r.body), second: secondColour(r, pigment(r.body)) }) => record((ctx) => new HouseBodies().drawBody(ctx, new FlFrame(), r, 0, 0, 100, ink));

  it("is a flat disc in the ground's ring, with the row's own mark, and its crest or none on purpose", () => {
    const marks = new Set<string>();
    const crests = new Set<string>();
    for (const r of FL_ROSTER) {
      const { drawn, calls, ctx } = paint(r);
      const main = pigment(r.body);
      const second = secondColour(r, main);
      const flat = fills(drawn);
      expect([flat[0].color, Math.max(...flat[0].points.map((p) => p[0]))], r.id).toEqual([CLIP.ground, 100 * (1 + HOUSE_BODY_GAP)]);
      // what stands past the ring is the crest, in the body's or the second colour and that colour's darker tone
      const crest = drawn.slice(0, -1).filter((d) => d.color !== CLIP.ground && d.points.some(([x, y]) => Math.hypot(x, y) > 112 && y < -10));
      expect([r.id, crest.length > 0]).toEqual([r.id, r.look!.crest !== "none"]);
      for (const c of crest) expect([main, second, mixColour(main, CLIP.ground, 0.3), mixColour(second, CLIP.ground, 0.3)], r.id).toContain(c.color);
      if (crest.length > 0) expect(new Set(crest.map((c) => c.color)).size, r.id).toBe(2);
      // the mark is the last thing drawn, in the second colour, and keeps clear of the number's middle
      const mark = drawn[drawn.length - 1];
      expect(mark.color, r.id).toBe(second);
      if (r.look!.pattern !== "ring") for (const [x, y] of mark.points) expect(Math.abs(y) >= 38 || x >= 60, `${r.id} ${x} ${y}`).toBe(true);
      marks.add(JSON.stringify(mark.points.map((p) => p.map(Math.round))));
      crests.add(JSON.stringify(crest.map((c) => c.points.map((p) => p.map(Math.round)))));
      expect(calls.filter((c) => /gradient|pattern|drawImage/i.test(c.name)), r.id).toEqual([]);
      expect([ctx.shadowBlur, ctx.globalAlpha], r.id).toEqual([0, 1]);
    }
    expect(marks.size).toBe(FL_LOOK_PATTERNS.length);
    expect(crests.size).toBe(FL_LOOK_CRESTS.length);
  });

  it("shows no chip of a weapon between its crest's points or under its hoop: the ground lies there, under the crest", () => {
    const inside = (p: number[][], x: number, y: number) => p.reduce((odd, [x1, y1], i) => {
      const [x0, y0] = p[(i + p.length - 1) % p.length];
      return y0 > y !== y1 > y && x < x0 + ((y - y0) / (y1 - y0)) * (x1 - x0) ? !odd : odd;
    }, false);
    const at: Record<string, number[][]> = { points: [[-115, -68], [115, -68]], spikes: [[-30, -112], [30, -112], [73, -88]], tuft: [[2, -132]], halo: [[0, -130], [0, -108]] };
    for (const [crest, spots] of Object.entries(at)) {
      const flat = fills(paint(FL_ROSTER.find((r) => r.look!.crest === crest)!).drawn);
      const shown = flat.findIndex((d) => d.color !== CLIP.ground);
      for (const [x, y] of spots) expect(flat.slice(1, shown).some((d) => inside(d.points, x, y)), `${crest} ${x},${y}`).toBe(true);
    }
  });

  it("draws a fighter somebody made, with no look at all, as a disc with the plain ring", () => {
    const made = { ...row("thor"), id: "made", look: undefined, body: "#123456", accent: "#123456" };
    const { drawn } = paint(made);
    expect(drawn.map((d) => d.kind)).toEqual(["fill", "fill", "stroke"]);
    expect(drawn[2].color).not.toBe(drawn[1].color);
  });

  it("writes the health out of a hundred of its full, rounded up, never 0 while it stands, in the ground's colour", () => {
    expect([houseHealth({ hp: 250, maxHp: 250 }), houseHealth({ hp: 124.9, maxHp: 250 }), houseHealth({ hp: 125, maxHp: 250 }), houseHealth({ hp: 0.01, maxHp: 90 })]).toEqual([100, 50, 50, 1]);
    const { view } = play("fl1=thor&fl2=loki");
    const f = view.fighters[0];
    f.maxHp = 200;
    f.hp = 173;
    const fr = frameOf(view);
    const at = (numbers: boolean) => record((ctx) => new HouseBodies().drawHealth(ctx, fr, view, f, numbers)).drawn;
    expect(at(true).map((d) => [d.kind, d.text, d.color])).toEqual([["text", "87", CLIP.ground]]);
    expect(at(false)).toEqual([]);
  });

  it("is pressed along its last blow and back in 180 ms, not at all under reduced motion", () => {
    const { view } = play("fl1=thor&fl2=loki");
    const f = view.fighters[0];
    f.lastHitAmount = 0.3 * f.maxHp;
    f.hitDx = 0;
    f.hitDy = 1;
    f.hitMs = 1000;
    const fr = frameOf(view);
    const size = (now: number) => {
      fr.now = now;
      const disc = fills(record((ctx) => new HouseBodies().drawFighter(ctx, fr, view, f)).drawn)[0].points;
      const span = (i: number) => (Math.max(...disc.map((p) => p[i])) - Math.min(...disc.map((p) => p[i]))) / (2 * f.r * (1 + HOUSE_BODY_GAP));
      return [span(0), span(1)];
    };
    const [wide, high] = size(1000);
    expect([wide, high]).toEqual([expect.closeTo(1 + HOUSE_SQUASH.across, 6), expect.closeTo(1 - HOUSE_SQUASH.along, 6)]);
    expect(size(1090)[1]).toBeGreaterThan(high);
    expect(size(1180)).toEqual([expect.closeTo(1, 6), expect.closeTo(1, 6)]);
    fr.still = true;
    expect(size(1000)).toEqual([expect.closeTo(1, 6), expect.closeTo(1, 6)]);
  });

  it("grows to a transform's size in 220 ms and goes back in as long, in one step under reduced motion", () => {
    const { view } = play("fl1=popeye&fl2=loki");
    const f = view.fighters[0];
    const effect = f.row.ability.effects.find((e) => e.p === "transform")!;
    const size = effect.p === "transform" ? effect.size : NaN;
    const base = f.r;
    const fr = frameOf(view);
    const event = view.events[0];
    Object.assign(event, { kind: EV_TRANSFORM, t: 5000, slot: f.slot, value: 1 });
    f.r = base * size;
    const at = (now: number) => ((fr.now = now), houseRadius(fr, view, f) / base);
    expect(at(5000)).toBeCloseTo(1, 6);
    expect(at(5100)).toBeGreaterThan(1.02);
    expect(at(5100)).toBeLessThan(size);
    expect(at(5220)).toBeCloseTo(size, 6);
    Object.assign(event, { t: 9000, value: 0 });
    f.r = base;
    expect([at(9000), at(9220)]).toEqual([expect.closeTo(size, 6), 1]);
    fr.still = true;
    expect(at(9000)).toBe(1);
  });

  it("draws a tail behind a ball only when it moves fast, and none under reduced motion", () => {
    const { view } = play("fl1=thor&fl2=loki");
    const fr = frameOf(view);
    fr.openMs = 0;
    for (const f of view.fighters) f.trailCount = 0;
    const f = view.fighters[0];
    const way = (radii: number) => {
      const cap = f.trail.length / 2;
      for (let k = 0; k < cap; k++) {
        f.trail[2 * k] = f.x - (cap - 1 - k) * radii * f.r;
        f.trail[2 * k + 1] = f.y;
      }
      f.trailHead = 0;
      f.trailCount = cap;
      return record((ctx) => new HouseBodies().drawTrails(ctx, fr, view)).drawn;
    };
    expect(way(0.1)).toEqual([]);
    const [tail, ...more] = way(0.25);
    expect(more).toEqual([]);
    expect(tail.color).toBe(mixColour(fr.inks[0].main, CLIP.ground, 0.6));
    expect(Math.min(...tail.points.map((p) => p[0]))).toBeLessThan(f.x - 2 * f.r);
    fr.endMs = 0; // (the fight is over: the winner drags nothing into the close-up)
    expect(way(0.25)).toEqual([]);
    fr.endMs = -1;
    expect(way(0.25)).toHaveLength(1);
    fr.still = true;
    expect(way(0.25)).toEqual([]);
  });
});

// --- the weapons

/** Points along a compiled path. */
const points = (p: HousePath) => record((ctx) => {
  ctx.beginPath();
  let i = 0;
  const { at } = p;
  for (const op of p.ops) {
    if (op === 0) ctx.moveTo(at[i], at[i + 1]);
    else if (op === 1) ctx.lineTo(at[i], at[i + 1]);
    else if (op === 2) ctx.quadraticCurveTo(at[i], at[i + 1], at[i + 2], at[i + 3]);
    else if (op === 3) ctx.bezierCurveTo(at[i], at[i + 1], at[i + 2], at[i + 3], at[i + 4], at[i + 5]);
    i += [2, 2, 4, 6, 0][op];
  }
  ctx.fill();
}).drawn[0].points;
/** A drawing's outline as a print 64 cells wide: the furthest point up and down in every column of the first four radii. */
const printOf = (parts: readonly HousePart[]) => {
  const up = new Array<number>(64).fill(0);
  const down = new Array<number>(64).fill(0);
  for (const p of parts) {
    const q = points(p);
    for (let i = 0; i < q.length; i++) {
      const [x0, y0] = q[i];
      const [x1, y1] = q[(i + 1) % q.length];
      for (let s = 0; s <= 24; s++) {
        const c = Math.max(0, Math.min(63, Math.floor((64 * (x0 + ((x1 - x0) * s) / 24)) / 4)));
        const y = y0 + ((y1 - y0) * s) / 24;
        up[c] = Math.min(up[c], y);
        down[c] = Math.max(down[c], y);
      }
    }
  }
  return [...up, ...down];
};
/** In how many columns two prints differ (a tenth of a radius is 10 px on a 1080 clip). */
const cells = (p: number[], q: number[]) => p.filter((v, i) => Math.abs(v - q[i]) > 0.1).length;
/** Every weapon of the roster that is swung, with the row it is from. */
const SWUNG = FL_ROSTER.flatMap((r) => r.weapons.map((w) => ({ id: r.id, spec: weaponOf(w), kind: houseSwungOf(weaponOf(w))! })).filter((w) => w.kind));
const KINDS = [...new Set(SWUNG.map((w) => w.kind))];
const HEADS: readonly HouseSwung[] = ["hammer", "mallet", "pan", "chain", "hookchain"];
const HANDS: readonly HouseSwung[] = ["fist", "boot", "claws"];

/** Every held weapon of the roster, and what the painter makes of it at some moment. */
const HELD_ROWS = FL_ROSTER.flatMap((r) => r.weapons.map((w) => ({ id: r.id, spec: weaponOf(w), kind: houseHeldOf(weaponOf(w))! })).filter((w) => w.kind));
const HELD_KINDS: HouseHeld[] = [...new Set<HouseHeld>([...HELD_ROWS.map((w) => w.kind), "nocked", "charge", "flare"])];

describe("a fighter's held weapon (houseWeapons.ts)", () => {
  it("is swung, held or in orbit: every weapon of the roster is one of the three", () => {
    for (const r of FL_ROSTER)
      for (const w of r.weapons) {
        const spec = weaponOf(w);
        expect([houseSwungOf(spec) !== null, houseHeldOf(spec) !== null, spec.kind === "cards"].filter(Boolean), `${r.id} ${spec.kind}`).toHaveLength(1);
      }
    expect([...HELD_KINDS].sort()).toEqual(["balloon", "bolt", "book", "bow", "cannon", "charge", "coil", "cup", "ember", "flare", "hoop", "ice", "lens", "maw", "minigun", "nocked", "palm", "pistol", "portal", "rifle", "shield", "shotgun", "spool", "staff", "wand"]);
    expect([houseHeldOf({ kind: "sword" }), houseHeldOf({ kind: "cards" }), houseHeldOf({ kind: "gun" })]).toEqual([null, null, "pistol"]);
  });

  it("has three outlines too, leaves the ball at its rim and is as large as the hand of a clip can show", () => {
    for (const kind of HELD_KINDS) {
      // (the hand a bomb lies in is the one without forms: the bomb has them)
      if (kind === "cup") continue;
      const [a, b, c] = [1, 2, 3].map((form) => printOf(houseHeld(kind, form)));
      expect(Math.min(cells(a, b), cells(b, c), cells(a, c)), kind).toBeGreaterThanOrEqual(4);
      for (const form of [1, 2, 3]) {
        const at = houseHeld(kind, form).flatMap((p) => points(p));
        const far = Math.max(...at.map((p) => p[0]));
        expect([far > 1.9 || kind === "shield", far < 3.5], `${kind} ${form} ${far}`).toEqual([true, true]);
        for (const [x, y] of at) expect(Math.hypot(x, y), `${kind} ${form}`).toBeGreaterThan(0.6);
      }
    }
  });

  it("covers the arc a shield blocks, with its edge past the ball", () => {
    for (const form of [1, 2, 3]) {
      const face = houseHeld("shield", form).flatMap((p) => points(p)).filter(([x, y]) => Math.hypot(x, y) < 1.9);
      expect(Math.max(...face.map(([x, y]) => Math.atan2(y, x)))).toBeGreaterThan((FL_SHIELD_ARC_DEG * Math.PI) / 180);
      expect(Math.min(...face.map(([x, y]) => Math.hypot(x, y)))).toBeGreaterThan(1.1);
    }
  });

  const held = (id: string, set?: (f: FlFighter, fr: FlFrame) => void) => {
    const { view } = play(`fl1=${id}&fl2=${id === "loki" ? "thor" : "loki"}`);
    const f = view.fighters[0];
    const fr = frameOf(view);
    const shots: { shape: string; pr: number; d: number; alpha: number }[] = [];
    fr.shot = (_ctx, shape, pr, _color, _f, x, y, _angle, alpha) => void shots.push({ shape, pr: pr / f.r, d: Math.hypot(x - f.x, y - f.y) / f.r, alpha });
    f.weapons[0].cd = 0;
    set?.(f, fr);
    if (f.weapons[0].thrown >= 0) view.projectiles[f.weapons[0].thrown].active = true; // (thrown: it is in the air)
    const w = weapons();
    const { drawn } = record((ctx) => {
      w.drawWeapons(ctx, fr, view, f, f.x, f.y);
      w.drawShields(ctx, fr, view, f, f.x, f.y);
    });
    const at = fills(drawn).flatMap((d) => d.points.map(([x, y]) => [(x - f.x) / f.r, (y - f.y) / f.r]));
    return { f, drawn, at, shots, colors: new Set(fills(drawn).map((d) => d.color)) };
  };

  it("in orbit is the very shot it will be, at the distance the rules cut at, as many as are loaded, and all of them on the last frame", () => {
    const orbit = held("loki", (f) => Object.assign(f, { form: 3, reachK: 1.3, sizeK: 2.08 }));
    const s = orbit.f.weapons[0].spec;
    expect(orbit.shots).toHaveLength(orbit.f.weapons[0].loaded);
    for (const shot of orbit.shots) {
      expect([shot.shape, shot.alpha]).toEqual(["dagger", 1]);
      expect(shot.d).toBeCloseTo(s.reach * 1.3, 6);
      // (it stays inside the disc it cuts with)
      expect(shot.pr).toBeLessThanOrEqual(s.size * 2.08);
      expect(shot.pr).toBeGreaterThan(s.size);
    }
    expect(held("loki", (f) => (f.weapons[0].loaded = 1)).shots).toHaveLength(1);
    expect(held("loki", (f) => (f.weapons[0].loaded = 0)).shots).toEqual([]);
    expect(held("loki", (f, fr) => ((f.weapons[0].loaded = 1), (fr.endMs = 900))).shots).toHaveLength(s.count);
    expect(held("loki", (f, fr) => (f.disarmedUntil = fr.now + 500)).shots[0].alpha).toBe(0.35);
  });

  it("breathes a flat flame inside the rules' reach and their cone, and none between two breaths", () => {
    for (const id of ["bowser", "zuko", "daenerys", "charizard", "bakugo"])
      for (const [form, reachK] of [[1, 1], [2, 1.15], [3, 1.3]]) {
        const on = held(id, (f, fr) => {
          Object.assign(f, { form, reachK, sizeK: 1.3 });
          Object.assign(f.weapons[0], { angle: 0, inhaleUntil: fr.now - 200, onUntil: fr.now + 200 });
        });
        const s = on.f.weapons[0].spec;
        const flame = fills(on.drawn).filter((d) => d.color === CLIP.vermilion || d.color === CLIP.amber);
        expect(flame, id).toHaveLength(2);
        let far = 0;
        for (const [x, y] of flame.flatMap((d) => d.points)) {
          const [dx, dy] = [(x - on.f.x) / on.f.r, (y - on.f.y) / on.f.r];
          far = Math.max(far, Math.hypot(dx, dy));
          expect(Math.abs(Math.atan2(dy, dx)), `${id} ${form}`).toBeLessThan((0.5 * s.spread * Math.PI) / 180);
        }
        expect(far, `${id} ${form}`).toBeLessThanOrEqual(1 + s.reach * reachK);
        expect(far, `${id} ${form}`).toBeGreaterThan(0.9 * (1 + s.reach * reachK));
        expect(held(id).colors.has(CLIP.vermilion), id).toBe(false);
      }
  });

  it("shows what it does: a bomb gone from the hand, a bow without its arrow, a zap to where it lands, a beam's aim, a shield spent or thrown", () => {
    expect(held("peely").shots.map((s) => s.shape)).toEqual(["grenade"]);
    expect(held("peely", (f) => (f.weapons[0].cd = f.weapons[0].spec.cooldown)).shots).toEqual([]);
    // (a bomb of the last form is still smaller than the ball)
    expect(held("peely", (f) => Object.assign(f, { form: 3, shotK: 2.56 })).shots[0].pr).toBeLessThan(0.7);
    const arrow = held("legolas").drawn.length;
    expect(held("legolas", (f) => (f.weapons[0].cd = f.weapons[0].spec.cooldown)).drawn.length).toBeLessThan(arrow);
    const zap = held("raiden", (f, fr) => Object.assign(f.weapons[0], { zapMs: fr.now - 40, zapAngle: 0, zapX: f.x + 5 * f.r, zapY: f.y }));
    expect(Math.max(...zap.at.map((p) => p[0]))).toBeCloseTo(5, 6);
    const aim = held("superman", (f, fr) => Object.assign(f.weapons[0], { glintUntil: fr.now + 50, glintX: f.x, glintY: f.y + 7 * f.r }));
    expect(Math.max(...aim.at.map((p) => p[1]))).toBeCloseTo(7, 6);
    expect(held("captainamerica").colors.has(CLIP.bone)).toBe(true);
    expect(held("captainamerica", (f, fr) => (f.weapons[0].guardUntil = fr.now + 500)).colors.has(CLIP.bone)).toBe(false);
    expect(held("captainamerica", (f) => (f.weapons[0].thrown = 0)).drawn).toEqual([]);
  });

  it("changes its form in 220 ms: from smaller, 8 % past its size and back, in one step under reduced motion", () => {
    const { view } = play("fl1=link&fl2=loki");
    const f = view.fighters[0];
    const fr = frameOf(view);
    const w = weapons();
    f.weapons[0].angle = 0;
    const far = (form: 1 | 2 | 3, since: number) => {
      f.form = form;
      f.formMs = fr.now - since;
      const { drawn } = record((ctx) => w.drawWeapons(ctx, fr, view, f, f.x, f.y));
      return (Math.max(...fills(drawn).flatMap((d) => d.points.map((p) => p[0]))) - f.x) / f.r;
    };
    const full = 1 + f.weapons[0].spec.reach;
    const share = (since: number) => (far(2, since) - 0.8) / (full - 0.8);
    expect(share(0)).toBeCloseTo(HOUSE_FORM.from, 6);
    const way = Array.from({ length: 23 }, (_, i) => share(10 * i));
    expect(Math.max(...way)).toBeLessThanOrEqual(HOUSE_FORM.past + 1e-9);
    expect(Math.max(...way)).toBeGreaterThan(HOUSE_FORM.past - 0.005);
    expect(share(220)).toBeCloseTo(1, 6);
    expect(share(5000)).toBeCloseTo(1, 6);
    // (the first form was never grown into; no form change at all is `formMs` -Infinity)
    expect(far(1, 50)).toBeCloseTo(full, 6);
    fr.still = true;
    expect(share(50)).toBeCloseTo(1, 6);
  });

  it("is on the still of the studio's panel: body, mark, crest and weapon inside the square, the same every time, in the row's own colours", () => {
    for (const r of FL_ROSTER) {
      const still = () => record((ctx) => drawFighterStill(ctx, r, 100));
      const { drawn, calls, ctx } = still();
      const at = fills(drawn).flatMap((d) => d.points);
      expect([Math.min(...at.map((p) => p[0])) >= 0, Math.min(...at.map((p) => p[1])) >= 0, Math.max(...at.map((p) => p[0])) <= 100, Math.max(...at.map((p) => p[1])) <= 100], r.id).toEqual([true, true, true, true]);
      expect(still().drawn, r.id).toEqual(drawn);
      const main = pigment(r.body);
      const bare = record((c) => drawFighterStill(c, { ...r, weapons: [] }, 100)).drawn;
      expect(bare.map((d) => d.color), r.id).toContain(main);
      expect(drawn.length, r.id).toBeGreaterThan(bare.length + 1);
      expect(calls.filter((c) => /gradient|pattern|drawImage/i.test(c.name)), r.id).toEqual([]);
      expect([ctx.shadowBlur, ctx.globalAlpha], r.id).toEqual([0, 1]);
    }
  });

  it("keeps a made-up fighter's still inside its square too, whatever orbits it or lies in its hand, and a ring keeps its hole", () => {
    const row = FL_ROSTER.find((r) => r.id === "loki")!;
    for (const kind of ["cards", "bomb"] as const)
      for (const shape of ["fireball", "orb", "portal", "rocket", "bullet", "car", "jaws", "lasso", "boulder", "arrow", "dagger", "grenade"] as const) {
        const { drawn } = record((ctx) => drawFighterStill(ctx, { ...row, weapons: [{ ...row.weapons[0], kind, shape }] }, 100));
        const at = fills(drawn).flatMap((d) => d.points).flat();
        expect([Math.min(...at) >= 0, Math.max(...at) <= 100], `${kind} ${shape}`).toEqual([true, true]);
      }
    // (every part has its edge as a line; a ring is a line itself, and no disc)
    const strokes = (weapons: FlFighterRow["weapons"]) => record((ctx) => drawFighterStill(ctx, { ...row, weapons }, 100)).calls.filter((c) => c.name === "stroke").length;
    const { parts } = thingOf("portal", 1);
    const rings = parts.filter((p) => p.kind === "ring" && p.at[3] > 0).length;
    expect(rings).toBeGreaterThan(0);
    expect(strokes([{ ...row.weapons[0], kind: "cards", shape: "portal" }]) - strokes([])).toBe(3 * (parts.length + rings));
  });

  it("keeps a held weapon in the hand while a giant hit is loaded: larger, not further away", () => {
    // (along the aim: where its drawing begins stays, where it ends moves out; a bomb's hand is seen while it is empty)
    const along = (id: string, giantLeft: number) => held(id, (f) => (f.weapons.forEach((w) => Object.assign(w, { angle: 0, cd: w.spec.kind === "bomb" ? w.spec.cooldown : 0 })), (f.giantLeft = giantLeft))).at.map(([x]) => x);
    for (const { id, kind } of HELD_ROWS.filter((w, i) => HELD_ROWS.findIndex((q) => q.kind === w.kind) === i)) {
      const [plain, giant] = [along(id, 0), along(id, 1)];
      expect(Math.min(...giant), `${id} ${kind}`).toBeLessThan(Math.min(...plain) + 0.02);
      expect(Math.max(...giant), `${id} ${kind}`).toBeGreaterThan(Math.max(...plain) + 0.1);
    }
  });

  it("stands beside a raised one: a fighter's weapons keep apart on the first frame, and none jumps where the opening ends", () => {
    const turned = (a: number, b: number) => Math.abs(a - b - 2 * Math.PI * Math.round((a - b) / (2 * Math.PI)));
    // (the opening as spec 7 has it: raised, pulled back, down to the first weapon's own angle)
    const pose = (t: number, own: number, left: boolean) => {
      if (t >= HOUSE_POSE.downTo) return NaN;
      const up = (left ? -1.35 : -1.79) + (left ? -0.3 : 0.3) * Math.min(1, t / HOUSE_POSE.downFrom);
      const d = Math.max(0, (t - HOUSE_POSE.downFrom) / (HOUSE_POSE.downTo - HOUSE_POSE.downFrom));
      const way = up - own;
      return own + (way - 2 * Math.PI * Math.round(way / (2 * Math.PI))) * (1 - d * d * (3 - 2 * d));
    };
    const rows = FL_ROSTER.filter((r) => r.weapons.length > 1 || ["cards", "fists"].includes(r.weapons[0].kind));
    expect(rows.filter((r) => r.weapons.length > 1).length).toBeGreaterThan(8);
    for (const r of rows)
      for (const slot of [0, 1]) {
        const other = r.id === "loki" ? "thor" : "loki";
        const { view } = play(slot ? `fl1=${other}&fl2=${r.id}` : `fl1=${r.id}&fl2=${other}`);
        const f = view.fighters[slot];
        const fr = frameOf(view);
        // (each weapon at an angle of its own, the ball on its way: what the rules have at the end of the opening)
        f.weapons.forEach((w, i) => Object.assign(w, { angle: 0.4 + 2.6 * i, orbit: 0.9 }));
        [f.vx, f.vy] = [3, 2];
        /** The angle each weapon is drawn at `t` ms into the match: by the turns its painter makes, the hands of a pair left out. */
        const angles = (t: number) => {
          fr.now = fr.openMs = t;
          fr.pose[f.slot] = pose(t, f.weapons[0].angle, f.x < view.field!.cx);
          const at: number[] = [];
          fr.shot = (_ctx, _shape, _pr, _color, _f, x, y) => void at.push(Math.atan2(y - f.y, x - f.x));
          const w = weapons();
          const { calls } = record((ctx) => {
            w.drawWeapons(ctx, fr, view, f, f.x, f.y);
            w.drawShields(ctx, fr, view, f, f.x, f.y);
          });
          return [...calls.filter((c) => c.name === "rotate").map((c) => c.args[0] as number), ...at];
        };
        const first = angles(0);
        // (a ball's own point looks at the foe: raised it would stand behind the crest)
        if (houseSwungOf(f.weapons[0].spec) === "nose") expect(first, r.id).toEqual([f.weapons[0].angle]);
        first.forEach((a, i) => first.slice(i + 1).forEach((b) => expect(turned(a, b), `${r.id} ${slot}`).toBeGreaterThan(0.5)));
        const steps = Array.from({ length: 42 }, (_, i) => angles((i * 1000) / 60));
        const orbit = r.weapons[0].kind === "cards" ? (2 * Math.PI) / f.weapons[0].spec.count : 2 * Math.PI;
        steps.slice(1).forEach((now, i) =>
          now.forEach((a, k) => {
            const d = a - steps[i][k];
            expect(Math.abs(d - orbit * Math.round(d / orbit)), `${r.id} ${slot} at ${i}`).toBeLessThan(0.7);
          }),
        );
        const [last, next] = [angles(HOUSE_POSE.downTo - 1), angles(HOUSE_POSE.downTo + 1)];
        next.forEach((a, k) => expect(Math.abs(a - last[k] - orbit * Math.round((a - last[k]) / orbit)), `${r.id} ${slot}`).toBeLessThan(0.01));
        // (and the winner's last swing begins at the rules' angles and ends with its weapons apart)
        const own = angles(5000);
        const finish = (endMs: number, at: number) => {
          fr.endMs = endMs;
          const w = weapons();
          fr.pose[f.slot] = at;
          const { calls } = record((ctx) => (w.drawWeapons(ctx, fr, view, f, f.x, f.y), w.drawShields(ctx, fr, view, f, f.x, f.y)));
          fr.endMs = -1;
          return calls.filter((c) => c.name === "rotate").map((c) => c.args[0] as number);
        };
        finish(HOUSE_POSE.restFrom, f.weapons[0].angle).forEach((a, k) => expect(turned(a, own[k]), `${r.id} ${slot}`).toBeLessThan(1e-9));
        const rest = finish(HOUSE_POSE.restTo, -0.9);
        rest.forEach((a, i) => rest.slice(i + 1).forEach((b) => expect(turned(a, b), `${r.id} ${slot}`).toBeGreaterThan(0.5)));
      }
  });

  it("keeps two weapons apart: a charge between bare hands has no hand of its own, claws leave the aim to a cannon", () => {
    const parts = (id: string) => held(id).drawn.length;
    expect(parts("toothless")).toBeGreaterThan(0);
    const predator = held("predator", (f) => f.weapons.forEach((w) => (w.angle = 0)));
    expect(Math.max(...predator.at.map((p) => p[1]))).toBeGreaterThan(1.2);
  });
});

describe("a fighter's swung weapon (houseWeapons.ts)", () => {
  afterEach(() => endHouse());

  it("compiles its paths: lines, curves and whole circles land where the path says", () => {
    const disc = points(housePath("M-2,1a2,2 0 1 0 4,0a2,2 0 1 0 -4,0Z"));
    for (const [x, y] of disc) expect(Math.hypot(x, y - 1)).toBeCloseTo(2, 2);
    expect(Math.max(...disc.map((p) => p[1]))).toBeCloseTo(3, 2);
    const cap = points(housePath("M0,-1H3A1,1 0 0 1 3,1H0V-1Z"));
    expect(Math.max(...cap.map((p) => p[0]))).toBeCloseTo(4, 2);
  });

  it("has a drawing for every kind, look and shape of the roster that is swung, and leaves the held ones alone", () => {
    expect([...KINDS].sort()).toEqual(["blade", "boot", "chain", "chainsaw", "claws", "fist", "greatsword", "hammer", "hookchain", "katana", "mallet", "nose", "pan", "rapier", "saber", "tail", "trident", "whip"]);
    for (const kind of ["bow", "gun", "shotgun", "wand", "staff", "book", "cards", "fire", "beam", "spark", "web", "ice", "shield", "bomb"]) expect(houseSwungOf({ kind }), kind).toBeNull();
  });

  it("ends exactly where the rules' reach ends: a blade's tip, a head's middle, the front of a fist, at every form and whatever somebody typed", () => {
    for (const { id, spec, kind } of SWUNG) {
      for (const [form, k] of [[1, null], ...FL2_STEPS.map((s, i) => [i + 1, s])] as [number, (typeof FL2_STEPS)[number] | null][])
        for (const typed of [1, 0.2, 3]) {
          const size = spec.size * (k ? k.size * FL2_WIDTH_K : 1);
          const reach = spec.reach * typed * (k ? k.reach : 1);
          const parts = houseSwung(kind, form, HANDS.includes(kind) ? 1 + 1.6 * size : 1 + reach, size);
          const xs = parts.flatMap((p) => points(p).map((q) => q[0]));
          const name = `${id} ${kind} ${form} ${typed}`;
          if (HANDS.includes(kind)) expect(Math.max(...xs), name).toBeCloseTo(1 + 1.6 * size, 4);
          else if (kind === "nose") expect(Math.max(...xs), name).toBeCloseTo([1.6, 1.8, 2][form - 1], 6);
          else if (HEADS.includes(kind)) {
            // (what it hits with is a disc of its size about this middle; the head is what stands out past the handle)
            const head = parts.flatMap((p) => points(p)).filter(([, y]) => Math.abs(y) > 0.4 * size);
            const [from, to] = [Math.min(...head.map((q) => q[0])), Math.max(...head.map((q) => q[0]))];
            if (kind === "chain" || kind === "hookchain") expect([from < 1 + reach, Math.max(...xs) > 1 + reach], name).toEqual([true, true]);
            else expect((from + to) / 2, name).toBeCloseTo(1 + reach, 3);
            expect(Math.max(...head.map((q) => Math.abs(q[1]))), name).toBeGreaterThanOrEqual(0.7 * size);
          } else expect(Math.max(...xs), name).toBeCloseTo(1 + reach, 4);
        }
    }
  });

  it("has three outlines, not one in three sizes: each form differs from the others at the same length and size", () => {
    for (const kind of KINDS) {
      const print = (form: number) => printOf(houseSwung(kind, form, 3, 0.5));
      const [a, b, c] = [print(1), print(2), print(3)];
      expect(Math.min(cells(a, b), cells(b, c), cells(a, c)), kind).toBeGreaterThanOrEqual(4);
    }
  });

  // --- heavy-rules --- (the final review: the mallet flew in other colours than it was swung in)
  it("is the same head in the hand and in the air: a hammer's, a mallet's and a pan's outline and tones, at every form", () => {
    const box = (at: number[][]) => [Math.min, Math.max].flatMap((f) => [f(...at.map((q) => q[0])), f(...at.map((q) => q[1]))]);
    const own = (p: { kind: string; at: readonly number[] }) => (p.kind === "poly" ? p.at.flatMap((v, i) => (i % 2 ? [] : [[v, p.at[i + 1]]])) : [[p.at[0] - p.at[2], p.at[1] - p.at[2]], [p.at[0] + p.at[2], p.at[1] + (p.kind === "half" ? 0 : p.at[2])]]);
    // (0.715: the size a head is drawn for)
    for (const kind of ["hammer", "mallet", "pan"] as const)
      for (const form of [1, 2, 3])
        for (const [inHand, inAir] of [[[0], [LIT]], [[0, 1], [LIT, FAR]]]) { // (the lit half, then both)
          const swung = houseSwung(kind, form, 4, 0.715).filter((p) => inHand.includes(p.tone)).flatMap((p) => points(p)).map(([x, y]) => [x - 4, y]);
          const thrown = thingOf(kind, form).parts.filter((p) => inAir.includes(p.tone)).flatMap(own);
          const [a, b] = [box(swung), box(thrown)];
          a.forEach((v, i) => expect(Math.abs(v - b[i]), `${kind} ${form} ${inAir} ${i}: ${v} ${b[i]}`).toBeLessThan(0.08));
        }
  });

  it("has a blade's named forms: two barbs behind the point, then a notch in the tip and a stud in the guard", () => {
    const form = (f: number) => houseSwung("blade", f, 3.2, 0.5);
    const outline = (f: number) => points(form(f).find((p) => p.tone === 1)!);
    const upper = (f: number) => outline(f).filter(([, y]) => y < -1e-6);
    // a barb: the outline runs back toward the hand once on its way to the point
    const back = (f: number) => upper(f).filter(([x], i, all) => i > 0 && x < all[i - 1][0] - 0.05).length;
    expect([back(1), back(2), back(3)]).toEqual([0, 1, 1]);
    // the tip: a point on the axis, in the third form two points beside it at the same reach
    const tips = (f: number) => outline(f).filter(([x]) => Math.abs(x - 3.2) < 1e-6).map(([, y]) => Math.sign(y));
    expect([tips(1), tips(2), tips(3)]).toEqual([[0], [0], [-1, 1]]);
    expect([1, 2, 3].map((f) => form(f).some((p) => p.tone === 10))).toEqual([false, false, true]);
  });

  // --- heavy-rules --- (the merged look's review: full grown it read as a fish beside its ball)
  it("has a lash that grows out of its ball and runs out to a point, no thorn, two and four along its one side", () => {
    const ends = 3.4;
    for (const f of [1, 2, 3]) {
      const parts = houseSwung("whip", f, ends, 0.5);
      const lash = points(parts.find((p) => p.tone === 10)!);
      expect(Math.min(...lash.map((p) => p[0])), `${f}`).toBeLessThan(0.9); // (inside the ball, which is drawn over it)
      expect(Math.max(...lash.map((p) => p[0]))).toBeCloseTo(ends, 6);
      // thinner and thinner, from under half a ball's radius to nothing
      const breadth = [0.05, 0.35, 0.65, 0.95].map((q) => {
        const x = 0.8 + q * (ends - 0.8);
        const ys = lash.flatMap((p, i) => {
          const o = lash[(i + 1) % lash.length];
          return (p[0] - x) * (o[0] - x) < 0 ? [p[1] + ((o[1] - p[1]) * (x - p[0])) / (o[0] - p[0])] : [];
        });
        return Math.max(...ys) - Math.min(...ys);
      });
      expect(breadth).toEqual([...breadth].sort((a, b) => b - a));
      expect(breadth[0]).toBeLessThan(0.5);
      // the thorns: all on the same side of the lash, none at its end
      const thorns = parts.filter((p) => p.tone === 3).map((p) => points(p)).filter((p) => Math.min(...p.map((q) => q[0])) > 1.24);
      expect(thorns).toHaveLength([0, 2, 4][f - 1]);
      for (const [foot, top, other] of thorns) {
        expect((other[0] - foot[0]) * (top[1] - foot[1]) - (other[1] - foot[1]) * (top[0] - foot[0])).toBeLessThan(0);
        expect(Math.max(foot[0], top[0], other[0])).toBeLessThan(ends - 0.2);
      }
    }
  });

  it("is two flat tones and the grips' colour, its sides changed as it turns away from the light", () => {
    const ink = { main: "#5e82d9", second: "#f2c50e" };
    const tones = houseTones(ink);
    expect(tones.up.slice(0, 4)).toEqual([CLIP.bone, mixColour(ink.main, CLIP.bone, 0.12), mixColour(ink.main, CLIP.ground, 0.62), ink.second]);
    expect(tones.down.slice(0, 4)).toEqual([tones.up[1], tones.up[0], tones.up[2], tones.up[3]]);
    expect([litTones(tones, 0), litTones(tones, Math.PI)]).toEqual([tones.up, tones.down]);
    // at 35 % on the ground
    expect(houseTones(ink, 0.65).up[0]).toBe(mixColour(CLIP.bone, CLIP.ground, 0.65));
  });

  it("is drawn where the hit test has it: a sword's tip, a hammer's head and a fist at full stretch, with the form's growth", () => {
    const shape = { kind: 0, x0: 0, y0: 0, x1: 0, y1: 0, half: 0 } as unknown as Parameters<typeof headShape>[6];
    const far = (query: string, set: (f: FlFighter) => void) => {
      const { view } = play(query);
      const f = view.fighters[0];
      f.form = 3;
      f.reachK = 1.3;
      f.sizeK = 2.08;
      set(f);
      const fr = frameOf(view);
      const { drawn } = record((ctx) => expect(weapons().drawWeapons(ctx, fr, view, f, f.x, f.y)).toBeGreaterThan(0));
      const w = f.weapons[0];
      return { f, w, reach: Math.max(...fills(drawn).flatMap((d) => d.points.map(([x, y]) => (x - f.x) * Math.cos(w.punchT >= 0 ? w.punchAngle : w.angle) + (y - f.y) * Math.sin(w.punchT >= 0 ? w.punchAngle : w.angle)))) };
    };
    const sword = far("fl1=link&fl2=loki", (f) => (f.weapons[0].angle = 0.7));
    bladeShape(0, 0, sword.f.r, 0, sword.w.spec.reach * 1.3, sword.w.spec.size, shape);
    expect(sword.reach).toBeCloseTo((1 + sword.w.spec.reach * 1.3) * sword.f.r, 3);
    const fist = far("fl1=littlemac&fl2=loki", (f) => Object.assign(f.weapons[0], { punchT: 0.08, punchAngle: 2.1, punchSide: 1 }));
    fistShape(0, 0, fist.f.r, 0, fist.w.spec.reach * 1.3, fist.w.spec.size * 2.08, 1, shape);
    expect(fist.reach).toBeCloseTo((1 + 1.6 * fist.w.spec.size * 2.08 + fist.w.spec.reach * 1.3) * fist.f.r, 3);
    // a loaded giant hit is drawn 1.6 times as long
    const giant = far("fl1=link&fl2=loki", (f) => (f.giantLeft = 1));
    expect(giant.reach).toBeCloseTo((1 + giant.w.spec.reach * 1.3 * 1.6) * giant.f.r, 3);
  });

  it("stands faint while its owner is disarmed, leaves the hand while it flies, and leaves one wedge on a wide swing", () => {
    const { view } = play("fl1=thor&fl2=loki");
    const f = view.fighters[0];
    const fr = frameOf(view);
    const lit = () => new Set(fills(record((ctx) => weapons().drawWeapons(ctx, fr, view, f, f.x, f.y)).drawn).map((d) => d.color));
    expect(lit().has(CLIP.bone)).toBe(true);
    f.disarmedUntil = fr.now + 500;
    expect(lit().has(CLIP.bone)).toBe(false);
    expect(lit().has(mixColour(CLIP.bone, CLIP.ground, 0.65))).toBe(true);
    f.disarmedUntil = -1;
    f.weapons[0].thrown = 0;
    view.projectiles[0].active = true;
    expect(record((ctx) => expect(weapons().drawWeapons(ctx, fr, view, f, f.x, f.y)).toBe(0)).drawn).toEqual([]);
    // (a match that is decided puts out what flies: the winner does not stand empty-handed)
    view.projectiles[0].active = false;
    expect(lit().has(CLIP.bone)).toBe(true);
    f.weapons[0].thrown = -1;
    const swing = (perFrame: number) => {
      const next = frameOf(view);
      let last: Drawn[] = [];
      for (let i = 0; i < 25; i++) {
        next.now = next.openMs = 2000 + (i * 1000) / 60;
        f.weapons[0].angle = i * perFrame;
        last = record((ctx) => drawHouseSwings(ctx, next, view)).drawn;
      }
      return last;
    };
    expect(swing(0.01)).toEqual([]);
    const wedge = swing(0.05);
    expect(wedge.map((d) => [d.kind, d.color])).toEqual([["fill", mixColour(fr.inks[0].main, CLIP.ground, 0.62)]]);
  });

  // --- heavy-rules --- (the merged look's review: a sword stood somewhere else from one frame to the next, once or twice a second)
  it("turns to a sweep's start and round after a wall under 45° a frame, but for the frame of its own blow, on which it is where it hit", () => {
    const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
    let jumps = 0;
    let late = 0;
    let n = 0;
    for (const id of ["link", "luke", "cloud", "deadpool", "godzilla", "charizard", "leonardo"])
      for (const foe of ["thor", "hulk"]) {
        const { view, step } = play(`fl1=${id}&fl2=${foe}`, 60);
        const layer = new FightLeagueLayer() as unknown as { begin(v: FightLeagueView, o: unknown): void; fr: FlFrame };
        const o = { dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS };
        const f = view.fighters[0];
        const own = f.weapons.map(() => NaN);
        const drawn = f.weapons.map(() => NaN);
        const behind = f.weapons.map(() => 0);
        let blows = view.blowSerial;
        while (!view.matchOver && view.timeMs < 40000) {
          step(1);
          beginHouse(450, CLIP.bone, CLIP.ground, view.timeMs);
          layer.begin(view, o);
          endHouse();
          f.weapons.forEach((w, i) => {
            if (!f.alive || (w.spec.kind !== "sword" && w.spec.kind !== "tail")) return;
            const now = houseTurned(layer.fr, f, w);
            let hit = false;
            for (let s = blows; s < view.blowSerial; s++) hit ||= view.blows[s % view.blows.length].by === f.slot && (view.blows[s % view.blows.length].src & 7) === w.index;
            const at = `${id} ${foe} ${view.timeMs | 0}`;
            if (hit) expect(now, at).toBe(w.angle);
            // (a blow of two weapons in one step is told by the harder one)
            const met = Array.from({ length: view.blowSerial - blows }, (_, k) => view.blows[(blows + k) % view.blows.length]).some((b) => b.slot === 1);
            if (n++ && !Number.isNaN(drawn[i]) && !hit && !met) expect(Math.abs(wrap(now - drawn[i])), at).toBeLessThan(Math.PI / 4);
            jumps += Number(Math.abs(wrap(w.angle - own[i])) > Math.PI / 4);
            // (it is never long about it)
            behind[i] = now === w.angle ? 0 : behind[i] + 1;
            late = Math.max(late, behind[i]);
            own[i] = w.angle;
            drawn[i] = now;
          });
          blows = view.blowSerial;
        }
      }
    expect(jumps).toBeGreaterThan(100);
    expect(late).toBeLessThanOrEqual(8);
  });

  it("is drawn on its way after a jump, leaves no wedge there, and stands where it was held once the match is decided", () => {
    const { view } = play("fl1=link&fl2=loki");
    const f = view.fighters[0];
    const w = f.weapons[0];
    const fr = frameOf(view);
    const painter = weapons();
    const at = (i: number, angle: number) => {
      fr.now = fr.openMs = 3000 + (i * 1000) / 60;
      w.angle = angle;
      painter.begin(fr, view);
      const wedge = record((ctx) => drawHouseSwings(ctx, fr, view)).drawn.length;
      const tip = fills(record((ctx) => painter.drawWeapons(ctx, fr, view, f, f.x, f.y)).drawn).flatMap((d) => d.points).reduce((a, b) => (Math.hypot(a[0] - f.x, a[1] - f.y) > Math.hypot(b[0] - f.x, b[1] - f.y) ? a : b));
      return { wedge, angle: Math.atan2(tip[1] - f.y, tip[0] - f.x) };
    };
    w.sweepT = 0.2;
    for (let i = 0; i < 15; i++) expect(at(i, 0).angle).toBeCloseTo(0, 6);
    // (the short way round: down through the angles below 0)
    const way = [15, 16, 17, 18, 19].map((i) => at(i, 4.6));
    const to = 4.6 - 2 * Math.PI;
    way.slice(0, 4).forEach((v, i) => expect(v.angle).toBeCloseTo((to * (i + 1)) / 4, 5));
    expect(way[4].angle).toBeCloseTo(to, 6);
    expect(way.map((v) => v.wedge)).toEqual([0, 0, 0, 0, 0]);
    at(20, 4.6 + 1.6);
    const held = at(21, 4.6 + 1.6).angle;
    view.matchOver = true;
    expect([22, 23, 30].map((i) => at(i, 4.6 + 1.6).angle)).toEqual([held, held, held].map((a) => expect.closeTo(a, 6)));
    view.matchOver = false;
    // (a jump back in time: a new take)
    expect(at(2, 1).angle).toBeCloseTo(1, 6);
  });

  it("is on the picture of every fighter of the roster, and a frame of it makes no gradient, no shadow and nothing see-through", () => {
    for (const r of FL_ROSTER) {
      const { view, step } = play(`fl1=${r.id}&fl2=${r.id === "loki" ? "thor" : "loki"}`);
      step(8);
      const layer = new FightLeagueLayer();
      const { ctx } = fakeCanvas(450, 450);
      const g = ctx as unknown as CanvasRenderingContext2D;
      beginHouse(450, CLIP.bone, CLIP.ground, view.timeMs);
      const o = { dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS };
      layer.drawStage(g, view, o);
      layer.drawBodies(g, view, o);
      endHouse();
      // (what orbits is drawn by the shots' painter, which has sprites here that Node cannot make: `drawOrbit()` counts it all the same)
      expect(layer.weaponsDrawn, r.id).toBeGreaterThanOrEqual(r.weapons.length);
      expect(ctx.calls.filter((c) => /gradient|pattern/i.test(c.name)), r.id).toEqual([]);
      expect(ctx.shadowBlur, r.id).toBe(0);
    }
  });

  it("reads no clock, no random number, no blur and no shadow", () => {
    for (const file of ["houseColour.ts", "houseBodies.ts", "houseWeapons.ts"]) {
      const code = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/fightLeague", file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code, file).not.toMatch(/Math\.random|Date\.|new Date|performance\.|Gradient|shadow|filter =|globalComposite/);
    }
  });
});

describe("the heavy rules in every other look (weapons.ts, bodies.ts)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const FACTORS = [1, 2, 3].map((form) => ({ form: form as 1 | 2 | 3, reachK: FL2_STEPS[form - 1].reach, sizeK: 1.3 * FL2_STEPS[form - 1].size, shotK: 1.6 * FL2_STEPS[form - 1].size }));
  const CARDS = FL_ROSTER.find((r) => r.weapons[0].kind === "cards")!.id;
  /** The first fighter of `query`, its first weapon along x, and the old painter over sprite canvases that record. */
  const old = (query: string) => {
    vi.stubGlobal("document", { createElement: () => fakeCanvas(8, 8) });
    const { view } = play(query);
    const f = view.fighters[0];
    f.weapons[0].angle = 0;
    f.weapons[0].orbit = 0;
    const fr = frameOf(view);
    const shots: { x: number; pr: number }[] = [];
    fr.shot = (_ctx, _shape, pr, _color, _f, x) => void shots.push({ x: (x - f.x) / f.r, pr: pr / f.r });
    const painter = new FlWeaponsPainter();
    painter.begin(view, 2);
    return { view, f, fr, shots, painter };
  };

  it("draws a held weapon as far and as large as the form is played, and the first form's again when it comes back", () => {
    // (how far from its own axis a sprite's outlines go)
    const tall = (s: { canvas: unknown }) => Math.max(...(s.canvas as ReturnType<typeof fakeCanvas>).getContext("2d")!.calls.filter((c) => c.name === "moveTo" || c.name === "lineTo").map((c) => Math.abs(c.args[1] as number)));
    for (const id of ["link", "thor", "godzilla"]) {
      const { f, painter } = old(`fl1=${id}&fl2=loki`);
      const w = f.weapons.find((x) => x.spec.kind === "sword" || x.spec.kind === "hammer" || x.spec.kind === "tail")!;
      const first = painter.heldSprite(f, w)!;
      const ends = FACTORS.map((k) => {
        Object.assign(f, k);
        const s = painter.heldSprite(f, w)!;
        return (s.x0 + s.w) / (1 + w.spec.reach * k.reachK);
      });
      expect(ends[1], id).toBeGreaterThan(0.9);
      const wide = painter.heldSprite(f, w)!;
      expect(wide, id).not.toBe(first);
      expect(tall(wide), id).toBeGreaterThan(1.3 * tall(first));
      // (a portrait is the fighter's emblem: it never grows into the title under it)
      expect(painter.heldSprite(f, w, 0, true), id).toBe(first);
      Object.assign(f, { form: 1, reachK: 1, sizeK: 1, shotK: 1 });
      expect(painter.heldSprite(f, w), id).toBe(first);
    }
  });

  it("draws a fist, a loaded blade and a held bomb where the form's hit test has them", () => {
    for (const k of FACTORS) {
      const fist = old("fl1=saitama&fl2=loki");
      Object.assign(fist.f, k);
      const w = fist.f.weapons[0];
      Object.assign(w, { punchT: 0.08, punchAngle: 0, punchSide: 0 });
      const { calls } = record((ctx) => fist.painter.drawWeapons(ctx, fist.fr, fist.view, fist.f, fist.f.x, fist.f.y));
      const far = Math.max(...calls.filter((c) => c.name === "translate").map((c) => ((c.args[0] as number) - fist.f.x) / fist.f.r));
      expect(far).toBeCloseTo(1 + 0.6 * w.spec.size * k.sizeK + w.spec.reach * k.reachK, 1);

      const cards = old(`fl1=${CARDS}&fl2=loki`);
      Object.assign(cards.f, k);
      const c = cards.f.weapons[0];
      Object.assign(c, { loaded: c.spec.count, orbit: 0 });
      record((ctx) => cards.painter.drawWeapons(ctx, cards.fr, cards.view, cards.f, cards.f.x, cards.f.y));
      expect(cards.shots[0].x).toBeCloseTo(c.spec.reach * k.reachK, 6);
      expect(cards.shots[0].pr).toBeCloseTo(c.spec.size * k.sizeK, 6);
      const bomb = old("fl1=peely&fl2=loki");
      Object.assign(bomb.f, k);
      record((ctx) => bomb.painter.drawWeapons(ctx, bomb.fr, bomb.view, bomb.f, bomb.f.x, bomb.f.y));
      expect(bomb.shots[0].pr).toBeCloseTo(bomb.f.weapons[0].spec.size * k.shotK, 6);
    }
  });

  it("has no opener pose: a disc stands round while the classic opener would breathe it", () => {
    const { view, f, fr } = old("fl1=thor&fl2=loki&theme=noir");
    fr.openerAge = 1200;
    const disc = (rules: "classic" | "heavy") => {
      view.rules = rules;
      const painter = new FlBodiesPainter() as unknown as { drawDisc(...a: unknown[]): void };
      return record((ctx) => painter.drawDisc(ctx, fr, view, f, f.x, f.y, f.r, 1, -1)).calls.map((c) => c.name);
    };
    expect(disc("classic")).toContain("ellipse");
    expect(disc("heavy")).not.toContain("ellipse");
  });
});
