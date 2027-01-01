import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import type { FlMatch, FlRules, FlSoundOption } from "@/lib/physics/modes/fightLeague";
import { flRandomToken } from "@/lib/physics/modes/fightLeague";
import { FL_BY_ID, FL_CONFERENCES, FL_DIVISIONS, FL_ROSTER, fightersOf, weaponOf, type FlConference, type FlDivision, type FlFighterRow, type FlPreset } from "@/lib/physics/modes/fightLeagueRoster";
import { FL2_SERIES_HP, FL2_SERIES_PAIRS } from "@/lib/physics/modes/fightLeagueRules2";
import { flBestOfGames } from "@/lib/physics/modes/fightLeagueShow";
import { houseHeldOf, houseSwungOf } from "../fightLeague/houseWeapons";
import { flEvenTeams, flOpenDuel } from "./fightLeagueOpen";
import { flPanelSlots, flPresetPatch } from "./fightLeaguePresetMatch";

/*
 * --- fight-panel --- What the Fight League panel shows, without React (the section, the picker and the tests share it): the
 * seven groups of the fighter picker, the word for what a fighter carries, the four formats, the nine matchups, and the patches
 * their buttons write. A word follows the drawing (houseWeapons.ts),
 * not the kind of the rules: a fighter whose hand throws light has an energy shot, not a "gun". The words themselves are the
 * messages `FightLeague.weapon_<id>`; the pictures come from `drawFighterStill()`.
 */

/** The picker's groups, in its order. Every division but Wildcard is in exactly one (Wildcard's are under All). */
export const FL_GROUPS = {
  comics: ["marvel", "dc"],
  games: ["nintendo", "league", "fighting", "legends", "pokemon", "sandbox"],
  anime: ["shonen", "modernAnime"],
  films: ["action", "monsters", "tv"],
  saga: ["starWars", "fantasy"],
  horror: ["horror"],
  cartoons: ["animated", "cartoons"],
} as const satisfies Record<string, readonly FlDivision[]>;
export type FlGroup = keyof typeof FL_GROUPS;
export const FL_GROUP_IDS = Object.keys(FL_GROUPS) as FlGroup[];
/** The Controls message of a group's name. */
export const FL_GROUP_LABELS: Readonly<Record<FlGroup, string>> = { comics: "flGroupComics", games: "flGroupGames", anime: "flGroupAnime", films: "flGroupFilms", saga: "flGroupSaga", horror: "flGroupHorror", cartoons: "flGroupCartoons" };

/** The group of a division (null: Wildcard). */
export function flGroupOf(division: FlDivision): FlGroup | null {
  return FL_GROUP_IDS.find((g) => (FL_GROUPS[g] as readonly FlDivision[]).includes(division)) ?? null;
}

/** The fighters of a group, or all of them: a fighter the player made comes first there, being in no group. */
export function flGroupFighters(group: FlGroup | "all"): FlFighterRow[] {
  if (group !== "all") return (FL_GROUPS[group] as readonly FlDivision[]).flatMap((d) => [...fightersOf(d)]);
  return [...FL_ROSTER.filter((r) => r.custom), ...FL_ROSTER.filter((r) => !r.custom)];
}

/** The random picks that lie wholly in a group: its genre's, where the genre is the group, then its divisions'. */
export function flGroupRandoms(group: FlGroup): (FlConference | FlDivision)[] {
  const own = FL_GROUPS[group] as readonly FlDivision[];
  const genre = (Object.keys(FL_CONFERENCES) as FlConference[]).filter((c) => FL_CONFERENCES[c].length === own.length && FL_CONFERENCES[c].every((d) => own.includes(d)));
  return [...genre, ...own];
}

/** Every weapon word (`FightLeague.weapon_<id>`). */
export const FL_WEAPON_WORDS = [
  "hammer", "mallet", "pan", "sword", "blade", "twinBlades", "greatsword", "katana", "katanas", "lightBlade", "trident", "rapier", "chainsaw",
  "chain", "chainBlades", "whip", "lasso", "tail", "fists", "kicks", "claws", "charge",
  "daggers", "cards", "shuriken", "throwingBlades", "bombs", "dynamite", "flask",
  "bow", "pistol", "rifle", "minigun", "shotgun", "cannon", "portal", "energy", "fireballs", "lightning", "beam", "web",
  "staff", "bubbles", "balloon", "fire", "book", "wand", "ice", "shield",
] as const;
export type FlWeaponWord = (typeof FL_WEAPON_WORDS)[number];

const SWUNG_WORDS: Readonly<Record<NonNullable<ReturnType<typeof houseSwungOf>>, FlWeaponWord>> = {
  hammer: "hammer", mallet: "mallet", pan: "pan", blade: "sword", greatsword: "greatsword", katana: "katana", saber: "lightBlade", trident: "trident", rapier: "rapier", chainsaw: "chainsaw",
  chain: "chain", hookchain: "chainBlades", whip: "whip", tail: "tail", fist: "fists", boot: "kicks", claws: "claws", nose: "charge",
};
const HELD_WORDS: Readonly<Record<string, FlWeaponWord>> = {
  bow: "bow", nocked: "bow", pistol: "pistol", rifle: "rifle", minigun: "minigun", shotgun: "shotgun", cannon: "cannon", portal: "portal", palm: "energy", ember: "fireballs", bolt: "lightning",
  coil: "lightning", lens: "beam", spool: "web", staff: "staff", hoop: "bubbles", balloon: "balloon", maw: "fire", book: "book", wand: "wand", ice: "ice", shield: "shield",
};
const THROWN_WORDS: Readonly<Record<string, FlWeaponWord>> = { dagger: "daggers", card: "cards", shuriken: "shuriken", batarang: "throwingBlades", grenade: "bombs", dynamite: "dynamite", flask: "flask" };

/** The words for what `row` carries, its first weapon first (the one its picture shows). */
export function flWeaponWords(row: Pick<FlFighterRow, "weapons" | "division">): FlWeaponWord[] {
  const words = row.weapons.map((spec): FlWeaponWord => {
    const w = weaponOf(spec);
    if (w.kind === "cards" || w.kind === "bomb") return THROWN_WORDS[w.shape] ?? (w.kind === "bomb" ? "bombs" : "daggers");
    if (w.kind === "whip" && w.shape === "lasso") return "lasso";
    const swung = houseSwungOf(w);
    if (swung === "blade") return w.style === "double" ? "twinBlades" : row.division === "horror" ? "blade" : "sword";
    if (swung === "katana" && w.style === "double") return "katanas";
    if (swung) return SWUNG_WORDS[swung];
    return HELD_WORDS[houseHeldOf(w) ?? ""] ?? "energy";
  });
  return [...new Set(words)];
}

/** The picker's group for a slot's value: the fighter's own; every other value opens on All. */
export function flGroupOfValue(value: string): FlGroup | "all" {
  const row = FL_BY_ID.get(value);
  return (row && flGroupOf(row.division)) || "all";
}

// (a division added later belongs in a group, or among the fighters under All: tests/fightLeaguePanel.test.ts holds the two lists together)
export const FL_UNGROUPED: readonly FlDivision[] = FL_DIVISIONS.filter((d) => flGroupOf(d) === null);

/** The two sides a swap trades, by slot (null: a match without two sides). */
export function flSides(match: FlMatch): readonly [number[], number[]] | null {
  if (match === "1v1") return [[0], [1]];
  if (match === "2v2") return [[0, 1], [2, 3]];
  if (match === "3v3") return [[0, 1, 2], [3, 4, 5]];
  return null;
}

/** The two sides trade places: each fighter keeps its handicaps. */
export function flSwapPatch(s: SimulatorSettings): Partial<SimulatorSettings> {
  const sides = flSides(s.flMatch);
  const patch: Record<string, string | number> = {};
  sides?.[0].forEach((a, i) => {
    const [x, y] = ["ABCDEF"[a], "ABCDEF"[sides[1][i]]];
    for (const field of ["flFighter", "flSpeed", "flDamage", "flAttack", "flCast"]) {
      patch[field + x] = s[(field + y) as "flFighterA" | "flSpeedA"];
      patch[field + y] = s[(field + x) as "flFighterA" | "flSpeedA"];
    }
  });
  return patch as Partial<SimulatorSettings>;
}

/* ------------------------------------------------------------------ the formats */

/** The four format buttons (their words: `Controls.flPresetFormat_<id>`). The other matches stay under More fight settings. */
export const FL_FORMATS = ["duel", "series", "team", "ffa"] as const;
export type FlFormat = (typeof FL_FORMATS)[number];
const FORMAT_MATCH: Readonly<Record<FlFormat, { flMatch: FlMatch; flBestOf: number }>> = { duel: { flMatch: "1v1", flBestOf: 1 }, series: { flMatch: "1v1", flBestOf: 3 }, team: { flMatch: "2v2", flBestOf: 1 }, ffa: { flMatch: "ffa4", flBestOf: 1 } };

/** The format the settings hold (null: one that has no button). */
export function flFormatOf(s: Pick<SimulatorSettings, "flMatch" | "flBestOf">): FlFormat | null {
  if (s.flMatch === "2v2") return "team";
  if (s.flMatch === "ffa4") return "ffa";
  if (s.flMatch !== "1v1") return null;
  const games = flBestOfGames(s.flBestOf);
  return games === 1 ? "duel" : games === 3 ? "series" : null;
}

/**
 * What a match needs under a set of rules, so that a clip of it lasts 11 to 30 s: health, ball size, and for a bracket or a boss
 * rush how many fight (measured for the heavy rules, 80 shows a row). A best of three is even at exactly this health and in the
 * square: its pairs are balanced there (`FL2_SERIES_PAIRS`). The classic rules ask for nothing: the health and the ball size on the page stay.
 */
export function flMatchValues(match: FlMatch, bestOf: number, rules: FlRules): Partial<SimulatorSettings> {
  if (rules !== "heavy") return {};
  if (match === "bracket") return { flHp: 40, ballRadius: 12, flBracketSize: 4 };
  if (match === "boss") return { flHp: 40, ballRadius: 12, flBossWaves: 4 };
  if (match !== "1v1") return { flHp: 170, ballRadius: 10 };
  return flBestOfGames(bestOf) > 1 ? { flHp: FL2_SERIES_HP, ballRadius: 12, flArena: "square" } : { flHp: 140, ballRadius: 12 };
}

/** What a change of rules writes: the heavy rules' values for the match on the page, or the mode's own health and ball size. */
export function flRulesPatch(rules: FlRules, s: SimulatorSettings): Partial<SimulatorSettings> {
  const plain = defaultSettings("fightLeague");
  return { flRules: rules, ...(rules === "heavy" ? flMatchValues(s.flMatch, s.flBestOf, rules) : { flHp: plain.flHp, ballRadius: plain.ballRadius }) };
}

/** What a format button writes: the whole row, match, matches to win, health and ball size. */
export function flFormatPatch(format: FlFormat, s: Pick<SimulatorSettings, "flRules">): Partial<SimulatorSettings> {
  const row = FORMAT_MATCH[format];
  return { ...row, ...flMatchValues(row.flMatch, row.flBestOf, s.flRules) };
}

/** What a match of More fight settings writes. (--- fl-overhaul --- Stage 5: Gerald is the boss unless one is chosen) */
export function flMatchPatch(match: FlMatch, s: SimulatorSettings): Partial<SimulatorSettings> {
  const boss = match === "boss" && (s.flFighterA === "thor" || !FL_BY_ID.has(s.flFighterA));
  return { flMatch: match, ...(boss ? { flFighterA: "gerald" } : {}), ...(match === s.flMatch ? {} : flMatchValues(match, s.flBestOf, s.flRules)) };
}

/** What a preset of the gallery writes: its own patch, and the health of its match where the match changes. */
export function flPresetRowPatch(p: FlPreset, s: SimulatorSettings): Partial<SimulatorSettings> {
  const same = p.match === s.flMatch && flBestOfGames(p.bestOf ?? 1) === flBestOfGames(s.flBestOf);
  return { ...(same ? {} : flMatchValues(p.match, p.bestOf ?? 1, s.flRules)), ...flPresetPatch(p, s) };
}

/* ------------------------------------------------------------------ the matchups, and a deal */

/** The nine matchups on show, two fighters of one division each. */
export const FL_MATCHUPS: readonly (readonly [string, string])[] = [
  ["thor", "loki"], ["vader", "luke"], ["batman", "joker"],
  ["godzilla", "kingkong"], ["naruto", "sasuke"], ["cloud", "sephiroth"],
  ["superman", "batman"], ["hulk", "ironman"], ["spiderman", "venom"],
];

/** Two fighters meet: a duel, or the series of two the page holds. */
export function flMatchupPatch([a, b]: readonly [string, string], s: SimulatorSettings): Partial<SimulatorSettings> {
  const bestOf = s.flMatch === "1v1" ? s.flBestOf : 1;
  return flPresetRowPatch({ id: "", label: "", fighters: [a, b], match: "1v1", format: "duel", bestOf }, s);
}

/** Whether the settings hold these two against each other, in either order. */
export function flHoldsMatchup([a, b]: readonly [string, string], s: SimulatorSettings): boolean {
  return s.flMatch === "1v1" && ((s.flFighterA === a && s.flFighterB === b) || (s.flFighterA === b && s.flFighterB === a));
}

/** Fighters a deal leaves out under the heavy rules: half of their duels run past 23 s. */
const SLOW: ReadonlySet<string> = new Set(["captainamerica", "mario"]);

/**
 * "Surprise me": fighters of one division for the match on the page, whichever it is (`random`: the page's own numbers; the patch
 * holds concrete ids, so the run itself stays the seed's). A series of two under the heavy rules deals one of its balanced
 * pairs, and a duel or two teams of two an open contest (--- fight-open --- fightLeagueOpen.ts). A boss stays, against new
 * challengers; those a bracket or a boss rush draws past the slots are of the same division. Never the division of the fighter
 * in slot A.
 */
export function flDeal(s: SimulatorSettings, random: () => number): Partial<SimulatorSettings> {
  const pick = <T,>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const heavy = s.flRules === "heavy";
  if (s.flMatch === "1v1" && flBestOfGames(s.flBestOf) > 1 && heavy) {
    const pairs = Object.keys(FL2_SERIES_PAIRS).map((k) => k.split("|") as [string, string]).filter((p) => !flHoldsMatchup(p, s));
    return { ...flMatchupPatch(pick(pairs), s), ...(flFormatOf(s) === "series" ? flFormatPatch("series", s) : {}) };
  }
  const boss = s.flMatch === "boss" ? [s.flFighterA] : [];
  const count = flPanelSlots(s.flMatch) - boss.length;
  const pools = FL_DIVISIONS.map((division) => ({ division, ids: fightersOf(division).filter((r) => !r.custom && !(heavy && SLOW.has(r.id))).map((r) => r.id) })).filter(({ ids }) => ids.length > count && !ids.includes(s.flFighterA));
  const { division, ids } = pick(pools);
  const pool = [...ids];
  const order = Array.from(ids, () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
  let dealt = order.slice(0, count);
  // --- fight-open --- (the first one meets the next of its division it has an open contest with; the four part into even teams)
  if (heavy && s.flMatch === "1v1") dealt = [order[0], order.slice(1).find((foe) => flOpenDuel(order[0], foe)) ?? order[1]];
  if (heavy && s.flMatch === "2v2") dealt = flEvenTeams(dealt);
  return flPresetPatch({ id: "", label: "", fighters: [...boss, ...dealt], match: s.flMatch, format: "duel", bestOf: s.flBestOf, entrants: flRandomToken(division) }, s);
}

/** The short name a small card has room for: the part of the full name that the clip's uppercase short name stands for ("LUKE" of Luke Skywalker). */
export function flCardName(row: Pick<FlFighterRow, "name" | "short">): string {
  const at = row.short ? ` ${row.name} `.toUpperCase().indexOf(` ${row.short.toUpperCase()} `) : -1;
  return at < 0 || !row.short ? row.name : row.name.slice(at, at + row.short.length);
}

/* ------------------------------------------------------------------ the length, and what the house look leaves out */

/** The lengths the Fight length row offers beside the measured one (s). */
export const FL_LENGTHS = [10, 15, 20, 30, 45, 60] as const;

/** The settings the house look does not draw (lib/clipLook.ts): hidden while it is on, kept in the link. */
export const FL_HOUSE_HIDDEN_KEYS: readonly string[] = ["flStage", "flArenaStyle", "flShake", "flPlates", "flOdds"];

/** Whether a setting does nothing as the page stands: the house look does not draw it, the heavy rules have no slow finale and no card between two matches, the struck sounds no announcer. */
export function flKeyIdle(key: string, { house, rules, sound }: { house: boolean; rules?: FlRules; sound?: FlSoundOption }): boolean {
  if (key === "flSlowMo" || key === "flCardSec") return rules === "heavy";
  if (key === "flAnnouncer") return sound === "struck";
  return house && FL_HOUSE_HIDDEN_KEYS.includes(key);
}
