import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FIGHT_LEAGUE_LABELS, FightLeagueLayer, type FightLeagueRenderOptions } from "@/components/simulator/fightLeagueRenderer";
import { FlCardsPainter } from "@/components/simulator/fightLeague/cards";
import type { FlFrame } from "@/components/simulator/fightLeague/frame";
import { HouseBodies, drawFighterStill } from "@/components/simulator/fightLeague/houseBodies";
import { fillHouseInks, matchColours, type FlHouseInk } from "@/components/simulator/fightLeague/houseColour";
import { HouseFinish } from "@/components/simulator/fightLeague/houseFinish";
import { HouseFx } from "@/components/simulator/fightLeague/houseFx";
import { HouseProjectiles } from "@/components/simulator/fightLeague/houseProjectiles";
import { HouseWeapons } from "@/components/simulator/fightLeague/houseWeapons";
import { beginHouse, endHouse } from "@/components/simulator/ringHouseRenderer";
import { DEFAULT_FL_HOUSE_LABELS } from "@/components/simulator/fightLeague/house";
import { FL_SOUND_SETS, NO_FL_CLIPS, resolveFlSound, type FlClipLookup } from "@/lib/audio/flSoundResolve";
import { finderRequestOfSettings, modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { clipPacingDefaults, clipPacingFindSec, clipStartSettings } from "@/lib/clipPacing";
import { endBannersOf } from "@/lib/crew/hudFlags";
import { PROMPT_HIDDEN, assistantSettings, validateSettingsPatch } from "@/lib/desktop/ai/settingsPatch";
import {
  DEFAULT_FIGHT_LEAGUE_SETTINGS,
  FIGHT_LEAGUE_RANGES,
  FIGHT_LEAGUE_URL_KEYS,
  FB_COUNT,
  FB_DRAW,
  FB_FIGHT,
  FB_FINAL_KO,
  FB_GAME,
  FB_TIME,
  FB_VS,
  FB_WIN,
  EV_DAMAGE,
  EV_KO,
  FL_BANNER_CAP,
  FL_BLOW_CAP,
  FL_EVENT_CAP,
  FL_INTRO_MS,
  FL_RULES,
  FL_SOUND_OPTIONS,
  FightLeagueMode,
  defaultFightLeagueFields,
  fightLeagueSettingFields,
  fightLeagueSettingsOf,
  flFinaleSecOf,
  flHoldEndMs,
  flLaunchMs,
  flWinHoldMs,
  flWinHoldSecOf,
  isFlRules,
  resolveFightLeagueFields,
  resolveFightLeagueSettings,
} from "@/lib/physics/modes/fightLeague";
import { flBannerSchedule } from "@/lib/physics/modes/fightLeagueFx";
import { FL_ROSTER } from "@/lib/physics/modes/fightLeagueRoster";
import { flEstimatedRunSec, flHpForLength } from "@/components/simulator/fightLeague/useFightLength";
import { flLengthSeeds } from "@/lib/physics/modes/fightLeagueClip";
import { flShowClipEstimateSec, type FlShowKind } from "@/lib/physics/modes/fightLeagueShow";
import { flSettingsTableMarkdown, flUrlField } from "@/lib/physics/modes/fightLeagueDocs";
import {
  FL2_ABILITY_DAMAGE_K,
  FL2_ATTACK_K,
  FL2_CONTROL_K,
  FL2_DAMAGE,
  FL2_DAMAGE_K,
  FL2_SHOT_K,
  FL2_STEPS,
  FL2_WEAPON_DAMAGE_K,
  FL2_WIDTH_K,
  fl2StepAt,
  flRules2Damage,
} from "@/lib/physics/modes/fightLeagueRules2";
import { MODE_IDS } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings, simulateSeed } from "@/lib/simulation/finder";
import { startSettings } from "@/lib/studioLooks";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";
import { fakeCanvas } from "./fakeCanvas";

/*
 * --- heavy-rules --- The rules a fight plays by as a setting: `flRules` ("classic" | "heavy"), link key `flRu`. Classic is the
 * default and leaves no trace – no key in a link, in the mode's settings object or in the defaults the older tests compare –, so
 * every link, preset and project file made before the setting plays and is written exactly as it was. Any value but "heavy" is
 * classic, and no theme or look turns the heavy rules on.
 */

const read = (query: string) => settingsFromSearchParams(new URLSearchParams(query));
const PLATE = "mode=fightLeague&rwalls=0&cc=%23e9e7e0&bc=%23ff5a36&bc2=%236b93ff&lc=%23e9e7e0&theme=plate&bg1=%230b0b0d&bg2=%230b0b0d&trc=%23ff5a36%2C%23ff5a36&hk=1";

describe("heavy rules: the setting", () => {
  it("knows two rules and nothing else", () => {
    expect(FL_RULES).toEqual(["classic", "heavy"]);
    expect(FL_RULES.every(isFlRules)).toBe(true);
    for (const other of ["Heavy", "HEAVY", "2", 2, true, "", null, undefined, {}, ["heavy"]]) expect(isFlRules(other), String(other)).toBe(false);
  });

  it("travels in a link and a preset and comes back the same", () => {
    const s = read("mode=fightLeague&flRu=heavy");
    expect(s.flRules).toBe("heavy");
    const link = settingsToSearchParams(s);
    expect(link.get("flRu")).toBe("heavy");
    expect(settingsFromSearchParams(link)).toEqual(s);
    // a preset, a project file and a share code go through presetToSettings()
    expect(presetToSettings(JSON.parse(JSON.stringify(s)) as SimulatorSettings).flRules).toBe("heavy");
    // the mode's own object names the rules, and the fields read them back
    const own = fightLeagueSettingsOf(s);
    expect(own.rules).toBe("heavy");
    expect(resolveFightLeagueSettings(own).rules).toBe("heavy");
    expect(fightLeagueSettingFields(resolveFightLeagueSettings(own)).flRules).toBe("heavy");
    expect(modeSettingsOfSettings(s).fightLeague?.rules).toBe("heavy");
  });

  it("reads any other value as classic", () => {
    for (const value of ["classic", "Heavy", "heavy2", "2", "1", "true", "", " heavy", "new"]) {
      const s = read(`mode=fightLeague&flRu=${encodeURIComponent(value)}`);
      expect(s.flRules, value).toBe("classic");
      expect(settingsToSearchParams(s).has("flRu"), value).toBe(false);
      expect("rules" in fightLeagueSettingsOf(s), value).toBe(false);
    }
    for (const value of ["Heavy", "2", 2, true, null, undefined, {}]) {
      expect(resolveFightLeagueFields({ flRules: value as never }).flRules, String(value)).toBe("classic");
      expect("rules" in resolveFightLeagueSettings({ rules: value as never }), String(value)).toBe(false);
      expect(presetToSettings({ ...defaultSettings("fightLeague"), flRules: value as never }).flRules, String(value)).toBe("classic");
    }
  });

  it("adds nothing to a default object, an old link or a link written from one", () => {
    expect("rules" in DEFAULT_FIGHT_LEAGUE_SETTINGS).toBe(false);
    expect("flRules" in defaultFightLeagueFields()).toBe(false);
    expect("rules" in resolveFightLeagueSettings({})).toBe(false);
    expect("rules" in resolveFightLeagueSettings(null)).toBe(false);
    expect("rules" in fightLeagueSettingsOf(resolveFightLeagueFields({}))).toBe(false);
    for (const mode of MODE_IDS) {
      const d = defaultSettings(mode);
      expect([mode, d.flRules]).toEqual([mode, "classic"]);
      expect([mode, settingsToSearchParams(d).has("flRu")]).toEqual([mode, false]);
      const own = modeSettingsOfSettings(d) as { fightLeague?: Record<string, unknown> };
      expect([mode, "rules" in (own.fightLeague ?? {})]).toEqual([mode, false]);
    }
    // links made before the setting: read, written and resolved without a trace of it, whatever their look
    for (const old of ["mode=fightLeague", PLATE, `${PLATE}&fl1=goku&fl2=ironman&flHp=140`, "mode=fightLeague&flSt=lilac&flM=bracket&flBr=8", "mode=fightLeague&theme=neon&flBc=0"]) {
      const s = read(old);
      expect(s.flRules, old).toBe("classic");
      expect(settingsToSearchParams(s).has("flRu"), old).toBe(false);
      expect("rules" in fightLeagueSettingsOf(s), old).toBe(false);
      // a file saved before the setting has no such field
      const file = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
      delete file.flRules;
      expect(presetToSettings(file as unknown as SimulatorSettings), old).toEqual(s);
    }
  });

  it("is a string option, not a number: no range, no slider", () => {
    expect("flRules" in FIGHT_LEAGUE_RANGES).toBe(false);
    expect(FIGHT_LEAGUE_URL_KEYS.filter((key) => key === "flRu")).toHaveLength(1);
    expect(flUrlField("flRu")).toBe("flRules");
    expect(flSettingsTableMarkdown()).toContain("| `flRu` | `flRules` | classic | – |");
  });

  it("stays out of the assistant's prompt, and a patch that names it is still checked", () => {
    expect(PROMPT_HIDDEN.has("flRules")).toBe(true);
    const base = defaultSettings("fightLeague");
    expect(assistantSettings(base).some(([key]) => key === "flRules")).toBe(false);
    expect(validateSettingsPatch(base, { flRules: "heavy" })).toMatchObject({ ok: true, patch: { flRules: "heavy" } });
    expect(validateSettingsPatch(base, { flRules: "brutal" }).ok).toBe(false);
  });
});

describe("heavy rules: the mode's settings object", () => {
  const settingsAfter = (...patches: Parameters<FightLeagueMode["setSettings"]>[0][]) => {
    const mode = new FightLeagueMode();
    for (const patch of patches) mode.setSettings(patch);
    return mode.getSettings();
  };

  it("a whole settings object without rules goes back to classic; a partial patch keeps them", () => {
    const heavy = fightLeagueSettingsOf(read("mode=fightLeague&flRu=heavy"));
    const classic = fightLeagueSettingsOf(read("mode=fightLeague"));
    expect(settingsAfter(heavy).rules).toBe("heavy");
    expect(settingsAfter(heavy, { hud: false }, { odds: false }).rules).toBe("heavy");
    expect(settingsAfter(heavy, classic)).toEqual(settingsAfter(classic));
    expect("rules" in settingsAfter(heavy, classic)).toBe(false);
    expect(settingsAfter(classic, { rules: "heavy" }).rules).toBe("heavy");
  });

  it("restarts the page's fight like the other rules (Simulator.tsx flFightKey)", () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    const key = /const flFightKey = \[([^\n]*)\]\.join/.exec(page);
    expect(key?.[1]).toContain("s.flRules");
  });

  it("reaches the engine the finder and the exports build", () => {
    const s = read("mode=fightLeague&flRu=heavy");
    const engine = createEngineForSettings(physicsConfigOfSettings(s, { width: 450, height: 450 }), s.mode, modeSettingsOfSettings(s), 2);
    expect(engine.getFightLeagueView().settings.rules).toBe("heavy");
  });
});

/** An engine that plays `query` (a Fight League link) with `seed`. */
function play(query: string, seed = 2) {
  const s = read(`mode=fightLeague&${query}`);
  const engine = createEngineForSettings(physicsConfigOfSettings(s, { width: 450, height: 450 }), s.mode, modeSettingsOfSettings(s), seed);
  return { engine, view: engine.getFightLeagueView() };
}
/** Steps until `done` (at most `sec`); every banner kind pushed on the way, with its times. */
function runUntil(game: ReturnType<typeof play>, done: () => boolean, sec = 120) {
  const { engine, view } = game;
  const banners = new Map<number, number[]>();
  let serial = 0;
  const events: string[] = [];
  for (let i = 0; i < 60 * sec && !done(); i++) {
    engine.update(1000 / 60, 0);
    for (const e of engine.consumeSoundEvents()) if (e.flRow) events.push(e.flRow);
    for (; serial < view.bannerSerial; serial++) {
      const b = view.banners[serial % FL_BANNER_CAP];
      banners.set(b.kind, [...(banners.get(b.kind) ?? []), b.t]);
    }
  }
  return { banners, events };
}
const STEP = 1000 / 60;

describe("heavy rules: the constants", () => {
  it("are the design's numbers", () => {
    expect([FL2_ATTACK_K, FL2_WEAPON_DAMAGE_K, FL2_ABILITY_DAMAGE_K, FL2_DAMAGE_K, FL2_WIDTH_K, FL2_SHOT_K, FL2_CONTROL_K]).toEqual([0.5, 2, 1.5, 0.75, 1.3, 1.6, 0.6]);
    expect(FL2_STEPS.map((s) => [s.weapon, s.ability, s.size, s.reach])).toEqual([
      [1, 1, 1, 1],
      [1.6, 1.5, 1.3, 1.15],
      [2.2, 2, 1.6, 1.3],
    ]);
    expect([1, 0.67, 2 / 3, 0.5, 0.34, 1 / 3, 0.01, 0].map(fl2StepAt)).toEqual([0, 0, 1, 1, 1, 2, 2, 2]);
  });

  it("have a damage factor for every fighter of a division, and 1 for Gerald, a made fighter and any other word", () => {
    const rows = FL_ROSTER.filter((r) => r.division !== "wildcard").map((r) => r.id);
    expect(rows.filter((id) => !Object.prototype.hasOwnProperty.call(FL2_DAMAGE, id))).toEqual([]);
    expect(Object.keys(FL2_DAMAGE).filter((id) => !rows.includes(id))).toEqual([]);
    for (const [id, k] of Object.entries(FL2_DAMAGE)) expect([id, flRules2Damage(id), k >= 0.35 && k <= 2.8]).toEqual([id, k, true]);
    for (const id of ["gerald", "my-fighter", "nobody", "constructor", ""]) expect(flRules2Damage(id), id).toBe(1);
  });

  it("give the view its fields: the rules, form 1 and the factors of the first form (1 under the classic rules)", () => {
    for (const [query, rules, size, shot] of [["", "classic", 1, 1], ["flRu=heavy", "heavy", FL2_WIDTH_K, FL2_SHOT_K]] as const) {
      const game = play(query);
      expect(game.view.rules).toBe(rules);
      for (const f of game.view.fighters) expect([f.form, f.formMs, f.reachK, f.sizeK, f.shotK]).toEqual([1, -Infinity, 1, size, shot]);
    }
  });
});

describe("heavy rules: the timing", () => {
  it("answers the launch, the hold and the finale by the rules; absent is classic", () => {
    expect([flLaunchMs(), flLaunchMs("classic"), flLaunchMs("heavy")]).toEqual([FL_INTRO_MS, FL_INTRO_MS, 500]);
    expect([flWinHoldMs({}), flWinHoldMs({ rules: "classic" }), flWinHoldMs({ rules: "heavy" })]).toEqual([3000, 3000, 1500]);
    expect([flWinHoldSecOf({}), flWinHoldSecOf({ flRules: "classic" }), flWinHoldSecOf({ flRules: "heavy" })]).toEqual([3, 3, 1.5]);
    expect([flFinaleSecOf({}), flFinaleSecOf({ flRules: "classic" }), flFinaleSecOf({ flRules: "heavy" })]).toEqual([1.2, 1.2, 0]);
  });

  it("launches at 500 ms with no card, count or word", () => {
    const game = play("flRu=heavy");
    expect(game.view.introMs).toBe(500);
    const start = game.view.fighters.map((f) => [f.x, f.y]);
    const { banners, events } = runUntil(game, () => game.view.timeMs >= 500 - STEP - 1e-6);
    expect(game.view.fighters.map((f) => [f.x, f.y])).toEqual(start);
    const more = runUntil(game, () => game.view.timeMs >= 2500);
    expect(game.view.fighters.every((f, i) => Math.hypot(f.x - start[i][0], f.y - start[i][1]) > 1)).toBe(true);
    for (const kind of [FB_VS, FB_COUNT, FB_FIGHT]) expect([kind, banners.has(kind) || more.banners.has(kind)]).toEqual([kind, false]);
    for (const row of ["vs", "intro", "tick", "fight"]) expect([row, events.includes(row) || more.events.includes(row)]).toEqual([row, false]);
    // the classic rules keep all of it
    const classic = play("");
    const old = runUntil(classic, () => classic.view.timeMs >= 2500);
    expect(classic.view.introMs).toBe(FL_INTRO_MS);
    expect([old.banners.get(FB_VS)?.length, old.banners.get(FB_COUNT)?.length, old.banners.get(FB_FIGHT)?.length]).toEqual([1, 3, 1]);
  });

  it("has no slow finale, whatever the switch says: the verdict stands in the last blow's step", () => {
    for (const seed of [1, 2, 3, 4]) {
      const game = play("flRu=heavy&flSm=1", seed);
      const { view } = game;
      const { banners } = runUntil(game, () => view.finished && view.timeMs > view.finishMs + 200);
      expect([seed, view.finished, view.finale.from]).toEqual([seed, true, -1]);
      expect(view.finishMs).toBe(Math.max(...view.fighters.map((f) => f.koMs)));
      if (view.winnerTeam >= 0) expect(banners.get(FB_WIN)).toEqual([view.finishMs]);
      expect(flHoldEndMs(view)).toBe(view.finishMs + 1500);
    }
  }, 60_000);

  it("gives the verdict at the time cap itself", () => {
    const game = play("flRu=heavy&flT=3&flSD=0&flHp=5000");
    const { view } = game;
    const { banners } = runUntil(game, () => view.finished && view.timeMs > view.finishMs + 200, 20);
    expect([view.byTime, banners.has(FB_TIME)]).toEqual([true, false]);
    expect(view.finishMs).toBeCloseTo(3500, -2);
    expect(banners.get(view.winnerTeam >= 0 ? FB_WIN : FB_DRAW)).toEqual([view.finishMs]);
  });

  it("goes from game to game of a series in 0.7 s, with no card", () => {
    const game = play("flRu=heavy&flBo=3&flHp=40");
    const { view } = game;
    const { banners } = runUntil(game, () => view.matchOver);
    const end = view.finishMs;
    expect(view.finished).toBe(false);
    const more = runUntil(game, () => view.matchSerial > 1, 5);
    expect(view.show.matchStartMs - end).toBeGreaterThanOrEqual(700 - 1e-6);
    expect(view.show.matchStartMs - end).toBeLessThanOrEqual(700 + STEP + 1e-6);
    expect(view.introMs - view.show.matchStartMs).toBe(500);
    expect(banners.has(FB_GAME) || more.banners.has(FB_GAME)).toBe(false);
  });
});

describe("heavy rules: the verdict on the picture", () => {
  afterEach(() => {
    endHouse();
    vi.restoreAllMocks();
  });
  const FORMATS = { duel: "", "2v2": "&flM=2v2", "four-way": "&flM=ffa4", "best of 3": "&flBo=3", boss: "&flM=boss&flBw=2", bracket: "&flM=bracket&flBr=4&flCard=0", cap: "&flT=3&flSD=0&flHp=5000" } as const;

  it("shows the winner from the last blow to the clip's last frame, 2 s after it, in every format and look, and never the old card", { timeout: 120_000 }, () => {
    // (the panels with no winner among them are the versus card's)
    const panels = vi.spyOn(FlCardsPainter.prototype as unknown as { drawPanels: (...args: unknown[]) => void }, "drawPanels");
    const g = fakeCanvas(450, 450).ctx as unknown as CanvasRenderingContext2D;
    const frame = { width: 450, height: 450, inset: 0 };
    for (const [format, query] of Object.entries(FORMATS)) {
      const game = play(`flRu=heavy&flHp=60${query}`, 1);
      const { view, engine } = game;
      runUntil(game, () => view.finished, 400);
      expect([format, view.finished, view.byTime, view.winnerTeam >= 0]).toEqual([format, true, format === "cap", true]);
      const layers = { lilac: new FightLeagueLayer(), noir: new FightLeagueLayer(), plate: new FightLeagueLayer() };
      let frames = 0;
      // (the winner's banner is stamped with the last blow's time in the step after it)
      while (view.timeMs < view.finishMs + 2000 - 1e-6) {
        engine.update(STEP, 0);
        const pick = flBannerSchedule(view, view.timeMs, { index: -1, start: 0, kind: 0 });
        expect([format, pick.kind, pick.start]).toEqual([format, FB_WIN, view.finishMs]);
        if (frames++ % 8 > 0 && view.timeMs < view.finishMs + 1960) continue;
        for (const [look, layer] of Object.entries(layers)) {
          view.settings.stage = look === "noir" ? "noir" : "lilac";
          panels.mockClear();
          if (look === "plate") beginHouse(450, "#e9e7e0", "#0b0b0d", view.timeMs);
          layer.drawOverlay(g, view, options(), frame);
          endHouse();
          const at = `${format}, ${look}, ${Math.round(view.timeMs - view.finishMs)} ms`;
          expect([at, layer.verdictTitle === ""]).toEqual([at, false]);
          expect([at, panels.mock.calls.filter((args) => args[args.length - 1] === null).length]).toEqual([at, 0]);
        }
      }
      expect(frames).toBeGreaterThan(110);
    }
  });

  it("plays the last blow's sting and call as before, without its word in the ring; the classic rules keep both", () => {
    for (const [query, inRing] of [["flRu=heavy", false], ["", true]] as const) {
      const game = play(query, 3);
      const { view } = game;
      const { banners, events } = runUntil(game, () => view.finished && view.timeMs > view.finishMs + 1500);
      expect([query, view.byTime, view.winnerTeam >= 0]).toEqual([query, false, true]);
      expect([query, banners.has(FB_FINAL_KO)]).toEqual([query, inRing]);
      expect([query, events.filter((row) => row === "finalKo").length]).toEqual([query, 2]); // (the sting on the match bus, the announcer's call)
      expect([query, events.includes("win"), events.includes("wins")]).toEqual([query, true, true]);
    }
  });
});

describe("the blows ring", () => {
  /** The private hit the rules land, called by hand between two steps of a running fight. */
  type Hits = { hit(ctx: unknown, attacker: unknown, target: unknown, damage: number, dx: number, dy: number, kb: number, sound: string, opts: Record<string, unknown>): number; ctxRef: unknown };
  const modeOf = (engine: ReturnType<typeof play>["engine"]) => Object.values(engine as unknown as Record<string, unknown>).find((v): v is Hits => v instanceof FightLeagueMode) as Hits;
  const last = (view: ReturnType<typeof play>["view"], back = 1) => view.blows[(view.blowSerial - back) % FL_BLOW_CAP];

  it("holds one entry a victim and step, where one damage event swallows two hits 100 ms apart", () => {
    for (const rules of ["", "flRu=heavy"]) {
      const { engine, view } = play(`${rules}&flHp=1000`, 3);
      // before the launch nobody strikes: every hit here is the test's
      for (let i = 0; i < 6; i++) engine.update(STEP, 0);
      const mode = modeOf(engine);
      const [a, b] = view.fighters;
      const k = a.damage * (view.rules === "heavy" ? FL2_DAMAGE_K * FL2_ABILITY_DAMAGE_K : 1); // (what the rules make of a hit without a weapon)
      const strike = (amount: number) => mode.hit(mode.ctxRef, a, b, amount / k, 1, 0, 0, "blunt", { ignoreIframes: true });
      const share = (amount: number) => amount / b.maxHp;
      expect([view.blowSerial, view.eventSerial]).toEqual([0, 0]);
      strike(0.176 * b.maxHp);
      const serial = view.eventSerial;
      expect(view.blowSerial).toBe(1);
      expect([last(view).slot, last(view).by, last(view).ko, last(view).dx]).toEqual([b.slot, a.slot, 0, 1]);
      expect(last(view).share).toBeCloseTo(0.176, 9);
      for (let i = 0; i < 6; i++) engine.update(STEP, 0);
      strike(0.04 * b.maxHp);
      expect(view.blowSerial).toBe(2);
      expect(last(view).share).toBeCloseTo(0.04, 9);
      expect(last(view).t - last(view, 2).t).toBeCloseTo(100, 6);
      expect(last(view, 2).share).toBeCloseTo(0.176, 9);
      // two hits in one step are one blow, its place and striker the larger one's
      strike(0.05 * b.maxHp);
      expect(view.blowSerial).toBe(2);
      expect(last(view).share).toBeCloseTo(0.09, 9);
      expect(last(view).top).toBeCloseTo(0.05 * b.maxHp, 6);
      // the damage event grew in place: no serial of its own, the sum of all three
      const damage = view.events.filter((e) => e.kind === EV_DAMAGE);
      expect(damage).toHaveLength(1);
      expect(share(damage[0].value)).toBeCloseTo(0.266, 9);
      expect(view.eventSerial).toBeGreaterThanOrEqual(serial);
    }
  });

  it("adds up to every hit of a fight, marks the blow that fells and the last one, and starts over", { timeout: 60_000 }, () => {
    for (const query of ["", "flRu=heavy", "flRu=heavy&flM=ffa4", "flM=2v2", "flRu=heavy&fl1=pikachu&fl2=charizard"]) {
      const game = play(query, 2);
      const { engine, view } = game;
      expect([view.blowSerial, view.blows.every((b) => b.slot === -1 && b.t === -Infinity)]).toEqual([0, true]);
      const kos: number[] = [];
      let seen = 0;
      while (!view.finished && view.timeMs < 120_000) {
        engine.update(STEP, 0);
        const slots: number[] = [];
        for (; seen < view.blowSerial; seen++) {
          const b = view.blows[seen % FL_BLOW_CAP];
          const f = view.fighters[b.slot];
          slots.push(b.slot);
          expect(b.share).toBeCloseTo(b.value / f.maxHp, 9);
          expect(b.top).toBeLessThanOrEqual(b.value + 1e-9);
          expect(Math.hypot(b.dx, b.dy)).toBeCloseTo(1, 6);
          expect([b.by >= 0, view.timeMs - b.t <= STEP + 1e-6]).toEqual([true, true]);
          expect(b.ko > 0).toBe(!f.alive);
          if (b.ko > 0) kos.push(b.ko);
        }
        expect(new Set(slots).size).toBe(slots.length); // one a victim and step
      }
      expect([query, view.finished, view.byTime]).toEqual([query, true, false]);
      expect([query, kos.length]).toEqual([query, view.kos]);
      expect([query, kos.filter((ko) => ko === 2).length]).toEqual([query, view.events.slice(0, FL_EVENT_CAP).filter((e) => e.kind === EV_KO && e.aux === 1).length]);
      const fresh = play(query, 2).view;
      expect(fresh.blowSerial).toBe(0);
      engine.initFightLeague();
      expect([view.blowSerial, view.blows.every((b) => b.slot === -1)]).toEqual([0, true]);
    }
  });
});

describe("heavy rules: the lengths the page plans with", () => {
  const show = (kind: FlShowKind, rules?: "classic" | "heavy", cardSec = 2.5, hp = 100) => flShowClipEstimateSec({ kind, bestOf: kind === "series" ? 3 : 1, bracketSize: 8, bossWaves: 5, cardSec, hp, rules });

  it("counts a show's launch, interludes and hold by its rules", () => {
    // the classic numbers, as they always were
    for (const rules of [undefined, "classic"] as const) {
      expect(show("series", rules)).toBeCloseTo(2.5 * 18.5 + 1.5 * 3.3 + 4.2, 9);
      expect(show("bracket", rules)).toBeCloseTo(7 * 18.5 + 6 * 3.3 + 4.2, 9);
      expect(show("boss", rules)).toBeCloseTo(5 * 18.5 + 4 * 3.3 + 4.2, 9);
    }
    // no card between two matches, whatever the link's: 0.7 s from game to game of a series, 1.3 s in a bracket and a boss run; a fight
    // lasts by its health
    expect(show("series", "heavy")).toBeCloseTo(2.5 * (0.5 + 11.5) + 1.5 * 0.7 + 1.5, 9);
    for (const kind of ["series", "bracket", "boss"] as const) expect(show(kind, "heavy", 9)).toBe(show(kind, "heavy"));
    expect(show("bracket", "heavy")).toBeCloseTo(7 * (0.5 + 11.5) + 6 * 1.3 + 1.5, 9);
    expect(show("boss", "heavy")).toBeCloseTo(5 * (0.5 + 5.5) + 4 * 1.3 + 1.5, 9);
    expect(show("boss", "heavy", 2.5, 40)).toBeCloseTo(5 * (0.5 + 2.2) + 4 * 1.3 + 1.5, 9);
    expect([show("single"), show("single", "heavy")]).toEqual([0, 0]);
    // the panel and the page hand the rules over
    for (const file of ["Simulator.tsx", "sections/FightLeagueShowsSection.tsx"]) {
      const code = fs.readFileSync(path.join(process.cwd(), "src/components/simulator", file), "utf8");
      expect(/flShowClipEstimateSec\(\{[^}]*rules: \w+\.flRules/.test(code), file).toBe(true);
    }
  });

  it("says about as long as a bracket of sixteen and a boss run of ten really take", { timeout: 60_000 }, () => {
    for (const [query, hp] of [["flM=bracket&flBr=16", 40], ["flM=boss&flBw=10&fl1=gerald", 40], ["flM=boss&flBw=10&fl1=gerald", 140]] as const) {
      const s = read(`mode=fightLeague&flRu=heavy&r=12&flHp=${hp}&${query}`);
      const request = finderRequestOfSettings(s, { width: 880, height: 495 }, 900);
      const ends = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((seed) => simulateSeed(seed, request, 900_000) / 1000).sort((a, b) => a - b);
      const said = flEstimatedRunSec(s) / ends[4];
      expect(said, `${query} ${hp}: ${ends.join(" ")}`).toBeGreaterThan(0.65);
      expect(said, `${query} ${hp}: ${ends.join(" ")}`).toBeLessThan(1.6);
      expect(flEstimatedRunSec(s) + 1.5).toBeCloseTo(flShowClipEstimateSec({ kind: s.flMatch as FlShowKind, bestOf: 1, bracketSize: s.flBracketSize, bossWaves: s.flBossWaves, cardSec: 2.5, hp, rules: "heavy" }), 9); // (the hold is counted once)
    }
  });

  it("finds the health for a length on a show of many matches, and offers no length for one too long to play", { timeout: 120_000 }, async () => {
    vi.stubGlobal("window", { setTimeout });
    const s = read("mode=fightLeague&flRu=heavy&r=12&flHp=40&flM=bracket&flBr=16");
    const found = await flHpForLength(s, 60, () => false);
    expect(found!.hp).toBeLessThan(40);
    expect(Math.abs(found!.sec - 60)).toBeLessThan(12);
    expect(await flHpForLength(s, 60, () => true)).toBeNull();
    const seeds = (query: string) => flLengthSeeds(read(`mode=fightLeague&${query}`)).length;
    expect([seeds("flM=bracket&flBr=4"), seeds("flM=bracket&flBr=16"), seeds("flM=boss&flBw=40"), seeds("flM=bracket&flBr=64"), seeds("")]).toEqual([3, 3, 3, 0, 8]);
    expect(await flHpForLength(read("mode=fightLeague&flRu=heavy&flM=bracket&flBr=64"), 60, () => false)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("keeps the Find length measured on classic fights to classic fights", () => {
    expect(["mode=fightLeague", "mode=fightLeague&flRu=classic", PLATE, "mode=fightLeague&flRu=heavy", `${PLATE}&flRu=heavy`].map((query) => clipPacingFindSec(read(query)))).toEqual([17, 17, 17, 30, 30]);
  });
});

type Inner = { begin(view: ReturnType<typeof play>["view"], o: FightLeagueRenderOptions): void; fr: FlFrame };
const options = (o: Partial<FightLeagueRenderOptions> = {}): FightLeagueRenderOptions => ({ dpr: 1, numbers: true, teamColors: null, teamBanner: false, labels: DEFAULT_FIGHT_LEAGUE_LABELS, ...o });

describe("the house painters' clocks (FlFrame)", () => {
  const finished = (query: string, seed: number) => {
    const game = play(query, seed);
    runUntil(game, () => game.view.finished && game.view.timeMs > game.view.finishMs + 100);
    return game.view;
  };

  it("count from the match's start, and from the last blow: the stop's real time when the camera ran it, else the simulation's", () => {
    const layer = new FightLeagueLayer() as unknown as Inner;
    const game = play("flRu=heavy", 3);
    layer.begin(game.view, options({ koStopMs: 9999 }));
    expect([layer.fr.house, layer.fr.still, layer.fr.openMs, layer.fr.endMs, layer.fr.openerAge]).toEqual([false, false, 0, -1, Infinity]);
    const view = finished("flRu=heavy", 3);
    const sim = view.timeMs - view.finishMs;
    expect(view.byTime).toBe(false);
    const at = (o: Partial<FightLeagueRenderOptions>) => {
      layer.begin(view, options(o));
      return layer.fr.endMs;
    };
    expect(at({ koStopMs: 0 })).toBe(0);
    expect(at({ koStopMs: 417 })).toBe(417); // (the same simulation step: the stop holds it)
    expect(at({})).toBe(sim);
    expect(at({ koStopMs: Infinity })).toBe(sim);
    // reduced motion and Impact frames off have no stop: a value left over from an earlier run is not read
    const still = new FightLeagueLayer() as unknown as Inner;
    still.begin(view, options({ koStopMs: 90_000, reducedMotion: true }));
    expect([still.fr.endMs, still.fr.still]).toEqual([sim, true]);
    const flat = finished("flRu=heavy&flIf=0", 3);
    const plain = new FightLeagueLayer() as unknown as Inner;
    plain.begin(flat, options({ koStopMs: 90_000 }));
    expect(plain.fr.endMs).toBe(flat.timeMs - flat.finishMs);
  });
});

describe("the house painters (fightLeague/house*.ts)", () => {
  afterEach(() => {
    endHouse();
    vi.restoreAllMocks();
  });
  /** Draws one frame and names every house painter's method it called, in order. */
  const drawn = (look: boolean, layer = new FightLeagueLayer(), o = options()) => {
    const calls: string[] = [];
    for (const [name, painter] of Object.entries({ HouseBodies, HouseFinish, HouseFx, HouseProjectiles, HouseWeapons })) {
      const proto = painter.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
      for (const key of Object.getOwnPropertyNames(proto)) {
        if (key === "constructor") continue;
        const own = proto[key];
        vi.spyOn(proto, key).mockImplementation(function (this: unknown, ...args: unknown[]) {
          calls.push(`${name}.${key}`);
          return own.apply(this, args);
        });
      }
    }
    const game = play("", 3);
    runUntil(game, () => game.view.timeMs > 3000);
    const g = fakeCanvas(450, 450).ctx as unknown as CanvasRenderingContext2D;
    if (look) beginHouse(450, "#e9e7e0", "#0b0b0d", game.view.timeMs);
    layer.drawStage(g, game.view, o);
    layer.drawBodies(g, game.view, o);
    endHouse();
    return { calls, view: game.view, layer: layer as unknown as Inner };
  };

  it("draw the fight in the house look, in the design's order, and nothing in any other look", () => {
    const { calls, layer, view } = drawn(true);
    const fighters = (name: string) => view.fighters.map(() => name);
    expect(calls).toEqual([
      "HouseBodies.begin",
      "HouseWeapons.begin",
      "HouseProjectiles.begin",
      "HouseFx.begin",
      "HouseFinish.pose",
      "HouseFx.wallPath",
      "HouseFinish.pose", // (each entry of the frame)
      "HouseFx.drawFloor",
      "HouseProjectiles.drawUnder",
      "HouseBodies.drawTrails",
      "HouseFinish.drawUnder",
      ...fighters("HouseWeapons.drawWeapons"),
      ...fighters("HouseBodies.drawFighter"),
      ...fighters("HouseWeapons.drawShields"),
      "HouseFx.drawSigns",
      "HouseProjectiles.drawShots",
      "HouseFinish.drawOver",
      "HouseFx.drawChips",
      ...fighters("HouseBodies.drawHealth"),
      "HouseFx.drawNumbers",
    ]);
    expect(layer.fr.house).toBe(true);
    vi.restoreAllMocks();
    const other = drawn(false);
    expect([other.calls, other.layer.fr.house]).toEqual([[], false]);
  });

  it("get the fight's own places, zoom and angles before every pose, however often the frame is entered", () => {
    const seen: number[][] = [];
    vi.spyOn(HouseFinish.prototype, "pose").mockImplementation((fr: FlFrame) => {
      seen.push([fr.zoomK, fr.dx[0], fr.dy[0], fr.grey[0], Number.isNaN(fr.pose[0]) ? 1 : 0]);
      fr.zoomK *= 2;
      fr.dx[0] += 5;
      fr.grey[0] = 1;
      fr.pose[0] = 0.5;
    });
    const layer = new FightLeagueLayer();
    const inner = layer as unknown as Inner;
    const game = play("", 3);
    runUntil(game, () => game.view.timeMs > 3000);
    beginHouse(450, "#e9e7e0", "#0b0b0d", game.view.timeMs);
    inner.begin(game.view, options());
    inner.begin(game.view, options({ koStopMs: 100 }));
    inner.begin(game.view, options({ koStopMs: 200 }));
    expect(seen).toHaveLength(3);
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[2]).toEqual(seen[0]);
    expect(seen[0].slice(3)).toEqual([0, 1]);
  });

  it("take their colours from one place, a match at a time", () => {
    const game = play("", 3);
    const inks: FlHouseInk[] = Array.from({ length: 8 }, () => ({ main: "", second: "" }));
    fillHouseInks(game.view, inks);
    expect(inks.slice(0, 2).map((ink) => ink.main)).toEqual(matchColours(game.view.fighters.map((f) => f.row)));
    expect(inks.slice(2).every((ink) => ink.main === "")).toBe(true);
    const { layer } = drawn(true);
    expect(layer.fr.inks.slice(0, 2)).toEqual(inks.slice(0, 2));
  });

  it("draw a still of every fighter of the roster for the panel", () => {
    for (const row of FL_ROSTER) {
      const ctx = fakeCanvas(96, 96).ctx;
      drawFighterStill(ctx as unknown as CanvasRenderingContext2D, row, 96);
      expect(ctx.calls.some((c) => c.name === "fill"), row.id).toBe(true);
      expect(ctx.calls.filter((c) => c.name === "save").length, row.id).toBe(ctx.calls.filter((c) => c.name === "restore").length);
    }
  });
});

describe("the struck sound set, the start look and the words", () => {
  // --- struck --- (its sounds are proven in tests/fightLeagueSound.test.ts)
  it("reads and writes flSnd=struck, and every cue of a fight resolves in that set alone: a clip, a struck sound or silence", () => {
    expect(FL_SOUND_OPTIONS).toEqual(["signature", "kinds", "legacy", "struck"]);
    expect(FL_SOUND_SETS).toEqual(FL_SOUND_OPTIONS);
    const s = read("mode=fightLeague&flSnd=struck");
    expect([s.flSound, settingsToSearchParams(s).get("flSnd")]).toEqual(["struck", "struck"]);
    expect(defaultSettings("fightLeague").flSound).toBe("signature");
    const clips: FlClipLookup = { clip: (id, slot) => (slot === "hit" ? { key: `${id}/${slot}`, durationSec: 1 } : null) } as FlClipLookup;
    const { engine, view } = play("flRu=heavy", 3);
    const seen = new Set<string>();
    let cues = 0;
    while (view.timeMs < 30_000) {
      engine.update(1000 / 60, 0);
      for (const ev of engine.consumeSoundEvents()) {
        if (!ev.flCue) continue;
        for (const announcer of [true, false]) {
          const plain = resolveFlSound(ev, NO_FL_CLIPS, { set: "struck", announcer, custom: true });
          expect(["struck", "silent"], ev.flCue).toContain(plain?.source);
          seen.add(plain!.source);
          const own = resolveFlSound(ev, clips, { set: "struck", announcer, custom: true });
          expect(own!.source, ev.flCue).toBe(ev.flCue === "blow" ? "clip" : plain!.source);
          // the switch turns the user's clips off, as in every set
          expect(resolveFlSound(ev, clips, { set: "struck", announcer, custom: false })).toEqual(plain);
        }
        cues++;
      }
    }
    expect([...seen].sort()).toEqual(["silent", "struck"]);
    expect(cues).toBeGreaterThan(50);
  });

  it("starts a new visitor's fight under the heavy rules, Thor against Loki, and leaves the link base on the classic ones", () => {
    expect(clipStartSettings("fightLeague")).toEqual({ flRules: "heavy", flSound: "struck", flHp: 140, ballRadius: 12, flOdds: false });
    expect(clipPacingDefaults("fightLeague")).toEqual({});
    const start = startSettings("fightLeague");
    expect([start.themeId, start.clipHook, start.flFighterA, start.flFighterB, start.flMatch, start.flBestOf]).toEqual(["plate", true, "thor", "loki", "1v1", 1]);
    const base = defaultSettings("fightLeague");
    expect([base.flRules, base.flSound, base.flHp, base.flOdds]).toEqual(["classic", "signature", 100, true]);
    // its link opens the same page, every value written out
    const link = settingsToSearchParams(start);
    expect([link.get("flRu"), link.get("flSnd"), link.get("flHp"), link.get("r"), link.get("flOd")]).toEqual(["heavy", "struck", "140", "12", "0"]);
    expect(settingsFromSearchParams(link)).toEqual(start);
    // a bare link stays the fight it was
    expect(settingsFromSearchParams(new URLSearchParams("mode=fightLeague"))).toEqual(base);
  });

  it("tells the crew what the end of a fight shows: the line over the health left in the house look, the old card elsewhere", () => {
    const words = (settings: SimulatorSettings) => endBannersOf(settings).map((b) => b.words);
    expect(words(startSettings("fightLeague"))).toEqual(["a line naming the one left standing, with the health left as a big number"]);
    expect(words(defaultSettings("fightLeague"))).toEqual(["KO!, then the champion's banner and card"]);
  });

  it("hands the head its words with the names' places still in, in every language", () => {
    const places: Record<string, string[]> = { hook2: ["a", "b"], hook3: ["a", "b", "c"], hook4: ["a", "b", "c", "d"], hookBracket: [], hookBoss: ["a"], bossWins: ["a", "n"], healthLeft: [], won: [] };
    const page = fs.readFileSync(path.resolve(__dirname, "../src/components/simulator/Simulator.tsx"), "utf8");
    for (const [word, names] of Object.entries(places)) {
      const key = `canvasFl${word[0].toUpperCase()}${word.slice(1)}`;
      expect(page).toContain(`${word}: t("FightLeague.${key}"),`);
      for (const [locale, messages] of [["en", en], ["pl", pl], ["es", es]] as const) {
        const text = (messages.FightLeague as Record<string, string>)[key];
        // (Polish counts the beaten without their victor's name, which it would have to decline)
        const want = locale === "pl" && word === "bossWins" ? ["n"] : names;
        expect([...text.matchAll(/\[(\w+)\]/g)].map((m) => m[1]), `${locale} ${key}`).toEqual(want);
        expect(text, `${locale} ${key}`).not.toMatch(/[!¡{}]/);
      }
      expect((en.FightLeague as Record<string, string>)[key]).toBe(DEFAULT_FL_HOUSE_LABELS[word as keyof typeof DEFAULT_FL_HOUSE_LABELS]);
    }
  });
});
