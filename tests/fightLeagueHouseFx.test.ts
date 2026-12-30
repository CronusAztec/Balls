/**
 * --- heavy-rules --- How a blow reads in the house look (the theme "plate"; fightLeague/houseFx.ts and houseProjectiles.ts):
 * the chips, the wedges, the one damage number, the cracks, the bending wall and the shots. The painters are asked one by one, on a
 * fake canvas that notes every shape filled with its points and its colour; then whole fights are drawn against the budgets of
 * tests/fightLeagueFx.test.ts. The old looks' own effects stay with that file.
 */
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FIGHT_LEAGUE_LABELS, FightLeagueLayer, type FightLeagueRenderOptions } from "@/components/simulator/fightLeagueRenderer";
import type { FlFrame } from "@/components/simulator/fightLeague/frame";
import { HOUSE_BEND, HOUSE_CHIP_MS, HOUSE_CRACKS, HOUSE_NUMBER_MS, HOUSE_WEDGE_MS, designPx, houseNumberPx, houseNumberText, type HouseFx } from "@/components/simulator/fightLeague/houseFx";
import type { HouseProjectiles } from "@/components/simulator/fightLeague/houseProjectiles";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { CLIP, clipMix } from "@/lib/clipLook";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { EV_BLOCK, EV_CLASH, EV_POP, EV_RIM, EV_SLAM, FL_BLOW_CAP, FL_EVENT_CAP, PK_ABILITY, PK_BOMB, PK_CARD, PK_HAMMER, PK_SHOT, flBombHeight, type FightLeagueView, type FlFighter, type FlProjectile } from "@/lib/physics/modes/fightLeague";
import { FL_SHAPES, FL_SUMMON_SHAPES, type FlShape } from "@/lib/physics/modes/fightLeagueRoster";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { fakeCanvas, fakeDocument, type FakeContext } from "./fakeCanvas";
import { PROBE_STEP } from "./flProbes";

const PLATE = "mode=fightLeague&rwalls=0&cc=%23e9e7e0&bc=%23ff5a36&bc2=%236b93ff&lc=%23e9e7e0&theme=plate&bg1=%230b0b0d&bg2=%230b0b0d&trc=%23ff5a36%2C%23ff5a36&hk=1";
const HEAVY = `${PLATE}&flRu=heavy&fl1=thor&fl2=loki&flHp=140&r=12`;

afterEach(() => {
  endHouse();
  vi.unstubAllGlobals();
});

interface Drawn {
  kind: "fill" | "stroke" | "text" | "edge" | "image";
  points: [number, number][];
  /** How many closed shapes the path held. */
  shapes: number;
  colour: unknown;
  alpha: number;
  width: number;
  text: string;
  font: string;
}

/** A fake context that notes what is painted: every path's points in world px (translate, scale and rotate followed), its colour and alpha. */
function recorder(): { ctx: FakeContext; g: CanvasRenderingContext2D; drawn: Drawn[] } {
  const ctx = fakeCanvas(450, 450).ctx;
  const drawn: Drawn[] = [];
  let m = [1, 0, 0, 1, 0, 0];
  const stack: { m: number[]; s: Record<string, unknown> }[] = [];
  let points: [number, number][] = [];
  let shapes = 0;
  const KEYS = ["fillStyle", "strokeStyle", "globalAlpha", "lineWidth", "font", "textAlign", "textBaseline", "lineCap", "lineJoin"];
  const at = (x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const wrap = (name: string, body: (...a: never[]) => void) => {
    const own = ctx[name] as (...a: unknown[]) => unknown;
    ctx[name] = (...a: unknown[]) => {
      own(...a);
      body(...(a as never[]));
    };
  };
  const note = (kind: Drawn["kind"], colour: unknown, text = "") =>
    drawn.push({ kind, points: kind === "text" || kind === "edge" ? [at(0, 0)] : points.slice(), shapes, colour, alpha: ctx.globalAlpha, width: ctx.lineWidth * Math.hypot(m[0], m[1]), text, font: ctx.font });
  wrap("save", () => stack.push({ m: m.slice(), s: Object.fromEntries(KEYS.map((k) => [k, ctx[k]])) }));
  wrap("restore", () => {
    const top = stack.pop();
    if (!top) return;
    m = top.m;
    Object.assign(ctx, top.s);
  });
  wrap("translate", (x: number, y: number) => {
    [m[4], m[5]] = at(x, y);
  });
  wrap("scale", (x: number, y: number) => {
    m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]];
  });
  wrap("rotate", (a: number) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]];
  });
  wrap("beginPath", () => {
    points = [];
    shapes = 0;
  });
  wrap("closePath", () => void shapes++);
  wrap("moveTo", (x: number, y: number) => void points.push(at(x, y)));
  wrap("lineTo", (x: number, y: number) => void points.push(at(x, y)));
  wrap("arc", (x: number, y: number, r: number) => {
    points.push(at(x - r, y), at(x + r, y), at(x, y - r), at(x, y + r));
  });
  wrap("rect", (x: number, y: number, w: number, h: number) => {
    points.push(at(x, y), at(x + w, y + h));
    shapes++;
  });
  wrap("fill", () => note("fill", ctx.fillStyle));
  wrap("stroke", () => note("stroke", ctx.strokeStyle));
  wrap("drawImage", () => note("image", ""));
  wrap("fillText", (text: string) => note("text", ctx.fillStyle, text));
  wrap("strokeText", (text: string) => note("edge", ctx.strokeStyle, text));
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}

type Inner = { begin(view: FightLeagueView, o: FightLeagueRenderOptions): void; fr: FlFrame; houseFx: HouseFx; houseShots: HouseProjectiles; frameKey: string };
const options = (o: Partial<FightLeagueRenderOptions> = {}): FightLeagueRenderOptions => ({ dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS, ...o });

const engineOf = (query: string, seed: number): PhysicsEngine => {
  const s = settingsFromSearchParams(new URLSearchParams(query));
  return createEngineForSettings(physicsConfigOfSettings(s, { width: 450, height: 450 }), "fightLeague", modeSettingsOfSettings(s), seed);
};
const step = (engine: PhysicsEngine) => {
  engine.update(PROBE_STEP, 0);
  engine.consumeSoundEvents();
};

/** A heavy fight stopped 0.9 s in with nothing on its rings: a stage for blows of the test's own. */
function stage(query = HEAVY, still = false) {
  vi.stubGlobal("document", fakeDocument());
  const engine = engineOf(query, 3);
  const view = engine.getFightLeagueView();
  while (view.timeMs < 900) step(engine);
  for (const b of view.blows) Object.assign(b, { step: -1, t: -Infinity, slot: -1, ko: 0 });
  for (const e of view.events) Object.assign(e, { kind: 0, t: -Infinity });
  view.blowSerial = view.eventSerial = 0;
  const layer = new FightLeagueLayer();
  const inner = layer as unknown as Inner;
  const opts = options({ reducedMotion: still });
  /** The painters' part of the frame `ms` on. */
  const at = (ms: number, part: "drawFloor" | "drawChips" | "drawNumbers") => {
    const real = view.timeMs;
    view.timeMs = real + ms;
    beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
    inner.frameKey = ""; // (the test's own blows come with no step of the engine)
    inner.begin(view, opts);
    const rec = recorder();
    if (part === "drawNumbers") inner.houseFx.drawNumbers(rec.g, inner.fr, view, opts.labels);
    else inner.houseFx[part](rec.g, inner.fr, view);
    endHouse();
    view.timeMs = real;
    return rec.drawn;
  };
  /** The arena's outline `ms` on, from the middle, in px of the design. */
  const wall = (ms: number) => {
    const real = view.timeMs;
    view.timeMs = real + ms;
    beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
    inner.begin(view, opts);
    const rec = recorder();
    const field = view.field!;
    rec.g.beginPath();
    inner.houseFx.wallPath(rec.g, inner.fr, view, field, field.half);
    rec.g.stroke();
    endHouse();
    view.timeMs = real;
    const u = designPx(field);
    return { calls: rec.ctx.calls.map((c) => c.name), points: rec.drawn[0].points.map(([x, y]) => [(x - field.cx) / u, (y - field.cy) / u]) };
  };
  const blow = (share: number, more: Partial<FightLeagueView["blows"][number]> = {}) => {
    const slot = more.slot ?? 1;
    const f = view.fighters[slot];
    const b = view.blows[view.blowSerial % FL_BLOW_CAP];
    Object.assign(b, { step: view.blowSerial, t: view.timeMs, slot, by: 1 - (slot & 1), src: 0, value: share * f.maxHp, share, top: share * f.maxHp, x: f.x, y: f.y, dx: 0.6, dy: 0.8, ko: 0 }, more);
    view.blowSerial++;
    return b;
  };
  const event = (kind: number, more: Record<string, unknown> = {}) => {
    const f = view.fighters[1];
    Object.assign(view.events[view.eventSerial % FL_EVENT_CAP], { kind, t: view.timeMs, x: f.x, y: f.y, x2: 0, y2: 0, value: 0, slot: 1, src: -1, aux: 0, color: "#123456" }, more);
    view.eventSerial++;
  };
  return { engine, view, layer, inner, at, wall, blow, event };
}
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.kind === "fill");
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.kind === "text");
/** The cracks among the floor's shapes: six rays of seven points, which no fan of wedges has. */
const cracks = (drawn: Drawn[]) => fills(drawn).filter((d) => d.points.length === 42);
const same = (a: Drawn[], b: Drawn[]) => expect(a.map((d) => d.points)).toEqual(b.map((d) => d.points));

describe("the chips and the wedges of a blow", () => {
  it("are two chips for 140 ms under 8 %, three for 200 ms from there, and from 12 % six wedges behind the bodies for 340 ms, all in the victim's colour", () => {
    const seen: number[][] = [];
    for (const share of [0.03, 0.079, 0.08, 0.119, 0.12, 0.3]) {
      const s = stage();
      s.blow(share);
      const chips = fills(s.at(0, "drawChips"));
      const wedges = fills(s.at(0, "drawFloor")).filter((d) => d.points.length < 42);
      const last = (part: "drawChips" | "drawFloor") => {
        let ms = 0;
        while (s.at(ms, part).some((d) => d.points.length < 42)) ms += 10;
        return ms;
      };
      seen.push([share, chips[0].shapes, wedges[0]?.shapes ?? 0]);
      for (const d of [...chips, ...wedges]) expect([d.colour, d.alpha]).toEqual([s.inner.fr.inks[1].main, 1]);
      // (a wedge is used up a few ms before its time: its root has caught its tip)
      const light = share < 0.08;
      expect(last("drawChips")).toBeGreaterThan(0.85 * (light ? HOUSE_CHIP_MS.light : HOUSE_CHIP_MS.medium));
      expect(last("drawChips")).toBeLessThanOrEqual(light ? HOUSE_CHIP_MS.light : HOUSE_CHIP_MS.medium);
      if (wedges.length > 0) expect(last("drawFloor")).toBeGreaterThan(0.85 * HOUSE_WEDGE_MS);
      expect(last("drawFloor")).toBeLessThanOrEqual(HOUSE_WEDGE_MS);
    }
    expect(seen).toEqual([[0.03, 2, 0], [0.079, 2, 0], [0.08, 3, 0], [0.119, 3, 0], [0.12, 3, 6], [0.3, 3, 6]]);
  });

  it("stand open on the frame of the blow, which a stop holds: past the victim's disc on both sides", () => {
    const s = stage();
    const b = s.blow(0.2);
    const r = s.view.fighters[1].r;
    const out = fills(s.at(0, "drawFloor")).find((d) => d.points.length < 42)!.points.map(([x, y]) => Math.hypot(x - b.x, y - b.y) / r);
    expect(Math.max(...out)).toBeGreaterThan(1.8);
  });

  it("open for the last blow whatever its size, with no chip and no number", () => {
    const s = stage();
    s.blow(0.02, { ko: 2 });
    expect(fills(s.at(0, "drawFloor")).filter((d) => d.points.length < 42).map((d) => d.shapes)).toEqual([6]);
    expect(s.at(0, "drawChips")).toEqual([]);
    expect(s.at(0, "drawNumbers")).toEqual([]);
  });

  it("fly once in a chip's time where the hurt ticks step by step", () => {
    const s = stage();
    const t0 = 140 * Math.ceil(s.view.timeMs / 140);
    s.view.timeMs = t0;
    for (let i = 0; i < 6; i++) s.blow(0.004, { t: t0 + i * PROBE_STEP });
    expect(fills(s.at(6 * PROBE_STEP, "drawChips"))).toHaveLength(1);
    s.blow(0.06, { t: t0 + 6 * PROBE_STEP }); // (a harder one is not lost in it)
    expect(fills(s.at(6 * PROBE_STEP, "drawChips"))).toHaveLength(2);
  });

  it("are four of bone where a shot is blocked or two weapons meet, and five of the owner's where a summoned body goes", () => {
    for (const [kind, shapes] of [[EV_BLOCK, 4], [EV_CLASH, 4], [EV_POP, 5]] as const) {
      const s = stage();
      s.event(kind);
      const [d, ...more] = fills(s.at(40, "drawChips"));
      expect([d.shapes, d.colour, more.length]).toEqual([shapes, kind === EV_POP ? s.inner.fr.inks[1].main : CLIP.bone, 0]);
      expect(s.at(300, "drawChips")).toEqual([]);
      expect(texts(s.at(40, "drawNumbers"))).toEqual([]); // (no word beside them)
    }
  });

  it("show as long under reduced motion, and stand still", () => {
    const s = stage(HEAVY, true);
    s.blow(0.2);
    s.event(EV_BLOCK);
    for (const part of ["drawFloor", "drawChips"] as const) {
      const first = s.at(0, part);
      expect(first.length).toBeGreaterThan(0);
      same(s.at(150, part), first);
    }
    expect(s.at(HOUSE_WEDGE_MS - 1, "drawFloor")).toHaveLength(2);
    expect(s.at(HOUSE_WEDGE_MS, "drawFloor")).toHaveLength(1); // (the crack stays)
  });
});

describe("the cracks in the floor", () => {
  it("open under a blow of 12 % and over, the wider the harder, in the striker's colour 73 % to the ground, and stay", () => {
    const s = stage();
    s.blow(0.119);
    expect(cracks(s.at(0, "drawFloor"))).toEqual([]);
    for (const share of [0.12, 0.3]) s.blow(share);
    const r = s.view.fighters[1].r;
    const { x, y } = s.view.fighters[1];
    const size = (d: Drawn) => Math.max(...d.points.map((p) => Math.hypot(p[0] - x, p[1] - y))) / r;
    const now = cracks(s.at(0, "drawFloor"));
    const then = cracks(s.at(5000, "drawFloor"));
    expect(then.map((d) => [d.colour, d.alpha])).toEqual(Array(2).fill([clipMix(s.inner.fr.inks[0].main, CLIP.ground, 0.73), 1]));
    expect([size(then[0]), size(then[1])]).toEqual([expect.closeTo(1.5 + 3 * 0.12, 1), expect.closeTo(1.5 + 3 * 0.3, 1)]);
    // (half open on the held frame, open after 120 ms)
    expect(size(now[0])).toBeGreaterThan(0.4 * size(then[0]));
    expect(size(now[0])).toBeLessThan(size(then[0]));
    same(cracks(s.at(120, "drawFloor")), then);
  });

  it("are six at most, the oldest gone first, and none is left for the next match", () => {
    const s = stage();
    const xs: number[] = [];
    for (let i = 0; i < 9; i++) {
      const b = s.blow(0.2, { x: s.view.field!.cx + 5 * i, y: s.view.field!.cy });
      xs.push(b.x);
      if (i % 2) s.at(0, "drawFloor"); // (as they come, some two at a time)
    }
    const drawn = cracks(s.at(3000, "drawFloor"));
    expect(drawn).toHaveLength(HOUSE_CRACKS);
    const first = drawn.map((d) => d.points[0][0]);
    expect(first.map((x) => Math.round(x - first[0]))).toEqual([0, 5, 10, 15, 20, 25]);
    expect(Math.abs(first[5] - xs[8])).toBeLessThan(2);
    s.view.matchSerial++;
    for (const b of s.view.blows) Object.assign(b, { step: -1, t: -Infinity, slot: -1, ko: 0 });
    expect(s.at(0, "drawFloor")).toEqual([]);
  });

  it("go between 200 and 520 ms after the last blow", () => {
    const s = stage();
    s.blow(0.2);
    s.at(0, "drawFloor");
    const alpha = (endMs: number) => {
      s.inner.fr.endMs = endMs;
      const rec = recorder();
      s.inner.houseFx.drawFloor(rec.g, s.inner.fr, s.view);
      return cracks(rec.drawn).map((d) => Number(d.alpha.toFixed(2)));
    };
    expect([-1, 0, 200, 360, 519, 520, 4000].map(alpha)).toEqual([[1], [1], [1], [0.5], [0], [], []]);
  });

  it("stand open at once under reduced motion", () => {
    const s = stage(HEAVY, true);
    s.blow(0.2);
    same(cracks(s.at(400, "drawFloor")), cracks(s.at(0, "drawFloor")));
  });
});

describe("the wall", () => {
  const farthest = (points: number[][], round = false) => Math.max(...points.map(([x, y]) => (round ? Math.hypot(x, y) : Math.max(Math.abs(x), Math.abs(y))))) - 468;
  it("is the plain outline while nothing strikes it, and under reduced motion whatever does", () => {
    for (const [query, name] of [[HEAVY, "rect"], [`${HEAVY}&flA=circle`, "arc"]] as const) {
      for (const still of [false, true]) {
        const s = stage(query, still);
        if (still) s.event(EV_SLAM, { x: s.view.field!.cx + s.view.field!.half - 20, y: s.view.field!.cy });
        for (const ms of [0, 30, 200]) expect(s.wall(ms).calls).toEqual(["beginPath", name, "stroke"]);
      }
    }
  });

  it("bends 9 px where a body bounces and 34 px where one is thrown at it, holds its corners and is straight again in 420 ms", () => {
    const bent = (kind: number, blown: boolean, query = HEAVY) => {
      const s = stage(query);
      const field = s.view.field!;
      if (blown) s.blow(0.1, { t: s.view.timeMs - 200 });
      s.event(kind, { x: field.cx + field.half - 20, y: field.cy + 0.3 * field.half });
      s.event(EV_RIM, { x: field.cx + field.half - 20, y: field.cy + 0.3 * field.half }); // (a slam is told beside its bounce: one bend)
      return s;
    };
    for (const [s, size] of [[bent(EV_RIM, false), HOUSE_BEND.bounce], [bent(EV_SLAM, false), HOUSE_BEND.slam], [bent(EV_RIM, true), HOUSE_BEND.slam]] as const) {
      const at = s.wall(30).points;
      expect(farthest(at)).toBeGreaterThan(0.95 * size);
      expect(farthest(at)).toBeLessThanOrEqual(size + 1e-6);
      const top = at.reduce((a, b) => (b[0] > a[0] ? b : a));
      expect(Math.abs(top[1] - 0.3 * 468)).toBeLessThan(30);
      for (const [x, y] of at) if (x < 468 - 1e-6 && Math.abs(y) < 468 - 1e-6) expect(x).toBeCloseTo(-468, 6); // (the other walls stand)
      for (const [x, y] of [[-468, -468], [468, -468], [468, 468], [-468, 468]]) expect(at.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-6)).toBe(true);
      expect(farthest(s.wall(300).points)).toBeLessThan(0.12 * size);
      expect(s.wall(420).calls).toContain("rect");
    }
    const round = bent(EV_SLAM, false, `${HEAVY}&flA=circle`);
    expect(farthest(round.wall(30).points, true)).toBeGreaterThan(0.95 * HOUSE_BEND.slam);
    expect(farthest(round.wall(30).points, true)).toBeLessThanOrEqual(HOUSE_BEND.slam + 1e-6);
  });
});

describe("the damage number", () => {
  it("says the share of the full health from 12 % on, in bone on an edge of the ground, for 700 ms", () => {
    expect([houseNumberText(0.1756), houseNumberText(0.12), houseNumberText(1.4)]).toEqual(["\u221218", "\u221212", "\u2212100"]);
    expect([0.12, 0.3, 0.9].map((share) => Math.round(houseNumberPx(share, 2)))).toEqual([154, 204, 220]);
    expect([0, 0.12, 0.2, 0.9].map((share) => Math.round(houseNumberPx(share, 3)))).toEqual([110, 119, 138, 170]);
    const s = stage();
    s.blow(0.119);
    expect(s.at(0, "drawNumbers")).toEqual([]);
    s.blow(0.18);
    const drawn = s.at(200, "drawNumbers");
    expect(drawn.map((d) => [d.kind, d.text, d.colour])).toEqual([["edge", "\u221218", CLIP.ground], ["text", "\u221218", CLIP.bone]]);
    expect(drawn[1].font).toContain(`${houseNumberPx(0.18, 2) * designPx(s.view.field!)}px`);
    expect([s.at(HOUSE_NUMBER_MS - 1, "drawNumbers").length, s.at(HOUSE_NUMBER_MS, "drawNumbers").length]).toEqual([2, 0]);
  });

  it("stands alone: a newer one takes its place, of two in one step the harder is said", () => {
    const s = stage();
    s.blow(0.2, { t: s.view.timeMs - 100 });
    expect(texts(s.at(0, "drawNumbers")).map((d) => d.text)).toEqual(["\u221220"]);
    s.blow(0.31, { slot: 0 });
    s.blow(0.14, { slot: 1 });
    expect(texts(s.at(0, "drawNumbers")).map((d) => d.text)).toEqual(["\u221231"]);
    s.blow(0.05, { t: s.view.timeMs + 50 }); // (a small one says nothing and takes nothing away)
    expect(texts(s.at(60, "drawNumbers")).map((d) => d.text)).toEqual(["\u221231"]);
  });

  it("keeps its place, and is not said with the numbers off or once the fight is decided", () => {
    const s = stage(HEAVY, true);
    s.blow(0.2);
    const first = s.at(0, "drawNumbers");
    s.view.fighters[1].x += 20;
    same(s.at(400, "drawNumbers"), first);
    s.view.matchOver = true;
    expect(s.at(0, "drawNumbers")).toEqual([]);
    s.view.matchOver = false;
    (s.view.settings as { dmgNumbers: boolean }).dmgNumbers = false;
    expect(s.at(0, "drawNumbers")).toEqual([]);
  });

  it("stands inside the arena and off every body when it comes, in real fights on a square and a round arena, of two and of four", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    let numbers = 0;
    for (const extra of ["", "&flA=circle", "&flM=ffa4&fl3=naruto&fl4=goku"]) {
      const query = `${HEAVY}${extra}`;
      for (const seed of [1, 2, 3, 4]) {
        const engine = engineOf(query, seed);
        const view = engine.getFightLeagueView();
        const layer = new FightLeagueLayer();
        const inner = layer as unknown as Inner;
        const opts = options();
        let said = 0;
        while (!view.finished && view.timeMs < 40_000) {
          step(engine);
          if (view.blowSerial === said) continue;
          // (every blow is made a heavy one: this is about the places a fight offers, not about its rules)
          for (let q = said; q < view.blowSerial; q++) view.blows[q % FL_BLOW_CAP].share = Math.max(0.12 + 0.01 * (q % 30), view.blows[q % FL_BLOW_CAP].share);
          said = view.blowSerial;
          beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
          inner.begin(view, opts);
          const rec = recorder();
          inner.houseFx.drawNumbers(rec.g, inner.fr, view, opts.labels);
          endHouse();
          const all = texts(rec.drawn);
          expect(all.length).toBeLessThanOrEqual(1);
          const newest = view.blows[(view.blowSerial - 1) % FL_BLOW_CAP];
          if (newest.ko === 2 || view.matchOver) continue;
          expect(all.length).toBe(1);
          numbers++;
          const [d] = all;
          const field = view.field!;
          const px = Number(/(\d+(?:\.\d+)?)px/.exec(d.font)![1]);
          const [hw, hh] = [(0.56 * d.text.length * px) / 2, 0.37 * px];
          const [x, y] = d.points[0];
          const label = `${query.slice(-40)} seed ${seed} at ${Math.round(view.timeMs)}`;
          if (field.kind === "circle") expect(Math.hypot(Math.abs(x - field.cx) + hw, Math.abs(y - field.cy) + hh), label).toBeLessThanOrEqual(field.half);
          else expect(Math.max(Math.abs(x - field.cx) + hw, Math.abs(y - field.cy) + hh), label).toBeLessThanOrEqual(field.half);
          for (const f of view.fighters) {
            if (!f.alive) continue;
            const away = Math.hypot(Math.max(0, Math.abs(inner.fr.x(f) - x) - hw), Math.max(0, Math.abs(inner.fr.y(f) - y) - hh));
            expect(away, `${label} ${f.row.id}`).toBeGreaterThanOrEqual(f.r);
          }
        }
      }
    }
    console.log(`${numbers} damage numbers`);
    expect(numbers).toBeGreaterThan(300);
  });
});

describe("the shots in the house look", () => {
  /** A match a second old with an empty air, and one shot put into it by hand. */
  function range(still = false) {
    const s = stage(HEAVY, still);
    for (const p of s.view.projectiles) p.active = false;
    const [f] = s.view.fighters;
    const fly = (p: Partial<FlProjectile>): FlProjectile => {
      const q = s.view.projectiles[0];
      Object.assign(q, { active: true, kind: PK_ABILITY, owner: 0, shape: "orb", x: 200, y: 210, vx: 200, vy: 0, r: 6, weapon: -1, spin: 0, ret: 0, giant: 0, born: s.view.timeMs - 500 }, p);
      return q;
    };
    const drawn = (part: "drawShots" | "drawUnder" = "drawShots") => {
      const rec = recorder();
      const inner = s.layer as unknown as Inner;
      beginHouse(450, "#e9e7e0", "#0b0b0d", s.view.timeMs);
      inner.frameKey = "";
      inner.begin(s.view, options({ reducedMotion: still }));
      const n = inner.houseShots[part](rec.g, inner.fr, s.view);
      endHouse();
      expect(rec.ctx.calls.filter((c) => c.name === "save").length).toBe(rec.ctx.calls.filter((c) => c.name === "restore").length);
      return { drawn: rec.drawn, n };
    };
    const shape = (name: FlShape, pr: number, form: 1 | 2 | 3, angle = 0, x = 0, y = 0) => {
      const rec = recorder();
      const inner = s.layer as unknown as Inner;
      inner.fr.shot(rec.g, name, pr, "#123456", { ...f, slot: f.slot, r: f.r, form } as FlFighter, x, y, angle, 1);
      return rec.drawn;
    };
    s.at(0, "drawFloor");
    return { ...s, f, fly, drawn, shape };
  }
  const outline = (d: Drawn[]) => d.filter((q) => q.kind === "fill").map((q) => q.points.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
  const extent = (d: Drawn[]) => Math.max(...d.filter((q) => q.kind === "fill").flatMap((q) => q.points.map(([x, y]) => Math.hypot(x, y))));

  it("draws every shape at every form, flat, in the look's and its owner's colours, and grows it with its radius alone", () => {
    const t = range();
    const allowed = new Set<unknown>();
    const main = (t.layer as unknown as Inner).fr.inks[0].main;
    const second = (t.layer as unknown as Inner).fr.inks[0].second;
    for (const c of [main, second, CLIP.bone, CLIP.ground, CLIP.amber]) allowed.add(c);
    for (const [a, b, k] of [[main, CLIP.bone, 0.12], [main, CLIP.ground, 0.62], [second, CLIP.ground, 0.45]] as const) allowed.add(clipMix(a, b, k));
    for (const name of FL_SHAPES) {
      const forms = ([1, 2, 3] as const).map((form) => t.shape(name, 5, form));
      for (const d of forms) {
        expect(d.filter((q) => q.kind === "fill").length, name).toBeGreaterThan(0);
        expect(d.every((q) => q.kind === "fill" || (q.kind === "stroke" && q.colour === CLIP.ground)), name).toBe(true);
        for (const q of d) expect(allowed.has(q.colour), `${name} ${String(q.colour)}`).toBe(true);
        expect(extent(d), name).toBeGreaterThan(4);
      }
      expect(extent(t.shape(name, 8, 1)) / extent(forms[0]), name).toBeCloseTo(1.6, 5);
      if (FL_SUMMON_SHAPES.includes(name)) continue;
      // a form shows in the outline, not only in the size
      expect(outline(forms[1]), name).not.toEqual(outline(forms[0]));
      expect(outline(forms[2]), name).not.toEqual(outline(forms[1]));
    }
  });

  it("throws the very object that was in orbit, at the size the hit test has", () => {
    const t = range();
    for (const [name, r] of [["dagger", 5], ["dagger", 8], ["card", 5], ["shuriken", 5], ["batarang", 5]] as const) {
      t.fly({ kind: PK_CARD, shape: name, r, spin: 0.7 });
      const { drawn, n } = t.drawn();
      expect(n).toBe(1);
      const angle = name === "dagger" ? 0 : 0.7;
      const held = t.shape(name, r, 1, angle, 200, 210);
      expect(outline(drawn).slice(-outline(held).length), name).toEqual(outline(held));
    }
    // the weapon itself, turning, whatever the shot's own shape says; and 1.6 times its size when it carries a giant hit
    t.fly({ kind: PK_HAMMER, shape: "hammer", weapon: 0, r: 12, spin: 1.1 });
    expect(outline(t.drawn().drawn)).toEqual(expect.arrayContaining(outline(t.shape("hammer", 12, 1, 1.1, 200, 210))));
    t.fly({ kind: PK_HAMMER, shape: "hammer", weapon: 0, r: 12, spin: 1.1, giant: 2 });
    expect(outline(t.drawn().drawn)).toEqual(expect.arrayContaining(outline(t.shape("hammer", 19.2, 1, 1.1, 200, 210))));
  });

  it("keeps the light above: the halves of a thing swap when it turns over, and a car stays on its wheels", () => {
    const t = range();
    const lit = (d: Drawn[]) => d.filter((q) => q.kind === "fill" && q.colour === CLIP.bone).flatMap((q) => q.points.map((p) => p[1]));
    for (const angle of [0, Math.PI]) expect(Math.min(...lit(t.shape("ice", 5, 1, angle)))).toBeLessThan(-3);
    for (const angle of [0, Math.PI]) expect(Math.max(...lit(t.shape("ice", 5, 1, angle)))).toBeLessThan(0.01);
    for (const angle of [0, Math.PI]) expect(Math.max(...lit(t.shape("car", 5, 1, angle)))).toBeGreaterThan(3);
  });

  it("puts one flat wedge behind a shot, no longer than the way it has flown, and none behind one that hangs in the air", () => {
    const t = range();
    const colour = clipMix((t.layer as unknown as Inner).fr.inks[0].main, CLIP.ground, 0.45);
    const tail = (p: Partial<FlProjectile>) => {
      t.fly(p);
      return t.drawn().drawn.filter((q) => q.colour === colour && q.points.length === 3 && q.shapes === 1);
    };
    const [one, ...more] = tail({ kind: PK_SHOT, shape: "bullet", r: 3, vx: 300 });
    expect(more).toEqual([]);
    expect(one.points[1][0]).toBeCloseTo(200 - 7 * 3, 5);
    expect(tail({ kind: PK_SHOT, shape: "bullet", r: 3, vx: 300, born: t.view.timeMs - 30 })[0].points[1][0]).toBeCloseTo(200 - 9, 5);
    expect(tail({ kind: PK_SHOT, shape: "bullet", r: 3, vx: 5 })).toEqual([]);
    expect(tail({ kind: PK_SHOT, shape: "bullet", r: 3, vx: 300, born: t.view.timeMs + 50 })).toEqual([]);
  });

  it("marks where a bomb comes down on the floor and lifts the bomb over its shadow, under reduced motion too", () => {
    for (const still of [false, true]) {
      const t = range(still);
      const now = t.view.timeMs;
      const p = t.fly({ kind: PK_BOMB, shape: "grenade", x1: 260, y1: 250, splash: 40, lift: 30, flyFrom: now - 200, flyUntil: now + 200, fuseMs: 500, fuseUntil: -1 });
      const main = (t.layer as unknown as Inner).fr.inks[0].main;
      const floor = t.drawn("drawUnder").drawn;
      const rings = floor.filter((q) => q.kind === "stroke" && q.colour === main);
      expect(rings.length).toBe(1);
      expect(rings[0].points[1][0]).toBeCloseTo(300, 5);
      expect(floor.filter((q) => q.kind === "fill" && q.colour === CLIP.hatch)[0].points[0][1]).toBeCloseTo(210, 5);
      expect(flBombHeight(p, now)).toBeCloseTo(30, 5);
      const { drawn, n } = t.drawn();
      expect(n).toBe(1);
      expect(outline(drawn)).toEqual(outline(t.shape("grenade", 6, 1, 0, 200, 180)));
      // the fuse burns: a second ring closes on it
      Object.assign(p, { flyFrom: now - 600, flyUntil: now - 250, fuseUntil: now + 250 });
      const closing = t.drawn("drawUnder").drawn.filter((q) => q.kind === "stroke" && q.colour === main);
      expect(closing.length).toBe(2);
      expect(closing[1].points[1][0] - 260).toBeCloseTo((40 + 6) / 2, 5);
    }
  });
});

describe("a whole fight in the house look", () => {
  for (const [name, query, reducedMotion] of [
    ["a heavy duel", HEAVY, false],
    ["a classic duel", `${PLATE}&fl1=goku&fl2=naruto`, false],
    ["bombs and a bow, reduced motion", `${PLATE}&flRu=heavy&fl1=peely&fl2=bugsbunny&fl3=legolas&fl4=joker&flM=ffa4&flHp=140&r=12`, true],
    ["four at once, reduced motion", `${HEAVY}&flM=ffa4&fl3=ironman&fl4=hulk`, true],
  ] as const) {
    it(`stays within the draw budgets, flat, and writes no word over the arena: ${name}`, { timeout: 120_000 }, () => {
      const doc = fakeDocument();
      vi.stubGlobal("document", doc);
      const engine = engineOf(query, 2);
      const view = engine.getFightLeagueView();
      const layer = new FightLeagueLayer();
      const opts = options({ reducedMotion });
      const worst = { images: 0, texts: 0, calls: 0 };
      const said = new Set<string>();
      let made = 0;
      for (let frame = 0; frame < 6000 && !(view.finished && view.timeMs > view.finishMs + 1500); frame++) {
        step(engine);
        if (view.rules !== "heavy" && frame % 2) continue;
        const rec = recorder();
        beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
        layer.drawStage(rec.g, view, opts);
        layer.drawBodies(rec.g, view, opts);
        endHouse();
        const count = (n: string) => rec.ctx.calls.filter((c) => c.name === n).length;
        worst.images = Math.max(worst.images, count("drawImage"));
        worst.texts = Math.max(worst.texts, count("fillText") + count("strokeText"));
        worst.calls = Math.max(worst.calls, rec.ctx.calls.length);
        expect(count("save")).toBe(count("restore"));
        expect(rec.ctx.shadowBlur).toBe(0);
        for (const d of texts(rec.drawn)) said.add(d.text);
        if (frame === 60) made = doc.made.length;
        if (frame > 60) expect(count("createRadialGradient") + count("createLinearGradient") + count("createPattern")).toBe(0);
      }
      console.log(`${name}: worst drawImage ${worst.images}, texts ${worst.texts}, calls ${worst.calls}, canvases after the warm-up ${doc.made.length - made}`);
      expect(view.finished).toBe(true);
      expect(worst.images).toBeLessThanOrEqual(450);
      expect(worst.texts).toBeLessThanOrEqual(40);
      expect(doc.made.length - made).toBeLessThan(400);
      expect([...said].filter((t) => !/^[\d\u2212+.,\u00d7x ]*$/.test(t) && !view.fighters.some((f) => t.includes(f.row.name) || t === f.row.short))).toEqual([]);
    });
  }

  it("is painted with no clock, no random number, no gradient and no blur", () => {
    for (const file of ["houseFx.ts", "houseProjectiles.ts"]) {
      const source = fs.readFileSync(path.resolve(__dirname, "../src/components/simulator/fightLeague", file), "utf8");
      expect(source, file).toContain("--- heavy-rules ---");
      expect(source, file).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date/);
      expect(source, file).not.toMatch(/shadowBlur|create(Linear|Radial|Conic)Gradient|rgba\(|hsla?\(/);
    }
  });
});
