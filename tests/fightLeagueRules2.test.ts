import { describe, expect, it } from "vitest";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { FightLeagueMode, type FightLeagueSettings, type FightLeagueView, type FlFighter, fightLeagueSettingsOf, resolveFightLeagueSettings } from "@/lib/physics/modes/fightLeague";
import { FL2_ABILITY_DAMAGE_K, FL2_ATTACK_K, FL2_CONTROL_K, FL2_DAMAGE_K, FL2_SHOT_K, FL2_STEPS, FL2_WEAPON_DAMAGE_K, FL2_WIDTH_K } from "@/lib/physics/modes/fightLeagueRules2";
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
const formOf = (f: FlFighter) => [f.form, f.reachK, f.sizeK, f.shotK];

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

describe("heavy rules: fewer, heavier blows", () => {
  /** The same fighters under both rules, stepped to just before the launch. */
  const both = (fl: Partial<FightLeagueSettings> = {}) => [false, true].map((classic) => {
    const game = fight({ ...fl, classic });
    step(game.engine, 6);
    return game;
  });

  it("halves the attack rate and doubles a weapon's hit, with half as much again for an ability, all of it x 0.75", () => {
    const [heavy, classic] = both({ hp: 100_000 });
    const [a, b] = heavy.view.fighters;
    const [c, d] = classic.view.fighters;
    expect([a.attack / c.attack, b.attack / d.attack]).toEqual([FL2_ATTACK_K, FL2_ATTACK_K]);
    // (the fighter's own factor is apart: `damage`)
    const own = a.damage / c.damage;
    expect(strike(heavy.engine, a, b, 1, 0) / own / strike(classic.engine, c, d, 1, 0)).toBeCloseTo(FL2_DAMAGE_K * FL2_WEAPON_DAMAGE_K, 6);
    expect(strike(heavy.engine, a, b, 1) / own / strike(classic.engine, c, d, 1)).toBeCloseTo(FL2_DAMAGE_K * FL2_ABILITY_DAMAGE_K, 6);
  });

  it("swings wider and throws bigger from the start: sizeK 1.3 and shotK 1.6, on the shot itself too", { timeout: 60_000 }, () => {
    const [heavy, classic] = both({ fighters: ["arthurmorgan", "thor", "random", "random"], timeCap: 0 });
    expect(heavy.view.fighters.map(formOf)).toEqual([[1, 1, FL2_WIDTH_K, FL2_SHOT_K], [1, 1, FL2_WIDTH_K, FL2_SHOT_K]]);
    expect(classic.view.fighters.map(formOf)).toEqual([[1, 1, 1, 1], [1, 1, 1, 1]]);
    for (const { engine, view } of [heavy, classic]) {
      const [gun, thor] = view.fighters;
      for (const f of [gun, thor]) f.invulnUntil = Infinity; // (nobody is hurt: form 1 to the end)
      const radius = (slot: number) => view.projectiles.find((p) => p.active && p.owner === slot && p.weapon === 0)?.r ?? 0;
      const seen = [0, 0];
      for (let i = 0; i < 1200 && !(seen[0] > 0 && seen[1] > 0); i++) {
        step(engine);
        for (const slot of [0, 1]) seen[slot] ||= radius(slot);
      }
      expect(seen[0]).toBeCloseTo(Math.max(1.5, gun.weapons[0].spec.size * gun.r * gun.shotK), 6);
      // the thrown hammer is as big in the air as in the hand (0.9 of its head, as it always was)
      expect(seen[1]).toBeCloseTo(0.9 * thor.weapons[0].spec.size * thor.r * thor.sizeK, 6);
    }
  });

  it("holds a fighter for six tenths of the time: a freeze, a choke and a trap", () => {
    type Control = Rules & { castEffect(ctx: unknown, f: FlFighter, e: Record<string, unknown>, now: number): void };
    const held = both({ hp: 100_000 }).map(({ engine, view }) => {
      const mode = rulesOf(engine) as Control;
      const [a, b] = view.fighters;
      const cast = (e: Record<string, unknown>) => {
        b.ccImmuneUntil = -Infinity;
        mode.castEffect(mode.ctxRef, a, e, view.timeMs);
      };
      cast({ p: "freezeAll", dur: 1.5 });
      const freeze = b.frozenUntil - view.timeMs;
      cast({ p: "choke", dur: 1, damage: 1, at: "start" });
      const choke = b.heldUntil - view.timeMs;
      // a trap snaps on whoever stands on it once the fight runs
      b.frozenUntil = -Infinity;
      b.heldBy = -1;
      b.heldUntil = -Infinity;
      cast({ p: "trap", n: 1, damage: 1, hold: 2, dur: 8 });
      const trap = view.minions.find((m) => m.active && m.trap);
      if (!trap) throw new Error("no trap");
      a.cast = b.cast = 0;
      for (let i = 0; i < 240 && b.heldBy < 0; i++) {
        trap.x = b.x;
        trap.y = b.y;
        b.ccImmuneUntil = -Infinity;
        step(engine);
      }
      return [freeze, choke, Math.round((b.heldUntil - view.timeMs) / 10) / 100];
    });
    expect(held[1]).toEqual([1500, 1000, 2]);
    expect(held[0][0]).toBeCloseTo(1500 * FL2_CONTROL_K, 6);
    expect(held[0][1]).toBeCloseTo(1000 * FL2_CONTROL_K, 6);
    expect(held[0][2]).toBeCloseTo(2 * FL2_CONTROL_K, 1);
  });

  it("keeps a chain's momentum at the slower rate: its blow is the weapon's, not the floor of the scale", () => {
    // Kratos' chain swings at half the rate; the head at its own speed deals its plain damage under either rules
    const factors: number[] = [];
    for (const { engine, view } of both({ fighters: ["kratos", "gerald", "random", "random"], hp: 5000, cast: [0.05, 0.05, 1, 1] })) {
      const mode = rulesOf(engine) as unknown as { queueMelee(...args: unknown[]): void };
      const chain = view.fighters[0].weapons.find((w) => w.spec.kind === "chain");
      if (!chain) throw new Error("no chain");
      const queue = mode.queueMelee.bind(mode);
      let factor = 0;
      mode.queueMelee = (...args: unknown[]) => {
        if (args[3] === chain) factor ||= (args[4] as number) / chain.spec.damage;
        queue(...args);
      };
      for (let i = 0; i < 1800 && factor === 0; i++) step(engine);
      factors.push(factor);
    }
    expect(factors[1]).toBeGreaterThan(0);
    expect(factors[0]).toBeCloseTo(factors[1], 6);
  });
});
