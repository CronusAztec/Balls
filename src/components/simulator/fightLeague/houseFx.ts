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
 * - the blows: the ring `view.blows` (`view.blowSerial`, `FlBlow` of fightLeague.ts), under either rules: one entry a victim and
 *   step, with its size (`share` of the victim's full health: FL2_MEDIUM, FL2_HEAVY of fightLeagueRules2.ts), its striker, its
 *   place and direction, its time and whether it was the last (`ko` 2). The number, the chips, the wedges and the cracks read it, and
 *   so does the heavy rules' stop (`cameraCue()`, lane `frame`). Never EV_DAMAGE, which is the old looks' number: hits by one
 *   attacker within 150 ms grow it in place, its `t` and `value` with them, and its serial tells of none of it. The ring is longer
 *   than a heavy duel; a painter that shows a blow longer than that notes it as it comes;
 * - what else happens: the event ring `view.events` (`view.eventSerial`; EV_CAST, EV_HEAL, EV_BLINK, EV_SLAM …) with its times `e.t`;
 * - a body where no fighter stands (the flat copies behind a burst of speed or a blink): `this.bodies.drawBody()`, the look's own
 *   disc, mark and crest, and no second way to draw one;
 * - the colours: `fr.inks[slot]` of the striker and the victim (houseColour.ts);
 * - time: `fr.now` for what belongs to the fight. It all but stands still in a stop, so what must run through one reads
 *   `fr.heavyStopMs`; `fr.endMs` (≥ 0 from the last blow) lets the cracks go. No clock, no random number (a chip's place comes from
 *   the event's own numbers), nothing allocated a frame;
 * - `fr.still` (reduced motion): chips and wedges show as long but stand still, no wall bends.
 *
 * The abilities (section 5.7 of the design) are this painter's and houseProjectiles.ts', but for what is a weapon or a body itself:
 * the weapon of a giant hit and of a disarmed fighter is houseWeapons.ts', a transform's growth houseBodies.ts' (lane `fighters`).
 *
 * Order in a frame: `drawFloor()` first of all, `drawSigns()` over the bodies and under the shots, `drawChips()` over the shots,
 * `drawNumbers()` last, over the health numbers. `wallPath()` is the outline of the arena's frame, asked for by the renderer.
 */
import type { FightLeagueView, FlField } from "@/lib/physics/modes/fightLeague";
import type { FightLeagueLabels, FlFrame } from "./frame";
import type { FlFxPainter } from "./fx";
import type { HouseBodies } from "./houseBodies";
import { TWO_PI } from "./sprites";

export class HouseFx {
  constructor(
    private readonly old: FlFxPainter,
    /** The look's bodies: `drawBody()` draws a copy. */
    private readonly bodies: HouseBodies,
  ) {}

  /** Once a drawn frame, before anything else (the old painter has begun its own): a new run or match starts the painter's memory over (`view.generation`, `view.matchSerial`). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
    void this.bodies;
  }

  /** On the floor, under everything: the cracks, the wedges, an ability's closing ring and its large shape. */
  drawFloor(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawTelegraphs(ctx, fr, view);
  }

  /**
   * The signs on a fighter that an ability leaves, over the bodies, and the only place they are drawn: held, frozen, choked,
   * trapped or pinned; slowed; confused; invulnerable or reflecting; faster, stronger or healing; about to strike. (A disarmed
   * fighter's sign is its faint weapon, houseWeapons.ts.) For now this draws the last alone and today's bodies.ts draws the others
   * inside `drawFighter()` (`drawStatuses()`): lane `fighters` leaves them out of its own body, lane `hits` draws them all here, so
   * until both are merged a sign may be missing or stand twice.
   */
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
