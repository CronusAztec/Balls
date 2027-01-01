/**
 * --- heavy-rules --- The balance gate of Fight League's heavy rules (`flRules: "heavy"`), beside the classic one (tests/flBalance.ts),
 * at the duel's own size (140 health, ball size 12, a 60 s cap). Every fighter wins 25–75 % of its matches within its division,
 * a division's median fight lasts 10–18 s from the launch to the last blow and none reaches the clock; the nine famous pairs the
 * start look deals stay within 35–65 % from either slot, in a duel and in a best of 3 at its own 70 health a game. The factors it
 * judges (FL2_DAMAGE, FL2_PAIRS, FL2_SERIES_PAIRS) were tuned on other seeds.
 *
 * In two looks, so that it stays about as quick as a classic file and still judges no fighter on a handful of fights: a short
 * round robin first (four fights a pair, both arenas, both slot orders), then whoever left the tighter 30–70 % there plays each
 * foe 20 times more, and the band is judged on all its fights together. Of 144 fighters a perfect table would send one or
 * another out of 25–75 % by chance on the short look alone. The famous pairs do the same: 60 fights a slot order, 180 more for a
 * pair that left its band (of series 40 and 160). No fight is played over or left out.
 */
import { describe, expect, it } from "vitest";
import { FL2_SERIES_HP } from "@/lib/physics/modes/fightLeagueRules2";
import { FL_CONFERENCES, FL_DIVISION_LABELS, fightersOf } from "@/lib/physics/modes/fightLeagueRoster";
import { flDeal, flFormatPatch } from "@/components/simulator/sections/fightLeaguePanel"; // --- fight-open ---
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { breathe, median, probeRun, probeSettings } from "./flProbes";

/** (No seed of these was used to tune the factors.) */
const seedOf = (n: number) => 77_000_003 + 101 * n;
const FIRST = 4;
const MORE = 20;
const PAIR_FIRST = 60;
const PAIR_MORE = 180;
const SERIES_FIRST = 40;
const SERIES_MORE = 160;
const FEATURED = [["thor", "loki"], ["vader", "luke"], ["batman", "joker"], ["godzilla", "kingkong"], ["naruto", "sasuke"], ["cloud", "sephiroth"], ["superman", "batman"], ["hulk", "ironman"], ["spiderman", "venom"]] as const;
const percent = (x: number) => `${(100 * x).toFixed(0)}%`;

/** One heavy duel, or a series of them: slot 0's share of the win, its length from the launch to the last blow (s) and whether the clock ended it. */
function duel(a: string, b: string, seed: number, arena: "square" | "circle", { hp, bestOf } = { hp: 140, bestOf: 1 }) {
  const { config, modeSettings } = probeSettings({ rules: "heavy", hp, bestOf, timeCap: 60, match: "1v1", fighters: [a, b, "random", "random"], arena }, { ballRadius: 12 });
  const v = probeRun(createEngineForSettings(config, "fightLeague", modeSettings, seed), 200_000);
  expect([a, b, seed, v.finished, v.doubleKo]).toEqual([a, b, seed, true, false]);
  const side = bestOf > 1 ? v.show.winnerSide : v.winnerTeam;
  return { win: side === 0 ? 1 : side === 1 ? 0 : 0.5, sec: (v.finishMs - v.introMs) / 1000, byTime: v.byTime };
}

describe("fight league balance under the heavy rules (per division round robin, both arenas, both slot orders)", () => {
  for (const division of Object.values(FL_CONFERENCES).flat()) {
    it(`keeps every ${FL_DIVISION_LABELS[division]} fighter between 25 % and 75 % of its matches, the median fight 10–18 s`, { timeout: 120_000 }, async () => {
      const rows = fightersOf(division);
      const sec: number[] = [];
      let byTime = 0;
      let n = 0;
      /** `times` fights of fighter i against fighter j: what i won of them; `also` gets j's share of each. */
      const play = async (i: number, j: number, times: number, also: (win: number) => void) => {
        let won = 0;
        for (let k = 0; k < times; k++) {
          const swap = k % 2 === 1;
          const r = duel(rows[swap ? j : i].id, rows[swap ? i : j].id, seedOf(n++), k % 4 < 2 ? "square" : "circle");
          const win = swap ? 1 - r.win : r.win;
          won += win;
          also(1 - win);
          sec.push(r.sec);
          if (r.byTime) byTime++;
        }
        await breathe(); // (a turn of the event loop between pairs: the worker keeps answering its runner)
        return won;
      };
      const first = new Array<number>(rows.length).fill(0);
      for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) first[i] += await play(i, j, FIRST, (win) => (first[j] += win));
      const table: { id: string; name: string; rate: number; games: number }[] = [];
      for (let i = 0; i < rows.length; i++) {
        let games = FIRST * (rows.length - 1);
        let won = first[i];
        if (won / games < 0.3 || won / games > 0.7) {
          for (let j = 0; j < rows.length; j++) if (j !== i) won += await play(i, j, MORE, () => {});
          games += MORE * (rows.length - 1);
        }
        table.push({ id: rows[i].id, name: rows[i].name, rate: won / games, games });
      }
      const med = median(sec);
      console.log(`heavy win table ${FL_DIVISION_LABELS[division]} – median fight ${med.toFixed(1)} s, ${byTime}/${sec.length} at the cap\n  ${table.map((t) => `${t.name} ${percent(t.rate)}${t.games > FIRST * rows.length ? ` (${t.games})` : ""}`).join(", ")}`);
      expect(table.filter((t) => t.rate < 0.25 || t.rate > 0.75).map((t) => `${t.id} ${percent(t.rate)} of ${t.games}`)).toEqual([]);
      expect([division, med >= 10 && med <= 18, byTime]).toEqual([division, true, 0]);
    });
  }

  for (const { what, show, seeds, short, long } of [
    { what: "a duel", show: { hp: 140, bestOf: 1 }, seeds: 100_000, short: PAIR_FIRST, long: PAIR_MORE },
    { what: "a best of 3 at 70 health", show: { hp: FL2_SERIES_HP, bestOf: 3 }, seeds: 200_000, short: SERIES_FIRST, long: SERIES_MORE },
  ])
    it(`keeps the nine famous pairs within 35–65 % from either slot in ${what}`, { timeout: 120_000 }, async () => {
      const fails: string[] = [];
      const lines: string[] = [];
      let n = seeds;
      const outside = (x: number) => x < 0.35 || x > 0.65;
      for (const [a, b] of FEATURED) {
        // (the first name's wins, standing in slot 0 and in slot 1)
        const won = [0, 0];
        const play = async (times: number) => {
          for (const order of [0, 1]) {
            for (let k = 0; k < times; k++) {
              const r = duel(order ? b : a, order ? a : b, seedOf(n++), "square", show);
              won[order] += order ? 1 - r.win : r.win;
            }
            await breathe();
          }
        };
        let games = short;
        await play(short);
        if (won.some((w) => outside(w / games))) {
          await play(long);
          games += long;
        }
        lines.push(`${a} against ${b}: ${won.map((w) => percent(w / games)).join(" and ")} of ${games}`);
        if (won.some((w) => outside(w / games))) fails.push(lines[lines.length - 1]);
      }
      console.log(`heavy famous pairs in ${what} (the first name's share, from either slot)\n  ${lines.join("\n  ")}`);
      expect(fails).toEqual([]);
    });

  // --- fight-open --- "Surprise me": what it deals is a contest (fightLeagueOpen.ts; its lists were measured on other seeds)
  it("deals open contests from the panel's Surprise me, in a duel and in teams of two, in both arenas", { timeout: 120_000 }, async () => {
    const DEALS = 10;
    const FIGHTS = 24;
    const lines: string[] = [];
    const shares: number[] = [];
    let n = 300_000;
    for (const format of ["duel", "team"] as const)
      for (const arena of ["square", "circle"] as const) {
        const page = { ...defaultSettings("fightLeague"), flRules: "heavy", flFighterA: "gerald", ...flFormatPatch(format, { flRules: "heavy" }) } as SimulatorSettings;
        let roll = 1;
        const random = () => (roll = (roll * 48271) % 2147483647) / 2147483647;
        for (let i = 0; i < 20; i++) random();
        for (let i = 0; i < DEALS; i++) {
          const s = { ...page, ...flDeal(page, random) };
          const ids = format === "duel" ? [s.flFighterA, s.flFighterB] : [s.flFighterA, s.flFighterB, s.flFighterC, s.flFighterD];
          const { config, modeSettings } = probeSettings({ rules: "heavy", hp: s.flHp, timeCap: 60, match: s.flMatch, fighters: [...ids, "random", "random"].slice(0, 4), arena }, { ballRadius: s.ballRadius });
          let won = 0;
          for (let k = 0; k < FIGHTS; k++) {
            const v = probeRun(createEngineForSettings(config, "fightLeague", modeSettings, seedOf(n++)), 200_000);
            won += v.winnerTeam === 0 ? 1 : v.winnerTeam === 1 ? 0 : 0.5;
          }
          shares.push(won / FIGHTS);
          lines.push(`${ids.join(" ")} (${arena}) ${percent(won / FIGHTS)}`);
          await breathe();
        }
      }
    console.log(`heavy deals of Surprise me (the first side's share of ${FIGHTS})\n  ${lines.join("\n  ")}`);
    // (of random teams and pairs about one in six is one-sided; the lists leave a few teams that fit together better than their sum)
    expect(shares.filter((x) => x < 0.2 || x > 0.8).length, lines.join(", ")).toBeLessThanOrEqual(0.1 * shares.length);
  });
});
