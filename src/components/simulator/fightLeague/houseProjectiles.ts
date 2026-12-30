/*
 * --- heavy-rules --- What flies, burns, stands and walks in the arena in the house look (the theme "plate"): the shots, the beams,
 * the fire rings, the strikes, the walls, the summoned and the decoys. Drawn in place of projectiles.ts while `fr.house` is on,
 * under either rules.
 *
 * Owner: lane `hits`. For now every method hands over to today's painter (`old`), so no picture moves; as a method gets its own
 * drawing it stops calling `old`, and the last one takes the constructor's argument out.
 *
 * What a method gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts). A method leaves the context as it found it;
 * - a shot's size as the hit test has it: `p.r`, a beam's `b.width` (the rules' factors are already in them; `f.shotK` and `f.sizeK`
 *   of the owner say how much, for a shape drawn before it is thrown);
 * - the owner's colours: `fr.inks[slot]` (houseColour.ts);
 * - a summoned body: `this.bodies.drawBody()`, the look's own disc, mark and crest, without a number, and no second way to draw one. A
 *   decoy is an outline: a stroked circle of its radius `m.r`;
 * - time: `fr.now` (simulation ms) against the thing's own `born` and `until`. No clock, no random number, nothing allocated a frame;
 * - `fr.still` (reduced motion): a shape may turn with its flight, nothing pulses for show.
 *
 * Order in a frame: `drawUnder()` on the floor's marks and under the weapons, `drawShots()` over all bodies.
 */
import type { FightLeagueView } from "@/lib/physics/modes/fightLeague";
import type { FlFrame } from "./frame";
import type { HouseBodies } from "./houseBodies";
import type { FlProjectilesPainter } from "./projectiles";

export class HouseProjectiles {
  /**
   * One object of the look at (`x`, `y`) along `angle`, radius `pr`: a shot in the air, and the same thing while it orbits its owner
   * or lies in its hand. The renderer hands it to every painter as `fr.shot` while the look is on; the arguments are `fr.shot`'s.
   */
  readonly drawShape: FlFrame["shot"];

  constructor(
    private readonly old: FlProjectilesPainter,
    /** The look's bodies: `drawBody()` draws a summoned one. */
    private readonly bodies: HouseBodies,
  ) {
    this.drawShape = old.drawShape;
  }

  /** Once a drawn frame, before anything else (the old painter has begun its own). */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
    void this.bodies;
  }

  /** Fire rings, strikes, beams, summoned bodies and walls. */
  drawUnder(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.drawFireRings(ctx, fr, view);
    this.old.drawTasks(ctx, fr, view);
    this.old.drawBeams(ctx, fr, view);
    this.old.drawMinions(ctx, fr, view);
    this.old.drawWalls(ctx, fr, view);
  }

  /** Every shot in the air; the number drawn (`data-fl-shots`' picture side). */
  drawShots(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): number {
    return this.old.drawProjectiles(ctx, fr, view);
  }
}
