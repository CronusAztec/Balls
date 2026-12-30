/*
 * --- heavy-rules --- The colours of a fight in the house look (the theme "plate"): the one place a fighter's colour comes from.
 * The bodies, the weapons, the shots, the cracks, the bars, the hook's squares and the cut of the finish all read
 * `fr.inks[slot]`, which the renderer fills through `fillHouseInks()` when a match begins; nobody asks the row again.
 *
 * Owner: lane `fighters`. A fighter wears the roster's own body colour as a flat pigment. Two that stand too near each other are
 * moved apart with the fewest moves, each by its own colours first (a stronger body, the accent, a stronger accent); a pigment of
 * the clip's set comes in only when no set of their own works.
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
import { CLIP } from "@/lib/clipLook";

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

// --- the OKLab colour space: equal steps in it look equally far apart

type Lab = readonly [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);

/** "#rrggbb" or "#rgb" (with or without the "#") as a number; anything else is the look's quiet grey, so a broken colour still draws. */
function rgbOf(hex: string): number {
  const h = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(typeof hex === "string" ? hex.trim() : "")?.[1] ?? CLIP.dim.slice(1);
  return parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
}

function labOf(hex: string): Lab {
  const n = rgbOf(hex);
  const r = toLinear(((n >> 16) & 255) / 255);
  const g = toLinear(((n >> 8) & 255) / 255);
  const b = toLinear((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function hexOf(L: number, a: number, b: number): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const byte = (v: number) =>
    Math.round(255 * Math.max(0, Math.min(1, toGamma(v))))
      .toString(16)
      .padStart(2, "0");
  return `#${byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)}${byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)}${byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)}`;
}

const labGap = (p: Lab, q: Lab) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const held = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** How far apart two colours look (OKLab; bone and the ground are about 0.8). */
export function colourGap(a: string, b: string): number {
  return labGap(labOf(a), labOf(b));
}

/** `a` mixed `k` of the way (0 to 1) towards `b`, evenly to the eye. A painter calls it when a colour changes, never a frame. */
export function mixColour(a: string, b: string, k: number): string {
  const p = labOf(a);
  const q = labOf(b);
  return hexOf(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
}

// --- a fighter's own colours

/** Under this chroma a roster colour is a grey: it keeps no hue of its own. */
const GREY = 0.035;
/** Two fighters' mains stand at least this far apart: a duel's, and three fighters' and more (four colours have less room). */
export const FL_INK_GAP = { duel: 0.15, more: 0.12 } as const;
/** A mark stands at least this far from the body under it. */
const SECOND_GAP = 0.13;

/** A roster colour as a flat pigment of the look: its hue kept, the lightness held from 0.62 to 0.84 (a grey: 0.60 to 0.78, under bone), the chroma to 0.17. */
export function pigment(hex: string): string {
  const [L, a, b] = labOf(hex);
  const c = Math.hypot(a, b);
  if (c < GREY) return hexOf(held(L, 0.6, 0.78), a, b);
  const k = held(c, 0.085, 0.17) / c;
  return hexOf(held(L, 0.62, 0.84), a * k, b * k);
}

/** The same hue, stronger (a grey: a light one): a fighter's first way out when it stands too near another. */
function strongPigment(hex: string): string {
  const [, a, b] = labOf(hex);
  const c = Math.hypot(a, b);
  return c < 0.02 ? hexOf(0.86, 0, 0.01) : hexOf(0.73, (0.15 * a) / c, (0.15 * b) / c);
}

/** The clip's pigments, in the set's order but without bone (bone is what every weapon's lit side is): the sides of a team match, and the last way out. */
const SET: readonly string[] = [CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.violet, CLIP.rose, CLIP.teal];
/** What a move costs: the body's own colour, a stronger one, the accent, a stronger accent; a pigment of the set costs more than any two of them. */
const COST = [0, 2, 3, 4] as const;
const SET_COST = 9;

/**
 * The main colour of every fighter of a match (`teams`: the side of each row, null without sides).
 *
 * Without sides: of each fighter's own four colours the set that moves the fewest fighters the least, all `FL_INK_GAP` apart; of
 * equal sets the one whose colours stand farthest apart. The rows are searched in an order of their own (by their colours), so
 * the answer never depends on who stands in which slot.
 */
export function matchColours(rows: readonly FlHouseRow[], teams: readonly number[] | null = null): string[] {
  if (teams) return rows.map((_, i) => SET[(((teams[i] ?? 0) % SET.length) + SET.length) % SET.length]);
  const n = rows.length;
  let need: number = n > 2 ? FL_INK_GAP.more : FL_INK_GAP.duel;
  const key = (r: FlHouseRow) => `${r.body} ${r.accent}`.toLowerCase();
  const order = rows.map((_, i) => i).sort((a, b) => (key(rows[a]) < key(rows[b]) ? -1 : key(rows[a]) > key(rows[b]) ? 1 : a - b));
  const choices = order.map((i) => {
    const r = rows[i];
    const own = [pigment(r.body), strongPigment(r.body), pigment(r.accent), strongPigment(r.accent)].map((hex, k) => ({ hex, lab: labOf(hex), cost: COST[k] as number }));
    return [...own, ...SET.map((hex) => ({ hex, lab: labOf(hex), cost: SET_COST }))];
  });
  const pick = new Array<number>(n).fill(0);
  let best: number[] | null = null;
  let bestCost = Infinity;
  let bestGap = 0;
  const search = (d: number, cost: number, gap: number) => {
    if (cost > bestCost) return;
    if (d === n) {
      if (cost < bestCost || gap > bestGap + 1e-6) {
        best = pick.slice();
        bestCost = cost;
        bestGap = gap;
      }
      return;
    }
    next: for (let k = 0; k < choices[d].length; k++) {
      const c = choices[d][k];
      let sum = gap;
      for (let q = 0; q < d; q++) {
        const g = labGap(choices[q][pick[q]].lab, c.lab);
        if (g < need) continue next;
        sum += g;
      }
      pick[d] = k;
      search(d + 1, cost + c.cost, sum);
    }
  };
  // (six of a kind may have no set that far apart: the widest gap that has one, then)
  while (n > 0 && !best) {
    search(0, 0, 0);
    need *= 0.8;
  }
  const out = new Array<string>(n);
  order.forEach((i, d) => (out[i] = choices[d][best![d]].hex));
  return out;
}

/** The second colour of a fighter whose main colour is `main`: its accent, else its body's, else a darker `main` – the first that stands off it. */
export function secondColour(row: FlHouseRow, main: string): string {
  for (const hex of [pigment(row.accent), pigment(row.body)]) if (colourGap(hex, main) >= SECOND_GAP) return hex;
  const [L, a, b] = labOf(main);
  return hexOf(held(L - 0.24, 0.2, 0.95), a, b);
}

/** In a team match the body is its side's colour, so the fighter's own colour is its mark and its grips (bone, where that is the side's own). */
function teamSecond(row: FlHouseRow, main: string): string {
  const own = pigment(row.body);
  return colourGap(own, main) >= SECOND_GAP ? own : CLIP.bone;
}

/** Whether a match is fought by sides of more than one fighter (a team match): the sides' colours then, not the fighters'. */
export function houseTeams(view: Pick<FightLeagueView, "match">): boolean {
  return view.match === "2v2" || view.match === "3v3";
}

/** Writes the colours of the match in play into `out`, by slot (slots with no fighter keep what they hold). */
export function fillHouseInks(view: Pick<FightLeagueView, "fighters" | "match">, out: readonly FlHouseInk[]): void {
  const teams = houseTeams(view);
  const mains = matchColours(
    view.fighters.map((f) => f.row),
    teams ? view.fighters.map((f) => f.team) : null,
  );
  view.fighters.forEach((f, i) => {
    const ink = out[f.slot];
    if (!ink) return;
    ink.main = mains[i];
    ink.second = teams ? teamSecond(f.row, mains[i]) : secondColour(f.row, mains[i]);
  });
}
