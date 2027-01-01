/*
 * --- fight-question --- A Fight League clip in the house look asks with its fighters' names ("Thor or Loki?"). Its title and its
 * caption open with that same question (components/simulator/fightLeague/house.ts flHouseQuestion, Simulator.tsx ownQuestionOf), not
 * with the mode's "Who wins?". Each fight here is played by a real engine, from its link.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_FL_HOUSE_LABELS, flHouseHook, flHouseQuestion, flRaceQuestion } from "@/components/simulator/fightLeague/house";
import type { FlHouseLabels } from "@/components/simulator/fightLeague/frame";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import { clipQuestionOf, openingTitle, otherOpeningOf } from "@/lib/clipQuestion";
import { settingsFromSearchParams } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import en from "../messages/en.json";
import es from "../messages/es.json";
import pl from "../messages/pl.json";

const LOCALES = { en, pl, es } as const;
type Locale = keyof typeof LOCALES;
const wordsOf = (locale: Locale): FlHouseLabels => {
  const m = LOCALES[locale].FightLeague;
  return { ...DEFAULT_FL_HOUSE_LABELS, hook2: m.canvasFlHook2, hook3: m.canvasFlHook3, hook4: m.canvasFlHook4, hookBracket: m.canvasFlHookBracket, hookBoss: m.canvasFlHookBoss };
};
function fight(query: string, seed = 18) {
  const s = settingsFromSearchParams(new URLSearchParams(`mode=fightLeague&theme=plate&hk=1&flRu=heavy&${query}`));
  const engine = createEngineForSettings(physicsConfigOfSettings(s, { width: 800, height: 800 }), s.mode, modeSettingsOfSettings(s), seed);
  return { s, view: engine.getFightLeagueView() };
}
const asked = (query: string) => {
  const { view } = fight(query);
  return (Object.keys(LOCALES) as Locale[]).map((locale) => flHouseQuestion(view, wordsOf(locale)));
};

describe("the question of a fight, as the words of its clip", () => {
  it("names the two fighters of a duel, in three languages", () => {
    expect(asked("fl1=thor&fl2=loki")).toEqual(["Thor or Loki?", "Thor czy Loki?", "¿Thor o Loki?"]);
  });

  it("names two teams, and three and four fighters, on one line", () => {
    expect(asked("flM=2v2&fl1=thor&fl2=hulk&fl3=loki&fl4=thanos")).toEqual(["Thor + Hulk or Loki + Thanos?", "Thor + Hulk czy Loki + Thanos?", "¿Thor + Hulk o Loki + Thanos?"]);
    expect(asked("flM=ffa3&fl1=thor&fl2=loki&fl3=hulk")).toEqual(["Thor, Loki or Hulk?", "Thor, Loki czy Hulk?", "¿Thor, Loki o Hulk?"]);
    expect(asked("flM=ffa4&fl1=thor&fl2=loki&fl3=hulk&fl4=thanos")).toEqual(["Thor, Loki, Hulk or Thanos?", "Thor, Loki, Hulk czy Thanos?", "¿Thor, Loki, Hulk o Thanos?"]);
  });

  it("asks a bracket's and a boss run's own question", () => {
    expect(asked("flM=bracket")).toEqual([en, pl, es].map((m) => m.FightLeague.canvasFlHookBracket));
    expect(asked("flM=boss&fl1=thor")).toEqual(["How many can Thor beat?", pl.FightLeague.canvasFlHookBoss.replace("[a]", "Thor"), "¿A cuántos vence Thor?"]);
  });

  it("is a race's when its arenas all ask it, and no one fight's when they differ", () => {
    const words = wordsOf("en");
    const duel = [1, 2].map((seed) => fight("fl1=thor&fl2=loki", seed).view);
    expect(flRaceQuestion(duel, words)).toBe("Thor or Loki?");
    expect(flRaceQuestion([duel[0]], words)).toBe("Thor or Loki?");
    // (a random slot draws by its arena's seed, and an arena may play another mode)
    const drawn = [1, 2, 3, 4].map((seed) => fight("fl1=thor&fl2=random", seed).view);
    expect(new Set(drawn.map((view) => flHouseQuestion(view, words))).size).toBeGreaterThan(1);
    expect(flRaceQuestion(drawn, words)).toBe("");
    expect(flRaceQuestion([duel[0], null], words)).toBe("");
    expect(flRaceQuestion([], words)).toBe("");
    const sim = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    expect(sim).toContain("look.arenaCount > 1 ? (splitRunnerRef.current?.getEngines() ?? []) : [engine]");
  });

  it("is the painter's text, its second line after a space", () => {
    const { view } = fight("flM=2v2&fl1=thor&fl2=hulk&fl3=loki&fl4=thanos");
    const parts = flHouseHook(view, wordsOf("en"), []).map((p) => p.text).join("");
    expect(parts).toContain("\n");
    expect(flHouseQuestion(view, wordsOf("en"))).toBe(parts.replace(/\s+/g, " "));
  });

  it("stands where the mode's question stood: after a typed title, and nowhere in a look that asks nothing", () => {
    const { s, view } = fight("fl1=thor&fl2=loki");
    const own = flHouseQuestion(view, wordsOf("en"));
    expect(clipQuestionOf(s, own)).toBe("Thor or Loki?");
    expect(clipQuestionOf({ ...s, loopHudTitle: "My fight" }, own)).toBe("My fight");
    expect(clipQuestionOf({ ...s, themeId: "" }, own)).toBeNull();
    // the other opening: the mode's second line, and back to the fight's own question
    const lines = { first: own, alt: en.ClipHooksAlt.fightLeague };
    expect(otherOpeningOf(s, lines)).toBe(en.ClipHooksAlt.fightLeague);
    const second = { ...s, loopHudTitle: en.ClipHooksAlt.fightLeague };
    expect(otherOpeningOf(second, lines)).toBe("Thor or Loki?");
    expect(openingTitle(second, lines, "Thor or Loki?")).toBe("");
  });

  it("is read off the engine that played the clip's run, for the words, the other opening and the panel's field", () => {
    const sim = fs.readFileSync(path.join(process.cwd(), "src/components/simulator/Simulator.tsx"), "utf8");
    expect(sim).toContain("question: clipQuestionOf(look, ownQuestionOf(look, engine))");
    expect(sim).toContain("kit: clipKitRef.current(s, exported.engine)");
    expect(sim).toContain("const own = ownQuestionRef.current(s, exported.engine);");
    // (a state updater runs inside a render, before that render has made the canvas' words: no question is asked in one)
    for (const line of sim.split("\n").filter((l) => l.includes("setExportResult((last)"))) expect(line).not.toMatch(/QuestionRef\.current\(|clipKitRef\.current\(/);
    expect(sim).toContain('first: exportResult?.run?.own ?? ""');
    expect(sim).toContain("ownQuestion={stageQuestion");
  });
});
