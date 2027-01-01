import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { IntlMessageFormat } from "intl-messageformat";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import type { Translate } from "@/components/simulator/ControlPrimitives";
import FightLeagueSection from "@/components/simulator/sections/FightLeagueSection";
import { FL_FORMATS, FL_GROUPS, FL_GROUP_IDS, FL_GROUP_LABELS, FL_HOUSE_HIDDEN_KEYS, FL_MATCHUPS, FL_LENGTHS, FL_UNGROUPED, FL_WEAPON_WORDS, flCardName, flDeal, flFormatOf, flFormatPatch, flGroupFighters, flGroupOfValue, flGroupRandoms, flHoldsMatchup, flMatchPatch, flMatchupPatch, flPresetRowPatch, flRulesPatch, flSwapPatch, flWeaponWords } from "@/components/simulator/sections/fightLeaguePanel";
import { flEvenTeams, flOpenDuel } from "@/components/simulator/sections/fightLeagueOpen"; // --- fight-open ---
import { isFlSlotValue, flRandomToken, type FlMatch } from "@/lib/physics/modes/fightLeague";
import { FL_BY_ID, FL_DIVISIONS, FL_PRESETS, FL_ROSTER, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { searchKeyShown, sectionKeyShown, type PanelShown } from "@/components/simulator/panelKeys";
import { FL2_SERIES_PAIRS } from "@/lib/physics/modes/fightLeagueRules2";
import { flFold, searchFighters } from "@/lib/physics/modes/fightLeagueSearch";
import { defaultSettings, settingsToSearchParams, uncappedEngaged, type SimulatorSettings } from "@/lib/settings";
import { flClipBridge, flClipGone, flOwnClipSec, type FlMadeClip } from "@/components/simulator/fightLeague/makeClip";
import { fightLengthKey, flClipSecFor, flUnendedSec } from "@/components/simulator/fightLeague/useFightLength";
import { showUncap, uncapLines, type UncapInfo } from "@/components/simulator/uncapRenderer";
import { clipStartSettings } from "@/lib/clipPacing";
import { startSettings } from "@/lib/studioLooks";

/*
 * --- fight-panel --- The Fight League panel: its fighters (the groups of the picker, the words for the weapons, the search in
 * the panel's own language, the swap), its formats and its matchups. The pictures are drawn by `drawFighterStill()` (tests/fightLeagueHouseFighters.test.ts).
 */

// The components are compiled with the classic JSX transform here (tsconfig keeps JSX for Next): React must be global.
(globalThis as { React?: unknown }).React = React;

const CATALOGS = { en, pl, es } as const;
type Locale = keyof typeof CATALOGS;
const words = (locale: Locale) => CATALOGS[locale].FightLeague as Record<string, string>;
const controls = (locale: Locale) => CATALOGS[locale].Controls as Record<string, string>;
const translate = (locale: Locale) => ((key: string, values?: Record<string, unknown>) => String(new IntlMessageFormat(controls(locale)[key] ?? key, locale, undefined, { ignoreTag: true }).format(values as Record<string, string>))) as unknown as Translate;
const fight = (patch: Partial<SimulatorSettings> = {}): SimulatorSettings => ({ ...defaultSettings("fightLeague"), ...patch });
const panel = (s: SimulatorSettings, { search = "", locale = "en" as Locale } = {}) => {
  const matches = (key: string) => !search || key.toLowerCase().includes(search.toLowerCase()) || (controls(locale)[key] ?? "").toLowerCase().includes(search.toLowerCase());
  const props = { t: translate(locale), search, matches, settings: s, update: () => {} };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale, messages: CATALOGS[locale], timeZone: "UTC" } as unknown as React.ComponentProps<typeof NextIntlClientProvider>, createElement(FightLeagueSection, props)));
};
/** What the picker's search field finds in `locale` (FighterPicker.tsx passes the same three functions). */
const found = (locale: Locale, query: string) => {
  const w = words(locale);
  return searchFighters(query, FL_ROSTER, { division: (d) => w[`division_${d}`], weapon: (r) => flWeaponWords(r).map((id) => w[`weapon_${id}`]).join(" "), about: (r) => w[`fighter_${r.id}`] }).map((r) => r.id);
};
const row = (id: string) => FL_BY_ID.get(id) as FlFighterRow;

describe("the seven groups of the picker", () => {
  it("put every division in exactly one group, Gerald's under All alone, and lose no fighter", () => {
    const grouped = FL_GROUP_IDS.flatMap((g) => [...FL_GROUPS[g]] as string[]);
    expect(FL_GROUP_IDS).toEqual(["comics", "games", "anime", "films", "saga", "horror", "cartoons"]);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped, ...FL_UNGROUPED].sort()).toEqual([...FL_DIVISIONS].sort());
    expect(FL_UNGROUPED).toEqual(["wildcard"]);
    expect(flGroupFighters("all").map((r) => r.id).sort()).toEqual(FL_ROSTER.map((r) => r.id).sort());
    expect(FL_GROUP_IDS.flatMap((g) => flGroupFighters(g)).length).toBe(FL_ROSTER.length - 1);
    for (const locale of ["en", "pl", "es"] as const) for (const g of FL_GROUP_IDS) expect(controls(locale)[FL_GROUP_LABELS[g]], `${locale} ${g}`).toBeTruthy();
  });

  it("open on the chosen fighter's group, and offer the random picks that lie in it", () => {
    expect([flGroupOfValue("thor"), flGroupOfValue("vader"), flGroupOfValue("godzilla"), flGroupOfValue("gerald"), flGroupOfValue("random:marvel")]).toEqual(["comics", "saga", "films", "all", "all"]);
    expect(flGroupRandoms("comics")).toEqual(["comics", "marvel", "dc"]);
    expect(flGroupRandoms("horror")).toEqual(["horror"]);
    for (const g of FL_GROUP_IDS) for (const id of flGroupRandoms(g)) expect(isFlSlotValue(flRandomToken(id)), `${g} ${id}`).toBe(true);
  });
});

describe("the words for what a fighter carries", () => {
  it("follow the drawing, and exist in the three languages", () => {
    const of = (id: string) => flWeaponWords(row(id)).join(" + ");
    expect(Object.fromEntries(["thor", "loki", "ironman", "vader", "chunli", "woody", "deadpool", "gandalf", "jason", "link", "maul", "batman", "sonic"].map((id) => [id, of(id)]))).toEqual({
      thor: "hammer", loki: "daggers", ironman: "energy", vader: "lightBlade", chunli: "kicks", woody: "lasso", deadpool: "katanas + pistol", gandalf: "staff + sword", jason: "blade", link: "sword", maul: "twinBlades", batman: "throwingBlades", sonic: "charge",
    });
    const used = new Set(FL_ROSTER.flatMap((r) => flWeaponWords(r)));
    expect([...used].filter((id) => !FL_WEAPON_WORDS.includes(id))).toEqual([]);
    for (const locale of ["en", "pl", "es"] as const) for (const id of FL_WEAPON_WORDS) expect(words(locale)[`weapon_${id}`], `${locale} ${id}`).toBeTruthy();
  });
});

describe("the search field", () => {
  it("folds accents and the Polish ł", () => {
    expect(flFold("Młot, ŁUK, Różdżka")).toBe("mlot luk rozdzka");
    expect(found("pl", "mlot")).toEqual(found("pl", "młot"));
    expect(found("pl", "młot")).toEqual(expect.arrayContaining(["thor", "kirby", "sauron"]));
    expect(found("pl", "łuk")).toContain("legolas");
    expect(found("es", "varita")).toContain("harrypotter");
    expect(found("es", "hacha de guerra")).toEqual([]);
  });

  it("finds a fighter by its weapon, its ability and what it does, in the panel's language", () => {
    expect(found("en", "thunder strike")[0]).toBe("thor");
    expect(found("en", "lightning")).toContain("thor");
    expect(found("pl", "piorunem")).toContain("thor");
    expect(found("en", "katana")).toEqual(expect.arrayContaining(["yasuo", "zoro", "deadpool"]));
    // a name comes before a weapon or a sentence that says it
    expect(found("en", "thor")[0]).toBe("thor");
    expect(found("en", "luke")[0]).toBe("luke");
  });
});

describe("the fighters of the panel", () => {
  it("are drawn cells with the name, the weapon and the ability, and a swap button between the two sides", () => {
    const html = panel(fight({ flMatch: "1v1", flFighterA: "thor", flFighterB: "loki" }));
    expect(html).toContain('data-testid="fl-fighter-A"');
    expect(html).toContain("Hammer, Thunder Strike");
    expect(html).toContain('aria-label="Loki Daggers, Illusion. Choose fighter B"');
    expect(html).toContain('data-testid="fl-swap"');
    expect((html.match(/data-fl-still="/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(panel(fight({ flMatch: "1v1" }), { locale: "pl" })).toContain("Młot, Thunder Strike");
    const six = panel(fight({ flMatch: "bracket" }));
    for (const slot of "ABCDEF") expect(six).toContain(`data-testid="fl-fighter-${slot}"`);
    expect(six).not.toContain('data-testid="fl-swap"');
  });

  it("trade places with their handicaps, a team with a team", () => {
    const duel = fight({ flMatch: "1v1", flFighterA: "thor", flFighterB: "loki", flSpeedA: 1.5, flCastB: 0.5 });
    const swapped = { ...duel, ...flSwapPatch(duel) };
    expect(swapped).toMatchObject({ flFighterA: "loki", flFighterB: "thor", flSpeedA: 1, flSpeedB: 1.5, flCastA: 0.5, flCastB: 1 });
    expect({ ...swapped, ...flSwapPatch(swapped) }).toEqual(duel);
    const teams = fight({ flMatch: "2v2", flFighterA: "thor", flFighterB: "hulk", flFighterC: "batman", flFighterD: "joker" });
    expect(flSwapPatch(teams)).toMatchObject({ flFighterA: "batman", flFighterB: "joker", flFighterC: "thor", flFighterD: "hulk" });
    expect(flSwapPatch(fight({ flMatch: "ffa4" }))).toEqual({});
  });
});

/** The page's random numbers, in a fixed order. */
const dice = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

describe("the four formats", () => {
  it("write the whole row under the heavy rules, and only the match under the classic ones", () => {
    const heavy = { flRules: "heavy" } as const;
    expect(flFormatPatch("duel", heavy)).toEqual({ flMatch: "1v1", flBestOf: 1, flHp: 140, ballRadius: 12 });
    // (the pairs of a best of three are balanced at exactly this health, in the square)
    expect(flFormatPatch("series", heavy)).toEqual({ flMatch: "1v1", flBestOf: 3, flHp: 70, ballRadius: 12, flArena: "square" });
    expect(flFormatPatch("team", heavy)).toEqual({ flMatch: "2v2", flBestOf: 1, flHp: 170, ballRadius: 10 });
    expect(flFormatPatch("ffa", heavy)).toEqual({ flMatch: "ffa4", flBestOf: 1, flHp: 170, ballRadius: 10 });
    for (const f of FL_FORMATS) {
      expect(flFormatOf(fight(flFormatPatch(f, heavy)))).toBe(f);
      expect(Object.keys(flFormatPatch(f, { flRules: "classic" })).sort()).toEqual(["flBestOf", "flMatch"]);
    }
    expect([flFormatOf(fight({ flMatch: "3v3" })), flFormatOf(fight({ flMatch: "1v1", flBestOf: 5 })), flFormatOf(fight({ flMatch: "bracket" }))]).toEqual([null, null, null]);
  });

  it("give a bracket and a boss rush their own health under the heavy rules, and a change of rules the values it plays with", () => {
    const heavy = fight({ flRules: "heavy", flHp: 140, ballRadius: 12 });
    expect(flMatchPatch("bracket", heavy)).toEqual({ flMatch: "bracket", flHp: 40, ballRadius: 12, flBracketSize: 4 });
    expect(flMatchPatch("boss", heavy)).toEqual({ flMatch: "boss", flFighterA: "gerald", flHp: 40, ballRadius: 12, flBossWaves: 4 });
    expect(flMatchPatch("1v1", { ...heavy, flHp: 200 })).toEqual({ flMatch: "1v1" });
    expect(flMatchPatch("3v3", fight())).toEqual({ flMatch: "3v3" });
    expect(flRulesPatch("heavy", fight())).toEqual({ flRules: "heavy", flHp: 140, ballRadius: 12 });
    const plain = defaultSettings("fightLeague");
    expect(flRulesPatch("classic", heavy)).toEqual({ flRules: "classic", flHp: plain.flHp, ballRadius: plain.ballRadius });
    // a preset of the gallery keeps its own size, and the health on the page while its match stays
    const bracket = FL_PRESETS.find((p) => p.id === "marvel-8")!;
    expect(flPresetRowPatch(bracket, heavy)).toMatchObject({ flMatch: "bracket", flHp: 40, flBracketSize: 8 });
    expect(flPresetRowPatch(FL_PRESETS[0], { ...heavy, flHp: 200 })).not.toHaveProperty("flHp");
  });
});

describe("the matchups", () => {
  it("are nine, each of one division, and keep the best of three on the page", () => {
    expect(FL_MATCHUPS).toHaveLength(9);
    for (const pair of FL_MATCHUPS) {
      expect(row(pair[0]).division, pair.join()).toBe(row(pair[1]).division);
      expect(Object.keys(FL2_SERIES_PAIRS), pair.join()).toContain(pair.join("|"));
    }
    const series = fight({ flRules: "heavy", ...flFormatPatch("series", { flRules: "heavy" }) });
    const met = { ...series, ...flMatchupPatch(["vader", "luke"], series) };
    expect(met).toMatchObject({ flFighterA: "vader", flFighterB: "luke", flBestOf: 3, flHp: 70 });
    expect(flHoldsMatchup(["vader", "luke"], met)).toBe(true);
    expect(flHoldsMatchup(["vader", "luke"], { ...met, ...flSwapPatch(met) })).toBe(true);
    const four = fight({ flRules: "heavy", ...flFormatPatch("ffa", { flRules: "heavy" }) });
    expect(flMatchupPatch(["hulk", "ironman"], four)).toMatchObject({ flMatch: "1v1", flBestOf: 1, flHp: 140, ballRadius: 12 });
  });

  it("show on small cards the name a fighter goes by", () => {
    expect(["luke", "vader", "obiwan", "captainamerica", "thor"].map((id) => flCardName(row(id)))).toEqual(["Luke", "Vader", "Obi-Wan", "Captain America", "Thor"]);
  });

  it("are replaced by the gallery with See all, and the block says which format is on", () => {
    const html = panel(fight({ flMatch: "1v1" }));
    expect((html.match(/data-testid="fl-matchup-/g) ?? []).length).toBe(9);
    expect(html).toContain('data-testid="fl-see-all"');
    expect(html).not.toContain('data-testid="fl-preset-card-');
    expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="fl-format-duel"/);
    expect((panel(fight(), { search: "flPresetGallery" }).match(/data-testid="fl-preset-card-/g) ?? []).length).toBe(FL_PRESETS.length);
  });
});

describe("Surprise me", () => {
  it("deals fighters of one division for the format on the page, never the ones on it", () => {
    for (const rules of ["classic", "heavy"] as const) {
      for (const format of FL_FORMATS) {
        const s = fight({ flRules: rules, ...flFormatPatch(format, { flRules: rules }), flFighterA: "thor", flFighterB: "loki" });
        const roll = dice(7);
        for (let i = 0; i < 60; i++) {
          const patch = flDeal(s, roll);
          const after = { ...s, ...patch };
          const ids = [after.flFighterA, after.flFighterB, after.flFighterC, after.flFighterD].slice(0, format === "team" || format === "ffa" ? 4 : 2);
          expect(flFormatOf(after), format).toBe(format);
          expect(new Set(ids).size, ids.join()).toBe(ids.length);
          expect(new Set(ids.map((id) => row(id).division)).size, ids.join()).toBe(1);
          expect(ids.join()).not.toBe("thor,loki");
          expect(after.flHp).toBe(s.flHp);
          if (rules === "heavy" && format === "series") expect(Object.keys(FL2_SERIES_PAIRS)).toContain(ids.join("|"));
          else if (rules === "heavy") expect(ids.filter((id) => id === "mario" || id === "captainamerica")).toEqual([]);
        }
      }
    }
  });

  // --- fight-open --- what was measured as one-sided (fightLeagueOpen.ts; the fights themselves: tests/fightLeagueBalanceHeavy.test.ts)
  it("deals an open contest under the heavy rules, in a duel and in teams, and still every fighter it may deal", () => {
    const divisions = FL_DIVISIONS.filter((d) => d !== "wildcard").map((d) => FL_ROSTER.filter((r) => r.division === d && !r.custom).map((r) => r.id));
    const may = divisions.flat().filter((id) => id !== "mario" && id !== "captainamerica").sort();
    // (a row whose id the roster no longer has would drop out of these counts)
    expect(divisions.flatMap((ids) => ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => !flOpenDuel(a, b)).map((b) => flOpenDuel(b, a))))).toEqual(new Array(120).fill(false));
    for (const format of ["duel", "team"] as const) {
      const s = fight({ flRules: "heavy", ...flFormatPatch(format, { flRules: "heavy" }), flFighterA: "gerald" });
      const roll = dice(11);
      const dealt = new Set<string>();
      for (let i = 0; i < 3000; i++) {
        const after = { ...s, ...flDeal(s, roll) };
        const ids = [after.flFighterA, after.flFighterB, after.flFighterC, after.flFighterD].slice(0, format === "duel" ? 2 : 4);
        if (format === "duel") expect(flOpenDuel(ids[0], ids[1]), ids.join()).toBe(true);
        else expect(flEvenTeams(ids), ids.join()).toEqual(ids);
        for (const id of ids) dealt.add(id);
      }
      expect([...dealt].sort(), format).toEqual(may);
    }
    // the strong are parted, and a strong one stands beside a weak one
    expect(flEvenTeams(["scorpion", "raiden", "akuma", "subzero"])).toEqual(["scorpion", "subzero", "raiden", "akuma"]);
    expect(flEvenTeams(["thor", "thanos", "hulk", "ironman"])).toEqual(["thor", "hulk", "thanos", "ironman"]);
    // the classic rules play other odds: they deal any two of a division
    const classic = fight({ flFighterA: "gerald" });
    const roll = dice(11);
    expect(Array.from({ length: 300 }, () => ({ ...classic, ...flDeal(classic, roll) })).some((a) => !flOpenDuel(a.flFighterA, a.flFighterB))).toBe(true);
  });

  it("keeps a match without a button as it is, with its health, and fills its slots from one division", () => {
    const slots: [FlMatch, number][] = [["ffa3", 3], ["3v3", 6], ["bracket", 6], ["boss", 6]];
    for (const [flMatch, count] of slots) {
      const s = fight({ flRules: "heavy", flMatch, flFighterA: "gerald", flHp: 44, flBracketSize: 8, flBossWaves: 7 });
      const roll = dice(3);
      for (let i = 0; i < 40; i++) {
        const after = { ...s, ...flDeal(s, roll) };
        expect(after, flMatch).toMatchObject({ flMatch, flHp: 44, flBracketSize: 8, flBossWaves: 7, ballRadius: s.ballRadius });
        const all = [after.flFighterA, after.flFighterB, after.flFighterC, after.flFighterD, after.flFighterE, after.flFighterF].slice(0, count);
        // the boss stays, against new challengers
        const ids = flMatch === "boss" ? all.slice(1) : all;
        if (flMatch === "boss") expect(all[0]).toBe("gerald");
        const divisions = [...new Set(ids.map((id) => row(id).division))];
        expect([new Set(ids).size, divisions.length], ids.join()).toEqual([ids.length, 1]);
        if (flMatch === "bracket" || flMatch === "boss") expect(after.flEntrants).toBe(flRandomToken(divisions[0]));
      }
    }
  });

  it("keeps the length of a series, as a matchup does", () => {
    const five = fight({ flRules: "heavy", flMatch: "1v1", flBestOf: 5, flHp: 66 });
    const roll = dice(5);
    for (let i = 0; i < 40; i++) {
      const after = { ...five, ...flDeal(five, roll) };
      expect(after).toMatchObject({ flMatch: "1v1", flBestOf: 5, flHp: 66 });
      expect(Object.keys(FL2_SERIES_PAIRS)).toContain(`${after.flFighterA}|${after.flFighterB}`);
    }
    expect({ ...five, ...flMatchupPatch(["vader", "luke"], five) }).toMatchObject({ flFighterA: "vader", flBestOf: 5, flHp: 66 });
    const teams = fight({ flRules: "classic", flMatch: "2v2", flBestOf: 3 });
    expect({ ...teams, ...flDeal(teams, roll) }).toMatchObject({ flMatch: "2v2", flBestOf: 3 });
  });
});

describe("the rows and More fight settings", () => {
  const TESTIDS = ["fl-rules-classic", "fl-rules-heavy", "fl-match-boss", "fl-preset", "fl-shows", "fl-fighter-list-A", "fl-handicaps", "fl-spectacle", "fl-custom-sounds", "fl-tier-block"];
  const LABELS = ["Random Stays In Division", "HP", "Time Cap", "Sudden Death", "Seek Turn", "HUD", "KO Slow Motion", "Impact Frames", "Damage Numbers", "Announcer", "Custom Sounds"];

  it("show the sound, the length and the arena as rows, and keep every other setting behind one closed press, Fight rules first", () => {
    const html = panel(fight());
    for (const id of ["fl-sound-set", "fl-length", "fl-arena"]) expect(html, id).toContain(`<select id="${id}"`);
    for (const set of ["struck", "signature", "kinds", "legacy"]) expect(html, set).toContain(`<option value="${set}"`);
    const [front, more] = html.split('<div id="fl-more-body" hidden=""');
    expect(front).toMatch(/aria-expanded="false" aria-controls="fl-more-body"/);
    for (const id of TESTIDS) expect([id, front.includes(`data-testid="${id}"`), more.includes(`data-testid="${id}"`)]).toEqual([id, false, true]);
    for (const label of LABELS) expect([label, front.includes(`>${label}<`), more.includes(label)]).toEqual([label, false, true]);
    expect(more.indexOf("fl-rules-heavy")).toBeLessThan(more.indexOf("fl-match-1v1"));
    // the search shows them with no press
    expect(panel(fight(), { search: "flRules" })).toMatch(/<div id="fl-more-body" class/);
  });

  it("leave out what the house look does not draw while it is on, from the panel, its search and the palette", () => {
    const plain = panel(fight({ themeId: "" }));
    const house = panel(fight({ themeId: "plate" }));
    for (const what of [...FL_HOUSE_HIDDEN_KEYS.map((k) => en.Controls[k as "flStage"]), 'data-testid="fl-stage-noir"', 'data-testid="fl-arena-style-neon"']) expect([what, plain.includes(what), house.includes(what)]).toEqual([what, true, false]);
    for (const id of TESTIDS) expect(house, id).toContain(`data-testid="${id}"`);
    const shown = (houseLook: boolean) => ({ mode: "fightLeague", houseLook }) as PanelShown;
    for (const key of FL_HOUSE_HIDDEN_KEYS) expect([key, searchKeyShown(key, shown(true), false), searchKeyShown(key, shown(false), false)]).toEqual([key, false, true]);
    expect([sectionKeyShown("ballColor", shown(true), false), sectionKeyShown("ballColor", shown(false), false)]).toEqual([false, true]);
  });

  it("leave out KO Slow Motion under the heavy rules and the announcer with the struck sounds, where neither does anything", () => {
    const has = (patch: Partial<SimulatorSettings>) => {
      const html = panel(fight(patch));
      return [html.includes(">KO Slow Motion<"), html.includes(">Announcer<")];
    };
    expect(has({ flRules: "classic", flSound: "signature" })).toEqual([true, true]);
    expect(has({ flRules: "heavy", flSound: "signature" })).toEqual([false, true]);
    expect(has({ flRules: "classic", flSound: "struck" })).toEqual([true, false]);
    const found = (key: string, flRules: "classic" | "heavy", flSound: "struck" | "signature") => searchKeyShown(key, { mode: "fightLeague", flRules, flSound } as PanelShown, false);
    expect([found("flSlowMo", "heavy", "signature"), found("flSlowMo", "classic", "struck"), found("flAnnouncer", "heavy", "struck"), found("flAnnouncer", "heavy", "signature")]).toEqual([false, true, false, true]);
  });

  it("have one solid button, the clip's", () => {
    const solid = panel(fight()).match(/<button[^>]*bg-accent[^>]*>/g) ?? [];
    expect(solid).toHaveLength(1);
    expect(solid[0]).toContain('data-testid="fl-make-clip"');
  });
});

describe("one Make me a clip", () => {
  const code = (file: string) => fs.readFileSync(path.join(process.cwd(), "src/components/simulator", file), "utf8");

  it("the page's own button is left out in Fight League, whose block has its own", () => {
    expect(code("Controls.tsx")).toMatch(/const makeRow = \(\) =>\s+props\.makeClip && s\.mode !== "fightLeague" && \(/);
    expect(code("Controls.tsx")).toContain("clipOff={props.isRecording || !!props.makeClip?.disabled}"); // (what blocks the one blocks the other)
  });

  it("?make=1 asks for the clip of the fight in the address, after the page has begun to listen", () => {
    const page = code("Simulator.tsx");
    const own = page.indexOf('else madeAtLoad.current = flClipBridge.request({ bucket: "own", story: "any" });');
    expect(own).toBeGreaterThan(page.indexOf("flClipBridge.onRequest((request) =>"));
    expect(page).toContain('if (settingsToSearchParams(settings).toString() === "mode=fightLeague") update(startSettings("fightLeague"));');
    expect(page).toMatch(/viralBot\.disabled \|\| \(settings\.mode === "fightLeague" && !dailyAtLoad\)/);
    // the start look is more than the bare mode, so it is put on once
    expect(settingsToSearchParams(startSettings("fightLeague")).toString()).toContain("flRu=heavy");
    expect(settingsToSearchParams(defaultSettings("fightLeague")).toString()).toBe("mode=fightLeague");
  });
});

describe("the fight's length and the made clip", () => {
  const start = (): SimulatorSettings => ({ ...defaultSettings("fightLeague"), ...clipStartSettings("fightLeague") });

  it("never print a speed over the start look, however long a fight is chosen", () => {
    for (const sec of FL_LENGTHS) {
      const s = { ...start(), flHp: Math.round((start().flHp * sec) / 10) };
      const info: UncapInfo = { speed: 219, bounce: 1, rescued: 0, show: false };
      showUncap(info, uncappedEngaged(s), true);
      expect([sec, info.show, uncapLines(info)]).toEqual([sec, false, 0]);
    }
    // (the longest one is past the slider: outside the house look, and in every other mode, both lines are as they were)
    expect(uncappedEngaged({ ...start(), flHp: 473 })).toBe(true);
    const info: UncapInfo = { speed: 219, bounce: 1, rescued: 0, show: false };
    showUncap(info, true, false);
    expect([info.show, info.noSpeed, uncapLines(info)]).toEqual([true, false, 1]);
    info.rescued = 2;
    expect(uncapLines(info)).toBe(2);
    showUncap(info, true, true);
    expect([info.show, uncapLines(info)]).toEqual([true, 1]);
  });

  it("belong to one fight: its picture, its sound and the clip length are no part of it", () => {
    const s = start();
    const key = fightLengthKey(s);
    for (const patch of [{ flHp: 141 }, { flFighterB: "hulk" }, { flBestOf: 3 }, { flRules: "classic" }, { ballRadius: 13 }] as Partial<SimulatorSettings>[]) expect(fightLengthKey({ ...s, ...patch }), JSON.stringify(patch)).not.toBe(key);
    expect(fightLengthKey({ ...s, recordingDuration: 9, flDmgNumbers: false, flHud: false, flTags: "on", flShake: 2, flSound: "kinds", flAnnouncer: false })).toBe(key);
  });

  it("say a number for a show whose runs all outlast the measurement: its estimate, and no less than the time it was followed for", () => {
    const show = (patch: Partial<SimulatorSettings>) => flUnendedSec({ ...start(), flMatch: "bracket", flBracketSize: 32, flHp: 300, ...patch });
    expect(show({ flRules: "heavy" })!).toBeGreaterThan(900);
    expect(show({ flRules: "classic" })!).toBeGreaterThanOrEqual(900);
    expect(show({ flBracketSize: 4, flHp: 40 })).toBe(900);
    expect(flUnendedSec(start())).toBeNull();
  });

  it("go with the run: another seed or another fight takes the clip and its length away", () => {
    const clip: FlMadeClip = { seed: 7, key: "a", recordingSec: 15, ownSec: 60 };
    expect([flClipGone(clip, 7, "a"), flClipGone(clip, null, "a"), flClipGone(clip, 8, "a"), flClipGone(clip, 7, "b")]).toEqual([false, true, true, true]);
    // the length the page had, unless somebody has chosen another one since
    expect([flOwnClipSec(clip, 15), flOwnClipSec(clip, 20), flOwnClipSec(null, 15)]).toEqual([60, 20, 15]);
    // a clip stays on the page while the next one is searched for, and when none is found
    flClipBridge.setStatus({ state: "found", clip });
    flClipBridge.setStatus({ state: "searching", key: "a" });
    expect(flClipBridge.getStatus()).toMatchObject({ state: "searching", clip, key: "a", recordingSec: null });
    flClipBridge.setStatus({ state: "missed", key: "a" });
    expect(flClipBridge.getStatus().clip).toBe(clip);
    flClipBridge.reset();
    expect(flClipBridge.getStatus().clip).toBeNull();
  });

  it("leave the page's clip length alone unless the usual fight would be cut off", () => {
    const s = start();
    expect([flClipSecFor(s, 45, 60), flClipSecFor(s, 58, 60)]).toEqual([60, 60]);
    expect(flClipSecFor(s, 45, 15)).toBeGreaterThanOrEqual(60);
    expect(flClipSecFor(s, 60, 60)).toBeGreaterThanOrEqual(80);
  });
});
