/**
 * --- heavy-rules --- Fight League's fighters in the house look (the theme "plate"): their colours (houseColour.ts), their bodies
 * (houseBodies.ts) and their weapons (houseWeapons.ts). Pure painters: every test draws into the recording canvas and measures
 * what was drawn.
 */
import { describe, expect, it } from "vitest";
import { CLIP } from "@/lib/clipLook";
import { FL_ROSTER, type FlFighterRow } from "@/lib/physics/modes/fightLeagueRoster";
import { FL_INK_GAP, colourGap, fillHouseInks, matchColours, mixColour, pigment, secondColour, type FlHouseInk, type FlHouseRow } from "@/components/simulator/fightLeague/houseColour";

const row = (id: string): FlFighterRow => FL_ROSTER.find((r) => r.id === id)!;
/** The clip's own pigments: what a fighter wears only when none of its own colours works. */
const SET = [CLIP.vermilion, CLIP.cobalt, CLIP.amber, CLIP.viridian, CLIP.violet, CLIP.rose, CLIP.teal] as string[];
/** The smallest gap between any two of `colours`. */
const nearest = (colours: readonly string[]) => {
  let gap = Infinity;
  colours.forEach((a, i) => colours.slice(i + 1).forEach((b) => (gap = Math.min(gap, colourGap(a, b)))));
  return gap;
};

describe("a fighter's colours (houseColour.ts)", () => {
  it("are the roster's own as flat pigments: the design's table", () => {
    const drawn = (id: string) => {
      const main = pigment(row(id).body);
      return [main, secondColour(row(id), main)];
    };
    expect(drawn("thor")).toEqual(["#b3b7c1", "#da534d"]);
    expect(drawn("loki")).toEqual(["#539677", "#e9c46a"]);
    expect(drawn("spiderman")).toEqual(["#d9544a", "#5180eb"]);
    expect(drawn("vader")).toEqual(["#778094", "#d9544a"]);
    expect(drawn("kirby")).toEqual(["#f9a8d4", "#d9544a"]);
    for (const r of FL_ROSTER) {
      const main = pigment(r.body);
      // every body stands well off the ground, under bone, and its mark reads on it
      expect(colourGap(main, CLIP.ground), r.id).toBeGreaterThan(0.4);
      expect(colourGap(main, CLIP.bone), r.id).toBeGreaterThan(0.08);
      expect(colourGap(secondColour(r, main), main), r.id).toBeGreaterThanOrEqual(0.13);
    }
  });

  it("move apart where two fighters of a division are too near, by their own colours, and stay where they are not", () => {
    let pairs = 0;
    let moved = 0;
    for (const a of FL_ROSTER)
      for (const b of FL_ROSTER) {
        if (a === b || a.division !== b.division) continue;
        pairs++;
        const inks = matchColours([a, b]);
        const own = [pigment(a.body), pigment(b.body)];
        expect(colourGap(inks[0], inks[1]), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(FL_INK_GAP.duel);
        // (counted once a pair: each comes in both orders)
        if (colourGap(own[0], own[1]) >= FL_INK_GAP.duel) expect(inks, `${a.id} ${b.id}`).toEqual(own);
        else moved += Number(inks[1] !== own[1]);
        for (const ink of inks) expect(SET, `${a.id} ${b.id}`).not.toContain(ink);
      }
    expect(pairs).toBeGreaterThan(1000);
    expect(moved / pairs).toBeLessThan(0.15);
  });

  it("belong to the fighter, not to the slot: a swap changes no colour, in a duel, with three and with four", () => {
    for (let i = 0; i < FL_ROSTER.length; i++) {
      const at = (k: number) => FL_ROSTER[(i * 7 + k * 31) % FL_ROSTER.length];
      for (const n of [2, 3, 4]) {
        const rows = Array.from({ length: n }, (_, k) => at(k));
        const inks = matchColours(rows);
        expect(nearest(inks), rows.map((r) => r.id).join()).toBeGreaterThanOrEqual(n > 2 ? FL_INK_GAP.more : FL_INK_GAP.duel);
        const turned = matchColours([...rows].reverse()).reverse();
        expect(turned).toEqual(inks);
        const rolled = matchColours([...rows.slice(1), rows[0]]);
        expect([rolled[n - 1], ...rolled.slice(0, -1)]).toEqual(inks);
      }
    }
  });

  it("hold apart twins, six of a kind and colours somebody typed", () => {
    for (const n of [2, 3, 4, 6]) {
      const inks = matchColours(Array.from({ length: n }, () => row("thor")));
      expect(new Set(inks).size).toBe(n);
      if (n <= 4) expect(nearest(inks)).toBeGreaterThanOrEqual(n > 2 ? FL_INK_GAP.more : FL_INK_GAP.duel);
    }
    const made: FlHouseRow[] = [
      { body: "#000000", accent: "#000000" },
      { body: "#fff", accent: "red" },
      { body: "", accent: "#FFFFFF" },
      { body: "#0b0b0d", accent: "#0b0b0e" },
    ];
    for (const ink of matchColours(made)) expect(ink).toMatch(/^#[0-9a-f]{6}$/);
    expect(nearest(matchColours(made))).toBeGreaterThanOrEqual(FL_INK_GAP.more);
    expect(pigment("#FFF")).toBe(pigment("#ffffff"));
    expect(matchColours([])).toEqual([]);
  });

  it("are the sides' in a team match, each fighter's own on its mark", () => {
    const rows = [row("thor"), row("captainamerica"), row("loki"), row("deadpool")];
    expect(matchColours(rows, [0, 0, 1, 1])).toEqual([CLIP.vermilion, CLIP.vermilion, CLIP.cobalt, CLIP.cobalt]);
    const inks: FlHouseInk[] = Array.from({ length: 6 }, () => ({ main: "", second: "" }));
    const fighters = rows.map((r, i) => ({ row: r, slot: i, team: i < 2 ? 0 : 1 }));
    fillHouseInks({ fighters, match: "2v2" } as unknown as Parameters<typeof fillHouseInks>[0], inks);
    expect(inks[0]).toEqual({ main: CLIP.vermilion, second: pigment(row("thor").body) });
    // (a red fighter on the red side: its mark is bone)
    fillHouseInks({ fighters: [{ row: row("deadpool"), slot: 0, team: 0 }], match: "3v3" } as unknown as Parameters<typeof fillHouseInks>[0], inks);
    expect(inks[0].second).toBe(CLIP.bone);
    expect(inks[4]).toEqual({ main: "", second: "" });
  });

  it("mix evenly between two colours", () => {
    expect(mixColour("#ff5a36", "#0b0b0d", 0)).toBe("#ff5a36");
    expect(mixColour("#ff5a36", "#0b0b0d", 1)).toBe("#0b0b0d");
    expect(colourGap(mixColour(CLIP.ground, CLIP.bone, 0.5), CLIP.ground)).toBeCloseTo(colourGap(CLIP.ground, CLIP.bone) / 2, 1);
  });
});
