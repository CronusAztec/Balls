/*
 * --- heavy-rules --- The fighters' bodies in the house look (the theme "plate"): the flat disc, its mark and crest, the health
 * number in it, the squash of a blow, the tail of a fast ball. Drawn in place of bodies.ts while `fr.house` is on, under either
 * rules.
 *
 * Owner: lane `fighters`. For now every method hands over to today's painter (`old`), so no picture moves; as a method gets its
 * own drawing it stops calling `old`, and the last one takes the constructor's argument out.
 *
 * What a method gets:
 * - `ctx` under the world's transform: world px (a fighter's `f.x`, `f.r`), y down, already clipped to the arena and under the
 *   view's zoom (`fr.zoomK` about `fr.zoomX`, `fr.zoomY`; houseFinish.ts sets it). One world px is `fr.px` device px. A method
 *   leaves the context as it found it;
 * - where a fighter is drawn: `fr.x(f)`, `fr.y(f)`, never `f.x`, `f.y` (a held blow and the finish move the drawing, not the ball);
 * - its colours: `fr.inks[f.slot]` (houseColour.ts), mixed `fr.grey[f.slot]` of the way to the look's ghost grey (0 but in the
 *   finish; houseFinish.ts writes it). Its size: `f.r`. Its health: a share of `f.maxHp`;
 * - time: `fr.now` (simulation ms) for what a fight does (`f.hitMs`, a status), `fr.openMs` for the opening, `fr.endMs` for the
 *   finish (−1 before it). No clock, no random number, nothing allocated a frame;
 * - `fr.still` (reduced motion): no squash, no overshoot, no tail that moves; health and form still show.
 *
 * Order in a frame (the renderer's `drawBodies()`): `drawTrails()` under the weapons, `drawFighter()` over all weapons and under the
 * shots, `drawHealth()` and `drawTag()` over the shots and the chips. A fallen fighter is houseFinish.ts': the renderer calls these
 * only for a fighter that is `alive`.
 */
import type { FightLeagueView, FlFighter } from "@/lib/physics/modes/fightLeague";
import type { FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { drawFlBodyIcon, type FlBodiesPainter } from "./bodies";
import type { FlFrame } from "./frame";
import type { FlHouseInk } from "./houseColour";
import { TWO_PI } from "./sprites";

export class HouseBodies {
  constructor(private readonly old: FlBodiesPainter) {}

  /** Once a drawn frame, before anything else (the old painter has begun its own): a new run or match starts the painter's memory over (`view.generation`, `view.matchSerial`). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
  }

  /** The tails of every fighter that moves fast enough. */
  drawTrails(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawTrails(ctx, fr, view);
  }

  /** One standing fighter: its disc, mark and crest, squashed by the last blow, and the signs of its state. Without its health number. */
  drawFighter(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter): void {
    this.old.drawFighter(ctx, fr, view, f);
  }

  /** Its health in the disc (`numbers` false: ball faces cover it, no number). */
  drawHealth(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, numbers: boolean): void {
    this.old.drawHp(ctx, fr, view, f, numbers);
  }

  /** Its name tag, where the setting asks for one (the renderer decides). */
  drawTag(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter): void {
    this.old.drawTag(ctx, fr, view, f);
  }

  /**
   * The body alone at (`x`, `y`), radius `r`, in `ink`: the disc, the mark and the crest, no number, no state, no squash. For
   * houseFinish.ts, which clips it to a half, turns it and fades it to grey (its `ink` is already the grey it wants). Any alpha and
   * transform are the caller's. (For now: a flat disc, as the look's fallen fighter; no frame draws it yet.)
   */
  drawBody(ctx: CanvasRenderingContext2D, fr: FlFrame, row: FlFighterRow, x: number, y: number, r: number, ink: FlHouseInk): void {
    void fr;
    void row;
    ctx.fillStyle = ink.main;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
  }
}

/**
 * A still picture of a fighter for the studio's panel (lane `studio`): body, mark, crest and weapon at form 1, as the clip draws
 * them, inside the square from (0, 0) to (`size`, `size`) of `ctx`'s own units, on whatever is under it. No match is needed: the
 * colours are the row's own. Pure: the same row and size give the same picture. (For now: today's body without a weapon.)
 */
export function drawFighterStill(ctx: CanvasRenderingContext2D, row: FlFighterRow, size: number): void {
  ctx.save();
  ctx.translate(size / 2, 0.55 * size);
  drawFlBodyIcon(ctx, 0.29 * size, row);
  ctx.restore();
}
