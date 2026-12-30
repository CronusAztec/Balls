import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { PROMPT_HIDDEN, assistantSettings, validateSettingsPatch } from "@/lib/desktop/ai/settingsPatch";
import {
  DEFAULT_FIGHT_LEAGUE_SETTINGS,
  FIGHT_LEAGUE_RANGES,
  FIGHT_LEAGUE_URL_KEYS,
  FL_RULES,
  FightLeagueMode,
  defaultFightLeagueFields,
  fightLeagueSettingFields,
  fightLeagueSettingsOf,
  isFlRules,
  resolveFightLeagueFields,
  resolveFightLeagueSettings,
} from "@/lib/physics/modes/fightLeague";
import { flSettingsTableMarkdown, flUrlField } from "@/lib/physics/modes/fightLeagueDocs";
import { MODE_IDS } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";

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
