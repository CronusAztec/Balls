/*
 * --- heavy-rules --- The first and the last two seconds of a fight in the house look (the theme "plate"): the view that settles and
 * the raised weapons of the opening; the cut across the last blow, the loser's halves, the close-up on the winner and its last
 * swing. While `fr.house` is on, under either rules.
 *
 * Owner: lane `frame` (the head's words and the verdict are its too, in the renderer, not here). For now `pose()` changes nothing
 * and the drawing is today's (`old`: the knocked-out fighter's ghosts), so no picture moves.
 *
 * What it gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts). A method leaves the context as it found it;
 * - the opening's clock `fr.openMs` (0 at the first frame of a match) and the finish's `fr.endMs` (−1 before the verdict, then ms
 *   since the last blow: real time through the stop where the camera ran one, else the simulation's; frame.ts says when). No other
 *   clock and no random number: one view and one `fr.endMs` give one picture, also when the simulation stands still;
 * - `fr.still` (reduced motion): no opening zoom, no close-up, no swing; the cut a still shape, then the halves apart;
 * - the end: `view.matchOver`, `view.finished` (false between two matches of a show), `view.winnerTeam` (−1 a draw), `view.byTime`,
 *   and EV_KO of the event ring for a fighter that fell earlier in a fight of more than two (its own time, on `fr.now`).
 *
 * What it writes, in `pose()` alone, for the other painters: the view's zoom `fr.zoomK`, `fr.zoomX`, `fr.zoomY` (the frame and the
 * bars do not follow it), the weapons' angles `fr.pose[slot]` (NaN: the rules'), a fighter's way to grey `fr.grey[slot]` (0–1) and,
 * for the winners at the end, where they are drawn (`fr.dx[slot]`, `fr.dy[slot]`).
 */
import type { FightLeagueView } from "@/lib/physics/modes/fightLeague";
import type { FlBodiesPainter } from "./bodies";
import type { FlFrame } from "./frame";
import type { FlFxPainter } from "./fx";
import type { HouseBodies } from "./houseBodies";

export class HouseFinish {
  constructor(
    private readonly old: { fx: FlFxPainter; bodies: FlBodiesPainter },
    /** The look's bodies: `drawBody()` draws a half. */
    private readonly bodies: HouseBodies,
  ) {}

  /**
   * On every entry of a frame, after `fr.endMs` is known and before anything is drawn – also when only the page's real clock moved
   * on, so it sets its values outright and never adds to them. `fr.pose` is all NaN and `fr.grey` all 0 when it is called; the zoom
   * and `fr.dx`, `fr.dy` hold the fight's own.
   */
  pose(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
  }

  /** Over the floor and the tails, under all weapons and bodies: the cut and the halves of the fallen. */
  drawUnder(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    void ctx;
    void fr;
    void view;
    void this.bodies;
  }

  /** Over the bodies and the shots, under the chips and the numbers. */
  drawOver(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView): void {
    this.old.fx.drawKoGhosts(ctx, fr, view, this.old.bodies);
    this.old.fx.drawFinale(ctx, fr, view);
  }
}
