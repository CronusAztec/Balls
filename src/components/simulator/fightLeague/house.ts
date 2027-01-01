/*
 * --- plate-redesign --- --- heavy-rules --- Fight League's chrome in the house look (lib/clipLook.ts): where the arena, its frame,
 * the health bars, the ability's word and the fan-made line lie in a frame of either kind, the bars themselves, and the words for
 * the head block. There is nothing else round the fight: no table under the arena, no meters, no clock, no cards. The health is in
 * the bodies and on the arena's top wall; the question, the score and the verdict are the head block's
 * (lib/recording/headBlock.ts), each name beside its fighter's colour.
 *
 * Nobody is renamed: a fighter's name is drawn as the roster writes it, or by its short form where the names need the room.
 *
 * Draw only: everything is read from the mode's view and its simulation clock, and nothing is kept from frame to frame.
 */
import type { FightLeagueView, FlFighter, FlShow } from "@/lib/physics/modes/fightLeague";
import { FL_BLOW_CAP } from "@/lib/physics/modes/fightLeague";
import { flRoundCode } from "@/lib/physics/modes/fightLeagueShow";
import { FL2_STEP_AT } from "@/lib/physics/modes/fightLeagueRules2";
import { CLIP, CLIP_LINE, CLIP_UNIT } from "@/lib/clipLook";
import type { HeadCounter, HeadHookPart } from "@/lib/recording/headBlock";
import { DEFAULT_FL_SHOW_LABELS, type FightLeagueLabels, type FlHouseLabels } from "./frame";
import { houseTeams, type FlHouseInk } from "./houseColour";
import { STAGE_PALETTES, type FlStagePalette } from "./palette";

/**
 * The stage in the house look: the noir layout (the reel's: icons, arena, block) on the look's ground with a bone rim, the
 * hit effects in the look's own colours. No backdrop of its own: the theme's ground shows, as on the theme stage.
 */
export const FL_HOUSE_STAGE: FlStagePalette = {
  ...STAGE_PALETTES.noir,
  backdropTop: null,
  backdropBottom: null,
  floor: CLIP.ground,
  floorLine: CLIP.hatch,
  rim: CLIP.bone,
  rimK: CLIP_LINE / CLIP_UNIT / 4,
  decalInk: CLIP.dim,
  hud: { ...STAGE_PALETTES.noir.hud, source: CLIP.dim, muted: CLIP.dim, cardFill: CLIP.ground, cardBorder: CLIP.bone, cardText: CLIP.bone, meterTrack: CLIP.hatch, statText: CLIP.bone, pillFill: CLIP.ground, pillText: CLIP.bone },
  fx: { dot: CLIP.bone, chip: CLIP.dim, spark: CLIP.vermilion, spark2: CLIP.amber, smoke: CLIP.bone, streak: CLIP.bone },
};

/* ------------------------------------------------------------------ where everything lies */

/** A line of words: where it stands (its middle `cx` or its left `x`), its baseline, its letters and the widest it may be. */
export interface FlHouseWordPlace {
  x: number;
  y: number;
  px: number;
  w: number;
}

/** The places of a frame, as shares of the side of the world's square (from its top left corner). */
export interface FlHouseLayout {
  /** The arena's inside. */
  arena: { x: number; y: number; side: number };
  /** The weight of its frame, outside it. */
  line: number;
  /** The health bars on its top wall: they are as wide as the frame, and end where it begins. */
  bars: { y: number; h: number };
  /** The gap between two bars, and between two of one side. */
  gap: number;
  gapSide: number;
  /** The dark notches at the shares of health where the weapon grows. */
  notch: number;
  /** The ability's word under the arena, about `x` as its middle, between the two places of the watermark's badge. */
  word: FlHouseWordPlace;
  /** The fan-made line, from `x` on. */
  fan: FlHouseWordPlace;
}

const layoutOf = (unit: number, arena: [number, number, number], bars: [number, number], word: [number, number, number, number], fan: [number, number, number]): FlHouseLayout => ({
  arena: { x: arena[0] / unit, y: arena[1] / unit, side: arena[2] / unit },
  line: CLIP_LINE / unit,
  bars: { y: bars[0] / unit, h: bars[1] / unit },
  gap: 12 / unit,
  gapSide: 6 / unit,
  notch: 4 / unit,
  word: { x: word[0] / unit, y: word[1] / unit, px: word[2] / unit, w: word[3] / unit },
  fan: { x: fan[0] / unit, y: fan[1] / unit, px: fan[2] / unit, w: arena[2] / unit },
});

/**
 * The two frames of a clip (`headPlace()`), in px of the export's 1080. In a 9:16 frame the world's square is the whole width (1080,
 * from y 420), and the fan-made line lies under it, in the bar. In every other the square stands under the head's strip (780 of
 * 1080, from y 262), and the badge has the square's own foot, so the arena leaves it that.
 */
export const FL_HOUSE_TALL: FlHouseLayout = layoutOf(1080, [72, 40, 936], [4, 28], [505, 1043, 52, 316], [72, 1100, 26]);
export const FL_HOUSE_STRIP: FlHouseLayout = layoutOf(780, [72, 29, 636], [1, 20], [390, 722, 42, 300], [72, 774, 24]);

/** How wide the fan-made line may run (of the square) on the stage's own strip, whose badge keeps the picture's bottom corners at 18 px or more: it stands in the middle there. */
export const FL_HOUSE_STAGE_FAN = 0.4;
/** Its baseline there (of the square): the stage ends at the square's foot, where a clip's frame goes on under it, so the line stands clear of that edge. */
export const FL_HOUSE_STAGE_FAN_Y = 764 / 780;

/** The places of a frame: `tall` where the head block has a bar of its own above the square (`headPlace().strip` false). */
export function flHouseLayout(tall: boolean): FlHouseLayout {
  return tall ? FL_HOUSE_TALL : FL_HOUSE_STRIP;
}

/** The house look's own words in English (the page hands in its translations: `FightLeagueLabels.house`). */
export const DEFAULT_FL_HOUSE_LABELS: FlHouseLabels = {
  health: "health",
  standing: "standing",
  damage: "damage",
  // --- heavy-rules ---
  hook2: "[a] or [b]?",
  hook3: "[a], [b] or [c]?",
  hook4: "[a], [b], [c] or [d]?",
  hookBracket: "Who takes it?",
  hookBoss: "How many can [a] beat?",
  bossWins: "[a] beats [n].",
  healthLeft: "health left",
  won: "won",
};

/* ------------------------------------------------------------------ the names and the head's words */

/** A standing fighter's health as every number of the look writes it, the ball's too: a share of its full health out of a hundred, rounded up, at least 1. */
export function houseHealth(f: Pick<FlFighter, "hp" | "maxHp">): number {
  return Math.max(1, Math.min(100, Math.ceil((100 * f.hp) / Math.max(1e-9, f.maxHp) - 1e-6)));
}

/** The same for a fighter that may have fallen: 0 then. */
export function flHouseHp(f: Pick<FlFighter, "hp" | "maxHp" | "alive">): number {
  return f.alive ? houseHealth(f) : 0;
}

/** Names up to this long are never shortened, and a duel whose two names are longer than this together shortens both. */
export const FL_HOUSE_NAME = { whole: 9, duel: 16 } as const;

/**
 * A fighter's short name as a proper name: the part of its full name that its `short` spells ("Obi-Wan" of Obi-Wan Kenobi), else the
 * `short` with a capital first letter ("Mando"); two letters stay a pair of capitals ("DK"). A name of nine letters or fewer, or
 * one with no short form, is itself. FL_HOUSE_NAMES has the few whose `short` alone is another word or half a name.
 */
export const FL_HOUSE_NAMES: Readonly<Record<string, string>> = { Leatherface: "Leatherface", "Wonder Woman": "Wonder Woman", "Mr. Incredible": "Mr. Incredible" };
export function flHouseShortName(row: { name: string; short?: string }): string {
  const { name, short } = row;
  if (FL_HOUSE_NAMES[name]) return FL_HOUSE_NAMES[name];
  if (!short || name.length <= FL_HOUSE_NAME.whole) return name;
  const at = name.toLowerCase().indexOf(short.toLowerCase());
  if (at >= 0) return name.slice(at, at + short.length);
  return short.length <= 2 ? short : short.charAt(0) + short.slice(1).toLowerCase();
}

/** What the head's words read of a view. */
type HeadView = Pick<FightLeagueView, "fighters" | "match"> & { show: Pick<FlShow, "kind" | "entrants" | "score" | "wave" | "champion"> };
/** The same with how the match in play stands: what the number at the right counts from. */
type CountView = HeadView & Pick<FightLeagueView, "matchOver" | "finished"> & { show: Pick<FlShow, "rematchNext"> };

/** The names of a fight, one a side: the roster's own in a duel, the short ones where the two are long together, for teams and from three fighters on. */
export function flHouseName(view: Pick<FightLeagueView, "fighters">, f: FlFighter): string {
  const fighters = view.fighters;
  const whole = fighters.length === 2 && fighters[0].row.name.length + fighters[1].row.name.length <= FL_HOUSE_NAME.duel;
  return whole ? f.row.name : flHouseShortName(f.row);
}

/** One side's names: "Spider-Man + Batman". */
export function flHouseSide(view: Pick<FightLeagueView, "fighters">, team: number): string {
  return view.fighters
    .filter((f) => f.team === team)
    .map((f) => flHouseShortName(f.row))
    .join(" + ");
}

/** The match on one quiet line, for a clip that asks no question: "Thor vs Loki", teams joined by a plus. */
export function flHouseMatchup(view: Pick<FightLeagueView, "fighters" | "match">, vs: string): string {
  if (houseTeams(view)) return `${flHouseSide(view, 0)} ${vs} ${flHouseSide(view, 1)}`;
  return view.fighters.map((f) => flHouseName(view, f)).join(` ${vs} `);
}

/** A name that begins with the sound o, before which Spanish says "u" for its "o" ("or"; no other language of the site has that word there). */
const SOUND_O = /^h?[oó]/i;

/**
 * A message with its names set in: `words` split at its places ([a], [b] …), every name a part with its colour and the words after
 * it. A mark before a name ("¿[a] …") stands with the name, behind the square; words before it are a part of their own. `breakAt`: after how
 * many names the second line begins (0: where it fits).
 */
export function flHouseParts(words: string, names: readonly { name: string; color?: string }[], breakAt = 0): HeadHookPart[] {
  const pieces = words.split(/\[([a-d])\]/);
  const parts: HeadHookPart[] = [];
  let lead = pieces[0] ?? "";
  if (/\p{L}/u.test(lead)) {
    parts.push({ text: lead });
    lead = "";
  }
  let said = 0;
  for (let i = 1; i < pieces.length; i += 2) {
    const side = names[pieces[i].charCodeAt(0) - 97];
    let after = pieces[i + 1] ?? "";
    const next = pieces[i + 2] ? names[pieces[i + 2].charCodeAt(0) - 97] : undefined;
    if (next && SOUND_O.test(next.name)) after = after.replace(/(^|\s)o(\s+)$/, "$1u$2");
    if (!side) {
      lead += after;
      continue;
    }
    said++;
    parts.push({ text: `${lead}${side.name}${after}${said === breakAt && i + 2 < pieces.length ? "\n" : ""}`, swatch: side.color });
    lead = "";
  }
  return parts;
}

/**
 * The fight's question for the head block ("Thor or Loki?"), each side with its square: two fighters or two teams, three, four. A
 * bracket asks who takes it, a boss run how many the boss beats. `inks` are the match's colours, by slot (`fr.inks`).
 */
export function flHouseHook(view: HeadView, words: FlHouseLabels, inks: readonly FlHouseInk[]): HeadHookPart[] {
  const { fighters, show } = view;
  if (show.kind === "bracket") return [{ text: words.hookBracket }];
  if (fighters.length === 0) return [];
  const colorOf = (f: FlFighter | undefined) => (f ? inks[f.slot]?.main : undefined);
  if (show.kind === "boss") {
    const boss = fighters.find((f) => f.boss) ?? fighters[0];
    return flHouseParts(words.hookBoss, [{ name: boss.row.name, color: colorOf(boss) }]);
  }
  if (houseTeams(view)) {
    const sides = [0, 1].map((team) => ({ name: flHouseSide(view, team), color: colorOf(fighters.find((f) => f.team === team)) }));
    return flHouseParts(words.hook2, sides, 1);
  }
  const sides = fighters.map((f) => ({ name: flHouseName(view, f), color: colorOf(f) }));
  const n = Math.min(4, sides.length);
  return flHouseParts(n >= 4 ? words.hook4 : n === 3 ? words.hook3 : words.hook2, sides, n > 2 ? Math.ceil(n / 2) : 0);
}

// --- fight-question ---
/**
 * The same question as one line of text, for a clip's title and caption (Simulator.tsx `clipKitOf`): the painter's own parts, joined, a
 * second line after a space. "" without a fighter on the page.
 */
export function flHouseQuestion(view: HeadView, words: FlHouseLabels): string {
  return flHouseHook(view, words, [])
    .map((part) => part.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A race's question: the one its arenas all ask. "" when one plays another mode (a null view) or other fighters (a random slot draws
 * by its arena's seed): one fight's names are then not the whole clip's.
 */
export function flRaceQuestion(views: readonly (HeadView | null)[], words: FlHouseLabels): string {
  const asked = new Set(views.map((view) => (view ? flHouseQuestion(view, words) : "")));
  return asked.size === 1 ? [...asked][0] : "";
}
// --- end fight-question ---

/**
 * The number at the right while the fight is on, or null: a series' games won, from the first win on; how many the boss has
 * beaten, from 0 on (its question asks for that number), a win counted from its blow on. A duel has none: its health is in the bodies and the bars.
 */
export function flHouseCounter(view: CountView, words: Pick<FlHouseLabels, "won">): HeadCounter | null {
  const { show } = view;
  if (show.kind === "series" && (show.score[0] > 0 || show.score[1] > 0)) return { value: `${show.score[0]} : ${show.score[1]}`, label: words.won };
  if (show.kind === "boss") {
    // (the run goes on only when the boss has won, or for a rematch; its `wave` moves up with the next bout)
    return { value: String(flHouseBeaten(show) + (view.matchOver && !view.finished && !show.rematchNext ? 1 : 0)) };
  }
  return null;
}

/**
 * The quiet line over the question of a bracket or a boss run, whose own question names no bout: who fights now ("Semi-final · Thor
 * vs Loki"), and between two bouts who won the last one ("Semi-final · Thor wins."); the run's own end is the verdict's to tell. "" for any other
 * match.
 */
export function flHouseBout(view: Pick<FightLeagueView, "fighters" | "match" | "matchOver" | "finished"> & { show: Pick<FlShow, "kind" | "rounds" | "round" | "pair" | "a" | "rematchNext"> }, L: Pick<FightLeagueLabels, "vs" | "wins" | "draw" | "shows">): string {
  const { show } = view;
  const bracket = show.kind === "bracket" && show.round >= 0;
  if (!bracket && show.kind !== "boss") return "";
  let said = "";
  if (!view.matchOver || view.finished) said = flHouseMatchup(view, L.vs);
  else if (show.rematchNext) said = L.draw;
  else {
    // (a boss run goes on only when the boss has won)
    const side = bracket && show.rounds[show.round][show.pair].winner !== show.a ? 1 : 0;
    const winner = view.fighters.find((f) => f.team === side);
    if (winner) said = L.wins(flHouseName(view, winner));
  }
  return bracket ? `${(L.shows ?? DEFAULT_FL_SHOW_LABELS).round(flRoundCode(show.rounds, show.round))} · ${said}` : said;
}

/** How many challengers the boss of a run has beaten so far (all of them when it stands at the end). */
export function flHouseBeaten(show: Pick<FlShow, "wave" | "champion">): number {
  return Math.max(0, show.champion === 0 ? show.wave : show.wave - 1);
}

/** The last seconds of a fight with a clock, the only ones it is shown in, as the number at the right. */
export const FL_HOUSE_CLOCK_SEC = 10;

/** The seconds left while the clock is close, or −1: no cap, not near it, or the fight is decided. */
export function flHouseClock(view: Pick<FightLeagueView, "capSec" | "matchOver" | "introMs" | "timeMs">): number {
  const cap = view.capSec;
  if (!(cap > 0) || view.matchOver) return -1;
  const left = Math.ceil(cap - (view.timeMs - view.introMs) / 1000 - 1e-6);
  return left >= 0 && left <= FL_HOUSE_CLOCK_SEC && left < cap ? left : -1;
}

/**
 * The side (its fighters' `team`) that has won a decided match, −1 for a draw. At a show's end the show's own winner, who may stand
 * after a level last match: the series by its games, a bracket's champion and a boss run by their tie-break.
 */
export function flHouseWinner(view: Pick<FightLeagueView, "winnerTeam" | "finished"> & { show: Pick<FlShow, "kind" | "champion" | "a"> }): number {
  const { show, winnerTeam } = view;
  if (!view.finished || show.champion < 0 || show.kind === "single") return winnerTeam;
  return show.kind === "bracket" ? (show.champion === show.a ? 0 : 1) : show.champion;
}

/** A side's health at the end: one fighter's, or the sum of a team's. */
export function flHouseHealthLeft(view: Pick<FightLeagueView, "fighters">, team: number): number {
  let sum = 0;
  for (const f of view.fighters) if (f.team === team) sum += flHouseHp(f);
  return sum;
}

/* ------------------------------------------------------------------ the health bars */

/** A bar's lost health: it stands in bone for `hold` ms, then closes in `close`. */
export const FL_HOUSE_LOST_MS = { hold: 360, close: 260 } as const;

/** How much of a blow's share still stands in bone `ageMs` after it: 1, then easing to 0. */
export function flHouseLost(ageMs: number): number {
  if (!(ageMs >= 0) || ageMs >= FL_HOUSE_LOST_MS.hold + FL_HOUSE_LOST_MS.close) return 0;
  if (ageMs < FL_HOUSE_LOST_MS.hold) return 1;
  const rest = 1 - (ageMs - FL_HOUSE_LOST_MS.hold) / FL_HOUSE_LOST_MS.close;
  return rest * rest * rest;
}

export class FlHouseHudPainter {
  /** The bars' order: the slots of the first side, then the second's; without sides the slots as they are (reused). */
  private readonly order: FlFighter[] = [];
  /** The bars the last frame drew. */
  barsDrawn = 0;

  /**
   * The bars, one a fighter, on the wall from `x` to `x + w` (screen px, the square's side `S`): the health in the fighter's colour,
   * what a blow took in bone until it closes, the rest hatch; in a duel the second fighter's fills from the right. The notches are
   * the ground's, where the weapon grows.
   */
  drawBars(ctx: CanvasRenderingContext2D, view: FightLeagueView, inks: readonly FlHouseInk[], place: FlHouseLayout, ox: number, oy: number, S: number, ground: string): void {
    const order = this.order;
    order.length = 0;
    this.barsDrawn = 0;
    const sides = houseTeams(view);
    if (sides) {
      for (let team = 0; team < 2; team++) for (const f of view.fighters) if (f.team === team) order.push(f);
    } else for (const f of view.fighters) order.push(f);
    const n = order.length;
    if (n === 0) return;
    const left = ox + (place.arena.x - place.line) * S;
    let room = (place.arena.side + 2 * place.line) * S;
    for (let i = 1; i < n; i++) room -= (sides && order[i].team === order[i - 1].team ? place.gapSide : place.gap) * S;
    const w = room / n;
    const y = oy + place.bars.y * S;
    const h = place.bars.h * S;
    ctx.save();
    ctx.globalAlpha = 1;
    let x = left;
    for (let i = 0; i < n; i++) {
      const f = order[i];
      if (i > 0) x += w + (sides && f.team === order[i - 1].team ? place.gapSide : place.gap) * S;
      const mirror = n === 2 && i === 1;
      const share = f.alive ? Math.max(0, Math.min(1, f.hp / Math.max(1e-9, f.maxHp))) : 0;
      const lost = Math.min(1, share + this.lost(view, f.slot));
      ctx.fillStyle = CLIP.hatch;
      ctx.fillRect(x, y, w, h);
      if (lost > share) {
        ctx.fillStyle = CLIP.bone;
        ctx.fillRect(mirror ? x + w * (1 - lost) : x, y, w * lost, h);
      }
      if (share > 0) {
        ctx.fillStyle = inks[f.slot]?.main ?? f.row.body;
        ctx.fillRect(mirror ? x + w * (1 - share) : x, y, w * share, h);
      }
      ctx.fillStyle = ground;
      const notch = place.notch * S;
      for (const at of FL2_STEP_AT) ctx.fillRect(x + w * (mirror ? 1 - at : at) - notch / 2, y, notch, h);
      this.barsDrawn++;
    }
    ctx.restore();
  }

  /** The share of `slot`'s health its latest blows took that still stands in bone. */
  private lost(view: FightLeagueView, slot: number): number {
    let sum = 0;
    for (let s = Math.max(0, view.blowSerial - FL_BLOW_CAP); s < view.blowSerial; s++) {
      const b = view.blows[s % FL_BLOW_CAP];
      if (b.slot === slot && b.t >= view.show.matchStartMs) sum += b.share * flHouseLost(view.timeMs - b.t);
    }
    return sum;
  }
}
