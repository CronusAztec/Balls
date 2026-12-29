import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { clipPacingFindSec, clipStartSettings, isLookOnlyField } from "@/lib/clipPacing";
import { houseLookDraws, isHouseLook } from "@/lib/clipLook";
import { DAILY_POOL, dailyChallenge, dailySettings, addDays, DAILY_EPOCH } from "@/lib/daily";
import { MODE_IDS } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { createEngineForSettings, fixedRunDurationSec } from "@/lib/simulation/finder";
import { PLAIN_LOOK_KEY, cardLinkPatch, lookPatch, lookRow, modeChangeStart, notePlainLook, plainLookKept, spectrumPatch, spectrumStart, startQuery, startRunFields, startSettings } from "@/lib/studioLooks";
import { THEMES, THEME_LOOK_KEYS, applyTheme, isThemeIntact, lookOf, particlePalette, themeById } from "@/lib/themes";
import { makeClipPick } from "@/lib/bot/makeClip";
import { sectionDefaults } from "@/components/simulator/Controls";

/*
 * --- plate-redesign --- The start look of every mode is drawn in the house look, Plate (lib/studioLooks.ts startSettings: the
 * theme's whole patch on top of the start look), and that is the picture alone:
 *  - in all fifty modes the run of the start look is the run it was before the patch: the same engine request but for the ball's
 *    colours, the same balls and the same events at the same steps, the same end;
 *  - its link opens the same settings again, and a bare mode link, a start link written before the house look, a preset and a
 *    project file's settings open as they did;
 *  - a look the visitor chose stays through a mode change, Reset goes back to Plate, the Spectrum card to the mode's own colours;
 *  - a look never hides the run: Find's target and Reset Category know the start look's run in every theme.
 */

const WORLDS = [
  { width: 800, height: 450 },
  { width: 450, height: 450 },
] as const;
const read = (query: string) => settingsFromSearchParams(new URLSearchParams(query));

/** An object as flat "path" to JSON pairs, so two engine requests can be compared field by field. */
const flat = (o: unknown, at = "", out: Record<string, string> = {}): Record<string, string> => {
  if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) flat(v, at ? `${at}.${k}` : k, out);
  else out[at] = JSON.stringify(o) ?? "undefined";
  return out;
};
/** The request's fields a theme sets: colours the engine hands to the drawing, never a number of the run. */
const COLOUR_FIELDS = ["physicsConfig.ballColor", "physicsConfig.ballColor2", "modeSettings.orbGrid.ballColor"];

/** A run as the page's engine plays it: every event with its step, the balls every tenth step, and the step it ends on (0: it does not). */
function runOf(settings: SimulatorSettings, seed: number, world: { width: number; height: number }, sec: number): { trace: string[]; events: number; end: number } {
  const request = finderRequestOfSettings(settings, world, sec);
  const engine = createEngineForSettings(request.physicsConfig, request.mode, request.modeSettings, seed);
  engine.setParticleStyle(settings.particleStyle, particlePalette(settings)); // (as the page does: the style of a burst is no part of the run)
  const trace: string[] = [];
  let events = 0;
  let end = 0;
  for (let step = 1; step <= sec * 60 && end === 0; step++) {
    engine.update(1000 / 60, 0);
    const heard = engine.consumeSoundEvents();
    events += heard.length;
    if (heard.length > 0) trace.push(`${step} ${JSON.stringify(heard)}`);
    if (step % 10 === 0) trace.push(engine.getBalls().map((b) => `${b.x},${b.y},${b.vx},${b.vy},${b.radius}`).join(" "));
    if (engine.isSimulationFinished()) end = step;
  }
  return { trace, events, end };
}

describe("the start look is drawn in the house look", () => {
  it("asks for Plate in all fifty modes, whole: its colours, its ground and no hue circle, on the start look's own run fields", () => {
    expect(MODE_IDS).toHaveLength(50);
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      expect([mode, isHouseLook(start), houseLookDraws(mode), isThemeIntact(start)]).toEqual([mode, true, true, true]);
      expect(start, mode).toEqual({ ...applyTheme({ ...defaultSettings(mode), ...clipStartSettings(mode) }, "plate"), clipHook: true }); // (and the mode's question: words alone, the run's request below does not know them)
      // (what the patch leaves alone is the start look as it was)
      const before = spectrumStart(mode);
      expect(isHouseLook(before), mode).toBe(false);
      const moved = (Object.keys(start) as (keyof SimulatorSettings)[]).filter((key) => JSON.stringify(start[key]) !== JSON.stringify(before[key]));
      for (const key of moved) expect([...THEME_LOOK_KEYS, "clipHook"] as readonly string[], `${mode} ${key}`).toContain(key);
    }
  });

  it("hands the engine the same request but for the balls' colours", () => {
    for (const mode of MODE_IDS)
      for (const world of WORLDS) {
        const now = flat(finderRequestOfSettings(startSettings(mode), world));
        const before = flat(finderRequestOfSettings(spectrumStart(mode), world));
        const differ = [...new Set([...Object.keys(now), ...Object.keys(before)])].filter((key) => now[key] !== before[key]);
        expect(differ.filter((key) => !COLOUR_FIELDS.includes(key)), mode).toEqual([]);
        expect([mode, fixedRunDurationSec(mode, finderRequestOfSettings(startSettings(mode)).modeSettings)]).toEqual([mode, fixedRunDurationSec(mode, finderRequestOfSettings(spectrumStart(mode)).modeSettings)]);
      }
  });

  for (const mode of MODE_IDS)
    it(`${mode} plays the run it played before the house look: the events, the balls and the end on two seeds`, () => {
      const sec = Math.min(32, startSettings(mode).recordingDuration + 2);
      for (const seed of [1, 7]) {
        const world = WORLDS[seed % 2];
        const now = runOf(startSettings(mode), seed, world, sec);
        const before = runOf(spectrumStart(mode), seed, world, sec);
        expect(now.events, `seed ${seed}`).toBeGreaterThan(0);
        expect([now.events, now.end], `seed ${seed}`).toEqual([before.events, before.end]);
        expect(now.trace, `seed ${seed}`).toEqual(before.trace);
      }
    }, 60_000);
});

describe("links, presets and the house look", () => {
  it("the start look's link opens the start look again", () => {
    for (const mode of MODE_IDS) {
      expect(read(startQuery(mode)), mode).toEqual(startSettings(mode));
      expect(new URLSearchParams(startQuery(mode)).get("theme"), mode).toBe("plate");
    }
  });

  it("a bare mode link opens the link base, an old start link the start look it was written in, a preset what it holds", () => {
    for (const mode of MODE_IDS) {
      const bare = read(`mode=${mode}`);
      expect(bare, mode).toEqual(defaultSettings(mode));
      expect([mode, bare.themeId]).toEqual([mode, ""]);
      // (a start link of the versions before: no theme, its own colours, the paced run)
      const old = settingsToSearchParams(spectrumStart(mode)).toString();
      expect(new URLSearchParams(old).has("theme"), mode).toBe(false);
      expect(read(old), mode).toEqual(spectrumStart(mode));
      // a preset, a project file and a share code are read by the same reader: what they hold on the link base
      const saved = JSON.parse(JSON.stringify(spectrumStart(mode))) as Partial<SimulatorSettings>;
      expect(presetToSettings(saved), mode).toEqual(spectrumStart(mode));
      expect(presetToSettings({ mode }), mode).toEqual(defaultSettings(mode));
      expect(presetToSettings(JSON.parse(JSON.stringify(startSettings(mode)))), mode).toEqual(startSettings(mode));
    }
  });
});

describe("a look the visitor chose", () => {
  it("without a theme is remembered over a reload of its tab, and only there", () => {
    const kept = new Map<string, string>();
    const storage = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const blocked = (): never => {
      throw new Error("blocked");
    };
    expect(plainLookKept("reload", storage)).toBe(false);
    notePlainLook(true, storage);
    expect([...kept.keys()]).toEqual([PLAIN_LOOK_KEY]);
    expect(plainLookKept("reload", storage)).toBe(true);
    // (a link opened in the same tab is somebody else's page: nobody chose its look)
    expect(plainLookKept("navigate", storage)).toBe(false);
    expect(plainLookKept(undefined, storage)).toBe(false);
    notePlainLook(false, storage);
    expect(plainLookKept("reload", storage)).toBe(false);
    // (a browser that blocks site data: the page works on, without the note)
    expect(() => notePlainLook(true, blocked)).not.toThrow();
    expect(plainLookKept("reload", blocked)).toBe(false);
  });

  // --- plate-redesign --- a preset saved in Spectrum and a project file have no theme: the next mode change put Plate over them
  it("is a loaded preset's and a loaded project file's too, a theme or none", () => {
    const page = readFileSync("src/components/simulator/Simulator.tsx", "utf8");
    expect(page).toMatch(/const lookChosen = useCallback\(\(themeId: string \| undefined\) => \{\s*plainLookChosenRef\.current = !themeId;\s*notePlainLook\(!themeId, \(\) => window\.sessionStorage\);\s*\}, \[\]\);/);
    expect(page).toContain("if (patch.themeId !== undefined) lookChosen(patch.themeId);");
    expect(page).toMatch(/loadPresetSettings\(preset\);\s*lookChosen\(preset\.themeId\);/);
    expect(page).toMatch(/loadPresetSettings\(project\);\s*lookChosen\(project\.themeId\);/);
    // Reset All goes back to the house look, so it takes the note away
    expect(page).toMatch(/loadPresetSettings\(next\);\s*if \(next\.themeId\) lookChosen\(next\.themeId\);/);
    expect(page).toContain("onApplySettings={applySettings}");
    // what they hand on is kept: the saved Spectrum run, then the next mode in its own colours and not in Plate's
    const saved = presetToSettings({ ...startSettings("classic"), ...spectrumPatch(startSettings("classic")) });
    expect(saved.themeId).toBe("");
    expect(modeChangeStart("pendulum", saved, !saved.themeId)).toEqual(spectrumStart("pendulum"));
  });

  it("stays through a mode change: a theme with its colours, and no theme as the new mode's own colours", () => {
    for (const mode of MODE_IDS) {
      expect(modeChangeStart(mode, startSettings("classic")), mode).toEqual(startSettings(mode));
      const neon = modeChangeStart(mode, applyTheme(startSettings("lines"), "neon"));
      expect(neon, mode).toEqual(applyTheme(startSettings(mode), "neon"));
      const spectrum = modeChangeStart(mode, { ...startSettings("classic"), ...spectrumPatch(startSettings("classic")) }, true);
      expect(spectrum, mode).toEqual(spectrumStart(mode));
      // from the two modes with a night of their own the new mode shows its own page, not theirs
      for (const from of ["hoops", "drawingMachine"] as const) expect(modeChangeStart(mode, spectrumStart(from), true), `${from} to ${mode}`).toEqual(spectrumStart(mode));
      // a link without a theme that nobody restyled (a bare mode link, an old start link) is no choice: the next mode is in the house look
      for (const from of ["classic", "hoops", "ellipseFoci"] as const) for (const page of [defaultSettings(from), spectrumStart(from)]) expect(modeChangeStart(mode, page), `${from} to ${mode}`).toEqual(startSettings(mode));
    }
    // a colour changed by hand in the house look goes along, as it does in every theme; a picture stays the background
    const own = { ...startSettings("classic"), ballColor: "#123456", backgroundType: "image" as const };
    expect(modeChangeStart("drop", own)).toMatchObject({ themeId: "plate", ballColor: "#123456", backgroundType: "image" });
  });

  it("the picker's Spectrum card puts back the mode's own colours and nothing else; the Plate card goes back to the start look", () => {
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      expect({ ...start, ...spectrumPatch(start) }, mode).toEqual({ ...spectrumStart(mode), clipHook: true }); // (the question's switch stays as it was: Spectrum does not draw it)
      expect(applyTheme({ ...start, ...spectrumPatch(start) }, "plate"), mode).toEqual(start);
    }
    expect(themeById("plate")).toBe(THEMES[0]);
  });

  it("Reset Category takes the theme section back to the house look whole; the ball's and the walls' put back the colours of the look on the page", () => {
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      for (const page of [spectrumStart(mode), ...THEMES.map((theme) => applyTheme(start, theme.id))]) {
        expect(lookOf({ ...page, ...sectionDefaults("visual", mode, page) }), `${mode} ${page.themeId}`).toEqual(lookOf(start));
        // a colour changed by hand goes back to the page's own look, never to another one's
        const own = { ...page, ballColor: "#123456", circleColor: "#654321", rainbowWalls: false };
        expect(lookOf({ ...own, ...sectionDefaults("ball", mode, own), ...sectionDefaults("wall", mode, own) }), `${mode} ${page.themeId}`).toEqual(lookOf(page));
      }
      // (in the house look itself, the theme section's reset leaves the ball's own colour to the ball's section, as before)
      const own = { ...start, ballColor: "#123456", particleStyle: "sparks" as const };
      expect(sectionDefaults("visual", mode, own), mode).toMatchObject({ particleStyle: "confetti", themeId: "plate" });
      expect(sectionDefaults("visual", mode, own), mode).not.toHaveProperty("ballColor");
      // ... and Plain, the looks row's first, is the start look from any look
      const neon = applyTheme(start, "neon");
      const row = lookRow(mode);
      expect(lookOf({ ...neon, ...lookPatch(row, row.looks[0], neon) }), mode).toEqual(lookOf(start));
    }
  });

  it("a card of the picker without colours of its own keeps the look on the page, one with its own brings it whole", () => {
    const { patch } = cardLinkPatch("drop", "mode=drop&glow=1&dbc=16&seed=4");
    expect(patch).toEqual({ showGlow: true, dropBallCount: 16 });
    for (const key of THEME_LOOK_KEYS) expect(patch, key).not.toHaveProperty(key);
    const own = cardLinkPatch("drop", "mode=drop&bc=%23123456").patch;
    expect(lookOf({ ...startSettings("drop"), ...own })).toEqual(lookOf({ ...defaultSettings("drop"), ballColor: "#123456" }));
  });
});

describe("the run under a look", () => {
  it("no field of a theme counts as the run: Find's target and the run's fields are the same in every theme and without one", () => {
    for (const key of THEME_LOOK_KEYS) expect(isLookOnlyField(key), key).toBe(true);
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      const own = clipPacingFindSec(start);
      const run = startRunFields(mode);
      for (const key of run) expect(THEME_LOOK_KEYS as readonly string[], `${mode} ${key}`).not.toContain(key);
      const looks = [spectrumStart(mode), ...THEMES.map((theme) => applyTheme(start, theme.id)), read(settingsToSearchParams(spectrumStart(mode)).toString())];
      for (const look of looks) {
        expect([mode, look.themeId, clipPacingFindSec(look)]).toEqual([mode, look.themeId, own]);
        for (const key of run) expect(look[key], `${mode} ${look.themeId} ${key}`).toEqual(start[key]);
      }
      // the run's own ending: the clip length and Export whole loops are no part of a look
      expect([mode, start.recordingDuration]).toEqual([mode, spectrumStart(mode).recordingDuration]);
    }
  });

  it("Reset Category keeps the start look's run in a theme the visitor picked", () => {
    for (const mode of MODE_IDS) {
      const neon = applyTheme(startSettings(mode), "neon");
      for (const section of ["ball", "wall", "visual"] as const) {
        const reset = { ...neon, ...sectionDefaults(section, mode, neon) };
        for (const key of startRunFields(mode)) expect(reset[key], `${mode} ${section} ${key}`).toEqual(startSettings(mode)[key]);
      }
    }
  });

  it("Make me a clip plays the page's start look, in the house look", () => {
    const starts = MODE_IDS.map((mode) => makeClipPick(mode, "reels", 0, "abc")).filter((pick) => pick?.kind === "start");
    expect(starts.length).toBeGreaterThan(0);
    for (const pick of starts) if (pick?.kind === "start") expect(pick.settings, pick.mode).toEqual(startSettings(pick.mode));
  });
});

// Decision 31: a day's picture may be Plate because its run is the very run of its deal, for every mode the deal can choose
describe("the daily deal in the house look", () => {
  it("opens the deal's own settings but for the colours and the question", () => {
    for (let i = 0; i < DAILY_POOL.length; i++) {
      const deal = dailyChallenge(addDays(DAILY_EPOCH, i));
      const today = dailySettings(deal);
      expect([deal.mode, isHouseLook(today)]).toEqual([deal.mode, true]);
      expect(today, deal.mode).toEqual({ ...applyTheme(read(deal.query), "plate"), clipHook: true });
    }
  });

  for (const { mode } of DAILY_POOL)
    it(`${mode}'s deal replays the run it was played as`, () => {
      const deals = Array.from({ length: 2 * DAILY_POOL.length }, (_, i) => dailyChallenge(addDays(DAILY_EPOCH, i))).filter((deal) => deal.mode === mode);
      expect(deals).toHaveLength(2);
      deals.forEach((deal, i) => {
        const now = runOf(dailySettings(deal), deal.seed, WORLDS[i], 60);
        const before = runOf(read(deal.query), deal.seed, WORLDS[i], 60);
        expect(now.events, deal.date).toBeGreaterThan(0);
        expect([now.events, now.end], deal.date).toEqual([before.events, before.end]);
        expect(now.trace, deal.date).toEqual(before.trace);
      });
    }, 60_000);
});

