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
import { FL_GROUPS, FL_GROUP_IDS, FL_GROUP_LABELS, FL_UNGROUPED, FL_WEAPON_WORDS, flGroupFighters, flGroupOfValue, flGroupRandoms, flSwapPatch, flWeaponWords } from "@/components/simulator/sections/fightLeaguePanel";
import { isFlSlotValue, flRandomToken } from "@/lib/physics/modes/fightLeague";
import { FL_BY_ID, FL_DIVISIONS, FL_ROSTER, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { flFold, searchFighters } from "@/lib/physics/modes/fightLeagueSearch";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";

/*
 * --- fight-panel --- The Fight League panel: its fighters (the groups of the picker, the words for the weapons, the search in
 * the panel's own language, the swap). The pictures are drawn by `drawFighterStill()` (tests/houseBodies.test.ts).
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
    expect((html.match(/<canvas/g) ?? []).length).toBeGreaterThanOrEqual(2);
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
