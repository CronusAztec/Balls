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
import { HOUSE_BEND, HOUSE_CAST_MS, HOUSE_CHIP_MS, HOUSE_CRACKS, HOUSE_NUMBER_MS, HOUSE_WEDGE_MS, HOUSE_WORD_MS, designPx, houseNumberPx, houseNumberText, type HouseFx } from "@/components/simulator/fightLeague/houseFx";
import type { FlFxPainter } from "@/components/simulator/fightLeague/fx";
import type { HouseProjectiles } from "@/components/simulator/fightLeague/houseProjectiles";
import { houseLight } from "@/components/simulator/fightLeague/houseWeapons";
import type { FlProjectilesPainter } from "@/components/simulator/fightLeague/projectiles";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { CLIP, clipMix } from "@/lib/clipLook";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { EV_BLINK, EV_BLOCK, EV_CAST, EV_CLASH, EV_CUT, EV_HEAL, EV_LIGHTNING, EV_POP, EV_RIM, EV_SHOCK, EV_SLAM, FL_BLOW_CAP, FL_EVENT_CAP, FL_VIA_BURN, PK_ABILITY, PK_BOMB, PK_CARD, PK_HAMMER, PK_SHOT, flBombHeight, type FightLeagueView, type FlFighter, type FlProjectile } from "@/lib/physics/modes/fightLeague";
import { FL_ABILITY_PRIMITIVES, FL_SHAPES, FL_SUMMON_SHAPES, type FlPrimitive, type FlShape } from "@/lib/physics/modes/fightLeagueRoster";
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
  wrap("fillRect", (x: number, y: number, w: number, h: number) => {
    points = [at(x, y), at(x + w, y + h)];
    shapes = 1;
    note("fill", ctx.fillStyle);
  });
  wrap("fillText", (text: string) => note("text", ctx.fillStyle, text));
  wrap("strokeText", (text: string) => note("edge", ctx.strokeStyle, text));
  return { ctx, g: ctx as unknown as CanvasRenderingContext2D, drawn };
}

type Inner = { begin(view: FightLeagueView, o: FightLeagueRenderOptions): void; fr: FlFrame; houseFx: HouseFx; houseShots: HouseProjectiles; frameKey: string };
const options = (o: Partial<FightLeagueRenderOptions> = {}): FightLeagueRenderOptions => ({ dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS, ...o });

const engineOf = (query: string, seed: number): PhysicsEngine => {
  // (a key a test adds to a query stands for the one it began with: a link reads the first)
  const params = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(query)) params.set(key, value);
  const s = settingsFromSearchParams(params);
  return createEngineForSettings(physicsConfigOfSettings(s, { width: 450, height: 450 }), "fightLeague", modeSettingsOfSettings(s), seed);
};
const step = (engine: PhysicsEngine) => {
  engine.update(PROBE_STEP, 0);
  engine.consumeSoundEvents();
};

/** Where the abilities' names stand in these tests (screen px). */
const WORD_BOX = { cx: 225, y: 480, px: 24, w: 160 };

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
  const at = (ms: number, part: "drawFloor" | "drawSigns" | "drawChips" | "drawNumbers" | "drawUnder" | "word") => {
    const real = view.timeMs;
    view.timeMs = real + ms;
    beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
    inner.frameKey = ""; // (the test's own blows come with no step of the engine)
    inner.begin(view, opts);
    const rec = recorder();
    if (part === "drawNumbers") inner.houseFx.drawNumbers(rec.g, inner.fr, view, opts.labels);
    else if (part === "drawUnder") inner.houseShots.drawUnder(rec.g, inner.fr, view);
    else if (part === "word") inner.houseFx.drawAbilityWord(rec.g, inner.fr, view, WORD_BOX);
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

  // --- heavy-rules --- (the merged look's review: no chip and no bracket crosses a health)
  it("pass behind every body, and so do the signs of a neighbour: nothing they paint lies on a disc", () => {
    const s = stage();
    const [a, b] = s.view.fighters;
    const field = s.view.field!;
    Object.assign(a, { x: field.cx, y: field.cy, invulnUntil: -Infinity });
    Object.assign(b, { x: field.cx + 1.7 * a.r, y: field.cy });
    /** The discs cut out of what each fill and stroke of the part painted. */
    const holes = (part: "drawChips" | "drawSigns") => {
      s.inner.frameKey = "";
      beginHouse(450, "#e9e7e0", "#0b0b0d", s.view.timeMs);
      s.inner.begin(s.view, options());
      const { ctx, g } = recorder();
      s.inner.houseFx[part](g, s.inner.fr, s.view);
      endHouse();
      const open: number[][] = [];
      let path: number[] = [];
      const cut: number[][] = [];
      let n = 0;
      for (const c of ctx.calls) {
        if (c.name === "save") open.push([...(open.at(-1) ?? [])]);
        else if (c.name === "restore") open.pop();
        else if (c.name === "beginPath") path = [];
        else if (c.name === "arc") path = c.args.slice(0, 3) as number[];
        else if (c.name === "clip") {
          expect(c.args[0]).toBe("evenodd");
          open.at(-1)!.push(path[0]);
          expect(path[2]).toBeGreaterThanOrEqual(a.r);
        } else if (c.name === "fill" || c.name === "stroke") {
          n++;
          cut.push(open.at(-1) ?? []);
        }
      }
      expect(open).toEqual([]);
      expect(n).toBeGreaterThan(0);
      return cut;
    };
    s.blow(0.1, { dx: 1, dy: 0 });
    s.event(EV_CLASH, { x: (a.x + b.x) / 2, y: a.y });
    for (const cut of holes("drawChips")) expect(cut).toEqual([a.x, b.x].map((x) => expect.closeTo(x, 6)));
    b.frozenUntil = Infinity;
    for (const cut of holes("drawSigns")) expect(cut).toEqual([expect.closeTo(a.x, 6)]); // (its own body keeps its brackets)
    b.x = a.x + 6 * a.r;
    for (const cut of holes("drawSigns")) expect(cut).toEqual([]);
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

  // --- heavy-rules --- (the merged look's review: one number in six read as the other fighter's)
  it("goes with its victim, and ends early where it comes to stand nearer to somebody else", () => {
    const s = stage();
    const field = s.view.field!;
    const [a, b] = s.view.fighters;
    Object.assign(b, { x: field.cx, y: field.cy, vx: 0, vy: 0 });
    Object.assign(a, { x: field.cx - 0.8 * field.half, y: field.cy + 0.8 * field.half, vx: 0, vy: 0 });
    s.blow(0.2, { dx: 0, dy: -1 });
    const place = (ms: number) => texts(s.at(ms, "drawNumbers")).map((d) => [...d.points[0], d.alpha]);
    const [x, y] = place(200)[0];
    Object.assign(b, { x: b.x + 9, y: b.y + 6 });
    expect(place(216)[0]).toEqual([x + 9, y + 6, 1].map((v) => expect.closeTo(v, 6)));
    // (its attacker comes past it, nearer than its victim and not into it: it says whose it was for a moment longer, and goes)
    Object.assign(a, { x: x + 9, y: y + 6 - 0.37 * 1.2 * houseNumberPx(0.2, 2) * designPx(field) - 1.35 * a.r });
    const left = [232, 248, 264, 280, 296, 312, 328, 344, 360, 420, 440].map((ms) => place(ms)[0]?.[2] ?? 0);
    expect(left[0]).toBe(1);
    expect(left).toEqual([...left].sort((p, q) => q - p));
    expect(left.at(-1)).toBe(0);
    a.y = field.cy + 0.8 * field.half;
    expect(place(500)).toEqual([]);
  });

  it("is hardly ever nearer to another than to its victim for a fifth of a second, in real fights of every kind of pair", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    let numbers = 0;
    let wrong = 0;
    for (const pair of ["fl1=thor&fl2=loki", "fl1=hulk&fl2=ironman", "fl1=cloud&fl2=sephiroth", "fl1=godzilla&fl2=kingkong"])
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const engine = engineOf(`${HEAVY}&flHp=140&r=12&${pair}`, seed);
        const view = engine.getFightLeagueView();
        const inner = new FightLeagueLayer() as unknown as Inner;
        const seen = new Map<number, number>();
        while (!view.matchOver && view.timeMs < 40_000) {
          step(engine);
          beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
          inner.begin(view, options());
          const rec = recorder();
          inner.houseFx.drawNumbers(rec.g, inner.fr, view, DEFAULT_FIGHT_LEAGUE_LABELS);
          endHouse();
          const [d] = texts(rec.drawn);
          if (!d || d.alpha < 0.3) continue;
          const n = (inner.houseFx as unknown as { number: { serial: number; w: number; h: number } }).number;
          const victim = view.fighters[view.blows[n.serial % FL_BLOW_CAP].slot];
          const gap = (f: { x: number; y: number; r: number }) => Math.hypot(Math.max(0, Math.abs(d.points[0][0] - f.x) - n.w / 2), Math.max(0, Math.abs(d.points[0][1] - f.y) - n.h / 2)) - f.r;
          const near = victim.alive && view.fighters.some((f) => f !== victim && f.alive && gap(f) < gap(victim));
          seen.set(n.serial, (seen.get(n.serial) ?? 0) + Number(near));
        }
        numbers += seen.size;
        for (const frames of seen.values()) wrong += Number(frames >= 12);
      }
    expect(numbers).toBeGreaterThan(80);
    expect(wrong / numbers).toBeLessThan(0.03);
  });

  it("moves once to another free place when a body comes to it early, and later goes before the body reaches it", () => {
    for (const still of [false, true]) {
      const s = stage(HEAVY, still);
      const field = s.view.field!;
      const [a, b] = s.view.fighters;
      Object.assign(b, { x: field.cx, y: field.cy, vx: 0, vy: 0 });
      Object.assign(a, { x: field.cx - 0.8 * field.half, y: field.cy + 0.8 * field.half, vx: 0, vy: 0 });
      s.blow(0.2);
      const place = (ms: number) => texts(s.at(ms, "drawNumbers")).map((d) => [...d.points[0], d.alpha]);
      const [first] = place(0);
      Object.assign(a, { x: first[0], y: first[1] });
      const [second] = place(100);
      expect(Math.hypot(second[0] - first[0], second[1] - first[1])).toBeGreaterThan(a.r);
      expect(second[2]).toBe(1);
      expect(place(300)).toEqual([second]);
      // (it has moved: a body that comes again ends it, whatever that body does then; at once under reduced motion)
      const hw = 0.5 * 1.7 * houseNumberPx(0.2, 2) * designPx(field);
      Object.assign(a, { x: second[0] + hw + 0.9 * a.r, y: second[1] });
      const fading = [320, 340, 380, 420].map((ms) => place(ms)[0]?.[2] ?? 0);
      if (still) expect(fading).toEqual([0, 0, 0, 0]);
      else {
        expect(fading[0]).toBeGreaterThan(0.3);
        expect(fading).toEqual([...fading].sort((p, q) => q - p));
        expect(fading[3]).toBe(0);
      }
      a.x = first[0];
      expect(place(500)).toEqual([]);
    }
  });

  it("keeps off a strike, a cut, a beam and the square of a charge", () => {
    const s = stage(HEAVY, true);
    const field = s.view.field!;
    const [a, b] = s.view.fighters;
    Object.assign(b, { x: field.cx, y: field.cy, vx: 0, vy: 0 });
    Object.assign(a, { x: field.cx - 0.85 * field.half, y: field.cy + 0.85 * field.half, vx: 0, vy: 0 });
    const place = () => {
      s.blow(0.2, { dx: 0, dy: -1 });
      return texts(s.at(0, "drawNumbers"))[0].points[0];
    };
    const [x, y] = place();
    const task = s.view.tasks.find((t) => !t.active)!;
    Object.assign(task, { active: true, kind: "shock", owner: 0, born: s.view.timeMs, at: s.view.timeMs + 1000, x, y, radius: 90 });
    const off = place();
    expect(Math.hypot(off[0] - x, off[1] - y)).toBeGreaterThan(0.6 * b.r);
    task.active = false;
    expect(place()).toEqual([x, y]);
    s.event(EV_CUT, { slot: 0, x: field.cx - field.half, y, x2: field.cx + field.half, y2: y });
    expect(Math.abs(place()[1] - y)).toBeGreaterThan(0.35 * b.r);
    for (const e of s.view.events) Object.assign(e, { kind: 0, t: -Infinity });
    // (a strike on its victim comes from the top wall)
    s.event(EV_LIGHTNING, { slot: 0, x: b.x, y: b.y });
    const clear = place();
    expect(clear[1] > b.y || Math.abs(clear[0] - b.x) > b.r).toBe(true);
  });

  it("belongs to its victim and never covers a health number for as long as it shows, in real fights of two, four and six", { timeout: 120_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    const report: string[] = [];
    // (the least share of the numbers that must come within 1.5 radii of their victim: six leave some of them no place)
    for (const [name, extra, least] of [
      ["duels", "", 0.95],
      ["round duels", "&flA=circle", 0.9],
      ["two against two", "&flM=2v2&fl3=naruto&fl4=goku&flHp=170&r=10", 0.8],
      ["three against three", "&flM=3v3&fl3=naruto&fl4=goku&fl5=hulk&fl6=batman&flHp=170&r=10", 0.75],
    ] as const) {
      let numbers = 0;
      let near = 0;
      let frames = 0;
      for (const seed of [1, 2, 3, 4, 5]) {
        const engine = engineOf(`${HEAVY}${extra}`, seed);
        const view = engine.getFightLeagueView();
        const layer = new FightLeagueLayer();
        const inner = layer as unknown as Inner;
        let said = 0;
        let last = "";
        while (!view.finished && view.timeMs < 30_000) {
          step(engine);
          // (every fourth blow is made a heavy one, so that there are enough of them)
          for (let q = said; q < view.blowSerial; q++) if (q % 4 === 0) view.blows[q % FL_BLOW_CAP].share = Math.max(0.12 + 0.01 * (q % 30), view.blows[q % FL_BLOW_CAP].share);
          said = view.blowSerial;
          beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
          inner.begin(view, options());
          const rec = recorder();
          inner.houseFx.drawNumbers(rec.g, inner.fr, view, DEFAULT_FIGHT_LEAGUE_LABELS);
          endHouse();
          const [d] = texts(rec.drawn);
          if (!d) continue;
          frames++;
          const px = Number(/(\d+(?:\.\d+)?)px/.exec(d.font)![1]);
          const [hw, hh] = [(0.56 * d.text.length * px) / 2, 0.37 * px];
          const [x, y] = d.points[0];
          for (const f of view.fighters)
            if (f.alive) expect(Math.abs(inner.fr.x(f) - x) > hw + 0.5 * f.r || Math.abs(inner.fr.y(f) - y) > hh + 0.42 * f.r, `${name} seed ${seed} at ${Math.round(view.timeMs)} ${f.row.id}`).toBe(true);
          const shown = (inner.houseFx as unknown as { number: { serial: number } }).number.serial;
          if (`${seed} ${shown}` === last) continue;
          last = `${seed} ${shown}`;
          const victim = view.fighters[view.blows[shown % FL_BLOW_CAP].slot];
          if (!victim.alive) continue;
          numbers++;
          near += Number(Math.hypot(Math.max(0, Math.abs(inner.fr.x(victim) - x) - hw), Math.max(0, Math.abs(inner.fr.y(victim) - y) - hh)) <= 2.5 * victim.r);
        }
      }
      report.push(`${name}: ${numbers} numbers, ${frames} frames, ${Math.round((100 * near) / numbers)} % beside their victim`);
      expect(numbers, name).toBeGreaterThan(20);
      expect(near / numbers, name).toBeGreaterThan(least);
    }
    console.log(report.join("\n"));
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
    // (both stand in a corner: a shot that meets a body is drawn in another pass, and has a test of its own)
    s.view.fighters.forEach((o, i) => Object.assign(o, { x: s.view.field!.cx + s.view.field!.half - (1 + 2.2 * i) * o.r, y: s.view.field!.cy + s.view.field!.half - o.r }));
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
    // the weapon itself, turning, whatever the shot's own shape says; as large as it hits with a giant hit in it too, which a bone line tells
    t.fly({ kind: PK_HAMMER, shape: "hammer", weapon: 0, r: 12, spin: 1.1 });
    expect(outline(t.drawn().drawn)).toEqual(expect.arrayContaining(outline(t.shape("hammer", 12, 1, 1.1, 200, 210))));
    t.fly({ kind: PK_HAMMER, shape: "hammer", weapon: 0, r: 12, spin: 1.1, giant: 2 });
    const giant = t.drawn().drawn;
    expect(outline(giant)).toEqual(expect.arrayContaining(outline(t.shape("hammer", 12, 1, 1.1, 200, 210))));
    expect(giant.filter((d) => d.kind === "stroke").map((d) => d.colour)).toEqual([CLIP.ground, CLIP.bone]);
    const [edge, line] = giant.filter((d) => d.kind === "stroke");
    expect(line.width).toBeLessThan(edge.width);
  });

  it("keeps a round shot in its hit radius at every form, carrying a giant hit too: a miss looks like a miss", () => {
    const t = range();
    // (ahead and to the sides; fire is drawn out behind)
    const past = (d: Drawn[]) => Math.max(...d.flatMap((q) => q.points.flatMap(([x, y]) => [x - 200 + q.width * Number(q.kind === "stroke" && q.colour !== CLIP.ground) / 2, Math.abs(y - 210) + q.width * Number(q.kind === "stroke" && q.colour !== CLIP.ground) / 2])));
    for (const shape of ["repulsor", "plasma", "charge", "ki", "hadouken", "orb", "megaorb", "aura", "fireball", "flamewave", "flames", "portal", "bubble", "lasso", "jaws", "balloon"] as const)
      for (const form of [1, 2, 3] as const)
        for (const giant of [0, 3]) {
          t.f.form = form;
          t.fly({ shape, r: 20, giant, vx: 200, born: t.view.timeMs });
          const { drawn, n } = t.drawn();
          expect(n).toBe(1);
          const reach = past(drawn) / 20;
          expect(reach, `${shape} form ${form} giant ${giant}`).toBeLessThanOrEqual(1.15);
          expect(reach, `${shape} form ${form} giant ${giant}`).toBeGreaterThan(0.95);
        }
  });

  it("puts another line than bone round a thing of bone with a giant hit in it, so that a web stays a web", () => {
    const t = range();
    for (const [shape, bone] of [["web", true], ["bubble", true], ["orb", false]] as const) {
      t.fly({ shape, r: 20, giant: 3 });
      const lines = t.drawn().drawn.filter((d) => d.kind === "stroke").map((d) => d.colour);
      expect(lines[0], shape).toBe(CLIP.ground);
      expect(lines[1] === CLIP.bone, shape).toBe(!bone);
    }
  });

  it("goes under the bodies while it meets one, its tail too, and is counted once", () => {
    const t = range();
    const [a, b] = t.view.fighters;
    const passes = (p: Partial<FlProjectile>) => {
      t.fly(p);
      const under = t.drawn("drawUnder").drawn.length;
      const over = t.drawn();
      return [under > 0, over.drawn.length > 0, over.n];
    };
    for (const o of [a, b]) Object.assign(o, { x: 200, y: 210 });
    Object.assign(b, { x: 340, y: 340 });
    // over its owner's middle, over the foe's, a bomb in the air over it; clear of both; its tail alone over its owner
    expect(passes({ x: 200, y: 210 })).toEqual([true, false, 1]);
    expect(passes({ x: 330, y: 335, vx: 0 })).toEqual([true, false, 1]);
    expect(passes({ x: 260, y: 100, vx: 0 })).toEqual([false, true, 1]);
    expect(passes({ x: 200 + 1.3 * a.r + 14, y: 210, r: 12, vx: 0 })).toEqual([false, true, 1]);
    expect(passes({ x: 200 + 1.3 * a.r + 14, y: 210, r: 12, vx: 900 })).toEqual([true, false, 1]);
    const now = t.view.timeMs;
    t.fly({ kind: PK_BOMB, shape: "grenade", x: 200, y: 240, x1: 260, y1: 250, splash: 40, lift: 30, flyFrom: now - 200, flyUntil: now + 200, fuseMs: 500, fuseUntil: -1 });
    t.drawn("drawUnder");
    expect(t.drawn().drawn).toEqual([]);
    // (nobody stands there any more)
    a.alive = false;
    expect(passes({ kind: PK_ABILITY, shape: "orb", x: 200, y: 210, lift: 0 })).toEqual([false, true, 1]);
  });

  it("never lies over a health number, in real fights", { timeout: 60_000 }, () => {
    vi.stubGlobal("document", fakeDocument());
    let shots = 0;
    let met = 0;
    for (const [pair, seed] of [["fl1=thor&fl2=loki", 2], ["fl1=robocop&fl2=bugsbunny", 19], ["fl1=ryu&fl2=ken", 1], ["fl1=legolas&fl2=jinx&fl3=joker&fl4=peely&flM=ffa4", 3]] as const) {
      const engine = engineOf(`${HEAVY}&${pair}`, seed);
      const view = engine.getFightLeagueView();
      const layer = new FightLeagueLayer();
      const inner = layer as unknown as Inner;
      while (!view.finished && view.timeMs < 40_000) {
        step(engine);
        // (the largest a shot gets: this is about its drawing, not about the rules)
        for (const f of view.fighters) f.form = 3;
        beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
        inner.begin(view, options());
        const under = recorder();
        inner.houseShots.drawUnder(under.g, inner.fr, view);
        const rec = recorder();
        const n = inner.houseShots.drawShots(rec.g, inner.fr, view);
        endHouse();
        expect(n).toBe(view.projectiles.filter((p) => p.active && view.timeMs >= p.born).length);
        shots += n;
        for (const f of view.fighters) {
          if (!f.alive) continue;
          const [x, y] = [inner.fr.x(f), inner.fr.y(f)];
          met += Number(view.projectiles.some((p) => p.active && view.timeMs >= p.born && Math.hypot(p.x - x, p.y - y) < p.r + 0.5 * f.r));
          for (const d of rec.drawn) {
            const xs = d.points.map((p) => p[0]);
            const ys = d.points.map((p) => p[1]);
            // (each part's box against the digits' own)
            const clear = Math.min(...xs) > x + 0.55 * f.r || Math.max(...xs) < x - 0.55 * f.r || Math.min(...ys) > y + 0.45 * f.r || Math.max(...ys) < y - 0.45 * f.r;
            if (!clear) expect(d.points.every(([px, py]) => Math.hypot(px - x, py - y) > f.r), `${pair} at ${Math.round(view.timeMs)}`).toBe(true);
          }
        }
      }
    }
    console.log(`${shots} shots drawn, ${met} times one at a health number`);
    expect(met).toBeGreaterThan(50);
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

describe("an ability", () => {
  const strokes = (drawn: Drawn[]) => drawn.filter((d) => d.kind === "stroke");
  /** A stroked circle's or a point set's middle and half width. */
  const span = (d: Drawn) => {
    const xs = d.points.map((p) => p[0]);
    const ys = d.points.map((p) => p[1]);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, r: (Math.max(...xs) - Math.min(...xs)) / 2, top: Math.min(...ys), bottom: Math.max(...ys) };
  };
  /** The stage with both fighters where the test wants them and nothing that runs on them. */
  const quiet = (still = false, query = HEAVY) => {
    const s = stage(query, still);
    const field = s.view.field!;
    s.view.fighters.forEach((f, i) => Object.assign(f, { x: field.cx + (i ? 1 : -1) * 0.4 * field.half, y: field.cy + 0.3 * field.half, telegraphUntil: -1, frozenUntil: -Infinity, heldBy: -1, pinUntil: -Infinity }));
    return { ...s, field, px: designPx(field), a: s.view.fighters[0], b: s.view.fighters[1], now: s.view.timeMs };
  };
  const beam = (s: ReturnType<typeof quiet>, more: Record<string, unknown> = {}) => {
    const b = s.view.beams.find((v) => !v.active)!;
    return Object.assign(b, { active: true, owner: 0, team: s.a.team, ability: true, born: s.now, until: s.now + 1000, width: 40 * s.px, x0: s.a.x, y0: s.a.y, x1: s.field.cx + s.field.half, y1: s.a.y }, more);
  };

  it("fires a weapon's beam in the colour of the wedge it leaves, and an ability's in its caster's", () => {
    for (const id of ["superman", "darkseid", "frieza", "homelander", "buzz"]) {
      const s = quiet(false, `${HEAVY}&fl1=${id}&fl2=loki`);
      const colours = (ability: boolean) => {
        for (const b of s.view.beams) b.active = false;
        beam(s, { ability, born: s.now - 200 });
        return s.at(0, "drawUnder").map((d) => d.colour);
      };
      const plain = colours(false);
      const light = houseLight(s.inner.fr, s.a);
      expect(light, id).not.toBe(s.inner.fr.inks[0].main);
      expect(plain, id).toContain(light);
      expect(plain, id).not.toContain(s.inner.fr.inks[0].main);
      expect(colours(true), id).toContain(s.inner.fr.inks[0].main);
    }
  });

  it("closes a ring on its caster over the last 300 ms before it comes, in the caster's colour", () => {
    const s = quiet();
    s.a.telegraphStart = s.now;
    s.a.telegraphUntil = s.now + 500;
    expect(s.at(500 - HOUSE_CAST_MS - 10, "drawFloor")).toEqual([]);
    const rings = [210, 300, 400, 490].map((ms) => s.at(ms, "drawFloor"));
    for (const d of rings) expect([d.length, d[0].kind, d[0].colour]).toEqual([1, "stroke", s.inner.fr.inks[0].main]);
    const sizes = rings.map((d) => span(d[0]).r / s.a.r);
    expect(sizes).toEqual([...sizes].sort((p, q) => q - p));
    expect(sizes[0]).toBeGreaterThan(2.4);
    expect(sizes[3]).toBeLessThan(1.4);
    // (reduced motion: it stands)
    const t = quiet(true);
    t.a.telegraphUntil = t.now + 500;
    same(t.at(210, "drawFloor"), t.at(490, "drawFloor"));
  });

  it("raises its name under the arena beside the caster's square for 1.3 s, one at a time and never wider than its place", () => {
    for (const still of [false, true]) {
      const s = quiet(still);
      expect(s.at(0, "word")).toEqual([]);
      s.event(EV_CAST, { slot: 0 });
      const heights = [0, 40, 80, 160, 1000].map((ms) => texts(s.at(ms, "word"))[0].points[0][1]);
      if (still) expect(new Set(heights).size).toBe(1);
      else expect(heights).toEqual([...heights].sort((p, q) => q - p));
      expect(heights[4]).toBe(WORD_BOX.y);
      const drawn = s.at(500, "word");
      expect(texts(drawn).map((d) => [d.text, d.colour])).toEqual([[s.a.row.ability.name, CLIP.bone]]);
      expect(fills(drawn).map((d) => d.colour)).toEqual([s.inner.fr.inks[0].main]);
      expect(span(fills(drawn)[0]).x).toBeLessThan(texts(drawn)[0].points[0][0]);
      expect(s.at(HOUSE_WORD_MS, "word")).toEqual([]);
      s.event(EV_CAST, { slot: 1 });
      expect(texts(s.at(0, "word")).map((d) => d.text)).toEqual([s.b.row.ability.name]);
      s.view.matchOver = true;
      expect(s.at(200, "word")).toEqual([]);
    }
    const s = quiet();
    const row = s.a.row;
    (s.a as { row: typeof row }).row = { ...row, ability: { ...row.ability, name: "A name far too long for the room it has under the arena" } };
    s.event(EV_CAST, { slot: 0 });
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(texts(s.at(500, "word"))[0].font)![1]);
    expect(size).toBeLessThan(WORD_BOX.px / 2);
  });

  it("strikes in one flat zigzag from the top wall to the victim, and the floor cracks where it lands", () => {
    const s = quiet();
    s.event(EV_LIGHTNING, { slot: 0, x: s.b.x, y: s.b.y });
    const bolt = fills(s.at(50, "drawFloor")).filter((d) => d.points.length === 11);
    expect(bolt.map((d) => d.colour)).toEqual([CLIP.bone]);
    expect(span(bolt[0]).top).toBeLessThan(s.field.cy - s.field.half);
    expect(bolt[0].points[5][0]).toBeCloseTo(s.b.x, 6);
    expect(Math.hypot(bolt[0].points[5][0] - s.b.x, bolt[0].points[5][1] - s.b.y)).toBeLessThan(s.b.r);
    expect(cracks(s.at(50, "drawFloor"))).toHaveLength(1);
    expect(fills(s.at(300, "drawFloor")).filter((d) => d.points.length === 11)).toEqual([]);
    expect(cracks(s.at(300, "drawFloor"))).toHaveLength(1); // (once, however many frames)
    // (a blow of 12 % on the spot has opened the floor already)
    const t = quiet();
    t.event(EV_LIGHTNING, { slot: 0, x: t.b.x, y: t.b.y });
    t.blow(0.2);
    expect(cracks(t.at(0, "drawFloor"))).toHaveLength(1);
  });

  it("cracks the floor under a giant hit, once", () => {
    const s = quiet();
    s.event(EV_SHOCK, { slot: 0, aux: 2, x: s.b.x, y: s.b.y, value: 30 });
    expect(cracks(s.at(0, "drawFloor"))).toHaveLength(1);
    expect(cracks(s.at(500, "drawFloor"))).toHaveLength(1);
    expect(s.at(0, "drawFloor")).toHaveLength(1); // (no ring of its own)
  });

  it("sends a shockwave out as one 8 px ring to where it hurts, and the walls within its reach bend as it comes to them", () => {
    const s = quiet();
    Object.assign(s.a, { x: s.field.cx, y: s.field.cy });
    s.event(EV_SHOCK, { slot: 0, x: s.a.x, y: s.a.y, value: 1.5 * s.field.half });
    const rings = [0, 100, 200, 370].map((ms) => strokes(s.at(ms, "drawFloor")));
    for (const d of rings) expect([d.length, d[0].colour]).toEqual([1, s.inner.fr.inks[0].main]);
    expect(rings[0][0].width / s.px).toBeCloseTo(8, 6);
    const sizes = rings.map((d) => span(d[0]).r);
    expect(sizes).toEqual([...sizes].sort((p, q) => p - q));
    expect(sizes[3]).toBeGreaterThan(1.49 * s.field.half);
    expect(sizes[3]).toBeLessThanOrEqual(1.5 * s.field.half);
    expect(s.at(380, "drawFloor")).toEqual([]);
    const flat = s.wall(0).points;
    const reached = [...Array(38)].map((_, i) => i * 10).find((ms) => span(strokes(s.at(ms, "drawFloor"))[0]).r >= s.field.half)!;
    expect(s.wall(reached - 20).points).toEqual(flat);
    expect(s.wall(reached + 60).points).not.toEqual(flat);
    expect(s.wall(1200).points).toEqual(flat);
    // (reduced motion: the ring stands at its reach, no wall bends)
    const t = quiet(true);
    t.event(EV_SHOCK, { slot: 0, x: t.a.x, y: t.a.y, value: 100 });
    same(t.at(0, "drawFloor"), t.at(300, "drawFloor"));
    expect(span(strokes(t.at(0, "drawFloor"))[0]).r).toBeCloseTo(100, 6);
  });

  it("holds a beam as thick as it hurts, in the owner's colour round a bone core; a drain's bar is thin", () => {
    const s = quiet();
    const b = beam(s);
    const parts = fills(s.at(300, "drawUnder"));
    expect(parts.map((d) => d.colour)).toEqual([s.inner.fr.inks[0].main, CLIP.bone]);
    expect(span(parts[0]).bottom - span(parts[0]).top).toBeCloseTo(b.width, 6);
    expect(Math.max(...parts[0].points.map((p) => p[0]))).toBeCloseTo(b.x1, 6);
    expect(span(parts[1]).bottom - span(parts[1]).top).toBeLessThan(0.5 * b.width);
    b.active = false;
    Object.assign(s.a, { drainUntil: s.now + 2000, targetSlot: 1 });
    const thin = fills(s.at(300, "drawUnder"));
    expect(thin).toHaveLength(2);
    expect((span(thin[0]).bottom - span(thin[0]).top) / s.px).toBeCloseTo(14, 6);
  });

  it("never holds more than one large shape at a time: the first keeps the arena, the others are small or thin, and none is left once the match is decided", () => {
    const s = quiet();
    const big = (ms: number) => {
      const floor = s.at(ms, "drawFloor");
      return (
        floor.filter((d) => d.points.length === 11 && span(d).top < s.field.cy - s.field.half).length +
        strokes(floor).filter((d) => d.width > 5 * s.px).length +
        fills(s.at(ms, "drawUnder")).filter((d) => d.colour === s.inner.fr.inks[0].main && d.points.length > 2 /* (the square of a charge is told by two) */).length
      );
    };
    // (two victims of one cast, a shockwave and a beam in the same moment)
    s.event(EV_LIGHTNING, { slot: 0, x: s.b.x, y: s.b.y });
    s.event(EV_LIGHTNING, { slot: 0, x: s.a.x, y: s.a.y - 10 });
    s.event(EV_SHOCK, { slot: 1, x: s.b.x, y: s.b.y, value: 200 });
    beam(s);
    expect([0, 100, 290, 310, 500].map(big)).toEqual([1, 1, 1, 1, 1]);
    // (a charge from each side burns meanwhile, and alone: neither is a shape across the arena, whatever else is)
    const wide = (ms: number) => [...strokes(s.at(ms, "drawFloor")), ...strokes(s.at(ms, "drawUnder")).filter((d) => d.points.length < 20)].filter((d) => span(d).r > 2.5 * s.a.r).length;
    const alone = [0, 100, 290, 310, 500].map(wide);
    s.view.tasks.filter((t) => !t.active).slice(0, 2).forEach((t, i) => Object.assign(t, { active: true, kind: "shock", owner: i, born: s.now, at: s.now + 1000 + 300 * i, x: 180 + 60 * i, y: 200, radius: 5 * s.a.r }));
    expect([0, 100, 290, 310, 500].map(big)).toEqual([1, 1, 1, 1, 1]);
    expect([0, 100, 290, 310, 500].map(wide)).toEqual(alone);
    expect(Math.max(...alone)).toBeLessThanOrEqual(1);
    for (const t of s.view.tasks) t.active = false;
    // (nothing is left out: both strikes, the ring and the beam's core)
    expect(fills(s.at(50, "drawFloor")).filter((d) => d.points.length === 11)).toHaveLength(2);
    expect(strokes(s.at(50, "drawFloor"))).toHaveLength(1);
    expect(fills(s.at(50, "drawUnder"))).toHaveLength(1);
    s.view.matchOver = true;
    expect(strokes(s.at(100, "drawFloor"))).toEqual([]);
    expect(s.at(100, "drawUnder")).toEqual([]);
  });

  // --- heavy-rules --- (the merged look's review: nobody is cut in half by nothing)
  it("holds what dealt the last blow with everything else, lets it go with the cut, and draws nothing of anybody else's", () => {
    const at = [0, 100, 199, 300, 400];
    const breadth = (d: Drawn) => (d.kind === "stroke" ? d.width : d.points.length === 11 ? Math.hypot(d.points[0][0] - d.points[10][0], d.points[0][1] - d.points[10][1]) : Math.hypot(d.points[1][0] - d.points.at(-2)![0], d.points[1][1] - d.points.at(-2)![1]));
    const goes = (s: ReturnType<typeof quiet>, part: "drawFloor" | "drawUnder", is: (d: Drawn) => boolean) => {
      const found = [...at, 420, 900].map((ms) => s.at(ms, part).filter(is));
      expect(found.map((d) => d.length > 0)).toEqual([true, true, true, true, true, false, false]);
      const wide = found.slice(0, 5).map((d) => Math.max(...d.map(breadth)));
      expect(wide[1]).toBeCloseTo(wide[0], 6);
      expect(wide[2]).toBeCloseTo(wide[0], 6);
      expect(wide[3]).toBeLessThan(wide[2]);
      expect(wide[4]).toBeLessThan(0.3 * wide[0]);
      return found[0];
    };
    const over = (src: number, still = false) => {
      const s = quiet(still);
      Object.assign(s.view, { matchOver: true, finished: true, finishMs: s.now, lastKoMs: s.now, winnerTeam: s.a.team });
      Object.assign(s.b, { alive: false, koMs: s.now, lastHitBy: 0 });
      s.blow(0.1, { ko: 2, src });
      // (the other side's own, in the same moment)
      s.event(EV_SHOCK, { slot: 1, x: s.b.x, y: s.b.y, value: 200 });
      s.event(EV_LIGHTNING, { slot: 1, x: s.a.x, y: s.a.y });
      return s;
    };
    const zigzag = (d: Drawn) => d.points.length === 11;
    const bolt = over(7);
    bolt.event(EV_LIGHTNING, { slot: 0, x: bolt.b.x, y: bolt.b.y });
    const [one, ...more] = goes(bolt, "drawFloor", zigzag);
    expect(more).toEqual([]);
    expect(span(one).top).toBeLessThan(bolt.field.cy - bolt.field.half);
    expect(one.points[5][0]).toBeCloseTo(bolt.b.x, 6);
    expect(strokes(bolt.at(100, "drawFloor"))).toEqual([]);
    // (a ring stands where it met the fallen)
    const ring = over(7);
    ring.event(EV_SHOCK, { slot: 0, x: ring.a.x, y: ring.a.y, value: 1.1 * (ring.b.x - ring.a.x) });
    const [circle] = goes(ring, "drawFloor", (d) => d.kind === "stroke");
    expect(circle.colour).toBe(ring.inner.fr.inks[0].main);
    expect(span(circle).r).toBeGreaterThanOrEqual(ring.b.x - ring.a.x - 1e-6);
    // (the rules have put the beam out)
    const ray = over(7);
    beam(ray, { active: false, born: ray.now });
    goes(ray, "drawUnder", (d) => d.colour === ray.inner.fr.inks[0].main);
    const fire = over(7);
    Object.assign(fire.b, { lastVia: FL_VIA_BURN });
    Object.assign(fire.a, { fireRingUntil: fire.now + 3000, fireRingRadius: 60, fireRingShape: "flames" });
    expect([0, 199, 420].map((ms) => fire.at(ms, "drawUnder").length > 0)).toEqual([true, true, false]);
    // (a weapon dealt it: what the winner cast meanwhile is out)
    const blade = over(0);
    blade.event(EV_LIGHTNING, { slot: 0, x: blade.b.x, y: blade.b.y });
    beam(blade, { active: false });
    expect(blade.at(100, "drawFloor").filter((d) => zigzag(d) || d.kind === "stroke")).toEqual([]);
    expect(blade.at(100, "drawUnder")).toEqual([]);
    // (reduced motion: it stands as long as the still cut)
    const still = over(7, true);
    still.event(EV_LIGHTNING, { slot: 0, x: still.b.x, y: still.b.y });
    expect([0, 390, 400].map((ms) => still.at(ms, "drawFloor").filter(zigzag).length)).toEqual([1, 1, 0]);
    same(still.at(0, "drawFloor").filter(zigzag), still.at(390, "drawFloor").filter(zigzag));
  });

  it("keeps the name of the ability that dealt the last blow until the verdict, and drops every other", () => {
    const over = (src: number, slot: number) => {
      const s = quiet();
      s.event(EV_CAST, { slot });
      Object.assign(s.view, { matchOver: true, finished: true, finishMs: s.now, lastKoMs: s.now });
      s.blow(0.1, { ko: 2, src });
      return [50, 200, 440, 450, 700].map((ms) => texts(s.at(ms, "word")).length);
    };
    expect(over(7, 0)).toEqual([1, 1, 1, 0, 0]);
    expect(over(0, 0)).toEqual([0, 0, 0, 0, 0]);
    expect(over(7, 1)).toEqual([0, 0, 0, 0, 0]);
  });

  it("shows in whole fights what felled the loser: the strike, the ray, the ring", () => {
    for (const [fl, seed, part] of [["pikachu&fl2=charizard", 6, "drawFloor"], ["thor&fl2=loki", 5, "drawFloor"], ["godzilla&fl2=kingkong", 3, "drawUnder"], ["hulk&fl2=ironman", 1, "drawUnder"], ["vader&fl2=luke", 8, "drawFloor"]] as const) {
      vi.stubGlobal("document", fakeDocument());
      const engine = engineOf(`${HEAVY}&fl1=${fl}`, seed);
      const view = engine.getFightLeagueView();
      while (!view.matchOver && view.timeMs < 60000) step(engine);
      const last = view.blows.find((b) => b.ko === 2)!; // (the winner may have been hit in the same step)
      const f = view.fighters[last.slot];
      expect([last.ko, last.src & 7, f.alive], fl).toEqual([2, 7, false]);
      const inner = new FightLeagueLayer() as unknown as Inner;
      beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
      inner.begin(view, options());
      const rec = recorder();
      if (part === "drawUnder") inner.houseShots.drawUnder(rec.g, inner.fr, view);
      else inner.houseFx.drawFloor(rec.g, inner.fr, view);
      endHouse();
      const ink = inner.fr.inks[last.by].main;
      const seen = rec.drawn.filter((d) => (part === "drawUnder" ? d.colour === ink : d.points.length === 11 || (d.kind === "stroke" && d.colour === ink)));
      expect(seen.length, fl).toBeGreaterThan(0);
      // (and it comes to the fallen: a point of its outline, the ring's edge)
      const near = Math.min(...seen.map((d) => (d.kind === "stroke" ? Math.abs(Math.hypot(f.x - span(d).x, f.y - span(d).y) - span(d).r) : Math.min(...d.points.map((p, i) => { const q = d.points[(i + 1) % d.points.length]; const t = Math.max(0, Math.min(1, ((f.x - p[0]) * (q[0] - p[0]) + (f.y - p[1]) * (q[1] - p[1])) / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 || 1))); return Math.hypot(f.x - p[0] - t * (q[0] - p[0]), f.y - p[1] - t * (q[1] - p[1])); })))));
      expect(near / f.r, fl).toBeLessThan(1.3);
    }
  });

  it("turns six things about its caster, their edge where the ring hurts, and lets them stand under reduced motion", () => {
    for (const still of [false, true])
      for (const shape of ["flames", "kicks", "blades"] as const) {
        const s = quiet(still);
        Object.assign(s.a, { fireRingUntil: s.now + 3000, fireRingRadius: 3.2 * s.a.r, fireRingShape: shape });
        const reach = (ms: number) => Math.max(...s.at(ms, "drawUnder").flatMap((d) => d.points.map(([x, y]) => Math.hypot(x - s.a.x, y - s.a.y)))) / s.a.fireRingRadius;
        expect(reach(0), shape).toBeGreaterThan(0.85);
        expect(reach(0), shape).toBeLessThan(1.12);
        const one = s.at(0, "drawUnder");
        expect(one.length % 6, shape).toBe(0);
        expect(one.length, shape).toBeGreaterThan(0);
        if (still) same(one, s.at(200, "drawUnder"));
        else expect(one.map((d) => d.points)).not.toEqual(s.at(200, "drawUnder").map((d) => d.points));
      }
  });

  it("puts two chevrons over a stronger or faster striking fighter, under it where the wall is too near, and none for a change of form", () => {
    const s = quiet();
    for (const [until, mult] of [["dmgMulUntil", "dmgMul"], ["atkMulUntil", "atkMul"]] as const) {
      Object.assign(s.a, { [until]: s.now + 1000, [mult]: 1.5 });
      const sign = fills(s.at(0, "drawSigns"));
      expect(sign.map((d) => [d.shapes, d.colour])).toEqual([[2, CLIP.bone]]);
      expect(span(sign[0]).bottom).toBeLessThan(s.a.y - s.a.r);
      s.a.y = s.field.cy - s.field.half + 1.2 * s.a.r;
      expect(span(fills(s.at(0, "drawSigns"))[0]).top).toBeGreaterThan(s.a.y + s.a.r);
      s.a.y = s.field.cy;
      s.a.transformUntil = s.now + 1000;
      expect(s.at(0, "drawSigns")).toEqual([]);
      Object.assign(s.a, { [until]: -Infinity, transformUntil: -Infinity });
    }
  });

  it("keeps the chevrons clear of a name tag, under a body at the top and over one at the foot of the arena", () => {
    const s = quiet();
    Object.assign(s.a, { dmgMulUntil: s.now + 1000, dmgMul: 1.5 });
    const size = Math.max(0.5 * s.a.r, (0.024 * s.field.sqSide) / (s.field.dk || 1));
    const at = (y: number, tags: "on" | "off") => {
      s.a.y = y;
      (s.view.settings as { tags: string }).tags = tags;
      return span(fills(s.at(0, "drawSigns"))[0]);
    };
    const top = s.field.cy - s.field.half + 1.2 * s.a.r;
    const foot = s.field.cy + s.field.half - 1.2 * s.a.r;
    expect(at(top, "on").top).toBeGreaterThan(top + 1.2 * s.a.r + size);
    expect(at(top, "off").top).toBeLessThan(top + 1.2 * s.a.r + size);
    at(s.field.cy, "off");
    expect(at(foot, "on").bottom).toBeLessThan(foot - 1.75 * s.a.r - 0.7 * size);
    expect(at(foot, "off").bottom).toBeGreaterThan(foot - 1.75 * s.a.r);
  });

  it("closes corner brackets round a fighter that is frozen, choked, trapped or pinned", () => {
    for (const how of [{ frozenUntil: Infinity }, { heldBy: 0 }, { pinUntil: Infinity }]) {
      const s = quiet();
      expect(s.at(0, "drawSigns")).toEqual([]);
      Object.assign(s.b, how);
      const seen = [0, 60, 180, 600].map((ms) => fills(s.at(ms, "drawSigns")));
      for (const d of seen) expect(d.map((v) => [v.shapes, v.colour])).toEqual([[4, CLIP.bone]]);
      const sizes = seen.map((d) => span(d[0]).r / s.b.r);
      expect(sizes[0]).toBeGreaterThan(sizes[1]);
      expect(sizes[2]).toBeCloseTo(1.28, 6);
      expect(sizes[3]).toBeCloseTo(1.28, 6);
    }
  });

  it("leaves three flat copies of the body behind a burst of speed and along a blink, without a number, each nearer to the ground's colour", () => {
    const s = quiet();
    const body = vi.spyOn((s.inner as unknown as { houseBodies: { drawBody: (...a: unknown[]) => void } }).houseBodies, "drawBody");
    const copies = (ms: number) => {
      body.mockClear();
      expect(texts(s.at(ms, "drawFloor"))).toEqual([]);
      return body.mock.calls.map((c) => ({ x: c[3] as number, ink: (c[6] as { main: string }).main }));
    };
    Object.assign(s.a, { speedMulUntil: s.now + 1000, speedMul: 1.6, trailHead: 0, trailCount: 10 });
    for (let i = 0; i < 10; i++) [s.a.trail[2 * i], s.a.trail[2 * i + 1]] = [s.a.x - (10 - i) * 0.2 * s.a.r, s.a.y];
    const run = copies(0);
    expect(run.map((c) => (s.a.x - c.x) / s.a.r)).toEqual([1.8, 1.2, 0.6].map((v) => expect.closeTo(v, 5)));
    expect(new Set(run.map((c) => c.ink)).size).toBe(3);
    // (a body that stands leaves none)
    s.a.trail.fill(s.a.x);
    for (let i = 0; i < 10; i++) s.a.trail[2 * i + 1] = s.a.y;
    expect(copies(0)).toEqual([]);
    s.a.speedMulUntil = -Infinity;
    s.event(EV_BLINK, { slot: 0, x: s.a.x, y: s.a.y, x2: s.b.x, y2: s.b.y });
    expect([0, 100, 200, 259, 260].map((ms) => copies(ms).length)).toEqual([3, 2, 1, 1, 0]);
  });

  it("cuts from wall to wall as wide as it hurts, after a thin line that shows the way for 300 ms; of one caster's cuts the newest is the large one", () => {
    const s = quiet();
    const y = s.field.cy;
    const [x, x2] = [s.field.cx - s.field.half, s.field.cx + s.field.half];
    const task = s.view.tasks.find((t) => !t.active)!;
    Object.assign(task, { active: true, kind: "cut", owner: 0, born: s.now, at: s.now + 450, x, y, x2, y2: y, radius: 0.35 * s.a.r });
    expect(s.at(100, "drawUnder")).toEqual([]);
    const line = s.at(200, "drawUnder");
    expect(line.map((d) => [d.kind, d.colour])).toEqual([["stroke", s.inner.fr.inks[0].main]]);
    expect(line[0].width / s.px).toBeCloseTo(3, 6);
    task.active = false;
    s.event(EV_CUT, { slot: 0, x, y, x2, y2: y });
    const cut = fills(s.at(0, "drawFloor"));
    expect(cut.map((d) => d.colour)).toEqual([s.inner.fr.inks[0].main, CLIP.bone]);
    expect(span(cut[0]).bottom - span(cut[0]).top).toBeCloseTo(0.7 * s.a.r, 6);
    expect(cut[0].points[0]).toEqual([x, y]);
    expect(cut[0].points[2]).toEqual([x2, y]);
    expect(span(fills(s.at(200, "drawFloor"))[0]).bottom - y).toBeLessThan(0.3 * s.a.r);
    expect(s.at(260, "drawFloor")).toEqual([]);
    s.event(EV_CUT, { slot: 0, t: s.now + 150, x: s.field.cx, y: y - 80, x2: s.field.cx, y2: y + 80 });
    const both = s.at(160, "drawFloor");
    expect(strokes(both).map((d) => span(d).y)).toEqual([y]);
    expect(fills(both).map((d) => span(d).x)).toEqual([s.field.cx, s.field.cx].map((v) => expect.closeTo(v, 6)));
  });

  it("draws a dashed ring round a slowed fighter, a turning one of short dashes round a confused one, a whole one round an invulnerable or reflecting one", () => {
    const rings = (how: Record<string, unknown>, ms = 0, still = false) => {
      const s = quiet(still);
      Object.assign(s.b, how);
      return strokes(s.at(ms, "drawSigns")).filter((d) => d.colour === CLIP.bone);
    };
    // (an arc is told by four points, a dash's start by one)
    const dashes = (d: Drawn[]) => d.map((v) => v.points.length / 5);
    expect(dashes(rings({ slowUntil: Infinity }))).toEqual([7]);
    expect(dashes(rings({ confusedUntil: Infinity }))).toEqual([14]);
    for (const how of [{ invulnUntil: Infinity }, { reflectUntil: Infinity }, { invulnUntil: Infinity, slowUntil: Infinity, confusedUntil: Infinity }]) expect(dashes(rings(how))).toEqual([1]);
    expect(rings({ confusedUntil: Infinity })[0].points).not.toEqual(rings({ confusedUntil: Infinity }, 100)[0].points);
    same(rings({ confusedUntil: Infinity }, 0, true), rings({ confusedUntil: Infinity }, 100, true));
    // (time that runs slow holds every fighter but the caster's side; a held one has its brackets alone)
    const s = quiet();
    Object.assign(s.view, { slowTimeUntil: s.now + 1000, slowTimeTeam: s.a.team });
    expect(strokes(s.at(0, "drawSigns")).filter((d) => d.colour === CLIP.bone)).toHaveLength(1);
    s.b.frozenUntil = Infinity;
    expect(strokes(s.at(0, "drawSigns")).filter((d) => d.colour === CLIP.bone)).toHaveLength(0);
    expect(fills(s.at(0, "drawSigns"))).toHaveLength(1);
  });

  // --- heavy-rules --- (the merged look's review: a web shot after shot held the ring for two thirds of a fight)
  it("says that a shot slows for 300 ms, once a slow, however many follow; an ability's slow as long as it lasts", () => {
    const s = quiet();
    const rings = (ms: number) => strokes(s.at(ms, "drawSigns")).filter((d) => d.colour === CLIP.bone).length;
    s.b.slowUntil = s.now + 500;
    expect([0, 150, 290].map(rings)).toEqual([1, 1, 1]);
    s.b.slowUntil = s.now + 1200; // (the next shot, while the first one's slow lasts)
    expect([300, 600, 1190].map(rings)).toEqual([0, 0, 0]);
    expect(rings(1200)).toBe(0);
    s.b.slowUntil = s.now + 3000;
    expect([1300, 1500, 1600].map(rings)).toEqual([1, 1, 0]);
    Object.assign(s.view, { slowTimeUntil: s.now + 5000, slowTimeTeam: s.a.team });
    expect([1700, 2900].map(rings)).toEqual([1, 1]);
  });

  it("puts a plus over a healed body for 300 ms, over the chevrons if it has them", () => {
    const s = quiet();
    s.event(EV_HEAL, { slot: 0 });
    const plus = fills(s.at(0, "drawSigns"));
    expect(plus.map((d) => [d.points.length, d.colour])).toEqual([[12, CLIP.bone]]);
    expect(span(plus[0]).bottom).toBeLessThan(s.a.y - s.a.r);
    expect(s.at(290, "drawSigns")).not.toEqual([]);
    expect(s.at(300, "drawSigns")).toEqual([]);
    Object.assign(s.a, { dmgMulUntil: s.now + 1000, dmgMul: 1.5 });
    const both = fills(s.at(0, "drawSigns"));
    expect(both).toHaveLength(2);
    expect(span(both[1]).bottom).toBeLessThan(span(both[0]).top);
  });

  it("shows a summoned body as the look's own, small and without a number, a decoy as an outline, a trap as a ring of teeth that lights up when it is armed", () => {
    const s = quiet();
    const body = vi.spyOn((s.inner as unknown as { houseBodies: { drawBody: (...a: unknown[]) => void } }).houseBodies, "drawBody");
    const m = s.view.minions.find((v) => !v.active)!;
    Object.assign(m, { active: true, owner: 0, summon: true, trap: false, x: 100, y: 100, r: 0.6 * s.a.r, born: s.now, until: Infinity });
    expect(texts(s.at(200, "drawUnder"))).toEqual([]);
    expect(body.mock.calls.map((c) => c.slice(3, 6))).toEqual([[100, 100, 0.6 * s.a.r]]);
    s.at(0, "drawUnder");
    expect(body.mock.calls[1][5]).toBeLessThan(0.3 * s.a.r);
    m.summon = false;
    const decoy = s.at(200, "drawUnder");
    expect(body).toHaveBeenCalledTimes(2);
    expect(decoy.map((d) => [d.kind, d.colour])).toEqual([["fill", CLIP.ground], ["stroke", s.inner.fr.inks[0].main]]);
    expect(span(decoy[1]).r + decoy[1].width / 2).toBeCloseTo(m.r, 6);
    Object.assign(m, { trap: true, armedAt: s.now + 500 });
    const [dim, lit] = [s.at(400, "drawUnder"), s.at(500, "drawUnder")];
    same(dim, lit);
    expect(new Set(lit.map((d) => d.colour))).toEqual(new Set([s.inner.fr.inks[0].main]));
    expect(dim[0].colour).not.toBe(lit[0].colour);
  });

  it("builds a bone wall out from its middle where the rules have it, two thin bars if it only stops shots, and ties the pulled to the one that pulls", () => {
    const s = quiet();
    const w = s.view.walls.find((v) => !v.active)!;
    Object.assign(w, { active: true, owner: 0, team: s.a.team, x1: 100, y1: 200, x2: 180, y2: 200, born: s.now, until: Infinity, solid: true });
    const at = (ms: number) => s.at(ms, "drawUnder").filter((d) => d.colour === CLIP.bone).map(span);
    expect(at(200)).toMatchObject([{ x: 140, y: 200, r: 40 }]);
    expect(at(0)[0].r).toBeLessThan(20);
    expect(strokes(s.at(200, "drawUnder")).map((d) => d.colour)).toEqual([CLIP.bone, s.inner.fr.inks[0].main]);
    w.solid = false;
    expect(at(200)).toHaveLength(2);
    w.active = false;
    Object.assign(s.b, { pullBy: 0, pullUntil: s.now + 700 });
    const rope = s.at(0, "drawUnder");
    expect(rope.map((d) => [d.kind, d.colour])).toEqual([["stroke", s.inner.fr.inks[0].main]]);
    expect(rope[0].points).toEqual([[s.a.x, s.a.y], [s.b.x, s.b.y]]);
  });

  it("marks a fused charge with a small ring that closes on it as the fuse burns, and four short marks where it will hurt to", () => {
    const s = quiet();
    Object.assign(s.view.tasks.find((t) => !t.active)!, { active: true, kind: "shock", owner: 0, born: s.now, at: s.now + 1000, x: 200, y: 200, radius: 90 });
    const seen = [0, 500, 990].map((ms) => strokes(s.at(ms, "drawUnder")));
    for (const d of seen) {
      expect(d).toHaveLength(2);
      // (an arc's start is a point of its own: the marks are four arcs of one path, on the reach)
      expect(d[0].points).toHaveLength(20);
      for (const i of [0, 5, 10, 15]) expect(Math.hypot(d[0].points[i][0] - 200, d[0].points[i][1] - 200)).toBeCloseTo(90, 6);
    }
    const sizes = seen.map((d) => span(d[1]).r);
    expect(sizes[0]).toBeCloseTo(1.8 * s.a.r, 6);
    expect(sizes[1]).toBeLessThan(sizes[0]);
    expect(sizes[2]).toBeLessThan(0.4 * s.a.r);
    expect(s.at(1000, "drawUnder")).toEqual([]);
  });

  it("shows for every one of the roster's 26 effects, under reduced motion too", () => {
    type Stage = ReturnType<typeof quiet>;
    const minion = (s: Stage, more: Record<string, unknown>) => Object.assign(s.view.minions.find((v) => !v.active)!, { active: true, owner: 0, summon: false, trap: false, x: 100, y: 100, r: 10, born: s.now, until: Infinity }, more);
    /** What a cast leaves in the view (`castEffect()`); a string: whose drawing it is instead. */
    const casts: Record<FlPrimitive, ((s: Stage) => unknown) | string> = {
      lightning: (s) => s.event(EV_LIGHTNING, { slot: 0, x: s.b.x, y: s.b.y }),
      shockwave: (s) => s.event(EV_SHOCK, { slot: 0, value: 100 }),
      arenaCuts: (s) => s.event(EV_CUT, { slot: 0, x: 60, y: 60, x2: 390, y2: 390 }),
      beam: (s) => beam(s),
      drain: (s) => Object.assign(s.a, { drainUntil: Infinity, targetSlot: 1 }),
      pull: (s) => Object.assign(s.b, { pullUntil: Infinity, pullBy: 0 }),
      fireRing: (s) => Object.assign(s.a, { fireRingUntil: Infinity, fireRingRadius: 60, fireRingShape: "flames" }),
      giantHit: (s) => s.event(EV_SHOCK, { slot: 0, aux: 2, value: 30 }),
      damageBurst: (s) => Object.assign(s.a, { dmgMulUntil: Infinity, dmgMul: 2 }),
      attackSpeedBurst: (s) => Object.assign(s.a, { atkMulUntil: Infinity, atkMul: 2 }),
      speedBurst: (s) => {
        Object.assign(s.a, { speedMulUntil: Infinity, speedMul: 2, trailHead: 0, trailCount: 10 });
        for (let i = 0; i < 10; i++) [s.a.trail[2 * i], s.a.trail[2 * i + 1]] = [s.a.x - (10 - i) * 0.2 * s.a.r, s.a.y];
      },
      blinkStrike: (s) => s.event(EV_BLINK, { slot: 0, x: 100, y: 100, x2: 300, y2: 200 }),
      freezeAll: (s) => Object.assign(s.b, { frozenUntil: Infinity }),
      choke: (s) => Object.assign(s.b, { heldBy: 0 }),
      trap: (s) => minion(s, { trap: true }),
      slowTime: (s) => Object.assign(s.view, { slowTimeUntil: Infinity, slowTimeTeam: s.a.team }),
      confuse: (s) => Object.assign(s.b, { confusedUntil: Infinity }),
      invulnerable: (s) => Object.assign(s.a, { invulnUntil: Infinity }),
      reflect: (s) => Object.assign(s.a, { reflectUntil: Infinity }),
      heal: (s) => s.event(EV_HEAL, { slot: 0 }),
      summon: (s) => minion(s, { summon: true }),
      decoys: (s) => minion(s, {}),
      wall: (s) => Object.assign(s.view.walls.find((v) => !v.active)!, { active: true, owner: 0, x1: 100, y1: 200, x2: 180, y2: 200, born: s.now, until: Infinity, solid: true }),
      volley: "the shots (houseProjectiles.ts, `drawShots()`)",
      disarm: "the faint weapon (houseWeapons.ts)",
      transform: "the grown body (houseBodies.ts)",
    };
    expect(Object.keys(casts).sort()).toEqual([...FL_ABILITY_PRIMITIVES].sort());
    for (const still of [false, true])
      for (const [name, cast] of Object.entries(casts)) {
        if (typeof cast === "string") continue;
        const s = quiet(still);
        const drawn = () => (["drawFloor", "drawUnder", "drawSigns"] as const).flatMap((part) => s.at(20, part));
        expect(drawn(), name).toEqual([]);
        cast(s);
        expect(drawn().length, `${name}${still ? ", reduced motion" : ""}`).toBeGreaterThan(0);
        // (only the look's own set and the caster's colours)
        for (const d of drawn()) expect(d.alpha, name).toBe(1);
      }
  });

  it("asks nothing of the old painters", () => {
    const s = quiet();
    const layer = s.layer as unknown as { fx: Record<string, unknown>; projectiles: Record<string, unknown> };
    const spies = [layer.fx, layer.projectiles].flatMap((o) =>
      Object.getOwnPropertyNames(Object.getPrototypeOf(o))
        .filter((n) => n.startsWith("draw"))
        .map((n) => vi.spyOn(o as Record<string, () => void>, n)),
    );
    expect(spies.length).toBeGreaterThan(10);
    for (const part of ["drawFloor", "drawUnder", "drawSigns", "drawChips", "drawNumbers", "word"] as const) s.at(0, part);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("the old painters under the heavy rules", () => {
  /** A fight in a look of old, a bullet, a hammer and a beam in the air, and what the old painters draw of them. */
  const scene = (factors: Partial<Pick<FlFighter, "shotK" | "sizeK">>, size: number) => {
    vi.stubGlobal("document", fakeDocument());
    const engine = engineOf("mode=fightLeague&flRu=heavy&fl1=thor&fl2=loki", 3);
    const view = engine.getFightLeagueView();
    while (view.timeMs < 900) step(engine);
    const layer = new FightLeagueLayer() as unknown as Inner & { projectiles: FlProjectilesPainter; fx: FlFxPainter };
    layer.begin(view, options());
    expect(layer.fr.house).toBeFalsy();
    for (const p of view.projectiles) p.active = false;
    Object.assign(view.fighters[0], factors);
    [["bullet", PK_SHOT], ["hammer", PK_HAMMER]].forEach(([shape, kind], i) => {
      const p = view.projectiles[i];
      Object.assign(p, { active: true, kind, shape, owner: 0, weapon: -1, team: 0, born: 0, x: 200, y: 100 + 100 * i, vx: 500, vy: 0, r: 5 * size, giant: 0, spin: 0, trailHead: 0, trailCount: 3 });
      for (let k = 0; k < p.trail.length / 2; k++) [p.trail[2 * k], p.trail[2 * k + 1]] = [200 - 400, p.y];
    });
    const b = view.beams[0];
    Object.assign(b, { active: true, owner: 0, ability: false, born: view.timeMs - 100, until: view.timeMs + 100, width: 8 * size, x0: 50, y0: 300, x1: 400, y1: 300 });
    const shot = vi.spyOn(layer.projectiles, "shotSprite");
    const rec = recorder();
    layer.projectiles.drawBeams(rec.g, layer.fr, view);
    layer.projectiles.drawProjectiles(rec.g, layer.fr, view);
    return { view, layer, rec, r: view.fighters[0].r, sizes: shot.mock.calls.map((c) => c[1]), strokes: rec.drawn.filter((d) => d.kind === "stroke") };
  };

  it("draw a shot and a beam as large as they hit, once and not twice grown, and a tracer in proportion", () => {
    const one = scene({ shotK: 1, sizeK: 1 }, 1);
    const big = scene({ shotK: 1.6, sizeK: 1.3 }, 1.6);
    expect(one.sizes).toEqual([5, 5]);
    expect(big.sizes).toEqual([8, 8]);
    const beamWidth = (s: typeof one) => s.strokes.filter((d) => d.points.length === 2 && d.points[0][1] === 300)[1].width;
    expect([beamWidth(one), beamWidth(big)]).toEqual([8, 12.8].map((v) => expect.closeTo(v, 6)));
    const tracer = (s: typeof one) => s.strokes.find((d) => d.points[0][1] === 100 && d.points.every((p) => p[1] === 100))!;
    const long = (s: typeof one) => 200 - tracer(s).points.at(-1)![0];
    expect(long(one)).toBeCloseTo(1.5 * one.r, 6);
    expect(long(big)).toBeCloseTo(1.6 * 1.5 * big.r, 6);
    expect(tracer(big).width / tracer(one).width).toBeCloseTo(1.6, 6);
  });

  it("draw no opening under the heavy rules, and the same as ever under the classic ones", () => {
    const { view, layer } = scene({}, 1);
    const drawn = (rules: FightLeagueView["rules"], openerAge: number) => {
      view.rules = rules;
      const rec = recorder();
      layer.fx.drawOpener(rec.g, Object.assign(Object.create(layer.fr) as FlFrame, { openerAge, pal: { ...layer.fr.pal, noir: true } }), view);
      return rec.drawn.length;
    };
    const ages = Array.from({ length: 80 }, (_, i) => 20 * i);
    expect(ages.reduce((n, a) => n + drawn("heavy", a), 0)).toBe(0);
    expect(ages.reduce((n, a) => n + drawn("classic", a), 0)).toBeGreaterThan(20);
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
