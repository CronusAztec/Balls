/**
 * --- fight-open --- What "Surprise me" deals under the heavy rules is a contest. Random deals of flDeal() (fightLeaguePanel.ts) that
 * the lists of fightLeagueOpen.ts changed are played headless beside the plain draw they replace (what the classic rules deal on
 * the same dice), in both arenas and on other seeds than the lists were measured on. In a file of its own, so that a change of
 * the panel plays these fights and not the whole balance gate.
 */
import { describe, expect, it } from "vitest";
import { flDeal, flFormatPatch } from "@/components/simulator/sections/fightLeaguePanel";
import { flOpenDuel } from "@/components/simulator/sections/fightLeagueOpen";
import { defaultSettings, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings } from "@/lib/simulation/finder";
import { breathe, probeRun, probeSettings } from "./flProbes";

const DEALS = 5;
const FIGHTS = 32;
const oneSided = (share: number) => share < 0.2 || share > 0.8;

/** Numbers between 0 and 1 from a seed. */
function dice(seed: number) {
  let n = seed;
  const roll = () => (n = (n * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) roll();
  return roll;
}

describe("the fights Surprise me deals", () => {
  for (const format of ["duel", "team"] as const)
    it(`are open contests where the plain draw is often one-sided: ${format}`, { timeout: 120_000 }, async () => {
      const page = { ...defaultSettings("fightLeague"), flRules: "heavy", flFighterA: "gerald", ...flFormatPatch(format, { flRules: "heavy" }) } as SimulatorSettings;
      const idsOf = (rules: "heavy" | "classic", seed: number) => {
        const s = { ...page, ...flDeal({ ...page, flRules: rules }, dice(seed)) };
        return [s.flFighterA, s.flFighterB, s.flFighterC, s.flFighterD].slice(0, format === "duel" ? 2 : 4);
      };
      let n = 0;
      const shareOf = async (ids: string[], arena: "square" | "circle") => {
        const { config, modeSettings } = probeSettings({ rules: "heavy", hp: page.flHp, timeCap: 60, match: page.flMatch, fighters: [...ids, "random", "random"].slice(0, 4), arena }, { ballRadius: page.ballRadius });
        let won = 0;
        for (let k = 0; k < FIGHTS; k++) {
          const v = probeRun(createEngineForSettings(config, "fightLeague", modeSettings, 91_000_003 + 101 * n++), 200_000);
          won += v.winnerTeam === 0 ? 1 : v.winnerTeam === 1 ? 0 : 0.5;
        }
        await breathe();
        return won / FIGHTS;
      };
      const lines: string[] = [];
      const plain: number[] = [];
      const dealt: number[] = [];
      for (let seed = 1; seed < 400 && dealt.length < 2 * DEALS; seed++) {
        const before = idsOf("classic", seed);
        const after = idsOf("heavy", seed);
        // (the same draw with another foe, or the same four parted another way)
        const changed = format === "duel" ? before[0] === after[0] && !flOpenDuel(before[0], before[1]) : [...before].sort().join() === [...after].sort().join() && before.join() !== after.join();
        if (!changed) continue;
        for (const arena of ["square", "circle"] as const) {
          plain.push(await shareOf(before, arena));
          dealt.push(await shareOf(after, arena));
          lines.push(`${before.join(" ")} ${Math.round(100 * plain[plain.length - 1])}% -> ${after.join(" ")} ${Math.round(100 * dealt[dealt.length - 1])}% (${arena})`);
        }
      }
      console.log(`${format}: the first side's share of ${FIGHTS}, the plain draw and the deal\n  ${lines.join("\n  ")}`);
      expect(dealt).toHaveLength(2 * DEALS);
      expect(dealt.filter(oneSided).length, lines.join(", ")).toBeLessThanOrEqual(1);
      expect(plain.filter(oneSided).length, lines.join(", ")).toBeGreaterThan(2);
    });
});
