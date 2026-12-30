/*
 * --- heavy-rules --- How a blow and an ability read in the house look (the theme "plate"): the cracks in the floor, the six wedges
 * behind a body struck hard, the chips, the one damage number, the wall that bends, the signs of an ability. Drawn in place of
 * fx.ts while `fr.house` is on, under either rules.
 *
 * Owner: lane `hits`. For now every method hands over to today's painter (`old`), so no picture moves; as a method gets its own
 * drawing it stops calling `old`, and the last one takes the constructor's argument out. The stops are not here (the page's camera:
 * `FightLeagueLayer.cameraCue()`, lane `frame`), the last blow's cut and halves neither (houseFinish.ts).
 *
 * What a method gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts). A method leaves the context as it found it;
 * - the blows: the event ring `view.events` (`view.eventSerial`; EV_DAMAGE, EV_HIT, EV_CAST …) with their times `e.t`; one step's
 *   EV_DAMAGE on a victim is one blow, its size a share of the victim's `maxHp` (FL2_MEDIUM, FL2_HEAVY of fightLeagueRules2.ts);
 * - the colours: `fr.inks[slot]` of the striker and the victim (houseColour.ts);
 * - time: `fr.now` for what belongs to the fight. It all but stands still in a stop, so what must run through one reads
 *   `fr.heavyStopMs`; `fr.endMs` (≥ 0 from the last blow) lets the cracks go. No clock, no random number (a chip's place comes from
 *   the event's own numbers), nothing allocated a frame;
 * - `fr.still` (reduced motion): chips and wedges show as long but stand still, no wall bends.
 *
 * Order in a frame: `drawFloor()` first of all, `drawSigns()` over the bodies and under the shots, `drawChips()` over the shots,
 * `drawNumbers()` last, over the health numbers. `wallPath()` is the outline of the arena's frame, asked for by the renderer.
 */
import type { FightLeagueView, FlField } from "@/lib/physics/modes/fightLeague";
import type { FightLeagueLabels, FlFrame } from "./frame";
import type { FlFxPainter } from "./fx";
import { TWO_PI } from "./sprites";

export class HouseFx {
  constructor(private readonly old: FlFxPainter) {}

  /** Once a drawn frame, before anything else (the old painter has begun its own): a new run or match starts the painter's memory over (`view.generation`, `view.matchSerial`). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
  }

  /** On the floor, under everything: the cracks, the wedges, an ability's closing ring and its large shape. */
  drawFloor(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawTelegraphs(ctx, fr, view);
  }

  /** The signs on a fighter that an ability leaves (held, slowed, shielded, about to strike), over the bodies. */
  drawSigns(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawArmed(ctx, fr, view);
  }

  /** The chips of the blows. */
  drawChips(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawParticleLayer(ctx, fr, view);
  }

  /** The damage number, in the first free place beside its victim and inside the arena. */
  drawNumbers(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, labels: FightLeagueLabels): void {
    this.old.drawEvents(ctx, fr, view, labels);
  }

  /**
   * Adds the arena's outline to the current path (a circle or a square, by `field.kind`), `half` world px from its middle: the
   * renderer strokes it as the frame and fills it as the ground. A wall struck a moment ago bends there. The caller has begun the
   * path. (For now: straight.)
   */
  wallPath(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, field: FlField, half: number): void {
    void fr;
    void view;
    if (field.kind === "circle") ctx.arc(field.cx, field.cy, half, 0, TWO_PI);
    else ctx.rect(field.cx - half, field.cy - half, 2 * half, 2 * half);
  }

  /**
   * The ability's name under the arena, with the caster's square: screen px, outside the world's transform, its middle at `box.cx`
   * on the baseline `box.y`, letters `box.px` high at most and no wider than `box.w`. The renderer of lane `frame` calls it from
   * `drawOverlay()` with the place of its layout; until then nobody does. (For now: nothing is drawn.)
   */
  drawAbilityWord(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, box: { cx: number; y: number; px: number; w: number }): void {
    void ctx;
    void fr;
    void view;
    void box;
  }
}
