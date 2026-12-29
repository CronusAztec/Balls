import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { labGameKey, labGameOf, labGameWordsKey, queuedJobGame, stageWordsKey } from "@/lib/labGame";
import { IntlMessageFormat } from "intl-messageformat"; // --- lab-stage-name --- (M3-R4: the made clip's announcement)
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { MODE_CARD_ORDER } from "@/lib/modes"; // --- lab-stage-name --- (final review: the modes of an "Every mode" batch)
import { startSettings } from "@/lib/studioLooks"; // --- lab-stage-name --- (final review: the look a mode the batch changes to begins in)
import type { PhysicsEngine } from "@/lib/physics/engine";
import type { ModeId } from "@/lib/physics/types";
import { BLUEPRINT_PRESET_IDS } from "@/lib/physics/modes/blueprint";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { BlueprintLayer, DEFAULT_BLUEPRINT_LABELS, endTitle } from "@/components/simulator/blueprintRenderer";
import { EndBannerLayer } from "@/components/simulator/endBanner";
import { ArenaLayer, DEFAULT_ARENA_LABELS, type ArenaRenderOptions } from "@/components/simulator/arenaRenderer";
import { DEFAULT_FIGHT_LEAGUE_LABELS, FightLeagueLayer, type FightLeagueRenderOptions } from "@/components/simulator/fightLeagueRenderer";
import { DEFAULT_STRING_BATTLE_LABELS, StringBattleLayer, type StringBattleRenderOptions } from "@/components/simulator/stringBattleRenderer";
import { DEFAULT_STRING_CIRCLE_LABELS, StringCircleLayer, type StringCircleRenderOptions } from "@/components/simulator/stringCircleRenderer";
import { DEFAULT_TERRITORY_LABELS, TerritoryLayer } from "@/components/simulator/territoryRenderer";
import { DEFAULT_RACE_LABELS, RaceLayer, podiumAtMs, podiumSaid, podiumShown, type CanvasRaceOptions, type RaceLabels } from "@/components/simulator/raceRenderer"; // --- run-verdict --- (round four follow-ups)
import { TeamLayer, type CanvasTeamOptions, type TeamLabels } from "@/components/simulator/teamsRenderer"; // --- run-verdict --- (round four follow-ups)
import { fakeCanvas, fakeDocument } from "./fakeCanvas";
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
    // --- plate-redesign --- (the strip and the notes column take one set of props: the name is a field of it)
    expect(sim).toContain("modeName: t(`${stageWordsKey(s, t.has)}.name`),");
    expect(sim).toContain("stageLabel={`${t(`${stageWordsKey(s, t.has)}.name`)}. ${t(`${stageWordsKey(s, t.has)}.description`)}`}");
    expect(read("src/lib/labGame.ts")).not.toMatch(/from "@\/lib\/blueprint/);
  });
});

// --- lab-stage-name --- (round four M3-R4) The made clip's announcement and the studio's Mode block name the game as the strip does:
// "Clip ready: Last One In, 18 seconds" and "Last One In" over the mode's own controls, where both said "Mode Lab" right after the
// strip had said "Last One In". One test of whether a game is named (labGameWordsKey), so the three never disagree.
describe("the made clip and the Mode block name the Mode Lab game as the strip does (lab-stage-name, M3-R4)", () => {
  /** The announcement of a made clip, "Clip ready: {mode}, {seconds} seconds", as the page formats it. */
  const announce = (locale: keyof typeof MESSAGES, mode: string, seconds: number) =>
    String(new IntlMessageFormat((MESSAGES[locale].SiteRedesign.studio as Record<string, string>).makeClipReady, locale).format({ mode, seconds }));
  /** The Mode block's title as Controls.tsx gives it: the game's name when there is one, else the panel's name of the mode. */
  const blockTitle = (messages: unknown, s: SimulatorSettings, panelName: string) => {
    const game = labGameWordsKey(s, hasIn(messages));
    return game !== null ? message(messages, `${game}.name`) : panelName;
  };

  it("names a game exactly where the strip does: every catalog game, never a Blueprint of a link, an unknown game or another mode", () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const has = hasIn(messages);
      for (const id of BLUEPRINT_PRESET_IDS) {
        expect(labGameWordsKey(lab({ blPreset: id }), has), `${locale} ${id}`).toBe(`Blueprints.${id}`);
        expect(stageWordsKey(lab({ blPreset: id }), has), `${locale} ${id}`).toBe(labGameWordsKey(lab({ blPreset: id }), has));
      }
      for (const s of [lab({ blPreset: "lastIn", blSpec: "b1.x" }), lab({ blPreset: "noSuchGame" }), defaultSettings("battle"), defaultSettings("classic"), { ...defaultSettings("classic"), blPreset: "lastIn" }]) {
        expect(labGameWordsKey(s, has), `${locale} ${s.mode} ${s.blPreset}`).toBeNull();
        expect(stageWordsKey(s, has), `${locale} ${s.mode}`).toBe(`Modes.${s.mode}`);
      }
    }
  });

  it("says the game in the made clip's announcement and the Mode block's title, in en, pl and es, and Mode Lab on a Blueprint of a link", () => {
    const said = {
      en: { lastIn: "Clip ready: Last One In, 18 seconds", thinIce: "Clip ready: Thin Ice, 22 seconds" },
      pl: { lastIn: "Klip gotowy: Ostatni w środku, 17 sekund", thinIce: "Klip gotowy: Cienki lód, 22 sekundy" },
      es: { lastIn: "Clip listo: El último dentro, 18 segundos", thinIce: "Clip listo: Hielo fino, 22 segundos" },
    } as const;
    const seconds = { en: { lastIn: 18, thinIce: 22 }, pl: { lastIn: 17, thinIce: 22 }, es: { lastIn: 18, thinIce: 22 } } as const;
    for (const locale of ["en", "pl", "es"] as const) {
      const messages = MESSAGES[locale];
      const has = hasIn(messages);
      const modeLab = message(messages, "Modes.blueprint.name");
      const panelModeLab = message(messages, "Controls.modeBlueprint");
      for (const game of ["lastIn", "thinIce"] as const) {
        const s = lab({ blPreset: game });
        const strip = message(messages, `${stageWordsKey(s, has)}.name`);
        expect(strip, `${locale} ${game}`).toBe(message(messages, `Blueprints.${game}.name`));
        // the announcement names the clip by the strip's name (Simulator.tsx hands MakeClipStatus the strip's words)
        expect(announce(locale, strip, seconds[locale][game]), `${locale} ${game}`).toBe(said[locale][game]);
        expect(said[locale][game], `${locale} ${game}`).not.toContain(modeLab);
        // the Mode block's title is the strip's name too
        expect(blockTitle(messages, s, panelModeLab), `${locale} ${game}`).toBe(strip);
      }
      // a Blueprint of a link keeps Mode Lab in the strip, the announcement and the Mode block
      const linked = lab({ blPreset: "lastIn", blSpec: "b1.x" });
      expect(message(messages, `${stageWordsKey(linked, has)}.name`), locale).toBe(modeLab);
      expect(blockTitle(messages, linked, panelModeLab), locale).toBe(panelModeLab);
      expect(announce(locale, modeLab, 30), locale).toContain(modeLab);
    }
    // every other mode keeps its words: the announcement the mode's name (as "Clip ready: Lines, 30 seconds" always said), the
    // Mode block the panel's own name of the mode (Battle Royale, not the strip's Square Battle Royale)
    expect(announce("en", message(en, `${stageWordsKey(defaultSettings("lines"), hasIn(en))}.name`), 30)).toBe("Clip ready: Lines, 30 seconds");
    expect(blockTitle(en, defaultSettings("battle"), en.Controls.modeBattle)).toBe("Battle Royale");
  });

  it("is what the page says: the status takes the strip's words, the Mode block asks the same test, and both keep the rest", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    const strip = "modeName: t(`${stageWordsKey(s, t.has)}.name`),"; // --- plate-redesign --- (a field of the props the strip and the notes column share)
    expect(sim).toContain(strip);
    expect(sim).toContain("<MakeClipStatus made={viralBot.lastMade} seconds={s.recordingDuration} mode={s.mode} name={t(`${stageWordsKey(s, t.has)}.name`)} />");
    const status = read("src/components/simulator/studio/MakeClipButton.tsx");
    const region = status.slice(status.indexOf("export function MakeClipStatus("));
    expect(region).toContain('setWords(t("makeClipReady", { mode: named.current, seconds: length.current }))');
    expect(region).not.toContain("useTranslations(\"Modes\")");
    // a game changed under the made clip takes its words away, as a mode changed does (C-g4 review)
    expect(region).toContain("if (named.current !== name) setWords(\"\");");
    expect(region).toContain('if (made && mode !== made.mode) setWords("");');
    const controls = read("src/components/simulator/Controls.tsx");
    expect(controls).toContain("const labWords = labGameWordsKey(s, words.has);");
    expect(controls).toContain("const modeTitle = labWords !== null ? words(`${labWords}.name`) : modeNames[s.mode];");
    expect(controls).toMatch(/data-testid="studio-mode-name">\s*\{modeTitle /);
    expect(controls).toContain("const words = useTranslations();");
  });
});

// --- lab-stage-name --- (round four follow-ups) The places that knew the mode and not the game: a clip in the Publish block, a
// batch job's row and the studio's Continue said "Mode Lab" for a clip or a visit of "Bar Jump"
describe("a clip, a batch job and Continue name the Mode Lab game (lab-stage-name, follow-ups)", () => {
  it("the Publish block: the clip's card and both drafts read the game's own name, any other clip its mode", () => {
    const src = read("src/components/simulator/sections/PublishSection.tsx");
    expect(src).toContain('function clipLabel(t: Translate, games: Translate, clip: Pick<PublishClip, "mode" | "game">, mode: string | null = clip.mode): string | null {');
    expect(src).toContain("return clip.game && games.has(`${clip.game}.name`) ? games(`${clip.game}.name`) : modeLabel(t, mode);");
    expect(src).toContain('const games = useTranslations("Blueprints");');
    // the card, the default draft and the loop-style draft; no place names a clip by its mode alone any more
    expect(src).toMatch(/\{clipLabel\(t, games, clip\) && <span data-testid="publish-clip-mode">· \{clipLabel\(t, games, clip\)/);
    expect(src).toMatch(/modeName: clipLabel\(t, games, x\)/);
    expect(src).toMatch(/\.replace\("\{mode\}", clipLabel\(t, games, x, mode\)/);
    expect(src.match(/modeLabel\(/g)).toHaveLength(2); // (its definition, and clipLabel's fallback)
    // every catalog game has the name the label reads, in en, pl and es
    for (const [locale, messages] of Object.entries(MESSAGES)) for (const id of BLUEPRINT_PRESET_IDS) expect(hasIn(messages)(`Blueprints.${id}.name`), `${locale} ${id}`).toBe(true);
  });

  it("the page hands every clip it makes the game of the clip's own look: a recording, a fast export and a batch job", () => {
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toMatch(/offerPublishClip\(\{ blob: clip, name: EXPORT_BASE_NAME, source: "recording",[^\n]*game: made\.game /);
    expect(sim).toMatch(/offerPublishClip\(\{ blob: result\.blob,[^\n]*source: "fast",[^\n]*game: labGameOf\(s\) /);
    const batch = read("src/components/simulator/useBatchRender.ts");
    expect(batch).toContain("const game = labGameOf(s);");
    expect(batch).toContain("patchJob(job.id, { mode, game });");
    expect(batch).toMatch(/offerPublishClip\(\{[^\n]*source: customJob \? "bot" : "batch",[^\n]*, game /);
    // a queued job knows its game up front: the page's with the page's mode and (final review) the start look's with a mode the
    // batch changes to, which waited for its settings and so changed the row's name mid-batch; a link's still waits for them
    expect(batch).toContain("const game = queuedJobGame(job.link ? null : mode, pageMode, pageGame, startSettings);");
    expect(batch).toContain('import { startSettings } from "@/lib/studioLooks";');
    expect(batch).toContain("jobs: jobs.map((job) => initialJob(job, o.settings.mode, labGameOf(o.settings)))");
    const rows = read("src/components/simulator/sections/BatchSection.tsx");
    expect(rows).toContain("const named = job.game && games.has(`${job.game}.name`) ? games(`${job.game}.name`) : mode ? modeLabel(t, mode) : null;");
    expect(rows).toContain('const games = useTranslations("Blueprints");');
  });

  // (final review, B-R2) An "Every mode" batch named its Mode Lab row twice: "Mode Lab" while the job waited (a job the batch
  // changes the mode for knew no game), then "Glass Hatchery" from a Classic page, or "Bar Jump" from Bar Jump's, once its
  // turn came. A queued job now knows the game it will render, so the row reads one name from start to end
  it("a queued batch job knows the game it will render: the page's with the page's mode, the start look's with a mode the batch changes to", () => {
    const start = (mode: ModeId) => startSettings(mode);
    const classic = defaultSettings("classic");
    const barJump = lab({ blPreset: "barJump" });
    const linked = lab({ blPreset: "barJump", blSpec: "b1.x" });
    const queued = (mode: ModeId | null, page: SimulatorSettings) => queuedJobGame(mode, page.mode, labGameOf(page), start);
    // the Mode Lab job of an "Every mode" batch: from another mode's page the mode change gives the lab's start look, so its game
    const startGame = labGameOf(startSettings("blueprint"));
    expect(startGame).toBe(defaultSettings("blueprint").blPreset);
    expect(queued("blueprint", classic)).toBe(startGame);
    expect(queued("blueprint", { ...classic, blPreset: "barJump" })).toBe(startGame); // (a game left in another mode's settings is not carried over)
    // from a Mode Lab page the job renders the page's own settings: its game, or none for a Blueprint of a link
    expect(queued("blueprint", barJump)).toBe("barJump");
    expect(queued("blueprint", linked)).toBeNull();
    // a plain or swept job renders the page's mode: the page's game, as before
    expect(queued(barJump.mode, barJump)).toBe("barJump");
    expect(queued(classic.mode, classic)).toBeNull();
    // every other mode of the batch has no game, whatever page it starts from; a link's job waits for the link's settings
    for (const mode of MODE_CARD_ORDER) {
      if (mode === "blueprint") continue;
      expect(queued(mode, classic), mode).toBeNull();
      expect(queued(mode, barJump), mode).toBeNull();
    }
    expect(MODE_CARD_ORDER).toContain("blueprint");
    expect(queued(null, barJump)).toBeNull();
    expect(queued(null, classic)).toBeNull();
    // the name the row then reads from its first line on, in en, pl and es
    for (const [locale, messages] of Object.entries(MESSAGES)) expect(hasIn(messages)(`Blueprints.${startGame}.name`), locale).toBe(true);
    // the job's own settings still have the last word once they are on the page (a link's job gets its game there)
    const batch = read("src/components/simulator/useBatchRender.ts");
    expect(batch.indexOf("const game = queuedJobGame(")).toBeLessThan(batch.indexOf("const game = labGameOf(s);"));
  });

  // (group 1 review, R1) Edit for TikTok on a clip of the Publish block: the Clip editor took the clip's mode, seed and copy but
  // not its game, so the cut of a Bar Jump clip was "Mode Lab" again on the card and in the draft's title
  it("a cut made in the Clip editor keeps its clip's game: the block hands it to the editor, and the editor offers the cut with it", () => {
    const publish = read("src/components/simulator/sections/PublishSection.tsx");
    expect(publish).toMatch(/<ClipEditorDialog source=\{\{ blob: editing\.blob, name: editing\.name, mode: editing\.mode, game: editing\.game /);
    const editor = read("src/components/simulator/clipEditor/ClipEditorDialog.tsx");
    const source = editor.slice(editor.indexOf("export interface ClipEditorSource {"), editor.indexOf("export interface ClipEditorDesktop {"));
    expect(source).toMatch(/\n  mode\?: string \| null;\n[^\n]*\n  game\?: string \| null;\n/);
    // the editor's one offer: the cut carries the game beside the mode (null for a source without one: a file, a Library item)
    expect(editor.match(/offerPublishClip\(/g)).toHaveLength(1);
    expect(editor).toMatch(/offerPublishClip\(\{ blob: result\.blob, name, source: "edit",[^\n]*mode: source\.mode \?\? null, game: source\.game \?\? null /);
  });

  it("the studio's Continue: the remembered game's name where there is one, else the mode's as before", () => {
    const controls = read("src/components/simulator/Controls.tsx");
    expect(controls).toContain('import { studioQueryGame } from "@/lib/lastStudio";');
    expect(controls).toContain("const resumeGame = lastVisit ? studioQueryGame(lastVisit, (game) => words.has(`Blueprints.${game}.name`)) : null;");
    expect(controls).toContain("const resumeGameName = resumeGame !== null && words.has(`Blueprints.${resumeGame}.name`) ? words(`Blueprints.${resumeGame}.name`) : null;");
    // --- plate-redesign --- (Continue is one text link with the name after it, no card)
    expect(controls).toContain('<span className="text-ink-3">{resumeGameName ?? modeNames[resumeMode as ModeId]}</span>');
    // the offer itself is as it was: a remembered visit of a mode the panel names
    expect(controls).toContain("{lastVisit && resumeMode && resumeMode in modeNames && (");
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
  afterEach(() => vi.unstubAllGlobals());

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

  it("Fight League's end card over the arena (no plate): its title as drawn, none on a frame without the card (M3 review)", () => {
    vi.stubGlobal("document", fakeDocument()); // (the letters are drawn on text sprites)
    const e = playToEnd("fightLeague", {}, 1, 3);
    const view = e.getFightLeagueView();
    expect(view.finished).toBe(true);
    const L = DEFAULT_FIGHT_LEAGUE_LABELS;
    const winners = view.fighters.filter((f) => view.winnerTeam >= 0 && f.team === view.winnerTeam);
    const expected = view.doubleKo ? L.doubleKo : winners.length === 0 ? L.draw : winners.length === 1 ? L.wins(winners[0].row.name) : L.winTeam(winners.map((f) => f.row.name).join(" + "));
    const options: FightLeagueRenderOptions = { dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: L };
    const layer = new FightLeagueLayer();
    layer.drawOverlay(ctxOf(), view, options, { width: 800, height: 450, inset: 0 });
    expect(layer.bannerShown).toBe(true);
    expect(layer.verdictTitle).toBe(expected); // --- plate-redesign --- (sentence case in every look)
    expect(layer.verdictTitle.length).toBeGreaterThan(3);
    // the teams layer's own banner (2v2 with a roster) leaves the card out, and its title with it
    layer.drawOverlay(ctxOf(), view, { ...options, teamBanner: true }, { width: 800, height: 450, inset: 0 });
    expect([layer.bannerShown, layer.verdictTitle]).toEqual([false, ""]);
    // a fight still on: no card, no title
    const f = finderRequestOfSettings(defaultSettings("fightLeague"), { width: 800, height: 450 }, 60);
    const fresh = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 1) as PhysicsEngine;
    fresh.update(1000 / 60, 0);
    layer.drawOverlay(ctxOf(), fresh.getFightLeagueView(), options, { width: 800, height: 450, inset: 0 });
    expect([layer.bannerShown, layer.verdictTitle]).toEqual([false, ""]);
  }, 60_000);

  it("String Battle's, String Circle's and Territory's winner banners (no plate): the title as drawn, without its trophy (M3 review)", () => {
    const g = ctxOf(800, 450);
    const frame = (teamBanner: boolean) => ({ inset: 0, dtMs: 0, teamBanner });
    // String Battle (the link base): at the verdict, then with the teams banner taking over (none drawn, none said)
    {
      const view = playToEnd("stringBattle", {}, 1, 1).getStringBattleView();
      expect(view.circle).toBeNull();
      const L = DEFAULT_STRING_BATTLE_LABELS;
      const o: StringBattleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: L, nowMs: view.finishedMs + 600, simDtMs: 0, contacts: null, width: 800, height: 450 };
      const layer = new StringBattleLayer();
      layer.drawOverlay(g, view, o, frame(false));
      expect(layer.bannerDrawn).toBe(true);
      expect(layer.verdictTitle).toBe(view.winner >= 0 ? L.wins(layer.nameOf(view.winner)) : L.draw);
      expect(layer.verdictTitle).not.toContain("🏆");
      layer.drawOverlay(g, view, o, frame(true));
      expect([layer.bannerDrawn, layer.verdictTitle]).toEqual([false, ""]);
    }
    // String Circle (String Battle's circle style)
    {
      const view = playToEnd("stringBattle", { sbStyle: "circle" }, 5, 1).getStringBattleView();
      expect(view.circle).not.toBeNull();
      const L = DEFAULT_STRING_CIRCLE_LABELS;
      const o: StringCircleRenderOptions = { dpr: 1, roster: [], showNames: false, wallThickness: 2, labels: L, nowMs: view.finishedMs + 600, width: 800, height: 450 };
      const layer = new StringCircleLayer();
      layer.drawOverlay(g, view, o, frame(false));
      expect(layer.bannerDrawn).toBe(true);
      expect(layer.verdictTitle).toBe(view.winner >= 0 ? L.wins(layer.nameOf(view.winner)) : L.draw);
      expect(layer.verdictTitle).not.toContain("🏆");
      layer.drawOverlay(g, view, o, frame(true));
      expect([layer.bannerDrawn, layer.verdictTitle]).toEqual([false, ""]);
    }
    // Territory (the link base)
    {
      const view = playToEnd("territory", {}, 1, 3).getTerritoryView();
      const L = DEFAULT_TERRITORY_LABELS;
      const o = { dpr: 1, nowMs: view.finishedMs + 2000, wallThickness: 2, labels: L, roster: [], showWallGlow: false } as unknown as Parameters<TerritoryLayer["drawOverlay"]>[2];
      const layer = new TerritoryLayer();
      layer.drawOverlay(g, view, o, frame(false));
      expect(layer.bannerDrawn).toBe(true);
      expect(layer.verdictTitle).toMatch(view.winner >= 0 ? /\S wins\.$/ : /^Draw\./); // --- plate-redesign --- (sentence case in every look)
      expect(layer.verdictTitle).not.toContain("🏆");
      layer.drawOverlay(g, view, o, frame(true));
      expect([layer.bannerDrawn, layer.verdictTitle]).toEqual([false, ""]);
    }
  }, 60_000);

  // --- run-verdict --- (round four follow-ups) Race's podium and the teams' winner banner are drawn by their own layers, with no
  // plate and no banner of the stack: the run-status region said "Run over · 19.6s" and no verdict
  it("Race's podium in the canvas's own words: the first three home with their places, '#n' without a name, none with no finisher", () => {
    const en: Pick<RaceLabels, "podium" | "place"> = DEFAULT_RACE_LABELS;
    const names = ["Red", "Blue", "Green", "Gold", "Pink"];
    expect(podiumSaid({ finishOrder: [2, 1, 3, 0, 4] }, names, en)).toBe("Podium: 1st Green, 2nd Blue, 3rd Gold");
    expect(podiumSaid({ finishOrder: [4, 0] }, names, en)).toBe("Podium: 1st Pink, 2nd Red");
    expect(podiumSaid({ finishOrder: [] }, names, en)).toBe("");
    // a racer the roster does not name is "#n", as on the podium; so is every racer without a roster
    expect(podiumSaid({ finishOrder: [0, 6, 1] }, names, en)).toBe("Podium: 1st Red, 2nd #7, 3rd Blue");
    expect(podiumSaid({ finishOrder: [1, 0, 2] }, null, en)).toBe("Podium: 1st #2, 2nd #1, 3rd #3");
    // the page's labels: each locale's podium word and places (Simulator.canvasRace*), as Simulator.tsx hands them to the canvas
    const said: Record<string, string> = { en: "Podium: 1st Green, 2nd Blue, 3rd Gold", pl: "Podium: 1. Green, 2. Blue, 3. Gold", es: "Podio: 1.º Green, 2.º Blue, 3.º Gold" };
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const C = messages.Simulator as Record<string, string>;
      const labels = { podium: C.canvasRacePodium, place: (n: number) => (n >= 1 && n <= 3 ? C[`canvasRacePlace${n}`] : C.canvasRacePlaceN.replace("[n]", String(n))) };
      expect(podiumSaid({ finishOrder: [2, 1, 3] }, names, labels), locale).toBe(said[locale]);
    }
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain('podium: t("Simulator.canvasRacePodium"),');
    expect(sim).toContain('place: (n) => (n >= 1 && n <= 3 ? t(`Simulator.canvasRacePlace${n}`) : fill("Simulator.canvasRacePlaceN", { n })),');
  });

  it("a RaceLayer says the podium on every frame whose end screen is on, and nothing before it or on a new run", () => {
    vi.stubGlobal("document", fakeDocument());
    const s = { ...defaultSettings("race"), rcStandings: false, rcMiniMap: false } as SimulatorSettings;
    const f = finderRequestOfSettings(s, { width: 800, height: 450 }, 60);
    const e = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 1) as PhysicsEngine;
    const names = Array.from({ length: 16 }, (_, i) => `R${i + 1}`);
    const race: CanvasRaceOptions = { names, colors: names.map(() => "#38bdf8"), emoji: names.map(() => ""), showStandings: false, showMiniMap: false, cupEnabled: false, cup: null, cupTitle: "", runKeyPrefix: "t", labels: DEFAULT_RACE_LABELS };
    const layer = new RaceLayer();
    expect(layer.verdictTitle).toBe("");
    let before = 0;
    let shownAt = -1;
    for (let frame = 0; frame < 90 * 60 && !e.isSimulationFinished(); frame++) {
      e.update(1000 / 60, 0);
      const v = e.getRaceView();
      const shown = podiumShown(v, v.timeMs);
      if (frame % 30 !== 0 && !(shown && shownAt < 0)) continue; // (every half second, and the frame the podium comes up)
      layer.drawOverlay(ctxOf(), v, race, 0, 16);
      if (!shown) {
        before++;
        expect(layer.verdictTitle, `frame ${frame}`).toBe("");
      } else {
        if (shownAt < 0) shownAt = v.timeMs;
        expect(layer.verdictTitle, `frame ${frame}`).toBe(podiumSaid(v, names, DEFAULT_RACE_LABELS));
      }
    }
    expect(e.isSimulationFinished()).toBe(true);
    const view = e.getRaceView();
    expect(before).toBeGreaterThan(5);
    expect(shownAt).toBeGreaterThanOrEqual(podiumAtMs(view));
    expect(view.finishOrder.length).toBeGreaterThanOrEqual(3);
    layer.drawOverlay(ctxOf(), view, race, 0, 16);
    const [a, b, c] = view.finishOrder;
    expect(layer.verdictTitle).toBe(`Podium: 1st R${a + 1}, 2nd R${b + 1}, 3rd R${c + 1}`);
    // without the page's options the canvas draws "#n" and its own labels, and says them
    layer.drawOverlay(ctxOf(), view, null, 0, 16);
    expect(layer.verdictTitle).toBe(`Podium: 1st #${a + 1}, 2nd #${b + 1}, 3rd #${c + 1}`);
    // the cup's table is the race's end screen too: the region still says the race's podium
    layer.drawOverlay(ctxOf(), { ...view, phase: "cup" }, { ...race, cupEnabled: true }, 0, 16);
    expect(layer.verdictTitle).toBe(`Podium: 1st R${a + 1}, 2nd R${b + 1}, 3rd R${c + 1}`);
    // a new run: its first frame has no end screen, and the words go with it
    const fresh = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 2) as PhysicsEngine;
    fresh.update(1000 / 60, 0);
    layer.drawOverlay(ctxOf(), fresh.getRaceView(), race, 0, 16);
    expect(layer.verdictTitle).toBe("");
  }, 60_000);

  it("the teams' winner banner: the win's words by name, a tie's teams, without the trophy and emoji, and none on a frame without the banner", () => {
    vi.stubGlobal("document", fakeDocument());
    const LABELS: TeamLabels = { bounces: "Bounces", walls: "Walls", escapes: "Escapes", kills: "Kills", win: "Win", wins: (name) => `${name} wins!`, tie: "It's a tie!", team: (n) => `Team ${n}` };
    const options: CanvasTeamOptions = { roster: [{ name: "Red", color: "#ef4444", emoji: "🔥" }, { name: "Blue", color: "#3b82f6", emoji: "" }], showNames: true, showScoreboard: true, position: "top-left", labels: LABELS };
    const frame = (patch: { holdBanner?: boolean; modeVerdict?: boolean } = {}) => ({ width: 800, height: 450, dtMs: 16, inset: 0, modeBanner: false, ...patch });
    const classic = { ballCount: 2 } as Partial<SimulatorSettings>;
    // a run that plays: no banner, no words
    const playing = (() => {
      const f = finderRequestOfSettings({ ...defaultSettings("classic"), ...classic } as SimulatorSettings, { width: 800, height: 450 }, 60);
      const e = createEngineForSettings(f.physicsConfig, f.mode, f.modeSettings, 2) as PhysicsEngine;
      e.update(1000 / 60, 0);
      return e;
    })();
    const layer = new TeamLayer();
    expect(layer.verdictTitle).toBe("");
    layer.beginFrame(playing, options);
    expect(layer.isActive()).toBe(true);
    layer.drawOverlay(ctxOf(), playing, frame());
    expect([layer.winnerText(), layer.verdictTitle]).toEqual(["", ""]);
    // the run over: the banner names the winner, and so do the words (no trophy, no emoji of the team)
    const e = playToEnd("classic", classic, 2, 0, 180);
    layer.beginFrame(e, options);
    const g = fakeCanvas(800, 450);
    layer.drawOverlay(g.ctx as unknown as CanvasRenderingContext2D, e, frame());
    const winner = layer.winnerText();
    expect(["Red", "Blue"]).toContain(winner);
    expect(layer.verdictTitle).toBe(`${winner} wins!`);
    const drawn = g.ctx.calls.filter((c) => c.name === "fillText").map((c) => String(c.args[0]));
    expect(drawn.some((t) => !t.includes("🏆") && t.endsWith(`${winner} wins!`))).toBe(true); // --- plate-redesign --- (no trophy on the banner either)
    expect(layer.verdictTitle).not.toMatch(/🏆|🔥/u);
    // the banner waits for the escape replay, or a mode's own verdict takes its place: no banner on that frame, no words
    layer.drawOverlay(ctxOf(), e, frame({ holdBanner: true }));
    expect(layer.verdictTitle).toBe("");
    layer.drawOverlay(ctxOf(), e, frame({ modeVerdict: true }));
    expect(layer.verdictTitle).toBe("");
    layer.drawOverlay(ctxOf(), e, frame());
    expect(layer.verdictTitle).toBe(`${winner} wins!`);
    // a dead heat (the same engine, its two teams' stats level): the tie's word, then the teams by name
    const level = { bounces: 7, walls: 3, escapes: 1, firstEscapeMs: 4000 };
    const tied = new Proxy(e, {
      get(target, key) {
        if (key === "getTeamStats") return () => Array.from({ length: 6 }, (_, i) => (i < 2 ? level : { bounces: 0, walls: 0, escapes: 0, firstEscapeMs: -1 }));
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as PhysicsEngine;
    const tie = new TeamLayer();
    tie.beginFrame(tied, options);
    tie.drawOverlay(ctxOf(), tied, frame());
    expect(tie.winnerText()).toBe("tie");
    expect(tie.verdictTitle).toBe("It's a tie! Red, Blue");
    // the page's labels in pl and es read as a sentence too (Simulator.canvasTeamWins and canvasTeamTie)
    const said: Record<string, [string, string]> = { en: ["Red wins.", "It's a tie. Red, Blue"], pl: ["Wygrywa: Red.", "Remis. Red, Blue"], es: ["Gana Red.", "Empate. Red, Blue"] }; // --- plate-redesign --- (a verdict ends in a full stop, no exclamation mark)
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      const C = messages.Simulator as Record<string, string>;
      const labels: TeamLabels = { ...LABELS, wins: (name) => C.canvasTeamWins.replace("[name]", name), tie: C.canvasTeamTie };
      const both = new TeamLayer();
      both.beginFrame(tied, { ...options, labels });
      both.drawOverlay(ctxOf(), tied, frame());
      expect(both.verdictTitle, locale).toBe(said[locale][1]);
      expect(labels.wins("Red"), locale).toBe(said[locale][0]);
    }
    const sim = read("src/components/simulator/Simulator.tsx");
    expect(sim).toContain('wins: (name) => fill("Simulator.canvasTeamWins", "name", name),');
    expect(sim).toContain('tie: t("Simulator.canvasTeamTie"),');
  }, 60_000);

  it("the canvas says Race's podium and the teams' banner when no banner of the stack spoke, after a mode's own verdict", () => {
    const canvas = read("src/components/simulator/Canvas.tsx");
    const block = canvas.slice(canvas.indexOf("// --- run-verdict --- (round four M3.3) the verdict's title this frame drew"), canvas.indexOf("// --- watermark-everywhere --- The frame's last pass"));
    const line = 'if (!stacked) stacked = (raceView ? raceLayer.verdictTitle : "") || (teamLayer.isActive() ? teamLayer.verdictTitle : "");';
    expect(block).toContain(line);
    // after the stack's loop and before the line that picks the verdict
    const order = ["for (const layer of endBanners) if (layer.shown && layer.text.title) stacked = layer.text.title;", line, "const drawn = (blueprintView ? blueprintLayer.bannerTitle"];
    let at = 0;
    for (const step of order) {
      const next = block.indexOf(step, at);
      expect(next, step).toBeGreaterThanOrEqual(at);
      at = next + step.length;
    }
    for (const file of ["raceRenderer.ts", "teamsRenderer.ts"]) expect(read(`src/components/simulator/${file}`), file).toMatch(/\n  verdictTitle = "";\n/);
    // each layer clears its words as its overlay begins, before any early return
    const raceSrc = read("src/components/simulator/raceRenderer.ts");
    expect(raceSrc).toMatch(/drawOverlay\(ctx: CanvasRenderingContext2D, view: RaceView,[^\n]*\{\n    const track = view\.track;\n    this\.verdictTitle = "";[^\n]*\n    if \(!track\) return;/);
    const teamSrc = read("src/components/simulator/teamsRenderer.ts");
    expect(teamSrc).toMatch(/this\.scoreboardBottom = 0;\n    this\.verdictTitle = "";[^\n]*\n    if \(!this\.active\) return;/);
    expect(teamSrc).toMatch(/this\.drawBanner\(ctx, sx \+ side \/ 2, bannerY, side\);\n      this\.verdictTitle = this\.bannerSaid;/);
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
    // (M3 review) and the winner cards drawn without a plate layer (Fight League's end card, String Battle's, String Circle's and
    // Territory's banner), after the plates and before the stack
    expect(block).toContain('const card = (flView && flLayer.bannerShown ? flLayer.verdictTitle : "") || (sbView && sbView.circle && scLayer.bannerDrawn ? scLayer.verdictTitle : "") || (sbView && !sbView.circle && sbLayer.bannerDrawn ? sbLayer.verdictTitle : "") || (tyView && tyLayer.bannerDrawn ? tyLayer.verdictTitle : "");');
    for (const file of ["fightLeagueRenderer.ts", "stringBattleRenderer.ts", "stringCircleRenderer.ts", "territoryRenderer.ts"]) expect(read(`src/components/simulator/${file}`), file).toMatch(/\n  verdictTitle = "";\n/);
    expect(block).toContain('const drawn = (blueprintView ? blueprintLayer.bannerTitle : "") || plate?.text.title || card || stacked;');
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
