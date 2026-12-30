/*
 * --- heavy-rules --- The colours of a fight in the house look (the theme "plate"): the one place a fighter's colour comes from.
 * The bodies, the weapons, the shots, the cracks, the bars, the hook's squares and the cut of the finish all read
 * `fr.inks[slot]`, which the renderer fills through `fillHouseInks()` when a match begins; nobody asks the row again.
 *
 * Owner: lane `fighters`. For now every function answers what the look drew before (`flNameColor()`), so no picture moves.
 *
 * The contract (the names, the arguments and the results stay; what they compute is the lane's):
 * - `pigment(hex)`: a roster colour as a flat pigment on the look's ground (its hue kept, the lightness and chroma held);
 * - `matchColours(rows, teams)`: one main colour a fighter, in the rows' order. `teams` null: every fighter its own, two that are
 *   too near moved apart, the same answer whatever the order of the rows. `teams` a side a row: the side's colour;
 * - `secondColour(row, main)`: the colour of a fighter's mark, crest and grips, readable beside `main`;
 * - `fillHouseInks(view, out)`: both for a match, by slot, written into `out` in place.
 *
 * Pure: no clock, no random number, no canvas. Colours are "#rrggbb". It may work hard: it runs once a match, never a frame.
 */
import type { FightLeagueView } from "@/lib/physics/modes/fightLeague";
import { flNameColor } from "@/lib/physics/modes/fightLeagueFx";

/** A fighter's two colours in a match. */
export interface FlHouseInk {
  /** The body, the bar, the far side of the weapon, the name's square. */
  main: string;
  /** The mark, the crest, the grips. */
  second: string;
}

/** What a colour is chosen from: a roster row's, or a fighter's somebody made. */
export interface FlHouseRow {
  body: string;
  accent: string;
}

/** A roster colour as a pigment of the look. (For now: as it is.) */
export function pigment(hex: string): string {
  return hex;
}

/** The main colour of every fighter of a match (`teams`: the side of each row, null without sides). (For now: each its name's colour, sides or not.) */
export function matchColours(rows: readonly FlHouseRow[], teams: readonly number[] | null = null): string[] {
  void teams;
  return rows.map((row) => flNameColor(row.body, row.accent));
}

/** The second colour of a fighter whose main colour is `main`. (For now: the row's accent.) */
export function secondColour(row: FlHouseRow, main: string): string {
  void main;
  return row.accent;
}

/** Whether a match is fought by sides of more than one fighter (a team match): the sides' colours then, not the fighters'. */
export function houseTeams(view: Pick<FightLeagueView, "match">): boolean {
  return view.match === "2v2" || view.match === "3v3";
}

/** Writes the colours of the match in play into `out`, by slot (slots with no fighter keep what they hold). */
export function fillHouseInks(view: Pick<FightLeagueView, "fighters" | "match">, out: readonly FlHouseInk[]): void {
  const mains = matchColours(
    view.fighters.map((f) => f.row),
    houseTeams(view) ? view.fighters.map((f) => f.team) : null,
  );
  view.fighters.forEach((f, i) => {
    const ink = out[f.slot];
    if (!ink) return;
    ink.main = mains[i];
    ink.second = secondColour(f.row, mains[i]);
  });
}
