import type { SimulatorSettings } from "@/lib/settings";
import type { FlMatch } from "@/lib/physics/modes/fightLeague";
import { FL_BY_ID, FL_CONFERENCES, FL_DIVISIONS, FL_ROSTER, fightersOf, weaponOf, type FlConference, type FlDivision, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { houseHeldOf, houseSwungOf } from "../fightLeague/houseWeapons";

/*
 * --- fight-panel --- What the Fight League panel shows, without React (the section, the picker and the tests share it): the
 * seven groups of the fighter picker, and the word for what a fighter carries. A word follows the drawing (houseWeapons.ts),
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
