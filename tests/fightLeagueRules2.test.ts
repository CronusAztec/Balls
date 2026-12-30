import { describe, expect, it } from "vitest";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { FightLeagueMode, type FightLeagueSettings, type FightLeagueView, type FlFighter, fightLeagueSettingsOf, resolveFightLeagueSettings } from "@/lib/physics/modes/fightLeague";
import { FL2_STEPS } from "@/lib/physics/modes/fightLeagueRules2";
import type { PhysicsConfig } from "@/lib/physics/types";
import { defaultSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";

/*
 * --- heavy-rules --- How a fight plays under the heavy rules (`flRules: "heavy"`, fightLeagueRules2.ts): a hurt fighter's weapon
 * steps up at two thirds and at one third of its health and never goes back; blows are fewer and heavier; no fight ends with
 * both sides down; the last word belongs to the rules, not to a slot. The setting itself, the timing and the blows ring are in
 * fightLeagueRulesSetting.test.ts, the win shares in fightLeagueBalanceHeavy.test.ts.
 */

const STEP = 1000 / 60;
const WORLD = { width: 450, height: 450 };

/** A fight of the heavy rules at the duel's own size (140 health, ball 12), or with `rules: "classic"` the old one. */
function fight(fl: Partial<FightLeagueSettings> & { classic?: boolean } = {}, seed = 3, config: Partial<PhysicsConfig> = {}): { engine: PhysicsEngine; view: FightLeagueView } {
  const { classic, ...patch } = fl;
  const s = { ...defaultSettings("fightLeague"), ballRadius: 12 };
  const settings = resolveFightLeagueSettings({ ...fightLeagueSettingsOf(s), fighters: ["thor", "loki", "random", "random"], match: "1v1", hp: 140, ...(classic ? {} : { rules: "heavy" as const }), ...patch });
  const engine = createEngineForSettings({ ...physicsConfigOfSettings(s, WORLD), ...config }, "fightLeague", { ...modeSettingsOfSettings(s), fightLeague: settings }, seed);
  return { engine, view: engine.getFightLeagueView() };
}

function step(engine: PhysicsEngine, n = 1) {
  for (let i = 0; i < n; i++) {
    engine.update(STEP, 0);
    engine.consumeSoundEvents();
  }
}

/** The private rules the tests call by hand between two steps. */
type Rules = { hit(ctx: unknown, attacker: FlFighter, target: FlFighter, damage: number, dx: number, dy: number, kb: number, sound: string, opts: Record<string, unknown>): number; ctxRef: unknown };
const rulesOf = (engine: PhysicsEngine) => Object.values(engine as unknown as Record<string, unknown>).find((v): v is Rules => v instanceof FightLeagueMode) as Rules;
/** A blow of `base` (before every factor) from `a` on `b`; what it took. */
function strike(engine: PhysicsEngine, a: FlFighter, b: FlFighter, base: number, weapon = -1): number {
  const mode = rulesOf(engine);
  const before = b.hp;
  mode.hit(mode.ctxRef, a, b, base, 1, 0, 0, "blunt", { ignoreIframes: true, unblockable: true, weapon });
  return before - b.hp;
}
/** Takes `share` of its full health from `b`, exactly. */
const hurt = (engine: PhysicsEngine, a: FlFighter, b: FlFighter, share: number) => {
  const probe = strike(engine, a, b, 1e-6);
  strike(engine, a, b, (share * b.maxHp * 1e-6) / probe);
};
const formOf = (f: FlFighter) => [f.form, f.reachK, f.sizeK / FL2_STEPS[0].size, f.shotK / FL2_STEPS[0].size];

describe("heavy rules: the weapon grows", () => {
  it("steps up at two thirds and at one third of the health, on the blow, and never goes back", () => {
    const { engine, view } = fight();
    step(engine, 6); // (before the launch nobody strikes: every blow here is the test's)
    const [a, b] = view.fighters;
    const [size, shot] = [b.sizeK, b.shotK];
    const at = (n: 0 | 1 | 2) => [n + 1, FL2_STEPS[n].reach, size * FL2_STEPS[n].size, shot * FL2_STEPS[n].size];
    const now = () => [b.form, b.reachK, b.sizeK, b.shotK];
    expect([now(), b.formMs]).toEqual([at(0), -Infinity]);
    hurt(engine, a, b, 0.32);
    expect([now(), b.formMs]).toEqual([at(0), -Infinity]);
    hurt(engine, a, b, 0.02); // 0.66 left
    expect([now(), b.formMs]).toEqual([at(1), view.timeMs]);
    const first = b.formMs;
    step(engine, 3);
    hurt(engine, a, b, 0.2);
    expect([now(), b.formMs]).toEqual([at(1), first]); // (the same step: no second change)
    hurt(engine, a, b, 0.2); // 0.26 left
    expect([now(), b.formMs]).toEqual([at(2), view.timeMs]);
    expect(b.formMs).toBeGreaterThan(first);
    // a heal does not take it back, nor does the next blow of a healed fighter
    b.healRate = 10_000;
    b.healUntil = Infinity;
    step(engine, 4);
    expect(b.hp).toBe(b.maxHp);
    expect(now()).toEqual(at(2));
    hurt(engine, a, b, 0.1);
    expect(now()).toEqual(at(2));
    // the one who struck is whole and unchanged
    expect([a.form, a.formMs, a.reachK]).toEqual([1, -Infinity, 1]);
  });

  it("goes two steps in one heavy blow, and a fighter that falls keeps the weapon it fell with", () => {
    const { engine, view } = fight();
    step(engine, 6);
    const [a, b] = view.fighters;
    hurt(engine, a, b, 0.7);
    expect([b.form, b.formMs]).toEqual([3, view.timeMs]);
    const other = fight();
    step(other.engine, 6);
    const [c, d] = other.view.fighters;
    strike(other.engine, c, d, 10_000);
    step(other.engine);
    expect([d.alive, d.form, d.formMs]).toEqual([false, 1, -Infinity]);
  });

  it("makes a blow heavier: weapon and ability by their own steps", () => {
    const { engine, view } = fight({ hp: 100_000 });
    step(engine, 6);
    const [a, b] = view.fighters;
    const weapon: number[] = [];
    const ability: number[] = [];
    for (const share of [0, 0.4, 0.3]) {
      if (share > 0) hurt(engine, b, a, share);
      weapon.push(strike(engine, a, b, 1, 0));
      ability.push(strike(engine, a, b, 1));
    }
    expect(a.form).toBe(3);
    for (let n = 0; n < 3; n++) {
      expect(weapon[n] / weapon[0]).toBeCloseTo(FL2_STEPS[n].weapon, 6);
      expect(ability[n] / ability[0]).toBeCloseTo(FL2_STEPS[n].ability, 6);
    }
  });

  it("strikes as far and as wide as the view says: the hit test's own shapes are reach x reachK and size x sizeK", { timeout: 60_000 }, () => {
    for (const [id, kind] of [["yasuo", "sword"], ["thor", "hammer"], ["scorpion", "chain"], ["joker", "cards"], ["godzilla", "tail"]] as const) {
      const { engine, view } = fight({ fighters: [id, "gerald", "random", "random"], hp: 5000, timeCap: 0, cast: [0.05, 0.05, 1, 1] });
      step(engine, 40);
      const [f, foe] = view.fighters;
      const w = f.weapons.find((x) => x.spec.kind === kind);
      if (!w) throw new Error(`${id} has no ${kind}`);
      for (let n = 0; n < 3; n++) {
        if (n > 0) hurt(engine, foe, f, 0.34);
        expect([id, f.form]).toEqual([id, n + 1]);
        let checked = 0;
        for (let i = 0; i < 900 && checked < 5; i++) {
          step(engine);
          if (w.shapesMs !== view.timeMs) continue;
          // (the shape is from the step's last sub-step, a hair from where the ball ends the step: its own start is the hand)
          const s = w.shapes[0];
          const reach = Math.hypot(s.bx - f.x, s.by - f.y) / f.r;
          const past = kind === "cards" ? w.spec.reach * f.reachK : 1 + w.spec.reach * f.reachK;
          expect(Math.abs(reach - past), `${id} form ${n + 1}: ${reach} against ${past}`).toBeLessThan(0.12);
          expect(s.half / f.r).toBeCloseTo((kind === "sword" || kind === "tail" ? 0.5 : 1) * w.spec.size * f.sizeK, 6);
          checked++;
        }
        expect([id, n, checked]).toEqual([id, n, 5]);
      }
    }
  });

  it("starts over with every match: the next game of a series, a restart, and a boss by the health it brings", { timeout: 60_000 }, () => {
    const { engine, view } = fight({ bestOf: 3, hp: 60 });
    const fresh = formOf(view.fighters[0]);
    const serial = view.matchSerial;
    while (view.matchSerial === serial && view.timeMs < 60_000) step(engine);
    expect(view.matchSerial).toBe(serial + 1);
    for (const f of view.fighters) expect([formOf(f), f.formMs]).toEqual([fresh, -Infinity]);
    while (!view.fighters.some((f) => f.form > 1) && view.timeMs < 90_000) step(engine);
    expect(view.fighters.some((f) => f.form > 1)).toBe(true);
    engine.initFightLeague();
    for (const f of view.fighters) expect([formOf(f), f.formMs]).toEqual([fresh, -Infinity]);
    const boss = fight({ match: "boss", bossWaves: 3, bossHeal: 0, fighters: ["godzilla", "random", "random", "random"] }, 4, { forcedWinner: 0 });
    while (boss.view.show.wave < 2 && boss.view.timeMs < 120_000) step(boss.engine);
    const [b, challenger] = boss.view.fighters;
    expect([boss.view.show.wave, b.boss, challenger.form]).toEqual([2, true, 1]);
    const share = b.hp / b.maxHp;
    expect(b.form).toBe(share <= 1 / 3 ? 3 : share <= 2 / 3 ? 2 : 1);
    expect(b.formMs).toBe(-Infinity);
  });

  it("leaves a classic fight alone: form 1 and factors of 1 to the end", () => {
    const { engine, view } = fight({ classic: true });
    while (!view.finished && view.timeMs < 70_000) step(engine);
    expect([view.rules, view.finished]).toEqual(["classic", true]);
    for (const f of view.fighters) expect([f.form, f.formMs, f.reachK, f.sizeK, f.shotK]).toEqual([1, -Infinity, 1, 1, 1]);
  });
});
