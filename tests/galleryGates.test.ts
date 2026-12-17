/**
 * --- gallery-busy-line --- (round five M1.2) Every gallery look stays under the site's own busy line: its Simple score, the
 * clarity check's gate G6 (src/lib/crew/simplicity.ts), read the way the toolbox's score tool reads a link (studioScoreLink:
 * the run simulated in Node at the look's pinned seed, read as a saved clip through crewClipOfSaved, then simpleScore).
 *
 * BUSY_LOOKS names the looks that are still below the line. It may only shrink: the test fails when a listed look passes (take
 * it off the list) and when an unlisted look falls below the line (make the look calmer, never add it here).
 */
import { describe, expect, it } from "vitest";
import { GALLERY, type GalleryPreset } from "@/content/gallery";
import { crewClipOfSaved } from "@/lib/crew/clip";
import { SIMPLE_BANDS, simpleScore } from "@/lib/crew/simplicity";
import { factsOfRun, runSync, scoreRecipeFor } from "@/lib/insights/score";
import { parseSeed } from "@/lib/recording/batch";
import { settingsFromSearchParams } from "@/lib/settings";

/** The looks still below the busy line (may only shrink). */
const BUSY_LOOKS: readonly string[] = [];

/** The worlds the gallery's runs are measured in: a laptop's stage (the pictures') and a phone's. */
const WORLDS = [
  { width: 800, height: 450 },
  { width: 450, height: 450 },
] as const;

/** A look's Simple score at its pinned seed in one world. */
function simpleOfLook(preset: GalleryPreset, world: (typeof WORLDS)[number]): number {
  const params = new URLSearchParams(preset.query);
  const seed = parseSeed(params.get("seed"))!;
  params.delete("seed");
  const settings = settingsFromSearchParams(params);
  const run = runSync(settings, seed, world, null);
  const facts = factsOfRun(settings, run, { strategy: scoreRecipeFor(settings.mode, null)?.strategy ?? "finish" });
  return simpleScore(crewClipOfSaved({ settings, facts, run, seed, platform: null, hook: null, template: null })).score;
}

describe("gallery looks under the busy line (src/content/gallery.ts)", () => {
  it("keeps every gallery look at or above the Simple score's busy line, but the listed ones", { timeout: 300_000 }, () => {
    for (const id of BUSY_LOOKS) expect(GALLERY.some((p) => p.id === id), id).toBe(true);
    for (const world of WORLDS) {
      const scores = GALLERY.map((preset) => ({ id: preset.id, score: simpleOfLook(preset, world) }));
      const below = scores.filter((s) => s.score < SIMPLE_BANDS.aBitBusy);
      expect([world.width, below.map((s) => `${s.id} ${s.score}`)]).toEqual([world.width, scores.filter((s) => BUSY_LOOKS.includes(s.id)).map((s) => `${s.id} ${s.score}`)]);
      expect([world.width, below.map((s) => s.id).sort()]).toEqual([world.width, [...BUSY_LOOKS].sort()]);
    }
  });
});
