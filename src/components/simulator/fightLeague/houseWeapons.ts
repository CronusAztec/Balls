/*
 * --- heavy-rules --- The fighters' weapons in the house look (the theme "plate"): every kind in two flat tones and three forms.
 * Drawn in place of weapons.ts while `fr.house` is on, under either rules.
 *
 * Owner: lane `fighters`. For now every method hands over to today's painter (`old`), so no picture moves; as a method gets its
 * own drawing it stops calling `old`, and the last one takes the constructor's argument out.
 *
 * What a method gets:
 * - `ctx` in world px under the view's zoom, clipped to the arena (as houseBodies.ts); (`x`, `y`) where the fighter is drawn. A
 *   method leaves the context as it found it;
 * - the weapon as the hit test has it: `f.weapons[i]` (its `spec`, `angle`, `spec.reach`, `spec.size`) times the fighter's factors –
 *   the reach × `f.reachK`, the width of what it swings × `f.sizeK`, what it throws × `f.shotK`. The drawn length is that reach
 *   exactly (but for a giant hit's, below). All three are 1 under the classic rules;
 * - what an ability does to it, drawn here and nowhere else: disarmed (`fr.now < f.disarmedUntil`) it stands at 35 % alpha; while a
 *   giant hit is loaded (`f.giantLeft > 0`, until the swing that lands it) it is drawn 1.6 times its size, reach and width, for
 *   the look alone: the hit test keeps the weapon's own;
 * - its form: `f.form` (1–3) and `f.formMs`, the simulation ms it last changed (−Infinity: never). The change takes FL2_FORM_MS
 *   (fightLeagueRules2.ts) of `fr.now`, one step under `fr.still`;
 * - the angle: `fr.pose[f.slot]` when it is a number (radians, the opening's raised weapon and the winner's last swing;
 *   houseFinish.ts writes it), else the weapon's own;
 * - its colours: `fr.inks[f.slot]` and `fr.grey[f.slot]`, as houseBodies.ts;
 * - a thing it holds that it will throw (a card, a dagger, a bomb): `fr.shot()`, so that the shot in the air (houseProjectiles.ts,
 *   lane `hits`) is the same object.
 * No clock, no random number, nothing allocated a frame.
 *
 * Order in a frame: `drawWeapons()` of every standing fighter under all bodies, `drawShields()` over them.
 */
import type { FightLeagueView, FlFighter } from "@/lib/physics/modes/fightLeague";
import type { FlFrame } from "./frame";
import type { FlWeaponsPainter } from "./weapons";

export class HouseWeapons {
  constructor(private readonly old: FlWeaponsPainter) {}

  /** Once a drawn frame, before anything else (the old painter has begun its own): sprites of another size or run are dropped here. */
  begin(fr: FlFrame, view: FightLeagueView): void {
    void fr;
    void view;
  }

  /** Every weapon `f` carries but its shield; the number of weapons drawn (`data-fl-weapons`, the smoke test). */
  drawWeapons(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, x: number, y: number): number {
    return this.old.drawWeapons(ctx, fr, view, f, x, y);
  }

  /** The shield `f` holds in front of it; the number drawn. */
  drawShields(ctx: CanvasRenderingContext2D, fr: FlFrame, view: FightLeagueView, f: FlFighter, x: number, y: number): number {
    void view;
    return this.old.drawShields(ctx, fr, f, x, y);
  }
}
