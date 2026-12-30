/*
 * --- plate-redesign --- Fight League's chrome in the house look (lib/clipLook.ts). The fight itself keeps its drawing:
 * the fighters, their weapons, the hits and the projectiles are the painters' own. What changes is round it: the arena a
 * bone frame on the look's ground (struck once as the run starts), no plates over and under the square, no start word,
 * no ribbon, no flash, no confetti, and under the arena a ruled block in the shared type in place of the monospace one:
 * a column a fighter, its name beside a square of its colour with its health, the damage it dealt and its ability with
 * a flat meter (a fighter's state is in the picture: no tag for it). No weapon icons and no title over the arena, so the
 * arena is larger; a glow is a flat disc (sprites.ts `GlowSprites.flat`). The match's names stand on the head block's quiet
 * line, the health of the two (or how many still stand) is its counter, and the result is its verdict with the winner's
 * colour square.
 *
 * Nobody is renamed: a fighter's name is drawn as the roster writes it.
 *
 * Draw only: everything is read from the mode's view and its simulation clock.
 */
import { type FightLeagueView, type FlFighter } from "@/lib/physics/modes/fightLeague";
import { flNameColor, type FlHudLayout } from "@/lib/physics/modes/fightLeagueFx";
import { CLIP, CLIP_LINE, CLIP_UNIT } from "@/lib/clipLook";
import type { HeadCounter } from "@/lib/recording/headBlock";
import { clipFont, fillTabular, textFont } from "../clipType";
import type { HouseFrame } from "../ringHouseRenderer";
import { flDrawnName, type FightLeagueLabels, type FlHouseLabels } from "./frame";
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

/**
 * The arena in the house look, shares of the square's side: larger than the noir reel's (no icons and no title over it), in
 * the middle of the square, its frame's foot a gap above the block. A show's column (the score, the round) and the timer
 * have the band over it.
 */
export const FL_HOUSE_ARENA = { frac: 0.73, top: 0.06 } as const;
/** The timer's middle over the arena, and where the band over the arena ends. */
export const FL_HOUSE_TIMER_Y = 0.03;
export const FL_HOUSE_BAND = 0.052;
/** The block's outer edge from the square's for three fighters and more (the head block's own margin); a duel's block is as wide as the arena. */
export const FL_HOUSE_MARGIN = 64 / 1080;

/** The block's left and right in a square of `side` px. */
export function flHouseBlockSpan(side: number, fighters: number): { left: number; right: number } {
  const inset = fighters > 2 ? FL_HOUSE_MARGIN : (1 - FL_HOUSE_ARENA.frac) / 2;
  return { left: inset * side, right: (1 - inset) * side };
}

/** The block's three rows as shares of the square's side: where each is (its middle) and its letters' size (the name and health, then the two quiet rows). */
export const FL_HOUSE_ROW_Y = [0.825, 0.87, 0.914] as const;
export const FL_HOUSE_ROW_FS = [0.036, 0.0315, 0.0315] as const;
/** The timer's letters (a share of the side) and the last seconds it is drawn in vermilion. */
export const FL_HOUSE_TIMER_FS = 0.034;
export const FL_HOUSE_TIMER_HOT = 5;
/** A column's padding and the meter's height (shares of the side), and the narrowest an ability's name is set before it is condensed. */
export const FL_HOUSE_PAD = 0.016;
export const FL_HOUSE_METER = 0.008;
export const FL_HOUSE_NAME_MIN = 0.75;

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

/** A fighter's health as the block and the counter write it: whole, never under 0. */
export function flHouseHp(f: Pick<FlFighter, "hp" | "alive">): number {
  return f.alive ? Math.max(0, Math.ceil(f.hp - 1e-6)) : 0;
}

/** The colour that stands for a fighter: its name's colour (the body's, or the accent where the body is too dark to read). */
export function flHouseColor(f: Pick<FlFighter, "row">): string {
  return flNameColor(f.row.body, f.row.accent);
}

/** The head block's counter: a duel's two healths ("87 : 86"), else the fighters still standing of all. */
export function flHouseCounter(view: Pick<FightLeagueView, "fighters" | "match">, words: Pick<FlHouseLabels, "health" | "standing" | "damage">): HeadCounter | null {
  const fighters = view.fighters;
  if (fighters.length === 0) return null;
  if (fighters.length === 2 && view.match !== "2v2" && view.match !== "3v3") {
    const [a, b] = [flHouseHp(fighters[0]), flHouseHp(fighters[1])];
    // (three figures a side stand closer, so the hook keeps more than half the block)
    return { value: Math.max(a, b) > 99 ? `${a}:${b}` : `${a} : ${b}`, unit: "", label: words.health };
  }
  let alive = 0;
  for (const f of fighters) if (f.alive) alive++;
  return { value: String(alive), unit: `/ ${fighters.length}`, label: words.standing };
}

/** The match's names for the head block's quiet line: "Thor vs Loki", a team's joined by "+", short names from three fighters on. */
export function flHouseMatchup(view: Pick<FightLeagueView, "fighters" | "match">, vs: string): string {
  const word = ` ${vs.toLowerCase()} `;
  const fighters = view.fighters;
  if (view.match === "2v2" || view.match === "3v3") {
    const sides: string[] = [];
    for (let t = 0; t < 2; t++) {
      const names = fighters.filter((f) => f.team === t).map((f) => flDrawnName(f.row));
      if (names.length > 0) sides.push(names.join(" + "));
    }
    return sides.join(word);
  }
  const short = fighters.length > 2;
  return fighters.map((f) => (short ? flDrawnName(f.row) : f.row.name)).join(word);
}

/** `text` in `font(px)` no wider than `room`: the size it is set at (never under FL_HOUSE_NAME_MIN of `px`; narrower than that it is condensed by the canvas). */
function fitSize(ctx: CanvasRenderingContext2D, text: string, px: number, room: number, font: (px: number) => string): number {
  ctx.font = font(px);
  const w = ctx.measureText(text).width;
  return w > room && w > 0 ? Math.max(FL_HOUSE_NAME_MIN * px, (px * room) / w) : px;
}

export class FlHouseHudPainter {
  private timerSec = -1;
  private timerText = "";
  private generation = -1;
  /** What the last frame drew (the facade's data attributes): the names, the ability lines, the smallest ability name (a share of the side) and the narrowest squeeze. */
  namesDrawn = 0;
  abilitiesDrawn = 0;
  abilityFsMin = 0;
  abilitySqueezeMin = 1;

  begin(view: FightLeagueView) {
    if (view.generation !== this.generation) {
      this.generation = view.generation;
      this.timerSec = -1;
    }
  }

  /** The time left, over the arena's right edge: bone, vermilion in the last seconds of a fight still on. */
  drawTimer(ctx: CanvasRenderingContext2D, view: FightLeagueView, now: number, lay: FlHudLayout, ox: number, oy: number): void {
    const cap = view.capSec ?? view.settings.timeCap;
    if (!(cap > 0)) return;
    const at = view.matchOver ? Math.min(now, view.finishMs) : now;
    const remaining = Math.max(0, Math.min(cap, cap - (at - view.introMs) / 1000));
    const secs = Math.ceil(remaining - 1e-6);
    if (secs !== this.timerSec) {
      this.timerSec = secs;
      this.timerText = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.font = clipFont(FL_HOUSE_TIMER_FS * lay.side, 600);
    ctx.textBaseline = "middle";
    ctx.fillStyle = secs <= FL_HOUSE_TIMER_HOT && !view.matchOver && now >= view.introMs ? CLIP.vermilion : CLIP.bone;
    fillTabular(ctx, this.timerText, ox + lay.arena.x + lay.arena.w, oy + FL_HOUSE_TIMER_Y * lay.side, "right");
    ctx.restore();
  }

  /**
   * The ruled block under the arena: a column a fighter, a hairline between two columns and under each of the first two
   * rows. Row 1 the name beside its colour square and the health, row 2 the damage dealt, row 3 the ability and its meter.
   * Returns the block's top (screen y).
   */
  drawBlock(ctx: CanvasRenderingContext2D, view: FightLeagueView, L: FightLeagueLabels, lay: FlHudLayout, ox: number, oy: number, h: Pick<HouseFrame, "hair">): number {
    const fighters = view.fighters;
    const S = lay.side;
    this.namesDrawn = 0;
    this.abilitiesDrawn = 0;
    this.abilityFsMin = 0;
    this.abilitySqueezeMin = 1;
    const n = fighters.length;
    if (n === 0) return Infinity;
    const words = L.house ?? DEFAULT_FL_HOUSE_LABELS;
    const span = flHouseBlockSpan(S, n);
    const left = ox + span.left;
    const width = span.right - span.left;
    const colW = width / n;
    const pad = Math.min(FL_HOUSE_PAD * S, 0.12 * colW);
    const ys = FL_HOUSE_ROW_Y.map((k) => oy + k * S);
    const fs = FL_HOUSE_ROW_FS.map((k) => k * S);
    const top = ys[0] - 0.75 * fs[0];
    const bottom = ys[2] + 0.55 * fs[2];
    const short = n > 2;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.lineCap = "butt";
    ctx.textBaseline = "middle";
    // the rules: a hairline under each of the first two rows, one between two columns
    ctx.strokeStyle = CLIP.ghost;
    ctx.lineWidth = h.hair;
    ctx.beginPath();
    for (let r = 0; r < 2; r++) {
      const y = Math.round((ys[r] + 0.5 * fs[r] + ys[r + 1] - 0.5 * fs[r + 1]) / 2);
      ctx.moveTo(left, y);
      ctx.lineTo(left + width, y);
    }
    for (let i = 1; i < n; i++) {
      ctx.moveTo(left + i * colW, top);
      ctx.lineTo(left + i * colW, bottom);
    }
    ctx.stroke();
    let fsMin = Infinity;
    for (let i = 0; i < n; i++) {
      const f = fighters[i];
      const x0 = left + i * colW + pad;
      const x1 = left + (i + 1) * colW - pad;
      const room = x1 - x0;
      const ink = f.alive ? CLIP.bone : CLIP.ghost;
      const quiet = f.alive ? CLIP.dim : CLIP.ghost;
      const color = flHouseColor(f);
      // row 1: the colour square, the name, the health
      const hp = String(flHouseHp(f));
      ctx.font = clipFont(fs[0], 600);
      ctx.fillStyle = ink;
      const hpW = ctx.measureText(hp).width;
      fillTabular(ctx, hp, x1, ys[0], "right");
      const sq = 0.62 * fs[0];
      if (f.alive) {
        ctx.fillStyle = color;
        ctx.fillRect(x0, ys[0] - sq / 2, sq, sq);
      } else {
        ctx.strokeStyle = CLIP.ghost;
        ctx.lineWidth = h.hair;
        ctx.strokeRect(x0 + h.hair / 2, ys[0] - sq / 2 + h.hair / 2, sq - h.hair, sq - h.hair);
      }
      const name = short ? flDrawnName(f.row) : f.row.name;
      const nameRoom = Math.max(1, room - sq - 0.45 * fs[0] - hpW - 0.5 * fs[0]);
      const nameFs = fitSize(ctx, name, fs[0], nameRoom, (px) => clipFont(px, 600));
      ctx.font = clipFont(nameFs, 600);
      ctx.fillStyle = ink;
      ctx.textAlign = "left";
      ctx.fillText(name, x0 + sq + 0.45 * fs[0], ys[0], nameRoom);
      this.namesDrawn++;
      // row 2: the damage dealt
      const dealt = String(Math.round(f.dealt));
      ctx.font = clipFont(fs[1], 600);
      ctx.fillStyle = ink;
      const dealtW = ctx.measureText(dealt).width;
      fillTabular(ctx, dealt, x1, ys[1], "right");
      ctx.font = textFont(fs[1], 500);
      ctx.fillStyle = quiet;
      ctx.textAlign = "left";
      ctx.fillText(words.damage, x0, ys[1], Math.max(1, room - dealtW - 0.5 * fs[1]));
      // row 3: the ability's name and its flat meter (full and bone when it is ready or being cast)
      const telegraph = f.telegraphUntil >= 0;
      const meter = telegraph ? 1 : Math.max(0, Math.min(1, f.meter));
      const ready = f.alive && meter >= 1 && !view.matchOver;
      const meterW = Math.min(0.09 * S, 0.3 * room);
      const gap = 0.5 * fs[2];
      const abilityRoom = Math.max(1, room - meterW - gap);
      const ability = f.row.ability.name;
      const abilityFs = fitSize(ctx, ability, fs[2], abilityRoom, (px) => textFont(px, 500));
      ctx.font = textFont(abilityFs, 500);
      const abilityW = ctx.measureText(ability).width;
      ctx.fillStyle = ready ? CLIP.bone : quiet;
      ctx.fillText(ability, x0, ys[2], abilityRoom);
      const mh = Math.max(3, FL_HOUSE_METER * S);
      ctx.fillStyle = CLIP.hatch;
      ctx.fillRect(x1 - meterW, ys[2] - mh / 2, meterW, mh);
      if (meter > 0 && f.alive) {
        ctx.fillStyle = ready ? CLIP.bone : color;
        ctx.fillRect(x1 - meterW, ys[2] - mh / 2, Math.max(mh, meterW * meter), mh);
      }
      this.abilitiesDrawn++;
      fsMin = Math.min(fsMin, abilityFs);
      this.abilitySqueezeMin = Math.min(this.abilitySqueezeMin, abilityW > abilityRoom && abilityW > 0 ? abilityRoom / abilityW : 1);
    }
    ctx.restore();
    this.abilityFsMin = fsMin < Infinity ? fsMin / S : 0;
    return top;
  }
}
