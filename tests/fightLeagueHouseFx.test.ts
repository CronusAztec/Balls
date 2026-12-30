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
import { HOUSE_CHIP_MS, HOUSE_NUMBER_MS, HOUSE_WEDGE_MS, designPx, houseNumberPx, houseNumberText, type HouseFx } from "@/components/simulator/fightLeague/houseFx";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { CLIP } from "@/lib/clipLook";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { EV_BLOCK, EV_CLASH, EV_POP, FL_BLOW_CAP, FL_EVENT_CAP, type FightLeagueView } from "@/lib/physics/modes/fightLeague";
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

type Inner = { begin(view: FightLeagueView, o: FightLeagueRenderOptions): void; fr: FlFrame; houseFx: HouseFx };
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
    inner.begin(view, opts);
    const rec = recorder();
    if (part === "drawNumbers") inner.houseFx.drawNumbers(rec.g, inner.fr, view, opts.labels);
    else inner.houseFx[part](rec.g, inner.fr, view);
    endHouse();
    view.timeMs = real;
    return rec.drawn;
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
  return { engine, view, layer, inner, at, blow, event };
}
const fills = (drawn: Drawn[]) => drawn.filter((d) => d.kind === "fill");
const texts = (drawn: Drawn[]) => drawn.filter((d) => d.kind === "text");
const same = (a: Drawn[], b: Drawn[]) => expect(a.map((d) => d.points)).toEqual(b.map((d) => d.points));

describe("the chips and the wedges of a blow", () => {
  it("are two chips for 140 ms under 8 %, three for 200 ms from there, and from 12 % six wedges behind the bodies for 340 ms, all in the victim's colour", () => {
    const seen: number[][] = [];
    for (const share of [0.03, 0.079, 0.08, 0.119, 0.12, 0.3]) {
      const s = stage();
      s.blow(share);
      const chips = fills(s.at(0, "drawChips"));
      const wedges = fills(s.at(0, "drawFloor"));
      const last = (part: "drawChips" | "drawFloor") => {
        let ms = 0;
        while (s.at(ms, part).length > 0) ms += 10;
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
    const out = fills(s.at(0, "drawFloor"))[0].points.map(([x, y]) => Math.hypot(x - b.x, y - b.y) / r);
    expect(Math.max(...out)).toBeGreaterThan(1.8);
  });

  it("open for the last blow whatever its size, with no chip and no number", () => {
    const s = stage();
    s.blow(0.02, { ko: 2 });
    expect(fills(s.at(0, "drawFloor")).map((d) => d.shapes)).toEqual([6]);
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
    expect(fills(s.at(HOUSE_WEDGE_MS - 1, "drawFloor"))).toHaveLength(1);
    expect(s.at(HOUSE_WEDGE_MS, "drawFloor")).toEqual([]);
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

describe("a whole fight in the house look", () => {
  for (const [name, query, reducedMotion] of [
    ["a heavy duel", HEAVY, false],
    ["a classic duel", `${PLATE}&fl1=goku&fl2=naruto`, false],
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
