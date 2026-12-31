import { describe, expect, it } from "vitest";
import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import { defaultSettings, presetToSettings, settingsFromSearchParams, settingsToSearchParams, type SimulatorSettings } from "@/lib/settings";
import { clipHookPatch, showsClipHook } from "@/lib/loop/loopSettings";
import { houseHookWords } from "@/lib/loop/hud";
import { applyTheme, THEMES } from "@/lib/themes";
import { cardLinkPatch, housePickPatch, modeChangeStart, spectrumStart, startQuery, startSettings } from "@/lib/studioLooks";
import { cardQuery } from "@/lib/thumbnails/heroMoments";
import { DAILY_EPOCH, DAILY_POOL, addDays, dailyChallenge, dailySettings } from "@/lib/daily";
import { GALLERY } from "@/content/gallery";
import { finderRequestOfSettings } from "@/lib/bot/finderRequest";
import { planBaseSettings } from "@/lib/bot/planner";
import { makeClipPick } from "@/lib/bot/makeClip";
import { beginHead, emptyHead, endHead, handCounter, handHook, handVerdict } from "@/lib/recording/headBlock";
import { sectionKeyShown, type PanelShown } from "@/components/simulator/panelKeys";
import { sectionDefaults } from "@/components/simulator/Controls";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- plate-redesign --- The question at the top left of a clip in the house look (the setting `clipHook`, link key `hk`,
 * lib/loop/loopSettings.ts): every way into the start look asks for it, nothing written before it does, the run never reads it,
 * and the panel's one switch says what the clip shows. The words are tested in tests/clipHooks.test.ts, the drawing in
 * tests/headBlock.test.ts.
 */

const read = (query: string) => settingsFromSearchParams(new URLSearchParams(query));
const without = (s: SimulatorSettings): SimulatorSettings => ({ ...s, clipHook: false });

describe("where the question is on", () => {
  it("in the start look of all fifty modes, in its link, on its card, in the picker and in today's run", () => {
    for (const mode of MODE_IDS) {
      expect(startSettings(mode).clipHook, mode).toBe(true);
      expect(read(startQuery(mode)).clipHook, `${mode} start link`).toBe(true);
      expect(read(cardQuery(mode)).clipHook, `${mode} card`).toBe(true);
      expect({ ...startSettings(mode), ...cardLinkPatch(mode, cardQuery(mode)).patch }.clipHook, `${mode} picker`).toBe(true);
      // the link says it with one short key
      const params = new URLSearchParams(startQuery(mode));
      expect(params.get("hk"), mode).toBe("1");
      params.delete("hk");
      expect(params.toString(), mode).toBe(settingsToSearchParams(without(startSettings(mode))).toString());
    }
    for (let i = 0; i < DAILY_POOL.length; i++) expect(dailySettings(dailyChallenge(addDays(DAILY_EPOCH, i))).clipHook).toBe(true);
    const made = MODE_IDS.map((mode) => makeClipPick(mode, "reels", 0, "abc")).filter((pick) => pick?.kind === "start");
    expect(made.length).toBeGreaterThan(0);
    for (const pick of made) expect(pick!.kind === "start" && pick!.settings.clipHook, pick!.mode).toBe(true);
  });

  it("in nothing written before it: the link base, a bare or an old link, a preset, a gallery look, a planned clip", () => {
    for (const mode of MODE_IDS) {
      expect(defaultSettings(mode).clipHook, mode).toBe(false);
      expect(read(`mode=${mode}`).clipHook, mode).toBe(false);
      expect(read(`mode=${mode}&theme=plate`).clipHook, `${mode} the theme alone`).toBe(false);
      expect(spectrumStart(mode).clipHook, mode).toBe(false);
      expect(planBaseSettings(mode).clipHook, mode).toBe(false);
      const saved = JSON.parse(JSON.stringify(startSettings(mode))) as Record<string, unknown>;
      delete saved.clipHook; // (a preset or a project file saved in the house look before the question)
      expect(presetToSettings(saved as Partial<SimulatorSettings>).clipHook, mode).toBe(false);
    }
    // (--- heavy-rules --- the one gallery look made since, of the start look's own fight, asks as that does)
    for (const look of GALLERY) expect(read(look.query).clipHook, look.id).toBe(look.mode === "fightLeague" && look.id === "thunder-duel");
  });

  it("changes no run: the engine's request for the start look is the same with it and without it", () => {
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      expect(finderRequestOfSettings(start), mode).toEqual(finderRequestOfSettings(without(start)));
    }
  });
});

describe("what the visitor does with it", () => {
  it("one switch says what the clip shows, whoever asked for it, and off means off", () => {
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      expect(showsClipHook(start), mode).toBe(true);
      const off = { ...start, ...clipHookPatch(false) };
      expect([showsClipHook(off), off.loopHud], mode).toEqual([false, false]); // (some modes start with the loop HUD on, which says the same words)
      expect(showsClipHook(read(settingsToSearchParams(off).toString())), `${mode} its link`).toBe(false);
      expect(showsClipHook({ ...off, ...clipHookPatch(true) }), mode).toBe(true);
    }
    expect(showsClipHook({ clipHook: false, loopHud: true })).toBe(true); // (a loop HUD of a link in the house look: the same words)
  });

  it("the choice stays through a mode change in the house look and through a card of the picker", () => {
    const off = { ...startSettings("classic"), ...clipHookPatch(false) };
    for (const mode of MODE_IDS) {
      expect(modeChangeStart(mode, off).clipHook, mode).toBe(false);
      expect(modeChangeStart(mode, startSettings("classic")), mode).toEqual(startSettings(mode));
      expect({ ...modeChangeStart(mode, off), ...cardLinkPatch(mode, cardQuery(mode)).patch }.clipHook, `${mode} card`).toBe(false);
    }
  });

  it("picking the house look from another brings it, picking it again does not bring it back", () => {
    for (const theme of THEMES) {
      const page = applyTheme(defaultSettings("classic"), theme.id);
      expect(housePickPatch(page), theme.id).toEqual(theme.id === "plate" ? {} : { clipHook: true });
    }
    expect(housePickPatch(spectrumStart("grow"))).toEqual({ clipHook: true });
  });

  it("Reset Category brings it back: the theme's from another look, the recording's with the mode's own words", () => {
    for (const mode of MODE_IDS) {
      const start = startSettings(mode);
      const neon = applyTheme(defaultSettings(mode), "neon"); // (an old link's page: no question)
      expect({ ...neon, ...sectionDefaults("visual", mode, neon) }, `${mode} from Neon`).toMatchObject({ themeId: "plate", clipHook: true });
      const off = { ...start, ...clipHookPatch(false) };
      expect(sectionDefaults("visual", mode, off), `${mode} the house look, taken off`).not.toHaveProperty("clipHook");
      const own = { ...start, ...clipHookPatch(false), loopHudTitle: "Who is it?", loopHudSubtitle: "watch" };
      const { clipHook, loopHud, loopHudTitle, loopHudSubtitle } = { ...own, ...sectionDefaults("recording", mode, own) };
      expect({ clipHook, loopHud, loopHudTitle, loopHudSubtitle }, mode).toEqual({ clipHook: true, loopHud: start.loopHud, loopHudTitle: "", loopHudSubtitle: "" });
    }
  });

  it("the panel shows its rows in the house look and the loop HUD's in every other", () => {
    const shown = (houseLook: boolean) => ({ mode: "classic" as ModeId, houseLook }) as unknown as PanelShown;
    for (const key of ["clipHook", "clipHookTitle", "clipHookLine"]) expect([key, sectionKeyShown(key, shown(true), false), sectionKeyShown(key, shown(false), false)]).toEqual([key, true, false]);
    for (const key of ["loopHud", "loopHudTitle", "loopHudSubtitle"]) expect([key, sectionKeyShown(key, shown(true), false), sectionKeyShown(key, shown(false), false)]).toEqual([key, false, true]);
    for (const messages of [en, pl, es]) for (const key of ["clipHook", "clipHookTip", "clipHookTitle", "clipHookTitleTip", "clipHookLine", "clipHookLineTip"] as const) expect(messages.Controls[key].length, key).toBeGreaterThan(3);
  });
});

describe("what the clip says", () => {
  it("the mode's question at full strength from the first frame, a typed one in its place, a typed line over it", () => {
    expect(houseHookWords({ hook: "Will it get out?", sub: "" })).toEqual({ hook: "Will it get out?", sub: "", alpha: 1 });
    expect(houseHookWords({ hook: "Will it get out?", sub: " watch  the gap ", title: "" })).toEqual({ hook: "Will it get out?", sub: "watch the gap", alpha: 1 });
    expect(houseHookWords({ hook: "Will it get out?", sub: "", title: " My own  question? " })).toEqual({ hook: "My own question?", sub: "", alpha: 1 });
    expect(houseHookWords({ hook: "", sub: "" })).toEqual({ hook: "", sub: "", alpha: 1 });
  });

  it("the verdict takes its place, and a mode's quiet line stands over it", () => {
    const frame = emptyHead();
    beginHead(frame, undefined, "en", 0);
    handHook("", 1, "Blue takes the lead");
    handCounter({ value: "3", label: "rings left" });
    handHook("Will it get out?");
    expect(endHead()).toMatchObject({ hook: "Will it get out?", sub: "Blue takes the lead", verdict: null, counter: { value: "3" } });
    beginHead(frame, undefined, "en", 9000);
    handVerdict("Escaped.", "in 9.0 s");
    handHook("Will it get out?");
    expect(endHead()!.verdict).toMatchObject({ text: "Escaped." });
  });
});
