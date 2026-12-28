import { afterEach, describe, expect, it, vi } from "vitest";
import { startSettings } from "@/lib/studioLooks";
import { settingsFromSearchParams } from "@/lib/settings";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { cardQuery } from "@/lib/thumbnails/heroMoments";
import type { SimulatorSettings } from "@/lib/settings";
import { DEFAULT_STRING_BATTLE_LABELS, SB_HUD_STEADY_ROW, StringBattleLayer, sbHeldVerdict, type StringBattleRenderOptions } from "@/components/simulator/stringBattleRenderer";
import { DEFAULT_STRING_CIRCLE_LABELS, STRIP_RETURN_MS, STRIP_ZERO_HOLD_MS, StringCircleLayer, verdictShares, type StringCircleRenderOptions } from "@/components/simulator/stringCircleRenderer";

/**
 * --- string-battle-first-look --- (round four M1.1) What String Battle's overlay draws on its start look (the clip limit of 25 s
 * with the steady verdict, the web style; lib/clipPacing.ts STRING_BATTLE_START): the winner banner's second line says what crowned
 * the winner – MOST THREADS HELD – where the steady threads did it and the HUD agrees, the kills elsewhere; the HUD's rows leave out
 * the kill pips and grow their type inside the same box. And (--- string-circle-strip ---) String Circle's standings strip leaves
 * out the chips that would read 0% while the battle is on, and shows every team still in from the verdict on.
 */

const STEP = 1000 / 60;
const PHONE = { width: 450, height: 450 };

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A 2D context that records the texts drawn (with the font they were drawn in) and the circles; everything else is a no-op. */
function recordingCtx() {
  const texts: { text: string; x: number; y: number; font: string }[] = [];
  const circles: { x: number; y: number; r: number }[] = [];
  const target: Record<string, unknown> = {
    font: "",
    fillText: (text: string, x: number, y: number) => texts.push({ text: String(text), x, y, font: String(target.font) }),
    measureText: (text: string) => ({ width: 0.6 * (Number(/(\d+)px/.exec(String(target.font))?.[1]) || 10) * String(text).length }),
    arc: (x: number, y: number, r: number) => circles.push({ x, y, r }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const ctx = new Proxy(target, {
    get: (t, key) => (typeof key === "string" && !(key in t) ? (t[key] = () => {}) : t[key as string]),
    set: (t, key, value) => {
      t[key as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  return { ctx, texts, circles };
}

/** A battle of `settings` in the phone's world, played to its verdict (or to `untilMs`). */
function played(settings: SimulatorSettings, seed: number, untilMs = Infinity) {
  const request = finderRequestOfSettings(settings, PHONE, 120);
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  const view = engine.getStringBattleView();
  while (!view.finished && engine.getElapsedMs() < untilMs) {
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
  }
  return { engine, view };
}

/** The texts the web style's overlay draws 0.6 s after the verdict: the HUD's and the banner's. */
function overlayTexts(settings: SimulatorSettings, seed: number) {
  const { engine, view } = played(settings, seed);
  const layer = new StringBattleLayer();
  const rec = recordingCtx();
  const o: StringBattleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_BATTLE_LABELS, nowMs: view.finishedMs + 600, simDtMs: 0, contacts: null, width: PHONE.width, height: PHONE.height };
  layer.drawStage(rec.ctx, view, engine.getBalls(), o);
  rec.texts.length = 0;
  rec.circles.length = 0;
  layer.drawOverlay(rec.ctx, view, o, { inset: 0, dtMs: 0, teamBanner: false });
  return { view, layer, ...rec, drawn: rec.texts.map((t) => t.text) };
}

const HELD = DEFAULT_STRING_BATTLE_LABELS.held!;
const KILLS = /^\d+ kills?$/;

describe("--- string-battle-first-look --- String Battle's winner banner on its start look", () => {
  const start = startSettings("stringBattle");

  it("starts without the FLASHING LIGHTS badge, which a bare link keeps", () => {
    expect(start.sbBadge).toBe(false);
    const { drawn } = overlayTexts(start, 2);
    expect(drawn).not.toContain(DEFAULT_STRING_BATTLE_LABELS.badgeTop);
    expect(overlayTexts(settingsFromSearchParams(new URLSearchParams("mode=stringBattle&sbd=25&sbv=1")), 2).drawn).toContain(DEFAULT_STRING_BATTLE_LABELS.badgeTop);
  });

  it("says MOST THREADS HELD where the steady threads crowned the winner at the clip limit, two or more still in", { timeout: 60_000 }, () => {
    // seeds 1, 3 and 12 end at 25 s with two balls in, the HUD's THREADS column showing none ahead of the winner (before, seed 1
    // read "VIOLET WINS / KILLS: 2" and seed 12 "AQUA WINS / KILLS: 0", as did seeds 8, 15, 25, 27 and 35 of 1–40)
    for (const seed of [1, 3, 12]) {
      const { view, drawn } = overlayTexts(start, seed);
      expect([seed, Math.round(view.finishedMs), view.alive > 1, view.winner >= 0, sbHeldVerdict(view)]).toEqual([seed, 25_000, true, true, true]);
      expect([seed, drawn.includes(HELD), drawn.some((t) => KILLS.test(t))]).toEqual([seed, true, false]);
    }
  });

  it("keeps the kills on a knockout, under the lives rule, without the steady verdict, and where the HUD shows another ball ahead", { timeout: 60_000 }, () => {
    const cases: [string, SimulatorSettings, number][] = [
      ["one ball left (seed 2, at 21.85 s)", start, 2],
      ["the lives rule's clip-limit verdict, four still in", { ...start, sbLife: "lives", sbDuration: 5 }, 1],
      ["a 1.17.0 link's clip limit, the verdict of one step", settingsFromSearchParams(new URLSearchParams("mode=stringBattle&sbd=25")), 1],
      // (the steady verdict crowned HOTPINK on its average with 5 live threads at the limit, ACID's 6 on the HUD)
      ["the HUD's THREADS column shows another survivor ahead (seed 66)", start, 66],
    ];
    for (const [label, settings, seed] of cases) {
      const { view, drawn } = overlayTexts(settings, seed);
      expect([label, view.winner >= 0, sbHeldVerdict(view), drawn.includes(HELD), drawn.some((t) => KILLS.test(t))]).toEqual([label, true, false, false, true]);
    }
    const ahead = overlayTexts(start, 66).view;
    const threads = ahead.fighters.filter((f) => f.alive).map((f) => f.strings.length);
    expect([ahead.alive, Math.max(...threads) > ahead.fighters[ahead.winner].strings.length]).toEqual([2, true]);
  });

  it("draws the HUD's rows without the kill pips and in larger type, in the box it has with them", () => {
    const steady = overlayTexts(start, 1);
    const oneStep = overlayTexts({ ...start, sbSteady: false }, 1);
    const px = (font: string) => Number(/(\d+)px/.exec(font)?.[1]);
    const nameFont = (r: typeof steady) => r.texts.find((t) => t.text === "Violet")!.font; // --- plate-redesign --- (the palette's name in sentence case, in every look)
    const fs = Math.max(8, 0.018 * PHONE.width);
    expect([px(nameFont(oneStep)), px(nameFont(steady))]).toEqual([Math.round(fs), Math.round(SB_HUD_STEADY_ROW * PHONE.width)]);
    // the pips (radius 0.26 × the HUD's type): three a row with the kills, none under the steady verdict
    const pips = (r: typeof steady) => r.circles.filter((c) => Math.abs(c.r - 0.26 * fs) < 1e-6).length;
    expect([pips(oneStep), pips(steady)]).toEqual([3 * 4, 0]);
    // the same box: the title at its left edge, the figures at its right one, the WEB line at its foot
    const at = (r: typeof steady, text: string | RegExp) => r.texts.find((t) => (typeof text === "string" ? t.text === text : text.test(t.text)))!;
    expect([at(steady, "String battle").x, at(steady, "String battle").y, at(steady, /^Web \d+$/).y]).toEqual([at(oneStep, "String battle").x, at(oneStep, "String battle").y, at(oneStep, /^Web \d+$/).y]);
    const figureX = (r: typeof steady) => new Set(r.texts.filter((t) => /^\d+$/.test(t.text) && t.x > PHONE.width / 2).map((t) => t.x));
    expect([...figureX(steady)]).toEqual([...figureX(oneStep)]);
    expect(figureX(steady).size).toBe(1);
  });
});

describe("--- string-circle-strip --- String Circle's standings strip", () => {
  const card = settingsFromSearchParams(new URLSearchParams(cardQuery("stringBattle")));

  /** The chips' percentages the strip draws at `atMs` of the card's run on `seed` (Infinity: at the verdict), with the strip's top. */
  const strip = (seed: number, atMs: number) => {
    const { engine, view } = played(card, seed, atMs);
    const layer = new StringCircleLayer();
    const rec = recordingCtx();
    const o: StringCircleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: engine.getElapsedMs(), width: PHONE.width, height: PHONE.height };
    layer.drawStage(rec.ctx, view, engine.getBalls(), o);
    rec.texts.length = 0;
    layer.drawOverlay(rec.ctx, view, o, { inset: 0, dtMs: 0, teamBanner: true });
    const zeros = view.fighters.filter((f) => f.alive && Math.round(100 * (verdictShares(view)[f.slot] ?? 0)) === 0).length;
    return { finished: view.finished, alive: view.alive, zeros, chips: rec.texts.filter((t) => /^\d+%$/.test(t.text)).map((t) => t.text), top: layer.stripTop };
  };

  it("leaves out the chips that would read 0% while the battle is on, keeping its band", { timeout: 60_000 }, () => {
    // card seed 5: three teams of four at 0% in the second frame, and one at 10.03–10.93 s (each drawn by a layer that has drawn
    // nothing of the run before, so no chip has shown yet: the next test draws whole runs)
    const first = strip(5, 30);
    expect([first.finished, first.alive, first.zeros, first.chips]).toEqual([false, 4, 3, ["1%"]]);
    const late = strip(5, 10_500);
    expect([late.finished, late.zeros > 0, late.chips.length]).toEqual([false, true, late.alive - late.zeros]);
    expect(late.chips.length).toBeGreaterThan(0);
    expect(late.chips).not.toContain("0%");
    // the band the strip keeps (the captions and the watermark stay above it) is the same, chips or none
    expect(Number.isFinite(first.top)).toBe(true);
    expect(first.top).toBe(late.top);
  });

  it("shows every team still in from the verdict on, 0% included", { timeout: 60_000 }, () => {
    // card seed 5: three balls in at the verdict, none of them holding the frozen rim
    const end = strip(5, Infinity);
    expect([end.finished, end.alive, end.chips]).toEqual([true, 3, ["0%", "0%", "0%"]]);
  });

  // (round four M1 review) a team's share hovers about the 0.5 % that rounds to 1 % for seconds as it loses or wins back the last
  // of its rim: left to the share alone, the centred strip changed its chips 28–60 times a run on these seeds, some chips gone for
  // one frame. Measured when this was written, the card's seeds 1–12 in the phone's world, drawn every frame: 4–8 changes a run
  // with 1–2 knockouts (at most 6 beyond them, the first chips coming in among them), no chip back within 1 s of leaving, a shown
  // chip at 0 % for 0.80 s at most (and 3,355 chip-frames at 0 % of 18,000, against 5,125 with every chip kept)
  it("keeps a chip through a short 0% and brings none back soon after it left, so the strip holds still", { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const request = finderRequestOfSettings(card, PHONE, 60);
      const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
      const view = engine.getStringBattleView();
      const layer = new StringCircleLayer();
      const rec = recordingCtx();
      let changes = 0;
      let knockouts = 0;
      let alive = view.alive;
      let longestZero = 0;
      let backSoon = 0;
      let prev: Set<number> | null = null;
      const leftAt = new Map<number, number>();
      const zeroSince = new Map<number, number>();
      while (!view.finished && engine.getElapsedMs() < 60_000) {
        engine.update(STEP, 0);
        engine.consumeSoundEvents();
        const t = engine.getElapsedMs();
        const o: StringCircleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_CIRCLE_LABELS, nowMs: t, width: PHONE.width, height: PHONE.height };
        layer.drawStage(rec.ctx, view, engine.getBalls(), o);
        rec.texts.length = 0;
        layer.drawOverlay(rec.ctx, view, o, { inset: 0, dtMs: STEP, teamBanner: true });
        if (view.finished) break;
        const shown = new Set(layer.stripSlots);
        // the strip draws a chip for every slot it names, and only those
        expect([seed, rec.texts.filter((x) => /^\d+%$/.test(x.text)).length]).toEqual([seed, shown.size]);
        const share = verdictShares(view);
        for (const slot of shown) {
          if (Math.round(100 * (share[slot] ?? 0)) === 0) {
            if (!zeroSince.has(slot)) zeroSince.set(slot, t);
            longestZero = Math.max(longestZero, t - zeroSince.get(slot)!);
          } else zeroSince.delete(slot);
          if (prev && !prev.has(slot) && leftAt.has(slot) && t - leftAt.get(slot)! < STRIP_RETURN_MS) backSoon++;
        }
        for (const slot of prev ?? []) {
          if (shown.has(slot)) continue;
          leftAt.set(slot, t);
          zeroSince.delete(slot);
        }
        if (view.alive < alive) knockouts += alive - view.alive;
        alive = view.alive;
        if (prev && (prev.size !== shown.size || [...shown].some((slot) => !prev!.has(slot)))) changes++;
        prev = shown;
      }
      expect([seed, view.finished, backSoon, longestZero <= STRIP_ZERO_HOLD_MS + STEP, changes - knockouts <= 8]).toEqual([seed, true, 0, true, true]);
    }
  });
});
// --- end string-battle-first-look ---

// --- neon-web-paint --- the neon style's painted web: at 60 fps each line's alpha was rounded to nothing, so the page and the
// fast export of Neon Web showed bare threads, and only a page slower than 60 fps painted the web its gallery words describe
describe("--- neon-web-paint --- String Battle's neon web builds at every frame rate", () => {
  /** The light (alpha × lines' strokes) each battle paints into the layer from 1 s to 3 s, drawing every `everySteps` steps. */
  function paintedLight(everySteps: number) {
    const settings = settingsFromSearchParams(new URLSearchParams("mode=stringBattle&sbv=1&sbd=25&sbst=neon&sbb=0"));
    const { engine, view } = played(settings, 101, 1000);
    const { ctx } = recordingCtx();
    let light = 0;
    ctx.stroke = () => {
      if (ctx.globalCompositeOperation !== "lighter" || ctx.lineWidth !== 1) return;
      const alpha = Number(/^rgba\([^)]*,\s*([\d.]+)\)$/.exec(String(ctx.strokeStyle))?.[1] ?? 1);
      light += alpha * (ctx.globalAlpha ?? 1);
    };
    const layer = new StringBattleLayer();
    const o: StringBattleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: DEFAULT_STRING_BATTLE_LABELS, nowMs: 0, simDtMs: 0, contacts: null, width: PHONE.width, height: PHONE.height };
    for (let step = 1; step <= 120; step++) {
      engine.update(STEP, 0);
      if (step % everySteps) continue;
      layer.drawStage(ctx, view, engine.getBalls(), { ...o, nowMs: engine.getElapsedMs(), simDtMs: everySteps * STEP });
    }
    return light;
  }

  it("paints as much in two seconds at 60, 30 and 20 frames a second", () => {
    const at60 = paintedLight(1);
    expect(at60).toBeGreaterThan(5); // (four balls' lines at 0.018 a frame: 120 × 4 × 0.018 = 8.6)
    expect(paintedLight(2) / at60).toBeCloseTo(1, 1);
    expect(paintedLight(3) / at60).toBeCloseTo(1, 1);
  });
});
