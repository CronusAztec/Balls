import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { labGameKey, labGameOf, stageWordsKey } from "@/lib/labGame";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import type { PhysicsEngine } from "@/lib/physics/engine";
import type { ModeId } from "@/lib/physics/types";
import { BLUEPRINT_PRESET_IDS } from "@/lib/physics/modes/blueprint";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { BlueprintLayer, DEFAULT_BLUEPRINT_LABELS, endTitle } from "@/components/simulator/blueprintRenderer";
import { EndBannerLayer } from "@/components/simulator/endBanner";
import { ArenaLayer, DEFAULT_ARENA_LABELS, type ArenaRenderOptions } from "@/components/simulator/arenaRenderer";
import { fakeCanvas } from "./fakeCanvas";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- lab-stage-name --- --- run-verdict --- (round four M3.3) The studio names the Mode Lab game it plays (lib/labGame.ts): the
 * stage strip and the canvas's label say "Last One In" and its one-liner, not "Mode Lab", in en, pl and es, while a Blueprint of a
 * link keeps "Mode Lab". And the canvas hands the page the verdict it drew (Canvas.tsx getVerdict), from each of its three
 * sources: Mode Lab's end banner, a mode's end banners of the stack and the verdict plates the modes draw themselves.
 */

const ROOT = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const MESSAGES = { en, pl, es } as const;

/** Whether `key` (dotted) names a message of `messages`, as the page's `t.has` answers. */
function hasIn(messages: unknown) {
  return (key: string) => {
    let at: unknown = messages;
    for (const part of key.split(".")) at = at && typeof at === "object" ? (at as Record<string, unknown>)[part] : undefined;
    return typeof at === "string";
  };
}
function message(messages: unknown, key: string): string {
  return key.split(".").reduce<unknown>((at, part) => (at as Record<string, unknown>)[part], messages) as string;
}

const lab = (patch: Partial<SimulatorSettings>): SimulatorSettings => ({ ...defaultSettings("blueprint"), ...patch });

describe("the studio names the Mode Lab game it plays (lab-stage-name)", () => {
  it("knows the game of a catalog link, and none of a Blueprint of a link or of another mode", () => {
    expect(labGameOf(lab({ blPreset: "lastIn" }))).toBe("lastIn");
    expect(labGameKey(lab({ blPreset: "lastIn" }))).toBe("Blueprints.lastIn");
    expect(labGameOf(lab({ blPreset: "lastIn", blSpec: "b1.something" }))).toBeNull();
    expect(labGameKey(lab({ blPreset: "lastIn", blSpec: "b1.something" }))).toBeNull();
    expect(labGameOf({ ...defaultSettings("classic"), blPreset: "lastIn" })).toBeNull();
    expect(labGameKey(defaultSettings("classic"))).toBeNull();
    // the link base plays the catalog's first game, which is named too
    expect(labGameOf(defaultSettings("blueprint"))).toBe(defaultSettings("blueprint").blPreset);
  });

  it("names every catalog game by its own name and one-liner in en, pl and es, and Mode Lab where there is no game", () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const has = hasIn(messages);
      for (const id of BLUEPRINT_PRESET_IDS) {
        const key = stageWordsKey(lab({ blPreset: id }), has);
        expect(key, `${locale} ${id}`).toBe(`Blueprints.${id}`);
        expect(message(messages, `${key}.name`).length, `${locale} ${id}`).toBeGreaterThan(2);
        expect(message(messages, `${key}.description`).length, `${locale} ${id}`).toBeGreaterThan(20);
      }
      // a Blueprint of a link (its name is its author's), an unknown game and every other mode keep the mode's words
      expect(stageWordsKey(lab({ blPreset: "lastIn", blSpec: "b1.x" }), has), locale).toBe("Modes.blueprint");
      expect(stageWordsKey(lab({ blPreset: "noSuchGame" }), has), locale).toBe("Modes.blueprint");
      expect(stageWordsKey(defaultSettings("battle"), has), locale).toBe("Modes.battle");
    }
    // the strip's words and the canvas's label for blp=lastIn (the smoke block lab-stage-name checks them on the page)
    const named = Object.fromEntries(
      Object.entries(MESSAGES).map(([locale, messages]) => {
        const key = stageWordsKey(lab({ blPreset: "lastIn" }), hasIn(messages));
        return [locale, { strip: message(messages, `${key}.name`), label: `${message(messages, `${key}.name`)}. ${message(messages, `${key}.description`)}` }];
      }),
    );
    expect(named.en.strip).toBe("Last One In");
    expect(named.pl.strip).toBe("Ostatni w środku");
    expect(named.es.strip).toBe("El último dentro");
    for (const [locale, { strip, label }] of Object.entries(named)) {
      expect(label.startsWith(`${strip}. `), locale).toBe(true);
      expect(label, locale).not.toContain(message(MESSAGES[locale as keyof typeof MESSAGES], "Modes.blueprint.name"));
    }
  });

  it("is what the page's strip and stage label say (Simulator.tsx), with no catalog import in the page's module", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain("modeName={t(`${stageWordsKey(s, t.has)}.name`)}");
    expect(sim).toContain("stageLabel={`${t(`${stageWordsKey(s, t.has)}.name`)}. ${t(`${stageWordsKey(s, t.has)}.description`)}`}");
    expect(read("src/lib/labGame.ts")).not.toMatch(/from "@\/lib\/blueprint/);
  });
});

/** A run of `mode` in the page's 800 × 450 world, played until it is over (at most `maxSec`), then `moreSec` on. */
function playToEnd(mode: ModeId, patch: Partial<SimulatorSettings>, seed: number, moreSec = 0, maxSec = 90): PhysicsEngine {
  const s = { ...defaultSettings(mode), ...patch } as SimulatorSettings;
  const f = finderRequestOfSettings(s, { width: 800, height: 450 }, 60);
  const e = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, seed) as PhysicsEngine;
  for (let frame = 0; frame < maxSec * 60 && !e.isSimulationFinished(); frame++) e.update(1000 / 60, 0);
  expect(e.isSimulationFinished(), `${mode} seed ${seed}`).toBe(true);
  for (let frame = 0; frame < Math.round(60 * moreSec); frame++) e.update(1000 / 60, 0);
  return e;
}
const ctxOf = (w = 800, h = 450) => fakeCanvas(w, h).ctx as unknown as CanvasRenderingContext2D;
const canvases = (w: number, h: number) => fakeCanvas(w, h) as unknown as HTMLCanvasElement;
const ARENA_OPTIONS: ArenaRenderOptions = { wallColor: () => "#38bdf8", wallThickness: 4, showWallGlow: true, showGlow: false, showTrails: true, roster: null, showNames: false, numbers: true, labels: DEFAULT_ARENA_LABELS };

describe("the canvas hands the page the verdict it drew (run-verdict)", () => {
  it("Mode Lab: the end banner's title as drawn, none before the finish or on a frame without it", () => {
    const e = playToEnd("blueprint", { blPreset: "lastIn" }, 1);
    const view = e.getBlueprintView()!;
    expect(view.result.finished).toBe(true);
    const layer = new BlueprintLayer(canvases);
    layer.drawOverlay(ctxOf(), view, DEFAULT_BLUEPRINT_LABELS, 0);
    expect(layer.bannerTitle.length).toBeGreaterThan(3);
    expect(layer.bannerTitle).toBe(endTitle(view, DEFAULT_BLUEPRINT_LABELS));
    expect(layer.bannerTitle).toMatch(/STAYS IN$/);
    // a new run: its first frame draws no banner, and the title goes with it
    const f = finderRequestOfSettings(lab({ blPreset: "lastIn" }), { width: 800, height: 450 }, 60);
    const fresh = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 1) as PhysicsEngine;
    fresh.update(1000 / 60, 0);
    layer.drawOverlay(ctxOf(), fresh.getBlueprintView()!, DEFAULT_BLUEPRINT_LABELS, 0);
    expect(layer.bannerTitle).toBe("");
  }, 60_000);

  it("a verdict plate a mode draws itself (Battle's winner card): shown with its title, gone on a frame without it", () => {
    const e = playToEnd("battle", {}, 7, 0.5);
    const view = e.getArenaView()!;
    const layer = new ArenaLayer();
    layer.drawOverlay(ctxOf(1080, 1920), 1080, 1920, view, ARENA_OPTIONS);
    expect(layer.endBanner.shown).toBe(true);
    expect(layer.endBanner.text.title).toBe(view.winner >= 0 ? DEFAULT_ARENA_LABELS.wins(layer.nameOf(view.winner)) : DEFAULT_ARENA_LABELS.draw);
    layer.drawOverlay(ctxOf(1080, 1920), 1080, 1920, { ...view, finished: false }, ARENA_OPTIONS);
    expect(layer.endBanner.shown).toBe(false);
  }, 60_000);

  it("an end banner of the stack (the canvas's bigBanner): shown with its title after the frame that drew it, gone after one that did not", () => {
    const layer = new EndBannerLayer();
    const g = ctxOf(1080, 1080);
    layer.text.title = "ESCAPED!";
    layer.text.sub = "1 ring · out in 12.3 s";
    layer.text.color = "#a3e635";
    layer.draw(g, layer.text, 540, 540, 1080, 16);
    layer.endFrame();
    expect([layer.shown, layer.text.title]).toEqual([true, "ESCAPED!"]);
    layer.endFrame();
    expect(layer.shown).toBe(false);
  });

  it("reads every verdict source of the canvas, keeps a run's verdict while it is over and drops it once a run plays without one", () => {
    const canvas = read("src/components/simulator/Canvas.tsx");
    const start = canvas.indexOf("// --- run-verdict --- (round four M3.3) the verdict's title this frame drew");
    const end = canvas.indexOf("// --- watermark-everywhere --- The frame's last pass");
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const block = canvas.slice(start, end);
    // every renderer that keeps a verdict plate of its own (an EndBannerLayer) is read, through the layer the canvas holds of it
    const owners: Record<string, string[]> = { "arenaRenderer.ts": ["arenaLayer"], "jdmRhythmRenderer.ts": ["rrLayer", "pdLayer"], "landClaimRenderer.ts": ["lcLayer"], "mazeRenderer.ts": ["mazeLayer"] };
    const plated = fs.readdirSync(path.join(ROOT, "src/components/simulator")).filter((f) => f.endsWith(".ts") && f !== "endBanner.ts" && /endBanner = new EndBannerLayer\(\)/.test(read(`src/components/simulator/${f}`)));
    expect(plated.sort()).toEqual(Object.keys(owners).sort());
    for (const layers of Object.values(owners)) for (const name of layers) expect(block, name).toContain(`${name}.endBanner.shown ? ${name}.endBanner`);
    // Mode Lab's banner, then a plate, then the last banner of the stack; kept while the run is over
    expect(block).toContain("for (const layer of endBanners) if (layer.shown && layer.text.title) stacked = layer.text.title;");
    expect(block).toContain('const drawn = (blueprintView ? blueprintLayer.bannerTitle : "") || plate?.text.title || stacked;');
    expect(block).toContain('verdictRef.current = drawn || (engine.isSimulationFinished() ? verdictRef.current : "");');
    expect(canvas).toContain("getVerdict: () => verdictRef.current,");
    expect(canvas).toMatch(/\n  getVerdict\?: \(\) => string;\n/);
  });

  it("is said by the run-status region after the run's length, read once per finished run, in en, pl and es", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain('const runVerdict = useMemo(() => (runEnd ? (canvasRef.current?.getVerdict?.() ?? "") : ""), [runEnd]);');
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const S = messages.Simulator as Record<string, string>;
      // the card's own line first, then the verdict: the same words as the line without one
      expect(S.runOverVerdict.startsWith(`${S.runOver}. `), locale).toBe(true);
      expect(S.runOverVerdict.endsWith("{verdict}"), locale).toBe(true);
      expect(Object.keys(S).at(-1), locale).toBe("runOverVerdict");
    }
  });
});
// --- end lab-stage-name ---
