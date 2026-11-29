import { describe, expect, it } from "vitest";
import { MODE_FIRST_SETTINGS, modePageLooks } from "@/lib/modePages";
import { resolveRun } from "@/lib/agentKit/runRequest";
import { simulate } from "@/lib/agentKit/simulate";
import { GROW_FILL_PRESETS, growFillPresetFields } from "@/lib/physics/growFill";
import type { ModeId } from "@/lib/physics/types";
import type { SimulatorSettings } from "@/lib/settings";

/*
 * --- mode-page-words --- (Round two, Z1b) A mode page's "First settings to change" (MODE_FIRST_SETTINGS) names controls that
 * change something on the looks the page opens. The sync 2 review found two that did not: Grow's Growth Rate, which the multiply
 * law every Grow look plays never reads, and String Battle's Lives, which the strings rule every look plays hides and ignores. A
 * scan of every page's list found two more: Bouncing Orbs' Varied Property (the decay model's, while every look plays the rhythm
 * model) and Paint's Brush Size (it sizes a picture's dabs, and no look carries a picture). Each page's list here is replayed
 * headlessly, as the seed finder plays it, on each look the page opens: every listed control, set to another value, changes the
 * run of at least one look (its finish, balls, sounds or what the mode draws), and the four unread controls stay off the lists.
 */

/** Another value for each listed control of the four pages: a list grown by a control without one fails here until it has one. */
const OTHER_VALUES: Readonly<Partial<Record<ModeId, Readonly<Record<string, readonly Partial<SimulatorSettings>[]>>>>> = {
  grow: {
    "Controls.growPresets": GROW_FILL_PRESETS.map((preset) => growFillPresetFields(preset.id).fields as Partial<SimulatorSettings>),
    "Controls.growOnFill": [{ growOnFill: "stay" }],
    "Controls.growStep": [{ growStep: 8 }],
  },
  stringBattle: {
    "Controls.sbLife": [{ sbLife: "lives" }],
    "Controls.sbRule": [{ sbRule: "touch" }],
    "Controls.sbBalls": [{ sbBalls: 2 }],
  },
  orbGrid: {
    "Controls.ogColumns": [{ ogColumns: 12 }],
    "Controls.ogArrangement": [{ ogArrangement: "disc" }],
    "Controls.ogRhythm": [{ ogRhythm: "3-2" }],
  },
  paint: {
    "Controls.paintGuide": [{ paintGuide: false }, { paintGuide: true }],
    // (Picture Paint is the picture upload itself, which no link can carry: its run is tests/picturePaint.test.ts's)
    "Controls.picturePaint": [],
  },
};

/** A run as the page plays it, without the settings a mode's view echoes back (a hidden Lives still shows in view.settings). */
function runOf(settings: SimulatorSettings, seed: number): string {
  const run = simulate({ settings, seed, seconds: 30 });
  const view = run.view && typeof run.view === "object" && !Array.isArray(run.view) ? Object.fromEntries(Object.entries(run.view).filter(([key]) => key !== "settings")) : run.view;
  return JSON.stringify({ finishSec: run.finishSec, balls: run.balls, sounds: run.sounds, work: run.work, walls: run.walls, state: run.state, view, progress: run.progress });
}

async function looksOf(mode: ModeId): Promise<{ id: string; settings: SimulatorSettings; seed: number; run: string }[]> {
  const out = [];
  for (const look of modePageLooks(mode)) {
    const link = await resolveRun({ link: look.href });
    if (!link.ok) throw new Error(`${mode} ${look.id}: ${link.error}`);
    out.push({ id: look.id, settings: link.settings, seed: link.seed, run: runOf(link.settings, link.seed) });
  }
  return out;
}

describe("a mode page's first settings change a look the page opens", () => {
  for (const mode of Object.keys(OTHER_VALUES) as ModeId[]) {
    it(`${mode}: every control its page lists changes the run of one of its looks`, async () => {
      const looks = await looksOf(mode);
      expect(looks.length, mode).toBeGreaterThan(0);
      const values = OTHER_VALUES[mode]!;
      expect(Object.keys(values), mode).toEqual([...(MODE_FIRST_SETTINGS[mode] ?? [])]);
      for (const [key, patches] of Object.entries(values)) {
        if (key === "Controls.picturePaint") continue;
        const moved = looks.some((look) => patches.some((patch) => runOf({ ...look.settings, ...patch }, look.seed) !== look.run));
        expect(moved, `${mode} ${key} changes nothing on ${looks.map((l) => l.id).join(", ")}`).toBe(true);
      }
    });
  }

  it("leaves off the controls every look leaves unread", () => {
    expect(MODE_FIRST_SETTINGS.grow).not.toContain("Controls.growthRate");
    expect(MODE_FIRST_SETTINGS.stringBattle).not.toContain("Controls.sbLives");
    expect(MODE_FIRST_SETTINGS.orbGrid).not.toContain("Controls.ogVaried");
    expect(MODE_FIRST_SETTINGS.paint).not.toContain("Controls.paintBrush");
  });
});
