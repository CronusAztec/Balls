import { describe, expect, it } from "vitest";
import { modeSettingsOfSettings, physicsConfigOfSettings } from "@/lib/bot/finderRequest";
import type { PhysicsEngine } from "@/lib/physics/engine";
import { FightLeagueMode, type FightLeagueSettings, type FightLeagueView, type FlFighter, fightLeagueSettingsOf, resolveFightLeagueSettings } from "@/lib/physics/modes/fightLeague";
import { FL2_ABILITY_DAMAGE_K, FL2_ATTACK_K, FL2_CONTROL_K, FL2_DAMAGE_K, FL2_PAIRS, FL2_SERIES_HP, FL2_SERIES_PAIRS, FL2_SHOT_K, FL2_STEPS, FL2_WEAPON_DAMAGE_K, FL2_WIDTH_K, flRules2Damage, flRules2PairK } from "@/lib/physics/modes/fightLeagueRules2";
import { FL_ROSTER } from "@/lib/physics/modes/fightLeagueRoster";
import { FL_BOSS } from "@/lib/physics/modes/fightLeagueShow";
import type { PhysicsConfig } from "@/lib/physics/types";
import { defaultSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { outcomeContextOfSettings } from "@/lib/simulation/outcomeContext";
import { availableOutcomes } from "@/lib/simulation/outcomes";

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
function strike(engine: PhysicsEngine, a: FlFighter, b: FlFighter, base: number, weapon = -1, opts: Record<string, unknown> = {}): number {
  const mode = rulesOf(engine);
  const before = b.hp;
  mode.hit(mode.ctxRef, a, b, base, 1, 0, 0, "blunt", { ignoreIframes: true, unblockable: true, weapon, ...opts });
  return before - b.hp;
}
/** A shot of `a` that was in the air already: it lands on `b` also when `a` fell in the meantime (nothing else of a fallen fighter does). */
const shot = (engine: PhysicsEngine, a: FlFighter, b: FlFighter, base: number) => strike(engine, a, b, base, -1, { projectile: engine.getFightLeagueView().projectiles[0] });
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

describe("heavy rules: somebody always wins", () => {
  /** Lets the pair strike each other down in one step: A fells B, and the shot of B that was already on its way lands after. */
  const trade = (engine: PhysicsEngine, view: FightLeagueView, first: number, second: number) => {
    strike(engine, view.fighters[first], view.fighters[second], 10_000);
    shot(engine, view.fighters[second], view.fighters[first], 10_000);
    step(engine);
  };

  it("never both: the side that struck first keeps its last point and wins, from either slot", () => {
    for (const [first, second] of [[0, 1], [1, 0]]) {
      const { engine, view } = fight();
      step(engine, 6);
      trade(engine, view, first, second);
      expect([view.fighters[first].hp, view.fighters[second].alive]).toEqual([1, false]);
      expect([view.doubleKo, view.winnerTeam, view.rigAbsorbed]).toEqual([false, first, 0]);
      const classic = fight({ classic: true });
      step(classic.engine, 6);
      trade(classic.engine, classic.view, first, second);
      expect([classic.view.doubleKo, classic.view.winnerTeam]).toEqual([true, -1]);
    }
  });

  it("keeps what is left when that is less than a point, and spares nobody while a foe still stands", () => {
    const { engine, view } = fight();
    step(engine, 6);
    const [a, b] = view.fighters;
    a.hp = 0.4;
    strike(engine, a, b, 10_000);
    shot(engine, b, a, 10_000);
    expect(a.hp).toBe(0.4);
    // four ways: the last two fall together, the others are down already – and while a third stands, both may fall
    const four = fight({ match: "ffa4", fighters: ["thor", "loki", "hulk", "ironman"], hp: 170 });
    step(four.engine, 6);
    const f = four.view.fighters;
    strike(four.engine, f[0], f[1], 10_000);
    strike(four.engine, f[2], f[0], 10_000);
    expect([f[0].hp > 0, f[1].hp > 0]).toEqual([false, false]);
    step(four.engine);
    strike(four.engine, f[2], f[3], 10_000);
    shot(four.engine, f[3], f[2], 10_000);
    expect([f[2].hp, f[3].hp > 0]).toEqual([1, false]);
    step(four.engine);
    expect([four.view.winnerTeam, four.view.doubleKo]).toEqual([2, false]);
    // teams: a fighter whose partner stands falls as any other
    const teams = fight({ match: "2v2", fighters: ["thor", "loki", "hulk", "ironman"], hp: 170 });
    step(teams.engine, 6);
    const t = teams.view.fighters;
    strike(teams.engine, t[0], t[2], 10_000);
    strike(teams.engine, t[1], t[3], 10_000);
    shot(teams.engine, t[2], t[0], 10_000);
    expect(t[0].hp).toBeLessThanOrEqual(0);
    shot(teams.engine, t[3], t[1], 10_000);
    expect(t[1].hp).toBe(1);
  });

  it("offers neither a double KO nor an upset in Find, and the rest as before", () => {
    const s = defaultSettings("fightLeague");
    const classic = availableOutcomes("fightLeague", outcomeContextOfSettings(s));
    const heavy = availableOutcomes("fightLeague", outcomeContextOfSettings({ ...s, flRules: "heavy" }));
    expect(classic).toEqual(expect.arrayContaining(["double-ko", "upset"]));
    expect(heavy).toEqual(classic.filter((o) => o !== "double-ko" && o !== "upset"));
    // (a mode that is no fight never reads the setting; a classic fight's context is the very one it was)
    expect(outcomeContextOfSettings({ ...defaultSettings("classic"), flRules: "heavy" })).not.toHaveProperty("flHeavy");
    expect(outcomeContextOfSettings(s)).not.toHaveProperty("flHeavy");
  });

  it("shows no win chance and names no upset: the ratings are the classic rules'", () => {
    expect(fight({ odds: true, classic: true }).view.story.oddsShown).toBe(true);
    const { engine, view } = fight({ odds: true });
    expect(view.story.oddsShown).toBe(false);
    while (!view.finished && view.timeMs < 70_000) step(engine);
    expect([view.finished, view.story.upset]).toEqual([true, false]);
  });

  it("tells the picture how far a forced winner's balancing makes a weapon reach, and 1 without one", () => {
    const plain = fight({}, 2);
    const rigged = fight({}, 2, { forcedWinner: 1 });
    step(plain.engine, 60);
    step(rigged.engine, 60);
    for (const f of plain.view.fighters) expect(f.rigReach).toBe(1);
    for (const f of rigged.view.fighters) {
      if (f.team === 1) expect(f.rigReach).toBeGreaterThan(1);
      else expect(f.rigReach).toBeLessThan(1);
      expect(f.rigReach).toBeGreaterThanOrEqual(0.88);
      expect(f.rigReach).toBeLessThanOrEqual(1.16);
    }
  });

  it("keeps the forced winner's word: every side, in a duel, teams, four ways, a series, a bracket and a boss run", { timeout: 120_000 }, () => {
    const formats: { fl: Partial<FightLeagueSettings>; sides: number }[] = [
      { fl: { fighters: ["mario", "sonic", "random", "random"] }, sides: 2 },
      { fl: { match: "2v2", hp: 170 }, sides: 2 },
      { fl: { match: "ffa4", hp: 170 }, sides: 4 },
      { fl: { bestOf: 3, hp: 70 }, sides: 2 },
      { fl: { match: "bracket", bracketSize: 4, hp: 40, fighters: ["thor", "loki", "hulk", "ironman"] }, sides: 4 },
      { fl: { match: "boss", bossWaves: 3, hp: 60 }, sides: 2 },
    ];
    for (const { fl, sides } of formats)
      for (let side = 0; side < sides; side++)
        for (let seed = 1; seed <= 4; seed++) {
          const { engine, view } = fight(fl, seed, { forcedWinner: side });
          while (!view.finished && view.timeMs < 150_000) step(engine);
          // (a show's winner is its own: a bracket's champion by the slot it was entered from, a boss run's 0 the boss, 1 the challengers)
          const { kind, entrants, champion, winnerSide } = view.show;
          const won = kind === "bracket" ? [entrants[champion]?.slot, winnerSide] : kind === "boss" ? [champion, winnerSide] : [view.winnerTeam, winnerSide];
          expect([fl.match ?? "1v1", fl.bestOf ?? 1, side, seed, view.finished, ...won, view.doubleKo]).toEqual([fl.match ?? "1v1", fl.bestOf ?? 1, side, seed, true, side, side, false]);
        }
  });
});

describe("heavy rules: the damage factors", () => {
  const getFighter = (id: string) => FL_ROSTER.find((r) => r.id === id);
  const damageOf = (fl: Parameters<typeof fight>[0]) => Object.fromEntries(fight(fl).view.fighters.map((f) => [f.row.id, f.damage]));
  const plain = (id: string) => (getFighter(id)?.stats.damage ?? 0) * flRules2Damage(id);

  it("give the famous pairs their own k in a duel of exactly these two, whichever slot either stands in", () => {
    for (const [pair, k] of Object.entries(FL2_PAIRS)) {
      const [a, b] = pair.split("|");
      expect([pair, getFighter(a)?.id, getFighter(b)?.id, Object.prototype.hasOwnProperty.call(FL2_PAIRS, `${b}|${a}`)]).toEqual([pair, a, b, false]);
      expect([flRules2PairK(a, b), flRules2PairK(b, a)]).toEqual([k, 1 / k]);
      for (const fighters of [[a, b, "random", "random"], [b, a, "random", "random"]]) {
        const got = damageOf({ fighters });
        expect(got[a] / plain(a), pair).toBeCloseTo(k, 9);
        expect(got[b] / plain(b), pair).toBeCloseTo(1 / k, 9);
      }
    }
    for (const [a, b] of [["thor", "luke"], ["gerald", "thor"], ["thor", "thor"], ["constructor", ""]]) expect([a, b, flRules2PairK(a, b)]).toEqual([a, b, 1]);
  });

  it("give the same pairs a row of their own at a series' 70 health, and at no other", () => {
    expect(Object.keys(FL2_SERIES_PAIRS).filter((pair) => pair !== "hulk|ironman")).toEqual(Object.keys(FL2_PAIRS));
    for (const [pair, [first, second]] of Object.entries(FL2_SERIES_PAIRS)) {
      const [a, b] = pair.split("|");
      for (const fighters of [[a, b, "random", "random"], [b, a, "random", "random"]])
        for (const bestOf of [1, 3]) {
          const got = damageOf({ fighters, bestOf, hp: FL2_SERIES_HP });
          expect(got[a] / plain(a), pair).toBeCloseTo(first, 9);
          expect(got[b] / plain(b), pair).toBeCloseTo(second, 9);
        }
      for (const hp of [69, 71, 140]) expect([flRules2PairK(a, b, hp), flRules2PairK(b, a, hp)]).toEqual([flRules2PairK(a, b), flRules2PairK(b, a)]);
      const long = damageOf({ fighters: [a, b, "random", "random"], bestOf: 3 });
      expect(long[a] / plain(a), pair).toBeCloseTo(flRules2PairK(a, b), 9);
    }
    expect(flRules2PairK("thor", "luke", FL2_SERIES_HP)).toBe(1);
  });

  it("leave the pair's k out of teams, free-for-alls and boss fights, and every factor out of the classic rules", () => {
    for (const match of ["2v2", "ffa4", "boss"] as const) {
      const got = damageOf({ match, fighters: ["cloud", "gerald", "sephiroth", "sephiroth", "random", "random"] });
      expect(got.cloud / plain("cloud") / (match === "boss" ? FL_BOSS.damage : 1), match).toBeCloseTo(1, 9);
    }
    const classic = damageOf({ classic: true, fighters: ["cloud", "sephiroth", "random", "random"] });
    for (const id of ["cloud", "sephiroth"]) expect(classic[id]).toBe(getFighter(id)?.stats.damage);
  });

  it("stay out of a visitor's own handicap, which multiplies them", () => {
    const { view } = fight({ fighters: ["cloud", "sephiroth", "random", "random"], damage: [1.5, 1, 1, 1] });
    expect(view.fighters[0].hcDamage).toBe(1.5);
    expect(view.fighters[0].damage).toBeCloseTo(1.5 * plain("cloud") * flRules2PairK("cloud", "sephiroth"), 9);
    expect(fight({ fighters: ["cloud", "sephiroth", "random", "random"] }).view.fighters.map((f) => f.hcDamage)).toEqual([1, 1]);
  });
});

/** The results of six heavy fights, taken when the factors were tuned (the last one, a series at 70 health, when its pairs got their own row): [winner's side, the last blow (ms), hits, each fighter's health left]. */
const RECORD: number[][] = [
  [1, 12417, 17, 0, 8.571345],
  [0, 15150, 16, 20.442983, 0],
  [1, 19617, 19, 0, 0.678684],
  [1, 19650, 31, 0, 7.543802],
  [1, 10850, 38, 0, 0, 40.68779, 12.159926],
  [1, 29650, 27, 0, 35.584143],
];

describe("heavy rules: a fight replays", () => {
  /** What a fight came to: the winner, the last blow's time, the hits, and both healths to six digits. */
  const result = (fighters: string[], seed: number, fl: Partial<FightLeagueSettings> = {}) => {
    const { engine, view } = fight({ fighters: [...fighters, "random", "random"].slice(0, 4), ...fl }, seed);
    while (!view.finished && view.timeMs < 150_000) step(engine);
    return [view.winnerTeam, Math.round(view.finishMs), view.hits, ...view.fighters.map((f) => +Math.max(0, f.hp).toFixed(6))];
  };

  it("the same seed is the same fight, another seed another one", () => {
    for (const pair of [["thor", "loki"], ["vader", "luke"], ["godzilla", "kingkong"]]) {
      expect(result(pair, 5)).toEqual(result(pair, 5));
      expect(result(pair, 5)).not.toEqual(result(pair, 6));
    }
  });

  it("plays the results on record: a change of the heavy rules or their factors shows here first", () => {
    const got = [result(["thor", "loki"], 1), result(["vader", "luke"], 2), result(["scorpion", "subzero"], 3), result(["mario", "sonic"], 4), result(["thor", "loki", "hulk", "ironman"], 5, { match: "2v2", hp: 170 }), result(["batman", "joker"], 6, { bestOf: 3, hp: 70 })];
    expect(got).toEqual(RECORD);
  });
});
