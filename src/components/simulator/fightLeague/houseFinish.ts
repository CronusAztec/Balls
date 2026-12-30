/*
 * --- heavy-rules --- The first and the last two seconds of a fight in the house look (the theme "plate"): the view that settles and
 * the raised weapons of the opening; the cut across the last blow, the loser's halves, the close-up on the winner and its last
 * swing. While `fr.house` is on, under either rules.
 *
 * Owner: lane `frame` (the head's words and the verdict are its too, in the renderer, not here). The opening is done; the finish is
 * still today's drawing (`old`: the knocked-out fighter's ghosts).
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

/**
 * The first moments of a fight. The view starts `zoom` nearer and settles in `zoomMs`, about the arena's middle. Every weapon is drawn
 * raised (radians: `left` for the fighters in the left half, `right` for the others), pulls back by `back` over `backMs`, then comes down to the rules' angle
 * in `downMs` more. Paint alone: the balls are launched at FL2_LAUNCH_MS and the hit tests read the weapon's own angle throughout.
 */
export const FL_HOUSE_OPENING = { zoom: 0.2, zoomMs: 500, left: -1.35, right: -1.79, back: 0.3, backMs: 420, downMs: 240 } as const;

const TWO_PI = 2 * Math.PI;
const share = (t: number) => (t > 0 ? (t < 1 ? t : 1) : 0);
/** Fast, then settling (0–1). */
const settle = (t: number) => 1 - (1 - share(t)) ** 3;

/** How near the view is `openMs` into a match (1: as it stays). */
export function flHouseOpeningZoom(openMs: number): number {
  return openMs >= 0 ? 1 + FL_HOUSE_OPENING.zoom * (1 - settle(openMs / FL_HOUSE_OPENING.zoomMs)) : 1;
}

/** The angle a weapon is drawn at `openMs` into a match, whose rules hold it at `angle` (`left`: its fighter stands in the left half; `still`: raised, without the pull back). NaN once it is the rules'. */
export function flHouseOpeningAngle(openMs: number, angle: number, left: boolean, still = false): number {
  const o = FL_HOUSE_OPENING;
  if (!(openMs >= 0) || openMs >= o.backMs + o.downMs) return NaN;
  const up = (left ? o.left : o.right) + (still ? 0 : (left ? -1 : 1) * o.back * settle(openMs / o.backMs));
  let turn = (up - angle) % TWO_PI; // (down the shorter way round)
  if (turn > Math.PI) turn -= TWO_PI;
  else if (turn < -Math.PI) turn += TWO_PI;
  const down = share((openMs - o.backMs) / o.downMs);
  return angle + turn * (1 - down * down * (3 - 2 * down));
}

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
    const field = view.field;
    if (!field || view.matchOver) return;
    // the opening
    const zoom = fr.still ? 1 : flHouseOpeningZoom(fr.openMs);
    if (zoom > 1) {
      fr.zoomK = zoom;
      fr.zoomX = field.cx;
      fr.zoomY = field.cy;
    }
    for (const f of view.fighters) {
      const w = f.weapons[0];
      if (w && f.alive && f.slot < fr.pose.length) fr.pose[f.slot] = flHouseOpeningAngle(fr.openMs, w.angle, f.x < field.cx, fr.still);
    }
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
